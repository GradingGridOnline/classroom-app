// ===== Roster → Roster settings: the kept roster file =====
// When a roster file (CSV / Excel) is uploaded, its rows are kept (one file per course: roster-source-<courseId>.json)
// so they can be re-processed later without uploading again: fill in or change names, class numbers, IDs,
// pronunciations, extra columns, and email addresses built from the file's own columns
// (e.g. "{Student ID}@school.ac.jp"). Re-processing updates the students already on the roster (matched by row,
// School ID, name or class number), so their scores, attendance, notes and seats stay with them.
// Load AFTER app.js and roster-import.js.
(function () {
  if (typeof RosterModule === "undefined" || typeof RosterImport === "undefined") return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.preventDefault(); fn(e); }); return x; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const norm = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const fileName = (cid) => `roster-source-${cid}.json`;
  const KEEP = "ggo-roster-keepfile";
  const keepOn = () => { try { return localStorage.getItem(KEEP) !== "off"; } catch (e) { return true; } };

  let src = null, srcFor = null, loading = null; // the kept file of the open course
  async function loadSrc() {
    const cid = RosterModule.currentCourseId; if (!cid) return null;
    if (srcFor === cid) return src;
    if (!loading) loading = (async () => { try { const d = await storage.loadFile(fileName(cid)); src = d && Array.isArray(d.rows) ? d : null; } catch (e) { src = null; } srcFor = cid; loading = null; return src; })();
    return loading;
  }
  async function saveSrc(d) {
    const cid = RosterModule.currentCourseId; if (!cid) throw new Error("No course is open.");
    src = d; srcFor = cid;
    await storage.saveFile(fileName(cid), d);
  }
  async function dropSrc() {
    const cid = RosterModule.currentCourseId; if (!cid) return;
    src = null; srcFor = cid;
    if (typeof storage.deleteFile === "function") await storage.deleteFile(fileName(cid)); else await storage.saveFile(fileName(cid), {});
  }

  // ---------- an upload keeps its file ----------
  let lastFile = "", lastMapping = null;
  const origParse = RosterImport.parseFile.bind(RosterImport);
  RosterImport.parseFile = async function (file) { const r = await origParse(file); lastFile = file && file.name ? file.name : ""; return r; };
  const origBuild = RosterImport.buildStudents.bind(RosterImport);
  RosterImport.buildStudents = function (mapping) { lastMapping = mapping; return origBuild(mapping); };
  const origReplace = RosterModule.replaceAll.bind(RosterModule);
  RosterModule.replaceAll = function (students) {
    const r = origReplace(students);
    if (keepOn() && lastMapping && RosterImport.rows.length === this.students.length) {
      const fid = `f${Date.now().toString(36)}`;
      this.students.forEach((s, i) => { s.src = { f: fid, r: i }; }); // which row of the kept file each student came from
      saveSrc({ id: fid, fileName: lastFile, uploadedAt: new Date().toISOString(), headers: RosterImport.headers.slice(), rows: RosterImport.rows.map((row) => row.map((c) => String(c ?? ""))), imported: true, mapping: lastMapping, recipe: null })
        .then(() => { if (open) render(); })
        .catch((e) => say(`The roster was imported, but its file couldn't be kept: ${e.message}`));
    }
    lastMapping = null;
    return r;
  };

  // ---------- the settings box ----------
  const anchor = document.getElementById("email-settings");
  if (!anchor) return;
  const box = mk("div", "attendance-settings rsrc"); box.id = "roster-source-settings";
  const head = mk("div", "attendance-settings-header");
  const tgl = b("Edit Settings", () => { open = !open; if (!open) rp = null; render(); });
  head.append(mk("h3", "", "Roster settings"), tgl);
  const body = mk("div", "rsrc-body"); body.hidden = true;
  const status = mk("p", "status rsrc-status");
  box.append(head, body);
  anchor.parentNode.insertBefore(box, anchor);
  let open = false, rp = null; // rp: the re-process choices while it's open
  let sayT = null;
  function say(t, ms = 4000) { status.textContent = t; clearTimeout(sayT); if (ms) sayT = setTimeout(() => { status.textContent = ""; }, ms); }

  const fi = mk("input"); fi.type = "file"; fi.accept = ".csv,.xlsx,.xls"; fi.hidden = true; box.appendChild(fi);
  fi.addEventListener("change", async () => { // keep a file without changing the roster
    const file = fi.files[0]; fi.value = ""; if (!file) return;
    try {
      if (src && !confirm(`Keep “${file.name}” in place of “${src.fileName || "the kept file"}”? The roster itself doesn't change.`)) return;
      await origParse(file);
      await saveSrc({ id: `f${Date.now().toString(36)}`, fileName: file.name, uploadedAt: new Date().toISOString(), headers: RosterImport.headers.slice(), rows: RosterImport.rows.map((row) => row.map((c) => String(c ?? ""))), imported: false, mapping: RosterImport.guessMapping(), recipe: null });
      rp = null; say(`“${file.name}” kept (${plural(src.rows.length, "row")}). The roster hasn't changed: use Re-process to fill it in.`, 8000);
    } catch (e) { say(`Couldn't read that file: ${e.message}`, 8000); }
    render();
  });

  async function render() {
    tgl.textContent = open ? "Hide Settings" : "Edit Settings";
    body.hidden = !open;
    if (!open) return;
    await loadSrc();
    body.textContent = "";
    body.appendChild(mk("p", "hint", "The roster file you upload can be kept with the course, so you can come back to it later: fill in or change information, keep more of its columns, or make email addresses from what's already in it, without uploading again or replacing the roster."));
    const kr = mk("label", "rsrc-keep"); const kc = mk("input"); kc.type = "checkbox"; kc.checked = keepOn();
    kc.addEventListener("change", async () => {
      try { localStorage.setItem(KEEP, kc.checked ? "on" : "off"); } catch (e) {}
      if (!kc.checked && src && confirm(`Also delete the file already kept for this course (“${src.fileName || "roster file"}”)?`)) { try { await dropSrc(); rp = null; say("Kept file deleted."); } catch (e) { say(`Couldn't delete it: ${e.message}`, 8000); } }
      render();
    });
    kr.append(kc, mk("span", "", "Keep uploaded roster files for re-processing"));
    body.appendChild(kr);
    if (!src) {
      body.appendChild(mk("p", "hint", keepOn() ? "No file kept for this course yet. The next roster you upload (Upload CSV / Excel) is kept, or keep one now without changing the roster:" : "Turned off: uploaded files aren't kept."));
      if (keepOn()) { const r = mk("div", "rsrc-row"); r.appendChild(b("Keep a file…", () => fi.click(), "btn btn-ghost btn-small", "Keep a roster file for this course. The roster doesn't change.")); body.appendChild(r); }
    } else {
      const d = new Date(src.uploadedAt);
      const info = mk("div", "rsrc-file");
      info.append(mk("strong", "", src.fileName || "Roster file"), mk("span", "hint", ` · ${plural(src.rows.length, "row")} · ${plural(src.headers.length, "column")} · ${isNaN(d) ? "" : `kept ${d.toLocaleDateString()}`}${src.imported ? "" : " · not imported (kept only)"}`));
      const r = mk("div", "rsrc-row");
      r.append(b(rp ? "Close re-processing" : "Re-process…", () => { rp = rp ? null : startRp(); render(); }, rp ? "btn btn-ghost btn-small" : "btn btn-primary btn-small", "Update the students on the roster from this file"),
        b("Keep a different file…", () => fi.click(), "btn btn-ghost btn-small", "Keep another file in its place. The roster doesn't change."),
        b("Delete kept file", async () => { if (!confirm(`Delete the kept file “${src.fileName || "roster file"}”? The roster doesn't change.`)) return; try { await dropSrc(); rp = null; say("Kept file deleted."); } catch (e) { say(`Couldn't delete it: ${e.message}`, 8000); } render(); }, "btn btn-ghost btn-small"));
      body.append(info, r);
      if (rp) body.appendChild(reprocess());
    }
    body.appendChild(status);
  }

  // ---------- re-processing ----------
  const FIELDS = [["name", "Name"], ["classNumber", "Class #"], ["schoolId", "School ID"], ["pronunciation", "Pronunciation"], ["email", "Email"]];
  const colName = (i) => src.headers[i] || `Column ${i + 1}`;
  function startRp() {
    const m = src.mapping || {}, last = src.recipe || {};
    const asImported = RosterModule.students.some((s) => s.src && s.src.f === src.id);
    const take = {};
    FIELDS.forEach(([k]) => { take[k] = last.take && last.take[k] !== undefined ? last.take[k] : "-"; });
    const extras = new Set(Object.keys(RosterModule.students.reduce((o, s) => Object.assign(o, s.extra || {}), {})));
    return {
      by: last.by || (asImported ? "row" : m.schoolId >= 0 ? `schoolId:${m.schoolId}` : `name:${m.name >= 0 ? m.name : 0}`),
      take, pattern: last.pattern || "", lower: last.lower !== false,
      extra: new Set(src.headers.map((h, i) => (extras.has(colName(i)) ? i : -1)).filter((i) => i >= 0)),
      blanksOnly: last.blanksOnly !== false,
    };
  }
  function valueFor(row, key) {
    const t = rp.take[key];
    if (t === "-") return null;
    if (key === "email" && t === "pattern") {
      if (!rp.pattern.trim()) return null;
      let miss = false;
      let v = rp.pattern.replace(/\{([^}]+)\}/g, (all, h) => { const i = src.headers.findIndex((x, j) => colName(j) === h); if (i < 0) { miss = true; return ""; } const c = String(row[i] ?? "").trim(); if (!c) miss = true; return c; });
      if (miss) return ""; // a piece is missing: no address
      v = v.replace(/\s+/g, "");
      return rp.lower ? v.toLowerCase() : v;
    }
    return String(row[Number(t)] ?? "").trim();
  }
  /** [{ row, i, s }] (s = the matched student or null) and the students no row matched. */
  function matchRows() {
    const studs = RosterModule.students, used = new Set();
    let pick;
    if (rp.by === "row") pick = (row, i) => studs.find((s) => s.src && s.src.f === src.id && s.src.r === i);
    else {
      const [field, col] = rp.by.split(":"), c = Number(col);
      const key = (v) => (field === "classNumber" ? String(Number(v) || "") : norm(v));
      const map = new Map(); studs.forEach((s) => { const k = key(s[field]); if (k && !map.has(k)) map.set(k, s); });
      pick = (row) => { const k = key(row[c]); return k ? map.get(k) : null; };
    }
    const out = src.rows.map((row, i) => { let s = pick(row, i) || null; if (s && used.has(s.id)) s = null; if (s) used.add(s.id); return { row, i, s }; });
    return { out, missing: studs.filter((s) => !used.has(s.id)) };
  }
  /** Every change re-processing would make: [{ s, key, label, from, to }]. */
  function changes(matched) {
    const list = [], nums = new Set(RosterModule.students.map((s) => Number(s.classNumber)).filter(Boolean));
    matched.forEach(({ row, s }) => {
      if (!s) return;
      FIELDS.forEach(([k, label]) => {
        let to = valueFor(row, k);
        if (to === null || to === "") return;
        const from = String(s[k] ?? "");
        if (rp.blanksOnly && from.trim()) return;
        if (k === "classNumber") { const n = Number(to); if (!Number.isInteger(n) || n < 1 || n > MAX_STUDENTS || (n !== Number(from) && nums.has(n))) return; to = String(n); }
        if (from === to) return;
        list.push({ s, key: k, label, from, to });
      });
      rp.extra.forEach((i) => {
        const label = colName(i), to = String(row[i] ?? "").trim(), from = String((s.extra || {})[label] ?? "");
        if (!to || from === to || (rp.blanksOnly && from.trim())) return;
        list.push({ s, key: `extra:${label}`, label, from, to });
      });
    });
    return list;
  }

  function reprocess() {
    const wrap = mk("div", "rsrc-rp");
    const redraw = () => render();
    // 1. matching
    wrap.appendChild(mk("h4", "", "1 · Which student is each row?"));
    const mr = mk("div", "mapping-row"); mr.appendChild(mk("label", "", "Match rows by"));
    const ms = mk("select");
    const opt = (v, t) => { const o = mk("option", "", t); o.value = v; ms.appendChild(o); };
    if (RosterModule.students.some((s) => s.src && s.src.f === src.id)) opt("row", "The row each student was imported from");
    src.headers.forEach((h, i) => { opt(`schoolId:${i}`, `“${colName(i)}” = School ID`); });
    src.headers.forEach((h, i) => { opt(`name:${i}`, `“${colName(i)}” = Name`); });
    src.headers.forEach((h, i) => { opt(`classNumber:${i}`, `“${colName(i)}” = Class #`); });
    ms.value = rp.by; if (ms.value !== rp.by) { rp.by = ms.options[0].value; ms.value = rp.by; }
    ms.addEventListener("change", () => { rp.by = ms.value; redraw(); });
    mr.appendChild(ms); wrap.appendChild(mr);
    const { out, missing } = matchRows();
    const nm = out.filter((x) => x.s).length, un = out.filter((x) => !x.s);
    wrap.appendChild(mk("p", nm ? "hint" : "rsrc-warn", `${nm} of ${plural(out.length, "row")} matched a student.${un.length ? ` ${un.length} matched no one (they're left out).` : ""}${missing.length ? ` ${plural(missing.length, "student")} on the roster ${missing.length === 1 ? "isn't" : "aren't"} in the file (left as they are).` : ""}`));

    // 2. what to take from the file
    wrap.appendChild(mk("h4", "", "2 · What to fill in"));
    const tb = mk("table", "rsrc-map"), th = mk("tr"); ["Roster column", "Take it from", "Example"].forEach((x) => th.appendChild(mk("th", "", x))); tb.appendChild(th);
    const first = out.find((x) => x.s) || out[0];
    FIELDS.forEach(([k, label]) => {
      const tr = mk("tr"), sel = mk("select");
      const o = (v, t) => { const x = mk("option", "", t); x.value = v; sel.appendChild(x); };
      o("-", "(don't change)");
      src.headers.forEach((h, i) => o(String(i), `“${colName(i)}”`));
      if (k === "email") o("pattern", "Make it from the file's columns…");
      sel.value = rp.take[k]; if (sel.value !== rp.take[k]) { rp.take[k] = "-"; sel.value = "-"; }
      sel.addEventListener("change", () => { rp.take[k] = sel.value; redraw(); });
      const ex = first ? valueFor(first.row, k) : null;
      tr.append(mk("td", "", label), (() => { const td = mk("td"); td.appendChild(sel); return td; })(), mk("td", "rsrc-ex", ex === null ? "" : ex || "(blank)"));
      tb.appendChild(tr);
      if (k === "email" && rp.take.email === "pattern") { // the email pattern
        const pr = mk("tr", "rsrc-patrow"), td = mk("td"); td.colSpan = 3;
        const pi = mk("input"); pi.type = "text"; pi.className = "rsrc-pattern"; pi.value = rp.pattern; pi.placeholder = "e.g. {Student ID}@school.ac.jp";
        pi.addEventListener("change", () => { rp.pattern = pi.value; redraw(); });
        const chips = mk("div", "rsrc-chips"); chips.appendChild(mk("span", "hint", "Click a column to add it: "));
        src.headers.forEach((h, i) => chips.appendChild(b(`{${colName(i)}}`, () => { const at = pi.selectionStart ?? pi.value.length; pi.value = pi.value.slice(0, at) + `{${colName(i)}}` + pi.value.slice(pi.selectionEnd ?? at); rp.pattern = pi.value; redraw(); }, "btn btn-ghost btn-small rsrc-chip")));
        const lc = mk("label", "rsrc-check"); const lx = mk("input"); lx.type = "checkbox"; lx.checked = rp.lower; lx.addEventListener("change", () => { rp.lower = lx.checked; redraw(); });
        lc.append(lx, mk("span", "", "lower case"));
        td.append(pi, chips, lc, mk("p", "hint", "Spaces are taken out. A student missing any of the columns used gets no address."));
        pr.appendChild(td); tb.appendChild(pr);
      }
    });
    wrap.appendChild(tb);
    // extra columns
    const ex = mk("div", "rsrc-extra"); ex.appendChild(mk("span", "rsrc-exlabel", "Other columns to keep with each student (choices for matching students when collecting emails):"));
    const exl = mk("div", "map-extra-list");
    src.headers.forEach((h, i) => { const l = mk("label"), x = mk("input"); x.type = "checkbox"; x.checked = rp.extra.has(i); x.addEventListener("change", () => { if (x.checked) rp.extra.add(i); else rp.extra.delete(i); redraw(); }); l.append(x, document.createTextNode(colName(i))); exl.appendChild(l); });
    ex.appendChild(exl); wrap.appendChild(ex);
    const bo = mk("label", "rsrc-check"); const bx = mk("input"); bx.type = "checkbox"; bx.checked = rp.blanksOnly;
    bx.addEventListener("change", () => { rp.blanksOnly = bx.checked; redraw(); });
    bo.append(bx, mk("span", "", "Only fill in what's empty (keep what's already on the roster, e.g. emails students gave)"));
    wrap.appendChild(bo);

    // 3. preview + apply
    const ch = changes(out);
    wrap.appendChild(mk("h4", "", `3 · Changes: ${ch.length ? `${plural(ch.length, "change")} to ${plural(new Set(ch.map((c) => c.s.id)).size, "student")}` : "none"}`));
    if (ch.length) {
      const pv = mk("table", "rsrc-preview"), hr = mk("tr"); ["#", "Student", "Column", "Now", "Becomes"].forEach((x) => hr.appendChild(mk("th", "", x))); pv.appendChild(hr);
      ch.slice(0, 12).forEach((c) => { const tr = mk("tr"); tr.append(mk("td", "", c.s.classNumber ? String(c.s.classNumber) : "—"), mk("td", "", c.s.name || "(unnamed)"), mk("td", "", c.label), mk("td", "hint", c.from || "(empty)"), mk("td", "", c.to)); pv.appendChild(tr); });
      wrap.appendChild(pv);
      if (ch.length > 12) wrap.appendChild(mk("p", "hint", `…and ${ch.length - 12} more.`));
    }
    const ar = mk("div", "rsrc-row");
    const apply = b("Apply changes", async () => {
      if (!confirm(`Make ${plural(ch.length, "change")} to ${plural(new Set(ch.map((c) => c.s.id)).size, "student")}?`)) return;
      ch.forEach((c) => { if (c.key.startsWith("extra:")) { c.s.extra = c.s.extra || {}; c.s.extra[c.key.slice(6)] = c.to; } else c.s[c.key] = c.key === "classNumber" ? Number(c.to) : c.to; });
      // the choices are remembered with the file for next time
      try { await saveSrc({ ...src, recipe: { by: rp.by, take: rp.take, pattern: rp.pattern, lower: rp.lower, blanksOnly: rp.blanksOnly } }); } catch (e) {}
      try { if (typeof renderRoster === "function") renderRoster(); } catch (e) {}
      try { if (typeof renderEmailSettings === "function") renderEmailSettings(); } catch (e) {}
      const auto = window.GGOAutosave && GGOAutosave.enabled();
      rp = null;
      say(`Updated ${plural(new Set(ch.map((c) => c.s.id)).size, "student")}${auto ? " — saving automatically." : ". Click “Save Roster” to store the changes."}`, 10000);
      render();
    }, "btn btn-primary btn-small");
    apply.disabled = !ch.length;
    ar.appendChild(apply);
    wrap.appendChild(ar);
    return wrap;
  }

  // a course opened: its kept file is read when the settings are next shown
  const origLoad = RosterModule.load.bind(RosterModule);
  RosterModule.load = async function (cid) { const r = await origLoad(cid); if (srcFor !== cid) { src = null; srcFor = null; rp = null; } if (open) render(); return r; };

  const css = mk("style");
  css.textContent = `
.rsrc-body { display:flex; flex-direction:column; gap:10px; }
.rsrc-body > .hint { margin:0; }
.rsrc-keep, .rsrc-check { display:inline-flex; align-items:center; gap:8px; cursor:pointer; }
.rsrc-row { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
.rsrc-file { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px; }
.rsrc-rp { display:flex; flex-direction:column; gap:8px; border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
.rsrc-rp h4 { margin:6px 0 0; }
.rsrc-rp .mapping-row select { max-width:100%; }
.rsrc-map, .rsrc-preview { border-collapse:collapse; width:100%; font-size:.9rem; }
.rsrc-map th, .rsrc-preview th { text-align:left; font-size:.7rem; letter-spacing:.08em; text-transform:uppercase; opacity:.7; padding:2px 6px; }
.rsrc-map td, .rsrc-preview td { padding:4px 6px; border-top:1px solid var(--line); vertical-align:middle; }
.rsrc-map select { max-width:22em; }
.rsrc-ex { opacity:.75; font-size:.85rem; word-break:break-all; }
.rsrc-patrow td { border-top:0 !important; padding-top:0 !important; }
.rsrc-pattern { width:100%; font:inherit; }
.rsrc-chips { display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin:6px 0; }
.rsrc-chip { text-transform:none !important; letter-spacing:0 !important; }
.rsrc-extra { display:flex; flex-direction:column; gap:4px; } .rsrc-exlabel { font-size:.9rem; }
.rsrc-warn { color:#c0392b; margin:0; }
.rsrc-rp > .hint { margin:0; }
[data-theme="tron-legacy"] .rsrc-rp { border-color:rgba(0,217,255,.3); background:rgba(0,217,255,.03); }
[data-theme="tron-legacy"] .rsrc-map td, [data-theme="tron-legacy"] .rsrc-preview td { border-top-color:rgba(0,217,255,.18); }
[data-theme="tron-legacy"] .rsrc-warn { color:#ff6b6b; }
`;
  document.head.appendChild(css);
})();
