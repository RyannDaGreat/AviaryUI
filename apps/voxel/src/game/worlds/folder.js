/**
 * A storage folder on the player's disk, through the File System Access API (a FileSystemDirectoryHandle). Opt-in: the player picks the folder, every world is written under it as a
 * folder of files (layout.js), and the worlds survive a browser wipe because they are not in the browser's storage.
 *
 * The API exists only in Chromium browsers (Chrome, Edge, Opera, Brave), and only on a secure page (https or localhost). `folderSupport` says which, in words for the screen.
 * The picker itself needs a click. After the browser restarts the folder needs permission again (`askPermission`, also from a click).
 *
 * A file is written with createWritable, which the browser commits only on close, so a crash in the middle of a write leaves the older file whole. A world is several files: they are
 * written in layout.js order, `world.json` last, so a crash between files leaves the older record next to some newer files (the format still reads; the newest edits may be missing).
 */
import {toFiles, fromFiles} from "./layout.js";

const WORLD_FILE = "world.json", EDITS_DIR = "edits";

/**
 * Query (reads globals). Whether this page can use a storage folder, and if not, why, in words for the screen.
 *
 * @param {{isSecureContext?: boolean, showDirectoryPicker?: Function}} [env] - the window (default: globalThis)
 * @returns {{ok: boolean, why: string}}
 *
 * @example folderSupport({isSecureContext: true, showDirectoryPicker() {}}) // {ok: true, why: ""}
 * @example folderSupport({isSecureContext: false}).why // "Folders need a secure page (https or localhost), and this page is plain http, so the browser hides the folder picker. ..."
 * @example folderSupport({isSecureContext: true}).why // "This browser has no folder access (Chrome, Edge and Opera have it). ..."
 */
export function folderSupport(env = globalThis) {
  const keep = "Your worlds are kept in this browser; use Export to keep a copy.";
  if (!env.isSecureContext) return {ok: false, why: `Folders need a secure page (https or localhost), and this page is plain http, so the browser hides the folder picker. ${keep}`};
  if (typeof env.showDirectoryPicker !== "function") return {ok: false, why: `This browser has no folder access (Chrome, Edge and Opera have it). ${keep}`};
  return {ok: true, why: ""};
}

/** Query. The permission state of a folder handle: "granted", "prompt" or "denied". @param {FileSystemDirectoryHandle} handle */
export const permissionOf = handle => handle.queryPermission({mode: "readwrite"});

/** Command (shows a browser prompt; needs a click). Asks for write permission on a folder handle again. @param {FileSystemDirectoryHandle} handle @returns {Promise<string>} the new state */
export const askPermission = handle => handle.requestPermission({mode: "readwrite"});

/** Command (writes a file). Writes text to a file, making it. The browser commits it on close, so a crash leaves the old file. */
async function writeFile(dir, name, text) {
  const writable = await (await dir.getFileHandle(name, {create: true})).createWritable();
  await writable.write(text);
  await writable.close();
}

/** Query. The names of the entries of a directory. */
async function namesIn(dir) {
  const names = [];
  for await (const [name] of dir.entries()) names.push(name);
  return names;
}

/** Query. The text of a file, or undefined when there is none. */
async function readFile(dir, name) {
  let handle;
  try { handle = await dir.getFileHandle(name); }
  catch (err) { if (err.name === "NotFoundError") return undefined; throw err; } // a missing file is an expected answer; anything else is a real failure
  return (await handle.getFile()).text();
}

export class StorageFolder {
  /** @param {FileSystemDirectoryHandle} root - the folder the player picked */
  constructor(root) { this.root = root; this.written = new Map(); }

  /** Query. The name of the folder, for the screen. */
  get name() { return this.root.name; }

  /**
   * Command (writes files). Writes a world into its folder: only the files whose text changed since this page last wrote them, then the files of squares the world no longer has are
   * removed, and `world.json` is written last.
   *
   * @param {object} meta - record.js meta; `meta.folderName` is the world's folder
   * @param {string} text - the save file's text
   * @returns {Promise<number>} how many files were written
   */
  async write(meta, text) {
    const files = toFiles(meta, text), dir = await this.root.getDirectoryHandle(meta.folderName, {create: true});
    const seen = this.written.get(meta.folderName) ?? new Map();
    this.written.set(meta.folderName, seen);
    let count = 0;
    const edits = await dir.getDirectoryHandle(EDITS_DIR, {create: true});
    /** Command (writes a file when its text changed). */
    const put = async (target, name, path) => {
      const content = files.get(path);
      if (seen.get(path) === content) return;
      await writeFile(target, name, content);
      seen.set(path, content); count++;
    };
    for (const path of files.keys()) {
      if (path === WORLD_FILE) continue;
      if (path.startsWith(`${EDITS_DIR}/`)) await put(edits, path.slice(EDITS_DIR.length + 1), path);
      else await put(dir, path, path);
    }
    const keep = new Set([...files.keys()].filter(p => p.startsWith(`${EDITS_DIR}/`)).map(p => p.slice(EDITS_DIR.length + 1)));
    for (const name of await namesIn(edits)) if (!keep.has(name)) { await edits.removeEntry(name); seen.delete(`${EDITS_DIR}/${name}`); count++; }
    await put(dir, WORLD_FILE, WORLD_FILE); // last: it says the files above are done
    return count;
  }

  /**
   * Query (reads files). The worlds in the folder: one entry per subfolder that has a `world.json`. A subfolder with a damaged `world.json` is listed in `broken` with the reason
   * (it is not skipped silently).
   *
   * @returns {Promise<{worlds: object[], broken: Array<{folderName: string, error: string}>}>} worlds: meta with `folderName` set
   */
  async list() {
    const worlds = [], broken = [];
    for await (const [name, handle] of this.root.entries()) {
      if (handle.kind !== "directory") continue;
      const text = await readFile(handle, WORLD_FILE);
      if (text === undefined) continue; // some other folder of the player's: not ours
      try { const {format, version, ...meta} = JSON.parse(text); worlds.push({...meta, folderName: name}); }
      catch (err) { broken.push({folderName: name, error: err.message}); }
    }
    return {worlds, broken};
  }

  /**
   * Query (reads files). One world's meta and save text, read from its folder. Throws, saying what is wrong, when the files are not a world.
   *
   * @param {string} folderName
   * @returns {Promise<{meta: object, text: string}>}
   */
  async read(folderName) {
    const dir = await this.root.getDirectoryHandle(folderName), files = {};
    for (const name of [WORLD_FILE, "state.json"]) { const text = await readFile(dir, name); if (text !== undefined) files[name] = text; }
    const edits = await dir.getDirectoryHandle(EDITS_DIR).catch(err => { if (err.name === "NotFoundError") return null; throw err; });
    if (edits) for (const name of await namesIn(edits)) files[`${EDITS_DIR}/${name}`] = await readFile(edits, name);
    const {meta, text} = fromFiles(files);
    return {meta: {...meta, folderName}, text};
  }

  /** Command (deletes files). Removes a world's folder and everything in it. The folder not being there is fine (nothing to remove). */
  async remove(folderName) {
    this.written.delete(folderName);
    try { await this.root.removeEntry(folderName, {recursive: true}); }
    catch (err) { if (err.name !== "NotFoundError") throw err; }
  }
}
