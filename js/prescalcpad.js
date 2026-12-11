// ===== Presentation Calc as a datapad (same layout and look as Class Material → Quizzes) =====
// Index on the left: the projects (click one to see its settings; "Score ▸" opens its Scores), then Shared Projects.
// A project's settings are one scrolling list of numbered, coloured sections, like the Paper Grader's paper information:
// Student Groups, Rubrics, QR Forms (each collapsible). "+ New Project" (Command) adds one. Reuses the page builders in app.js and the
// pad's class names (jr-* / cmq-*), so the Quizzes pad's styling applies; Tron rules are mirrored from the journal.
// Load AFTER app.js, classmaterial-quiz.js and sharedprojects.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return x; };
  const flush = () => { try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {} };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  const PAGES = { scores: "Scores", groups: "Student Groups", rubrics: "Rubrics", templates: "QR Forms", shared: "Shared Projects", settings: "Project settings" };
  const SEC_CLASS = { groups: "pcp-sec-groups", rubrics: "pcp-sec-rubrics", templates: "pcp-sec-qr" };
  // collapsed sections (remembered on this computer)
  const shut = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-pcp-shut") || "[]"); } catch (e) { return []; } })());
  const saveShut = () => { try { localStorage.setItem("ggo-pcp-shut", JSON.stringify([...shut])); } catch (e) {} };
  const MOVABLE = ["groups", "rubrics", "templates"];
  const scrollAt = new Map(); // "toolId|projectId|page" -> scrollTop of the big screen, kept across redraws
  const hosts = new Set();

  function order(cfg) {
    const o = Array.isArray(cfg.padOrder) ? cfg.padOrder.filter((k) => MOVABLE.includes(k)) : [];
    MOVABLE.forEach((k) => { if (!o.includes(k)) o.push(k); });
    return o;
  }

  /** The journal pad's Tron styling, scoped to this pad (the Quizzes pad does the same for Class Material). */
  function mirrorPadCss() {
    if (document.getElementById("pcp-pad-mirror")) return;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, ".pcp-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const st = mk("style"); st.id = "pcp-pad-mirror"; st.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(st);
  }

  function facts(tool, project, key) {
    if (!project) return "";
    const groups = ScoringModule.presentationGroups(tool.id, project.id);
    const cols = ScoringModule.presentationColumns(tool.id, project.id);
    if (key === "scores") return [plural(groups.length, "group"), plural(cols.filter((c) => c.kind !== "peer").length, "rubric column")].join(" · ");
    if (key === "groups") return [plural((project.roster || []).length, "student"), plural(groups.length, "group"), project.sourceBankName ? `from ${project.sourceBankName}` : ""].filter(Boolean).join(" · ");
    if (key === "rubrics") return `${(project.teacherRubrics || []).length} teacher · ${(project.audienceRubrics || []).length} audience`;
    if (key === "templates") return plural((project.scoreUploads || []).length, "data set");
    return "Reuse a project's setup in any course";
  }
  const qrOpen = (project) => !!project && (project.scoreUploads || []).some((u) => u.token);

  function render(tool, container) {
    const cfg = ScoringModule.getPresentationConfig(tool.id);
    // keep the big screen's scroll position through a redraw of the same page
    const old = container.querySelector(".pcp-pad .jr-pad-detbody");
    if (old && old.dataset.key) scrollAt.set(old.dataset.key, old.scrollTop);
    container.innerHTML = "";
    const rerender = () => renderScoringToolView(tool, container);
    mirrorPadCss();
    container.classList.add("cmq-host", "pcp-host");
    hosts.add(container);

    let projectId = presentationToolProject.get(tool.id);
    if (!cfg.projects.some((p) => p.id === projectId)) projectId = cfg.projects.length ? cfg.projects[0].id : null;
    presentationToolProject.set(tool.id, projectId);
    const project = cfg.projects.find((p) => p.id === projectId) || null;
    let page = presentationToolPage.get(tool.id) || "settings";
    let jump = null; // an old page name (Student Groups / Rubrics / QR Forms) opens the settings at that section
    if (MOVABLE.includes(page)) { jump = page; page = "settings"; presentationToolPage.set(tool.id, page); }
    if (!PAGES[page] || (!project && page !== "shared")) page = project ? "settings" : "shared";
    if (!project && !window.SharedProjectsModule) page = "none";

    const addProject = () => {
      const name = prompt("Name for the new project:", `Project ${cfg.projects.length + 1}`);
      if (name === null) return;
      try {
        const p = ScoringModule.addPresentationProject(tool.id, name);
        presentationToolProject.set(tool.id, p.id);
        presentationToolPage.set(tool.id, "settings"); // a new project starts at its settings
      } catch (err) { alert(err.message); return; }
      flush(); rerender();
    };

    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad pcp-pad");
    const head = mk("div", "jr-stage-head");
    head.append(mk("span", "", "Presentation Calc"), mk("span", "", project ? `${project.name} · ${plural(cfg.projects.length, "project")}` : plural(cfg.projects.length, "project")));

    // ----- Command: the open project -----
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", String(cfg.projects.length)), mk("span", "pad-readout-label", "Projects"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const pg = mk("div", "pad-group"); pg.dataset.label = "Project";
    if (project) {
      pg.append(
        b("Rename", () => { const name = prompt("Rename project:", project.name); if (name === null) return; ScoringModule.renamePresentationProject(tool.id, project.id, name); flush(); rerender(); }),
        b("Delete", () => {
          if (!confirm(`Delete the project "${project.name}"? Its groups, rubrics, and scores are removed, and Main Scores items pulling from it lose those scores.`)) return;
          ScoringModule.removePresentationProject(tool.id, project.id); flush(); rerender();
        }, "btn btn-ghost btn-small cmq-danger"));
    } else pg.appendChild(mk("span", "hint", "No project yet"));
    const cr = mk("div", "pad-group"); cr.dataset.label = "Create";
    cr.appendChild(b("+ New Project", addProject, null, "A new project (it appears in the Index)"));
    main.append(pg, cr); bar.append(ro, main); cmd.append(strip, bar);

    // ----- Screen: index + the page -----
    const stack = mk("div", "jr-pad-stack");
    stack.appendChild(cmd);
    const screen = mk("div", "jr-pad-screen");
    const list = mk("div", "jr-pad-list");
    const lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", "Index"));
    const rowsEl = mk("div", "jr-pad-rows");
    const go = (k) => { presentationToolPage.set(tool.id, k); rerender(); };
    const pick = (pid, k) => { presentationToolProject.set(tool.id, pid); presentationToolPage.set(tool.id, k); rerender(); };
    const cat = (label, count) => { const hd = mk("div", "jr-pad-cat pcp-cat"); hd.append(mk("span", "jr-pad-cat-name", label), mk("span", "jr-pad-cat-count", String(count).padStart(2, "0"))); rowsEl.appendChild(hd); };
    cat("Projects", cfg.projects.length);
    if (!cfg.projects.length) rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", "Make one with “+ New Project” above."));
    cfg.projects.forEach((p, i) => {
      const on = p.id === projectId && page !== "shared";
      const r = mk("div", `jr-pad-row jr-pad-full pcp-row pcp-prow${on ? " on" : ""}`); r.tabIndex = 0; r.setAttribute("role", "button"); r.setAttribute("aria-pressed", String(on));
      const top = mk("span", "jr-pad-rowtop");
      top.append(mk("span", "jr-pad-n", String(i + 1).padStart(2, "0")), mk("span", "jr-pad-d", "Project"));
      if (qrOpen(p)) top.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
      const groups = ScoringModule.presentationGroups(tool.id, p.id);
      const sub = [plural(groups.length, "group"), `${(p.teacherRubrics || []).length + (p.audienceRubrics || []).length} rubrics`, plural((p.scoreUploads || []).length, "data set")].join(" · ");
      const sb = b("Score ▸", () => pick(p.id, "scores"), `btn btn-small pcp-scorebtn ${on && page === "scores" ? "btn-primary" : "btn-ghost"}`, "Open this project's Scores");
      const t = mk("span", "jr-pad-t pcp-ptitle", p.name);
      const lo = mk("span", "pcp-plow"); lo.append(mk("span", "jr-pad-s", sub), sb);
      r.append(top, t, lo);
      r.addEventListener("click", () => pick(p.id, "settings"));
      r.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === r) { e.preventDefault(); pick(p.id, "settings"); } });
      rowsEl.appendChild(r);
    });
    if (window.SharedProjectsModule && SharedProjectsModule.buildSection) {
      cat("Library", 1);
      const r = mk("button", `jr-pad-row jr-pad-full pcp-row pcp-libraryrow${page === "shared" ? " on" : ""}`); r.type = "button";
      const top = mk("span", "jr-pad-rowtop"); top.append(mk("span", "jr-pad-n", "01"), mk("span", "jr-pad-d", "Library"));
      r.append(top, mk("span", "jr-pad-t", PAGES.shared), mk("span", "jr-pad-s", facts(tool, project, "shared")));
      r.addEventListener("click", () => go("shared"));
      rowsEl.appendChild(r);
    }
    list.append(lh, rowsEl);

    const det = mk("div", "jr-pad-detail");
    const dh = mk("div", "jr-pad-dethead");
    dh.appendChild(mk("span", "jr-pad-dlabel", page === "none" ? "Presentation Calc" : page === "shared" ? PAGES.shared : project ? (page === "scores" ? `Scores · ${project.name}` : project.name) : PAGES[page]));
    if (project && page === "scores") dh.appendChild(b("◂ Project settings", () => go("settings"), "btn btn-ghost btn-small pcp-backbtn", "Back to this project's settings"));
    if (project && page === "settings") dh.appendChild(b("Score ▸", () => go("scores"), "btn btn-primary btn-small pcp-backbtn", "Open this project's Scores"));
    const db = mk("div", "jr-pad-detbody pcp-body");
    const key = `${tool.id}|${projectId || ""}|${page}`; db.dataset.key = key;
    try {
      if (page === "none") db.appendChild(mk("p", "hint", 'A Presentation Calc is organized into projects (for example "Midterm Presentations"). Click "+ New Project", give it a name, then set up its Student Groups, Rubrics, Scores, and QR Forms.'));
      else if (page === "shared") db.appendChild(SharedProjectsModule.buildSection(tool, container));
      else if (page === "settings") db.appendChild(settingsList(tool, cfg, project, container, jump, db));
      else db.appendChild(buildPresentationScoresPage(tool, project, container));
    } catch (e) { db.appendChild(mk("p", "hint", `Couldn't show this page: ${e.message}`)); }
    det.append(dh, db);
    screen.append(list, det);
    stack.appendChild(screen);

    // ----- Foot: one pill per project -----
    const foot = mk("div", "jr-stage-foot");
    const at = cfg.projects.findIndex((p) => p.id === projectId);
    foot.append(mk("span", "", "Link"), mk("span", "", ""), mk("span", "", at >= 0 ? `Project ${at + 1} of ${cfg.projects.length}` : "No projects"));

    wrap.append(head, stack, foot);
    container.appendChild(wrap);
    if (scrollAt.has(key)) { const y = scrollAt.get(key); requestAnimationFrame(() => { db.scrollTop = y; }); }
    fitSoon();
  }

  /** A project's settings: numbered, coloured, collapsible sections (Student Groups, Rubrics, QR Forms) in one list. */
  function settingsList(tool, cfg, project, container, jump, db) {
    const box = mk("div", "pcp-list");
    const build = { groups: buildPresentationGroupsPage, rubrics: buildPresentationRubricsPage, templates: buildPresentationTemplatesPage };
    let n = 0, jumpEl = null;
    order(cfg).forEach((k) => {
      const sec = mk("section", `pcp-sec ${SEC_CLASS[k]}${shut.has(k) && k !== jump ? " shut" : ""}`);
      const head = mk("div", "pcp-sechead");
      const tg = mk("button", "pcp-sectoggle"); tg.type = "button";
      const chev = mk("span", "pcp-secchev", "");
      tg.append(chev, mk("span", "pcp-secnum", String(++n)), mk("span", "pcp-sectitle", PAGES[k]));
      const setT = () => { const sh = sec.classList.contains("shut"); chev.textContent = sh ? "▸" : "▾"; tg.title = sh ? "Expand" : "Collapse"; tg.setAttribute("aria-expanded", String(!sh)); };
      tg.addEventListener("click", () => { sec.classList.toggle("shut"); if (sec.classList.contains("shut")) shut.add(k); else shut.delete(k); saveShut(); setT(); });
      setT();
      head.append(tg, mk("span", "pcp-secfacts", facts(tool, project, k)));
      if (k === "templates" && qrOpen(project)) head.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
      const body = mk("div", "pcp-secbody");
      try {
        const built = build[k](tool, project, container);
        // a page that is one section with this same title: use its contents (no duplicate heading)
        const only = built.children.length === 1 && built.firstElementChild.classList.contains("pres-section") ? built.firstElementChild : null;
        const oh = only && only.querySelector(":scope > .pres-section-head");
        if (oh && oh.textContent.trim() === PAGES[k]) { const ob = only.querySelector(":scope > .pres-section-body"); while (ob.firstChild) body.appendChild(ob.firstChild); }
        else body.appendChild(built);
      } catch (e) { body.appendChild(mk("p", "hint", `Couldn't show this section: ${e.message}`)); }
      sec.append(head, body);
      box.appendChild(sec);
      if (k === jump) jumpEl = sec;
    });
    if (jumpEl) requestAnimationFrame(() => { db.scrollTop = jumpEl.offsetTop; });
    return box;
  }

  // ---------- the pad fits the window (like the journal's and the Quizzes pad) ----------
  function fitOne(host) {
    const wrap = host.querySelector(".pcp-pad"), screen = wrap && wrap.querySelector(".jr-pad-stack > .jr-pad-screen");
    if (!screen || !wrap.offsetHeight) return;
    const ring = 8, top = wrap.getBoundingClientRect().top + window.scrollY, rest = wrap.offsetHeight - screen.offsetHeight;
    let end = 0;
    for (const el of document.body.children) {
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.position === "fixed" || cs.position === "absolute") continue;
      end = Math.max(end, el.getBoundingClientRect().bottom + window.scrollY + (parseFloat(cs.marginBottom) || 0));
    }
    end += parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const below = Math.max(0, end - (top + wrap.offsetHeight));
    let h = window.innerHeight - top - rest - below - ring;
    if (h < 360) h = window.innerHeight - rest - ring * 2 - 12; // starts too low on the page: fill the window instead
    h = Math.max(360, Math.floor(h));
    if (Math.abs(screen.offsetHeight - h) > 1) screen.style.height = `${h}px`;
  }
  let fitQ = false;
  function fitSoon() { if (fitQ) return; fitQ = true; requestAnimationFrame(() => { fitQ = false; hosts.forEach((h) => { if (!h.isConnected) hosts.delete(h); else fitOne(h); }); }); }
  window.addEventListener("resize", fitSoon);

  SCORING_TOOL_RENDERERS.presentation = render;

  const css = mk("style");
  css.textContent = `
.pcp-host .jr-pad-screen, [data-theme] .pcp-host .jr-pad-screen { grid-template-columns:minmax(220px, 24%) 1fr !important; }
/* the screen's sections look like the index: a thin category band (sticky while you scroll) over plain content */
.pcp-host .pcp-body { padding:0 !important; }
.pcp-host .pcp-body .pres-section { margin:0 !important; border:0 !important; border-radius:0 !important; background:none !important; box-shadow:none !important; overflow:visible; }
.pcp-host .pcp-body .pres-section > .pres-section-head { position:sticky; top:0; z-index:2; display:flex; align-items:center; gap:8px; margin:0; padding:6px 16px; border:0 !important; border-bottom:1px solid var(--line) !important; border-radius:0;
  background:var(--paper) !important; color:var(--ink) !important; font-family:inherit; font-size:.78rem; font-weight:700; letter-spacing:normal; text-transform:none; animation:none !important; box-shadow:none !important; }
.pcp-host .pcp-body .pres-section + .pres-section > .pres-section-head, .pcp-host .pcp-body * + .pres-section > .pres-section-head { border-top:1px solid var(--line) !important; }
.pcp-host .pcp-body .pres-section-body { padding:12px 16px 16px; }
.pcp-host .pcp-body .pres-section .pres-section { margin:10px 0 0 !important; } .pcp-host .pcp-body .pres-section .pres-section > .pres-section-head { position:static; padding:4px 0; border-top:0 !important; background:none !important; }
.pcp-host .pcp-body .rubrics-top-row { gap:0; }
.pcp-host .pcp-body .rubrics-top-row > .pres-section > .pres-section-head { border-top:0 !important; }
.pcp-host .pcp-body .rubrics-top-row > .pres-section + .pres-section { border-left:1px solid var(--line) !important; }
[data-theme="tron-legacy"] .pcp-host .pcp-body .rubrics-top-row > .pres-section + .pres-section { border-left-color:rgba(0,217,255,.35) !important; }
.pcp-host .pcp-body p.result:empty { display:none; }
.pcp-host .pcp-body .pres-subhead { font-family:inherit; font-size:.82rem; margin:14px 0 6px; padding-bottom:4px; border-bottom:1px solid var(--line); color:var(--ink); }
[data-theme="tron-legacy"] .pcp-host .pcp-body .pres-section > .pres-section-head { background:linear-gradient(90deg, rgba(0,217,255,.16), rgba(0,217,255,.03)), #071319 !important; color:#7fe9ff !important;
  font-family:var(--font-heading); font-size:.6rem; font-weight:400; letter-spacing:.24em; text-transform:uppercase; border-bottom-color:rgba(0,217,255,.35) !important; border-top-color:rgba(0,217,255,.35) !important; }
[data-theme="tron-legacy"] .pcp-host .pcp-body .pres-section .pres-section > .pres-section-head { background:none !important; }
[data-theme="tron-legacy"] .pcp-host .pcp-body .pres-subhead { font-family:var(--font-heading); font-size:.58rem; font-weight:400; letter-spacing:.2em; text-transform:uppercase; color:#4fe0ff; border-bottom-color:rgba(0,217,255,.25); }
/* project settings: a list of numbered, coloured sections (like the Paper Grader); sub-headings take a darker tint of their section's colour */
.pcp-host .pcp-list { display:flex; flex-direction:column; gap:14px; padding:14px 16px 24px; }
.pcp-host .pcp-sec { --sc:#3d6fb6; border:1px solid var(--line); border-left:5px solid var(--sc); border-radius:10px; overflow:clip; }
.pcp-host .pcp-sec-groups { --sc:#2f8f6b; } .pcp-host .pcp-sec-rubrics { --sc:#3d6fb6; } .pcp-host .pcp-sec-qr { --sc:#c07a1c; }
.pcp-host .pcp-sechead { position:sticky; top:0; z-index:3; display:flex; align-items:center; gap:12px; padding:10px 14px; background:color-mix(in srgb, var(--sc) 13%, var(--paper)); border-bottom:1px solid color-mix(in srgb, var(--sc) 35%, var(--line)); }
.pcp-host .pcp-sec.shut .pcp-sechead { border-bottom:0; }
.pcp-host .pcp-sec.shut .pcp-secbody { display:none; }
.pcp-host .pcp-sectoggle { display:flex; align-items:center; gap:12px; background:none; border:0; padding:0; font:inherit; color:inherit; cursor:pointer; text-align:left; min-width:0; }
.pcp-host .pcp-sectoggle:focus-visible { outline:2px solid var(--sc); outline-offset:3px; border-radius:6px; }
.pcp-host .pcp-secchev { width:1em; font-size:1rem; opacity:.7; flex:none; }
.pcp-host .pcp-secnum { width:28px; height:28px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:.95rem; background:var(--sc); color:#fff; flex:none; }
.pcp-host .pcp-sectitle { font-size:1.25rem; font-weight:800; letter-spacing:.02em; }
.pcp-host .pcp-secfacts { flex:1; text-align:right; font-size:.8rem; color:var(--ink-soft); }
.pcp-host .pcp-secbody { padding:0 0 10px; }
.pcp-host .pcp-secbody > p.result:not(:empty), .pcp-host .pcp-secbody > .panel-toolbar, .pcp-host .pcp-secbody > table, .pcp-host .pcp-secbody > p, .pcp-host .pcp-secbody > div:not(.pres-section):not(.rubrics-top-row) { margin-left:16px; margin-right:16px; }
.pcp-host .pcp-secbody > :first-child { margin-top:12px; }
/* sub-headings inside a section */
.pcp-host .pcp-sec .pres-section > .pres-section-head, .pcp-host .pcp-sec .pres-subhead { position:static !important; background:color-mix(in srgb, var(--sc) 24%, var(--paper)) !important; color:var(--ink) !important; border-top:1px solid color-mix(in srgb, var(--sc) 35%, var(--line)) !important; border-bottom:1px solid color-mix(in srgb, var(--sc) 35%, var(--line)) !important; }
.pcp-host .pcp-sec .pres-subhead { padding:5px 10px; border-radius:4px; border-top:0 !important; border-bottom:0 !important; }
.pcp-host .pcp-sec .pres-section .pres-section > .pres-section-head { padding:5px 10px !important; border-radius:4px; border:0 !important; }
.pcp-host .pcp-ptitle { display:block; white-space:normal !important; overflow:visible !important; text-overflow:clip !important; overflow-wrap:anywhere; }
.pcp-host .pcp-plow { display:flex; align-items:center; gap:8px; }
.pcp-host .pcp-plow .jr-pad-s { flex:1; min-width:0; }
.pcp-host .pcp-plow .pcp-scorebtn { flex:none; margin-left:auto; }
.pcp-host .pcp-prow { cursor:pointer; }
.pcp-host .pcp-backbtn { margin-left:auto; }
.pcp-host .pcp-cat { position:sticky; top:0; z-index:1; display:flex; gap:8px; padding:6px 12px; border-bottom:1px solid var(--line); background:var(--paper); font-size:.78rem; font-weight:700; }
.pcp-host .pcp-cat .jr-pad-cat-name { flex:1; }
.pcp-host .pcp-grip { margin-left:auto; cursor:grab; font-size:1rem; line-height:1; color:var(--ink-soft); padding:0 2px; }
.pcp-host .pcp-row[draggable="true"] { cursor:grab; }
.pcp-host .pcp-row.pcp-dragging { opacity:.45; }
.pcp-host .pcp-row.pcp-drop-above { box-shadow:inset 0 3px 0 var(--green); }
.pcp-host .pcp-row.pcp-drop-below { box-shadow:inset 0 -3px 0 var(--green); }
.pcp-host .pcp-projects { flex-wrap:wrap; justify-content:center; gap:6px 10px; max-width:70%; }
.pcp-host .pcp-projects .jr-pad-bar span { max-width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
[data-theme="tron-legacy"] .pcp-host .pcp-cat { background:rgba(0,20,26,.96); font-family:var(--font-heading); font-size:.58rem; font-weight:400; letter-spacing:.22em; text-transform:uppercase; color:#4fe0ff; border-bottom-color:rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .pcp-host .pcp-grip { color:#4fe0ff; }
[data-theme="tron-legacy"] .pcp-host .pcp-sec-groups { --sc:#3dffb0; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-rubrics { --sc:#00d9ff; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-qr { --sc:#ffb347; }
[data-theme="tron-legacy"] .pcp-host .pcp-sec { border-color:rgba(0,217,255,.3); border-left-color:var(--sc); background:rgba(0,217,255,.02); }
[data-theme="tron-legacy"] .pcp-host .pcp-sechead { background:color-mix(in srgb, var(--sc) 14%, #071319); border-bottom-color:color-mix(in srgb, var(--sc) 40%, transparent); }
[data-theme="tron-legacy"] .pcp-host .pcp-sectitle { color:var(--sc); text-shadow:0 0 8px color-mix(in srgb, var(--sc) 40%, transparent); }
[data-theme="tron-legacy"] .pcp-host .pcp-secnum { color:#001018; box-shadow:0 0 8px var(--sc); }
[data-theme="tron-legacy"] .pcp-host .pcp-sec .pres-section > .pres-section-head, [data-theme="tron-legacy"] .pcp-host .pcp-sec .pres-subhead { background:color-mix(in srgb, var(--sc) 24%, #071319) !important; color:var(--sc) !important; border-color:color-mix(in srgb, var(--sc) 40%, transparent) !important; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-above { box-shadow:inset 0 3px 0 #00d9ff; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-below { box-shadow:inset 0 -3px 0 #00d9ff; }
`;
  document.head.appendChild(css);
})();
