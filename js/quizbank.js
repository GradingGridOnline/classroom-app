// ===== Quiz editor + QR answer form for the Test & Quiz Bank =====
// Load AFTER app.js. A quiz is a normal test in the bank (so Sources / Progress Tracker
// pulling keep working) with an extra `quiz` field:
//   quiz: { kind: "standard" | "answers" | "survey",   (survey: same questions, no answer key and no points)
//                     ("answers" = Answer Collection: no question text)
//           settings: { labelStyle, defaultOptions, timeLimit (minutes, 0 = none),
//                       attemptsAllowed (0 = unlimited), attemptRule: "best"|"latest"|"first" },
//           sections: [{ id, title, questions: [{ id, type: "mc"|"blank", text, points,
//                      choices: [..], correct: index, accepted: [..] }] }],
//           token (open QR form or null),
//           submissions: [{ sid, name, attempt, answers (as the student sent them),
//                           overrides ({ questionId: value } edits made by the teacher), at }] }
// The answer key stays in this app; the server only gets questions + who may answer.

(function () {
  const newId = (p) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const MAX_QUESTIONS = 200;
  const MAX_OPTIONS = 20;
  window.isSurveyKind = (k) => k === "survey" || k === "formative";
  /** Scoring modes (per course): how a student's QR form answers become their score. */
  const QUIZ_MODES = ["standard", "manual", "fill", "compare", "average"];
  const QUIZ_MODE_NAMES = { standard: "Standard", manual: "Selective manual", fill: "Fill in the blank", compare: "Comparative", average: "Averaged" };
  /** Multiple-select answers are stored as a string of chosen option numbers, e.g. "0,2" ("" = none chosen). */
  const multiSet = (ans) => {
    const arr = Array.isArray(ans) ? ans : String(ans === undefined || ans === null ? "" : ans).split(",");
    return [...new Set(arr.filter((x) => x !== "" && x !== null && x !== undefined).map(Number).filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b);
  };
  /** A section's questions and instruction notes in reading order: [{ q } | { note }]. Notes sit "start", "end", or "before"/"after" a question (note.q is its id). */
  window.quizSectionFlow = (sec) => QuizRich.flow(sec);
  const isChoiceQ = (q) => q.type === "mc" || q.type === "multi";
  const typeName = (q) => (q.type === "mc" ? "Multiple choice" : q.type === "multi" ? "Multiple select" : q.type === "para" ? "Long answer" : "Fill in the blank"); // Research Survey ("survey") and Formative Survey
  const r2 = (n) => Math.round(n * 100) / 100;
  const editing = new Map(); // toolId -> testId being edited
  /** The answers the quiz currently "shows": all forms combined, or just the chosen form (quiz.view). */
  const viewSubs = (q) => (q.view && q.view !== "all" ? q.submissions.filter((x) => x.form === q.view) : q.submissions);
  window.QuizViewSubs = viewSubs;
  const viewOf = new Map(); // toolId -> "build" | "results" ("review" opens Results in Edit mode)
  const resultMode = new Map(); // testId -> "view" | "edit": the one Results screen has two modes
  window.QuizBankUI = { open(toolId, testId, view) { editing.set(toolId, testId); viewOf.set(toolId, view || "build"); } };
  // The quiz page (Questions · Results, and the QR Form Details screen) can be shown in any container: Class Material → Quizzes mounts it in
  // its own screen (QuizPage.mount). Redraws go back to whoever shows the page: the hosting screen, or Scoring.
  const hosts = new WeakMap(); // container -> { draw(), back() }
  function redraw(tool, container) { const ho = hosts.get(container); if (ho) return ho.draw(); renderScoringToolView(tool, container); }
  const hosted = (container) => hosts.has(container);
  const shownElsewhere = new Map(); // toolId -> the container showing its quiz page outside Scoring
  const statusMsg = new Map(); // toolId|testId -> text

  // ---------- look & feel (injected so no other file needs changing) ----------
  if (!document.getElementById("qz-style")) {
    const st = document.createElement("style");
    st.id = "qz-style";
    st.textContent = `
      .qz-header { background: color-mix(in srgb, var(--green) 12%, var(--card)); border: 2px solid var(--green); border-radius: 10px; padding: 10px 14px; margin-bottom: 22px; }
      .qz-top { margin: 0 0 16px; }
      .qz-top-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 0 0 10px; }
      .qz-title { margin: 0; font-family: var(--font-heading); font-size: 1.35rem; }
      .qz-meta { color: var(--ink-soft); font-size: .9rem; }
      .qz-counts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 0 0 12px; font-size: .92rem; }
      .qz-steps { --level-outline: var(--green); --level-bg: var(--card); margin: 0 0 18px; }
      .qz-screen-title { margin: 8px 0 14px; font-size: 1rem; }
      .qz-mode-row { display: flex; align-items: center; gap: 12px; margin: 6px 0; } .qz-mode-label { min-width: 120px; font-weight: 700; } .qz-mode-row select { max-width: 100%; }
      .qz-mode-warn { color: #d3302f; font-weight: 600; } [data-theme="tron-legacy"] .qz-mode-warn { color: #ff6b6b; } .qz-mode-small { font-size: .8rem; }
      .qz-manual-cell { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .qz-manual-row > td { background: color-mix(in srgb, var(--green) 6%, transparent); }
      .qz-manual-table { border-collapse: collapse; margin: 6px 0; } .qz-manual-table th, .qz-manual-table td { padding: 3px 12px 3px 0; text-align: center; } .qz-manual-table th:first-child, .qz-manual-table td:first-child { text-align: left; }
      .qz-manual-pick { display: inline-flex; gap: 4px; align-items: center; cursor: pointer; font-weight: 800; }
      .qz-m-ok { color: #1e9e4a; } .qz-m-no { color: #d3302f; } .qz-m-part { color: #b8860b; } .qz-m-blank { color: var(--ink-soft); }
      [data-theme="tron-legacy"] .qz-m-ok { color: #3dff8f; } [data-theme="tron-legacy"] .qz-m-no { color: #ff6b6b; } [data-theme="tron-legacy"] .qz-manual-row > td { background: rgba(0,217,255,.05); }
      .qz-bystudent td.qz-change.up { color: #1e9e4a; font-weight: 700; } .qz-bystudent td.qz-change.down { color: #c0392b; font-weight: 700; }
      [data-theme="tron-legacy"] .qz-bystudent td.qz-change.up { color: #3dff8f; } [data-theme="tron-legacy"] .qz-bystudent td.qz-change.down { color: #ff6b6b; }
      [data-theme="tron-legacy"] .qz-screen-title { font-family: var(--font-heading); font-size: .72rem; font-weight: 400; letter-spacing: .24em; text-transform: uppercase; color: #4fe0ff; text-shadow: 0 0 8px rgba(0,217,255,.5); }
      .qz-quiz-table td { vertical-align: top; }
      .qz-quiz-table .qz-counts { margin: 0; font-size: .85rem; }
      .qz-quiz-table td.qz-qr-open { color: var(--green); font-weight: 700; }
      .qz-quiz-table td.qz-actions-cell { white-space: nowrap; }
      .qz-quiz-table td.qz-open-name { cursor: pointer; }
      .qz-counts.qz-counts-small { margin: 4px 0 0; font-size: .8rem; }
      .qz-steps .tab-btn { display: inline-flex; align-items: center; gap: 8px; }
      /* 1 Questions · 2 Results: two coloured tiles */
      .qz-steps2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 4px 0 18px; }
      .qz-step-q, .qz-screen-q { --qs: #c07a1c; } .qz-step-r, .qz-screen-r { --qs: #2f8f6b; }
      .qz-screen-title.qz-screen-q, .qz-screen-title.qz-screen-r { color: var(--qs); font-size: 1.1rem; margin: 2px 0 12px; padding-left: 10px; border-left: 4px solid var(--qs); }
      [data-theme="tron-legacy"] .qz-screen-q { --qs: #ffb347; } [data-theme="tron-legacy"] .qz-screen-r { --qs: #3dffb0; }
      [data-theme="tron-legacy"] .qz-screen-title.qz-screen-q, [data-theme="tron-legacy"] .qz-screen-title.qz-screen-r { font-family: var(--font-heading); font-weight: 400; letter-spacing: .16em; text-transform: uppercase; font-size: .95rem; text-shadow: 0 0 8px var(--qs); }
      [data-theme="tron-legacy"] .qz-step-q { --qs: #ffb347; } [data-theme="tron-legacy"] .qz-step-r { --qs: #3dffb0; }
      button.qz-step2, [data-theme] button.qz-step2 { display: flex; align-items: center; gap: 12px; width: 100%; margin: 0; padding: 10px 16px; text-align: left; cursor: pointer; font: inherit; color: var(--ink);
        border: 1.5px solid color-mix(in srgb, var(--qs) 40%, transparent); border-left: 5px solid color-mix(in srgb, var(--qs) 55%, transparent); border-radius: 10px;
        background: color-mix(in srgb, var(--qs) 6%, var(--card, transparent)); box-shadow: none; text-transform: none; letter-spacing: 0; transition: background .15s, border-color .15s, box-shadow .15s; }
      button.qz-step2:hover, [data-theme] button.qz-step2:hover { background: color-mix(in srgb, var(--qs) 14%, var(--card, transparent)); border-color: color-mix(in srgb, var(--qs) 70%, transparent); }
      button.qz-step2.on, [data-theme] button.qz-step2.on { border-color: var(--qs); border-left-color: var(--qs); background: color-mix(in srgb, var(--qs) 18%, var(--card, transparent)); box-shadow: 0 0 0 1px var(--qs), 0 4px 14px color-mix(in srgb, var(--qs) 25%, transparent); }
      .qz-step2-n { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 2em; height: 2em; border-radius: 50%; font-weight: 800; background: color-mix(in srgb, var(--qs) 25%, transparent); color: var(--qs); }
      .qz-step2.on .qz-step2-n { background: var(--qs); color: #fff; }
      .qz-step2-txt { display: flex; flex-direction: column; min-width: 0; }
      .qz-step2-label { font-weight: 800; font-size: 1.05rem; color: var(--qs); }
      .qz-step2-facts { font-size: .85rem; color: var(--ink-soft); }
      [data-theme="tron-legacy"] button.qz-step2 { border-radius: 0; background: rgba(3, 12, 18, .65); }
      [data-theme="tron-legacy"] button.qz-step2.on { background: linear-gradient(90deg, color-mix(in srgb, var(--qs) 24%, transparent), color-mix(in srgb, var(--qs) 6%, transparent)); box-shadow: 0 0 0 1px var(--qs), 0 0 18px color-mix(in srgb, var(--qs) 40%, transparent); }
      [data-theme="tron-legacy"] .qz-step2-n { border-radius: 0; font-family: "Share Tech Mono", ui-monospace, monospace; }
      [data-theme="tron-legacy"] .qz-step2.on .qz-step2-n { color: #041018; box-shadow: 0 0 10px var(--qs); }
      [data-theme="tron-legacy"] .qz-step2-label { font-family: var(--font-heading); letter-spacing: .14em; text-transform: uppercase; font-size: .9rem; font-weight: 400; }
      [data-theme="tron-legacy"] .qz-step2.on .qz-step2-label { text-shadow: 0 0 8px var(--qs); }
      [data-theme="tron-legacy"] .qz-step2-facts { font-family: "Share Tech Mono", ui-monospace, monospace; color: #9fd8e3; }
      .qz-step-n { display: inline-flex; align-items: center; justify-content: center; width: 1.45em; height: 1.45em; border-radius: 50%; border: 1.5px solid currentColor; font-size: .8em; font-weight: 700; }
      .qz-form-line { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; padding: 8px 10px; margin: 0 0 6px; border: 1px solid var(--line); border-radius: var(--radius-small, 6px); background: color-mix(in srgb, var(--green) 5%, var(--card)); }
      .qz-form-name { min-width: 9rem; }
      .qz-form-counts { display: inline-flex; gap: 4px; align-items: center; font-size: .85rem; }
      .count-badge.qz-open { background: #1e9e4a; color: #fff; border-color: #1e9e4a; }
      .qz-open-name { cursor: pointer; }
      .qz-open-name:hover { text-decoration: underline; }
      .qz-dlg-cat { font-weight: 700; margin: 10px 0 2px; }
      .qz-stu-top { display: flex; align-items: baseline; gap: 6px; }
      .qz-stu-num { flex: none; font-size: .78em; font-weight: 700; padding: 0 5px; border-radius: 4px; background: color-mix(in srgb, var(--ink) 10%, transparent); }
      .qz-stu-name { font-weight: 600; }
      .qz-stu-pron { font-size: .82em; font-style: italic; color: var(--ink-soft); }
      .qz-stu .hint { margin: 0; }
      .qz-stu-sorts { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; margin-top: 4px; }
      .qz-stu-sort { font: inherit; font-size: .68rem; font-weight: 600; text-transform: none; letter-spacing: 0; padding: 1px 6px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: inherit; cursor: pointer; opacity: .75; }
      .qz-stu-sort:hover { opacity: 1; }
      .qz-stu-sort.on { opacity: 1; background: var(--ink); color: var(--card); border-color: var(--ink); }
      [data-theme="tron-legacy"] .qz-stu-sort { border-radius: 0; border-color: rgba(0,217,255,.5); }
      [data-theme="tron-legacy"] .qz-stu-sort.on { background: rgba(0,217,255,.3); color: #fff; border-color: #00d9ff; }
      [data-theme="tron-legacy"] .qz-stu-num { border-radius: 0; font-family: "Share Tech Mono", ui-monospace, monospace; color: #4fe0ff; background: rgba(0,217,255,.1); }
      .qz-counts .hint, .qz-form-line .hint { margin: 0; }
      [data-theme="tron-legacy"] .qz-title { text-transform: uppercase; letter-spacing: .1em; font-size: 1.05rem; color: #e8fdff; text-shadow: 0 0 8px rgba(0,217,255,.6); }
      [data-theme="tron-legacy"] .qz-meta { font-family: "Share Tech Mono", ui-monospace, monospace; color: #9fd8e3; }
      [data-theme="tron-legacy"] .qz-counts strong { font-family: var(--font-heading); font-size: .7rem; letter-spacing: .2em; text-transform: uppercase; color: rgba(0,217,255,.8); font-weight: 400; }
      [data-theme="tron-legacy"] .qz-steps .tab-btn { font-family: var(--font-heading); font-size: .74rem; letter-spacing: .12em; text-transform: uppercase; }
      [data-theme="tron-legacy"] .qz-step-n { border-radius: 0; font-family: "Share Tech Mono", ui-monospace, monospace; }
      [data-theme="tron-legacy"] .qz-form-line { border-radius: 0; border-color: rgba(0,217,255,.3); background: rgba(3,10,14,.6); }
      [data-theme="tron-legacy"] .count-badge.qz-open { background: rgba(30,158,74,.25); color: #7dffa8; border-color: #3ddc78; box-shadow: 0 0 8px rgba(61,220,120,.5); }
      .qz-tab { font-weight: 700; padding: 8px 18px !important; border-width: 2px !important; }
      .pres-section.qz-sec-settings { border-color: #6a4fb3; }
      .pres-section.qz-sec-settings > .pres-section-head { background: #6a4fb3; color: #fff; }
      .pres-section.qz-sec-q0 { border-color: #1f6fb5; } .pres-section.qz-sec-q0 > .pres-section-head { background: #1f6fb5; color: #fff; }
      .pres-section.qz-sec-q1 { border-color: #2e8b57; } .pres-section.qz-sec-q1 > .pres-section-head { background: #2e8b57; color: #fff; }
      .pres-section.qz-sec-q2 { border-color: #b8860b; } .pres-section.qz-sec-q2 > .pres-section-head { background: #b8860b; color: #fff; }
      .pres-section.qz-sec-q3 { border-color: #a23b72; } .pres-section.qz-sec-q3 > .pres-section-head { background: #a23b72; color: #fff; }
      .pres-section.qz-sec-qr { border-color: #c2571a; } .pres-section.qz-sec-qr > .pres-section-head { background: #c2571a; color: #fff; }
      .pres-section.qz-sec-review { border-color: #0f7d73; } .pres-section.qz-sec-review > .pres-section-head { background: #0f7d73; color: #fff; }
      .pres-section.qz-sec-list { border-color: #4a5568; } .pres-section.qz-sec-list > .pres-section-head { background: #4a5568; color: #fff; }
      .category-manage-item.qz-q { border: 1px solid var(--line); border-left: 8px solid var(--qz-c); border-radius: 8px; padding: 12px 14px; background: var(--card); }
      .qz-q-mc { --qz-c: #2a7de1; } .qz-q-blank { --qz-c: #e08a1e; }
      .qz-qnum { background: var(--qz-c); color: #fff; border-radius: 999px; min-width: 2.6em; padding: 3px 12px; text-align: center; font-weight: 800; font-size: 1.05rem; }
      .qz-pill { border: 1.5px solid var(--qz-c); color: var(--qz-c); border-radius: 999px; padding: 1px 12px; font-size: .8rem; font-weight: 700; white-space: nowrap; }
      .qz-opt-row { margin-left: 26px; border-left: 3px solid var(--line); padding-left: 12px; }
      .qz-keyrow { background: color-mix(in srgb, #2e9e4f 16%, transparent); border-radius: 6px; padding: 6px 10px; }
      .pres-section.qz-sec-settings { border-style: dashed; background: color-mix(in srgb, #6a4fb3 14%, var(--card)); }
      .pres-section.qz-sec-settings > .pres-section-head { background: color-mix(in srgb, #6a4fb3 32%, transparent); color: inherit; font-style: italic; font-size: 1.05rem; border-bottom: 2px dashed #6a4fb3; }
      .pres-section.qz-sec-q0 { background: color-mix(in srgb, #1f6fb5 13%, var(--card)); }
      .pres-section.qz-sec-q1 { background: color-mix(in srgb, #2e8b57 13%, var(--card)); }
      .pres-section.qz-sec-q2 { background: color-mix(in srgb, #b8860b 14%, var(--card)); }
      .pres-section.qz-sec-q3 { background: color-mix(in srgb, #a23b72 13%, var(--card)); }
      .pres-section.qz-sec-review { background: color-mix(in srgb, #0f7d73 13%, var(--card)); }
      .pres-section.qz-sec-list { background: color-mix(in srgb, #4a5568 16%, var(--card)); }
      .pres-section.qz-sec-shared { border-color: #c2571a; background: color-mix(in srgb, #c2571a 12%, var(--card)); }
      .pres-section.qz-sec-shared > .pres-section-head { background: #c2571a; color: #fff; }
      .qz-act-share { border-color: #c2571a !important; border-width: 2px !important; font-weight: 600; }
      .qz-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
      .qz-menu-btn { border-color: var(--qz-menu-c) !important; border-width: 2px !important; font-weight: 600; }
      .qz-menu-list { position: fixed; z-index: 10000; min-width: 190px; display: flex; flex-direction: column; gap: 2px; padding: 6px; background: var(--card); border: 2px solid var(--qz-menu-c); border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, .45); }
      .qz-menu-item { width: 100%; text-align: left; border-color: transparent !important; }
      .qz-menu-item:hover { background: color-mix(in srgb, var(--qz-menu-c) 25%, transparent) !important; }
      .qz-review thead th { background: #0f7d73 !important; color: #fff !important; }
      .qz-review td.qz-ok { background: rgba(46, 158, 79, .22) !important; }
      .qz-review td.qz-bad { background: rgba(211, 48, 47, .17) !important; }
      .qz-review tr.qz-key td { background: rgba(224, 168, 0, .28) !important; font-weight: 700; border-bottom: 3px solid #b8860b; }
      .qz-review tr.qz-newstudent td { border-top: 3px solid var(--ink-soft); }
      .qz-review tfoot td { background: #0f7d73 !important; color: #fff !important; font-weight: 700; }
    `;
    document.head.appendChild(st);
  }

  // ---------- option labels ----------
  const HIRA = "あいうえおかきくけこさしすせそたちつてと";
  const KATA = "アイウエオカキクケコサシスセソタチツテト";
  const LABEL_STYLES = [
    ["upper", "A, B, C"],
    ["lower", "a, b, c"],
    ["numbers", "1, 2, 3"],
    ["roman-upper", "I, II, III"],
    ["roman-lower", "i, ii, iii"],
    ["hiragana", "あ, い, う"],
    ["katakana", "ア, イ, ウ"],
  ];
  function roman(n) {
    let s = "";
    [[10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].forEach(([v, r]) => { while (n >= v) { s += r; n -= v; } });
    return s;
  }
  function optionLabel(style, i) {
    switch (style) {
      case "lower": return String.fromCharCode(97 + i);
      case "numbers": return String(i + 1);
      case "roman-upper": return roman(i + 1).toUpperCase();
      case "roman-lower": return roman(i + 1);
      case "hiragana": return HIRA[i] || String(i + 1);
      case "katakana": return KATA[i] || String(i + 1);
      default: return String.fromCharCode(65 + i);
    }
  }
  window.quizOptionLabel = optionLabel;

  // ---------- data + grading ----------
  Object.assign(ScoringModule, {
    normalizeQuiz(test) {
      const q = test && test.quiz;
      if (!q) return null;
      if (q.kind !== "answers" && !isSurveyKind(q.kind) && q.kind !== "formative" && q.kind !== "game") q.kind = "standard"; // "game": a Quiz Game (played live, not graded in a course)
      if (!q.settings || typeof q.settings !== "object") q.settings = {};
      const st = q.settings;
      if (!LABEL_STYLES.some(([id]) => id === st.labelStyle)) st.labelStyle = "upper";
      st.defaultOptions = Math.max(2, Math.min(MAX_OPTIONS, Math.round(Number(st.defaultOptions) || 4)));
      st.timeLimit = Math.max(0, Math.min(600, Math.round(Number(st.timeLimit) || 0)));
      const att = Number(st.attemptsAllowed);
      st.attemptsAllowed = Number.isFinite(att) && att >= 0 ? Math.min(99, Math.round(att)) : 1;
      if (!["best", "latest", "first", "combined"].includes(st.attemptRule)) st.attemptRule = "best";
      st.showAttempts = st.showAttempts === true;
      if (!Array.isArray(q.sections)) q.sections = [];
      if (!Array.isArray(q.submissions)) q.submissions = [];
      if (!q.picks || typeof q.picks !== "object" || Array.isArray(q.picks)) q.picks = {}; // earlier rule only: per student "combined" or an attempt key
      // The course's scoring mode (this course only, not shared): { type, form, compare: "gain"|"shift", average: "zeros"|"skip" }
      if (q.mode && (typeof q.mode !== "object" || !QUIZ_MODES.includes(q.mode.type))) delete q.mode;
      if (q.mode) { if (q.mode.compare !== "shift") q.mode.compare = "gain"; if (q.mode.average !== "zeros") q.mode.average = "skip"; }
      if (!q.manual || typeof q.manual !== "object" || Array.isArray(q.manual)) q.manual = {}; // Selective manual: { sid: { form, q: { questionId: formId } } }
      if (!Array.isArray(q.removed)) q.removed = []; // attempts the teacher deleted ("sid|attempt|time"): Get Responses won't bring them back
      if (typeof q.token !== "string") q.token = null;
      // Forms: each QR code is one form with its own token and its own answers (submission.form).
      if (!Array.isArray(q.forms)) q.forms = [];
      q.forms = q.forms.filter((f) => f && typeof f === "object" && f.id); // (objects are tidied in place so references held by the UI stay valid)
      q.forms.forEach((f) => { f.name = String(f.name || "Form"); f.token = typeof f.token === "string" && f.token ? f.token : null; f.open = f.open === true && !!f.token; f.counts = f.counts !== false; f.createdAt = f.createdAt || ""; });
      if (!q.forms.length && (q.token || q.submissions.length)) q.forms.push({ id: "f1", name: "Form 1", token: q.token || null, open: !!q.token, counts: true, createdAt: "" }); // older quizzes: everything so far is "Form 1"
      q.submissions.forEach((s) => { if (!s.form || !q.forms.some((f) => f.id === s.form)) s.form = q.forms.length ? q.forms[0].id : ""; });
      { const openF = q.forms.filter((f) => f.open); q.token = openF.length ? openF[openF.length - 1].token : null; }
      if (q.view !== "all" && !q.forms.some((f) => f.id === q.view)) q.view = "all";
      q.sections.forEach((s) => {
        if (!Array.isArray(s.questions)) s.questions = [];
        if (!Array.isArray(s.notes)) s.notes = [];
        s.notes = s.notes.filter((x) => x && typeof x === "object").map((x) => ({ id: x.id || newId("n"), text: String(x.text || ""), rich: window.QuizRich && x.rich ? QuizRich.clean(x.rich) : "", kind: ["text", "passage", "picture"].includes(x.kind) ? x.kind : "instructions", at: ["start", "end", "before", "after"].includes(x.at) ? x.at : "end", q: x.q || "", ...(x.hide ? { hide: true } : {}), ...(x.border ? { border: true } : {}),
          ...(x.kind === "picture" ? { pic: x.pic && x.pic.fileId ? { fileId: String(x.pic.fileId), name: String(x.pic.name || ""), w: Number(x.pic.w) || 0, h: Number(x.pic.h) || 0 } : null, size: ["s", "m", "l"].includes(x.size) ? x.size : "m" } : {}) }));
        s.questions.forEach((x) => {
          if (x.group && !s.notes.some((nn) => nn.id === x.group && nn.kind === "passage")) delete x.group; // its Paragraph box was removed
          x.rich = window.QuizRich && x.rich ? QuizRich.clean(x.rich) : "";
          if (!Array.isArray(x.choices)) x.choices = [];
          if (!Array.isArray(x.accepted)) x.accepted = [];
          x.points = isSurveyKind(q.kind) ? 0 : Number(x.points) || 0;
          if (typeof x.correct !== "number") x.correct = 0;
          if (x.type === "multi") {
            x.correctSet = multiSet(x.correctSet).filter((i) => i < x.choices.length);
            if (!x.correctSet.length) x.correctSet = [0];
            x.partial = x.partial === true;
          }
        });
        if (window.QuizRich) QuizRich.regroup(s);
      });
      q.submissions.forEach((s) => {
        if (!s.answers || typeof s.answers !== "object") s.answers = {};
        if (!s.overrides || typeof s.overrides !== "object") s.overrides = {};
        if (!s.marks || typeof s.marks !== "object") s.marks = {}; // points the teacher gave to paragraph answers: { questionId: n }
        s.attempt = Number(s.attempt) || 1;
      });
      test.maxPoints = this.quizTotal(q); // a quiz's max score is always the sum of its question points
      return q;
    },
    /** Switches an item between Quiz, Answer Collection, Research Survey and Formative Survey. Points are set aside while it is a survey and come back when it is not. */
    setQuizKind(toolId, testId, kind) {
      const test = this.findTest(toolId, testId);
      const quiz = this.normalizeQuiz(test);
      if (!quiz || !["standard", "answers", "survey", "formative", "game"].includes(kind) || quiz.kind === kind) return;
      const wasSurvey = isSurveyKind(quiz.kind), willSurvey = isSurveyKind(kind);
      quiz.sections.forEach((sec) => sec.questions.forEach((x) => {
        if (!wasSurvey && willSurvey) x.keptPoints = x.points;
        if (wasSurvey && !willSurvey) x.points = Number.isFinite(Number(x.keptPoints)) ? Number(x.keptPoints) : 1;
      }));
      quiz.kind = kind;
      if (kind === "formative" && !Array.isArray(quiz.runs)) quiz.runs = [];
      this.normalizeQuiz(test);
      this.regradeQuiz(toolId, testId);
    },
    /** Quizzes ignore manual max-score edits: their max is the sum of the question points. */
    setTestMaxPoints(toolId, testId, value) {
      const test = this.findTest(toolId, testId);
      if (!test) return;
      if (test.quiz) { this.normalizeQuiz(test); return; }
      test.maxPoints = Math.max(0, Number(value) || 0);
    },
    quizOf(toolId, testId) {
      return this.normalizeQuiz(this.findTest(toolId, testId));
    },
    quizTotal(quiz) {
      return r2(quiz.sections.reduce((a, s) => a + s.questions.reduce((b, x) => b + x.points, 0), 0));
    },
    quizQuestionCount(quiz) {
      return quiz.sections.reduce((a, s) => a + s.questions.length, 0);
    },
    /** kind: "standard" (questions with text) or "answers" (Answer Collection: numbers and options only). */
    addQuizTest(toolId, name, kind) {
      const cfg = this.getTestBankConfig(toolId);
      if (!cfg) throw new Error("That quizzes store no longer exists.");
      if (cfg.tests.length >= MAX_TESTS_PER_BANK) throw new Error(`This bank is at its limit of ${MAX_TESTS_PER_BANK} tests/quizzes.`);
      const test = {
        id: newId("test"), name: (name || "").trim() || "Untitled quiz", maxPoints: 0, sourceFile: "Quiz editor",
        rows: [], scores: {}, unmatched: [],
        quiz: {
          kind: kind === "answers" ? "answers" : kind === "survey" ? "survey" : kind === "formative" ? "formative" : kind === "game" ? "game" : "standard",
          settings: { labelStyle: "upper", defaultOptions: 4, timeLimit: 0, attemptsAllowed: 1, attemptRule: "best" },
          sections: [{ id: newId("sec"), title: "Section 1", questions: [] }],
          token: null, submissions: [],
        },
      };
      cfg.tests.push(test);
      return test;
    },
    addQuizSection(quiz) {
      quiz.sections.push({ id: newId("sec"), title: `Section ${quiz.sections.length + 1}`, questions: [] });
    },
    addQuizQuestion(quiz, section, type) {
      if (this.quizQuestionCount(quiz) >= MAX_QUESTIONS) throw new Error(`Limit of ${MAX_QUESTIONS} questions.`);
      section.questions.push({
        id: newId("q"), type, text: "", points: 1,
        choices: type === "mc" || type === "multi" ? Array(quiz.settings.defaultOptions).fill("") : [], correct: 0, accepted: type === "blank" ? [""] : [],
        ...(type === "para" ? { lines: 6 } : {}),
        ...(type === "multi" ? { correctSet: [0], partial: false } : {}),
      });
    },
    duplicateQuizQuestion(quiz, section, index) {
      if (this.quizQuestionCount(quiz) >= MAX_QUESTIONS) throw new Error(`Limit of ${MAX_QUESTIONS} questions.`);
      const copy = JSON.parse(JSON.stringify(section.questions[index]));
      copy.id = newId("q");
      section.questions.splice(index + 1, 0, copy);
    },
    /** Sets how many options a multiple-choice question has (2-20), keeping the existing option texts. */
    setQuizChoiceCount(q, count) {
      count = Math.max(2, Math.min(MAX_OPTIONS, Math.round(Number(count) || 0)));
      while (q.choices.length < count) q.choices.push("");
      q.choices.length = count;
      if (q.correct >= count) q.correct = 0;
      if (Array.isArray(q.correctSet)) { q.correctSet = q.correctSet.filter((i) => i < count); if (!q.correctSet.length) q.correctSet = [0]; }
    },
    /** Changes a question's type (multiple choice, multiple select, fill in the blank), keeping what can be kept: option texts, the correct option(s) and accepted answers. */
    setQuizQuestionType(q, type) {
      if (!["mc", "multi", "blank", "para"].includes(type) || q.type === type) return;
      const from = q.type;
      if ((from === "blank" || from === "para") && !q.choices.length) q.choices = Array(4).fill("");
      if (type === "para") {
        if (!(q.lines >= 1)) q.lines = 6;
      } else if (type !== "blank") {
        while (q.choices.length < 2) q.choices.push("");
        if (type === "multi") {
          const key = from === "mc" ? [q.correct] : multiSet(q.correctSet);
          q.correctSet = key.filter((i) => i < q.choices.length);
          if (!q.correctSet.length) q.correctSet = [0];
          q.partial = q.partial === true;
        } else {
          q.correct = from === "multi" ? multiSet(q.correctSet)[0] || 0 : q.correct || 0;
          if (q.correct >= q.choices.length) q.correct = 0;
        }
      } else if (!q.accepted.some(Boolean)) {
        const keys = from === "para" ? [] : from === "multi" ? multiSet(q.correctSet) : [q.correct];
        const texts = keys.map((i) => (q.choices[i] || "").trim()).filter(Boolean);
        q.accepted = texts.length ? [texts[0]] : [""];
      }
      q.type = type;
    },
    /** A student's answers after the teacher's edits. */
    quizEffectiveAnswers(s) {
      const eff = { ...(s.answers || {}), ...(s.overrides || {}) };
      Object.entries(s.marks || {}).forEach(([id, n]) => { eff["#" + id] = n; }); // paragraph marks travel as "#<questionId>"
      return eff;
    },
    /** Is this answer correct? MC: chosen index equals the key. Blank: matches any accepted answer (spacing/case/full-width ignored; numbers compare as numbers). */
    quizAnswerCorrect(q, ans) {
      if (ans === undefined || ans === null || ans === "") return false;
      if (q.type === "para") return false; // marked by hand (see quizAnswerFraction)
      if (q.type === "mc") return Number(ans) === q.correct;
      if (q.type === "multi") return this.quizAnswerFraction(q, ans) === 1;
      const a = this._matchKey(ans);
      return q.accepted.some((acc) => {
        const k = this._matchKey(acc);
        if (!k || !a) return false;
        if (k === a) return true;
        return !Number.isNaN(Number(k)) && !Number.isNaN(Number(a)) && Number(k) === Number(a);
      });
    },
    /** 0..1 share of the question earned. Multiple select: all-or-nothing, or (with partial credit on) right picks minus wrong picks over the number of right answers. */
    quizAnswerFraction(q, ans, mark) {
      if (q.type === "para") return q.points > 0 ? Math.min(1, Math.max(0, Number(mark) || 0) / q.points) : 0;
      if (q.type !== "multi") return this.quizAnswerCorrect(q, ans) ? 1 : 0;
      const picked = multiSet(ans), key = multiSet(q.correctSet);
      if (!picked.length) return 0;
      const hits = picked.filter((i) => key.includes(i)).length, wrong = picked.length - hits;
      if (hits === key.length && wrong === 0) return 1;
      return q.partial ? Math.max(0, (hits - wrong) / key.length) : 0;
    },
    gradeQuizQuestion(q, ans, mark) {
      if (q.type === "para") return r2(q.points * this.quizAnswerFraction(q, ans, mark));
      if (q.type === "multi") return r2(q.points * this.quizAnswerFraction(q, ans));
      return this.quizAnswerCorrect(q, ans) ? q.points : 0;
    },
    gradeQuizSubmission(quiz, answers) {
      let sum = 0;
      quiz.sections.forEach((s) => s.questions.forEach((x) => (sum += this.gradeQuizQuestion(x, (answers || {})[x.id], (answers || {})["#" + x.id]))));
      return r2(sum);
    },
    /** Identifies one attempt: its form and attempt number. */
    quizAttemptKey(s) { return `${s.form || ""}|${s.attempt}`; },
    /** Attempts in the order they were made (time, then attempt number). */
    quizByTime(a, b) { return String(a.at || "").localeCompare(String(b.at || "")) || ((a.attempt || 0) - (b.attempt || 0)); },
    /**
     * One entry made of a student's FIRST answer to each question across their attempts: an answer, once given, is
     * locked; later attempts only fill questions left blank (ran out of time, a device failed, a quiz split over
     * several forms). Re-trying can't change an answer, so guessing across attempts gains nothing.
     */
    quizCombine(quiz, list) {
      const answers = {};
      const sorted = list.slice().sort((a, b) => this.quizByTime(a, b));
      const blank = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
      (quiz.sections || []).forEach((sec) => (sec.questions || []).forEach((q) => {
        const from = sorted.map((s) => this.quizEffectiveAnswers(s)).find((e) => !blank(e[q.id]));
        if (from) { answers[q.id] = from[q.id]; if (from["#" + q.id] !== undefined) answers["#" + q.id] = from["#" + q.id]; }
      }));
      const last = sorted[sorted.length - 1] || {};
      return { sid: last.sid, name: (sorted.find((x) => x.name) || {}).name || "", attempt: "combined", form: null, combined: true, parts: sorted.length, answers, overrides: {}, at: last.at };
    },
    /**
     * The attempt that counts for one student (list = their attempts): the teacher's pick for that student
     * (quiz.picks[sid]: "combined" or an attempt key), else the quiz's rule (best / latest / first / combined).
     * Returns { entry, score, how } — entry may be a combined one (see quizCombine).
     */
    QUIZ_MODES, QUIZ_MODE_NAMES,
    /** The course's scoring mode, or null when none is chosen yet (then the earlier attempt rule applies). */
    quizMode(quiz) { return quiz && quiz.mode && QUIZ_MODES.includes(quiz.mode.type) ? quiz.mode : null; },
    quizModeLabel(quiz) {
      const m = this.quizMode(quiz);
      if (!m) return `Earlier rule: ${({ best: "best", latest: "latest", first: "first", combined: "combined" })[quiz.settings.attemptRule] || "best"} attempt`;
      const f = (id) => (quiz.forms.find((x) => x.id === id) || {}).name;
      if (m.type === "standard") return `Standard · ${f(m.form) || (quiz.forms[0] || {}).name || "no form yet"}`;
      if (m.type === "compare") return `Comparative · ${m.compare === "shift" ? "shifted scale" : "learning gain"}`;
      if (m.type === "average") return `Averaged · ${m.average === "zeros" ? "missed forms count 0" : "missed forms skipped"}`;
      return QUIZ_MODE_NAMES[m.type];
    },
    /** The form Standard (and Selective manual by default) uses: the chosen one, else the first form made. */
    quizModeForm(quiz) { const m = this.quizMode(quiz) || {}; return m.form && quiz.forms.some((f) => f.id === m.form) ? m.form : (quiz.forms[0] || {}).id || null; },
    /** A student's answers on one form: all their attempts on it, first answer to each question (a second attempt fills what the first left blank). null if they didn't use it. */
    quizFormAnswers(quiz, sid, formId) {
      const list = quiz.submissions.filter((x) => x.sid === sid && x.form === formId);
      if (!list.length) return null;
      return list.length > 1 ? { ...this.quizCombine(quiz, list), form: formId } : list[0];
    },
    /**
     * What counts for one student, by the course's scoring mode: { entry, score, how } or null (no score).
     * - standard: the chosen form (several attempts on it fill each other's blanks)
     * - manual: per student a form, and per question a form if chosen (quiz.manual)
     * - fill: every ticked form; each question's first answer, later forms only filling blanks
     * - compare: earliest vs latest ticked form → learning gain (post−pre)/(1−pre), drops = 0; or shifted scale 50% + change/2
     * - average: the ticked forms' scores averaged; a missed form counts 0 or is skipped
     * With no mode chosen yet, the earlier rule (best / latest / first / combined, and per-student picks) applies to `list`.
     */
    quizCounted(quiz, sid, list) {
      const mode = this.quizMode(quiz);
      if (!mode) return this._legacyCounted(quiz, sid, list);
      const grade = (e) => this.gradeQuizSubmission(quiz, this.quizEffectiveAnswers(e));
      const total = this.quizTotal(quiz), r2 = (x) => Math.round(x * 100) / 100;
      const ticked = quiz.forms.filter((f) => f.counts !== false);
      const mine = quiz.submissions.filter((x) => x.sid === sid);
      if (!mine.length) return null;
      const named = (mine.find((x) => x.name) || {}).name || "";
      const lastAt = mine.map((x) => String(x.at || "")).sort().pop();
      if (mode.type === "standard") {
        const e = this.quizFormAnswers(quiz, sid, this.quizModeForm(quiz));
        return e ? { entry: e, score: grade(e), how: "standard" } : null;
      }
      if (mode.type === "manual") {
        const pick = (quiz.manual || {})[sid] || {}, def = pick.form || this.quizModeForm(quiz);
        const cache = new Map(), fa = (fid) => { if (!cache.has(fid)) cache.set(fid, this.quizFormAnswers(quiz, sid, fid)); return cache.get(fid); };
        const answers = {}; let any = false;
        (quiz.sections || []).forEach((sec) => (sec.questions || []).forEach((q) => {
          const e = fa((pick.q && pick.q[q.id]) || def); if (!e) return;
          any = true; const eff = this.quizEffectiveAnswers(e);
          if (eff[q.id] !== undefined) answers[q.id] = eff[q.id]; if (eff["#" + q.id] !== undefined) answers["#" + q.id] = eff["#" + q.id];
        }));
        if (!any) return null;
        const entry = { sid, name: named, attempt: "manual", form: def, manual: true, answers, overrides: {}, at: lastAt };
        return { entry, score: grade(entry), how: "manual" };
      }
      if (mode.type === "fill") {
        const pool = mine.filter((x) => ticked.some((f) => f.id === x.form));
        if (!pool.length) return null;
        const e = pool.length > 1 ? this.quizCombine(quiz, pool) : pool[0];
        return { entry: e, score: grade(e), how: "fill" };
      }
      if (mode.type === "compare") {
        if (ticked.length < 2 || !total) return null;
        const a = this.quizFormAnswers(quiz, sid, ticked[0].id), z = this.quizFormAnswers(quiz, sid, ticked[ticked.length - 1].id);
        if (!a || !z) return null;
        const pre = grade(a) / total, post = grade(z) / total;
        const pct = mode.compare === "shift" ? 0.5 + (post - pre) / 2 : pre >= 1 ? (post >= 1 ? 1 : 0) : Math.max(0, (post - pre) / (1 - pre));
        return { entry: { ...z, compare: { pre, post, pct, from: ticked[0].name, to: ticked[ticked.length - 1].name } }, score: r2(pct * total), how: "compare" };
      }
      if (mode.type === "average") {
        if (!ticked.length) return null;
        const per = ticked.map((f) => { const e = this.quizFormAnswers(quiz, sid, f.id); return e ? { e, sc: grade(e) } : null; });
        const taken = per.filter(Boolean);
        if (!taken.length) return null;
        const vals = mode.average === "zeros" ? per.map((x) => (x ? x.sc : 0)) : taken.map((x) => x.sc);
        const avg = vals.reduce((t, x) => t + x, 0) / vals.length;
        return { entry: { ...taken[taken.length - 1].e, average: { n: vals.length, taken: taken.length } }, score: r2(avg), how: "average" };
      }
      return null;
    },
    /** The earlier rule (before scoring modes): a per-student pick, else best / latest / first / combined over `list`. */
    _legacyCounted(quiz, sid, list) {
      list = list.slice().sort((a, b) => this.quizByTime(a, b));
      if (!list.length) return null;
      const scoreOf = (x) => this.gradeQuizSubmission(quiz, this.quizEffectiveAnswers(x));
      const pick = quiz.picks && quiz.picks[sid];
      if (pick && pick !== "combined") { const x = list.find((y) => this.quizAttemptKey(y) === pick); if (x) return { entry: x, score: scoreOf(x), how: "picked" }; }
      const rule = pick === "combined" ? "combined" : quiz.settings.attemptRule;
      if (rule === "combined") { const e = list.length > 1 ? this.quizCombine(quiz, list) : list[0]; return { entry: e, score: scoreOf(e), how: list.length > 1 ? "combined" : "only" }; }
      if (rule === "latest") return { entry: list[list.length - 1], score: scoreOf(list[list.length - 1]), how: "latest" };
      if (rule === "first") return { entry: list[0], score: scoreOf(list[0]), how: "first" };
      let best = list[0], bestScore = -Infinity;
      list.forEach((x) => { const sc = scoreOf(x); if (sc > bestScore) { best = x; bestScore = sc; } });
      return { entry: best, score: bestScore, how: "best" };
    },
    /** Rebuilds the test's scores from the stored attempts: one score per student — the teacher's pick, or the quiz's attempt rule (best / latest / first / combined). */
    regradeQuiz(toolId, testId) {
      const test = this.findTest(toolId, testId);
      const quiz = this.normalizeQuiz(test);
      if (!quiz) return;
      test.maxPoints = this.quizTotal(quiz);
      if (isSurveyKind(quiz.kind)) { test.rows = []; test.maxPoints = 0; this._matchTestRows(test); return; } // surveys are not scored
      const bySid = new Map(), moded = !!this.quizMode(quiz);
      // a scoring mode picks its own forms; the earlier rule only reads forms marked "counts toward scores"
      quiz.submissions.filter((x) => { if (moded) return true; const f = quiz.forms.find((y) => y.id === x.form); return !f || f.counts !== false; }).forEach((s) => {
        if (!bySid.has(s.sid)) bySid.set(s.sid, []);
        bySid.get(s.sid).push(s);
      });
      test.rows = [];
      bySid.forEach((list, sid) => {
        const r = this.quizCounted(quiz, sid, list);
        if (!r) return; // no score in this mode (for example: didn't use the Standard form)
        const score = r.score;
        const named = list.find((s) => s.name);
        test.rows.push({ name: named ? named.name : "", schoolId: sid, score: String(score) });
      });
      this._matchTestRows(test);
    },
  });

  // ---------- QR form (Supabase) ----------
  const QuizForms = {
    client() {
      if (typeof storage === "undefined" || !storage || !storage.client) throw new Error("Not signed in.");
      return storage.client;
    },
    explain(error) {
      const t = `${(error && error.code) || ""} ${(error && error.message) || ""}`;
      if (/PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find|column/i.test(t)) {
        return new Error("Supabase needs the quiz update. Run sql/quiz-setup.sql and then sql/quiz-update.sql in Supabase (SQL Editor), then try again.");
      }
      return new Error((error && error.message) || "Something went wrong.");
    },
    /** A short code (8 characters, no look-alike letters) so the link and QR code stay small. */
    token(long) {
      if (long) { const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }
      const A = "abcdefghjkmnpqrstuvwxyz23456789", b = new Uint8Array(8);
      crypto.getRandomValues(b);
      return Array.from(b, (x) => A[x % A.length]).join("");
    },
    urlFor(token) {
      return new URL(`quizform.html?c=${encodeURIComponent(token)}`, location.href).href;
    },
    /** Questions WITHOUT answers, plus who may answer (roster students with a School ID). */
    build(toolId, testId) {
      const test = ScoringModule.findTest(toolId, testId);
      const quiz = ScoringModule.quizOf(toolId, testId);
      if (ScoringModule.quizQuestionCount(quiz) === 0) throw new Error("Add at least one question first.");
      const people = RosterModule.students
        .filter((s) => String(s.schoolId || "").trim())
        .map((s) => ({ sid: String(s.schoolId).trim(), name: s.name || "" }));
      if (people.length === 0) throw new Error("No students on the roster have a School ID yet.");
      const answersOnly = quiz.kind === "answers";
      const config = {
        kind: quiz.kind === "formative" ? "survey" : quiz.kind, // the student form treats both survey types alike
        labelStyle: quiz.settings.labelStyle,
        timeLimit: quiz.settings.timeLimit,
        maxAttempts: quiz.settings.attemptsAllowed,
        showAttempts: quiz.settings.showAttempts && quiz.settings.attemptsAllowed !== 1,
        sections: quiz.sections.map((s) => ({
          title: s.title,
          notes: (s.notes || []).filter((x) => (x.text.trim() || (x.kind === "picture" && x.pic)) && !x.hide).map((x) => ({ id: x.id, text: x.text, rich: x.rich || undefined, kind: x.kind, at: x.at, q: x.q, border: x.border ? true : undefined, pic: x.kind === "picture" ? x.pic || undefined : undefined, size: x.kind === "picture" ? x.size : undefined })),
          questions: s.questions.map((x) => ({
            id: x.id, type: x.type, text: answersOnly ? "" : x.text, rich: answersOnly ? undefined : x.rich || undefined, points: isSurveyKind(quiz.kind) ? 0 : x.points,
            choices: isChoiceQ(x) ? (answersOnly ? x.choices.map(() => "") : x.choices) : undefined,
            divider: QuizRich.dividers(s).has(x.id) ? true : undefined,
            group: x.group || undefined,
          })),
        })),
      };
      return { title: test.name, config, people };
    },
    /** Opens a new form (a new QR code) on a quiz. Returns { url, form }. */
    async create(toolId, testId, name) {
      const quiz = ScoringModule.quizOf(toolId, testId);
      const { title, config, people } = this.build(toolId, testId);
      if (quiz.kind === "formative" && !quiz.forms.some((f) => f.open)) archiveRun(quiz); // a new QR code starts a new run; the earlier answers are kept as a saved run
      let token = this.token(), error = null;
      for (let i = 0; i < 4; i++) {
        ({ error } = await this.client().from("quiz_forms").insert({ token, title, config, people }));
        if (!error) break;
        if (/23505|duplicate/i.test(`${error.code} ${error.message}`)) { token = this.token(); continue; } // code already taken: try another
        if (/23514|check constraint|too short|length|violates/i.test(`${error.code} ${error.message}`)) { token = this.token(true); continue; } // an older table that only accepts long codes
        break;
      }
      if (error) throw this.explain(error);
      const form = { id: newId("form"), name: (name || "").trim() || `Form ${quiz.forms.length + 1}`, token, open: true, counts: true, createdAt: new Date().toISOString() };
      quiz.forms.push(form);
      ScoringModule.normalizeQuiz(ScoringModule.findTest(toolId, testId));
      return { url: this.urlFor(token), form };
    },
    /** Re-publishes the questions/settings/roster to every open form (or one), copies answers (keeping the teacher's edits), grades. Returns { responses, students, expected, missing }. */
    async sync(toolId, testId, onlyFormId) {
      const quiz = ScoringModule.quizOf(toolId, testId);
      const forms = quiz.forms.filter((f) => f.open && f.token && (!onlyFormId || f.id === onlyFormId));
      if (!forms.length) throw new Error("This quiz has no open QR code.");
      const { title, config, people } = this.build(toolId, testId);
      const c = this.client();
      const nameOf = new Map(people.map((p) => [p.sid, p.name]));
      const known = new Map(quiz.submissions.map((s) => [`${s.form}|${s.sid}|${s.attempt}`, s]));
      const gone = new Set(quiz.removed || []);
      for (const f of forms) {
        const up = await c.from("quiz_forms").update({ title, config, people }).eq("token", f.token);
        if (up.error) throw this.explain(up.error);
        const { data, error } = await c.from("quiz_responses").select("respondent, payload, submitted_at, attempt").eq("token", f.token);
        if (error) throw this.explain(error);
        (data || []).forEach((r) => {
          const attempt = Number(r.attempt) || 1;
          if (gone.has(`${r.respondent}|${attempt}|${r.submitted_at}`)) return;
          const k = `${f.id}|${r.respondent}|${attempt}`;
          const rec = known.get(k) || { sid: r.respondent, attempt, overrides: {}, form: f.id };
          rec.name = nameOf.get(r.respondent) || rec.name || "";
          rec.answers = (r.payload && r.payload.answers) || {};
          rec.at = r.submitted_at;
          known.set(k, rec); // teacher edits (overrides) are kept
        });
      }
      quiz.submissions = [...known.values()];
      ScoringModule.regradeQuiz(toolId, testId);
      const shown = viewSubs(quiz), done = new Set(shown.map((s) => s.sid));
      return {
        responses: shown.length, students: done.size, expected: people.length,
        missing: people.filter((p) => !done.has(p.sid)).map((p) => p.name || p.sid),
      };
    },
    /** Deletes one student's attempt: from this quiz (scores are re-calculated) and, if its form is open, from the server so the attempt no longer counts against them. Returns { serverCleared }. */
    async removeAttempt(toolId, testId, sub) {
      const quiz = ScoringModule.quizOf(toolId, testId);
      const form = quiz.forms.find((f) => f.id === sub.form);
      let serverCleared = !(form && form.open);
      if (form && form.open) {
        try {
          const { error } = await this.client().from("quiz_responses").delete().eq("token", form.token).eq("respondent", sub.sid).eq("attempt", sub.attempt);
          serverCleared = !error;
        } catch (e) { serverCleared = false; }
        if (!serverCleared && sub.at) quiz.removed.push(`${sub.sid}|${sub.attempt}|${sub.at}`);
      }
      quiz.submissions = quiz.submissions.filter((x) => x !== sub);
      ScoringModule.regradeQuiz(toolId, testId);
      return { serverCleared };
    },
    /** Closes one form's QR code (or all open ones) and deletes the server copies; graded answers stay in this app. */
    /** Closes open forms. Their responses are collected first (closing deletes the server's copy); if that fails the form stays open. */
    async close(toolId, testId, formId) {
      const quiz = ScoringModule.quizOf(toolId, testId);
      for (const f of quiz.forms.filter((x) => x.open && x.token && (!formId || x.id === formId))) {
        try { await this.sync(toolId, testId, f.id); }
        catch (e) { throw new Error(`couldn't collect “${f.name}”'s responses first (${e.message}), so it was left open`); }
        const { error } = await this.client().from("quiz_forms").delete().eq("token", f.token);
        if (error) throw this.explain(error);
        f.open = false; f.token = null;
      }
      ScoringModule.normalizeQuiz(ScoringModule.findTest(toolId, testId));
    },
  };
  window.QuizFormsModule = QuizForms;


  function flush() {
    try { if (window.GGOAutosave && window.GGOAutosave.enabled()) window.GGOAutosave.flush(); } catch (e) {}
  }

  // ---------- UI helpers ----------
  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(label, cls, onClick) {
    const b = h("button", cls || "btn btn-ghost btn-small", label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }
  function textInput(value, placeholder, onChange, cls) {
    const i = h("input", cls);
    i.type = "text";
    i.value = value;
    if (placeholder) i.placeholder = placeholder;
    i.addEventListener("change", () => onChange(i.value));
    i.addEventListener("keydown", (e) => { // Enter moves to the next box down (not while an IME is composing)
      if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      const root = i.closest(".tab-panel") || document;
      const fields = Array.from(root.querySelectorAll("input[type=text], input:not([type]), textarea, [contenteditable=true]")).filter((x) => x.offsetParent !== null);
      const k = fields.indexOf(i);
      if (k >= 0 && fields[k + 1]) fields[k + 1].focus();
    });
    return i;
  }
  const kindName = (quiz) => (quiz.kind === "answers" ? "Answer Collection" : isSurveyKind(quiz.kind) ? "Research Survey" : quiz.kind === "formative" ? "Formative Survey" : quiz.kind === "game" ? "Quiz Game" : "Quiz");

  // ---------- shared editor header ----------
  // ---------- the quiz page: Questions · Results, plus the QR Form Details screen ----------
  const isTmpCourse = () => String(ScoringModule.currentCourseId || "").startsWith("tmpledit-");
  /** Editing a quiz with no students: the old hidden-course editor, or a scratch copy (ScoringModule.scratch). */
  const noStudents = (tool) => isTmpCourse() || !!(tool && tool.scratch);
  const openQrWindow = (url) => window.open(`presqr.html?k=quiz&u=${encodeURIComponent(url)}${window.qrCourseQuery ? window.qrCourseQuery() : ""}`, "ggo-quiz-qr", "width=480,height=620");
  const hasManualScores = (itemId) => Object.keys(ScoringModule.records || {}).some((k) => k.endsWith(`|${itemId}`) && String(ScoringModule.records[k]).trim() !== "");

  /** "Bridge: Vocabulary › Quiz 3 · Progress Tracker › Unit 3 › Vocab" with a Change… button. */
  /** The Bridge: the Main Scores items (and Progress Tracker columns) this quiz's scores feed, as labels. */
  // A bridge target: a quiz / uploaded test (an item's testSelections) or a Presentation Calc project (its projectSelections).
  const asTarget = (x) => (x && x.sel ? x : { sel: "testSelections", id: x.id, name: x.name, noun: "quiz", test: x });
  function bridgeLinks(tool, test) {
    const tg = asTarget(test), links = [];
    (ScoringModule.categories || []).forEach((c) => (c.items || []).forEach((i) => {
      const src = i.scoreSources;
      if (!src || !src[tg.sel] || src[tg.sel][tool.id] !== tg.id) return;
      const w = Number(src.toolWeights && src.toolWeights[tool.id]) || 0;
      const total = (Number(src.manualWeight) || 0) + Object.values(src.toolWeights || {}).reduce((a, x) => a + (Number(x) || 0), 0);
      const share = w && total ? Math.round((w / total) * 100) : 0;
      links.push(`${c.name} › ${i.name}${share === 0 ? " (weight 0: not counted)" : share < 100 ? ` (${share}% of it)` : ""}`);
    }));
    if (tg.test) (ScoringModule.tools || []).forEach((t2) => {
      if (t2.type !== "table" || !t2.config) return;
      (Array.isArray(t2.config.projects) ? t2.config.projects : [t2.config]).forEach((pc) => (pc.columns || []).forEach((col) => {
        if (col.testSource && col.testSource.toolId === tool.id && col.testSource.testId === tg.id) links.push(`${t2.name} › ${pc.name || "Project"} › ${col.name || "column"}`);
      }));
    });
    return links;
  }
  function countsToward(tool, container, test) {
    const line = h("div", "qz-counts");
    const links = bridgeLinks(tool, test);
    line.appendChild(h("strong", "", "Bridge: "));
    line.appendChild(h("span", links.length ? "qz-counts-list" : "hint", links.length ? links.join(" · ") : "nothing yet: its scores don't reach Main Scores"));
    line.appendChild(button(links.length ? "Change…" : "Choose…", "btn btn-ghost btn-small", () => chooseItems(tool, container, test)));
    return line;
  }
  /** Tick the Main Scores items this quiz feeds. A newly ticked item takes the quiz's score; typed-in scores are kept and blended. */
  /** Connects (or disconnects) a quiz to one Main Scores item. Connecting starts it at 100% of the item, unless the item already
   *  gets part of its score from this tool, and keeps typed-in scores only if there are any. */
  function bridgeSet(toolId, testId, itemId, on, selKey) {
    const src = ScoringModule.getItemScoreSources(itemId), sel = selKey || "testSelections";
    const setSel = (v) => (sel === "projectSelections" ? ScoringModule.setItemProjectSelection(itemId, toolId, v) : ScoringModule.setItemTestSelection(itemId, toolId, v));
    const was = (src[sel] || {})[toolId] === testId;
    if (on && !was) {
      setSel(testId);
      if (!(Number(src.toolWeights[toolId]) > 0)) ScoringModule.setItemToolWeight(itemId, toolId, 100);
      if (!hasManualScores(itemId)) ScoringModule.setItemManualWeight(itemId, 0);
    } else if (!on && was) {
      setSel("");
      ScoringModule.setItemToolWeight(itemId, toolId, 0);
      if (!Object.values(src.toolWeights).some((x) => Number(x) > 0) && !(Number(src.manualWeight) > 0)) ScoringModule.setItemManualWeight(itemId, 100);
    }
  }
  async function chooseItems(tool, container, test) {
    const cats = (ScoringModule.categories || []).filter((c) => (c.items || []).length);
    if (!cats.length) { alert("Main Scores has no items yet. Add a category and its items in Scoring → Main Scores first."); return; }
    if (!(window.QTSBank && QTSBank.core && QTSBank.core.dialog)) return;
    const picked = await QTSBank.core.dialog((box, done) => {
      box.appendChild(h("h3", "", `Bridge: where do “${test.name}”'s scores go?`));
      box.appendChild(h("p", "hint", "Tick the Main Scores items this quiz's scores go into (scaled to each item's points). If you've typed scores into an item yourself, they're kept and blended with the quiz."));
      const cbs = [];
      cats.forEach((c) => {
        box.appendChild(h("div", "qz-dlg-cat", c.name));
        c.items.forEach((i) => {
          const sel = i.scoreSources && i.scoreSources.testSelections && i.scoreSources.testSelections[tool.id];
          const other = sel && sel !== test.id ? ScoringModule.findTest(tool.id, sel) : null;
          const l = h("label", "qts-check"), cb = h("input"); cb.type = "checkbox"; cb.value = i.id; cb.checked = sel === test.id;
          l.append(cb, h("span", "", `${i.name}${other ? ` (now uses “${other.name}”)` : ""}`));
          box.appendChild(l); cbs.push(cb);
        });
      });
      const acts = h("div", "qts-actions");
      acts.append(button("Cancel", "btn btn-ghost", () => done(null)), button("Save", "btn btn-primary", () => done(new Set(cbs.filter((b) => b.checked).map((b) => b.value)))));
      box.appendChild(acts);
    });
    if (!picked) return;
    cats.forEach((c) => c.items.forEach((i) => bridgeSet(tool.id, test.id, i.id, picked.has(i.id))));
    flush();
    redraw(tool, container);
  }
  /** Title, facts, Export, Bridge, and the step tabs (1 Questions · 2 Results). QR Form Details is a screen of its own, without tabs. */
  function quizPageTop(tool, container, test, quiz, current) {
    const rerender = () => redraw(tool, container);
    const top = h("div", "qz-top");
    const row = h("div", "qz-top-row");
    if (!isTmpCourse()) row.appendChild(button(hosted(container) ? "◂ Quizzes" : "← All quizzes", "btn btn-ghost btn-small", () => { editing.delete(tool.id); rerender(); }));
    row.appendChild(h("h3", "qz-title", test.name || "Untitled"));
    const n = ScoringModule.quizQuestionCount(quiz);
    row.appendChild(h("span", "qz-meta", `${kindName(quiz)} · ${n} question${n === 1 ? "" : "s"}${isSurveyKind(quiz.kind) ? "" : ` · ${ScoringModule.quizTotal(quiz)} points`}`));
    const ex = exportItems(test, quiz);
    if (ex.length) { const sp = h("span"); sp.style.flex = "1"; row.append(sp, menuButton("Export", "#4a5568", ex)); }
    top.appendChild(row);
    if (noStudents(tool)) return top; // editing with no students: questions only
    if (!isSurveyKind(quiz.kind) && !hosted(container)) top.appendChild(countsToward(tool, container, test)); // (in Class Material: the quiz's own Bridge section)
    if (current === "give") { top.appendChild(h("h4", "qz-screen-title", "QR Form Details")); return top; }
    // in Class Material each page opens from the quiz's own section, so it just says which page this is (no step tabs)
    if (hosted(container)) {
      const t = h("h4", `qz-screen-title qz-screen-${current === "results" ? "r" : "q"}`, current === "results" ? "Results" : "Questions");
      top.appendChild(t);
      return top;
    }
    // the two steps as coloured tiles (the same colours as the quiz's Questions and Results sections in Class Material)
    const steps = h("div", "qz-steps2");
    steps.setAttribute("role", "tablist");
    const students = new Set(quiz.submissions.map((x) => x.sid)).size;
    const qFacts = isSurveyKind(quiz.kind) ? "Write and edit the questions" : "Write the questions and the answer key";
    const rFacts = students ? `${students} student${students === 1 ? "" : "s"} answered` : "No answers yet";
    [["build", "1", "Questions", qFacts, "qz-step-q"], ["results", "2", "Results", rFacts, "qz-step-r"]].forEach(([v, num, label, facts, cls]) => {
      const active = current === v;
      const b = button("", `qz-step2 ${cls}${active ? " on" : ""}`, () => {
        if (v === "results") resultMode.set(test.id, "view");
        viewOf.set(tool.id, v); rerender();
      });
      b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(active));
      const txt = h("span", "qz-step2-txt");
      txt.append(h("span", "qz-step2-label", label), h("span", "qz-step2-facts", facts));
      b.append(h("span", "qz-step2-n", num), txt);
      steps.appendChild(b);
    });
    top.appendChild(steps);
    return top;
  }
  /** QR Form Details: this course's QR forms for the quiz (its own screen, opened from Quiz information → QR forms). */
  function renderGive(tool, container, testId) {
    const t = ScoringModule.findTest(tool.id, testId), quiz = ScoringModule.quizOf(tool.id, testId);
    const rerender = () => redraw(tool, container);
    container.innerHTML = "";
    container.appendChild(editorHeader(tool, container, t, quiz, "give"));
    const statKey = `${tool.id}|${t.id}|give`;
    const stat = h("p", "result", statusMsg.get(statKey) || "");
    const say = (x) => { statusMsg.set(statKey, x); stat.textContent = x; };
    const guard = (fn) => async () => { try { await fn(); } catch (err) { say(`Couldn't do that: ${err.message}`); } };
    const isSurvey = isSurveyKind(quiz.kind);
    const styleQ = () => (window.QRStyles ? QRStyles.query(quiz.style) : "");
    const course = (CoursesModule.courses || []).find((c) => c.id === ScoringModule.currentCourseId);

    const { section, body } = makePresSection(`This course${course ? `: ${course.name}` : ""}`);
    section.classList.add("qz-give");
    body.appendChild(h("p", "hint", "A QR form is one sitting: students scan it with their phones and answer. Give each sitting its own form (for example “Period 2” or “Retake”); each keeps its own answers. Get responses brings answers in and grades them."));
    const bar = h("div", "panel-toolbar-buttons");
    bar.appendChild(button(quiz.forms.length ? "＋ New form" : "＋ Launch QR form", "btn btn-primary", guard(async () => {
      const nm = prompt("Name for this form (for example “Period 2” or “Retake”):", `Form ${quiz.forms.length + 1}`);
      if (nm === null) return;
      say("Creating QR code…");
      const r = await QuizForms.create(tool.id, t.id, nm);
      flush(); say(`“${r.form.name}” is open.`); rerender();
      openQrWindow(r.url + styleQ());
    })));
    if (!isSurvey && quiz.forms.length) bar.appendChild(button("Re-grade", "btn btn-ghost btn-small", guard(async () => { ScoringModule.regradeQuiz(tool.id, t.id); flush(); say("Re-calculated with the current answer key."); rerender(); })));
    if (window.QRStyles) { QRStyles.ensureLoaded().catch(() => {}); bar.appendChild(QRStyles.menuButton(() => quiz.style || null, (st) => { quiz.style = st || null; flush(); }, say, "btn btn-ghost btn-small qz-menu-btn")); }
    body.append(bar, stat);
    if (!quiz.forms.length) body.appendChild(h("p", "hint", "No forms yet."));
    quiz.forms.forEach((f) => {
      const line = h("div", "qz-form-line");
      const mine = quiz.submissions.filter((x) => x.form === f.id), ppl = new Set(mine.map((x) => x.sid)).size;
      const chip = h("span", `count-badge${f.open ? " qz-open" : ""}`, f.open ? "QR open" : "closed");
      line.append(h("strong", "qz-form-name", f.name), chip, h("span", "hint", `${ppl} student${ppl === 1 ? "" : "s"} · ${mine.length} attempt${mine.length === 1 ? "" : "s"}`));
      const mt = (ScoringModule.quizMode(quiz) || {}).type;
      if (!isSurvey && mt !== "standard" && mt !== "manual") { // Standard and Selective manual choose their form(s) instead
        const lab = h("label", "qz-form-counts"), cb = h("input"); cb.type = "checkbox"; cb.checked = f.counts !== false;
        cb.title = "Untick to leave this form's answers out of the scores that go to Main Scores.";
        cb.addEventListener("change", () => { f.counts = cb.checked; ScoringModule.regradeQuiz(tool.id, t.id); flush(); say(`“${f.name}” ${f.counts ? "now counts toward" : "no longer counts toward"} scores.`); rerender(); });
        lab.append(cb, document.createTextNode(mt ? `Used by ${ScoringModule.QUIZ_MODE_NAMES[mt]}` : "Counts toward scores")); line.appendChild(lab);
      }
      const sp = h("span"); sp.style.flex = "1"; line.appendChild(sp);
      const fb = (label, fn, title) => { const x = button(label, "btn btn-ghost btn-small", fn); if (title) x.title = title; line.appendChild(x); };
      if (f.open) {
        fb("Show QR", () => openQrWindow(QuizForms.urlFor(f.token) + styleQ()));
        fb("Copy link", guard(async () => { await navigator.clipboard.writeText(QuizForms.urlFor(f.token)); say(`Link copied: ${QuizForms.urlFor(f.token)}`); }));
        fb("Get responses", guard(async () => {
          say("Getting responses…");
          const r = await QuizForms.sync(tool.id, t.id, f.id); flush();
          const here = new Set(quiz.submissions.filter((x) => x.form === f.id).map((x) => x.sid));
          say(`${f.name}: ${here.size} student(s) have answered${r.expected ? ` of ${r.expected}` : ""}${isSurvey ? "" : "; graded"}.`); rerender();
        }));
      }
      fb("Results", () => { quiz.view = f.id; flush(); resultMode.set(t.id, "view"); viewOf.set(tool.id, "results"); rerender(); }, "See only this form's answers");
      fb("Rename", () => { const nm = prompt("Form name:", f.name); if (nm && nm.trim()) { f.name = nm.trim(); flush(); rerender(); } });
      if (f.open) fb("Close", guard(async () => {
        if (!confirm(`Close “${f.name}”? Its responses are collected first and kept here; then its link and QR code stop working.`)) return;
        say(`Collecting “${f.name}”'s responses and closing…`);
        await QuizForms.close(tool.id, t.id, f.id); flush(); say(`“${f.name}” closed. Its answers are kept.`); rerender();
      }));
      else fb("Delete form", guard(async () => {
        if (!confirm(`Delete “${f.name}” and its ${mine.length} saved attempt(s)? This cannot be undone.`)) return;
        quiz.forms = quiz.forms.filter((x) => x !== f); quiz.submissions = quiz.submissions.filter((x) => x.form !== f.id);
        ScoringModule.normalizeQuiz(t); ScoringModule.regradeQuiz(tool.id, t.id); flush(); rerender();
      }));
      body.appendChild(line);
    });
    container.appendChild(section);
    if (!isSurvey) container.appendChild(modeSection(tool, container, t, quiz));
  }

  // ---------- Scoring mode (QR Form Details): how this course's QR form answers become each student's score ----------
  const MODE_HELP = {
    standard: "One form counts. A student's attempts on it fill each other's blanks (for running out of time). Students who didn't use it get no score.",
    manual: "You choose, per student, which form's answers count — and per question if you like (Results → By student → Counts / Per question).",
    fill: "Every ticked form: each question's first answer counts; later forms only fill questions left blank. Re-trying can't change an answer.",
    compare: "Compares the earliest ticked form with the latest; the change becomes the score.",
    average: "The ticked forms' scores, averaged.",
  };
  function modeSection(tool, container, t, quiz) {
    const rerender = () => redraw(tool, container);
    const mode = ScoringModule.quizMode(quiz), forms = quiz.forms;
    const { section, body } = makePresSection("Scoring mode · how answers become the score");
    section.classList.add("qz-mode");
    const set = (fn) => { fn(); ScoringModule.regradeQuiz(tool.id, t.id); flush(); rerender(); };
    const ensure = () => (quiz.mode || (quiz.mode = { type: "standard", compare: "gain", average: "skip" }));
    const row = (label, el) => { const r = h("div", "qz-mode-row"); r.append(h("span", "qz-mode-label", label), el); body.appendChild(r); return r; };
    const pick = (opts, value, onPick) => { const sl = h("select"); opts.forEach(([v, tx]) => { const o = h("option", "", tx); o.value = v; sl.appendChild(o); }); sl.value = value; sl.addEventListener("change", () => set(() => onPick(sl.value))); return sl; };
    row("Mode", pick([...(mode ? [] : [["", `${ScoringModule.quizModeLabel(quiz)} — choose a mode`]]), ...ScoringModule.QUIZ_MODES.map((k) => [k, ScoringModule.QUIZ_MODE_NAMES[k]])], mode ? mode.type : "", (v) => { if (v) ensure().type = v; }));
    body.appendChild(h("p", "hint", mode ? MODE_HELP[mode.type] : "This quiz still uses the earlier rule (one attempt chosen by best / latest / first). Choose a mode for this course."));
    const formPick = (label) => row(label, forms.length ? pick(forms.map((f) => [f.id, f.name]), ScoringModule.quizModeForm(quiz), (v) => { ensure().form = v; }) : h("span", "hint", "Launch a QR form first"));
    const ticked = forms.filter((f) => f.counts !== false);
    const tickNote = (min) => {
      row("Forms", h("span", "", ticked.length ? ticked.map((f) => f.name).join(", ") : "none ticked"));
      body.appendChild(h("p", ticked.length < min ? "qz-mode-warn" : "hint", ticked.length < min ? `Tick at least ${min} form${min > 1 ? "s" : ""} above (“Used by ${ScoringModule.QUIZ_MODE_NAMES[mode.type]}”) — until then nobody gets a score.` : `Tick or untick forms above (“Used by ${ScoringModule.QUIZ_MODE_NAMES[mode.type]}”).`));
    };
    if (mode && mode.type === "standard") formPick("Form that counts");
    if (mode && mode.type === "manual") {
      formPick("Default form");
      row("", button("Choose per student…", "btn btn-ghost btn-small", () => { quiz.view = "all"; flush(); resultMode.set(t.id, "view"); viewOf.set(tool.id, "results"); rerender(); }));
    }
    if (mode && mode.type === "fill") tickNote(1);
    if (mode && mode.type === "compare") {
      tickNote(2);
      if (ticked.length >= 2) row("Compared", h("span", "", `${ticked[0].name} → ${ticked[ticked.length - 1].name}`));
      row("Score as", pick([["gain", "Learning gain: share of the possible improvement made (a drop scores 0)"], ["shift", "Shifted scale: 50% = no change, above = improved, below = dropped"]], mode.compare, (v) => { ensure().compare = v; }));
    }
    if (mode && mode.type === "average") {
      tickNote(1);
      row("Missed forms", pick([["skip", "Skip forms a student missed"], ["zeros", "Count a missed form as 0"]], mode.average, (v) => { ensure().average = v; }));
    }
    body.appendChild(h("p", "hint qz-mode-small", "This course only — other courses using this quiz keep their own mode."));
    return section;
  }

  function editorHeader(tool, container, test, quiz, current) {
    const rerender = () => redraw(tool, container);
    const page = h("div", "qz-page-head");
    page.appendChild(quizPageTop(tool, container, test, quiz, current));
    if (current === "give") return page;
    const bar = h("div", "panel-toolbar qz-header");
    const left = h("div", "panel-toolbar-buttons");
    const inPad = hosted(container); // in Class Material, Type · Print · Download as sheet are on the quiz's Questions section
    if (!inPad) left.appendChild(h("label", "", "Type:"));
    const typeSel = h("select");
    [["standard", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"], ["game", "Quiz Game"]].forEach(([id, text]) => {
      const o = h("option", "", text); o.value = id; if (id === quiz.kind) o.selected = true; typeSel.appendChild(o);
    });
    typeSel.title = "Change this item between a Quiz, an Answer Collection and a Survey. Questions are kept; points are set aside for surveys and restored when you switch back.";
    typeSel.addEventListener("change", () => {
      const to = typeSel.value;
      const lose = isSurveyKind(to) && !isSurveyKind(quiz.kind) && quiz.submissions.length;
      if (lose && !confirm("Switching to a survey stops scoring: the answer key and points are kept but ignored, and students' scores are hidden until you switch back. Continue?")) { typeSel.value = quiz.kind; return; }
      ScoringModule.setQuizKind(tool.id, test.id, to);
      viewOf.set(tool.id, "build");
      if (quiz.token) alert("This item's QR code is open: use QR Form Details → Get responses to publish the new type to students.");
      rerender();
    });
    if (!inPad) left.appendChild(typeSel);
    if (current === "build" && !inPad) { // (in Class Material: Rename, on the quiz in the index)
      left.appendChild(h("label", "", `${kindName(quiz)} name:`));
      left.appendChild(textInput(test.name, "", (v) => { ScoringModule.renameTest(tool.id, test.id, v); rerender(); }));
    }
    if (!inPad) left.appendChild(button("Print", "btn btn-ghost btn-small", () => window.QuizPrint && QuizPrint.open(quiz, test.name)));
    if (!inPad) left.appendChild(button("Download as sheet", "btn btn-ghost btn-small", () => exportTemplate(test, quiz))).title = "A CSV of this quiz laid out for Excel (an empty quiz gives an example sheet showing what to type where). Fill it in and use “Upload quiz contents” to make a new quiz from it.";
    if (current === "results" && quiz.forms.length) { // which form's answers to show (and send to Main Scores)
      left.appendChild(h("label", "", "Showing:"));
      const vs = h("select");
      [["all", `All forms combined (${quiz.forms.length})`], ...quiz.forms.map((f) => [f.id, `${f.name}${f.open ? " — QR open" : ""} (${quiz.submissions.filter((x) => x.form === f.id).length})`])].forEach(([id, text]) => { const o = h("option", "", text); o.value = id; if (id === (quiz.view || "all")) o.selected = true; vs.appendChild(o); });
      vs.title = "Choose one form's answers, or all forms together. (Which forms count toward scores is set in QR Form Details.)";
      vs.addEventListener("change", () => { quiz.view = vs.value; ScoringModule.regradeQuiz(tool.id, test.id); flush(); rerender(); });
      left.appendChild(vs);
    }
    bar.appendChild(left);
    if (left.children.length) page.appendChild(bar); // (nothing left on it: no empty Controls box)
    return page;
  }

  /** A row of option checkboxes (A, B, C…) for picking a set of options. */
  function multiBoxes(q, style, current, onChange) {
    const wrap = h("span"); wrap.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:4px 12px;align-items:center;";
    const set = new Set(current);
    q.choices.forEach((c, ci) => {
      const l = h("label"); l.style.whiteSpace = "nowrap";
      const cb = h("input"); cb.type = "checkbox"; cb.checked = set.has(ci);
      cb.addEventListener("change", () => { if (cb.checked) set.add(ci); else set.delete(ci); onChange([...set].sort((a, b) => a - b)); });
      l.append(cb, document.createTextNode(" " + optionLabel(style, ci)));
      wrap.appendChild(l);
    });
    return wrap;
  }

  /** A "Delete attempt" button for one student's response row. */
  function deleteAttemptBtn(tool, container, test, quiz, s) {
    return button("Delete attempt", "btn btn-ghost btn-small", async () => {
      if (!confirm(`Delete ${s.name || s.sid}'s attempt ${s.attempt} of "${test.name}"? Their answers and score for this attempt are erased and the score is re-calculated.`)) return;
      try {
        const r = await QuizForms.removeAttempt(tool.id, test.id, s);
        if (!r.serverCleared) alert("Deleted here. The server's copy couldn't be removed, so if the QR code is still open the student may not get another try; use Close QR Code to reset it. It won't come back when you Get Responses.");
      } catch (e) { alert(e.message); }
      redraw(tool, container);
    });
  }

  // ---------- the question editor ----------
  // Quiz editor sections (settings, each question section) collapse by clicking their heading; the choice survives redraws.
  const collapsedSecs = new Set();
  function collapsible(section, body, key) {
    const head = section.querySelector(".pres-section-head");
    if (!head) return;
    const base = head.textContent;
    head.style.cursor = "pointer"; head.title = "Click to collapse or expand";
    const apply = () => { const c = collapsedSecs.has(key); hideEl(body, c); head.textContent = `${c ? "▸" : "▾"} ${base}`; };
    head.addEventListener("click", (e) => { if (e.target.closest("button, input, select, a, label")) return; if (collapsedSecs.has(key)) collapsedSecs.delete(key); else collapsedSecs.add(key); apply(); });
    apply();
  }
  /** A ▾/▸ button at the start of a row: collapsing hides the text editor (a one-line preview shows instead) and `rest` (the details below). */
  // .category-manage-item has display:flex !important, so hide with !important too
  function hideEl(e, hide) { if (hide) e.style.setProperty("display", "none", "important"); else e.style.removeProperty("display"); }
  function foldable(row, editorEl, rest, key, previewText) {
    const tg = h("button", "btn btn-ghost btn-small", "▾"); tg.type = "button"; tg.title = "Collapse or expand";
    tg.style.cssText = "padding:1px 7px;min-width:1.8em;";
    const pv = h("span", "hint"); pv.style.cssText = "flex:1;min-width:8em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;";
    row.insertBefore(tg, row.firstChild);
    if (editorEl) row.insertBefore(pv, editorEl);
    const apply = () => {
      const c = collapsedSecs.has(key);
      tg.textContent = c ? "▸" : "▾";
      if (editorEl) { hideEl(editorEl, c); pv.style.display = c ? "" : "none"; if (c) pv.textContent = (previewText() || "").replace(/\s+/g, " ").trim() || "(empty)"; }
      (typeof rest === "function" ? rest() : rest).forEach((e) => { hideEl(e, c); });
    };
    const flip = () => { if (collapsedSecs.has(key)) collapsedSecs.delete(key); else collapsedSecs.add(key); apply(); };
    tg.addEventListener("click", flip); pv.addEventListener("click", flip);
    apply();
    return apply;
  }
  function renderEditor(tool, container, testId) {
    const test = ScoringModule.findTest(tool.id, testId);
    const quiz = ScoringModule.quizOf(tool.id, testId);
    const answersOnly = quiz.kind === "answers";
    const isSurvey = isSurveyKind(quiz.kind);
    const style = quiz.settings.labelStyle;
    container.innerHTML = "";
    if (window.QuizRich && QuizRich.refsFromQuiz) QuizRich.refsFromQuiz(quiz);
    const rerender = () => redraw(tool, container);
    const regrade = () => ScoringModule.regradeQuiz(tool.id, testId);
    /** Puts a chosen picture on a Picture block (found again by id: a redraw may have reloaded the quiz meanwhile). */
    const setPic = (id, pic) => {
      const qz = ScoringModule.quizOf(tool.id, testId);
      for (const sc of qz.sections || []) { const n = (sc.notes || []).find((x) => x.id === id); if (n) { n.pic = pic; break; } }
      rerender();
    };
    const pickPic = (id) => { if (window.QuizPics) QuizPics.pick((pic) => setPic(id, pic)); };

    container.appendChild(editorHeader(tool, container, test, quiz, "build"));
    { const used = window.QTSBank && QTSBank.usedInNote ? QTSBank.usedInNote(test) : null; if (used) container.appendChild(used); }

    // ----- quiz settings -----
    {
      const { section, body } = makePresSection(`⚙ ${kindName(quiz)} settings`);
      section.classList.add("qz-sec-settings");
      const addRow = (labelText, control) => {
        const row = h("div", "mapping-row");
        row.appendChild(h("label", "", labelText));
        row.appendChild(control);
        body.appendChild(row);
      };
      const sel = h("select");
      LABEL_STYLES.forEach(([id, text]) => {
        const o = h("option", "", text);
        o.value = id;
        if (id === style) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", () => { quiz.settings.labelStyle = sel.value; rerender(); });
      addRow("Option labels", sel);
      addRow("Options in new multiple-choice questions", textInput(String(quiz.settings.defaultOptions), "", (v) => { quiz.settings.defaultOptions = Math.max(2, Math.min(MAX_OPTIONS, Math.round(Number(v) || 4))); rerender(); }, "point-value-input"));
      addRow("Time limit (minutes, 0 = none)", textInput(String(quiz.settings.timeLimit), "", (v) => { quiz.settings.timeLimit = Math.max(0, Math.min(600, Math.round(Number(v) || 0))); rerender(); }, "point-value-input"));
      addRow("Attempts per student (0 = unlimited)", textInput(String(quiz.settings.attemptsAllowed), "", (v) => { const a = Number(v); quiz.settings.attemptsAllowed = Number.isFinite(a) && a >= 0 ? Math.min(99, Math.round(a)) : 1; regrade(); rerender(); }, "point-value-input"));
      if (quiz.settings.attemptsAllowed !== 1) {
        const rule = h("select");
        [["best", "Best attempt"], ["latest", "Latest attempt"], ["first", "First attempt"], ["combined", "Combined (first answer to each question)"]].forEach(([id, text]) => {
          const o = h("option", "", text);
          o.value = id;
          if (id === quiz.settings.attemptRule) o.selected = true;
          rule.appendChild(o);
        });
        rule.addEventListener("change", () => { quiz.settings.attemptRule = rule.value; regrade(); });
        // (which score counts is the course's scoring mode: Quiz information → Scoring mode)
        const sa = h("input");
        sa.type = "checkbox";
        sa.checked = quiz.settings.showAttempts;
        sa.addEventListener("change", () => { quiz.settings.showAttempts = sa.checked; });
        addRow("Show students their attempt number and attempts left", sa);
      }
      body.appendChild(h("p", "hint", "The timer starts when a student enters their School ID, is shown on their screen, and their answers are submitted automatically when it runs out (late answers are refused). If the QR code is already open, click Get Responses (in the Tests & Quizzes list) to publish changed settings."));
      collapsible(section, body, `${testId}:settings`);
      container.appendChild(section);
    }

    let n = 0;
    quiz.sections.forEach((sec) => { sec.notes = sec.notes || []; QuizRich.ensureUnits(sec); });
    quiz.sections.forEach((sec, si) => {
      const { section, body } = makePresSection(`Section ${si + 1}: ${sec.title || "(untitled)"}`);
      section.classList.add("qz-sec-q" + (si % 4));
      const top = h("div", "panel-toolbar");
      top.appendChild(textInput(sec.title, "Section title", (v) => { sec.title = v; rerender(); }));
      const tb = h("div", "panel-toolbar-buttons");
      const addEnd = (type) => { try { ScoringModule.addQuizQuestion(quiz, sec, type); } catch (e) { alert(e.message); return; } rerender(); };
      tb.appendChild(button("+ Instructions", "btn btn-ghost btn-small", () => { // a unit: the instructions box holds its questions
        const last = sec.questions[sec.questions.length - 1];
        sec.notes.push({ id: newId("n"), text: "", kind: "instructions", at: last ? "after" : "start", q: last ? last.id : "" });
        rerender();
      }));
      if (quiz.sections.length > 1) { // re-order sections
        const mv = (d) => { const j = si + d; if (j < 0 || j >= quiz.sections.length) return; [quiz.sections[si], quiz.sections[j]] = [quiz.sections[j], quiz.sections[si]]; regrade(); rerender(); };
        const up = button("▲ Move up", "btn btn-ghost btn-small", () => mv(-1)); up.disabled = si === 0;
        const dn = button("▼ Move down", "btn btn-ghost btn-small", () => mv(1)); dn.disabled = si === quiz.sections.length - 1;
        tb.append(up, dn);
      }
      if (quiz.sections.length > 1) {
        tb.appendChild(button("Delete section", "btn btn-ghost btn-small", () => {
          if (!confirm(`Delete "${sec.title}" and its ${sec.questions.length} question(s)?`)) return;
          quiz.sections.splice(si, 1);
          regrade();
          rerender();
        }));
      }
      top.appendChild(tb);
      body.appendChild(top);

      const attach = (note, type) => { // add a question to a Paragraph box: after its last attached question, else where the box sits
        try { ScoringModule.addQuizQuestion(quiz, sec, type); } catch (e) { alert(e.message); return; }
        const nq = sec.questions.pop(); nq.group = note.id;
        let at = -1; sec.questions.forEach((x, i) => { if (x.group === note.id) at = i; });
        if (at >= 0) at += 1;
        else if (note.at === "start") at = 0;
        else if (note.at === "before" || note.at === "after") { const i = sec.questions.findIndex((x) => x.id === note.q); at = i < 0 ? sec.questions.length : i + (note.at === "after" ? 1 : 0); }
        else at = sec.questions.length;
        sec.questions.splice(at, 0, nq); regrade(); rerender();
      };
      const NOTE_LOOK = {
        instructions: ["Instructions", "#b8860b", "Instructions for this unit's questions (shown to students and when printed). A thin line separates units."],
        text: ["Text box", "#6b7280", "Text for students: an explanation, a heading… (no question number)"],
        passage: ["Paragraph", "#7c3aed", "Paragraph for students to read (no question number); the questions attached below belong to it"],
        picture: ["Picture", "#0e7490", "Caption (optional) — the picture comes from your Google Drive"],
      };
      let cur = body; // where the next box goes: the current instructions unit (or the section), or the Paragraph unit being drawn
      const lateFold = []; // fold functions to re-run once the whole unit has been drawn
      let iu = null, iuCount = 0; // the instructions unit being drawn, and how many questions it holds so far
      const units = new Map();
      const unitKinds = [["mc", "Multiple choice"], ["multi", "Multiple select"], ["blank", "Fill in the blank"], ["para", "Long answer"]];
      const closeUnit = () => { // an instructions unit with no questions yet shows an empty slot waiting for one
        if (iu && iuCount === 0) {
          const ph = h("div", "hint"); ph.style.cssText = "border:2px dashed #b8860b;border-radius:8px;padding:14px;margin:0 0 14px 18px;text-align:center;";
          ph.textContent = "No questions in this unit yet — use “Add question” in the instructions box above.";
          iu.appendChild(ph);
        }
        iu = null; iuCount = 0;
      };
      const addNoteToUnit = (note, kind) => { // a Paragraph / text box goes at the end of the instructions box's unit
        if (note.at === "end") { const lastQ = sec.questions[sec.questions.length - 1]; if (lastQ) { note.at = "after"; note.q = lastQ.id; } else { note.at = "start"; note.q = ""; } }
        const items = QuizRich.flow(sec); const k = items.findIndex((it) => it.note === note);
        let last = null;
        for (let i = k + 1; i < items.length; i++) { const it = items[i]; if (it.note && it.note.kind === "instructions") break; if (it.q) last = it.q; }
        const anchor = last ? { at: "after", q: last.id } : { at: note.at, q: note.q };
        sec.notes.push({ id: newId("n"), text: "", kind, at: anchor.at, q: anchor.q });
        rerender();
      };
      const addPicToUnit = (note) => { // a Picture goes right under the instructions, above the unit's questions
        const items = QuizRich.flow(sec); const k = items.findIndex((it) => it.note === note);
        let first = null;
        for (let i = k + 1; i < items.length; i++) { const it = items[i]; if (it.note && it.note.kind === "instructions") break; if (it.q) { first = it.q; break; } }
        const pn = { id: newId("n"), text: "", kind: "picture", at: first ? "before" : note.at, q: first ? first.id : note.q, pic: null, size: "m" };
        const same = sec.notes.filter((x) => x.at === pn.at && x.q === pn.q);
        const after = same.length ? sec.notes.indexOf(same[same.length - 1]) + 1 : sec.notes.length;
        sec.notes.splice(after, 0, pn);
        rerender(); pickPic(pn.id);
      };
      const addToUnit = (note, type) => { // a new question goes at the end of the instructions box's unit
        try { ScoringModule.addQuizQuestion(quiz, sec, type); } catch (e) { alert(e.message); return; }
        const nq = sec.questions.pop();
        if (note.at === "end") { const lastQ = sec.questions[sec.questions.length - 1]; if (lastQ) { note.at = "after"; note.q = lastQ.id; } else { note.at = "start"; note.q = ""; } }
        const items = QuizRich.flow(sec); const k = items.findIndex((it) => it.note === note);
        let last = null;
        for (let i = k + 1; i < items.length; i++) { const it = items[i]; if (it.note && it.note.kind === "instructions") break; if (it.q) last = it.q; }
        let at;
        if (last) at = sec.questions.indexOf(last) + 1;
        else { let prev = null; for (let i = k - 1; i >= 0; i--) if (items[i].q) { prev = items[i].q; break; } at = prev ? sec.questions.indexOf(prev) + 1 : 0; }
        sec.questions.splice(at, 0, nq); regrade(); rerender();
      };
      const moveBtns = (what) => [
        button("↑", "btn btn-ghost btn-small", () => { if (QuizRich.move(sec, what, -1)) { regrade(); rerender(); } }),
        button("↓", "btn btn-ghost btn-small", () => { if (QuizRich.move(sec, what, 1)) { regrade(); rerender(); } }),
      ].map((b, i) => { b.title = i ? "Move down" : "Move up"; b.disabled = !QuizRich.canMove(sec, what, i ? 1 : -1); return b; });
      const noteBox = (note) => {
        const look = NOTE_LOOK[note.kind] || NOTE_LOOK.instructions;
        if (note.kind === "instructions") { closeUnit(); iu = h("div", "qz-iunit"); iu.style.cssText = "border:2px solid #b8860b;border-radius:10px;padding:8px 8px 0;margin-bottom:16px;background:rgba(184,134,11,.06);"; body.appendChild(iu); iuCount = 0; cur = iu; }
        const nb = h("div", "category-manage-item qz-q");
        nb.style.cssText = `margin-bottom:14px;border-left:5px solid ${look[1]};`;
        const nr = h("div", "category-manage-top-row");
        nr.appendChild(h("span", "qz-pill", look[0]));
        const ned = QuizRich.editor({ text: note.text, rich: note.rich, placeholder: look[2], bullets: true, onChange: (t, r) => { note.text = t; note.rich = r; } });
        ned.style.minWidth = "24em";
        nr.appendChild(ned);
        if (note.kind === "instructions") {
          const sl = h("label", "hint"); const sc = h("input"); sc.type = "checkbox"; sc.checked = !note.hide;
          sc.addEventListener("change", () => { note.hide = !sc.checked; });
          sl.append(sc, document.createTextNode(" Show words")); sl.title = "Untick to hide the words from students and printouts (the unit and its dividing line stay)";
          nr.appendChild(sl);
        }
        if (note.kind === "picture") { // the picture, its size, and Choose / Change
          const pw = h("div"); pw.style.cssText = "display:flex;flex-direction:column;gap:6px;align-items:flex-start;min-width:12em";
          const pv = h("div"); pv.style.cssText = "max-width:260px"; pv.innerHTML = note.pic ? QuizRich.picture({ ...note, size: "l" }).replace(/max-height:[^;]+;/, "max-height:160px;") : '<div class="hint" style="border:2px dashed #0e7490;border-radius:8px;padding:18px 14px;text-align:center">No picture yet</div>';
          const chg = button(note.pic ? "Change picture…" : "Choose picture…", "btn btn-primary btn-small", () => pickPic(note.id));
          const sz = h("select"); [["s", "Small"], ["m", "Medium"], ["l", "Large"]].forEach(([v, t]) => { const o = h("option"); o.value = v; o.textContent = `${t} picture`; sz.appendChild(o); }); sz.value = note.size || "m";
          sz.addEventListener("change", () => { note.size = sz.value; });
          pw.append(pv, chg, sz);
          if (note.pic) pw.appendChild(h("span", "hint", note.pic.name || ""));
          nr.insertBefore(pw, ned);
        }
        if (note.kind === "text") {
          const bl = h("label", "hint"); const bc = h("input"); bc.type = "checkbox"; bc.checked = !!note.border;
          bc.addEventListener("change", () => { note.border = bc.checked; ned.style.outline = bc.checked ? "2px solid var(--ink, #555)" : ""; });
          if (note.border) ned.style.outline = "2px solid var(--ink, #555)";
          bl.append(bc, document.createTextNode(" Border")); bl.title = "Draw a border around this text box (student form and printouts)";
          nr.appendChild(bl);
        }
        if (note.kind === "instructions") nr.appendChild(menuButton("Add question", look[1], [...unitKinds.map(([id, lab]) => ({ label: lab, onClick: () => addToUnit(note, id) })), { label: "Paragraph", onClick: () => addNoteToUnit(note, "passage") }, { label: "Text box", onClick: () => addNoteToUnit(note, "text") }, { label: "🖼 Picture", onClick: () => addPicToUnit(note) }]));
        if (note.kind === "passage") {
          nr.appendChild(menuButton("Add question", look[1], [["mc", "Multiple choice"], ["multi", "Multiple select"], ["blank", "Fill in the blank"], ["para", "Long answer"]].map(([id, lab]) => ({ label: lab, onClick: () => attach(note, id) }))));
        }
        moveBtns({ note }).forEach((b) => nr.appendChild(b));
        nr.appendChild(button("×", "btn btn-ghost btn-small", () => {
          if (note.kind === "instructions") { // the box is the unit: its questions go with it
            const items = QuizRich.flow(sec); const k = items.findIndex((it) => it.note === note);
            const gone = [];
            for (let i = k + 1; i < items.length; i++) { const it = items[i]; if (it.note && it.note.kind === "instructions") break; if (it.q) gone.push(it.q); }
            if (gone.length && !confirm(`Delete this instructions box and its ${gone.length} question${gone.length === 1 ? "" : "s"}?`)) return;
            const ids = new Set(gone.map((x) => x.id));
            sec.questions = sec.questions.filter((x) => !ids.has(x.id));
            sec.notes = sec.notes.filter((x) => x !== note && !(x.q && ids.has(x.q)) && !(x.kind === "passage" && gone.some((g) => g.group === x.id)));
            regrade(); rerender(); return;
          }
          if (note.kind === "passage") {
            const gone = sec.questions.filter((x) => x.group === note.id);
            if (gone.length && !confirm(`Delete this paragraph and its ${gone.length} question${gone.length === 1 ? "" : "s"}?`)) return;
            const ids = new Set(gone.map((x) => x.id));
            sec.questions = sec.questions.filter((x) => !ids.has(x.id));
            sec.notes = sec.notes.filter((x) => x !== note && !(x.q && ids.has(x.q)));
            regrade(); rerender(); return;
          }
          sec.notes = sec.notes.filter((x) => x !== note); rerender();
        }));
        nb.appendChild(nr);
        { const hostEl = cur; if (note.kind === "instructions" || note.kind === "passage") lateFold.push(foldable(nr, ned, () => Array.from(hostEl.children).filter((c) => c !== nb), `${testId}:n:${note.id}`, () => note.text)); else foldable(nr, ned, [], `${testId}:n:${note.id}`, () => note.text); }
        cur.appendChild(nb);
      };
      const grouped = new Set(sec.questions.map((x) => x.group).filter(Boolean));
      const placedHere = (x) => !(x.kind === "passage" && grouped.has(x.id));
      const shownGroups = new Set();
      sec.notes.filter((x) => placedHere(x) && x.at === "start").forEach(noteBox);
      const addNote = (at, qid, kind) => { sec.notes.push({ id: newId("n"), text: "", kind: kind || "instructions", at, q: qid }); rerender(); };
      const ids = new Set(sec.questions.map((x) => x.id));
      const divs = QuizRich.dividers(sec);
      sec.questions.forEach((q, qi) => {
        n++;
        cur = iu || body;
        if (q.group) {
          if (!units.has(q.group)) {
            const unit = h("div", "qz-unit"); unit.style.cssText = "border:2px solid #7c3aed;border-radius:10px;padding:8px 8px 0;margin-bottom:16px;background:rgba(124,58,237,.05);";
            (iu || body).appendChild(unit); units.set(q.group, unit); cur = unit;
            const pn = sec.notes.find((x) => x.id === q.group && x.kind === "passage"); if (pn) noteBox(pn);
          }
          cur = units.get(q.group);
        }
        sec.notes.filter((x) => placedHere(x) && x.at === "before" && x.q === q.id).forEach(noteBox);
        if (!q.group) cur = iu || body; // a new instructions box above this question just started a unit
        iuCount++;
        const box = h("div", "category-manage-item qz-q " + (isChoiceQ(q) ? "qz-q-mc" : "qz-q-blank"));
        box.style.marginBottom = "14px";
        if (q.group || iu) box.style.marginLeft = "18px"; // attached to the Paragraph / instructions above
        const row = h("div", "category-manage-top-row");
        { const qp = h("span", "qz-qnum", `Q${n}`); qp.draggable = true; qp.style.cursor = "grab"; qp.title = "Drag this into a text box to refer to this question; the reference follows the question's number";
          qp.addEventListener("dragstart", (e) => { e.dataTransfer.setData("application/x-qref", q.id); e.dataTransfer.setData("text/plain", `(Q${n})`); e.dataTransfer.effectAllowed = "copy"; });
          row.appendChild(qp); }
        const addUnit = (below) => { // a new instructions box starts a new unit; if no question follows it, it comes with a blank one
          sec.notes.push({ id: newId("n"), text: "", kind: "instructions", at: below ? "after" : "before", q: q.id });
          rerender();
        };
        const pill = menuButton(typeName(q), "#1f6fd1", [["mc", "Multiple choice"], ["multi", "Multiple select"], ["blank", "Fill in the blank"], ["para", "Long answer"]].filter(([id]) => id !== q.type).map(([id, label]) => ({
          label: `Change to ${label}`,
          onClick: () => {
            if (quiz.submissions.some((s) => (s.answers || {})[q.id] !== undefined && (s.answers || {})[q.id] !== "") && !confirm("Students have already answered this question. Their answers are kept and re-graded as the new type, which may mark some wrong. Change the type?")) return;
            ScoringModule.setQuizQuestionType(q, id); regrade(); rerender();
          },
        })).concat([{ label: "Add instructions above (new unit)", onClick: () => addUnit(false) }, { label: "Add instructions below (new unit)", onClick: () => addUnit(true) }]));
        pill.className = "qz-pill qz-pill-btn"; pill.style.cssText = "background:transparent;cursor:pointer;"; pill.title = "Click to change the question type";
        row.appendChild(pill);
        let qEd = null;
        if (answersOnly) {
          const spacer = h("span");
          spacer.style.flex = "1";
          row.appendChild(spacer);
        } else {
          qEd = QuizRich.editor({ text: q.text, rich: q.rich, placeholder: "Question text", bullets: true, onChange: (t, r) => { q.text = t; q.rich = r; } });
          qEd.style.cssText += "flex:3;min-width:26em;";
          qEd.querySelector("[contenteditable]").style.minHeight = "3.6em";
          row.appendChild(qEd);
        }
        if (!isSurvey) {
          row.appendChild(h("span", "hint", "pts"));
          const ptsIn = textInput(String(q.points), "", (v) => { q.points = Math.max(0, Number(v) || 0); regrade(); rerender(); }, "point-value-input");
          ptsIn.style.cssText += "width:3.4em;min-width:0;flex:0 0 auto;padding:2px 4px;";
          row.appendChild(ptsIn);
        }
        row.appendChild(button(q.dividerAfter ? "Line below ✓" : "Line below", "btn btn-ghost btn-small", () => { q.dividerAfter = !q.dividerAfter; rerender(); }));
        if (q.dividerAfter) box.style.borderBottom = "3px solid var(--ink, #555)";
        const insertQ = (type, below) => { try { ScoringModule.addQuizQuestion(quiz, sec, type); } catch (e) { alert(e.message); return; } const nq = sec.questions.pop(); if (q.group) nq.group = q.group; sec.questions.splice(qi + (below ? 1 : 0), 0, nq); regrade(); rerender(); };
        const kinds = [["mc", "Multiple choice"], ["multi", "Multiple select"], ["blank", "Fill in the blank"], ["para", "Long answer"]];
        const side = (below) => {
          const at = below ? "after" : "before";
          return [
            ...kinds.map(([id, lab]) => ({ label: lab, onClick: () => insertQ(id, below) })),
            { label: "Paragraph", onClick: () => addNote(at, q.id, "passage") },
            { label: "Text box", onClick: () => addNote(at, q.id, "text") },
            { label: "🖼 Picture", onClick: () => { const id = newId("n"); sec.notes.push({ id, text: "", kind: "picture", at, q: q.id, pic: null, size: "m" }); rerender(); pickPic(id); } },
            { label: "Instructions (new unit)", onClick: () => addUnit(below) },
          ];
        };
        moveBtns({ q }).forEach((b) => row.appendChild(b));
        const stack = h("div"); stack.style.cssText = "display:flex;flex-direction:column;gap:3px;";
        stack.appendChild(menuButton("Add above", "#b8860b", side(false)));
        stack.appendChild(menuButton("Add below", "#b8860b", side(true)));
        row.appendChild(stack);
        row.appendChild(button("Duplicate", "btn btn-ghost btn-small", () => { try { ScoringModule.duplicateQuizQuestion(quiz, sec, qi); } catch (e) { alert(e.message); return; } regrade(); rerender(); }));
        row.appendChild(button("×", "btn btn-ghost btn-small", () => { sec.questions.splice(qi, 1); regrade(); rerender(); }));
        box.appendChild(row);

        if (isChoiceQ(q)) {
          const cnt = h("div", "mapping-row");
          cnt.appendChild(h("label", "", "Number of options"));
          cnt.appendChild(textInput(String(q.choices.length), "", (v) => { ScoringModule.setQuizChoiceCount(q, v); regrade(); rerender(); }, "point-value-input"));
          box.appendChild(cnt);
          let keySel = null; // the correct-answer drop-down: its labels follow the option text without redrawing (so Enter / Tab keep their place)
          if (!answersOnly) {
            q.choices.forEach((c, ci) => {
              const crow = h("div", "mapping-row qz-opt-row");
              crow.appendChild(h("label", "", optionLabel(style, ci)));
              const inp = textInput(c, "Option text", (v) => {
                q.choices[ci] = v.trim();
                if (keySel && keySel.options[ci]) keySel.options[ci].textContent = q.choices[ci] ? `${optionLabel(style, ci)}: ${q.choices[ci]}` : optionLabel(style, ci);
              });
              inp.style.flex = "1";
              crow.appendChild(inp);
              box.appendChild(crow);
            });
          }
          const keyRow = h("div", "mapping-row qz-keyrow");
          if (isSurvey) keyRow.style.display = "none"; // surveys have no answer key
          if (q.type === "multi") {
            keyRow.appendChild(h("label", "", "✔ Correct answers"));
            keyRow.appendChild(multiBoxes(q, style, multiSet(q.correctSet), (set) => { q.correctSet = set.length ? set : [0]; regrade(); rerender(); }));
            box.appendChild(keyRow);
            if (!isSurvey) {
              const pr = h("label", "mapping-row"); const pc = h("input"); pc.type = "checkbox"; pc.checked = q.partial === true;
              pc.addEventListener("change", () => { q.partial = pc.checked; regrade(); rerender(); });
              pr.append(pc, document.createTextNode(" Partial credit (right picks minus wrong picks, out of the number of right answers; otherwise all-or-nothing)"));
              box.appendChild(pr);
            }
          } else {
          keyRow.appendChild(h("label", "", "✔ Correct answer"));
          const sel = h("select"); keySel = sel;
          q.choices.forEach((c, ci) => {
            const o = h("option", "", answersOnly || !c ? optionLabel(style, ci) : `${optionLabel(style, ci)}: ${c}`);
            o.value = String(ci);
            if (ci === q.correct) o.selected = true;
            sel.appendChild(o);
          });
          sel.addEventListener("change", () => { q.correct = Number(sel.value); regrade(); });
          keyRow.appendChild(sel);
          box.appendChild(keyRow);
          }
        } else if (q.type === "para") {
          const lr = h("div", "mapping-row");
          lr.appendChild(h("label", "", "Writing lines when printed"));
          lr.appendChild(textInput(String(q.lines || 6), "", (v) => { q.lines = Math.max(1, Math.min(40, Math.round(Number(v) || 6))); rerender(); }, "point-value-input"));
          box.appendChild(lr);
          box.appendChild(h("p", "hint", isSurvey ? "Students type a paragraph in a text box. Surveys have no points." : "Students type a paragraph in a text box. It isn't marked automatically: open Results, switch to Edit mode and type the points (0 to this question's points) for each student."));
        } else if (isSurvey) {
          box.appendChild(h("p", "hint", "Students type their own answer. Surveys have no answer key and no points."));
        } else {
          if (q.accepted.length === 0) q.accepted.push("");
          q.accepted.forEach((a, ai) => {
            const arow = h("div", "mapping-row" + (ai === 0 ? " qz-keyrow" : " qz-opt-row"));
            arow.appendChild(h("label", "", ai === 0 ? "✔ Correct answer" : `Alternate answer ${ai}`));
            const inp = textInput(a, ai === 0 ? "e.g. 42" : "Another accepted answer", (v) => { q.accepted[ai] = v.trim(); regrade(); });
            inp.style.flex = "1";
            arow.appendChild(inp);
            if (q.accepted.length > 1) arow.appendChild(button("×", "btn btn-ghost btn-small", () => { q.accepted.splice(ai, 1); regrade(); rerender(); }));
            box.appendChild(arow);
          });
          box.appendChild(button("+ Add alternate answer", "btn btn-ghost btn-small", () => { q.accepted.push(""); rerender(); }));
          box.appendChild(h("p", "hint", "Case, spacing and full-width/half-width forms are ignored; numbers match as numbers (42 = 042)."));
        }
        foldable(row, qEd, Array.from(box.children).filter((c) => c !== row), `${testId}:q:${q.id}`, () => q.text);
        cur.appendChild(box);
        sec.notes.filter((x) => placedHere(x) && x.at === "after" && x.q === q.id).forEach(noteBox);
      });
      cur = iu || body;
      sec.notes.filter((x) => placedHere(x) && (x.at === "end" || ((x.at === "before" || x.at === "after") && !ids.has(x.q)))).forEach(noteBox);
      closeUnit();
      lateFold.forEach((f) => f());
      if (sec.questions.length === 0 && sec.notes.length === 0) body.appendChild(h("p", "hint", "No questions yet — use “+ Add” above."));
      collapsible(section, body, `${testId}:${sec.id}`);
      container.appendChild(section);
    });
    container.appendChild(button("+ Add Section", "btn btn-ghost", () => { ScoringModule.addQuizSection(quiz); rerender(); }));

  }

  // ---------- entry order, timestamps, combining ----------
  /** "Nov 5, 19:31:02" in the teacher's own time zone ("—" when the entry has no time). */
  function fmtTime(at) {
    const d = at ? new Date(at) : null;
    if (!d || isNaN(d)) return "—";
    return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }
  const timeOf = (s) => { const t = s && s.at ? Date.parse(s.at) : NaN; return isNaN(t) ? null : t; };
  /** One student's entries by time (entries with no time fall back to attempt number). */
  function byTime(a, b) {
    const ta = timeOf(a), tb = timeOf(b);
    return ta !== null && tb !== null && ta !== tb ? ta - tb : a.attempt - b.attempt;
  }
  /** Students A-Z, and each student's entries in time order. */
  function studentOrder(a, b) {
    return (a.name || a.sid).localeCompare(b.name || b.sid) || String(a.sid).localeCompare(String(b.sid)) || byTime(a, b);
  }
  const blankAnswer = (v) => v === undefined || v === null || String(v).trim() === "";

  /** Asks which answer to keep where two or more entries both answered the same question. Resolves to { questionId: entry } or null (cancelled). */
  function askConflicts(quiz, conflicts, name) {
    return new Promise((resolve) => {
      const overlay = h("div");
      overlay.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;";
      const box = h("div");
      box.style.cssText = "background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#ccc);border-radius:var(--radius,8px);max-width:760px;width:100%;max-height:85vh;overflow:auto;padding:16px;box-shadow:0 8px 30px rgba(0,0,0,.3);";
      box.appendChild(h("h3", "", `Both entries answered some questions (${name})`));
      box.appendChild(h("p", "hint", "Recommended: keep the first answer that was entered (the earliest time). Choose a different one for any question below."));
      const chosen = {};
      conflicts.forEach((c, ci) => {
        const fs = h("div", "category-manage-item");
        fs.style.cssText = "display:block;margin:8px 0;padding:8px;";
        fs.appendChild(h("strong", "", `Q${c.n}`));
        c.options.forEach((o, oi) => {
          const lab = h("label");
          lab.style.cssText = "display:flex;gap:8px;align-items:flex-start;margin:4px 0;cursor:pointer;";
          const r = h("input"); r.type = "radio"; r.name = `qz-conf-${ci}`; r.checked = oi === 0;
          chosen[c.q.id] = c.options[0].s;
          r.addEventListener("change", () => { chosen[c.q.id] = o.s; });
          const t = h("span", "", `${oi === 0 ? "★ First entered (recommended)" : "Later entry"} — attempt ${o.s.attempt}, ${fmtTime(o.s.at)}: ${o.text || "(blank)"}`);
          t.style.whiteSpace = "pre-wrap";
          lab.append(r, t);
          fs.appendChild(lab);
        });
        box.appendChild(fs);
      });
      const bar = h("div", "qz-actions");
      const done = (v) => { overlay.remove(); resolve(v); };
      bar.append(button("Combine entries", "btn btn-primary", () => done(chosen)), button("Cancel", "btn btn-ghost", () => done(null)));
      box.appendChild(bar);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
    });
  }

  /** Merges all of one student's entries into the earliest one. Needs, for every question, an answer in at most one entry (or you choose which to keep). */
  async function combineEntries(tool, container, test, quiz, sid, batch) {
    const list = quiz.submissions.filter((x) => x.sid === sid).sort(byTime);
    if (list.length < 2) return false;
    const name = list[0].name || sid;
    if (list.length > 2 && !batch && !confirm(`${name} has ${list.length} entries. Combining will merge ALL ${list.length} into the earliest one (attempt ${list[0].attempt}) and delete the others. Continue?`)) return;
    const qs = allQuestions(quiz).map((x) => x.q);
    const effs = list.map((s) => ScoringModule.quizEffectiveAnswers(s));
    const conflicts = [];
    const pick = {}; // question id -> entry whose answer is kept
    qs.forEach((q, qi) => {
      const filled = list.map((s, i) => ({ s, v: effs[i][q.id] })).filter((x) => !blankAnswer(x.v));
      if (filled.length === 0) return; // blank everywhere: stays blank
      pick[q.id] = filled[0].s; // earliest answered entry
      const distinct = new Set(filled.map((x) => String(x.v).trim()));
      if (filled.length >= 2 && distinct.size > 1) conflicts.push({ q, n: qi + 1, options: filled.map((x) => ({ s: x.s, text: optionText(quiz, q, x.v) })) });
    });
    if (conflicts.length) {
      const chosen = await askConflicts(quiz, conflicts, name);
      if (!chosen) return false;
      Object.assign(pick, chosen);
    }
    const base = list[0];
    base.overrides = base.overrides || {};
    base.marks = base.marks || {};
    qs.forEach((q) => {
      const src = pick[q.id];
      if (!src || src === base) return;
      base.overrides[q.id] = ScoringModule.quizEffectiveAnswers(src)[q.id]; // an edit, so Get Responses keeps it
      if (q.type === "para") {
        if (src.marks && src.marks[q.id] !== undefined) base.marks[q.id] = src.marks[q.id];
        else delete base.marks[q.id];
      }
    });
    base.combinedFrom = [...(base.combinedFrom || []), ...list.slice(1).map((x) => x.attempt)];
    let serverFailed = false;
    for (const other of list.slice(1)) {
      try { const r = await QuizForms.removeAttempt(tool.id, test.id, other); if (!r.serverCleared) serverFailed = true; }
      catch (e) { serverFailed = true; }
    }
    ScoringModule.regradeQuiz(tool.id, test.id);
    if (serverFailed && !batch) alert("Combined here. The server's copy of an old entry couldn't be removed; it won't come back when you Get Responses.");
    if (!batch) redraw(tool, container);
    return serverFailed ? "server" : true;
  }

  /** Every student with more than one entry, one after another; a dialog appears for each conflicting answer. */
  async function combineAllDuplicates(tool, container, test, quiz) {
    const count = new Map();
    viewSubs(quiz).forEach((x) => count.set(x.sid, (count.get(x.sid) || 0) + 1));
    const dupes = [...count.entries()].filter(([, n]) => n > 1);
    if (!dupes.length) { alert("No student has more than one entry."); return; }
    const big = dupes.filter(([, n]) => n > 2).length;
    if (!confirm(`${dupes.length} student${dupes.length === 1 ? " has" : "s have"} more than one entry${big ? ` (${big} with more than 2 — all of their entries will be merged into the earliest)` : ""}.\n\nCombine them all? Where two entries answered the same question differently, you'll be asked which answer to keep. Cancelling a dialog skips that student.`)) return;
    let done = 0, skipped = 0, serverFailed = false;
    for (const [sid] of dupes) {
      const r = await combineEntries(tool, container, test, quiz, sid, true);
      if (r) done++; else skipped++;
      if (r === "server") serverFailed = true;
    }
    ScoringModule.regradeQuiz(tool.id, test.id);
    alert(`Combined ${done} student${done === 1 ? "" : "s"}${skipped ? `; skipped ${skipped}` : ""}.${serverFailed ? " Some old server copies couldn't be removed; they won't come back when you Get Responses." : ""}`);
    redraw(tool, container);
  }

  /** The View / Edit switch at the top of the Results screen (Edit adds score editing, Combine and Delete). */
  function modeBar(tool, container, test, quiz) {
    const mode = resultMode.get(test.id) === "edit" ? "edit" : "view";
    const bar = h("div", "qz-actions");
    bar.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0;";
    bar.appendChild(h("strong", "", "Mode:"));
    [["view", "View"], ["edit", "Edit"]].forEach(([id, label]) => {
      bar.appendChild(button(label, id === mode ? "btn btn-primary btn-small" : "btn btn-ghost btn-small", () => { resultMode.set(test.id, id); redraw(tool, container); }));
    });
    if (mode === "edit") {
      const count = new Map();
      viewSubs(quiz).forEach((x) => count.set(x.sid, (count.get(x.sid) || 0) + 1));
      const n = [...count.values()].filter((c) => c > 1).length;
      const b = button(`Combine all duplicate entries${n ? ` (${n})` : ""}`, "btn btn-ghost btn-small", () => combineAllDuplicates(tool, container, test, quiz));
      b.disabled = n === 0;
      bar.appendChild(b);
    }
    return bar;
  }

  const manualOpen = new Set(); // "testId|sid" rows whose per-question choices are open
  /** Selective manual: one row under a student — each question, the student's mark on every form they used, and which form counts. */
  function manualRow(tool, container, testId, quiz, sid, mineAll, used, span) {
    const tr = h("tr", "qz-manual-row"), td = h("td"); td.colSpan = span; tr.appendChild(td);
    if (!used.length) { td.appendChild(h("p", "hint", "No answers yet.")); return tr; }
    const pick = quiz.manual[sid] || {}, def = pick.form || ScoringModule.quizModeForm(quiz);
    const fa = new Map(used.map((f) => [f.id, ScoringModule.quizFormAnswers(quiz, sid, f.id)]));
    const t = h("table", "qz-manual-table"), hr = h("tr");
    hr.appendChild(h("th", "", "Question")); used.forEach((f) => hr.appendChild(h("th", "", f.name))); t.appendChild(hr);
    let n = 0;
    (quiz.sections || []).forEach((sec) => (sec.questions || []).forEach((q) => {
      n++;
      const row = h("tr"); row.appendChild(h("td", "", `Q${n}`));
      const cur = (pick.q && pick.q[q.id]) || def;
      used.forEach((f) => {
        const e = fa.get(f.id), eff = e ? ScoringModule.quizEffectiveAnswers(e) : {};
        const v = eff[q.id], blank = v === undefined || v === null || v === "";
        const frac = blank ? null : ScoringModule.quizAnswerFraction(q, v, eff["#" + q.id]);
        const cell = h("td"); const lab = h("label", "qz-manual-pick");
        const rb = h("input"); rb.type = "radio"; rb.name = `qzm-${testId}-${sid}-${q.id}`; rb.checked = cur === f.id;
        rb.addEventListener("change", () => {
          const m = quiz.manual[sid] || (quiz.manual[sid] = {});
          if (!m.q) m.q = {};
          if (f.id === (m.form || ScoringModule.quizModeForm(quiz))) delete m.q[q.id]; else m.q[q.id] = f.id;
          if (!Object.keys(m.q).length) delete m.q;
          if (!m.form && !m.q) delete quiz.manual[sid];
          ScoringModule.regradeQuiz(tool.id, testId); flush(); redraw(tool, container);
        });
        lab.append(rb, h("span", blank ? "qz-m-blank" : frac === 1 ? "qz-m-ok" : frac > 0 ? "qz-m-part" : "qz-m-no", blank ? "·" : frac === 1 ? "●" : frac > 0 ? "◐" : "✕"));
        lab.title = blank ? "No answer on this form" : `Answer: ${givenText(quiz, q, v)}`;
        cell.appendChild(lab); row.appendChild(cell);
      });
      t.appendChild(row);
    }));
    td.appendChild(t);
    td.appendChild(h("p", "hint", "● correct ✕ incorrect · no answer. Pick the form each question's answer comes from; the rest use this student's form."));
    return tr;
  }

  /** The "Quiz stats" section: scores use each student's counted attempt (the quiz's best / latest / first rule). Returns { section, draw }. */
  function statsBox(quiz) {
    const { section, body } = makePresSection("Quiz stats");
    section.classList.add("qz-sec-review");
    const draw = () => {
      body.textContent = "";
      const total = ScoringModule.quizTotal(quiz);
      const qs = allQuestions(quiz).map((x) => x.q);
      const by = new Map();
      viewSubs(quiz).forEach((x) => { if (!by.has(x.sid)) by.set(x.sid, []); by.get(x.sid).push(x); });
      const rule = quiz.settings.attemptRule;
      const counted = [];
      by.forEach((list, sid) => { const r = ScoringModule.quizCounted(quiz, sid, list); if (r) counted.push({ x: r.entry, sc: r.score }); });
      if (!counted.length) { body.appendChild(h("p", "hint", "No scores yet.")); return; }
      const scores = counted.map((c) => c.sc).sort((a, b) => a - b);
      const n = scores.length;
      const sum = scores.reduce((a, b) => a + b, 0), mean = sum / n;
      const median = n % 2 ? scores[(n - 1) / 2] : (scores[n / 2 - 1] + scores[n / 2]) / 2;
      const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n);
      const f = (v) => String(Math.round(v * 100) / 100);
      const pct = (v) => (total ? ` (${Math.round((1000 * v) / total) / 10}%)` : "");
      const names = (pick) => counted.filter((c) => c.sc === pick).map((c) => c.x.name || c.x.sid).slice(0, 4).join(", ");
      const rows = [
        ["Students counted", String(n)],
        ["Total entries", `${viewSubs(quiz).length}${viewSubs(quiz).length > n ? ` (${viewSubs(quiz).length - n} extra)` : ""}`],
        ["Scoring mode", ScoringModule.quizMode(quiz) ? ScoringModule.quizModeLabel(quiz) : (rule === "latest" ? "Latest" : rule === "first" ? "First" : rule === "combined" ? "Combined (first answer to each question)" : "Best") + " attempt (earlier rule)" + (Object.keys(quiz.picks || {}).length ? ` · ${Object.keys(quiz.picks).length} chosen by hand` : "")],
        ["Maximum points", f(total)],
        ["High score", `${f(scores[n - 1])}${pct(scores[n - 1])} — ${names(scores[n - 1])}`],
        ["Low score", `${f(scores[0])}${pct(scores[0])} — ${names(scores[0])}`],
        ["Median", `${f(median)}${pct(median)}`],
        ["Average (mean)", `${f(mean)}${pct(mean)}`],
        ["Standard deviation", f(sd)],
        ["Range", f(scores[n - 1] - scores[0])],
      ];
      const ok = qs.map((q) => counted.filter((c) => { const e = ScoringModule.quizEffectiveAnswers(c.x); return ScoringModule.quizAnswerFraction(q, e[q.id], e["#" + q.id]) === 1; }).length);
      if (qs.length > 1) {
        const hard = ok.indexOf(Math.min(...ok)), easy = ok.indexOf(Math.max(...ok));
        rows.push(["Hardest question", `Q${hard + 1} — ${Math.round((100 * ok[hard]) / n)}% correct`], ["Easiest question", `Q${easy + 1} — ${Math.round((100 * ok[easy]) / n)}% correct`]);
      }
      const t = h("table", "roster-table");
      t.style.maxWidth = "640px";
      rows.forEach(([k, v]) => { const tr = h("tr"); const th = h("td", "", k); th.style.fontWeight = "700"; tr.append(th, h("td", "", v)); t.appendChild(tr); });
      body.appendChild(t);
    };
    return { section, draw };
  }

  // ---------- the review grid ----------
  function renderReview(tool, container, testId) {
    const test = ScoringModule.findTest(tool.id, testId);
    const quiz = ScoringModule.quizOf(tool.id, testId);
    const style = quiz.settings.labelStyle;
    container.innerHTML = "";
    const regrade = () => ScoringModule.regradeQuiz(tool.id, testId);

    container.appendChild(editorHeader(tool, container, test, quiz, "results"));
    container.appendChild(modeBar(tool, container, test, quiz));
    const { section, body } = makePresSection("Edit results   ● correct   ✕ incorrect");
    section.classList.add("qz-sec-review");
    container.appendChild(section);
    body.appendChild(h("p", "hint", "● green = correct, ✕ red = incorrect. Change any student's answer in its box, or fix an answer in the \"Answer key\" row — scores update instantly. Edited answers get a yellow outline and are kept when you Get Responses again."));

    if (viewSubs(quiz).length === 0) {
      body.appendChild(h("p", "hint", "No answers yet. Launch a QR form (Quiz information → QR forms), then use Get responses."));
      return;
    }
    const stats = statsBox(quiz);

    const qs = [];
    quiz.sections.forEach((s) => s.questions.forEach((q) => qs.push(q)));
    const total = ScoringModule.quizTotal(quiz);
    const wrap = h("div", "attendance-table-wrap");
    const table = h("table", "attendance-table qz-review");
    wrap.appendChild(table);
    body.appendChild(wrap);

    const thead = h("thead");
    const hr = h("tr");
    ["Student", "Attempt", "Time", "Score"].forEach((t) => hr.appendChild(h("th", "", t)));
    qs.forEach((q, i) => {
      const th = h("th");
      th.style.textAlign = "center";
      th.appendChild(h("div", "", `Q${i + 1}`));
      th.appendChild(h("div", "item-points-label", `${q.points} pt`));
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = h("tbody");
    table.appendChild(tbody);

    // answer key row
    const keyTr = h("tr", "qz-key");
    const keyLabel = h("td", "", "🔑 Answer key");
    keyLabel.style.fontWeight = "700";
    keyTr.appendChild(keyLabel);
    keyTr.appendChild(h("td"));
    keyTr.appendChild(h("td"));
    keyTr.appendChild(h("td"));
    qs.forEach((q) => {
      const td = h("td");
      if (q.type === "multi") {
        td.appendChild(multiBoxes(q, style, multiSet(q.correctSet), (set) => { q.correctSet = set.length ? set : [0]; regrade(); refresh(); }));
      } else if (q.type === "mc") {
        const sel = h("select");
        q.choices.forEach((c, ci) => {
          const o = h("option", "", optionLabel(style, ci));
          o.value = String(ci);
          if (ci === q.correct) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener("change", () => { q.correct = Number(sel.value); regrade(); refresh(); });
        td.appendChild(sel);
      } else if (q.type === "para") {
        td.appendChild(h("span", "hint", "marked by hand"));
      } else {
        const inp = h("input");
        inp.type = "text";
        inp.value = q.accepted.filter(Boolean).join(" | ");
        inp.title = "Correct answer; separate alternate answers with |";
        inp.style.minWidth = "7em";
        inp.addEventListener("change", () => {
          q.accepted = inp.value.split("|").map((s) => s.trim()).filter(Boolean);
          if (q.accepted.length === 0) q.accepted = [""];
          regrade();
          refresh();
        });
        td.appendChild(inp);
      }
      keyTr.appendChild(td);
    });
    tbody.appendChild(keyTr);

    // student rows
    const rows = [];
    let lastSid = null;
    let prevSid = null;
    const sorted = [...viewSubs(quiz)].sort(studentOrder);
    const entryCount = new Map();
    sorted.forEach((x) => entryCount.set(x.sid, (entryCount.get(x.sid) || 0) + 1));
    sorted.forEach((s) => {
      const tr = h("tr", s.sid !== lastSid ? "qz-newstudent" : "");
      lastSid = s.sid;
      const nameTd = studentNameCell(s);
      nameTd.appendChild(deleteAttemptBtn(tool, container, test, quiz, s));
      if (s.sid !== prevSid && entryCount.get(s.sid) > 1) {
        const cb = button(`Combine ${entryCount.get(s.sid)} entries`, "btn btn-ghost btn-small", () => combineEntries(tool, container, test, quiz, s.sid));
        cb.title = "Merge this student's entries into one. Works question by question; you choose which answer to keep if both entries answered the same question.";
        nameTd.appendChild(cb);
      }
      prevSid = s.sid;
      tr.appendChild(nameTd);
      const attTd = h("td", "", String(s.attempt));
      if (s.combinedFrom && s.combinedFrom.length) attTd.appendChild(h("div", "hint", `combined with ${s.combinedFrom.map((n) => "#" + n).join(", ")}`));
      tr.appendChild(attTd);
      const timeTd = h("td", "", fmtTime(s.at));
      timeTd.style.whiteSpace = "nowrap";
      tr.appendChild(timeTd);
      const scoreTd = h("td");
      scoreTd.style.fontWeight = "700";
      scoreTd.style.whiteSpace = "nowrap";
      tr.appendChild(scoreTd);

      const cells = [];
      qs.forEach((q) => {
        const td = h("td");
        const cell = h("div");
        cell.style.cssText = "display:flex;align-items:center;gap:6px;padding:2px 4px;";
        let ctl;
        const current = ScoringModule.quizEffectiveAnswers(s)[q.id];
        const setOverride = (val) => {
          const orig = s.answers[q.id];
          const same = String(orig === undefined || orig === null ? "" : orig) === String(val);
          if (same) delete s.overrides[q.id];
          else s.overrides[q.id] = val;
          regrade();
          refresh();
        };
        if (q.type === "multi") {
          ctl = multiBoxes(q, style, multiSet(current), (set) => setOverride(set.join(",")));
        } else if (q.type === "mc") {
          ctl = h("select");
          const blank = h("option", "", "—");
          blank.value = "";
          ctl.appendChild(blank);
          q.choices.forEach((c, ci) => {
            const o = h("option", "", optionLabel(style, ci));
            o.value = String(ci);
            ctl.appendChild(o);
          });
          ctl.value = current === undefined || current === null || current === "" ? "" : String(current);
          ctl.addEventListener("change", () => setOverride(ctl.value === "" ? "" : Number(ctl.value)));
        } else if (q.type === "para") {
          ctl = h("div");
          const txt = h("div", "", current === undefined || current === null || current === "" ? "(no answer)" : String(current));
          txt.style.cssText = "white-space:pre-wrap;max-width:26em;max-height:9em;overflow:auto;font-size:.9rem;";
          const pr = h("label", "hint", "pts ");
          const pin = h("input"); pin.type = "text"; pin.inputMode = "decimal"; pin.className = "point-value-input";
          const cur = s.marks[q.id];
          pin.value = cur === undefined || cur === null ? "" : String(cur);
          pin.addEventListener("change", () => {
            const v = pin.value.trim();
            if (v === "") delete s.marks[q.id];
            else s.marks[q.id] = Math.max(0, Math.min(q.points, Number(v) || 0));
            pin.value = s.marks[q.id] === undefined ? "" : String(s.marks[q.id]);
            regrade(); refresh();
          });
          pr.appendChild(pin); pr.append(" / " + q.points);
          ctl.append(txt, pr);
        } else {
          ctl = h("input");
          ctl.type = "text";
          ctl.value = current === undefined || current === null ? "" : String(current);
          ctl.style.minWidth = "6em";
          ctl.addEventListener("change", () => setOverride(ctl.value.trim()));
        }
        const mark = h("span");
        mark.style.cssText = "font-size:1.15rem;font-weight:700;min-width:1.2em;text-align:center;";
        cell.appendChild(ctl);
        cell.appendChild(mark);
        td.appendChild(cell);
        tr.appendChild(td);
        cells.push({ q, mark, cell, td });
      });
      tbody.appendChild(tr);
      rows.push({ s, cells, scoreTd });
    });

    // % correct footer
    const tfoot = h("tfoot");
    const ftr = h("tr");
    const fl = h("td", "attendance-footer-label", "% correct");
    ftr.appendChild(fl);
    ftr.appendChild(h("td"));
    ftr.appendChild(h("td"));
    ftr.appendChild(h("td"));
    if (multiForm) ftr.appendChild(h("td"));
    const pctCells = qs.map(() => { const td = h("td"); td.style.textAlign = "center"; ftr.appendChild(td); return td; });
    tfoot.appendChild(ftr);
    table.appendChild(tfoot);

    function refresh() {
      const correctCount = qs.map(() => 0);
      rows.forEach((r) => {
        const eff = ScoringModule.quizEffectiveAnswers(r.s);
        r.cells.forEach((c, i) => {
          const frac = ScoringModule.quizAnswerFraction(c.q, eff[c.q.id], eff["#" + c.q.id]);
          const ok = frac === 1, part = frac > 0 && frac < 1;
          if (ok) correctCount[i]++;
          c.td.className = ok ? "qz-ok" : "qz-bad";
          c.mark.textContent = ok ? "●" : part ? "◐" : "✕";
          c.mark.style.color = ok ? "#1e9e4a" : part ? "#d28a00" : "#d3302f";
          const edited = Object.prototype.hasOwnProperty.call(r.s.overrides, c.q.id);
          c.cell.style.outline = edited ? "2px solid #e0a800" : "none";
          c.cell.title = edited ? "Edited by you" : "";
        });
        r.scoreTd.textContent = `${ScoringModule.gradeQuizSubmission(quiz, eff)} / ${total}`;
      });
      pctCells.forEach((td, i) => { td.textContent = `${Math.round((100 * correctCount[i]) / rows.length)}%`; });
      stats.draw();
    }
    container.appendChild(stats.section);
    refresh();
  }

  // ---------- CSV export ----------
  const sortedSubs = (quiz) => [...viewSubs(quiz)].sort(studentOrder);
  const allQuestions = (quiz) => {
    const out = [];
    quiz.sections.forEach((sec) => sec.questions.forEach((q) => out.push({ q, sec })));
    return out;
  };
  const optionText = (quiz, q, ans) => {
    if (ans === undefined || ans === null || ans === "") return "";
    if (q.type === "multi") return multiSet(ans).map((i) => optionText(quiz, q, i)).join(", ");
    if (q.type !== "mc") return String(ans);
    const i = Number(ans);
    const label = optionLabel(quiz.settings.labelStyle, i);
    const t = quiz.kind === "answers" ? "" : (q.choices[i] || "");
    return t ? `${label}: ${t}` : label;
  };
  function csvCell(v) {
    let t = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t) && Number.isNaN(Number(t))) t = "'" + t; // stops spreadsheets from running typed text as a formula
    return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }
  let exportSink = null; // set by QuizExport so the same row builders can produce Excel files
  function downloadCsv(filename, rows) {
    if (exportSink) { exportSink(filename, rows); return; }
    rawCsv(filename, rows);
  }
  function rawCsv(filename, rows) {
    const text = "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"); // BOM so Excel reads Japanese correctly
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const safeName = (name, suffix) => `${String(name || "quiz").replace(/[\\/:*?"<>|]+/g, "_").trim() || "quiz"} - ${suffix}.csv`;
  const qHeader = (quiz, q, i) => (quiz.kind === "answers" || !q.text ? `Q${i + 1}` : `Q${i + 1}: ${q.text}`);

  /** One row per attempt: who, when, score (graded types), and each answer. */
  function exportResponses(test, quiz) {
    const qs = allQuestions(quiz);
    const graded = !isSurveyKind(quiz.kind);
    const head = ["Student", "School ID", "Attempt", "Submitted"];
    if (graded) head.push("Score", "Max score");
    head.push("Edited by teacher", ...qs.map((x, i) => qHeader(quiz, x.q, i)));
    const rows = [head];
    sortedSubs(quiz).forEach((s) => {
      const eff = ScoringModule.quizEffectiveAnswers(s);
      const edited = qs.map((x, i) => (Object.prototype.hasOwnProperty.call(s.overrides, x.q.id) ? `Q${i + 1}` : "")).filter(Boolean).join(" ");
      const row = [s.name || "", s.sid, s.attempt, s.at || ""];
      if (graded) row.push(ScoringModule.gradeQuizSubmission(quiz, eff), ScoringModule.quizTotal(quiz));
      row.push(edited, ...qs.map((x) => optionText(quiz, x.q, eff[x.q.id])));
      rows.push(row);
    });
    downloadCsv(safeName(test.name, "responses"), rows);
  }

  /** Graded types: points earned on each question for every attempt, and which attempt counts. */
  function exportScores(test, quiz) {
    const qs = allQuestions(quiz);
    const subs = sortedSubs(quiz);
    const totals = new Map(subs.map((s) => [s, ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(s))]));
    const counts = new Set();
    const bySid = new Map();
    subs.forEach((s) => { if (!bySid.has(s.sid)) bySid.set(s.sid, []); bySid.get(s.sid).push(s); });
    const combinedFor = new Set();
    bySid.forEach((list, sid) => {
      const r = ScoringModule.quizCounted(quiz, sid, list);
      if (!r) return;
      if (r.entry && (r.entry.combined || r.entry.manual || r.entry.compare || r.entry.average)) combinedFor.add(sid); else counts.add(r.entry);
    });
    const rows = [["Student", "School ID", "Attempt", ...qs.map((x, i) => `Q${i + 1} (${x.q.points} pt)`), "Total", "Max score", "Counts toward score"]];
    subs.forEach((s) => {
      const eff = ScoringModule.quizEffectiveAnswers(s);
      rows.push([s.name || "", s.sid, s.attempt, ...qs.map((x) => ScoringModule.gradeQuizQuestion(x.q, eff[x.q.id], eff["#" + x.q.id])), totals.get(s), ScoringModule.quizTotal(quiz), combinedFor.has(s.sid) ? "by scoring mode" : counts.has(s) ? "Yes" : ""]);
    });
    downloadCsv(safeName(test.name, "scores"), rows);
  }

  /** Tallies per question (long form): every option or distinct typed answer, how many chose it, and % (plus % correct for graded types). */
  function summaryTallies(quiz) {
    return allQuestions(quiz).map(({ q, sec }, i) => {
      const answers = viewSubs(quiz).map((s) => ScoringModule.quizEffectiveAnswers(s)[q.id]).map((a) => (a === undefined || a === null ? "" : a));
      const answered = answers.filter((a) => a !== "");
      const items = [];
      if (q.type === "multi") {
        q.choices.forEach((c, ci) => items.push({ label: optionText(quiz, q, ci), count: answered.filter((a) => multiSet(a).includes(ci)).length, correct: !isSurveyKind(quiz.kind) && multiSet(q.correctSet).includes(ci) }));
      } else if (q.type === "mc") {
        q.choices.forEach((c, ci) => items.push({ label: optionText(quiz, q, ci), count: answered.filter((a) => Number(a) === ci).length, correct: !isSurveyKind(quiz.kind) && ci === q.correct }));
      } else {
        const m = new Map();
        answered.forEach((a) => { const k = String(a).trim(); m.set(k, (m.get(k) || 0) + 1); });
        [...m.entries()].sort((a, b) => b[1] - a[1]).forEach(([label, count]) => items.push({ label, count, correct: !isSurveyKind(quiz.kind) && ScoringModule.quizAnswerCorrect(q, label) }));
      }
      return { n: i + 1, q, sec, total: answers.length, answered: answered.length, items };
    });
  }
  function exportSummary(test, quiz) {
    const graded = !isSurveyKind(quiz.kind);
    const rows = [["Question", "Section", "Question text", "Type", "Answer / option", "Count", "Percent of answers", ...(graded ? ["Correct answer"] : [])]];
    summaryTallies(quiz).forEach((t) => {
      const base = [`Q${t.n}`, t.sec.title || "", quiz.kind === "answers" ? "" : t.q.text, typeName(t.q)];
      if (t.items.length === 0) rows.push([...base, "(no answers)", 0, "", ...(graded ? [""] : [])]);
      t.items.forEach((it) => rows.push([...base, it.label, it.count, t.answered ? `${Math.round((1000 * it.count) / t.answered) / 10}%` : "", ...(graded ? [it.correct ? "Yes" : ""] : [])]));
      rows.push([...base, "(no answer)", t.total - t.answered, "", ...(graded ? [""] : [])]);
    });
    downloadCsv(safeName(test.name, "summary"), rows);
  }
  /** The questions and answer key (what is copied between lists; works for items with no answers). */
  function exportQuestions(test, quiz) {
    const rows = [["Section", "Q#", "Type", ...(quiz.kind === "answers" ? [] : ["Question text"]), ...(isSurveyKind(quiz.kind) ? [] : ["Points"]), "Options", ...(isSurveyKind(quiz.kind) ? [] : ["Correct answer", "Other accepted answers"])]];
    let n = 0;
    quiz.sections.forEach((sec) => (sec.questions || []).forEach((q) => {
      n++;
      const opts = isChoiceQ(q) ? q.choices.map((c, i) => `${optionLabel(quiz.settings.labelStyle, i)}${c && quiz.kind !== "answers" ? ": " + c : ""}`).join(" | ") : "";
      const correct = q.type === "multi" ? multiSet(q.correctSet).map((i) => optionLabel(quiz.settings.labelStyle, i)).join(", ") : q.type === "mc" ? optionLabel(quiz.settings.labelStyle, q.correct) : (q.accepted[0] || "");
      rows.push([sec.title || "", `Q${n}`, typeName(q), ...(quiz.kind === "answers" ? [] : [q.text || ""]), ...(isSurveyKind(quiz.kind) ? [] : [q.points]), opts, ...(isSurveyKind(quiz.kind) ? [] : [correct, q.type === "blank" ? q.accepted.slice(1).filter(Boolean).join(" | ") : ""])]);
    }));
    downloadCsv(safeName(test.name, "questions"), rows);
  }

  // ---------- quiz template: export a quiz's structure to CSV / Excel, or upload a filled-in sheet as a new quiz ----------
  // One row per element, in reading order. Column "Kind": QUIZ, SETTING, SECTION, INSTRUCTIONS, PARAGRAPH, TEXT, QUESTION (NOTE rows are comments).
  const SHEET_HEAD = ["Kind", "Text", "Type / value", "Points", "Correct answer", "Other accepted answers", "Number of options", "Lines", "Line below", "In paragraph", "Border", "Hide words"];
  const KIND_NAME = { standard: "Quiz", answers: "Answer Collection", survey: "Research Survey", formative: "Formative Survey" };
  const sheetNorm = (v) => String(v === undefined || v === null ? "" : v).trim();
  const yes = (v) => /^(y|yes|true|1|x|○|はい)$/i.test(sheetNorm(v));
  const sheetType = (s) => {
    s = sheetNorm(s).toLowerCase().replace(/[^a-z]/g, "");
    if (/^(mc|multiplechoice|choice|single)$/.test(s)) return "mc";
    if (/^(multi|multiple|multipleselect|select|checkbox)$/.test(s)) return "multi";
    if (/^(blank|fillintheblank|fill|shortanswer|text)$/.test(s)) return "blank";
    if (/^(para|paragraph|longanswer|long|essay)$/.test(s)) return "para";
    return "";
  };
  const sheetKind = (s) => { s = sheetNorm(s).toLowerCase(); return /formative/.test(s) ? "formative" : /answer/.test(s) ? "answers" : /survey|research/.test(s) ? "survey" : "standard"; };
  const guideRows = (width) => [
    "HOW THIS SHEET WORKS (delete these NOTE rows if you like; rows whose Kind is NOTE are ignored). One row per item, in the order they appear in the quiz.",
    "Kind: QUIZ (Text = name, Type / value = Quiz, Answer Collection, Research Survey or Formative Survey) · SETTING (Text = Option labels / Time limit (minutes) / Attempts per student, Type / value = the setting) · SECTION (Text = section title) · INSTRUCTIONS (a box that holds the questions after it) · PARAGRAPH (a reading text; questions marked In paragraph = yes belong to it) · TEXT (a plain text box) · QUESTION.",
    "Every question must sit under an INSTRUCTIONS row (leave its Text empty if you have no instructions); questions placed before any INSTRUCTIONS row get an empty one.",
    "QUESTION rows: Type / value = mc (multiple choice), multi (multiple select), blank (fill in the blank) or para (long answer). Points = the point value (leave empty on surveys).",
    "Correct answer: mc = the option's label (A, B, C… or 1, 2, 3) or its exact text; multi = several labels separated by commas (A, C); blank = the answer. Other accepted answers (blank only) = more accepted answers separated by |.",
    "Option 1, Option 2… = the answer choices (mc and multi). For an Answer Collection leave them empty and set Number of options. Lines = writing lines for a para question. Line below / Border / Hide words / In paragraph: type yes.",
  ].map((t) => { const r = ["NOTE", t]; while (r.length < width) r.push(""); return r; });
  function sheetRows(quiz, name) {
    const answers = quiz.kind === "answers", survey = isSurveyKind(quiz.kind);
    const style = quiz.settings.labelStyle;
    const empty = ScoringModule.quizQuestionCount(quiz) === 0;
    let nOpt = 4;
    if (!empty) quiz.sections.forEach((sec) => sec.questions.forEach((q) => { if (isChoiceQ(q)) nOpt = Math.max(nOpt, q.choices.length); }));
    const head = [...SHEET_HEAD, ...Array.from({ length: nOpt }, (_, i) => `Option ${i + 1}`)];
    const row = (...cells) => { const r = cells.map((c) => (c === undefined || c === null ? "" : c)); while (r.length < head.length) r.push(""); return r; };
    const rows = [...guideRows(head.length), head];
    const labelSample = (LABEL_STYLES.find(([id]) => id === style) || LABEL_STYLES[0])[1];
    rows.push(row("QUIZ", name || (empty ? "My new quiz" : ""), KIND_NAME[quiz.kind] || "Quiz"));
    rows.push(row("SETTING", "Option labels", labelSample), row("SETTING", "Time limit (minutes)", quiz.settings.timeLimit || 0), row("SETTING", "Attempts per student", quiz.settings.attemptsAllowed === undefined ? 1 : quiz.settings.attemptsAllowed));
    if (empty) { // example contents showing what goes where
      const pts = (v) => (survey ? "" : v);
      const ex = (txt, type, p, ok, more, nopt, ...opts) => row("QUESTION", answers ? "" : txt, type, pts(p), survey ? "" : ok, more, nopt, "", "", "", "", "", ...(answers ? [] : opts));
      rows.push(row("SECTION", "Section 1: Vocabulary"));
      rows.push(row("INSTRUCTIONS", answers ? "" : "Choose the best answer for each question."));
      rows.push(ex("Which word means “happy”?", "mc", 1, "B", "", 4, "sad", "glad", "angry", "tired"));
      rows.push(ex("Which of these are fruits? (select all)", "multi", 2, "A, C", "", 4, "apple", "carrot", "banana", "bread"));
      rows.push(row("INSTRUCTIONS", answers ? "" : "Write one word in each blank."));
      rows.push(ex("The opposite of “hot” is ____.", "blank", 1, "cold", "cool | chilly", ""));
      rows.push(row("QUESTION", answers ? "" : "Explain your answer in two or three sentences.", "para", survey ? "" : 5, "", "", "", 6, "yes", "", "", ""));
      if (!answers) {
        rows.push(row("SECTION", "Section 2: Reading"));
        rows.push(row("INSTRUCTIONS", "Read the passage and answer the questions."));
        rows.push(row("PARAGRAPH", "Paste the reading passage here."));
        rows.push(row("QUESTION", "What is the passage about?", "mc", pts(2), survey ? "" : "A", "", 3, "", "", "yes", "", "", "the weather", "a trip", "a meal"));
        rows.push(row("TEXT", "A plain text box (no question number). Type yes in Border to draw a box around it.", "", "", "", "", "", "", "", "", "yes"));
      }
      return rows;
    }
    quiz.sections.forEach((sec) => {
      rows.push(row("SECTION", sec.title || ""));
      QuizRich.flow(sec).forEach((it) => {
        if (it.note) {
          const nt = it.note;
          rows.push(row({ instructions: "INSTRUCTIONS", passage: "PARAGRAPH", text: "TEXT" }[nt.kind] || "TEXT", nt.text || "", "", "", "", "", "", "", "", "", nt.border ? "yes" : "", nt.hide ? "yes" : ""));
          return;
        }
        const q = it.q, choice = isChoiceQ(q);
        const correct = survey ? "" : q.type === "multi" ? multiSet(q.correctSet).map((i) => optionLabel(style, i)).join(", ") : q.type === "mc" ? optionLabel(style, q.correct) : (q.accepted && q.accepted[0]) || "";
        rows.push(row("QUESTION", answers ? "" : q.text || "", q.type, survey ? "" : q.points, correct, q.type === "blank" ? (q.accepted || []).slice(1).filter(Boolean).join(" | ") : "", choice ? q.choices.length : "", q.type === "para" ? q.lines || 6 : "", q.dividerAfter ? "yes" : "", q.group ? "yes" : "", "", "", ...(choice && !answers ? q.choices : [])));
      });
    });
    return rows;
  }
  const choiceIndexes = (ref, choices, style, many) => {
    const n = choices.length, out = [];
    const one = (t) => {
      t = sheetNorm(t); if (!t) return;
      let i = -1;
      for (let k = 0; k < n && i < 0; k++) if (optionLabel(style, k).toLowerCase() === t.toLowerCase()) i = k;
      if (i < 0) i = choices.findIndex((c) => sheetNorm(c).toLowerCase() === t.toLowerCase());
      if (i < 0 && /^[a-z]$/i.test(t)) i = t.toLowerCase().charCodeAt(0) - 97;
      if (i < 0 && /^\d+$/.test(t)) i = Number(t) - 1;
      if (i >= 0 && i < n && !out.includes(i)) out.push(i);
    };
    if (many) sheetNorm(ref).split(/[,;|、\n]+/).forEach(one); else one(ref);
    return out.sort((a, b) => a - b);
  };
  /** Turns the rows of a filled-in sheet into { name, kind, settings, sections, warnings }. Throws a plain-English Error if it can't be read. */
  function parseSheet(rows) {
    const warnings = [];
    const hi = rows.findIndex((r) => sheetNorm(r[0]).toLowerCase() === "kind");
    if (hi < 0) throw new Error("couldn't find the header row (its first cell must say “Kind”). Use “Download as sheet” (or “Example sheet” in Class Material → Quizzes) to get a sheet with the right layout.");
    const head = rows[hi].map(sheetNorm), col = (re) => head.findIndex((x) => re.test(x));
    const C = { text: col(/^text$/i), type: col(/^type/i), pts: col(/^points?$/i), ok: col(/^correct/i), more: col(/^other/i), nopt: col(/^number of options/i), lines: col(/^lines?$/i), line: col(/^line below/i), grp: col(/^in paragraph/i), border: col(/^border/i), hide: col(/^hide/i) };
    const optCols = []; head.forEach((x, i) => { const m = /^option\s*(\d+)$/i.exec(x); if (m) optCols.push([Number(m[1]), i]); }); optCols.sort((a, b) => a[0] - b[0]);
    const cell = (r, i) => (i >= 0 ? sheetNorm(r[i]) : "");
    const out = { name: "", kind: "standard", settings: { labelStyle: "upper", defaultOptions: 4, timeLimit: 0, attemptsAllowed: 1, attemptRule: "best" }, sections: [], warnings };
    let sec = null, group = null, total = 0;
    const needSection = () => { if (!sec) { sec = { id: newId("sec"), title: "Section 1", questions: [], notes: [] }; out.sections.push(sec); } return sec; };
    for (let ri = hi + 1; ri < rows.length; ri++) {
      const r = rows[ri], at = `Row ${ri + 1}`, kind = sheetNorm(r[0]).toUpperCase();
      if (!kind || kind === "NOTE") continue;
      const text = cell(r, C.text), tv = cell(r, C.type);
      if (kind === "QUIZ") { out.name = text; if (tv) out.kind = sheetKind(tv); }
      else if (kind === "SETTING") {
        const k = text.toLowerCase();
        if (/option label/.test(k)) { const hit = LABEL_STYLES.find(([id, lab]) => id === tv || lab.replace(/\s/g, "") === tv.replace(/\s/g, "") || lab.split(",")[0].trim() === tv.split(",")[0].trim()); if (hit) out.settings.labelStyle = hit[0]; else if (tv) warnings.push(`${at}: option labels “${tv}” not recognised (using A, B, C).`); }
        else if (/time/.test(k)) out.settings.timeLimit = Math.max(0, Number(tv) || 0);
        else if (/attempt/.test(k)) out.settings.attemptsAllowed = Math.max(0, Math.round(Number(tv) || 0));
        else warnings.push(`${at}: unknown setting “${text}” ignored.`);
      } else if (kind === "SECTION") { sec = { id: newId("sec"), title: text, questions: [], notes: [] }; out.sections.push(sec); group = null; }
      else if (kind === "INSTRUCTIONS" || kind === "PARAGRAPH" || kind === "TEXT") {
        const s = needSection(), last = s.questions[s.questions.length - 1];
        const note = { id: newId("n"), text, rich: "", kind: kind === "INSTRUCTIONS" ? "instructions" : kind === "PARAGRAPH" ? "passage" : "text", at: last ? "after" : "start", q: last ? last.id : "" };
        if (yes(r[C.hide])) note.hide = true;
        if (note.kind === "text" && yes(r[C.border])) note.border = true;
        s.notes.push(note); group = kind === "PARAGRAPH" ? note.id : null;
      } else if (kind === "QUESTION") {
        const type = sheetType(tv);
        if (!type) { warnings.push(`${at}: question type “${tv}” not recognised (use mc, multi, blank or para) — row skipped.`); continue; }
        if (++total > MAX_QUESTIONS) throw new Error(`a quiz can have at most ${MAX_QUESTIONS} questions.`);
        const s = needSection(), answersKind = out.kind === "answers", survey = isSurveyKind(out.kind);
        const q = { id: newId("q"), type, text: answersKind ? "" : text, points: survey ? 0 : (cell(r, C.pts) === "" ? 1 : Math.max(0, Number(cell(r, C.pts)) || 0)), choices: [], correct: 0, accepted: type === "blank" ? [""] : [] };
        if (type === "mc" || type === "multi") {
          let opts = optCols.map(([, i]) => cell(r, i)); while (opts.length && !opts[opts.length - 1]) opts.pop();
          let n = opts.length; const want = Number(cell(r, C.nopt)); if (want >= 2 && want > n) n = want;
          if (n < 2) n = Math.max(2, out.settings.defaultOptions);
          if (n > MAX_OPTIONS) { warnings.push(`${at}: more than ${MAX_OPTIONS} options; extra ones dropped.`); n = MAX_OPTIONS; }
          q.choices = Array.from({ length: n }, (_, i) => (answersKind ? "" : opts[i] || ""));
          const ok = cell(r, C.ok), idx = choiceIndexes(ok, q.choices, out.settings.labelStyle, type === "multi");
          if (type === "mc") q.correct = idx.length ? idx[0] : 0; else { q.correctSet = idx.length ? idx : [0]; q.partial = false; }
          if (ok && !idx.length && !survey) warnings.push(`${at}: correct answer “${ok}” doesn't match an option (first option used).`);
        } else if (type === "blank") q.accepted = [cell(r, C.ok), ...cell(r, C.more).split("|").map((x) => x.trim()).filter(Boolean)];
        else q.lines = Math.max(1, Math.min(40, Math.round(Number(cell(r, C.lines))) || 6));
        if (yes(r[C.line])) q.dividerAfter = true;
        if (yes(r[C.grp])) { if (group) q.group = group; else warnings.push(`${at}: “In paragraph” but no PARAGRAPH row above — ignored.`); }
        s.questions.push(q);
      } else warnings.push(`${at}: unknown kind “${sheetNorm(r[0])}” ignored.`);
    }
    if (!total) throw new Error("the sheet has no QUESTION rows.");
    out.sections.forEach((s) => { if (window.QuizRich && QuizRich.ensureUnits) QuizRich.ensureUnits(s); });
    return out;
  }
  /** CSV (UTF-8 or Excel's Shift-JIS) or Excel file -> array of rows. */
  async function readSheetFile(file) {
    if (!window.XLSX) throw new Error("the spreadsheet reader isn't loaded.");
    const buf = await file.arrayBuffer();
    let wb;
    if (/\.csv$/i.test(file.name)) {
      let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder("shift_jis").decode(buf); }
      wb = XLSX.read(t.replace(/^﻿/, ""), { type: "string" });
    } else wb = XLSX.read(buf, { type: "array" });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
  }
  function pickSheet(onRows) {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,.xlsx,.xls"; inp.style.display = "none";
    inp.addEventListener("change", async () => {
      const f = inp.files[0]; inp.remove(); if (!f) return;
      try { onRows(parseSheet(await readSheetFile(f)), f); } catch (e) { alert(`Couldn't read that file: ${e.message}`); }
    });
    document.body.appendChild(inp); inp.click();
  }
  const sheetSummary = (p) => `Created “${p.name}” with ${p.sections.reduce((a, s) => a + s.questions.length, 0)} question(s) in ${p.sections.length} section(s).` + (p.warnings.length ? `\n\nCheck these:\n• ${p.warnings.slice(0, 12).join("\n• ")}${p.warnings.length > 12 ? `\n• …and ${p.warnings.length - 12} more` : ""}` : "");
  function exampleDownload(kind) {
    const quiz = { kind, settings: { labelStyle: "upper", defaultOptions: 4, timeLimit: 0, attemptsAllowed: 1 }, sections: [{ id: "s", title: "", questions: [], notes: [] }] };
    rawCsv(`quiz sheet - ${KIND_NAME[kind] || "Quiz"}.csv`, sheetRows(quiz, ""));
  }
  window.QuizSheet = { rows: sheetRows, parse: parseSheet, pick: pickSheet, summary: sheetSummary, example: exampleDownload, download: (name, rows, fmt) => window.QuizExport.download(name, rows, fmt) };
  function exportTemplate(test, quiz) { downloadCsv(safeName(test.name, "template"), sheetRows(quiz, test.name)); }

  /** Used by the QTS Bank: CSV / Excel menu entries for one item. isLib = a list item (no students' answers). */
  window.QuizExport = {
    /** "Download as sheet": the quiz laid out for Excel (a template to fill in and upload). */
    template(test) { const copy = JSON.parse(JSON.stringify(test)); const quiz = ScoringModule.normalizeQuiz(copy); if (quiz) exportTemplate(copy, quiz); },
    download(name, rows, fmt) {
      const base = String(name || "export").replace(/[\\/:*?"<>|]+/g, "_").trim() || "export";
      if (fmt === "xlsx" && window.XLSX) {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
        XLSX.writeFile(wb, `${base.replace(/\.csv$/i, "")}.xlsx`);
      } else {
        rawCsv(/\.csv$/i.test(base) ? base : `${base}.csv`, rows);
      }
    },
    items(test, isLib) {
      const copy = JSON.parse(JSON.stringify(test));
      const quiz = ScoringModule.normalizeQuiz(copy);
      if (!quiz) return [];
      const kinds = [["Questions & answer key", exportQuestions], ["Quiz template (to fill in and upload)", exportTemplate]];
      if (!isLib) {
        kinds.unshift(["Responses (one row per attempt)", exportResponses]);
        if (!isSurveyKind(quiz.kind)) kinds.push(["Scores per question", exportScores]);
        kinds.push(["Question summary", exportSummary]);
      }
      const out = [];
      kinds.forEach(([label, fn]) => ["csv", "xlsx"].forEach((fmt) => out.push({
        label: `${fmt === "csv" ? "CSV" : "Excel"}: ${label}`,
        onClick: () => {
          exportSink = (filename, rows) => window.QuizExport.download(filename, rows, fmt);
          try { fn(copy, quiz); } finally { exportSink = null; }
        },
      })));
      return out;
    },
  };

  function exportItems(test, quiz) {
    const items = [{ label: "Responses (one row per attempt)", onClick: () => exportResponses(test, quiz) }];
    if (!isSurveyKind(quiz.kind)) items.push({ label: "Scores per question", onClick: () => exportScores(test, quiz) });
    items.push({ label: "Question summary (counts per option)", onClick: () => exportSummary(test, quiz) });
    return items;
  }

  // ---------- Formative Surveys: every launch is a "run"; saved runs are compared side by side ----------
  /** Moves the current answers into a saved run (named "Run N"), leaving the survey ready for a fresh run. Returns true if anything was saved. */
  function archiveRun(quiz) {
    if (!quiz.submissions || !quiz.submissions.length) return false;
    if (!Array.isArray(quiz.runs)) quiz.runs = [];
    const latest = quiz.submissions.reduce((a, s) => (s.at && s.at > a ? s.at : a), "");
    quiz.runs.push({ id: newId("run"), name: `Run ${quiz.runs.length + 1}`, at: latest || new Date().toISOString(), submissions: JSON.parse(JSON.stringify(quiz.submissions)) });
    quiz.submissions = [];
    return true;
  }
  const latestPerStudent = (subs) => {
    const m = new Map();
    (subs || []).forEach((s) => { const o = m.get(s.sid); if (!o || (Number(s.attempt) || 1) >= (Number(o.attempt) || 1)) m.set(s.sid, s); });
    return [...m.values()];
  };
  /** The saved runs plus the current one (if it has answers), each as { name, at, subs, current }. */
  function formativeRuns(quiz) {
    const runs = (quiz.runs || []).map((r) => ({ id: r.id, name: r.name, at: r.at, subs: latestPerStudent(r.submissions), current: false }));
    if (quiz.submissions.length) {
      const latest = quiz.submissions.reduce((a, s) => (s.at && s.at > a ? s.at : a), "");
      runs.push({ id: "current", name: quiz.token ? "Current run (QR open)" : "Current run", at: latest, subs: latestPerStudent(quiz.submissions), current: true });
    }
    return runs;
  }
  function renderFormativeRuns(body, tool, container, test, quiz) {
    const rerender = () => redraw(tool, container);
    body.appendChild(h("h4", "", "Runs"));
    body.appendChild(h("p", "hint", "Each time you launch a new QR code, the earlier answers are saved as a run. Compare runs below to see what changed. The current run is saved automatically when you launch the next QR code, or now with the button."));
    const bar = h("div", "qz-actions");
    bar.appendChild(button("Save current answers as a run", "btn btn-primary btn-small", () => {
      if (quiz.token) { alert("Close the QR code first (Quiz information → QR forms → Close QR), so no more answers arrive."); return; }
      if (!quiz.submissions.length) { alert("There are no current answers to save."); return; }
      archiveRun(quiz); rerender();
    }));
    body.appendChild(bar);
    const runs = formativeRuns(quiz);
    if (!runs.length) { body.appendChild(h("p", "hint", "No runs yet.")); return runs; }
    const tbl = h("table", "source-grid qts-grid");
    const hr = h("tr"); ["Run", "Date", "Responses", ""].forEach((t) => hr.appendChild(h("th", "nosort", t)));
    const th = h("thead"); th.appendChild(hr); tbl.appendChild(th);
    const tb = h("tbody"); tbl.appendChild(tb);
    runs.forEach((r) => {
      const tr = h("tr");
      const nameTd = h("td");
      if (r.current) nameTd.textContent = r.name;
      else nameTd.appendChild(textInput(r.name, "", (v) => { const run = quiz.runs.find((x) => x.id === r.id); if (run) run.name = v.trim() || run.name; rerender(); }));
      tr.append(nameTd, h("td", "", r.at ? String(r.at).slice(0, 10) : "—"), h("td", "", String(r.subs.length)));
      const act = h("td");
      if (!r.current) act.appendChild(button("Delete", "btn btn-ghost btn-small", () => { if (!confirm(`Delete "${r.name}" and its ${r.subs.length} response(s)?`)) return; quiz.runs = quiz.runs.filter((x) => x.id !== r.id); rerender(); }));
      tr.appendChild(act); tb.appendChild(tr);
    });
    const wrap = h("div", "qts-wrap"); wrap.appendChild(tbl); body.appendChild(wrap);

    body.appendChild(h("h4", "", "Comparison across runs"));
    body.appendChild(h("p", "hint", "Percentages are of the students who answered each question in that run. “Average choice” is the mean option number (1 = first option), handy for scales like 1–5."));
    allQuestions(quiz).forEach(({ q }, i) => {
      const box = h("div", "category-manage-item"); box.style.marginBottom = "12px";
      box.appendChild(h("strong", "", `Q${i + 1}${q.text ? ": " + q.text : ""}`));
      const t = h("table", "source-grid qts-grid");
      const head = h("tr"); head.appendChild(h("th", "nosort", isChoiceQ(q) ? "Option" : "")); runs.forEach((r) => head.appendChild(h("th", "nosort", r.name)));
      const thd = h("thead"); thd.appendChild(head); t.appendChild(thd);
      const tbd = h("tbody"); t.appendChild(tbd);
      const per = runs.map((r) => {
        const vals = r.subs.map((s) => ScoringModule.quizEffectiveAnswers(s)[q.id]).filter((a) => a !== undefined && a !== null && a !== "");
        return { vals, n: vals.length };
      });
      if (isChoiceQ(q)) {
        q.choices.forEach((c, ci) => {
          const tr = h("tr"); tr.appendChild(h("td", "", optionText(quiz, q, ci) || `Option ${ci + 1}`));
          per.forEach((p) => { const k = p.vals.filter((a) => (q.type === "multi" ? multiSet(a).includes(ci) : Number(a) === ci)).length; tr.appendChild(h("td", "qts-n", p.n ? `${Math.round((k / p.n) * 100)}% (${k})` : "—")); });
          tbd.appendChild(tr);
        });
        if (q.type === "mc") {
          const avg = h("tr"); avg.appendChild(h("td", "", "Average choice"));
          per.forEach((p) => avg.appendChild(h("td", "qts-n", p.n ? (p.vals.reduce((a, v) => a + Number(v) + 1, 0) / p.n).toFixed(2) : "—")));
          tbd.appendChild(avg);
        }
      }
      const cnt = h("tr"); cnt.appendChild(h("td", "", "Answered"));
      per.forEach((p) => cnt.appendChild(h("td", "qts-n", String(p.n))));
      tbd.appendChild(cnt);
      const wr = h("div", "qts-wrap"); wr.appendChild(t); box.appendChild(wr); body.appendChild(box);
    });
    return runs;
  }

  // ---------- the survey results view: answers per student + a summary of every question ----------
  function renderSurveyResults(tool, container, test, quiz) {
    container.innerHTML = "";
    container.appendChild(editorHeader(tool, container, test, quiz, "results"));
    const { section, body } = makePresSection(quiz.kind === "formative" ? "Formative Survey results" : "Research Survey results");
    section.classList.add("qz-sec-review");
    container.appendChild(section);
    if (quiz.kind === "formative") renderFormativeRuns(body, tool, container, test, quiz);
    if (viewSubs(quiz).length === 0) {
      body.appendChild(h("p", "hint", "No answers yet. Launch a QR form (Quiz information → QR forms), then use Get responses."));
      return;
    }
    const bar = h("div", "qz-actions");
    exportItems(test, quiz).forEach((it) => bar.appendChild(button(`Export CSV: ${it.label}`, "btn btn-ghost btn-small", it.onClick)));
    body.appendChild(bar);

    // summary
    body.appendChild(h("h4", "", `${quiz.kind === "formative" ? "Current run — summary" : "Summary"} (${viewSubs(quiz).length} response${viewSubs(quiz).length === 1 ? "" : "s"})`));
    summaryTallies(quiz).forEach((t) => {
      const box = h("div", "category-manage-item");
      box.style.marginBottom = "10px";
      box.appendChild(h("strong", "", `Q${t.n}${quiz.kind !== "answers" && t.q.text ? ": " + t.q.text : ""}`));
      const tbl = h("table", "roster-table");
      tbl.style.maxWidth = "560px";
      t.items.slice(0, 60).forEach((it) => {
        const tr = h("tr");
        tr.appendChild(h("td", "", it.label || "(blank)"));
        const cnt = h("td", "", String(it.count));
        cnt.style.textAlign = "right";
        const pct = h("td");
        pct.style.width = "200px";
        const frac = t.answered ? it.count / t.answered : 0;
        const barEl = h("div");
        barEl.style.cssText = `height:14px;border-radius:7px;background:#0f7d73;width:${Math.round(frac * 100)}%;min-width:${it.count ? 3 : 0}px;`;
        barEl.title = `${Math.round(frac * 100)}%`;
        pct.appendChild(barEl);
        tr.append(cnt, pct, h("td", "", `${Math.round(frac * 100)}%`));
        tbl.appendChild(tr);
      });
      if (t.items.length === 0) tbl.appendChild(h("tr")).appendChild(h("td", "hint", "No answers."));
      box.appendChild(tbl);
      if (t.total - t.answered > 0) box.appendChild(h("p", "hint", `${t.total - t.answered} left blank.`));
      body.appendChild(box);
    });

    // every answer, per student
    body.appendChild(h("h4", "", "Every response"));
    const qs = allQuestions(quiz);
    const wrap = h("div", "attendance-table-wrap");
    const table = h("table", "attendance-table");
    const thead = h("thead");
    const hr = h("tr");
    ["Student", "Attempt", ...qs.map((x, i) => `Q${i + 1}`)].forEach((t) => hr.appendChild(h("th", "", t)));
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = h("tbody");
    sortedSubs(quiz).forEach((s) => {
      const eff = ScoringModule.quizEffectiveAnswers(s);
      const tr = h("tr");
      const nameTd = studentNameCell(s);
      nameTd.appendChild(deleteAttemptBtn(tool, container, test, quiz, s));
      tr.append(nameTd, h("td", "", String(s.attempt)));
      qs.forEach((x) => tr.appendChild(h("td", "", optionText(quiz, x.q, eff[x.q.id]))));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    body.appendChild(wrap);
  }

  // ---------- the results view: a read-only grid of ● / ✕ ----------
  const resultSort = new Map(); // testId -> { key: "name"|"attempt"|"time"|"score"|"q:<n>", dir: 1|-1 } (this visit only)
  /** The roster's class number and pronunciation for a School ID (matched the same way answers are matched). */
  function rosterInfo(sid) {
    const k = String(sid == null ? "" : sid).trim();
    const st = k ? (RosterModule.students || []).find((x) => String(x.schoolId == null ? "" : x.schoolId).trim() === k) : null;
    return st ? { num: st.classNumber, pron: st.pronunciation || "" } : null;
  }
  /** A results row's student cell: #class number and name, the pronunciation under it, then the School ID. */
  function studentNameCell(s) {
    const td = h("td", "qz-stu");
    const info = rosterInfo(s.sid);
    const top = h("div", "qz-stu-top");
    if (info && info.num != null && info.num !== "") top.appendChild(h("span", "qz-stu-num", `#${info.num}`));
    top.appendChild(h("span", "qz-stu-name", s.name || "(not on roster)"));
    td.appendChild(top);
    if (info && info.pron) td.appendChild(h("div", "qz-stu-pron", info.pron));
    td.appendChild(h("div", "hint", s.sid));
    return td;
  }

  function renderResults(tool, container, testId) {
    const test = ScoringModule.findTest(tool.id, testId);
    const quiz = ScoringModule.quizOf(tool.id, testId);
    if (isSurveyKind(quiz.kind)) return renderSurveyResults(tool, container, test, quiz);
    if (resultMode.get(testId) === "edit") return renderReview(tool, container, testId);
    const style = quiz.settings.labelStyle;
    container.innerHTML = "";
    container.appendChild(editorHeader(tool, container, test, quiz, "results"));
    container.appendChild(modeBar(tool, container, test, quiz));

    if (!document.getElementById("qz-style2")) {
      const st = document.createElement("style");
      st.id = "qz-style2";
      st.textContent = `
        .qz-res td.qz-mark { text-align: center; font-size: 1.6rem; font-weight: 800; line-height: 1; padding: 6px 12px; }
        .qz-res .qz-yes { color: #1e9e4a; } .qz-res .qz-no { color: #d3302f; }
        .qz-res thead th { text-align: center; }
        .qz-res tr.qz-newstudent td { border-top: 3px solid var(--ink-soft); }
        .qz-res tfoot td { background: #0f7d73 !important; color: #fff !important; font-weight: 700; text-align: center; }
      `;
      document.head.appendChild(st);
    }

    const { section, body } = makePresSection("Results   ● correct   ✕ incorrect");
    section.classList.add("qz-sec-review");
    container.appendChild(section);

    if (viewSubs(quiz).length === 0) {
      body.appendChild(h("p", "hint", "No answers yet. Launch a QR form (Quiz information → QR forms), then use Get responses."));
      return;
    }
    body.appendChild(h("p", "hint", "Click a column heading (Student, Attempt, Time, Score or a question) to sort. Hover over a symbol to see the student's answer. To change an answer, fix the answer key or combine entries, switch to Edit mode above."));

    const total = ScoringModule.quizTotal(quiz);
    const colors = ["#1f6fb5", "#2e8b57", "#b8860b", "#a23b72"];
    const qs = [];
    const several = new Map(); viewSubs(quiz).forEach((x) => several.set(x.sid, (several.get(x.sid) || 0) + 1));
    if (quiz.forms.length > 1 || [...several.values()].some((n) => n > 1) || (ScoringModule.quizMode(quiz) || {}).type === "manual") { // one row per student, one column per form, and what counts
      const shownForms = quiz.forms.filter((f) => viewSubs(quiz).some((x) => x.form === f.id));
      const graded = !isSurveyKind(quiz.kind);
      body.appendChild(h("h4", "", "By student — all forms"));
      const modeNow = ScoringModule.quizMode(quiz);
      const modeHint = !graded ? "" : modeNow
        ? ` Scoring mode: ${ScoringModule.quizModeLabel(quiz)} (change it in QR Form Details).${modeNow.type === "manual" ? " “Counts”: the form each student's score uses; “Per question” picks a form for single questions." : ""}`
        : " “Counts” is the score that goes to Main Scores: the quiz's rule, “Combined” (each question's first answer across the student's attempts; later attempts only fill blanks), or one attempt you choose.";
      body.appendChild(h("p", "hint", `Each student's score(s) on every form (several attempts are separated by “·”). Forms marked “not counted” are in grey.${modeHint} The full answers are in the table below.`));
      const w0 = h("div", "attendance-table-wrap"), t0 = h("table", "attendance-table qz-bystudent");
      const hr = h("tr"); hr.appendChild(h("th", "", "Student")); shownForms.forEach((f) => hr.appendChild(h("th", "", f.name + (f.counts === false ? " (not counted)" : ""))));
      if (graded) { hr.appendChild(h("th", "", "Counts")); hr.appendChild(h("th", "", "Score")); const ch = h("th", "", "Change"); ch.title = "Latest attempt's score minus the first attempt's (in the order they were made)"; hr.appendChild(ch); }
      const th0 = h("thead"); th0.appendChild(hr); t0.appendChild(th0);
      const tb0 = h("tbody"), byS = new Map();
      viewSubs(quiz).forEach((x) => { if (!byS.has(x.sid)) byS.set(x.sid, []); byS.get(x.sid).push(x); });
      [...byS.values()].sort((a, b) => studentOrder(a[0], b[0])).forEach((list) => {
        const tr = h("tr"), nt = studentNameCell(list[0]); tr.appendChild(nt);
        shownForms.forEach((f) => {
          const mine = list.filter((x) => x.form === f.id).sort((a, b) => (a.attempt - b.attempt));
          const td = h("td", "", mine.length ? mine.map((x) => String(ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(x)))).join(" · ") + ` / ${total}` : "—");
          td.style.cssText = "white-space:nowrap;text-align:center;" + (f.counts === false ? "opacity:.5;" : "");
          tr.appendChild(td);
        });
        let extra = null; // Selective manual: the per-question row under the student
        if (graded) {
          const sid = list[0].sid;
          const mineAll = quiz.submissions.filter((x) => x.sid === sid);
          const mode = ScoringModule.quizMode(quiz);
          const pc = h("td");
          if (!mode) { // earlier rule: per-student pick of an attempt
            const countedList = mineAll.filter((x) => { const f = quiz.forms.find((y) => y.id === x.form); return !f || f.counts !== false; });
            const sel = h("select", "qz-pick");
            const ruleName = { best: "Best", latest: "Latest", first: "First", combined: "Combined" }[quiz.settings.attemptRule] || "Best";
            const opt = (v, t) => { const o = h("option", "", t); o.value = v; sel.appendChild(o); };
            opt("", `Rule (${ruleName})`);
            if (countedList.length > 1) opt("combined", "Combined");
            countedList.slice().sort((a, b) => ScoringModule.quizByTime(a, b)).forEach((x) => {
              const fn = (quiz.forms.find((y) => y.id === x.form) || {}).name || "Form";
              opt(ScoringModule.quizAttemptKey(x), `${fn} #${x.attempt}: ${ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(x))}`);
            });
            sel.value = (quiz.picks && quiz.picks[sid]) || "";
            if (sel.value !== ((quiz.picks && quiz.picks[sid]) || "")) sel.value = "";
            sel.addEventListener("change", () => { if (sel.value) quiz.picks[sid] = sel.value; else delete quiz.picks[sid]; ScoringModule.regradeQuiz(tool.id, testId); flush(); redraw(tool, container); });
            pc.appendChild(sel);
          } else if (mode.type === "manual") { // a form for this student, and per question if wanted
            const pick = quiz.manual[sid] || {}, def = ScoringModule.quizModeForm(quiz);
            const sel = h("select", "qz-pick");
            const used = quiz.forms.filter((f) => mineAll.some((x) => x.form === f.id));
            [["", `Default (${(quiz.forms.find((f) => f.id === def) || {}).name || "—"})`], ...used.map((f) => [f.id, f.name])].forEach(([v, t]) => { const o = h("option", "", t); o.value = v; sel.appendChild(o); });
            sel.value = pick.form && used.some((f) => f.id === pick.form) ? pick.form : "";
            sel.title = "Which form's answers this student's score uses";
            sel.addEventListener("change", () => {
              const m = quiz.manual[sid] || (quiz.manual[sid] = {});
              if (sel.value) m.form = sel.value; else delete m.form;
              if (!m.form && !(m.q && Object.keys(m.q).length)) delete quiz.manual[sid];
              ScoringModule.regradeQuiz(tool.id, testId); flush(); redraw(tool, container);
            });
            const nq = pick.q ? Object.keys(pick.q).length : 0;
            const open = manualOpen.has(`${testId}|${sid}`);
            const pq = button(`${open ? "▾" : "▸"} Per question${nq ? ` (${nq})` : ""}`, "btn btn-ghost btn-small", () => { const k = `${testId}|${sid}`; if (manualOpen.has(k)) manualOpen.delete(k); else manualOpen.add(k); redraw(tool, container); });
            pq.title = "Choose a form for single questions";
            const box = h("div", "qz-manual-cell"); box.append(sel, pq); pc.appendChild(box);
            if (open) extra = manualRow(tool, container, testId, quiz, sid, mineAll, used, shownForms.length + 4);
          } else {
            pc.appendChild(h("span", "hint", ScoringModule.QUIZ_MODE_NAMES[mode.type]));
          }
          tr.appendChild(pc);
          const r = ScoringModule.quizCounted(quiz, sid, mineAll);
          const sc = h("td", "qz-counted-score", r ? `${r.score} / ${total}` : "—");
          sc.style.cssText = "white-space:nowrap;text-align:center;font-weight:700;";
          if (r && r.entry && r.entry.compare) sc.title = `${r.entry.compare.from} ${Math.round(r.entry.compare.pre * 100)}% → ${r.entry.compare.to} ${Math.round(r.entry.compare.post * 100)}%: ${Math.round(r.entry.compare.pct * 100)}%`;
          else if (r && r.entry && r.entry.average) sc.title = `Average of ${r.entry.average.n} form(s) (${r.entry.average.taken} taken)`;
          else if (r && r.entry && r.entry.combined) sc.title = `First answer to each question, from ${r.entry.parts} attempts`;
          else if (!r) sc.title = "No score in this mode";
          const inTime = mineAll.slice().sort((a, b) => ScoringModule.quizByTime(a, b)).map((x) => ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(x)));
          const d = inTime.length > 1 ? Math.round((inTime[inTime.length - 1] - inTime[0]) * 100) / 100 : null;
          const changeCell = h("td", `qz-change${d > 0 ? " up" : d < 0 ? " down" : ""}`, d === null ? "—" : d > 0 ? `+${d}` : d < 0 ? `−${Math.abs(d)}` : "0");
          changeCell.title = d === null ? "Only one attempt" : `First attempt ${inTime[0]} → latest ${inTime[inTime.length - 1]} (of ${total})`;
          changeCell.style.cssText = "white-space:nowrap;text-align:center;";
          tr.appendChild(sc);
          tr.appendChild(changeCell);
        }
        tb0.appendChild(tr);
        if (extra) tb0.appendChild(extra);
      });
      t0.appendChild(tb0); w0.appendChild(t0); body.appendChild(w0);
      body.appendChild(h("h4", "", "All answers"));
    }
    const wrap = h("div", "attendance-table-wrap");
    const table = h("table", "attendance-table qz-res");
    wrap.appendChild(table);
    body.appendChild(wrap);

    const thead = h("thead");
    const r1 = h("tr");
    const r2row = h("tr");
    const sort = resultSort.get(testId) || { key: "name", dir: 1 };
    const sortable = (th, key, label) => {
      th.style.cursor = "pointer";
      th.title = "Click to sort; click again to reverse";
      th.textContent = label + (sort.key === key ? (sort.dir === 1 ? " ▲" : " ▼") : "");
      th.addEventListener("click", () => {
        resultSort.set(testId, { key, dir: sort.key === key ? -sort.dir : 1 });
        redraw(tool, container);
      });
    };
    const multiForm = quiz.forms.length > 1;
    const formName = (x) => { const f = quiz.forms.find((y) => y.id === x.form); return f ? f.name : ""; };
    [["name", "Student"], ...(multiForm ? [["form", "Form"]] : []), ["attempt", "Attempt"], ["time", "Time"], ["score", "Score"]].forEach(([key, label]) => {
      const th = h("th");
      th.rowSpan = 2;
      if (key === "name") {
        // Student: sort by name, class number or pronunciation (click again to reverse)
        th.appendChild(h("div", "", "Student"));
        const opts = h("div", "qz-stu-sorts");
        [["name", "Name"], ["classnum", "Class #"], ["pron", "Pronunciation"]].forEach(([k, l]) => {
          const b = h("button", `qz-stu-sort${sort.key === k ? " on" : ""}`, l + (sort.key === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""));
          b.type = "button"; b.title = `Sort by ${l.toLowerCase()}; click again to reverse`;
          b.addEventListener("click", () => { resultSort.set(testId, { key: k, dir: sort.key === k ? -sort.dir : 1 }); redraw(tool, container); });
          opts.appendChild(b);
        });
        th.appendChild(opts);
      } else sortable(th, key, label);
      r1.appendChild(th);
    });
    let num = 0;
    quiz.sections.forEach((sec, si) => {
      if (sec.questions.length === 0) return;
      const th = h("th", "", sec.title || `Section ${si + 1}`);
      th.colSpan = sec.questions.length;
      th.style.cssText = `background:${colors[si % 4]};color:#fff;`;
      r1.appendChild(th);
      sec.questions.forEach((q) => {
        num++;
        qs.push(q);
        const qth = h("th");
        const qlab = h("div");
        sortable(qlab, "q:" + (num - 1), `Q${num}`);
        qth.style.cursor = "pointer";
        qth.title = "Click to sort by this question (correct answers first, then click again for incorrect first)";
        qth.addEventListener("click", () => qlab.click());
        qlab.addEventListener("click", (e) => e.stopPropagation());
        qth.appendChild(qlab);
        qth.appendChild(h("div", "item-points-label", `${q.points} pt`));
        r2row.appendChild(qth);
      });
    });
    thead.append(r1, r2row);
    table.appendChild(thead);

    const answerText = (q, ans) => {
      if (ans === undefined || ans === null || ans === "") return "(no answer)";
      return q.type === "multi" ? multiSet(ans).map((i) => optionLabel(style, i)).join(", ") : q.type === "mc" ? optionLabel(style, Number(ans)) : String(ans);
    };

    const tbody = h("tbody");
    const correctCount = qs.map(() => 0);
    let lastSid = null;
    const scoreOf = new Map(viewSubs(quiz).map((x) => [x, ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(x))]));
    const sortValue = (x) => {
      if (sort.key === "attempt") return x.attempt;
      if (sort.key === "time") { const t = timeOf(x); return t === null ? 0 : t; }
      if (sort.key === "score") return scoreOf.get(x);
      if (sort.key.startsWith("q:")) {
        const q = qs[Number(sort.key.slice(2))];
        const e = ScoringModule.quizEffectiveAnswers(x);
        return q ? ScoringModule.quizAnswerFraction(q, e[q.id], e["#" + q.id]) : 0;
      }
      return 0;
    };
    const infoOf = new Map();
    const info = (x) => { if (!infoOf.has(x.sid)) infoOf.set(x.sid, rosterInfo(x.sid) || {}); return infoOf.get(x.sid); };
    const numOf = (x) => { const n = Number(info(x).num); return Number.isFinite(n) && info(x).num !== "" && info(x).num != null ? n : Infinity; };
    const ordered = [...viewSubs(quiz)].sort((a, b) => {
      if (sort.key === "name") return sort.dir * studentOrder(a, b);
      if (sort.key === "classnum") { const na = numOf(a), nb = numOf(b); return na === nb ? studentOrder(a, b) : na === Infinity ? 1 : nb === Infinity ? -1 : sort.dir * (na - nb); }
      if (sort.key === "pron") {
        const pa = info(a).pron || "", pb = info(b).pron || "";
        if (!pa || !pb) return pa === pb ? studentOrder(a, b) : pa ? -1 : 1; // students without a pronunciation go last
        return sort.dir * (pa.localeCompare(pb, "ja") || studentOrder(a, b));
      }
      if (sort.key === "form") return sort.dir * (formName(a).localeCompare(formName(b)) || studentOrder(a, b));
      // other columns: larger-first when sorted "▲" for score/questions is unnatural, so ▲ = smallest first, except questions (▲ = correct first)
      const d = sortValue(a) - sortValue(b);
      const flip = sort.key.startsWith("q:") ? -1 : 1;
      return d ? sort.dir * flip * d : studentOrder(a, b);
    });
    ordered.forEach((s) => {
      const eff = ScoringModule.quizEffectiveAnswers(s);
      const tr = h("tr", s.sid !== lastSid ? "qz-newstudent" : "");
      lastSid = s.sid;
      const nameTd = studentNameCell(s);
      nameTd.appendChild(deleteAttemptBtn(tool, container, test, quiz, s));
      tr.appendChild(nameTd);
      if (multiForm) { const ft = h("td", "", formName(s)); ft.style.whiteSpace = "nowrap"; if (!((quiz.forms.find((y) => y.id === s.form) || {}).counts !== false)) { ft.title = "This form is not counting toward scores"; ft.textContent += " (not counted)"; } tr.appendChild(ft); }
      tr.appendChild(h("td", "", String(s.attempt)));
      const timeTd = h("td", "", fmtTime(s.at));
      timeTd.style.whiteSpace = "nowrap";
      tr.appendChild(timeTd);
      const score = h("td", "", `${scoreOf.get(s)} / ${total}`);
      score.style.cssText = "font-weight:700;white-space:nowrap;";
      tr.appendChild(score);
      qs.forEach((q, i) => {
        const ok = ScoringModule.quizAnswerFraction(q, eff[q.id], eff["#" + q.id]) === 1;
        if (ok) correctCount[i]++;
        const td = h("td", "qz-mark " + (ok ? "qz-yes" : "qz-no"), ok ? "●" : "✕");
        td.title = answerText(q, eff[q.id]);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const tfoot = h("tfoot");
    const ftr = h("tr");
    const fl = h("td", "", "% correct");
    fl.style.textAlign = "left";
    ftr.appendChild(fl);
    ftr.appendChild(h("td"));
    ftr.appendChild(h("td"));
    ftr.appendChild(h("td"));
    const count = viewSubs(quiz).length;
    qs.forEach((q, i) => ftr.appendChild(h("td", "", `${Math.round((100 * correctCount[i]) / count)}%`)));
    tfoot.appendChild(ftr);
    table.appendChild(tfoot);
    if (!hosted(container)) container.appendChild(sendScoresBox(tool, test, quiz)); // (in Class Material: Print / email scores is in the quiz's Results section)
    const stats = statsBox(quiz);
    container.appendChild(stats.section);
    stats.draw();
  }

  // ---------- sending one student's score: print it or email it as a PDF ----------
  // Uses the attempt that counts (the quiz's best / latest / first rule, counted forms only),
  // the same score that goes to Main Scores. Options and wording are kept on the quiz tool
  // (tool.scoreSend), so they apply to every quiz in this course.
  const SEND_SUBJECT = "{course}: {quiz} score";
  const SEND_MESSAGE = "Hello {name},\n\nAttached is your score for {quiz} in {course}.\n";
  function sendSettings(tool) {
    if (!tool.scoreSend || typeof tool.scoreSend !== "object") tool.scoreSend = {};
    const c = tool.scoreSend;
    if (typeof c.perQuestion !== "boolean") c.perQuestion = true;
    if (typeof c.showKey !== "boolean") c.showKey = false;
    if (typeof c.subject !== "string") c.subject = "";
    if (typeof c.message !== "string") c.message = "";
    return c;
  }
  /** The roster student for a School ID (or null). */
  function rosterStudent(sid) {
    const k = String(sid == null ? "" : sid).trim();
    return k ? (RosterModule.students || []).find((x) => String(x.schoolId == null ? "" : x.schoolId).trim() === k) || null : null;
  }
  /** The entry that counts for a student, by the quiz's attempt rule; entries on forms that don't count are used only when nothing else exists. */
  function countedEntry(quiz, sid) {
    const all = quiz.submissions.filter((x) => x.sid === sid);
    const counted = all.filter((x) => { const f = quiz.forms.find((y) => y.id === x.form); return !f || f.counts !== false; });
    const r = ScoringModule.quizCounted(quiz, sid, counted.length ? counted : all);
    return r ? { ...r.entry, _score: r.score } : null;
  }
  /** Everyone who answered, in class-number order: [{ sid, name, student, entry }]. */
  function sendList(quiz) {
    const seen = new Map();
    quiz.submissions.forEach((x) => { if (!seen.has(x.sid)) seen.set(x.sid, x); });
    const num = (st) => { const n = Number(st && st.classNumber); return st && st.classNumber !== "" && st.classNumber != null && Number.isFinite(n) ? n : Infinity; };
    return [...seen.values()].map((x) => {
      const student = rosterStudent(x.sid);
      return { sid: x.sid, name: (student && student.name) || x.name || x.sid, student, entry: countedEntry(quiz, x.sid) };
    }).filter((p) => p.entry).sort((a, b) => (num(a.student) - num(b.student)) || a.name.localeCompare(b.name));
  }
  const clip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  function choiceText(quiz, q, i) {
    const lab = optionLabel(quiz.settings.labelStyle, i), txt = q.choices && q.choices[i] ? clip(q.choices[i], 60) : "";
    return txt ? `${lab}. ${txt}` : lab;
  }
  function givenText(quiz, q, ans) {
    if (ans === undefined || ans === null || ans === "" || (Array.isArray(ans) && !ans.length)) return "(no answer)";
    if (q.type === "multi") return multiSet(ans).map((i) => choiceText(quiz, q, i)).join(", ");
    if (q.type === "mc") return choiceText(quiz, q, Number(ans));
    return clip(ans, 160);
  }
  function keyText(quiz, q) {
    if (q.type === "para") return "(marked by the teacher)";
    if (q.type === "multi") return multiSet(q.correctSet).map((i) => choiceText(quiz, q, i)).join(", ");
    if (q.type === "mc") return choiceText(quiz, q, q.correct);
    return (q.accepted || []).filter(Boolean).join(" / ");
  }
  /** One student's printable score page (same look as the report card). */
  function buildScoreSheet(tool, test, quiz, person) {
    const cfg = sendSettings(tool);
    const course = CoursesModule.find(RosterModule.currentCourseId);
    const eff = ScoringModule.quizEffectiveAnswers(person.entry);
    const total = ScoringModule.quizTotal(quiz);
    const score = person.entry._score != null ? person.entry._score : ScoringModule.gradeQuizSubmission(quiz, eff);
    const sheet = h("div", "report-sheet qz-score-sheet");
    sheet.appendChild(h("p", "report-sheet-course", course ? course.name : ""));
    sheet.appendChild(h("h2", "", test.name || "Quiz"));
    const st = person.student;
    sheet.appendChild(h("p", "qz-score-who", `${st && st.classNumber ? `#${st.classNumber} ` : ""}${person.name}`));
    const form = person.entry.compare ? `${person.entry.compare.from} → ${person.entry.compare.to}` : person.entry.average ? `average of ${person.entry.average.n} forms` : person.entry.manual ? "chosen answers" : person.entry.combined ? `combined from ${person.entry.parts} attempts` : quiz.forms.length > 1 ? (quiz.forms.find((f) => f.id === person.entry.form) || {}).name : "";
    sheet.appendChild(h("p", "report-sheet-sub", [st && st.pronunciation, person.sid, form, person.entry.at ? fmtTime(person.entry.at) : ""].filter(Boolean).join(" · ")));
    const pct = total > 0 ? Math.round((1000 * score) / total) / 10 : null;
    sheet.appendChild(h("div", "qz-score-big", `Score: ${score} / ${total}${pct === null ? "" : `  (${pct}%)`}`));
    if (cfg.perQuestion) {
      const table = h("table", "report-sheet-table qz-score-table");
      const hr = h("tr");
      ["", "Question", "Your answer", ...(cfg.showKey ? ["Correct answer"] : []), "Points"].forEach((t) => hr.appendChild(h("th", "", t)));
      const thead = h("thead"); thead.appendChild(hr); table.appendChild(thead);
      const tbody = h("tbody");
      let n = 0;
      quiz.sections.forEach((sec, si) => {
        if (!sec.questions.length) return;
        if (quiz.sections.filter((x) => x.questions.length).length > 1) {
          const sr = h("tr", "qz-score-sec"); const td = h("td", "", sec.title || `Section ${si + 1}`); td.colSpan = cfg.showKey ? 5 : 4; sr.appendChild(td); tbody.appendChild(sr);
        }
        sec.questions.forEach((q) => {
          n++;
          const frac = ScoringModule.quizAnswerFraction(q, eff[q.id], eff["#" + q.id]);
          const got = ScoringModule.gradeQuizQuestion(q, eff[q.id], eff["#" + q.id]);
          const tr = h("tr");
          tr.appendChild(h("td", "qz-score-mark " + (frac === 1 ? "qz-yes" : frac > 0 ? "qz-part" : "qz-no"), frac === 1 ? "●" : frac > 0 ? "◐" : "✕"));
          tr.appendChild(h("td", "", quiz.kind === "answers" || !q.text ? `Q${n}` : `Q${n}. ${clip(q.text, 90)}`));
          tr.appendChild(h("td", "", givenText(quiz, q, eff[q.id])));
          if (cfg.showKey) tr.appendChild(h("td", "", keyText(quiz, q)));
          tr.appendChild(h("td", "report-sheet-score-col", `${got} / ${q.points}`));
          tbody.appendChild(tr);
        });
      });
      table.appendChild(tbody);
      sheet.appendChild(table);
    }
    return sheet;
  }
  function printScores(tool, test, quiz, people) {
    const area = document.getElementById("print-area");
    area.innerHTML = "";
    people.forEach((p, i) => {
      const sheet = buildScoreSheet(tool, test, quiz, p);
      if (i < people.length - 1) sheet.classList.add("report-sheet-page-break");
      area.appendChild(sheet);
    });
    document.body.classList.add("qz-printing-scores"); // portrait pages (the seating chart prints landscape)
    const course = CoursesModule.find(RosterModule.currentCourseId);
    const done = () => { document.body.classList.remove("qz-printing-scores"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    printSeatingChart([course && course.name, test.name].filter(Boolean).join(" — "));
  }
  async function emailScores(tool, test, quiz, people, testAddress, status) {
    if (typeof html2canvas === "undefined" || !window.jspdf) { status.textContent = "The PDF tools didn't load — check your internet connection and reload the page."; return; }
    const cfg = sendSettings(tool);
    const course = CoursesModule.find(RosterModule.currentCourseId);
    const courseName = course ? course.name : "";
    const addr = (p) => (p.student && /@/.test(p.student.email || "") ? p.student.email.trim() : "");
    let jobs = people.map((p) => ({ p, to: addr(p) }));
    const skipped = jobs.filter((j) => !j.to).map((j) => j.p.name);
    const testTo = String(testAddress || "").trim();
    if (testTo) jobs = jobs.slice(0, 1).map((j) => ({ ...j, to: testTo, isTest: true }));
    else jobs = jobs.filter((j) => j.to);
    if (!jobs.length) { status.textContent = skipped.length ? `No email address on the Roster for: ${skipped.join(", ")}.` : "There is nobody to send to."; return; }
    const ask = testTo ? `Send ONE test email (${jobs[0].p.name}'s score) to ${testTo}?`
      : `Send ${jobs.length} email(s), each with that student's ${test.name || "quiz"} score as a PDF, to ${jobs.length === 1 ? jobs[0].to : "these students"}?` + (skipped.length ? `\n\nNo email address on the Roster, so skipped: ${skipped.join(", ")}.` : "");
    if (!confirm(ask)) return;
    try { status.textContent = "Signing in to Google…"; await storage.getAccessToken(); }
    catch (err) { status.textContent = `Couldn't sign in to Google (${err.message}). Allow pop-ups for this site and try again.`; return; }
    const stage = h("div"); stage.id = "ggo-pdf-stage"; stage.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff;";
    document.body.appendChild(stage);
    const failures = []; let sent = 0;
    const fill = (t, p) => fillEmailTemplate(t, { name: p.name, group: "", report: "Quiz score", project: "", course: courseName }).replaceAll("{quiz}", test.name || "Quiz");
    try {
      for (const j of jobs) {
        status.textContent = `Sending ${sent + failures.length + 1} of ${jobs.length}…`;
        try {
          const wrapper = h("div"); wrapper.style.cssText = "width:185mm;padding:7mm;box-sizing:border-box;background:#fff;color:#000;";
          wrapper.appendChild(buildScoreSheet(tool, test, quiz, j.p));
          const pdfBytes = await renderElementToPdfBytes(wrapper, stage);
          const safe = (t) => String(t || "").replace(/[\\/:*?"<>|]/g, "").trim();
          await sendGmailMessage(buildPdfEmailMessage({
            to: j.to,
            subject: (j.isTest ? "[TEST] " : "") + fill(cfg.subject.trim() || SEND_SUBJECT, j.p),
            body: fill(cfg.message.trim() ? cfg.message : SEND_MESSAGE, j.p),
            filename: `${[safe(courseName), safe(test.name), safe(j.p.name)].filter(Boolean).join(" ")}.pdf`,
            pdfBytes,
          }));
          sent++;
        } catch (err) {
          failures.push(`${j.p.name}: ${err.message}`);
          if (/allowed this app to send email/.test(err.message)) break;
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    } finally { stage.remove(); }
    status.textContent = `Sent ${sent} email(s)` + (testTo ? " (test)" : "") + (skipped.length && !testTo ? `; skipped (no email address): ${skipped.join(", ")}` : "") + (failures.length ? `. Problems: ${failures.join(" | ")}` : ".");
  }
  /** The "Send scores" section under the results: print or email one student's score, or everyone's. */
  function sendScoresBox(tool, test, quiz) {
    const cfg = sendSettings(tool);
    const { section, body } = makePresSection("Send scores");
    section.classList.add("qz-sec-review", "qz-send");
    const people = sendList(quiz);
    body.appendChild(h("p", "hint", "Print a student's score or email it to them as a PDF (through your Google account; they need an email address on the Roster). Uses the attempt that counts toward Main Scores."));
    const row = (labelText, control) => { const r = h("div", "mapping-row"); r.append(h("label", "", labelText), control); body.appendChild(r); return r; };
    const pick = h("select");
    people.forEach((p) => { const o = h("option", "", `${p.student && p.student.classNumber ? `#${p.student.classNumber} ` : ""}${p.name}${p.student && /@/.test(p.student.email || "") ? "" : "  (no email)"}`); o.value = p.sid; pick.appendChild(o); });
    row("Student", pick);
    const opts = h("div", "qz-send-opts");
    [["perQuestion", "List each question (their answer and points)"], ["showKey", "Show the correct answers"]].forEach(([k, l]) => {
      const lab = h("label", "item-checkbox-label"); const cb = h("input"); cb.type = "checkbox"; cb.checked = cfg[k];
      cb.addEventListener("change", () => { cfg[k] = cb.checked; keyLab.style.opacity = cfg.perQuestion ? "" : ".5"; });
      lab.append(cb, document.createTextNode(" " + l)); opts.appendChild(lab);
    });
    const keyLab = opts.children[1]; keyLab.style.opacity = cfg.perQuestion ? "" : ".5";
    body.appendChild(opts);
    const subj = h("input"); subj.type = "text"; subj.placeholder = SEND_SUBJECT; subj.value = cfg.subject; subj.addEventListener("input", () => { cfg.subject = subj.value; });
    row("Email subject", subj);
    const msg = h("textarea"); msg.rows = 3; msg.placeholder = SEND_MESSAGE; msg.value = cfg.message; msg.addEventListener("input", () => { cfg.message = msg.value; });
    row("Email message", msg);
    body.appendChild(h("p", "hint", "{name}, {quiz} and {course} are filled in for each student. Leave blank for the standard wording. These settings apply to every quiz in this course."));
    const testIn = h("input"); testIn.type = "text"; testIn.placeholder = "your own address — sends ONE test email only";
    row("Test address", testIn);
    const status = h("p", "result");
    const bar = h("div", "panel-toolbar-buttons");
    const one = () => people.filter((p) => p.sid === pick.value);
    const busy = async (fn) => { const all = bar.querySelectorAll("button"); all.forEach((b) => (b.disabled = true)); try { await fn(); } catch (err) { status.textContent = `Couldn't send: ${err.message}`; } all.forEach((b) => (b.disabled = false)); };
    bar.append(
      button("Print This Student", "btn btn-ghost btn-small", () => printScores(tool, test, quiz, one())),
      button("Print All", "btn btn-ghost btn-small", () => printScores(tool, test, quiz, people)),
      button("Email This Student", "btn btn-ghost btn-small", () => busy(() => emailScores(tool, test, quiz, one(), testIn.value, status))),
      button("Email All", "btn btn-primary btn-small", () => busy(() => emailScores(tool, test, quiz, people, testIn.value, status))),
    );
    body.append(bar, status);
    return section;
  }

  // ---------- dropdown menus ----------
  let openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.list.remove();
    openMenu.btn.setAttribute("aria-expanded", "false");
    openMenu = null;
  }
  document.addEventListener("click", (e) => { if (openMenu && !openMenu.list.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
  // a menu shown inside a pad (Class Material → Quizzes) scrolls with it, so scrolling doesn't close it
  const closeFloating = () => { if (openMenu && openMenu.list.classList.contains("cmq-inline-menu")) return; closeMenu(); };
  window.addEventListener("resize", closeFloating);
  window.addEventListener("scroll", closeFloating, true);
  /** A button that opens a small menu; items = [{ label, onClick }]. The menu floats above the page so tables never clip it. */
  function menuButton(label, accent, items) {
    const btn = h("button", "btn btn-ghost btn-small qz-menu-btn", `${label} ▾`);
    btn.type = "button";
    btn.style.setProperty("--qz-menu-c", accent);
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (openMenu && openMenu.btn === btn) { closeMenu(); return; }
      closeMenu();
      const list = h("div", "qz-menu-list");
      list.setAttribute("role", "menu");
      list.style.setProperty("--qz-menu-c", accent);
      items.forEach((it) => {
        if (it === "-") { list.appendChild(h("hr")); return; }
        if (it.heading) { const hd = h("div", "hint", it.heading); hd.style.cssText = "padding:4px 10px 0;font-size:.75rem;font-weight:700;"; list.appendChild(hd); return; }
        const b = h("button", "btn btn-ghost btn-small qz-menu-item", it.label);
        b.type = "button";
        b.setAttribute("role", "menuitem");
        b.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenu(); it.onClick(); });
        list.appendChild(b);
      });
      document.body.appendChild(list);
      const r = btn.getBoundingClientRect();
      const below = r.bottom + 4;
      list.style.top = `${below + list.offsetHeight > window.innerHeight ? Math.max(8, r.top - list.offsetHeight - 4) : below}px`;
      list.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - list.offsetWidth - 8))}px`;
      btn.setAttribute("aria-expanded", "true");
      openMenu = { list, btn };
    });
    return btn;
  }

  // ---------- one combined section: the bank's own view + quiz buttons ----------
  function mergeBankView(tool, container) {
    const rerender = () => redraw(tool, container);
    const tests = ScoringModule.testBankTests(tool.id);
    const { section, body } = makePresSection("Tests & Quizzes");
    section.classList.add("qz-sec-list");
    Array.from(container.children).forEach((k) => body.appendChild(k)); // hint, toolbar, import panel, table
    container.appendChild(section);

    const hint = body.querySelector("p.hint");
    if (hint) hint.textContent = "Upload a CSV or Excel file of scores, or manage the quizzes, answer collections and surveys of this course (new ones are made in Class Material → Quizzes). Collect answers from students' phones by QR code. Everything listed here can be used in Main Scores (Sources) and Progress Tracker columns.";

    const create = (kind, label) => () => {
      const count = tests.filter((t) => t.quiz).length + 1;
      const name = prompt(`${label} name:`, `${label} ${count}`);
      if (name === null) return;
      try {
        const t = ScoringModule.addQuizTest(tool.id, name, kind);
        editing.set(tool.id, t.id);
        viewOf.set(tool.id, "build");
      } catch (err) { alert(err.message); return; }
      rerender();
    };
    const upload = () => QuizSheet.pick((p, f) => {
      try {
        const t = ScoringModule.addQuizTest(tool.id, p.name || f.name.replace(/\.[^.]+$/, ""), p.kind);
        Object.assign(t.quiz.settings, p.settings); t.quiz.sections = p.sections;
        ScoringModule.normalizeQuiz(t); ScoringModule.regradeQuiz(tool.id, t.id);
        editing.set(tool.id, t.id); viewOf.set(tool.id, "build");
        alert(QuizSheet.summary({ ...p, name: t.name }));
      } catch (err) { alert(`Couldn't make the quiz: ${err.message}`); return; }
      rerender();
    });
    // Quizzes are made in Class Material → Quizzes; this tool only manages them (and feeds Main Scores).
    const btns = body.querySelector(".panel-toolbar-buttons");
    if (btns) btns.appendChild(button("Open Quizzes", "btn btn-ghost", () => { window.showTab("classmaterial"); if (window.ClassMaterial && ClassMaterial.show) ClassMaterial.show("quiz"); }));

    // status line for the QR buttons
    const statKey = `${tool.id}|bank`;
    const stat = h("p", "result", statusMsg.get(statKey) || "");
    const say = (t) => { statusMsg.set(statKey, t); stat.textContent = t; };
    const guard = (fn) => async () => { try { await fn(); } catch (err) { say(`Couldn't do that: ${err.message}`); } };
    const openQr = (url) => window.open(`presqr.html?k=quiz&u=${encodeURIComponent(url)}${window.qrCourseQuery ? window.qrCourseQuery() : ""}`, "ggo-quiz-qr", "width=480,height=620");
    const table = body.querySelector("table.roster-table");
    if (table) table.parentNode.insertBefore(stat, table);

    const tbody = body.querySelector("table.roster-table tbody");
    if (!tbody) return;
    const mains = Array.from(tbody.children).filter((tr) => tr.children.length === 6); // skips the empty-state and detail rows
    tests.forEach((t, i) => {
      const tr = mains[i];
      if (!tr) return;
      const courseId = RosterModule.currentCourseId;
      const statusBtns = window.QTSBank && t.quiz ? QTSBank.statusButtons(courseId, tool.id, t, say, rerender) : [];
      if (!t.quiz) return;
      const quiz = ScoringModule.normalizeQuiz(t);
      const go = (view) => () => { editing.set(tool.id, t.id); if (view === "results" || view === "review") { resultMode.set(t.id, view === "review" ? "edit" : "view"); view = "results"; } viewOf.set(tool.id, view); rerender(); };
      const students = new Set(viewSubs(quiz).map((x) => x.sid)).size;
      { const nOpen = quiz.forms.filter((f) => f.open).length; tr.children[4].textContent = nOpen > 1 ? `QR open (${nOpen} forms)` : nOpen ? "QR open" : ""; }
      const maxCell = tr.children[1];
      maxCell.textContent = "";
      const isSurvey = isSurveyKind(quiz.kind);
      const maxText = h("span", "", isSurvey ? "—" : String(ScoringModule.quizTotal(quiz)));
      maxText.title = "Total of the question points. Change the points on the questions to change this.";
      maxText.style.fontWeight = "600";
      maxCell.appendChild(maxText);

      const group = h("div", "qz-actions");
      const firstStep = ScoringModule.quizQuestionCount(quiz) > 0 ? "give" : "build";
      group.appendChild(button("Open", "btn btn-primary btn-small", go(firstStep)));
      const nameCell = tr.children[0];
      nameCell.classList.add("qz-open-name"); nameCell.title = "Open this quiz";
      nameCell.addEventListener("click", (e) => { if (e.target.closest("button, input, select, a, textarea")) return; go(firstStep)(); });
      statusBtns.forEach((b) => group.appendChild(b));
      // Keep the bank's own Delete button (same behavior); drop Details / Re-match for quizzes.
      const actions = tr.children[5];
      Array.from(actions.querySelectorAll("button")).forEach((b) => {
        if (b.textContent.trim() === "Delete") group.appendChild(b);
        else if (["Details", "Hide", "Re-match"].includes(b.textContent.trim())) b.remove();
      });
      actions.insertBefore(group, actions.firstChild);
    });

    // New narrow "Type" column right after the name.
    const headRow = table && table.querySelector("thead tr");
    if (headRow && headRow.children.length === 6) {
      const th = h("th", "", "Type");
      headRow.insertBefore(th, headRow.children[1]);
      mains.forEach((tr, i) => {
        const t = tests[i];
        if (!tr || !t) return;
        const td = h("td", "", t.quiz ? kindName(ScoringModule.normalizeQuiz(t)) : "Uploaded scores");
        td.style.whiteSpace = "nowrap";
        td.style.fontSize = "0.85em";
        tr.insertBefore(td, tr.children[1]);
      });
      tbody.querySelectorAll("td[colspan]").forEach((td) => {
        if (td.colSpan === 6) td.colSpan = 7;
      });
    }

    // Two lists: this course's quizzes (open one to give it and see results), and scores uploaded from a file.
    if (!table || !tbody) return;
    const quizRows = [], fileRows = [];
    let bucket = null;
    Array.from(tbody.children).forEach((tr) => {
      const at = mains.indexOf(tr);
      if (at >= 0) bucket = tests[at] && tests[at].quiz ? quizRows : fileRows;
      if (bucket) bucket.push(tr); else tr.remove(); // (the old "nothing yet" row)
    });
    // The quizzes: where each one's scores go. Making, giving and results live in Class Material → Quizzes.
    const qTable = h("table", "roster-table qz-quiz-table"), qHead = h("thead"), qhr = h("tr"), qBody = h("tbody");
    ["Quiz", "Students", "Average", "QR", "Bridge", "Scoring mode", ""].forEach((x) => qhr.appendChild(h("th", "", x)));
    qHead.appendChild(qhr); qTable.append(qHead, qBody);
    const quizTests = tests.filter((t) => t.quiz);
    if (!quizTests.length) { const tr = h("tr"), td = h("td", "hint", "No quizzes in this course yet. Make one, or add one you already have, in Class Material → Quizzes."); td.colSpan = 7; tr.appendChild(td); qBody.appendChild(tr); }
    const toMaterial = (libId) => { window.showTab("classmaterial"); if (window.ClassMaterial) { if (libId && ClassMaterial.openQuiz) ClassMaterial.openQuiz(libId, null); else if (ClassMaterial.show) ClassMaterial.show("quiz"); } };
    quizTests.forEach((t) => {
      const quiz = ScoringModule.normalizeQuiz(t), survey = isSurveyKind(quiz.kind), sm = window.QuizPage.summary(tool.id, t.id) || {};
      const tr = h("tr");
      const name = h("td", "qz-open-name");
      name.append(h("strong", "", t.name || "Untitled"), h("div", "hint", kindName(quiz)));
      (window.QTSBank ? QTSBank.statusButtons(RosterModule.currentCourseId, tool.id, t, say, rerender) : []).forEach((x) => name.appendChild(x));
      name.title = "Open this quiz in Class Material → Quizzes";
      name.addEventListener("click", (e) => { if (!e.target.closest("button")) toMaterial(t.libId); });
      tr.appendChild(name);
      tr.appendChild(h("td", "", String(sm.students || 0)));
      tr.appendChild(h("td", "", survey || sm.avg == null ? "—" : `${Math.round(sm.avg)}%`));
      tr.appendChild(h("td", sm.openForms && sm.openForms.length ? "qz-qr-open" : "", sm.openForms && sm.openForms.length ? `open: ${sm.openForms.join(", ")}` : "—"));
      const ct = h("td", "qz-counts-cell");
      if (survey) ct.appendChild(h("span", "hint", "surveys aren't scored"));
      else { const line = countsToward(tool, container, t); const lab = line.querySelector("strong"); if (lab) lab.remove(); ct.appendChild(line); }
      tr.appendChild(ct);
      const at = h("td");
      at.appendChild(h("span", survey ? "hint" : "", survey ? "—" : ScoringModule.quizModeLabel(quiz)));
      if (!survey) at.title = "Change it in Class Material → Quizzes → QR Form Details → Scoring mode";
      tr.appendChild(at);
      const acts = h("td", "qz-actions-cell");
      acts.appendChild(button("Open in Class Material", "btn btn-ghost btn-small", () => toMaterial(t.libId)));
      const rm = button("Remove", "btn btn-ghost btn-small", () => {
        if (quiz.token || quiz.forms.some((f) => f.open)) { alert("Close its QR code first (Class Material → Quizzes → QR forms → Close QR)."); return; }
        const n = new Set(quiz.submissions.map((x) => x.sid)).size;
        if (!confirm(`Remove “${t.name}” from this course?${n ? `\n\n${n} student(s)' answers and scores for it here will be deleted.` : ""}\nThe quiz stays in Class Material → Quizzes, and other courses keep using it.`)) return;
        ScoringModule.removeTest(tool.id, t.id); flush(); rerender();
      });
      rm.title = "Take this quiz out of this course (it stays in Class Material → Quizzes)";
      acts.appendChild(rm);
      tr.appendChild(acts);
      qBody.appendChild(tr);
    });
    quizRows.forEach((tr) => tr.remove());
    // uploaded scores keep the original table, without the Type column
    fileRows.forEach((tr) => { if (mains.includes(tr) && tr.children.length === 7) tr.children[1].remove(); else tr.querySelectorAll("td[colspan]").forEach((td) => { if (td.colSpan === 7) td.colSpan = 6; }); });
    if (headRow && headRow.children.length === 7) { headRow.children[1].remove(); headRow.children[0].textContent = "Test"; }
    fileRows.forEach((tr) => { const at = mains.indexOf(tr); if (at < 0 || !tests[at] || tests[at].quiz) return; const line = countsToward(tool, container, tests[at]); line.classList.add("qz-counts-small"); tr.children[0].appendChild(line); });
    if (!fileRows.length) { const tr = h("tr"), td = h("td", "hint", "No uploaded scores yet. Use “Upload CSV / Excel” above for a paper test or another app's scores."); td.colSpan = 6; tr.appendChild(td); tbody.appendChild(tr); }

    const { section: qs, body: qb } = makePresSection("Quizzes");
    qs.classList.add("qz-sec-list");
    qb.appendChild(h("p", "hint", "Where this course's quiz scores go. Make quizzes, give them by QR code and see the results in Class Material → Quizzes; here you choose which Main Scores items each one counts toward."));
    const qbar = h("div", "panel-toolbar-buttons");
    const openQ = Array.from(body.querySelectorAll("button")).find((b) => b.textContent.trim() === "Open Quizzes");
    if (openQ) { openQ.textContent = "Make & give quizzes in Class Material"; qbar.appendChild(openQ); }
    qb.append(qbar, stat, qTable);
    section.before(qs);
    const head = section.querySelector(".pres-section-head"); if (head) head.textContent = "Uploaded scores";
    if (hint) hint.textContent = "Scores from a CSV or Excel file (a paper test, another app). Upload one test at a time; then use it in Main Scores (an item's Sources) or a Progress Tracker column.";
  }

  // ---------- the Bridge: which Main Scores items a quiz / upload feeds, and each item's Sources ----------
  // The same system as an item's Sources box in Main Scores, laid out for one quiz across every item: tick an item to
  // use this quiz in it (as many items as you like), then set that item's blend: this quiz, typed-in scores (Manual)
  // and any other scoring tool, adding up to 100%. Used by the Quiz Bridge and by Class Material → Quizzes.
  function bridgeEditorBox(tool, test, onChange) {
    const tg = asTarget(test); test = { id: tg.id, name: tg.name };
    const box = h("div", "qbe");
    const cats = (ScoringModule.categories || []).filter((c) => (c.items || []).length);
    if (!cats.length) { box.appendChild(h("p", "hint", "Main Scores has no items yet. Add a category and its items in Scoring → Main Scores first.")); return box; }
    const changed = () => { flush(); onChange(); };
    const allItems = cats.flatMap((c) => c.items);
    const totalWeight = allItems.reduce((u, i) => u + (Number(i.weight) || 0), 0) + (Number((ScoringModule.weights || {}).attendance) || 0);
    const used = allItems.filter((i) => (ScoringModule.getItemScoreSources(i.id)[tg.sel] || {})[tool.id] === test.id);
    const sumLine = h("p", "qbe-summary");
    sumLine.append(h("strong", "", used.length ? `Used in ${used.length} item${used.length === 1 ? "" : "s"}: ` : "Not used in Main Scores yet. "),
      document.createTextNode(used.length ? used.map((i) => `${(cats.find((c) => c.items.includes(i)) || {}).name} › ${i.name} (${ScoringModule.getItemScoreSources(i.id).toolWeights[tool.id] || 0}%)`).join(" · ") : "Tick the items below that should take their scores from it."));
    box.appendChild(sumLine);
    box.appendChild(h("p", "hint", `Tick every Main Scores item “${test.name}” should count toward. For each, set its Sources — the blend of this ${tg.noun}, the scores typed into Main Scores (Manual) and any other scoring tool — just like the item's Sources box in Main Scores. Scores are scaled to each item's points. Each item's Sources should add up to 100%.`));
    const num = (v, onSet, title) => { const i = h("input", "qbe-w"); i.type = "text"; i.inputMode = "numeric"; i.value = String(v); if (title) i.title = title; i.addEventListener("change", () => { onSet(i.value); changed(); }); return i; };
    const tbl = h("div", "qbe-grid");
    ["", "Item", "Points", "Share of total", `From this ${tg.noun}`].forEach((x) => tbl.appendChild(h("div", "qbe-th", x)));
    cats.forEach((c) => {
      tbl.appendChild(h("div", "qbe-cat", c.name));
      c.items.forEach((item) => {
        const src = ScoringModule.getItemScoreSources(item.id);
        const sel = (src[tg.sel] || {})[tool.id], on = sel === test.id;
        const other = sel && !on ? (tg.test ? ScoringModule.findTest(tool.id, sel) : ScoringModule.getPresentationProject(tool.id, sel)) : null;
        const cbw = h("div", "qbe-td qbe-tick"), cb = h("input"); cb.type = "checkbox"; cb.checked = on; cb.id = `qbe-${test.id}-${item.id}`;
        cb.title = on ? "Stop using it in this item" : "Use it in this item";
        cb.addEventListener("change", () => {
          if (cb.checked && other && !confirm(`“${item.name}” now takes its ${tg.noun} scores from “${other.name}”. Use “${test.name}” instead?`)) { cb.checked = false; return; }
          bridgeSet(tool.id, test.id, item.id, cb.checked, tg.sel); changed();
        });
        cbw.appendChild(cb);
        const nm = h("label", "qbe-td qbe-name", item.name); nm.htmlFor = cb.id;
        if (other) nm.appendChild(h("span", "qbe-note", ` · now uses “${other.name}”`));
        const share = totalWeight > 0 && Number(item.weight) > 0 ? `${Math.round((1000 * Number(item.weight)) / totalWeight) / 10}%` : "—";
        [cbw, nm, h("div", "qbe-td", String(item.maxPoints ?? "—")), h("div", "qbe-td", share), h("div", "qbe-td qbe-pct", on ? `${src.toolWeights[tool.id] || 0}%` : "")].forEach((x) => { if (on) x.classList.add("on"); tbl.appendChild(x); });
        if (!on) return;
        // this item's Sources, as in Main Scores
        const g = h("div", "qbe-src");
        const sum = (Number(src.manualWeight) || 0) + Object.values(src.toolWeights).reduce((t, w) => t + (Number(w) || 0), 0);
        const line = (name, input, extra, cls) => { const r = h("div", "qbe-srow" + (cls ? " " + cls : "")); r.appendChild(h("span", "qbe-sname", name)); if (extra) r.appendChild(extra); r.append(input, h("span", "qbe-pctl", "%")); g.appendChild(r); };
        line(`This ${tg.noun} (“${test.name}”)`, num(src.toolWeights[tool.id] || 0, (v) => ScoringModule.setItemToolWeight(item.id, tool.id, v), `How much of the item's score comes from this ${tg.noun}`), null, "qbe-this");
        line("Manual (scores typed into Main Scores)", num(src.manualWeight, (v) => ScoringModule.setItemManualWeight(item.id, v)), hasManualScores(item.id) ? h("span", "qbe-note", "has typed-in scores") : null);
        (ScoringModule.tools || []).filter((t) => t.id !== tool.id).forEach((t) => {
          let extra = null;
          if (t.type === "presentation" || t.type === "table" || t.type === "paper") {
            const projs = t.type === "table" ? ScoringModule.tableProjects(t.id) : t.type === "paper" ? ScoringModule.paperList(t.id) : ScoringModule.presentationProjects(t.id);
            if (projs.length) {
              const ps = h("select", "qbe-sel");
              if (t.type !== "table") { const o = h("option", "", t.type === "paper" ? "— paper —" : "— project —"); o.value = ""; ps.appendChild(o); }
              projs.forEach((p) => { const o = h("option", "", p.name); o.value = p.id; ps.appendChild(o); });
              ps.value = src.projectSelections[t.id] || (t.type === "table" ? projs[0].id : "");
              ps.addEventListener("change", () => { ScoringModule.setItemProjectSelection(item.id, t.id, ps.value); changed(); });
              extra = ps;
            }
          }
          line(t.name, num(src.toolWeights[t.id] || 0, (v) => ScoringModule.setItemToolWeight(item.id, t.id, v)), extra);
        });
        const foot = h("div", "qbe-sfoot");
        foot.appendChild(h("span", `qbe-sum${sum === 100 ? " ok" : sum > 100 ? " over" : " under"}`, `Total ${sum}%${sum === 100 ? " ✓" : sum > 100 ? " — more than 100%" : " — less than 100%"}`));
        if (!(Number(src.toolWeights[tool.id]) === 100 && sum === 100)) foot.appendChild(button(`All from this ${tg.noun}`, "btn btn-ghost btn-small", () => {
          ScoringModule.setItemManualWeight(item.id, 0);
          (ScoringModule.tools || []).forEach((t) => ScoringModule.setItemToolWeight(item.id, t.id, t.id === tool.id ? 100 : 0));
          changed();
        }));
        g.appendChild(foot);
        tbl.appendChild(g);
      });
    });
    box.appendChild(tbl);
    return box;
  }

  // ---------- the Quiz Bridge as a datapad, laid out like the Presentation Calc ----------
  // Index: Quizzes, then Uploaded scores. Click one to see it on the right as numbered, coloured, collapsible sections
  // (a quiz: 1 Bridge, 2 Results; an upload: 1 Bridge, 2 Scores). Command: make quizzes (Class Material), upload a file,
  // and the selected item's actions. View ▾: Normal / Expanded / Full screen (shared with the Presentation Calc).
  const bridgeSel = new Map(); // toolId -> selected test id
  const bridgeFiles = new Map(); // toolId -> how many uploads there were last time (a new one gets selected)
  function bridgePad(tool, container) {
    const P = window.PCPad;
    const old = container.querySelector(".pcp-pad .jr-pad-detbody"); const keepY = old && old.dataset.key ? [old.dataset.key, old.scrollTop] : null;
    container.innerHTML = "";
    P.mirror(); P.addHost(container, tool.id);
    const rerender = () => renderScoringToolView(tool, container);
    const tests = ScoringModule.testBankTests(tool.id);
    const quizzes = tests.filter((t) => t.quiz), files = tests.filter((t) => !t.quiz);
    const importing = typeof testBankImports !== "undefined" ? testBankImports.get(tool.id) : null;
    let selId = bridgeSel.get(tool.id);
    const before = bridgeFiles.get(tool.id); bridgeFiles.set(tool.id, files.length);
    if (!importing && before !== undefined && files.length > before) selId = files[files.length - 1].id; // just imported: show it
    if (!tests.some((t) => t.id === selId)) selId = (quizzes[0] || files[0] || {}).id || null;
    bridgeSel.set(tool.id, selId);
    const sel = tests.find((t) => t.id === selId) || null;
    const statKey = `${tool.id}|bank`;
    const toMaterial = (libId) => { window.showTab("classmaterial"); if (window.ClassMaterial) { if (libId && ClassMaterial.openQuiz) ClassMaterial.openQuiz(libId, null); else if (ClassMaterial.show) ClassMaterial.show("quiz"); } };
    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

    const wrap = h("div", "jr-bookwrap jr-pad cmq-pad pcp-pad qbp-pad");
    const head = h("div", "jr-stage-head");
    head.append(h("span", "", "Quiz Bridge"), h("span", "", `${plural(quizzes.length, "quiz")} · ${plural(files.length, "upload")}`.replace("quizs", "quizzes")));

    // ----- Command -----
    const cmd = h("div", "jr-pad-cmd");
    const strip = h("div", "jr-pad-cmdhead"); strip.appendChild(h("span", "", "Command"));
    const bar = h("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = h("div", "pad-readout pad-readout-tron");
    ro.append(h("span", "count-badge", String(tests.length)), h("span", "pad-readout-label", "Items"));
    const main = h("div", "panel-toolbar-buttons pad-main");
    const grp = (label) => { const g = h("div", "pad-group"); g.dataset.label = label; main.appendChild(g); return g; };
    grp("Quizzes").appendChild(button("Make & give quizzes", "btn btn-ghost btn-small", () => toMaterial(null)));
    const fileInput = h("input"); fileInput.type = "file"; fileInput.accept = ".csv,.xlsx,.xls"; fileInput.hidden = true;
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files[0]; fileInput.value = ""; if (!file) return;
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
        if (rawRows.length < 2) throw new Error("The file needs a header row and at least one row of scores.");
        const fresh = { fileName: file.name, rawRows, headerRow: 1, name: file.name.replace(/\.[^.]+$/, ""), maxPoints: "", nameCol: -1, idCol: -1, scoreCol: -1 };
        applyTestBankGuess(fresh);
        testBankImports.set(tool.id, fresh); testBankStatus.delete(tool.id);
      } catch (err) { testBankStatus.set(tool.id, `Couldn't read that file: ${err.message}`); }
      rerender();
    });
    const ug = grp("Uploaded scores"); ug.append(fileInput, button("Upload CSV / Excel", "btn btn-ghost btn-small", () => fileInput.click()));
    if (sel && !importing) {
      const sg = grp(sel.quiz ? "This quiz" : "This upload");
      if (sel.quiz) {
        sg.appendChild(button("Open in Class Material", "btn btn-ghost btn-small", () => toMaterial(sel.libId)));
        sg.appendChild(button("Remove", "btn btn-ghost btn-small cmq-danger", () => {
          const quiz = ScoringModule.normalizeQuiz(sel);
          if (quiz.token || quiz.forms.some((f) => f.open)) { alert("Close its QR code first (Class Material → Quizzes → QR forms → Close QR)."); return; }
          const n = new Set(quiz.submissions.map((x) => x.sid)).size;
          if (!confirm(`Remove “${sel.name}” from this course?${n ? `\n\n${n} student(s)' answers and scores for it here will be deleted.` : ""}\nThe quiz stays in Class Material → Quizzes, and other courses keep using it.`)) return;
          ScoringModule.removeTest(tool.id, sel.id); flush(); rerender();
        }));
      } else {
        const rm = button("Re-match", "btn btn-ghost btn-small", () => { ScoringModule.rematchTest(tool.id, sel.id); flush(); rerender(); });
        rm.title = "Match the file's rows to the roster again (e.g. after adding students or fixing IDs)";
        sg.append(rm, button("Delete", "btn btn-ghost btn-small cmq-danger", () => {
          if (!confirm(`Delete "${sel.name}"? Items and Progress Tracker columns pulling from it will lose those scores.`)) return;
          ScoringModule.removeTest(tool.id, sel.id); flush(); rerender();
        }));
      }
    }
    bar.append(ro, main); cmd.append(strip, bar);

    // ----- Index -----
    const stack = h("div", "jr-pad-stack"); stack.appendChild(cmd);
    const screen = h("div", "jr-pad-screen");
    const list = h("div", "jr-pad-list");
    const lh = h("div", "jr-pad-listhead"); lh.appendChild(h("span", "", "Index"));
    const rowsEl = h("div", "jr-pad-rows");
    const cat = (label, count) => { const c = h("div", "jr-pad-cat pcp-cat"); c.append(h("span", "jr-pad-cat-name", label), h("span", "jr-pad-cat-count", String(count).padStart(2, "0"))); rowsEl.appendChild(c); };
    const row = (t, i, tag, sub, extra) => {
      const on = t.id === selId && !importing;
      const r = h("div", `jr-pad-row jr-pad-full pcp-row pcp-prow${on ? " on" : ""}`); r.tabIndex = 0; r.setAttribute("role", "button"); r.setAttribute("aria-pressed", String(on));
      const top = h("span", "jr-pad-rowtop"); top.append(h("span", "jr-pad-n", String(i + 1).padStart(2, "0")), h("span", "jr-pad-d", tag));
      if (extra) top.appendChild(extra);
      r.append(top, h("span", "jr-pad-t pcp-ptitle", t.name || "Untitled"), h("span", "jr-pad-s", sub));
      const pick = () => { bridgeSel.set(tool.id, t.id); if (importing) testBankImports.delete(tool.id); testBankStatus.delete(tool.id); statusMsg.delete(statKey); rerender(); };
      r.addEventListener("click", pick);
      r.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === r) { e.preventDefault(); pick(); } });
      rowsEl.appendChild(r);
    };
    cat("Quizzes", quizzes.length);
    if (!quizzes.length) rowsEl.appendChild(h("div", "jr-blank jr-pad-empty", "No quizzes in this course yet: make one in Class Material → Quizzes."));
    quizzes.forEach((t, i) => {
      const quiz = ScoringModule.normalizeQuiz(t), sm = window.QuizPage.summary(tool.id, t.id) || {}, survey = isSurveyKind(quiz.kind);
      const links = bridgeLinks(tool, t).length;
      const sub = [plural(sm.students || 0, "student"), survey || sm.avg == null ? "" : `avg ${Math.round(sm.avg)}%`, survey ? "not scored" : links ? `→ ${plural(links, "item")}` : "not bridged"].filter(Boolean).join(" · ");
      row(t, i, kindName(quiz), sub, sm.openForms && sm.openForms.length ? h("span", "jr-pad-task cmq-qr", "● QR open") : null);
    });
    cat("Uploaded scores", files.length);
    if (!files.length) rowsEl.appendChild(h("div", "jr-blank jr-pad-empty", "None yet: “Upload CSV / Excel” in Command."));
    files.forEach((t, i) => {
      const links = bridgeLinks(tool, t).length;
      row(t, i, "Upload", [`${Object.keys(t.scores || {}).length}/${RosterModule.students.length} matched`, links ? `→ ${plural(links, "item")}` : "not bridged"].join(" · "));
    });
    list.append(lh, rowsEl);

    // ----- the item -----
    const det = h("div", "jr-pad-detail");
    const dh = h("div", "jr-pad-dethead");
    dh.appendChild(h("span", "jr-pad-dlabel", importing ? "Match your file's columns" : sel ? sel.name || "Untitled" : "Quiz Bridge"));
    dh.appendChild(P.viewMenu(container));
    const db = h("div", "jr-pad-detbody pcp-body");
    const key = `${tool.id}|${importing ? "import" : selId || ""}`; db.dataset.key = key;
    const listEl = h("div", "pcp-list");
    const msg = typeof testBankStatus !== "undefined" ? testBankStatus.get(tool.id) || statusMsg.get(statKey) || "" : statusMsg.get(statKey) || "";
    if (msg) listEl.appendChild(h("p", "result", msg));
    let n = 0;
    const sec = (k, title, cls, facts) => { const x = P.section(`qb-${k}`, ++n, title, cls, facts); listEl.appendChild(x.sec); return x.body; };
    try {
      if (importing) {
        const b = sec("import", "Match your file's columns", "pcp-sec-c3", importing.fileName || "");
        const panel = buildTestBankImportPanel(tool, importing, rerender);
        const ph = panel.querySelector(":scope > h3, :scope > h4"); if (ph && /match your file/i.test(ph.textContent)) ph.remove();
        b.appendChild(panel);
      } else if (!sel) {
        listEl.appendChild(h("p", "hint", "Quizzes made in Class Material → Quizzes appear here, and so do scores you upload from a CSV or Excel file. Choose one in the Index to set where its scores go (its Bridge to Main Scores)."));
      } else if (sel.quiz) {
        const quiz = ScoringModule.normalizeQuiz(sel), survey = isSurveyKind(quiz.kind), sm = window.QuizPage.summary(tool.id, sel.id) || {};
        const links = bridgeLinks(tool, sel);
        const b1 = sec("bridge", "Bridge", "pcp-sec-c1", survey ? "surveys aren't scored" : links.length ? `→ ${plural(links.length, "Main Scores item")}` : "not connected");
        if (survey) b1.appendChild(h("p", "hint", "Surveys aren't scored, so they don't send anything to Main Scores."));
        else {
          const mode = h("p", "qbe-mode");
          mode.append(h("strong", "", "Scoring mode: "), document.createTextNode(`${ScoringModule.quizModeLabel(quiz)} — which attempt's score is sent. Change it in Class Material → Quizzes → QR Form Details.`));
          b1.append(mode, bridgeEditorBox(tool, sel, rerender));
        }
        (window.QTSBank ? QTSBank.statusButtons(RosterModule.currentCourseId, tool.id, sel, (t) => { statusMsg.set(statKey, t); }, rerender) : []).forEach((x) => b1.insertBefore(x, b1.firstChild));
      } else {
        const links = bridgeLinks(tool, sel);
        const b1 = sec("bridge", "Bridge", "pcp-sec-c1", links.length ? `→ ${plural(links.length, "Main Scores item")}` : "not connected");
        b1.appendChild(bridgeEditorBox(tool, sel, rerender));
        b1.appendChild(h("p", "hint", "Scores are scaled to each item's points once a Max score is set (in Scores below). A Progress Tracker column can also pull from it."));
        const matched = Object.keys(sel.scores || {}).length;
        const b2 = sec("scores", "Scores", "pcp-sec-c3", `${matched}/${RosterModule.students.length} matched${sel.unmatched.length ? ` · ${sel.unmatched.length} not matched` : ""}`);
        const fields = h("div", "qbp-fields");
        const f = (label, input) => { const l = h("label", "qbp-field"); l.append(h("span", "", label), input); fields.appendChild(l); };
        const ni = h("input"); ni.type = "text"; ni.value = sel.name;
        ni.addEventListener("change", () => { ScoringModule.renameTest(tool.id, sel.id, ni.value); flush(); rerender(); });
        const mi = h("input"); mi.type = "text"; mi.inputMode = "decimal"; mi.placeholder = "—"; mi.value = sel.maxPoints || "";
        mi.title = "Highest possible score. When set, scores pulled into an item are scaled to that item's own points.";
        mi.addEventListener("change", () => { ScoringModule.setTestMaxPoints(tool.id, sel.id, mi.value); flush(); rerender(); });
        f("Name", ni); f("Max score", mi);
        fields.appendChild(h("span", "hint", sel.sourceFile ? `From ${sel.sourceFile}` : ""));
        b2.appendChild(fields);
        const tb = h("table", "roster-table qbp-scores"), th = h("thead"), thr = h("tr"), tbo = h("tbody");
        ["#", "Name", "Pronunciation", "School ID", "Score"].forEach((x) => thr.appendChild(h("th", "", x))); th.appendChild(thr);
        RosterModule.students.forEach((st) => {
          const raw = sel.scores[st.id], tr = h("tr", raw === undefined ? "qbp-missing" : "");
          tr.append(h("td", "", st.classNumber ? `#${st.classNumber}` : "—"), h("td", "", st.name || "(unnamed)"), h("td", "hint", st.pronunciation || ""), h("td", "hint", st.schoolId || ""), h("td", "", raw === undefined ? "—" : String(raw)));
          tbo.appendChild(tr);
        });
        tb.append(th, tbo); b2.appendChild(tb);
        if (sel.unmatched.length) {
          b2.appendChild(h("div", "pres-subhead", "Rows that matched no one on the roster"));
          const ul = h("ul", "consultation-item-list");
          sel.unmatched.forEach((r) => ul.appendChild(h("li", "recall-unknown-id", `${[r.name, r.schoolId].filter(Boolean).join(" · ") || "(no name or ID)"}: ${r.score}`)));
          b2.appendChild(ul);
        }
      }
    } catch (e) { listEl.appendChild(h("p", "hint", `Couldn't show this: ${e.message}`)); }
    db.appendChild(listEl);
    det.append(dh, db);
    screen.append(list, det);
    stack.appendChild(screen);
    const foot = h("div", "jr-stage-foot");
    const all = [...quizzes, ...files], at = all.findIndex((t) => t.id === selId);
    foot.append(h("span", "", "Link"), h("span", "", ""), h("span", "", at >= 0 ? `Item ${at + 1} of ${all.length}` : `${all.length} items`));
    wrap.append(head, stack, foot);
    container.appendChild(wrap);
    P.applyView(container);
    if (keepY && keepY[0] === key) requestAnimationFrame(() => { db.scrollTop = keepY[1]; });
    P.fitSoon();
  }

  // ---------- one Quizzes & Tests tab per course ----------
  /** Folds extra Quizzes & Tests tabs into the first one, moving their tests/quizzes and every Main Scores and
   *  Progress Tracker link with them. A tab is left alone if an item already pulls from both (it couldn't be merged
   *  without changing a grade) or the result would be too big. Also renames the old default name. True if anything changed. */
  ScoringModule.mergeTestBanks = function () {
    let changed = false;
    const banks = this.tools.filter((t) => t.type === "testbank");
    banks.forEach((b, i) => { // earlier default names → "Quiz Bridge" (a name the teacher typed is kept)
      if (/^(Test & Quiz Bank|Quizzes & Tests)( \d+)?$/.test(b.name || "")) { b.name = i === 0 ? "Quiz Bridge" : `Quiz Bridge ${i + 1}`; changed = true; }
    });
    if (banks.length < 2) return changed;
    const keep = banks[0], keepCfg = this.getTestBankConfig(keep.id);
    const items = (this.categories || []).flatMap((c) => c.items || []);
    for (const extra of banks.slice(1)) {
      const cfg = this.getTestBankConfig(extra.id);
      if (!cfg || keepCfg.tests.length + cfg.tests.length > MAX_TESTS_PER_BANK) continue;
      if (items.some((i) => { const src = i.scoreSources; return src && src.testSelections && src.testSelections[extra.id] && src.testSelections[keep.id]; })) continue;
      keepCfg.tests.push(...cfg.tests);
      items.forEach((i) => {
        const src = i.scoreSources; if (!src) return;
        if (src.testSelections && src.testSelections[extra.id]) { src.testSelections[keep.id] = src.testSelections[extra.id]; delete src.testSelections[extra.id]; }
        if (src.toolWeights && src.toolWeights[extra.id] != null) { if (!(Number(src.toolWeights[keep.id]) > 0)) src.toolWeights[keep.id] = src.toolWeights[extra.id]; delete src.toolWeights[extra.id]; }
      });
      this.tools.forEach((t) => {
        if (t.type !== "table" || !t.config) return;
        (Array.isArray(t.config.projects) ? t.config.projects : [t.config]).forEach((pc) => (pc.columns || []).forEach((col) => { if (col.testSource && col.testSource.toolId === extra.id) col.testSource.toolId = keep.id; }));
      });
      this.tools = this.tools.filter((t) => t !== extra);
      changed = true;
    }
    return changed;
  };
  {
    const origLoad = ScoringModule.load;
    ScoringModule.load = async function (courseId) {
      const r = await origLoad.apply(this, arguments);
      try { if (!isTmpCourse() && this.mergeTestBanks()) await this.save(); } catch (e) {}
      return r;
    };
  }

  // ---------- the quiz page in another screen (Class Material → Quizzes) ----------
  function drawPage(tool, container, testId) {
    const view = viewOf.get(tool.id);
    if (view === "review") { resultMode.set(testId, "edit"); return renderResults(tool, container, testId); }
    if (view === "results") return renderResults(tool, container, testId);
    if (view === "give" && !noStudents(tool)) return renderGive(tool, container, testId);
    return renderEditor(tool, container, testId);
  }
  window.QuizPage = {
    /** Shows a quiz's page in `container` at step `view` ("build" | "give" | "results"); back() runs when the page is left. */
    mount(container, toolId, testId, view, back) {
      const tool = ScoringModule.findTool(toolId);
      if (!tool || !ScoringModule.quizOf(toolId, testId)) throw new Error("that quiz isn't in this course");
      editing.set(toolId, testId); viewOf.set(toolId, view || "build");
      if (view === "results") resultMode.set(testId, "view");
      const ho = {
        back,
        draw() {
          const tid = editing.get(toolId);
          if (!tid || !ScoringModule.quizOf(toolId, tid)) { hosts.delete(container); if (shownElsewhere.get(toolId) === container) shownElsewhere.delete(toolId); back(); return; }
          container.innerHTML = "";
          drawPage(tool, container, tid);
        },
      };
      hosts.set(container, ho); shownElsewhere.set(toolId, container); ho.draw();
    },
    /** Leaves the page (so Scoring doesn't reopen it). */
    unmount(container, toolId) { hosts.delete(container); if (toolId && shownElsewhere.get(toolId) === container) { shownElsewhere.delete(toolId); editing.delete(toolId); } },
    /** The "Bridge: …  Change…" line; onChange() runs after the items are changed. */
    countsLine(toolId, testId, onChange) {
      const tool = ScoringModule.findTool(toolId), test = ScoringModule.findTest(toolId, testId);
      const box = h("div"); hosts.set(box, { draw: onChange, back: onChange });
      return countsToward(tool, box, test);
    },
    /** This course's numbers for a quiz, using each student's attempt that counts. */
    summary(toolId, testId) {
      const quiz = ScoringModule.quizOf(toolId, testId); if (!quiz) return null;
      const people = sendList(quiz), total = ScoringModule.quizTotal(quiz), survey = isSurveyKind(quiz.kind);
      const pcts = survey || !total ? [] : people.map((p) => (100 * (p.entry._score != null ? p.entry._score : ScoringModule.gradeQuizSubmission(quiz, ScoringModule.quizEffectiveAnswers(p.entry)))) / total);
      const avg = pcts.length ? pcts.reduce((a, x) => a + x, 0) / pcts.length : null;
      return { kind: quiz.kind, survey, total, questions: ScoringModule.quizQuestionCount(quiz), students: people.length, forms: quiz.forms.length,
        openForms: quiz.forms.filter((f) => f.open).map((f) => f.name), avg, hi: pcts.length ? Math.max(...pcts) : null, lo: pcts.length ? Math.min(...pcts) : null };
    },
    kindName,
    /** The Bridge's links, as labels ("Category › Item"). */
    bridge(toolId, testId) { const tool = ScoringModule.findTool(toolId), test = ScoringModule.findTest(toolId, testId); return tool && test ? bridgeLinks(tool, test) : []; },
    /** A Presentation Calc project's bridge: its Main Scores items, and the editor (as for a quiz). */
    projectBridge(toolId, projectId) { const tool = ScoringModule.findTool(toolId), p = ScoringModule.getPresentationProject(toolId, projectId); return tool && p ? bridgeLinks(tool, { sel: "projectSelections", id: p.id, name: p.name, noun: "project" }) : []; },
    projectBridgeEditor(toolId, projectId, onChange) { const tool = ScoringModule.findTool(toolId), p = ScoringModule.getPresentationProject(toolId, projectId); return tool && p ? bridgeEditorBox(tool, { sel: "projectSelections", id: p.id, name: p.name, noun: "project" }, onChange) : h("div"); },
    /** Bridge editing in place (Quiz information): connect a Main Scores item; does a student have typed-in scores in it? */
    bridgeSet(toolId, testId, itemId, on) { bridgeSet(toolId, testId, itemId, on); flush(); },
    hasManualScores: (itemId) => hasManualScores(itemId),
    /** The Bridge editor (tick items, set each item's Sources) for a quiz; onChange runs after every change. */
    bridgeEditor(toolId, testId, onChange) { const tool = ScoringModule.findTool(toolId), test = ScoringModule.findTest(toolId, testId); return tool && test ? bridgeEditorBox(tool, test, onChange) : h("div"); },
    /** Opens the Bridge chooser (a pop-up); onDone() runs after a change. */
    chooseBridge(toolId, testId, onDone) {
      const tool = ScoringModule.findTool(toolId), test = ScoringModule.findTest(toolId, testId);
      const box = h("div"); hosts.set(box, { draw: onDone, back: onDone });
      return chooseItems(tool, box, test);
    },
    /** Launches a new QR form (asks its name) and shows its QR code. Returns its name, or null if cancelled. */
    async newForm(toolId, testId) {
      const quiz = ScoringModule.quizOf(toolId, testId);
      const nm = prompt("Name for this form (for example “Period 2” or “Retake”):", `Form ${quiz.forms.length + 1}`);
      if (nm === null) return null;
      const r = await QuizForms.create(toolId, testId, nm);
      flush();
      openQrWindow(r.url + (window.QRStyles ? QRStyles.query(quiz.style) : ""));
      return r.form.name;
    },
    showQr(toolId, testId, formId) {
      const quiz = ScoringModule.quizOf(toolId, testId), f = quiz && quiz.forms.find((x) => x.id === formId);
      if (f && f.token) openQrWindow(QuizForms.urlFor(f.token) + (window.QRStyles ? QRStyles.query(quiz.style) : ""));
    },
    /** Brings in a form's answers and grades them. Returns a status line. */
    async getResponses(toolId, testId, formId) {
      const quiz = ScoringModule.quizOf(toolId, testId), f = quiz.forms.find((x) => x.id === formId);
      const r = await QuizForms.sync(toolId, testId, formId); flush();
      const n = new Set(quiz.submissions.filter((x) => x.form === formId).map((x) => x.sid)).size;
      return `${f ? f.name : "Form"}: ${n} student(s) have answered${r && r.expected ? ` of ${r.expected}` : ""}${isSurveyKind(quiz.kind) ? "" : "; graded"}.`;
    },
  };

  // ---------- hook into the Test & Quiz Bank view ----------
  const original = SCORING_TOOL_RENDERERS.testbank;
  SCORING_TOOL_RENDERERS.testbank = function (tool, container) {
    const testId = editing.get(tool.id);
    if (testId && ScoringModule.quizOf(tool.id, testId) && isTmpCourse()) return drawPage(tool, container, testId); // editing a quiz with no students
    // Quizzes are opened in Class Material → Quizzes; Scoring lists them and where their scores go.
    const there = shownElsewhere.get(tool.id);
    if (!(there && there.isConnected)) { shownElsewhere.delete(tool.id); editing.delete(tool.id); } // keep a page open in Class Material
    ScoringModule.testBankTests(tool.id).forEach((t) => { if (t.quiz) ScoringModule.normalizeQuiz(t); });
    if (window.PCPad) bridgePad(tool, container);
    else { original(tool, container); mergeBankView(tool, container); }
    // Keeps this course's quizzes in step with Class Material → Quizzes (a quiz fixed elsewhere arrives here).
    if (window.QTSBank && QTSBank.buildSection) QTSBank.buildSection(tool, container);
  };
})();

// ===== Keep the page where it was when a screen redraws itself (editing a quiz, autosave, QR status…) =====
// The scoring screens are rebuilt from scratch after most changes, which used to throw the page back toward the top
// and drop the cursor out of the box being typed in. This remembers the scroll position and the focused box
// (and its cursor) and puts them back after the redraw.
(function keepPlace() {
  const FIELDS = "input,textarea,select,[contenteditable=true],[contenteditable='']";
  const wrap = (name) => {
    const orig = window[name];
    if (typeof orig !== "function" || orig.__kept) return;
    const f = function () {
      const y = window.scrollY;
      const root = document.querySelector(".tab-panel:not([hidden])") || document.body;
      const ae = document.activeElement;
      let rec = null;
      try {
        if (ae && ae.matches && ae.matches(FIELDS) && root.contains(ae)) {
          rec = { i: Array.prototype.indexOf.call(root.querySelectorAll(FIELDS), ae), s: ae.selectionStart, e: ae.selectionEnd, tag: ae.tagName };
        }
      } catch (err) { rec = null; }
      const r = orig.apply(this, arguments);
      const restore = () => {
        try {
          if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
          if (rec && rec.i >= 0) {
            const n = root.querySelectorAll(FIELDS)[rec.i];
            if (n && n !== document.activeElement && n.tagName === rec.tag) {
              n.focus({ preventScroll: true });
              if (rec.s != null && typeof n.setSelectionRange === "function") n.setSelectionRange(rec.s, rec.e);
              if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
            }
          }
        } catch (err) { /* nothing to restore */ }
      };
      restore();
      requestAnimationFrame(restore);
      return r;
    };
    f.__kept = true;
    window[name] = f;
  };
  wrap("renderScoringToolView");
  wrap("renderScoring");
})();
