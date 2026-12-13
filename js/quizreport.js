// Score reports for a quiz in this course: one page per student (score, and optionally their answers and the key),
// printed or emailed as a PDF through the teacher's Gmail (the same helpers as the Presentation Calc and Report Card).
// window.QuizReport.section(quiz, ctx) → Element (in Quizzes → Sharing). ctx: { toolId, testId, quizName, courseName, save() }
(function () {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
  const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DEF_SUBJECT = "{course}: {quiz} — your score";
  const DEF_MESSAGE = "Hello {name},\n\nAttached is your score for {quiz} ({course}): {score}.\n";
  const r2 = (x) => Math.round(x * 100) / 100;
  const label = (quiz, i) => (window.quizOptionLabel ? window.quizOptionLabel((quiz.settings || {}).labelStyle, i) : String.fromCharCode(65 + i));
  const students = () => ((window.RosterModule && RosterModule.students) || []).slice().sort((a, b) => (Number(a.classNumber) || 1e9) - (Number(b.classNumber) || 1e9) || String(a.name).localeCompare(String(b.name)));

  /** What counts for each student: { st, score, max, answers } (null answers: none counted). */
  function results(ctx, quiz) {
    const test = ScoringModule.findTest(ctx.toolId, ctx.testId) || {}, max = Number(test.maxPoints) || ScoringModule.quizTotal(quiz);
    return students().map((st) => {
      const sid = String(st.schoolId == null ? "" : st.schoolId).trim();
      const list = (quiz.submissions || []).filter((x) => String(x.sid).trim() === sid);
      const c = list.length ? ScoringModule.quizCounted(quiz, sid, list) : null;
      const sc = (test.scores || {})[st.id];
      return { st, score: sc === undefined ? (c ? c.score : null) : Number(sc), max, answers: c && c.entry ? ScoringModule.quizEffectiveAnswers(c.entry) : null };
    });
  }
  const shown = (quiz, q, v) => {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return "—";
    if (q.type === "mc") return label(quiz, Number(v));
    if (q.type === "multi") return (Array.isArray(v) ? v : [v]).map((i) => label(quiz, Number(i))).join(" ");
    if (q.type === "para") return "(written)";
    return String(v);
  };
  const keyOf = (quiz, q) => (q.type === "mc" ? label(quiz, q.correct) : q.type === "multi" ? (q.correctSet || []).map((i) => label(quiz, i)).join(" ") : q.type === "para" ? "" : (q.accepted || []).filter(Boolean)[0] || "");

  /** One student's page (inline styles: it is printed and drawn to a PDF). */
  function sheet(ctx, quiz, r, o) {
    const survey = window.isSurveyKind && isSurveyKind(quiz.kind);
    const page = mk("div"); page.style.cssText = "width:185mm;box-sizing:border-box;padding:9mm 10mm;background:#fff;color:#111;font:11pt Arial,'Yu Gothic','Meiryo',sans-serif;";
    const pct = r.score != null && r.max ? Math.round((100 * r.score) / r.max) : null;
    let h = `<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:3mm;margin-bottom:4mm">
      <div><div style="font-size:10pt;color:#555">${esc(ctx.courseName || "")}</div><div style="font-size:17pt;font-weight:700">${esc(ctx.quizName || "Quiz")}</div></div>
      <div style="font-size:9pt;color:#555">${esc(new Date().toLocaleDateString())}</div></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6mm;margin-bottom:5mm">
      <div><div style="font-size:14pt;font-weight:700">${r.st.classNumber ? `#${esc(r.st.classNumber)} ` : ""}${esc(r.st.name || "")}</div>
      <div style="font-size:10pt;color:#444">${esc(r.st.pronunciation || "")}${r.st.pronunciation && r.st.schoolId ? " · " : ""}${r.st.schoolId ? `School ID ${esc(r.st.schoolId)}` : ""}</div></div>`;
    if (!survey) h += `<div style="border:2px solid #111;border-radius:2mm;padding:2mm 5mm;text-align:center"><div style="font-size:18pt;font-weight:700">${r.score == null ? "—" : `${r2(r.score)} / ${r2(r.max)}`}</div><div style="font-size:10pt">${pct == null ? "no answers" : `${pct}%`}</div></div>`;
    h += `</div>`;
    if (o.answers && r.answers) {
      let n = 0; const cells = [];
      (quiz.sections || []).forEach((s) => (s.questions || []).forEach((q) => {
        n++;
        const v = r.answers[q.id], mark = r.answers["#" + q.id];
        const got = survey ? null : ScoringModule.gradeQuizQuestion(q, v, mark), full = Number(q.points) || 0;
        const ok = got === null ? null : got >= full && full > 0 ? "ok" : got > 0 ? "part" : "no";
        const sym = ok === "ok" ? '<b style="color:#1a7f37">✓</b>' : ok === "part" ? `<b style="color:#b26b00">${r2(got)}/${r2(full)}</b>` : ok === "no" ? '<b style="color:#c62828">✗</b>' : "";
        const key = o.key && !survey ? keyOf(quiz, q) : "";
        cells.push(`<div style="display:flex;gap:2mm;align-items:baseline;padding:1mm 2mm;border-bottom:1px solid #ddd;break-inside:avoid"><span style="min-width:7mm;text-align:right;font-weight:700">${n}</span><span style="flex:1">${esc(shown(quiz, q, v))}${key && ok !== "ok" ? ` <span style="color:#666;font-size:9pt">(${esc(key)})</span>` : ""}</span><span>${sym}</span></div>`);
      }));
      const cols = n > 40 ? 4 : n > 12 ? 3 : 2;
      h += `<div style="font-size:10pt;font-weight:700;margin:0 0 2mm">${o.key && !survey ? "Your answers (the right answer in brackets where yours wasn't)" : "Your answers"}</div>
        <div style="column-count:${cols};column-gap:6mm;font-size:${n > 60 ? 9 : 10}pt">${cells.join("")}</div>`;
    }
    page.innerHTML = h;
    return page;
  }

  function section(quiz, ctx) {
    const rep = quiz.report || (quiz.report = { subject: "", message: "", answers: true, key: true, deliveries: [] });
    if (!Array.isArray(rep.deliveries)) rep.deliveries = [];
    const box = mk("div", "cmq-report");
    box.appendChild(mk("h4", "cmq-h4", "Print / email scores"));
    box.appendChild(mk("p", "hint", "One page per student: their total score alone, or with their answers. Email sends each student their page as a PDF through your Google account; students need an email address on the Roster."));
    const row = (lab, el) => { const l = mk("label", "cmq-rep-row"); l.append(mk("span", "", lab), el); box.appendChild(l); return l; };
    const all = results(ctx, quiz), withScore = all.filter((r) => r.answers || r.score != null);
    const who = mk("select"); const o0 = mk("option", "", `Every student with a score (${withScore.length})`); o0.value = ""; who.appendChild(o0);
    withScore.forEach((r) => { const op = mk("option", "", `${r.st.classNumber ? `#${r.st.classNumber} ` : ""}${r.st.name}`); op.value = r.st.id; who.appendChild(op); });
    row("Students", who);
    // what each page shows (older settings: the two ticks)
    if (!rep.content) rep.content = rep.answers === false ? "score" : rep.key === false ? "answers" : "key";
    const what = mk("div", "cmq-rep-ticks");
    [["score", "Total score only"], ["answers", "Score and their answers"], ["key", "Score, answers and the right answers"]].forEach(([v, t]) => {
      const l = mk("label", "cmq-rep-chk"), r = mk("input"); r.type = "radio"; r.name = `cmq-rep-${ctx.testId}`; r.checked = rep.content === v;
      r.addEventListener("change", () => { if (r.checked) { rep.content = v; ctx.save(); } }); l.append(r, document.createTextNode(t)); what.appendChild(l);
    });
    row("Page shows", what);
    const subj = mk("input"); subj.type = "text"; subj.placeholder = DEF_SUBJECT; subj.value = rep.subject || ""; subj.addEventListener("change", () => { rep.subject = subj.value; ctx.save(); }); row("Subject", subj);
    const msg = mk("textarea"); msg.rows = 3; msg.placeholder = DEF_MESSAGE; msg.value = rep.message || ""; msg.addEventListener("change", () => { rep.message = msg.value; ctx.save(); }); row("Message", msg);
    box.appendChild(mk("p", "hint", "{name}, {quiz}, {score} and {course} are filled in for each student. Blank = the standard wording."));
    const test = mk("input"); test.type = "text"; test.placeholder = "your own address — sends ONE test email only"; row("Test address", test);
    const status = mk("p", "result"); let log = null;
    const btns = mk("div", "cmq-row");
    const picked = () => withScore.filter((r) => !who.value || r.st.id === who.value);
    const opts = () => ({ answers: rep.content !== "score", key: rep.content === "key" });
    const pb = mk("button", "btn btn-ghost btn-small", "Print"); pb.type = "button";
    pb.addEventListener("click", () => {
      const list = picked(); if (!list.length) { status.textContent = "Nobody has a score yet."; return; }
      const w = window.open("", "_blank"); if (!w) { status.textContent = "Allow pop-ups for this site to print."; return; }
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(ctx.quizName)} — scores</title><style>@page{size:A4;margin:12mm}body{margin:0}.pg{break-after:page;page-break-after:always}.slip{break-inside:avoid;page-break-inside:avoid;border-bottom:1px dashed #999;padding-bottom:2mm;margin-bottom:3mm}</style></head><body>${list.map((r) => `<div class="${rep.content === "score" ? "slip" : "pg"}">${sheet(ctx, quiz, r, opts()).outerHTML}</div>`).join("")}</body></html>`); // total score only: slips, several to a page, to cut apart
      w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 300);
      if (window.DeliveryLog) { DeliveryLog.record(rep.deliveries, { kind: "scores", method: "print", recipients: list.map((r) => r.st.name || "(unnamed)"), test: false }); ctx.save(); }
      status.textContent = `${list.length} page${list.length === 1 ? "" : "s"} sent to the printer.`;
    });
    const eb = mk("button", "btn btn-primary btn-small", "Email"); eb.type = "button";
    eb.addEventListener("click", async () => { pb.disabled = eb.disabled = true; try { await email(ctx, quiz, picked(), opts(), test.value, status); if (log && log.refresh) log.refresh(); } catch (e) { status.textContent = `Couldn't send: ${e.message}`; } pb.disabled = eb.disabled = false; });
    btns.append(pb, eb); box.append(btns, status);
    if (window.DeliveryLog) { log = DeliveryLog.indicator(rep.deliveries, { kinds: [["scores", "Score pages"]], method: "email", title: "Emailed so far" }); box.appendChild(log); }
    return box;
  }

  async function email(ctx, quiz, list, o, testAddress, status) {
    if (typeof html2canvas === "undefined" || !window.jspdf || typeof renderElementToPdfBytes !== "function" || typeof sendGmailMessage !== "function") { status.textContent = "The PDF tools didn't load — check your internet connection and reload the page."; return; }
    const rep = quiz.report;
    let jobs = list.map((r) => ({ r, to: /@/.test(r.st.email || "") ? r.st.email.trim() : "" }));
    const skipped = jobs.filter((j) => !j.to).map((j) => j.r.st.name || "(unnamed)");
    const t = String(testAddress || "").trim();
    jobs = t ? jobs.slice(0, 1).map((j) => ({ ...j, to: t, isTest: true })) : jobs.filter((j) => j.to);
    if (!jobs.length) { status.textContent = skipped.length ? `None of those students has an email address on the Roster (${skipped.join(", ")}).` : "Nobody has a score yet."; return; }
    if (!confirm(t ? `Send ONE test email with a PDF to ${t}?` : `Send ${jobs.length} email(s), each with that student's score page as a PDF?${skipped.length ? `\n\nNo email address on the Roster, so skipped: ${skipped.join(", ")}.` : ""}`)) return;
    try { status.textContent = "Signing in to Google…"; await storage.getAccessToken(); }
    catch (e) { status.textContent = `Couldn't sign in to Google (${e.message}). Allow pop-ups for this site and try again.`; return; }
    const stage = mk("div"); stage.id = "ggo-pdf-stage"; stage.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff;"; document.body.appendChild(stage);
    const failures = [], sentTo = []; let sent = 0;
    const subjT = (rep.subject || "").trim() || DEF_SUBJECT, msgT = (rep.message || "").trim() ? rep.message : DEF_MESSAGE;
    const fill = (s, j) => s.replaceAll("{name}", j.r.st.name || "").replaceAll("{quiz}", ctx.quizName || "").replaceAll("{course}", ctx.courseName || "")
      .replaceAll("{score}", j.r.score == null ? "—" : `${r2(j.r.score)} / ${r2(j.r.max)}${j.r.max ? ` (${Math.round((100 * j.r.score) / j.r.max)}%)` : ""}`);
    try {
      for (const j of jobs) {
        status.textContent = `Sending ${sent + failures.length + 1} of ${jobs.length}…`;
        try {
          const pdfBytes = await renderElementToPdfBytes(sheet(ctx, quiz, j.r, o), stage);
          const safe = (x) => String(x || "").replace(/[\\/:*?"<>|]/g, "").trim();
          await sendGmailMessage(buildPdfEmailMessage({ to: j.to, subject: (j.isTest ? "[TEST] " : "") + fill(subjT, j), body: fill(msgT, j), filename: `${[safe(ctx.courseName), safe(ctx.quizName), safe(j.r.st.name)].filter(Boolean).join(" ")}.pdf`, pdfBytes }));
          sent++; sentTo.push(`${j.r.st.name || "(unnamed)"} — ${j.to}`);
        } catch (e) {
          failures.push(`${j.r.st.name || "(unnamed)"}: ${e.message}`);
          if (/allowed this app to send email/.test(e.message)) break;
        }
        await new Promise((res) => setTimeout(res, 250));
      }
    } finally { stage.remove(); }
    if (sentTo.length && window.DeliveryLog) { DeliveryLog.record(rep.deliveries, { kind: "scores", method: "email", recipients: sentTo, test: !!t }); try { await ctx.save(); } catch (e) {} }
    status.textContent = `Sent ${sent} email(s)${t ? " (test)" : ""}${skipped.length && !t ? `; skipped (no email address): ${skipped.join(", ")}` : ""}${failures.length ? `. Problems: ${failures.join(" | ")}` : "."}`;
  }

  window.QuizReport = { section, sheet, results };
})();
