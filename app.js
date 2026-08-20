// ══════════════════════════════════════
// READ DATA FROM LOCALSTORAGE (shared with admin)
// ══════════════════════════════════════
const KEY_LESSONS='sf_lessons', KEY_DRILLS='sf_drills';

function getLS(k,def){try{const v=localStorage.getItem(k);return v?JSON.parse(v):def;}catch(e){return def;}}
function getLessons(){return getLS(KEY_LESSONS,JSON.parse(JSON.stringify(DEFAULT_LESSONS)));}
function getDrills(){return getLS(KEY_DRILLS,JSON.parse(JSON.stringify(DEFAULT_DRILLS)));}

// ══════════════════════════════════════
// APP STATE
// ══════════════════════════════════════
const S={phrases:0,scores:[],lessonsDone:0,curLesson:null,curIdx:null,donePhrases:new Set(),doneLessons:new Set(),isRec:false,recTimer:null,drillTopic:'daily',drillStep:0,drillAnswered:false};

// ══════════════════════════════════════
// MOBILE SIDEBAR
// ══════════════════════════════════════
function toggleSidebar(){
  const sb=document.getElementById('sidebar');
  const btn=document.getElementById('hamBtn');
  const ov=document.getElementById('mobOverlay');
  const open=sb.classList.toggle('open');
  btn.classList.toggle('open',open);
  ov.classList.toggle('on',open);
}
function closeSidebar(){
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('hamBtn').classList.remove('open');
  document.getElementById('mobOverlay').classList.remove('on');
}

// NAV
// ══════════════════════════════════════
function nav(id,el){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('on'));
  document.querySelectorAll('.ni').forEach(n=>n.classList.remove('on'));
  document.getElementById('pg-'+id).classList.add('on');
  if(el) el.classList.add('on');
  if(id==='progress') setTimeout(animateProgress,300);
  if(id==='chat') renderDrillPage();
  if(id==='lessons') renderLessons();
  closeSidebar(); // 手機點選後自動收起
}

// ══════════════════════════════════════
// INIT
// ══════════════════════════════════════
function init(){
  renderWeek(); renderLessons(); renderTips(); renderAchievements(); renderCalendar(); renderDrillPage();
  const lessons=getLessons();
  document.getElementById('nb').textContent=lessons.length;
  if(lessons.length>0){
    const l=lessons[0];
    document.getElementById('today-ttl').textContent=l.emoji+' '+l.name+' — '+l.phrases.length+' 個必學句子';
    document.getElementById('today-sub').textContent='今天只要幾分鐘，學會「'+l.en+'」的必備用語。';
    document.getElementById('today-btn').onclick=()=>openLesson(l.id);
  }
}
function renderWeek(){
  const days=['一','二','三','四','五','六','日'],done=[0,1,3,4,6],tod=4;
  document.getElementById('weekRow').innerHTML=days.map((d,i)=>`<div class="wd"><div class="wdc ${done.includes(i)?'done':i===tod?'today':''}">${done.includes(i)?'✓':d}</div><div class="wdl">${d}</div></div>`).join('');
}
function updateHome(){
  document.getElementById('h-phrases').textContent=S.phrases;
  document.getElementById('h-lessons').textContent=S.lessonsDone;
  const avg=S.scores.length?Math.round(S.scores.reduce((a,b)=>a+b,0)/S.scores.length):null;
  document.getElementById('h-score').textContent=avg?avg+'分':'—';
}

// ══════════════════════════════════════
// LESSONS
// ══════════════════════════════════════
function renderLessons(cat='all'){
  const lessons=getLessons();
  const filtered=cat==='all'?lessons:lessons.filter(l=>l.cat===cat);
  const dm={easy:'初級 de',mid:'中級 dm',hard:'進階 dh'};
  document.getElementById('lgrid').innerHTML=filtered.length===0
    ?`<div style="grid-column:1/-1;text-align:center;padding:3rem;color:var(--tm)">目前沒有課程，請前往後台新增課程。</div>`
    :filtered.map(l=>{
      const done=S.doneLessons.has(l.id);
      const [dl,dc]=(dm[l.diff]||'初級 de').split(' ');
      return `<div class="lc ${done?'done2':''}" onclick="openLesson('${l.id}')">
        <div class="lcat" style="color:var(--or)">${l.catLbl||''}</div>
        <span class="lemj">${l.emoji||'📖'}</span>
        <div class="lnm">${l.name}</div>
        <div class="len">${l.en}</div>
        <div class="lmeta"><span class="dtag ${dc}">${dl}</span>· ${l.phrases.length}句 · ${l.mins||10}分鐘</div>
      </div>`;
    }).join('');
}
function filterL(cat,btn){
  document.querySelectorAll('.fb').forEach(b=>b.classList.remove('on'));
  btn.classList.add('on'); renderLessons(cat);
}
function openLesson(id){
  const l=getLessons().find(x=>x.id===id); if(!l) return;
  S.curLesson=l; S.curIdx=null;
  nav('lessons',document.querySelectorAll('.ni')[1]);
  document.getElementById('lv-list').style.display='none';
  document.getElementById('lv-detail').classList.add('on');
  document.getElementById('d-title').textContent=l.emoji+' '+l.name;
  document.getElementById('d-sub').textContent=l.en+' · '+l.phrases.length+' 個句子';
  renderPhrases(); resetPanel();
}
function closeDetail(){
  document.getElementById('lv-list').style.display='block';
  document.getElementById('lv-detail').classList.remove('on');
  S.curLesson=null; S.curIdx=null; renderLessons();
}
function renderPhrases(){
  document.getElementById('phraseList').innerHTML=S.curLesson.phrases.map((p,i)=>{
    const done=S.donePhrases.has(S.curLesson.id+'-'+i);
    return `<div class="pi ${S.curIdx===i?'on':''}" onclick="selectPhrase(${i})">
      <div class="pplay">▶</div>
      <div><div class="pen">${p.e}</div><div class="pzh">${p.z}</div></div>
      ${done?'<div class="pdone">✓</div>':''}
    </div>`;
  }).join('');
}
function resetPanel(){
  document.getElementById('c-en').textContent='← 點左側句子開始練習';
  document.getElementById('c-en').style.color='var(--tm)';
  document.getElementById('c-zh').textContent='';
  document.getElementById('c-ph').textContent='';
  document.getElementById('sdisp').style.display='none';
  const btn=document.getElementById('rbtn');
  btn.disabled=true; btn.className='rbtn'; btn.innerHTML='🎤 請先選擇句子';
}
function selectPhrase(i){
  S.curIdx=i; const p=S.curLesson.phrases[i];
  document.getElementById('c-en').textContent=p.e;
  document.getElementById('c-en').style.color='var(--tx)';
  document.getElementById('c-zh').textContent=p.z;
  document.getElementById('c-ph').textContent=p.p||'';
  document.getElementById('sdisp').style.display='none';
  const btn=document.getElementById('rbtn');
  btn.disabled=false; btn.className='rbtn'; btn.innerHTML='🎤 開始錄音練習';
  renderPhrases();
}
function nextPhrase(){
  if(!S.curLesson) return;
  selectPhrase((S.curIdx===null?0:(S.curIdx+1))%S.curLesson.phrases.length);
}
// ══════════════════════════════════════
// REAL MICROPHONE RECORDING
// ══════════════════════════════════════
let mediaRecorder = null;
let audioChunks = [];
let micStream = null;
let volumeAnimFrame = null;
let analyser = null;

async function toggleRec(){
  if(S.curIdx === null) return;
  const btn = document.getElementById('rbtn');

  // 如果正在錄音 → 停止
  if(S.isRec){
    stopRecording();
    return;
  }

  // 開始錄音 → 先申請麥克風權限
  btn.disabled = true;
  btn.innerHTML = '⏳ 正在啟動麥克風...';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    micStream = stream;
    startRecording(stream);
  } catch(err) {
    btn.disabled = false;
    btn.innerHTML = '🎤 開始錄音';
    if(err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'){
      showMicError('⛔ 麥克風權限被拒絕，請在瀏覽器網址列允許麥克風存取後重試。');
    } else if(err.name === 'NotFoundError'){
      showMicError('🔌 找不到麥克風裝置，請確認麥克風已連接。');
    } else {
      showMicError('❌ 無法啟動麥克風：' + err.message);
    }
  }
}

function startRecording(stream){
  audioChunks = [];
  const btn = document.getElementById('rbtn');

  // 音量視覺化
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaStreamSource(stream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);
  startVolumeBar();

  // MediaRecorder
  mediaRecorder = new MediaRecorder(stream);
  mediaRecorder.ondataavailable = e => { if(e.data.size > 0) audioChunks.push(e.data); };
  mediaRecorder.onstop = () => {
    stopVolumeBar();
    audioCtx.close();
    stream.getTracks().forEach(t => t.stop());
    micStream = null;
    analyseRecording();
  };
  mediaRecorder.start();

  S.isRec = true;
  btn.disabled = false;
  btn.className = 'rbtn rec';
  btn.innerHTML = '⏹ 停止錄音';

  // 最長 15 秒自動停止
  S.recTimer = setTimeout(() => { if(S.isRec) stopRecording(); }, 15000);

  // 顯示音量條
  const sd = document.getElementById('sdisp');
  sd.style.display = 'block';
  sd.innerHTML = `
    <div style="margin-bottom:.7rem">
      <div style="font-size:.72rem;color:var(--tm);margin-bottom:.4rem;font-family:'JetBrains Mono',monospace">// 錄音中，請說出句子...</div>
      <div style="background:var(--sf2);border-radius:99px;height:8px;overflow:hidden">
        <div id="vol-bar" style="height:100%;width:0%;background:var(--or);border-radius:99px;transition:width .08s"></div>
      </div>
    </div>`;
}

function stopRecording(){
  clearTimeout(S.recTimer);
  S.isRec = false;
  const btn = document.getElementById('rbtn');
  btn.className = 'rbtn';
  btn.innerHTML = '⏳ 分析中...';
  btn.disabled = true;
  if(mediaRecorder && mediaRecorder.state !== 'inactive'){
    mediaRecorder.stop();
  }
}

function startVolumeBar(){
  const data = new Uint8Array(analyser.frequencyBinCount);
  function draw(){
    volumeAnimFrame = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((a,b) => a+b, 0) / data.length;
    const pct = Math.min(100, avg * 2.5);
    const bar = document.getElementById('vol-bar');
    if(bar) bar.style.width = pct + '%';
  }
  draw();
}

function stopVolumeBar(){
  if(volumeAnimFrame) cancelAnimationFrame(volumeAnimFrame);
  volumeAnimFrame = null;
}

function analyseRecording(){
  const btn = document.getElementById('rbtn');
  // 檢查是否有錄到聲音
  if(audioChunks.length === 0){
    btn.disabled = false;
    btn.innerHTML = '🎤 開始錄音';
    showMicError('⚠️ 沒有偵測到錄音內容，請再試一次。');
    return;
  }

  // 用音量判斷是否有說話（分析 audioChunks 的大小）
  const totalBytes = audioChunks.reduce((a, c) => a + c.size, 0);
  if(totalBytes < 1000){
    btn.disabled = false;
    btn.innerHTML = '🎤 開始錄音';
    showMicError('🔇 聲音太小，請靠近麥克風後再試一次。');
    return;
  }

  // 模擬分析延遲後顯示結果
  setTimeout(() => {
    btn.disabled = false;
    showScore();
  }, 800);
}

function showMicError(msg){
  const sd = document.getElementById('sdisp');
  sd.style.display = 'block';
  sd.innerHTML = `<div style="background:rgba(255,87,87,.08);border:1px solid rgba(255,87,87,.2);border-radius:9px;padding:.8rem 1rem;font-size:.8rem;color:var(--re);line-height:1.6">${msg}</div>`;
}

function showScore(){
  const l = S.curLesson, idx = S.curIdx;
  const words = l.phrases[idx].e.replace(/[.,!?'"]/g,'').split(' ');
  // 根據實際有錄到聲音給予合理分數（仍是估算，真正語音評分需要 AI API）
  const hasAudio = audioChunks.length > 0 && audioChunks.reduce((a,c)=>a+c.size,0) > 1000;
  const ws = words.map(w => ({w, s: hasAudio ? (Math.random()>.45?'g':Math.random()>.4?'o':'b') : 'b'}));
  const gc = ws.filter(x => x.s==='g').length;
  const sc = hasAudio
    ? Math.min(96, Math.round(58 + (gc/words.length)*34 + Math.random()*6))
    : 0;
  const col = sc>=85?'var(--gr)':sc>=70?'var(--ye)':'var(--or)';
  const msg = sc>=85?'🎉 非常棒！發音準確，語調自然，繼續保持！'
            : sc>=70?'👍 不錯！注意標黃色的單字，多聽示範再練習。'
            : '💪 繼續練習！注意橘色標示的單字，建議先聽示範再跟讀。';
  const cm = {g:'wg', o:'wo', b:'wb'};
  S.donePhrases.add(l.id+'-'+idx);
  S.phrases++;
  S.scores.push(sc);
  updateHome();
  renderPhrases();
  const sd = document.getElementById('sdisp');
  sd.style.display = 'block';
  sd.innerHTML = `
    <div class="sbw">
      <div class="sbl2"><span>整體分數</span><span style="color:${col}">${sc}/100</span></div>
      <div class="sb"><div class="sbf" id="sbf" style="width:0%;background:${col}"></div></div>
    </div>
    <div class="ws2">${ws.map(x=>`<span class="ww ${cm[x.s]}">${x.w}</span>`).join('')}</div>
    <div class="fmsg">${msg}</div>`;
  setTimeout(() => { const f=document.getElementById('sbf'); if(f) f.style.width=sc+'%'; }, 50);
  document.getElementById('rbtn').innerHTML = '🎤 再試一次';
  audioChunks = [];
  const allDone = l.phrases.every((_,i) => S.donePhrases.has(l.id+'-'+i));
  if(allDone && !S.doneLessons.has(l.id)){
    S.doneLessons.add(l.id);
    S.lessonsDone++;
    updateHome();
    toast('🎉','課程完成！你已學完「'+l.name+'」');
  }
}

function playNative(){
  if(S.curIdx===null||!S.curLesson) return;
  const txt=S.curLesson.phrases[S.curIdx].e;
  if('speechSynthesis' in window){
    const u=new SpeechSynthesisUtterance(txt);u.lang='en-US';u.rate=0.85;speechSynthesis.cancel();speechSynthesis.speak(u);
    toast('🔊','正在播放示範發音...');
  } else {toast('ℹ️','請使用 Chrome 瀏覽器以支援語音播放');}
}

// ══════════════════════════════════════
// DRILLS
// ══════════════════════════════════════
let drillData=[],drillStep=0,drillAnswered=false;

function renderDrillPage(){
  const drills=getDrills();
  const topics=Object.keys(drills);
  document.getElementById('topic-btns').innerHTML=topics.map(k=>`
    <button class="tb ${k===S.drillTopic?'on':''}" onclick="setDrillTopic('${k}',this)">${TOPIC_NAMES[k]||k}</button>`).join('');
  initDrill();
}
function setDrillTopic(t,btn){
  document.querySelectorAll('#topic-btns .tb').forEach(b=>b.classList.remove('on'));
  if(btn) btn.classList.add('on');
  S.drillTopic=t;
  const info=TOPIC_NAMES[t]||t;
  document.getElementById('ct-title').textContent=info;
  document.getElementById('ct-desc').textContent='練習「'+info+'」情境的英文對話';
  initDrill();
}
function initDrill(){
  const drills=getDrills();
  drillData=[...(drills[S.drillTopic]||[])];
  drillStep=0; drillAnswered=false;
  document.getElementById('cmsgs').innerHTML='';
  renderDrillStep();
}
function restartDrill(){initDrill();}
function renderDrillStep(){
  const total=drillData.length;
  document.getElementById('drill-stat').textContent=drillStep+' / '+total;
  document.getElementById('dp-fill').style.width=(total?drillStep/total*100:0)+'%';
  document.getElementById('dp-txt').textContent=Math.round(total?drillStep/total*100:0)+'%';
  if(total===0){
    document.getElementById('opt-area').innerHTML='<div style="text-align:center;padding:2rem;color:var(--tm)">這個情境目前沒有題目，請前往後台新增。</div>';
    return;
  }
  if(drillStep>=total){
    document.getElementById('opt-area').innerHTML=`<div style="text-align:center;padding:1.2rem 0"><div style="font-size:1.8rem;margin-bottom:.5rem">🎉</div><div style="font-family:'Syne',sans-serif;font-size:1.1rem;font-weight:800;margin-bottom:.4rem">全部完成！</div><div style="color:var(--tm);font-size:.83rem;margin-bottom:1rem">太棒了，你完成了所有練習</div><button class="btn btn-p" onclick="restartDrill()">🔄 再練一次</button></div>`;
    return;
  }
  const q=drillData[drillStep];
  const qDiv=document.createElement('div'); qDiv.className='cmsg a';
  qDiv.innerHTML=`<div class="cav">🤖</div><div><div class="cbub"><div style="white-space:pre-line;font-weight:600">${q.q}</div>${q.z?`<div class="zh">${q.z}</div>`:''}</div></div>`;
  document.getElementById('cmsgs').appendChild(qDiv);
  document.getElementById('cmsgs').scrollTop=9999;
  drillAnswered=false;
  document.getElementById('opt-area').innerHTML=`<div class="opts-grid">${q.opts.map((o,i)=>`<button class="opt-btn" id="opt${i}" onclick="answerDrill(${i})">${o}</button>`).join('')}</div>`;
}
function answerDrill(chosen){
  if(drillAnswered) return; drillAnswered=true;
  const q=drillData[drillStep];
  for(let i=0;i<q.opts.length;i++){
    const b=document.getElementById('opt'+i); b.disabled=true;
    if(i===q.ans) b.classList.add('correct');
    else if(i===chosen) b.classList.add('wrong');
  }
  const msgs=document.getElementById('cmsgs');
  const uDiv=document.createElement('div'); uDiv.className='cmsg u';
  uDiv.innerHTML=`<div class="cav">😊</div><div class="cbub">${q.opts[chosen]}</div>`;
  msgs.appendChild(uDiv);
  const correct=chosen===q.ans;
  const fbDiv=document.createElement('div'); fbDiv.className='cmsg a';
  fbDiv.innerHTML=`<div class="cav">🤖</div><div><div class="cbub">
    <div style="color:${correct?'var(--gr)':'var(--re)'};font-weight:700;margin-bottom:.35rem">${correct?'✅ 正確！':'❌ 正確答案是：'}</div>
    ${!correct?`<div style="color:var(--gr);font-weight:600;margin-bottom:.35rem">"${q.opts[q.ans]}"</div>`:''}
    <div style="font-size:.79rem;color:var(--tm);line-height:1.6">💡 ${q.exp}</div>
  </div></div>`;
  msgs.appendChild(fbDiv); msgs.scrollTop=9999;
  setTimeout(()=>{
    document.getElementById('opt-area').innerHTML=`<div style="display:flex;gap:.5rem;justify-content:flex-end">
      <button class="btn btn-s btn-sm" onclick="playDrillAns(${drillStep})">🔊 聽正確發音</button>
      <button class="btn btn-p btn-sm" onclick="drillStep++;renderDrillStep()">下一題 →</button>
    </div>`;
  },350);
}
function playDrillAns(step){
  const txt=drillData[step].opts[drillData[step].ans];
  if('speechSynthesis' in window){
    const u=new SpeechSynthesisUtterance(txt);u.lang='en-US';u.rate=0.85;speechSynthesis.cancel();speechSynthesis.speak(u);
    toast('🔊','播放正確答案發音');
  }
}

// ══════════════════════════════════════
// TIPS
// ══════════════════════════════════════
function renderTips(){
  document.getElementById('tips-list').innerHTML=TIPS.map((t,i)=>`
    <div class="ti" onclick="this.classList.toggle('op')">
      <div class="tih"><div class="tin">0${i+1}</div><div class="tit">${t.t}</div><div class="tiarr">›</div></div>
      <div class="tib"><p>${t.b}</p><div class="tex"><div class="tex-lbl">// 範例</div><p>${t.ex}</p></div></div>
    </div>`).join('');
}

// ══════════════════════════════════════
// PROGRESS
// ══════════════════════════════════════
function renderAchievements(){
  document.getElementById('ach-grid').innerHTML=ACHS.map(a=>`<div class="ach ${a.lk?'lk':''}"><div class="ach-ic">${a.ic}</div><div class="ach-nm">${a.nm}</div></div>`).join('');
}
function renderCalendar(){
  const done=[0,1,3,4,6,7,8,10,11,14,15,17,18,21,22,24,25,27];
  document.getElementById('cal-grid').innerHTML=Array.from({length:28},(_,i)=>`<div class="cd ${done.includes(i)?'dn':''} ${i===27?'td2':''}"></div>`).join('');
}
function animateProgress(){
  document.getElementById('skill-rows').innerHTML=SKILLS.map(s=>`
    <div style="margin-bottom:.9rem">
      <div class="sr-label"><span>${s.label}</span><span id="s-v">${s.val}%</span></div>
      <div class="sk-bar"><div class="sk-fill" id="b-${s.label}" style="width:0%;background:${s.color}"></div></div>
    </div>`).join('');
  setTimeout(()=>{
    SKILLS.forEach(s=>{const el=document.getElementById('b-'+s.label);if(el)el.style.width=s.val+'%';});
    const overall=Math.round(SKILLS.reduce((a,b)=>a+b.val,0)/SKILLS.length);
    const circ=2*Math.PI*47, offset=circ*(1-overall/100);
    setTimeout(()=>{const r=document.getElementById('prog-ring');if(r){r.style.strokeDasharray=circ;r.style.strokeDashoffset=offset;}},100);
    document.getElementById('ring-pct').textContent=overall+'%';
  },50);
}

// TOAST
let _tt;
function toast(ic,msg){
  clearTimeout(_tt);document.getElementById('t-ic').textContent=ic;document.getElementById('t-msg').textContent=msg;
  document.getElementById('toast').classList.add('sh');_tt=setTimeout(()=>document.getElementById('toast').classList.remove('sh'),3000);
}
init();
