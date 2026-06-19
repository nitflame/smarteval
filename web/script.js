// ─── Clock ───
function updateClock() {
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const date = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const el = document.getElementById('currentTime');
    if (el) el.textContent = `${date} • ${time}`;
}
updateClock();
setInterval(updateClock, 30000);

// ─── Toast ───
function showToast(message, type = 'error') {
    const toast = document.getElementById('toast');
    const toastMsg = document.getElementById('toastMsg');
    const icon = toast.querySelector('i');

    toast.className = 'toast ' + type;
    toastMsg.textContent = message;
    icon.className = type === 'success'
        ? 'ph-bold ph-check-circle'
        : 'ph-bold ph-warning-circle';

    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 4000);
}

// Global cache for history data
window.evaluationsHistory = [];

// ─── Tab Switching ───
function switchTab(tab) {
    const evaluateSection = document.querySelector('.main-grid');
    const statusBar = document.querySelector('.status-bar');
    const dashboardSection = document.getElementById('dashboardSection');
    const historySection = document.getElementById('historySection');
    const tabEval = document.getElementById('tabEvaluate');
    const tabDash = document.getElementById('tabDashboard');
    const tabHist = document.getElementById('tabHistory');

    if (tab === 'evaluate') {
        evaluateSection.style.display = 'grid';
        statusBar.style.display = 'flex';
        dashboardSection.style.display = 'none';
        historySection.style.display = 'none';
        tabEval.classList.add('active');
        if (tabDash) tabDash.classList.remove('active');
        tabHist.classList.remove('active');
    } else if (tab === 'dashboard') {
        evaluateSection.style.display = 'none';
        statusBar.style.display = 'none';
        dashboardSection.style.display = 'block';
        historySection.style.display = 'none';
        if (tabDash) tabDash.classList.add('active');
        tabEval.classList.remove('active');
        tabHist.classList.remove('active');
        loadHistory(true);
    } else {
        evaluateSection.style.display = 'none';
        statusBar.style.display = 'none';
        dashboardSection.style.display = 'none';
        historySection.style.display = 'block';
        tabHist.classList.add('active');
        tabEval.classList.remove('active');
        if (tabDash) tabDash.classList.remove('active');
        loadHistory(false);
    }
}

// ─── Load History from MySQL ───
function loadHistory(gotoDashboard = false) {
    return fetch('evaluate', { method: 'GET' })
    .then(response => response.json())
    .then(data => {
        window.evaluationsHistory = data;
        populateFilters(data);

        if (gotoDashboard) {
            renderDashboard();
        } else {
            renderHistoryTable(data);
        }
    })
    .catch(err => {
        console.error(err);
        showToast('Failed to load history');
    });
}

// ─── Populate filters ───
function populateFilters(data) {
    const subjects = new Set();
    data.forEach(entry => {
        if (entry.subject) subjects.add(entry.subject.trim());
    });

    const dashSelect = document.getElementById('dashboardSubjectFilter');
    const histSelect = document.getElementById('historySubjectFilter');
    
    const dashVal = dashSelect.value;
    const histVal = histSelect.value;

    dashSelect.innerHTML = '<option value="ALL">All Subjects</option>';
    histSelect.innerHTML = '<option value="ALL">All Subjects</option>';

    Array.from(subjects).sort().forEach(sub => {
        const opt1 = document.createElement('option');
        opt1.value = sub;
        opt1.textContent = sub;
        dashSelect.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = sub;
        opt2.textContent = sub;
        histSelect.appendChild(opt2);
    });

    if (Array.from(subjects).includes(dashVal)) {
        dashSelect.value = dashVal;
    }
    if (Array.from(subjects).includes(histVal)) {
        histSelect.value = histVal;
    }
}

// ─── Render History Table ───
function renderHistoryTable(data) {
    const tbody = document.getElementById('historyBody');
    const emptyEl = document.getElementById('historyEmpty');
    const tableEl = document.getElementById('historyTable');

    if (data.length === 0) {
        emptyEl.style.display = 'block';
        tableEl.style.display = 'none';
        return;
    }

    emptyEl.style.display = 'none';
    tableEl.style.display = 'block';
    tbody.innerHTML = '';

    data.forEach((entry, i) => {
        const pct = entry.percentage;
        let pctClass = 'pct-poor';
        if (pct >= 80) pctClass = 'pct-excellent';
        else if (pct >= 60) pctClass = 'pct-good';
        else if (pct >= 40) pctClass = 'pct-average';

        const dateStr = new Date(entry.date).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });

        const tr = document.createElement('tr');
        tr.style.animationDelay = `${i * 0.05}s`;
        tr.innerHTML = `
            <td>${entry.id}</td>
            <td class="td-name">${entry.name}</td>
            <td>${entry.roll}</td>
            <td>${entry.subject}</td>
            <td>${entry.marks} / ${entry.total}</td>
            <td class="td-pct ${pctClass}">${pct}%</td>
            <td class="td-date">${dateStr}</td>
        `;
        tbody.appendChild(tr);
    });
}

// ─── Filter History Table locally ───
function filterHistoryTable() {
    const searchVal = document.getElementById('historySearchInput').value.toLowerCase().trim();
    const subjectVal = document.getElementById('historySubjectFilter').value;

    const filtered = window.evaluationsHistory.filter(entry => {
        const matchesSearch = !searchVal || 
                              entry.name.toLowerCase().includes(searchVal) || 
                              entry.roll.toLowerCase().includes(searchVal);
        const matchesSubject = subjectVal === 'ALL' || entry.subject.trim() === subjectVal;
        return matchesSearch && matchesSubject;
    });

    renderHistoryTable(filtered);
}

// ─── Render Dashboard statistics and charts ───
function renderDashboard() {
    const subjectVal = document.getElementById('dashboardSubjectFilter').value;
    
    const filtered = window.evaluationsHistory.filter(entry => {
        return subjectVal === 'ALL' || entry.subject.trim() === subjectVal;
    });

    const totalSubmissions = filtered.length;
    let avgScore = 0;
    let highestScore = 0;
    let lowestScore = totalSubmissions > 0 ? 100 : 0;
    
    let distribution = { excellent: 0, good: 0, average: 0, poor: 0 };
    let performers = [];

    if (totalSubmissions > 0) {
        let totalPctSum = 0;
        filtered.forEach(entry => {
            const pct = entry.percentage;
            totalPctSum += pct;
            
            if (pct > highestScore) highestScore = pct;
            if (pct < lowestScore) lowestScore = pct;

            if (pct >= 80) distribution.excellent++;
            else if (pct >= 60) distribution.good++;
            else if (pct >= 40) distribution.average++;
            else distribution.poor++;

            performers.push({
                name: entry.name,
                subject: entry.subject,
                percentage: pct
            });
        });
        avgScore = Math.round(totalPctSum / totalSubmissions);
    }

    document.getElementById('statTotalSubmissions').textContent = totalSubmissions;
    document.getElementById('statClassAverage').textContent = avgScore + '%';
    document.getElementById('statHighestScore').textContent = highestScore + '%';
    document.getElementById('statLowestScore').textContent = lowestScore + '%';

    updateBar('barExcellent', 'valExcellent', distribution.excellent, totalSubmissions);
    updateBar('barGood', 'valGood', distribution.good, totalSubmissions);
    updateBar('barAverage', 'valAverage', distribution.average, totalSubmissions);
    updateBar('barPoor', 'valPoor', distribution.poor, totalSubmissions);

    const performersList = document.getElementById('topPerformersList');
    performersList.innerHTML = '';
    
    performers.sort((a, b) => b.percentage - a.percentage);
    const top3 = performers.slice(0, 3);

    if (top3.length === 0) {
        performersList.innerHTML = '<div class="empty-list">No data available</div>';
    } else {
        top3.forEach((perf, idx) => {
            const li = document.createElement('div');
            li.className = 'top-item';
            li.style.animationDelay = `${idx * 0.1}s`;
            li.innerHTML = `
                <div class="rank-badge">${idx + 1}</div>
                <div class="performer-info">
                    <span class="performer-name">${perf.name}</span>
                    <span class="performer-subject">${perf.subject}</span>
                </div>
                <span class="performer-score">${perf.percentage}%</span>
            `;
            performersList.appendChild(li);
        });
    }
}

function updateBar(barId, valId, count, total) {
    const bar = document.getElementById(barId);
    const val = document.getElementById(valId);
    val.textContent = count;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    
    requestAnimationFrame(() => {
        bar.style.width = percentage + '%';
    });
}


// ─── Score Ring Animation ───
function animateScoreRing(percentage) {
    const circle = document.getElementById('scoreCircle');
    const display = document.getElementById('scoreDisplay');
    const circumference = 2 * Math.PI * 55;
    const offset = circumference - (percentage / 100) * circumference;

    circle.style.strokeDasharray = circumference;
    circle.style.strokeDashoffset = circumference;

    requestAnimationFrame(() => {
        setTimeout(() => {
            circle.style.strokeDashoffset = offset;
        }, 100);
    });

    let current = 0;
    const step = percentage / 40;
    const counter = setInterval(() => {
        current += step;
        if (current >= percentage) {
            current = percentage;
            clearInterval(counter);
        }
        display.textContent = Math.round(current) + '%';
    }, 30);
}

// ─── Question Card Builder ───
function displayQuestions(questions) {
    const container = document.getElementById('questionsContainer');
    container.innerHTML = '';

    questions.forEach((q, index) => {
        const pct = (q.score / q.max) * 100;
        let tier = 'poor';
        if (pct >= 80) tier = 'excellent';
        else if (pct >= 60) tier = 'good';
        else if (pct >= 40) tier = 'average';

        const div = document.createElement('div');
        div.className = 'question-card';
        div.style.animationDelay = `${index * 0.1}s`;

        // Check if feedback contains context
        let feedbackHTML = `<div class="q-feedback">${q.feedback}</div>`;
        const contextIndex = q.feedback.indexOf("\n\n[Context: ");
        
        if (contextIndex !== -1) {
            const feedbackText = q.feedback.substring(0, contextIndex);
            let contextText = q.feedback.substring(contextIndex + 12);
            if (contextText.endsWith("]")) {
                contextText = contextText.substring(0, contextText.length - 1);
            }
            
            feedbackHTML = `
                <div class="q-feedback">${feedbackText}</div>
                <button type="button" class="context-toggle" onclick="toggleContext(this)">
                    <i class="ph ph-brackets-curly"></i> View Matched Textbook Reference
                </button>
                <div class="context-block">${contextText}</div>
            `;
        }

        div.innerHTML = `
            <div class="q-header">
                <span class="q-num">Question ${q.qNum}</span>
                <span class="q-score ${tier}">${q.score} / ${q.max}</span>
            </div>
            ${feedbackHTML}
        `;

        container.appendChild(div);
    });
}

// Toggle Context Block visibility
function toggleContext(btn) {
    const block = btn.nextElementSibling;
    const isVisible = block.style.display === 'block';
    block.style.display = isVisible ? 'none' : 'block';
    btn.innerHTML = isVisible 
        ? '<i class="ph ph-brackets-curly"></i> View Matched Textbook Reference'
        : '<i class="ph ph-x"></i> Hide Reference Context';
}

// ─── Mode Management ───
window.evaluationMode = 'rule'; // default

function setMode(mode) {
    window.evaluationMode = mode;
    
    const modeRuleBtn = document.getElementById('modeRule');
    const modeRagBtn = document.getElementById('modeRag');
    const ruleInputContainer = document.getElementById('ruleInputContainer');
    const ragInputContainer = document.getElementById('ragInputContainer');
    
    const studentScript = document.getElementById('studentScript');
    const studentFile = document.getElementById('studentFile');
    const referenceFile = document.getElementById('referenceFile');
    
    if (mode === 'rule') {
        modeRuleBtn.classList.add('active');
        modeRagBtn.classList.remove('active');
        ruleInputContainer.style.display = 'block';
        ragInputContainer.style.display = 'none';
        
        studentScript.setAttribute('required', 'required');
        studentFile.removeAttribute('required');
        referenceFile.removeAttribute('required');
    } else {
        modeRuleBtn.classList.remove('active');
        modeRagBtn.classList.add('active');
        ruleInputContainer.style.display = 'none';
        ragInputContainer.style.display = 'block';
        
        studentScript.removeAttribute('required');
        studentFile.setAttribute('required', 'required');
        referenceFile.setAttribute('required', 'required');
        
        // Prompt for API key if missing
        const apiKey = localStorage.getItem('gemini_api_key');
        if (!apiKey) {
            showToast('Gemini API Key is required for RAG evaluation. Please configure it in Settings.', 'error');
            openSettings();
        }
    }
}

// ─── API Settings Modal ───
function openSettings() {
    const modal = document.getElementById('settingsModal');
    const keyInput = document.getElementById('geminiApiKey');
    keyInput.value = localStorage.getItem('gemini_api_key') || '';
    modal.classList.add('show');
}

function closeSettings() {
    document.getElementById('settingsModal').classList.remove('show');
}

function saveSettings() {
    const apiKey = document.getElementById('geminiApiKey').value.trim();
    if (apiKey === '') {
        localStorage.removeItem('gemini_api_key');
        showToast('API Key cleared', 'success');
    } else {
        localStorage.setItem('gemini_api_key', apiKey);
        showToast('API Configuration saved successfully!', 'success');
    }
    closeSettings();
}

function toggleApiKeyVisibility() {
    const input = document.getElementById('geminiApiKey');
    const eye = document.getElementById('eyeIcon');
    if (input.type === 'password') {
        input.type = 'text';
        eye.className = 'ph ph-eye-slash';
    } else {
        input.type = 'password';
        eye.className = 'ph ph-eye';
    }
}

// ─── Drag & Drop Event Setup ───
function setupDragAndDrop() {
    const setups = [
        { zoneId: 'studentDropZone', inputId: 'studentFile', textId: 'studentDropText', infoId: 'studentFileInfo', defaultText: 'Drag & drop student script PDF or <span>Browse</span>' },
        { zoneId: 'referenceDropZone', inputId: 'referenceFile', textId: 'referenceDropText', infoId: 'referenceFileInfo', defaultText: 'Drag & drop reference PDF or <span>Browse</span>' }
    ];

    setups.forEach(setup => {
        const zone = document.getElementById(setup.zoneId);
        const input = document.getElementById(setup.inputId);
        const text = document.getElementById(setup.textId);
        const info = document.getElementById(setup.infoId);

        // Highlight drop zone on drag over
        ['dragenter', 'dragover'].forEach(eventName => {
            zone.addEventListener(eventName, (e) => {
                e.preventDefault();
                zone.classList.add('dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            zone.addEventListener(eventName, (e) => {
                e.preventDefault();
                zone.classList.remove('dragover');
            }, false);
        });

        // Handle dropped files
        zone.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (files.length > 0 && files[0].type === 'application/pdf') {
                input.files = files;
                updateFileInfo(files[0], zone, text, info);
            } else {
                showToast('Please upload PDF files only.', 'error');
            }
        }, false);

        // Handle browse file select
        input.addEventListener('change', () => {
            if (input.files.length > 0) {
                updateFileInfo(input.files[0], zone, text, info);
            }
        });
    });
}

function updateFileInfo(file, zone, textEl, infoEl) {
    const sizeKB = Math.round(file.size / 1024);
    const sizeStr = sizeKB > 1024 ? (sizeKB / 1024).toFixed(1) + ' MB' : sizeKB + ' KB';
    
    zone.style.borderColor = 'var(--success)';
    zone.style.background = 'rgba(16, 185, 129, 0.03)';
    
    const icon = zone.querySelector('i');
    icon.className = 'ph ph-check-circle';
    icon.style.color = 'var(--success)';
    
    textEl.innerHTML = 'PDF Document Loaded';
    infoEl.textContent = `${file.name} (${sizeStr})`;
    infoEl.style.display = 'block';
}

// ─── Loading Overlay Transitions ───
let loadingTimers = [];

function showLoadingOverlay() {
    // Reset steps
    document.querySelectorAll('.loading-step').forEach(step => {
        step.className = 'loading-step';
        step.querySelector('i').className = 'ph ph-circle';
    });
    
    document.getElementById('loadingOverlay').classList.add('show');
    
    // Step 1: Upload Active
    setStepState('stepUpload', 'active');
    
    // Simulate steps on local execution times
    loadingTimers.push(setTimeout(() => {
        setStepState('stepUpload', 'completed');
        setStepState('stepExtract', 'active');
    }, 1500));
    
    loadingTimers.push(setTimeout(() => {
        setStepState('stepExtract', 'completed');
        setStepState('stepGrade', 'active');
    }, 3800));
}

function setStepState(stepId, state) {
    const el = document.getElementById(stepId);
    if (!el) return;
    
    if (state === 'active') {
        el.className = 'loading-step active';
        el.querySelector('i').className = 'ph ph-circle-notch ph-spin';
    } else if (state === 'completed') {
        el.className = 'loading-step completed';
        el.querySelector('i').className = 'ph ph-check-circle';
    }
}

function hideLoadingOverlay() {
    loadingTimers.forEach(t => clearTimeout(t));
    loadingTimers = [];
    document.getElementById('loadingOverlay').classList.remove('show');
}

// ─── Form Submission ───
document.getElementById('evaluationForm').addEventListener('submit', function (e) {
    e.preventDefault();

    const studentName = document.getElementById('studentName').value.trim();
    const rollNumber = document.getElementById('rollNumber').value.trim();
    const className = document.getElementById('className').value.trim();
    const subject = document.getElementById('subjectName').value.trim();
    
    const btn = document.getElementById('evaluateBtn');
    const originalHTML = btn.innerHTML;

    // ─── Mode A: RAG PDF Mode ───
    if (window.evaluationMode === 'rag') {
        const apiKey = localStorage.getItem('gemini_api_key');
        if (!apiKey) {
            showToast('Gemini API Key is missing. Please configure it in Settings (gear icon).', 'error');
            openSettings();
            return;
        }

        const studentFile = document.getElementById('studentFile').files[0];
        const referenceFile = document.getElementById('referenceFile').files[0];

        if (!studentFile || !referenceFile) {
            showToast('Please select both the student script and reference material PDF files.', 'error');
            return;
        }

        // Build Multipart Form Data
        const formData = new FormData();
        formData.append('name', studentName);
        formData.append('roll', rollNumber);
        formData.append('className', className);
        formData.append('subject', subject);
        formData.append('studentFile', studentFile);
        formData.append('referenceFile', referenceFile);

        showLoadingOverlay();

        fetch('evaluate', {
            method: 'POST',
            headers: {
                'X-Gemini-API-Key': apiKey
            },
            body: formData
        })
        .then(response => {
            if (!response.ok) {
                return response.json().then(errData => {
                    throw new Error(errData.error || 'Server error ' + response.status);
                }).catch(() => {
                    throw new Error('Server returned error status ' + response.status);
                });
            }
            return response.json();
        })
        .then(data => {
            setStepState('stepGrade', 'completed');
            setStepState('stepDb', 'active');
            
            setTimeout(() => {
                setStepState('stepDb', 'completed');
                setTimeout(() => {
                    hideLoadingOverlay();
                    
                    document.getElementById('emptyState').style.display = 'none';
                    document.getElementById('resultsContent').style.display = 'block';

                    document.getElementById('resName').textContent = data.name;
                    document.getElementById('resRoll').textContent = data.roll;
                    document.getElementById('resMarks').textContent = data.marks + ' / ' + data.total;
                    document.getElementById('resPercentage').textContent = data.percentage + '%';

                    animateScoreRing(data.percentage);
                    displayQuestions(data.questions);

                    showToast('AI-RAG Evaluation saved to database!', 'success');
                }, 400);
            }, 600);
        })
        .catch(err => {
            hideLoadingOverlay();
            console.error(err);
            showToast(err.message || 'Error executing AI RAG evaluation. Please verify details.', 'error');
        });
    } 
    // ─── Mode B: Rule-Based Mode ───
    else {
        const script = document.getElementById('studentScript').value.trim();
        
        btn.classList.add('loading');
        btn.innerHTML = '<div class="spinner"></div> Evaluating...';

        fetch('evaluate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                name: studentName,
                roll: rollNumber,
                className: className,
                subject: subject,
                script: script
            })
        })
        .then(response => {
            if (!response.ok) throw new Error('Server returned ' + response.status);
            return response.json();
        })
        .then(data => {
            document.getElementById('emptyState').style.display = 'none';
            document.getElementById('resultsContent').style.display = 'block';

            document.getElementById('resName').textContent = data.name;
            document.getElementById('resRoll').textContent = data.roll;
            document.getElementById('resMarks').textContent = data.marks + ' / ' + data.total;
            document.getElementById('resPercentage').textContent = data.percentage + '%';

            animateScoreRing(data.percentage);
            displayQuestions(data.questions);

            showToast('Evaluation saved to database!', 'success');
        })
        .catch(err => {
            console.error(err);
            showToast('Error connecting to server. Please try again.');
        })
        .finally(() => {
            btn.classList.remove('loading');
            btn.innerHTML = originalHTML;
        });
    }
});

// Setup drag and drop on page load
setupDragAndDrop();