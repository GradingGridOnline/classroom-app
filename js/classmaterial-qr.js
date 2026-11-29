// ===== Class Material: QR slides =====
// A slide in a Google Slides slideshow that shows the QR code of a quiz (Test & Quiz Bank) or a
// Presentation Calc project, big on the right half, with the course and quiz name on the top left
// and a drawing of the student login screen (School ID box with an example ID) on the bottom left.
// The background color is chosen per slide.
//
// Each slideshow keeps its QR slides in items[].source.qrSlides:
//   { id, pageId, ref: { kind: "quiz", toolId, testId } | { kind: "pres", toolId, projectId, setKind },
//     bg, example, fileId (the QR picture in Drive), sig (what the slide was last built from) }
// The slide follows its quiz/project, not one QR code: when a new QR code is launched (or closed),
// the slide is rebuilt — right away if Google is already connected, otherwise when you press Present.
(function () {
  const CMX = window.ClassMaterial; if (!CMX || !CMX.Builder) return;
  const { mk, btn, G, CM } = CMX;
  const QR_FOLDER = "QR codes";
  const PRES_KINDS = { audience: "Audience scores", peer: "Peer evaluation" }; // student-facing forms only
  const SWATCHES = ["#1f3b57", "#2f5233", "#222831", "#4b2c83", "#b3261e", "#f5b400", "#f6f5f1", "#ffffff"];

  // ---------- what a QR slide points at ----------
  const refKey = (r) => (r.kind === "quiz" ? `quiz|${r.toolId}|${r.testId}` : `pres|${r.toolId}|${r.projectId}|${r.setKind}`);
  const keyRef = (k) => { const p = k.split("|"); return p[0] === "quiz" ? { kind: "quiz", toolId: p[1], testId: p[2] } : { kind: "pres", toolId: p[1], projectId: p[2], setKind: p[3] }; };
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
    });
    return out;
  }
  /** The newest open QR code of a quiz / project form: { title, sub, url (null = no open QR), token }. null = it no longer exists. */
  function resolve(ref) {
    try {
      if (ref.kind === "quiz") {
        const test = ScoringModule.findTest(ref.toolId, ref.testId); if (!test || !test.quiz) return null;
        const q = test.quiz, open = (q.forms || []).filter((f) => f.open && f.token).sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
        const f = open[open.length - 1];
        return { title: test.name || "Quiz", sub: "", token: f ? f.token : null, url: f ? window.QuizFormsModule.urlFor(f.token) + (window.QRStyles ? QRStyles.query(q.style) : "") : null };
      }
      const p = ScoringModule.getPresentationProject(ref.toolId, ref.projectId); if (!p) return null;
      const open = (p.scoreUploads || []).filter((u) => u.kind === ref.setKind && u.token), s = open[open.length - 1];
      return { title: p.name || "Project", sub: PRES_KINDS[ref.setKind] || "", token: s ? s.token : null, url: s ? PresentationFormsModule.urlFor(s.token) + (window.QRStyles ? QRStyles.query(s.style) : "") : null };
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

  // ---------- drawing the slide (720 × 405 pt) ----------
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const inkOn = (bg) => (lum(bg) > 0.35 ? { ink: "#14161a", soft: "#3d4048" } : { ink: "#ffffff", soft: "#dfe3ea" });
  /** Adds the slide's requests to Builder b. qrUrl = the picture's address (null = no open QR code). */
  function draw(b, page, e, info, course, qrUrl) {
    const { head } = CMX.fonts(), c = inkOn(e.bg), accent = Math.abs(lum(e.bg) - lum("#f5b400")) < 0.12 ? "#1f3b57" : "#f5b400"; // arrow stands out from the background
    // top left: course + quiz, large
    b.text(page, 36, 26, 330, 34, course, { size: 22, color: c.soft, font: head });
    const t = info.title || "";
    b.text(page, 36, 62, 330, 88, t, { size: t.length > 34 ? 24 : t.length > 20 ? 30 : 36, bold: true, color: c.ink, font: head });
    b.text(page, 36, 148, 330, 22, info.sub ? `${info.sub}  ·  Scan the QR code →` : "Scan the QR code with your phone →", { size: 13, color: c.soft });
    // bottom left: the login screen students will see, with an example School ID typed in
    const X = 36, Y = 178, W = 214, H = 200;
    b.shape(page, "ROUND_RECTANGLE", X, Y, W, H, { fill: "#ffffff", line: "#b8bcc6", lineW: 1.5 });
    b.text(page, X + 14, Y + 10, W - 28, 22, info.title || "", { size: 11, bold: true, color: "#14161a" });
    b.text(page, X + 14, Y + 40, W - 28, 18, "Your School ID", { size: 10, bold: true, color: "#14161a" });
    b.shape(page, "RECTANGLE", X + 14, Y + 60, W - 28, 32, { fill: "#ffffff", line: "#2a6df4", lineW: 2, text: `${e.example || ""}|`, size: 15, color: "#14161a", align: "START" });
    b.text(page, X + 14, Y + 96, W - 28, 16, "You need your School ID to continue.", { size: 8, color: "#6b6f78" });
    b.shape(page, "ROUND_RECTANGLE", X + 14, Y + 128, W - 28, 32, { fill: "#2f5233", text: "Continue", size: 12, bold: true, color: "#ffffff" });
    b.text(page, X + 14, Y + 168, W - 28, 20, "then answer and press Submit", { size: 8, color: "#6b6f78", align: "CENTER" });
    // pointer to the ID box
    b.shape(page, "LEFT_ARROW", X + W + 6, Y + 64, 40, 24, { fill: accent });
    b.text(page, X + W + 50, Y + 52, 100, 54, "Type your\nSchool ID", { size: 14, bold: true, color: c.ink });
    // right half: the QR code, about 75% of the half
    const S = 290, QX = 540 - S / 2, QY = 202 - S / 2;
    if (qrUrl) b.image(page, qrUrl, QX, QY, S, S);
    else b.shape(page, "ROUND_RECTANGLE", QX, QY, S, S, { fill: "#ffffff", line: "#b8bcc6", lineW: 1.5, text: "No QR code open\n\nLaunch a QR form for this in GradingGrid; this slide updates by itself (or when you press Present).", size: 13, color: "#3d4048" });
  }
  const sigOf = (e, info, course) => JSON.stringify([info.token, info.title, info.sub, course, e.bg, e.example]);

  /** Builds (or rebuilds in place) one QR slide. index = where it goes. Returns the new page id. */
  async function buildOne(it, e, index, info) {
    const course = CMX.courseTitle();
    CMX.applyStyle(CMX.getOpts(it));
    let qrUrl = null, warn = "";
    if (info.url) {
      e.fileId = await putPng(e.fileId, await qrPng(info.url), `QR – ${course} – ${info.title}${info.sub ? " – " + info.sub : ""}.png`);
      qrUrl = `https://drive.google.com/uc?export=download&id=${e.fileId}&v=${encodeURIComponent(info.token || "")}`;
    }
    const make = (url) => {
      const b = CMX.Builder(), pid = CMX.sid("qr");
      b.slide(pid, index, e.bg); draw(b, pid, e, info, course, url);
      if (e.pageId) b.r.push({ deleteObject: { objectId: e.pageId } });
      return { b, pid };
    };
    const send = (reqs) => G.call(`${CMX.SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: reqs } });
    let made;
    if (qrUrl) {
      await CMX.withSharedImage({ fileId: e.fileId }, async (ok, msg) => {
        if (!ok) warn = "Your Google account doesn’t allow the QR picture to be placed (link sharing is blocked).";
        made = make(ok ? qrUrl : null); return send(made.b.r);
      });
    } else { made = make(null); await send(made.b.r); }
    if (warn) CMX.say(warn);
    e.pageId = made.pid; e.sig = sigOf(e, info, course);
    return made.pid;
  }

  /** Rebuilds the slideshow's QR slides whose quiz/project changed (a new QR code, closed, renamed…). force = rebuild them all. */
  async function refreshQr(it, force) {
    const list = it.source && it.source.qrSlides; if (!list || !list.length) return 0;
    const course = CMX.courseTitle();
    const todo = list.filter((e) => { const info = resolve(e.ref); return info && (force || e.sig !== sigOf(e, info, course)); });
    if (!todo.length) return 0;
    const pres = await G.call(`${CMX.SLIDES}${it.fileId}?fields=slides.objectId`), ids = (pres.slides || []).map((x) => x.objectId);
    let n = 0;
    for (const e of todo) {
      const at = ids.indexOf(e.pageId);
      if (at < 0) { it.source.qrSlides = it.source.qrSlides.filter((x) => x !== e); continue; } // the teacher deleted the slide
      await buildOne(it, e, at, resolve(e.ref)); ids[at] = e.pageId; n++;
    }
    it.updatedAt = new Date().toISOString(); await CM.save();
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
      for (const it of CM.items.filter((x) => x.kind === "slides" && x.source && x.source.qrSlides && x.source.qrSlides.length)) {
        try { const n = await refreshQr(it); if (n) CMX.say(`Updated the QR slide in “${it.title}”.`); } catch (e) { CMX.say(`Couldn't update the QR slide in “${it.title}” (${e.message}); it updates when you press Present.`); }
      }
    }, 800);
  }
  const wrap = (obj, names) => obj && names.forEach((n) => {
    const f = obj[n]; if (typeof f !== "function") return;
    obj[n] = async function () { const r = await f.apply(this, arguments); qrChanged(); return r; };
  });
  wrap(window.QuizFormsModule, ["create", "close"]);
  wrap(window.PresentationFormsModule, ["launch", "create", "close", "closeExpired", "remove"]);

  // ---------- the "QR slides…" window ----------
  const css = mk("style");
  css.textContent = `
#cm-qr { position:fixed; inset:0; z-index:20003; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; padding:2vh 2vw; }
#cm-qr .qs-win { background:var(--card,#fff); color:var(--ink,#222); width:min(980px,96vw); max-height:94vh; overflow:auto; border-radius:12px; border:2px solid var(--green); box-shadow:0 16px 50px rgba(0,0,0,.55); padding:16px 20px; }
#cm-qr h2 { margin:0 0 4px; font-family:var(--font-heading); }
#cm-qr .qs-entry { display:grid; grid-template-columns:minmax(260px,1fr) 300px; gap:16px; border:1px solid var(--line); border-radius:10px; padding:12px; margin:12px 0; }
#cm-qr label.f { display:flex; flex-direction:column; gap:3px; font-size:.82rem; margin-bottom:8px; }
#cm-qr select, #cm-qr input[type=text] { font:inherit; padding:6px 8px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); }
#cm-qr .qs-sw { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
#cm-qr .qs-sw button { width:26px; height:26px; border-radius:50%; border:2px solid rgba(0,0,0,.2); cursor:pointer; padding:0; }
#cm-qr .qs-sw button.sel { outline:3px solid var(--green); outline-offset:1px; }
#cm-qr .qs-sw input[type=color] { width:34px; height:28px; padding:0; border:1px solid var(--line); border-radius:6px; background:none; }
#cm-qr .qs-prev { position:relative; width:300px; aspect-ratio:16/9; border-radius:6px; overflow:hidden; border:1px solid rgba(0,0,0,.2); font-family:sans-serif; }
#cm-qr .qs-prev > * { position:absolute; }
#cm-qr .qs-foot { display:flex; gap:10px; justify-content:flex-end; align-items:center; margin-top:8px; }
`;
  document.head.appendChild(css);

  /** Small live picture of the slide (same layout as draw(), scaled from 720 pt to 300 px). */
  function preview(host, e, info) {
    const k = 300 / 720, c = inkOn(e.bg), px = (v) => `${(v * k).toFixed(1)}px`;
    host.innerHTML = ""; host.style.background = e.bg;
    const put = (x, y, w, h, css, text) => { const d = mk("div", "", text || ""); d.style.cssText = `left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)};${css}`; host.appendChild(d); return d; };
    put(36, 26, 330, 34, `color:${c.soft};font-size:${px(22)}`, CMX.courseTitle());
    put(36, 62, 330, 88, `color:${c.ink};font-size:${px(30)};font-weight:700;line-height:1.1;overflow:hidden`, info ? info.title : "");
    put(36, 178, 214, 200, "background:#fff;border:1px solid #b8bcc6;border-radius:6px");
    put(50, 238, 186, 32, `border:1.5px solid #2a6df4;background:#fff;color:#14161a;font-size:${px(15)};padding-left:3px;box-sizing:border-box;line-height:${px(32)};overflow:hidden;white-space:nowrap`, (e.example || "") + "|");
    put(50, 306, 186, 32, "background:#2f5233;border-radius:3px");
    put(256, 242, 40, 24, "background:#f5b400;clip-path:polygon(0 50%,40% 0,40% 30%,100% 30%,100% 70%,40% 70%,40% 100%)");
    put(395, 57, 290, 290, info && info.url ? "background:#fff repeating-conic-gradient(#000 0 25%,#fff 0 50%) 0 0/12% 12%" : "background:#fff;border:1px solid #b8bcc6;border-radius:6px");
  }

  function dialog(it) {
    const list = ((it.source && it.source.qrSlides) || []).map((e) => Object.assign({}, e, { ref: Object.assign({}, e.ref) }));
    const srcs = sources();
    const ov = mk("div"); ov.id = "cm-qr"; const win = mk("div", "qs-win"); ov.appendChild(win);
    const close = () => ov.remove();
    win.appendChild(mk("h2", "", "QR slides"));
    win.appendChild(mk("p", "hint", "A slide with a quiz’s (or project’s) QR code on the right half, the course and quiz name on the top left, and a picture of the login screen with an example School ID. It follows the quiz: when you launch a new QR code, the slide updates by itself (or when you press Present)."));
    const box = mk("div"); win.appendChild(box);
    function drawList() {
      box.innerHTML = "";
      if (!srcs.length) { box.appendChild(mk("p", "hint", "This course has no quizzes or Presentation Calc projects yet. Add one in Scoring first.")); return; }
      list.forEach((e, i) => {
        const row = mk("div", "qs-entry"), left = mk("div"), prev = mk("div", "qs-prev");
        const sel = mk("select"); srcs.forEach((s) => { const o = mk("option", "", s.label); o.value = s.key; sel.appendChild(o); });
        if (!srcs.some((s) => s.key === refKey(e.ref))) { const o = mk("option", "", "(this quiz or project no longer exists)"); o.value = refKey(e.ref); sel.prepend(o); }
        sel.value = refKey(e.ref);
        const redraw = () => preview(prev, e, resolve(e.ref));
        sel.addEventListener("change", () => { e.ref = keyRef(sel.value); redraw(); });
        const lf = mk("label", "f", `${e.pageId ? "QR slide" : "New QR slide"} — which QR code?`); lf.appendChild(sel); left.appendChild(lf);
        const sw = mk("div", "qs-sw"), pick = mk("input"); pick.type = "color"; pick.value = e.bg; pick.title = "Any color";
        const mark = () => sw.querySelectorAll("button").forEach((b) => b.classList.toggle("sel", b.dataset.c === e.bg));
        SWATCHES.forEach((col) => { const b = mk("button"); b.type = "button"; b.dataset.c = col; b.style.background = col; b.title = col; b.addEventListener("click", () => { e.bg = col; pick.value = col; mark(); redraw(); }); sw.appendChild(b); });
        pick.addEventListener("input", () => { e.bg = pick.value; mark(); redraw(); }); sw.appendChild(pick); mark();
        const lb = mk("label", "f", "Background color"); lb.appendChild(sw); left.appendChild(lb);
        const ex = mk("input"); ex.type = "text"; ex.value = e.example; ex.addEventListener("input", () => { e.example = ex.value; redraw(); });
        const le = mk("label", "f", "Example School ID shown in the login picture"); le.appendChild(ex); left.appendChild(le);
        left.appendChild(btn(e.pageId ? "Remove this slide" : "Don’t add", "btn btn-ghost btn-small", () => { list.splice(i, 1); if (e.pageId) removed.push(e); drawList(); }));
        row.append(left, prev); box.appendChild(row); redraw();
      });
      box.appendChild(btn("＋ Add a QR slide", "btn btn-ghost", () => { list.push({ id: `qs-${Date.now().toString(36)}`, pageId: null, ref: keyRef(srcs[0].key), bg: SWATCHES[0], example: exampleId() }); drawList(); }));
    }
    const removed = [];
    if (!list.length && srcs.length) list.push({ id: `qs-${Date.now().toString(36)}`, pageId: null, ref: keyRef(srcs[0].key), bg: SWATCHES[0], example: exampleId() });
    drawList();
    const foot = mk("div", "qs-foot"); win.appendChild(foot);
    foot.append(mk("span", "hint", "New QR slides go at the end; move them anywhere in Google Slides."), btn("Cancel", "btn btn-ghost", close), btn("Save", "btn btn-primary", () => {
      close();
      CMX.run("Making QR slides", async () => {
        if (!it.source) it.source = { template: "blank" };
        const before = new Map(((it.source.qrSlides) || []).map((e) => [e.id, e]));
        if (removed.length) {
          const pres = await G.call(`${CMX.SLIDES}${it.fileId}?fields=slides.objectId`), have = new Set((pres.slides || []).map((x) => x.objectId));
          const reqs = removed.filter((e) => have.has(e.pageId)).map((e) => ({ deleteObject: { objectId: e.pageId } }));
          if (reqs.length) await G.call(`${CMX.SLIDES}${it.fileId}:batchUpdate`, { method: "POST", body: { requests: reqs } });
          for (const e of removed) if (e.fileId) { try { await G.api(`/files/${e.fileId}`, { method: "PATCH", body: { trashed: true } }); } catch (x) {} }
        }
        it.source.qrSlides = list.filter((e) => e.pageId); // new ones join once their slide exists
        for (const e of list) {
          const info = resolve(e.ref); if (!info) continue;
          if (!e.pageId) {
            const pres = await G.call(`${CMX.SLIDES}${it.fileId}?fields=slides.objectId`);
            await buildOne(it, e, (pres.slides || []).length, info);
            it.source.qrSlides.push(e); await CM.save();
          } else { const was = before.get(e.id); if (was && (refKey(was.ref) !== refKey(e.ref) || was.bg !== e.bg || was.example !== e.example)) e.sig = ""; }
        }
        await refreshQr(it); // rebuilds the edited ones in place
        it.updatedAt = new Date().toISOString(); await CM.save();
      });
    }));
    document.body.appendChild(ov);
  }

  // add the button to every slideshow
  const prevActions = CMX.itemActions;
  CMX.itemActions = (it, acts) => {
    if (prevActions) prevActions(it, acts);
    if (it.kind !== "slides") return;
    const n = (it.source && it.source.qrSlides && it.source.qrSlides.length) || 0;
    acts.appendChild(btn(n ? `QR slides (${n})…` : "＋ QR slide…", "btn btn-ghost btn-small", () => dialog(it)));
  };
  Object.assign(CMX, { qrSlidesDialog: dialog, qrResolve: resolve, qrPng });
})();
