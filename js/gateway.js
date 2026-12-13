// The Gateway: one panel, the same for quizzes and Presentation Calc projects, between the QR forms and Main Scores.
//   In  — each input (a quiz's QR forms; a project's Teacher forms, Audience forms, Peer evaluation) and how its forms
//         combine (the Scoring mode);
//   View Scores — what comes through;
//   Out — the Main Scores items that receive the scores (edited in place), with a live status line.
// window.GGOGateway.build(o) → Element. o = {
//   key,                                   // remembers which panels are open (this session)
//   inputs: [{ label, mode?: {type, compare, average} | null, unit: "student"|"group", onMode?(patch), extra?: Element[], note?: string }],
//   scores?: () => Element,               // View Scores (omit for none)
//   out: { links: string[], status?: string, editor: () => Element, none?: string },
// }
(function () {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
  const btn = (label, fn, cls, title) => { const b = mk("button", cls || "btn btn-ghost btn-small", label); b.type = "button"; if (title) b.title = title; b.addEventListener("click", fn); return b; };
  const open = { scores: new Set(), out: new Set() };

  const MODES = (unit) => [
    ["standard", "Standard — the form in use"],
    ["manual", `Selective manual — a form per ${unit}`],
    ["fill", "Fill in the blank — ticked forms fill each other's gaps"],
    ["compare", "Comparative — first vs last ticked form"],
    ["average", "Averaged — ticked forms averaged"],
  ];
  const HELP = (unit) => ({
    standard: "The form marked In use counts.",
    manual: `Each ${unit}'s scores come from the form chosen for them (In use for the rest).`,
    fill: "Every ticked form, oldest first: a score, once given, stays; later forms only fill what is still blank.",
    compare: "The first ticked form against the last: the change becomes the score.",
    average: "The average of the ticked forms.",
  });
  const LABEL = { standard: "Standard", manual: "Selective manual", fill: "Fill in the blank", compare: "Comparative", average: "Averaged" };

  /** The Scoring mode controls of one input. */
  function modeControls(inp) {
    const wrap = mk("div", "ggo-gw-mode"), m = inp.mode, unit = inp.unit || "student";
    const s = mk("select", "ggo-gw-sel"); s.setAttribute("aria-label", `${inp.label}: scoring mode`);
    if (!m) { const o = mk("option", "", "Earlier rule — choose a mode"); o.value = ""; s.appendChild(o); }
    MODES(unit).forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; s.appendChild(o); });
    s.value = m ? m.type : "";
    s.addEventListener("change", () => { if (s.value) inp.onMode({ type: s.value }); });
    wrap.appendChild(s);
    const sub = (opts, cur, field) => { const x = mk("select", "ggo-gw-sel"); opts.forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; x.appendChild(o); }); x.value = cur; x.addEventListener("change", () => inp.onMode({ [field]: x.value })); wrap.appendChild(x); };
    if (m && m.type === "compare") sub([["gain", "Learning gain (share of possible improvement; a drop = 0)"], ["shift", "Shifted scale (50% = no change)"]], m.compare || "gain", "compare");
    if (m && m.type === "average") sub([["skip", `A form a ${unit} missed is skipped`], ["zeros", `A form a ${unit} missed counts 0`]], m.average || "skip", "average");
    (inp.extra || []).forEach((e) => wrap.appendChild(e));
    wrap.appendChild(mk("p", "hint", m ? HELP(unit)[m.type] : "This quiz still uses the earlier attempt rule. Choose a mode."));
    return wrap;
  }

  function build(o) {
    const box = mk("div", "ggo-gw");
    const head = mk("div", "ggo-gw-head");
    head.append(mk("span", "ggo-gw-title", "Gateway"), mk("span", "ggo-gw-sub", o.sub || "scores → Main Scores"));
    box.appendChild(head);
    // In
    (o.inputs || []).forEach((inp, i) => {
      const r = mk("div", "ggo-gw-row");
      r.append(mk("span", "ggo-gw-k", i ? "" : "In"), mk("span", "ggo-gw-name", inp.label));
      const v = mk("div", "ggo-gw-v");
      if (inp.onMode) v.appendChild(modeControls(inp)); else if (inp.note) v.appendChild(mk("p", "hint", inp.note));
      r.appendChild(v); box.appendChild(r);
    });
    // View Scores
    if (o.scores) {
      const view = mk("div", "ggo-gw-panel ggo-gw-scores");
      const vs = btn("", () => { const on = !open.scores.has(o.key); if (on) open.scores.add(o.key); else open.scores.delete(o.key); show(on); }, "btn btn-ghost btn-small ggo-gw-btn", "What comes through the gateway: each student's score as Main Scores receives it");
      const show = (on) => { view.textContent = ""; vs.textContent = on ? "Hide Scores" : "View Scores"; vs.classList.toggle("btn-primary", on); vs.classList.toggle("btn-ghost", !on); vs.setAttribute("aria-expanded", String(on)); view.hidden = !on; if (on) view.appendChild(o.scores()); };
      head.appendChild(vs); box.appendChild(view); show(open.scores.has(o.key));
    }
    // Out
    const r = mk("div", "ggo-gw-row ggo-gw-outrow");
    r.append(mk("span", "ggo-gw-k", "Out"), mk("span", "ggo-gw-name", "Main Scores"));
    const v = mk("div", "ggo-gw-v");
    const links = o.out.links || [];
    if (links.length) { const l = mk("div", "ggo-gw-links"); links.forEach((x) => l.appendChild(mk("span", "ggo-gw-link", `→ ${x.split(" › ").join(" > ")}`))); v.appendChild(l); }
    else v.appendChild(mk("p", "cmq-warn ggo-gw-none", o.out.none || "Not connected: these scores don't reach Main Scores yet."));
    if (o.out.status) v.appendChild(mk("p", "hint ggo-gw-status", o.out.status));
    r.appendChild(v);
    const ed = mk("div", "ggo-gw-panel ggo-gw-editor");
    const eb = btn("", () => { const on = !open.out.has(o.key); if (on) open.out.add(o.key); else open.out.delete(o.key); showEd(on); }, "btn btn-ghost btn-small ggo-gw-btn", "Choose the Main Scores items these scores go to, and each item's blend of sources");
    const showEd = (on) => { ed.textContent = ""; eb.textContent = on ? "Done" : links.length ? "Change…" : "Choose…"; eb.classList.toggle("btn-primary", on); eb.classList.toggle("btn-ghost", !on); ed.hidden = !on; if (on) ed.appendChild(o.out.editor()); };
    r.appendChild(eb); box.append(r, ed); showEd(open.out.has(o.key));
    return box;
  }
  /** "Averaged · missed forms skipped" style label for a mode object. */
  const label = (m) => (m ? LABEL[m.type] || "" : "");

  /** A student table for View Scores: rows [{ st, value (number|null), max, extra?: string }]. */
  function studentTable(rows, opts) {
    const o = opts || {}, t = mk("table", "attendance-table pres-gw-table ggo-gw-table"), hr = mk("tr");
    ["#", "Name", "Pronunciation", "School ID", ...(o.cols || []), "Score", "%"].forEach((x) => hr.appendChild(mk("th", "", x)));
    const th = mk("thead"); th.appendChild(hr); t.appendChild(th);
    const tb = mk("tbody");
    const fmt = (v) => String(Math.round(v * 100) / 100);
    rows.forEach(({ st, value, max, cells, note }) => {
      const tr = mk("tr", value == null ? "cmq-upmissing" : "");
      tr.append(mk("td", "", st.classNumber ? `#${st.classNumber}` : "—"), mk("td", "", st.name || "(unnamed)"), mk("td", "hint", st.pronunciation || ""), mk("td", "hint", st.schoolId || ""));
      (cells || []).forEach((c) => tr.appendChild(mk("td", "", c)));
      const sc = mk("td", "attendance-stat-cell", value == null ? "—" : `${fmt(value)}${max ? ` / ${fmt(max)}` : ""}`);
      if (note) { sc.appendChild(mk("div", "pres-gw-cmp", note)); }
      tr.append(sc, mk("td", "", value == null || !max ? "—" : `${Math.round((100 * value) / max)}%`));
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    const w = mk("div", "attendance-table-wrap"); w.appendChild(t); return w;
  }
  /** Tabs inside View Scores: [[label, () => Element], …] */
  function tabs(list, key) {
    const box = mk("div", "ggo-gw-tabs"), bar = mk("div", "ggo-gw-tabbar"), body = mk("div");
    let cur = Math.min(tabs.at.get(key) || 0, list.length - 1);
    const show = () => { body.textContent = ""; body.appendChild(list[cur][1]()); [...bar.children].forEach((b, i) => { b.classList.toggle("btn-primary", i === cur); b.classList.toggle("btn-ghost", i !== cur); }); };
    list.forEach(([l], i) => bar.appendChild(btn(l, () => { cur = i; tabs.at.set(key, i); show(); }, "btn btn-ghost btn-small")));
    box.append(bar, body); show(); return box;
  }
  tabs.at = new Map();

  // ---------- the QR Form Manager: the same blue panel under every quiz and every Presentation Calc project ----------
  // GGOQRM.build({ key, facts, btns: [Element], body: Element | () => Element, open (default when not yet toggled), after(bodyEl) })
  const qrmOpen = new Map();
  function qrm(o) {
    const box = mk("section", "ggo-qrm"), head = mk("div", "ggo-qrm-head");
    const tg = mk("button", "ggo-qrm-toggle"); tg.type = "button";
    const chev = mk("span", "ggo-qrm-chev", "");
    tg.append(chev, mk("span", "ggo-qrm-title", "QR Form Manager"), mk("span", "ggo-qrm-facts", o.facts || ""));
    head.appendChild(tg); (o.btns || []).forEach((x) => { if (x) head.appendChild(x); });
    const body = mk("div", "ggo-qrm-body");
    box.append(head, body);
    let built = false;
    const show = (on) => {
      box.classList.toggle("shut", !on); chev.textContent = on ? "▾" : "▸"; tg.setAttribute("aria-expanded", String(on)); tg.title = on ? "Hide the QR forms" : "Show the QR forms";
      if (on && !built) { built = true; let el; try { el = typeof o.body === "function" ? o.body() : o.body; } catch (e) { el = mk("p", "hint", `Couldn't show the QR forms: ${e.message}`); } if (el) body.appendChild(el); if (o.after) o.after(body); }
    };
    tg.addEventListener("click", () => { const on = box.classList.contains("shut"); qrmOpen.set(o.key, on); show(on); });
    show(qrmOpen.has(o.key) ? qrmOpen.get(o.key) : o.open !== false);
    return box;
  }
  window.GGOQRM = { build: qrm };

  /** "Counted by": how a group of QR forms makes scores (the Scoring mode), shown in the QR Form Manager above its forms. */
  function countBox(inp) {
    const box = mk("div", "ggo-qrm-count");
    box.append(mk("span", "ggo-qrm-countk", "Counted by"));
    if (inp.onMode) box.appendChild(modeControls(inp)); else box.appendChild(mk("p", "hint", inp.note || ""));
    return box;
  }
  window.GGOGateway = { build, label, studentTable, tabs, MODES, HELP, countBox };
})();
