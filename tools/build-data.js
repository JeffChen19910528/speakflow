#!/usr/bin/env node
// 由 data/lessons.js（唯一資料來源）產生：
//   data/gen/index.js   課程摘要（首屏只載入這個）
//   data/gen/<分類>.js  各分類的句子內容（點開課程時才載入）
// 用法：node tools/build-data.js          重新產生
//       node tools/build-data.js --check  只檢查產出是否與來源一致
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'data', 'gen');
const HEADER = '// 自動產生，請勿手動修改。來源：data/lessons.js，指令：node tools/build-data.js\n';

function loadSource() {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, 'data', 'lessons.js'), 'utf8'), ctx);
  return JSON.parse(vm.runInContext('JSON.stringify(DEFAULT_LESSONS)', ctx));
}

function validate(lessons) {
  const seen = new Set();
  for (const l of lessons) {
    if (!/^[A-Za-z0-9_-]+$/.test(l.id || '')) throw new Error(`課程 id 格式錯誤：${l.id}`);
    if (seen.has(l.id)) throw new Error(`課程 id 重複：${l.id}`);
    seen.add(l.id);
    // 分類名稱會成為檔名，因此限制字元
    if (!/^[a-z_]+$/.test(l.cat || '') || l.cat === 'index') throw new Error(`分類名稱錯誤：${l.id} / ${l.cat}`);
    if (!Array.isArray(l.phrases) || !l.phrases.length || l.phrases.some(p => !p.e)) {
      throw new Error(`課程缺少句子：${l.id}`);
    }
  }
}

function build(lessons) {
  const files = new Map();
  const index = lessons.map(({ phrases, ...meta }) => ({ ...meta, n: phrases.length }));
  files.set('index.js', `${HEADER}window.LESSON_CHUNKS = Object.create(null);\nconst LESSON_INDEX = [\n${index.map(l => JSON.stringify(l)).join(',\n')}\n];\n`);

  const byCat = new Map();
  for (const l of lessons) {
    if (!byCat.has(l.cat)) byCat.set(l.cat, []);
    byCat.get(l.cat).push(l);
  }
  for (const [cat, list] of byCat) {
    const rows = list.map(l => `${JSON.stringify(l.id)}:${JSON.stringify(l.phrases)}`);
    files.set(`${cat}.js`, `${HEADER}window.LESSON_CHUNKS[${JSON.stringify(cat)}] = {\n${rows.join(',\n')}\n};\n`);
  }
  return files;
}

const lessons = loadSource();
validate(lessons);
const files = build(lessons);

if (process.argv.includes('--check')) {
  const norm = s => s.replace(/\r\n/g, '\n');
  const existing = fs.existsSync(outDir) ? fs.readdirSync(outDir) : [];
  const stale = [...files].filter(([name, body]) =>
    !existing.includes(name) || norm(fs.readFileSync(path.join(outDir, name), 'utf8')) !== body
  ).map(([name]) => name).concat(existing.filter(name => !files.has(name)));
  if (stale.length) {
    console.error(`data/gen 已過期，請執行 node tools/build-data.js：${stale.join(', ')}`);
    process.exit(1);
  }
  console.log(`OK：${lessons.length} 堂課程，data/gen 與來源一致`);
} else {
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of fs.readdirSync(outDir)) if (!files.has(name)) fs.unlinkSync(path.join(outDir, name));
  for (const [name, body] of files) fs.writeFileSync(path.join(outDir, name), body);
  console.log(`已產生 ${files.size} 個檔案（${lessons.length} 堂課程）`);
}
