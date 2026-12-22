// ===== Printable seating chart: 9 editable sections + schematic in Seating Settings =====
// Load AFTER app.js. Sections 1-3 sit at the top of the printout (1 left, 2 middle, 3 right); sections
// 4-9 sit below "Front of Classroom". Each section shows one kind of information (or nothing).

(function () {
  const TYPES = [
    { id: "none", label: "Nothing" },
    { id: "classinfo", label: "Class Information" },
    { id: "lesson", label: "Lesson Content" },
    { id: "homework", label: "Homework" },
    { id: "date", label: "Date of Lesson" },
    { id: "recorded", label: "Recorded" },
    { id: "excluded", label: "Students Excluded from Seating" },
    { id: "special", label: "Students with Special Needs" },
    { id: "codes", label: "Attendance Codes" },
    { id: "future", label: "Future Use" },
  ];
  const BLANK_LABELS = { lesson: "Lesson Content", homework: "Homework", date: "Date of Lesson", recorded: "Recorded" };
  const TOP_H = "14mm";
  const BOTTOM_H = "17mm";

  const css = document.createElement("style");
  css.textContent = `
.sp-top { display:flex; gap:8px; flex-shrink:0; margin:0 0 6px; height:${TOP_H}; }
.sp-top > .sp-sec { flex:1 1 0; min-width:0; }
.sp-top > .sp-sec.sp-nowrap { min-width:max-content; }
.sp-bottom { display:flex; gap:8px; flex-shrink:0; height:${BOTTOM_H}; }
.sp-bottom > .sp-sec { flex:1 1 0; min-width:0; }
.sp-bottom > .sp-sec.sp-nowrap { min-width:max-content; }
.sp-sec { box-sizing:border-box; height:100%; overflow:hidden; text-align:left; line-height:1.2; }
.sp-sec.sp-right { text-align:right; }
.sp-sec.sp-boxed { border:1px solid #333; border-radius:4px; padding:3px 6px; position:relative; }
.sp-sec .sp-label { display:block; font-size:0.6rem; font-weight:700; color:#444; text-transform:uppercase; letter-spacing:.03em; margin-bottom:1px; }
.sp-sec .sp-text { font-size:0.65rem; line-height:1.25; word-break:break-word; }
.sp-sec h2 { margin:0 0 2px; font-size:1.4rem; white-space:nowrap; }
.sp-sec .sp-period { margin:0; font-size:1rem; color:#333; white-space:nowrap; }
.sp-sec .sp-small { margin:0; font-size:0.65rem; line-height:1.3; white-space:nowrap; }

.sp-schem { max-width:760px; border:1px solid var(--line); border-radius:6px; padding:8px; background:var(--card); margin:0 0 14px; }
.sp-schem-row { display:grid; gap:6px; }
.sp-schem-cell { min-width:0; }
.sp-schem-top { grid-template-columns:1fr 1fr 1fr; }
.sp-schem-bottom { grid-template-columns:repeat(6, minmax(0,1fr)); }
.sp-schem-box { position:relative; border:1px dashed var(--ink-soft); border-radius:4px; min-height:46px; background:color-mix(in srgb, var(--card) 85%, var(--line)); }
.sp-schem-box.sp-on { border:1px solid var(--green); background:color-mix(in srgb, var(--green) 14%, var(--card)); }
.sp-schem-num { position:absolute; top:2px; left:4px; font-weight:700; font-size:.75rem; color:var(--ink-soft); pointer-events:none; }
.sp-schem-size { display:flex; justify-content:center; margin:3px 0; }
.sp-schem-size select { font-size:.75rem; max-width:100%; }
.sp-schem-box select { position:absolute; inset:0; width:100%; height:100%; opacity:0.001; cursor:pointer; font-size:14px; }
.sp-schem-val { position:absolute; left:4px; right:4px; bottom:3px; font-size:.7rem; line-height:1.15; overflow:hidden; pointer-events:none; text-align:left; }
.sp-schem-top .sp-schem-cell:nth-child(3) .sp-schem-val { text-align:right; }
.sp-schem-mid { margin:6px 0 2px; height:70px; border:1px solid var(--line); border-radius:4px; display:flex; align-items:center; justify-content:center; color:var(--ink-soft); font-size:.8rem; background:repeating-linear-gradient(45deg, transparent 0 8px, color-mix(in srgb, var(--line) 40%, transparent) 8px 9px); }
.sp-head-row { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin:0 0 4px; }
.sp-apply { position:relative; display:flex; align-items:center; }
.sp-apply-panel { position:absolute; top:100%; left:0; z-index:50; background:var(--card,#fff); color:var(--ink,#222); border:1px solid var(--line); border-radius:8px; box-shadow:0 6px 20px rgba(0,0,0,.25); padding:8px 10px; min-width:240px; max-height:50vh; overflow:auto; }
.sp-apply-row { display:block; margin:3px 0; }
.sp-apply { margin:0 0 8px; }
.sp-codes { font-size:0.6rem; line-height:1.3; }
.sp-codes .sp-crow { display:block; }
.sp-codes .sp-ckind { font-weight:700; color:#444; margin-right:4px; }
.sp-codes .sp-c { white-space:nowrap; margin-right:7px; display:inline-block; }
.sp-codes .sp-c b { display:inline-block; min-width:1.1em; padding:0 2px; margin-right:2px; border:1px solid #333; border-radius:2px; text-align:center; font-size:.62rem; }
.print-desk .sp-scores { margin-top:auto; align-self:stretch; display:flex; flex-direction:column; flex-shrink:0; }
.sp-score { display:flex; align-items:flex-end; justify-content:space-between; gap:4px; height:var(--sp-sh,18px); border-top:1px solid #999; color:#222; line-height:1.1; font-size:var(--sp-sf,9px); }
.sp-scores.sp-side { flex-direction:row; }
.sp-side .sp-score { flex:1 1 0; min-width:0; padding:0 2px; }
.sp-side .sp-score + .sp-score { border-left:1px solid #999; }
.sp-side .sp-score { flex-direction:column; align-items:stretch; gap:0; }
.sp-scores.sp-side .sp-score-label { align-self:stretch; padding-top:0; line-height:1; } .sp-side .sp-score-box { align-self:flex-end; max-width:100%; line-height:1; }
.sp-scores.sp-side .sp-score-gap { flex:0 1 2.4em; min-width:0; width:2.4em; }
.sp-score-label { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#444; align-self:flex-start; padding-top:1px; }
.sp-score-box { flex:none; display:inline-flex; align-items:flex-end; font-size:calc(var(--sp-sf,9px) * 1.25); white-space:pre; }
.sp-score-gap { display:inline-block; min-width:2.6em; text-align:center; font-weight:700; }
.sp-sb { max-width:760px; margin:0 0 16px; }
.sp-sb-row { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:0 0 6px; }
.sp-sb-row select { max-width:20em; }
.sp-sb-row input { width:11em; }
.sp-sb-lab { display:inline-flex; align-items:center; gap:5px; font-size:.85rem; }
.sp-sb-prev { width:170px; min-height:92px; margin:8px 0 0; display:flex; flex-direction:column; align-items:flex-start; padding:4px 6px; background:#fff; color:#222; border:2px solid #999; border-radius:4px; font-family:Arial, sans-serif; line-height:1.15; }
.sp-sb-prev .sp-scores { margin-top:auto; align-self:stretch; }
.sp-schem-front { text-align:center; font-style:italic; font-size:.8rem; margin:2px 0 6px; color:var(--ink-soft); }
`;
  document.head.appendChild(css);

  const sizes = () => {
    if (!Array.isArray(SeatingModule.printSizes)) SeatingModule.printSizes = [];
    const arr = SeatingModule.printSizes;
    while (arr.length < 9) arr.push(100);
    return arr;
  };
  const typeLabel = (id) => (TYPES.find((t) => t.id === id) || TYPES[0]).label;
  const sections = () => {
    if (!Array.isArray(SeatingModule.printSections)) SeatingModule.printSections = [];
    const arr = SeatingModule.printSections;
    while (arr.length < 9) arr.push("none");
    return arr;
  };
  const studentName = (s) => (s.classNumber ? `#${s.classNumber} ${s.name || "(unnamed)"}` : s.name || "(unnamed)");
  const periodInfo = (course) => {
    const period = course && course.periodId ? PeriodsModule.find(course.periodId) : null;
    const name = CoursesModule.scheduleName(course);
    if (!period) return { name, time: "" };
    const time = period.startTime && period.endTime ? `${period.startTime}–${period.endTime}` : period.startTime || period.endTime || "";
    return { name, time };
  };
  const p = (cls, text) => {
    const e = document.createElement("p");
    e.className = cls;
    e.textContent = text;
    return e;
  };

  // ----- attendance codes: the participation types' letters and labels (Attendance → Settings) -----
  const codes = () => (window.AttendanceModule && AttendanceModule.paperCodeList ? AttendanceModule.paperCodeList() : []);

  /** One section's element for the printout, or null when it shows nothing. */
  function buildSection(type, slot, course) {
    if (!type || type === "none") return null;
    const big = slot <= 3;
    const box = document.createElement("div");
    box.className = "sp-sec";
    box.style.flexGrow = String(sizes()[slot - 1] / 100);
    if (slot === 3) box.classList.add("sp-right");
    const label = (text) => {
      const l = document.createElement("span");
      l.className = "sp-label";
      l.textContent = text;
      box.appendChild(l);
    };

    if (type === "classinfo") {
      box.classList.add("sp-nowrap");
      const name = (course && course.name) || "Seating Chart";
      const { name: pName, time } = periodInfo(course);
      if (big) {
        const h = document.createElement("h2");
        h.textContent = name;
        box.appendChild(h);
        const line = [pName, time ? `(${time})` : ""].filter(Boolean).join(" ");
        if (line) box.appendChild(p("sp-period", line));
      } else {
        box.classList.add("sp-boxed");
        label("Course");
        box.appendChild(p("sp-small", name));
        if (pName) box.appendChild(p("sp-small", pName));
        if (time) box.appendChild(p("sp-small", time));
      }
      return box;
    }

    box.classList.add("sp-boxed");
    if (BLANK_LABELS[type]) {
      label(BLANK_LABELS[type]);
    } else if (type === "excluded" || type === "special") {
      const list = RosterModule.students.filter((s) => (type === "excluded" ? s.excludeFromSeating : s.specialNeeds));
      // top sections (1-3): nothing to show means no border and no label; lower sections keep label + outline
      if (!list.length && big) return null;
      label(type === "excluded" ? "Not in seating chart" : "Special needs");
      const t = document.createElement("div");
      t.className = "sp-text";
      t.textContent = list.map(studentName).join(", ");
      box.appendChild(t);
    }
    if (type === "codes") {
      const list = codes().filter((c) => c.code.trim());
      if (!list.length && big) return null;
      label("Codes");
      const t = document.createElement("div");
      t.className = "sp-codes";
      const groups = [["att", "Attendance"], ["inf", "Infractions"]].map(([k, name]) => [name, list.filter((c) => c.kind === k)]).filter(([, l]) => l.length);
      groups.forEach(([name, l]) => {
        const row = document.createElement("span"); row.className = "sp-crow";
        if (groups.length > 1) { const k = document.createElement("span"); k.className = "sp-ckind"; k.textContent = name + ":"; row.appendChild(k); }
        l.forEach((c) => { const it = document.createElement("span"); it.className = "sp-c"; const bb = document.createElement("b"); bb.textContent = c.code; it.append(bb, document.createTextNode(c.meaning)); row.appendChild(it); });
        t.appendChild(row);
      });
      box.appendChild(t);
      return box;
    }
    // "future" prints as an empty box
    return box;
  }

  // ----- Progress Tracker score boxes: a small label and "(    /5)" at the foot of each student's desk -----
  const MAX_BOXES = 3;
  const boxesOf = () => { if (!Array.isArray(SeatingModule.printScores)) SeatingModule.printScores = []; return SeatingModule.printScores; };
  const boxKey = (x) => [x.tool, x.project, x.col, x.sub || ""].join("|");
  /** Every score that can be written on paper: each score column (or each of its sub-rows) of the trackers that score students. */
  function scoreChoices() {
    const out = [];
    if (typeof ScoringModule === "undefined" || ScoringModule.currentCourseId !== SeatingModule.currentCourseId) return out;
    (ScoringModule.tools || []).filter((t) => t.type === "table").forEach((t) => {
      const projects = ScoringModule.tableProjects(t.id);
      projects.forEach((p) => {
        const cfg = ScoringModule.getTableConfig(t.id, p.id);
        if (!cfg || cfg.firstColumn.mode === "groups") return;
        cfg.columns.filter((c) => c.type !== "test").forEach((c) => (cfg.subRows.length ? cfg.subRows : [null]).forEach((s) => out.push({
          tool: t.id, project: p.id, col: c.id, sub: s ? s.id : "",
          group: projects.length > 1 ? `${t.name} · ${p.name}` : t.name,
          name: s ? `${c.name} · ${s.name}` : c.name,
          max: cfg.mode === "max" && c.maxPoints > 0 ? c.maxPoints : 0,
        })));
      });
    });
    return out;
  }
  /** The boxes to print, with their label and maximum as they are now (a column deleted since then is skipped). */
  const liveBoxes = () => { const all = new Map(scoreChoices().map((x) => [boxKey(x), x])); return boxesOf().map((b) => { const c = all.get(boxKey(b)); return c ? Object.assign({}, c, { label: b.label || c.name }) : null; }).filter(Boolean); };
  function scoreStrip(list, room) {
    if (!list.length) return null;
    const wrap = document.createElement("div"); wrap.className = "sp-scores";
    // one under the other while each keeps a height you can write in; otherwise side by side, each the full height
    let h = Math.min(32, Math.floor(room / list.length));
    if (list.length > 1 && h < 18) { h = Math.min(32, Math.floor(room)); wrap.classList.add("sp-side"); }
    h = Math.max(wrap.classList.contains("sp-side") ? 18 : 12, h);
    wrap.style.setProperty("--sp-sh", `${h}px`);
    wrap.style.setProperty("--sp-sf", `${Math.max(6, Math.min(10, Math.round(h * (wrap.classList.contains("sp-side") ? 0.3 : 0.5))))}px`);
    list.forEach((x) => {
      const row = document.createElement("div"); row.className = "sp-score";
      const l = document.createElement("span"); l.className = "sp-score-label"; l.textContent = x.label;
      const bx = document.createElement("span"); bx.className = "sp-score-box";
      const gap = document.createElement("span"); gap.className = "sp-score-gap"; gap.textContent = x.exempt ? "E" : "";
      bx.append("(", gap, x.max ? `/${x.max})` : ")");
      row.append(l, bx); wrap.appendChild(row);
    });
    return wrap;
  }
  /** One student's score boxes, or null. A box turned off for that student isn't printed; an exempt one prints E. */
  window.buildSeatingPrintScores = function (studentId, room) {
    const S = ScoringModule;
    const list = liveBoxes().map((x) => S.withTableProject(x.tool, x.project, () => (S.isTableCellOn(x.tool, studentId, x.col, x.sub || undefined) ? Object.assign(x, { exempt: S.isTableCellExempt(x.tool, studentId, x.col, x.sub || undefined) }) : null))).filter(Boolean);
    return scoreStrip(list, room);
  };
  /** Seating Settings: choose the score boxes. Shown once the course has a tracker with a score column (or has boxes chosen). */
  function buildScoreBoxSettings() {
    const host = document.createElement("div"); host.className = "sp-sb";
    const draw = () => {
      host.textContent = "";
      const choices = scoreChoices(), mine = boxesOf();
      if (!choices.length && !mine.length) return;
      const h = document.createElement("h4"); h.className = "sp-sub-h"; h.textContent = "Score boxes on each desk";
      const hint = document.createElement("p"); hint.className = "hint";
      hint.textContent = `Prints a score from a Progress Tracker at the foot of every student\u2019s desk, with a space to write it in by hand. Up to ${MAX_BOXES}.`;
      host.append(h, hint);
      const byKey = new Map(choices.map((x) => [boxKey(x), x]));
      const fill = (sel, cur) => {
        const used = new Set(mine.map(boxKey)); let g = null;
        choices.forEach((x) => {
          const k = boxKey(x); if (used.has(k) && k !== cur) return;
          if (!g || g.label !== x.group) { g = document.createElement("optgroup"); g.label = x.group; sel.appendChild(g); }
          const o = document.createElement("option"); o.value = k; o.textContent = x.name + (x.max ? `  /${x.max}` : ""); g.appendChild(o);
        });
      };
      const pick = (k) => { const x = byKey.get(k); return { tool: x.tool, project: x.project, col: x.col, sub: x.sub }; };
      const prev = document.createElement("div"); prev.className = "sp-sb-prev"; prev.setAttribute("aria-label", "How a desk will print");
      const preview = () => {
        prev.textContent = "";
        const stu = RosterModule.students[0] || {};
        [[stu.pronunciation, 9, "#555", 400], [studentName(stu), 12, "#222", 600], [stu.schoolId, 9, "#555", 400]].forEach(([t, px, col, w]) => { if (!t) return; const s = document.createElement("span"); s.textContent = t; s.style.cssText = `font-size:${px}px;color:${col};font-weight:${w}`; prev.appendChild(s); });
        const strip = scoreStrip(liveBoxes(), 60); if (strip) prev.appendChild(strip);
      };
      mine.forEach((b, i) => {
        const row = document.createElement("div"); row.className = "sp-sb-row";
        const cur = boxKey(b), x = byKey.get(cur);
        const sel = document.createElement("select"); sel.setAttribute("aria-label", `Score box ${i + 1}`);
        if (!x) { const o = document.createElement("option"); o.value = ""; o.textContent = "(this column was deleted: choose another)"; sel.appendChild(o); }
        fill(sel, cur); sel.value = x ? cur : "";
        sel.addEventListener("change", () => { if (sel.value) { mine[i] = pick(sel.value); draw(); } });
        const lab = document.createElement("label"); lab.className = "sp-sb-lab";
        const inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 30; inp.value = b.label || ""; inp.placeholder = x ? x.name : ""; inp.title = "Leave empty to use the column\u2019s name";
        inp.addEventListener("input", () => { const v = inp.value.trim(); if (v) b.label = v; else delete b.label; preview(); });
        lab.append("Label", inp);
        const rm = document.createElement("button"); rm.type = "button"; rm.className = "btn btn-ghost btn-small"; rm.textContent = "Remove";
        rm.addEventListener("click", () => { mine.splice(i, 1); draw(); });
        row.append(sel, lab, rm); host.appendChild(row);
      });
      const left = choices.filter((x) => !mine.some((b) => boxKey(b) === boxKey(x)));
      if (left.length && mine.length < MAX_BOXES) {
        const row = document.createElement("div"); row.className = "sp-sb-row";
        const add = document.createElement("select"); add.setAttribute("aria-label", "Add a score box");
        const o = document.createElement("option"); o.value = ""; o.textContent = "+ Add a score box…"; add.appendChild(o);
        fill(add, ""); add.addEventListener("change", () => { if (add.value) { mine.push(pick(add.value)); draw(); } });
        row.appendChild(add); host.appendChild(row);
      }
      if (liveBoxes().length) { preview(); host.appendChild(prev); }
    };
    draw();
    return host;
  }

  window.buildSeatingPrintTop = function (course) {
    const row = document.createElement("div");
    row.className = "sp-top";
    const arr = sections();
    [1, 2, 3].forEach((slot) => {
      const s = buildSection(arr[slot - 1], slot, course) || document.createElement("div");
      if (!s.classList.contains("sp-sec")) { s.className = "sp-sec"; s.style.flexGrow = String(sizes()[slot - 1] / 100); }
      if (slot === 3) s.classList.add("sp-right");
      row.appendChild(s);
    });
    return row;
  };

  window.buildSeatingPrintBottom = function (course) {
    const arr = sections();
    const row = document.createElement("div");
    row.className = "sp-bottom";
    for (let slot = 4; slot <= 9; slot++) {
      const s = buildSection(arr[slot - 1], slot, course);
      if (s) row.appendChild(s);
    }
    return row.children.length ? row : null;
  };

  /** "Apply to other courses ▾": tick courses, then push this course's 9 sections (and their widths) to them. A one-time copy, not a sync. */
  function buildApplyMenu() {
    const holder = document.createElement("span");
    holder.className = "sp-apply";
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn btn-ghost btn-small"; btn.textContent = "Apply to other courses ▾";
    const panel = document.createElement("div");
    panel.className = "sp-apply-panel"; panel.hidden = true;
    const msg = document.createElement("span");
    msg.className = "result"; msg.style.marginLeft = "8px";
    btn.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      if (panel.hidden) return;
      panel.textContent = "";
      const others = (window.CoursesModule ? CoursesModule.activeCourses() : []).filter((c) => c.id !== SeatingModule.currentCourseId);
      if (!others.length) { panel.textContent = "No other active courses."; return; }
      const note = document.createElement("div"); note.className = "hint";
      note.textContent = "Copies the 9 sections and widths once. Later changes in either course don\u2019t affect the other.";
      panel.appendChild(note);
      const boxes = others.map((c) => {
        const l = document.createElement("label"); l.className = "sp-apply-row";
        const cb = document.createElement("input"); cb.type = "checkbox"; cb.value = c.id;
        l.append(cb, document.createTextNode(" " + c.name)); panel.appendChild(l); return cb;
      });
      const go = document.createElement("button");
      go.type = "button"; go.className = "btn btn-primary btn-small"; go.textContent = "Apply";
      go.addEventListener("click", async () => {
        const ids = boxes.filter((b) => b.checked).map((b) => b.value);
        if (!ids.length) { msg.textContent = "Tick at least one course."; return; }
        if (!confirm(`Replace the printed seating chart layout in ${ids.length} course${ids.length === 1 ? "" : "s"} with this one?`)) return;
        go.disabled = true; msg.textContent = "Applying…";
        let ok = 0;
        for (const id of ids) {
          try {
            const f = SeatingModule.fileName(id);
            const data = (await storage.loadFile(f)) || {};
            data.printSections = sections().slice(0, 9);
            data.printSizes = sizes().slice(0, 9);
            await storage.saveFile(f, data);
            ok++;
          } catch (e) { /* reported below */ }
        }
        go.disabled = false;
        msg.textContent = ok === ids.length ? `Applied to ${ok} course${ok === 1 ? "" : "s"}.` : `Applied to ${ok} of ${ids.length}; some failed.`;
        panel.hidden = true;
      });
      panel.appendChild(go);
    });
    holder.append(btn, msg, panel);
    return holder;
  }

  /** The little page diagram in Seating Settings: click a section to choose what it shows. */
  window.buildSeatingPrintSchematic = function () {
    const wrap = document.createElement("div");
    const heading = document.createElement("h4");
    heading.textContent = "Printed seating chart";
    heading.className = "sp-sub-h";
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Click a numbered section to choose what prints there (“Attendance Codes” lists the participation types and infractions from Attendance → Settings). Sections 1–3 go at the top; 4–9 go below “Front of Classroom”. The % box sets a section\u2019s width relative to the others. Click Save Seating Chart to keep your choices.";
    const schem = document.createElement("div");
    schem.className = "sp-schem";

    const box = (slot) => {
      const b = document.createElement("div");
      b.className = "sp-schem-box";
      const num = document.createElement("span");
      num.className = "sp-schem-num";
      num.textContent = String(slot);
      const val = document.createElement("span");
      val.className = "sp-schem-val";
      const sel = document.createElement("select");
      sel.title = `Section ${slot}`;
      TYPES.forEach((t) => {
        const o = document.createElement("option");
        o.value = t.id;
        o.textContent = t.label;
        sel.appendChild(o);
      });
      const refresh = () => {
        const v = sections()[slot - 1];
        sel.value = v;
        val.textContent = v === "none" ? "" : typeLabel(v);
        b.classList.toggle("sp-on", v !== "none");
      };
      sel.addEventListener("change", () => {
        sections()[slot - 1] = sel.value;
        refresh();
      });
      refresh();
      b.append(num, val, sel);

      const sizeWrap = document.createElement("div");
      sizeWrap.className = "sp-schem-size";
      const sz = document.createElement("select");
      sz.title = `Section ${slot} size relative to the other sections`;
      [100, 75, 50, 25].forEach((n) => {
        const o = document.createElement("option");
        o.value = String(n);
        o.textContent = `${n}%`;
        sz.appendChild(o);
      });
      sz.value = String(sizes()[slot - 1]);
      sz.addEventListener("change", () => { sizes()[slot - 1] = Number(sz.value); });

      const cell = document.createElement("div");
      cell.className = "sp-schem-cell";
      if (slot <= 3) cell.append(sizeWrap, b); // top sections: size above
      else cell.append(b, sizeWrap); // bottom sections: size below
      sizeWrap.appendChild(sz);
      return cell;
    };
    const rowOf = (cls, slots) => {
      const r = document.createElement("div");
      r.className = "sp-schem-row " + cls;
      slots.forEach((s) => r.appendChild(box(s)));
      return r;
    };
    const mid = document.createElement("div");
    mid.className = "sp-schem-mid";
    mid.textContent = "Desk arrangement";
    const front = document.createElement("div");
    front.className = "sp-schem-front";
    front.textContent = "Front of Classroom";
    schem.append(rowOf("sp-schem-top", [1, 2, 3]), mid, front, rowOf("sp-schem-bottom", [4, 5, 6, 7, 8, 9]));
    wrap.append(heading, hint, buildApplyMenu(), schem, buildScoreBoxSettings());
    return wrap;
  };
})();
