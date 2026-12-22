// ===== Class Material → Interactives: class polls =====
// A class poll asks one question with a few answers (how well you understand, a star rating, how often, agree…).
// Students scan its QR code (poll.html: no login, one vote per phone, changeable while open). GGO shows the results
// live — in the poll's information, in a big Live results window, and on a poll slide it adds to one of the
// course's Google Slides slideshows: while "Live on the slide" is on, GGO redraws the slide's bars every few seconds
// (GGO has to stay open in a tab). Server: sql/class-polls.sql. Stored in the course's class material file:
// CM.interactives = [{ id, kind: "poll", title, question, scale, options, token, open, slide: { itemId, fileId, slideId, bars, counts, total, x, w, ys }, liveOn }]
(function () {
  const CMX = window.ClassMaterial; if (!CMX) return;
  const { mk, btn, G, CM } = CMX;
  const SLIDES = "https://slides.googleapis.com/v1/presentations/";
  const SCALES = {
    understand: ["How well do you understand?", "😵 I'm lost|🤔 A little|🙂 Mostly|😃 Got it!"],
    rating: ["How would you rate it?", "★|★★|★★★|★★★★|★★★★★"],
    frequency: ["How often do you…?", "Never|Rarely|Sometimes|Often|Always"],
    agree: ["Do you agree?", "Strongly disagree|Disagree|Not sure|Agree|Strongly agree"],
    feeling: ["How do you feel?", "😞|😐|🙂|😄"],
    yesno: ["Yes or no?", "Yes|No"],
    custom: ["", ""],
  };
  const SCALE_NAMES = { understand: "Understanding (4)", rating: "Star rating (1–5)", frequency: "How often (5)", agree: "Agree / disagree (5)", feeling: "Feelings (4 faces)", yesno: "Yes / no", custom: "My own answers" };
  const list = () => (CM.interactives = Array.isArray(CM.interactives) ? CM.interactives : []);
  const client = () => PresentationFormsModule._client();
  const save = () => CM.save().catch((e) => CMX.say(e.message));
  const urlFor = (token) => new URL(`poll.html?c=${encodeURIComponent(token)}`, location.href).href;
  const explain = (error) => {
    const t = `${(error && error.code) || ""} ${(error && error.message) || ""}`;
    return /PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find/i.test(t) ? new Error("Supabase needs the class-polls update: run sql/class-polls.sql in Supabase (SQL Editor), then try again.") : new Error((error && error.message) || "Something went wrong.");
  };
  let sel = null, note = "";
  const results = new Map(); // poll id -> [counts]
  const liveWins = new Map(); // poll id -> the Live results window

  // ---------------------------------------------------------------- the server
  async function openPoll(p) {
    const token = PresentationFormsModule._newToken();
    const { error } = await client().from("poll_sessions").insert({ token, question: p.question, options: p.options });
    if (error) throw explain(error);
    if (p.token) { try { await client().from("poll_sessions").delete().eq("token", p.token); } catch (e) {} } // an earlier round
    p.token = token; p.open = true; p.openedAt = new Date().toISOString(); results.set(p.id, p.options.map(() => 0));
    await save();
  }
  async function setOpen(p, open) {
    const { error } = await client().from("poll_sessions").update({ open }).eq("token", p.token);
    if (error) throw explain(error);
    p.open = open; await save();
  }
  async function clearVotes(p) {
    const { error } = await client().from("poll_votes").delete().eq("token", p.token);
    if (error) throw explain(error);
    results.set(p.id, p.options.map(() => 0));
  }
  async function counts(p) {
    if (!p.token) return p.options.map(() => 0);
    const { data, error } = await client().from("poll_votes").select("choice").eq("token", p.token);
    if (error) throw explain(error);
    const c = p.options.map(() => 0);
    (data || []).forEach((r) => { if (r.choice >= 0 && r.choice < c.length) c[r.choice]++; });
    results.set(p.id, c);
    return c;
  }

  // ---------------------------------------------------------------- the poll slide (Google Slides)
  const rgb = (h) => ({ red: parseInt(h.slice(1, 3), 16) / 255, green: parseInt(h.slice(3, 5), 16) / 255, blue: parseInt(h.slice(5, 7), 16) / 255 });
  const pt = (v) => ({ magnitude: v, unit: "PT" });
  const el = (page, x, y, w, h) => ({ pageObjectId: page, size: { width: pt(w), height: pt(h) }, transform: { scaleX: 1, scaleY: 1, translateX: x, translateY: y, unit: "PT" } });
  const COLORS = { bg: "#ffffff", ink: "#1f2937", soft: "#6b7280", bar: "#2f6fd1", track: "#e5e7eb" };
  function textBox(r, id, page, x, y, w, h, text, o = {}) {
    r.push({ createShape: { objectId: id, shapeType: "TEXT_BOX", elementProperties: el(page, x, y, w, h) } });
    r.push({ insertText: { objectId: id, insertionIndex: 0, text } });
    r.push({ updateTextStyle: { objectId: id, textRange: { type: "ALL" }, style: { fontSize: pt(o.size || 16), bold: !!o.bold, foregroundColor: { opaqueColor: { rgbColor: rgb(o.color || COLORS.ink) } } }, fields: "fontSize,bold,foregroundColor" } });
    if (o.align) r.push({ updateParagraphStyle: { objectId: id, textRange: { type: "ALL" }, style: { alignment: o.align }, fields: "alignment" } });
    r.push({ updateShapeProperties: { objectId: id, shapeProperties: { contentAlignment: o.valign || "MIDDLE" }, fields: "contentAlignment" } });
  }
  function rect(r, id, page, x, y, w, h, fill) {
    r.push({ createShape: { objectId: id, shapeType: "RECTANGLE", elementProperties: el(page, x, y, w, h) } });
    r.push({ updateShapeProperties: { objectId: id, shapeProperties: { shapeBackgroundFill: { solidFill: { color: { rgbColor: rgb(fill) } } }, outline: { propertyState: "NOT_RENDERED" } }, fields: "shapeBackgroundFill.solidFill.color,outline.propertyState" } });
  }
  /** Adds the poll's slide at the end of a slideshow: the question, a bar for each answer, the QR code. */
  async function addSlide(p, item) {
    if (!p.token) throw new Error("Open the poll first (its QR code goes on the slide).");
    await G.connect();
    const pres = await G.call(`${SLIDES}${item.fileId}?fields=slides.objectId`);
    const at = (pres.slides || []).length;
    const run = Math.random().toString(36).slice(2, 7), id = (t) => `gp_${run}_${t}`;
    const page = id("slide"), r = [];
    r.push({ createSlide: { objectId: page, insertionIndex: at, slideLayoutReference: { predefinedLayout: "BLANK" } } });
    r.push({ updatePageProperties: { objectId: page, pageProperties: { pageBackgroundFill: { solidFill: { color: { rgbColor: rgb(COLORS.bg) } } } }, fields: "pageBackgroundFill.solidFill.color" } });
    textBox(r, id("q"), page, 30, 18, 660, 70, p.question || "Poll", { size: 26, bold: true, valign: "MIDDLE" });
    const n = p.options.length, top = 104, area = 266, rowH = Math.min(56, area / n), barH = Math.max(12, rowH * 0.62);
    const lx = 30, lw = 150, bx = 186, bw = 270, cx = 462, cw = 62;
    const bars = [], cnts = [], ys = [];
    p.options.forEach((label, i) => {
      const y = top + i * rowH, by = y + (rowH - barH) / 2;
      textBox(r, id(`l${i}`), page, lx, y, lw, rowH, label, { size: Math.min(18, Math.max(11, rowH * 0.36)), align: "END" });
      rect(r, id(`t${i}`), page, bx, by, bw, barH, COLORS.track);
      rect(r, id(`b${i}`), page, bx, by, bw, barH, COLORS.bar);
      r.push({ updatePageElementTransform: { objectId: id(`b${i}`), applyMode: "ABSOLUTE", transform: { scaleX: 0.004, scaleY: 1, translateX: bx, translateY: by, unit: "PT" } } });
      textBox(r, id(`c${i}`), page, cx, y, cw, rowH, "0", { size: Math.min(18, Math.max(11, rowH * 0.36)), bold: true });
      bars.push(id(`b${i}`)); cnts.push(id(`c${i}`)); ys.push(by);
    });
    textBox(r, id("tot"), page, 30, 372, 430, 24, "0 votes", { size: 13, color: COLORS.soft });
    // the QR code: a picture in Drive, shared for a moment so Slides can copy it in
    let qrFile = null, shared = false;
    try {
      qrFile = await CMX.putPng(p.qrFileId || null, await CMX.qrPng(urlFor(p.token)), `QR – poll – ${(p.title || p.question || "poll").slice(0, 40)}.png`);
      p.qrFileId = qrFile;
      await G.call(`https://www.googleapis.com/drive/v3/files/${qrFile}/permissions`, { method: "POST", body: { role: "reader", type: "anyone" } }); shared = true;
      r.push({ createImage: { objectId: id("qr"), url: `https://drive.google.com/uc?export=download&id=${qrFile}&v=${encodeURIComponent(p.token)}`, elementProperties: el(page, 540, 112, 160, 160) } });
      textBox(r, id("scan"), page, 520, 276, 200, 40, "Scan to vote", { size: 16, bold: true, align: "CENTER" });
    } catch (e) { note = "The slide was made without its QR code (Google Drive wouldn't share the picture)."; }
    try { await G.call(`${SLIDES}${item.fileId}:batchUpdate`, { method: "POST", body: { requests: r } }); }
    finally { if (shared) { try { await G.call(`https://www.googleapis.com/drive/v3/files/${qrFile}/permissions/anyoneWithLink`, { method: "DELETE" }); } catch (e) {} } }
    p.slide = { itemId: item.id, fileId: item.fileId, title: item.title, slideId: page, bars, counts: cnts, total: id("tot"), x: bx, ys, drawn: null };
    p.liveOn = true;
    await save();
    await drawSlide(p, results.get(p.id) || p.options.map(() => 0), true);
  }
  /** Redraws the slide's bars and numbers (only when they changed). */
  async function drawSlide(p, c, force) {
    const s = p.slide; if (!s || !G.connected()) return;
    const key = c.join(",");
    if (!force && s.drawn === key) return;
    const total = c.reduce((a, b) => a + b, 0), max = Math.max(1, ...c), r = [];
    s.bars.forEach((bid, i) => {
      r.push({ updatePageElementTransform: { objectId: bid, applyMode: "ABSOLUTE", transform: { scaleX: Math.max(0.004, c[i] / max), scaleY: 1, translateX: s.x, translateY: s.ys[i], unit: "PT" } } });
      r.push({ deleteText: { objectId: s.counts[i], textRange: { type: "ALL" } } }, { insertText: { objectId: s.counts[i], insertionIndex: 0, text: String(c[i]) } });
    });
    r.push({ deleteText: { objectId: s.total, textRange: { type: "ALL" } } }, { insertText: { objectId: s.total, insertionIndex: 0, text: `${total} vote${total === 1 ? "" : "s"}` } });
    try { await G.call(`${SLIDES}${s.fileId}:batchUpdate`, { method: "POST", body: { requests: r } }); s.drawn = key; }
    catch (e) {
      if (/not found|invalid|400|404/i.test(e.message)) { p.liveOn = false; p.slide = null; note = "The poll slide was deleted from the slideshow, so it isn't updated any more."; save(); CMX.render(); }
      else throw e;
    }
  }

  // ---------------------------------------------------------------- live: every few seconds while a poll is open
  let ticking = false;
  setInterval(async () => {
    if (ticking) return; ticking = true;
    try {
      for (const p of list()) {
        if (!p.token || !p.open) continue;
        const watching = (p.liveOn && p.slide) || (liveWins.get(p.id) && !liveWins.get(p.id).closed) || (sel === p.id && document.querySelector(".cmi-results"));
        if (!watching) continue;
        let c; try { c = await counts(p); } catch (e) { continue; }
        drawResults(p);
        drawLive(p);
        if (p.liveOn && p.slide && G.connected()) { try { await drawSlide(p, c); } catch (e) { /* tried again next time */ } }
      }
    } finally { ticking = false; }
  }, 4000);

  /** The poll's results as bars (in its information, and in the Live results window). */
  function barsHtml(p, c, big) {
    const total = c.reduce((a, b) => a + b, 0), max = Math.max(1, ...c);
    const esc = (t) => String(t).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
    return `<div class="cmi-bars${big ? " big" : ""}">${p.options.map((o, i) => `<div class="cmi-row"><span class="cmi-l">${esc(o)}</span><span class="cmi-track"><i style="width:${(c[i] / max) * 100}%"></i></span><b>${c[i]}${total ? ` <small>${Math.round((c[i] / total) * 100)}%</small>` : ""}</b></div>`).join("")}</div><p class="cmi-total">${total} vote${total === 1 ? "" : "s"}${p.open ? "" : " · closed"}</p>`;
  }
  function drawResults(p) {
    const box = document.querySelector(`.cmi-results[data-id="${p.id}"]`);
    if (box) box.innerHTML = barsHtml(p, results.get(p.id) || p.options.map(() => 0));
  }
  function drawLive(p) {
    const w = liveWins.get(p.id); if (!w || w.closed) return;
    try { w.document.getElementById("r").innerHTML = barsHtml(p, results.get(p.id) || p.options.map(() => 0), true); } catch (e) {}
  }
  const CSS = `.cmi-bars { display:flex; flex-direction:column; gap:8px; }
.cmi-row { display:grid; grid-template-columns:minmax(90px, 32%) 1fr 70px; gap:10px; align-items:center; }
.cmi-l { text-align:right; font-weight:600; } .cmi-row b small { font-weight:400; opacity:.7; }
.cmi-track { height:22px; background:rgba(127,127,127,.18); border-radius:6px; overflow:hidden; } .cmi-track i { display:block; height:100%; background:#2f6fd1; border-radius:6px; transition:width .6s ease; }
.cmi-total { margin:8px 0 0; opacity:.75; font-size:.9rem; }
.cmi-bars.big { gap:18px; } .cmi-bars.big .cmi-row { font-size:2rem; grid-template-columns:minmax(160px, 30%) 1fr 150px; } .cmi-bars.big .cmi-track { height:54px; border-radius:12px; } .cmi-bars.big .cmi-track i { border-radius:12px; }`;
  function openLive(p) {
    let w = liveWins.get(p.id);
    if (!w || w.closed) {
      w = window.open("", `ggo-poll-${p.id}`, "width=1200,height=760");
      if (!w) { alert("The window was blocked. Allow pop-ups for GradingGrid, then try again."); return; }
      const esc = (t) => String(t).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
      w.document.open();
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.question)}</title><style>body{margin:0;min-height:100vh;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,"Hiragino Sans",sans-serif;display:flex;flex-direction:column;padding:4vh 5vw;box-sizing:border-box}h1{font-size:2.6rem;margin:0 0 4vh}#wrap{display:grid;grid-template-columns:1fr 260px;gap:4vw;align-items:start}#qr{background:#fff;padding:14px;border-radius:14px;text-align:center;color:#111;font-weight:700}#qr img,#qr canvas{width:100%;height:auto}${CSS}.cmi-track{background:rgba(255,255,255,.12)}</style></head><body><h1>${esc(p.question)}</h1><div id="wrap"><div id="r"></div><div id="qr"><div id="qrc"></div>Scan to vote</div></div></body></html>`);
      w.document.close();
      liveWins.set(p.id, w);
      if (CMX.qrPng) CMX.qrPng(urlFor(p.token)).then((blob) => { try { const img = w.document.createElement("img"); img.src = URL.createObjectURL(blob); w.document.getElementById("qrc").appendChild(img); } catch (e) {} }).catch(() => {});
    }
    drawLive(p);
    counts(p).then(() => { drawLive(p); drawResults(p); }).catch(() => {});
    try { w.focus(); } catch (e) {}
  }

  // ---------------------------------------------------------------- the pad
  if (!document.getElementById("cmi-css")) { const st = mk("style"); st.id = "cmi-css"; st.textContent = CSS + `
.cmi-form { display:grid; gap:10px; max-width:640px; } .cmi-form label { display:flex; flex-direction:column; gap:3px; font-size:.85rem; font-weight:600; }
.cmi-form input, .cmi-form select, .cmi-form textarea { font:inherit; font-weight:400; padding:6px 8px; }
.cmi-sec { margin:16px 0 0; padding-top:12px; border-top:1px solid var(--line); } .cmi-sec h4 { margin:0 0 8px; }
.cmi-acts { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:8px 0; }
.cmi-open { color:#1e7a3c; font-weight:700; } .cmi-closed { opacity:.7; }`; document.head.appendChild(st); }

  CMX.interactives = (body) => {
    if (CMX.mirrorPadCss) CMX.mirrorPadCss();
    const polls = list();
    if (!polls.some((p) => p.id === sel)) sel = (polls[0] || {}).id || null;
    const host = mk("div", "cmq-host cmf-host"); body.appendChild(host);
    const wrap = mk("div", "jr-bookwrap jr-pad cmq-pad cmf-pad");
    const head = mk("div", "jr-stage-head");
    head.append(CMX.padSelector(), mk("span", "", `${polls.length} interactive${polls.length === 1 ? "" : "s"}${polls.some((p) => p.open && p.token) ? ` · ${polls.filter((p) => p.open && p.token).length} open` : ""}`));
    // Command
    const cmd = mk("div", "jr-pad-cmd"); const ch = mk("div", "jr-pad-cmdhead"); ch.appendChild(mk("span", "", "Command")); cmd.appendChild(ch);
    const top = mk("div", "panel-toolbar pad-toolbar cm-toolbar");
    const ro = mk("div", "pad-readout pad-readout-tron"); ro.append(mk("span", "count-badge", String(polls.length)), mk("span", "pad-readout-label", "Interactives")); top.appendChild(ro);
    const main = mk("div", "panel-toolbar-buttons pad-main"); top.appendChild(main);
    const nm = mk("div", "cm-newmenu pad-group"); nm.dataset.label = "Create";
    nm.appendChild(btn("+ New class poll", "btn btn-ghost", () => {
      const p = { id: CM.newId(), kind: "poll", title: "", question: SCALES.understand[0], scale: "understand", options: SCALES.understand[1].split("|"), token: null, open: false, slide: null, liveOn: false, createdAt: new Date().toISOString() };
      polls.unshift(p); sel = p.id; save().then(() => CMX.render());
    }));
    main.appendChild(nm);
    main.appendChild(mk("span", "result cm-note", note)); note = "";
    cmd.appendChild(top);
    const stack = mk("div", "jr-pad-stack"); stack.appendChild(cmd);
    // Index
    const screen = mk("div", "jr-pad-screen cmf-screen");
    const lst = mk("div", "jr-pad-list"), lh = mk("div", "jr-pad-listhead"); lh.appendChild(mk("span", "", "Interactives index"));
    const rows = mk("div", "jr-pad-rows"); lst.append(lh, rows);
    if (!polls.length) rows.appendChild(mk("div", "jr-blank jr-pad-empty", "Nothing here yet. Use “+ New class poll” above: students answer on their phones and the results show live in your slideshow."));
    polls.forEach((p, i) => {
      const r = mk("button", `jr-pad-row jr-pad-full${p.id === sel ? " on" : ""}`); r.type = "button";
      const tp = mk("span", "jr-pad-rowtop"); tp.append(mk("span", "jr-pad-n", String(i + 1).padStart(2, "0")), mk("span", "jr-pad-d", "Class poll"));
      if (p.token && p.open) tp.appendChild(mk("span", "jr-pad-task cmq-qr", "● open"));
      if (p.liveOn && p.slide) tp.appendChild(mk("span", "jr-pad-task", "📺 live"));
      r.append(tp, mk("span", "jr-pad-t", p.title || p.question || "Class poll"), mk("span", "jr-pad-s", `${p.options.length} answers · ${SCALE_NAMES[p.scale] || ""}`));
      r.addEventListener("click", () => { sel = p.id; CMX.render(); });
      rows.appendChild(r);
    });
    // Information
    const det = mk("div", "jr-pad-detail");
    const dh = mk("div", "jr-pad-dethead"); dh.appendChild(mk("span", "jr-pad-dlabel", "Poll information"));
    const db = mk("div", "jr-pad-detbody cmf-body");
    const p = polls.find((x) => x.id === sel);
    if (!p) db.appendChild(mk("p", "hint", "Pick one in the index."));
    else detail(db, p);
    det.append(dh, db); screen.append(lst, det); stack.appendChild(screen);
    const foot = mk("div", "jr-stage-foot"); foot.append(mk("span", "", "Interactives"), mk("span", ""), mk("span", "", CMX.courseTitle()));
    wrap.append(head, stack, foot); host.appendChild(wrap);
    if (CMX.fitSoon) CMX.fitSoon();
  };

  const showQr = (p) => window.open(`presqr.html?k=poll&u=${encodeURIComponent(urlFor(p.token))}`, "ggo-pres-qr", "width=480,height=620");
  /** For Today's Lesson: what you do with a poll in class. */
  CMX.pollButtons = (p) => (p.token && p.open
    ? [btn("Show QR code", "btn btn-primary btn-small", () => showQr(p)), btn("📊 Live results window", "btn btn-ghost btn-small", () => openLive(p))]
    : [btn(p.token ? "Open it again" : "▶ Open the poll (QR code)", "btn btn-primary btn-small", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { if (p.token) await setOpen(p, true); else await openPoll(p); showQr(p); CMX.render(); } catch (err) { b.disabled = false; alert(err.message); }
    })]);
  CMX.showPoll = (id) => { sel = id; CMX.show("interactives"); };

  function detail(db, p) {
    const say = mk("p", "result cm-note");
    const act = (fn) => async (e) => { const b = e && e.currentTarget; if (b) b.disabled = true; say.textContent = "…"; try { await fn(); say.textContent = note; note = ""; } catch (err) { say.textContent = err.message; } if (b && b.isConnected) b.disabled = false; };
    if (CMX.itemLessons) db.appendChild(CMX.itemLessons(p)); // "For lesson" (js/classmaterial-today.js)
    // the question
    const f = mk("div", "cmi-form");
    const title = mk("input"); title.type = "text"; title.value = p.title || ""; title.placeholder = "(optional) a name for the index";
    title.addEventListener("change", () => { p.title = title.value.trim(); save(); });
    const lt = mk("label", "", "Name"); lt.appendChild(title);
    const q = mk("input"); q.type = "text"; q.value = p.question || ""; q.placeholder = "The question students see";
    q.addEventListener("change", () => { p.question = q.value.trim(); save().then(() => CMX.render()); });
    const lq = mk("label", "", "Question"); lq.appendChild(q);
    const sc = mk("select"); Object.entries(SCALE_NAMES).forEach(([k, v]) => { const o = mk("option", "", v); o.value = k; sc.appendChild(o); }); sc.value = p.scale || "custom";
    const ls = mk("label", "", "Answers"); ls.appendChild(sc);
    const ta = mk("textarea"); ta.rows = Math.max(3, p.options.length); ta.value = p.options.join("\n");
    const la = mk("label", "", "One answer per line (2 to 8)"); la.appendChild(ta);
    sc.addEventListener("change", () => {
      p.scale = sc.value;
      if (sc.value !== "custom") { const [dq, opts] = SCALES[sc.value]; p.options = opts.split("|"); if (!p.question || Object.values(SCALES).some(([x]) => x === p.question)) p.question = dq; }
      save().then(() => CMX.render());
    });
    ta.addEventListener("change", () => {
      const o = ta.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 8);
      if (o.length < 2) { say.textContent = "A poll needs at least 2 answers."; ta.value = p.options.join("\n"); return; }
      p.options = o; p.scale = "custom"; save().then(() => CMX.render());
    });
    const locked = !!p.token;
    [q, sc, ta].forEach((x) => { x.disabled = locked; });
    f.append(lt, lq, ls, la);
    if (locked) f.appendChild(mk("p", "hint", "The question and answers are locked while the poll has a QR code. “New round” makes a fresh QR code with the changes."));
    db.appendChild(f);

    // the poll: QR code, open / close, results
    const s1 = mk("div", "cmi-sec"); s1.appendChild(mk("h4", "", "Poll"));
    const a1 = mk("div", "cmi-acts");
    if (!p.token) a1.appendChild(btn("▶ Open the poll (QR code)", "btn btn-primary", act(async () => { await openPoll(p); window.open(`presqr.html?k=poll&u=${encodeURIComponent(urlFor(p.token))}`, "ggo-pres-qr", "width=480,height=620"); CMX.render(); })));
    else {
      a1.appendChild(mk("span", p.open ? "cmi-open" : "cmi-closed", p.open ? "● Open" : "Closed"));
      a1.appendChild(btn("Show QR code", "btn btn-primary btn-small", () => window.open(`presqr.html?k=poll&u=${encodeURIComponent(urlFor(p.token))}`, "ggo-pres-qr", "width=480,height=620")));
      a1.appendChild(btn("📊 Live results window", "btn btn-primary btn-small", () => openLive(p)));
      a1.appendChild(btn(p.open ? "Close the poll" : "Open it again", "btn btn-ghost btn-small", act(async () => { await setOpen(p, !p.open); CMX.render(); })));
      a1.appendChild(btn("Clear the votes", "btn btn-ghost btn-small", act(async () => { if (!confirm("Clear every vote and start counting again? (Same QR code.)")) return; await clearVotes(p); drawResults(p); drawLive(p); if (p.slide) await drawSlide(p, results.get(p.id), true); })));
      const unlock = btn("New round…", "btn btn-ghost btn-small", act(async () => {
        if (!confirm("Start a new round? The old QR code stops working and its votes are removed; you can change the question first.")) return;
        try { await client().from("poll_sessions").delete().eq("token", p.token); } catch (e) {}
        p.token = null; p.open = false; results.delete(p.id); if (p.slide) { p.liveOn = false; p.slide = null; } await save(); CMX.render();
      }));
      unlock.title = "The question can be changed again; open the poll for a new QR code (the old slide stops updating: add a new one)";
      a1.appendChild(unlock);
    }
    s1.appendChild(a1);
    if (p.token) {
      const res = mk("div", "cmi-results"); res.dataset.id = p.id; res.innerHTML = barsHtml(p, results.get(p.id) || p.options.map(() => 0)); s1.appendChild(res);
      counts(p).then(() => drawResults(p)).catch((e) => { say.textContent = e.message; });
    }
    db.appendChild(s1);

    // the slideshow
    const s2 = mk("div", "cmi-sec"); s2.appendChild(mk("h4", "", "Live in a slideshow"));
    if (p.slide) {
      s2.appendChild(mk("p", "", `On a slide at the end of “${p.slide.title || "the slideshow"}”. Move it anywhere in Google Slides.`));
      const a2 = mk("div", "cmi-acts");
      const lab = mk("label", "qgs-chk"), cb = mk("input"); cb.type = "checkbox"; cb.checked = !!p.liveOn;
      cb.addEventListener("change", async () => { if (cb.checked && !G.connected()) { try { await G.connect(); } catch (e) { cb.checked = false; say.textContent = e.message; return; } } p.liveOn = cb.checked; save(); CMX.render(); });
      lab.append(cb, document.createTextNode(" Live on the slide (the bars update every few seconds while the poll is open)"));
      a2.appendChild(lab);
      const it = CM.items.find((x) => x.id === p.slide.itemId);
      if (it) { const o = mk("a", "btn btn-ghost btn-small", "Open the slideshow"); o.href = `https://docs.google.com/presentation/d/${it.fileId}/edit#slide=id.${p.slide.slideId}`; o.target = "_blank"; o.rel = "noopener"; a2.appendChild(o); }
      a2.appendChild(btn("Update the slide now", "btn btn-ghost btn-small", act(async () => { await G.connect(); await drawSlide(p, await counts(p), true); note = "Slide updated."; })));
      s2.appendChild(a2);
      if (p.liveOn && !G.connected()) s2.appendChild(btn("Connect Google to keep the slide live", "btn btn-primary btn-small", act(async () => { await G.connect(); CMX.render(); })));
      s2.appendChild(mk("p", "hint", "Keep GradingGrid open in a tab while you present: it sends the new numbers to the slide. Google Slides shows them in the presentation within a few seconds."));
    } else {
      const shows = CM.items.filter((x) => x.kind === "slides" && !x.missing);
      if (!shows.length) s2.appendChild(mk("p", "hint", "Make a slideshow in Slideshows first: the poll slide goes into one of them."));
      else {
        const a2 = mk("div", "cmi-acts");
        const pick = mk("select"); shows.forEach((x) => { const o = mk("option", "", x.title); o.value = x.id; pick.appendChild(o); });
        a2.append(pick, btn("Add a poll slide", "btn btn-primary btn-small", act(async () => {
          if (!p.token) await openPoll(p);
          const it = shows.find((x) => x.id === pick.value);
          await addSlide(p, it); note = note || `Added a poll slide at the end of “${it.title}”.`; CMX.render();
        })));
        s2.appendChild(a2);
        s2.appendChild(mk("p", "hint", "Adds a slide with the question, a bar for each answer and the QR code at the end of the slideshow. While the poll is open, GradingGrid redraws the bars as votes come in."));
      }
    }
    db.appendChild(s2);

    const a3 = mk("div", "cmi-acts"); a3.style.marginTop = "18px";
    a3.appendChild(btn("Delete this poll", "btn btn-ghost btn-small cmq-danger", act(async () => {
      if (!confirm("Delete this poll and its votes? (A slide it added stays in the slideshow.)")) return;
      if (p.token) { try { await client().from("poll_sessions").delete().eq("token", p.token); } catch (e) {} }
      CM.interactives = list().filter((x) => x !== p); sel = null; await save(); CMX.render();
    })));
    db.append(a3, say);
  }
})();
