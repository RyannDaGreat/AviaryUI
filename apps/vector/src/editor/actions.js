/**
 * What the commands do: the functions behind every command, menu item and button. They are listed, with their shortcuts,
 * labels and conditions, in commandlist.js (the one command registry). Each edits the document through the editor store,
 * so every one is a single undo step.
 */
import {editor} from "./store.svelte.js";
import {indexDoc, reid} from "../doc/model.js";
import {translate, rotateAbout, applyMatrix, isEmptyBox, boxesOverlap, EMPTY_BOX} from "../doc/geom.js";
import {textToSubpaths} from "../doc/fonts.js";
import {booleanOp, simplifySubpaths} from "../doc/paperops.js";
import {
  alignNodes, distributeNodes, flipNodes, arrange, groupNodes, ungroupNodes, makeClip, releaseClip, convertToPaths, textOnPath,
  removeNodes, insertNodes, setProps, copyNodes, transformNodes, paintOrder, topmostOnly, parentMatrix, worldBox, addLayer, locate,
} from "./commands.js";
import {deleteAnchors, finishPen} from "../canvas/tools.js";
import {buildDemo, DEMOS} from "../demos/index.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {produce} from "immer";

const PASTE_OFFSET = 16;  // a pasted or duplicated copy lands this far down-right of the original, so it is visibly a copy
export const DEFAULT_ARTBOARD = {w: 1280, h: 800};  // a new artboard from the dock's plus button or the palette; the File > New dialog offers other sizes
export const ROTATE_STEP = 90;  // the rotate commands turn by this many degrees
const SIMPLIFY_TOLERANCE = 1.5;  // world units of error allowed when simplifying a path

let clipboard = [];  // nodes copied (world coordinates, fresh ids on every paste)
let pasteCount = 0;

/** Command (reads the editor). Runs fn; an error becomes a status-bar message instead of an uncaught exception. */
export async function attempt(fn) {
  try { return await fn(); } catch (error) { editor.say(error.message, "error"); console.error(error); return undefined; }
}

// ---- Queries over the editor -----------------------------------------------------------------------------------

/**
 * Query. Ids a click or marquee may select: the children of the entered group, else every child of every visible,
 * unlocked layer. With `deep`, every drawable inside groups too (the direct-select tool works on shapes).
 */
export function selectableIds(deep = false) {
  const out = [];
  /** Command. Adds the ids of the visible, unlocked nodes of a list to `out` (descending into groups when `deep`). */
  const visit = list => list.forEach(n => {
    if (n.visible === false || n.locked) return;
    if (deep && n.type === "group") visit(n.children); else out.push(n.id);
  });
  const scope = editor.scope && editor.index.get(editor.scope)?.node;
  if (scope && !deep) visit(scope.children);
  else for (const l of editor.doc.layers) if (l.visible !== false && !l.locked) visit(l.children);
  return out;
}

/** Query. The box alignment measures against: the selection for several objects, the artboard they sit on for one. */
export function alignReference() {
  const box = editor.selectionBox;
  if (editor.selection.length > 1) return box;
  const board = artboardOf(box);
  return board ? {x1: board.x, y1: board.y, x2: board.x + board.w, y2: board.y + board.h} : box;
}

/** Pure function. The artboard a box overlaps most (by its centre), or null. */
export function artboardOf(box) {
  if (isEmptyBox(box)) return null;
  const cx = (box.x1 + box.x2) / 2, cy = (box.y1 + box.y2) / 2;
  return editor.doc.artboards.find(a => cx >= a.x && cx <= a.x + a.w && cy >= a.y && cy <= a.y + a.h) ?? null;
}

/** Query. The union of every artboard, as {x, y, w, h}. */
export function allBoardsRect() {
  const bs = editor.doc.artboards;
  if (!bs.length) return {x: 0, y: 0, w: 1280, h: 800};
  const x1 = Math.min(...bs.map(a => a.x)), y1 = Math.min(...bs.map(a => a.y));
  return {x: x1, y: y1, w: Math.max(...bs.map(a => a.x + a.w)) - x1, h: Math.max(...bs.map(a => a.y + a.h)) - y1};
}

/** Query. The selected ids (reads the editor store). */
const sel = () => editor.selection;
/** Query. Whether anything is selected (reads the editor store). */
const hasSel = () => editor.selection.length > 0;

// ---- Commands --------------------------------------------------------------------------------------------------

/** Command. Edits the document; errors show in the status bar. */
const doEdit = recipe => attempt(() => editor.edit(recipe));

/** Command. Copies the selection to the internal clipboard (world coordinates). */
export function copy() {
  if (!hasSel()) return;
  clipboard = copyNodes(editor.doc, sel());
  editor.copied = clipboard.length;
  pasteCount = 0;
  editor.say(`Copied ${clipboard.length} object${clipboard.length === 1 ? "" : "s"}`);
}

/** Command. Pastes the clipboard offset from its source (or exactly in place), selecting the copies. */
export function paste(inPlace = false) {
  if (!clipboard.length) { editor.say("Nothing copied yet"); return; }
  pasteCount += 1;
  const d = inPlace ? 0 : PASTE_OFFSET * pasteCount;
  const copies = clipboard.map(reid).map(n => applyMatrix(n, translate(d, d)));
  attempt(() => {
    const container = editor.targetContainer();
    editor.edit(doc => insertNodes(doc, copies, container));
    editor.select(copies.map(c => c.id));
  });
}

/** Command. Copies the selection, then deletes it. */
export function cut() { copy(); deleteSelection(); }

/** Command. Duplicates the selection in place, offset, in the same containers. */
export function duplicate() {
  if (!hasSel()) return;
  const index = editor.index, ids = topmostOnly(index, paintOrder(editor.doc, sel()));
  const copies = ids.map(id => reid(applyMatrix(index.get(id).node, translate(PASTE_OFFSET, PASTE_OFFSET))));
  attempt(() => {
    editor.edit(doc => ids.reduce((d, id, i) => {
      const at = locate(d, id), container = index.get(id).parent?.id ?? index.get(id).ancestors[0];
      return insertNodes(d, [applyMatrix(copies[i], invertParent(index, id))], container, at.index + 1);
    }, doc));
    editor.select(copies.map(c => c.id));
  });
}

/** Pure function. The matrix that brings a world-space node back into the parent space of `id`. */
function invertParent(index, id) {
  const P = parentMatrix(index, id), det = P[0] * P[3] - P[1] * P[2];
  return [P[3] / det, -P[1] / det, -P[2] / det, P[0] / det, (P[2] * P[5] - P[3] * P[4]) / det, (P[1] * P[4] - P[0] * P[5]) / det];
}

/** Command. Deletes the selected anchors, or else the selected objects. */
export function deleteSelection() {
  if (editor.tool === "direct" && deleteAnchors()) return;
  if (!hasSel()) return;
  doEdit(doc => removeNodes(doc, sel()));
  editor.select([]);
}

/** Command. Selects every selectable object. */
export const selectAll = () => editor.select(selectableIds());

/** Command. Moves the selection by (dx, dy) world units. */
export function nudge(dx, dy) {
  if (hasSel()) doEdit(doc => transformNodes(doc, sel(), translate(dx, dy)));
}

/** Command. Groups the selection. */
export function group() {
  if (sel().length < 2) return;
  attempt(() => { let id; editor.edit(doc => { const r = groupNodes(doc, sel()); id = r.id; return r.document; }); editor.select([id]); });
}

/** Command. Releases the selected groups. */
export function ungroup() {
  const groups = editor.selectedNodes.filter(n => n.type === "group").map(n => n.id);
  if (!groups.length) return;
  attempt(() => { let ids = []; editor.edit(doc => { const r = ungroupNodes(doc, groups); ids = r.ids; return r.document; }); editor.select(ids); });
}

/** Command. Makes a clipping mask from the selection (the topmost object is the mask). */
export function clip() {
  attempt(() => { let id; editor.edit(doc => { const r = makeClip(doc, sel()); id = r.id; return r.document; }); editor.select([id]); });
}

/** Command. Releases clipping masks. */
export const releaseClipping = () => doEdit(doc => releaseClip(doc, sel()));

/** Command (loads paper.js). Combines the selected shapes with a boolean operation into one path. */
export async function combine(op) {
  await attempt(async () => {
    const index = editor.index, ids = topmostOnly(index, paintOrder(editor.doc, sel()));
    if (ids.length < 2) throw new Error("A boolean operation needs two or more shapes: select them first.");
    const nodes = ids.map(id => applyMatrix(index.get(id).node, parentMatrix(index, id)));
    const subpaths = await booleanOp(nodes, op, textToSubpaths);
    if (!subpaths.length) throw new Error(op === "intersect" ? "The shapes do not overlap, so the intersection is empty." : "The result is empty.");
    const base = nodes[0];
    const result = {...base, type: "path", name: {unite: "Union", subtract: "Subtraction", intersect: "Intersection", exclude: "Exclusion"}[op], subpaths, fillRule: "nonzero", m: undefined};
    for (const k of ["x", "y", "w", "h", "r", "cx", "cy", "rx", "ry", "sides", "points", "inner", "text", "font", "size", "weight", "italic", "spacing", "leading", "align", "onPath", "children", "clip"]) delete result[k];
    const container = index.get(ids[0]).ancestors[0];
    editor.edit(doc => insertNodes(removeNodes(doc, ids), [result], container));
    editor.select([result.id]);
  });
}

/** Command (reads fonts). Converts shapes to paths, text to outlines. */
export const outline = () => hasSel() && doEdit(doc => convertToPaths(doc, sel()));

/** Command (loads paper.js). Reduces the anchors of the selected paths. */
export async function simplify() {
  await attempt(async () => {
    const targets = editor.selectedNodes.filter(n => n.type === "path");
    if (!targets.length) throw new Error("Select a path to simplify.");
    const done = new Map();
    for (const n of targets) done.set(n.id, await simplifySubpaths(n.subpaths, SIMPLIFY_TOLERANCE));
    editor.edit(doc => setProps(doc, [...done.keys()], n => ({subpaths: done.get(n.id)})));
  });
}

/** Command. Puts the selected text on the selected path. */
export function attachText() {
  const text = editor.selectedNodes.find(n => n.type === "text"), guide = editor.selectedNodes.find(n => n.type !== "text" && n.type !== "group");
  attempt(() => {
    if (!text || !guide) throw new Error("Select one text object and one path, then choose Text on path.");
    editor.edit(doc => textOnPath(doc, text.id, guide.id));
    editor.select([text.id]);
  });
}

/** Command. Detaches text from its path (the path stays as a plain curve). */
export function detachText() {
  const t = editor.selectedNodes.find(n => n.type === "text" && n.onPath);
  if (!t) return;
  doEdit(doc => setProps(doc, [t.id], {onPath: undefined, x: t.onPath.subpaths[0].pts[0].x, y: t.onPath.subpaths[0].pts[0].y}));
}

/** Command. Restacks the selection. */
export const stack = how => hasSel() && doEdit(doc => arrange(doc, sel(), how));
/** Command. Aligns the selection. */
export const align = mode => hasSel() && doEdit(doc => alignNodes(doc, sel(), mode, alignReference()));
/** Command. Distributes the selection (three or more objects). */
export const distribute = mode => doEdit(doc => distributeNodes(doc, sel(), mode));
/** Command. Mirrors the selection about its own centre. */
export const flip = axis => hasSel() && doEdit(doc => flipNodes(doc, sel(), axis));

/** Command. Rotates the selection by `deg` about the centre of its box. */
export function rotate(deg) {
  const b = editor.selectionBox;
  if (hasSel()) doEdit(doc => transformNodes(doc, sel(), rotateAbout(deg, (b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2)));
}

/** Command. Locks or unlocks, shows or hides the selection. */
export const setFlag = (flag, value) => hasSel() && doEdit(doc => setProps(doc, sel(), {[flag]: value}));

/** Command. Unlocks and shows every object and layer. */
export function revealAll() {
  doEdit(doc => produce(doc, draft => {
    /** Command. Shows and unlocks every node of a list and its descendants (mutates the draft). */
    const go = list => list.forEach(n => { n.visible = true; n.locked = false; if (n.children) go(n.children); });
    go(draft.layers);
  }));
}

/** Command. Adds a layer above the others and makes it the drawing target. */
export function newLayer() {
  attempt(() => { let id; editor.edit(doc => { const r = addLayer(doc, `Layer ${doc.layers.length + 1}`); id = r.id; return r.document; }); editor.select([]); editor.activeLayer = id; });
}

/** Command. Adds an artboard of the given size to the right of the existing ones. */
export function addArtboard(name, w, h) {
  const rect = allBoardsRect(), GAP = 80;  // artboards sit side by side with this much canvas between them
  doEdit(doc => produce(doc, draft => { draft.artboards.push({id: "ab" + Date.now().toString(36), name: name ?? `Artboard ${doc.artboards.length + 1}`, x: Math.round(rect.x + rect.w + GAP), y: Math.round(rect.y), w, h, background: "#ffffff"}); }));
}

// ---- View ------------------------------------------------------------------------------------------------------

/** Command. Fits a world rectangle in the viewport (instantly when `animate` is false). */
export function fit(rect, animate = true) {
  const v = editor.viewActions;
  if (!v || !rect) return;
  animate ? v.zoomToFit(rect) : v.fitNow(rect);
}
/** Command. Fits all artboards in the viewport. */
export const fitAll = (animate = true) => fit(allBoardsRect(), animate);
/** Command. Fits the active artboard (else the one under the selection, else the first) in the viewport. */
export function fitArtboard() {
  const board = editor.doc.artboards.find(a => a.id === editor.artboardId) ?? artboardOf(editor.selectionBox) ?? editor.doc.artboards[0];
  if (board) fit({x: board.x, y: board.y, w: board.w, h: board.h});
}
/** Command. Fits the selection's box in the viewport (a box thinner than 1 unit is fitted as 1 unit). */
export function fitSelection() {
  const b = editor.selectionBox;
  // A flat selection (a horizontal line) has zero height; fitting divides by it, so the rectangle is at least 1 unit each way.
  if (!isEmptyBox(b)) fit({x: b.x1, y: b.y1, w: Math.max(b.x2 - b.x1, 1), h: Math.max(b.y2 - b.y1, 1)});
}
/** Command. Multiplies the zoom by `factor`. */
export const zoomBy = factor => editor.viewActions?.zoomTo(editor.view.zoom * factor);
/** Command. Sets the zoom to 100 %. */
export const zoomActual = () => editor.viewActions?.zoomTo(1);

// ---- Documents -------------------------------------------------------------------------------------------------

/** Command. Asks before discarding unsaved work; true when it is fine to go on. */
export async function confirmDiscard() {
  if (!editor.dirty) return true;
  return (await ask("Unsaved changes", `${editor.fileName} has changes that are not saved. Replace it anyway?`, [{value: "cancel", label: "Keep editing"}, {value: "go", label: "Replace"}])) === "go";
}

/** Command. Opens a built-in demo. */
export async function openDemo(id) {
  await attempt(async () => {
    if (!(await confirmDiscard())) return;
    const demo = DEMOS.find(d => d.id === id);
    editor.load(await buildDemo(id), `${demo.name}.pvec.json`);
    editor.tool = "select";
    editor.settings.clipArtboards = true;  // a demo looks as it exports: art past an artboard's edge is hidden
    fitAll(false);
    editor.say(`Opened demo: ${demo.name}`);
  });
}

// ---- Text editing and artboards ----------------------------------------------------------------------------------

/** Command. Ends editing the text on the canvas; an empty text object is removed. */
export function finishTextEditing() {
  const target = editor.editingText;
  if (!target) return;
  editor.editingText = null;
  editor.lastKey = null;  // the next editing session of this text is its own undo step
  const n = editor.index.get(target)?.node;
  if (n && n.text.trim() === "") { editor.edit(doc => removeNodes(doc, [target])); editor.select([]); }
}

/** Command. Deletes an artboard after asking (its artwork stays on the canvas). */
export async function removeArtboard(board) {
  const choice = await ask("Delete artboard", `Delete "${board.name}"? Artwork on it stays in the document.`, [{value: "cancel", label: "Keep"}, {value: "go", label: "Delete"}]);
  if (choice === "go") editor.edit(doc => produce(doc, d => { d.artboards = d.artboards.filter(a => a.id !== board.id); }));
}

export {finishPen, isEmptyBox, boxesOverlap, EMPTY_BOX, indexDoc, worldBox, DEMOS};
