// ══════════════════════════════════════
// DATA LAYER
// 資料只解析、驗證一次並建立索引：
//   依 id 查課程 O(1)、依分類取清單 O(1)
// localStorage（sf_lessons / sf_drills）視為不可信輸入，一律先驗證。
// ══════════════════════════════════════
const Store = (() => {
  'use strict';
  const KEY_LESSONS = 'sf_lessons';
  const KEY_DRILLS = 'sf_drills';

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const text = v => typeof v === 'string' ? v : (Number.isFinite(v) ? String(v) : '');

  function readJSON(key) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? null : JSON.parse(v);
    } catch (e) { return null; }
  }

  function lessonMeta(l, count, phrases) {
    return {
      id: text(l.id), cat: text(l.cat), catLbl: text(l.catLbl), emoji: text(l.emoji),
      name: text(l.name), en: text(l.en), diff: text(l.diff),
      mins: Number(l.mins) > 0 ? Number(l.mins) : 10,
      count, phrases,
    };
  }

  function cleanLesson(l) {
    if (!isObj(l) || !text(l.id) || !Array.isArray(l.phrases)) return null;
    const phrases = l.phrases
      .filter(p => isObj(p) && text(p.e))
      .map(p => ({ e: text(p.e), z: text(p.z), p: text(p.p) }));
    return lessonMeta(l, phrases.length, phrases);
  }

  // 回傳 null 代表沒有可用的自訂資料，改用內建課程
  function customLessons() {
    const raw = readJSON(KEY_LESSONS);
    if (!Array.isArray(raw)) return null;
    const list = raw.map(cleanLesson).filter(Boolean);
    return raw.length && !list.length ? null : list;
  }

  let db = null;
  function lessonDb() {
    if (db) return db;
    const source = customLessons() || LESSON_INDEX.map(l => lessonMeta(l, l.n, null));
    const all = [], byId = new Map(), byCat = new Map();
    for (const l of source) {
      if (byId.has(l.id)) continue;
      all.push(l);
      byId.set(l.id, l);
      if (!byCat.has(l.cat)) byCat.set(l.cat, []);
      byCat.get(l.cat).push(l);
    }
    return (db = { all, byId, byCat });
  }

  // ── 句子內容分批載入（每個分類只載一次）──
  const pending = new Map();
  function loadChunk(cat) {
    let p = pending.get(cat);
    if (p) return p;
    p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const fail = () => { s.remove(); pending.delete(cat); reject(new Error('無法載入課程內容')); };
      s.src = 'data/gen/' + encodeURIComponent(cat) + '.js';
      s.onload = () => window.LESSON_CHUNKS[cat] ? resolve(window.LESSON_CHUNKS[cat]) : fail();
      s.onerror = fail;
      document.head.appendChild(s);
    });
    pending.set(cat, p);
    return p;
  }

  async function loadPhrases(lesson) {
    if (lesson.phrases) return lesson.phrases;
    const chunk = await loadChunk(lesson.cat);
    if (!Array.isArray(chunk[lesson.id])) { pending.delete(lesson.cat); throw new Error('課程內容不存在'); }
    return (lesson.phrases = chunk[lesson.id]);
  }

  // ── 對話練習 ──
  function cleanQuestion(q) {
    if (!isObj(q) || !text(q.q) || !Array.isArray(q.opts) || !q.opts.length) return null;
    const opts = q.opts.map(text);
    if (!Number.isInteger(q.ans) || q.ans < 0 || q.ans >= opts.length) return null;
    return { q: text(q.q), z: text(q.z), opts, ans: q.ans, exp: text(q.exp) };
  }
  function toTopicMap(obj) {
    return new Map(Object.entries(obj)
      .filter(([, list]) => Array.isArray(list))
      .map(([k, list]) => [k, list.map(cleanQuestion).filter(Boolean)]));
  }
  let drillDb = null;
  function drills() {
    if (drillDb) return drillDb;
    const raw = readJSON(KEY_DRILLS);
    if (isObj(raw)) {
      const custom = toTopicMap(raw);
      if (custom.size || !Object.keys(raw).length) return (drillDb = custom);
    }
    return (drillDb = toTopicMap(DEFAULT_DRILLS));
  }

  return {
    lessons: (cat = 'all') => cat === 'all' ? lessonDb().all : (lessonDb().byCat.get(cat) || []),
    lesson: id => lessonDb().byId.get(id),
    loadPhrases,
    drills,
    topicName: k => Object.prototype.hasOwnProperty.call(TOPIC_NAMES, k) ? TOPIC_NAMES[k] : k,
    isDataKey: k => k === null || k === KEY_LESSONS || k === KEY_DRILLS,
    invalidate() { db = null; drillDb = null; },
  };
})();
