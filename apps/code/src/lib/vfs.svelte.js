/*
 * The virtual file system of one workspace: an in-memory tree of files (text or bytes) and directories, keyed by absolute
 * path ("/" is the workspace root). Persistence (IndexedDB), disk sync and editor buffers live in workspace.svelte.js;
 * this module only holds the tree, reports changes, and is the API the terminal, runtimes and preview read.
 *
 * Change events, passed to onChange listeners after the tree changed:
 *   {type: "write", path}          a file was created or its content replaced
 *   {type: "mkdir", path}          a directory was created
 *   {type: "remove", path}         a file or a directory (with everything in it) was removed
 *   {type: "rename", from, to}     a file or directory moved (everything inside moved with it)
 *   {type: "reset"}                the whole tree was replaced (another workspace was opened)
 */
import {normalize, dirname, basename, isInside} from "./paths.js";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/**
 * Pure function. Whether bytes look like text: valid UTF-8 with no NUL bytes in the first 8000 bytes (the heuristic Git uses).
 *
 * @param {Uint8Array} bytes
 * @returns {boolean}
 *
 * @example looksLikeText(new TextEncoder().encode("hello")) // true
 * @example looksLikeText(new Uint8Array([137, 80, 78, 71, 0, 0])) // false (a PNG header)
 */
export function looksLikeText(bytes) {
  const GIT_SNIFF_LENGTH = 8000;  // Git's binary sniff window
  const head = bytes.subarray(0, GIT_SNIFF_LENGTH);
  if (head.includes(0)) return false;
  try { new TextDecoder("utf-8", {fatal: true}).decode(head.length < bytes.length ? bytes.subarray(0, GIT_SNIFF_LENGTH - 4) : head); return true; }
  catch (error) { if (error instanceof TypeError) return false; throw error; }  // TypeError = invalid UTF-8, the expected answer for binary files
}

export class Vfs {
  /** Bumps on every change; read it in a Svelte $derived/$effect to re-run when the tree changes. */
  version = $state(0);
  #entries = new Map();  // path -> {kind: "dir"} | {kind: "file", data: string | Uint8Array, mtime: number}
  #listeners = new Set();

  /**
   * @param {Record<string, string | Uint8Array>} [files] - Initial files by absolute path
   * @param {string[]} [dirs] - Extra (possibly empty) directories
   */
  constructor(files = {}, dirs = []) {
    this.#load(files, dirs);
  }

  /** Command. Fill the tree without emitting events. */
  #load(files, dirs) {
    this.#entries = new Map([["/", {kind: "dir"}]]);
    for (const dir of dirs) this.#ensureDir(normalize(dir));
    for (const [path, data] of Object.entries(files)) {
      const at = normalize(path);
      this.#ensureDir(dirname(at));
      this.#entries.set(at, {kind: "file", data, mtime: Date.now()});
    }
  }

  /** Command. Create a directory and its parents (no event). Throws if a file is in the way. */
  #ensureDir(path) {
    const entry = this.#entries.get(path);
    if (entry?.kind === "dir") return;
    if (entry) throw new Error(`Not a directory: ${path}`);
    this.#ensureDir(dirname(path));
    this.#entries.set(path, {kind: "dir"});
  }

  /** Command. Bump the version and tell every listener. */
  #emit(event) {
    this.version++;
    for (const listener of this.#listeners) listener(event);
  }

  /** Query. Whether a file or directory exists at the path. */
  exists(path) { return this.#entries.has(normalize(path)); }
  /** Query. Whether the path is a directory. */
  isDir(path) { return this.#entries.get(normalize(path))?.kind === "dir"; }
  /** Query. Whether the path is a file. */
  isFile(path) { return this.#entries.get(normalize(path))?.kind === "file"; }

  /** Query. The file entry at a path; throws a readable error when it is missing or a directory. */
  #file(path) {
    const at = normalize(path), entry = this.#entries.get(at);
    if (!entry) throw new Error(`No such file: ${at}`);
    if (entry.kind !== "file") throw new Error(`Is a directory: ${at}`);
    return entry;
  }

  /** Query. A file's content as text (bytes are decoded as UTF-8). */
  read(path) {
    const {data} = this.#file(path);
    return typeof data === "string" ? data : decoder.decode(data);
  }

  /** Query. A file's content as bytes (text is encoded as UTF-8). */
  readBytes(path) {
    const {data} = this.#file(path);
    return typeof data === "string" ? encoder.encode(data) : data;
  }

  /** Query. A file's stored content as it is: a string for text files, a Uint8Array for binary ones. */
  raw(path) { return this.#file(path).data; }

  /** Query. Whether a file holds text (a string, or bytes that look like text). */
  isText(path) {
    const {data} = this.#file(path);
    return typeof data === "string" || looksLikeText(data);
  }

  /** Query. A file's size in bytes and its modification time. */
  stat(path) {
    const at = normalize(path), entry = this.#entries.get(at);
    if (!entry) throw new Error(`No such file or directory: ${at}`);
    if (entry.kind === "dir") return {kind: "dir", size: 0, mtime: 0};
    return {kind: "file", size: typeof entry.data === "string" ? encoder.encode(entry.data).length : entry.data.length, mtime: entry.mtime};
  }

  /**
   * Query. The entries directly inside a directory: directories first, then files, each alphabetical (case-insensitive).
   *
   * @returns {{name: string, path: string, kind: "dir" | "file"}[]}
   */
  list(dir = "/") {
    const at = normalize(dir);
    if (!this.isDir(at)) throw new Error(`Not a directory: ${at}`);
    const out = [];
    for (const [path, entry] of this.#entries) if (path !== "/" && dirname(path) === at) out.push({name: basename(path), path, kind: entry.kind});
    return out.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, undefined, {sensitivity: "base", numeric: true}) : a.kind === "dir" ? -1 : 1));
  }

  /** Query. Every file path in the workspace, sorted. */
  files() {
    return [...this.#entries].filter(([, entry]) => entry.kind === "file").map(([path]) => path).sort();
  }

  /** Query. Every directory path except "/", sorted. */
  dirs() {
    return [...this.#entries].filter(([path, entry]) => entry.kind === "dir" && path !== "/").map(([path]) => path).sort();
  }

  /** Query. A plain copy of every file: {path: string | Uint8Array}. The runtimes and the preview read this. */
  snapshot() {
    return Object.fromEntries(this.files().map(path => [path, this.#entries.get(path).data]));
  }

  /** Command. Create or replace a file (parents are created). Emits "write". */
  write(path, data) {
    const at = normalize(path);
    if (this.isDir(at)) throw new Error(`Is a directory: ${at}`);
    if (typeof data !== "string" && !(data instanceof Uint8Array)) throw new TypeError(`File data must be a string or Uint8Array: ${at}`);
    this.#ensureDir(dirname(at));
    this.#entries.set(at, {kind: "file", data, mtime: Date.now()});
    this.#emit({type: "write", path: at});
  }

  /** Command. Create a directory and its parents. Emits "mkdir" (also when it already existed, harmlessly). */
  mkdir(path) {
    const at = normalize(path);
    this.#ensureDir(at);
    this.#emit({type: "mkdir", path: at});
  }

  /** Command. Remove a file, or a directory and everything in it. Emits "remove". */
  remove(path) {
    const at = normalize(path);
    if (at === "/") throw new Error("Cannot remove the workspace root");
    if (!this.#entries.has(at)) throw new Error(`No such file or directory: ${at}`);
    for (const key of [...this.#entries.keys()]) if (isInside(key, at)) this.#entries.delete(key);
    this.#emit({type: "remove", path: at});
  }

  /** Command. Move a file or directory (with its contents) to a new path. Throws if the target exists. Emits "rename". */
  rename(from, to) {
    const a = normalize(from), b = normalize(to);
    if (a === b) return;
    if (!this.#entries.has(a)) throw new Error(`No such file or directory: ${a}`);
    if (this.#entries.has(b)) throw new Error(`Already exists: ${b}`);
    if (isInside(b, a)) throw new Error(`Cannot move ${a} into itself`);
    this.#ensureDir(dirname(b));
    for (const [key, entry] of [...this.#entries]) {
      if (!isInside(key, a)) continue;
      this.#entries.delete(key);
      this.#entries.set(b + key.slice(a.length), entry);
    }
    this.#emit({type: "rename", from: a, to: b});
  }

  /** Command. Replace the whole tree (another workspace). Emits "reset". */
  reset(files = {}, dirs = []) {
    this.#load(files, dirs);
    this.#emit({type: "reset"});
  }

  /**
   * Command. Listen to changes (see the event list at the top of this file).
   *
   * @param {(event: object) => void} listener
   * @returns {() => void} Unsubscribe
   */
  onChange(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}
