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

        div.innerHTML = `
            <div class="q-header">
                <span class="q-num">${q.qNum}</span>
                <span class="q-score ${tier}">${q.score} / ${q.max}</span>
            </div>
            <div class="q-feedback">${q.feedback}</div>
        `;

        container.appendChild(div);
    });
}

// ─── Form Submission ───
document.getElementById('evaluationForm').addEventListener('submit', function (e) {
    e.preventDefault();

    const studentName = document.getElementById('studentName').value.trim();
    const rollNumber = document.getElementById('rollNumber').value.trim();
    const className = document.getElementById('className').value.trim();
    const subject = document.getElementById('subjectName').value.trim();
    const script = document.getElementById('studentScript').value.trim();

    const btn = document.getElementById('evaluateBtn');
    const originalHTML = btn.innerHTML;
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
});