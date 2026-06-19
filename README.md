# SmartEval - Automated Answer Evaluation System

SmartEval is an intelligent web application designed for educators and students to automate the evaluation of text-based answer scripts. The system parses student submissions, grades responses question-by-question based on word count complexity and structural keywords (definitions, reasoning, examples, and key details), stores results in a MySQL database, and displays detailed score breakdowns with automated qualitative feedback in a modern, responsive user interface.

---

## Features

- **Automated Grading:** Programmatic evaluation of answer scripts based on length and linguistic markers (e.g. reasoning, examples, definitions, and significance).
- **Responsive Dashboard:** A premium, dark-themed user interface featuring dynamic score rings, question breakdown cards, and visual indicator animations.
- **MySQL Integration:** Relational database storage that logs student info, subjects, question scores, and feedback.
- **History View:** A chronological log to search, view, and inspect past student evaluations.
- **Automated Pipeline:** PowerShell build script that compiles Java servlet source code and deploys resources straight to the Apache Tomcat servlet container.

---

## Project Structure

```
smarteval/
├── .gitignore          # Git exclusion rules
├── README.md           # Documentation
├── schema.sql          # MySQL database schema setup script
├── build.ps1           # PowerShell build and hot-deploy script
├── src/
│   └── EvaluateServlet.java  # Java Servlet (Backend Controller)
└── web/                # Frontend Web Resources
    ├── index.html      # UI Structure
    ├── style.css       # Aesthetics & Styles
    ├── script.js       # Frontend Logic (AJAX, Chart Rings, Tab Swaps)
    └── WEB-INF/
        ├── web.xml     # Deployment Descriptor Configuration
        └── lib/        # JAR Dependencies
            ├── json-20210307.jar
            └── mysql-connector-java-8.0.30.jar
```

---

## Getting Started

### Prerequisites
1. **Java JDK 11+** (JDK 24 recommended)
2. **Apache Tomcat 9.0**
3. **MySQL Server 8.0+**

### Database Setup
1. Log in to your MySQL server:
   ```bash
   mysql -u root -p
   ```
2. Run the `schema.sql` script to create the database and tables:
   ```sql
   SOURCE C:/projects/smarteval/schema.sql;
   ```
   *(Ensure you update database password configurations inside [EvaluateServlet.java](src/EvaluateServlet.java) if your password is not `nitin`.)*

### Compilation and Deployment
1. Open a PowerShell terminal.
2. Run the build script to compile the servlet and hot-deploy files to Tomcat's webapps directory:
   ```powershell
   .\build.ps1
   ```
3. Start Tomcat if it's not already running:
   ```powershell
   & "C:\Program Files\Apache Software Foundation\Tomcat 9.0\bin\startup.bat"
   ```

### Accessing the App
Open your web browser and navigate to:
```
http://localhost:9090/smarteval/
```

---

## Suggestions & Future Scope

To enhance SmartEval for production environments or open-source contribution, consider implementing the following features:

### 1. Semantic AI Grading (Large Language Model Integration)
*   **Concept:** Instead of simple keyword occurrences and word count rules, send the student's answer along with a reference answer/rubric to a model (like Gemini 1.5/2.0 API or OpenAI) to evaluate the factual and semantic accuracy.
*   **Tech Stack:** Java HttpClient to communicate with Gemini API, returning structured JSON scores.

### 2. PDF & Hand-written Script OCR
*   **Concept:** Enable students to upload photos of hand-written sheets or scanned PDFs.
*   **Tech Stack:** Integrate Google Cloud Vision API or Tesseract OCR to digitize text prior to feeding it into the evaluation engine.

### 3. Educator Analytics Dashboard
*   **Concept:** Provide aggregate metrics for classes (e.g., class average, standard deviation, question-by-question difficulty index, pass/fail ratios).
*   **Tech Stack:** Use Chart.js on the frontend, supported by aggregate SQL queries (`AVG`, `STDDEV`, `GROUP BY`) from the servlet.

### 4. Interactive Rubric Builder
*   **Concept:** Allow teachers to define unique grading rubrics (e.g. 3 marks for definitions, 5 marks for examples) on the UI per subject, rather than using hardcoded logic.
*   **Tech Stack:** HTML/JS rubric designer, storing configurations in a `rubrics` table.

### 5. Multi-format PDF Scorecard Export
*   **Concept:** Generate professional, downloadable PDF report cards containing student scores, breakdown graphs, and teacher comments.
*   **Tech Stack:** `iText` or `Apache PDFBox` libraries on the backend.
