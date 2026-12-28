/**
 * The catalog: every command by id with its name, menu, icon and shortcut, written once. The menus (registry.js menus()),
 * the command palette and the shortcut bar (app-commands.js) are all built from it, so a name, a key and a menu row never
 * disagree. Shortcut tokens follow the kit's registry: Mod is Ctrl (Cmd on a Mac).
 */
import {keyLabel} from "../aviary/javascript/commands.js";

/**
 * Pure function. One catalog entry.
 *
 * @param {string} id - what runCommand() takes
 * @param {string} label - the menu and palette name
 * @param {string} menu - the bar menu it sits in ("file", "edit", "insert", "format", "data", "view"), or "" for the palette only
 * @param {string} icon - an mdi icon name
 * @param {object} [more]
 * @param {string[]} [more.keys] - its shortcut, e.g. ["Mod", "Shift", "S"]
 * @param {string[][]} [more.aliases] - other shortcuts that do the same
 * @param {string} [more.section] - a heading that starts a new group of rows in its menu
 * @param {string} [more.group] - the palette group; default is the menu's name
 * @param {boolean} [more.own] - the registry dispatches the key; otherwise the grid's key handler (keys.js) does
 * @param {string} [more.bar] - the word the shortcut bar shows for it, when it applies; none: not in the bar
 * @param {string} [more.needs] - what must be true for it: "undo", "redo", "filter" (a filter is on), "freeze" (panes are frozen)
 * @param {string} [more.title] - a key of TITLES: the menu name of a command whose name depends on the state (a toggle)
 * @returns {object}
 *
 * @example cmd("save", "Save", "file", "mdi:content-save-outline", {keys: ["Mod", "S"], own: true}) // {id: "save", label: "Save", menu: "file", ...}
 */
const cmd = (id, label, menu, icon, more = {}) => ({id, label, menu, icon, group: more.group ?? (menu ? menu[0].toUpperCase() + menu.slice(1) : "Format"), ...more});

export const CATALOG = [
  cmd("new", "New", "file", "mdi:file-plus-outline"),
  cmd("open", "Open…", "file", "mdi:folder-open-outline", {keys: ["Mod", "O"], own: true}),
  cmd("save", "Save", "file", "mdi:content-save-outline", {keys: ["Mod", "S"], own: true, bar: "Save"}),
  cmd("saveAs", "Save as…", "file", "mdi:content-save-edit-outline", {keys: ["Mod", "Shift", "S"], own: true}),
  cmd("exportXlsx", "Workbook as XLSX", "file", "mdi:file-excel-outline", {section: "Export"}),
  cmd("exportCsv", "This sheet as CSV", "file", "mdi:file-delimited-outline"),

  cmd("undo", "Undo", "edit", "mdi:undo", {keys: ["Mod", "Z"], needs: "undo", title: "undo", bar: "Undo"}),
  cmd("redo", "Redo", "edit", "mdi:redo", {keys: ["Mod", "Y"], aliases: [["Mod", "Shift", "Z"]], needs: "redo", title: "redo"}),
  cmd("cut", "Cut", "edit", "mdi:content-cut", {keys: ["Mod", "X"], section: "Clipboard"}),
  cmd("copy", "Copy", "edit", "mdi:content-copy", {keys: ["Mod", "C"], bar: "Copy"}),
  cmd("paste", "Paste", "edit", "mdi:content-paste", {keys: ["Mod", "V"], bar: "Paste"}),
  cmd("pasteValues", "Paste values", "edit", "mdi:numeric", {keys: ["Mod", "Shift", "V"]}),
  cmd("pasteFormats", "Paste formats", "edit", "mdi:format-paint"),
  cmd("pasteTranspose", "Paste transposed", "edit", "mdi:swap-horizontal"),
  cmd("clearContents", "Clear contents", "edit", "mdi:eraser", {keys: ["Delete"], section: "Cells", bar: "Clear"}),
  cmd("clearFormats", "Clear formats", "edit", "mdi:format-clear"),
  cmd("fillDown", "Fill down", "edit", "mdi:arrow-collapse-down", {keys: ["Mod", "D"]}),
  cmd("fillRight", "Fill right", "edit", "mdi:arrow-collapse-right", {keys: ["Mod", "R"]}),
  cmd("find", "Find…", "edit", "mdi:magnify", {keys: ["Mod", "F"], section: "Find", bar: "Find"}),
  cmd("replace", "Replace…", "edit", "mdi:find-replace", {keys: ["Mod", "H"]}),
  cmd("selectAll", "Select all", "edit", "mdi:select-all", {keys: ["Mod", "A"]}),

  cmd("insertRow", "Row above", "insert", "mdi:table-row-plus-before"),
  cmd("insertCol", "Column left", "insert", "mdi:table-column-plus-before"),
  cmd("deleteRow", "Delete rows", "insert", "mdi:table-row-remove"),
  cmd("deleteCol", "Delete columns", "insert", "mdi:table-column-remove"),
  cmd("chart", "Chart…", "insert", "mdi:chart-box-outline", {section: "Objects"}),
  cmd("function", "Function…", "insert", "mdi:function-variant", {keys: ["Shift", "F3"]}),
  cmd("newSheet", "New sheet", "insert", "mdi:tab-plus"),
  cmd("insertDate", "Date", "insert", "mdi:calendar-today", {keys: ["Mod", ";"], section: "Today"}),
  cmd("insertTime", "Time", "insert", "mdi:clock-outline", {keys: ["Mod", "Shift", ";"]}),

  cmd("numberFormat", "Number format…", "format", "mdi:numeric", {keys: ["Mod", "1"]}),
  cmd("conditional", "Conditional formatting…", "format", "mdi:palette-swatch-outline"),
  cmd("mergeCenter", "Merge and centre", "format", "mdi:table-merge-cells", {section: "Cells"}),
  cmd("mergeAcross", "Merge across", "format", "mdi:table-merge-cells"),
  cmd("mergeAll", "Merge cells", "format", "mdi:table-merge-cells"),
  cmd("unmerge", "Unmerge", "format", "mdi:table-split-cell"),
  cmd("wrap", "Wrap text", "format", "mdi:wrap"),
  cmd("clearFormats", "Clear formats", "format", "mdi:format-clear", {palette: false}),
  cmd("rowHeight", "Row height…", "format", "mdi:table-row-height", {section: "Rows and columns"}),
  cmd("colWidth", "Column width…", "format", "mdi:table-column-width"),
  cmd("autofitCol", "Autofit column", "format", "mdi:arrow-expand-horizontal"),
  cmd("autofitRow", "Autofit row", "format", "mdi:arrow-expand-vertical"),
  cmd("hideRow", "Hide rows", "format", "mdi:eye-off-outline"),
  cmd("hideCol", "Hide columns", "format", "mdi:eye-off-outline"),
  cmd("unhideRow", "Unhide rows", "format", "mdi:eye-outline"),
  cmd("unhideCol", "Unhide columns", "format", "mdi:eye-outline"),

  cmd("sortAsc", "Sort A to Z", "data", "mdi:sort-ascending"),
  cmd("sortDesc", "Sort Z to A", "data", "mdi:sort-descending"),
  cmd("sortCustom", "Sort…", "data", "mdi:sort"),
  cmd("filter", "Filter", "data", "mdi:filter-outline", {keys: ["Mod", "Shift", "L"], section: "Filter", title: "filter"}),
  cmd("clearFilter", "Show all rows", "data", "mdi:filter-off-outline", {needs: "filter"}),
  cmd("validation", "Data validation…", "data", "mdi:form-dropdown", {section: "Tools"}),
  cmd("removeDuplicates", "Remove duplicates", "data", "mdi:table-row-remove"),

  cmd("freezeTop", "Freeze top row", "view", "mdi:table-row-height"),
  cmd("freezeLeft", "Freeze first column", "view", "mdi:table-column-width"),
  cmd("freezeBoth", "Freeze at selection", "view", "mdi:table-large"),
  cmd("unfreeze", "Unfreeze", "view", "mdi:table-large-remove", {needs: "freeze"}),
  cmd("gridlines", "Gridlines", "view", "mdi:grid", {section: "Show", title: "gridlines"}),
  cmd("formulas", "Show formulas", "view", "mdi:function", {keys: ["Mod", "`"], title: "formulas"}),
  cmd("zoomIn", "Zoom in", "view", "mdi:magnify-plus-outline", {keys: ["Mod", "="], section: "Zoom"}),
  cmd("zoomOut", "Zoom out", "view", "mdi:magnify-minus-outline", {keys: ["Mod", "-"]}),
  cmd("zoomReset", "Zoom 100%", "view", "mdi:magnify", {keys: ["Mod", "0"]}),
  cmd("help", "Keyboard shortcuts", "view", "mdi:keyboard-outline", {keys: ["F1"], section: "Help"}),

  // Palette only: what the bars do with a button and the keyboard does with a key.
  cmd("bold", "Bold", "", "mdi:format-bold", {keys: ["Mod", "B"], group: "Format"}),
  cmd("italic", "Italic", "", "mdi:format-italic", {keys: ["Mod", "I"], group: "Format"}),
  cmd("underline", "Underline", "", "mdi:format-underline", {keys: ["Mod", "U"], group: "Format"}),
  cmd("strike", "Strikethrough", "", "mdi:format-strikethrough", {keys: ["Mod", "5"], group: "Format"}),
  cmd("alignLeft", "Align left", "", "mdi:format-align-left", {group: "Format"}),
  cmd("alignCenter", "Align centre", "", "mdi:format-align-center", {group: "Format"}),
  cmd("alignRight", "Align right", "", "mdi:format-align-right", {group: "Format"}),
  cmd("indentMore", "Indent more", "", "mdi:format-indent-increase", {group: "Format"}),
  cmd("indentLess", "Indent less", "", "mdi:format-indent-decrease", {group: "Format"}),
  cmd("currency", "Currency format", "", "mdi:currency-usd", {group: "Format"}),
  cmd("percent", "Percent format", "", "mdi:percent", {group: "Format"}),
  cmd("comma", "Thousands format", "", "mdi:comma", {group: "Format"}),
  cmd("decimalsMore", "More decimals", "", "mdi:decimal-increase", {group: "Format"}),
  cmd("decimalsLess", "Fewer decimals", "", "mdi:decimal-decrease", {group: "Format"}),
  cmd("editCell", "Edit cell", "", "mdi:pencil-outline", {keys: ["F2"], group: "Edit", bar: "Edit cell"}),
  cmd("selectColumn", "Select column", "", "mdi:table-column", {keys: ["Mod", "Space"], group: "Edit"}),
  cmd("selectRow", "Select row", "", "mdi:table-row", {keys: ["Shift", "Space"], group: "Edit"}),
];

/**
 * Query. The shortcut as menu text, as the kit prints a key cap row.
 *
 * @param {string[]|undefined} keys
 * @returns {string}
 *
 * @example shortcutText(["Mod", "Shift", "S"], false) // "Ctrl+Shift+S"
 * @example shortcutText(["F1"]) // "F1"
 * @example shortcutText(undefined) // ""
 */
export const shortcutText = (keys, mac) => (keys ?? []).map(key => keyLabel(key, mac)).join("+");

/**
 * Pure function. The shortcuts that need no command because they are plain navigation: shown in the shortcut bar, by
 * what the user is doing. Each is {id, label, keys, when}, where `when` reads the bar's context
 * ({editing, range, chart, find}).
 */
export const HINTS = [
  {id: "hint-edit-enter", label: "Accept", keys: ["Enter"], when: c => c.editing},
  {id: "hint-edit-tab", label: "Accept, move right", keys: ["Tab"], when: c => c.editing},
  {id: "hint-edit-escape", label: "Cancel", keys: ["Escape"], when: c => c.editing},
  {id: "hint-edit-f2", label: "Point or edit", keys: ["F2"], when: c => c.editing},
  {id: "hint-edit-f4", label: "Cycle $ signs", keys: ["F4"], when: c => c.editing},
  {id: "hint-edit-newline", label: "New line", keys: ["Alt", "Enter"], when: c => c.editing},
  {id: "hint-find-next", label: "Next match", keys: ["Enter"], when: c => c.find && !c.editing},
  {id: "hint-find-previous", label: "Previous match", keys: ["Shift", "Enter"], when: c => c.find && !c.editing},
  {id: "hint-find-close", label: "Close find", keys: ["Escape"], when: c => c.find && !c.editing},
  {id: "hint-chart-move", label: "Move chart", keys: ["Drag"], when: c => c.chart && !c.editing},
  {id: "hint-chart-delete", label: "Remove chart", keys: ["Delete"], when: c => c.chart && !c.editing},
  {id: "hint-chart-escape", label: "Deselect", keys: ["Escape"], when: c => c.chart && !c.editing},
  {id: "hint-move-enter", label: "Move down", keys: ["Enter"], when: c => !c.editing && !c.chart && !c.find && !c.range},
  {id: "hint-range-enter", label: "Next cell in selection", keys: ["Enter"], when: c => !c.editing && !c.chart && !c.find && c.range},
  {id: "hint-move-tab", label: "Move right", keys: ["Tab"], when: c => !c.editing && !c.chart && !c.range},
  {id: "hint-jump", label: "Jump to edge", keys: ["Mod", "ArrowDown"], when: c => !c.editing && !c.chart},
  {id: "hint-extend", label: "Extend selection", keys: ["Shift", "ArrowDown"], when: c => !c.editing && !c.chart && !c.range},
  {id: "hint-select-drag", label: "Select cells", keys: ["Drag"], when: c => !c.editing && !c.chart && !c.range},
  {id: "hint-fill-drag", label: "Fill with the handle", keys: ["Drag"], when: c => !c.editing && !c.chart && c.range},
];

/**
 * What a command needs before it can run; a key of CATALOG's `needs`. Each reads the controller.
 *
 * @example NEEDS.undo(app) // true once something can be undone
 */
export const NEEDS = {
  undo: app => app.wb.canUndo,
  redo: app => app.wb.canRedo,
  filter: app => !!app.sheet.filter,
  freeze: app => !!(app.sheet.freeze.rows || app.sheet.freeze.cols),
};

/**
 * Menu names that change with the state: Undo names the step it would undo, a toggle says what it would do.
 *
 * @example TITLES.gridlines(app) // "Hide gridlines" while they show
 */
export const TITLES = {
  undo: app => (app.wb.canUndo ? `Undo ${app.wb.undoLabel.toLowerCase()}` : "Undo"),
  redo: app => (app.wb.canRedo ? `Redo ${app.wb.redoLabel.toLowerCase()}` : "Redo"),
  filter: app => (app.sheet.filter ? "Remove filter" : "Filter"),
  gridlines: app => (app.sheet.gridlines ? "Hide gridlines" : "Show gridlines"),
  formulas: app => (app.wb.showFormulas ? "Show values" : "Show formulas"),
};

/**
 * Query. The rows of one bar menu, with headings where a section starts.
 *
 * @param {object} app - the Controller (undo availability and toggles decide names and disabled rows)
 * @param {string} menu - "file", "edit", "insert", "format", "data" or "view"
 * @returns {Array<{value: string, label: string, icon?: string, hint?: string, disabled?: boolean, heading?: boolean}>}
 *
 * @example menuRows(app, "file")[0] // {value: "new", label: "New", icon: "mdi:file-plus-outline", hint: "", disabled: false}
 */
export function menuRows(app, menu) {
  return CATALOG.filter(c => c.menu === menu).flatMap(c => [
    ...(c.section ? [{value: `heading:${c.section}`, label: c.section, heading: true, disabled: true}] : []),
    {value: c.id, label: TITLES[c.title]?.(app) ?? c.label, icon: c.icon, hint: shortcutText(c.keys), disabled: c.needs ? !NEEDS[c.needs](app) : false},
  ]);
}
