// ===== Scoring module =====
// One file per course: scoring-<courseId>.json
//
// - categories: added as needed (up to MAX_CATEGORIES), renamable,
//   removable. Each has { id, name, items }. The number of items is a
//   count setting (like Attendance's term class count), not an "add
//   item" button — set it and that many item-columns appear.
// - items: { id, name, maxPoints, weight }. `weight` is the item's share of
//   the Total Score; a category's weight is the sum of its items' weights.
// - records: sparse map "studentId|itemId" -> "" (blank), "E"
//   (exempt), or a numeric string (points earned, 0-maxPoints).
// - weights: only { attendance } now (category weights come from the items); older files' per-category weights are
//   split across their items when loaded. Attendance — pulled from AttendanceModule's percent score
//   rather than stored here.
// - tools: extra tabs alongside "Main Scores" (the score-entry screen
//   above), added/removed from Main Scores' own Settings. Each is
//   { id, type, name } — `type` picks which scoring tool it is (only
//   "table" exists so far — shown to the user as "Progress Tracker"),
//   and `name` is a display label, auto-numbered when more than one of
//   the same type exists (e.g. "Progress Tracker", "Progress Tracker
//   2"). A tool's own settings/content live in its own tab, not here.

const MAX_CATEGORIES = 10; // a cap, not a fixed starting count — add categories as needed
const MAX_ITEMS_PER_CATEGORY = 50;
const MAX_SCORING_TOOLS = 10;
const MAX_TABLE_COLUMNS = 20;
const MAX_TESTS_PER_BANK = 60;
const MAX_PRES_PROJECTS = 20;
const MAX_RUBRIC_BANK = 30;
const MAX_ACTIVE_RUBRICS = 10;
const MAX_RUBRIC_POINTS = 10; // ceiling for the selectable point-value dropdown

// A Progress Tracker column's type. "score" is a plain enterable
// number; "score_max" is also an enterable number but out of a set
// maximum (column.maxPoints), so it's limited to 0-max and shown as
// "/max" in its header; "test" is read-only and pulls each student's
// score from a test/quiz in a Test & Quiz Bank (column.testSource =
// { toolId, testId }) — students-mode trackers only. The last column of every Progress Tracker is
// always a fixed, read-only "Total Score" (the sum of that row's
// entries) — it isn't stored as a column, it's added automatically.
// (Older trackers also had a "score_max" column type; those are converted to "score" and the whole tracker becomes "max" mode — see getTableConfig.)
const TABLE_COLUMN_TYPES = ["score", "test"];
const MAX_TABLE_SUBROWS = 20;

// The set of scoring tool types that can be added from Main Scores'
// Settings. Add a new entry here (and a matching renderer in app.js)
// to offer a new kind of tool. The key ("table") is what's saved in
// each course's data, so it stays as-is; only the label users see
// changed.
const SCORING_TOOL_TYPES = {
  table: "Progress Tracker",
  presentation: "Presentation Calc",
  testbank: "Quiz Bank", // the course's quizzes and uploaded tests (one per course)
};

function defaultScoringWeights(categories) {
  const weights = { attendance: 0 };
  categories.forEach((c) => {
    weights[c.id] = 0;
  });
  return weights;
}

const ScoringModule = {
  categories: [],
  records: {},
  weights: {},
  tools: [], // [{ id, type, name }] — extra tabs alongside Main Scores
  presentationMigrated: false, // true once any old standalone Presentation Calc data has been carried over
  currentCourseId: null,

  fileName(courseId) {
    return `scoring-${courseId}.json`;
  },

  async load(courseId) {
    this.currentCourseId = courseId;
    const data = await storage.loadFile(this.fileName(courseId));
    if (data) {
      this.categories = this._normalizeCategories(data.categories);
      this.records = data.records || {};
      this.weights = { ...defaultScoringWeights(this.categories), ...(data.weights || {}) };
      this.tools = Array.isArray(data.tools) ? data.tools : [];
      this._renameLegacyTools();
      this._migrateCategoryWeightsToItems();
    } else {
      this.categories = [];
      this.records = {};
      this.weights = { attendance: 0 };
      this.tools = [];
    }
    this.presentationMigrated = !!(data && data.presentationMigrated);
    if (!this.presentationMigrated) await this._migrateLegacyPresentationCalc(courseId);
    await RubricBankModule.ensureLoaded();
    this._mergeLegacyRubricBanks();
  },

  /** Files from before item-level weights: split each category's weight across its items in proportion to their max points (so Total Score doesn't change). Only done for categories whose items have no weights yet. */
  _migrateCategoryWeightsToItems() {
    this.categories.forEach((category) => {
      const items = category.items || [];
      const needs = items.length > 0 && items.every((i) => typeof i.weight !== "number");
      if (needs) {
        const catWeight = Number(this.weights[category.id]) || 0;
        const maxSum = items.reduce((sum, i) => sum + (Number(i.maxPoints) || 0), 0);
        items.forEach((i) => {
          i.weight = catWeight > 0 && maxSum > 0 ? Math.round(((catWeight * (Number(i.maxPoints) || 0)) / maxSum) * 100) / 100 : 0;
        });
      } else {
        items.forEach((i) => {
          if (typeof i.weight !== "number") i.weight = 0;
        });
      }
    });
  },

  /** Older data kept a rubricBank inside each project. Move those into the shared bank (ids are kept, so active-rubric references still work). */
  _mergeLegacyRubricBanks() {
    this.tools.forEach((tool) => {
      if (tool.type !== "presentation") return;
      this.presentationProjects(tool.id).forEach((project) => {
        if (project.rubricBank.length > 0) {
          RubricBankModule.mergeIn(project.rubricBank);
          project.rubricBank = [];
        }
      });
    });
  },

  /** Presentation Calc used to be its own tab with its own file (presentationcalc-<courseId>.json). If that file has a roster or rubrics in it, carry them into a new Presentation Calc scoring tool (once). The old file is left untouched in Drive; its Google Forms scoring data is not carried over. */
  async _migrateLegacyPresentationCalc(courseId) {
    this.presentationMigrated = true;
    try {
      const legacy = await storage.loadFile(`presentationcalc-${courseId}.json`);
      if (!legacy) return;
      const hasContent = ["roster", "rubricBank", "teacherRubrics", "audienceRubrics"].some(
        (key) => Array.isArray(legacy[key]) && legacy[key].length > 0
      );
      if (!hasContent || this.tools.length >= MAX_SCORING_TOOLS) return;
      const tool = this.addTool("presentation");
      const project = this.addPresentationProject(tool.id, "Project 1");
      project.roster = Array.isArray(legacy.roster) ? legacy.roster : [];
      project.sourceBankName = legacy.sourceBankName || "";
      project.rubricBank = Array.isArray(legacy.rubricBank) ? legacy.rubricBank : [];
      project.teacherRubrics = Array.isArray(legacy.teacherRubrics) ? legacy.teacherRubrics : [];
      project.audienceRubrics = Array.isArray(legacy.audienceRubrics) ? legacy.audienceRubrics : [];
    } catch (e) {
      // Non-fatal — the scoring data itself has already loaded.
    }
  },

  async save() {
    if (!this.currentCourseId) throw new Error("No course selected.");
    await storage.saveFile(this.fileName(this.currentCourseId), {
      categories: this.categories,
      records: this.records,
      weights: this.weights,
      tools: this.tools,
      presentationMigrated: this.presentationMigrated,
    });
  },

  /** Tools created before the rename were auto-named "Table" / "Table 2"; give those the new name. A tool the user renamed themselves is left alone. */
  _renameLegacyTools() {
    this.tools.forEach((tool) => {
      if (tool.type !== "table") return;
      const match = /^Table(?: (\d+))?$/.exec(tool.name || "");
      if (match) tool.name = match[1] ? `Progress Tracker ${match[1]}` : "Progress Tracker";
    });
  },

  _normalizeCategories(categories) {
    const arr = Array.isArray(categories) ? categories.slice(0, MAX_CATEGORIES) : [];
    return arr.map((c, i) => ({
      id: c.id || `category-${i + 1}-${Date.now()}`,
      name: c.name || `Category ${i + 1}`,
      items: Array.isArray(c.items) ? c.items : [],
    }));
  },

  addCategory() {
    if (this.categories.length >= MAX_CATEGORIES) {
      throw new Error(`You've reached the limit of ${MAX_CATEGORIES} categories.`);
    }
    const category = {
      id: `category-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `Category ${this.categories.length + 1}`,
      items: [],
    };
    this.categories.push(category);
    this.weights[category.id] = 0;
    return category;
  },

  removeCategory(categoryId) {
    const category = this.findCategory(categoryId);
    if (!category) return;
    const itemIds = new Set(category.items.map((i) => i.id));
    this.categories = this.categories.filter((c) => c.id !== categoryId);
    delete this.weights[categoryId];
    Object.keys(this.records).forEach((key) => {
      const itemId = key.split("|")[1];
      if (itemIds.has(itemId)) delete this.records[key];
    });
  },

  findCategory(categoryId) {
    return this.categories.find((c) => c.id === categoryId);
  },

  setCategoryName(categoryId, name) {
    const category = this.findCategory(categoryId);
    if (category) category.name = (name || "").trim() || category.name;
  },

  /** Sets how many item-columns a category has, adding or removing trailing items. */
  setItemCount(categoryId, count) {
    const category = this.findCategory(categoryId);
    if (!category) return;
    count = Math.max(0, Math.min(MAX_ITEMS_PER_CATEGORY, Math.round(Number(count) || 0)));

    if (count > category.items.length) {
      while (category.items.length < count) {
        const n = category.items.length + 1;
        category.items.push({
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `Item ${n}`,
          maxPoints: 10,
          weight: 0,
        });
      }
    } else if (count < category.items.length) {
      const removed = category.items.slice(count);
      category.items = category.items.slice(0, count);
      removed.forEach((item) => {
        Object.keys(this.records).forEach((key) => {
          if (key.endsWith(`|${item.id}`)) delete this.records[key];
        });
      });
    }
  },

  findItem(itemId) {
    for (const category of this.categories) {
      const item = category.items.find((i) => i.id === itemId);
      if (item) return item;
    }
    return null;
  },

  setItemName(itemId, name) {
    const item = this.findItem(itemId);
    if (item) item.name = (name || "").trim() || item.name;
  },

  setItemMaxPoints(itemId, points) {
    const item = this.findItem(itemId);
    if (item) item.maxPoints = Math.max(0, Number(points) || 0);
  },

  setItemWeight(itemId, weight) {
    const item = this.findItem(itemId);
    if (item) item.weight = Math.max(0, Number(weight) || 0);
  },

  /** A category's weight: the sum of its items' weights. */
  categoryWeight(categoryId) {
    const category = this.findCategory(categoryId);
    if (!category) return 0;
    return Math.round(category.items.reduce((sum, i) => sum + (Number(i.weight) || 0), 0) * 100) / 100;
  },

  /** Sum of every item's weight plus Attendance's. */
  totalWeight() {
    const items = this.categories.reduce((sum, c) => sum + this.categoryWeight(c.id), 0);
    return Math.round((items + (this.weights.attendance || 0)) * 100) / 100;
  },

  // ----- Per-student, per-item records -----

  recordKey(studentId, itemId) {
    return `${studentId}|${itemId}`;
  },

  getRecord(studentId, itemId) {
    return this.records[this.recordKey(studentId, itemId)] || "";
  },

  /** value: "" (blank), "E" (exempt, case-insensitive), or a number 0-item.maxPoints. Throws on anything else. */
  setRecord(studentId, itemId, value) {
    const trimmed = String(value || "").trim();
    const key = this.recordKey(studentId, itemId);

    if (trimmed === "") {
      delete this.records[key];
      return;
    }
    if (trimmed.toUpperCase() === "E") {
      this.records[key] = "E";
      return;
    }
    const item = this.findItem(itemId);
    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0 || (item && num > item.maxPoints)) {
      throw new Error(
        item ? `Enter a number from 0 to ${item.maxPoints}, or "E" for exempt.` : 'Enter a number, or "E" for exempt.'
      );
    }
    this.records[key] = String(num);
  },

  setWeight(key, value) {
    this.weights[key] = Math.max(0, Number(value) || 0);
  },

  // ----- Scoring tools (extra tabs alongside Main Scores) -----

  /** What a tool is called in Sources and score breakdowns. The quizzes & uploads store (type "testbank") has no tab of its
   *  own any more (they live in Scoring → Quiz Bank), so it is named for what it holds. */
  toolLabel(tool) { return tool && tool.type === "testbank" ? tool.name || "Quiz Bank" : (tool && tool.name) || ""; },
  /** Main Scores items taking scores from a quiz or uploaded test (its Bridge). */
  itemsUsingTest(toolId, testId) {
    return this.categories.flatMap((c) => c.items || []).filter((i) => { const src = this.getItemScoreSources(i.id); return (src.toolWeights[toolId] || 0) > 0 && src.testSelections[toolId] === testId; });
  },
  /** Scoring tools with a tab in Scoring. The Quiz Bank (type "testbank": the course's quizzes and uploaded tests) has
   *  one only once it's added from "+ Add Scoring Tool" (tool.shown); removing its tab hides it, its quizzes stay. */
  visibleTools() { return this.tools.filter((t) => t.type !== "testbank" || t.shown); },
  /** Adds a new tool of the given type (must be a key in SCORING_TOOL_TYPES) and returns it. Auto-numbers the name when more than one of the same type exists. */
  addTool(type) {
    if (!SCORING_TOOL_TYPES[type]) {
      throw new Error(`Unknown scoring tool type: ${type}`);
    }
    if (this.tools.length >= MAX_SCORING_TOOLS) {
      throw new Error(`You've reached the limit of ${MAX_SCORING_TOOLS} scoring tools.`);
    }
    if (type === "testbank" && this.tools.some((t) => t.type === "testbank")) {
      throw new Error("This course already has a Quiz Bank: every quiz goes in that one.");
    }
    const label = SCORING_TOOL_TYPES[type];
    const countOfType = this.tools.filter((t) => t.type === type).length;
    const tool = {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      name: countOfType === 0 ? label : `${label} ${countOfType + 1}`,
    };
    this.tools.push(tool);
    return tool;
  },

  removeTool(toolId) {
    this.tools = this.tools.filter((t) => t.id !== toolId);
    this._clearTableTestSources(toolId);
    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        if (item.scoreSources && item.scoreSources.toolWeights) {
          delete item.scoreSources.toolWeights[toolId];
        }
        if (item.scoreSources && item.scoreSources.testSelections) {
          delete item.scoreSources.testSelections[toolId];
        }
        if (item.scoreSources && item.scoreSources.projectSelections) {
          delete item.scoreSources.projectSelections[toolId];
        }
      });
    });
  },

  /** Clears any Progress Tracker column that pulls from the given Test & Quiz Bank (and, if testId is given, only that test). */
  _clearTableTestSources(sourceToolId, testId) {
    this.tools.forEach((tool) => {
      this._tableProjectConfigs(tool).forEach((pc) => (pc.columns || []).forEach((column) => {
        const source = column.testSource;
        if (source && source.toolId === sourceToolId && (!testId || source.testId === testId)) {
          column.testSource = { toolId: "", testId: "" };
        }
      }));
    });
  },

  renameTool(toolId, name) {
    const tool = this.findTool(toolId);
    if (tool) tool.name = (name || "").trim() || tool.name;
  },

  /** Scratch tools: a quiz opened for editing outside any course (Scoring → Quiz Bank, a quiz this course doesn't use).
   *  Found by id like any tool, but never in `tools`, so they are not saved, scored, listed or synced. */
  scratch: [],
  findTool(toolId) {
    return this.tools.find((t) => t.id === toolId) || this.scratch.find((t) => t.id === toolId) || null;
  },

  // ----- Progress Tracker (type "table") config -----
  // tool.config: { firstColumn: { name, mode }, columns: [{ id, name,
  // type, maxPoints }], values }. firstColumn.mode is "students" or
  // "groups" and drives where rows come from: in "students" mode
  // there's one row per current roster student, keyed and named by
  // that student (their name shown, non-editable — it's always
  // whatever the roster currently says); in "groups" mode there's one
  // row per distinct group number currently in use on the live
  // Seating Chart, keyed and named by that number. Rows are never
  // manually added, removed, or renamed — this is what keeps them
  // reliably matched to Score Sources. firstColumn.name is not
  // user-editable: it's always "Student" or "Group" to match the mode.
  // columns[].type is "score" or "score_max" (see TABLE_COLUMN_TYPES).
  // A fixed, read-only "Total Score" column always follows the last
  // configured column — it's computed (see computeTableScoreSum), not
  // stored. Main Scores items can draw on it via Score Sources (see
  // computeItemEffectiveScore below).

  /** Returns tool.config for a Progress Tracker, creating/normalizing it (and migrating any older Table-tool data) in place first. Returns null if the tool doesn't exist. */
  getTableConfig(toolId, projectId) {
    const tool = this.findTool(toolId);
    if (!tool) return null;
    if (!tool.config || typeof tool.config !== "object") tool.config = {};
    // A tracker holds projects: tool.config = { projects: [{ id, name, ...the flat tracker settings }] }.
    // One saved before projects existed becomes a single project called "Project 1".
    if (!Array.isArray(tool.config.projects)) {
      const project = Object.assign({}, tool.config);
      project.id = project.id || "tp" + Math.random().toString(36).slice(2, 9);
      project.name = "Project 1";
      tool.config = { projects: [project] };
    }
    if (tool.config.projects.length === 0) {
      tool.config.projects.push({ id: "tp" + Math.random().toString(36).slice(2, 9), name: "Project 1" });
    }
    const projects = tool.config.projects;
    if (!this._tableActive) this._tableActive = {};
    const wanted = projectId || this._tableActive[toolId];
    const cfg = projects.find((p) => p.id === wanted) || projects[0];
    if (!cfg.id) cfg.id = "tp" + Math.random().toString(36).slice(2, 9);
    if (!cfg.name) cfg.name = "Project";

    if (!cfg.firstColumn || typeof cfg.firstColumn !== "object") cfg.firstColumn = {};
    if (cfg.firstColumn.mode !== "groups" && cfg.firstColumn.mode !== "students") {
      cfg.firstColumn.mode = "students";
    }
    // Fixed — follows the mode, never user-edited.
    cfg.firstColumn.name = cfg.firstColumn.mode === "groups" ? "Group" : "Student";

    if (!cfg.values || typeof cfg.values !== "object") cfg.values = {};
    if (!Array.isArray(cfg.columns)) cfg.columns = [];

    // The whole tracker is either "raw" (plain points, no maximums) or "max" (every column has a
    // maximum, and the Total Score's maximum is their sum). Older trackers become "max" if any
    // column was "score_max" or their Total Score was set to "out of a maximum".
    if (cfg.mode !== "raw" && cfg.mode !== "max") {
      const wasMax = cfg.columns.some((c) => c.type === "score_max") || (cfg.totalColumn && cfg.totalColumn.mode === "max");
      cfg.mode = wasMax ? "max" : "raw";
    }
    // Optional sub-rows, shared by every row: [{ id, name }]; their scores live in subValues,
    // keyed "lineId|subRowId|columnId".
    if (!Array.isArray(cfg.subRows)) cfg.subRows = [];
    if (!cfg.subValues || typeof cfg.subValues !== "object") cfg.subValues = {};
    // Boxes turned OFF ("choose boxes" switch): a box that's off takes no score and is left out of its row's
    // total and maximum. Sparse — only off boxes are listed: "lineId|columnId" → true, or
    // "lineId|subRowId|columnId" → true for a sub-row box. What was typed in an off box is kept, so turning
    // it back on brings it back.
    if (!cfg.off || typeof cfg.off !== "object") cfg.off = {};

    // The fixed Total Score column's own setting: "raw" (the plain sum)
    // or "max" (the sum shown out of totalColumn.maxPoints, and sent to
    // Main Scores as a percentage × 100 — see _toolContributionForStudent).
    if (!cfg.totalColumn || typeof cfg.totalColumn !== "object") cfg.totalColumn = {};
    if (cfg.totalColumn.mode !== "max") cfg.totalColumn.mode = "raw";
    if (typeof cfg.totalColumn.maxPoints !== "number") cfg.totalColumn.maxPoints = 0;

    // Migration from the old Table tool: its computed "total score"
    // columns are gone (the fixed Total Score column replaces them),
    // and its "description" columns become plain score columns.
    const droppedIds = new Set();
    cfg.columns = cfg.columns.filter((column) => {
      const legacyTotal =
        column.type === "cum_score" ||
        column.type === "total_score_raw" ||
        column.type === "total_score_points" ||
        column.type === "total_score_percentage";
      if (legacyTotal) droppedIds.add(column.id);
      return !legacyTotal;
    });
    cfg.columns.forEach((column) => {
      if (!TABLE_COLUMN_TYPES.includes(column.type)) column.type = "score";
      if (typeof column.maxPoints !== "number") column.maxPoints = 0;
      if (column.type === "test" && (!column.testSource || typeof column.testSource !== "object")) {
        column.testSource = { toolId: "", testId: "" };
      }
    });
    if (droppedIds.size > 0) this._purgeTableValues(cfg, { columnIds: droppedIds });

    return cfg;
  },

  /** Every project of a Progress Tracker (an older, un-nested tracker counts as one). */
  tableProjects(toolId) {
    if (!this.getTableConfig(toolId)) return [];
    return this.findTool(toolId).config.projects;
  },

  /** The project config objects of a tracker tool, without normalizing (for code that only clears/patches columns). */
  _tableProjectConfigs(tool) {
    if (!tool || tool.type !== "table" || !tool.config) return [];
    return Array.isArray(tool.config.projects) ? tool.config.projects : [tool.config];
  },

  /** Which project the tracker's editing screen shows (the first if unset). */
  setActiveTableProject(toolId, projectId) {
    if (!this._tableActive) this._tableActive = {};
    this._tableActive[toolId] = projectId;
  },

  /** Runs fn with the tracker temporarily pointed at `projectId` (the first project if blank/gone). */
  withTableProject(toolId, projectId, fn) {
    if (!this._tableActive) this._tableActive = {};
    const prev = this._tableActive[toolId];
    const cfg = this.getTableConfig(toolId, projectId);
    this._tableActive[toolId] = cfg ? cfg.id : projectId;
    try {
      return fn();
    } finally {
      this._tableActive[toolId] = prev;
    }
  },

  addTableProject(toolId, name) {
    if (!this.getTableConfig(toolId)) throw new Error("That tracker no longer exists.");
    const projects = this.findTool(toolId).config.projects;
    if (projects.length >= 30) throw new Error("You've reached the limit of 30 projects.");
    const project = { id: "tp" + Math.random().toString(36).slice(2, 9), name: (name || "").trim() || `Project ${projects.length + 1}` };
    projects.push(project);
    this.getTableConfig(toolId, project.id);
    return project;
  },

  renameTableProject(toolId, projectId, name) {
    const project = this.tableProjects(toolId).find((p) => p.id === projectId);
    if (project) project.name = (name || "").trim() || project.name;
  },

  /** Removes a project (the last one can't be removed) and clears it from Main Scores items pulling from it. */
  removeTableProject(toolId, projectId) {
    const tool = this.findTool(toolId);
    const projects = this.tableProjects(toolId);
    if (projects.length <= 1) throw new Error("A tracker needs at least one project.");
    tool.config.projects = projects.filter((p) => p.id !== projectId);
    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        const selections = item.scoreSources && item.scoreSources.projectSelections;
        if (selections && selections[toolId] === projectId) delete selections[toolId];
      });
    });
  },

  setTableFirstColumnMode(toolId, mode) {
    const cfg = this.getTableConfig(toolId);
    if (cfg) {
      cfg.firstColumn.mode = mode === "groups" ? "groups" : "students";
      cfg.firstColumn.name = cfg.firstColumn.mode === "groups" ? "Group" : "Student";
    }
  },

  /** Every distinct group number currently in use on the live Seating Chart (ungrouped desks excluded), ascending. */
  _liveSeatingGroups() {
    if (!window.SeatingModule) return [];
    const seating = window.SeatingModule;
    const groups = new Set();
    for (let r = 0; r < seating.rows; r++) {
      for (let c = 0; c < seating.cols; c++) {
        if (!seating.isActive(r, c)) continue;
        const g = seating.getGroup(r, c);
        if (g) groups.add(g);
      }
    }
    return Array.from(groups).sort((a, b) => a - b);
  },

  /** This tracker's identity rows, live: one per roster student ({ key: studentId, label: student's name }) in "students" mode, or one per group currently on the Seating Chart ({ key: String(groupNumber), label: same }) in "groups" mode. This — not any stored list — is what the grid and Score Sources both use, so rows can never drift out of sync with the roster or seating chart. */
  getTableIdentityRows(toolId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return [];
    if (cfg.firstColumn.mode === "groups") {
      return this._liveSeatingGroups().map((n) => ({ key: String(n), label: String(n) }));
    }
    const students = (window.RosterModule && window.RosterModule.students) || [];
    return students.map((s) => ({ key: s.id, label: s.name || "(unnamed)" }));
  },

  /** Sets the column count (not including the first column or the fixed Total Score column), adding default trailing "score" columns or trimming from the end. */
  setTableColumnCount(toolId, count) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return;
    count = Math.max(0, Math.min(MAX_TABLE_COLUMNS, Math.round(Number(count) || 0)));
    if (count > cfg.columns.length) {
      while (cfg.columns.length < count) {
        const n = cfg.columns.length + 1;
        cfg.columns.push({
          id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `Column ${n}`,
          type: "score",
          maxPoints: 0,
        });
      }
    } else if (count < cfg.columns.length) {
      const removed = cfg.columns.slice(count);
      const columnIds = new Set(removed.map((c) => c.id));
      cfg.columns = cfg.columns.slice(0, count);
      this._purgeTableValues(cfg, { columnIds });
    }
  },

  setTableColumnName(toolId, columnId, name) {
    const cfg = this.getTableConfig(toolId);
    const column = cfg && cfg.columns.find((c) => c.id === columnId);
    if (!column) return;
    column.name = (name || "").trim() || column.name;
  },

  setTableColumnType(toolId, columnId, type) {
    const cfg = this.getTableConfig(toolId);
    const column = cfg && cfg.columns.find((c) => c.id === columnId);
    if (!column) return;
    column.type = TABLE_COLUMN_TYPES.includes(type) ? type : "score";
  },

  /** Which test/quiz a "test" column pulls from (pass "" for both to clear it). */
  setTableColumnTestSource(toolId, columnId, sourceToolId, testId) {
    const cfg = this.getTableConfig(toolId);
    const column = cfg && cfg.columns.find((c) => c.id === columnId);
    if (!column) return;
    column.testSource = { toolId: sourceToolId || "", testId: testId || "" };
  },

  /** The maximum for a "score_max" column — unused by "score" columns. */
  setTableColumnMaxPoints(toolId, columnId, value) {
    const cfg = this.getTableConfig(toolId);
    const column = cfg && cfg.columns.find((c) => c.id === columnId);
    if (!column) return;
    column.maxPoints = Math.max(0, Number(value) || 0);
  },

  /** "raw" (plain sum) or "max" (sum out of a set maximum) for the fixed Total Score column. */
  setTableTotalMode(toolId, mode, projectId) {
    const cfg = this._configForTool(toolId, projectId);
    if (cfg) cfg.totalColumn.mode = mode === "max" ? "max" : "raw";
  },

  /** The maximum for the Total Score column when its mode is "max". */
  setTableTotalMaxPoints(toolId, value, projectId) {
    const cfg = this._configForTool(toolId, projectId);
    if (cfg) cfg.totalColumn.maxPoints = Math.max(0, Number(value) || 0);
  },

  /** The object that carries the totalColumn setting: a Progress Tracker's config, or — for a Presentation Calc — the given project. */
  _configForTool(toolId, projectId) {
    const tool = this.findTool(toolId);
    if (!tool) return null;
    return tool.type === "presentation" ? this.getPresentationProject(toolId, projectId) : this.getTableConfig(toolId);
  },

  /** What a tool sends to Main Scores for a row total: the plain sum in "raw" mode, or percentage × 100 in "max" mode (null if "max" has no maximum set). Used as-is by the Score Sources blend. */
  _totalContribution(cfg, sum) {
    if (cfg.totalColumn.mode === "max") {
      if (!(cfg.totalColumn.maxPoints > 0)) return null;
      return { raw: true, value: (sum / cfg.totalColumn.maxPoints) * 100 };
    }
    return { raw: true, value: sum };
  },

  setTableMode(toolId, mode) {
    const cfg = this.getTableConfig(toolId);
    if (cfg) cfg.mode = mode === "max" ? "max" : "raw";
  },

  /** Sets how many sub-rows every row has (0 = none), adding default-named ones or trimming from the end. */
  setTableSubRowCount(toolId, count) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return;
    count = Math.max(0, Math.min(MAX_TABLE_SUBROWS, Math.round(Number(count) || 0)));
    if (count > cfg.subRows.length) {
      while (cfg.subRows.length < count) {
        cfg.subRows.push({
          id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `Sub-row ${cfg.subRows.length + 1}`,
        });
      }
    } else if (count < cfg.subRows.length) {
      const removed = cfg.subRows.slice(count);
      cfg.subRows = cfg.subRows.slice(0, count);
      this._purgeTableValues(cfg, { subIds: new Set(removed.map((r) => r.id)) });
    }
  },

  setTableSubRowName(toolId, subId, name) {
    const cfg = this.getTableConfig(toolId);
    const sub = cfg && cfg.subRows.find((r) => r.id === subId);
    if (sub) sub.name = (name || "").trim() || sub.name;
  },

  /** Which stored key a box is under: a main-row box ("lineId|columnId") or, with subId, a sub-row box ("lineId|subId|columnId"). */
  _tableCellKey(lineId, columnId, subId) {
    return subId ? `${lineId}|${subId}|${columnId}` : `${lineId}|${columnId}`;
  },

  /** True unless this box has been turned off with the "choose boxes" switch. */
  isTableCellOn(toolId, lineId, columnId, subId) {
    const cfg = this.getTableConfig(toolId);
    return !(cfg && cfg.off[this._tableCellKey(lineId, columnId, subId)]);
  },

  /** Turns one box on or off (its typed value is kept either way). */
  setTableCellOn(toolId, lineId, columnId, on, subId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return;
    const key = this._tableCellKey(lineId, columnId, subId);
    if (on) delete cfg.off[key];
    else cfg.off[key] = true;
  },

  /**
   * The maximum for one column's main-row box in "max" mode: the column's maximum, times the number of
   * sub-rows when it is split into sub-rows (test/quiz columns aren't). 0 in "raw" mode. Give lineId to get
   * that ROW's maximum — boxes turned off on that row don't count towards it.
   */
  tableColumnMax(toolId, column, lineId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg || cfg.mode !== "max") return 0;
    const split = column.type !== "test" && cfg.subRows.length > 0;
    if (!split) {
      if (lineId !== undefined && !this.isTableCellOn(toolId, lineId, column.id)) return 0;
      if (lineId !== undefined && this.isTableCellExempt(toolId, lineId, column.id)) return 0; // "E": exempt, so its value is left out of the total
      return column.maxPoints || 0;
    }
    const boxes = lineId === undefined
      ? cfg.subRows.length
      : cfg.subRows.filter((sub) => this.isTableCellOn(toolId, lineId, column.id, sub.id) && !this.isTableCellExempt(toolId, lineId, column.id, sub.id)).length;
    return (column.maxPoints || 0) * boxes;
  },

  /** The maximum for the Total Score column in "max" mode: the sum of every column's maximum (0 in "raw" mode). Automatic — not chosen by the user. Give lineId for one row's own maximum (boxes turned off on that row are left out). */
  tableMaxTotal(toolId, lineId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg || cfg.mode !== "max") return 0;
    return cfg.columns.reduce((sum, col) => sum + this.tableColumnMax(toolId, col, lineId), 0);
  },

  // ----- Progress Tracker cell values -----
  // Keyed by "lineId|columnId", where lineId is an identity row's key
  // directly — a student id, or a group number as a string (see
  // getTableIdentityRows). The Total Score column stores nothing
  // here; it's computed from the other columns on the same line.

  getTableValue(toolId, lineId, columnId, subId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return "";
    if (subId) return cfg.subValues[`${lineId}|${subId}|${columnId}`] || "";
    return cfg.values[`${lineId}|${columnId}`] || "";
  },

  /** True if the box holds "E" (exempt): no score is needed, and its maximum is left out of that line's total. */
  isTableCellExempt(toolId, lineId, columnId, subId) {
    return String(this.getTableValue(toolId, lineId, columnId, subId)).toUpperCase() === "E";
  },

  /** value: "" (blank), "E" (exempt) or a number. In "max" mode the number must also be from 0 up to the column's maximum (when one is set). subId (optional) is a sub-row. Throws on anything else. */
  setTableValue(toolId, lineId, columnId, value, subId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return;
    const column = cfg.columns.find((c) => c.id === columnId);
    const store = subId ? cfg.subValues : cfg.values;
    const key = subId ? `${lineId}|${subId}|${columnId}` : `${lineId}|${columnId}`;
    const trimmed = value == null ? "" : String(value).trim();

    if (trimmed === "") {
      delete store[key];
      return;
    }
    if (trimmed.toUpperCase() === "E") { store[key] = "E"; return; }
    const num = Number(trimmed);
    if (Number.isNaN(num)) throw new Error('Enter a number, or "E" for exempt.');
    if (cfg.mode === "max") {
      const max = column ? column.maxPoints || 0 : 0;
      if (num < 0 || (max > 0 && num > max)) {
        throw new Error(max > 0 ? `Enter a number from 0 to ${max}.` : "Enter a number of 0 or more.");
      }
    }
    store[key] = String(num);
  },

  /** One main-row box's value as a number, or null if blank. For a "test" column that's the student's score on the chosen test/quiz (students-mode trackers only). When the tracker has sub-rows, it's the sum of that column's sub-row scores (null if none entered); otherwise it's the number typed into the box. */
  tableCellNumber(toolId, lineId, column) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg) return null;
    if (column.type === "test") {
      if (cfg.firstColumn.mode !== "students") return null;
      if (cfg.off[this._tableCellKey(lineId, column.id)]) return null;
      const source = column.testSource || {};
      return source.toolId && source.testId ? this.testScore(source.toolId, source.testId, lineId) : null;
    }
    if (cfg.subRows.length > 0) {
      let sum = 0;
      let any = false;
      cfg.subRows.forEach((sub) => {
        if (cfg.off[`${lineId}|${sub.id}|${column.id}`]) return;
        const raw = cfg.subValues[`${lineId}|${sub.id}|${column.id}`];
        if (raw === undefined) return;
        const num = Number(raw);
        if (!Number.isNaN(num)) {
          sum += num;
          any = true;
        }
      });
      return any ? sum : null;
    }
    if (cfg.off[`${lineId}|${column.id}`]) return null;
    const raw = cfg.values[`${lineId}|${column.id}`];
    if (raw === undefined) return null;
    const num = Number(raw);
    return Number.isNaN(num) ? null : num;
  },

  /** True if at least one box on this row is still on (a row with no boxes on has no score at all). */
  _tableHasActiveBox(cfg, lineId) {
    if (Object.keys(cfg.off).length === 0) return true;
    return cfg.columns.some((col) => {
      if (col.type !== "test" && cfg.subRows.length > 0) {
        return cfg.subRows.some((sub) => !cfg.off[`${lineId}|${sub.id}|${col.id}`]);
      }
      return !cfg.off[`${lineId}|${col.id}`];
    });
  },

  /** The fixed Total Score for one line: the sum of every column's value on that line (blank/non-numeric entries count as 0). Returns null if the tracker has no columns at all, so the caller can show "—" instead of a bare 0. */
  computeTableScoreSum(toolId, lineId) {
    const cfg = this.getTableConfig(toolId);
    if (!cfg || cfg.columns.length === 0) return null;
    if (!this._tableHasActiveBox(cfg, lineId)) return null; // every box on this row is turned off
    let sum = 0;
    cfg.columns.forEach((col) => {
      const num = this.tableCellNumber(toolId, lineId, col);
      if (num !== null) sum += num;
    });
    return sum;
  },

  /** Deletes any stored cell values whose lineId is in `lineIds`, whose columnId is in `columnIds`, and/or (sub-row values) whose sub-row id is in `subIds` — called when columns or sub-rows are removed so their old values don't linger as orphaned data. */
  _purgeTableValues(cfg, { lineIds, columnIds, subIds } = {}) {
    if (!lineIds && !columnIds && !subIds) return;
    Object.keys(cfg.values).forEach((key) => {
      const sepIndex = key.indexOf("|");
      const lineId = key.slice(0, sepIndex);
      const columnId = key.slice(sepIndex + 1);
      if ((lineIds && lineIds.has(lineId)) || (columnIds && columnIds.has(columnId))) {
        delete cfg.values[key];
      }
    });
    Object.keys(cfg.subValues || {}).forEach((key) => {
      const [lineId, subId, columnId] = key.split("|");
      if (
        (lineIds && lineIds.has(lineId)) ||
        (columnIds && columnIds.has(columnId)) ||
        (subIds && subIds.has(subId))
      ) {
        delete cfg.subValues[key];
      }
    });
    // ...and any "turned off" marks for the same boxes (main-row keys have 2 parts, sub-row keys 3).
    Object.keys(cfg.off || {}).forEach((key) => {
      const parts = key.split("|");
      const lineId = parts[0];
      const columnId = parts.length === 3 ? parts[2] : parts[1];
      const subId = parts.length === 3 ? parts[1] : null;
      if (
        (lineIds && lineIds.has(lineId)) ||
        (columnIds && columnIds.has(columnId)) ||
        (subIds && subId && subIds.has(subId))
      ) {
        delete cfg.off[key];
      }
    });
  },

  // ----- Presentation Calc tool (type "presentation") -----
  // tool.config: { projects: [project, ...] }. A Presentation Calc holds
  // any number of PROJECTS (one per presentation assignment); each has
  // its own groups, rubrics, scores and templates:
  //   project: {
  //     id, name,
  //     roster: [{ studentId, classNumber, name, pronunciation, schoolId, group }]
  //       — a snapshot of one Seating Chart memory bank (seated students
  //       only, with that desk's Group Number). An explicit IMPORT, not a
  //       live link, so it stays a fixed presentation-order roster even
  //       if seats get rearranged afterward.
  //     sourceBankName,
  //     rubricBank: [{ id, text }] — manually-entered rubric descriptions,
  //     teacherRubrics / audienceRubrics: [{ id, rubricId, points, weight }] —
  //       the active rubrics; each becomes one score column, worth up to
  //       `points` (at most MAX_RUBRIC_POINTS). `weight` is a PERCENTAGE
  //       (null = not set) that the column's score counts for in the
  //       group's Total Score — see _weightedTotal,
  //     peerWeight: the percentage weight (null = not set) of the fixed Peer Evaluation column,
  //     weightsArePercent: marks projects already converted from the earlier multiplier weights,
  //     values: "group|entryId" -> score entered for that group (the
  //       Peer Evaluation column uses entryId "peer"),
  //     totalColumn: { mode, maxPoints } — same raw / out-of-max setting
  //       as the Progress Tracker's Total Score column,
  //     templateSettings: instructions etc. for the score-sheet CSVs,
  //     scoreUploads: score-sheet CSVs uploaded back from participants
  //       (see "uploaded score sheets" below)
  //   }
  // Scores are entered per GROUP (each presentation group gets one
  // score per active rubric); every student in a group shares their
  // group's Total Score. Which project a Main Scores item pulls from is
  // stored on the item (scoreSources.projectSelections[toolId]).

  /** Data sets (see "Presentation Calc: data sets" below): moves the earlier "open form" bookkeeping onto data sets and makes sure each kind has a chosen set when it has any. */
  _migrateDataSets(project) {
    if (!project.selectedUploads || typeof project.selectedUploads !== "object") project.selectedUploads = {};
    // An earlier version kept open forms in project.forms = { kind: { token } }.
    if (project.forms && typeof project.forms === "object") {
      Object.entries(project.forms).forEach(([kind, form]) => {
        if (!form || !form.token) return;
        let set = project.scoreUploads.find((u) => u.id === `online-${kind}`);
        if (!set) {
          set = { id: `online-${kind}`, kind, fileName: "", importedAt: new Date().toISOString(), respondentCount: 0, scores: [], comments: [], ratings: [] };
          project.scoreUploads.push(set);
        }
        set.token = form.token;
      });
      delete project.forms;
    }
    project.scoreUploads.forEach((upload) => {
      if (typeof upload.name !== "string" || !upload.name.trim()) {
        const label = { teacher: "Teacher Scores", audience: "Audience Scores", peer: "Peer Evaluation" }[upload.kind] || "Data set";
        const when = new Date(upload.importedAt);
        upload.name = upload.fileName && upload.fileName !== "Online form (QR code)" ? upload.fileName : `${label}${Number.isNaN(when.getTime()) ? "" : ` — ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}`;
      }
      if (typeof upload.token !== "string" || !upload.token) upload.token = null;
      if (!upload.syncedAt) upload.syncedAt = upload.importedAt || null;
    });
    ["teacher", "audience", "peer"].forEach((kind) => {
      const ofKind = project.scoreUploads.filter((u) => u.kind === kind);
      const chosen = project.selectedUploads[kind];
      if (chosen && ofKind.some((u) => u.id === chosen)) return;
      project.selectedUploads[kind] = ofKind.length ? ofKind[ofKind.length - 1].id : null;
    });
  },

  /** Fills in any missing pieces of one project, in place. */
  _normalizeProject(project) {
    if (!project.id) project.id = `project-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (typeof project.name !== "string" || !project.name.trim()) project.name = "Project";
    if (!Array.isArray(project.roster)) project.roster = [];
    if (typeof project.sourceBankName !== "string") project.sourceBankName = "";
    ["rubricBank", "teacherRubrics", "audienceRubrics"].forEach((key) => {
      if (!Array.isArray(project[key])) project[key] = [];
    });
    // Weights used to be multipliers (default 1); they are now percentages (null = not set). The
    // one-time conversion turns the old default of 1 into "not set" so existing totals don't change.
    if (!project.weightsArePercent) {
      [project.teacherRubrics, project.audienceRubrics].forEach((list) => {
        list.forEach((entry) => {
          if (entry.weight === 1) entry.weight = null;
        });
      });
      if (project.peerWeight === 1) project.peerWeight = null;
      project.weightsArePercent = true;
    }
    [project.teacherRubrics, project.audienceRubrics].forEach((list) => {
      list.forEach((entry) => {
        if (typeof entry.points === "number" && entry.points > MAX_RUBRIC_POINTS) entry.points = MAX_RUBRIC_POINTS;
        if (typeof entry.weight !== "number" || !(entry.weight >= 0)) entry.weight = null;
      });
    });
    if (typeof project.peerWeight !== "number" || !(project.peerWeight >= 0)) project.peerWeight = null;
    if (!project.values || typeof project.values !== "object") project.values = {};
    // scores the teacher typed into the Scores grid over what the forms gave ("group|entryId" -> "E" or a number):
    // they stay when the forms' scores are loaded again
    if (!project.overrides || typeof project.overrides !== "object") project.overrides = {};
    if (!project.totalColumn || typeof project.totalColumn !== "object") project.totalColumn = {};
    if (project.totalColumn.mode !== "max") project.totalColumn.mode = "raw";
    if (typeof project.totalColumn.maxPoints !== "number") project.totalColumn.maxPoints = 0;

    // Absence penalty: the penalty each attendance code (A, L, …) costs, taken from the record of one chosen class date.
    if (typeof project.absenceSession !== "string") project.absenceSession = "";
    if (!project.absenceOverride || typeof project.absenceOverride !== "object") project.absenceOverride = {};
    if (!project.absencePenalty || typeof project.absencePenalty !== "object") project.absencePenalty = {};
    const pen = project.absencePenalty;
    if (pen.mode !== "points") pen.mode = "percent";
    if (!pen.amounts || typeof pen.amounts !== "object") pen.amounts = {};
    if (typeof pen.amount === "number") { if (pen.amount > 0 && pen.amounts.A === undefined) pen.amounts.A = pen.amount; delete pen.amount; } // older single penalty = the penalty for "A"
    // Penalties per class date (the grid): { sessionId: { mode: "percent"|"points", amounts: { code: n } } }.
    // A project from before the grid had one date and one set of penalties: that becomes its one column.
    if (!project.absenceDates || typeof project.absenceDates !== "object") {
      project.absenceDates = {};
      if (project.absenceSession && Object.keys(pen.amounts).length) project.absenceDates[project.absenceSession] = { mode: pen.mode, amounts: Object.assign({}, pen.amounts) };
    }
    Object.values(project.absenceDates).forEach((d) => { if (d.mode !== "points") d.mode = "percent"; if (!d.amounts || typeof d.amounts !== "object") d.amounts = {}; });
    if (project.absent && typeof project.absent === "object") { // older check marks = "penalize"
      Object.keys(project.absent).forEach((id) => { if (project.absent[id] && !project.absenceOverride[id]) project.absenceOverride[id] = "penalize"; });
      delete project.absent;
    }

    if (!Array.isArray(project.scoreUploads)) project.scoreUploads = [];
    project.scoreUploads.forEach((upload) => {
      ["scores", "comments", "ratings"].forEach((key) => {
        if (!Array.isArray(upload[key])) upload[key] = [];
      });
    });
    this._migrateDataSets(project);

    // Settings for the Templates page (score-sheet CSVs).
    if (!project.templateSettings || typeof project.templateSettings !== "object") project.templateSettings = {};
    const ts = project.templateSettings;
    if (typeof ts.audienceInstructions !== "string") ts.audienceInstructions = "";
    if (typeof ts.audienceComments !== "boolean") ts.audienceComments = true;
    if (ts.teacherPhraseCollections !== undefined && !Array.isArray(ts.teacherPhraseCollections)) delete ts.teacherPhraseCollections; // unset = every phrase collection
    if (typeof ts.peerInstructions !== "string") ts.peerInstructions = "";
    if (!["group", "all", "some"].includes(ts.peerScope)) ts.peerScope = "group"; // who each student rates: their own group (standard), the whole class, or the whole class for chosen students
    if (!Array.isArray(ts.peerScopeIds)) ts.peerScopeIds = [];
    if (ts.peerCounts !== "own") ts.peerCounts = "group"; // "group": the group's peer average is part of the group's score (standard); "own": each student's own peer rating counts only for them
    if (!Array.isArray(ts.peerExemptIds)) ts.peerExemptIds = []; // students exempt from peer evaluation (not rated, don't rate, left out of their total)
    if (typeof ts.emailSubject !== "string") ts.emailSubject = "";
    if (typeof ts.emailMessage !== "string") ts.emailMessage = "";
    ts.deliveries = window.DeliveryLog ? DeliveryLog.clean(ts.deliveries) : Array.isArray(ts.deliveries) ? ts.deliveries : []; // emailed / printed log
    ts.peerHighestScore = Math.max(1, Math.min(10, Math.round(Number(ts.peerHighestScore) || 10)));
    return project;
  },

  /** Returns tool.config for a Presentation Calc ({ projects }), creating/normalizing it in place first. A Presentation Calc saved before projects existed (its roster/rubrics/scores sat directly in the config) is converted into one project called "Project 1", and any Main Scores item already pulling from the tool is pointed at it. Null if the tool doesn't exist. */
  getPresentationConfig(toolId) {
    const tool = this.findTool(toolId);
    if (!tool) return null;
    if (!tool.config || typeof tool.config !== "object") tool.config = {};
    const cfg = tool.config;

    if (!Array.isArray(cfg.projects)) {
      cfg.projects = [];
      const flatKeys = ["roster", "sourceBankName", "rubricBank", "teacherRubrics", "audienceRubrics", "values", "totalColumn", "templateSettings"];
      const hasContent =
        ["roster", "rubricBank", "teacherRubrics", "audienceRubrics"].some((key) => Array.isArray(cfg[key]) && cfg[key].length > 0) ||
        (cfg.values && typeof cfg.values === "object" && Object.keys(cfg.values).length > 0);
      if (hasContent) {
        const project = { name: "Project 1" };
        flatKeys.forEach((key) => {
          if (key in cfg) project[key] = cfg[key];
        });
        this._normalizeProject(project);
        cfg.projects.push(project);
        this.categories.forEach((category) => {
          category.items.forEach((item) => {
            const sources = item.scoreSources;
            if (sources && sources.toolWeights && sources.toolWeights[toolId] > 0) {
              if (!sources.projectSelections || typeof sources.projectSelections !== "object") sources.projectSelections = {};
              sources.projectSelections[toolId] = project.id;
            }
          });
        });
      }
      flatKeys.forEach((key) => delete cfg[key]);
    }

    cfg.projects.forEach((project) => this._normalizeProject(project));
    return cfg;
  },

  presentationProjects(toolId) {
    const cfg = this.getPresentationConfig(toolId);
    return cfg ? cfg.projects : [];
  },

  getPresentationProject(toolId, projectId) {
    return this.presentationProjects(toolId).find((p) => p.id === projectId) || null;
  },

  /** Adds a new, empty project (named `name`, or "Project N" if blank) and returns it. */
  addPresentationProject(toolId, name) {
    const cfg = this.getPresentationConfig(toolId);
    if (!cfg) throw new Error("That Presentation Calc no longer exists.");
    if (cfg.projects.length >= MAX_PRES_PROJECTS) {
      throw new Error(`You've reached the limit of ${MAX_PRES_PROJECTS} projects.`);
    }
    const project = this._normalizeProject({ name: (name || "").trim() || `Project ${cfg.projects.length + 1}` });
    cfg.projects.push(project);
    return project;
  },

  renamePresentationProject(toolId, projectId, name) {
    const project = this.getPresentationProject(toolId, projectId);
    if (project) project.name = (name || "").trim() || project.name;
  },

  /** Removes a project, and clears it from any Main Scores item that was pulling from it. */
  removePresentationProject(toolId, projectId) {
    const cfg = this.getPresentationConfig(toolId);
    if (!cfg) return;
    cfg.projects = cfg.projects.filter((p) => p.id !== projectId);
    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        const selections = item.scoreSources && item.scoreSources.projectSelections;
        if (selections && selections[toolId] === projectId) delete selections[toolId];
      });
    });
  },

  /** Replaces a project's roster snapshot with the seated students of one Seating Chart memory bank (active + occupied desks only), ordered by group then Class Number. */
  importPresentationRoster(toolId, projectId, bank, rosterModule) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    if (!bank || !bank.snapshot) {
      throw new Error("That memory bank is empty — save a seating arrangement into it first.");
    }
    const { rows, cols, active, seats, groups } = bank.snapshot;

    const entries = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const key = `${r}-${c}`;
        if (!active || !active[key]) continue;
        const studentId = seats[key];
        if (!studentId) continue;
        const student = rosterModule.students.find((s) => s.id === studentId);
        if (!student) continue;
        entries.push({
          studentId: student.id,
          classNumber: student.classNumber,
          name: student.name,
          pronunciation: student.pronunciation,
          schoolId: student.schoolId,
          group: (groups && groups[key]) || 0,
        });
      }
    }
    entries.sort((a, b) => {
      const groupA = a.group || Infinity;
      const groupB = b.group || Infinity;
      if (groupA !== groupB) return groupA - groupB;
      return (a.classNumber || 0) - (b.classNumber || 0);
    });
    project.roster = entries;
    project.sourceBankName = bank.name;
  },

  /** Distinct Group Numbers in a project's roster snapshot (ungrouped excluded), ascending. */
  presentationGroups(toolId, projectId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return [];
    const groups = new Set();
    project.roster.forEach((entry) => {
      if (entry.group) groups.add(entry.group);
    });
    return Array.from(groups).sort((a, b) => a - b);
  },

  // Rubric bank

  /** Removes a rubric from the shared bank, and clears it from every active rubric in this course's projects. */
  presRemoveRubricBankRow(rubricId) {
    RubricBankModule.remove(rubricId);
    this.tools.forEach((tool) => {
      if (tool.type !== "presentation") return;
      this.presentationProjects(tool.id).forEach((project) => {
        [project.teacherRubrics, project.audienceRubrics].forEach((list) =>
          list.forEach((entry) => {
            if (entry.rubricId === rubricId) entry.rubricId = null;
          })
        );
      });
    });
  },

  // Active rubrics (each one is a score column)

  _presActiveList(project, kind) {
    return kind === "audience" ? project.audienceRubrics : project.teacherRubrics;
  },

  presAddActiveRubric(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    const list = this._presActiveList(project, kind);
    if (list.length >= MAX_ACTIVE_RUBRICS) {
      throw new Error(`You've reached the limit of ${MAX_ACTIVE_RUBRICS} active rubrics.`);
    }
    list.push({ id: `active-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, rubricId: null, points: 0, weight: null });
  },

  presRemoveActiveRubric(toolId, projectId, kind, entryId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    if (kind === "audience") project.audienceRubrics = project.audienceRubrics.filter((e) => e.id !== entryId);
    else project.teacherRubrics = project.teacherRubrics.filter((e) => e.id !== entryId);
    Object.keys(project.values).forEach((key) => {
      if (key.endsWith(`|${entryId}`)) delete project.values[key];
    });
  },

  presSetActiveSelection(toolId, projectId, kind, entryId, rubricId) {
    const project = this.getPresentationProject(toolId, projectId);
    const entry = project && this._presActiveList(project, kind).find((e) => e.id === entryId);
    if (entry) entry.rubricId = rubricId || null;
  },

  presSetActivePoints(toolId, projectId, kind, entryId, points) {
    const project = this.getPresentationProject(toolId, projectId);
    const entry = project && this._presActiveList(project, kind).find((e) => e.id === entryId);
    if (entry) entry.points = Math.max(0, Math.min(MAX_RUBRIC_POINTS, Math.round(Number(points) || 0)));
  },

  /** Sets an active rubric's weight, a percentage (0 or more; decimals fine). Blank or invalid means "not set". */
  presSetActiveWeight(toolId, projectId, kind, entryId, value) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    const text = String(value == null ? "" : value).trim();
    const num = Number(text);
    const weight = text !== "" && !Number.isNaN(num) && num >= 0 ? num : null;
    if (kind === "peer") {
      project.peerWeight = weight; // the fixed Peer Evaluation column
      return;
    }
    const entry = this._presActiveList(project, kind).find((e) => e.id === entryId);
    if (entry) entry.weight = weight;
  },

  // Score columns + entered values

  /** A project's score columns: every active rubric that has a rubric chosen (Teacher ones first, then Audience), then the fixed Peer Evaluation column, as { entryId, kind, text, label, points, weight }. */
  presentationColumns(toolId, projectId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return [];
    const columns = [];
    [
      ["teacher", project.teacherRubrics],
      ["audience", project.audienceRubrics],
    ].forEach(([kind, list]) => {
      list.forEach((entry) => {
        const rubric = RubricBankModule.find(entry.rubricId);
        if (!rubric) return;
        columns.push({
          entryId: entry.id,
          kind,
          text: rubric.text || "(untitled rubric)",
          label: `${kind === "teacher" ? "Teacher" : "Audience"}: ${rubric.text || "(untitled rubric)"}`,
          points: entry.points || 0,
          weight: typeof entry.weight === "number" ? entry.weight : null,
        });
      });
    });

    // The fixed Peer Evaluation column always comes last (just before the Total Score). Its scores run from 0 up to the project's highest peer score (set on the Templates page).
    columns.push({
      entryId: "peer",
      kind: "peer",
      text: "Peer Evaluation",
      label: "Peer Evaluation",
      points: project.templateSettings.peerHighestScore,
      weight: project.peerWeight,
    });
    return columns;
  },

  getPresentationValue(toolId, projectId, group, entryId) {
    const project = this.getPresentationProject(toolId, projectId);
    return project ? project.values[`${group}|${entryId}`] || "" : "";
  },

  /** True if the teacher typed this cell into the Scores grid (it stays over the forms' scores). */
  isPresentationOverride(project, group, entryId) {
    return !!project && !!project.overrides && Object.prototype.hasOwnProperty.call(project.overrides, `${group}|${entryId}`);
  },
  /** Puts the teacher's typed-in cells back over a kind's freshly loaded scores. */
  _presApplyOverrides(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project || !project.overrides) return;
    const ids = new Set(this.presentationColumns(toolId, projectId).filter((c) => c.kind === kind).map((c) => c.entryId));
    Object.entries(project.overrides).forEach(([key, v]) => { if (ids.has(key.slice(key.indexOf("|") + 1))) project.values[key] = v; });
  },

  /**
   * value: "" (blank), "E" (exempt) or a number from 0 up to that rubric's points. Throws on anything else.
   * Typed into the Scores grid, it overrides what the forms gave (Teacher, Audience or Peer) and stays when they're
   * loaded again; a box emptied goes back to the forms' score.
   */
  setPresentationValue(toolId, projectId, group, entryId, value) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    const key = `${group}|${entryId}`;
    const trimmed = value == null ? "" : String(value).trim();
    const column = this.presentationColumns(toolId, projectId).find((c) => c.entryId === entryId);
    if (trimmed === "") {
      delete project.values[key];
      if (project.overrides) delete project.overrides[key];
      if (column && (this.presentationSelectedSet(toolId, projectId, column.kind) || this.presDataMode(project, column.kind).type !== "standard")) this.presLoadDataSet(toolId, projectId, column.kind); // back to the forms' score
      return;
    }
    if (trimmed.toUpperCase() === "E") { project.values[key] = "E"; project.overrides[key] = "E"; return; } // exempt: left out of this group's total
    const num = Number(trimmed);
    const max = column ? column.points : 0;
    if (Number.isNaN(num) || num < 0 || (max > 0 && num > max)) {
      throw new Error(max > 0 ? `Enter a number from 0 to ${max}, or E for exempt.` : "Enter a number of 0 or more, or E for exempt.");
    }
    project.values[key] = String(num);
    project.overrides[key] = String(num);
  },

  /**
   * Combines one row's scores into a Total. `scoreOf(column)` gives the
   * score (number, or null if none). Returns { total, max }:
   *  - With NO weights set anywhere: the plain sum of the scores, out of
   *    the sum of the columns' points.
   *  - With weights set (percentages): each column counts
   *    score ÷ points × weight, so weights adding up to 100 make the
   *    Total out of 100; a column with no weight counts for nothing. max
   *    is the sum of the weights.
   * total is null when the row has no scores at all.
   */
  _weightedTotal(columns, scoreOf) {
    const weighted = columns.some((c) => c.weight !== null && c.weight !== undefined);
    let total = 0;
    let anyScore = false;
    let max = 0;
    let fullMax = 0; // the maximum if nothing were exempt
    columns.forEach((col) => {
      const score = scoreOf(col);
      if (score === "E") { // exempt: this column is left out of both the score and the maximum
        if (weighted) { if (col.weight > 0) fullMax += col.weight; } else fullMax += col.points;
        return;
      }
      if (score !== null && score !== undefined) anyScore = true;
      const value = score === null || score === undefined ? 0 : score;
      if (weighted) {
        if (!(col.weight > 0)) return;
        max += col.weight;
        fullMax += col.weight;
        if (col.points > 0) total += (value / col.points) * col.weight;
      } else {
        max += col.points;
        fullMax += col.points;
        total += value;
      }
    });
    return { total: anyScore ? total : null, max, fullMax };
  },

  /** The sum of a project's rubric weights, for the check that they add up to 100: { total, anySet }. */
  presentationWeightSum(toolId, projectId) {
    const columns = this.presentationColumns(toolId, projectId);
    const anySet = columns.some((c) => c.weight !== null && c.weight !== undefined);
    return { total: columns.reduce((sum, c) => sum + (c.weight > 0 ? c.weight : 0), 0), anySet };
  },

  /** Total Score for one group (see _weightedTotal; blank counts as 0 and a row with nothing entered totals 0). Null if there are no score columns yet. */
  computePresentationSum(toolId, projectId, group) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return null;
    const columns = this.presentationColumns(toolId, projectId);
    if (!columns.some((c) => c.kind !== "peer")) return null; // no rubrics yet
    const result = this._weightedTotal(columns, (col) => {
      if (col.kind === "peer" && this.presPeerOutOfGroup(project, group)) return "E";
      const raw = project.values[`${group}|${col.entryId}`];
      if (raw === undefined) return null;
      if (String(raw).toUpperCase() === "E") return "E";
      const num = Number(raw);
      return Number.isNaN(num) ? null : num;
    });
    return result.total === null ? 0 : result.total;
  },

  /** True if this student is exempt from peer evaluation (Peer evaluation forms → Settings). */
  isPeerExempt(project, studentId) {
    return ((project && project.templateSettings && project.templateSettings.peerExemptIds) || []).includes(studentId);
  },

  /** True when peer evaluation is no part of this GROUP's total: it counts only for each student, or every member is exempt from it. */
  presPeerOutOfGroup(project, group) {
    if (project.templateSettings.peerCounts === "own") return true;
    const members = project.roster.filter((e) => e.group === group);
    return members.length > 0 && members.every((e) => this.isPeerExempt(project, e.studentId));
  },

  /**
   * One column's score in a STUDENT's own total: a number, null (blank) or "E" (left out of the score and the maximum).
   * Rubrics are the group's. Peer evaluation: "E" for an exempt student; the group's score in the standard setting; with
   * "own", the student's own average rating — or, if nobody rated them, a number the teacher typed in the group's box,
   * or else left out.
   */
  _presStudentCell(project, entry, col, peerAverages) {
    const raw = project.values[`${entry.group}|${col.entryId}`];
    const cell = raw === undefined || String(raw).trim() === "" ? null : String(raw).toUpperCase() === "E" ? "E" : Number.isNaN(Number(raw)) ? null : Number(raw);
    if (col.kind !== "peer" || cell === "E") return cell;
    if (this.isPeerExempt(project, entry.studentId)) return "E";
    if (project.templateSettings.peerCounts !== "own") return cell;
    const mine = peerAverages[entry.studentId];
    if (mine) return Math.max(0, Math.min(col.points, mine.avg));
    return this.isPresentationOverride(project, entry.group, col.entryId) && cell !== null ? cell : "E";
  },

  /** A student's own total before any attendance penalty, with its maximum: { sum, max } (sum null = no group / no rubrics yet). */
  presentationStudentScore(toolId, projectId, studentId) {
    const none = { sum: null, max: 0 };
    const project = this.getPresentationProject(toolId, projectId);
    const entry = project && project.roster.find((e) => e.studentId === studentId);
    if (!entry || !entry.group) return none;
    let columns = this.presentationColumns(toolId, projectId);
    if (!columns.some((c) => c.kind !== "peer")) return none;
    const avgs = project.templateSettings.peerCounts === "own" ? this.presentationPeerAverages(toolId, projectId) : {};
    const total = this._weightedTotal(columns, (col) => this._presStudentCell(project, entry, col, avgs)).total;
    // a column nobody has a score in yet doesn't count toward the maximum (as in presentationTotalColumn)
    const used = this._presUsedColumns(project, columns, avgs);
    const max = this._weightedTotal(used, (col) => (this._presStudentCell(project, entry, col, avgs) === "E" ? "E" : null)).max;
    return { sum: total === null ? 0 : total, max };
  },

  /** The columns somebody has a score in (all of them when there are no scores at all). */
  _presUsedColumns(project, columns, peerAverages) {
    const keys = Object.keys(project.values || {});
    const used = columns.filter((c) => keys.some((k) => k.endsWith(`|${c.entryId}`) && String(project.values[k]).trim() !== "") || (c.kind === "peer" && Object.keys(peerAverages || {}).length > 0));
    return used.length ? used : columns;
  },

  /** Like presentationTotalColumn, for one STUDENT's own total. */
  presentationStudentTotalColumn(toolId, projectId, studentId) {
    const { max } = this.presentationStudentScore(toolId, projectId, studentId);
    return max > 0 ? { mode: "max", maxPoints: Math.round(max * 100) / 100 } : { mode: "raw", maxPoints: 0 };
  },

  /** True if this group is exempt ("E") from the rubric/column with this entryId. */
  isPresentationExempt(project, group, entryId) {
    return String(project.values[`${group}|${entryId}`] || "").toUpperCase() === "E";
  },

  /**
   * A project's Total Score is always out of its own maximum, worked out from the rubrics: the sum of the weights when
   * weights are set (so the total is a percentage), otherwise the sum of the rubrics' points. For ONE group, rubrics it is
   * exempt from are left out of the maximum too. Main Scores then scales the total to the item's maximum
   * (total ÷ maximum × item maximum), so the score is never inflated or deflated by a mismatch in points.
   * (The old raw / out-of-a-maximum setting, project.totalColumn, is no longer used.)
   */
  presentationTotalColumn(toolId, projectId, group) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return null;
    let columns = this.presentationColumns(toolId, projectId);
    // a column nobody has a score in yet (e.g. Peer Evaluation when it isn't used) doesn't count toward the maximum
    if (project.templateSettings.peerCounts === "own") columns = columns.filter((c) => c.kind !== "peer"); // it counts for each student, not the group
    columns = this._presUsedColumns(project, columns);
    const r = this._weightedTotal(columns, (col) => (group && (this.isPresentationExempt(project, group, col.entryId) || (col.kind === "peer" && this.presPeerOutOfGroup(project, group))) ? "E" : null));
    const max = group ? r.max : r.fullMax;
    return max > 0 ? { mode: "max", maxPoints: Math.round(max * 100) / 100 } : { mode: "raw", maxPoints: 0 };
  },

  /** True when a student is exempt (E) from every column that counts in the project: the project then
   *  exempts the student from the Main Scores item it feeds (not a 0). */
  presentationStudentExempt(toolId, projectId, studentId) {
    const project = this.getPresentationProject(toolId, projectId);
    const entry = project && project.roster.find((e) => e.studentId === studentId);
    if (!entry || !entry.group) return false;
    const avgs = project.templateSettings.peerCounts === "own" ? this.presentationPeerAverages(toolId, projectId) : {};
    const columns = this._presUsedColumns(project, this.presentationColumns(toolId, projectId), avgs);
    if (!columns.length) return false;
    return columns.every((c) => this._presStudentCell(project, entry, c, avgs) === "E");
  },

  /** The class dates that carry a penalty for this project, in attendance-sheet order: [{ id, label, mode, amounts }]. */
  presentationPenaltyDates(project) {
    const A = window.AttendanceModule;
    if (!project || !project.absenceDates || !A || A.currentCourseId !== this.currentCourseId) return [];
    return A.sessions.map((s, i) => ({ s, i, d: project.absenceDates[s.id] }))
      .filter((x) => x.d && Object.values(x.d.amounts).some((v) => Number(v) > 0))
      .map((x) => ({ id: x.s.id, label: x.s.date || `class ${x.s.number || x.i + 1}`, mode: x.d.mode, amounts: x.d.amounts }));
  },

  /** The attendance code(s) (A, L, …; not P) a student has on the penalty dates, e.g. "A" or "A, L" ("" if none). */
  presentationAttendanceCode(project, studentId) {
    const A = window.AttendanceModule;
    if (!A) return "";
    return this.presentationPenaltyDates(project).map((d) => (A.getRecord(studentId, d.id) || {}).code || "").filter((c) => c && c !== "P").join(", ");
  },

  /** What a student's attendance costs: { code, source: "attendance"|"penalize"|"waived", amount, items: [{ label, code, mode, amount }] }.
   *  "Penalize" (By student view) counts as "A" on every penalty date. amount > 0 when there is any penalty. */
  presentationPenaltyInfo(project, studentId) {
    const A = window.AttendanceModule;
    const override = (project.absenceOverride || {})[studentId];
    const items = [];
    this.presentationPenaltyDates(project).forEach((d) => {
      const code = A ? (A.getRecord(studentId, d.id) || {}).code || "" : "";
      const amount = override === "penalize" ? Number(d.amounts.A) || Math.max(0, ...Object.values(d.amounts).map(Number).filter(Number.isFinite))
        : code ? Number(d.amounts[code]) || 0 : 0;
      if (amount > 0) items.push({ label: d.label, code: override === "penalize" ? code || "forced" : code, mode: d.mode, amount });
    });
    const code = this.presentationAttendanceCode(project, studentId);
    if (override === "waive") return { code, source: "waived", amount: 0, items: [] };
    return { code: items.length > 1 ? items.map((x) => `${x.code} ${x.label}`).join(", ") : code, source: override === "penalize" ? "penalize" : "attendance", amount: items.length ? items.reduce((a, x) => a + x.amount, 0) : 0, items };
  },

  /** How much a student loses from a Total Score of `sum` (the penalties of every date added up; % are of `sum`). */
  presentationAbsenceDeduction(project, sum, studentId) {
    const info = this.presentationPenaltyInfo(project, studentId);
    if (!info.items.length) return 0;
    const off = info.items.reduce((a, x) => a + (x.mode === "points" ? x.amount : (sum * x.amount) / 100), 0);
    return Math.min(sum, off);
  },

  isPresentationPenalized(project, studentId) {
    return this.presentationPenaltyInfo(project, studentId).items.length > 0;
  },

  /** One box of the penalty grid: change: { mode } or { code, amount }. */
  setPresentationAbsenceDate(toolId, projectId, sessionId, change) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project || !sessionId) return;
    const d = project.absenceDates[sessionId] || (project.absenceDates[sessionId] = { mode: "percent", amounts: {} });
    if (change.mode) d.mode = change.mode === "points" ? "points" : "percent";
    if (change.code) {
      let v = Math.max(0, Number(change.amount) || 0);
      if (d.mode === "percent") v = Math.min(100, v);
      if (v > 0) d.amounts[change.code] = Math.round(v * 100) / 100; else delete d.amounts[change.code];
    }
    if (d.mode === "percent") Object.keys(d.amounts).forEach((k) => { if (d.amounts[k] > 100) d.amounts[k] = 100; });
    if (!Object.keys(d.amounts).length && d.mode === "percent") delete project.absenceDates[sessionId];
  },

  setPresentationAbsenceSession(toolId, projectId, sessionId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (project) project.absenceSession = sessionId || "";
  },

  setPresentationAbsenceOverride(toolId, projectId, studentId, value) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    if (value === "penalize" || value === "waive") project.absenceOverride[studentId] = value; else delete project.absenceOverride[studentId];
  },

  setPresentationAbsencePenalty(toolId, projectId, mode, code, amount) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    const pen = project.absencePenalty;
    if (mode) pen.mode = mode === "points" ? "points" : "percent";
    if (code) {
      let v = Math.max(0, Number(amount) || 0);
      if (pen.mode === "percent") v = Math.min(100, v);
      if (v > 0) pen.amounts[code] = v; else delete pen.amounts[code];
    }
  },

  /** A student's Total Score (their group's rubric scores and their peer evaluation, see _presStudentCell), less the absence penalty if they were marked absent. Null if there is no total. */
  computePresentationStudentSum(toolId, projectId, studentId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return null;
    const { sum } = this.presentationStudentScore(toolId, projectId, studentId);
    if (sum === null) return null;
    return sum - this.presentationAbsenceDeduction(project, sum, studentId);
  },

  // ----- Presentation Calc: score-sheet templates (CSV) -----

  /**
   * Builds the rows (arrays of three cells: columns A, B, C) of one of
   * three score-sheet CSV templates for a project: kind "teacher",
   * "audience", or "peer". Row/column positions follow the layout
   * described for the Templates page:
   *
   * Teacher / Audience — per group: "Group N" in A (first group at A3),
   *   a 0 in B on the next row, then each active rubric of that kind: its
   *   text in A and its scores, highest to 0, down column B (the first
   *   rubric's scores begin two rows below it, later ones one row below
   *   — e.g. A5 with B7:B17, then A21 with B22:B32). Next comes
   *   "Comments" in A with "short" in C, and the next group follows.
   *   After the last group: "Global Comments" / "short". (Audience: A1
   *   holds the instructions, and turning Comments off simply leaves out
   *   every "Comments"/"Global Comments" and its "short".)
   * Peer — A1 holds the instructions; per group: "Group N" in A (first
   *   at A3), then each student in the group (by class number) in A with
   *   scores from the highest allowed score down to 0 in B starting one
   *   row below the name.
   * Each element after the first starts 4 rows after the previous one's
   * last row. Throws a readable Error if there's nothing to build from.
   */
  buildPresentationTemplateRows(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) throw new Error("That project no longer exists.");
    const settings = project.templateSettings;

    const groups = this.presentationGroups(toolId, projectId);
    if (groups.length === 0) {
      throw new Error('No groups yet — open "Student Groups" and import a seating arrangement that has Group Numbers set.');
    }

    const rows = [];
    const put = (row, col, value) => {
      while (rows.length < row) rows.push(["", "", ""]);
      rows[row - 1][col] = value; // col 0 = A, 1 = B, 2 = C
    };

    if (kind === "peer") {
      const highest = settings.peerHighestScore;
      const custom = settings.peerInstructions.trim();
      put(
        1,
        0,
        custom ||
          `Rate each member in your group, including yourself. If a member did a good job and worked hard, rate them a ${highest}. If they didn't work hard, give them a 0. Only the teacher can see your answer.`
      );

      let row = 3;
      groups.forEach((group) => {
        put(row, 0, `Group ${group}`);
        const members = project.roster
          .filter((entry) => entry.group === group && !this.isPeerExempt(project, entry.studentId))
          .sort((a, b) => (a.classNumber || 0) - (b.classNumber || 0));
        let studentRow = row + 1;
        members.forEach((entry) => {
          put(studentRow, 0, entry.name || (entry.classNumber ? `#${entry.classNumber}` : "(unnamed)"));
          for (let i = 0; i <= highest; i++) put(studentRow + 1 + i, 1, highest - i);
          studentRow = studentRow + 1 + highest + 4; // last score row + 4
        });
        row = studentRow;
      });
      return rows;
    }

    const isAudience = kind === "audience";
    const columns = this.presentationColumns(toolId, projectId).filter(
      (c) => c.kind === (isAudience ? "audience" : "teacher")
    );
    if (columns.length === 0) {
      throw new Error(
        `No active ${isAudience ? "Audience" : "Teacher"} rubrics yet — open "Rubrics" and activate at least one with a rubric chosen.`
      );
    }
    const commentsOn = isAudience ? settings.audienceComments : true;

    if (isAudience) {
      const custom = settings.audienceInstructions.trim();
      put(
        1,
        0,
        custom ||
          "Rate each group that presents. Higher numbers are good, lower numbers are bad. You can leave a comment for each group. Only the teacher can see your answer."
      );
    }

    let row = 3;
    groups.forEach((group) => {
      put(row, 0, `Group ${group}`);
      put(row + 1, 1, 0);
      let elementRow = row + 2; // where the next rubric (or Comments) goes
      columns.forEach((col, index) => {
        put(elementRow, 0, col.text);
        const scoreStart = index === 0 ? elementRow + 2 : elementRow + 1;
        for (let i = 0; i <= col.points; i++) put(scoreStart + i, 1, col.points - i);
        elementRow = scoreStart + col.points + 4; // last score row + 4
      });
      if (commentsOn) {
        put(elementRow, 0, "Comments");
        put(elementRow, 2, "short");
      }
      row = elementRow + 4;
    });
    if (commentsOn) {
      put(row, 0, "Global Comments");
      put(row, 2, "short");
    }
    return rows;
  },

  // ----- Presentation Calc: uploaded score sheets -----
  // project.scoreUploads: one entry per uploaded CSV —
  //   { id, kind: "teacher" | "audience" | "peer", fileName, importedAt,
  //     respondentCount,
  //     scores:   [[respondentKey, group, entryId, value]],  teacher/audience: one score for one
  //                                                         group on one active rubric
  //     comments: [[respondentKey, group, text]],           teacher/audience; group 0 = global comment
  //     ratings:  [[raterKey, studentId, value]] }          peer: one student's rating of another
  // respondentKey is the value in the file's "name" column: a student's
  // School ID, or an actual name (a teacher or other non-student), or a
  // unique "#..." key when that cell is blank. If the same respondent
  // appears more than once for the same thing, the latest upload/row
  // wins when scores are combined.
  // Own-group / self rating rule: when a respondent's value is the School
  // ID of a student, that student's scores for THEIR OWN group, and their
  // rating of THEMSELVES in a peer evaluation, are not counted (see
  // presentationCountedScores / presentationCountedRatings). Other
  // respondents (a teacher's name, etc.) count for every group.

  // ----- Presentation Calc: data sets -----
  // Every stored "score sheet" is a data set: the answers from one QR form (token = the form is still open)
  // or an older uploaded file. project.selectedUploads[kind] says which data set of each kind (teacher /
  // audience / peer) is IN USE: every average, comment and report reads only that one.

  /** Whether a Teacher / Audience QR form asks for comments: its own setting, else the default (teacher: on;
   *  audience: the project's older section-wide setting). */
  presentationSetComments(project, set, kind) {
    if (set && typeof set.commentsOn === "boolean") return set.commentsOn; // (set.comments holds the comments received)
    return kind === "teacher" ? true : !project || !project.templateSettings || project.templateSettings.audienceComments !== false;
  },

  /** The phrase collections a Teacher / Audience QR form offers under its comment boxes: its own choice, else the
   *  default (teacher: the project's older choice, or every collection; audience: none). */
  presentationSetPhraseCollections(project, set, kind) {
    if (set && Array.isArray(set.phraseCollections)) return set.phraseCollections;
    if (kind !== "teacher") return [];
    const ts = project && project.templateSettings;
    if (ts && Array.isArray(ts.teacherPhraseCollections)) return ts.teacherPhraseCollections;
    return window.PhraseBankModule ? PhraseBankModule.collections.map((c) => c.id) : [];
  },

  addPresentationUpload(toolId, projectId, upload) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) throw new Error("That project no longer exists.");
    const now = new Date().toISOString();
    const record = {
      id: upload.id || `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: upload.kind,
      name: upload.name || "",
      token: upload.token || null,
      fileName: upload.fileName || "",
      importedAt: now,
      syncedAt: upload.syncedAt || now,
      respondentCount: upload.respondentCount || 0,
      scores: upload.scores || [],
      comments: upload.comments || [],
      ratings: upload.ratings || [],
    };
    project.scoreUploads.push(record);
    this._migrateDataSets(project); // names it, and chooses it if it is the first of its kind
    return record;
  },

  removePresentationUpload(toolId, projectId, uploadId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return;
    project.scoreUploads = project.scoreUploads.filter((u) => u.id !== uploadId);
    this._migrateDataSets(project); // if the chosen one was removed, the latest remaining one is chosen
  },

  /** Every data set of one kind (or all of them), oldest first. */
  presentationDataSets(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return [];
    return project.scoreUploads.filter((u) => !kind || u.kind === kind);
  },

  /** The data set in use for one kind, or null. */
  presentationSelectedSet(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return null;
    return project.scoreUploads.find((u) => u.kind === kind && u.id === project.selectedUploads[kind]) || null;
  },

  presentationSelectSet(toolId, projectId, kind, uploadId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (project && project.scoreUploads.some((u) => u.id === uploadId && u.kind === kind)) project.selectedUploads[kind] = uploadId;
  },

  renamePresentationDataSet(toolId, projectId, uploadId, name) {
    const project = this.getPresentationProject(toolId, projectId);
    const set = project && project.scoreUploads.find((u) => u.id === uploadId);
    if (set && String(name).trim()) set.name = String(name).trim();
  },

  /** What the calculations read: only the data set in use for the kind (empty if none). With no kind, every data set. */
  presentationUploads(toolId, projectId, kind) {
    if (!kind) return this.presentationDataSets(toolId, projectId);
    const chosen = this.presentationSelectedSet(toolId, projectId, kind);
    return chosen ? [chosen] : [];
  },

  // ---------- Scoring modes for Teacher / Audience data sets (as for quizzes): how several QR forms make one score ----------
  /** { type: "standard"|"manual"|"fill"|"compare"|"average", compare: "gain"|"shift", average: "zeros"|"skip", manual: { group: { set, r: { entryId: setId } } } } */
  presDataMode(project, kind) {
    const m = project && project.dataModes && project.dataModes[kind];
    return m && ["standard", "manual", "fill", "compare", "average"].includes(m.type) ? m : { type: "standard" };
  },
  setPresDataMode(toolId, projectId, kind, patch) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project || !["teacher", "audience", "peer"].includes(kind)) return;
    if (!project.dataModes || typeof project.dataModes !== "object") project.dataModes = {};
    const m = Object.assign({ type: "standard", compare: "gain", average: "skip", manual: {} }, project.dataModes[kind] || {}, patch);
    project.dataModes[kind] = m;
  },
  presDataModeLabel(project, kind) {
    const m = this.presDataMode(project, kind);
    if (m.type === "compare") return `Comparative · ${m.compare === "shift" ? "shifted scale" : "learning gain"}`;
    if (m.type === "average") return `Averaged · ${m.average === "zeros" ? "missed forms count 0" : "missed forms skipped"}`;
    return { standard: "Standard", manual: "Selective manual", fill: "Fill in the blank" }[m.type];
  },
  /** True for an exempt mark that counts: "E" on a Teacher Scores form (its QR form or Enter by hand). The audience
   *  can't make a group exempt (the teacher can, by typing E over a score in the Scores grid). */
  presIsTeacherExempt(set, who, value) {
    return value === "E" && !!set && set.kind === "teacher";
  },
  /** Whether a data set is ticked to count (Fill in the blank, Comparative, Averaged). */
  presSetCounts(set) { return !!set && set.counts !== false; },
  /** One data set's averages, cell by cell: { "group|entryId": avg } (a student's score for their own group left out). */
  presentationSetAverages(toolId, projectId, set) {
    const latest = new Map();
    this.presentationCountedScores(toolId, projectId, set).counted.forEach(([who, group, entryId, value]) => {
      if (value === "E" && !this.presIsTeacherExempt(set, who, value)) return; // only a teacher's E (Teacher Scores form) means exempt
      latest.set(`${who}|${group}|${entryId}`, { group, entryId, value });
    });
    // "E" (exempt, from a Teacher Scores form): the cell is "E" — the group is exempt from that rubric, whatever else was given
    const t = {}, ex = new Set();
    latest.forEach(({ group, entryId, value }) => {
      const k = `${group}|${entryId}`;
      if (value === "E") { ex.add(k); return; }
      if (typeof value !== "number" || !Number.isFinite(value)) return;
      if (!t[k]) t[k] = { sum: 0, n: 0 }; t[k].sum += value; t[k].n += 1;
    });
    const out = {};
    Object.entries(t).forEach(([k, v]) => { out[k] = v.sum / v.n; });
    ex.forEach((k) => { out[k] = "E"; });
    return out;
  },
  /** The value of every cell of one kind by its scoring mode: { "group|entryId": value }. */
  presModeValues(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return {};
    const mode = this.presDataMode(project, kind);
    const sets = this.presentationDataSets(toolId, projectId, kind);
    const avgOf = new Map(), avg = (set) => { if (!avgOf.has(set.id)) avgOf.set(set.id, this.presentationSetAverages(toolId, projectId, set)); return avgOf.get(set.id); };
    const columns = this.presentationColumns(toolId, projectId).filter((c) => c.kind === kind);
    const groups = this.presentationGroups(toolId, projectId);
    const chosen = this.presentationSelectedSet(toolId, projectId, kind);
    const ticked = sets.filter((x) => this.presSetCounts(x));
    const out = {};
    const each = (fn) => groups.forEach((g) => columns.forEach((c) => { const v = fn(g, c, `${g}|${c.entryId}`); if (v === "E" || (v !== null && v !== undefined && Number.isFinite(v))) out[`${g}|${c.entryId}`] = v; })); // "E" = exempt
    if (mode.type === "standard") { if (chosen) each((g, c, k) => avg(chosen)[k]); return out; }
    if (mode.type === "manual") {
      const byId = new Map(sets.map((x) => [x.id, x]));
      each((g, c, k) => {
        const pick = (mode.manual || {})[g] || {};
        const set = byId.get((pick.r || {})[c.entryId]) || byId.get(pick.set) || chosen;
        return set ? avg(set)[k] : null;
      });
      return out;
    }
    if (mode.type === "fill") { each((g, c, k) => { const hit = ticked.find((x) => avg(x)[k] !== undefined); return hit ? avg(hit)[k] : null; }); return out; }
    if (mode.type === "compare") {
      if (ticked.length < 2) return out;
      const a = ticked[0], z = ticked[ticked.length - 1];
      each((g, c, k) => {
        const v1 = avg(a)[k], v2 = avg(z)[k];
        if (v1 === "E" || v2 === "E") return "E"; // exempt in either form: exempt
        if (v1 === undefined || v2 === undefined || !(c.points > 0)) return null;
        const pre = v1 / c.points, post = v2 / c.points;
        const pct = mode.compare === "shift" ? 0.5 + (post - pre) / 2 : pre >= 1 ? (post >= 1 ? 1 : 0) : Math.max(0, (post - pre) / (1 - pre));
        return pct * c.points;
      });
      return out;
    }
    if (mode.type === "average") {
      each((g, c, k) => {
        const all = ticked.map((x) => avg(x)[k]);
        const vals = all.filter((v) => v !== "E"); // a form where the group was exempt is left out
        const got = vals.filter((v) => v !== undefined);
        if (!got.length) return all.includes("E") ? "E" : null;
        const use = mode.average === "zeros" ? vals.map((v) => (v === undefined ? 0 : v)) : got;
        return use.reduce((t, v) => t + v, 0) / use.length;
      });
      return out;
    }
    return out;
  },

  /** Loads the data set in use for one kind into the Scores grid: that kind's cells are cleared first (so nothing left over from another data set stays), then filled with the averages. Returns { applied, clamped }. */
  presLoadDataSet(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return { applied: 0, clamped: 0 };
    const set = this.presentationSelectedSet(toolId, projectId, kind);
    if (!set && this.presDataMode(project, kind).type === "standard") return { applied: 0, clamped: 0 };
    const groups = this.presentationGroups(toolId, projectId);
    if (kind === "peer") {
      groups.forEach((group) => delete project.values[`${group}|peer`]);
      return this.presApplyPeerAverages(toolId, projectId);
    }
    this.presentationColumns(toolId, projectId)
      .filter((c) => c.kind === kind)
      .forEach((col) => groups.forEach((group) => delete project.values[`${group}|${col.entryId}`]));
    return this.presApplySheetAverages(toolId, projectId, kind);
  },

  /** Loads the data sets in use (Teacher, Audience, Peer Evaluation) into the Scores grid. Returns { filled: {kind: cells}, clamped, used: {kind: name} }. */
  presFillFromDataSets(toolId, projectId) {
    const result = { filled: {}, clamped: 0, used: {} };
    ["teacher", "audience", "peer"].forEach((kind) => {
      const set = this.presentationSelectedSet(toolId, projectId, kind);
      const project = this.getPresentationProject(toolId, projectId);
      const moded = this.presDataMode(project, kind).type !== "standard";
      if (!set && !moded) return;
      const r = kind === "peer" ? this.presApplyPeerAverages(toolId, projectId) : this.presApplySheetAverages(toolId, projectId, kind);
      result.filled[kind] = r.applied;
      result.clamped += r.clamped;
      result.used[kind] = moded ? this.presDataModeLabel(project, kind) : set.name;
    });
    return result;
  },

  /** The course-roster student whose School ID matches `value` (spacing/full-width differences ignored), or null — which is also how an actual name (a teacher, say) is told apart from a student's ID. */
  studentBySchoolId(value) {
    const key = this._matchKey(value);
    if (!key || String(value).startsWith("#")) return null;
    const students = (window.RosterModule && window.RosterModule.students) || [];
    return students.find((s) => this._matchKey(s.schoolId) === key) || null;
  },

  /** An upload's scores with the ones that must not count taken out: a student's score for their own group (group taken from the project's roster snapshot). Returns { counted, excluded } (excluded is how many were left out). Teacher/audience uploads. */
  presentationCountedScores(toolId, projectId, upload) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return { counted: [], excluded: 0 };
    const groupOf = new Map(project.roster.map((e) => [e.studentId, e.group]));
    const counted = [];
    let excluded = 0;
    upload.scores.forEach((record) => {
      const [respondentKey, group] = record;
      const student = this.studentBySchoolId(respondentKey);
      if (student && groupOf.get(student.id) === group) excluded++;
      else counted.push(record);
    });
    return { counted, excluded };
  },

  /** A peer upload's ratings with self-ratings taken out (a student's rating of themselves). Returns { counted, excluded }. */
  presentationCountedRatings(upload) {
    const counted = [];
    let excluded = 0;
    const raters = new Map(); // each rater is looked up once
    upload.ratings.forEach((record) => {
      const [raterKey, studentId] = record;
      if (!raters.has(raterKey)) raters.set(raterKey, this.studentBySchoolId(raterKey));
      const rater = raters.get(raterKey);
      if (rater && rater.id === studentId) excluded++;
      else counted.push(record);
    });
    return { counted, excluded };
  },

  /** Average of uploaded scores per "group|entryId" across every upload of one kind (teacher/audience), as { key: { group, entryId, avg, count } }. */
  presentationSheetAverages(toolId, projectId, kind) {
    const latest = new Map();
    this.presentationUploads(toolId, projectId, kind).forEach((upload) => {
      this.presentationCountedScores(toolId, projectId, upload).counted.forEach(([respondentKey, group, entryId, value]) => {
        if (typeof value !== "number") return; // "E" (exempt) isn't a score
        latest.set(`${respondentKey}|${group}|${entryId}`, { group, entryId, value });
      });
    });
    const totals = {};
    latest.forEach(({ group, entryId, value }) => {
      const key = `${group}|${entryId}`;
      if (!totals[key]) totals[key] = { group, entryId, sum: 0, count: 0 };
      totals[key].sum += value;
      totals[key].count += 1;
    });
    Object.values(totals).forEach((t) => {
      t.avg = t.sum / t.count;
    });
    return totals;
  },

  /** Fills the Scores grid's cells for one kind (teacher/audience) with the averages from the uploaded sheets, limited to each rubric's points. Returns { applied, clamped }. */
  presApplySheetAverages(toolId, projectId, kind) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return { applied: 0, clamped: 0 };
    const columns = this.presentationColumns(toolId, projectId).filter((c) => c.kind === kind);
    const groups = new Set(this.presentationGroups(toolId, projectId));
    let applied = 0;
    let clamped = 0;
    // by the kind's scoring mode (Standard = the data set in use)
    Object.entries(this.presModeValues(toolId, projectId, kind)).forEach(([key, v]) => {
      const [g, entryId] = [Number(key.split("|")[0]), key.slice(key.indexOf("|") + 1)];
      const stat = { group: g, entryId, avg: v };
      const column = columns.find((c) => c.entryId === stat.entryId);
      if (!column || !groups.has(stat.group)) return;
      if (v === "E") { project.values[key] = "E"; applied++; return; } // exempt: left out of this group's total
      let value = stat.avg;
      if (value < 0) value = 0;
      if (column.points > 0 && value > column.points) {
        value = column.points;
        clamped++;
      }
      project.values[key] = String(Math.round(value * 100) / 100);
      applied++;
    });
    this._presApplyOverrides(toolId, projectId, kind); // the teacher's typed-in cells stay on top
    return { applied, clamped };
  },

  /** Fills the Peer Evaluation column: for each group, the average of its members' average peer ratings (self-ratings excluded), limited to the project's highest peer score. Returns { applied, clamped }. */
  presApplyPeerAverages(toolId, projectId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return { applied: 0, clamped: 0 };
    const averages = this.presentationPeerAverages(toolId, projectId);
    const highest = project.templateSettings.peerHighestScore;
    let applied = 0;
    let clamped = 0;
    this.presentationGroups(toolId, projectId).forEach((group) => {
      const memberAverages = project.roster
        .filter((entry) => entry.group === group && averages[entry.studentId])
        .map((entry) => averages[entry.studentId].avg);
      if (memberAverages.length === 0) return;
      let value = memberAverages.reduce((sum, v) => sum + v, 0) / memberAverages.length;
      if (value < 0) value = 0;
      if (value > highest) {
        value = highest;
        clamped++;
      }
      project.values[`${group}|peer`] = String(Math.round(value * 100) / 100);
      applied++;
    });
    this._presApplyOverrides(toolId, projectId, "peer"); // the teacher's typed-in cells stay on top
    return { applied, clamped };
  },

  /**
   * Average peer rating each student received, as { studentId: { avg, count } }, by the Peer evaluation forms'
   * scoring mode (as for Teacher / Audience): Standard — the form in use; Selective manual — the form chosen for the
   * student's group (In use for the rest); Fill in the blank — the first ticked form that rated the student;
   * Comparative — first vs last ticked form (learning gain, or shifted scale with half the highest score = no change);
   * Averaged — the ticked forms averaged (a form that didn't rate the student skipped, or counted 0).
   * Students exempt from peer evaluation are left out: ratings they received before that don't count.
   */
  presentationPeerAverages(toolId, projectId) {
    const project = this.getPresentationProject(toolId, projectId);
    const all = this._presAllPeerAverages(toolId, projectId), out = {};
    Object.keys(all).forEach((id) => { if (!this.isPeerExempt(project, id)) out[id] = all[id]; });
    return out;
  },

  _presAllPeerAverages(toolId, projectId) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return {};
    const mode = this.presDataMode(project, "peer");
    const chosen = this.presentationSelectedSet(toolId, projectId, "peer");
    if (mode.type === "standard") return chosen ? this.presPeerSetAverages(chosen) : {};
    const sets = this.presentationDataSets(toolId, projectId, "peer");
    const ticked = sets.filter((x) => this.presSetCounts(x));
    const memo = new Map(), of = (set) => { if (!memo.has(set.id)) memo.set(set.id, this.presPeerSetAverages(set)); return memo.get(set.id); };
    const out = {};
    const people = (project.roster || []).filter((e) => e.group);
    if (mode.type === "manual") {
      const byId = new Map(sets.map((x) => [x.id, x]));
      people.forEach((e) => {
        const pick = (mode.manual || {})[e.group] || {};
        const set = byId.get(pick.set) || chosen;
        const v = set && of(set)[e.studentId];
        if (v) out[e.studentId] = v;
      });
      return out;
    }
    if (mode.type === "fill") {
      people.forEach((e) => { const hit = ticked.find((x) => of(x)[e.studentId]); if (hit) out[e.studentId] = of(hit)[e.studentId]; });
      return out;
    }
    if (mode.type === "compare") {
      if (ticked.length < 2) return out;
      const highest = project.templateSettings.peerHighestScore || 10;
      const a = of(ticked[0]), z = of(ticked[ticked.length - 1]);
      people.forEach((e) => {
        const v1 = a[e.studentId], v2 = z[e.studentId];
        if (!v1 || !v2) return;
        const pre = v1.avg / highest, post = v2.avg / highest;
        const pct = mode.compare === "shift" ? 0.5 + (post - pre) / 2 : pre >= 1 ? (post >= 1 ? 1 : 0) : Math.max(0, (post - pre) / (1 - pre));
        out[e.studentId] = { avg: pct * highest, count: Math.min(v1.count, v2.count) };
      });
      return out;
    }
    if (mode.type === "average") {
      people.forEach((e) => {
        const vals = ticked.map((x) => of(x)[e.studentId]);
        const got = vals.filter(Boolean);
        if (!got.length) return;
        const use = mode.average === "zeros" ? vals.map((v) => (v ? v.avg : 0)) : got.map((v) => v.avg);
        out[e.studentId] = { avg: use.reduce((t, v) => t + v, 0) / use.length, count: got.reduce((t, v) => t + v.count, 0) };
      });
      return out;
    }
    return out;
  },

  /** One Peer evaluation form's average rating received by each student (self-ratings left out): { studentId: { avg, count } }. */
  presPeerSetAverages(upload) {
    const latest = new Map();
    [upload].forEach((upload) => {
      this.presentationCountedRatings(upload).counted.forEach(([raterKey, studentId, value]) => {
        latest.set(`${raterKey}|${studentId}`, { studentId, value });
      });
    });
    const totals = {};
    latest.forEach(({ studentId, value }) => {
      if (!totals[studentId]) totals[studentId] = { sum: 0, count: 0 };
      totals[studentId].sum += value;
      totals[studentId].count += 1;
    });
    Object.values(totals).forEach((t) => {
      t.avg = t.sum / t.count;
    });
    return totals;
  },

  // ----- Presentation Calc: data for the printed reports -----

  /** Comments from the uploaded Teacher and Audience sheets, organized for printing:
   *  { global: { teacher: [text], audience: [text] }, groups: { [group]: { teacher: [text], audience: [text] } } }.
   *  If a respondent appears in more than one upload, their latest comment for that group wins. */
  presentationComments(toolId, projectId) {
    const result = { global: { teacher: [], audience: [] }, groups: {} };
    ["teacher", "audience"].forEach((kind) => {
      const latest = new Map();
      this.presentationUploads(toolId, projectId, kind).forEach((upload) => {
        upload.comments.forEach(([respondentKey, group, text]) => {
          latest.set(`${respondentKey}|${group}`, { group, text });
        });
      });
      latest.forEach(({ group, text }) => {
        if (!group) {
          result.global[kind].push(text);
        } else {
          if (!result.groups[group]) result.groups[group] = { teacher: [], audience: [] };
          result.groups[group][kind].push(text);
        }
      });
    });
    return result;
  },

  /**
   * The score table for one printed page. Pass { group } for a group's
   * page, or { studentId } for one student's page. Returns
   * { rows: [{ label, score, max, classAverage, isTotal }] }: one row per
   * score column (Teacher / Audience rubrics, then Peer Evaluation) and a
   * final weighted Total row. `score` is the group's entered score for
   * that rubric; max is the rubric's points; classAverage averages the
   * score over every student in the class (each student counted with
   * their own group's score).
   * On a STUDENT page the Peer Evaluation row (and so the Total) is that
   * student's own average peer rating (self-ratings excluded) — falling
   * back to their group's Peer Evaluation cell if they have none — so
   * students in the same group can differ. On a GROUP page it is the
   * group's Peer Evaluation cell — or no Peer Evaluation row when it isn't part of the group's score.
   * A student exempt from peer evaluation has no score there, and it is left out of their total.
   */
  presentationScoreRows(toolId, projectId, { group, studentId }) {
    const project = this.getPresentationProject(toolId, projectId);
    if (!project) return { rows: [] };
    const own = project.templateSettings.peerCounts === "own"; // peer evaluation is each student's own, not part of the group's score
    const columns = this.presentationColumns(toolId, projectId).filter((c) => !(c.kind === "peer" && !studentId && own));
    const roster = project.roster.filter((e) => e.group);
    const peerAverages = this.presentationPeerAverages(toolId, projectId);
    const perStudentPeer = !!studentId;

    const groupValue = (g, col) => {
      const raw = project.values[`${g}|${col.entryId}`];
      if (raw === undefined) return null;
      const num = Number(raw);
      return Number.isNaN(num) ? null : num;
    };
    const scoreFor = (entry, col) => {
      if (col.kind === "peer" && perStudentPeer) {
        if (this.isPeerExempt(project, entry.studentId)) return null;
        if (own) { const v = this._presStudentCell(project, entry, col, peerAverages); return v === "E" ? null : v; }
        const mine = peerAverages[entry.studentId];
        if (mine) return mine.avg;
      }
      return groupValue(entry.group, col);
    };
    const exemptFor = (entry, col) => this.isPresentationExempt(project, entry.group, col.entryId) ||
      (col.kind === "peer" && (perStudentPeer ? this.isPeerExempt(project, entry.studentId) || (own && this._presStudentCell(project, entry, col, peerAverages) === "E") : this.presPeerOutOfGroup(project, entry.group)));
    const totalFor = (entry) => this._weightedTotal(columns, (col) => (exemptFor(entry, col) ? "E" : scoreFor(entry, col))).total;
    const average = (values) => {
      const present = values.filter((v) => v !== null);
      return present.length > 0 ? present.reduce((sum, v) => sum + v, 0) / present.length : null;
    };

    const target = studentId ? roster.find((e) => e.studentId === studentId) : { group };
    if (!target) return { rows: [] };

    const rows = columns.map((col) => ({
      label: col.label,
      score: scoreFor(target, col),
      max: col.points,
      classAverage: average(roster.map((entry) => scoreFor(entry, col))),
      isTotal: false,
    }));
    let totalScore = totalFor(target);
    let totalLabel = "Total (weighted)";
    if (studentId && totalScore !== null && this.presentationAbsenceDeduction(project, totalScore, studentId) > 0) {
      totalScore -= this.presentationAbsenceDeduction(project, totalScore, studentId);
      totalLabel = "Total (weighted, after absence penalty)";
    }
    rows.push({
      label: totalLabel,
      score: totalScore,
      max: this._weightedTotal(columns, (col) => (exemptFor(target, col) ? "E" : null)).max,
      classAverage: average(roster.map((entry) => totalFor(entry))),
      isTotal: true,
    });
    return { rows };
  },

  /** A student's contribution from one project: their group's Total Score (group taken from that project's imported roster snapshot). Null if they aren't in the snapshot or have no group. */
  _presentationContribution(tool, studentId, projectId) {
    const project = this.getPresentationProject(tool.id, projectId);
    if (!project) return null;
    const entry = project.roster.find((e) => e.studentId === studentId);
    if (!entry || !entry.group) return null;
    const sum = this.computePresentationStudentSum(tool.id, projectId, studentId);
    if (sum === null) return null;
    return this._totalContribution({ ...project, totalColumn: this.presentationStudentTotalColumn(tool.id, projectId, studentId) }, sum);
  },

  // ----- Test & Quiz Bank tool (type "testbank") -----
  // tool.config: { tests: [{ id, name, maxPoints, sourceFile, rows,
  // scores, unmatched }] }.
  //   rows: what was read from the uploaded file — [{ name, schoolId,
  //     score }], kept so students can be re-matched later (e.g. after
  //     the roster changes).
  //   scores: studentId -> score (numeric string), built by matching
  //     rows to the current roster — School ID first, then name.
  //   unmatched: rows that matched no one on the roster.
  //   maxPoints: optional. When set, a score pulled into a Main Scores
  //     item is scaled to that item's own points (score ÷ maxPoints ×
  //     item max); when 0/blank, the score is used as-is.
  // Which test an item pulls from is stored on the item itself
  // (scoreSources.testSelections[toolId]) — see getItemScoreSources.

  getTestBankConfig(toolId) {
    const tool = this.findTool(toolId);
    if (!tool) return null;
    if (!tool.config || typeof tool.config !== "object") tool.config = {};
    const cfg = tool.config;
    if (!Array.isArray(cfg.tests)) cfg.tests = [];
    cfg.tests.forEach((test) => {
      if (!Array.isArray(test.rows)) test.rows = [];
      if (!test.scores || typeof test.scores !== "object") test.scores = {};
      if (!Array.isArray(test.unmatched)) test.unmatched = [];
      if (typeof test.maxPoints !== "number") test.maxPoints = 0;
      if (typeof test.sourceFile !== "string") test.sourceFile = "";
    });
    return cfg;
  },

  testBankTests(toolId) {
    const cfg = this.getTestBankConfig(toolId);
    return cfg ? cfg.tests : [];
  },

  findTest(toolId, testId) {
    return this.testBankTests(toolId).find((t) => t.id === testId) || null;
  },

  /** Text used to compare a file's name/ID against the roster: full-width/half-width forms unified, spaces removed, case ignored. */
  _matchKey(value) {
    return String(value == null ? "" : value)
      .normalize("NFKC")
      .replace(/\s+/g, "")
      .toLowerCase();
  },

  /** Rebuilds test.scores / test.unmatched from test.rows against the current roster. School ID is tried first (when the row has one), then name. */
  _matchTestRows(test) {
    const students = (window.RosterModule && window.RosterModule.students) || [];
    const byId = new Map();
    const byName = new Map();
    students.forEach((s) => {
      const idKey = this._matchKey(s.schoolId);
      if (idKey && !byId.has(idKey)) byId.set(idKey, s);
      const nameKey = this._matchKey(s.name);
      if (nameKey && !byName.has(nameKey)) byName.set(nameKey, s);
    });

    test.scores = {};
    test.unmatched = [];
    test.rows.forEach((row) => {
      let student = null;
      const idKey = this._matchKey(row.schoolId);
      if (idKey) student = byId.get(idKey) || null;
      if (!student) {
        const nameKey = this._matchKey(row.name);
        if (nameKey) student = byName.get(nameKey) || null;
      }
      if (student) test.scores[student.id] = row.score;
      else test.unmatched.push({ name: row.name, schoolId: row.schoolId, score: row.score });
    });
  },

  /** Adds a test/quiz built from rows [{ name, schoolId, score }] and matches it to the roster. */
  addTest(toolId, { name, maxPoints, rows, sourceFile }) {
    const cfg = this.getTestBankConfig(toolId);
    if (!cfg) throw new Error("That quizzes store no longer exists.");
    if (cfg.tests.length >= MAX_TESTS_PER_BANK) {
      throw new Error(`This bank is at its limit of ${MAX_TESTS_PER_BANK} tests/quizzes.`);
    }
    const test = {
      id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: (name || "").trim() || "Untitled test",
      maxPoints: Math.max(0, Number(maxPoints) || 0),
      sourceFile: sourceFile || "",
      rows,
      scores: {},
      unmatched: [],
    };
    this._matchTestRows(test);
    cfg.tests.push(test);
    return test;
  },

  renameTest(toolId, testId, name) {
    const test = this.findTest(toolId, testId);
    if (test) test.name = (name || "").trim() || test.name;
  },

  setTestMaxPoints(toolId, testId, value) {
    const test = this.findTest(toolId, testId);
    if (test) test.maxPoints = Math.max(0, Number(value) || 0);
  },

  rematchTest(toolId, testId) {
    const test = this.findTest(toolId, testId);
    if (test) this._matchTestRows(test);
  },

  /** Removes a test/quiz, and clears it from any item that was pulling from it. */
  removeTest(toolId, testId) {
    const cfg = this.getTestBankConfig(toolId);
    if (!cfg) return;
    cfg.tests = cfg.tests.filter((t) => t.id !== testId);
    this._clearTableTestSources(toolId, testId);
    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        const selections = item.scoreSources && item.scoreSources.testSelections;
        if (selections && selections[toolId] === testId) delete selections[toolId];
      });
    });
  },

  /** One student's score on one test/quiz as a number, or null if they have none. */
  testScore(toolId, testId, studentId) {
    const test = this.findTest(toolId, testId);
    if (!test) return null;
    const raw = test.scores[studentId];
    if (raw === undefined || raw === "") return null;
    const num = Number(raw);
    return Number.isNaN(num) ? null : num;
  },

  /** Sets which test/quiz an item pulls from for a Test & Quiz Bank ("" clears it). */
  setItemTestSelection(itemId, toolId, testId) {
    const sources = this.getItemScoreSources(itemId);
    if (testId) sources.testSelections[toolId] = testId;
    else delete sources.testSelections[toolId];
  },

  /** Sets which project an item pulls from for a Presentation Calc ("" clears it). */
  setItemProjectSelection(itemId, toolId, projectId) {
    const sources = this.getItemScoreSources(itemId);
    if (projectId) sources.projectSelections[toolId] = projectId;
    else delete sources.projectSelections[toolId];
  },

  /** Attendance's contribution, in the same { earned, possible, percent } shape as categoryScore, so it can be rendered as a column alongside the other categories. Points mode uses AttendanceModule's raw points instead of possible/earned. */
  attendanceScore(studentId) {
    if (!window.AttendanceModule) return { earned: 0, possible: 0, percent: null, points: null };
    const stats = window.AttendanceModule.stats(studentId);
    return { earned: null, possible: null, percent: stats.percent, points: stats.points };
  },

  // ----- Item Score Sources -----
  // Each item can optionally draw part (or all) of its grade from
  // Scoring Tools instead of purely manual entry. item.scoreSources =
  // { manualWeight, toolWeights: { toolId: weight } }. manualWeight
  // defaults to 100 so an item behaves exactly as before until this
  // is actually configured. A tool with weight 0 (the default for
  // every tool) contributes nothing; any other weight brings it into
  // the weighted blend computed by computeItemEffectiveScore.

  /** Returns item.scoreSources, creating/normalizing it in place first. */
  getItemScoreSources(itemId) {
    const item = this.findItem(itemId);
    if (!item) return { manualWeight: 100, toolWeights: {}, testSelections: {}, projectSelections: {} };
    if (!item.scoreSources || typeof item.scoreSources !== "object") {
      item.scoreSources = {};
    }
    if (typeof item.scoreSources.manualWeight !== "number") item.scoreSources.manualWeight = 100;
    if (!item.scoreSources.toolWeights || typeof item.scoreSources.toolWeights !== "object") {
      item.scoreSources.toolWeights = {};
    }
    // Which project to pull from, for each Presentation Calc tool: { toolId: projectId }.
    if (!item.scoreSources.projectSelections || typeof item.scoreSources.projectSelections !== "object") {
      item.scoreSources.projectSelections = {};
    }
    // Which test/quiz to pull from, for each Test & Quiz Bank tool: { toolId: testId }.
    if (!item.scoreSources.testSelections || typeof item.scoreSources.testSelections !== "object") {
      item.scoreSources.testSelections = {};
    }
    return item.scoreSources;
  },

  setItemManualWeight(itemId, weight) {
    const sources = this.getItemScoreSources(itemId);
    sources.manualWeight = Math.max(0, Number(weight) || 0);
  },

  setItemToolWeight(itemId, toolId, weight) {
    const sources = this.getItemScoreSources(itemId);
    const n = Math.max(0, Number(weight) || 0);
    if (n === 0) delete sources.toolWeights[toolId];
    else sources.toolWeights[toolId] = n;
  },

  /** The current Seating Chart's group number for a student (from the live chart, not a memory bank), or null if they're unseated or at an ungrouped desk. */
  _studentGroupNumber(studentId) {
    if (!window.SeatingModule) return null;
    const seats = window.SeatingModule.seats || {};
    const key = Object.keys(seats).find((k) => seats[k] === studentId);
    if (!key) return null;
    const [r, c] = key.split("-").map(Number);
    return window.SeatingModule.getGroup(r, c) || null;
  },

  /**
   * What one Scoring Tool contributes for one student: that tracker's
   * fixed Total Score. The student's identity row is found directly —
   * by their own id in "students" mode, or by their current Seating
   * Chart group number in "groups" mode — since rows are always kept
   * in sync with the roster/seating chart (see getTableIdentityRows),
   * so there's no name-matching to go stale. Returns null if the tool
   * isn't a Progress Tracker, has no columns, the Total Score is in
   * "max" mode with no maximum set, or the student isn't seated/grouped
   * (in "groups" mode). Otherwise { raw: true, value } — the plain sum
   * in "raw" mode, or the percentage × 100 in "max" mode — used as-is
   * (so an item fed this way should have a max of 100 to line up).
   */
  _toolContributionForStudent(tool, studentId) {
    if (tool.type === "presentation") return null; // handled in computeItemEffectiveScore (needs the chosen project)
    if (tool.type !== "table") return null;
    const cfg = this.getTableConfig(tool.id);
    if (!cfg) return null;

    let rowKey;
    if (cfg.firstColumn.mode === "groups") {
      const groupNumber = this._studentGroupNumber(studentId);
      if (!groupNumber) return null;
      rowKey = String(groupNumber);
    } else {
      rowKey = studentId;
    }

    const sum = this.computeTableScoreSum(tool.id, rowKey);
    if (sum === null) return null;

    // "Out of a max" mode sends the percentage × 100 (e.g. 17 out of 20
    // → 85), which then goes through the item's Score Sources weights
    // like any other contribution. Raw mode sends the plain sum.
    return this._totalContribution(
      { totalColumn: { mode: cfg.mode === "max" ? "max" : "raw", maxPoints: this.tableMaxTotal(tool.id, rowKey) } },
      sum
    );
  },

  /**
   * The score actually used for grading one student on one item — a
   * weighted blend of the manual entry and any Scoring Tools weighted
   * above 0 in that item's Score Sources, all expressed on the item's
   * own 0-maxPoints scale (a tool's Total Score is used as-is). With
   * every tool at weight 0 (the default), this is exactly the manual
   * entry — nothing changes unless Score Sources are actually set up.
   * Returns null when nothing usable is available (same meaning as a
   * blank manual entry). The caller is responsible for handling "E"
   * (exempt) before reaching this — it isn't a Score Sources concept.
   */
  itemSourceBreakdown(studentId, item) {
    const sourcesCfg = this.getItemScoreSources(item.id);
    const sources = []; // { weight, points } — points are on the item's own 0-maxPoints scale
    const exemptBy = []; // sources that exempt this student (a Presentation Calc project whose group is exempt from every rubric)
    let exemptWeight = 0; // the percentages of those sources
    let configuredWeight = 0; // every source with a weight above 0, whether or not it has a score yet

    if (sourcesCfg.manualWeight > 0) {
      configuredWeight += sourcesCfg.manualWeight;
      const rec = this.getRecord(studentId, item.id);
      if (rec !== "" && rec !== "E") {
        sources.push({ key: "manual", label: "Manual", weight: sourcesCfg.manualWeight, points: Number(rec) });
      }
    }

    Object.entries(sourcesCfg.toolWeights).forEach(([toolId, weight]) => {
      if (!(weight > 0)) return;
      configuredWeight += weight;
      const tool = this.findTool(toolId);
      if (!tool) return;
      const label = this.toolLabel(tool);
      if (tool.type === "testbank") {
        // A Test & Quiz Bank contributes one chosen test/quiz's score. If
        // the test has a maximum, the score is scaled to this item's own
        // points; otherwise it's used as-is.
        const testId = sourcesCfg.testSelections[toolId];
        const test = testId ? this.findTest(toolId, testId) : null;
        const value = test ? this.testScore(toolId, testId, studentId) : null;
        if (value === null) return;
        const testPoints = test.maxPoints > 0 ? (value / test.maxPoints) * item.maxPoints : value;
        sources.push({ key: toolId, label, weight, points: testPoints });
        return;
      }
      if (tool.type === "presentation") {
        const projectId = sourcesCfg.projectSelections[toolId];
        const project = projectId ? this.getPresentationProject(toolId, projectId) : null;
        const entry = project && project.roster.find((e) => e.studentId === studentId);
        if (!entry || !entry.group) return;
        if (this.presentationStudentExempt(toolId, projectId, studentId)) { exemptBy.push(label); exemptWeight += weight; return; } // exempt, not 0
        const sum = this.computePresentationStudentSum(toolId, projectId, studentId);
        if (sum === null) return;
        const pPoints = this._scaleToItem(sum, this.presentationStudentTotalColumn(toolId, projectId, studentId), item);
        if (pPoints === null) return;
        sources.push({ key: toolId, label, weight, points: pPoints });
        return;
      }
      const trackerPoints = this.withTableProject(toolId, sourcesCfg.projectSelections[toolId], () => {
        if (this.trackerExempt(tool, studentId)) return "E"; // every box on their row is E
        const sum = this._trackerSumForStudent(tool, studentId);
        if (sum === null) return null;
        const cfg = this.getTableConfig(tool.id);
        return this._scaleToItem(sum, { mode: cfg.mode === "max" ? "max" : "raw", maxPoints: this.tableMaxTotal(tool.id, this._trackerRowKey(tool, studentId)) }, item);
      });
      if (trackerPoints === "E") { exemptBy.push(label); exemptWeight += weight; return; }
      if (trackerPoints === null) return;
      sources.push({ key: toolId, label, weight, points: trackerPoints });
    });

    sources.forEach((src) => {
      src.contribution = (src.points * src.weight) / 100; // points × its percentage
    });
    return { sources, configuredWeight, exemptBy, exemptWeight };
  },

  /** True when a student (or their group) is exempt in a tracker: every box on their row that is on holds "E" — or every
   *  box of one column, when columnId is given. A column filled from a quiz can't be exempt. */
  trackerExempt(tool, studentId, columnId) {
    if (tool.type !== "table") return false;
    const cfg = this.getTableConfig(tool.id), row = this._trackerRowKey(tool, studentId);
    if (!cfg || row === null) return false;
    let boxes = 0, exempt = 0;
    cfg.columns.filter((c) => !columnId || c.id === columnId).forEach((col) => {
      const subs = col.type !== "test" && cfg.subRows.length ? cfg.subRows.map((x) => x.id) : [undefined];
      subs.forEach((sub) => {
        if (!this.isTableCellOn(tool.id, row, col.id, sub)) return;
        boxes++;
        if (col.type !== "test" && this.isTableCellExempt(tool.id, row, col.id, sub)) exempt++;
      });
    });
    return boxes > 0 && boxes === exempt;
  },

  /** True if the student is exempt from this item: "E" typed in Main Scores, or a source that exempts them (e.g. their
   *  presentation group exempt from every rubric) while no other source has a score. Exempt items are left out of
   *  the Total Score, the category scores and Raw Points (score and maximum). */
  isItemExempt(studentId, item) {
    if (this.getRecord(studentId, item.id) === "E") return true;
    const b = this.itemSourceBreakdown(studentId, item);
    return b.exemptBy.length > 0 && b.sources.length === 0;
  },

  /** The composite score for one student on one item: every source's points × its percentage, added together. Percentages are NOT capped — two sources at 100% give 200% of the score. Null when no source has a score yet. */
  computeItemEffectiveScore(studentId, item) {
    const { sources, configuredWeight, exemptWeight } = this.itemSourceBreakdown(studentId, item);
    if (sources.length === 0) return null;
    const sum = sources.reduce((t, src) => t + src.contribution, 0);
    // exempt from one of the item's sources: its percentage is shared among the others, so it doesn't count as 0
    return exemptWeight > 0 && configuredWeight > exemptWeight ? (sum * configuredWeight) / (configuredWeight - exemptWeight) : sum;
  },

  /** A scoring tool's total, rescaled to the item: sum ÷ tool maximum × item maximum (so a perfect tool score = the item's full points). A tool with no maximum set (plain "raw" mode) is used as-is. Returns null if "max" mode has no maximum yet. */
  _scaleToItem(sum, totalCfg, item) {
    const max = Number(totalCfg && totalCfg.maxPoints) || 0;
    if (totalCfg && totalCfg.mode === "max") {
      if (!(max > 0)) return null;
      return (sum / max) * item.maxPoints;
    }
    return sum;
  },

  /** The tracker row a student's score lives on: their own id ("students" mode) or their group number as a string ("groups" mode); null if they have none. */
  _trackerRowKey(tool, studentId) {
    const cfg = this.getTableConfig(tool.id);
    if (!cfg) return null;
    if (cfg.firstColumn.mode === "groups") {
      const groupNumber = this._studentGroupNumber(studentId);
      return groupNumber ? String(groupNumber) : null;
    }
    return studentId;
  },

  /** A Progress Tracker's Total Score for one student (or their group), or null if unavailable. */
  _trackerSumForStudent(tool, studentId) {
    if (tool.type !== "table") return null;
    const rowKey = this._trackerRowKey(tool, studentId);
    if (rowKey === null) return null;
    return this.computeTableScoreSum(tool.id, rowKey);
  },

  // ----- Scores -----

  /** { earned, possible, percent } for one student in one category. Exempt items are excluded from both earned and possible; everything else runs through computeItemEffectiveScore, so a blended Score Sources result feeds in exactly like a plain manual entry would. */
  categoryScore(studentId, categoryId) {
    const category = this.findCategory(categoryId);
    if (!category) return { earned: 0, possible: 0, percent: null };

    let earned = 0;
    let possible = 0;
    category.items.forEach((item) => {
      if (this.isItemExempt(studentId, item)) return;
      const effective = this.computeItemEffectiveScore(studentId, item);
      if (effective === null) return;
      earned += effective;
      possible += item.maxPoints;
    });

    return { earned, possible, percent: possible > 0 ? Math.round((earned / possible) * 100) : null };
  },

  /** Raw Points: accumulated points earned / the maximum possible. Possible = the max points of EVERY non-exempt item in every category (Scoring Settings) plus Attendance's possible points; earned = what the student has so far (blended Score Sources included) plus Attendance's earned points. */
  rawPointsSummary(studentId) {
    const r2 = (n) => Math.round(n * 100) / 100;
    let itemsEarned = 0;
    let itemsPossible = 0;
    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        if (this.isItemExempt(studentId, item)) return;
        itemsPossible += Number(item.maxPoints) || 0;
        const effective = this.computeItemEffectiveScore(studentId, item);
        if (effective !== null) itemsEarned += effective;
      });
    });
    const att = window.AttendanceModule ? window.AttendanceModule.rawPoints(studentId) : { earned: 0, possible: 0 };
    const earned = r2(itemsEarned + att.earned);
    const possible = r2(itemsPossible + att.possible);
    return {
      earned,
      possible,
      percent: possible > 0 ? (earned / possible) * 100 : null,
      items: { earned: r2(itemsEarned), possible: r2(itemsPossible) },
      attendance: att,
    };
  },

  /** Earned raw points (items + Attendance). */
  totalRawPoints(studentId) {
    return this.rawPointsSummary(studentId).earned;
  },

  /** The weighted average percent (0-100) across categories plus Attendance, normalized by the sum of weights actually entered — "how well are they doing, relative to what's been weighted so far." Used for the secondary percentage shown under Total Score/Attendance, and by Student Consultation's own Percent mode. */
  weightedPercent(studentId) {
    let weightedSum = 0;
    let weightTotal = 0;

    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        const weight = Number(item.weight) || 0;
        if (weight <= 0 || !(item.maxPoints > 0)) return;
        if (this.isItemExempt(studentId, item)) return;
        const effective = this.computeItemEffectiveScore(studentId, item);
        if (effective === null) return; // nothing recorded yet — excluded, not zeroed
        weightedSum += (effective / item.maxPoints) * 100 * weight;
        weightTotal += weight;
      });
    });

    const attendanceWeight = this.weights.attendance || 0;
    if (attendanceWeight > 0 && window.AttendanceModule) {
      const attendancePercent = window.AttendanceModule.stats(studentId).percent;
      if (attendancePercent !== null) {
        weightedSum += attendancePercent * attendanceWeight;
        weightTotal += attendanceWeight;
      }
    }

    return weightTotal > 0 ? weightedSum / weightTotal : null;
  },

  /**
   * The actual Total Score, in points: each item's score (as a 0-1
   * fraction of its max) times the item's own weight, summed with
   * Attendance's the same way — NOT normalized by the sum of weights, unlike
   * weightedPercent. So with weights set to sum to 100 (the Scoring
   * Settings weight-total box turns green there), a perfect score in
   * everything gives exactly 100 points. A category or Attendance
   * with nothing recorded yet is skipped (contributes nothing, same
   * as elsewhere) rather than counted as zero, so a partially-graded
   * student shows a partial total rather than being penalized for
   * ungraded work. An item the student is EXEMPT from is taken out of
   * their pool: its weight is shared among everything else in
   * proportion, so being exempt never costs points (it would otherwise
   * count the same as a 0). Returns null only if nothing anywhere has
   * been graded yet.
   */
  totalPoints(studentId) {
    let total = 0;
    let any = false;
    let pool = 0; // every weight
    let exemptPool = 0; // the weights of the items they're exempt from

    this.categories.forEach((category) => {
      category.items.forEach((item) => {
        const weight = Number(item.weight) || 0;
        if (weight <= 0 || !(item.maxPoints > 0)) return;
        pool += weight;
        if (this.isItemExempt(studentId, item)) { exemptPool += weight; return; }
        const effective = this.computeItemEffectiveScore(studentId, item);
        if (effective === null) return;
        total += (effective / item.maxPoints) * weight; // item score as a fraction × the item's weight
        any = true;
      });
    });

    const attendanceWeight = this.weights.attendance || 0;
    if (attendanceWeight > 0 && window.AttendanceModule) {
      pool += attendanceWeight;
      const attendancePercent = window.AttendanceModule.stats(studentId).percent;
      if (attendancePercent !== null) {
        total += (attendancePercent / 100) * attendanceWeight;
        any = true;
      }
    }

    if (exemptPool > 0 && pool > exemptPool) total = (total * pool) / (pool - exemptPool);
    return any ? Math.round(total * 10) / 10 : null;
  },
};

window.ScoringModule = ScoringModule;
