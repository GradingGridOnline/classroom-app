// ===== Attendance: students check in with their phones (sql/att-checkin.sql, checkin.html) =====
// A course's check-in link (a QR code by the door). The server accepts a check-in only during a class's check-in
// time (from N minutes before it starts to M after) and only from the allowed networks (the school Wi-Fi's addresses);
// refused tries are written down too. Check-ins are evidence beside your own marks — they never change them.
// Settings: AttendanceModule.settings.checkin = { token, open, networks: [..], before, after, manual: [{ s, n, from, to }] }
// Fetched check-ins (kept with the course's attendance): AttendanceModule.checkins = { [sessionId]: { [studentId]: [{ at, ip, ok, reason, device }] }, _other: [...] }
// Load AFTER app.js and attendance.js.
(function () {
  if (typeof AttendanceModule === "undefined" || typeof renderAttendanceSettings !== "function") return;
  const A = AttendanceModule;
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
  const btn = (label, fn, cls, title) => { const b = mk("button", cls || "btn btn-ghost btn-small", label); b.type = "button"; if (title) b.title = title; b.addEventListener("click", fn); return b; };
  const hhmm = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
  const day = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString([], { month: "numeric", day: "numeric" }); };
  const localDate = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const CI = {
    cfg() {
      const c = A.settings.checkin || (A.settings.checkin = {});
      if (!Array.isArray(c.networks)) c.networks = [];
      if (!Array.isArray(c.manual)) c.manual = [];
      if (typeof c.before !== "number") c.before = 10;
      if (typeof c.after !== "number") c.after = 15;
      return c;
    },
    db() { if (typeof storage === "undefined" || !storage || !storage.client) throw new Error("Sign in first (phone check-in uses your Supabase account)."); return storage.client; },
    explain(e) {
      const t = `${(e && e.code) || ""} ${(e && e.message) || ""}`;
      if (/PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find/i.test(t)) return new Error("Supabase needs the phone check-in setup: run sql/att-checkin.sql in Supabase (SQL Editor), then try again.");
      return new Error((e && e.message) || "Something went wrong.");
    },
    newToken() { const S = "abcdefghjkmnpqrstuvwxyz23456789", r = new Uint8Array(8); crypto.getRandomValues(r); return Array.from(r, (x) => S[x % S.length]).join(""); },
    url(token) { return new URL(`checkin.html?c=${encodeURIComponent(token)}`, location.href).href; },
    course() { return window.CoursesModule ? CoursesModule.find(A.currentCourseId) : null; },
    title() { const c = this.course(); return (c && c.name) || "Class"; },
    people() { return ((window.RosterModule && RosterModule.students) || []).filter((s) => String(s.schoolId || "").trim()).map((s) => ({ sid: String(s.schoolId).trim(), name: s.name || "" })); },
    /** The class's start time, from its period (the class's own in the schedule, else the course's). */
    startOf(session) {
      if (!session || !session.date || !window.PeriodsModule) return null;
      const p = PeriodsModule.find(A.periodIdOf(session, this.course()));
      if (!p || !/^\d{1,2}:\d{2}/.test(p.startTime || "")) return null;
      const d = new Date(`${session.date}T${p.startTime.padStart(5, "0")}`);
      return isNaN(d) ? null : d;
    },
    /** Every class's check-in time, and any "open now" windows still running. */
    windows() {
      const c = this.cfg(), out = [];
      A.sessions.forEach((s) => {
        const st = this.startOf(s); if (!st) return;
        out.push({ s: s.id, n: s.number, start: st.toISOString(), from: new Date(st - c.before * 60000).toISOString(), to: new Date(+st + c.after * 60000).toISOString() });
      });
      c.manual = c.manual.filter((w) => new Date(w.to) > new Date());
      return out.concat(c.manual);
    },
    payload() { const c = this.cfg(); return { title: this.title(), people: this.people(), settings: { networks: c.networks.filter(Boolean), windows: this.windows() } }; },
    published: new Map(), // token -> what was sent last
    async publish(force) {
      const c = this.cfg(); if (!c.token) return;
      const p = this.payload(), sig = JSON.stringify([p, c.open !== false]);
      if (!force && this.published.get(c.token) === sig) return;
      const { error } = await this.db().from("att_checkin_links").update(Object.assign({ open: c.open !== false }, p)).eq("token", c.token);
      if (error) throw this.explain(error);
      this.published.set(c.token, sig);
    },
    async create() {
      const p = this.payload();
      let token = this.newToken(), error = null;
      for (let i = 0; i < 4; i++) {
        ({ error } = await this.db().from("att_checkin_links").insert(Object.assign({ token }, p)));
        if (!error) break;
        if (/23505|duplicate/i.test(`${error.code} ${error.message}`)) { token = this.newToken(); continue; }
        break;
      }
      if (error) throw this.explain(error);
      const c = this.cfg(); c.token = token; c.open = true;
      this.published.set(token, JSON.stringify([p, true]));
    },
    async remove() {
      const c = this.cfg(); if (!c.token) return;
      const { error } = await this.db().from("att_checkin_links").delete().eq("token", c.token);
      if (error) throw this.explain(error);
      c.token = null; c.open = false;
    },
    lastFetch: 0,
    /** The check-ins (and refused tries) from Supabase, filed under each class and student. */
    async fetch() {
      const c = this.cfg(); if (!c.token) return 0;
      this.lastFetch = Date.now();
      const db = this.db();
      const link = await db.from("att_checkin_links").select("id").eq("token", c.token).maybeSingle();
      if (link.error) throw this.explain(link.error);
      if (!link.data) throw new Error("This course's check-in link is no longer in Supabase. Turn phone check-in off and on again.");
      const r = await db.from("att_checkins").select("school_id, name, session_id, at, ip, device, ok, reason").eq("link_id", link.data.id).order("at", { ascending: true }).limit(5000);
      if (r.error) throw this.explain(r.error);
      const bySid = new Map(((window.RosterModule && RosterModule.students) || []).map((s) => [String(s.schoolId || "").trim().toLowerCase(), s]));
      const byDate = new Map(A.sessions.filter((s) => s.date).map((s) => [s.date, s]));
      const out = { _other: [] };
      (r.data || []).forEach((x) => {
        const st = bySid.get(String(x.school_id).trim().toLowerCase());
        const e = { at: x.at, ip: x.ip || "", ok: !!x.ok, reason: x.reason || "", device: x.device || "", name: x.name || "", sid: x.school_id };
        const ses = x.session_id ? A.sessions.find((s) => s.id === x.session_id) : byDate.get(localDate(x.at)); // a try outside the time: filed under that day's class
        if (!st || !ses) { out._other.push(e); return; }
        ((out[ses.id] = out[ses.id] || {})[st.id] = out[ses.id][st.id] || []).push(e);
      });
      out._other = out._other.slice(-100);
      A.checkins = out;
      return (r.data || []).length;
    },
    /** Who else did this phone check in for that class? */
    sharedWith(sessionId, studentId, device) {
      if (!device) return [];
      const m = (A.checkins || {})[sessionId] || {};
      return Object.keys(m).filter((id) => id !== studentId && m[id].some((e) => e.ok && e.device === device))
        .map((id) => { const s = window.RosterModule && RosterModule.students.find((x) => x.id === id); return s ? s.name : "?"; });
    },
    async myIp() {
      const { data, error } = await this.db().rpc("att_my_ip");
      if (error) throw this.explain(error);
      return data || "";
    },
  };
  window.AttCheckIn = CI;

  // a wide pattern for an address: 133.11.52.40 → ["133.11.52.*", "133.11.*"]; 2001:2f8:1c:44::9 → ["2001:2f8:1c:44:*", "2001:2f8:1c:*"]
  const patternsFor = (ip) => {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) { const p = ip.split("."); return [`${p[0]}.${p[1]}.${p[2]}.*`, `${p[0]}.${p[1]}.*`]; }
    if (ip.includes(":")) { const p = ip.split(":").filter((x) => x !== ""); return [`${p.slice(0, 4).join(":")}:*`, `${p.slice(0, 3).join(":")}:*`]; }
    return [];
  };
  const save = () => { try { if (window.GGOAutosave && GGOAutosave.enabled()) GGOAutosave.flush(); } catch (e) {} };

  // ---------- evidence beside your marks ----------
  const reasonText = { off_network: "not on the allowed network", not_now: "outside the check-in time" };
  function mark(student, session) {
    const list = ((A.checkins || {})[session.id] || {})[student.id];
    if (!list || !list.length) return null;
    const ok = list.find((e) => e.ok), code = (A.getRecord(student.id, session.id) || {}).code || "";
    const m = mk("span", "ci-mark");
    const lines = list.map((e) => `${e.ok ? "✓ Checked in" : `✗ Refused (${reasonText[e.reason] || e.reason})`} ${day(e.at)} ${hhmm(e.at)}${e.ip ? ` from ${e.ip}` : ""}`);
    if (ok) {
      const shared = CI.sharedWith(session.id, student.id, ok.device);
      m.classList.add(shared.length ? "warn" : "ok");
      m.textContent = `📱 ${hhmm(ok.at)}${shared.length ? " ⚠" : ""}`;
      if (shared.length) lines.push(`⚠ The same phone also checked in: ${shared.join(", ")}`);
      if (code === "A") { m.classList.add("clash"); lines.push("You marked Absent, but they checked in from the allowed network."); }
    } else { m.classList.add("bad"); m.textContent = `📱✗ ${hhmm(list[list.length - 1].at)}`; }
    m.title = lines.join("\n");
    return m;
  }
  const origControls = window.buildAttendanceRecordControls;
  window.buildAttendanceRecordControls = function (student, session) {
    const out = origControls.apply(this, arguments);
    try { const m = !student.excludeFromSeating && mark(student, session); if (m) out.push(m); } catch (e) {}
    return out;
  };

  // ---------- keep the link up to date; get new check-ins now and then ----------
  let pending = false;
  async function sync(force) {
    const c = CI.cfg();
    if (!c.token || pending) return;
    if (!force && Date.now() - CI.lastFetch < 60000) { CI.publish().catch(() => {}); return; }
    pending = true;
    try { await CI.publish(); await CI.fetch(); save(); window.renderAttendance(); }
    catch (e) { status(e.message, true); }
    finally { pending = false; }
  }
  // every minute while Attendance is on screen (and the browser tab is in front), without waiting for a click
  setInterval(() => {
    const panel = document.getElementById("attendance-panel");
    if (!CI.cfg || !A.currentCourseId || !(A.settings && A.settings.checkin && A.settings.checkin.token)) return;
    if (document.hidden || !panel || panel.hidden || !panel.offsetParent) return;
    const ae = document.activeElement;
    if (ae && panel.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return; // not while you're typing or choosing in it
    sync(false);
  }, 20000);
  const origRender = window.renderAttendance;
  window.renderAttendance = function () {
    const r = origRender.apply(this, arguments);
    if (!pending) setTimeout(() => sync(false), 0);
    return r;
  };

  // ---------- Attendance Settings: Phone check-in ----------
  let statusEl = null, ipShown = "", lastStatus = ["", false];
  const status = (t, bad) => { lastStatus = [t || "", !!bad]; if (statusEl) { statusEl.textContent = t || ""; statusEl.classList.toggle("bad", !!bad); } };
  async function act(fn, done) {
    try { status("Working…"); const msg = await fn(); save(); window.renderAttendance(); status(msg || done || ""); }
    catch (e) { status(e.message, true); }
  }
  function showQr() {
    const c = CI.cfg(), url = CI.url(c.token);
    const ov = mk("div", "ci-qr-ov"), box = mk("div", "ci-qr-box");
    box.append(mk("div", "ci-qr-title", CI.title()), mk("div", "ci-qr-sub", "Attendance — check in with your phone (school Wi-Fi)"));
    const holder = mk("div", "ci-qr-code"); box.appendChild(holder);
    box.appendChild(mk("div", "ci-qr-url", url));
    const bar = mk("div", "ci-qr-bar");
    bar.append(btn("Print", () => window.print(), "btn btn-ghost btn-small"), btn("Close", () => ov.remove(), "btn btn-primary btn-small"));
    box.appendChild(bar); ov.appendChild(box); document.body.appendChild(ov);
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    const draw = () => { try { new QRCode(holder, { text: url, width: 360, height: 360, correctLevel: QRCode.CorrectLevel.M }); } catch (e) { holder.textContent = url; } };
    if (window.QRCode) draw();
    else { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"; s.onload = draw; s.onerror = () => { holder.textContent = "The QR code couldn't load (check the internet connection). The link:"; }; document.head.appendChild(s); }
  }
  function block() {
    const c = CI.cfg(), box = mk("div", "attendance-settings-block ci-block");
    box.appendChild(mk("h4", "", "Phone check-in (students)"));
    box.appendChild(mk("p", "hint", "Students scan a QR code by the door and check in with their School ID. It's accepted only during each class's check-in time and only from the networks below (the school Wi-Fi) — from phone data or a train it's refused, and the try is still recorded. Check-ins show beside your own marks in the table (📱 time); they never change your marks."));
    if (!CI.people().length) box.appendChild(mk("p", "hint", "No students with a School ID on the Roster yet. Everything can be set up now; check-ins are accepted once students are added (the check-in list updates by itself)."));
    statusEl = mk("p", "result ci-status");
    statusEl.textContent = lastStatus[0]; statusEl.classList.toggle("bad", lastStatus[1]); // (kept across redraws)
    if (!c.token) {
      box.appendChild(btn("Turn on phone check-in", () => act(async () => { await CI.create(); return "Phone check-in is on. Add the school Wi-Fi's network below, then show the QR code."; }), "btn btn-primary btn-small"));
      box.appendChild(statusEl);
      return box;
    }
    // the link
    const row = mk("div", "ci-row");
    row.appendChild(mk("span", `ci-state ${c.open !== false ? "on" : "off"}`, c.open !== false ? "● On" : "○ Off"));
    row.append(
      btn("Show QR code", showQr, "btn btn-ghost btn-small", "The QR code to put up by the door or on the screen"),
      btn("Copy link", async () => { try { await navigator.clipboard.writeText(CI.url(c.token)); status("Link copied."); } catch (e) { status(CI.url(c.token)); } }),
      btn("Get check-ins", () => act(async () => { await CI.publish(true); const n = await CI.fetch(); return `${n} check-in${n === 1 ? "" : "s"} and tries so far.`; }), "btn btn-ghost btn-small", "Check-ins also come in by themselves about once a minute while Attendance is open"),
      btn(c.open !== false ? "Turn off" : "Turn on", () => act(async () => { c.open = c.open === false; await CI.publish(true); return c.open ? "Phone check-in is on." : "Phone check-in is off: the QR code shows “not active”."; })),
      btn("Delete link", () => { if (!confirm("Delete this course's check-in link and its log in Supabase? The check-ins already in your attendance stay; the QR code stops working.")) return; act(async () => { await CI.remove(); return "Deleted."; }); }, "btn btn-ghost btn-small cmq-danger"));
    box.appendChild(row);
    // networks
    box.appendChild(mk("h5", "", "Allowed networks"));
    const ta = mk("textarea", "ci-nets"); ta.rows = 3; ta.value = c.networks.join("\n");
    ta.placeholder = "One per line, e.g.\n133.11.*\n2001:2f8:1c:*\n10.20.0.0/16";
    ta.addEventListener("change", () => { c.networks = ta.value.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean); act(async () => { await CI.publish(true); return c.networks.length ? "Networks saved." : "No networks: check-ins are accepted from anywhere."; }); });
    box.appendChild(ta);
    box.appendChild(mk("p", "hint", "Use * for “anything after this”, or a range like 10.20.0.0/16. Empty = any network (not locked). Find the school Wi-Fi's address from a computer or phone connected to it — the same Wi-Fi students use — with the button below."));
    const ipRow = mk("div", "ci-row");
    const ipBtn = btn(ipShown ? `This device: ${ipShown}` : "Find this computer's address", () => act(async () => { ipShown = await CI.myIp(); return ipShown ? `This computer's address is ${ipShown}.` : "The address couldn't be read."; }));
    ipRow.appendChild(ipBtn);
    patternsFor(ipShown).forEach((p) => { if (!c.networks.includes(p)) ipRow.appendChild(btn(`Add ${p}`, () => act(async () => { c.networks.push(p); await CI.publish(true); return `${p} added.`; }), "btn btn-ghost btn-small", "Allow every address that starts like this")); });
    box.appendChild(ipRow);
    // times
    box.appendChild(mk("h5", "", "Check-in time"));
    const tRow = mk("div", "ci-row");
    const num = (v, set) => { const i = mk("input"); i.type = "number"; i.min = 0; i.max = 180; i.value = v; i.style.width = "64px"; i.addEventListener("change", () => { set(Math.max(0, Math.min(180, Math.round(Number(i.value) || 0)))); act(async () => { await CI.publish(true); return "Check-in time saved."; }); }); return i; };
    tRow.append(mk("span", "", "Opens"), num(c.before, (v) => { c.before = v; }), mk("span", "", "min before class starts, closes"), num(c.after, (v) => { c.after = v; }), mk("span", "", "min after."));
    box.appendChild(tRow);
    const ws = CI.windows().filter((w) => new Date(w.to) > new Date()).sort((a, b) => new Date(a.from) - new Date(b.from));
    const nowW = ws.find((w) => new Date(w.from) <= new Date());
    const timed = A.sessions.filter((s) => CI.startOf(s)).length, dated = A.sessions.filter((s) => s.date).length;
    box.appendChild(mk("p", nowW ? "ci-now" : "hint", nowW ? `Open now for class ${nowW.n || ""} until ${hhmm(nowW.to)}.` : ws[0] ? `Next: class ${ws[0].n || ""}, ${day(ws[0].from)} ${hhmm(ws[0].from)}–${hhmm(ws[0].to)}.` : "No check-in time coming up."));
    if (!timed) box.appendChild(mk("p", "cmq-warn", dated ? "The classes have dates but no start time: give the course (or each class) a period with a start time — Menu → Periods — so check-in opens by itself." : "The classes have no dates yet: set the class dates above, and a period with a start time for the course."));
    const manRow = mk("div", "ci-row"), mins = mk("input"); mins.type = "number"; mins.min = 1; mins.max = 180; mins.value = 15; mins.style.width = "64px";
    manRow.append(btn("Open now", () => act(async () => {
      const today = localDate(new Date().toISOString()), ses = A.sessions.find((s) => s.date === today) || null;
      if (!ses) throw new Error("No class is dated today. Set today's date on a class first (its column in the table).");
      const m = Math.max(1, Math.min(180, Number(mins.value) || 15));
      c.manual.push({ s: ses.id, n: ses.number, from: new Date().toISOString(), to: new Date(Date.now() + m * 60000).toISOString() });
      await CI.publish(true); return `Open now for class ${ses.number}, ${m} minutes.`;
    }), "btn btn-ghost btn-small", "Open check-in for today's class right now (besides the times above)"), mk("span", "", "for"), mins, mk("span", "", "minutes (today's class)"));
    box.appendChild(manRow);
    // refused tries
    const tries = [];
    Object.keys(A.checkins || {}).forEach((k) => { if (k === "_other") return; Object.values(A.checkins[k]).forEach((l) => l.forEach((e) => { if (!e.ok) tries.push(e); })); });
    ((A.checkins || {})._other || []).forEach((e) => tries.push(e));
    if (tries.length) {
      box.appendChild(mk("h5", "", "Refused tries (latest)"));
      const list = mk("div", "ci-tries");
      tries.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12).forEach((e) => {
        const r = mk("div", "ci-try");
        r.appendChild(mk("span", "", `${day(e.at)} ${hhmm(e.at)} · ${e.name || e.sid} · ${reasonText[e.reason] || e.reason || "?"}${e.ip ? ` · ${e.ip}` : ""}`));
        if (e.reason === "off_network" && e.ip) { const p = patternsFor(e.ip)[0]; if (p && !c.networks.includes(p)) r.appendChild(btn(`Allow ${p}`, () => { if (!confirm(`Allow every address starting ${p.replace("*", "")}? Only do this if it is the school Wi-Fi.`)) return; act(async () => { c.networks.push(p); await CI.publish(true); return `${p} added.`; }); }, "btn btn-ghost btn-small", "If this was the school Wi-Fi")); }
        list.appendChild(r);
      });
      box.appendChild(list);
    }
    box.appendChild(statusEl);
    return box;
  }
  const origSettings = window.renderAttendanceSettings;
  window.renderAttendanceSettings = function () {
    const r = origSettings.apply(this, arguments);
    try { const body = document.getElementById("attendance-settings-body"); if (body && body.children.length) body.appendChild(block()); } catch (e) {}
    return r;
  };

  const st = mk("style"); st.textContent = `
.ci-mark { display:inline-block; margin-top:3px; padding:0 5px; border-radius:3px; font-size:.72rem; line-height:1.5; white-space:nowrap; cursor:help; border:1px solid transparent; }
.ci-mark.ok { background:color-mix(in srgb, #1e7a3c 16%, transparent); color:#1e7a3c; }
.ci-mark.warn { background:color-mix(in srgb, #c07a1c 20%, transparent); color:#8a5a00; }
.ci-mark.bad { background:color-mix(in srgb, #b3261e 14%, transparent); color:#b3261e; }
.ci-mark.clash { border-color:#e07b00; box-shadow:0 0 0 1px #e07b00; }
[data-theme="tron-legacy"] .ci-mark.ok { color:#3dffb0; } [data-theme="tron-legacy"] .ci-mark.warn { color:#ffb347; } [data-theme="tron-legacy"] .ci-mark.bad { color:#ff6b6b; }
.ci-block h5 { margin:12px 0 4px; }
.ci-row { display:flex; flex-wrap:wrap; align-items:center; gap:6px 8px; margin:6px 0; }
.ci-state.on { color:#1e7a3c; font-weight:700; } .ci-state.off { opacity:.7; font-weight:700; }
[data-theme="tron-legacy"] .ci-state.on { color:#3dffb0; }
.ci-nets { width:100%; max-width:420px; font-family:ui-monospace,monospace; }
.ci-now { color:#1e7a3c; font-weight:700; } [data-theme="tron-legacy"] .ci-now { color:#3dffb0; }
.ci-tries { display:flex; flex-direction:column; gap:4px; font-size:.85rem; }
.ci-try { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.ci-status.bad { color:#b3261e; }
.ci-qr-ov { position:fixed; inset:0; z-index:9999; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; }
.ci-qr-box { background:#fff; color:#111; border-radius:12px; padding:24px 28px; text-align:center; max-width:94vw; }
.ci-qr-title { font-size:1.6rem; font-weight:800; } .ci-qr-sub { color:#444; margin:2px 0 14px; }
.ci-qr-code { display:flex; justify-content:center; margin:0 auto 12px; } .ci-qr-code img, .ci-qr-code canvas { max-width:72vmin; height:auto !important; }
.ci-qr-url { font:12px ui-monospace,monospace; color:#555; word-break:break-all; margin-bottom:12px; }
.ci-qr-bar { display:flex; gap:8px; justify-content:center; }
/* only while the QR overlay is open — otherwise every other print (seating chart, reports) came out blank */
@media print { body:has(> .ci-qr-ov) > *:not(.ci-qr-ov) { display:none !important; } .ci-qr-ov { position:static; background:none; } .ci-qr-bar { display:none; } }
`;
  document.head.appendChild(st);
})();
