/**
 * Document edits as pure functions: Document in, new Document out (immer, so untouched branches keep their identity
 * and the canvas redraws only what changed). The editor store wraps them with undo.
 */
import {produce} from "immer";
import {group as makeGroup, reid, indexDoc, layer as makeLayer} from "../doc/model.js";
import {applyMatrix, mul, invert, nodeMatrix, IDENTITY, nodeBox, union, EMPTY_BOX, translate, scaleAbout, toPath, transformSubpaths, nodeSubpaths} from "../doc/geom.js";
import {measureText, outlineText} from "../doc/fonts.js";

/**
 * Pure function. The list holding a node inside a draft (or document), and its index there.
 *
 * Returns:
 *     {list: Node[], index: number, node: Node} | null
 *
 * Examples:
 *     >>> // locate(doc, id).index → 2
 */
export function locate(document, id) {
  /** Pure function. Searches a node list and its descendants depth first: list -> {list, index, node} or null. */
  const go = list => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return {list, index: i, node: list[i]};
      if (list[i].children) { const r = go(list[i].children); if (r) return r; }
    }
    return null;
  };
  return go(document.layers);
}

/**
 * Pure function. The world matrix of a node's parent (the product of its ancestors' matrices).
 *
 * Examples:
 *     >>> // parentMatrix(index, id) → [1, 0, 0, 1, 0, 0]
 */
export function parentMatrix(index, id) {
  const entry = index.get(id);
  if (!entry) return IDENTITY;
  return entry.ancestors.reduce((m, a) => mul(m, nodeMatrix(index.get(a).node)), IDENTITY);
}

/**
 * Query (text boxes read font metrics). A node's box in world coordinates.
 *
 * Examples:
 *     >>> // worldBox(index, id) → {x1: 10, y1: 10, x2: 50, y2: 40}
 */
export function worldBox(index, id) {
  const entry = index.get(id);
  return entry ? nodeBox(entry.node, measureText, parentMatrix(index, id)) : {...EMPTY_BOX};
}

/**
 * Query (text boxes read font metrics). The union of the world boxes of several nodes.
 *
 * Examples:
 *     >>> // selectionBox(index, [a, b]) → {x1, y1, x2, y2}
 */
export function selectionBox(index, ids) {
  return ids.reduce((box, id) => union(box, worldBox(index, id)), {...EMPTY_BOX});
}

/**
 * Pure function. Ids in paint order (bottom first) across the whole document.
 *
 * Examples:
 *     >>> // paintOrder(doc, new Set([b, a])) → [a, b]
 */
export function paintOrder(document, ids) {
  const want = new Set(ids), out = [];
  /** Command. Appends the wanted ids found in a list and its descendants to `out`, in paint order. */
  const go = list => list.forEach(n => { if (want.has(n.id)) out.push(n.id); if (n.children) go(n.children); });
  go(document.layers);
  return out;
}

/**
 * Pure function. Drops ids whose ancestor is also listed (an operation on a group already covers its children).
 *
 * Examples:
 *     >>> // topmostOnly(index, [groupId, childId]) → [groupId]
 */
export function topmostOnly(index, ids) {
  const set = new Set(ids);
  return ids.filter(id => !(index.get(id)?.ancestors ?? []).some(a => set.has(a)));
}

/**
 * Query (text boxes read font metrics). Applies a world-space matrix to each node (converted into its parent's
 * coordinates first).
 *
 * Args:
 *     document (Document)
 *     ids (string[]): nodes to transform
 *     M (number[]): world matrix
 *
 * Returns:
 *     Document
 *
 * Examples:
 *     >>> // transformNodes(doc, [id], translate(10, 0)) → doc with the node 10 units right
 */
export function transformNodes(document, ids, M) {
  const index = indexDoc(document);
  const ids2 = topmostOnly(index, ids);
  return produce(document, draft => {
    for (const id of ids2) {
      const P = parentMatrix(index, id);
      const local = mul(invert(P), mul(M, P));
      const at = locate(draft, id);
      if (at) at.list[at.index] = applyMatrix(index.get(id).node, local);
    }
  });
}

/**
 * Pure function. Merges props into each listed node (layers included).
 *
 * Examples:
 *     >>> // setProps(doc, [id], {opacity: 0.5})
 */
export function setProps(document, ids, props) {
  return produce(document, draft => {
    for (const id of ids) { const at = locate(draft, id); if (at) Object.assign(at.list[at.index], typeof props === "function" ? props(at.list[at.index]) : props); }
  });
}

/**
 * Pure function. Removes nodes.
 *
 * Examples:
 *     >>> // removeNodes(doc, [id])
 */
export function removeNodes(document, ids) {
  const set = new Set(ids);
  return produce(document, draft => {
    /** Command. Removes the listed nodes from a list and its descendants (mutates the draft). */
    const go = list => { for (let i = list.length - 1; i >= 0; i--) { if (set.has(list[i].id)) list.splice(i, 1); else if (list[i].children) go(list[i].children); } };
    for (const l of draft.layers) go(l.children);
  });
}

/**
 * Pure function. Inserts nodes into a container (layer or group) at an index (default: on top).
 *
 * Examples:
 *     >>> // insertNodes(doc, [node], layerId)
 */
export function insertNodes(document, nodes, containerId, index = Infinity) {
  return produce(document, draft => {
    const at = locate(draft, containerId);
    const target = at ? at.node : draft.layers[draft.layers.length - 1];
    if (!target?.children) throw new Error("No layer to add to: the document has no unlocked layer.");
    target.children.splice(Math.min(index, target.children.length), 0, ...nodes);
  });
}

/**
 * Near-pure function (new ids). Puts the nodes into a new group placed where the topmost of them was. Returns the
 * document and the group's id.
 *
 * Examples:
 *     >>> // groupNodes(doc, [a, b]) → {document, id}
 */
export function groupNodes(document, ids) {
  const index = indexDoc(document);
  const order = topmostOnly(index, paintOrder(document, ids));
  if (!order.length) return {document, id: null};
  const top = order[order.length - 1];
  const P = parentMatrix(index, top);
  const kids = order.map(id => applyMatrix(index.get(id).node, mul(invert(P), parentMatrix(index, id))));
  const g = makeGroup(kids);
  const next = produce(document, draft => {
    const at = locate(draft, top);
    at.list.splice(at.index + 1, 0, g);
    const set = new Set(order);
    /** Command. Removes the grouped originals (all but the new group g) from a list and its descendants (mutates the draft). */
    const go = list => { for (let i = list.length - 1; i >= 0; i--) { if (set.has(list[i].id) && list[i] !== g) list.splice(i, 1); else if (list[i].children && list[i].id !== g.id) go(list[i].children); } };
    for (const l of draft.layers) go(l.children);
  });
  return {document: next, id: g.id};
}

/**
 * Pure function. Replaces each group with its children (its matrix and opacity passed down). Returns the document and
 * the ids of the released children.
 *
 * Examples:
 *     >>> // ungroupNodes(doc, [groupId]) → {document, ids: [a, b]}
 */
export function ungroupNodes(document, ids) {
  const index = indexDoc(document);
  const released = [];
  const next = produce(document, draft => {
    for (const id of ids) {
      const n = index.get(id)?.node;
      if (!n || n.type !== "group") continue;
      const at = locate(draft, id);
      const m = nodeMatrix(n);
      const kids = n.children.map(c => {
        const moved = applyMatrix(c, m);
        return (n.opacity ?? 1) < 1 ? {...moved, opacity: (moved.opacity ?? 1) * n.opacity} : moved;
      });
      at.list.splice(at.index, 1, ...kids);
      released.push(...kids.map(k => k.id));
    }
  });
  return {document: next, ids: released};
}

/**
 * Pure function. Restacks nodes inside their parents: front, forward, backward or back.
 *
 * Examples:
 *     >>> // arrange(doc, [id], "front")
 */
export function arrange(document, ids, how) {
  const set = new Set(ids);
  return produce(document, draft => {
    /** Command. Reorders the picked nodes within a list as `how` says ("front", "back", "forward", "backward"), then does the same in every group (mutates the draft). */
    const go = list => {
      if (list.some(n => set.has(n.id))) {
        const picked = list.filter(n => set.has(n.id)), rest = list.filter(n => !set.has(n.id));
        if (how === "front") list.splice(0, list.length, ...rest, ...picked);
        else if (how === "back") list.splice(0, list.length, ...picked, ...rest);
        else if (how === "forward") for (let i = list.length - 2; i >= 0; i--) { if (set.has(list[i].id) && !set.has(list[i + 1].id)) [list[i], list[i + 1]] = [list[i + 1], list[i]]; }
        else if (how === "backward") for (let i = 1; i < list.length; i++) { if (set.has(list[i].id) && !set.has(list[i - 1].id)) [list[i], list[i - 1]] = [list[i - 1], list[i]]; }
      }
      list.forEach(n => n.children && go(n.children));
    };
    for (const l of draft.layers) go(l.children);
  });
}

/**
 * Query (text boxes read font metrics). Aligns nodes' boxes to a reference box: left, hcenter, right, top, vcenter,
 * bottom.
 *
 * Args:
 *     document (Document)
 *     ids (string[])
 *     mode (string)
 *     ref ({x1, y1, x2, y2}): the selection's box, or an artboard's when one node is selected
 *
 * Examples:
 *     >>> // alignNodes(doc, [a, b], "left", box)
 */
export function alignNodes(document, ids, mode, ref) {
  let next = document;
  const index = indexDoc(document);
  for (const id of topmostOnly(index, ids)) {
    const b = worldBox(index, id);
    const dx = {left: ref.x1 - b.x1, right: ref.x2 - b.x2, hcenter: (ref.x1 + ref.x2 - b.x1 - b.x2) / 2}[mode] ?? 0;
    const dy = {top: ref.y1 - b.y1, bottom: ref.y2 - b.y2, vcenter: (ref.y1 + ref.y2 - b.y1 - b.y2) / 2}[mode] ?? 0;
    if (dx || dy) next = transformNodes(next, [id], translate(dx, dy));
  }
  return next;
}

/**
 * Query (text boxes read font metrics). Distributes three or more nodes: equal gaps between their boxes along x
 * ("hspace") or y ("vspace"), or evenly spaced centres ("hcenter", "vcenter"). The two outermost stay put.
 *
 * Examples:
 *     >>> // distributeNodes(doc, [a, b, c], "hspace")
 */
export function distributeNodes(document, ids, mode) {
  const index = indexDoc(document);
  const items = topmostOnly(index, ids).map(id => ({id, b: worldBox(index, id)}));
  if (items.length < 3) return document;
  const horizontal = mode === "hspace" || mode === "hcenter";
  const lo = horizontal ? "x1" : "y1", hi = horizontal ? "x2" : "y2";
  /** Pure function. Middle of an item's box along the distribution axis. @example // horizontal: centre({b: {x1: 0, x2: 10}}) // 5 */
  const centre = it => (it.b[lo] + it.b[hi]) / 2;
  items.sort((a, b) => centre(a) - centre(b));
  let next = document;
  const first = items[0], last = items[items.length - 1];
  if (mode.endsWith("center")) {
    const step = (centre(last) - centre(first)) / (items.length - 1);
    items.forEach((it, i) => { const d = centre(first) + i * step - centre(it); if (d) next = transformNodes(next, [it.id], horizontal ? translate(d, 0) : translate(0, d)); });
  } else {
    const total = items.reduce((s, it) => s + it.b[hi] - it.b[lo], 0);
    const gap = (last.b[hi] - first.b[lo] - total) / (items.length - 1);
    let cursor = first.b[hi] + gap;
    for (const it of items.slice(1, -1)) {
      const d = cursor - it.b[lo];
      if (d) next = transformNodes(next, [it.id], horizontal ? translate(d, 0) : translate(0, d));
      cursor += it.b[hi] - it.b[lo] + gap;
    }
  }
  return next;
}

/**
 * Query (text boxes read font metrics). Mirrors nodes about the centre of their joint box.
 *
 * Examples:
 *     >>> // flipNodes(doc, [id], "x")
 */
export function flipNodes(document, ids, axis) {
  const index = indexDoc(document);
  const b = selectionBox(index, ids);
  const cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2;
  return transformNodes(document, ids, axis === "x" ? scaleAbout(-1, 1, cx, cy) : scaleAbout(1, -1, cx, cy));
}

/**
 * Query (text outlines read the fonts). Converts shapes to editable paths and text to outlines.
 *
 * Examples:
 *     >>> // convertToPaths(doc, [rectId]) → the rect is now a path
 */
export function convertToPaths(document, ids) {
  const index = indexDoc(document);
  return produce(document, draft => {
    for (const id of ids) {
      const at = locate(draft, id), n = index.get(id)?.node;
      if (!at || !n) continue;
      at.list[at.index] = n.type === "text" ? outlineText(n) : toPath(n);
    }
  });
}

/**
 * Near-pure function (new ids). Makes a clipping group: the topmost selected node becomes the mask (first child).
 *
 * Examples:
 *     >>> // makeClip(doc, [photo, maskShape]) → {document, id}
 */
export function makeClip(document, ids) {
  const order = paintOrder(document, ids);
  if (order.length < 2) throw new Error("A clipping mask needs at least two objects: the top one becomes the mask.");
  const {document: grouped, id} = groupNodes(document, order);
  const next = produce(grouped, draft => {
    const g = locate(draft, id).node;
    const mask = g.children.pop();
    g.children.unshift(mask);
    g.clip = true;
    g.name = "Clip group";
  });
  return {document: next, id};
}

/**
 * Pure function. Releases clipping groups back into ordinary groups (the mask stays as a plain shape on top).
 *
 * Examples:
 *     >>> // releaseClip(doc, [groupId])
 */
export function releaseClip(document, ids) {
  return produce(document, draft => {
    for (const id of ids) {
      const at = locate(draft, id);
      if (!at || at.node.type !== "group" || !at.node.clip) continue;
      const g = at.node;
      g.clip = false;
      g.name = g.name === "Clip group" ? "Group" : g.name;
      const mask = g.children.shift();
      g.children.push(mask);
    }
  });
}

/**
 * Query (reads the path's geometry). Puts a text node on a path: the text takes the path's outline (in the text's
 * parent coordinates) as its guide; the path is removed.
 *
 * Examples:
 *     >>> // textOnPath(doc, textId, pathId)
 */
export function textOnPath(document, textId, pathId) {
  const index = indexDoc(document);
  const t = index.get(textId)?.node, p = index.get(pathId)?.node;
  if (!t || t.type !== "text") throw new Error("Text on a path needs one text object and one path or shape.");
  if (!p || !nodeSubpaths(p)) throw new Error("Text on a path needs a path or shape to follow.");
  const toTextParent = mul(invert(parentMatrix(index, textId)), mul(parentMatrix(index, pathId), nodeMatrix(p)));
  const guide = transformSubpaths(nodeSubpaths(p), toTextParent);
  const withText = setProps(document, [textId], {onPath: {subpaths: guide, offset: 0}, m: undefined, text: t.text.replace(/\n/g, " ")});
  return removeNodes(withText, [pathId]);
}

/**
 * Near-pure function (new ids). Deep copies of nodes with fresh ids, in world coordinates (ancestor matrices baked).
 *
 * Examples:
 *     >>> // copyNodes(doc, [id])[0].id !== id → true
 */
export function copyNodes(document, ids) {
  const index = indexDoc(document);
  return topmostOnly(index, paintOrder(document, ids)).map(id => reid(applyMatrix(index.get(id).node, parentMatrix(index, id))));
}

/**
 * Near-pure function (new ids). Adds a new empty layer on top and returns its id.
 *
 * Examples:
 *     >>> // addLayer(doc, "Layer 2") → {document, id}
 */
export function addLayer(document, name) {
  const l = makeLayer(name);
  return {document: produce(document, draft => { draft.layers.push(l); }), id: l.id};
}

/**
 * Pure function. Moves a node to another container (a layer or group) at an index, keeping its world position.
 *
 * Examples:
 *     >>> // moveNode(doc, id, layerId, 0)
 */
export function moveNode(document, id, containerId, index) {
  const idx = indexDoc(document);
  const n = idx.get(id)?.node;
  if (!n || id === containerId || (idx.get(containerId)?.ancestors ?? []).includes(id)) return document;
  const world = parentMatrix(idx, id), target = mul(parentMatrix(idx, containerId), nodeMatrix(idx.get(containerId).node.type === "layer" ? {} : idx.get(containerId).node));
  const moved = applyMatrix(n, mul(invert(target), world));
  return produce(document, draft => {
    const at = locate(draft, id);
    const dest = locate(draft, containerId).node.children;
    let i = index;
    if (at.list === dest && at.index < i) i -= 1;
    at.list.splice(at.index, 1);
    dest.splice(Math.max(0, Math.min(i, dest.length)), 0, moved);
  });
}

/**
 * Pure function. Moves a layer to a new index in the layer list.
 *
 * Examples:
 *     >>> // moveLayer(doc, layerId, 0)
 */
export function moveLayer(document, id, index) {
  return produce(document, draft => {
    const from = draft.layers.findIndex(l => l.id === id);
    if (from < 0) return;
    const [l] = draft.layers.splice(from, 1);
    draft.layers.splice(Math.max(0, Math.min(index, draft.layers.length)), 0, l);
  });
}
