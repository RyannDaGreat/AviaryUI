/*
 * File operations the explorer, the menus and the palette share: new, rename, duplicate, delete, download, open.
 * Each is a Command that changes the workspace's Vfs (which the editor groups, buffers and the disk mirror follow).
 */
import {vfs} from "./workspace.svelte.js";
import {saveToComputer, zipFiles} from "./disk.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {notify} from "./notify.svelte.js";
import {layout, openFile, activeTab, closeTab} from "./layout.svelte.js";
import {currentText, save, revert, dirty} from "./editor/buffers.svelte.js";
import {runEditorAction, activeEditor} from "./editor/editors.js";
import {settings} from "./settings.svelte.js";
import {ui} from "./ui.svelte.js";
import {basename, dirname, join, isInside} from "./paths.js";
import {ancestors, freeName, nameProblem} from "./tree.js";

const FORMAT_SETTLE_MS = 150;  // Monaco applies a format as an async edit; saving after this pause saves the formatted text

/** Query. The folder new items go in: the explorer's selected folder, or the folder of the selected file, or the root. */
export function targetDir() {
  const picked = ui.selected || activeTab()?.path || "/";
  if (vfs.isDir(picked)) return picked;
  return vfs.exists(picked) ? dirname(picked) : "/";
}

/** Command. Show the explorer and make the path visible and selected in it. */
export function reveal(path) {
  for (const dir of ancestors(path)) ui.expanded.add(dir);
  ui.selected = path;
}

/** Command. Show the explorer with an empty name field for a new file or folder in `dir`. */
export function startNew(kind, dir = targetDir()) {
  Object.assign(layout.sidebar, {visible: true, view: "explorer"});
  ui.expanded.add(dir);
  ui.renaming = `new-${kind}:${dir}`;
}

/** Command. Make the file or folder named in the explorer's name field. Throws a readable error for a bad or taken name. */
export function commitNew(kind, dir, name) {
  const problem = nameProblem(name);
  if (problem) throw new Error(problem);
  const path = join(dir, name.trim());
  if (vfs.exists(path)) throw new Error(`${name.trim()} already exists here`);
  if (kind === "file") { vfs.write(path, ""); openFile(path); requestAnimationFrame(() => activeEditor()?.focus()); } else vfs.mkdir(path);  // a new file is made to be typed in: the frame lets the name field go first
  ui.expanded.add(dir);
  ui.selected = path;
  ui.renaming = "";
}

/** Command. Rename or move a file or folder. Throws a readable error for a bad name or a taken one. */
export function renamePath(path, name) {
  const problem = nameProblem(name);
  if (problem) throw new Error(problem);
  const target = join(dirname(path), name.trim());
  if (target === path) return;
  vfs.rename(path, target);
  if (ui.selected === path) ui.selected = target;
  ui.renaming = "";
}

/** Command. Move a file or folder into a folder (drag and drop). */
export function movePath(path, dir) {
  const target = join(dir, basename(path));
  if (target === path || dirname(path) === dir) return;
  if (isInside(dir, path)) throw new Error("A folder cannot move into itself");
  vfs.rename(path, target);
  ui.expanded.add(dir);
  ui.selected = target;
}

/** Command. Copy a file or folder next to the original ("a.js" becomes "a-2.js"). Returns the new path. */
export function duplicatePath(path) {
  const name = freeName(basename(path), candidate => vfs.exists(join(dirname(path), candidate)));
  const target = join(dirname(path), name);
  const copy = (from, to) => {
    if (vfs.isFile(from)) { vfs.write(to, vfs.raw(from)); return; }
    vfs.mkdir(to);
    for (const entry of vfs.list(from)) copy(entry.path, join(to, entry.name));
  };
  copy(path, target);
  ui.selected = target;
  return target;
}

/** Command. Ask, then delete a file or folder. */
export async function deletePath(path) {
  const what = vfs.isDir(path) ? `the folder "${basename(path)}" and everything in it` : `"${basename(path)}"`;
  const choice = await ask("Delete", `Delete ${what}? The editor's undo cannot bring it back.`, [{value: "cancel", label: "Cancel"}, {value: "delete", label: "Delete"}]);
  if (choice !== "delete") return;
  vfs.remove(path);
  if (ui.selected === path) ui.selected = "";
}

/** Command. Save a file (its open buffer's text) or a folder (as a zip) on the user's computer. */
export async function downloadPath(path) {
  if (vfs.isFile(path)) {
    const how = await saveToComputer(basename(path), vfs.isText(path) ? currentText(path) : vfs.raw(path));
    notify(how === "download" ? `Downloaded ${basename(path)}` : `Saved ${how}`);
    return;
  }
  const prefix = path === "/" ? "" : path;
  const files = Object.fromEntries(vfs.files().filter(file => isInside(file, path)).map(file => [file.slice(prefix.length), vfs.isText(file) ? currentText(file) : vfs.raw(file)]));
  const how = await saveToComputer(`${basename(path) || "workspace"}.zip`, zipFiles(files), "application/zip");
  notify(how === "download" ? "Zip downloaded" : `Saved ${how}`);
}

/** Command. Save the focused file; with format-on-save on, format it first. */
export async function saveActive() {
  const tab = activeTab();
  if (tab?.kind !== "file" || !vfs.isFile(tab.path)) return;
  if (settings.formatOnSave && runEditorAction("editor.action.formatDocument")) await new Promise(resolve => setTimeout(resolve, FORMAT_SETTLE_MS));
  save(tab.path);
}

/** Command. Close a tab; a file tab with unsaved edits (and no other tab on the same file) asks to save first. */
export async function closeTabAsk(groupId, tabId) {
  const tab = layout.groups.find(group => group.id === groupId)?.tabs.find(item => item.id === tabId);
  if (!tab) return;
  const shown = layout.groups.flatMap(group => group.tabs).filter(item => item.kind === "file" && item.path === tab.path).length;
  if (tab.kind === "file" && dirty[tab.path] && shown === 1) {
    const choice = await ask("Unsaved changes", `Save the changes to ${basename(tab.path)} before closing?`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Don't save"}, {value: "save", label: "Save"}]);
    if (!choice || choice === "cancel") return;
    if (choice === "save") save(tab.path); else revert(tab.path);
  }
  closeTab(groupId, tabId);
}
