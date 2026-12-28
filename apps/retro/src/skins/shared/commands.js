/*
  Shell commands shared by the four desktops: file actions on desktop icons (open, rename, bin, move, properties,
  new items, the clipboard), the program and document lists the Begin menus show, Run, Help and taskbar actions.
  Every command reports failures with os.alert, so the user sees them.
*/
import {joinPath, dirname, fileType, uniqueName, nodeSize, formatSize} from "../../os/vfs.js";
import {propertiesText, TYPE_NAMES, iconForNode, iconLabel, isShortcut} from "./desktop.js";

export const DESKTOP = "/Desktop";
export const GROUPS = ["Accessories", "Games", "Multimedia", "System"];
const BIN_PATH = "/.bin";

let clipboard = null;  // {paths, cut} — files copied or cut on the desktop, waiting for Paste (one per page, like the period's)

/** Command. Shows an error message box for a failed file action. */
export function fail(os, title, error) {
  return os.alert({title, message: error.message, icon: "error"});
}

/** Command. Runs fn; a thrown Error becomes an error message box titled `title`. Returns fn's result or null. */
export function attempt(os, title, fn) {
  try { return fn(); }
  catch (error) { fail(os, title, error); return null; }
}

/** Command. Opens a path with its program (folders open in Explorer). */
export function openPath(os, path) {
  return os.open(path);
}

/** Command. Renames a disk item; shows an error and returns null if the name is bad or taken. */
export function renamePath(os, path, name) {
  return attempt(os, "Error Renaming File", () => os.fs.rename(path, name));
}

/**
 * Command. Moves disk items to the bin with the bin sound. Returns the number moved.
 * With `ask`, first asks as the 95-style systems did; resolves 0 on No.
 */
export async function binPaths(os, paths, {ask = false, binName = "Waste Bin"} = {}) {
  if (!paths.length) return 0;
  if (ask) {
    const what = paths.length === 1 ? `'${iconLabel(os.fs.read(paths[0]), true)}'` : `these ${paths.length} items`;
    const answer = await os.alert({title: "Confirm File Delete", message: `Are you sure you want to send ${what} to the ${binName}?`,
      icon: "question", buttons: ["Yes", "No"]});
    if (answer !== 0) return 0;
  }
  let moved = 0;
  for (const path of paths) if (attempt(os, "Error Deleting File", () => os.fs.remove(path)) !== null) moved++;
  if (moved) os.sound("bin");
  return moved;
}

/** Command. Moves disk items into a folder. Returns the number moved. */
export function movePaths(os, paths, dir) {
  let moved = 0;
  for (const path of paths) {
    if (dirname(path).toLowerCase() === dir.toLowerCase()) continue;
    if (attempt(os, "Error Moving File", () => os.fs.move(path, dir)) !== null) moved++;
  }
  return moved;
}

/** Command. Empties the bin with its sound; with `ask`, confirms first (`binName` names it in the question). */
export async function emptyBin(os, {ask = true, binName = "Waste Bin"} = {}) {
  const items = os.fs.binItems();
  if (!items.length) return;
  if (ask) {
    const size = formatSize(items.reduce((sum, node) => sum + nodeSize(node), 0));
    const answer = await os.alert({title: `Confirm ${binName} Delete`, icon: "question", buttons: ["Yes", "No"],
      message: `Are you sure you want to delete the ${items.length} item${items.length === 1 ? "" : "s"} in the ${binName} (${size})?`});
    if (answer !== 0) return;
  }
  os.fs.emptyBin();
  os.sound("bin");
}

/** Command. Shows a disk item's properties in a message box. */
export function showProperties(os, path) {
  const node = os.fs.read(path);
  if (!node) return fail(os, "Properties", new Error(`Cannot find ${os.fs.display(path)}.`));
  const message = propertiesText(node, os.fs.display(dirname(path)), TYPE_NAMES[fileType(node)]);
  return os.alert({title: `${iconLabel(node, true)} Properties`, message, icon: "info"});
}

/** Command. Shows the properties of the machine (the "My Machine" / hard disk icon). */
export function showMachineProperties(os) {
  const used = formatSize(nodeSize(os.volume));
  return os.alert({title: "System Properties", icon: "info",
    message: `${os.def.name}\n\nRegistered to:\t${os.settings.user}\nMemory:\t16.0 MB RAM\nDisk in use:\t${used}\nScreen:\t${os.screenSize.w} × ${os.screenSize.h}`});
}

/** Command. Shows what the bin holds. */
export function showBinProperties(os, binName) {
  const items = os.fs.binItems();
  const size = formatSize(items.reduce((sum, node) => sum + nodeSize(node), 0));
  return os.alert({title: `${binName} Properties`, icon: "info", message: `${binName}\n\nContains:\t${items.length} item${items.length === 1 ? "" : "s"}\nSize:\t${size}`});
}

/** Command. Makes a new folder in a folder; returns its path (or null after an error). */
export function newFolder(os, dir = DESKTOP, name = "New Folder") {
  return attempt(os, "Error Creating Folder", () => os.fs.mkdir(dir, name));
}

/** Command. Makes a new empty text file in a folder; returns its path (or null after an error). */
export function newTextFile(os, dir = DESKTOP, name = "New Text Document.txt") {
  return attempt(os, "Error Creating File", () => {
    const unique = uniqueName(name, os.fs.list(dir, {hidden: true}).map(child => child.name));
    const path = joinPath(dir, unique);
    os.fs.write(path, "");
    return path;
  });
}

/** Query. How many items the bin holds (reads only: binItems() would create a missing bin folder). */
export function binCount(os) {
  return os.fs.read(BIN_PATH)?.children?.length ?? 0;
}

/** Command. Saves where an icon sits: on its disk node, or (for system icons) in the system's settings. */
export function saveIconPos(os, entry, pos) {
  if (entry.node) entry.node.pos = pos ? {x: Math.round(pos.x), y: Math.round(pos.y)} : undefined;
  else {
    os.settings.iconPos ??= {};
    os.settings.iconPos[entry.id] = pos ? {x: Math.round(pos.x), y: Math.round(pos.y)} : null;
  }
}

/** Query. A system icon's saved position, or null. */
export function systemIconPos(os, id) {
  return os.settings.iconPos?.[id] ?? null;
}

/** Command. Remembers paths for Paste (cut: move them on paste). */
export function setClipboard(paths, cut) {
  clipboard = paths.length ? {paths: [...paths], cut} : null;
}

/** Query. True if Paste has something to paste. */
export function canPaste() {
  return clipboard !== null;
}

/** Command. Pastes the clipboard into a folder (copy, or move after Cut). Returns the new paths. */
export function paste(os, dir) {
  if (!clipboard) return [];
  const {paths, cut} = clipboard;
  const out = [];
  for (const path of paths) {
    const result = attempt(os, cut ? "Error Moving File" : "Error Copying File", () => cut ? os.fs.move(path, dir) : os.fs.copy(path, dir));
    if (result) out.push(result);
  }
  if (cut) clipboard = null;
  return out;
}

/**
 * Query. Begin-menu items for the programs, as group submenus (menus.js items with 16px icons).
 * Groups with no program on this system are left out.
 */
export function programGroups(os, {folderIcon = "folder"} = {}) {
  return GROUPS.map(group => ({group, apps: os.apps.filter(app => app.group === group)}))
    .filter(({apps}) => apps.length)
    .map(({group, apps}) => ({label: group, icon: folderIcon, items: apps.map(app => ({label: os.appName(app.id), icon: app.icon, action: () => os.launch(app.id)}))}));
}

/** Query. Menu items for the files in /Documents, or one disabled "(Empty)" row. */
export function documentItems(os) {
  const nodes = os.fs.exists("/Documents") ? os.fs.list("/Documents").filter(node => node.kind === "file") : [];
  if (!nodes.length) return [{label: "(Empty)", disabled: true}];
  return nodes.map(node => ({label: iconLabel(node, false), icon: iconForNode(node), action: () => openPath(os, joinPath("/Documents", node.name))}));
}

/** Command. Shows the system's friendly help text. */
export function showHelp(os) {
  const bin = os.skin === "pebble" ? "Trash" : "Waste Bin";
  const begin = os.def.shell === "taskbar"
    ? "Click Begin to start a program, open a recent document, change settings or shut down.\nEach open window has a button on the taskbar: click it to bring the window forward or tuck it away."
    : "Use the menus at the top of the screen. The menus change to fit the program you are using.\nThe menu at the far right lists your open windows.";
  return os.alert({title: `${os.def.name} Help`, icon: "info",
    message: `Welcome to ${os.def.name}!\n\n${begin}\n\nDouble-click an icon to open it. Drag icons to move them, or onto the ${bin} to throw them away. Right-click for more choices.`});
}

/** Command. Opens the Run dialog (or brings the open one forward). */
export function openRun(os) {
  const open = os.windows.find(win => win.appId === "__run");
  if (open) return os.restore(open.id);
  const {x, h} = os.workArea, y = os.workArea.y;
  os.createWindow({appId: "__run", title: "Run", icon: "run", size: {w: 350, h: 124}, resizable: false,
    buttons: {min: false, max: false}, at: {x: x + 4, y: y + h - 176}, load: () => import("./RunDialog.svelte")});
}

/** Command. Clicking a taskbar button: tucks the focused window away, or brings another forward. */
export function toggleTask(os, win) {
  if (os.focusedId === win.id && !win.minimized) os.minimize(win.id);
  else os.restore(win.id);
}

/** Query. A window's right-click menu (taskbar button, title bar icon). */
export function windowMenu(os, win) {
  return [
    {label: "&Restore", disabled: !win.minimized && !win.maximized, action: () => win.minimized ? os.restore(win.id) : os.toggleMaximize(win.id)},
    {label: "Mi&nimize", disabled: win.minimized || !win.buttons.min, action: () => os.minimize(win.id)},
    {label: "Ma&ximize", disabled: win.maximized || !win.resizable, action: () => { if (win.minimized) os.restore(win.id); os.toggleMaximize(win.id); }},
    {sep: true},
    {label: "&Close", shortcut: "Alt+F4", action: () => os.close(win.id)},
  ];
}

/**
 * Pure function. Height of a popup menu built from items, to open it above a point (taskbar menus open upwards).
 *
 * Examples:
 *   menuHeight([{label: "a"}, {sep: true}, {label: "b"}], {row: 18, sep: 8, pad: 6}) // 50
 */
export function menuHeight(items, {row, sep, pad}) {
  return items.reduce((sum, item) => sum + (item.sep ? sep : row), pad);
}

/** Command. Opens a popup menu whose bottom edge sits at (x, bottom), as taskbar menus open. */
export function openMenuAbove(os, items, x, bottom) {
  const row = parseFloat(getComputedStyle(os.screenEl).getPropertyValue("--r-menu-row"));
  const MENU_SEP = 8, MENU_PAD = 6;  // px a separator row and the menu frame add (retro.css .r-menu-sep / .r-menu)
  os.openMenu(items, x, Math.max(0, bottom - menuHeight(items, {row, sep: MENU_SEP, pad: MENU_PAD})));
}

/** Command. "Show desktop": minimizes every window, or brings back the ones it minimized. Returns the new hidden list. */
export function showDesktop(os, hiddenBefore) {
  const open = os.windows.filter(win => !win.owner && !win.minimized);
  if (open.length) { for (const win of open) os.minimize(win.id); return open.map(win => win.id); }
  for (const id of hiddenBefore) if (os.win(id)) os.restore(id);
  return [];
}

/**
 * Query. The desktop's icons: the system icons given, then every item of /Desktop (see DesktopIcons for the shape).
 *
 * Args:
 *   system: [{id, kind, label, icon, path, drop?, corner?}] system icons (machine, bin)
 *   hideExt: hide known extensions in labels;  thumbnails: picture files show themselves
 */
export function desktopEntries(os, system, {hideExt = true, thumbnails = false} = {}) {
  const nodes = os.fs.exists(DESKTOP) ? os.fs.list(DESKTOP) : [];
  return [
    ...system.map(entry => ({...entry, pos: systemIconPos(os, entry.id)})),
    ...nodes.map(node => {
      const type = fileType(node);
      return {id: "node:" + node.name.toLowerCase(), kind: "node", node, pos: node.pos ?? null, path: joinPath(DESKTOP, node.name),
        label: iconLabel(node, hideExt), icon: iconForNode(node), drop: type === "folder", alias: isShortcut(node),
        thumb: thumbnails && type === "image" && node.data.startsWith("data:image") ? node.data : null};
    }),
  ];
}

/**
 * Command. The taskbar skins' system keys: Ctrl+Esc opens the Begin menu, Alt+F4 closes the active window (or, on
 * the desktop, asks to shut down), Alt+Space opens the active window's menu. Returns true if the key was used.
 */
export function taskbarKeys(os, event, {onbegin, onshutdown}) {
  const win = os.focused;
  if (event.key === "Escape" && event.ctrlKey) { event.preventDefault(); onbegin(); return true; }
  if (event.key === "F4" && event.altKey) {
    event.preventDefault();
    if (win) os.close(win.id); else onshutdown();
    return true;
  }
  if (event.key === " " && event.altKey && win) {
    event.preventDefault();
    const frame = os.frameRect(win), titleH = 22;  // the menu drops from the title bar's left end
    os.openMenu(windowMenu(os, win), frame.x + 4, frame.y + titleH);
    return true;
  }
  return false;
}

export {BIN_PATH};
