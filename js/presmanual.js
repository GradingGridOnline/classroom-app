// ===== Presentation Calc: type Teacher scores and comments in by hand =====
// Adds an "Enter by hand" button to every Teacher data set in 4 QR Forms. It opens its own browser window (it stays
// open while the rest of the app is used) with one row per group (a box for each active Teacher rubric plus a comment)
// and a box for a comment to everyone. Under each comment box, a list of the ready-made phrases this form offers
// (its phrase collections, the same as on the QR form); picking one adds it to the comment. It saves by itself as you type; Save saves now and keeps the window open.
// What you type is stored in the data set under the respondent "manual:<name>", next to any QR answers;
// Get Responses keeps it. Load AFTER app.js.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const PREFIX = "manual:";

  const wins = new Map(); // data set id -> its pop-out window

  /**
   * Its own browser window (one per data set): it stays open while you use the rest of the app. What you type is
   * saved by itself a moment after you stop typing; Save saves now and keeps the window open.
   */
  function openWindow(tool, project, set0, onSaved) {
    const columns = ScoringModule.presentationColumns(tool.id, project.id).filter((c) => c.kind === "teacher");
    const groups = ScoringModule.presentationGroups(tool.id, project.id);
    if (!columns.length) { alert('There are no Active Teacher Rubrics yet. Open "Rubrics" and activate at least one.'); return; }
    if (!groups.length) { alert("There are no groups yet."); return; }
    const old = wins.get(set0.id);
    if (old && !old.closed) { old.focus(); return; }
    const w = window.open("", `ggo-pres-manual-${set0.id}`, `width=${Math.min(1000, screen.availWidth - 40)},height=${Math.min(760, screen.availHeight - 60)},resizable=yes,scrollbars=yes`);
    if (!w) { alert("The window was blocked. Allow pop-ups for this site and try again."); return; }
    wins.set(set0.id, w);
    const d = w.document;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Enter by hand</title></head><body></body></html>');
    d.close();
    document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const n = d.createElement("link"); n.rel = "stylesheet"; n.href = l.href; d.head.appendChild(n); });
    const st = d.createElement("style");
    st.textContent = `
/* the window: heading and name at the top, the table scrolls in the middle with its rubric row frozen, Save at the bottom */
html, body { height:100%; }
body { margin:0; padding:16px 20px 0; box-sizing:border-box; display:flex; flex-direction:column; overflow:hidden; background:var(--paper); color:var(--ink); font-family:var(--font-body); }
body > * { flex:none; }
body > .pm-scroll { flex:1 1 auto; min-height:0; overflow:auto; }
.pm-scroll table.roster-table { display:table !important; overflow:visible !important; max-width:none; }
.pm-scroll table.roster-table thead th { position:sticky; top:0; z-index:3; background:linear-gradient(var(--card, #fff), var(--card, #fff)), var(--paper, #fff) !important; box-shadow:0 2px 0 var(--line, #ccc); }
body::before { display:none !important; }
.pm-head { display:flex; justify-content:space-between; gap:12px; align-items:flex-start; }
.pm-head h3 { margin:0 0 6px; }
.pm-bar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:12px; padding:10px 0; background:var(--paper); border-top:1px solid var(--line); }
.pm-state { font-size:.85rem; color:var(--ink-soft); }
.pm-state.bad { color:var(--marker, #c0392b); font-weight:600; }
input.pm-bad { outline:2px solid var(--marker, #c0392b); }
table.roster-table td { vertical-align:top; }
select.pm-phrase { display:block; width:100%; min-width:180px; margin-top:4px; font:inherit; font-size:.85rem; }`;
    d.head.appendChild(st);
    const syncTheme = () => ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) d.documentElement.setAttribute(a, v); else d.documentElement.removeAttribute(a); });
    syncTheme();
    const themeTimer = setInterval(() => { if (w.closed) { clearInterval(themeTimer); return; } syncTheme(); }, 1000);
    d.title = `Enter by hand — ${set0.name}`;
    const ed = buildEditor(d, d.body, tool, project, set0, onSaved, { close: () => w.close() });
    // closing the window (✕, Close, or the window's own close button): save what's left first
    w.addEventListener("pagehide", () => { ed.flush(); clearInterval(themeTimer); wins.delete(set0.id); });
    w.focus();
  }

  /**
   * The editor itself, built into root (the pop-out window's body, or a box in the page — the Console).
   * opts.close: a Close button's action (the window only). Returns { flush: save now if anything changed }.
   */
  function buildEditor(d, root, tool, project, set0, onSaved, opts) {
    opts = opts || {};
    const columns = ScoringModule.presentationColumns(tool.id, project.id).filter((c) => c.kind === "teacher");
    const groups = ScoringModule.presentationGroups(tool.id, project.id);
    const el = (tag, cls, text) => { const n = d.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const btn = (label, cls, fn) => { const b = el("button", cls, label); b.type = "button"; b.addEventListener("click", fn); return b; };
    // the data set as it is now (the app may have reloaded it since the window opened)
    const liveSet = () => ScoringModule.presentationDataSets(tool.id, project.id, "teacher").find((x) => x.id === set0.id) || null;

    // ready-made phrases: the collections this form offers (as on its QR form), grouped by category
    const phraseSelects = [];
    const phraseList = () => {
      if (!window.PhraseBankModule) return [];
      const set = liveSet() || set0;
      return PhraseBankModule.forForm(ScoringModule.presentationSetPhraseCollections(project, set, "teacher"));
    };
    const fillPhrases = (sel) => {
      const list = phraseList();
      sel.textContent = ""; sel.hidden = !list.length;
      const first = el("option", "", "＋ Add a ready-made phrase…"); first.value = ""; sel.appendChild(first);
      const groupsByCat = new Map();
      list.forEach((p) => { if (!groupsByCat.has(p.c)) groupsByCat.set(p.c, []); groupsByCat.get(p.c).push(p.t); });
      groupsByCat.forEach((texts, cat) => {
        const parent = cat ? el("optgroup") : sel; if (cat) { parent.label = cat; sel.appendChild(parent); }
        texts.forEach((t) => { const o = el("option", "", t.length > 90 ? `${t.slice(0, 88)}…` : t); o.value = t; o.title = t; parent.appendChild(o); });
      });
    };
    /** A list under a comment box: choosing a phrase adds it to the end of the comment. */
    const phraseSelect = (ta, onInput) => {
      const sel = el("select", "pm-phrase"); sel.setAttribute("aria-label", "Add a ready-made phrase to this comment");
      fillPhrases(sel);
      sel.addEventListener("change", () => {
        const t = sel.value; sel.value = ""; if (!t) return;
        const cur = ta.value; ta.value = cur && !/\s$/.test(cur) ? `${cur} ${t}` : cur + t;
        onInput(ta.value);
        ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      });
      phraseSelects.push(sel);
      return sel;
    };
    if (window.PhraseBankModule) PhraseBankModule.ensureLoaded().then(() => phraseSelects.forEach(fillPhrases)).catch(() => {});

    const head = el("div", "pm-head");
    const title = el("h3", "", `Enter Teacher scores by hand — ${set0.name}`);
    head.appendChild(title);
    if (opts.close) head.appendChild(btn("✕ Close", "btn btn-ghost btn-small", opts.close));
    root.appendChild(head);
    root.appendChild(el("p", "hint", `One row per group. Leave a box empty to skip it. Scores run from 0 to the rubric's points; type E for exempt (that rubric is left out of the group's total). What you type is saved by itself${opts.close ? "; this window stays open while you use the rest of the app" : ""}. Typing the same name again later edits what you entered before; use a different name for another teacher.`));

    const who = el("input"); who.type = "text"; who.value = "Teacher"; who.style.maxWidth = "220px";
    const whoRow = el("div", "mapping-row"); whoRow.append(el("label", "", "Entered by"), who);
    root.appendChild(whoRow);

    const state = { scores: {}, comments: {}, global: "" };
    let curKey = "";
    const keyOf = () => PREFIX + (who.value.trim() || "Teacher");
    const load = () => {
      const set = liveSet() || set0, key = keyOf();
      curKey = key;
      state.scores = {}; state.comments = {}; state.global = "";
      (set.scores || []).forEach(([k, g, e, v]) => { if (k === key) state.scores[`${g}|${e}`] = String(v); });
      (set.comments || []).forEach(([k, g, t]) => { if (k === key) { if (g === 0) state.global = t; else state.comments[g] = t; } });
    };

    const holder = el("div", "pm-scroll"); // scrolls; the rubric names stay at its top
    root.appendChild(holder);
    const inputs = new Map(); // "g|entryId" -> its box
    const draw = () => {
      load();
      holder.innerHTML = ""; inputs.clear(); phraseSelects.length = 0;
      const table = el("table", "roster-table"); table.style.width = "100%";
      const hr = el("tr"); hr.appendChild(el("th", "", "Group"));
      columns.forEach((c) => hr.appendChild(el("th", "", `${c.text} (/${c.points})`)));
      hr.appendChild(el("th", "", "Comment"));
      const th = el("thead"); th.appendChild(hr); table.appendChild(th);
      const tb = el("tbody"); table.appendChild(tb);
      groups.forEach((g) => {
        const tr = el("tr");
        const members = project.roster.filter((e) => e.group === g).map((e) => e.name || "(unnamed)").join(", ");
        const gtd = el("td", "", `Group ${g}`); if (members) gtd.appendChild(el("div", "hint", members));
        tr.appendChild(gtd);
        columns.forEach((c) => {
          const td = el("td"), inp = el("input"); inp.type = "text"; inp.className = "scoring-score-input"; inp.placeholder = `/${c.points}`;
          inp.title = `0–${c.points}, or E for exempt (this rubric is left out of the group's total)`;
          inp.value = state.scores[`${g}|${c.entryId}`] || "";
          inp.addEventListener("input", () => { state.scores[`${g}|${c.entryId}`] = inp.value; changed(); });
          inputs.set(`${g}|${c.entryId}`, inp);
          td.appendChild(inp); tr.appendChild(td);
        });
        const ctd = el("td"), ta = el("textarea"); ta.rows = 2; ta.style.cssText = "width:100%;min-width:180px;font:inherit;";
        ta.value = state.comments[g] || ""; ta.addEventListener("input", () => { state.comments[g] = ta.value; changed(); });
        ctd.append(ta, phraseSelect(ta, (v) => { state.comments[g] = v; changed(); })); tr.appendChild(ctd);
        tb.appendChild(tr);
      });
      holder.appendChild(table);
      const gl = el("div", "mapping-row"); gl.appendChild(el("label", "", "Comment to everyone"));
      const gta = el("textarea"); gta.rows = 2; gta.style.cssText = "width:100%;font:inherit;"; gta.value = state.global;
      gta.addEventListener("input", () => { state.global = gta.value; changed(); });
      const gbox = el("div"); gbox.style.flex = "1"; gbox.append(gta, phraseSelect(gta, (v) => { state.global = v; changed(); }));
      gl.appendChild(gbox); holder.appendChild(gl);
    };

    const bar = el("div", "pm-bar");
    const stateEl = el("span", "pm-state", "");
    const say = (t, bad) => { stateEl.textContent = t; stateEl.classList.toggle("bad", !!bad); };
    bar.append(btn("Save", "btn btn-primary", () => save(true)));
    if (opts.close) bar.appendChild(btn("Close", "btn btn-ghost", opts.close));
    bar.appendChild(stateEl);
    root.appendChild(bar);

    let timer = 0, dirty = false;
    function changed() { dirty = true; say("Not saved yet…"); clearTimeout(timer); timer = setTimeout(() => save(false), 800); }

    /** Save what's typed into the data set (the window stays open). Returns false if nothing could be saved. */
    function save(now) {
      clearTimeout(timer);
      const set = liveSet();
      if (!set) { say("This data set no longer exists (it was deleted). Nothing was saved.", true); return false; }
      const key = curKey || keyOf();
      const newScores = [], newComments = [], bad = []; let clamped = 0;
      inputs.forEach((inp) => inp.classList.remove("pm-bad"));
      groups.forEach((g) => {
        columns.forEach((c) => {
          const raw = String(state.scores[`${g}|${c.entryId}`] ?? "").trim();
          if (raw === "") return;
          if (raw.toUpperCase() === "E") { newScores.push([key, g, c.entryId, "E"]); return; } // exempt: left out of the group's total
          let v = Number(raw);
          if (Number.isNaN(v)) { bad.push(`Group ${g} ${c.text}`); const inp = inputs.get(`${g}|${c.entryId}`); if (inp) inp.classList.add("pm-bad"); return; }
          if (v < 0) { v = 0; clamped++; }
          if (c.points > 0 && v > c.points) { v = c.points; clamped++; }
          newScores.push([key, g, c.entryId, v]);
        });
        const t = String(state.comments[g] || "").trim();
        if (t) newComments.push([key, g, t]);
      });
      if (bad.length) { say(`Not saved — not a number or E: ${bad.slice(0, 4).join("; ")}. Fix the red box${bad.length === 1 ? "" : "es"}.`, true); return false; }
      if (String(state.global || "").trim()) newComments.push([key, 0, String(state.global).trim()]);
      set.scores = (set.scores || []).filter((r) => r[0] !== key).concat(newScores);
      set.comments = (set.comments || []).filter((r) => r[0] !== key).concat(newComments);
      const names = new Set([...set.scores, ...set.comments].filter((r) => String(r[0]).startsWith(PREFIX)).map((r) => r[0]));
      const qrCount = Math.max(0, (set.respondentCount || 0) - (set._manualCount || 0));
      set._manualCount = names.size;
      set.respondentCount = qrCount + names.size;
      set.syncedAt = new Date().toISOString();
      dirty = false;
      const tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      say(`Saved ${tm}${clamped ? ` — ${clamped} score(s) were limited to the rubric's range` : ""}.`);
      onSaved(set, clamped, now);
      return true;
    }

    who.addEventListener("change", () => { if (dirty) save(false); draw(); say(""); }); // switching name: save the old name's entries, then load the new name's
    draw();
    return { flush: () => { if (dirty) save(false); } };
  }

  // after a save: reload the grid if this set is the one in use, save the app, and redraw the Presentation Calc —
  // unless you're typing somewhere in it right now (then it redraws when you leave that box)
  const redrawLater = new WeakMap();
  function afterSave(tool, project, container, set, clamped) {
    let extra = "";
    const inUse = ScoringModule.presentationSelectedSet(tool.id, project.id, "teacher");
    if (inUse && inUse.id === set.id) { const r = ScoringModule.presLoadDataSet(tool.id, project.id, "teacher"); extra = ` Loaded into the scoring grid (${r.applied} cell(s)).`; }
    if (typeof presFormStatus !== "undefined") presFormStatus.set(`${tool.id}|${project.id}|teacher`, `Saved your typed-in scores and comments in "${set.name}".${clamped ? ` ${clamped} score(s) were limited to the rubric's range.` : ""}${extra}`);
    if (typeof presFormsSave === "function") presFormsSave();
    document.dispatchEvent(new CustomEvent("ggo-pres-manual-saved", { detail: { setId: set.id } })); // the Console refreshes its Teacher field
    if (!container || !container.isConnected) return;
    const a = document.activeElement;
    const typing = a && container.contains(a) && (a.matches("input, textarea, select") || a.isContentEditable);
    if (!typing) { renderScoringToolView(tool, container); return; }
    if (redrawLater.has(container)) return;
    const go = () => { container.removeEventListener("focusout", wait); redrawLater.delete(container); if (container.isConnected) renderScoringToolView(tool, container); };
    const wait = () => setTimeout(() => { const b = document.activeElement; if (!(b && container.contains(b) && b.matches("input, textarea, select"))) go(); }, 0);
    redrawLater.set(container, wait);
    container.addEventListener("focusout", wait);
  }

  /** For the Console: the editor in a box of this page. Returns { flush } (null if there are no rubrics or groups). */
  window.PresManual = {
    inline(root, tool, project, set, container) {
      const columns = ScoringModule.presentationColumns(tool.id, project.id).filter((c) => c.kind === "teacher");
      if (!columns.length || !ScoringModule.presentationGroups(tool.id, project.id).length) return null;
      root.classList.add("pm-inline");
      return buildEditor(document, root, tool, project, set, (saved, clamped) => {
        afterSave(tool, project, container, saved, clamped);
        document.dispatchEvent(new CustomEvent("ggo-pres-manual-inline-saved", { detail: { root } })); // (the Console's other copy of this grid shows it)
      }, {});
    },
    open: (tool, project, set, container) => openWindow(tool, project, set, (saved, clamped) => afterSave(tool, project, container, saved, clamped)),
  };

  const orig = window.buildPresDataSetTable;
  if (typeof orig !== "function") return;
  window.buildPresDataSetTable = function (tool, project, container, kind, statusEl) {
    const table = orig.apply(this, arguments);
    if (kind !== "teacher") return table;
    const sets = ScoringModule.presentationDataSets(tool.id, project.id, kind);
    // each data set's buttons line (its second line)
    const rows = [...table.querySelectorAll("tbody.pres-ds-set > tr.pres-ds-actions")];
    rows.forEach((tr, i) => {
      const set = sets[i]; const cell = tr.querySelector(".pres-ds-buttons");
      if (!set || !cell) return;
      const b = mk("button", "btn btn-primary btn-small", "Enter by hand"); b.type = "button";
      b.title = "Type Teacher scores and comments in yourself, group by group — in its own window, saved as you type";
      b.addEventListener("click", () => openWindow(tool, project, set, (saved, clamped) => afterSave(tool, project, container, saved, clamped)));
      cell.insertBefore(b, cell.firstChild);
    });
    return table;
  };
})();
