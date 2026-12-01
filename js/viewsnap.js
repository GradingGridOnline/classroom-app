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

  // ----- snapping -----
  let lastY = window.scrollY, dir = 0, timer = null, auto = false;
  const go = (y, smooth) => { auto = true; window.scrollTo({ top: y, behavior: smooth ? "smooth" : "auto" }); setTimeout(() => { auto = false; lastY = window.scrollY; }, smooth ? 650 : 50); };
  window.addEventListener("scroll", () => {
    const y = window.scrollY; if (y !== lastY) dir = y > lastY ? 1 : -1; lastY = y;
    if (auto || !active()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (auto || !active()) return;
      const s = snapY(), y2 = window.scrollY;
      if (y2 > 1 && y2 < s - 1) go(dir > 0 ? s : 0, true); // between the top of the site and the pad: snap to one or the other
    }, 140);
  }, { passive: true });
  /** Rests the page on the pad (used when snapping is turned on and when a module with a pad opens). */
  function rest(smooth) { room(); if (active()) go(snapY(), smooth); }

  // a module with a pad opened → rest on it; sizes change → fit again
  const refit = () => window.dispatchEvent(new Event("resize"));
  let restQ = null;
  const restSoon = () => { clearTimeout(restQ); restQ = setTimeout(() => { refit(); requestAnimationFrame(() => { room(); if (active()) go(snapY(), false); }); }, 60); };
  document.addEventListener("click", (e) => { if (mode === "snap" && e.target.closest && e.target.closest(".main-tab-row .tab-btn")) restSoon(); }, true);
  window.addEventListener("resize", () => { if (mode === "snap") requestAnimationFrame(room); });

  // ----- Settings → View -----
  function renderList() {
    const list = document.getElementById("viewmode-list"); if (!list) return;
    list.innerHTML = "";
    MODES.forEach(([id, label, hint]) => {
      const li = document.createElement("li"); li.className = "theme-item" + (id === mode ? " theme-item-active" : ""); li.title = hint;
      const l = document.createElement("span"); l.textContent = label;
      const c = document.createElement("span"); c.className = "theme-check"; c.textContent = id === mode ? "✓" : "";
      li.append(l, c);
      li.addEventListener("click", () => { mode = id; try { localStorage.setItem(KEY, id); } catch (e) {} apply(); renderList(); refit(); requestAnimationFrame(() => (mode === "snap" ? room() : spacer.remove())); if (mode === "snap") setTimeout(() => rest(true), 120); });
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
`;
  document.head.appendChild(css);
  window.GGOView = { get mode() { return mode; }, padHeight, rest, renderList };
})();
