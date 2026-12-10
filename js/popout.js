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
  const opener = window.opener;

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
  const reservedHeight = 80;
  // minus the page's padding (8px each side) and the 4px gaps between desks, so the edge desks aren't cut off
  const availableWidth = window.innerWidth * 0.99 - 16 - (seating.cols - 1) * 4;
  const availableHeight = window.innerHeight - reservedHeight - (seating.rows - 1) * 4;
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
