/*
  Edit operations on the open document: the verbs behind the menus, the keyboard and the palette. Each one changes `doc`
  or `ui` and records one undo step (commit), so a command is one Ctrl+Z. They need no component state.
*/
import {defOf} from "../engine/registry.js";
import {doc, ui, commit, addNode, connect, deleteIds, fragmentOf, pasteFragment, nextId} from "./doc.svelte.js";
import {nodeBox, contentBounds, snap} from "./layout.js";
import {layerLayout} from "./autolayout.js";
import {squareUnit} from "./unit.js";

const FRAME_PADDING_SQUARES = 0.5;  // a group frame keeps its nodes half a square from its edge
const FRAME_TITLE_SQUARES = 0.5;    // and a title row of half a square above them
const TIDY_GAP_SQUARES = 1;         // gap between layers and between nodes after Tidy
export const FRAME_COLORS = 6;      // frame colours --frame-0 .. --frame-5 in app.css
export const NEW_COMMENT = {w: 4, h: 3};  // squares

let clipboard = null;  // the last copied fragment (JSON text); navigator.clipboard is unavailable on plain http

/** Query. Ids of the selected nodes only. */
export function selectedNodes() {
  const nodes = new Set(doc.nodes.map(node => node.id));
  return ui.selected.filter(id => nodes.has(id));
}

/** Query. The selected ids that are nodes, frames or comments (not cables). */
function selectedItems() {
  const items = new Set([...doc.nodes, ...doc.frames, ...doc.comments].map(item => item.id));
  return ui.selected.filter(id => items.has(id));
}

/** Command. Selects everything (nodes, frames and comments). */
export function selectAll() {
  ui.selected = [...doc.nodes, ...doc.frames, ...doc.comments].map(item => item.id);
}

/** Command. Copies the selection as JSON text into the app clipboard and, where the browser allows, the system clipboard. Returns the number of items. */
export function copySelection() {
  const items = selectedItems();
  if (!items.length) return 0;
  clipboard = JSON.stringify(fragmentOf($state.snapshot(doc), items));
  navigator.clipboard?.writeText(clipboard).catch(error => console.warn("The system clipboard refused the copy; the app clipboard still has it.", error));
  return items.length;
}

/** Command. Pastes the clipboard with its top-left at (x, y). Returns false when nothing was copied. */
export function pasteClipboard(x, y) {
  if (!clipboard) return false;
  const unit = squareUnit();
  pasteFragment(JSON.parse(clipboard), snap(x, unit / 2), snap(y, unit / 2));
  commit("Paste");
  return true;
}

/** Command. Deletes the selection (nodes, frames, comments, cables). */
export function deleteSelection() {
  if (!ui.selected.length) return false;
  deleteIds(ui.selected);
  commit("Delete");
  return true;
}

/** Command. Cuts: copies, then deletes. */
export function cutSelection() {
  if (!copySelection()) return false;
  return deleteSelection();
}

/** Command. Duplicates the selection one square down and right, keeping the links between the copies. */
export function duplicateSelection() {
  const items = selectedItems();
  if (!items.length) return false;
  const unit = squareUnit();
  const fragment = fragmentOf($state.snapshot(doc), items);
  const all = [...fragment.nodes, ...fragment.frames, ...fragment.comments];
  pasteFragment(fragment, Math.min(...all.map(item => item.x)) + unit, Math.min(...all.map(item => item.y)) + unit);  // pasteFragment puts the top-left corner of the whole set here
  commit("Duplicate");
  return true;
}

/** Command. Moves the selected nodes, frames and comments by a distance in squares (arrow keys). */
export function nudgeSelection(squaresX, squaresY) {
  const unit = squareUnit();
  const chosen = new Set(selectedItems());
  if (!chosen.size) return false;
  for (const item of [...doc.nodes, ...doc.frames, ...doc.comments]) if (chosen.has(item.id)) { item.x += squaresX * unit; item.y += squaresY * unit; }
  commit("Move");
  return true;
}

/** Command. Wraps the selected nodes in a titled frame (a group that moves its contents). Returns the frame, or null with no nodes selected. */
export function groupSelection(title = "Group") {
  const ids = selectedNodes();
  if (!ids.length) return null;
  const unit = squareUnit();
  const box = contentBounds({nodes: doc.nodes, frames: [], comments: []}, defOf, unit, new Set(ids));
  const pad = FRAME_PADDING_SQUARES * unit, titleHeight = FRAME_TITLE_SQUARES * unit;
  const frame = {id: nextId("f", [...doc.frames.map(f => f.id)]), x: box.x - pad, y: box.y - pad - titleHeight, w: box.w + 2 * pad, h: box.h + 2 * pad + titleHeight, title, color: doc.frames.length % FRAME_COLORS};
  doc.frames.push(frame);
  ui.selected = [frame.id];
  commit("Group");
  return frame;
}

/** Command. Removes the selected frames (their nodes stay). */
export function ungroupSelection() {
  const frames = ui.selected.filter(id => doc.frames.some(frame => frame.id === id));
  if (!frames.length) return false;
  deleteIds(frames);
  commit("Ungroup");
  return true;
}

/** Command. Adds a comment note at a world position and selects it. */
export function addComment(x, y, text = "") {
  const unit = squareUnit();
  const comment = {id: nextId("c", doc.comments.map(c => c.id)), x: snap(x, unit / 2), y: snap(y, unit / 2), w: NEW_COMMENT.w * unit, h: NEW_COMMENT.h * unit, text};
  doc.comments.push(comment);
  ui.selected = [comment.id];
  commit("Comment");
  return comment;
}

/**
 * Command. Adds a node of a type at a world position (centred on it), selects and views it. Optionally connects it to the end of a cable
 * that was dragged out of a port and dropped on empty canvas.
 *
 * @param {string} type
 * @param {number} x - World x of the node's centre
 * @param {number} y - World y of the node's top, minus half the header
 * @param {{nodeId: string, portId: string, side: "in"|"out"}|null} [pending] - The port the cable started from
 * @returns {object} the new node
 */
export function addNodeAt(type, x, y, pending = null) {
  const unit = squareUnit(), def = defOf(type), box = nodeBox(def, unit);
  const node = addNode(type, snap(x - box.width / 2, unit / 2), snap(y - box.header / 2, unit / 2));
  if (pending) {
    if (pending.side === "out") { const input = def.inputs[0]; if (input) connect(pending.nodeId, pending.portId, node.id, input.id); }
    else { const output = def.outputs.find(port => !port.hidden); if (output) connect(node.id, output.id, pending.nodeId, pending.portId); }
  }
  ui.selected = [node.id];
  if (def.outputs.some(port => !port.hidden) || type === "material") { ui.viewed = node.id; ui.viewedPort = null; }
  commit(`Add ${def.name}`);
  return node;
}

/** Command. Rearranges all nodes in layers by dependency (Tidy). Frames and comments stay where they are. */
export function tidyGraph() {
  if (!doc.nodes.length) return false;
  const unit = squareUnit();
  const boxes = new Map(doc.nodes.map(node => [node.id, nodeBox(defOf(node.type), unit)]));
  const positions = layerLayout(doc.nodes, doc.links, boxes, {gapX: TIDY_GAP_SQUARES * unit * 1.5, gapY: TIDY_GAP_SQUARES * unit, snap: unit / 2});
  const left = Math.min(...doc.nodes.map(node => node.x)), top = Math.min(...doc.nodes.map(node => node.y));
  for (const node of doc.nodes) { const at = positions.get(node.id); node.x = snap(at.x + left, unit / 2); node.y = snap(at.y + top, unit / 2); }
  commit("Tidy");
  return true;
}
