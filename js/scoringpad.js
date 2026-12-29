// ===== Scoring as one datapad (like Class Material) =====
// The pad's top-left label is the main selector: Main Scores · each scoring tool (by its name). Save Scoring sits at
// the top right. Every Scoring view (the gradebook, trackers, Quiz Bridge…) shows inside the pad's screen; a tool that
// is a datapad of its own (Presentation Calc) shows bare, with the selector and Save moved into its own header.
// Uses the Quizzes / Presentation Calc pad classes (cmq-host, pcp-host) so their plain and Tron styling apply.
// Load AFTER app.js and prescalcpad.js.
(function () {
  const panel = document.getElementById("scoring-panel");
  if (!panel || typeof showScoringMode !== "function") return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const TYPE = { table: "tracker", presentation: "presentation", testbank: "quizzes · uploads", paper: "papers · rubrics" };
  const tabRow = panel.querySelector(".scoring-tab-row");
  const save = panel.querySelector(".scoring-save");

  /** The journal pad's Tron styling, scoped to this pad (as Quizzes and Presentation Calc do). */
  function mirrorPadCss() {
    if (document.getElementById("sg-pad-mirror")) return true;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return false;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, "#scoring-panel .sg-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "sg-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
    return true;
  }

  // ----- the shell -----
  const host = mk("div", "cmq-host pcp-host sg-host");
  const wrap = mk("div", "jr-bookwrap jr-pad sg-pad");
  const head = mk("div", "jr-stage-head sg-head");
  const headR = mk("span", "sg-headr");
  const stack = mk("div", "jr-pad-stack");
  const screen = mk("div", "jr-pad-screen sg-screen");
  const det = mk("div", "jr-pad-detail");
  const dh = mk("div", "jr-pad-dethead"), dlabel = mk("span", "jr-pad-dlabel"), dsub = mk("span", "sg-sub");
  dh.append(dlabel, dsub);
  const body = mk("div", "jr-pad-detbody sg-body");
  det.append(dh, body); screen.appendChild(det); stack.appendChild(screen);
  const foot = mk("div", "jr-stage-foot");
  const footR = mk("span", "");
  // Main Scores: blue pills switch the screen between the gradebook and Scoring Settings
  const footMid = mk("span", "sg-footmid", "Scoring");
  const bars = mk("span", "jr-sf-bars jr-pad-bars sg-bars"); bars.setAttribute("role", "tablist");
  const ENTRY_PAGES = [["scores", "Main Scores"], ["report", "Report Card"], ["settings", "Settings"]];
  // The Report Card (Student Consultation + printing) is a page of Main Scores: its contents move here from its old tab
  // (they keep their ids, so everything that draws them works as before); the old tab is hidden.
  const rcPanel = document.getElementById("reportcard-panel"), rcBtn = document.getElementById("tab-reportcard-btn");
  const rcPage = mk("div", "sg-rc-page");
  if (rcPanel) { while (rcPanel.firstChild) rcPage.appendChild(rcPanel.firstChild); }
  if (rcBtn) rcBtn.hidden = true;
  const entryView0 = document.getElementById("scoring-mode-entry-view");
  if (entryView0) entryView0.appendChild(rcPage);
  let entryPage = "scores";
  ENTRY_PAGES.forEach(([k, label]) => {
    const x = mk("button", "jr-pad-bar"); x.type = "button"; x.setAttribute("role", "tab"); x.dataset.page = k;
    x.append(mk("i"), mk("span", "", label));
    x.addEventListener("click", () => { entryPage = k; sync(); if (k === "report" && typeof renderConsultationStudentOptions === "function") renderConsultationStudentOptions(); /* the roster may have changed */ window.scrollTo({ top: Math.min(window.scrollY, host.getBoundingClientRect().top + window.scrollY - 8) }); });
    bars.appendChild(x);
  });
  foot.append(mk("span", "", "Link"), footMid, bars, footR);
  wrap.append(head, stack, foot); host.appendChild(wrap);
  if (tabRow) tabRow.after(host); else panel.prepend(host);
  if (tabRow) tabRow.hidden = true;

  // ----- the selector: Main Scores · tools -----
  const modes = () => { const ts = (window.ScoringModule && ScoringModule.tools) || []; // the Quiz Bank comes right after Main Scores
    return [{ id: "entry", name: "Main Scores", sub: "gradebook" }].concat([...ts.filter((t) => t.type === "testbank" && t.shown), ...ts.filter((t) => t.type !== "testbank")].map((t) => ({ id: t.id, name: t.name, sub: TYPE[t.type] || "" }))); };
  const sel = mk("span", "sg-selector");
  let sig = "";
  function drawSel() {
    const M = modes(), s = JSON.stringify([scoringMode, M.map((m) => [m.id, m.name])]);
    if (s === sig) return; sig = s;
    sel.textContent = "";
    M.forEach((m) => {
      const x = mk("button", `sg-sel${scoringMode === m.id ? " on" : ""}`, m.name); x.type = "button"; x.title = m.sub ? `${m.name} (${m.sub})` : m.name;
      x.setAttribute("aria-pressed", String(scoringMode === m.id));
      x.addEventListener("click", () => { if (scoringMode !== m.id) showScoringMode(m.id); });
      sel.appendChild(x);
    });
  }

  // ----- keep everything in place -----
  let busy = false, q = false;
  let mirrored = false;
  function sync() {
    if (busy) return; busy = true;
    try {
      if (!mirrored) mirrored = mirrorPadCss();
      panel.querySelectorAll(":scope > .scoring-mode-view").forEach((v) => body.appendChild(v)); // new tool views land in the pad
      drawSel();
      const view = [...body.querySelectorAll(":scope > .scoring-mode-view")].find((v) => !v.hidden);
      const inner = view && view.querySelector(".jr-pad > .jr-stage-head");
      host.classList.toggle("sg-bare", !!inner);
      // quizzes & uploads have no tab here any more (Scoring → Quiz Bank): fall back to Main Scores
      if (scoringMode !== "entry" && !modes().some((x) => x.id === scoringMode) && typeof showScoringMode === "function") { busy = false; showScoringMode("entry"); return; }
      const m = modes().find((x) => x.id === scoringMode) || modes()[0];
      const entry = scoringMode === "entry", ev = document.getElementById("scoring-mode-entry-view");
      // only when it changes: setting "hidden" again (even to the same value) wakes the observer below, which would
      // run this again on the next frame, for ever, making parts of the page flicker
      if (footMid.hidden !== entry) footMid.hidden = entry;
      if (bars.hidden !== !entry) bars.hidden = !entry;
      bars.querySelectorAll(".jr-pad-bar").forEach((x) => { const on = x.dataset.page === entryPage; x.classList.toggle("on", on); if (x.getAttribute("aria-selected") !== String(on)) x.setAttribute("aria-selected", String(on)); });
      if (ev) { ev.classList.toggle("sg-page-settings", entryPage === "settings"); ev.classList.toggle("sg-page-report", entryPage === "report"); ev.classList.toggle("sg-page-scores", entryPage === "scores"); }
      // text is only written when it changes: writing it again counts as a change to the page, which would wake the
      // observer below and run this again on the next frame (for ever: parts of the page flicker)
      setText(dlabel, entry && entryPage === "settings" ? "Scoring Settings" : entry && entryPage === "report" ? "Report Card" : m.name);
      setText(dsub, entry && entryPage !== "scores" ? "" : m.sub ? `· ${m.sub}` : "");
      fitScores();
      const course = window.CoursesModule && window.RosterModule ? CoursesModule.find(RosterModule.currentCourseId) : null;
      setText(footR, (course && course.name) || "");
      if (inner) { // a datapad tool: the selector replaces its title; Save goes on its right
        const first = inner.querySelector(":scope > span:not(.sg-selector):not(.sg-headr)");
        if (first && !first.classList.contains("sg-orig")) first.classList.add("sg-orig");
        if (sel.parentNode !== inner) inner.prepend(sel);
        if (save && save.parentNode !== inner) inner.appendChild(save);
      } else {
        if (sel.parentNode !== head) head.prepend(sel);
        if (headR.parentNode !== head) head.appendChild(headR);
        if (save && save.parentNode !== headR) headR.appendChild(save);
      }
    } finally { busy = false; }
  }
  function setText(n, t) { if (n.textContent !== t) n.textContent = t; }
  /** Main Scores and the trackers reach the bottom of the window too (a tool with its own pad sizes itself). */
  function fitScores() { if (host.classList.contains("sg-bare")) { if (screen.style.minHeight) screen.style.minHeight = ""; wrap.classList.remove("pad-grow"); } else if (!panel.hidden && window.PadGrow) PadGrow.fit(wrap); }
  window.addEventListener("resize", () => requestAnimationFrame(fitScores));
  function soon() { if (q) return; q = true; requestAnimationFrame(() => { q = false; sync(); }); }
  new MutationObserver(soon).observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  const orig = window.showScoringMode;
  if (typeof orig === "function") window.showScoringMode = function () { const r = orig.apply(this, arguments); sync(); return r; };
  sync();

  const css = mk("style");
  css.textContent = `
#scoring-panel .sg-host .jr-pad-screen.sg-screen, [data-theme] #scoring-panel .sg-host .jr-pad-screen.sg-screen { display:block !important; height:auto !important; min-height:260px; overflow:visible !important; grid-template-columns:none !important; }
#scoring-panel .sg-host .sg-screen > .jr-pad-detail { display:block; height:auto; overflow:visible; }
#scoring-panel .sg-host .sg-body { padding:14px 16px 18px !important; overflow:visible !important; height:auto !important; }
#scoring-panel .sg-host .sg-body > .scoring-mode-view { margin:0; }
#scoring-panel .sg-host .sg-sub { font-size:.75rem; opacity:.7; text-transform:none; letter-spacing:normal; margin-left:6px; flex:none !important; }
/* a tool that is a datapad of its own shows bare: no second frame around it */
#scoring-panel .sg-host.sg-bare > .sg-pad { border:0 !important; background:none !important; box-shadow:none !important; padding:0 !important; margin:0 !important; }
#scoring-panel .sg-host.sg-bare > .sg-pad::before, #scoring-panel .sg-host.sg-bare > .sg-pad::after { display:none !important; }
#scoring-panel .sg-host.sg-bare > .sg-pad > .sg-head, #scoring-panel .sg-host.sg-bare > .sg-pad > .jr-stage-foot, #scoring-panel .sg-host.sg-bare .sg-screen > .jr-pad-detail > .jr-pad-dethead { display:none !important; }
#scoring-panel .sg-host.sg-bare .jr-pad-stack, #scoring-panel .sg-host.sg-bare .sg-screen, #scoring-panel .sg-host.sg-bare .sg-screen > .jr-pad-detail { border:0 !important; background:none !important; box-shadow:none !important; padding:0 !important; margin:0 !important; min-height:0; }
#scoring-panel .sg-host.sg-bare .sg-screen::before, #scoring-panel .sg-host.sg-bare .sg-screen::after, #scoring-panel .sg-host.sg-bare .jr-pad-stack::before, #scoring-panel .sg-host.sg-bare .jr-pad-stack::after { display:none !important; }
#scoring-panel .sg-host.sg-bare .sg-body { padding:0 !important; }
#scoring-panel .sg-orig { display:none !important; }
#scoring-panel > .scoring-tab-row[hidden] { display:none !important; }
#scoring-panel .sg-footmid[hidden], #scoring-panel .sg-bars[hidden] { display:none !important; }
/* Main Scores' two pages */
#scoring-mode-entry-view.sg-page-scores > .attendance-settings, #scoring-mode-entry-view.sg-page-scores > .sg-rc-page { display:none !important; }
#scoring-mode-entry-view.sg-page-settings > :not(.attendance-settings) { display:none !important; }
#scoring-mode-entry-view.sg-page-report > :not(.sg-rc-page) { display:none !important; }
#scoring-mode-entry-view.sg-page-settings > .attendance-settings { margin-top:0 !important; }
#scoring-mode-entry-view #toggle-scoring-settings-btn { display:none !important; } /* Settings is its own page: always open */
/* the selector: Main Scores · tools */
#scoring-panel .sg-selector { display:inline-flex; align-items:center; gap:2px; flex-wrap:wrap; flex:0 1 auto !important; }
#scoring-panel .sg-sel { font:inherit; font-size:inherit; letter-spacing:inherit; text-transform:inherit; background:none; border:0; border-radius:4px; color:inherit; opacity:.55; cursor:pointer; padding:2px 8px; }
#scoring-panel .sg-sel:hover { opacity:.85; } #scoring-panel .sg-sel.on { opacity:1; font-weight:700; color:var(--green); }
#scoring-panel .sg-sel + .sg-sel { border-left:1px solid var(--line); border-radius:0; }
[data-theme="tron-legacy"] #scoring-panel .sg-sel.on { color:#fff; text-shadow:0 0 8px rgba(0,217,255,.8); }
[data-theme="tron-legacy"] #scoring-panel .sg-sel + .sg-sel { border-left-color:rgba(0,217,255,.3); }
/* Save Scoring, top right */
#scoring-panel .sg-headr { margin-left:auto; display:inline-flex; align-items:center; flex:none !important; }
#scoring-panel .jr-stage-head > .scoring-save { margin:0 0 0 auto !important; padding:0 !important; border:0 !important; background:none !important; display:inline-flex; align-items:center; gap:8px; flex:none !important; text-transform:none; letter-spacing:normal; }
#scoring-panel .jr-stage-head .scoring-save .btn, #scoring-panel .sg-headr .scoring-save .btn { padding:4px 12px; font-size:.75rem; }
#scoring-panel .sg-headr .scoring-save { margin:0 !important; padding:0 !important; border:0 !important; background:none !important; display:inline-flex; align-items:center; gap:8px; text-transform:none; letter-spacing:normal; }
#scoring-panel .jr-stage-head { flex-wrap:wrap; gap:6px 12px; }
`;
  document.head.appendChild(css);
})();
