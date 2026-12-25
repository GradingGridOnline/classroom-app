// ===== Seating Chart as a datapad (same layout and look as the journal pad and Scoring → Quiz Bank) =====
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
  const VIEWS = [["fit", "⤡ Fit", "Squeeze the whole room into the screen"], ["wide", "⇔ Wide", "Spread the desks across the full width (the screen scrolls)"], ["expand", "⤢ Expand screen", "Desks across the full width, and the page grows down to show the whole room"]];
  let view = "fit"; try { const v = localStorage.getItem("ggo-seat-view"); if (VIEWS.some((x) => x[0] === v)) view = v; } catch (e) {}
  const vb = mk("span", "sc-viewbtn");
  const label = () => vb.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === view; b.className = `btn btn-small ${on ? "btn-primary" : "btn-ghost"}`; b.setAttribute("aria-pressed", String(on)); });
  VIEWS.forEach(([k, t, tip]) => { const b = mk("button", "", t); b.type = "button"; b.dataset.v = k; b.title = tip;
    b.addEventListener("click", () => { view = k; try { localStorage.setItem("ggo-seat-view", view); } catch (e) {} label(); fitSoon(); }); vb.appendChild(b); });
  label();
  const dlabel = mk("span", "jr-pad-dlabel", "Seating arrangement"), dhint = mk("span", "sc-dethint", "Click a student in the index, then a desk. Click a seated desk to unseat.");
  dhint.title = dhint.textContent;
  const done = mk("button", "btn btn-primary btn-small sc-done"); done.type = "button"; done.hidden = true;
  // the unseated list can be put away: the arrangement then takes the full width (kept for next time)
  let listOff = false; try { listOff = localStorage.getItem("ggo-seat-list") === "off"; } catch (e) {}
  const lb = mk("button", "btn btn-ghost btn-small sc-listbtn"); lb.type = "button";
  const howTo = () => (listOff ? "Show the unseated students to seat one. Click a seated desk to unseat." : "Click a student in the index, then a desk. Click a seated desk to unseat.");
  function paintList() {
    const n = parseInt((ucount || {}).textContent, 10) || 0;
    screen.classList.toggle("sc-nolist", listOff);
    lb.textContent = listOff ? `▸ Show unseated (${n})` : "◂ Hide unseated";
    lb.title = listOff ? "Show the list of unseated students beside the chart" : "Hide the list of unseated students: the chart gets the full width";
    lb.setAttribute("aria-expanded", String(!listOff));
  }
  lb.addEventListener("click", () => { listOff = !listOff; try { localStorage.setItem("ggo-seat-list", listOff ? "off" : "on"); } catch (e) {} paintList(); toolMode(); });
  dh.append(lb, dlabel, dhint, vb, done);
  const db = mk("div", "jr-pad-detbody sc-body");
  // messages (Auto-Fill, Save, Memory Banks…) get their own strip under the header, never on top of the desks
  const sbar = mk("div", "sc-statusbar"); sbar.hidden = true;
  if (status) {
    const x = mk("button", "sc-statusx", "✕"); x.type = "button"; x.title = "Dismiss"; x.setAttribute("aria-label", "Dismiss message");
    x.addEventListener("click", () => { status.textContent = ""; });
    sbar.append(status, x);
    new MutationObserver(() => { const on = !!status.textContent.trim(); if (sbar.hidden === !on) return; sbar.hidden = !on; fitSoon(); })
      .observe(status, { childList: true, characterData: true, subtree: true });
    sbar.hidden = !status.textContent.trim();
  }
  db.appendChild(grid);
  if (front) db.appendChild(front);
  // Set Up Desks and Keep Students Apart open in place of the arrangement (not in a box under the pad)
  const deskSetup = $("desk-setup"), sepSetup = $("sep-setup");
  [deskSetup, sepSetup].forEach((x) => { if (x) db.appendChild(x); });
  det.append(dh, sbar, db);
  screen.append(list, det);
  // Pop-out look (Settings): "theme" follows the app's theme; "bright" / "dark" draw the pop-out in a plain neutral style (popout.js reads it)
  const LOOKS = ["theme", "bright", "dark"];
  let look = "theme"; try { const v = localStorage.getItem("ggo-seat-look"); if (LOOKS.includes(v)) look = v; } catch (e) {}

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
  // Group highlight: a slim stepper bar to the right of the list moves a highlight from group to group —
  // with the keyboard's arrow keys, its ▲ / ▼ buttons, dragging (or clicking) along its track, or the mouse wheel over it
  let ghl = false; try { ghl = localStorage.getItem("ggo-group-hl") === "1"; } catch (e) {}
  let ghCur = null; // the group shown
  const ghb = mk("button", "", ""); ghb.type = "button";
  ghb.title = "When on, a bar beside the list moves a highlight from group to group (arrow keys, ▲ / ▼, drag, or the mouse wheel)";
  gvb.prepend(ghb);
  const ghTable = () => document.querySelector(".group-list-table");
  const ghGroups = () => { const t = ghTable(); if (!t) return []; return [...new Set([...t.querySelectorAll("tbody tr[data-group]")].map((r) => r.dataset.group))].sort((a, b) => Number(a) - Number(b) || String(a).localeCompare(String(b))); };
  // the bar: ▲ · a track with one segment per group · ▼
  const ghBar = mk("div", "gh-bar"); ghBar.tabIndex = 0; ghBar.setAttribute("role", "slider"); ghBar.setAttribute("aria-label", "Highlighted group");
  const ghUp = mk("button", "gh-arrow", "▲"), ghDown = mk("button", "gh-arrow", "▼"), ghTrack = mk("div", "gh-track");
  ghUp.type = ghDown.type = "button"; ghUp.title = "Previous group (↑)"; ghDown.title = "Next group (↓)";
  ghBar.append(ghUp, ghTrack, ghDown);
  const ghSet = (g, scroll) => {
    const t = ghTable(), list = ghGroups();
    if (!t) return;
    if (!list.length) { ghCur = null; } else if (!list.includes(g)) ghCur = list[0]; else ghCur = g;
    t.querySelectorAll("tbody tr").forEach((r) => r.classList.toggle("gh-hit", ghl && ghCur !== null && r.dataset.group === ghCur));
    ghTrack.querySelectorAll(".gh-seg").forEach((x) => x.classList.toggle("on", x.dataset.g === ghCur));
    ghBar.setAttribute("aria-valuetext", ghCur ? `Group ${ghCur}` : "No groups");
    if (scroll && ghCur) { const first = t.querySelector(`tbody tr[data-group="${CSS.escape(ghCur)}"]`); if (first) first.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  };
  const ghStep = (d) => { const list = ghGroups(); if (!list.length) return; const i = Math.max(0, list.indexOf(ghCur)); ghSet(list[Math.min(list.length - 1, Math.max(0, i + d))], true); };
  const ghBuild = () => { // the track's segments, one per group
    const list = ghGroups();
    ghTrack.textContent = "";
    const t = ghTable(), rows = t ? [...t.querySelectorAll("tbody tr")] : [];
    list.forEach((g) => { const x = mk("div", "gh-seg", g); x.dataset.g = g; x.title = `Group ${g}`; x.style.flexGrow = String(rows.filter((r) => r.dataset.group === g).length || 1); ghTrack.appendChild(x); });
    if (!list.length) ghTrack.appendChild(mk("div", "gh-empty", "—"));
    ghFit();
    ghSet(ghCur, false);
  };
  // like a scrollbar beside the table: ▲ by the headings, each group's segment beside its rows, ▼ by the Copy-all row
  const ghFit = () => {
    const t = ghTable(); if (!t || ghBar.hidden) return;
    const th = t.tHead ? t.tHead.offsetHeight : 0, tb = t.tBodies[0] ? t.tBodies[0].offsetHeight : 0, tf = t.tFoot ? t.tFoot.offsetHeight : 0;
    ghUp.style.height = `${Math.max(26, th)}px`; ghDown.style.height = `${Math.max(26, tf)}px`;
    ghTrack.style.height = `${Math.max(60, tb)}px`;
    ghBar.style.marginTop = th < 26 ? `${th - 26}px` : "0";
  };
  window.addEventListener("resize", () => { if (ghl) ghFit(); });
  ghUp.addEventListener("click", () => ghStep(-1)); ghDown.addEventListener("click", () => ghStep(1));
  ghBar.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); ghStep(-1); }
    else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); ghStep(1); }
    else if (e.key === "Home") { e.preventDefault(); const l = ghGroups(); ghSet(l[0], true); }
    else if (e.key === "End") { e.preventDefault(); const l = ghGroups(); ghSet(l[l.length - 1], true); }
  });
  ghBar.addEventListener("wheel", (e) => { e.preventDefault(); ghStep(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  // drag (or click) along the track: the group under the pointer
  const ghAt = (y) => { const segs = [...ghTrack.querySelectorAll(".gh-seg")]; if (!segs.length) return; let best = segs[0], bd = 1e9; segs.forEach((x) => { const r = x.getBoundingClientRect(), d = Math.abs(y - (r.top + r.height / 2)); if (d < bd) { bd = d; best = x; } }); if (best.dataset.g !== ghCur) ghSet(best.dataset.g, true); };
  ghTrack.addEventListener("pointerdown", (e) => { e.preventDefault(); ghBar.focus(); ghTrack.setPointerCapture(e.pointerId); ghTrack.classList.add("drag"); ghAt(e.clientY); });
  ghTrack.addEventListener("pointermove", (e) => { if (ghTrack.classList.contains("drag")) ghAt(e.clientY); });
  const ghEnd = () => ghTrack.classList.remove("drag");
  ghTrack.addEventListener("pointerup", ghEnd); ghTrack.addEventListener("pointercancel", ghEnd);
  // the arrow keys work anywhere on the Group Assignments page (not while typing in a box)
  document.addEventListener("keydown", (e) => {
    if (!ghl || ghBar.hidden || !ghBar.isConnected || ghBar.offsetParent === null || e.target === ghBar) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement; if (a && a.matches("input, textarea, select, [contenteditable=true]")) return;
    if (e.key === "ArrowUp") { e.preventDefault(); ghStep(-1); } else if (e.key === "ArrowDown") { e.preventDefault(); ghStep(1); }
  });
  // the bar sits to the right of the table (both in one row)
  const ghPlace = () => {
    const t = ghTable(); if (!t) return;
    if (!t.parentElement.classList.contains("gh-wrap")) { const w = mk("div", "gh-wrap"); t.before(w); w.append(t, ghBar); }
    const eb = document.getElementById("group-email-bar"); if (eb && eb.parentElement && eb.parentElement.classList.contains("gh-wrap")) eb.parentElement.before(eb);
  };
  const ghPaint = () => {
    ghb.className = `btn btn-small ${ghl ? "btn-primary" : "btn-ghost"} sc-ghbtn`; ghb.textContent = `◎ Group highlight: ${ghl ? "On" : "Off"}`; ghb.setAttribute("aria-pressed", String(ghl));
    ghPlace(); ghBar.hidden = !ghl;
    const t = ghTable(); if (t) t.classList.toggle("gh-on", ghl);
    ghBuild();
  };
  ghb.addEventListener("click", () => { ghl = !ghl; try { localStorage.setItem("ggo-group-hl", ghl ? "1" : "0"); } catch (e) {} ghPaint(); if (ghl) ghBar.focus({ preventScroll: true }); });
  // the list is redrawn as the chart changes: the bar follows
  const ghObs = new MutationObserver(() => { if (ghl) ghBuild(); });
  const ghTb = document.getElementById("group-list-tbody"); if (ghTb) ghObs.observe(ghTb, { childList: true });
  ghPaint();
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
      dhint.textContent = t ? t[2] : howTo(); dhint.title = dhint.textContent;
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
    paintList();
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
    const desk = document.documentElement.dataset.structure === "desk";
    const h0 = h;
    const edge = (x) => { const c = getComputedStyle(x); return 2 + parseFloat(c.paddingTop) + parseFloat(c.paddingBottom); }; // the thickness of a screen's frame, in themes that have one
    if (desk) h = Math.max(480, window.innerHeight - 64); // Vintage: the plan takes the window's height, the Memory Banks lie below it
    [screen, alt].forEach((x) => { x.style.height = `${h}px`; });
    if (desk) alt.style.height = cur === "groups" && gview === "fit" ? `${h0}px` : ""; // its other pages are as long as their contents (Group Assignments' Fit: the window's height)
    if (screen.hidden) {
      if (desk) return;
      if (cur === "groups" && gview === "full") { // Group Assignments, Full list: the screen grows down to show every student
        const need = [...alt.children].filter((x) => x !== abody).reduce((a, x) => a + x.offsetHeight, 0) + abody.scrollHeight + edge(alt);
        if (need > alt.offsetHeight) alt.style.height = `${need}px`;
      }
      return;
    }
    if (deskSetup && !deskSetup.hidden) { // the drawing grid sizes to the width; the pad grows down to show all of it
      sizeSetup();
      const need = dh.offsetHeight + (sbar.hidden ? 0 : sbar.offsetHeight) + db.scrollHeight + edge(dh.parentElement);
      if (need > screen.offsetHeight) screen.style.height = `${need}px`;
      return;
    }
    screen.classList.toggle("sc-expanded", view === "expand");
    // Wide: the desks spread across the full width at their normal size (the screen scrolls).
    // Fit: the same layout, scaled down so the whole room fits in the screen.
    grid.style.transform = ""; grid.style.marginBottom = ""; grid.style.maxWidth = "none";
    grid.classList.toggle("sc-fit", view === "fit");
    if (view === "expand") { // the pad grows down to show every desk
      const need = dh.offsetHeight + (sbar.hidden ? 0 : sbar.offsetHeight) + db.scrollHeight + edge(dh.parentElement);
      if (need > screen.offsetHeight) screen.style.height = `${need}px`;
      return;
    }
    if (view === "wide") return;
    const cs = getComputedStyle(db);
    const H = db.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (front ? front.offsetHeight + 12 : 0);
    if (desk && grid.offsetHeight < H) { screen.style.height = `${Math.max(420, h - Math.floor(H - grid.offsetHeight))}px`; return; } // a small room: a smaller plan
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
.sc-host .jr-pad-screen.sc-screen.sc-nolist:not(#ggo-none):not(#ggo-nil):not(#ggo-off) { grid-template-columns:minmax(0, 1fr) !important; grid-template-rows:minmax(0, 1fr) !important; }
.sc-host .sc-screen.sc-nolist > .jr-pad-list:not(#ggo-none):not(#ggo-nil) { display:none !important; }
.sc-host .jr-pad-dethead > .sc-listbtn { flex:none !important; text-transform:none; letter-spacing:normal; padding:3px 9px; font-size:.75rem; margin-right:4px; }
.sc-host .jr-pad-listhead > .count-badge { margin-left:auto; flex:none !important; width:auto; }
.sc-host .sc-dethint { font-weight:400; font-size:.75rem; color:var(--ink-soft); text-transform:none; letter-spacing:normal; font-family:inherit; }
.sc-host .sc-rows .unseated-list { list-style:none; margin:0; padding:0; max-height:none; }
.sc-host .sc-rows .unseated-item { margin:0; border:0; border-bottom:1px solid var(--line); border-radius:0; padding:8px 12px; background:none; box-shadow:none; }
.sc-host .sc-rows .unseated-item:hover { background:color-mix(in srgb, var(--green) 8%, transparent); }
.sc-host .sc-rows .unseated-item-selected { box-shadow:inset 3px 0 0 var(--green); }
.sc-host .sc-rows .unseated-empty { padding:12px; color:var(--ink-soft); font-size:.85rem; }
.sc-host .sc-body { display:flex; flex-direction:column; align-items:stretch; gap:8px; }
.sc-host .sc-statusbar { flex:none; display:flex; align-items:flex-start; gap:10px; padding:6px 10px 6px 14px; border-bottom:1px solid var(--line); background:rgba(212,137,26,.08); }
.sc-host .sc-statusbar[hidden] { display:none; }
.sc-host .sc-statusbar #seating-status { flex:1; margin:0; min-height:0; font-size:.85rem; line-height:1.35; }
.sc-host .sc-statusx { flex:none; background:none; border:0; color:inherit; opacity:.7; cursor:pointer; font-size:.9rem; padding:0 2px; line-height:1.35; }
.sc-host .sc-statusx:hover { opacity:1; }
/* the header's how-to line stays on one line (full text on hover) */
.sc-host .jr-pad-dethead .sc-dethint { flex:1 1 auto; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.sc-host .sc-body > .seating-grid { flex:none; width:100%; margin:0 auto; }
.sc-host #seating-grid.sc-fit .desk { min-height:0; aspect-ratio:auto; } /* Fit: desks only as tall as what's on them, then the room is scaled to the screen */
.sc-host #seating-grid.sc-fit .desk:not(.desk-occupied) { min-height:4.5rem; }
.sc-host .sc-viewbtn.sc-gviewbtn { margin-left:auto; }
.sc-host .sc-viewbtn .btn.sc-ghbtn { margin-right:8px; }
.gh-wrap { display:flex; align-items:flex-start; gap:10px; }
.gh-wrap > .group-list-table { flex:1; min-width:0; }
.gh-bar { flex:none; width:34px; display:flex; flex-direction:column; align-items:stretch; gap:0; border-radius:17px; padding:0; background:color-mix(in srgb, var(--ink, #000) 6%, transparent); border:1px solid var(--line, #ccc); outline:none; }
.gh-bar[hidden] { display:none; }
.gh-bar:focus-visible { box-shadow:0 0 0 2px var(--accent, #2b7de9); }
.gh-arrow { flex:none; height:26px; margin:3px; border:0; border-radius:13px; box-sizing:border-box; max-height:calc(100% - 6px); background:color-mix(in srgb, var(--ink, #000) 10%, transparent); color:inherit; font-size:11px; cursor:pointer; }
.gh-arrow:hover { background:color-mix(in srgb, #f39c12 30%, transparent); }
.gh-track { flex:none; min-height:60px; display:flex; flex-direction:column; gap:0; overflow:hidden; cursor:grab; touch-action:none; user-select:none; padding:0 3px; box-sizing:border-box; }
.gh-track.drag { cursor:grabbing; }
.gh-seg { flex:1 1 0; min-height:10px; margin:1px 0; display:flex; align-items:center; justify-content:center; border-radius:8px; font:700 10px/1 system-ui, sans-serif; color:var(--ink-soft, #666); background:color-mix(in srgb, var(--ink, #000) 7%, transparent); transition:background .12s, color .12s, box-shadow .12s; }
.gh-seg.on { background:#f39c12; color:#fff; box-shadow:0 0 0 1px #f39c12; }
.gh-empty { text-align:center; color:var(--ink-soft, #888); }
.group-list-table.gh-on tbody tr { transition: background .12s, box-shadow .12s; }
.group-list-table.gh-on tbody tr.gh-hit > td { background: rgba(255,170,40,.22) !important; }
.group-list-table.gh-on tbody tr.gh-hit > td:first-child { box-shadow: inset 4px 0 0 #f39c12; }
[data-theme="tron-legacy"] .gh-bar { background:rgba(0,217,255,.05); border-color:rgba(0,217,255,.45); box-shadow:0 0 10px rgba(0,217,255,.2); }
[data-theme="tron-legacy"] .gh-arrow { background:rgba(0,217,255,.12); color:#9fe9ff; }
[data-theme="tron-legacy"] .gh-arrow:hover { background:rgba(255,140,26,.3); color:#fff; }
[data-theme="tron-legacy"] .gh-seg { background:rgba(0,217,255,.08); color:#7fcfe0; font-family:"Share Tech Mono", ui-monospace, monospace; }
[data-theme="tron-legacy"] .gh-seg.on { background:#ff8c1a; color:#1a0a00; box-shadow:0 0 12px #ff8c1a; }
[data-theme="tron-legacy"] .group-list-table.gh-on tbody tr.gh-hit > td { background: rgba(255,140,26,.18) !important; color: #ffe2c4; text-shadow: 0 0 6px rgba(255,140,26,.55); }
[data-theme="tron-legacy"] .group-list-table.gh-on tbody tr.gh-hit > td:first-child { box-shadow: inset 4px 0 0 #ff8c1a; }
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
.sc-host .sc-ctl { display:flex; flex-direction:column; }
/* Memory Banks: always 3 across and 2 down; the cards grow and shrink with the screen */
.sc-host .sc-ctlbody .banks-list { display:grid !important; grid-template-columns:repeat(3, minmax(0, 1fr)) !important; gap:8px !important; }
.sc-host .sc-ctlbody .bank-card { min-width:0; }
.sc-host .sc-ctl > .jr-sf-top { height:auto !important; min-height:0; flex-wrap:wrap; row-gap:2px; }
.sc-host .sc-ctlbody .bank-buttons .btn { min-width:0; padding-left:4px; padding-right:4px; overflow:hidden; text-overflow:ellipsis; }
.sc-host .sc-ctl[hidden] { display:none !important; }
.sc-host .jr-pad-screen.sc-alt { display:flex; flex-direction:column; grid-template-columns:none; }
.sc-host .jr-pad-screen[hidden] { display:none !important; }
.sc-host .sc-altbody > * { margin:0 !important; border:0 !important; background:none !important; box-shadow:none !important; }
.sc-host #toggle-seating-settings-btn { display:none; }
.sc-host .sc-altbody .group-list-section > h3, .sc-host .sc-altbody .group-list-section > .hint, .sc-host .sc-altbody .attendance-settings-header > h3 { display:none; }
/* the old collapsible "Group Assignments" section may be saved as collapsed: in the pad it's a page of its own, always open */
.sc-host .sc-altbody .group-list-section.ggo-collapsed > :not(.ggo-sec-head):not(h3):not(.hint) { display:revert !important; }
.sc-host .sc-altbody .group-list-section.ggo-collapsed > .group-list-table, .sc-host .sc-altbody .group-list-section.ggo-collapsed > .gh-wrap > .group-list-table { display:table !important; }
.sc-host .sc-altbody .group-list-section.ggo-collapsed > .gh-wrap { display:flex !important; }
.sc-host .sc-altbody .attendance-settings-header { display:flex; justify-content:flex-end; gap:6px; margin:0 0 6px; padding:0 !important; background:none !important; border:0 !important; box-shadow:none !important; }
.sc-host .sc-ctlbody { flex:1; min-height:0; overflow:auto; }
.sc-host .sc-ctlsub { font-size:.78rem; }
.sc-host .sc-ctlbody .seat-subsection-head { display:none; }
.sc-host .sc-ctlbody > * { margin:0 !important; padding:0 !important; border:0 !important; background:none !important; box-shadow:none !important; }


[data-theme="tron-legacy"] .sc-host .sc-rows .unseated-item { border-bottom-color:rgba(0,217,255,.18); }
[data-theme="tron-legacy"] .sc-host .sc-rows .unseated-item-selected { box-shadow:inset 3px 0 0 #fff; }
[data-theme="tron-legacy"] .sc-host .sc-dethint { color:#7fa9b3; }
[data-theme="tron-legacy"] .sc-host .sc-statusbar { background:rgba(255,179,71,.07); border-bottom-color:rgba(0,217,255,.25); }
/* the Pop-out look switch in Settings */
.sc-lookseg { display:inline-flex; gap:6px; flex-wrap:wrap; margin:4px 0 14px; }
/* the pop-out check-in QR code's place: a little screen with eight spots around the desks */
.sc-qrpick { display:flex; align-items:center; gap:16px; flex-wrap:wrap; margin:4px 0 10px; }
.sc-qrscreen { position:relative; width:220px; height:138px; border:2px solid var(--ink-soft); border-radius:6px; background:color-mix(in srgb, var(--ink) 6%, transparent); }
.sc-qrdesks { position:absolute; left:50%; top:50%; transform:translate(-50%, -50%); display:grid; grid-template-columns:repeat(4, 18px); gap:4px; }
.sc-qrdesks i { display:block; height:11px; border:1px solid var(--ink-soft); border-radius:2px; opacity:.7; }
.sc-qrspot { position:absolute; width:30px; height:30px; padding:0; border:1.5px dashed var(--ink-soft); border-radius:4px; background:transparent; color:var(--ink-soft); font-size:15px; line-height:1; cursor:pointer; opacity:.75; }
.sc-qrspot:hover { opacity:1; border-style:solid; }
.sc-qrspot.on { opacity:1; border:2px solid var(--green); background:var(--green); color:#fff; }
.sc-qr-top-left { top:6px; left:6px; } .sc-qr-top { top:6px; left:calc(50% - 15px); } .sc-qr-top-right { top:6px; right:6px; }
.sc-qr-middle-left { top:calc(50% - 15px); left:6px; } .sc-qr-middle-right { top:calc(50% - 15px); right:6px; }
.sc-qr-bottom-left { bottom:6px; left:6px; } .sc-qr-bottom { bottom:6px; left:calc(50% - 15px); } .sc-qr-bottom-right { bottom:6px; right:6px; }
.sc-qrside { display:flex; flex-direction:column; align-items:flex-start; gap:6px; }
[data-theme="tron-legacy"] .sc-qrspot.on { background:#00d9ff; border-color:#00d9ff; color:#00121a; }
[data-theme="tron-legacy"] .sc-qrscreen { border-color:rgba(0,217,255,.55); }
`;
  document.head.appendChild(css);
  window.SeatingPad = { fit: fitSoon, show: (k) => { cur = k; show(); } };
  // Pop-out desk outlines: thin (the theme's own) / medium / thick (popout.js reads it)
  const OUTLINES = ["thin", "medium", "thick"];
  let outline = "thin"; try { const v = localStorage.getItem("ggo-seat-outline"); if (OUTLINES.includes(v)) outline = v; } catch (e) {}
  window.SeatingLook = {
    get: () => look, set: (v) => { if (!LOOKS.includes(v)) return; look = v; try { localStorage.setItem("ggo-seat-look", v); } catch (e) {} },
    getOutline: () => outline, setOutline: (v) => { if (!OUTLINES.includes(v)) return; outline = v; try { localStorage.setItem("ggo-seat-outline", v); } catch (e) {} },
    // the phone check-in QR code on the pop-out: where (off / top-left … bottom-right), how big, and whether only during check-in time
    getQr: () => { try { return localStorage.getItem("ggo-seat-qr") || "off"; } catch (e) { return "off"; } },
    setQr: (v) => { try { localStorage.setItem("ggo-seat-qr", v); } catch (e) {} },
    getQrSize: () => { try { return localStorage.getItem("ggo-seat-qrsize") || "medium"; } catch (e) { return "medium"; } },
    setQrSize: (v) => { try { localStorage.setItem("ggo-seat-qrsize", v); } catch (e) {} },
    getQrOnlyOpen: () => { try { return localStorage.getItem("ggo-seat-qronly") !== "0"; } catch (e) { return true; } },
    setQrOnlyOpen: (v) => { try { localStorage.setItem("ggo-seat-qronly", v ? "1" : "0"); } catch (e) {} },
    /** What the pop-out shows: { url, title, state } or null (check-in off for this course / not during its time). */
    qrNow() {
      const CI = window.AttCheckIn; if (!CI || !window.AttendanceModule || !window.SeatingModule || AttendanceModule.currentCourseId !== SeatingModule.currentCourseId) return null;
      const c = AttendanceModule.settings && AttendanceModule.settings.checkin;
      if (!c || !c.token || c.open === false) return null;
      const now = new Date(), ws = CI.windows().sort((x, y) => new Date(x.from) - new Date(y.from));
      const cur = ws.find((w) => new Date(w.from) <= now && now <= new Date(w.to)), next = ws.find((w) => new Date(w.from) > now);
      if (!cur && this.getQrOnlyOpen()) return null;
      const t = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return { url: CI.url(c.token), state: cur ? `Open until ${t(cur.to)}` : next ? `Opens ${new Date(next.from).toDateString() === now.toDateString() ? t(next.from) : new Date(next.from).toLocaleString([], { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : "Not open" };
    },
  };
})();
