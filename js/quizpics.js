// ===== Pictures in quizzes (Picture blocks) =====
// A Picture block is a quiz note (kind "picture") that sits in an instructions unit with its questions:
//   { id, kind: "picture", at, q, pic: { fileId, name, w, h }, size: "s" | "m" | "l", text / rich: an optional caption }
// The picture lives in the teacher's Google Drive picture library (GradingGrid Class Material › Images — the same
// folder slideshows use). Choosing one gives it "anyone with the link can view" so students' phones, printouts and
// the quiz game can show it without signing in. QuizRich.show(note) draws it everywhere a note is drawn.
(function () {
  const SIZES = { s: "Small", m: "Medium", l: "Large" };
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const html = (note) => (window.QuizRich ? QuizRich.picture(note) : "");

  // ---------------------------------------------------------------- choosing a picture (the Drive picture library)
  /** Opens the picture library; onPick({ fileId, name, w, h }) after the picture is shared for viewing. */
  function pick(onPick) {
    const CMX = window.ClassMaterial;
    if (!CMX || !CMX.G || !CMX.Pics) { alert("Pictures need Class Material's Google Drive connection, which isn't loaded."); return; }
    const { G, Pics } = CMX;
    const ov = document.createElement("div");
    ov.className = "ggo-dlg ggo-dlg-big";
    ov.style.cssText = "position:fixed;inset:0;z-index:20020;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:3vh 3vw";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--card,#fff);color:var(--ink,#222);width:min(900px,96vw);max-height:92vh;border-radius:12px;border:2px solid var(--green,#2f5233);display:flex;flex-direction:column;overflow:hidden";
    ov.appendChild(box);
    const head = document.createElement("div"); head.style.cssText = "display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line,#ddd)";
    const h = document.createElement("h3"); h.textContent = "Choose a picture"; h.style.cssText = "margin:0;flex:1";
    const x = document.createElement("button"); x.type = "button"; x.className = "btn btn-ghost btn-small"; x.textContent = "Close"; x.addEventListener("click", () => ov.remove());
    head.append(h, x);
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;align-items:center;gap:10px;padding:10px 16px;flex-wrap:wrap";
    const up = document.createElement("input"); up.type = "file"; up.accept = "image/png,image/jpeg,image/gif,image/webp"; up.style.display = "none";
    const upb = document.createElement("button"); upb.type = "button"; upb.className = "btn btn-primary btn-small"; upb.textContent = "⬆ Upload a picture";
    const note = document.createElement("span"); note.style.cssText = "font-size:.88rem;color:var(--ink-soft,#666)";
    bar.append(upb, up, note);
    const grid = document.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding:0 16px 16px;overflow:auto";
    const foot = document.createElement("p"); foot.style.cssText = "margin:0;padding:8px 16px 12px;font-size:.8rem;color:var(--ink-soft,#666);border-top:1px solid var(--line,#ddd)";
    foot.textContent = "Pictures live in your Google Drive (GradingGrid Class Material › Images). A picture you put in a quiz is shared as “anyone with the link can view”, so students' phones, printouts and the quiz game can show it.";
    box.append(head, bar, grid, foot);
    document.body.appendChild(ov);
    const say = (t, bad) => { note.textContent = t || ""; note.style.color = bad ? "#b3261e" : ""; };
    const choose = async (f) => {
      say(`Sharing “${f.name}” for viewing…`);
      try {
        await G.call(`https://www.googleapis.com/drive/v3/files/${f.id}/permissions`, { method: "POST", body: { role: "reader", type: "anyone" } });
      } catch (e) { say("Your Google account doesn't allow link sharing, so students couldn't see this picture. (A school account's admin may have turned it off.)", true); return; }
      const ap = f.appProperties || {};
      ov.remove();
      onPick({ fileId: f.id, name: f.name, w: Number(ap.w) || 0, h: Number(ap.h) || 0 });
    };
    const load = async () => {
      say("Loading pictures…"); grid.textContent = "";
      try {
        const files = await Pics.list();
        say(files.length ? "Click a picture to use it." : "No pictures yet — upload one.");
        files.forEach((f) => {
          const card = document.createElement("button"); card.type = "button";
          card.style.cssText = "border:1.5px solid var(--line,#ddd);border-radius:8px;padding:6px;background:var(--card,#fff);color:inherit;cursor:pointer;text-align:center;font:inherit";
          const im = document.createElement("img"); im.alt = f.name; im.style.cssText = "width:100%;height:120px;object-fit:contain;background:var(--paper,#f6f5f1);border-radius:4px";
          Pics.url(f.id).then((u) => { im.src = u; }, () => {});
          const nm = document.createElement("div"); nm.textContent = f.name; nm.style.cssText = "font-size:.78rem;margin-top:4px;word-break:break-all";
          card.append(im, nm); card.addEventListener("click", () => choose(f));
          grid.appendChild(card);
        });
      } catch (e) { say(e.message, true); }
    };
    upb.addEventListener("click", () => up.click());
    up.addEventListener("change", async () => {
      const f = up.files[0]; up.value = ""; if (!f) return;
      say("Uploading…");
      try { const r = await Pics.upload(f); await choose({ id: r.id, name: r.name, appProperties: r.appProperties }); } catch (e) { say(e.message, true); }
    });
    (async () => {
      if (G.connected()) return load();
      say("");
      const c = document.createElement("button"); c.type = "button"; c.className = "btn btn-primary btn-small"; c.textContent = "Connect Google Drive";
      c.addEventListener("click", async () => { try { await G.connect(); c.remove(); load(); } catch (e) { say(e.message, true); } });
      bar.insertBefore(c, upb); upb.disabled = true;
      const iv = setInterval(() => { if (!ov.isConnected) clearInterval(iv); upb.disabled = !G.connected(); }, 800);
    })();
  }

  window.QuizPics = { html, pick, SIZES };
})();
