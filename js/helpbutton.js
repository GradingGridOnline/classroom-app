// ===== Help: the circled "i" button next to Settings =====
// Load AFTER app.js. Opens a box with step-by-step instructions for every module, starting on the
// topic for the page you are looking at. The topic list on the left lets you read any other topic.

(function () {
  const T = []; // { id, group, title, html }
  const add = (id, group, title, html) => T.push({ id, group, title, html });
  // {{a|b|c}} in a text: a in Tron's datapad, b on Vintage's desk, c in the other themes (left out: the same as a)
  const words = (html) => {
    const k = { datapad: 0, desk: 1 }[document.documentElement.dataset.structure] ?? 2;
    return html.replace(/\{\{([\s\S]*?)\}\}/g, (_, s) => { const p = s.split("|"); return p[k] ?? p[0]; });
  };

  add("start", "Start here", "Getting started", `
<p>GradingGridOnline keeps your classes in one place: a <b>roster</b>, a <b>seating chart</b>, <b>attendance</b>, <b>scoring</b> and <b>report cards</b>. Everything is saved to your own account, so you can sign in from any computer.</p>
<h4>First steps</h4>
<ol>
<li>Click <b>⚙ Settings</b> (top right) → <b>Account</b> and sign in, or create an account.</li>
<li>Back on the <b>Your courses</b> page, type a course name and click <b>+ Add Course</b>.</li>
<li>Click the course name to open it. A row of tabs appears: <b>Roster</b>, <b>Seating Chart</b>, <b>Attendance</b>, <b>Scoring</b> (with <b>Report Card</b> as a page of Main Scores), <b>Journal</b>, <b>Class Material</b>.</li>
<li>Start with the <b>Roster</b> (add or upload your students). The other tabs all use that list.</li>
</ol>
<h4>Where things are</h4>
{{<ul>
<li>The <b>top screen</b> is where you steer. Its first row is the course's tabs, the next is the tab's parts (Scoring: Main Scores, Quiz Bank…; Class Material: Today's Lesson, Lesson calendar…), and the last is the page's buttons.</li>
<li>Under it, a list (the <b>index</b>) is on the left screen, and what you picked from it is on the right screen. A big table has one wide screen.</li>
<li>The small bars in the bottom screen switch between a part's pages, for example <b>Table · Seating Grid · Settings</b> in Attendance.</li>
</ul>|<ul>
<li>The course's tabs are the labels on the <b>wooden rail</b>. Under it, the page's buttons lie on the <b>leather strip</b>, and the page itself is a book, a folder or a sheet of paper.</li>
<li>In most of them, a list (the <b>index</b>) is on the left, with a red-pencil ring round what you picked, and its information is on the right.</li>
<li>The colored <b>tabs</b> along the top of a book are its parts (Scoring: Main Scores, Quiz Bank…; Class Material: Today's Lesson, Lesson calendar…). In Attendance and Seating Chart they are its pages, for example <b>Table · Seating Grid · Settings</b>.</li>
<li>The <b>ribbons</b> hanging from the bottom of a book open its other pages, for example <b>Main Scores · Report Card · Settings</b>.</li>
</ul>|<ul>
<li>Most pages have the same layout: the buttons at the top, a list (the <b>index</b>) on the left, and what you picked from it on the right.</li>
<li>When a tab has several parts, their names are at the top left (Scoring: Main Scores, Quiz Bank…; Class Material: Today's Lesson, Lesson calendar…).</li>
<li>The small bars along the bottom edge switch between a part's pages, for example <b>Table · Seating Grid · Settings</b> in Attendance.</li>
</ul>}}
<p>In Class Material and Scoring, the index and the information reach the bottom of the window and get longer when there is more in them; the browser's own scroll bar moves both. The shorter of the two stays in view while you scroll.</p>
<h4>Saving</h4>
<p><b>Autosave</b> is on by default: your changes are saved a moment after you stop editing (the small note beside the Settings button shows when it saved). Each tab also has its own <b>Save</b> button if you want to be sure. Turn autosave on or off in Settings.</p>
<h4>Good to know</h4>
<ul>
<li>The ⓘ button is on every page; it opens the help for the page you are on.</li>
<li>In tables, <b>Enter</b> moves to the box below, <b>Tab</b> moves right, and the <b>arrow keys</b> move between boxes.</li>
<li>Settings has a backup: <b>Export everything (backup)</b> downloads all your data to a file.</li>
</ul>`);

  add("courses", "Courses", "Your courses page", `
<h4>Add and open a course</h4>
<ol>
<li>Type the name in the box under {{the list|the shelf}} and click <b>+ Add Course</b>.</li>
<li>{{Click a course's name|Click a course's book}} to open it.</li>
<li>Click <b>Save Courses &amp; Periods</b> to save the list (autosave also does this).</li>
</ol>
<h4>Buttons on each course</h4>
<ul>
<li><b>Day &amp; period</b> — {{shown on the course's row|shown on the paper label on its spine}}, e.g. <i>Monday-Period 2</i>. Choose it with <b>Menu ▾ → Day &amp; period…</b> (the periods come from Settings → Periods). They print on seating charts, QR windows and (optionally) quiz printouts, and "Order: by period" sorts by day, then time.</li>
<li><b>Order</b> (above the {{list|shelf}}) — <b>Custom order</b>, <b>Name</b> or <b>Period</b>{{| (which stands the books in groups, one for each day)}}. In Custom order, move a course with <b>Menu ▾ → {{Move up / Move down|Move left / Move right}}</b>.</li>
<li>{{Each course row shows its name, its day &amp; period, the template it follows (if any) and a <b>Menu ▾</b> button|Each spine shows the course's name, the template it follows (if any) in small gold letters, its day &amp; period and a <b>Menu ▾</b> button}}. The menu has the template link and these actions: <b>Day &amp; period…</b> (change it), <b>Rename</b>, <b>Duplicate</b> (copies the course and everything saved in it), <b>Delete</b>.</li>
<li><b>Archive</b> — moves a finished course to <b>Archived courses</b> ({{open that section below the list|click the storage box below the shelf}} to <b>Restore</b> it).</li>
<li><b>Save as Template</b> — see Templates.</li>
</ul>
<h4>Templates</h4>
<p>A template keeps a course's <i>setup</i> (attendance settings, scoring categories and tools, seating layout, report card choices) with no students or scores.</p>
<p>It also carries <b>Class Material</b>: the Lesson calendar's meeting days, term name and unit label, each lesson's title, goals, materials and homework (by lesson number — each course keeps its own dates), the slideshow Setup defaults (<b>Use as this course's defaults</b> in Setup), the textbook picture, and the course's slideshows, documents and spreadsheets as <b>links to the same Google files</b>. Nothing a course already has or wrote is overwritten. To change a linked file's class, day or period labels for one course, use <b>Make this course's own copy</b>: it copies the file into that course's folder and rebuilds its generated slides with that course's name, lesson, date and seating.</p>
<ol>
<li>On a finished course click <b>Save as Template</b>.</li>
<li>In <b>Course templates</b>, click <b>Create Course</b> to start a new course with that setup.</li>
<li>Click a template's <b>Edit</b> button to change the template itself. A banner appears: <b>Save to Template</b>, <b>Save &amp; Close</b>, or <b>Close without saving</b>.</li>
</ol>`);

  add("roster", "Course tabs", "Roster", `
<p>The roster is your student list (up to 100 students). Every other tab uses it.</p>
<h4>Add students</h4>
<ul>
<li><b>Upload CSV / Excel</b> — choose a file, then tell the app which column is the name, School ID, etc. in the <b>Match your file's columns</b> step, then click <b>Import</b>. Importing <i>replaces</i> the current roster (notes and special-needs checks are kept for students whose names match).</li>
<li><b>+ Add Student</b> — adds one blank row to type in.</li>
</ul>
<h4>Roster settings: the kept roster file</h4>
<ul>
<li><b>Keep uploaded roster files for re-processing</b> (on unless you turn it off): the file you upload is kept with the course. <b>Keep a file…</b> keeps one without changing the roster (useful for a roster made before this setting).</li>
<li><b>Re-process…</b> updates the students already on the roster from the kept file — they keep their scores, attendance, seats and notes. <b>1</b> Say how rows match students (the row each was imported from, or a column = School ID / Name / Class #). <b>2</b> Pick which file column fills each roster column. For <b>Email</b>, <b>Make it from the file's columns…</b> builds addresses from a pattern such as <code>{Student ID}@school.ac.jp</code> (click a column to add it; lower case optional). Tick other columns to keep with each student. <b>Only fill in what's empty</b> keeps what's already there (e.g. emails students gave). <b>3</b> Check the changes, then <b>Apply changes</b>. Your choices are remembered for next time.</li>
<li>Rows that match no one are left out; students not in the file stay as they are.</li>
</ul>
<h4>The columns</h4>
<ul>
<li><b>Class #</b> — a roll-call number (1–100) that stays with the student. It must be unique.</li>
<li><b>Name</b>, <b>Pronunciation</b>, <b>School ID</b>, <b>Email Address</b>.</li>
<li><b>Remove</b> — deletes the student.</li>
<li><b>Special Needs</b> — a checkbox; checked students can be listed on the printed seating chart.</li>
<li><b>Notes</b> — a box that grows while you type.</li>
</ul>
<h4>Collect Email Addresses</h4>
<ol>
<li>Click <b>Collect Email Addresses</b> — a QR code window opens.</li>
<li>Students scan it with their phones, enter their School ID, then their email address.</li>
<li>Click <b>Sync Emails</b> to bring the answers into the roster. <b>Show QR Code</b> reopens the code; <b>Delete Form</b> closes it.</li>
</ol>
<p>Click <b>Save Roster</b> when you finish (autosave also saves).</p>`);

  add("seating", "Course tabs", "Seating Chart", `
<p>{{The buttons are in the top screen|The buttons are on the leather strip at the top|The buttons are at the top}} (Pop Out, Print, Set Up Desks, Auto-Fill, Clear, Save); the <b>Unseated</b> students are on the left (<b>◂ Hide unseated</b> puts the list away so the chart gets the full width; <b>▸ Show unseated</b> brings it back and shows how many there are); the <b>seating arrangement</b> is on the right (<b>⤡ Fit</b> squeezes the whole room into the screen; <b>⇔ Wide</b> spreads the desks across the full width at their normal size, and the screen scrolls; <b>⤢ Expand screen</b> spreads them across the full width and makes the page tall enough to show the whole room — the page scrolls instead); and the <b>Memory Banks</b> are {{at the bottom|in the wooden tray at the bottom}}. {{The bars along the bottom edge|The tabs along the top}} switch between the <b>Seating Chart</b>, <b>Group Assignments</b> and <b>Settings</b>.</p>
<h4>Set up the room</h4>
<ol>
<li>Click <b>Set Up Desks</b>. The drawing grid replaces the seating arrangement on the right (top = back of the room, bottom = front). A chart with nobody seated yet opens here by itself, so the desks are drawn before students are placed.</li>
<li><b>Drag</b> across blank spaces to add desks; <b>drag across empty desks</b> to remove them; <b>click</b> one spot to add or remove a single desk. A desk with a student in it is never removed.</li>
<li>The chart's size follows the desks you draw. Click <b>Done — seat students</b> (or <b>Set Up Desks</b> again) to go back to the arrangement. <b>Keep Students Apart…</b> (Auto-Fill ▾) opens in the same place.</li>
<li>The <b>▾</b> on the button has <b>Trim Unused Desks</b>: it deletes rows and columns that have no seated students.</li>
</ol>
<h4>Seat students</h4>
<ul>
<li><b>By hand:</b> click a student in the <b>Unseated</b> list, then click a desk. Click a seated desk to send the student back to the list.</li>
<li><b>Auto-Fill</b> — seats everyone who has no desk at random. Excluded students are skipped, and if there are spare desks they are at the back.</li>
<li>The <b>▾</b> on Auto-Fill has <b>Numerical Order — Columns</b> / <b>Rows</b> (by Class #, starting at the bottom-left desk) and <b>Keep Students Apart…</b>.</li>
</ul>
<h4>Keep Students Apart</h4>
<ol>
<li>Choose <b>Keep Students Apart…</b>, click <b>+ Add pair</b>, and pick student 1 and student 2.</li>
<li>Auto-Fill will always leave at least one empty desk between them (also diagonally). A student can be in several pairs — A↔B, A↔C and B↔C keep three students apart.</li>
<li>Auto-Fill also avoids seating the same neighbors together again until every combination has been used. <b>Reset…memory</b> forgets the history. Click <b>Done</b> to close the box.</li>
</ol>
<h4>On each desk</h4>
<ul>
<li><b>locked / unlocked</b> — a locked desk is protected from Clear Seating and Auto-Fill.</li>
<li><b>grp</b> — a group number (colors the desk).</li>
<li><b>label</b> — click to choose a label (e.g. “Do not sit here”). Labelled desks are skipped by Auto-Fill.</li>
</ul>
<h4>Other buttons</h4>
<ul>
<li><b>Clear Seating</b> — unseats everyone except locked desks.</li>
<li><b>Pop Out ↗</b> — a second window of the chart (for a projector); <b>Hide Group Colors in Pop-Out</b> switches group colors off there.</li>
<li><b>Print</b> — prints the chart on one landscape page.</li>
<li><b>Save Seating Chart</b> — saves the chart (autosave does too).</li>
</ul>
<h4>Memory Banks</h4>
<p>{{The panel|The tray of cards}} under the chart. Each bank stores one whole arrangement. <b>Save</b> puts the current chart in a bank, <b>Load</b> brings it back (students excluded since then are taken off their desks and return to them when re-included), <b>✎</b> renames it and <b>✕</b> empties it.</p>
<h4>Group Assignments</h4>
<p>Lists every seated student by group. <b>◎ Group highlight</b> (top right, On / Off, remembered): when on, a slim bar like a scrollbar appears to the right of the list, with one segment beside each group's rows; the lit segment's group is highlighted in the list. Move it with the <b>↑ / ↓</b> arrow keys, the <b>▲ / ▼</b> buttons at the bar's ends, by dragging (or clicking) along the bar, or with the mouse wheel over it. Use the <b>Group N</b> buttons above the table to copy that group's email addresses (separated by commas) for pasting into OneDrive or an email. The <b>Copy</b> button on a row copies one student's address. <b>Copy all</b> under a column copies that whole column, one per line in the table's order. <b>⤢ Full list</b> (top right) grows to show every student (the Memory Banks are hidden); <b>⤡ Fit</b> keeps it to the window's height with the list scrolling and Memory Banks below. Your choice is remembered on this device.</p>
<h4>Seating Settings (the {{Settings bar at the bottom|Settings tab}})</h4>
<ul>
<li><b>Printed seating chart</b> — a small page diagram with 9 sections. Click a section to choose what prints there: Class Information, Lesson Content, Homework, Date of Lesson, Recorded, Students Excluded from Seating, Students with Special Needs, Attendance Codes, Future Use, or Nothing. Sections 1–3 are at the top (1 left, 2 middle, 3 right); 4–9 are below “Front of Classroom”. The % box makes a section wider or narrower relative to the others. A student-list section (excluded / special needs) with nobody in it prints nothing in sections 1–3, but in sections 4–9 it still prints its label and outline.</li>
<li><b>Score boxes on each desk</b> (shown once the course has a Progress Tracker that scores students) — choose up to three of its columns or sub-rows. Each prints at the foot of every student's desk as a small label and a space to write the score, e.g. <i>Week 1 (&nbsp;&nbsp;&nbsp;&nbsp;/5)</i>. Type a shorter <b>Label</b> if the column's name is long. A box that is off for a student isn't printed, and an exempt one prints E.</li>
<li><b>Attendance Codes</b> (a printed-chart section) — prints the letters and labels of the participation types and infractions from <b>Attendance → Settings</b>.</li>
<li><b>Pop-out look</b> — draw the <b>Pop Out ↗</b> seating chart in the app's theme (<b>Theme-based</b>) or in a plain <b>Neutral bright</b> or <b>Neutral dark</b> look. An open pop-out changes right away. Kept on this computer.</li>
<li><b>Pop-out desk outlines</b> — <b>Thin</b> (the theme's own), <b>Medium</b> or <b>Thick</b> desk outlines in the Pop Out ↗ chart, easier to see when projected.</li>
<li><b>Pop-out check-in QR code</b> — shows the Attendance <b>phone check-in</b> QR code on the Pop Out ↗ chart: pick its place on the little picture of the screen — the four corners, or the middle of the top, bottom, left or right side (the desks move over to make room; above or below the desks the card lies on its side) — or <b>Off</b>, <b>Small / Medium / Large</b>, with “Open until 9:15” under it. <b>Only during check-in time</b> (on at first): it appears when check-in opens and disappears when it closes, by itself. Needs phone check-in turned on for the course (Attendance → Settings).</li>
<li><b>Label bank</b> — the labels you can put on a desk. Add or remove them here.</li>
</ul>
<p>To keep a student out of the chart, use the <b>Seating</b> toggle beside their name on the Attendance tab.</p>`);

  add("attendance", "Course tabs", "Attendance", `
<p>{{The bars along the bottom|The tabs along the top of the register}} switch between <b>Table</b>, <b>Seating Grid</b> and <b>Settings</b>. <b>Save Attendance</b> is {{in the top screen|on the leather strip at the top|at the top}}. The table opens scrolled to the latest class held (dated today or earlier), next to the student names, and can scroll until the last class sits there. When you scroll sideways, a class that stops close to the names slides right up to them; stop near the middle of a class to leave it half shown.</p>
<h4>Two views</h4>
<ul>
<li><b>Table</b> — one row per student, one column per class session. For each class pick a participation code, an infraction if any, and type a memo.{{| Click the empty line at the top of a cell for the codes, <b>INFRACTION</b> for the infractions, and write on <b>MEMO</b>.}}</li>
<li><b>Seating Grid</b> — your seating chart, with a card on each desk. Choose the <b>Class</b> and <b>Date</b> {{in the top screen|on the leather strip at the top|at the top}}, then mark each card{{|: click <b>MARK</b> for the code, <b>INFRACTION</b> for an infraction, and write on the <b>MEMO</b> line}}. <b>Mark all present (P)</b> does everyone at once; its <b>▾</b> marks everyone with another code (A, L, E…) or clears them. <b>Mark all blank (P)</b>, under it, marks only the students without a code yet, so you can mark the absences first; its <b>▾</b> has the other codes. <b>Export to LMS</b> is there too.</li>
</ul>
<h4>Seating Grid details</h4>
<ul>
<li><b>Desk cards / Whole room</b> (in tablet mode, above the desks) — <b>Whole room</b> fits every desk on one screen, and each student is one button. GGO's menus are out of the way until you press <b>Desk cards</b>. With <b>In turn</b>, each tap moves to the next code (P, A, your own codes, E, blank). Tap a code in the row above the desks, and a tap on a student gives that code; a second tap takes it off. The numbers in that row count the marks. Infractions, memos, Record arrangement and Export to LMS are on <b>Desk cards</b>.</li>
<li><b>Record arrangement</b> (at the top) saves the desk arrangement in the Seating Chart tab with the chosen class; taking attendance doesn't save it by itself. Classes with a recorded arrangement show ▦ in the Class list. <b>Re-record</b> replaces it. The <b>As recorded / Current</b> toggle shows either that class's recorded arrangement or today's chart.</li>
<li>A desk turns <b>orange</b> when a student reaches the absence limit and <b>red</b> when over it.</li>
<li>Students not at a desk appear under <b>Not seated</b> or <b>Excluded Students</b>, so they can still be marked.</li>
<li><b>Export to LMS</b> downloads this class's attendance as a CSV, using the template you set up in the settings below.</li>
</ul>
<h4>Per student buttons</h4>
<p>The <b>Seating</b> and <b>Scoring</b> toggles next to a student exclude them from the seating chart or from scoring (click again to include them).</p>
<h4>Attendance Settings (the {{Settings bar at the bottom|Settings tab}})</h4>
<ul>
<li><b>Number of classes in this term</b> — how many session columns appear.</li>
<li><b>Phone check-in (students)</b> — students scan a QR code (by the door or on the screen) and check in with their School ID on their phone. The server accepts it only during each class's <b>check-in time</b> (opens N minutes before the class's period starts, closes M after; <b>Open now</b> opens it for today's class right away) and only from the <b>Allowed networks</b> — the school Wi-Fi's addresses, e.g. <code>133.11.*</code> or <code>10.20.0.0/16</code> (<b>Find this computer's address</b> while on the same Wi-Fi as the students, then <b>Add</b>). From phone data or a train it's refused, and the try is still recorded with its address. Check-ins are <b>evidence beside your marks</b>, never a mark: in the table each class shows <b>📱 time</b> (green), <b>📱 ⚠</b> (orange: the same phone also checked in someone else), <b>📱✗</b> (red: only refused tries) — hover for the times and addresses; an orange ring means you marked Absent but they checked in. Check-ins come in by themselves about once a minute while Attendance is open (<b>Get check-ins</b> now), and are kept with the course's attendance. <b>Refused tries</b> lists the latest, with <b>Allow</b> for an address that was in fact the school Wi-Fi. Needs <code>sql/att-checkin.sql</code> run once in Supabase.</li>
<li><b>Class dates</b> (under the number of classes) — pick how often the class meets (1× a day, 1× a day Mon–Fri, 1× a week, 1× every 2 weeks, 1× a month) and the <b>First class</b> date; a table fills in every class's date. Tick <b>Skip</b> on a date with no class: that class moves to the next date. <b>Period</b> sets that date's period, used instead of the course's (it shows under the class number in the table). Choose <b>By hand</b> to type dates in the table yourself.</li>
<li><b>Absence warning limit</b> — the count that turns orange (red beyond it).</li>
<li><b>Participation types</b> — <b>P</b> Present, <b>A</b> Absent and <b>E</b> Exempt are fixed; below them, your own codes: one or two letters and a label (e.g. L — Late). Each has its Points, Attended and Absent counts, and a colour. Changing a code's letters updates every mark already recorded with it. The codes and labels are what the printed seating chart's “Attendance Codes” section lists.</li>
<li><b>Infractions</b> — the same way: one or two letters and a label for each (e.g. S — Sleeping), then the points it takes off and a colour. Renaming one updates every mark already recorded with it. Letters can't repeat across attendance types and infractions. Both lists print in the seating chart's “Attendance Codes” section.</li>
<li><b>LMS export template</b> — which columns your school system expects, in what order.</li>
</ul>
<p>Click <b>Save Attendance</b> when you finish (autosave also saves).</p>`);

  add("scoring", "Scoring", "Scoring — overview", `
<p>{{The names in the top screen, under the course's tabs, are the parts of Scoring|The colored tabs along the top of the gradebook are its parts|The names at the top left are the parts of Scoring}}: <b>Main Scores</b>, then each <b>scoring tool</b> by its name (hover over a name to see its type). <b>Save Scoring</b> is at the top right. Tools collect scores in their own way; Main Scores brings everything together into each student's grade. In Main Scores, the {{bars along the bottom|ribbons at the bottom}} open its pages: <b>Main Scores</b> (the gradebook), <b>Report Card</b> and <b>Settings</b>.</p>
<h4>Set up (Main Scores → Settings)</h4>
<ol>
<li><b>Categories</b> — add categories (e.g. Homework, Tests). Each has items; a category's weight is the sum of its items.</li>
<li>Add the <b>items</b> inside each category and give each a point value.</li>
<li><b>+ Add Scoring Tool</b> — a <b>Quiz Bank</b> (quizzes and uploaded test scores), <b>Progress Tracker</b>, <b>Presentation Calc</b>, <b>Video Presentations</b> or <b>Paper Grader</b>. Each gets its own place beside Main Scores.</li>
</ol>
<p>Click <b>Save Scoring</b> when you finish (autosave also saves).</p>`);

  add("mainscores", "Scoring", "Main Scores", `
<p>The big table of every student and every scoring item, plus attendance.</p>
<ul>
<li>Type scores straight into the boxes, or let an item pull its score from a tool.</li>
<li>A thicker line separates the categories, so each category's items read as a group.</li>
<li><b>⇤ next-to</b> — the small button at the lower left of each item's heading moves that item's column right beside the student names, enlarged, so you can type its scores without looking across many columns (Enter goes to the next student; when that student's row isn't wholly on screen, the view moves so it becomes the second row from the top — the one you just did above it, the next students below; a row you click that is partly off screen comes fully into view; the row you are typing in is highlighted; the column stays beside the names while you scroll sideways). The bar above the table shows which item it is, <b>− / +</b> to zoom (remembered on this computer), and <b>Back to all columns</b> (or <b>✕ next-to</b> on the item) puts it back.</li>
<li><b>Sources</b> — on an item, open its Sources panel to choose where its score comes from: a Progress Tracker (its Total Score, or a single column — see below), a Presentation Calc project, a paper in the Paper Grader, or a test or quiz from the Quiz Bank. Each source has a weight.</li>
<li>Totals and weighted scores update as you type.</li>
<li><b>Exempt</b> — type <b>E</b> as a score: the item is taken out of that student's pool, so it never costs them points. Its points leave Raw Points (score and maximum), and its weight is shared among their other items in the Total Score. The same goes for a student exempt in the tool that feeds the item (every box or rubric E).</li>
<li>Use <b>Settings</b> ({{the bars at the bottom|the ribbons at the bottom}}) to add categories, items, weights and tools.</li>
</ul>`);

  add("tracker", "Scoring", "Progress Tracker", `
<p>A simple grid for ongoing work (homework, tasks…). A <b>Total Score</b> column is always added at the end.</p>
<p><b>Projects</b> — like the Presentation Calc, a tracker can hold several projects (tabs along the top; <b>+ New Project</b>, Rename, Delete). Each has its own columns, settings and scores. In an item's Sources panel, pick which project the item pulls from.</p>
<h4>Set up (Edit Settings inside the tool)</h4>
<ul>
<li><b>First column</b> — rows are <b>Students</b> or <b>Groups</b>.</li>
<li><b>Columns</b> — how many, and each one's name, type and maximum score.</li>
<li><b>Sub-rows</b> — optional extra lines under every student/group.</li>
</ul>
<h4>Using it</h4>
<ul>
<li><b>Enter on the seating chart</b> (students trackers only): under each score column, <b>▦ Seating ▾</b> opens a box of the rows that take scores in that column (its sub-rows, or the column itself). Click one: the table becomes the current seating chart, each desk with its student and a score box. <b>Enter</b> moves to the next desk; the menu at the top switches to another column or row; <b>◂ Table</b> goes back. Quiz/test columns and group trackers don't have it.</li>
<li>Type scores into the boxes. The <b>Scoring ◯ Choose boxes</b> switch (in Edit Settings) lets you switch off boxes that don't apply to someone (switch back to Scoring to type).</li>
<li><b>Total Score ◯ Columns</b> switch (in Edit Settings) — decides whether Main Scores uses each row's total or lets an item pick one single column (choose it in that item's Sources).</li>
<li><b>Assign Multiple Scores</b> — tick the <b>Columns</b> and the <b>Rows</b> (or sub-rows) to fill, then click the button: everyone gets the column's maximum score in those boxes. If the tracker has sub-rows, only sub-rows are offered. Columns with no maximum use the box “Score for columns without a maximum”.</li>
</ul>`);

  add("paper", "Scoring", "Paper Grader", `
<p>Rates one student's (or group's) paper, worksheet or essay at a time against a list of rubrics. Add it in Main Scores → Settings (scoring tools). Each <b>paper</b> (one assignment) is listed in the index on the left; <b>+ New paper</b> starts one with the last paper's rubrics.</p>
<ul>
<li><b>Students / Groups</b> — rate each student, or each Seating Chart group (everyone in a group shares the rating).</li>
<li><b>The index</b> first lists your <b>papers</b>. Click one to see its <b>Paper information</b>: stats (graded, average, highest, lowest, comments, each rubric's average) and its <b>settings</b> — name, rate by students or groups, which bank rubrics it uses (tick them) with each one's points and weight, a new rubric, and Delete. Press <b>Grade ▸</b> on a paper (or <b>Grade this paper ▸</b>) and the index lists its students — class number, name, pronunciation and school ID, with their score; <b>◂ Papers</b> goes back.</li>
<li><b>Rating with the keyboard</b> — click inside the rating box: it gets a <b>bright outline</b>, and so does the rubric being scored. Type a number to score it (for 10 and up type the digits in turn: 1 then 4 = 14), <b>Enter</b> = next rubric (after the last one: the next student), <b>↓ →</b> = next student, <b>↑ ←</b> = previous, <b>E</b> = exempt, <b>Backspace</b> = clear, <b>Esc</b> or a click outside = stop. Typing in the comment box doesn't score. Scores save automatically.</li>
<li><b>Paper information</b> — stats, name and Rate by on top, then five numbered sections (click a heading to collapse or expand it — remembered on this computer). <b>1 Rubrics</b>: the set(s) this paper uses and its rubrics (points, weight %, average, ↑, ✕); <b>Edit</b> opens the rubric bank. <b>2 Textboxes</b> and <b>3 Photo uploads</b>: what the student's QR form asks for — up to 10 textboxes and up to 10 photos. Pick a template (Typed paragraph, Pasted AI feedback, Reflection, Summary…; Worksheet, Front side, Back side…) and press <b>+ Add textbox</b> / <b>+ Add photo box</b>. Each box can be renamed and given its own instructions; a textbox has a size (Small / Normal / Large) and an optional minimum number of words, a photo box how many photos it takes. <b>Save as template</b> keeps a box for later papers; <b>Edit templates…</b> changes, adds or removes your templates (kept for every paper). <b>4 QR form manager</b> opens once there's a box. With all three off you grade the paper you're holding (the basic way). Turn any on and <b>5 QR form manager</b> opens: <b>Open QR form</b>, Show QR, Copy link, Close/Reopen, Update student list, Check for new work, Save photos to Google Drive, Delete link; changes reach an open form. On the rating screen, under the rubrics and comment, you see each of the student's <b>textboxes</b> (with its word count) and the <b>photos</b> of each photo box (click to enlarge). <b>Request full-quality photo</b> asks one student to retake it unshrunk. Photos are saved to your Google Drive (“GradingGrid Student Uploads / course / paper”) and removed from Supabase. (Needs <code>sql/paper-uploads.sql</code> and then <code>sql/paper-uploads-boxes.sql</code> run once in Supabase; answers from the earlier AI feedback box also need <code>sql/paper-uploads-feedback.sql</code>.)</li>
<li>The paper information screen ends with the <b>Rubric Bank</b> (like Presentation Calc's, but its own bank): edit a rubric's wording, × to remove it, <b>+ Add Rubric</b>.</li>
<li><b>✎ Rate</b> — pick a student in the index on the left. Click a score for each rubric (<b>E</b> = exempt: left out of their total; <b>clear</b> = no score), write a <b>Comment</b>, then <b>Next ▸</b>. The total shows at the top right and in the index.</li>
<li>Change a rubric right there: <b>out of</b> (its points), its <b>%</b> weight (leave every weight blank to just add the points up; once any weight is set they should add up to 100%), <b>↑</b> to move it up, <b>✕</b> to take it off this paper. Double-click a rubric's wording to edit it.</li>
<li><b>Add a rubric</b> from the bank with the menu, or type a new one and press <b>+ New rubric</b> (it goes into the bank too).</li>
<li><b>⛶ Full screen</b> (on the rating screen) — grading fills the whole screen in two halves: by default the photos and textboxes on the left, rubrics and comment on the right, each half scrolling on its own. The top bar has the student, total, ◂ ▸ and a student menu, ↻ Check for new work and <b>✕ Exit full screen</b>. Keyboard rating works the same. <b>⇄ Arrange</b> chooses which block goes on which half and in what order; it's kept for all your papers until you arrange it again.</li>
<li><b>Rubric bank</b> — the Paper Grader's own bank, shared by every course (separate from Presentation Calc's), organised in <b>sets</b> (sections). For the open paper: <b>Use whole set</b>, or tick single rubrics from any set. <b>Edit set</b>: rename it, add, reword, move or delete rubrics, delete an empty set. <b>+ New set</b> adds one. Older rubrics sit in “General”.</li>
<li><b>🖨 Print / ✉ Email</b> — one page per student (or group): each rubric's score, the total and the comment. Print everyone rated or one person, or email each student their page as a PDF from your Google account (with a test send). Printed and emailed results are logged.</li>
<li><b>Main Scores</b> — in an item's Score Sources, give the Paper Grader a weight and choose the paper: the student's score is their total ÷ the paper's maximum × the item's points.</li>
</ul>`);
  add("presentation", "Scoring", "Presentation Calc", `
<p>Scores group presentations from several sources and combines them. It is laid out like Scoring → Quiz Bank: your <b>projects</b> (<b>+ New Project</b> is at the top; <b>Rename</b> and <b>Delete</b> sit under the picked project), then <b>Shared Projects</b>. A project has six numbered sections, in its own colour (pink): <b>1 Bridge</b> (its Gateway — <b>View Scores</b> and the Main Scores items out), <b>2 Student Groups</b>, <b>3 Rubrics</b>, <b>4 QR Forms</b> (blue), <b>5 Scores</b> (a score you type over the forms' score — a number, or E for exempt — has a dashed outline and stays when the forms are loaded again; empty the box to go back to the forms' score), <b>6 Print/Email Scores</b> (printing comments and group / student score pages, and emailing them as PDFs). In 4 QR Forms, the <b>Teacher forms</b> (teal), <b>Audience forms</b> (purple) and <b>Peer evaluation forms</b> (orange) are each one field in its own colour holding everything for that kind: <b>Counted by</b> (its Scoring mode — Peer evaluation too: Standard, Selective manual (a form per group), Fill in the blank, Comparative or Averaged, applied to each student's peer rating), Peer evaluation's settings, each form with all its settings shown under it, and <b>New QR Form</b>. The Index is on the left; the picked project is shown on the right with all its sections at once (click a heading to collapse it; remembered on this computer).</p>
<ul>
<li><b>Student Groups</b> — import the groups from your seating chart (it uses the group numbers on the desks).</li>
<li><b>Rubrics</b> — activate <b>Teacher</b>, <b>Audience</b> and <b>Peer</b> rubrics by choosing them from the <b>Rubric Bank</b>. The bank is shared by every project and course; use <b>+ Add Section</b> to organise it. Expand or collapse a section — collapsed sections are hidden from the drop-down lists, which keeps them short. Each rubric has a <b>Section</b> menu and ▲ ▼ arrows to move it.</li>
<li><b>🖥 Console</b> (top right of a project) — full screen, over the Index too, for running the presentations: <b>Teacher scores — enter by hand</b> at the top (folds away), then a field each for <b>Teacher</b>, <b>Audience</b> and <b>Peer Evaluation</b> (its QR code: Show / Launch / Close; Get Responses; who's logged in; its data), then the <b>Scores</b> grid. <b>Get all responses</b> refreshes every open QR code at once; <b>Auto-refresh</b> does it every 15 s, 30 s or 1 min. <b>⚙ Layout</b> arranges the windows — Standard or One column (the page scrolls), or windows that fill the screen and scroll on their own: Four (2 × 2), Big + 2 at the side, Wide top + 3 below, Three or Two side by side — with a list in each window to choose what it shows (choosing one already shown swaps them) and sliders for the dividers; remembered on this computer. Esc or ✕ Close goes back.</li>
<li><b>QR Forms</b> — <b>New QR Form</b> (below each list) adds a data set for that form (Teacher, Audience, Peer Evaluation); then click <b>Launch New QR Code</b> on its line. Each form shows its name line (QR code, last update, responses), its main buttons — <b>Enter by hand</b> (Teacher: its own window that stays open while you use the rest of the app; the rubric names stay at the top as you scroll; type <b>E</b> in a box for exempt — that group is exempt from that rubric, which is left out of its total and its maximum (a Teacher QR form has an <b>E</b> button too; Audience forms don't); under each comment box, a list of the ready-made phrases this form offers adds one to the comment; it saves as you type, and Save saves now without closing it) and Launch New QR Code (or Show QR Code) — and then all its settings, one labelled line each: <b>Form</b> (Time limit, Attempts, Show left, Style and its name; Teacher and Audience forms also <b>Submit with empty answers: On/Off</b> — Off means every score must be chosen before the form can be sent), <b>Instructions</b>, <b>Responses</b> (Get Responses, View Data — the data opens below, across the whole form; on an Audience form with its QR code open it starts with <b>Who's logged in</b>: every student's class number, name, pronunciation and School ID with Not logged in / Logged in / Sent answers, and Refresh — needs <code>sql/pres-logins.sql</code> run once in Supabase), <b>Comments</b> (On/Off, with the phrase collections this form offers and the shared phrases below it) and <b>QR code &amp; data set</b> (Close QR Code, Delete). Peer Evaluation's instructions, highest score and time limit are on its <b>Settings</b> line. <b>Attempts</b> (every form, on its line): how many times each person may send answers on that form — blank is unlimited; <b>Show left</b> beside it chooses whether people are told how many attempts they have left (someone who has used them all is always told); a new QR code starts the count again (needs <code>sql/pres-attempts.sql</code> run once in Supabase). <b>The Gateway</b> (the project's <b>1 Bridge</b> section, the same panel as a quiz's): Teacher forms and Audience forms each have a <b>Scoring mode</b>; <b>View Scores</b> shows each student's total as Main Scores receives it, and what the Teacher / Audience forms bring per group (for Comparative, each cell's before → after); <b>Out → Main Scores</b> chooses the items that take this project. The Scoring mode decides how several data sets make the Scores grid: <b>Standard</b> (the set In use), <b>Selective manual</b> (a set per group, and per rubric if you open a group), <b>Fill in the blank</b> (ticked sets, oldest first, fill each other's empty cells), <b>Comparative</b> (first vs last ticked set: learning gain, or shifted scale with 50% = no change) or <b>Averaged</b> (ticked sets averaged; a set without a score is skipped or counts 0). In the last three, each set has a <b>Counts</b> tick instead of In use. Students scan with their phones. <b>Show QR Code</b> reshows it, <b>Get Responses</b> collects answers, and the data set you pick is the one used.</li>
<li><b>Comment phrases</b> — in the Teacher section, keep your often-used comments in <b>collections</b> (shared by all courses; click a collection's name to fold it). Each phrase can have a category, so a collection can mix different kinds of phrases. Tick <b>Use</b> on the collections you want on <i>this</i> project's teacher form; they appear as the <b>Comments Selector</b> under each comment box, grouped by category. The Peer form shows each student only their own group members.</li>
<li><b>Who students rate</b> (Peer evaluation → Settings) — <b>Their own group</b> (standard), <b>The whole class — every student</b>, or <b>The whole class — chosen students only</b> (tick them; the others rate their own group). An open Peer form takes the change at once. A rating of yourself is never counted.</li>
<li><b>✓ In group score</b> (Scores → By group, above the orange <b>Peer Evaluation</b> column) — on (standard): the average of the members' ratings is part of the group's score, the same for everyone in it. Click it for <b>Not in group score</b>: group scores leave peer evaluation out, and each student's own rating counts only in their own total.</li>
<li><b>Exempt</b> (Scores → By student, in the Peer Evaluation column) — exempts that student: others don't rate them, they have nobody to rate, they aren't listed under “Not yet”, and peer evaluation is left out of their total. To exempt a whole group, type <b>E</b> in its Peer Evaluation box in By group.</li>
<li><b>Scores</b> — the grid of scores per group. The <b>Weight</b> row sets how much each rubric counts (percentages adding to 100); the Total Score column adds them up.</li>
<li><b>Absences</b> (in Scores) — a grid with one column per class on the attendance sheet. In the column of each class when presentations were given, choose <b>% of total</b> or <b>points off</b> and type the penalty for each attendance code (A, L, …); empty boxes mean no penalty, and a column with a penalty is tinted. A student's code on that class decides their penalty; penalties on several classes add up. Only that student's own score is reduced. <b>Penalized</b> below the grid lists who loses what. The By student view's <b>Override</b> can waive a penalty or force one (as "A" on each penalty class).</li>
<li><b>Video Presentations</b> (+ Add Scoring Tool → Video Presentations) — a Presentation Calc with a <b>Videos</b> section (before QR Forms). <b>Launch New QR Code</b> opens the <b>Video links</b> form: a group member scans it, types their School ID and pastes the group's YouTube link (unlisted is fine). One link per group: a newer one replaces it. <b>Get Links</b> copies them in (they also come in by themselves when you look). You can also paste a link into a group's row. <b>⧉ Open player window</b> opens the player; move it to the screen everyone sees and leave it open. <b>▶</b> on a group (or <b>▶ Start</b>) plays that video there; when it ends, GGO shows <b>Next: Group N ▶</b>. ⏮, Pause and From the start control the player. The Console has the same controls in its <b>Videos</b> window. Needs <code>sql/video-links.sql</code> run once in Supabase.</li>
</ul>
<p>You can also email each student or group a PDF report from this tool.</p>`);

  add("quizbank", "Scoring", "Quiz Bank", `
<p>Where quizzes, surveys and answer collections are made, given and looked at. The <b>Quiz index</b> is on the left; the quiz you pick is on the right.</p>
<h4>The buttons at the top</h4>
<ul>
<li><b>Courses</b> lists quizzes course by course: <b>This course</b> first, then each other course, then <b>Homeless Quizzes</b> (quizzes no course uses). <b>Quizzes</b> lists every quiz once, with the courses that use it.</li>
<li><b>+ New ▸</b> — Quiz, Answer Collection, Research Survey, Formative Survey or Quiz Game. <b>Upload from sheet</b> makes a quiz from a filled-in sheet.</li>
<li><b>Upload scores (CSV / Excel)</b> — scores for a test marked outside GGO; they are listed under <b>Uploaded scores · this course</b>.</li>
<li><b>Control</b> (type and search), <b>Stats</b> and <b>Settings</b> are {{on the bars at the bottom|at the right end of the leather strip}}.</li>
</ul>
<h4>The picked quiz</h4>
<p>Under its name in the index: <b>▶ Quiz game | ⚙</b>, <b>Duplicate</b> (a separate variation), <b>Rename</b> and <b>Delete</b>. On the right, its numbered sections; click a heading to fold it.</p>
<ol>
<li><b>Bridge</b> — <b>View Scores</b>, and the Main Scores items its scores go to.</li>
<li><b>Quiz Formatting</b> — <b>Type</b> (how answers are collected), the student form's <b>style</b>, <b>Export</b>, <b>Download as sheet</b>, and <b>Printing</b>: the <b>🖨 Printing editor</b> opens in its own window (over the page if pop-ups are blocked): <b>1</b> what to print — <b>Quiz + marksheet</b>, <b>Quiz only</b> or <b>Marksheet only</b>; <b>2</b> which marksheet — <b>Standard</b> or <b>OMR</b>; <b>3</b> names, separately <b>on the quiz pages</b> and <b>on the marksheet</b> — <b>No names printed</b> or <b>Student names printed</b> (class number, name and its pronunciation, School ID; any names make one set per student and the preview shows every page; no names: the preview shows one). Below that, every option in sections that fold: Contents (instructions with a <b>bank of saved instructions</b>), Mark sheet, <b>Cover page</b> (Classic, Exam, Simple or Formal; edit what it shows, a <b>bank of saved messages</b>, and <b>Save this cover</b> to use it again), Font, Questions (number style, spacing, option layout), Page (paper, margins, <b>header and footer text</b>, page numbers) and Layout. On the right, <b>👁 Preview</b> or <b>▦ Layout editor</b>: every page in miniature as it will print — click a question block to set its width (full line, 1/2, 1/3, 1/4), start a new page there, or keep it with the one before — hold <b>Shift</b> or <b>⌘ / Ctrl</b> to pick several blocks and change them together (or <b>Select all questions</b>); the pages follow the spacing you choose. Quiz + OMR marksheet is two printouts with their own Print buttons. Saved texts and covers are kept in your account (printbank.json)</li>
<li><b>Questions</b> — sections, questions and points; <b>Edit</b> opens the editor.</li>
<li><b>QR Forms / Student Answers</b> — first <b>Counted by</b> (the Scoring mode: how the forms make each student's score), then each form with its name, QR code, last update, responses and settings: <b>Get Responses</b>, <b>View Answers</b>, <b>Copy link</b>, <b>Close QR Code</b>, <b>Delete</b>. <b>New QR Form</b> adds one; <b>QR Form Details</b> opens the full page. <b>Add OMR Marksheet</b>: upload the scanned OMR sheets (a PDF or pictures) or take pictures with a phone or tablet camera, check the unclear marks, and save them as a paper form.</li>
<li><b>Results</b> — answered, average, highest, lowest and QR forms open, who hasn't answered yet, and <b>Print / email scores</b>: one page per student showing their <b>total score only</b>, the score <b>and their answers</b>, or the score, answers <b>and the right answers</b> (beside each wrong one; total score only prints as slips, several to a page, to cut apart) — for every student with a score or one student; <b>Print</b>, or <b>Email</b> each student their page as a PDF through your Google account (they need an email address on the Roster; {name}, {quiz}, {score} and {course} fill in the subject and message; a test address sends one sample to you; <b>Emailed so far</b> lists who has had it); <b>Open</b> shows every answer.</li>
<li><b>Sharing</b> — the courses that use the quiz; <b>Use in…</b> ticks more.</li>
</ol>
<ul>
<li><b>🖥 Console</b> (top right, for a quiz in this course) fills the whole screen for running the quiz in class: its sections as windows — QR Forms, Results, Questions, Quiz Formatting, Bridge, Sharing — with the same buttons as here; <b>Get all responses</b> brings in every open QR form's answers, <b>Auto-refresh</b> does it every 15 s, 30 s or 1 min, and <b>⚙ Layout</b> arranges the windows (as in the Presentation Calc's Console). Opening a page (Edit, Open, QR Form Details) closes the Console; Esc or ✕ Close goes back.</li>
<li>Each quiz exists once and can be used in many courses: giving it in a course adds it there, and <b>Use in other courses…</b> ticks more. Fixing a quiz changes it everywhere and re-grades answers; <b>Duplicate</b> makes a separate variation. A quiz this course doesn't use can still be fixed here: <b>Edit questions</b> opens it with no students (an orange bar says so); <b>Save</b> puts the changes in every course that uses it.</li>
<li><b>Mark sheets (Quizzes → a quiz's Quiz Formatting → Printing editor → OMR mark sheet; read them with QR Forms / Student Answers → Add OMR Marksheet)</b> — paper answer sheets for the multiple-choice and multiple-select questions, read from scans in the browser (nothing is uploaded). <b>1 Print sheets</b>: one per student with the name printed, or blank ones where students fill in their School ID in bubbles (digit IDs only); A4 or Letter; print at 100%. Other question types are listed as “answered on the question paper”. Each printing is remembered, so sheets printed before the quiz was edited still read. <b>2 Read scans</b>: drop a PDF from the copier or pictures (200–300 dpi; slightly crooked, upside down or sideways is fine). Each sheet is listed with its student, answers and score; orange answers need a look (two bubbles filled, or a light mark) — click one to see the marks and choose; a School ID not on the roster, or two sheets for one student, is flagged too. <b>Save to Results</b> puts them in a <b>paper form</b> (new, or an earlier one: a student's new sheet replaces the old), which works with the scoring modes like any QR form; <b>Add scans</b> on its line reads more. Answers can still be changed in Results.</li>
</ul>`);

  add("testbank", "Scoring", "Quizzes & uploaded scores", `
<h4>Where quizzes and uploaded scores live</h4>
<ul>
<li>Everything is in <b>Scoring → Quiz Bank</b>, a scoring tool like the Presentation Calc: add it with <b>+ Add Scoring Tool → Quiz Bank</b> (one per course; its tab comes right after Main Scores). It replaced the Quiz Bridge, and quizzes are no longer in Class Material (Class Material keeps Slideshows, Worksheets, Interactives and Quiz Game). Removing the Quiz Bank tab only hides it: the quizzes, QR forms and scores stay, and come back when you add it again. Opening a quiz from elsewhere (Quiz Game, a link) adds the tab by itself.</li>
<li><b>Uploaded scores</b> — scores for one test marked outside GGO (a paper test, another app). <b>Upload scores (CSV / Excel)</b> (at the top), then match the file's columns (which row is the header, which columns hold names / School IDs / scores). It appears in the index under <b>Uploaded scores · this course</b>. Its screen: its name, <b>Re-match</b>, <b>Delete</b>, then <b>Gateway</b> (the file in, its Main Scores items out) and <b>Scores</b> (max score, each student's score, rows that matched no one).</li>
<li><b>The Gateway</b> — the same panel for a quiz, an uploaded test and a Presentation Calc project: <b>In</b> (its QR forms and their <b>Scoring mode</b>; for a project, Teacher forms and Audience forms each with a mode, and Peer evaluation), <b>View Scores</b> (each student's score as Main Scores receives it; for a project also tabs with what the Teacher and Audience forms bring per group) and <b>Out → Main Scores</b> (the items that receive the scores, with a live line saying how many students have a score going through). <b>Choose… / Change…</b> on the Out line: tick each Main Scores item it should count toward (as many as you like). A ticked item opens its <b>Sources</b>, the same as in Main Scores: how much comes from this quiz/test, from scores typed into Main Scores (Manual) and from any other scoring tool (choosing its project or paper), with a total that should be 100% (<b>All from this quiz / project</b> sets it in one click). Main Scores updates at once.</li>
</ul>
<h4>A quiz's page (in Scoring → Quiz Bank)</h4>
<ul>
<li>At the top: its name, type, questions and points, and <b>Export ▾</b>. Where its scores go is set in the Gateway at the top of its QR forms (Scoring → Quiz Bank → Quiz information).</li>
<li>Two steps: <b>1 Questions</b> (the editor) and <b>2 Results</b>. This course's QR forms have their own screen, <b>QR Form Details</b> (Quiz information → QR forms → <b>QR Form Details</b>).</li>
</ul>
<h4>Kinds of quiz</h4>
<ul>
<li><b>Quiz</b> — questions with text, scored by points (multiple choice and fill-in-the-blank, in sections).</li>
<li><b>Answer Collection</b> — the same, but each question is just a number and options, to match a paper test sheet.</li>
<li><b>Research Survey</b> — like a quiz but with no points and no correct answers; meant for collecting data to export.</li>
<li><b>Formative Survey</b> — a survey you run again and again. Each QR launch is saved as a run, and Show Results compares the runs side by side (percent per option and average choice).</li>
</ul>
<h4>Quiz editor (1 Questions)</h4>
<ol>
<li>Open <b>settings</b>: option label style (A, a, 1, I…), number of options, <b>time limit</b>, <b>attempts</b> allowed and which attempt counts.</li>
<li>In each section add questions: <b>+ Multiple choice</b>, <b>+ Multiple select</b> (students tick every option that applies; tick all the correct ones, with optional <b>Partial credit</b>) <b>+ Fill in the blank</b> or <b>+ Long answer</b> (a big text box students type into; marked by hand in Results ▸ Edit mode, 0 to its points; prints as writing lines). Set points, the correct answer, and alternate accepted answers for blanks. <b>Line below</b> puts a dividing line under a question on the students\' form. The <b>Type</b> menu at the top switches the item between Quiz, Answer Collection, Research Survey and Formative Survey. <b>Duplicate</b> copies a question.</li>
<li><b>Delete attempt</b> (next to a student's name in Results Edit mode, and in survey responses) erases that one attempt and re-calculates the score. If the QR code is open, the server's copy is deleted too, so the student can try again.</li>
<li><b>↑ ↓ arrows</b> on every question and box move it up or down. A Paragraph and its questions move together as one unit; a question inside a Paragraph moves only among its own Paragraph's questions. Question numbers always run through the whole test.</li>
<li><b>+ Paragraph</b> adds a text box with no question number (a reading passage). Use its <b>Add question</b> menu to attach ordinary questions, which keep their numbers; the box and its questions stay together as one unit. <b>+ Text box</b> adds a plain unnumbered text box for explanations or headings.</li>
<li><b>🖼 Picture</b> (in an Instructions box's <b>Add question</b> menu, or a question's Add above / Add below): a picture block that sits right under the instructions, with its unit's questions. <b>Choose picture…</b> opens your Google Drive picture library (GradingGrid Class Material › Images, the same as slideshows) where you can also upload one. A chosen picture is shared as “anyone with the link can view”, so students' phones, printouts and the quiz game (on the instructions screen) can show it. Small / Medium / Large sets its size; the box underneath is an optional caption.</li>
<li><b>Units:</b> an <b>Instructions</b> box starts a unit — the questions under it, up to the next Instructions box — and each question has a <b>Line below</b> button (off by default) that adds a thin dividing line after it (in the editor, the student form and printouts). An Instructions unit is drawn as a box: the instructions on top and its questions inside it; a new unit shows an empty slot until you use the box's <b>Add question</b>. Questions cannot stand alone: a section's header only has <b>+ Instructions</b>, and each box's <b>Add question</b> menu holds every question type, Paragraph and Text box. Clicking a section's heading collapses or expands it. The ▾ button on an Instructions or Paragraph box folds its questions into it; deleting an Instructions or Paragraph box deletes the questions inside it. Enter moves to the next box down. The <b>List ▾</b> button in question, Instructions, Paragraph and Text box editors puts a list marker on the line: dots, numbers, roman numerals (capital or small), triangles, or letters (capital or small); the <b>Margin</b> tick at the bottom of that menu keeps the list's text lined up under the first word when it wraps (otherwise wrapped text goes back under the marker; the margin shows on the student form and printouts), Enter continues the list and Enter on an empty item ends it, and numbers count up by themselves. <b>Question Reference:</b> drag a question's <b>Q</b> pill into any of those text boxes, or type <b>#42#</b> (the question's number between two # signs), and a reference like (Q42) appears; it changes by itself whenever the question's number changes. A <b>Text box</b> has a <b>Border</b> tick that draws a border around it. Untick <b>Show words</b> to hide the instruction text from students and printouts. On each question, <b>Add above</b> (top) and <b>Add below</b> (bottom) add a question, Paragraph, text box, or Instructions (a new unit). Question text and instructions have a small editor: <b>B</b>, <i>I</i>, <u>U</u>, AA (all caps), small caps, <b>Normal</b> (clears formatting from the selected text) and a colour picker — select the text first.</li>
<li><b>Instructions</b> — add a text box of instructions with <b>+ Instructions</b> (section bar), or above/below one question from its <b>Instructions ▾</b> menu or the question-type menu. They show on the student form and in printouts.</li>
<li><b>Quiz sheet (CSV / Excel):</b> <b>Download as sheet</b> (in a quiz's <b>3 Quiz Formatting</b> section in Scoring → Quiz Bank — with Type, Student form style, Print, Mark sheets and Export; in the Scoring tab's quiz editor; <b>Example sheet</b> in Scoring → Quiz Bank) downloads a CSV laid out for Excel: one row per item in reading order (QUIZ, SETTING, SECTION, INSTRUCTIONS, PARAGRAPH, TEXT, QUESTION) with columns for type, points, correct answer, other accepted answers, number of options, lines, line below and Option 1, 2, 3… An empty quiz gives an example sheet with notes on what to type where. Fill the sheet in (CSV or .xlsx) and click <b>Upload quiz contents</b> to create it as a new quiz (in the Library, the Library's own button creates a Library item). Anything that can't be read is listed after the upload. Formatting inside text (bold, colours) isn't carried in the sheet. In the Library's Export menu there is also a <b>Quiz template</b> entry for each item.</li>
<li><b>Re-order sections:</b> each section's toolbar has <b>▲ Move up</b> and <b>▼ Move down</b>. In the Print dialog, a Marksheet's <b>Section titles</b> tick shows or hides each section's title above its first question. Printed pages are broken by the app itself: a question (its text, options and answer lines), a text box or an instructions box always moves to the next page whole rather than being cut in half.</li>
<li><b>Cover page</b> (in the Print dialog): tick <b>Add a cover page</b> to put a page on top of the booklet that hides the questions until students are told to turn it over; choose what it shows (title, course, name/ID lines, date, number of questions, total points, time allowed, number of pages) and a message, and optionally a blank back for double-sided printing. On a printed marksheet, the last question of each Instructions box has a thin line under it.</li>
<li><b>Print</b> (in the editor) opens a print dialog with a live preview: font, size, spacing, pagination, borders. A Quiz or Survey prints a question sheet; an Answer Collection prints a test booklet and/or a matching marksheet (bubbles and blanks only).</li>
<li>The maximum score is the total of the question points.</li>
</ol>
<h4>Several attempts per student</h4>
<ul>
<li>Every attempt is kept. Each course chooses a <b>Scoring mode</b> in <b>QR Form Details → Scoring mode</b> (this course only; also in Quiz information → QR forms, at the top):
<ul>
<li><b>Standard</b> — you pick one QR form. A student's attempts on it fill each other's blanks (for running out of time). Students who didn't use it get no score.</li>
<li><b>Selective manual</b> — per student, choose which form counts (Results → By student → <b>Counts</b>), and with <b>Per question</b> choose a form for single questions.</li>
<li><b>Fill in the blank</b> — all ticked forms; each question keeps its first answer, later forms only fill blanks, so guessing again can't change an answer.</li>
<li><b>Comparative</b> — the earliest ticked form against the latest. <b>Learning gain</b>: the share of possible improvement made (a drop scores 0). <b>Shifted scale</b>: 50% means no change, higher is improvement, lower is a drop.</li>
<li><b>Averaged</b> — the ticked forms' scores averaged; choose whether a missed form counts as 0 or is skipped.</li>
</ul>Quizzes with no mode chosen keep the earlier rule (best / latest / first / combined attempt).</li>
<li>In <b>Results → By student</b>, <b>Score</b> shows what goes to Main Scores, and <b>Change</b> the difference between a student's first and latest attempts.</li>
</ul>
<h4>Collecting answers (QR Form Details)</h4>
<ol>
<li><b>＋ Launch QR form</b> (<b>＋ New form</b> once there is one) — students scan, enter their School ID, and answer on their phones (a timer shows if you set one). Give each sitting its own form, e.g. “Period 2” or “Retake”; untick <b>Counts toward scores</b> to leave a form out.</li>
<li><b>Get responses</b> — brings answers in and grades them. <b>Close</b> ends a form: it collects the responses first (if that fails, the form stays open), so no answers are lost; then its link and QR code stop working.</li>
</ol>
<h4>Results</h4>
<ul>
<li><b>Show Results</b> — a grid with ● correct and ✕ incorrect (surveys show a summary of every answer).</li>
<li><b>Results</b> — one screen with a <b>View</b> mode (sortable grid of ● / ✕, times) and an <b>Edit</b> mode: change a student's answer, fix an answer key (scores recalculate), combine a student's duplicate entries one by one or all at once. <b>Quiz stats</b> (high, low, median, average…) sit at the bottom.</li>
<li><b>Export CSV ▾</b> — Responses, Scores per question, or Question summary, opened in Excel.</li>
<li><b>Send scores</b> (under the Results grid) — print a student's score page or email it to them as a PDF (one student or everyone). It uses the attempt that counts toward Main Scores, can list each question with their answer and points, and can show the correct answers. Students need an email address on the Roster.</li>
</ul>
<h4>Quiz game (live, on students' phones)</h4>
<ul>
<li>In Quiz information, <b>▶ Quiz game</b> plays the quiz's multiple-choice and multiple-select questions live. Choose the time per question, points (faster correct answers get more, or every correct answer the same), nicknames or real names, and optional groups.</li>
<li>The big screen shows a QR code and a game code. Students log in with their School ID, pick a nickname (and group), and appear on the screen. Click a name to rename or remove them. Press <b>Start</b>.</li>
<li><b>⚙ Quiz game settings</b> (⚙ beside ▶ Quiz game, or in Quiz Game) open in their own window: <b>Metadata</b> (textbook, chapter / unit, topic, grammar, vocabulary, difficulty, CEFR level, tags, notes — for sorting and the Quiz Game index) and <b>Settings</b>: <b>Gameplay</b> (time, points, who can play, names, groups, shuffle, question text on phones — the game starts with these; you can still change them when you start) and <b>Style</b> for the big screen (a background for every screen or one for each — ready-made, one colour, two colours or a picture's web address; fonts and a heading font; heading style; text size; heading, text and accent colours; answer colours), with a live preview of each screen. Saved with the quiz, so every course plays it the same way.</li>
<li><b>Instruction groups</b>: an Instructions note starts a group of the questions after it (a new section does too). <b>Keep questions in their instruction groups</b> (on by default) makes <b>Shuffle</b> mix questions only inside each group, with the groups in order. <b>Show a group's instructions on the big screen before its questions</b> puts the instructions (and any Paragraph) up before the group's first question; press <b>Start the questions ▶</b> to go on. Phones keep their last screen meanwhile.</li>
<li><b>Who can play</b> (in the game's setup): <b>Students on the roster</b> (they log in with their School ID) or <b>Anyone — no School ID</b>, for testing a quiz yourself or playing for fun: phones skip the School ID and only choose a nickname (each browser tab is its own player, so you can test with several tabs). An open game's answers aren't saved to Results.</li>
<li>Each question shows on the screen; phones show the answer buttons. When everyone has answered or the time runs out, the screen shows the right answer, how many chose each answer, and who got it right with their points. Then the leaderboard (and group standings), and a podium at the end. Enter or → moves on.</li>
<li>A phone that reloads or loses Wi-Fi rejoins where the game is. Answers are timed by the server.</li>
<li><b>Save answers to Results</b> (at the end) adds everyone's answers to the quiz as a form in QR Form Details. It doesn't count toward scores until you tick it.</li>
<li><b>Quiz Games</b> (the last section of the Quiz index): <b>+ New ▸ Quiz Game</b> makes a quiz just for playing — it isn't graded or bridged, and its choices can be left blank (A, B, C… only) for questions on a slide or paper. Any quiz played as a game is listed here too. Pick one to play it with this course (<b>▶ Play with this course</b>), edit it, and see <b>Games played</b>: when, which course, how many played, and the top three.</li>
<li>One-time setup: run <b>sql/quiz-game.sql</b> in Supabase (SQL Editor).</li>
</ul>
<h4>Using a quiz in other courses</h4>
<p>A quiz exists once: in Scoring → Quiz Bank, giving it in a course adds it there, and <b>Use in other courses…</b> picks more. Fixing a quiz changes it in every one of them and re-grades their answers.</p>`);

  add("reportcard", "Course tabs", "Report Card", `
<h4>Student Consultation</h4>
<p>Choose a student from the list to see everything about them in one place: attendance details, scores and notes. Handy for a one-to-one meeting.</p>
<h4>Report Card</h4>
<ol>
<li><b>Items to include</b> — tick the scoring items that should appear (<b>Select All</b> / <b>Select None</b>), then <b>Save Selection</b>.</li>
<li>Choose a student and click <b>Print This Student</b>, or click <b>Print All Students</b> for the whole class.</li>
<li>Use the <b>Email report cards</b> section to email each student their own report; the subject and message can use {name}, {course} and similar words that fill in automatically.</li>
</ol>`);

  add("journal", "Course tabs", "Journal", `
<p>{{A notebook for each course: the <b>index</b> on the left, the entry you picked on the right. The bars at the bottom open <b>Control</b> (sort and filter), <b>Stats</b> and <b>Settings</b>.|A bound book for each course, open at the latest entry. The buttons are on the leather strip; use ‹ › at the sides to turn the page.|A book for each course, open at the latest entry. Use ‹ › at the sides to turn the page.}}</p>
<ul>
<li><b>+ New Entry</b> — add a subject and date, tick students if it's about someone (none = the whole class), write the entry, and choose or add tags.</li>
<li><b>Show entries</b> — {{<b>Full</b>, <b>Partial</b> or <b>Compact</b>: how much of each entry the index shows (Compact: titles only)|<b>Full</b> (one entry on a page), <b>Partial</b> (up to three on a page) or <b>Contents</b>: every entry with its page number; click one to open the book there|<b>Full</b> (one entry on a page), <b>Partial</b> (up to three on a page) or <b>Compact</b> (up to six, titles only)}}. Entries are in date order. That day's attendance, and each student's attendance and score so far, are kept with the entry (turn this off in Journal Settings).</li>
<li><b>{{Stats|Entry Counts &amp; Timeline}}</b> — entries per month, per tag and per student (fewest first, so you can see who has been missed). Click a tag under <b>By tag</b> to list only its entries.</li>
<li>{{<b>Control</b> — sort, and find entries by date, tag, student or word. <b>Export CSV</b> is in <b>Settings</b>|<b>Search &amp; Report</b> — filter by date range, tag, student or keyword, then <b>Export CSV</b>}}.</li>
<li>The entry box has a small editor: <b>B</b>, <i>I</i>, <u>U</u>, AA (all caps), small caps, <b>Normal</b> (clears formatting from the selected text) and a colour picker. Select text first. Formatting shows in the book and the full-entry window; search and CSV use plain text.</li>
<li><b>Keyboard shortcuts</b> in the entry box (Ctrl on Windows/Linux, Cmd on Mac): +B bold, +I italic, +U underline, +Z undo, +Shift+A ALL CAPS, +Shift+K small caps, +Shift+L bullet, +Shift+9 check box, +Space clear formatting, +Enter adds/saves the entry. Alt+Shift+A / S / N / L / K also work.</li>
<li><b>Bulletin</b> ({{the first section of the index|the cork board above the book|above the book}}) — the entries you mark with <b>Post to bulletin</b> (on the entry, or the <b>On the bulletin</b> switch while writing), from <b>all your courses</b>, newest first. Each one stays an ordinary entry in its own journal too. One from another course opens to read: <b>Open in its course</b> goes there to edit it, and <b>Take off the bulletin</b> removes it from here only.</li>
<li>{{<b>Pin</b> on an entry lists it under <b>Pinned</b>, at the top of the index|<b>Pin to margin</b> on an entry moves it out of the book, to the <b>Margin</b> card below it|<b>Pin to margin</b> on an entry moves it out of the book, to the <b>Margin</b> below it}}; click again to put it back.</li>
<li><b>Check list</b> switch: turns the whole entry into a task with a large <b>To do / Done</b> button that turns green when completed. In any entry, <b>• List</b> puts a bullet on the current line and <b>☐ Item</b> a click-to-tick circle; Enter continues the list, Enter on an empty item ends it.</li>
<li><b>Also show this entry in other courses…</b>: tick course names (bright on dark = off, dark on bright = on). The entry then appears in those journals and can be edited, ticked or deleted from any of them; each course keeps its own student list for it.</li>
<li>{{Autosave keeps the journal saved; with Autosave off there is a <b>Save</b> button at the top|Click <b>Save Journal</b>, or leave Autosave on}}.</li>
</ul>`);

  add("classmaterial", "Course tabs", "Class Material", `
<p>What you teach with: lesson plans, slideshows, worksheets, class polls and quiz games. {{The names in the top screen, under the course's tabs,|The colored tabs along the top|The names at the top left}} are its parts: <b>Today's Lesson · Lesson calendar · Slideshows · Worksheets · Interactives · Quiz Game</b>. (Quizzes that are graded are in <b>Scoring → Quiz Bank</b>.)</p>
<h4>Plan the lessons</h4>
<ul>
<li><b>Today's Lesson</b> — the index lists your lessons (by number and/or date, as in the Lesson calendar), opening on today's, or the next one. Click a lesson to see its plan and everything prepared for it: <b>▶ Present</b> a slideshow, <b>🖨 Print</b> a worksheet, open a poll, show a quiz's QR code or <b>▶ Play</b> a quiz game. <b>Details</b> goes to it in its own section.</li>
<li><b>Lesson calendar</b>, from top to bottom:
<ul>
<li><b>1 Settings</b> — semester / term name, unit label, label by, <b>Number of classes</b> (adds or removes lessons at the end) and <b>Lessons are</b>: <b>Numbered only</b> (Lesson 1, 2, 3…), <b>Tied to a date only</b>, or <b>Numbered and dated</b>.</li>
<li><b>2 Dates</b> (shown when lessons are tied to dates) — term starts / ends, meets on, no class on, and the button that puts the meeting dates on the lessons in order (with no lessons yet it makes one per meeting date); a date can also be typed on any lesson.</li>
<li><b>3 Links</b> (each optional; each lesson can have its calendar entry, its slideshow and its class in Attendance) <br><b>Link with Attendance</b>: Attendance follows this calendar — one class per lesson, in this order, with these dates (or numbers only) — and its classes and dates are then edited here (Attendance shows a 🔗 note and its dates are locked). Attendance already taken stays with its lesson when lessons move; deleting a lesson removes its class. The same switch is in Attendance → Settings, where, unlinked, you set your own classes and dates and choose <b>Classes shown as</b> numbers only, dates, or both.<br><b>Link with Slideshows</b>: a slideshow is made for a lesson (its cover, goals and calendar slide follow it); a <b>unique slideshow</b> with no lesson (a make-up class, a special event) can still be made. The <b>Class calendar</b> slide (Slideshow editor) shows a set number of <b>Lessons per slide</b>; when there are more, it either <b>moves with the lesson</b> (one slide: the 2 lessons before this one at the top, then the rest; header always shown) or is <b>split over two or more slides</b>. The same switch is at the top of Slideshows. Unlinked, those slides don't follow a lesson (you can still choose the lesson a slideshow is for).</li>
<li><b>Lessons</b>: title, goals, materials, homework, ↑ ↓ to order them (until they go by date), ✕ to delete, + Add a lesson.</li>
</ul></li>
<li><b>For lesson</b> — on a slideshow, worksheet, poll, quiz or quiz game: choose the lesson it's for, and it appears there in Today's Lesson. <b>+ Another lesson</b> uses it in more than one. While slideshows are linked with the calendar, a slideshow's first lesson is the one its cover, goals and calendar slides follow.</li>
</ul>
<h4>Slideshows and worksheets</h4>
<ul>
<li><b>Slideshows</b> and <b>Worksheets</b> (documents and spreadsheets) — the buttons at the top make new ones and connect Google Drive. The <b>index</b> on the left lists them (with a search box); pick one to see its information and buttons on the right: Open / Present, ✎ Slideshow editor, Rename, Duplicate, Remove from list, Delete — or, for a file linked from the template, Make this course's own copy.</li>
<li><b>Pictures</b> and the <b>Materials Bank</b> — two more pages of Slideshows, on the {{bars at the bottom|ribbons at the bottom}}.</li>
<li><b>Preview</b> — pick a worksheet or slideshow: its pages (the first 10) or slides (the first 60) show under its buttons. The first time, press <b>Show preview</b> to connect to Google Drive. It updates when you come back from editing the file in Google; <b>↻</b> makes it again.</li>
<li><b>Who makes what:</b> GGO makes the <b>cover</b> and the slides tied to <b>scheduling and scoring</b> (Today's goals, seating charts, the class calendar, QR forms) and rebuilds them when those change. <b>Lesson content</b> is made by you directly in Google Slides; GGO never changes your own slides.</li>
<li><b>✎ Slideshow editor</b> (on a slideshow; <b>+ New slideshow</b> too) opens in its own window. On the left: the name, lesson and style, <b>🗂 The whole slideshow</b>, and GGO's slides (Cover, Today's goals, Seating charts, Class calendar, QR slides) to tick, order and set up. <b>The whole slideshow</b> shows every slide as it is in Google Slides: GGO's (green, with ↑ ↓ to move just that slide, and Set up) and <b>your own slides</b>, which GGO never changes. Each GGO slide shows where it is (Slide 4 of 12, ↑ Move up / ↓ Move down, Rebuild just this slide now); a newly ticked one has <b>Put it</b>: after GGO's slide before it in the list, at the start, at the end, or after any slide. <b>Save & rebuild</b> rebuilds only GGO's slides, each where it is now — also if you moved it in Google Slides — so slides you made or edited in Google Slides stay exactly as they are; adding or removing one of GGO's slides only moves the slides after it up or down by one.</li>
<li><b>QR slides</b> — in a slideshow’s <b>Setup…</b>, <b>Open QR forms — click to add a slide</b> lists every QR form open in the course right now (quiz forms, and Presentation Calc Teacher / Audience / Peer forms). Click one to add a ready slide: its QR code on the right half, the course and quiz / project name top left, and a two-step picture — ① the login screen (School ID, or a name for teachers, with an example typed in) and ② what to fill in next (questions, scores for each group, or ratings of group members). A form already in the slideshow shows ✓. Such a slide stays with that one form (it says so if the form is closed). <b>＋ QR slide that follows a quiz or project</b> instead always shows the newest QR code of that quiz or project. Each QR slide’s background colour and example School ID are set in its panel; QR slides update by themselves (or when you press Present).</li>
<li><b>QR placeholder slide</b> (slideshow editor → <b>＋ QR placeholder</b>, or “A placeholder” in a QR slide's <b>Which QR code?</b>): holds a place in the slideshow for a QR form you'll set up later. Its <b>Memo</b> (e.g. “Unit 3 vocab quiz — Thursday”) shows on the slide and in the editor's list. When the form is ready, choose it in <b>Which QR code?</b>: the placeholder becomes its QR slide, in the same place.</li>
</ul>
<h4>Interactives</h4>
<ul>
<li><b>Class poll</b> — <b>+ New class poll</b>, then the question and its answers — <b>Understanding</b> (I'm lost … Got it!), <b>Star rating</b>, <b>How often</b> (Never … Always), <b>Agree / disagree</b>, <b>Feelings</b>, <b>Yes / no</b>, or <b>My own answers</b> (2 to 8, one per line). <b>▶ Open the poll</b> makes its QR code: students scan it and tap an answer — no login, one vote per phone, which they can change while the poll is open. The results show as bars in the poll's information, and big in the <b>📊 Live results window</b> (with the QR code). <b>Live in a slideshow</b>: <b>Add a poll slide</b> puts a slide at the end of one of your slideshows with the question, a bar for each answer and the QR code; with <b>Live on the slide</b> ticked, GradingGrid redraws the bars every few seconds while the poll is open (keep GradingGrid open in a tab while you present; Google Slides shows the change within a few seconds). <b>Close the poll</b> stops the voting; <b>Clear the votes</b> starts counting again; <b>New round…</b> unlocks the question for a fresh QR code. Needs <code>sql/class-polls.sql</code> run once in Supabase.</li>
</ul>
<h4>Quiz games</h4>
<ul>
<li><b>Quiz Game</b> — make and manage quizzes played live on students' phones. <b>Show</b>: <b>Quiz Games</b> (Quiz Games, and quizzes that have been played as a game) or <b>All quizzes</b> (any quiz with multiple-choice questions can be played). <b>+ New Quiz Game</b> makes one and opens its questions. The index has two sections: <b>Quiz Games</b> (made here, only for playing) and <b>Other quizzes played as games</b> (plus <b>Other quizzes</b> when showing All quizzes). <b>Quiz game settings</b> (here, or the <b>⚙</b> half of the <b>▶ Quiz game | ⚙</b> button on a quiz in Scoring → Quiz Bank) sets the quiz's textbook, chapter / unit, topic, grammar, vocabulary, difficulty, CEFR level, other tags and notes — saved as you type, shown under the title here, and searchable. In <b>Control · Find</b>, above the index, <b>Sort by</b> orders each section by name, textbook, chapter / unit, topic, grammar, difficulty, CEFR level, last played, times played, players, questions, playable questions, last edited, date made or type (quizzes with nothing set go last), with <b>Order</b> to flip it; the chosen attribute shows on each row. The right-hand screen has <b>▶ Play with this course</b>, <b>Edit questions</b> and the quiz's games played. <b>Games played</b> ({{the bars at the bottom|the ribbons at the bottom}}) lists every game of every quiz. Any quiz can still be played from the <b>Quiz Bank</b> (its <b>▶ Quiz game</b> button).</li>
</ul>`);

  add("settings", "Settings", "Global Settings", `
<ul>
<li><b>Account</b> — sign in / out. After signing in you can <b>Show password</b>, <b>Change password</b>, and on the login screen use <b>Forgot password?</b> to get a reset email.</li>
<li><b>Google account</b> — the Google account (for example a Gmail) where Class Material keeps your slideshows, documents and spreadsheets; emailing students and Google Forms use it too. It can be different from the email you sign in with. <b>Link a Google account</b> opens Google's account chooser; <b>Change Google account…</b> switches (files already made stay in the old account's Drive). The link is saved with your account, so every computer uses the same one, and choosing a different account in Google's window is refused.</li>
<li><b>Autosave</b> — turn on or off.</li>
<li><b>Theme</b> — how the app looks. Tron: Legacy and Vintage also arrange the pages in their own way, and this help follows the theme you are using. <b>Text size</b> makes everything larger or smaller.</li>
<li><b>Tablet mode</b> — for an iPad or another touch screen; only the device you turn it on for changes. Buttons get larger, a course has one slim bar at the top (<b>← Courses</b>, the course's name, Timer, full screen, ⚙ and i), and pop-out windows such as the Timer or a QR code open as panels inside GGO: drag one by its top edge, resize it at its lower right corner, <b>⤢</b> fills the screen, <b>✕</b> closes it. <b>To hide the browser's bars</b>, add GGO to the Home Screen in Safari (Share → <b>Add to Home Screen</b>, with <b>Open as Web App</b> on), open it from its icon and sign in once. <b>Full screen now</b> hides them until you swipe down or leave. <b>Reload GGO</b> fetches the newest version.</li>
<li><b>QR code colors</b> — how the pop-up QR windows look: match the theme, bright, or dark.</li>
<li><b>Your data</b> — <b>Export everything (backup)</b> saves all your data to a file; <b>Import from Google Drive</b> brings in old courses (one time).</li>
<li><b>Periods</b> — your class periods. Click <b>+ Add Period</b>, type a name and start / end times (like 9:00 and 10:30), then <b>Save Periods</b>. Courses can then be assigned a period.</li>
<li><b>Day of the week</b> (under Periods) — choose full names or three letters, and whether a hyphen separates the day from the period.</li>
</ul>
<p>Click <b>← Back</b> to return.</p>`);

  const ORDER = ["Start here", "Courses", "Course tabs", "Scoring", "Settings"];
  T.sort((x, y) => ORDER.indexOf(x.group) - ORDER.indexOf(y.group));

  const FALLBACK = "start";

  // ---------- the button ----------
  const css = document.createElement("style");
  css.textContent = `
#help-btn { width:28px; height:28px; padding:0; border-radius:50%; border:2px solid currentColor; background:transparent; color:inherit; font:700 15px/1 Georgia, serif; font-style:italic; cursor:pointer; margin-right:8px; vertical-align:middle; }
#help-btn:hover { background:color-mix(in srgb, var(--green) 25%, transparent); }
#help-overlay { position:fixed; inset:0; z-index:20000; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
#help-overlay[hidden] { display:none; }
#help-box { background:var(--card, #fff); color:var(--ink, #222); width:min(980px, 100%); height:min(760px, 100%); border-radius:10px; border:2px solid var(--green); display:flex; flex-direction:column; overflow:hidden; box-shadow:0 12px 40px rgba(0,0,0,.5); }
#help-box header { display:flex; align-items:center; gap:10px; padding:10px 14px; background:var(--hdr-bg, #3d5a40); color:#fff; }
#help-box header h2 { margin:0; font-size:1.1rem; flex:1; color:inherit; }
#help-box header .btn { color:#fff; border-color:rgba(255,255,255,.6); background:transparent; }
#help-main { flex:1; display:flex; min-height:0; }
#help-nav { width:230px; flex:none; overflow-y:auto; padding:8px; border-right:1px solid var(--line); }
#help-nav .help-group { font-size:.72rem; text-transform:uppercase; letter-spacing:.05em; color:var(--ink-soft); margin:10px 6px 3px; }
#help-nav button { display:block; width:100%; text-align:left; border:0; background:transparent; color:inherit; padding:6px 8px; border-radius:5px; cursor:pointer; font:inherit; font-size:.92rem; }
#help-nav button:hover { background:color-mix(in srgb, var(--green) 14%, transparent); }
#help-nav button.on { background:color-mix(in srgb, var(--green) 30%, transparent); font-weight:700; }
#help-content { flex:1; overflow-y:auto; padding:14px 20px 24px; line-height:1.5; }
#help-content h3 { margin:0 0 6px; font-size:1.3rem; }
#help-content h4 { margin:16px 0 4px; }
#help-content ul, #help-content ol { padding-left:22px; margin:4px 0 8px; }
#help-content li { margin:3px 0; }
#help-content .help-here { font-size:.82rem; color:var(--ink-soft); margin:0 0 10px; }
@media (max-width: 640px) { #help-main { flex-direction:column; } #help-nav { width:auto; max-height:34%; border-right:0; border-bottom:1px solid var(--line); } }
`;
  document.head.appendChild(css);

  const overlay = document.createElement("div");
  overlay.id = "help-overlay";
  overlay.hidden = true;
  const box = document.createElement("div");
  box.id = "help-box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Help");
  const head = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = "How to use GradingGridOnline";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-small";
  closeBtn.textContent = "Close ✕";
  head.append(title, closeBtn);
  const main = document.createElement("div");
  main.id = "help-main";
  const nav = document.createElement("nav");
  nav.id = "help-nav";
  const content = document.createElement("div");
  content.id = "help-content";
  main.append(nav, content);
  box.append(head, main);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  let currentId = FALLBACK;
  function show(id, here) {
    currentId = id;
    const t = T.find((x) => x.id === id) || T[0];
    content.textContent = "";
    if (here) {
      const p = document.createElement("p");
      p.className = "help-here";
      p.textContent = "Showing help for the page you are on. Pick any other topic on the left.";
      content.appendChild(p);
    }
    const h = document.createElement("h3");
    h.textContent = t.title;
    content.appendChild(h);
    const body = document.createElement("div");
    body.innerHTML = words(t.html); // our own fixed text
    content.appendChild(body);
    content.scrollTop = 0;
    nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.id === t.id));
  }
  (function buildNav() {
    let last = "";
    T.forEach((t) => {
      if (t.group !== last) {
        const g = document.createElement("div");
        g.className = "help-group";
        g.textContent = t.group;
        nav.appendChild(g);
        last = t.group;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = t.id;
      b.textContent = t.title;
      b.addEventListener("click", () => show(t.id, false));
      nav.appendChild(b);
    });
  })();

  // ---------- which page am I on? ----------
  const visible = (id) => {
    const e = document.getElementById(id);
    return !!e && !e.hidden && e.offsetParent !== null;
  };
  function topicHere() {
    if (visible("settings-section")) return "settings";
    if (visible("course-detail-section")) {
      if (visible("roster-panel")) return "roster";
      if (visible("seating-panel")) return "seating";
      if (visible("attendance-panel")) return "attendance";
      if (visible("reportcard-panel")) return "reportcard";
      { const rc = document.querySelector("#scoring-panel .sg-rc-page"); if (visible("scoring-panel") && rc && rc.offsetParent) return "reportcard"; } // Scoring → Report Card
      if (visible("journal-panel")) return "journal";
      if (visible("classmaterial-panel")) return "classmaterial";
      if (visible("scoring-panel")) {
        const mainBtn = document.getElementById("scoring-mode-entry-btn");
        if (mainBtn && mainBtn.classList.contains("tab-btn-active")) return "mainscores";
        const panel = document.getElementById("scoring-panel");
        const vis = [...panel.querySelectorAll(".scoring-mode-view")].find((v) => !v.hidden);
        if (vis && vis.querySelector(".pg-pad")) return "paper";
        if (vis && vis.querySelector(".qbp-pad, .cmq-pad:not(.pcp-pad)")) return "quizbank";
        if (panel.querySelector(".qz-sec-list, .qz-sec-shared")) return "testbank";
        if (vis && (vis.classList.contains("pcp-pad") || vis.querySelector(".pcp-pad"))) return "presentation";
        if ((vis || panel).querySelector(".tracker-fullcredit, .tracker-mode-row")) return "tracker";
        if (panel.querySelector(".level4-row, .rubric-bank-block")) return "presentation";
        return "scoring";
      }
    }
    if (visible("course-section")) return "courses";
    return FALLBACK;
  }

  let lastFocus = null;
  function open() {
    lastFocus = document.activeElement;
    show(topicHere(), true);
    overlay.hidden = false;
    closeBtn.focus();
  }
  function close() {
    overlay.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  closeBtn.addEventListener("click", close);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) close(); });

  const btn = document.createElement("button");
  btn.id = "help-btn";
  btn.type = "button";
  btn.textContent = "i";
  btn.title = "How to use this page";
  btn.setAttribute("aria-label", "Help: how to use this page");
  btn.addEventListener("click", open);
  const settings = document.getElementById("settings-btn");
  if (settings && settings.parentNode) settings.parentNode.insertBefore(btn, settings);
  else document.body.appendChild(btn);
})();
