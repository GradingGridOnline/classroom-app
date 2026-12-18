// ===== Console: a full-screen view for running a class activity (Presentation Calc projects, Quizzes) =====
// It covers the whole screen (the Index too). A bar on top: a picker (which project / quiz), "Get all responses",
// Auto-refresh, ⚙ Layout and ✕ Close (Esc). Below it, windows ("panels") arranged by the chosen layout:
//   Standard / One column (the page scrolls; each window folds) or windows that fill the screen and scroll on their own
//   (2 × 2, Big + 2 at the side, Wide top + 3 below, Three / Two side by side), with a list in each window to choose
//   what it shows and sliders for the dividers. Layout, folds and auto-refresh are remembered per console on this computer.
// GGOConsole.open(spec) — spec:
//   id: "pcc" | "qcc" …        storage prefix (ggo-<id>-layout, -shut, -auto)
//   label: "Presentation Console"
//   panels: [[key, label, cls]] every panel, in order (label: its window title and its name in ⚙ Layout)
//   defaults: { layoutKey: [panel keys] } what goes in each window by default
//   stable: [keys]             panels not rebuilt by redrawAll (e.g. a grid being typed into)
//   picker(): { label, options: [[value, text]], value, onChange(v) } | null
//   fill(key, box, sec)        draws a panel's contents into box; sec.setExtra(text) sets the grey text on its title bar
//   beforeDraw()               called before everything is rebuilt and before closing (save what's being typed)
//   getAll(quiet) → text       "Get all responses" (also Auto-refresh); its sentence goes in the bar
//   getAllTitle, onClose(), bodyClass (extra classes on the windows' area, for their styles)
// Returns an api: { redraw(key), redrawAll(), status(text), close(), isOpen(), draw() }.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const btn = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", fn); return x; };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const typingIn = (box) => { const a = document.activeElement; return !!(a && box && box.contains(a) && a.matches("input, textarea, select")); };

  // fit: the windows fill the screen and each scrolls on its own; otherwise the page scrolls.
  // cells: each window's place as [column, row, column span, row span] in a grid of cols × rows; w / h: the movable divider(s).
  const LAYOUTS = {
    standard: { name: "Standard", tip: "Wide top, three beside each other, wide bottom — the page scrolls", fit: false, slots: 5 },
    stack: { name: "One column", tip: "Every window full width, one below the other — the page scrolls", fit: false, slots: 5 },
    quad: { name: "Four windows (2 × 2)", fit: true, cols: 2, rows: 2, w: true, h: true, cells: [[1, 1, 1, 1], [2, 1, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1]] },
    mainside: { name: "Big window + 2 at the side", fit: true, cols: 2, rows: 2, w: true, h: true, cells: [[1, 1, 1, 2], [2, 1, 1, 1], [2, 2, 1, 1]] },
    topthree: { name: "Wide top + 3 below", fit: true, cols: 3, rows: 2, h: true, cells: [[1, 1, 3, 1], [1, 2, 1, 1], [2, 2, 1, 1], [3, 2, 1, 1]] },
    three: { name: "Three side by side", fit: true, cols: 3, rows: 1, cells: [[1, 1, 1, 1], [2, 1, 1, 1], [3, 1, 1, 1]] },
    two: { name: "Two side by side", fit: true, cols: 2, rows: 1, w: true, cells: [[1, 1, 1, 1], [2, 1, 1, 1]] },
  };
  const slotCount = (L) => (L.cells ? L.cells.length : L.slots);

  let C = null; // the open console

  function open(spec) {
    if (C) close();
    const id = spec.id;
    const LS = load(`ggo-${id}-layout`, {}) || {};
    if (!LAYOUTS[LS.layout]) LS.layout = "standard";
    LS.slots = LS.slots && typeof LS.slots === "object" ? LS.slots : {};
    LS.w = Math.min(75, Math.max(25, Number(LS.w) || 50)); LS.h = Math.min(75, Math.max(25, Number(LS.h) || 50));
    C = { spec, LS, shut: new Set(load(`ggo-${id}-shut`, [])), auto: Number(load(`ggo-${id}-auto`, 0)) || 0, el: null, boxes: {}, timer: 0, busy: false };
    const el = mk("div", "pcc"); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", spec.label || "Console");
    C.el = el;
    document.body.appendChild(el);
    document.documentElement.classList.add("pcc-open");
    document.addEventListener("keydown", onKey, true);
    draw();
    setAuto(C.auto);
    return api;
  }
  function close() {
    if (!C) return;
    const was = C; C = null;
    try { if (was.spec.beforeDraw) was.spec.beforeDraw(); } catch (e) {}
    clearInterval(was.timer);
    document.removeEventListener("keydown", onKey, true);
    was.el.remove();
    document.documentElement.classList.remove("pcc-open");
    try { if (was.spec.onClose) was.spec.onClose(); } catch (e) {}
  }
  function onKey(e) {
    if (e.key !== "Escape" || !C) return;
    if (document.querySelector(".ov, .modal:not([hidden])")) return; // another box is open on top
    const lp = C.el.querySelector(".pcc-laypanel"); if (lp) { e.preventDefault(); lp.remove(); return; }
    const a = document.activeElement;
    if (a && a.matches("input, textarea, select")) { a.blur(); return; } // first Esc leaves the box
    e.preventDefault(); close();
  }
  const saveLS = () => store(`ggo-${C.spec.id}-layout`, C.LS);
  const panelKeys = () => C.spec.panels.map((p) => p[0]);
  /** The panel in each window of a layout ("" = empty). */
  function slotsOf(key) {
    const L = LAYOUTS[key], n = slotCount(L), def = (C.spec.defaults && C.spec.defaults[key]) || panelKeys(), keys = panelKeys();
    const got = Array.isArray(C.LS.slots[key]) ? C.LS.slots[key] : def;
    return Array.from({ length: n }, (_, i) => (keys.includes(got[i]) ? got[i] : got[i] === "" ? "" : def[i] || ""));
  }

  // ---------------------------------------------------------------- the whole console
  function draw() {
    if (!C) return;
    try { if (C.spec.beforeDraw) C.spec.beforeDraw(); } catch (e) {}
    const lp = C.el.querySelector(".pcc-laypanel");
    C.el.textContent = "";
    C.boxes = {};
    // ----- top bar
    const bar = mk("div", "pcc-bar");
    bar.appendChild(mk("span", "pcc-title", "🖥 Console"));
    const pk = C.spec.picker ? C.spec.picker() : null;
    if (pk && pk.options.length) {
      const pick = mk("select", "pcc-project"); pick.setAttribute("aria-label", pk.label || "Show");
      pk.options.forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; pick.appendChild(o); });
      pick.value = pk.value;
      pick.addEventListener("change", () => pk.onChange(pick.value));
      bar.appendChild(pick);
    }
    const status = mk("span", "pcc-status", C.statusText || "");
    C.status = status;
    if (C.spec.getAll) {
      bar.appendChild(btn("⟳ Get all responses", () => getAll(false), "btn btn-primary btn-small", C.spec.getAllTitle || "Copies the answers from every open QR code"));
      const auto = mk("select", "pcc-auto"); auto.title = "Get all responses by itself every so often";
      [[0, "Auto-refresh: Off"], [15, "Auto-refresh: 15 s"], [30, "Auto-refresh: 30 s"], [60, "Auto-refresh: 1 min"]].forEach(([v, l]) => { const o = mk("option", "", l); o.value = String(v); auto.appendChild(o); });
      auto.value = String(C.auto);
      auto.addEventListener("change", () => setAuto(Number(auto.value)));
      bar.appendChild(auto);
    }
    const x = btn("✕ Close", close, "btn btn-ghost btn-small pcc-close", "Back (Esc)");
    const lay = btn("⚙ Layout", () => layoutPanel(), "btn btn-ghost btn-small pcc-laybtn", "Arrange the windows: quadrants, side by side… and choose what goes in each");
    bar.append(status, lay, x);
    C.el.appendChild(bar);

    const L = LAYOUTS[C.LS.layout], slots = slotsOf(C.LS.layout);
    const body = mk("div", `pcc-body pcc-l-${C.LS.layout}${L.fit ? " pcc-fit" : ""}${C.spec.bodyClass ? " " + C.spec.bodyClass : ""}`);
    C.el.appendChild(body);
    C.body = body;
    const fit = !!L.fit;
    const panel = (k) => { const p = C.spec.panels.find((x) => x[0] === k); return section(k, p[1], p[2] || "", fit); };
    if (fit) {
      // the windows fill the screen; each scrolls on its own
      body.style.gridTemplateColumns = L.cols === 2 && L.w ? `${C.LS.w}fr ${100 - C.LS.w}fr` : `repeat(${L.cols}, minmax(0, 1fr))`;
      body.style.gridTemplateRows = L.rows === 2 ? (L.h ? `${C.LS.h}fr ${100 - C.LS.h}fr` : "1fr 1fr") : "1fr";
      L.cells.forEach(([c, r, cs, rs], i) => {
        const tile = slots[i] ? panel(slots[i]) : mk("div", "pcc-sec pcc-emptytile", "Empty — choose what goes here in ⚙ Layout");
        tile.classList.add("pcc-tile");
        tile.style.gridColumn = `${c} / span ${cs}`; tile.style.gridRow = `${r} / span ${rs}`;
        body.appendChild(tile);
      });
    } else if (C.LS.layout === "standard") {
      // wide top, the middle three side by side, wide bottom
      const [top, m1, m2, m3, bottom] = slots;
      if (top) body.appendChild(panel(top));
      const mids = [m1, m2, m3].filter(Boolean);
      if (mids.length) { const grid = mk("div", "pcc-fields"); mids.forEach((k) => grid.appendChild(panel(k))); body.appendChild(grid); }
      if (bottom) body.appendChild(panel(bottom));
    } else slots.filter(Boolean).forEach((k) => body.appendChild(panel(k)));
    Object.keys(C.boxes).forEach((k) => fill(k));
    if (lp) C.el.appendChild(lp);
  }

  /** A window with a title bar (folds in the scrolling layouts; the fold is remembered). */
  function section(key, title, cls, fixed) {
    const sec = mk("section", `pcc-sec pcc-p-${key} ${cls}${C.shut.has(key) && !fixed ? " shut" : ""}`);
    const head = mk("button", "pcc-sechead"); head.type = "button";
    const chev = mk("span", "pcc-chev", "");
    const t = mk("span", "pcc-sectitle", title);
    const extra = mk("span", "pcc-secextra", "");
    head.append(chev, t, extra);
    const box = mk("div", "pcc-secbody");
    const paint = () => { const s = sec.classList.contains("shut"); chev.textContent = fixed ? "" : s ? "▸" : "▾"; head.setAttribute("aria-expanded", String(!s)); };
    if (fixed) { head.disabled = true; head.classList.add("fixed"); } // a window that fills its place doesn't fold
    head.addEventListener("click", () => {
      if (fixed) return;
      sec.classList.toggle("shut");
      if (sec.classList.contains("shut")) C.shut.add(key); else C.shut.delete(key);
      store(`ggo-${C.spec.id}-shut`, [...C.shut]); paint();
    });
    paint();
    sec.append(head, box);
    sec.setExtra = (text) => { extra.textContent = text || ""; };
    sec.setLive = (on) => sec.classList.toggle("pcc-live", !!on);
    C.boxes[key] = { box, sec };
    return sec;
  }
  function fill(key) {
    const p = C && C.boxes[key];
    if (!p) return;
    p.box.textContent = "";
    try { C.spec.fill(key, p.box, p.sec); } catch (err) { p.box.appendChild(mk("p", "hint", `Couldn't show this: ${err.message}`)); }
  }
  /** One window again (not while one of its boxes is being typed in). */
  function redraw(key) { const p = C && C.boxes[key]; if (!p || typingIn(p.box)) return; fill(key); }
  /** Every window again, except the "stable" ones. */
  function redrawAll() { if (!C) return; Object.keys(C.boxes).forEach((k) => { if (!(C.spec.stable || []).includes(k)) redraw(k); }); }

  // ---------------------------------------------------------------- Get all responses / Auto-refresh
  async function getAll(quiet) {
    if (!C || C.busy || !C.spec.getAll) return;
    C.busy = true;
    if (!quiet) status("Getting responses…");
    let text = "";
    try { text = await C.spec.getAll(quiet); } catch (e) { text = `Couldn't get everything: ${e.message}`; }
    if (!C) return;
    C.busy = false;
    if (text) status(text);
    redrawAll();
  }
  function setAuto(sec) {
    if (!C) return;
    C.auto = sec; store(`ggo-${C.spec.id}-auto`, sec);
    clearInterval(C.timer); C.timer = 0;
    if (sec > 0) C.timer = setInterval(() => { if (C && !document.hidden) getAll(true); }, sec * 1000);
  }
  function status(text) { if (!C) return; C.statusText = text; if (C.status) C.status.textContent = text; }

  // ---------------------------------------------------------------- ⚙ Layout
  /** Choose the arrangement, what goes in each window, and (for windows that fill the screen) where the dividers are. */
  function layoutPanel() {
    const old = C.el.querySelector(".pcc-laypanel");
    if (old) { old.remove(); return; }
    const pnl = mk("div", "pcc-laypanel"); pnl.setAttribute("role", "dialog"); pnl.setAttribute("aria-label", "Layout");
    const keep = () => { if (C && !pnl.isConnected) C.el.appendChild(pnl); };
    const paint = () => {
      const LS = C.LS;
      pnl.textContent = "";
      const head = mk("div", "pcc-layhead");
      head.append(mk("strong", "", "⚙ Layout"), btn("Done", () => pnl.remove(), "btn btn-primary btn-small"));
      pnl.appendChild(head);
      pnl.appendChild(mk("div", "pcc-laylab", "Arrangement"));
      const choices = mk("div", "pcc-laychoices");
      Object.entries(LAYOUTS).forEach(([k, L]) => {
        const c = mk("button", `pcc-laychoice${k === LS.layout ? " on" : ""}`); c.type = "button"; c.title = L.tip || (L.fit ? "The windows fill the screen; each scrolls on its own" : "");
        c.append(mini(k, false), mk("span", "", L.name));
        c.addEventListener("click", () => { LS.layout = k; saveLS(); draw(); paint(); keep(); });
        choices.appendChild(c);
      });
      pnl.appendChild(choices);
      pnl.appendChild(mk("div", "pcc-laylab", "What goes in each window"));
      pnl.appendChild(mini(LS.layout, true));
      pnl.appendChild(mk("p", "hint", "Choosing a panel that is already in another window swaps the two. A panel in no window is hidden."));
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
          [["", "— Empty —"], ...C.spec.panels.map((p) => [p[0], p[1]])].forEach(([v, l]) => { const o = mk("option", "", l); o.value = v; sel.appendChild(o); });
          sel.value = slots[i] || "";
          sel.addEventListener("change", () => {
            const cur = slotsOf(key), v = sel.value, j = cur.indexOf(v);
            if (v && j >= 0 && j !== i) cur[j] = cur[i]; // already in another window: swap
            cur[i] = v; C.LS.slots[key] = cur; saveLS(); draw(); paint(); keep();
          });
          cell.appendChild(sel);
        } else if (slots[i]) cell.classList.add(`pcc-mini-${slots[i]}`);
        g.appendChild(cell);
      });
      return g;
    }
    paint();
    C.el.appendChild(pnl);
  }
  /** A divider moved: just the sizes change (nothing is rebuilt). */
  function applyFit() {
    const L = LAYOUTS[C.LS.layout];
    if (!C || !L.fit || !C.body) return;
    if (L.cols === 2 && L.w) C.body.style.gridTemplateColumns = `${C.LS.w}fr ${100 - C.LS.w}fr`;
    if (L.rows === 2 && L.h) C.body.style.gridTemplateRows = `${C.LS.h}fr ${100 - C.LS.h}fr`;
  }

  const api = { redraw, redrawAll, status, close, draw, isOpen: () => !!C, spec: () => C && C.spec, el: () => C && C.el };
  window.GGOConsole = { open, ...api, LAYOUTS };
})();
