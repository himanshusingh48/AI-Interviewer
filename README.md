# 🎯 AI Interview Simulator

An AI-powered interview preparation platform that simulates real interviews using your resume and job description.

## ✨ Features

- 📄 **Resume Parser** - Automatically extracts information from PDF/DOCX resumes
- 🎙️ **AI Interview Simulation** - Generates relevant interview questions based on your skills
- 📝 **Real-time Feedback** - Get instant feedback on your answers
- 🎯 **Customizable Difficulty** - Adjust interview difficulty level
- 💾 **Interview History** - Track all your interview attempts
- 🌐 **Multi-language Support** - Interview in English or Hindi
- ⏱️ **Timed Interviews** - Practice with time constraints

## 🚀 Quick Start

### Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/Aishwary121/Ai-Interviewer.git
   cd Ai-Interviewer
   ```

2. **Set up environment**
   ```bash
   # Create environment file
   cp backend/.env.example backend/.env
   
   # Add your Gemini API key
   # Get from: https://ai.google.dev/
   ```

3. **Install dependencies**
   ```bash
   cd backend
   pip install -r requirements.txt
   cd ..
   ```

4. **Run backend**
   ```bash
   cd backend
   uvicorn main:app --reload --host localhost --port 8000
   ```

5. **Open frontend**
   - Open `index.html` in your browser
   - Or run: `python -m http.server 8000` in root folder
   - Visit: http://localhost:8000

## 🌍 Live Deployment

### Deploy in 10 Minutes

Read the **[DEPLOYMENT.md](DEPLOYMENT.md)** file for step-by-step instructions to:
- Deploy backend on **Render.com** ✅
- Deploy frontend on **Netlify** ✅
- Connect frontend to backend ✅

**Current Status:** Ready for deployment!

## 📋 Project Structure

```
ai-interview-simulator/
├── backend/
│   ├── main.py           # FastAPI backend
│   ├── requirements.txt   # Python dependencies
│   └── uploads/          # Resume upload directory
├── js/
│   ├── app.js            # Main application logic
│   ├── config.js         # Configuration (API URLs, etc.)
│   ├── interview-engine.js
│   └── resume-parser.js
├── css/
│   └── styles.css        # Styling
├── index.html            # Main page
├── interview.html        # Interview page (redirect)
├── results.html          # Results page (redirect)
└── DEPLOYMENT.md         # Deployment guide
```

## 🛠️ Tech Stack

**Frontend:**
- HTML5 / CSS3
- JavaScript (Vanilla)
- PDF.js (for resume parsing)

**Backend:**
- FastAPI (Python)
- Google Gemini API (for AI)
- pdfplumber (for PDF parsing)
- python-docx (for Word document parsing)

## 🔧 Configuration

### Backend Configuration
Edit `backend/main.py` to customize:
- CORS origins (for frontend domain)
- Model selection (Gemini AI)
- Upload directory settings

### Frontend Configuration
Edit `js/config.js` to set:
- Backend API URL
- Debug mode
- Max upload size

## 📚 API Endpoints

### Backend Routes (http://localhost:8000)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/parse-resume` | POST | Parse resume file |
| `/api/generate-questions` | POST | Generate interview questions |
| `/api/evaluate` | POST | Evaluate user's answer |
| `/api/feedback` | POST | Get feedback on answer |
| `/api/hint` | POST | Get hint for question |

## 🔐 Security

- ⚠️ **Note:** API key is currently in `.env` file - should use environment variables in production
- CORS enabled for cross-domain requests
- Input validation on backend

**For Production:**
- Store API keys in Render environment variables
- Use HTTPS only
- Implement authentication if needed

## 📊 Testing

1. Upload a sample resume
2. Fill in job details
3. Start interview
4. Practice answering questions
5. View results and feedback

## 🐛 Troubleshooting

### Backend Issues
- Check if port 8000 is free: `netstat -ano | findstr :8000`
- Verify Gemini API key is valid
- Check Python version: `python --version` (3.8+)

### Frontend Issues
- Check browser console for errors (F12)
- Clear browser cache (Ctrl+Shift+Delete)
- Verify backend URL in `js/config.js`

## 📝 License

This project is open source. Feel free to use and modify!

## 👨‍💻 Author

**Aishwary** - [GitHub Profile](https://github.com/Aishwary121)

## 🤝 Contributing

Contributions are welcome! Feel free to:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 📧 Contact

For questions or feedback:
- GitHub: [@Aishwary121](https://github.com/Aishwary121)
- Repository: [AI-Interviewer](https://github.com/Aishwary121/Ai-Interviewer)

---

**Ready to deploy?** 👉 [See DEPLOYMENT.md](DEPLOYMENT.md)
