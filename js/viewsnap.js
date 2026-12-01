// ===== View (Settings): Scroll, or Snap to datapad =====
// Snap to datapad: when the open module has a datapad, the page rests with the module tabs at the top of the window
// and the pad sized so its bottom meets the bottom of the window. Scrolling up (mouse wheel / trackpad swipe) snaps
// the page up to the top of the site; scrolling down from there snaps back to the pad. Inside the pad, its lists
// and screens scroll on their own without moving the page.
// The pads' fit-to-window code asks GGOView.padHeight() for their height while this is on.
(function () {
  const KEY = "ggo-viewmode";
  const MODES = [["scroll", "Scroll", "The page scrolls up and down as usual."], ["snap", "Snap to datapad", "The module tabs sit at the top of the window and the datapad fills the rest. Scroll up to see the top of the site; it snaps back."]];
  let mode = "scroll"; try { if (localStorage.getItem(KEY) === "snap") mode = "snap"; } catch (e) {}
  const html = document.documentElement;
  const apply = () => { if (mode === "snap") html.setAttribute("data-viewmode", "snap"); else html.removeAttribute("data-viewmode"); };
  apply();

  const anchor = () => { const t = document.querySelector(".main-tab-row"); return t && t.offsetParent ? t : null; }; // the module tabs
  const visiblePad = () => [...document.querySelectorAll(".tab-panel:not([hidden]) .jr-pad")].find((p) => p.offsetParent) || null;
  const docTop = (el) => el.getBoundingClientRect().top + window.scrollY;
  const active = () => mode === "snap" && !!anchor() && !!visiblePad();
  const snapY = () => { const a = anchor(); return a ? Math.max(0, Math.round(docTop(a))) : 0; };

  /** The pad's main screen height so the pad ends at the bottom of the window when the page rests on the module tabs. null = not snapping. */
  function padHeight(wrap, rest, ring) {
    if (mode !== "snap" || !wrap || !wrap.offsetParent) return null;
    const a = anchor(); if (!a) return null;
    const h = window.innerHeight - (docTop(wrap) - docTop(a)) - rest - (ring || 0) - 2;
    return Math.max(260, Math.floor(h));
  }

  // the page must be long enough to rest on the tabs
  const spacer = document.createElement("div"); spacer.id = "ggo-snap-spacer"; spacer.setAttribute("aria-hidden", "true");
  function room() {
    if (!active()) { spacer.remove(); return; }
    if (!spacer.isConnected) document.body.appendChild(spacer);
    spacer.style.height = "0px";
    const need = snapY() + window.innerHeight - document.documentElement.scrollHeight;
    spacer.style.height = `${Math.max(0, need)}px`;
  }

  // ----- snapping: while a pad is showing, the page rests only at the top of the site or on the pad -----
  // The page itself doesn't scroll (html.ggo-snap-on hides its scrollbars); wheel, trackpad, keys and swipes move it
  // between the two places. Lists and screens inside the pad still scroll; zooming and sideways scrolling are blocked.
  let at = "pad", moving = false, quietUntil = 0;
  const refit = () => window.dispatchEvent(new Event("resize"));
  const go = (y, smooth) => {
    moving = true; window.scrollTo({ top: y, left: 0, behavior: smooth ? "smooth" : "auto" });
    setTimeout(() => { moving = false; quietUntil = Date.now() + 350; }, smooth ? 600 : 30); // the rest of a trackpad flick is ignored
  };
  const toTop = (smooth) => { at = "top"; go(0, smooth); };
  const toPad = (smooth) => { at = "pad"; room(); go(snapY(), smooth); };
  let wasOn = false;
  function sync() { // turns the page's own scrolling off while a pad is showing
    const on = active();
    if (on && !wasOn) { at = "pad"; requestAnimationFrame(refit); } // a pad has just appeared: it takes the screen
    wasOn = on;
    html.classList.toggle("ggo-snap-on", on);
    widen(on);
    if (on) { room(); if (!moving) window.scrollTo(0, at === "top" ? 0 : snapY()); }
    else spacer.remove();
  }
  /** The showing pad spans the whole window, with the same margin left and right, wherever it sits on the page. */
  const GAP = 12;
  let widened = null;
  function widen(on) {
    const pad = on ? visiblePad() : null;
    if (widened && widened !== pad) { widened.style.width = ""; widened.style.maxWidth = ""; widened.style.marginLeft = ""; widened.style.marginRight = ""; widened = null; }
    if (!pad) return;
    pad.style.marginLeft = "0px"; pad.style.marginRight = "0px"; // measure where its box starts without the old shift
    const left = pad.getBoundingClientRect().left + window.scrollX;
    pad.style.maxWidth = "none"; pad.style.width = `${window.innerWidth - GAP * 2}px`;
    pad.style.marginLeft = `${GAP - left}px`;
    widened = pad;
  }
  /** Can this element (or one inside the pad under the pointer) scroll further in that direction? */
  function scrollsInside(target, dy, dx) {
    for (let el = target; el && el !== document.body && el !== html; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (dy && /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      }
      if (dx && /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        if (dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1) return true;
      }
    }
    return false;
  }
  const inScroller = (target) => {
    for (let el = target; el && el !== document.body && el !== html; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
    }
    return false;
  };
  window.addEventListener("wheel", (e) => {
    if (!html.classList.contains("ggo-snap-on")) return;
    if (e.ctrlKey) { e.preventDefault(); return; } // pinch / Ctrl+wheel zoom
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : 0, dx = dy ? 0 : e.deltaX;
    if (at === "top" && dy > 0) { e.preventDefault(); if (!moving && Date.now() >= quietUntil) toPad(true); return; } // from the top of the site, down always goes back to the pad
    if (scrollsInside(e.target, dy, dx)) return; // a list or screen in the pad scrolls
    e.preventDefault();
    if (inScroller(e.target)) return; // at the end of a list: stay put (a flick that runs past its end doesn't snap the page)
    if (!dy || moving || Date.now() < quietUntil || Math.abs(dy) < 3) return;
    if (dy < 0 && at === "pad") toTop(true); else if (dy > 0 && at === "top") toPad(true);
  }, { passive: false });
  ["gesturestart", "gesturechange"].forEach((t) => document.addEventListener(t, (e) => { if (html.classList.contains("ggo-snap-on")) e.preventDefault(); })); // Safari pinch
  document.addEventListener("keydown", (e) => {
    if (!html.classList.contains("ggo-snap-on") || e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "0"].includes(e.key)) { e.preventDefault(); return; } // zoom keys
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
    const up = ["PageUp", "Home"].includes(e.key) || (e.key === "ArrowUp" && !scrollsInside(e.target, -1, 0)) || (e.key === " " && e.shiftKey);
    const down = ["PageDown", "End"].includes(e.key) || (e.key === "ArrowDown" && !scrollsInside(e.target, 1, 0)) || (e.key === " " && !e.shiftKey && e.target === document.body);
    if (up && at === "pad") { e.preventDefault(); toTop(true); } else if (down && at === "top") { e.preventDefault(); toPad(true); }
  });
  let touchY = null;
  document.addEventListener("touchstart", (e) => { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!html.classList.contains("ggo-snap-on") || touchY === null) return;
    if (e.touches.length > 1) { e.preventDefault(); return; } // pinch
    const dy = touchY - e.touches[0].clientY;
    if (scrollsInside(e.target, dy, 0)) return;
    e.preventDefault();
    if (Math.abs(dy) > 40 && !moving) { touchY = null; if (dy < 0 && at === "pad") toTop(true); else if (dy > 0 && at === "top") toPad(true); }
  }, { passive: false });
  /** Rests the page on the pad (used when snapping is turned on and when a module with a pad opens). */
  function rest(smooth) { sync(); if (active()) toPad(smooth); }

  // a module with a pad opened → rest on it; sizes change → fit again and stay where we were
  let restQ = null;
  const restSoon = () => { clearTimeout(restQ); restQ = setTimeout(() => { refit(); requestAnimationFrame(() => { at = "pad"; sync(); }); }, 60); };
  document.addEventListener("click", (e) => { if (mode === "snap" && e.target.closest && e.target.closest(".main-tab-row .tab-btn")) restSoon(); }, true);
  window.addEventListener("resize", () => { if (mode === "snap") requestAnimationFrame(sync); });
  // panels showing / hiding (opening a course, switching modules from elsewhere) — keep the page in step
  let syncQ = null;
  new MutationObserver(() => { if (mode !== "snap") return; clearTimeout(syncQ); syncQ = setTimeout(sync, 80); })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });

  // ----- Settings → View -----
  function renderList() {
    const list = document.getElementById("viewmode-list"); if (!list) return;
    list.innerHTML = "";
    MODES.forEach(([id, label, hint]) => {
      const li = document.createElement("li"); li.className = "theme-item" + (id === mode ? " theme-item-active" : ""); li.title = hint;
      const l = document.createElement("span"); l.textContent = label;
      const c = document.createElement("span"); c.className = "theme-check"; c.textContent = id === mode ? "✓" : "";
      li.append(l, c);
      li.addEventListener("click", () => { mode = id; try { localStorage.setItem(KEY, id); } catch (e) {} apply(); renderList(); refit();
        if (mode === "snap") { at = "pad"; setTimeout(() => rest(true), 120); } else { html.classList.remove("ggo-snap-on"); spacer.remove(); widen(false); wasOn = false; } });
      list.appendChild(li);
    });
  }
  renderList();

  const css = document.createElement("style");
  css.textContent = `
/* Snap to datapad: scrolling inside the pad stays inside the pad */
html[data-viewmode="snap"] .jr-pad .jr-pad-rows, html[data-viewmode="snap"] .jr-pad .jr-pad-detbody, html[data-viewmode="snap"] .jr-pad .sc-ctlbody,
html[data-viewmode="snap"] .jr-pad .cmq-sec-body, html[data-viewmode="snap"] .jr-pad .jr-pad-alt-body { overscroll-behavior:contain; }
#ggo-snap-spacer { width:1px; pointer-events:none; }
/* while a pad is showing, the page itself doesn't scroll or zoom; it's moved between the top of the site and the pad */
html.ggo-snap-on, html.ggo-snap-on body { overflow:hidden !important; overscroll-behavior:none; }
html.ggo-snap-on .jr-bookwrap.jr-pad { box-sizing:border-box; }
html.ggo-snap-on body { touch-action:pan-y; }
`;
  document.head.appendChild(css);
  window.GGOView = { get mode() { return mode; }, padHeight, rest, renderList };
})();
