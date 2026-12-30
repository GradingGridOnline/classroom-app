// ===== Class Material and Scoring: screens as long as their contents =====
// The index and the information have no scroll bars of their own: both reach down to the bottom of the window, and grow
// further when there is more in them, so only the browser scrolls. Whichever of the two is shorter stays in view while
// you scroll along the longer one. Used by classmaterial.js, classmaterial-quiz.js, prescalcpad.js, papergrader.js and
// scoringpad.js: PadGrow.fit(pad) after each drawing. (The full-screen views keep their own scrolling.) Load BEFORE those.
(function () {
  const GAP = 8; // space kept above a part that stays in view
  const seen = new WeakMap(); // pad → its watcher
  const lastKey = new Map(); // tool or section → the page its information showed last
  let pickedAt = 0; // when something in the index (or ◂ ▸ Next) was last clicked, and the page not scrolled by hand since

  const px = (v) => parseFloat(v) || 0;
  const inFlow = (n) => { if (n.nodeType !== 1) return false; const c = getComputedStyle(n); return c.display !== "none" && c.position !== "fixed" && c.position !== "absolute"; };
  /** How much of the page lies below an element: what comes after it, and the edges of everything around it. */
  function below(node) {
    let sum = 0;
    for (let n = node; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n), p = n.parentElement;
      sum += Math.max(0, px(cs.marginBottom));
      if (n !== node) sum += px(cs.paddingBottom) + px(cs.borderBottomWidth);
      const pc = p && getComputedStyle(p);
      if (n === document.body || !p || (pc.display !== "block" && pc.display !== "flow-root" && !/column/.test(pc.flexDirection))) continue;
      const bottom = n.getBoundingClientRect().bottom;
      for (let s = n.nextElementSibling; s; s = s.nextElementSibling) if (inFlow(s) && s.getBoundingClientRect().top >= bottom - 2) sum += s.offsetHeight + px(getComputedStyle(s).marginTop) + px(getComputedStyle(s).marginBottom);
    }
    return Math.ceil(sum);
  }

  /** Keeps the shorter column in view (each of its parts sticks at its own place). A column taller than the window moves
   *  along until its end is in view. */
  function stick(col, on, rest) {
    const kids = [...col.children].filter(inFlow);
    let y = 0; const at = kids.map((k) => { const c = getComputedStyle(k); y += px(c.marginTop); const t = y; y += k.offsetHeight + px(c.marginBottom); return t; });
    const free = col.clientHeight - y;
    on = on && free > 30;
    const room = window.innerHeight - rest, top = y + GAP <= room ? GAP : room - y - GAP;
    kids.forEach((k, i) => { k.classList.toggle("pad-st", on); if (on) k.style.setProperty("--pad-top", `${Math.round(top + at[i])}px`); });
    return { h: y, on, fits: y + GAP <= room };
  }

  const again = new WeakSet();
  function fit(pad) {
    fit1(pad);
    if (pad && !again.has(pad)) { again.add(pad); setTimeout(() => { again.delete(pad); fit1(pad); }, 90); } // (once more when the drawing has settled)
  }
  function fit1(pad) {
    if (!pad || !pad.isConnected || !pad.offsetHeight) return;
    const host = pad.parentElement;
    if (host && /(^| )(pcp-v-full|pg-fullmode)( |$)/.test(host.className)) return;
    const screen = [...pad.querySelectorAll(":scope > .jr-pad-stack > .jr-pad-screen")].filter((x) => x.offsetHeight || x.offsetWidth).pop(); // (the last: a page covering the others)
    if (!screen) return;
    pad.classList.add("pad-grow");
    // down to the bottom of the window
    const top = pad.getBoundingClientRect().top + window.scrollY, own = pad.offsetHeight - screen.offsetHeight, after = below(pad);
    const h = `${Math.max(240, Math.floor(window.innerHeight - top - own - after))}px`;
    if (screen.style.minHeight !== h) screen.style.minHeight = h;
    // margins that reach outside the pad can leave a few pixels too many: no scroll bar for those
    const extra = document.documentElement.scrollHeight - window.innerHeight;
    if (extra > 0 && extra <= 40 && screen.offsetHeight <= parseFloat(h) + 1) screen.style.minHeight = `${Math.max(240, parseFloat(h) - extra)}px`;
    if (screen.style.height && screen.style.height !== "auto") screen.style.height = "";
    // the shorter column stays in view
    const list = screen.querySelector(":scope > .jr-pad-list"), det = screen.querySelector(":scope > .jr-pad-detail");
    if (det) {
      const two = list && list.offsetHeight && Math.abs(list.getBoundingClientRect().top - det.getBoundingClientRect().top) < 4;
      const rest = Math.max(0, pad.getBoundingClientRect().bottom - screen.getBoundingClientRect().bottom) + after;
      if (list) stick(list, two, rest);
      const d = stick(det, two, rest);
      // wide tables: the information scrolls sideways (only then)
      const db = det.querySelector(":scope > .jr-pad-detbody");
      if (db) { const wide = db.scrollWidth > det.clientWidth + 2; if (db.classList.contains("pad-wide") !== wide && (wide || !db.classList.contains("pad-wide") || db.scrollWidth <= db.clientWidth + 2)) db.classList.toggle("pad-wide", wide); }
      // another page was opened while its top is off the screen (and it can't stay in view as a whole): go up to it
      const id = host && (host.dataset.pcpTool || host.id || host.className.split(" ").slice(0, 3).join(" ")), key = db && (db.dataset.key || db.dataset.k || "");
      const turned = key && lastKey.has(id) && lastKey.get(id) !== key; if (key) lastKey.set(id, key);
      if ((turned || Date.now() - pickedAt < 20000) && !(d.on && d.fits)) {
        pickedAt = 0;
        setTimeout(() => { if (det.isConnected && det.getBoundingClientRect().top < 0) window.scrollTo({ top: Math.max(0, det.getBoundingClientRect().top + window.scrollY - GAP) }); }, 60);
      }
    }
    if (window.ResizeObserver) { // a section opened, a preview arrived…
      let ro = seen.get(pad);
      if (!ro) { let q = false; ro = new ResizeObserver(() => { if (!pad.isConnected) { ro.disconnect(); return; } if (q) return; q = true; requestAnimationFrame(() => { q = false; fit1(pad); }); }); ro._on = new Set(); seen.set(pad, ro); }
      [list, det].forEach((c) => c && [...c.children].forEach((k) => { if (!ro._on.has(k)) { ro._on.add(k); ro.observe(k); } }));
    }
  }

  document.addEventListener("click", (e) => { const t = e.target; if (t.closest && t.closest("#classmaterial-panel, #scoring-panel") && t.closest(".jr-pad-row, .pg-nav, .pg-next .btn")) pickedAt = Date.now(); }, true);
  ["wheel", "touchmove"].forEach((t) => window.addEventListener(t, () => { pickedAt = 0; }, { passive: true }));

  const P = ":is(#classmaterial-panel, #scoring-panel) .jr-pad.pad-grow:not(#ggo-none)";
  const css = document.createElement("style");
  css.textContent = `
${P} > .jr-pad-stack > .jr-pad-screen { height:auto !important; max-height:none !important; align-items:stretch !important; }
${P}:not(.sg-pad) > .jr-pad-stack > .jr-pad-screen { overflow:clip !important; }
html[data-structure="datapad"] ${P} > .jr-pad-stack > .jr-pad-screen:has(> .jr-pad-list), html[data-structure="desk"] #scoring-panel .jr-pad.pad-grow:not(#ggo-none):not(#ggo-nil) > .jr-pad-stack > .jr-pad-screen { overflow:visible !important; }
${P} .jr-pad-screen > :is(.jr-pad-list, .jr-pad-detail) { position:relative; height:auto !important; max-height:none !important; min-height:0 !important; align-self:stretch !important; display:flex; flex-direction:column; }
${P} .jr-pad-screen > .jr-pad-list { overflow:visible; }
${P} .jr-pad-screen > :is(.jr-pad-list, .jr-pad-detail) > *, ${P} .jr-pad-alt-body { flex:0 0 auto !important; height:auto; max-height:none !important; overflow:visible; }
${P} .jr-pad-alt-body, ${P} .cmf-altbody { overflow:visible !important; }
${P} .jr-pad-rows, ${P} .jr-pad-detbody { min-height:0; overflow:visible !important; }
${P} .jr-pad-detbody.pad-wide { overflow-x:auto !important; overflow-y:hidden !important; }
${P} .jr-pad-screen > * > .pad-st { position:sticky !important; top:var(--pad-top, 8px) !important; z-index:1; }
${P} .jr-pad-screen > * > :is(.jr-pad-listhead, .jr-pad-dethead).pad-st { z-index:4; }
body:has(#course-detail-section:not([hidden]) :is(#classmaterial-panel, #scoring-panel):not([hidden])) .wrap:not(#ggo-none) { padding-bottom:22px; }
${P}.sg-pad > .jr-pad-stack > .sg-screen { display:flex; flex-direction:column; }
${P}.sg-pad > .jr-pad-stack > .sg-screen > .jr-pad-detail { flex:1 0 auto; min-width:0; }
/* a page that covers the others (Stats, Settings, Games played) takes their place; the buttons at the top stay */
${P} .jr-pad-stack > .jr-pad-screen.jr-pad-alt { position:relative !important; inset:auto !important; height:auto !important; }
${P} .jr-pad-stack.jr-pad-alt-on > :not(.jr-pad-alt):not(.jr-pad-cmd) { display:none !important; }
${P} .jr-pad-stack.jr-pad-alt-on > .jr-pad-cmd { visibility:visible !important; }
/* Find comes before the index, which can be long; the page bars stay at the bottom edge of the window */
html:not([data-structure="desk"]) ${P} > .jr-pad-stack:has(> .jr-pad-ctl) { display:flex !important; flex-direction:column; }
html:not([data-structure="desk"]) ${P} > .jr-pad-stack:has(> .jr-pad-ctl) > * { flex:none; }
html:not([data-structure="desk"]) ${P} > .jr-pad-stack > .jr-pad-screen { order:2; }
html:not([data-structure="desk"]) ${P} > .jr-pad-stack > .jr-pad-ctl { order:1; margin-top:0 !important; margin-bottom:var(--gl-gap, 10px) !important; }
html:not([data-structure="desk"]) ${P} > .jr-stage-foot:has(.jr-pad-bar) { position:sticky; bottom:0; z-index:6; background:var(--foot-bg, var(--card)); }
html[data-structure="datapad"] ${P} > .jr-stage-foot:has(.jr-pad-bar) { background:var(--gl-bg), #051821 !important; }
html[data-theme="cyberpunk"] ${P} > .jr-stage-foot:has(.jr-pad-bar) { --foot-bg:linear-gradient(rgba(200,240,245,.62), rgba(200,240,245,.62)) top / 100% 1px no-repeat, #14191b; }
@media (max-width:760px) { ${P} .jr-pad-screen > * > .pad-st { position:static !important; } }
`;
  const add = () => document.head.appendChild(css);
  if (document.readyState === "complete") add(); else { add(); window.addEventListener("load", add); } // last, after the modules' own styles

  window.PadGrow = { fit, below };
})();
