// ===== Scoring → Quiz Bank =====
// The one place to make, give and look at quizzes. Laid out like the teaching journal's pad: an index on the left,
// the open quiz on the right, a command strip on top, and Control / Stats / Settings at the bottom. A quiz's own
// page (1 Questions · 2 Results, and the QR Form Details screen, from quizbank.js) opens full width inside the pad. Scoring only
// chooses which quizzes count toward which Main Scores items.
// One list. Every quiz exists once (a Library item) and can be used in any number of courses; each course keeps its own
// students' answers, scores and QR codes. Editing a quiz anywhere changes it in every course that uses it, and answers
// already given are re-graded. A variation is a separate quiz: Duplicate. Built on the engine in qtsbank.js (QTSBank.core).
(function () {
  const CMX = window.ClassMaterial; if (!CMX) return;
  const mk = CMX.mk;
  const core = () => window.QTSBank && QTSBank.core;
  const KINDS = [["standard", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"], ["game", "Quiz Game"]];
  const F = { q: "", show: "courses", type: "" };
  // Class Material → Quiz Game: the same pad, listing Quiz Games (or every quiz), sorted by an attribute chosen in Control · Find
  let gm = false;
  const G = { show: "games", sort: "name", dir: "asc" };
  try { Object.assign(G, JSON.parse(localStorage.getItem("ggo-game-pad") || "{}")); } catch (e) {}
  const saveG = () => { try { localStorage.setItem("ggo-game-pad", JSON.stringify(G)); } catch (e) {} };
  const day = (iso) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` : ""; };
  const playable = (it) => { try { return window.QuizGame && QuizGame.usable ? QuizGame.usable(it).list.length : 0; } catch (e) { return 0; } };
  // Quiz game settings: meta-information on a quiz (library item .gameMeta), used for sorting and shown in Quiz Game
  const CEFR = ["Pre-A1", "A1", "A2", "B1", "B2", "C1", "C2"];
  const DIFF = ["Very easy", "Easy", "Medium", "Hard", "Very hard"];
  const META = [ // [key, label, kind]
    ["textbook", "Textbook", "text"], ["unit", "Chapter / unit", "text"], ["topic", "Topic", "text"], ["grammar", "Grammar", "text"],
    ["vocab", "Vocabulary", "text"], ["difficulty", "Difficulty", "diff"], ["cefr", "CEFR level", "cefr"], ["tags", "Other tags", "text"], ["notes", "Notes", "area"],
  ];
  const meta = (it) => (it && it.gameMeta) || {};
  const metaText = (it) => META.map(([k]) => meta(it)[k] || "").join(" ").toLowerCase();
  const metaShow = (it, k) => { const v = meta(it)[k]; if (v === undefined || v === null || v === "") return ""; return k === "difficulty" ? DIFF[v - 1] || "" : String(v); };
  const metaVal = (k) => (it) => { const v = meta(it)[k]; if (v === undefined || v === null || v === "") return null; return k === "cefr" ? CEFR.indexOf(v) : k === "difficulty" ? Number(v) : String(v); };
  /** Sort attributes: [label, value(it, c) (null = not set: always last), descending first?, how it's shown in the index] */
  const GSORT = {
    name: ["Name", (it) => String(it.name || "").toLowerCase(), false, null],
    textbook: ["Textbook", metaVal("textbook"), false, (it) => metaShow(it, "textbook") || "no textbook"],
    unit: ["Chapter / unit", metaVal("unit"), false, (it) => metaShow(it, "unit") || "no unit"],
    topic: ["Topic", metaVal("topic"), false, (it) => metaShow(it, "topic") || "no topic"],
    grammar: ["Grammar", metaVal("grammar"), false, (it) => metaShow(it, "grammar") || "no grammar"],
    difficulty: ["Difficulty", metaVal("difficulty"), false, (it) => metaShow(it, "difficulty") || "no difficulty"],
    cefr: ["CEFR level", metaVal("cefr"), false, (it) => metaShow(it, "cefr") || "no CEFR level"],
    last: ["Last played", (it) => (it.games && it.games[0] ? it.games[0].at : ""), true, (it) => (it.games && it.games[0] ? `last ${day(it.games[0].at)}` : "not played yet")],
    times: ["Times played", (it) => (it.games || []).length, true, (it) => `played ${(it.games || []).length}×`],
    players: ["Players (all games)", (it) => (it.games || []).reduce((a, g) => a + (g.players || 0), 0), true, (it) => `${(it.games || []).reduce((a, g) => a + (g.players || 0), 0)} players in all`],
    questions: ["Questions", (it, c) => c.qCount(it), true, null],
    playable: ["Playable questions", (it) => playable(it), true, (it) => `${playable(it)} playable`],
    updated: ["Last edited", (it) => it.updatedAt || it.createdAt || "", true, (it) => `edited ${day(it.updatedAt || it.createdAt)}`],
    created: ["Date made", (it) => it.createdAt || "", true, (it) => `made ${day(it.createdAt)}`],
    kind: ["Type", (it, c) => (isGame(it) ? "0" : "1") + c.kindKey(it.kind), false, null],
  };
  try { if (localStorage.getItem("ggo-quiz-show") === "quizzes") F.show = "quizzes"; } catch (e) {}
  let selCourse = null; // the course whose section the selected quiz was picked from (Courses view)
  let newOpen = false;  // the command strip's "+ New" box is open
  const HOMELESS = "__homeless"; // the Courses view's section of quizzes no course uses
  const GAMES = "__games"; // the Courses view's last section: Quiz Games, and any quiz that has been played as a game
  const isGame = (it) => it && it.kind === "game";
  const played = (it) => Array.isArray(it && it.games) && it.games.length > 0;
  let busy = false, note = "";
  const live = () => ScoringModule.currentCourseId;
  async function saveNow() { try { if (window.GGOAutosave && GGOAutosave.enabled()) await GGOAutosave.flush(); else await ScoringModule.save(); } catch (e) {} }
  const rebuildTabs = () => { try { if (typeof renderScoringToolTabs === "function") renderScoringToolTabs(); } catch (e) {} };
  // the quiz page open in the pad: { libId, view } (null = the index)
  let page = null, sel = null, padCtl = "filter";
  // View: normal (the quizzes listed full width, in the index's style; each opens its sections underneath) or
  // focused (the index beside the picked quiz's information). Each quiz's sections are coloured tabs under it.
  const QVIEWS = [["normal", "Expanded view", "Every quiz listed full width; its coloured tabs open its sections underneath"], ["focused", "Focused view", "The index beside the picked quiz's information"]];
  let qview = "focused"; // (the Expanded view is gone; the 🖥 Console takes its place)
  function setQView(k, host) { qview = k; try { localStorage.setItem("ggo-cmq-view2", k); } catch (e) {} draw(host, true); }
  const tabOpen = new Map(); // entry ("courseId|libId", "up|testId") -> its open tab (a section key); "" = closed
  function qviewMenu(host) {
    const w = mk("span", "pcp-viewwrap cmq-viewwrap"), cur = QVIEWS.find((x) => x[0] === qview);
    const menu = mk("div", "pcp-viewmenu"); menu.hidden = true; menu.setAttribute("role", "menu");
    const btn = b(`${cur[1]} ▾`, () => { menu.hidden = !menu.hidden; if (!menu.hidden) { const f = menu.querySelector("[aria-checked=true]"); if (f) f.focus(); } }, "btn btn-ghost btn-small pcp-viewbtn", "How the information is shown");
    btn.setAttribute("aria-haspopup", "menu");
    QVIEWS.forEach(([k, label, tip]) => {
      const it = mk("button", `pcp-viewitem${k === qview ? " on" : ""}`); it.type = "button"; it.setAttribute("role", "menuitemradio"); it.setAttribute("aria-checked", String(k === qview)); it.title = tip;
      it.append(mk("span", "pcp-viewcheck", k === qview ? "✓" : ""), mk("span", "", label));
      it.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = true; setQView(k, host); });
      menu.appendChild(it);
    });
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); menu.hidden = true; btn.focus(); } });
    w.append(btn, menu);
    return w;
  }
  document.addEventListener("click", (e) => { document.querySelectorAll(".cmq-viewwrap").forEach((w) => { if (!w.contains(e.target)) { const m = w.querySelector(".pcp-viewmenu"); if (m) m.hidden = true; } }); }, true);
  const UPLOADS = "__uploads"; let upSel = null; // the uploaded test shown ("import" = matching a new file's columns)
  try { padCtl = localStorage.getItem("ggo-quiz-pad-ctl") || "filter"; } catch (e) {}
  let hostEl = null;
  function openEditor(toolId, testId, view) {
    const t = ScoringModule.findTest(toolId, testId);
    if (t && t.libId) { sel = t.libId; page = { libId: t.libId, view: view || "build" }; }
    if (hostEl) draw(hostEl, true);
  }
  /** The open course's Test & Quiz Bank (made if the course has none). */
  function liveTool() {
    let tool = ScoringModule.tools.find((t) => t.type === "testbank");
    if (!tool) { tool = ScoringModule.addTool("testbank"); rebuildTabs(); }
    return tool;
  }
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // ---------- making ----------
  /** A new quiz is made in this course and put in the Library at once, so it can be used anywhere. */
  async function newQuiz(kind, label) {
    const c = core(), name = prompt(`${label} name:`, `${label} ${c.getLib().items.length + 1}`);
    if (name === null || !name.trim()) return "";
    if (kind === "game") { // Library only: played live, not graded in a course
      const t = { id: "tmp", name: name.trim(), quiz: { kind: "game", settings: { labelStyle: "upper", defaultOptions: 4 }, sections: [{ id: c.rid("sec"), title: "", questions: [] }] } };
      ScoringModule.normalizeQuiz(t);
      await c.libLoad(true);
      const item = c.newItem(t, t.name); c.getLib().items.push(item); await c.libSave();
      model = null; await openPage(item, "build");
      return null; // redraw: opens the editor
    }
    const tool = liveTool(), t = ScoringModule.addQuizTest(tool.id, name.trim(), kind);
    await c.addToLibrary({ courseId: live(), toolId: tool.id, id: t.id });
    await saveNow(); openEditor(tool.id, t.id);
    return "";
  }
  function uploadQuiz(done) {
    QuizSheet.pick(async (p, f) => {
      try {
        const tool = liveTool(), t = ScoringModule.addQuizTest(tool.id, p.name || f.name.replace(/\.[^.]+$/, ""), p.kind);
        Object.assign(t.quiz.settings, p.settings); t.quiz.sections = p.sections;
        ScoringModule.normalizeQuiz(t); ScoringModule.regradeQuiz(tool.id, t.id);
        await core().addToLibrary({ courseId: live(), toolId: tool.id, id: t.id });
        alert(QuizSheet.summary({ ...p, name: t.name })); await saveNow(); openEditor(tool.id, t.id);
      } catch (e) { done(`Couldn't make the quiz: ${e.message}`); }
    });
  }

  // ---------- one quiz's actions ----------
  /** Edits in this course when it uses the quiz (students here are re-graded live); otherwise in the no-students editor. */
  async function editQuiz(item, uses) {
    const here = uses.find((u) => u.courseId === live());
    if (here) { openEditor(here.toolId, here.id); return ""; }
    return openPage(item, "build");
  }
  /** Tick the courses that should use this quiz. Unticking a course removes the quiz (and its answers) from it. */
  async function useInCourses(item, uses, model) {
    const c = core();
    const byCourse = new Map();
    uses.forEach((u) => { if (!byCourse.has(u.courseId)) byCourse.set(u.courseId, []); byCourse.get(u.courseId).push(u); });
    const picked = await c.dialog((box, done) => {
      box.appendChild(mk("h3", "", `Use “${item.name}” in…`));
      box.appendChild(mk("p", "hint", "Each course runs the same quiz with its own students, answers, scores and QR codes. Changes to the questions reach every course ticked here."));
      const boxes = model.courses.map((co) => {
        const l = mk("label", "qts-check"), cb = mk("input"); cb.type = "checkbox"; cb.value = co.id; cb.checked = byCourse.has(co.id);
        const here = byCourse.get(co.id) || [], ans = here.reduce((a, u) => a + (u.d.answers || 0), 0);
        l.append(cb, mk("span", "", `${co.name}${co.id === live() ? " (this course)" : ""}${ans ? ` — ${plural(ans, "student")} answered` : ""}`));
        box.appendChild(l); return cb;
      });
      const acts = mk("div", "qts-actions");
      const no = mk("button", "btn btn-ghost", "Cancel"); no.type = "button"; no.addEventListener("click", () => done(null));
      const go = mk("button", "btn btn-primary", "Save"); go.type = "button";
      go.addEventListener("click", () => done(new Set(boxes.filter((b) => b.checked).map((b) => b.value))));
      acts.append(no, go); box.appendChild(acts);
    });
    if (!picked) return "";
    const add = model.courses.filter((co) => picked.has(co.id) && !byCourse.has(co.id));
    const drop = [...byCourse.entries()].filter(([cid]) => !picked.has(cid));
    const open = drop.filter(([, us]) => us.some((u) => u.d.qr));
    if (open.length) throw new Error(`close the QR code in ${open.map(([cid]) => (model.courses.find((x) => x.id === cid) || {}).name || cid).join(", ")} first`);
    const lost = drop.reduce((a, [, us]) => a + us.reduce((b, u) => b + (u.d.answers || 0), 0), 0);
    if (lost && !confirm(`Remove “${item.name}” from ${plural(drop.length, "course")}?\n\n${plural(lost, "student")}' answers and scores for it will be deleted there. The quiz itself stays in your list.`)) return "";
    await c.libLoad(true);
    const it = c.itemById(item.id); if (!it) throw new Error("That quiz no longer exists.");
    const errs = [];
    for (const co of add) {
      try {
        const toolId = co.id === live() ? liveTool().id : co.tools.length ? co.tools[0].toolId : "__new";
        await c.courseAdd(co.id, toolId, c.useOf(it, it.name));
      } catch (e) { errs.push(`${co.name}: ${e.message}`); }
    }
    for (const [, us] of drop) for (const u of us) { try { await c.courseRemove(u.courseId, u.toolId, u.id); } catch (e) { errs.push(`${u.courseName}: ${e.message}`); } }
    if (add.some((co) => co.id === live()) || drop.some(([cid]) => cid === live())) rebuildTabs();
    const parts = [];
    if (add.length) parts.push(`added to ${plural(add.length, "course")}`);
    if (drop.length) parts.push(`removed from ${plural(drop.length, "course")}`);
    return `${parts.length ? `“${it.name}” ${parts.join(", ")}.` : "No change."}${errs.length ? ` Couldn't change: ${errs.join("; ")}` : ""}`;
  }
  /** A separate quiz with the same questions, used in no course yet. */
  async function duplicate(item) {
    const c = core(), lib = await c.libLoad(true);
    if (lib.items.length >= c.MAX_LIB) throw new Error(`you have reached the limit of ${c.MAX_LIB} quizzes`);
    const src = c.itemById(item.id); if (!src) throw new Error("That quiz no longer exists.");
    const name = prompt("Name for the copy:", `${src.name} (copy)`); if (name === null || !name.trim()) return "";
    lib.items.push(c.newItem(c.itemTest(src), name.trim())); await c.libSave();
    return isGame(src) ? `“${name.trim()}” made (in Quiz Games).` : `“${name.trim()}” made. It's a separate quiz: use “Use in…” to add it to courses.`;
  }
  /** One name everywhere: renames the quiz and its copy in every course. */
  async function rename(item, uses) {
    const c = core(), v = prompt("New name:", item.name); if (v === null || !v.trim()) return "";
    await c.libLoad(true); const it = c.itemById(item.id); if (!it) throw new Error("That quiz no longer exists.");
    it.name = v.trim(); await c.libSave();
    for (const u of uses) { try { await c.editCourseTest(u, (t) => { t.name = it.name; }); } catch (e) {} }
    if (uses.some((u) => u.courseId === live())) rebuildTabs();
    return "Renamed.";
  }
  async function remove(item, uses, model) {
    if (uses.length) {
      const names = [...new Set(uses.map((u) => u.courseName))].join(", ");
      throw new Error(`it's used in ${names}. Untick those courses in “Use in…” first`);
    }
    if (!confirm(`Delete “${item.name}”? No course uses it.`)) return "";
    const c = core(), lib = await c.libLoad(true);
    lib.items = lib.items.filter((x) => x.id !== item.id); await c.libSave();
    return "Deleted.";
  }

  /** Adds the quiz to this course (one step), so it can be given here. */
  async function useHere(item) {
    const c = core();
    await c.libLoad(true);
    const it = c.itemById(item.id); if (!it) throw new Error("That quiz no longer exists.");
    await c.courseAdd(live(), liveTool().id, c.useOf(it, it.name));
    rebuildTabs();
  }
  /** This course's copy of a quiz: { toolId, id } or null. */
  function hereOf(libId) {
    for (const t of ScoringModule.tools.filter((x) => x.type === "testbank")) {
      const test = ((t.config && t.config.tests) || []).find((x) => x.libId === libId && x.quiz);
      if (test) return { toolId: t.id, id: test.id };
    }
    return null;
  }
  /** Opens a quiz's page (Questions / QR Form Details / Results) in the pad; adds the quiz to this course first when giving it. */
  async function openPage(item, view) {
    let here = hereOf(item.id);
    if (!here && view !== "build") { await useHere(item); model = null; here = hereOf(item.id); }
    if (!here) { // not used in this course: edit a copy with no students, right here
      const sc = await core().scratchOpen(item.id);
      sel = item.id; selCourse = isGame(item) ? GAMES : live(); page = { libId: item.id, view: "build", scratch: sc };
      return null;
    }
    sel = item.id; selCourse = live(); page = { libId: item.id, view };
    return null;
  }
  /** Goes to another course and opens this quiz there. */
  async function goToCourse(courseId, libId) {
    const co = (CoursesModule.courses || []).find((x) => x.id === courseId);
    if (!co) throw new Error("that course isn't available");
    if (window.GGOAutosave && GGOAutosave.enabled()) await GGOAutosave.flush();
    await openCourseDetail(co);
    model = null; F.show = "courses";
    CMX.openQuiz(libId, null);
    return "";
  }
  /** Leaves a quiz's page. A copy being edited outside the course asks whether to save changes first. */
  async function leavePage(host) {
    const sc = page && page.scratch;
    if (sc) {
      if (core().scratchDirty(sc)) {
        if (confirm(`Save your changes to “${sc.name || "this quiz"}” before closing?\n\nOK saves them (every course using the quiz gets them). Cancel closes without saving.`)) {
          try { note = await core().scratchSave(sc); model = null; } catch (e) { say(`Couldn't save: ${e.message}`); return false; }
        }
      }
      core().scratchClose(sc);
    }
    page = null;
    await draw(host, !!model);
    return true;
  }

  // ---------- drawing: the pad ----------
  let statusEl = null, model = null, pendingHost = null, shut = new Set();
  const say = (t) => { note = t || ""; if (statusEl) statusEl.textContent = note; if (QC && note && window.GGOConsole) GGOConsole.status(note); };
  const act = (host, fn) => async () => { try { const m = await fn(); if (m) note = m; else if (m === "") return; if (m !== null) model = null; await draw(host, m === null); } catch (e) { say(`Couldn't do that: ${e.message}`); } };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(); }); return x; };
  const pct = (x) => (x == null ? "—" : `${Math.round(x)}%`);
  const kindShort = { quiz: "Quiz", answers: "Answers", survey: "Survey", formative: "Formative", game: "Game" };

  /** The journal pad's Tron styling, applied to this pad too (same class names), so the two always match. Only the
   *  Tron: Legacy rules are copied: in other themes the journal is a book, and this pad uses its own plain layout. */
  CMX.mirrorPadCss = () => mirrorPadCss(); // the Slideshows / Worksheets pads use the same look
  function mirrorPadCss() {
    if (document.getElementById("cmq-pad-mirror")) return;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, ":is(#classmaterial-panel, #scoring-panel) .cmq-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "cmq-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
  }

  function gameCommand(host, shown) {
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", String(shown)), mk("span", "pad-readout-label", G.show === "games" ? "Quiz Games" : "Quizzes"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const show = mk("div", "pad-group"); show.dataset.label = "Show";
    [["games", "Quiz Games", "Quiz Games, and quizzes that have been played as a game"], ["all", "All quizzes", "Every quiz: any quiz with multiple-choice questions can be played"]].forEach(([k, l, tip]) => {
      const x = b(l, () => { G.show = k; saveG(); draw(host, true); }, `btn btn-small ${G.show === k ? "btn-primary" : "btn-ghost"}`, tip);
      x.setAttribute("aria-pressed", String(G.show === k)); show.appendChild(x);
    });
    const create = mk("div", "pad-group"); create.dataset.label = "Create";
    create.appendChild(b("+ New Quiz Game", act(host, () => newQuiz("game", "Quiz Game")), "btn btn-small btn-ghost", "A quiz made only for playing live on students' phones (not graded in a course)"));
    main.append(show, create); bar.append(ro, main); cmd.append(strip, bar);
    return cmd;
  }
  function commandStrip(host, shown) {
    if (gm) return gameCommand(host, shown);
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", String(shown)), mk("span", "pad-readout-label", "Quizzes"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const create = mk("div", "pad-group"); create.dataset.label = "Create";
    // "+ New" opens a shaded box to its right (pushing the rest along) with the kinds of quiz
    const nb = b(newOpen ? "+ New ◂" : "+ New ▸", () => { newOpen = !newOpen; draw(host, true); }, `btn btn-small ${newOpen ? "btn-primary" : "btn-ghost"}`, "Make a new quiz, answer collection or survey");
    nb.setAttribute("aria-expanded", String(newOpen));
    create.appendChild(nb);
    if (newOpen) {
      const box = mk("div", "cmq-newbox"); box.setAttribute("role", "menu");
      KINDS.forEach(([k, l]) => box.appendChild(b(l, act(host, () => { newOpen = false; return newQuiz(k, l); }), "btn btn-ghost btn-small")));
      create.appendChild(box);
    }
    if (window.QuizSheet) create.appendChild(b("Upload from sheet", () => uploadQuiz((m) => say(m)), null, "Make a new quiz from a filled-in CSV or Excel sheet."));
    // scores marked outside GGO (a paper test, another app): one test per file, matched to the roster
    const up = mk("div", "pad-group"); up.dataset.label = "Uploaded scores";
    const fi = mk("input"); fi.type = "file"; fi.accept = ".csv,.xlsx,.xls"; fi.hidden = true;
    fi.addEventListener("change", async () => {
      const file = fi.files[0]; fi.value = ""; if (!file) return;
      const tool = liveTool();
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
        if (rawRows.length < 2) throw new Error("The file needs a header row and at least one row of scores.");
        const fresh = { fileName: file.name, rawRows, headerRow: 1, name: file.name.replace(/\.[^.]+$/, ""), maxPoints: "", nameCol: -1, idCol: -1, scoreCol: -1 };
        applyTestBankGuess(fresh);
        testBankImports.set(tool.id, fresh); testBankStatus.delete(tool.id);
        upSel = "import"; sel = null; selCourse = UPLOADS;
      } catch (err) { say(`Couldn't read that file: ${err.message}`); return; }
      draw(host, true);
    });
    up.append(fi, b("Upload scores (CSV / Excel)", () => fi.click(), null, "Scores for one test marked outside GGO (a paper test, another app): match them to the roster, then use them in Main Scores"));
    const show = mk("div", "pad-group"); show.dataset.label = "Show";
    [["courses", "Courses", "The index lists quizzes course by course"], ["quizzes", "Quizzes", "The index lists every quiz; the courses using it show beside it"]].forEach(([k, l, tip]) => {
      const x = b(l, () => { F.show = k; try { localStorage.setItem("ggo-quiz-show", k); } catch (e) {} draw(host, true); }, `btn btn-small ${F.show === k ? "btn-primary" : "btn-ghost"}`, tip);
      x.setAttribute("aria-pressed", String(F.show === k)); show.appendChild(x);
    });
    main.append(show, create, up); bar.append(ro, main); cmd.append(strip, bar);
    return cmd;
  }
  function controlScreen(host, shown, total) {
    const bar = mk("div", "jr-sf jr-pad-ctl");
    const top = mk("div", "jr-sf-top");
    top.append(mk("b", "", "Control · Find"), mk("span", "hint", shown === total ? `${total} quiz${total === 1 ? "" : "zes"}` : `Showing ${shown} of ${total}`));
    if (F.q || F.type) top.appendChild(b("Clear", () => { F.q = ""; F.type = ""; draw(host, true); }));
    bar.appendChild(top);
    const g = mk("div", "jr-sf-grid"); bar.appendChild(g);
    const lab = (t, el) => { const l = mk("label", "", t); l.appendChild(el); g.appendChild(l); return el; };
    const ts = mk("select");
    [["", "All types"], ["quiz", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"], ["game", "Quiz Game"]].forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; ts.appendChild(o); });
    ts.value = F.type; ts.addEventListener("change", () => { F.type = ts.value; draw(host, true); });
    lab("Type", ts);
    if (gm) { // sort the index by an attribute of the quiz
      const ss = mk("select"); ss.className = "cmq-sort";
      Object.entries(GSORT).forEach(([k, v]) => { const o = mk("option", "", v[0]); o.value = k; ss.appendChild(o); });
      ss.value = GSORT[G.sort] ? G.sort : "name";
      ss.addEventListener("change", () => { G.sort = ss.value; G.dir = GSORT[ss.value][2] ? "desc" : "asc"; saveG(); draw(host, true); });
      lab("Sort by", ss);
      const ds = mk("select"); ds.className = "cmq-dir";
      [["asc", G.sort === "name" || G.sort === "kind" ? "A → Z" : "Lowest / oldest first"], ["desc", G.sort === "name" || G.sort === "kind" ? "Z → A" : "Highest / newest first"]].forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; ds.appendChild(o); });
      ds.value = G.dir; ds.addEventListener("change", () => { G.dir = ds.value; saveG(); draw(host, true); });
      lab("Order", ds);
    }
    const si = mk("input"); si.type = "search"; si.placeholder = gm ? "name, textbook, topic…" : "quiz name…"; si.value = F.q; si.className = "cmq-search";
    si.addEventListener("input", () => { F.q = si.value; const pos = si.selectionStart; draw(host, true).then(() => { const n = host.querySelector(".cmq-search"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }); });
    lab("Search", si);
    const rf = mk("label", "", "Refresh"); rf.appendChild(b("↻ Reload", () => { model = null; draw(host); }, "btn btn-ghost btn-small", "Read the quiz list again (for changes made on another computer)")); g.appendChild(rf);
    return bar;
  }
  function footBar(host, open, shown) {
    const foot = mk("div", "jr-stage-foot");
    const bars = mk("span", "jr-sf-bars jr-pad-bars"); bars.setAttribute("role", "tablist");
    (gm ? [["filter", "Control"], ["stats", "Games played"]] : [["filter", "Control"], ["stats", "Stats"], ["settings", "Settings"]]).forEach(([k, label]) => {
      const x = mk("button", `jr-pad-bar${padCtl === k ? " on" : ""}`); x.type = "button";
      x.setAttribute("role", "tab"); x.setAttribute("aria-selected", String(padCtl === k));
      x.append(mk("i"), mk("span", "", label));
      x.addEventListener("click", async () => { padCtl = k; try { localStorage.setItem("ggo-quiz-pad-ctl", k); } catch (e) {} if (page) await leavePage(host); else draw(host, true); });
      bars.appendChild(x);
    });
    foot.append(mk("span", "", "Link"), bars, mk("span", "", open ? `Quiz ${shown.findIndex((x) => x.it.id === open.id) + 1} of ${shown.length}` : `${shown.length} quizzes`));
    return foot;
  }
  /** Stats (this course's quizzes) or Settings, covering the screen. */
  function gameStats(host, all) {
    const box = mk("div", "jr-pad-screen jr-pad-alt");
    const top = mk("div", "jr-pad-dethead");
    top.append(mk("span", "jr-pad-dlabel", "Games played · every quiz"), b("◂ Quiz Game", () => { padCtl = "filter"; draw(host, true); }, "jr-pad-back"));
    const body = mk("div", "jr-pad-ctl-body jr-pad-alt-body");
    const games = all.flatMap(({ it }) => (it.games || []).map((g) => ({ it, g }))).sort((a, z) => String(z.g.at).localeCompare(String(a.g.at)));
    if (!games.length) body.appendChild(mk("p", "hint", "No games played yet. When a game reaches its final results, it's listed here."));
    else {
      const tb = mk("table", "cmq-stats cmq-games"), hr = mk("tr");
      ["Date", "Quiz", "Course", "Players", "Questions", "Winners"].forEach((x) => hr.appendChild(mk("th", "", x)));
      tb.appendChild(hr);
      games.forEach(({ it, g }) => {
        const d = new Date(g.at), tr = mk("tr");
        const nm = mk("td", "cmq-link", it.name); nm.addEventListener("click", () => { padCtl = "filter"; sel = it.id; selCourse = GAMES; draw(host, true); });
        tr.append(mk("td", "", `${day(g.at)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`), nm, mk("td", "", g.courseName || "—"),
          mk("td", "", String(g.players || 0)), mk("td", "", String(g.questions || "")), mk("td", "", (g.top || []).map((p, i) => `${["🥇", "🥈", "🥉"][i]} ${p.n}`).join("  ")));
        tb.appendChild(tr);
      });
      body.appendChild(tb);
    }
    box.append(top, body);
    return box;
  }
  function altScreen(host, all) {
    if (gm) return gameStats(host, all);
    const box = mk("div", "jr-pad-screen jr-pad-alt");
    const top = mk("div", "jr-pad-dethead");
    top.append(mk("span", "jr-pad-dlabel", padCtl === "stats" ? "Stats · This course" : "Settings · Quizzes"),
      b("◂ Quizzes", () => { padCtl = "filter"; try { localStorage.setItem("ggo-quiz-pad-ctl", "filter"); } catch (e) {} draw(host, true); }, "jr-pad-back"));
    box.appendChild(top);
    const body = mk("div", "jr-pad-ctl-body jr-pad-alt-body");
    if (padCtl === "stats") {
      const mine = all.map(({ it }) => ({ it, here: hereOf(it.id) })).filter((x) => x.here);
      body.appendChild(mk("h4", "", "Quizzes in this course"));
      if (!mine.length) body.appendChild(mk("p", "hint", "This course doesn't use any quizzes yet."));
      else {
        const tb = mk("table", "cmq-stats"), hr = mk("tr");
        ["Quiz", "Type", "Questions", "Students", "Average", "High", "Low", "QR"].forEach((x) => hr.appendChild(mk("th", "", x)));
        tb.appendChild(hr);
        mine.forEach(({ it, here }) => {
          const sm = QuizPage.summary(here.toolId, here.id) || {};
          const tr = mk("tr");
          const nm = mk("td", "cmq-link", it.name); nm.addEventListener("click", () => { padCtl = "filter"; sel = it.id; draw(host, true); });
          tr.append(nm, mk("td", "", kindShort[core().kindKey(it.kind)] || ""), mk("td", "", String(sm.questions || 0)), mk("td", "", String(sm.students || 0)),
            mk("td", "", sm.survey ? "—" : pct(sm.avg)), mk("td", "", sm.survey ? "—" : pct(sm.hi)), mk("td", "", sm.survey ? "—" : pct(sm.lo)), mk("td", "", sm.openForms && sm.openForms.length ? "open" : "—"));
          tb.appendChild(tr);
        });
        body.appendChild(tb);
        body.appendChild(mk("p", "hint", "Percentages use each student's attempt that counts (best, latest or first, as each quiz is set)."));
      }
    } else {
      body.appendChild(mk("h4", "", "Make quizzes from a sheet"));
      body.appendChild(mk("p", "hint", "Fill in a CSV or Excel sheet (one row per question) and use “Upload from sheet” in the command strip. The example shows what to type where."));
      const r1 = mk("div", "cmq-row");
      if (window.QuizSheet) r1.append(b("Upload from sheet", () => uploadQuiz((m) => say(m))), b("Download example sheet", () => QuizSheet.example("standard")));
      body.appendChild(r1);
      body.appendChild(mk("h4", "", "Grading"));
      body.appendChild(mk("p", "hint", "A quiz's scores reach Main Scores through the Items it counts toward (the Gateway in its QR forms, in Quiz information)."));
      body.appendChild(mk("h4", "", "Look of the student QR form"));
      body.appendChild(mk("p", "hint", "Each quiz has its own style: open a quiz and use “Style”."));
    }
    box.appendChild(body);
    return box;
  }
  // ---------- the right-hand screen ----------
  const isSurveyKind2 = (k) => k === "survey" || k === "formative";
  function quizHead(body, c, it, uses, courseId) {
    const isSurvey = isSurveyKind2(it.kind);
    body.appendChild(mk("h3", "cmq-title", it.name || "(untitled)"));
    body.appendChild(mk("p", "cmq-meta", `${c.KIND_LABEL[c.kindKey(it.kind)]} · ${c.qCount(it)} question${c.qCount(it) === 1 ? "" : "s"}${isSurvey ? "" : ` · ${it.max == null ? "—" : it.max} points`}`));
    const row = courseId && uses.find((u) => u.courseId === courseId);
    if (row && c.isStale(row.d, it)) body.appendChild(mk("p", "qts-badge qts-stale", row.d.qr ? "Changes waiting: they apply there when that course's QR code closes." : "Updating…"));
  }
  function usedChips(c, it, uses) {
    const cid = live(), used = mk("div", "cmq-used"); used.appendChild(mk("strong", "", "Used in: "));
    if (!uses.length) used.appendChild(mk("span", "hint", "no course"));
    [...new Map(uses.map((u) => [u.courseId, u])).values()].sort((a, z) => (a.courseId === cid ? -1 : z.courseId === cid ? 1 : a.courseName.localeCompare(z.courseName))).forEach((u) => {
      const waiting = c.isStale(u.d, it);
      const chip = mk("span", `cmq-chip${u.courseId === cid ? " cmq-here" : ""}${waiting ? " qts-stale" : ""}`, `${u.courseName}${u.d.answers ? ` · ${u.d.answers}` : ""}`);
      chip.title = `${u.d.answers || 0} student(s) answered${u.d.qr ? " · QR open" : ""}${waiting ? " · changes waiting" : ""}`;
      used.appendChild(chip);
    });
    return used;
  }
  function actionsRow(host, c, it, uses, withEdit) {
    const acts = mk("div", "cmq-row");
    if (withEdit) acts.appendChild(b("Edit questions", act(host, () => openPage(it, "build")), "btn btn-ghost btn-small", "Edit the questions. Every course using this quiz gets the change; answers already given are re-graded."));
    acts.appendChild(b("Use in other courses…", act(host, () => useInCourses(it, uses, model)), "btn btn-ghost btn-small", "Choose the courses that use this quiz"));
    acts.appendChild(b("Duplicate", act(host, () => duplicate(it)), "btn btn-ghost btn-small", "A separate quiz with the same questions (for a variation)"));
    if (window.QRStyles && QRStyles.menuButton) {
      acts.appendChild(QRStyles.menuButton(() => it.style || null, async (st) => {
        await c.libLoad(true); const x = c.itemById(it.id); if (!x) return;
        x.style = st || undefined; x.hash = c.hashOf(c.itemTest(x)); x.rev += 1; x.updatedAt = new Date().toISOString();
        await c.libSave(); await c.syncPass(x.id); model = null; draw(host);
      }, say, "btn btn-ghost btn-small"));
    }
    const ex = c.exportMenuItems({ courseId: c.LIB, toolId: "", id: it.id, d: { kind: c.kindKey(it.kind) } }, say);
    acts.appendChild(c.menuButton("More", () => [
      { label: "Rename…", onClick: act(host, () => rename(it, uses)) },
      ...(ex.length ? ["-", ...ex.map((x) => ({ ...x, label: `Export: ${x.label}` }))] : []),
      "-",
      { label: "Delete…", onClick: act(host, () => remove(it, uses, model)) },
    ]));
    return acts;
  }
  /** "Close QR" buttons for this course's open forms of a quiz (responses are collected first, then the form closes). */
  function closeQrButtons(host, here, it) {
    const quiz = ScoringModule.quizOf(here.toolId, here.id);
    return ((quiz && quiz.forms) || []).filter((f) => f.open && f.token).map((f) => b(`Close QR: ${f.name}`, act(host, async () => {
      if (!confirm(`Close “${f.name}” for “${it.name}”?\n\nIts responses are collected first and kept here; then its link and QR code stop working.`)) return "";
      say(`Collecting “${f.name}”'s responses and closing…`);
      await QuizFormsModule.close(here.toolId, here.id, f.id);
      await saveNow();
      return `“${f.name}” closed. Its answers are kept.`;
    }), "btn btn-ghost btn-small cmq-close-qr", "Collect this form's responses, then stop its link and QR code"));
  }
  // ---------- QR forms of a quiz (in this course): the gateway table, like the Presentation Calc's ----------
  const qgData = new Set(); // forms whose answers are shown (View Answers)
  /** The quiz's Gateway (the same panel as a Presentation Calc project's): QR forms in (Scoring mode) → View Scores → Main Scores out. */
  function quizGatewayBox(host, here, it, quiz, isSurvey, mode, ensure, regrade, test) {
    const roster = (window.RosterModule && RosterModule.students) || [];
    if (isSurvey) return GGOGateway.build({ key: `q|${here.id}`, out: { links: [], none: "Surveys aren't scored, so nothing goes to Main Scores.", editor: () => mk("p", "hint", "Surveys aren't scored.") } });
    const links = QuizPage.bridge(here.toolId, here.id), sc = (test && test.scores) || {}, max = Number(test && test.maxPoints) || 0;
    const n = roster.filter((st) => sc[st.id] !== undefined).length;
    return GGOGateway.build({
      key: `q|${here.id}`,
      sub: `the QR forms' scores (${ScoringModule.quizModeLabel(quiz)}) → Main Scores`,
      scores: () => { const box = mk("div", "pres-gw-box"); box.appendChild(mk("p", "hint", `${ScoringModule.quizModeLabel(quiz)}${max ? ` · out of ${max}` : ""}.`)); box.appendChild(GGOGateway.studentTable(roster.slice().sort((a, z) => (Number(a.classNumber) || 1e9) - (Number(z.classNumber) || 1e9)).map((st) => ({ st, value: sc[st.id] === undefined ? null : Number(sc[st.id]), max })))); return box; },
      out: { links, status: links.length ? `Live: ${n} of ${roster.length} student${roster.length === 1 ? "" : "s"} have a score going through.` : "", editor: () => QuizPage.bridgeEditor(here.toolId, here.id, async () => { await saveNow(); draw(host, true); }) },
    });
  }
  /** Mark sheets (print / read scans) for a quiz in this course; saved scans become a paper form. */
  function openMarkSheets(host, here, it, quiz, tab, formId) {
    if (!window.OMR) return;
    const course = window.CoursesModule && window.RosterModule ? CoursesModule.find(RosterModule.currentCourseId) : null;
    OMR.open(quiz, { quizName: it.name || (ScoringModule.findTest(here.toolId, here.id) || {}).name, courseName: course ? course.name : "", formId, save: saveNow,
      onSaved: async (form, n) => { ScoringModule.regradeQuiz(here.toolId, here.id); await saveNow(); say(`${n} sheet${n === 1 ? "" : "s"} saved to “${form.name}”.`); draw(host, true); } }, tab);
  }
  /** The quiz's moving parts: its mode, and how a change to it is saved and re-graded. */
  function quizParts(host, here, quiz) {
    const test = ScoringModule.findTest(here.toolId, here.id), mode = ScoringModule.quizMode(quiz);
    const ensure = () => (quiz.mode || (quiz.mode = { type: "standard", compare: "gain", average: "skip" }));
    const regrade = async (msg) => { ScoringModule.regradeQuiz(here.toolId, here.id); await saveNow(); if (msg) say(msg); draw(host, true); };
    return { test, mode, ensure, regrade };
  }
  /** The Bridge section: the quiz's Gateway (QR forms in → View Scores → Main Scores out). */
  function quizBridge(host, here, it, quiz, isSurvey) {
    const { test, mode, ensure, regrade } = quizParts(host, here, quiz);
    return quizGatewayBox(host, here, it, quiz, isSurvey, mode, ensure, regrade, test);
  }
  function quizGateway(host, here, it, quiz, isSurvey) {
    const forms = quiz.forms || [], { test, mode, ensure, regrade } = quizParts(host, here, quiz), mt = mode ? mode.type : null;
    const ticks = !isSurvey && ["fill", "compare", "average"].includes(mt);
    const outer = mk("div", "pres-ds-outer cmq-gw");
    const table = mk("table", "roster-table pres-dataset-table cmq-qgtable");
    table.innerHTML = `<colgroup><col class="c-use"><col class="c-name"><col class="c-qr"><col class="c-when"><col class="c-resp"></colgroup><thead><tr class="pres-gw-cols"><th>${ticks ? "Counts" : isSurvey ? "" : "In use"}</th><th>QR form</th><th>QR code</th><th>Last updated</th><th>Responses</th></tr></thead>`;
    outer.appendChild(table);
    if (!forms.length) { const tb = mk("tbody"), tr = mk("tr"), td = mk("td", "hint", "No QR forms yet. A QR form is one sitting (a class period or a retake): “＋ Launch QR form” below."); td.colSpan = 5; tr.appendChild(td); tb.appendChild(tr); table.appendChild(tb); return outer; }
    const ticked = forms.filter((f) => f.counts !== false), useId = ScoringModule.quizModeForm(quiz);
    forms.forEach((f) => {
      const mine = quiz.submissions.filter((x) => x.form === f.id), n = new Set(mine.map((x) => x.sid)).size;
      const tbody = mk("tbody", `pres-ds-set${!ticks && !isSurvey && f.id === useId ? " pres-dataset-inuse" : ""}`);
      const tr = mk("tr", "pres-ds-info"), tr2 = mk("tr", "pres-ds-actions"), tr3 = mk("tr", "pres-ds-trayrow");
      // In use / Counts
      const useTd = mk("td", "pres-ds-use"); useTd.rowSpan = 3;
      if (isSurvey) {} else if (ticks) {
        const l = mk("label", "pres-ds-count"), c = mk("input"); c.type = "checkbox"; c.checked = f.counts !== false;
        c.addEventListener("change", () => { f.counts = c.checked; regrade(`“${f.name}” ${c.checked ? "counts" : "no longer counts"}.`); });
        l.append(c, document.createTextNode("Counts")); useTd.appendChild(l);
        if (mt === "compare" && c.checked && ticked.length >= 2) { const i = ticked.indexOf(f); if (i === 0 || i === ticked.length - 1) useTd.appendChild(mk("div", "pres-ds-tag", i === 0 ? "Before" : "After")); }
      } else if (f.id === useId) useTd.appendChild(mk("span", "pres-inuse-badge", mt === "manual" ? "● Default" : "● In use"));
      else useTd.appendChild(b(mt === "manual" ? "Make default" : "Use this form", () => { ensure().form = f.id; regrade(`“${f.name}” is ${mt === "manual" ? "the default form" : "the form that counts"}.`); }, "btn btn-ghost btn-small"));
      tr.appendChild(useTd);
      const nameTd = mk("td"), ni = mk("input", "pres-dataset-name"); ni.type = "text"; ni.value = f.name; ni.title = "Rename this QR form";
      ni.addEventListener("change", async () => { if (!ni.value.trim()) { ni.value = f.name; return; } f.name = ni.value.trim(); await saveNow(); });
      nameTd.appendChild(ni); tr.appendChild(nameTd);
      tr.appendChild(mk("td", f.open ? "pres-qr-open" : "", f.paper ? "Paper" : f.open ? "Open" : "Closed"));
      const last = mine.map((x) => x.at).filter(Boolean).sort().pop() || f.createdAt;
      const when = last ? new Date(last) : null;
      const wt = mk("td", "", when && !isNaN(when) ? when.toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
      if (when && !isNaN(when)) wt.title = when.toLocaleString();
      tr.appendChild(wt);
      tr.appendChild(mk("td", "", `${n}${mine.length > n ? ` (${mine.length} tries)` : ""}`));
      // main line: Show QR Code (Add scans); then all its settings, always shown, one labelled line each
      const actionsTd = mk("td", "pres-ds-buttons"); actionsTd.colSpan = 4;
      if (f.open) actionsTd.appendChild(b("Show QR Code", () => QuizPage.showQr(here.toolId, here.id, f.id), "btn btn-ghost btn-small"));
      if (f.paper) actionsTd.appendChild(b("Add scans", () => openMarkSheets(host, here, it, quiz, "scan", f.id), "btn btn-ghost btn-small", "Read more scanned mark sheets into this form (a student's new sheet replaces their old one)"));
      tr2.append(actionsTd);
      const trayTd = mk("td"); trayTd.colSpan = 4;
      const tray = mk("div", "pres-ds-tray pres-cs open pres-cs-flat"), trayIn = mk("div", "pres-ds-trayin");
      const sec = (key, title) => { // a labelled line (the label on the left, like Counted by)
        const box = mk("div", `pres-cs-sec pres-cs-sec-${key}`), bd = mk("div", "pres-cs-secbody");
        box.append(mk("span", "pres-cs-label", title), bd); trayIn.appendChild(box); return bd;
      };
      const lineOf = (parent, ...els) => { const l = mk("div", "pres-cs-line"); l.append(...els.filter(Boolean)); parent.appendChild(l); return l; };
      // Responses: Get responses · View answers (opens right below)
      const sr = sec("responses", "Responses");
      const dataBox = mk("div", "pres-cs-data");
      const viewB = b(qgData.has(f.id) ? "Hide Answers" : "View Answers", () => { const on = !qgData.has(f.id); if (on) qgData.add(f.id); else qgData.delete(f.id); showData(on); }, "btn btn-ghost btn-small", "Who answered on this form, their tries and their score on it");
      const showData = (on) => {
        dataBox.textContent = ""; viewB.textContent = on ? "Hide Answers" : "View Answers"; if (!on) return;
        const sids = [...new Set(mine.map((x) => x.sid))];
        if (!sids.length) { dataBox.appendChild(mk("p", "hint", "No answers on this form yet.")); return; }
        const total = ScoringModule.quizTotal(quiz), tb = mk("table", "attendance-table pres-gw-table"), hr = mk("tr");
        ["School ID", "Name", "Tries", ...(isSurvey ? [] : ["Score on this form"])].forEach((x) => hr.appendChild(mk("th", "", x)));
        const thd = mk("thead"); thd.appendChild(hr); tb.appendChild(thd);
        const body = mk("tbody");
        sids.forEach((sid) => {
          const list = mine.filter((x) => x.sid === sid), nm = (list.find((x) => x.name) || {}).name || "";
          const tr = mk("tr"); tr.append(mk("td", "", sid), mk("td", "", nm), mk("td", "", String(list.length)));
          if (!isSurvey) { const a = ScoringModule.quizFormAnswers(quiz, sid, f.id); const g = a ? ScoringModule.gradeQuizSubmission(quiz, a.answers || a) : null; tr.appendChild(mk("td", "attendance-stat-cell", g == null ? "—" : `${Math.round(g * 100) / 100}${total ? ` / ${total}` : ""}`)); }
          body.appendChild(tr);
        });
        tb.appendChild(body); const w = mk("div", "attendance-table-wrap"); w.appendChild(tb); dataBox.appendChild(w);
      };
      lineOf(sr, f.paper ? mk("span", "hint", "Answers come from scanned mark sheets.") : f.open ? b("Get Responses", act(host, async () => { say(`Getting “${f.name}”'s responses…`); return QuizPage.getResponses(here.toolId, here.id, f.id); }), "btn btn-ghost btn-small") : mk("span", "hint", "Closed: its answers are kept here."), viewB);
      sr.appendChild(dataBox); showData(qgData.has(f.id));
      // QR form: link · close · delete
      const sm2 = sec("manage", "QR form");
      const copy = f.open && f.token && window.QuizFormsModule ? b("Copy link", async () => { try { await navigator.clipboard.writeText(QuizFormsModule.urlFor(f.token)); say("Link copied."); } catch (e) { say(QuizFormsModule.urlFor(f.token)); } }, "btn btn-ghost btn-small") : null;
      const closeB = f.open ? closeQrButtons(host, here, it).find((x) => x.textContent.endsWith(f.name)) : null;
      if (closeB) { closeB.textContent = "Close QR Code"; closeB.classList.add("pres-ds-close"); }
      const delB = f.open ? null : b("Delete", act(host, async () => {
        if (!confirm(`Delete “${f.name}” and its ${mine.length} saved attempt(s)? This cannot be undone.`)) return "";
        quiz.forms = quiz.forms.filter((x) => x !== f); quiz.submissions = quiz.submissions.filter((x) => x.form !== f.id);
        ScoringModule.normalizeQuiz(test); ScoringModule.regradeQuiz(here.toolId, here.id); await saveNow();
        return `“${f.name}” deleted.`;
      }), "btn btn-ghost btn-small pres-ds-del", "Delete this form and its answers");
      lineOf(sm2, copy, closeB, delB);
      tray.appendChild(trayIn); trayTd.appendChild(tray); tr3.appendChild(trayTd);
      tbody.append(tr, tr2, tr3); table.appendChild(tbody);
    });
    return outer;
  }
  const step = (host, it, n, label, view, primary) => { const x = b("", act(host, () => openPage(it, view)), `btn ${primary ? "btn-primary" : "btn-ghost"} cmq-step`); x.append(mk("span", "cmq-step-n", n), document.createTextNode(label)); return x; };
  // ---------- Quiz information: a quiz in this course ----------
  // Sections in the order a quiz is used: QR forms with the Gateway (where its scores go) and Results (in class, after class)
  // → Questions and Courses (the quiz itself, shared) → a row of housekeeping. Each section's button opens its full page.
  function section(label, btn, cls) {
    const sec = mk("section", `cmq-sec${cls ? " " + cls : ""}`), head = mk("div", "cmq-sec-head");
    head.appendChild(mk("span", "cmq-sec-label", label));
    if (btn) head.appendChild(btn);
    sec.appendChild(head);
    return sec;
  }
  /** A numbered, coloured section that collapses (the Paper Grader's look). Returns its body; .sec is the section. */
  const shutQ = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-cmq-shut") || "[]"); } catch (e) { return []; } })());
  function psec(list, title, color, key, ...btns) {
    const q = mk("section", `pg-quad cmq-pq ${color}${shutQ.has(key) ? " shut" : ""}`), h = mk("div", "pg-quadhead");
    const tg = mk("button", "pg-quadtoggle"); tg.type = "button";
    tg.append(mk("span", "pg-quadchev", ""), mk("span", "pg-quadnum", String(list.children.length + 1)), mk("span", "pg-quadtitle", title));
    const setT = () => { const sh = q.classList.contains("shut"); tg.title = sh ? "Expand" : "Collapse"; tg.setAttribute("aria-expanded", String(!sh)); tg.firstChild.textContent = sh ? "▸" : "▾"; };
    tg.addEventListener("click", () => { q.classList.toggle("shut"); if (q.classList.contains("shut")) shutQ.add(key); else shutQ.delete(key); try { localStorage.setItem("ggo-cmq-shut", JSON.stringify([...shutQ])); } catch (e) {} setT(); });
    setT(); h.appendChild(tg); btns.filter(Boolean).forEach((x) => h.appendChild(x));
    const body = mk("div", "pg-quadbody"); q.dataset.key = key; q.append(h, body); list.appendChild(q); body.sec = q;
    return body;
  }
  /** Stat tiles across the top (the Paper Grader's). tiles: [[label, value], …] */
  function statTiles(tiles) { const st = mk("div", "pg-stats"); tiles.forEach(([l, v]) => { const d = mk("div", "pg-stat"); d.append(mk("span", "pg-statv", v), mk("span", "pg-statl", l)); st.appendChild(d); }); return st; }
  const line = (left, right, cls) => { const r = mk("div", `cmq-line${cls ? " " + cls : ""}`); r.append(typeof left === "string" ? mk("span", "", left) : left, typeof right === "string" ? mk("span", "cmq-val", right) : right || mk("span")); return r; };
  function detail(host, c, it, uses) {
    const here = hereOf(it.id);
    if (!here) return notHereDetail(host, c, it, uses);
    const isSurvey = isSurveyKind2(it.kind), quiz = ScoringModule.quizOf(here.toolId, here.id), sm = QuizPage.summary(here.toolId, here.id) || {};
    const body = mk("div", "cmq-det cmq-info cmq-pg");
    quizHead(body, c, it, uses, live());
    { const hr = mk("div", "cmq-headrow"); hr.append(body.querySelector(".cmq-title"), body.querySelector(".cmq-meta")); body.prepend(hr); } // title and meta on one line
    const roster = (window.RosterModule && RosterModule.students) || [];
    const nOpenForms = ((quiz && quiz.forms) || []).filter((f) => f.open).length;
    const grid = mk("div", "pg-quads cmq-quads");

    // Bridge (no colour): where the scores go
    const br = psec(grid, "Bridge", "pg-q-none", "bridge");
    if (quiz) br.appendChild(quizBridge(host, here, it, quiz, isSurvey));
    const fmHost = mk("div"); grid.appendChild(fmHost); // Quiz Formatting goes here (built further down)
    const qsHost = mk("div"); grid.appendChild(qsHost); // then Questions (built further down)
    const qrHost = mk("div"); grid.appendChild(qrHost); // then QR Forms; Results and Sharing follow

    // QR forms: section 5 (built here, placed after Sharing) — one field in its own colour holding everything for the
    // quiz's forms: Counted by, each form with all its settings shown, New QR Form (as in the Presentation Calc's 4 QR Forms)
    const qfField = mk("div", "pres-section pres-qf pres-qf-quiz"), qf = mk("div", "pres-section-body");
    qfField.append(qf); // no heading of its own: the section's "QR Forms" says it (one kind of form)
    if (quiz) { // how these forms are counted (the Scoring mode)
      if (isSurvey) qf.appendChild(GGOGateway.countBox({ note: "A survey isn't scored: its answers stay in Results." }));
      else { const { mode, ensure, regrade } = quizParts(host, here, quiz);
        qf.appendChild(GGOGateway.countBox({ label: "Quiz forms", unit: "student", mode, onMode: (patch) => { Object.assign(ensure(), patch); regrade(`Scoring mode: ${ScoringModule.quizModeLabel(quiz)}.`); },
          extra: mode && mode.type === "manual" ? [b("Choose per student…", act(host, () => openPage(it, "results")), "btn btn-ghost btn-small", "Results → By student: which form counts for each student (and per question)")] : [] })); }
    }
    const forms = (quiz && quiz.forms) || [];
    // the QR forms, in the Presentation Calc's style: a gateway header (Scoring mode · View Scores), then each form
    if (quiz) qf.appendChild(quizGateway(host, here, it, quiz, isSurvey));
    const qfBar = mk("div", "cmq-acts cmq-foot");
    qfBar.appendChild(b(forms.length ? "New QR Form" : "＋ Launch QR form", act(host, async () => { const nm = await QuizPage.newForm(here.toolId, here.id); return nm ? `“${nm}” is open.` : ""; }), sm.questions ? "btn btn-primary btn-small" : "btn btn-ghost btn-small"));
    if (window.OMR && !isSurvey) qfBar.appendChild(b("Add OMR Marksheet", () => openMarkSheets(host, here, it, quiz, "scan"), "btn btn-ghost btn-small", "Read scanned OMR mark sheets (upload a PDF or pictures, or use a camera), check the unclear marks, and save them as a paper form here. Print the sheets in Quiz Formatting → Printing."));
    qf.appendChild(qfBar); // (Quiz game: on the quiz's own row in the index; printing: in Quiz Formatting)

    // Results (the numbers are in the tiles above; here: who hasn't answered)
    const rs = psec(grid, "Results", "pg-q-text", "results", b("Open", act(host, () => openPage(it, "results")), "btn btn-ghost btn-small", "Every student's answers and score"));
    { const tb0 = mk("div"); const body0 = tb0; body0.appendChild(statTiles([["answered", roster.length ? `${sm.students || 0} / ${roster.length}` : String(sm.students || 0)],
      ...(isSurvey ? [] : [["average", pct(sm.avg)], ["highest", pct(sm.hi)], ["lowest", pct(sm.lo)]]), ["QR open", String(nOpenForms)]])); rs.appendChild(tb0.firstChild); }
    const answered = new Set(((quiz && quiz.submissions) || []).map((x) => String(x.sid).trim()));
    if (!roster.length) rs.appendChild(mk("p", "hint", "No students on the roster."));
    const notYet = roster.filter((st) => !answered.has(String(st.schoolId == null ? "" : st.schoolId).trim()));
    if (roster.length) {
      const ny = mk("div", "cmq-notyet");
      ny.appendChild(mk("span", "cmq-sub", notYet.length ? `Not yet (${notYet.length})` : "Everyone has answered"));
      if (notYet.length) {
        const wrap = mk("div", "cmq-names"), tb = mk("table", "cmq-notyet-table"), hr = mk("tr");
        ["#", "Name", "Pronunciation", "School ID"].forEach((x) => hr.appendChild(mk("th", "", x)));
        tb.appendChild(hr);
        const has = (v) => v !== "" && v != null;
        const num = (st) => (has(st.classNumber) && Number.isFinite(Number(st.classNumber)) ? Number(st.classNumber) : Infinity);
        notYet.slice().sort((a, z) => num(a) - num(z) || String(a.name).localeCompare(String(z.name))).forEach((st) => {
          const tr = mk("tr");
          tr.append(mk("td", "cmq-num", has(st.classNumber) ? String(st.classNumber) : "—"), mk("td", "", st.name || ""), mk("td", "", st.pronunciation || "—"), mk("td", "cmq-num", has(st.schoolId) ? String(st.schoolId) : "—"));
          tb.appendChild(tr);
        });
        wrap.appendChild(tb); ny.appendChild(wrap);
      }
      rs.appendChild(ny);
    }

    // Questions
    const qs = psec(qsHost, "Questions", "pg-q-photo", "questions", b("Edit", act(host, () => openPage(it, "build")), "btn btn-ghost btn-small"));
    qs.appendChild(line("Sections", String(((quiz && quiz.sections) || []).filter((x) => (x.questions || []).length).length)));
    qs.appendChild(line("Questions", String(sm.questions || 0)));
    if (!isSurvey) {
      qs.appendChild(line("Points", String(sm.total == null ? "—" : sm.total)));
    }
    // Quiz Formatting: the student form's style, the type (how answers are collected), printing, the sheet, mark sheets, export
    const fm = psec(fmHost, "Quiz Formatting", "pg-q-qr", "format");
    if (window.QRStyles && QRStyles.menuButton) {
      fm.appendChild(line("Student form style", QRStyles.menuButton(() => it.style || null, async (st) => {
        await c.libLoad(true); const x = c.itemById(it.id); if (!x) return;
        x.style = st || undefined; x.hash = c.hashOf(c.itemTest(x)); x.rev += 1; x.updatedAt = new Date().toISOString();
        await c.libSave(); await c.syncPass(x.id); model = null; draw(host);
      }, say, "btn btn-ghost btn-small cmq-stylebtn", { showName: true })));
    }
    // how answers are collected (Type) · Print · Download as sheet · Mark sheets · Export
    {
      const typeSel = mk("select", "cmq-typesel");
      [["standard", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"], ["game", "Quiz Game"]].forEach(([v, l]) => { const o = mk("option", "", l); o.value = v; typeSel.appendChild(o); });
      typeSel.value = it.kind || "standard";
      typeSel.title = "Change this item between a Quiz, an Answer Collection and a Survey. Questions are kept; points are set aside for surveys and restored when you switch back. Every course using it changes too.";
      typeSel.addEventListener("change", act(host, async () => {
        const to = typeSel.value, from = it.kind || "standard";
        if (to === from) return "";
        if (isSurveyKind2(to) && !isSurveyKind2(from) && (sm.students || 0) > 0 && !confirm("Switching to a survey stops scoring: the answer key and points are kept but ignored, and students' scores are hidden until you switch back. Continue?")) { typeSel.value = from; return ""; }
        await c.libLoad(true); const x = c.itemById(it.id); if (!x) return "";
        const was = isSurveyKind2(x.kind), will = isSurveyKind2(to);
        (x.sections || []).forEach((sec) => (sec.questions || []).forEach((q) => {
          if (!was && will) q.keptPoints = q.points;
          if (was && !will) q.points = Number.isFinite(Number(q.keptPoints)) ? Number(q.keptPoints) : 1;
        }));
        x.kind = to;
        const cont = c.contentOf(c.itemTest(x)); x.settings = cont.settings; x.sections = cont.sections; x.max = cont.max;
        x.hash = c.hashOf(c.itemTest(x)); x.rev += 1; x.updatedAt = new Date().toISOString();
        await c.libSave();
        const r = await c.syncPass(x.id); model = null;
        const names = { standard: "a Quiz", answers: "an Answer Collection", survey: "a Research Survey", formative: "a Formative Survey", game: "a Quiz Game" };
        return `“${x.name}” is now ${names[to]}.${r.waiting ? ` ${r.waiting} course(s) with an open QR code get it when the QR code closes.` : ""}`;
      }));
      fm.appendChild(line("Type", typeSel));
      const full = () => { const t = c.itemTest(it); ScoringModule.normalizeQuiz(t); return t; };
      // Printing: the quiz, a write-in mark sheet or OMR mark sheets — names printed or standard — in one editor
      const course = window.CoursesModule && window.RosterModule ? CoursesModule.find(RosterModule.currentCourseId) : null;
      const pe = b("🖨 Printing editor", () => {
        if (!window.PrintStudio) return;
        PrintStudio.open(quiz || full().quiz, { name: it.name, courseName: course ? course.name : "", save: saveNow });
      }, "btn btn-primary btn-small", "Print the quiz, a mark sheet students write on, or OMR mark sheets read by scanning — with each student's name printed, or standard sheets");
      fm.appendChild(line("Printing", pe));
      const dl = b("Download as sheet", () => { if (window.QuizExport && QuizExport.template) QuizExport.template(full()); }, "btn btn-ghost btn-small", "A CSV of this quiz laid out for Excel (an empty quiz gives an example sheet showing what to type where). Fill it in and use “Upload quiz contents” to make a new quiz from it.");
      const ex = c.exportMenuItems({ courseId: c.LIB, toolId: "", id: it.id, d: { kind: c.kindKey(it.kind) } }, say);
      const exRow = mk("span", "cmq-btnpair"); if (ex.length) exRow.appendChild(c.menuButton("Export", () => ex)); exRow.appendChild(dl);
      fm.appendChild(line("Export", exRow));
    }

    { const order = ["Type", "Student form style", "Printing", "Export"]; // how answers are collected first
      [...fm.children].sort((x, y) => order.indexOf(x.firstChild && x.firstChild.textContent) - order.indexOf(y.firstChild && y.firstChild.textContent)).forEach((x) => fm.appendChild(x)); }
    fmHost.replaceWith(fm.sec); fm.sec.querySelector(".pg-quadnum").textContent = "2"; // second, after the Bridge

    // Courses (the quiz is shared)
    qsHost.replaceWith(qs.sec); qs.sec.querySelector(".pg-quadnum").textContent = "3"; // third, after Quiz Formatting
    const cs = psec(grid, "Sharing", "pg-q-fb", "courses", b("Use in…", act(host, () => useInCourses(it, uses, model)), "btn btn-ghost btn-small"));
    const chips = usedChips(c, it, uses); chips.firstChild.remove(); cs.appendChild(chips);
    cs.appendChild(mk("p", "hint", "A fix to the questions updates every course; each course keeps its own QR forms and answers."));
    if (window.QuizReport && quiz) { const co = window.CoursesModule ? CoursesModule.find(RosterModule.currentCourseId) : null; rs.appendChild(QuizReport.section(quiz, { toolId: here.toolId, testId: here.id, quizName: it.name, courseName: co ? co.name : "", save: saveNow })); }
    const qrs = psec(qrHost, "QR Forms / Student Answers", "pg-q-qrm", "qrforms", b("QR Form Details", act(host, () => openPage(it, "give")), "btn btn-ghost btn-small", "Every QR form for this quiz in this course on one page"));
    qrs.appendChild(qfField);
    qrHost.replaceWith(qrs.sec); qrs.sec.querySelector(".pg-quadnum").textContent = "4"; // fourth: 1 Bridge · 2 Questions · 3 Quiz Formatting · 4 QR Forms · 5 Results · 6 Sharing

    body.appendChild(grid); // (Quiz game settings: their own window — ⚙ on ▶ Quiz game)


    // housekeeping
    const foot = mk("div", "cmq-row cmq-manage");
    if (!isSurvey && window.QuizGame && quiz) { // ▶ Quiz game | ⚙ its settings — one button, two parts
      const n = QuizGame.usable(quiz).list.length, mo = metaOpen === it.id;
      const split = mk("span", "cmq-split");
      const play = b("▶ Quiz game", () => QuizGame.open(here.toolId, here.id), "btn btn-ghost btn-small cmq-split-main", n ? `Play this quiz live: ${n} question${n === 1 ? "" : "s"} on the big screen, answers on students' phones` : "Needs multiple-choice or multiple-select questions");
      const set = b("⚙", () => openGameSettings(host, it), "btn btn-small cmq-split-side btn-ghost", "Quiz game settings (in its own window): Metadata — textbook, chapter, unit, topic… — and Settings — gameplay, backgrounds, fonts, colours");
      set.setAttribute("aria-label", "Quiz game settings");
      split.append(play, set);
      foot.appendChild(split);
    }
    foot.appendChild(b("Duplicate", act(host, () => duplicate(it)), "btn btn-ghost btn-small", "A separate quiz with the same questions (for a variation)"));
    foot.appendChild(b("Rename", act(host, () => rename(it, uses)), "btn btn-ghost btn-small"));
    foot.appendChild(b("Delete", act(host, () => remove(it, uses, model)), "btn btn-ghost btn-small cmq-danger")); // (Export: in Quiz Formatting)
    body.appendChild(foot);
    return body;
  }
  /** An uploaded test (scores marked outside GGO): matching a new file's columns, or its Gateway and its scores. */
  function uploadDetail(host, tid) {
    if (tid === undefined) tid = upSel;
    const tool = liveTool(), box = mk("div", "cmq-upload");
    const redraw = async () => { await saveNow(); draw(host, true); };
    const importing = testBankImports.get(tool.id);
    if (tid === "import" || (importing && tid === upSel)) {
      if (!importing) { upSel = null; box.appendChild(mk("p", "hint", "Choose “Upload scores” in Command.")); return box; }
      const before = ScoringModule.testBankTests(tool.id).filter((t) => !t.quiz).map((t) => t.id);
      const after = async () => { // imported (or cancelled): show the new test
        const added = ScoringModule.testBankTests(tool.id).find((t) => !t.quiz && !before.includes(t.id));
        upSel = added ? added.id : null; if (!added) selCourse = null;
        await redraw();
      };
      box.appendChild(mk("p", "hint", "Say which row holds the column headings and which columns hold each student's name, School ID and score. Students are matched to this course's roster."));
      box.appendChild(buildTestBankImportPanel(tool, importing, after));
      const st = testBankStatus.get(tool.id); if (st) box.appendChild(mk("p", "result", st));
      return box;
    }
    const test = ScoringModule.findTest(tool.id, tid);
    if (!test || test.quiz) { if (tid === upSel) upSel = null; box.appendChild(mk("p", "hint", "Pick an uploaded test in the index.")); return box; }
    const st = testBankStatus.get(tool.id); if (st) { box.appendChild(mk("p", "result", String(st).replace(/\s*Click Save Scoring to store it\.?/, ""))); testBankStatus.delete(tool.id); }
    box.classList.add("cmq-pg");
    const top = mk("div", "cmq-uphead");
    const ni = mk("input"); ni.type = "text"; ni.value = test.name; ni.className = "cmq-upname"; ni.title = "Its name";
    ni.addEventListener("change", () => { ScoringModule.renameTest(tool.id, test.id, ni.value); redraw(); });
    const rm = b("Re-match", () => { ScoringModule.rematchTest(tool.id, test.id); redraw(); }, "btn btn-ghost btn-small", "Match the file's rows to the roster again (e.g. after adding students or fixing IDs)");
    const del = b("Delete", () => { if (!confirm(`Delete "${test.name}"? Items and Progress Tracker columns pulling from it will lose those scores.`)) return; ScoringModule.removeTest(tool.id, test.id); upSel = null; selCourse = null; redraw(); }, "btn btn-ghost btn-small");
    top.append(ni, rm, del);
    box.appendChild(top);
    const unm = test.unmatched || [], matched = Object.keys(test.scores || {}).length;
    const max = Number(test.maxPoints) || 0, vals = Object.values(test.scores || {}).map(Number).filter((v) => Number.isFinite(v));
    const asPct = (v) => (max ? `${Math.round((v / max) * 100)}%` : String(Math.round(v * 100) / 100));
    const upTiles = (statTiles([["matched", `${matched} / ${RosterModule.students.length}`], ["average", vals.length ? asPct(vals.reduce((a, x) => a + x, 0) / vals.length) : "—"], ["highest", vals.length ? asPct(Math.max(...vals)) : "—"], ["lowest", vals.length ? asPct(Math.min(...vals)) : "—"], ["not matched", String(unm.length)]]));
    const list = mk("div", "pg-quads cmq-quads");
    const br = psec(list, "Bridge", "pg-q-none", "up-bridge");
    { const links = QuizPage.bridge(tool.id, test.id);
      br.appendChild(GGOGateway.build({ key: `u|${test.id}`, inputs: [{ label: "Uploaded file", note: `${test.sourceFile || "a CSV / Excel file"} · ${matched} of ${RosterModule.students.length} students matched${max ? ` · out of ${max}` : ""}` }],
        out: { links, status: links.length ? `Live: ${matched} student${matched === 1 ? "" : "s"} have a score going through.` : "", editor: () => QuizPage.bridgeEditor(tool.id, test.id, redraw) } })); }
    const sc = psec(list, "Scores", "pg-q-text", "up-scores");
    sc.appendChild(upTiles);
    const mrow = mk("label", "cmq-upmax"); const mi = mk("input"); mi.type = "text"; mi.inputMode = "decimal"; mi.placeholder = "—"; mi.value = test.maxPoints || "";
    mi.title = "Highest possible score. When set, scores sent to an item are scaled to that item's own points.";
    mi.addEventListener("change", () => { ScoringModule.setTestMaxPoints(tool.id, test.id, mi.value); redraw(); });
    mrow.append(mk("span", "", "Max score"), mi, mk("span", "hint", test.sourceFile ? `from ${test.sourceFile}` : ""));
    sc.appendChild(mrow);
    const tb = mk("table", "roster-table cmq-uptable"), th = mk("thead"), thr = mk("tr"), tbo = mk("tbody");
    ["#", "Name", "Pronunciation", "School ID", "Score"].forEach((x) => thr.appendChild(mk("th", "", x))); th.appendChild(thr);
    RosterModule.students.forEach((s) => {
      const raw = (test.scores || {})[s.id], tr = mk("tr", raw === undefined ? "cmq-upmissing" : "");
      tr.append(mk("td", "", s.classNumber ? `#${s.classNumber}` : "—"), mk("td", "", s.name || "(unnamed)"), mk("td", "hint", s.pronunciation || ""), mk("td", "hint", s.schoolId || ""), mk("td", "", raw === undefined ? "—" : String(raw)));
      tbo.appendChild(tr);
    });
    tb.append(th, tbo); sc.appendChild(tb);
    if (unm.length) {
      sc.appendChild(mk("p", "", "Rows that matched no one on the roster:"));
      const ul = mk("ul", "consultation-item-list");
      unm.forEach((r) => ul.appendChild(mk("li", "recall-unknown-id", `${[r.name, r.schoolId].filter(Boolean).join(" · ") || "(no name or ID)"}: ${r.score}`)));
      sc.appendChild(ul);
    }
    box.appendChild(list);
    return box;
  }

  /** Quiz Games: play it with this course's students, edit it, and see the games played (when, where, who won). */
  let metaOpen = null; // the quiz (library id) whose Quiz game settings are open
  let metaT = null;
  /** Quiz game settings: the quiz's textbook, unit, topic, difficulty, CEFR level, grammar… — saved as you type. */
  function metaEditor(host, it) {
    const c = core(), box = mk("div", "cmq-meta-edit");
    const cur = Object.assign({}, meta(it)), st = mk("span", "result");
    const save = () => { clearTimeout(metaT); st.textContent = "…"; metaT = setTimeout(async () => {
      try {
        await c.libLoad(true);
        const item = c.getLib().items.find((x) => x.id === it.id); if (!item) throw new Error("This quiz is gone.");
        const clean = {}; Object.entries(cur).forEach(([k, v]) => { if (v !== "" && v !== null && v !== undefined) clean[k] = v; });
        if (Object.keys(clean).length) item.gameMeta = clean; else delete item.gameMeta;
        it.gameMeta = item.gameMeta;
        await c.libSave(); st.textContent = "Saved.";
      } catch (e) { st.textContent = `Couldn't save: ${e.message}`; }
    }, 500); };
    const all = c.getLib().items;
    META.forEach(([k, label, kind]) => {
      const l = mk("label", `cmq-mf cmq-mf-${k}`); l.appendChild(mk("span", "", label));
      let el;
      if (kind === "diff" || kind === "cefr") {
        el = mk("select"); const opts = kind === "diff" ? DIFF.map((d, i) => [i + 1, `${i + 1} · ${d}`]) : CEFR.map((x) => [x, x]);
        [["", "—"], ...opts].forEach(([v, t]) => { const o = mk("option", "", t); o.value = String(v); el.appendChild(o); });
        el.value = cur[k] === undefined ? "" : String(cur[k]);
        el.addEventListener("change", () => { cur[k] = el.value === "" ? "" : kind === "diff" ? Number(el.value) : el.value; save(); });
      } else {
        el = mk(kind === "area" ? "textarea" : "input"); if (kind === "area") el.rows = 2; else el.type = "text";
        el.value = cur[k] || "";
        if (kind === "text") { // suggestions: what other quizzes already use
          const used = [...new Set(all.map((x) => meta(x)[k]).filter(Boolean))].sort();
          if (used.length) { const dl = mk("datalist"); dl.id = `cmq-meta-${k}`; used.forEach((u) => { const o = mk("option"); o.value = u; dl.appendChild(o); }); l.appendChild(dl); el.setAttribute("list", dl.id); }
        }
        el.placeholder = k === "tags" ? "comma-separated" : k === "unit" ? "e.g. Unit 3" : "";
        el.addEventListener("input", () => { cur[k] = el.value.trim(); save(); });
      }
      l.appendChild(el); box.appendChild(l);
    });
    const foot = mk("div", "cmq-row cmq-meta-foot");
    foot.append(mk("span", "hint", "Used to sort quizzes in Class Material → Quiz Game, and shown there under the title."), st);
    box.appendChild(foot);
    return box;
  }
  /** The Quiz game settings window (js/quizgamestyle.js): Metadata + Settings (gameplay, style), saved with the quiz in the Library. */
  function openGameSettings(host, it) {
    if (!window.QuizGameStyle) return;
    const c = core();
    QuizGameStyle.open(it, {
      metaEditor: (x) => metaEditor(host, x),
      saveItem: async (fn) => { await c.libLoad(true); const item = c.getLib().items.find((x) => x.id === it.id); if (!item) throw new Error("This quiz is gone."); fn(item); await c.libSave(); },
      onClose: () => { model = null; try { draw(host); } catch (e) {} },
    });
  }
  /** The quiz's game settings as one line of facts (Quiz Game's information screen). */
  function metaLine(it) {
    const parts = META.filter(([k]) => k !== "notes").map(([k, label]) => { const v = metaShow(it, k); return v ? [label, v] : null; }).filter(Boolean);
    const box = mk("div", "cmq-meta-line");
    if (!parts.length) { box.appendChild(mk("span", "hint", "No quiz game settings yet (textbook, unit, topic, difficulty, CEFR level…).")); return box; }
    parts.forEach(([label, v]) => { const ch = mk("span", "cmq-meta-chip"); ch.append(mk("b", "", label), mk("span", "", v)); box.appendChild(ch); });
    if (meta(it).notes) box.appendChild(mk("p", "cmq-meta-notes", meta(it).notes));
    return box;
  }
  function gameDetail(host, c, it, uses) {
    const body = mk("div", "cmq-det cmq-game");
    quizHead(body, c, it, uses, live());
    const here = hereOf(it.id), game = isGame(it);
    body.appendChild(metaLine(it));
    const choiceQs = (it.sections || []).reduce((a, sec) => a + (sec.questions || []).filter((q) => (q.type === "mc" || q.type === "multi") && (q.choices || []).length >= 2).length, 0);
    body.appendChild(mk("p", "hint", game
      ? `A Quiz Game: played live on students' phones and not graded in a course. ${choiceQs} multiple-choice question${choiceQs === 1 ? "" : "s"} can be played.`
      : `A quiz that has been played as a game. ${here ? "Playing it here can save the answers to its Results in this course." : "It isn't used in this course, so a game here isn't saved to any Results."}`));
    const steps = mk("div", "cmq-steps");
    const play = b("▶ Play with this course", () => { if (here && !game) QuizGame.open(here.toolId, here.id); else QuizGame.openLib(it.id); }, "btn btn-primary", "Starts the game on the big screen; students join with their School ID");
    if (!window.QuizGame) play.disabled = true;
    steps.appendChild(play);
    steps.appendChild(step(host, it, "✎", "Edit questions", "build"));
    steps.appendChild(b("⚙ Quiz game settings", () => openGameSettings(host, it), "btn btn-ghost", "In its own window: Metadata (textbook, chapter, unit, topic…) and Settings (gameplay, backgrounds, fonts, colours)"));
    if (!game && here) steps.appendChild(b("Quiz information", () => { if (gm) CMX.openQuiz(it.id); else { selCourse = live(); draw(host, true); } }, "btn btn-ghost"));
    else if (!game && gm) steps.appendChild(b("Open in the Quiz Bank", () => { sel = it.id; selCourse = null; gm = false; CMX.openQuizBank(); }, "btn btn-ghost"));
    body.appendChild(steps);
    body.appendChild(mk("h4", "cmq-h4", "Games played"));
    const g = it.games || [];
    if (!g.length) body.appendChild(mk("p", "hint", "Not played yet. When a game reaches its final results, it's listed here."));
    else {
      const tb = mk("table", "cmq-stats cmq-games"), hr = mk("tr");
      ["Date", "Course", "Players", "Questions", "Winners"].forEach((x) => hr.appendChild(mk("th", "", x)));
      tb.appendChild(hr);
      g.forEach((x) => {
        const d = new Date(x.at), tr = mk("tr");
        tr.append(mk("td", "", `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`),
          mk("td", "", x.courseName || "—"), mk("td", "", String(x.players || 0)), mk("td", "", String(x.questions || "")),
          mk("td", "", (x.top || []).map((p, i) => `${["🥇", "🥈", "🥉"][i]} ${p.n} (${Number(p.s).toLocaleString()})`).join("   ")));
        tb.appendChild(tr);
      });
      body.appendChild(tb);
    }
    const foot = mk("div", "cmq-row cmq-manage");
    foot.appendChild(b("Duplicate", act(host, () => duplicate(it)), "btn btn-ghost btn-small"));
    foot.appendChild(b("Rename", act(host, () => rename(it, uses)), "btn btn-ghost btn-small"));
    const ex = c.exportMenuItems({ courseId: c.LIB, toolId: "", id: it.id, d: { kind: c.kindKey(it.kind) } }, say);
    if (ex.length) foot.appendChild(c.menuButton("Export", () => ex));
    if (game) foot.appendChild(b("Delete", act(host, () => remove(it, uses, model)), "btn btn-ghost btn-small cmq-danger"));
    body.appendChild(foot);
    return body;
  }
  /** A quiz this course doesn't use (Homeless Quizzes, or picked with nothing here yet). */
  function notHereDetail(host, c, it, uses) {
    const body = mk("div", "cmq-det");
    quizHead(body, c, it, uses, live());
    body.appendChild(mk("p", "hint", "Not used in this course yet. Using it here adds it to this course (its questions stay shared with every course that uses it)."));
    const steps = mk("div", "cmq-steps");
    steps.append(b("Use in this course", act(host, async () => { await useHere(it); return `“${it.name}” added to this course.`; }), "btn btn-primary"),
      step(host, it, "✎", "Edit questions", "build"), b("QR Form Details", act(host, () => openPage(it, "give")), "btn btn-ghost"));
    body.append(steps, usedChips(c, it, uses), actionsRow(host, c, it, uses, false));
    return body;
  }
  /** Courses view, a quiz picked under another course: how it stands there, and a way to go there. */
  function otherDetail(host, c, it, uses, co) {
    const body = mk("div", "cmq-det");
    quizHead(body, c, it, uses, co.id);
    const there = uses.filter((u) => u.courseId === co.id);
    const ans = there.reduce((a, u) => a + (u.d.answers || 0), 0), qr = there.some((u) => u.d.qr);
    const st = mk("div", "cmq-status");
    st.append(mk("strong", "", co.name), mk("span", `count-badge${qr ? " qz-open" : ""}`, qr ? "QR open" : "No QR code open"), mk("span", "", `${ans} student${ans === 1 ? "" : "s"} answered`));
    body.appendChild(st);
    const steps = mk("div", "cmq-steps");
    steps.appendChild(b(`Open in ${co.name}`, act(host, () => goToCourse(co.id, it.id)), "btn btn-primary", "Go to that course to give this quiz or see its results there"));
    if (!hereOf(it.id)) steps.appendChild(b("Use in this course", act(host, async () => { await useHere(it); return `“${it.name}” added to this course.`; }), "btn btn-ghost"));
    steps.appendChild(step(host, it, "✎", "Edit questions", "build"));
    body.append(steps, usedChips(c, it, uses), actionsRow(host, c, it, uses, false));
    return body;
  }
  /** Quizzes view: the quiz and every course it's used in. */
  function quizDetail(host, c, it, uses) {
    const cid = live(), body = mk("div", "cmq-det");
    quizHead(body, c, it, uses, cid);
    body.appendChild(mk("h4", "cmq-h4", "Courses using this quiz"));
    const byCourse = [...new Map(uses.map((u) => [u.courseId, u])).values()].sort((a, z) => (a.courseId === cid ? -1 : z.courseId === cid ? 1 : a.courseName.localeCompare(z.courseName)));
    if (!byCourse.length) body.appendChild(mk("p", "hint", "Not used in any course yet. Use “Use in other courses…”, or give it in a course."));
    else {
      const tb = mk("table", "cmq-stats cmq-courses"), hr = mk("tr");
      ["Course", "Students", "QR", ""].forEach((x) => hr.appendChild(mk("th", "", x)));
      tb.appendChild(hr);
      byCourse.forEach((u) => {
        const tr = mk("tr"), here = u.courseId === cid;
        const ans = uses.filter((x) => x.courseId === u.courseId).reduce((a, x) => a + (x.d.answers || 0), 0);
        const nm = mk("td", here ? "cmq-herecell" : "", here ? `${u.courseName} (this course)` : u.courseName);
        if (c.isStale(u.d, it)) nm.appendChild(mk("span", "qts-badge qts-stale", " changes waiting"));
        const go = mk("td", "cmq-go");
        if (here) { const h = hereOf(it.id); go.append(b("QR Form Details", act(host, () => openPage(it, "give")), "btn btn-ghost btn-small"), b("Results", act(host, () => openPage(it, "results")), "btn btn-ghost btn-small"), ...(h ? closeQrButtons(host, h, it) : [])); }
        else go.appendChild(b("Open in that course", act(host, () => goToCourse(u.courseId, it.id)), "btn btn-ghost btn-small"));
        tr.append(nm, mk("td", "", String(ans)), mk("td", "", u.d.qr ? "open" : "—"), go);
        tb.appendChild(tr);
      });
      body.appendChild(tb);
    }
    if (!hereOf(it.id)) body.appendChild(b("Use in this course", act(host, async () => { await useHere(it); return `“${it.name}” added to this course.`; }), "btn btn-ghost btn-small"));
    body.appendChild(actionsRow(host, c, it, uses, true));
    return body;
  }

  // ---------- an entry's sections as coloured tabs ----------
  /** Takes a quiz's (or upload's) information apart: its head (title, tiles…), its sections as tabs, and its Duplicate / Rename… row.
   *  Information laid out without sections becomes one "Information" tab. */
  function splitDet(det) {
    const grid = det.querySelector(":scope > .pg-quads"), manage = det.querySelector(":scope > .cmq-manage"), qrmEl = det.querySelector(":scope > .ggo-qrm");
    if (qrmEl) qrmEl.remove();
    let tabs = [];
    if (grid) {
      tabs = [...grid.querySelectorAll(":scope > .cmq-pq")].map((sec) => {
        const h = sec.querySelector(":scope > .pg-quadhead");
        return { key: sec.dataset.key, title: h.querySelector(".pg-quadtitle").textContent, color: [...sec.classList].find((k) => /^pg-q-/.test(k)) || "pg-q-rub",
          btns: [...h.children].filter((x) => !x.classList.contains("pg-quadtoggle")), body: sec.querySelector(":scope > .pg-quadbody") };
      });
      grid.remove();
    }
    if (manage) manage.remove();
    if (!tabs.length) {
      const body = mk("div", "pg-quadbody");
      [...det.children].filter((x) => !x.matches(".cmq-title, .cmq-meta, .cmq-headrow, .qts-badge")).forEach((x) => body.appendChild(x));
      if (qrmEl) det.appendChild(qrmEl);
      const meta = !!body.querySelector(".cmq-meta-sec"); // Quiz game settings (opened with ⚙ on the quiz's row)
      if (body.children.length) tabs = [meta ? { key: "meta", title: "Quiz game settings", color: "pg-q-rub", btns: [], body } : { key: "info", title: "Information", color: "pg-q-rub", btns: [], body }];
    }
    return { head: det, tabs, manage, qrm: qrmEl };
  }
  function tabStrip(tabs, cur, onPick, on) {
    const s = mk("div", `cmq-tabs${on ? " on" : ""}`);
    tabs.forEach((t, i) => {
      const x = mk("button", `cmq-tab ${t.color}${t.key === cur ? " on" : ""}`); x.type = "button";
      x.append(mk("span", "cmq-tabn", String(i + 1)), mk("span", "cmq-tabt", t.title));
      x.setAttribute("aria-expanded", String(t.key === cur));
      x.addEventListener("click", (ev) => { ev.stopPropagation(); onPick(t.key); });
      s.appendChild(x);
    });
    return s;
  }
  function tabPanel(t, n) {
    // the tab above already names it: only the section's own buttons (Edit, Open…) sit on a bar, right-aligned
    const p = mk("section", `cmq-tabpanel ${t.color}`); p.setAttribute("aria-label", t.title);
    if (t.btns.length) { const h = mk("div", "cmq-tabhead"); t.btns.forEach((x) => h.appendChild(x)); p.appendChild(h); }
    p.appendChild(t.body); return p;
  }

  /** Redraws the pad in place: what's on screen stays while quizzes reload, and afterwards the pad keeps its
   *  height and where the index and the information were scrolled to (so nothing flashes or jumps). */
  async function draw(host, keepModel) {
    const screen0 = host && host.querySelector(".jr-pad-screen");
    const db0 = host && host.querySelector(".jr-pad-detbody"), rows0 = host && host.querySelector(".jr-pad-rows");
    const keep = screen0 ? { h: screen0.style.height, det: db0 ? db0.scrollTop : 0, rows: rows0 ? rows0.scrollTop : 0, y: window.scrollY, hh: host.offsetHeight } : null;
    if (keep) host.style.minHeight = `${keep.hh}px`;
    try { await drawPad(host, keepModel); qcFollow(); }
    finally {
      if (host) host.style.minHeight = "";
      if (keep && host) {
        const sc = host.querySelector(".jr-pad-screen"), db = host.querySelector(".jr-pad-detbody"), rw = host.querySelector(".jr-pad-rows");
        if (sc && keep.h && !sc.style.height) sc.style.height = keep.h;
        const put = () => { if (db) db.scrollTop = keep.det; if (rw) rw.scrollTop = keep.rows; if (Math.abs(window.scrollY - keep.y) > 1) window.scrollTo(window.scrollX, keep.y); };
        put(); requestAnimationFrame(put);
      }
    }
  }
  // ---------------------------------------------------------------- 🖥 Console (full screen, for running a quiz in class)
  // Its windows are the quiz's own sections (QR Forms, Results, Questions, Quiz Formatting, Bridge, Sharing), built exactly
  // as in the pad, so every button does the same; after each change the pad redraws and the Console follows.
  let QC = null; // { host, libId, cache }
  const QPANELS = [["qrforms", "QR Forms / Student Answers", "pg-q-qrm"], ["results", "Results", "pg-q-text"], ["questions", "Questions", "pg-q-photo"], ["format", "Quiz Formatting", "pg-q-qr"], ["bridge", "Bridge", "pg-q-none"], ["courses", "Sharing", "pg-q-fb"]];
  /** The quiz's sections, freshly built (shared by every window drawn in the same moment). */
  function qcParts() {
    if (QC.cache) return QC.cache;
    const c = core(), it = c && c.itemById(QC.libId);
    if (!it || !model) return null;
    const rows = model.rows.filter((r) => r.d.kind !== "test"), uses = rows.filter((r) => r.d.libId === it.id);
    const keepMeta = metaOpen; metaOpen = null; // the Console shows the sections, not the Quiz game settings
    let parts; try { parts = splitDet(detail(QC.host, c, it, uses)); } finally { metaOpen = keepMeta; }
    QC.cache = { it, tabs: parts.tabs };
    Promise.resolve().then(() => { if (QC) QC.cache = null; });
    return QC.cache;
  }
  function openQuizConsole(host, libId) {
    QC = { host, libId, cache: null };
    GGOConsole.open({
      id: "qcc", label: "Quiz Console", bodyClass: "cmq-host qts-root cmq-console",
      panels: QPANELS.map(([k, t, col]) => [k, t, `pcc-field cmq-pq ${col}`]),
      defaults: {
        standard: ["qrforms", "results", "questions", "format", "courses"], stack: ["qrforms", "results", "questions", "format", "courses"],
        quad: ["qrforms", "results", "questions", "format"], mainside: ["results", "qrforms", "questions"], topthree: ["results", "qrforms", "questions", "format"],
        three: ["qrforms", "results", "questions"], two: ["qrforms", "results"],
      },
      picker: () => {
        const c = core(), list = ((c && c.getLib().items) || []).filter((x) => hereOf(x.id)).sort((a, z) => String(a.name).localeCompare(String(z.name)));
        return { label: "Quiz", options: list.map((x) => [x.id, x.name || "(untitled)"]), value: QC.libId,
          onChange: (v) => { QC.libId = v; sel = v; selCourse = live(); QC.cache = null; GGOConsole.draw(); draw(host, true); } };
      },
      fill: (key, box, sec) => {
        const P = qcParts();
        if (!P) { box.appendChild(mk("p", "hint", "That quiz isn't in this course any more.")); return; }
        const t = P.tabs.find((x) => x.key === key);
        if (!t) { box.appendChild(mk("p", "hint", "Nothing to show here for this quiz.")); return; }
        if (t.btns.length) { const r = mk("div", "pcc-row pcc-acts"); t.btns.forEach((x) => r.appendChild(x)); box.appendChild(r); }
        while (t.body.firstChild) box.appendChild(t.body.firstChild);
        const h = hereOf(QC.libId), sm = h ? QuizPage.summary(h.toolId, h.id) : null;
        if (key === "qrforms") { const n = sm ? sm.openForms.length : 0; sec.setExtra(n ? `● QR open (${n})` : "no QR code open"); sec.setLive(n > 0); }
        if (key === "results" && sm) sec.setExtra(`${sm.students} answered${!sm.survey && sm.avg != null ? ` · avg ${pct(sm.avg)}` : ""}`);
      },
      getAllTitle: "Copies the answers from every open QR form of this quiz",
      getAll: async () => {
        const h = hereOf(QC.libId), quiz = h && ScoringModule.quizOf(h.toolId, h.id);
        const open = ((quiz && quiz.forms) || []).filter((f) => f.open && !f.paper);
        if (!open.length) return "No QR form is open.";
        let bad = "";
        for (const f of open) { try { await QuizPage.getResponses(h.toolId, h.id, f.id); } catch (e) { bad = e.message; } }
        model = null; await draw(QC.host); // (the Console follows the pad)
        const t = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        return bad ? `Couldn't get everything: ${bad}` : `Got responses from ${open.length} QR form${open.length === 1 ? "" : "s"} · ${t}`;
      },
      onClose: () => { const h = QC && QC.host; QC = null; if (h) draw(h, true); },
    });
  }
  /** After the pad is drawn again: the Console shows the same (it steps aside when a quiz's page was opened). */
  function qcFollow() {
    if (!QC || !window.GGOConsole || !GGOConsole.isOpen()) return;
    if (page) { GGOConsole.close(); return; } // Edit / Open / QR Form Details: show that page
    QC.cache = null;
    if (statusEl && statusEl.textContent) GGOConsole.status(statusEl.textContent);
    GGOConsole.redrawAll();
  }

  async function drawPad(host, keepModel) {
    const c = core();
    if (!page && hostEl) { const old = hostEl.querySelector(".cmq-page"); if (old && window.QuizPage) { const t = ScoringModule.tools.find((x) => x.type === "testbank"); QuizPage.unmount(old, t && t.id); } } // left a quiz's page
    if (!c) { host.textContent = "The quiz engine isn't loaded."; return; }
    hostEl = host;
    if (busy) { pendingHost = host; return; } // drawn into the newest host once the current load finishes
    busy = true; pendingHost = null;
    try {
      if (!keepModel || !model) {
        // first load: a message; a reload (after Get responses, say): the pad stays on screen until the new one is ready
        if (!host.querySelector(".jr-pad-screen")) { host.textContent = ""; host.appendChild(mk("p", "hint", "Loading your quizzes…")); }
        else host.classList.add("cmq-reloading");
        await c.batch(async () => { // one read of the Library and of the index for the whole load
          await c.libEnsure();
          const ad = await c.adoptOrphans(); // quizzes made in a Test & Quiz Bank, or before the one-list change
          model = await c.loadModel({ flush: true });
          const r = await c.syncPass();
          if (r.updated || ad.made || ad.joined) model = await c.loadModel({});
          if (r.updated) note = note || `${plural(r.updated, "course")} brought up to date${r.regraded ? ` (${plural(r.regraded, "student")} re-graded)` : ""}.`;
        });
      }
    } catch (e) { host.textContent = ""; host.appendChild(mk("p", "hint", `Couldn't load: ${e.message}`)); busy = false; return; }
    busy = false;
    host.classList.remove("cmq-reloading");
    if (pendingHost) { host = pendingHost; hostEl = host; pendingHost = null; } // the section was re-rendered while loading
    mirrorPadCss();
    host.textContent = ""; host.classList.add("qts-root", "cmq-host");
    host.classList.remove("cmq-v-expanded", "cmq-v-full");
    host.classList.toggle("cmq-v-normal", !page && qview === "normal");
    const lib = c.getLib(), cid = live(), q = F.q.trim().toLowerCase();
    const rows = model.rows.filter((r) => r.d.kind !== "test");
    const all = lib.items.map((it) => ({ it, uses: rows.filter((r) => r.d.libId === it.id) }));
    const inHere = (x) => !!hereOf(x.it.id) || x.uses.some((u) => u.courseId === cid);
    const shown = all.filter((x) =>
      (!q || String(x.it.name).toLowerCase().includes(q) || (gm && metaText(x.it).includes(q))) &&
      (!F.type || c.kindKey(x.it.kind) === F.type))
      .sort((a, z) => String(a.it.name).localeCompare(String(z.it.name)));
    if (gm) { // Quiz Game: one list, sorted by the attribute picked in Control · Find
      const keep = shown.filter((x) => G.show === "all" || isGame(x.it) || played(x.it));
      const [, val] = GSORT[G.sort] || GSORT.name, sign = G.dir === "desc" ? -1 : 1;
      const cmp = (va, vz) => (typeof va === "string" || typeof vz === "string" ? String(va).localeCompare(String(vz), undefined, { numeric: true, sensitivity: "base" }) : va - vz);
      keep.sort((a, z) => {
        const va = val(a.it, c), vz = val(z.it, c);
        if ((va === null) !== (vz === null)) return va === null ? 1 : -1; // not set: last either way
        return (va === null ? 0 : cmp(va, vz) * sign) || String(a.it.name).localeCompare(String(z.it.name));
      });
      shown.length = 0; shown.push(...keep);
    }
    if (page && !all.some((x) => x.it.id === page.libId)) page = null;
    const inCourseOf = (x, coId) => (coId === GAMES ? isGame(x.it) || played(x.it) : isGame(x.it) ? false : coId === HOMELESS ? !x.uses.length && !inHere(x) : coId === cid ? inHere(x) : x.uses.some((u) => u.courseId === coId));
    if (page) { sel = page.libId; selCourse = page.scratch && isGame((all.find((x) => x.it.id === page.libId) || {}).it) ? GAMES : cid; }
    else if (gm) { if (!shown.some((x) => x.it.id === sel)) sel = shown.length ? shown[0].it.id : null; selCourse = GAMES; }
    else if (selCourse === UPLOADS && upSel) { /* an uploaded test is shown */ }
    else if (F.show === "courses") {
      const ok = sel && shown.some((x) => x.it.id === sel && (selCourse ? inCourseOf(x, selCourse) : inHere(x) && !isGame(x.it)));
      if (!ok) { // first quiz of this course, else of any course
        const first = shown.find((x) => inHere(x) && !isGame(x.it)) || shown.find((x) => x.uses.length && !isGame(x.it)) || shown.find((x) => isGame(x.it));
        sel = first ? first.it.id : null; selCourse = first ? (isGame(first.it) ? GAMES : inHere(first) ? cid : first.uses[0].courseId) : null;
      } else if (!selCourse) selCourse = cid;
    } else if (!shown.some((x) => x.it.id === sel)) sel = shown.length ? shown[0].it.id : null;
    const open = all.find((x) => x.it.id === sel) || null;

    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad");
    const head = mk("div", "jr-stage-head");
    const nOpen = all.filter((x) => { const h = hereOf(x.it.id); const sm = h && QuizPage.summary(h.toolId, h.id); return sm && sm.openForms.length; }).length;
    const nGames = all.filter((x) => isGame(x.it)).length, nPlayed = all.reduce((a, x) => a + ((x.it.games || []).length), 0);
    head.append(gm && CMX.padSelector ? CMX.padSelector() : mk("span", "", "Quiz Bank"), mk("span", "", gm
      ? `${nGames} Quiz Game${nGames === 1 ? "" : "s"} · ${nPlayed} game${nPlayed === 1 ? "" : "s"} played`
      : `${all.filter(inHere).length} in this course${nOpen ? ` · ${nOpen} QR open` : ""} · ${all.length} in all`));
    const stack = mk("div", "jr-pad-stack");
    stack.appendChild(commandStrip(host, shown.length));
    statusEl = mk("p", "result cmq-note", note); note = "";

    const screen = mk("div", `jr-pad-screen${page ? " jr-pad-full cmq-pagemode" : ""}`);
    if (page && open) {
      const det = mk("div", "jr-pad-detail");
      const pageBox = mk("div", "jr-pad-detbody cmq-page"); // the quiz page has its own "◂ Quizzes" back button and title
      const sc = page.scratch;
      if (sc) { // a quiz this course doesn't use: its questions, edited with no students
        const ban = mk("div", "cmq-scratch");
        ban.appendChild(mk("strong", "", isGame(open.it) ? `Editing the Quiz Game “${open.it.name}”` : `Editing “${open.it.name}” — not used in this course`));
        if (isGame(open.it)) ban.appendChild(mk("p", "hint", "Multiple-choice and multiple-select questions can be played. Choices can be left blank (then the screen and phones show just A, B, C…), for questions on a slide or on paper."));
        else ban.appendChild(mk("p", "hint", "No students here. Saving puts your changes in every course that uses this quiz and re-grades the answers already given (a course whose QR code is open gets them when it closes)."));
        const bst = mk("span", "result");
        const bar = mk("div", "cmq-row");
        bar.append(
          b("Save", async () => { bst.textContent = "Saving…"; try { bst.textContent = await core().scratchSave(sc); model = null; } catch (e) { bst.textContent = `Couldn't save: ${e.message}`; } }, "btn btn-primary btn-small"),
          b("Save & close", async () => { try { note = await core().scratchSave(sc); model = null; core().scratchClose(sc); page = null; draw(host); } catch (e) { bst.textContent = `Couldn't save: ${e.message}`; } }, "btn btn-ghost btn-small"),
          b("Close without saving", () => { if (core().scratchDirty(sc) && !confirm("Close without saving? Your changes will be lost.")) return; core().scratchClose(sc); page = null; draw(host, true); }, "btn btn-ghost btn-small"),
          bst);
        ban.appendChild(bar);
        det.appendChild(ban);
      }
      det.append(pageBox); screen.appendChild(det);
      const h = sc ? { toolId: sc.toolId, id: sc.testId } : hereOf(page.libId);
      requestAnimationFrame(() => {
        try { QuizPage.mount(pageBox, h.toolId, h.id, page.view, () => { if (page) leavePage(host); }); }
        catch (e) { pageBox.textContent = `Couldn't open the quiz: ${e.message}`; }
      });
    } else {
      const quizzesView = !gm && F.show === "quizzes";
      // Courses view: "Quiz index" (by course) and "Quiz information". Quizzes view: the labels swap.
      const list = mk("div", "jr-pad-list");
      const lh = mk("div", "jr-pad-listhead");
      lh.classList.add("cmq-listhead");
      const catKeys = []; // every section drawn below, for Expand all / Collapse all
      const lhBtns = mk("span", "cmq-lh-btns");
      lhBtns.append(
        b("Expand all", () => { catKeys.forEach((k) => shut.delete(k)); draw(host, true); }, "btn btn-ghost btn-small"),
        b("Collapse all", () => { catKeys.forEach((k) => shut.add(k)); draw(host, true); }, "btn btn-ghost btn-small"));
      if (gm) { const t = mk("span", "", "Quiz Game index "); t.appendChild(mk("span", "cmq-sortnote", `by ${GSORT[G.sort] ? GSORT[G.sort][0].toLowerCase() : "name"}`)); lh.append(t, lhBtns); }
      else lh.append(mk("span", "", quizzesView ? "Quiz information" : "Quiz index"), lhBtns);
      const rowsEl = mk("div", "jr-pad-rows");
      const entries = []; // every row drawn: its tabs go under it
      const buildDet = (x, courseId) => {
        if (courseId === GAMES || (quizzesView && isGame(x.it))) return gameDetail(host, c, x.it, x.uses);
        if (quizzesView) return quizDetail(host, c, x.it, x.uses);
        if (!courseId || courseId === cid || courseId === HOMELESS) return detail(host, c, x.it, x.uses);
        const co = model.courses.find((y) => y.id === courseId); return co ? otherDetail(host, c, x.it, x.uses, co) : detail(host, c, x.it, x.uses);
      };
      const row = (x, num, courseId) => {
        const { it, uses } = x, isSurvey = isSurveyKind2(it.kind);
        const onIt = it.id === sel && (quizzesView || courseId === selCourse);
        const r = mk("button", `jr-pad-row jr-pad-full${onIt ? " on" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(onIt));
        const top = mk("span", "jr-pad-rowtop");
        top.append(mk("span", "jr-pad-n", num), mk("span", "jr-pad-d", kindShort[c.kindKey(it.kind)] || "Quiz"));
        let facts;
        if (courseId === GAMES) { // Quiz Games: how often it's been played
          const g = it.games || [], last = g[0] ? new Date(g[0].at) : null;
          facts = [`${c.qCount(it)} q`, g.length ? `played ${g.length}×` : "not played yet", last ? `last ${last.getMonth() + 1}/${last.getDate()}` : "", !isGame(it) && !gm ? "(a quiz)" : ""];
          const shownBy = gm && GSORT[G.sort] && GSORT[G.sort][3]; // the sort attribute shows on each row
          if (shownBy && !["last", "times"].includes(G.sort)) facts.splice(1, 0, shownBy(it));
        } else if (courseId === cid) { // this course: read live
          const h = hereOf(it.id), sm = h ? QuizPage.summary(h.toolId, h.id) : null;
          if (sm && sm.openForms.length) top.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
          facts = [`${c.qCount(it)} q`, isSurvey ? "" : `${it.max == null ? "—" : it.max} pts`, sm ? `${sm.students} answered` : "", sm && !isSurvey && sm.avg != null ? `avg ${pct(sm.avg)}` : ""];
        } else if (courseId && courseId !== HOMELESS) { // another course: from the index
          const there = uses.filter((u) => u.courseId === courseId), ans = there.reduce((a, u) => a + (u.d.answers || 0), 0);
          if (there.some((u) => u.d.qr)) top.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
          facts = [`${c.qCount(it)} q`, isSurvey ? "" : `${it.max == null ? "—" : it.max} pts`, `${ans} answered`];
        } else facts = [`${c.qCount(it)} q`, isSurvey ? "" : `${it.max == null ? "—" : it.max} pts`];
        r.append(top, mk("span", "jr-pad-t", it.name || "(untitled)"), mk("span", "jr-pad-s jr-pad-s-partial", facts.filter(Boolean).join(" · ")));
        if (quizzesView) { const courses = [...new Set(uses.map((u) => u.courseName))]; r.appendChild(mk("span", "jr-pad-who", courses.length ? `${courses.length} course${courses.length === 1 ? "" : "s"}` : "Not used in any course")); }
        r.addEventListener("click", () => { sel = it.id; selCourse = courseId || null; draw(host, true); });
        entries.push({ el: r, on: onIt, ek: `${courseId || ""}|${it.id}`, pick: () => { sel = it.id; selCourse = courseId || null; }, build: () => buildDet(x, courseId) });
        return r;
      };
      // this course's uploaded tests (scores marked outside GGO), listed like quizzes
      const uploadsCategory = () => {
        const tool = ScoringModule.tools.find((t) => t.type === "testbank");
        const ups = tool ? ScoringModule.testBankTests(tool.id).filter((t) => !t.quiz && (!q || String(t.name).toLowerCase().includes(q))) : [];
        const key = "uploads"; catKeys.push(key);
        const isShut = shut.has(key) && selCourse !== UPLOADS;
        const hd = mk("button", `jr-pad-cat jr-pad-cat-uploads${isShut ? " shut" : ""}`); hd.type = "button";
        hd.append(mk("span", "jr-pad-cat-arrow", isShut ? "▸" : "▾"), mk("span", "jr-pad-cat-name", "Uploaded scores · this course"), mk("span", "jr-pad-cat-count", String(ups.length).padStart(2, "0")));
        hd.addEventListener("click", () => { if (shut.has(key)) shut.delete(key); else shut.add(key); draw(host, true); });
        rowsEl.appendChild(hd);
        if (isShut) return;
        if (!ups.length) rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", F.q ? "Nothing matches." : "None. “Upload scores” in Command brings in a paper test's or another app's scores."));
        ups.forEach((t, n) => {
          const onIt = selCourse === UPLOADS && upSel === t.id;
          const r = mk("button", `jr-pad-row jr-pad-full${onIt ? " on" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(onIt));
          const top = mk("span", "jr-pad-rowtop"); top.append(mk("span", "jr-pad-n", String(n + 1).padStart(2, "0")), mk("span", "jr-pad-d", "Upload"));
          const links = ScoringModule.itemsUsingTest ? ScoringModule.itemsUsingTest(tool.id, t.id).length : 0;
          r.append(top, mk("span", "jr-pad-t", t.name || "(untitled)"), mk("span", "jr-pad-s jr-pad-s-partial", [`${Object.keys(t.scores || {}).length}/${RosterModule.students.length} matched`, t.maxPoints ? `out of ${t.maxPoints}` : "", links ? `→ ${plural(links, "item")}` : "not bridged"].filter(Boolean).join(" · ")));
          r.addEventListener("click", () => { testBankImports.delete(tool.id); upSel = t.id; selCourse = UPLOADS; sel = null; draw(host, true); });
          rowsEl.appendChild(r);
          entries.push({ el: r, on: onIt, ek: `up|${t.id}`, pick: () => { testBankImports.delete(tool.id); upSel = t.id; selCourse = UPLOADS; sel = null; }, build: () => uploadDetail(host, t.id) });
        });
      };
      const category = (key, label, items, courseId, empty) => {
        catKeys.push(key);
        const isShut = shut.has(key) && !items.some((x) => x.it.id === sel && (quizzesView || courseId === selCourse));
        const hd = mk("button", `jr-pad-cat jr-pad-cat-${key.replace(/[^a-z0-9-]/gi, "")}${isShut ? " shut" : ""}`); hd.type = "button";
        hd.append(mk("span", "jr-pad-cat-arrow", isShut ? "▸" : "▾"), mk("span", "jr-pad-cat-name", label), mk("span", "jr-pad-cat-count", String(items.length).padStart(2, "0")));
        hd.addEventListener("click", () => { if (shut.has(key)) shut.delete(key); else shut.add(key); draw(host, true); });
        rowsEl.appendChild(hd);
        if (isShut) return;
        if (!items.length && empty) rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", empty));
        items.forEach((x, n) => rowsEl.appendChild(row(x, String(n + 1).padStart(2, "0"), courseId)));
      };
      if (gm) {
        const none = F.q || F.type ? "Nothing matches." : null;
        category("g-games", "Quiz Games", shown.filter((x) => isGame(x.it)), GAMES, none || "No Quiz Games yet. Make one with “+ New Quiz Game”.");
        category("g-played", "Other quizzes played as games", shown.filter((x) => !isGame(x.it) && played(x.it)), GAMES, none || "No other quiz has been played as a game yet.");
        if (G.show === "all") category("g-other", "Other quizzes", shown.filter((x) => !isGame(x.it) && !played(x.it)), GAMES, none || "None.");
      } else if (quizzesView) {
        category("all", "All quizzes", shown, null, all.length ? "Nothing matches." : "No quizzes yet. Make one with “+ New”.");
        uploadsCategory();
      } else {
        const inCourse = (coId) => shown.filter((x) => !isGame(x.it) && (coId === cid ? inHere(x) : x.uses.some((u) => u.courseId === coId)));
        category(`c-${cid}`, "This course", inCourse(cid), cid, F.q || F.type ? "Nothing matches." : "No quizzes in this course yet. Make one with “+ New”.");
        uploadsCategory();
        model.courses.filter((co) => co.id !== cid).sort((a, z) => String(a.name).localeCompare(String(z.name)))
          .forEach((co) => category(`c-${co.id}`, co.name, inCourse(co.id), co.id, F.q || F.type ? "Nothing matches." : "No quizzes."));
        category("homeless", "Homeless Quizzes", shown.filter((x) => !isGame(x.it) && !x.uses.length && !inHere(x)), HOMELESS, F.q || F.type ? "Nothing matches." : "Every quiz is used in a course.");
        category("games", "Quiz Games", shown.filter((x) => isGame(x.it) || played(x.it)).sort((a, z) => (isGame(z.it) - isGame(a.it)) || String(a.it.name).localeCompare(String(z.it.name))), GAMES, F.q || F.type ? "Nothing matches." : "No Quiz Games yet. Make one with “+ New ▸ Quiz Game”, or play any quiz as a game.");
      }
      list.append(lh, rowsEl);
      const normal = qview === "normal";
      const det = mk("div", "jr-pad-detail");
      const dh = mk("div", "jr-pad-dethead");
      dh.appendChild(mk("span", "jr-pad-dlabel", gm ? "Quiz Game information" : quizzesView ? "Quiz index" : "Quiz information"));
      det.appendChild(dh);
      const db = mk("div", "jr-pad-detbody");
      // each entry: Duplicate / Rename / Export / Delete under the picked one, then its coloured tabs; a tab opens its section
      // underneath (Normal view) or on the right (Focused view)
      const pickTab = (e, key, cur) => { e.pick(); tabOpen.set(e.ek, cur === key ? "" : key); draw(host, true); };
      entries.forEach((e) => {
        if (!normal && !e.on) return;
        let d; try { d = e.build(); } catch (err) { d = mk("p", "hint", `Couldn't show it: ${err.message}`); }
        if (!normal) { // Focused view: the picked quiz on the right with all its sections at once; its Duplicate / Rename… row under it in the index
          const mg = d.querySelector(":scope > .cmq-manage");
          const card = mk("div", "cmq-card on"), wrap = mk("div", "cmq-entry on"); e.el.before(card); card.appendChild(wrap); wrap.appendChild(e.el);
          if (mg) { mg.classList.add("cmq-manage-row"); wrap.appendChild(mg); }
          db.appendChild(statusEl); db.appendChild(d);
          return;
        }
        const parts = splitDet(d), after = []; // Normal view: tabs under every quiz
        const cur = tabOpen.get(e.ek);
        const tab = parts.tabs.find((t) => t.key === "meta") || parts.tabs.find((t) => t.key === cur); // the game settings show at once
        if (e.on && parts.manage) { parts.manage.classList.add("cmq-manage-row"); after.push(parts.manage); }
        if (parts.tabs.length) after.push(tabStrip(parts.tabs, tab ? tab.key : "", (k) => pickTab(e, k, tab ? tab.key : ""), e.on));
        let below = null;
        if (tab) { below = mk("div", "cmq-open"); const head = parts.head; head.querySelectorAll(":scope > .cmq-headrow, :scope > .cmq-title, :scope > .cmq-meta").forEach((x) => x.remove()); if (head.children.length) below.appendChild(head); below.appendChild(tabPanel(tab, parts.tabs.indexOf(tab) + 1)); }
        // one block per quiz: its row, its buttons and its tabs, edged on the left; an open section runs full width below it
        // a card: the quiz half (its row, buttons, tabs and open section), then the QR Form Manager half
        const card = mk("div", `cmq-card${e.on ? " on" : ""}`), wrap = mk("div", `cmq-entry${e.on ? " on" : ""}${tab ? " open" : ""}`);
        e.el.before(card); card.appendChild(wrap); wrap.append(e.el, ...after);
        if (below) card.appendChild(below);
        if (parts.qrm) card.appendChild(parts.qrm);
      });
      if (normal) {
        rowsEl.prepend(statusEl);
        if (!gm && selCourse === UPLOADS && upSel === "import") { const imp = mk("div", "cmq-card"), io = mk("div", "cmq-open cmq-import"); io.appendChild(uploadDetail(host, "import")); imp.appendChild(io); rowsEl.prepend(imp); }
        lhBtns.appendChild(qviewMenu(host));
      } else {
        if (!db.contains(statusEl)) db.appendChild(statusEl);
        if (!gm && selCourse === UPLOADS && upSel === "import") { dh.firstChild.textContent = "Upload scores"; db.appendChild(uploadDetail(host, "import")); }
        else if (!gm && selCourse === UPLOADS && upSel) dh.firstChild.textContent = "Uploaded scores";
        if (db.children.length <= 1) db.appendChild(mk("p", "hint", gm ? "Pick one in the index, or make one with “+ New Quiz Game”." : "Pick a quiz in the index, or make one with “+ New”."));
        const hq = !gm && sel && selCourse !== UPLOADS && hereOf(sel);
        if (hq && window.GGOConsole) { // full screen, for running the quiz in class
          const cb = b("🖥 Console", () => openQuizConsole(host, sel), "btn btn-primary btn-small cmq-consolebtn", "Full screen, for running this quiz in class: its QR forms, results, questions… in windows you arrange");
          dh.style.display = "flex"; dh.style.alignItems = "center"; cb.style.marginLeft = "auto";
          dh.appendChild(cb);
        }
      }
      det.appendChild(db);
      screen.append(list, det);
    }
    stack.appendChild(screen);
    stack.appendChild(controlScreen(host, shown.length, all.length));
    if (padCtl !== "filter" && !page) { stack.classList.add("jr-pad-alt-on"); stack.appendChild(altScreen(host, all)); }
    wrap.append(head, stack, footBar(host, open && open.it, shown));
    host.appendChild(wrap);
    if (page) statusEl.hidden = !statusEl.textContent;
    fitSoon();
  }

  // ---------- the pad fits the window (like the journal's) ----------
  function fit() {
    const host = hostEl; if (!host || !host.isConnected) return;
    const wrap = host.querySelector(".cmq-pad"), screen = wrap && wrap.querySelector(".jr-pad-stack > .jr-pad-screen:not(.jr-pad-alt)");
    if (!screen || !wrap.offsetHeight) return;
    if (screen.classList.contains("cmq-pagemode")) { screen.style.height = "auto"; return; } // a quiz's page: full length, the page scrolls
    const ring = 8, top = wrap.getBoundingClientRect().top + window.scrollY, rest = wrap.offsetHeight - screen.offsetHeight;
    let end = 0;
    for (const el of document.body.children) {
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.position === "fixed" || cs.position === "absolute") continue;
      end = Math.max(end, el.getBoundingClientRect().bottom + window.scrollY + (parseFloat(cs.marginBottom) || 0));
    }
    end += parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const below = Math.max(0, end - (top + wrap.offsetHeight));
    let h = window.innerHeight - top - rest - below - ring;
    if (h < 300) h = window.innerHeight - rest - ring * 2 - 12; // starts too low on the page: fill the window instead
    h = Math.max(300, Math.floor(h));
    if (Math.abs(screen.offsetHeight - h) > 1) screen.style.height = `${h}px`;
  }
  let fitQ = false;
  function fitSoon() { if (fitQ) return; fitQ = true; requestAnimationFrame(() => { fitQ = false; fit(); }); }
  window.addEventListener("resize", fitSoon);

  CMX.quizLibrary = (host, opts) => { const g = !!(opts && opts.game); if (g !== gm) { page = null; padCtl = "filter"; } gm = g; host.classList.add("qts-root"); model = null; draw(host); };
  /** Opens a quiz in Scoring → Quiz Bank (view: "build" | "give" | "results", or null for its summary). */
  CMX.openQuiz = (libId, view) => { gm = false; sel = libId; selCourse = ScoringModule.currentCourseId; page = view ? { libId, view } : null; padCtl = "filter"; CMX.openQuizBank(); };
  /** Scoring → Quiz Bank (the quizzes moved there from Class Material). */
  CMX.openQuizBank = () => {
    const tool = liveTool();
    if (!tool.shown) { tool.shown = true; try { renderScoringToolTabs(); } catch (e) {} } // going to a quiz adds the Quiz Bank tab
    gm = false;
    window.showTab("scoring");
    if (typeof showScoringMode === "function") showScoringMode(tool.id);
  };
  // ---------- menus open inside the pad, under their button (not floating over the page) ----------
  // The dropdowns come from three places (quiz engine, quiz page, Style); each adds a floating list to the page.
  // One opened from a button in the pad is moved straight back into the pad, just below that button.
  let lastBtn = null;
  document.addEventListener("click", (e) => { lastBtn = e.target && e.target.closest ? e.target.closest("button") : null; }, true);
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (!(n instanceof HTMLElement) || !n.matches(".qts-menu, .qz-menu-list, .qs-menu")) continue;
      const btn = lastBtn;
      if (!btn || !btn.isConnected || !btn.closest(".cmq-pad")) continue;
      let wrap = btn.parentElement;
      if (!wrap.classList.contains("cmq-mwrap")) { wrap = mk("span", "cmq-mwrap"); btn.replaceWith(wrap); wrap.appendChild(btn); }
      n.classList.add("cmq-inline-menu");
      wrap.appendChild(n);
    }
  }).observe(document.body, { childList: true });

  const css = mk("style");
  css.textContent = `
.cmq-note:empty { display:none; }
.cmq-host .cmq-sortnote { font-weight:400; font-size:.72rem; opacity:.7; text-transform:none; letter-spacing:normal; flex:none !important; }
/* the pad in every theme (Tron: Legacy also gets the journal pad's own styling, mirrored above) */
.cmq-host .cmq-pad { border:1px solid var(--line); border-radius:12px; background:var(--card); padding:10px 14px 8px; }
.cmq-host .jr-stage-head, .cmq-host .jr-stage-foot { display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:.8rem; color:var(--ink-soft); padding:2px 2px 8px; }
.cmq-host .jr-stage-foot { padding:8px 2px 2px; }
:root:not([data-theme="tron-legacy"]) .cmq-host .jr-stage-foot > span:first-child { visibility:hidden; } /* "Link" is Tron lettering */
.cmq-host .jr-pad-bars { display:inline-flex; gap:6px; }
.cmq-host .jr-pad-bar { display:inline-flex; flex-direction:column; align-items:center; gap:3px; background:none; border:0; cursor:pointer; color:var(--ink-soft); font:inherit; font-size:.72rem; }
.cmq-host .jr-pad-bar i { display:block; width:42px; height:5px; border-radius:3px; background:var(--line); }
.cmq-host .jr-pad-bar.on { color:var(--ink); font-weight:700; } .cmq-host .jr-pad-bar.on i { background:var(--green); }
.cmq-host .jr-pad-stack { position:relative; }
.cmq-host .jr-pad-stack.jr-pad-alt-on > :not(.jr-pad-alt) { visibility:hidden; }
.cmq-host .jr-pad-cmd { margin-bottom:10px; }
.cmq-host .jr-pad-cmdhead { display:flex; justify-content:space-between; font-size:.78rem; color:var(--ink-soft); margin-bottom:4px; }
.cmq-host .jr-pad-screen { display:grid; grid-template-columns:minmax(240px, 34%) 1fr; height:520px; border:1px solid var(--line); border-radius:10px; overflow:hidden; background:var(--card); }
.cmq-host .jr-pad-screen.cmq-pagemode { display:block; height:auto; overflow:visible; }
.cmq-host .jr-pad-screen.jr-pad-alt { position:absolute; inset:0; height:auto; display:flex; flex-direction:column; }
.cmq-host .jr-pad-list { display:flex; flex-direction:column; min-height:0; border-right:1px solid var(--line); }
.cmq-host .jr-pad-listhead, .cmq-host .jr-pad-dethead { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; border-bottom:1px solid var(--line); font-weight:700; font-size:.85rem; }
.cmq-host .jr-pad-rows { flex:1; min-height:0; overflow:auto; }
.cmq-host.cmq-reloading { cursor:progress; }
.cmq-qgtable { --sc: var(--qc, #b4443c); margin-bottom: 8px; }
.cmq-gw .pres-dataset-table .pres-ds-use .pres-ds-count input { width:auto; }
.cmq-host .jr-pad-cat { position:sticky; top:0; z-index:1; display:flex; gap:8px; width:100%; padding:6px 12px; border:0; border-bottom:1px solid var(--line); background:var(--paper); color:var(--ink); font:inherit; font-size:.78rem; font-weight:700; cursor:pointer; text-align:left; }
.cmq-host .jr-pad-cat-name { flex:1; }
.cmq-host .jr-pad-row { display:grid; gap:2px; width:100%; padding:8px 12px; border:0; border-bottom:1px solid var(--line); background:none; color:var(--ink); font:inherit; text-align:left; cursor:pointer; }
.cmq-host .jr-pad-row.on { background:color-mix(in srgb, var(--green) 14%, transparent); box-shadow:inset 3px 0 0 var(--green); }
.cmq-host .jr-pad-rowtop { display:flex; gap:8px; font-size:.75rem; color:var(--ink-soft); }
.cmq-host .jr-pad-t { font-weight:700; }
.cmq-host .jr-pad-s, .cmq-host .jr-pad-who { font-size:.8rem; color:var(--ink-soft); }
.cmq-host .jr-pad-empty { padding:12px; font-size:.85rem; color:var(--ink-soft); }
.cmq-host .jr-pad-detail { display:flex; flex-direction:column; min-height:0; }
.cmq-host .jr-pad-detbody { flex:1; min-height:0; overflow:auto; padding:14px 18px; }
.cmq-host .cmq-pagemode .jr-pad-detbody { overflow:visible; padding:14px 16px; }
.cmq-host .jr-pad-alt-body { flex:1; min-height:0; overflow:auto; padding:14px 18px; }
.cmq-host .jr-sf { margin:10px 0 0; padding:8px 12px; border:1px solid var(--line); border-radius:10px; }
.cmq-host .jr-sf-top { display:flex; flex-wrap:wrap; gap:8px 14px; align-items:center; justify-content:space-between; margin-bottom:6px; }
.cmq-host .jr-sf-grid { display:flex; flex-wrap:wrap; gap:8px 12px; align-items:flex-end; }
.cmq-host .jr-sf-grid label { display:flex; flex-direction:column; font-size:.78rem; gap:2px; }
.cmq-host .jr-pad-back { font-size:.75rem; }
/* menus inside the pad, under their button */
.cmq-pad .cmq-mwrap { display:inline-flex; flex-direction:column; align-items:flex-start; gap:4px; vertical-align:top; }
.cmq-pad :has(> .cmq-mwrap) { align-items:flex-start; } /* an open menu grows its row downward; the row's other buttons stay at the top */
.cmq-pad .cmq-inline-menu { position:static !important; top:auto !important; left:auto !important; z-index:auto !important; box-shadow:none !important; margin:0 0 4px; animation:cmq-drop .18s ease-out; }
@keyframes cmq-drop { from { opacity:0; transform:translateY(-4px); } to { opacity:1; transform:none; } }
/* "+ New": a shaded box opening to the right of the button, pushing the rest along */
.cmq-newbox { display:inline-flex; flex-wrap:nowrap; gap:6px; align-items:center; padding:4px 8px; border-radius:8px; background:color-mix(in srgb, var(--green) 12%, var(--card)); border:1px solid color-mix(in srgb, var(--green) 40%, var(--line)); overflow:hidden; white-space:nowrap; animation:cmq-open-right .28s ease-out; }
@keyframes cmq-open-right { from { max-width:0; opacity:0; padding-left:0; padding-right:0; } to { max-width:720px; opacity:1; } }
[data-theme="tron-legacy"] .cmq-newbox { border-radius:0; background:rgba(0,217,255,.08); border-color:rgba(0,217,255,.45); box-shadow:inset 0 0 14px rgba(0,217,255,.12); }
.cmq-det .cmq-h4 { margin:6px 0 6px; font-size:.9rem; }
table.cmq-courses td.cmq-go { white-space:nowrap; }
table.cmq-courses td.cmq-go .cmq-step { padding:3px 10px; font-size:.82rem; margin-right:6px; }
table.cmq-courses td.cmq-herecell { font-weight:700; }
[data-theme="tron-legacy"] .cmq-det .cmq-h4 { font-family:var(--font-heading); font-size:.62rem; letter-spacing:.22em; text-transform:uppercase; color:#4fe0ff; }
.cmq-host .cmq-qr { color:var(--green); font-weight:700; }
.cmq-det .cmq-title { margin:0 0 2px; font-family:var(--font-heading); font-size:1.3rem; }
.cmq-det .cmq-meta { margin:0 0 10px; color:var(--ink-soft); }
.cmq-det .cmq-status { display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; margin:0 0 10px; font-size:.9rem; }
.cmq-det .qz-counts { margin:0 0 14px; }
/* Quiz information: framed sections */
.cmq-info { max-width:1100px; }
/* Quiz information fits the pad: header, bridge and manage rows stay compact; the four quadrants share the rest and scroll inside */
.cmq-host .jr-pad-detbody:has(> .cmq-info) { display:flex; flex-direction:column; padding:10px 14px; }
.cmq-host .jr-pad-detbody:has(> .cmq-info) > .cmq-info { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; }
.cmq-info > * { flex:none; }
.cmq-info .cmq-headrow { display:flex; align-items:baseline; gap:14px; flex-wrap:wrap; margin:0 0 8px; }
.cmq-info .cmq-headrow .cmq-title, .cmq-info .cmq-headrow .cmq-meta { margin:0; }
.cmq-info > .cmq-bridge { display:flex; align-items:center; gap:6px 14px; flex-wrap:wrap; margin:0 0 8px; padding:6px 12px; }
.cmq-info > .cmq-bridge > .cmq-sec-head { display:contents; }
.cmq-info > .cmq-bridge > .cmq-sec-head > .btn { order:2; margin-left:auto; }
.cmq-info > .cmq-bridge > :not(.cmq-sec-head) { order:1; margin:0; padding:0; border:0; }
.cmq-info > .cmq-grid { flex:1 1 auto; min-height:300px; grid-template-rows:minmax(0, 3fr) minmax(0, 2fr); gap:8px; } /* QR forms and Results get more room */
.cmq-info .cmq-grid > .cmq-sec { display:flex; flex-direction:column; min-height:0; padding:8px 12px 8px; }
.cmq-info .cmq-grid > .cmq-sec > .cmq-sec-head { flex:none; margin-bottom:4px; }
.cmq-info .cmq-sec-body { flex:1 1 auto; min-height:0; overflow:auto; padding-right:4px; }
.cmq-info .cmq-sec-body .cmq-line { padding:3px 0; line-height:1.3; min-height:0; } /* tighter rows inside the quadrants */
.cmq-info .cmq-sec-body { scrollbar-width:thin; scrollbar-color:color-mix(in srgb, var(--ink-soft) 55%, transparent) transparent; }
[data-theme="tron-legacy"] .cmq-info .cmq-sec-body { scrollbar-color:rgba(0,217,255,.55) rgba(0,217,255,.06); }
.cmq-host .jr-pad-dethead > .cmq-manage-head { display:flex; gap:4px; margin:0 0 0 auto; padding:0; border:0; flex:none; align-items:center; }
.cmq-manage-head .btn { padding:2px 8px; font-size:.7rem; letter-spacing:0; text-transform:none; white-space:nowrap; }
.cmq-pad .jr-pad-dethead .cmq-mwrap { position:relative; }
.cmq-pad .jr-pad-dethead .cmq-inline-menu { position:absolute !important; top:calc(100% + 4px) !important; right:0; left:auto !important; z-index:30 !important; width:max-content; max-width:440px; box-shadow:0 8px 24px rgba(0,0,0,.35) !important; }
@media (max-width:1000px) { .cmq-info > .cmq-grid { grid-template-rows:none; } .cmq-info .cmq-grid > .cmq-sec { max-height:340px; } }
.cmq-sec { border:1px solid var(--line); border-radius:10px; padding:10px 14px 12px; background:color-mix(in srgb, var(--paper) 55%, var(--card)); }
.cmq-sec-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:0 0 8px; padding-bottom:6px; border-bottom:1px solid var(--line); }
.cmq-sec-label { font-size:.74rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:var(--ink-soft); }
.cmq-bridge { margin:4px 0 12px; }
.cmq-games td:last-child { white-space:normal; }
/* Quiz game settings (meta-information) */
.cmq-meta-edit { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:8px 12px; margin:4px 0 10px; }
.cmq-meta-edit .cmq-mf { display:flex; flex-direction:column; gap:2px; font-size:.75rem; color:var(--ink-soft); }
.cmq-meta-edit .cmq-mf input, .cmq-meta-edit .cmq-mf select, .cmq-meta-edit .cmq-mf textarea { font:inherit; font-size:.85rem; color:var(--ink); }
.cmq-meta-edit .cmq-mf-notes { grid-column:1 / -1; }
.cmq-meta-edit .cmq-meta-foot { grid-column:1 / -1; display:flex; gap:10px; align-items:center; justify-content:space-between; }
.cmq-meta-edit .cmq-meta-foot .hint { margin:0; }
.cmq-info > .cmq-meta-sec { flex:1 1 auto; min-height:0; overflow:auto; }
.cmq-meta-line { display:flex; flex-wrap:wrap; gap:6px; margin:2px 0 10px; }
.cmq-meta-line > .hint { margin:0; }
.cmq-meta-chip { display:inline-flex; gap:6px; align-items:baseline; border:1px solid var(--line); border-radius:999px; padding:2px 10px; font-size:.8rem; }
.cmq-meta-chip b { font-size:.66rem; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-soft); }
.cmq-meta-notes { flex-basis:100%; margin:2px 0 0; font-size:.85rem; color:var(--ink-soft); white-space:pre-wrap; }
[data-theme="tron-legacy"] .cmq-meta-chip { border-color:rgba(0,217,255,.35); background:rgba(0,217,255,.05); }
[data-theme="tron-legacy"] .cmq-meta-chip b { color:#7fe6ff; }
.cmq-info > .cmq-bridge > .cmq-bedit { order:3 !important; flex-basis:100%; width:100%; display:grid; gap:4px; margin-top:6px !important; }
.cmq-bedit > .hint { margin:0 0 4px; }
.cmq-bcat { font-size:.74rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; color:var(--ink-soft); margin:8px 0 2px; padding-bottom:3px; border-bottom:1px solid var(--line); }
.cmq-bitem { padding:4px 0; border-bottom:1px solid color-mix(in srgb, var(--line) 60%, transparent); }
.cmq-bhead { display:flex; align-items:center; gap:8px; cursor:pointer; flex-wrap:wrap; }
.cmq-bname { font-weight:700; } .cmq-bfacts { color:var(--ink-soft); font-size:.8rem; }
.cmq-bsrc { display:grid; gap:4px; margin:6px 0 4px 26px; padding:6px 10px; max-width:640px; border-left:2px solid var(--green); background:color-mix(in srgb, var(--green) 6%, transparent); }
.cmq-bsrow { display:flex; align-items:center; gap:8px; font-size:.85rem; } .cmq-bsrow > span:first-child { flex:1; }
.cmq-w { width:56px; text-align:right; padding:3px 6px; font:inherit; border:1px solid var(--line); border-radius:5px; background:var(--paper); color:var(--ink); }
.cmq-bsel { max-width:180px; font:inherit; font-size:.8rem; padding:2px 4px; }
.cmq-pct { width:12px; color:var(--ink-soft); } .cmq-bnote { font-size:.72rem; color:var(--ink-soft); }
.cmq-upload { display:flex; flex-direction:column; gap:12px; }
/* Quiz information and uploaded tests: stat tiles, then numbered sections (the Paper Grader's look) running edge to edge */
.cmq-host .jr-pad-detbody:has(> .cmq-pg) { display:block !important; overflow:auto; padding:10px 14px 18px !important; }
.cmq-host .jr-pad-detbody:has(> .cmq-pg) > .cmq-info.cmq-pg { display:flex; flex-direction:column; flex:none; min-height:0; overflow:visible; gap:12px; }
.cmq-info.cmq-pg, .cmq-upload.cmq-pg { max-width:none !important; }
.cmq-pg .cmq-quads { margin:0 -14px; gap:10px; }
.cmq-pg .cmq-quads > .cmq-pq.cmq-bridge { margin:0; }
.cmq-pq.pg-q-rub { --qc:#3d6fb6; } .cmq-pq.pg-q-qr { --qc:#b4443c; } .cmq-pq.pg-q-text { --qc:#2f8f6b; } .cmq-pq.pg-q-photo { --qc:#c07a1c; } .cmq-pq.pg-q-fb { --qc:#8a4fbf; }
[data-theme="tron-legacy"] .cmq-pq.pg-q-rub { --qc:#00d9ff; } [data-theme="tron-legacy"] .cmq-pq.pg-q-qr { --qc:#ff6b6b; } [data-theme="tron-legacy"] .cmq-pq.pg-q-text { --qc:#3dffb0; } [data-theme="tron-legacy"] .cmq-pq.pg-q-photo { --qc:#ffb347; } [data-theme="tron-legacy"] .cmq-pq.pg-q-fb { --qc:#c792ff; }
.cmq-pg .cmq-quads > .cmq-pq, [data-theme] .cmq-pg .cmq-quads > .cmq-pq { border-radius:0; border-right:0; border-left:6px solid var(--qc); box-shadow:none;
  background:color-mix(in srgb, color-mix(in srgb, var(--qc) 40%, #000) 14%, transparent); }
.cmq-pg .cmq-quads > .cmq-pq > .pg-quadhead, [data-theme] .cmq-pg .cmq-quads > .cmq-pq > .pg-quadhead { background:color-mix(in srgb, color-mix(in srgb, var(--qc) 40%, #000) 24%, transparent); }
.cmq-pg .cmq-quads > .cmq-pq .pg-quadnum { background:var(--qc); }
/* Duplicate / Rename / Export / Delete under the picked quiz in the index */
.cmq-manage-row .btn { padding:2px 8px; font-size:.72rem; letter-spacing:0; text-transform:none; white-space:nowrap; }
.cmq-host .jr-pad-dethead > .cmq-viewwrap { margin-left:auto; }
/* Normal view: the index's list fills the screen (no information panel); Focused view: index + information */
.cmq-host.cmq-v-normal .jr-pad-screen, [data-theme] .cmq-host.cmq-v-normal .jr-pad-screen { grid-template-columns:minmax(0, 1fr) !important; }
.cmq-host.cmq-v-normal .jr-pad-screen > .jr-pad-detail { display:none !important; }
.cmq-host .cmq-lh-btns > .cmq-viewwrap { margin-left:6px; }
/* an entry's sections: coloured tabs under it; a tab opens its section (underneath, or on the right) on a tint of its colour */
.cmq-tab.pg-q-rub, .cmq-tabpanel.pg-q-rub { --qc:#3d6fb6; } .cmq-tab.pg-q-qr, .cmq-tabpanel.pg-q-qr { --qc:#b4443c; } .cmq-tab.pg-q-text, .cmq-tabpanel.pg-q-text { --qc:#2f8f6b; } .cmq-tab.pg-q-photo, .cmq-tabpanel.pg-q-photo { --qc:#c07a1c; } .cmq-tab.pg-q-fb, .cmq-tabpanel.pg-q-fb { --qc:#8a4fbf; }
[data-theme="tron-legacy"] .cmq-tab.pg-q-rub, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-rub { --qc:#00d9ff; } [data-theme="tron-legacy"] .cmq-tab.pg-q-qr, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-qr { --qc:#ff6b6b; } [data-theme="tron-legacy"] .cmq-tab.pg-q-text, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-text { --qc:#3dffb0; } [data-theme="tron-legacy"] .cmq-tab.pg-q-photo, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-photo { --qc:#ffb347; } [data-theme="tron-legacy"] .cmq-tab.pg-q-fb, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-fb { --qc:#c792ff; }
/* QR Forms: blue (the forms' colour everywhere) */
:is(.cmq-tab, .cmq-tabpanel, .cmq-pq).pg-q-qrm { --qc:#2f6fd1; } [data-theme="tron-legacy"] :is(.cmq-tab, .cmq-tabpanel, .cmq-pq).pg-q-qrm { --qc:#4f8bff; }
.cmq-tab.pg-q-none, .cmq-tabpanel.pg-q-none, .cmq-pq.pg-q-none, [data-theme] .cmq-pq.pg-q-none { --qc:var(--cmq-edge); } /* the Bridge: the quiz's own colour */
.cmq-host { --cmq-edge:var(--green); } [data-theme="tron-legacy"] .cmq-host { --cmq-edge:#00d9ff; }
/* a quiz in the list: row, buttons and tabs in one block with a solid edge on the left (the picked one's is coloured) */
.cmq-host .jr-pad-rows > .cmq-card { border-bottom:1px solid var(--line); }
.cmq-card > .cmq-entry { border-left:4px solid transparent; }
.cmq-btnpair { display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
.cmq-split { display:inline-flex; align-items:stretch; }
.cmq-split > .btn { margin:0 !important; }
.cmq-split > .cmq-split-main { border-top-right-radius:0 !important; border-bottom-right-radius:0 !important; }
.cmq-split > .cmq-split-side { border-top-left-radius:0 !important; border-bottom-left-radius:0 !important; border-left-width:0 !important; padding-left:7px !important; padding-right:7px !important; box-shadow:inset 1px 0 0 currentColor; }
/* Expanded view: each quiz (with its open section) is its own card, with a gap between quizzes */
.cmq-host.cmq-v-normal .jr-pad-rows > .cmq-card { margin:10px 10px 0; border:1px solid var(--line); border-radius:5px; box-shadow:0 2px 6px rgba(0,0,0,.12); overflow:hidden; }
.cmq-host.cmq-v-normal .jr-pad-rows > :is(.jr-pad-cat, .jr-blank) + .cmq-card { margin-top:10px; }
.cmq-host.cmq-v-normal .jr-pad-rows > .cmq-card:has(+ .jr-pad-cat), .cmq-host.cmq-v-normal .jr-pad-rows > .cmq-card:last-child { margin-bottom:12px; }
[data-theme="tron-legacy"] .cmq-host.cmq-v-normal .jr-pad-rows > .cmq-card { border-color:rgba(0,217,255,.28); box-shadow:0 0 10px rgba(0,217,255,.08); }
.cmq-card > .cmq-entry.on { border-left-color:var(--cmq-edge); background:color-mix(in srgb, var(--cmq-edge) 6%, transparent); }
/* Tron: the picked quiz is a block of Tron orange with dark lettering, like the Presentation Calc's picked project */
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-card > .cmq-entry.on { --pk-ink:#0a1a2b;
  background:linear-gradient(180deg, rgba(255,140,20,.94), rgba(240,100,0,.9)) !important; border-left-color:#fff2d0 !important;
  box-shadow:0 0 0 1px #ffc266, 0 0 14px 2px rgba(255,160,40,.9), 0 0 38px 8px rgba(255,140,26,.55), inset 0 0 18px rgba(255,200,120,.35);
  animation:cmq-pk-glow 2.4s ease-in-out infinite; position:relative; z-index:1; }
@keyframes cmq-pk-glow { 50% { box-shadow:0 0 0 1px #ffd28a, 0 0 20px 4px rgba(255,170,50,1), 0 0 52px 12px rgba(255,140,26,.7), inset 0 0 22px rgba(255,210,140,.45); } }
@media (prefers-reduced-motion: reduce) { .cmq-card > .cmq-entry.on { animation:none !important; } }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-card:has(> .cmq-entry.on) { overflow:visible !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row.on { background:transparent !important; box-shadow:none !important; border-color:transparent !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row.on::before, :is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row.on::after { display:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row .jr-pad-t { color:var(--pk-ink) !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row .jr-pad-n { color:#22303f !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row .jr-pad-s { color:#1d2b3a !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row .jr-pad-d { background:var(--pk-ink) !important; color:#ffe14d !important; border-color:var(--pk-ink) !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on .jr-pad-row :is(.cmq-qr, .jr-pad-task) { color:var(--pk-ink) !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row { background:transparent !important; border-color:rgba(10,26,43,.25) !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row .btn { background:rgba(10,26,43,.12) !important; color:var(--pk-ink) !important; border-color:var(--pk-ink) !important; box-shadow:none !important; text-shadow:none !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row .cmq-split-side { box-shadow:inset 1px 0 0 var(--pk-ink) !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row .btn:hover { background:var(--pk-ink) !important; color:#ffe14d !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row .btn.cmq-danger { color:#7a0d0d !important; border-color:#7a0d0d !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-manage-row .btn.cmq-danger:hover { background:#7a0d0d !important; color:#fff !important; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .cmq-entry.on > .cmq-tabs { background:#07131d; } /* the section tabs keep their own colours */
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .jr-pad-row.on { background:linear-gradient(90deg, rgba(150,62,0,.6), rgba(70,26,0,.3)); box-shadow:inset 3px 0 0 #ff9a2e; }
:is([data-theme="tron-legacy"] .cmq-host:not(.pcp-host), [data-theme="tron-legacy"] #classmaterial-panel .cmq-host:not(.pcp-host)) .jr-pad-row.on .jr-pad-t { text-shadow:0 0 8px rgba(255,140,20,.85), 0 0 2px rgba(255,190,120,.9); }
.cmq-host .cmq-entry > .jr-pad-row, [data-theme] .cmq-host .cmq-entry > .jr-pad-row { box-shadow:none !important; border-left:0 !important; }
.cmq-host .cmq-entry > .cmq-manage-row, [data-theme] .cmq-host .cmq-entry > .cmq-manage-row { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; margin:0; padding:2px 12px 8px; border:0 !important; background:transparent !important; }
/* the tabs: flat, equal blocks edge to edge (from the quiz's edge to the right edge); the open one gains a line on top */
.cmq-entry > .cmq-tabs { display:flex; gap:0; margin:0; padding:0; border:0; }
.cmq-tab, [data-theme] .cmq-tab { flex:1 1 0; min-width:0; display:flex; align-items:center; gap:8px; margin:0; padding:9px 12px; border:0; border-top:3px solid transparent; border-radius:0;
  background:color-mix(in srgb, var(--qc) 16%, transparent); color:var(--ink); font:inherit; font-size:.85rem; font-weight:700; letter-spacing:0; text-transform:none; cursor:pointer; box-shadow:none; white-space:nowrap; overflow:hidden; }
.cmq-tab > .cmq-tabt { overflow:hidden; text-overflow:ellipsis; }
.cmq-tab:hover, [data-theme] .cmq-tab:hover { background:color-mix(in srgb, var(--qc) 28%, transparent); }
.cmq-tab.on, [data-theme] .cmq-tab.on { border-top-color:var(--qc); background:color-mix(in srgb, var(--qc) 30%, transparent); }
.cmq-tabn { display:inline-grid; place-items:center; flex:none; width:20px; height:20px; border-radius:50%; background:var(--qc); color:#fff; font-size:.72rem; font-weight:800; }
[data-theme="tron-legacy"] .cmq-tabn { color:#00121a; }
[data-theme="tron-legacy"] .cmq-tab { color:#e6fbff; }
/* an open section: full width under its quiz, on a tint of its colour, edged on the left in its colour */
.cmq-card > .cmq-open { display:flex; flex-direction:column; gap:0; padding:0; margin:0; border:0; }
.cmq-open > .cmq-pg, .cmq-open > .cmq-det, .cmq-open > .cmq-upload { display:flex; flex-direction:column; gap:10px; max-width:none !important; padding:8px 12px; }
.cmq-open > .cmq-pg:empty { display:none; }
.cmq-tabpanel { border-left:4px solid var(--qc); background:color-mix(in srgb, var(--qc) 12%, transparent); }
.jr-pad-detbody .cmq-tabpanel { margin-top:4px; }
.cmq-tabhead { display:flex; align-items:center; justify-content:flex-end; gap:8px; padding:8px 14px 0; }
.cmq-tabhead > .cmq-tabtitle { font-weight:800; font-size:1.05rem; color:var(--qc); margin-right:auto; }
[data-theme="tron-legacy"] .cmq-tabhead > .cmq-tabtitle { text-shadow:0 0 6px color-mix(in srgb, var(--qc) 50%, transparent); }
.cmq-stylebtn { display:inline-flex; align-items:center; gap:7px; max-width:100%; }
.cmq-report { margin-top:12px; padding-top:10px; border-top:1px solid color-mix(in srgb, var(--qc, #888) 40%, transparent); display:flex; flex-direction:column; gap:6px; }
.cmq-report .cmq-h4 { margin:0; }
.cmq-rep-row { display:grid; grid-template-columns:110px minmax(0, 520px); align-items:center; gap:8px; }
.cmq-rep-row > span { font-weight:600; font-size:.88rem; }
.cmq-rep-row textarea, .cmq-rep-row input[type=text], .cmq-rep-row select { width:100%; box-sizing:border-box; }
.cmq-rep-ticks { display:flex; gap:16px; flex-wrap:wrap; } .cmq-rep-chk { display:inline-flex; align-items:center; gap:6px; } .cmq-rep-chk input { width:auto; appearance:auto; }
/* the quiz's Gateway inside its Bridge section: no box of its own, rows ruled like the other sections' lines */
:is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw, [data-theme] :is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw { border:0; border-radius:0; margin:0; background:transparent; box-shadow:none; }
:is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw-head { background:transparent; border-bottom:0; padding:2px 0 6px; }
:is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw-row, :is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw-outrow { padding:7px 0; background:transparent; border-bottom:0; border-top:1px solid color-mix(in srgb, var(--line) 60%, transparent); }
:is(.cmq-tabpanel, .cmq-pq, .pcp-sec) .ggo-gw-panel { padding:8px 0; border-bottom:0; border-top:1px solid color-mix(in srgb, var(--line) 60%, transparent); }
.cmq-tabpanel > .pg-quadbody { padding:10px 14px 14px; max-height:none; overflow:visible; display:block; }
.cmq-pg > .pg-stats { gap:8px; } .cmq-pg > .pg-stats .pg-stat { padding:4px 12px; min-width:80px; } .cmq-pg > .pg-stats .pg-statv { font-size:1.15rem; }
.cmq-pg .cmq-quads { flex:none; }
.cmq-pg .pg-quadbody .cmq-line { padding:4px 0; }
.cmq-pg .cmq-pq > .pg-quadbody { max-height:none; overflow:visible; } /* one scrollbar (the screen's); an open menu grows its section */
.cmq-pg .pg-quadbody .cmq-line:has(.cmq-mwrap) { align-items:flex-start; }
.cmq-pg .pg-quadbody .cmq-names { max-height:none; overflow:visible; }
.cmq-pg .pg-quadhead .btn { flex:none; }
.cmq-uphead { display:flex; gap:8px; align-items:center; flex-wrap:wrap; } .cmq-upname { flex:1; min-width:12em; font:inherit; font-size:1.05rem; font-weight:700; }
.cmq-upmax { display:inline-flex; align-items:center; gap:8px; margin:0 0 8px; } .cmq-upmax input { width:5em; }
.cmq-uptable .cmq-upmissing td { opacity:.6; }
.cmq-bsum { font-size:.8rem; font-weight:700; text-align:right; } .cmq-bsum.ok { color:#1e9e4a; } .cmq-bsum.over { color:#d3302f; } .cmq-bsum.under { color:#b8860b; }
[data-theme="tron-legacy"] .cmq-bcat { font-family:var(--font-heading); font-size:.58rem; font-weight:400; letter-spacing:.2em; color:#4fe0ff; border-bottom-color:rgba(0,217,255,.3); }
[data-theme="tron-legacy"] .cmq-bsrc { border-left-color:#00d9ff; background:rgba(0,217,255,.05); }
[data-theme="tron-legacy"] .cmq-bsum.ok { color:#3dff8f; } [data-theme="tron-legacy"] .cmq-bsum.over { color:#ff6b6b; } [data-theme="tron-legacy"] .cmq-bsum.under { color:#ffd479; }
.cmq-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; }
.cmq-line { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:5px 0; border-top:1px solid color-mix(in srgb, var(--line) 60%, transparent); font-size:.9rem; }
.cmq-sec-head + .cmq-line { border-top:0; }
.cmq-val { color:var(--ink-soft); text-align:right; }
.cmq-pill { font-size:.78rem; padding:1px 9px; border-radius:10px; }
.cmq-pill.cmq-open { background:color-mix(in srgb, var(--green) 20%, transparent); color:var(--green); font-weight:700; }
.cmq-acts { display:flex; flex-wrap:wrap; gap:6px; margin:2px 0 6px; }
.cmq-acts.cmq-foot { margin:8px 0 0; }
.cmq-listhead { display:flex; align-items:center; gap:6px; }
.cmq-listhead .cmq-lh-btns { margin-left:auto; display:flex; gap:4px; flex:none !important; }
.cmq-lh-btns .btn { padding:2px 7px; font-size:.7rem; letter-spacing:0; text-transform:none; white-space:nowrap; }
.cmq-form-acts { flex-wrap:nowrap; align-items:center; gap:4px; }
.cmq-form-acts .btn { padding:3px 7px; font-size:.74rem; white-space:nowrap; min-width:0; flex:0 1 auto; overflow:hidden; text-overflow:ellipsis; }
.cmq-form-acts > .cmq-pill { margin-left:auto; white-space:nowrap; flex:0 0 auto; font-size:.72rem; }
.cmq-warn { margin:2px 0; color:#b4541a; font-size:.9rem; }
.cmq-notyet { padding-top:6px; border-top:1px solid color-mix(in srgb, var(--line) 60%, transparent); }
.cmq-sub { font-size:.8rem; font-weight:700; color:var(--ink-soft); }
.cmq-names { margin-top:4px; max-height:220px; overflow:auto; }
.cmq-info .cmq-names { max-height:none; overflow:visible; } /* the quadrant itself scrolls: one scrollbar */
table.cmq-notyet-table { border-collapse:collapse; width:100%; font-size:.84rem; }
table.cmq-notyet-table th, table.cmq-notyet-table td { text-align:left; padding:3px 8px 3px 0; border-bottom:1px solid color-mix(in srgb, var(--line) 60%, transparent); }
table.cmq-notyet-table th { font-size:.72rem; color:var(--ink-soft); position:sticky; top:0; background:var(--card); }
table.cmq-notyet-table td.cmq-num { white-space:nowrap; }
.cmq-name { font-size:.8rem; padding:1px 7px; border:1px solid var(--line); border-radius:8px; }
.cmq-manage { justify-content:flex-end; margin-top:14px; padding-top:10px; border-top:1px solid var(--line); }
.cmq-danger { color:#c0392b; }
@media (max-width:1000px) { .cmq-grid { grid-template-columns:1fr; } }
[data-theme="tron-legacy"] .cmq-sec { border-radius:0; border-color:rgba(0,217,255,.28); background:rgba(0,10,14,.55); box-shadow:inset 0 0 18px rgba(0,217,255,.05); position:relative; }
[data-theme="tron-legacy"] .cmq-sec::before { content:""; position:absolute; left:-1px; top:-1px; width:12px; height:12px; border-left:2px solid var(--tron-cyan); border-top:2px solid var(--tron-cyan); }
[data-theme="tron-legacy"] .cmq-sec::after { content:""; position:absolute; right:-1px; bottom:-1px; width:12px; height:12px; border-right:2px solid var(--tron-cyan); border-bottom:2px solid var(--tron-cyan); }
[data-theme="tron-legacy"] .cmq-sec-head { border-bottom-color:rgba(0,217,255,.3); }
[data-theme="tron-legacy"] .cmq-sec-label { font-family:var(--font-heading); font-size:.6rem; font-weight:400; letter-spacing:.22em; color:#4fe0ff; }
[data-theme="tron-legacy"] .cmq-line { border-top-color:rgba(0,217,255,.12); }
[data-theme="tron-legacy"] .cmq-val { font-family:"Share Tech Mono", ui-monospace, monospace; color:#bfe9f2; }
[data-theme="tron-legacy"] .cmq-pill { border-radius:0; font-family:"Share Tech Mono", ui-monospace, monospace; }
[data-theme="tron-legacy"] .cmq-pill.cmq-open { background:rgba(61,255,143,.12); color:#3dff8f; box-shadow:0 0 8px rgba(61,255,143,.3); }
[data-theme="tron-legacy"] .cmq-warn { color:#ff9f1c; }
[data-theme="tron-legacy"] table.cmq-notyet-table th { font-family:var(--font-heading); font-size:.55rem; font-weight:400; letter-spacing:.18em; text-transform:uppercase; color:#7fb0bc; background:#03141a; border-bottom-color:rgba(0,217,255,.3); }
[data-theme="tron-legacy"] table.cmq-notyet-table td { border-bottom-color:rgba(0,217,255,.12); color:#cfeff5; }
[data-theme="tron-legacy"] table.cmq-notyet-table td.cmq-num { font-family:"Share Tech Mono", ui-monospace, monospace; }
[data-theme="tron-legacy"] .cmq-name { border-radius:0; border-color:rgba(0,217,255,.3); font-family:"Share Tech Mono", ui-monospace, monospace; color:#cfeff5; }
[data-theme="tron-legacy"] .cmq-sub { font-family:var(--font-heading); font-size:.58rem; font-weight:400; letter-spacing:.2em; text-transform:uppercase; color:#ffcc33; }
[data-theme="tron-legacy"] .cmq-manage { border-top-color:rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .cmq-danger { color:#ff6b6b; }
.cmq-steps { display:flex; flex-wrap:wrap; gap:8px; margin:6px 0 16px; }
.cmq-step { display:inline-flex; align-items:center; gap:8px; }
.cmq-step-n { display:inline-grid; place-items:center; width:20px; height:20px; border-radius:50%; background:color-mix(in srgb, currentColor 18%, transparent); font-size:.75rem; font-weight:700; }
.cmq-used { margin:0 0 12px; font-size:.88rem; }
.cmq-row { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:4px 0 10px; }
.cmq-scratch { margin:12px 16px 0; padding:10px 14px; border:2px solid #c2571a; border-radius:8px; background:color-mix(in srgb, #c2571a 14%, var(--card)); }
.cmq-scratch p { margin:4px 0 6px; }
[data-theme="tron-legacy"] .cmq-scratch { border-radius:0; border-color:#ff9f1c; background:rgba(255,159,28,.08); box-shadow:0 0 14px rgba(255,159,28,.25); }
.cmq-chip { display:inline-block; font-size:.78rem; padding:1px 8px; margin:2px 4px 2px 0; border:1px solid var(--line); border-radius:10px; white-space:nowrap; }
.cmq-chip.cmq-here { border-color:var(--green); font-weight:700; }
table.cmq-stats { border-collapse:collapse; width:100%; font-size:.88rem; }
table.cmq-stats th, table.cmq-stats td { text-align:left; padding:5px 8px; border-bottom:1px solid var(--line); }
table.cmq-stats td.cmq-link { cursor:pointer; text-decoration:underline; }
[data-theme="tron-legacy"] .cmq-chip { border-radius:0; border-color:rgba(0,217,255,.35); color:#9fd8e3; font-family:"Share Tech Mono", ui-monospace, monospace; }
[data-theme="tron-legacy"] .cmq-chip.cmq-here { border-color:var(--tron-cyan); color:#fff; box-shadow:inset 0 0 8px rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .cmq-det .cmq-title { font-size:1.1rem; letter-spacing:.12em; text-transform:uppercase; color:#e8fdff; }
[data-theme="tron-legacy"] .cmq-step-n { border-radius:0; background:rgba(0,217,255,.25); }
[data-theme="tron-legacy"] table.cmq-stats th { font-family:var(--font-heading); font-size:.6rem; letter-spacing:.18em; text-transform:uppercase; color:#7fb0bc; }
[data-theme="tron-legacy"] table.cmq-stats td { font-family:"Share Tech Mono", ui-monospace, monospace; border-bottom-color:rgba(0,217,255,.18); }
@media (max-width:760px) { .cmq-host .jr-pad-screen { grid-template-columns:1fr; height:auto !important; } .cmq-host .jr-pad-list { max-height:260px; border-right:0; border-bottom:1px solid var(--line); } }
`;
  document.head.appendChild(css);
})();
