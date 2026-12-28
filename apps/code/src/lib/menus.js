/*
 * The top bar's menus: which commands each shows ("-" starts a new group). The command registry holds titles and keys.
 */
export const MENUS = [
  {label: "File", squares: 2, ids: [
    "file.newFile", "file.newFolder", "file.newProject", "-",
    "file.openFolder", "file.addFiles", "file.importZip", "-",
    "file.save", "file.saveAll", "file.saveToComputer", "file.exportZip", "file.revert", "-",
    "file.closeTab", "file.closeAll",
  ]},
  {label: "Edit", squares: 2, ids: [
    "edit.undo", "edit.redo", "-",
    "edit.find", "edit.replace", "edit.findInFiles", "-",
    "edit.selectAll", "edit.comment", "edit.format", "-",
    "edit.moveUp", "edit.moveDown", "edit.duplicateLine", "edit.cursorAbove", "edit.cursorBelow", "edit.selectOccurrences", "-",
    "edit.foldAll", "edit.unfoldAll",
  ]},
  {label: "View", squares: 2, ids: [
    "view.palette", "view.quickOpen", "-",
    "view.explorer", "view.search", "view.changes", "view.demos", "-",
    "view.sidebar", "view.panel", "view.terminal", "view.problems", "view.output", "-",
    "view.splitEditor", "view.zen", "view.minimap", "view.wordWrap", "view.whitespace", "view.stickyScroll", "-",
    "view.markdownPreview", "view.livePreview", "-",
    "view.zoomIn", "view.zoomOut", "view.zoomReset", "view.themeMode",
  ]},
  {label: "Go", squares: 2, ids: [
    "view.quickOpen", "go.line", "go.symbol", "-",
    "go.definition", "go.references", "go.rename", "-",
    "go.nextTab", "go.previousTab", "view.focusNextGroup",
  ]},
  {label: "Run", squares: 2, ids: [
    "run.file", "run.stop", "-",
    "run.terminal", "run.clearTerminal", "run.clearOutput", "-",
    "diff.saved", "diff.with",
  ]},
];

/** Pure function. The squares wide the menus are: wide enough for the longest title, its shortcut and the check column. */
export const MENU_SQUARES = 9;
