// ══════════════════════════════════════
// UI
// 原則：資料一律以 textContent 寫入（不用 innerHTML 串接）；
// 事件以 data-action 委派（CSP 禁止 inline script）；
// 互動時只更新有變動的節點。
// ══════════════════════════════════════
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined) n.textContent = txt;
    return n;
  }
  const emptyNote = msg => el('div', 'empty-note', msg);

  // ══════════════════════════════════════
  // APP STATE
  // ══════════════════════════════════════
  const S = {
    phrases: 0, scoreSum: 0, scoreCount: 0, lessonsDone: 0,
    lesson: null, idx: null,
    donePhrases: new Map(), // lessonId -> Set(句子索引)
    doneLessons: new Set(),
    page: 'home', cat: 'all',
    drillTopic: 'daily', drill: [], drillStep: 0, drillAnswered: false, drillRun: 0,
  };

  // ══════════════════════════════════════
  // MOBILE SIDEBAR / NAV
  // ══════════════════════════════════════
  function setSidebar(open) {
    $('sidebar').classList.toggle('open', open);
    $('hamBtn').classList.toggle('open', open);
    $('mobOverlay').classList.toggle('on', open);
  }

  // 靜態頁面只在第一次造訪時建立
  const once = new Set();
  function renderOnce(key, fn) { if (!once.has(key)) { once.add(key); fn(); } }

  function showPage(id) {
    if (id !== 'lessons') cancelRecording();
    S.page = id;
    document.querySelectorAll('.page.on').forEach(p => p.classList.remove('on'));
    document.querySelectorAll('.ni').forEach(n => n.classList.toggle('on', n.dataset.page === id));
    $('pg-' + id).classList.add('on');
    setSidebar(false); // 手機點選後自動收起
  }

  function nav(id) {
    showPage(id);
    if (id === 'lessons' && !S.lesson) renderGrid();
    if (id === 'chat') renderDrillPage();
    if (id === 'tips') renderOnce('tips', renderTips);
    if (id === 'progress') {
      renderOnce('progress', () => { renderAchievements(); renderCalendar(); });
      setTimeout(animateProgress, 300);
    }
  }

  // ══════════════════════════════════════
  // HOME
  // ══════════════════════════════════════
  function renderHome() {
    const lessons = Store.lessons();
    $('nb').textContent = lessons.length;
    const l = lessons[0];
    $('today-ttl').textContent = l ? `${l.emoji} ${l.name} — ${l.count} 個必學句子` : '目前沒有課程';
    $('today-sub').textContent = l ? `今天只要幾分鐘，學會「${l.en}」的必備用語。` : '';
    $('today-btn').disabled = !l;
  }
  function renderWeek() {
    const days = ['一', '二', '三', '四', '五', '六', '日'], done = new Set([0, 1, 3, 4, 6]), today = 4;
    $('weekRow').replaceChildren(...days.map((d, i) => {
      const wrap = el('div', 'wd');
      const state = done.has(i) ? ' done' : i === today ? ' today' : '';
      wrap.append(el('div', 'wdc' + state, done.has(i) ? '✓' : d), el('div', 'wdl', d));
      return wrap;
    }));
  }
  function updateHome() {
    $('h-phrases').textContent = S.phrases;
    $('h-lessons').textContent = S.lessonsDone;
    const avg = S.scoreCount ? Math.round(S.scoreSum / S.scoreCount) : null;
    $('h-score').textContent = avg ? avg + '分' : '—';
  }

  // ══════════════════════════════════════
  // LESSON GRID
  // 卡片建立後快取重用，且分批掛載：
  // 切換分類的成本只與一批的大小有關，不隨課程總數成長。
  // ══════════════════════════════════════
  const BATCH = 60;
  const DIFF = { easy: ['初級', 'de'], mid: ['中級', 'dm'], hard: ['進階', 'dh'] };
  const cards = new Map();
  const grid = { cat: null, list: [], shown: 0 };

  function lessonCard(l) {
    let card = cards.get(l.id);
    if (card) return card;
    const [label, cls] = Object.prototype.hasOwnProperty.call(DIFF, l.diff) ? DIFF[l.diff] : DIFF.easy;
    card = el('div', 'lc' + (S.doneLessons.has(l.id) ? ' done2' : ''));
    card.dataset.action = 'open-lesson';
    card.dataset.id = l.id;
    const meta = el('div', 'lmeta');
    meta.append(el('span', 'dtag ' + cls, label), `· ${l.count}句 · ${l.mins}分鐘`);
    card.append(
      el('div', 'lcat', l.catLbl), el('span', 'lemj', l.emoji || '📖'),
      el('div', 'lnm', l.name), el('div', 'len', l.en), meta,
    );
    cards.set(l.id, card);
    return card;
  }
  function appendBatch() {
    const frag = document.createDocumentFragment();
    const end = Math.min(grid.shown + BATCH, grid.list.length);
    for (; grid.shown < end; grid.shown++) frag.appendChild(lessonCard(grid.list[grid.shown]));
    $('lgrid').appendChild(frag);
  }
  const moreObserver = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting) || grid.shown >= grid.list.length) return;
    appendBatch();
    watchMore(); // 重新觀察：若哨兵仍在畫面內會再觸發下一批
  }, { rootMargin: '600px' });
  function watchMore() {
    const sentinel = $('lgrid-more');
    moreObserver.unobserve(sentinel);
    if (grid.shown < grid.list.length) moreObserver.observe(sentinel);
  }
  function renderGrid() {
    if (grid.cat === S.cat) return; // 內容沒變就不重繪
    grid.cat = S.cat;
    grid.list = Store.lessons(S.cat);
    grid.shown = 0;
    $('lgrid').replaceChildren();
    if (!grid.list.length) $('lgrid').appendChild(emptyNote('目前沒有課程，請前往後台新增課程。'));
    else appendBatch();
    watchMore();
  }
  function filterLessons(btn) {
    document.querySelectorAll('.fb.on').forEach(b => b.classList.remove('on'));
    btn.classList.add('on');
    S.cat = btn.dataset.cat;
    renderGrid();
  }

  // ══════════════════════════════════════
  // LESSON DETAIL
  // ══════════════════════════════════════
  let phraseEls = [];

  async function openLesson(id) {
    const l = Store.lesson(id);
    if (!l) return;
    cancelRecording();
    S.lesson = l; S.idx = null;
    phraseEls = [];
    showPage('lessons');
    $('lv-list').style.display = 'none';
    $('lv-detail').classList.add('on');
    $('d-title').textContent = `${l.emoji} ${l.name}`;
    $('d-sub').textContent = `${l.en} · ${l.count} 個句子`;
    resetPanel();
    $('phraseList').replaceChildren(emptyNote('載入中...'));
    try {
      await Store.loadPhrases(l);
    } catch (err) {
      if (S.lesson === l) $('phraseList').replaceChildren(emptyNote('⚠️ 課程內容載入失敗，請返回後重試。'));
      return;
    }
    if (S.lesson === l) renderPhrases(); // 載入期間可能已切換到別的課程
  }
  function closeDetail() {
    cancelRecording();
    S.lesson = null; S.idx = null;
    $('lv-list').style.display = 'block';
    $('lv-detail').classList.remove('on');
    renderGrid();
  }
  function markPhraseDone(item) {
    if (!item.querySelector('.pdone')) item.appendChild(el('div', 'pdone', '✓'));
  }
  function renderPhrases() {
    const done = S.donePhrases.get(S.lesson.id);
    phraseEls = S.lesson.phrases.map((p, i) => {
      const item = el('div', 'pi');
      item.dataset.action = 'select-phrase';
      item.dataset.i = i;
      const body = el('div');
      body.append(el('div', 'pen', p.e), el('div', 'pzh', p.z));
      item.append(el('div', 'pplay', '▶'), body);
      if (done && done.has(i)) markPhraseDone(item);
      return item;
    });
    $('phraseList').replaceChildren(...phraseEls);
  }

  function setRecordButton(label, { disabled = false, recording = false } = {}) {
    const btn = $('rbtn');
    btn.textContent = label;
    btn.disabled = disabled;
    btn.className = recording ? 'rbtn rec' : 'rbtn';
  }
  function setPrompt(en, zh, ph, muted) {
    $('c-en').textContent = en;
    $('c-en').style.color = muted ? 'var(--tm)' : 'var(--tx)';
    $('c-zh').textContent = zh;
    $('c-ph').textContent = ph;
    $('sdisp').style.display = 'none';
  }
  function resetPanel() {
    setPrompt('← 點左側句子開始練習', '', '', true);
    setRecordButton('🎤 請先選擇句子', { disabled: true });
  }
  function selectPhrase(i) {
    const p = S.lesson && S.lesson.phrases && S.lesson.phrases[i];
    if (!p) return;
    cancelRecording();
    if (S.idx !== null) phraseEls[S.idx].classList.remove('on');
    S.idx = i;
    phraseEls[i].classList.add('on');
    setPrompt(p.e, p.z, p.p || '', false);
    setRecordButton('🎤 開始錄音練習');
  }
  function nextPhrase() {
    const list = S.lesson && S.lesson.phrases;
    if (list && list.length) selectPhrase(S.idx === null ? 0 : (S.idx + 1) % list.length);
  }

  // ══════════════════════════════════════
  // RECORDING UI
  // ══════════════════════════════════════
  function cancelRecording() {
    if (!Recorder.cancel() || S.idx === null) return;
    $('sdisp').style.display = 'none';
    setRecordButton('🎤 開始錄音練習');
  }
  function showPanel(...nodes) {
    const sd = $('sdisp');
    sd.style.display = 'block';
    sd.replaceChildren(...nodes);
  }
  function showMicError(msg) {
    setRecordButton('🎤 開始錄音');
    showPanel(el('div', 'mic-error', msg));
  }
  function toggleRec() {
    if (S.idx === null) return;
    if (Recorder.isRecording()) { Recorder.stop(); return; }
    setRecordButton('⏳ 正在啟動麥克風...', { disabled: true });
    let volumeBar = null;
    Recorder.start({
      onStart() {
        setRecordButton('⏹ 停止錄音', { recording: true });
        const track = el('div', 'vol-track');
        volumeBar = el('div', 'vol-bar');
        track.appendChild(volumeBar);
        showPanel(el('div', 'vol-label', '// 錄音中，請說出句子...'), track);
      },
      onLevel(pct) { if (volumeBar) volumeBar.style.width = pct + '%'; },
      onStopping() { setRecordButton('⏳ 分析中...', { disabled: true }); },
      onEmpty(nothing) {
        showMicError(nothing ? '⚠️ 沒有偵測到錄音內容，請再試一次。' : '🔇 聲音太小，請靠近麥克風後再試一次。');
      },
      onResult: showScore,
      onError(err) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          showMicError('⛔ 麥克風權限被拒絕，請在瀏覽器網址列允許麥克風存取後重試。');
        } else if (err.name === 'NotFoundError') {
          showMicError('🔌 找不到麥克風裝置，請確認麥克風已連接。');
        } else {
          showMicError('❌ 無法啟動麥克風：' + err.message);
        }
      },
    });
  }

  function showScore() {
    const l = S.lesson, idx = S.idx;
    const words = l.phrases[idx].e.replace(/[.,!?'"]/g, '').split(' ');
    // 根據實際有錄到聲音給予合理分數（仍是估算，真正語音評分需要 AI API）
    const ws = words.map(w => ({ w, s: Math.random() > .45 ? 'g' : Math.random() > .4 ? 'o' : 'b' }));
    const good = ws.filter(x => x.s === 'g').length;
    const sc = Math.min(96, Math.round(58 + (good / words.length) * 34 + Math.random() * 6));
    const col = sc >= 85 ? 'var(--gr)' : sc >= 70 ? 'var(--ye)' : 'var(--or)';
    const msg = sc >= 85 ? '🎉 非常棒！發音準確，語調自然，繼續保持！'
      : sc >= 70 ? '👍 不錯！注意標黃色的單字，多聽示範再練習。'
        : '💪 繼續練習！注意橘色標示的單字，建議先聽示範再跟讀。';

    let done = S.donePhrases.get(l.id);
    if (!done) S.donePhrases.set(l.id, done = new Set());
    done.add(idx);
    markPhraseDone(phraseEls[idx]);
    S.phrases++;
    S.scoreSum += sc;
    S.scoreCount++;

    const wrap = el('div', 'sbw');
    const label = el('div', 'sbl2');
    const value = el('span', '', `${sc}/100`);
    value.style.color = col;
    label.append(el('span', '', '整體分數'), value);
    const bar = el('div', 'sb'), fill = el('div', 'sbf');
    fill.style.width = '0%';
    fill.style.background = col;
    bar.appendChild(fill);
    wrap.append(label, bar);
    const wordRow = el('div', 'ws2');
    wordRow.append(...ws.map(x => el('span', 'ww w' + x.s, x.w)));
    showPanel(wrap, wordRow, el('div', 'fmsg', msg));
    setTimeout(() => { fill.style.width = sc + '%'; }, 50);
    setRecordButton('🎤 再試一次');

    if (done.size === l.phrases.length && !S.doneLessons.has(l.id)) {
      S.doneLessons.add(l.id);
      S.lessonsDone++;
      const card = cards.get(l.id);
      if (card) card.classList.add('done2');
      toast('🎉', `課程完成！你已學完「${l.name}」`);
    }
    updateHome();
  }

  // ══════════════════════════════════════
  // SPEECH
  // ══════════════════════════════════════
  function speak(txt) {
    if (!('speechSynthesis' in window)) return false;
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'en-US'; u.rate = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    return true;
  }
  function playNative() {
    if (S.idx === null || !S.lesson) return;
    if (speak(S.lesson.phrases[S.idx].e)) toast('🔊', '正在播放示範發音...');
    else toast('ℹ️', '請使用 Chrome 瀏覽器以支援語音播放');
  }

  // ══════════════════════════════════════
  // DRILLS
  // ══════════════════════════════════════
  function renderDrillPage() {
    $('topic-btns').replaceChildren(...Array.from(Store.drills().keys(), k => {
      const b = el('button', 'tb' + (k === S.drillTopic ? ' on' : ''), Store.topicName(k));
      b.dataset.action = 'set-topic';
      b.dataset.topic = k;
      return b;
    }));
    initDrill();
  }
  function setDrillTopic(btn) {
    document.querySelectorAll('#topic-btns .tb.on').forEach(b => b.classList.remove('on'));
    btn.classList.add('on');
    S.drillTopic = btn.dataset.topic;
    const name = Store.topicName(S.drillTopic);
    $('ct-title').textContent = name;
    $('ct-desc').textContent = `練習「${name}」情境的英文對話`;
    initDrill();
  }
  function initDrill() {
    S.drill = Store.drills().get(S.drillTopic) || [];
    S.drillStep = 0;
    S.drillRun++; // 讓上一輪尚未觸發的計時器失效
    $('cmsgs').replaceChildren();
    renderDrillStep();
  }
  function scrollChat() { const m = $('cmsgs'); m.scrollTop = m.scrollHeight; }
  function chatMessage(side, avatar, bubble) {
    const msg = el('div', 'cmsg ' + side);
    const body = side === 'a' ? el('div') : bubble;
    if (side === 'a') body.appendChild(bubble);
    msg.append(el('div', 'cav', avatar), body);
    $('cmsgs').appendChild(msg);
  }
  function actionButton(cls, label, action) {
    const b = el('button', cls, label);
    b.dataset.action = action;
    return b;
  }
  function renderDrillStep() {
    const total = S.drill.length, step = S.drillStep;
    const pct = total ? step / total * 100 : 0;
    $('drill-stat').textContent = `${step} / ${total}`;
    $('dp-fill').style.width = pct + '%';
    $('dp-txt').textContent = Math.round(pct) + '%';
    const area = $('opt-area');
    if (!total) {
      area.replaceChildren(emptyNote('這個情境目前沒有題目，請前往後台新增。'));
      return;
    }
    if (step >= total) {
      const done = el('div', 'drill-done');
      done.append(
        el('div', 'drill-done-ic', '🎉'), el('div', 'drill-done-ttl', '全部完成！'),
        el('div', 'drill-done-sub', '太棒了，你完成了所有練習'),
        actionButton('btn btn-p', '🔄 再練一次', 'restart-drill'),
      );
      area.replaceChildren(done);
      return;
    }
    const q = S.drill[step];
    const bubble = el('div', 'cbub');
    bubble.appendChild(el('div', 'cq', q.q));
    if (q.z) bubble.appendChild(el('div', 'zh', q.z));
    chatMessage('a', '🤖', bubble);
    scrollChat();
    S.drillAnswered = false;
    const opts = el('div', 'opts-grid');
    opts.append(...q.opts.map((o, i) => {
      const b = actionButton('opt-btn', o, 'answer');
      b.dataset.i = i;
      return b;
    }));
    area.replaceChildren(opts);
  }
  function answerDrill(chosen) {
    if (S.drillAnswered) return;
    S.drillAnswered = true;
    const q = S.drill[S.drillStep];
    document.querySelectorAll('#opt-area .opt-btn').forEach((b, i) => {
      b.disabled = true;
      if (i === q.ans) b.classList.add('correct');
      else if (i === chosen) b.classList.add('wrong');
    });
    chatMessage('u', '😊', el('div', 'cbub', q.opts[chosen]));
    const correct = chosen === q.ans;
    const bubble = el('div', 'cbub');
    bubble.appendChild(el('div', 'fb-title ' + (correct ? 'ok' : 'no'), correct ? '✅ 正確！' : '❌ 正確答案是：'));
    if (!correct) bubble.appendChild(el('div', 'fb-answer', `"${q.opts[q.ans]}"`));
    bubble.appendChild(el('div', 'fb-exp', '💡 ' + q.exp));
    chatMessage('a', '🤖', bubble);
    scrollChat();
    const run = S.drillRun;
    setTimeout(() => {
      if (run !== S.drillRun) return;
      const row = el('div', 'drill-next');
      row.append(
        actionButton('btn btn-s btn-sm', '🔊 聽正確發音', 'play-drill'),
        actionButton('btn btn-p btn-sm', '下一題 →', 'next-drill'),
      );
      $('opt-area').replaceChildren(row);
    }, 350);
  }
  function playDrillAnswer() {
    const q = S.drill[S.drillStep];
    if (q && speak(q.opts[q.ans])) toast('🔊', '播放正確答案發音');
  }

  // ══════════════════════════════════════
  // TIPS
  // ══════════════════════════════════════
  function renderTips() {
    $('tips-list').replaceChildren(...TIPS.map((t, i) => {
      const item = el('div', 'ti');
      item.dataset.action = 'toggle-tip';
      const head = el('div', 'tih');
      head.append(el('div', 'tin', '0' + (i + 1)), el('div', 'tit', t.t), el('div', 'tiarr', '›'));
      const example = el('p');
      example.innerHTML = t.ex; // 僅限 data/content.js 內建常數（含排版標籤）
      const box = el('div', 'tex');
      box.append(el('div', 'tex-lbl', '// 範例'), example);
      const body = el('div', 'tib');
      body.append(el('p', '', t.b), box);
      item.append(head, body);
      return item;
    }));
  }

  // ══════════════════════════════════════
  // PROGRESS
  // ══════════════════════════════════════
  function renderAchievements() {
    $('ach-grid').replaceChildren(...ACHS.map(a => {
      const n = el('div', 'ach' + (a.lk ? ' lk' : ''));
      n.append(el('div', 'ach-ic', a.ic), el('div', 'ach-nm', a.nm));
      return n;
    }));
  }
  function renderCalendar() {
    const done = new Set([0, 1, 3, 4, 6, 7, 8, 10, 11, 14, 15, 17, 18, 21, 22, 24, 25, 27]);
    $('cal-grid').replaceChildren(...Array.from({ length: 28 }, (_, i) =>
      el('div', 'cd' + (done.has(i) ? ' dn' : '') + (i === 27 ? ' td2' : ''))));
  }
  function animateProgress() {
    const fills = [];
    $('skill-rows').replaceChildren(...SKILLS.map(s => {
      const row = el('div', 'sr');
      const label = el('div', 'sr-label');
      label.append(el('span', '', s.label), el('span', '', s.val + '%'));
      const bar = el('div', 'sk-bar'), fill = el('div', 'sk-fill');
      fill.style.width = '0%';
      fill.style.background = s.color;
      fills.push([fill, s.val]);
      bar.appendChild(fill);
      row.append(label, bar);
      return row;
    }));
    setTimeout(() => {
      fills.forEach(([fill, val]) => { fill.style.width = val + '%'; });
      const overall = Math.round(SKILLS.reduce((a, b) => a + b.val, 0) / SKILLS.length);
      const circ = 2 * Math.PI * 47;
      setTimeout(() => {
        const ring = $('prog-ring');
        ring.style.strokeDasharray = circ;
        ring.style.strokeDashoffset = circ * (1 - overall / 100);
      }, 100);
      $('ring-pct').textContent = overall + '%';
    }, 50);
  }

  // TOAST
  let toastTimer;
  function toast(ic, msg) {
    clearTimeout(toastTimer);
    $('t-ic').textContent = ic;
    $('t-msg').textContent = msg;
    $('toast').classList.add('sh');
    toastTimer = setTimeout(() => $('toast').classList.remove('sh'), 3000);
  }

  // ══════════════════════════════════════
  // EVENTS
  // ══════════════════════════════════════
  const ACTIONS = {
    'toggle-sidebar': () => setSidebar(!$('sidebar').classList.contains('open')),
    'close-sidebar': () => setSidebar(false),
    'nav': t => nav(t.dataset.page),
    'open-today': () => { const l = Store.lessons()[0]; if (l) openLesson(l.id); },
    'filter': filterLessons,
    'open-lesson': t => openLesson(t.dataset.id),
    'close-detail': closeDetail,
    'select-phrase': t => selectPhrase(Number(t.dataset.i)),
    'toggle-rec': toggleRec,
    'play-native': playNative,
    'next-phrase': nextPhrase,
    'set-topic': setDrillTopic,
    'restart-drill': initDrill,
    'answer': t => answerDrill(Number(t.dataset.i)),
    'next-drill': () => { S.drillStep++; renderDrillStep(); },
    'play-drill': playDrillAnswer,
    'toggle-tip': t => t.classList.toggle('op'),
  };
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-action]');
    if (target && !target.disabled) ACTIONS[target.dataset.action](target);
  });
  window.addEventListener('pagehide', cancelRecording);
  // 其他分頁修改了課程資料時，重建索引與畫面
  window.addEventListener('storage', e => {
    if (!Store.isDataKey(e.key)) return;
    Store.invalidate();
    cards.clear();
    grid.cat = null;
    renderHome();
    if (S.lesson) closeDetail();
    else if (S.page === 'lessons') renderGrid();
    if (S.page === 'chat') renderDrillPage();
  });

  // ══════════════════════════════════════
  // INIT（只渲染首頁，其餘頁面延後到造訪時）
  // ══════════════════════════════════════
  renderWeek();
  renderHome();
})();
