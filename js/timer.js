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

  /** Vintage's analogue face: a brass clock with an aged paper dial, old printed numerals and a railway minute track.
   *  The hands show the time left as a clock would (minute hand on the 1 = 5 minutes; an hour hand for timers of an hour or
   *  more); the red band round the edge is the share of the timer that is left. */
  function brassClock(frac, ms, hours, text, done) {
    const s = Math.max(0, Math.ceil(ms / 1000)), cx = 50, cy = 50, T = 2 * Math.PI;
    const p = (a, r) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
    let track = "", nums = "";
    for (let k = 0; k < 60; k++) { const q = (k * T) / 60; track += `<path d="M${p(q, k % 5 ? 32 : 31.4)}L${p(q, 34)}" stroke="#2b2118" stroke-width="${k % 5 ? 0.3 : 0.9}"/>`; }
    for (let n = 1; n <= 12; n++) { const q = (n * T) / 12, x = cx + 25.6 * Math.sin(q), y = cy - 25.6 * Math.cos(q); nums += `<text x="${x.toFixed(2)}" y="${(y + 3.3).toFixed(2)}" text-anchor="middle" font-size="9.6"${n > 9 ? ' letter-spacing="-.5"' : ""}>${n}</text>`; }
    const band = frac >= 0.9999 ? `<circle cx="${cx}" cy="${cy}" r="33" fill="none" stroke="#a63a2a" stroke-width="2" opacity=".75"/>` : frac > 0 ? `<path d="M${p(0, 33)}A33 33 0 ${frac > 0.5 ? 1 : 0} 1 ${p(frac * T, 33)}" fill="none" stroke="#a63a2a" stroke-width="2" opacity=".75"/>` : "";
    const hand = (turn, d, w) => `<g transform="rotate(${((turn % 1) * 360).toFixed(2)} ${cx} ${cy})"><path d="${d}" fill="#1f1a14" stroke="#1f1a14" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
    const spade = (len) => { const b = cy - len * 0.62, tip = cy - len; return `M${cx - 0.5} ${cy + 6}L${cx + 0.5} ${cy + 6}L${cx + 0.45} ${b + 2}C${cx + 3.2} ${b + 1} ${cx + 2} ${b - 2.6} ${cx + 0.35} ${b - 4.4}L${cx} ${tip}L${cx - 0.35} ${b - 4.4}C${cx - 2} ${b - 2.6} ${cx - 3.2} ${b + 1} ${cx - 0.45} ${b + 2}Z`; };
    return `<svg viewBox="4 6 92 92"><defs><linearGradient id="br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a6"/><stop offset=".5" stop-color="#c9a04e"/><stop offset="1" stop-color="#76541a"/></linearGradient><linearGradient id="br2" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f6e2a6"/><stop offset=".6" stop-color="#b48a3a"/><stop offset="1" stop-color="#76541a"/></linearGradient><radialGradient id="pap" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#fbf3da"/><stop offset=".65" stop-color="#f1e3ba"/><stop offset="1" stop-color="#d9c08a"/></radialGradient></defs>
<ellipse cx="50" cy="95.5" rx="29" ry="2" fill="#000" opacity=".3"/><path d="M28 81l-6 12M72 81l6 12" stroke="url(#br)" stroke-width="5" stroke-linecap="round"/><circle cx="22" cy="93" r="2.8" fill="url(#br)"/><circle cx="78" cy="93" r="2.8" fill="url(#br)"/>
<circle cx="50" cy="50" r="42" fill="url(#br)" stroke="#5f4414" stroke-width=".7"/><circle cx="50" cy="50" r="38.6" fill="url(#br2)"/><circle cx="50" cy="50" r="36.8" fill="#f6efdb" stroke="#5f4414" stroke-width=".5"/><circle cx="50" cy="50" r="35" fill="url(#pap)"/>
${band}<circle cx="50" cy="50" r="34" fill="none" stroke="#2b2118" stroke-width=".3"/><circle cx="50" cy="50" r="32" fill="none" stroke="#2b2118" stroke-width=".3"/>${track}
<g fill="#1f1a14" style="font-family:'Old Standard TT','Bodoni MT','Didot','Times New Roman',serif;font-weight:400">${nums}</g>
<text x="50" y="${s % 3600 > 1200 && s % 3600 < 2400 ? 39.5 : 65.5}" text-anchor="middle" font-size="6.2" fill="${done ? "#a63a2a" : "#4a3a24"}" style="font-family:'Old Standard TT','Times New Roman',serif;font-weight:700">${text}</text>
${hours ? hand(s / 43200, spade(18), 0.3) : ""}${hand(s / 3600, spade(27), 0.3)}${hand(s / 60, `M${cx} ${cy + 8}L${cx} ${cy - 30}`, 0.6)}<circle cx="50" cy="50" r="2.6" fill="url(#br)" stroke="#3b2a14" stroke-width=".4"/></svg>`;
  }

  /** Vintage's digital face: a flip clock. One pack of cards each for (hours,) minutes and seconds; a changed number's card falls. */
  function flipClock(d) {
    const mk = (cls, tag) => { const n = d.createElement(tag || "div"); n.className = cls; return n; };
    const root = mk("fc"); let cards = [];
    const half = (cls, v) => { const h = mk(`fc-half ${cls}`), b = d.createElement("b"); b.textContent = v; h.appendChild(b); return h; };
    const build = (n) => {
      root.textContent = ""; root.classList.toggle("h", n > 2); root.appendChild(mk("fc-base")); cards = [];
      for (let i = 0; i < n; i++) {
        if (i) { const post = mk("fc-post"); post.append(d.createElement("i"), d.createElement("i")); root.appendChild(post); }
        const c = mk("fc-card"); c.v = null; root.appendChild(c); cards.push(c);
      }
    };
    const set = (c, v) => {
      if (c.v === v) return;
      const old = c.v; c.v = v; c.textContent = "";
      if (old === null) { c.append(half("fc-top", v), half("fc-bot", v)); return; }
      const falling = half("fc-top fc-leaf", old), landing = half("fc-bot fc-leaf", v);
      c.append(half("fc-top", v), half("fc-bot", old), falling, landing);
      landing.addEventListener("animationend", () => { if (landing.isConnected) { c.textContent = ""; c.append(half("fc-top", v), half("fc-bot", v)); } });
      if (d.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) { c.textContent = ""; c.append(half("fc-top", v), half("fc-bot", v)); }
    };
    return { root, show(text) {
      const parts = text.split(":");
      if (parts.length !== cards.length) build(parts.length);
      parts.forEach((v, i) => set(cards[i], v));
      root.setAttribute("role", "img"); root.setAttribute("aria-label", text);
    } };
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
/* Vintage: a clock on the desk. Digital: flip cards on a wooden base; analogue: a brass clock with an old printed face (both drawn below) */
[data-structure="desk"] body:not(.flash) { background: #3e4a2b radial-gradient(ellipse at 70% 0, rgba(255,240,190,.16), transparent 60%); }
[data-structure="desk"] .btn { font-family: var(--font-body); font-weight: 700; text-transform: none; letter-spacing: 0; }
[data-structure="desk"] .btn-primary { background: linear-gradient(#e6c987, #cfa956); color: #33240a; border: 1px solid #7a5a1e; }
[data-structure="desk"] .t-tabs .btn-primary { background: #fffaea; }
[data-structure="desk"] .t-grid .btn-ghost, [data-structure="desk"] .t-pe { background: #f4e8c8; color: #33240a; border: 1px solid #a98f5a; box-shadow: 0 1px 2px rgba(0,0,0,.4); }
[data-structure="desk"] .stage { border: 0; background: none; box-shadow: none; }
[data-structure="desk"] .stage svg { width: 100cqw; height: 100cqh; }
/* the flip clock: sizes in --u, so it fills the stage at any window size */
.fc { --u: min(calc(100cqw / 106), calc(100cqh / 60)); position: relative; display: flex; align-items: center; justify-content: center; padding: calc(4 * var(--u)) 0 calc(13 * var(--u)); }
.fc.h { --u: min(calc(100cqw / 154), calc(100cqh / 60)); }
.fc-base { position: absolute; left: 50%; bottom: 0; width: calc(100% - 14 * var(--u)); height: calc(8 * var(--u)); transform: translateX(-50%); border-radius: calc(1 * var(--u)); box-shadow: 0 calc(1.2 * var(--u)) calc(2.5 * var(--u)) rgba(0,0,0,.5), inset 0 calc(.5 * var(--u)) 0 rgba(255,225,180,.35), inset 0 calc(-1 * var(--u)) calc(1 * var(--u)) rgba(0,0,0,.35);
  background: repeating-linear-gradient(1.5deg, rgba(40,18,4,.22) 0 1px, transparent 1px 4px, rgba(255,210,160,.07) 4px 5px, transparent 5px 9px), linear-gradient(#9a6238, #6d4022); }
.fc-post { position: relative; z-index: 3; flex: none; align-self: stretch; width: calc(9 * var(--u)); margin: calc(-2.5 * var(--u)) calc(2 * var(--u)) calc(-6 * var(--u)); border-radius: calc(.8 * var(--u)); background: linear-gradient(90deg, #7a5a1e, #f6e2a6 28%, #d9b767 52%, #a57c30 78%, #5f4414); box-shadow: 0 0 calc(1.5 * var(--u)) rgba(0,0,0,.5); }
/* the arms at its top, whose fingers hold the cards back */
.fc-post::before { content: ""; position: absolute; top: calc(.8 * var(--u)); left: calc(-8 * var(--u)); right: calc(-8 * var(--u)); height: calc(2 * var(--u)); border-radius: calc(.5 * var(--u)); background: linear-gradient(#f3dc9a, #a57c30); box-shadow: 0 calc(.4 * var(--u)) calc(.8 * var(--u)) rgba(0,0,0,.4); }
.fc-post i { position: absolute; top: calc(1.6 * var(--u)); width: calc(1.6 * var(--u)); height: calc(5 * var(--u)); background: linear-gradient(90deg, #f3dc9a, #a57c30); border-radius: 0 0 calc(.8 * var(--u)) calc(.8 * var(--u)); box-shadow: 0 calc(.4 * var(--u)) calc(.6 * var(--u)) rgba(0,0,0,.35); }
.fc-post i:first-child { left: calc(-7.6 * var(--u)); } .fc-post i:last-child { right: calc(-7.6 * var(--u)); }
.fc-card { --r: calc(1.6 * var(--u)); --p1: #fffdf6; --p2: #f1e9d3; position: relative; flex: none; width: calc(41 * var(--u)); height: calc(40 * var(--u)); perspective: calc(150 * var(--u)); font: 700 calc(29.5 * var(--u))/calc(40 * var(--u)) "Helvetica Neue", Helvetica, Arial, sans-serif; letter-spacing: -.03em; color: #2c2a26; text-align: center; font-variant-numeric: tabular-nums; }
/* the pack of cards waiting behind */
.fc-card::before { content: ""; position: absolute; inset: calc(1 * var(--u)) 0 0; border-radius: var(--r); background: #e6dcc0; box-shadow: 0 calc(.8 * var(--u)) 0 #fbf5e2, 0 calc(1 * var(--u)) 0 #b8a985, 0 calc(1.7 * var(--u)) 0 #f4ecd4, 0 calc(1.9 * var(--u)) 0 #b0a07c, 0 calc(2.6 * var(--u)) 0 #ece2c6, 0 calc(2.8 * var(--u)) 0 #a5956f, 0 calc(4.5 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.45); }
.fc-half { position: absolute; left: 0; right: 0; height: 50%; overflow: hidden; backface-visibility: hidden; }
.fc-half b { position: absolute; left: 0; right: 0; height: 200%; font-weight: inherit; }
.fc-top { top: 0; border-radius: var(--r) var(--r) 0 0; background: linear-gradient(var(--p1), var(--p2)); transform-origin: 50% 100%; }
.fc-top b { top: 0; }
.fc-bot { bottom: 0; border-radius: 0 0 var(--r) var(--r); background: linear-gradient(#faf4e2, var(--p1) 30%, var(--p2)); transform-origin: 50% 0; }
.fc-bot b { bottom: 0; }
/* the fold, and the drum it turns on */
.fc-card::after { content: ""; position: absolute; z-index: 5; left: calc(-1 * var(--u)); right: calc(-1 * var(--u)); top: calc(50% - 3 * var(--u)); height: calc(6 * var(--u)); background: linear-gradient(#2c2a26, #6b675d 45%, #1c1a17) 0 0 / calc(1.8 * var(--u)) 100% no-repeat, linear-gradient(#2c2a26, #6b675d 45%, #1c1a17) 100% 0 / calc(1.8 * var(--u)) 100% no-repeat, linear-gradient(rgba(30,25,15,.75), rgba(30,25,15,.75)) 50% 50% / 100% max(1px, calc(.35 * var(--u))) no-repeat; border-radius: calc(.6 * var(--u)); }
.fc-leaf { z-index: 2; }
.fc-leaf.fc-top { animation: fcdown .22s ease-in forwards; } .fc-leaf.fc-bot { transform: rotateX(90deg); animation: fcland .2s .22s ease-out forwards; }
@keyframes fcdown { to { transform: rotateX(-90deg); filter: brightness(.75); } }
@keyframes fcland { from { transform: rotateX(90deg); filter: brightness(1.1); } to { transform: rotateX(0); } }
.stage.done .fc-card { color: #a63a2a; } .stage.done .fc-half b { animation: tblink .7s steps(2) infinite; }
@media (prefers-reduced-motion: reduce) { .fc-leaf { display: none; } }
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

    let tabBtns = [], startBtn = null, flip = null;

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
      const desk = document.documentElement.dataset.structure === "desk"; // Vintage: a clock on the desk
      if (desk && !prefs.analog) {
        flip = flip || flipClock(d);
        if (stage.firstChild !== flip.root) { stage.textContent = ""; stage.appendChild(flip.root); }
        flip.show(fmt(t.remaining));
      } else if (!prefs.analog) {
        stage.innerHTML = `<div class="dg">${fmt(t.remaining)}</div><div class="nm"></div>`;
      } else {
        const frac = t.total > 0 ? Math.min(1, t.remaining / t.total) : 0, a = frac * 2 * Math.PI;
        const x = 50 + 42 * Math.sin(a), y = 50 - 42 * Math.cos(a);
        const wedge = frac >= 0.9999 ? `<circle cx="50" cy="50" r="42" style="fill:var(--green);opacity:.45"/>`
          : frac > 0 ? `<path d="M50 50 L50 8 A42 42 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z" style="fill:var(--green);opacity:.45"/>` : "";
        let ticks = "";
        for (let k = 0; k < 12; k++) { const r = (k * Math.PI) / 6; ticks += `<line x1="${50 + 38 * Math.sin(r)}" y1="${50 - 38 * Math.cos(r)}" x2="${50 + 42 * Math.sin(r)}" y2="${50 - 42 * Math.cos(r)}" stroke="currentColor" stroke-width="1"/>`; }
        if (desk) { stage.innerHTML = brassClock(frac, t.remaining, t.total >= 3600000, fmt(t.remaining), t.done); return; }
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
