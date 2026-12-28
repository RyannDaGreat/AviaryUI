/*
 * Every command of the app: what the menus, the command palette and the keyboard run. `defineCommands()` registers them
 * once at start-up; menus.js says which ones each menu shows.
 */
import {tick} from "svelte";
import {register, runCommand} from "./commands.svelte.js";
import {layout, activeTab, activeGroup, openTab, splitEditor, closeGroup, focusGroupAt} from "./layout.svelte.js";
import {workspace, vfs, newWorkspace, openFolder, pickAndImportZip, exportZip, openDemo, resetDemo, reconnectFolder, persistNow, importFiles} from "./workspace.svelte.js";
import {pickFiles} from "./disk.js";
import {save, saveAll, revert, snapshotWithBuffers, dirty, currentText} from "./editor/buffers.svelte.js";
import {runEditorAction, activeEditor} from "./editor/editors.js";
import {settings, zoomEditor} from "./settings.svelte.js";
import {theme, FAMILIES} from "./theme.svelte.js";
import {ui, refs, openPalette, clearOutput, search} from "./ui.svelte.js";
import {startNew, targetDir, duplicatePath, deletePath, downloadPath, saveActive, closeTabAsk, reveal} from "./file-ops.js";
import {fileRole} from "./editor/languages.js";
import {attempt, notify} from "./notify.svelte.js";
import {DEMOS} from "../demos/index.js";
import {saveToComputer} from "./disk.js";
import {basename} from "./paths.js";

/** Whether this is Linux: Monaco binds multi-cursor and duplicate-line to other keys there (Ctrl+Alt+Arrow belongs to the desktop). */
const onLinux = typeof navigator !== "undefined" && /Linux/.test(navigator.platform);

const SIDEBAR_VIEWS = {explorer: "Explorer", search: "Search", changes: "Changes", demos: "Demos"};

/** Query. The focused tab's path ("" when none). */
const activePath = () => activeTab()?.path ?? "";
/** Query. Whether the focused tab is a text file tab. */
const onFile = () => activeTab()?.kind === "file" && vfs.isFile(activePath());
/** Query. Whether the focused tab is a text editor Monaco shows. */
const onText = () => onFile() && vfs.isText(activePath());

/** Command. Show a sidebar view; pressing the shortcut of the view already shown hides the sidebar. */
export function showSidebar(view) {
  if (layout.sidebar.visible && layout.sidebar.view === view) { layout.sidebar.visible = false; return; }
  Object.assign(layout.sidebar, {visible: true, view});
}

/** Command. Show a panel view (terminal, problems, output). */
export function showPanel(view) {
  Object.assign(layout.panel, {visible: true, view});
}

/** Command. Run a program or file in the terminal as typed text, once the terminal is on screen. */
export async function runInTerminal(commandLine) {
  showPanel("terminal");
  await tick();
  if (!refs.terminal) throw new Error("The terminal is not ready yet");
  refs.terminal.run(commandLine);
}

/** Pure function. A path as a shell word relative to the workspace root, quoted when it has spaces.
 * @example shellPath("/src/main.py") // "src/main.py"
 * @example shellPath("/my notes/a b.js") // "\"my notes/a b.js\"" */
export function shellPath(path) {
  const relative = path.slice(1);
  return /[\s"'$&;|<>*?()\\]/.test(relative) ? `"${relative.replace(/(["\\$])/g, "\\$1")}"` : relative;
}

/** Command. Run the focused file: code in the terminal, an HTML page in the live preview, Markdown in its preview. */
async function runActive() {
  const path = activePath();
  if (!path) throw new Error("Open a file to run");
  const role = fileRole(path);
  if (role === "html") return openTab({kind: "preview", path}, {group: "side"});
  if (role === "markdown") return openTab({kind: "markdown", path}, {group: "side"});
  if (role !== "run") throw new Error(`Penguin Code can run .js .ts .jsx .tsx .py files, HTML pages and Markdown (not ${basename(path)})`);
  saveAll();
  await runInTerminal(`run ${shellPath(path)}`);
}

/** Command. Open the live preview: the focused page, else the workspace's index.html, else its first page. */
function openLivePreview() {
  const html = vfs.files().filter(path => /\.html?$/i.test(path));
  const path = fileRole(activePath()) === "html" ? activePath() : html.find(page => page === "/index.html") ?? html[0];
  if (!path) throw new Error("This project has no HTML page to preview");
  openTab({kind: "preview", path}, {group: "side"});
}

/** Command. Open the Markdown preview of the focused file (or the workspace README). */
function openMarkdownPreview() {
  const path = fileRole(activePath()) === "markdown" ? activePath() : vfs.files().find(file => /^\/readme\.md$/i.test(file));
  if (!path) throw new Error("Open a Markdown file to preview it");
  openTab({kind: "markdown", path}, {group: "side"});
}

/** Command. Ask for files on the computer and copy them into the selected folder. */
async function addFilesFromComputer() {
  const list = await pickFiles();
  if (!list.length) return;
  const paths = await importFiles(list, targetDir());
  if (paths.length) reveal(paths[0]);
  notify(`Added ${paths.length} ${paths.length === 1 ? "file" : "files"}`);
}

/** Command. Save the focused file under a name on the computer (the browser's save dialog or a download). */
async function saveToDisk() {
  const path = activePath();
  if (!onFile()) throw new Error("Open a file to save it to your computer");
  const how = await saveToComputer(basename(path), vfs.isText(path) ? currentText(path) : vfs.raw(path));
  notify(how === "download" ? `Downloaded ${basename(path)}` : `Saved ${how}`);
}

/** Command. Switch to the next or previous tab of the focused group (wraps round). */
function stepTab(delta) {
  const group = activeGroup();
  if (!group.tabs.length) return;
  const at = group.tabs.findIndex(tab => tab.id === group.active);
  group.active = group.tabs[(at + delta + group.tabs.length) % group.tabs.length].id;
}

/** Command. Focus the next editor group. */
function stepGroup(delta) {
  const at = layout.groups.findIndex(group => group.id === layout.activeGroup);
  focusGroupAt((at + delta + layout.groups.length) % layout.groups.length);
}

/** Command. Run an editor action by id; says so when no text editor has focus. */
const editorAction = actionId => () => { if (!runEditorAction(actionId)) throw new Error("Open a text file first"); };

/** Command. Register every command. Call once. */
export function defineCommands() {
  const toggle = key => () => { settings[key] = !settings[key]; };
  const fail = fn => async () => { await attempt("", fn); };

  register([
    // File
    {id: "file.newFile", title: "New File", category: "File", keys: ["Ctrl+Alt+N"], run: () => startNew("file")},
    {id: "file.newFolder", title: "New Folder", category: "File", run: () => startNew("folder")},
    {id: "file.newProject", title: "New Project", category: "File", run: fail(() => newWorkspace())},
    {id: "file.openFolder", title: "Open Folder…", category: "File", keys: ["Ctrl+O"], run: fail(openFolder)},
    {id: "file.addFiles", title: "Add Files from Computer…", category: "File", run: fail(addFilesFromComputer)},
    {id: "file.importZip", title: "Import Zip…", category: "File", run: fail(pickAndImportZip)},
    {id: "file.save", title: "Save", category: "File", keys: ["Ctrl+S"], enabled: onFile, run: saveActive},
    {id: "file.saveAll", title: "Save All", category: "File", keys: ["Ctrl+Alt+S"], run: () => { const count = saveAll(); notify(count ? `Saved ${count} ${count === 1 ? "file" : "files"}` : "Nothing to save"); }},
    {id: "file.saveToComputer", title: "Save File to Computer…", category: "File", keys: ["Ctrl+Shift+S"], enabled: onFile, run: fail(saveToDisk)},
    {id: "file.exportZip", title: "Export Project as Zip…", category: "File", run: fail(() => exportZip(snapshotWithBuffers()))},
    {id: "file.revert", title: "Revert File", category: "File", enabled: () => onFile() && Boolean(dirty[activePath()]), run: () => revert(activePath())},
    {id: "file.closeTab", title: "Close Tab", category: "File", keys: ["Ctrl+W", "Alt+W"], enabled: () => Boolean(activeTab()), run: () => closeTabAsk(layout.activeGroup, activeGroup().active)},
    {id: "file.closeGroup", title: "Close Editor Group", category: "File", enabled: () => layout.groups.length > 1, run: () => closeGroup(layout.activeGroup)},
    {id: "file.closeAll", title: "Close All Tabs", category: "File", run: () => { for (const group of [...layout.groups]) closeGroup(group.id); }},
    {id: "file.rename", title: "Rename…", category: "File", keys: ["F2"], enabled: () => Boolean(ui.selected) && ui.selected !== "/", run: () => { Object.assign(layout.sidebar, {visible: true, view: "explorer"}); ui.renaming = ui.selected; }},
    {id: "file.duplicate", title: "Duplicate", category: "File", enabled: () => Boolean(ui.selected), run: () => duplicatePath(ui.selected)},
    {id: "file.delete", title: "Delete…", category: "File", enabled: () => Boolean(ui.selected) && ui.selected !== "/", run: fail(() => deletePath(ui.selected))},
    {id: "file.download", title: "Download Selected", category: "File", enabled: () => Boolean(ui.selected), run: fail(() => downloadPath(ui.selected))},
    {id: "file.reconnect", title: "Reconnect Folder", category: "File", enabled: () => workspace.kind === "disk" && !workspace.connected, run: fail(reconnectFolder)},

    // Edit (Monaco handles these keys itself; `hint` only shows them in the menu)
    {id: "edit.undo", title: "Undo", category: "Edit", hint: "Ctrl+Z", enabled: onText, run: editorAction("undo")},
    {id: "edit.redo", title: "Redo", category: "Edit", hint: "Ctrl+Y", enabled: onText, run: editorAction("redo")},
    {id: "edit.cut", title: "Cut", category: "Edit", hint: "Ctrl+X", enabled: onText, run: editorAction("editor.action.clipboardCutAction")},
    {id: "edit.copy", title: "Copy", category: "Edit", hint: "Ctrl+C", enabled: onText, run: editorAction("editor.action.clipboardCopyAction")},
    {id: "edit.find", title: "Find", category: "Edit", hint: "Ctrl+F", enabled: onText, run: editorAction("actions.find")},
    {id: "edit.replace", title: "Replace", category: "Edit", hint: "Ctrl+H", enabled: onText, run: editorAction("editor.action.startFindReplace")},
    {id: "edit.findInFiles", title: "Find in Files", category: "Edit", keys: ["Ctrl+Shift+F"], run: () => { Object.assign(layout.sidebar, {visible: true, view: "search"}); search.focus++; }},
    {id: "edit.selectAll", title: "Select All", category: "Edit", hint: "Ctrl+A", enabled: onText, run: editorAction("editor.action.selectAll")},
    {id: "edit.comment", title: "Toggle Line Comment", category: "Edit", hint: "Ctrl+/", enabled: onText, run: editorAction("editor.action.commentLine")},
    {id: "edit.format", title: "Format Document", category: "Edit", hint: "Shift+Alt+F", enabled: onText, run: editorAction("editor.action.formatDocument")},
    {id: "edit.moveUp", title: "Move Line Up", category: "Edit", hint: "Alt+Up", enabled: onText, run: editorAction("editor.action.moveLinesUpAction")},
    {id: "edit.moveDown", title: "Move Line Down", category: "Edit", hint: "Alt+Down", enabled: onText, run: editorAction("editor.action.moveLinesDownAction")},
    {id: "edit.duplicateLine", title: "Duplicate Line", category: "Edit", hint: onLinux ? "Ctrl+Shift+Alt+Down" : "Shift+Alt+Down", enabled: onText, run: editorAction("editor.action.copyLinesDownAction")},
    {id: "edit.cursorAbove", title: "Add Cursor Above", category: "Edit", hint: onLinux ? "Shift+Alt+Up" : "Ctrl+Alt+Up", enabled: onText, run: editorAction("editor.action.insertCursorAbove")},
    {id: "edit.cursorBelow", title: "Add Cursor Below", category: "Edit", hint: onLinux ? "Shift+Alt+Down" : "Ctrl+Alt+Down", enabled: onText, run: editorAction("editor.action.insertCursorBelow")},
    {id: "edit.selectOccurrences", title: "Select All Occurrences", category: "Edit", hint: "Ctrl+Shift+L", enabled: onText, run: editorAction("editor.action.selectHighlights")},
    {id: "edit.foldAll", title: "Fold All", category: "Edit", enabled: onText, run: editorAction("editor.foldAll")},
    {id: "edit.unfoldAll", title: "Unfold All", category: "Edit", enabled: onText, run: editorAction("editor.unfoldAll")},

    // View
    {id: "view.palette", title: "Command Palette…", category: "View", keys: ["Ctrl+Shift+P", "F1"], run: () => openPalette(">")},
    {id: "view.quickOpen", title: "Go to File…", category: "View", keys: ["Ctrl+P"], run: () => openPalette("")},
    {id: "view.sidebar", title: "Side Bar", category: "View", keys: ["Ctrl+B"], checked: () => layout.sidebar.visible, run: () => { layout.sidebar.visible = !layout.sidebar.visible; }},
    {id: "view.panel", title: "Panel", category: "View", keys: ["Ctrl+J"], checked: () => layout.panel.visible, run: () => { layout.panel.visible = !layout.panel.visible; }},
    {id: "view.explorer", title: "Explorer", category: "View", keys: ["Ctrl+Shift+E"], run: () => showSidebar("explorer")},
    {id: "view.search", title: "Search", category: "View", run: () => showSidebar("search")},
    {id: "view.changes", title: "Changes", category: "View", keys: ["Ctrl+Shift+G"], run: () => showSidebar("changes")},
    {id: "view.demos", title: "Demos", category: "View", run: () => showSidebar("demos")},
    {id: "view.terminal", title: "Terminal", category: "View", keys: ["Ctrl+`"], run: async () => { if (layout.panel.visible && layout.panel.view === "terminal") layout.panel.visible = false; else { await runInTerminalFocus(); } }},
    {id: "view.problems", title: "Problems", category: "View", keys: ["Ctrl+Shift+M"], run: () => showPanel("problems")},
    {id: "view.output", title: "Output", category: "View", keys: ["Ctrl+Shift+U"], run: () => showPanel("output")},
    {id: "view.splitEditor", title: "Split Editor", category: "View", keys: ["Ctrl+\\"], run: splitEditor},
    {id: "view.focusNextGroup", title: "Focus Next Editor Group", category: "View", enabled: () => layout.groups.length > 1, run: () => stepGroup(1)},
    {id: "view.zen", title: "Zen Mode", category: "View", keys: ["Ctrl+K Z"], checked: () => layout.zen, run: () => { layout.zen = !layout.zen; }},
    {id: "view.minimap", title: "Minimap", category: "View", checked: () => settings.minimap, run: toggle("minimap")},
    {id: "view.wordWrap", title: "Word Wrap", category: "View", keys: ["Alt+Z"], checked: () => settings.wordWrap, run: toggle("wordWrap")},
    {id: "view.whitespace", title: "Render Whitespace", category: "View", checked: () => settings.whitespace, run: toggle("whitespace")},
    {id: "view.stickyScroll", title: "Sticky Scroll", category: "View", checked: () => settings.stickyScroll, run: toggle("stickyScroll")},
    {id: "view.zoomIn", title: "Zoom In", category: "View", keys: ["Ctrl+="], run: () => zoomEditor(1)},
    {id: "view.zoomOut", title: "Zoom Out", category: "View", keys: ["Ctrl+-"], run: () => zoomEditor(-1)},
    {id: "view.zoomReset", title: "Reset Zoom", category: "View", keys: ["Ctrl+0"], run: () => zoomEditor(0)},
    {id: "view.themeMode", title: "Toggle Light / Dark", category: "View", keys: ["Ctrl+K T"], run: () => { theme.mode = theme.mode === "dark" ? "light" : "dark"; }},
    {id: "view.markdownPreview", title: "Markdown Preview", category: "View", keys: ["Ctrl+Shift+V"], run: fail(openMarkdownPreview)},
    {id: "view.livePreview", title: "Live Preview", category: "View", keys: ["Ctrl+K V"], run: fail(openLivePreview)},
    {id: "view.settings", title: "Settings…", category: "View", keys: ["Ctrl+,"], run: () => { ui.settings = true; }},
    {id: "view.about", title: "About Penguin Code", category: "View", run: () => { ui.about = true; }},

    // Go
    {id: "go.line", title: "Go to Line…", category: "Go", keys: ["Ctrl+G"], enabled: onText, run: () => openPalette(":")},
    {id: "go.symbol", title: "Go to Symbol…", category: "Go", keys: ["Ctrl+Shift+O"], enabled: onText, run: editorAction("editor.action.quickOutline")},
    {id: "go.definition", title: "Go to Definition", category: "Go", hint: "F12", enabled: onText, run: editorAction("editor.action.revealDefinition")},
    {id: "go.references", title: "Find All References", category: "Go", hint: "Shift+F12", enabled: onText, run: editorAction("editor.action.goToReferences")},
    {id: "go.rename", title: "Rename Symbol", category: "Go", enabled: onText, run: editorAction("editor.action.rename")},
    {id: "go.nextTab", title: "Next Tab", category: "Go", keys: ["Ctrl+Alt+Right"], run: () => stepTab(1)},
    {id: "go.previousTab", title: "Previous Tab", category: "Go", keys: ["Ctrl+Alt+Left"], run: () => stepTab(-1)},

    // Run and compare
    {id: "run.file", title: "Run File", category: "Run", keys: ["F5"], run: fail(runActive)},
    {id: "run.stop", title: "Stop", category: "Run", keys: ["Shift+F5"], enabled: () => ui.busy, run: () => refs.terminal?.interrupt()},
    {id: "run.terminal", title: "New Terminal", category: "Run", keys: ["Ctrl+Shift+`"], run: async () => { await runInTerminalFocus(); }},
    {id: "run.clearTerminal", title: "Clear Terminal", category: "Run", run: () => refs.terminal?.clear()},
    {id: "run.clearOutput", title: "Clear Output", category: "Run", run: clearOutput},
    {id: "diff.saved", title: "Compare File with Saved", category: "Diff", keys: ["Ctrl+Shift+D"], enabled: onText, run: () => openTab({kind: "diff", path: activePath(), other: "saved"}, {group: "side"})},
    {id: "diff.with", title: "Compare File with…", category: "Diff", enabled: onText, run: () => { const path = activePath(); openPalette("", other => openTab({kind: "diff", path, other}, {group: "side"}), `Compare ${basename(path)} with…`); }},

    // Projects and demos
    {id: "demo.reset", title: "Reset This Demo", category: "Demo", enabled: () => Boolean(workspace.demo), run: fail(resetDemo)},
    {id: "project.persist", title: "Save Project in Browser Now", category: "File", run: fail(async () => { saveAll(); await persistNow(); notify("Project stored in this browser"); })},
    ...DEMOS.map(demo => ({id: `demo.open.${demo.id}`, title: `Demo: ${demo.name}`, category: "Demo", run: fail(() => openDemo(demo.id))})),
  ]);
}

/** Command. Show the terminal, focus it and start nothing. */
async function runInTerminalFocus() {
  showPanel("terminal");
  await tick();
  refs.terminal?.focus();
}

export {SIDEBAR_VIEWS, runCommand, activeEditor};
