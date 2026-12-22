// ===== Class Material, stage 2: lesson calendar + the "Basic" slideshow with custom slide types =====
// Plugs into ClassMaterial (classmaterial.js). The lesson calendar is kept per course inside
// classmaterial-<courseId>.json (CM.calendar). A slideshow can be tied to one lesson; the generated slides
// (Title, Today's goals, Calendar) are built through the Google Slides API and can be rebuilt from the calendar.
// Slide types live in SLIDE_TYPES: add an entry there to add a type.
(function () {
  const CMX = window.ClassMaterial; if (!CMX) return;
  const { mk, btn, G, CM } = CMX;
  const SLIDES = "https://slides.googleapis.com/v1/presentations/";
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // ---------- calendar data ----------
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const uid = () => `ls-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  function cal() {
    if (!CM.calendar) {
      const c = window.CoursesModule && CoursesModule.find ? CoursesModule.find(CM.courseId) : null;
      CM.calendar = { start: "", end: "", weekdays: c && c.weekday >= 0 && c.weekday !== null ? [c.weekday] : [], skip: [], lessons: [] };
    }
    const k = CM.calendar;
    // the calendar leads: lessons are numbered, dated, or both (mode), and Attendance can follow it (attLink).
    // Older calendars that followed Attendance's classes become linked the other way round (the calendar leads).
    if (!k.mode) k.mode = k.lessons.some((l) => l.date) ? "both" : "number";
    if (k.follow !== "manual") { if (k.lessons.some((l) => l.sessionId)) k.attLink = true; k.follow = "manual"; }
    if (k.slideLink === undefined) k.slideLink = CM.items.some((it) => it.kind === "slides" && it.lessonId); // slideshows tied to lessons before: linked
    return k;
  }
  /** Week number counted from the week (Mon–Sun) that contains the term start. */
  function weekOf(dateStr) {
    const c = cal(), d = parse(dateStr), first = c.lessons.map((l) => l.date).filter(Boolean).sort()[0], f = parse(first), st = parse(c.start), s = st && f ? (f < st ? f : st) : st || f; if (!s || !d) return ""; // (a lesson before the term start: counted from the first lesson, never a negative week)
    const mon = new Date(s); mon.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    return Math.floor((d - mon) / 604800000) + 1;
  }
  const sortLessons = () => {
    const c = cal(), L = c.lessons;
    // lessons keep the order you gave them; when they're tied to dates and every lesson has one, they go by date
    if (c.mode !== "number" && L.length && L.every((l) => parse(l.date))) L.sort((a, b) => a.date.localeCompare(b.date));
    L.forEach((l, i) => { l.n = i + 1; });
  };
  const follows = () => false; // (the calendar no longer follows Attendance: Attendance can follow the calendar)
  const linked = () => !!cal().attLink;
  async function syncAttendance() { return false; }
  /** Attendance follows the calendar (when linked): one class per lesson, in the lessons' order, with their dates.
   *  A lesson keeps its class (and so its attendance records) when lessons move; a deleted lesson's class goes. */
  async function pushAttendance() {
    const c = cal(); if (!c.attLink || !CM.courseId) return;
    const A = window.AttendanceModule, live = !!(A && A.currentCourseId === CM.courseId && Array.isArray(A.sessions));
    let d = null;
    if (live) d = A; else { try { d = await storage.loadFile(`attendance-${CM.courseId}.json`); } catch (e) {} d = d || { sessions: [], records: {}, notes: {}, settings: {} }; }
    d.sessions = Array.isArray(d.sessions) ? d.sessions : []; d.records = d.records || {}; d.settings = d.settings || {};
    const byId = new Map(d.sessions.map((x) => [x.id, x])), claimed = new Set();
    const out = c.lessons.map((l) => { const x = l.sessionId && byId.get(l.sessionId); if (x && !claimed.has(x)) { claimed.add(x); return x; } return null; });
    const free = d.sessions.filter((x) => !claimed.has(x));
    out.forEach((x, i) => { if (!x) { x = free.shift() || { id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, number: 0, date: "" }; out[i] = x; } });
    free.forEach((x) => Object.keys(d.records).forEach((key) => { if (key.endsWith(`|${x.id}`)) delete d.records[key]; })); // classes of deleted lessons
    out.forEach((x, i) => { const l = c.lessons[i]; l.sessionId = x.id; delete l.sn; delete l.dateFromAttendance; x.number = i + 1; x.date = c.mode !== "number" && parse(l.date) ? l.date : ""; });
    d.sessions = out;
    d.settings.termClassCount = out.length; d.settings.schedule = null; d.settings.calendarLink = true; d.settings.classLabels = c.mode; // numbers, dates or both, as in the calendar
    if (live) await A.save(); else await storage.saveFile(`attendance-${CM.courseId}.json`, d);
  }
  let pushT = null;
  const pushSoon = () => { if (!cal().attLink) return; clearTimeout(pushT); pushT = setTimeout(() => pushAttendance().then(() => CM.save()).catch((e) => CMX.say(e.message)), 900); };
  /** Links / unlinks Attendance (from the calendar, or from Attendance's own switch). Returns a message, or false (cancelled). */
  async function setAttLink(on) {
    const c = cal();
    if (on) {
      let have = 0;
      try { const A = window.AttendanceModule; have = A && A.currentCourseId === CM.courseId ? A.sessions.length : (((await storage.loadFile(`attendance-${CM.courseId}.json`)) || {}).sessions || []).length; } catch (e) {}
      if (have > c.lessons.length) { if (!confirm(`Attendance has ${have} classes and the Lesson calendar ${c.lessons.length} lessons: ${have - c.lessons.length} empty lesson${have - c.lessons.length === 1 ? "" : "s"} will be added so no class (or its attendance) is lost.`)) return false; while (c.lessons.length < have) c.lessons.push({ id: uid(), n: 0, date: "", title: "", goals: "", materials: "", homework: "" }); }
      c.attLink = true; sortLessons(); await pushAttendance(); await CM.save();
      return "Linked: Attendance now follows the Lesson calendar.";
    }
    c.attLink = false; await CM.save(); await unlinkAttendance();
    return "Unlinked: Attendance's classes and dates are its own again.";
  }
  /** Links / unlinks Slideshows with the calendar (from the calendar, or from Slideshows' own switch). */
  async function setSlideLink(on) {
    cal().slideLink = !!on; await CM.save();
    return on ? "Linked: slideshows are made for lessons (a unique one, for no lesson, too)." : "Unlinked: slideshows' cover, goals and calendar slides don't follow the lessons any more. Their lessons in Today's Lesson are kept.";
  }
  /** For Attendance's and Slideshows' own switches: the open course's links (loads its class material if needed). */
  CMX.calLinks = {
    slidesOn: () => !!(CM.courseId && cal().slideLink),
    async get() { await CMX.ensureLoaded(); const c = cal(); return { attendance: !!c.attLink, slides: !!c.slideLink, mode: c.mode }; },
    async setAttendance(on) { await CMX.ensureLoaded(); return setAttLink(on); },
    async setSlides(on) { await CMX.ensureLoaded(); return setSlideLink(on); },
  };
  /** Unlinks: Attendance's classes and dates are its own again. */
  async function unlinkAttendance() {
    const A = window.AttendanceModule;
    if (A && A.currentCourseId === CM.courseId && A.settings) { A.settings.calendarLink = false; await A.save(); }
    else { try { const d = await storage.loadFile(`attendance-${CM.courseId}.json`); if (d && d.settings) { d.settings.calendarLink = false; await storage.saveFile(`attendance-${CM.courseId}.json`, d); } } catch (e) {} }
  }
  const lessonById = (id) => cal().lessons.find((l) => l.id === id);
  /** A template's lesson plans (calendar.planned, by lesson number) fill this course's own lessons — only what's empty,
   *  once per template update — and slideshows linked from the template are tied to this course's lesson of that number. */
  function applyPlanned() {
    const c = cal(); let changed = false;
    if (Array.isArray(c.planned) && c.planned.length) {
      const byN = new Map(c.planned.map((p) => [p.n, p]));
      c.lessons.forEach((l) => {
        const p = byN.get(l.n); if (!p || l.planRev === c.plannedRev) return;
        ["title", "goals", "materials", "homework", "unit"].forEach((k) => { if (p[k] && !String(l[k] || "").trim()) { l[k] = p[k]; changed = true; } });
        l.planRev = c.plannedRev; changed = true;
      });
    }
    CM.items.forEach((it) => { if (it.lessonN && !it.lessonId) { const l = c.lessons.find((x) => x.n === it.lessonN); if (l) { it.lessonId = l.id; changed = true; } } });
    CM.items.forEach((it) => { // a template's further lessons (and a worksheet's): each is tied once this course has that lesson
      if (!Array.isArray(it.lessonNs)) return;
      const left = it.lessonNs.filter((n) => { const l = c.lessons.find((x) => x.n === n); if (!l) return true; it.lessonIds = [...new Set([...(it.lessonIds || []), l.id])]; changed = true; return false; });
      if (left.length) it.lessonNs = left; else delete it.lessonNs;
    });
    return changed;
  }
  /** A lesson's date as used (labels, units, slides, Attendance): none while lessons are "Numbered only" — the dates
   *  stay saved and come back when the lessons are tied to dates again. */
  const dateOf = (l) => (l && cal().mode !== "number" ? l.date || "" : "");
  function dayLabel(l) { const d = parse(l.date); return d ? `${DAYS[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}` : "no date"; }
  /** The calendar's unit label (set in Lesson calendar → Labels): a word ("Week", "Unit", …) and a number taken from the
   *  week of the term, the lesson number, or typed per lesson. */
  const UNIT_MODES = { week: "Week of the term", day: "Day of the term (class days)", lesson: "Lesson number", class: "Class number (Attendance)", manual: "Typed for each lesson" };
  const UNIT_WORDS = { week: "Week", day: "Day", lesson: "Lesson", class: "Class" };
  const unitWord = () => { const w = cal().unitWord; return w === undefined || w === null ? "Week" : String(w); };
  const unitMode = () => (UNIT_MODES[cal().unitMode] ? cal().unitMode : "week");
  function unitOf(l) {
    if (!l) return "";
    const m = unitMode();
    if (m === "lesson") return l.n ? String(l.n) : "";
    if (m === "class") { const n = l.n; return n ? String(n) : ""; }
    if (m === "day") { // the nth date with a class (two lessons on one date share a day)
      if (!dateOf(l)) return "";
      const dates = [...new Set(cal().lessons.map(dateOf).filter(Boolean))].sort();
      return String(dates.indexOf(l.date) + 1);
    }
    if (m === "manual") return l.unit ? String(l.unit).trim() : "";
    const w = dateOf(l) ? weekOf(l.date) : ""; return w ? String(w) : "";
  }
  const unitLabel = (l) => { const n = unitOf(l); return n ? [unitWord().trim(), n].filter(Boolean).join(" ") : ""; };
  const termName = () => String(cal().termName || "").trim();
  const lessonLabel = (l) => { // numbered, dated or both (Lesson calendar → Settings → Lessons are)
    const m = cal().mode, d = parse(l.date) && m !== "number" ? dayLabel(l) : "";
    return [m !== "date" || !d ? `Lesson ${l.n}` : "", unitMode() !== "lesson" && unitLabel(l) !== `Lesson ${l.n}` ? unitLabel(l) : "", d].filter(Boolean).join(" · ");
  };
  /** Makes a lesson for every meeting date in the term (keeps what you already wrote for dates that still exist). */
  function generate() {
    const c = cal(), s = parse(c.start), e = parse(c.end);
    if (!s || !e || e < s) throw new Error("Set the term start and end dates first.");
    if (!c.weekdays.length) throw new Error("Tick at least one meeting weekday.");
    if ((e - s) / 86400000 > 400) throw new Error("A term can be at most about 13 months.");
    const dates = [];
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) { const k = ymd(d); if (c.weekdays.includes(d.getDay()) && !(c.skip || []).includes(k)) dates.push(k); }
    const meet = new Set(dates), have = new Map(c.lessons.filter((l) => meet.has(l.date)).map((l) => [l.date, l]));
    const extra = c.lessons.filter((l) => !meet.has(l.date) && parse(l.date) && (l.title || l.goals)); // a lesson with content on another day keeps its date
    const rest = c.lessons.filter((l) => !meet.has(l.date) && !extra.includes(l)); // the others get the free meeting dates, in their order (none is dropped)
    const had = c.lessons.length > 0; // the number of classes is set: the dates go on those lessons (no new ones); none yet: one lesson per date
    const out = dates.map((k) => have.get(k) || (rest.length ? Object.assign(rest.shift(), { date: k }) : had ? null : { id: uid(), n: 0, date: k, title: "", goals: "", materials: "", homework: "" })).filter(Boolean);
    rest.forEach((l) => { l.date = ""; });
    c.lessons = [...out, ...extra, ...rest]; sortLessons(); applyPlanned(); // more lessons than dates: the rest stay undated, at the end
  }
  let saveT = null;
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => CM.save().catch((e) => CMX.say(e.message)), 700); };

  // ---------- the calendar screen ----------
  // 1 Settings (labels, number of classes, how lessons are known: numbers, dates or both) → 2 Dates (when tied to
  // dates) → 3 Attendance (link: Attendance follows this calendar) → the lessons.
  const blank = () => ({ id: uid(), n: 0, date: "", title: "", goals: "", materials: "", homework: "" });
  const hasContent = (l) => !!(String(l.title || "").trim() || String(l.goals || "").trim() || String(l.materials || "").trim() || String(l.homework || "").trim());
  function renderCalendar(host) {
    const c = cal();
    if (applyPlanned()) saveSoon();
    const changed = () => { sortLessons(); saveSoon(); pushSoon(); CMX.render(); };
    const sec = (num, title, note) => { const b = mk("div", "cm-calsec"); const h = mk("h4", "cm-calh"); h.append(mk("span", "cm-calnum", String(num)), document.createTextNode(title)); b.appendChild(h); if (note) b.appendChild(mk("p", "hint", note)); host.appendChild(b); return b; };
    const row = (box) => { const r = mk("div", "cm-row cm-setup"); box.appendChild(r); return r; };
    const fld = (r, label, el, hint) => { const l = mk("label", "", label); l.style.cssText = "display:flex;flex-direction:column;font-size:.78rem;gap:2px"; l.appendChild(el); if (hint) l.title = hint; r.appendChild(l); return el; };

    // ----- 1 Settings -----
    const s1 = sec(1, "Settings");
    const r1 = row(s1);
    const tn = mk("input"); tn.type = "text"; tn.placeholder = "e.g. Semester 2"; tn.value = c.termName || "";
    tn.addEventListener("input", () => { c.termName = tn.value; saveSoon(); });
    fld(r1, "Semester / term name", tn, "Shown at the top of the “Week + picture” cover");
    const uw = mk("input"); uw.type = "text"; uw.placeholder = "Week"; uw.value = unitWord(); uw.setAttribute("list", "cm-unit-words"); uw.style.width = "110px";
    const dl = mk("datalist"); dl.id = "cm-unit-words"; ["Week", "Unit", "Lesson", "Class", "Chapter", "Day"].forEach((w) => { const o = mk("option"); o.value = w; dl.appendChild(o); });
    uw.addEventListener("input", () => { c.unitWord = uw.value; saveSoon(); drawList(); });
    fld(r1, "Unit label", uw, "The word before the number, e.g. Week 7 or Unit 3").after(dl);
    const um = mk("select"); Object.entries(UNIT_MODES).forEach(([k, v]) => { const o = mk("option", "", v); o.value = k; um.appendChild(o); }); um.value = unitMode();
    um.addEventListener("change", () => {
      const was = unitWord().trim();
      c.unitMode = um.value;
      if (UNIT_WORDS[um.value] && (!was || Object.values(UNIT_WORDS).includes(was))) { c.unitWord = UNIT_WORDS[um.value]; uw.value = c.unitWord; } // the word follows unless you typed your own
      saveSoon(); drawList();
    });
    fld(r1, "Label by", um);
    const r2 = row(s1);
    const cnt = mk("input"); cnt.type = "number"; cnt.min = "0"; cnt.max = "100"; cnt.value = String(c.lessons.length); cnt.style.width = "90px";
    cnt.addEventListener("change", () => {
      const n = Math.max(0, Math.min(100, Math.round(Number(cnt.value) || 0)));
      if (n < c.lessons.length) {
        const gone = c.lessons.slice(n), full = gone.filter(hasContent).length;
        if (!confirm(`Remove the last ${gone.length} lesson${gone.length === 1 ? "" : "s"}${full ? ` (${full} with something written in ${full === 1 ? "it" : "them"})` : ""}?${c.attLink ? " Their classes in Attendance (and attendance taken in them) go too." : ""}`)) { cnt.value = String(c.lessons.length); return; }
        const ids = new Set(gone.map((l) => l.id)); c.lessons = c.lessons.slice(0, n); CM.items.forEach((it) => { if (ids.has(it.lessonId)) it.lessonId = null; });
      } else while (c.lessons.length < n) c.lessons.push(blank());
      changed();
    });
    fld(r2, "Number of classes", cnt, "How many lessons the term has (more can be added below)");
    const md = mk("select"); [["number", "Numbered only (Lesson 1, 2, 3…)"], ["date", "Tied to a date only (Mon 4/7…)"], ["both", "Numbered and dated (Lesson 1 · Mon 4/7)"]].forEach(([k, v]) => { const o = mk("option", "", v); o.value = k; md.appendChild(o); }); md.value = c.mode;
    md.addEventListener("change", () => { c.mode = md.value; changed(); });
    fld(r2, "Lessons are", md);

    // ----- 2 Dates (tied to dates) -----
    if (c.mode !== "number") {
      const s2 = sec(2, "Dates", "The term's meeting days give the lessons their dates, in order (lessons without a date get the next ones). With no lessons yet, it makes one lesson per meeting date. You can also type a date on any lesson below.");
      const r3 = row(s2);
      const date = (k) => { const x = mk("input"); x.type = "date"; x.value = c[k] || ""; x.addEventListener("change", () => { c[k] = x.value; saveSoon(); }); return x; };
      fld(r3, "Term starts", date("start")); fld(r3, "Term ends", date("end"));
      const wd = mk("div"); wd.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
      DAYS.forEach((n, i) => { const l = mk("label", "", ""); const cb = mk("input"); cb.type = "checkbox"; cb.checked = c.weekdays.includes(i); l.append(cb, " " + n); cb.addEventListener("change", () => { c.weekdays = DAYS.map((_, k) => k).filter((k) => (k === i ? cb.checked : c.weekdays.includes(k))); saveSoon(); }); wd.appendChild(l); });
      const wl = mk("div", "", "Meets on"); wl.style.cssText = "display:flex;flex-direction:column;font-size:.78rem;gap:2px"; wl.appendChild(wd); r3.appendChild(wl);
      const sk = mk("textarea"); sk.rows = 2; sk.placeholder = "e.g. 2026-11-03, 2026-12-29"; sk.value = (c.skip || []).join(", ");
      sk.addEventListener("change", () => { c.skip = sk.value.split(/[\s,;]+/).filter((x) => parse(x)); saveSoon(); });
      fld(r3, "No class on (dates)", sk);
      const undatedN = c.lessons.filter((l) => !parse(l.date)).length;
      r3.appendChild(btn(c.lessons.length ? (undatedN ? `Give the ${undatedN === c.lessons.length ? "" : `${undatedN} `}lessons ${undatedN === c.lessons.length ? "" : "without a date "}these dates` : "Update the dates") : "Make lessons from these dates", "btn btn-primary btn-small", () => {
        try {
          if (c.lessons.length && !confirm("Put the meeting dates on the lessons, in order? Lessons that already have a meeting date keep it (and what you wrote); lessons without a date get the next ones.")) return;
          generate(); changed();
        } catch (e) { CMX.say(e.message); }
      }));
    }

    // ----- 3 Links: Attendance and Slideshows follow the calendar (each can also be switched in its own module) -----
    const s3 = sec(c.mode !== "number" ? 3 : 2, "Links", "Each lesson can have its calendar entry, its slideshow (if you make one) and its class in Attendance. Link them here, or keep each organized your own way.");
    const sw = (label, on, set, note) => {
      const l = mk("label", "cm-calchk"), x = mk("input"); x.type = "checkbox"; x.checked = on;
      l.append(x, document.createTextNode(" " + label));
      x.addEventListener("change", async () => { try { const msg = await set(x.checked); if (msg === false) { x.checked = !x.checked; return; } if (msg) CMX.say(msg); } catch (e) { CMX.say(e.message); } CMX.render(); });
      s3.append(l, mk("p", "hint", note));
    };
    sw("Link with Attendance — Attendance follows this calendar", !!c.attLink, setAttLink, c.attLink
      ? "Linked: Attendance has one class per lesson here, in this order, with these dates (or numbers only, as set above). Change them here, not in Attendance. Attendance already taken stays with its lesson."
      : "When linked, Attendance gets one class per lesson, with the lessons' dates, and its classes and dates are edited here.");
    sw("Link with Slideshows — each lesson's slideshow", !!c.slideLink, setSlideLink, c.slideLink
      ? "Linked: a slideshow is made for a lesson (its cover, goals and calendar slide follow the lesson). A unique slideshow with no lesson can still be made (a make-up class, a special event…)."
      : "Not linked: a slideshow's cover, goals and calendar slides don't follow a lesson. You can still choose the lesson a slideshow is for (in Slideshows), so it shows in Today's Lesson.");

    // ----- the lessons -----
    const s4 = sec(c.mode !== "number" ? 4 : 3, "Lessons");
    const list = mk("div"); s4.appendChild(list);
    // The text boxes grow with what's in them (no scroll bars inside the calendar), also when the page gets narrower
    const grow = (x) => { x.style.height = "auto"; if (x.scrollHeight) x.style.height = `${x.scrollHeight + x.offsetHeight - x.clientHeight}px`; };
    host.addEventListener("input", (e) => { if (e.target.tagName === "TEXTAREA") grow(e.target); });
    let growW = 0;
    if (window.ResizeObserver) new ResizeObserver(() => { const w = list.clientWidth; if (w && w !== growW) { growW = w; requestAnimationFrame(() => host.querySelectorAll("textarea").forEach(grow)); } }).observe(list);
    function drawList() {
      growW = 0;
      list.innerHTML = "";
      if (!c.lessons.length) list.appendChild(mk("p", "hint", "No lessons yet. Set the number of classes above (or the dates, and press “Make lessons from these dates”)."));
      const today = ymd(new Date()), byDate = c.mode !== "number" && c.lessons.length && c.lessons.every((x) => parse(x.date));
      c.lessons.forEach((l, k) => {
        const r = mk("div", "cm-lesson" + (dateOf(l) === today ? " today" : ""));
        const top = mk("div", "cm-lhead"); r.appendChild(top); // the lesson's name on its own line; under it: week, date, thick lines
        top.appendChild(mk("div", "cm-ln", c.mode === "date" && parse(l.date) ? dayLabel(l) : `Lesson ${l.n}`));
        const per = l.periodId && window.PeriodsModule ? PeriodsModule.find(l.periodId) : null;
        const wk = mk("div", "cm-lw", unitMode() === "manual" ? "" : [unitLabel(l) !== `Lesson ${l.n}` ? unitLabel(l) : "", per ? per.name : ""].filter(Boolean).join(" · "));
        if (unitMode() === "manual") { const ui = mk("input"); ui.type = "text"; ui.value = l.unit || ""; ui.placeholder = `${unitWord().trim() || "Unit"} #`; ui.style.width = "90px"; ui.addEventListener("input", () => { l.unit = ui.value; saveSoon(); }); wk.appendChild(ui); }
        const left = mk("div", "cm-lline"); if (wk.childNodes.length) left.appendChild(wk);
        if (c.mode !== "number") { const d = mk("input"); d.type = "date"; d.value = l.date || ""; d.addEventListener("change", () => { l.date = d.value; changed(); }); left.appendChild(d); }
        const th = mk("label", "", ""); th.style.cssText = "display:flex;gap:6px;align-items:center;font-size:.78rem"; const tc = mk("input"); tc.type = "checkbox"; tc.checked = !!l.thick; tc.style.width = "auto";
        tc.addEventListener("change", () => { l.thick = tc.checked; saveSoon(); }); th.append(tc, "Thick lines in calendar"); left.appendChild(th); r.appendChild(left);
        const btns = mk("div", "cm-lbtns"); top.appendChild(btns);
        const t = (key, ph, tag) => { const x = mk(tag || "input"); if (tag) x.rows = key === "homework" ? 2 : 3; x.placeholder = ph; x.value = l[key] || ""; x.addEventListener("input", () => { l[key] = x.value; saveSoon(); }); return x; };
        const mid = mk("div"); mid.append(t("title", "Lesson title / topic"), t("goals", "Goals — one per line", "textarea")); r.appendChild(mid);
        const right = mk("div"); right.append(t("materials", "Materials"), t("homework", "Homework — appears in the calendar slide’s Homework column", "textarea")); r.appendChild(right);
        const ud = btns;
        if (!byDate) { // in order by hand (when they go by date, the dates decide)
          const mv = (dir) => { const j = k + dir; if (j < 0 || j >= c.lessons.length) return; [c.lessons[k], c.lessons[j]] = [c.lessons[j], c.lessons[k]]; changed(); };
          const up = btn("↑", "btn btn-ghost btn-small", () => mv(-1)), dn = btn("↓", "btn btn-ghost btn-small", () => mv(1)); up.title = "Earlier"; dn.title = "Later"; ud.append(up, dn);
        }
        ud.appendChild(btn("✕", "btn btn-ghost btn-small", () => {
          if (!confirm(`Delete ${lessonLabel(l)}? Slideshows tied to it become unlinked.${c.attLink ? " Its class in Attendance (and attendance taken in it) goes too." : ""}`)) return;
          c.lessons = c.lessons.filter((x) => x !== l); CM.items.forEach((it) => { if (it.lessonId === l.id) it.lessonId = null; }); changed();
        }));
        list.appendChild(r);
      });
      list.appendChild(btn("+ Add a lesson", "btn btn-ghost btn-small", () => { c.lessons.push(blank()); changed(); }));
      requestAnimationFrame(() => host.querySelectorAll("textarea").forEach(grow));
    }
    drawList();
  }
  const css = mk("style");
  css.textContent = `
#classmaterial-panel .cm-lesson { display:grid; grid-template-columns:1fr 1fr; gap:8px 12px; align-items:start; background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:10px; padding:10px 12px; margin-bottom:8px; }
#classmaterial-panel .cm-lhead, #classmaterial-panel .cm-lline { grid-column:1 / -1; display:flex; align-items:center; gap:6px 18px; flex-wrap:wrap; }
#classmaterial-panel .cm-lbtns { margin-left:auto; display:flex; gap:4px; }
#classmaterial-panel .cm-lesson .cm-lline input:not([type=checkbox]) { width:auto; margin:0; }
#classmaterial-panel .cm-lesson.today { border-color:var(--green); box-shadow:0 0 0 2px color-mix(in srgb, var(--green) 25%, transparent); }
#classmaterial-panel .cm-lesson input, #classmaterial-panel .cm-lesson textarea { width:100%; margin:0 0 4px; font:inherit; }
#classmaterial-panel .cm-lesson textarea, #classmaterial-panel .cm-setup textarea { overflow:hidden; resize:none; box-sizing:border-box; }
#classmaterial-panel .cm-lesson input, #classmaterial-panel .cm-lesson textarea, #classmaterial-panel .cm-setup input, #classmaterial-panel .cm-setup textarea, #classmaterial-panel .cm-setup select { padding:6px 8px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); box-sizing:border-box; }
#classmaterial-panel .cm-ln { font-family:var(--font-heading); font-weight:700; }
#classmaterial-panel .cm-labels { margin-top:8px; }
#classmaterial-panel .cm-calsec { border:1px solid var(--line); border-radius:10px; padding:10px 14px; margin:0 0 12px; }
#classmaterial-panel .cm-calh { display:flex; align-items:center; gap:8px; margin:0 0 6px; font-family:var(--font-heading); }
#classmaterial-panel .cm-calnum { display:inline-grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--green); color:#fff; font-size:.8rem; }
#classmaterial-panel .cm-calchk { display:flex; align-items:center; gap:6px; font-weight:600; }
[data-theme="tron-legacy"] #classmaterial-panel .cm-calsec { border-color:rgba(0,217,255,.3); }
[data-theme="tron-legacy"] #classmaterial-panel .cm-calnum { background:#00d9ff; color:#01070d; }
#classmaterial-panel .cm-lw { font-size:.8rem; color:var(--ink-soft,#777); }
#cm-modal { position:fixed; inset:0; z-index:20003; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
#cm-modal > div { background:var(--card,#fff); color:var(--ink,#222); width:min(460px,100%); border-radius:10px; border:2px solid var(--green); padding:16px 18px; box-shadow:0 12px 40px rgba(0,0,0,.5); display:grid; gap:10px; }
#cm-modal h3 { margin:0; } #cm-modal label { display:flex; flex-direction:column; font-size:.85rem; gap:3px; } #cm-modal input, #cm-modal select { font:inherit; padding:7px; }
@media (max-width:760px){ #classmaterial-panel .cm-lesson { grid-template-columns:1fr; } }
`;
  document.head.appendChild(css);
  CMX.views.calendar = { label: "Lesson calendar", render: renderCalendar };

  // ---------- Slides API building blocks ----------
  const PAL = { dark: "#2f5233", cream: "#f6f5f1", ink: "#2b2a28", soft: "#6b6560", amber: "#ffe08a", line: "#cfc9b8", white: "#ffffff", accent: "#e0a526" };
  let HEAD = "Georgia", BODY = "Arial", DECO = false; // set per build by applyStyle()
  /** Visual styles. Each one sets the palette, the two font families and its own cover templates. */
  const STYLES = {
    classic: { label: "Classic", pal: { dark: "#2f5233", cream: "#f6f5f1", ink: "#2b2a28", soft: "#6b6560", amber: "#ffe08a", line: "#cfc9b8", white: "#ffffff", accent: "#e0a526" }, fonts: { head: "Georgia", body: "Arial" }, deco: false },
    modern: { label: "Modern", pal: { dark: "#14161a", cream: "#f6f6f3", ink: "#14161a", soft: "#6b7280", amber: "#cfe0ff", line: "#d8d9d6", white: "#ffffff", accent: "#ff5a36" }, fonts: { head: "Candela Deck", body: "Graphik" }, deco: true },
  };
  const FONT_SETS = {
    brand: { label: "Candela Deck + Graphik", head: "Candela Deck", body: "Graphik" },
    open: { label: "Lora + Inter (always available)", head: "Lora", body: "Inter" },
  };
  function applyStyle(opts) {
    const st = STYLES[opts.style] || STYLES.classic;
    Object.assign(PAL, st.pal);
    const fs = opts.style === "modern" ? FONT_SETS[opts.fonts] || FONT_SETS.brand : st.fonts;
    HEAD = fs.head; BODY = fs.body; DECO = st.deco;
  }
  const rgb = (h) => ({ red: parseInt(h.slice(1, 3), 16) / 255, green: parseInt(h.slice(3, 5), 16) / 255, blue: parseInt(h.slice(5, 7), 16) / 255 });
  const sid = (() => { let n = 0; const run = Math.random().toString(36).slice(2, 7); return (tag) => `gg_${run}_${tag}${++n}`; })();
  function Builder() {
    const r = [];
    const pt = (v) => ({ magnitude: v, unit: "PT" });
    const props = (page, x, y, w, h) => ({ pageObjectId: page, size: { width: pt(w), height: pt(h) }, transform: { scaleX: 1, scaleY: 1, translateX: x, translateY: y, unit: "PT" } });
    const style = (id, o, extra) => {
      const st = { fontSize: pt(o.size || 16), bold: !!o.bold, fontFamily: o.font || BODY, foregroundColor: { opaqueColor: { rgbColor: rgb(o.color || PAL.ink) } } };
      let fields = "fontSize,bold,fontFamily,foregroundColor";
      if (o.weight) { delete st.bold; delete st.fontFamily; st.weightedFontFamily = { fontFamily: o.font || BODY, weight: o.weight }; fields = "fontSize,weightedFontFamily,foregroundColor"; }
      r.push({ updateTextStyle: Object.assign({ objectId: id, textRange: { type: "ALL" }, style: st, fields }, extra || {}) });
    };
    return {
      r, pt,
      slide(id, index, bg) {
        r.push({ createSlide: { objectId: id, insertionIndex: index, slideLayoutReference: { predefinedLayout: "BLANK" } } });
        r.push({ updatePageProperties: { objectId: id, pageProperties: { pageBackgroundFill: { solidFill: { color: { rgbColor: rgb(bg) } } } }, fields: "pageBackgroundFill.solidFill.color" } });
      },
      text(page, x, y, w, h, str, o = {}) {
        if (!str) return; const id = sid("t");
        r.push({ createShape: { objectId: id, shapeType: "TEXT_BOX", elementProperties: props(page, x, y, w, h) } });
        r.push({ insertText: { objectId: id, insertionIndex: 0, text: str } });
        style(id, o);
        if (o.align) r.push({ updateParagraphStyle: { objectId: id, textRange: { type: "ALL" }, style: { alignment: o.align }, fields: "alignment" } });
        if (o.valign) r.push({ updateShapeProperties: { objectId: id, shapeProperties: { contentAlignment: o.valign }, fields: "contentAlignment" } });
        if (o.bullets) r.push({ createParagraphBullets: { objectId: id, textRange: { type: "ALL" }, bulletPreset: "BULLET_DISC_CIRCLE_SQUARE" } });
      },
      /** A straight line; dash: "SOLID" | "DOT" | "DASH". */
      line(page, x1, y1, x2, y2, color, weight, dash) {
        const id = sid("l");
        r.push({ createLine: { objectId: id, lineCategory: "STRAIGHT", elementProperties: props(page, x1, y1, Math.max(0.01, x2 - x1), Math.max(0.01, y2 - y1)) } });
        r.push({ updateLineProperties: { objectId: id, lineProperties: { lineFill: { solidFill: { color: { rgbColor: rgb(color || PAL.ink) } } }, weight: pt(weight || 1), dashStyle: dash || "SOLID" }, fields: "lineFill.solidFill.color,weight,dashStyle" } });
      },
      rect(page, x, y, w, h, fill) {
        const id = sid("r");
        r.push({ createShape: { objectId: id, shapeType: "RECTANGLE", elementProperties: props(page, x, y, w, h) } });
        r.push({ updateShapeProperties: { objectId: id, shapeProperties: { shapeBackgroundFill: { solidFill: { color: { rgbColor: rgb(fill) } } }, outline: { propertyState: "NOT_RENDERED" } }, fields: "shapeBackgroundFill.solidFill.color,outline.propertyState" } });
      },
      /** Any Slides shape (RECTANGLE, ROUND_RECTANGLE, LEFT_ARROW…) with optional fill, outline and centered-or-aligned text. */
      shape(page, type, x, y, w, h, o = {}) {
        const id = sid("s"), sp = {}, f = [];
        r.push({ createShape: { objectId: id, shapeType: type, elementProperties: props(page, x, y, w, h) } });
        if (o.fill) { sp.shapeBackgroundFill = { solidFill: { color: { rgbColor: rgb(o.fill) } } }; f.push("shapeBackgroundFill.solidFill.color"); }
        if (o.line) { sp.outline = { outlineFill: { solidFill: { color: { rgbColor: rgb(o.line) } } }, weight: pt(o.lineW || 1) }; f.push("outline.outlineFill.solidFill.color", "outline.weight"); }
        else { sp.outline = { propertyState: "NOT_RENDERED" }; f.push("outline.propertyState"); }
        sp.contentAlignment = o.valign || "MIDDLE"; f.push("contentAlignment");
        r.push({ updateShapeProperties: { objectId: id, shapeProperties: sp, fields: f.join(",") } });
        if (o.text) {
          r.push({ insertText: { objectId: id, insertionIndex: 0, text: o.text } });
          style(id, o);
          r.push({ updateParagraphStyle: { objectId: id, textRange: { type: "ALL" }, style: { alignment: o.align || "CENTER" }, fields: "alignment" } });
        }
        return id;
      },
      image(page, url, x, y, w, h) {
        r.push({ createImage: { objectId: sid("i"), url, elementProperties: props(page, x, y, w, h) } });
      },
      desk(page, x, y, w, h, fill, str, size, bold) {
        const id = sid("d");
        r.push({ createShape: { objectId: id, shapeType: "RECTANGLE", elementProperties: props(page, x, y, w, h) } });
        r.push({ updateShapeProperties: { objectId: id, shapeProperties: { shapeBackgroundFill: { solidFill: { color: { rgbColor: rgb(fill) } } }, outline: { outlineFill: { solidFill: { color: { rgbColor: rgb("#8a8472") } } }, weight: pt(0.75) }, contentAlignment: "MIDDLE" }, fields: "shapeBackgroundFill.solidFill.color,outline.outlineFill.solidFill.color,outline.weight,contentAlignment" } });
        if (str) {
          r.push({ insertText: { objectId: id, insertionIndex: 0, text: str } });
          style(id, { size: size || 10, bold: !!bold, color: PAL.ink });
          r.push({ updateParagraphStyle: { objectId: id, textRange: { type: "ALL" }, style: { alignment: "CENTER" }, fields: "alignment" } });
        }
      },
      table(page, x, y, widths, rows, hiRow, H, fs, hiColor, thick) {
        const id = sid("tb"), W = widths.reduce((a, b) => a + b, 0);
        r.push({ createTable: { objectId: id, elementProperties: props(page, x, y, W, H || rows.length * 22), rows: rows.length, columns: widths.length } });
        widths.forEach((w, ci) => r.push({ updateTableColumnProperties: { objectId: id, columnIndices: [ci], tableColumnProperties: { columnWidth: pt(w) }, fields: "columnWidth" } }));
        rows.forEach((row, ri) => {
          const head = ri === 0, hi = ri === hiRow;
          const fill = head ? PAL.dark : hi ? (hiColor || PAL.amber) : ri % 2 ? PAL.white : PAL.cream;
          r.push({ updateTableCellProperties: { objectId: id, tableRange: { location: { rowIndex: ri, columnIndex: 0 }, rowSpan: 1, columnSpan: widths.length }, tableCellProperties: { tableCellBackgroundFill: { solidFill: { color: { rgbColor: rgb(fill) } } }, contentAlignment: "MIDDLE" }, fields: "tableCellBackgroundFill.solidFill.color,contentAlignment" } });
          if (thick && ri > 0 && thick[ri - 1]) ["TOP", "BOTTOM"].forEach((pos) => r.push({ updateTableBorderProperties: { objectId: id, tableRange: { location: { rowIndex: ri, columnIndex: 0 }, rowSpan: 1, columnSpan: widths.length }, borderPosition: pos, tableBorderProperties: { weight: pt(3.5), dashStyle: "SOLID", tableBorderFill: { solidFill: { color: { rgbColor: rgb(PAL.ink) } } } }, fields: "weight,dashStyle,tableBorderFill.solidFill.color" } }));
          row.forEach((cell, ci) => {
            if (!cell) return; const loc = { rowIndex: ri, columnIndex: ci };
            r.push({ insertText: { objectId: id, cellLocation: loc, insertionIndex: 0, text: cell } });
            style(id, { size: head ? (fs || 10) + 1 : fs || 10, bold: head || hi, color: head ? PAL.cream : PAL.ink }, { cellLocation: loc });
          });
        });
      },
    };
  }

  // ---------- slide types ("Basic" slideshow = Title + Today's goals + Calendar) ----------
  /** Lessons per calendar slide (Slideshow editor → Class calendar). */
  const calRows = (ctx) => Math.max(6, Math.min(16, parseInt(ctx.opts.calendar.rows, 10) || 12));
  /** The calendar's slides: "scroll" = one slide that moves with this lesson (2 lessons above it stay in view, then the
   *  ones after it); "split" = every lesson, over as many slides as needed. [{ from, part, n, of }] */
  function calendarPages(ctx) {
    const L = cal().lessons; if (!L.length) return [];
    const R = calRows(ctx), cur = ctx.lesson ? L.findIndex((x) => x.id === ctx.lesson.id) : -1;
    if (ctx.opts.calendar.fit === "split") {
      const of = Math.ceil(L.length / R);
      return Array.from({ length: of }, (_, k) => ({ from: k * R, part: L.slice(k * R, (k + 1) * R), n: k + 1, of }));
    }
    const from = Math.max(0, Math.min(L.length - R, cur < 0 ? 0 : cur - 2));
    return [{ from, part: L.slice(from, from + R), n: 1, of: 1 }];
  }
  /** How many slides a GGO slide type makes (only the calendar can make more than one). */
  const pagesOf = (type, ctx) => (type === "calendar" ? Math.max(1, calendarPages(ctx).length) : 1);
  const extraKeys = (by, type) => Object.keys(by || {}).filter((k) => k.startsWith(type + "#"));
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  /** Cover slide templates. To add one: add an entry here (bg + draw) and a preview in COVER_PREVIEW. */
  const COVERS = {
    classic: { label: "Classic", bg: PAL.dark, draw(b, page, c) {
      b.rect(page, 0, 300, 720, 105, "#223d26");
      b.text(page, 50, 120, 620, 90, c.title, { size: 40, bold: true, font: HEAD, color: PAL.cream });
      b.text(page, 50, 215, 620, 30, c.sub, { size: 18, color: "#e6d9a8" });
      b.text(page, 50, 322, 620, 40, c.course, { size: 22, font: HEAD, color: PAL.cream });
    } },
    band: { label: "Top band", bg: PAL.cream, draw(b, page, c) {
      b.rect(page, 0, 0, 720, 92, PAL.dark);
      b.text(page, 40, 30, 640, 36, c.course, { size: 22, font: HEAD, color: PAL.cream });
      b.text(page, 40, 140, 640, 110, c.title, { size: 42, bold: true, font: HEAD, color: PAL.dark });
      b.rect(page, 40, 262, 120, 4, "#e0a526");
      b.text(page, 40, 280, 640, 30, c.sub, { size: 18, color: PAL.soft });
    } },
    centered: { label: "Centered", bg: "#223d26", draw(b, page, c) {
      b.text(page, 40, 110, 640, 110, c.title, { size: 44, bold: true, font: HEAD, color: PAL.cream, align: "CENTER" });
      b.rect(page, 300, 236, 120, 4, "#e0a526");
      b.text(page, 40, 256, 640, 30, c.sub, { size: 18, color: "#e6d9a8", align: "CENTER" });
      b.text(page, 40, 330, 640, 34, c.course, { size: 20, font: HEAD, color: PAL.cream, align: "CENTER" });
    } },
    sidebar: { label: "Side bar", bg: PAL.cream, draw(b, page, c) {
      b.rect(page, 0, 0, 200, 405, PAL.dark);
      if (c.n) { b.text(page, 10, 110, 180, 24, "LESSON", { size: 14, bold: true, color: "#e6d9a8", align: "CENTER" }); b.text(page, 10, 136, 180, 120, c.n, { size: 90, bold: true, font: HEAD, color: PAL.cream, align: "CENTER" }); }
      b.text(page, 230, 120, 450, 120, c.title, { size: 36, bold: true, font: HEAD, color: PAL.dark });
      b.text(page, 230, 250, 450, 30, c.sub, { size: 16, color: PAL.soft });
      b.text(page, 230, 330, 450, 34, c.course, { size: 18, font: HEAD, color: PAL.soft });
    } },
  };
  COVERS.textbook = { label: "Textbook picture", bg: PAL.cream, draw(b, page, c) {
    b.rect(page, 450, 0, 270, 405, "#e9e4d3");
    b.text(page, 40, 44, 380, 30, c.course, { size: 18, font: HEAD, color: PAL.soft });
    b.text(page, 40, 120, 390, 140, c.title, { size: 38, bold: true, font: HEAD, color: PAL.dark });
    b.rect(page, 40, 272, 100, 4, "#e0a526");
    b.text(page, 40, 290, 390, 60, c.sub, { size: 16, color: PAL.soft });
    if (c.image) {
      const W = 230, H = 330, sc = Math.min(W / c.image.w, H / c.image.h), w = c.image.w * sc, h = c.image.h * sc, x = 585 - w / 2, y = 202 - h / 2;
      b.rect(page, x + 5, y + 5, w, h, "#c9c2ab"); // soft shadow
      b.image(page, c.image.url, x, y, w, h);
    }
  } };
  /** Modern covers. The textbook picture runs from the top-right corner to the bottom-right corner. */
  function flushPicture(b, page, c) {
    if (!c.image) { b.rect(page, 480, 0, 240, 405, PAL.accent); return 240; }
    let h = 405, w = h * c.image.w / c.image.h;
    if (w > 340) { w = 340; h = w * c.image.h / c.image.w; }
    b.image(page, c.image.url, 720 - w, 0, w, h);
    return w;
  }
  const MODERN_COVERS = {
    modernPicture: { label: "Full-height picture", bg: "#f6f6f3", needsPicture: true, draw(b, page, c) {
      const pw = flushPicture(b, page, c), tw = 720 - pw - 80;
      b.text(page, 40, 40, tw, 24, (c.course || "").toUpperCase(), { size: 11, bold: true, color: PAL.accent });
      b.text(page, 40, 110, tw, 160, c.title, { size: 40, bold: true, font: HEAD, color: PAL.ink });
      b.rect(page, 40, 290, 56, 4, PAL.accent);
      b.text(page, 40, 308, tw, 60, c.sub, { size: 14, color: PAL.soft });
    } },
    modernDark: { label: "Dark + picture", bg: "#14161a", needsPicture: true, draw(b, page, c) {
      const pw = flushPicture(b, page, c), tw = 720 - pw - 80;
      b.text(page, 40, 40, tw, 24, (c.course || "").toUpperCase(), { size: 11, bold: true, color: PAL.accent });
      b.text(page, 40, 110, tw, 160, c.title, { size: 40, bold: true, font: HEAD, color: "#f6f6f3" });
      b.rect(page, 40, 290, 56, 4, PAL.accent);
      b.text(page, 40, 308, tw, 60, c.sub, { size: 14, color: "#b9bcc4" });
    } },
    modernType: { label: "Typographic", bg: "#f6f6f3", draw(b, page, c) {
      b.text(page, 40, 40, 640, 24, (c.course || "").toUpperCase(), { size: 11, bold: true, color: PAL.accent });
      b.text(page, 40, 100, 640, 200, c.title, { size: 56, bold: true, font: HEAD, color: PAL.ink });
      b.rect(page, 0, 356, 720, 49, PAL.ink);
      b.text(page, 40, 366, 640, 28, c.sub, { size: 14, color: "#f6f6f3" });
    } },
  };
  /** "Week + picture": term line, a big week number, the course between dotted lines, the lesson title at the bottom; the picture fills the right side. */
  const SERIF = "Playfair Display";
  const WEEK_COVER = { label: "Week + picture", bg: "#f7f4ec", needsPicture: true, draw(b, page, c) {
    let pw = 300;
    if (c.image) { let h = 405, w = h * c.image.w / c.image.h; if (w > 340) { w = 340; h = w * c.image.h / c.image.w; } pw = w; b.image(page, c.image.url, 720 - w, (405 - h) / 2, w, h); }
    else b.rect(page, 720 - pw, 0, pw, 405, "#e3ddcc");
    const x = 30, tw = 720 - pw - 60;
    b.text(page, x, 18, tw, 34, c.term, { size: 20, font: SERIF, weight: 700, color: PAL.ink });
    b.text(page, x, 50, tw, 104, c.big, { size: c.big && c.big.length > 8 ? 54 : 70, font: SERIF, weight: 900, color: PAL.ink, align: "CENTER", valign: "MIDDLE" });
    b.line(page, x, 162, x + tw, 162, "#5a5650", 1.25, "DOT");
    b.text(page, x, 167, tw, 30, c.course, { size: 15, color: PAL.ink, align: "CENTER", valign: "MIDDLE" });
    b.line(page, x, 202, x + tw, 202, "#5a5650", 1.25, "DOT");
    b.text(page, x, 236, tw, c.extra ? 112 : 136, c.title, { size: (c.title || "").length > 34 ? 26 : 34, font: SERIF, weight: 700, color: PAL.ink, valign: "BOTTOM" });
    b.text(page, x, 352, tw, 30, c.extra, { size: 13, color: PAL.soft });
  } };
  COVERS.week = WEEK_COVER; MODERN_COVERS.week = WEEK_COVER;
  const coverSet = (opts) => (opts.style === "modern" ? MODERN_COVERS : COVERS);
  const coverOf = (opts) => { const set = coverSet(opts); return set[opts.title.variant] || set[Object.keys(set)[0]]; };
  const SLIDE_TYPES = {
    title(b, page, ctx) {
      const o = ctx.opts.title, v = coverOf(ctx.opts), l = ctx.lesson;
      v.draw(b, page, {
        title: l && l.title ? l.title : ctx.title,
        sub: [o.showLesson && l ? lessonLabel(l) : "", o.subtitle || ""].filter(Boolean).join("   ·   "),
        course: o.showCourse ? ctx.course : "", n: l ? String(l.n) : "", image: ctx.image || null,
        // for "Week + picture"
        term: termName(), big: l ? unitLabel(l) || `Lesson ${l.n}` : "", extra: o.subtitle || "",
      });
    },
    goals(b, page, ctx) {
      const l = ctx.lesson; if (!l) return false;
      b.text(page, 40, 28, 640, 50, "Today’s goals", { size: 32, bold: true, font: HEAD, color: PAL.dark });
      const goals = (l.goals || "").split("\n").map((x) => x.trim()).filter(Boolean);
      b.text(page, 50, 95, 620, goals.length ? 180 : 40, goals.length ? goals.join("\n") : (l.title || ""), { size: 22, bullets: !!goals.length });
      if (l.materials && ctx.opts.goals.materials) { b.rect(page, 40, 295, 300, 90, PAL.white); b.text(page, 50, 300, 280, 80, "Materials\n" + l.materials, { size: 13, color: PAL.soft }); }
      if (l.homework && ctx.opts.goals.homework) { b.rect(page, 380, 295, 300, 90, PAL.white); b.text(page, 390, 300, 280, 80, "Homework\n" + l.homework, { size: 13, color: PAL.soft }); }
    },
    calendar(b, page, ctx) {
      const pages = calendarPages(ctx); if (!pages.length) return false;
      const { from, part, n, of } = pages[ctx.page || 0] || pages[0];
      const L = cal().lessons, rows0 = calRows(ctx), cur = ctx.lesson ? L.findIndex((x) => x.id === ctx.lesson.id) : -1;
      // Sized so the header row + the lessons per slide all fit: Google Slides gives every table row ~14pt of padding
      // plus 1.2× the font size (the header is 1pt bigger), and a row never shrinks below that — too big a font pushed
      // the last lesson off the slide, as if the header were one of the lessons.
      const fs = Math.max(7, Math.min(14, Math.floor(((400 - 1.2) / (rows0 + 1) - 14.4) / 1.2)));
      const hw = !!ctx.opts.calendar.homework, one = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean).join(" · ");
      const ctx2 = document.createElement("canvas").getContext("2d"); ctx2.font = `bold ${fs}px Arial, sans-serif`;
      const fit = (t, w) => { // cut to one line in a column w pt wide (measured in bold, so the highlighted row fits too)
        let x = String(t || ""); const room = w - 17; if (ctx2.measureText(x).width <= room) return x;
        while (x.length > 1 && ctx2.measureText(x + "…").width > room) x = x.slice(0, -1);
        return x.trimEnd() + "…";
      };
      const widths = hw ? [44, 128, 344, 204] : [48, 150, 522];
      const unitHead = `${unitMode() === "lesson" ? "" : (unitWord().trim() || "Unit") + (cal().mode === "number" ? "" : " · ")}${cal().mode === "number" ? "" : "Date"}`;
      const rows = [["#", fit(unitHead, widths[1]), fit(`Class calendar — what we do${of > 1 ? ` (${n}/${of})` : ""}`, widths[2])].concat(hw ? [fit("Homework", widths[3])] : [])]
        .concat(part.map((l) => [String(l.n),
          fit([unitMode() !== "lesson" ? unitOf(l) : "", parse(dateOf(l)) ? dayLabel(l) : ""].filter(Boolean).join(" · "), widths[1]),
          fit([l.title, ctx.opts.calendar.goals ? one(l.goals) : ""].filter(Boolean).join(" — "), widths[2])].concat(hw ? [fit(one(l.homework), widths[3])] : [])));
      const at = cur - from;
      b.table(page, 0, 0, widths, rows, at >= 0 && at < part.length ? at + 1 : -1, Math.min(405, (part.length + 1) * (405 / (rows0 + 1))), fs, (HILITES[ctx.opts.calendar.highlight] || HILITES.amber).hex, part.map((l) => !!l.thick));
    },
  };
  /** Reads the course's current seating chart + roster straight from storage, so every rebuild is up to date. */
  async function loadSeating() {
    try {
      const [sd, rd] = await Promise.all([storage.loadFile(`seating-${CM.courseId}.json`), storage.loadFile(`roster-${CM.courseId}.json`)]);
      if (!sd) return null;
      const keys = Object.keys(sd.active || {}).filter((k) => sd.active[k]);
      if (!keys.length) return null;
      return { keys, seats: sd.seats || {}, groups: sd.groups || {}, students: (rd && rd.students) || [] };
    } catch (e) { return null; }
  }
  const hsl = (h, sat, l) => { sat /= 100; l /= 100; const a = sat * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; };
  const seatingSlide = (withGroups) => function (b, page, ctx) {
    const S = ctx.seating; if (!S) return false;
    if (withGroups && !S.keys.some((k) => S.groups[k])) return false; // no groups set up: skip this slide
    const pos = S.keys.map((k) => k.split("-").map(Number)), r0 = Math.min(...pos.map((p) => p[0])), r1 = Math.max(...pos.map((p) => p[0])), c0 = Math.min(...pos.map((p) => p[1])), c1 = Math.max(...pos.map((p) => p[1]));
    const rows = r1 - r0 + 1, cols = c1 - c0 + 1, AW = 660, AH = withGroups ? 290 : 310, cw = Math.min(110, AW / cols), ch = Math.min(60, AH / rows);
    const ox = 30 + (AW - cw * cols) / 2, oy = (withGroups ? 76 : 68) + (AH - ch * rows) / 2, size = Math.max(7, Math.min(13, Math.floor(cw / 7.5)));
    const byId = new Map(S.students.map((st) => [st.id, st]));
    b.text(page, 40, 14, 640, 40, withGroups ? "Seating chart — groups" : "Seating chart", { size: 28, bold: true, font: HEAD, color: PAL.dark });
    if (ctx.lesson) b.text(page, 360, 22, 320, 28, lessonLabel(ctx.lesson), { size: 13, color: PAL.soft, align: "END" });
    S.keys.forEach((k, i) => {
      const [r, c] = k.split("-").map(Number), st = byId.get(S.seats[k]), g = S.groups[k];
      const full = st ? String(st.name || "") : "", nm = st ? (ctx.opts.seating.names === "first" ? full.split(/\s+/)[0] : clip(full, 20)) : "";
      b.desk(page, ox + (c1 - c) * cw + 2, oy + (r1 - r) * ch + 2, // turned 180° so it reads from the students' side of the room
         cw - 4, ch - 4, withGroups && g ? hsl(Math.round((g * 137.508) % 360), 70, 78) : PAL.white, nm, size, false);
    });
    if (withGroups) {
      const gs = [...new Set(S.keys.map((k) => S.groups[k]).filter(Boolean))].sort((a, z) => a - z);
      gs.forEach((g, i) => b.desk(page, 40 + i * 62, 52, 56, 18, hsl(Math.round((g * 137.508) % 360), 70, 78), `Group ${g}`, 9, true));
    }
  };
  SLIDE_TYPES.seating = seatingSlide(false);
  SLIDE_TYPES.seatingGroups = seatingSlide(true);
  const isQr = (type) => /^qr:/.test(type);
  /** The draw function of a slide type (QR slides come from classmaterial-qr.js). */
  const typeFn = (type) => (isQr(type) ? (b, page, ctx) => (CMX.qrDraw ? CMX.qrDraw(b, page, ctx, type.slice(3)) : false) : SLIDE_TYPES[type]);
  const typeLabel = (type, opts) => (/#\d+$/.test(type) ? `${TYPE_LABELS[type.split("#")[0]] || type} (${type.split("#")[1]})` : isQr(type) ? (CMX.qrLabel ? CMX.qrLabel(opts && opts.qr && opts.qr[type.slice(3)]) : "QR code") : TYPE_LABELS[type]);
  const TYPE_LABELS = { title: "Cover slide", goals: "Today’s goals", seating: "Seating chart", seatingGroups: "Seating chart — groups", calendar: "Class calendar" };
  const HILITES = { amber: { label: "Style default", get hex() { return PAL.amber; } }, green: { label: "Green", hex: "#bfe3bd" }, blue: { label: "Blue", hex: "#b9d7f2" }, pink: { label: "Pink", hex: "#f6c6d8" } };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const defaultOpts = () => ({
    order: ["title", "goals", "seating", "seatingGroups", "calendar"].map((t) => ({ type: t, on: true })),
    style: "classic", fonts: "brand",
    title: { variant: "week", showCourse: true, showLesson: true, subtitle: "" },
    goals: { materials: true, homework: true },
    seating: { names: "full" },
    calendar: { goals: true, homework: false, highlight: "amber", fit: "scroll", rows: 12 },
    qr: {}, // QR slides: { [id]: { ref, bg, example, fileId, sig } } (classmaterial-qr.js)
  });
  /** Options saved with a slideshow, filled in with defaults for anything missing (so adding options later is safe). */
  function getOpts(it) {
    const d = defaultOpts(), o = (it && it.source && it.source.options) || {}, out = clone(d);
    ["title", "goals", "seating", "calendar"].forEach((k) => Object.assign(out[k], o[k] || {}));
    if (STYLES[o.style]) out.style = o.style; if (FONT_SETS[o.fonts]) out.fonts = o.fonts;
    out.qr = clone(o.qr || {});
    if (Array.isArray(o.order)) { const seen = new Set(); out.order = o.order.filter((x) => (TYPE_LABELS[x.type] || (isQr(x.type) && out.qr[x.type.slice(3)])) && !seen.has(x.type) && seen.add(x.type)); d.order.forEach((x) => { if (!seen.has(x.type)) out.order.push(x); }); }
    return out;
  }
  const bgFor = (type, opts) => (type === "title" ? coverOf(opts).bg : isQr(type) ? ((opts.qr[type.slice(3)] || {}).bg || PAL.cream) : PAL.cream);
  const decoFor = (type) => DECO && type !== "title" && type !== "calendar" && !isQr(type); // the thin accent bar on top

  /** (Re)builds GGO's slides in a slideshow — and only those. Slides made in Google Slides are never touched.
   *  Each GGO slide already in the deck is rebuilt where it is now (wherever it was moved to in Slides); a slide
   *  switched on for the first time goes where its "Put it" choice says (by default after the GGO slide before it
   *  in Setup's list, or at the start); a slide switched off is removed. A brand-new slideshow's blank starter slide
   *  is replaced. Slides after an added or removed one simply move up or down by one. */
  async function buildBasic(it, opts) {
    opts = opts || getOpts(it);
    try { if (await syncAttendance()) await CM.save(); } catch (e) {}
    const pres = await G.call(`${SLIDES}${it.fileId}?fields=slides.objectId`);
    const deck0 = (pres.slides || []).map((s) => s.objectId);
    const fresh = !(it.source && it.source.template === "basic"); // a new slideshow: its blank starter slide goes
    const oldBy = {}; Object.entries((it.source && it.source.byType) || {}).forEach(([k, v]) => { if (v && deck0.includes(v)) oldBy[k] = v; });
    const ctx = { title: it.title, course: CMX.courseTitle(), lesson: lessonOfItem(it), seating: await loadSeating(), opts };
    let warn = "";
    const wantsImage = opts.order.some((x) => x.on && x.type === "title") && (opts.title.variant === "textbook" || coverOf(opts).needsPicture) && CM.textbook;
    const qrIds = opts.order.filter((x) => x.on && isQr(x.type)).map((x) => x.type.slice(3));
    const qrJob = qrIds.length && CMX.qrPrepare ? await CMX.qrPrepare(it, opts, qrIds) : null; // QR pictures made + shared for the build
    if (qrJob) ctx.qr = qrJob.map;
    let byType = {};
    /** The requests for the whole build (made twice if the cover picture can't be shared). */
    const plan = () => {
      applyStyle(opts); // palette + fonts for everything built below (sync from here to the request)
      const b = Builder(), deck = deck0.slice(), by = {}, on = opts.order.filter((x) => x.on);
      const del = (id) => { const k = deck.indexOf(id); if (k >= 0) { b.r.push({ deleteObject: { objectId: id } }); deck.splice(k, 1); } };
      if (fresh) deck0.forEach(del);
      on.forEach((x, n) => {
        const type = x.type, old = oldBy[type];
        let at;
        if (old) at = deck.indexOf(old); // rebuilt where it is now
        else if (x.at === "start") at = 0;
        else if (x.at === "end") at = deck.length;
        else if (x.at && x.at.startsWith("after:") && deck.includes(x.at.slice(6))) at = deck.indexOf(x.at.slice(6)) + 1;
        else { // after the GGO slide before it in Setup's list, or before the next one, or at the start
          let k = -1; for (let m = n - 1; m >= 0 && k < 0; m--) { const id = by[on[m].type] || oldBy[on[m].type]; if (id && deck.includes(id)) k = deck.indexOf(id) + 1; }
          if (k < 0) for (let m = n + 1; m < on.length && k < 0; m++) { const id = oldBy[on[m].type]; if (id && deck.includes(id)) k = deck.indexOf(id); }
          at = k < 0 ? 0 : k;
        }
        const probe = Builder(), pids = [], np = pagesOf(type, ctx);
        let empty = false;
        for (let pg = 0; pg < np && !empty; pg++) { // the calendar split over several slides: they go one after another
          const pid = sid("p"); probe.slide(pid, at + pg, bgFor(type, opts));
          if (decoFor(type)) probe.rect(pid, 0, 0, 720, 5, PAL.accent);
          ctx.page = pg; if (typeFn(type)(probe, pid, ctx) === false) empty = true; else pids.push(pid);
        }
        ctx.page = 0;
        const oldExtra = extraKeys(oldBy, type).map((k) => oldBy[k]);
        if (empty) { if (old) del(old); oldExtra.forEach(del); return; } // nothing to show (e.g. no lesson): its old slides go
        b.r.push(...probe.r); deck.splice(at, 0, ...pids); by[type] = pids[0]; pids.slice(1).forEach((id, k) => { by[`${type}#${k + 2}`] = id; });
        if (old) del(old); oldExtra.forEach(del);
      });
      Object.entries(oldBy).forEach(([type, id]) => { if (!on.some((x) => x.type === type.split("#")[0])) del(id); }); // switched off
      return { b, by };
    };
    try {
      const send = (reqs) => (reqs.length ? G.call(`${SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: reqs } }) : null);
      if (wantsImage) {
        ctx.image = { url: `https://drive.google.com/uc?export=download&id=${CM.textbook.fileId}`, w: CM.textbook.w || 3, h: CM.textbook.h || 4 };
        await withSharedImage(CM.textbook, async (ok, msg) => {
          if (!ok) { warn = msg; ctx.image = null; } // the same slides without the picture
          const { b, by } = plan(); byType = by; return send(b.r);
        });
      } else { const { b, by } = plan(); byType = by; await send(b.r); }
    } finally { if (qrJob) await qrJob.done(); }
    if (qrJob) qrJob.commit();
    warn = [warn, qrJob && qrJob.warn].filter(Boolean).join(" ");
    if (warn) CMX.say(warn);
    opts.order.forEach((x) => { delete x.at; }); // a "Put it" choice is used once; after that the slide stays where it is
    it.source = { template: "basic", slideIds: Object.values(byType), byType, options: opts };
    it.updatedAt = new Date().toISOString();
    await CM.save();
  }

  /** Rebuilds just one generated slide (e.g. the seating chart) in place, leaving everything else alone. */
  async function refreshType(it, type) {
    const old = it.source && it.source.byType && it.source.byType[type]; if (!old) return false;
    const pres = await G.call(`${SLIDES}${it.fileId}?fields=slides.objectId`);
    const ids = (pres.slides || []).map((x) => x.objectId), at = ids.indexOf(old);
    if (at < 0) return false; // the teacher deleted it — leave the deck alone
    const ctx = { title: it.title, course: CMX.courseTitle(), lesson: lessonOfItem(it), seating: isQr(type) ? null : await loadSeating(), opts: getOpts(it) };
    const qrJob = isQr(type) && CMX.qrPrepare ? await CMX.qrPrepare(it, ctx.opts, [type.slice(3)]) : null;
    if (qrJob) ctx.qr = qrJob.map;
    let pid;
    try {
      applyStyle(ctx.opts); const b = Builder(), pids = [], np = pagesOf(type, ctx);
      for (let pg = 0; pg < np; pg++) {
        const p2 = sid("p"); b.slide(p2, at + pg, bgFor(type, ctx.opts)); if (decoFor(type)) b.rect(p2, 0, 0, 720, 5, PAL.accent);
        ctx.page = pg; if (typeFn(type)(b, p2, ctx) === false) return false; pids.push(p2);
      }
      pid = pids[0];
      const oldExtra = extraKeys(it.source.byType, type);
      b.r.push({ deleteObject: { objectId: old } });
      oldExtra.forEach((k) => { if (ids.includes(it.source.byType[k])) b.r.push({ deleteObject: { objectId: it.source.byType[k] } }); });
      await G.call(`${SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: b.r } });
      const gone = new Set([old, ...oldExtra.map((k) => it.source.byType[k])]);
      oldExtra.forEach((k) => delete it.source.byType[k]);
      pids.slice(1).forEach((id, k) => { it.source.byType[`${type}#${k + 2}`] = id; });
      it.source.slideIds = it.source.slideIds.filter((x) => !gone.has(x) || x === old).concat(pids.slice(1));
    } finally { if (qrJob) await qrJob.done(); }
    if (qrJob) { qrJob.commit(); it.source.options = ctx.opts; if (qrJob.warn) CMX.say(qrJob.warn); }
    it.source.byType[type] = pid; it.source.slideIds = it.source.slideIds.map((x) => (x === old ? pid : x));
    await CM.save(); return true;
  }
  /** Present: refresh the seating chart first so it matches today's real chart, then start the slideshow. */
  async function present(it) {
    const w = window.open("", "_blank"); // opened inside the click so the browser allows it
    const url = `https://docs.google.com/presentation/d/${it.fileId}/present`;
    try {
      const bt = (it.source && it.source.byType) || {};
      if (bt.seating || bt.seatingGroups || bt.calendar) { CMX.say("Refreshing seating and calendar…"); try { if (await syncAttendance()) await CM.save(); } catch (e) {} for (const t of ["seating", "seatingGroups", "calendar"]) if (bt[t]) await refreshType(it, t); CMX.say(""); }
    }
    catch (e) { CMX.say("Couldn't refresh the seating chart (" + e.message + ") — presenting as it was."); }
    if (CMX.refreshQr) { try { await CMX.refreshQr(it); } catch (e) { CMX.say("Couldn't refresh the QR slide (" + e.message + ") — presenting as it was."); } }
    if (w) w.location = url; else window.open(url, "_blank");
  }

  // ---------- picture library (a folder in your Google Drive) + the course's textbook picture ----------
  const IMG_FOLDER = "Images";
  const imgFolder = async () => G.folder(IMG_FOLDER, await G.folder("GradingGrid Class Material"));
  const Pics = {
    cache: new Map(),
    async list() {
      const f = await imgFolder();
      const q = `'${f}' in parents and trashed=false and mimeType contains 'image/'`;
      const r = await G.api(`/files?q=${encodeURIComponent(q)}&fields=files(id,name,appProperties)&orderBy=name&pageSize=100`);
      return r.files || [];
    },
    async url(id) { // thumbnail as a blob, fetched with the token (the file itself stays private)
      if (this.cache.has(id)) return this.cache.get(id);
      const res = await G.authed(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`); if (!res.ok) throw new Error("Couldn't load a picture.");
      const u = URL.createObjectURL(await res.blob()); this.cache.set(id, u); return u;
    },
    async upload(file) {
      if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.type)) throw new Error("Please choose a PNG, JPG, GIF or WebP picture.");
      if (file.size > 8 * 1024 * 1024) throw new Error("That picture is over 8 MB. Please use a smaller one.");
      const dim = await new Promise((ok) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { ok({ w: i.naturalWidth, h: i.naturalHeight }); URL.revokeObjectURL(u); }; i.onerror = () => ok({ w: 3, h: 4 }); i.src = u; });
      const parent = await imgFolder(), bd = "ggo" + Date.now();
      const meta = JSON.stringify({ name: file.name, parents: [parent], appProperties: { w: String(dim.w), h: String(dim.h) } });
      const body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: ${file.type}\r\n\r\n`, file, `\r\n--${bd}--`]);
      const res = await G.authed("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,appProperties", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${bd}` }, body });
      if (!res.ok) throw new Error(`Upload failed (${res.status}).`);
      return res.json();
    },
    async remove(id) { await G.api(`/files/${id}`, { method: "PATCH", body: { trashed: true } }); this.cache.delete(id); },
  };
  /** Grid of the library's pictures. onPick(file) is called when one is chosen. */
  function imageGrid(host, onPick) {
    host.innerHTML = "";
    const bar = mk("div", "cm-row"), note = mk("span", "result", ""), grid = mk("div"); grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px";
    const up = mk("input"); up.type = "file"; up.accept = "image/png,image/jpeg,image/gif,image/webp"; up.style.display = "none";
    const say = (t, bad) => { note.textContent = t || ""; note.style.color = bad ? "#b3261e" : ""; };
    const load = async () => {
      say("Loading pictures…"); grid.innerHTML = "";
      try {
        const files = await Pics.list(); say(files.length ? "" : "No pictures yet. Upload a textbook cover to get started.");
        files.forEach((f) => {
          const card = mk("div"); card.style.cssText = "border:1.5px solid var(--line);border-radius:8px;padding:6px;text-align:center;background:var(--card)";
          if (CM.textbook && CM.textbook.fileId === f.id) card.style.borderColor = "var(--green)";
          const im = mk("img"); im.style.cssText = "width:100%;height:120px;object-fit:contain;background:var(--paper);border-radius:4px"; im.alt = f.name; Pics.url(f.id).then((u) => { im.src = u; }, () => {});
          card.append(im, mk("div", "cm-meta", f.name));
          const row = mk("div"); row.style.cssText = "display:flex;gap:4px;justify-content:center;margin-top:4px";
          row.append(btn(CM.textbook && CM.textbook.fileId === f.id ? "✓ In use" : "Use for this course", "btn btn-small " + (CM.textbook && CM.textbook.fileId === f.id ? "btn-primary" : "btn-ghost"), async () => {
            CM.textbook = { fileId: f.id, name: f.name, w: Number((f.appProperties || {}).w) || 3, h: Number((f.appProperties || {}).h) || 4 };
            await CM.save(); if (onPick) onPick(CM.textbook); load();
          }), btn("🗑", "btn btn-ghost btn-small", async () => {
            if (!confirm(`Move "${f.name}" to the Google Drive trash?`)) return;
            try { await Pics.remove(f.id); if (CM.textbook && CM.textbook.fileId === f.id) { CM.textbook = null; await CM.save(); } load(); } catch (e) { say(e.message, true); }
          }));
          card.appendChild(row); grid.appendChild(card);
        });
      } catch (e) { say(e.message, true); }
    };
    bar.append(btn("⬆ Upload a picture", "btn btn-primary btn-small", () => up.click()), up, note);
    up.addEventListener("change", async () => { const f = up.files[0]; up.value = ""; if (!f) return; say("Uploading…"); try { await Pics.upload(f); await load(); } catch (e) { say(e.message, true); } });
    host.append(bar, grid);
    if (G.connected()) load(); else { say(""); bar.appendChild(btn("Show my pictures", "btn btn-ghost btn-small", () => load())); }
  }
  CMX.views.images = { label: "Pictures", render(host) {
    host.appendChild(mk("p", "hint", `Pictures live in your Google Drive (GradingGrid Class Material › ${IMG_FOLDER}). Choose one as this course’s textbook picture for the “Textbook picture” cover.`));
    const cur = mk("p", "", CM.textbook ? `Textbook picture for this course: ${CM.textbook.name}` : "No textbook picture chosen for this course yet."); cur.style.fontWeight = "600"; host.appendChild(cur);
    const g = mk("div"); host.appendChild(g); imageGrid(g, (t) => { cur.textContent = `Textbook picture for this course: ${t.name}`; });
  } };

  /** Lets Google's servers fetch the picture for a few seconds (Slides can only pull public URLs), then locks it again. */
  async function withSharedImage(image, fn) {
    let shared = false;
    try { await G.call(`https://www.googleapis.com/drive/v3/files/${image.fileId}/permissions`, { method: "POST", body: { role: "reader", type: "anyone" } }); shared = true; }
    catch (e) { return fn(false, "Your Google account doesn’t allow the textbook picture to be placed (link sharing is blocked). The slide was made without it."); }
    try { return await fn(true); }
    finally { try { await G.call(`https://www.googleapis.com/drive/v3/files/${image.fileId}/permissions/anyoneWithLink`, { method: "DELETE" }); } catch (e) {} }
  }

  // ---------- creating + linking ----------
  function modal(title, fields, okLabel, onOk) {
    const ov = mk("div"); ov.id = "cm-modal"; const box = mk("div"); ov.appendChild(box); box.appendChild(mk("h3", "", title));
    const els = {};
    fields.forEach((f) => {
      const l = mk("label", "", f.label); let el;
      if (f.options) { el = mk("select"); f.options.forEach(([v, t]) => { const o = mk("option", "", t); o.value = v; el.appendChild(o); }); } else { el = mk("input"); }
      el.value = f.value || ""; l.appendChild(el); box.appendChild(l); els[f.key] = el;
    });
    const acts = mk("div"); acts.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const close = () => ov.remove();
    acts.append(btn("Cancel", "btn btn-ghost", close), btn(okLabel, "btn btn-primary", () => { const v = {}; Object.keys(els).forEach((k) => { v[k] = els[k].value; }); close(); onOk(v); }));
    box.appendChild(acts); document.body.appendChild(ov); const first = box.querySelector("input,select"); if (first) first.focus();
  }
  /** A slideshow's lesson: only while slideshows are linked with the Lesson calendar (the tie is kept when unlinked). */
  const lessonOfItem = (it) => (it && it.lessonId && cal().slideLink ? lessonById(it.lessonId) || null : null);
  /** The first lesson with no slideshow yet (a new slideshow's lesson by default). */
  const nextFreeLesson = () => { const used = new Set(CM.items.filter((x) => x.kind === "slides" && x.lessonId).map((x) => x.lessonId)); const l = cal().lessons.find((x) => !used.has(x.id)); return l ? l.id : ""; };
  const lessonOptions = () => [["", "No lesson"], ...cal().lessons.map((l) => [l.id, `${lessonLabel(l)}${l.title ? " — " + l.title : ""}`])];

  // ---------- the big slideshow setup window (new slideshow, or "Setup…" on an existing Basic one) ----------
  const COVER_PREVIEW = {
    // tiny CSS pictures of each cover: [bg, [x%, y%, w%, h%, color]...]
    classic: ["#2f5233", [[0, 74, 100, 26, "#223d26"], [8, 28, 70, 12, "#f6f5f1"], [8, 46, 40, 5, "#e6d9a8"]]],
    band: ["#f6f5f1", [[0, 0, 100, 23, "#2f5233"], [8, 38, 70, 12, "#2f5233"], [8, 60, 22, 3, "#e0a526"]]],
    centered: ["#223d26", [[15, 30, 70, 12, "#f6f5f1"], [40, 52, 20, 3, "#e0a526"], [30, 78, 40, 6, "#f6f5f1"]]],
    textbook: ["#f6f5f1", [[8, 35, 45, 11, "#2f5233"], [8, 58, 18, 3, "#e0a526"], [62, 0, 38, 100, "#e9e4d3"], [70, 16, 22, 68, "#2f5233"]]],
    modernPicture: ["#f6f6f3", [[8, 14, 16, 3, "#ff5a36"], [8, 30, 40, 12, "#14161a"], [8, 62, 12, 3, "#ff5a36"], [66, 0, 34, 100, "#2b3a55"]]],
    modernDark: ["#14161a", [[8, 14, 16, 3, "#ff5a36"], [8, 30, 40, 12, "#f6f6f3"], [8, 62, 12, 3, "#ff5a36"], [66, 0, 34, 100, "#4a5a7a"]]],
    modernType: ["#f6f6f3", [[8, 14, 16, 3, "#ff5a36"], [8, 28, 80, 16, "#14161a"], [8, 50, 50, 16, "#14161a"], [0, 88, 100, 12, "#14161a"]]],
    week: ["#f7f4ec", [[4, 7, 16, 6, "#2b2a28"], [16, 18, 26, 17, "#2b2a28"], [4, 40, 50, 1, "#9a958a"], [20, 44, 18, 4, "#6b6560"], [4, 52, 50, 1, "#9a958a"], [4, 70, 38, 10, "#2b2a28"], [58, 0, 42, 100, "#7fa3a6"]]],
    sidebar: ["#f6f5f1", [[0, 0, 28, 100, "#2f5233"], [6, 30, 16, 24, "#f6f5f1"], [36, 32, 54, 11, "#2f5233"], [36, 55, 30, 4, "#8a8472"]]],
  };
  const css2 = mk("style");
  css2.textContent = `
#cm-setup { position:fixed; inset:0; z-index:20003; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; padding:2vh 2vw; }
#cm-setup .cs-win { background:var(--card,#fff); color:var(--ink,#222); width:min(1320px,97vw); height:min(900px,95vh); border-radius:12px; border:2px solid var(--green); box-shadow:0 16px 50px rgba(0,0,0,.55); display:grid; grid-template-rows:auto 1fr auto; overflow:hidden; }
#cm-setup .cs-head { padding:14px 20px; border-bottom:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; }
#cm-setup .cs-head h2 { margin:0; font-family:var(--font-heading); }
#cm-setup .cs-body { display:grid; grid-template-columns:minmax(300px,400px) minmax(0,1fr); min-height:0; }
#cm-setup .cs-left { border-right:1px solid var(--line); padding:14px 16px; overflow-y:auto; overflow-x:hidden; grid-template-columns:minmax(0,1fr); display:grid; gap:10px; align-content:start; }
#cm-setup .cs-right { padding:16px 20px; overflow:auto; }
#cm-setup label.f { display:flex; flex-direction:column; gap:3px; font-size:.82rem; }
#cm-setup label.f > input, #cm-setup label.f > select { width:100%; min-width:0; box-sizing:border-box; text-overflow:ellipsis; }
#cm-setup input[type=text], #cm-setup select { font:inherit; padding:7px 8px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); }
#cm-setup .cs-h { font-size:.74rem; text-transform:uppercase; letter-spacing:.07em; color:var(--ink-soft,#777); margin:6px 0 0; }
#cm-setup .cs-slide { display:flex; align-items:center; gap:8px; padding:8px 10px; border:1.5px solid var(--line); border-radius:8px; cursor:pointer; }
#cm-setup .cs-slide.sel { border-color:var(--green); background:color-mix(in srgb, var(--green) 10%, transparent); }
#cm-setup .cs-slide .nm { flex:1; font-weight:600; }
#cm-setup .cs-slide.off .nm { opacity:.5; text-decoration:line-through; }
#cm-setup .cs-qrform { width:100%; text-align:left; font:inherit; background:none; color:inherit; margin:0 0 6px; border-style:dashed; }
#cm-setup .cs-qrform .nm { font-weight:500; }
#cm-setup .cs-qrform.added { border-style:solid; opacity:.75; }
#cm-setup .cs-qrplus { font-weight:700; width:1.2em; text-align:center; color:var(--green); }
/* the editor in its own window */
body.cs-popwin { margin:0; background:var(--paper); }
body.cs-popwin #cm-setup { position:static; inset:auto; padding:0; background:none; display:block; height:100vh; }
body.cs-popwin #cm-setup .cs-win { width:100vw; height:100vh; border:0; border-radius:0; box-shadow:none; }
/* the deck: every slide of the slideshow, GGO's marked */
#cm-setup .cs-deck { display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:12px; }
#cm-setup .cs-dk { border:1.5px solid var(--line); border-radius:8px; padding:6px; display:flex; flex-direction:column; gap:4px; font-size:.82rem; }
#cm-setup .cs-dk.ggo { border-color:var(--green); background:color-mix(in srgb, var(--green) 7%, transparent); }
#cm-setup .cs-dk.ggo.sel { box-shadow:0 0 0 2px var(--green); }
#cm-setup .cs-dk .th { aspect-ratio:16 / 9; background:var(--paper); border-radius:4px; overflow:hidden; display:flex; align-items:center; justify-content:center; color:var(--ink-soft,#888); font-size:.75rem; }
#cm-setup .cs-dk .th img { width:100%; height:100%; object-fit:cover; }
#cm-setup .cs-dk .who { font-weight:700; } #cm-setup .cs-dk.mine .who { font-weight:400; color:var(--ink-soft,#777); }
#cm-setup .cs-dk .acts { display:flex; gap:4px; flex-wrap:wrap; }
#cm-setup .cs-where { border:1px solid var(--line); border-radius:8px; padding:10px 12px; margin:0 0 14px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
#cm-setup .cs-where b { margin-right:4px; }
#cm-setup .cs-covers { display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:12px; margin:8px 0 14px; }
#cm-setup .cs-cover { border:2px solid var(--line); border-radius:8px; padding:6px; cursor:pointer; text-align:center; font-size:.85rem; background:transparent; color:inherit; font:inherit; }
#cm-setup .cs-cover.sel { border-color:var(--green); box-shadow:0 0 0 2px color-mix(in srgb, var(--green) 30%, transparent); }
#cm-setup .cs-thumb { position:relative; width:100%; aspect-ratio:16/9; border-radius:4px; overflow:hidden; border:1px solid rgba(0,0,0,.15); margin-bottom:5px; }
#cm-setup .cs-thumb i { position:absolute; display:block; border-radius:1px; }
#cm-setup .cs-foot { padding:12px 20px; border-top:1px solid var(--line); display:flex; gap:10px; justify-content:flex-end; align-items:center; }
#cm-setup .cs-opt { display:flex; gap:8px; align-items:center; margin:6px 0; }
@media (max-width:760px){ #cm-setup .cs-body { grid-template-columns:1fr; } #cm-setup .cs-left { border-right:0; border-bottom:1px solid var(--line); max-height:42vh; } }
`;
  document.head.appendChild(css2);

  function setupDialog(it) {
    sortLessons();
    if (it && CMX.qrMigrate) CMX.qrMigrate(it); // QR slides made before they were part of Setup
    const wasBasic = !!(it && it.source && it.source.template === "basic");
    const O = it ? getOpts(it) : CM.slideDefaults ? getOpts({ source: { options: CM.slideDefaults } }) : defaultOpts(); // a new one starts from this course's defaults
    if (it && !wasBasic) O.order.forEach((x) => { x.on = false; }); // a blank slideshow: nothing is added until you tick it (your own slides are kept)
    const st = { name: it ? it.title : `${CMX.courseTitle()} – Slideshow`, lesson: it ? it.lessonId || "" : cal().slideLink ? nextFreeLesson() : "", tpl: "basic", sel: "title" };
    const ov = mk("div"); ov.id = "cm-setup";
    const win = mk("div", "cs-win"); ov.appendChild(win);
    // its own browser window (over the page if pop-ups are blocked)
    let pop = null;
    try { pop = window.open("", "ggo-slide-editor", `width=${Math.min(1440, screen.availWidth - 40)},height=${Math.min(960, screen.availHeight - 40)},resizable=yes,scrollbars=yes`); } catch (e) { pop = null; }
    let mount = document.body;
    if (pop && pop.document) {
      const d = pop.document;
      d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><title>Slideshow editor</title></head><body class="cs-popwin"></body></html>'); d.close();
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => d.head.appendChild(d.importNode(n, true)));
      ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) d.documentElement.setAttribute(a, v); });
      d.title = it ? `Slideshow editor — ${it.title}` : "New slideshow";
      mount = d.body;
    }
    const close = () => { ov.remove(); if (pop && !pop.closed) pop.close(); };
    const ask = (q) => (pop && !pop.closed ? pop.confirm(q) : confirm(q));
    // the slideshow as it is in Google Slides: [{ id, type (GGO's) or null (yours) }] — loaded on demand
    let deck = null, deckMsg = "";
    const ggoType = (id) => { const by = (it && it.source && it.source.byType) || {}; return Object.keys(by).find((k) => by[k] === id) || null; };
    async function loadDeck() {
      if (!it) return;
      deckMsg = "Loading the slideshow…"; drawRight();
      try {
        await G.connect();
        const pres = await G.call(`${SLIDES}${it.fileId}?fields=slides.objectId`);
        deck = (pres.slides || []).map((x) => ({ id: x.objectId, type: ggoType(x.objectId), thumb: null }));
        deckMsg = "";
      } catch (e) { deckMsg = e.message; }
      drawLeft(); drawRight();
      for (const d of deck || []) { // pictures of the slides, one by one
        try { const t = await G.call(`${SLIDES}${it.fileId}/pages/${d.id}/thumbnail?thumbnailProperties.thumbnailSize=SMALL`); d.thumb = t.contentUrl; const im = ov.querySelector(`[data-th="${d.id}"]`); if (im) { im.innerHTML = ""; const i = mk("img"); i.src = d.thumb; i.alt = ""; im.appendChild(i); } } catch (e) { break; }
      }
    }
    /** Moves one of GGO's slides one place up (-1) or down (+1) in the slideshow (only that slide moves). */
    async function moveSlide(id, dir) {
      const k = deck.findIndex((d) => d.id === id), j = k + dir; if (k < 0 || j < 0 || j >= deck.length) return;
      const t = ggoType(id), by = (it.source && it.source.byType) || {};
      const group = t && !t.includes("#") ? [id, ...extraKeys(by, t).sort((a, b2) => parseInt(a.split("#")[1], 10) - parseInt(b2.split("#")[1], 10)).map((x) => by[x]).filter((x) => deck.some((d) => d.id === x))] : [id];
      if (group.length > 1) { // the calendar's slides move together
        const nb = deck[dir < 0 ? k - 1 : k + group.length]; if (!nb) return; // the slide it jumps over
        const rest = deck.filter((d) => !group.includes(d.id)), k2 = rest.findIndex((d) => d.id === nb.id);
        const ins = dir < 0 ? k2 : k2 + 1;
        // the API counts the position in the slideshow as it is before the move
        await G.call(`${SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: [{ updateSlidesPosition: { slideObjectIds: group, insertionIndex: dir < 0 ? k - 1 : k + group.length + 1 } }] } });
        const moved = deck.filter((d) => group.includes(d.id)); rest.splice(ins, 0, ...moved); deck = rest; drawRight(); return;
      }
      await G.call(`${SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: [{ updateSlidesPosition: { slideObjectIds: [id], insertionIndex: dir < 0 ? j : j + 1 } }] } });
      const [d] = deck.splice(k, 1); deck.splice(j, 0, d);
      drawRight();
    }
    const deckLabel = (d, n) => (d.type ? `${n + 1}. ${typeLabel(d.type, O)}` : `${n + 1}. Your slide`);
    const head = mk("div", "cs-head"); head.append(mk("h2", "", it ? `Slideshow editor — ${it.title}` : "New slideshow"), btn("✕", "btn btn-ghost btn-small", close)); win.appendChild(head);
    const body = mk("div", "cs-body"); win.appendChild(body);
    const left = mk("div", "cs-left"), right = mk("div", "cs-right"); body.append(left, right);
    const foot = mk("div", "cs-foot"); win.appendChild(foot);

    const f = (label, el) => { const l = mk("label", "f", label); l.appendChild(el); return l; };
    const opt = (v, t) => Object.assign(mk("option"), { value: v, textContent: t });
    const check = (label, obj, key, on) => { const l = mk("label", "cs-opt"); const c = mk("input"); c.type = "checkbox"; c.checked = !!obj[key]; c.addEventListener("change", () => { obj[key] = c.checked; if (on) on(); }); l.append(c, " " + label); return l; };

    function drawLeft() {
      left.innerHTML = "";
      const nm = mk("input"); nm.type = "text"; nm.value = st.name; nm.addEventListener("input", () => { st.name = nm.value; });
      left.appendChild(f("Name", nm));
      if (cal().slideLink) { // linked with the Lesson calendar: each lesson's slideshow — or a unique one, for no lesson
        const ls = mk("select"); lessonOptions().forEach(([v, t]) => ls.appendChild(opt(v, v ? t : "— A unique slideshow (no lesson: a make-up class, a special event…) —"))); ls.value = st.lesson; ls.addEventListener("change", () => { st.lesson = ls.value; drawRight(); });
        left.appendChild(f("For which lesson?", ls));
      }
      if (!it) {
        const tp = mk("select"); tp.append(opt("basic", "Basic (set up slides below)"), opt("blank", "Blank (empty slideshow)")); tp.value = st.tpl;
        tp.addEventListener("change", () => { st.tpl = tp.value; draw(); }); left.appendChild(f("Start from", tp));
      }
      if (st.tpl !== "basic") return;
      left.appendChild(mk("p", "hint cs-split", "GGO makes and keeps up to date the cover and the slides tied to your schedule and scores (goals, seating, calendar, QR forms). Your lesson content goes on your own slides in Google Slides — GGO never changes them."));
      const sty = mk("select"); Object.entries(STYLES).forEach(([k, v]) => sty.appendChild(opt(k, v.label))); sty.value = O.style;
      sty.addEventListener("change", () => { O.style = sty.value; if (!coverSet(O)[O.title.variant]) O.title.variant = Object.keys(coverSet(O))[0]; draw(); });
      left.appendChild(f("Style", sty));
      if (O.style === "modern") {
        const fo = mk("select"); Object.entries(FONT_SETS).forEach(([k, v]) => fo.appendChild(opt(k, v.label))); fo.value = O.fonts; fo.addEventListener("change", () => { O.fonts = fo.value; });
        left.appendChild(f("Fonts (headings + text)", fo));
        left.appendChild(mk("p", "hint", "Candela Deck and Graphik show only if Google Slides has them for your account; otherwise Slides substitutes Arial. “Lora + Inter” always works."));
      }
      if (it) {
        const dk = mk("div", `cs-slide${st.sel === "__deck" ? " sel" : ""}`);
        dk.append(mk("span", "nm", deck ? `🗂 The whole slideshow (${deck.length} slides, ${deck.filter((d) => d.type).length} by GGO)` : "🗂 The whole slideshow"));
        dk.addEventListener("click", () => { st.sel = "__deck"; drawLeft(); if (!deck) loadDeck(); else drawRight(); });
        left.appendChild(dk);
      }
      left.appendChild(mk("div", "cs-h", "GGO's slides — click one to set it up"));
      O.order.forEach((x, i) => {
        const row = mk("div", `cs-slide${st.sel === x.type ? " sel" : ""}${x.on ? "" : " off"}`);
        const c = mk("input"); c.type = "checkbox"; c.checked = x.on; c.title = "Include this slide";
        c.addEventListener("click", (e) => e.stopPropagation()); c.addEventListener("change", () => { x.on = c.checked; drawLeft(); });
        const mv = (d) => (e) => { e.stopPropagation(); const j = i + d; if (j < 0 || j >= O.order.length) return; [O.order[i], O.order[j]] = [O.order[j], O.order[i]]; drawLeft(); };
        row.append(c, mk("span", "nm", `${i + 1}. ${typeLabel(x.type, O)}`), btn("↑", "btn btn-ghost btn-small", mv(-1)), btn("↓", "btn btn-ghost btn-small", mv(1)));
        row.addEventListener("click", () => { st.sel = x.type; drawLeft(); drawRight(); });
        left.appendChild(row);
      });
      // a ready slide for every open QR form: click to add it (its QR code, title and what students fill in)
      if (CMX.qrOpenForms) {
        const forms = CMX.qrOpenForms(O);
        left.appendChild(mk("div", "cs-h", "Open QR forms — click to add a slide"));
        if (!forms.length) left.appendChild(mk("p", "hint", "No QR forms are open in this course right now. Open one — a quiz (Scoring → Quiz Bank), a Presentation Calc or Video Presentations form, a Paper Grader upload form, or a class poll (Class Material → Interactives) — and it appears here."));
        forms.forEach((x) => {
          const row = mk("button", `cs-slide cs-qrform${x.added ? " added" : ""}`); row.type = "button";
          row.title = x.added ? "Already in this slideshow (click to see it)" : "Add a slide with this form's QR code";
          row.append(mk("span", "cs-qrplus", x.added ? "✓" : "＋"), mk("span", "nm", x.label));
          row.addEventListener("click", () => {
            if (x.added) { const t = O.order.find((o) => isQr(o.type) && O.qr[o.type.slice(3)] && JSON.stringify(O.qr[o.type.slice(3)].ref) === JSON.stringify(x.ref)); if (t) { st.sel = t.type; draw(); } return; }
            const type = CMX.qrNew(O, x.ref); if (type) { st.sel = type; draw(); }
          });
          left.appendChild(row);
        });
      }
      if (CMX.qrNew) left.appendChild(btn("＋ QR slide that follows a quiz, project, paper or poll", "btn btn-ghost btn-small", () => { const type = CMX.qrNew(O); if (type) { st.sel = type; draw(); } }));
      if (CMX.qrNew) left.appendChild(btn("＋ QR placeholder (choose the QR form later)", "btn btn-ghost btn-small", () => { const type = CMX.qrNew(O, { kind: "placeholder" }); if (type) { st.sel = type; draw(); } }));
    }

    function drawRight() {
      right.innerHTML = "";
      if (st.tpl !== "basic") { right.appendChild(mk("p", "hint", "A blank slideshow is created in your Drive. Choose “Basic” to build the title, goals, seating and calendar slides.")); return; }
      if (st.sel === "__deck") { drawDeck(); return; }
      right.appendChild(mk("h3", "", typeLabel(st.sel, O)));
      drawWhere(st.sel);
      if (isQr(st.sel)) {
        const t = st.sel;
        CMX.qrPanel(right, O.qr[t.slice(3)], () => { drawLeft(); right.querySelector("h3").textContent = typeLabel(t, O); }, () => { // QR slides can be removed (the others are switched off instead)
          if (!ask("Remove this QR slide?")) return;
          const k = O.order.findIndex((x) => x.type === t); if (k >= 0) O.order.splice(k, 1); delete O.qr[t.slice(3)]; st.sel = "title"; draw();
        });
      }
      else if (st.sel === "title") {
        right.appendChild(mk("div", "cs-h", "Cover style"));
        const grid = mk("div", "cs-covers");
        Object.entries(coverSet(O)).forEach(([k, v]) => {
          const card = mk("button", "cs-cover" + (O.title.variant === k ? " sel" : "")); card.type = "button";
          const th = mk("div", "cs-thumb"), pv = COVER_PREVIEW[k]; th.style.background = pv[0];
          pv[1].forEach(([x, y, w, h, col]) => { const i = mk("i"); i.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${col}`; th.appendChild(i); });
          card.append(th, document.createTextNode(v.label)); card.addEventListener("click", () => { O.title.variant = k; drawRight(); });
          grid.appendChild(card);
        });
        right.appendChild(grid);
        if (O.title.variant === "textbook" || coverOf(O).needsPicture) {
          const box = mk("div"); box.style.cssText = "border:1px solid var(--line);border-radius:8px;padding:10px;margin:0 0 12px";
          const cur = mk("div", "", CM.textbook ? `Picture for this course: ${CM.textbook.name}` : "No picture chosen for this course yet."); cur.style.fontWeight = "600";
          const holder = mk("div"); holder.style.marginTop = "8px";
          box.append(cur, btn(CM.textbook ? "Change picture…" : "Choose or upload a picture…", "btn btn-ghost btn-small", () => { imageGrid(holder, (t) => { cur.textContent = `Picture for this course: ${t.name}`; }); }));
          box.appendChild(holder); right.appendChild(box);
        }
        right.appendChild(check("Show the course name", O.title, "showCourse"));
        if (O.title.variant === "week") {
          const l = st.lesson && cal().slideLink ? lessonById(st.lesson) : null;
          right.appendChild(mk("p", "hint", `From the Lesson calendar (Labels): the term name at the top (${termName() ? `“${termName()}”` : "not set yet"}) and the unit label in the middle (${l ? `“${unitLabel(l) || "Lesson " + l.n}”` : `e.g. “${unitWord().trim() || "Week"} 7”`}). The lesson’s title goes at the bottom.`));
          { const ob = btn("Open the Lesson calendar…", "btn btn-ghost btn-small", () => { close(); CMX.showView("calendar"); }); ob.style.margin = "0 0 12px"; right.appendChild(ob); }
        } else right.appendChild(check("Show the lesson / week / date line", O.title, "showLesson"));
        const sub = mk("input"); sub.type = "text"; sub.value = O.title.subtitle; sub.placeholder = "e.g. Unit 3 — Describing people"; sub.addEventListener("input", () => { O.title.subtitle = sub.value; });
        right.appendChild(f("Extra subtitle (optional)", sub));
        right.appendChild(mk("p", "hint", "More cover styles and options will be added here."));
      } else if (st.sel === "goals") {
        right.appendChild(mk("p", "hint", "Shows the lesson’s goals as bullets. Skipped when no lesson is chosen."));
        right.appendChild(check("Show materials", O.goals, "materials")); right.appendChild(check("Show homework", O.goals, "homework"));
      } else if (st.sel === "seating" || st.sel === "seatingGroups") {
        right.appendChild(mk("p", "hint", st.sel === "seatingGroups" ? "Same chart with each group in its own color. Skipped when no groups are set up." : "The real seating chart, shown from the students’ side of the room. Refreshed whenever you press Present."));
        const ns = mk("select"); ns.append(opt("full", "Full name"), opt("first", "First name only")); ns.value = O.seating.names; ns.addEventListener("change", () => { O.seating.names = ns.value; });
        right.appendChild(f("Names on desks (both seating slides)", ns));
      } else if (st.sel === "calendar") {
        right.appendChild(mk("p", "hint", "A full-page table of the class calendar. The lesson this slideshow is for is highlighted."));
        right.appendChild(check("Include each lesson’s goals next to its title", O.calendar, "goals"));
        right.appendChild(check("Add a Homework column", O.calendar, "homework"));
        const fitSel = mk("select"); fitSel.append(opt("scroll", "One slide that moves with the lesson (2 lessons above it, then the rest)"), opt("split", "All lessons, split over two or more slides"));
        fitSel.value = O.calendar.fit || "scroll"; fitSel.addEventListener("change", () => { O.calendar.fit = fitSel.value; drawRight(); });
        right.appendChild(f("When the lessons don't fit one slide", fitSel));
        const rowsIn = mk("input"); rowsIn.type = "number"; rowsIn.min = 6; rowsIn.max = 16; rowsIn.value = O.calendar.rows || 12;
        rowsIn.addEventListener("change", () => { O.calendar.rows = Math.max(6, Math.min(16, parseInt(rowsIn.value, 10) || 12)); rowsIn.value = O.calendar.rows; drawRight(); });
        right.appendChild(f("Lessons per slide, not counting the header row (6–16; the text gets smaller with more)", rowsIn));
        { const nL = cal().lessons.length, R = O.calendar.rows || 12;
          right.appendChild(mk("p", "hint", nL <= R ? `All ${nL} lessons fit one slide.` : (O.calendar.fit === "split" ? `${nL} lessons → ${Math.ceil(nL / R)} slides of up to ${R}, one after another. The header row is on each.` : `${nL} lessons, ${R} at a time: the slide shows this lesson with the 2 before it at the top and the ones after it below (at the end of the term, the last ${R}). The header row always shows.`))); }
        const hs = mk("select"); Object.entries(HILITES).forEach(([k, v]) => hs.appendChild(opt(k, v.label))); hs.value = O.calendar.highlight; hs.addEventListener("change", () => { O.calendar.highlight = hs.value; });
        right.appendChild(f("Highlight color", hs));
      }
    }
    /** Where this GGO slide is (or will go) in the slideshow. */
    function drawWhere(type) {
      const x = O.order.find((o) => o.type === type); if (!x || !it) return;
      const box = mk("div", "cs-where");
      const id = it.source && it.source.byType && it.source.byType[type];
      const k = deck ? deck.findIndex((d) => d.id === id) : -1;
      if (id && deck && k >= 0) {
        box.append(mk("b", "", `Slide ${k + 1} of ${deck.length}`), mk("span", "hint", "Saving rebuilds it right here."));
        box.append(btn("↑ Move up", "btn btn-ghost btn-small", () => moveSlide(id, -1).catch((e) => CMX.say(e.message))), btn("↓ Move down", "btn btn-ghost btn-small", () => moveSlide(id, 1).catch((e) => CMX.say(e.message))));
        if (!isQr(type)) box.append(btn("Rebuild just this slide now", "btn btn-ghost btn-small", () => { CMX.run("Rebuilding the slide", async () => { it.source.options = O; await refreshType(it, type); await loadDeck(); }); }));
      } else if (id && !deck) {
        box.append(mk("b", "", "In the slideshow."), mk("span", "hint", "Saving rebuilds it where it is now (also if you moved it in Google Slides)."), btn("Show where", "btn btn-ghost btn-small", () => { st.sel = "__deck"; loadDeck(); }));
      } else {
        box.appendChild(mk("b", "", x.on ? "New: put it" : "Not in the slideshow (tick it to add it)"));
        if (x.on) {
          const w = mk("select");
          w.append(opt("", "after GGO's slide before it in this list"), opt("start", "at the start"), opt("end", "at the end"));
          (deck || []).forEach((d, n) => w.appendChild(opt(`after:${d.id}`, `after ${deckLabel(d, n)}`)));
          w.value = x.at || ""; w.addEventListener("change", () => { x.at = w.value || undefined; });
          box.appendChild(w);
          if (!deck) box.appendChild(btn("Load the slideshow's slides", "btn btn-ghost btn-small", () => loadDeck()));
        }
      }
      right.appendChild(box);
    }
    /** Every slide in the slideshow: GGO's (rebuilt by Setup) and yours (never touched). */
    function drawDeck() {
      right.appendChild(mk("h3", "", "The whole slideshow"));
      right.appendChild(mk("p", "hint", "Your own slides — made or changed in Google Slides — are never changed by GGO. GGO only rebuilds its own slides (green), where they are; adding or removing one of them moves the slides after it up or down by one."));
      const bar = mk("div", "cs-where");
      bar.append(btn("↻ Reload from Google Slides", "btn btn-ghost btn-small", () => loadDeck()));
      if (it) { const o = mk("a", "btn btn-ghost btn-small", "Open in Google Slides"); o.href = `https://docs.google.com/presentation/d/${it.fileId}/edit`; o.target = "_blank"; o.rel = "noopener"; bar.appendChild(o); }
      if (deckMsg) bar.appendChild(mk("span", "hint", deckMsg));
      right.appendChild(bar);
      if (!deck) return;
      const g = mk("div", "cs-deck");
      deck.forEach((d, n) => {
        const c = mk("div", `cs-dk ${d.type ? "ggo" : "mine"}`);
        const th = mk("div", "th"); th.dataset.th = d.id;
        if (d.thumb) { const i = mk("img"); i.src = d.thumb; i.alt = ""; th.appendChild(i); } else th.textContent = "…";
        c.append(th, mk("span", "who", d.type ? `${n + 1}. GGO — ${typeLabel(d.type, O)}` : `${n + 1}. Your slide (GGO won't change it)`));
        if (d.type) {
          const a = mk("div", "acts");
          a.append(btn("↑", "btn btn-ghost btn-small", () => moveSlide(d.id, -1).catch((e) => CMX.say(e.message))), btn("↓", "btn btn-ghost btn-small", () => moveSlide(d.id, 1).catch((e) => CMX.say(e.message))),
            btn("Set up", "btn btn-ghost btn-small", () => { st.sel = d.type.split("#")[0]; drawLeft(); drawRight(); }));
          c.appendChild(a);
        }
        g.appendChild(c);
      });
      right.appendChild(g);
    }
    const draw = () => { drawLeft(); drawRight(); }; draw();

    foot.appendChild(mk("span", "hint", it ? "Saving rebuilds only GGO's slides, each where it is now (changes made to those slides are replaced). Your own slides are never touched." : ""));
    foot.appendChild(btn("Use as this course's defaults", "btn btn-ghost", () => {
      const d = clone(O); d.qr = {}; d.order = d.order.filter((x) => !isQr(x.type)); // QR slides belong to one slideshow
      CM.slideDefaults = d; CM.slideDefaultsFromTemplate = false;
      CM.save().then(() => CMX.say("Saved: new slideshows in this course start with these choices (style, cover, slide order and options). A template made from this course carries them."), (e) => CMX.say(e.message));
    }, ));
    foot.appendChild(btn("Cancel", "btn btn-ghost", close));
    foot.appendChild(btn(it ? "Save & rebuild" : "Create slideshow", "btn btn-primary", () => {
      const title = st.name.trim(); if (!title) return;
      close();
      if (!it) {
        CMX.run("Creating slideshow", async () => {
          const n = await CMX.createItem("slides", title); n.lessonId = st.lesson || null; await CM.save();
          if (st.tpl === "basic") await buildBasic(n, O);
        });
      } else {
        CMX.run("Rebuilding slides", async () => {
          if (title !== it.title) { await G.api(`/files/${it.fileId}?fields=id`, { method: "PATCH", body: { name: title } }); it.title = title; }
          it.lessonId = st.lesson || null;
          if (!wasBasic) it.source = { template: "basic", slideIds: [], byType: {}, options: O }; // first setup of a blank slideshow: keep every slide already in it
          await CM.save();
          await buildBasic(it, O);
        });
      }
    }));
    mount.appendChild(ov);
    if (pop) { try { pop.focus(); } catch (e) {} pop.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }); }
  }
  CMX.newSlideshow = () => setupDialog(null);
  Object.assign(CMX, { Pics, buildBasic, refreshType, getOpts, TYPE_LABELS, STYLES, FONT_SETS, COVERS, MODERN_COVERS, SLIDES, Builder, applyStyle, withSharedImage, sid, fonts: () => ({ head: HEAD, body: BODY }) });
  CMX.itemMeta = (it) => {
    if (((it.lessonN && !it.lessonId) || it.lessonNs) && applyPlanned()) saveSoon();
    const ls = CMX.lessonsOf ? CMX.lessonsOf(it).map(lessonById) : [lessonOfItem(it)].filter(Boolean);
    if (!ls.length) return cal().slideLink && it.kind === "slides" ? " · unique (no lesson)" : "";
    return ` · ${ls.map(lessonLabel).join(", ")}`;
  };
  CMX.present = (it) => present(it);
  /** The course's lessons, for the other Class Material files (Today's Lesson). date() is "" while lessons are numbered only. */
  CMX.Lessons = { all: () => { cal(); if (applyPlanned()) saveSoon(); sortLessons(); return cal().lessons; }, byId: (id) => (id ? lessonById(id) : undefined), label: (l) => lessonLabel(l), date: (l) => dateOf(l), today: () => ymd(new Date()) };
  /** A slideshow linked from a template becomes this course's own: a Drive copy, then its generated slides are rebuilt
   *  with this course's own name, lesson, date, unit and seating (hand-made slides are kept as they are). */
  CMX.ownCopy = async (it) => {
    const oldFile = it.fileId;
    const basic = it.kind === "slides" && it.source && it.source.template === "basic";
    let before = null;
    if (basic) { const a = await G.call(`${SLIDES}${oldFile}?fields=slides.objectId`); before = (a.slides || []).map((x) => x.objectId); }
    await CMX.copyFile(it);
    if (!basic) return;
    const b = await G.call(`${SLIDES}${it.fileId}?fields=slides.objectId`), after = (b.slides || []).map((x) => x.objectId), map = {};
    before.forEach((id, i) => { if (after[i]) map[id] = after[i]; }); // a Drive copy keeps slide order
    it.source.slideIds = (it.source.slideIds || []).map((x) => map[x]).filter(Boolean);
    it.source.byType = Object.fromEntries(Object.entries(it.source.byType || {}).map(([k, v]) => [k, map[v]]).filter(([, v]) => v));
    if (applyPlanned()) {} // tie it to this course's lesson first
    await CM.save();
    await buildBasic(it);
  };
  CMX.itemActions = (it, acts) => {
    if (it.kind !== "slides") return;
    acts.appendChild(btn("▶ Present", "btn btn-primary btn-small", () => present(it)));
    acts.appendChild(btn("✎ Slideshow editor", "btn btn-ghost btn-small", () => setupDialog(it)));
    if (it.source && it.source.template === "basic" && cal().slideLink) acts.appendChild(btn("Update from calendar", "btn btn-ghost btn-small", () => {
      if (confirm("Rebuild the generated slides (title, goals, calendar) from the current calendar? Edits you made to those slides are replaced; slides you added are kept.")) CMX.run("Updating slides", () => buildBasic(it));
    }));
  };
})();
