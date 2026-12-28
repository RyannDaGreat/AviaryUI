/*
 * Pure helpers for the explorer tree and quick-open lists.
 */
import {dirname, basename} from "./paths.js";

/**
 * Pure function. The visible rows of a folder tree: each folder's children follow it when it is expanded.
 *
 * @param {(dir: string) => {name: string, path: string, kind: "dir" | "file"}[]} list - Entries of one folder (Vfs.list)
 * @param {Set<string>} expanded - Paths of open folders
 * @param {string} [root]
 * @returns {{path: string, name: string, kind: "dir" | "file", depth: number}[]}
 *
 * @example
 * const fake = dir => ({"/": [{name: "src", path: "/src", kind: "dir"}, {name: "a.md", path: "/a.md", kind: "file"}], "/src": [{name: "x.js", path: "/src/x.js", kind: "file"}]})[dir];
 * treeRows(fake, new Set(["/src"])).map(row => `${row.depth}:${row.name}`) // ["0:src", "1:x.js", "0:a.md"]
 * treeRows(fake, new Set()).length // 2
 */
export function treeRows(list, expanded, root = "/", depth = 0) {
  return list(root).flatMap(entry => [{...entry, depth}, ...(entry.kind === "dir" && expanded.has(entry.path) ? treeRows(list, expanded, entry.path, depth + 1) : [])]);
}

/**
 * Pure function. The folders above a path, outermost first, excluding the root.
 *
 * @example ancestors("/a/b/c.txt") // ["/a", "/a/b"]
 * @example ancestors("/c.txt") // []
 */
export function ancestors(path) {
  const out = [];
  for (let dir = dirname(path); dir !== "/"; dir = dirname(dir)) out.unshift(dir);
  return out;
}

/**
 * Pure function. A name for a new file or folder that does not clash: "untitled.txt", "untitled-2.txt", ...
 *
 * @param {string} base - e.g. "untitled.txt"
 * @param {(name: string) => boolean} taken
 *
 * @example freeName("untitled.txt", name => name === "untitled.txt") // "untitled-2.txt"
 * @example freeName("notes", () => false) // "notes"
 */
export function freeName(base, taken) {
  if (!taken(base)) return base;
  const dot = base.lastIndexOf(".");
  const [stem, ext] = dot > 0 ? [base.slice(0, dot), base.slice(dot)] : [base, ""];
  for (let n = 2; ; n++) if (!taken(`${stem}-${n}${ext}`)) return `${stem}-${n}${ext}`;
}

/**
 * Pure function. A short description of a path for lists: its folder without the leading slash.
 *
 * @example folderLabel("/src/lib/a.js") // "src/lib"
 * @example folderLabel("/a.js") // ""
 */
export function folderLabel(path) {
  const dir = dirname(path);
  return dir === "/" ? "" : dir.slice(1);
}

/**
 * Pure function. Whether a name is allowed for a file or folder (no slashes, not empty, not "." or "..").
 *
 * @returns {string} "" when fine, else the reason
 *
 * @example nameProblem("a/b") // "A name cannot contain a slash"
 * @example nameProblem("main.js") // ""
 */
export function nameProblem(name) {
  if (!name.trim()) return "A name cannot be empty";
  if (name.includes("/")) return "A name cannot contain a slash";
  if (name === "." || name === "..") return `"${name}" is not a name`;
  return "";
}

export {basename};
