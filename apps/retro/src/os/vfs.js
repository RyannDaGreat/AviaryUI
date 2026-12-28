/*
  Virtual file system. A volume is a plain JSON tree, so a whole disk image is JSON.stringify of it:

    node = {name, kind: "dir", children: [node...], created, modified, pos?}
         | {name, kind: "file", data: string, created, modified, pos?}

  - `data` is text for text files (.txt, .tune, .url...), a data URL for pictures (.png), and the app id for app
    shortcuts (.app). The type of a file comes from its extension (see `extOf`, `fileType`).
  - `pos` is an optional {x, y} in screen pixels for icons on the desktop or in an icon-view folder.
  - Paths are absolute, "/" separated, case-insensitive on lookup, and do not include the volume:
    "/Documents/letter.txt". Each OS shows them its own way (see `displayPath`).
  - The deleted-items folder is "/.bin"; each node in it keeps `from`, the path it was deleted from.

  The volume objects live inside Svelte $state, so the commands below mutate them in place and the UI updates.
*/

export const BIN = "/.bin";

/**
 * Pure function. Splits an absolute path into its names; empty names are dropped.
 *
 * Examples:
 *   splitPath("/Documents/letter.txt") // ["Documents", "letter.txt"]
 *   splitPath("/")                     // []
 *   splitPath("Pictures//a.png")       // ["Pictures", "a.png"]
 */
export function splitPath(path) {
  return path.split("/").filter(Boolean);
}

/**
 * Pure function. Joins a folder path and a name.
 *
 * Examples:
 *   joinPath("/Documents", "a.txt") // "/Documents/a.txt"
 *   joinPath("/", "Pictures")       // "/Pictures"
 */
export function joinPath(dir, name) {
  return "/" + [...splitPath(dir), name].join("/");
}

/**
 * Pure function. The folder part of a path.
 *
 * Examples:
 *   dirname("/Documents/letter.txt") // "/Documents"
 *   dirname("/Pictures")             // "/"
 */
export function dirname(path) {
  return "/" + splitPath(path).slice(0, -1).join("/");
}

/**
 * Pure function. The last name of a path.
 *
 * Examples:
 *   basename("/Documents/letter.txt") // "letter.txt"
 *   basename("/")                     // ""
 */
export function basename(path) {
  return splitPath(path).at(-1) ?? "";
}

/**
 * Pure function. Lower-case extension of a file name, without the dot; "" when there is none.
 *
 * Examples:
 *   extOf("Song.TUNE")   // "tune"
 *   extOf("README")      // ""
 *   extOf("archive.tar.gz") // "gz"
 */
export function extOf(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * Pure function. A file name without its extension.
 *
 * Examples:
 *   stem("letter.txt") // "letter"
 *   stem("README")     // "README"
 */
export function stem(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Extension -> file type. Apps declare which types they open (see apps.js). */
export const FILE_TYPES = {
  txt: "text", log: "text", ini: "text", md: "text",
  png: "image", jpg: "image", jpeg: "image", gif: "image", bmp: "image",
  tune: "tune",
  app: "app",
  url: "link",
  htm: "page", html: "page",
};

/**
 * Pure function. File type of a node: "folder", or a FILE_TYPES value, or "unknown".
 *
 * Examples:
 *   fileType({name: "a.txt", kind: "file"})        // "text"
 *   fileType({name: "Music", kind: "dir"})         // "folder"
 *   fileType({name: "core.sys", kind: "file"})     // "unknown"
 */
export function fileType(node) {
  if (node.kind === "dir") return "folder";
  return FILE_TYPES[extOf(node.name)] ?? "unknown";
}

/**
 * Pure function. Finds the node at a path, or null. Lookup ignores case, like the period systems did.
 *
 * Examples:
 *   const root = mkdirNode("", [mkdirNode("Docs", [fileNode("a.txt", "hi")])]);
 *   findNode(root, "/docs/A.TXT").data // "hi"
 *   findNode(root, "/nope")            // null
 *   findNode(root, "/") === root       // true
 */
export function findNode(root, path) {
  let node = root;
  for (const name of splitPath(path)) {
    if (node.kind !== "dir") return null;
    node = node.children.find(child => child.name.toLowerCase() === name.toLowerCase());
    if (!node) return null;
  }
  return node;
}

/**
 * Near-pure function (reads the clock). A new folder node.
 *
 * Examples:
 *   mkdirNode("Music").kind // "dir"
 *   mkdirNode("Music", [fileNode("a.tune", "")]).children.length // 1
 */
export function mkdirNode(name, children = []) {
  const now = Date.now();
  return {name, kind: "dir", children, created: now, modified: now};
}

/**
 * Near-pure function (reads the clock). A new file node.
 *
 * Examples:
 *   fileNode("a.txt", "hello").data // "hello"
 */
export function fileNode(name, data = "", extra = {}) {
  const now = Date.now();
  return {name, kind: "file", data, created: now, modified: now, ...extra};
}

/**
 * Pure function. Size of a node in bytes: text length for files, the sum for folders.
 * A data URL counts its decoded bytes (3/4 of its base64 length).
 *
 * Examples:
 *   nodeSize(fileNode("a.txt", "hello")) // 5
 *   nodeSize(mkdirNode("d", [fileNode("a", "ab"), fileNode("b", "c")])) // 3
 */
export function nodeSize(node) {
  if (node.kind === "dir") return node.children.reduce((sum, child) => sum + nodeSize(child), 0);
  const comma = node.data.startsWith("data:") ? node.data.indexOf(",") : -1;
  return comma >= 0 ? Math.floor((node.data.length - comma - 1) * 3 / 4) : node.data.length;
}

/**
 * Pure function. A name that does not clash with any of `taken`, made by appending " (2)", " (3)"...
 * before the extension.
 *
 * Examples:
 *   uniqueName("New Folder", ["New Folder"])           // "New Folder (2)"
 *   uniqueName("a.txt", ["a.txt", "a (2).txt"])         // "a (3).txt"
 *   uniqueName("b.txt", ["a.txt"])                      // "b.txt"
 */
export function uniqueName(name, taken) {
  const lower = new Set(taken.map(n => n.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  const ext = extOf(name), base = stem(name);
  for (let i = 2; ; i++) {
    const candidate = ext ? `${base} (${i}).${ext}` : `${base} (${i})`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * Pure function. Characters a file name may not hold, from the strictest period system (":" was the classic
 * folder separator, "/" ours). Returns the first offending character, or null.
 *
 * Examples:
 *   badNameChar("notes.txt") // null
 *   badNameChar("a/b")       // "/"
 */
export function badNameChar(name) {
  return name.match(/[\/\\:*?"<>|]/)?.[0] ?? null;
}

/**
 * Pure function. Formats a byte count the period way.
 *
 * Examples:
 *   formatSize(512)     // "512 bytes"
 *   formatSize(2048)    // "2 KB"
 *   formatSize(3145728) // "3.0 MB"
 */
export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Pure function. A path as a given OS shows it.
 *
 * Args:
 *   path (string): internal path, "/Documents/a.txt"
 *   style (object): {drive: "C:"} for a drive-letter system, or {volume: "Pebble HD"} for a colon-separated one
 *
 * Examples:
 *   displayPath("/Documents/a.txt", {drive: "C:"})        // "C:\\Documents\\a.txt"
 *   displayPath("/", {drive: "C:"})                       // "C:\\"
 *   displayPath("/Documents/a.txt", {volume: "Pebble HD"}) // "Pebble HD:Documents:a.txt"
 */
export function displayPath(path, style) {
  const names = splitPath(path);
  if (style.drive) return style.drive + "\\" + names.join("\\");
  return [style.volume, ...names].join(":");
}

/**
 * Command. Returns the folder at `path`, creating missing folders on the way (like mkdir -p).
 * Throws if a file is in the way.
 */
export function ensureDir(root, path) {
  let node = root;
  for (const name of splitPath(path)) {
    if (node.kind !== "dir") throw new Error(`Not a folder: ${name}`);
    let next = node.children.find(child => child.name.toLowerCase() === name.toLowerCase());
    if (!next) { next = mkdirNode(name); node.children.push(next); node.modified = Date.now(); }
    node = next;
  }
  if (node.kind !== "dir") throw new Error(`Not a folder: ${path}`);
  return node;
}

/**
 * Command. Writes `data` to the file at `path`, creating it (and its folders) or replacing its data.
 * Returns the file node.
 */
export function writeFile(root, path, data) {
  const dir = ensureDir(root, dirname(path));
  const name = basename(path);
  if (badNameChar(name)) throw new Error(`A file name cannot contain ${badNameChar(name)}`);
  let node = dir.children.find(child => child.name.toLowerCase() === name.toLowerCase());
  if (node?.kind === "dir") throw new Error(`A folder named ${name} already exists`);
  if (node) { node.data = data; node.modified = Date.now(); }
  else { node = fileNode(name, data); dir.children.push(node); }
  dir.modified = Date.now();
  return node;
}

/**
 * Command. Removes the node at `path` from its folder and returns it (null if missing). Does not use the bin.
 */
export function detach(root, path) {
  const parent = findNode(root, dirname(path));
  if (!parent || parent.kind !== "dir") return null;
  const index = parent.children.findIndex(child => child.name.toLowerCase() === basename(path).toLowerCase());
  if (index < 0) return null;
  parent.modified = Date.now();
  return parent.children.splice(index, 1)[0];
}

/**
 * Command. Puts `node` into the folder at `dirPath`, renaming it if the name is taken. Returns the new path.
 */
export function attach(root, dirPath, node) {
  const dir = ensureDir(root, dirPath);
  node.name = uniqueName(node.name, dir.children.map(child => child.name));
  dir.children.push(node);
  dir.modified = Date.now();
  return joinPath(dirPath, node.name);
}

/**
 * Pure function. A deep copy of a node (structuredClone keeps it plain JSON).
 *
 * Examples:
 *   const a = fileNode("a.txt", "x"); cloneNode(a) !== a // true
 */
export function cloneNode(node) {
  return structuredClone($stateSnapshotSafe(node));
}

/** Pure function. A plain copy of a possibly-proxied object, so structuredClone accepts it. */
function $stateSnapshotSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Pure function. True if `inner` is `outer` or inside it.
 *
 * Examples:
 *   isInside("/A/B/c.txt", "/A") // true
 *   isInside("/AB", "/A")        // false
 *   isInside("/A", "/A")         // true
 */
export function isInside(inner, outer) {
  const a = splitPath(inner.toLowerCase()), b = splitPath(outer.toLowerCase());
  return b.length <= a.length && b.every((name, i) => a[i] === name);
}
