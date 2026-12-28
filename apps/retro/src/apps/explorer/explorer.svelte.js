/*
  Explorer helpers: sorting, type names, icon names and the clipboard shared by every Explorer window.
*/
import {fileType, extOf, joinPath, splitPath} from "../../os/vfs.js";

/** The file clipboard: {paths, cut} or null. One per page, shared by all Explorer windows (as the period shell did). */
export const clipboard = $state({current: null});

const TYPE_NAMES = {folder: "File Folder", text: "Text Document", image: "Picture", tune: "Tune", app: "Shortcut", page: "Web Page", link: "Internet Shortcut"};

/**
 * Pure function. The type column text for a node.
 *
 * Examples:
 *   typeName({name: "a.txt", kind: "file"})  // "Text Document"
 *   typeName({name: "x.sys", kind: "file"})  // "SYS File"
 *   typeName({name: "Music", kind: "dir"})   // "File Folder"
 */
export function typeName(node) {
  const type = fileType(node);
  if (type !== "unknown") return TYPE_NAMES[type];
  const ext = extOf(node.name);
  return ext ? `${ext.toUpperCase()} File` : "File";
}

/**
 * Pure function. Icon name for a node; app shortcuts use their program's icon (apps: the registry list).
 *
 * Examples:
 *   iconName({name: "a.png", kind: "file"}, [])                                  // "doc-image"
 *   iconName({name: "Calc.app", kind: "file", data: "calc"}, [{id: "calc", icon: "app-calc"}]) // "app-calc"
 *   iconName({name: "d", kind: "dir"}, [])                                       // "folder"
 */
export function iconName(node, apps) {
  const type = fileType(node);
  if (type === "folder") return "folder";
  if (type === "app") return apps.find(app => app.id === node.data)?.icon ?? "doc-unknown";
  return type === "unknown" ? "doc-unknown" : `doc-${type}`;
}

/**
 * Pure function. Display name: shortcuts hide their ".app".
 *
 * Examples:
 *   displayName({name: "Calculator.app", kind: "file"}) // "Calculator"
 *   displayName({name: "a.txt", kind: "file"})          // "a.txt"
 */
export function displayName(node) {
  return fileType(node) === "app" ? node.name.slice(0, -4) : node.name;
}

/**
 * Pure function. Sorted copy of nodes: folders first, then by key ("name" | "size" | "type" | "date"), ascending.
 * size(node) gives the byte size (passed in so this stays pure).
 *
 * Examples:
 *   sortNodes([{name: "b", kind: "file"}, {name: "A", kind: "dir"}, {name: "a", kind: "file"}], "name", () => 0).map(n => n.name) // ["A", "a", "b"]
 */
export function sortNodes(nodes, key, size) {
  const compare = {
    name: (a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: "base"}),
    size: (a, b) => size(a) - size(b),
    type: (a, b) => typeName(a).localeCompare(typeName(b)) || a.name.localeCompare(b.name),
    date: (a, b) => (a.modified ?? 0) - (b.modified ?? 0),
  }[key];
  return nodes.toSorted((a, b) => (a.kind === "dir") !== (b.kind === "dir") ? (a.kind === "dir" ? -1 : 1) : compare(a, b));
}

/**
 * Pure function. The folder chain from the root to a path, as [{name, path}].
 *
 * Examples:
 *   crumbs("/Documents/Old") // [{name: "", path: "/"}, {name: "Documents", path: "/Documents"}, {name: "Old", path: "/Documents/Old"}]
 */
export function crumbs(path) {
  const names = splitPath(path);
  return [{name: "", path: "/"}, ...names.map((name, i) => ({name, path: "/" + names.slice(0, i + 1).join("/")}))];
}

/**
 * Pure function. Every folder path under a tree node, depth first, with depth (for the folder tree pane).
 * Hidden folders (".bin") are left out.
 *
 * Examples:
 *   folderTree({kind: "dir", name: "", children: [{kind: "dir", name: "A", children: []}, {kind: "file", name: "x"}]}).map(f => f.path) // ["/", "/A"]
 */
export function folderTree(root, path = "/", depth = 0) {
  const own = [{path, name: root.name, depth}];
  for (const child of root.children ?? []) {
    if (child.kind === "dir" && !child.name.startsWith(".")) own.push(...folderTree(child, joinPath(path, child.name), depth + 1));
  }
  return own;
}

/**
 * Pure function. A date the period way.
 *
 * Examples:
 *   formatDate(0) // e.g. "1/1/1970 12:00 AM" (local time)
 */
export function formatDate(ms) {
  const date = new Date(ms);
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}`;
}
