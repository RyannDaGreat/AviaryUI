/*
  Pure helpers for desktop icons, shared by every shell: icon names and labels for disk nodes, the icon grid,
  rubber-band hit tests, arrow-key navigation, and the clock text. Screen coordinates throughout.
*/
import {fileType, stem, extOf, FILE_TYPES, nodeSize, formatSize} from "../../os/vfs.js";
import {appById} from "../../os/apps.js";

/**
 * Pure function. The icon name for a disk node: an app shortcut shows its program's icon, a folder "folder",
 * a file "doc-<type>".
 *
 * Examples:
 *   iconForNode({name: "Calc.app", kind: "file", data: "calc"}) // "app-calc"
 *   iconForNode({name: "Music", kind: "dir"})                   // "folder"
 *   iconForNode({name: "a.txt", kind: "file", data: ""})        // "doc-text"
 *   iconForNode({name: "x.sys", kind: "file", data: ""})        // "doc-unknown"
 */
export function iconForNode(node) {
  const type = fileType(node);
  if (type === "app") return appById(node.data)?.icon ?? "doc-unknown";
  if (type === "folder") return "folder";
  return `doc-${type}`;
}

/**
 * Pure function. True for shortcut-like files (program shortcuts and web links), which get the shortcut arrow.
 *
 * Examples:
 *   isShortcut({name: "Jotter.app", kind: "file"}) // true
 *   isShortcut({name: "a.txt", kind: "file"})      // false
 */
export function isShortcut(node) {
  return node.kind === "file" && ["app", "link"].includes(fileType(node));
}

/**
 * Pure function. The name an icon shows. hideKnown hides the extension of every known file type (the 95-style
 * default); otherwise only program shortcuts lose theirs.
 *
 * Examples:
 *   iconLabel({name: "Read Me.txt", kind: "file"}, true)  // "Read Me"
 *   iconLabel({name: "Read Me.txt", kind: "file"}, false) // "Read Me.txt"
 *   iconLabel({name: "Jotter.app", kind: "file"}, false)  // "Jotter"
 *   iconLabel({name: "core.sys", kind: "file"}, true)     // "core.sys"
 *   iconLabel({name: "v1.0", kind: "dir"}, true)          // "v1.0"
 */
export function iconLabel(node, hideKnown) {
  if (node.kind === "dir") return node.name;
  const ext = extOf(node.name);
  const hide = ext === "app" || (hideKnown && ext in FILE_TYPES);
  return hide ? stem(node.name) : node.name;
}

/**
 * Pure function. The full file name for a label the user typed, putting back an extension the label hid.
 *
 * Examples:
 *   nameFromLabel("Letter", "Read Me.txt", "Read Me")      // "Letter.txt"
 *   nameFromLabel("notes.md", "Read Me.txt", "Read Me.txt") // "notes.md"
 *   nameFromLabel("Songs", "Music", "Music")                // "Songs"
 */
export function nameFromLabel(typed, oldName, oldLabel) {
  return oldLabel === oldName ? typed : typed + oldName.slice(oldLabel.length);
}

/**
 * Pure function. The slots of an icon grid, column by column: from the top-left corner going down, or with
 * fromRight from the top-right corner going down and then leftwards.
 *
 * Args:
 *   area ({x, y, w, h}): the desktop's work area
 *   cell ({w, h}): one grid cell
 *   margin (number): px between the area's edge and the first cell
 *   fromRight (boolean): fill from the right edge
 *
 * Returns:
 *   {x, y}[]  top-left corners of the cells
 *
 * Examples:
 *   gridSlots({x: 0, y: 0, w: 200, h: 160}, {w: 75, h: 70}, 5, false) // [{x: 5, y: 5}, {x: 5, y: 75}, {x: 80, y: 5}, {x: 80, y: 75}]
 *   gridSlots({x: 0, y: 20, w: 100, h: 80}, {w: 60, h: 60}, 10, true)  // [{x: 30, y: 30}]
 */
export function gridSlots(area, cell, margin, fromRight) {
  const cols = Math.max(1, Math.floor((area.w - 2 * margin) / cell.w));
  const rows = Math.max(1, Math.floor((area.h - 2 * margin) / cell.h));
  const slots = [];
  for (let c = 0; c < cols; c++) {
    const x = fromRight ? area.x + area.w - margin - (c + 1) * cell.w : area.x + margin + c * cell.w;
    for (let r = 0; r < rows; r++) slots.push({x, y: area.y + margin + r * cell.h});
  }
  return slots;
}

/**
 * Pure function. Index of the slot nearest to a point (by the distance between top-left corners).
 *
 * Examples:
 *   nearestSlot({x: 70, y: 10}, [{x: 5, y: 5}, {x: 80, y: 5}]) // 1
 */
export function nearestSlot(pos, slots) {
  let best = 0, bestDistance = Infinity;
  slots.forEach((slot, i) => {
    const distance = (slot.x - pos.x) ** 2 + (slot.y - pos.y) ** 2;
    if (distance < bestDistance) { best = i; bestDistance = distance; }
  });
  return best;
}

/**
 * Pure function. Where every icon sits. Icons with a saved `pos` stay there; an icon with `corner: "bottom"` goes
 * to the last slot of the first column, `corner: "end"` to the very last slot; the rest fill the free slots in order.
 *
 * Args:
 *   entries ({id, pos?, corner?: "bottom"|"end"}[]): icons in display order
 *   slots ({x, y}[]): from gridSlots
 *   rows (number): slots per column (for the corner slot)
 *
 * Returns:
 *   Map id -> {x, y}
 *
 * Examples:
 *   const slots = [{x: 0, y: 0}, {x: 0, y: 70}, {x: 75, y: 0}, {x: 75, y: 70}];
 *   [...layoutIcons([{id: "a"}, {id: "b", pos: {x: 3, y: 1}}, {id: "c"}], slots, 2).values()]
 *   // [{x: 0, y: 70}, {x: 3, y: 1}, {x: 75, y: 0}]
 *   layoutIcons([{id: "t", corner: "bottom"}, {id: "a"}], slots, 2).get("t") // {x: 0, y: 70}
 *   layoutIcons([{id: "t", corner: "end"}], slots, 2).get("t")               // {x: 75, y: 70}
 */
export function layoutIcons(entries, slots, rows) {
  const taken = new Set(), placed = new Map();
  for (const entry of entries) if (entry.pos) taken.add(nearestSlot(entry.pos, slots));
  for (const entry of entries) {
    if (entry.pos || !entry.corner) continue;
    const corner = entry.corner === "end" ? slots.length - 1 : Math.min(rows, slots.length) - 1;
    placed.set(entry.id, slots[corner]);
    taken.add(corner);
  }
  let next = 0;
  for (const entry of entries) {
    if (entry.pos) { placed.set(entry.id, entry.pos); continue; }
    if (placed.has(entry.id)) continue;
    while (taken.has(next) && next < slots.length) next++;
    const slot = slots[Math.min(next, slots.length - 1)];
    taken.add(next);
    placed.set(entry.id, slot);
  }
  return new Map(entries.map(entry => [entry.id, placed.get(entry.id)]));
}

/**
 * Pure function. Snaps positions to free grid slots, in the given order ("Line up Icons" / "Clean Up").
 *
 * Examples:
 *   snapAll([["a", {x: 70, y: 3}], ["b", {x: 72, y: 2}]], [{x: 0, y: 0}, {x: 75, y: 0}, {x: 75, y: 70}])
 *   // Map {"a" => {x: 75, y: 0}, "b" => {x: 75, y: 70}}
 */
export function snapAll(positions, slots) {
  const free = slots.map((slot, i) => ({slot, i})), out = new Map();
  for (const [id, pos] of positions) {
    if (!free.length) { out.set(id, pos); continue; }
    const best = nearestSlot(pos, free.map(f => f.slot));
    out.set(id, free[best].slot);
    free.splice(best, 1);
  }
  return out;
}

/**
 * Pure function. The box between two corner points.
 *
 * Examples:
 *   boxBetween({x: 50, y: 10}, {x: 20, y: 40}) // {x: 20, y: 10, w: 30, h: 30}
 */
export function boxBetween(a, b) {
  return {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y)};
}

/**
 * Pure function. True if two boxes overlap.
 *
 * Examples:
 *   overlaps({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10})  // true
 *   overlaps({x: 0, y: 0, w: 10, h: 10}, {x: 10, y: 0, w: 5, h: 5})   // false
 */
export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Pure function. True if a point is inside a box.
 *
 * Examples:
 *   contains({x: 0, y: 0, w: 10, h: 10}, {x: 3, y: 9}) // true
 *   contains({x: 0, y: 0, w: 10, h: 10}, {x: 11, y: 9}) // false
 */
export function contains(box, point) {
  return point.x >= box.x && point.x < box.x + box.w && point.y >= box.y && point.y < box.y + box.h;
}

/**
 * Pure function. The icon an arrow key moves to: the nearest one in that direction (closer in line counts more),
 * or `fromId` when there is none.
 *
 * Args:
 *   positions (Map id -> {x, y})
 *   fromId (string): current icon
 *   key ("ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight")
 *
 * Examples:
 *   const p = new Map([["a", {x: 0, y: 0}], ["b", {x: 0, y: 70}], ["c", {x: 75, y: 0}]]);
 *   neighbour(p, "a", "ArrowDown")  // "b"
 *   neighbour(p, "a", "ArrowRight") // "c"
 *   neighbour(p, "a", "ArrowUp")    // "a"
 */
export function neighbour(positions, fromId, key) {
  const from = positions.get(fromId);
  const [dx, dy] = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[key];
  let best = fromId, bestScore = Infinity;
  for (const [id, pos] of positions) {
    const along = (pos.x - from.x) * dx + (pos.y - from.y) * dy;
    const across = Math.abs((pos.x - from.x) * dy) + Math.abs((pos.y - from.y) * dx);
    if (id === fromId || along <= 0) continue;
    const score = along + 2 * across;
    if (score < bestScore) { best = id; bestScore = score; }
  }
  return best;
}

/**
 * Pure function. The tray clock's text.
 *
 * Examples:
 *   clockText(new Date(2026, 0, 5, 15, 7), false) // "3:07 PM"
 *   clockText(new Date(2026, 0, 5, 0, 30), false) // "12:30 AM"
 *   clockText(new Date(2026, 0, 5, 9, 5), true)   // "09:05"
 */
export function clockText(date, h24) {
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (h24) return `${String(date.getHours()).padStart(2, "0")}:${minutes}`;
  const hour = date.getHours() % 12 || 12;
  return `${hour}:${minutes} ${date.getHours() < 12 ? "AM" : "PM"}`;
}

/**
 * Pure function. A long date, as the clock's tooltip shows it.
 *
 * Examples:
 *   longDate(new Date(2026, 11, 21)) // "Monday, December 21, 2026"
 */
export function longDate(date) {
  return date.toLocaleDateString("en-US", {weekday: "long", year: "numeric", month: "long", day: "numeric"});
}

/**
 * Pure function. The text of a Properties box for a disk node.
 *
 * Args:
 *   node: the vfs node
 *   where (string): its folder as the system shows paths
 *   typeName (string): how the system names its type ("Text Document")
 *
 * Examples:
 *   propertiesText({name: "a.txt", kind: "file", data: "hello", created: 0, modified: 0}, "C:\\Desktop", "Text Document")
 *     .startsWith("a.txt\n\nType:\tText Document\nLocation:\tC:\\Desktop\nSize:\t5 bytes") // true
 */
export function propertiesText(node, where, typeName) {
  const when = time => new Date(time).toLocaleString("en-US", {dateStyle: "long", timeStyle: "short"});
  const size = node.kind === "dir"
    ? `${formatSize(nodeSize(node))}, ${node.children.length} item${node.children.length === 1 ? "" : "s"}`
    : formatSize(nodeSize(node));
  return `${node.name}\n\nType:\t${typeName}\nLocation:\t${where}\nSize:\t${size}\nCreated:\t${when(node.created)}\nModified:\t${when(node.modified)}`;
}

/** File type -> the name a Properties box gives it. */
export const TYPE_NAMES = {
  folder: "File Folder", text: "Text Document", image: "Picture", tune: "Tune", app: "Program Shortcut",
  link: "Internet Shortcut", page: "Web Page", unknown: "File",
};
