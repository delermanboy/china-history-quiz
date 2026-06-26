(function() {
  'use strict';

  // ===== State =====
  let currentMode = 'sequential';
  let currentFilter = 'all';
  let currentIndex = 0;
  let currentQuestions = [];
  let userAnswers = {};  // { questionId: selectedAnswer }
  let submitted = {};    // { questionId: true }
  let wrongIds = JSON.parse(localStorage.getItem('wrongIds') || '[]');
  let totalDone = parseInt(localStorage.getItem('totalDone') || '0');
  let totalCorrect = parseInt(localStorage.getItem('totalCorrect') || '0');

  // ===== DOM =====
  const $ = id => document.getElementById(id);
  const questionArea = $('questionArea');
  const welcomeScreen = $('welcomeScreen');
  const resultScreen = $('resultScreen');
  const reviewScreen = $('reviewScreen');
  const progressFill = $('progressFill');
  const progressText = $('progressText');
  const totalCountEl = $('totalCount');
  const doneCountEl = $('doneCount');
  const accuracyEl = $('accuracy');

  // ===== Init =====
  totalCountEl.textContent = QUESTIONS.length;
  doneCountEl.textContent = totalDone;
  accuracyEl.textContent = totalDone > 0 ? Math.round(totalCorrect / totalDone * 100) + '%' : '0%';

  // ===== Event Bindings =====
  // Tabs
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentMode = tab.dataset.mode;
      showWelcome();
    });
  });

  // Filters
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
    });
  });

  // Start
  $('startBtn').addEventListener('click', startQuiz);

  // Result actions
  $('reviewBtn').addEventListener('click', showReview);
  $('retryBtn').addEventListener('click', () => startQuiz());
  $('backToResult').addEventListener('click', () => {
    reviewScreen.style.display = 'none';
    resultScreen.style.display = 'block';
  });
  $('backToStart').addEventListener('click', showWelcome);

  // ===== Functions =====
  function showWelcome() {
    questionArea.style.display = 'block';
    welcomeScreen.style.display = 'block';
    resultScreen.style.display = 'none';
    reviewScreen.style.display = 'none';
    resetProgress();
  }

  function resetProgress() {
    progressFill.style.width = '0%';
    progressText.textContent = '0 / 0';
  }

  function getFilteredQuestions() {
    let qs = [...QUESTIONS];
    if (currentFilter !== 'all') {
      qs = qs.filter(q => q.type === currentFilter);
    }
    return qs;
  }

  function startQuiz() {
    let pool = getFilteredQuestions();

    // Mode-specific logic
    if (currentMode === 'wrong') {
      pool = pool.filter(q => wrongIds.includes(q.id));
      if (pool.length === 0) {
        alert('暂无错题，继续加油！');
        return;
      }
    }

    if (currentMode === 'random') {
      shuffleArray(pool);
    }

    const limit = parseInt($('questionLimit').value);
    if (limit > 0) {
      pool = pool.slice(0, limit);
    }

    currentQuestions = pool;
    currentIndex = 0;
    userAnswers = {};
    submitted = {};

    questionArea.style.display = 'block';
    welcomeScreen.style.display = 'none';
    resultScreen.style.display = 'none';
    reviewScreen.style.display = 'none';

    if (currentMode === 'exam') {
      renderExamMode();
    } else {
      renderQuestion();
    }

    updateProgress();
  }

  function renderQuestion() {
    if (currentIndex >= currentQuestions.length) {
      showResult();
      return;
    }

    const q = currentQuestions[currentIndex];
    const isSubmitted = submitted[q.id] === true;
    const userAns = userAnswers[q.id];
    const isCorrect = checkAnswer(q, userAns);

    const typeTagClass = q.type === '单选题' ? 'tag-single' : q.type === '多选题' ? 'tag-multi' : 'tag-judge';

    let html = `<div class="question-card">`;
    html += `<div class="question-header">
      <span class="question-number">${currentIndex + 1}</span>
      <span class="question-type-tag ${typeTagClass}">${q.type}</span>
    </div>`;
    html += `<div class="question-text">${escapeHtml(q.question)}</div>`;

    if (q.type === '判断题') {
      html += renderJudgeOptions(q, isSubmitted, userAns);
    } else {
      html += renderOptions(q, isSubmitted, userAns);
    }

    if (isSubmitted) {
      html += renderExplanation(q, isCorrect, userAns);
      html += `<div class="question-actions">
        <button class="next-btn" onclick="APP.nextQuestion()">下一题 →</button>
      </div>`;
    } else {
      html += `<div class="question-actions">
        <button class="submit-btn" onclick="APP.submitAnswer()">提交答案</button>
      </div>`;
    }

    html += `</div>`;
    questionArea.innerHTML = html;
  }

  function renderOptions(q, isSubmitted, userAns) {
    let html = `<div class="options-list">`;
    q.options.forEach(opt => {
      let cls = '';
      if (isSubmitted) {
        cls += ' disabled';
        const isAnswer = q.answer.includes(opt.label);
        if (isAnswer) cls += ' correct';
        else if (userAns && userAns.includes(opt.label)) cls += ' wrong';
        else if (userAns && !userAns.includes(opt.label) && !isAnswer) cls += '';
      } else if (userAns && userAns.includes(opt.label)) {
        cls += ' selected';
      }

      html += `<div class="option-item${cls}" data-label="${opt.label}" onclick="APP.selectOption(this, '${opt.label}', ${q.type === '多选题'})">
        <span class="option-label">${opt.label}</span>
        <span class="option-text">${escapeHtml(opt.text)}</span>
      </div>`;
    });
    html += `</div>`;
    return html;
  }

  function renderJudgeOptions(q, isSubmitted, userAns) {
    const options = [
      { label: '正确', value: '正确' },
      { label: '错误', value: '错误' }
    ];

    let html = `<div class="judge-options">`;
    options.forEach(opt => {
      let cls = '';
      if (isSubmitted) {
        cls += ' disabled';
        if (opt.value === q.answer) cls += ' correct';
        else if (userAns === opt.value) cls += ' wrong';
      } else if (userAns === opt.value) {
        cls += ' selected';
      }

      html += `<div class="judge-option${cls}" onclick="APP.selectJudge(this, '${opt.value}')">${opt.label}</div>`;
    });
    html += `</div>`;
    return html;
  }

  function renderExplanation(q, isCorrect, userAns) {
    const cls = isCorrect ? '' : 'error-bg';
    const icon = isCorrect ? '✅ 回答正确！' : `❌ 回答错误！你的答案：${userAns || '未作答'}，正确答案：${q.answer}`;
    return `<div class="explanation ${cls}">${icon}</div>`;
  }

  function renderExamMode() {
    let html = `<div class="question-card">`;
    html += `<h3 style="margin-bottom:8px;">📋 模拟考试</h3>`;
    html += `<p style="color:var(--text-light);margin-bottom:20px;">共 ${currentQuestions.length} 题，完成后点击提交。</p>`;

    currentQuestions.forEach((q, idx) => {
      const typeTagClass = q.type === '单选题' ? 'tag-single' : q.type === '多选题' ? 'tag-multi' : 'tag-judge';
      html += `<div style="margin-bottom:24px;padding-bottom:20px;border-bottom:1px solid var(--border);">`;
      html += `<div class="question-header">
        <span class="question-number">${idx + 1}</span>
        <span class="question-type-tag ${typeTagClass}">${q.type}</span>
      </div>`;
      html += `<div class="question-text">${escapeHtml(q.question)}</div>`;

      if (q.type === '判断题') {
        html += `<div class="judge-options">`;
        ['正确', '错误'].forEach(opt => {
          html += `<div class="judge-option" data-qid="${q.id}" data-val="${opt}" onclick="APP.examJudge(this, ${q.id}, '${opt}')">${opt}</div>`;
        });
        html += `</div>`;
      } else {
        html += `<div class="options-list">`;
        q.options.forEach(opt => {
          html += `<div class="option-item" data-qid="${q.id}" data-label="${opt.label}" onclick="APP.examSelect(this, ${q.id}, '${opt.label}', ${q.type === '多选题'})">
            <span class="option-label">${opt.label}</span>
            <span class="option-text">${escapeHtml(opt.text)}</span>
          </div>`;
        });
        html += `</div>`;
      }
      html += `</div>`;
    });

    html += `<div class="exam-submit-area">
      <button class="exam-submit-btn" onclick="APP.submitExam()">交卷</button>
    </div>`;
    html += `</div>`;

    questionArea.innerHTML = html;
    updateProgress();
  }

  // ===== Interaction Handlers =====
  function selectOption(el, label, isMulti) {
    if (submitted[currentQuestions[currentIndex].id]) return;
    const q = currentQuestions[currentIndex];

    if (isMulti) {
      let ans = userAnswers[q.id] || '';
      if (ans.includes(label)) {
        ans = ans.replace(label, '');
      } else {
        ans += label;
      }
      userAnswers[q.id] = ans.split('').sort().join('');
    } else {
      userAnswers[q.id] = label;
    }

    // Update UI
    const items = el.parentElement.querySelectorAll('.option-item');
    items.forEach(item => {
      item.classList.remove('selected');
      if (isMulti) {
        if ((userAnswers[q.id] || '').includes(item.dataset.label)) {
          item.classList.add('selected');
        }
      } else {
        if (item.dataset.label === label) {
          item.classList.add('selected');
        }
      }
    });
  }

  function selectJudge(el, value) {
    if (submitted[currentQuestions[currentIndex].id]) return;
    const q = currentQuestions[currentIndex];
    userAnswers[q.id] = value;

    const items = el.parentElement.querySelectorAll('.judge-option');
    items.forEach(item => item.classList.remove('selected'));
    el.classList.add('selected');
  }

  function examSelect(el, qid, label, isMulti) {
    if (isMulti) {
      let ans = userAnswers[qid] || '';
      if (ans.includes(label)) {
        ans = ans.replace(label, '');
      } else {
        ans += label;
      }
      userAnswers[qid] = ans.split('').sort().join('');
    } else {
      userAnswers[qid] = label;
    }

    // Update UI for this question's options
    const container = el.closest('div[style*="margin-bottom"]').querySelectorAll('.option-item');
    container.forEach(item => {
      item.classList.remove('selected');
      if (isMulti) {
        if ((userAnswers[qid] || '').includes(item.dataset.label)) {
          item.classList.add('selected');
        }
      } else {
        if (item.dataset.label === label) {
          item.classList.add('selected');
        }
      }
    });
  }

  function examJudge(el, qid, value) {
    userAnswers[qid] = value;
    const container = el.closest('div[style*="margin-bottom"]').querySelectorAll('.judge-option');
    container.forEach(item => item.classList.remove('selected'));
    el.classList.add('selected');
  }

  function submitAnswer() {
    const q = currentQuestions[currentIndex];
    if (!userAnswers[q.id]) {
      alert('请先选择答案！');
      return;
    }
    submitted[q.id] = true;
    const isCorrect = checkAnswer(q, userAnswers[q.id]);

    totalDone++;
    if (isCorrect) {
      totalCorrect++;
      wrongIds = wrongIds.filter(id => id !== q.id);
    } else {
      if (!wrongIds.includes(q.id)) {
        wrongIds.push(q.id);
      }
    }

    localStorage.setItem('wrongIds', JSON.stringify(wrongIds));
    localStorage.setItem('totalDone', totalDone);
    localStorage.setItem('totalCorrect', totalCorrect);
    updateStats();
    renderQuestion();
  }

  function submitExam() {
    // Check unanswered
    const unanswered = currentQuestions.filter(q => !userAnswers[q.id]);
    if (unanswered.length > 0) {
      if (!confirm(`还有 ${unanswered.length} 题未作答，确定交卷吗？`)) return;
    }

    let correct = 0;
    currentQuestions.forEach(q => {
      submitted[q.id] = true;
      const isCorrect = checkAnswer(q, userAnswers[q.id]);
      totalDone++;
      if (isCorrect) {
        correct++;
        totalCorrect++;
        wrongIds = wrongIds.filter(id => id !== q.id);
      } else {
        if (!wrongIds.includes(q.id)) {
          wrongIds.push(q.id);
        }
      }
    });

    localStorage.setItem('wrongIds', JSON.stringify(wrongIds));
    localStorage.setItem('totalDone', totalDone);
    localStorage.setItem('totalCorrect', totalCorrect);
    updateStats();
    showResult();
  }

  function nextQuestion() {
    currentIndex++;
    updateProgress();
    renderQuestion();
  }

  function showResult() {
    let correct = 0;
    let wrong = 0;
    currentQuestions.forEach(q => {
      if (checkAnswer(q, userAnswers[q.id])) {
        correct++;
      } else {
        wrong++;
      }
    });

    questionArea.style.display = 'none';
    resultScreen.style.display = 'block';
    reviewScreen.style.display = 'none';

    $('resultTotal').textContent = currentQuestions.length;
    $('resultCorrect').textContent = correct;
    $('resultWrong').textContent = wrong;
    $('resultRate').textContent = currentQuestions.length > 0 ? Math.round(correct / currentQuestions.length * 100) + '%' : '0%';

    resetProgress();
  }

  function showReview() {
    resultScreen.style.display = 'none';
    reviewScreen.style.display = 'block';

    let html = '';
    currentQuestions.forEach((q, idx) => {
      const isCorrect = checkAnswer(q, userAnswers[q.id]);
      const cls = isCorrect ? 'is-correct' : 'is-wrong';

      html += `<div class="review-item ${cls}">`;
      html += `<div class="question-text"><strong>${idx + 1}.</strong> ${escapeHtml(q.question)}</div>`;

      if (q.type === '判断题') {
        html += `<div class="review-answer">`;
        html += `正确答案：<span class="correct-ans">${q.answer}</span>`;
        if (userAnswers[q.id]) {
          html += ` | 你的答案：<span class="your-ans">${userAnswers[q.id]}</span>`;
        }
        html += `</div>`;
      } else {
        html += `<div class="review-answer">`;
        html += `正确答案：<span class="correct-ans">${q.answer}</span>`;
        if (userAnswers[q.id]) {
          html += ` | 你的答案：<span class="your-ans">${userAnswers[q.id]}</span>`;
        }
        html += `</div>`;
      }

      html += `</div>`;
    });

    $('reviewList').innerHTML = html;
  }

  // ===== Utilities =====
  function checkAnswer(q, userAns) {
    if (!userAns) return false;
    const correct = q.answer.replace(/\s/g, '').split('').sort().join('');
    const user = userAns.replace(/\s/g, '').split('').sort().join('');
    return correct === user;
  }

  function updateProgress() {
    const total = currentQuestions.length;
    const done = currentMode === 'exam' ? Object.keys(userAnswers).filter(k => submitted[k]).length : currentIndex;
    const pct = total > 0 ? (done / total * 100) : 0;
    progressFill.style.width = pct + '%';
    progressText.textContent = `${done} / ${total}`;
  }

  function updateStats() {
    doneCountEl.textContent = totalDone;
    accuracyEl.textContent = totalDone > 0 ? Math.round(totalCorrect / totalDone * 100) + '%' : '0%';
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Expose to global for onclick handlers
  window.APP = {
    selectOption,
    selectJudge,
    examSelect,
    examJudge,
    submitAnswer,
    submitExam,
    nextQuestion
  };

})();
