// Layer commands: new, duplicate, delete, group, merge, masks, clipping, order.
import {
  adjustNode, fillNode, findNode, groupNode, insertAbove, insertNode, layerRows, locate, moveNode, newId, rasterNode, removeNode, siblings, uniqueName,
  updateNode,
} from "../engine/doc.js";
import {Surface} from "../engine/surface.js";
import {compositeNodes} from "../state/render.js";
import {app, notify} from "../state/app.svelte.js";

/** Query. True when a document has an active layer. */
const hasLayer = editor => Boolean(editor?.active);

/**
 * Command (allocates surfaces). A deep copy of a node with new ids and copied pixels, named "<name> copy".
 */
export function duplicateNode(node, rename = true) {
  const copy = {...node, id: newId()};
  if (rename) copy.name = `${node.name} copy`;
  if (node.surface) copy.surface = node.surface.clone();
  if (node.mask) copy.mask = node.mask.clone();
  if (node.children) copy.children = node.children.map(child => duplicateNode(child, false));
  return copy;
}

/** Command. Add a node above the active one (or at the top) and make it active, as one history step. */
export function addNode(editor, node, label, icon = "mdi:layers-plus") {
  const layers = insertAbove(editor.doc.layers, node, editor.doc.activeId);
  editor.commit(label, {...editor.doc, layers, activeId: node.id}, {icon});
}

/** Command. A new transparent raster layer above the active one. */
export function newLayer(editor, name = uniqueName(editor.doc.layers, "Layer")) {
  const node = rasterNode(name, new Surface(editor.doc.width, editor.doc.height));
  addNode(editor, node, "New layer");
  return node;
}

/**
 * Command. Bake a set of nodes into one straight-alpha surface covering the document (GPU composite).
 * @returns {Surface}
 */
export function bakeNodes(editor, nodes) {
  const image = compositeNodes(editor, nodes);
  const surface = new Surface(editor.doc.width, editor.doc.height);
  surface.ctx.putImageData(image, 0, 0);
  surface.touch();
  return surface;
}

/** Command. Replace a layer (group, text, fill) by a raster layer of how it looks. */
function rasterize(editor) {
  const node = editor.active;
  if (node.kind === "raster") return notify("This layer is already pixels.");
  if (node.kind === "adjust") return notify("Adjustment layers have no pixels to rasterize; merge them down instead.", "error");
  const surface = bakeNodes(editor, [{...node, opacity: 1, blend: "normal", mask: null, clip: false}]);
  const replacement = {...rasterNode(node.name, surface), id: node.id, opacity: node.opacity, blend: node.blend === "pass" ? "normal" : node.blend, mask: node.mask, maskEnabled: node.maskEnabled, maskOutside: node.maskOutside, clip: node.clip, visible: node.visible};
  editor.commit("Rasterize", {...editor.doc, layers: updateNode(editor.doc.layers, node.id, () => replacement)}, {icon: "mdi:checkerboard"});
}

/** Command. Merge the active layer into the one below it. */
function mergeDown(editor) {
  const node = editor.active;
  const at = locate(editor.doc.layers, node.id);
  const list = siblings(editor.doc.layers, at.parentId);
  if (at.index === 0) return notify("There is no layer below to merge into.", "error");
  const below = list[at.index - 1];
  if (below.kind === "adjust") return notify("The layer below is an adjustment layer; merge it into pixels first.", "error");
  const surface = bakeNodes(editor, [{...below, opacity: 1, blend: "normal", clip: false}, node.clip ? node : {...node, clip: false}]);
  const merged = {...rasterNode(below.name, surface), id: below.id, opacity: below.opacity, blend: below.blend === "pass" ? "normal" : below.blend, visible: below.visible};
  let layers = removeNode(editor.doc.layers, node.id);
  layers = updateNode(layers, below.id, () => merged);
  editor.commit("Merge down", {...editor.doc, layers, activeId: below.id}, {icon: "mdi:layers-triple-outline"});
}

/** Command. Merge every visible layer into one, keeping hidden layers. */
function mergeVisible(editor) {
  const visible = editor.doc.layers.filter(n => n.visible);
  if (!visible.length) return;
  const surface = bakeNodes(editor, visible);
  const merged = rasterNode("Merged", surface);
  const layers = [...editor.doc.layers.filter(n => !n.visible), merged];
  editor.commit("Merge visible", {...editor.doc, layers, activeId: merged.id}, {icon: "mdi:layers-triple"});
}

/** Command. Flatten the whole image onto one opaque layer (white below transparent parts). */
function flatten(editor) {
  const surface = bakeNodes(editor, editor.doc.layers);
  const ctx = surface.docContext();
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, editor.doc.width, editor.doc.height);
  surface.touch();
  const layer = rasterNode("Background", surface);
  editor.commit("Flatten image", {...editor.doc, layers: [layer], activeId: layer.id}, {icon: "mdi:layers-off-outline"});
}

/** Command. Put the active layer in a new group. */
function groupActive(editor) {
  const node = editor.active;
  const group = groupNode(uniqueName(editor.doc.layers, "Group"), [node]);
  const at = locate(editor.doc.layers, node.id);
  const layers = insertNode(removeNode(editor.doc.layers, node.id), group, at.parentId, at.index);
  editor.commit("Group layers", {...editor.doc, layers, activeId: group.id}, {icon: "mdi:folder-outline"});
}

/** Command. Move a group's children out of it and remove the group. */
function ungroup(editor) {
  const group = editor.active;
  if (group.kind !== "group") return notify("Select a group to ungroup.", "error");
  const at = locate(editor.doc.layers, group.id);
  let layers = removeNode(editor.doc.layers, group.id);
  group.children.forEach((child, i) => { layers = insertNode(layers, child, at.parentId, at.index + i); });
  editor.commit("Ungroup", {...editor.doc, layers, activeId: group.children.at(-1)?.id ?? null}, {icon: "mdi:folder-open-outline"});
}

/** Command. Delete the active layer; the next one down becomes active. */
function deleteLayer(editor) {
  const node = editor.active;
  const at = locate(editor.doc.layers, node.id);
  const list = siblings(editor.doc.layers, at.parentId);
  const next = list[at.index - 1] ?? list[at.index + 1] ?? (at.parentId ? findNode(editor.doc.layers, at.parentId) : null);
  editor.commit("Delete layer", {...editor.doc, layers: removeNode(editor.doc.layers, node.id), activeId: next?.id ?? null}, {icon: "mdi:delete-outline"});
}

/** Command. Move the active layer up (+1) or down (-1) within its list, or to the top/bottom (±Infinity). */
function shift(editor, delta) {
  const node = editor.active;
  const at = locate(editor.doc.layers, node.id);
  const count = siblings(editor.doc.layers, at.parentId).length;
  const index = Math.max(0, Math.min(count - 1, delta === Infinity ? count - 1 : delta === -Infinity ? 0 : at.index + delta));
  if (index === at.index) return;
  editor.commit(delta > 0 ? "Bring forward" : "Send backward", {...editor.doc, layers: moveNode(editor.doc.layers, node.id, at.parentId, index)}, {icon: "mdi:swap-vertical"});
}

/**
 * Command. Add a layer mask: white (reveal all), black (hide all), or from the selection. The mask becomes the paint target.
 * @param {"reveal"|"hide"|"selection"} kind
 */
export function addMask(editor, kind) {
  const node = editor.active;
  if (node.mask) return notify(`“${node.name}” already has a mask.`);
  const {width, height, selection} = editor.doc;
  const mask = new Surface(width, height).fill(kind === "reveal" || (kind === "selection" && !selection) ? "#ffffff" : "#000000");
  if (kind === "selection" && selection) {
    const ctx = mask.docContext();
    ctx.drawImage(selection.canvas(), 0, 0);
    mask.touch();
  }
  const outside = kind === "hide" || (kind === "selection" && selection) ? 0 : 1;
  const layers = updateNode(editor.doc.layers, node.id, n => ({...n, mask, maskEnabled: true, maskOutside: outside}));
  editor.commit("Add layer mask", {...editor.doc, layers, selection: kind === "selection" ? null : editor.doc.selection}, {icon: "mdi:circle-half-full"});
  editor.maskMode = true;  // the new mask is what the next brush stroke paints on (click the layer's picture to paint its pixels again)
}

/** Command. Remove the active layer's mask, or bake it into the pixels first when apply is true. */
function removeMask(editor, apply) {
  const node = editor.active;
  if (!node.mask) return notify(`“${node.name}” has no mask.`, "error");
  if (apply && node.kind !== "raster") return notify("Only pixel layers can take a mask into their pixels.", "error");
  let surface = node.surface;
  if (apply) {
    surface = node.surface.resized({x: 0, y: 0, w: editor.doc.width, h: editor.doc.height});
    const image = surface.ctx.getImageData(0, 0, surface.width, surface.height);
    const m = node.mask;
    const maskData = m.ctx.getImageData(0, 0, m.width, m.height).data;
    const outside = Math.round(node.maskOutside * 255);
    for (let y = 0; y < surface.height; y++) for (let x = 0; x < surface.width; x++) {
      const mx = x - m.x, my = y - m.y;
      const v = mx < 0 || my < 0 || mx >= m.width || my >= m.height ? outside : maskData[(my * m.width + mx) * 4];
      const i = (y * surface.width + x) * 4 + 3;
      image.data[i] = image.data[i] * v / 255;
    }
    surface.ctx.putImageData(image, 0, 0);
    surface.touch();
  }
  const layers = updateNode(editor.doc.layers, node.id, n => ({...n, surface, mask: null}));
  editor.maskMode = false;
  editor.commit(apply ? "Apply layer mask" : "Delete layer mask", {...editor.doc, layers}, {icon: "mdi:circle-off-outline"});
}

/** Command. Toggle one boolean field of the active node as a history step. */
function toggle(editor, field, label, icon) {
  const node = editor.active;
  editor.commit(label, {...editor.doc, layers: updateNode(editor.doc.layers, node.id, n => ({...n, [field]: !n[field]}))}, {icon});
}

/**
 * Command. Change fields of one node as one history step (Layers panel: eye, lock, rename, blend mode).
 *
 * @param {object} editor
 * @param {string} id - Node id
 * @param {object} patch - Fields to set on the node
 * @param {string} label - History label
 * @param {string} icon
 */
export function patchNode(editor, id, patch, label, icon = "mdi:layers-outline") {
  editor.commit(label, {...editor.doc, layers: updateNode(editor.doc.layers, id, n => ({...n, ...patch}))}, {icon});
}

/** Command. A new solid fill layer in the foreground colour. */
function newFill(editor) {
  addNode(editor, fillNode(uniqueName(editor.doc.layers, "Color fill"), app.fg), "New fill layer", "mdi:format-color-fill");
}

/** Command. Copy the selected pixels of the active layer (or the whole layer) to a new layer. */
function layerViaCopy(editor, cut) {
  const node = editor.active;
  const selection = editor.doc.selection;
  if (!selection || node.kind !== "raster") {
    if (cut) return notify("Make a selection on a pixel layer to cut it to a new layer.", "error");
    return addNode(editor, duplicateNode(node), "Duplicate layer", "mdi:content-duplicate");
  }
  const surface = new Surface(editor.doc.width, editor.doc.height);
  const ctx = surface.docContext();
  ctx.drawImage(node.surface.canvas, node.surface.x, node.surface.y);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(selection.canvas(), 0, 0);
  surface.touch();
  const copy = rasterNode(uniqueName(editor.doc.layers, "Layer"), surface);
  let layers = editor.doc.layers;
  if (cut) {
    const holed = node.surface.clone();
    const hctx = holed.docContext();
    hctx.globalCompositeOperation = "destination-out";
    hctx.drawImage(selection.canvas(), 0, 0);
    holed.touch();
    layers = updateNode(layers, node.id, n => ({...n, surface: holed}));
  }
  layers = insertAbove(layers, copy, node.id);
  editor.commit(cut ? "Layer via cut" : "Layer via copy", {...editor.doc, layers, activeId: copy.id}, {icon: "mdi:content-copy"});
}

/** Layer commands. Each: {label, shortcut, icon, run(editor), enabled(editor)}. */
export const LAYER_COMMANDS = {
  "layer.new": {label: "New layer", shortcut: "Alt+Mod+L", icon: "mdi:layers-plus", run: editor => newLayer(editor)},
  "layer.newGroup": {label: "New group", icon: "mdi:folder-plus-outline", run: editor => addNode(editor, groupNode(uniqueName(editor.doc.layers, "Group")), "New group", "mdi:folder-plus-outline")},
  "layer.newFill": {label: "New color fill layer", icon: "mdi:format-color-fill", run: newFill},
  "layer.duplicate": {label: "Duplicate layer", icon: "mdi:content-duplicate", enabled: hasLayer, run: editor => addNode(editor, duplicateNode(editor.active), "Duplicate layer", "mdi:content-duplicate")},
  "layer.viaCopy": {label: "Layer via copy", shortcut: "Mod+J", icon: "mdi:content-copy", enabled: hasLayer, run: editor => layerViaCopy(editor, false)},
  "layer.viaCut": {label: "Layer via cut", shortcut: "Shift+Mod+J", icon: "mdi:content-cut", enabled: hasLayer, run: editor => layerViaCopy(editor, true)},
  "layer.delete": {label: "Delete layer", icon: "mdi:delete-outline", enabled: hasLayer, run: deleteLayer},
  "layer.group": {label: "Group layer", shortcut: "Mod+G", icon: "mdi:folder-outline", enabled: hasLayer, run: groupActive},
  "layer.ungroup": {label: "Ungroup", shortcut: "Shift+Mod+G", icon: "mdi:folder-open-outline", enabled: editor => editor?.active?.kind === "group", run: ungroup},
  "layer.mergeDown": {label: "Merge down", shortcut: "Mod+E", icon: "mdi:layers-triple-outline", enabled: hasLayer, run: mergeDown},
  "layer.mergeVisible": {label: "Merge visible", shortcut: "Shift+Mod+E", icon: "mdi:layers-triple", run: mergeVisible},
  "layer.flatten": {label: "Flatten image", icon: "mdi:layers-off-outline", run: flatten},
  "layer.rasterize": {label: "Rasterize layer", icon: "mdi:checkerboard", enabled: editor => ["text", "group", "fill"].includes(editor?.active?.kind), run: rasterize},
  "layer.clip": {label: "Clipping mask", shortcut: "Alt+Mod+G", icon: "mdi:arrow-collapse-down", enabled: hasLayer, run: editor => toggle(editor, "clip", "Clipping mask", "mdi:arrow-collapse-down")},
  "layer.maskReveal": {label: "Add mask: reveal all", icon: "mdi:circle-outline", enabled: hasLayer, run: editor => addMask(editor, "reveal")},
  "layer.maskHide": {label: "Add mask: hide all", icon: "mdi:circle", enabled: hasLayer, run: editor => addMask(editor, "hide")},
  "layer.maskSelection": {label: "Add mask from selection", icon: "mdi:circle-half-full", enabled: editor => hasLayer(editor) && Boolean(editor.doc.selection), run: editor => addMask(editor, "selection")},
  "layer.maskApply": {label: "Apply layer mask", icon: "mdi:check-circle-outline", enabled: editor => Boolean(editor?.active?.mask), run: editor => removeMask(editor, true)},
  "layer.maskDelete": {label: "Delete layer mask", icon: "mdi:circle-off-outline", enabled: editor => Boolean(editor?.active?.mask), run: editor => removeMask(editor, false)},
  "layer.maskToggle": {label: "Disable layer mask", icon: "mdi:eye-off-outline", enabled: editor => Boolean(editor?.active?.mask), run: editor => toggle(editor, "maskEnabled", "Toggle layer mask", "mdi:eye-off-outline")},
  "layer.maskMode": {label: "Paint on mask", shortcut: "\\", icon: "mdi:brush-variant", enabled: editor => Boolean(editor?.active?.mask), run: editor => { editor.maskMode = !editor.maskMode; }},
  "layer.forward": {label: "Bring forward", shortcut: "Mod+]", icon: "mdi:arrange-bring-forward", enabled: hasLayer, run: editor => shift(editor, 1)},
  "layer.backward": {label: "Send backward", shortcut: "Mod+[", icon: "mdi:arrange-send-backward", enabled: hasLayer, run: editor => shift(editor, -1)},
  "layer.front": {label: "Bring to front", shortcut: "Shift+Mod+]", icon: "mdi:arrange-bring-to-front", enabled: hasLayer, run: editor => shift(editor, Infinity)},
  "layer.back": {label: "Send to back", shortcut: "Shift+Mod+[", icon: "mdi:arrange-send-to-back", enabled: hasLayer, run: editor => shift(editor, -Infinity)},
  "layer.lock": {label: "Lock layer", shortcut: "Mod+/", icon: "mdi:lock-outline", enabled: hasLayer, run: editor => toggle(editor, "locked", "Lock layer", "mdi:lock-outline")},
  "layer.selectAbove": {label: "Select layer above", shortcut: "Alt+]", icon: "mdi:chevron-up", run: editor => step(editor, 1)},
  "layer.selectBelow": {label: "Select layer below", shortcut: "Alt+[", icon: "mdi:chevron-down", run: editor => step(editor, -1)},
};

/** Command. Make the next layer up (+1) or down (-1) in the layers panel active. */
function step(editor, delta) {
  const rows = layerRows(editor.doc.layers);
  const index = rows.findIndex(row => row.node.id === editor.doc.activeId);
  const next = rows[index - delta];
  if (next) editor.set({...editor.doc, activeId: next.node.id});
}

export {adjustNode};
