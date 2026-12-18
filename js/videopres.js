// ===== Video Presentations =====
// A Presentation Calc tool made with "+ Add Scoring Tool → Video Presentations" (tool.video = true). It has everything a
// Presentation Calc has (groups, rubrics, Teacher / Audience / Peer QR forms, Scores, Console) plus a Videos section:
//   • a "Video links" QR form: a group member scans it, types their School ID and pastes the group's YouTube link
//     (videoform.html; one link per group, the latest one sent wins; server side: sql/video-links.sql)
//   • each group's link (sent on the form, or pasted here by hand)
//   • the player: a window GGO opens and keeps (put it on the other screen). ▶ plays a group's video in it; when a
//     video ends it stops and GGO shows "Next: Group N ▶".
// The Console of a Video Presentations tool has a Videos window with the same controls.
// Project data: project.videos = { [group]: { url, id, by, at, src: "form" | "hand", title } }, project.videoForm = { token, at }.
(function () {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; };
  const btn = (label, fn, cls, title) => { const x = mk("button", cls || "btn btn-ghost btn-small", label); x.type = "button"; if (title) x.title = title; x.addEventListener("click", (e) => { e.stopPropagation(); fn(e); }); return x; };
  const save = () => { try { if (typeof presFormsSave === "function") presFormsSave(); } catch (e) {} };
  const when = (iso) => (iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  const EVT = "ggo-video-state";
  /** The Videos section's heading line follows the links (x of y groups have a video). */
  const factsNow = (tool, project) => document.querySelectorAll(".pcp-sec-videos .pcp-secfacts").forEach((el) => { el.textContent = window.VideoPres.facts(tool, project); });

  /** The 11-character video id of a YouTube link, or null (the same rule as the server). */
  function videoId(u) {
    u = String(u || "").trim();
    if (!/^(https?:\/\/)?([a-z0-9-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(u)) return null;
    const m = u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/|\/v\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  const client = () => PresentationFormsModule._client();
  const explain = (error) => {
    const text = `${(error && error.code) || ""} ${(error && error.message) || ""}`;
    if (/PGRST20[25]|42P01|42883|schema cache|does not exist|Could not find/i.test(text)) return new Error("Supabase needs the video-links update: run sql/video-links.sql in Supabase (SQL Editor), then try again.");
    return new Error((error && error.message) || "Something went wrong.");
  };
  const links = (project) => { if (!project.videos || typeof project.videos !== "object") project.videos = {}; return project.videos; };
  const groupsOf = (tool, project) => ScoringModule.presentationGroups(tool.id, project.id);
  const members = (project, g) => (project.roster || []).filter((e) => String(e.group) === String(g)).sort((a, b) => (a.classNumber || 0) - (b.classNumber || 0)).map((e) => {
    const live = ((window.RosterModule && RosterModule.students) || []).find((s) => s.id === e.studentId);
    return (live ? live.name : e.name) || (e.classNumber ? `#${e.classNumber}` : "(unnamed)");
  });

  // ---------------------------------------------------------------- the QR form (server)
  function people(project) {
    const students = (window.RosterModule && RosterModule.students) || [];
    const byId = new Map(students.map((s) => [s.id, s]));
    const out = (project.roster || []).filter((e) => e.group).map((e) => {
      const live = byId.get(e.studentId);
      return { sid: String((live ? live.schoolId : e.schoolId) || "").trim(), name: (live ? live.name : e.name) || "", group: e.group };
    }).filter((p) => p.sid);
    if (!out.length) throw new Error("None of the students in the groups have a School ID yet (2 Student Groups).");
    const inGroups = new Set((project.roster || []).filter((e) => e.group).map((e) => e.studentId));
    students.forEach((s) => { const sid = String(s.schoolId || "").trim(); if (sid && !inGroups.has(s.id)) out.push({ sid, name: s.name || "", group: null }); });
    return out;
  }
  const urlFor = (token) => new URL(`videoform.html?c=${encodeURIComponent(token)}`, location.href).href;
  function showQr(project) {
    if (!project.videoForm) return;
    window.open(`presqr.html?k=video&u=${encodeURIComponent(urlFor(project.videoForm.token))}${typeof qrCourseQuery === "function" ? qrCourseQuery() : ""}`, "ggo-pres-qr", "width=480,height=620");
  }
  async function launch(tool, project) {
    const list = people(project);
    const token = PresentationFormsModule._newToken();
    const { error } = await client().from("vid_forms").insert({ token, title: `${project.name} — video links`, people: list });
    if (error) throw explain(error);
    project.videoForm = { token, at: new Date().toISOString() };
    save();
    return list.filter((p) => p.group).length;
  }
  /** The form follows the current groups (a student moved to another group sends for that group). */
  async function refreshPeople(project) {
    if (!project.videoForm) return;
    const { error } = await client().from("vid_forms").update({ people: people(project) }).eq("token", project.videoForm.token);
    if (error) throw explain(error);
  }
  async function closeForm(project) {
    if (!project.videoForm) return;
    const { error } = await client().from("vid_forms").delete().eq("token", project.videoForm.token);
    if (error) throw explain(error);
    project.videoForm = null;
    save();
  }
  /** Copies the links sent on the form in (a newer link replaces the group's link, also one pasted by hand). Returns how many changed. */
  async function getLinks(project) {
    if (!project.videoForm) return 0;
    try { await refreshPeople(project); } catch (e) { /* the links can still be read */ }
    const { data, error } = await client().from("vid_links").select("grp, url, video_id, name, submitted_at").eq("token", project.videoForm.token);
    if (error) throw explain(error);
    const L = links(project);
    let n = 0;
    (data || []).forEach((r) => {
      const cur = L[r.grp];
      if (cur && cur.at && new Date(cur.at) >= new Date(r.submitted_at)) return;
      L[r.grp] = { url: r.url, id: r.video_id, by: r.name || "", at: r.submitted_at, src: "form", title: cur && cur.id === r.video_id ? cur.title : "" };
      n++;
    });
    project.videoForm.syncedAt = new Date().toISOString();
    if (n) save();
    return n;
  }

  // ---------------------------------------------------------------- the player window
  const P = { win: null, toolId: null, projectId: null, group: null, status: "idle", title: "" };
  const emit = () => document.dispatchEvent(new CustomEvent(EVT));
  const SHELL = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>GradingGrid — video player</title><style>
    html,body{margin:0;height:100%;background:#000;overflow:hidden;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
    #p,#p iframe{position:fixed;inset:0;width:100%;height:100%;border:0}
    #cap{position:fixed;left:24px;top:20px;font-weight:700;font-size:28px;background:rgba(0,0,0,.6);padding:8px 18px;border-radius:10px;opacity:0;transition:opacity .8s;pointer-events:none;z-index:2}
    #cap.on{opacity:1}
    #idle{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;color:#8fb8c8}
    #idle b{font-size:30px;color:#fff}
  </style></head><body><div id="idle"><b>Video player</b><span>Move this window to the screen everyone sees.<br>Press ▶ in GradingGrid to play a group's video.</span></div><div id="p"></div><div id="cap"></div>
  <script>
    var player = null, want = null, api = false, capT = 0;
    function tell(type, v) { try { var d = player && player.getVideoData ? player.getVideoData() : null; opener && opener.VideoPres && opener.VideoPres._fromPlayer(type, v, d && d.title); } catch (e) {} }
    function cap(t) { var c = document.getElementById("cap"); c.textContent = t; c.className = t ? "on" : ""; clearTimeout(capT); capT = setTimeout(function () { c.className = ""; }, 4000); }
    function make(id) {
      if (api) player = new YT.Player("p", { videoId: id, playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 },
        events: { onReady: function (e) { e.target.playVideo(); tell("ready"); }, onStateChange: function (e) { tell("state", e.data); }, onError: function (e) { tell("error", e.data); } } });
      else { document.getElementById("p").innerHTML = '<iframe allow="autoplay; fullscreen; encrypted-media" allowfullscreen src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0"></iframe>'; tell("state", 1); }
    }
    window.onYouTubeIframeAPIReady = function () { api = true; if (want && !player) make(want); };
    window.ggoLoad = function (id, caption) {
      document.getElementById("idle").style.display = "none"; cap(caption || ""); document.title = caption || "Video";
      if (player && player.loadVideoById) player.loadVideoById(id);
      else if (window.YT && YT.Player) { api = true; make(id); }
      else if (document.querySelector("#p iframe")) make(id); // the plain player (the YouTube API didn't load)
      else { want = id; setTimeout(function () { if (!api && want === id && !document.querySelector("#p iframe")) make(id); }, 3500); }
    };
    window.ggoCmd = function (c) {
      if (!player || !player.getPlayerState) return;
      if (c === "toggle") { if (player.getPlayerState() === 1) player.pauseVideo(); else player.playVideo(); }
      else if (c === "restart") { player.seekTo(0, true); player.playVideo(); }
      else if (c === "stop") { player.stopVideo(); }
    };
    window.addEventListener("beforeunload", function () { tell("closed"); });
  <\/script><script src="https://www.youtube.com/iframe_api"><\/script></body></html>`;

  function playerWindow(make) {
    if (P.win && !P.win.closed) return P.win;
    if (!make) return null;
    const w = window.open("", "ggo-video-player", "width=1280,height=760");
    if (!w) { alert("The player window was blocked. Allow pop-ups for GradingGrid, then try again."); return null; }
    if (typeof w.ggoLoad !== "function") { w.document.open(); w.document.write(SHELL); w.document.close(); }
    P.win = w;
    return w;
  }
  /** The groups of a project with a link, in group order. */
  const queue = (toolId, projectId) => { const p = ScoringModule.getPresentationProject(toolId, projectId); if (!p) return []; const L = links(p); return ScoringModule.presentationGroups(toolId, projectId).filter((g) => L[g] && L[g].id); };

  function play(toolId, projectId, group) {
    const p = ScoringModule.getPresentationProject(toolId, projectId);
    const v = p && links(p)[group];
    if (!v || !v.id) return;
    const w = playerWindow(true);
    if (!w) return;
    Object.assign(P, { toolId, projectId, group: String(group), status: "loading", title: v.title || "" });
    const go = () => { try { w.ggoLoad(v.id, `Group ${group}${v.title ? " — " + v.title : ""}`); } catch (e) {} };
    if (typeof w.ggoLoad === "function") go(); else setTimeout(go, 300);
    try { window.focus(); } catch (e) {}
    emit();
  }
  function step(dir) {
    if (!P.toolId) return;
    const q = queue(P.toolId, P.projectId);
    if (!q.length) return;
    const i = q.findIndex((g) => String(g) === P.group);
    const j = i < 0 ? (dir > 0 ? 0 : q.length - 1) : i + dir;
    if (j < 0 || j >= q.length) return;
    play(P.toolId, P.projectId, q[j]);
  }
  const nextOf = (toolId, projectId) => { const q = queue(toolId, projectId); if (P.toolId !== toolId || P.projectId !== projectId || P.group == null) return q[0]; const i = q.findIndex((g) => String(g) === P.group); return i >= 0 ? q[i + 1] : q[0]; };
  function cmd(c) { const w = playerWindow(false); if (w && w.ggoCmd) w.ggoCmd(c); }
  // messages from the player window
  function fromPlayer(type, v, title) {
    if (type === "closed") { P.win = null; P.status = "idle"; }
    else if (type === "error") P.status = "error";
    else if (type === "state") P.status = v === 0 ? "ended" : v === 1 ? "playing" : v === 2 ? "paused" : v === 3 ? "loading" : P.status;
    if (title && P.toolId) {
      P.title = title;
      const p = ScoringModule.getPresentationProject(P.toolId, P.projectId);
      const L = p && links(p)[P.group];
      if (L && L.title !== title) { L.title = title; save(); }
    }
    emit();
  }

  // ---------------------------------------------------------------- the controls (Videos section and the Console's Videos window)
  /** The player bar: Now playing … · ⏮ ▶/⏸ ⟲ · Next: Group N ▶. Redraws itself when the player changes. */
  function playerBar(tool, project) {
    const bar = mk("div", "vp-bar");
    const draw = () => {
      if (!bar.isConnected && bar.dataset.drawn) { document.removeEventListener(EVT, draw); return; }
      bar.dataset.drawn = "1";
      bar.textContent = "";
      const mine = P.toolId === tool.id && P.projectId === project.id && P.group != null;
      const open = !!(P.win && !P.win.closed);
      const L = links(project);
      const nowBox = mk("div", "vp-now");
      if (mine) {
        const label = { loading: "Loading", playing: "Now playing", paused: "Paused", ended: "Finished", error: "Couldn't play", idle: "Player closed" }[P.status] || "Now playing";
        nowBox.append(mk("span", `vp-state vp-${P.status}`, label), mk("strong", "", ` Group ${P.group}`));
        const t = (L[P.group] && L[P.group].title) || P.title;
        if (t) nowBox.appendChild(mk("span", "vp-title", ` — ${t}`));
        if (P.status === "error") nowBox.appendChild(mk("span", "hint", " (the video may be private, deleted, or not allowed to play outside YouTube)"));
      } else nowBox.appendChild(mk("span", "hint", open ? "The player is open. Press ▶ on a group." : "The player opens in its own window: move it to the screen everyone sees."));
      const ctl = mk("div", "vp-ctl");
      if (!open) ctl.appendChild(btn("⧉ Open player window", () => { playerWindow(true); try { window.focus(); } catch (e) {} emit(); }, "btn btn-ghost btn-small", "Opens the player window (it stays open; GGO plays each video in it)"));
      if (mine && open) {
        ctl.appendChild(btn("⏮", () => step(-1), "btn btn-ghost btn-small", "The previous group's video"));
        ctl.appendChild(btn(P.status === "playing" ? "⏸ Pause" : "▶ Play", () => (P.status === "ended" ? play(P.toolId, P.projectId, P.group) : cmd("toggle")), "btn btn-ghost btn-small"));
        ctl.appendChild(btn("⟲ From the start", () => cmd("restart"), "btn btn-ghost btn-small"));
      }
      const nx = nextOf(tool.id, project.id);
      if (nx != null) {
        const b2 = btn(mine ? `Next: Group ${nx} ▶` : `▶ Start: Group ${nx}`, () => play(tool.id, project.id, nx), `btn btn-primary btn-small vp-next${mine && P.status === "ended" ? " vp-pulse" : ""}`, "Plays this group's video in the player window");
        ctl.appendChild(b2);
      } else if (mine) ctl.appendChild(mk("span", "hint", "That was the last video."));
      bar.append(nowBox, ctl);
    };
    document.addEventListener(EVT, draw);
    draw();
    return bar;
  }

  /** The table of groups: members, the link (sent or pasted here), who sent it, ▶. */
  function table(tool, project, say) {
    const wrap = mk("div", "vp-table-wrap");
    const t = mk("table", "vp-table");
    const hr = mk("tr");
    ["Group", "Members", "Video link", "", "Sent", ""].forEach((h) => hr.appendChild(mk("th", "", h)));
    t.appendChild(mk("thead")).appendChild(hr);
    const tb = t.appendChild(mk("tbody"));
    const L = links(project);
    const groups = groupsOf(tool, project);
    if (!groups.length) { wrap.appendChild(mk("p", "hint", "No groups yet: put the students in groups first (Student Groups).")); return wrap; }
    const rows = [];
    groups.forEach((g) => {
      const v = L[g];
      const tr = mk("tr"); tr.dataset.group = g;
      tr.appendChild(mk("td", "vp-g", String(g)));
      tr.appendChild(mk("td", "vp-mem", members(project, g).join(", ")));
      const inTd = mk("td", "vp-link");
      const inp = mk("input"); inp.type = "url"; inp.placeholder = "Paste a YouTube link…"; inp.value = (v && v.url) || ""; inp.setAttribute("aria-label", `Group ${g}'s video link`);
      inp.addEventListener("change", () => {
        const url = inp.value.trim();
        if (!url) { delete L[g]; save(); say(`Group ${g}: link removed.`); redrawRows(); return; }
        const id = videoId(url);
        if (!id) { say("That isn't a YouTube link (youtube.com/watch?v=…, youtu.be/…, or /shorts/…)."); inp.value = (L[g] && L[g].url) || ""; return; }
        L[g] = { url, id, by: "", at: new Date().toISOString(), src: "hand", title: L[g] && L[g].id === id ? L[g].title : "" };
        save(); say(`Group ${g}: link saved.`); redrawRows();
      });
      inTd.appendChild(inp);
      if (v && v.title) inTd.appendChild(mk("div", "vp-vtitle", v.title));
      tr.appendChild(inTd);
      const th = mk("td", "vp-thumb");
      if (v && v.id) { const img = mk("img"); img.src = thumb(v.id); img.alt = ""; img.loading = "lazy"; th.appendChild(img); }
      tr.appendChild(th);
      tr.appendChild(mk("td", "vp-sent", v ? (v.src === "hand" ? `by hand · ${when(v.at)}` : `${v.by || "?"} · ${when(v.at)}`) : "—"));
      const pl = mk("td", "vp-play");
      if (v && v.id) pl.appendChild(btn("▶", () => play(tool.id, project.id, g), "btn btn-primary btn-small", `Play Group ${g}'s video in the player window`));
      tr.appendChild(pl);
      tb.appendChild(tr);
      rows.push(tr);
    });
    const mark = () => {
      if (!t.isConnected && t.dataset.drawn) { document.removeEventListener(EVT, mark); return; }
      t.dataset.drawn = "1";
      rows.forEach((tr) => tr.classList.toggle("vp-cur", P.toolId === tool.id && P.projectId === project.id && P.group === String(tr.dataset.group)));
    };
    const redrawRows = () => { const fresh = table(tool, project, say); wrap.replaceWith(fresh); factsNow(tool, project); emit(); };
    document.addEventListener(EVT, mark);
    mark();
    const n = groups.filter((g) => L[g] && L[g].id).length;
    wrap.append(mk("p", "vp-count", `${n} of ${groups.length} groups have a video.`), t);
    return wrap;
  }

  /** The Video links QR form line: Launch New QR Code / Show QR Code · Get Links · Close QR Code. */
  function formLine(tool, project, say, redraw) {
    const line = mk("div", "vp-form pres-qf");
    line.appendChild(mk("strong", "vp-form-name", "Video links QR form"));
    const run = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { say(err.message); } b.disabled = false; };
    if (project.videoForm) {
      line.appendChild(mk("span", "jr-pad-task cmq-qr", "● QR open"));
      line.appendChild(btn("Show QR Code", () => showQr(project), "btn btn-primary btn-small"));
      line.appendChild(btn("Get Links", run(async () => { say("Getting links…"); const n = await getLinks(project); say(n ? `${n} new link(s).` : "No new links."); redraw(); }), "btn btn-primary btn-small", "Copies the links groups have sent"));
      line.appendChild(btn("Close QR Code", run(async () => {
        if (!confirm("Close the Video links QR code? Groups can no longer send links. The links sent so far are copied in first and stay here.")) return;
        try { await getLinks(project); } catch (e) {}
        await closeForm(project); say("QR code closed. The links stay."); redraw();
      }), "btn btn-ghost btn-small"));
      if (project.videoForm.syncedAt) line.appendChild(mk("span", "hint", `updated ${when(project.videoForm.syncedAt)}`));
    } else {
      line.appendChild(btn("Launch New QR Code", run(async () => { const n = await launch(tool, project); say(`The Video links form is open for ${n} student(s) in groups.`); showQr(project); redraw(); }), "btn btn-primary btn-small", "Opens a form group members scan to send their group's YouTube link"));
    }
    return line;
  }

  /** The Videos section (and the Console's Videos window): the form, the player, the groups. */
  const MSG = new Map(); // project id -> the last message (kept across redraws)
  function board(tool, project, onRedraw) {
    const box = mk("div", "vp-board");
    const msg = mk("p", "vp-msg", MSG.get(project.id) || "");
    const say = (t) => { MSG.set(project.id, t || ""); msg.textContent = t || ""; };
    const redraw0 = onRedraw || (() => { const fresh = board(tool, project); box.replaceWith(fresh); });
    const redraw = () => { redraw0(); factsNow(tool, project); };
    box.append(formLine(tool, project, say, redraw), msg, playerBar(tool, project), table(tool, project, say));
    // links sent since the last look come in by themselves (at most every 20 s)
    const f = project.videoForm;
    if (f && (!f.syncedAt || Date.now() - new Date(f.syncedAt) > 20000)) getLinks(project).then((n) => { if (n && box.isConnected) redraw(); }).catch(() => {});
    return box;
  }
  function section(tool, project) {
    const page = mk("div");
    page.appendChild(mk("p", "hint vp-intro", "Groups send their YouTube link with the Video links QR form (or paste it below). ▶ plays a video in the player window — keep that window on the screen everyone sees. When a video ends, press Next."));
    page.appendChild(board(tool, project));
    return page;
  }

  window.VideoPres = {
    isVideo: (tool) => !!(tool && tool.video),
    videoId, section, board, getLinks, play, next: () => step(1), prev: () => step(-1), cmd, urlFor,
    facts(tool, project) {
      const g = groupsOf(tool, project), L = links(project);
      return `${g.filter((x) => L[x] && L[x].id).length} of ${g.length} groups have a video${project.videoForm ? " · ● QR open" : ""}`;
    },
    state: () => ({ ...P, win: !!(P.win && !P.win.closed) }),
    _fromPlayer: fromPlayer,
  };
})();
