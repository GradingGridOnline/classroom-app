/* Tablet mode (Global Settings → Tablet mode), remembered on this device only.
   - css/tablet.css: finger-sized controls, one slim bar instead of the header and title rows.
   - Pop-out windows (timer, seating chart, QR codes, manual entry…) open as panels inside GGO: a tablet would open each
     one as a tab that covers GGO. window.open() is answered with the window of a frame, so the callers need no changes.
   - The browser's bars: gone when GGO is opened from the Home Screen (manifest.webmanifest); "Full screen" hides them
     for now. A web page can't hide them by itself. */
(function () {
  const root = document.documentElement, KEY = "ggo-tablet";
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const isOn = () => root.hasAttribute("data-tablet");
  const standalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const canFs = () => !standalone() && !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const toggleFs = () => { try { const p = fsEl() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (root.requestFullscreen || root.webkitRequestFullscreen).call(root); if (p && p.catch) p.catch(() => {}); } catch (e) {} };

  /* ---------- panels instead of pop-up windows ---------- */
  const panes = new Map(), nativeOpen = window.open.bind(window);
  let top = 20500, seq = 0;
  const TITLES = { "ggo-classroom-timer": "Classroom Timer", "ggo-seating-popout": "Seating Chart", "ggo-pres-qr": "QR code", "ggo-quiz-qr": "QR code", "ggo-paper-qr": "QR code", "ggo-email-qr": "QR code", "ggo-video-player": "Video player" };
  function closePane(p) {
    if (!panes.has(p.name)) return;
    panes.delete(p.name);
    try { p.win.dispatchEvent(new p.win.Event("beforeunload")); } catch (e) {} // a frame doesn't send it by itself; some windows save then
    p.box.remove();
  }
  function openPane(url, name, features) {
    const old = panes.get(name), num = (k, d) => { const m = new RegExp(k + "=(\\d+)").exec(features || ""); return m ? +m[1] : d; };
    if (old) { if (url) old.frame.src = url; old.box.style.zIndex = ++top; return old.win; }
    const W = innerWidth, H = innerHeight, w = num("width", 800), h = num("height", 600), big = w > W * .72 || h > H * .92;
    const box = mk("div", "tab-pane" + (big ? " tab-full" : "")), head = mk("div", "tab-panehead"), title = mk("b", "", TITLES[name] || ""), frame = mk("iframe");
    const bw = Math.min(w, W - 24), bh = Math.min(h + 46, H - 24), n = panes.size % 4;
    Object.assign(box.style, { width: bw + "px", height: bh + "px", left: Math.max(8, W - bw - 16 - n * 26) + "px", top: Math.max(8, Math.min(70 + n * 26, H - bh - 8)) + "px", zIndex: ++top });
    const max = mk("button", "tab-panebtn", "⤢"), x = mk("button", "tab-panebtn", "✕"), grip = mk("div", "tab-grip");
    max.type = x.type = "button"; max.title = "Fill the screen / back to a panel"; max.setAttribute("aria-label", max.title); x.title = "Close"; x.setAttribute("aria-label", "Close"); box.setAttribute("role", "dialog");
    head.append(title, max, x); frame.name = name; frame.allow = "autoplay; fullscreen; clipboard-write"; box.append(head, frame, grip); document.body.appendChild(box);
    const p = { name, box, frame, win: frame.contentWindow }; panes.set(name, p);
    const own = () => { try { p.win.close = () => closePane(p); const t = p.win.document.title; if (t) title.textContent = t; else if (!title.textContent) title.textContent = "GGO"; } catch (e) {} };
    own(); frame.addEventListener("load", own); setTimeout(own, 400);
    if (url) frame.src = url;
    max.addEventListener("click", () => box.classList.toggle("tab-full")); x.addEventListener("click", () => closePane(p));
    box.addEventListener("pointerdown", () => { box.style.zIndex = ++top; });
    const drag = (el, move) => el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button") || box.classList.contains("tab-full")) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId); box.classList.add("tab-moving");
      const r = box.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, on = (v) => move(r, v.clientX - x0, v.clientY - y0);
      const off = () => { box.classList.remove("tab-moving"); el.removeEventListener("pointermove", on); el.removeEventListener("pointerup", off); el.removeEventListener("pointercancel", off); };
      el.addEventListener("pointermove", on); el.addEventListener("pointerup", off); el.addEventListener("pointercancel", off);
    });
    drag(head, (r, dx, dy) => { box.style.left = Math.max(60 - r.width, Math.min(innerWidth - 60, r.left + dx)) + "px"; box.style.top = Math.max(0, Math.min(innerHeight - 46, r.top + dy)) + "px"; });
    drag(grip, (r, dx, dy) => { box.style.width = Math.max(200, r.width + dx) + "px"; box.style.height = Math.max(180, r.height + dy) + "px"; });
    return p.win;
  }
  // only GGO's own windows (they give a size). Links to Google and printing open as usual: a frame can't print by itself on an iPad.
  window.open = function (url, name, features) {
    const own = !url || !/^[a-z]+:/i.test(url) || String(url).startsWith(location.origin);
    return isOn() && own && /width=/.test(features || "") && name !== "ggo-print-studio" ? openPane(url, name || `ggo-pane-${++seq}`, features) : nativeOpen(url, name, features);
  };

  /* ---------- the slim bar of a course page ---------- */
  let bar = null, obs = null;
  const $ = (id) => document.getElementById(id);
  function fillBar() {
    if (!bar) return;
    bar.querySelector(".tab-title").textContent = $("course-detail-title") ? $("course-detail-title").textContent : "";
    const st = $("autosave-indicator"); bar.querySelector(".tab-save").textContent = st ? st.textContent : "";
    const right = bar.querySelector(".tab-right"); right.textContent = "";
    const proxy = (src, label, tip) => { if (!src || src.hidden || src.style.display === "none") return; const b = mk("button", "btn btn-ghost", label); b.type = "button"; b.title = tip || src.title || label; b.setAttribute("aria-label", b.title); b.addEventListener("click", (e) => { e.stopPropagation(); src.click(); }); right.appendChild(b); };
    proxy($("ggo-timer-btn"), "Timer", "Classroom Timer");
    document.querySelectorAll(".header .settings-wrap > button").forEach((b) => { if (b.id !== "settings-btn" && b.id !== "help-btn") proxy(b, b.textContent); });
    if (canFs()) { const f = mk("button", "btn btn-ghost", fsEl() ? "Exit full screen" : "⛶"); f.type = "button"; f.title = "Full screen"; f.setAttribute("aria-label", "Full screen"); f.addEventListener("click", toggleFs); right.appendChild(f); }
    proxy($("settings-btn"), "⚙", "Settings"); proxy($("help-btn"), "i", "Help");
  }
  function buildBar() {
    const sec = $("course-detail-section"); if (!sec || bar) return;
    bar = mk("div", "tab-bar"); bar.id = "tablet-bar"; const back = mk("button", "btn btn-ghost", "← Courses"); back.type = "button"; back.addEventListener("click", () => $("back-to-courses-btn").click());
    bar.append(back, mk("b", "tab-title"), mk("span", "tab-save"), mk("div", "tab-right")); sec.prepend(bar);
    let t = 0; const later = () => { clearTimeout(t); t = setTimeout(fillBar, 60); };
    obs = new MutationObserver(later); const o = { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"] };
    [document.querySelector(".header"), $("course-detail-title"), $("ggo-timer-bar")].forEach((x) => x && obs.observe(x, o)); fillBar();
  }
  const dropBar = () => { if (obs) obs.disconnect(); if (bar) bar.remove(); bar = obs = null; };
  ["fullscreenchange", "webkitfullscreenchange"].forEach((ev) => document.addEventListener(ev, () => { fillBar(); draw(); }));

  /* ---------- on / off ---------- */
  function apply() {
    const on = isOn(), vp = document.querySelector('meta[name="viewport"]');
    if (vp) vp.content = "width=device-width, initial-scale=1.0" + (on ? ", maximum-scale=1.0" : ""); // no jump when a small box is tapped; pinching still works on an iPad
    if (on) buildBar(); else { dropBar(); [...panes.values()].forEach(closePane); }
    window.dispatchEvent(new Event("resize")); // open screens size themselves again
  }
  function set(on) { root.toggleAttribute("data-tablet", on); try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch (e) {} apply(); draw(); }
  function draw() {
    const box = $("tablet-toggle"), fs = $("tablet-full"), home = $("tablet-home"); if (!box) return;
    box.checked = isOn(); fs.hidden = !canFs(); fs.textContent = fsEl() ? "Exit full screen" : "⛶ Full screen now";
    home.hidden = standalone(); $("tablet-homeok").hidden = !standalone();
  }
  function start() {
    const box = $("tablet-toggle"); if (!box) return;
    box.addEventListener("change", () => set(box.checked)); $("tablet-full").addEventListener("click", toggleFs); $("tablet-reload").addEventListener("click", () => location.reload());
    draw(); if (isOn()) apply();
  }
  window.TabletMode = { isOn, set, panes, close: (n) => { const p = panes.get(n); if (p) closePane(p); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0)); else setTimeout(start, 0);
})();
