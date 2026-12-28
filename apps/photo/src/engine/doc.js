// The document: an immutable tree of layer nodes plus size, selection and saved selections.
// Lists run bottom to top (index 0 is drawn first). Every edit makes a new tree that shares unchanged nodes, so history
// keeps whole trees cheaply. Pixels live in Surfaces that nodes point to.
//
// Node fields (all kinds): id, kind ("raster" | "text" | "adjust" | "group" | "fill"), name, visible, opacity (0..1),
// blend (blendModes.js id; groups may use "pass"), locked, clip (clipped to the node below), mask (Surface | null),
// maskEnabled, maskOutside (0..1 value outside the mask's surface).
// raster: surface. text: surface (the rendered text) + text {...}. adjust: adjust {type, params}.
// group: children, collapsed. fill: fill {type: "solid", color} (drawn over the whole canvas).

import {Surface} from "./surface.js";

let nextId = 1;

/** Command. A fresh node id. */
export function newId() {
  return `n${nextId++}`;
}

/** Command. Make sure future ids do not collide with ids loaded from a file. */
export function reserveIds(nodes) {
  for (const node of walk(nodes)) {
    const n = Number(node.id.slice(1));
    if (n >= nextId) nextId = n + 1;
  }
}

const BASE = {visible: true, opacity: 1, blend: "normal", locked: false, clip: false, mask: null, maskEnabled: true, maskOutside: 1};

/** Command. A raster layer node around a surface. */
export function rasterNode(name, surface, extra = {}) {
  return {...BASE, id: newId(), kind: "raster", name, surface, ...extra};
}

/** Command. An adjustment layer node. */
export function adjustNode(name, type, params, extra = {}) {
  return {...BASE, id: newId(), kind: "adjust", name, adjust: {type, params}, ...extra};
}

/** Command. A group node. Groups pass through by default, as in common editors. */
export function groupNode(name, children = [], extra = {}) {
  return {...BASE, id: newId(), kind: "group", name, blend: "pass", children, collapsed: false, ...extra};
}

/** Command. A solid fill layer node. */
export function fillNode(name, color, extra = {}) {
  return {...BASE, id: newId(), kind: "fill", name, fill: {type: "solid", color}, ...extra};
}

/** Command. A text layer node; the caller renders `surface` from `text` (text.js). */
export function textNode(name, text, surface, extra = {}) {
  return {...BASE, id: newId(), kind: "text", name, text, surface, ...extra};
}

/**
 * Command. A new document with one white background layer (or transparent when background is null).
 *
 * @param {number} width
 * @param {number} height
 * @param {{name?: string, background?: string|null}} [options]
 */
export function newDocument(width, height, {name = "Untitled", background = "#ffffff"} = {}) {
  const surface = new Surface(width, height);
  if (background) surface.fill(background);
  const layer = rasterNode(background ? "Background" : "Layer 1", surface);
  return {name, width, height, layers: [layer], activeId: layer.id, selection: null, channels: []};
}

/**
 * Pure function. Every node, depth first, bottom to top, parents before their children.
 *
 * @param {object[]} nodes
 * @returns {Generator<object>}
 *
 * @example [...walk([{id: "a", children: [{id: "b"}]}, {id: "c"}])].map(n => n.id) // ["a", "b", "c"]
 */
export function* walk(nodes) {
  for (const node of nodes) {
    yield node;
    if (node.children) yield* walk(node.children);
  }
}

/**
 * Pure function. The node with this id, or null.
 *
 * @example findNode([{id: "a", children: [{id: "b"}]}], "b") // {id: "b"}
 */
export function findNode(nodes, id) {
  for (const node of walk(nodes)) if (node.id === id) return node;
  return null;
}

/**
 * Pure function. Where a node sits: its parent's id (null at the top level), its index there, and its depth.
 *
 * @example locate([{id: "g", children: [{id: "x"}, {id: "y"}]}], "y") // {parentId: "g", index: 1, depth: 1}
 * @example locate([{id: "a"}], "zz") // null
 */
export function locate(nodes, id, parentId = null, depth = 0) {
  for (let index = 0; index < nodes.length; index++) {
    if (nodes[index].id === id) return {parentId, index, depth};
    if (nodes[index].children) {
      const found = locate(nodes[index].children, id, nodes[index].id, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Pure function. The list a parent id points to (null = top level).
 *
 * @example siblings([{id: "g", children: [{id: "x"}]}], "g") // [{id: "x"}]
 */
export function siblings(nodes, parentId) {
  return parentId === null ? nodes : findNode(nodes, parentId)?.children ?? null;
}

/**
 * Pure function. A new tree with one node replaced by fn(node). Unchanged branches are shared.
 *
 * @example updateNode([{id: "a", opacity: 1}], "a", n => ({...n, opacity: 0.5})) // [{id: "a", opacity: 0.5}]
 */
export function updateNode(nodes, id, fn) {
  let changed = false;
  const out = nodes.map(node => {
    if (node.id === id) { changed = true; return fn(node); }
    if (node.children) {
      const children = updateNode(node.children, id, fn);
      if (children !== node.children) { changed = true; return {...node, children}; }
    }
    return node;
  });
  return changed ? out : nodes;
}

/**
 * Pure function. A new tree without the node.
 *
 * @example removeNode([{id: "a"}, {id: "g", children: [{id: "b"}]}], "b") // [{id: "a"}, {id: "g", children: []}]
 */
export function removeNode(nodes, id) {
  const out = [];
  let changed = false;
  for (const node of nodes) {
    if (node.id === id) { changed = true; continue; }
    if (node.children) {
      const children = removeNode(node.children, id);
      if (children !== node.children) { changed = true; out.push({...node, children}); continue; }
    }
    out.push(node);
  }
  return changed ? out : nodes;
}

/**
 * Pure function. A new tree with `node` inserted into a parent's list (null = top level) at an index (bottom = 0).
 *
 * @example insertNode([{id: "a"}], {id: "b"}, null, 1) // [{id: "a"}, {id: "b"}]
 * @example insertNode([{id: "g", children: []}], {id: "b"}, "g", 0) // [{id: "g", children: [{id: "b"}]}]
 */
export function insertNode(nodes, node, parentId, index) {
  if (parentId === null) return [...nodes.slice(0, index), node, ...nodes.slice(index)];
  return updateNode(nodes, parentId, parent => ({...parent, children: insertNode(parent.children, node, null, index)}));
}

/**
 * Pure function. A new tree with `node` inserted just above the node with id `aboveId` (same parent), or at the top
 * when aboveId is missing.
 *
 * @example insertAbove([{id: "a"}, {id: "c"}], {id: "b"}, "a") // [{id: "a"}, {id: "b"}, {id: "c"}]
 */
export function insertAbove(nodes, node, aboveId) {
  const at = aboveId && locate(nodes, aboveId);
  return at ? insertNode(nodes, node, at.parentId, at.index + 1) : [...nodes, node];
}

/**
 * Pure function. True when `id` is `ancestorId` or lies inside it.
 *
 * @example isInside([{id: "g", children: [{id: "x"}]}], "x", "g") // true
 */
export function isInside(nodes, id, ancestorId) {
  if (id === ancestorId) return true;
  const ancestor = findNode(nodes, ancestorId);
  return Boolean(ancestor?.children && findNode(ancestor.children, id));
}

/**
 * Pure function. A new tree with a node moved to a parent list (null = top) at an index counted in the list without it.
 *
 * @example moveNode([{id: "a"}, {id: "b"}, {id: "c"}], "a", null, 2) // [{id: "b"}, {id: "c"}, {id: "a"}]
 */
export function moveNode(nodes, id, parentId, index) {
  const node = findNode(nodes, id);
  if (!node || (parentId !== null && isInside(nodes, parentId, id))) return nodes;
  return insertNode(removeNode(nodes, id), node, parentId, index);
}

/**
 * Pure function. Rows for the layers panel: top of the stack first, children under their open group, with depth.
 *
 * @example layerRows([{id: "a"}, {id: "g", collapsed: false, children: [{id: "x"}]}]).map(r => `${r.node.id}${r.depth}`) // ["g0", "x1", "a0"]
 */
export function layerRows(nodes, depth = 0) {
  const rows = [];
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    rows.push({node, depth});
    if (node.children && !node.collapsed) rows.push(...layerRows(node.children, depth + 1));
  }
  return rows;
}

/**
 * Pure function. A name not yet used in the tree: "Layer 3" after "Layer 1" and "Layer 2".
 *
 * @example uniqueName([{name: "Layer 1"}, {name: "Layer 2"}], "Layer") // "Layer 3"
 */
export function uniqueName(nodes, base) {
  const names = new Set([...walk(nodes)].map(node => node.name));
  for (let n = 1; ; n++) if (!names.has(`${base} ${n}`)) return `${base} ${n}`;
}

/**
 * Pure function. Every surface the tree points to (layers, rendered text and masks).
 *
 * @example surfacesOf([{surface: "s1", mask: null}, {children: [{surface: "s2", mask: "m"}]}]) // ["s1", "s2", "m"]
 */
export function surfacesOf(nodes) {
  const out = [];
  for (const node of walk(nodes)) {
    if (node.surface) out.push(node.surface);
    if (node.mask) out.push(node.mask);
  }
  return out;
}
