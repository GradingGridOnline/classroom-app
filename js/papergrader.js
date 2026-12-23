// ===== Paper Grader: a scoring tool for rating one student's (or group's) paper, worksheet, essay… =====
// tool.config = { papers: [paper] }. A paper (one assignment) holds:
//   { id, name, by: "students" | "groups",
//     rubrics: [{ id, rubricId, points, weight }]   — weight is a percentage (null = not set), as in Presentation Calc,
//     scores:  { key: { entryId: number | "E" } }   — key = a student's id, or "g<group number>" (Seating Chart groups),
//     comments: { key: text }, gradedAt: { key: iso },
//     email: { subject, message }, deliveries: [DeliveryLog entries] }
// Rubric texts come from the Paper Grader's own shared bank (paperrubricbank.json): the same system as Presentation
// Calc's bank (RubricBankModule), but a separate bank. Main Scores pulls one chosen paper per item (Score Sources);
// a student's score there = their paper's total ÷ its maximum × the item's points.
// The pad (index of students on the left, the rating screen on the right) follows Presentation Calc's datapad.
// Load AFTER app.js, scoring.js, rubricbank.js, prescalcpad.js and scoringpad.js.
(function () {
  if (typeof ScoringModule === "undefined" || typeof SCORING_TOOL_TYPES === "undefined") return;
  const S = ScoringModule;
  SCORING_TOOL_TYPES.paper = "Paper Grader";
  const MAX_POINTS = 20, MAX_PAPERS = 60, MAX_RUBRICS_PER_PAPER = 30;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const b = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return x; };
  const uid = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const round = (x) => Math.round(x * 100) / 100;
  const flushNow = () => { try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {} };
  let flushT = null;
  const flush = () => { clearTimeout(flushT); flushT = setTimeout(flushNow, 700); }; // many quick clicks while grading: save once they pause

  // ---------- the Paper Grader's own rubric bank (same system as Presentation Calc's, another file) ----------
  const PaperRubricBank = Object.assign(Object.create(RubricBankModule), {
    rubrics: [], sections: [], loaded: false, dirty: false,
    async load() {
      const d = await storage.loadFile("paperrubricbank.json");
      this.rubrics = d && Array.isArray(d.rubrics) ? d.rubrics : [];
      this.sections = d && Array.isArray(d.sections) ? d.sections : [];
      this.tidy(); this.loaded = true; this.dirty = false;
    },
    async save() { this.tidy(); await storage.saveFile("paperrubricbank.json", { rubrics: this.rubrics, sections: this.sections }); this.dirty = false; },
    /** Every rubric sits in a section (bank); rubrics from before sections go into "General". */
    tidy() {
      this.sections = this.sections.filter((x) => x && x.id).map((x) => ({ id: x.id, name: String(x.name || "Section") }));
      const ids = new Set(this.sections.map((x) => x.id));
      if (this.rubrics.some((r) => !ids.has(r.section))) {
        let g = this.sections.find((x) => x.name === "General");
        if (!g) { g = { id: uid("sec"), name: "General" }; this.sections.push(g); ids.add(g.id); }
        this.rubrics.forEach((r) => { if (!ids.has(r.section)) r.section = g.id; });
      }
    },
    addSection(name) { const x = { id: uid("sec"), name: name || `Section ${this.sections.length + 1}` }; this.sections.push(x); return x; },
    inSection(id) { return this.rubrics.filter((r) => r.section === id); },
    addTo(sectionId, text) { const r = this.add(); r.section = sectionId; if (text) this.setText(r.id, text); return r; },
  });
  window.PaperRubricBank = PaperRubricBank;
  /** Full-screen grading: which blocks go on the left and right half. One setting per user, for every paper. */
  const LAYOUT_BLOCKS = [["rubrics", "Rubrics & scores"], ["comment", "Comment"], ["textboxes", "Textboxes"], ["photos", "Photos"]];
  const LAYOUT_DEFAULT = { left: ["photos", "textboxes"], right: ["rubrics", "comment"] };
  const LAYOUT_OLD = { paragraph: "textboxes", feedback: "textboxes" }; // the earlier separate blocks

  // ----- what a paper's QR form asks for: up to 10 textboxes and up to 10 photo boxes, each made from a template -----
  const MAX_BOXES = 10, MAX_PHOTOS = 10;
  const TEXT_TEMPLATES = [
    { title: "Typed paragraph", prompt: "Type what you wrote by hand, exactly as it is on your paper — mistakes and all.", minWords: 0, size: "normal" },
    { title: "Pasted AI feedback", prompt: "Paste the whole answer an AI tool (for example ChatGPT or Claude) gave you about your writing.", minWords: 0, size: "large" },
    { title: "Reflection", prompt: "What was difficult? What will you do differently next time?", minWords: 0, size: "normal" },
    { title: "Summary", prompt: "Summarise the text in your own words.", minWords: 0, size: "normal" },
    { title: "Corrected version", prompt: "Type your paragraph again with your corrections.", minWords: 0, size: "normal" },
    { title: "Short answer", prompt: "Type your answer.", minWords: 0, size: "small" },
  ];
  const PHOTO_TEMPLATES = [
    { title: "Worksheet", prompt: "Lay the worksheet flat in good light, with the whole page in the picture.", pages: 1 },
    { title: "Front side", prompt: "The front of the worksheet.", pages: 1 },
    { title: "Back side", prompt: "The back of the worksheet.", pages: 1 },
    { title: "Notebook page", prompt: "The page of your notebook with today's work.", pages: 1 },
    { title: "Drawing / diagram", prompt: "Your drawing or diagram.", pages: 1 },
  ];
  const normTextBox = (x) => ({ title: String((x && x.title) || "Textbox").slice(0, 80), prompt: String((x && x.prompt) || ""), minWords: Math.max(0, Math.min(2000, Number(x && x.minWords) || 0)), size: ["small", "normal", "large"].includes(x && x.size) ? x.size : "normal" });
  const normPhotoBox = (x) => ({ title: String((x && x.title) || "Photo").slice(0, 80), prompt: String((x && x.prompt) || ""), pages: Math.max(1, Math.min(MAX_PHOTOS, Math.round(Number(x && x.pages) || 1))) });
  const GradePrefs = {
    layout: null, loaded: false,
    // your textbox and photo box templates (editable; kept for every paper): { text: [...], photo: [...] }
    templates: { text: TEXT_TEMPLATES.map(normTextBox), photo: PHOTO_TEMPLATES.map(normPhotoBox) },
    normTemplates(t) {
      const text = Array.isArray(t && t.text) && t.text.length ? t.text.map(normTextBox) : TEXT_TEMPLATES.map(normTextBox);
      const photo = Array.isArray(t && t.photo) && t.photo.length ? t.photo.map(normPhotoBox) : PHOTO_TEMPLATES.map(normPhotoBox);
      return { text, photo };
    },
    norm(l) {
      const ids = LAYOUT_BLOCKS.map((x) => x[0]), seen = new Set();
      const side = (a) => (Array.isArray(a) ? a : []).map((id) => LAYOUT_OLD[id] || id).filter((id) => ids.includes(id) && !seen.has(id) && seen.add(id));
      const out = { left: side(l && l.left), right: side(l && l.right) };
      ids.forEach((id) => { if (!seen.has(id)) out[LAYOUT_DEFAULT.left.includes(id) ? "left" : "right"].push(id); });
      return out;
    },
    async ensure() {
      if (this.loaded) return;
      try { const d = await storage.loadFile("papergrader-prefs.json"); this.layout = this.norm((d && d.layout) || LAYOUT_DEFAULT); this.templates = this.normTemplates(d && d.templates); } catch (e) { this.layout = this.norm(LAYOUT_DEFAULT); }
      this.loaded = true;
    },
    async save() { try { await storage.saveFile("papergrader-prefs.json", { layout: this.layout, templates: this.templates }); } catch (e) { alert(`Couldn't save your settings: ${e.message}`); } },
  };
  const saveBank = async () => { try { await PaperRubricBank.save(); } catch (e) { alert(`Couldn't save the rubric bank: ${e.message}`); } };

  // ---------- data ----------
  function normPaper(p) {
    if (!p.id) p.id = uid("paper");
    if (typeof p.name !== "string" || !p.name.trim()) p.name = "Paper";
    if (p.by !== "groups") p.by = "students";
    if (!Array.isArray(p.rubrics)) p.rubrics = [];
    p.rubrics.forEach((r) => {
      if (!r.id) r.id = uid("pr");
      r.points = Math.max(1, Math.min(MAX_POINTS, Math.round(Number(r.points) || 5)));
      if (typeof r.weight !== "number" || !(r.weight >= 0)) r.weight = null;
    });
    ["scores", "comments", "gradedAt"].forEach((k) => { if (!p[k] || typeof p[k] !== "object") p[k] = {}; });
    if (!p.email || typeof p.email !== "object") p.email = {};
    if (typeof p.email.subject !== "string") p.email.subject = "";
    if (typeof p.email.message !== "string") p.email.message = "";
    p.deliveries = window.DeliveryLog ? DeliveryLog.clean(p.deliveries) : Array.isArray(p.deliveries) ? p.deliveries : [];
    // optional extras on top of the basic system (grading the paper you hold): a typed paragraph and/or a worksheet photo, sent by students through a QR link
    if (!p.extras || typeof p.extras !== "object") p.extras = p.collect && p.collect.settings ? { ...p.collect.settings } : { text: false, photos: false, maxPhotos: 4, prompt: "" };
    p.extras.text = !!p.extras.text; p.extras.photos = !!p.extras.photos;
    p.extras.maxPhotos = Math.max(1, Math.min(10, Number(p.extras.maxPhotos) || 4));
    if (typeof p.extras.prompt !== "string") p.extras.prompt = "";
    if (typeof p.extras.textPrompt !== "string") p.extras.textPrompt = p.extras.prompt || "";
    if (typeof p.extras.photoPrompt !== "string") p.extras.photoPrompt = "";
    p.extras.minWords = Math.max(0, Math.min(2000, Number(p.extras.minWords) || 0));
    p.extras.feedback = !!p.extras.feedback;
    if (typeof p.extras.feedbackPrompt !== "string") p.extras.feedbackPrompt = "";
    // the textboxes and photo boxes the QR form asks for (made from the earlier paragraph / AI feedback / photo switches)
    const e = p.extras;
    if (!Array.isArray(e.boxes)) {
      e.boxes = [];
      if (e.text) e.boxes.push(Object.assign({ id: "paragraph" }, normTextBox({ title: "Typed paragraph", prompt: e.textPrompt, minWords: e.minWords, size: "normal" })));
      if (e.feedback) { e.boxes.push(Object.assign({ id: "feedback" }, normTextBox({ title: "Pasted AI feedback", prompt: e.feedbackPrompt, size: "large" }))); e.legacyFeedback = true; }
    }
    if (!Array.isArray(e.shots)) {
      e.shots = [];
      if (e.photos) e.shots.push(Object.assign({ id: "worksheet" }, normPhotoBox({ title: "Worksheet", prompt: e.photoPrompt, pages: e.maxPhotos })));
    }
    e.boxes = e.boxes.slice(0, MAX_BOXES).map((x) => Object.assign({ id: x.id || uid("tb") }, normTextBox(x)));
    e.shots = e.shots.map((x) => Object.assign({ id: x.id || uid("ph") }, normPhotoBox(x)));
    while (e.shots.length && e.shots.reduce((a, x) => a + x.pages, 0) > MAX_PHOTOS) { const last = e.shots[e.shots.length - 1]; if (last.pages > 1) last.pages--; else e.shots.pop(); }
    return p;
  }
  Object.assign(S, {
    paperConfig(toolId) {
      const t = this.findTool(toolId);
      if (!t || t.type !== "paper") return null;
      if (!t.config || typeof t.config !== "object") t.config = {};
      if (!Array.isArray(t.config.papers)) t.config.papers = [];
      t.config.papers.forEach(normPaper);
      return t.config;
    },
    paperList(toolId) { const c = this.paperConfig(toolId); return c ? c.papers : []; },
    getPaper(toolId, paperId) { return this.paperList(toolId).find((p) => p.id === paperId) || null; },
    addPaper(toolId, name) {
      const c = this.paperConfig(toolId);
      if (!c) throw new Error("That Paper Grader no longer exists.");
      if (c.papers.length >= MAX_PAPERS) throw new Error(`You've reached the limit of ${MAX_PAPERS} papers.`);
      const last = c.papers[c.papers.length - 1];
      const p = normPaper({ name: (name || "").trim() || `Paper ${c.papers.length + 1}`, by: last ? last.by : "students",
        rubrics: last ? last.rubrics.map((r) => ({ rubricId: r.rubricId, points: r.points, weight: r.weight })) : [] }); // a new paper starts with the last one's rubrics
      c.papers.push(p);
      return p;
    },
    removePaper(toolId, paperId) {
      const c = this.paperConfig(toolId); if (!c) return;
      c.papers = c.papers.filter((p) => p.id !== paperId);
      this.categories.forEach((cat) => cat.items.forEach((item) => { const s = item.scoreSources; if (s && s.projectSelections && s.projectSelections[toolId] === paperId) delete s.projectSelections[toolId]; }));
    },
    /** Who gets rated: [{ key, n, label, sub, studentIds }] — every student, or every Seating Chart group. */
    paperTargets(paper) {
      const studs = ((window.RosterModule && RosterModule.students) || []).slice().sort((a, z) => (Number(a.classNumber) || 9999) - (Number(z.classNumber) || 9999) || String(a.name).localeCompare(String(z.name)));
      if (paper.by !== "groups") return studs.map((s) => ({ key: s.id, n: s.classNumber != null && s.classNumber !== "" ? String(s.classNumber) : "", label: s.name || "(unnamed)", pron: s.pronunciation || "", sid: s.schoolId || "", sub: s.schoolId || "", studentIds: [s.id] }));
      const groups = new Map();
      studs.forEach((s) => { const g = this._studentGroupNumber(s.id); if (!g) return; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); });
      return [...groups.keys()].sort((a, z) => String(a).localeCompare(String(z), undefined, { numeric: true })).map((g) => ({
        key: `g${g}`, n: String(g), label: `Group ${g}`, sub: groups.get(g).map((s) => s.name).join(", "), studentIds: groups.get(g).map((s) => s.id) }));
    },
    paperKeyFor(paper, studentId) {
      if (paper.by !== "groups") return studentId;
      const g = this._studentGroupNumber(studentId);
      return g ? `g${g}` : null;
    },
    /** { total, max } for one student/group (blank = 0 once anything is scored; "E" leaves that rubric out). total null = not graded. */
    paperResult(paper, key) {
      const sc = (paper.scores && paper.scores[key]) || {};
      const cols = paper.rubrics.map((r) => ({ id: r.id, points: r.points, weight: r.weight }));
      if (!cols.length) return { total: null, max: 0 };
      const r = this._weightedTotal(cols, (col) => {
        const v = sc[col.id];
        if (v === undefined || v === null || v === "") return null;
        if (String(v).toUpperCase() === "E") return "E";
        const n = Number(v); return Number.isNaN(n) ? null : n;
      });
      return { total: r.total, max: r.max };
    },
    /** This student's paper score on a Main Scores item's scale (total ÷ maximum × the item's points), or null. */
    paperItemPoints(paper, studentId, item) {
      const key = this.paperKeyFor(paper, studentId);
      if (!key) return null;
      const r = this.paperResult(paper, key);
      if (r.total === null || !(r.max > 0)) return null;
      return (r.total / r.max) * item.maxPoints;
    },
  });

  // a Paper Grader is never a tracker: keep the tracker code from rewriting its config
  const origTable = S.getTableConfig;
  S.getTableConfig = function (toolId, projectId) { const t = this.findTool(toolId); if (t && t.type === "paper") return null; return origTable.call(this, toolId, projectId); };
  // Main Scores: an item pulling from a Paper Grader gets the chosen paper's score
  const origBreak = S.itemSourceBreakdown;
  S.itemSourceBreakdown = function (studentId, item) {
    const res = origBreak.call(this, studentId, item);
    const cfg = this.getItemScoreSources(item.id);
    Object.entries(cfg.toolWeights || {}).forEach(([toolId, weight]) => {
      if (!(weight > 0)) return;
      const tool = this.findTool(toolId);
      if (!tool || tool.type !== "paper") return;
      const paper = this.getPaper(toolId, (cfg.projectSelections || {})[toolId]);
      if (!paper) return;
      const pk = this.paperKeyFor(paper, studentId), psc = (pk && paper.scores && paper.scores[pk]) || {};
      if (paper.rubrics.length && paper.rubrics.every((r) => String(psc[r.id] || "").toUpperCase() === "E")) { res.exemptBy.push(tool.name); res.exemptWeight += weight; return; } // exempt from every rubric
      const pts = this.paperItemPoints(paper, studentId, item);
      if (pts === null) return;
      res.sources.push({ key: toolId, label: tool.name, weight, points: pts, contribution: (pts * weight) / 100 });
    });
    return res;
  };

  // ---------- student uploads: a QR link per paper (sql/paper-uploads.sql, paperform.html) ----------
  // paper.collect = { token, open, settings: { text, photos, maxPhotos, prompt } }. What students send lives in
  // Supabase (paper_submissions); photos wait in the private "paper-uploads" bucket until GGO moves them to the
  // teacher's Google Drive (folder "GradingGrid Student Uploads / <course> / <paper>"), then they're deleted there.
  const UP = {
    cache: new Map(), // token -> { rows, at, err }
    busy: new Set(),  // tokens being fetched
    urls: new Map(),  // photo key -> object URL
    db() { if (typeof storage === "undefined" || !storage || !storage.client) throw new Error("Not signed in."); return storage.client; },
    explain(e) {
      const t = `${(e && e.code) || ""} ${(e && e.message) || ""}`;
      if (/feedback|paper_send/i.test(t) && /42703|PGRST202|does not exist|Could not find/i.test(t)) return new Error("Answers from the earlier AI feedback box need one more step in Supabase: run sql/paper-uploads-feedback.sql (SQL Editor), then try again.");
      if (/PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find|Bucket not found/i.test(t)) return new Error("Supabase needs the student-upload setup: run sql/paper-uploads.sql in Supabase (SQL Editor), then try again.");
      return new Error((e && e.message) || "Something went wrong.");
    },
    newToken() { const A = "abcdefghjkmnpqrstuvwxyz23456789", r = new Uint8Array(8); crypto.getRandomValues(r); return Array.from(r, (x) => A[x % A.length]).join(""); },
    url(token) { return new URL(`paperform.html?c=${encodeURIComponent(token)}`, location.href).href; },
    people() {
      return ((window.RosterModule && RosterModule.students) || []).filter((x) => String(x.schoolId || "").trim()).map((x) => ({ sid: String(x.schoolId).trim(), name: x.name || "" }));
    },
    /** What the QR form asks for: v2 = its textboxes and photo boxes (maxPhotos: every photo box's pages together). */
    settingsOf(paper) {
      const e = paper.extras;
      return { v: 2, boxes: e.boxes.map((x) => ({ id: x.id, title: x.title, prompt: x.prompt, minWords: x.minWords, size: x.size })),
        shots: e.shots.map((x) => ({ id: x.id, title: x.title, prompt: x.prompt, pages: x.pages })),
        maxPhotos: Math.max(1, Math.min(MAX_PHOTOS, e.shots.reduce((a, x) => a + x.pages, 0))), text: e.boxes.length > 0, photos: e.shots.length > 0, prompt: "" };
    },
    /** Does this paper ask students for anything through the QR form? */
    asks(paper) { const e = paper.extras; return e.boxes.length > 0 || e.shots.length > 0; },
    /** What a student typed, box by box: { boxId: text }. The form sends every box together as JSON in the text
     *  column ({ ggo: 2, b: { id: text } }); an earlier form sent one paragraph (text) and the AI feedback (feedback). */
    texts(row) {
      const raw = String((row && row.text) || "");
      if (raw.startsWith('{"ggo"')) { try { const o = JSON.parse(raw); if (o && o.b && typeof o.b === "object") return o.b; } catch (e) {} }
      const out = {};
      if (raw.trim()) out.paragraph = raw;
      if (row && row.feedback) out.feedback = row.feedback;
      return out;
    },
    /** Which photo box a photo belongs to: its box, else the box named in its file name (<box>__<random>.jpg), else the first. */
    photoBox(paper, ph) {
      if (ph && ph.box) return ph.box;
      const m = ph && ph.path && /\/([A-Za-z0-9-]+)__[A-Za-z0-9]+\.\w+$/.exec(ph.path);
      if (m) return m[1];
      return paper.extras.shots[0] ? paper.extras.shots[0].id : "";
    },
    title(paper) { const c = CoursesModule.find(RosterModule.currentCourseId); return `${c ? `${c.name} — ` : ""}${paper.name}`; },
    async open(paper, settings) {
      const people = this.people();
      let token = this.newToken(), error = null;
      for (let i = 0; i < 4; i++) {
        ({ error } = await this.db().from("paper_collections").insert({ token, title: this.title(paper), people, settings }));
        if (!error) break;
        if (/23505|duplicate/i.test(`${error.code} ${error.message}`)) { token = this.newToken(); continue; }
        break;
      }
      if (error) throw this.explain(error);
      paper.collect = { token, open: true, settings };
      return token;
    },
    async update(paper, patch) {
      const settings = UP.settingsOf(paper);
      const { error } = await this.db().from("paper_collections").update(Object.assign({ title: this.title(paper), people: this.people(), settings }, patch || {})).eq("token", paper.collect.token);
      if (error) throw this.explain(error);
      paper.collect.settings = settings;
    },
    async rows(paper, force) {
      const tk = paper.collect && paper.collect.token; if (!tk) return [];
      const c = this.cache.get(tk);
      if (c && !force && Date.now() - c.at < 60000) { if (c.err) throw c.err; return c.rows; }
      try {
        const db = this.db();
        const col = await db.from("paper_collections").select("id, open").eq("token", tk).maybeSingle();
        if (col.error) throw this.explain(col.error);
        if (!col.data) throw new Error("This upload link no longer exists in Supabase.");
        const r = await db.from("paper_submissions").select(`id, school_id, name, text, ${paper.extras.legacyFeedback ? "feedback, " : ""}photos, full_request, submitted_at, updated_at`).eq("collection_id", col.data.id);
        if (r.error) throw this.explain(r.error);
        const rows = (r.data || []).filter((x) => x.submitted_at || x.full_request);
        this.cache.set(tk, { rows, at: Date.now() });
        return rows;
      } catch (e) { this.cache.set(tk, { rows: [], at: Date.now(), err: e }); throw e; }
    },
    cached(paper) { const c = paper.collect && this.cache.get(paper.collect.token); return c && !c.err ? c.rows : null; },
    /** Whether Supabase has the boxes upgrade (sql/paper-uploads-boxes.sql): 2, 1 (not yet) or null (not known yet). */
    serverV: null,
    async checkServer(token) {
      if (this.serverV !== null) return this.serverV;
      try { const r = await this.db().rpc("paper_info", { p_token: token }); this.serverV = r && !r.error && r.data && r.data.v === 2 ? 2 : r && !r.error && r.data ? 1 : null; } catch (e) {}
      return this.serverV;
    },
    rowsFor(paper, target) {
      const rows = this.cached(paper) || [];
      const studs = new Map(((window.RosterModule && RosterModule.students) || []).map((x) => [x.id, x]));
      return target.studentIds.map((id) => { const st = studs.get(id); const sid = st && String(st.schoolId || "").trim(); return { student: st, row: sid ? rows.find((r) => r.school_id === sid) : null }; });
    },
    async requestFull(row, on) {
      const { error } = await this.db().from("paper_submissions").update({ full_request: on }).eq("id", row.id);
      if (error) throw this.explain(error);
      row.full_request = on;
    },
    /** An object URL for a photo: straight from Supabase while it waits there, or from the teacher's Drive. */
    async photoUrl(ph) {
      const k = ph.drive ? `d:${ph.drive}` : `s:${ph.path}`;
      if (this.urls.has(k)) return this.urls.get(k);
      let blob;
      if (ph.drive) {
        const G = window.ClassMaterial && ClassMaterial.G; if (!G) throw new Error("Google Drive isn't available.");
        const res = await G.authed(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(ph.drive)}?alt=media`);
        if (!res.ok) throw new Error(res.status === 404 ? "This photo is no longer in your Google Drive." : `Google Drive said ${res.status}.`);
        blob = await res.blob();
      } else {
        const r = await this.db().storage.from("paper-uploads").download(ph.path);
        if (r.error) throw this.explain(r.error);
        blob = r.data;
      }
      const u = URL.createObjectURL(blob); this.urls.set(k, u); return u;
    },
    waiting(paper) { return (this.cached(paper) || []).reduce((a, r) => a + (r.photos || []).filter((p) => p.path).length, 0); },
    /** Moves every waiting photo of this paper into the teacher's Google Drive, then deletes it from Supabase. */
    async toDrive(paper, onStep) {
      const G = window.ClassMaterial && ClassMaterial.G; if (!G) throw new Error("Google Drive isn't available.");
      await G.connect();
      const rows = await this.rows(paper, true);
      const todo = rows.filter((r) => (r.photos || []).some((p) => p.path));
      if (!todo.length) return 0;
      const course = CoursesModule.find(RosterModule.currentCourseId);
      const clean = (x) => String(x || "").replace(/[\\/:*?"<>|]/g, "").trim() || "untitled";
      const root = await G.folder("GradingGrid Student Uploads");
      const cf = await G.folder(clean(course ? course.name : "Course"), root);
      const pf = await G.folder(clean(paper.name), cf);
      const studs = (window.RosterModule && RosterModule.students) || [];
      let moved = 0;
      for (const r of todo) {
        const st = studs.find((x) => String(x.schoolId || "").trim() === r.school_id);
        const base = `${st && st.classNumber != null && st.classNumber !== "" ? `${st.classNumber} ` : ""}${clean(r.name || r.school_id)}`;
        const done = [];
        const photos = [];
        for (let i = 0; i < r.photos.length; i++) {
          const ph = r.photos[i];
          if (!ph.path) { photos.push(ph); continue; }
          if (onStep) onStep(`Saving ${r.name || r.school_id}'s photo ${i + 1}…`);
          const dl = await this.db().storage.from("paper-uploads").download(ph.path);
          if (dl.error) throw this.explain(dl.error);
          const box = this.photoBox(paper, ph), sb = paper.extras.shots.find((x) => x.id === box);
          const k = r.photos.slice(0, i + 1).filter((x) => this.photoBox(paper, x) === box).length;
          const name = `${base}${sb ? ` ${clean(sb.title)}` : ""} p${k}${ph.full ? " (full)" : ""}.jpg`;
          const form = new FormData();
          form.append("metadata", new Blob([JSON.stringify({ name, parents: [pf] })], { type: "application/json" }));
          form.append("file", dl.data, name);
          const res = await G.authed("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name", { method: "POST", body: form });
          if (!res.ok) throw new Error(`Google Drive refused the upload (${res.status}).`);
          const f = await res.json();
          photos.push({ drive: f.id, name: f.name, full: !!ph.full, at: ph.at, box });
          done.push(ph.path); moved++;
        }
        const u = await this.db().from("paper_submissions").update({ photos }).eq("id", r.id);
        if (u.error) throw this.explain(u.error);
        r.photos = photos;
        if (done.length) await this.db().storage.from("paper-uploads").remove(done); // gone from Supabase once it's in Drive
      }
      return moved;
    },
    /** Deletes the link and everything sent through it from Supabase (photos already in Drive stay there). */
    async remove(paper) {
      const tk = paper.collect && paper.collect.token; if (!tk) return;
      try {
        const rows = await this.rows(paper, true);
        const paths = rows.flatMap((r) => (r.photos || []).filter((p) => p.path).map((p) => p.path));
        if (paths.length) await this.db().storage.from("paper-uploads").remove(paths);
      } catch (e) {}
      const { error } = await this.db().from("paper_collections").delete().eq("token", tk);
      if (error) throw this.explain(error);
      this.cache.delete(tk); delete paper.collect;
    },
  };
  window.PaperUploads = UP;
  const ago = (iso) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""; };

  // ---------- the pad ----------
  const state = new Map(); // toolId -> { paperId, sel: key, page: "grade" | "results" | "bank" }
  // level: "papers" (the index lists the papers) or "students" (inside a paper: the index lists who to rate)
  const st = (tool) => { if (!state.has(tool.id)) state.set(tool.id, { paperId: null, sel: null, page: "grade", level: "papers" }); return state.get(tool.id); };
  const hosts = new Set();

  function mirrorPadCss() { // the journal pad's Tron look, scoped to .pcp-host (shared with Presentation Calc's pad)
    if (document.getElementById("pcp-pad-mirror")) return;
    const src = [...document.querySelectorAll("style")].find((x) => x.textContent.includes(".jr-pad-screen"));
    if (!src || !src.sheet) return;
    const want = /\.jr-(pad|stage|bookwrap|sf|blank)/;
    const conv = (rules) => [...rules].map((r) => {
      if (r.type === 1) return r.selectorText.includes("#journal-panel") && r.selectorText.includes("tron-legacy") && want.test(r.selectorText) ? `${r.selectorText.replace(/#journal-panel/g, ".pcp-host")} { ${r.style.cssText} }` : "";
      if (r.type === 4) { const inner = conv(r.cssRules); return inner ? `@media ${r.conditionText} { ${inner} }` : ""; }
      return "";
    }).filter(Boolean).join("\n");
    const s = mk("style"); s.id = "pcp-pad-mirror"; s.textContent = conv(src.sheet.cssRules);
    document.head.appendChild(s);
  }

  const rubricText = (entry) => { const r = PaperRubricBank.find(entry.rubricId); return r ? r.text || "(no description yet)" : "(rubric removed from the bank)"; };
  const scoreLine = (paper, key) => {
    const r = S.paperResult(paper, key);
    if (r.total === null) return "not graded";
    return `${round(r.total)} / ${round(r.max)}${r.max > 0 ? ` · ${Math.round((r.total / r.max) * 100)}%` : ""}`;
  };

  async function render(tool, container) {
    if (!PaperRubricBank.loaded) { container.innerHTML = ""; container.appendChild(mk("p", "hint", "Loading the rubric bank…")); try { await PaperRubricBank.ensureLoaded(); } catch (e) {} }
    if (!GradePrefs.loaded) await GradePrefs.ensure();
    const cfg = S.paperConfig(tool.id); if (!cfg) return;
    const s = st(tool);
    const oldBody = container.querySelector(".pg-body"); const keepScroll = oldBody ? [oldBody.dataset.k, oldBody.scrollTop] : null;
    if (oldBody && oldBody.classList.contains("pg-fullrate")) oldBody.__cols = [...oldBody.querySelectorAll(".pg-col")].map((c) => c.scrollTop);
    const oldIdx = container.querySelector(".pg-rows"); const keepIdx = oldIdx ? oldIdx.scrollTop : 0;
    container.innerHTML = "";
    mirrorPadCss();
    container.classList.add("cmq-host", "pcp-host", "pg-host");
    hosts.add(container);
    const rerender = () => render(tool, container);
    if (!cfg.papers.some((p) => p.id === s.paperId)) s.paperId = cfg.papers.length ? cfg.papers[cfg.papers.length - 1].id : null;
    const paper = S.getPaper(tool.id, s.paperId);
    const targets = paper ? S.paperTargets(paper) : [];
    if (paper && !targets.some((t) => t.key === s.sel)) s.sel = targets.length ? targets[0].key : null;
    const graded = paper ? targets.filter((t) => S.paperResult(paper, t.key).total !== null).length : 0;
    const upC = paper && paper.collect && paper.collect.token ? UP.cache.get(paper.collect.token) : null;
    if (paper && paper.collect && paper.collect.token && s.level === "students" && !UP.busy.has(paper.collect.token) && (!upC || Date.now() - upC.at > 60000)) {
      const tk = paper.collect.token; UP.busy.add(tk);
      UP.rows(paper, true).finally(() => UP.busy.delete(tk)).then(async () => {
        const G = window.ClassMaterial && ClassMaterial.G;
        if (G && G.connected() && UP.waiting(paper)) { try { await UP.toDrive(paper); } catch (e) {} } // Google already connected: move new photos to Drive now
        if (container.isConnected) rerender();
      }, () => { if (container.isConnected) rerender(); });
    }

    // ----- full-screen grading: the rating screen alone, filling the screen in two halves -----
    const fullTarget = s.full && paper && s.level === "students" && s.page === "grade" ? targets.find((t) => t.key === s.sel) : null;
    container.classList.toggle("pg-fullmode", !!fullTarget);
    if (!fullTarget && s.full) { s.full = false; leaveFullscreen(container); }
    if (fullTarget) {
      const keep = keepScroll && keepScroll[0] === `${tool.id}|${s.paperId}|full|${s.sel}`;
      const old = oldBody; // (columns keep their scroll while you score the same student)
      container.appendChild(ratePage(tool, paper, fullTarget, targets, s, rerender));
      if (keep) requestAnimationFrame(() => { const cs = container.querySelectorAll(".pg-col"); (old.__cols || []).forEach((y, k) => { if (cs[k]) cs[k].scrollTop = y; }); });
      return;
    }

    const addPaper = () => {
      const name = prompt("Name for the new paper (for example \"Essay 1\" or \"Worksheet 3\"):", `Paper ${cfg.papers.length + 1}`);
      if (name === null) return;
      try { const p = S.addPaper(tool.id, name); s.paperId = p.id; s.page = "grade"; s.sel = null; s.level = "students"; } catch (e) { alert(e.message); return; }
      flushNow(); rerender();
    };

    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad pcp-pad pg-pad");
    const head = mk("div", "jr-stage-head");
    head.append(mk("span", "", tool.name)); // the paper's name and progress are in the index, not the selector line

    // ----- Command -----
    const cmd = mk("div", "jr-pad-cmd");
    const strip = mk("div", "jr-pad-cmdhead"); strip.append(mk("span", "", "Command"));
    const bar = mk("div", "panel-toolbar pad-toolbar cmq-bar");
    const ro = mk("div", "pad-readout pad-readout-tron");
    ro.append(mk("span", "count-badge", paper ? `${graded}/${targets.length}` : "0"), mk("span", "pad-readout-label", paper ? "Graded" : "Papers"));
    const main = mk("div", "panel-toolbar-buttons pad-main");
    const gp = mk("div", "pad-group"); gp.dataset.label = "Paper";
    if (paper) {
      const by = mk("span", "pg-seg");
      [["students", "Students"], ["groups", "Groups"]].forEach(([k, l]) => {
        const x = b(l, () => {
          if (paper.by === k) return;
          if (Object.keys(paper.scores).length && !confirm(`Rate this paper by ${l.toLowerCase()} instead? Scores already given stay saved but only show again if you switch back.`)) return;
          paper.by = k; s.sel = null; flushNow(); rerender();
        }, `btn btn-small ${paper.by === k ? "btn-primary" : "btn-ghost"}`, k === "groups" ? "One rating per Seating Chart group: everyone in the group shares it" : "One rating per student");
        x.setAttribute("aria-pressed", String(paper.by === k)); by.appendChild(x);
      });
      gp.append(by,
        b("Rename", () => { const n = prompt("Rename paper:", paper.name); if (n === null || !n.trim()) return; paper.name = n.trim(); flushNow(); rerender(); }),
        b("Delete", () => { if (!confirm(`Delete "${paper.name}"? Its ratings and comments are removed, and Main Scores items pulling from it lose those scores.`)) return; S.removePaper(tool.id, paper.id); flushNow(); rerender(); }, "btn btn-ghost btn-small cmq-danger"));
    } else gp.appendChild(mk("span", "hint", "No paper yet"));
    const cr = mk("div", "pad-group"); cr.dataset.label = "Create";
    cr.appendChild(b("+ New paper", addPaper, null, "A new paper or worksheet to rate (it starts with the last paper's rubrics)"));
    const go = mk("div", "pad-group"); go.dataset.label = "Screen";
    [["grade", "✎ Rate"], ["results", "🖨 Print / ✉ Email"], ["bank", "Rubric bank"]].forEach(([k, l]) => {
      const x = b(l, () => { s.page = k; rerender(); }, `btn btn-small ${s.page === k ? "btn-primary" : "btn-ghost"}`);
      x.setAttribute("aria-pressed", String(s.page === k)); go.appendChild(x);
    });
    main.append(gp, cr, go); bar.append(ro, main); cmd.append(strip, bar);

    // ----- Screen -----
    const stack = mk("div", "jr-pad-stack"); stack.appendChild(cmd);
    if (!paper) s.level = "papers";
    const screen = mk("div", `jr-pad-screen${s.page === "grade" && cfg.papers.length ? "" : " pg-wide"}`);
    const det = mk("div", "jr-pad-detail");
    const dh = mk("div", "jr-pad-dethead");
    const db = mk("div", "jr-pad-detbody pg-body"); db.dataset.k = `${tool.id}|${s.paperId}|${s.page}|${s.page === "grade" ? s.sel : ""}`;
    if (!cfg.papers.length && s.page !== "bank") {
      dh.appendChild(mk("span", "jr-pad-dlabel", tool.name));
      db.appendChild(mk("p", "hint", "Make a paper with “+ New paper” (for example “Essay 1”). Then rate each student's (or group's) paper against its rubrics: click a score for each rubric, add a comment, and move to the next. Rubrics come from this tool's own rubric bank, and you can add new ones or change weights right on the rating screen."));
      det.append(dh, db); screen.appendChild(det);
    } else if (s.page === "results") {
      dh.appendChild(mk("span", "jr-pad-dlabel", `Print / email · ${paper.name}`));
      db.appendChild(resultsPage(tool, paper, targets, rerender));
      det.append(dh, db); screen.appendChild(det);
    } else if (s.page === "bank") {
      dh.appendChild(mk("span", "jr-pad-dlabel", "Rubric bank · Paper Grader"));
      db.appendChild(bankPage(tool, paper, rerender, s));
      det.append(dh, db); screen.appendChild(det);
    } else if (s.level === "papers") {
      // index: the papers to grade
      const list = mk("div", "jr-pad-list");
      const lh = mk("div", "jr-pad-listhead"); lh.append(mk("span", "", "Papers"), mk("span", "pg-prog", String(cfg.papers.length)));
      const rowsEl = mk("div", "jr-pad-rows pg-rows");
      const stats = (p) => { const ts = S.paperTargets(p), done = ts.filter((t) => S.paperResult(p, t.key).total !== null);
        const pcts = done.map((t) => { const r = S.paperResult(p, t.key); return r.max > 0 ? (r.total / r.max) * 100 : null; }).filter((x) => x !== null);
        return { n: ts.length, done: done.length, avg: pcts.length ? Math.round(pcts.reduce((a, x) => a + x, 0) / pcts.length) : null }; };
      cfg.papers.forEach((p, i) => {
        const k = stats(p), on = p.id === s.paperId;
        const r = mk("div", `jr-pad-row jr-pad-full pg-paperrow${on ? " on" : ""}${k.n && k.done === k.n ? " pg-done" : ""}`);
        r.tabIndex = 0; r.setAttribute("role", "button"); r.setAttribute("aria-pressed", String(on));
        const top = mk("span", "jr-pad-rowtop");
        top.append(mk("span", "jr-pad-n", String(i + 1).padStart(2, "0")), mk("span", "jr-pad-d", `${k.done}/${k.n} graded`));
        const grade = b("Grade ▸", () => { s.paperId = p.id; s.sel = null; s.level = "students"; if (p.collect) UP.cache.delete(p.collect.token); rerender(); }, "jr-pad-new pg-gradebtn", `Grade “${p.name}”: the index lists your ${p.by === "groups" ? "groups" : "students"}`);
        top.appendChild(grade);
        r.append(top, mk("span", "jr-pad-t", p.name), mk("span", "jr-pad-s", [p.by === "groups" ? "by group" : "by student", plural(p.rubrics.length, "rubric"), k.avg !== null ? `average ${k.avg}%` : ""].filter(Boolean).join(" · ")));
        const pick = () => { if (s.paperId === p.id) return; s.paperId = p.id; s.sel = null; rerender(); };
        r.addEventListener("click", pick);
        r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
        rowsEl.appendChild(r);
      });
      list.append(lh, rowsEl);
      dh.append(mk("span", "jr-pad-dlabel", `Paper information · ${paper.name}`), b("Grade this paper ▸", () => { s.sel = null; s.level = "students"; if (paper.collect) UP.cache.delete(paper.collect.token); rerender(); }, "jr-pad-new pg-dhgrade"));
      db.appendChild(paperInfo(tool, paper, stats(paper), rerender, s));
      det.append(dh, db);
      screen.append(list, det);
    } else {
      // index: students / groups in the open paper
      const list = mk("div", "jr-pad-list");
      const lh = mk("div", "jr-pad-listhead pg-lh");
      lh.append(b("◂ Papers", () => { s.level = "papers"; rerender(); }, "jr-pad-back", "Back to the list of papers"), mk("span", "pg-lhname", paper.name), mk("span", "pg-prog", `${graded}/${targets.length}`));
      const rowsEl = mk("div", "jr-pad-rows pg-rows");
      if (!targets.length) rowsEl.appendChild(mk("div", "jr-blank jr-pad-empty", paper.by === "groups" ? "No groups yet: give desks group numbers in the Seating Chart." : "No students on the Roster yet."));
      targets.forEach((t) => {
        const on = t.key === s.sel, done = S.paperResult(paper, t.key).total !== null;
        const r = mk("button", `jr-pad-row jr-pad-full${on ? " on" : ""}${done ? " pg-done" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(on)); r.dataset.key = t.key;
        const top = mk("span", "jr-pad-rowtop");
        top.append(mk("span", "jr-pad-n", t.n ? (paper.by === "groups" ? `G${t.n}` : `#${t.n}`) : "—"), mk("span", "jr-pad-d", done ? "✓ graded" : ""));
        if ((paper.comments[t.key] || "").trim()) top.appendChild(mk("span", "jr-pad-task", "✎"));
        if (paper.collect && UP.cached(paper)) {
          const sent = UP.rowsFor(paper, t).filter((x) => x.row);
          if (sent.length) top.appendChild(mk("span", `jr-pad-task pg-sent${sent.some((x) => x.row.full_request) ? " pg-req" : ""}`, sent.some((x) => x.row.full_request) ? "📎 full photo asked" : "📎 sent"));
        }
        const t2 = mk("span", "jr-pad-t pg-tname"); t2.appendChild(mk("span", "", t.label));
        if (t.pron) t2.appendChild(mk("span", "pg-pron", t.pron));
        const info = paper.by === "groups" ? t.sub : t.sid ? `ID ${t.sid}` : "";
        r.append(top, t2);
        if (info) r.appendChild(mk("span", "jr-pad-s pg-info", info));
        r.appendChild(mk("span", "jr-pad-s pg-score", scoreLine(paper, t.key)));
        r.addEventListener("click", () => { s.sel = t.key; s.ri = 0; flushNow(); rerender(); });
        rowsEl.appendChild(r);
      });
      list.append(lh, rowsEl);
      const target = targets.find((t) => t.key === s.sel);
      const i = targets.indexOf(target);
      const nav = mk("span", "pg-nav");
      nav.append(b("◂", () => { if (i > 0) { s.sel = targets[i - 1].key; s.ri = 0; flushNow(); rerender(); } }, "jr-pad-back", "Previous"), b("▸", () => { if (i < targets.length - 1) { s.sel = targets[i + 1].key; s.ri = 0; flushNow(); rerender(); } }, "jr-pad-back", "Next"));
      const fsb = b("⛶ Full screen", () => { s.full = true; enterFullscreen(container); rerender(); }, "jr-pad-new pg-fsbtn", "Full-screen grading: the student's work on one half of the screen, the rubrics on the other (⇄ Arrange chooses which goes where)");
      if (!target) fsb.disabled = true;
      dh.append(mk("span", "jr-pad-dlabel", "Rating"), nav, fsb);
      if (target) db.appendChild(ratePage(tool, paper, target, targets, s, rerender));
      else db.appendChild(mk("p", "hint", "Pick a student in the index."));
      det.append(dh, db);
      screen.append(list, det);
      requestAnimationFrame(() => { rowsEl.scrollTop = keepIdx; const on = rowsEl.querySelector(".on"); if (on && (on.offsetTop < rowsEl.scrollTop || on.offsetTop > rowsEl.scrollTop + rowsEl.clientHeight - 40)) on.scrollIntoView({ block: "nearest" }); });
    }
    stack.appendChild(screen);
    if (keepScroll && keepScroll[0] === db.dataset.k) requestAnimationFrame(() => { db.scrollTop = keepScroll[1]; });

    // ----- Foot (no pills: the index lists the papers) -----
    const foot = mk("div", "jr-stage-foot");
    const at = cfg.papers.findIndex((p) => p.id === s.paperId);
    foot.append(mk("span", "", "Link"), mk("span", "", s.level === "students" && paper ? paper.name : ""), mk("span", "", at >= 0 ? `Paper ${at + 1} of ${cfg.papers.length}` : "No papers"));
    wrap.append(head, stack, foot);
    container.appendChild(wrap);
    fitSoon();
  }

  // browser full screen (hides the browser's bars) when allowed; the page fills the window either way
  function enterFullscreen(el) { try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (e) {} }
  function leaveFullscreen(el) { try { if (document.fullscreenElement && (!el || document.fullscreenElement === el)) document.exitFullscreen().catch(() => {}); } catch (e) {} }

  // ----- the rating screen: one student's (or group's) paper -----
  function ratePage(tool, paper, target, targets, s, rerender) {
    const full = !!s.full;
    const box = mk("div", full ? "pg-rate pg-fullrate pg-body" : "pg-rate");
    if (full) box.dataset.k = `${tool.id}|${paper.id}|full|${target.key}`;
    const progText = () => `${targets.filter((t) => S.paperResult(paper, t.key).total !== null).length}/${targets.length} graded`;
    const who = mk("div", "pg-who");
    who.append(mk("div", "pg-name", target.label), mk("div", "pg-whosub", paper.by === "groups" ? target.sub : [target.n ? `#${target.n}` : "", target.pron, target.sid ? `ID ${target.sid}` : ""].filter(Boolean).join(" · ")));
    const tot = mk("div", "pg-total", scoreLine(paper, target.key));
    who.appendChild(tot);
    if (!full) box.appendChild(who);
    const sc = paper.scores[target.key] || {};
    const touched = () => {
      if (Object.keys(sc).length) paper.scores[target.key] = sc;
      if (!Object.keys(sc).length) { delete paper.scores[target.key]; delete paper.gradedAt[target.key]; } else paper.gradedAt[target.key] = new Date().toISOString();
      tot.textContent = scoreLine(paper, target.key);
      refreshIndex(box.closest(".pg-pad"), paper, targets);
      if (full) { const pr = box.querySelector(".pg-fprog"); if (pr) pr.textContent = progText(); }
      flush();
    };
    const weighted = paper.rubrics.some((r) => r.weight !== null);

    // rubrics
    const rl = mk("div", "pg-rubrics");
    const kbRows = []; // { entry, row, draw } — for keyboard rating
    if (!paper.rubrics.length) rl.appendChild(mk("p", "hint", "No rubrics on this paper yet: add one below (from the bank, or type a new one)."));
    paper.rubrics.forEach((entry, ri) => {
      const row = mk("div", "pg-rub");
      const top = mk("div", "pg-rubtop");
      const txt = mk("div", "pg-rubtext", rubricText(entry));
      txt.title = "Double-click to edit this rubric's wording (in the bank: every paper using it changes)";
      txt.addEventListener("dblclick", async () => {
        const r = PaperRubricBank.find(entry.rubricId); if (!r) return;
        const t = prompt("Rubric wording (shared by every paper that uses it):", r.text); if (t === null) return;
        PaperRubricBank.setText(r.id, t.trim()); await saveBank(); rerender();
      });
      const meta = mk("div", "pg-rubmeta");
      const ps = mk("select"); ps.title = "Points this rubric is worth";
      for (let n = 1; n <= MAX_POINTS; n++) { const o = mk("option", "", `out of ${n}`); o.value = String(n); ps.appendChild(o); }
      ps.value = String(entry.points);
      ps.addEventListener("change", () => {
        entry.points = Number(ps.value);
        Object.values(paper.scores).forEach((m) => { if (typeof m[entry.id] === "number" && m[entry.id] > entry.points) m[entry.id] = entry.points; });
        flushNow(); rerender();
      });
      const wi = mk("input"); wi.type = "number"; wi.min = "0"; wi.max = "100"; wi.step = "1"; wi.placeholder = "—"; wi.title = "Weight: the percentage this rubric counts for in the total (leave every weight blank to simply add the points up)";
      wi.value = entry.weight === null ? "" : String(entry.weight);
      wi.addEventListener("change", () => { const v = wi.value.trim(); entry.weight = v === "" ? null : Math.max(0, Math.min(100, Number(v) || 0)); flushNow(); rerender(); });
      const wl = mk("label", "pg-w"); wl.append(wi, mk("span", "", "%"));
      const up = b("↑", () => { if (ri > 0) { [paper.rubrics[ri - 1], paper.rubrics[ri]] = [paper.rubrics[ri], paper.rubrics[ri - 1]]; flushNow(); rerender(); } }, "btn btn-ghost btn-small pg-mini", "Move up");
      const rm = b("✕", () => {
        const used = Object.values(paper.scores).some((m) => m[entry.id] !== undefined);
        if (used && !confirm("Take this rubric off this paper? Scores given for it on this paper are removed (it stays in the bank).")) return;
        paper.rubrics.splice(ri, 1); Object.values(paper.scores).forEach((m) => delete m[entry.id]); flushNow(); rerender();
      }, "btn btn-ghost btn-small pg-mini cmq-danger", "Remove from this paper");
      meta.append(ps, wl, up, rm);
      top.append(txt, meta);
      // score buttons 0..points, E (exempt), clear
      const btns = mk("div", "pg-scores");
      const cur = sc[entry.id];
      const draw = () => btns.querySelectorAll("button").forEach((x) => x.classList.toggle("on", String(sc[entry.id]) === x.dataset.v));
      for (let n = 0; n <= entry.points; n++) {
        const x = b(String(n), () => { sc[entry.id] = n; draw(); touched(); }, "pg-sb"); x.dataset.v = String(n); btns.appendChild(x);
      }
      const ex = b("E", () => { sc[entry.id] = "E"; draw(); touched(); }, "pg-sb pg-sbE", "Exempt: leave this rubric out of this student's total"); ex.dataset.v = "E"; btns.appendChild(ex);
      btns.appendChild(b("clear", () => { delete sc[entry.id]; draw(); touched(); }, "pg-sb pg-sbclr", "No score for this rubric"));
      if (cur !== undefined) draw();
      row.append(top, btns);
      rl.appendChild(row);
      kbRows.push({ entry, row, draw });
    });
    const rubBlk = mk("div", "pg-rubblk");
    rubBlk.appendChild(rl);
    if (weighted) {
      const sum = paper.rubrics.reduce((a, r) => a + (r.weight > 0 ? r.weight : 0), 0);
      if (Math.round(sum) !== 100) rubBlk.appendChild(mk("p", "pg-warn", `Weights add up to ${round(sum)}% (they should add up to 100%). A rubric with no weight doesn't count while any weight is set.`));
    }

    // add a rubric: from the bank, or a brand-new one
    const add = mk("div", "pg-add");
    const pick = mk("select");
    const unused = PaperRubricBank.rubrics.filter((r) => !paper.rubrics.some((e) => e.rubricId === r.id));
    const o0 = mk("option", "", unused.length ? "+ Add a rubric from the bank…" : "(every bank rubric is on this paper)"); o0.value = ""; pick.appendChild(o0);
    unused.forEach((r) => { const o = mk("option", "", r.text || "(no description yet)"); o.value = r.id; pick.appendChild(o); });
    pick.disabled = !unused.length;
    pick.addEventListener("change", () => {
      if (!pick.value) return;
      if (paper.rubrics.length >= MAX_RUBRICS_PER_PAPER) { alert(`A paper can have up to ${MAX_RUBRICS_PER_PAPER} rubrics.`); return; }
      paper.rubrics.push({ id: uid("pr"), rubricId: pick.value, points: 5, weight: null }); flushNow(); rerender();
    });
    const nt = mk("input"); nt.type = "text"; nt.placeholder = "New rubric, e.g. “Clear thesis statement”";
    const make = async () => {
      const t = nt.value.trim(); if (!t) { nt.focus(); return; }
      if (paper.rubrics.length >= MAX_RUBRICS_PER_PAPER) { alert(`A paper can have up to ${MAX_RUBRICS_PER_PAPER} rubrics.`); return; }
      let r; try { r = PaperRubricBank.add(); } catch (e) { alert(e.message); return; }
      PaperRubricBank.setText(r.id, t); await saveBank();
      paper.rubrics.push({ id: uid("pr"), rubricId: r.id, points: 5, weight: null }); flushNow(); rerender();
    };
    nt.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); make(); } });
    add.append(pick, nt, b("+ New rubric", make, "btn btn-ghost btn-small", "Adds it to the bank and to this paper"));
    rubBlk.appendChild(add);

    // comment
    const cl = mk("label", "pg-comment");
    cl.appendChild(mk("span", "", "Comment"));
    const ta = mk("textarea"); ta.rows = 4; ta.placeholder = "Comment for this student (printed and emailed with the scores)…";
    ta.value = paper.comments[target.key] || "";
    ta.addEventListener("input", () => { const v = ta.value; if (v.trim()) paper.comments[target.key] = v; else delete paper.comments[target.key]; refreshIndex(box.closest(".pg-pad"), paper, targets); flush(); });
    cl.appendChild(ta);
    const hasLink = UP.asks(paper) && paper.collect && paper.collect.token;
    if (!full) { box.append(rubBlk, cl); if (hasLink) box.appendChild(workBlock(paper, target, rerender)); }

    const i = targets.indexOf(target);
    const nx = mk("div", "pg-next");
    const kbHint = mk("span", "pg-kbhint");
    nx.appendChild(kbHint);
    if (i < targets.length - 1) nx.appendChild(b(`Next: ${targets[i + 1].label} ▸`, () => { s.sel = targets[i + 1].key; s.ri = 0; flushNow(); rerender(); }, "btn btn-primary btn-small"));
    else nx.appendChild(mk("span", "hint", "That's the last one."));
    if (!full) box.appendChild(nx);
    else fullLayout(box, { tool, paper, target, targets, s, rerender, who, rubBlk, cl, nx, hasLink, i, progText });

    // ----- keyboard rating: click in the box (yellow outline) to score with the keys -----
    // numbers score the outlined rubric (10 and up: type the digits in turn, e.g. 1 then 4 = 14) · Enter = next rubric
    // (after the last: the next student) · ↓ → next student · ↑ ← previous · E exempt · Backspace clear · Esc stop
    box.tabIndex = 0;
    const setActive = (ri, quiet) => { // quiet: a mouse click (don't scroll the page under the pointer)
      s.ri = Math.max(0, Math.min(kbRows.length - 1, ri || 0)); s.buf = "";
      kbRows.forEach((x, k) => x.row.classList.toggle("pg-kbrub", !!s.kb && k === s.ri));
      const r = kbRows[s.ri]; if (s.kb && r && !quiet) r.row.scrollIntoView({ block: "nearest" });
    };
    const setKb = (on, quiet) => {
      s.kb = on; box.classList.toggle("pg-kb", on);
      kbHint.textContent = on ? "Keys: numbers score · Enter next rubric · ↓ → next student · ↑ ← previous · E exempt · Backspace clear · Esc stop" : "Click inside this box to rate with the keyboard.";
      setActive(s.ri, quiet);
    };
    const go = (d) => {
      const j = i + d; if (j < 0 || j >= targets.length) return;
      flushNow(); s.sel = targets[j].key; s.ri = 0; rerender();
    };
    const put = (v) => {
      const r = kbRows[s.ri]; if (!r) return;
      if (v === null) delete sc[r.entry.id]; else sc[r.entry.id] = v;
      r.draw(); touched();
    };
    box.addEventListener("mousedown", (e) => {
      const idx = kbRows.findIndex((x) => x.row.contains(e.target));
      if (idx >= 0) s.ri = idx;
      if (!s.kb) setKb(true, true); else setActive(s.ri, true);
      if (e.target.closest(".pg-arrange")) return;
      if (!e.target.closest("input, textarea, select, button, a, img, .pg-typed")) { e.preventDefault(); box.focus({ preventScroll: true }); }
    });
    box.addEventListener("keydown", (e) => {
      if (!s.kb || e.metaKey || e.ctrlKey || e.altKey || e.target.closest(".pg-arrange")) return;
      if (e.target.closest("input, textarea, select")) { if (e.key === "Escape") { e.target.blur(); box.focus({ preventScroll: true }); } return; } // typing a comment or a weight
      const k = e.key;
      if (k === "ArrowDown" || k === "ArrowRight") { e.preventDefault(); go(1); }
      else if (k === "ArrowUp" || k === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (/^[0-9]$/.test(k)) {
        e.preventDefault();
        const r = kbRows[s.ri]; if (!r) return;
        let cand = (s.buf && s.buf !== "0" ? s.buf : "") + k;
        if (Number(cand) > r.entry.points) cand = k; // too big to continue: start again with this digit
        if (Number(cand) > r.entry.points) return;
        s.buf = cand; put(Number(cand));
      } else if (k === "Enter") {
        e.preventDefault();
        if (s.ri < kbRows.length - 1) setActive(s.ri + 1); else go(1);
      } else if (k === "e" || k === "E") { e.preventDefault(); s.buf = ""; put("E"); }
      else if (k === "Backspace" || k === "Delete") { e.preventDefault(); s.buf = ""; put(null); }
      else if (k === "Escape") { e.preventDefault(); setKb(false); box.blur(); }
    });
    const outside = (e) => {
      if (!box.isConnected) { document.removeEventListener("mousedown", outside, true); return; }
      if (s.kb && !box.contains(e.target) && !e.target.closest(".pg-lightbox")) setKb(false, true);
    };
    document.addEventListener("mousedown", outside, true);
    requestAnimationFrame(() => { setKb(!!s.kb, !s.kb); if (s.kb) box.focus({ preventScroll: true }); });
    return box;
  }

  /** Full-screen grading: a top bar, then the blocks in two halves as the user arranged them (GradePrefs.layout). */
  function fullLayout(box, o) {
    const { paper, target, targets, s, rerender, who, rubBlk, cl, nx, hasLink, i, progText } = o;
    const go = (j) => { if (j < 0 || j >= targets.length) return; flushNow(); s.sel = targets[j].key; s.ri = 0; rerender(); };
    // top bar: student, total, moving between students, the tools
    const bar = mk("div", "pg-fbar");
    const left = mk("div", "pg-fbarwho");
    left.append(mk("span", "pg-fpaper", paper.name), who);
    const ctl = mk("div", "pg-fbarctl");
    const pick = mk("select"); pick.title = "Go to a student";
    targets.forEach((t, k) => { const op = mk("option", "", `${t.n ? (paper.by === "groups" ? `G${t.n}` : `#${t.n}`) + " " : ""}${t.label}${S.paperResult(paper, t.key).total !== null ? " ✓" : ""}`); op.value = String(k); pick.appendChild(op); });
    pick.value = String(i); pick.addEventListener("change", () => go(Number(pick.value)));
    ctl.append(mk("span", "pg-fprog", progText()),
      b("◂", () => go(i - 1), "btn btn-ghost btn-small", "Previous"), pick, b("▸", () => go(i + 1), "btn btn-ghost btn-small", "Next"));
    if (hasLink) ctl.appendChild(b("↻ Check for new work", async () => { try { await UP.rows(paper, true); } catch (e) {} rerender(); }, "btn btn-ghost btn-small"));
    ctl.append(b("⇄ Arrange", () => box.appendChild(arrangePanel(rerender)), "btn btn-ghost btn-small", "Choose which blocks go on the left and the right (kept for every paper)"),
      b("✕ Exit full screen", () => { s.full = false; leaveFullscreen(box.parentElement); rerender(); }, "btn btn-primary btn-small"));
    bar.append(left, ctl);
    // the blocks this paper uses
    const used = { rubrics: true, comment: true, textboxes: paper.extras.boxes.length > 0, photos: paper.extras.shots.length > 0 };
    const make = (id) => {
      if (!used[id]) return null;
      const name = (LAYOUT_BLOCKS.find((x) => x[0] === id) || [id, id])[1];
      const sec = mk("section", `pg-fblk pg-fb-${id}`);
      sec.appendChild(mk("h3", "pg-fblkhead", name));
      if (id === "rubrics") sec.appendChild(rubBlk);
      else if (id === "comment") { cl.firstChild.remove(); sec.appendChild(cl); }
      else if (!hasLink) sec.appendChild(mk("p", "hint", "No QR form yet: open one in the paper's information (QR form manager)."));
      else sec.appendChild(workBlock(paper, target, rerender, id));
      return sec;
    };
    const L = GradePrefs.layout;
    const lc = mk("div", "pg-col pg-col-left"), rc = mk("div", "pg-col pg-col-right");
    L.left.forEach((id) => { const x = make(id); if (x) lc.appendChild(x); });
    L.right.forEach((id) => { const x = make(id); if (x) rc.appendChild(x); });
    const cols = mk("div", "pg-cols");
    [lc, rc].forEach((c) => { if (c.childNodes.length) cols.appendChild(c); });
    if (cols.childNodes.length === 1) cols.classList.add("one");
    (rc.childNodes.length ? rc : lc).appendChild(nx);
    box.append(bar, cols);
  }
  /** ⇄ Arrange: move blocks between the two halves and up/down. Saved for this user, for every paper. */
  function arrangePanel(rerender) {
    const ov = mk("div", "pg-arrange");
    const card = mk("div", "pg-arrcard");
    const L = { left: GradePrefs.layout.left.slice(), right: GradePrefs.layout.right.slice() };
    const name = (id) => (LAYOUT_BLOCKS.find((x) => x[0] === id) || [id, id])[1];
    const body = mk("div", "pg-arrcols");
    const draw = () => {
      body.textContent = "";
      [["left", "Left half"], ["right", "Right half"]].forEach(([side, label]) => {
        const col = mk("div", "pg-arrcol");
        col.appendChild(mk("h4", "", label));
        if (!L[side].length) col.appendChild(mk("p", "hint", "Empty: the other half fills the screen."));
        L[side].forEach((id, k) => {
          const it = mk("div", "pg-arritem");
          const other = side === "left" ? "right" : "left";
          const mv = (d) => { const a = L[side], j = k + d; if (j < 0 || j >= a.length) return; [a[k], a[j]] = [a[j], a[k]]; draw(); };
          it.append(
            side === "right" ? b("◂", () => { L[side].splice(k, 1); L[other].push(id); draw(); }, "btn btn-ghost btn-small", "Move to the left half") : mk("span"),
            mk("span", "pg-arrname", name(id)),
            b("↑", () => mv(-1), "btn btn-ghost btn-small pg-mini", "Up"), b("↓", () => mv(1), "btn btn-ghost btn-small pg-mini", "Down"),
            side === "left" ? b("▸", () => { L[side].splice(k, 1); L[other].push(id); draw(); }, "btn btn-ghost btn-small", "Move to the right half") : mk("span"));
          col.appendChild(it);
        });
        body.appendChild(col);
      });
    };
    draw();
    const close = () => ov.remove();
    const foot = mk("div", "pg-arrfoot");
    foot.append(b("Reset", () => { L.left = LAYOUT_DEFAULT.left.slice(); L.right = LAYOUT_DEFAULT.right.slice(); draw(); }, "btn btn-ghost btn-small", "Back to: work on the left, rubrics and comment on the right"),
      b("Cancel", close, "btn btn-ghost btn-small"),
      b("Save arrangement", async () => { GradePrefs.layout = GradePrefs.norm(L); close(); await GradePrefs.save(); rerender(); }, "btn btn-primary btn-small"));
    card.append(mk("h3", "", "Arrange full-screen grading"), mk("p", "hint", "Choose what goes on each half of the screen. This is kept for all your papers until you arrange it again."), body, foot);
    ov.appendChild(card);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
    requestAnimationFrame(() => { const x = card.querySelector("button"); if (x) x.focus(); });
    return ov;
  }

  /** The highlighted paper's information: a header (stats, name, rate by), then a list of sections —
   *  Rubrics · Textboxes · Photo uploads · QR form manager (opens once the paper has a textbox or a photo box). */
  function paperInfo(tool, paper, k, rerender, s) {
    const box = mk("div", "pg-info-page");
    // ----- header: stats + name + rate by -----
    const targets = S.paperTargets(paper);
    const res = targets.map((t) => S.paperResult(paper, t.key)).filter((r) => r.total !== null && r.max > 0);
    const pcts = res.map((r) => (r.total / r.max) * 100);
    const head = mk("div", "pg-infohead");
    const stat = mk("div", "pg-stats");
    const tile = (label, val) => { const d = mk("div", "pg-stat"); d.append(mk("span", "pg-statv", val), mk("span", "pg-statl", label)); stat.appendChild(d); };
    tile("graded", `${k.done} / ${k.n}`);
    tile("average", pcts.length ? `${Math.round(pcts.reduce((a, x) => a + x, 0) / pcts.length)}%` : "—");
    tile("highest", pcts.length ? `${Math.round(Math.max(...pcts))}%` : "—");
    tile("lowest", pcts.length ? `${Math.round(Math.min(...pcts))}%` : "—");
    tile("comments", String(targets.filter((t) => (paper.comments[t.key] || "").trim()).length));
    const meta = mk("div", "pg-infometa");
    const nm = mk("input"); nm.type = "text"; nm.value = paper.name; nm.title = "Paper name";
    nm.addEventListener("change", () => { if (!nm.value.trim()) { nm.value = paper.name; return; } paper.name = nm.value.trim(); flushNow(); if (paper.collect && paper.collect.token) UP.update(paper).catch(() => {}); rerender(); });
    const by = mk("span", "pg-seg");
    [["students", "Students"], ["groups", "Groups"]].forEach(([key, l]) => {
      const x = b(l, () => {
        if (paper.by === key) return;
        if (Object.keys(paper.scores).length && !confirm(`Rate this paper by ${key} instead? Scores already given stay saved but only show again if you switch back.`)) return;
        paper.by = key; flushNow(); rerender();
      }, `btn btn-small ${paper.by === key ? "btn-primary" : "btn-ghost"}`, key === "groups" ? "One rating per Seating Chart group" : "One rating per student");
      x.setAttribute("aria-pressed", String(paper.by === key)); by.appendChild(x);
    });
    const lab = (t, x) => { const l = mk("label", "pg-inl"); l.append(mk("span", "", t), x); return l; };
    meta.append(lab("Name", nm), lab("Rate by", by),
      b("Delete paper", () => { if (!confirm(`Delete "${paper.name}"? Its ratings and comments are removed, and Main Scores items pulling from it lose those scores.`)) return; S.removePaper(tool.id, paper.id); flushNow(); rerender(); }, "btn btn-ghost btn-small cmq-danger"));
    head.append(stat, meta);
    box.appendChild(head);

    // ----- the four quadrants -----
    const grid = mk("div", "pg-quads");
    let qn = 0;
    const quad = (title, cls) => {
      const key = (cls || "").split(" ").filter((c) => /^pg-q-(rub|text|photo|qr)$/.test(c))[0] || title;
      const q = mk("section", `pg-quad ${cls || ""}${shutSecs.has(key) ? " shut" : ""}`); const h = mk("div", "pg-quadhead");
      const tg = mk("button", "pg-quadtoggle"); tg.type = "button";
      const setT = () => { const shut = q.classList.contains("shut"); tg.title = shut ? "Expand" : "Collapse"; tg.setAttribute("aria-expanded", String(!shut)); tg.firstChild.textContent = shut ? "▸" : "▾"; };
      tg.append(mk("span", "pg-quadchev", ""), mk("span", "pg-quadnum", String(++qn)), mk("span", "pg-quadtitle", title));
      tg.addEventListener("click", () => { q.classList.toggle("shut"); if (q.classList.contains("shut")) shutSecs.add(key); else shutSecs.delete(key); saveShut(); setT(); });
      setT();
      h.appendChild(tg); const body = mk("div", "pg-quadbody"); q.append(h, body); grid.appendChild(q); return { q, h, body };
    };
    const syncLink = () => { if (paper.collect && paper.collect.token) UP.update(paper).catch(() => {}); };

    // 1. Rubrics: which set / rubrics this paper uses, with points and weights; Edit opens the bank
    const R = quad("Rubrics", "pg-q-rub");
    R.h.appendChild(b("Edit", () => { s.page = "bank"; s.bankFrom = paper.id; rerender(); }, "btn btn-primary btn-small", "Open the rubric bank: choose a whole set, edit a set, or pick single rubrics"));
    R.body.appendChild(mk("p", "pg-setline", setSummary(paper)));
    if (!paper.rubrics.length) R.body.appendChild(mk("p", "hint", "No rubrics yet: press Edit to choose a set from the bank, or pick single rubrics."));
    else {
      const tb = mk("table", "pg-rubtable");
      const hr = mk("tr"); ["Rubric", "Out of", "Weight", "Avg", ""].forEach((x) => hr.appendChild(mk("th", "", x))); tb.appendChild(hr);
      paper.rubrics.forEach((e, i) => {
        const tr = mk("tr");
        const ps = mk("select");
        for (let n = 1; n <= MAX_POINTS; n++) { const o = mk("option", "", String(n)); o.value = String(n); ps.appendChild(o); }
        ps.value = String(e.points);
        ps.addEventListener("change", () => { e.points = Number(ps.value); Object.values(paper.scores).forEach((m) => { if (typeof m[e.id] === "number" && m[e.id] > e.points) m[e.id] = e.points; }); flushNow(); rerender(); });
        const wi = mk("input"); wi.type = "number"; wi.min = "0"; wi.max = "100"; wi.placeholder = "—"; wi.value = e.weight === null ? "" : String(e.weight);
        wi.addEventListener("change", () => { const v = wi.value.trim(); e.weight = v === "" ? null : Math.max(0, Math.min(100, Number(v) || 0)); flushNow(); rerender(); });
        const wl = mk("label", "pg-w"); wl.append(wi, mk("span", "", "%"));
        const vals = targets.map((t) => (paper.scores[t.key] || {})[e.id]).filter((v) => typeof v === "number");
        const ctl = mk("td", "pg-rubctl");
        ctl.append(b("↑", () => { if (i > 0) { [paper.rubrics[i - 1], paper.rubrics[i]] = [paper.rubrics[i], paper.rubrics[i - 1]]; flushNow(); rerender(); } }, "btn btn-ghost btn-small pg-mini", "Move up"),
          b("✕", () => {
            if (Object.values(paper.scores).some((m) => m[e.id] !== undefined) && !confirm("Take this rubric off this paper? Scores given for it on this paper are removed (it stays in the bank).")) return;
            paper.rubrics.splice(i, 1); Object.values(paper.scores).forEach((m) => delete m[e.id]); flushNow(); rerender();
          }, "btn btn-ghost btn-small pg-mini cmq-danger", "Take off this paper"));
        const t1 = mk("td"), t2 = mk("td"), t3 = mk("td");
        t1.appendChild(mk("span", "", rubricText(e))); t2.appendChild(ps); t3.appendChild(wl);
        tr.append(t1, t2, t3, mk("td", "pg-avg", vals.length ? String(round(vals.reduce((a, x) => a + x, 0) / vals.length)) : "—"), ctl);
        tb.appendChild(tr);
      });
      R.body.appendChild(tb);
      if (paper.rubrics.some((r) => r.weight !== null)) {
        const sum = paper.rubrics.reduce((a, r) => a + (r.weight > 0 ? r.weight : 0), 0);
        R.body.appendChild(mk("p", Math.round(sum) === 100 ? "hint" : "pg-warn", `Weights add up to ${round(sum)}%${Math.round(sum) === 100 ? "." : " (they should add up to 100%)."}`));
      } else R.body.appendChild(mk("p", "hint", "No weights: the points are simply added up. Give weights (%) to make some rubrics count more."));
    }

    const field = (label, el) => { const l = mk("label", "pg-field"); l.append(mk("span", "", label), el); return l; };
    const changed = () => { flushNow(); syncLink(); };

    // 2. Textboxes and 3. Photo uploads: each a list of boxes made from your templates (up to 10 each); every box
    // can be renamed and its instructions changed here; "Save as template" keeps one for later papers.
    const boxList = (kind) => {
      const isText = kind === "text";
      const list = isText ? paper.extras.boxes : paper.extras.shots;
      const Q = quad(isText ? "Textboxes" : "Photo uploads", `${isText ? "pg-q-text" : "pg-q-photo"}${list.length ? " on" : ""}`);
      const usedPhotos = () => paper.extras.shots.reduce((a, x) => a + x.pages, 0);
      const count = mk("span", "pg-boxcount", isText ? `${list.length} of ${MAX_BOXES}` : `${list.length} box${list.length === 1 ? "" : "es"} · ${usedPhotos()} of ${MAX_PHOTOS} photos`);
      Q.h.appendChild(count);
      Q.body.appendChild(mk("p", "hint", isText
        ? "Boxes students type into on their phone (through the QR form), in this order. You see what they typed on the rating screen."
        : "Photos students take on their phone (through the QR form), one box at a time. Photos are shrunk on the phone (still readable); you can ask one student for a full-quality photo. They go to your Google Drive: GradingGrid Student Uploads / course / paper."));
      list.forEach((x, k) => {
        const row = mk("div", "pg-box");
        const top = mk("div", "pg-boxtop");
        const ti = mk("input"); ti.type = "text"; ti.className = "pg-boxtitle"; ti.value = x.title; ti.maxLength = 80; ti.title = "The box's title (students see it)";
        ti.addEventListener("change", () => { x.title = ti.value.trim() || x.title; ti.value = x.title; changed(); });
        top.append(mk("span", "pg-boxn", String(k + 1)), ti);
        if (isText) {
          const sz = mk("select"); sz.title = "Size of the box on the phone";
          [["small", "Small"], ["normal", "Normal"], ["large", "Large"]].forEach(([v, l]) => { const o = mk("option", "", l); o.value = v; sz.appendChild(o); });
          sz.value = x.size; sz.addEventListener("change", () => { x.size = sz.value; changed(); });
          const mw = mk("input"); mw.type = "number"; mw.min = "0"; mw.max = "2000"; mw.placeholder = "—"; mw.value = x.minWords ? String(x.minWords) : ""; mw.className = "pg-boxnum"; mw.title = "Minimum words (the phone reminds them; optional)";
          mw.addEventListener("change", () => { x.minWords = Math.max(0, Math.min(2000, Number(mw.value) || 0)); mw.value = x.minWords ? String(x.minWords) : ""; changed(); });
          top.append(sz, field("min. words", mw));
        } else {
          const pg = mk("select"); pg.title = "How many photos (pages) this box takes";
          for (let n = 1; n <= MAX_PHOTOS; n++) { const o = mk("option", "", `${n} photo${n === 1 ? "" : "s"}`); o.value = String(n); o.disabled = usedPhotos() - x.pages + n > MAX_PHOTOS; pg.appendChild(o); }
          pg.value = String(x.pages); pg.addEventListener("change", () => { x.pages = Number(pg.value); changed(); rerender(); });
          top.appendChild(pg);
        }
        top.append(
          b("↑", () => { if (k > 0) { [list[k - 1], list[k]] = [list[k], list[k - 1]]; changed(); rerender(); } }, "btn btn-ghost btn-small pg-mini", "Move up"),
          b("Save as template", async () => {
            const t = GradePrefs.templates[kind];
            const same = t.findIndex((y) => y.title === x.title);
            const copy = isText ? normTextBox(x) : normPhotoBox(x);
            if (same >= 0) { if (!confirm(`Replace your template "${x.title}" with this box?`)) return; t[same] = copy; } else t.push(copy);
            await GradePrefs.save(); rerender();
          }, "btn btn-ghost btn-small", "Keep this box (title, instructions and settings) as a template for later papers"),
          b("✕", () => { if (!confirm(`Remove "${x.title}" from this paper's QR form? What students already sent in it stays in Supabase but isn't shown.`)) return; list.splice(k, 1); changed(); rerender(); }, "btn btn-ghost btn-small pg-mini cmq-danger", "Remove this box"));
        const pr = mk("textarea"); pr.rows = 2; pr.placeholder = "Instructions above the box (optional)"; pr.value = x.prompt;
        pr.addEventListener("change", () => { x.prompt = pr.value; changed(); });
        row.append(top, pr);
        Q.body.appendChild(row);
      });
      // add: from a template, or a blank box
      const add = mk("div", "pg-boxadd");
      const full = isText ? list.length >= MAX_BOXES : usedPhotos() >= MAX_PHOTOS;
      const sel = mk("select"); sel.title = "Template";
      GradePrefs.templates[kind].forEach((t, n) => { const o = mk("option", "", t.title); o.value = String(n); sel.appendChild(o); });
      const blank = mk("option", "", isText ? "Blank textbox" : "Blank photo box"); blank.value = "blank"; sel.appendChild(blank);
      const addBtn = b(isText ? "+ Add textbox" : "+ Add photo box", () => {
        const t = sel.value === "blank" ? null : GradePrefs.templates[kind][Number(sel.value)];
        const x = isText ? normTextBox(t || { title: "Textbox" }) : normPhotoBox(t || { title: "Photo" });
        if (!isText) x.pages = Math.min(x.pages, MAX_PHOTOS - usedPhotos());
        list.push(Object.assign({ id: uid(isText ? "tb" : "ph") }, x)); changed(); rerender();
      }, "btn btn-primary btn-small");
      sel.disabled = addBtn.disabled = full;
      add.append(sel, addBtn, b("Edit templates…", () => box.appendChild(templateEditor(kind, rerender)), "btn btn-ghost btn-small", "Change, add or remove your templates (kept for every paper)"));
      if (full) add.appendChild(mk("span", "hint", isText ? `${MAX_BOXES} textboxes is the most.` : `${MAX_PHOTOS} photos is the most.`));
      Q.body.appendChild(add);
      return Q;
    };
    boxList("text");
    boxList("photo");
    // 4. QR form manager (opens once there's a textbox or a photo box)
    if (UP.asks(paper) || (paper.collect && paper.collect.token)) {
      const Qr = quad("QR form manager", "pg-q-qr");
      Qr.body.appendChild(uploadsBlock(tool, paper, rerender));
    } else {
      const ph = mk("section", "pg-quad pg-q-empty");
      ph.appendChild(mk("p", "hint", "4 · The QR form manager opens here once the paper has a textbox or a photo box."));
      grid.appendChild(ph);
    }
    box.appendChild(grid);
    return box;
  }
  /** Your textbox (kind "text") or photo box ("photo") templates: change, add, remove, reorder; kept for every paper. */
  function templateEditor(kind, rerender) {
    const isText = kind === "text";
    const T = GradePrefs.templates[kind].map((x) => Object.assign({}, x));
    const ov = mk("div", "pg-arrange");
    const card = mk("div", "pg-arrcard pg-tplcard");
    const body = mk("div", "pg-tpllist");
    const draw = () => {
      body.textContent = "";
      T.forEach((x, k) => {
        const row = mk("div", "pg-box");
        const top = mk("div", "pg-boxtop");
        const ti = mk("input"); ti.type = "text"; ti.className = "pg-boxtitle"; ti.value = x.title; ti.maxLength = 80;
        ti.addEventListener("input", () => { x.title = ti.value; });
        top.append(mk("span", "pg-boxn", String(k + 1)), ti);
        if (isText) {
          const sz = mk("select"); [["small", "Small"], ["normal", "Normal"], ["large", "Large"]].forEach(([v, l]) => { const o = mk("option", "", l); o.value = v; sz.appendChild(o); });
          sz.value = x.size; sz.addEventListener("change", () => { x.size = sz.value; });
          const mw = mk("input"); mw.type = "number"; mw.min = "0"; mw.max = "2000"; mw.placeholder = "—"; mw.className = "pg-boxnum"; mw.value = x.minWords ? String(x.minWords) : ""; mw.title = "Minimum words";
          mw.addEventListener("change", () => { x.minWords = Math.max(0, Math.min(2000, Number(mw.value) || 0)); });
          const l = mk("label", "pg-field"); l.append(mk("span", "", "min. words"), mw);
          top.append(sz, l);
        } else {
          const pg = mk("select"); for (let n = 1; n <= MAX_PHOTOS; n++) { const o = mk("option", "", `${n} photo${n === 1 ? "" : "s"}`); o.value = String(n); pg.appendChild(o); }
          pg.value = String(x.pages); pg.addEventListener("change", () => { x.pages = Number(pg.value); });
          top.appendChild(pg);
        }
        top.append(b("↑", () => { if (k > 0) { [T[k - 1], T[k]] = [T[k], T[k - 1]]; draw(); } }, "btn btn-ghost btn-small pg-mini", "Move up"),
          b("✕", () => { T.splice(k, 1); draw(); }, "btn btn-ghost btn-small pg-mini cmq-danger", "Remove this template"));
        const pr = mk("textarea"); pr.rows = 2; pr.placeholder = "Instructions above the box (optional)"; pr.value = x.prompt;
        pr.addEventListener("input", () => { x.prompt = pr.value; });
        row.append(top, pr);
        body.appendChild(row);
      });
    };
    draw();
    const close = () => ov.remove();
    const foot = mk("div", "pg-arrfoot");
    foot.append(
      b(isText ? "+ New template" : "+ New template", () => { T.push(isText ? normTextBox({ title: "New textbox" }) : normPhotoBox({ title: "New photo box" })); draw(); }, "btn btn-ghost btn-small"),
      b("Reset to the built-in ones", () => { if (!confirm("Replace your templates with the built-in ones?")) return; T.splice(0, T.length, ...(isText ? TEXT_TEMPLATES.map(normTextBox) : PHOTO_TEMPLATES.map(normPhotoBox))); draw(); }, "btn btn-ghost btn-small"),
      b("Cancel", close, "btn btn-ghost btn-small"),
      b("Save templates", async () => { GradePrefs.templates[kind] = T.filter((x) => String(x.title).trim()).map(isText ? normTextBox : normPhotoBox); if (!GradePrefs.templates[kind].length) GradePrefs.templates[kind] = (isText ? TEXT_TEMPLATES.map(normTextBox) : PHOTO_TEMPLATES.map(normPhotoBox)); close(); await GradePrefs.save(); rerender(); }, "btn btn-primary btn-small"));
    card.append(mk("h3", "", isText ? "Textbox templates" : "Photo box templates"),
      mk("p", "hint", "Your templates, kept for every paper. Changing one doesn't change boxes already on a paper."), body, foot);
    ov.appendChild(card);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
    requestAnimationFrame(() => { const x = card.querySelector("input"); if (x) x.focus(); });
    return ov;
  }
  const listAnd = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
  /** Which sections of the paper information are collapsed (remembered on this computer). */
  const shutSecs = new Set((() => { try { return JSON.parse(localStorage.getItem("ggo-pg-shut") || "[]"); } catch (e) { return []; } })());
  const saveShut = () => { try { localStorage.setItem("ggo-pg-shut", JSON.stringify([...shutSecs])); } catch (e) {} };
  /** Which bank set(s) this paper's rubrics come from. */
  function setSummary(paper) {
    if (!paper.rubrics.length) return "No set chosen.";
    const by = new Map();
    paper.rubrics.forEach((e) => { const r = PaperRubricBank.find(e.rubricId); const sec = r ? r.section : "?"; by.set(sec, (by.get(sec) || 0) + 1); });
    const name = (id) => { const x = PaperRubricBank.sections.find((y) => y.id === id); return x ? x.name : "(removed)"; };
    if (by.size === 1) {
      const [id, n] = [...by.entries()][0], all = PaperRubricBank.inSection(id).length;
      return n === all ? `Set: ${name(id)} (all ${all} rubric${all === 1 ? "" : "s"})` : `Set: ${name(id)} (${n} of ${all})`;
    }
    return `From: ${[...by.entries()].map(([id, n]) => `${name(id)} ${n}/${PaperRubricBank.inSection(id).length}`).join(" · ")}`;
  }

  /** On the rating screen, under the comment: what the student (or each group member) sent — every textbox, then
   *  every photo box. only: "textboxes" | "photos" (full screen: one block). */
  function workBlock(paper, target, rerender, only) {
    const want = (part) => !only || only === part;
    const box = mk("div", only ? "pg-work pg-workpart" : "pg-work");
    if (!only) {
      const head = mk("div", "pg-workhead");
      head.append(mk("h4", "", "Student's work"), b("↻ Check for new work", async () => { try { await UP.rows(paper, true); } catch (e) {} rerender(); }, "btn btn-ghost btn-small"));
      box.appendChild(head);
    }
    const c = paper.collect && UP.cache.get(paper.collect.token);
    if (!c) { box.appendChild(mk("p", "hint", "Loading what students sent…")); return box; }
    if (c.err) { box.appendChild(mk("p", "pg-warn", c.err.message)); return box; }
    const X = paper.extras;
    UP.rowsFor(paper, target).forEach(({ student, row }) => {
      const one = mk("div", "pg-one");
      if (paper.by === "groups") one.appendChild(mk("div", "pg-onename", student ? student.name : ""));
      if (!student || !String(student.schoolId || "").trim()) { one.appendChild(mk("p", "hint", "No School ID on the Roster, so this student can't use the upload link.")); box.appendChild(one); return; }
      if (!row) { one.appendChild(mk("p", "hint", "Nothing sent yet.")); box.appendChild(one); return; }
      if (!only || only === "photos") one.appendChild(mk("p", "hint pg-sentat", row.submitted_at ? `Sent ${ago(row.submitted_at)}` : "Not sent yet"));
      // the textboxes, in the paper's order
      if (want("textboxes") && X.boxes.length) {
        const texts = UP.texts(row);
        X.boxes.forEach((bx) => {
          const tx = String(texts[bx.id] || "").trim();
          const n = tx ? tx.split(/\s+/).length : 0;
          const lab = mk("div", "pg-label", `${bx.title}${tx ? ` · ${n} word${n === 1 ? "" : "s"}` : ""}`);
          if (bx.minWords && tx && n < bx.minWords) lab.appendChild(mk("span", "pg-short", ` (asked for at least ${bx.minWords})`));
          one.appendChild(lab);
          if (!tx) one.appendChild(mk("p", "hint", row.feedback === undefined && bx.id === "feedback" && X.legacyFeedback ? "Run sql/paper-uploads-feedback.sql in Supabase to see it." : "Nothing typed."));
          else one.appendChild(mk("div", `pg-typed${bx.size === "large" ? " pg-aifb" : ""}`, texts[bx.id]));
        });
      }
      // the photo boxes, in the paper's order
      if (!want("photos") || !X.shots.length) { box.appendChild(one); return; }
      const photos = row.photos || [];
      const pl = mk("div", "pg-photohead");
      pl.appendChild(mk("div", "pg-label", photos.length ? `${photos.length} photo${photos.length === 1 ? "" : "s"}` : "No photo sent"));
      const rq = b(row.full_request ? "Full-quality photo requested ✕" : "Request full-quality photo", async () => {
        try { await UP.requestFull(row, !row.full_request); } catch (e) { alert(e.message); return; }
        rerender();
      }, row.full_request ? "btn btn-small pg-reqon" : "btn btn-ghost btn-small", row.full_request ? "Cancel the request" : "The student's page asks them to take the photos again; the next photos they send aren't shrunk");
      pl.appendChild(rq);
      one.appendChild(pl);
      if (row.full_request) one.appendChild(mk("p", "hint", "Waiting for the student to take the photos again (their page shows the request)."));
      const G = window.ClassMaterial && ClassMaterial.G;
      const byBox = new Map(X.shots.map((sb) => [sb.id, []]));
      const other = [];
      photos.forEach((ph) => { const k = UP.photoBox(paper, ph); (byBox.get(k) || other).push(ph); });
      const drawBox = (title, list) => {
        one.appendChild(mk("div", "pg-label pg-shotlabel", `${title}${list.length ? "" : " — nothing sent"}`));
        if (!list.length) return;
        const grid = mk("div", "pg-photos");
        list.forEach((ph, i) => {
          const fig = mk("figure", "pg-photo");
          const cap = mk("figcaption", "", `${list.length > 1 ? `Page ${i + 1}` : title}${ph.full ? " · full quality" : ""}${ph.drive ? " · in your Google Drive" : ""}`);
          const show = async (holder) => {
            holder.textContent = ""; holder.appendChild(mk("span", "hint", "Loading…"));
            try {
              const u = await UP.photoUrl(ph);
              const im = mk("img"); im.src = u; im.alt = cap.textContent; im.title = "Click to view full size";
              im.addEventListener("click", () => lightbox(u));
              holder.textContent = ""; holder.appendChild(im);
            } catch (e) { holder.textContent = ""; holder.appendChild(mk("span", "pg-warn", e.message)); }
          };
          const holder = mk("div", "pg-photobox");
          if (ph.drive && !(G && G.connected()) && !UP.urls.has(`d:${ph.drive}`)) holder.appendChild(b("Show photo (Google Drive)", () => show(holder), "btn btn-ghost btn-small"));
          else show(holder);
          fig.append(holder, cap);
          grid.appendChild(fig);
        });
        one.appendChild(grid);
      };
      X.shots.forEach((sb) => drawBox(sb.title, byBox.get(sb.id)));
      if (other.length) drawBox("Other photos", other);
      box.appendChild(one);
    });
    return box;
  }
  function lightbox(url) {
    const ov = mk("div", "pg-lightbox"); ov.tabIndex = -1;
    const im = mk("img"); im.src = url;
    const close = () => ov.remove();
    im.addEventListener("click", (e) => { e.stopPropagation(); ov.classList.toggle("zoom"); });
    ov.addEventListener("click", close);
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    ov.append(im, mk("div", "pg-lbhint", "Click the photo to zoom · click outside or Esc to close"));
    (document.fullscreenElement || document.body).appendChild(ov); ov.focus();
  }

  /** Paper information: the student upload link (QR) for this paper. */
  function uploadsBlock(tool, paper, rerender) {
    const box = mk("div", "pg-upblock");
    const status = mk("p", "result");
    const busy = async (label, fn) => { status.textContent = `${label}…`; try { await fn(); status.textContent = ""; flushNow(); rerender(); } catch (e) { status.textContent = e.message; } };
    const c = paper.collect;
    if (!c || !c.token) {
      box.appendChild(mk("p", "hint", `Students scan the QR code, enter their School ID, then ${listAnd([paper.extras.boxes.length ? `fill in ${paper.extras.boxes.length === 1 ? `the “${paper.extras.boxes[0].title}” box` : `${paper.extras.boxes.length} textboxes`}` : "", paper.extras.shots.length ? `take ${paper.extras.shots.length === 1 ? `the “${paper.extras.shots[0].title}” photo` : `photos for ${paper.extras.shots.length} photo boxes`}` : ""].filter(Boolean))}.`));
      box.append(b("Open QR form", () => {
        const st = UP.settingsOf(paper);
        if (!st.boxes.length && !st.shots.length) { status.textContent = "Add a textbox or a photo box first."; return; }
        busy("Opening", async () => { await UP.open(paper, st); window.open(`presqr.html?k=quiz&u=${encodeURIComponent(UP.url(paper.collect.token))}${window.qrCourseQuery ? window.qrCourseQuery() : ""}`, "ggo-paper-qr", "width=480,height=620"); });
      }, "btn btn-primary btn-small"), status);
      return box;
    }
    const rows = UP.cached(paper), cErr = UP.cache.get(c.token) && UP.cache.get(c.token).err;
    if (cErr) box.appendChild(mk("p", "pg-warn", cErr.message));
    const sent = rows ? rows.filter((r) => r.submitted_at).length : null, waiting = rows ? UP.waiting(paper) : 0;
    if (!UP.asks(paper)) box.appendChild(mk("p", "pg-warn", "This paper has no textboxes or photo boxes: the form asks students for nothing. Close or delete it, or add a box."));
    box.appendChild(mk("p", "", `${c.open ? "🟢 Open" : "⚪ Closed"} · ${sent === null ? "…" : `${sent} of ${UP.people().length} sent`}${waiting ? ` · ${waiting} photo${waiting === 1 ? "" : "s"} waiting to go to your Google Drive` : ""}`));
    // Supabase needs one more step for the textboxes and photo boxes to work fully
    const upNote = mk("p", "pg-warn"); upNote.hidden = true; box.appendChild(upNote);
    const showUp = (v) => { if (v === 1) { upNote.hidden = false; upNote.textContent = "One more step in Supabase: run sql/paper-uploads-boxes.sql (SQL Editor). Until then, new photos for one box replace all of a student's photos, and all the textboxes together hold about 19,000 characters."; } };
    if (c.open) { if (UP.serverV !== null) showUp(UP.serverV); else UP.checkServer(c.token).then(showUp); }
    const acts = mk("div", "pg-actrow");
    acts.append(
      b("Show QR", () => window.open(`presqr.html?k=quiz&u=${encodeURIComponent(UP.url(c.token))}${window.qrCourseQuery ? window.qrCourseQuery() : ""}`, "ggo-paper-qr", "width=480,height=620")),
      b("Copy link", async () => { try { await navigator.clipboard.writeText(UP.url(c.token)); status.textContent = "Link copied."; } catch (e) { status.textContent = UP.url(c.token); } }),
      b(c.open ? "Close" : "Reopen", () => busy(c.open ? "Closing" : "Reopening", async () => { await UP.update(paper, { open: !c.open }); c.open = !c.open; }), null, c.open ? "Students can't send any more (what they sent stays)" : "Students can send again"),
      b("Update student list", () => busy("Updating", () => UP.update(paper)), null, "Send the current Roster (School IDs) and these settings to the link"),
      b("↻ Check for new work", () => busy("Checking", () => UP.rows(paper, true))),
      b(waiting ? `Save ${waiting} photo${waiting === 1 ? "" : "s"} to Google Drive` : "Save photos to Google Drive", () => busy("Saving to Google Drive", async () => { const n = await UP.toDrive(paper, (t) => { status.textContent = t; }); if (!n) throw new Error("No photos are waiting."); }), waiting ? "btn btn-primary btn-small" : null, "Moves the photos into “GradingGrid Student Uploads / course / paper” in your Google Drive, then deletes them from Supabase"),
      b("Delete link", () => { if (!confirm("Delete this upload link and everything students sent through it from Supabase? Photos already saved to your Google Drive stay there.")) return; busy("Deleting", () => UP.remove(paper)); }, "btn btn-ghost btn-small cmq-danger"));
    box.append(acts, status);
    if (!rows) UP.rows(paper).then(() => rerender(), () => {});
    return box;
  }

  /** Updates the index rows and counts in place (no redraw while grading). */
  function refreshIndex(pad, paper, targets) {
    if (!pad) return;
    let n = 0;
    targets.forEach((t) => {
      const done = S.paperResult(paper, t.key).total !== null; if (done) n++;
      const r = pad.querySelector(`.jr-pad-row[data-key="${CSS.escape(t.key)}"]`); if (!r) return;
      r.classList.toggle("pg-done", done);
      const d = r.querySelector(".jr-pad-d"); if (d) d.textContent = done ? "✓ graded" : "";
      const sEl = r.querySelector(".pg-score"); if (sEl) sEl.textContent = scoreLine(paper, t.key);
      const hasC = !!(paper.comments[t.key] || "").trim(), top = r.querySelector(".jr-pad-rowtop"), mark = top && top.querySelector(".jr-pad-task");
      if (hasC && !mark && top) top.appendChild(mk("span", "jr-pad-task", "✎")); else if (!hasC && mark) mark.remove();
    });
    const prog = pad.querySelector(".pg-prog"); if (prog) prog.textContent = `${n}/${targets.length}`;
    const badge = pad.querySelector(".jr-pad-cmd .count-badge"); if (badge) badge.textContent = `${n}/${targets.length}`;
    const hr = pad.querySelector(".jr-stage-head > .pg-headinfo"); if (hr) hr.textContent = `${paper.name} · ${n} of ${plural(targets.length, paper.by === "groups" ? "group" : "student")} graded`;
  }

  // ----- the bank page: sections (sets) of rubrics; choose a whole set, edit a set, or tick single rubrics -----
  const secOpen = new Map(), editSecs = new Set(); // set id -> open (default: open when the paper uses it)
  function bankPage(tool, paper, rerender, s) {
    const box = mk("div", "pg-bank");
    const top = mk("div", "pg-banktop");
    if (paper) top.append(mk("span", "", `Choosing rubrics for `), mk("b", "", paper.name), b("◂ Back to the paper", () => { s.page = "grade"; s.level = "papers"; rerender(); }, "btn btn-primary btn-small pg-backbtn"));
    else top.appendChild(mk("span", "hint", "Make a paper to choose rubrics for it."));
    box.appendChild(top);
    box.appendChild(mk("p", "hint", "The Paper Grader's own bank (separate from Presentation Calc's), shared by every course. Each section is a set: use a whole set, or tick single rubrics from any set."));
    const has = (rid) => paper && paper.rubrics.some((e) => e.rubricId === rid);
    const addRub = (rid) => { if (paper.rubrics.length >= MAX_RUBRICS_PER_PAPER) { alert(`A paper can have up to ${MAX_RUBRICS_PER_PAPER} rubrics.`); return false; } paper.rubrics.push({ id: uid("pr"), rubricId: rid, points: 5, weight: null }); return true; };
    const dropRub = (rid) => { const e = paper.rubrics.find((x) => x.rubricId === rid); if (!e) return; paper.rubrics = paper.rubrics.filter((x) => x !== e); Object.values(paper.scores).forEach((m) => delete m[e.id]); };
    const scored = (rid) => { const e = paper && paper.rubrics.find((x) => x.rubricId === rid); return e && Object.values(paper.scores).some((m) => m[e.id] !== undefined); };
    if (!PaperRubricBank.sections.length) box.appendChild(mk("p", "hint", "No sets yet: press “+ New set” below."));
    PaperRubricBank.sections.forEach((sec) => {
      const rubs = PaperRubricBank.inSection(sec.id), on = rubs.filter((r) => has(r.id)).length;
      const editing = editSecs.has(sec.id), open = editing || (secOpen.has(sec.id) ? secOpen.get(sec.id) : on > 0);
      const card = mk("section", `pg-set${on ? " used" : ""}`);
      const h = mk("div", "pg-sethead");
      const tg = b(`${open ? "▾" : "▸"} ${sec.name}`, () => { secOpen.set(sec.id, !open); if (open) editSecs.delete(sec.id); rerender(); }, "pg-settoggle");
      h.append(tg, mk("span", "pg-setcount", `${rubs.length} rubric${rubs.length === 1 ? "" : "s"}${paper && on ? ` · ${on} on this paper` : ""}`));
      if (paper) h.appendChild(b(on === rubs.length && rubs.length && paper.rubrics.length === on ? "✓ Using this whole set" : "Use whole set", () => {
        if (!rubs.length) return;
        const gone = paper.rubrics.filter((e) => !rubs.some((r) => r.id === e.rubricId));
        if (gone.length && gone.some((e) => Object.values(paper.scores).some((m) => m[e.id] !== undefined)) && !confirm(`Use only the "${sec.name}" set? Rubrics from other sets come off this paper, with the scores given for them.`)) return;
        gone.forEach((e) => dropRub(e.rubricId));
        rubs.forEach((r) => { if (!has(r.id)) addRub(r.id); });
        flushNow(); rerender();
      }, `btn btn-small ${on === rubs.length && rubs.length && paper.rubrics.length === on ? "btn-primary" : "btn-ghost"}`, "This paper uses exactly this set's rubrics"));
      h.appendChild(b(editing ? "Done" : "Edit set", () => { if (editing) editSecs.delete(sec.id); else { editSecs.add(sec.id); secOpen.set(sec.id, true); } rerender(); }, `btn btn-small ${editing ? "btn-primary" : "btn-ghost"}`));
      card.appendChild(h);
      if (open) {
        const body = mk("div", "pg-setbody");
        if (editing) {
          const sn = mk("input"); sn.type = "text"; sn.value = sec.name; sn.className = "pg-setname";
          sn.addEventListener("change", async () => { sec.name = sn.value.trim() || sec.name; await saveBank(); rerender(); });
          body.appendChild(field2("Set name", sn));
          rubs.forEach((r) => {
            const row = mk("div", "pg-editrub");
            const inp = mk("input"); inp.type = "text"; inp.value = r.text; inp.placeholder = "Describe the rubric…";
            inp.addEventListener("change", async () => { PaperRubricBank.setText(r.id, inp.value.trim()); await saveBank(); });
            const mv = mk("select"); mv.title = "Move to another set";
            PaperRubricBank.sections.forEach((x) => { const o = mk("option", "", x.id === sec.id ? `in ${x.name}` : `→ ${x.name}`); o.value = x.id; mv.appendChild(o); });
            mv.value = sec.id;
            mv.addEventListener("change", async () => { r.section = mv.value; await saveBank(); rerender(); });
            row.append(inp, mv, b("×", async () => {
              if (!confirm("Delete this rubric from the bank? It disappears for every course; papers using it lose it.")) return;
              PaperRubricBank.remove(r.id);
              S.tools.filter((t) => t.type === "paper").forEach((t) => S.paperList(t.id).forEach((p) => {
                const gone = p.rubrics.filter((e) => e.rubricId === r.id).map((e) => e.id); if (!gone.length) return;
                p.rubrics = p.rubrics.filter((e) => e.rubricId !== r.id); Object.values(p.scores).forEach((m) => gone.forEach((id) => delete m[id]));
              }));
              await saveBank(); flushNow(); rerender();
            }, "btn btn-ghost btn-small", "Delete from the bank"));
            body.appendChild(row);
          });
          const addRow = mk("div", "pg-add");
          const nt = mk("input"); nt.type = "text"; nt.placeholder = "New rubric in this set…";
          const make = async () => { const t = nt.value.trim(); if (!t) { nt.focus(); return; } try { PaperRubricBank.addTo(sec.id, t); } catch (e) { alert(e.message); return; } await saveBank(); rerender(); requestAnimationFrame(() => { const x = document.querySelector(".pg-set .pg-add input"); if (x) x.focus(); }); };
          nt.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); make(); } });
          addRow.append(nt, b("+ Add rubric", make));
          body.appendChild(addRow);
          body.appendChild(b("Delete this set", async () => {
            if (rubs.length) { alert("Move or delete its rubrics first (each rubric's menu moves it to another set)."); return; }
            PaperRubricBank.sections = PaperRubricBank.sections.filter((x) => x.id !== sec.id); editSecs.delete(sec.id); await saveBank(); rerender();
          }, "btn btn-ghost btn-small cmq-danger"));
        } else {
          if (!rubs.length) body.appendChild(mk("p", "hint", "Empty set: press Edit set to add rubrics."));
          rubs.forEach((r) => {
            const l = mk("label", `pg-rubpick${has(r.id) ? " on" : ""}`);
            const cb = mk("input"); cb.type = "checkbox"; cb.checked = has(r.id); cb.disabled = !paper;
            cb.addEventListener("change", () => {
              if (cb.checked) { if (!addRub(r.id)) { cb.checked = false; return; } }
              else { if (scored(r.id) && !confirm("Take this rubric off this paper? Scores given for it on this paper are removed.")) { cb.checked = true; return; } dropRub(r.id); }
              flushNow(); rerender();
            });
            l.append(cb, mk("span", "", r.text || "(no description yet)"));
            body.appendChild(l);
          });
        }
        card.appendChild(body);
      }
      box.appendChild(card);
    });
    box.appendChild(b("+ New set", async () => {
      const n = prompt("Name for the new set of rubrics (e.g. “Opinion essay” or “Lab report”):"); if (!n || !n.trim()) return;
      const x = PaperRubricBank.addSection(n.trim()); editSecs.add(x.id); secOpen.set(x.id, true); await saveBank(); rerender();
    }, "btn btn-primary btn-small"));
    return box;
  }
  const field2 = (label, el) => { const l = mk("label", "pg-field"); l.append(mk("span", "", label), el); return l; };

  // ----- print / email -----
  function buildPage(paper, target) {
    const page = createPresentationPrintPage();
    const course = CoursesModule.find(RosterModule.currentCourseId);
    const f = page.fit;
    f.appendChild(mk("p", "report-sheet-course", course ? course.name : ""));
    const h = mk("h2", "", paper.name); h.style.cssText = "font-size:1.6em;margin:0 0 2px;"; f.appendChild(h);
    const sub = mk("p", "", paper.by === "groups" ? `${target.label} — ${target.sub}` : `${target.label}${target.n ? ` (#${target.n})` : ""}`); sub.style.cssText = "font-size:.95em;color:#333;margin:0 0 10px;"; f.appendChild(sub);
    const weighted = paper.rubrics.some((r) => r.weight !== null);
    const tb = mk("table"); tb.style.cssText = "width:100%;border-collapse:collapse;margin:0 0 10px;";
    const cell = (tag, text, css) => { const c = mk(tag, "", text); c.style.cssText = `border:1px solid #999;padding:4px 6px;text-align:left;${css || ""}`; return c; };
    const hr = mk("tr"); hr.append(cell("th", "Rubric"), cell("th", "Score", "width:14%;text-align:center"), weighted ? cell("th", "Weight", "width:12%;text-align:center") : ""); tb.appendChild(hr);
    const sc = paper.scores[target.key] || {};
    paper.rubrics.forEach((e) => {
      const v = sc[e.id];
      const tr = mk("tr");
      tr.append(cell("td", rubricText(e)), cell("td", v === "E" ? "exempt" : v === undefined ? `— / ${e.points}` : `${v} / ${e.points}`, "text-align:center"), weighted ? cell("td", e.weight === null ? "—" : `${e.weight}%`, "text-align:center") : "");
      tb.appendChild(tr);
    });
    const r = S.paperResult(paper, target.key);
    const tr = mk("tr"); const t1 = cell("td", "Total", "font-weight:700"); const t2 = cell("td", r.total === null ? "—" : `${round(r.total)} / ${round(r.max)}${r.max > 0 ? ` (${Math.round((r.total / r.max) * 100)}%)` : ""}`, "text-align:center;font-weight:700");
    if (weighted) t2.colSpan = 2;
    tr.append(t1, t2); tb.appendChild(tr);
    f.appendChild(tb);
    const c = (paper.comments[target.key] || "").trim();
    if (c) { const ch = mk("h3", "", "Comment"); ch.style.cssText = "font-size:1.1em;margin:6px 0 4px;"; f.appendChild(ch); const p = mk("p", "", c); p.style.cssText = "white-space:pre-wrap;margin:0;"; page.columns.appendChild(p); }
    f.appendChild(page.columns);
    page.key = target.key;
    return page;
  }
  function resultsPage(tool, paper, targets, rerender) {
    const box = mk("div", "pg-results");
    const done = targets.filter((t) => S.paperResult(paper, t.key).total !== null);
    box.appendChild(mk("p", "hint", `One page per ${paper.by === "groups" ? "group" : "student"}: each rubric's score, the total and the comment. Only ${paper.by === "groups" ? "groups" : "students"} with a rating are included (${done.length} of ${targets.length}).${paper.by === "groups" ? " Emails go to every student in the group." : ""}`));
    const status = mk("p", "result");
    const pickWrap = mk("div", "pg-pickrow");
    const who = mk("select");
    const oa = mk("option", "", `Everyone rated (${done.length})`); oa.value = ""; who.appendChild(oa);
    done.forEach((t) => { const o = mk("option", "", t.label); o.value = t.key; who.appendChild(o); });
    pickWrap.append(mk("span", "", "For:"), who);
    box.appendChild(pickWrap);
    const chosen = () => done.filter((t) => !who.value || t.key === who.value);
    const nameLines = (list) => list.map((t) => (paper.by === "groups" ? `${t.label}: ${t.sub}` : t.label));
    // print
    const pr = mk("div", "pg-actrow");
    pr.appendChild(b("🖨 Print", () => {
      const list = chosen(); if (!list.length) { status.textContent = "Nobody has been rated yet."; return; }
      printPresentationPages(list.map((t) => buildPage(paper, t)), `${paper.name} results`);
      DeliveryLog.record(paper.deliveries, { kind: "results", method: "print", recipients: nameLines(list) }); flushNow(); printLog.refresh();
    }, "btn btn-primary"));
    box.appendChild(pr);
    // email
    const course = CoursesModule.find(RosterModule.currentCourseId);
    const eh = mk("h4", "", "Email (each student gets their page as a PDF, sent from your Google account)"); box.appendChild(eh);
    const subj = mk("input"); subj.type = "text"; subj.placeholder = "{course}: {project} — {report}"; subj.value = paper.email.subject;
    subj.addEventListener("change", () => { paper.email.subject = subj.value; flushNow(); });
    const msg = mk("textarea"); msg.rows = 3; msg.placeholder = "Hello {name},\n\nAttached is your {report} for {project}."; msg.value = paper.email.message;
    msg.addEventListener("change", () => { paper.email.message = msg.value; flushNow(); });
    const lab = (t, x) => { const l = mk("label", "pg-field"); l.append(mk("span", "", t), x); return l; };
    box.append(lab("Subject", subj), lab("Message", msg), mk("p", "hint", "{name} = the student, {project} = this paper, {course} = the course, {report} = “Results”."));
    const test = mk("input"); test.type = "email"; test.placeholder = "your address (optional)";
    const er = mk("div", "pg-actrow");
    er.append(b("✉ Email", () => sendAll(paper, chosen(), "", status, () => { printLog.refresh(); emailLog.refresh(); }), "btn btn-primary"), mk("span", "", "or send one test to"), test,
      b("Send test", () => { if (!test.value.trim()) { test.focus(); return; } sendAll(paper, chosen(), test.value.trim(), status, () => emailLog.refresh()); }));
    box.append(er, status);
    const printLog = DeliveryLog.indicator(paper.deliveries, { kinds: [["results", paper.name]], method: "print", title: "Printed" });
    const emailLog = DeliveryLog.indicator(paper.deliveries, { kinds: [["results", paper.name]], method: "email", title: "Emailed" });
    box.append(printLog, emailLog);
    return box;

    async function sendAll(paper, list, testAddress, status, after) {
      if (typeof html2canvas === "undefined" || !window.jspdf) { status.textContent = "The PDF tools didn't load — check your internet connection and reload the page."; return; }
      if (!list.length) { status.textContent = "Nobody has been rated yet."; return; }
      const studentsById = new Map(((window.RosterModule && RosterModule.students) || []).map((x) => [x.id, x]));
      let jobs = [];
      const skipped = [];
      list.forEach((t) => t.studentIds.forEach((id) => {
        const stu = studentsById.get(id); if (!stu) return;
        const to = /@/.test(stu.email || "") ? stu.email.trim() : "";
        if (!to && !testAddress) { skipped.push(stu.name || "(unnamed)"); return; }
        jobs.push({ t, stu, to });
      }));
      if (testAddress) jobs = jobs.slice(0, 1).map((j) => ({ ...j, to: testAddress, isTest: true }));
      if (!jobs.length) { status.textContent = skipped.length ? `None of them has an email address on the Roster (${skipped.join(", ")}).` : "There is nobody to send to."; return; }
      const ok = confirm(testAddress ? `Send ONE test email with a PDF to ${testAddress}?` : `Send ${jobs.length} email(s), each with a PDF of the results?${skipped.length ? `\n\nNo email address on the Roster, so skipped: ${skipped.join(", ")}.` : ""}`);
      if (!ok) return;
      try { status.textContent = "Signing in to Google…"; await storage.getAccessToken(); } catch (err) { status.textContent = `Couldn't sign in to Google (${err.message}). Allow pop-ups for this site and try again.`; return; }
      const stage = mk("div"); stage.id = "ggo-pdf-stage"; stage.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff;"; document.body.appendChild(stage);
      const pdfs = new Map(), sentTo = [], failures = [];
      const subjT = paper.email.subject.trim() || DEFAULT_EMAIL_SUBJECT, msgT = paper.email.message.trim() ? paper.email.message : DEFAULT_EMAIL_MESSAGE;
      try {
        for (const j of jobs) {
          status.textContent = `Sending ${sentTo.length + failures.length + 1} of ${jobs.length}…`;
          try {
            if (!pdfs.has(j.t.key)) pdfs.set(j.t.key, await renderPageToPdfBytes(buildPage(paper, j.t), stage));
            const values = { name: j.stu.name || "", group: paper.by === "groups" ? j.t.n : "", report: "Results", project: paper.name, course: course ? course.name : "" };
            const safe = (x) => String(x).replace(/[\\/:*?"<>|]/g, "").trim();
            await sendGmailMessage(buildPdfEmailMessage({ to: j.to, subject: (j.isTest ? "[TEST] " : "") + fillEmailTemplate(subjT, values), body: fillEmailTemplate(msgT, values),
              filename: `${[safe(values.course), safe(paper.name), safe(j.stu.name || "student")].filter(Boolean).join(" ")}.pdf`, pdfBytes: pdfs.get(j.t.key) }));
            sentTo.push(`${j.stu.name || "(unnamed)"} — ${j.to}`);
          } catch (err) {
            failures.push(`${j.stu.name || "(unnamed)"}: ${err.message}`);
            if (/allowed this app to send email/.test(err.message)) break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } finally { stage.remove(); }
      if (sentTo.length) { DeliveryLog.record(paper.deliveries, { kind: "results", method: "email", recipients: sentTo, test: !!testAddress }); flushNow(); if (after) after(); }
      status.textContent = `Sent ${sentTo.length} email(s).${failures.length ? ` Couldn't send: ${failures.join("; ")}` : ""}${skipped.length && !testAddress ? ` No email address: ${skipped.join(", ")}.` : ""}`;
    }
  }

  // ---------- fit the pad to the window (like Presentation Calc's) ----------
  function fitOne(host) {
    const wrap = host.querySelector(".pg-pad"), screen = wrap && wrap.querySelector(".jr-pad-stack > .jr-pad-screen");
    if (!screen || !wrap.offsetHeight) return;
    if (document.documentElement.dataset.structure === "desk") { screen.style.height = ""; return; } // Vintage: as long as its contents, only the page scrolls
    const top = wrap.getBoundingClientRect().top + window.scrollY, rest = wrap.offsetHeight - screen.offsetHeight;
    let h = Math.floor(window.innerHeight - top - rest - 12);
    if (h < 380) h = Math.floor(window.innerHeight - rest - 24);
    h = Math.max(380, h);
    if (Math.abs(screen.offsetHeight - h) > 1) screen.style.height = `${h}px`;
  }
  let fq = false;
  function fitSoon() { if (fq) return; fq = true; requestAnimationFrame(() => { fq = false; hosts.forEach((h) => { if (!h.isConnected) hosts.delete(h); else if (h.offsetParent) fitOne(h); }); }); }
  window.addEventListener("resize", fitSoon);

  SCORING_TOOL_RENDERERS.paper = (tool, container) => { render(tool, container); };

  const css = mk("style");
  css.textContent = `
.pg-host .jr-pad-screen.pg-wide, [data-theme] .pg-host .jr-pad-screen.pg-wide { display:flex !important; flex-direction:column; grid-template-columns:none !important; }
.pg-host .jr-pad-screen.pg-wide > .jr-pad-detail { flex:1; min-height:0; display:flex; flex-direction:column; }
.pg-host .jr-pad-detail { display:flex; flex-direction:column; min-height:0; }
.pg-host .pg-body { flex:1; min-height:0; overflow:auto; padding:14px 18px 20px !important; }
.pg-host .pg-rows { overflow:auto; }
.pg-host .jr-pad-listhead .pg-prog { margin-left:auto; flex:none !important; opacity:.75; }
.pg-host .pg-lh { gap:8px; }
.pg-host .pg-lh .jr-pad-back { flex:none !important; }
.pg-host .pg-lh .pg-lhname { flex:1 1 auto !important; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pg-host .pg-tname { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 8px; }
.pg-host .pg-pron { font-size:.78em; font-weight:400; opacity:.75; text-transform:none; letter-spacing:normal; }
.pg-host .pg-info { opacity:.7; }
.pg-overview { border-collapse:collapse; width:100%; max-width:760px; margin-top:8px; }
.pg-host .pg-paperrow { cursor:pointer; }
.pg-host .pg-gradebtn { margin-left:auto; flex:none !important; }
.pg-host .pg-dhgrade { margin-left:auto; flex:none !important; }
.pg-info-page { display:flex; flex-direction:column; gap:10px; max-width:860px; }
.pg-stats { display:flex; flex-wrap:wrap; gap:10px; }
.pg-stat { display:flex; flex-direction:column; align-items:flex-start; border:1px solid var(--line); border-radius:10px; padding:6px 14px; min-width:96px; }
.pg-statv { font-size:1.35rem; font-weight:700; } .pg-statl { font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; opacity:.7; }
.pg-h { margin:12px 0 0; }
.pg-byrow { align-items:center; gap:0; } .pg-fl { font-size:.85rem; margin-right:10px; }
.pg-rublist { display:flex; flex-direction:column; gap:4px; }
.pg-rubpick { display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:4px 8px; border:1px solid transparent; border-radius:8px; }
.pg-rubpick.on { border-color:var(--line); }
.pg-rubpickl { display:flex; align-items:center; gap:8px; flex:1 1 260px; cursor:pointer; }
.pg-rubpick:not(.on) .pg-rubpickl span { opacity:.7; }
.pg-del { margin-top:10px; }
[data-theme="tron-legacy"] .pg-stat { border-color:rgba(0,217,255,.3); background:rgba(0,217,255,.04); }
[data-theme="tron-legacy"] .pg-statv { color:#7fe6ff; }
[data-theme="tron-legacy"] .pg-rubpick.on { border-color:rgba(0,217,255,.3); background:rgba(0,217,255,.03); }
.pg-overview th, .pg-overview td { text-align:left; padding:5px 10px; border-bottom:1px solid var(--line); }
.pg-overview .pg-link { cursor:pointer; font-weight:700; text-decoration:underline; text-underline-offset:2px; }
[data-theme="tron-legacy"] .pg-overview th, [data-theme="tron-legacy"] .pg-overview td { border-bottom-color:rgba(0,217,255,.2); }
.pg-host .jr-pad-row.pg-done .jr-pad-d { color:var(--green); }
.pg-host .pg-nav { margin-left:auto; display:inline-flex; gap:4px; flex:none !important; }
.pg-host .pg-seg { display:inline-flex; gap:0; }
.pg-host .pg-seg .btn { border-radius:0; } .pg-host .pg-seg .btn:first-child { border-radius:6px 0 0 6px; } .pg-host .pg-seg .btn:last-child { border-radius:0 6px 6px 0; }
.pg-rate { display:flex; flex-direction:column; gap:12px; padding:10px 12px; margin:-10px -12px; border-radius:12px; outline:none; border:2px solid transparent; transition:border-color .15s, box-shadow .15s; }
.pg-rate.pg-kb { border-color:#ffe14a; box-shadow:0 0 0 1px rgba(255,225,74,.5), 0 0 16px rgba(255,214,0,.55), inset 0 0 12px rgba(255,214,0,.12); }
.pg-rate.pg-kb .pg-rub.pg-kbrub { border-color:#ffe14a !important; box-shadow:0 0 0 1px #ffe14a, 0 0 14px rgba(255,214,0,.6); }
.pg-kbhint { font-size:.78rem; opacity:.75; margin-right:auto; }
.pg-rate.pg-kb .pg-kbhint { color:#c9a400; opacity:1; }
[data-theme="tron-legacy"] .pg-rate.pg-kb .pg-kbhint { color:#ffe14a; }
/* paper information: header + quadrants */
.pg-info-page { display:flex; flex-direction:column; gap:12px; max-width:none !important; }
.pg-infohead { display:flex; flex-wrap:wrap; gap:10px 18px; align-items:center; }
.pg-infohead .pg-stats { gap:8px; } .pg-infohead .pg-stat { padding:4px 12px; min-width:80px; } .pg-infohead .pg-statv { font-size:1.15rem; }
.pg-infometa { display:flex; flex-wrap:wrap; gap:8px 14px; align-items:center; margin-left:auto; }
.pg-inl { display:inline-flex; align-items:center; gap:6px; font-size:.8rem; } .pg-inl input { width:14em; font:inherit; font-size:.9rem; }
.pg-quads { display:flex; flex-direction:column; gap:14px; }
.pg-quad { border:1px solid var(--line); border-left:5px solid var(--line); border-radius:10px; display:flex; flex-direction:column; overflow:hidden; }
.pg-quadhead { display:flex; align-items:center; gap:12px; padding:10px 14px; border-bottom:1px solid var(--line); background:rgba(0,0,0,.03); flex:none; }
.pg-quadnum { width:28px; height:28px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:.95rem; background:var(--green); color:#fff; flex:none; }
.pg-quadtitle { font-size:1.25rem; font-weight:800; letter-spacing:.02em; }
.pg-quadtoggle { flex:1; display:flex; align-items:center; gap:12px; background:none; border:0; padding:0; font:inherit; color:inherit; cursor:pointer; text-align:left; min-width:0; }
.pg-quadchev { width:1em; font-size:1rem; opacity:.7; flex:none; }
.pg-quadtoggle:focus-visible { outline:2px solid var(--green); outline-offset:3px; border-radius:6px; }
.pg-quad.shut .pg-quadbody { display:none; } .pg-quad.shut .pg-quadhead { border-bottom:0; }
.pg-quadbody { max-height:52vh; overflow:auto; padding:10px 16px 14px; display:flex; flex-direction:column; gap:8px; }
.pg-quadbody > p { margin:0; }
.pg-q-rub { border-left-color:#3d6fb6; } .pg-q-rub .pg-quadnum { background:#3d6fb6; }
.pg-q-text { border-left-color:#2f8f6b; } .pg-q-text .pg-quadnum { background:#2f8f6b; }
.pg-q-photo { border-left-color:#c07a1c; } .pg-q-photo .pg-quadnum { background:#c07a1c; }
.pg-q-fb { border-left-color:#8a4fbf; } .pg-q-fb .pg-quadnum { background:#8a4fbf; }
.pg-q-qr { border-left-color:#b4443c; } .pg-q-qr .pg-quadnum { background:#b4443c; }
.pg-q-sw:not(.on) .pg-quadhead { border-bottom:0; } .pg-q-sw:not(.on) .pg-quadbody { padding-top:0; }
.pg-q-sw:not(.on) .pg-quadtitle { opacity:.75; }
.pg-q-empty { border:1px dashed var(--line); border-radius:10px; padding:12px 16px; }
.pg-aifb { border-left:3px solid #8a4fbf; }
.pg-setline { font-weight:700; }
.pg-rubtable { border-collapse:collapse; width:100%; font-size:.88rem; }
.pg-rubtable th { text-align:left; font-size:.68rem; letter-spacing:.08em; text-transform:uppercase; opacity:.7; padding:2px 4px; }
.pg-rubtable td { padding:3px 4px; border-top:1px solid var(--line); vertical-align:middle; }
.pg-rubtable select { font-size:.8rem; padding:1px 2px; } .pg-rubtable .pg-w input { width:3.6em; }
.pg-rubctl { white-space:nowrap; text-align:right; } .pg-avg { text-align:center; }
.pg-switch { display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-size:.78rem; font-weight:700; }
.pg-switch input { position:absolute; opacity:0; width:1px; height:1px; }
.pg-track { width:34px; height:18px; border-radius:9px; background:#c9c4b8; position:relative; transition:background .15s; flex:none; }
.pg-track::after { content:""; position:absolute; top:2px; left:2px; width:14px; height:14px; border-radius:50%; background:#fff; transition:left .15s; }
.pg-switch input:checked + .pg-track { background:var(--green); } .pg-switch input:checked + .pg-track::after { left:18px; }
.pg-switch input:focus-visible + .pg-track { outline:2px solid var(--green); outline-offset:2px; }
.pg-q-sw.on { border-top-color:var(--green); border-right-color:var(--green); border-bottom-color:var(--green); }
.pg-onnote { color:var(--green); font-weight:700; }
.pg-quadbody .pg-field textarea, .pg-quadbody .pg-field input { font:inherit; font-size:.9rem; width:100%; }
.pg-quadbody .pg-field input[type=number] { width:7em; }
.pg-upblock { gap:6px !important; }
/* Textboxes / Photo uploads: a list of boxes */
.pg-boxcount { font-size:.78rem; font-weight:700; opacity:.75; white-space:nowrap; }
.pg-box { border:1px solid var(--line); border-radius:8px; padding:8px 10px; display:flex; flex-direction:column; gap:6px; background:rgba(0,0,0,.02); }
.pg-q-text .pg-box { border-left:3px solid #2f8f6b; } .pg-q-photo .pg-box { border-left:3px solid #c07a1c; }
.pg-boxtop { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.pg-boxn { width:22px; height:22px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:.75rem; font-weight:800; background:var(--line); flex:none; }
.pg-boxtitle { flex:1 1 12em; min-width:8em; font:inherit; font-weight:700; font-size:.92rem; }
.pg-box .pg-field { display:inline-flex !important; flex-direction:row !important; align-items:center; gap:4px; font-size:.75rem; white-space:nowrap; } .pg-box .pg-field input { width:4.5em !important; }
.pg-box textarea { font:inherit; font-size:.88rem; width:100%; box-sizing:border-box; }
.pg-box select { font-size:.82rem; }
.pg-boxadd { display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding-top:2px; } .pg-boxadd select { font-size:.85rem; max-width:16em; }
.pg-tplcard { max-width:760px; width:94vw; } .pg-tpllist { display:flex; flex-direction:column; gap:8px; max-height:60vh; overflow:auto; padding:2px; }
.pg-shotlabel { margin-top:6px; } .pg-short { color:#b4443c; font-weight:600; }
/* the bank */
.pg-banktop { display:flex; align-items:center; gap:6px; flex-wrap:wrap; } .pg-backbtn { margin-left:auto; }
.pg-set { border:1px solid var(--line); border-radius:10px; }
.pg-set.used { border-color:var(--green); }
.pg-sethead { display:flex; align-items:center; gap:8px; padding:6px 10px; flex-wrap:wrap; }
.pg-settoggle { background:none; border:0; font:inherit; font-weight:700; cursor:pointer; color:inherit; padding:2px 0; text-align:left; }
.pg-setcount { flex:1; font-size:.8rem; opacity:.7; }
.pg-setbody { border-top:1px solid var(--line); padding:8px 12px 10px; display:flex; flex-direction:column; gap:4px; }
.pg-editrub { display:flex; gap:6px; align-items:center; } .pg-editrub input { flex:1; min-width:0; } .pg-editrub select { max-width:12em; font-size:.8rem; }
.pg-setname { font-weight:700; }
[data-theme="tron-legacy"] .pg-quad, [data-theme="tron-legacy"] .pg-set { border-color:rgba(0,217,255,.3); background:rgba(0,217,255,.025); }
[data-theme="tron-legacy"] .pg-quadhead, [data-theme="tron-legacy"] .pg-setbody { border-color:rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .pg-quadtitle { color:#7fe6ff; text-shadow:0 0 8px rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .pg-quadhead { background:rgba(0,217,255,.06); }
[data-theme="tron-legacy"] .pg-quadnum { color:#001018; box-shadow:0 0 8px currentColor; }
[data-theme="tron-legacy"] .pg-q-rub { border-left-color:#00d9ff; } [data-theme="tron-legacy"] .pg-q-rub .pg-quadnum { background:#00d9ff; }
[data-theme="tron-legacy"] .pg-q-text { border-left-color:#3dffb0; } [data-theme="tron-legacy"] .pg-q-text .pg-quadnum { background:#3dffb0; }
[data-theme="tron-legacy"] .pg-q-photo { border-left-color:#ffb347; } [data-theme="tron-legacy"] .pg-q-photo .pg-quadnum { background:#ffb347; }
[data-theme="tron-legacy"] .pg-q-fb { border-left-color:#c792ff; } [data-theme="tron-legacy"] .pg-q-fb .pg-quadnum { background:#c792ff; }
[data-theme="tron-legacy"] .pg-q-qr { border-left-color:#ff6b6b; } [data-theme="tron-legacy"] .pg-q-qr .pg-quadnum { background:#ff6b6b; }
[data-theme="tron-legacy"] .pg-set.used { border-color:#00d9ff; box-shadow:0 0 8px rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .pg-q-sw.on { border-top-color:#00d9ff; border-right-color:#00d9ff; border-bottom-color:#00d9ff; box-shadow:0 0 8px rgba(0,217,255,.25); }
[data-theme="tron-legacy"] .pg-switch input:checked + .pg-track { background:#00d9ff; }
[data-theme="tron-legacy"] .pg-onnote { color:#7fe6ff; }
[data-theme="tron-legacy"] .pg-rubtable td { border-top-color:rgba(0,217,255,.18); }
/* sections run edge to edge (like Scoring → Quiz Bank and the Presentation Calc): thick coloured left edge against
   the index, thin lines above and below, a dark see-through tint of the section's colour, one scrollbar (the screen's) */
.pg-q-rub { --qc:#3d6fb6; } .pg-q-text { --qc:#2f8f6b; } .pg-q-photo { --qc:#c07a1c; } .pg-q-fb { --qc:#8a4fbf; } .pg-q-qr { --qc:#b4443c; }
[data-theme="tron-legacy"] .pg-q-rub { --qc:#00d9ff; } [data-theme="tron-legacy"] .pg-q-text { --qc:#3dffb0; } [data-theme="tron-legacy"] .pg-q-photo { --qc:#ffb347; } [data-theme="tron-legacy"] .pg-q-fb { --qc:#c792ff; } [data-theme="tron-legacy"] .pg-q-qr { --qc:#ff6b6b; }
.pg-host .pg-info-page .pg-quads { margin:0 -18px; gap:10px; }
.pg-host .pg-quads > .pg-quad.pg-quad, [data-theme] .pg-host .pg-quads > .pg-quad.pg-quad { border-radius:0; border-right:0; border-left:6px solid var(--qc, var(--line)); border-top:1px solid var(--line); border-bottom:1px solid var(--line); box-shadow:none;
  background:color-mix(in srgb, color-mix(in srgb, var(--qc, #888) 40%, #000) 14%, transparent); }
[data-theme="tron-legacy"] .pg-host .pg-quads > .pg-quad.pg-quad { border-top-color:rgba(0,217,255,.3); border-bottom-color:rgba(0,217,255,.3); }
.pg-host .pg-quads > .pg-quad > .pg-quadhead, [data-theme] .pg-host .pg-quads > .pg-quad > .pg-quadhead { background:color-mix(in srgb, color-mix(in srgb, var(--qc, #888) 40%, #000) 24%, transparent); }
.pg-host .pg-quads > .pg-quad .pg-quadnum, [data-theme] .pg-host .pg-quads > .pg-quad .pg-quadnum { background:var(--qc); }
.pg-host .pg-quads > .pg-quad > .pg-quadbody { max-height:none; overflow:visible; }
.pg-host .pg-quads > .pg-q-empty.pg-q-empty { border-radius:0; border-left:6px dashed var(--line); border-right:0; padding:12px 18px; }
.pg-upblock { display:flex; flex-direction:column; gap:8px; }
.pg-extras { display:flex; align-items:center; gap:14px; flex-wrap:wrap; }
.pg-exhint { margin:0; }
.pg-upblock textarea { font:inherit; width:100%; }
.pg-check { display:inline-flex; align-items:center; gap:6px; }
/* full-screen grading */
.pg-host.pg-fullmode { position:fixed !important; inset:0; z-index:9000; margin:0 !important; max-width:none !important; width:auto !important; background:var(--paper, #f6f5f1); display:flex; flex-direction:column; overflow:hidden; padding:0 !important; }
.pg-host.pg-fullmode:fullscreen { background:var(--paper, #f6f5f1); }
.pg-fullrate { flex:1 1 auto; min-height:0; margin:0 !important; padding:0 !important; border-radius:0 !important; display:flex; flex-direction:column; gap:0 !important; }
.pg-fullrate.pg-kb { box-shadow:inset 0 0 0 3px #ffe14a, inset 0 0 18px rgba(255,214,0,.35) !important; }
.pg-fbar { display:flex; align-items:center; gap:10px 16px; flex-wrap:wrap; padding:10px 18px; border-bottom:1px solid var(--line); flex:none; }
.pg-fbarwho { flex:1; min-width:260px; display:flex; flex-direction:column; gap:2px; }
.pg-fpaper { font-size:.72rem; font-weight:700; letter-spacing:.12em; text-transform:uppercase; opacity:.7; }
.pg-fbarwho .pg-who { border:0; padding:0; }
.pg-fbarctl { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.pg-fbarctl select { max-width:16em; font-size:.85rem; }
.pg-fprog { font-size:.8rem; font-weight:700; opacity:.75; margin-right:6px; }
.pg-cols { flex:1 1 auto; min-height:0; display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); }
.pg-cols.one { grid-template-columns:minmax(0,1fr); }
.pg-col { min-height:0; overflow:auto; padding:14px 18px 24px; display:flex; flex-direction:column; gap:16px; }
.pg-col-left { border-right:1px solid var(--line); } .pg-cols.one .pg-col-left { border-right:0; }
.pg-fblk { display:flex; flex-direction:column; gap:8px; }
.pg-fblkhead { margin:0; font-size:1.05rem; font-weight:800; letter-spacing:.04em; text-transform:uppercase; padding-bottom:4px; border-bottom:2px solid var(--line); }
.pg-workpart { border-top:0 !important; padding-top:0 !important; }
.pg-fb-photos .pg-photobox img { max-width:none; }
.pg-fb-comment textarea { min-height:7em; }
.pg-col .pg-next { margin-top:auto; }
@media (max-width: 820px) { .pg-cols { grid-template-columns:minmax(0,1fr); overflow:auto; } .pg-col { overflow:visible; } .pg-col-left { border-right:0; border-bottom:1px solid var(--line); } }
.pg-arrange { position:absolute; inset:0; z-index:20; background:rgba(0,0,0,.45); display:flex; align-items:flex-start; justify-content:center; padding:8vh 16px; }
.pg-fullrate { position:relative; }
.pg-arrcard { background:var(--paper, #fff); border:1px solid var(--line); border-radius:12px; padding:18px 20px; width:min(720px, 100%); display:flex; flex-direction:column; gap:10px; box-shadow:0 12px 40px rgba(0,0,0,.35); }
.pg-arrcard h3 { margin:0; }
.pg-arrcols { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.pg-arrcol { border:1px solid var(--line); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:6px; min-height:120px; }
.pg-arrcol h4 { margin:0 0 4px; font-size:.8rem; letter-spacing:.1em; text-transform:uppercase; }
.pg-arritem { display:grid; grid-template-columns:2.4em 1fr auto auto 2.4em; align-items:center; gap:4px; border:1px solid var(--line); border-radius:8px; padding:4px 6px; }
.pg-arrname { font-weight:700; }
.pg-arrfoot { display:flex; justify-content:flex-end; gap:8px; }
.pg-fsbtn { margin-left:8px; }
[data-theme="tron-legacy"] .pg-host.pg-fullmode, [data-theme="tron-legacy"] .pg-host.pg-fullmode:fullscreen { background:#020c12; color:#cfefff; }
[data-theme="tron-legacy"] .pg-fbar { background:rgba(0,217,255,.05); border-bottom-color:rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .pg-col-left { border-right-color:rgba(0,217,255,.3); }
[data-theme="tron-legacy"] .pg-fblkhead { color:#7fe6ff; border-bottom-color:rgba(0,217,255,.4); text-shadow:0 0 8px rgba(0,217,255,.35); }
[data-theme="tron-legacy"] .pg-arrcard { background:#04141c; border-color:#00d9ff; }
[data-theme="tron-legacy"] .pg-arrcol, [data-theme="tron-legacy"] .pg-arritem { border-color:rgba(0,217,255,.3); }
.pg-work { display:flex; flex-direction:column; gap:10px; border-top:1px solid var(--line); padding-top:10px; }
.pg-workhead { display:flex; align-items:center; gap:10px; } .pg-workhead h4 { margin:0; flex:1; }
.pg-one { display:flex; flex-direction:column; gap:8px; }
.pg-onename { font-weight:700; }
.pg-sentat { margin:0; }
.pg-label { font-size:.72rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; opacity:.75; }
.pg-typed { white-space:pre-wrap; border:1px solid var(--line); border-radius:8px; padding:12px 14px; line-height:1.7; font-size:1rem; background:var(--paper); max-height:none; user-select:text; }
.pg-photohead { display:flex; align-items:center; gap:10px; flex-wrap:wrap; } .pg-photohead .pg-label { flex:1; }
.pg-reqon { background:#ffe14a !important; color:#3a3000 !important; border-color:#e0b800 !important; }
.pg-photos { display:flex; flex-direction:column; gap:12px; }
.pg-photo { margin:0; }
.pg-photobox img { width:100%; max-width:900px; border-radius:8px; border:1px solid var(--line); cursor:zoom-in; display:block; }
.pg-photo figcaption { font-size:.8rem; opacity:.75; margin-top:4px; }
.pg-host .pg-sent { color:var(--green); } .pg-host .pg-req { color:#c9a400; }
.pg-lightbox { position:fixed; inset:0; z-index:30000; background:rgba(0,0,0,.88); display:flex; align-items:center; justify-content:center; overflow:auto; outline:none; }
.pg-lightbox img { max-width:96vw; max-height:92vh; cursor:zoom-in; box-shadow:0 0 30px rgba(0,0,0,.6); }
.pg-lightbox.zoom { align-items:flex-start; justify-content:flex-start; }
.pg-lightbox.zoom img { max-width:none; max-height:none; cursor:zoom-out; }
.pg-lbhint { position:fixed; bottom:10px; left:0; right:0; text-align:center; color:#ddd; font-size:.85rem; pointer-events:none; }
[data-theme="tron-legacy"] .pg-typed { background:rgba(0,217,255,.04); border-color:rgba(0,217,255,.3); color:#e6fbff; }
[data-theme="tron-legacy"] .pg-work { border-top-color:rgba(0,217,255,.3); }
.pg-bankblock .rubric-bank-grid { width:100%; }
.pg-bankblock .rubric-bank-grid input { width:100%; }
.pg-who { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 14px; border-bottom:1px solid var(--line); padding-bottom:8px; }
.pg-name { font-family:var(--font-heading); font-size:1.4rem; font-weight:700; }
.pg-whosub { font-size:.85rem; opacity:.75; }
.pg-total { margin-left:auto; font-weight:700; font-size:1.1rem; color:var(--green); }
.pg-rubrics { display:flex; flex-direction:column; gap:10px; }
.pg-rub { border:1px solid var(--line); border-radius:10px; padding:8px 10px; display:flex; flex-direction:column; gap:6px; }
.pg-rubtop { display:flex; gap:10px; align-items:flex-start; flex-wrap:wrap; }
.pg-rubtext { flex:1 1 240px; font-weight:600; cursor:text; }
.pg-rubmeta { display:flex; gap:6px; align-items:center; flex:none; }
.pg-rubmeta select { font-size:.8rem; padding:2px 4px; }
.pg-w { display:inline-flex; align-items:center; gap:2px; font-size:.8rem; }
.pg-w input { width:4.2em; font-size:.8rem; padding:2px 4px; }
.pg-mini { padding:2px 7px !important; min-width:0; }
.pg-scores { display:flex; flex-wrap:wrap; gap:4px; }
.pg-sb { min-width:2.3em; padding:5px 8px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); font:inherit; font-weight:700; cursor:pointer; }
.pg-sb:hover { border-color:var(--green); }
.pg-sb.on { background:var(--green); border-color:var(--green); color:#fff; }
.pg-sbE { font-style:italic; } .pg-sbclr { font-weight:400; opacity:.7; }
.pg-warn { color:#b45309; font-size:.85rem; margin:0; }
.pg-add { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.pg-add select { max-width:320px; } .pg-add input { flex:1 1 220px; min-width:0; }
.pg-comment { display:flex; flex-direction:column; gap:4px; font-weight:600; }
.pg-comment textarea { font:inherit; font-weight:400; width:100%; }
.pg-next { display:flex; justify-content:flex-end; align-items:center; gap:10px; flex-wrap:wrap; }
.pg-bank, .pg-results { display:flex; flex-direction:column; gap:10px; max-width:860px; }
.pg-bankrow { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.pg-bankrow input { flex:1 1 300px; min-width:0; }
.pg-pickrow, .pg-actrow { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.pg-field { display:flex; flex-direction:column; gap:2px; font-size:.85rem; }
.pg-field input, .pg-field textarea { font:inherit; width:100%; }
.pg-results h4 { margin:10px 0 0; }
[data-theme="tron-legacy"] .pg-sb { background:rgba(0,217,255,.06); border-color:rgba(0,217,255,.35); color:#bff3ff; border-radius:4px; }
[data-theme="tron-legacy"] .pg-sb.on { background:#00d9ff; color:#001218; border-color:#00d9ff; box-shadow:0 0 10px rgba(0,217,255,.6); }
[data-theme="tron-legacy"] .pg-rub { border-color:rgba(0,217,255,.3); background:rgba(0,217,255,.03); }
[data-theme="tron-legacy"] .pg-total { color:#7fe6ff; }
[data-theme="tron-legacy"] .pg-who { border-bottom-color:rgba(0,217,255,.3); }
`;
  document.head.appendChild(css);
})();
