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
  const typingIn = (box) => { const a = box && box.ownerDocument ? box.ownerDocument.activeElement : document.activeElement; return !!(a && box && box.contains(a) && a.matches("input, textarea, select")); };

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
    C = { spec, LS, shut: new Set(load(`ggo-${id}-shut`, [])), auto: Number(load(`ggo-${id}-auto`, 0)) || 0, el: null, boxes: {}, pops: {}, timer: 0, busy: false };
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
    Object.values(was.pops).forEach((pp) => { try { pp.win.close(); } catch (e) {} }); // the popped-out windows go with it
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
    allKeys().forEach((k) => fill(k));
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
    const pop = btn("⧉", () => popOut(key), "btn btn-ghost btn-small pcc-popbtn", "Pop out: this section in its own window");
    pop.setAttribute("aria-label", `Pop out ${title}`);
    const hrow = mk("div", "pcc-headrow");
    const paint = () => { const s = sec.classList.contains("shut"); chev.textContent = fixed ? "" : s ? "▸" : "▾"; head.setAttribute("aria-expanded", String(!s)); };
    if (fixed) { head.disabled = true; head.classList.add("fixed"); } // a window that fills its place doesn't fold
    head.addEventListener("click", () => {
      if (fixed) return;
      sec.classList.toggle("shut");
      if (sec.classList.contains("shut")) C.shut.add(key); else C.shut.delete(key);
      store(`ggo-${C.spec.id}-shut`, [...C.shut]); paint();
    });
    paint();
    hrow.append(head, pop);
    sec.append(hrow, box);
    sec.setExtra = (text) => { extra.textContent = text || ""; };
    sec.setLive = (on) => sec.classList.toggle("pcc-live", !!on);
    C.boxes[key] = { box, sec, pop };
    return sec;
  }
  const popOf = (key) => { const pp = C && C.pops[key]; return pp && !pp.win.closed ? pp : null; };
  const allKeys = () => [...new Set([...Object.keys(C.boxes), ...Object.keys(C.pops)])];
  /** Draws a panel where it is shown: its own window when popped out (the Console then holds a note), else the Console. */
  function fill(key) {
    if (!C) return;
    const p = C.boxes[key], pp = popOf(key);
    if (p) {
      p.pop.classList.toggle("btn-primary", !!pp); p.pop.classList.toggle("btn-ghost", !pp);
      p.pop.textContent = pp ? "⧉ In its own window" : "⧉";
    }
    let target = p;
    if (pp) {
      if (p) { // a note in the Console where the section was
        p.box.textContent = ""; p.sec.setExtra(""); p.sec.setLive(false);
        const n = mk("div", "pcc-popnote");
        n.append(mk("span", "", "This section is in its own window."), btn("Show it", () => { try { pp.win.focus(); } catch (e) {} }, "btn btn-primary btn-small"), btn("Bring it back", () => { try { pp.win.close(); } catch (e) {} }, "btn btn-ghost btn-small"));
        p.box.appendChild(n);
      }
      target = pp;
    }
    if (!target) return;
    target.box.textContent = "";
    try { C.spec.fill(key, target.box, target.sec); } catch (err) { target.box.appendChild(mk("p", "hint", `Couldn't show this: ${err.message}`)); }
  }
  /** One window again (not while one of its boxes is being typed in). */
  function redraw(key) { if (!C) return; const pp = popOf(key), p = C.boxes[key]; const live = pp || p; if (!live || typingIn(live.box)) return; fill(key); }
  /** Every window again, except the "stable" ones. */
  function redrawAll() { if (!C) return; allKeys().forEach((k) => { if (!(C.spec.stable || []).includes(k)) redraw(k); }); }
  /** Brings a section into view: its own window if it's popped out, else scrolls the Console to it. */
  function focusPanel(key) {
    const pp = popOf(key); if (pp) { try { pp.win.focus(); } catch (e) {} return; }
    const p = C && C.boxes[key]; if (p) { p.sec.classList.remove("shut"); p.sec.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }

  // ---------------------------------------------------------------- ⧉ pop-out windows
  /** One section in its own browser window, drawn by the same code and kept up to date; closing it brings it back. */
  function popOut(key) {
    if (!C) return;
    const open0 = popOf(key); if (open0) { try { open0.win.focus(); } catch (e) {} return; }
    const pnl = C.spec.panels.find((x) => x[0] === key); if (!pnl) return;
    const w = window.open("", `ggo-${C.spec.id}-pop-${key}`, `width=${Math.min(1100, screen.availWidth - 60)},height=${Math.min(820, screen.availHeight - 60)},resizable=yes,scrollbars=yes`);
    if (!w) { alert("The window was blocked. Allow pop-ups for this site and try again."); return; }
    const d = w.document;
    d.open(); d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${pnl[1]}</title></head><body style="margin:0"></body></html>`); d.close();
    // the page's look: its style sheets, the styles parts of the app add, and the theme
    document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const n = d.createElement("link"); n.rel = "stylesheet"; n.href = l.href; d.head.appendChild(n); });
    document.querySelectorAll("style").forEach((st) => { const n = d.createElement("style"); n.textContent = st.textContent; d.head.appendChild(n); });
    ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) d.documentElement.setAttribute(a, v); });
    const dm = (t, c, x) => { const e = d.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
    const shell = dm("div", "pcc pcc-popwin"), bar = dm("div", "pcc-bar");
    const back = dm("button", "btn btn-ghost btn-small pcc-close", "⤺ Back to the Console"); back.type = "button"; back.title = "Close this window: the section goes back into the Console";
    back.addEventListener("click", () => w.close());
    bar.append(dm("span", "pcc-title", `🖥 ${pnl[1]}`), dm("span", "pcc-status", C.spec.label || "Console"), back);
    const body = dm("div", `pcc-body pcc-l-stack${C.spec.bodyClass ? " " + C.spec.bodyClass : ""}`);
    const sec = dm("section", `pcc-sec pcc-p-${key} ${pnl[2] || ""}`), head = dm("div", "pcc-sechead fixed"), extra = dm("span", "pcc-secextra", "");
    head.append(dm("span", "pcc-sectitle", pnl[1]), extra);
    const box = dm("div", "pcc-secbody");
    sec.append(head, box);
    sec.setExtra = (text) => { extra.textContent = text || ""; };
    sec.setLive = (on) => sec.classList.toggle("pcc-live", !!on);
    body.appendChild(sec); shell.append(bar, body); d.body.appendChild(shell);
    C.pops[key] = { win: w, box, sec };
    const sync = setInterval(() => { if (w.closed) { clearInterval(sync); return; } ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) d.documentElement.setAttribute(a, v); }); }, 1500);
    w.addEventListener("pagehide", () => {
      clearInterval(sync);
      if (!C || !C.pops[key] || C.pops[key].win !== w) return;
      try { if (C.spec.beforeDraw) C.spec.beforeDraw(); } catch (e) {} // (save what was typed there)
      delete C.pops[key];
      fill(key); // back into the Console
    });
    fill(key);
    w.focus();
  }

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

  const api = { redraw, redrawAll, status, close, draw, focusPanel, popOut, isOpen: () => !!C, spec: () => C && C.spec, el: () => C && C.el };
  window.GGOConsole = { open, ...api, LAYOUTS };
})();
