// ===== Quiz game settings window =====
// ⚙ on a quiz's ▶ Quiz game button (Scoring → Quiz Bank / Quiz Game) opens this in its own browser window
// (over the page if pop-ups are blocked). Two sections:
//   • Metadata — textbook, chapter / unit, topic, grammar, vocabulary, difficulty, CEFR level, tags, notes (sorting, Quiz Game index)
//   • Settings — Gameplay (time, points, who can play, names, groups, shuffle, question text on phones) and
//     Style (a background for each screen, fonts, heading style, colours, answer colours), with a live preview.
// Saved with the quiz in the Library: item.gameMeta (metadata) and item.gameSettings = { play, style }.
// The quiz game (js/quizgame.js) starts from the quiz's gameplay settings and draws the big screen in its style.
(function () {
  const PLAY_DEF = { time: 20, scoring: "speed", names: "nick", open: false, teamCount: 0, teamNames: "", teamScore: "avg", showText: true, shuffle: false, groupKeep: true, groupIntro: true };
  const SCREENS = [["lobby", "Welcome (join)"], ["question", "Question"], ["reveal", "Answer"], ["board", "Leaderboard"], ["end", "Final results"]];
  const PRESETS = {
    night: ["Night (standard)", "radial-gradient(1200px 700px at 20% 0%, #26345a 0%, #121826 60%)", "dark"],
    ocean: ["Ocean", "linear-gradient(160deg, #0e7490 0%, #1e3a8a 100%)", "dark"],
    sunset: ["Sunset", "linear-gradient(160deg, #f97316 0%, #be185d 55%, #4c1d95 100%)", "dark"],
    forest: ["Forest", "linear-gradient(160deg, #166534 0%, #052e16 100%)", "dark"],
    candy: ["Candy", "linear-gradient(135deg, #f9a8d4 0%, #c4b5fd 50%, #93c5fd 100%)", "light"],
    sky: ["Sky", "linear-gradient(180deg, #bae6fd 0%, #e0f2fe 60%, #fef9c3 100%)", "light"],
    chalk: ["Chalkboard", "radial-gradient(900px 600px at 50% 30%, #3f5b4a 0%, #22352b 100%)", "dark"],
    paper: ["Paper", "linear-gradient(180deg, #fffdf5 0%, #f3ecd8 100%)", "light"],
    grid: ["Tron grid", "linear-gradient(rgba(0,217,255,.12) 1px, transparent 1px) 0 0/40px 40px, linear-gradient(90deg, rgba(0,217,255,.12) 1px, transparent 1px) 0 0/40px 40px, radial-gradient(900px 600px at 50% 0%, #06283a 0%, #01070d 70%)", "dark"],
    party: ["Party", "radial-gradient(circle at 20% 20%, #fde047 0 8%, transparent 9%), radial-gradient(circle at 80% 30%, #f472b6 0 6%, transparent 7%), radial-gradient(circle at 60% 80%, #60a5fa 0 7%, transparent 8%), linear-gradient(135deg, #7c3aed, #db2777)", "dark"],
  };
  // [label, CSS font stack, Google Fonts family (loaded when used) or ""]
  const FONTS = {
    system: ["Standard", 'system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif', ""],
    nunito: ["Nunito (rounded)", '"Nunito", system-ui, sans-serif', "Nunito:wght@400;700;900"],
    fredoka: ["Fredoka (friendly)", '"Fredoka", system-ui, sans-serif', "Fredoka:wght@400;600;700"],
    baloo: ["Baloo 2 (bubbly)", '"Baloo 2", system-ui, sans-serif', "Baloo+2:wght@400;700;800"],
    kosugi: ["Kosugi Maru (Japanese, rounded)", '"Kosugi Maru", "Hiragino Maru Gothic ProN", sans-serif', "Kosugi+Maru"],
    mplus: ["M PLUS Rounded 1c (Japanese)", '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", sans-serif', "M+PLUS+Rounded+1c:wght@400;700;800"],
    bangers: ["Bangers (comic, headings)", '"Bangers", Impact, sans-serif', "Bangers"],
    press: ["Press Start 2P (pixel, headings)", '"Press Start 2P", ui-monospace, monospace', "Press+Start+2P"],
    orbitron: ["Orbitron (sci-fi)", '"Orbitron", system-ui, sans-serif', "Orbitron:wght@500;700;900"],
    serif: ["Serif", 'Georgia, "Times New Roman", "Hiragino Mincho ProN", serif', ""],
    hand: ["Handwritten", '"Patrick Hand", "Comic Sans MS", "Chalkboard SE", cursive', "Patrick+Hand"],
  };
  const HEADS = { plain: "Plain", shadow: "Drop shadow", outline: "Outlined", glow: "Neon glow", banner: "Banner (a bar behind)", caps: "CAPITALS" };
  const TILES = {
    classic: ["Classic (red, blue, yellow, green)", ["#e5533d", "#2f7fd1", "#d99a12", "#2e9e5b", "#8a4fc4", "#d94f8f", "#169c9c", "#6b7280"]],
    pastel: ["Pastel", ["#f28b82", "#7fb3f5", "#f6c26b", "#7fd1a0", "#b79cf0", "#f49ac1", "#71d1cf", "#a3aab5"]],
    neon: ["Neon", ["#ff2e63", "#08d9d6", "#ffd60a", "#39ff14", "#b537f2", "#ff6ec7", "#00e5ff", "#9aa4b2"]],
    earth: ["Earth", ["#b5523b", "#3f6e8c", "#c49a3a", "#5f7f3a", "#7a5c8e", "#a35d6a", "#3f8a83", "#6b6257"]],
    mono: ["One colour (the accent)", null],
  };
  const STYLE_DEF = { same: true, bg: { all: { type: "preset", preset: "night", color: "#1e293b", color2: "#7c3aed", angle: 160, url: "", dim: 30 } },
    font: "system", headFont: "same", headStyle: "plain", text: "", head: "", accent: "#5b8def", tiles: "classic", scale: 100 };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const normPlay = (p) => Object.assign({}, PLAY_DEF, p || {});
  function normStyle(s) {
    const o = Object.assign(clone(STYLE_DEF), s || {});
    o.bg = Object.assign({}, (s && s.bg) || {}); if (!o.bg.all) o.bg.all = clone(STYLE_DEF.bg.all);
    if (!FONTS[o.font]) o.font = "system"; if (o.headFont !== "same" && !FONTS[o.headFont]) o.headFont = "same";
    if (!HEADS[o.headStyle]) o.headStyle = "plain"; if (!TILES[o.tiles]) o.tiles = "classic";
    o.scale = Math.max(80, Math.min(140, Number(o.scale) || 100));
    return o;
  }
  const bgOf = (st, phase) => (st.same ? st.bg.all : st.bg[phase] || st.bg.all);
  function bgCss(b) {
    b = b || {};
    const dim = Math.max(0, Math.min(90, Number(b.dim) || 0)) / 100;
    if (b.type === "color") return b.color || "#1e293b";
    if (b.type === "gradient") return `linear-gradient(${Number(b.angle) || 160}deg, ${b.color || "#1e293b"}, ${b.color2 || "#7c3aed"})`;
    if (b.type === "image" && /^https?:\/\//i.test(b.url || "")) return `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("${String(b.url).replace(/"/g, "%22")}") center / cover no-repeat, #111`;
    return (PRESETS[b.preset] || PRESETS.night)[1];
  }
  /** Is this background light (dark text reads better)? */
  function isLight(b) {
    if (!b) return false;
    if (b.type === "preset") return (PRESETS[b.preset] || PRESETS.night)[2] === "light";
    if (b.type === "image") return false;
    const hex = (b.color || "#000").replace("#", ""), n = parseInt(hex.length === 3 ? hex.split("").map((x) => x + x).join("") : hex, 16);
    const lum = (c) => ((n >> c) & 255);
    const L = (0.299 * lum(16) + 0.587 * lum(8) + 0.114 * lum(0)) / 255;
    if (b.type === "gradient") { const h2 = (b.color2 || "#000").replace("#", ""), m = parseInt(h2.length === 3 ? h2.split("").map((x) => x + x).join("") : h2, 16); return (L + (0.299 * ((m >> 16) & 255) + 0.587 * ((m >> 8) & 255) + 0.114 * (m & 255)) / 255) / 2 > 0.6; }
    return L > 0.6;
  }
  const tileColors = (st) => (st.tiles === "mono" ? Array(8).fill(st.accent || "#5b8def") : TILES[st.tiles][1]);
  function loadFonts(doc, st) {
    const fams = [FONTS[st.font][2], st.headFont !== "same" ? FONTS[st.headFont][2] : ""].filter(Boolean);
    fams.forEach((f) => {
      const id = `qgf-${f.replace(/[^a-z0-9]/gi, "")}`;
      if (doc.getElementById(id)) return;
      const l = doc.createElement("link"); l.id = id; l.rel = "stylesheet"; l.href = `https://fonts.googleapis.com/css2?family=${f}&display=swap`;
      doc.head.appendChild(l);
    });
  }
  /** Puts the style on a stage element (the real big screen, or a preview) for one screen. */
  function apply(el, style, phase) {
    const st = normStyle(style), b = bgOf(st, phase), light = isLight(b);
    loadFonts(el.ownerDocument, st);
    const set = (k, v) => (v ? el.style.setProperty(k, v) : el.style.removeProperty(k));
    set("--qg-bg", bgCss(b));
    set("--qg-text", st.text || (light ? "#111827" : "#f4f6fb"));
    set("--qg-soft", light ? "#475569" : "#b7c2da");
    set("--qg-head", st.head || "");
    set("--qg-accent", st.accent || "#5b8def");
    set("--qg-font", FONTS[st.font][1]);
    set("--qg-hfont", st.headFont === "same" ? "" : FONTS[st.headFont][1]);
    set("--qg-scale", String(st.scale / 100));
    set("--qg-panel", light ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.07)");
    el.dataset.hs = st.headStyle;
    el.classList.toggle("qg-light", light);
    return tileColors(st);
  }

  // ---------------------------------------------------------------- the window
  const CSS = `
.qgs-win { margin:0; background:var(--paper,#f6f5f1); color:var(--ink,#222); font-family:var(--font-body, system-ui, sans-serif); }
.qgs-ov { position:fixed; inset:0; z-index:20010; background:var(--paper,#f6f5f1); overflow:auto; }
.qgs { display:flex; flex-direction:column; min-height:100vh; }
.qgs .cmq-meta-edit { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:8px 12px; margin:4px 0 10px; }
.qgs .cmq-mf { display:flex; flex-direction:column; gap:2px; font-size:.8rem; color:var(--ink-soft,#777); } .qgs .cmq-mf-notes, .qgs .cmq-meta-foot { grid-column:1 / -1; }
.qgs .cmq-mf :is(input, select, textarea) { font:inherit; font-size:.9rem; color:var(--ink,#222); }
.qgs-bar { display:flex; align-items:center; gap:12px; padding:12px 20px; border-bottom:2px solid var(--green,#2f5233); position:sticky; top:0; background:var(--paper,#f6f5f1); z-index:3; }
.qgs-bar h1 { flex:1; margin:0; font-size:1.25rem; font-family:var(--font-heading, inherit); }
.qgs-bar .qgs-st { font-size:.85rem; color:var(--ink-soft,#777); }
.qgs-main { display:grid; grid-template-columns:minmax(340px, 520px) 1fr; gap:20px; padding:16px 20px 40px; align-items:start; }
.qgs-col { display:flex; flex-direction:column; gap:14px; min-width:0; }
.qgs-sec { border:1px solid var(--line,#ddd); border-radius:10px; background:var(--card,#fff); }
.qgs-sec > summary { cursor:pointer; list-style:none; padding:10px 14px; font-weight:800; font-size:1.05rem; display:flex; align-items:center; gap:8px; }
.qgs-sec > summary::-webkit-details-marker { display:none; }
.qgs-sec > summary::before { content:"▸"; transition:transform .15s; } .qgs-sec[open] > summary::before { transform:rotate(90deg); }
.qgs-sec > summary small { font-weight:400; color:var(--ink-soft,#777); font-size:.8rem; }
.qgs-body { padding:4px 14px 14px; display:grid; gap:10px; }
.qgs-sub { margin:8px 0 0; padding-top:8px; border-top:1px dashed var(--line,#ddd); font-size:.8rem; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-soft,#777); }
.qgs-f { display:flex; flex-direction:column; gap:3px; font-size:.85rem; font-weight:600; }
.qgs-f > span.h { font-weight:400; font-size:.78rem; color:var(--ink-soft,#777); }
.qgs-f select, .qgs-f input[type=text], .qgs-f input[type=url], .qgs-f input[type=number], .qgs-f textarea { font:inherit; font-weight:400; padding:6px 8px; border:1px solid var(--line,#ccc); border-radius:6px; background:var(--paper,#fff); color:var(--ink,#222); }
.qgs-row { display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; } .qgs-row > .qgs-f { flex:1; min-width:120px; }
.qgs-chk { display:flex; gap:8px; align-items:center; font-size:.88rem; }
.qgs-f input[type=color] { width:52px; height:32px; padding:0; border:1px solid var(--line,#ccc); border-radius:6px; background:none; }
.qgs-tabs { display:flex; flex-wrap:wrap; gap:4px; }
.qgs-tabs button { font:inherit; font-size:.82rem; padding:4px 10px; border-radius:999px; border:1px solid var(--line,#ccc); background:transparent; color:inherit; cursor:pointer; }
.qgs-tabs button.on { background:var(--green,#2f5233); border-color:var(--green,#2f5233); color:#fff; }
.qgs-swatches { display:grid; grid-template-columns:repeat(auto-fill, minmax(86px, 1fr)); gap:6px; }
.qgs-sw { height:46px; border-radius:8px; border:2px solid transparent; cursor:pointer; font:600 .72rem system-ui, sans-serif; color:#fff; text-shadow:0 1px 2px rgba(0,0,0,.6); display:flex; align-items:flex-end; padding:4px 6px; }
.qgs-sw.on { border-color:var(--green,#2f5233); box-shadow:0 0 0 2px var(--paper,#fff), 0 0 0 4px var(--green,#2f5233); }
.qgs-prevwrap { position:sticky; top:70px; display:flex; flex-direction:column; gap:8px; }
.qgs-prev { position:relative; width:100%; aspect-ratio:16 / 9; overflow:hidden; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.25); background:#000; }
.qgs-prev .qg-stage { position:absolute !important; inset:auto !important; left:0; top:0; width:1280px; height:720px; transform-origin:0 0; z-index:auto !important; }
.qgs [hidden] { display:none !important; }
.qgs-note { font-size:.8rem; color:var(--ink-soft,#777); margin:0; }
[data-theme="tron-legacy"] .qgs-win, [data-theme="tron-legacy"] .qgs-ov, [data-theme="tron-legacy"] .qgs-bar { background:#01070d; color:#cfefff; }
[data-theme="tron-legacy"] .qgs-sec { background:rgba(0,217,255,.04); border-color:rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .qgs-tabs button.on, [data-theme="tron-legacy"] .qgs-sw.on { background:#00d9ff; border-color:#00d9ff; color:#01070d; }
`;
  let current = null; // { win, close } — one settings window at a time

  /** Opens the settings window for a Library quiz. ctx: { metaEditor(it) → element, saveItem(mutator) → Promise, title } */
  function open(it, ctx) {
    if (current) { try { current.close(); } catch (e) {} current = null; }
    let win = null;
    try { win = window.open("", "ggo-quizgame-settings", `width=${Math.min(1400, screen.availWidth - 40)},height=${Math.min(940, screen.availHeight - 40)},resizable=yes,scrollbars=yes`); } catch (e) { win = null; }
    let doc, root, close;
    if (win && win.document) {
      doc = win.document;
      doc.open(); doc.write('<!doctype html><html><head><meta charset="utf-8"><title>Quiz game settings</title></head><body class="qgs-win"></body></html>'); doc.close();
      document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const n = doc.createElement("link"); n.rel = "stylesheet"; n.href = l.href; doc.head.appendChild(n); });
      ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) doc.documentElement.setAttribute(a, v); });
      root = doc.body; close = () => win.close();
    } else {
      win = window; doc = document;
      const ov = doc.createElement("div"); ov.className = "qgs-ov"; doc.body.appendChild(ov);
      root = ov; close = () => ov.remove();
    }
    { const c0 = close; let closed = false; close = () => { if (closed) return; closed = true; c0(); try { ctx.onClose && ctx.onClose(); } catch (e) {} }; }
    if (win !== window) { const tm = setInterval(() => { if (win.closed) { clearInterval(tm); close(); } }, 700); }
    current = { win, close };
    [["qgs-css", CSS], ["qg-css-copy", (document.getElementById("qg-css") || {}).textContent || ""]].forEach(([id, txt]) => {
      if (doc.getElementById(id) || !txt) return; const s = doc.createElement("style"); s.id = id; s.textContent = txt; doc.head.appendChild(s);
    });
    doc.title = `Quiz game settings — ${it.name || "quiz"}`;
    const mk = (t, c, x) => { const e = doc.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };

    const gs = it.gameSettings || {};
    const play = normPlay(gs.play), style = normStyle(gs.style);
    const app = mk("div", "qgs"); root.appendChild(app);
    const bar = mk("div", "qgs-bar"), stEl = mk("span", "qgs-st");
    bar.append(mk("h1", "", `⚙ Quiz game settings — ${it.name || "quiz"}`), stEl);
    const done = mk("button", "btn btn-primary", "Done"); done.type = "button"; done.addEventListener("click", () => { flush().then(close); });
    bar.appendChild(done);
    const main = mk("div", "qgs-main"), col = mk("div", "qgs-col"), pv = mk("div", "qgs-prevwrap");
    main.append(col, pv); app.append(bar, main);

    // saving (the Library), a moment after each change
    let t = null, pending = null;
    const save = () => { stEl.textContent = "…"; clearTimeout(t); pending = () => ctx.saveItem((item) => { item.gameSettings = { play: clone(play), style: clone(style) }; it.gameSettings = item.gameSettings; }); t = setTimeout(flush, 500); };
    const flush = async () => { clearTimeout(t); if (!pending) return; const p = pending; pending = null; try { await p(); stEl.textContent = "Saved."; } catch (e) { stEl.textContent = `Couldn't save: ${e.message}`; } };
    const changed = () => { save(); preview(); };

    const sec = (title, note, openIt) => { const d = mk("details", "qgs-sec"); d.open = !!openIt; const s = mk("summary"); s.append(mk("span", "", title)); if (note) s.appendChild(mk("small", "", note)); d.appendChild(s); const b = mk("div", "qgs-body"); d.appendChild(b); col.appendChild(d); return b; };
    const field = (box, label, el, hint) => { const l = mk("label", "qgs-f"); l.append(mk("span", "", label), el); if (hint) l.appendChild(mk("span", "h", hint)); box.appendChild(l); return l; };
    const select = (pairs, value, onPick) => { const s = mk("select"); pairs.forEach(([v, x]) => { const o = mk("option", "", x); o.value = String(v); s.appendChild(o); }); s.value = String(value); s.addEventListener("change", () => onPick(s.value)); return s; };
    const check = (box, label, obj, key, after) => { const l = mk("label", "qgs-chk"), c = mk("input"); c.type = "checkbox"; c.checked = !!obj[key]; c.addEventListener("change", () => { obj[key] = c.checked; if (after) after(); changed(); }); l.append(c, doc.createTextNode(label)); box.appendChild(l); return l; };

    // ---- Metadata
    const mbox = sec("Metadata", "textbook, chapter, unit, topic… (for sorting and the Quiz Game index)", true);
    try { const ed = ctx.metaEditor(it); mbox.appendChild(doc.adoptNode ? doc.adoptNode(ed) : ed); } catch (e) { mbox.appendChild(mk("p", "qgs-note", "The metadata couldn't be shown here.")); }

    // ---- Settings: gameplay
    const g = sec("Settings — Gameplay", "how the game is played (you can still change it when you start)", true);
    const row1 = mk("div", "qgs-row"); g.appendChild(row1);
    field(row1, "Time per question", select([[10, "10 seconds"], [15, "15 seconds"], [20, "20 seconds"], [30, "30 seconds"], [45, "45 seconds"], [60, "1 minute"], [90, "90 seconds"], [120, "2 minutes"]], play.time, (v) => { play.time = Number(v); changed(); }));
    field(row1, "Points", select([["speed", "Faster = more (500–1000)"], ["equal", "1000 for every right answer"]], play.scoring, (v) => { play.scoring = v; changed(); }));
    field(g, "Who can play", select([["roster", "Students on the roster (School ID)"], ["open", "Anyone — no School ID (testing, fun)"]], play.open ? "open" : "roster", (v) => { play.open = v === "open"; showNames(); changed(); }));
    const namesF = field(g, "Names on the screen", select([["nick", "Nicknames (students choose one)"], ["real", "Real names (from the roster)"]], play.names, (v) => { play.names = v; changed(); }));
    const showNames = () => { namesF.hidden = !!play.open; };
    showNames();
    const row2 = mk("div", "qgs-row"); g.appendChild(row2);
    field(row2, "Groups", select([[0, "No groups"], ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, `${n} groups`])], play.teamCount, (v) => { play.teamCount = Number(v); showTeams(); changed(); }));
    const tsF = field(row2, "Group score", select([["avg", "Average of its members"], ["sum", "Total of its members"]], play.teamScore, (v) => { play.teamScore = v; changed(); }));
    const tn = mk("input"); tn.type = "text"; tn.placeholder = "Group 1, Group 2, …"; tn.value = play.teamNames; tn.addEventListener("input", () => { play.teamNames = tn.value; changed(); });
    const tnF = field(g, "Group names (separated by commas)", tn);
    const showTeams = () => { tsF.hidden = tnF.hidden = !play.teamCount; };
    showTeams();
    check(g, "Show the question text on phones too", play, "showText");
    check(g, "Shuffle the question order", play, "shuffle");
    check(g, "Keep questions in their instruction groups (shuffling mixes them only inside a group)", play, "groupKeep");
    check(g, "Show a group's instructions on the big screen before its questions", play, "groupIntro");

    // ---- Settings: style
    const s = sec("Settings — Style", "backgrounds, fonts, headings, colours", true);
    s.appendChild(mk("p", "qgs-sub", "Backgrounds"));
    let scr = "lobby", pscr = "question";
    const sameL = check(s, "The same background on every screen", style, "same", () => { if (!style.same) SCREENS.forEach(([k]) => { if (!style.bg[k]) style.bg[k] = clone(style.bg.all); }); drawBg(); });
    void sameL;
    const tabs = mk("div", "qgs-tabs"), bgBox = mk("div", "qgs-body"); bgBox.style.padding = "0";
    s.append(tabs, bgBox);
    function drawBg() {
      tabs.textContent = ""; tabs.hidden = style.same;
      SCREENS.forEach(([k, label]) => { const b = mk("button", scr === k ? "on" : "", label); b.type = "button"; b.addEventListener("click", () => { scr = k; pscr = k; drawBg(); preview(); }); tabs.appendChild(b); });
      bgBox.textContent = "";
      const b = style.same ? style.bg.all : (style.bg[scr] = style.bg[scr] || clone(style.bg.all));
      field(bgBox, style.same ? "Background" : `Background — ${SCREENS.find(([k]) => k === scr)[1]}`, select([["preset", "A ready-made one"], ["color", "One colour"], ["gradient", "Two colours (gradient)"], ["image", "A picture (web address)"]], b.type || "preset", (v) => { b.type = v; drawBg(); changed(); }));
      if ((b.type || "preset") === "preset") {
        const sw = mk("div", "qgs-swatches");
        Object.entries(PRESETS).forEach(([k, [label, css]]) => { const x = mk("button", `qgs-sw${b.preset === k ? " on" : ""}`, label); x.type = "button"; x.style.background = css; x.addEventListener("click", () => { b.preset = k; drawBg(); changed(); }); sw.appendChild(x); });
        bgBox.appendChild(sw);
      } else if (b.type === "color" || b.type === "gradient") {
        const r = mk("div", "qgs-row"); bgBox.appendChild(r);
        const c1 = mk("input"); c1.type = "color"; c1.value = b.color || "#1e293b"; c1.addEventListener("input", () => { b.color = c1.value; changed(); });
        field(r, b.type === "color" ? "Colour" : "From", c1);
        if (b.type === "gradient") {
          const c2 = mk("input"); c2.type = "color"; c2.value = b.color2 || "#7c3aed"; c2.addEventListener("input", () => { b.color2 = c2.value; changed(); });
          field(r, "To", c2);
          field(r, "Direction", select([[180, "Top → bottom"], [90, "Left → right"], [135, "Diagonal ↘"], [160, "Slanted ↓"], [45, "Diagonal ↗"]], b.angle || 160, (v) => { b.angle = Number(v); changed(); }));
        }
      } else {
        const u = mk("input"); u.type = "url"; u.placeholder = "https://…/picture.jpg"; u.value = b.url || "";
        u.addEventListener("change", () => { b.url = u.value.trim(); changed(); });
        field(bgBox, "Picture address", u, "A picture on the web (a link that ends in .jpg, .png… or a shared image link). Pictures from your Google Drive come with the picture blocks.");
        field(bgBox, "Darken it (so the text is easy to read)", select([[0, "No"], [20, "A little"], [40, "Some"], [60, "A lot"]], b.dim == null ? 30 : b.dim, (v) => { b.dim = Number(v); changed(); }));
      }
      if (!style.same) {
        const cp = mk("button", "btn btn-ghost btn-small", "Use this background on every screen"); cp.type = "button";
        cp.addEventListener("click", () => { SCREENS.forEach(([k]) => { style.bg[k] = clone(b); }); style.bg.all = clone(b); changed(); });
        bgBox.appendChild(cp);
      }
    }
    drawBg();

    s.appendChild(mk("p", "qgs-sub", "Text"));
    const fonts = Object.entries(FONTS).map(([k, [label]]) => [k, label]);
    const r3 = mk("div", "qgs-row"); s.appendChild(r3);
    field(r3, "Font", select(fonts, style.font, (v) => { style.font = v; changed(); }));
    field(r3, "Heading font", select([["same", "The same"], ...fonts], style.headFont, (v) => { style.headFont = v; changed(); }));
    const r4 = mk("div", "qgs-row"); s.appendChild(r4);
    field(r4, "Heading style", select(Object.entries(HEADS), style.headStyle, (v) => { style.headStyle = v; changed(); }));
    field(r4, "Text size", select([[80, "Smaller"], [90, "A bit smaller"], [100, "Standard"], [115, "Bigger"], [130, "Much bigger"]], style.scale, (v) => { style.scale = Number(v); changed(); }));

    s.appendChild(mk("p", "qgs-sub", "Colours"));
    const r5 = mk("div", "qgs-row"); s.appendChild(r5);
    const colorField = (label, key, def, hint) => {
      const wrap = mk("div", "qgs-row"); wrap.style.gap = "6px"; wrap.style.alignItems = "center";
      const c = mk("input"); c.type = "color"; c.value = style[key] || def;
      const auto = mk("label", "qgs-chk"), a = mk("input"); a.type = "checkbox"; a.checked = !style[key];
      auto.append(a, doc.createTextNode(hint)); c.disabled = !!a.checked && key !== "accent";
      c.addEventListener("input", () => { style[key] = c.value; a.checked = false; changed(); });
      a.addEventListener("change", () => { style[key] = a.checked ? "" : c.value; c.disabled = a.checked; changed(); });
      wrap.append(c); if (key !== "accent") wrap.append(auto);
      field(r5, label, wrap);
    };
    colorField("Headings", "head", "#ffffff", "same as the text");
    colorField("Text", "text", "#f4f6fb", "automatic");
    colorField("Accent (timer, bars)", "accent", "#5b8def", "");
    field(s, "Answer colours", select(Object.entries(TILES).map(([k, [label]]) => [k, label]), style.tiles, (v) => { style.tiles = v; changed(); }));
    const reset = mk("button", "btn btn-ghost btn-small", "Back to the standard style"); reset.type = "button";
    reset.addEventListener("click", async () => { if (!win.confirm("Put the standard style back?")) return; Object.keys(style).forEach((k) => delete style[k]); Object.assign(style, normStyle({})); save(); await flush(); close(); open(it, ctx); });
    s.appendChild(reset);
    s.appendChild(mk("p", "qgs-note", "The style is for the big screen. Phones keep their own simple look."));

    // ---- preview (the right side): the big screen, small
    const ptabs = mk("div", "qgs-tabs"), box = mk("div", "qgs-prev");
    pv.append(mk("b", "", "Preview"), ptabs, box, mk("p", "qgs-note", "What the big screen looks like (with made-up players)."));
    [SCREENS[0], ["intro", "Instructions"], ...SCREENS.slice(1)].forEach(([k, label]) => { const b = mk("button", "", label); b.type = "button"; b.dataset.k = k; b.addEventListener("click", () => { pscr = k; preview(); }); ptabs.appendChild(b); });
    function preview() {
      const k = pscr;
      ptabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
      box.textContent = "";
      const stg = mk("div", "qg-stage"); box.appendChild(stg);
      const colors = apply(stg, style, k === "intro" ? "question" : k); // instructions: the Question background
      sample(doc, stg, k, colors, it);
      const fit = () => { stg.style.transform = `scale(${box.clientWidth / 1280})`; };
      fit(); (win.requestAnimationFrame || setTimeout)(fit);
    }
    win.addEventListener("resize", preview);
    preview();
    if (win !== window) win.addEventListener("beforeunload", () => { flush(); });
    try { win.focus(); } catch (e) {}
  }

  /** A made-up big screen for the preview. */
  function sample(doc, stg, phase, colors, it) {
    const mk = (t, c, x) => { const e = doc.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
    const top = mk("div", "qg-top"), body = mk("div", `qg-body qg-ph-${phase}`), foot = mk("div", "qg-bar");
    top.append(mk("span", "qg-title", it.name || "My quiz"));
    const j = mk("span", "qg-join"); j.append("Join: ", mk("b", "", "…/game.html"), " · code ", mk("b", "qg-code", "K7Q2PA")); top.appendChild(j);
    foot.append(mk("span", "qg-bar-l", phase === "lobby" ? "5 players in" : phase === "end" ? "Game over" : "Question 2 of 10"));
    const nb = mk("button", "qg-btn qg-primary qg-next", "Next ▶"); foot.appendChild(nb);
    stg.append(top, body, foot);
    const names = ["Sora", "Mika", "Ren", "Yui", "Kai"];
    const tiles = (reveal) => {
      const g = mk("div", "qg-tiles");
      ["a dog", "a cat", "a bird", "a fish"].forEach((ch, i) => {
        const tl = mk("div", "qg-tile"); tl.style.background = colors[i];
        tl.append(mk("span", "qg-l", String.fromCharCode(65 + i)), mk("span", "qg-x", ch));
        if (reveal) { tl.classList.add(i === 1 ? "qg-right" : "qg-wrong"); if (i === 1) tl.appendChild(mk("span", "qg-tick", "✓")); tl.appendChild(mk("span", "qg-count", String([1, 3, 0, 1][i]))); }
        g.appendChild(tl);
      });
      return g;
    };
    if (phase === "lobby") {
      const l = mk("div", "qg-lobby-l"), r = mk("div", "qg-lobby-r");
      const qr = mk("div", "qg-qr"); qr.style.background = "repeating-conic-gradient(#000 0 25%, #fff 0 50%) 0 0/32px 32px"; l.append(qr, mk("div", "qg-bigcode", "K7Q2PA"), mk("p", "qg-sub", "Scan the code, or open the link above and type the code."));
      r.appendChild(mk("h2", "", "Players"));
      const chips = mk("div", "qg-chips"); names.forEach((n) => chips.appendChild(mk("span", "qg-chip", n))); r.appendChild(chips);
      body.append(l, r);
    } else if (phase === "intro") {
      body.append(mk("div", "qg-qhead", "Questions 1–3"), mk("h2", "qg-h qg-intro-h", "📋 Instructions"));
      const bx = mk("div", "qg-intro"); bx.appendChild(mk("div", "qg-note", "Listen and choose the right animal.")); body.appendChild(bx);
    } else if (phase === "question" || phase === "reveal") {
      const qh = mk("div", "qg-qhead"); qh.append(mk("span", "", "Question 2 of 10"), mk("span", "qg-clock", phase === "question" ? "14" : ""));
      const bar = mk("div", "qg-timebar"), i = mk("i"); i.style.width = phase === "question" ? "65%" : "0"; bar.appendChild(i);
      const qt = mk("div", "qg-qtext", "Which animal says “meow”?");
      if (phase === "question") body.append(qh, bar, qt, tiles(false), mk("div", "qg-answered", "3 of 5 answered"));
      else {
        const wrap = mk("div", "qg-reveal"), left = mk("div"), side = mk("div", "qg-side");
        left.append(qt, tiles(true));
        side.appendChild(mk("h3", "", "Right!"));
        const ol = mk("ol", "qg-list"); ["Mika", "Ren", "Sora"].forEach((n, k) => { const li = mk("li"); li.append(mk("span", "", n), mk("b", "", `+${[960, 910, 850][k]}`)); ol.appendChild(li); }); side.appendChild(ol);
        wrap.append(left, side); body.appendChild(wrap);
      }
    } else if (phase === "board") {
      body.appendChild(mk("h2", "qg-h", "Leaderboard"));
      const w = mk("div", "qg-boardwrap"), b = mk("div", "qg-board");
      names.forEach((n, k) => { const r = mk("div", "qg-row"), bar = mk("div", "qg-rowbar"), ii = mk("i"); ii.style.width = `${100 - k * 17}%`; bar.appendChild(ii); r.append(mk("span", "qg-rank", String(k + 1)), mk("span", "qg-name", n), bar, mk("b", "", (4800 - k * 700).toLocaleString())); b.appendChild(r); });
      w.appendChild(b); body.appendChild(w);
    } else {
      body.appendChild(mk("h2", "qg-h", "🏆 Final results"));
      const pod = mk("div", "qg-podium");
      [[2, "Mika", 8120], [1, "Sora", 9400], [3, "Ren", 7300]].forEach(([p, n, sc]) => { const d = mk("div", `qg-pod qg-pod${p}`); d.append(mk("div", "qg-podname", n), mk("div", "qg-podscore", sc.toLocaleString()), mk("div", "qg-podblock", ["🥇", "🥈", "🥉"][p - 1])); pod.appendChild(d); });
      body.appendChild(pod);
    }
  }

  window.QuizGameStyle = { open, apply, normPlay, normStyle, PLAY_DEF };
})();
