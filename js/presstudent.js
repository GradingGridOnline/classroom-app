// ===== Presentation Calc: the "By student" view of the Scores page =====
// One row per student: their group's rubric scores, their own peer rating, their group's Total Score, what
// their attendance on the chosen class date costs, and the Total Score that goes to Main Scores.
// Load BEFORE app.js is fine (only called while drawing); it is a plain global function.
const presScoreView = new Map(); // "toolId|projectId" -> "group" | "student"

function presAttendanceLabel(project) {
  return ScoringModule.presentationPenaltyDates(project).map((d) => d.label).join(", ");
}

// "toolId|projectId" -> { by, dir } : how the By student view is sorted (kept while the page is open)
const presStudentSort = new Map();

function buildPresStudentTable(tool, project, container, columns) {
  const outer = document.createElement("div");
  outer.className = "pres-stu";
  const skey = `${tool.id}|${project.id}`;
  const sort = presStudentSort.get(skey) || { by: "group", dir: 1 };
  presStudentSort.set(skey, sort);
  const rubricCols = columns.filter((c) => c.kind !== "peer");
  const peerCol = columns.find((c) => c.kind === "peer");
  const projMax = (ScoringModule.presentationTotalColumn(tool.id, project.id) || {}).maxPoints || 0;
  const maxMode = projMax > 0;
  const ownPeer = project.templateSettings.peerCounts === "own"; // each student's own peer rating counts, not the group's
  const fmt = (v) => (v === null || v === undefined ? "—" : String(Math.round(v * 100) / 100));
  const attLabel = presAttendanceLabel(project);
  const peerAverages = ScoringModule.presentationPeerAverages(tool.id, project.id);
  // each student as on the attendance sheet: class #, pronunciation, name and School ID (from the roster as it is now)
  const live = new Map(((window.RosterModule && RosterModule.students) || []).map((x) => [x.id, x]));
  const who = (e) => Object.assign({}, e, live.get(e.studentId) || {});
  const numOf = (v) => { if (v === "" || v === null || v === undefined || String(v).toUpperCase() === "E") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

  // what each row shows (and sorts by)
  const rows = project.roster.filter((e) => e.group).map((entry) => {
    const st = who(entry);
    const groupSum = ScoringModule.computePresentationSum(tool.id, project.id, entry.group);
    const info = ScoringModule.presentationPenaltyInfo(project, entry.studentId);
    const own = ScoringModule.presentationStudentScore(tool.id, project.id, entry.studentId); // before the penalty
    const deduction = own.sum === null ? 0 : ScoringModule.presentationAbsenceDeduction(project, own.sum, entry.studentId);
    const mine = peerAverages[entry.studentId];
    let peerRaw = ScoringModule.getPresentationValue(tool.id, project.id, entry.group, "peer");
    if (ScoringModule.isPeerExempt(project, entry.studentId)) peerRaw = "E";
    else if (ownPeer && String(peerRaw).toUpperCase() !== "E" && !ScoringModule.isPresentationOverride(project, entry.group, "peer")) peerRaw = ""; // not rated: left out
    const vals = {};
    rubricCols.forEach((c) => { vals[`col:${c.entryId}`] = ScoringModule.getPresentationValue(tool.id, project.id, entry.group, c.entryId); });
    return { entry, st, groupSum, info, deduction, mine, peerRaw, vals, max: own.max, total: ScoringModule.computePresentationStudentSum(tool.id, project.id, entry.studentId) };
  });
  const num = (r) => { const n = Number(r.st.classNumber); return Number.isFinite(n) && n > 0 ? n : Infinity; };
  const text = (v) => String(v || "").trim();
  const KEYS = {
    group: { label: "Group", cmp: (a, b) => a.entry.group - b.entry.group },
    classNumber: { label: "Class #", cmp: (a, b) => num(a) - num(b) },
    name: { label: "Name", txt: (r) => text(r.st.name) },
    pronunciation: { label: "Pronunciation", txt: (r) => text(r.st.pronunciation) },
    schoolId: { label: "School ID", txt: (r) => text(r.st.schoolId) },
  };
  rubricCols.forEach((c) => { KEYS[`col:${c.entryId}`] = { label: c.label, val: (r) => numOf(r.vals[`col:${c.entryId}`]) }; });
  if (peerCol) KEYS.peer = { label: "Peer Evaluation", val: (r) => (r.mine ? r.mine.avg : numOf(r.peerRaw)) };
  KEYS.groupTotal = { label: "Group Total", val: (r) => r.groupSum };
  KEYS.penalty = { label: "Penalty", val: (r) => (r.deduction > 0 ? r.deduction : null) };
  KEYS.studentTotal = { label: "Student Total", val: (r) => r.total };
  if (!KEYS[sort.by]) { sort.by = "group"; sort.dir = 1; }
  const tie = (a, b) => a.entry.group - b.entry.group || num(a) - num(b) || text(a.st.name).localeCompare(text(b.st.name), undefined, { numeric: true });
  const compare = (a, b) => {
    const k = KEYS[sort.by];
    let d = 0;
    if (k.cmp) d = k.cmp(a, b) * sort.dir;
    else if (k.txt) { const x = k.txt(a), y = k.txt(b); if (!x || !y) d = !x && !y ? 0 : !x ? 1 : -1; else d = x.localeCompare(y, undefined, { numeric: true }) * sort.dir; }
    else { const x = k.val(a), y = k.val(b); if (x === null || y === null) d = x === null && y === null ? 0 : x === null ? 1 : -1; else d = (x - y) * sort.dir; } // blanks last
    return d || tie(a, b);
  };

  // sort bar: Sort by [ ▾ ] [↑ / ↓]
  const bar = document.createElement("div");
  bar.className = "pres-stu-sort";
  const lab = document.createElement("label");
  lab.textContent = "Sort by ";
  const sel = document.createElement("select");
  Object.entries(KEYS).forEach(([k, v]) => { const o = document.createElement("option"); o.value = k; o.textContent = v.label; sel.appendChild(o); });
  sel.value = sort.by;
  lab.appendChild(sel);
  const dirBtn = document.createElement("button");
  dirBtn.type = "button";
  dirBtn.className = "btn btn-ghost btn-small";
  bar.append(lab, dirBtn);
  const hint = document.createElement("span");
  hint.className = "hint";
  hint.textContent = "or click a column heading";
  bar.appendChild(hint);
  outer.appendChild(bar);
  const wrap = document.createElement("div");
  wrap.className = "attendance-table-wrap";
  outer.appendChild(wrap);
  const setSort = (by) => { if (sort.by === by) sort.dir = -sort.dir; else { sort.by = by; sort.dir = KEYS[by].val ? -1 : 1; } draw(); };
  sel.addEventListener("change", () => { sort.by = sel.value; sort.dir = KEYS[sel.value].val ? -1 : 1; draw(); });
  dirBtn.addEventListener("click", () => { sort.dir = -sort.dir; draw(); });

  function draw() {
    sel.value = sort.by;
    const isNum = !!KEYS[sort.by].val;
    dirBtn.textContent = sort.dir === 1 ? (isNum ? "↑ Low to high" : "↑ A to Z / first to last") : isNum ? "↓ High to low" : "↓ Z to A / last to first";
    wrap.textContent = "";
    const table = document.createElement("table");
    table.className = "attendance-table scoring-table pres-stu-table";
    const hr = document.createElement("tr");
    const head = (t, key) => {
      const th = document.createElement("th");
      if (!key) { th.textContent = t; hr.appendChild(th); return; }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pres-stu-th";
      b.textContent = t + (sort.by === key ? (sort.dir === 1 ? " ▲" : " ▼") : "");
      b.title = `Sort by ${KEYS[key].label}`;
      b.addEventListener("click", () => setSort(key));
      th.appendChild(b);
      if (sort.by === key) th.setAttribute("aria-sort", sort.dir === 1 ? "ascending" : "descending");
      hr.appendChild(th);
    };
    head("Group", "group");
    head("Student", ["classNumber", "name", "pronunciation", "schoolId"].includes(sort.by) ? sort.by : "classNumber");
    rubricCols.forEach((c) => head(c.points > 0 ? `${c.label} (/${c.points})` : c.label, `col:${c.entryId}`));
    if (peerCol) { head(`Peer Evaluation (own rating)${peerCol.points > 0 ? ` (/${peerCol.points})` : ""}`, "peer"); hr.lastChild.classList.add("pres-peer-col"); }
    head("Group Total", "groupTotal");
    head(attLabel ? `Attendance (${attLabel})` : "Attendance");
    head("Penalty", "penalty");
    head("Override");
    head(maxMode && !ownPeer ? `Student Total (/${projMax})` : "Student Total", "studentTotal"); // with own peer ratings the maximum is shown on each line
    const thead = document.createElement("thead"); thead.appendChild(hr); table.appendChild(thead);

    const tbody = document.createElement("tbody");
    rows.slice().sort(compare).forEach((r) => {
      const { entry, st } = r;
      const tr = document.createElement("tr");
      const cell = (t, cls) => { const td = document.createElement("td"); td.textContent = t; if (cls) td.className = cls; tr.appendChild(td); return td; };
      cell(`Group ${entry.group}`);
      const td = document.createElement("td");
      td.className = "attendance-student-cell";
      const add = (cls, t, parent) => { const d = document.createElement(parent ? "span" : "div"); d.className = cls; d.textContent = t; (parent || td).appendChild(d); return d; };
      if (st.classNumber) add("unseated-classnumber", `#${st.classNumber}`);
      if (st.pronunciation) add("attendance-pronunciation", st.pronunciation);
      const nr = add("attendance-name-row", "");
      add("attendance-name", st.name || "(unnamed)", nr);
      if (st.schoolId) add("attendance-schoolid", st.schoolId, nr);
      tr.appendChild(td);
      rubricCols.forEach((c) => { const v = r.vals[`col:${c.entryId}`]; cell(String(v).toUpperCase() === "E" ? "E" : fmt(v === "" ? null : Number(v))); });
      if (peerCol) { const pc = cell(r.mine ? fmt(r.mine.avg) : r.peerRaw === "" ? "—" : String(r.peerRaw).toUpperCase() === "E" ? "E" : `${fmt(Number(r.peerRaw))} (group)`, "pres-peer-col");
        pc.appendChild(presPeerExemptButton(tool, project, container, entry.studentId, st.name)); }
      cell(fmt(r.groupSum), "attendance-stat-cell");
      cell(r.info.code || "—");
      cell(r.deduction > 0 ? `−${fmt(r.deduction)}` : r.info.source === "waived" ? "waived" : "—");
      const ovTd = document.createElement("td");
      const ov = document.createElement("select");
      [["", "Automatic"], ["penalize", "Penalize"], ["waive", "Waive"]].forEach(([id, t]) => {
        const o = document.createElement("option"); o.value = id; o.textContent = t;
        if (id === (project.absenceOverride[entry.studentId] || "")) o.selected = true;
        ov.appendChild(o);
      });
      ov.title = "Automatic uses the attendance record of the penalty dates. Penalize applies the penalty for A on each of them; Waive removes any penalty (an excused absence, say).";
      ov.addEventListener("change", () => { ScoringModule.setPresentationAbsenceOverride(tool.id, project.id, entry.studentId, ov.value); renderScoringToolView(tool, container); });
      ovTd.appendChild(ov); tr.appendChild(ovTd);
      cell(r.total === null ? "—" : maxMode ? `${fmt(r.total)}/${fmt(r.max || projMax)}` : fmt(r.total), "attendance-stat-cell");
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }
  draw();
  return outer;
}

(function () {
  const css = document.createElement("style");
  css.textContent = `
.pres-stu { display:flex; flex-direction:column; gap:8px; }
.pres-stu-sort { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.pres-stu-sort label { display:inline-flex; align-items:center; gap:6px; }
.pres-stu-sort .hint { font-size:.8rem; }
.pres-stu-th { all:unset; cursor:pointer; display:inline; font:inherit; color:inherit; text-transform:inherit; letter-spacing:inherit; }
.pres-stu-th:hover { text-decoration:underline; }
.pres-stu-th:focus-visible { outline:2px solid var(--green); outline-offset:2px; }
.pres-stu-table th[aria-sort] { color:var(--green); }
[data-theme="tron-legacy"] .pres-stu-table th[aria-sort] { color:#00d9ff; }
`;
  document.head.appendChild(css);
})();
