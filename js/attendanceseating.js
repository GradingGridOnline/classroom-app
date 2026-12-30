// ===== Attendance: remember the desk arrangement used for each class =====
// Load AFTER app.js. "Record arrangement" saves the desk arrangement in the Seating Chart tab with the chosen class
// (only when pressed: taking attendance doesn't save it). A toggle shows the class with the arrangement
// recorded for it ("As recorded") or the arrangement in the Seating Chart tab right now ("Current").

(function () {
  const mode = new Map(); // sessionId -> "recorded" | "current" (this visit only)

  const clone = (o) => JSON.parse(JSON.stringify(o || {}));
  function snapshotNow() {
    return {
      rows: SeatingModule.rows,
      cols: SeatingModule.cols,
      active: clone(SeatingModule.active),
      seats: clone(SeatingModule.seats),
      labels: clone(SeatingModule.labels),
      savedAt: new Date().toISOString(),
    };
  }
  const sessionById = (id) => AttendanceModule.sessions.find((s) => s.id === id);
  const modeOf = (session) => mode.get(session.id) || (session.seating ? "recorded" : "current");

  // ----- toolbar: toggle + save button + info line -----
  const toolbar = document.querySelector(".attendance-seating-toolbar");
  const wrap = document.createElement("span");
  wrap.className = "at-recbar"; wrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;";
  const lbl = document.createElement("span");
  lbl.textContent = "Seating shown:";
  const btnRec = document.createElement("button");
  btnRec.type = "button"; btnRec.className = "btn btn-small btn-ghost";
  btnRec.textContent = "As recorded";
  btnRec.title = "The desk arrangement that was in use when this class's attendance was taken";
  const btnCur = document.createElement("button");
  btnCur.type = "button"; btnCur.className = "btn btn-small btn-primary";
  btnCur.textContent = "Current";
  btnCur.title = "The arrangement in the Seating Chart tab right now";
  const btnSave = document.createElement("button");
  btnSave.type = "button";
  btnSave.className = "btn btn-small btn-primary at-recbtn";
  btnSave.textContent = "Record arrangement";
  btnSave.title = "Save the desk arrangement in the Seating Chart tab with this class (taking attendance doesn't save it)";
  const info = document.createElement("span");
  info.className = "hint at-recinfo";
  info.style.margin = "0";
  wrap.append(lbl, btnRec, btnCur, btnSave, info);
  toolbar.appendChild(wrap);

  btnRec.addEventListener("click", () => { const s = sessionById(attendanceSeatingSessionId); if (s && s.seating) { mode.set(s.id, "recorded"); renderAttendanceSeatingView(); } });
  btnCur.addEventListener("click", () => { const s = sessionById(attendanceSeatingSessionId); if (s) { mode.set(s.id, "current"); renderAttendanceSeatingView(); } });
  btnSave.addEventListener("click", () => {
    const s = sessionById(attendanceSeatingSessionId);
    if (!s) return;
    if (s.seating && !confirm(`Class ${s.number} already has an arrangement recorded. Replace it with the current Seating Chart?`)) return;
    s.seating = snapshotNow();
    mode.set(s.id, "recorded");
    renderAttendanceSeatingView();
    try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {}
  });

  function updateInfo() {
    const s = sessionById(attendanceSeatingSessionId);
    wrap.hidden = !s; btnSave.disabled = !s;
    if (!s) { info.textContent = ""; btnSave.textContent = "Record arrangement"; return; }
    const m = modeOf(s);
    [[btnRec, "recorded"], [btnCur, "current"]].forEach(([b, v]) => {
      b.className = "btn btn-small " + (m === v ? "btn-primary" : "btn-ghost"); b.setAttribute("aria-pressed", String(m === v));
    });
    btnRec.disabled = !s.seating;
    btnSave.textContent = s.seating ? "Re-record arrangement" : "Record arrangement";
    btnSave.classList.toggle("btn-primary", !s.seating); btnSave.classList.toggle("btn-ghost", !!s.seating);
    wrap.classList.toggle("at-recorded", !!s.seating);
    if (!s.seating) info.textContent = `Class ${s.number}: no arrangement recorded — showing the current Seating Chart. Press “Record arrangement” to keep it with this class.`;
    else {
      const d = s.seating.savedAt ? new Date(s.seating.savedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
      info.textContent = `Class ${s.number}: arrangement recorded${d ? ` ${d}` : ""} · ` + (m === "recorded" ? "showing it" : "showing the current Seating Chart instead");
    }
  }

  // ----- the grid itself -----
  window.renderAttendanceSeatingView = function () {
    const grid = document.getElementById("attendance-seating-grid");
    const unseatedBox = document.getElementById("attendance-seating-unseated");
    const sessionSelect = document.getElementById("att-seating-session");
    if (!grid || attendanceView !== "seating") return;

    const sessions = AttendanceModule.sessions;
    if (!sessions.some((x) => x.id === attendanceSeatingSessionId)) {
      attendanceSeatingSessionId = defaultAttendanceSeatingSession();
    }
    sessionSelect.innerHTML = "";
    sessions.forEach((sess) => {
      const opt = document.createElement("option");
      opt.value = sess.id;
      opt.textContent = `Class ${sess.number}${sess.date ? " — " + sess.date : ""}${sess.seating ? "  ▦" : ""}`;
      if (sess.id === attendanceSeatingSessionId) opt.selected = true;
      sessionSelect.appendChild(opt);
    });
    grid.innerHTML = "";
    unseatedBox.innerHTML = "";
    const session = sessions.find((x) => x.id === attendanceSeatingSessionId);
    const dateInput = document.getElementById("att-seating-date");
    dateInput.value = (session && session.date) || "";
    dateInput.disabled = !session;
    updateInfo();
    if (!session) {
      grid.textContent = "No classes yet — set the number of classes in Attendance Settings.";
      return;
    }

    // Which arrangement to draw
    const whole = wholeOn();
    document.getElementById("attendance-panel").classList.toggle("aw-on", whole); // less above the desks (styles below)
    grid.classList.toggle("aw-grid", whole); unseatedBox.classList.toggle("aw-unseated", whole); toolbar.classList.toggle("aw-bar", whole);
    const useSaved = modeOf(session) === "recorded" && session.seating;
    const arr = useSaved
      ? { rows: session.seating.rows, cols: session.seating.cols, active: session.seating.active || {}, seats: session.seating.seats || {} }
      : { rows: SeatingModule.rows, cols: SeatingModule.cols, active: SeatingModule.active, seats: SeatingModule.seats };
    const keyOf = (r, c) => SeatingModule.key(r, c);
    if (whole) { drawWhole(grid, unseatedBox, session, arr, keyOf); return; }
    penBar.hidden = true;
    grid.style.height = grid.style.gridTemplateRows = "";

    grid.style.gridTemplateColumns = `repeat(${arr.cols}, minmax(170px, 1fr))`;
    const seatedIds = new Set();
    for (let r = 0; r < arr.rows; r++) {
      for (let c = 0; c < arr.cols; c++) {
        if (!arr.active[keyOf(r, c)]) {
          const gap = document.createElement("div");
          gap.className = "att-seat-gap";
          grid.appendChild(gap);
          continue;
        }
        const studentId = arr.seats[keyOf(r, c)] || null;
        const student = studentId ? RosterModule.students.find((s) => s.id === studentId) : null;
        if (student) {
          seatedIds.add(student.id);
          grid.appendChild(buildAttendanceSeatCard(student, session));
        } else {
          const empty = document.createElement("div");
          empty.className = "att-seat-card att-seat-empty";
          empty.textContent = studentId ? "(student no longer on roster)" : "empty desk";
          grid.appendChild(empty);
        }
      }
    }

    const addGroup = (title, list) => {
      if (!list.length) return;
      const heading = document.createElement("h4");
      heading.textContent = title;
      unseatedBox.appendChild(heading);
      const row = document.createElement("div");
      row.className = "att-seat-unseated-row";
      list.forEach((st) => row.appendChild(buildAttendanceSeatCard(st, session)));
      unseatedBox.appendChild(row);
    };
    const notAtDesk = RosterModule.students.filter((s) => !seatedIds.has(s.id));
    // Students excluded from seating can't have attendance recorded, so they aren't listed here.
    addGroup("Not seated", notAtDesk.filter((s) => !s.excludeFromSeating));
  };
  // ----- desk colors by absences: orange at the limit, red beyond it -----
  // Uses the "Absence warning limit" in Attendance Settings (same limit as the Table's Absences column).
  const stStyle = document.createElement("style");
  stStyle.textContent = `
    .att-seat-card.att-abs-limit { background: #ffb74d !important; border-color: #e65100 !important; border-width: 2px; }
    .att-seat-card.att-abs-over { background: #e57373 !important; border-color: #b71c1c !important; border-width: 2px; }
    .att-seat-card.att-abs-limit, .att-seat-card.att-abs-over { color: #111 !important; }
    .att-seat-card.att-abs-limit *:not(select):not(input):not(option), .att-seat-card.att-abs-over *:not(select):not(input):not(option) { color: #111 !important; }
  `;
  document.head.appendChild(stStyle);

  function colorCard(card, studentId) {
    const limit = AttendanceModule.settings.absenceLimit;
    card.classList.remove("att-abs-limit", "att-abs-over");
    if (!limit || limit <= 0) { card.removeAttribute("title"); return; }
    const abs = AttendanceModule.stats(studentId).absences;
    if (abs > limit) card.classList.add("att-abs-over");
    else if (abs === limit) card.classList.add("att-abs-limit");
    if (abs >= limit) card.title = `${abs} absence(s) — limit is ${limit}`;
    else card.removeAttribute("title");
  }

  // ----- tablet mode: the whole room on one screen, one button per student -----
  // Every desk of the arrangement fits the window, like the printed seating chart. A desk is one button: "In turn"
  // moves it to the next code with each tap; with a code picked in the row above, a tap gives that code (a second tap
  // takes it off). The switch is in the grid's heading (attendancepad.js puts it there).
  let want = false; // always starts on the desk cards: Whole room hides GGO's menus, so it only opens when it's pressed
  let pen = null; // null = in turn, "" = clear, else a code (this visit only)
  let now = null; // what's drawn: { grid, rows, gaps }
  let pick = null; // the switch, with the row of codes beside it (whole room)
  const penBar = document.createElement("span"); penBar.className = "aw-pens"; penBar.hidden = true;
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  const tablet = () => !!(window.TabletMode ? TabletMode.isOn() : document.documentElement.hasAttribute("data-tablet"));
  const wholeOn = () => want && tablet();
  const types = () => AttendanceModule.settings.participationTypes || ["P", "A"];
  /** The order for "In turn": present, absent, your own codes, exempt. */
  const turn = () => { const t = types(); return ["", ...t.filter((c) => c !== "E"), ...t.filter((c) => c === "E")]; };
  const nameOf = (c) => (AttendanceModule.typeLabel ? AttendanceModule.typeLabel(c) : "") || "";
  const codeOf = (st, session) => AttendanceModule.getRecord(st.id, session.id).code || "";

  let top = null;
  function switcher() {
    if (!tablet()) return null;
    if (!pick) {
      pick = el("span", "aw-pick"); pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "View");
      [[false, "Desk cards", "A card per desk, with the code, infractions and memo"], [true, "Whole room", "Every desk on one screen: tap a student to mark"]].forEach(([v, t, tip]) => {
        const b = el("button", "", t); b.type = "button"; b.title = tip; b._v = v;
        b.addEventListener("click", () => { if (want === v) return; want = v; paintPick(); renderAttendanceSeatingView(); window.scrollTo(0, 0); });
        pick.appendChild(b);
      });
    }
    paintPick();
    if (!top) { top = el("span", "aw-top"); top.append(penBar, pick); }
    return top;
  }
  const paintPick = () => { if (pick) [...pick.children].forEach((b) => { const on = b._v === want; b.className = "btn btn-small " + (on ? "btn-primary" : "btn-ghost"); b.setAttribute("aria-pressed", String(on)); }); };

  const eligible = () => RosterModule.students.filter((s) => !s.excludeFromSeating);
  function drawPens(session) {
    penBar.hidden = false;
    if (pen && !types().includes(pen)) pen = null;
    penBar.textContent = "";
    penBar.appendChild(el("span", "aw-penslabel", "A tap marks"));
    const n = {}; eligible().forEach((s) => { const c = codeOf(s, session); n[c] = (n[c] || 0) + 1; });
    const add = (v, label, tip, count) => {
      const b = el("button", "aw-pen"); b.type = "button"; b.title = tip; b.setAttribute("aria-pressed", String(pen === v));
      const k = el("b", "", label); if (v) applyAttendanceCodeColor(k, v); b.appendChild(k);
      if (count != null) b.appendChild(el("i", "", String(count)));
      b.addEventListener("click", () => { pen = pen === v ? null : v; drawPens(session); });
      penBar.appendChild(b);
    };
    add(null, "In turn", `Each tap moves on: ${turn().slice(1).join(", ")}, blank`);
    turn().slice(1).forEach((c) => add(c, c, `A tap marks ${c}${nameOf(c) ? ` (${nameOf(c)})` : ""}; a second tap takes it off`, n[c] || 0));
    add("", "Blank", "A tap takes the mark off", n[""] || 0);
  }

  /** One student's desk: a single button. */
  function desk(st, session) {
    const b = el("button", "att-seat-card aw-desk"); b.type = "button"; b.dataset.studentId = st.id;
    const who = el("span", "aw-who"), l1 = el("span", "aw-l1");
    if (st.classNumber) l1.appendChild(el("b", "aw-num", st.classNumber));
    if (st.pronunciation) l1.appendChild(el("span", "aw-pron", st.pronunciation));
    const code = el("span", "aw-code"), more = el("span", "aw-more"); // more: infractions and a memo (made on the desk cards)
    l1.appendChild(more);
    who.append(l1, el("span", "aw-name", st.name || "(unnamed)"));
    b.append(who, code);
    const paint = () => {
      const rec = AttendanceModule.getRecord(st.id, session.id), c = rec.code || "";
      code.textContent = c; applyAttendanceCodeColor(code, c); b.classList.toggle("aw-blank", !c);
      const inf = AttendanceModule.settings.useInfractions === false ? [] : AttendanceModule.infractionsOf(rec), ic = AttendanceModule.infractionCodes ? AttendanceModule.infractionCodes() : {};
      more.textContent = [...inf.map((x) => ic[x] || x), rec.memo ? "✎" : ""].filter(Boolean).join(" ");
      colorCard(b, st.id);
      b.title = [b.title, ...inf, rec.memo].filter(Boolean).join(" · ");
      b.setAttribute("aria-label", `${st.classNumber ? `#${st.classNumber} ` : ""}${st.name || "unnamed"}: ${c ? nameOf(c) || c : "blank"}`);
    };
    b.addEventListener("click", () => {
      const cur = codeOf(st, session), seq = turn();
      const next = pen === null ? seq[(seq.indexOf(cur) + 1) % seq.length] : cur === pen ? "" : pen;
      AttendanceModule.setRecord(st.id, session.id, { code: next });
      paint(); refreshAttendanceStatsRow(st.id); drawPens(session);
    });
    paint();
    return b;
  }

  function drawWhole(grid, box, session, arr, keyOf) {
    drawPens(session);
    // rows and columns without any desk: none at the edges, a narrow aisle between
    const used = (n, test) => { const u = Array.from({ length: n }, (_, i) => test(i)); const a = u.indexOf(true), z = u.lastIndexOf(true); return a < 0 ? [] : u.slice(a, z + 1).map((on, i) => ({ i: a + i, on })); };
    const range = (n) => [...Array(n).keys()];
    const rows = used(arr.rows, (r) => range(arr.cols).some((c) => arr.active[keyOf(r, c)])), cols = used(arr.cols, (c) => range(arr.rows).some((r) => arr.active[keyOf(r, c)]));
    grid.style.gridTemplateColumns = cols.map((c) => (c.on ? "minmax(0, 1fr)" : "12px")).join(" ");
    grid.style.gridTemplateRows = rows.map((r) => (r.on ? "minmax(0, 1fr)" : "10px")).join(" ");
    const seated = new Set(), byId = new Map(RosterModule.students.map((s) => [s.id, s]));
    rows.forEach((r) => cols.forEach((c) => {
      const k = keyOf(r.i, c.i), st = arr.active[k] && arr.seats[k] ? byId.get(arr.seats[k]) : null;
      if (st) { seated.add(st.id); grid.appendChild(desk(st, session)); }
      else grid.appendChild(el("div", arr.active[k] ? "att-seat-card att-seat-empty aw-empty" : "att-seat-gap"));
    }));
    if (!rows.length) grid.appendChild(el("p", "hint", "No desks yet: set them up in Seating Chart."));
    const rest = eligible().filter((s) => !seated.has(s.id));
    if (rest.length) { box.appendChild(el("h4", "", "Not seated")); const row = el("div", "att-seat-unseated-row"); rest.forEach((s) => row.appendChild(desk(s, session))); box.appendChild(row); }
    now = { grid, rows: rows.filter((r) => r.on).length, gaps: rows.filter((r) => !r.on).length };
    fitWhole(); requestAnimationFrame(fitWhole);
  }
  /** The desks share the height that's left in the window (at least a finger's height each). */
  function fitWhole() {
    if (!now || !wholeOn() || !now.grid.classList.contains("aw-grid") || !now.grid.offsetWidth || !now.rows) return;
    const top = now.grid.getBoundingClientRect().top + window.scrollY, n = now.rows + now.gaps;
    const least = now.rows * 40 + now.gaps * 10 + (n - 1) * 5;
    const h = `${Math.max(least, Math.floor(window.innerHeight - top - (window.PadGrow ? PadGrow.below(now.grid) : 90)))}px`;
    if (now.grid.style.height !== h) now.grid.style.height = h;
    const over = document.documentElement.scrollHeight - window.innerHeight; // margins that reach outside: no scroll bar for a few pixels
    if (over > 0 && over <= 40 && parseFloat(h) - over >= least) now.grid.style.height = `${parseFloat(h) - over}px`;
  }
  window.addEventListener("resize", () => requestAnimationFrame(() => {
    const grid = document.getElementById("attendance-seating-grid");
    if (attendanceView === "seating" && grid && grid.offsetWidth && grid.classList.contains("aw-grid") !== wholeOn()) renderAttendanceSeatingView();
    fitWhole();
  }));
  new MutationObserver(() => { requestAnimationFrame(fitWhole); setTimeout(fitWhole, 120); }).observe(document.getElementById("attendance-panel"), { attributes: true, attributeFilter: ["hidden"] });
  window.AttendanceWhole = { switcher };

  const W = "#attendance-panel.aw-on .at-host:has(.at-body.at-page-main > #attendance-seating-view:not([hidden]))";
  const awStyle = el("style");
  awStyle.textContent = `
#attendance-panel .at-host .at-sub.at-pick { opacity:1; margin-left:14px; }
.aw-top { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 14px; }
.aw-pick { display:inline-flex; gap:6px; }
#attendance-panel .at-host .aw-pick .btn.btn-small:not(#ggo-none) { min-height:38px; padding:4px 13px; font-size:.88rem; }
.attendance-seating-toolbar.aw-bar { margin:0 0 8px; }
.attendance-seating-toolbar.aw-bar .at-recinfo { display:none !important; }
.attendance-seating-toolbar.aw-bar:not(:has(.at-recorded)) { display:none; }
/* whole room: the desks get the height. The top keeps Class, Date, Mark and Save on one line; the rest is on Desk cards */
${W} .jr-stage-head, ${W} .jr-stage-foot, ${W} .jr-pad-dlabel, ${W} .jr-pad-cmdhead, ${W} .pad-readout, ${W} .panel-toolbar > .pad-group:is([data-label="Arrangement"], [data-label="LMS"]) { display:none !important; }
/* ...and GGO's own menus are away: only attendance and the views are left. "Desk cards" brings them back */
#course-detail-section:has(#attendance-panel.aw-on:not([hidden]) .at-body.at-page-main > #attendance-seating-view:not([hidden])) > :is(#tablet-bar, .main-tab-row, #course-link-status):not(#ggo-none):not(#ggo-nil) { display:none !important; }
html[data-structure="datapad"] #course-detail-section ${W} .jr-pad-cmd:not(#ggo-none) { border-top:1px solid var(--gl-edge) !important; border-radius:var(--gl-r) !important; }
${W} .jr-pad-cmd > .panel-toolbar { padding-top:5px !important; padding-bottom:5px !important; row-gap:8px !important; align-items:center !important; }
${W} .jr-pad-cmd > .panel-toolbar > .pad-group { padding-top:0 !important; padding-bottom:0 !important; }
${W} .jr-pad-cmd > .panel-toolbar > .pad-group::before { display:none !important; }
${W} .at-marks { flex-direction:row; flex-wrap:wrap; gap:8px; }
${W} .jr-pad-cmd > .panel-toolbar :is(.pad-group, .pad-save) { padding-left:6px !important; padding-right:6px !important; margin-left:0; margin-right:0; border:0 !important; }
${W} .jr-pad-cmd > .panel-toolbar .pad-save { margin-left:auto !important; }
${W} .jr-pad-cmd .btn:not(#ggo-none) { padding-left:10px; padding-right:10px; font-size:.86rem; letter-spacing:.02em; }
${W} .at-cmdfield select, ${W} #att-seating-session { max-width:215px; }
${W} .jr-pad-dethead .at-sub.at-pick:not(#ggo-none) { flex:1 1 auto !important; margin:0; font-size:1rem; }
${W} .jr-pad-dethead { padding-top:5px; padding-bottom:5px; height:auto; }
${W} .at-body { padding:8px 12px 8px !important; }
${W} .jr-pad-cmd:not(#ggo-none):not(#ggo-nil) { padding-top:5px; padding-bottom:5px; margin-bottom:10px; }
html[data-structure="desk"] main.card:has(#attendance-panel.aw-on:not([hidden])):not(#ggo-none) { padding-bottom:6px; }
.aw-pens { color:var(--ink); display:flex; align-items:center; flex-wrap:wrap; gap:6px; } .aw-pens[hidden] { display:none; }
.aw-penslabel { font-size:.85rem; margin-right:2px; }
.aw-pen { display:inline-flex; align-items:center; gap:7px; min-height:40px; padding:3px 11px; border:1px solid var(--line); border-radius:8px; background:transparent; color:inherit; font:inherit; font-size:.95rem; cursor:pointer; }
.aw-pen > b { min-width:1.5em; padding:1px 6px; border-radius:5px; text-align:center; }
.aw-pen > i { font-style:normal; opacity:.8; font-variant-numeric:tabular-nums; }
.aw-pen[aria-pressed="true"] { outline:3px solid var(--aw-on, var(--green)); outline-offset:-1px; }
#attendance-panel .at-body .aw-grid { gap:5px; overflow:visible; }
#attendance-panel .at-host .at-body .aw-desk.att-seat-card:not(#ggo-none) { container-type:size; position:relative; display:flex; flex-direction:row; align-items:stretch; gap:4px; width:100%; min-width:0; min-height:0; height:100%; padding:3px 4px 3px 7px; margin:0; overflow:hidden; text-align:left; font:inherit; color:inherit; cursor:pointer; touch-action:manipulation; -webkit-user-select:none; user-select:none; }
#attendance-panel .at-host .at-body .aw-empty.att-seat-card:not(#ggo-none) { min-height:0; padding:0; opacity:.45; }
.aw-who { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; overflow:hidden; line-height:1.15; pointer-events:none; }
.aw-l1 { display:flex; align-items:baseline; gap:6px; min-width:0; white-space:nowrap; overflow:hidden; }
.aw-num { font-size:clamp(.8rem, 22cqh, 1.35rem); color:var(--green-dark); }
.aw-pron { font-size:clamp(.66rem, 14cqh, .82rem); opacity:.8; overflow:hidden; text-overflow:ellipsis; }
.aw-name { font-weight:700; font-size:clamp(.74rem, min(10.6cqi, 24cqh), 1.25rem); overflow:hidden; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow-wrap:anywhere; }
.aw-code { flex:none; width:clamp(36px, 32cqi, 74px); display:flex; align-items:center; justify-content:center; border-radius:6px; font-size:clamp(1.15rem, min(46cqh, 22cqi), 2.3rem); font-weight:800; line-height:1; border:1px solid var(--line); pointer-events:none; }
.aw-blank .aw-code { border-style:dashed; opacity:.75; }
#attendance-panel .aw-desk .aw-more:not(#ggo-none) { font-size:.68rem; line-height:1.1; padding:1px 4px; border-radius:3px; background:rgba(0,0,0,.72); color:#fff !important; }
.aw-more:empty { display:none; }
@container (max-width:124px) and (min-height:76px) {
  .aw-who { position:absolute; inset:4px 6px 44% 7px; justify-content:flex-start; } .aw-code { position:absolute; left:5px; right:5px; bottom:5px; top:58%; width:auto; font-size:clamp(1.15rem, 30cqh, 2.3rem); }
}
#attendance-panel .aw-unseated:not(:empty) { display:flex; align-items:center; gap:10px; margin-top:8px; }
#attendance-panel .aw-unseated h4 { margin:0; font-size:.85rem; }
#attendance-panel .aw-unseated .att-seat-unseated-row { flex:1; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:5px; grid-auto-rows:50px; }
`;
  document.head.appendChild(awStyle);

  const origCard = window.buildAttendanceSeatCard;
  window.buildAttendanceSeatCard = function (student, session) {
    const card = origCard.apply(this, arguments);
    colorCard(card, student.id);
    card.querySelectorAll("select, input").forEach((c) => c.addEventListener("change", () => colorCard(card, student.id)));
    return card;
  };
})();
