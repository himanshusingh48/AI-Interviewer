@echo off
REM Quick deployment checklist for AI Interview Simulator

cls
echo.
echo ========================================================
echo  🚀 AI Interview Simulator - Deployment Checklist
echo ========================================================
echo.
echo ✅ STEP 1: Prepare Backend Configuration
echo    - Gemini API key is ready? (https://ai.google.dev/)
echo    - Located in: backend\.env
echo.
echo ✅ STEP 2: Deploy Backend (Render)
echo    1. Go to: https://render.com
echo    2. New Web Service → Connect GitHub repo
echo    3. Select: Aishwary121/Ai-Interviewer
echo.
echo    Configuration:
echo    - Name: ai-interview-backend
echo    - Runtime: Python
echo    - Build: pip install -r backend/requirements.txt
echo    - Start: uvicorn backend.main:app --host 0.0.0.0 --port $PORT
echo    - Env: GEMINI_API_KEY=^<your_key^>
echo.
echo    ⏳ Wait 3-5 minutes for deployment
echo.
echo ✅ STEP 3: Copy Backend URL
echo    - After deployment, copy your Render URL
echo    - Format: https://ai-interview-backend-xxxxx.onrender.com
echo.
echo ✅ STEP 4: Update Frontend Configuration
echo    - Edit: js\config.js
echo    - Update getBackendUrl() function with your Render URL
echo    - Git push changes
echo.
echo ✅ STEP 5: Deploy Frontend (Netlify)
echo    1. Go to: https://netlify.com
echo    2. Click: New site from Git
echo    3. Select: Aishwary121/Ai-Interviewer
echo.
echo    Configuration:
echo    - Branch: main
echo    - Build: (leave empty)
echo    - Publish: . (root)
echo.
echo    ⏳ Wait 1-2 minutes for deployment
echo.
echo ✅ STEP 6: Test Your App
echo    - Open your Netlify URL
echo    - Upload a resume
echo    - Start an interview
echo    - Check console for errors
echo.
echo ========================================================
echo  🎉 Your app is live!
echo ========================================================
echo.
echo Frontend: https://your-site.netlify.app
echo Backend API: https://your-backend.onrender.com
echo.
echo For detailed guide: See DEPLOYMENT.md
echo.
pause
