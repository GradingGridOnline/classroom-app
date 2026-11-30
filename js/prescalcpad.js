// ===== Presentation Calc as a datapad (same layout and look as Class Material → Quizzes) =====
// Index on the left: Scores first, then Student Groups, Rubrics and QR Forms (drag ≡ to reorder; the order is
// saved with the tool), then Shared Projects. The page opens in the big screen on the right, which scrolls.
// Projects are pills along the bottom; "+ New Project" adds one. Reuses the page builders in app.js and the
// pad's class names (jr-* / cmq-*), so the Quizzes pad's styling applies; Tron rules are mirrored from the journal.
// Load AFTER app.js, classmaterial-quiz.js and sharedprojects.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return x; };
  const flush = () => { try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {} };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  const PAGES = { scores: "Scores", groups: "Student Groups", rubrics: "Rubrics", templates: "QR Forms", shared: "Shared Projects" };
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
    let page = presentationToolPage.get(tool.id) || "scores";
    if (!PAGES[page] || (!project && page !== "shared")) page = project ? "scores" : "shared";
    if (!project && !window.SharedProjectsModule) page = "none";

    const addProject = () => {
      const name = prompt("Name for the new project:", `Project ${cfg.projects.length + 1}`);
      if (name === null) return;
      try {
        const p = ScoringModule.addPresentationProject(tool.id, name);
        presentationToolProject.set(tool.id, p.id);
        presentationToolPage.set(tool.id, "groups"); // a new project starts at the first thing to set up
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
    cr.appendChild(b("+ New Project", addProject, null, "A new project (it also appears as a pill at the bottom)"));
    main.append(pg, cr); bar.append(ro, main); cmd.append(strip, bar);

    // ----- Screen: index + the page -----
    const stack = mk("div", "jr-pad-stack");
    stack.appendChild(cmd);
    const screen = mk("div", "jr-pad-screen");
    const list = mk("div", "jr-pad-list");
    const lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", "Index"));
    const rowsEl = mk("div", "jr-pad-rows");
    const go = (k) => { presentationToolPage.set(tool.id, k); rerender(); };
    let dragKey = null;
    const row = (k, num, movable) => {
      const r = mk("button", `jr-pad-row jr-pad-full pcp-row${k === page ? " on" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(k === page));
      const top = mk("span", "jr-pad-rowtop");
      top.append(mk("span", "jr-pad-n", num), mk("span", "jr-pad-d", k === "shared" ? "Library" : "Page"));
      if (k === "templates" && qrOpen(project)) top.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
      if (movable) { const g = mk("span", "pcp-grip", "≡"); g.title = "Drag to reorder"; top.appendChild(g); }
      r.append(top, mk("span", "jr-pad-t", PAGES[k]), mk("span", "jr-pad-s", facts(tool, project, k)));
      r.addEventListener("click", () => go(k));
      if (movable) {
        r.draggable = true; r.dataset.key = k;
        r.addEventListener("dragstart", (e) => { dragKey = k; r.classList.add("pcp-dragging"); try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", k); } catch (x) {} });
        r.addEventListener("dragend", () => { dragKey = null; r.classList.remove("pcp-dragging"); rowsEl.querySelectorAll(".pcp-drop-above, .pcp-drop-below").forEach((x) => x.classList.remove("pcp-drop-above", "pcp-drop-below")); });
        r.addEventListener("dragover", (e) => {
          if (!dragKey || dragKey === k) return;
          e.preventDefault();
          const below = e.offsetY > r.offsetHeight / 2;
          r.classList.toggle("pcp-drop-below", below); r.classList.toggle("pcp-drop-above", !below);
        });
        r.addEventListener("dragleave", () => r.classList.remove("pcp-drop-above", "pcp-drop-below"));
        r.addEventListener("drop", (e) => {
          e.preventDefault();
          const from = dragKey || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
          if (!from || from === k) return;
          const below = r.classList.contains("pcp-drop-below");
          const o = order(cfg).filter((x) => x !== from);
          o.splice(o.indexOf(k) + (below ? 1 : 0), 0, from);
          cfg.padOrder = o; flush(); rerender();
        });
        // keyboard: Alt+↑ / Alt+↓ moves the focused page
        r.addEventListener("keydown", (e) => {
          if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
          e.preventDefault();
          const o = order(cfg), i = o.indexOf(k), j = i + (e.key === "ArrowUp" ? -1 : 1);
          if (j < 0 || j >= o.length) return;
          [o[i], o[j]] = [o[j], o[i]]; cfg.padOrder = o; flush(); rerender();
          requestAnimationFrame(() => { const n = container.querySelector(`.pcp-row[data-key="${k}"]`); if (n) n.focus(); });
        });
      }
      return r;
    };
    const cat = (label, count) => { const hd = mk("div", "jr-pad-cat pcp-cat"); hd.append(mk("span", "jr-pad-cat-name", label), mk("span", "jr-pad-cat-count", String(count).padStart(2, "0"))); rowsEl.appendChild(hd); };
    if (project) {
      const o = order(cfg);
      cat(project.name, 1 + o.length);
      rowsEl.appendChild(row("scores", "01", false));
      o.forEach((k, i) => rowsEl.appendChild(row(k, String(i + 2).padStart(2, "0"), true)));
    } else {
      cat("No project yet", 0);
      rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", "Make one with “+ New Project” at the bottom."));
    }
    if (window.SharedProjectsModule && SharedProjectsModule.buildSection) { cat("Library", 1); rowsEl.appendChild(row("shared", "01", false)); }
    list.append(lh, rowsEl);

    const det = mk("div", "jr-pad-detail");
    const dh = mk("div", "jr-pad-dethead");
    dh.appendChild(mk("span", "jr-pad-dlabel", page === "none" ? "Presentation Calc" : PAGES[page]));
    const db = mk("div", "jr-pad-detbody pcp-body");
    const key = `${tool.id}|${projectId || ""}|${page}`; db.dataset.key = key;
    try {
      if (page === "none") db.appendChild(mk("p", "hint", 'A Presentation Calc is organized into projects (for example "Midterm Presentations"). Click "+ New Project", give it a name, then set up its Student Groups, Rubrics, Scores, and QR Forms.'));
      else if (page === "shared") db.appendChild(SharedProjectsModule.buildSection(tool, container));
      else if (page === "groups") db.appendChild(buildPresentationGroupsPage(tool, project, container));
      else if (page === "rubrics") db.appendChild(buildPresentationRubricsPage(tool, project, container));
      else if (page === "templates") db.appendChild(buildPresentationTemplatesPage(tool, project, container));
      else db.appendChild(buildPresentationScoresPage(tool, project, container));
    } catch (e) { db.appendChild(mk("p", "hint", `Couldn't show this page: ${e.message}`)); }
    det.append(dh, db);
    screen.append(list, det);
    stack.appendChild(screen);

    // ----- Foot: one pill per project, then "+ New Project" -----
    const foot = mk("div", "jr-stage-foot");
    const bars = mk("span", "jr-sf-bars jr-pad-bars pcp-projects"); bars.setAttribute("role", "tablist");
    cfg.projects.forEach((p) => {
      const x = mk("button", `jr-pad-bar${p.id === projectId ? " on" : ""}`); x.type = "button";
      x.setAttribute("role", "tab"); x.setAttribute("aria-selected", String(p.id === projectId)); x.title = p.name;
      x.append(mk("i"), mk("span", "", p.name));
      x.addEventListener("click", () => { presentationToolProject.set(tool.id, p.id); rerender(); });
      bars.appendChild(x);
    });
    const nx = mk("button", "jr-pad-bar pcp-newbar"); nx.type = "button"; nx.title = "Make a new project";
    nx.append(mk("i"), mk("span", "", "+ New Project")); nx.addEventListener("click", addProject);
    bars.appendChild(nx);
    const at = cfg.projects.findIndex((p) => p.id === projectId);
    foot.append(mk("span", "", "Link"), bars, mk("span", "", at >= 0 ? `Project ${at + 1} of ${cfg.projects.length}` : "No projects"));

    wrap.append(head, stack, foot);
    container.appendChild(wrap);
    if (scrollAt.has(key)) { const y = scrollAt.get(key); requestAnimationFrame(() => { db.scrollTop = y; }); }
    fitSoon();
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
.pcp-host .pcp-cat { position:sticky; top:0; z-index:1; display:flex; gap:8px; padding:6px 12px; border-bottom:1px solid var(--line); background:var(--paper); font-size:.78rem; font-weight:700; }
.pcp-host .pcp-cat .jr-pad-cat-name { flex:1; }
.pcp-host .pcp-grip { margin-left:auto; cursor:grab; font-size:1rem; line-height:1; color:var(--ink-soft); padding:0 2px; }
.pcp-host .pcp-row[draggable="true"] { cursor:grab; }
.pcp-host .pcp-row.pcp-dragging { opacity:.45; }
.pcp-host .pcp-row.pcp-drop-above { box-shadow:inset 0 3px 0 var(--green); }
.pcp-host .pcp-row.pcp-drop-below { box-shadow:inset 0 -3px 0 var(--green); }
.pcp-host .pcp-projects { flex-wrap:wrap; justify-content:center; gap:6px 10px; max-width:70%; }
.pcp-host .pcp-projects .jr-pad-bar span { max-width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pcp-host .pcp-newbar i { background:none !important; border:1px dashed currentColor; height:3px !important; }
.pcp-host .pcp-newbar { opacity:.8; } .pcp-host .pcp-newbar:hover { opacity:1; }
[data-theme="tron-legacy"] .pcp-host .pcp-cat { background:rgba(0,20,26,.96); font-family:var(--font-heading); font-size:.58rem; font-weight:400; letter-spacing:.22em; text-transform:uppercase; color:#4fe0ff; border-bottom-color:rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .pcp-host .pcp-grip { color:#4fe0ff; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-above { box-shadow:inset 0 3px 0 #00d9ff; }
[data-theme="tron-legacy"] .pcp-host .pcp-row.pcp-drop-below { box-shadow:inset 0 -3px 0 #00d9ff; }
`;
  document.head.appendChild(css);
})();
