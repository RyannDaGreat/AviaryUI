/*
 * Workspaces: the project open in the editor. A workspace is a VFS tree plus its unsaved buffers and its session (open
 * tabs, layout), stored in IndexedDB so it survives reloads. Kinds:
 *   "browser" — lives only in this browser (demos, zips, new projects, folders opened without the File System Access API)
 *   "disk"    — mirrors a real folder: every save, new file, rename and delete is written back to the folder
 * The workspace module owns persistence and disk sync; buffers (editor/buffers.svelte.js) and layout (layout.svelte.js)
 * hand in their state through `hooks`.
 */
import {get, set, del} from "idb-keyval";
import {Vfs} from "./vfs.svelte.js";
import {readDirectory, writeDiskFile, makeDiskDir, removeDiskEntry, readFileList, zipFiles, unzipFiles, saveToComputer, pickFiles, canOpenFolders} from "./disk.js";
import {notify, reportError} from "./notify.svelte.js";
import {DEMOS, loadDemo} from "../demos/index.js";

const KEY = {index: "penguin-code:index", last: "penguin-code:last", workspace: id => `penguin-code:ws:${id}`};
const PERSIST_DELAY_MS = 400;  // batches a burst of edits (a script writing many files) into one IndexedDB write

export const vfs = new Vfs();
export const workspace = $state({id: "", name: "", kind: "browser", demo: "", folder: "", connected: false, list: [], loading: true});
/** Set by the app: getSession() / getBuffers() return state to store; onOpen(session, buffers, demo) restores it. */
export const hooks = {getSession: () => ({}), getBuffers: () => ({}), onOpen: () => {}};
let handle = null;  // FileSystemDirectoryHandle of a disk workspace
let persistTimer = 0;
let mirroring = Promise.resolve();  // disk writes run one after another, in event order

/**
 * Pure function. A workspace id from a name: lower-case words joined by "-", plus a time suffix so names may repeat.
 *
 * @example makeId("My Site!", 1700000000000) // "my-site-loyw3v28"
 */
export function makeId(name, now = Date.now()) {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace"}-${now.toString(36)}`;
}

/** Command. Write the index of stored workspaces (and the reactive list). */
async function saveIndex(list) {
  workspace.list = list;
  await set(KEY.index, $state.snapshot(list));
}

/** Command. Store the open workspace now: files, directories, unsaved buffers, session. */
export async function persistNow() {
  clearTimeout(persistTimer);
  if (!workspace.id) return;
  const record = {files: vfs.snapshot(), dirs: vfs.dirs(), buffers: hooks.getBuffers(), session: hooks.getSession(), handle};
  await set(KEY.workspace(workspace.id), record);
  const list = workspace.list.map(entry => entry.id === workspace.id ? {...entry, updated: Date.now()} : entry);
  await saveIndex(list);
}

/** Command. Store the open workspace soon (debounced). */
export function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => persistNow().catch(error => reportError(error, "Saving the workspace in the browser")), PERSIST_DELAY_MS);
}

vfs.onChange(event => {
  persistSoon();
  if (workspace.kind === "disk" && workspace.connected && event.type !== "reset") mirroring = mirroring.then(() => mirror(event)).catch(error => reportError(error, "Writing to the folder"));
});

/** Command. Apply one VFS change to the real folder. */
async function mirror(event) {
  if (event.type === "write" && vfs.isFile(event.path)) await writeDiskFile(handle, event.path, vfs.raw(event.path));
  if (event.type === "mkdir") await makeDiskDir(handle, event.path);
  if (event.type === "remove") await removeDiskEntry(handle, event.path);
  if (event.type === "rename") {  // the API has no portable move: copy everything under the new path, then remove the old one
    const moved = vfs.isDir(event.to) ? vfs.files().filter(path => path.startsWith(event.to + "/")) : [event.to];
    if (vfs.isDir(event.to)) await makeDiskDir(handle, event.to);
    for (const dir of vfs.dirs().filter(dir => dir.startsWith(event.to + "/"))) await makeDiskDir(handle, dir);
    for (const path of moved) await writeDiskFile(handle, path, vfs.raw(path));
    await removeDiskEntry(handle, event.from);
  }
}

/**
 * Command. Make a new stored workspace from files and open it.
 *
 * @param {{name: string, files: Record<string, string | Uint8Array>, dirs?: string[], kind?: string, demo?: string, folderHandle?: FileSystemDirectoryHandle}} spec
 */
export async function createWorkspace({name, files, dirs = [], kind = "browser", demo = "", folderHandle = null}) {
  await persistNow();
  const id = makeId(name);
  await set(KEY.workspace(id), {files, dirs, buffers: {}, session: null, handle: folderHandle});
  await saveIndex([{id, name, kind, demo, updated: Date.now()}, ...workspace.list]);
  await openStored(id);
}

/** Command. Open a stored workspace by id (its files, buffers and session). */
export async function openStored(id) {
  if (workspace.id && workspace.id !== id) await persistNow();
  const record = await get(KEY.workspace(id));
  const entry = workspace.list.find(item => item.id === id);
  if (!record || !entry) throw new Error(`Workspace not found: ${id}`);
  handle = record.handle ?? null;
  Object.assign(workspace, {id, name: entry.name, kind: entry.kind, demo: entry.demo ?? "", folder: handle?.name ?? "", connected: false});
  if (handle) workspace.connected = (await handle.queryPermission({mode: "readwrite"})) === "granted";
  vfs.reset(record.files, record.dirs);
  await set(KEY.last, id);
  hooks.onOpen(record.session, record.buffers ?? {}, entry.demo ? DEMOS.find(demo => demo.id === entry.demo) : null);
  if (handle && !workspace.connected) notify(`"${entry.name}" is linked to a folder on your computer. Reconnect to save to it.`, "warn", [{label: "Reconnect", run: reconnectFolder}]);
}

/** Command. Load the last workspace, or the Welcome demo on the first visit. */
export async function initWorkspaces() {
  workspace.list = (await get(KEY.index)) ?? [];
  const last = await get(KEY.last);
  const wanted = new URLSearchParams(location.search).get("demo");  // ?demo=<id> opens a demo (links, checks)
  if (wanted) await openDemo(wanted);
  else if (last && workspace.list.some(entry => entry.id === last)) await openStored(last);
  else await openDemo("welcome");
  workspace.loading = false;
}

/**
 * Command. Open a demo: its stored copy if the user opened it before (with their edits), else a fresh copy.
 *
 * @param {string} id - Demo id from DEMOS
 * @param {{fresh?: boolean}} [options] - fresh: start from the original files (a new copy)
 */
export async function openDemo(id, {fresh = false} = {}) {
  const demo = DEMOS.find(item => item.id === id);
  if (!demo) throw new Error(`No demo "${id}"`);
  const stored = !fresh && workspace.list.find(entry => entry.demo === id);
  if (stored) return openStored(stored.id);
  await createWorkspace({name: demo.name, files: await loadDemo(id), demo: id});
}

/** Command. Replace the open demo with its original files (the edited copy is deleted). */
export async function resetDemo() {
  const id = workspace.demo;
  if (!id) throw new Error("This workspace is not a demo");
  const old = workspace.id;
  workspace.id = "";  // do not persist the old copy on the way out
  await deleteStored(old);
  await openDemo(id, {fresh: true});
}

/** Command. Delete a stored workspace (not the open one). */
export async function deleteStored(id) {
  await del(KEY.workspace(id));
  await saveIndex(workspace.list.filter(entry => entry.id !== id));
}

/** Command. Rename the open workspace. */
export async function renameWorkspace(name) {
  workspace.name = name;
  await saveIndex(workspace.list.map(entry => entry.id === workspace.id ? {...entry, name} : entry));
}

/** Command. Start an empty workspace that lives in the browser. */
export async function newWorkspace(name = "Untitled project") {
  await createWorkspace({name, files: {"/README.md": `# ${name}\n\nA new project. Make files in the explorer, or type \`help\` in the terminal.\n`}});
}

/**
 * Command. Open a real folder from the user's computer. With the File System Access API the workspace stays linked
 * (saves write back); without it, the folder is copied into the browser (save with Export as zip).
 */
export async function openFolder() {
  if (canOpenFolders) {
    const folder = await window.showDirectoryPicker({mode: "readwrite"});
    const {files, dirs, skipped} = await readDirectory(folder);
    await createWorkspace({name: folder.name, files, dirs, kind: "disk", folderHandle: folder});
    workspace.connected = true;
    reportSkipped(skipped);
    return;
  }
  const list = await pickFiles({directory: true});
  if (!list.length) return;
  const {files, skipped} = await readFileList(list, true);
  const name = list[0].webkitRelativePath.split("/")[0] || "Folder";
  await createWorkspace({name, files});
  reportSkipped(skipped);
  notify("This browser cannot write to folders, so the folder was copied into the browser. Use Export as zip to save it back.", "warn");
}

/** Command. Tell the user which folders were not opened. */
function reportSkipped(skipped) {
  if (skipped.length) notify(`Not opened (package and version-control folders): ${[...new Set(skipped.map(path => path.split("/").pop()))].join(", ")}`);
}

/** Command. Ask again for permission to write to the linked folder, then re-read it (the folder is the truth). */
export async function reconnectFolder() {
  if (!handle) throw new Error("This workspace is not linked to a folder");
  if ((await handle.requestPermission({mode: "readwrite"})) !== "granted") throw new Error("Permission to the folder was not given");
  const {files, dirs} = await readDirectory(handle);
  workspace.connected = true;
  vfs.reset(files, dirs);
  notify(`Reconnected to "${handle.name}"`);
}

/** Command. Import a zip file as a new workspace. */
export async function importZip(file) {
  const {files, dirs, skipped} = unzipFiles(new Uint8Array(await file.arrayBuffer()));
  await createWorkspace({name: file.name.replace(/\.zip$/i, ""), files, dirs});
  reportSkipped(skipped);
}

/** Command. Ask for a zip file and import it. */
export async function pickAndImportZip() {
  const [file] = await pickFiles({accept: ".zip,application/zip", multiple: false});
  if (file) await importZip(file);
}

/**
 * Command. Save the workspace as a zip on the user's computer.
 *
 * @param {Record<string, string | Uint8Array>} files - What to export (the app passes files with unsaved buffers)
 */
export async function exportZip(files) {
  const how = await saveToComputer(`${workspace.name || "workspace"}.zip`, zipFiles(files, vfs.dirs()), "application/zip");
  notify(how === "download" ? "Zip downloaded" : `Saved ${how}`);
}

/**
 * Command. Copy files from the user's computer into a workspace directory.
 *
 * @param {Iterable<File>} list
 * @param {string} [dir] - Target directory
 * @returns {Promise<string[]>} The new paths
 */
export async function importFiles(list, dir = "/") {
  const {files, skipped} = await readFileList(list);
  const paths = [];
  for (const [path, data] of Object.entries(files)) {
    const target = (dir === "/" ? "" : dir) + path;
    vfs.write(target, data);
    paths.push(target);
  }
  reportSkipped(skipped);
  return paths;
}
