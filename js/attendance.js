// ===== Attendance module =====
// One file per course: attendance-<courseId>.json
//
// - sessions: one per class meeting, count driven entirely by
//   settings.termClassCount (see setTermClassCount) rather than
//   added/removed one at a time.
// - records: sparse map "studentId|sessionId" -> { code, infraction, memo }
//   code is "" (not recorded) or one of settings.participationTypes.
// - notes: studentId -> a general, ongoing note about that student
//   (separate from the per-session memo).
// - settings: editable configuration.
//   - participationTypes: always starts with the fixed "P" and "A"
//     codes (the bulk-present button and the Absences count both
//     depend on these exact codes existing), followed by any number
//     of custom types (default: "L", "E") that can be freely renamed,
//     added, or removed.
//   - infractionOptions: a freely editable list.
//   - points / infractionPoints: the point value each participation
//     type / infraction contributes toward the computed score.
//   - participationCounts / absenceCounts: how much of a class each
//     participation type counts as, toward the "Attended" and
//     "Absences" totals. Stored as the text the user typed (so "1/3"
//     stays "1/3") — whole numbers, decimals, and fractions all work.
//     e.g. P = 1 attended / 0 absent; Late = 1/2 attended; a custom
//     "Very late" = 0 attended / 1/3 absent.
//   - termClassCount: how many session columns exist.

const FIXED_PARTICIPATION_TYPES = ["P", "A", "E"]; // Present, Absent, Exempt: always there, can't be renamed or removed
const FIXED_TYPE_LABELS = { P: "Present", A: "Absent", E: "Exempt" };

// What a column in the LMS export template can be filled with.
const EXPORT_FIELD_OPTIONS = [
  ["", "(leave blank)"],
  ["name", "Student Name"],
  ["schoolId", "School ID"],
  ["email", "Email Address"],
  ["classNumber", "Class #"],
  ["pronunciation", "Pronunciation"],
  ["points", "Attendance Points"],
];

function defaultAttendanceSettings() {
  return {
    participationTypes: ["P", "A", "E", "L"],
    infractionOptions: ["Sleeping", "Phone use", "Talking too much"],
    points: { P: 1, A: 0, L: 0.5, E: 1 },
    participationCounts: { P: "1", A: "0", L: "1", E: "1" },
    absenceCounts: { P: "0", A: "1", L: "0", E: "0" },
    infractionPoints: { Sleeping: -0.2, "Phone use": -0.2, "Talking too much": -0.2 },
    // Highlight colours, by palette name (red, orange, yellow, green, teal, blue, purple, pink, gray); the actual shade comes from the current theme.
    codeColors: { A: "red", L: "yellow", E: "blue" },
    infractionColors: {},
    termClassCount: 0,
    absenceLimit: null,
    exportTemplate: null,
    typeLabels: { L: "Late" }, // what each of your own codes means (P, A and E are fixed: Present, Absent, Exempt)
    infractionCodes: {}, // the letters for each infraction (by its label); missing ones are made from the label
  };
}

const AttendanceModule = {
  sessions: [],
  records: {},
  notes: {},
  settings: defaultAttendanceSettings(),
  currentCourseId: null,

  fileName(courseId) {
    return `attendance-${courseId}.json`;
  },

  async load(courseId) {
    this.currentCourseId = courseId;
    const data = await storage.loadFile(this.fileName(courseId));
    const defaults = defaultAttendanceSettings();

    if (data) {
      this.sessions = Array.isArray(data.sessions) ? data.sessions : [];
      this.records = data.records || {};
      this.notes = data.notes || {};
      this.checkins = data.checkins && typeof data.checkins === "object" ? data.checkins : {}; // phone check-ins (js/attcheckin.js)
      const saved = data.settings || {};
      this.settings = {
        participationTypes: this._withFixedTypes(saved.participationTypes || defaults.participationTypes),
        infractionOptions: saved.infractionOptions || defaults.infractionOptions,
        points: { ...defaults.points, ...saved.points },
        participationCounts: { ...defaults.participationCounts, ...saved.participationCounts },
        absenceCounts: { ...defaults.absenceCounts, ...saved.absenceCounts },
        infractionPoints: { ...defaults.infractionPoints, ...saved.infractionPoints },
        codeColors: saved.codeColors ? { ...saved.codeColors } : { ...defaults.codeColors },
        infractionColors: { ...(saved.infractionColors || {}) },
        termClassCount:
          typeof saved.termClassCount === "number" ? saved.termClassCount : this.sessions.length,
        absenceLimit: typeof saved.absenceLimit === "number" ? saved.absenceLimit : null,
        classLabels: ["number", "date", "both"].includes(saved.classLabels) ? saved.classLabels : "both", // classes shown by number, date or both
        calendarLink: !!saved.calendarLink,
        useInfractions: saved.useInfractions !== false, // off: no infraction controls, and recorded ones don't count (they stay saved) // Class Material → Lesson calendar sets the classes and their dates (js/classmaterial-slides.js)
        exportTemplate: saved.exportTemplate || null,
        schedule: saved.schedule && typeof saved.schedule === "object" ? saved.schedule : null,
        // labels for your own codes (older files kept them as "paper codes" meanings)
        typeLabels: { ...((saved.paperCodes && saved.paperCodes.meanings) || {}), ...(saved.typeLabels || (saved.paperCodes ? {} : defaults.typeLabels)) },
        infractionCodes: { ...((saved.paperCodes && saved.paperCodes.infractions) || {}), ...(saved.infractionCodes || {}) },
        checkin: saved.checkin && typeof saved.checkin === "object" ? saved.checkin : null, // phone check-in settings (js/attcheckin.js)
      };
    } else {
      this.sessions = [];
      this.records = {};
      this.notes = {};
      this.checkins = {};
      this.settings = defaults;
    }
  },

  async save() {
    if (!this.currentCourseId) throw new Error("No course selected.");
    await storage.saveFile(this.fileName(this.currentCourseId), {
      sessions: this.sessions,
      records: this.records,
      notes: this.notes,
      checkins: this.checkins || {},
      settings: this.settings,
    });
  },

  _withFixedTypes(list) {
    const rest = list.filter((t) => !FIXED_PARTICIPATION_TYPES.includes(t));
    return [...FIXED_PARTICIPATION_TYPES, ...rest];
  },

  // ----- Sessions (class meetings / columns) -----
  // The number of sessions is controlled entirely by term class count.

  setTermClassCount(count) {
    count = Math.max(0, Math.min(100, Math.round(Number(count) || 0)));

    if (count > this.sessions.length) {
      while (this.sessions.length < count) {
        this.sessions.push({
          id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          number: this.sessions.length + 1,
          date: "",
        });
      }
    } else if (count < this.sessions.length) {
      const removed = this.sessions.slice(count);
      this.sessions = this.sessions.slice(0, count);
      removed.forEach((s) => {
        Object.keys(this.records).forEach((key) => {
          if (key.endsWith(`|${s.id}`)) delete this.records[key];
        });
      });
    }

    this.settings.termClassCount = count;
    if (this.settings.schedule && this.settings.schedule.every) this.applySchedule(); // new classes get their dates
  },

  // ----- Term schedule: class dates made from a first date and how often the class meets -----
  // settings.schedule = { every: "day"|"weekday"|"week"|"2weeks"|"month"|"", start: "YYYY-MM-DD", skip: [dates], periods: { date: periodId } }
  SCHEDULE_STEPS: { "": "By hand (type each date in the table)", day: "1× a day", weekday: "1× a day, Mon–Fri", week: "1× a week", "2weeks": "1× every 2 weeks", month: "1× a month" },

  /** The schedule's dates in order — skipped ones included — until there is one for every class. */
  scheduleRows(sch = this.settings.schedule, count = this.sessions.length) {
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((sch && sch.start) || "");
    if (!sch || !sch.every || !m || !count) return [];
    const skip = new Set(sch.skip || []), periods = sch.periods || {}, rows = [];
    const y = +m[1], mo = +m[2] - 1, day = +m[3];
    let n = 0;
    for (let k = 0; n < count && k < 1000; k++) {
      let d;
      if (sch.every === "month") { d = new Date(y, mo + k, 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
      else if (sch.every === "week" || sch.every === "2weeks") d = new Date(y, mo, day + k * (sch.every === "week" ? 7 : 14));
      else d = new Date(y, mo, day + k);
      if (sch.every === "weekday" && (d.getDay() === 0 || d.getDay() === 6)) continue;
      const date = ymd(d), skipped = skip.has(date);
      rows.push({ date, skip: skipped, n: skipped ? null : ++n, periodId: periods[date] || "" });
    }
    return rows;
  },

  /** Puts the schedule's dates (and periods) on the classes, in order. */
  applySchedule() {
    const rows = this.scheduleRows().filter((r) => !r.skip);
    if (!rows.length) return;
    this.sessions.forEach((s, i) => {
      const r = rows[i]; if (!r) return;
      s.date = r.date;
      if (r.periodId) s.periodId = r.periodId; else delete s.periodId;
    });
  },

  setSchedule(patch) {
    this.settings.schedule = Object.assign({ every: "", start: "", skip: [], periods: {} }, this.settings.schedule || {}, patch);
    this.applySchedule();
  },

  /** A class's period: its own (from the schedule) or else the course's. */
  periodIdOf(session, course) {
    return (session && session.periodId) || (course && course.periodId) || null;
  },

  setSessionDate(sessionId, date) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (session) session.date = date;
  },

  // ----- Per-student, per-session records -----

  recordKey(studentId, sessionId) {
    return `${studentId}|${sessionId}`;
  },

  getRecord(studentId, sessionId) {
    return this.records[this.recordKey(studentId, sessionId)] || { code: "", infraction: "", memo: "" };
  },

  /** Every infraction recorded for one student in one class, in order (the first lives in `infraction`, the rest in `extraInfractions`). */
  infractionsOf(rec) {
    return [rec && rec.infraction, ...((rec && rec.extraInfractions) || [])].filter(Boolean);
  },

  /** Sets the infraction at a position (0 = first). Choosing "none" removes that one and the others move up. */
  setInfractionAt(studentId, sessionId, index, value) {
    const list = this.infractionsOf(this.getRecord(studentId, sessionId));
    if (value) list[index] = value; else list.splice(index, 1);
    const clean = list.filter(Boolean).slice(0, 12);
    this.setRecord(studentId, sessionId, { infraction: clean[0] || "", extraInfractions: clean.slice(1) });
  },

  infractionPointsFor(rec) {
    if (this.settings.useInfractions === false) return 0;
    return this.infractionsOf(rec).reduce((a, i) => a + (this.settings.infractionPoints[i] ?? 0), 0);
  },

  /** Students excluded from the seating chart can't have attendance recorded. */
  isEligible(studentId) {
    const st = typeof RosterModule !== "undefined" ? RosterModule.students.find((x) => x.id === studentId) : null;
    return !(st && st.excludeFromSeating);
  },

  setRecord(studentId, sessionId, fields) {
    if (!this.isEligible(studentId)) return;
    const key = this.recordKey(studentId, sessionId);
    const existing = this.records[key] || { code: "", infraction: "", memo: "" };
    this.records[key] = { ...existing, ...fields };
  },

  /** The header "P" button — marks every given student present for one session in one action. */
  markAllPresent(sessionId, studentIds) {
    studentIds.filter((id) => this.isEligible(id)).forEach((id) => this.setRecord(id, sessionId, { code: "P" }));
  },

  /** "Mark all blank" — gives a code to everyone who has none yet for one session; codes already marked stay. */
  markAllBlank(sessionId, studentIds, code) {
    studentIds.filter((id) => this.isEligible(id) && !this.getRecord(id, sessionId).code).forEach((id) => this.setRecord(id, sessionId, { code }));
  },

  // ----- General per-student notes -----

  getNote(studentId) {
    return this.notes[studentId] || "";
  },

  setNote(studentId, text) {
    const trimmed = (text || "").trim();
    if (trimmed) this.notes[studentId] = trimmed;
    else delete this.notes[studentId];
  },

  // ----- Settings: participation types -----

  /** Renames/adds/removes participation types, always keeping P and A first and fixed. */
  setParticipationTypes(list) {
    const custom = list.map((s) => s.trim()).filter((s) => s && !FIXED_PARTICIPATION_TYPES.includes(s));
    const cleaned = this._withFixedTypes(custom);
    const newPoints = {};
    const newAttended = {};
    const newAbsent = {};
    cleaned.forEach((t) => {
      newPoints[t] = this.settings.points[t] ?? 1;
      newAttended[t] = this.settings.participationCounts[t] ?? "1"; // a new type counts as a full class...
      newAbsent[t] = this.settings.absenceCounts[t] ?? "0"; // ...and no absence, until changed
    });
    const newCodeColors = {};
    cleaned.forEach((t) => {
      if (this.settings.codeColors && this.settings.codeColors[t]) newCodeColors[t] = this.settings.codeColors[t];
    });
    this.settings.codeColors = newCodeColors;
    const labels = this.settings.typeLabels || {};
    this.settings.typeLabels = Object.fromEntries(Object.entries(labels).filter(([k]) => cleaned.includes(k)));
    this.settings.participationTypes = cleaned;
    this.settings.points = newPoints;
    this.settings.participationCounts = newAttended;
    this.settings.absenceCounts = newAbsent;
  },

  setPointValue(type, value) {
    this.settings.points[type] = Number(value) || 0;
  },

  /**
   * Turns text like "1", "0.5", ".5", or "1/3" into a number (0 or
   * more), or null if it isn't one. Blank counts as 0.
   */
  parseCount(text) {
    const trimmed = String(text == null ? "" : text).trim();
    if (trimmed === "") return 0;
    const fraction = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(trimmed);
    if (fraction) {
      const denominator = Number(fraction[2]);
      return denominator > 0 ? Number(fraction[1]) / denominator : null;
    }
    const num = Number(trimmed);
    return Number.isNaN(num) || num < 0 ? null : num;
  },

  /** How much of a class a code counts as: which is "participation" (toward Attended) or "absence" (toward Absences). */
  countFor(code, which) {
    const map = which === "absence" ? this.settings.absenceCounts : this.settings.participationCounts;
    const fallback = which === "absence" ? 0 : 1;
    const parsed = this.parseCount(map[code]);
    return parsed === null ? fallback : parsed;
  },

  _setCount(map, type, value) {
    if (this.parseCount(value) === null) {
      throw new Error('Enter a number, a decimal, or a fraction like 1/3 (0 or more).');
    }
    map[type] = String(value == null ? "" : value).trim() || "0";
  },

  /** How much of a class this type counts toward "Attended" (e.g. "1", "0.5", "1/2"). */
  setParticipationCount(type, value) {
    this._setCount(this.settings.participationCounts, type, value);
  },

  /** How much of an absence this type counts toward "Absences" (e.g. "0", "1", "1/3"). */
  setAbsenceCount(type, value) {
    this._setCount(this.settings.absenceCounts, type, value);
  },

  // ----- Settings: infractions -----

  setInfractionOptions(list) {
    const cleaned = list.map((s) => s.trim()).filter(Boolean);
    const newPoints = {};
    cleaned.forEach((t) => {
      newPoints[t] = this.settings.infractionPoints[t] ?? -0.2;
    });
    const newInfColors = {};
    cleaned.forEach((t) => {
      if (this.settings.infractionColors && this.settings.infractionColors[t]) newInfColors[t] = this.settings.infractionColors[t];
    });
    this.settings.infractionColors = newInfColors;
    const ic = this.settings.infractionCodes || {};
    this.settings.infractionCodes = Object.fromEntries(Object.entries(ic).filter(([k]) => cleaned.includes(k)));
    this.settings.infractionOptions = cleaned;
    this.settings.infractionPoints = newPoints;
  },

  // ----- Settings: labels for the codes (also what the printed seating chart's code list shows) -----
  typeLabel(type) {
    if (FIXED_TYPE_LABELS[type]) return FIXED_TYPE_LABELS[type];
    const m = this.settings.typeLabels || {};
    return typeof m[type] === "string" ? m[type] : "";
  },
  setTypeLabel(type, text) {
    if (FIXED_TYPE_LABELS[type]) return;
    if (!this.settings.typeLabels) this.settings.typeLabels = {};
    this.settings.typeLabels[type] = String(text || "").trim().slice(0, 40);
  },
  /** Gives one of your own codes new letters; its points, counts, colour, label and every recorded mark follow. Throws if the letters are taken. */
  renameParticipationType(oldCode, newCode) {
    const nw = String(newCode || "").trim().slice(0, 2);
    if (!nw || nw === oldCode) return;
    if (FIXED_PARTICIPATION_TYPES.includes(oldCode)) throw new Error(`${oldCode} is fixed.`);
    if (this.codeTaken(nw, oldCode)) throw new Error(`“${nw}” is already a code.`);
    const st = this.settings;
    st.participationTypes = st.participationTypes.map((t) => (t === oldCode ? nw : t));
    [st.points, st.participationCounts, st.absenceCounts, st.codeColors, st.typeLabels].forEach((m) => { if (m && Object.prototype.hasOwnProperty.call(m, oldCode)) { m[nw] = m[oldCode]; delete m[oldCode]; } });
    Object.values(this.records).forEach((r) => { if (r && r.code === oldCode) r.code = nw; });
  },
  /** Is these letters already used by an attendance type or an infraction (other than `except`)? Not case-sensitive. */
  codeTaken(code, except) {
    const c = String(code || "").trim().toUpperCase(); if (!c) return false;
    const ex = String(except || "").toUpperCase();
    const inf = this.infractionCodes();
    return [...this.settings.participationTypes, ...Object.values(inf)].some((x) => String(x).toUpperCase() === c && String(x).toUpperCase() !== ex);
  },
  /** The letters for every infraction: the ones you set, else one or two letters from its label that nothing else uses. */
  infractionCodes() {
    const chosen = this.settings.infractionCodes || {};
    const used = new Set(this.settings.participationTypes.map((t) => String(t).toUpperCase()));
    this.settings.infractionOptions.forEach((n) => { if (chosen[n]) used.add(String(chosen[n]).toUpperCase()); });
    const out = {};
    this.settings.infractionOptions.forEach((name) => {
      if (chosen[name]) { out[name] = chosen[name]; return; }
      const w = String(name).replace(/[^\p{L}\p{N} ]/gu, "").trim(), first = (w[0] || "X").toUpperCase(), words = w.split(/\s+/);
      const tries = [first, first + (w[1] || "").toLowerCase(), words.length > 1 ? first + (words[1][0] || "").toUpperCase() : ""];
      let c = tries.find((x) => x && !used.has(x.toUpperCase()));
      for (let k = 2; !c; k++) if (!used.has(first + k)) c = first + k;
      used.add(c.toUpperCase()); out[name] = c;
    });
    return out;
  },
  setInfractionCode(name, code) {
    const c = String(code || "").trim().slice(0, 2);
    if (!c) return;
    const cur = this.infractionCodes()[name];
    if (this.codeTaken(c, cur)) throw new Error(`“${c}” is already a code.`);
    if (!this.settings.infractionCodes) this.settings.infractionCodes = {};
    this.settings.infractionCodes[name] = c;
  },
  /** Gives an infraction a new label; its points, colour, letters and every recorded mark follow. */
  renameInfraction(oldName, newName) {
    const nw = String(newName || "").trim();
    if (!nw || nw === oldName) return;
    const st = this.settings;
    if (st.infractionOptions.includes(nw)) throw new Error(`“${nw}” is already an infraction.`);
    const code = this.infractionCodes()[oldName];
    st.infractionOptions = st.infractionOptions.map((x) => (x === oldName ? nw : x));
    [st.infractionPoints, st.infractionColors].forEach((m) => { if (m && Object.prototype.hasOwnProperty.call(m, oldName)) { m[nw] = m[oldName]; delete m[oldName]; } });
    if (!st.infractionCodes) st.infractionCodes = {};
    delete st.infractionCodes[oldName]; st.infractionCodes[nw] = code;
    Object.values(this.records).forEach((r) => {
      if (!r) return;
      if (r.infraction === oldName) r.infraction = nw;
      if (Array.isArray(r.extraInfractions)) r.extraInfractions = r.extraInfractions.map((x) => (x === oldName ? nw : x));
    });
  },
  /** Everything for the printed code list: [{ code, meaning, kind: "att" | "inf" }]. */
  paperCodeList() {
    const inf = this.infractionCodes();
    return [
      ...this.settings.participationTypes.map((t) => ({ code: t, meaning: this.typeLabel(t), kind: "att" })),
      ...(this.settings.useInfractions === false ? [] : this.settings.infractionOptions).map((n) => ({ code: inf[n] || "", meaning: n, kind: "inf" })),
    ];
  },

  /** Sets (or, with "", clears) a participation type's highlight colour (a palette name). */
  setCodeColor(type, color) {
    if (!this.settings.codeColors) this.settings.codeColors = {};
    if (color) this.settings.codeColors[type] = color;
    else delete this.settings.codeColors[type];
  },

  setInfractionColor(infraction, color) {
    if (!this.settings.infractionColors) this.settings.infractionColors = {};
    if (color) this.settings.infractionColors[infraction] = color;
    else delete this.settings.infractionColors[infraction];
  },

  setInfractionPointValue(infraction, value) {
    this.settings.infractionPoints[infraction] = Number(value) || 0;
  },

  setAbsenceLimit(n) {
    const num = Number(n);
    this.settings.absenceLimit = num > 0 ? num : null;
  },

  // ----- LMS export template -----
  // A CSV/Excel file uploaded once per course. Only its HEADER ROW is
  // used — it just says which columns the LMS expects, in what order.
  // Any student rows in the file are ignored. Each column is then
  // assigned what should go in it (student name, School ID, email,
  // class number, pronunciation, or attendance points, or left blank),
  // and an export writes the header row followed by one row per
  // student on the roster.
  // Saved shape: { headers: [...], columnFields: [ "" | "name" | ... ] }
  // (columnFields lines up with headers, one entry per column).

  /** Best-effort guess at what a template column is for, from its header text. "" means "leave blank". */
  _guessColumnField(header) {
    const h = String(header == null ? "" : header).trim();
    if (/point|score|grade|点/i.test(h)) return "points";
    if (/user[_\s-]?id|student[_\s-]?id|school[_\s-]?id|学籍|学生番号|^id$/i.test(h)) return "schoolId";
    if (/mail|メール/i.test(h)) return "email";
    if (/name|氏名|名前/i.test(h)) return "name";
    return "";
  },

  setExportTemplate(headers /*, rows — ignored on purpose */) {
    const existing = this.settings.exportTemplate;
    // Keep the previous column assignments only if the new template
    // has exactly the same headers; otherwise start from a fresh guess.
    const sameShape =
      existing &&
      Array.isArray(existing.columnFields) &&
      existing.headers.length === headers.length &&
      existing.headers.every((h, i) => h === headers[i]);
    this.settings.exportTemplate = {
      headers,
      columnFields: sameShape ? existing.columnFields : headers.map((h) => this._guessColumnField(h)),
    };
  },

  /** Makes sure a saved template has columnFields — templates saved by an older version (which matched student rows inside the template) are converted, keeping their old identifier/points column choices. */
  _ensureExportMapping(tpl) {
    if (Array.isArray(tpl.columnFields) && tpl.columnFields.length === tpl.headers.length) return;
    tpl.columnFields = tpl.headers.map((h) => this._guessColumnField(h));
    if (typeof tpl.identifierColumn === "number" && tpl.identifierColumn >= 0 && tpl.identifierColumn < tpl.headers.length) {
      tpl.columnFields[tpl.identifierColumn] = tpl.identifierField || "schoolId";
    }
    if (typeof tpl.valueColumn === "number" && tpl.valueColumn >= 0 && tpl.valueColumn < tpl.headers.length) {
      tpl.columnFields[tpl.valueColumn] = "points";
    }
  },

  setExportColumnField(index, field) {
    const tpl = this.settings.exportTemplate;
    if (!tpl) return;
    this._ensureExportMapping(tpl);
    tpl.columnFields[index] = field || "";
  },

  clearExportTemplate() {
    this.settings.exportTemplate = null;
  },

  /**
   * Builds the export CSV for one session: the template's header row,
   * then one row per given student (in the order given), with each
   * column filled according to its assigned field. "points" is the
   * point value of that student's attendance code for this session,
   * with that session's infraction deducted (the infraction's point
   * value is added, so a negative value lowers the points) — the same
   * calculation as the Attendance score. Blank if nothing is recorded
   * for them yet.
   */
  buildExportCsv(sessionId, students) {
    const tpl = this.settings.exportTemplate;
    if (!tpl || !tpl.headers) throw new Error("No export template uploaded yet.");
    this._ensureExportMapping(tpl);
    if (!tpl.columnFields.includes("points")) {
      throw new Error("Choose which template column should receive the attendance points first.");
    }

    const rows = students.map((student) =>
      tpl.columnFields.map((field) => {
        if (!field) return "";
        if (field === "points") {
          const record = this.getRecord(student.id, sessionId);
          if (!record.code) return "";
          let pts = this.settings.points[record.code] ?? 0;
          pts += this.infractionPointsFor(record);
          return Math.round(pts * 100) / 100; // avoids results like 0.7999999999999999
        }
        const value = student[field];
        return value == null ? "" : value;
      })
    );

    const sheet = XLSX.utils.aoa_to_sheet([tpl.headers, ...rows]);
    return XLSX.utils.sheet_to_csv(sheet);
  },

  // ----- Summary stats, computed from recorded sessions only -----

  /** Per-session detail for one student — code, infraction, and memo for every session, in session order. Used by Student Consultation to show the full attendance picture, not just the summary stats. */
  sessionBreakdown(studentId) {
    return this.sessions.map((s) => {
      const rec = this.getRecord(studentId, s.id);
      return {
        sessionId: s.id,
        number: s.number,
        date: s.date,
        code: rec.code || "",
        infraction: this.infractionsOf(rec).join(", "),
        infractions: this.infractionsOf(rec),
        memo: rec.memo || "",
      };
    });
  },

  /** Attendance raw points: { earned, possible }. Possible = the highest point value per class, times every non-exempt class. Infraction deductions count against earned. */
  rawPoints(studentId) {
    const maxPerSession = Math.max(0, ...Object.values(this.settings.points || {}));
    let earned = 0;
    let classes = 0;
    this.sessions.forEach((s) => {
      const rec = this.getRecord(studentId, s.id);
      if (rec.code && rec.code.toUpperCase() === "E") return;
      classes++;
      if (!rec.code) return;
      earned += this.settings.points[rec.code] ?? 0;
      earned += this.infractionPointsFor(rec);
    });
    return { earned: Math.round(earned * 100) / 100, possible: Math.round(classes * maxPerSession * 100) / 100 };
  },

  stats(studentId) {
    let attended = 0;
    let absences = 0;
    let totalPoints = 0;
    let counted = 0; // sessions counted toward the percent/points denominator — excludes exempt

    this.sessions.forEach((s) => {
      const rec = this.getRecord(studentId, s.id);
      if (!rec.code) return; // not yet recorded — excluded from the average
      attended += this.countFor(rec.code, "participation");
      absences += this.countFor(rec.code, "absence");

      // "E" (Exempt) is excluded entirely from the points calculation —
      // same convention as Scoring's "E" — so it neither helps nor hurts
      // the percentage, rather than being scored as its own point value.
      if (rec.code.toUpperCase() === "E") return;

      counted++;
      let pts = this.settings.points[rec.code] ?? 0;
      pts += this.infractionPointsFor(rec);
      totalPoints += pts;
    });

    // Percent is earned points out of the points actually possible across
    // the recorded (non-exempt) sessions — not just a per-session count —
    // so a participation point value other than 1 (e.g. "P" worth 10
    // points) doesn't distort the percentage.
    const maxPerSession = Math.max(0, ...Object.values(this.settings.points));
    const possiblePoints = counted * maxPerSession;

    return {
      percent: possiblePoints > 0 ? Math.round((totalPoints / possiblePoints) * 100) : null,
      points: counted > 0 ? Math.round(totalPoints * 10) / 10 : null,
      attended: Math.round(attended * 100) / 100,
      absences: Math.round(absences * 100) / 100,
    };
  },
};

window.AttendanceModule = AttendanceModule;
