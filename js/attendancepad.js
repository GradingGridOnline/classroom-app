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
  /**
   * Keeps the screen still while the attendance view is redrawn: the anchor (a control near what was clicked) stays
   * at the same height on the screen. Whichever box scrolls the page (the window, or <body> in Safari) is moved back
   * if the redraw shifted it, and held for a moment, since Safari can move it again a little later.
   */
  function holdPlace(anchor) {
    const pageScroller = () => (document.body.scrollHeight > document.body.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(document.body).overflowY) ? document.body : null);
    const top0 = anchor.getBoundingClientRect().top;
    const until = performance.now() + 700;
    let stop = false;
    const off = () => { stop = true; };
    ["wheel", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, off, { once: true, passive: true, capture: true }));
    const fix = () => {
      if (stop || !anchor.isConnected) return;
      const d = anchor.getBoundingClientRect().top - top0;
      if (Math.abs(d) >= 1) { const b = pageScroller(); if (b) b.scrollTop += d; else window.scrollBy(0, d); }
      if (performance.now() < until) requestAnimationFrame(fix);
    };
    setTimeout(fix, 0);
    requestAnimationFrame(fix);
  }

  const seatGroups = [];
  if (seatSel && presentBtn) {
    const grp = (label) => { const g = mk("div", "pad-group at-seatgrp"); g.dataset.label = label; seatGroups.push(g); return g; };
    const gClass = grp("Class");
    const lab = (text, input) => { const l = mk("label", "at-cmdfield"); l.append(mk("span", "", text), input); return l; };
    gClass.append(seatSel); // the group's label already says "Class"
    if (seatDate) gClass.append(lab("Date", seatDate));
    panel.querySelectorAll('label[for="att-seating-session"], label[for="att-seating-date"]').forEach((x) => x.remove());
    const gMark = grp("Mark");
    const typeName = (c) => { const l = AttendanceModule.typeLabel ? AttendanceModule.typeLabel(c) : ""; return l ? ` (${l.toLowerCase()})` : ""; };
    let menu = null, menuOf = null;
    const closeMenu = () => { if (menu) { menu.remove(); menu = menuOf = null; } };
    /** A Mark button for code P with a ▾ for the other codes. onlyBlank: marks just the students without a code. */
    const splitBtn = (main, onlyBlank) => {
      const split = mk("span", "split-btn");
      const caret = mk("button", "btn btn-ghost split-caret", "▾"); caret.type = "button"; caret.setAttribute("aria-haspopup", "true");
      caret.title = onlyBlank ? "Mark everyone without a code with another code" : "Mark everyone with another code"; caret.setAttribute("aria-label", caret.title);
      const mark = (code) => {
        const sid = typeof attendanceSeatingSessionId !== "undefined" ? attendanceSeatingSessionId : null;
        if (!sid) return;
        const ids = RosterModule.students.map((x) => x.id);
        holdPlace(split);
        if (onlyBlank) AttendanceModule.markAllBlank(sid, ids, code);
        else if (code === "P") AttendanceModule.markAllPresent(sid, ids);
        else ids.forEach((id) => AttendanceModule.setRecord(id, sid, { code }));
        renderAttendance();
      };
      // redraws every desk card: keep the page where it was (Safari otherwise jumps)
      if (onlyBlank) main.addEventListener("click", () => mark("P")); else main.addEventListener("click", () => holdPlace(split), true);
      caret.addEventListener("click", (e) => {
        e.stopPropagation();
        const again = menuOf === split; closeMenu(); if (again) return;
        menu = mk("div", "split-menu"); menuOf = split;
        const item = (text, act) => { const x = mk("button", "btn btn-ghost btn-small", text); x.type = "button"; x.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenu(); act(); }); menu.appendChild(x); };
        ((AttendanceModule.settings && AttendanceModule.settings.participationTypes) || ["P", "A"]).forEach((c) => item(`Mark all${onlyBlank ? " blank" : ""} ${c}${typeName(c)}`, () => mark(c)));
        if (!onlyBlank) item("Clear all (not recorded)", () => { if (confirm("Clear everyone's code for this class? Infractions and memos stay.")) mark(""); });
        document.body.appendChild(menu);
        const r = split.getBoundingClientRect();
        menu.style.top = `${Math.max(8, Math.min(r.bottom + 4, window.innerHeight - menu.offsetHeight - 8))}px`;
        menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
      });
      split.append(main, caret);
      return split;
    };
    document.addEventListener("click", (e) => { if (menu && !menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
    window.addEventListener("scroll", closeMenu, true);
    const marks = mk("div", "at-marks"); marks.append(splitBtn(presentBtn, false));
    const blankBtn = $("att-seating-blank-btn"); if (blankBtn) marks.append(splitBtn(blankBtn, true));
    gMark.appendChild(marks);
    const recBtn = panel.querySelector(".at-recbtn");
    if (recBtn) grp("Arrangement").appendChild(recBtn);
    if (exportBtn) grp("LMS").appendChild(exportBtn);
    const saveBox = toolbar.querySelector(".pad-save");
    seatGroups.forEach((g) => toolbar.insertBefore(g, saveBox));
  }

  // ----- pills: Table · Seating Grid · Settings -----
  const PAGES = [["table", "Table"], ["seating", "Seating Grid"], ["settings", "Settings"]];
  // the last page used (Table / Seating Grid / Settings) is remembered on this computer
  const remember = (k) => { try { localStorage.setItem("ggo-att-view", k); } catch (e) {} };
  let saved = null; try { saved = localStorage.getItem("ggo-att-view"); } catch (e) {}
  let page = PAGES.some((x) => x[0] === saved) ? saved : typeof attendanceView !== "undefined" && attendanceView === "seating" ? "seating" : "table";
  PAGES.forEach(([k, label]) => {
    const x = mk("button", "jr-pad-bar"); x.type = "button"; x.setAttribute("role", "tab"); x.dataset.page = k;
    x.append(mk("i"), mk("span", "", label));
    x.addEventListener("click", () => {
      page = k; remember(k);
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
    // tablet mode: the Seating Grid's heading has the switch between the cards and the whole room (attendanceseating.js)
    const pick = page === "seating" && window.AttendanceWhole ? AttendanceWhole.switcher() : null;
    if (pick) { if (dsub.firstChild !== pick) dsub.replaceChildren(pick); }
    else dsub.textContent = page === "settings" ? "" : page === "seating" ? "· one class at a time, by desk" : "· every class";
    dsub.classList.toggle("at-pick", !!pick);
    const course = window.CoursesModule && window.RosterModule ? CoursesModule.find(RosterModule.currentCourseId) : null;
    footR.textContent = (course && course.name) || "";
    requestAnimationFrame(() => { sizeTail(); scrollToLatest(false); });
  }
  const origView = window.setAttendanceView;
  window.setAttendanceView = function (v) { const r = origView.apply(this, arguments); page = v === "seating" ? "seating" : "table"; remember(page); sync(); return r; };
  // open on the remembered page (the Seating Grid needs its view switched on; Settings sits over the table)
  if (page === "seating") { try { origView("seating"); } catch (e) {} }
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
  // The whole table is on the page (no scroll box), so the class header row is kept at the top of the screen as
  // the page scrolls down (moved with a transform: the table's box only scrolls sideways, so "sticky" can't do it).
  let headRaf = 0;
  function pinHead() {
    headRaf = 0;
    if (!atTable || tableWrap.hidden || panel.hidden) return;
    const thead = atTable.tHead;
    if (!thead) return;
    const r = atTable.getBoundingClientRect(), h = thead.getBoundingClientRect().height;
    const shift = Math.max(0, Math.min(-r.top, r.height - h - 40));
    const v = shift > 0 ? `translateY(${Math.max(0, Math.floor(shift) - 1)}px)` : "";
    thead.querySelectorAll("th").forEach((th) => { if (th.style.transform !== v) th.style.transform = v; });
    thead.classList.toggle("at-head-pinned", shift > 0);
  }
  // Light snapping: when sideways scrolling stops with a column's edge near the student column, the column slides
  // right up to it. Stopped nearer to the middle of a column, the table stays where it was put. (The browser's own
  // "scroll-snap: proximity" pulls from much farther away, so a half-shown column wouldn't be possible.)
  const SNAP = 0.3; // how near, as a part of the column's width
  let snapT = 0, snapX = tableWrap.scrollLeft, snapHeld = false;
  function snapColumn() {
    if (snapHeld || !atTable || tableWrap.hidden) return;
    const row = atTable.querySelector("thead tr:last-child"), cells = row ? [...row.children] : [];
    if (cells.length < 2 || tableWrap.scrollLeft < 1) return;
    const edge = cells[0].getBoundingClientRect().right;
    let best = null;
    cells.slice(1).forEach((c) => { const r = c.getBoundingClientRect(), d = r.left - edge; if (Math.abs(d) <= r.width * SNAP && (best === null || Math.abs(d) < Math.abs(best))) best = d; });
    if (best === null || Math.abs(best) < 1) return;
    tableWrap.scrollTo({ left: tableWrap.scrollLeft + best, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  const snapSoon = () => { clearTimeout(snapT); snapT = setTimeout(snapColumn, 170); };
  tableWrap.addEventListener("scroll", () => { if (Math.abs(tableWrap.scrollLeft - snapX) < 0.5) return; snapX = tableWrap.scrollLeft; snapSoon(); }, { passive: true });
  tableWrap.addEventListener("touchstart", () => { snapHeld = true; clearTimeout(snapT); }, { passive: true });
  ["touchend", "touchcancel"].forEach((ev) => tableWrap.addEventListener(ev, (e) => { if (e.touches.length) return; snapHeld = false; snapSoon(); }, { passive: true }));
  const pinSoon = () => { if (!headRaf) headRaf = requestAnimationFrame(pinHead); };
  document.addEventListener("scroll", pinSoon, { capture: true, passive: true });
  window.addEventListener("resize", pinSoon);
  // Every redraw of the attendance view (a mark, Mark all present, a date…): the table and the desk grid keep their
  // height while they're rebuilt, the page and the classes' sideways scroll stay where they were, and the class
  // header row is pinned again at once (Safari otherwise slides the page to a new place).
  // (also the desk grid's own redraws: As recorded / Current, Record arrangement, the Class list)
  ["renderAttendance", "renderAttendanceSeatingView"].forEach((fnName) => {
    const orig = window[fnName];
    if (typeof orig === "function" && !orig._atKeep) {
      const sgridEl = $("attendance-seating-grid");
      const wrapped = function () {
        const pageEl = document.body.scrollHeight > document.body.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(document.body).overflowY) ? document.body : null;
        const y = pageEl ? pageEl.scrollTop : window.scrollY, x = tableWrap.scrollLeft;
        const keep = [[tableWrap, tableWrap.offsetHeight], [sgridEl, sgridEl ? sgridEl.offsetHeight : 0]].filter(([n, h]) => n && h > 0);
        keep.forEach(([n, h]) => { n.style.minHeight = `${h}px`; });
        try { return orig.apply(this, arguments); } finally {
          if (Math.abs(tableWrap.scrollLeft - x) > 1) tableWrap.scrollLeft = x;
          const put = () => { if (pageEl) { if (Math.abs(pageEl.scrollTop - y) > 1) pageEl.scrollTop = y; } else if (Math.abs(window.scrollY - y) > 1) window.scrollTo(window.scrollX, y); };
          put();
          pinHead();
          requestAnimationFrame(() => { keep.forEach(([n]) => { n.style.minHeight = ""; }); put(); pinHead(); });
        }
      };
      wrapped._atKeep = true;
      window[fnName] = wrapped;
    }
  });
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
  window.addEventListener("resize", () => { if (!panel.hidden) soon(); }); // (tablet mode switched on or off)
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
/* narrow windows: the Command items move to another line instead of spilling out of the box */
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar { flex-wrap:wrap !important; row-gap:12px; min-width:0; max-width:100%; }
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar > * { min-width:0; max-width:100%; }
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar > .pad-group { padding-left:12px !important; padding-right:12px !important; }
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar > .pad-readout { margin-right:12px !important; padding-right:12px !important; }
#attendance-panel .at-host .jr-pad-cmd > .panel-toolbar > .pad-save { padding-left:12px !important; }
#attendance-panel .at-host .jr-pad-cmd .split-btn { display:inline-flex; max-width:100%; }
@media (max-width: 560px) { #attendance-panel .at-host .jr-pad-cmd .split-btn .btn:first-child { white-space:normal !important; } #attendance-panel .at-host .jr-pad-cmd .pad-save { margin-left:0; } }
#attendance-panel .at-host .jr-pad-cmd .at-seatgrp[hidden] { display:none !important; }
#attendance-panel .at-host .jr-pad-cmd .at-seatgrp { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
#attendance-panel .at-host .at-cmdfield { display:inline-flex; align-items:center; gap:6px; font-size:.8rem; }
#attendance-panel .at-host .at-cmdfield select { min-width:9em; }
#attendance-panel .at-host .at-recbtn { white-space:nowrap; }

#attendance-panel .at-host .jr-pad-cmd .split-btn .btn { white-space:nowrap; }
#attendance-panel .at-host .at-marks { display:flex; flex-direction:column; gap:5px; align-items:stretch; }
#attendance-panel .at-host .at-marks .split-btn > .btn:first-child { flex:1; }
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
#attendance-table thead.at-head-pinned th { z-index:7; box-shadow:0 3px 6px rgba(0,0,0,.45); }
#attendance-table thead.at-head-pinned th:first-child { z-index:8; }
`;
  document.head.appendChild(css);
})();
