import os
import sys
import json
import re
import argparse
import math
from pypdf import PdfReader
import google.generativeai as genai

# Simple native TF-IDF retriever for RAG mechanism
def tokenize(text):
    text = text.lower()
    words = re.findall(r'\b[a-z0-9\-]+\b', text)
    return words

def compute_tfidf(chunks):
    # Calculate document frequency (DF) for each word
    df = {}
    total_docs = len(chunks)
    doc_tokens = []
    
    for chunk in chunks:
        tokens = tokenize(chunk)
        doc_tokens.append(tokens)
        unique_tokens = set(tokens)
        for token in unique_tokens:
            df[token] = df.get(token, 0) + 1
            
    # Calculate inverse document frequency (IDF)
    idf = {}
    for word, count in df.items():
        idf[word] = math.log((1 + total_docs) / (1 + count)) + 1
        
    # Compute TF-IDF vectors for all chunks
    tfidf_vectors = []
    for tokens in doc_tokens:
        tf = {}
        for token in tokens:
            tf[token] = tf.get(token, 0) + 1
            
        vector = {}
        for token, count in tf.items():
            vector[token] = count * idf.get(token, 0.0)
        tfidf_vectors.append(vector)
        
    return tfidf_vectors, idf

def cosine_similarity(vec1, vec2):
    intersection = set(vec1.keys()) & set(vec2.keys())
    numerator = sum([vec1[x] * vec2[x] for x in intersection])
    
    sum1 = sum([vec1[x]**2 for x in vec1.keys()])
    sum2 = sum([vec2[x]**2 for x in vec2.keys()])
    denominator = math.sqrt(sum1) * math.sqrt(sum2)
    
    if not denominator:
        return 0.0
    return float(numerator) / denominator

def retrieve_context(query, chunks, tfidf_vectors, idf, top_k=2):
    query_tokens = tokenize(query)
    q_tf = {}
    for token in query_tokens:
        q_tf[token] = q_tf.get(token, 0) + 1
        
    query_vector = {}
    for token, count in q_tf.items():
        if token in idf:
            query_vector[token] = count * idf[token]
            
    scores = []
    for idx, vec in enumerate(tfidf_vectors):
        sim = cosine_similarity(query_vector, vec)
        scores.append((sim, chunks[idx]))
        
    scores.sort(key=lambda x: x[0], reverse=True)
    
    # Retrieve top K chunks, filtering out zero-similarity unless all are zero
    retrieved = [chunk for sim, chunk in scores[:top_k] if sim > 0]
    if not retrieved and chunks:
        # Fallback to top chunks if no positive match found
        retrieved = [chunk for sim, chunk in scores[:top_k]]
        
    return retrieved

def extract_text_from_pdf(pdf_path):
    try:
        reader = PdfReader(pdf_path)
        text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
        return text
    except Exception as e:
        print(json.dumps({"error": f"Failed to read PDF file '{os.path.basename(pdf_path)}': {str(e)}"}), file=sys.stderr)
        sys.exit(1)

def chunk_text(text, chunk_size=800, overlap=150):
    chunks = []
    # Clean whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    words = text.split(' ')
    
    i = 0
    while i < len(words):
        chunk_words = words[i:i + chunk_size]
        chunk = " ".join(chunk_words)
        if chunk.strip():
            chunks.append(chunk)
        i += (chunk_size - overlap)
        
    # If text is too short, return the whole text as one chunk
    if not chunks and text.strip():
        chunks.append(text)
        
    return chunks

def parse_student_questions(text):
    # Split by standard question separators Q1:, Q2:, Question 1:, etc.
    pattern = r'(?i)(?:Q|Question)\s*(\d+)\s*:'
    splits = re.split(pattern, text)
    
    questions = []
    if len(splits) < 3:
        # Fallback if no structured Q1: matches are found. Treat the entire text as Q1
        questions.append(("1", text.strip()))
        return questions
        
    # splits[0] is text before Q1 (usually empty), then alternating question numbers and text
    for i in range(1, len(splits), 2):
        q_num = splits[i].strip()
        q_text = splits[i+1].strip() if i+1 < len(splits) else ""
        if q_text:
            questions.append((q_num, q_text))
            
    return questions

def main():
    parser = argparse.ArgumentParser(description="SmartEval RAG & Gemini Evaluation Script")
    parser.add_argument("--student", required=True, help="Path to student script PDF")
    parser.add_argument("--reference", required=True, help="Path to reference textbook PDF")
    parser.add_argument("--api-key", required=True, help="Gemini API Key")
    args = parser.parse_args()

    # Configure Gemini API
    if not args.api_key or args.api_key.strip() == "":
        print(json.dumps({"error": "Gemini API Key is missing. Please configure it in API settings."}))
        sys.exit(1)
        
    try:
        genai.configure(api_key=args.api_key)
    except Exception as e:
        print(json.dumps({"error": f"Failed to configure Gemini API: {str(e)}"}))
        sys.exit(1)

    # 1. Extract text from documents
    student_text = extract_text_from_pdf(args.student)
    reference_text = extract_text_from_pdf(args.reference)

    if not student_text.strip():
        print(json.dumps({"error": "Student PDF script appears to be empty or unreadable."}))
        sys.exit(1)
    if not reference_text.strip():
        print(json.dumps({"error": "Reference PDF material appears to be empty or unreadable."}))
        sys.exit(1)

    # 2. Chunk reference textbook
    ref_chunks = chunk_text(reference_text, chunk_size=150, overlap=30)
    if not ref_chunks:
        print(json.dumps({"error": "Reference material has no readable content."}))
        sys.exit(1)

    # Index chunks with TF-IDF vectorizer
    tfidf_vectors, idf = compute_tfidf(ref_chunks)

    # 3. Parse student questions
    student_questions = parse_student_questions(student_text)

    # 4. RAG Evaluation loop
    results = []
    total_score = 0
    max_possible = len(student_questions) * 10

    for q_num, ans_text in student_questions:
        # Retrieve context from reference material matching this student answer
        retrieved_chunks = retrieve_context(ans_text, ref_chunks, tfidf_vectors, idf, top_k=2)
        context_str = "\n\n... ".join(retrieved_chunks)

        # Call Gemini to grade the answer based on retrieved context
        prompt = f"""
You are an expert academic evaluator. Evaluate the student's answer based **ONLY** on the provided reference material context.

[REFERENCE MATERIAL CONTEXT]:
{context_str}

[STUDENT ANSWER TO QUESTION {q_num}]:
{ans_text}

[INSTRUCTIONS]:
1. Assign a score between 0 and 10 (integer) based on the completeness, accuracy, and detail of the student's answer relative to the reference context.
2. Provide a clear, detailed, and constructive feedback explanation (max 3 sentences) detailing why the score was given, what was correct, and what was missing or incorrect compared to the reference context.
3. Cite a short segment of the matched reference context that supports your grading.
4. Your response **MUST** be a valid JSON object in the following format:
{{
  "score": <integer_score>,
  "feedback": "<detailed_feedback_text>"
}}
Do not include any extra text, markdown formatting, or HTML outside the JSON structure.
"""
        try:
            model = genai.GenerativeModel('gemini-1.5-flash', generation_config={"response_mime_type": "application/json"})
            response = model.generate_content(prompt)
            
            # Parse the JSON response
            resp_text = response.text.strip()
            data = json.loads(resp_text)
            
            score = int(data.get("score", 0))
            # Bound score between 0 and 10
            score = max(0, min(10, score))
            feedback = data.get("feedback", "No feedback generated.")

            results.append({
                "qNum": q_num,
                "score": score,
                "max": 10,
                "feedback": feedback,
                "context": context_str[:400] + "..." if len(context_str) > 400 else context_str
            })
            total_score += score

        except Exception as e:
            # Fallback on API failure or parse error
            results.append({
                "qNum": q_num,
                "score": 0,
                "max": 10,
                "feedback": f"API Evaluation failed: {str(e)}",
                "context": context_str[:400] + "..." if len(context_str) > 400 else context_str
            })

    percentage = 0.0
    if max_possible > 0:
        percentage = round((total_score * 100.0) / max_possible, 2)

    # 5. Output final structured payload
    output_payload = {
        "marks": total_score,
        "total": max_possible,
        "percentage": percentage,
        "questions": results
    }

    print(json.dumps(output_payload, indent=2))

if __name__ == "__main__":
    main()
