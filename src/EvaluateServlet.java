import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.annotation.MultipartConfig;
import javax.servlet.http.Part;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.InputStream;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import org.json.JSONObject;
import org.json.JSONArray;

@WebServlet("/evaluate")
@MultipartConfig(
    fileSizeThreshold = 1024 * 1024 * 2, // 2MB
    maxFileSize = 1024 * 1024 * 15,      // 15MB
    maxRequestSize = 1024 * 1024 * 50    // 50MB
)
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
        String contentType = request.getContentType();
        
        String name = "";
        String roll = "";
        String className = "";
        String subject = "";
        
        int totalMarks = 0;
        int totalPossible = 0;
        double percentage = 0.0;
        JSONArray questionsArray = new JSONArray();

        // ─── Mode 1: AI-Powered RAG (Multipart Form Data) ───
        if (contentType != null && contentType.toLowerCase().contains("multipart/form-data")) {
            name = request.getParameter("name");
            roll = request.getParameter("roll");
            className = request.getParameter("className");
            subject = request.getParameter("subject");
            
            // Extract API key from headers
            String apiKey = request.getHeader("X-Gemini-API-Key");
            if (apiKey == null || apiKey.trim().isEmpty()) {
                apiKey = System.getenv("GEMINI_API_KEY");
            }
            if (apiKey == null || apiKey.trim().isEmpty()) {
                sendErrorResponse(response, "Gemini API Key is missing. Please configure your key in the header Settings.");
                return;
            }

            Part studentPart = request.getPart("studentFile");
            Part referencePart = request.getPart("referenceFile");

            if (studentPart == null || studentPart.getSize() == 0 || referencePart == null || referencePart.getSize() == 0) {
                sendErrorResponse(response, "Both the Student PDF script and Reference PDF keys are required.");
                return;
            }

            // Create temporary files
            String tempDir = System.getProperty("java.io.tmpdir");
            File tempStudentFile = File.createTempFile("student_", ".pdf", new File(tempDir));
            File tempRefFile = File.createTempFile("reference_", ".pdf", new File(tempDir));

            try {
                // Save uploaded files to temp
                try (InputStream input = studentPart.getInputStream()) {
                    Files.copy(input, tempStudentFile.toPath(), StandardCopyOption.REPLACE_EXISTING);
                }
                try (InputStream input = referencePart.getInputStream()) {
                    Files.copy(input, tempRefFile.toPath(), StandardCopyOption.REPLACE_EXISTING);
                }

                // Execute python script
                ProcessBuilder pb = new ProcessBuilder(
                    "python", 
                    "C:\\projects\\smarteval\\evaluate.py",
                    "--student", tempStudentFile.getAbsolutePath(),
                    "--reference", tempRefFile.getAbsolutePath(),
                    "--api-key", apiKey
                );
                
                pb.redirectErrorStream(true);
                Process process = pb.start();

                // Read output
                BufferedReader processReader = new BufferedReader(new InputStreamReader(process.getInputStream(), "UTF-8"));
                StringBuilder output = new StringBuilder();
                String line;
                while ((line = processReader.readLine()) != null) {
                    output.append(line);
                }
                
                process.waitFor();
                
                String outputStr = output.toString().trim();
                
                // Parse python output
                if (outputStr.startsWith("{")) {
                    JSONObject evaluationJson = new JSONObject(outputStr);
                    
                    if (evaluationJson.has("error")) {
                        sendErrorResponse(response, evaluationJson.getString("error"));
                        return;
                    }
                    
                    totalMarks = evaluationJson.getInt("marks");
                    totalPossible = evaluationJson.getInt("total");
                    percentage = evaluationJson.getDouble("percentage");
                    
                    JSONArray pyQuestions = evaluationJson.getJSONArray("questions");
                    for (int i = 0; i < pyQuestions.length(); i++) {
                        JSONObject pyQ = pyQuestions.getJSONObject(i);
                        JSONObject qJson = new JSONObject();
                        qJson.put("qNum", pyQ.getString("qNum"));
                        qJson.put("score", pyQ.getInt("score"));
                        qJson.put("max", pyQ.getInt("max"));
                        
                        // Encode context directly into the feedback field separated by double newline
                        String feedbackText = pyQ.getString("feedback");
                        String contextText = pyQ.getString("context");
                        qJson.put("feedback", feedbackText + "\n\n[Context: " + contextText + "]");
                        
                        questionsArray.put(qJson);
                    }
                } else {
                    sendErrorResponse(response, "Failed to run AI evaluation. Python script output: " + outputStr);
                    return;
                }
            } catch (Exception e) {
                e.printStackTrace();
                sendErrorResponse(response, "Error during AI RAG execution: " + e.getMessage());
                return;
            } finally {
                // Delete temp files
                if (tempStudentFile.exists()) tempStudentFile.delete();
                if (tempRefFile.exists()) tempRefFile.delete();
            }
        } 
        // ─── Mode 2: Standard Rule-Based Evaluation (JSON Body) ───
        else {
            BufferedReader reader = request.getReader();
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            
            JSONObject json = new JSONObject(sb.toString());
            name = json.getString("name");
            roll = json.getString("roll");
            className = json.getString("className");
            subject = json.getString("subject");
            String script = json.getString("script");
            
            String[] questions = script.split("(?i)Q\\d+\\s*:");
            int qCount = 0;
            int maxScore = 10;
            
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
            
            totalPossible = qCount * maxScore;
            if (totalPossible > 0) {
                percentage = ((double) totalMarks * 100.0) / (double) totalPossible;
            }
            percentage = (double) Math.round(percentage * 100.0) / 100.0;
        }

        // ─── Common Database Insertion & Response ───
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
        
        if (wordCount >= 50) {
            score += 4;
        } else if (wordCount >= 30) {
            score += 3;
        } else if (wordCount >= 15) {
            score += 2;
        } else if (wordCount >= 5) {
            score += 1;
        }
        
        String lowerAnswer = answer.toLowerCase();
        if (lowerAnswer.contains("because") || lowerAnswer.contains("therefore") || lowerAnswer.contains("hence")) {
            score += 2;
        }
        if (lowerAnswer.contains("example") || lowerAnswer.contains("for instance") || lowerAnswer.contains("such as")) {
            score += 2;
        }
        if (lowerAnswer.contains("definition") || lowerAnswer.contains("means") || lowerAnswer.contains("refers to")) {
            score += 1;
        }
        if (lowerAnswer.contains("important") || lowerAnswer.contains("significant") || lowerAnswer.contains("advantage")) {
            score += 1;
        }
        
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

    private void sendErrorResponse(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        JSONObject json = new JSONObject();
        json.put("error", message);
        response.getWriter().write(json.toString());
    }
}
