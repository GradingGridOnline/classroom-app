// ===== Journal bulletin (data) =====
// The Bulletin at the top of the Journal's index lists the entries marked "On the bulletin" in every course. The mark is
// kept on the entry itself (entry.bulletin); journal-bulletin.json holds a copy of each marked entry, so the bulletin
// opens without reading every course's journal:
//   { items: [{ id, courses:[courseId], date, subject, text, rich, tags, mode, done, nStudents, createdAt, updatedAt }],
//     seen: { itemKey: updatedAt } }   (seen: other people's items already opened; see "groups")
// JournalModule.save() keeps the copies up to date. Loaded after journal.js, before journalui.js.
//
// Groups (several teachers sharing): not built yet. When they are, register where the other members' bulletin items
// come from: JournalBulletin.groupSource = async () => [{ ...item, by: "name", group: "group name", courseName }].
// Everything else is ready: they're listed with the teacher's name, and each one not opened yet counts in unread()
// (the orange mark on the Bulletin and on the Journal tab). A group's items must never carry student names.
const JournalBulletin = {
  FILE: "journal-bulletin.json",
  items: [], seen: {}, group: [], groupSource: null,
  _at: 0, _chain: Promise.resolve(), _writing: 0, _subs: [],

  onChange(fn) { this._subs.push(fn); },
  _changed() { this._subs.forEach((fn) => { try { fn(); } catch (e) {} }); },
  async _read() {
    const d = (await storage.loadFile(this.FILE)) || {};
    return { items: Array.isArray(d.items) ? d.items : [], seen: d.seen && typeof d.seen === "object" ? d.seen : {} };
  },
  /** One change at a time: reads the file as it is now, applies fn(data) (true = changed), saves. */
  _edit(fn) {
    this._writing++;
    const run = this._chain.then(async () => {
      const d = await this._read();
      if (fn(d)) await storage.saveFile(this.FILE, d);
      this.items = d.items; this.seen = d.seen; this._at = Date.now();
    }).finally(() => { this._writing--; });
    this._chain = run.catch(() => {});
    return run.then(() => this._changed());
  },
  /** Reads the bulletin (at most once a minute) and the groups' items. */
  async load(force) {
    if (!this._writing && (force || Date.now() - this._at > 60000)) { const d = await this._read(); if (!this._writing) { this.items = d.items; this.seen = d.seen; this._at = Date.now(); } }
    if (this.groupSource) { try { this.group = (await this.groupSource()) || []; } catch (e) { /* the last ones stay */ } }
    this._changed();
  },

  copyOf(e, courseId) {
    return { id: e.id, courses: [courseId, ...(e.sharedWith || []).filter((x) => x !== courseId)], date: e.date, subject: e.subject || "", text: e.text || "", rich: e.rich || "", tags: [...(e.tags || [])],
      mode: e.mode, done: !!e.done, nStudents: (e.students || []).length, createdAt: e.createdAt, updatedAt: e.updatedAt };
  },
  /** Brings the bulletin in line with one course's journal (called each time that journal is saved). */
  syncCourse(courseId, entries) {
    const mine = entries.filter((e) => e.bulletin), ids = new Set(mine.map((e) => e.id));
    const known = this._at && !this.items.some((x) => x.courses.includes(courseId));
    if (!mine.length && known) return Promise.resolve(); // nothing on it from here
    const fresh = mine.map((e) => this.copyOf(e, courseId));
    return this._edit((d) => {
      const before = JSON.stringify(d.items);
      d.items = d.items.filter((x) => !x.courses.includes(courseId) && !ids.has(x.id)).concat(fresh);
      const order = (l) => JSON.stringify(l.map((x) => JSON.stringify(x)).sort());
      return order(JSON.parse(before)) !== order(d.items);
    });
  },
  /** Takes an entry of another course off the bulletin: in every journal that has it, and here. */
  async takeOff(item) {
    for (const id of item.courses) {
      const file = JournalModule.fileName(id), d = await storage.loadFile(file);
      const e = d && Array.isArray(d.entries) && d.entries.find((x) => x.id === item.id);
      if (e && e.bulletin) { e.bulletin = false; await storage.saveFile(file, d); }
    }
    await this._edit((d) => { const n = d.items.length; d.items = d.items.filter((x) => x.id !== item.id); return d.items.length !== n; });
  },

  // ----- other people's items (groups) -----
  key(x) { return `${x.by || ""}|${x.id}`; },
  isUnread(x) { return !!x.by && String(this.seen[this.key(x)] || "") < String(x.updatedAt || ""); },
  unread() { return this.group.filter((x) => this.isUnread(x)).length; },
  markSeen(x) {
    if (!this.isUnread(x)) return;
    this.seen[this.key(x)] = x.updatedAt; this._changed();
    const live = new Set(this.group.map((g) => this.key(g)));
    this._edit((d) => { d.seen = Object.fromEntries(Object.entries({ ...d.seen, [this.key(x)]: x.updatedAt }).filter(([k]) => live.has(k))); return true; }).catch(() => {});
  },
};
window.JournalBulletin = JournalBulletin;

(function () {
  const J = JournalModule, save = J.save;
  J.save = async function () {
    const id = this.currentCourseId, entries = JSON.parse(JSON.stringify(this.entries));
    await save.apply(this, arguments);
    JournalBulletin.syncCourse(id, entries).catch((e) => console.warn("Bulletin not updated:", e.message)); // tried again with the next save
  };
})();
