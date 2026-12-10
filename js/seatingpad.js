// ===== Seating Chart as a datapad (same layout and look as the journal pad and Class Material → Quizzes) =====
// Index (left): the unseated students. Information (right): the desks and the seating arrangement.
// The screen at the bottom always holds the Memory Banks. The pills along the bottom edge switch the big screen between
// the seating chart, Group Assignments and Seating Settings. The existing parts are MOVED into the pad (not rebuilt), so everything that draws them by id
// (renderSeating, renderBanks, the toolbar, print, pop-out) keeps working. Load AFTER app.js, seatingtoolbar.js, seatingprint.js.
(function () {
  const panel = document.getElementById("seating-panel");
  if (!panel || panel.querySelector(".sc-pad")) return;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };

  const toolbar = panel.querySelector(".panel-toolbar.module-toolbar") || panel.querySelector(".panel-toolbar");
  const hint = [...panel.children].find((x) => x.matches && x.matches("p.hint"));
  const layout = panel.querySelector(".seating-layout");
  const unseatedPanel = panel.querySelector(".unseated-panel");
  const grid = $("seating-grid");
  const front = panel.querySelector(".front-label");
  const banks = panel.querySelector(".banks-section");
  const groups = panel.querySelector(".group-list-section");
  const settings = $("seating-settings");
  const status = $("seating-status");
  if (!toolbar || !grid || !unseatedPanel) return;

  // ----- the pad -----
  panel.classList.add("cmq-host", "sc-host");
  const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad sc-pad");
  const head = mk("div", "jr-stage-head");
  const headR = mk("span", "sc-headr");
  head.append(mk("span", "", "Seating Chart"), headR);

  const stack = mk("div", "jr-pad-stack");
  const cmd = mk("div", "jr-pad-cmd");
  const ch = mk("div", "jr-pad-cmdhead"); ch.appendChild(mk("span", "", "Command"));
  cmd.append(ch, toolbar);

  const screen = mk("div", "jr-pad-screen sc-screen");
  const list = mk("div", "jr-pad-list");
  const lh = mk("div", "jr-pad-listhead");
  const ucount = $("unseated-count");
  lh.append(mk("span", "", "Unseated"));
  if (ucount) lh.appendChild(ucount);
  const rows = mk("div", "jr-pad-rows sc-rows");
  const ul = $("unseated-list"); if (ul) rows.appendChild(ul);
  list.append(lh, rows);

  const det = mk("div", "jr-pad-detail");
  const dh = mk("div", "jr-pad-dethead");
  // View: "fit" squeezes the whole room into the screen; "wide" spreads the desks across the full width (the screen scrolls);
  // "expand" spreads them across the full width and makes the pad tall enough to show the whole room (the page scrolls)
  const VIEWS = [["fit", "⤡ Fit", "Squeeze the whole room into the screen"], ["wide", "⇔ Wide", "Spread the desks across the full width (the screen scrolls)"], ["expand", "⤢ Expand screen", "Desks across the full width, and the datapad grows down to show the whole room"]];
  let view = "fit"; try { const v = localStorage.getItem("ggo-seat-view"); if (VIEWS.some((x) => x[0] === v)) view = v; } catch (e) {}
  const vb = mk("span", "sc-viewbtn");
  const label = () => vb.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === view; b.className = `btn btn-small ${on ? "btn-primary" : "btn-ghost"}`; b.setAttribute("aria-pressed", String(on)); });
  VIEWS.forEach(([k, t, tip]) => { const b = mk("button", "", t); b.type = "button"; b.dataset.v = k; b.title = tip;
    b.addEventListener("click", () => { view = k; try { localStorage.setItem("ggo-seat-view", view); } catch (e) {} label(); fitSoon(); }); vb.appendChild(b); });
  label();
  const dlabel = mk("span", "jr-pad-dlabel", "Seating arrangement"), dhint = mk("span", "sc-dethint", "Click a student in the index, then a desk. Click a seated desk to unseat.");
  const done = mk("button", "btn btn-primary btn-small sc-done"); done.type = "button"; done.hidden = true;
  dh.append(dlabel, dhint, vb, done);
  const db = mk("div", "jr-pad-detbody sc-body");
  if (status) db.appendChild(status);
  db.appendChild(grid);
  if (front) db.appendChild(front);
  // Set Up Desks and Keep Students Apart open in place of the arrangement (not in a box under the pad)
  const deskSetup = $("desk-setup"), sepSetup = $("sep-setup");
  [deskSetup, sepSetup].forEach((x) => { if (x) db.appendChild(x); });
  det.append(dh, db);
  screen.append(list, det);
  // Chart look (Settings): "theme" follows the app's theme; "bright" / "dark" draw the desks in a plain neutral style
  const LOOKS = ["theme", "bright", "dark"];
  let look = "theme"; try { const v = localStorage.getItem("ggo-seat-look"); if (LOOKS.includes(v)) look = v; } catch (e) {}
  const applyLook = () => { db.classList.toggle("sc-look-bright", look === "bright"); db.classList.toggle("sc-look-dark", look === "dark"); };
  applyLook();

  // ----- the big screen's other pages (Group Assignments, Settings), in the same place as the seating chart -----
  const alt = mk("div", "jr-pad-screen sc-alt"); alt.hidden = true;
  const ah = mk("div", "jr-pad-dethead"), atitle = mk("span", "jr-pad-dlabel"), asub = mk("span", "sc-dethint");
  // Group Assignments view: ⤢ Full list (the screen grows to every student, no Memory Banks) or ⤡ Fit (the window's height, Memory Banks below)
  const GVIEWS = [["full", "⤢ Full list", "Show every student: the screen grows down and the Memory Banks screen hides"], ["fit", "⤡ Fit", "Fit the window (the list scrolls) with the Memory Banks screen below"]];
  let gview = "full"; try { const v = localStorage.getItem("ggo-group-view"); if (GVIEWS.some((x) => x[0] === v)) gview = v; } catch (e) {}
  const gvb = mk("span", "sc-viewbtn sc-gviewbtn");
  const glabel = () => gvb.querySelectorAll("button").forEach((x) => { const on = x.dataset.v === gview; x.className = `btn btn-small ${on ? "btn-primary" : "btn-ghost"}`; x.setAttribute("aria-pressed", String(on)); });
  GVIEWS.forEach(([k, t, tip]) => { const x = mk("button", "", t); x.type = "button"; x.dataset.v = k; x.title = tip;
    x.addEventListener("click", () => { gview = k; try { localStorage.setItem("ggo-group-view", gview); } catch (e) {} glabel(); show(); }); gvb.appendChild(x); });
  glabel();
  ah.append(atitle, asub, gvb);
  const abody = mk("div", "jr-pad-detbody sc-altbody");
  alt.append(ah, abody);
  const PAGES = [["chart", "Seating Chart", null], ["groups", "Group Assignments", groups], ["settings", "Settings", settings]].filter((x) => x[0] === "chart" || x[2]);
  PAGES.forEach(([k, , node]) => { if (node) { node.dataset.scPage = k; abody.appendChild(node); } });
  let cur = "chart"; try { const v = localStorage.getItem("ggo-seat-pill"); if (PAGES.some((x) => x[0] === v)) cur = v; } catch (e) {}

  // ----- the screen at the bottom: Memory Banks -----
  const ctl = mk("div", "jr-sf jr-pad-ctl sc-ctl");
  const ctop = mk("div", "jr-sf-top");
  ctop.append(mk("b", "", "Memory Banks"), mk("span", "hint sc-ctlsub", "Saved arrangements: Load one onto the chart, or Save the chart into a slot (stored when you click Save Seating Chart)."));
  const cbody = mk("div", "sc-ctlbody");
  if (banks) cbody.appendChild(banks);
  ctl.append(ctop, cbody);
  stack.append(cmd, screen, alt, ctl);

  const foot = mk("div", "jr-stage-foot");
  const bars = mk("span", "jr-sf-bars jr-pad-bars"); bars.setAttribute("role", "tablist");
  const footR = mk("span", "");
  PAGES.forEach(([k, label]) => {
    const x = mk("button", "jr-pad-bar"); x.type = "button"; x.dataset.k = k; x.setAttribute("role", "tab");
    x.append(mk("i"), mk("span", "", label));
    x.addEventListener("click", () => { cur = k; try { localStorage.setItem("ggo-seat-pill", k); } catch (e) {} show(); fitSoon(); });
    bars.appendChild(x);
  });
  foot.append(mk("span", "", "Link"), bars, footR);
  wrap.append(head, stack, foot);

  const SUBS = { groups: "Every seated student, by group number. Updates live with the chart.", settings: "" };
  function show() {
    const chart = cur === "chart";
    screen.hidden = !chart; alt.hidden = chart;
    PAGES.forEach(([k, label, node]) => { if (node) node.hidden = k !== cur; if (k === cur) atitle.textContent = label; });
    asub.textContent = SUBS[cur] || "";
    ctl.hidden = cur === "settings" || (cur === "groups" && gview === "full"); // Memory Banks only with the seating chart (and Group Assignments' Fit view)
    gvb.hidden = cur !== "groups";
    if (typeof fitSoon === "function") try { fitSoon(); } catch (e) {}
    bars.querySelectorAll(".jr-pad-bar").forEach((x) => { const on = x.dataset.k === cur; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); });
  }

  // ----- tool screens: Set Up Desks / Keep Students Apart replace the arrangement while open -----
  const TOOLS = [[deskSetup, "Set up desks", "Draw the desks before seating students: drag to add or remove desks; click for one.", "Done — seat students"],
    [sepSetup, "Keep students apart", "Pairs of students Auto-Fill keeps at least one desk apart.", "Done"]].filter((t) => t[0]);
  let lastTool = null, toolSync = false;
  function toolMode() {
    if (toolSync) return; toolSync = true;
    try {
      const open = TOOLS.filter((t) => !t[0].hidden);
      if (open.length > 1) open.filter((t) => t[0] !== lastTool).forEach((t) => { t[0].hidden = true; }); // only one at a time: the newest
      const t = TOOLS.find((x) => !x[0].hidden) || null;
      lastTool = t ? t[0] : null;
      if (t && cur !== "chart") { cur = "chart"; show(); }
      [grid, front].forEach((x) => { if (x) x.hidden = !!t; });
      vb.hidden = !!t; done.hidden = !t;
      dlabel.textContent = t ? t[1] : "Seating arrangement";
      dhint.textContent = t ? t[2] : "Click a student in the index, then a desk. Click a seated desk to unseat.";
      if (t) done.textContent = t[3];
      det.classList.toggle("sc-tooling", !!t);
      fitSoon();
    } finally { toolSync = false; }
  }
  done.addEventListener("click", () => { TOOLS.forEach((t) => { t[0].hidden = true; }); toolMode(); });
  TOOLS.forEach((t) => new MutationObserver(() => { if (!t[0].hidden) lastTool = t[0]; toolMode(); }).observe(t[0], { attributes: true, attributeFilter: ["hidden"] }));

  // put it in place of the old layout
  panel.insertBefore(wrap, panel.firstChild);
  [hint, layout].forEach((x) => { if (x && x.parentNode) x.remove(); });
  show();

  // ----- readouts: seated / unseated -----
  function readouts() {
    const seated = parseInt(($("seated-count") || {}).textContent, 10) || 0, un = parseInt((ucount || {}).textContent, 10) || 0; // "3 / 30"
    headR.textContent = `${seated} seated · ${un} unseated`;
    try { autoSetup(); } catch (e) {}
    footR.textContent = `${seated + un} student${seated + un === 1 ? "" : "s"}`;
  }
  if (typeof window.renderSeating === "function" && !window.renderSeating.__pad) {
    const orig = window.renderSeating;
    window.renderSeating = function () { const r = orig.apply(this, arguments); try { readouts(); autoSetup(); fitSoon(); } catch (e) {} return r; };
    window.renderSeating.__pad = true;
  }
  // a chart where nobody is seated yet starts on Set Up Desks: the desks are drawn before students are placed
  const autoDone = new Set();
  function autoSetup() {
    const S = window.SeatingModule, cid = S && S.currentCourseId;
    if (!cid || autoDone.has(cid) || !deskSetup || panel.hidden) return;
    const seated = S.seatedStudentIds ? S.seatedStudentIds().size : 1, people = ((window.RosterModule && RosterModule.students) || []).length;
    if (!people) return; // roster not loaded yet: decide on a later draw
    autoDone.add(cid);
    if (seated || !deskSetup.hidden) return;
    const btn = [...panel.querySelectorAll(".split-btn > .btn:first-child")].find((x) => x.textContent.trim() === "Set Up Desks");
    if (btn) setTimeout(() => btn.click(), 0);
  }
  new MutationObserver(readouts).observe(ucount || head, { childList: true, characterData: true, subtree: true });
  readouts();

  // ----- the journal pad's Tron styling, scoped to this pad -----
  function mirror() {
    if (document.getElementById("sc-pad-mirror")) return;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return setTimeout(mirror, 500);
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, ".sc-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "sc-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
  }
  mirror();

  // ----- the pad fits the window -----
  function fit() {
    if (panel.hidden || !wrap.offsetHeight) return;
    const vis = screen.hidden ? alt : screen;
    const ring = 8, top = wrap.getBoundingClientRect().top + window.scrollY, rest = wrap.offsetHeight - vis.offsetHeight;
    let h = window.innerHeight - top - rest - ring - 8;
    if (h < 380) h = window.innerHeight - rest - ring * 2 - 12; // starts low on the page: fill the window instead
    h = Math.max(380, Math.floor(h));
    [screen, alt].forEach((x) => { x.style.height = `${h}px`; });
    if (screen.hidden) {
      if (cur === "groups" && gview === "full") { // Group Assignments, Full list: the screen grows down to show every student
        const need = [...alt.children].filter((x) => x !== abody).reduce((a, x) => a + x.offsetHeight, 0) + abody.scrollHeight + 2;
        if (need > alt.offsetHeight) alt.style.height = `${need}px`;
      }
      return;
    }
    if (deskSetup && !deskSetup.hidden) { // the drawing grid sizes to the width; the pad grows down to show all of it
      sizeSetup();
      const need = dh.offsetHeight + db.scrollHeight + 2;
      if (need > screen.offsetHeight) screen.style.height = `${need}px`;
      return;
    }
    screen.classList.toggle("sc-expanded", view === "expand");
    // Wide: the desks spread across the full width at their normal size (the screen scrolls).
    // Fit: the same layout, scaled down so the whole room fits in the screen.
    grid.style.transform = ""; grid.style.marginBottom = ""; grid.style.maxWidth = "none";
    grid.classList.toggle("sc-fit", view === "fit");
    if (view === "expand") { // the pad grows down to show every desk
      const need = dh.offsetHeight + db.scrollHeight + 2;
      if (need > screen.offsetHeight) screen.style.height = `${need}px`;
      return;
    }
    if (view === "wide") return;
    const cs = getComputedStyle(db);
    const H = db.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (front ? front.offsetHeight + 12 : 0) - (status && status.textContent ? status.offsetHeight + 8 : 0);
    const G = grid.offsetHeight, k = G > 0 ? Math.min(1, H / G) : 1;
    if (k < 1) { grid.style.transformOrigin = "top center"; grid.style.transform = `scale(${k})`; grid.style.marginBottom = `${-Math.ceil(G * (1 - k))}px`; }
  }
  // Set Up Desks: the drawing grid grows with the screen's width (cells keep their desk shape, 30 : 26)
  function sizeSetup() {
    const g = deskSetup.querySelector(".ds-grid"); if (!g) return;
    const n = Math.round(Math.sqrt(g.children.length)) || 1, gap = 4;
    const cs = getComputedStyle(db);
    const W = db.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 8;
    const other = [...deskSetup.children].filter((x) => x !== g).reduce((a, x) => a + x.offsetHeight, 0);
    let w = (W - gap * (n - 1)) / n;
    w = Math.max(30, Math.min(64, Math.floor(w)));
    deskSetup.style.setProperty("--ds-n", n);
    deskSetup.style.setProperty("--ds-w", `${w}px`);
    deskSetup.style.setProperty("--ds-h", `${Math.round(w * 26 / 30)}px`);
    deskSetup.style.setProperty("--ds-f", `${Math.max(.7, w / 40).toFixed(2)}rem`);
  }
  // the grid is redrawn on every change: keep it sized
  if (deskSetup) new MutationObserver(() => { if (!deskSetup.hidden) { sizeSetup(); fitSoon(); } }).observe(deskSetup, { childList: true });
  // the group list is redrawn as seats change: keep the screen sized to it
  { const gt = $("group-list-tbody"); if (gt) new MutationObserver(() => { if (cur === "groups") fitSoon(); }).observe(gt, { childList: true }); }
  let q = false;
  function fitSoon() { if (q) return; q = true; requestAnimationFrame(() => { q = false; fit(); }); }
  window.addEventListener("resize", fitSoon);
  new MutationObserver(() => { if (!panel.hidden) { try { autoSetup(); } catch (e) {} fitSoon(); } }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  toolMode();
  fitSoon();

  const css = mk("style");
  css.textContent = `
.sc-host .sc-pad .jr-pad-cmd .panel-toolbar { margin:0; }
.sc-host .jr-pad-screen.sc-screen { grid-template-columns:minmax(220px, 24%) 1fr; }
.sc-host .jr-pad-listhead > .count-badge { margin-left:auto; flex:none !important; width:auto; }
.sc-host .sc-dethint { font-weight:400; font-size:.75rem; color:var(--ink-soft); text-transform:none; letter-spacing:normal; font-family:inherit; }
.sc-host .sc-rows .unseated-list { list-style:none; margin:0; padding:0; max-height:none; }
.sc-host .sc-rows .unseated-item { margin:0; border:0; border-bottom:1px solid var(--line); border-radius:0; padding:8px 12px; background:none; box-shadow:none; }
.sc-host .sc-rows .unseated-item:hover { background:color-mix(in srgb, var(--green) 8%, transparent); }
.sc-host .sc-rows .unseated-item-selected { box-shadow:inset 3px 0 0 var(--green); }
.sc-host .sc-rows .unseated-empty { padding:12px; color:var(--ink-soft); font-size:.85rem; }
.sc-host .sc-body { display:flex; flex-direction:column; align-items:stretch; gap:8px; }
.sc-host .sc-body > #seating-status { align-self:stretch; margin:0; min-height:0; }
.sc-host .sc-body > #seating-status:empty { display:none; }
.sc-host .sc-body > .seating-grid { flex:none; width:100%; margin:0 auto; }
.sc-host #seating-grid.sc-fit .desk { min-height:0; aspect-ratio:auto; } /* Fit: desks only as tall as what's on them, then the room is scaled to the screen */
.sc-host #seating-grid.sc-fit .desk:not(.desk-occupied) { min-height:4.5rem; }
.sc-host .sc-viewbtn.sc-gviewbtn { margin-left:auto; }
.sc-host .sc-viewbtn { margin-left:10px; flex:none !important; display:inline-flex; gap:4px; }
.sc-host .sc-viewbtn .btn { text-transform:none; letter-spacing:normal; padding:3px 9px; font-size:.75rem; }
.sc-host .sc-expanded .sc-body { overflow:visible; }
.sc-host .sc-body > .front-label { margin:4px 0 0; text-align:center; }
.sc-host .sc-body > .front-label[hidden], .sc-host .sc-body > .seating-grid[hidden], .sc-host .sc-viewbtn[hidden], .sc-host .sc-gviewbtn[hidden], .sc-host .sc-done[hidden] { display:none !important; }
.sc-host .sc-pad .jr-pad-detail > .jr-pad-dethead > .jr-pad-dlabel { white-space:nowrap; flex:none !important; }
.sc-host .sc-body > #sep-setup > div:first-child > strong, .sc-host .sc-body > #sep-setup > div:first-child > .btn-primary { display:none; } /* the screen's heading and Done say it */
.sc-host .sc-done { margin-left:auto; flex:none !important; text-transform:none; letter-spacing:normal; padding:3px 10px; font-size:.78rem; }
.sc-host .sc-body > #desk-setup, .sc-host .sc-body > #sep-setup { margin:0 !important; border:0 !important; background:none !important; padding:0 !important; }
.sc-host .sc-body > #desk-setup > .hint:first-child { display:none; } /* the screen's heading says it */
.sc-host .sc-body > #desk-setup .ds-grid { margin:6px auto; gap:4px; grid-template-columns:repeat(var(--ds-n, 12), var(--ds-w, 30px)) !important; }
.sc-host .sc-body > #desk-setup .ds-cell { width:var(--ds-w, 30px); height:var(--ds-h, 26px); font-size:var(--ds-f, .7rem); border-radius:6px; }
.sc-host .sc-body > #desk-setup .ds-front { font-size:.95rem; }
.sc-host .sc-body > #desk-setup .ds-front { text-align:center; min-width:0; width:auto; }
.sc-host .sc-body > #desk-setup .ds-size { justify-content:center; }
.sc-host .sc-ctl { max-height:260px; display:flex; flex-direction:column; }
.sc-host .sc-ctl[hidden] { display:none !important; }
.sc-host .jr-pad-screen.sc-alt { display:flex; flex-direction:column; grid-template-columns:none; }
.sc-host .jr-pad-screen[hidden] { display:none !important; }
.sc-host .sc-altbody > * { margin:0 !important; border:0 !important; background:none !important; box-shadow:none !important; }
.sc-host #toggle-seating-settings-btn { display:none; }
.sc-host .sc-altbody .group-list-section > h3, .sc-host .sc-altbody .group-list-section > .hint, .sc-host .sc-altbody .attendance-settings-header > h3 { display:none; }
/* the old collapsible "Group Assignments" section may be saved as collapsed: in the pad it's a page of its own, always open */
.sc-host .sc-altbody .group-list-section.ggo-collapsed > :not(.ggo-sec-head):not(h3):not(.hint) { display:revert !important; }
.sc-host .sc-altbody .group-list-section.ggo-collapsed > .group-list-table { display:table !important; }
.sc-host .sc-altbody .attendance-settings-header { display:flex; justify-content:flex-end; gap:6px; margin:0 0 6px; padding:0 !important; background:none !important; border:0 !important; box-shadow:none !important; }
.sc-host .sc-ctlbody { flex:1; min-height:0; overflow:auto; }
.sc-host .sc-ctlsub { font-size:.78rem; }
.sc-host .sc-ctlbody .seat-subsection-head { display:none; }
.sc-host .sc-ctlbody > * { margin:0 !important; padding:0 !important; border:0 !important; background:none !important; box-shadow:none !important; }


[data-theme="tron-legacy"] .sc-host .sc-rows .unseated-item { border-bottom-color:rgba(0,217,255,.18); }
[data-theme="tron-legacy"] .sc-host .sc-rows .unseated-item-selected { box-shadow:inset 3px 0 0 #fff; }
[data-theme="tron-legacy"] .sc-host .sc-dethint { color:#7fa9b3; }
/* ----- Chart look: neutral bright / neutral dark (whatever the app theme) ----- */
.sc-host .sc-body.sc-look-bright { --paper:#f3f3f1; --card:#ffffff; --ink:#1f2328; --ink-soft:#656b73; --line:#c9ccd1; --green:#2f6db5; --green-dark:#22528a; --marker:#d4891a; --font-body:-apple-system, "Segoe UI", Roboto, sans-serif; --radius-small:6px; --focus-glow:none; --glow:none;
  background:#ffffff !important; color:#1f2328; border-radius:8px; padding:12px !important; }
.sc-host .sc-body.sc-look-dark { --paper:#2a2d32; --card:#363a40; --ink:#eef0f3; --ink-soft:#a6acb5; --line:#4c5159; --green:#8ab4e8; --green-dark:#b9d2f2; --marker:#e6a64a; --font-body:-apple-system, "Segoe UI", Roboto, sans-serif; --radius-small:6px; --focus-glow:none; --glow:none;
  background:#1d1f23 !important; color:#eef0f3; border-radius:8px; padding:12px !important; }
.sc-host .sc-body[class*="sc-look-"]::before, .sc-host .sc-body[class*="sc-look-"]::after { display:none !important; }
.sc-host .sc-body[class*="sc-look-"] .desk, .sc-host .sc-body[class*="sc-look-"] .desk * { text-shadow:none !important; font-family:var(--font-body) !important; letter-spacing:normal; }
.sc-host .sc-body[class*="sc-look-"] .desk { box-shadow:none !important; text-transform:none; }
.sc-host .sc-body[class*="sc-look-"] .desk-empty { background:var(--paper) !important; border:1px dashed var(--line) !important; color:var(--ink-soft) !important; }
.sc-host .sc-body[class*="sc-look-"] .desk-occupied { background:var(--card) !important; border:1px solid var(--ink-soft) !important; color:var(--ink) !important; }
.sc-host .sc-body[class*="sc-look-"] .desk-empty:hover, .sc-host .sc-body[class*="sc-look-"] .desk-occupied:hover { border-color:var(--green) !important; }
.sc-host .sc-body[class*="sc-look-"] .desk-inactive { background:transparent !important; border:1px dashed var(--line) !important; }
.sc-host .sc-body[class*="sc-look-"] .desk-locked { border-style:double !important; border-width:3px !important; }
.sc-host .sc-body.sc-look-bright .desk-grouped.desk-empty, .sc-host .sc-body.sc-look-bright .desk-grouped.desk-occupied { background:hsl(var(--group-hue), 70%, 85%) !important; border:2px solid hsl(var(--group-hue), 55%, 42%) !important; color:#1f2328 !important; }
.sc-host .sc-body.sc-look-dark .desk-grouped.desk-empty, .sc-host .sc-body.sc-look-dark .desk-grouped.desk-occupied { background:hsl(var(--group-hue), 35%, 30%) !important; border:2px solid hsl(var(--group-hue), 60%, 62%) !important; color:#f3f4f6 !important; }
.sc-host .sc-body[class*="sc-look-"] .desk-group-input, .sc-host .sc-body[class*="sc-look-"] .desk-label-box { background:var(--card) !important; color:var(--ink-soft) !important; border-color:var(--line) !important; box-shadow:none !important; }
.sc-host .sc-body[class*="sc-look-"] .front-label, .sc-host .sc-body[class*="sc-look-"] #seating-status { color:var(--ink-soft) !important; text-shadow:none !important; font-family:var(--font-body) !important; letter-spacing:.05em; }
/* the Chart look switch in Settings */
.sc-lookseg { display:inline-flex; gap:6px; flex-wrap:wrap; margin:4px 0 14px; }
`;
  document.head.appendChild(css);
  window.SeatingPad = { fit: fitSoon, show: (k) => { cur = k; show(); } };
  window.SeatingLook = { get: () => look, set: (v) => { if (!LOOKS.includes(v)) return; look = v; try { localStorage.setItem("ggo-seat-look", v); } catch (e) {} applyLook(); } };
})();
