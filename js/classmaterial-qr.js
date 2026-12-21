// ===== Class Material: QR slides (a slide type in the slideshow Setup window) =====
// A slide that shows the QR code of any QR form — a quiz, a Presentation Calc project (teacher / audience / peer),
// a Video Presentations Video links form, a Paper Grader upload form, or a class poll (Interactives) — big on
// the right half, with the course and quiz name on the top left and a drawing of the student login
// screen (School ID box with an example ID) on the bottom left. The background color is chosen per slide.
//
// In Setup (classmaterial-slides.js) each QR slide is a slide type "qr:<id>" in options.order, with its
// settings in options.qr[id] = { ref: { kind: "quiz", toolId, testId } | { kind: "pres", toolId, projectId, setKind },
//   bg, example, fileId (its QR picture in Drive), sig (what it was last built from) }.
// The slide follows its quiz/project, not one QR code: when a new QR code is launched (or closed),
// the slide is rebuilt in place — right away if Google is already connected, otherwise when you press Present.
(function () {
  const CMX = window.ClassMaterial; if (!CMX || !CMX.Builder) return;
  const { mk, btn, G, CM } = CMX;
  const QR_FOLDER = "QR codes";
  const PRES_KINDS = { teacher: "Teacher scores", audience: "Audience scores", peer: "Peer evaluation" }; // forms a slide can follow
  const SET_KINDS = { teacher: "Teacher scores", audience: "Audience scores", peer: "Peer evaluation" }; // one open form of any kind
  const SWATCHES = ["#1f3b57", "#2f5233", "#222831", "#4b2c83", "#b3261e", "#f5b400", "#f6f5f1", "#ffffff"];

  // ---------- what a QR slide points at ----------
  // A ref follows a quiz / project form (its newest open QR code), or — with formId / uploadId — one QR form.
  // Also: { kind: "video", toolId, projectId } (Video Presentations' Video links form), { kind: "paper", toolId, paperId }
  // (Paper Grader's upload form) and { kind: "poll", pollId } (Class Material → Interactives: a class poll, no login).
  const refKey = (r) => (r.kind === "quiz" ? `quiz|${r.toolId}|${r.testId}|${r.formId || ""}` : r.kind === "video" ? `video|${r.toolId}|${r.projectId}` : r.kind === "paper" ? `paper|${r.toolId}|${r.paperId}` : r.kind === "poll" ? `poll|${r.pollId}` : r.kind === "placeholder" ? "placeholder" : `pres|${r.toolId}|${r.projectId}|${r.setKind}|${r.uploadId || ""}`);
  const keyRef = (k) => {
    const p = k.split("|");
    if (p[0] === "quiz") { const r = { kind: "quiz", toolId: p[1], testId: p[2] }; if (p[3]) r.formId = p[3]; return r; }
    if (p[0] === "video") return { kind: "video", toolId: p[1], projectId: p[2] };
    if (p[0] === "paper") return { kind: "paper", toolId: p[1], paperId: p[2] };
    if (p[0] === "poll") return { kind: "poll", pollId: p[1] };
    if (p[0] === "placeholder") return { kind: "placeholder" };
    const r = { kind: "pres", toolId: p[1], projectId: p[2], setKind: p[3] }; if (p[4]) r.uploadId = p[4]; return r;
  };
  /** Every QR form open right now in the course (quiz forms and Presentation Calc data sets): [{ key, ref, label }]. */
  function openForms() {
    const out = [];
    tools().forEach((t) => {
      if (t.type === "testbank") ((t.config && t.config.tests) || []).filter((x) => x.quiz).forEach((x) => (x.quiz.forms || []).filter((f) => f.open && f.token).forEach((f) => {
        const ref = { kind: "quiz", toolId: t.id, testId: x.id, formId: f.id };
        out.push({ key: refKey(ref), ref, label: `Quiz — ${x.name} · ${f.name}` });
      }));
      if (t.type === "presentation") ScoringModule.presentationProjects(t.id).forEach((p) => (p.scoreUploads || []).filter((u) => u.token && SET_KINDS[u.kind]).forEach((u) => {
        const ref = { kind: "pres", toolId: t.id, projectId: p.id, setKind: u.kind, uploadId: u.id };
        out.push({ key: refKey(ref), ref, label: `Project — ${p.name} · ${SET_KINDS[u.kind]} · ${u.name}` });
      }));
      if (t.type === "presentation" && t.video) ScoringModule.presentationProjects(t.id).filter((p) => p.videoForm && p.videoForm.token).forEach((p) => {
        const ref = { kind: "video", toolId: t.id, projectId: p.id };
        out.push({ key: refKey(ref), ref, label: `Video links — ${p.name}` });
      });
      if (t.type === "paper") ((t.config && t.config.papers) || []).filter((x) => x.collect && x.collect.token && x.collect.open !== false).forEach((x) => {
        const ref = { kind: "paper", toolId: t.id, paperId: x.id };
        out.push({ key: refKey(ref), ref, label: `Paper — ${x.name || x.title || "Paper"} · Upload` });
      });
    });
    (CM.interactives || []).filter((x) => x.kind === "poll" && x.token && x.open).forEach((x) => {
      const ref = { kind: "poll", pollId: x.id };
      out.push({ key: refKey(ref), ref, label: `Class poll — ${x.title || x.question}` });
    });
    return out;
  }
  const tools = () => (window.ScoringModule && Array.isArray(ScoringModule.tools) ? ScoringModule.tools : []);
  /** Every quiz and student-facing project form in the open course: [{ key, label }]. */
  function sources() {
    const out = [];
    tools().forEach((t) => {
      if (t.type === "testbank") ((t.config && t.config.tests) || []).filter((x) => x.quiz).forEach((x) => {
        const info = resolve({ kind: "quiz", toolId: t.id, testId: x.id });
        out.push({ key: refKey({ kind: "quiz", toolId: t.id, testId: x.id }), label: `Quiz — ${x.name}${info && info.url ? "  (QR open)" : ""}` });
      });
      if (t.type === "presentation") ScoringModule.presentationProjects(t.id).forEach((p) => Object.keys(PRES_KINDS).forEach((k) => {
        const ref = { kind: "pres", toolId: t.id, projectId: p.id, setKind: k }, info = resolve(ref);
        out.push({ key: refKey(ref), label: `Project — ${p.name} · ${PRES_KINDS[k]}${info && info.url ? "  (QR open)" : ""}` });
      }));
      if (t.type === "presentation" && t.video) ScoringModule.presentationProjects(t.id).forEach((p) => {
        const ref = { kind: "video", toolId: t.id, projectId: p.id }, info = resolve(ref);
        out.push({ key: refKey(ref), label: `Video links — ${p.name}${info && info.url ? "  (QR open)" : ""}` });
      });
      if (t.type === "paper") ((t.config && t.config.papers) || []).forEach((x) => {
        const ref = { kind: "paper", toolId: t.id, paperId: x.id }, info = resolve(ref);
        out.push({ key: refKey(ref), label: `Paper — ${x.name || x.title || "Paper"} · Upload${info && info.url ? "  (QR open)" : ""}` });
      });
    });
    (CM.interactives || []).filter((x) => x.kind === "poll").forEach((x) => {
      const ref = { kind: "poll", pollId: x.id }, info = resolve(ref);
      out.push({ key: refKey(ref), label: `Class poll — ${x.title || x.question}${info && info.url ? "  (QR open)" : ""}` });
    });
    return out;
  }
  /** The newest open QR code of a quiz / project form: { title, sub, url (null = no open QR), token }. null = it no longer exists. */
  function resolve(ref) {
    try {
      if (ref.kind === "quiz") {
        const test = ScoringModule.findTest(ref.toolId, ref.testId); if (!test || !test.quiz) return null;
        const q = test.quiz;
        if (ref.formId) { // one QR form
          const f = (q.forms || []).find((x) => x.id === ref.formId); if (!f) return null;
          const live = f.open && f.token;
          return { title: test.name || "Quiz", sub: f.name || "", form: f.name || "", kind: "quiz", closed: !live, token: live ? f.token : null, url: live ? window.QuizFormsModule.urlFor(f.token) + (window.QRStyles ? QRStyles.query(q.style) : "") : null };
        }
        const open = (q.forms || []).filter((f) => f.open && f.token).sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
        const f = open[open.length - 1];
        return { title: test.name || "Quiz", sub: "", kind: "quiz", token: f ? f.token : null, url: f ? window.QuizFormsModule.urlFor(f.token) + (window.QRStyles ? QRStyles.query(q.style) : "") : null };
      }
      if (ref.kind === "placeholder") return { title: "QR code coming later", sub: "", kind: "placeholder", placeholder: true, token: null, url: null };
      const here = (u) => new URL(u, location.href).href;
      if (ref.kind === "poll") {
        const x = (CM.interactives || []).find((y) => y.id === ref.pollId); if (!x) return null;
        const live = !!(x.token && x.open);
        return { title: x.question || x.title || "Class poll", sub: "Class poll", kind: "poll", closed: !live, token: live ? x.token : null, url: live ? here(`poll.html?c=${encodeURIComponent(x.token)}`) : null, options: x.options || [] };
      }
      if (ref.kind === "paper") {
        const t = ScoringModule.tools.find((y) => y.id === ref.toolId), x = t && ((t.config && t.config.papers) || []).find((y) => y.id === ref.paperId); if (!x) return null;
        const live = !!(x.collect && x.collect.token && x.collect.open !== false);
        return { title: x.name || x.title || "Paper", sub: "Upload your work", kind: "paper", closed: !live, token: live ? x.collect.token : null, url: live ? here(`paperform.html?c=${encodeURIComponent(x.collect.token)}`) : null };
      }
      const p = ScoringModule.getPresentationProject(ref.toolId, ref.projectId); if (!p) return null;
      if (ref.kind === "video") {
        const tk = p.videoForm && p.videoForm.token;
        return { title: p.name || "Project", sub: "Video links", kind: "video", closed: !tk, token: tk || null, url: tk ? here(`videoform.html?c=${encodeURIComponent(tk)}`) : null };
      }
      if (ref.uploadId) { // one QR form (data set)
        const u = (p.scoreUploads || []).find((x) => x.id === ref.uploadId); if (!u) return null;
        return { title: p.name || "Project", sub: SET_KINDS[u.kind] || "", form: u.name || "", kind: u.kind, closed: !u.token, token: u.token || null, url: u.token ? PresentationFormsModule.urlFor(u.token) + (window.QRStyles ? QRStyles.query(u.style) : "") : null };
      }
      const open = (p.scoreUploads || []).filter((u) => u.kind === ref.setKind && u.token), s = open[open.length - 1];
      return { title: p.name || "Project", sub: PRES_KINDS[ref.setKind] || "", kind: ref.setKind, token: s ? s.token : null, url: s ? PresentationFormsModule.urlFor(s.token) + (window.QRStyles ? QRStyles.query(s.style) : "") : null };
    } catch (e) { return null; }
  }
  /** An example School ID shaped like the roster's real ones (letters and symbols kept, digits counted 1, 2, 3…). */
  function exampleId() {
    const ids = ((window.RosterModule && RosterModule.students) || []).map((s) => String(s.schoolId || "").trim()).filter(Boolean);
    if (!ids.length) return "12345678";
    let n = 0; return ids[0].replace(/\d/g, () => String(++n % 10));
  }

  // ---------- the QR picture (a PNG in Drive → GradingGrid Class Material / QR codes) ----------
  let qrLib = null;
  const loadQrLib = () => qrLib || (qrLib = new Promise((ok, no) => {
    if (window.QRCode) return ok();
    const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    s.onload = () => ok(); s.onerror = () => { qrLib = null; no(new Error("Couldn't load the QR code maker. Check your internet connection.")); };
    document.head.appendChild(s);
  }));
  async function qrPng(url) {
    await loadQrLib();
    const holder = document.createElement("div");
    new QRCode(holder, { text: url, width: 800, height: 800, correctLevel: QRCode.CorrectLevel.M });
    const src = holder.querySelector("canvas"); if (!src) throw new Error("Couldn't draw the QR code.");
    const pad = 56, c = document.createElement("canvas"); c.width = c.height = 800 + pad * 2; // white quiet zone so phones read it on any background
    const g = c.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = false; g.drawImage(src, pad, pad);
    return new Promise((r) => c.toBlob(r, "image/png"));
  }
  async function putPng(fileId, blob, name) {
    if (fileId) { // replace the picture's contents (same file, so nothing piles up in Drive)
      const r = await G.authed(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&fields=id`, { method: "PATCH", headers: { "Content-Type": "image/png" }, body: blob });
      if (r.ok) return fileId;
    }
    const parent = await G.folder(QR_FOLDER, await G.folder("GradingGrid Class Material")), bd = "ggo" + Date.now();
    const meta = JSON.stringify({ name, parents: [parent] });
    const body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: image/png\r\n\r\n`, blob, `\r\n--${bd}--`]);
    const r = await G.authed("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${bd}` }, body });
    if (!r.ok) throw new Error(`Couldn't save the QR picture (${r.status}).`);
    return (await r.json()).id;
  }

  // ---------- what people fill in after logging in (the picture on the slide) ----------
  const STEPS = {
    quiz: { say: "Answer the questions", head: "Question 1", rows: ["Choose the best answer.", "Question 2", "Question 3"], mark: "abcd", btn: "Submit" },
    audience: { say: "Score each group", head: "Group 2", rows: ["Message clarity", "Creativity & design", "Presentation skills"], mark: "dots", btn: "Submit" },
    peer: { say: "Rate your group members", head: "Your group", rows: ["Member 1", "Member 2", "Member 3"], mark: "boxes", btn: "Submit" },
    teacher: { say: "Score each group", head: "Group 2", rows: ["Message clarity", "Creativity & design", "Presentation skills"], mark: "dots", btn: "Submit" },
    video: { say: "Paste your video link", head: "Group 3", rows: ["Your group's YouTube link", "https://youtu.be/…", "One link per group"], mark: "boxes", btn: "Send link" },
    paper: { say: "Upload your work", head: "Your paper", rows: ["Choose a file or take photos", "Page 1 ✓", "Page 2 ✓"], mark: "boxes", btn: "Send" },
    poll: { say: "Tap your answer", head: "Class poll", rows: ["Answer 1", "Answer 2", "Answer 3"], mark: "boxes", btn: "Done!" },
  };

  // ---------- drawing the slide (720 × 405 pt) ----------
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const inkOn = (bg) => (lum(bg) > 0.35 ? { ink: "#14161a", soft: "#3d4048" } : { ink: "#ffffff", soft: "#dfe3ea" });
  /** Adds the slide's requests to Builder b. qrUrl = the picture's address (null = no open QR code). */
  function draw(b, page, e, info, course, qrUrl) {
    if (info.placeholder) { // the QR form isn't set up yet: a reminder of what goes here
      const c0 = inkOn(e.bg), { head: hf } = CMX.fonts();
      b.text(page, 36, 26, 330, 34, course, { size: 22, color: c0.soft, font: hf });
      b.text(page, 36, 64, 330, 40, "QR form — coming later", { size: 26, bold: true, color: c0.ink, font: hf });
      b.text(page, 36, 120, 330, 220, e.memo ? `Memo: ${e.memo}` : "(no memo)", { size: 16, color: c0.ink });
      b.text(page, 36, 350, 330, 34, "Choose the QR form in GradingGrid's slideshow editor when it's ready: this slide becomes its QR slide, right here.", { size: 10, color: c0.soft });
      b.shape(page, "ROUND_RECTANGLE", 395, 57, 290, 290, { fill: "#ffffff", line: "#8a8f99", lineW: 2, text: "QR code\ngoes here", size: 22, bold: true, color: "#8a8f99" });
      return;
    }
    const { head } = CMX.fonts(), c = inkOn(e.bg), accent = Math.abs(lum(e.bg) - lum("#f5b400")) < 0.12 ? "#1f3b57" : "#f5b400"; // arrow stands out from the background
    // top left: course + quiz, large
    b.text(page, 36, 26, 330, 34, course, { size: 22, color: c.soft, font: head });
    const t = info.title || "";
    b.text(page, 36, 58, 330, 66, t, { size: t.length > 34 ? 22 : t.length > 20 ? 26 : 32, bold: true, color: c.ink, font: head });
    b.text(page, 36, 126, 330, 20, info.sub ? `${info.sub}  ·  Scan the QR code →` : "Scan the QR code with your phone →", { size: 13, color: c.soft });
    // bottom left: (1) the login screen (School ID, or a name for teachers) with an example typed in
    const k = Object.assign({}, STEPS[info.kind] || STEPS.quiz), teacher = info.kind === "teacher", noLogin = info.kind === "poll";
    if (noLogin && info.options && info.options.length) k.rows = info.options.slice(0, 3); // the poll's own answers
    const X = 36, Y = 178, W = 196, H = 200;
    b.text(page, X + 18, Y - 26, W, 22, noLogin ? "Scan — no login needed" : teacher ? "Type your name" : "Type your School ID", { size: 11, bold: true, color: c.ink });
    b.shape(page, "ROUND_RECTANGLE", X, Y, W, H, { fill: "#ffffff", line: "#b8bcc6", lineW: 1.5 });
    b.text(page, X + 12, Y + 10, W - 24, 22, info.title || "", { size: 11, bold: true, color: "#14161a" });
    if (noLogin) b.text(page, X + 12, Y + 60, W - 24, 90, "Just scan the code with your phone.\nNo School ID, no name:\nyour answer is anonymous.", { size: 11, color: "#14161a" });
    else b.text(page, X + 12, Y + 40, W - 24, 18, teacher ? "Your name" : "Your School ID", { size: 10, bold: true, color: "#14161a" });
    if (!noLogin) b.shape(page, "RECTANGLE", X + 12, Y + 60, W - 24, 32, { fill: "#ffffff", line: "#2a6df4", lineW: 2, text: `${teacher ? "Ms. Tanaka" : e.example || ""}|`, size: 15, color: "#14161a", align: "START" });
    if (!noLogin) b.shape(page, "ROUND_RECTANGLE", X + 12, Y + 128, W - 24, 32, { fill: "#2f5233", text: "Continue", size: 12, bold: true, color: "#ffffff" });
    b.shape(page, "ELLIPSE", X - 8, Y - 26, 22, 22, { fill: accent, text: "1", size: 10, bold: true, color: "#14161a" });
    // (2) what they fill in next
    const X2 = X + W + 16, W2 = 134, Y2 = Y, H2 = H;
    b.text(page, X2 + 18, Y2 - 26, W2, 22, k.say, { size: 11, bold: true, color: c.ink });
    b.shape(page, "ELLIPSE", X2 - 8, Y2 - 26, 22, 22, { fill: accent, text: "2", size: 10, bold: true, color: "#14161a" });
    b.shape(page, "ROUND_RECTANGLE", X2, Y2, W2, H2, { fill: "#ffffff", line: "#b8bcc6", lineW: 1.5 });
    b.text(page, X2 + 10, Y2 + 10, W2 - 20, 16, k.head, { size: 10, bold: true, color: "#14161a" });
    k.rows.forEach((row, i) => {
      const ry = Y2 + 36 + i * 40;
      b.text(page, X2 + 10, ry, W2 - 20, 14, row, { size: 8, color: "#3d4048" });
      if (k.mark === "dots") for (let d = 0; d < 5; d++) b.shape(page, "ELLIPSE", X2 + 12 + d * 22, ry + 16, 13, 13, { fill: d === 3 - (i % 2) ? "#2a6df4" : "#ffffff", line: "#8a8f99", lineW: 1 });
      else if (k.mark === "abcd") ["A", "B", "C", "D"].forEach((L, d) => b.shape(page, "RECTANGLE", X2 + 10 + d * 29, ry + 15, 25, 15, { fill: d === (i + 1) % 4 ? "#2a6df4" : "#ffffff", line: "#8a8f99", lineW: 1, text: L, size: 7, color: d === (i + 1) % 4 ? "#ffffff" : "#3d4048" }));
      else b.shape(page, "RECTANGLE", X2 + 10, ry + 15, 40, 16, { fill: "#ffffff", line: "#8a8f99", lineW: 1, text: String([4, 5, 3][i % 3]), size: 8, color: "#14161a" });
    });
    b.shape(page, "ROUND_RECTANGLE", X2 + 10, Y2 + H2 - 30, W2 - 20, 20, { fill: "#2f5233", text: k.btn, size: 9, bold: true, color: "#ffffff" });
    // right half: the QR code, about 75% of the half
    const S = 290, QX = 540 - S / 2, QY = 202 - S / 2;
    if (qrUrl) b.image(page, qrUrl, QX, QY, S, S);
    else b.shape(page, "ROUND_RECTANGLE", QX, QY, S, S, { fill: "#ffffff", line: "#b8bcc6", lineW: 1.5, text: info.closed ? "This QR form is closed\n\nLaunch it again in GradingGrid (or choose another QR form in Setup); this slide updates by itself." : "No QR code open\n\nLaunch a QR form for this in GradingGrid; this slide updates by itself (or when you press Present).", size: 13, color: "#3d4048" });
  }
  // ---------- small live picture of the slide (same layout as draw(), 720 pt → 320 px) ----------
  const css = mk("style");
  css.textContent = `
#cm-setup .cs-right > label.f { margin:0 0 10px; }
#cm-setup .qs-sw { display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin:8px 0 14px; }
#cm-setup .qs-sw button { width:26px; height:26px; border-radius:50%; border:2px solid rgba(0,0,0,.2); cursor:pointer; padding:0; }
#cm-setup .qs-sw button.sel { outline:3px solid var(--green); outline-offset:1px; }
#cm-setup .qs-sw input[type=color] { width:34px; height:28px; padding:0; border:1px solid var(--line); border-radius:6px; background:none; }
#cm-setup .qs-card { width:min(436px, 100%); box-sizing:border-box; border:2px solid var(--line); border-radius:8px; padding:6px; margin:8px 0 14px; }
#cm-setup .qs-remove { display:block; }
#cm-setup .qs-prev { position:relative; width:100%; aspect-ratio:16/9; border-radius:6px; overflow:hidden; border:1px solid rgba(0,0,0,.2); font-family:sans-serif; }
#cm-setup .qs-prev > * { position:absolute; }
`;
  document.head.appendChild(css);
  function preview(host, e, info) {
    const k = (host.clientWidth || 320) / 720, c = inkOn(e.bg), px = (v) => `${(v * k).toFixed(1)}px`;
    host.innerHTML = ""; host.style.background = e.bg;
    const put = (x, y, w, h, st, text) => { const d = mk("div", "", text || ""); d.style.cssText = `left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)};${st}`; host.appendChild(d); return d; };
    if (info && info.placeholder) {
      put(36, 26, 330, 34, `color:${c.soft};font-size:${px(22)}`, CMX.courseTitle());
      put(36, 64, 330, 40, `color:${c.ink};font-size:${px(26)};font-weight:700`, "QR form — coming later");
      put(36, 120, 330, 220, `color:${c.ink};font-size:${px(16)};white-space:pre-wrap;overflow:hidden`, e.memo ? `Memo: ${e.memo}` : "(no memo)");
      put(395, 57, 290, 290, `background:#fff;border:2px dashed #8a8f99;border-radius:8px;color:#8a8f99;font-size:${px(22)};font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center`, "QR code goes here");
      return;
    }
    put(36, 26, 330, 34, `color:${c.soft};font-size:${px(22)}`, CMX.courseTitle());
    put(36, 58, 330, 66, `color:${c.ink};font-size:${px(28)};font-weight:700;line-height:1.1;overflow:hidden`, info ? info.title : "");
    const teacher = info && info.kind === "teacher", k2 = STEPS[(info && info.kind) || "quiz"] || STEPS.quiz;
    put(28, 152, 22, 22, "background:#f5b400;border-radius:50%");
    put(54, 152, 190, 22, `color:${c.ink};font-size:${px(11)};font-weight:700`, info && info.kind === "poll" ? "Scan — no login needed" : teacher ? "Type your name" : "Type your School ID");
    put(36, 178, 196, 200, "background:#fff;border:1px solid #b8bcc6;border-radius:6px");
    put(48, 238, 172, 32, `border:1.5px solid #2a6df4;background:#fff;color:#14161a;font-size:${px(15)};padding-left:3px;box-sizing:border-box;line-height:${px(30)};overflow:hidden;white-space:nowrap`, (teacher ? "Ms. Tanaka" : e.example || "") + "|");
    put(48, 306, 172, 32, "background:#2f5233;border-radius:3px");
    put(240, 152, 22, 22, "background:#f5b400;border-radius:50%");
    put(266, 152, 130, 22, `color:${c.ink};font-size:${px(11)};font-weight:700;white-space:nowrap`, k2.say);
    put(248, 178, 134, 200, "background:#fff;border:1px solid #b8bcc6;border-radius:6px");
    [0, 1, 2].forEach((i) => put(258, 230 + i * 40, 112, 13, "background:radial-gradient(circle,#8a8f99 40%,transparent 45%) 0 0/22px 13px repeat-x;opacity:.7"));
    put(258, 348, 114, 20, "background:#2f5233;border-radius:3px");
    put(395, 57, 290, 290, info && info.url ? "background:#fff repeating-conic-gradient(#000 0 25%,#fff 0 50%) 0 0/12% 12%" : "background:#fff;border:1px solid #b8bcc6;border-radius:6px");
  }

  const sigOf = (e, info, course) => JSON.stringify([info.token, info.title, info.sub, course, e.bg, e.example, info.placeholder ? e.memo || "" : ""]);
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  // ---------- hooks used by the slideshow builder ----------
  /** Label in the Setup list. */
  CMX.qrLabel = (e) => {
    if (e && e.ref && e.ref.kind === "placeholder") return `QR placeholder${e.memo ? ` — ${e.memo.split("\n")[0].slice(0, 40)}` : ""}`;
    const info = e && resolve(e.ref);
    if (!info) return "QR code — (quiz or project no longer exists)";
    const pinned = info.form && info.form !== info.sub ? ` · ${info.form}` : "";
    return `QR code — ${info.title}${info.sub ? " · " + info.sub : ""}${pinned}${info.closed ? " (closed)" : ""}`;
  };
  /** Adds a QR slide to Setup's options; returns its slide type. */
  CMX.qrNew = (opts, ref) => {
    const src = sources(); if (!ref && !src.length) ref = { kind: "placeholder" }; // nothing to point at yet: a placeholder
    if (!ref && !src.length) { alert("This course has nothing with a QR form yet: a quiz, a Presentation Calc / Video Presentations project, a Paper Grader paper, or a class poll (Class Material → Interactives)."); return null; }
    const id = newId(), open = src.find((x) => /QR open/.test(x.label)) || src[0];
    opts.qr[id] = { ref: ref || keyRef(open.key), bg: SWATCHES[0], example: exampleId() };
    opts.order.push({ type: `qr:${id}`, on: true });
    return `qr:${id}`;
  };
  /** Every open QR form, for Setup's "Open QR forms" list: [{ key, ref, label, added (a slide already shows it) }]. */
  CMX.qrOpenForms = (opts) => {
    const used = new Set(Object.values((opts && opts.qr) || {}).map((e) => e && e.ref && refKey(e.ref)));
    return openForms().map((x) => Object.assign(x, { added: used.has(x.key) }));
  };
  /**
   * Makes the QR pictures for the slides being built and lets Google fetch them while the slides are sent.
   * Returns { map: { [id]: { e, info, url } }, done() (locks the pictures again), commit() (records what was built), warn }.
   */
  CMX.qrPrepare = async (it, opts, ids) => {
    const course = CMX.courseTitle(), map = {}, shared = [];
    let warn = "";
    for (const id of ids) {
      const e = opts.qr[id]; if (!e) continue;
      const info = resolve(e.ref); if (!info) continue;
      let url = null;
      if (info.url) {
        e.fileId = await putPng(e.fileId, await qrPng(info.url), `QR – ${course} – ${info.title}${info.sub ? " – " + info.sub : ""}.png`);
        try {
          await G.call(`https://www.googleapis.com/drive/v3/files/${e.fileId}/permissions`, { method: "POST", body: { role: "reader", type: "anyone" } });
          shared.push(e.fileId);
          url = `https://drive.google.com/uc?export=download&id=${e.fileId}&v=${encodeURIComponent(info.token || "")}`;
        } catch (x) { warn = "Your Google account doesn’t allow the QR picture to be placed (link sharing is blocked)."; }
      }
      map[id] = { e, info, url };
    }
    return {
      map, warn,
      async done() { for (const f of shared) { try { await G.call(`https://www.googleapis.com/drive/v3/files/${f}/permissions/anyoneWithLink`, { method: "DELETE" }); } catch (x) {} } },
      commit() { Object.values(map).forEach((m) => { m.e.sig = sigOf(m.e, m.info, course); }); },
    };
  };
  /** Draws QR slide `id` (false = skip it: its quiz/project no longer exists). */
  CMX.qrPng = qrPng; CMX.putPng = putPng; // also for Interactives (a poll slide's QR code)
  CMX.qrDraw = (b, page, ctx, id) => {
    const m = ctx.qr && ctx.qr[id]; if (!m) return false;
    draw(b, page, m.e, m.info, ctx.course || CMX.courseTitle(), m.url);
  };
  /** Settings for one QR slide, in Setup's right-hand panel. onChange() redraws the list label. */
  CMX.qrPanel = (host, e, onChange, onRemove) => {
    // laid out like Setup's other slide types: explanation first, then the options top to bottom, then the picture
    const f = (label, el) => { const l = mk("label", "f", label); l.appendChild(el); return l; };
    host.appendChild(mk("p", "hint", "The QR code fills most of the right half; the course and quiz / project name go on the top left, above (1) a picture of the login screen and (2) what students fill in next (questions, scores for each group, or ratings of their group members). Pinned to one QR form, the slide shows that form (and says so if it's closed); following a quiz or project, it shows the newest QR code and updates by itself — or when you press Present."));
    const prev = mk("div", "qs-prev");
    const srcs = sources(), forms = openForms();
    const sel = mk("select");
    const grp = (label, list) => { if (!list.length) return; const g = mk("optgroup"); g.label = label; list.forEach((x) => { const o = mk("option", "", x.label); o.value = x.key; g.appendChild(o); }); sel.appendChild(g); };
    { const o = mk("option", "", "— A placeholder: choose the QR form later —"); o.value = "placeholder"; sel.appendChild(o); }
    grp("One QR form (open now)", forms);
    grp("Follow a quiz / project / paper / poll (its newest QR code)", srcs);
    if (e.ref.kind !== "placeholder" && ![...srcs, ...forms].some((x) => x.key === refKey(e.ref))) { const o = mk("option", "", "(this quiz or project no longer exists)"); o.value = refKey(e.ref); sel.prepend(o); }
    sel.value = refKey(e.ref);
    const redraw = () => preview(prev, e, resolve(e.ref));
    sel.addEventListener("change", () => { e.ref = keyRef(sel.value); memoL.hidden = false; redraw(); if (onChange) onChange(); });
    host.appendChild(f("Which QR code?", sel));
    // a memo: what this slide is for (shown on a placeholder slide, and in the editor's list)
    const memo = mk("textarea"); memo.rows = 3; memo.value = e.memo || ""; memo.placeholder = "e.g. Unit 3 vocab quiz — QR form for Thursday";
    memo.style.cssText = "font:inherit;padding:7px 8px;border:1px solid var(--line);border-radius:6px;background:var(--paper);color:var(--ink);width:100%;box-sizing:border-box";
    memo.addEventListener("input", () => { e.memo = memo.value; redraw(); if (onChange) onChange(); });
    const memoL = f("Memo (what goes here — shown on the slide while it's a placeholder)", memo);
    host.appendChild(memoL);
    const ex = mk("input"); ex.type = "text"; ex.value = e.example || ""; ex.addEventListener("input", () => { e.example = ex.value; redraw(); });
    host.appendChild(f("Example School ID shown in the login picture", ex));
    host.appendChild(mk("div", "cs-h", "Background color"));
    const sw = mk("div", "qs-sw"), pick = mk("input"); pick.type = "color"; pick.value = e.bg; pick.title = "Any color";
    const mark = () => sw.querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x.dataset.c === e.bg));
    SWATCHES.forEach((col) => { const x = mk("button"); x.type = "button"; x.dataset.c = col; x.style.background = col; x.title = col; x.addEventListener("click", () => { e.bg = col; pick.value = col; mark(); redraw(); }); sw.appendChild(x); });
    pick.addEventListener("input", () => { e.bg = pick.value; mark(); redraw(); }); sw.appendChild(pick); mark();
    host.appendChild(sw);
    host.appendChild(mk("div", "cs-h", "Preview"));
    const card = mk("div", "qs-card"); card.appendChild(prev); host.appendChild(card);
    redraw();
    if (onRemove) { const rm = mk("button", "btn btn-ghost btn-small qs-remove", "Remove this QR slide"); rm.type = "button"; rm.addEventListener("click", onRemove); host.appendChild(rm); }
  };
  /** QR slides made before they were part of Setup (source.qrSlides) become Setup slide types. */
  CMX.qrMigrate = (it) => {
    const old = it.source && it.source.qrSlides; if (!old) return false;
    const basic = it.source.template === "basic";
    const o = CMX.getOpts(basic ? it : null);
    if (!basic) o.order.forEach((x) => { x.on = false; });
    o.qr = o.qr || {};
    const slideIds = basic ? (it.source.slideIds || []).slice() : [], byType = basic ? Object.assign({}, it.source.byType || {}) : {};
    old.forEach((q) => {
      const id = String(q.id || newId()).replace(/^qs-/, "");
      o.qr[id] = { ref: q.ref, bg: q.bg, example: q.example, fileId: q.fileId, sig: q.sig };
      o.order.push({ type: `qr:${id}`, on: true });
      if (q.pageId) { slideIds.push(q.pageId); byType[`qr:${id}`] = q.pageId; }
    });
    it.source = { template: "basic", slideIds, byType, options: o };
    CM.save().catch(() => {});
    return true;
  };

  /** Rebuilds (in place) the QR slides whose quiz/project changed: a new QR code, closed, renamed… Returns how many. */
  async function refreshQr(it) {
    CMX.qrMigrate(it);
    const bt = (it.source && it.source.byType) || {}, opts = CMX.getOpts(it), course = CMX.courseTitle();
    let n = 0;
    for (const type of Object.keys(bt).filter((t) => /^qr:/.test(t))) {
      const e = opts.qr[type.slice(3)], info = e && resolve(e.ref);
      if (!info || e.sig === sigOf(e, info, course)) continue;
      if (await CMX.refreshType(it, type)) n++;
    }
    return n;
  }
  CMX.refreshQr = refreshQr;

  // A new QR code (or a closed one) on any quiz / project: refresh the QR slides now if Google is already connected
  // (no sign-in window pops up on its own); otherwise Present catches up.
  let soon = null;
  function qrChanged() {
    clearTimeout(soon);
    soon = setTimeout(async () => {
      if (!G.connected() || !CM.items || CM.courseId !== (window.ScoringModule && ScoringModule.currentCourseId)) return;
      for (const it of CM.items.filter((x) => x.kind === "slides" && x.source && (x.source.qrSlides || Object.keys(x.source.byType || {}).some((t) => /^qr:/.test(t))))) {
        try { const n = await refreshQr(it); if (n) CMX.say(`Updated the QR slide in “${it.title}”.`); } catch (e) { CMX.say(`Couldn't update the QR slide in “${it.title}” (${e.message}); it updates when you press Present.`); }
      }
    }, 800);
  }
  const wrapFn = (obj, names) => obj && names.forEach((n) => {
    const f = obj[n]; if (typeof f !== "function") return;
    obj[n] = async function () { const r = await f.apply(this, arguments); qrChanged(); return r; };
  });
  wrapFn(window.QuizFormsModule, ["create", "close"]);
  wrapFn(window.PresentationFormsModule, ["launch", "create", "close", "closeExpired", "remove"]);
  Object.assign(CMX, { qrPng, qrResolve: resolve });
})();
