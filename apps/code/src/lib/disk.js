/*
 * The user's computer: read and write a real folder through the File System Access API, read picked files, zip import
 * and export (fflate), and downloads (the fallback where the API is missing, e.g. Firefox, Safari or plain http).
 */
import {zipSync, unzipSync, strToU8} from "fflate";
import {looksLikeText} from "./vfs.svelte.js";
import {dirname, basename, normalize} from "./paths.js";

/* Folders skipped when opening a real folder or a zip: package caches and version-control stores hold tens of thousands
   of files the editor never edits; mirroring them would fill the tab's memory and the browser's storage quota. */
export const SKIPPED_DIRS = new Set(["node_modules", ".git", ".svn", ".hg", "__pycache__", ".venv", "venv"]);
const decoder = new TextDecoder();

/** Query. Whether the browser can open and save real folders (File System Access API, secure context). */
export const canOpenFolders = typeof window !== "undefined" && "showDirectoryPicker" in window;
/** Query. Whether the browser has the save-file picker. */
export const canSaveFiles = typeof window !== "undefined" && "showSaveFilePicker" in window;

/**
 * Pure function. Bytes as stored in the VFS: a string when they are UTF-8 text, else the bytes.
 *
 * @example fileData(new TextEncoder().encode("hi")) // "hi"
 * @example fileData(new Uint8Array([0, 1])) instanceof Uint8Array // true
 */
export function fileData(bytes) {
  return looksLikeText(bytes) ? decoder.decode(bytes) : bytes;
}

/**
 * Query. Read every file under a directory handle (reads the user's disk).
 *
 * @param {FileSystemDirectoryHandle} root
 * @returns {Promise<{files: Record<string, string | Uint8Array>, dirs: string[], skipped: string[]}>}
 */
export async function readDirectory(root) {
  const files = {}, dirs = [], skipped = [];
  async function walk(handle, path) {
    for await (const [name, entry] of handle.entries()) {
      const at = `${path}/${name}`;
      if (entry.kind === "directory") {
        if (SKIPPED_DIRS.has(name)) { skipped.push(at); continue; }
        dirs.push(at);
        await walk(entry, at);
      } else {
        files[at] = fileData(new Uint8Array(await (await entry.getFile()).arrayBuffer()));
      }
    }
  }
  await walk(root, "");
  return {files, dirs, skipped};
}

/** Query. The directory handle holding a path (created when `create`), walking from the root handle. */
async function parentHandle(root, path, create) {
  let handle = root;
  for (const part of dirname(path).split("/").filter(Boolean)) handle = await handle.getDirectoryHandle(part, {create});
  return handle;
}

/**
 * Command. Write a file into the real folder (parents created).
 *
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path - Workspace path
 * @param {string | Uint8Array} data
 */
export async function writeDiskFile(root, path, data) {
  const file = await (await parentHandle(root, path, true)).getFileHandle(basename(path), {create: true});
  const writable = await file.createWritable();
  await writable.write(data);
  await writable.close();
}

/** Command. Create a directory (and parents) in the real folder. */
export async function makeDiskDir(root, path) {
  let handle = root;
  for (const part of normalize(path).split("/").filter(Boolean)) handle = await handle.getDirectoryHandle(part, {create: true});
}

/** Command. Remove a file or directory (recursively) from the real folder. */
export async function removeDiskEntry(root, path) {
  await (await parentHandle(root, path, false)).removeEntry(basename(path), {recursive: true});
}

/**
 * Query. Read files the user picked or dropped (File objects; `webkitRelativePath` keeps folder structure).
 *
 * @param {Iterable<File>} list
 * @param {boolean} [stripTop] - Drop the first path part (a picked folder's own name)
 * @returns {Promise<{files: Record<string, string | Uint8Array>, skipped: string[]}>}
 */
export async function readFileList(list, stripTop = false) {
  const files = {}, skipped = new Set();
  for (const file of list) {
    const parts = (file.webkitRelativePath || file.name).split("/");
    const kept = stripTop && parts.length > 1 ? parts.slice(1) : parts;
    const blocked = kept.slice(0, -1).find(part => SKIPPED_DIRS.has(part));
    if (blocked) { skipped.add(blocked); continue; }
    files["/" + kept.join("/")] = fileData(new Uint8Array(await file.arrayBuffer()));
  }
  return {files, skipped: [...skipped]};
}

/**
 * Pure function. A zip archive of files (paths without the leading slash). Empty directories are kept as "dir/" entries.
 *
 * @param {Record<string, string | Uint8Array>} files
 * @param {string[]} [dirs]
 * @returns {Uint8Array}
 *
 * @example unzipFiles(zipFiles({"/a.txt": "hi"})).files // {"/a.txt": "hi"}
 */
export function zipFiles(files, dirs = []) {
  const entries = {};
  for (const dir of dirs) entries[dir.slice(1) + "/"] = new Uint8Array();
  for (const [path, data] of Object.entries(files)) entries[path.slice(1)] = typeof data === "string" ? strToU8(data) : data;
  return zipSync(entries, {level: 6});
}

/**
 * Pure function. Files from a zip archive. When every entry sits in one top folder (a typical "project.zip"), that folder
 * is dropped.
 *
 * @param {Uint8Array} bytes
 * @returns {{files: Record<string, string | Uint8Array>, dirs: string[], skipped: string[]}}
 *
 * @example unzipFiles(zipFiles({"/site/index.html": "<p>", "/site/a.css": "p{}"})).files // {"/index.html": "<p>", "/a.css": "p{}"}
 */
export function unzipFiles(bytes) {
  const entries = Object.entries(unzipSync(bytes));
  const tops = new Set(entries.map(([name]) => name.split("/")[0]));
  const strip = tops.size === 1 && entries.every(([name]) => name.includes("/"));
  const files = {}, dirs = [], skipped = new Set();
  for (const [name, data] of entries) {
    const parts = name.split("/").slice(strip ? 1 : 0);
    const blocked = parts.slice(0, -1).find(part => SKIPPED_DIRS.has(part));
    if (blocked) { skipped.add(blocked); continue; }
    const path = normalize(parts.join("/"));
    if (path === "/") continue;
    if (name.endsWith("/")) dirs.push(path); else files[path] = fileData(data);
  }
  return {files, dirs, skipped: [...skipped]};
}

/**
 * Command. Save bytes on the user's computer: the save picker where it exists (the user picks the place), else a
 * download link.
 *
 * @param {string} name - Suggested file name
 * @param {Uint8Array | string} data
 * @param {string} [mime]
 * @returns {Promise<string>} How it was saved: the chosen file name, or "download"
 */
export async function saveToComputer(name, data, mime = "application/octet-stream") {
  if (canSaveFiles) {
    const handle = await window.showSaveFilePicker({suggestedName: name});
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([data], {type: mime}));
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  const REVOKE_DELAY_MS = 10000;  // the download must start before the URL is revoked
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  return "download";
}

/**
 * Command. Let the user pick files (the open picker where it exists, else a file input). Resolves to File objects; an
 * empty list when cancelled.
 *
 * @param {{directory?: boolean, accept?: string, multiple?: boolean}} [options]
 * @returns {Promise<File[]>}
 */
export function pickFiles({directory = false, accept = "", multiple = true} = {}) {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", multiple, accept});
    if (directory) input.webkitdirectory = true;
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}
