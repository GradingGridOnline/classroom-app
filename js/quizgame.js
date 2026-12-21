// ===== Quiz game: a live quiz on students' phones, run from the big screen =====
// Started from Class Material → Quizzes → Quiz information → "▶ Quiz game". Uses the quiz's multiple-choice and
// multiple-select questions. Students open game.html (QR code / code on the screen), log in with their School ID,
// pick a nickname (and group), and answer on their phones; the screen shows the question, then who got it right,
// the points, a leaderboard, and a podium at the end. The server (sql/quiz-game.sql) keeps the answer key, times
// the answers and adds the points. Afterwards "Save answers to Results" adds everyone's answers to the quiz as a
// form, like a QR form's responses (not counted toward scores until you tick it).
(function () {
  const COLORS = ["#e5533d", "#2f7fd1", "#d99a12", "#2e9e5b", "#8a4fc4", "#d94f8f", "#169c9c", "#6b7280"];
  const LETTER = (i) => String.fromCharCode(65 + i);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const btn = (label, fn, cls, title) => { const b = mk("button", cls || "qg-btn", label); b.type = "button"; if (title) b.title = title; b.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return b; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const client = () => { if (typeof storage === "undefined" || !storage || !storage.client) throw new Error("Sign in first."); return storage.client; };
  const SETUP_HELP = "Supabase needs the quiz game setup. Open Supabase → SQL Editor, paste the file sql/quiz-game.sql from the app's code, and press Run. Then try again.";
  const explain = (e) => { const t = `${(e && e.code) || ""} ${(e && e.message) || e}`; return /42P01|42883|PGRST20[25]|schema cache|does not exist|Could not find/i.test(t) ? new Error(SETUP_HELP) : new Error((e && e.message) || String(e)); };
  const multiSet = (v) => [...new Set(String(Array.isArray(v) ? v.join(",") : v == null ? "" : v).split(",").filter((x) => x !== "").map(Number).filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b);
  const plain = (html) => { const d = document.createElement("div"); d.innerHTML = String(html || ""); return (d.textContent || "").replace(/\s+/g, " ").trim(); };
  const joinUrl = (code) => new URL(`game.html?g=${encodeURIComponent(code)}`, location.href).href;

  /** The quiz's questions a game can use (multiple choice / multiple select with at least 2 choices), each with its
   *  instruction group (.grp): an Instructions note starts a group for the questions after it (a Paragraph joins it);
   *  a new section starts a new group too. groups: [{ title, html }] (html: the instructions, "" if none). */
  function usable(quiz) {
    const out = [], groups = []; let skipped = 0;
    const noteHtml = (n) => (n.rich ? n.rich : esc(n.text || "").replace(/\n/g, "<br>"));
    (quiz.sections || []).forEach((s) => {
      let g = -1, hasQ = false;
      const newGroup = () => { groups.push({ title: s.title || "", html: "" }); g = groups.length - 1; hasQ = false; };
      newGroup();
      const items = window.QuizRich && QuizRich.flow ? QuizRich.flow(s) : (s.questions || []).map((q) => ({ q }));
      items.forEach((x) => {
        if (x.note) {
          if (x.note.hide || !["instructions", "passage", "picture"].includes(x.note.kind)) return;
          if (hasQ && x.note.kind !== "picture") newGroup(); // Instructions (or a Paragraph) after questions: the questions after it are a new group
          if (x.note.kind === "picture" ? x.note.pic : String(x.note.text || "").trim() || x.note.rich) groups[g].html += `<div class="qg-note qg-note-${x.note.kind}">${x.note.kind === "picture" ? QuizRich.show(x.note) : noteHtml(x.note)}</div>`;
          return;
        }
        hasQ = true;
        add(x.q, g);
      });
    });
    function add(q, grp) {
      const ok = (q.type === "mc" || q.type === "multi") && (q.choices || []).length >= 2; // choices may be just letters (the question is on a slide / paper)
      if (!ok) { skipped++; return; }
      let html = ""; try { html = window.QuizRich && QuizRich.show ? QuizRich.show(q) : esc(q.text); } catch (e) { html = esc(q.text); } // every kind of quiz shows its question text (Answer Collection too)
      out.push({ q, qid: q.id, type: q.type, html, text: plain(html), choices: q.choices.map((c) => plain(c)), key: q.type === "multi" ? multiSet(q.correctSet) : [Number(q.correct) || 0], grp });
    }
    return { list: out, skipped, groups };
  }
  const people = () => (window.RosterModule ? RosterModule.students : []).filter((s) => String(s.schoolId || "").trim()).map((s) => ({ sid: String(s.schoolId).trim(), name: s.name || "" }));

  // ---------- setup ----------
  const DEFAULTS = { time: 20, scoring: "speed", points: 1000, names: "nick", teamCount: 0, teamNames: "", teamScore: "avg", showText: true, shuffle: false, groupKeep: true, groupIntro: true };
  const loadOpts = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("ggo-game-opts") || "{}") }; } catch (e) { return { ...DEFAULTS }; } };
  const saveOpts = (o) => { try { localStorage.setItem("ggo-game-opts", JSON.stringify(o)); } catch (e) {} };
  const teamList = (o) => { if (!o.teamCount) return []; const typed = String(o.teamNames || "").split(",").map((x) => x.trim()).filter(Boolean); return Array.from({ length: o.teamCount }, (_, i) => typed[i] || `Group ${i + 1}`); };

  /** A small message box (alerts can be blocked by the browser). */
  function notice(title, text) {
    document.getElementById("qg-setup")?.remove();
    const ov = mk("div"); ov.id = "qg-setup"; const win = mk("div", "qg-win"); ov.appendChild(win);
    win.append(mk("h2", "", title), mk("p", "", text));
    const foot = mk("div", "qg-foot"); foot.appendChild(btn("OK", () => ov.remove(), "qg-btn qg-primary")); win.appendChild(foot);
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
  }
  /** A quiz in this course (its answers can be saved to the quiz's Results afterwards). */
  /** The quiz's own game settings (Quiz game settings window): { play, style }, from the Library. */
  async function settingsOf(libId) {
    try { const core = window.QTSBank && QTSBank.core; if (!core || !libId) return {}; await core.libLoad(); const it = core.itemById(libId); return (it && it.gameSettings) || {}; } catch (e) { return {}; }
  }
  async function open(toolId, testId) {
    try {
      const test = ScoringModule.findTest(toolId, testId);
      openSetup({ quiz: ScoringModule.quizOf(toolId, testId), title: test.name, toolId, testId, libId: test.libId || null, gs: await settingsOf(test.libId) });
    } catch (e) { console.error(e); notice("Couldn't start the quiz game", e.message || String(e)); }
  }
  /** A quiz from the Library (a Quiz Game, or any quiz not used in this course): played with this course's students; nothing is saved to a course's Results. */
  async function openLib(libId) {
    try {
      const core = window.QTSBank && QTSBank.core;
      const item = core && (await core.fullOf({ courseId: core.LIB, id: libId }));
      if (!item || !item.quiz) throw new Error("That quiz couldn't be found.");
      const test = { name: item.name, quiz: JSON.parse(JSON.stringify(item.quiz)) }; ScoringModule.normalizeQuiz(test);
      openSetup({ quiz: test.quiz, title: item.name, toolId: null, testId: null, libId, gs: await settingsOf(libId) });
    } catch (e) { console.error(e); notice("Couldn't start the quiz game", e.message || String(e)); }
  }
  function openSetup(src) {
    const { quiz } = src, test = { name: src.title };
    const { list, skipped, groups } = usable(quiz);
    if (!list.length) return notice("No game questions", "A quiz game uses multiple-choice and multiple-select questions (with at least 2 choices). This quiz has none.");
    const ppl = people();
    const o = { ...loadOpts(), ...((src.gs && src.gs.play) || {}) }; // the quiz's own gameplay settings come first
    // Open game: anyone plays without a School ID (a teacher testing it, or for fun) — the server lets anyone in when the
    // game has no list of students; phones then join as a guest with a nickname, and the answers aren't saved to Results.
    if (!ppl.length) o.open = true;
    document.getElementById("qg-setup")?.remove();
    const ov = mk("div"); ov.id = "qg-setup";
    const win = mk("div", "qg-win"); ov.appendChild(win);
    const close = () => ov.remove();
    win.appendChild(mk("h2", "", `Quiz game — ${test.name}`));
    const intro = mk("p", "qg-hint"); win.appendChild(intro);
    const grid = mk("div", "qg-form"); win.appendChild(grid);
    const field = (label, el, hint) => { const l = mk("label", "", label); l.appendChild(el); if (hint) l.appendChild(mk("span", "qg-hint", hint)); grid.appendChild(l); return l; };
    const select = (pairs, value, onPick) => { const s = mk("select"); pairs.forEach(([v, t]) => { const x = mk("option", "", t); x.value = String(v); s.appendChild(x); }); s.value = String(value); s.addEventListener("change", () => onPick(s.value)); return s; };
    field("Time per question", select([[10, "10 seconds"], [15, "15 seconds"], [20, "20 seconds"], [30, "30 seconds"], [45, "45 seconds"], [60, "1 minute"], [90, "90 seconds"], [120, "2 minutes"]], o.time, (v) => { o.time = Number(v); }));
    field("Points", select([["speed", "Faster correct answers get more (500–1000)"], ["equal", "Every correct answer gets 1000"]], o.scoring, (v) => { o.scoring = v; }));
    const who = select([["roster", "Students on the roster (they log in with their School ID)"], ["open", "Anyone — no School ID (for testing or for fun)"]], o.open ? "open" : "roster", (v) => { o.open = v === "open"; showOpen(); });
    if (!ppl.length) who.disabled = true;
    field("Who can play", who, ppl.length ? "" : "No students on this course's roster have a School ID yet, so only an open game is possible.");
    const namesLabel = field("Names on the screen", select([["nick", "Nicknames (students choose one)"], ["real", "Real names (from the roster)"]], o.names, (v) => { o.names = v; }));
    const showOpen = () => {
      namesLabel.hidden = !!o.open;
      intro.textContent = `${list.length} question${list.length === 1 ? "" : "s"}${skipped ? ` (${skipped} skipped: only multiple choice and multiple select work in a game)` : ""} · `
        + (o.open ? "Open game: anyone with the code joins with just a nickname. The answers aren't saved to Results." : `${ppl.length} students can join with their School ID.`);
    };
    showOpen();
    const tn = mk("input"); tn.type = "text"; tn.placeholder = "Group 1, Group 2, …"; tn.value = o.teamNames; tn.addEventListener("input", () => { o.teamNames = tn.value; });
    const tnLabel = field("Group names (optional, separated by commas)", tn);
    const ts = select([["avg", "Group score = average of its members (fair to small groups)"], ["sum", "Group score = total of its members"]], o.teamScore, (v) => { o.teamScore = v; });
    const tsLabel = field("Group score", ts);
    const showTeams = () => { tnLabel.hidden = !o.teamCount; tsLabel.hidden = !o.teamCount; };
    const tc = select([[0, "No groups — everyone plays alone"], ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, `${n} groups`])], o.teamCount, (v) => { o.teamCount = Number(v); showTeams(); });
    grid.insertBefore((() => { const l = mk("label", "", "Groups"); l.appendChild(tc); l.appendChild(mk("span", "qg-hint", "Students choose their group when they join; the screen also shows group standings.")); return l; })(), tnLabel);
    showTeams();
    const cb = (label, key) => { const l = mk("label", "qg-check"); const c = mk("input"); c.type = "checkbox"; c.checked = !!o[key]; c.addEventListener("change", () => { o[key] = c.checked; }); l.append(c, document.createTextNode(" " + label)); grid.appendChild(l); };
    cb("Show the question text on phones too (otherwise only the answer buttons)", "showText");
    cb("Shuffle the question order", "shuffle");
    const withIntro = groups.filter((g, i) => g.html && list.some((x) => x.grp === i)).length;
    if (groups.length > 1 || withIntro) {
      cb("Keep questions in their instruction groups (shuffling mixes them only inside a group)", "groupKeep");
      cb(`Show a group's instructions on the big screen before its questions${withIntro ? ` (${withIntro} group${withIntro === 1 ? "" : "s"} with instructions)` : " (this quiz has no instructions)"}`, "groupIntro");
    }
    const foot = mk("div", "qg-foot"); win.appendChild(foot);
    const note = mk("span", "qg-hint"); foot.appendChild(note);
    foot.appendChild(btn("Cancel", close, "qg-btn qg-ghost"));
    const go = btn("Start the game ▶", async () => {
      go.disabled = true; note.textContent = "Starting…"; saveOpts(o);
      try { const game = await create(src, list, ppl, o, groups); close(); stage(game); }
      catch (e) { note.textContent = explain(e).message; go.disabled = false; }
    }, "qg-btn qg-primary");
    foot.appendChild(go);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  async function create(src, list, ppl, o, groups) {
    const { toolId, testId, title, libId } = src;
    const c = client();
    let qs = list.slice();
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const keep = o.groupKeep !== false;
    if (o.shuffle) qs = keep ? [...new Set(qs.map((x) => x.grp))].flatMap((g) => shuffle(qs.filter((x) => x.grp === g))) : shuffle(qs); // in groups: mixed only inside each one
    const open = !!o.open || !ppl.length;
    const settings = { time: o.time, scoring: o.scoring, points: 1000, names: open ? "nick" : o.names, teams: teamList(o), teamScore: o.teamScore, showText: !!o.showText, open };
    const row = {
      title, people: open ? [] : ppl, settings, // no list of students = anyone may join (sql/quiz-game.sql)
      questions: qs.map((x) => ({ type: x.type, text: x.text, choices: x.choices })),
      keys: qs.map((x) => ({ type: x.type, correct: x.key })),
    };
    // old games (more than 3 days) are tidied away
    try { await c.from("game_sessions").delete().lt("created_at", new Date(Date.now() - 3 * 864e5).toISOString()); } catch (e) {}
    const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 6; tries++) {
      const b = new Uint8Array(6); crypto.getRandomValues(b);
      const code = Array.from(b, (x) => A[x % A.length]).join("");
      const { data, error } = await c.from("game_sessions").insert({ ...row, code }).select("id, code").single();
      if (!error) return { id: data.id, code: data.code, title, qs, settings, toolId, testId, libId, style: (src.gs && src.gs.style) || {},
        groups: groups || [], intro: o.groupIntro !== false && (keep || !o.shuffle) }; // instructions screens only when groups stay together
      if (error.code !== "23505") throw explain(error); // 23505: that code is taken — try another
    }
    throw new Error("Couldn't make a game code. Try again.");
  }

  // ---------- the big screen ----------
  function stage(game) {
    const c = client();
    const S = { phase: "lobby", q: -1, started: 0, ends: 0, offset: 0, players: [], answers: [], saved: false, busy: false, intro: null };
    // a group's instructions come up on the big screen before its first question (phones wait on their last screen)
    const grpOf = (q) => (game.qs[q] ? game.qs[q].grp : undefined);
    const needIntro = (q) => !!game.intro && q < game.qs.length && !!(game.groups[grpOf(q)] || {}).html && (q === 0 || grpOf(q - 1) !== grpOf(q));
    function toQuestion(q) {
      if (S.intro === null && needIntro(q)) { S.intro = q; draw(); return; }
      S.intro = null; advance("question", q);
    }
    const channel = c.channel(`game-${game.code}`);
    let chOk = false;
    channel.subscribe((s) => { chOk = s === "SUBSCRIBED"; });
    const poke = () => { try { if (chOk) channel.send({ type: "broadcast", event: "poke", payload: { t: Date.now() } }); } catch (e) {} };

    document.getElementById("qg-stage")?.remove();
    const el = mk("div", "qg-stage"); el.id = "qg-stage"; el.tabIndex = -1;
    const top = mk("div", "qg-top"), body = mk("div", "qg-body"), foot = mk("div", "qg-bar");
    el.append(top, body, foot);
    document.body.appendChild(el); el.focus();
    const active = () => S.players.filter((p) => !p.kicked);
    const nameOf = (p) => p.nickname || p.name || p.school_id;
    const now = () => Date.now() + S.offset;
    const left = () => Math.max(0, S.ends - now());

    async function loadPlayers() {
      const { data, error } = await c.from("game_players").select("id, school_id, name, nickname, team, score, kicked, joined_at").eq("session_id", game.id).order("joined_at");
      if (error) throw explain(error);
      S.players = data || [];
    }
    async function loadAnswers(q) {
      const { data, error } = await c.from("game_answers").select("player_id, q, choice, correct, points, ms, at").eq("session_id", game.id).eq("q", q);
      if (error) throw explain(error);
      S.answers = data || [];
    }
    async function advance(phase, q) {
      if (S.busy) return; S.busy = true;
      try {
        const { data, error } = await c.rpc("game_advance", { p_id: game.id, p_phase: phase, p_q: q === undefined ? null : q });
        if (error) throw explain(error);
        S.phase = data.phase; S.q = data.q;
        S.offset = Date.parse(data.now) - Date.now();
        S.started = data.started_at ? Date.parse(data.started_at) : 0; S.ends = data.ends_at ? Date.parse(data.ends_at) : 0;
        poke();
        if (phase === "question") S.answers = [];
        if (phase === "reveal") { await loadAnswers(S.q); await loadPlayers(); }
        if (phase === "board" || phase === "end") await loadPlayers();
        if (phase === "end" && !S.recorded) { S.recorded = true; record(game, active()); }
        draw();
      } catch (e) { flash(e.message); }
      finally { S.busy = false; }
    }
    const flash = (t) => { const f = mk("div", "qg-flash", t); el.appendChild(f); setTimeout(() => f.remove(), 5000); };

    // ----- top bar: title + how to join -----
    function drawTop() {
      top.innerHTML = "";
      top.append(mk("span", "qg-title", game.title));
      const j = mk("span", "qg-join"); j.innerHTML = `Join: <b>${esc(joinUrl(game.code).replace(/^https?:\/\//, "").replace(/\?.*$/, ""))}</b> · code <b class="qg-code">${game.code}</b>`;
      top.append(j);
    }
    // ----- controls -----
    function drawFoot() {
      foot.innerHTML = "";
      const n = game.qs.length, last = S.q >= n - 1;
      let main = {
        lobby: ["Start ▶", () => toQuestion(0), !active().length],
        question: ["Show answer ▶", () => advance("reveal")],
        reveal: ["Leaderboard ▶", () => advance("board")],
        board: last ? ["Final results ▶", () => advance("end")] : [`Next question (${S.q + 2}/${n}) ▶`, () => toQuestion(S.q + 1)],
        end: null,
      }[S.phase];
      if (S.intro !== null) main = ["Start the questions ▶", () => toQuestion(S.intro)];
      const l = mk("span", "qg-bar-l");
      l.textContent = S.intro !== null ? `Instructions · question ${S.intro + 1} of ${n} is next` : S.phase === "lobby" ? `${active().length} player${active().length === 1 ? "" : "s"} in` : S.phase === "end" ? "Game over" : `Question ${S.q + 1} of ${n}`;
      foot.appendChild(l);
      if (S.phase === "end") {
        if (game.settings.open) foot.appendChild(mk("span", "qg-join", "Open game — answers aren't saved to Results"));
        else if (game.toolId) foot.appendChild(btn(S.saved ? "✓ Saved to Results" : "Save answers to Results", saveToResults, "qg-btn qg-ghost", "Adds everyone's answers to this quiz as a form (in QR Form Details). It doesn't count toward scores until you tick it."));
      }
      foot.appendChild(btn("⛶ Full screen", () => { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen && el.requestFullscreen().catch(() => {}); }, "qg-btn qg-ghost"));
      foot.appendChild(btn(S.phase === "end" ? "Close" : "End game", async () => {
        if (S.phase !== "end") { if (!confirm("End the game now? Phones will show the final results.")) return; await advance("end"); return; }
        if (!S.saved && game.toolId && !confirm("Close without saving the answers to Results? (You can't save them later.)")) return;
        quit();
      }, "qg-btn qg-ghost"));
      if (main) { const m = btn(main[0], main[1], "qg-btn qg-primary qg-next"); m.disabled = !!main[2]; foot.appendChild(m); }
    }
    function quit() {
      clearInterval(loop); try { c.removeChannel(channel); } catch (e) {} if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      el.remove(); document.removeEventListener("keydown", onKey);
      try { if ((S.saved || S.recorded) && window.ClassMaterial && ClassMaterial.render) ClassMaterial.render(); } catch (e) {} // shows the new Results / Games played
    }
    const onKey = (e) => {
      if (!el.isConnected || document.getElementById("qg-setup")) return;
      if ((e.key === "Enter" || e.key === " " || e.key === "ArrowRight") && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { const m = foot.querySelector(".qg-next"); if (m && !m.disabled) { e.preventDefault(); m.click(); } }
    };
    document.addEventListener("keydown", onKey);

    // ----- screens -----
    let colors = COLORS;
    function draw() {
      const ph = S.intro !== null ? "intro" : S.phase;
      if (window.QuizGameStyle) colors = QuizGameStyle.apply(el, game.style || {}, ph === "intro" ? "question" : ph);
      drawTop(); drawFoot(); body.innerHTML = ""; body.className = `qg-body qg-ph-${ph}`;
      ({ intro: drawIntro, lobby: drawLobby, question: drawQuestion, reveal: drawReveal, board: drawBoard, end: drawEnd })[ph]();
    }
    function drawIntro() {
      const g = game.groups[grpOf(S.intro)] || {};
      let last = S.intro; while (last + 1 < game.qs.length && grpOf(last + 1) === grpOf(S.intro)) last++;
      body.appendChild(mk("div", "qg-qhead", last > S.intro ? `Questions ${S.intro + 1}–${last + 1}` : `Question ${S.intro + 1}`));
      body.appendChild(mk("h2", "qg-h qg-intro-h", "📋 Instructions"));
      const box = mk("div", "qg-intro"); box.innerHTML = g.html; body.appendChild(box);
    }
    const tiles = (q, opt) => {
      const g = mk("div", `qg-tiles${q.choices.length > 4 ? " qg-many" : ""}`);
      q.choices.forEach((ch, i) => {
        const t = mk("div", "qg-tile"); t.style.background = colors[i % colors.length];
        t.append(mk("span", "qg-l", LETTER(i)), mk("span", "qg-x", ch));
        if (!String(ch).trim()) t.classList.add("qg-letteronly");
        if (opt && opt.reveal) {
          const right = q.key.includes(i), n = S.answers.filter((a) => multiSet(a.choice).includes(i)).length;
          t.classList.add(right ? "qg-right" : "qg-wrong");
          if (right) t.appendChild(mk("span", "qg-tick", "✓"));
          const cnt = mk("span", "qg-count", String(n)); t.appendChild(cnt);
        }
        g.appendChild(t);
      });
      return g;
    };
    function drawLobby() {
      const l = mk("div", "qg-lobby-l"), r = mk("div", "qg-lobby-r");
      const qrBox = mk("div", "qg-qr"); l.appendChild(qrBox);
      const url = joinUrl(game.code);
      (async () => {
        try {
          if (!window.QRCode) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
          new QRCode(qrBox, { text: url, width: 320, height: 320, correctLevel: QRCode.CorrectLevel.M });
        } catch (e) { qrBox.textContent = "QR code unavailable"; }
      })();
      l.appendChild(mk("div", "qg-bigcode", game.code));
      l.appendChild(mk("p", "qg-sub", game.settings.open ? "Scan the code, or open the link above and type the code. No School ID needed — just choose a nickname." : "Scan the code, or open the link above and type the code. Log in with your School ID."));
      r.appendChild(mk("h2", "", "Players"));
      const chips = mk("div", "qg-chips"); r.appendChild(chips);
      const drawChips = () => {
        chips.innerHTML = "";
        const ps = active();
        if (!ps.length) chips.appendChild(mk("p", "qg-sub", "Waiting for players…"));
        ps.forEach((p) => {
          const ch = btn(nameOf(p), () => playerMenu(p, ch), "qg-chip", `${p.name || ""} (${p.school_id}) — click to rename or remove`);
          if (p.team) { const t = mk("i", "", p.team); ch.appendChild(t); }
          chips.appendChild(ch);
        });
      };
      drawChips(); S.redrawLobby = drawChips;
      body.append(l, r);
    }
    function playerMenu(p, anchor) {
      document.querySelector(".qg-menu")?.remove();
      const m = mk("div", "qg-menu");
      m.append(btn("Rename", async () => { m.remove(); const v = prompt(`New nickname for ${p.name || p.school_id}:`, p.nickname); if (v === null || !v.trim()) return;
        const { error } = await c.from("game_players").update({ nickname: v.trim().slice(0, 20) }).eq("id", p.id); if (error) return flash(explain(error).message); await loadPlayers(); poke(); S.redrawLobby && S.redrawLobby(); }, "qg-btn qg-ghost"),
      btn("Remove from game", async () => { m.remove(); if (!confirm(`Remove ${nameOf(p)} (${p.name || p.school_id}) from the game?`)) return;
        const { error } = await c.from("game_players").update({ kicked: true }).eq("id", p.id); if (error) return flash(explain(error).message); await loadPlayers(); poke(); drawFoot(); S.redrawLobby && S.redrawLobby(); }, "qg-btn qg-ghost"));
      const r = anchor.getBoundingClientRect(); m.style.left = `${r.left}px`; m.style.top = `${r.bottom + 6}px`;
      el.appendChild(m);
      setTimeout(() => document.addEventListener("click", function off() { m.remove(); document.removeEventListener("click", off); }), 0);
    }
    function drawQuestion() {
      const q = game.qs[S.q];
      const head = mk("div", "qg-qhead");
      head.append(mk("span", "qg-qn", `Question ${S.q + 1} of ${game.qs.length}${q.type === "multi" ? " · choose all that are correct" : ""}`));
      const clock = mk("span", "qg-clock"); head.appendChild(clock);
      const text = mk("div", "qg-qtext"); text.innerHTML = q.html || `Question ${S.q + 1}`;
      const bar = mk("div", "qg-timebar"); const fill = mk("i"); bar.appendChild(fill);
      const cnt = mk("div", "qg-answered");
      body.append(head, text, bar, tiles(q), cnt);
      const total = Math.max(1, S.ends - S.started);
      S.tick = () => { const ms = left(); clock.textContent = Math.ceil(ms / 1000); fill.style.width = `${(100 * ms) / total}%`; clock.classList.toggle("qg-low", ms < 5000);
        cnt.textContent = `${S.answers.length} / ${active().length} answered`; };
      S.tick();
    }
    function drawReveal() {
      const q = game.qs[S.q];
      const head = mk("div", "qg-qhead"); head.append(mk("span", "qg-qn", `Question ${S.q + 1} of ${game.qs.length}`));
      const text = mk("div", "qg-qtext qg-small"); text.innerHTML = q.html || `Question ${S.q + 1}`;
      const wrap = mk("div", "qg-reveal");
      const side = mk("div", "qg-side");
      const byId = new Map(S.players.map((p) => [p.id, p]));
      const right = S.answers.filter((a) => a.correct).sort((a, b) => b.points - a.points || a.ms - b.ms);
      side.appendChild(mk("h3", "", `Correct: ${right.length} of ${active().length}`));
      const ul = mk("ol", "qg-list");
      right.slice(0, 12).forEach((a) => { const p = byId.get(a.player_id); const li = mk("li"); li.append(mk("span", "", p ? nameOf(p) : "?"), mk("b", "", `+${a.points}`), mk("small", "", `${(a.ms / 1000).toFixed(1)}s`)); ul.appendChild(li); });
      side.appendChild(ul);
      if (right.length > 12) side.appendChild(mk("p", "qg-sub", `…and ${right.length - 12} more`));
      if (!right.length) side.appendChild(mk("p", "qg-sub", "Nobody this time!"));
      const missed = active().length - S.answers.length;
      if (missed > 0) side.appendChild(mk("p", "qg-sub", `${missed} didn't answer`));
      wrap.append(tiles(q, { reveal: true }), side);
      body.append(head, text, wrap);
    }
    function teamStandings() {
      const teams = game.settings.teams || [];
      if (!teams.length) return null;
      const rows = teams.map((t) => { const ms = active().filter((p) => p.team === t); const sum = ms.reduce((a, p) => a + p.score, 0); return { t, n: ms.length, v: game.settings.teamScore === "sum" ? sum : ms.length ? Math.round(sum / ms.length) : 0 }; }).sort((a, b) => b.v - a.v);
      const box = mk("div", "qg-teams"); box.appendChild(mk("h3", "", `Groups (${game.settings.teamScore === "sum" ? "total" : "average"})`));
      const max = Math.max(1, ...rows.map((r) => r.v));
      rows.forEach((r, i) => { const row = mk("div", "qg-row"); row.append(mk("span", "qg-rank", String(i + 1)), mk("span", "qg-name", `${r.t} (${r.n})`)); const bar = mk("span", "qg-rowbar"); const f = mk("i"); f.style.width = `${(100 * r.v) / max}%`; bar.appendChild(f); row.append(bar, mk("b", "", r.v.toLocaleString())); box.appendChild(row); });
      return box;
    }
    function drawBoard() {
      body.appendChild(mk("h1", "qg-h", "Leaderboard"));
      const wrap = mk("div", "qg-boardwrap"), list = mk("div", "qg-board");
      const ps = active().slice().sort((a, b) => b.score - a.score), max = Math.max(1, ...ps.map((p) => p.score));
      ps.slice(0, 8).forEach((p, i) => { const row = mk("div", "qg-row"); row.append(mk("span", "qg-rank", String(i + 1)), mk("span", "qg-name", nameOf(p))); const bar = mk("span", "qg-rowbar"); const f = mk("i"); f.style.width = `${(100 * p.score) / max}%`; bar.appendChild(f); row.append(bar, mk("b", "", p.score.toLocaleString())); list.appendChild(row); });
      wrap.appendChild(list);
      const t = teamStandings(); if (t) wrap.appendChild(t);
      body.appendChild(wrap);
    }
    function drawEnd() {
      const ps = active().slice().sort((a, b) => b.score - a.score);
      body.appendChild(mk("h1", "qg-h", "Final results"));
      const pod = mk("div", "qg-podium");
      [1, 0, 2].forEach((i) => { const p = ps[i]; const col = mk("div", `qg-pod qg-pod${i + 1}`); col.append(mk("div", "qg-podname", p ? nameOf(p) : ""), mk("div", "qg-podscore", p ? p.score.toLocaleString() : ""), mk("div", "qg-podblock", ["🥇", "🥈", "🥉"][i])); if (!p) col.style.visibility = "hidden"; pod.appendChild(col); });
      body.appendChild(pod);
      const t = teamStandings(); if (t) body.appendChild(t);
      if (ps.length > 3) { const rest = mk("p", "qg-sub qg-rest"); rest.textContent = ps.slice(3, 12).map((p, i) => `${i + 4}. ${nameOf(p)} ${p.score.toLocaleString()}`).join("   ·   "); body.appendChild(rest); }
    }

    // ----- saving everyone's answers to the quiz (a form, like a QR form's responses) -----
    async function saveToResults() {
      try {
        const { data, error } = await c.from("game_answers").select("player_id, q, choice, at").eq("session_id", game.id);
        if (error) throw explain(error);
        await loadPlayers();
        const quiz = ScoringModule.quizOf(game.toolId, game.testId);
        let form = quiz.forms.find((f) => f.game === game.code);
        if (!form) {
          const d = new Date();
          form = { id: `form-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `Quiz game ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, token: null, open: false, counts: false, createdAt: d.toISOString(), game: game.code };
          quiz.forms.push(form);
        }
        quiz.submissions = quiz.submissions.filter((s) => s.form !== form.id);
        const byPlayer = new Map();
        (data || []).forEach((a) => { if (!byPlayer.has(a.player_id)) byPlayer.set(a.player_id, []); byPlayer.get(a.player_id).push(a); });
        let n = 0;
        S.players.forEach((p) => {
          const list = byPlayer.get(p.id); if (!list) return;
          const answers = {};
          list.forEach((a) => { const q = game.qs[a.q]; if (!q) return; answers[q.qid] = q.type === "multi" ? multiSet(a.choice).join(",") : Number(a.choice); });
          const at = list.map((a) => a.at).sort().pop();
          quiz.submissions.push({ sid: p.school_id, name: p.name || "", form: form.id, attempt: 1, at, answers, overrides: {} });
          n++;
        });
        ScoringModule.regradeQuiz(game.toolId, game.testId);
        try { if (window.GGOAutosave && GGOAutosave.enabled()) await GGOAutosave.flush(); else await ScoringModule.save(); } catch (e) {}
        S.saved = true; drawFoot();
        flash(`Saved ${n} student${n === 1 ? "" : "s"}' answers as “${form.name}”. It doesn't count toward scores until you tick it in QR Form Details.`);
      } catch (e) { flash(e.message); }
    }

    // ----- keeping the screen up to date -----
    let tickN = 0;
    const loop = setInterval(async () => {
      if (!el.isConnected) { clearInterval(loop); return; }
      tickN++;
      try {
        if (S.phase === "lobby" && tickN % 2 === 0) { const before = active().map((p) => p.id + p.nickname + p.team).join(); await loadPlayers(); if (active().map((p) => p.id + p.nickname + p.team).join() !== before) { S.redrawLobby && S.redrawLobby(); drawFoot(); } }
        if (S.phase === "question") {
          S.tick && S.tick();
          await loadAnswers(S.q); S.tick && S.tick();
          const everyone = active().length && S.answers.length >= active().length;
          if (everyone || left() <= 0) { if (!everyone) await new Promise((r) => setTimeout(r, 1200)); if (S.phase === "question") advance("reveal"); }
        }
      } catch (e) {}
    }, 1000);
    const fast = setInterval(() => { if (!el.isConnected) return clearInterval(fast); if (S.phase === "question" && S.tick) S.tick(); }, 250);
    loadPlayers().catch(() => {}).then(draw);
  }

  /** Each game played is remembered with its quiz (Library): when, which course, how many played, the top three. Shown in Quiz Games. */
  async function record(game, players) {
    try {
      const core = window.QTSBank && QTSBank.core; if (!core || !game.libId) return;
      await core.libLoad(true);
      const item = core.itemById(game.libId); if (!item) return;
      const cid = ScoringModule.currentCourseId, co = (window.CoursesModule && (CoursesModule.courses || []).find((c) => c.id === cid)) || {};
      const top = players.slice().sort((a, b) => b.score - a.score).slice(0, 3).map((p) => ({ n: p.nickname || p.name || p.school_id, s: p.score }));
      item.games = [{ at: new Date().toISOString(), courseId: cid || "", courseName: co.name || "", players: players.length, questions: game.qs.length, top }, ...(item.games || [])].slice(0, 30);
      await core.libSave();
      window.dispatchEvent(new CustomEvent("ggo-quiz-game-played", { detail: { libId: game.libId } }));
    } catch (e) { console.warn("game history", e); }
  }

  const css = mk("style"); css.id = "qg-css";
  css.textContent = `
#qg-setup { position:fixed; inset:0; z-index:20004; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; padding:16px; }
#qg-setup .qg-win { background:var(--card,#fff); color:var(--ink,#222); width:min(620px,100%); max-height:94vh; overflow:auto; border-radius:12px; border:2px solid var(--green); padding:18px 20px; box-shadow:0 16px 50px rgba(0,0,0,.5); }
#qg-setup h2 { margin:0 0 6px; font-family:var(--font-heading); }
#qg-setup .qg-form { display:grid; gap:10px; margin:12px 0; }
#qg-setup .qg-form > label { display:flex; flex-direction:column; gap:3px; font-size:.85rem; font-weight:600; }
#qg-setup .qg-form > label[hidden] { display:none; }
#qg-setup .qg-form select, #qg-setup .qg-form input[type=text] { font:inherit; font-weight:400; padding:7px 8px; border:1px solid var(--line); border-radius:6px; background:var(--paper); color:var(--ink); }
#qg-setup .qg-check { flex-direction:row !important; align-items:center; font-weight:400 !important; }
#qg-setup .qg-hint { font-size:.8rem; font-weight:400; color:var(--ink-soft,#777); }
#qg-setup .qg-foot { display:flex; gap:10px; align-items:center; justify-content:flex-end; border-top:1px solid var(--line); padding-top:12px; }
#qg-setup .qg-foot .qg-hint { flex:1; }
.qg-btn { font:inherit; cursor:pointer; border-radius:10px; padding:9px 16px; border:1px solid rgba(127,127,127,.5); background:transparent; color:inherit; font-weight:600; }
.qg-btn:disabled { opacity:.45; cursor:default; }
.qg-primary { background:var(--qg-accent, #5b8def); border-color:var(--qg-accent, #5b8def); color:#fff; }
.qg-stage { position:fixed; inset:0; z-index:20004; display:flex; flex-direction:column; background:var(--qg-bg, radial-gradient(1200px 700px at 20% 0%, #26345a 0%, #121826 60%)); color:var(--qg-text, #f4f6fb); font-family:var(--qg-font, system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif); outline:none; }
.qg-stage .qg-top { display:flex; align-items:center; gap:16px; padding:14px 28px; font-size:1.05rem; }
.qg-stage .qg-title { flex:1; font-weight:800; font-size:1.3rem; }
.qg-stage .qg-join { color:var(--qg-soft, #b7c2da); } .qg-stage .qg-code { color:var(--qg-text, #fff); letter-spacing:.12em; }
.qg-stage .qg-body { flex:1; min-height:0; display:flex; flex-direction:column; gap:18px; padding:10px 40px 20px; overflow:auto; }
.qg-stage .qg-bar { display:flex; gap:10px; align-items:center; padding:12px 28px; background:rgba(0,0,0,.25); }
.qg-stage .qg-bar-l { flex:1; color:var(--qg-soft, #b7c2da); font-weight:600; }
.qg-stage .qg-bar .qg-btn { border-color:rgba(255,255,255,.3); }
.qg-stage .qg-next { font-size:1.1rem; padding:11px 22px; }
.qg-stage .qg-flash { position:absolute; left:50%; bottom:80px; transform:translateX(-50%); background:#0b0f19; border:1px solid #5b8def; padding:12px 18px; border-radius:10px; max-width:80%; }
.qg-stage .qg-sub { color:var(--qg-soft, #b7c2da); margin:0; }
.qg-stage .qg-ph-lobby { display:grid; grid-template-columns:auto 1fr; gap:40px; align-items:start; }
.qg-stage .qg-lobby-l { display:flex; flex-direction:column; align-items:center; gap:14px; }
.qg-stage .qg-qr { background:#fff; padding:16px; border-radius:16px; width:352px; height:352px; } .qg-stage .qg-qr img, .qg-stage .qg-qr canvas { width:320px; height:320px; }
.qg-stage .qg-bigcode { font-size:3.4rem; font-weight:900; letter-spacing:.14em; }
.qg-stage .qg-lobby-r h2 { margin:0 0 12px; }
.qg-stage .qg-chips { display:flex; flex-wrap:wrap; gap:10px; }
.qg-stage .qg-chip { font:inherit; font-size:1.15rem; font-weight:700; cursor:pointer; color:var(--qg-text, #fff); background:var(--qg-panel, rgba(255,255,255,.12)); border:1px solid rgba(255,255,255,.18); border-radius:999px; padding:9px 16px; animation:qgpop .35s ease-out; }
.qg-stage .qg-chip i { font-style:normal; font-weight:500; font-size:.8rem; margin-left:8px; color:var(--qg-soft, #b7c2da); }
.qg-stage .qg-menu { position:fixed; z-index:5; display:flex; flex-direction:column; gap:4px; background:#0b0f19; border:1px solid rgba(255,255,255,.25); border-radius:10px; padding:6px; }
@keyframes qgpop { from { transform:scale(.6); opacity:0; } to { transform:scale(1); opacity:1; } }
.qg-stage .qg-qhead { display:flex; align-items:center; justify-content:space-between; color:var(--qg-soft, #b7c2da); font-weight:700; font-size:1.1rem; }
.qg-stage .qg-clock { font-size:2.6rem; font-weight:900; color:var(--qg-text, #fff); min-width:80px; text-align:right; } .qg-stage .qg-clock.qg-low { color:#ff8a78; }
.qg-stage .qg-qtext { font-size:clamp(1.6rem, 3.2vw, 2.6rem); font-weight:800; line-height:1.25; }
.qg-stage .qg-qtext.qg-small { font-size:clamp(1.1rem, 2vw, 1.6rem); }
.qg-stage .qg-qtext img { max-height:30vh; }
.qg-stage .qg-timebar { height:10px; border-radius:6px; background:rgba(255,255,255,.12); overflow:hidden; } .qg-stage .qg-timebar i { display:block; height:100%; background:var(--qg-accent, #5b8def); transition:width .25s linear; }
.qg-stage .qg-tiles { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.qg-stage .qg-tiles.qg-many { grid-template-columns:1fr 1fr 1fr; }
.qg-stage .qg-tile { color:#fff; position:relative; display:flex; align-items:center; gap:14px; min-height:92px; padding:16px 20px; border-radius:14px; font-size:clamp(1.1rem, 2vw, 1.6rem); font-weight:800; box-shadow:0 5px 0 rgba(0,0,0,.25); transition:opacity .3s, transform .3s; }
.qg-stage .qg-l { flex:none; width:48px; height:48px; border-radius:50%; background:rgba(255,255,255,.25); display:grid; place-items:center; font-size:1.4rem; font-weight:900; }
.qg-stage .qg-x { flex:1; overflow-wrap:anywhere; }
.qg-stage .qg-wrong { opacity:.35; }
.qg-stage .qg-letteronly { justify-content:center; } .qg-stage .qg-letteronly .qg-x { display:none; } .qg-stage .qg-letteronly .qg-l { width:64px; height:64px; font-size:2rem; background:none; }
.qg-stage .qg-right { transform:scale(1.02); box-shadow:0 0 0 4px #fff, 0 5px 0 rgba(0,0,0,.25); }
.qg-stage .qg-tick { font-size:2rem; }
.qg-stage .qg-count { flex:none; min-width:52px; text-align:center; background:rgba(0,0,0,.25); border-radius:10px; padding:6px 10px; font-size:1.5rem; }
.qg-stage .qg-answered { text-align:center; font-size:1.3rem; font-weight:700; color:var(--qg-soft, #b7c2da); }
.qg-stage .qg-reveal { display:grid; grid-template-columns:1fr 320px; gap:24px; align-items:start; }
.qg-stage .qg-side { background:var(--qg-panel, rgba(255,255,255,.06)); border-radius:14px; padding:14px 18px; }
.qg-stage .qg-side h3, .qg-stage .qg-teams h3 { margin:0 0 8px; }
.qg-stage .qg-list { margin:0; padding-left:1.4em; display:grid; gap:4px; font-size:1.05rem; }
.qg-stage .qg-list li span { font-weight:700; } .qg-stage .qg-list li b { color:#6ee7a8; margin-left:8px; } .qg-stage .qg-list li small { color:var(--qg-soft, #b7c2da); margin-left:8px; }
.qg-stage .qg-h { margin:0; font-size:2.4rem; text-align:center; }
.qg-stage .qg-boardwrap { display:grid; grid-template-columns:1fr; gap:24px; }
.qg-stage .qg-boardwrap:has(.qg-teams) { grid-template-columns:1.4fr 1fr; }
.qg-stage .qg-board, .qg-stage .qg-teams { display:grid; gap:10px; align-content:start; }
.qg-stage .qg-row { display:grid; grid-template-columns:44px minmax(120px, 1.2fr) 2fr auto; gap:12px; align-items:center; background:var(--qg-panel, rgba(255,255,255,.07)); border-radius:12px; padding:10px 14px; font-size:1.3rem; animation:qgpop .4s ease-out both; }
.qg-stage .qg-rank { font-weight:900; color:var(--qg-soft, #b7c2da); } .qg-stage .qg-name { font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.qg-stage .qg-rowbar { height:12px; border-radius:6px; background:rgba(255,255,255,.1); overflow:hidden; } .qg-stage .qg-rowbar i { display:block; height:100%; background:linear-gradient(90deg, var(--qg-accent, #5b8def), #8a4fc4); }
.qg-stage .qg-teams { background:rgba(255,255,255,.04); border-radius:14px; padding:12px; } .qg-stage .qg-teams .qg-row { font-size:1.05rem; }
.qg-stage .qg-podium { display:flex; justify-content:center; align-items:flex-end; gap:18px; margin-top:10px; }
.qg-stage .qg-pod { width:220px; text-align:center; animation:qgpop .6s ease-out both; }
.qg-stage .qg-podname { font-size:1.5rem; font-weight:900; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.qg-stage .qg-podscore { color:var(--qg-soft, #b7c2da); font-weight:700; margin:4px 0 8px; }
.qg-stage .qg-podblock { border-radius:14px 14px 0 0; display:grid; place-items:center; font-size:3rem; background:linear-gradient(var(--qg-accent, #5b8def), #2f4f9a); }
.qg-stage .qg-pod1 .qg-podblock { height:220px; background:linear-gradient(#e0b23a, #a7791a); } .qg-stage .qg-pod2 .qg-podblock { height:160px; } .qg-stage .qg-pod3 .qg-podblock { height:120px; background:linear-gradient(#c07a45, #7d4a26); }
.qg-stage .qg-pod2 { animation-delay:.3s; } .qg-stage .qg-pod3 { animation-delay:.15s; } .qg-stage .qg-pod1 { animation-delay:.6s; }
.qg-stage .qg-rest { text-align:center; font-size:1.05rem; }
@media (max-width:900px) { .qg-stage .qg-ph-lobby, .qg-stage .qg-reveal { grid-template-columns:1fr; } .qg-stage .qg-body { padding:10px 16px; } }
.qg-stage .qg-ph-intro { justify-content:center; } .qg-stage .qg-ph-intro .qg-qhead { justify-content:center; }
.qg-stage .qg-intro { font-size:clamp(1.4rem, 2.6vw, 2.2rem); font-weight:700; line-height:1.45; background:var(--qg-panel, rgba(255,255,255,.07)); border-radius:16px; padding:24px 32px; max-width:1100px; margin:0 auto; width:100%; box-sizing:border-box; }
.qg-stage .qg-intro .qg-note + .qg-note { margin-top:14px; padding-top:14px; border-top:1px solid rgba(127,127,127,.35); }
.qg-stage .qg-intro .qg-note-passage { font-weight:500; font-size:.85em; }
.qg-stage .qg-intro img { max-width:100%; max-height:40vh; }
/* the quiz's style (Quiz game settings → Style; js/quizgamestyle.js) */
.qg-stage .qg-body { zoom:var(--qg-scale, 1); }
.qg-stage .qg-title, .qg-stage .qg-qtext, .qg-stage .qg-h, .qg-stage h2, .qg-stage h3, .qg-stage .qg-bigcode, .qg-stage .qg-podname { font-family:var(--qg-hfont, inherit); color:var(--qg-head, inherit); }
.qg-stage[data-hs="shadow"] :is(.qg-title, .qg-qtext, .qg-h, h2, .qg-bigcode, .qg-podname) { text-shadow:0 3px 0 rgba(0,0,0,.35), 0 6px 14px rgba(0,0,0,.35); }
.qg-stage[data-hs="outline"] :is(.qg-qtext, .qg-h, .qg-bigcode, .qg-podname) { -webkit-text-stroke:2px rgba(0,0,0,.75); paint-order:stroke fill; }
.qg-stage.qg-light[data-hs="outline"] :is(.qg-qtext, .qg-h, .qg-bigcode, .qg-podname) { -webkit-text-stroke:2px rgba(255,255,255,.9); }
.qg-stage[data-hs="glow"] :is(.qg-title, .qg-qtext, .qg-h, h2, .qg-bigcode, .qg-podname) { text-shadow:0 0 6px var(--qg-accent, #5b8def), 0 0 18px var(--qg-accent, #5b8def); }
.qg-stage[data-hs="banner"] :is(.qg-qtext, .qg-h) { background:var(--qg-accent, #5b8def); color:var(--qg-head, #fff); padding:10px 18px; border-radius:12px; box-shadow:0 6px 0 rgba(0,0,0,.2); }
.qg-stage[data-hs="caps"] :is(.qg-title, .qg-qtext, .qg-h, h2, .qg-podname) { text-transform:uppercase; letter-spacing:.04em; }
.qg-stage.qg-light .qg-bar { background:rgba(255,255,255,.45); }
.qg-stage.qg-light .qg-btn:not(.qg-primary) { border-color:rgba(0,0,0,.3); }
.qg-stage.qg-light .qg-timebar, .qg-stage.qg-light .qg-rowbar { background:rgba(0,0,0,.1); }
`;
  document.head.appendChild(css);
  window.QuizGame = { open, openLib, usable };
})();
