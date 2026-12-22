// ===== Class Material (stage 1: the basic structure) =====
// A "Class Material" tab per course. Each item is a real Google file (Slides / Docs / Sheets) created in the
// teacher's own Google Drive, inside "GradingGrid Class Material / <course name>". GradingGrid keeps only a tiny
// index per course (title, kind, Drive file id, dates) in classmaterial-<courseId>.json, so storage use stays minimal.
// Uses the existing drive.file permission: the app can only see files it created itself.
// Later stages (templates, course data, calendar, QR codes…) build on `items[].source` and the Drive helpers here.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const btn = (label, cls, fn) => { const b = mk("button", cls || "btn btn-ghost btn-small", label); b.type = "button"; b.addEventListener("click", fn); return b; };
  const reportBtn = document.getElementById("tab-reportcard-btn");
  const reportPanel = document.getElementById("reportcard-panel");
  if (!reportBtn || !reportPanel) return;

  const KINDS = {
    slides: { label: "Slideshow", plural: "Slideshows", icon: "🖼️", mime: "application/vnd.google-apps.presentation", url: (id) => `https://docs.google.com/presentation/d/${id}/edit` },
    doc: { label: "Document", plural: "Documents", icon: "📄", mime: "application/vnd.google-apps.document", url: (id) => `https://docs.google.com/document/d/${id}/edit` },
    sheet: { label: "Spreadsheet", plural: "Spreadsheets", icon: "📊", mime: "application/vnd.google-apps.spreadsheet", url: (id) => `https://docs.google.com/spreadsheets/d/${id}/edit` },
  };
  const ROOT_FOLDER = "GradingGrid Class Material";
  const SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email";
  const NO_DRIVE = "GradingGrid wasn't given access to Google Drive. Press the button again: on Google's permission screen, tick the box for Google Drive (“See, edit, create, and delete only the specific Google Drive files you use with this app”), then Continue.";

  // ---------- data (one small file per course) ----------
  const CM = {
    items: [], interactives: [], lessonQuizzes: {}, calendar: null, textbook: null, slideDefaults: null, slideDefaultsFromTemplate: false, courseId: null,
    file: (id) => `classmaterial-${id}.json`,
    async load(courseId) {
      this.courseId = courseId;
      const d = await storage.loadFile(this.file(courseId));
      this.items = d && Array.isArray(d.items) ? d.items : [];
      this.calendar = d && d.calendar && typeof d.calendar === "object" ? d.calendar : null;
      this.textbook = d && d.textbook && d.textbook.fileId ? d.textbook : null;
      this.slideDefaults = d && d.slideDefaults && typeof d.slideDefaults === "object" ? d.slideDefaults : null; // Setup's starting choices for new slideshows
      this.slideDefaultsFromTemplate = !!(d && d.slideDefaultsFromTemplate);
      this.lessonQuizzes = d && d.lessonQuizzes && typeof d.lessonQuizzes === "object" ? d.lessonQuizzes : {}; // Today's Lesson: { quizId: [lessonId] }
      this.interactives = d && Array.isArray(d.interactives) ? d.interactives : []; // Interactives: class polls (js/classmaterial-interactives.js)
    },
    async save() {
      if (!this.courseId) return;
      const out = { items: this.items, calendar: this.calendar, textbook: this.textbook, interactives: this.interactives || [] };
      if (Object.keys(this.lessonQuizzes || {}).length) out.lessonQuizzes = this.lessonQuizzes;
      if (this.slideDefaults) { out.slideDefaults = this.slideDefaults; out.slideDefaultsFromTemplate = this.slideDefaultsFromTemplate; }
      await storage.saveFile(this.file(this.courseId), out);
    },
    newId: () => `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };

  // ---------- Google access (token on demand; remembered only in memory) ----------
  const G = {
    token: null, exp: 0, email: "", _flight: null, needConsent: false, // needConsent: the last sign-in left out Drive access, so the next one shows Google's permission screen again // email: the Google account of the current token; the account to use is GoogleLink.email (Settings → Google account)
    connected() { return !!this.token && Date.now() < this.exp; },
    async gis() {
      const t0 = Date.now();
      while (!(window.google && google.accounts && google.accounts.oauth2)) {
        if (Date.now() - t0 > 8000) throw new Error("Google's sign-in library didn't load. Check your connection and reload.");
        await new Promise((r) => setTimeout(r, 100));
      }
    },
    /** Must be called from a click so the Google window isn't blocked. */
    async connect() {
      if (this.connected()) return this.token;
      if (this._flight) return this._flight;
      this._flight = (async () => {
        await this.gis();
        return new Promise((resolve, reject) => {
          const client = google.accounts.oauth2.initTokenClient({
            client_id: APP_CONFIG.google.clientId, scope: SCOPE,
            callback: (r) => {
              if (r.error) return reject(new Error(r.error_description || r.error));
              // Google lets people untick the Drive permission; without it every Drive call fails with 403 "insufficient scopes"
              const DRIVE = "https://www.googleapis.com/auth/drive.file";
              const hasDrive = google.accounts.oauth2.hasGrantedAllScopes ? google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE) : String(r.scope || "").split(" ").includes(DRIVE);
              if (!hasDrive) { this.needConsent = true; return reject(new Error(NO_DRIVE)); }
              this.needConsent = false;
              this.token = r.access_token; this.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000;
              this.whoami().then(() => (window.GoogleLink ? GoogleLink.accept(this.email) : null))
                .then(() => resolve(this.token), (e) => { this.disconnect(); reject(e); }); // wrong Google account: drop it
            },
            error_callback: (e) => reject(new Error(e && e.type === "popup_failed_to_open" ? "The Google window was blocked. Allow pop-ups for this site and try again." : (e && e.type) || "Google sign-in was cancelled.")),
          });
          const linked = (window.GoogleLink && GoogleLink.email) || "";
          const o = { prompt: this.needConsent ? "consent" : linked ? "" : "select_account" }; if (linked) o.hint = linked;
          client.requestAccessToken(o);
        });
      })();
      try { return await this._flight; } finally { this._flight = null; }
    },
    async whoami() {
      try {
        const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: "Bearer " + this.token } });
        const j = await r.json(); if (j.email) this.email = j.email;
      } catch (e) {}
    },
    disconnect() {
      if (this.token && window.google && google.accounts) { try { google.accounts.oauth2.revoke(this.token, () => {}); } catch (e) {} }
      this.token = null; this.exp = 0; this.email = "";
    },
    /** Any Google REST call with the signed-in token. Errors carry Google's own message. */
    async call(url, opt = {}) {
      await this.connect();
      const res = await fetch(url, {
        method: opt.method || "GET", headers: Object.assign({ Authorization: "Bearer " + this.token }, opt.body ? { "Content-Type": "application/json" } : {}),
        body: opt.body ? JSON.stringify(opt.body) : undefined,
      });
      if (res.status === 401) { this.token = null; this.exp = 0; if (!opt._retry) return this.call(url, Object.assign({}, opt, { _retry: true })); }
      if (!res.ok) {
        let m = ""; try { m = (await res.json()).error.message || ""; } catch (e) {}
        if (res.status === 403 && /insufficient authentication scopes|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(m)) { this.token = null; this.exp = 0; this.needConsent = true; const e = new Error(NO_DRIVE); e.status = 403; throw e; }
        const e = new Error(res.status === 404 ? "not-found" : /has not been used|is disabled/i.test(m) ? "The Google Slides API isn't switched on yet. In Google Cloud Console, open this project's APIs & Services and enable \"Google Slides API\" (one time)." : `Google said ${res.status}${m ? ": " + m : ""}`);
        e.status = res.status; throw e;
      }
      return res.status === 204 ? null : res.json();
    },
    /** fetch() with the Google token, for non-JSON calls (file upload / download). */
    async authed(url, init = {}) {
      await this.connect();
      const res = await fetch(url, Object.assign({}, init, { headers: Object.assign({ Authorization: "Bearer " + this.token }, init.headers || {}) }));
      if (res.status === 403) {
        let m = ""; try { m = await res.clone().text(); } catch (e) {}
        if (/insufficient authentication scopes|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(m)) { this.token = null; this.exp = 0; this.needConsent = true; throw new Error(NO_DRIVE); }
      }
      return res;
    },
    api(path, opt) { return this.call("https://www.googleapis.com/drive/v3" + path, opt); },
    async folder(name, parent) {
      const q = `mimeType='application/vnd.google-apps.folder' and trashed=false and name='${name.replace(/['\\]/g, "\\$&")}'` + (parent ? ` and '${parent}' in parents` : "");
      const found = await this.api(`/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`);
      if (found.files && found.files[0]) return found.files[0].id;
      const made = await this.api("/files?fields=id", { method: "POST", body: { name, mimeType: "application/vnd.google-apps.folder", parents: parent ? [parent] : undefined } });
      return made.id;
    },
  };

  /** Made in a Google account other than the linked one (so it can't be opened or checked from here). Items from before linking have no account and count as the linked one. */
  const elsewhere = (it) => { const l = window.GoogleLink && GoogleLink.email; return !!(it.account && l && it.account.toLowerCase() !== l.toLowerCase()); };
  /** Settings → Google account. */
  function openGoogleSettings() {
    const b = document.getElementById("settings-btn"); if (b) b.click();
    setTimeout(() => { const g = document.getElementById("google-link-block"); if (g) g.scrollIntoView({ behavior: "smooth", block: "center" }); }, 150);
  }
  window.addEventListener("ggo-google-forget", () => G.disconnect());

  // ---------- operations ----------
  const courseTitle = () => { const c = window.CoursesModule && CoursesModule.find ? CoursesModule.find(CM.courseId) : null; return (c && c.name) || "Course"; };
  async function courseFolder() { const root = await G.folder(ROOT_FOLDER); return G.folder(courseTitle(), root); }
  const FIELDS = "id,name,modifiedTime,trashed";
  async function createItem(kind, title) {
    const parent = await courseFolder();
    const f = await G.api(`/files?fields=${FIELDS}`, { method: "POST", body: { name: title, mimeType: KINDS[kind].mime, parents: [parent] } });
    const now = new Date().toISOString();
    const it = { id: CM.newId(), kind, title: f.name, fileId: f.id, account: G.email || undefined, createdAt: now, updatedAt: f.modifiedTime || now, source: null };
    CM.items.unshift(it); await CM.save(); return it;
  }
  async function duplicateItem(it) {
    const parent = await courseFolder();
    const f = await G.api(`/files/${it.fileId}/copy?fields=${FIELDS}`, { method: "POST", body: { name: `${it.title} (copy)`, parents: [parent] } });
    const now = new Date().toISOString();
    CM.items.unshift({ id: CM.newId(), kind: it.kind, title: f.name, fileId: f.id, account: G.email || undefined, createdAt: now, updatedAt: f.modifiedTime || now, source: it.source || null });
    await CM.save();
  }
  /** A file linked from a template becomes this course's own: a Google Drive copy in this course's folder (same name). */
  async function ownCopy(it) {
    const parent = await courseFolder();
    const f = await G.api(`/files/${it.fileId}/copy?fields=${FIELDS}`, { method: "POST", body: { name: it.title, parents: [parent] } });
    Object.assign(it, { fileId: f.id, title: f.name, account: G.email || undefined, updatedAt: f.modifiedTime || new Date().toISOString(), shared: false });
    await CM.save(); return f;
  }
  async function renameItem(it, title) {
    await G.api(`/files/${it.fileId}?fields=${FIELDS}`, { method: "PATCH", body: { name: title } });
    it.title = title; await CM.save();
  }
  async function trashItem(it) {
    try { await G.api(`/files/${it.fileId}`, { method: "PATCH", body: { trashed: true } }); } catch (e) { if (e.status !== 404) throw e; }
    CM.items = CM.items.filter((x) => x !== it); await CM.save();
  }
  /** Re-reads names / modified times from Drive; marks files that were deleted there. */
  async function refreshAll() {
    for (const it of CM.items) {
      if (elsewhere(it)) continue; // made in a different Google account: can't be checked from this one
      try { const f = await G.api(`/files/${it.fileId}?fields=${FIELDS}`); it.title = f.name; it.updatedAt = f.modifiedTime || it.updatedAt; it.missing = !!f.trashed; }
      catch (e) { if (e.status === 404) it.missing = true; else throw e; }
    }
    await CM.save();
  }

  // ---------- screen ----------
  const css = mk("style");
  css.textContent = `
#classmaterial-panel .cm-row { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:0 0 10px; }
#classmaterial-panel .cm-google { font-size:.88rem; color:var(--ink-soft,#666); }
#classmaterial-panel .cm-newmenu { display:flex; gap:6px; flex-wrap:wrap; }
#classmaterial-panel .cm-list { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
#classmaterial-panel .cm-item { display:grid; grid-template-columns:auto 1fr auto; gap:6px 12px; align-items:center; background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:10px; padding:10px 14px; }
#classmaterial-panel .cm-ico { font-size:1.7rem; }
#classmaterial-panel .cm-title { font-family:var(--font-heading); font-weight:700; font-size:1.08rem; color:var(--ink); text-decoration:none; }
#classmaterial-panel .cm-title:hover { text-decoration:underline; }
#classmaterial-panel .cm-meta { font-size:.8rem; color:var(--ink-soft,#777); }
#classmaterial-panel .cm-sharedmeta { color:var(--green); font-weight:600; }
/* the pad's main selector, top left: Quizzes · Slideshows · Worksheets */
#classmaterial-panel .cm-selector { display:inline-flex; align-items:center; gap:2px; flex-wrap:wrap; }
#classmaterial-panel .cm-sel { font:inherit; font-size:inherit; letter-spacing:inherit; text-transform:inherit; background:none; border:0; border-radius:4px; color:inherit; opacity:.55; cursor:pointer; padding:2px 8px; }
#classmaterial-panel .cm-sel:hover { opacity:.85; } #classmaterial-panel .cm-sel.on { opacity:1; font-weight:700; color:var(--green); }
#classmaterial-panel .cm-sel + .cm-sel { border-left:1px solid var(--line); border-radius:0; }
[data-theme="tron-legacy"] #classmaterial-panel .cm-sel.on { color:#fff; text-shadow:0 0 8px rgba(0,217,255,.8); }
[data-theme="tron-legacy"] #classmaterial-panel .cm-sel + .cm-sel { border-left-color:rgba(0,217,255,.3); }
#classmaterial-panel .cmf-search { margin-left:auto; width:120px; font:inherit; font-size:.75rem; padding:2px 6px; border:1px solid var(--line); border-radius:4px; background:var(--paper); color:var(--ink); text-transform:none; letter-spacing:normal; }
#classmaterial-panel .cmf-body { display:flex; flex-direction:column; gap:8px; }
#classmaterial-panel .cmf-title { font-family:var(--font-heading); font-weight:700; font-size:1.25rem; color:var(--ink); text-decoration:none; }
#classmaterial-panel .cmf-title:hover { text-decoration:underline; }
#classmaterial-panel .cmf-host .cmf-acts { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; justify-content:flex-start !important; }
#classmaterial-panel .cmf-host .jr-pad-screen.cmf-alt { display:flex !important; flex-direction:column; grid-template-columns:none !important; }
#classmaterial-panel .cmf-host .cmf-alt > .jr-pad-dethead { flex:none; }
#classmaterial-panel .cmf-host .cmf-alt > .cmf-altbody { flex:1; min-height:0; overflow:auto; }
/* every section's pad (Quiz Game's too): as tall as what's in it, no scroll bars of its own */
#classmaterial-panel .cmq-pad, #classmaterial-panel .cmq-pad .jr-pad-stack, #classmaterial-panel .cmq-pad .jr-pad-screen { height:auto !important; max-height:none !important; }
#classmaterial-panel .cmq-pad .jr-pad-screen { overflow:clip !important; }
#classmaterial-panel .cmq-pad .jr-pad-list, #classmaterial-panel .cmq-pad .jr-pad-detail { height:auto !important; max-height:none !important; }
#classmaterial-panel .cmq-pad .jr-pad-rows, #classmaterial-panel .cmq-pad .jr-pad-detbody, #classmaterial-panel .cmq-pad .jr-pad-alt-body { flex:1 0 auto !important; height:auto !important; max-height:none !important; overflow:visible !important; }
#classmaterial-panel .cmq-pad .jr-pad-detail { align-self:start; } #classmaterial-panel .cmq-pad .jr-pad-detail.cm-stick { position:sticky; top:8px; }
/* a page covering the screen (Games played) takes its place instead of lying over it */
#classmaterial-panel .cmq-pad .jr-pad-screen.jr-pad-alt { position:relative !important; inset:auto !important; }
#classmaterial-panel .cmq-pad .jr-pad-stack.jr-pad-alt-on > :not(.jr-pad-alt) { display:none !important; }
#classmaterial-panel .cmf-linked { color:var(--green); }
#classmaterial-panel .cmf-host .jr-pad-row.gone .jr-pad-t { text-decoration:line-through; opacity:.6; }
#classmaterial-panel .cm-item.gone { opacity:.6; }
#classmaterial-panel a.btn { text-decoration:none; }
#classmaterial-panel .cm-acts { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
#classmaterial-panel .cm-soon { margin-top:18px; padding:10px 14px; border:1px dashed var(--line); border-radius:10px; color:var(--ink-soft,#777); font-size:.88rem; }
@media (max-width:640px){ #classmaterial-panel .cm-item { grid-template-columns:auto 1fr; } #classmaterial-panel .cm-acts { grid-column:1 / -1; justify-content:flex-start; } }
`;
  document.head.appendChild(css);

  const tabBtn = mk("button", "tab-btn", "Class Material"); tabBtn.id = "tab-classmaterial-btn";
  (document.getElementById("tab-journal-btn") || reportBtn).after(tabBtn);
  const panel = mk("div", "tab-panel"); panel.id = "classmaterial-panel"; panel.hidden = true;
  (document.getElementById("journal-panel") || reportPanel).after(panel);

  let filter = "all", query = "", busy = "", note = "", loadedFor = null;
  if (window.GoogleLink) GoogleLink.onChange(() => { if (panel && !panel.hidden && typeof render === "function") { try { render(); } catch (e) {} } });
  const fmt = (iso) => { try { return new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return ""; } };
  const say = (t) => { note = t || ""; const n = panel.querySelector(".cm-note"); if (n) n.textContent = note; };
  async function run(label, fn) {
    if (busy) return; busy = label; say(label + "…");
    try { await fn(); say(""); } catch (e) { say(e.message === "not-found" ? "That file is no longer in your Drive." : e.message); }
    busy = ""; render();
  }

  let view = "materials", section = "slides";
  const SECTIONS = [["today", "Today's Lesson"], ["calendar", "Lesson calendar"], ["slides", "Slideshows"], ["worksheets", "Worksheets"], ["interactives", "Interactives"], ["game", "Quiz Game"]]; // quizzes: Scoring → Quiz Bank
  /** The pad's top-left label: the main selector (Quizzes · Slideshows · Worksheets). */
  function padSelector() {
    panel.dataset.section = section; // (Vintage dresses each section as its own object: folder, notepad, booklet)
    const sp = mk("span", "cm-selector");
    SECTIONS.forEach(([k, label]) => {
      const b = btn(label, `cm-sel${section === k ? " on" : ""}`, () => { if (section === k) return; section = k; view = "materials"; render(); });
      b.setAttribute("aria-pressed", String(section === k)); sp.appendChild(b);
    });
    return sp;
  }
  function render() {
    panel.innerHTML = "";
    if (!CM.courseId) { panel.appendChild(mk("p", "hint", "Open a course to see its class material.")); return; }
    const body = mk("div"); panel.appendChild(body);
    if (section === "today") { if (API.todayPad) API.todayPad(body); else body.appendChild(mk("p", "hint", "Today's Lesson isn't available.")); return; } // js/classmaterial-today.js
    if (section === "calendar") { calendarPad(body); return; }
    if (section === "interactives") { if (API.interactives) API.interactives(body); else body.appendChild(mk("p", "hint", "Interactives aren't available.")); return; }
    if (section === "quiz" || section === "game") { if (API.quizLibrary) API.quizLibrary(body, { game: section === "game" }); else body.appendChild(mk("p", "hint", "Quizzes aren't available.")); return; }
    filesPad(body);
  }

  // ---------- Slideshows / Worksheets: the same datapad as Quizzes ----------
  // Index (left): this section's files. Information (right): the chosen file and what you can do with it.
  // Slideshows' pills switch the big screen to the Lesson calendar, Pictures and the Materials Bank.
  const SECTION_KINDS = { slides: ["slides"], worksheets: ["doc", "sheet"] };
  const selected = {}; // section → item id
  function itemActions(it, acts) {
    const K = KINDS[it.kind] || KINDS.doc;
    const open = mk("a", "btn btn-ghost btn-small", it.kind === "slides" ? "Open / Present" : "Open"); open.href = K.url(it.fileId); open.target = "_blank"; open.rel = "noopener"; acts.appendChild(open);
    if (it.shared) {
      acts.appendChild(btn("Make this course's own copy", "btn btn-primary btn-small", () => run("Making this course's own copy", () => (API.ownCopy ? API.ownCopy(it) : ownCopy(it)))));
      acts.appendChild(btn("Remove from list", "btn btn-ghost btn-small", () => { if (confirm("Remove the link from this course's list? The file stays in your Google Drive (and in the template's other courses).")) { CM.items = CM.items.filter((x) => x !== it); CM.save().then(render); } }));
      return;
    }
    if (API.itemActions) API.itemActions(it, acts);
    acts.appendChild(btn("Rename", "btn btn-ghost btn-small", () => { const t = prompt("New name:", it.title); if (t && t.trim() && t.trim() !== it.title) run("Renaming", () => renameItem(it, t.trim())); }));
    acts.appendChild(btn("Duplicate", "btn btn-ghost btn-small", () => run("Duplicating", () => duplicateItem(it))));
    acts.appendChild(btn("Remove from list", "btn btn-ghost btn-small", () => { if (confirm("Remove from this list? The file stays in your Google Drive.")) { CM.items = CM.items.filter((x) => x !== it); CM.save().then(render); } }));
    acts.appendChild(btn("Delete", "btn btn-ghost btn-small cmq-danger", () => { if (confirm(`Move "${it.title}" to the Google Drive trash?`)) run("Deleting", () => trashItem(it)); }));
  }
  /** The Lesson calendar (its own section in the selector, left of Slideshows): the whole screen. */
  function calendarPad(body) {
    if (API.mirrorPadCss) API.mirrorPadCss();
    const host = mk("div", "cmq-host cmf-host"); body.appendChild(host);
    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad cmf-pad");
    const head = mk("div", "jr-stage-head");
    const n = CM.calendar && Array.isArray(CM.calendar.lessons) ? CM.calendar.lessons.length : 0;
    head.append(padSelector(), mk("span", "", `${n} lesson${n === 1 ? "" : "s"}`));
    const stack = mk("div", "jr-pad-stack");
    const screen = mk("div", "jr-pad-screen cmf-alt");
    const dh = mk("div", "jr-pad-dethead"); dh.appendChild(mk("span", "jr-pad-dlabel", "Lesson calendar"));
    const db = mk("div", "jr-pad-detbody cmf-altbody");
    screen.append(dh, db); stack.appendChild(screen);
    try { if (API.views && API.views.calendar) API.views.calendar.render(db); else db.appendChild(mk("p", "hint", "The Lesson calendar isn't available.")); } catch (e) { db.appendChild(mk("p", "hint", e.message)); }
    const foot = mk("div", "jr-stage-foot"); foot.append(mk("span", "", "Lesson calendar"), mk("span", ""), mk("span", "", courseTitle()));
    wrap.append(head, stack, foot); host.appendChild(wrap);
    fitSoon();
  }
  function filesPad(body) {
    if (API.mirrorPadCss) API.mirrorPadCss();
    const kinds = SECTION_KINDS[section] || ["slides"], slides = section === "slides";
    const host = mk("div", "cmq-host cmf-host"); body.appendChild(host);
    const mine = CM.items.filter((i) => kinds.includes(i.kind));
    const views = slides ? Object.assign({ materials: { label: "Slideshows" } }, Object.fromEntries(Object.entries(API.views || {}).filter(([k]) => k !== "calendar")) /* the Lesson calendar has its own place in the selector */, API.afterMaterials ? { bank: { label: "Materials Bank", render: (h) => API.afterMaterials(h) } } : {}) : { materials: { label: "Worksheets" } };
    if (!views[view]) view = "materials";

    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad cmf-pad");
    const head = mk("div", "jr-stage-head");
    const linkedN = mine.filter((i) => i.shared).length;
    head.append(padSelector(), mk("span", "", `${mine.length} ${slides ? "slideshow" : "worksheet"}${mine.length === 1 ? "" : "s"}${linkedN ? ` · ${linkedN} linked from the template` : ""}`));

    // ----- Command -----
    const cmd = mk("div", "jr-pad-cmd");
    const ch = mk("div", "jr-pad-cmdhead"); ch.appendChild(mk("span", "", "Command")); cmd.appendChild(ch);
    const top = mk("div", "panel-toolbar pad-toolbar cm-toolbar");
    const readout = mk("div", "pad-readout pad-readout-tron");
    readout.append(mk("span", "count-badge", String(mine.length)), mk("span", "pad-readout-label", slides ? "Slideshows" : "Worksheets"));
    top.appendChild(readout);
    const main = mk("div", "panel-toolbar-buttons pad-main"); top.appendChild(main);
    const nm = mk("div", "cm-newmenu pad-group"); nm.dataset.label = "Create";
    kinds.forEach((k) => { const v = KINDS[k]; nm.appendChild(btn(`+ New ${v.label.toLowerCase()}`, "btn btn-ghost", () => {
      if (k === "slides" && API.newSlideshow) return API.newSlideshow();
      const t = prompt(`Name for the new ${v.label.toLowerCase()}:`, `${courseTitle()} – ${v.label}`);
      if (t && t.trim()) run(`Creating ${v.label.toLowerCase()}`, () => createItem(k, t.trim()));
    })); });
    main.appendChild(nm);
    if (slides && API.calLinks) { // the same switch as in the Lesson calendar's Links
      const lk = mk("div", "pad-group"); lk.dataset.label = "Lesson calendar";
      const l = mk("label", "cm-calchk"), x = mk("input"); x.type = "checkbox"; x.checked = API.calLinks.slidesOn();
      l.append(x, document.createTextNode(" Link slideshows with lessons"));
      l.title = "Linked: each lesson can have its slideshow (cover, goals and calendar slide follow the lesson); a unique slideshow with no lesson can still be made. Not linked: those slides don't follow a lesson; you can still choose the lesson a slideshow is for.";
      x.addEventListener("change", async () => { try { note = await API.calLinks.setSlides(x.checked); } catch (e) { note = e.message; } render(); });
      lk.appendChild(l); main.appendChild(lk);
    }
    const drive = mk("div", "pad-group"); drive.dataset.label = "Google Drive"; main.appendChild(drive);
    const linked = window.GoogleLink ? GoogleLink.email : "";
    drive.appendChild(mk("span", "cm-google", linked ? `Google: ${linked}` : "No Google account linked yet."));
    drive.appendChild(linked
      ? btn("Change…", "btn btn-ghost btn-small", openGoogleSettings)
      : btn("Link Google account", "btn btn-ghost btn-small", async () => { try { await GoogleLink.pick(); note = ""; } catch (e) { note = e.message; } render(); }));
    drive.appendChild(btn("↻ Refresh from Drive", "btn btn-ghost btn-small", () => run("Refreshing", refreshAll)));
    main.appendChild(mk("span", "result cm-note", note));
    cmd.appendChild(top);

    const stack = mk("div", "jr-pad-stack"); stack.appendChild(cmd);
    let screen;
    if (view === "materials") {
      screen = mk("div", "jr-pad-screen cmf-screen");
      // ----- Index -----
      const list = mk("div", "jr-pad-list");
      const lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", slides ? "Slideshow index" : "Worksheet index"));
      const q = mk("input", "cmf-search"); q.type = "search"; q.placeholder = "Search…"; q.value = query;
      lh.appendChild(q);
      const rows = mk("div", "jr-pad-rows");
      list.append(lh, rows);
      const shown = () => mine.filter((i) => !query.trim() || i.title.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
      if (!mine.some((i) => i.id === selected[section])) selected[section] = (shown()[0] || {}).id || null;
      const drawRows = () => {
        rows.innerHTML = "";
        const L = shown();
        if (!L.length) { rows.appendChild(mk("div", "jr-blank jr-pad-empty", mine.length ? "Nothing matches." : `Nothing here yet. Use “+ New ${slides ? "slideshow" : "document"}” above — it's made in your own Google Drive.`)); return; }
        L.forEach((it, i) => {
          const K = KINDS[it.kind] || KINDS.doc, on = it.id === selected[section];
          const r = mk("button", `jr-pad-row jr-pad-full${on ? " on" : ""}${it.missing ? " gone" : ""}`); r.type = "button"; r.setAttribute("aria-pressed", String(on));
          const tp = mk("span", "jr-pad-rowtop");
          tp.append(mk("span", "jr-pad-n", String(i + 1).padStart(2, "0")), mk("span", "jr-pad-d", K.label));
          if (it.shared) tp.appendChild(mk("span", "jr-pad-task cmf-linked", "Linked"));
          const meta = (API.itemMeta ? API.itemMeta(it) : "").replace(/^ · /, "");
          r.append(tp, mk("span", "jr-pad-t", it.title), mk("span", "jr-pad-s", meta || `edited ${fmt(it.updatedAt)}`));
          r.addEventListener("click", () => { selected[section] = it.id; render(); });
          rows.appendChild(r);
        });
      };
      q.addEventListener("input", () => { query = q.value; drawRows(); });
      drawRows();
      // ----- Information -----
      const det = mk("div", "jr-pad-detail");
      const it = mine.find((i) => i.id === selected[section]);
      const dh = mk("div", "jr-pad-dethead"); dh.appendChild(mk("span", "jr-pad-dlabel", slides ? "Slideshow information" : "Worksheet information"));
      const db = mk("div", "jr-pad-detbody cmf-body");
      if (!it) db.appendChild(mk("p", "hint", mine.length ? "Pick one in the index." : `${slides ? "Slideshows" : "Documents and spreadsheets"} are made in your own Google Drive, in “GradingGrid Class Material / ${courseTitle()}”.`));
      else {
        const K = KINDS[it.kind] || KINDS.doc;
        const a = mk("a", "cmf-title", it.title); a.href = K.url(it.fileId); a.target = "_blank"; a.rel = "noopener"; db.appendChild(a);
        db.appendChild(mk("div", "cm-meta", `${K.label}${API.itemMeta ? API.itemMeta(it) : ""} · edited ${fmt(it.updatedAt)}${elsewhere(it) ? ` · in ${it.account}'s Drive (not the linked account)` : it.missing ? " · missing from Drive" : ""}`));
        if (it.shared) db.appendChild(mk("p", "cm-meta cm-sharedmeta", "Linked from the template: the same Google file as the template's other courses. Make this course's own copy to change its class, day or period labels."));
        const acts = mk("div", "cm-acts cmf-acts"); itemActions(it, acts); db.appendChild(acts);
        if (API.itemLessons) db.appendChild(API.itemLessons(it)); // "For lesson" (js/classmaterial-today.js)
        if (API.itemPreview) API.itemPreview(it, db); // its pages or slides (js/classmaterial-preview.js)
      }
      det.append(dh, db);
      screen.append(list, det);
    } else { // a pill's page (Lesson calendar, Pictures, Materials Bank) fills the big screen
      screen = mk("div", "jr-pad-screen cmf-alt");
      const dh = mk("div", "jr-pad-dethead"); dh.appendChild(mk("span", "jr-pad-dlabel", views[view].label));
      const db = mk("div", "jr-pad-detbody cmf-altbody");
      screen.append(dh, db);
      try { views[view].render(db); } catch (e) { db.appendChild(mk("p", "hint", e.message)); }
    }
    stack.appendChild(screen);

    // ----- pills: the big screen's pages -----
    const foot = mk("div", "jr-stage-foot");
    const bars = mk("span", "jr-sf-bars jr-pad-bars"); bars.setAttribute("role", "tablist");
    Object.entries(views).forEach(([k, v]) => {
      const x = mk("button", `jr-pad-bar${view === k ? " on" : ""}`); x.type = "button"; x.setAttribute("role", "tab"); x.setAttribute("aria-selected", String(view === k));
      x.append(mk("i"), mk("span", "", v.label)); x.addEventListener("click", () => { view = k; render(); }); bars.appendChild(x);
    });
    foot.append(mk("span", "", "Link"), bars, mk("span", "", courseTitle()));
    wrap.append(head, stack, foot);
    host.appendChild(wrap);
    fitSoon();
  }
  // Every section's pad is as tall as what's in it — at least down to the bottom of the window — and only the page
  // scrolls. The information beside a long index stays in view while it fits the window (cm-stick).
  function fitGrow(wrap) {
    const screen = [...wrap.querySelectorAll(".jr-pad-stack > .jr-pad-screen")].pop(); // (the last: a page covering the others)
    if (!screen || !wrap.offsetHeight || panel.hidden) return;
    const ring = 8, top = wrap.getBoundingClientRect().top + window.scrollY, rest = wrap.offsetHeight - screen.offsetHeight;
    const h = `${Math.max(340, Math.floor(window.innerHeight - top - rest - ring - 8))}px`;
    if (screen.style.minHeight !== h) screen.style.minHeight = h;
    const det = screen.querySelector(":scope > .jr-pad-detail");
    if (!det) return;
    stick(det);
    if (window.ResizeObserver && !det._ro) { det._ro = new ResizeObserver(() => { if (det.isConnected) stick(det); else det._ro.disconnect(); }); det._ro.observe(det); } // e.g. a preview arrived
  }
  function stick(det) {
    const on = det.offsetHeight <= window.innerHeight - 16;
    det.classList.toggle("cm-stick", on);
    // too tall to stay in view, and its top is off the screen just after picking something: go up to it
    if (!on && Date.now() - pickedAt < 20000 && det.getBoundingClientRect().top < 0) { pickedAt = 0; setTimeout(() => { if (det.isConnected) window.scrollTo({ top: Math.max(0, det.getBoundingClientRect().top + window.scrollY - 8) }); }, 60); }
  }
  let pickedAt = 0; // when an index row was last clicked (and the page not scrolled by hand since)
  panel.addEventListener("click", (e) => { if (e.target.closest(".jr-pad-row")) pickedAt = Date.now(); }, true);
  ["wheel", "touchmove"].forEach((t) => window.addEventListener(t, () => { pickedAt = 0; }, { passive: true }));
  function fit() { const wrap = panel.querySelector(".cmf-pad"); if (wrap) fitGrow(wrap); }
  let fitQ = false;
  function fitSoon() { fit(); if (fitQ) return; fitQ = true; requestAnimationFrame(() => { fitQ = false; fit(); }); }
  window.addEventListener("resize", fitSoon);

  async function ensureLoaded() {
    const cid = (window.AttendanceModule && AttendanceModule.currentCourseId) || (window.ScoringModule && ScoringModule.currentCourseId);
    if (!cid) { CM.courseId = null; return; }
    if (loadedFor === cid && CM.courseId === cid) return;
    try { say("Loading…"); await CM.load(cid); loadedFor = cid; say(""); } catch (e) { CM.items = []; CM.courseId = cid; say(`Couldn't load: ${e.message}`); }
  }

  const origShowTab = window.showTab;
  window.showTab = function (tab) {
    origShowTab.apply(this, arguments);
    const on = tab === "classmaterial";
    panel.hidden = !on; tabBtn.classList.toggle("tab-btn-active", on);
    if (on) ensureLoaded().then(render);
  };
  tabBtn.addEventListener("click", () => window.showTab("classmaterial"));
  // Other files (classmaterial-slides.js) plug in through this object.
  const API = { views: {}, newSlideshow: null, itemMeta: null, itemActions: null, afterMaterials: null, quizLibrary: null };
  Object.assign(API, { copyFile: ownCopy, padSelector, fitSoon, show(k) { if (k === "quiz" && API.openQuizBank) return API.openQuizBank(); section = k; render(); }, showView(k) { if (k === "calendar") { section = "calendar"; render(); return; } section = "slides"; view = k; render(); }, render, run, say, ensureLoaded, G, CM, KINDS, mk, btn, courseTitle, createItem, fmt, courseFolder, fitGrow });
  window.ClassMaterial = API;
  API.ensureLoaded = ensureLoaded;
  API.isElsewhere = elsewhere;
  /** Opens a slideshow or worksheet in its section. */
  API.showItem = (it) => { section = it.kind === "slides" ? "slides" : "worksheets"; view = "materials"; query = ""; selected[section] = it.id; render(); };
})();
