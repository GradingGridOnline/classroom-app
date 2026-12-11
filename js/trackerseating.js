// ===== Progress Tracker → score on the seating chart =====
// Under each score column (students trackers only), a "▦ Seating" switcher opens a small box listing the rows
// that take scores in that column (its sub-rows, or the column itself). Picking one swaps the table for the
// current seating chart: each desk shows its student with a score box for that column / sub-row.
// Group trackers and quiz/test columns don't have it (individual scores only).
// Load AFTER app.js, trackercolumns.js and trackerfullcredit.js.
(function () {
  if (typeof SCORING_TOOL_RENDERERS === "undefined" || !SCORING_TOOL_RENDERERS.table) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); fn(e); }); return x; };
  // toolId → { pick: columnId | null (its box is open), seat: { col, sub } | null (the seating view) }
  const state = new Map();
  const st = (id) => { if (!state.has(id)) state.set(id, { pick: null, seat: null }); return state.get(id); };

  /** The rows of a column that take scores: its sub-rows, or (none) the column itself. */
  const rowsOf = (cfg, col) => (cfg.subRows.length ? cfg.subRows.map((s) => ({ sub: s.id, name: s.name })) : [{ sub: null, name: col.name }]);
  const enterable = (cfg) => (cfg.firstColumn.mode === "groups" ? [] : cfg.columns.filter((c) => c.type !== "test"));

  const prev = SCORING_TOOL_RENDERERS.table;
  SCORING_TOOL_RENDERERS.table = function (tool, container) {
    prev(tool, container);
    const cfg = ScoringModule.getTableConfig(tool.id);
    const s = st(tool.id);
    const cols = enterable(cfg);
    const table = container.querySelector("table.scoring-table");
    if (!table || !cols.length) { s.pick = null; s.seat = null; return; }
    const rerender = () => renderScoringToolView(tool, container);
    if (s.seat && !(cols.some((c) => c.id === s.seat.col) && (s.seat.sub === null ? !cfg.subRows.length : cfg.subRows.some((x) => x.id === s.seat.sub)))) s.seat = null;

    // ----- the switcher under each score column -----
    const tf = mk("tfoot", "trs-foot"), tr = mk("tr");
    tr.append(mk("td"), mk("td", "trs-footlabel", "Enter on the seating chart"), mk("td"));
    cfg.columns.forEach((col) => {
      const td = mk("td", "trs-footcell");
      if (cols.includes(col)) {
        const on = s.pick === col.id || (s.seat && s.seat.col === col.id);
        const sw = b(on && s.pick === col.id ? "▦ Seating ▴" : "▦ Seating ▾", () => { s.pick = s.pick === col.id ? null : col.id; rerender(); }, `btn btn-small trs-switch${on ? " btn-primary" : " btn-ghost"}`, `Enter “${col.name}” scores on the seating chart`);
        sw.setAttribute("aria-expanded", String(s.pick === col.id));
        td.appendChild(sw);
        if (s.pick === col.id) { // the box of rows that take scores in this column
          const box = mk("div", "trs-box"); box.setAttribute("role", "menu");
          rowsOf(cfg, col).forEach((r) => {
            const cur = s.seat && s.seat.col === col.id && s.seat.sub === r.sub;
            box.appendChild(b(r.name, () => { s.seat = { col: col.id, sub: r.sub }; s.pick = null; rerender(); }, `trs-rowbtn${cur ? " on" : ""}`, `Score “${col.name}${r.sub ? ` · ${r.name}` : ""}” on the seating chart`));
          });
          td.appendChild(box);
        }
      }
      tr.appendChild(td);
    });
    tr.appendChild(mk("td"));
    tf.appendChild(tr);
    table.appendChild(tf);

    if (!s.seat) return;
    // ----- the seating view, in place of the table -----
    const wrap = table.closest(".attendance-table-wrap") || table;
    const col = cfg.columns.find((c) => c.id === s.seat.col), sub = s.seat.sub ? cfg.subRows.find((x) => x.id === s.seat.sub) : null;
    const view = mk("div", "trs-view");
    const bar = mk("div", "trs-bar");
    const title = mk("div", "trs-title");
    title.append(mk("strong", "", col.name), sub ? mk("span", "trs-sub", ` · ${sub.name}`) : "", cfg.mode === "max" && col.maxPoints > 0 ? mk("span", "hint", `  out of ${col.maxPoints}`) : "");
    // switch straight to another column / row
    const jump = mk("select", "trs-jump"); jump.title = "Score another column or row on the seating chart";
    cols.forEach((c) => rowsOf(cfg, c).forEach((r) => { const o = mk("option", "", c.name + (r.sub ? ` · ${r.name}` : "")); o.value = `${c.id}|${r.sub || ""}`; jump.appendChild(o); }));
    jump.value = `${col.id}|${s.seat.sub || ""}`;
    jump.addEventListener("change", () => { const [c, r] = jump.value.split("|"); s.seat = { col: c, sub: r || null }; rerender(); });
    bar.append(b("◂ Table", () => { s.seat = null; rerender(); }, "btn btn-ghost btn-small", "Back to the table"), title, jump, mk("span", "hint trs-keys", "Enter: next desk"));
    view.appendChild(bar);

    const lines = new Set(ScoringModule.getTableIdentityRows(tool.id).map((r) => r.key));
    const students = ((window.RosterModule && RosterModule.students) || []).filter((x) => lines.has(x.id));
    const byId = new Map(students.map((x) => [x.id, x]));
    const inputs = [];
    const card = (stu) => {
      const c = mk("div", "att-seat-card trs-card");
      const top = mk("div", "att-seat-top");
      if (stu.classNumber) top.appendChild(mk("span", "att-seat-number", `#${stu.classNumber}`));
      const info = mk("div", "att-seat-info");
      if (stu.pronunciation) info.appendChild(mk("div", "att-seat-pron", stu.pronunciation));
      info.appendChild(mk("div", "att-seat-name", stu.name || "(unnamed)"));
      if (stu.schoolId) info.appendChild(mk("div", "att-seat-id", stu.schoolId));
      top.appendChild(info); c.appendChild(top);
      const on = ScoringModule.isTableCellOn(tool.id, stu.id, col.id, s.seat.sub || undefined);
      const inp = mk("input", "scoring-score-input trs-input"); inp.type = "text"; inp.inputMode = "decimal";
      inp.value = ScoringModule.getTableValue(tool.id, stu.id, col.id, s.seat.sub || undefined);
      inp.setAttribute("aria-label", `${stu.name || "Student"}: ${col.name}${sub ? ` · ${sub.name}` : ""}`);
      if (cfg.mode === "max" && col.maxPoints > 0) { inp.placeholder = `/${col.maxPoints}`; inp.title = `Out of ${col.maxPoints}. Type E if exempt.`; }
      if (!on) { inp.disabled = true; inp.placeholder = "off"; inp.title = "This box is turned off"; c.classList.add("trs-off"); }
      const mark = () => c.classList.toggle("trs-done", inp.value.trim() !== "");
      inp.addEventListener("change", () => {
        try { ScoringModule.setTableValue(tool.id, stu.id, col.id, inp.value, s.seat.sub || undefined); }
        catch (err) { alert(err.message); inp.value = ScoringModule.getTableValue(tool.id, stu.id, col.id, s.seat.sub || undefined); }
        mark(); count();
      });
      inp.addEventListener("keydown", (e) => { // Enter: the next desk's box
        if (e.key !== "Enter") return; e.preventDefault();
        const i = inputs.indexOf(inp), next = inputs.slice(i + 1).find((x) => !x.disabled) || null;
        inp.dispatchEvent(new Event("change")); if (next) { next.focus(); next.select(); } else inp.blur();
      });
      mark(); inputs.push(inp);
      c.appendChild(inp);
      return c;
    };
    const grid = mk("div", "attendance-seating-grid trs-grid");
    const SM = window.SeatingModule, seated = new Set();
    if (SM && SM.rows && SM.cols) {
      grid.style.gridTemplateColumns = `repeat(${SM.cols}, minmax(150px, 1fr))`;
      for (let r = 0; r < SM.rows; r++) for (let c = 0; c < SM.cols; c++) {
        if (!SM.isActive(r, c)) { grid.appendChild(mk("div", "att-seat-gap")); continue; }
        const id = SM.studentAt(r, c), stu = id ? byId.get(id) : null;
        if (stu) { seated.add(stu.id); grid.appendChild(card(stu)); }
        else grid.appendChild(mk("div", "att-seat-card att-seat-empty", id ? "(not in this tracker)" : "empty desk"));
      }
    }
    const scroll = mk("div", "attendance-seating-scroll trs-scroll"); scroll.appendChild(grid);
    view.appendChild(scroll);
    if (!seated.size) view.appendChild(mk("p", "hint", "No one is seated on the Seating Chart yet. Everyone is listed below."));
    const rest = students.filter((x) => !seated.has(x.id));
    if (rest.length) {
      view.appendChild(mk("h4", "trs-resthead", "Not seated"));
      const row = mk("div", "att-seat-unseated-row");
      rest.forEach((x) => row.appendChild(card(x)));
      view.appendChild(row);
    }
    const status = mk("p", "hint trs-count");
    function count() { const live = inputs.filter((x) => !x.disabled); status.textContent = `${live.filter((x) => x.value.trim() !== "").length} of ${live.length} scored`; }
    count();
    bar.appendChild(status);
    wrap.replaceWith(view);
  };

  const css = mk("style");
  css.textContent = `
.trs-foot td { border-top:2px solid var(--line); padding:6px 4px; vertical-align:top; }
.trs-footlabel { font-size:.75rem; color:var(--ink-soft); white-space:nowrap; }
.trs-footcell { position:relative; }
.trs-switch { white-space:nowrap; font-size:.72rem !important; padding:2px 8px !important; }
.trs-box { display:flex; flex-direction:column; gap:4px; margin-top:6px; padding:6px; border:1px solid var(--line); border-radius:8px; background:var(--card); min-width:9em; }
.trs-rowbtn { display:block; width:100%; text-align:left; font:inherit; font-size:.82rem; padding:6px 10px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); cursor:pointer; }
.trs-rowbtn:hover, .trs-rowbtn:focus-visible { border-color:var(--green); outline:none; background:color-mix(in srgb, var(--green) 12%, var(--paper)); }
.trs-rowbtn.on { border-color:var(--green); font-weight:700; }
.trs-view { display:flex; flex-direction:column; gap:10px; margin:0 0 14px; }
.trs-bar { display:flex; align-items:center; gap:8px 14px; flex-wrap:wrap; }
.trs-title { font-size:1.1rem; } .trs-sub { font-weight:700; }
.trs-jump { max-width:18em; }
.trs-keys { font-size:.78rem; margin:0; } .trs-count { margin:0 0 0 auto; font-weight:700; }
.trs-card .trs-input { font-size:1.05rem !important; padding:6px 8px; text-align:center; font-weight:700; }
.trs-card.trs-done { border-width:2px; }
.trs-card.trs-off { opacity:.55; }
.trs-resthead { margin:6px 0 0; }
[data-theme="tron-legacy"] .trs-foot td { border-top-color:rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .trs-box { background:#04141c; border-color:rgba(0,217,255,.45); }
[data-theme="tron-legacy"] .trs-rowbtn { background:rgba(0,217,255,.05); border-color:rgba(0,217,255,.3); color:#cfefff; }
[data-theme="tron-legacy"] .trs-rowbtn:hover, [data-theme="tron-legacy"] .trs-rowbtn.on { border-color:#00d9ff; background:rgba(0,217,255,.14); }
[data-theme="tron-legacy"] .trs-card.trs-done { border-color:#00d9ff; box-shadow:0 0 8px rgba(0,217,255,.3); }
`;
  document.head.appendChild(css);
})();
