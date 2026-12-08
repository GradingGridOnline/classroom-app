// ===== Attendance as a datapad (no index column) =====
// Head: "Attendance" + counts. Command: Save Attendance. One big screen holds the attendance table, the seating grid
// or Attendance Settings; the blue pills at the bottom switch between them. Settings is always open for editing.
// Uses the Quizzes / Presentation Calc pad classes (cmq-host) so their plain styling applies; Tron is mirrored here.
// Load AFTER app.js.
(function () {
  const panel = document.getElementById("attendance-panel");
  if (!panel || typeof setAttendanceView !== "function") return;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const toolbar = panel.querySelector(":scope > .panel-toolbar");
  const seatView = $("attendance-seating-view"), tableWrap = $("attendance-table-wrap"), settings = panel.querySelector(":scope > .attendance-settings");
  if (!toolbar || !tableWrap || !settings) return;

  function mirrorPadCss() {
    if (document.getElementById("at-pad-mirror")) return true;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return false;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, "#attendance-panel .at-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "at-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
    return true;
  }

  // ----- the pad -----
  const host = mk("div", "cmq-host at-host");
  const wrap = mk("div", "jr-bookwrap jr-pad at-pad");
  const head = mk("div", "jr-stage-head");
  const headR = mk("span", "");
  head.append(mk("span", "", "Attendance"), headR);
  const cmd = mk("div", "jr-pad-cmd");
  const ch = mk("div", "jr-pad-cmdhead"); ch.appendChild(mk("span", "", "Command")); cmd.appendChild(ch);
  const readout = mk("div", "pad-readout pad-readout-tron");
  const nClasses = mk("span", "count-badge", "0");
  readout.append(nClasses, mk("span", "pad-readout-label", "Classes"));
  toolbar.prepend(readout);
  cmd.appendChild(toolbar);
  const stack = mk("div", "jr-pad-stack"); stack.appendChild(cmd);
  const screen = mk("div", "jr-pad-screen at-screen");
  const det = mk("div", "jr-pad-detail");
  const dh = mk("div", "jr-pad-dethead"), dlabel = mk("span", "jr-pad-dlabel"), dsub = mk("span", "at-sub");
  dh.append(dlabel, dsub);
  const body = mk("div", "jr-pad-detbody at-body");
  [seatView, tableWrap, settings].forEach((x) => { if (x) body.appendChild(x); });
  det.append(dh, body); screen.appendChild(det); stack.appendChild(screen);
  const foot = mk("div", "jr-stage-foot");
  const bars = mk("span", "jr-sf-bars jr-pad-bars"); bars.setAttribute("role", "tablist");
  const footR = mk("span", "");
  foot.append(mk("span", "", "Link"), bars, footR);
  wrap.append(head, stack, foot); host.appendChild(wrap);
  panel.prepend(host);

  // ----- Seating Grid controls live in Command: Class, Date, Mark all (▾ other codes), Export to LMS -----
  const seatSel = $("att-seating-session"), seatDate = $("att-seating-date"), presentBtn = $("att-seating-present-btn"), exportBtn = $("att-seating-export-btn");
  const seatGroups = [];
  if (seatSel && presentBtn) {
    const grp = (label) => { const g = mk("div", "pad-group at-seatgrp"); g.dataset.label = label; seatGroups.push(g); return g; };
    const gClass = grp("Class");
    const lab = (text, input) => { const l = mk("label", "at-cmdfield"); l.append(mk("span", "", text), input); return l; };
    // big and easy to read: ◂ [Class n — date] ▸  Date [ … ]
    const step = (d) => {
      const opts = [...seatSel.options], k = opts.findIndex((o) => o.value === seatSel.value), j = k + d;
      if (k < 0 || j < 0 || j >= opts.length) return;
      seatSel.value = opts[j].value; seatSel.dispatchEvent(new Event("change"));
    };
    const prev = mk("button", "btn btn-ghost at-step", "◂"); prev.type = "button"; prev.title = "Previous class"; prev.addEventListener("click", () => step(-1));
    const next = mk("button", "btn btn-ghost at-step", "▸"); next.type = "button"; next.title = "Next class"; next.addEventListener("click", () => step(1));
    const pick = mk("span", "at-classpick"); pick.append(prev, seatSel, next);
    gClass.classList.add("at-classgrp");
    gClass.append(pick);
    if (seatDate) gClass.append(lab("Date", seatDate));
    panel.querySelectorAll('label[for="att-seating-session"], label[for="att-seating-date"]').forEach((x) => x.remove());
    const gMark = grp("Mark");
    const split = mk("span", "split-btn");
    const caret = mk("button", "btn btn-ghost split-caret", "▾"); caret.type = "button"; caret.title = "Mark everyone with another code"; caret.setAttribute("aria-haspopup", "true");
    let menu = null;
    const closeMenu = () => { if (menu) { menu.remove(); menu = null; } };
    const markAll = (code) => {
      const sid = typeof attendanceSeatingSessionId !== "undefined" ? attendanceSeatingSessionId : null;
      if (!sid) return;
      if (code === "P") AttendanceModule.markAllPresent(sid, RosterModule.students.map((x) => x.id));
      else RosterModule.students.forEach((x) => AttendanceModule.setRecord(x.id, sid, { code }));
      renderAttendance();
    };
    caret.addEventListener("click", (e) => {
      e.stopPropagation();
      if (menu) { closeMenu(); return; }
      menu = mk("div", "split-menu");
      const codes = (AttendanceModule.settings && AttendanceModule.settings.participationTypes) || ["P", "A"];
      codes.forEach((c) => { const x = mk("button", "btn btn-ghost btn-small", `Mark all ${c}${c === "P" ? " (present)" : c === "A" ? " (absent)" : ""}`); x.type = "button"; x.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenu(); markAll(c); }); menu.appendChild(x); });
      const clr = mk("button", "btn btn-ghost btn-small", "Clear all (not recorded)"); clr.type = "button";
      clr.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenu(); if (confirm("Clear everyone's code for this class? Infractions and memos stay.")) markAll(""); });
      menu.appendChild(clr);
      document.body.appendChild(menu);
      const r = split.getBoundingClientRect();
      menu.style.top = `${r.bottom + 4}px`;
      menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    });
    document.addEventListener("click", (e) => { if (menu && !menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
    window.addEventListener("scroll", closeMenu, true);
    split.append(presentBtn, caret);
    gMark.appendChild(split);
    const recBtn = panel.querySelector(".at-recbtn");
    if (recBtn) grp("Arrangement").appendChild(recBtn);
    if (exportBtn) grp("LMS").appendChild(exportBtn);
    const saveBox = toolbar.querySelector(".pad-save");
    seatGroups.forEach((g) => toolbar.insertBefore(g, saveBox));
  }

  // ----- pills: Table · Seating Grid · Settings -----
  const PAGES = [["table", "Table"], ["seating", "Seating Grid"], ["settings", "Settings"]];
  let page = typeof attendanceView !== "undefined" && attendanceView === "seating" ? "seating" : "table";
  PAGES.forEach(([k, label]) => {
    const x = mk("button", "jr-pad-bar"); x.type = "button"; x.setAttribute("role", "tab"); x.dataset.page = k;
    x.append(mk("i"), mk("span", "", label));
    x.addEventListener("click", () => {
      page = k;
      if (k !== "settings") setAttendanceView(k); else sync();
      if (k === "table") requestAnimationFrame(() => { sizeTail(); scrollToLatest(true); });
      window.scrollTo({ top: Math.min(window.scrollY, host.getBoundingClientRect().top + window.scrollY - 8) });
    });
    bars.appendChild(x);
  });

  // ----- keep it in step -----
  let mirrored = false;
  function sync() {
    if (!mirrored) mirrored = mirrorPadCss();
    if (page !== "settings") page = typeof attendanceView !== "undefined" && attendanceView === "seating" ? "seating" : "table";
    body.classList.toggle("at-page-settings", page === "settings");
    body.classList.toggle("at-page-main", page !== "settings");
    seatGroups.forEach((g) => { g.hidden = page !== "seating"; }); // the Seating Grid's controls show with it
    bars.querySelectorAll(".jr-pad-bar").forEach((x) => { const on = x.dataset.page === page; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); });
    dlabel.textContent = page === "settings" ? "Attendance Settings" : page === "seating" ? "Seating grid" : "Attendance table";
    const A = window.AttendanceModule, n = A && A.sessions ? A.sessions.length : 0, people = ((window.RosterModule && RosterModule.students) || []).length;
    nClasses.textContent = String(n);
    headR.textContent = `${n} class${n === 1 ? "" : "es"} · ${people} student${people === 1 ? "" : "s"}`;
    dsub.textContent = page === "settings" ? "" : page === "seating" ? "· one class at a time, by desk" : "· every class";
    const course = window.CoursesModule && window.RosterModule ? CoursesModule.find(RosterModule.currentCourseId) : null;
    footR.textContent = (course && course.name) || "";
    requestAnimationFrame(() => { sizeTail(); scrollToLatest(false); });
  }
  const origView = window.setAttendanceView;
  window.setAttendanceView = function (v) { const r = origView.apply(this, arguments); page = v === "seating" ? "seating" : "table"; sync(); return r; };
  // Seating Grid: lock it to the screen's width (desks share the width instead of a 170px minimum that scrolls sideways)
  const sgrid = $("attendance-seating-grid");
  const lockGrid = () => { const v = sgrid.style.gridTemplateColumns; if (/minmax\(\s*\d+px/.test(v)) sgrid.style.gridTemplateColumns = v.replace(/minmax\(\s*\d+px\s*,/g, "minmax(0,"); };
  if (sgrid) { new MutationObserver(lockGrid).observe(sgrid, { attributes: true, attributeFilter: ["style"] }); lockGrid(); }
  // The table scrolls far enough for its last class column to sit right next to the frozen student column
  // (a spacer after the table, as wide as the visible area minus those two columns).
  const atTable = $("attendance-table");
  function sizeTail() {
    if (!atTable || tableWrap.hidden || !tableWrap.clientWidth) return;
    const row = atTable.querySelector("thead tr:last-child") || atTable.querySelector("tr");
    const cells = row ? [...row.children] : [];
    if (cells.length < 2) { tableWrap.style.setProperty("--att-tail", "0px"); return; }
    const first = cells[0].getBoundingClientRect().width, last = cells[cells.length - 1].getBoundingClientRect().width;
    const tail = Math.max(0, Math.floor(tableWrap.clientWidth - first - last - 2));
    tableWrap.style.setProperty("--att-tail", `${tail}px`);
  }
  // Opening a course's attendance: scroll so the latest class held (its date is today or earlier) sits next to the student column
  let scrolledFor = null;
  function scrollToLatest(force) {
    const cid = window.RosterModule && RosterModule.currentCourseId;
    if (!atTable || tableWrap.hidden || panel.hidden || !tableWrap.clientWidth || (!force && scrolledFor === cid)) return;
    const row = atTable.querySelector("thead tr:last-child") || atTable.querySelector("tr");
    const cells = row ? [...row.children] : [];
    if (cells.length < 2) return;
    const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let target = null;
    cells.slice(1).forEach((c) => { const inp = c.querySelector('input[type="date"]'); if (inp && inp.value && inp.value <= today) target = c; });
    scrolledFor = cid;
    if (!target) return; // no class held yet: stay at the start
    tableWrap.scrollLeft = Math.max(0, tableWrap.scrollLeft + target.getBoundingClientRect().left - cells[0].getBoundingClientRect().right);
  }
  if (atTable) new MutationObserver(() => requestAnimationFrame(() => { sizeTail(); scrollToLatest(false); })).observe(atTable, { childList: true, subtree: true });
  new MutationObserver(() => { if (panel.hidden) scrolledFor = null; }).observe(panel, { attributes: true, attributeFilter: ["hidden"] }); // each visit to Attendance starts at the latest class
  window.addEventListener("resize", () => requestAnimationFrame(sizeTail));
  let q = false;
  const soon = () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; sync(); }); };
  new MutationObserver(soon).observe(tableWrap, { childList: true, subtree: true });
  new MutationObserver(() => { if (!panel.hidden) soon(); }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  sync();

  const css = mk("style");
  css.textContent = `
#attendance-panel .at-host .jr-pad-screen.at-screen, [data-theme] #attendance-panel .at-host .jr-pad-screen.at-screen { display:block !important; height:auto !important; min-height:260px; overflow:visible !important; grid-template-columns:none !important; }
#attendance-panel .at-host .at-screen > .jr-pad-detail { display:block; height:auto; overflow:visible; }
#attendance-panel .at-host .at-body { padding:14px 16px 18px !important; overflow:visible !important; height:auto !important; }
#attendance-panel .at-host .at-sub { font-size:.75rem; opacity:.7; text-transform:none; letter-spacing:normal; margin-left:6px; flex:none !important; }
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar { margin:0; border:0; background:none; box-shadow:none; }
#attendance-panel .at-host .jr-pad-cmd .pad-group[data-label="View"] { display:none !important; } /* the pills switch the view */
#attendance-panel .at-host .jr-pad-cmd .pad-save { margin-left:auto; }
#attendance-panel .at-host .jr-pad-cmd .at-seatgrp[hidden] { display:none !important; }
#attendance-panel .at-host .jr-pad-cmd .at-seatgrp { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
#attendance-panel .at-host .at-cmdfield { display:inline-flex; align-items:center; gap:8px; font-size:.95rem; font-weight:700; }
#attendance-panel .at-host .at-cmdfield select { min-width:9em; }
/* Class + Date: big and easy to read */
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar { flex-wrap:wrap; row-gap:14px; }
#attendance-panel .at-host .jr-pad-cmd .at-classgrp:not([hidden]) { order:-1; flex:1 1 100%; justify-content:center; margin-top:14px; }
#attendance-panel .at-host .jr-pad-cmd .at-classgrp { gap:14px 28px; padding:10px 18px; border:1px solid var(--line); border-radius:12px; background:rgba(0,0,0,.03); }
#attendance-panel .at-host .at-classpick { display:inline-flex; align-items:center; gap:6px; }
#attendance-panel .at-host .at-classpick select { font-size:1.35rem; font-weight:800; padding:6px 10px; min-width:12em; height:auto; border-radius:8px; }
#attendance-panel .at-host .at-step { font-size:1.2rem; padding:4px 12px; line-height:1.2; }
#attendance-panel .at-host .at-classgrp .at-cmdfield input[type=date] { font-size:1.25rem; font-weight:700; padding:6px 10px; border-radius:8px; height:auto; }
#attendance-panel .at-host .at-classgrp .at-cmdfield > span { font-size:.8rem; letter-spacing:.1em; text-transform:uppercase; opacity:.8; }
#attendance-panel .at-host .at-recbtn { white-space:nowrap; font-weight:700; }
/* the arrangement line above the desks */
#attendance-panel .at-recbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 12px; border:1px solid var(--line); border-left:4px solid #c07a1c; border-radius:10px; margin:0 0 10px; }
#attendance-panel .at-recbar.at-recorded { border-left-color:var(--green); }
#attendance-panel .at-recbar[hidden] { display:none !important; }
#attendance-panel .at-recinfo { flex:1 1 300px; font-size:.95rem; }
#attendance-panel .attendance-seating-toolbar { display:block; }
[data-theme="tron-legacy"] #attendance-panel .at-host .jr-pad-cmd .at-classgrp { border-color:rgba(0,217,255,.45); background:rgba(0,217,255,.06); box-shadow:0 0 10px rgba(0,217,255,.15); }
[data-theme="tron-legacy"] #attendance-panel .at-host .at-classpick select, [data-theme="tron-legacy"] #attendance-panel .at-host .at-classgrp input[type=date] { color:#e8fbff; background:#04141c; border:1px solid #00d9ff; }
[data-theme="tron-legacy"] #attendance-panel .at-recbar { border-color:rgba(0,217,255,.3); border-left-color:#ffb347; }
[data-theme="tron-legacy"] #attendance-panel .at-recbar.at-recorded { border-left-color:#3dffb0; }
#attendance-panel .at-host .jr-pad-cmd .split-btn .btn { white-space:nowrap; }
/* the pages */
#attendance-panel .at-body.at-page-main > .attendance-settings { display:none !important; }
#attendance-panel .at-body.at-page-settings > :not(.attendance-settings) { display:none !important; }
#attendance-panel .at-body > .attendance-settings { margin-top:0 !important; }
#attendance-panel .at-body .attendance-seating-scroll { overflow-x:hidden !important; }
#attendance-panel .at-body .attendance-seating-grid { width:100%; }
#attendance-panel .at-body .att-seat-card { container-type:inline-size; overflow:hidden; }
#attendance-panel .at-body .att-seat-number { font-size:clamp(1rem, 16cqi, 1.9rem); }
#attendance-panel .at-body .att-seat-name { font-size:clamp(.72rem, 8cqi, .92rem); }
#attendance-panel .at-body .att-seat-card select, #attendance-panel .at-body .att-seat-card input[type="text"] { min-width:0 !important; font-size:clamp(.66rem, 7cqi, .8rem); }
#attendance-panel .at-body > #attendance-table-wrap { display:flex; align-items:flex-start; }
#attendance-panel .at-body > #attendance-table-wrap[hidden] { display:none !important; }
#attendance-panel .at-body > #attendance-table-wrap > table { flex:none; }
#attendance-panel .at-body > #attendance-table-wrap::after { content:""; flex:none; width:var(--att-tail, 0px); height:1px; }
#attendance-panel .at-body #toggle-attendance-settings-btn { display:none !important; } /* Settings is its own page: always open */
`;
  document.head.appendChild(css);
})();
