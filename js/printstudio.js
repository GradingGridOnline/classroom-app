// ===== Printing editor: one place to print a quiz on paper =====
// window.PrintStudio.open(quiz, ctx) — ctx: { name, courseName, save(): Promise (keeps OMR printings), what? }
// On the left: WHAT to print — the Quiz (the questions), a Mark sheet (an answer sheet students write on) or an OMR mark
// sheet (read by scanning) — and WHO it's for: each student (names printed; on OMR sheets the School ID bubbles come
// filled in) or standard sheets (a blank name line; on OMR sheets, School ID bubbles for students to fill in).
// Below that, every option of the chosen printout (fonts, spacing, columns, page breaks, cover page…), with the preview on the right.
// Uses QuizPrint.mount (quiz and mark sheet) and OMR.mountPrint (OMR mark sheets). The last choices are remembered.
(function () {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
  const KEY = "ggo-printstudio";
  const load = () => { try { return Object.assign({ what: "quiz", names: "standard" }, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return { what: "quiz", names: "standard" }; } };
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
.pst-frame{flex:1;border:0;background:#cfcfcf}
[data-theme="tron-legacy"] .pst-box{background:#061520;border:1px solid rgba(0,217,255,.35)}
[data-theme="tron-legacy"] .pst-opt.on{border-color:#00d9ff;background:rgba(0,217,255,.14);box-shadow:0 0 10px rgba(0,217,255,.4)}`;
  const addCss = () => { if (document.getElementById("pst-css")) return; const s = mk("style"); s.id = "pst-css"; s.textContent = CSS; document.head.appendChild(s); };

  function open(quiz, ctx) {
    addCss();
    const st = load();
    if (ctx.what) st.what = ctx.what;
    const roster = students();
    const hasOmr = !!window.OMR && !!OMR.mountPrint, hasQP = !!window.QuizPrint && !!QuizPrint.mount;
    const ov = mk("div", "pst-ov"), box = mk("div", "pst-box"), bar = mk("div", "pst-bar");
    bar.appendChild(mk("b", "", `🖨 Printing — ${ctx.name || "quiz"}`));
    const btns = mk("div", "pst-btns"), printB = mk("button", "btn btn-primary", "Print"), closeB = mk("button", "btn btn-ghost", "Close");
    printB.type = closeB.type = "button"; btns.append(printB, closeB); bar.appendChild(btns);
    const main = mk("div", "pst-main"), left = mk("div", "pst-left"), choose = mk("div", "pst-choose"), side = mk("div", "pst-side");
    let frame = mk("iframe", "pst-frame");
    left.append(choose, side); main.append(left, frame); box.append(bar, main); ov.appendChild(box); document.body.appendChild(ov);
    let cur = null; // the mounted printout: { print, destroy? }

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
      if (cur && cur.destroy) cur.destroy();
      cur = null;
      choose.textContent = ""; side.textContent = "";
      const fresh = mk("iframe", "pst-frame"); frame.replaceWith(fresh); frame = fresh; // (a new preview each time)
      choose.appendChild(mk("div", "pst-lab", "What to print"));
      choose.appendChild(seg("three", [
        ["quiz", "📝", "Quiz + marksheet", "questions + answer sheet", !hasQP],
        ["marksheet", "✏️", "Marksheet only", "an answer sheet", !hasQP],
        ["omr", "◉", "OMR mark sheet", "read by scanning", !hasOmr],
      ], st.what, (v) => { st.what = v; draw(); }));
      choose.appendChild(mk("div", "pst-lab", "Sheets"));
      choose.appendChild(seg("two", [
        ["named", "👤", "Names printed", roster.length ? `one per student (${roster.length})` : "no students yet", !roster.length],
        ["standard", "📄", "Standard", st.what === "omr" ? "students fill in their ID" : "a blank name line"],
      ], roster.length ? st.names : "standard", (v) => { st.names = v; draw(); }));
      const named = st.names === "named" && roster.length > 0;
      const note = {
        quiz: named ? "For each student: the questions and a mark sheet, with their class number, name (with its pronunciation) and School ID printed on them. (Untick “Mark sheet after the questions” for the questions alone, with answer spaces.)" : "The questions, then a mark sheet to answer on, each with a Name / Class / Date line. (Untick “Mark sheet after the questions” for the questions alone, with answer spaces.)",
        marksheet: named ? "One answer sheet per student with their class number, name (with its pronunciation) and School ID printed. Multiple-choice questions get bubbles to circle; others a line or a box to write in." : "An answer sheet to write on: bubbles to circle for multiple-choice questions, a line or a box for the others.",
        omr: named ? "One sheet per student: class number, name (with its pronunciation) and School ID printed and the ID bubbles already filled in, so only the answers are marked. Read them with “Add OMR Marksheet” in QR Forms / Student Answers." : "Standard sheets: each student fills in their School ID in the bubbles, then the answers. Read them with “Add OMR Marksheet” in QR Forms / Student Answers.",
      }[st.what];
      choose.appendChild(mk("p", "pst-note", note));
      const people = named ? roster.map((s) => ({ n: s.name || "", c: s.classNumber || "", p: s.pronunciation || "", s: s.schoolId || "" })) : [];
      try {
        if (st.what === "omr") cur = OMR.mountPrint(side, frame, quiz, { quizName: ctx.name, courseName: ctx.courseName, save: ctx.save || (async () => {}) }, { named });
        else cur = QuizPrint.mount(side, frame, quiz, ctx.name, { what: st.what, people });
      } catch (err) { side.appendChild(mk("p", "hint", `Couldn't show this: ${err.message}`)); }
    }
    const close = () => { if (cur && cur.destroy) cur.destroy(); ov.remove(); document.removeEventListener("keydown", esc, true); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", esc, true);
    closeB.addEventListener("click", close);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    printB.addEventListener("click", async () => { if (cur && cur.print) { printB.disabled = true; try { await cur.print(); } finally { printB.disabled = false; } } });
    draw();
  }
  window.PrintStudio = { open };
})();
