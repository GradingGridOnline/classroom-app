// ===== The 5-Minute Math Challenge (math5.html) =====
// A page just for the administrator (opened from the Admin screen): basic math problems against the clock —
// by default 100 problems in 5 minutes. Every attempt is logged (date, time, how many tried and right, the
// mistakes); fireworks when all of them are answered in time (bigger ones when all are right); car, airplane and
// construction-machine rewards for milestones. Saved to the signed-in account (math5challenge.json) and, as a
// backup, on this device.
var storage = null;
(function () {
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const FILE = "math5challenge.json", LOCAL = "ggo-math5";

  // ---------------------------------------------------------------- data
  const DEFAULTS = { name: "", ops: { add: true, sub: true, mul: true, div: true }, addMax: 10, mulMax: 10, goal: 100, minutes: 5, sound: true, autoCheck: false, showFix: true, warmup: false, make10: true, mode: "answer", chant: null };
  let data = { v: 1, settings: Object.assign({}, DEFAULTS), attempts: [], rewards: {} };
  const S = () => data.settings;
  const normSettings = (s) => {
    const o = Object.assign({}, DEFAULTS, s || {});
    o.ops = Object.assign({}, DEFAULTS.ops, (s && s.ops) || {});
    if (!Object.values(o.ops).some(Boolean)) o.ops.add = true;
    o.addMax = [10, 20, 50, 100].includes(Number(o.addMax)) ? Number(o.addMax) : 10;
    o.mulMax = [5, 10, 12].includes(Number(o.mulMax)) ? Number(o.mulMax) : 10;
    o.goal = Math.max(10, Math.min(100, Math.round((Number(o.goal) || 100) / 10) * 10)); // 10, 20, … 100
    o.warmup = !!o.warmup;
    o.minutes = Math.max(1, Math.min(10, Math.round(Number(o.minutes) || 5)));
    o.name = String(o.name || "").slice(0, 30);
    o.mode = o.mode === "chant" ? "chant" : "answer";
    o.chant = normChant(s && s.chant);
    return o;
  };
  /** Both copies together: every attempt (by its start time) and every reward, from either. */
  function merge(a, b) {
    const out = { v: 1, settings: normSettings((b && b.settings) || (a && a.settings)), attempts: [], rewards: {} };
    const seen = new Map();
    [a, b].forEach((d) => (d && Array.isArray(d.attempts) ? d.attempts : []).forEach((x) => { if (x && x.at && !seen.has(x.at)) seen.set(x.at, x); }));
    out.attempts = [...seen.values()].sort((x, y) => (x.at < y.at ? -1 : 1));
    const deleted = new Set([...((a && a.deleted) || []), ...((b && b.deleted) || [])]);
    out.deleted = [...deleted];
    out.attempts = out.attempts.filter((x) => !deleted.has(x.at));
    const seenC = new Map();
    [a, b].forEach((d) => (d && Array.isArray(d.chants) ? d.chants : []).forEach((x) => { if (x && x.at && !seenC.has(x.at)) seenC.set(x.at, x); }));
    out.chants = [...seenC.values()].filter((x) => !deleted.has(x.at)).sort((x, y) => (x.at < y.at ? -1 : 1));
    [a, b].forEach((d) => Object.entries((d && d.rewards) || {}).forEach(([k, v]) => { if (!out.rewards[k] || v < out.rewards[k]) out.rewards[k] = v; }));
    return out;
  }
  const saveLocal = () => { try { localStorage.setItem(LOCAL, JSON.stringify(data)); } catch (e) {} };
  let saving = Promise.resolve();
  function save() {
    saveLocal();
    saving = saving.then(async () => { try { await storage.saveFile(FILE, data); } catch (e) { console.warn(e); } });
    return saving;
  }
  async function load() {
    let local = null, cloud = null;
    try { local = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) {}
    try { cloud = await storage.loadFile(FILE); } catch (e) { console.warn(e); }
    data = merge(local, cloud);
    if (!cloud || JSON.stringify(cloud.attempts || []).length !== JSON.stringify(data.attempts).length || JSON.stringify(cloud.chants || []).length !== JSON.stringify(data.chants || []).length) save(); else saveLocal();
  }

  // ---------------------------------------------------------------- rewards
  const REWARDS = [
    ["Cars — keep on practising", [
      ["car1", "🚗", "First drive", "Try the challenge for the first time", (st) => st.tries >= 1],
      ["car2", "🚙", "Road trip", "5 tries", (st) => st.tries >= 5],
      ["car3", "🚕", "Taxi!", "10 tries", (st) => st.tries >= 10],
      ["car4", "🚓", "Police patrol", "25 tries", (st) => st.tries >= 25],
      ["car5", "🚒", "Fire engine", "50 tries", (st) => st.tries >= 50],
      ["car6", "🏎️", "Race car", "100 tries", (st) => st.tries >= 100],
    ]],
    ["Airplanes — right answers in one go", [
      ["air1", "🛩️", "Little plane", "25 right in one go", (st) => st.bestRight >= 25],
      ["air2", "🚁", "Helicopter", "50 right in one go", (st) => st.bestRight >= 50],
      ["air3", "✈️", "Jet plane", "75 right in one go", (st) => st.bestRight >= 75],
      ["air4", "🛫", "Take-off!", "90 right in one go", (st) => st.bestRight >= 90],
      ["air5", "🚀", "Rocket", "Answer all 100 in 5 minutes", (st) => st.finishedFull >= 1],
    ]],
    ["Construction — big jobs", [
      ["con1", "🚧", "Road works", "250 right answers in all", (st) => st.totalRight >= 250],
      ["con2", "🚜", "Tractor", "1,000 right answers in all", (st) => st.totalRight >= 1000],
      ["con3", "🚚", "Dump truck", "Practise 3 days in a row", (st) => st.streak >= 3],
      ["con4", "🚛", "Big rig", "Practise 7 days in a row", (st) => st.streak >= 7],
      ["con5", "🏗️", "Crane", "5,000 right answers in all", (st) => st.totalRight >= 5000],
      ["con6", "🏆", "Champion", "Get all 100 right in 5 minutes", (st) => st.perfectFull >= 1],
    ]],
  ];
  const ALL_REWARDS = REWARDS.flatMap(([, list]) => list);
  const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function stats() {
    const A = data.attempts;
    const days = [...new Set(A.map((x) => dayKey(x.at)))].map((k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getTime(); }).sort((a, b) => a - b);
    let streak = 0, run = 0, prev = null;
    days.forEach((t) => { run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1; streak = Math.max(streak, run); prev = t; });
    return {
      tries: A.length,
      bestRight: A.reduce((m, x) => Math.max(m, x.right || 0), 0),
      totalRight: A.reduce((s, x) => s + (x.right || 0), 0),
      finished: A.filter((x) => x.finished).length,
      perfect: A.filter((x) => x.perfect).length,
      // the real challenge: 100 problems in 5 minutes or less (an easier practice setting doesn't count for these)
      finishedFull: A.filter((x) => x.finished && x.goal >= 100 && x.minutes <= 5).length,
      perfectFull: A.filter((x) => x.perfect && x.goal >= 100 && x.minutes <= 5).length,
      streak,
    };
  }
  /** Gives any reward newly reached; returns them. */
  function award() {
    const st = stats(), now = new Date().toISOString(), got = [];
    ALL_REWARDS.forEach(([id, , , , test]) => { if (!data.rewards[id] && test(st)) { data.rewards[id] = now; got.push(id); } });
    return got;
  }
  const rewardOf = (id) => ALL_REWARDS.find((r) => r[0] === id);

  // ---------------------------------------------------------------- sound
  let actx = null;
  function tone(freq, dur, type, vol, when) {
    if (!S().sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const t = actx.currentTime + (when || 0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  const sndRight = () => { tone(880, 0.12, "sine", 0.15); tone(1320, 0.16, "sine", 0.12, 0.07); };
  const sndWrong = () => tone(190, 0.22, "square", 0.08);
  const sndFanfare = (big) => [523, 659, 784, 1047, big ? 1319 : 0, big ? 1568 : 0].filter(Boolean).forEach((f, i) => tone(f, 0.32, "triangle", 0.16, i * 0.13));

  // ---------------------------------------------------------------- problems
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  let lastKey = "";
  function makeProblem() {
    const s = S(), ops = Object.keys(s.ops).filter((k) => s.ops[k]);
    for (let tries = 0; tries < 20; tries++) {
      const op = ops[rnd(0, ops.length - 1)];
      let a, b, ans, sign;
      if (op === "add") { a = rnd(0, s.addMax); b = rnd(0, s.addMax); ans = a + b; sign = "+"; }
      else if (op === "sub") { a = rnd(0, s.addMax); b = rnd(0, a); ans = a - b; sign = "−"; }
      else if (op === "mul") { a = rnd(0, s.mulMax); b = rnd(0, s.mulMax); ans = a * b; sign = "×"; }
      else { b = rnd(1, s.mulMax); ans = rnd(0, s.mulMax); a = b * ans; sign = "÷"; }
      const key = `${a}${sign}${b}`;
      if (key === lastKey) continue;
      lastKey = key;
      return { a, b, sign, ans, key };
    }
    return { a: 1, b: 1, sign: "+", ans: 2, key: "1+1" };
  }

  // ---------------------------------------------------------------- the game
  let game = null; // { start, limitMs, goal, tried, right, cur, typed, misses, timer, done }
  let rafId = 0;
  const fmtClock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const fmtDur = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  function drawIdle() {
    const s = S(), st = stats();
    $("problem").hidden = true; $("count3").hidden = true; $("ready").hidden = false;
    const who = s.name ? `Ready, ${s.name}?` : "Ready?";
    $("ready").innerHTML = "";
    $("ready").append(mk("div", "", who), (() => { const d = mk("div", ""); d.style.fontSize = ".6em"; d.append("Answer ", mk("b", "", String(s.goal)), " problems in ", mk("b", "", `${s.minutes} minute${s.minutes === 1 ? "" : "s"}`), "!"); return d; })());
    $("clock").textContent = `${s.minutes}:00`; $("timefill").style.width = "100%"; $("timebar").className = "timebar";
    $("num").textContent = `0 / ${s.goal}`; $("ok").textContent = "✓ 0";
    $("fix").textContent = "";
    $("go").textContent = "▶ Start"; $("go").classList.remove("stop");
    $("pad").setAttribute("aria-disabled", "true");
    $("best").textContent = st.tries ? `Best: ${st.bestRight} right · ${st.tries} tr${st.tries === 1 ? "y" : "ies"} so far` : "Press Start when you're ready.";
    $("b-settings").disabled = $("b-log").disabled = false;
    $("learn").hidden = false; $("tutor").hidden = true;
    // the mode switch: 🔢 Answer the problems / 📣 Chant flashcards
    const ch = isChant();
    document.querySelectorAll("#modes button").forEach((b) => { b.classList.toggle("on", b.dataset.mode === (ch ? "chant" : "answer")); b.disabled = false; });
    $("pad").hidden = ch; $("ok").hidden = ch; $("learn").hidden = ch; $("chantnext").hidden = true; $("words").hidden = true;
    $("title").textContent = ch ? "Chanting Flashcards" : "The 5-Minute Math Challenge";
    if (ch) drawChantIdle();
  }
  function drawProblem() {
    const p = game.cur, box = $("problem");
    box.className = "problem"; box.hidden = false; box.textContent = "";
    const ans = mk("span", `answer${game.typed ? "" : " empty"}`, game.typed);
    box.append(mk("span", "", String(p.a)), mk("span", "op", p.sign), mk("span", "", String(p.b)), mk("span", "eq", "="), ans);
    $("num").textContent = `${Math.min(game.tried + 1, game.goal)} / ${game.goal}`;
    $("ok").textContent = `✓ ${game.right}`;
  }
  function tick() {
    if (!game || game.done) return;
    const left = game.limitMs - (performance.now() - game.start);
    $("clock").textContent = fmtClock(left);
    const frac = Math.max(0, left / game.limitMs);
    $("timefill").style.width = `${frac * 100}%`;
    $("timebar").className = `timebar${frac < 0.15 ? " late" : frac < 0.35 ? " warn" : ""}`;
    if (left <= 0) { finish("time"); return; }
    rafId = requestAnimationFrame(tick);
  }
  async function start(opts) {
    if (game || tutor || chant) return;
    tone(1, 0.01, "sine", 0.0001); // wakes the sound up (it needs a tap first)
    if (isChant()) { startChant(); return; }
    modesOff(true);
    if (S().warmup && !(opts && opts.skipWarm)) { runTutor(true); return; }
    $("b-settings").disabled = $("b-log").disabled = true;
    $("go").textContent = "■ Stop"; $("go").classList.add("stop");
    $("ready").hidden = true;
    game = { pending: true };
    // 3 · 2 · 1
    for (const n of ["3", "2", "1"]) {
      if (!game || !game.pending) return;
      $("count3").hidden = false; $("count3").textContent = n;
      $("count3").style.animation = "none"; void $("count3").offsetWidth; $("count3").style.animation = "";
      tone(n === "1" ? 660 : 440, 0.15, "sine", 0.12);
      await new Promise((r) => setTimeout(r, 750));
    }
    if (!game || !game.pending) return;
    $("count3").hidden = true;
    const s = S();
    game = { start: performance.now(), startAt: new Date().toISOString(), limitMs: s.minutes * 60000, goal: s.goal, tried: 0, right: 0, typed: "", misses: [], cur: makeProblem(), done: false };
    $("pad").setAttribute("aria-disabled", "false");
    $("best").textContent = "Type the answer, then ✓ or Enter.";
    drawProblem();
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    if (tutor) { endTutor(); return; }
    if (chant) {
      if (chant.pending) { chant = null; drawIdle(); return; }
      if (!confirm("Stop now? This try is still written in the log.")) return;
      finishChant("stopped"); return;
    }
    if (!game) return;
    if (game.pending) { game = null; drawIdle(); return; }
    if (!confirm("Stop now? This try is still written in the log.")) return;
    finish("stopped");
  }
  function type(d) {
    if (tutor) { tutorType(d); return; }
    if (!game || game.done || game.pending) return;
    if (d === "del") game.typed = game.typed.slice(0, -1);
    else if (d === "ok") { check(); return; }
    else if (game.typed.length < 4) game.typed += d;
    drawProblem();
    if (S().autoCheck && game.typed.length >= String(game.cur.ans).length) check();
  }
  let fixTimer = 0;
  function check() {
    if (!game || game.done || game.pending || game.typed === "") return;
    const p = game.cur, val = Number(game.typed), ok = val === p.ans;
    game.tried++;
    const box = $("problem");
    if (ok) {
      game.right++; sndRight();
      box.classList.add("right");
      const plus = mk("div", "plus1", "+1"); const r = box.getBoundingClientRect(), sr = $("stage").getBoundingClientRect();
      plus.style.left = `${r.left - sr.left + r.width / 2 + 40}px`; plus.style.top = `${r.top - sr.top}px`;
      $("stage").appendChild(plus); setTimeout(() => plus.remove(), 900);
      $("fix").textContent = "";
    } else {
      sndWrong();
      box.classList.add("wrong");
      game.misses.push(`${p.a} ${p.sign} ${p.b} = ${p.ans} (said ${val})`);
      if (S().showFix) { clearTimeout(fixTimer); $("fix").textContent = `${p.a} ${p.sign} ${p.b} = ${p.ans}`; fixTimer = setTimeout(() => { $("fix").textContent = ""; }, 1600); }
    }
    $("ok").textContent = `✓ ${game.right}`;
    if (game.tried >= game.goal) { setTimeout(() => finish("all"), 160); return; }
    setTimeout(() => { if (!game || game.done) return; game.typed = ""; game.cur = makeProblem(); drawProblem(); }, ok ? 120 : 260);
  }

  function finish(why) {
    if (!game || game.done) return;
    game.done = true; cancelAnimationFrame(rafId);
    const used = Math.min(game.limitMs, performance.now() - game.start);
    const finished = game.tried >= game.goal && used <= game.limitMs;
    const perfect = finished && game.right === game.goal;
    const before = stats();
    const s = S();
    const att = { at: game.startAt, tried: game.tried, right: game.right, goal: game.goal, minutes: s.minutes, ms: Math.round(used),
      ops: Object.keys(s.ops).filter((k) => s.ops[k]).map((k) => ({ add: "+", sub: "−", mul: "×", div: "÷" })[k]).join(" "),
      range: `+− to ${s.addMax} · ×÷ to ${s.mulMax}`, stopped: why === "stopped", finished, perfect, misses: game.misses.slice(0, 100) };
    data.attempts.push(att);
    const got = award();
    save();
    const g = game; game = null;
    $("pad").setAttribute("aria-disabled", "true");
    drawIdle(); drawGarage();
    showResult(att, got, before, g);
    if (perfect) { sndFanfare(true); fireworks(true); }
    else if (finished) { sndFanfare(false); fireworks(false); }
  }

  // ---------------------------------------------------------------- 📣 chanting flashcards
  // The other mode (the switch above the problem): a card shows a whole fact with its answer ("5 − 3 = 2", and the
  // words "five minus three equals two"); the player says it out loud, then presses Next (or Space / Enter / →).
  // Two challenges: "As many as you can" in a set time, or "Race": a number of cards before the time runs out.
  // Its own math (Settings → Chanting flashcards), logged in data.chants (not counted for the answer rewards).
  const CHANT_DEF = { ops: { add: true, sub: true, mul: false, div: false }, addMax: 10, mulMax: 10, focus: 0, order: "mixed", type: "most", seconds: 60, cards: 30, raceSeconds: 120, words: true };
  const normChant = (c) => {
    const o = Object.assign({}, CHANT_DEF, c || {});
    o.ops = Object.assign({}, CHANT_DEF.ops, (c && c.ops) || {});
    if (!Object.values(o.ops).some(Boolean)) o.ops.add = true;
    o.addMax = [10, 20, 50, 100].includes(Number(o.addMax)) ? Number(o.addMax) : 10;
    o.mulMax = [5, 10, 12].includes(Number(o.mulMax)) ? Number(o.mulMax) : 10;
    o.focus = Math.max(0, Math.min(12, Math.round(Number(o.focus) || 0)));
    o.order = o.order === "order" ? "order" : "mixed";
    o.type = o.type === "race" ? "race" : "most";
    o.seconds = [30, 60, 120, 180, 300].includes(Number(o.seconds)) ? Number(o.seconds) : 60;
    o.cards = Math.max(10, Math.min(100, Math.round((Number(o.cards) || 30) / 10) * 10));
    o.raceSeconds = [30, 60, 90, 120, 180, 300, 600].includes(Number(o.raceSeconds)) ? Number(o.raceSeconds) : 120;
    o.words = o.words !== false;
    return o;
  };
  const C = () => S().chant;
  const isChant = () => S().mode === "chant";
  const fmtSecs = (s) => (s < 60 ? `${s} seconds` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} minutes` : `${s / 60} minute${s === 60 ? "" : "s"}`);
  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function words(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
    return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + words(n % 100) : "");
  }
  const OPWORD = { "+": "plus", "−": "minus", "×": "times", "÷": "divided by" };
  /** Every fact the chosen math gives, in order (a times table goes 7 × 1, 7 × 2, …). */
  function chantDeck() {
    const c = C(), f = c.focus, out = [];
    const add = (a, sign, b, ans) => out.push({ a, b, sign, ans });
    if (c.ops.add) { if (f && f <= c.addMax) for (let b = 0; b <= c.addMax; b++) add(f, "+", b, f + b); else if (!f) for (let a = 0; a <= c.addMax; a++) for (let b = 0; b <= c.addMax; b++) add(a, "+", b, a + b); }
    if (c.ops.sub) { if (f && f <= c.addMax) for (let a = f; a <= c.addMax; a++) add(a, "−", f, a - f); else if (!f) for (let a = 0; a <= c.addMax; a++) for (let b = 0; b <= a; b++) add(a, "−", b, a - b); }
    if (c.ops.mul) { const as = f ? [f] : Array.from({ length: c.mulMax }, (_, i) => i + 1); as.forEach((a) => { for (let b = 1; b <= c.mulMax; b++) add(a, "×", b, a * b); }); }
    if (c.ops.div) { const bs = f ? [f] : Array.from({ length: c.mulMax }, (_, i) => i + 1); bs.forEach((b) => { for (let q = 1; q <= c.mulMax; q++) add(b * q, "÷", b, q); }); }
    return out.length ? out : [{ a: 1, b: 1, sign: "+", ans: 2 }];
  }
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const chantMath = () => {
    const c = C(), ops = Object.keys(c.ops).filter((k) => c.ops[k]).map((k) => ({ add: "+", sub: "−", mul: "×", div: "÷" })[k]).join(" ");
    return `${ops}${c.focus ? ` · only the ${c.focus}s` : ""}${c.order === "order" ? " · in order" : ""}`;
  };
  const chantRange = () => { const c = C(), r = []; if (c.ops.add || c.ops.sub) r.push(`+− to ${c.addMax}`); if (c.ops.mul || c.ops.div) r.push(`×÷ to ${c.mulMax}`); return r.join(" · "); };
  /** The same challenge as now (type, time, cards, math): for "best". */
  const sameChant = (x) => { const c = C(); return x.type === c.type && x.math === chantMath() && x.range === chantRange() && (c.type === "most" ? x.limit === c.seconds : x.goal === c.cards && x.limit === c.raceSeconds); };

  let chant = null; // { pending } or { start, startAt, limitMs, goal, n, deck, i, cur, done, last }
  function drawChantIdle() {
    const c = C(), who = S().name ? `Ready, ${S().name}?` : "Ready?";
    $("ready").innerHTML = "";
    const d = mk("div", ""); d.style.fontSize = ".6em";
    if (c.type === "most") d.append("Chant ", mk("b", "", "as many cards"), " as you can in ", mk("b", "", fmtSecs(c.seconds)), "!");
    else d.append("Chant ", mk("b", "", `${c.cards} cards`), " in ", mk("b", "", fmtSecs(c.raceSeconds)), "!");
    const how = mk("div", "chant-how", "Say each card out loud, then press Next (or the space bar).");
    $("ready").append(mk("div", "", `📣 ${who}`), d, how);
    const lim = c.type === "most" ? c.seconds : c.raceSeconds;
    $("clock").textContent = fmtClock(lim * 1000);
    $("num").textContent = c.type === "race" ? `0 / ${c.cards}` : "0 cards";
    const mine = (data.chants || []).filter(sameChant);
    if (!mine.length) $("best").textContent = "Press Start when you're ready.";
    else if (c.type === "most") $("best").textContent = `Best: ${Math.max(...mine.map((x) => x.n))} cards · ${mine.length} tr${mine.length === 1 ? "y" : "ies"} so far`;
    else { const done = mine.filter((x) => x.finished); $("best").textContent = done.length ? `Best time: ${fmtDur(Math.min(...done.map((x) => x.ms)))} · ${mine.length} tr${mine.length === 1 ? "y" : "ies"} so far` : `Best: ${Math.max(...mine.map((x) => x.n))} of ${c.cards} · ${mine.length} tr${mine.length === 1 ? "y" : "ies"} so far`; }
  }
  function drawCard() {
    const p = chant.cur, box = $("problem");
    box.className = "problem chantcard"; box.hidden = false; box.textContent = "";
    box.append(mk("span", "", String(p.a)), mk("span", "op", p.sign), mk("span", "", String(p.b)), mk("span", "eq", "="), mk("span", "ans", String(p.ans)));
    box.style.animation = "none"; void box.offsetWidth; box.style.animation = "";
    $("words").hidden = !C().words;
    $("words").textContent = `${words(p.a)} ${OPWORD[p.sign]} ${words(p.b)} equals ${words(p.ans)}`;
    $("num").textContent = chant.goal ? `${chant.n} / ${chant.goal}` : `${chant.n} card${chant.n === 1 ? "" : "s"}`;
  }
  async function startChant() {
    $("b-settings").disabled = $("b-log").disabled = true; modesOff(true);
    $("go").textContent = "■ Stop"; $("go").classList.add("stop");
    $("ready").hidden = true;
    chant = { pending: true };
    for (const n of ["3", "2", "1"]) {
      if (!chant || !chant.pending) return;
      $("count3").hidden = false; $("count3").textContent = n;
      $("count3").style.animation = "none"; void $("count3").offsetWidth; $("count3").style.animation = "";
      tone(n === "1" ? 660 : 440, 0.15, "sine", 0.12);
      await new Promise((r) => setTimeout(r, 750));
    }
    if (!chant || !chant.pending) return;
    $("count3").hidden = true;
    const c = C(), base = chantDeck();
    const deck = c.order === "order" ? base : shuffle(base.slice());
    chant = { start: performance.now(), startAt: new Date().toISOString(), limitMs: (c.type === "most" ? c.seconds : c.raceSeconds) * 1000, goal: c.type === "race" ? c.cards : 0, n: 0, base, deck, i: 0, cur: deck[0], done: false, last: 0 };
    $("chantnext").hidden = false; $("chantnext").disabled = false;
    $("best").textContent = "Say it out loud, then Next ▶ (space bar).";
    drawCard();
    rafId = requestAnimationFrame(chantTick);
  }
  function chantTick() {
    if (!chant || chant.done || chant.pending) return;
    const left = chant.limitMs - (performance.now() - chant.start);
    $("clock").textContent = fmtClock(left);
    const frac = Math.max(0, left / chant.limitMs);
    $("timefill").style.width = `${frac * 100}%`;
    $("timebar").className = `timebar${frac < 0.15 ? " late" : frac < 0.35 ? " warn" : ""}`;
    if (left <= 0) { finishChant("time"); return; }
    rafId = requestAnimationFrame(chantTick);
  }
  function chantNext() {
    if (!chant || chant.done || chant.pending) return;
    const now = performance.now();
    if (now - chant.last < 250) return; // a double tap counts once
    chant.last = now;
    chant.n++;
    tone(660 + (chant.n % 5) * 60, 0.07, "sine", 0.08);
    if (chant.goal && chant.n >= chant.goal) { finishChant("all"); return; }
    chant.i++;
    if (chant.i >= chant.deck.length) { chant.deck = C().order === "order" ? chant.base : shuffle(chant.base.slice()); chant.i = 0; }
    chant.cur = chant.deck[chant.i];
    drawCard();
  }
  function finishChant(why) {
    if (!chant || chant.done) return;
    chant.done = true; cancelAnimationFrame(rafId);
    const c = C(), used = Math.min(chant.limitMs, performance.now() - chant.start);
    const finished = c.type === "race" ? chant.n >= chant.goal : why === "time";
    const mine = (data.chants || []).filter(sameChant);
    const att = { at: chant.startAt, type: c.type, n: chant.n, goal: chant.goal || null, limit: c.type === "most" ? c.seconds : c.raceSeconds, ms: Math.round(used),
      math: chantMath(), range: chantRange(), finished, stopped: why === "stopped" };
    data.chants = [...(data.chants || []), att];
    save();
    chant = null;
    $("chantnext").hidden = true; $("words").hidden = true;
    drawIdle();
    const record = c.type === "most" ? !att.stopped && mine.length && att.n > Math.max(...mine.map((x) => x.n))
      : att.finished && mine.some((x) => x.finished) && att.ms < Math.min(...mine.filter((x) => x.finished).map((x) => x.ms));
    const title = att.stopped ? "Stopped" : c.type === "race" ? (att.finished ? "🎆 You did them all!" : "⏰ Time's up!") : "⏰ Time's up!";
    panel(title, (body) => {
      const r = mk("div", "result");
      r.append(mk("div", "big", `${att.n} card${att.n === 1 ? "" : "s"}`),
        mk("div", "sub", c.type === "race" ? (att.finished ? `all ${att.goal} in ${fmtDur(att.ms)} (time allowed ${fmtDur(att.limit * 1000)})` : `of ${att.goal} · ${fmtDur(att.ms)}`) : `in ${fmtDur(att.ms)}`));
      if (record) r.appendChild(mk("span", "banner", c.type === "race" ? "New best time!" : "New record!"));
      body.appendChild(r);
      body.appendChild(mk("p", "hint", `Math: ${att.math} (${att.range})`)).style.textAlign = "center";
    }, (f, close) => { f.append(button("📒 Log", () => { close(); showLog(); }), button("▶ Play again", () => { close(); start(); }, "primary")); });
    if (!att.stopped && ((c.type === "race" && att.finished) || record)) { sndFanfare(record); fireworks(record); }
  }
  function modesOff(off) { document.querySelectorAll("#modes button").forEach((b) => { b.disabled = off; }); }
  function setMode(m) {
    if (game || tutor || chant) return;
    S().mode = m === "chant" ? "chant" : "answer"; save(); drawIdle();
  }

  // ---------------------------------------------------------------- the warm-up: explanation & practice
  // For each kind of problem chosen in Settings: a short animation with coloured circles (adding = putting groups
  // together, taking away = some fly off, times = rows of the same size, dividing = sharing into baskets), then two
  // practice problems with the circles to help. A wrong answer plays the animation with those numbers. Not logged.
  let tutor = null; // { run, wait: resolve fn for the answer, typed, ans }
  const COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6"];
  const OPS = { add: ["+", "Adding", "➕"], sub: ["−", "Taking away", "➖"], mul: ["×", "Times", "✖️"], div: ["÷", "Dividing", "➗"] };
  const sleep = (ms) => new Promise((r) => setTimeout(r, tutor && tutor.fast ? Math.min(ms, 60) : ms));
  class Aborted extends Error {}
  const alive = (run) => { if (!tutor || tutor.run !== run) throw new Aborted(); };

  function tutorView() {
    const t = $("tutor"); t.textContent = ""; t.hidden = false;
    const head = mk("div", "tut-head"), title = mk("span", "tut-title"), step = mk("span", "tut-step");
    head.append(title, step);
    const sc = mk("div", "tut-scene"), steps = mk("div", "tut-steps"), cap = mk("div", "tut-cap"), ask = mk("div", "tut-ask"), ctl = mk("div", "tut-ctl");
    steps.hidden = true;
    t.append(head, sc, steps, cap, ask, ctl);
    return { title, step, sc, steps, cap, ask, ctl };
  }
  const D = () => (innerWidth < 600 ? 30 : 40); // a circle's size
  function dot(sc, color, x, y, label) {
    const d = mk("div", "tdot"); d.style.background = color; d.style.width = d.style.height = `${D()}px`;
    d.style.left = `${x}px`; d.style.top = `${y}px`; if (label) d.textContent = label;
    sc.appendChild(d); requestAnimationFrame(() => d.classList.add("in"));
    return d;
  }
  const place = (d, x, y) => { d.style.left = `${x}px`; d.style.top = `${y}px`; };
  /** x positions for n circles in a row, centred in a width w (gap g). */
  const rowXs = (n, w, g) => { g = g || D() + 10; const start = (w - (n * g - 10)) / 2; return Array.from({ length: n }, (_, i) => start + i * g); };
  const capSet = (V, parts) => { V.cap.textContent = ""; parts.forEach((p) => V.cap.appendChild(typeof p === "string" ? document.createTextNode(p) : p)); };
  const num = (n, color) => { const e = mk("b", "n", String(n)); if (color) e.style.color = color; return e; };
  const ping = (i) => tone(520 + i * 40, 0.09, "sine", 0.09);

  /** The animated explanation of one problem: a sign b. */
  async function demo(V, op, a, b, run) {
    const sc = V.sc; sc.textContent = ""; const W = sc.clientWidth, H = sc.clientHeight, d = D();
    const c1 = COLORS[0], c2 = COLORS[1];
    if (op === "add") {
      capSet(V, [num(a, c1), " red circles…"]);
      const reds = rowXs(a, W / 2).map((x, i) => dot(sc, c1, x, H / 2 - d - 10));
      await sleep(900); alive(run);
      capSet(V, [num(a, c1), " red circles and ", num(b, c2), " blue circles."]);
      const blues = rowXs(b, W / 2).map((x) => dot(sc, c2, W / 2 + x, H / 2 - d - 10));
      await sleep(1200); alive(run);
      capSet(V, ["Put them together…"]);
      const all = reds.concat(blues), xs = rowXs(all.length, W, all.length > 10 ? d + 4 : d + 10);
      all.forEach((e, i) => place(e, xs[i], H / 2 - d / 2 + 10));
      await sleep(1000); alive(run);
      capSet(V, ["…and count them all: "]);
      for (let i = 0; i < all.length; i++) { all[i].textContent = String(i + 1); all[i].classList.add("counted"); ping(i); V.cap.appendChild(document.createTextNode(i ? `, ${i + 1}` : "1")); await sleep(420); alive(run); }
      capSet(V, [num(a, c1), " + ", num(b, c2), " = ", num(a + b)]);
    } else if (op === "sub") {
      capSet(V, ["Start with ", num(a, COLORS[2]), " green circles."]);
      const xs = rowXs(a, W, a > 10 ? d + 4 : d + 10);
      const all = xs.map((x) => dot(sc, COLORS[2], x, H / 2 - d / 2));
      await sleep(1200); alive(run);
      capSet(V, ["Take away ", num(b, c1), "…"]);
      for (let i = 0; i < b; i++) { const e = all[a - 1 - i]; e.style.background = c1; await sleep(250); e.classList.add("gone"); tone(300 - i * 15, 0.1, "triangle", 0.06); await sleep(350); alive(run); }
      await sleep(400); alive(run);
      capSet(V, ["Count what's left: "]);
      for (let i = 0; i < a - b; i++) { all[i].textContent = String(i + 1); all[i].classList.add("counted"); ping(i); V.cap.appendChild(document.createTextNode(i ? `, ${i + 1}` : "1")); await sleep(420); alive(run); }
      if (a - b === 0) V.cap.appendChild(document.createTextNode("nothing! (0)"));
      capSet(V, [num(a), " − ", num(b, c1), " = ", num(a - b, COLORS[2])]);
    } else if (op === "mul") {
      capSet(V, [num(a), " rows, with ", num(b), " circles in each row."]);
      const rows = [], gy = Math.min(d + 10, (H - 20) / a), xs = rowXs(b, W, d + 10);
      for (let r = 0; r < a; r++) {
        const y = (H - a * gy) / 2 + r * gy;
        rows.push(xs.map((x) => dot(sc, COLORS[r % COLORS.length], x, y)));
        tone(400 + r * 60, 0.12, "sine", 0.08);
        await sleep(650); alive(run);
      }
      capSet(V, ["Count by ", num(b), "s: "]);
      for (let r = 0; r < a; r++) {
        rows[r].forEach((e) => e.classList.add("counted")); rows[r][b - 1].textContent = String((r + 1) * b);
        V.cap.appendChild(document.createTextNode(r ? `, ${(r + 1) * b}` : String(b))); ping(r * 2); await sleep(650); alive(run);
      }
      capSet(V, [num(a), " × ", num(b), " = ", num(a * b)]);
    } else {
      const q = a / b;
      capSet(V, ["Share ", num(a), " circles into ", num(b), " baskets."]);
      const cols = Math.min(a, 8), xs = rowXs(cols, W, d + 6);
      const all = Array.from({ length: a }, (_, i) => dot(sc, COLORS[3], xs[i % cols], 8 + Math.floor(i / cols) * (d + 6)));
      const bw = Math.min(150, (W - 20) / b - 10), bx = rowXs(b, W, bw + 10), by = H - Math.min(H * 0.48, d * 2 + 30);
      const baskets = bx.map((x) => { const k = mk("div", "tbasket"); k.style.left = `${x}px`; k.style.top = `${by}px`; k.style.width = `${bw}px`; k.style.height = `${H - by - 6}px`; sc.appendChild(k); return k; });
      await sleep(1100); alive(run);
      capSet(V, ["One for each basket, again and again…"]);
      const per = Math.max(1, Math.floor((bw - 6) / (d * 0.62)));
      for (let i = 0; i < a; i++) {
        const k = i % b, n = Math.floor(i / b), e = all[a - 1 - i];
        e.style.width = e.style.height = `${d * 0.6}px`;
        place(e, bx[k] + 4 + (n % per) * d * 0.62, by + 6 + Math.floor(n / per) * d * 0.62);
        e.style.background = COLORS[k % COLORS.length]; tone(500 + k * 80, 0.06, "sine", 0.06);
        await sleep(a > 20 ? 160 : 260); alive(run);
      }
      await sleep(500); alive(run);
      capSet(V, ["Each basket has ", num(q), "."]);
      baskets.forEach((k) => { k.classList.add("counted"); const l = mk("div", "tbasklab", String(q)); k.appendChild(l); });
      await sleep(1000); alive(run);
      capSet(V, [num(a), " ÷ ", num(b), " = ", num(q)]);
    }
    await sleep(1300); alive(run);
  }

  /**
   * The circles for a practice problem, to drag (mouse, or a finger on an iPad) into baskets:
   *  adding — both groups into one "All together" basket; taking away — b of them into the "Take away" box;
   *  times — b into each of the a baskets; dividing — share them fairly between the b baskets.
   * Each basket shows how many it holds. The answer is still typed on the keypad.
   */
  function picture(V, op, a, b) {
    const sc = V.sc; sc.textContent = ""; const W = sc.clientWidth, H = sc.clientHeight, d = D(), sm = Math.round(d * 0.62);
    const bh = Math.max(d * 2 + 14, Math.round(H * 0.4)), by = H - bh - 6;
    const baskets = [];
    const basket = (x, w, label, opts) => {
      const k = mk("div", `tbasket${opts && opts.take ? " take" : ""}`);
      Object.assign(k.style, { left: `${x}px`, top: `${by}px`, width: `${w}px`, height: `${bh}px` });
      const lab = mk("div", "tbasklab", "0"), name = mk("div", "tbaskname", label);
      k.append(lab, name); sc.appendChild(k);
      const B = { el: k, lab, x, y: by, w, h: bh, dots: [], cap: (opts && opts.cap) || 0, want: (opts && opts.want) || 0 };
      baskets.push(B); return B;
    };
    // the baskets
    if (op === "add") basket(Math.max(8, W * 0.15), Math.min(W - 16, W * 0.7), "All together");
    else if (op === "sub") basket(W - Math.min(240, W * 0.42) - 8, Math.min(240, W * 0.42), `Take away ${b}`, { take: true, cap: b });
    else if (op === "mul") { const bw = Math.min(170, (W - 20) / a - 10); rowXs(a, W, bw + 10).forEach((x) => basket(x, bw, `${b} here`, { cap: b })); }
    else { const bw = Math.min(170, (W - 20) / b - 10); rowXs(b, W, bw + 10).forEach((x) => basket(x, bw, "")); }
    // the circles, in a pile above the baskets
    const colors = op === "add" ? [...Array(a).fill(COLORS[0]), ...Array(b).fill(COLORS[1])] : Array(op === "mul" ? a * b : a).fill(op === "sub" ? COLORS[2] : COLORS[3]);
    const room = op === "sub" ? W - Math.min(240, W * 0.42) - 24 : W, perRow = Math.max(1, Math.min(colors.length, Math.floor((room - 10) / (d + 6)), 12));
    const homes = [];
    colors.forEach((c, i) => {
      let x, y;
      if (op === "add") { // the two groups side by side
        const isRed = i < a, n = isRed ? i : i - a, cnt = isRed ? a : b, per = Math.min(cnt, 5);
        const gx = rowXs(per, W / 2, d + 6);
        x = (isRed ? 0 : W / 2) + gx[n % per]; y = 8 + Math.floor(n / per) * (d + 6);
      } else { const xs = rowXs(perRow, room, d + 6); x = xs[i % perRow]; y = 8 + Math.floor(i / perRow) * (d + 6); }
      homes.push([x, y]);
      const e = dot(sc, c, x, y); e.classList.add("drag"); e.dataset.i = String(i);
      grab(e);
    });
    function layout(B) {
      const per = Math.max(1, Math.floor((B.w - 8) / (sm + 3)));
      B.dots.forEach((e, n) => { e.style.width = e.style.height = `${sm}px`; place(e, B.x + 5 + (n % per) * (sm + 3), B.y + 22 + Math.floor(n / per) * (sm + 3)); });
      B.lab.textContent = B.cap ? `${B.dots.length} / ${B.cap}` : String(B.dots.length);
      B.el.classList.toggle("full", !!B.cap && B.dots.length >= B.cap);
      B.el.classList.toggle("counted", B.dots.length > 0);
    }
    function grab(e) {
      let ox = 0, oy = 0, from = null, moved = false;
      e.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        e.setPointerCapture(ev.pointerId);
        from = baskets.find((B) => B.dots.includes(e)) || null;
        if (from) { from.dots.splice(from.dots.indexOf(e), 1); layout(from); }
        e.style.width = e.style.height = `${d}px`;
        const r = sc.getBoundingClientRect();
        ox = ev.clientX - r.left - parseFloat(e.style.left); oy = ev.clientY - r.top - parseFloat(e.style.top);
        if (from) { ox = d / 2; oy = d / 2; }
        e.classList.add("dragging"); moved = false;
        e.style.left = `${ev.clientX - r.left - ox}px`; e.style.top = `${ev.clientY - r.top - oy}px`;
      });
      e.addEventListener("pointermove", (ev) => {
        if (!e.classList.contains("dragging")) return;
        const r = sc.getBoundingClientRect();
        e.style.left = `${Math.max(-d / 2, Math.min(W - d / 2, ev.clientX - r.left - ox))}px`;
        e.style.top = `${Math.max(-d / 2, Math.min(H - d / 2, ev.clientY - r.top - oy))}px`;
        moved = true;
        const cx = parseFloat(e.style.left) + d / 2, cy = parseFloat(e.style.top) + d / 2;
        baskets.forEach((B) => B.el.classList.toggle("over", cx >= B.x && cx <= B.x + B.w && cy >= B.y && cy <= B.y + B.h));
      });
      const drop = () => {
        if (!e.classList.contains("dragging")) return;
        e.classList.remove("dragging");
        baskets.forEach((B) => B.el.classList.remove("over"));
        const cx = parseFloat(e.style.left) + d / 2, cy = parseFloat(e.style.top) + d / 2;
        const B = baskets.find((k) => cx >= k.x && cx <= k.x + k.w && cy >= k.y && cy <= k.y + k.h);
        if (B && !(B.cap && B.dots.length >= B.cap)) { B.dots.push(e); layout(B); tone(560 + B.dots.length * 30, 0.08, "sine", 0.08); return; }
        if (B) tone(200, 0.12, "triangle", 0.06); // that basket is full
        // not in a basket: back to its place in the pile (a tap does the same)
        const [hx, hy] = homes[Number(e.dataset.i)]; place(e, hx, hy);
      };
      e.addEventListener("pointerup", drop);
      e.addEventListener("pointercancel", drop);
    }
  }
  const DEMO = { add: [3, 2], sub: [6, 2], mul: [3, 4], div: [12, 3] };
  function practiceNums(op) {
    if (op === "add") return [rnd(1, 5), rnd(1, 5)];
    if (op === "sub") { const a = rnd(3, 9); return [a, rnd(1, a - 1)]; }
    if (op === "mul") return [rnd(2, 4), rnd(2, 5)];
    const b = rnd(2, 4), q = rnd(2, 4); return [b * q, b];
  }
  const answerOf = (op, a, b) => (op === "add" ? a + b : op === "sub" ? a - b : op === "mul" ? a * b : a / b);

  function tutorType(d) {
    const t = tutor; if (!t || !t.wait) return;
    if (d === "del") t.typed = t.typed.slice(0, -1);
    else if (d === "ok") { if (t.typed !== "") { const w = t.wait; t.wait = null; w(Number(t.typed)); } return; }
    else if (t.typed.length < 3) t.typed += d;
    if (t.drawAsk) t.drawAsk();
  }
  /** Waits for an answer typed on the keypad (or keyboard). */
  function askFor(V, op, a, b, run) { return askParts(V, [a, OPS[op][0], b, "=", "?"], run); }
  /** Waits for an answer typed into the "?" of a line such as [9, "+", "?", "=", 10]. */
  function askParts(V, parts, run) {
    tutor.typed = "";
    tutor.drawAsk = () => {
      V.ask.textContent = "";
      parts.forEach((p) => {
        if (p === "?") V.ask.appendChild(mk("span", `answer${tutor.typed ? "" : " empty"}`, tutor.typed));
        else V.ask.appendChild(mk("span", p === "=" ? "eq" : "+−×÷".includes(String(p)) ? "op" : "", String(p)));
      });
    };
    tutor.drawAsk();
    V.ask.className = "tut-ask problem";
    $("pad").setAttribute("aria-disabled", "false");
    return new Promise((res) => { tutor.wait = res; }).then((v) => { alive(run); $("pad").setAttribute("aria-disabled", "true"); return v; });
  }

  // ---------------------------------------------------------------- "Make 10": an adding trick
  // 9 + 4: 9 needs 1 more to make 10, so break the 4 into 1 and 3 → 9 + 1 + 3 → 10 + 3 = 13.
  // Shown with a ten-frame (two rows of five spots): the red circles sit in it, and blue ones fill the empty spots.
  const M10_DEMO = [9, 4];
  function make10Nums() { const a = rnd(6, 9); return [a, rnd(11 - a, 9)]; } // always goes past 10
  /** Draws the ten-frame with a red circles and b blue ones beside it. */
  function tenFrame(V, a, b) {
    const sc = V.sc; sc.textContent = ""; const W = sc.clientWidth, H = sc.clientHeight, d = D(), g = d + 10;
    const fw = 5 * g + 14, fh = 2 * g + 14, fx = Math.max(8, Math.round(W * 0.42 - fw)), fy = Math.round((H - fh) / 2);
    const frame = mk("div", "tframe"); Object.assign(frame.style, { left: `${fx}px`, top: `${fy}px`, width: `${fw}px`, height: `${fh}px` });
    const flab = mk("div", "tbasklab tframelab", ""); flab.hidden = true; frame.appendChild(flab);
    sc.appendChild(frame);
    const slots = Array.from({ length: 10 }, (_, i) => {
      const x = fx + 7 + (i % 5) * g + 5, y = fy + 7 + Math.floor(i / 5) * g + 5;
      const e = mk("div", "tslot"); Object.assign(e.style, { left: `${x}px`, top: `${y}px`, width: `${d}px`, height: `${d}px` }); sc.appendChild(e);
      return { x, y, el: e, dot: null };
    });
    const bx0 = fx + fw + Math.max(24, W * 0.06), per = Math.max(1, Math.min(5, Math.floor((W - bx0 - 8) / (d + 8))));
    const homes = Array.from({ length: b }, (_, i) => [bx0 + (i % per) * (d + 8), Math.round(H / 2 - d - 4) + Math.floor(i / per) * (d + 8)]);
    return { W, H, d, fx, fy, fw, fh, frame, flab, slots, homes, bx0 };
  }
  const putIn = (F, e, i) => { F.slots[i].dot = e; place(e, F.slots[i].x, F.slots[i].y); F.slots[i].el.classList.remove("need"); };
  const tenLabel = (F) => { const n = F.slots.filter((s) => s.dot).length; F.flab.hidden = n === 0; F.flab.textContent = n === 10 ? "10!" : String(n); F.frame.classList.toggle("full", n === 10); };
  function stepLines(V, lines) { V.steps.hidden = false; V.steps.textContent = ""; lines.forEach((l, i) => { const r = mk("div", i === lines.length - 1 && lines.length > 1 ? "tstep new" : "tstep"); if (i) r.appendChild(mk("span", "eq", "=")); l.forEach((p) => r.appendChild(typeof p === "string" ? document.createTextNode(p) : p)); V.steps.appendChild(r); }); }
  const RED = () => COLORS[0], BLUE = () => COLORS[1];

  /** The animation: a + b, making 10 first. */
  async function demoMake10(V, a, b, run) {
    const need = 10 - a, rest = b - need, F = tenFrame(V, a, b), d = F.d;
    capSet(V, ["A ten-frame holds ", num(10), " circles."]); stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())]]);
    await sleep(900); alive(run);
    const reds = [];
    for (let i = 0; i < a; i++) { const e = dot(V.sc, RED(), F.slots[i].x, F.slots[i].y); F.slots[i].dot = e; reds.push(e); ping(i); await sleep(170); alive(run); }
    tenLabel(F);
    capSet(V, [num(a, RED()), " red circles. ", num(need), need === 1 ? " spot is" : " spots are", " empty."]);
    for (let i = a; i < 10; i++) F.slots[i].el.classList.add("need");
    await sleep(1400); alive(run);
    capSet(V, ["Add ", num(b, BLUE()), " blue circles."]);
    const blues = F.homes.map(([x, y]) => dot(V.sc, BLUE(), x, y));
    await sleep(1300); alive(run);
    // break b into need + rest
    capSet(V, [num(a, RED()), " needs ", num(need), " more to make 10. So break ", num(b, BLUE()), " into ", num(need), " and ", num(rest), "."]);
    blues.forEach((e, i) => { if (i < need) { e.classList.add("counted"); place(e, F.homes[i][0] - 6, F.homes[i][1] - d * 0.6); } });
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())], [num(a, RED()), " + ", num(need, BLUE()), " + ", num(rest, BLUE())]]);
    tone(660, 0.12, "sine", 0.08);
    await sleep(2600); alive(run);
    // the need ones jump into the frame
    capSet(V, ["Fill the ten-frame: ", num(a, RED()), " + ", num(need, BLUE()), " = ", num(10)]);
    for (let i = 0; i < need; i++) { blues[i].classList.remove("counted"); putIn(F, blues[i], a + i); tone(560 + i * 60, 0.09, "sine", 0.08); await sleep(450); alive(run); }
    tenLabel(F); sndRight();
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())], [num(a, RED()), " + ", num(need, BLUE()), " + ", num(rest, BLUE())], [num(10), " + ", num(rest, BLUE())]]);
    await sleep(1800); alive(run);
    // count on from 10
    capSet(V, ["10 + ", num(rest, BLUE()), " is easy — count on from 10: "]);
    for (let i = 0; i < rest; i++) { const e = blues[need + i]; e.textContent = String(11 + i); e.classList.add("counted"); ping(i + 4); V.cap.appendChild(document.createTextNode(i ? `, ${11 + i}` : "11")); await sleep(520); alive(run); }
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())], [num(a, RED()), " + ", num(need, BLUE()), " + ", num(rest, BLUE())], [num(10), " + ", num(rest, BLUE())], [num(a + b)]]);
    capSet(V, [num(a, RED()), " + ", num(b, BLUE()), " = ", num(a + b)]);
    await sleep(1800); alive(run);
  }

  /**
   * Practice, in steps: the ten-frame with a reds and b blues to drag into it (mouse or finger), and three small
   * questions — how many to make 10? b = need + ? — 10 + rest = ? A wrong answer gives a hint; a second one shows it.
   */
  async function practiceMake10(V, a, b, run) {
    const need = 10 - a, rest = b - need, F = tenFrame(V, a, b), d = F.d;
    for (let i = 0; i < a; i++) { F.slots[i].dot = dot(V.sc, RED(), F.slots[i].x, F.slots[i].y); }
    for (let i = a; i < 10; i++) F.slots[i].el.classList.add("need");
    tenLabel(F);
    let canDrag = true;
    const blues = F.homes.map(([x, y], i) => { const e = dot(V.sc, BLUE(), x, y); e.classList.add("drag"); e.dataset.i = String(i); dragM10(e); return e; });
    function inFrame(e) { return F.slots.findIndex((s) => s.dot === e); }
    function dragM10(e) {
      let ox = 0, oy = 0;
      e.addEventListener("pointerdown", (ev) => {
        if (!canDrag) return;
        ev.preventDefault(); e.setPointerCapture(ev.pointerId);
        const k = inFrame(e); if (k >= 0) { F.slots[k].dot = null; F.slots[k].el.classList.add("need"); tenLabel(F); }
        const r = V.sc.getBoundingClientRect();
        ox = ev.clientX - r.left - parseFloat(e.style.left); oy = ev.clientY - r.top - parseFloat(e.style.top);
        e.classList.add("dragging");
      });
      e.addEventListener("pointermove", (ev) => {
        if (!e.classList.contains("dragging")) return;
        const r = V.sc.getBoundingClientRect();
        e.style.left = `${Math.max(-d / 2, Math.min(F.W - d / 2, ev.clientX - r.left - ox))}px`;
        e.style.top = `${Math.max(-d / 2, Math.min(F.H - d / 2, ev.clientY - r.top - oy))}px`;
        const cx = parseFloat(e.style.left) + d / 2, cy = parseFloat(e.style.top) + d / 2;
        F.frame.classList.toggle("over", cx >= F.fx && cx <= F.fx + F.fw && cy >= F.fy && cy <= F.fy + F.fh);
      });
      const drop = () => {
        if (!e.classList.contains("dragging")) return;
        e.classList.remove("dragging"); F.frame.classList.remove("over");
        const cx = parseFloat(e.style.left) + d / 2, cy = parseFloat(e.style.top) + d / 2;
        if (cx >= F.fx - 10 && cx <= F.fx + F.fw + 10 && cy >= F.fy - 10 && cy <= F.fy + F.fh + 10) {
          const k = F.slots.findIndex((s) => !s.dot);
          if (k >= 0) { putIn(F, e, k); tenLabel(F); tone(560 + k * 30, 0.08, "sine", 0.08); if (k === 9) sndRight(); return; }
          tone(200, 0.12, "triangle", 0.06); // the ten-frame is full
        }
        const [hx, hy] = F.homes[Number(e.dataset.i)]; place(e, hx, hy);
      };
      e.addEventListener("pointerup", drop); e.addEventListener("pointercancel", drop);
    }
    /** One step: ask until right (a hint after the first miss, the answer after the second). */
    const step = async (parts, want, hint) => {
      for (let tries = 0; ; tries++) {
        const got = await askParts(V, parts, run);
        if (got === want) { sndRight(); V.ask.classList.add("right"); await sleep(700); alive(run); V.ask.className = "tut-ask"; return true; }
        sndWrong(); V.ask.classList.add("wrong");
        if (tries >= 1) { capSet(V, ["It's ", num(want), ". ", hint]); await sleep(2200); alive(run); V.ask.className = "tut-ask"; return false; }
        capSet(V, ["Not quite. ", hint]); await sleep(900); alive(run); V.ask.className = "tut-ask";
      }
    };
    let clean = true;
    // 1. how many to make 10?
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())]]);
    capSet(V, ["Step 1: how many more does ", num(a, RED()), " need to make 10? (Drag blue circles into the empty spots.)"]);
    clean = (await step([a, "+", "?", "=", 10], need, "Count the empty spots in the ten-frame.")) && clean;
    // the frame gets exactly `need` blues
    canDrag = false; blues.forEach((e) => e.classList.remove("drag"));
    F.slots.forEach((s, i) => { if (i >= a && s.dot) { s.dot = null; } });
    blues.forEach((e, i) => { if (i < need) putIn(F, e, a + i); else place(e, F.homes[i][0], F.homes[i][1]); });
    tenLabel(F);
    // 2. break b
    capSet(V, ["Step 2: break ", num(b, BLUE()), " into ", num(need), " and…?"]);
    clean = (await step([b, "=", need, "+", "?"], rest, `${b} take away ${need} leaves ${rest}.`)) && clean;
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())], [num(a, RED()), " + ", num(need, BLUE()), " + ", num(rest, BLUE())], [num(10), " + ", num(rest, BLUE())]]);
    // 3. 10 + rest
    capSet(V, ["Step 3: now it's easy! 10 + ", num(rest, BLUE()), " = ?"]);
    clean = (await step([10, "+", rest, "=", "?"], 10 + rest, `Count on from 10: ${Array.from({ length: rest }, (_, i) => 11 + i).join(", ")}.`)) && clean;
    blues.slice(need).forEach((e, i) => { e.textContent = String(11 + i); e.classList.add("counted"); });
    stepLines(V, [[num(a, RED()), " + ", num(b, BLUE())], [num(a, RED()), " + ", num(need, BLUE()), " + ", num(rest, BLUE())], [num(10), " + ", num(rest, BLUE())], [num(a + b)]]);
    capSet(V, [clean ? "Yes! " : "", "So ", num(a, RED()), " + ", num(b, BLUE()), " = ", num(a + b)]);
    await sleep(1800); alive(run);
  }

  async function runTutor(thenChallenge) {
    const run = Date.now();
    tutor = { run, typed: "", wait: null, fast: false };
    $("ready").hidden = true; $("problem").hidden = true; $("learn").hidden = true; $("fix").textContent = "";
    $("go").textContent = "■ Stop"; $("go").classList.add("stop");
    $("b-settings").disabled = $("b-log").disabled = true;
    $("best").textContent = "Watch, then try it yourself!";
    const V = tutorView();
    const ops = Object.keys(S().ops).filter((k) => S().ops[k]);
    const stages = []; ops.forEach((op) => { stages.push([op, false]); if (op === "add" && S().make10) stages.push([op, true]); });
    const again = mk("button", "btn", "↻ Show again"), skip = mk("button", "btn", thenChallenge ? "Skip to the challenge ▶▶" : "Skip ▶▶");
    again.type = skip.type = "button";
    let replay = null;
    again.addEventListener("click", () => { if (replay) replay(); });
    skip.addEventListener("click", () => { endTutor(); if (thenChallenge) start({ skipWarm: true }); });
    V.ctl.append(again, skip);
    try {
      for (let k = 0; k < stages.length; k++) {
        const [op, m10] = stages[k], [sign, name, icon] = OPS[op];
        V.title.textContent = m10 ? "🔟 Make 10 — an adding trick" : `${icon} ${name}`; V.step.textContent = `${k + 1} of ${stages.length}`;
        V.ask.textContent = ""; V.ask.className = "tut-ask"; V.steps.hidden = true;
        // watch (as often as wanted), then "Your turn"
        for (;;) {
          again.hidden = false; again.disabled = true; replay = null;
          if (m10) await demoMake10(V, M10_DEMO[0], M10_DEMO[1], run); else await demo(V, op, DEMO[op][0], DEMO[op][1], run);
          again.disabled = false;
          V.ask.textContent = "";
          const go = mk("button", "btn primary", "Your turn ▶"); go.type = "button";
          V.ask.appendChild(go);
          const choice = await new Promise((r) => { replay = () => r("again"); go.addEventListener("click", () => r("go")); tutor.cancel = () => r("stop"); });
          alive(run);
          V.ask.textContent = "";
          if (choice === "go") break;
        }
        replay = null; again.hidden = true; // (practice: the circles are there to count)
        if (m10) {
          for (let i = 0; i < 2; i++) {
            const [a, b] = make10Nums();
            V.title.textContent = `🔟 Make 10 — your turn (${i + 1} of 2)`;
            await practiceMake10(V, a, b, run);
          }
          V.steps.hidden = true;
          continue;
        }
        // two practice problems, with the circles to help
        for (let i = 0; i < 2; i++) {
          const [a, b] = practiceNums(op), want = answerOf(op, a, b);
          V.title.textContent = `${icon} ${name} — your turn (${i + 1} of 2)`;
          picture(V, op, a, b);
          capSet(V, op === "sub" ? [`Drag ${b} circle${b === 1 ? "" : "s"} into the take-away box. How many are left?`] : op === "div" ? [`Share the circles fairly: drag them into the ${b} baskets. How many in each?`] : op === "mul" ? [`Put ${b} circles in each basket. How many circles in all?`] : ["Drag all the circles into the basket. How many in all?"]);
          const got = await askFor(V, op, a, b, run);
          if (got === want) { sndRight(); V.ask.classList.add("right"); capSet(V, ["Yes! ", num(a), ` ${sign} `, num(b), " = ", num(want)]); await sleep(1300); alive(run); }
          else {
            sndWrong(); V.ask.classList.add("wrong"); capSet(V, ["Not quite — let's count it together."]); await sleep(1300); alive(run);
            V.ask.textContent = ""; V.ask.className = "tut-ask";
            await demo(V, op, a, b, run);
          }
          V.ask.className = "tut-ask";
        }
      }
      // done
      V.sc.textContent = ""; V.ask.textContent = ""; V.ctl.textContent = ""; V.steps.hidden = true;
      V.title.textContent = "🎉 Great warm-up!"; V.step.textContent = "";
      capSet(V, [thenChallenge ? "Now let's do the challenge!" : "You're ready for the challenge."]);
      sndFanfare(false);
      const go = mk("button", "go", "▶ Start the challenge"); go.type = "button";
      const back = mk("button", "btn", "Not now"); back.type = "button";
      V.ask.append(go, back);
      go.addEventListener("click", () => { endTutor(); start({ skipWarm: true }); });
      back.addEventListener("click", () => endTutor());
      $("go").hidden = true;
    } catch (e) { if (!(e instanceof Aborted)) console.error(e); }
  }
  function endTutor() {
    if (!tutor) return;
    tutor.run = -1; if (tutor.wait) { const w = tutor.wait; tutor.wait = null; w(NaN); } if (tutor.cancel) tutor.cancel();
    tutor = null;
    $("tutor").hidden = true; $("tutor").textContent = ""; $("go").hidden = false;
    drawIdle();
  }

  // ---------------------------------------------------------------- panels
  function panel(title, build, foot) {
    const ov = mk("div", "ov"), p = mk("div", "panel"), head = mk("header"), body = mk("div", "body");
    const close = () => { ov.remove(); document.removeEventListener("keydown", esc, true); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", esc, true);
    const x = mk("button", "", "Close"); x.type = "button"; x.addEventListener("click", close);
    head.append(mk("h2", "", title), x);
    p.append(head, body);
    if (foot) { const f = mk("div", "foot"); foot(f, close); p.appendChild(f); }
    ov.appendChild(p);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    build(body, close);
    return close;
  }
  const button = (label, fn, cls) => { const b = mk("button", `btn ${cls || ""}`, label); b.type = "button"; b.addEventListener("click", fn); return b; };

  function showResult(att, got, before, g) {
    panel(att.perfect ? "🏆 Perfect!" : att.finished ? "🎆 You did them all!" : att.stopped ? "Stopped" : "⏰ Time's up!", (body) => {
      const r = mk("div", "result");
      r.append(mk("div", "big", `${att.right} right`), mk("div", "sub", `out of ${att.tried} tried · ${att.goal} to do · ${fmtDur(att.ms)}`));
      const badges = mk("div");
      if (att.perfect) badges.appendChild(mk("span", "banner", `Every one right in ${att.minutes} minute${att.minutes === 1 ? "" : "s"}!`));
      else if (att.finished) badges.appendChild(mk("span", "banner", `All ${att.goal} answered in time!`));
      if (before.tries && att.right > before.bestRight) badges.appendChild(mk("span", "banner", `New record! (before: ${before.bestRight})`));
      if (badges.childNodes.length) r.appendChild(badges);
      body.appendChild(r);
      if (got.length) {
        body.appendChild(mk("h3", "", got.length === 1 ? "New reward!" : `${got.length} new rewards!`)).style.textAlign = "center";
        const nr = mk("div", "newrew");
        got.forEach((id, i) => { const [, ic, nm, how] = rewardOf(id); const c = mk("div", "reward got"); c.style.animationDelay = `${0.3 + i * 0.25}s`; c.append(mk("div", "ic", ic), mk("div", "nm", nm), mk("div", "how", how)); nr.appendChild(c); });
        body.appendChild(nr);
      }
      if (att.misses.length) {
        const m = mk("p", "misses"); m.textContent = `To practise: ${att.misses.slice(0, 12).map((x) => x.replace(/ \(said .*\)/, "")).join(" · ")}${att.misses.length > 12 ? " …" : ""}`;
        body.appendChild(m);
      }
    }, (f, close) => { f.append(button("📒 Log", () => { close(); showLog(); }), button("▶ Play again", () => { close(); start(); }, "primary")); });
  }

  function showSettings() {
    const s = JSON.parse(JSON.stringify(S()));
    panel("⚙️ Settings", (body) => {
      const row = (label, ...els) => { const r = mk("div", "row"); r.append(mk("label", "", label), ...els); body.appendChild(r); return r; };
      const nm = mk("input"); nm.type = "text"; nm.value = s.name; nm.placeholder = "e.g. Ken"; nm.maxLength = 30; nm.addEventListener("input", () => { s.name = nm.value.trim(); });
      row("Player's name", nm);
      const opsBox = [];
      [["add", "+ Add"], ["sub", "− Take away"], ["mul", "× Times"], ["div", "÷ Divide"]].forEach(([k, l]) => {
        const c = mk("label", "chk"), i = mk("input"); i.type = "checkbox"; i.checked = !!s.ops[k];
        i.addEventListener("change", () => { s.ops[k] = i.checked; }); c.append(i, l); opsBox.push(c);
      });
      row("Problems", ...opsBox);
      const sel = (vals, cur, fn, fmt) => { const x = mk("select"); vals.forEach((v) => { const o = mk("option", "", fmt ? fmt(v) : String(v)); o.value = String(v); x.appendChild(o); }); x.value = String(cur); x.addEventListener("change", () => fn(/^\d+$/.test(x.value) ? Number(x.value) : x.value)); return x; };
      row("Add / take away with numbers up to", sel([10, 20, 50, 100], s.addMax, (v) => { s.addMax = v; }));
      row("Times / divide tables up to", sel([5, 10, 12], s.mulMax, (v) => { s.mulMax = v; }, (v) => `${v} × ${v}`));
      row("How many problems", sel([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], s.goal, (v) => { s.goal = v; }));
      row("Time", sel([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], s.minutes, (v) => { s.minutes = v; }, (v) => `${v} minute${v === 1 ? "" : "s"}`));
      const tg = (k, l) => { const c = mk("label", "chk"), i = mk("input"); i.type = "checkbox"; i.checked = !!s[k]; i.addEventListener("change", () => { s[k] = i.checked; }); c.append(i, l); return c; };
      row("Before the challenge", tg("warmup", "🎓 Explanation & practice first (circles show how each kind of problem works)"), tg("make10", "🔟 Include the \"Make 10\" adding trick (9 + 4 = 9 + 1 + 3 = 10 + 3)"));
      row("Extras", tg("sound", "🔊 Sounds"), tg("showFix", "Show the right answer after a mistake"), tg("autoCheck", "Check by itself when enough digits are typed"));
      // 📣 Chanting flashcards: its own math and challenge
      const c = s.chant;
      body.appendChild(mk("h3", "set-h", "📣 Chanting flashcards"));
      const cops = [];
      [["add", "+ Add"], ["sub", "− Take away"], ["mul", "× Times"], ["div", "÷ Divide"]].forEach(([k, l]) => {
        const lb = mk("label", "chk"), i = mk("input"); i.type = "checkbox"; i.checked = !!c.ops[k];
        i.addEventListener("change", () => { c.ops[k] = i.checked; }); lb.append(i, l); cops.push(lb);
      });
      row("Math to chant", ...cops);
      row("Add / take away with numbers up to", sel([10, 20, 50, 100], c.addMax, (v) => { c.addMax = v; }));
      row("Times / divide tables up to", sel([5, 10, 12], c.mulMax, (v) => { c.mulMax = v; }, (v) => `${v} × ${v}`));
      row("Only one number", sel([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], c.focus, (v) => { c.focus = v; }, (v) => (v ? `only the ${v}s (${v} × 1, ${v} × 2, … · ${v} + 0, ${v} + 1, …)` : "any numbers")));
      row("Order", sel(["mixed", "order"], c.order, (v) => { c.order = v; }, (v) => (v === "order" ? "In order (like a times table)" : "Mixed up")));
      const typ = sel(["most", "race"], c.type, (v) => { c.type = v; showT(); }, (v) => (v === "race" ? "Race: a number of cards before the time runs out" : "As many as you can in the time"));
      row("Challenge", typ);
      const rMost = row("Time", sel([30, 60, 120, 180, 300], c.seconds, (v) => { c.seconds = v; }, fmtSecs));
      const rCards = row("How many cards", sel([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], c.cards, (v) => { c.cards = v; }));
      const rRace = row("Time allowed", sel([30, 60, 90, 120, 180, 300, 600], c.raceSeconds, (v) => { c.raceSeconds = v; }, fmtSecs));
      const showT = () => { rMost.hidden = c.type !== "most"; rCards.hidden = rRace.hidden = c.type !== "race"; };
      showT();
      const wl = mk("label", "chk"), wi = mk("input"); wi.type = "checkbox"; wi.checked = c.words !== false; wi.addEventListener("change", () => { c.words = wi.checked; }); wl.append(wi, "Show the words under each card (five minus three equals two)");
      row("Extras", wl);
      body.appendChild(mk("p", "hint", "Subtraction never goes below zero, and division always comes out even. The log keeps each try with the settings it was played with. Switch between the challenge and chanting with the buttons above the problem."));
    }, (f, close) => { f.append(button("Cancel", close), button("Save", () => { data.settings = normSettings(s); save(); close(); drawIdle(); }, "primary")); });
  }

  function chartSvg(A) {
    const W = 800, H = 180, P = 26;
    const pts = A.slice(-40);
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "chart"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Right answers in each try");
    const max = Math.max(10, ...pts.map((x) => x.goal || 100));
    const X = (i) => P + (pts.length <= 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (pts.length - 1)), Y = (v) => H - P - (v / max) * (H - 2 * P);
    const el = (n, a) => { const e = document.createElementNS(svgNS, n); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); svg.appendChild(e); return e; };
    [0, 0.5, 1].forEach((f) => { el("line", { x1: P, x2: W - P, y1: Y(max * f), y2: Y(max * f), stroke: "#e3e6f3" }); const t = el("text", { x: 2, y: Y(max * f) + 4, "font-size": 11, fill: "#5d6488" }); t.textContent = String(Math.round(max * f)); });
    if (!pts.length) return svg;
    el("polyline", { points: pts.map((x, i) => `${X(i)},${Y(x.tried)}`).join(" "), fill: "none", stroke: "#93c5fd", "stroke-width": 2, "stroke-dasharray": "5 4" });
    el("polyline", { points: pts.map((x, i) => `${X(i)},${Y(x.right)}`).join(" "), fill: "none", stroke: "#4f46e5", "stroke-width": 3, "stroke-linejoin": "round" });
    pts.forEach((x, i) => { const c = el("circle", { cx: X(i), cy: Y(x.right), r: x.perfect ? 7 : 4.5, fill: x.perfect ? "#f59e0b" : x.finished ? "#ec4899" : "#4f46e5" }); const t = document.createElementNS(svgNS, "title"); t.textContent = `${new Date(x.at).toLocaleString()} — ${x.right} right of ${x.tried}`; c.appendChild(t); });
    return svg;
  }

  function showLog() {
    panel("📒 Log", (body) => {
      const draw = () => {
        body.textContent = "";
        const A = data.attempts, st = stats();
        const stbox = mk("div", "stats");
        [[st.tries, "tries"], [st.bestRight, "best (right)"], [st.totalRight.toLocaleString(), "right in all"], [st.finished, "all done in time"], [st.perfect, "perfect"], [st.streak, "days in a row (best)"]].forEach(([v, l]) => { const d = mk("div", "stat"); d.append(mk("b", "", String(v)), mk("span", "", l)); stbox.appendChild(d); });
        body.appendChild(stbox);
        body.appendChild(chartSvg(A));
        body.appendChild(mk("p", "hint", "Blue line: right answers · dashed: tried · pink dot: all done in time · gold dot: perfect. The last 40 tries."));
        const CH = data.chants || [];
        if (CH.length) {
          body.appendChild(mk("h3", "set-h", "📣 Chanting flashcards"));
          const ct = mk("table", "log"), chr = mk("tr");
          ["Date", "Time", "Challenge", "Cards", "Took", "Math", "", ""].forEach((h) => chr.appendChild(mk("th", "", h)));
          const cth = mk("thead"); cth.appendChild(chr); ct.appendChild(cth);
          const ctb = mk("tbody");
          [...CH].reverse().forEach((x) => {
            const d = new Date(x.at), tr = mk("tr");
            tr.append(mk("td", "", d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric", weekday: "short" })), mk("td", "", d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })),
              mk("td", "", x.type === "race" ? `${x.goal} in ${fmtDur(x.limit * 1000)}` : `most in ${fmtDur(x.limit * 1000)}`),
              mk("td", "num big", x.type === "race" ? `${x.n}/${x.goal}` : String(x.n)), mk("td", "num", fmtDur(x.ms)), mk("td", "", `${x.math} (${x.range})`),
              mk("td", "", x.stopped ? "■ stopped" : x.type === "race" && x.finished ? "🎆" : ""));
            const del = mk("td"); const db = button("✕", () => {
              if (!confirm(`Delete the chanting try from ${d.toLocaleString()}?`)) return;
              data.chants = data.chants.filter((y) => y.at !== x.at); data.deleted = [...(data.deleted || []), x.at]; save(); draw(); drawIdle();
            }, "danger"); db.title = "Delete this try"; db.style.padding = "2px 8px"; del.appendChild(db); tr.appendChild(del);
            ctb.appendChild(tr);
          });
          ct.appendChild(ctb); body.appendChild(ct);
          body.appendChild(mk("h3", "set-h", "🔢 The challenge"));
        }
        if (!A.length) { body.appendChild(mk("p", "hint", "No tries yet.")); return; }
        const t = mk("table", "log"), hr = mk("tr");
        ["Date", "Time", "Tried", "Right", "%", "Took", "Problems", "", ""].forEach((h) => hr.appendChild(mk("th", "", h)));
        const th = mk("thead"); th.appendChild(hr); t.appendChild(th);
        const tb = mk("tbody");
        [...A].reverse().forEach((x) => {
          const d = new Date(x.at), tr = mk("tr");
          tr.append(mk("td", "", d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric", weekday: "short" })), mk("td", "", d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })),
            mk("td", "num", `${x.tried}/${x.goal}`), mk("td", "num big", String(x.right)), mk("td", "num", x.tried ? `${Math.round((x.right / x.tried) * 100)}%` : "—"),
            mk("td", "num", fmtDur(x.ms)), mk("td", "", `${x.ops}`), mk("td", "", x.perfect ? "🏆" : x.finished ? "🎆" : x.stopped ? "■ stopped" : ""));
          const del = mk("td"); const db = button("✕", () => {
            if (!confirm(`Delete the try from ${d.toLocaleString()}? (Rewards already earned stay.)`)) return;
            data.attempts = data.attempts.filter((y) => y.at !== x.at); data.deleted = [...(data.deleted || []), x.at]; save(); draw(); drawIdle();
          }, "danger"); db.title = "Delete this try"; db.style.padding = "2px 8px"; del.appendChild(db); tr.appendChild(del);
          tb.appendChild(tr);
          if (x.misses && x.misses.length) {
            const mr = mk("tr"), mc = mk("td", "misses"); mc.colSpan = 9; mc.textContent = `Mistakes: ${x.misses.join(" · ")}`; mr.appendChild(mc); tb.appendChild(mr);
          }
        });
        t.appendChild(tb); body.appendChild(t);
      };
      draw();
    }, (f) => {
      f.append(button("🏁 Rewards", () => showRewards()), button("⬇ Download (CSV)", () => {
        const rows = [["date", "time", "tried", "right", "goal", "seconds", "minutes allowed", "problems", "range", "all done in time", "perfect", "stopped", "mistakes"]];
        data.attempts.forEach((x) => { const d = new Date(x.at); rows.push([d.toLocaleDateString("en-CA"), d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), x.tried, x.right, x.goal, Math.round(x.ms / 1000), x.minutes, x.ops, x.range, x.finished ? "yes" : "", x.perfect ? "yes" : "", x.stopped ? "yes" : "", (x.misses || []).join("; ")]); });
        const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })); a.download = "5-minute-math-log.csv"; a.click();
      }));
    });
  }

  function showRewards() {
    panel("🏁 Rewards", (body) => {
      const n = Object.keys(data.rewards).length;
      body.appendChild(mk("p", "hint", `${n} of ${ALL_REWARDS.length} collected.`));
      REWARDS.forEach(([title, list]) => {
        const g = mk("div", "rgroup"); g.appendChild(mk("h3", "", title));
        const grid = mk("div", "rgrid");
        list.forEach(([id, ic, nm, how]) => {
          const at = data.rewards[id], c = mk("div", `reward ${at ? "got" : "locked"}`);
          c.append(mk("div", "ic", ic), mk("div", "nm", at ? nm : "???"), mk("div", "how", at ? `Got it ${new Date(at).toLocaleDateString()}` : how));
          grid.appendChild(c);
        });
        g.appendChild(grid); body.appendChild(g);
      });
    });
  }

  function drawGarage() {
    const box = $("garage-icons"); box.textContent = "";
    const got = ALL_REWARDS.filter((r) => data.rewards[r[0]]);
    if (!got.length) box.appendChild(mk("span", "none", "Win cars, airplanes and big machines by playing!"));
    got.forEach(([, ic, nm]) => { const s = mk("span", "", ic); s.title = nm; box.appendChild(s); });
    $("garage-n").textContent = `${got.length} / ${ALL_REWARDS.length}`;
  }

  // ---------------------------------------------------------------- fireworks
  let fxRun = 0;
  function fireworks(big) {
    const cv = $("fx"), ctx = cv.getContext("2d");
    const run = ++fxRun;
    cv.hidden = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size();
    let label = null;
    if (big) { label = mk("div", "fxtext", "🏆 PERFECT! 🏆"); document.body.appendChild(label); }
    const W = () => innerWidth, H = () => innerHeight;
    const palette = big ? ["#ff3b3b", "#ffd700", "#00e5ff", "#7cff4f", "#ff4fd8", "#ffffff", "#ff9a1f", "#9d7bff"] : ["#ffd700", "#ff4fd8", "#00e5ff", "#7cff4f"];
    const rockets = [], sparks = [];
    const total = big ? 34 : 5, dur = big ? 9000 : 3200;
    let launched = 0;
    const t0 = performance.now();
    const launch = () => {
      const x = W() * (0.12 + Math.random() * 0.76);
      rockets.push({ x, y: H(), vx: (Math.random() - 0.5) * 1.5, vy: -(big ? 11 + Math.random() * 4 : 9 + Math.random() * 3), top: H() * (big ? 0.12 + Math.random() * 0.35 : 0.2 + Math.random() * 0.3), color: palette[(Math.random() * palette.length) | 0] });
      launched++;
    };
    const burst = (r) => {
      const n = big ? 110 + ((Math.random() * 60) | 0) : 60, ring = big && Math.random() < 0.4;
      const c2 = palette[(Math.random() * palette.length) | 0];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, sp = ring ? 4.6 : Math.random() * (big ? 6.5 : 4.8) + 0.8;
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 0.008 + Math.random() * 0.012, color: Math.random() < 0.3 ? c2 : r.color, glitter: big && Math.random() < 0.35 });
      }
      tone(120 + Math.random() * 80, 0.25, "triangle", 0.05);
    };
    const frame = (now) => {
      if (run !== fxRun) return;
      const el = now - t0;
      if (launched < total && el < dur - 1500 && Math.random() < (big ? 0.11 : 0.045)) launch();
      if (launched === 0) launch();
      ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(0, 0, W(), H());
      ctx.globalCompositeOperation = "lighter";
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.x += r.vx; r.y += r.vy; r.vy += 0.12;
        ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(r.x, r.y, 2.4, 0, 7); ctx.fill();
        if (r.y <= r.top || r.vy >= 0) { burst(r); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]; s.x += s.vx; s.y += s.vy; s.vx *= 0.985; s.vy = s.vy * 0.985 + 0.06; s.life -= s.decay;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        const a = s.glitter ? s.life * (0.4 + Math.random() * 0.6) : s.life;
        ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, big ? 2.6 : 2.2, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (el < dur || sparks.length || rockets.length) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, W(), H()); cv.hidden = true; if (label) label.remove(); }
    };
    requestAnimationFrame(frame);
    if (label) setTimeout(() => { if (run === fxRun && label) label.remove(); }, dur + 800);
  }

  // ---------------------------------------------------------------- set up
  function buildPad() {
    const pad = $("pad");
    ["7", "8", "9", "4", "5", "6", "1", "2", "3", "del", "0", "ok"].forEach((k) => {
      const b = mk("button", k === "ok" ? "k-ok" : k === "del" ? "k-del" : "", k === "del" ? "⌫" : k === "ok" ? "✓" : k);
      b.type = "button"; b.setAttribute("aria-label", k === "del" ? "Delete" : k === "ok" ? "Check" : k);
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); type(k); });
      pad.appendChild(b);
    });
  }
  function wire() {
    buildPad();
    $("go").addEventListener("click", () => (game || tutor || chant ? stop() : start()));
    document.querySelectorAll("#modes button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    $("chantnext").addEventListener("pointerdown", (e) => { e.preventDefault(); chantNext(); });
    $("learn").addEventListener("click", () => { if (!game && !tutor && !chant) { tone(1, 0.01, "sine", 0.0001); runTutor(false); } });
    $("b-settings").addEventListener("click", showSettings);
    $("b-log").addEventListener("click", showLog);
    $("garage").addEventListener("click", showRewards);
    $("garage").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showRewards(); } });
    document.addEventListener("keydown", (e) => {
      if (document.querySelector(".ov")) return;
      if (chant) {
        if ([" ", "Enter", "ArrowRight"].includes(e.key)) { e.preventDefault(); if (!e.repeat) chantNext(); }
        else if (e.key === "Escape") { e.preventDefault(); stop(); }
        return;
      }
      if (!game && !tutor) { if (e.key === "Enter" && document.activeElement === document.body) { e.preventDefault(); start(); } return; }
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); type(e.key); }
      else if (e.key === "Backspace") { e.preventDefault(); type("del"); }
      else if (e.key === "Enter") { e.preventDefault(); type("ok"); }
      else if (e.key === "Escape") { e.preventDefault(); stop(); }
    });
    window.addEventListener("resize", () => { const cv = $("fx"); if (!cv.hidden) { cv.width = innerWidth * Math.min(2, devicePixelRatio || 1); cv.height = innerHeight * Math.min(2, devicePixelRatio || 1); } });
  }
  function showApp() {
    $("boot").hidden = true; $("signin").hidden = true; $("noadmin").hidden = true; $("app").hidden = false;
    $("hello").textContent = S().name ? `${S().name}'s practice` : "";
    drawIdle(); drawGarage();
  }

  (async function boot() {
    try { storage = new SupabaseProvider(APP_CONFIG); await storage.init(); }
    catch (e) { $("boot").textContent = e.message; return; }
    const enter = async () => {
      // just for the administrator
      try {
        const { data: p } = await storage.client.from("profiles").select("is_admin").eq("user_id", storage.session.user.id).maybeSingle();
        if (!(p && p.is_admin)) { $("boot").hidden = true; $("signin").hidden = true; $("noadmin").hidden = false; return; }
      } catch (e) { /* no profiles table: the setup SQL isn't run, so there's only one user */ }
      $("boot").textContent = "Loading…";
      await load();
      wire();
      showApp();
    };
    if (storage.session) { enter(); return; }
    $("boot").hidden = true; $("signin").hidden = false;
    $("signin").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("signin-msg").textContent = "Signing in…";
      try { await storage.signIn($("em").value.trim(), $("pw").value); $("pw").value = ""; $("signin-msg").textContent = ""; $("signin").hidden = true; $("boot").hidden = false; enter(); }
      catch (err) { $("signin-msg").textContent = err.message; }
    });
  })();
  // for the settings' name in the heading
  const _save = save; save = function () { const r = _save(); const h = $("hello"); if (h) h.textContent = S().name ? `${S().name}'s practice` : ""; return r; };
})();
