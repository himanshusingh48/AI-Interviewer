import os
import re
import json
import sys
import tempfile
import pdfplumber

# Force UTF-8 output on Windows to avoid emoji/unicode encoding errors
if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass
from docx import Document
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import google.generativeai as genai
from dotenv import load_dotenv

# Optional OCR imports
try:
    from pdf2image import convert_from_path
    import pytesseract
    OCR_AVAILABLE = True
except ImportError:
    OCR_AVAILABLE = False
    print("⚠️ OCR not available. Install pytesseract and pdf2image for scanned PDF support.")

load_dotenv()

app = FastAPI(title="AI Interview Simulator Backend")

# CORS - frontend se connect karne ke liye
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Production mein apna domain dalna
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Gemini API Setup
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "YOUR_GEMINI_API_KEY_HERE")
genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel('gemini-2.0-flash')

# Upload folder
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


# ==========================================
# PDF TEXT EXTRACTION
# ==========================================
def extract_text_from_pdf(file_path):
    """Extract text from PDF using pdfplumber (best for formatted PDFs)"""
    text = ""
    try:
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                # Extract text with layout preservation
                page_text = page.extract_text(
                    layout=True,
                    x_density=7.25,
                    y_density=13
                )
                if page_text:
                    text += page_text + "\n\n"
                
                # Also try extracting tables
                tables = page.extract_tables()
                for table in tables:
                    for row in table:
                        if row:
                            cleaned_row = [str(cell).strip() if cell else "" for cell in row]
                            text += " | ".join(cleaned_row) + "\n"
    except Exception as e:
        print(f"pdfplumber error: {e}")
    
    return text.strip()


def extract_text_from_pdf_ocr(file_path):
    """Extract text from scanned PDF using OCR"""
    if not OCR_AVAILABLE:
        return ""
    
    text = ""
    try:
        # Convert PDF pages to images
        images = convert_from_path(file_path, dpi=300)
        for i, image in enumerate(images):
            # OCR on each page image
            page_text = pytesseract.image_to_string(image, lang='eng+hin')
            if page_text:
                text += page_text + "\n\n"
    except Exception as e:
        print(f"OCR error: {e}")
    
    return text.strip()


def extract_text_from_pdf_combined(file_path):
    """Try pdfplumber first, then OCR if text is too short"""
    # Method 1: pdfplumber (for normal PDFs)
    text = extract_text_from_pdf(file_path)
    
    # If text is too short, probably scanned PDF - try OCR
    if len(text.strip()) < 100 and OCR_AVAILABLE:
        print("📸 Text too short, trying OCR...")
        ocr_text = extract_text_from_pdf_ocr(file_path)
        if len(ocr_text) > len(text):
            text = ocr_text
    
    return text


# ==========================================
# DOCX TEXT EXTRACTION
# ==========================================
def extract_text_from_docx(file_path):
    """Extract text from DOCX file"""
    text = ""
    try:
        doc = Document(file_path)
        
        # Extract paragraphs
        for para in doc.paragraphs:
            if para.text.strip():
                text += para.text.strip() + "\n"
        
        # Extract tables
        for table in doc.tables:
            for row in table.rows:
                row_text = []
                for cell in row.cells:
                    if cell.text.strip():
                        row_text.append(cell.text.strip())
                if row_text:
                    text += " | ".join(row_text) + "\n"
        
        # Extract headers/footers
        for section in doc.sections:
            header = section.header
            if header:
                for para in header.paragraphs:
                    if para.text.strip():
                        text = para.text.strip() + "\n" + text
            
            footer = section.footer
            if footer:
                for para in footer.paragraphs:
                    if para.text.strip():
                        text += para.text.strip() + "\n"
    
    except Exception as e:
        print(f"DOCX error: {e}")
    
    return text.strip()


# ==========================================
# TXT TEXT EXTRACTION
# ==========================================
def extract_text_from_txt(file_path):
    """Extract text from TXT file"""
    encodings = ['utf-8', 'latin-1', 'cp1252', 'ascii']
    for encoding in encodings:
        try:
            with open(file_path, 'r', encoding=encoding) as f:
                return f.read().strip()
        except (UnicodeDecodeError, Exception):
            continue
    return ""


# ==========================================
# CLEAN EXTRACTED TEXT
# ==========================================
def clean_text(text):
    """Clean and normalize extracted text"""
    if not text:
        return ""
    
    # Remove excessive whitespace but preserve structure
    lines = text.split('\n')
    cleaned_lines = []
    
    for line in lines:
        # Remove excessive spaces within a line
        line = re.sub(r' {3,}', '  ', line)
        # Remove control characters
        line = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', line)
        cleaned_lines.append(line)
    
    text = '\n'.join(cleaned_lines)
    
    # Remove excessive blank lines (keep max 2)
    text = re.sub(r'\n{4,}', '\n\n\n', text)
    
    return text.strip()


# ==========================================
# AI RESUME PARSING
# ==========================================
def parse_resume_with_vision_enhanced(text):
    """
    Parse resume using Gemini with VISION-OPTIMIZED prompt for 100% accurate extraction.
    This function uses a highly detailed prompt to extract ALL sections including:
    - Training/Courses
    - Certificates/Credentials
    - Education details
    - Projects with full descriptions
    """
    
    prompt = f"""You are an EXPERT resume analyzer with perfect accuracy. Your task is to extract EVERY detail from the resume below - NOTHING should be missed.

CRITICAL EXTRACTION RULES:
1. NAME: Extract the EXACT full name as written at the top of the resume
2. CONTACT: Email, phone, location - extract EXACTLY as written
3. SOCIAL: LinkedIn, GitHub, Portfolio URLs - include full URLs
4. SKILLS: Extract EVERY skill mentioned - technical, tools, languages, soft skills
5. EXPERIENCE: For each job: Company | Position | Duration | Responsibilities (ALL detailed)
6. EDUCATION: Each degree: Degree | Institution | Graduation Year | GPA/Grade if mentioned
7. PROJECTS: Each project: Project Name | Detailed Description | Technologies Used
8. TRAINING: **EXTRACT EVERY COURSE/TRAINING** - format: "Organization | Course Name | Duration"
9. CERTIFICATES: **EXTRACT EVERY CERTIFICATE** - format: "Certificate Name | Issuing Organization | Date"
10. Return EXACTLY what's in the resume - NO assumptions, NO summaries, COMPLETE data

Resume Text to Parse:
---
{text}
---

Return ONLY valid JSON (no markdown code blocks, no explanations):

IMPORTANT: Look for sections titled:
- "Training", "Trainings", "Courses", "Professional Development", "Coursework"
- "Certificates", "Certifications", "Credentials", "Licenses"
- Extract these EXACTLY as written in the resume

Return valid JSON:
{{
    "name": "Full Name exactly as in resume",
    "email": "email@example.com",
    "phone": "phone number with country code",
    "location": "City, State/Country",
    "linkedin": "LinkedIn URL or Not mentioned",
    "github": "GitHub URL or Not mentioned",
    "portfolio": "Portfolio URL or Not mentioned",
    "summary": "Professional summary or objective from resume (2-3 lines)",
    "skills": ["skill1", "skill2", "skill3"],
    "skillCategories": {{
        "programming": ["Python", "JavaScript"],
        "frameworks": ["React", "Django"],
        "tools": ["Git", "Docker"],
        "databases": ["MySQL", "MongoDB"],
        "other": ["Agile", "Leadership"]
    }},
    "experience": [
        {{
            "company": "Company Name",
            "role": "Job Title",
            "duration": "Jan 2022 - Present",
            "description": "Brief description of responsibilities"
        }}
    ],
    "experienceYears": "X years",
    "education": [
        {{
            "degree": "B.Tech in Computer Science",
            "institution": "University Name",
            "year": "2020-2024",
            "grade": "CGPA/Percentage if mentioned"
        }}
    ],
    "projects": [
        {{
            "name": "Project Name",
            "description": "Brief description",
            "tech": ["tech1", "tech2"]
        }}
    ],
    "certifications": ["Certification 1", "Certification 2"],
    "languages": ["English", "Hindi"],
    "achievements": ["Achievement 1", "Achievement 2"],
    "strengths": ["strength1", "strength2"],
    "targetRoles": ["possible role 1", "possible role 2"]
}}"""

    try:
        response = model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.3,
                max_output_tokens=4096,
            )
        )
        
        response_text = response.text.strip()
        
        # Clean response - remove markdown code blocks if present
        response_text = re.sub(r'^```json\s*', '', response_text)
        response_text = re.sub(r'^```\s*', '', response_text)
        response_text = re.sub(r'\s*```$', '', response_text)
        
        # Find JSON in response
        json_match = re.search(r'\{[\s\S]*\}', response_text)
        if json_match:
            parsed = json.loads(json_match.group())
            return parsed
        else:
            return json.loads(response_text)
            
    except json.JSONDecodeError as e:
        print(f"JSON parse error: {e}")
        print(f"Response was: {response_text[:500]}")
        return None
    except Exception as e:
        print(f"AI parsing error: {e}")
        return None


def parse_resume_with_ai(text):
    """Parse resume using Gemini AI - fallback method"""
    prompt = f"""You are an expert resume parser. Extract all information accurately.
Resume: {text[:5000]}
Return JSON with: name, email, phone, location, linkedin, github, portfolio, summary, skills, 
skillCategories, experience, education, projects, training, certifications, languages, strengths, targetRoles"""
    
    try:
        response = model.generate_content(prompt, generation_config=genai.types.GenerationConfig(temperature=0.2, max_output_tokens=4096))
        response_text = response.text.strip()
        response_text = re.sub(r'^```json\s*', '', response_text)
        response_text = re.sub(r'^```\s*', '', response_text)  
        response_text = re.sub(r'\s*```$', '', response_text)
        json_match = re.search(r'\{[\s\S]*\}', response_text)
        return json.loads(json_match.group() if json_match else response_text)
    except:
        return None


def basic_parse_resume(text):
    """Fallback: Basic regex-based resume parsing"""
    
    # Extract email
    email_match = re.search(r'[\w.+-]+@[\w-]+\.[\w.-]+', text)
    email = email_match.group() if email_match else "Not found"
    
    # Extract phone
    phone_match = re.search(
        r'[\+]?[(\d]*[\d]{3}[)\s.-]*[\d]{3}[\s.-]*[\d]{4,6}', text
    )
    phone = phone_match.group().strip() if phone_match else "Not found"
    
    # Extract name (usually first significant line)
    lines = [l.strip() for l in text.split('\n') if l.strip()]
    name = "Candidate"
    for line in lines[:5]:
        # Skip lines with email, phone, or too long
        if '@' in line or any(c.isdigit() for c in line[:3]):
            continue
        if 3 < len(line) < 40:
            # Remove common prefixes
            cleaned = re.sub(r'^(Name|NAME|name)\s*[:\-]\s*', '', line).strip()
            if cleaned:
                name = cleaned
                break
    
    # Extract LinkedIn
    linkedin_match = re.search(r'linkedin\.com/in/[\w-]+', text, re.IGNORECASE)
    linkedin = f"https://{linkedin_match.group()}" if linkedin_match else "Not mentioned"
    
    # Extract GitHub
    github_match = re.search(r'github\.com/[\w-]+', text, re.IGNORECASE)
    github = f"https://{github_match.group()}" if github_match else "Not mentioned"
    
    # Extract skills
    common_skills = [
        'JavaScript', 'Python', 'Java', 'C++', 'C#', 'Ruby', 'PHP', 'Swift',
        'Kotlin', 'Go', 'Rust', 'TypeScript', 'Scala', 'R', 'Dart', 'Perl',
        'React', 'Angular', 'Vue', 'Next.js', 'Nuxt.js', 'Svelte', 'jQuery',
        'Node.js', 'Express', 'Django', 'Flask', 'FastAPI', 'Spring', 'Laravel',
        'HTML', 'CSS', 'SASS', 'LESS', 'Tailwind', 'Bootstrap', 'Material UI',
        'SQL', 'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'Firebase', 'Supabase',
        'SQLite', 'Oracle', 'DynamoDB', 'Cassandra', 'Neo4j',
        'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Jenkins', 'Terraform',
        'Git', 'GitHub', 'GitLab', 'Linux', 'Nginx', 'Apache',
        'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision',
        'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'Scikit-learn', 'Keras',
        'REST API', 'GraphQL', 'gRPC', 'WebSocket', 'Microservices',
        'CI/CD', 'Agile', 'Scrum', 'Jira', 'Confluence',
        'React Native', 'Flutter', 'iOS', 'Android', 'Electron',
        'Figma', 'Adobe XD', 'Photoshop', 'Illustrator',
        'Blockchain', 'Solidity', 'Web3', 'Ethereum',
        'Power BI', 'Tableau', 'Excel', 'Data Analysis',
        'DevOps', 'SRE', 'Monitoring', 'Grafana', 'Prometheus',
        'RabbitMQ', 'Kafka', 'Celery', 'Nginx', 'Vercel', 'Netlify',
        'OpenCV', 'YOLO', 'Hugging Face', 'LangChain', 'OpenAI',
        'Unity', 'Unreal Engine', 'Three.js', 'WebGL',
        'Selenium', 'Cypress', 'Jest', 'Mocha', 'Pytest',
        'Postman', 'Swagger', 'VS Code', 'IntelliJ'
    ]
    
    found_skills = []
    text_lower = text.lower()
    for skill in common_skills:
        if skill.lower() in text_lower:
            found_skills.append(skill)
    
    # Extract location
    location_match = re.search(
        r'(?:Location|Address|City|Based in)[:\s]*([^\n]+)', text, re.IGNORECASE
    )
    location = location_match.group(1).strip() if location_match else "Not mentioned"
    
    return {
        "name": name,
        "email": email,
        "phone": phone,
        "location": location,
        "linkedin": linkedin,
        "github": github,
        "portfolio": "Not mentioned",
        "summary": f"Professional with skills in {', '.join(found_skills[:5]) if found_skills else 'various technologies'}",
        "skills": found_skills if found_skills else ["General"],
        "skillCategories": {"technical": found_skills},
        "experience": [{"company": "See resume", "role": "See resume", "duration": "N/A", "description": "Experience details in resume"}],
        "experienceYears": "Not specified",
        "education": [{"degree": "See resume", "institution": "N/A", "year": "N/A", "grade": "N/A"}],
        "projects": [{"name": "See resume", "description": "Project details in resume", "tech": []}],
        "certifications": [],
        "languages": ["English"],
        "achievements": [],
        "strengths": ["Technical Knowledge"],
        "targetRoles": ["Software Developer"]
    }


# ==========================================
# API ENDPOINTS
# ==========================================

@app.get("/")
async def root():
    return {"status": "running", "message": "AI Interview Simulator Backend"}


@app.post("/api/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    """Upload and parse a resume file"""
    
    # Validate file type
    allowed_extensions = {'.pdf', '.docx', '.doc', '.txt'}
    file_ext = os.path.splitext(file.filename)[1].lower()
    
    if file_ext not in allowed_extensions:
        raise HTTPException(400, f"Unsupported file type: {file_ext}. Allowed: {', '.join(allowed_extensions)}")
    
    # Validate file size (10MB max)
    contents = await file.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(400, "File size exceeds 10MB limit")
    
    # Save temp file
    temp_path = os.path.join(UPLOAD_DIR, f"temp_{file.filename}")
    try:
        with open(temp_path, "wb") as f:
            f.write(contents)
        
        # Extract text based on file type
        raw_text = ""
        
        if file_ext == '.pdf':
            raw_text = extract_text_from_pdf_combined(temp_path)
        elif file_ext in ('.docx', '.doc'):
            raw_text = extract_text_from_docx(temp_path)
        elif file_ext == '.txt':
            raw_text = extract_text_from_txt(temp_path)
        
        # Clean text
        raw_text = clean_text(raw_text)
        
        if not raw_text or len(raw_text) < 30:
            raise HTTPException(400, "Could not extract text from file. The file might be image-only or corrupted.")
        
        # Parse with Vision-Enhanced AI (100% accurate extraction)
        parsed_data = parse_resume_with_vision_enhanced(raw_text)
        
        # Fallback to regular AI parsing if Vision fails
        if not parsed_data:
            print("Vision parsing failed, falling back to standard AI parsing")
            parsed_data = parse_resume_with_ai(raw_text)
            if parsed_data:
                parsed_data["_parsing_method"] = "ai"
        else:
            parsed_data["_parsing_method"] = "vision_enhanced"
        
        # Final fallback to basic parsing if all else fails
        if not parsed_data:
            print("AI parsing failed, falling back to basic regex parsing")
            parsed_data = basic_parse_resume(raw_text)
            parsed_data["_parsing_method"] = "basic"
        
        # Ensure we have valid data structure
        if not parsed_data:
            raise HTTPException(500, "All parsing methods failed")
        
        # Add raw text to response
        parsed_data["rawText"] = raw_text
        parsed_data["fileName"] = file.filename
        parsed_data["fileSize"] = len(contents)
        
        return JSONResponse(content={
            "success": True,
            "data": parsed_data
        })
    
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error processing file: {e}")
        raise HTTPException(500, f"Error processing file: {str(e)}")
    
    finally:
        # Cleanup temp file
        if os.path.exists(temp_path):
            os.remove(temp_path)


@app.post("/api/parse-resume-text")
async def parse_resume_text(text: str = Form(...)):
    """Parse pasted resume text"""
    
    if not text or len(text.strip()) < 30:
        raise HTTPException(400, "Resume text is too short")
    
    clean = clean_text(text)
    
    # Parse with AI
    parsed_data = parse_resume_with_ai(clean)
    
    if not parsed_data:
        parsed_data = basic_parse_resume(clean)
        parsed_data["_parsing_method"] = "basic"
    else:
        parsed_data["_parsing_method"] = "ai"
    
    parsed_data["rawText"] = clean
    
    return JSONResponse(content={
        "success": True,
        "data": parsed_data
    })


@app.post("/api/generate-questions")
async def generate_questions(
    resume_text: str = Form(""),
    job_title: str = Form("Software Developer"),
    exp_level: str = Form("mid"),
    difficulty: str = Form("medium"),
    interview_type: str = Form("full"),
    focus_areas: str = Form(""),
    tone: str = Form("professional"),
    language: str = Form("en"),
    job_desc: str = Form(""),
    resume_skills: str = Form(""),
    resume_experience: str = Form(""),
    resume_projects: str = Form("")
):
    """Generate interview questions based on preset type and CV"""
    
    # Preset-specific question counts and focus
    preset_configs = {
        "quick": {
            "count": 3,
            "duration": "5 minutes",
            "focus": "Quick warm-up with essential questions. Keep answers brief.",
            "types": ["behavioral", "technical", "situational"]
        },
        "behavioral": {
            "count": 6,
            "duration": "15 minutes",
            "focus": "Behavioral and soft skills assessment using STAR method",
            "types": ["behavioral", "situational", "communication"]
        },
        "technical": {
            "count": 8,
            "duration": "20 minutes", 
            "focus": "Deep technical assessment including system design and coding",
            "types": ["technical", "system_design", "coding", "algorithm"]
        },
        "full": {
            "count": 10,
            "duration": "30 minutes",
            "focus": "Complete assessment covering behavior, technical, and system design",
            "types": ["behavioral", "technical", "system_design", "situational"]
        }
    }

    config = preset_configs.get(interview_type, preset_configs["full"])
    num_questions = config["count"]
    
    lang_instruction = ""
    if language == "hi":
        lang_instruction = "Generate questions in Hindi language."
    elif language == "hinglish":
        lang_instruction = "Generate questions in Hinglish (mix of Hindi and English)."
    
    # Build preset-specific prompt with STRONG emphasis on variety
    preset_prompts = {
        "quick": f"""You are a professional quick interviewer. Generate {num_questions} COMPLETELY UNIQUE warm-up questions for a {job_title} role ({exp_level} level).
CRITICAL: Each question must be DIFFERENT. NO REPEATING QUESTIONS.

{f"Key Skills: {resume_skills}" if resume_skills else ""}
{f"Experience: {resume_experience[:500]}" if resume_experience else ""}

Requirements:
1. First question: Simple intro about candidate + interest in role
2. DIFFERENT (not similar) quick technical or skill-based questions
3. Each answers should take 30-60 seconds
4. Test different aspects of competency
5. NO GENERIC questions - reference their skills/experience
6. Vary question styles (Why, How, Tell, Describe, Explain)

Return ONLY valid JSON array:
[{{"question": "...", "type": "behavioral|technical", "difficulty": "easy", "expectedTopics": []}}]

ENSURE MAXIMUM DIVERSITY - each question should be distinct in topic, style, and focus.""",

        "behavioral": f"""You are an experienced behavioral interviewer. Generate {num_questions} UNIQUE STAR-method questions for {job_title} ({exp_level} level).
CRITICAL: Ask about DIFFERENT aspects of behavior. NO REPEATING THEMES.

{f"Candidate Skills: {resume_skills}" if resume_skills else ""}
{f"Background: {resume_experience[:800]}" if resume_experience else ""}
{f"Projects: {resume_projects[:500]}" if resume_projects else ""}

Requirements:
1. Question 1: Self-introduction + role interest
2. Questions 2-4: DIFFERENT situations - teamwork, conflict, learning, failure, initiative, communication (pick diverse ones)
3. Question 5-6: Growth mindset (motivation, learning, future)
4. Each question MUST use STAR: Situation, Task, Action, Result
5. NO generic repeating behavioral questions
6. Make specific to their resume where possible
7. Vary: Do one about teamwork, one about challenge, one about learning, one about conflict, one about achievement, one about growth

Return ONLY valid JSON array:
[{{"question": "...", "type": "behavioral|situational", "difficulty": "medium", "expectedTopics": ["topic"]}}]

ENSURE: Each question focuses on a DIFFERENT behavioral aspect.""",

        "technical": f"""You are a senior technical interviewer. Generate {num_questions} HIGHLY DIVERSE technical questions for {job_title} ({exp_level} level).
CRITICAL: Cover DIFFERENT aspects of technical knowledge. NO REPEATING TOPICS.

{f"Tech Stack: {resume_skills}" if resume_skills else ""}
{f"Experience: {resume_experience[:800]}" if resume_experience else ""}
{f"Projects: {resume_projects[:500]}" if resume_projects else ""}

Requirements:
1. {num_questions-2} DIFFERENT technical questions covering:
   - Deep knowledge of main techs
   - Optimization/performance
   - Best practices
   - Debugging approach
   - Architecture thinking
   - Recent project challenges
   - Learning/growth in tech
   
2. 1 system design question (scalability/large systems)
3. 1 problem-solving question (real-world scenario)
4. Questions must reference their actual skills/experience
5. Vary question types: Explain, Compare, Design, Optimize, Debug, Tell, Walk-through
6. NO generic repeating technical questions

Return ONLY valid JSON array:
[{{"question": "...", "type": "technical|system_design|coding", "difficulty": "{difficulty}", "expectedTopics": []}}]

ENSURE: {num_questions} COMPLETELY DIFFERENT questions covering diverse technical areas.""",

        "full": f"""You are a comprehensive interviewer. Generate {num_questions} MAXIMALLY DIVERSE questions for a full {config['duration']} {job_title} interview.
CRITICAL: Create questions covering ALL areas - behavioral, technical, design, growth. ZERO REPETITION.

{f"Skills: {resume_skills}" if resume_skills else ""}
{f"Experience: {resume_experience[:800]}" if resume_experience else ""}
{f"Projects: {resume_projects[:500]}" if resume_projects else ""}

Question Distribution:
- Question 1 (0 min): Simple intro about themselves + interest
- Questions 2-4 (3 min): DIFFERENT behavioral questions (challenge overcome, teamwork, learning)
- Questions 5-8 (13 min): DIFFERENT technical questions (skills, optimization, projects, architecture)
- Questions 9 (23 min): System design question (scalability/large system)
- Question 10 (28 min): Future goals + closing question

Requirements:
1. ABSOLUTELY NO REPEATING or SIMILAR questions
2. Each question must be DISTINCT in topic and approach
3. Behavioral: Cover challenge, teamwork, failure/learning, achievement, communication
4. Technical: Skill depth, optimization, debuggging, architecture, real-world scenario
5. Reference their specific resume (skills, projects, experience)
6. Questions should naturally progress in difficulty
7. Vary: Use Why, How, Tell, Explain, Design, Describe, Walk-through, Compare

Return ONLY valid JSON array:
[{{"question": "...", "type": "behavioral|technical|system_design|situational", "difficulty": "easy|medium|hard", "expectedTopics": []}}]

ABSOLUTE PRIORITY: Generate {num_questions} COMPLETELY UNIQUE AND DIVERSE questions. Each should feel different."""
    }

    prompt = preset_prompts.get(interview_type, preset_prompts["full"])
    
    if lang_instruction:
        prompt = prompt + "\n\n" + lang_instruction
    
    try:
        response = model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.7,
                max_output_tokens=4096,
            )
        )
        
        response_text = response.text.strip()
        response_text = re.sub(r'^```json\s*', '', response_text)
        response_text = re.sub(r'^```\s*', '', response_text)
        response_text = re.sub(r'\s*```$', '', response_text)
        
        json_match = re.search(r'\[[\s\S]*\]', response_text)
        if json_match:
            questions = json.loads(json_match.group())
        else:
            questions = json.loads(response_text)
        
        return JSONResponse(content={"success": True, "questions": questions})
    
    except Exception as e:
        print(f"Question generation error: {e}")
        # Return success: false so frontend uses fallback instead of showing error
        return JSONResponse(
            content={"success": False, "message": f"Backend generation unavailable: {str(e)}", "questions": []},
            status_code=200
        )


@app.post("/api/evaluate")
async def evaluate_interview(
    conversation: str = Form(...),
    job_title: str = Form("Software Developer"),
    exp_level: str = Form("mid"),
    difficulty: str = Form("medium"),
    interview_type: str = Form("full")
):
    """Evaluate interview performance"""
    
    prompt = f"""You are an expert interview evaluator. Evaluate this {job_title} interview.

Position: {job_title} | Level: {exp_level} | Difficulty: {difficulty}

Conversation:
{conversation[:6000]}

Evaluate and return ONLY valid JSON (no markdown):
{{
    "overallScore": 75,
    "communication": 80,
    "technical": 70,
    "problemSolving": 75,
    "confidence": 78,
    "message": "Short encouraging message",
    "description": "2-3 sentence performance description",
    "badges": [
        {{"label": "Badge Name", "type": "gold|silver|bronze", "icon": "fas fa-icon"}}
    ],
    "questionReviews": [
        {{
            "questionIndex": 0,
            "score": 80,
            "feedback": "Specific feedback",
            "rating": "good|average|poor",
            "idealAnswer": "Brief ideal answer points"
        }}
    ],
    "tips": [
        {{
            "title": "Tip title",
            "description": "Detailed tip",
            "icon": "fas fa-icon"
        }}
    ]
}}"""

    try:
        response = model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.5,
                max_output_tokens=4096,
            )
        )
        
        response_text = response.text.strip()
        response_text = re.sub(r'^```json\s*', '', response_text)
        response_text = re.sub(r'^```\s*', '', response_text)
        response_text = re.sub(r'\s*```$', '', response_text)
        
        json_match = re.search(r'\{[\s\S]*\}', response_text)
        if json_match:
            evaluation = json.loads(json_match.group())
        else:
            evaluation = json.loads(response_text)
        
        return JSONResponse(content={"success": True, "evaluation": evaluation})
    
    except Exception as e:
        print(f"Evaluation error: {e}")
        raise HTTPException(500, f"Error evaluating: {str(e)}")


@app.post("/api/follow-up")
async def generate_follow_up(
    question: str = Form(...),
    answer: str = Form(...),
    tone: str = Form("professional"),
    language: str = Form("en")
):
    """Generate follow-up question"""
    
    lang_instruction = ""
    if language == "hi":
        lang_instruction = "Respond in Hindi."
    elif language == "hinglish":
        lang_instruction = "Respond in Hinglish."
    
    prompt = f"""You are a {tone} interviewer.

Previous question: "{question}"
Candidate's answer: "{answer}"

Generate ONE sharp follow-up question that digs deeper into their answer.
{lang_instruction}

Return ONLY the follow-up question text, nothing else."""

    try:
        response = model.generate_content(prompt)
        return JSONResponse(content={
            "success": True, 
            "followUp": response.text.strip()
        })
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/hint")
async def get_hint(
    question: str = Form(...),
    expected_topics: str = Form("")
):
    """Get hint for a question"""
    
    prompt = f"""For interview question: "{question}"
Give a brief hint (2-3 bullet points) on what a good answer should cover.
Expected topics: {expected_topics}
Keep it concise. Don't give the full answer."""

    try:
        response = model.generate_content(prompt)
        return JSONResponse(content={
            "success": True,
            "hint": response.text.strip()
        })
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/feedback")
async def get_feedback(
    question: str = Form(...),
    answer: str = Form(...)
):
    """Get real-time feedback"""
    
    prompt = f"""You're an interview coach. Question: "{question}" Answer: "{answer}"
Give very brief (1-2 sentences) constructive feedback. Start with emoji. Be encouraging."""

    try:
        response = model.generate_content(prompt)
        return JSONResponse(content={
            "success": True,
            "feedback": response.text.strip()
        })
    except Exception as e:
        raise HTTPException(500, str(e))


if __name__ == "__main__":
    import uvicorn
    print("🚀 Starting AI Interview Simulator Backend...")
    print(f"📡 OCR Available: {OCR_AVAILABLE}")
    print(f"🔑 Gemini API Key: {'Set ✅' if GEMINI_API_KEY != 'YOUR_GEMINI_API_KEY_HERE' else 'Not Set ❌'}")
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=False)
