// ===== Printing editor: one place to print a quiz on paper =====
// window.PrintStudio.open(quiz, ctx) — ctx: { name, courseName, save(): Promise (keeps OMR printings) }
// Opens in its own browser window (or over the page if pop-ups are blocked). On the left, in order:
//   1 what to print — Quiz + marksheet, Quiz only or Marksheet only;
//   2 (with a marksheet) which — Standard (students write or circle) or OMR (read by scanning);
//   3 names — on the quiz pages, and on the marksheet, each: No names printed or Student names printed
//     (names on either part make one set per student; no names: the preview shows one, print as many as you need);
// then every option of the printout in sections that fold (fonts, questions, page, header / footer, cover page in four
// styles that can be edited and saved, instructions and cover messages from a bank of saved texts).
// On the right: the Preview, or the Layout editor — every page in miniature, laid out from the real preview: click a
// block to set its width (full line, 1/2, 1/3, 1/4), start a new page there or keep it with the one before.
// Quiz + OMR marksheet is two printouts (the OMR sheets print at exact size), each with its own tab and Print button.
// Uses QuizPrint.mount (quiz pages and standard marksheets) and OMR.mountPrint (OMR marksheets).
(function () {
  const KEY = "ggo-printstudio";
  const load = () => { try { return Object.assign({ what: "quizms", ms: "standard", namesQ: "none", namesM: "none", view: "preview" }, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { return { what: "quizms", ms: "standard", namesQ: "none", namesM: "none", view: "preview" }; } };
  const store = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const students = () => ((window.RosterModule && RosterModule.students) || []).slice().sort((a, b) => (Number(a.classNumber) || 1e9) - (Number(b.classNumber) || 1e9) || String(a.name).localeCompare(String(b.name)));

  // ---------- the bank: saved instructions, cover messages and covers (printbank.json in the account; this computer if offline)
  const Bank = {
    data: { instructions: [], messages: [], covers: [] }, ready: null,
    load() {
      if (this.ready) return this.ready;
      try { const l = JSON.parse(localStorage.getItem("ggo-printbank") || "null"); if (l) this.data = Object.assign(this.data, l); } catch (e) {}
      this.ready = (async () => {
        try { if (typeof storage !== "undefined" && storage && storage.loadFile) { const d = await storage.loadFile("printbank.json"); if (d && typeof d === "object") ["instructions", "messages", "covers"].forEach((k) => { if (Array.isArray(d[k])) this.data[k] = d[k]; }); } } catch (e) {}
      })();
      return this.ready;
    },
    list(kind) { return (this.data[kind] || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))); },
    async persist() {
      try { localStorage.setItem("ggo-printbank", JSON.stringify(this.data)); } catch (e) {}
      try { if (typeof storage !== "undefined" && storage && storage.saveFile) await storage.saveFile("printbank.json", this.data); } catch (e) {}
    },
    async add(kind, name, text, s) { (this.data[kind] = this.data[kind] || []).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || "Untitled").trim() || "Untitled", text: text || "", s: s || null }); await this.persist(); },
    async remove(kind, id) { this.data[kind] = (this.data[kind] || []).filter((x) => x.id !== id); await this.persist(); },
  };

  const CSS = `
body.pst-win{margin:0;height:100vh;display:flex;flex-direction:column;background:var(--paper,#f4f4f4);color:var(--ink,#111);font-family:var(--font-body,system-ui,sans-serif);overflow:hidden}
body.pst-win::before{display:none!important}
.pst-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}
.pst-box{background:var(--card,#fff);color:var(--ink,#111);display:flex;flex-direction:column;overflow:hidden}
.pst-ov .pst-box{width:min(1340px,97vw);height:94vh;border-radius:10px;box-shadow:0 8px 40px rgba(0,0,0,.5)}
body.pst-win .pst-box{flex:1;min-height:0}
.pst-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line,#ccc)}
.pst-bar b{font-size:1.05rem}.pst-btns{display:flex;gap:8px;flex-wrap:wrap}
.pst-main{flex:1;display:flex;min-height:0}.pst-left{width:370px;display:flex;flex-direction:column;border-right:1px solid var(--line,#ccc);min-height:0;overflow:auto}
.pst-choose{padding:10px 14px;border-bottom:1px solid var(--line,#ccc);font-size:13px}
.pst-lab{font-size:.72rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-soft,#666);margin:10px 0 5px}
.pst-sub{font-size:12px;font-weight:700;margin:6px 0 3px}
.pst-seg{display:grid;gap:6px}.pst-seg.three{grid-template-columns:repeat(3,1fr)}.pst-seg.two{grid-template-columns:repeat(2,1fr)}
.pst-opt{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 6px;border:1.5px solid var(--line,#ccc);border-radius:8px;background:none;color:inherit;font:inherit;font-size:12px;font-weight:700;cursor:pointer;text-align:center;line-height:1.2}
.pst-opt .ic{font-size:17px}.pst-opt small{font-weight:400;color:var(--ink-soft,#666);font-size:10.5px}
.pst-opt.on{border-color:var(--accent,#2b7de9);background:color-mix(in srgb,var(--accent,#2b7de9) 12%,transparent);box-shadow:0 0 0 1px var(--accent,#2b7de9)}
.pst-opt:disabled{opacity:.45;cursor:default}
.pst-note{font-size:12px;color:var(--ink-soft,#666);margin:8px 0 0}
.pst-side{padding:4px 12px 16px;font-size:13px}
.pst-side>label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:5px 0}.pst-side>h4{margin:12px 0 4px;border-bottom:1px solid var(--line,#ccc)}
.pst-parthead{margin:14px 0 2px;font-size:1rem;padding:5px 9px;border-radius:6px;background:color-mix(in srgb,var(--accent,#2b7de9) 14%,transparent)}
.pst-right{flex:1;display:flex;flex-direction:column;min-width:0;background:#cfcfcf}
.pst-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:var(--card,#fff);border-bottom:1px solid var(--line,#ccc)}
.pst-tools .grp{display:flex;gap:4px}.pst-frame{flex:1;border:0;background:#cfcfcf;min-height:0}.pst-frame[hidden],.pst-lay[hidden]{display:none}
.pst-lay{flex:1;overflow:auto;padding:14px;background:#d9dde3;color:#111}
.pst-laytop{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px;font-size:13px}
.pst-pages{display:flex;flex-wrap:wrap;gap:26px 16px;align-items:flex-start;padding-top:18px}
.pst-lay .btn,[data-theme] .pst-lay .btn{background:#fff!important;color:#1f2937!important;border:1px solid #9aa5b1!important;box-shadow:none!important;text-shadow:none!important;font-family:Arial,sans-serif!important;letter-spacing:0!important;text-transform:none!important}
.pst-lay .btn.btn-primary,[data-theme] .pst-lay .btn.btn-primary{background:#2563eb!important;color:#fff!important;border-color:#2563eb!important}
.pst-page{position:relative;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.3);flex:none}
.pst-page .pn{position:absolute;top:-17px;left:0;font:600 11px Arial,sans-serif;color:#333}
.pst-tile{position:absolute;box-sizing:border-box;border:1px solid #8aa;border-radius:3px;background:#eef4fb;font:600 10px/1.15 Arial,sans-serif;color:#234;overflow:hidden;padding:2px 3px;cursor:pointer}
.pst-tile.t-h2{background:#fff1dc;border-color:#d9a253}.pst-tile.t-note{background:#f1e9fb;border-color:#a98bd3}.pst-tile.t-head{background:#eceff3;border-color:#9aa3ad}
.pst-tile.sel{outline:2.5px solid #ff7a00;z-index:2}.pst-tile .mk{position:absolute;right:2px;top:1px;font-size:9px}
.pst-tile.brk{border-top:3px solid #2563eb}
.pst-selbar{position:sticky;bottom:-14px;margin:14px -14px -14px;padding:10px 14px;background:#fff;border-top:1px solid #bbb;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px}
.pst-selbar .on{outline:2px solid #2563eb}.pst-selnames{font-family:"Share Tech Mono",ui-monospace,monospace;font-size:12px;opacity:.85;max-width:40ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* ===== the datapad (as the app's pads, in Tron: Legacy colours) ===== */
body.pst-win{background:radial-gradient(ellipse at top,#0b2233,#02080d 70%);}
body.pst-win .pst-box{margin:10px}
.pst-pad{--pc:#00d9ff;--po:#ff8c1a;--pd:#02080d;--pt:#cfefff;position:relative;background:linear-gradient(rgba(3,16,26,.96),rgba(2,10,16,.97))!important;color:var(--pt)!important;border:1px solid rgba(0,217,255,.5);border-radius:14px;box-shadow:0 0 0 1px rgba(0,217,255,.12),0 0 28px rgba(0,217,255,.22),inset 0 0 40px rgba(0,217,255,.05)}
.pst-pad::before,.pst-pad::after{content:"";position:absolute;width:22px;height:22px;border:2px solid var(--pc);pointer-events:none;z-index:3;filter:drop-shadow(0 0 4px var(--pc))}
.pst-pad::before{top:-2px;left:-2px;border-right:0;border-bottom:0;border-top-left-radius:14px}.pst-pad::after{bottom:-2px;right:-2px;border-left:0;border-top:0;border-bottom-right-radius:14px}
.pst-pad .pst-bar{border-bottom:1px solid rgba(0,217,255,.35);background:linear-gradient(90deg,rgba(0,217,255,.12),transparent 60%)}
.pst-pad .pst-ttl{display:flex;flex-direction:column;gap:2px}
.pst-pad .pst-tag{font:400 10px/1 var(--font-heading,"Orbitron",sans-serif);letter-spacing:.32em;text-transform:uppercase;color:var(--pc);opacity:.85}
.pst-pad .pst-bar b{font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.12em;text-transform:uppercase;color:#e8fdff;text-shadow:0 0 10px rgba(0,217,255,.6);font-size:1.05rem}
.pst-pad .pst-left{background:rgba(2,10,16,.6);border-right:1px solid rgba(0,217,255,.3)}
.pst-pad [data-tag]{position:relative}
.pst-pad .pst-choose,.pst-pad .pst-side{padding-top:24px}
.pst-pad [data-tag]::before{content:attr(data-tag);position:absolute;top:6px;left:12px;font:400 9.5px/1 var(--font-heading,"Orbitron",sans-serif);letter-spacing:.3em;text-transform:uppercase;color:#041018;background:var(--pc);padding:3px 10px 3px 8px;clip-path:polygon(0 0,100% 0,calc(100% - 7px) 100%,0 100%);box-shadow:0 0 8px rgba(0,217,255,.5);z-index:2}
.pst-pad .pst-right[data-tag]::before{top:8px;left:auto;right:12px}
.pst-pad .pst-choose{border-bottom:1px solid rgba(0,217,255,.3);background:linear-gradient(rgba(0,217,255,.05),transparent)}
.pst-pad .pst-lab{color:var(--pc);font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.22em;display:flex;align-items:center;gap:8px}
.pst-pad .pst-lab::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(0,217,255,.6),transparent)}
.pst-pad .pst-sub{color:#9fd8e3;font-family:"Share Tech Mono",ui-monospace,monospace;font-weight:400;letter-spacing:.04em}
.pst-pad .pst-note{color:#8fbfcc;font-family:"Share Tech Mono",ui-monospace,monospace;font-size:11.5px;border-left:2px solid rgba(0,217,255,.5);padding-left:8px}
.pst-pad .pst-opt{background:rgba(0,217,255,.04);border-color:rgba(0,217,255,.3);color:#d6f6ff;border-radius:4px}
.pst-pad .pst-opt small{color:#7fb2c0}
.pst-pad .pst-opt:hover:not(:disabled){border-color:rgba(0,217,255,.7);background:rgba(0,217,255,.1)}
.pst-pad .pst-opt.on{border-color:var(--pc);background:rgba(0,217,255,.16);box-shadow:0 0 12px rgba(0,217,255,.45),inset 0 0 10px rgba(0,217,255,.15);color:#fff}
.pst-pad .qp-grp{background:rgba(0,217,255,.035);border:1px solid rgba(0,217,255,.25);border-left:3px solid var(--pc);border-radius:4px}
.pst-pad .qp-grp>summary{background:rgba(0,217,255,.08);color:var(--pc);font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.2em;text-transform:uppercase;font-size:11px}
.pst-pad .qp-row{border-bottom-color:rgba(0,217,255,.14);color:#cfefff}
.pst-pad .qp-hint{color:#7fb2c0}
.pst-pad .pst-parthead{background:rgba(255,140,26,.14);color:#ffd2a3;border-left:3px solid var(--po);border-radius:3px;font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.14em;text-transform:uppercase;font-size:.85rem}
.pst-pad .pst-right{background:#02080d}
.pst-pad .pst-tools{background:rgba(0,217,255,.06);border-bottom:1px solid rgba(0,217,255,.3);padding-right:110px}
.pst-pad .pst-frame{background:#0a1a24}
.pst-pad .pst-foot{display:flex;justify-content:space-between;gap:12px;padding:6px 18px;border-top:1px solid rgba(0,217,255,.3);font:400 10px/1.4 var(--font-heading,"Orbitron",sans-serif);letter-spacing:.24em;text-transform:uppercase;color:var(--pc);background:linear-gradient(90deg,transparent,rgba(0,217,255,.07),transparent)}
/* ===== the layout editor, Tron: Legacy ===== */
.pst-pad .pst-lay{background:#02080d;background-image:linear-gradient(rgba(0,217,255,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(0,217,255,.07) 1px,transparent 1px);background-size:24px 24px;color:#cfefff}
.pst-pad .pst-laytop{color:#cfefff;font-family:"Share Tech Mono",ui-monospace,monospace}
.pst-pad .pst-laytop b{color:var(--pc);font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.16em;text-transform:uppercase;font-size:11px}
.pst-pad .pst-page{background:rgba(170,225,255,.07);border:1px solid rgba(0,217,255,.55);border-radius:3px;box-shadow:0 0 14px rgba(0,217,255,.25),inset 0 0 18px rgba(0,217,255,.06)}
.pst-pad .pst-page .pn{color:var(--pc);font:400 10px/1 var(--font-heading,"Orbitron",sans-serif);letter-spacing:.2em;text-transform:uppercase;text-shadow:0 0 6px rgba(0,217,255,.6)}
.pst-pad .pst-tile{--tc:#00d9ff;background:color-mix(in srgb,var(--tc) 24%,rgba(220,240,255,.14));backdrop-filter:blur(1px);border:1px solid var(--tc);color:var(--tc);border-radius:2px;box-shadow:0 0 6px color-mix(in srgb,var(--tc) 45%,transparent),inset 0 0 6px color-mix(in srgb,var(--tc) 18%,transparent);font-family:"Share Tech Mono",ui-monospace,monospace;font-weight:400;text-shadow:0 0 4px color-mix(in srgb,var(--tc) 60%,transparent)}
.pst-pad .pst-tile.t-h2{--tc:#ffb347}.pst-pad .pst-tile.t-note{--tc:#c792ff}.pst-pad .pst-tile.t-head{--tc:#9fd8e3}
.pst-pad .pst-tile.sel{background:color-mix(in srgb,#ff8c1a 26%,rgba(255,236,220,.16))}
.pst-pad .pst-tile:hover{background:color-mix(in srgb,var(--tc) 34%,rgba(220,240,255,.18));box-shadow:0 0 12px var(--tc),inset 0 0 8px color-mix(in srgb,var(--tc) 30%,transparent)}
.pst-pad .pst-tile.sel:hover{background:color-mix(in srgb,#ff8c1a 34%,rgba(255,236,220,.2))}
.pst-pad .pst-tile.sel{outline:none;border-color:var(--po);color:#ffd2a3;box-shadow:0 0 0 1px var(--po),0 0 16px var(--po),inset 0 0 10px rgba(255,140,26,.3)}
.pst-pad .pst-tile.brk{border-top:3px solid #ff5fd2;box-shadow:0 -4px 10px rgba(255,95,210,.55),0 0 6px color-mix(in srgb,var(--tc) 45%,transparent)}
.pst-pad .pst-selbar{background:rgba(120,200,240,.10);backdrop-filter:blur(3px);border-top:1px solid var(--pc);box-shadow:0 -6px 20px rgba(0,217,255,.18);color:#cfefff}
.pst-pad .pst-selbar b{color:var(--po);font-family:var(--font-heading,"Orbitron",sans-serif);font-weight:400;letter-spacing:.12em;text-transform:uppercase;text-shadow:0 0 6px rgba(255,140,26,.6)}
.pst-pad .pst-lay .btn,[data-theme] .pst-pad .pst-lay .btn{background:rgba(0,217,255,.06)!important;color:#9fe9ff!important;border:1px solid rgba(0,217,255,.45)!important;border-radius:2px!important;font-family:"Share Tech Mono",ui-monospace,monospace!important;box-shadow:none!important}
.pst-pad .pst-lay .btn:hover,[data-theme] .pst-pad .pst-lay .btn:hover{background:rgba(0,217,255,.16)!important;color:#fff!important}
.pst-pad .pst-lay .btn.btn-primary,[data-theme] .pst-pad .pst-lay .btn.btn-primary{background:var(--pc)!important;color:#041018!important;border-color:var(--pc)!important;box-shadow:0 0 10px rgba(0,217,255,.6)!important}
[data-theme="tron-legacy"] .pst-opt.on{border-color:#00d9ff;background:rgba(0,217,255,.14);box-shadow:0 0 10px rgba(0,217,255,.4)}
[data-theme="tron-legacy"] .pst-tools{background:#071b2a}`;

  function open(quiz, ctx) {
    Bank.load();
    // its own window (the browser may block it: then over this page)
    let win = null;
    try { win = window.open("", "ggo-print-studio", `width=${Math.min(1500, screen.availWidth - 40)},height=${Math.min(980, screen.availHeight - 40)},resizable=yes,scrollbars=yes`); } catch (e) { win = null; }
    let doc, root, closeWin;
    if (win && win.document) {
      doc = win.document;
      doc.open(); doc.write('<!doctype html><html><head><meta charset="utf-8"><title>Printing</title></head><body class="pst-win"></body></html>'); doc.close();
      document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const n = doc.createElement("link"); n.rel = "stylesheet"; n.href = l.href; doc.head.appendChild(n); });
      ["data-theme", "data-textsize"].forEach((a) => { const v = document.documentElement.getAttribute(a); if (v) doc.documentElement.setAttribute(a, v); });
      root = doc.body; closeWin = () => win.close();
    } else {
      win = window; doc = document;
      const ov = doc.createElement("div"); ov.className = "pst-ov"; doc.body.appendChild(ov);
      root = ov; closeWin = () => ov.remove();
    }
    if (!doc.getElementById("pst-css")) { const s = doc.createElement("style"); s.id = "pst-css"; s.textContent = CSS; doc.head.appendChild(s); }
    doc.title = `Printing — ${ctx.name || "quiz"}`;
    const mk = (t, c, x) => { const e = doc.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; };
    const st = load();
    if (!["quizms", "quiz", "ms"].includes(st.what)) st.what = "quizms";
    if (!["standard", "omr"].includes(st.ms)) st.ms = "standard";
    ["namesQ", "namesM"].forEach((k) => { if (!["none", "named"].includes(st[k])) st[k] = "none"; });
    const roster = students();
    const hasOmr = !!window.OMR && !!OMR.mountPrint, hasQP = !!window.QuizPrint && !!QuizPrint.mount;
    const mcCount = (quiz.sections || []).reduce((a, sec) => a + (sec.questions || []).filter((q) => (q.type === "mc" || q.type === "multi") && (q.choices || []).length >= 2).length, 0);

    const box = mk("div", "pst-box pst-pad"), bar = mk("div", "pst-bar");
    const ttl = mk("div", "pst-ttl"); ttl.append(mk("span", "pst-tag", "Print · Datapad"), mk("b", "", `🖨 ${ctx.name || "quiz"}`));
    bar.appendChild(ttl);
    const btns = mk("div", "pst-btns"); bar.appendChild(btns);
    const main = mk("div", "pst-main"), left = mk("div", "pst-left"), choose = mk("div", "pst-choose"), side = mk("div", "pst-side"), right = mk("div", "pst-right");
    choose.dataset.tag = "Command"; side.dataset.tag = "Controls"; right.dataset.tag = "Screen";
    const foot = mk("div", "pst-foot"), footL = mk("span", "", "Link"), footM = mk("span", "", ""), footR = mk("span", "", "");
    foot.append(footL, footM, footR);
    left.append(choose, side); main.append(left, right); box.append(bar, main, foot); root.appendChild(box);
    const setFoot = () => {
      const p = parts[shown];
      const what = { quizms: "Quiz + marksheet", quiz: "Quiz only", ms: "Marksheet only" }[st.what];
      footM.textContent = [what, st.what !== "quiz" ? (st.ms === "omr" ? "OMR marksheet" : "Standard marksheet") : "", p && parts.length > 1 ? p.label : ""].filter(Boolean).join(" · ");
      footR.textContent = p && p.pages ? `${p.pages.length} page${p.pages.length === 1 ? "" : "s"}${parts.length > 1 ? ` · printout ${shown + 1} of ${parts.length}` : ""}` : parts.length > 1 ? `printout ${shown + 1} of ${parts.length}` : "";
    };
    let parts = [], shown = 0;
    const sel = new Set(); // the blocks picked in the layout editor (Shift- or ⌘/Ctrl-click adds or removes one)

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
    const names2 = (key, sub, omrNote) => seg("two", [
      ["none", "📄", "No names printed", omrNote || "a blank name line"],
      ["named", "👤", "Student names printed", roster.length ? `one per student (${roster.length})` : "no students yet", !roster.length],
    ], roster.length && st[key] === "named" ? "named" : "none", (v) => { st[key] = v; draw(); });

    function draw() {
      store(st);
      parts.forEach((p) => { if (p.m && p.m.destroy) p.m.destroy(); });
      parts = []; shown = 0;
      choose.textContent = ""; side.textContent = ""; right.textContent = ""; btns.textContent = "";
      // 1 · what to print
      choose.appendChild(mk("div", "pst-lab", "1 · What to print"));
      choose.appendChild(seg("three", [
        ["quizms", "📝", "Quiz + marksheet", "questions + answer sheet", !hasQP],
        ["quiz", "📄", "Quiz only", "the questions", !hasQP],
        ["ms", "✏️", "Marksheet only", "an answer sheet", !hasQP],
      ], st.what, (v) => { st.what = v; draw(); }));
      const withQ = st.what !== "ms", withMs = st.what !== "quiz";
      const omr = withMs && st.ms === "omr" && hasOmr && mcCount > 0;
      // 2 · which marksheet
      if (withMs) {
        choose.appendChild(mk("div", "pst-lab", "2 · Marksheet"));
        choose.appendChild(seg("two", [
          ["standard", "✏️", "Standard", "students write or circle"],
          ["omr", "◉", "OMR marksheet", mcCount ? "read by scanning" : "needs multiple-choice questions", !hasOmr || !mcCount],
        ], omr ? "omr" : "standard", (v) => { st.ms = v; draw(); }));
      }
      // 3 · names: on the quiz pages, on the marksheet
      choose.appendChild(mk("div", "pst-lab", `${withMs ? "3" : "2"} · Names`));
      if (withQ) { choose.appendChild(mk("div", "pst-sub", "On the quiz pages")); choose.appendChild(names2("namesQ")); }
      if (withMs) { choose.appendChild(mk("div", "pst-sub", "On the marksheet")); choose.appendChild(names2("namesM", "", omr ? "students fill in their ID" : "")); }
      const nQ = withQ && st.namesQ === "named" && roster.length > 0, nM = withMs && st.namesM === "named" && roster.length > 0;
      const bits = [];
      if (st.what === "quiz") bits.push("The questions, with their answer spaces.");
      if (st.what === "quizms") bits.push(omr ? "The questions (no answer spaces), and OMR marksheets — two printouts, each with its own Print button." : "The questions (no answer spaces), then the marksheet.");
      if (st.what === "ms") bits.push("The marksheet alone.");
      if (nQ || nM) bits.push(`Names (class number, name with its pronunciation, School ID) on ${nQ && nM ? "the quiz pages and the marksheet" : nQ ? "the quiz pages" : "the marksheet"}${omr && nM ? ", with the OMR ID bubbles filled in" : ""}: one ${!omr && withQ && withMs ? "set" : "copy"} per student — the preview shows every page that prints.`);
      else bits.push("No names: the preview shows one; print as many as you need.");
      choose.appendChild(mk("p", "pst-note", bits.join(" ")));
      // the printouts
      const people = roster.map((s) => ({ n: s.name || "", c: s.classNumber || "", p: s.pronunciation || "", s: s.schoolId || "" }));
      const want = [];
      const common = { win, bank: Bank };
      if (st.what === "quiz") want.push(["Quiz", "qp", { what: "quiz", ms: false, people: nQ ? people : [], namesQ: true }]);
      else if (st.what === "quizms" && !omr) want.push(["Quiz + marksheet", "qp", { what: "quiz", ms: true, people: nQ || nM ? people : [], namesQ: nQ, namesM: nM }]);
      else if (st.what === "quizms") { want.push(["Quiz", "qp", { what: "quiz", ms: false, booklet: true, people: nQ ? people : [], namesQ: true }]); want.push(["OMR marksheets", "omr", { named: nM }]); }
      else if (omr) want.push(["OMR marksheets", "omr", { named: nM }]);
      else want.push(["Marksheet", "qp", { what: "marksheet", people: nM ? people : [], namesM: true }]);
      // the right side: which printout, Preview or Layout editor
      const tools = mk("div", "pst-tools"); right.appendChild(tools);
      const tabs = mk("div", "grp"), views = mk("div", "grp");
      if (want.length > 1) tools.appendChild(tabs);
      tools.appendChild(views);
      const lay = mk("div", "pst-lay");
      want.forEach(([label, kind, extra], i) => {
        let holder = side;
        if (want.length > 1) { side.appendChild(mk("h3", "pst-parthead", `${i + 1} · ${label}`)); holder = mk("div"); side.appendChild(holder); }
        const frame = mk("iframe", "pst-frame"); frame.hidden = i > 0; right.appendChild(frame);
        const part = { label, kind, frame, m: null, pages: null, cols: 1, layout: kind === "qp" && extra.what === "quiz" };
        const ex = Object.assign({}, common, extra, { onLayout: (pages, cols) => { part.pages = pages; part.cols = cols; setFoot(); if (st.view === "layout" && parts[shown] === part) drawLayout(); } });
        try {
          part.m = kind === "omr" ? OMR.mountPrint(holder, frame, quiz, { quizName: ctx.name, courseName: ctx.courseName, save: ctx.save || (async () => {}) }, extra)
            : QuizPrint.mount(holder, frame, quiz, ctx.name, ex);
        } catch (err) { holder.appendChild(mk("p", "hint", `Couldn't show this: ${err.message}`)); }
        parts.push(part);
        if (want.length > 1) {
          const t = mk("button", `btn btn-small ${i === 0 ? "btn-primary" : "btn-ghost"}`, `${i + 1} · ${label}`); t.type = "button";
          t.addEventListener("click", () => { shown = i; [...tabs.children].forEach((x, j) => { x.className = `btn btn-small ${j === i ? "btn-primary" : "btn-ghost"}`; }); showView(); });
          tabs.appendChild(t);
        }
        const pb = mk("button", "btn btn-primary", want.length > 1 ? `Print ${i + 1} · ${label}` : "Print"); pb.type = "button";
        pb.addEventListener("click", async () => {
          if (!part.m || !part.m.print) return;
          pb.disabled = true;
          const was = st.view; st.view = "preview"; shown = i; showView();
          try { await part.m.print(); } finally { pb.disabled = false; st.view = was; showView(); }
        });
        btns.appendChild(pb);
      });
      right.appendChild(lay);
      const close = mk("button", "btn btn-ghost", "Close"); close.type = "button"; close.addEventListener("click", closeAll); btns.appendChild(close);
      const vb = (v, label) => { const b = mk("button", `btn btn-small ${st.view === v ? "btn-primary" : "btn-ghost"}`, label); b.type = "button"; b.addEventListener("click", () => { st.view = v; store(st); [...views.children].forEach((x) => { x.className = `btn btn-small ${x === b ? "btn-primary" : "btn-ghost"}`; }); showView(); }); return b; };
      views.append(vb("preview", "👁 Preview"), vb("layout", "▦ Layout editor"));
      function showView() {
        setFoot();
        const p = parts[shown], L = st.view === "layout" && p && p.layout;
        parts.forEach((x, j) => { x.frame.hidden = j !== shown || !!L; });
        lay.hidden = !L;
        if (st.view === "layout" && p && !p.layout) { lay.hidden = false; lay.textContent = ""; lay.appendChild(mk("p", "", p.kind === "omr" ? "OMR marksheets have a fixed layout (it is how they are read)." : "The layout editor arranges the quiz pages; this printout is a marksheet — set its columns on the left.")); return; }
        if (L) drawLayout();
      }
      // ----- the layout editor: every page in miniature, from the real preview
      function drawLayout() {
        const p = parts[shown]; if (!p) return;
        lay.textContent = "";
        const top = mk("div", "pst-laytop");
        top.appendChild(mk("b", "", "Question width:"));
        [[1, "Full line"], [2, "1/2"], [3, "1/3"], [4, "1/4"]].forEach(([n, t]) => { const b = mk("button", `btn btn-small ${p.cols === n ? "btn-primary" : "btn-ghost"}`, t); b.type = "button"; b.addEventListener("click", () => p.m.setDefaultWidth(n)); top.appendChild(b); });
        const allQ = mk("button", "btn btn-small btn-ghost", "Select all questions"); allQ.type = "button";
        allQ.addEventListener("click", () => { sel.clear(); (p.pages || []).forEach((bl) => bl.forEach((b) => { if (b.t === "q") sel.add(b.k); })); drawLayout(); });
        const none = mk("button", "btn btn-small btn-ghost", "Clear selection"); none.type = "button"; none.addEventListener("click", () => { sel.clear(); drawLayout(); });
        top.append(allQ, none);
        top.appendChild(mk("span", "", "  ·  Click a block to change it; hold Shift or ⌘ / Ctrl to pick several and change them together."));
        lay.appendChild(top);
        if (!p.pages) { lay.appendChild(mk("p", "", "Laying out the pages…")); return; }
        const o = p.m.opts || {}, PS = { A4: [210, 297], Letter: [215.9, 279.4], B5: [176, 250] }[o.pageSize] || [210, 297];
        const land = o.orientation === "landscape", W = (land ? PS[1] : PS[0]) - 2 * (o.margin || 18), H = (land ? PS[0] : PS[1]) - 2 * (o.margin || 18);
        const pw = 190, ph = Math.round(pw * H / W);
        const wrap = mk("div", "pst-pages");
        const picked = [];
        p.pages.forEach((blocks, pi) => {
          const pg = mk("div", "pst-page"); pg.style.width = `${pw}px`; pg.style.height = `${ph}px`;
          pg.appendChild(mk("span", "pn", `Page ${pi + 1}`));
          blocks.forEach((b) => {
            const t = mk("div", `pst-tile t-${b.t}${sel.has(b.k) ? " sel" : ""}${b.brk ? " brk" : ""}`, b.l || b.t);
            Object.assign(t.style, { left: `${b.x * pw}px`, top: `${b.y * ph}px`, width: `${Math.max(6, b.ww * pw - 1)}px`, height: `${Math.max(6, b.hh * ph - 1)}px` });
            if (b.glue) t.appendChild(mk("span", "mk", "🔗"));
            t.title = `${b.l || b.t} — width: ${b.w === 1 ? "full line" : `1/${b.w}`}${b.brk ? " · starts a new page" : ""}${b.glue ? " · kept with the one before" : ""}`;
            t.addEventListener("click", (e) => {
              if (e.shiftKey || e.metaKey || e.ctrlKey) { if (sel.has(b.k)) sel.delete(b.k); else sel.add(b.k); } // add / remove one
              else if (sel.size === 1 && sel.has(b.k)) sel.clear(); else { sel.clear(); sel.add(b.k); }
              drawLayout();
            });
            if (sel.has(b.k)) picked.push({ b, page: pi + 1 });
            pg.appendChild(t);
          });
          wrap.appendChild(pg);
        });
        lay.appendChild(wrap);
        if (picked.length) {
          const sb = mk("div", "pst-selbar"), keys = picked.map((x) => x.b.k), one = picked.length === 1 ? picked[0] : null;
          sb.appendChild(mk("b", "", one ? `${one.b.l || one.b.t} · page ${one.page}` : `${picked.length} selected`));
          if (!one) sb.appendChild(mk("span", "pst-selnames", picked.map((x) => x.b.l || x.b.t).join(", ")));
          sb.appendChild(mk("span", "", "Width:"));
          const wids = ((p.m.opts || {}).wid || {}), ownOf = (k) => wids[k];
          [["auto", "As the rest"], [1, "Full"], [2, "1/2"], [3, "1/3"], [4, "1/4"]].forEach(([w, t]) => {
            const on = keys.every((k) => (ownOf(k) ? Number(ownOf(k)) === w : w === "auto")); // all the picked ones have it
            const x = mk("button", `btn btn-small ${on ? "btn-primary" : "btn-ghost"}`, t); x.type = "button";
            x.addEventListener("click", () => p.m.apply({ k: keys, a: "wid", w })); sb.appendChild(x);
          });
          const allBrk = picked.every((x) => x.b.brk), allGlue = picked.every((x) => x.b.glue);
          const br = mk("button", `btn btn-small ${allBrk ? "btn-primary" : "btn-ghost"}`, one ? "⤓ New page here" : "⤓ New page before each"); br.type = "button"; br.addEventListener("click", () => p.m.apply({ k: keys, a: "brk", on: !allBrk }));
          const gl = mk("button", `btn btn-small ${allGlue ? "btn-primary" : "btn-ghost"}`, "🔗 Keep with the one before"); gl.type = "button"; gl.addEventListener("click", () => p.m.apply({ k: keys, a: "glue", on: !allGlue }));
          const rs = mk("button", "btn btn-small btn-ghost", "Reset"); rs.type = "button"; rs.addEventListener("click", () => p.m.apply({ k: keys, a: "reset" }));
          sb.append(br, gl, rs);
          lay.appendChild(sb);
        }
      }
      showView();
    }
    function closeAll() { parts.forEach((p) => { if (p.m && p.m.destroy) p.m.destroy(); }); parts = []; closeWin(); }
    if (win !== window) { win.addEventListener("pagehide", () => { parts.forEach((p) => { if (p.m && p.m.destroy) p.m.destroy(); }); }); win.focus(); }
    else { const esc = (e) => { if (e.key === "Escape" && root.isConnected) { e.stopPropagation(); closeAll(); document.removeEventListener("keydown", esc, true); } }; document.addEventListener("keydown", esc, true); }
    draw();
  }
  window.PrintStudio = { open, Bank };
})();
