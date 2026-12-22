// ===== Class Material → Today's Lesson: everything prepared for one lesson =====
// Index: the Lesson calendar's lessons (by number and/or date), opening on today's (or the next one). Information: that
// lesson's plan and the material assigned to it — slideshows, worksheets, interactives, quizzes and quiz games — each
// with what you do with it in class (present, print, show the QR code, play). Material is assigned in its own section,
// with the "For lesson" selector (CMX.lessonPicker). Load AFTER the other classmaterial files.
//
// Where it's kept (the course's class material file): on slideshows, worksheets and polls, lessonIds (a slideshow's
// first lesson is lessonId, the one its cover follows when slideshows are linked with the calendar); for quizzes, which
// courses share, CM.lessonQuizzes = { quizId: [lessonId] }.
(function () {
  const CMX = window.ClassMaterial;
  if (!CMX || !CMX.Lessons) return;
  const { mk, btn, G, CM } = CMX, L = CMX.Lessons;
  const TITLE = "Today's Lesson"; // (the selector's label is in classmaterial.js, SECTIONS)
  const DOC_KINDS = ["doc", "sheet"];

  // ---------------------------------------------------------------- which lessons something is for
  const real = (ids) => [...new Set(ids || [])].filter((id) => id && L.byId(id));
  const lessonsOf = (it) => real([it.kind === "slides" ? it.lessonId : null, ...(it.lessonIds || [])]);
  const lessonsOfQuiz = (libId) => real((CM.lessonQuizzes || {})[libId]);
  function setLessons(it, ids) {
    if (it.kind === "slides") { it.lessonId = ids[0] || null; it.lessonIds = ids.slice(1); } else it.lessonIds = ids;
    delete it.lessonN; delete it.lessonNs; // the template's choice is replaced by this one
  }
  function setQuizLessons(libId, ids) {
    if (!CM.lessonQuizzes) CM.lessonQuizzes = {};
    if (ids.length) CM.lessonQuizzes[libId] = ids; else delete CM.lessonQuizzes[libId];
  }
  CMX.lessonsOf = lessonsOf;

  /** The "For lesson" selector. o: { ids: [lessonId], onChange(ids), none: label for no lesson, noun } */
  CMX.lessonPicker = (o) => {
    const box = mk("div", "cmt-pick"); box.appendChild(mk("span", "cmt-pickl", "For lesson"));
    const all = L.all();
    if (!all.length) {
      box.append(mk("span", "hint", "No lessons yet."), btn("Set up the Lesson calendar", "btn btn-ghost btn-small", () => { if (window.showTab && document.getElementById("classmaterial-panel").hidden) window.showTab("classmaterial"); CMX.show("calendar"); }));
      return box;
    }
    let ids = real(o.ids);
    const change = (next) => { ids = real(next); draw(); o.onChange(ids); };
    const holder = mk("span", "cmt-picks"); box.appendChild(holder);
    function select(k) { // k = ids.length: one more lesson
      const s = mk("select"); s.setAttribute("aria-label", k ? `Also for lesson (${k + 1})` : "For lesson");
      const add = (v, t) => { const x = mk("option", "", t); x.value = v; s.appendChild(x); };
      add("", k ? (k < ids.length ? "— Remove —" : "Which lesson?") : o.none || "— None —");
      all.forEach((l) => { if (l.id === ids[k] || !ids.includes(l.id)) add(l.id, `${L.label(l)}${l.title ? ` — ${l.title}` : ""}`); });
      s.value = ids[k] || "";
      s.addEventListener("change", () => { const n = ids.slice(); if (s.value) n[k] = s.value; else n.splice(k, 1); change(n); });
      return s;
    }
    function draw() {
      holder.textContent = "";
      for (let k = 0; k < Math.max(1, ids.length); k++) holder.appendChild(select(k));
      if (ids.length && ids.length < all.length) {
        const more = btn("+ Another lesson", "btn btn-ghost btn-small", () => { const s = select(ids.length); more.replaceWith(s); s.focus(); });
        more.title = "Use it in more than one lesson"; holder.appendChild(more);
      }
    }
    draw();
    return box;
  };
  const save = () => CM.save().catch((e) => CMX.say(e.message));
  /** The selector for a slideshow, worksheet or poll. */
  CMX.itemLessons = (it) => CMX.lessonPicker({
    ids: lessonsOf(it), none: it.kind === "slides" && CMX.calLinks.slidesOn() ? "— None (a unique slideshow) —" : "",
    onChange: (ids) => {
      const was = it.lessonId;
      setLessons(it, ids);
      const follows = it.kind === "slides" && was !== it.lessonId && CMX.calLinks.slidesOn() && it.source && it.source.template === "basic" && !it.shared;
      if (follows && confirm("Rebuild GGO's slides (cover, goals, calendar…) for this lesson now? Your own slides aren't changed.")) CMX.run("Rebuilding slides", () => CMX.buildBasic(it));
      else save().then(() => CMX.render());
    },
  });
  /** The selector for a quiz or quiz game (its lessons in this course). */
  CMX.quizLessons = (libId) => CMX.lessonPicker({ ids: lessonsOfQuiz(libId), onChange: (ids) => { setQuizLessons(libId, ids); save(); } });

  // ---------------------------------------------------------------- the index: which lesson is open
  let sel = null, selFor = null; // lesson id, and the course it's for
  const remember = () => { try { localStorage.setItem(`ggo-lesson-${CM.courseId}`, sel || ""); } catch (e) {} };
  /** Today's lesson; else the next one; else the last. Without dates: the one you looked at last, else the first. */
  function startLesson() {
    const all = L.all(), dated = all.filter((l) => L.date(l)), t = L.today();
    if (dated.length) return (dated.find((l) => L.date(l) === t) || dated.filter((l) => L.date(l) > t).sort((a, b) => L.date(a).localeCompare(L.date(b)))[0] || dated[dated.length - 1]).id;
    let last = null; try { last = localStorage.getItem(`ggo-lesson-${CM.courseId}`); } catch (e) {}
    return L.byId(last) ? last : (all[0] || {}).id || null;
  }

  // ---------------------------------------------------------------- one lesson's material
  let quizzes = null, quizErr = ""; // the Quiz Library's items, once read
  const core = () => window.QTSBank && QTSBank.core;
  const materialOf = (id) => ({
    slides: CM.items.filter((x) => x.kind === "slides" && lessonsOf(x).includes(id)),
    sheets: CM.items.filter((x) => DOC_KINDS.includes(x.kind) && lessonsOf(x).includes(id)),
    polls: (CM.interactives || []).filter((x) => lessonsOf(x).includes(id)),
    quizzes: Object.keys(CM.lessonQuizzes || {}).filter((q) => lessonsOfQuiz(q).includes(id) && (!quizzes || quizzes.has(q))),
  });
  const countOf = (id) => { const m = materialOf(id); return m.slides.length + m.sheets.length + m.polls.length + m.quizzes.length; };

  /** A worksheet as a PDF in its own window, to print. */
  async function printPdf(it) {
    const w = window.open("", "_blank"); // opened inside the click so the browser allows it
    if (!w) { alert("The window was blocked. Allow pop-ups for GradingGrid, then try again."); return; }
    try {
      w.document.title = it.title; w.document.body.textContent = "Getting the worksheet from Google Drive…";
      const res = await G.authed(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(it.fileId)}/export?mimeType=application/pdf`);
      if (!res.ok) throw new Error(res.status === 404 ? "This file isn't in the linked Google Drive any more." : "Google couldn't make a PDF of it. Use Open, then print from Google.");
      const url = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: "application/pdf" }));
      w.location.href = url; setTimeout(() => URL.revokeObjectURL(url), 600000);
    } catch (e) { try { w.document.body.textContent = e.message; } catch (x) {} }
  }

  function row(title, type, warn, buttons) {
    const r = mk("div", "cmt-item"), t = mk("div", "cmt-itemt");
    t.append(mk("b", "", title), mk("span", "cm-meta", type)); if (warn) t.appendChild(mk("span", "cmt-warn", warn));
    const a = mk("div", "cmt-acts"); buttons.filter(Boolean).forEach((x) => a.appendChild(x)); r.append(t, a);
    return r;
  }
  const link = (label, href) => { const a = mk("a", "btn btn-ghost btn-small", label); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; };
  const details = (fn) => { const x = btn("Details", "btn btn-ghost btn-small", fn); x.title = "Go to it in its own section (edit, change its lesson…)"; return x; };
  const fileWarn = (it) => (CMX.isElsewhere(it) ? `in ${it.account}'s Drive` : it.missing ? "missing from Drive" : "");

  function material(db, id) {
    const m = materialOf(id), K = CMX.KINDS;
    const group = (label, rows) => { if (!rows.length) return; const s = mk("section", "cmt-group"); s.appendChild(mk("h4", "", label)); rows.forEach((r) => s.appendChild(r)); db.appendChild(s); };
    group("Slideshows", m.slides.map((it) => row(it.title, "Slideshow", fileWarn(it), [
      it.missing ? null : btn("▶ Present", "btn btn-primary btn-small", () => CMX.present(it)), link("Open", K.slides.url(it.fileId)), details(() => CMX.showItem(it))])));
    group("Worksheets", m.sheets.map((it) => row(it.title, K[it.kind].label, fileWarn(it), [
      it.missing || CMX.isElsewhere(it) ? null : btn("🖨 Print", "btn btn-primary btn-small", () => printPdf(it)), link("Open", K[it.kind].url(it.fileId)), details(() => CMX.showItem(it))])));
    group("Interactives", m.polls.map((p) => row(p.title || p.question || "Class poll", `Class poll${p.token && p.open ? " · ● open" : ""}`, "", [...CMX.pollButtons(p), details(() => CMX.showPoll(p.id))])));
    if (m.quizzes.length) {
      if (!quizzes) group("Quizzes and games", [mk("p", "hint", quizErr || "Loading your quizzes…")]);
      else group("Quizzes and games", m.quizzes.map((q) => { const it = quizzes.get(q); return row(it.name || "(untitled)", CMX.quizKind(it), "", [...CMX.quizButtons(it), details(() => CMX.showQuiz(it))]); }));
    }
    if (!countOf(id)) {
      const e = mk("div", "cmt-none");
      e.appendChild(mk("p", "", "No material for this lesson yet."));
      e.appendChild(mk("p", "hint", "Open a slideshow, worksheet, poll or quiz in its own section and choose this lesson under “For lesson”."));
      db.appendChild(e);
    }
  }
  /** The Quiz Library is read once each time the screen opens (names, and quizzes that were deleted). */
  async function readQuizzes() {
    if (!Object.keys(CM.lessonQuizzes || {}).length) return;
    const c = core(); if (!c) { quizErr = "The quiz engine isn't loaded."; return; }
    const was = quizzes ? [...quizzes.values()].map((x) => `${x.id}${x.name}`).join() : null;
    try {
      await c.libLoad();
      quizzes = new Map(Object.keys(CM.lessonQuizzes).map((q) => [q, c.itemById(q)]).filter(([, x]) => x));
      quizErr = "";
    } catch (e) { quizErr = `Couldn't load your quizzes: ${e.message}`; }
    if (quizErr || [...quizzes.values()].map((x) => `${x.id}${x.name}`).join() !== was) redraw();
  }

  // ---------------------------------------------------------------- the pad
  let host = null, redraw = () => {};
  CMX.todayPad = (body) => {
    if (CMX.mirrorPadCss) CMX.mirrorPadCss();
    if (selFor !== CM.courseId) { sel = null; selFor = CM.courseId; quizzes = null; }
    host = mk("div", "cmq-host cmf-host"); body.appendChild(host);
    const mine = host;
    redraw = () => { if (mine.isConnected) { const d = mine.querySelector(".jr-pad-detbody"), r = mine.querySelector(".jr-pad-rows"), at = [d && d.scrollTop, r && r.scrollTop]; draw(mine); const d2 = mine.querySelector(".jr-pad-detbody"), r2 = mine.querySelector(".jr-pad-rows"); if (d2) d2.scrollTop = at[0] || 0; if (r2) r2.scrollTop = at[1] || 0; } };
    draw(mine);
    requestAnimationFrame(() => requestAnimationFrame(() => { // (after the pad is fitted) the open lesson in view
      const on = mine.querySelector(".jr-pad-row.on"), rows = on && on.parentNode; if (!rows) return;
      rows.scrollTop += on.getBoundingClientRect().top - rows.getBoundingClientRect().top - rows.clientHeight / 3;
    }));
    readQuizzes();
  };
  function draw(h) {
    h.textContent = "";
    const all = L.all(), t = L.today();
    if (!L.byId(sel)) sel = startLesson();
    const cur = L.byId(sel);
    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad cmf-pad");
    const head = mk("div", "jr-stage-head"); head.append(CMX.padSelector(), mk("span", "", `${all.length} lesson${all.length === 1 ? "" : "s"}`));
    const stack = mk("div", "jr-pad-stack"), screen = mk("div", "jr-pad-screen cmf-screen");
    // Index
    const list = mk("div", "jr-pad-list"), lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", "Lesson index"));
    const start = all.length && all.find((l) => L.date(l) === t);
    if (start && start.id !== sel) lh.appendChild(btn("Go to today", "btn btn-ghost btn-small cmt-today", () => { sel = start.id; remember(); redraw(); }));
    const rows = mk("div", "jr-pad-rows"); list.append(lh, rows);
    if (!all.length) rows.appendChild(mk("div", "jr-blank jr-pad-empty", "No lessons yet. Make them in the Lesson calendar."));
    all.forEach((l) => {
      const today = L.date(l) === t, n = countOf(l.id);
      const r = mk("button", `jr-pad-row jr-pad-full${l.id === sel ? " on" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(l.id === sel));
      const tp = mk("span", "jr-pad-rowtop"); tp.appendChild(mk("span", "jr-pad-d", L.label(l)));
      if (today) tp.appendChild(mk("span", "jr-pad-task cmt-tag", "● Today"));
      r.append(tp, mk("span", "jr-pad-t", l.title || "(no title)"), mk("span", "jr-pad-s", n ? `${n} item${n === 1 ? "" : "s"}` : "no material yet"));
      r.addEventListener("click", () => { sel = l.id; remember(); redraw(); const d = h.querySelector(".jr-pad-detbody"); if (d) d.scrollTop = 0; });
      rows.appendChild(r);
    });
    // Information
    const det = mk("div", "jr-pad-detail"), dh = mk("div", "jr-pad-dethead"); dh.appendChild(mk("span", "jr-pad-dlabel", cur && L.date(cur) === t ? TITLE : "Lesson information"));
    const db = mk("div", "jr-pad-detbody cmf-body");
    if (!cur) db.appendChild(btn("Set up the Lesson calendar", "btn btn-primary", () => CMX.show("calendar")));
    else {
      db.appendChild(mk("h3", "cmt-title", `${L.label(cur)}${cur.title ? ` — ${cur.title}` : ""}`));
      const plan = [["Goals", cur.goals], ["Materials", cur.materials], ["Homework", cur.homework]].filter(([, x]) => String(x || "").trim());
      if (plan.length) { const p = mk("dl", "cmt-plan"); plan.forEach(([k, x]) => p.append(mk("dt", "", k), mk("dd", "", String(x).trim()))); db.appendChild(p); }
      const ed = mk("div", "cmt-acts"); ed.appendChild(btn("Edit the lesson plan", "btn btn-ghost btn-small", () => CMX.show("calendar"))); db.appendChild(ed);
      material(db, cur.id);
      db.appendChild(mk("p", "result cm-note", ""));
    }
    det.append(dh, db); screen.append(list, det); stack.appendChild(screen);
    const foot = mk("div", "jr-stage-foot"); foot.append(mk("span", "", TITLE), mk("span", ""), mk("span", "", CMX.courseTitle()));
    wrap.append(head, stack, foot); h.appendChild(wrap);
    CMX.fitSoon();
  }

  const css = mk("style");
  css.textContent = `
.cmt-pick { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; margin:4px 0; } .cmt-pickl { font-weight:700; font-size:.85rem; }
.cmt-picks { display:inline-flex; flex-wrap:wrap; gap:6px; align-items:center; } .cmt-picks select { font:inherit; font-size:.85rem; padding:5px 8px; max-width:min(340px, 100%); width:auto; }
#classmaterial-panel .cmt-title { margin:0; font-size:1.3rem; }
#classmaterial-panel .cmt-plan { display:grid; grid-template-columns:max-content 1fr; gap:6px 16px; margin:4px 0 0; } #classmaterial-panel .cmt-plan dt { font-weight:700; opacity:.75; } #classmaterial-panel .cmt-plan dd { margin:0; white-space:pre-line; }
#classmaterial-panel .cmt-group { margin-top:12px; border-top:1px solid var(--line); padding-top:10px; } #classmaterial-panel .cmt-group h4 { margin:0 0 6px; }
#classmaterial-panel .cmt-item { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 14px; padding:9px 12px; margin:0 0 6px; border:1px solid var(--line); border-radius:8px; }
#classmaterial-panel .cmt-itemt { display:flex; flex-direction:column; gap:2px; min-width:0; } #classmaterial-panel .cmt-warn { color:#c0392b; font-size:.8rem; }
#classmaterial-panel .cmt-acts { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
#classmaterial-panel .cmt-none { margin-top:14px; } #classmaterial-panel .cmt-none p { margin:0 0 4px; }
#classmaterial-panel .cmt-today { margin-left:auto; text-transform:none; letter-spacing:normal; }
#classmaterial-panel .cmt-tag { font-weight:700; }
`;
  document.head.appendChild(css);
})();
