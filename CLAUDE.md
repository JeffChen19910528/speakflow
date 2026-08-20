# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

SpeakFlow (英文口說學習平台) is a single-page, no-build, no-backend English speaking practice site. The application is static HTML/CSS/JS served directly (no bundler, no build step, no package.json, no test suite) split across a few plain files: `index.html` (markup), `style.css` (all CSS), `data/lessons.js` / `data/drills.js` / `data/content.js` (static content literals), and `app.js` (all app logic). Files are loaded via ordinary `<link>`/`<script src>` tags — GitHub Pages (or any static file server) can serve the repo root as-is.

## Running the app

Because microphone access requires a secure context, opening `index.html` directly via `file://` in Chrome blocks the mic. Serve it locally instead:

```bash
python -m http.server 8080
# open http://localhost:8080
```

(Or use the VS Code Live Server extension.) There is no lint/build/test command — verify changes by loading the page in a browser and exercising the feature manually (lesson practice, recording, drills).

## Architecture

- **`index.html`**: markup only — a `.shell` layout with a fixed `.sidebar` (nav) and a main content area containing one `<section>`/page per feature (home, lessons, drills, tips, progress), toggled via `nav(id, el)`. Loads `style.css`, then the three `data/*.js` files, then `app.js`, via plain `<link>`/`<script src>` tags (order matters — `app.js` reads the data globals at load time).
- **`style.css`**: all CSS, using CSS custom properties defined on `:root` (`--bg`, `--or` orange accent, `--gr`/`--ye`/`--re` status colors, etc.) for the dark theme.
- **`app.js`**: all app logic, no modules/imports, no framework — plain DOM manipulation (`document.getElementById`, `innerHTML` templating). Ends with the `init()` call.
- **`data/lessons.js`, `data/drills.js`, `data/content.js`**: static content literals (see Data model below). No logic, just `const` declarations — loaded before `app.js` since it references these as globals.

There is no module system — every file is a plain classic script, and each `const`/`function` becomes a global. Keep declarations unique across the `data/*.js` and `app.js` files.

### Data model

- `DEFAULT_LESSONS` (`data/lessons.js`) — array of ~230 lesson objects (category, difficulty, sentences with English/Chinese/phonetics).
- `DEFAULT_DRILLS`, `TOPIC_NAMES` (`data/drills.js`) — object of conversation-practice question sets keyed by topic (`daily`, `restaurant`, `travel`, `work`, `shopping`, `interview`, and the 食衣住行育樂 categories), each a multiple-choice scenario with an explanation, plus the topic label lookup.
- `TIPS`, `SKILLS`, `ACHS` (`data/content.js`) — static reference data for learning-tips content, skill-radar categories, and achievement badges.

### Persistence

All state is client-side only, via `localStorage`:
- `KEY_LESSONS` / `KEY_DRILLS` store a deep copy of the defaults on first load (`getLessons()`/`getDrills()`), allowing local overrides without touching the source data.
- Progress (streaks, completed lessons/phrases, drill scores, recording counts) is tracked in the in-memory `S` state object and persisted similarly — nothing is sent to a server (`connect-src 'none'` in the CSP meta tag enforces this).
- There is no account system and no cross-device sync by design; clearing browser data resets everything.

### Key runtime flows

- **Lesson practice**: `openLesson` → `renderPhrases`/`selectPhrase` → `playNative` (Web Speech API TTS) → `startRecording`/`stopRecording` (MediaRecorder + Web Audio API `AnalyserNode` for the live volume bar) → `analyseRecording`/`showScore` (scoring is currently simulated client-side, not real speech recognition).
- **Conversation drills**: `initDrill`/`renderDrillStep` → `answerDrill` picks from `DEFAULT_DRILLS`, tracks correctness for the "對話正確率" stat.
- **Progress page**: `renderCalendar`, `renderAchievements`, `animateProgress` read from `S` and localStorage to render streaks, the skill radar, and badge unlock state.

### Content Security Policy

The page sets a strict CSP via `<meta>`: `script-src 'self' 'unsafe-inline'` (same-origin script files, plus inline `onclick="..."` attribute handlers used throughout the templated markup), `connect-src 'none'` (no network calls from JS), fonts/styles allowed only from Google Fonts. Keep new code consistent with this — do not introduce third-party/CDN script or style tags, fetch/XHR calls, or remote dependencies without revisiting the CSP.

## Editing conventions in this file

Prefer targeted edits (add a lesson object to `DEFAULT_LESSONS` in `data/lessons.js`, add a drill entry to `DEFAULT_DRILLS` in `data/drills.js`, tweak a CSS variable in `style.css`, add a function to `app.js`) over restructuring further. `DEFAULT_LESSONS`/`DEFAULT_DRILLS` are large literals — when adding entries, match the existing object shape exactly (field names like `id`, `cat`, `dif`, `phrases`, `e`/`c`/`p` for English/Chinese/phonetic) rather than inferring a new shape. Since these are plain classic scripts (no bundler), always load new files via a `<script src>`/`<link>` tag added to `index.html` — nothing is auto-discovered.

## Localization

UI copy and lesson/drill content are in Traditional Chinese (zh-TW) with English target-language phrases. `README.md` is the Traditional Chinese docs; `README_EN.md` is the English translation — update both when user-facing functionality changes.
