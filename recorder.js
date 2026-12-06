// ══════════════════════════════════════
// REAL MICROPHONE RECORDING
// 同一時間只允許一個 session；cancel() 保證釋放麥克風、計時器與 AudioContext，
// 過期 session 的非同步回呼一律忽略。
// ══════════════════════════════════════
const Recorder = (() => {
  'use strict';
  const MAX_MS = 15000, MIN_BYTES = 1000, ANALYSE_MS = 800;
  let cur = null;

  const stopTracks = stream => stream.getTracks().forEach(t => t.stop());

  function release(s) {
    clearTimeout(s.maxTimer);
    cancelAnimationFrame(s.frame);
    if (s.ctx) { s.ctx.close().catch(() => {}); s.ctx = null; }
    if (s.stream) { stopTracks(s.stream); s.stream = null; }
  }

  function cancel() {
    const s = cur;
    if (!s) return false;
    cur = null;
    clearTimeout(s.resultTimer);
    if (s.rec && s.rec.state !== 'inactive') {
      s.rec.onstop = null;
      s.rec.stop();
    }
    release(s);
    return true;
  }

  // 音量視覺化
  function meter(s, onLevel) {
    s.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = s.ctx.createAnalyser();
    analyser.fftSize = 256;
    s.ctx.createMediaStreamSource(s.stream).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    (function draw() {
      s.frame = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      onLevel(Math.min(100, (sum / data.length) * 2.5));
    })();
  }

  function finish(s, h) {
    if (cur !== s) return;
    release(s);
    // 檢查是否有錄到聲音
    if (!s.chunks || s.bytes < MIN_BYTES) {
      cur = null;
      h.onEmpty(s.chunks === 0);
      return;
    }
    // 模擬分析延遲後顯示結果
    s.resultTimer = setTimeout(() => { cur = null; h.onResult(); }, ANALYSE_MS);
  }

  function stop() {
    const s = cur;
    if (!s || !s.rec || s.rec.state === 'inactive') return;
    clearTimeout(s.maxTimer);
    s.rec.stop();
    s.handlers.onStopping();
  }

  async function start(handlers) {
    cancel();
    const s = cur = { handlers, chunks: 0, bytes: 0 };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (cur !== s) { stopTracks(stream); return; } // 等待授權期間已被取消
      s.stream = stream;
      s.rec = new MediaRecorder(stream);
      s.rec.ondataavailable = e => { if (e.data.size > 0) { s.chunks++; s.bytes += e.data.size; } };
      s.rec.onstop = () => finish(s, handlers);
      s.rec.start();
      s.maxTimer = setTimeout(stop, MAX_MS); // 最長 15 秒自動停止
      handlers.onStart();
      meter(s, handlers.onLevel);
    } catch (err) {
      if (cur !== s) return;
      cancel();
      handlers.onError(err);
    }
  }

  return {
    start, stop, cancel,
    isRecording: () => !!(cur && cur.rec && cur.rec.state === 'recording'),
  };
})();
