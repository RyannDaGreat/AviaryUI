/**
 * Canvas commands on the selection: delete, duplicate, group, order, align, distribute, rotate, flip, nudge, and the
 * bookkeeping after geometry changes (groups re-fit their children, connectors follow their shapes). The canvas, its
 * shortcuts, its context menu, the Arrange tab and the Format pane all call these, so each action exists once.
 */
import {app, edit, editableElements, resolvedCurrent, currentSlide} from "../lib/state/app.svelte.js";
import {findElement, group as makeGroup, boundsOf, newId, textBody, para} from "../lib/model/deck.js";
import {attachedPoint} from "../lib/model/connectors.js";
import {beginTextEditing} from "../lib/text/session.svelte.js";
import {visualBounds, unionBounds, translateElement, alignShifts, distributeShifts, rotateElementAbout, flipElementIn,
  centerOf, ungroupChildren} from "../lib/model/geometry.js";

const DUPLICATE_OFFSET = 24;  // slide units a duplicate or a paste onto the same slide shifts by, so it does not hide its source

/** Query. Whether the canvas is the place being edited (normal or master view with a slide). @returns {boolean} */
export function canvasEditing() {
  return (app.view === "normal" || app.view === "master") && Boolean(currentSlide());
}

/** Query. The elements the canvas draws and edits, with placeholder geometry resolved from the layout. @returns {object[]} */
export function canvasElements() {
  return app.view === "master" ? editableElements() : resolvedCurrent().elements;
}

/** Query. A drawn element by id (searching groups), geometry complete. @param {string} id @returns {object|undefined} */
export function drawnElement(id) {
  return findElement(canvasElements(), id);
}

/** Query. The selected elements as drawn (geometry complete). @returns {object[]} */
export function drawnSelection() {
  return app.selection.map(drawnElement).filter(Boolean);
}

/** Query. The visual bounds of the selection, or null when nothing is selected. @returns {{x, y, w, h}|null} */
export function selectionBounds() {
  const els = drawnSelection();
  return els.length ? unionBounds(els.map(visualBounds)) : null;
}

/**
 * Query. Where an element lives: the list holding it (the editable list or a group's children), its index, and the
 * group (or null at top level).
 *
 * @param {string} id
 * @param {object[]} [list]
 * @param {object|null} [parent]
 * @returns {{list: object[], index: number, parent: object|null}|null}
 */
export function locate(id, list = editableElements(), parent = null) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return {list, index: i, parent};
    if (list[i].type === "group") { const found = locate(id, list[i].children, list[i]); if (found) return found; }
  }
  return null;
}

/** Query. The id of the top-level element that holds `id` (itself at top level). @param {string} id @returns {string|null} */
export function topLevelOf(id) {
  const top = editableElements().find(el => el.id === id || (el.type === "group" && findElement(el.children, id)));
  return top?.id ?? null;
}

/**
 * Command. The live element of the deck by id, with its geometry filled in from the layout when it is a placeholder that
 * follows the layout (editing its box detaches it, as in presentation programs). Call inside edit() or a gesture.
 *
 * @param {string} id
 * @returns {object}
 */
export function liveElement(id) {
  const el = findElement(editableElements(), id);
  if (!el) throw new Error(`No element ${id} on this slide`);
  if (el.type !== "connector" && el.type !== "group" && (el.x === undefined || el.w === undefined)) {
    const drawn = drawnElement(id);
    for (const key of ["x", "y", "w", "h"]) el[key] ??= drawn[key];
  }
  return el;
}

/** Command. Re-fit every group's box to its children (after a child moved). @param {object[]} [list] */
export function refreshGroups(list = editableElements()) {
  for (const el of list) {
    if (el.type !== "group") continue;
    refreshGroups(el.children);
    const box = boundsOf(el.children);
    if (box.x !== el.x || box.y !== el.y || box.w !== el.w || box.h !== el.h) Object.assign(el, box);
  }
}

/** Command. Move every attached connector end onto its shape's connection site. */
export function followConnectors() {
  const drawn = canvasElements();
  const visit = list => {
    for (const el of list) {
      if (el.type === "group") { visit(el.children); continue; }
      if (el.type !== "connector") continue;
      for (const end of ["start", "end"]) {
        const next = attachedPoint(el[end], drawn);
        if (next.x !== el[end].x || next.y !== el[end].y) el[end] = next;
      }
    }
  };
  visit(editableElements());
}

/** Command. Bookkeeping after any geometry change: groups re-fit, connectors follow. */
export function afterGeometry() {
  refreshGroups();
  followConnectors();
}

/**
 * Query. Ids of elements and everything inside them (group children), for "is this end attached to something moving".
 *
 * @param {string[]} ids
 * @returns {Set<string>}
 */
export function withDescendants(ids) {
  const out = new Set();
  const add = el => { out.add(el.id); if (el.type === "group") el.children.forEach(add); };
  for (const id of ids) { const el = findElement(editableElements(), id); if (el) add(el); }
  return out;
}

/**
 * Command. Shift elements, each by its own (dx, dy), from start copies (so a drag recomputes from where it began).
 * A connector end attached to a shape that is not moving lets go of it. Call inside edit() or a gesture.
 *
 * @param {{id: string, start: object}[]} items - start: a snapshot of the element when the change began
 * @param {{dx: number, dy: number}[]} shifts
 */
export function shiftFrom(items, shifts) {
  const moving = withDescendants(items.map(item => item.id));
  items.forEach(({id, start}, i) => {
    const next = translateElement(start, shifts[i].dx, shifts[i].dy);
    if (next.type === "connector") for (const end of ["start", "end"]) if (next[end].elementId && !moving.has(next[end].elementId)) next[end] = {x: next[end].x, y: next[end].y};
    Object.assign(liveElement(id), next);
  });
  afterGeometry();
}

/** Query. The selected ids that may change geometry (not locked). @returns {string[]} */
export function movableSelection() {
  return drawnSelection().filter(el => !el.locked).map(el => el.id);
}

/** Command. Snapshots of elements for a change that recomputes from its start. Call inside edit() or a gesture. @param {string[]} ids */
export function startCopies(ids) {
  return ids.map(id => ({id, start: $state.snapshot(liveElement(id))}));
}

/** Command. Move the selection by (dx, dy) slide units, one undo step. @param {number} dx @param {number} dy */
export function nudgeSelection(dx, dy) {
  const ids = movableSelection();
  if (!ids.length) return;
  edit("Nudge", () => { const items = startCopies(ids); shiftFrom(items, items.map(() => ({dx, dy}))); });
}

/** Command. Select every element on the slide. */
export function selectAll() {
  app.selection = editableElements().filter(el => !el.hidden).map(el => el.id);
}

/** Command. Select the next (dir 1) or previous (dir -1) element in stacking order. @param {number} dir */
export function cycleSelection(dir) {
  const ids = editableElements().filter(el => !el.hidden).map(el => el.id);
  if (!ids.length) return;
  const at = ids.indexOf(topLevelOf(app.selection.at(-1) ?? "") ?? "");
  app.selection = [ids[at < 0 ? (dir > 0 ? 0 : ids.length - 1) : (at + dir + ids.length) % ids.length]];
}

/**
 * Command. Remove elements (anywhere, groups included). A group left with one child dissolves into it; connectors
 * attached to removed elements keep their place and let go; the slide's animations of removed elements go too.
 *
 * @param {string[]} ids
 */
export function removeElements(ids) {
  const gone = withDescendants(ids);
  const prune = list => {
    for (let i = list.length - 1; i >= 0; i--) {
      const el = list[i];
      if (gone.has(el.id)) { list.splice(i, 1); continue; }
      if (el.type !== "group") continue;
      prune(el.children);
      if (el.children.length === 0) list.splice(i, 1);
      else if (el.children.length === 1) list.splice(i, 1, ...ungroupChildren($state.snapshot(el)));
    }
  };
  prune(editableElements());
  const visit = list => list.forEach(el => {
    if (el.type === "group") visit(el.children);
    if (el.type === "connector") for (const end of ["start", "end"]) if (gone.has(el[end].elementId)) el[end] = {x: el[end].x, y: el[end].y};
  });
  visit(editableElements());
  const slide = currentSlide();
  if (app.view !== "master" && slide.animations?.some(a => gone.has(a.elementId))) slide.animations = slide.animations.filter(a => !gone.has(a.elementId));
  refreshGroups();
}

/** Command. Delete the selection, one undo step. */
export function deleteSelection() {
  if (!app.selection.length) return;
  const ids = [...app.selection];
  edit("Delete", () => removeElements(ids));
  app.selection = [];
  app.editingTextId = null;
}

/**
 * Near-pure function (new ids). Copies of elements with fresh ids (group children too), shifted by (dx, dy). Connector
 * ends attached to an element copied alongside attach to its copy; ends attached to anything else let go. Copies of
 * placeholders become plain elements.
 *
 * @param {object[]} elements - plain snapshots
 * @param {number} dx
 * @param {number} dy
 * @returns {object[]}
 *
 * @example // cloneWithNewIds([shape], 24, 24)[0].x === shape.x + 24, with a new id
 */
export function cloneWithNewIds(elements, dx, dy) {
  const ids = new Map();
  const renew = ({prompt, placeholder, ...el}) => ({...el, id: ids.set(el.id, newId("el")).get(el.id), ...(el.type === "group" ? {children: el.children.map(renew)} : {})});  // a copy of a placeholder is a plain element drawn the same (its layout look is already resolved into it)
  const copies = elements.map(el => translateElement(renew(structuredClone(el)), dx, dy));
  const relink = el => {
    if (el.type === "group") el.children.forEach(relink);
    if (el.type === "connector") for (const end of ["start", "end"]) {
      if (!el[end].elementId) continue;
      el[end] = ids.has(el[end].elementId) ? {...el[end], elementId: ids.get(el[end].elementId)} : {x: el[end].x, y: el[end].y};
    }
  };
  copies.forEach(relink);
  return copies;
}

/**
 * Command. Add elements on top of the slide (one undo step) and select them.
 *
 * @param {object[]} elements
 * @param {string} label - undo label
 */
export function insertElements(elements, label) {
  if (!elements.length) return;
  edit(label, () => { editableElements().push(...elements); followConnectors(); });
  app.selection = elements.map(el => el.id);
}

/** Command. Duplicate the selection (Ctrl+D), offset, and select the copies. */
export function duplicateSelection() {
  const top = selectedTopLevel();
  if (!top.length) return;
  insertElements(cloneWithNewIds(top.map(el => $state.snapshot(drawnElement(el.id))), DUPLICATE_OFFSET, DUPLICATE_OFFSET), "Duplicate");
}

/** Query. The selected elements that sit at top level, in stacking order (bottom first), as drawn. @returns {object[]} */
export function selectedTopLevel() {
  const chosen = new Set(app.selection);
  return canvasElements().filter(el => chosen.has(el.id));
}

/** Query. Whether the selection can be grouped: two or more elements in the same list. @returns {boolean} */
export function canGroup() {
  if (app.selection.length < 2) return false;
  const lists = new Set(app.selection.map(id => locate(id)?.list));
  return lists.size === 1;
}

/** Query. Whether the selection holds a group to ungroup. @returns {boolean} */
export function canUngroup() {
  return drawnSelection().some(el => el.type === "group");
}

/** Command. Group the selected elements (Ctrl+G), keeping their stacking position, and select the group. */
export function groupSelection() {
  if (!canGroup()) return;
  const ids = [...app.selection];
  const made = edit("Group", () => {
    const {list} = locate(ids[0]);
    const members = list.map((el, i) => ({el, i})).filter(({el}) => ids.includes(el.id));
    members.forEach(({el}) => liveElement(el.id));
    const g = makeGroup(members.map(({el}) => $state.snapshot(el)));
    const at = members.at(-1).i - (members.length - 1);
    for (const {i} of [...members].reverse()) list.splice(i, 1);
    list.splice(at, 0, g);
    return g;
  });
  app.selection = [made.id];
}

/** Command. Ungroup every selected group (Ctrl+Shift+G) and select the freed children. */
export function ungroupSelection() {
  const groups = drawnSelection().filter(el => el.type === "group").map(el => el.id);
  if (!groups.length) return;
  const freed = edit("Ungroup", () => groups.flatMap(id => {
    const {list, index} = locate(id);
    const children = ungroupChildren($state.snapshot(list[index]));
    list.splice(index, 1, ...children);
    return children.map(child => child.id);
  }));
  app.selection = [...app.selection.filter(id => !groups.includes(id)), ...freed];
}

/**
 * Command. Change the stacking order of the selection within each element's own list.
 *
 * @param {"forward"|"backward"|"front"|"back"} mode
 */
export function reorderSelection(mode) {
  const ids = [...app.selection];
  if (!ids.length) return;
  edit({forward: "Bring forward", backward: "Send backward", front: "Bring to front", back: "Send to back"}[mode], () => {
    const ordered = ids.map(id => ({id, at: locate(id)})).filter(item => item.at).sort((a, b) => a.at.index - b.at.index);
    if (mode === "forward" || mode === "front") ordered.reverse();
    for (const {id} of ordered) {
      const {list, index} = locate(id);
      const [el] = list.splice(index, 1);
      const target = {forward: Math.min(list.length, index + 1), backward: Math.max(0, index - 1), front: list.length, back: 0}[mode];
      list.splice(target, 0, el);
    }
  });
}

/**
 * Command. Align the selection: to its own bounds when two or more are selected, to the slide when one is.
 *
 * @param {"left"|"center"|"right"|"top"|"middle"|"bottom"} mode
 */
export function alignSelection(mode) {
  const ids = movableSelection();
  if (!ids.length) return;
  const boxes = ids.map(id => visualBounds(drawnElement(id)));
  const target = ids.length === 1 ? {x: 0, y: 0, ...app.deck.size} : undefined;
  edit("Align", () => shiftFrom(startCopies(ids), alignShifts(boxes, mode, target)));
}

/**
 * Command. Space the selection evenly along an axis (three or more), or centre one element on the slide.
 *
 * @param {"x"|"y"} axis
 */
export function distributeSelection(axis) {
  const ids = movableSelection();
  if (!ids.length) return;
  const boxes = ids.map(id => visualBounds(drawnElement(id)));
  edit("Distribute", () => shiftFrom(startCopies(ids), distributeShifts(boxes, axis, {x: 0, y: 0, ...app.deck.size})));
}

/** Command. Rotate the selection by `deg` degrees about its common centre (each element about its own when alone). @param {number} deg */
export function rotateSelection(deg) {
  const ids = movableSelection().filter(id => drawnElement(id).type !== "connector" || app.selection.length > 1);
  if (!ids.length) return;
  const c = centerOf(selectionBounds());
  edit("Rotate", () => { for (const id of ids) Object.assign(liveElement(id), rotateElementAbout($state.snapshot(liveElement(id)), c, deg)); afterGeometry(); });
}

/** Command. Mirror the selection left-right ("h") or top-bottom ("v") within its bounds. @param {"h"|"v"} axis */
export function flipSelection(axis) {
  const ids = movableSelection();
  if (!ids.length) return;
  const c = centerOf(selectionBounds());
  edit(axis === "h" ? "Flip horizontal" : "Flip vertical", () => {
    for (const id of ids) Object.assign(liveElement(id), flipElementIn($state.snapshot(liveElement(id)), c, axis === "h", axis === "v"));
    afterGeometry();
  });
}

/** Query. Whether an element can hold typed text (shapes and text boxes). @param {object|undefined} el @returns {boolean} */
export function canHoldText(el) {
  return el?.type === "shape";
}

/**
 * Command. Start typing into a shape: give it an empty text body if it has none (one undo step), select it and open the
 * text editor on it, with the caret under `point` (a double-click) or at the end.
 *
 * @param {string} id
 * @param {{clientX: number, clientY: number}|null} [point]
 */
export function startTextEditing(id, point = null) {
  const el = drawnElement(id);
  if (!canHoldText(el) || el.locked) return;
  if (!findElement(editableElements(), id).text) edit("Add text", () => { liveElement(id).text = textBody([para("", {align: "center"})], {vAlign: "middle"}); });
  beginTextEditing(id, point);
}

/**
 * Command. Stop typing. A text box left empty is removed, as presentation programs do (one more undo step).
 */
export function stopTextEditing() {
  const id = app.editingTextId;
  if (!id) return;
  app.editingTextId = null;
  const el = findElement(editableElements(), id);
  if (el?.textbox && !el.placeholder && el.text && el.text.paragraphs.every(p => p.runs.every(r => !r.text))) {
    edit("Remove empty text box", () => removeElements([id]));
    app.selection = app.selection.filter(sel => sel !== id);
  }
}
