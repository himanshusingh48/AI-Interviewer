// =============================================
// APPLICATION CONFIGURATION
// =============================================
// This file contains environment-specific configuration

const APP_CONFIG = {
    // Backend API URL - Change this when deploying
    // Local development:
    BACKEND_URL: 'http://localhost:8000',
    
    // Production (Render):
    // BACKEND_URL: 'https://ai-interview-backend-xxxxx.onrender.com',
    
    // Settings
    API_TIMEOUT: 30000,
    MAX_UPLOAD_SIZE: 10 * 1024 * 1024, // 10MB
    ENABLE_DEBUG: true
};

// Auto-detect backend URL based on hostname
function getBackendUrl() {
    const hostname = window.location.hostname;
    
    // Development
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return 'http://localhost:8000';
    }
    
    // Production - Update this based on your deployed backend URL
    // For Render deployment, replace 'your-backend-name' with your actual Render service name
    if (hostname.includes('netlify') || hostname.includes('github')) {
        // Return your Render backend URL here
        return 'https://ai-interview-backend-xxxxx.onrender.com';
    }
    
    // Fallback
    return APP_CONFIG.BACKEND_URL;
}

const API_BASE_URL = getBackendUrl() + '/api';

console.log('🔗 Backend URL:', API_BASE_URL);
