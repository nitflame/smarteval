import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.BufferedReader;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import org.json.JSONObject;
import org.json.JSONArray;

@WebServlet("/evaluate")
public class EvaluateServlet extends HttpServlet {
    private static final String DB_URL = "jdbc:mysql://localhost:3306/smarteval?useSSL=false&allowPublicKeyRetrieval=true";
    private static final String DB_USER = "root";
    private static final String DB_PASS = "nitin";

    @Override
    public void init() throws ServletException {
        try {
            Class.forName("com.mysql.cj.jdbc.Driver", true, Thread.currentThread().getContextClassLoader());
        } catch (ClassNotFoundException e) {
            throw new ServletException("MySQL Driver not found in WEB-INF/lib", e);
        }
    }

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
        BufferedReader reader = request.getReader();
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line);
        }
        
        JSONObject json = new JSONObject(sb.toString());
        String name = json.getString("name");
        String roll = json.getString("roll");
        String className = json.getString("className");
        String subject = json.getString("subject");
        String script = json.getString("script");
        
        // Split script on question patterns (e.g. Q1:, Q2:, etc.)
        String[] questions = script.split("(?i)Q\\d+\\s*:");
        JSONArray questionsArray = new JSONArray();
        int totalMarks = 0;
        int qCount = 0;
        int maxScore = 10;
        
        // Index starts at 1 because splitting "Q1: text" on "Q1:" leaves an empty string at index 0
        for (int i = 1; i < questions.length; i++) {
            String questionText = questions[i].trim();
            qCount++;
            int score = evaluateAnswer(questionText);
            
            JSONObject qJson = new JSONObject();
            qJson.put("qNum", String.valueOf(qCount));
            qJson.put("score", score);
            qJson.put("max", maxScore);
            qJson.put("feedback", generateFeedback(score, maxScore));
            questionsArray.put(qJson);
            totalMarks += score;
        }
        
        int totalPossible = qCount * maxScore;
        double percentage = 0.0;
        if (totalPossible > 0) {
            percentage = ((double) totalMarks * 100.0) / (double) totalPossible;
        }
        percentage = (double) Math.round(percentage * 100.0) / 100.0;
        
        int evalId = -1;
        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASS)) {
            String insertEval = "INSERT INTO evaluations (student_name, roll_number, class_name, subject, total_marks, total_possible, percentage) VALUES (?, ?, ?, ?, ?, ?, ?)";
            try (PreparedStatement psEval = conn.prepareStatement(insertEval, PreparedStatement.RETURN_GENERATED_KEYS)) {
                psEval.setString(1, name);
                psEval.setString(2, roll);
                psEval.setString(3, className);
                psEval.setString(4, subject);
                psEval.setInt(5, totalMarks);
                psEval.setInt(6, totalPossible);
                psEval.setDouble(7, percentage);
                psEval.executeUpdate();
                
                try (ResultSet rsKeys = psEval.getGeneratedKeys()) {
                    if (rsKeys.next()) {
                        evalId = rsKeys.getInt(1);
                    }
                }
            }
            
            if (evalId != -1) {
                String insertScore = "INSERT INTO question_scores (evaluation_id, question_num, score, max_score, feedback) VALUES (?, ?, ?, ?, ?)";
                try (PreparedStatement psScore = conn.prepareStatement(insertScore)) {
                    for (int i = 0; i < questionsArray.length(); i++) {
                        JSONObject qObj = questionsArray.getJSONObject(i);
                        psScore.setInt(1, evalId);
                        psScore.setString(2, qObj.getString("qNum"));
                        psScore.setInt(3, qObj.getInt("score"));
                        psScore.setInt(4, qObj.getInt("max"));
                        psScore.setString(5, qObj.getString("feedback"));
                        psScore.addBatch();
                    }
                    psScore.executeBatch();
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        
        JSONObject responseJson = new JSONObject();
        responseJson.put("id", evalId);
        responseJson.put("name", name);
        responseJson.put("roll", roll);
        responseJson.put("marks", totalMarks);
        responseJson.put("total", totalPossible);
        responseJson.put("percentage", percentage);
        responseJson.put("questions", questionsArray);
        
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(responseJson.toString());
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
        JSONArray historyArray = new JSONArray();
        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASS)) {
            String selectEval = "SELECT * FROM evaluations ORDER BY evaluated_at DESC LIMIT 50";
            try (PreparedStatement psEval = conn.prepareStatement(selectEval);
                 ResultSet rsEval = psEval.executeQuery()) {
                while (rsEval.next()) {
                    JSONObject evalObj = new JSONObject();
                    int evalId = rsEval.getInt("id");
                    evalObj.put("id", evalId);
                    evalObj.put("name", rsEval.getString("student_name"));
                    evalObj.put("roll", rsEval.getString("roll_number"));
                    evalObj.put("className", rsEval.getString("class_name"));
                    evalObj.put("subject", rsEval.getString("subject"));
                    evalObj.put("marks", rsEval.getInt("total_marks"));
                    evalObj.put("total", rsEval.getInt("total_possible"));
                    evalObj.put("percentage", rsEval.getDouble("percentage"));
                    evalObj.put("date", rsEval.getTimestamp("evaluated_at").toString());
                    
                    String selectScores = "SELECT * FROM question_scores WHERE evaluation_id = ? ORDER BY id";
                    try (PreparedStatement psScores = conn.prepareStatement(selectScores)) {
                        psScores.setInt(1, evalId);
                        try (ResultSet rsScores = psScores.executeQuery()) {
                            JSONArray questionsArray = new JSONArray();
                            while (rsScores.next()) {
                                JSONObject scoreObj = new JSONObject();
                                scoreObj.put("qNum", rsScores.getString("question_num"));
                                scoreObj.put("score", rsScores.getInt("score"));
                                scoreObj.put("max", rsScores.getInt("max_score"));
                                scoreObj.put("feedback", rsScores.getString("feedback"));
                                questionsArray.put(scoreObj);
                            }
                            evalObj.put("questions", questionsArray);
                        }
                    }
                    historyArray.put(evalObj);
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(historyArray.toString());
    }

    private int evaluateAnswer(String answer) {
        int score = 0;
        String[] words = answer.split("\\s+");
        int wordCount = words.length;
        
        // Word count based grading
        if (wordCount >= 50) {
            score += 4;
        } else if (wordCount >= 30) {
            score += 3;
        } else if (wordCount >= 15) {
            score += 2;
        } else if (wordCount >= 5) {
            score += 1;
        }
        
        // Keyword checking
        String lowerAnswer = answer.toLowerCase();
        
        // Reasoning keywords
        if (lowerAnswer.contains("because") || lowerAnswer.contains("therefore") || lowerAnswer.contains("hence")) {
            score += 2;
        }
        // Illustration keywords
        if (lowerAnswer.contains("example") || lowerAnswer.contains("for instance") || lowerAnswer.contains("such as")) {
            score += 2;
        }
        // Definition keywords
        if (lowerAnswer.contains("definition") || lowerAnswer.contains("means") || lowerAnswer.contains("refers to")) {
            score += 1;
        }
        // Significance keywords
        if (lowerAnswer.contains("important") || lowerAnswer.contains("significant") || lowerAnswer.contains("advantage")) {
            score += 1;
        }
        
        // Cap the maximum score per question at 10
        return Math.min(score, 10);
    }

    private String generateFeedback(int score, int max) {
        double percentage = ((double) score * 100.0) / (double) max;
        if (percentage >= 80.0) {
            return "Excellent answer! Well explained.";
        } else if (percentage >= 60.0) {
            return "Good answer. Could add more details.";
        } else if (percentage >= 40.0) {
            return "Average. Needs more explanation and examples.";
        } else if (percentage >= 20.0) {
            return "Below average. Please elaborate more.";
        } else {
            return "Insufficient. Answer needs significant improvement.";
        }
    }
}
