/*
  The open graph document, the editor selection, and undo/redo.

  Document format (also the saved file, see io.js):
  {
    format: "penguin-nodes", version: 1, name,
    nodes:    [{id, type, x, y, params, label?}],
    links:    [{id, from, fromPort, to, toPort}],          // one link per input port
    frames:   [{id, x, y, w, h, title, color}],             // groups: drawn behind nodes, move what they contain
    comments: [{id, x, y, w, h, text}],
    settings: {resolution, seed},
    view:     {zoom, panX, panY}                            // last canvas view (restored on load)
  }
  Every edit mutates `doc` in place, then calls commit(label) once the gesture ends; undo restores whole snapshots
  (documents are small, so snapshots are simpler and safer than inverse operations).
*/
import {defOf, defaultParams} from "../engine/registry.js";
import {wouldCycle, topoOrder} from "../engine/graph-math.js";

export const FORMAT = "penguin-nodes";
export const VERSION = 1;
export const RESOLUTIONS = [256, 512, 1024, 2048];  // working resolutions; exports go higher (export.js)
const DEFAULT_RESOLUTION = 512;

/**
 * Pure function. A new empty document.
 *
 * @param {string} [name]
 * @returns {object}
 *
 * @example emptyDoc().nodes // []
 * @example emptyDoc("Bricks").name // "Bricks"
 */
export function emptyDoc(name = "Untitled") {
  return {format: FORMAT, version: VERSION, name, nodes: [], links: [], frames: [], comments: [], settings: {resolution: DEFAULT_RESOLUTION, seed: 0}, view: null};
}

/**
 * Pure function. A document checked and completed with defaults (params added by newer node versions, missing lists).
 * Throws with a clear message for files that are not Penguin Nodes graphs or name unknown node types.
 *
 * @param {object} raw - Parsed JSON
 * @returns {object}
 *
 * @example normalizeDoc({format: "penguin-nodes", nodes: [{id: "n1", type: "perlin", x: 0, y: 0, params: {}}]}).nodes[0].params.scale // 8
 */
export function normalizeDoc(raw) {
  if (raw?.format !== FORMAT) throw new Error("This file is not a Penguin Nodes graph (format field missing).");
  for (const list of ["nodes", "links", "frames", "comments"]) if (raw[list] !== undefined && !Array.isArray(raw[list])) throw new Error(`This file is damaged: "${list}" should be a list.`);
  const doc = {...emptyDoc(raw.name ?? "Untitled"), ...raw};
  doc.settings = {...emptyDoc().settings, ...raw.settings};
  doc.nodes = (raw.nodes ?? []).map(node => ({...node, params: {...defaultParams(defOf(node.type)), ...node.params}}));
  const ids = new Set(doc.nodes.map(node => node.id));
  doc.links = (raw.links ?? []).filter(link => ids.has(link.from) && ids.has(link.to));
  doc.frames = raw.frames ?? [];
  doc.comments = raw.comments ?? [];
  topoOrder(doc.nodes, doc.links);  // throws on a cycle, so opening a broken file fails loudly
  return doc;
}

export const doc = $state(emptyDoc());

/** Editor state that is not saved: selection (ids of nodes, frames and comments) and which node the views show. */
export const ui = $state({selected: [], viewed: null, viewedPort: null, dirty: false, fileName: null});

/** Undo history: JSON snapshots; `index` points at the current one. */
const history = {stack: [], index: -1, labels: []};
export const historyState = $state({canUndo: false, canRedo: false, undoLabel: "", redoLabel: ""});

/** Command. Refreshes the reactive undo/redo flags. */
function syncHistory() {
  historyState.canUndo = history.index > 0;
  historyState.canRedo = history.index < history.stack.length - 1;
  historyState.undoLabel = history.labels[history.index] ?? "";
  historyState.redoLabel = history.labels[history.index + 1] ?? "";
}

/** Query. The saved part of the document as JSON (view excluded: panning is not an edit). */
function snapshot() {
  const {view, ...rest} = $state.snapshot(doc);
  return JSON.stringify(rest);
}

/** Command. Records the current document as one undo step (skipped when nothing changed). */
export function commit(label) {
  const json = snapshot();
  if (history.stack[history.index] === json) return;
  history.stack.length = history.index + 1;
  history.labels.length = history.index + 1;
  history.stack.push(json);
  history.labels.push(label);
  history.index++;
  if (history.index > 0) ui.dirty = true;
  syncHistory();
}

/** Command. Replaces the document (open, new, demo) and starts a fresh history. */
export function replaceDoc(next, fileName = null) {
  const normalized = normalizeDoc(next);
  for (const key of Object.keys(doc)) delete doc[key];
  Object.assign(doc, normalized);
  ui.selected = [];
  ui.viewed = doc.nodes.find(node => node.type === "material")?.id ?? doc.nodes.at(-1)?.id ?? null;
  ui.viewedPort = null;
  ui.fileName = fileName;
  history.stack = []; history.labels = []; history.index = -1;
  commit("Open");
  ui.dirty = false;
}

/** Command. Restores a snapshot into the live document, keeping the canvas view. */
function restore(json) {
  const view = doc.view;
  const next = JSON.parse(json);
  for (const key of Object.keys(doc)) delete doc[key];
  Object.assign(doc, next, {view});
  const ids = new Set(doc.nodes.map(node => node.id));
  ui.selected = ui.selected.filter(id => ids.has(id) || doc.frames.some(f => f.id === id) || doc.comments.some(c => c.id === id));
  if (!ids.has(ui.viewed)) ui.viewed = null;
  ui.dirty = true;
}

/** Command. Steps back one edit. */
export function undo() {
  if (history.index <= 0) return;
  history.index--;
  restore(history.stack[history.index]);
  syncHistory();
}

/** Command. Steps forward one edit. */
export function redo() {
  if (history.index >= history.stack.length - 1) return;
  history.index++;
  restore(history.stack[history.index]);
  syncHistory();
}

/**
 * Pure function. The next free id with a prefix, given the ids in use.
 *
 * @param {string} prefix
 * @param {Iterable<string>} used
 * @returns {string}
 *
 * @example nextId("n", ["n1", "n7", "l2"]) // "n8"
 * @example nextId("f", []) // "f1"
 */
export function nextId(prefix, used) {
  let max = 0;
  for (const id of used) if (id.startsWith(prefix)) max = Math.max(max, Number(id.slice(prefix.length)) || 0);
  return `${prefix}${max + 1}`;
}

/** Query. Every id in the document. */
function allIds() {
  return [...doc.nodes, ...doc.links, ...doc.frames, ...doc.comments].map(item => item.id);
}

/** Command. Adds a node with default params at a world position; returns it. Caller commits. */
export function addNode(type, x, y, params = null) {
  const def = defOf(type);
  const node = {id: nextId("n", allIds()), type, x, y, params: params ?? defaultParams(def)};
  doc.nodes.push(node);
  return doc.nodes.at(-1);
}

/**
 * Command. Connects an output to an input, replacing the input's old link. Returns false (and changes nothing) when the
 * link would make a cycle. Caller commits.
 */
export function connect(from, fromPort, to, toPort) {
  if (wouldCycle(doc.links, from, to)) return false;
  doc.links = doc.links.filter(link => !(link.to === to && link.toPort === toPort));
  doc.links.push({id: nextId("l", allIds()), from, fromPort, to, toPort});
  return true;
}

/** Command. Removes the link into an input, if any; returns it. Caller commits. */
export function disconnectInput(to, toPort) {
  const link = doc.links.find(l => l.to === to && l.toPort === toPort);
  if (link) doc.links = doc.links.filter(l => l !== link);
  return link ?? null;
}

/** Command. Deletes nodes, frames and comments by id, with the links that touch the nodes. Caller commits. */
export function deleteIds(ids) {
  const gone = new Set(ids);
  doc.nodes = doc.nodes.filter(node => !gone.has(node.id));
  doc.links = doc.links.filter(link => !gone.has(link.from) && !gone.has(link.to) && !gone.has(link.id));
  doc.frames = doc.frames.filter(frame => !gone.has(frame.id));
  doc.comments = doc.comments.filter(comment => !gone.has(comment.id));
  ui.selected = ui.selected.filter(id => !gone.has(id));
  if (gone.has(ui.viewed)) ui.viewed = null;
}

/**
 * Pure function. A clipboard fragment: the chosen nodes, frames and comments, and the links among the chosen nodes.
 *
 * @param {object} source - Document
 * @param {string[]} ids
 * @returns {object} {format, kind: "fragment", nodes, links, frames, comments}
 *
 * @example fragmentOf({nodes: [{id: "n1"}, {id: "n2"}], links: [{from: "n1", to: "n2"}], frames: [], comments: []}, ["n1"]).links // []
 */
export function fragmentOf(source, ids) {
  const chosen = new Set(ids);
  return {
    format: FORMAT, kind: "fragment",
    nodes: source.nodes.filter(node => chosen.has(node.id)),
    links: source.links.filter(link => chosen.has(link.from) && chosen.has(link.to)),
    frames: source.frames.filter(frame => chosen.has(frame.id)),
    comments: source.comments.filter(comment => chosen.has(comment.id)),
  };
}

/**
 * Command. Pastes a fragment with fresh ids, its top-left moved to (x, y); selects what it pasted. Caller commits.
 * Throws for text that is not a fragment.
 */
export function pasteFragment(fragment, x, y) {
  if (fragment?.format !== FORMAT || fragment.kind !== "fragment") throw new Error("The clipboard holds no Penguin Nodes nodes.");
  const items = [...fragment.nodes, ...fragment.frames, ...fragment.comments];
  if (!items.length) return;
  const left = Math.min(...items.map(item => item.x)), top = Math.min(...items.map(item => item.y));
  const map = new Map(), used = allIds(), fresh = prefix => { const id = nextId(prefix, used); used.push(id); return id; };
  const place = item => ({...structuredClone(item), x: item.x - left + x, y: item.y - top + y});
  for (const node of fragment.nodes) { const copy = {...place(node), id: fresh("n")}; copy.params = {...defaultParams(defOf(copy.type)), ...copy.params}; map.set(node.id, copy.id); doc.nodes.push(copy); }
  for (const link of fragment.links) doc.links.push({...link, id: fresh("l"), from: map.get(link.from), to: map.get(link.to)});
  const frames = fragment.frames.map(frame => ({...place(frame), id: fresh("f")}));
  const comments = fragment.comments.map(comment => ({...place(comment), id: fresh("c")}));
  doc.frames.push(...frames);
  doc.comments.push(...comments);
  ui.selected = [...map.values(), ...frames.map(f => f.id), ...comments.map(c => c.id)];
}
