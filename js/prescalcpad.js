// ===== Presentation Calc as a datapad (same layout and look as Class Material → Quizzes) =====
// Index on the left: the projects (click one to open it), then Shared Projects.
// A project is one scrolling list of numbered, coloured sections, like the Paper Grader's paper information:
// Student Groups, Rubrics, QR Forms, Scores (each collapsible). View ▾: Normal (index + screen), Expanded (the screen
// covers the index), Full screen (the screen fills the whole display). "+ New Project" (Command) adds one. Reuses the page builders in app.js and the
// pad's class names (jr-* / cmq-*), so the Quizzes pad's styling applies; Tron rules are mirrored from the journal.
// Load AFTER app.js, classmaterial-quiz.js and sharedprojects.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return x; };
  const flush = () => { try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {} };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  const PAGES = { bridge: "Bridge", print: "Print/Email Scores", scores: "Scores", groups: "Student Groups", rubrics: "Rubrics", templates: "QR Forms", videos: "Videos", shared: "Shared Projects", settings: "Project settings" };
  const SEC_CLASS = { bridge: "pcp-sec-bridge", groups: "pcp-sec-groups", rubrics: "pcp-sec-rubrics", templates: "pcp-sec-qr", videos: "pcp-sec-videos", scores: "pcp-sec-scores", print: "pcp-sec-print" };
  // Views (as in Class Material → Quizzes): Expanded — every project listed full width as a card, its sections as coloured
  // tabs that open underneath; Focused — the Index beside the picked project with all its sections at once.
  const VIEWS = [["normal", "Expanded view", "Every project listed full width; its coloured tabs open its sections underneath"], ["focused", "Focused view", "The Index beside the picked project, with all its sections"]];
  // Expanded view is put away until it's redesigned: always the Focused view, no view menu (set EXPANDED_OFF false to bring it back)
  const EXPANDED_OFF = true;
  let view = "normal"; try { const v = localStorage.getItem("ggo-pcp-view2"); if (VIEWS.some((x) => x[0] === v)) view = v; } catch (e) {}
  if (EXPANDED_OFF) view = "focused";
  const TAB_COL = { bridge: "pg-q-none", groups: "pg-q-grp", rubrics: "pg-q-photo", templates: "pg-q-qrm", videos: "pg-q-photo", scores: "pg-q-text", print: "pg-q-fb", shared: "pg-q-rub" };
  const tabOpen = rememberedMap("ggo-pcp-tabopen"); // projectId (or "shared") -> its open tab ("" = closed); kept across visits
  // collapsed sections (remembered on this computer)
  const shut = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-pcp-shut") || "[]"); } catch (e) { return []; } })());
  const saveShut = () => { try { localStorage.setItem("ggo-pcp-shut", JSON.stringify([...shut])); } catch (e) {} };
  const MOVABLE = ["groups", "rubrics", "templates"];
  const scrollAt = new Map(); // "toolId|projectId|page" -> scrollTop of the big screen, kept across redraws
  const hosts = new Set();

  /** A project's sections, numbered in this order: 1 Bridge, 2 Student Groups, 3 Rubrics, 4 QR Forms, 5 Scores, 6 Print/Email Scores. */
  // the order you use them in: set up the groups and rubrics, run the QR forms, then the scores and printing
  // a Video Presentations tool (tool.video) adds Videos before QR Forms: collect the links, then play them while the forms run
  const KEYS = (cfg, tool) => ["bridge", ...order(cfg).filter((k) => k !== "templates"), ...(tool && tool.video ? ["videos"] : []), "templates", "scores", "print"];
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
    if (key === "templates") return "Teacher · Audience · Peer evaluation — " + plural((project.scoreUploads || []).length, "form");
    if (key === "bridge") { const n = window.QuizPage ? QuizPage.projectBridge(tool.id, project.id).length : 0; return n ? `→ ${plural(n, "Main Scores item")}` : "not connected to Main Scores"; }
    if (key === "videos") return window.VideoPres ? VideoPres.facts(tool, project) : "";
    if (key === "print") return "comments · group and student score pages · email as PDF";
    return "Reuse a project's setup in any course";
  }
  const qrOpen = (project) => !!project && (project.scoreUploads || []).some((u) => u.token);

  function render(tool, container) {
    const cfg = ScoringModule.getPresentationConfig(tool.id);
    // keep the big screen's scroll position through a redraw of the same page
    const old = container.querySelector(".pcp-pad .jr-pad-detbody");
    if (old && old.dataset.key) scrollAt.set(old.dataset.key, old.scrollTop);
    const oldRows = container.querySelector(".pcp-pad .jr-pad-rows"); if (oldRows) scrollAt.set(`${tool.id}|rows`, oldRows.scrollTop);
    container.innerHTML = "";
    const rerender = () => renderScoringToolView(tool, container);
    mirrorPadCss();
    container.classList.add("cmq-host", "pcp-host");
    container.dataset.pcpTool = tool.id;
    hosts.add(container);

    let projectId = presentationToolProject.get(tool.id);
    if (!cfg.projects.some((p) => p.id === projectId)) projectId = cfg.projects.length ? cfg.projects[0].id : null;
    presentationToolProject.set(tool.id, projectId);
    const project = cfg.projects.find((p) => p.id === projectId) || null;
    let page = presentationToolPage.get(tool.id) || "settings";
    let jump = null; // an old page name (Student Groups / Rubrics / QR Forms) opens the settings at that section
    if (MOVABLE.includes(page) || page === "scores") { jump = page; page = "settings"; presentationToolPage.set(tool.id, page); }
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
    head.append(mk("span", "", tool.video ? "Video Presentations" : "Presentation Calc"));

    // ----- Command: the open project -----
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", String(cfg.projects.length)), mk("span", "pad-readout-label", "Projects"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const cr = mk("div", "pad-group"); cr.dataset.label = "Create";
    cr.appendChild(b("+ New Project", addProject, null, "A new project (it appears in the Index)"));
    main.append(cr); bar.append(ro, main); cmd.append(strip, bar);

    // ----- Screen: index + the page -----
    const stack = mk("div", "jr-pad-stack");
    stack.appendChild(cmd);
    const screen = mk("div", "jr-pad-screen");
    const list = mk("div", "jr-pad-list");
    const lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", "Index"));
    const rowsEl = mk("div", "jr-pad-rows");
    // Rename / Delete sit under the picked project in the list
    const manage = (p) => { const m = mk("div", "cmq-row cmq-manage cmq-manage-row");
      m.append(b("Rename", () => { const name = prompt("Rename project:", p.name); if (name === null) return; ScoringModule.renamePresentationProject(tool.id, p.id, name); flush(); rerender(); }),
        b("Delete", () => { if (!confirm(`Delete the project "${p.name}"? Its groups, rubrics, and scores are removed, and Main Scores items pulling from it lose those scores.`)) return; ScoringModule.removePresentationProject(tool.id, p.id); flush(); rerender(); }, "btn btn-ghost btn-small cmq-danger"));
      return m; };
    const expanded = view === "normal";
    // an entry: its row in a card with (picked) Rename / Delete and (Expanded view) its sections as tabs; an open tab's section below it
    const entry = (r, on, id, keys, pickIt, p) => {
      // a card: the project's row, buttons, tabs (1 Bridge … 6 Print/Email Scores) and its open section
      const card = mk("div", `cmq-card${on ? " on" : ""}`), wrap = mk("div", `cmq-entry${on ? " on" : ""}`); wrap.appendChild(r); card.appendChild(wrap);
      if (on && p) wrap.appendChild(manage(p));
      rowsEl.appendChild(card);
      if (!expanded) return;
      const cur = tabOpen.get(id) || "";
      const strip = mk("div", `cmq-tabs${on ? " on" : ""}`);
      keys.forEach((k, i) => {
        const t = mk("button", `cmq-tab ${TAB_COL[k] || "pg-q-rub"}${k === cur ? " on" : ""}`); t.type = "button"; t.setAttribute("aria-expanded", String(k === cur));
        t.append(mk("span", "cmq-tabn", String(i + 1)), mk("span", "cmq-tabt", PAGES[k]));
        t.addEventListener("click", (e) => { e.stopPropagation(); tabOpen.set(id, cur === k ? "" : k); pickIt(); });
        strip.appendChild(t);
      });
      wrap.appendChild(strip);
      if (!cur || !keys.includes(cur)) return;
      wrap.classList.add("open");
      const below = mk("div", "cmq-open pcp-body");
      card.appendChild(below);
      const panel = mk("section", `pcp-sec ${SEC_CLASS[cur] || ""} cmq-tabpanel ${TAB_COL[cur] || "pg-q-rub"}`); panel.dataset.k = cur; panel.setAttribute("aria-label", PAGES[cur]);
      try { panel.appendChild(cur === "shared" ? SharedProjectsModule.buildSection(tool, container) : sectionBody(cur, tool, p, container)); }
      catch (e) { panel.appendChild(mk("p", "hint", `Couldn't show this section: ${e.message}`)); }
      below.appendChild(panel);
      foldSubs(panel);
    };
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
      const sub = [plural(groups.length, "group"), `${(p.teacherRubrics || []).length + (p.audienceRubrics || []).length} rubrics`, plural((p.scoreUploads || []).length, "QR form")].join(" · ");
      r.append(top, mk("span", "jr-pad-t pcp-ptitle", p.name), mk("span", "jr-pad-s", sub));
      r.addEventListener("click", () => pick(p.id, "settings"));
      r.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === r) { e.preventDefault(); pick(p.id, "settings"); } });
      entry(r, on, p.id, KEYS(cfg, tool), () => pick(p.id, "settings"), p);
    });
    if (window.SharedProjectsModule && SharedProjectsModule.buildSection) {
      cat("Library", 1);
      const r = mk("button", `jr-pad-row jr-pad-full pcp-row pcp-libraryrow${page === "shared" ? " on" : ""}`); r.type = "button";
      const top = mk("span", "jr-pad-rowtop"); top.append(mk("span", "jr-pad-n", "01"), mk("span", "jr-pad-d", "Library"));
      r.append(top, mk("span", "jr-pad-t", PAGES.shared), mk("span", "jr-pad-s", facts(tool, project, "shared")));
      r.addEventListener("click", () => go("shared"));
      entry(r, page === "shared", "shared", ["shared"], () => go("shared"), null);
    }
    list.append(lh, rowsEl);
    if (expanded) { const vw = viewMenu(container); vw.style.marginLeft = "auto"; vw.style.flex = "none"; lh.style.display = "flex"; lh.style.alignItems = "center"; if (lh.firstChild) lh.firstChild.style.flex = "1"; lh.appendChild(vw); }

    const det = mk("div", "jr-pad-detail");
    const dh = mk("div", "jr-pad-dethead");
    dh.appendChild(mk("span", "jr-pad-dlabel", page === "none" ? (tool.video ? "Video Presentations" : "Presentation Calc") : page === "shared" ? PAGES.shared : project ? project.name : PAGES[page]));
    if (!expanded && !EXPANDED_OFF) dh.appendChild(viewMenu(container)); // (Expanded view: in the list's head)
    // the Console: a full-screen view for running the presentations (where the view chooser was)
    if (project && page !== "shared" && page !== "none" && window.PresConsole) {
      const cb = b("🖥 Console", () => PresConsole.open(tool, project.id, container), "btn btn-primary btn-small pcp-consolebtn", "Full screen, for running the presentations: enter Teacher scores, QR codes, who's logged in, the data and the scores");
      dh.style.display = "flex"; dh.style.alignItems = "center"; cb.style.marginLeft = "auto";
      dh.appendChild(cb);
    }
    const db = mk("div", "jr-pad-detbody pcp-body");
    const key = `${tool.id}|${projectId || ""}|${page}`; db.dataset.key = key;
    try {
      if (page === "none") db.appendChild(mk("p", "hint", 'A Presentation Calc is organized into projects (for example "Midterm Presentations"). Click "+ New Project", give it a name, then set up its Student Groups, Rubrics, Scores, and QR Forms.'));
      else if (page === "shared") db.appendChild(SharedProjectsModule.buildSection(tool, container));
      else db.appendChild(settingsList(tool, cfg, project, container, jump, db));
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
    applyView(container);
    if (scrollAt.has(key)) { const y = scrollAt.get(key); requestAnimationFrame(() => { db.scrollTop = y; }); }
    if (scrollAt.has(`${tool.id}|rows`)) { const y = scrollAt.get(`${tool.id}|rows`); rowsEl.scrollTop = y; requestAnimationFrame(() => { rowsEl.scrollTop = y; }); }
    fitSoon();
  }

  /** View ▾ — Normal (index + screen), Expanded (the screen covers the index), Full screen (fills the display). One choice for every project. */
  function viewMenu(container) {
    const wrapEl = mk("span", "pcp-viewwrap");
    if (EXPANDED_OFF) { wrapEl.hidden = true; return wrapEl; } // only one view for now (also in the Quiz Bridge, which shares it)
    const cur = VIEWS.find((x) => x[0] === view);
    const btn = b(`${cur[1]} ▾`, () => { menu.hidden = !menu.hidden; if (!menu.hidden) { const f = menu.querySelector("[aria-checked=true]"); if (f) f.focus(); } }, "btn btn-ghost btn-small pcp-viewbtn", "How the project is shown");
    btn.setAttribute("aria-haspopup", "menu");
    const menu = mk("div", "pcp-viewmenu"); menu.hidden = true; menu.setAttribute("role", "menu");
    VIEWS.forEach(([k, label, tip]) => {
      const it = mk("button", `pcp-viewitem${k === view ? " on" : ""}`); it.type = "button"; it.setAttribute("role", "menuitemradio"); it.setAttribute("aria-checked", String(k === view)); it.title = tip;
      it.append(mk("span", "pcp-viewcheck", k === view ? "✓" : ""), mk("span", "", label));
      it.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = true; setView(k, container); });
      menu.appendChild(it);
    });
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); menu.hidden = true; btn.focus(); } });
    wrapEl.append(btn, menu);
    return wrapEl;
  }
  // a click anywhere else closes an open View menu
  document.addEventListener("click", (e) => { document.querySelectorAll(".pcp-viewwrap").forEach((w) => { if (!w.contains(e.target)) { const m = w.querySelector(".pcp-viewmenu"); if (m) m.hidden = true; } }); }, true);
  function setView(k, container) {
    view = k;
    try { localStorage.setItem("ggo-pcp-view2", k); } catch (e) {}
    hosts.forEach((h) => { if (h.isConnected) renderScoringToolView(ScoringModule.tools.find((t) => t.id === h.dataset.pcpTool) || { id: h.dataset.pcpTool, type: "presentation" }, h); });
  }
  function applyView(container) {
    container.classList.remove("pcp-v-expanded", "pcp-v-full");
    container.classList.toggle("cmq-v-normal", view === "normal"); // the Quizzes pad's Expanded view styles
  }

  /** A project's settings: numbered, coloured, collapsible sections (Student Groups, Rubrics, QR Forms, Scores) in one list. */
  function settingsList(tool, cfg, project, container, jump, db) {
    const box = mk("div", "pcp-list");
    let n = 0, jumpEl = null;
    KEYS(cfg, tool).forEach((k) => {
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
      const body = sectionBody(k, tool, project, container);
      sec.dataset.k = k;
      sec.append(head, body);
      box.appendChild(sec);
      if (k === jump) jumpEl = sec;
    });
    if (jumpEl) requestAnimationFrame(() => { db.scrollTop = jumpEl.offsetTop; });
    foldSubs(box);
    return box;
  }

  /** One section's contents. The Bridge: the project's Gateway (forms in → View Scores → Main Scores out). */
  function sectionBody(k, tool, project, container) {
    const body = mk("div", "pcp-secbody");
    const build = { bridge: buildPresProjectGateway, groups: buildPresentationGroupsPage, rubrics: buildPresentationRubricsPage, templates: buildPresentationTemplatesPage, videos: (t, p) => VideoPres.section(t, p), scores: buildPresentationScoresPage, print: buildPresentationPrintPage };
    try {
      const built = build[k](tool, project, container);
      // a page that is one section with this same title: use its contents (no duplicate heading)
      const only = built.children.length === 1 && built.firstElementChild.classList.contains("pres-section") ? built.firstElementChild : null;
      const oh = only && only.querySelector(":scope > .pres-section-head");
      if (oh && oh.textContent.trim() === PAGES[k]) { const ob = only.querySelector(":scope > .pres-section-body"); while (ob.firstChild) body.appendChild(ob.firstChild); }
      else body.appendChild(built);
    } catch (e) { body.appendChild(mk("p", "hint", `Couldn't show this section: ${e.message}`)); }
    return body;
  }

  // ---------- sub-headings fold too (remembered on this computer) ----------
  // A sub-section's band (ABSENCES, PRINT, ACTIVE TEACHER RUBRICS…) folds its body; a smaller sub-heading
  // (Data sets…, Comment phrases…) folds what follows it, up to the next one.
  const subShut = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-pcp-subshut") || "[]"); } catch (e) { return []; } })());
  const subKey = (el) => `${(el.closest(".pcp-sec") || { dataset: {} }).dataset.k || ""}|${el.textContent.trim()}`;
  const isHead = (el) => el.matches(".pres-section > .pres-section-head, .pres-subhead");
  function applyFold(list) {
    list.querySelectorAll(".pres-section > .pres-section-head").forEach((h) => {
      const shutNow = subShut.has(subKey(h));
      h.parentElement.classList.toggle("pcp-subshut", shutNow);
      h.classList.add("pcp-foldhead"); h.setAttribute("role", "button"); h.tabIndex = 0;
      h.setAttribute("aria-expanded", String(!shutNow)); h.title = shutNow ? "Expand" : "Collapse";
    });
    list.querySelectorAll(".pres-subhead").forEach((h) => {
      const shutNow = subShut.has(subKey(h));
      h.classList.add("pcp-foldhead"); h.classList.toggle("pcp-subshut", shutNow); h.setAttribute("role", "button"); h.tabIndex = 0;
      h.setAttribute("aria-expanded", String(!shutNow)); h.title = shutNow ? "Expand" : "Collapse";
      for (let x = h.nextElementSibling; x && !isHead(x) && !x.matches("h3, h4"); x = x.nextElementSibling) x.classList.toggle("pcp-subhide", shutNow);
    });
  }
  function foldSubs(list) {
    applyFold(list);
    const toggle = (e) => {
      const h = e.target.closest(".pcp-foldhead");
      if (!h || !list.contains(h) || e.target.closest("button, input, select, a, label, textarea")) return;
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      const k = subKey(h);
      if (subShut.has(k)) subShut.delete(k); else subShut.add(k);
      try { localStorage.setItem("ggo-pcp-subshut", JSON.stringify([...subShut])); } catch (er) {}
      applyFold(list);
    };
    list.addEventListener("click", toggle);
    list.addEventListener("keydown", toggle);
    // parts of a section that redraw themselves (the phrase bank…) get their sub-headings folded again
    let q = false;
    new MutationObserver(() => { if (q) return; q = true; requestAnimationFrame(() => { q = false; if (list.isConnected) applyFold(list); }); }).observe(list, { childList: true, subtree: true });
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
  document.addEventListener("fullscreenchange", fitSoon);

  SCORING_TOOL_RENDERERS.presentation = render;
  // shared with the Quiz Bridge pad (same layout): the Tron mirror, the View menu, fitting the window, collapsible sections
  window.PCPad = {
    mirror: mirrorPadCss, viewMenu, applyView, fitSoon,
    addHost(container, toolId) { container.classList.add("cmq-host", "pcp-host"); container.dataset.pcpTool = toolId; hosts.add(container); },
    /** A numbered, coloured, collapsible section (key: remembered open/closed; cls: its colour class). */
    section(key, num, title, cls, facts) {
      const sec = mk("section", `pcp-sec ${cls}${shut.has(key) ? " shut" : ""}`);
      const head = mk("div", "pcp-sechead");
      const tg = mk("button", "pcp-sectoggle"); tg.type = "button";
      const chev = mk("span", "pcp-secchev", "");
      tg.append(chev, mk("span", "pcp-secnum", String(num)), mk("span", "pcp-sectitle", title));
      const setT = () => { const sh = sec.classList.contains("shut"); chev.textContent = sh ? "▸" : "▾"; tg.title = sh ? "Expand" : "Collapse"; tg.setAttribute("aria-expanded", String(!sh)); };
      tg.addEventListener("click", () => { sec.classList.toggle("shut"); if (sec.classList.contains("shut")) shut.add(key); else shut.delete(key); saveShut(); setT(); });
      setT();
      head.append(tg, mk("span", "pcp-secfacts", facts || ""));
      const body = mk("div", "pcp-secbody");
      sec.append(head, body);
      return { sec, head, body };
    },
  };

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
.pcp-host .pcp-sec-c1 { --sc:#3d6fb6; } .pcp-host .pcp-sec-c2 { --sc:#8a4fbf; } .pcp-host .pcp-sec-c3 { --sc:#c07a1c; } .pcp-host .pcp-sec-c4 { --sc:#2f8f6b; }
.pcp-host .pcp-sec-bridge { --sc:var(--cmq-edge, #2f5233); } .pcp-host .pcp-sec-groups { --sc:#a88a12; } .pcp-host .pcp-sec-rubrics { --sc:#c07a1c; } .pcp-host .pcp-sec-qr { --sc:#2f6fd1; } .pcp-host .pcp-sec-scores { --sc:#2f8f6b; } .pcp-host .pcp-sec-videos { --sc:#c0392b; } .pcp-host .pcp-sec-print { --sc:#8a4fbf; }
.cmq-tab.pg-q-grp, .cmq-tabpanel.pg-q-grp { --qc:#a88a12; } [data-theme="tron-legacy"] .cmq-tab.pg-q-grp, [data-theme="tron-legacy"] .cmq-tabpanel.pg-q-grp { --qc:#f2d33c; }
.pcp-host .pcp-sec.cmq-tabpanel, [data-theme] .pcp-host .pcp-sec.cmq-tabpanel { --sc:var(--qc); border:0; border-left:4px solid var(--qc); border-radius:0; background:color-mix(in srgb, var(--qc) 12%, transparent); overflow:visible; }
.pcp-host .cmq-tabpanel > .pcp-secbody { padding:0 0 12px; }
.pcp-host .cmq-open .pres-section > .pres-section-head { position:static !important; }
/* View ▾ */
:is(.pcp-host, .cmq-host) .pcp-viewwrap { position:relative; margin-left:auto; }
:is(.pcp-host, .cmq-host) .pcp-viewmenu { position:absolute; right:0; top:calc(100% + 4px); z-index:30; min-width:180px; background:var(--card); border:1px solid var(--line); border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,.25); padding:4px; display:flex; flex-direction:column; }
:is(.pcp-host, .cmq-host) .pcp-viewmenu[hidden] { display:none; }
:is(.pcp-host, .cmq-host) .pcp-viewitem { display:flex; align-items:center; gap:8px; background:none; border:0; padding:7px 10px; border-radius:6px; font:inherit; font-size:.88rem; color:var(--ink); cursor:pointer; text-align:left; text-transform:none; letter-spacing:normal; }
:is(.pcp-host, .cmq-host) .pcp-viewitem:hover, :is(.pcp-host, .cmq-host) .pcp-viewitem:focus-visible { background:color-mix(in srgb, var(--green) 14%, transparent); outline:none; }
:is(.pcp-host, .cmq-host) .pcp-viewitem.on { font-weight:700; }
:is(.pcp-host, .cmq-host) .pcp-viewcheck { width:1em; }
/* Expanded: the project covers the Index */
.pcp-host.pcp-v-expanded .jr-pad-screen, .pcp-host.pcp-v-full .jr-pad-screen, [data-theme] .pcp-host.pcp-v-expanded .jr-pad-screen, [data-theme] .pcp-host.pcp-v-full .jr-pad-screen { grid-template-columns:minmax(0, 1fr) !important; }
.pcp-host.pcp-v-expanded .jr-pad-list, .pcp-host.pcp-v-full .jr-pad-list { display:none !important; }
/* Full screen: the project fills the whole display */
.pcp-host.pcp-v-full .pcp-pad { position:fixed !important; inset:0; z-index:9000; margin:0 !important; max-width:none !important; width:auto !important; border-radius:0 !important; background:var(--paper); overflow:hidden; }
.pcp-host.pcp-v-full .pcp-pad > .jr-stage-head, .pcp-host.pcp-v-full .pcp-pad > .jr-stage-foot, .pcp-host.pcp-v-full .jr-pad-stack > .jr-pad-cmd, .pcp-host.pcp-v-full .jr-pad-stack::before, .pcp-host.pcp-v-full .jr-pad-stack::after { display:none !important; }
.pcp-host.pcp-v-full .pcp-pad { display:flex !important; flex-direction:column; padding:0 !important; }
.pcp-host.pcp-v-full .jr-pad-stack { flex:1 1 auto; min-height:0; display:flex !important; flex-direction:column; margin:0 !important; padding:0 !important; gap:0 !important; }
.pcp-host.pcp-v-full .jr-pad-screen { flex:1 1 auto; min-height:0; height:auto !important; border-radius:0 !important; margin:0 !important; }
.pcp-host.pcp-v-full:fullscreen { background:var(--paper); }
[data-theme="tron-legacy"] .pcp-host.pcp-v-full .pcp-pad, [data-theme="tron-legacy"] .pcp-host.pcp-v-full:fullscreen { background:#020c12; }
[data-theme="tron-legacy"] :is(.pcp-host, .cmq-host) .pcp-viewmenu { background:#04141c; border-color:#00d9ff; }
[data-theme="tron-legacy"] :is(.pcp-host, .cmq-host) .pcp-viewitem { color:#cfefff; }
[data-theme="tron-legacy"] :is(.pcp-host, .cmq-host) .pcp-viewitem:hover, [data-theme="tron-legacy"] :is(.pcp-host, .cmq-host) .pcp-viewitem:focus-visible { background:rgba(0,217,255,.15); }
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
.pcp-host .pcp-prow { cursor:pointer; }
/* Tron: the picked project is a block of Tron orange (75% solid) with dark lettering, so it stands out */
[data-theme="tron-legacy"] .pcp-host .cmq-card > .cmq-entry.on { --pk-ink:#0a1a2b;
  background:linear-gradient(180deg, rgba(255,140,20,.94), rgba(240,100,0,.9)) !important; border-left-color:#fff2d0 !important;
  box-shadow:0 0 0 1px #ffc266, 0 0 14px 2px rgba(255,160,40,.9), 0 0 38px 8px rgba(255,140,26,.55), inset 0 0 18px rgba(255,200,120,.35);
  animation:pk-glow 2.4s ease-in-out infinite; position:relative; z-index:1; }
@keyframes pk-glow { 50% { box-shadow:0 0 0 1px #ffd28a, 0 0 20px 4px rgba(255,170,50,1), 0 0 52px 12px rgba(255,140,26,.7), inset 0 0 22px rgba(255,210,140,.45); } }
@media (prefers-reduced-motion: reduce) { [data-theme="tron-legacy"] .pcp-host .cmq-card > .cmq-entry.on { animation:none; } }
[data-theme="tron-legacy"] .pcp-host .cmq-card:has(> .cmq-entry.on) { overflow:visible !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow.on { background:transparent !important; box-shadow:none !important; border-color:transparent !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow.on::before, [data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow.on::after { display:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow .jr-pad-t { color:var(--pk-ink) !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow .jr-pad-n { color:#22303f !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow .jr-pad-s { color:#1d2b3a !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow .jr-pad-d { background:var(--pk-ink) !important; color:#ffe14d !important; border-color:var(--pk-ink) !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .pcp-prow .cmq-qr { color:var(--pk-ink) !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .cmq-manage-row { background:transparent !important; border-color:rgba(10,26,43,.25) !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .cmq-manage-row .btn { background:rgba(10,26,43,.12) !important; color:var(--pk-ink) !important; border-color:var(--pk-ink) !important; box-shadow:none !important; text-shadow:none !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .cmq-manage-row .btn:hover { background:var(--pk-ink) !important; color:#ffe14d !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .cmq-manage-row .btn.cmq-danger { color:#7a0d0d !important; border-color:#7a0d0d !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on .cmq-manage-row .btn.cmq-danger:hover { background:#7a0d0d !important; color:#fff !important; }
[data-theme="tron-legacy"] .pcp-host .cmq-entry.on > .cmq-tabs { background:#07131d; } /* the section tabs keep their own colours */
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
[data-theme="tron-legacy"] .pcp-host .pcp-sec-c1 { --sc:#00d9ff; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-c2 { --sc:#c792ff; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-c3 { --sc:#ffb347; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-c4 { --sc:#3dffb0; }
[data-theme="tron-legacy"] .pcp-host .pcp-sec-print { --sc:#c792ff; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-bridge { --sc:var(--cmq-edge); }
[data-theme="tron-legacy"] .pcp-host .pcp-sec-groups { --sc:#f2d33c; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-rubrics { --sc:#ffb347; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-qr { --sc:#4f8bff; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-scores { --sc:#3dffb0; } [data-theme="tron-legacy"] .pcp-host .pcp-sec-videos { --sc:#ff4d5e; }
[data-theme="tron-legacy"] .pcp-host .pcp-sec { border-color:rgba(0,217,255,.3); border-left-color:var(--sc); background:rgba(0,217,255,.02); }
[data-theme="tron-legacy"] .pcp-host .pcp-sechead { background:color-mix(in srgb, var(--sc) 14%, #071319); border-bottom-color:color-mix(in srgb, var(--sc) 40%, transparent); }
[data-theme="tron-legacy"] .pcp-host .pcp-sectitle { color:var(--sc); text-shadow:0 0 8px color-mix(in srgb, var(--sc) 40%, transparent); }
[data-theme="tron-legacy"] .pcp-host .pcp-secnum { color:#001018; box-shadow:0 0 8px var(--sc); }
[data-theme="tron-legacy"] .pcp-host .pcp-sec .pres-section > .pres-section-head, [data-theme="tron-legacy"] .pcp-host .pcp-sec .pres-subhead { background:color-mix(in srgb, var(--sc) 24%, #071319) !important; color:var(--sc) !important; border-color:color-mix(in srgb, var(--sc) 40%, transparent) !important; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-above { box-shadow:inset 0 3px 0 #00d9ff; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-below { box-shadow:inset 0 -3px 0 #00d9ff; }
/* sections run edge to edge (like Class Material → Quizzes): thick coloured left edge against the index, thin lines
   above and below, and a dark see-through tint of the section's colour */
.pcp-host .pcp-list { padding:14px 0 24px; gap:10px; }
.pcp-host .pcp-foldhead { cursor:pointer; user-select:none; }
.pcp-host .pcp-foldhead::before { content:"▾"; display:inline-block; width:1.1em; opacity:.75; font-size:.95em; letter-spacing:0; }
.pcp-host .pcp-subshut > .pcp-foldhead::before, .pcp-host .pcp-foldhead.pcp-subshut::before { content:"▸"; }
.pcp-host .pcp-foldhead:hover { filter:brightness(1.15); }
.pcp-host .pcp-foldhead:focus-visible { outline:2px solid var(--sc, var(--green)); outline-offset:-2px; }
.pcp-host .pres-section.pcp-subshut > :not(.pres-section-head) { display:none !important; }
.pcp-host .pcp-subhide { display:none !important; }
.pcp-host .pcp-list > .pcp-sec.pcp-sec { border-radius:0; border-right:0; border-left:6px solid var(--sc); box-shadow:none;
  background:color-mix(in srgb, color-mix(in srgb, var(--sc) 40%, #000) 14%, transparent); }
.pcp-host .pcp-list > .pcp-sec > .pcp-sechead.pcp-sechead { background:color-mix(in srgb, color-mix(in srgb, var(--sc) 40%, #000) 24%, var(--paper)); } /* opaque: it sticks while the section scrolls under it */
[data-theme="tron-legacy"] .pcp-host .pcp-list > .pcp-sec > .pcp-sechead.pcp-sechead { background:color-mix(in srgb, color-mix(in srgb, var(--sc) 40%, #000) 30%, #04141c); }
`;
  document.head.appendChild(css);
})();
