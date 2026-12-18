// ===== Presentation Calc: Console =====
// A full-screen view for running a project during the presentations (the 🖥 Console button where the view chooser was).
// It covers the whole screen, the Index too, and shows only what is needed while groups present:
//   • Teacher scores — enter by hand (collapsible): the Enter-by-hand grid, right in the page, saved as you type
//   • one field each for Teacher, Audience and Peer Evaluation: its QR code (show / launch / close), Get Responses,
//     who's logged in, and its data (averages, comments, peer ratings)
//   • Scores: the project's scoring grid
// "Get all responses" refreshes every open QR form at once; Auto-refresh does it every so often. Esc or ✕ closes it.
// Load AFTER app.js, presmanual.js and prescalcpad.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const btn = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", fn); return x; };
  const KINDS = [["teacher", "Teacher Scores"], ["audience", "Audience Scores"], ["peer", "Peer Evaluation"]];
  const tm = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");
  // what's folded (remembered on this computer)
  const shut = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-pcc-shut") || "[]"); } catch (e) { return []; } })());
  const saveShut = () => { try { localStorage.setItem("ggo-pcc-shut", JSON.stringify([...shut])); } catch (e) {} };
  let autoSec = 0; try { autoSec = Number(localStorage.getItem("ggo-pcc-auto")) || 0; } catch (e) {}

  // ----- layouts (⚙ Layout): how the windows are arranged, and which panel is in each (remembered on this computer)
  const PANELS = { manual: "Enter by hand", teacher: "Teacher Scores", audience: "Audience Scores", peer: "Peer Evaluation", scores: "Scores" };
  // fit: the windows fill the screen and each scrolls on its own; otherwise the page scrolls.
  // cells: each window's place as [column, row, column span, row span] in a grid of cols × rows; w / h: the movable divider(s).
  const LAYOUTS = {
    standard: { name: "Standard", tip: "Wide top, three beside each other, wide bottom — the page scrolls", fit: false, slots: 5, def: ["manual", "teacher", "audience", "peer", "scores"] },
    stack: { name: "One column", tip: "Every window full width, one below the other — the page scrolls", fit: false, slots: 5, def: ["manual", "audience", "teacher", "peer", "scores"] },
    quad: { name: "Four windows (2 × 2)", fit: true, cols: 2, rows: 2, w: true, h: true, cells: [[1, 1, 1, 1], [2, 1, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1]], def: ["manual", "audience", "teacher", "peer"] },
    mainside: { name: "Big window + 2 at the side", fit: true, cols: 2, rows: 2, w: true, h: true, cells: [[1, 1, 1, 2], [2, 1, 1, 1], [2, 2, 1, 1]], def: ["manual", "audience", "scores"] },
    topthree: { name: "Wide top + 3 below", fit: true, cols: 3, rows: 2, h: true, cells: [[1, 1, 3, 1], [1, 2, 1, 1], [2, 2, 1, 1], [3, 2, 1, 1]], def: ["manual", "teacher", "audience", "peer"] },
    three: { name: "Three side by side", fit: true, cols: 3, rows: 1, cells: [[1, 1, 1, 1], [2, 1, 1, 1], [3, 1, 1, 1]], def: ["manual", "audience", "peer"] },
    two: { name: "Two side by side", fit: true, cols: 2, rows: 1, w: true, cells: [[1, 1, 1, 1], [2, 1, 1, 1]], def: ["manual", "audience"] },
  };
  const slotCount = (L) => (L.cells ? L.cells.length : L.slots);
  let LS = (() => { try { return JSON.parse(localStorage.getItem("ggo-pcc-layout") || "null"); } catch (e) { return null; } })() || {};
  if (!LAYOUTS[LS.layout]) LS.layout = "standard";
  LS.slots = LS.slots && typeof LS.slots === "object" ? LS.slots : {};
  LS.w = Math.min(75, Math.max(25, Number(LS.w) || 50)); LS.h = Math.min(75, Math.max(25, Number(LS.h) || 50));
  const saveLS = () => { try { localStorage.setItem("ggo-pcc-layout", JSON.stringify(LS)); } catch (e) {} };
  /** The panel in each window of a layout ("" = empty). */
  function slotsOf(key) {
    const L = LAYOUTS[key], n = slotCount(L), got = Array.isArray(LS.slots[key]) ? LS.slots[key] : L.def;
    return Array.from({ length: n }, (_, i) => (PANELS[got[i]] ? got[i] : got[i] === "" ? "" : L.def[i] || ""));
  }

  let C = null; // the open console: { tool, projectId, container, el, editor, fields: {kind: body}, shown: {kind: setId}, timer, busy }

  const project = () => C && ScoringModule.getPresentationProject(C.tool.id, C.projectId);
  const setsOf = (kind) => ScoringModule.presentationDataSets(C.tool.id, C.projectId, kind);
  /** The data set a field shows: the one picked here, else one with its QR code open, else the one in use, else the newest. */
  function shownSet(kind) {
    const sets = setsOf(kind);
    const picked = sets.find((s) => s.id === C.shown[kind]);
    if (picked) return picked;
    const open = sets.filter((s) => s.token);
    return open[open.length - 1] || ScoringModule.presentationSelectedSet(C.tool.id, C.projectId, kind) || sets[sets.length - 1] || null;
  }
  /** After new answers: the kind's scores go into the grid again (when the grid uses this kind's data sets). */
  function reloadGrid(kind) {
    const p = project();
    if (ScoringModule.presentationSelectedSet(C.tool.id, C.projectId, kind) || ScoringModule.presDataMode(p, kind).type !== "standard") ScoringModule.presLoadDataSet(C.tool.id, C.projectId, kind);
  }
  const redrawMain = () => { if (C && C.container && C.container.isConnected) renderScoringToolView(C.tool, C.container); };
  const typingIn = (box) => { const a = document.activeElement; return !!(a && box && box.contains(a) && a.matches("input, textarea, select")); };

  // ---------------------------------------------------------------- open / close
  function open(tool, projectId, container) {
    if (C) close();
    C = { tool, projectId, container, el: null, editor: null, fields: {}, shown: {}, timer: 0, busy: false };
    const el = mk("div", "pcc"); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Presentation Console");
    C.el = el;
    document.body.appendChild(el);
    document.documentElement.classList.add("pcc-open");
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("ggo-pres-manual-saved", onManualSaved);
    draw();
    setAuto(autoSec);
  }
  function close() {
    if (!C) return;
    try { if (C.editor) C.editor.flush(); } catch (e) {}
    clearInterval(C.timer);
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("ggo-pres-manual-saved", onManualSaved);
    C.el.remove();
    document.documentElement.classList.remove("pcc-open");
    const was = C; C = null;
    if (was.container && was.container.isConnected) renderScoringToolView(was.tool, was.container);
  }
  function onKey(e) {
    if (e.key !== "Escape" || !C) return;
    if (document.querySelector(".ov, .modal:not([hidden])")) return; // another box is open on top
    const lp = C.el.querySelector(".pcc-laypanel"); if (lp) { e.preventDefault(); lp.remove(); return; }
    const a = document.activeElement;
    if (a && a.matches("input, textarea, select")) { a.blur(); return; } // first Esc leaves the box
    e.preventDefault(); close();
  }
  function onManualSaved() { if (C) drawField("teacher"); }

  // ---------------------------------------------------------------- the whole console
  function draw() {
    const p = project();
    if (!p) { close(); return; }
    if (C.editor) { try { C.editor.flush(); } catch (e) {} C.editor = null; }
    const lp = C.el.querySelector(".pcc-laypanel");
    C.el.textContent = "";
    // ----- top bar
    const bar = mk("div", "pcc-bar");
    bar.appendChild(mk("span", "pcc-title", "🖥 Console"));
    const cfg = ScoringModule.getPresentationConfig ? ScoringModule.getPresentationConfig(C.tool.id) : null;
    const projects = (cfg && cfg.projects) || ScoringModule.presentationProjects(C.tool.id) || [];
    const pick = mk("select", "pcc-project"); pick.setAttribute("aria-label", "Project");
    projects.forEach((x) => { const o = mk("option", "", x.name); o.value = x.id; pick.appendChild(o); });
    pick.value = C.projectId;
    pick.addEventListener("change", () => { C.projectId = pick.value; C.shown = {}; try { presentationToolProject.set(C.tool.id, C.projectId); } catch (e) {} draw(); redrawMain(); });
    bar.appendChild(pick);
    const status = mk("span", "pcc-status", "");
    C.status = status;
    const all = btn("⟳ Get all responses", () => getAll(false), "btn btn-primary btn-small", "Copies the answers from every open QR code of this project");
    const auto = mk("select", "pcc-auto"); auto.title = "Get all responses by itself every so often";
    [[0, "Auto-refresh: Off"], [15, "Auto-refresh: 15 s"], [30, "Auto-refresh: 30 s"], [60, "Auto-refresh: 1 min"]].forEach(([v, l]) => { const o = mk("option", "", l); o.value = String(v); auto.appendChild(o); });
    auto.value = String(autoSec);
    auto.addEventListener("change", () => setAuto(Number(auto.value)));
    const x = btn("✕ Close", close, "btn btn-ghost btn-small pcc-close", "Back to the project (Esc)");
    const lay = btn("⚙ Layout", () => layoutPanel(), "btn btn-ghost btn-small pcc-laybtn", "Arrange the windows: quadrants, side by side… and choose what goes in each");
    bar.append(all, auto, status, lay, x);
    C.el.appendChild(bar);

    const L = LAYOUTS[LS.layout], slots = slotsOf(LS.layout);
    const body = mk("div", `pcc-body pcc-l-${LS.layout}${L.fit ? " pcc-fit" : ""}`);
    C.el.appendChild(body);
    C.body = body;
    C.fields = {}; C.scoresBox = null;
    const fit = !!L.fit;
    // each panel: Enter by hand, a field per kind (Teacher / Audience / Peer), Scores
    const panel = (k) => {
      if (k === "manual") return section("manual", "Teacher scores — enter by hand", "pcc-sec-manual", (box) => buildManual(box), fit);
      if (k === "scores") return section("scores", "Scores", "pcc-sec-scores", (box) => { C.scoresBox = box; }, fit);
      const label = KINDS.find((x) => x[0] === k)[1];
      return section(`f-${k}`, label, `pcc-field pres-qf pres-qf-${k}`, (box) => { C.fields[k] = box; }, fit);
    };
    if (fit) {
      // the windows fill the screen; each scrolls on its own
      const ws = L.w ? `${LS.w}fr ${100 - LS.w}fr` : `repeat(${L.cols}, 1fr)`;
      body.style.gridTemplateColumns = L.cols === 2 ? ws : `repeat(${L.cols}, minmax(0, 1fr))`;
      body.style.gridTemplateRows = L.rows === 2 ? (L.h ? `${LS.h}fr ${100 - LS.h}fr` : "1fr 1fr") : "1fr";
      L.cells.forEach(([c, r, cs, rs], i) => {
        const tile = slots[i] ? panel(slots[i]) : mk("div", "pcc-sec pcc-emptytile", "Empty — choose what goes here in ⚙ Layout");
        tile.classList.add("pcc-tile");
        tile.style.gridColumn = `${c} / span ${cs}`; tile.style.gridRow = `${r} / span ${rs}`;
        body.appendChild(tile);
      });
    } else if (LS.layout === "standard") {
      // wide top, the middle three side by side, wide bottom
      const [top, m1, m2, m3, bottom] = slots;
      if (top) body.appendChild(panel(top));
      const mids = [m1, m2, m3].filter(Boolean);
      if (mids.length) { const grid = mk("div", "pcc-fields"); mids.forEach((k) => grid.appendChild(panel(k))); body.appendChild(grid); }
      if (bottom) body.appendChild(panel(bottom));
    } else slots.filter(Boolean).forEach((k) => body.appendChild(panel(k)));
    KINDS.forEach(([kind]) => drawField(kind));
    drawScores();
    if (lp) C.el.appendChild(lp);
  }

  // ---------------------------------------------------------------- ⚙ Layout
  /** Choose the arrangement, what goes in each window, and (for windows that fill the screen) where the dividers are. */
  function layoutPanel() {
    const old = C.el.querySelector(".pcc-laypanel");
    if (old) { old.remove(); return; }
    const pnl = mk("div", "pcc-laypanel"); pnl.setAttribute("role", "dialog"); pnl.setAttribute("aria-label", "Layout");
    const paint = () => {
      pnl.textContent = "";
      const head = mk("div", "pcc-layhead");
      head.append(mk("strong", "", "⚙ Layout"), btn("Done", () => pnl.remove(), "btn btn-primary btn-small"));
      pnl.appendChild(head);
      // the arrangements
      pnl.appendChild(mk("div", "pcc-laylab", "Arrangement"));
      const choices = mk("div", "pcc-laychoices");
      Object.entries(LAYOUTS).forEach(([k, L]) => {
        const c = mk("button", `pcc-laychoice${k === LS.layout ? " on" : ""}`); c.type = "button"; c.title = L.tip || (L.fit ? "The windows fill the screen; each scrolls on its own" : "");
        c.append(mini(k, false), mk("span", "", L.name));
        c.addEventListener("click", () => { LS.layout = k; saveLS(); draw(); paint(); keep(); });
        choices.appendChild(c);
      });
      pnl.appendChild(choices);
      // what goes in each window
      pnl.appendChild(mk("div", "pcc-laylab", "What goes in each window"));
      pnl.appendChild(mini(LS.layout, true));
      pnl.appendChild(mk("p", "hint", "Choosing a panel that is already in another window swaps the two. A panel in no window is hidden."));
      // dividers
      const L = LAYOUTS[LS.layout];
      const slider = (label, key) => {
        const r = mk("label", "pcc-layslider"); const inp = mk("input"); inp.type = "range"; inp.min = "25"; inp.max = "75"; inp.step = "5"; inp.value = String(LS[key]);
        const v = mk("span", "", `${LS[key]}%`);
        inp.addEventListener("input", () => { LS[key] = Number(inp.value); v.textContent = `${inp.value}%`; saveLS(); applyFit(); });
        r.append(mk("span", "", label), inp, v); return r;
      };
      if (L.fit && (L.w || L.h)) {
        pnl.appendChild(mk("div", "pcc-laylab", "Sizes"));
        if (L.w) pnl.appendChild(slider("Left side width", "w"));
        if (L.h) pnl.appendChild(slider("Top row height", "h"));
      }
      pnl.appendChild(btn("Reset this arrangement", () => { delete LS.slots[LS.layout]; LS.w = 50; LS.h = 50; saveLS(); draw(); paint(); keep(); }, "btn btn-ghost btn-small"));
    };
    // a small picture of a layout; with pick = true, each window has a list to choose its panel
    function mini(key, pick) {
      const L = LAYOUTS[key], slots = slotsOf(key);
      const g = mk("div", `pcc-mini${pick ? " big" : ""}`);
      const cells = L.cells || (key === "standard" ? [[1, 1, 3, 1], [1, 2, 1, 1], [2, 2, 1, 1], [3, 2, 1, 1], [1, 3, 3, 1]] : [[1, 1, 1, 1], [1, 2, 1, 1], [1, 3, 1, 1], [1, 4, 1, 1], [1, 5, 1, 1]]);
      const cols = L.cols || (key === "standard" ? 3 : 1), rows = L.rows || (key === "standard" ? 3 : 5);
      g.style.gridTemplateColumns = `repeat(${cols}, 1fr)`; g.style.gridTemplateRows = `repeat(${rows}, ${pick ? "minmax(38px, auto)" : "1fr"})`;
      cells.forEach(([c, r, cs, rs], i) => {
        const cell = mk("div", "pcc-minicell"); cell.style.gridColumn = `${c} / span ${cs}`; cell.style.gridRow = `${r} / span ${rs}`;
        if (pick) {
          const sel = mk("select"); sel.setAttribute("aria-label", `Window ${i + 1}`);
          [["", "— Empty —"], ...Object.entries(PANELS)].forEach(([v, l]) => { const o = mk("option", "", l); o.value = v; sel.appendChild(o); });
          sel.value = slots[i] || "";
          sel.addEventListener("change", () => {
            const cur = slotsOf(key), v = sel.value, j = cur.indexOf(v);
            if (v && j >= 0 && j !== i) cur[j] = cur[i]; // already in another window: swap
            cur[i] = v; LS.slots[key] = cur; saveLS(); draw(); paint(); keep();
          });
          cell.appendChild(sel);
        } else if (slots[i]) cell.classList.add(`pcc-mini-${slots[i]}`);
        g.appendChild(cell);
      });
      return g;
    }
    const keep = () => { if (!pnl.isConnected) C.el.appendChild(pnl); };
    paint();
    C.el.appendChild(pnl);
  }
  /** A divider moved: just the sizes change (nothing is rebuilt). */
  function applyFit() {
    const L = LAYOUTS[LS.layout];
    if (!C || !L.fit || !C.body) return;
    if (L.cols === 2 && L.w) C.body.style.gridTemplateColumns = `${LS.w}fr ${100 - LS.w}fr`;
    if (L.rows === 2 && L.h) C.body.style.gridTemplateRows = `${LS.h}fr ${100 - LS.h}fr`;
  }

  /** A collapsible block with a heading (folded state remembered). */
  function section(key, title, cls, fill, fixed) {
    const sec = mk("section", `pcc-sec ${cls}${shut.has(key) && !fixed ? " shut" : ""}`);
    const head = mk("button", "pcc-sechead"); head.type = "button";
    const chev = mk("span", "pcc-chev", "");
    const t = mk("span", "pcc-sectitle", title);
    const extra = mk("span", "pcc-secextra", "");
    head.append(chev, t, extra);
    const box = mk("div", "pcc-secbody");
    const paint = () => { const s = sec.classList.contains("shut"); chev.textContent = fixed ? "" : s ? "▸" : "▾"; head.setAttribute("aria-expanded", String(!s)); };
    if (fixed) { head.disabled = true; head.classList.add("fixed"); } // a window that fills its place doesn't fold
    head.addEventListener("click", () => { if (fixed) return; sec.classList.toggle("shut"); if (sec.classList.contains("shut")) shut.add(key); else shut.delete(key); saveShut(); paint(); });
    paint();
    sec.append(head, box);
    sec._extra = extra;
    fill(box, sec);
    return sec;
  }

  // ---------------------------------------------------------------- 1. enter by hand
  function buildManual(box) {
    const p = project();
    const sets = setsOf("teacher");
    const top = mk("div", "pcc-row");
    if (!sets.length) {
      top.append(mk("span", "hint", "There's no Teacher data set yet. "), btn("＋ New Teacher data set", () => {
        try { PresentationFormsModule.addSet(C.tool.id, C.projectId, "teacher"); presFormsSave(); } catch (err) { alert(err.message); return; }
        draw(); redrawMain();
      }, "btn btn-primary btn-small"));
      box.appendChild(top); return;
    }
    const cur = sets.find((s) => s.id === C.manualSet) || ScoringModule.presentationSelectedSet(C.tool.id, C.projectId, "teacher") || sets[sets.length - 1];
    C.manualSet = cur.id;
    if (sets.length > 1) {
      const sel = mk("select"); sel.setAttribute("aria-label", "Teacher data set");
      sets.forEach((s) => { const o = mk("option", "", s.name); o.value = s.id; sel.appendChild(o); });
      sel.value = cur.id;
      sel.addEventListener("change", () => { if (C.editor) C.editor.flush(); C.manualSet = sel.value; draw(); });
      top.append(mk("span", "pcc-lab", "Data set"), sel);
      box.appendChild(top);
    }
    const host = mk("div", "pcc-manual");
    box.appendChild(host);
    C.editor = window.PresManual ? PresManual.inline(host, C.tool, p, cur, C.container) : null;
    if (!C.editor) host.appendChild(mk("p", "hint", 'Teacher scores need at least one Active Teacher Rubric (3 Rubrics) and groups (2 Student Groups).'));
  }

  // ---------------------------------------------------------------- 2. a field: Teacher / Audience / Peer
  function drawField(kind) {
    const box = C && C.fields[kind];
    if (!box) return;
    if (typingIn(box)) return; // not while a box in it is being used
    const p = project();
    box.textContent = "";
    const sec = box.parentElement;
    const sets = setsOf(kind);
    const set = shownSet(kind);
    if (sec && sec._extra) sec._extra.textContent = set ? `${set.token ? "● QR open" : "QR closed"} · ${set.respondentCount || 0} response(s)` : "no data set";
    if (sec) sec.classList.toggle("pcc-live", !!(set && set.token));
    if (!set) {
      box.appendChild(mk("p", "hint", `No ${kind === "peer" ? "Peer Evaluation" : kind === "teacher" ? "Teacher" : "Audience"} data set yet.`));
      box.appendChild(btn("＋ New data set", () => { try { PresentationFormsModule.addSet(C.tool.id, C.projectId, kind); presFormsSave(); } catch (err) { alert(err.message); return; } drawField(kind); redrawMain(); }, "btn btn-primary btn-small"));
      return;
    }
    // which data set, and its state
    const row = mk("div", "pcc-row");
    if (sets.length > 1) {
      const sel = mk("select"); sel.setAttribute("aria-label", "Data set shown");
      const inUse = ScoringModule.presentationSelectedSet(C.tool.id, C.projectId, kind);
      sets.forEach((s) => { const o = mk("option", "", `${s.name}${s.token ? " — QR open" : ""}${inUse && inUse.id === s.id ? " — in use" : ""}`); o.value = s.id; sel.appendChild(o); });
      sel.value = set.id;
      sel.addEventListener("change", () => { C.shown[kind] = sel.value; drawField(kind); });
      row.append(sel);
    } else row.append(mk("strong", "", set.name));
    const inUse = ScoringModule.presentationSelectedSet(C.tool.id, C.projectId, kind);
    const facts = [set.token ? "● QR open" : "QR closed", `${set.respondentCount || 0} response(s)`];
    if (set.syncedAt) facts.push(`updated ${tm(set.syncedAt)}`);
    if (inUse && inUse.id === set.id) facts.push("in use");
    else if (ScoringModule.presSetCounts && ScoringModule.presDataMode(p, kind).type !== "standard" && ScoringModule.presSetCounts(set)) facts.push("counts");
    row.appendChild(mk("span", `pcc-facts${set.token ? " live" : ""}`, facts.join(" · ")));
    box.appendChild(row);
    // the buttons
    const msg = mk("p", "pcc-msg", C.msgs && C.msgs[kind] || "");
    const say = (t) => { (C.msgs = C.msgs || {})[kind] = t; msg.textContent = t; };
    const acts = mk("div", "pcc-row pcc-acts");
    const run = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { say(err.message); } b.disabled = false; };
    if (set.token) {
      acts.appendChild(btn("Show QR Code", () => openQr(kind, set), "btn btn-primary btn-small"));
      acts.appendChild(btn("Get Responses", run(async () => { say("Getting responses…"); const t = await getOne(kind, set); say(t); drawField(kind); drawScores(); redrawMain(); }), "btn btn-primary btn-small", "Copies the answers sent so far into this data set"));
      acts.appendChild(btn("Close QR Code", run(async () => {
        if (!confirm("Close this QR code? People can no longer answer. Its answers are copied in first (Get Responses), then the answers on the server are deleted. The data set stays.")) return;
        try { await getOne(kind, set); } catch (e) { /* closing anyway was asked for */ }
        await PresentationFormsModule.close(C.tool.id, C.projectId, set.id);
        presFormsSave(); say(`"${set.name}": QR code closed. The data set is kept.`); drawField(kind); drawScores(); redrawMain();
      }), "btn btn-ghost btn-small pcc-danger"));
    } else {
      acts.appendChild(btn("Launch New QR Code", run(async () => {
        if ((set.respondentCount || 0) > 0 && !confirm(`"${set.name}" already holds ${set.respondentCount} response(s). A new QR code starts with no answers, and Get Responses will replace this data set's answers with the new form's. Launch anyway?`)) return;
        let minutes = 0;
        if (kind === "peer") { try { minutes = Number(localStorage.getItem(`ggo-pres-timer-${kind}`)) || 0; } catch (e) {} }
        else minutes = Number(set.timeLimit) || 0;
        const made = await PresentationFormsModule.launch(C.tool.id, C.projectId, set.id, minutes);
        presFormsSave();
        say(`"${set.name}" is open${kind === "teacher" ? "" : ` for ${made.count} student(s)`}.`);
        openQr(kind, set); drawField(kind); redrawMain();
      }), "btn btn-primary btn-small"));
    }
    if (kind === "teacher") acts.appendChild(btn("Enter by hand ↑", () => { const m = C.el.querySelector(".pcc-sec-manual"); if (m) { m.classList.remove("shut"); shut.delete("manual"); saveShut(); m.scrollIntoView({ behavior: "smooth", block: "start" }); } }, "btn btn-ghost btn-small", "The Enter-by-hand grid at the top of the Console"));
    box.append(acts, msg);
    // who's logged in (Audience / Peer, while the QR code is open)
    if (set.token && kind !== "teacher" && typeof buildPresLoginsPanel === "function") box.appendChild(buildPresLoginsPanel(C.tool, p, set));
    // the data
    try { const d = buildScoreSheetDetails(C.tool, p, set); d.classList.add("pcc-data"); box.appendChild(d); }
    catch (err) { box.appendChild(mk("p", "hint", `Couldn't show the data: ${err.message}`)); }
  }

  function openQr(kind, set) {
    window.open(`presqr.html?k=${kind}&u=${encodeURIComponent(PresentationFormsModule.urlFor(set.token) + (window.QRStyles ? QRStyles.query(set.style) : ""))}${typeof qrCourseQuery === "function" ? qrCourseQuery() : ""}`, "ggo-pres-qr", "width=480,height=620");
  }

  /** Copies one data set's answers in; returns a sentence about it. */
  async function getOne(kind, set) {
    const r = await PresentationFormsModule.sync(C.tool.id, C.projectId, set.id);
    reloadGrid(kind);
    presFormsSave();
    return kind === "teacher" ? `"${set.name}": ${r.responses} teacher response(s).${r.note}` : `"${set.name}": ${r.responses} of ${r.expected} have answered.${r.note}`;
  }
  /** Every open QR code of the project, then the fields and scores again. */
  async function getAll(quiet) {
    if (!C || C.busy) return;
    C.busy = true;
    const open = KINDS.flatMap(([kind]) => setsOf(kind).filter((s) => s.token).map((s) => [kind, s]));
    if (!quiet) C.status.textContent = open.length ? "Getting responses…" : "No QR code is open.";
    let n = 0, bad = "";
    for (const [kind, s] of open) { try { await getOne(kind, s); n++; } catch (e) { bad = e.message; } }
    C.busy = false;
    if (!C) return;
    if (open.length) C.status.textContent = bad ? `Couldn't get everything: ${bad}` : `Got responses from ${n} QR code${n === 1 ? "" : "s"} · ${tm(new Date().toISOString())}`;
    KINDS.forEach(([kind]) => drawField(kind));
    drawScores();
    redrawMain();
  }
  function setAuto(sec) {
    autoSec = sec; try { localStorage.setItem("ggo-pcc-auto", String(sec)); } catch (e) {}
    if (!C) return;
    clearInterval(C.timer); C.timer = 0;
    if (sec > 0) C.timer = setInterval(() => { if (C && !document.hidden) getAll(true); }, sec * 1000);
  }

  // ---------------------------------------------------------------- 3. scores
  function drawScores() {
    const box = C && C.scoresBox;
    if (!box || typingIn(box)) return;
    box.textContent = "";
    try {
      const built = buildPresentationScoresPage(C.tool, project(), C.container);
      // one section called "Scores": its contents only (the window already says Scores)
      const only = built.children.length === 1 && built.firstElementChild.classList.contains("pres-section") ? built.firstElementChild : null;
      const ob = only && only.querySelector(":scope > .pres-section-body");
      if (ob) { while (ob.firstChild) box.appendChild(ob.firstChild); } else box.appendChild(built);
    }
    catch (err) { box.appendChild(mk("p", "hint", `Couldn't show the scores: ${err.message}`)); }
  }

  window.PresConsole = { open, close, isOpen: () => !!C };
})();
