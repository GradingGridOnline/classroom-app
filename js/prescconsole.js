// ===== Presentation Calc: Console =====
// A full-screen view for running a project during the presentations (the 🖥 Console button where the view chooser was).
// Built on GGOConsole (js/ggoconsole.js: the bar, layouts, windows, Auto-refresh, Esc). Its windows:
//   • Enter by hand: the Teacher Enter-by-hand grid, right in the page, saved as you type
//   • Teacher, Audience and Peer Evaluation: its QR code (show / launch / close), Get Responses, who's logged in, its data
//   • Scores: the project's scoring grid
// "Get all responses" refreshes every open QR form of the project at once.
// Load AFTER app.js, presmanual.js, prescalcpad.js and ggoconsole.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const btn = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", fn); return x; };
  const KINDS = [["teacher", "Teacher Scores"], ["audience", "Audience Scores"], ["peer", "Peer Evaluation"]];
  const tm = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");

  let S = null; // { tool, projectId, container, editor, shown: {kind: setId}, manualSet, msgs }
  const project = () => S && ScoringModule.getPresentationProject(S.tool.id, S.projectId);
  const setsOf = (kind) => ScoringModule.presentationDataSets(S.tool.id, S.projectId, kind);
  /** The data set a field shows: the one picked here, else one with its QR code open, else the one in use, else the newest. */
  function shownSet(kind) {
    const sets = setsOf(kind);
    const picked = sets.find((s) => s.id === S.shown[kind]);
    if (picked) return picked;
    const open = sets.filter((s) => s.token);
    return open[open.length - 1] || ScoringModule.presentationSelectedSet(S.tool.id, S.projectId, kind) || sets[sets.length - 1] || null;
  }
  /** After new answers: the kind's scores go into the grid again (when the grid uses this kind's data sets). */
  function reloadGrid(kind) {
    const p = project();
    if (ScoringModule.presentationSelectedSet(S.tool.id, S.projectId, kind) || ScoringModule.presDataMode(p, kind).type !== "standard") ScoringModule.presLoadDataSet(S.tool.id, S.projectId, kind);
  }
  const redrawMain = () => { if (S && S.container && S.container.isConnected) renderScoringToolView(S.tool, S.container); };
  const onManualSaved = () => { if (S) GGOConsole.redraw("teacher"); };

  function open(tool, projectId, container) {
    S = { tool, projectId, container, editor: null, shown: {}, msgs: {} };
    document.addEventListener("ggo-pres-manual-saved", onManualSaved);
    const video = !!(tool.video && window.VideoPres); // Video Presentations: a Videos window (the player's controls) comes first
    const panels = [["manual", "Enter by hand", "pcc-sec-manual"], ["teacher", "Teacher Scores", "pcc-field pres-qf pres-qf-teacher"], ["audience", "Audience Scores", "pcc-field pres-qf pres-qf-audience"], ["peer", "Peer Evaluation", "pcc-field pres-qf pres-qf-peer"], ["scores", "Scores", "pcc-sec-scores"]];
    if (video) panels.unshift(["videos", "Videos", "pcc-sec-videos"]);
    GGOConsole.open({
      id: video ? "pcv" : "pcc", label: video ? "Video Presentations Console" : "Presentation Console",
      panels,
      defaults: video ? {
        standard: ["videos", "teacher", "audience", "peer", "manual"], stack: ["videos", "manual", "audience", "teacher", "peer"],
        quad: ["videos", "manual", "audience", "teacher"], mainside: ["manual", "videos", "audience"], topthree: ["videos", "teacher", "audience", "peer"],
        three: ["videos", "manual", "audience"], two: ["videos", "manual"],
      } : {
        standard: ["manual", "teacher", "audience", "peer", "scores"], stack: ["manual", "audience", "teacher", "peer", "scores"],
        quad: ["manual", "audience", "teacher", "peer"], mainside: ["manual", "audience", "scores"], topthree: ["manual", "teacher", "audience", "peer"],
        three: ["manual", "audience", "peer"], two: ["manual", "audience"],
      },
      stable: ["manual"],
      picker: () => {
        const cfg = ScoringModule.getPresentationConfig ? ScoringModule.getPresentationConfig(S.tool.id) : null;
        const projects = (cfg && cfg.projects) || ScoringModule.presentationProjects(S.tool.id) || [];
        return { label: "Project", options: projects.map((x) => [x.id, x.name]), value: S.projectId,
          onChange: (v) => { S.projectId = v; S.shown = {}; S.manualSet = null; try { presentationToolProject.set(S.tool.id, v); } catch (e) {} GGOConsole.draw(); redrawMain(); } };
      },
      fill: (key, box, sec) => {
        if (!project()) { box.appendChild(mk("p", "hint", "That project no longer exists.")); return; }
        if (key === "videos") box.appendChild(VideoPres.board(S.tool, project(), () => GGOConsole.redraw("videos")));
        else if (key === "manual") buildManual(box);
        else if (key === "scores") buildScores(box);
        else buildField(key, box, sec);
      },
      beforeDraw: () => { if (S && S.editor) { try { S.editor.flush(); } catch (e) {} S.editor = null; } },
      getAll, getAllTitle: "Copies the answers from every open QR code of this project",
      onClose: () => { document.removeEventListener("ggo-pres-manual-saved", onManualSaved); const was = S; S = null; if (was.container && was.container.isConnected) renderScoringToolView(was.tool, was.container); },
    });
  }

  // ---------------------------------------------------------------- Enter by hand
  function buildManual(box) {
    const p = project();
    const sets = setsOf("teacher");
    const top = mk("div", "pcc-row");
    if (!sets.length) {
      top.append(mk("span", "hint", "There's no Teacher data set yet. "), btn("＋ New Teacher data set", () => {
        try { PresentationFormsModule.addSet(S.tool.id, S.projectId, "teacher"); presFormsSave(); } catch (err) { alert(err.message); return; }
        GGOConsole.draw(); redrawMain();
      }, "btn btn-primary btn-small"));
      box.appendChild(top); return;
    }
    const cur = sets.find((s) => s.id === S.manualSet) || ScoringModule.presentationSelectedSet(S.tool.id, S.projectId, "teacher") || sets[sets.length - 1];
    S.manualSet = cur.id;
    if (sets.length > 1) {
      const sel = mk("select"); sel.setAttribute("aria-label", "Teacher data set");
      sets.forEach((s) => { const o = mk("option", "", s.name); o.value = s.id; sel.appendChild(o); });
      sel.value = cur.id;
      sel.addEventListener("change", () => { if (S.editor) S.editor.flush(); S.manualSet = sel.value; GGOConsole.draw(); });
      top.append(mk("span", "pcc-lab", "Data set"), sel);
      box.appendChild(top);
    }
    const host = mk("div", "pcc-manual");
    box.appendChild(host);
    S.editor = window.PresManual ? PresManual.inline(host, S.tool, p, cur, S.container) : null;
    if (!S.editor) host.appendChild(mk("p", "hint", "Teacher scores need at least one Active Teacher Rubric (3 Rubrics) and groups (2 Student Groups)."));
  }

  // ---------------------------------------------------------------- Teacher / Audience / Peer
  function buildField(kind, box, sec) {
    const p = project();
    const sets = setsOf(kind);
    const set = shownSet(kind);
    sec.setExtra(set ? `${set.token ? "● QR open" : "QR closed"} · ${set.respondentCount || 0} response(s)` : "no data set");
    sec.setLive(!!(set && set.token));
    if (!set) {
      box.appendChild(mk("p", "hint", `No ${kind === "peer" ? "Peer Evaluation" : kind === "teacher" ? "Teacher" : "Audience"} data set yet.`));
      box.appendChild(btn("＋ New data set", () => { try { PresentationFormsModule.addSet(S.tool.id, S.projectId, kind); presFormsSave(); } catch (err) { alert(err.message); return; } GGOConsole.redraw(kind); redrawMain(); }, "btn btn-primary btn-small"));
      return;
    }
    const row = mk("div", "pcc-row");
    if (sets.length > 1) {
      const sel = mk("select"); sel.setAttribute("aria-label", "Data set shown");
      const inUse0 = ScoringModule.presentationSelectedSet(S.tool.id, S.projectId, kind);
      sets.forEach((s) => { const o = mk("option", "", `${s.name}${s.token ? " — QR open" : ""}${inUse0 && inUse0.id === s.id ? " — in use" : ""}`); o.value = s.id; sel.appendChild(o); });
      sel.value = set.id;
      sel.addEventListener("change", () => { S.shown[kind] = sel.value; sel.blur(); GGOConsole.redraw(kind); });
      row.append(sel);
    } else row.append(mk("strong", "", set.name));
    const inUse = ScoringModule.presentationSelectedSet(S.tool.id, S.projectId, kind);
    const facts = [set.token ? "● QR open" : "QR closed", `${set.respondentCount || 0} response(s)`];
    if (set.syncedAt) facts.push(`updated ${tm(set.syncedAt)}`);
    if (inUse && inUse.id === set.id) facts.push("in use");
    else if (ScoringModule.presSetCounts && ScoringModule.presDataMode(p, kind).type !== "standard" && ScoringModule.presSetCounts(set)) facts.push("counts");
    row.appendChild(mk("span", `pcc-facts${set.token ? " live" : ""}`, facts.join(" · ")));
    box.appendChild(row);
    const msg = mk("p", "pcc-msg", S.msgs[kind] || "");
    const say = (t) => { S.msgs[kind] = t; msg.textContent = t; };
    const acts = mk("div", "pcc-row pcc-acts");
    const run = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { say(err.message); } b.disabled = false; };
    const after = () => { GGOConsole.redraw(kind); GGOConsole.redraw("scores"); redrawMain(); };
    if (set.token) {
      acts.appendChild(btn("Show QR Code", () => openQr(kind, set), "btn btn-primary btn-small"));
      acts.appendChild(btn("Get Responses", run(async () => { say("Getting responses…"); say(await getOne(kind, set)); after(); }), "btn btn-primary btn-small", "Copies the answers sent so far into this data set"));
      acts.appendChild(btn("Close QR Code", run(async () => {
        if (!confirm("Close this QR code? People can no longer answer. Its answers are copied in first (Get Responses), then the answers on the server are deleted. The data set stays.")) return;
        try { await getOne(kind, set); } catch (e) { /* closing anyway was asked for */ }
        await PresentationFormsModule.close(S.tool.id, S.projectId, set.id);
        presFormsSave(); say(`"${set.name}": QR code closed. The data set is kept.`); after();
      }), "btn btn-ghost btn-small pcc-danger"));
    } else {
      acts.appendChild(btn("Launch New QR Code", run(async () => {
        if ((set.respondentCount || 0) > 0 && !confirm(`"${set.name}" already holds ${set.respondentCount} response(s). A new QR code starts with no answers, and Get Responses will replace this data set's answers with the new form's. Launch anyway?`)) return;
        let minutes = 0;
        if (kind === "peer") { try { minutes = Number(localStorage.getItem(`ggo-pres-timer-${kind}`)) || 0; } catch (e) {} }
        else minutes = Number(set.timeLimit) || 0;
        const made = await PresentationFormsModule.launch(S.tool.id, S.projectId, set.id, minutes);
        presFormsSave();
        say(`"${set.name}" is open${kind === "teacher" ? "" : ` for ${made.count} student(s)`}.`);
        openQr(kind, set); GGOConsole.redraw(kind); redrawMain();
      }), "btn btn-primary btn-small"));
    }
    if (kind === "teacher") acts.appendChild(btn("Enter by hand ↑", () => { const m = document.querySelector(".pcc .pcc-p-manual"); if (m) { m.classList.remove("shut"); m.scrollIntoView({ behavior: "smooth", block: "start" }); } }, "btn btn-ghost btn-small", "The Enter-by-hand grid in the Console"));
    box.append(acts, msg);
    if (set.token && kind !== "teacher" && typeof buildPresLoginsPanel === "function") box.appendChild(buildPresLoginsPanel(S.tool, p, set));
    try { const d = buildScoreSheetDetails(S.tool, p, set); d.classList.add("pcc-data"); box.appendChild(d); }
    catch (err) { box.appendChild(mk("p", "hint", `Couldn't show the data: ${err.message}`)); }
  }
  function openQr(kind, set) {
    window.open(`presqr.html?k=${kind}&u=${encodeURIComponent(PresentationFormsModule.urlFor(set.token) + (window.QRStyles ? QRStyles.query(set.style) : ""))}${typeof qrCourseQuery === "function" ? qrCourseQuery() : ""}`, "ggo-pres-qr", "width=480,height=620");
  }
  /** Copies one data set's answers in; returns a sentence about it. */
  async function getOne(kind, set) {
    const r = await PresentationFormsModule.sync(S.tool.id, S.projectId, set.id);
    reloadGrid(kind);
    presFormsSave();
    return kind === "teacher" ? `"${set.name}": ${r.responses} teacher response(s).${r.note}` : `"${set.name}": ${r.responses} of ${r.expected} have answered.${r.note}`;
  }
  /** Every open QR code of the project (the Console then shows everything again). */
  async function getAll() {
    const open = KINDS.flatMap(([kind]) => setsOf(kind).filter((s) => s.token).map((s) => [kind, s]));
    const vp = S.tool.video && window.VideoPres && project().videoForm;
    if (vp) { try { await VideoPres.getLinks(project()); } catch (e) {} }
    if (!open.length) return vp ? `Got the video links · ${tm(new Date().toISOString())}` : "No QR code is open.";
    let n = 0, bad = "";
    for (const [kind, s] of open) { try { await getOne(kind, s); n++; } catch (e) { bad = e.message; } }
    redrawMain();
    return bad ? `Couldn't get everything: ${bad}` : `Got responses from ${n} QR code${n === 1 ? "" : "s"} · ${tm(new Date().toISOString())}`;
  }

  // ---------------------------------------------------------------- Scores
  function buildScores(box) {
    const built = buildPresentationScoresPage(S.tool, project(), S.container);
    // one section called "Scores": its contents only (the window already says Scores)
    const only = built.children.length === 1 && built.firstElementChild.classList.contains("pres-section") ? built.firstElementChild : null;
    const ob = only && only.querySelector(":scope > .pres-section-body");
    if (ob) { while (ob.firstChild) box.appendChild(ob.firstChild); } else box.appendChild(built);
  }

  window.PresConsole = { open, close: () => GGOConsole.close(), isOpen: () => !!S && GGOConsole.isOpen() };
})();
