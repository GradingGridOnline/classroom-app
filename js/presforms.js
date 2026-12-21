// ===== Presentation Calc online forms =====
// Lets students score presentations on their phones instead of with CSV sheets.
//   Audience form: scan QR -> School ID -> score every OTHER group on the active Audience rubrics.
//   Peer form:     scan QR -> School ID -> rate each member of your own group.
// A form is saved in Supabase (see presentation-forms-setup.sql). Students never see the class list:
// the server checks the School ID and only then returns the questions.
// Each launched QR code is a DATA SET stored in the project (project.scoreUploads, with token =
// the form is still open). "Get Responses" copies the saved answers into the data set; the
// calculations only read the data set marked "in use" for each kind (see ScoringModule).

const PresentationFormsModule = {
  KINDS: ["teacher", "audience", "peer"],

  _client() {
    if (typeof storage === "undefined" || !storage || !storage.client) throw new Error("Not signed in.");
    return storage.client;
  },

  _explain(error) {
    const text = `${(error && error.code) || ""} ${(error && error.message) || ""}`;
    if (/PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find the function/i.test(text)) {
      return new Error("Supabase needs the presentation-forms update. Run presentation-forms-setup.sql in Supabase (SQL Editor), then try again.");
    }
    return new Error((error && error.message) || "Something went wrong.");
  },

  _newToken() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  },

  urlFor(token) {
    return new URL(`presform.html?c=${encodeURIComponent(token)}`, location.href).href;
  },

  setOf(project, uploadId) {
    return (project.scoreUploads || []).find((u) => u.id === uploadId) || null;
  },

  /** What students see and who may answer, built from the project as it is right now. */
  DEFAULT_TEACHER: "Score each group that presents. Higher numbers are good, lower numbers are bad. You can leave a comment for each group.",
  DEFAULT_AUDIENCE: "Rate each group that presents. Higher numbers are good, lower numbers are bad. You can leave a comment for each group. Only the teacher can see your answer.",
  build(toolId, projectId, kind, set) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    if (!project) throw new Error("That project no longer exists.");
    const ts = project.templateSettings;
    const groups = ScoringModule.presentationGroups(toolId, projectId);
    if (groups.length === 0) throw new Error('No groups yet — import a seating arrangement with Group Numbers on the "Student Groups" subtab first.');
    const courseStudents = (window.RosterModule && RosterModule.students) || [];
    const byId = new Map(courseStudents.map((s) => [s.id, s]));
    const groupOf = new Map(project.roster.map((e) => [e.studentId, e.group || null]));

    if (kind === "audience" || kind === "teacher") {
      const isTeacher = kind === "teacher";
      const rubrics = ScoringModule.presentationColumns(toolId, projectId)
        .filter((c) => c.kind === kind)
        .map((c) => ({ id: c.entryId, text: c.text, points: c.points }));
      if (rubrics.length === 0) throw new Error(`Activate at least one ${isTeacher ? "Teacher" : "Audience"} rubric first (the "Rubrics" subtab).`);
      const custom = (ts.audienceInstructions || "").trim(); // older, section-wide (Audience)
      const own = String((set && set.instructions) || "").trim(); // this form's own (Control Settings → Instructions)
      const config = {
        instructions: own || (isTeacher ? PresentationFormsModule.DEFAULT_TEACHER : custom || PresentationFormsModule.DEFAULT_AUDIENCE),
        comments: ScoringModule.presentationSetComments(project, set, kind), // each QR form has its own Comments on/off
        rubrics,
        groups,
      };
      // the phrases this form offers under its comment boxes (chosen on the form's own line)
      const phrases = window.PhraseBankModule ? PhraseBankModule.forForm(ScoringModule.presentationSetPhraseCollections(project, set, kind)) : [];
      if (phrases.length) config.phrases = phrases;
      if (isTeacher) return { config, people: [] }; // teachers type their name; there is no list to check
      const people = courseStudents
        .filter((s) => String(s.schoolId || "").trim())
        .map((s) => ({ sid: String(s.schoolId).trim(), name: s.name || "", studentId: s.id, group: groupOf.get(s.id) || null }));
      return { config, people };
    }

    const highest = ts.peerHighestScore;
    const custom = (ts.peerInstructions || "").trim();
    const config = {
      instructions:
        custom ||
        `Rate how much each member of your group contributed to your presentation. If a member did a good job and worked hard, rate them a ${highest}. If they didn't work hard, give them a 0. Only the teacher can see your answer.`,
      highest,
    };
    // Students exempt from peer evaluation go on the list with no group: nobody gets them to rate, and they have nobody to rate.
    const exempt = (id) => ScoringModule.isPeerExempt(project, id);
    // Who students rate: their own group (the server's list), or the whole class — for everyone or for chosen students.
    // The class list goes with the form (names only, no School IDs); the form shows it to the students it's for.
    if (ts.peerScope === "all" || ts.peerScope === "some") {
      const sorted = courseStudents.slice().sort((a, b) => (Number(a.classNumber) || 1e9) - (Number(b.classNumber) || 1e9) || String(a.name).localeCompare(String(b.name)));
      config.peerAll = {
        to: ts.peerScope === "all" ? "all" : sorted.filter((s) => ts.peerScopeIds.includes(s.id) && !exempt(s.id)).map((s) => s.name || ""),
        members: sorted.filter((s) => !exempt(s.id)).map((s) => ({ id: s.id, name: s.name || (s.classNumber ? `#${s.classNumber}` : "(unnamed)") })),
      };
    }
    const people = project.roster
      .filter((e) => e.group && !exempt(e.studentId))
      .map((e) => {
        const live = byId.get(e.studentId);
        return {
          sid: String((live ? live.schoolId : e.schoolId) || "").trim(),
          name: (live ? live.name : e.name) || (e.classNumber ? `#${e.classNumber}` : "(unnamed)"),
          studentId: e.studentId,
          group: e.group,
          order: e.classNumber || 0,
        };
      })
      .filter((p) => p.sid);

    // Students who aren't in a group can still type their ID and are told there is nothing for them to rate.
    const inGroups = new Set(project.roster.filter((e) => e.group && !exempt(e.studentId)).map((e) => e.studentId));
    courseStudents.forEach((s) => {
      const sid = String(s.schoolId || "").trim();
      if (sid && !inGroups.has(s.id)) people.push({ sid, name: s.name || "", studentId: s.id, group: null });
    });
    return { config, people };
  },

  /** Saves the questions + allowed students to the server. Returns { shared: [School IDs left out because several students have them], people }. */
  async _publish(toolId, projectId, kind, token, closesAt, timeLimit, set) {
    if (window.PhraseBankModule) await PhraseBankModule.ensureLoaded();
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const { config, people } = this.build(toolId, projectId, kind, set);
    const maxA = Number(set && set.maxAttempts) || 0;
    if (maxA > 0) config.maxAttempts = maxA; // attempts per person (checked by the server: sql/pres-attempts.sql)
    if (maxA > 0 && set.showAttempts === false) config.hideAttempts = true; // don't tell people how many attempts they have left
    if (set && set.allowBlank === false) config.noBlank = true; // Teacher / Audience: every answer must be filled in (no "Submit with blank answers")
    config.closesAt = closesAt || null; // (older forms) a fixed closing time for everyone
    config.timeLimit = Number(timeLimit) > 0 ? Number(timeLimit) : null; // minutes each student gets, counted from when THEY log in
    const title = `${project.name}${kind === "peer" ? " — rate your group members" : kind === "teacher" ? " — teacher scores" : " — score the presentations"}`;
    const { data, error } = await this._client().rpc("pres_publish", { p_token: token, p_title: title, p_config: config, p_people: people });
    if (error) throw this._explain(error);
    return { shared: data || [], people };
  },

  /** Adds an empty data set with no QR code yet (its row's "Launch New QR Code" button opens one). */
  addSet(toolId, projectId, kind, name) {
    if (!ScoringModule.getPresentationProject(toolId, projectId)) throw new Error("That project no longer exists.");
    return ScoringModule.addPresentationUpload(toolId, projectId, { kind, name, token: null, respondentCount: 0 });
  },

  /** An open form takes a changed setting (Comments, Time limit, Attempts) at once: its questions are sent again. */
  async refresh(toolId, projectId, uploadId) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const set = project && this.setOf(project, uploadId);
    if (!set || !set.token) return;
    await this._publish(toolId, projectId, set.kind, set.token, set.closesAt || null, set.timeLimit || null, set);
  },

  /** Opens a new form (a new QR code) for an existing data set. Returns { url, shared, count }. */
  async launch(toolId, projectId, uploadId, minutes) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const set = project && this.setOf(project, uploadId);
    if (!set) throw new Error("That data set no longer exists.");
    if (set.token) return { url: this.urlFor(set.token), shared: [], count: 0 };
    if (window.PhraseBankModule) await PhraseBankModule.ensureLoaded();
    this.build(toolId, projectId, set.kind); // fail early with a readable message
    const token = this._newToken();
    const client = this._client();
    const { error } = await client.from("pres_forms").insert({ token, kind: set.kind, title: project.name });
    if (error) throw this._explain(error);
    let result;
    const timeLimit = Number(minutes) > 0 ? Number(minutes) : null; // per student, starting at their login
    try {
      result = await this._publish(toolId, projectId, set.kind, token, null, timeLimit, set);
    } catch (err) {
      await client.from("pres_forms").delete().eq("token", token);
      throw err;
    }
    set.token = token;
    set.closesAt = null;
    set.timeLimit = timeLimit;
    return { url: this.urlFor(token), shared: result.shared, count: result.people.length };
  },

  /** Opens a new form and stores a new (empty) data set for it. Returns { set, url, shared, count }. */
  async create(toolId, projectId, kind, name) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    if (!project) throw new Error("That project no longer exists.");
    this.build(toolId, projectId, kind); // fail early with a readable message
    const token = this._newToken();
    const client = this._client();
    const { error } = await client.from("pres_forms").insert({ token, kind, title: project.name });
    if (error) throw this._explain(error);
    let result;
    try {
      result = await this._publish(toolId, projectId, kind, token);
    } catch (err) {
      await client.from("pres_forms").delete().eq("token", token);
      throw err;
    }
    const set = ScoringModule.addPresentationUpload(toolId, projectId, { kind, name, token, respondentCount: 0 });
    return { set, url: this.urlFor(token), shared: result.shared, count: result.people.length };
  },

  /**
   * Copies every saved answer into the data set (replacing what it held) and first refreshes the
   * form so it follows the current rubrics, groups and roster. Returns { responses, expected, missing: [names], note }.
   */
  async sync(toolId, projectId, uploadId) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const set = project && this.setOf(project, uploadId);
    if (!set || !set.token) throw new Error("This data set's form is closed, so there is nothing new to get.");
    const kind = set.kind;
    let note = "";
    try {
      await this._publish(toolId, projectId, kind, set.token, set.closesAt || null, set.timeLimit || null, set);
    } catch (err) {
      note = ` (The form could not be refreshed: ${err.message})`;
    }
    const client = this._client();
    const { data: rows, error } = await client.from("pres_responses").select("respondent, payload, submitted_at").eq("token", set.token).order("submitted_at", { ascending: true });
    if (error) throw this._explain(error);
    const { data: form, error: formError } = await client.from("pres_forms").select("people").eq("token", set.token).maybeSingle();
    if (formError) throw this._explain(formError);
    let people = (form && form.people) || [];
    if (kind === "peer") { // students with nobody to rate (exempt, or in no group) aren't waited for
      const key = (v) => ScoringModule._matchKey(v);
      const none = new Set(this.build(toolId, projectId, kind, set).people.filter((p) => !p.group).map((p) => key(p.sid)));
      people = people.filter((p) => !none.has(key(p.sid)));
    }

    const scores = [];
    const comments = [];
    const ratings = [];
    (rows || []).forEach((row) => {
      const who = row.respondent;
      const p = row.payload || {};
      if (kind !== "peer") {
        Object.entries(p.scores || {}).forEach(([group, perRubric]) =>
          Object.entries(perRubric || {}).forEach(([entryId, value]) => scores.push([who, Number(group), entryId, kind === "teacher" && String(value).toUpperCase() === "E" ? "E" : Number(value)])) // Teacher forms can send E (exempt)
        );
        Object.entries(p.comments || {}).forEach(([group, text]) => text && comments.push([who, Number(group), String(text)]));
        if (p.global && kind === "teacher") comments.push([who, 0, String(p.global)]); // only teachers can leave a comment for everyone
      } else {
        Object.entries(p.ratings || {}).forEach(([studentId, value]) => ratings.push([who, studentId, Number(value)]));
      }
    });
    // Scores and comments typed in by hand (respondent "manual:…") are not on the server, so they are kept.
    const isManual = (r) => String(r[0]).startsWith("manual:");
    (set.scores || []).filter(isManual).forEach((r) => scores.push(r));
    (set.comments || []).filter(isManual).forEach((r) => comments.push(r));
    set.scores = scores;
    set.comments = comments;
    set.ratings = ratings;
    set._manualCount = new Set([...scores, ...comments].filter(isManual).map((r) => r[0])).size;
    set.respondentCount = (rows || []).length + set._manualCount;
    set.syncedAt = new Date().toISOString();

    const answered = new Set((rows || []).map((r) => String(r.respondent)));
    const missing = kind === "teacher" ? [] : people.filter((p) => !answered.has(String(p.sid))).map((p) => p.name || p.sid);
    return { responses: set.respondentCount, expected: kind === "teacher" ? 0 : people.length, missing, note };
  },

  /**
   * Who has logged in on this data set's open form (and who has sent answers): { logins: Map(normalised School ID ->
   * { first, last, n }), sent: Map(normalised School ID -> last send time) }. Needs sql/pres-logins.sql.
   */
  async logins(toolId, projectId, uploadId) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const set = project && this.setOf(project, uploadId);
    if (!set || !set.token) throw new Error("This form's QR code is closed, so there are no logins to show.");
    const norm = (t) => String(t || "").replace(/\s/g, "").toLowerCase();
    const client = this._client();
    const { data, error } = await client.from("pres_logins").select("respondent, first_at, last_at, n").eq("token", set.token);
    if (error) {
      if (/PGRST20[25]|42P01|schema cache|does not exist|Could not find/i.test(`${error.code || ""} ${error.message || ""}`)) throw new Error("Supabase needs one update for this: run sql/pres-logins.sql once in Supabase (SQL Editor → New query → paste → Run).");
      throw this._explain(error);
    }
    const logins = new Map((data || []).map((r) => [norm(r.respondent), { first: r.first_at, last: r.last_at, n: r.n || 1 }]));
    const sent = new Map();
    const { data: rows } = await client.from("pres_responses").select("respondent, submitted_at").eq("token", set.token);
    (rows || []).forEach((r) => sent.set(norm(r.respondent), r.submitted_at));
    return { logins, sent };
  },

  /** Closes the form (its QR code stops working) and deletes the answers on the server. The data set stays. */
  async close(toolId, projectId, uploadId) {
    const project = ScoringModule.getPresentationProject(toolId, projectId);
    const set = project && this.setOf(project, uploadId);
    if (!set || !set.token) return;
    const { error } = await this._client().from("pres_forms").delete().eq("token", set.token);
    if (error) throw this._explain(error);
    set.token = null;
    set.closesAt = null;
    set.timeLimit = null;
  },

  /** Finds forms whose time limit has passed in this tool: copies their answers into the data set, then closes them. Returns the names handled. */
  async closeExpired(toolId) {
    const done = [];
    for (const project of ScoringModule.presentationProjects(toolId) || []) {
      for (const set of project.scoreUploads || []) {
        if (!set.token || !set.closesAt || new Date(set.closesAt).getTime() > Date.now()) continue;
        try { await this.sync(toolId, project.id, set.id); await this.close(toolId, project.id, set.id); done.push(set.name || "data set"); } catch (e) { /* tries again next time */ }
      }
    }
    return done;
  },

  /** Deletes a data set; if its form is still open, closes it first. */
  async remove(toolId, projectId, uploadId) {
    await this.close(toolId, projectId, uploadId);
    ScoringModule.removePresentationUpload(toolId, projectId, uploadId);
  },
};

window.PresentationFormsModule = PresentationFormsModule;
