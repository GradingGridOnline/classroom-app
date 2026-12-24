// ===== Pop-out seating chart =====
// Read-only, name-only display for projecting. Pulls live data from
// the main app window (window.opener) rather than keeping its own
// copy — it re-checks that data automatically (see the polling
// interval at the bottom), so it stays in sync without any action
// needed in this window.
//
// "Reversed perspective": two changes from the main editor.
//  1. Rows render back-to-front reversed (last row first), so the row
//     nearest the front in the main editor now appears at the top
//     here, matching the "Front of Classroom" label moving to the top.
//  2. Columns render right-to-left (mirrored), because when two people
//     face each other, left and right swap — a desk on the teacher's
//     right is on the students' left, same as "stage right" being the
//     audience's left in a theater.

// How big names are drawn, as a fraction of a desk's height. Raise this
// for bigger names (long names wrap onto a second line inside the desk).
const NAME_SIZE_RATIO = 0.26;

function render() {
  const statusEl = document.getElementById("popout-status");
  const opener = window.opener || (window.parent !== window ? window.parent : null); // a panel in tablet mode

  if (!opener || opener.closed || !opener.SeatingModule) {
    statusEl.textContent =
      'Couldn\'t connect to the main GradingGridOnline window. Close this tab and click "Pop Out ↗" again from the Seating Chart tab.';
    return;
  }

  const seating = opener.SeatingModule;
  const roster = opener.RosterModule;
  const courses = opener.CoursesModule;
  const theme = opener.ThemeModule;
  const groupHueDeg = opener.groupHueDeg;

  // Match the main app's current theme.
  if (theme.current === "default") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme.current);
  }

  // Pop-out look (Seating Chart Settings): the theme, or a plain neutral bright / dark look
  let look = "theme";
  try { look = (opener.SeatingLook && opener.SeatingLook.get()) || localStorage.getItem("ggo-seat-look") || "theme"; } catch (e) {}
  const root = document.documentElement;
  if (look === "bright" || look === "dark") root.removeAttribute("data-theme");
  root.classList.toggle("look-bright", look === "bright");
  root.classList.toggle("look-dark", look === "dark");
  if (root.getAttribute("data-theme") === "vintage") root.setAttribute("data-structure", "desk"); else root.removeAttribute("data-structure"); // Vintage's materials (css/desk.css)
  let outline = "thin";
  try { outline = (opener.SeatingLook && opener.SeatingLook.getOutline && opener.SeatingLook.getOutline()) || localStorage.getItem("ggo-seat-outline") || "thin"; } catch (e) {}
  root.classList.toggle("outline-medium", outline === "medium");
  root.classList.toggle("outline-thick", outline === "thick");

  const course = courses.find(seating.currentCourseId);
  document.getElementById("popout-course-title").textContent = course
    ? course.name
    : "Seating Chart";

  const grid = document.getElementById("popout-grid");
  grid.innerHTML = "";

  // Size desks to fill most of the window, in both directions — not
  // just stretch to the width. Leaves a margin for the header, the
  // "Front of Classroom" labels, and the status line. Desks are
  // rectangular (2:1 width:height) rather than square, since a square
  // grid didn't suit the screen's own rectangular shape.
  const DESK_ASPECT = 2 / 1;
  // a theme that puts the plan on a sheet or board says how much room that takes (css: --popout-room-h / --popout-room-w)
  const room = (name, other) => { const v = parseFloat(getComputedStyle(root).getPropertyValue(name)); return Number.isFinite(v) ? v : other; };
  const reservedHeight = room("--popout-room-h", 80);
  // minus the page's padding (8px each side) and the 4px gaps between desks, so the edge desks aren't cut off
  const qr = drawCheckinQr(opener); // the room the check-in QR code takes, beside or above / below the desks
  const availableWidth = window.innerWidth * 0.99 - 16 - room("--popout-room-w", 0) - qr.w - (seating.cols - 1) * 4;
  const availableHeight = window.innerHeight - reservedHeight - qr.h - (seating.rows - 1) * 4;
  // Convert the width budget into an equivalent height budget (at the
  // target aspect ratio) so both constraints can be compared directly,
  // then take whichever is tighter.
  const deskHeight = Math.max(
    20,
    Math.floor(Math.min(availableWidth / seating.cols / DESK_ASPECT, availableHeight / seating.rows))
  );
  const deskWidth = Math.round(deskHeight * DESK_ASPECT);

  grid.style.gridTemplateColumns = `repeat(${seating.cols}, ${deskWidth}px)`;
  grid.style.gridTemplateRows = `repeat(${seating.rows}, ${deskHeight}px)`;
  grid.style.setProperty("--popout-name-size", `${Math.max(12, Math.round(deskHeight * NAME_SIZE_RATIO))}px`);
  grid.style.setProperty("--popout-badge-size", `${Math.max(14, Math.round(deskHeight * 0.3))}px`);

  // Reversed row order AND mirrored column order — see comment above.
  for (let r = seating.rows - 1; r >= 0; r--) {
    for (let c = seating.cols - 1; c >= 0; c--) {
      const active = seating.isActive(r, c);
      const studentId = active ? seating.studentAt(r, c) : null;
      const student = studentId ? roster.students.find((s) => s.id === studentId) : null;
      const group = active && seating.showGroupsInPopout ? seating.getGroup(r, c) : 0;
      const label = active ? seating.getLabel(r, c) : "";

      const desk = document.createElement("div");
      desk.className =
        "desk" +
        (!active ? " desk-inactive" : student ? " desk-occupied" : " desk-empty") +
        (group ? " desk-grouped" : "");
      if (group) desk.style.setProperty("--group-hue", String(groupHueDeg(group)));

      if (group) {
        const groupBadge = document.createElement("span");
        groupBadge.className = "popout-group-badge";
        groupBadge.textContent = String(group);
        desk.appendChild(groupBadge);
      }

      const nameEl = document.createElement("span");
      nameEl.className = "desk-name";
      nameEl.textContent = student ? student.name || "" : label || "";
      desk.appendChild(nameEl);

      grid.appendChild(desk);

      // The desk's actual background varies a lot — a themed dark
      // card, a light default-theme pastel group color, a dark
      // cyberpunk/tron group color — too many combinations to hardcode
      // per theme. Instead, read what actually got rendered and pick
      // white text whenever that's dark, rather than trusting a single
      // theme-wide text color that won't fit every case.
      const contrastColor = pickContrastingTextColor(getComputedStyle(desk).backgroundColor);
      if (contrastColor) {
        nameEl.style.color = contrastColor;
      }
    }
  }

  statusEl.textContent = "";
}

/**
 * The Attendance phone check-in QR code (Seating Chart Settings → Pop-out check-in QR code): in a corner, or the middle
 * of a side (top, bottom, left, right). The desks make room for it. Returns the room it takes: { w, h }.
 */
let qrDrawn = "";
function drawCheckinQr(opener) {
  const L = opener.SeatingLook, wrap = document.querySelector(".popout-wrap");
  let box = document.getElementById("popout-qr");
  const pos = L && L.getQr ? L.getQr() : "off", info = pos !== "off" && L.qrNow ? L.qrNow() : null;
  const clear = () => { wrap.style.marginLeft = wrap.style.marginRight = wrap.style.marginTop = wrap.style.marginBottom = ""; };
  if (!info) { if (box) box.remove(); qrDrawn = ""; clear(); return { w: 0, h: 0 }; }
  const want = { small: 0.2, medium: 0.28, large: 0.38 }[L.getQrSize()] || 0.28;
  const size = Math.round(Math.max(120, Math.min(window.innerHeight * want * 1.25, window.innerWidth * want * 0.62)));
  if (!box) {
    box = document.createElement("div"); box.id = "popout-qr";
    box.innerHTML = '<div class="pq-title">Check in 📱</div><div class="pq-code"></div><div class="pq-state"></div><div class="pq-note">School Wi-Fi only</div>';
    document.body.appendChild(box);
  }
  box.className = `pq-${pos}`;
  box.querySelector(".pq-state").textContent = info.state;
  const key = `${info.url}|${size}`;
  if (qrDrawn !== key) {
    const holder = box.querySelector(".pq-code"); holder.textContent = "";
    const draw = () => { holder.textContent = ""; try { new QRCode(holder, { text: info.url, width: size, height: size, correctLevel: QRCode.CorrectLevel.M }); qrDrawn = key; } catch (e) { holder.textContent = info.url; } };
    if (window.QRCode) draw();
    else if (!document.getElementById("pq-lib")) {
      const sc = document.createElement("script"); sc.id = "pq-lib"; sc.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
      sc.onload = draw; sc.onerror = () => { holder.textContent = "The QR code couldn't load (check the internet connection)."; };
      document.head.appendChild(sc);
    }
  }
  clear();
  if (pos === "top" || pos === "bottom") { // above / below the desks
    const h = (box.offsetHeight || size + 100) + 20;
    wrap.style[pos === "top" ? "marginTop" : "marginBottom"] = `${h}px`;
    return { w: 0, h };
  }
  const space = size + 40;
  wrap.style[/left$/.test(pos) ? "marginLeft" : "marginRight"] = `${space}px`;
  return { w: space, h: 0 };
}

/** Returns "#ffffff" if `bgColorStr` (a computed "rgb(r,g,b)" string) is dark enough to need white text, or null to leave the theme's own default color in place. */
function pickContrastingTextColor(bgColorStr) {
  const match = bgColorStr && bgColorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;
  const [r, g, b] = [1, 2, 3].map((i) => Number(match[i]));
  const perceivedLuminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return perceivedLuminance < 0.55 ? "#ffffff" : null;
}

render();
setInterval(render, 1000);
