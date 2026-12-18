// ===== Printing editor: one place to print a quiz on paper =====
// window.PrintStudio.open(quiz, ctx) — ctx: { name, courseName, save(): Promise (keeps OMR printings), what? }
// On the left, in order: 1 what to print — Quiz + marksheet, Quiz only or Marksheet only; 2 (with a marksheet) which —
// Standard (students write or circle) or OMR (read by scanning); 3 names — none (a blank name line / School ID bubbles to
// fill in; the preview shows one) or each student's printed (one per student, all shown; OMR ID bubbles filled in).
// Quiz + OMR marksheet is two printouts (the OMR sheets print at exact size), each with its own tab and Print button.
// Below that, every option of the chosen printout (fonts, spacing, columns, page breaks, cover page…), with the preview on the right.
// Uses QuizPrint.mount (quiz and mark sheet) and OMR.mountPrint (OMR mark sheets). The last choices are remembered.
(function () {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
  const KEY = "ggo-printstudio";
  const load = () => { try { return Object.assign({ what: "quizms", ms: "standard", names: "none" }, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return { what: "quizms", ms: "standard", names: "none" }; } };
  const store = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const students = () => ((window.RosterModule && RosterModule.students) || []).slice().sort((a, b) => (Number(a.classNumber) || 1e9) - (Number(b.classNumber) || 1e9) || String(a.name).localeCompare(String(b.name)));
  const CSS = `.pst-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}
.pst-box{background:var(--card,#fff);color:var(--ink,#111);width:min(1280px,97vw);height:94vh;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 8px 40px rgba(0,0,0,.5)}
.pst-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line,#ccc)}
.pst-bar b{font-size:1.05rem}.pst-bar .pst-btns{display:flex;gap:8px}
.pst-main{flex:1;display:flex;min-height:0}.pst-left{width:340px;display:flex;flex-direction:column;border-right:1px solid var(--line,#ccc);min-height:0}
.pst-choose{padding:10px 14px;border-bottom:1px solid var(--line,#ccc);font-size:13px}
.pst-lab{font-size:.72rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-soft,#666);margin:6px 0 5px}
.pst-seg{display:grid;gap:6px}.pst-seg.three{grid-template-columns:repeat(3,1fr)}.pst-seg.two{grid-template-columns:repeat(2,1fr)}
.pst-opt{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 6px;border:1.5px solid var(--line,#ccc);border-radius:8px;background:none;color:inherit;font:inherit;font-size:12px;font-weight:700;cursor:pointer;text-align:center;line-height:1.2}
.pst-opt .ic{font-size:18px}.pst-opt small{font-weight:400;color:var(--ink-soft,#666);font-size:10.5px}
.pst-opt.on{border-color:var(--accent,#2b7de9);background:color-mix(in srgb,var(--accent,#2b7de9) 12%,transparent);box-shadow:0 0 0 1px var(--accent,#2b7de9)}
.pst-opt:disabled{opacity:.45;cursor:default}
.pst-note{font-size:12px;color:var(--ink-soft,#666);margin:8px 0 0}
.pst-side{flex:1;overflow:auto;padding:6px 14px 14px;font-size:13px}
.pst-side label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:5px 0}.pst-side h4{margin:12px 0 4px;border-bottom:1px solid var(--line,#ccc)}
.pst-right{flex:1;display:flex;flex-direction:column;min-width:0;background:#cfcfcf}.pst-frame{flex:1;border:0;background:#cfcfcf}.pst-frame[hidden]{display:none}
.pst-tabs{display:flex;gap:6px;padding:8px 10px;background:var(--card,#fff);border-bottom:1px solid var(--line,#ccc)}
.pst-parthead{margin:14px 0 2px;font-size:1rem;padding:4px 8px;border-radius:6px;background:color-mix(in srgb,var(--accent,#2b7de9) 12%,transparent)}
[data-theme="tron-legacy"] .pst-box{background:#061520;border:1px solid rgba(0,217,255,.35)}
[data-theme="tron-legacy"] .pst-opt.on{border-color:#00d9ff;background:rgba(0,217,255,.14);box-shadow:0 0 10px rgba(0,217,255,.4)}`;
  const addCss = () => { if (document.getElementById("pst-css")) return; const s = mk("style"); s.id = "pst-css"; s.textContent = CSS; document.head.appendChild(s); };

  function open(quiz, ctx) {
    addCss();
    const st = load();
    // (older choices: quiz / marksheet / omr + named / standard)
    if (!["quizms", "quiz", "ms"].includes(st.what)) { st.ms = st.what === "omr" ? "omr" : "standard"; st.what = st.what === "quiz" ? "quizms" : st.what === "omr" || st.what === "marksheet" ? "ms" : "quizms"; }
    if (!["standard", "omr"].includes(st.ms)) st.ms = "standard";
    if (!["none", "named"].includes(st.names)) st.names = st.names === "named" ? "named" : "none";
    const roster = students();
    const hasOmr = !!window.OMR && !!OMR.mountPrint, hasQP = !!window.QuizPrint && !!QuizPrint.mount;
    const mcCount = (quiz.sections || []).reduce((a, sec) => a + (sec.questions || []).filter((q) => (q.type === "mc" || q.type === "multi") && (q.choices || []).length >= 2).length, 0);
    const ov = mk("div", "pst-ov"), box = mk("div", "pst-box"), bar = mk("div", "pst-bar");
    bar.appendChild(mk("b", "", `🖨 Printing — ${ctx.name || "quiz"}`));
    const btns = mk("div", "pst-btns"), closeB = mk("button", "btn btn-ghost", "Close"); closeB.type = "button";
    bar.appendChild(btns);
    const main = mk("div", "pst-main"), left = mk("div", "pst-left"), choose = mk("div", "pst-choose"), side = mk("div", "pst-side"), right = mk("div", "pst-right");
    left.append(choose, side); main.append(left, right); box.append(bar, main); ov.appendChild(box); document.body.appendChild(ov);
    let parts = []; // what is printed: [{ label, frame, m: { print, destroy } }]

    const seg = (cls, items, value, onPick) => {
      const g = mk("div", `pst-seg ${cls}`);
      items.forEach(([v, ic, label, sub, dis]) => {
        const b = mk("button", `pst-opt${v === value ? " on" : ""}`); b.type = "button"; b.disabled = !!dis;
        b.append(mk("span", "ic", ic), mk("span", "", label)); if (sub) b.appendChild(mk("small", "", sub));
        b.addEventListener("click", () => onPick(v));
        g.appendChild(b);
      });
      return g;
    };
    function draw() {
      store(st);
      parts.forEach((p) => { if (p.m && p.m.destroy) p.m.destroy(); });
      parts = [];
      choose.textContent = ""; side.textContent = ""; right.textContent = ""; btns.textContent = "";
      // 1 · what to print
      choose.appendChild(mk("div", "pst-lab", "1 · What to print"));
      choose.appendChild(seg("three", [
        ["quizms", "📝", "Quiz + marksheet", "questions + answer sheet", !hasQP],
        ["quiz", "📄", "Quiz only", "the questions", !hasQP],
        ["ms", "✏️", "Marksheet only", "an answer sheet", !hasQP],
      ], st.what, (v) => { st.what = v; draw(); }));
      const withMs = st.what !== "quiz";
      const omr = withMs && st.ms === "omr" && hasOmr && mcCount > 0;
      const named = withMs && st.names === "named" && roster.length > 0;
      // 2 · which marksheet
      if (withMs) {
        choose.appendChild(mk("div", "pst-lab", "2 · Marksheet"));
        choose.appendChild(seg("two", [
          ["standard", "✏️", "Standard", "students write or circle"],
          ["omr", "◉", "OMR marksheet", mcCount ? "read by scanning" : "needs multiple-choice questions", !hasOmr || !mcCount],
        ], omr ? "omr" : "standard", (v) => { st.ms = v; draw(); }));
        // 3 · names
        choose.appendChild(mk("div", "pst-lab", "3 · Names"));
        choose.appendChild(seg("two", [
          ["none", "📄", "No names printed", omr ? "students fill in their ID" : "a blank name line"],
          ["named", "👤", "Student names printed", roster.length ? `one per student (${roster.length})` : "no students yet", !roster.length],
        ], named ? "named" : "none", (v) => { st.names = v; draw(); }));
      }
      const note = st.what === "quiz" ? "The questions, with their answer spaces."
        : (st.what === "quizms" ? (omr ? "The questions (no answer spaces), then the OMR marksheets — two printouts: print each with its own button." : "The questions (no answer spaces), followed by the marksheet.") : "")
          + (st.what === "ms" ? "The marksheet alone." : "")
          + (named ? ` One ${omr ? "OMR " : ""}marksheet per student, with their class number, name (its pronunciation beside it) and School ID printed${omr ? " and the ID bubbles filled in" : ""}${st.what === "quizms" && !omr ? "; each student's questions come with their own marksheet" : ""}. The preview shows every sheet that prints.`
            : ` ${omr ? "Students fill in their School ID in the bubbles." : "A blank Name / Class / Date line."} The preview shows one; print as many as you need.`);
      choose.appendChild(mk("p", "pst-note", note));
      // the printouts
      const people = named ? roster.map((s) => ({ n: s.name || "", c: s.classNumber || "", p: s.pronunciation || "", s: s.schoolId || "" })) : [];
      const want = [];
      if (st.what === "quiz") want.push(["Quiz", "qp", { what: "quiz", ms: false, people: [] }]);
      else if (st.what === "quizms" && !omr) want.push(["Quiz + marksheet", "qp", { what: "quiz", ms: true, people }]);
      else if (st.what === "quizms") { want.push(["Quiz", "qp", { what: "quiz", ms: false, booklet: true, people: [] }]); want.push(["OMR marksheets", "omr", { named }]); }
      else if (omr) want.push(["OMR marksheets", "omr", { named }]);
      else want.push(["Marksheet", "qp", { what: "marksheet", people }]);
      const tabs = mk("div", "pst-tabs");
      if (want.length > 1) right.appendChild(tabs);
      want.forEach(([label, kind, extra], i) => {
        let holder = side;
        if (want.length > 1) { side.appendChild(mk("h3", "pst-parthead", label)); holder = mk("div"); side.appendChild(holder); }
        const frame = mk("iframe", "pst-frame"); frame.hidden = i > 0; right.appendChild(frame);
        let m = null;
        try {
          m = kind === "omr" ? OMR.mountPrint(holder, frame, quiz, { quizName: ctx.name, courseName: ctx.courseName, save: ctx.save || (async () => {}) }, extra)
            : QuizPrint.mount(holder, frame, quiz, ctx.name, extra);
        } catch (err) { holder.appendChild(mk("p", "hint", `Couldn't show this: ${err.message}`)); }
        const part = { label, frame, m };
        parts.push(part);
        if (want.length > 1) {
          const t = mk("button", `btn btn-small ${i === 0 ? "btn-primary" : "btn-ghost"}`, `${i + 1} · ${label}`); t.type = "button";
          t.addEventListener("click", () => { parts.forEach((p) => { p.frame.hidden = p !== part; }); [...tabs.children].forEach((x) => { x.className = `btn btn-small ${x === t ? "btn-primary" : "btn-ghost"}`; }); });
          tabs.appendChild(t);
        }
        const pb = mk("button", "btn btn-primary", want.length > 1 ? `Print ${i + 1} · ${label}` : "Print"); pb.type = "button";
        pb.addEventListener("click", async () => {
          if (!part.m || !part.m.print) return;
          pb.disabled = true;
          parts.forEach((p) => { p.frame.hidden = p !== part; });
          try { await part.m.print(); } finally { pb.disabled = false; }
        });
        btns.appendChild(pb);
      });
      btns.appendChild(closeB);
    }
    const close = () => { parts.forEach((p) => { if (p.m && p.m.destroy) p.m.destroy(); }); ov.remove(); document.removeEventListener("keydown", esc, true); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", esc, true);
    closeB.addEventListener("click", close);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    draw();
  }
  window.PrintStudio = { open };
})();
