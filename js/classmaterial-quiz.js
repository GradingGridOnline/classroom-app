// ===== Class Material → Quizzes =====
// The one place to make, give and look at quizzes. Laid out like the teaching journal's pad: an index on the left,
// the open quiz on the right, a command strip on top, and Control / Stats / Settings at the bottom. A quiz's own
// page (1 Questions · 2 Give it · 3 Results, from quizbank.js) opens full width inside the pad. Scoring only
// chooses which quizzes count toward which Main Scores items.
// One list. Every quiz exists once (a Library item) and can be used in any number of courses; each course keeps its own
// students' answers, scores and QR codes. Editing a quiz anywhere changes it in every course that uses it, and answers
// already given are re-graded. A variation is a separate quiz: Duplicate. Built on the engine in qtsbank.js (QTSBank.core).
(function () {
  const CMX = window.ClassMaterial; if (!CMX) return;
  const mk = CMX.mk;
  const core = () => window.QTSBank && QTSBank.core;
  const KINDS = [["standard", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"]];
  const F = { q: "", scope: "course", type: "" };
  let busy = false, note = "";
  const live = () => ScoringModule.currentCourseId;
  async function saveNow() { try { if (window.GGOAutosave && GGOAutosave.enabled()) await GGOAutosave.flush(); else await ScoringModule.save(); } catch (e) {} }
  const rebuildTabs = () => { try { if (typeof renderScoringToolTabs === "function") renderScoringToolTabs(); } catch (e) {} };
  // the quiz page open in the pad: { libId, view } (null = the index)
  let page = null, sel = null, padCtl = "filter";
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
    return `“${name.trim()}” made. It's a separate quiz: use “Use in…” to add it to courses.`;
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
  /** Opens a quiz's page (Questions / Give it / Results) in the pad; adds the quiz to this course first when giving it. */
  async function openPage(item, view) {
    let here = hereOf(item.id);
    if (!here && view !== "build") { await useHere(item); model = null; here = hereOf(item.id); }
    if (!here) { // not used in this course: edit a copy with no students, right here
      const sc = await core().scratchOpen(item.id);
      sel = item.id; page = { libId: item.id, view: "build", scratch: sc };
      return null;
    }
    sel = item.id; page = { libId: item.id, view };
    return null;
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
  const say = (t) => { note = t || ""; if (statusEl) statusEl.textContent = note; };
  const act = (host, fn) => async () => { try { const m = await fn(); if (m) note = m; else if (m === "") return; if (m !== null) model = null; await draw(host, m === null); } catch (e) { say(`Couldn't do that: ${e.message}`); } };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(); }); return x; };
  const pct = (x) => (x == null ? "—" : `${Math.round(x)}%`);
  const kindShort = { quiz: "Quiz", answers: "Answers", survey: "Survey", formative: "Formative" };

  /** The journal pad's Tron styling, applied to this pad too (same class names), so the two always match. Only the
   *  Tron: Legacy rules are copied: in other themes the journal is a book, and this pad uses its own plain layout. */
  function mirrorPadCss() {
    if (document.getElementById("cmq-pad-mirror")) return;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, "#classmaterial-panel .cmq-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "cmq-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
  }

  function commandStrip(host, shown) {
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", String(shown)), mk("span", "pad-readout-label", "Quizzes"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const create = mk("div", "pad-group"); create.dataset.label = "Create";
    create.appendChild(core().menuButton("+ New", () => KINDS.map(([k, l]) => ({ label: l, onClick: act(host, () => newQuiz(k, l)) }))));
    if (window.QuizSheet) create.appendChild(b("Upload from sheet", () => uploadQuiz((m) => say(m)), null, "Make a new quiz from a filled-in CSV or Excel sheet."));
    const show = mk("div", "pad-group"); show.dataset.label = "Show";
    [["course", "This course"], ["all", "All quizzes"]].forEach(([k, l]) => {
      const x = b(l, () => { F.scope = k; draw(host, true); }, `btn btn-small ${F.scope === k ? "btn-primary" : "btn-ghost"}`);
      x.setAttribute("aria-pressed", String(F.scope === k)); show.appendChild(x);
    });
    main.append(create, show); bar.append(ro, main); cmd.append(strip, bar);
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
    [["", "All types"], ["quiz", "Quiz"], ["answers", "Answer Collection"], ["survey", "Research Survey"], ["formative", "Formative Survey"]].forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; ts.appendChild(o); });
    ts.value = F.type; ts.addEventListener("change", () => { F.type = ts.value; draw(host, true); });
    lab("Type", ts);
    const si = mk("input"); si.type = "search"; si.placeholder = "quiz name…"; si.value = F.q; si.className = "cmq-search";
    si.addEventListener("input", () => { F.q = si.value; const pos = si.selectionStart; draw(host, true).then(() => { const n = host.querySelector(".cmq-search"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }); });
    lab("Search", si);
    const rf = mk("label", "", "Refresh"); rf.appendChild(b("↻ Reload", () => { model = null; draw(host); }, "btn btn-ghost btn-small", "Read the quiz list again (for changes made on another computer)")); g.appendChild(rf);
    return bar;
  }
  function footBar(host, open, shown) {
    const foot = mk("div", "jr-stage-foot");
    const bars = mk("span", "jr-sf-bars jr-pad-bars"); bars.setAttribute("role", "tablist");
    [["filter", "Control"], ["stats", "Stats"], ["settings", "Settings"]].forEach(([k, label]) => {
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
  function altScreen(host, all) {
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
      body.appendChild(mk("p", "hint", "A quiz's scores reach Main Scores through the Items it counts toward (set on the quiz, or in Scoring → Quizzes & Tests)."));
      body.appendChild(mk("h4", "", "Look of the student QR form"));
      body.appendChild(mk("p", "hint", "Each quiz has its own style: open a quiz and use “Style”."));
    }
    box.appendChild(body);
    return box;
  }
  /** The open quiz, on the right of the index. */
  function detail(host, c, it, uses) {
    const cid = live(), here = hereOf(it.id), isSurvey = it.kind === "survey" || it.kind === "formative";
    const body = mk("div", "cmq-det");
    body.appendChild(mk("h3", "cmq-title", it.name || "(untitled)"));
    body.appendChild(mk("p", "cmq-meta", `${c.KIND_LABEL[c.kindKey(it.kind)]} · ${c.qCount(it)} question${c.qCount(it) === 1 ? "" : "s"}${isSurvey ? "" : ` · ${it.max == null ? "—" : it.max} points`}`));
    const hereRow = uses.find((u) => u.courseId === cid);
    if (hereRow && c.isStale(hereRow.d, it)) body.appendChild(mk("p", "qts-badge qts-stale", hereRow.d.qr ? "Changes waiting: they apply here when this course's QR code closes." : "Updating…"));
    const steps = mk("div", "cmq-steps");
    const step = (n, label, view, primary) => { const x = b("", act(host, () => openPage(it, view)), `btn ${primary ? "btn-primary" : "btn-ghost"} cmq-step`); x.append(mk("span", "cmq-step-n", n), document.createTextNode(label)); return x; };
    if (here) {
      const sm = QuizPage.summary(here.toolId, here.id) || {};
      const st = mk("div", "cmq-status");
      st.append(mk("span", `count-badge${sm.openForms && sm.openForms.length ? " qz-open" : ""}`, sm.openForms && sm.openForms.length ? `QR open: ${sm.openForms.join(", ")}` : "No QR code open"),
        mk("span", "", `${sm.students || 0} student${sm.students === 1 ? "" : "s"} answered`));
      if (!isSurvey && sm.avg != null) st.appendChild(mk("span", "", `average ${pct(sm.avg)}`));
      body.appendChild(st);
      if (!isSurvey) body.appendChild(QuizPage.countsLine(here.toolId, here.id, () => draw(host, true)));
      steps.append(step("1", "Questions", "build"), step("2", sm.openForms && sm.openForms.length ? "Give it · QR open" : "Give it", "give", !!sm.questions), step("3", `Results${sm.students ? ` (${sm.students})` : ""}`, "results"));
    } else {
      body.appendChild(mk("p", "hint", "Not used in this course yet. Giving it here adds it to this course (its questions stay shared with every course that uses it)."));
      steps.append(b("Use in this course", act(host, async () => { await useHere(it); return `“${it.name}” added to this course.`; }), "btn btn-primary"),
        step("1", "Edit questions", "build"), step("2", "Give it", "give"));
    }
    body.appendChild(steps);
    const used = mk("div", "cmq-used"); used.appendChild(mk("strong", "", "Used in: "));
    if (!uses.length) used.appendChild(mk("span", "hint", "no course"));
    [...new Map(uses.map((u) => [u.courseId, u])).values()].sort((a, z) => (a.courseId === cid ? -1 : z.courseId === cid ? 1 : a.courseName.localeCompare(z.courseName))).forEach((u) => {
      const waiting = c.isStale(u.d, it);
      const chip = mk("span", `cmq-chip${u.courseId === cid ? " cmq-here" : ""}${waiting ? " qts-stale" : ""}`, `${u.courseName}${u.d.answers ? ` · ${u.d.answers}` : ""}`);
      chip.title = `${u.d.answers || 0} student(s) answered${u.d.qr ? " · QR open" : ""}${waiting ? " · changes waiting" : ""}`;
      used.appendChild(chip);
    });
    body.appendChild(used);
    const acts = mk("div", "cmq-row");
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
    body.appendChild(acts);
    return body;
  }

  async function draw(host, keepModel) {
    const c = core();
    if (!page && hostEl) { const old = hostEl.querySelector(".cmq-page"); if (old && window.QuizPage) { const t = ScoringModule.tools.find((x) => x.type === "testbank"); QuizPage.unmount(old, t && t.id); } } // left a quiz's page
    if (!c) { host.textContent = "The quiz engine isn't loaded."; return; }
    hostEl = host;
    if (busy) { pendingHost = host; return; } // drawn into the newest host once the current load finishes
    busy = true; pendingHost = null;
    try {
      if (!keepModel || !model) {
        host.textContent = ""; host.appendChild(mk("p", "hint", "Loading your quizzes…"));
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
    if (pendingHost) { host = pendingHost; hostEl = host; pendingHost = null; } // the section was re-rendered while loading
    mirrorPadCss();
    host.textContent = ""; host.classList.add("qts-root", "cmq-host");
    const lib = c.getLib(), cid = live(), q = F.q.trim().toLowerCase();
    const rows = model.rows.filter((r) => r.d.kind !== "test");
    const all = lib.items.map((it) => ({ it, uses: rows.filter((r) => r.d.libId === it.id) }));
    const inHere = (x) => !!hereOf(x.it.id) || x.uses.some((u) => u.courseId === cid);
    const shown = all.filter((x) =>
      (!q || String(x.it.name).toLowerCase().includes(q)) &&
      (!F.type || c.kindKey(x.it.kind) === F.type) &&
      (F.scope !== "course" || inHere(x)))
      .sort((a, z) => String(a.it.name).localeCompare(String(z.it.name)));
    if (page && !all.some((x) => x.it.id === page.libId)) page = null;
    if (!shown.some((x) => x.it.id === sel)) sel = page ? page.libId : shown.length ? shown[0].it.id : null;
    const open = all.find((x) => x.it.id === sel) || null;

    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad");
    const head = mk("div", "jr-stage-head");
    const nOpen = all.filter((x) => { const h = hereOf(x.it.id); const sm = h && QuizPage.summary(h.toolId, h.id); return sm && sm.openForms.length; }).length;
    head.append(mk("span", "", "Quizzes"), mk("span", "", `${all.filter(inHere).length} in this course${nOpen ? ` · ${nOpen} QR open` : ""} · ${all.length} in all`));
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
        ban.appendChild(mk("strong", "", `Editing “${open.it.name}” — not used in this course`));
        ban.appendChild(mk("p", "hint", "No students here. Saving puts your changes in every course that uses this quiz and re-grades the answers already given (a course whose QR code is open gets them when it closes)."));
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
      const list = mk("div", "jr-pad-list");
      const lh = mk("div", "jr-pad-listhead");
      lh.append(mk("span", "", "Index"), c.menuButton("+ New", () => KINDS.map(([k, l]) => ({ label: l, onClick: act(host, () => newQuiz(k, l)) }))));
      lh.lastChild.classList.add("jr-pad-new");
      const rowsEl = mk("div", "jr-pad-rows");
      const row = (x, num) => {
        const { it, uses } = x, h = hereOf(it.id), sm = h ? QuizPage.summary(h.toolId, h.id) : null;
        const r = mk("button", `jr-pad-row jr-pad-full${it.id === sel ? " on" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(it.id === sel));
        const top = mk("span", "jr-pad-rowtop");
        top.append(mk("span", "jr-pad-n", num), mk("span", "jr-pad-d", kindShort[c.kindKey(it.kind)] || "Quiz"));
        if (sm && sm.openForms.length) top.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
        r.append(top, mk("span", "jr-pad-t", it.name || "(untitled)"));
        const isSurvey = it.kind === "survey" || it.kind === "formative";
        const facts = [`${c.qCount(it)} q`, isSurvey ? "" : `${it.max == null ? "—" : it.max} pts`, sm ? `${sm.students} answered` : "", sm && !isSurvey && sm.avg != null ? `avg ${pct(sm.avg)}` : ""].filter(Boolean).join(" · ");
        r.appendChild(mk("span", "jr-pad-s jr-pad-s-partial", facts));
        const courses = [...new Set(uses.map((u) => u.courseName))];
        r.appendChild(mk("span", "jr-pad-who", courses.length ? `Used in: ${courses.join(", ")}` : "Not used in any course"));
        r.addEventListener("click", () => { sel = it.id; draw(host, true); });
        return r;
      };
      const category = (key, label, items, empty) => {
        const isShut = shut.has(key) && !items.some((x) => x.it.id === sel);
        const hd = mk("button", `jr-pad-cat jr-pad-cat-${key}${isShut ? " shut" : ""}`); hd.type = "button";
        hd.append(mk("span", "jr-pad-cat-arrow", isShut ? "▸" : "▾"), mk("span", "jr-pad-cat-name", label), mk("span", "jr-pad-cat-count", String(items.length).padStart(2, "0")));
        hd.addEventListener("click", () => { if (shut.has(key)) shut.delete(key); else shut.add(key); draw(host, true); });
        rowsEl.appendChild(hd);
        if (isShut) return;
        if (!items.length && empty) rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", empty));
        items.forEach((x, i) => rowsEl.appendChild(row(x, String(i + 1).padStart(2, "0"))));
      };
      const mineList = shown.filter(inHere), others = shown.filter((x) => !inHere(x));
      const openList = mineList.filter((x) => { const h = hereOf(x.it.id), sm = h && QuizPage.summary(h.toolId, h.id); return sm && sm.openForms.length; });
      if (openList.length) category("open", "QR open", openList);
      const rest = mineList.filter((x) => !openList.includes(x));
      if (rest.length || !openList.length) category("here", "This course", rest, all.length && !mineList.length ? (F.q || F.type ? "Nothing matches." : "This course doesn't use any quizzes yet. Make one with “+ New”, or show All quizzes.") : !all.length ? "No quizzes yet. Make one with “+ New”." : "");
      if (F.scope === "all") category("other", "Other quizzes", others, others.length ? "" : "");
      list.append(lh, rowsEl);
      const det = mk("div", "jr-pad-detail");
      const dh = mk("div", "jr-pad-dethead");
      dh.appendChild(mk("span", "jr-pad-dlabel", open ? (hereOf(open.it.id) ? "This course" : "Not in this course") : "Quiz"));
      det.appendChild(dh);
      const db = mk("div", "jr-pad-detbody");
      db.appendChild(statusEl);
      if (open) db.appendChild(detail(host, c, open.it, open.uses));
      else db.appendChild(mk("p", "hint", "Pick a quiz in the index, or make one with “+ New”."));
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

  CMX.quizLibrary = (host) => { host.classList.add("qts-root"); model = null; draw(host); };
  /** Opens a quiz in Class Material → Quizzes (view: "build" | "give" | "results", or null for its summary). */
  CMX.openQuiz = (libId, view) => { sel = libId; page = view ? { libId, view } : null; padCtl = "filter"; CMX.show("quiz"); };
  const css = mk("style");
  css.textContent = `
.cmq-note:empty { display:none; }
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
.cmq-host .jr-pad-back, .cmq-host .jr-pad-new { font-size:.75rem; }
.cmq-host .cmq-qr { color:var(--green); font-weight:700; }
.cmq-det .cmq-title { margin:0 0 2px; font-family:var(--font-heading); font-size:1.3rem; }
.cmq-det .cmq-meta { margin:0 0 10px; color:var(--ink-soft); }
.cmq-det .cmq-status { display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; margin:0 0 10px; font-size:.9rem; }
.cmq-det .qz-counts { margin:0 0 14px; }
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
