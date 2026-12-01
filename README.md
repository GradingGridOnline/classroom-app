# Classroom Manager — Foundation (Google Drive version)

This is the login + save/load foundation. It doesn't have seating charts,
grades, or report cards yet — it's a minimal app that proves the Google
Drive connection works, so future features can be built on solid ground.

## 1. Set up a Google Cloud project (~5 minutes, free)

1. Go to https://console.cloud.google.com and sign in with any personal
   Google account (gmail.com or otherwise — does not need to be a
   university account).
2. Click the project dropdown at the top → **New Project**. Name it
   "Classroom Manager" → **Create**. Make sure it's selected once created.
3. In the search bar, type **"Google Drive API"**, open it, and click
   **Enable**.
4. In the left sidebar, go to **APIs & Services → OAuth consent screen**.
   - User type: **External**
   - Fill in the app name ("Classroom Manager"), your email as support
     contact and developer contact, then **Save and Continue** through
     the remaining screens (Scopes and Test users can be left as-is for
     now).
   - On the **Test users** step, add your own Google account's email —
     while the app is in "testing" status, only accounts you list here
     can sign in, which is fine since it's just for you.
5. Go to **APIs & Services → Credentials → + Create Credentials → OAuth
   client ID**.
   - Application type: **Web application**
   - Name it anything
   - Under **Authorized JavaScript origins**, add:
     - `http://localhost:5500`
     - (you'll add your GitHub Pages URL here too, once you have it — see step 4)
   - Click **Create**
6. Copy the **Client ID** shown (ends in `.apps.googleusercontent.com`).
7. Open `js/config.js` in this project and paste it in place of
   `PASTE-YOUR-GOOGLE-CLIENT-ID-HERE.apps.googleusercontent.com`.

No client secret is needed — this app signs in entirely from the
browser using a secure flow that doesn't require one.

## 2. What permission does it ask for?

Two scopes: **drive.appdata**, which means the app can only read or
write inside its own hidden, dedicated folder in your Google Drive —
never anything else in your Drive — and **userinfo.email**, just so the
app can show you which account is signed in.

## 3. Run it locally to test

Google's sign-in flow needs a real `http://` address, not a double-clicked
file, so run a quick local server from this folder:

- **Mac Terminal**: `python3 -m http.server 5500`, then open
  `http://localhost:5500/` in your browser.
- **VS Code**: install the "Live Server" extension, right-click
  `index.html` → "Open with Live Server" (runs on port 5500 by default).

Try it: sign in, type something in the test box, click **Save to Google
Drive**, refresh the page, sign in again, click **Load from Google
Drive** — your text should come back.

## 4. Deploy it so you can use it in class

**GitHub Pages** (free):
1. Create a new GitHub repository named `classroom-app`.
2. Upload all the files in this folder to it.
3. In the repo, go to **Settings → Pages**, set the source to the
   `main` branch, root folder.
4. GitHub gives you a URL like `https://yourusername.github.io/classroom-app/`.
5. Back in Google Cloud Console (Credentials → your OAuth client), add
   that URL (without a trailing path, just the origin, e.g.
   `https://yourusername.github.io`) to **Authorized JavaScript origins**.

From then on, open that URL on either your office or home Mac and sign
in with the same Google account — your data follows you automatically.

## 5. Migrating to a different cloud storage service later

Every feature in this app only ever calls methods on `window.storage`
(`signIn()`, `saveFile()`, `loadFile()`, etc.) — never anything
Google-specific directly. The full contract is documented in
`js/storage/storage-provider.js`.

To migrate again later:
1. Create a new file, e.g. `js/storage/dropbox-provider.js`, with a
   class implementing every method in that contract.
2. In `js/config.js`, change `storageProvider` to match.
3. In `index.html`, swap the `<script>` tag loading
   `googledrive-provider.js` for your new file.

Nothing else changes — seating charts, gradebooks, and report cards
built on top of this foundation will keep working unmodified.

## Next steps

Once you've confirmed sign-in and save/load both work for you, the next
phase is building the first real feature (seating charts are a natural
starting point) on top of this foundation.

## Courses & roster feature

This adds course management and per-course student rosters on top of the
foundation.

- **Courses**: up to 20, each just a name. Stored as `courses.json`.
- **Roster**: up to 100 students per course (name, school ID,
  pronunciation). Stored as `roster-<courseId>.json`, one file per course.
- **CSV/Excel upload**: click "Upload CSV / Excel" inside a course's
  roster view, pick a `.csv`, `.xlsx`, or `.xls` file. The app shows you
  its columns and asks you to confirm which one is the name, school ID,
  and pronunciation — it makes a best-effort guess first, but always
  double-check before importing. Importing **replaces** the current
  roster for that course, so re-upload a corrected file any time your
  university sends an updated list.
- Students can also be added/edited/removed by hand directly in the
  table — useful for quick corrections without re-uploading a file.
- Nothing saves automatically — click **Save Roster** (or the course
  list saves itself automatically when you add/rename/delete a course)
  to actually write to Google Drive.

No new setup steps are needed — this uses the same Google Drive
connection from the foundation build.

### Next feature

The seating chart grid itself (up to 10×10 desks, arranging students
from the roster into seats) is the next thing to build on top of this.

## Themes

A settings menu (the ⚙ button, top right) lets you switch between visual
themes:

- **Default** — the original paper/chalkboard look.
- **Cyberpunk** — a dark, neon terminal-style theme (magenta/teal accents,
  angular display type, monospace body text, HUD-style corner brackets,
  a subtle glow on buttons and focused fields).

Your choice is saved instantly to this browser (so it survives a reload
even before signing in) and, once you're signed in, also saved to
`settings.json` in your Google Drive — so the same theme follows you
between your office and home computers.

Adding a third theme later just means adding a new `[data-theme="..."]`
block in `css/style.css` (following the same variables the cyberpunk
theme overrides) and one new entry in the `THEMES` list in `js/theme.js`.

## Seating chart

Each course now has two tabs: **Roster** and **Seating Chart**.

- Grid size is adjustable from 1×1 up to 10×10 (set rows and columns,
  click "Apply Size"). Shrinking the grid only removes seats that fall
  outside the new bounds — those students just become unseated again,
  nothing is deleted from the roster.
- **To seat someone**: click their name in the "Unseated" list on the
  left (it highlights), then click an empty desk.
- **To remove someone**: click their occupied desk — they go back to
  the unseated list.
- **Auto-Fill** seats every remaining unseated student into the empty
  desks, in roster order — handy for a quick starting layout you can
  then adjust by hand.
- **Clear Seating** empties the whole chart (your roster is untouched).
- Like the roster, nothing saves automatically — click **Save Seating
  Chart** to store it in Google Drive, as `seating-<courseId>.json`.

Switching to the Seating Chart tab always reflects your roster's
current state, so if you add or rename students on the Roster tab,
those changes show up immediately in the unseated list and on any
desks they're already seated at.

## Seating chart — locks, groups, pop-out, and memory banks

Building on the basic grid:

- **Lock** 🔒 — appears on any occupied desk. While locked, that desk is
  skipped by both Clear Seating and Auto-Fill. To remove a locked
  student, click the lock icon to unlock first, then click the desk.
- **Group color** — the small badge in a desk's corner cycles through
  8 colors (click repeatedly to step through, wraps back to none).
  Groups belong to the *desk position*, not the student sitting there —
  so they represent your room's physical table layout and survive
  Clear Seating, even on an empty desk.
- **Pop-out** (`Pop Out ↗` button) — opens a second, read-only window
  showing just the grid with student names, ideal for sliding onto a
  projector or second monitor. It reads live from the main window, so
  click its **Refresh** button any time you want it to catch up with
  changes you've made since it opened. Its row order is flipped
  top-to-bottom relative to your editing view, and "Front of Classroom"
  moves to the top — meant to match the room as seen from the student
  side rather than the teacher's side. (Left-right is *not* mirrored —
  only vertical order — let me know if you'd like that added too.)
- **Front of Classroom** label sits at the bottom of your main editing
  grid, representing the teacher's own point of view.
- **Memory banks** — 6 save slots per course, below the grid. Save
  captures the current arrangement (size, seats, locks, groups) into a
  slot; Load replaces your current arrangement with a slot's contents;
  Delete clears a slot. All three write to Google Drive immediately —
  they don't wait for the main "Save Seating Chart" button.

## Seating chart — active desks, Class Numbers, wider layout

Several refinements on top of the seating chart:

- **Wider layout** — the whole app now uses most of the screen width
  instead of a fixed narrow column.
- **Active desks** — every grid cell starts as "no desk." Click an
  empty cell to activate it (creating a usable desk there); click an
  active-but-empty desk again to remove it. If you have a student
  selected when you click an inactive cell, it activates *and* seats
  them in one click. This lets your grid match your room's real
  layout — gaps, aisles, or fewer desks than the max grid size.
- **Group numbers are now a text field** (1-20, up from a 1-8 click
  cycle) — type a number into the small box in a desk's corner.
  Leaving it blank (or 0) clears the color.
- **Desk labels** — the 🏷 button on any active desk opens a prompt
  for a short note (e.g. "do not sit here"). It shows as the desk's
  text when that desk is empty, and survives Clear Seating like group
  colors do.
- **Auto-Fill now only fills active desks** — inactive cells are
  skipped, same as locked ones.
- **Class Number** — every student gets a persistent roll-call number
  (1-100), separate from their university School ID. It's assigned
  automatically (lowest number not in use) when a student is added or
  imported, shown as its own editable column in the roster table and
  in the unseated list, and you can hand-edit it (the app blocks
  duplicates within a course). CSV/Excel import now has an optional
  "Class Number" column mapping too, in case your university's file
  already includes an attendance number — leave it as "(not in this
  file)" to have numbers assigned automatically in file order instead.
- **Memory banks are now nameable** — click "Rename" on any bank to
  give it a name like "Exam Seating" instead of the default "Bank 3."
  A bank's name persists independently of whether anything is saved
  into it yet.

## Seating chart — wider list, Class Numbers on desks, pop-out group toggle

- The **Unseated** list is wider now, with room for Class #, Name,
  Pronunciation, and School ID all at once.
- **Desks** (both the main editor and the pop-out) now show a
  student's Class Number as a small line above their name.
- A new **"Hide/Show Group Colors in Pop-Out"** button in the Seating
  Chart toolbar lets you turn group coloring off in the projected
  pop-out view without affecting the colors in your own editing
  view. It's saved per course, alongside the rest of the chart.

## Header cleanup and bolder group colors

- **Sign Out** moved from the main content area to directly under the
  ⚙ Settings button, top-right.
- The "Signed in as ___" / "Not signed in" label is gone — whether
  you're signed in is now shown by which buttons are visible, not a
  text label. (Error messages during sign-in still show there if
  something goes wrong.)
- The "GradingGridOnline" title is smaller, and the "Courses & class
  rosters" subtitle is gone.
- The course title shown while you're working on its roster/seating
  chart is now noticeably larger than other section headings.
- **Group colors** are bolder and more saturated in both the main
  editor and the pop-out, in both themes.

## Pop-out: name-only again, auto-refreshing

- Class Numbers are no longer shown in the pop-out (still shown in the
  main editor's desks and unseated list) — the pop-out is back to
  name-only, per the original design.
- The pop-out no longer has a manual Refresh button. It now checks
  the main window automatically about once a second and updates
  itself — so any change or toggle you make in the main app appears
  in the pop-out within a second, with nothing to click over there.

## Pop-out: fills the window, scales with it

The pop-out grid now sizes itself to fill most of the window in both
width and height (not just stretch sideways), and desk name/group
number text scales along with it. Since it already re-checks the main
window automatically, simply resizing or dragging the pop-out onto a
bigger display picks up the new size within about a second — nothing
to click.

## Attendance (new tab)

A third tab, **Attendance**, alongside Roster and Seating Chart. Stored
as `attendance-<courseId>.json`, one file per course.

- **Student column**: pronunciation above, name and School ID together
  in one row below it.
- **Notes**: a general, ongoing note field per student (separate from
  anything attendance-specific).
- **Score / Attended / Absences**: computed automatically from
  whatever's been recorded so far. Score is a weighted percentage
  based on the point values in Attendance Settings (defaults: Present
  = 1, Late = 0.5, Excused = 1, Absent = 0); sessions with nothing
  recorded yet don't count toward it.
- **+ Add Class Session** adds a new column. Each column header has
  the class number, an editable date, and a **P** button that marks
  every student present for that class in one click. Click the small
  **×** in a header to remove that session entirely (asks to confirm
  first, since it deletes that column's recorded attendance).
- Each student × session cell has three stacked controls: the
  attendance code (a dropdown — blank, P, A, L, or E), an infraction
  dropdown (configurable — see Settings), and a free-text memo for
  that specific class.
- **Attendance Settings**, always visible at the bottom of the tab:
  the infraction option list and the point value for each code. Click
  **Edit Settings** to add/rename/remove infraction options or change
  point values; click **Done Editing** to return to the plain summary
  view. Everything saves immediately.

This is a first pass — a few things worth knowing:
- The infraction picker is single-select for now (one infraction per
  student per class). Let me know if you need to record more than one
  at a time.
- The table can get wide with many sessions — it scrolls horizontally
  within its own box rather than the whole page.

## Attendance refinements

- **Session count is now a setting, not a button.** In Attendance
  Settings (Edit Settings), set "Number of classes in this term" and
  that many columns appear automatically. Shrinking the number
  removes trailing columns (and their recorded attendance — no
  confirmation prompt currently, so double-check the number before
  lowering it).
- The **P** button is smaller now and sits directly under each
  column's date, sized to fit within that column rather than
  stretching full-width.
- **Participation types** (the attendance code dropdown — P, A, L, E
  by default) are now editable in settings, same as infractions: add
  new ones, rename, or remove them. **P** and **A** specifically stay
  fixed — the bulk "P" button and the Absences count both depend on
  those exact codes — but their point values are still editable, and
  everything else is completely free to change.
- **Point values** are now editable for both participation types and
  infractions. An infraction's point value acts as a modifier on top
  of that session's participation-type points (so a "P" with a
  "Talking too much" infraction nets less than a plain "P" once you
  set the infraction to a negative value).
- **Score** column header is now a small toggle — click it to switch
  between a percentage and a raw points total. The choice is saved
  per course.

## Attendance: colors, absence limit, LMS export, exclusion toggles

- **Attendance codes are color-coded**: A turns the cell red, L turns
  it yellow, E turns it blue — tied to those exact letters regardless
  of any renaming, since the colors were requested for those specific
  codes.
- **Absence warning limit** (in Attendance Settings): set a number,
  and a student's Absences count turns orange at that number, red
  beyond it. Leave it blank to turn this off.
- **LMS export**: in Attendance Settings, upload a CSV template from
  your LMS. Once uploaded, choose which column identifies a student
  (matched against either School ID or Name) and which column should
  receive the attendance code. Each class-session column now has an
  **Export** button in a row at the bottom of the table — clicking it
  downloads a CSV shaped exactly like your uploaded template, with
  that one class's attendance codes filled in for every row it could
  match to a student. Unmatched template rows are left untouched.
- **Exclude from Seating / Exclude from Scoring**: two small toggle
  buttons under each student's Notes field. "Exclude from Seating"
  removes them from the seating chart's Unseated list immediately
  (and un-seats them if they were already placed); "Exclude from
  Scoring" just stores the flag for now, ready for when the scoring
  module exists.

Honest gaps worth knowing: lowering the term class count still has no
undo, and the LMS export assumes your template's student-matching
column lines up with either School ID or Name exactly as typed in
your roster — worth a test export before relying on it for something
that matters.

## Scoring (new tab)

A fourth tab, **Scoring**, alongside Roster, Seating Chart, and
Attendance. Stored as `scoring-<courseId>.json`, one file per course.

- **10 fixed categories** (like the seating chart's 6 memory banks —
  always present, renamable, not addable/removable). Each category's
  header has its name and a "number of items" setting — set that
  number and that many item-columns appear underneath it, each with
  its own editable name and max-point value.
- **Score cells** accept a number (0 up to that item's max points) or
  the letter **E** for exempt — exempt items are excluded from both
  the earned and possible totals for that student.
- **Student column** shows Class #, pronunciation, name, and School
  ID, same as the other tabs.
- **Total Score** is a weighted average across all 10 categories plus
  Attendance, using the weights you set in the Control Panel. It's
  normalized by whatever weights are actually entered — so weights
  don't need to add up to exactly 100 for the math to make sense.
  Categories with nothing recorded yet, or unweighted categories, are
  simply excluded rather than counted as zero.
- **Control Panel**: sits in the header, immediately after Total
  Score, since weights are a course-wide setting rather than
  per-student data — one weight input per category, plus one for
  Attendance (pulled live from that student's Attendance score).

This is the first step, as discussed — a few honest limitations:
- Lowering a category's item count deletes that category's trailing
  items' recorded scores, no confirmation prompt yet (same rough edge
  as Attendance's term count).
- The table isn't sticky/frozen — scrolling right to reach later
  categories scrolls the Student/Total Score/Control Panel columns
  out of view too, same as Attendance's table today.

## Scoring: weights moved to Settings, categories now add-as-needed

- **Category Weights** live in a Scoring Settings section at the
  bottom now, with the same view/edit toggle pattern as Attendance
  Settings — no longer crammed into the table header.
- **Categories are add-as-needed** (up to the same cap of 10) rather
  than 10 fixed slots — a **+ Add Category** button sits in the
  toolbar. Each category header also has a small **×** to remove it
  (asks to confirm first, since it deletes that category's recorded
  scores).

## Scoring: category management moved to Settings, weight total indicator

- The table header's category cell now shows **just the name** — no
  more × or item-count clutter up there.
- **+ Add Category**, each category's item-count setting, and its
  Remove button all live in Scoring Settings (Edit Settings) now,
  above the weights.
- A **weight total** box sits under the category weights (both in the
  plain view and while editing) — turns **green** at exactly 100,
  **red** if it goes over 100, neutral otherwise.

## Scoring: naming moved to Settings too

The table headers are now pure read-only labels — category name and
each item's name/max points. All of that editing (category name, item
names, item point values, item counts, add/remove) now lives together
in Scoring Settings under Edit Settings, nested under each category.

## Report Card (new tab) — Step 1: Student Consultation

A fifth tab, **Report Card**, with two modes at the top:

- **Student Consultation** (built now): pick a student from the
  dropdown, see everything on screen — every category with its
  items' scores, each category's subtotal and weight, Attendance's
  percent/attended/absences, and the overall Total Score. Read-only,
  nothing to save here — it's just a live view of data already
  recorded in Roster, Attendance, and Scoring.
- **Report Card** (placeholder): this is next — choosing which
  scoring items to include, then printing one student's sheet or
  every student's in bulk.

New file: `js/reportcard.js` — currently just reads from the other
three modules to assemble one student's full picture; no data of its
own yet. That'll change once the print/item-selection mode is built.

## Report Card — Step 2: the actual Report Card mode (item selection + printing)

- **Items to include**: a checklist of every scoring item, grouped by
  category, plus **Select All** / **Select None** shortcuts. This
  selection is shared by both printing options below it, and saves
  immediately as `reportcard-<courseId>.json`. The first time you
  open this (nothing saved yet), everything starts checked.
- **Print This Student**: pick someone from the dropdown, click it —
  opens your browser's print dialog with a clean one-page sheet
  (course name, student info, each category's selected items with
  scores, category subtotals, Attendance, and the overall Total
  Score).
- **Print All Students**: same sheet, generated once per student on
  the roster, each starting on its own page.
- Unselected items, and categories with nothing selected in them,
  simply don't appear on the printed sheet — no empty headers.

This uses your browser's native print (`Cmd+P` dialog), not a
generated PDF file — from there you can choose "Save as PDF" as the
printer if you want a file instead of paper. Worth a test print (or
"Print Preview" without actually printing) before relying on it for
real report cards, since printer/browser print layouts can vary
slightly.

## Roster: reordered columns, new Email Address column

Roster table order is now Class #, Name, Pronunciation, School ID,
Email Address. Email is a plain editable text field, same as the
others — and the CSV/Excel import mapping step now has an optional
Email column too, in case your university's file already includes it.

## Email collection via QR code (Google Form)

This is a significant new feature with real setup requirements —
please follow these steps in order before testing it.

### 1. Enable the Google Forms API

1. Go to https://console.cloud.google.com, make sure your
   "Classroom Manager" project is selected.
2. Search for **"Google Forms API"**, open it, click **Enable** — same
   as you did for the Drive API originally.

### 2. Add the new permission scopes

1. Go to **APIs & Services → Data Access** (the same page where you
   added `drive.appdata` and `userinfo.email` before).
2. Click **Add or Remove Scopes**, and add these three:
   - `https://www.googleapis.com/auth/drive.file`
   - `https://www.googleapis.com/auth/forms.body`
   - `https://www.googleapis.com/auth/forms.responses.readonly`
3. Click **Update**, then **Save** at the bottom of the page.

`drive.file` only grants the app access to files it creates itself —
it still can't see the rest of your Drive. The two Forms scopes let
it create, publish, and read responses from a Form it makes.

### 3. Re-sign in

Since the permissions changed, the next time you sign in (or the next
time a silent refresh happens), Google will show you a new consent
screen listing the added permissions. This is expected — approve it.
If you're not prompted and things don't work, try Sign Out → Sign In
again to force it.

### 4. How it works

On the **Roster** tab:
- **Collect Email Addresses** creates a new Google Form (a "Student
  ID" dropdown built from your roster's School IDs, plus an "Email
  Address" question), publishes it, and opens a pop-out window with a
  QR code linking to it. Project that QR code for students to scan.
- Once students have submitted, click **Sync Emails**. It reads every
  response, matches each one to a student by School ID, fills in the
  Email Address column, and — since Google's API has no way to just
  clear a form's answers — **deletes the entire form** so the next
  "Collect Email Addresses" click starts completely fresh.
- A response that doesn't match any School ID in your roster (typo,
  or someone not on your list) is skipped and counted in the status
  message rather than silently dropped or guessed at.

New files: `emailqr.html` and `js/emailqr.js` (the QR pop-out window,
following the same pattern as the seating chart's pop-out) and
`js/emailcollect.js` (the Forms API integration itself).

### Honest caveats

- **This uses parts of the Google Forms API that are quite new**, and
  I built this from documentation rather than being able to test it
  live — there's a real chance the exact request/response shapes need
  a debugging pass together once you try it for real. If something
  fails, the error message should include the actual response from
  Google's API, which will help us pinpoint what's off.
- If the automatic form-deletion step ever fails partway (e.g. a
  network hiccup right after syncing), the form just stays in your
  Drive instead of disappearing — not harmful, but you'd want to
  delete it by hand from drive.google.com if that happens, since the
  app will have already moved on to "no active form" either way.
- Re-importing a CSV roster still wipes the whole roster, including
  any emails already collected — that risk from before still applies
  here.

## Updating the site

Before committing, run `python3 tools/stamp-versions.py`. It tags each page's `js/` and `css/` files with a version (`?v=…`) that changes whenever the file changes, so browsers load the new files on a normal reload instead of keeping old copies for ~10 minutes.
