// ===== Spreadsheet-style keyboard movement =====
// In the app's tables (Roster, Attendance, Scoring, Progress Tracker,
// Presentation Calc scores, Rubrics):
//   Enter        moves down to the box below (Shift+Enter: up)
//   Arrow keys   move to the box above / below / left / right (Left / Right only when the
//                cursor is at the edge of the text, or all of it is highlighted)
//   Tab          moves right to the next box (Shift+Tab: left); at the end of
//                a row it continues at the start of the next one
// Pressing Tab on the last box of a table, or Enter on the last row, behaves
// as usual. Typing in Japanese: Enter / Tab that confirm a conversion are
// left alone.

(function () {
  const GRID_SELECTOR = "table";
  const CONTROL_SELECTOR =
    'input:not([type="checkbox"]):not([type="hidden"]):not([type="file"]):not([type="button"]):not([type="submit"]), select';

  function controlsIn(cell) {
    return Array.from(cell.querySelectorAll(CONTROL_SELECTOR)).filter((c) => !c.disabled && c.offsetParent !== null);
  }

  function controlsInRow(row) {
    return Array.from(row.cells).flatMap(controlsIn);
  }

  /** The Active Rubrics block is two tables side by side (rubric + points); treat each pair of rows as one row. */
  function joinedRowControls(table, rowIndex) {
    let tables = [table];
    if (table.classList.contains("rubric-active-grid")) {
      const partner = table.nextElementSibling;
      if (partner && partner.classList.contains("rubric-points-grid")) tables = [table, partner];
    } else if (table.classList.contains("rubric-points-grid")) {
      const partner = table.previousElementSibling;
      if (partner && partner.classList.contains("rubric-active-grid")) tables = [partner, table];
    }
    return tables.flatMap((t) => (t.rows[rowIndex] ? controlsInRow(t.rows[rowIndex]) : []));
  }

  function isJoined(table) {
    return table.classList.contains("rubric-active-grid") || table.classList.contains("rubric-points-grid");
  }

  function locate(el) {
    const cell = el.closest("td, th");
    const row = cell.parentElement;
    const table = cell.closest(GRID_SELECTOR);
    return { cell, row, table, k: controlsIn(cell).indexOf(el) };
  }

  /** The box in the same column, in the next row down (dir = 1) or up (dir = -1). */
  function findVertical(el, dir) {
    const { cell, row, table, k } = locate(el);
    const rows = Array.from(table.rows);
    for (let i = row.rowIndex + dir; i >= 0 && i < rows.length; i += dir) {
      const target = rows[i].cells[cell.cellIndex];
      if (!target) continue;
      const ctrls = controlsIn(target);
      if (ctrls.length > Math.max(k, 0)) return ctrls[Math.max(k, 0)];
    }
    return null;
  }

  /** The next box to the right (dir = 1) or left (dir = -1), wrapping to the next / previous row. */
  function findHorizontal(el, dir) {
    const { cell, row, table, k } = locate(el);

    if (isJoined(table)) {
      const own = joinedRowControls(table, row.rowIndex);
      const at = own.indexOf(el);
      if (at !== -1 && own[at + dir]) return own[at + dir];
      const rowCount = table.rows.length;
      for (let r = row.rowIndex + dir; r >= 0 && r < rowCount; r += dir) {
        const next = joinedRowControls(table, r);
        if (next.length) return dir > 0 ? next[0] : next[next.length - 1];
      }
      return null;
    }

    const cells = Array.from(row.cells);
    for (let i = cell.cellIndex + dir; i >= 0 && i < cells.length; i += dir) {
      const ctrls = controlsIn(cells[i]);
      if (ctrls.length) return ctrls[Math.min(Math.max(k, 0), ctrls.length - 1)];
    }
    const rows = Array.from(table.rows);
    for (let r = row.rowIndex + dir; r >= 0 && r < rows.length; r += dir) {
      const all = controlsInRow(rows[r]);
      if (all.length) return dir > 0 ? all[0] : all[all.length - 1];
    }
    return null;
  }

  /** Where a box sits, so it can be found again if the table is rebuilt (several tables rebuild themselves when a value changes). */
  function describe(el) {
    const { cell, row, table, k } = locate(el);
    const root = el.closest(".scoring-mode-view, .tab-panel") || document.body;
    return {
      root,
      tableIndex: Array.from(root.querySelectorAll(GRID_SELECTOR)).indexOf(table),
      rowIndex: row.rowIndex,
      cellIndex: cell.cellIndex,
      controlIndex: Math.max(k, 0),
    };
  }

  function refind(desc) {
    const table = desc.root.querySelectorAll(GRID_SELECTOR)[desc.tableIndex];
    const cell = table && table.rows[desc.rowIndex] && table.rows[desc.rowIndex].cells[desc.cellIndex];
    return cell ? controlsIn(cell)[desc.controlIndex] || null : null;
  }

  // Focusing a box must not move the page. A plain focus() / select() lets the browser scroll to the box — Safari
  // does it even when the box is already in sight, and does it a moment later, sending the window to the bottom of
  // the screen. So: note where the window and every scrolling box around it are, focus without scrolling, put them
  // back (and keep them there for a moment), and only if the box is out of sight bring it in by the least amount.
  function scrollers(el) {
    const list = [];
    for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll|hidden)/.test(cs.overflow + cs.overflowY + cs.overflowX)) list.push(n);
      }
    }
    return list;
  }
  function inSight(el, list) {
    const r = el.getBoundingClientRect();
    const boxes = list.map((n) => n.getBoundingClientRect()).concat([{ top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth }]);
    return boxes.every((b) => r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1);
  }
  let holdUntil = 0, holdFrame = 0, holdPut = null;
  function focusBox(el) {
    if (holdPut && performance.now() < holdUntil) holdPut(); // a hold still on (the box was just rebuilt): back to its place first
    const list = scrollers(el);
    const put = () => { list.forEach((n, i) => { n.scrollTop = saved[i][0]; n.scrollLeft = saved[i][1]; }); if (window.scrollX !== wx || window.scrollY !== wy) window.scrollTo(wx, wy); };
    let saved = list.map((n) => [n.scrollTop, n.scrollLeft]), wx = window.scrollX, wy = window.scrollY;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    if (typeof el.select === "function" && el.tagName === "INPUT") {
      try {
        el.select();
      } catch (e) {}
    }
    put();
    if (!inSight(el, list)) { // out of sight: the smallest move that shows it, and keep that
      try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) { el.scrollIntoView(false); }
      saved = list.map((n) => [n.scrollTop, n.scrollLeft]); wx = window.scrollX; wy = window.scrollY;
    }
    // hold it there briefly (Safari's own scroll comes a moment later); a wheel / touch / key lets go at once
    holdUntil = performance.now() + 600; holdPut = put;
    cancelAnimationFrame(holdFrame);
    const stop = () => { holdUntil = 0; };
    ["wheel", "touchstart", "mousedown"].forEach((ev) => window.addEventListener(ev, stop, { once: true, passive: true, capture: true }));
    const hold = () => { if (performance.now() > holdUntil || (document.activeElement !== el && el.isConnected)) return; put(); holdFrame = requestAnimationFrame(hold); };
    holdFrame = requestAnimationFrame(hold);
  }

  function goTo(target) {
    const desc = describe(target);
    focusBox(target); // leaving the old box saves its value; some tables then rebuild themselves
    const ensure = () => {
      if (target.isConnected) return; // still there (focused, or the user has moved on)
      const again = refind(desc);
      if (again) focusBox(again);
    };
    ensure();
    setTimeout(ensure, 40);
  }

  const ARROWS = { ArrowUp: [1, -1], ArrowDown: [1, 1], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

  function arrowTarget(el, key) {
    const [vertical, dir] = ARROWS[key];
    if (el.tagName === "SELECT") return null; // arrows change a drop-down's choice
    if (el.type === "number" && vertical) return null;
    const textual = typeof el.selectionStart === "number" && el.selectionStart !== null;
    if (!vertical && textual) {
      const a = el.selectionStart, b = el.selectionEnd, len = el.value.length;
      const all = a === 0 && b === len;
      if (!all && !(a === b && (dir > 0 ? a === len : a === 0))) return null;
    }
    if (vertical) return findVertical(el, dir);
    const t = findHorizontal(el, dir);
    return t && t.closest("tr") === el.closest("tr") ? t : null; // arrows don't jump to another row
  }

  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    const isArrow = e.key in ARROWS;
    if (e.key !== "Enter" && e.key !== "Tab" && !isArrow) return;
    if (e.ctrlKey || e.metaKey || e.altKey || (isArrow && e.shiftKey)) return;

    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.matches(CONTROL_SELECTOR) || el.hasAttribute("data-nonav")) return;
    const cell = el.closest("td, th");
    if (!cell || !cell.closest(GRID_SELECTOR)) return;

    const target = isArrow
      ? arrowTarget(el, e.key)
      : e.key === "Enter"
      ? findVertical(el, e.shiftKey ? -1 : 1)
      : findHorizontal(el, e.shiftKey ? -1 : 1);
    if (!target) return;
    e.preventDefault();
    goTo(target);
  });
})();
