/* ========================================
   AI INTERVIEW SIMULATOR - MAIN APP JS
   ======================================== */

// ==========================================
// CONFIG & STATE
// ==========================================
const APP_STATE = {
    currentStep: 1,
    resumeData: null,
    interviewConfig: {
        type: 'full',
        jobTitle: '',
        expLevel: 'mid',
        jobDesc: '',
        language: 'en',
        voice: 'kore',
        tone: 'professional',
        difficulty: 'medium',
        duration: 20,
        focusAreas: [],
        followUp: true,
        realTimeFeedback: false,
        voiceMode: true,
        cameraMode: false
    },
    interview: {
        isActive: false,
        questions: [],
        currentQuestionIndex: 0,
        answers: [],
        startTime: null,
        timerInterval: null,
        conversationHistory: [],
        cameraStream: null,
        mediaRecorder: null,
        recordedChunks: [],
        cameraActive: false
    },
    results: null,
    history: JSON.parse(localStorage.getItem('interviewHistory') || '[]')
};

// API_BASE_URL is defined in config.js
// const API_BASE_URL = 'http://localhost:8000/api';

// ==========================================
// BACKEND HEALTH CHECK
// ==========================================
async function checkBackendHealth() {
    try {
        console.log('[HEALTH] Checking backend connectivity...');
        const response = await fetch(`${API_BASE_URL.replace('/api', '')}/health`, {
            timeout: 3000
        }).catch(err => {
            console.warn('[HEALTH] Backend health endpoint not found, trying fallback...');
            return null;
        });
        
        if (response) {
            console.log('[HEALTH] Backend is reachable ✅');
            return true;
        }
    } catch (err) {
        console.warn('[HEALTH] Backend unreachable:', err.message);
    }
    return false;
}

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    console.log('✅ App loaded - no splash screen');
    checkBackendHealth(); // Non-blocking health check
    initSidebar();
    initUpload();
    initConfiguration();
    initInterview();
    initResults();
    initModals();
    initTooltips();
});

// ==========================================
// SIDEBAR
// ==========================================
function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebarToggle');
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const overlay = document.getElementById('sidebarOverlay');

    // Desktop toggle
    toggle.addEventListener('click', () => {
        sidebar.classList.toggle('collapsed');
    });

    // Mobile toggle
    mobileBtn.addEventListener('click', () => {
        sidebar.classList.add('mobile-open');
        overlay.classList.add('active');
    });

    // Close on overlay click
    overlay.addEventListener('click', () => {
        sidebar.classList.remove('mobile-open');
        overlay.classList.remove('active');
    });

    // Nav items click handler
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            const id = this.getAttribute('id');

            // If it's a real page link (dashboard.html etc), let it navigate
            if (href && href !== '#' && href !== 'index.html') {
                return; // normal navigation hone do
            }

            e.preventDefault();

            // Remove active from all nav items
            document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
            this.classList.add('active');

            // Close mobile sidebar
            if (window.innerWidth <= 768) {
                sidebar.classList.remove('mobile-open');
                overlay.classList.remove('active');
            }

            // === NAVIGATION LOGIC ===

            // Home - go to step 1 (Upload Resume)
            if (href === 'index.html' || this.querySelector('span')?.textContent === 'Home') {
                goToStep(1);
                return;
            }

            // Interview - go to step 3 if interview active, else step 2
            if (id === 'navInterview' || this.querySelector('span')?.textContent === 'Interview') {
                if (APP_STATE.interview.isActive) {
                    goToStep(3);
                } else if (APP_STATE.resumeData) {
                    goToStep(2);
                } else {
                    showToast('Please upload your resume first', 'warning');
                    goToStep(1);
                }
                return;
            }

            // Handle by text content
            const text = this.querySelector('span')?.textContent?.trim();

            switch(text) {
                case 'Dashboard':
                    if (APP_STATE.resumeData) {
                        goToStep(2);
                    } else {
                        showToast('Please upload your resume first', 'warning');
                        goToStep(1);
                    }
                    break;

                case 'Performance':
                    openModal('analyticsModal');
                    renderAnalytics();
                    break;

                case 'History':
                    openModal('historyModal');
                    renderHistory();
                    break;

                case 'Achievements':
                    if (APP_STATE.results) {
                        goToStep(4);
                    } else {
                        showToast('Complete an interview to see achievements', 'info');
                    }
                    break;

                case 'Settings':
                    showToast('Settings coming soon!', 'info');
                    break;

                case 'Help':
                    showToast('Help & documentation coming soon!', 'info');
                    break;

                default:
                    break;
            }
        });
    });
}

// ==========================================
// STEP MANAGEMENT
// ==========================================
function goToStep(stepNum) {
    if (stepNum < 1 || stepNum > 4) return;

    APP_STATE.currentStep = stepNum;

    // Update step indicators
    document.querySelectorAll('.step').forEach((step, index) => {
        const sNum = index + 1;
        step.classList.remove('active', 'completed');
        if (sNum < stepNum) step.classList.add('completed');
        if (sNum === stepNum) step.classList.add('active');
    });

    // Update step lines
    document.querySelectorAll('.step-line').forEach((line, index) => {
        line.classList.toggle('active', index < stepNum - 1);
    });

    // Show correct content
    document.querySelectorAll('.step-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`step${stepNum}Content`).classList.add('active');

    // Stop timer if leaving interview step
    if (stepNum !== 3 && APP_STATE.interview.timerInterval) {
        // Don't stop if interview is active, just navigating
        // But if going to results or home, stop
        if (stepNum === 4 || stepNum === 1) {
            stopTimer();
        }
    }

    // Update sidebar active state
    updateSidebarActive(stepNum);

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateSidebarActive(stepNum) {
    // Remove active from all nav items
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    // Map step to nav item
    let targetText = '';
    switch(stepNum) {
        case 1: targetText = 'Home'; break;
        case 2: targetText = 'Dashboard'; break;
        case 3: targetText = 'Interview'; break;
        case 4: targetText = 'Achievements'; break;
    }

    // Find and activate matching nav item
    document.querySelectorAll('.nav-item').forEach(item => {
        const text = item.querySelector('span')?.textContent?.trim();
        if (text === targetText) {
            item.classList.add('active');
        }
    });
}

// Step click handler
document.querySelectorAll('.step').forEach(step => {
    step.addEventListener('click', function() {
        const stepNum = parseInt(this.dataset.step);
        if (stepNum <= APP_STATE.currentStep) {
            goToStep(stepNum);
        }
    });
});

// ==========================================
// FILE UPLOAD & RESUME PARSING
// ==========================================
function initUpload() {
    console.log('[UPLOAD] Initializing upload...');
    
    const uploadArea = document.getElementById('uploadArea');
    const resumeInput = document.getElementById('resumeInput');
    const browseBtn = document.getElementById('browseBtn');
    const uploadProgress = document.getElementById('uploadProgress');
    const resumePreview = document.getElementById('resumePreview');
    const removeFileBtn = document.getElementById('removeFile');
    const continueBtn = document.getElementById('continueToConfig');
    const parseTextBtn = document.getElementById('parseTextBtn');

    // Check if elements exist
    if (!resumeInput) {
        console.error('[UPLOAD] resumeInput element not found!');
        return;
    }
    if (!browseBtn) {
        console.error('[UPLOAD] browseBtn element not found!');
        return;
    }

    console.log('[UPLOAD] Elements found, setting up listeners...');

    // Browse button - make it clickable
    browseBtn.addEventListener('click', (e) => {
        console.log('[UPLOAD] Browse button clicked');
        e.preventDefault();
        e.stopPropagation();
        resumeInput.click();
        console.log('[UPLOAD] File input clicked');
    });

    // Upload area click
    if (uploadArea) {
        uploadArea.addEventListener('click', () => {
            console.log('[UPLOAD] Upload area clicked');
            resumeInput.click();
        });
    }

    // Drag & Drop
    if (uploadArea) {
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.classList.add('drag-over');
        });

        uploadArea.addEventListener('dragleave', () => {
            uploadArea.classList.remove('drag-over');
        });

        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file) handleFileUpload(file);
        });
    }

    // File input change
    resumeInput.addEventListener('change', (e) => {
        console.log('[UPLOAD] File selected:', e.target.files);
        const file = e.target.files[0];
        if (file) {
            console.log('[UPLOAD] File details:', file.name, file.size, file.type);
            handleFileUpload(file);
        }
    });

    // Remove file
    if (removeFileBtn) {
        removeFileBtn.addEventListener('click', () => {
            resetUpload();
        });
    }

    // Continue to config
    if (continueBtn) {
        continueBtn.addEventListener('click', () => {
            goToStep(2);
            populateConfigFromResume();
        });
    }

    // Parse text button
    if (parseTextBtn) {
        parseTextBtn.addEventListener('click', () => {
            const text = document.getElementById('resumeText')?.value?.trim();
            if (!text) {
                showToast('Please paste your resume content first', 'warning');
                return;
            }
            parseResumeText(text);
        });
    }

    console.log('[UPLOAD] Upload initialization complete');
}

async function handleFileUpload(file) {
    console.log('[UPLOAD] File selected:', file.name, file.size, 'bytes');

    const allowedTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain'
    ];

    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|docx?|txt)$/i)) {
        console.error('[UPLOAD] Invalid file type');
        showToast('❌ Please upload a PDF, DOCX, or TXT file', 'error');
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        console.error('[UPLOAD] File too large');
        showToast('❌ File size should be less than 10MB', 'error');
        return;
    }

    try {
        // Show progress UI
        const uploadArea = document.getElementById('uploadArea');
        const uploadProgress = document.getElementById('uploadProgress');

        if (uploadArea) uploadArea.classList.add('hidden');
        if (uploadProgress) uploadProgress.classList.remove('hidden');

        // Update file details
        const fileNameEl = document.getElementById('fileName');
        const fileSizeEl = document.getElementById('fileSize');
        if (fileNameEl) fileNameEl.textContent = file.name;
        if (fileSizeEl) fileSizeEl.textContent = formatFileSize(file.size);

        // Set file icon
        const fileIcon = uploadProgress?.querySelector('.file-icon i');
        if (fileIcon) {
            if (file.name.endsWith('.pdf')) {
                fileIcon.className = 'fas fa-file-pdf';
                fileIcon.parentElement.style.background = '#FEE2E2';
                fileIcon.style.color = '#EF4444';
            } else if (file.name.match(/\.docx?$/i)) {
                fileIcon.className = 'fas fa-file-word';
                fileIcon.parentElement.style.background = '#DBEAFE';
                fileIcon.style.color = '#3B82F6';
            } else {
                fileIcon.className = 'fas fa-file-alt';
                fileIcon.parentElement.style.background = '#E2E8F0';
                fileIcon.style.color = '#64748B';
            }
        }

        // Simulate progress
        await simulateProgress();

        console.log('[UPLOAD] Sending file to backend for Vision-enhanced parsing...');
        
        // Send file to backend API for Gemini Vision parsing
        try {
            const formData = new FormData();
            formData.append('file', file);

            const backendUrl = `${getBackendUrl()}/parse-resume`;
            console.log('[UPLOAD] Using backend URL:', backendUrl);

            const apiResponse = await fetch(backendUrl, {
                method: 'POST',
                body: formData
            });

            if (!apiResponse.ok) {
                throw new Error(`Backend error: ${apiResponse.statusText}`);
            }

            const result = await apiResponse.json();
            
            if (result.success && result.data) {
                const parsedData = result.data;
                APP_STATE.resumeData = parsedData;
                console.log('[UPLOAD] Backend Vision parsing complete:', parsedData);
                displayParsedResume(parsedData);
                showToast('✅ Resume parsed with Vision AI!', 'success');
            } else {
                throw new Error('Invalid response from backend');
            }
        } catch (apiErr) {
            console.warn('[UPLOAD] Backend parsing failed, falling back to local parsing:', apiErr);
            
            // Fallback: Extract text locally and parse with basicResumeParse
            let text = '';
            try {
                if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
                    text = await extractPDFText(file);
                } else if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
                    text = await file.text();
                } else {
                    text = await file.text().catch(() => '');
                }
            } catch (err) {
                console.error('[UPLOAD] Error reading file:', err);
                text = '';
            }

            // Parse resume locally
            if (text && text.trim().length > 50) {
                const parsedData = basicResumeParse(text);
                parsedData.rawText = text;
                APP_STATE.resumeData = parsedData;
                console.log('[UPLOAD] Local fallback parsing complete');
                displayParsedResume(parsedData);
                showToast('✅ Resume loaded (local parsing)', 'success');
            } else {
                console.error('[UPLOAD] Could not extract text from file');
                showToast('❌ Could not read file. Please paste your resume text instead.', 'error');
                resetUpload();
            }
        }

    } catch (err) {
        console.error('[UPLOAD] Error:', err);
        showToast('❌ Upload failed. Please try again.', 'error');
        resetUpload();
    }
}

async function extractPDFText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                const typedArray = new Uint8Array(e.target.result);
                const pdf = await pdfjsLib.getDocument(typedArray).promise;
                let text = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();
                    text += content.items.map(item => item.str).join(' ') + '\n';
                }
                resolve(text);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

async function readDocxAsText(file) {
    // Basic text extraction - for full DOCX support, use mammoth.js
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const text = e.target.result;
                // Try to extract readable text
                const cleanText = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                resolve(cleanText);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsText(file);
    });
}

async function simulateProgress() {
    return new Promise(resolve => {
        try {
            const fill = document.getElementById('progressFill');
            const text = document.getElementById('progressText');
            
            if (!fill || !text) {
                console.warn('[PROGRESS] Progress elements not found, skipping animation');
                resolve();
                return;
            }

            let progress = 0;
            const interval = setInterval(() => {
                progress += Math.random() * 15 + 5;
                if (progress >= 100) {
                    progress = 100;
                    clearInterval(interval);
                    text.textContent = 'Processing complete!';
                    fill.style.width = '100%';
                    setTimeout(resolve, 300);
                } else {
                    fill.style.width = progress + '%';
                    text.textContent = `Processing... ${Math.round(progress)}%`;
                }
            }, 200);
        } catch (err) {
            console.error('[PROGRESS] Error in simulation:', err);
            resolve();
        }
    });
}

async function parseResumeText(text) {
    console.log('[PARSE TEXT] Starting with', text.length, 'characters');

    if (!text || text.trim().length < 50) {
        showToast('⬅️ Please paste your resume content first', 'warning');
        return;
    }

    try {
        // Parse with local function
        console.log('[PARSE TEXT] Using local parsing...');
        const parsedData = basicResumeParse(text);
        parsedData.rawText = text;
        
        console.log('[PARSE TEXT] Parsed data:', parsedData);
        APP_STATE.resumeData = parsedData;
        
        // Display the parsed resume
        displayParsedResume(parsedData);
        showToast('✅ Resume parsed!', 'success');
        
        console.log('[PARSE TEXT] Complete - resume displayed');
    } catch (err) {
        console.error('[PARSE TEXT] Error:', err);
        showToast('❌ Error parsing resume', 'error');
    }
}

async function parseResumeWithAI(text) {
    const prompt = `Parse this resume and extract information in JSON format. Return ONLY valid JSON, no markdown:
{
    "name": "Full Name",
    "email": "email@example.com",
    "phone": "phone number",
    "skills": ["skill1", "skill2", "skill3"],
    "experience": "Brief summary of work experience",
    "experienceYears": "X years",
    "education": "Highest education",
    "projects": "Brief summary of key projects",
    "projectsList": ["Project 1 name", "Project 2 name"],
    "summary": "2 line professional summary",
    "strengths": ["strength1", "strength2"],
    "targetRoles": ["possible role 1", "possible role 2"]
}

Resume Text:
${text.substring(0, 5000)}`;

    const response = await callGeminiAPI(prompt);
    
    // Extract JSON from response
    let jsonStr = response;
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        jsonStr = jsonMatch[0];
    }
    
    return JSON.parse(jsonStr);
}

function basicResumeParse(text) {
    const emailMatch = text.match(/[\w.-]+@[\w.-]+\.\w+/);
    const phoneMatch = text.match(/[\+]?[(]?[0-9]{3}[)]?[-\s.]?[0-9]{3}[-\s.]?[0-9]{4,6}/);
    
    // Common skills to look for
    const commonSkills = [
        'JavaScript', 'Python', 'Java', 'C++', 'C#', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Go',
        'React', 'Angular', 'Vue', 'Node.js', 'Express', 'Django', 'Flask', 'Spring',
        'HTML', 'CSS', 'TypeScript', 'SQL', 'MongoDB', 'PostgreSQL', 'MySQL', 'Redis',
        'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Git', 'Linux',
        'Machine Learning', 'AI', 'Data Science', 'Deep Learning', 'NLP',
        'REST API', 'GraphQL', 'Microservices', 'CI/CD', 'Agile', 'Scrum',
        'React Native', 'Flutter', 'iOS', 'Android', 'Firebase',
        'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'Scikit-learn',
        'Figma', 'Photoshop', 'UI/UX', 'Tailwind', 'Bootstrap', 'SASS',
        'Next.js', 'Nuxt.js', 'Svelte', 'Rust', 'Scala', 'R',
        'Blockchain', 'Solidity', 'Web3', 'DevOps', 'Jenkins', 'Terraform'
    ];
    
    const foundSkills = commonSkills.filter(skill => 
        text.toLowerCase().includes(skill.toLowerCase())
    );

    // Try to extract name - most aggressive PDF approach
    const lines = text.split(/[\n\r]+/).map(l => l.trim()).filter(l => l.length > 0);
    let name = 'Candidate';
    
    // Strategy 1: Look for capitalized words that look like names (2-3 capital letters in a row)
    const namePattern = text.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/m);
    if (namePattern && namePattern[1] && namePattern[1].length > 3 && namePattern[1].length < 60) {
        const potentialName = namePattern[1].trim();
        // Check if it's not a common word
        if (!potentialName.match(/^(PROFESSIONAL|EDUCATION|SKILLS|EXPERIENCE|CONTACT|TECHNICAL|SUMMARY|OBJECTIVE|Technical|Specialization|LinkedIn|GitHub)/i)) {
            name = potentialName;
        }
    }
    
    // Strategy 2: If that didn't work, look for text before email
    if (name === 'Candidate') {
        const emailIndex = text.indexOf(emailMatch?.[0] || 'no-email@example.com');
        if (emailIndex > 20) {
            // Look back from email to find a name
            const textBeforeEmail = text.substring(Math.max(0, emailIndex - 200), emailIndex);
            const nameBeforeEmailMatch = textBeforeEmail.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s*$/);
            if (nameBeforeEmailMatch && nameBeforeEmailMatch[1]) {
                name = nameBeforeEmailMatch[1];
            }
        }
    }
    
    // Strategy 3: Look through first few lines more carefully
    if (name === 'Candidate') {
        for (let i = 0; i < Math.min(lines.length, 20); i++) {
            const line = lines[i];
            // Skip obvious non-name lines
            if (line.match(/^(PROFESSIONAL|EDUCATION|SKILLS|EXPERIENCE|CONTACT|Technical|Specialization|linkedin|github|email|phone)/i) ||
                line.includes('@') ||
                line.match(/\d/) ||
                line.length < 3 ||
                line.length > 80) {
                continue;
            }
            
            // Check if line is mostly uppercase or mostly lowercase names
            if (line.match(/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*$/)) {
                name = line;
                break;
            }
            // Also check for all-caps names (AISHWARY, JOHN SMITH, etc)
            if (line.match(/^[A-Z]{2,}(?:\s+[A-Z]{2,})*$/) && line.length > 3 && line.length < 40) {
                name = line.charAt(0) + line.slice(1).toLowerCase();
                break;
            }
        }
    }

    // Extract PROFESSIONAL SUMMARY
    let summary = '';
    const summaryMatch = text.match(/PROFESSIONAL\s+SUMMARY\s*(.+?)(?=\n\s*[A-Z\W]+SKILLS|TECHNICAL|SKILLS|$)/is);
    if (summaryMatch) {
        summary = summaryMatch[1].trim().split('\n')[0].substring(0, 150);
    }
    if (!summary) {
        summary = 'Professional with expertise in ' + (foundSkills.slice(0, 3).join(', ') || 'various technologies');
    }

    // Extract EDUCATION - enhanced for better extraction
    let educationList = [];
    
    // Normalize text for better matching (reduce multiple spaces)
    const normalizedText = text.replace(/\s+/g, ' ');
    
    // Pattern 1: Look for explicit EDUCATION section
    const eduSectionMatch = text.match(/(?:EDUCATION|ACADEMIC|QUALIFICATIONS?)[^\n]*\n([\s\S]*?)(?=\n\s*(?:EXPERIENCE|PROJECT|SKILL|CERTIFICATE|TRAINING|$))/i);
    if (eduSectionMatch) {
        const eduContent = eduSectionMatch[1];
        // Extract individual education entries
        const eduEntries = eduContent.split(/[\n•\-]/).filter(l => l.trim().length > 8);
        educationList.push(...eduEntries.slice(0, 5).map(e => e.trim()));
    }
    
    // Pattern 2: Look for Bachelor/Master/Associate degrees with flexible matching
    if (educationList.length === 0) {
        const degreeMatches = normalizedText.match(/(?:bachelor|master|associate|phd|b\.?tech|m\.?tech|b\.?s|m\.?s|b\.?e|m\.?e|btech|mtech|bs|ms|be|me)\s+(?:in|of)?\s+([A-Za-z\s&()-]+?)(?:\s*,|\s*\(|\s*from|\s+-|202[0-9]|$)/gi);
        if (degreeMatches) {
            educationList.push(...degreeMatches.slice(0, 3).map(m => m.trim()));
        }
    }

    // Pattern 3: Look for university/college names
    if (educationList.length === 0) {
        const universityPattern = /(?:university|college|institute|school|academy)[^.\n]{5,120}/gi;
        const univMatches = text.match(universityPattern);
        if (univMatches) {
            educationList.push(...univMatches.slice(0, 3).map(m => m.trim()));
        }
    }
    
    const educationText = educationList.length > 0 ? 
        educationList.map(e => e.trim()).filter(e => e.length > 5).join(' • ').substring(0, 400) : 'Education details found in resume';

    // Extract EXPERIENCE - much more flexible for PDFs without clear structure
    let experienceList = [];
    let experienceYears = 'Not specified';
    
    // Pattern 1: Look for explicit work experience section
    const expSectionPatterns = [
        /(?:PROFESSIONAL\s+EXPERIENCE|WORK\s+EXPERIENCE|EXPERIENCE)\s*\n([\s\S]*?)(?=\n\s*(?:EDUCATION|PROJECT|SKILL|$))/i,
    ];
    
    let foundInSection = false;
    for (const pattern of expSectionPatterns) {
        const expMatch = text.match(pattern);
        if (expMatch) {
            foundInSection = true;
            const expText = expMatch[1] || expMatch[0];
            // Look for job titles and positions
            const jobMatches = expText.match(/(?:Software|Developer|Engineer|Manager|Lead|Designer|Analyst|Architect|Senior|Junior|Intern|Associate|Consultant)[^.\n]*/gi);
            if (jobMatches) {
                experienceList = jobMatches.slice(0, 5);
            }
            // Extract years
            const yearsMatch = expText.match(/(\d+)\+?\s*years?/i);
            if (yearsMatch) {
                experienceYears = yearsMatch[1] + '+ years';
            }
        }
    }
    
    // Pattern 2: If no explicit section found, look for job titles/roles anywhere
    if (!foundInSection) {
        const jobTitleKeywords = ['software engineer', 'developer', 'engineer', 'manager', 'lead', 'designer', 'analyst', 'architect', 'senior', 'junior', 'intern', 'associate', 'consultant', 'specialist', 'coordinator', 'technician', 'administrator'];
        for (const keyword of jobTitleKeywords) {
            const jobPattern = new RegExp(`${keyword}[^.\\n]{0,100}`, 'gi');
            const matches = text.match(jobPattern);
            if (matches) {
                experienceList.push(...matches.slice(0, 3));
                if (experienceList.length > 0) break;
            }
        }
    }
    
    // Pattern 3: Look for date patterns that indicate experience (e.g., "Jan 2021 - Present", "2021-2023")
    const dateMatches = text.match(/(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)?\s*\d{4}\s*[-–]\s*(?:Present|Current|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|December)?\s*\d{0,4}/g);
    if (dateMatches && dateMatches.length > 0) {
        // If we found date patterns, likely has experience
        experienceYears = dateMatches.length + ' roles';
    }
    
    const experienceText = experienceList.length > 0 ? 
        experienceList.slice(0, 5).map(e => e.trim()).join(' • ') : (experienceYears !== 'Not specified' ? `${experienceYears} experience` : 'Experience details found in resume');

    // Extract PROJECTS - very flexible for PDFs
    let projectList = [];
    
    // Pattern 1: Look for project-related mentions
    const projectKeywords = ['project', 'portfolio', 'built', 'developed', 'created', 'designed', 'implemented', 'worked on', 'contributed'];
    const projectMatches = normalizedText.match(new RegExp(`(?:${projectKeywords.join('|')})[^.]{5,150}`, 'gi'));
    if (projectMatches) {
        projectList.push(...projectMatches.slice(0, 5).map(m => m.trim()));
    }
    
    // Pattern 2: Look for project section
    if (projectList.length === 0) {
        const projSection = normalizedText.match(/projects?[^]*?(?:experience|education|skill|certificate|$)/i);
        if (projSection) {
            const projLines = projSection[0]
                .split(/[,;•-]/)
                .filter(l => l.trim().length > 5 && l.trim().length < 150)
                .map(l => l.trim())
                .slice(1, 6);  // Skip first line which is usually just "Projects"
            projectList.push(...projLines);
        }
    }
    
    const projectsText = projectList.length > 0 ? 
        projectList.map(p => p.replace(/^[•\-\s]+/, '').trim()).filter(p => p.length > 3).join(' • ').substring(0, 400) : 'Project details found in resume';

    // Extract TRAINING - aggressive extraction for any training/course mentioned
    let trainingList = [];
    
    // Pattern 1: Look for training section with flexible matching
    const trainingSectionMatch = text.match(/(?:TRAINING|COURSES?|PROFESSIONAL\s+DEVELOPMENT|COURSEWORK)[^\n]*\n([\s\S]*?)(?=\n\s*(?:CERTIFICATE|PROJECT|SKILL|EXPERIENCE|EDUCATION|$))/i);
    if (trainingSectionMatch) {
        const trainingContent = trainingSectionMatch[1];
        // Extract individual training entries
        const trainingEntries = trainingContent.split(/[\n•\-]/).filter(l => l.trim().length > 10);
        trainingList.push(...trainingEntries.slice(0, 5).map(e => e.trim()));
    }
    
    // Pattern 2: Look for company | course pattern (like "Gokboru Tech | Frontend using React Js")
    const companyCoursePairs = text.match(/([A-Za-z\s&()]+?)\s*\|\s*([A-Za-z\s\()/&.+-]+?)(?:\s*\||$)/gi);
    if (companyCoursePairs && trainingList.length === 0) {
        trainingList.push(...companyCoursePairs.slice(0, 3).map(p => p.replace(/\|\s*$/, '').trim()));
    }
    
    // Pattern 3: Look for edtech platforms or training organizations
    if (trainingList.length === 0) {
        const trainingOrgPatterns = text.match(/(Gokboru|Udemy|Coursera|LinkedIn Learning|Pluralsight|Codecademy|Treehouse|DataCamp|HackerRank)[^.\n]{5,120}/gi);
        if (trainingOrgPatterns) {
            trainingList.push(...trainingOrgPatterns.slice(0, 3));
        }
    }
    
    const trainingText = trainingList.length > 0 ? 
        trainingList.map(t => t.trim()).filter(t => t.length > 5).join(' • ').substring(0, 400) : 'Training information found in resume';

    // Extract CERTIFICATES - comprehensive extraction
    let certificatesList = [];
    
    // Pattern 1: Look for CERTIFICATES section
    const certificateSectionMatch = text.match(/(?:CERTIFICATIONS?|CREDENTIALS?)[^\n]*\n([\s\S]*?)(?=\n\s*(?:PROJECT|SKILL|TRAINING|EXPERIENCE|EDUCATION|$))/i);
    if (certificateSectionMatch) {
        const certContent = certificateSectionMatch[1];
        // Extract individual certificate entries
        const certEntries = certContent.split(/[\n•\-]/).filter(l => l.trim().length > 8);
        certificatesList.push(...certEntries.slice(0, 5).map(e => e.trim()));
    }
    
    // Pattern 2: Look for certificate patterns like "Certificate Name | Organization"
    const certPairs = text.match(/([A-Za-z0-9\s&()]+?)\s*\|\s*([A-Z][A-Za-z0-9\s&()]*)/g);
    if (certPairs && certificatesList.length === 0) {
        certificatesList.push(...certPairs.slice(0, 5).map(p => p.trim()).filter(p => p.length > 10));
    }
    
    // Pattern 3: Look for certification organization keywords
    if (certificatesList.length === 0) {
        const certOrgPatterns = text.match(/(NPTEL|HackerRank|HACKERRANK|Coursera|Udemy|LinkedIn|AWS|Google Cloud|Azure|Microsoft)[^.\n]{5,120}/gi);
        if (certOrgPatterns) {
            certificatesList.push(...certOrgPatterns.slice(0, 5));
        }
    }
    
    const certificatesText = certificatesList.length > 0 ? 
        certificatesList.map(c => c.trim()).filter(c => c.length > 5).join(' • ').substring(0, 400) : 'Certificates found in resume';

    // Extract more detailed info based on keywords
    let strengths = ['Technical Knowledge', 'Problem Solving'];
    if (foundSkills.length > 0) {
        strengths.push('Proficient in ' + (foundSkills[0] || 'programming'));
    }
    if (text.toLowerCase().includes('lead') || text.toLowerCase().includes('architect')) {
        strengths.push('Technical Leadership');
    }
    if (text.toLowerCase().includes('mentor') || text.toLowerCase().includes('team')) {
        strengths.push('Team Collaboration');
    }

    // Determine target roles
    let targetRoles = ['Software Developer'];
    if (foundSkills.some(s => s.match(/React|Vue|Angular|CSS|HTML/))) targetRoles.push('Frontend Developer');
    if (foundSkills.some(s => s.match(/Node|Express|Django|Flask|Backend/))) targetRoles.push('Backend Developer');
    if (foundSkills.some(s => s.match(/AWS|Azure|Docker|Kubernetes|DevOps/))) targetRoles.push('DevOps Engineer');
    if (foundSkills.some(s => s.match(/Machine Learning|AI|Data|TensorFlow|Pandas/))) targetRoles.push('ML Engineer');
    if (foundSkills.some(s => s.match(/Figma|UI|Design|UX/))) targetRoles.push('Designer');

    return {
        name: name,
        email: emailMatch ? emailMatch[0] : 'Not found',
        phone: phoneMatch ? phoneMatch[0] : 'Not found',
        skills: foundSkills.length > 0 ? foundSkills : ['General'],
        experience: experienceText,
        experienceYears: experienceYears,
        education: educationText,
        projects: projectsText,
        training: trainingText,
        certificates: certificatesText,
        projectsList: projectList,
        trainingList: trainingList,
        certificatesList: certificatesList,
        educationList: educationList,
        experienceList: experienceList,
        summary: summary,
        strengths: strengths,
        targetRoles: targetRoles
    };
}

function displayParsedResume(data) {
    console.log('[DISPLAY] Starting displayParsedResume with CV format:', data);

    try {
        const preview = document.getElementById('resumePreview');
        if (!preview) {
            console.error('[DISPLAY] resumePreview element not found');
            return;
        }

        // Populate CV Header
        const cvName = document.getElementById('cvName');
        if (cvName) cvName.textContent = data.name || 'Candidate';

        // Build contact line
        const contactParts = [];
        if (data.email) contactParts.push(`Email: ${data.email}`);
        if (data.phone) contactParts.push(`Mobile: ${data.phone}`);
        if (data.linkedin) contactParts.push(`LinkedIn: ${data.linkedin}`);
        if (data.github) contactParts.push(`GitHub: ${data.github}`);
        
        const cvContactLine = document.getElementById('cvContactLine');
        if (cvContactLine) {
            cvContactLine.textContent = contactParts.length > 0 ? contactParts.join(' | ') : 'Contact information';
        }

        // Populate Skills Section
        const cvSkillsContent = document.getElementById('cvSkillsContent');
        if (cvSkillsContent) {
            if (Array.isArray(data.skills) && data.skills.length > 0) {
                // Group skills by category if available
                let skillsHtml = '';
                
                // Languages
                const languages = ['C++', 'Java', 'JavaScript', 'C', 'Python', 'HTML', 'CSS', 'SQL', 'Node Js'].filter(s => 
                    data.skills.some(sk => sk.toLowerCase() === s.toLowerCase())
                );
                if (languages.length > 0) {
                    skillsHtml += `<div class="cv-skill-category"><span class="cv-skill-label">• Languages:</span> <span class="cv-skill-items">${languages.join(', ')}</span></div>`;
                }
                
                // Frameworks
                const frameworks = ['React', 'React Js', 'Vue', 'Angular'].filter(s => 
                    data.skills.some(sk => sk.toLowerCase().includes(s.toLowerCase()))
                );
                if (frameworks.length > 0) {
                    skillsHtml += `<div class="cv-skill-category"><span class="cv-skill-label">• Frameworks:</span> <span class="cv-skill-items">${frameworks.join(', ')}</span></div>`;
                }
                
                // Tools & Others
                const tools = ['Git', 'Figma', 'Mongo DB', 'MySQL', 'VS Code'].filter(s => 
                    data.skills.some(sk => sk.toLowerCase().includes(s.toLowerCase()))
                );
                if (tools.length > 0) {
                    skillsHtml += `<div class="cv-skill-category"><span class="cv-skill-label">• Tools:</span> <span class="cv-skill-items">${tools.join(', ')}</span></div>`;
                }
                
                // Other skills
                const others = data.skills.filter(s => ![...languages, ...frameworks, ...tools].includes(s) && s.length < 50);
                if (others.length > 0) {
                    skillsHtml += `<div class="cv-skill-category"><span class="cv-skill-label">• Other:</span> <span class="cv-skill-items">${others.slice(0, 5).join(', ')}</span></div>`;
                }
                
                cvSkillsContent.innerHTML = skillsHtml || data.skills.slice(0, 10).join(', ');
            } else {
                cvSkillsContent.textContent = 'Skills not specified';
            }
        }

        // Populate Work Experience Section
        const cvExperienceContent = document.getElementById('cvExperienceContent');
        if (cvExperienceContent) {
            let expHtml = '';
            
            // Try using the text version first (more robust)
            if (data.experience && typeof data.experience === 'string' && data.experience.length > 10) {
                expHtml = `<div class="cv-job"><div class="cv-job-title">${data.experience}</div></div>`;
            } else if (data.experienceList && Array.isArray(data.experienceList) && data.experienceList.length > 0) {
                // Use array version if available
                data.experienceList.forEach(exp => {
                    if (typeof exp === 'string' && exp.trim().length > 0) {
                        expHtml += `<div class="cv-job"><div class="cv-job-title">${exp.trim()}</div></div>`;
                    }
                });
            }
            
            cvExperienceContent.innerHTML = expHtml || `<div>Experience details found in resume</div>`;
        }

        // Populate Projects Section
        const cvProjectsContent = document.getElementById('cvProjectsContent');
        if (cvProjectsContent) {
            let projHtml = '';
            
            // Try using text version first
            if (data.projects && typeof data.projects === 'string' && data.projects.length > 10) {
                projHtml = `<div class="cv-job"><div class="cv-job-title">${data.projects}</div></div>`;
            } else if (data.projectsList && Array.isArray(data.projectsList) && data.projectsList.length > 0) {
                // Use array version
                data.projectsList.forEach(proj => {
                    if (typeof proj === 'string' && proj.trim().length > 5) {
                        projHtml += `<div class="cv-job"><div class="cv-job-title">${proj.trim()}</div></div>`;
                    }
                });
            }
            
            cvProjectsContent.innerHTML = projHtml || `<div>Project details found in resume</div>`;
        }

        // Populate Training Section
        const cvTrainingContent = document.getElementById('cvTrainingContent');
        if (cvTrainingContent) {
            let trainingHtml = '';
            
            // Try using text version first
            if (data.training && typeof data.training === 'string' && data.training.length > 10) {
                trainingHtml = `<div class="cv-job"><div class="cv-job-title">${data.training}</div></div>`;
            } else if (data.trainingList && Array.isArray(data.trainingList) && data.trainingList.length > 0) {
                // Use array version
                data.trainingList.forEach(training => {
                    if (typeof training === 'string' && training.trim().length > 5) {
                        trainingHtml += `<div class="cv-job"><div class="cv-job-title">• ${training.trim()}</div></div>`;
                    }
                });
            }
            
            cvTrainingContent.innerHTML = trainingHtml || `<div>Training information found in resume</div>`;
        }

        // Populate Certificates Section
        const cvCertificatesContent = document.getElementById('cvCertificatesContent');
        if (cvCertificatesContent) {
            let certHtml = '';
            
            // Try using text version first
            if (data.certificates && typeof data.certificates === 'string' && data.certificates.length > 10) {
                certHtml = `<div class="cv-job"><div class="cv-job-title">${data.certificates}</div></div>`;
            } else if (data.certificatesList && Array.isArray(data.certificatesList) && data.certificatesList.length > 0) {
                // Use array version
                data.certificatesList.forEach(cert => {
                    if (typeof cert === 'string' && cert.trim().length > 5) {
                        certHtml += `<div class="cv-job"><div class="cv-job-title">• ${cert.trim()}</div></div>`;
                    }
                });
            }
            
            cvCertificatesContent.innerHTML = certHtml || `<div>Certificates found in resume</div>`;
        }

        // Populate Education Section
        const cvEducationContent = document.getElementById('cvEducationContent');
        if (cvEducationContent) {
            let eduHtml = '';
            
            // Try using text version first
            if (data.education && typeof data.education === 'string' && data.education.length > 10) {
                eduHtml = `<div class="cv-education"><div class="cv-education-title">${data.education}</div></div>`;
            } else if (data.educationList && Array.isArray(data.educationList) && data.educationList.length > 0) {
                // Use array version
                data.educationList.forEach(edu => {
                    if (typeof edu === 'string' && edu.trim().length > 5) {
                        eduHtml += `<div class="cv-education"><div class="cv-education-title">• ${edu.trim()}</div></div>`;
                    }
                });
            }
            
            cvEducationContent.innerHTML = eduHtml || `<div>Education details found in resume</div>`;
        }

        // Update sidebar user name
        const userNameEl = document.getElementById('userNameSidebar');
        if (userNameEl) userNameEl.textContent = data.name || 'Guest User';

        console.log('[DISPLAY] CV format displayed successfully');
        preview.classList.remove('hidden');
        preview.scrollIntoView({ behavior: 'smooth', block: 'center' });

    } catch (err) {
        console.error('[DISPLAY] Error displaying CV:', err);
        showToast('⚠️ CV displayed with basic info', 'info');
    }
}

function resetUpload() {
    document.getElementById('uploadArea').classList.remove('hidden');
    document.getElementById('uploadProgress').classList.add('hidden');
    document.getElementById('resumePreview').classList.add('hidden');
    document.getElementById('progressFill').style.width = '0%';
    document.getElementById('resumeInput').value = '';
    APP_STATE.resumeData = null;
}

function populateConfigFromResume() {
    if (!APP_STATE.resumeData) return;

    const data = APP_STATE.resumeData;

    // Auto-fill job title from resume
    if (data.targetRoles && data.targetRoles.length > 0) {
        document.getElementById('jobTitle').value = data.targetRoles[0];
    }

    // Populate focus chips from skills
    const focusChips = document.getElementById('focusChips');
    focusChips.innerHTML = '';

    const allFocusAreas = [
        ...(data.skills || []),
        'Data Structures', 'Algorithms', 'System Design', 'OOP',
        'Database', 'API Design', 'Testing', 'Security'
    ];

    // Remove duplicates
    const uniqueAreas = [...new Set(allFocusAreas)];

    uniqueAreas.slice(0, 15).forEach(area => {
        const chip = document.createElement('span');
        chip.className = 'focus-chip';
        chip.textContent = area;
        chip.addEventListener('click', () => {
            chip.classList.toggle('active');
            updateFocusAreas();
        });
        focusChips.appendChild(chip);
    });

    // Auto-select first 3 skills
    const chips = focusChips.querySelectorAll('.focus-chip');
    chips.forEach((chip, index) => {
        if (index < 3) {
            chip.classList.add('active');
        }
    });
    updateFocusAreas();
}

function updateFocusAreas() {
    APP_STATE.interviewConfig.focusAreas = [];
    document.querySelectorAll('.focus-chip.active').forEach(chip => {
        APP_STATE.interviewConfig.focusAreas.push(chip.textContent);
    });
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ==========================================
// CONFIGURATION
// ==========================================
function initConfiguration() {
    // Quick Start Cards
    document.querySelectorAll('.quick-card').forEach(card => {
        card.addEventListener('click', function() {
            const type = this.dataset.type;
            document.querySelectorAll('.quick-card').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            APP_STATE.interviewConfig.type = type;

            // Auto set duration based on type
            const durations = { quick: 5, behavioral: 15, technical: 20, full: 30 };
            const dur = durations[type] || 20;
            document.getElementById('duration').value = dur;
            document.getElementById('durationValue').textContent = dur + ' min';
            APP_STATE.interviewConfig.duration = dur;
        });
    });

    // Voice Selector
    document.querySelectorAll('.voice-option').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.voice-option').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            APP_STATE.interviewConfig.voice = this.dataset.voice;
        });
    });

    // Difficulty Selector
    document.querySelectorAll('.diff-option').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.diff-option').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            APP_STATE.interviewConfig.difficulty = this.dataset.diff;
        });
    });

    // Duration Slider
    document.getElementById('duration').addEventListener('input', function() {
        document.getElementById('durationValue').textContent = this.value + ' min';
        APP_STATE.interviewConfig.duration = parseInt(this.value);
    });

    // Form inputs
    document.getElementById('jobTitle').addEventListener('change', function() {
        APP_STATE.interviewConfig.jobTitle = this.value;
    });
    document.getElementById('expLevel').addEventListener('change', function() {
        APP_STATE.interviewConfig.expLevel = this.value;
    });
    document.getElementById('jobDesc').addEventListener('change', function() {
        APP_STATE.interviewConfig.jobDesc = this.value;
    });
    document.getElementById('language').addEventListener('change', function() {
        APP_STATE.interviewConfig.language = this.value;
    });
    document.getElementById('tone').addEventListener('change', function() {
        APP_STATE.interviewConfig.tone = this.value;
    });

    // Toggles
    document.getElementById('followUp').addEventListener('change', function() {
        APP_STATE.interviewConfig.followUp = this.checked;
    });
    document.getElementById('realTimeFeedback').addEventListener('change', function() {
        APP_STATE.interviewConfig.realTimeFeedback = this.checked;
    });
    document.getElementById('voiceMode').addEventListener('change', function() {
        APP_STATE.interviewConfig.voiceMode = this.checked;
    });
    document.getElementById('cameraMode').addEventListener('change', function() {
        APP_STATE.interviewConfig.cameraMode = this.checked;
    });

    // Start Interview Button
    document.getElementById('startInterviewBtn').addEventListener('click', startInterview);
}

// ==========================================
// INTERVIEW ENGINE
// ==========================================
function initInterview() {
    document.getElementById('sendBtn').addEventListener('click', submitAnswer);
    document.getElementById('micBtn').addEventListener('click', toggleVoiceInput);
    document.getElementById('skipBtn').addEventListener('click', skipQuestion);
    document.getElementById('endInterviewBtn').addEventListener('click', endInterview);
    document.getElementById('hintBtn').addEventListener('click', getHint);
    document.getElementById('repeatBtn').addEventListener('click', repeatQuestion);
    document.getElementById('thinkBtn').addEventListener('click', requestThinkTime);

    // Enter key to send
    document.getElementById('answerInput').addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitAnswer();
        }
    });

    // Auto-resize textarea
    document.getElementById('answerInput').addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });
}

async function startInterview() {
    const config = APP_STATE.interviewConfig;

    // Validation
    if (!config.jobTitle && !document.getElementById('jobTitle').value) {
        // Auto fill from resume
        if (APP_STATE.resumeData && APP_STATE.resumeData.targetRoles) {
            config.jobTitle = APP_STATE.resumeData.targetRoles[0] || 'Software Developer';
        } else {
            showToast('Please enter a job title', 'warning');
            document.getElementById('jobTitle').focus();
            return;
        }
    }

    config.jobTitle = config.jobTitle || document.getElementById('jobTitle').value;
    config.expLevel = document.getElementById('expLevel').value;
    config.jobDesc = document.getElementById('jobDesc').value;

    goToStep(3);
    showThinking('Preparing your interview...');

    try {
        // Start camera recording if enabled
        if (config.cameraMode) {
            await startCameraRecording();
        }

        // Generate interview questions using AI
        const questions = await generateInterviewQuestions();
        APP_STATE.interview.questions = questions;
        APP_STATE.interview.currentQuestionIndex = 0;
        APP_STATE.interview.answers = [];
        APP_STATE.interview.conversationHistory = [];
        APP_STATE.interview.isActive = true;
        APP_STATE.interview.startTime = Date.now();

        // Update UI
        document.getElementById('totalQ').textContent = questions.length;
        document.getElementById('currentQ').textContent = '1';

        // Clear chat area
        const chatArea = document.getElementById('chatArea');
        chatArea.innerHTML = '';

        // Start timer
        startTimer();

        hideThinking();

        // Show welcome message
        await addInterviewerMessage("Hello! I'm your AI interviewer today. Let's get started with your interview for the **" + config.jobTitle + "** position.");
        
        await sleep(1000);

        // Ask first question
        await askQuestion(0);

    } catch (err) {
        console.error('Interview start error:', err);
        hideThinking();
        showToast('Error starting interview. Please try again.', 'error');
    }
}

async function generateInterviewQuestions() {
    const config = APP_STATE.interviewConfig;
    const resume = APP_STATE.resumeData;

    try {
        const formData = new FormData();
        formData.append('resume_text', resume?.rawText || '');
        formData.append('job_title', config.jobTitle);
        formData.append('exp_level', config.expLevel);
        formData.append('difficulty', config.difficulty);
        formData.append('interview_type', config.type);
        formData.append('focus_areas', config.focusAreas.join(', '));
        formData.append('tone', config.tone);
        formData.append('language', config.language);
        formData.append('job_desc', config.jobDesc);
        formData.append('resume_skills', (resume?.skills || []).join(', '));
        
        // Safely convert experience and projects to string
        const expStr = typeof resume?.experience === 'string' ? resume.experience : 
                       (resume?.experienceList ? resume.experienceList.join(' | ') : '');
        const projStr = typeof resume?.projects === 'string' ? resume.projects : 
                        (resume?.projectsList ? resume.projectsList.join(' | ') : '');
        
        formData.append('resume_experience', expStr.substring(0, 500));
        formData.append('resume_projects', projStr.substring(0, 300));
        // Add randomization seed to force fresh generation
        formData.append('seed', Date.now() + Math.random());

        const response = await fetch(`${API_BASE_URL}/generate-questions`, {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success && result.questions && result.questions.length > 0) {
            return result.questions;
        }
        throw new Error('Failed to generate questions');
    } catch (err) {
        console.error('Question generation error:', err);
        return generateFallbackQuestions(config, resume);
    }
}

function generateFallbackQuestions(config, resume) {
    const resume_skills = resume?.skills || ['programming'];
    const experience = resume?.experience || '';
    const projects = resume?.projects || '';
    const interviewType = config.type || 'full';
    const expLevel = config.expLevel || 'mid';

    // PRIORITY: Use configured focusAreas (skills selected during config)
    // If none selected, fall back to resume skills
    let skills = (config.focusAreas && config.focusAreas.length > 0) 
        ? config.focusAreas 
        : resume_skills;

    // Extract primary skills for variety
    const primarySkill = skills[0] || 'programming';
    const secondarySkill = skills[1] || (skills.length > 0 ? skills[0] : 'problem-solving');
    const thirdSkill = skills[2] || (skills.length > 0 ? skills[0] : 'teamwork');

    // ===== COMPREHENSIVE QUESTION BANK =====
    
    // BEHAVIORAL POOL (for all types)
    const behavioralQuestions = [
        { q: `Tell me about yourself and why you're interested in the ${config.jobTitle} role.`, type: 'behavioral', diff: 'easy' },
        { q: `Describe a challenging situation you faced at work and how you handled it (STAR method).`, type: 'behavioral', diff: 'medium' },
        { q: `Tell me about a time when you had to work with a difficult team member. How did you resolve it?`, type: 'behavioral', diff: 'medium' },
        { q: `Give an example of when you had to learn something completely new. How did you approach it?`, type: 'behavioral', diff: 'medium' },
        { q: `When have you shown initiative and taken ownership of a project?`, type: 'behavioral', diff: 'medium' },
        { q: `Describe a time when you failed. What did you learn from it?`, type: 'behavioral', diff: 'medium' },
        { q: `How do you handle situations when you don't know the answer?`, type: 'behavioral', diff: 'easy' },
        { q: `Tell me about your proudest professional achievement.`, type: 'behavioral', diff: 'medium' },
        { q: `How do you prioritize when you have multiple tasks with conflicting deadlines?`, type: 'behavioral', diff: 'medium' },
        { q: `Describe a time when you had to adapt to a major change in your project or team.`, type: 'behavioral', diff: 'medium' },
        { q: `Tell me about a contribution you made that had a significant impact.`, type: 'behavioral', diff: 'medium' },
        { q: `How do you stay motivated and engaged in your work?`, type: 'behavioral', diff: 'easy' },
        { q: `Describe your ideal work environment and team structure.`, type: 'behavioral', diff: 'easy' },
        { q: `Give an example of when you had to communicate something complex to a non-technical person.`, type: 'behavioral', diff: 'medium' },
        { q: `Tell me about a time when you had to mentor or help a colleague.`, type: 'behavioral', diff: 'medium' },
    ];

    // TECHNICAL POOL (based on resume skills)
    const technicalQuestions = [
        { q: `Explain your expertise with ${primarySkill}. What's the most complex thing you've built with it?`, type: 'technical', diff: 'medium' },
        { q: `How deep is your knowledge of ${primarySkill}? Walk me through your learning journey with it.`, type: 'technical', diff: 'medium' },
        { q: `Compare ${primarySkill} with ${secondarySkill}. When would you use each?`, type: 'technical', diff: 'hard' },
        { q: `What are the common pitfalls or mistakes when using ${primarySkill}?`, type: 'technical', diff: 'medium' },
        { q: `How do you approach debugging a complex issue in ${primarySkill}?`, type: 'technical', diff: 'medium' },
        { q: `What best practices do you follow when writing ${primarySkill} code?`, type: 'technical', diff: 'medium' },
        { q: `Explain a recent project where you used ${primarySkill} and the challenges you faced.`, type: 'technical', diff: 'medium' },
        { q: `How do you stay updated with new features and updates in ${primarySkill}?`, type: 'technical', diff: 'easy' },
        { q: `What's the time and space complexity concern when working with ${primarySkill}?`, type: 'technical', diff: 'hard' },
        { q: `How would you optimize a slow ${primarySkill} application?`, type: 'technical', diff: 'hard' },
        { q: `Describe your experience with testing and quality assurance in ${primarySkill} projects.`, type: 'technical', diff: 'medium' },
        { q: `What version control and deployment practices do you follow with ${primarySkill}?`, type: 'technical', diff: 'medium' },
    ];

    // PROJECT-BASED QUESTIONS
    const projectQuestions = [
        { q: `Walk me through a project you're proud of. What was your role?`, type: 'technical', diff: 'medium' },
        { q: `Tell me about your most impactful project. How did it impact users or business?`, type: 'behavioral', diff: 'medium' },
        { q: `Describe a project that failed or didn't go as planned. What did you learn?`, type: 'behavioral', diff: 'medium' },
        { q: `What was the biggest technical challenge in your recent projects?`, type: 'technical', diff: 'hard' },
        { q: `How do you approach the architecture and design of a new project?`, type: 'technical', diff: 'hard' },
        { q: `In one of your projects, how did you handle performance optimization?`, type: 'technical', diff: 'hard' },
    ];

    // SYSTEM DESIGN QUESTIONS
    const systemDesignQuestions = [
        { q: `How would you design a system to handle ${(config.jobTitle || 'this application').toLowerCase()} with millions of users?`, type: 'system_design', diff: 'hard' },
        { q: `Design a URL shortening service. Walk me through your approach.`, type: 'system_design', diff: 'hard' },
        { q: `How would you architect a real-time chat application?`, type: 'system_design', diff: 'hard' },
        { q: `Describe how you would design a notification system for an e-commerce platform.`, type: 'system_design', diff: 'hard' },
        { q: `How would you handle scalability if your current application needs to support 10x the traffic?`, type: 'system_design', diff: 'hard' },
        { q: `Design a system to rank and filter search results for an e-learning platform.`, type: 'system_design', diff: 'hard' },
    ];

    // PROBLEM-SOLVING QUESTIONS
    const problemSolvingQuestions = [
        { q: `If a user reported a critical bug that affects 10% of users, how would you approach fixing it?`, type: 'situational', diff: 'medium' },
        { q: `How do you approach learning new technologies or frameworks when assigned to a new project?`, type: 'behavioral', diff: 'medium' },
        { q: `Tell me your approach to code review. How do you provide constructive feedback?`, type: 'behavioral', diff: 'medium' },
        { q: `How would you handle a situation where your project timeline is cut in half?`, type: 'situational', diff: 'medium' },
        { q: `If two team members have conflicting ideas about implementation, how would you resolve it?`, type: 'behavioral', diff: 'hard' },
    ];

    // GROWTH MINDSET QUESTIONS
    const growthQuestions = [
        { q: `What areas do you want to improve in your ${config.jobTitle} skills?`, type: 'behavioral', diff: 'easy' },
        { q: `Where do you see yourself in 2-3 years in your career?`, type: 'behavioral', diff: 'easy' },
        { q: `What motivates you to continue learning and growing as a professional?`, type: 'behavioral', diff: 'easy' },
        { q: `Tell me about a skill you recently learned and how you applied it.`, type: 'behavioral', diff: 'medium' },
        { q: `How do you handle situations where you need to work outside your comfort zone?`, type: 'behavioral', diff: 'medium' },
    ];

    // CLOSING QUESTIONS
    const closingQuestions = [
        { q: `Do you have any questions for me about the role or company?`, type: 'situational', diff: 'easy' },
        { q: `What's your expected salary range for the ${config.jobTitle} position?`, type: 'situational', diff: 'easy' },
        { q: `When could you start if offered this position?`, type: 'situational', diff: 'easy' },
    ];

    // ===== QUESTION SELECTION LOGIC BY PRESET =====

    let selectedQuestions = [];

    function shuffleArray(arr) {
        return arr.sort(() => Math.random() - 0.5);
    }

    function pickRandomQuestions(pool, count) {
        const shuffled = shuffleArray([...pool]);
        return shuffled.slice(0, count);
    }

    // Merge all pools for randomization
    const allQuestions = [
        ...behavioralQuestions,
        ...technicalQuestions,
        ...projectQuestions,
        ...systemDesignQuestions,
        ...problemSolvingQuestions,
        ...growthQuestions
    ];

    if (interviewType === 'quick') {
        selectedQuestions = [
            { q: `Tell me briefly about yourself and your interest in the ${config.jobTitle} position.`, type: 'behavioral', diff: 'easy' },
            ...pickRandomQuestions(technicalQuestions, 1),
            ...pickRandomQuestions(projectQuestions, 1)
        ];
    } else if (interviewType === 'behavioral') {
        selectedQuestions = [
            { q: `Tell me about yourself and why you're interested in the ${config.jobTitle} role.`, type: 'behavioral', diff: 'easy' },
            ...pickRandomQuestions(behavioralQuestions, 4),
            ...pickRandomQuestions(growthQuestions, 1)
        ];
    } else if (interviewType === 'technical') {
        selectedQuestions = [
            { q: `Explain your background with ${primarySkill}.`, type: 'technical', diff: 'easy' },
            ...pickRandomQuestions(technicalQuestions, 4),
            ...pickRandomQuestions(systemDesignQuestions, 2),
            ...pickRandomQuestions(problemSolvingQuestions, 1)
        ];
    } else if (interviewType === 'full') {
        selectedQuestions = [
            { q: `Tell me about yourself and why you're interested in the ${config.jobTitle} role.`, type: 'behavioral', diff: 'easy' },
            ...pickRandomQuestions(behavioralQuestions, 3),
            ...pickRandomQuestions(technicalQuestions, 4),
            ...pickRandomQuestions(systemDesignQuestions, 1),
            ...pickRandomQuestions(growthQuestions, 1)
        ];
    }

    // Convert to proper format
    return selectedQuestions.map(q => ({
        question: q.q,
        type: q.type,
        difficulty: q.diff,
        expectedTopics: [],
        followUpHints: []
    }));
}

async function askQuestion(index) {
    if (index >= APP_STATE.interview.questions.length) {
        endInterview();
        return;
    }

    APP_STATE.interview.currentQuestionIndex = index;
    const question = APP_STATE.interview.questions[index];

    // Update counter
    document.getElementById('currentQ').textContent = index + 1;

    // Update progress bar
    const progress = ((index) / APP_STATE.interview.questions.length) * 100;
    document.getElementById('interviewProgressFill').style.width = progress + '%';

    // Add question type badge
    const typeEmoji = {
        behavioral: '🤝',
        technical: '💻',
        situational: '🎯',
        coding: '⌨️',
        system_design: '🏗️'
    };

    const emoji = typeEmoji[question.type] || '❓';
    await addInterviewerMessage(`${emoji} **Question ${index + 1}:** ${question.question}`);

    // Focus on input
    document.getElementById('answerInput').focus();
}

async function submitAnswer() {
    const input = document.getElementById('answerInput');
    const answer = input.value.trim();

    if (!answer) {
        showToast('Please type your answer', 'warning');
        return;
    }

    if (!APP_STATE.interview.isActive) return;

    // Add user message
    addUserMessage(answer);
    input.value = '';
    input.style.height = 'auto';

    // Store answer
    const currentIndex = APP_STATE.interview.currentQuestionIndex;
    const currentQuestion = APP_STATE.interview.questions[currentIndex];

    APP_STATE.interview.answers.push({
        questionIndex: currentIndex,
        question: currentQuestion.question,
        answer: answer,
        timestamp: Date.now()
    });

    // Add to conversation history
    APP_STATE.interview.conversationHistory.push({
        role: 'interviewer',
        content: currentQuestion.question
    });
    APP_STATE.interview.conversationHistory.push({
        role: 'candidate',
        content: answer
    });

    // Check if follow-up is enabled and should ask follow-up
    if (APP_STATE.interviewConfig.followUp && Math.random() > 0.3) {
        await generateFollowUp(currentQuestion, answer);
    } else {
        // Give real-time feedback if enabled
        if (APP_STATE.interviewConfig.realTimeFeedback) {
            await giveRealTimeFeedback(currentQuestion, answer);
        }

        // Move to next question
        await sleep(500);
        if (currentIndex + 1 < APP_STATE.interview.questions.length) {
            await addInterviewerMessage("Great, let's move on to the next question.");
            await sleep(800);
            await askQuestion(currentIndex + 1);
        } else {
            await addInterviewerMessage("That was the last question. Thank you for your time! Let me evaluate your performance...");
            await sleep(1500);
            endInterview();
        }
    }
}

async function generateFollowUp(question, answer) {
    showTypingIndicator();

    try {
        const formData = new FormData();
        formData.append('question', question.question);
        formData.append('answer', answer);
        formData.append('tone', APP_STATE.interviewConfig.tone);
        formData.append('language', APP_STATE.interviewConfig.language);

        const response = await fetch(`${API_BASE_URL}/follow-up`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();
        const followUp = result.success ? result.followUp : 'Can you elaborate more on that?';

        await addInterviewerMessage("🔍 **Follow-up:** " + followUp.trim());

        // Wait for next answer to this follow-up
        APP_STATE.interview.conversationHistory.push({
            role: 'interviewer',
            content: followUp.trim(),
            isFollowUp: true
        });

        // Temporarily modify the submit handler to handle follow-up answer
        const originalSubmit = submitAnswer;
        const sendBtn = document.getElementById('sendBtn');
        const answerInput = document.getElementById('answerInput');

        // Override submit for follow-up
        const followUpHandler = async () => {
            const fAnswer = answerInput.value.trim();
            if (!fAnswer) return;

            addUserMessage(fAnswer);
            answerInput.value = '';
            answerInput.style.height = 'auto';

            APP_STATE.interview.answers[APP_STATE.interview.answers.length - 1].followUpAnswer = fAnswer;
            APP_STATE.interview.conversationHistory.push({
                role: 'candidate',
                content: fAnswer,
                isFollowUp: true
            });

            // Remove temporary handler
            sendBtn.removeEventListener('click', followUpHandler);
            answerInput.removeEventListener('keydown', followUpKeyHandler);

            // Restore original handler
            sendBtn.addEventListener('click', submitAnswer);
            answerInput.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submitAnswer();
                }
            });

            // Real-time feedback if enabled
            if (APP_STATE.interviewConfig.realTimeFeedback) {
                await giveRealTimeFeedback(question, answer + ' ' + fAnswer);
            }

            // Move to next question
            const nextIndex = APP_STATE.interview.currentQuestionIndex + 1;
            await sleep(500);
            if (nextIndex < APP_STATE.interview.questions.length) {
                await addInterviewerMessage("Good. Let's continue.");
                await sleep(800);
                await askQuestion(nextIndex);
            } else {
                await addInterviewerMessage("That was the last question. Thank you! Let me evaluate your performance...");
                await sleep(1500);
                endInterview();
            }
        };

        const followUpKeyHandler = (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                followUpHandler();
            }
        };

        // Remove original listeners temporarily
        sendBtn.removeEventListener('click', submitAnswer);
        sendBtn.addEventListener('click', followUpHandler);

        // We need to handle keydown separately for follow-up
        answerInput.addEventListener('keydown', followUpKeyHandler);

    } catch (err) {
        removeTypingIndicator();
        console.error('Follow-up error:', err);
        // Just move to next question
        const nextIndex = APP_STATE.interview.currentQuestionIndex + 1;
        if (nextIndex < APP_STATE.interview.questions.length) {
            await askQuestion(nextIndex);
        } else {
            endInterview();
        }
    }
}

async function giveRealTimeFeedback(question, answer) {
    try {
        const formData = new FormData();
        formData.append('question', question.question);
        formData.append('answer', answer);

        const response = await fetch(`${API_BASE_URL}/feedback`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();

        if (result.success) {
            addFeedbackBubble(result.feedback);
        }
    } catch (err) {
        console.error('Feedback error:', err);
    }
}

async function getHint() {
    if (!APP_STATE.interview.isActive) return;

    const currentQ = APP_STATE.interview.questions[APP_STATE.interview.currentQuestionIndex];
    showToast('Getting hint...', 'info');

    try {
        const formData = new FormData();
        formData.append('question', currentQ.question);
        formData.append('expected_topics', (currentQ.expectedTopics || []).join(', '));

        const response = await fetch(`${API_BASE_URL}/hint`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();

        if (result.success) {
            addFeedbackBubble("💡 **Hint:** " + result.hint);
        } else {
            throw new Error('Hint failed');
        }
    } catch (err) {
        addFeedbackBubble("💡 Hint: Think about " + (currentQ.expectedTopics || ['the key concepts']).join(', '));
    }
}

function repeatQuestion() {
    if (!APP_STATE.interview.isActive) return;
    const currentQ = APP_STATE.interview.questions[APP_STATE.interview.currentQuestionIndex];
    addInterviewerMessage("Let me repeat: " + currentQ.question);
}

function requestThinkTime() {
    if (!APP_STATE.interview.isActive) return;
    addFeedbackBubble("⏳ Take 30 seconds to think. No rush!");
    showToast('Take your time - 30 seconds', 'info');
}

function skipQuestion() {
    if (!APP_STATE.interview.isActive) return;

    const currentIndex = APP_STATE.interview.currentQuestionIndex;

    APP_STATE.interview.answers.push({
        questionIndex: currentIndex,
        question: APP_STATE.interview.questions[currentIndex].question,
        answer: '[SKIPPED]',
        timestamp: Date.now()
    });

    addUserMessage("I'd like to skip this question.");

    if (currentIndex + 1 < APP_STATE.interview.questions.length) {
        addInterviewerMessage("No problem, let's move on.");
        setTimeout(() => askQuestion(currentIndex + 1), 1000);
    } else {
        endInterview();
    }
}

// Timer
function startTimer() {
    const timerEl = document.getElementById('interviewTimer');
    APP_STATE.interview.startTime = Date.now();

    APP_STATE.interview.timerInterval = setInterval(() => {
        const elapsed = Date.now() - APP_STATE.interview.startTime;
        const minutes = Math.floor(elapsed / 60000);
        const seconds = Math.floor((elapsed % 60000) / 1000);
        timerEl.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

        // Check if time limit reached
        const maxTime = APP_STATE.interviewConfig.duration * 60 * 1000;
        if (elapsed >= maxTime) {
            showToast('Time is up!', 'warning');
            endInterview();
        }
    }, 1000);
}

function stopTimer() {
    if (APP_STATE.interview.timerInterval) {
        clearInterval(APP_STATE.interview.timerInterval);
    }
}

// ==========================================
// CHAT UI HELPERS
// ==========================================
async function addInterviewerMessage(text) {
    const chatArea = document.getElementById('chatArea');
    
    // Remove welcome message if exists
    const welcome = chatArea.querySelector('.chat-welcome');
    if (welcome) welcome.remove();

    showTypingIndicator();
    await sleep(800 + Math.random() * 1200);
    removeTypingIndicator();

    const msgDiv = document.createElement('div');
    msgDiv.className = 'message interviewer';
    msgDiv.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div>
            <div class="message-content">${formatMessageText(text)}</div>
            <div class="message-meta">${getCurrentTime()}</div>
        </div>
    `;

    chatArea.appendChild(msgDiv);
    scrollChatToBottom();

    // Speak if voice mode
    if (APP_STATE.interviewConfig.voiceMode && 'speechSynthesis' in window) {
        speakText(text.replace(/\*\*/g, '').replace(/[🤝💻🎯⌨️🏗️❓🔍]/g, ''));
    }
}

function addUserMessage(text) {
    const chatArea = document.getElementById('chatArea');

    const msgDiv = document.createElement('div');
    msgDiv.className = 'message user';
    msgDiv.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-user"></i>
        </div>
        <div>
            <div class="message-content">${escapeHtml(text)}</div>
            <div class="message-meta">${getCurrentTime()}</div>
        </div>
    `;

    chatArea.appendChild(msgDiv);
    scrollChatToBottom();
}

function addFeedbackBubble(text) {
    const chatArea = document.getElementById('chatArea');

    const bubble = document.createElement('div');
    bubble.className = 'feedback-bubble';
    bubble.innerHTML = `<i class="fas fa-lightbulb"></i> ${formatMessageText(text)}`;

    chatArea.appendChild(bubble);
    scrollChatToBottom();
}

function showTypingIndicator() {
    const chatArea = document.getElementById('chatArea');
    
    // Remove existing typing indicator
    removeTypingIndicator();

    const typing = document.createElement('div');
    typing.className = 'message interviewer';
    typing.id = 'typingIndicator';
    typing.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="typing-indicator">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;

    chatArea.appendChild(typing);
    scrollChatToBottom();
}

function removeTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) indicator.remove();
}

function scrollChatToBottom() {
    const chatArea = document.getElementById('chatArea');
    chatArea.scrollTop = chatArea.scrollHeight;
}

function formatMessageText(text) {
    // Bold
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>\$1</strong>');
    // Code
    text = text.replace(/`(.*?)`/g, '<code style="background:#F1F5F9;padding:2px 6px;border-radius:4px;font-size:13px;">\$1</code>');
    // Line breaks
    text = text.replace(/\n/g, '<br>');
    return text;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getCurrentTime() {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// ==========================================
// VOICE INPUT (Speech Recognition)
// ==========================================
let recognition = null;
let isRecording = false;

function toggleVoiceInput() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        showToast('Speech recognition is not supported in your browser', 'error');
        return;
    }

    const micBtn = document.getElementById('micBtn');
    const visualizer = document.getElementById('voiceVisualizer');

    if (isRecording) {
        stopRecording();
        return;
    }

    // Start recording
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = APP_STATE.interviewConfig.language === 'hi' ? 'hi-IN' : 'en-US';

    recognition.onstart = () => {
        isRecording = true;
        micBtn.classList.add('recording');
        visualizer.classList.remove('hidden');
        document.getElementById('voiceStatus').textContent = 'Listening...';
    };

    recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
        }
        document.getElementById('answerInput').value = transcript;
        document.getElementById('voiceStatus').textContent = 'Listening... (speak your answer)';
    };

    recognition.onerror = (event) => {
        console.error('Speech error:', event.error);
        stopRecording();
        if (event.error === 'not-allowed') {
            showToast('Microphone access denied. Please allow microphone permission.', 'error');
        }
    };

    recognition.onend = () => {
        if (isRecording) {
            // Restart if still recording
            try { recognition.start(); } catch(e) { stopRecording(); }
        }
    };

    try {
        recognition.start();
    } catch(e) {
        showToast('Could not start voice recognition', 'error');
    }
}

function stopRecording() {
    isRecording = false;
    if (recognition) {
        recognition.stop();
        recognition = null;
    }
    document.getElementById('micBtn').classList.remove('recording');
    document.getElementById('voiceVisualizer').classList.add('hidden');
}

// Text to Speech
function speakText(text) {
    if (!('speechSynthesis' in window)) return;

    // Cancel any ongoing speech
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.volume = 0.8;

    // Try to find a good voice
    const voices = speechSynthesis.getVoices();
    const langMap = {
        'en': 'en',
        'hi': 'hi',
        'hinglish': 'en'
    };
    const lang = langMap[APP_STATE.interviewConfig.language] || 'en';
    
    const preferredVoice = voices.find(v => v.lang.startsWith(lang) && v.name.includes('Google')) ||
                           voices.find(v => v.lang.startsWith(lang)) ||
                           voices[0];
    
    if (preferredVoice) {
        utterance.voice = preferredVoice;
    }

    speechSynthesis.speak(utterance);
}

// ==========================================
// END INTERVIEW & RESULTS
// ==========================================
async function endInterview() {
    APP_STATE.interview.isActive = false;
    stopTimer();
    
    // Stop camera recording if active
    if (APP_STATE.interviewConfig.cameraMode) {
        await stopCameraRecording();
    }
    
    speechSynthesis.cancel();

    showThinking('Evaluating your performance...');

    try {
        const evaluation = await evaluateInterview();
        APP_STATE.results = evaluation;

        // Save to history
        saveToHistory(evaluation);

        hideThinking();
        goToStep(4);
        displayResults(evaluation);

    } catch (err) {
        console.error('Evaluation error:', err);
        hideThinking();

        // Generate basic results
        const basicResults = generateBasicResults();
        APP_STATE.results = basicResults;
        saveToHistory(basicResults);
        goToStep(4);
        displayResults(basicResults);
    }
}

async function evaluateInterview() {
    const answers = APP_STATE.interview.answers;
    const config = APP_STATE.interviewConfig;
    const conversationHistory = APP_STATE.interview.conversationHistory;

    try {
        const conversation = conversationHistory
            .map(msg => `${msg.role}: ${msg.content}`)
            .join('\n\n');

        const formData = new FormData();
        formData.append('conversation', conversation);
        formData.append('job_title', config.jobTitle);
        formData.append('exp_level', config.expLevel);
        formData.append('difficulty', config.difficulty);
        formData.append('interview_type', config.type);

        const response = await fetch(`${API_BASE_URL}/evaluate`, {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success && result.evaluation) {
            return result.evaluation;
        }
        throw new Error('Evaluation failed');
    } catch (err) {
        console.error('Evaluation error:', err);
        return generateBasicResults();
    }
}

function generateResults() {
    var answers = APP_STATE.interview.answers;
    var total = answers.length;
    var answered = answers.filter(function(a) { return a.answer !== '[SKIPPED]'; });
    var skipped = total - answered.length;

    var commScores = [];
    var techScores = [];
    var psScores = [];
    var confScores = [];
    var reviews = [];

    answers.forEach(function(a, i) {
        var isSkipped = a.answer === '[SKIPPED]';
        
        if (isSkipped) {
            commScores.push(0);
            techScores.push(0);
            psScores.push(0);
            confScores.push(0);
            reviews.push({idx: i, score: 0, rating: 'poor', feedback: 'You skipped this question. Always attempt an answer.'});
            return;
        }

        var answer = a.answer;
        var followUp = a.followUpAnswer || '';
        var fullAnswer = answer + ' ' + followUp;
        var words = fullAnswer.trim().split(/\s+/).length;
        var sentences = fullAnswer.split(/[.!?]+/).filter(function(s) { return s.trim().length > 0; }).length;
        var questionType = a.type || 'general';

        var commScore = 0;
        if (words < 10) commScore += 5;
        else if (words < 25) commScore += 20;
        else if (words < 50) commScore += 45;
        else if (words < 120) commScore += 65;
        else if (words < 250) commScore += 80;
        else commScore += 70;

        if (sentences >= 3) commScore += 10;
        if (sentences >= 5) commScore += 5;

        var starKeywords = ['situation', 'task', 'action', 'result', 'challenge', 'approach', 'outcome', 'learned', 'impact', 'achieved', 'improved', 'implemented', 'designed', 'developed', 'led', 'managed'];
        var starCount = 0;
        starKeywords.forEach(function(kw) {if (fullAnswer.toLowerCase().includes(kw)) starCount++; });
        if (starCount >= 3) commScore += 10;
        if (starCount >= 5) commScore += 5;
        commScore = Math.min(commScore, 100);
        commScores.push(commScore);

        var techScore = 0;
        var techTerms = ['api', 'database', 'server', 'client', 'frontend', 'backend', 'algorithm', 'cache', 'optimization', 'architecture', 'react', 'node', 'python', 'java', 'javascript', 'sql', 'docker', 'aws', 'testing', 'performance', 'security', 'mongodb', 'postgresql', 'mysql', 'redis', 'git', 'deployment', 'framework', 'library', 'component', 'rest', 'graphql', 'microservice', 'nosql', 'cdn', 'ssl', 'https', 'websocket', 'authentication', 'authorization', 'middleware', 'scaling', 'load balancer'];
        var techCount = 0;
        var answerLower = fullAnswer.toLowerCase();
        techTerms.forEach(function(term) {if (answerLower.includes(term)) techCount++; });
        
        if (APP_STATE.resumeData && APP_STATE.resumeData.skills) {
            APP_STATE.resumeData.skills.forEach(function(skill) {
                if (answerLower.includes(skill.toLowerCase())) techCount += 2;
            });
        }

        if (questionType === 'technical' || questionType === 'system_design') {
            if (techCount === 0) techScore = 10;
            else if (techCount <= 2) techScore = 30;
            else if (techCount <= 5) techScore = 55;
            else if (techCount <= 10) techScore = 75;
            else techScore = 90;
        } else {
            techScore = 40;
            if (techCount >= 2) techScore = 60;
            if (techCount >= 5) techScore = 75;
        }

        if (/\d+/.test(fullAnswer)) techScore += 5;
        techScore = Math.min(techScore, 100);
        techScores.push(techScore);

        var psScore = 0;
        var psKeywords = ['problem', 'solution', 'solved', 'approach', 'analyzed', 'identified', 'debugged', 'fixed', 'resolved', 'optimized', 'improved', 'strategy'];
        var psCount = 0;
        psKeywords.forEach(function(kw) {if (answerLower.includes(kw)) psCount++; });

        if (psCount === 0) psScore = 15;
        else if (psCount <= 2) psScore = 35;
        else if (psCount <= 4) psScore = 55;
        else if (psCount <= 7) psScore = 75;
        else psScore = 90;
        psScore = Math.min(psScore, 100);
        psScores.push(psScore);

        var confScore = 0;
        var confidentWords = ['i successfully', 'i achieved', 'i led', 'i designed', 'i built', 'i developed'];
        var uncertainWords = ['i think', 'maybe', 'i guess', 'not sure', 'probably', 'i don\'t know'];

        var confCount = 0;
        confidentWords.forEach(function(w) {if (answerLower.includes(w)) confCount++; });
        var uncCount = 0;
        uncertainWords.forEach(function(w) {if (answerLower.includes(w)) uncCount++; });

        if (words < 15) confScore = 15;
        else if (words < 30) confScore = 30;
        else if (words < 60) confScore = 50;
        else confScore = 65;

        confScore += confCount * 5;
        confScore -= uncCount * 8;
        if (followUp && followUp.trim().length > 20) confScore += 10;
        confScore = Math.max(5, Math.min(confScore, 100));
        confScores.push(confScore);

        var qScore = Math.round((commScore * 0.25 + techScore * 0.35 + psScore * 0.25 + confScore * 0.15));
        var rating = qScore >= 70 ? 'good' : qScore >= 40 ? 'average' : 'poor';
        var feedback = generateQuestionFeedback(a, qScore, commScore, words, questionType);

        reviews.push({idx: i, score: qScore, rating: rating, feedback: feedback});
    });

    function avg(arr) {
        if (arr.length === 0) return 0;
        return Math.round(arr.reduce(function(s, v) { return s + v; }, 0) / arr.length);
    }

    var communication = avg(commScores);
    var technical = avg(techScores);
    var problemSolving = avg(psScores);
    var confidence = avg(confScores);
    var overall = Math.round(communication * 0.25 + technical * 0.35 + problemSolving * 0.25 + confidence * 0.15);

    if (skipped > 0) {
        var skipPenalty = Math.round((skipped / total) * 30);
        overall = Math.max(0, overall - skipPenalty);
    }

    var message, description;
    if (overall >= 85) {
        message = 'Outstanding Performance! 🏆';
        description = 'Exceptional interview! Your answers demonstrated deep knowledge, clear communication, and strong problem-solving skills.';
    } else if (overall >= 70) {
        message = 'Great Job! 🎉';
        description = 'Solid performance with good technical understanding. Some areas could benefit from more specific examples.';
    } else if (overall >= 55) {
        message = 'Good Effort! 💪';
        description = 'You showed potential. Practice with the STAR method and include specific examples.';
    } else if (overall >= 35) {
        message = 'Needs Improvement 📈';
        description = 'Your answers lacked depth. Focus on practicing common interview questions and prepare concrete examples.';
    } else {
        message = 'Keep Practicing! 📚';
        description = 'Most questions were skipped or very brief. Practice answering questions out loud and prepare specific examples.';
    }

    if (answered.length === 0) {
        overall = 0;
        message = 'No Answers Provided ❌';
        description = 'You skipped all questions. Always attempt to answer, even if unsure.';
    }

    var badges = [];
    if (overall >= 90) badges.push({ label: 'Interview Master', type: 'gold', icon: 'fas fa-crown' });
    if (overall >= 80) badges.push({ label: 'Top Performer', type: 'gold', icon: 'fas fa-trophy' });
    if (communication >= 80) badges.push({ label: 'Great Communicator', type: 'silver', icon: 'fas fa-comments' });
    if (technical >= 80) badges.push({ label: 'Tech Expert', type: 'silver', icon: 'fas fa-laptop-code' });
    if (answered.length === total && total > 0) badges.push({ label: 'All Answered', type: 'bronze', icon: 'fas fa-check-double' });

    var tips = generateImprovementTips(overall, communication, technical, problemSolving, confidence, skipped, total, answers);

    return {
        overall: overall,
        communication: communication,
        technical: technical,
        problemSolving: problemSolving,
        confidence: confidence,
        message: message,
        description: description,
        reviews: reviews,
        tips: tips,
        badges: badges
    };
}

function generateQuestionFeedback(answer, qScore, commScore, words, questionType) {
    if (answer.answer === '[SKIPPED]') {
        return 'You skipped this. Always attempt answers - showing your thinking is better than skipping.';
    }
    if (words < 15) {
        return 'Too brief (' + words + ' words). Good answers are 60-150 words. Add examples and explain your reasoning.';
    }
    if (commScore < 40) {
        return 'Work on structure. Use STAR: Situation, Task, Action, Result for behavioral questions.';
    }
    if (qScore >= 75) return 'Strong answer! Well-structured with good detail and real understanding.';
    if (qScore >= 55) return 'Decent response. Try to add more specific examples and technical depth.';
    return 'Needs improvement. Expand your answer with concrete examples and measurable outcomes.';
}

function generateImprovementTips(overall, comm, tech, ps, conf, skipped, total, answers) {
    var tips = [];

    if (skipped > 0) {
        tips.push({title: 'Never Skip', desc: 'You skipped ' + skipped + '/' + total + '. Always attempt answers.', icon: 'fas fa-exclamation-triangle'});
    }
    if (comm < 50) {
        tips.push({title: 'Structure Answers', desc: 'Use STAR method for better communication.', icon: 'fas fa-comments'});
    }
    if (tech < 50) {
        tips.push({title: 'Technical Depth', desc: 'Explain HOW and WHY you used technologies.', icon: 'fas fa-laptop-code'});
    }
    if (overall < 40) {
        tips.push({title: 'Practice More', desc: 'Do 2-3 mock interviews weekly.', icon: 'fas fa-dumbbell'});
    }
    if (overall >= 70) {
        tips.push({title: 'Polish Skills', desc: 'Focus on storytelling and research company details.', icon: 'fas fa-gem'});
    }
    if (tips.length === 0) {
        tips.push({title: 'Keep Improving', desc: 'Keep practicing with different question types!', icon: 'fas fa-arrow-up'});
    }

    return tips;
}

function generateBasicResults() {
    return generateResults();
}

// ==========================================
// CAMERA & RECORDING FUNCTIONS
// ===========================================
async function startCameraRecording() {
    try {
        // Request camera and audio permissions
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: true
        });

        APP_STATE.interview.cameraStream = stream;

        // Display camera feed
        const videoElement = document.getElementById('cameraFeed');
        videoElement.srcObject = stream;
        document.getElementById('cameraFeedContainer').classList.remove('hidden');

        // Setup media recorder for video + audio
        const options = {
            mimeType: 'video/webm;codecs=vp9',
            audioBitsPerSecond: 128000,
            videoBitsPerSecond: 2500000
        };

        // Fallback mime type if vp9 not supported
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
            options.mimeType = 'video/webm';
        }

        const mediaRecorder = new MediaRecorder(stream, options);
        APP_STATE.interview.mediaRecorder = mediaRecorder;
        APP_STATE.interview.recordedChunks = [];

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                APP_STATE.interview.recordedChunks.push(event.data);
            }
        };

        mediaRecorder.onstart = () => {
            APP_STATE.interview.cameraActive = true;
            document.getElementById('recordingBadge').style.display = 'flex';
        };

        mediaRecorder.onstop = () => {
            APP_STATE.interview.cameraActive = false;
            document.getElementById('recordingBadge').style.display = 'none';
        };

        mediaRecorder.start();
        showToast('Camera & Recording Started ✅', 'success');

    } catch (error) {
        console.error('Camera access error:', error);
        showToast('Camera access denied. Interview will continue without recording.', 'warning');
        APP_STATE.interviewConfig.cameraMode = false;
    }
}

async function stopCameraRecording() {
    try {
        const { mediaRecorder, cameraStream } = APP_STATE.interview;

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();

            // Wait for final data to be collected
            await new Promise(resolve => {
                const checkComplete = setInterval(() => {
                    if (mediaRecorder.state === 'inactive') {
                        clearInterval(checkComplete);
                        resolve();
                    }
                }, 100);
            });
        }

        // Stop all tracks
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
        }

        // Hide camera feed
        document.getElementById('cameraFeedContainer').classList.add('hidden');
        document.getElementById('recordingBadge').style.display = 'none';

        // Create video blob
        if (APP_STATE.interview.recordedChunks.length > 0) {
            const blob = new Blob(APP_STATE.interview.recordedChunks, { type: 'video/webm' });
            APP_STATE.interview.recordingBlob = blob;
            console.log('Recording saved:', blob.size, 'bytes');
        }

        APP_STATE.interview.cameraActive = false;

    } catch (error) {
        console.error('Stop recording error:', error);
    }
}

// ==========================================
// DISPLAY RESULTS
// ==========================================
function initResults() {
    document.getElementById('retryBtn').addEventListener('click', () => {
        goToStep(2);
    });

    document.getElementById('newInterviewBtn').addEventListener('click', () => {
        goToStep(1);
        resetUpload();
    });

    document.getElementById('downloadReport').addEventListener('click', downloadReport);
    document.getElementById('shareResult').addEventListener('click', shareResults);
}

function displayResults(results) {
    // Animate overall score
    const scoreNum = document.getElementById('overallScore');
    animateNumber(scoreNum, 0, results.overallScore, 2000);

    // Score ring
    setTimeout(() => {
        const ringFill = document.getElementById('scoreRingFill');
        const circumference = 2 * Math.PI * 85;
        const offset = circumference - (results.overallScore / 100) * circumference;
        ringFill.style.strokeDashoffset = offset;
    }, 200);

    // Message
    document.getElementById('scoreMessage').textContent = results.message || 'Performance Evaluated';
    document.getElementById('scoreDesc').textContent = results.description || '';

    // Badges
    const badgesContainer = document.getElementById('scoreBadges');
    badgesContainer.innerHTML = '';
    (results.badges || []).forEach(badge => {
        const badgeEl = document.createElement('span');
        badgeEl.className = `score-badge ${badge.type}`;
        badgeEl.innerHTML = `<i class="${badge.icon}"></i> ${badge.label}`;
        badgesContainer.appendChild(badgeEl);
    });

    // Category Scores
    const categories = [
        { id: 'comm', key: 'communication' },
        { id: 'tech', key: 'technical' },
        { id: 'ps', key: 'problemSolving' },
        { id: 'conf', key: 'confidence' }
    ];

    categories.forEach(cat => {
        const score = Math.min(Math.max(results[cat.key] || 0, 0), 100);
        const bar = document.getElementById(`${cat.id}Score`);
        const val = document.getElementById(`${cat.id}ScoreVal`);
        
        setTimeout(() => {
            bar.style.width = score + '%';
            val.textContent = score + '/100';
        }, 500);
    });

    // Question Reviews
    const reviewList = document.getElementById('reviewList');
    reviewList.innerHTML = '';

    const answers = APP_STATE.interview.answers;
    (results.questionReviews || []).forEach((review, index) => {
        const answer = answers[index];
        if (!answer) return;

        const item = document.createElement('div');
        item.className = 'review-item';
        item.innerHTML = `
            <div class="review-question">
                <span class="q-num">Q${index + 1}</span>
                ${escapeHtml(answer.question)}
                <span class="review-score-indicator ${review.rating}">${review.score || 0}%</span>
            </div>
            <div class="review-answer">
                <strong>Your Answer:</strong> ${escapeHtml(answer.answer)}
                ${answer.followUpAnswer ? '<br><strong>Follow-up:</strong> ' + escapeHtml(answer.followUpAnswer) : ''}
            </div>
            <div class="review-feedback">
                <i class="fas fa-comment-dots"></i>
                ${formatMessageText(review.feedback || 'No feedback available')}
            </div>
        `;
        reviewList.appendChild(item);
    });

    // Tips
    const tipsList = document.getElementById('tipsList');
    tipsList.innerHTML = '';

    (results.tips || []).forEach(tip => {
        const tipEl = document.createElement('div');
        tipEl.className = 'tip-item';
        tipEl.innerHTML = `
            <div class="tip-icon">
                <i class="${tip.icon || 'fas fa-lightbulb'}"></i>
            </div>
            <div class="tip-content">
                <h4>${escapeHtml(tip.title)}</h4>
                <p>${escapeHtml(tip.description)}</p>
            </div>
        `;
        tipsList.appendChild(tipEl);
    });
}

function animateNumber(element, from, to, duration) {
    const start = performance.now();
    
    function update(currentTime) {
        const elapsed = currentTime - start;
        const progress = Math.min(elapsed / duration, 1);
        
        // Ease out
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(from + (to - from) * eased);
        
        element.textContent = current;
        
        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }
    
    requestAnimationFrame(update);
}

function saveToHistory(results) {
    const historyItem = {
        id: Date.now(),
        date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString(),
        jobTitle: APP_STATE.interviewConfig.jobTitle,
        type: APP_STATE.interviewConfig.type,
        score: results.overallScore,
        duration: document.getElementById('interviewTimer').textContent,
        questionsCount: APP_STATE.interview.questions.length,
        answersCount: APP_STATE.interview.answers.filter(a => a.answer !== '[SKIPPED]').length
    };

    APP_STATE.history.unshift(historyItem);
    if (APP_STATE.history.length > 50) APP_STATE.history = APP_STATE.history.slice(0, 50);
    localStorage.setItem('interviewHistory', JSON.stringify(APP_STATE.history));
}

function downloadReport() {
    if (!APP_STATE.results) {
        showToast('No results to download', 'warning');
        return;
    }

    const results = APP_STATE.results;
    const answers = APP_STATE.interview.answers;
    const config = APP_STATE.interviewConfig;

    let report = `
╔══════════════════════════════════════════════╗
║        AI INTERVIEW SIMULATOR REPORT         ║
╚══════════════════════════════════════════════╝

Date: ${new Date().toLocaleString()}
Position: ${config.jobTitle}
Level: ${config.expLevel}
Type: ${config.type}
Duration: ${document.getElementById('interviewTimer').textContent}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

OVERALL SCORE: ${results.overallScore}/100

Communication:  ${results.communication}/100
Technical:      ${results.technical}/100
Problem Solving: ${results.problemSolving}/100
Confidence:     ${results.confidence}/100

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

QUESTIONS & ANSWERS:
`;

    answers.forEach((a, i) => {
        const review = results.questionReviews?.[i];
        report += `
Q${i + 1}: ${a.question}
Answer: ${a.answer}
${a.followUpAnswer ? 'Follow-up: ' + a.followUpAnswer : ''}
Score: ${review?.score || 'N/A'}%
Feedback: ${review?.feedback || 'N/A'}
─────────────────────────────────────────────
`;
    });

    report += `
IMPROVEMENT TIPS:
`;
    (results.tips || []).forEach((tip, i) => {
        report += `${i + 1}. ${tip.title}: ${tip.description}\n`;
    });

    // Download
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-report-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);

    showToast('Report downloaded!', 'success');
}

function shareResults() {
    if (!APP_STATE.results) return;

    const text = `I scored ${APP_STATE.results.overallScore}/100 on my ${APP_STATE.interviewConfig.jobTitle} mock interview! 🎯\n\nPractice your interviews at AI Interview Simulator`;

    if (navigator.share) {
        navigator.share({
            title: 'AI Interview Results',
            text: text
        });
    } else {
        navigator.clipboard.writeText(text).then(() => {
            showToast('Results copied to clipboard!', 'success');
        });
    }
}

// ==========================================
// MODALS
// ==========================================
function initModals() {
    // History Modal
    document.getElementById('historyBtn').addEventListener('click', () => {
        openModal('historyModal');
        renderHistory();
    });

    // Analytics Modal
    document.getElementById('analyticsBtn').addEventListener('click', () => {
        openModal('analyticsModal');
        renderAnalytics();
    });

    // Close buttons
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', function() {
            closeModal(this.closest('.modal').id);
        });
    });

    // Close on overlay click
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', function() {
            closeModal(this.closest('.modal').id);
        });
    });

    // Close on Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal.active').forEach(modal => {
                closeModal(modal.id);
            });
        }
    });
}

function openModal(id) {
    document.getElementById(id).classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
    document.body.style.overflow = '';
}

function renderHistory() {
    const list = document.getElementById('historyList');
    
    if (APP_STATE.history.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-inbox"></i>
                <p>No interview history yet</p>
            </div>
        `;
        return;
    }

    list.innerHTML = '';
    APP_STATE.history.forEach(item => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.innerHTML = `
            <div class="history-icon">
                <i class="fas fa-microphone"></i>
            </div>
            <div class="history-details">
                <div class="history-title">${escapeHtml(item.jobTitle)} - ${item.type}</div>
                <div class="history-date">${item.date} ${item.time} · ${item.duration} · ${item.answersCount}/${item.questionsCount} answered</div>
            </div>
            <div class="history-score">${item.score}%</div>
        `;
        list.appendChild(div);
    });
}

function renderAnalytics() {
    const history = APP_STATE.history;
    
    // Stats
    document.getElementById('totalInterviews').textContent = history.length;
    
    const avgScore = history.length > 0 
        ? Math.round(history.reduce((sum, h) => sum + h.score, 0) / history.length) 
        : 0;
    document.getElementById('avgScore').textContent = avgScore + '%';

    // Calculate total practice time (approximate from durations)
    let totalMinutes = 0;
    history.forEach(h => {
        const parts = h.duration?.split(':') || ['0', '0'];
        totalMinutes += parseInt(parts[0]) + parseInt(parts[1]) / 60;
    });
    document.getElementById('practiceTime').textContent = 
        totalMinutes < 60 ? Math.round(totalMinutes) + ' min' : (totalMinutes / 60).toFixed(1) + ' hrs';

    // Improvement
    if (history.length >= 2) {
        const recent = history.slice(0, Math.min(3, history.length));
        const older = history.slice(-Math.min(3, history.length));
        const recentAvg = recent.reduce((s, h) => s + h.score, 0) / recent.length;
        const olderAvg = older.reduce((s, h) => s + h.score, 0) / older.length;
        const improvement = Math.round(recentAvg - olderAvg);
        document.getElementById('improvement').textContent = (improvement >= 0 ? '+' : '') + improvement + '%';
        document.getElementById('improvement').className = 'analytics-number ' + (improvement >= 0 ? 'text-success' : '');
    }

    // Chart
    const chartContainer = document.getElementById('analyticsChart');
    chartContainer.innerHTML = '';

    const recentHistory = history.slice(0, 7).reverse();
    if (recentHistory.length === 0) {
        chartContainer.innerHTML = '<div class="empty-state"><i class="fas fa-chart-bar"></i><p>Complete interviews to see charts</p></div>';
        return;
    }

    recentHistory.forEach((h, index) => {
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        bar.style.height = '0px';
        bar.innerHTML = `
            <span class="chart-bar-value">${h.score}%</span>
            <span class="chart-bar-label">#${index + 1}</span>
        `;
        chartContainer.appendChild(bar);

        setTimeout(() => {
            bar.style.height = (h.score / 100) * 160 + 'px';
        }, 100 + index * 100);
    });
}

// ==========================================
// GEMINI API CALL
// ==========================================
async function callGeminiAPI(prompt) {
    // Now primarily used as fallback only
    // Main calls go through backend
    try {
        const formData = new FormData();
        formData.append('question', prompt);
        formData.append('answer', '');

        const response = await fetch(`${API_BASE_URL}/feedback`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();
        return result.feedback || result.hint || 'I understand.';
    } catch (err) {
        return simulateAIResponse(prompt);
    }
}

// Demo/Fallback AI response
function simulateAIResponse(prompt) {
    return new Promise(resolve => {
        setTimeout(() => {
            if (prompt.includes('Parse this resume')) {
                resolve(JSON.stringify({
                    name: "Demo Candidate",
                    email: "demo@example.com",
                    phone: "+91 9876543210",
                    skills: ["JavaScript", "React", "Node.js", "Python", "SQL", "Git", "AWS", "Docker"],
                    experience: "3+ years in full-stack web development",
                    experienceYears: "3 years",
                    education: "B.Tech in Computer Science",
                    projects: "E-commerce platform, Chat application, Portfolio website",
                    projectsList: ["E-commerce Platform", "Real-time Chat App", "Task Manager"],
                    summary: "Full-stack developer with 3 years of experience building scalable web applications",
                    strengths: ["Problem Solving", "Clean Code", "Team Collaboration"],
                    targetRoles: ["Full Stack Developer", "Software Engineer"]
                }));
            } else if (prompt.includes('Generate') && prompt.includes('interview questions')) {
                const config = APP_STATE.interviewConfig;
                const skills = APP_STATE.resumeData?.skills || ['JavaScript'];
                resolve(JSON.stringify([
                    {
                        question: `Tell me about yourself and your journey as a ${config.jobTitle || 'developer'}.`,
                        type: "behavioral",
                        difficulty: "easy",
                        expectedTopics: ["background", "motivation", "career goals"],
                        followUpHints: ["What motivated you to choose this field?"]
                    },
                    {
                        question: `Walk me through the most challenging project you've worked on. What was your role and what problems did you face?`,
                        type: "behavioral",
                        difficulty: "medium",
                        expectedTopics: ["project management", "problem solving", "teamwork"],
                        followUpHints: ["How did you handle the biggest blocker?"]
                    },
                    {
                        question: `Explain the difference between ${skills[0] || 'synchronous'} and ${skills[1] || 'asynchronous'} programming. Give a real-world example.`,
                        type: "technical",
                        difficulty: "medium",
                        expectedTopics: ["core concepts", "practical application"],
                        followUpHints: ["How do you handle errors in async code?"]
                    },
                    {
                        question: `How do you handle a situation where your code works in development but fails in production?`,
                        type: "situational",
                        difficulty: "medium",
                        expectedTopics: ["debugging", "logging", "monitoring"],
                        followUpHints: ["What tools do you use for debugging?"]
                    },
                    {
                        question: `Design a URL shortener system like bit.ly. Walk me through the architecture.`,
                        type: "system_design",
                        difficulty: "hard",
                        expectedTopics: ["database design", "caching", "scalability", "hashing"],
                        followUpHints: ["How would you handle millions of requests?"]
                    },
                    {
                        question: `What's your approach to writing clean, maintainable code? Give me an example from your experience.`,
                        type: "behavioral",
                        difficulty: "medium",
                        expectedTopics: ["coding standards", "refactoring", "code review"],
                        followUpHints: ["How do you handle technical debt?"]
                    },
                    {
                        question: `Explain the concept of RESTful APIs. How do you design a good API?`,
                        type: "technical",
                        difficulty: "medium",
                        expectedTopics: ["REST principles", "HTTP methods", "status codes", "versioning"],
                        followUpHints: ["REST vs GraphQL - when to use which?"]
                    },
                    {
                        question: `Tell me about a time you disagreed with a teammate. How did you handle it?`,
                        type: "behavioral",
                        difficulty: "medium",
                        expectedTopics: ["conflict resolution", "communication", "compromise"],
                        followUpHints: ["What did you learn from that experience?"]
                    }
                ]));
            } else if (prompt.includes('follow-up question')) {
                const followUps = [
                    "Can you elaborate more on the technical challenges you faced? What specific approach did you take to solve them?",
                    "That's interesting. How would you handle the same situation differently if you had to do it again?",
                    "What metrics did you use to measure the success of that approach?",
                    "How did this experience shape your approach to similar problems in the future?",
                    "Can you walk me through the implementation details? What technology choices did you make and why?",
                    "What trade-offs did you consider when making that decision?",
                    "How would you scale this solution to handle 10x the current load?",
                    "What were the biggest lessons learned from this experience?"
                ];
                resolve(followUps[Math.floor(Math.random() * followUps.length)]);
            } else if (prompt.includes('hint')) {
                resolve("• Focus on specific examples from your experience\n• Use the STAR method (Situation, Task, Action, Result)\n• Mention metrics and measurable outcomes where possible");
            } else if (prompt.includes('Evaluate this') || prompt.includes('interview evaluator')) {
                const answers = APP_STATE.interview.answers;
                const answeredCount = answers.filter(a => a.answer !== '[SKIPPED]').length;
                const totalCount = Math.max(answers.length, 1);
                const baseScore = Math.round(55 + (answeredCount / totalCount) * 30 + Math.random() * 15);

                resolve(JSON.stringify({
                    overallScore: Math.min(baseScore, 95),
                    communication: Math.min(baseScore + Math.round(Math.random() * 10 - 3), 100),
                    technical: Math.min(baseScore + Math.round(Math.random() * 10 - 5), 100),
                    problemSolving: Math.min(baseScore + Math.round(Math.random() * 10 - 3), 100),
                    confidence: Math.min(baseScore + Math.round(Math.random() * 10 - 2), 100),
                    message: baseScore >= 75 ? "Excellent Performance! 🎉" : baseScore >= 60 ? "Good Effort! Keep Practicing 💪" : "Room for Improvement 📈",
                    description: baseScore >= 75 
                        ? "You demonstrated strong knowledge and excellent communication skills. Your answers showed depth and practical understanding."
                        : baseScore >= 60
                        ? "You showed good foundational knowledge. With more practice on technical depth and structured answers, you can improve significantly."
                        : "You have a good base to build upon. Focus on practicing structured responses and deepening your technical knowledge.",
                    badges: [
                        { label: "Interview Completed", type: "silver", icon: "fas fa-medal" },
                        ...(baseScore >= 80 ? [{ label: "Top Performer", type: "gold", icon: "fas fa-trophy" }] : []),
                        ...(answeredCount === totalCount ? [{ label: "All Answered", type: "bronze", icon: "fas fa-check-double" }] : []),
                        ...(baseScore >= 70 ? [{ label: "Strong Communicator", type: "silver", icon: "fas fa-comments" }] : [])
                    ],
                    questionReviews: answers.map((a, i) => {
                        const isSkipped = a.answer === '[SKIPPED]';
                        const answerLength = a.answer.length;
                        let score = isSkipped ? 0 : Math.min(Math.round(40 + (answerLength / 500) * 40 + Math.random() * 20), 100);
                        let rating = score >= 70 ? 'good' : score >= 40 ? 'average' : 'poor';
                        
                        const feedbacks = {
                            good: [
                                "Great answer! You provided specific examples and showed deep understanding.",
                                "Well-structured response with clear reasoning. Good use of examples.",
                                "Excellent! You covered the key points and demonstrated practical knowledge.",
                                "Strong answer that shows both theoretical understanding and practical experience."
                            ],
                            average: [
                                "Decent answer, but could benefit from more specific examples and deeper technical details.",
                                "You touched on the right points but try to elaborate more with real-world scenarios.",
                                "Good start, but consider using the STAR method for better structure.",
                                "You have the right idea. Adding metrics and specific outcomes would strengthen this answer."
                            ],
                            poor: [
                                "This answer needs more depth. Try to provide concrete examples from your experience.",
                                "Consider preparing more structured responses. Research common patterns for this type of question.",
                                "This was skipped or too brief. Practice articulating your thoughts clearly.",
                                "Needs improvement. Focus on providing specific, measurable examples."
                            ]
                        };

                        const feedbackList = feedbacks[rating];
                        const feedback = isSkipped 
                            ? "This question was skipped. It's important to attempt every question, even if you're unsure. A partial answer is always better than no answer."
                            : feedbackList[Math.floor(Math.random() * feedbackList.length)];

                        return {
                            questionIndex: i,
                            score: score,
                            feedback: feedback,
                            rating: rating
                        };
                    }),
                    tips: [
                        {
                            title: "Use the STAR Method",
                            description: "Structure your behavioral answers with Situation, Task, Action, and Result for maximum impact. This makes your answers clear and memorable.",
                            icon: "fas fa-star"
                        },
                        {
                            title: "Quantify Your Impact",
                            description: "Use numbers and metrics wherever possible. Instead of 'improved performance', say 'reduced load time by 40%'.",
                            icon: "fas fa-chart-line"
                        },
                        {
                            title: "Practice Technical Fundamentals",
                            description: "Brush up on core concepts like data structures, algorithms, and system design. These are frequently tested in technical interviews.",
                            icon: "fas fa-laptop-code"
                        },
                        {
                            title: "Ask Clarifying Questions",
                            description: "Don't hesitate to ask for clarification. It shows thoughtfulness and ensures you answer the right question.",
                            icon: "fas fa-question-circle"
                        },
                        {
                            title: "Show Enthusiasm",
                            description: "Express genuine interest in the role and company. Enthusiasm is contagious and leaves a lasting impression.",
                            icon: "fas fa-fire"
                        }
                    ]
                }));
            } else if (prompt.includes('interview coach') || prompt.includes('constructive hint')) {
                const tips = [
                    "💡 Good answer! Try to add a specific metric or outcome to make it more impactful.",
                    "🎯 Nice approach! Consider mentioning the trade-offs you considered.",
                    "✨ Solid response! Adding a brief example from your experience would strengthen it.",
                    "🔍 Good thinking! Try to be more specific about the implementation details.",
                    "💪 Great start! Don't forget to mention the impact of your work."
                ];
                resolve(tips[Math.floor(Math.random() * tips.length)]);
            } else {
                resolve("I understand. Let me help you with that.");
            }
        }, 500 + Math.random() * 1000);
    });
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function showThinking(text) {
    const overlay = document.getElementById('thinkingOverlay');
    document.getElementById('thinkingText').textContent = text || 'AI is thinking...';
    overlay.classList.remove('hidden');
}

function hideThinking() {
    document.getElementById('thinkingOverlay').classList.add('hidden');
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');

    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="toast-icon ${icons[type] || icons.info}"></i>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;

    container.appendChild(toast);

    // Auto remove after 4 seconds
    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.animation = 'toastOut 0.3s ease forwards';
            setTimeout(() => toast.remove(), 300);
        }
    }, 4000);
}

function initTooltips() {
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl + Enter to send
        if (e.ctrlKey && e.key === 'Enter') {
            const input = document.getElementById('answerInput');
            if (document.activeElement === input && APP_STATE.interview.isActive) {
                submitAnswer();
            }
        }

        // Ctrl + M for mic
        if (e.ctrlKey && e.key === 'm') {
            e.preventDefault();
            if (APP_STATE.interview.isActive) {
                toggleVoiceInput();
            }
        }
    });
}

// ==========================================
// SERVICE WORKER REGISTRATION (PWA Support)
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // Optional: Register service worker for offline support
        // navigator.serviceWorker.register('/sw.js');
    });
}

// ==========================================
// HANDLE PAGE VISIBILITY (pause/resume)
// ==========================================
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        // Pause speech
        if ('speechSynthesis' in window) {
            speechSynthesis.pause();
        }
    } else {
        if ('speechSynthesis' in window) {
            speechSynthesis.resume();
        }
    }
});

// ==========================================
// PREVENT ACCIDENTAL NAVIGATION
// ==========================================
window.addEventListener('beforeunload', (e) => {
    if (APP_STATE.interview.isActive) {
        e.preventDefault();
        e.returnValue = 'You have an active interview. Are you sure you want to leave?';
    }
});

// ==========================================
// LOAD VOICES (for TTS)
// ==========================================
if ('speechSynthesis' in window) {
    speechSynthesis.onvoiceschanged = () => {
        // Voices loaded
    };
}

console.log('🎯 AI Interview Simulator loaded successfully!');
console.log('ℹ️ Running in demo mode. Set GEMINI_API_KEY for full AI features.');