-- Database creation script for SmartEval

CREATE DATABASE IF NOT EXISTS smarteval;
USE smarteval;

-- Create evaluations table
CREATE TABLE IF NOT EXISTS evaluations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_name VARCHAR(100) NOT NULL,
    roll_number VARCHAR(50) NOT NULL,
    class_name VARCHAR(100) NOT NULL,
    subject VARCHAR(100) NOT NULL,
    total_marks INT NOT NULL,
    total_possible INT NOT NULL,
    percentage DOUBLE NOT NULL,
    evaluated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create question_scores table
CREATE TABLE IF NOT EXISTS question_scores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    evaluation_id INT NOT NULL,
    question_num VARCHAR(10) NOT NULL,
    score INT NOT NULL,
    max_score INT NOT NULL,
    feedback VARCHAR(255) NOT NULL,
    FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE CASCADE
);
