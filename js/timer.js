// ===== Classroom Timer =====
// Adds a "Classroom Timer" button (top-right of every page) that opens a resizable pop-out window.
// Presets / preferences are saved in this browser (localStorage). Window follows the current theme.
// Load AFTER the other scripts (see index.html).
(function () {
  const LS_P = "ggo-timer-presets", LS_F = "ggo-timer-prefs";
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let presets = read(LS_P, [60, 120, 180, 300, 600, 900]).map(Number).filter((n) => n > 0);
  let prefs = Object.assign({ chime: true, analog: false }, read(LS_F, {}));

  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
  };
  /** "2:00" -> 120, "90" -> 90 minutes, "1:30:00" -> 5400. 0 = invalid. */
  function parse(text) {
    const p = String(text).trim().split(":").map(Number);
    if (!p.length || p.some((n) => !isFinite(n) || n < 0)) return 0;
    const s = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
    return Math.round(s);
  }

  // ----- the button on the main page -----
  const css = document.createElement("style");
  css.textContent = `
#ggo-timer-bar { display: flex; justify-content: flex-end; margin: 0 0 10px; }
#ggo-timer-bar.ggo-floating { position: fixed; top: 6px; right: 14px; z-index: 9000; margin: 0; }
@media print { #ggo-timer-bar { display: none !important; } }`;
  document.head.appendChild(css);
  const btn = document.createElement("button");
  btn.id = "ggo-timer-btn";
  btn.type = "button";
  btn.className = "btn btn-ghost btn-small";
  btn.textContent = "Classroom Timer";
  const bar = document.createElement("div");
  bar.id = "ggo-timer-bar";
  bar.appendChild(btn);
  const main = document.querySelector("main.card");
  if (main) main.insertBefore(bar, main.firstChild); // top-right inside the card, below the thin line under Settings / info / Admin
  else { bar.classList.add("ggo-floating"); document.body.appendChild(bar); }

  // ----- the chime -----
  // Kept as a short sound file (three rising tones) played by <audio> elements: one in the pop-out and, as a backup, one
  // here in the main page. Browsers only let a page make sound after a click in it, and Safari can silently suspend
  // a Web Audio context in a window left alone for a while — an <audio> element unlocked by a click keeps working, and
  // the main page (where the teacher keeps clicking) stays unlocked even when the pop-out isn't.
  let wavUrl = "";
  function chimeWav() {
    if (wavUrl) return wavUrl;
    const rate = 22050, n = Math.round(rate * 1.3), pcm = new Int16Array(n);
    [0, 0.4, 0.8].forEach((o, i) => {
      const f = 880 + i * 220, s0 = Math.round(o * rate), len = Math.round(0.4 * rate);
      for (let k = 0; k < len && s0 + k < n; k++) {
        const t = k / rate;
        const env = t < 0.03 ? 0.0001 * Math.pow(3000, t / 0.03) : 0.3 * Math.pow(0.0001 / 0.3, Math.min(1, (t - 0.03) / 0.32));
        pcm[s0 + k] += Math.round(Math.sin(2 * Math.PI * f * t) * env * 32767 * 1.6);
      }
    });
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    new Int16Array(buf, 44).set(pcm);
    let bin = ""; const u8 = new Uint8Array(buf);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    wavUrl = "data:audio/wav;base64," + btoa(bin);
    return wavUrl;
  }
  /** An <audio> element for the chime in document d, unlocked by the next click / key press there (a muted play). */
  function chimeEl(d) {
    const a = d.createElement("audio"); a.src = chimeWav(); a.preload = "auto"; a.unlocked = false;
    const unlock = () => {
      if (a.unlocked) return;
      a.muted = true;
      const p = a.play();
      const done = () => { a.pause(); a.currentTime = 0; a.muted = false; a.unlocked = true; };
      if (p && p.then) p.then(done, () => { a.muted = false; }); else done();
    };
    ["pointerdown", "keydown", "touchend"].forEach((ev) => d.addEventListener(ev, unlock, true));
    return a;
  }
  const mainChime = chimeEl(document);
  /** Play an <audio> chime; resolves true if it is playing. */
  function playEl(a) {
    try { a.muted = false; a.currentTime = 0; const p = a.play(); return p && p.then ? p.then(() => true, () => false) : Promise.resolve(true); } catch (e) { return Promise.resolve(false); }
  }

  let win = null;
  btn.addEventListener("click", () => {
    if (win && !win.closed) { win.focus(); return; }
    win = window.open("", "ggo-classroom-timer", "width=260,height=520,resizable=yes");
    if (!win) { alert("The timer window was blocked. Allow pop-ups for this site and try again."); return; }
    build(win);
  });

  /** Vintage's analogue face: a brass clock with an enamel dial, sixty minute marks, a red-pencil wedge for the time left and a blued hand. */
  function brassClock(frac, text, done) {
    const R = 33, p = (a, r) => `${(50 + r * Math.sin(a)).toFixed(2)} ${(52 - r * Math.cos(a)).toFixed(2)}`, a = frac * 2 * Math.PI;
    let ticks = "";
    for (let k = 0; k < 60; k++) { const q = (k * Math.PI) / 30, big = k % 5 === 0; ticks += `<path d="M${p(q, big ? 28.5 : 31)}L${p(q, R)}" stroke="#33240a" stroke-width="${big ? 1.3 : 0.5}"/>`; }
    const wedge = frac >= 0.9999 ? `<circle cx="50" cy="52" r="27" fill="#a63a2a" opacity=".3"/>` : frac > 0 ? `<path d="M50 52L${p(0, 27)}A27 27 0 ${frac > 0.5 ? 1 : 0} 1 ${p(a, 27)}Z" fill="#a63a2a" opacity=".3"/>` : "";
    return `<svg viewBox="0 0 100 104"><defs><linearGradient id="br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a6"/><stop offset=".5" stop-color="#c9a04e"/><stop offset="1" stop-color="#76541a"/></linearGradient><linearGradient id="br2" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f6e2a6"/><stop offset=".6" stop-color="#b48a3a"/><stop offset="1" stop-color="#76541a"/></linearGradient><radialGradient id="en" cx=".45" cy=".35" r=".75"><stop offset="0" stop-color="#fffef8"/><stop offset="1" stop-color="#efe2bd"/></radialGradient></defs>
<ellipse cx="50" cy="99.5" rx="30" ry="2.5" fill="#000" opacity=".3"/><path d="M27 84l-7 14M73 84l7 14" stroke="url(#br)" stroke-width="6" stroke-linecap="round"/><path d="M41 9a9 7 0 0 1 18 0" fill="none" stroke="#c9a04e" stroke-width="3"/>
<circle cx="50" cy="52" r="42" fill="url(#br)" stroke="#5f4414" stroke-width=".7"/><circle cx="50" cy="52" r="38" fill="url(#br2)"/><circle cx="50" cy="52" r="35" fill="url(#en)" stroke="#5f4414" stroke-width=".6"/>
${wedge}${ticks}<text x="50" y="69" text-anchor="middle" font-size="9.5" font-weight="700" fill="${done ? "#a63a2a" : "#2b2118"}" style="font-family:var(--font-heading)">${text}</text><path d="M50 52L${p(a, 27)}" stroke="#24406b" stroke-width="2" stroke-linecap="round"/><path d="M50 52L${p(a + Math.PI, 7)}" stroke="#24406b" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="52" r="2.8" fill="url(#br)" stroke="#5f4414" stroke-width=".4"/></svg>`;
  }

  // ----- the pop-out window -----
  function build(w) {
    const d = w.document;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><title>Classroom Timer</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>');
    d.close();

    // copy the app's stylesheets (absolute URLs) so every theme works
    document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
      const n = d.createElement("link");
      n.rel = "stylesheet";
      n.href = l.href;
      d.head.appendChild(n);
    });
    const st = d.createElement("style");
    st.textContent = `
html, body { height: 100%; }
body { margin: 0; display: flex; flex-direction: column; gap: 8px; padding: 8px; box-sizing: border-box; background: var(--paper); color: var(--ink); font-family: var(--font-body); overflow: hidden; }
body::before { display: none !important; }
.t-tabs { display: flex; flex-wrap: wrap; gap: 4px; flex: none; }
/* the clock keeps a size set by the window's width; a taller window shows more presets instead */
.stage { flex: 0 1 auto; height: min(50vw, 46vh); min-height: 64px; container-type: size; display: flex; flex-direction: column; align-items: center; justify-content: center; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--card-shadow); }
.stage .dg { font-family: var(--font-heading); font-weight: 700; font-size: min(22cqw, 52cqh); line-height: 1; color: var(--green-dark); }
.stage .nm { font-size: min(6cqw, 10cqh); color: var(--ink-soft); margin-top: 2%; }
.stage svg { width: min(88cqw, 82cqh); height: min(88cqw, 82cqh); }
.stage.done .dg, .stage.done svg { color: var(--marker); animation: tblink .7s steps(2) infinite; }
@keyframes tblink { 50% { opacity: .25; } }
body.flash { animation: tflash .5s steps(2, jump-none) infinite; }
body.flash .stage { animation: tflash .5s steps(2, jump-none) infinite; }
@keyframes tflash { 0% { background: var(--paper); } 100% { background: color-mix(in srgb, var(--marker) 80%, #ffffff); } }
body.flash .stage .dg, body.flash .stage svg { color: var(--ink); animation: none; }
.btn-ghost { background: var(--card); color: var(--green-dark); border: 1.5px solid var(--green); }
.btn-ghost:hover { background: var(--green); color: #fff; }
[data-theme="vintage"] .btn-ghost { background: linear-gradient(#fbefc9, #ecd58e); color: #3b2a14; border: 1.5px solid #a9803a; }
[data-theme="vintage"] .btn-ghost:hover { background: linear-gradient(#f4c96b, #d9962e); color: #2b2118; }
/* Vintage: a brass clock on the desk. Digital: a case with a cream face; analogue: a round clock with feet (drawn below) */
[data-structure="desk"] body:not(.flash) { background: #3e4a2b radial-gradient(ellipse at 70% 0, rgba(255,240,190,.16), transparent 60%); }
[data-structure="desk"] .btn { font-family: var(--font-body); font-weight: 700; text-transform: none; letter-spacing: 0; }
[data-structure="desk"] .btn-primary { background: linear-gradient(#e6c987, #cfa956); color: #33240a; border: 1px solid #7a5a1e; }
[data-structure="desk"] .t-tabs .btn-primary { background: #fffaea; }
[data-structure="desk"] .t-grid .btn-ghost, [data-structure="desk"] .t-pe { background: #f4e8c8; color: #33240a; border: 1px solid #a98f5a; box-shadow: 0 1px 2px rgba(0,0,0,.4); }
[data-structure="desk"] .stage { position: relative; border: 0; border-radius: 14px 14px 6px 6px; background: linear-gradient(135deg, #f3dc9a, #c9a04e 45%, #8b6722); box-shadow: inset 0 0 0 1px #5f4414, inset 0 2px 1px rgba(255,250,225,.7), 0 3px 8px rgba(0,0,0,.5); }
[data-structure="desk"] .stage::before { content: ""; position: absolute; inset: 11px; border-radius: 7px 7px 3px 3px; background: radial-gradient(ellipse at 50% 30%, #fffdf3, #f3e7c4); box-shadow: inset 0 2px 7px rgba(60,36,10,.5), 0 1px 0 rgba(255,250,225,.6); }
[data-structure="desk"] .stage > * { position: relative; }
[data-structure="desk"] .stage .dg { color: #2b2118; }
[data-structure="desk"] .stage.analog { background: none; box-shadow: none; }
[data-structure="desk"] .stage.analog::before { display: none; }
[data-structure="desk"] .stage.analog svg { width: 100cqw; height: 100cqh; }
[data-structure="desk"] .stage.done .dg { color: #a63a2a; }
.t-row { display: flex; gap: 6px; flex: none; }
.t-row .btn { flex: 1; }
.t-foot { flex-wrap: wrap; }
.t-foot .btn { flex: 1 1 auto; white-space: nowrap; }
.t-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; flex: 1 1 auto; min-height: 44px; overflow: auto; align-content: start; }
@media (min-width: 460px) { .t-grid { grid-template-columns: repeat(3, 1fr); } }
@media (min-width: 640px) { .t-grid { grid-template-columns: repeat(4, 1fr); } }
/* narrow windows: tighter spacing and smaller labels so nothing gets cut off */
@media (max-width: 240px) {
  body { padding: 5px; gap: 5px; }
  .t-row, .t-grid { gap: 4px; }
  .btn { padding: 6px 4px !important; font-size: .8rem !important; letter-spacing: 0 !important; min-width: 0; }
  .t-grid .btn { font-size: .9rem !important; }
  .t-tabs .btn { font-size: .7rem !important; padding: 4px 6px !important; }
}
.t-grid .btn { padding: 8px 6px; font-size: 1rem; }
.t-pe { display: flex; gap: 2px; align-items: center; border: 1px solid var(--line); border-radius: var(--radius-small); background: var(--card); padding: 2px; }
.t-pe span { flex: 1; text-align: center; }
.t-add { display: flex; gap: 6px; grid-column: 1 / -1; }
.t-add input { flex: 1; min-width: 0; }`;
    d.head.appendChild(st);

    const el = (tag, cls, text) => { const e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const button = (label, cls, fn) => { const b = el("button", cls || "btn btn-ghost btn-small", label); b.type = "button"; b.addEventListener("click", fn); return b; };

    let flashUntil = 0, timers = [mkTimer(1)], sel = 0, nextN = 2, editing = false, ctx = null;
    function mkTimer(n) { return { name: `Timer ${n}`, total: 0, remaining: 0, running: false, endAt: 0, done: false }; }
    const audio = () => {
      try {
        const AC = w.AudioContext || w.webkitAudioContext;
        ctx = ctx || new AC();
        if (ctx.state === "suspended") ctx.resume();
      } catch (e) {}
    };
    const popChime = chimeEl(d); d.body.appendChild(popChime);
    // the chime: the pop-out's <audio>; if refused, the main page's; if that is refused too, Web Audio
    async function chime() {
      if (!prefs.chime) return;
      if (await playEl(popChime)) return;
      if (await playEl(mainChime)) return;
      audio();
      if (!ctx) return;
      if (ctx.state !== "running") { try { await Promise.race([ctx.resume(), new Promise((r) => w.setTimeout(r, 400))]); } catch (e) {} }
      [0, 0.4, 0.8].forEach((o, i) => {
        const osc = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + o;
        osc.frequency.value = 880 + i * 220;
        osc.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        osc.start(t); osc.stop(t + 0.4);
      });
    }

    const tabs = el("div", "t-tabs");
    const stage = el("div", "stage");
    const controls = el("div", "t-row");
    const grid = el("div", "t-grid");
    const foot = el("div", "t-row t-foot");
    d.body.append(tabs, stage, controls, grid, foot);
    d.body.addEventListener("click", () => { flashUntil = 0; });

    let tabBtns = [], startBtn = null;

    function renderTabs() {
      tabs.textContent = ""; tabBtns = [];
      timers.forEach((t, i) => {
        const b = button("", "btn btn-small " + (i === sel ? "btn-primary" : "btn-ghost"), () => { sel = i; renderAll(); });
        tabBtns.push(b); tabs.appendChild(b);
      });
      tabs.appendChild(button("+", "btn btn-ghost btn-small", () => { timers.push(mkTimer(nextN++)); sel = timers.length - 1; renderAll(); }));
      if (timers.length > 1) tabs.appendChild(button("Remove", "btn btn-ghost btn-small", () => { timers.splice(sel, 1); sel = Math.max(0, sel - 1); renderAll(); }));
    }
    function renderControls() {
      controls.textContent = "";
      startBtn = button("Start", "btn btn-primary", () => {
        audio();
        const t = timers[sel];
        if (t.running) { t.remaining = Math.max(0, t.endAt - Date.now()); t.running = false; }
        else {
          if (t.remaining <= 0) t.remaining = t.total;
          if (t.remaining <= 0) return;
          t.done = false; t.endAt = Date.now() + t.remaining; t.running = true;
        }
        paint();
      });
      controls.append(startBtn, button("Reset", "btn btn-ghost", () => {
        const t = timers[sel]; t.running = false; t.done = false; t.remaining = t.total; paint();
      }));
    }
    function renderGrid() {
      grid.textContent = "";
      presets.forEach((sec, i) => {
        if (!editing) {
          grid.appendChild(button(fmt(sec * 1000), "btn btn-ghost", () => {
            audio();
            const t = timers[sel];
            t.total = t.remaining = sec * 1000; t.done = false; t.endAt = Date.now() + t.remaining; t.running = true;
            paint();
          }));
          return;
        }
        const box = el("div", "t-pe");
        const mv = (dir) => { const j = i + dir; if (j < 0 || j >= presets.length) return; [presets[i], presets[j]] = [presets[j], presets[i]]; write(LS_P, presets); renderGrid(); };
        box.append(button("◀", "btn btn-ghost btn-small", () => mv(-1)), el("span", "", fmt(sec * 1000)), button("▶", "btn btn-ghost btn-small", () => mv(1)),
          button("✕", "btn btn-ghost btn-small", () => { presets.splice(i, 1); write(LS_P, presets); renderGrid(); }));
        grid.appendChild(box);
      });
      if (editing) {
        const add = el("div", "t-add");
        const inp = el("input"); inp.type = "text"; inp.placeholder = "e.g. 2:00 or 10 (minutes)";
        const go = () => { const s = parse(inp.value); if (!s) { inp.focus(); return; } presets.push(s); write(LS_P, presets); renderGrid(); };
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        add.append(inp, button("Add", "btn btn-primary btn-small", go));
        grid.appendChild(add);
      }
    }
    function renderFoot() {
      foot.textContent = "";
      foot.append(
        button(`Chime: ${prefs.chime ? "On" : "Off"}`, "btn btn-ghost btn-small", () => { prefs.chime = !prefs.chime; write(LS_F, prefs); if (prefs.chime) { audio(); chime(); } renderFoot(); }), // turning it on plays it once (a sound check)
        button(`Display: ${prefs.analog ? "Analogue" : "Digital"}`, "btn btn-ghost btn-small", () => { prefs.analog = !prefs.analog; write(LS_F, prefs); renderFoot(); paint(); }),
        button(editing ? "Done" : "Edit presets", "btn btn-ghost btn-small", () => { editing = !editing; renderFoot(); renderGrid(); })
      );
    }
    function renderAll() { renderTabs(); renderControls(); renderGrid(); renderFoot(); paint(); }

    function paint() {
      timers.forEach((t, i) => { if (tabBtns[i]) tabBtns[i].textContent = `${t.name} · ${fmt(t.remaining)}`; });
      const t = timers[sel];
      if (startBtn) startBtn.textContent = t.running ? "Pause" : "Start";
      stage.classList.toggle("done", t.done);
      d.body.classList.toggle("flash", Date.now() < flashUntil);
      const desk = document.documentElement.dataset.structure === "desk"; // Vintage: a brass desk clock
      stage.classList.toggle("analog", prefs.analog);
      if (!prefs.analog) {
        stage.innerHTML = `<div class="dg">${fmt(t.remaining)}</div><div class="nm"></div>`;
      } else {
        const frac = t.total > 0 ? Math.min(1, t.remaining / t.total) : 0, a = frac * 2 * Math.PI;
        const x = 50 + 42 * Math.sin(a), y = 50 - 42 * Math.cos(a);
        const wedge = frac >= 0.9999 ? `<circle cx="50" cy="50" r="42" style="fill:var(--green);opacity:.45"/>`
          : frac > 0 ? `<path d="M50 50 L50 8 A42 42 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z" style="fill:var(--green);opacity:.45"/>` : "";
        let ticks = "";
        for (let k = 0; k < 12; k++) { const r = (k * Math.PI) / 6; ticks += `<line x1="${50 + 38 * Math.sin(r)}" y1="${50 - 38 * Math.cos(r)}" x2="${50 + 42 * Math.sin(r)}" y2="${50 - 42 * Math.cos(r)}" stroke="currentColor" stroke-width="1"/>`; }
        if (desk) { stage.innerHTML = brassClock(frac, fmt(t.remaining), t.done); return; }
        stage.innerHTML = `<svg viewBox="0 0 100 100" style="color:var(--ink)"><circle cx="50" cy="50" r="44" style="fill:none;stroke:var(--line)" stroke-width="1.5"/>${wedge}${ticks}<line x1="50" y1="50" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" style="stroke:var(--green-dark)" stroke-width="2" stroke-linecap="round"/><circle cx="50" cy="50" r="2.5" style="fill:var(--green-dark)"/><text x="50" y="72" text-anchor="middle" font-size="9" style="fill:var(--ink);font-family:var(--font-heading)">${fmt(t.remaining)}</text></svg>`;
      }
    }

    // ticking (runs inside the pop-out window) + theme sync. A browser slows the timers of a window that is covered,
    // minimised or in the background (Chrome: to once a minute after 5 minutes), which could hold the chime back;
    // a small worker's ticks are not slowed that way, so it also checks for a finished timer.
    const check = () => {
      const now = Date.now();
      timers.forEach((t) => {
        if (!t.running) return;
        t.remaining = t.endAt - now;
        if (t.remaining <= 0) { t.remaining = 0; t.running = false; t.done = true; flashUntil = Date.now() + 15000; chime(); }
      });
    };
    try {
      const wk = new w.Worker(w.URL.createObjectURL(new w.Blob(["setInterval(function () { postMessage(0); }, 250);"], { type: "text/javascript" })));
      wk.onmessage = check;
      w.addEventListener("pagehide", () => wk.terminate());
    } catch (e) {}
    w.setInterval(() => {
      check();
      const root = d.documentElement, src = document.documentElement;
      ["data-theme", "data-textsize", "data-structure"].forEach((a) => {
        const v = src.getAttribute(a);
        if (v) root.setAttribute(a, v); else root.removeAttribute(a);
      });
      paint();
    }, 250);

    renderAll();
  }
})();
