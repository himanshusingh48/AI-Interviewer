# 🚀 AI Interview Simulator - Deployment Guide

## Deployed on Render.com + Netlify

### Quick 10-Minute Setup

---

## Part 1: Deploy Backend on Render ⚙️

### Step 1: Prepare Your Render Account
1. Go to https://render.com and sign up (free tier available)
2. Verify your email

### Step 2: Deploy Backend Service
1. Click **"New +"** → **"Web Service"**
2. Click **"Connect a repository"** 
3. Search for `Aishwary121/Ai-Interviewer` and click **"Connect"**
4. Fill in the details:

**Name:** `ai-interview-backend`  
**Runtime:** `Python`  
**Region:** `Singapore` (closest to India)  
**Build Command:** `pip install -r backend/requirements.txt`  
**Start Command:** `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`  

### Step 3: Add Environment Variables
1. Scroll down to **"Environment"**
2. Add new variable:
   - **Key:** `GEMINI_API_KEY`
   - **Value:** Your Gemini API key (from `.env`)

[Get your Gemini API key here](https://ai.google.dev/)

3. Click **"Create Web Service"**
4. **Wait 3-5 minutes** for deployment ✅

### Step 4: Save Your Backend URL
Once deployed, you'll see a URL like:
```
https://ai-interview-backend-xxxxx.onrender.com
```
**Copy this URL** - you'll need it for the frontend.

---

## Part 2: Deploy Frontend on Netlify 🎨

### Step 1: Prepare Frontend Configuration
Before deploying, update your backend URL in the code:

**File:** `js/config.js`

Find this section:
```javascript
// Production (Render):
// BACKEND_URL: 'https://ai-interview-backend-xxxxx.onrender.com',
```

Uncomment and replace with your Render URL:
```javascript
// Production (Render):
BACKEND_URL: 'https://ai-interview-backend-xxxxx.onrender.com',
```

Then update the getBackendUrl() function:
```javascript
if (hostname.includes('netlify') || hostname.includes('github')) {
    return 'https://ai-interview-backend-xxxxx.onrender.com';
}
```

Commit and push to GitHub:
```bash
git add js/config.js
git commit -m "Update backend URL for production"
git push
```

### Step 2: Deploy on Netlify
1. Go to https://netlify.com and click **"Sign up with GitHub"**
2. Authorize Netlify
3. Click **"Add new site"** → **"Import an existing project"**
4. Select your GitHub repository: `Aishwary121/Ai-Interviewer`
5. Fill in deployment settings:

**Branch to deploy:** `main`  
**Build command:** (leave empty - no build needed)  
**Publish directory:** `.` (root folder)  

6. Click **"Deploy site"**
7. **Wait 1-2 minutes** ✅

### Step 3: Get Your Frontend URL
After deployment, you'll see a URL like:
```
https://your-site-name.netlify.app
```

**That's your live application URL!** 🎉

---

## Final Setup: Connect Frontend to Backend

The configuration in `js/config.js` should automatically detect and use your Render backend URL when accessed from Netlify.

If it doesn't work:
1. Open browser DevTools (F12)
2. Go to Console
3. Check if you see: `🔗 Backend URL: https://your-backend.onrender.com/api`

If not:
- Update `js/config.js` with your correct Render backend URL
- Commit and push to GitHub
- Netlify will auto-redeploy

---

## URLs After Deployment

| Component | URL |
|-----------|-----|
| **Frontend (UI)** | https://your-site.netlify.app |
| **Backend (API)** | https://ai-interview-backend-xxxxx.onrender.com |
| **API Endpoint** | https://ai-interview-backend-xxxxx.onrender.com/api |

---

## Testing Your Deployment

1. Open: `https://your-site.netlify.app` in your browser
2. Upload a resume
3. Start an interview
4. Check browser console (F12 → Console) for any errors

**Success indicators:**
- Resume uploads without errors ✅
- Interview questions appear ✅
- Console shows: `🔗 Backend URL: https://ai-interview-backend-xxxxx.onrender.com/api` ✅

---

## Troubleshooting

### ❌ CORS Error
```
Access to XMLHttpRequest blocked by CORS policy
```
**Fix:** Update `js/config.js` with correct backend URL

### ❌ "Backend Unreachable"
**Fix:** 
1. Check Render service is running: https://dashboard.render.com
2. Check Gemini API key is set in Render environment variables
3. Restart Render service: Dashboard → Service → Manual Restart

### ❌ Uploads Not Working
**Limitation:** Render has ephemeral file system. For production:
- Integrate AWS S3 or Google Cloud Storage
- Or use a persistent database

### ❌ API Returns 403 Error
**Fix:** Gemini API key might be invalid
1. Go to Render dashboard
2. Click on `ai-interview-backend` service
3. Go to Environment
4. Verify `GEMINI_API_KEY` is correct
5. Click restart

---

## How to Update Your Code

1. Make changes locally
2. Push to GitHub:
   ```bash
   git add .
   git commit -m "Your changes"
   git push
   ```
3. **Render** auto-redeploys backend (30 seconds)
4. **Netlify** auto-redeploys frontend (1-2 minutes)

---

## Monitoring & Logs

**Render Logs:** https://dashboard.render.com → Service → Logs  
**Netlify Logs:** https://app.netlify.com → Site → Deploys

---

## Free Tier Limits

| Service | Limit |
|---------|-------|
| **Render** | 750 free hours/month (1 service continuous) |
| **Netlify** | 100GB bandwidth/month |
| **Gemini API** | $0 tier available |

---

## Next Steps

- ✅ Deploy backend on Render
- ✅ Deploy frontend on Netlify
- ✅ Connect them
- 🔄 Monitor performance
- 📊 Collect analytics
- 🔐 Add authentication (optional)

---

## Support

- Render Docs: https://render.com/docs
- Netlify Docs: https://docs.netlify.com
- FastAPI: https://fastapi.tiangolo.com/
- GitHub: https://github.com/Aishwary121/Ai-Interviewer

