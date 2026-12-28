// Move, hand, zoom and eyedropper.
import {app, notify} from "../state/app.svelte.js";
import {sampleComposite} from "../state/render.js";
import {findNode, insertAbove, rasterNode, updateNode, walk, removeNode} from "../engine/doc.js";
import {translate} from "../engine/affine.js";
import {rgbToHex} from "../engine/color.js";
import {Surface} from "../engine/surface.js";
import {Mask} from "../engine/mask.js";

const ZOOM_STEP = 2;  // one zoom-tool click doubles or halves the zoom

/**
 * Pure function. A layer node moved by (dx, dy): its pixels, mask and text position (groups move every child).
 * Surfaces are copied, never changed, so the old tree stays valid for undo.
 *
 * @param {object} node
 * @param {number} dx - Whole document pixels
 * @param {number} dy
 */
export function moveNodeBy(node, dx, dy) {
  const out = {...node};
  if (node.surface) out.surface = node.surface.moved(dx, dy);
  if (node.mask) out.mask = node.mask.moved(dx, dy);
  if (node.text) out.text = {...node.text, x: node.text.x + dx, y: node.text.y + dy};
  if (node.children) out.children = node.children.map(child => moveNodeBy(child, dx, dy));
  return out;
}

/**
 * Query. The topmost visible layer with paint under a document pixel (for the move tool's auto-select), or null.
 */
export function layerAt(nodes, x, y) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (!node.visible) continue;
    if (node.children) {
      const hit = layerAt(node.children, x, y);
      if (hit) return hit;
      continue;
    }
    const s = node.surface;
    if (!s || x < s.x || y < s.y || x >= s.x + s.width || y >= s.y + s.height) continue;
    if (s.ctx.getImageData(Math.floor(x - s.x), Math.floor(y - s.y), 1, 1).data[3] > 0) return node;
  }
  return null;
}

/** Query. Ids of the node and, for a group, all nodes inside it. */
function idsOf(node) {
  return node.children ? [...walk([node])].map(n => n.id) : [node.id];
}

let drag = null;

export const move = {
  cursor: () => "move",
  down(ctx) {
    const {editor} = ctx;
    if (app.options.move.autoSelect !== ctx.ctrl) {
      const hit = layerAt(editor.doc.layers, ctx.p.x, ctx.p.y);
      if (hit && hit.id !== editor.doc.activeId) editor.set({...editor.doc, activeId: hit.id});
    }
    const node = editor.active;
    if (!node) return notify("Select a layer to move.", "error");
    if (node.locked) return notify(`“${node.name}” is locked.`, "error");
    const selection = editor.doc.selection;
    if (selection && node.kind === "raster") {
      // Lift the selected pixels into a floating layer; the layer keeps a hole until the drop.
      const float = new Surface(editor.doc.width, editor.doc.height);
      const fctx = float.docContext();
      fctx.drawImage(node.surface.canvas, node.surface.x, node.surface.y);
      fctx.globalCompositeOperation = "destination-in";
      fctx.drawImage(selection.canvas(), 0, 0);
      const holed = node.surface.clone();
      const hctx = holed.docContext();
      hctx.globalCompositeOperation = "destination-out";
      hctx.drawImage(selection.canvas(), 0, 0);
      holed.touch();
      float.touch();
      const floating = rasterNode("Floating", float, {blend: node.blend, opacity: node.opacity});
      const before = editor.doc;
      let layers = updateNode(before.layers, node.id, n => ({...n, surface: holed}));
      layers = insertAbove(layers, floating, node.id);
      editor.set({...before, layers});
      drag = {start: ctx.p, before, nodeId: node.id, floatId: floating.id, ids: [floating.id], dx: 0, dy: 0};
    } else {
      drag = {start: ctx.p, before: editor.doc, nodeId: node.id, ids: idsOf(node), dx: 0, dy: 0};
    }
  },
  move(ctx) {
    if (!drag) return;
    let dx = Math.round(ctx.p.x - drag.start.x), dy = Math.round(ctx.p.y - drag.start.y);
    if (ctx.shift) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
    drag.dx = dx; drag.dy = dy;
    ctx.editor.setScene({transform: {layerId: drag.ids.length === 1 ? drag.ids[0] : null, ids: drag.ids, matrix: translate(dx, dy)}});
  },
  up(ctx) {
    if (!drag) return;
    const {editor} = ctx;
    const {dx, dy, before} = drag;
    editor.setScene({transform: null});
    if (drag.floatId) {
      const doc = editor.doc;
      const float = findNode(doc.layers, drag.floatId).surface;
      const target = findNode(doc.layers, drag.nodeId).surface.resized({x: 0, y: 0, w: doc.width, h: doc.height});
      target.docContext().drawImage(float.canvas, dx, dy);
      target.touch();
      const layers = updateNode(removeNode(doc.layers, drag.floatId), drag.nodeId, n => ({...n, surface: target}));
      const selection = shiftMask(doc.selection, dx, dy);
      editor.commit("Move selection", {...doc, layers, selection, activeId: drag.nodeId}, {icon: "mdi:cursor-move", before});
    } else if (dx || dy) {
      let layers = before.layers;
      for (const id of [drag.nodeId]) layers = updateNode(layers, id, n => moveNodeBy(n, dx, dy));
      editor.commit("Move", {...editor.doc, layers}, {icon: "mdi:cursor-move", before});
    } else if (editor.doc !== before) editor.commit("Select layer", editor.doc, {icon: "mdi:layers-outline", before});
    drag = null;
  },
  keydown(ctx, event) {
    const steps = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    const node = ctx.editor.active;
    if (!steps || !node || node.locked) return false;
    const k = event.shiftKey ? 10 : 1;
    const layers = updateNode(ctx.editor.doc.layers, node.id, n => moveNodeBy(n, steps[0] * k, steps[1] * k));
    ctx.editor.commit("Nudge", {...ctx.editor.doc, layers}, {icon: "mdi:cursor-move"});
    return true;
  },
  cancel(editor) {
    if (!drag) return;
    editor.setScene({transform: null});
    editor.set(drag.before);
    drag = null;
  },
};

/**
 * Command (allocates). A selection mask shifted by whole pixels (pixels moved past the edge are dropped).
 * @param {Mask|null} mask
 */
export function shiftMask(mask, dx, dy) {
  if (!mask || (!dx && !dy)) return mask;
  const {width, height, data} = mask;
  const out = new Uint8Array(width * height);
  for (let y = Math.max(0, dy); y < Math.min(height, height + dy); y++) {
    const from = (y - dy) * width;
    for (let x = Math.max(0, dx); x < Math.min(width, width + dx); x++) out[y * width + x] = data[from + x - dx];
  }
  return new Mask(width, height, out);
}

let pan = null;

export const hand = {
  cursor: () => (pan ? "grabbing" : "grab"),
  down(ctx) { pan = {x: ctx.screen.x, y: ctx.screen.y, panX: ctx.editor.view.panX, panY: ctx.editor.view.panY}; },
  move(ctx) {
    if (!pan) return;
    ctx.editor.view.panX = pan.panX + ctx.screen.x - pan.x;
    ctx.editor.view.panY = pan.panY + ctx.screen.y - pan.y;
  },
  up() { pan = null; },
};

/**
 * Pure function. The view after zooming by `factor` about a screen point, which stays under the pointer.
 *
 * @example zoomAbout({zoom: 1, panX: 0, panY: 0}, 2, 100, 50) // {zoom: 2, panX: -100, panY: -50}
 */
export function zoomAbout(view, factor, sx, sy) {
  const zoom = view.zoom * factor;
  return {zoom, panX: sx - (sx - view.panX) * factor, panY: sy - (sy - view.panY) * factor};
}

export const zoom = {
  cursor: ctx => (ctx?.alt ? "zoom-out" : "zoom-in"),
  down(ctx) {
    const next = zoomAbout(ctx.editor.view, ctx.alt ? 1 / ZOOM_STEP : ZOOM_STEP, ctx.screen.x, ctx.screen.y);
    Object.assign(ctx.editor.view, next);
  },
};

export const eyedropper = {
  cursor: () => "crosshair",
  down(ctx) { this.pick(ctx); },
  move(ctx) { if (ctx.buttons) this.pick(ctx); },
  /** Command. Sample the colour under the pointer into the foreground (or the background when `toBackground`, by default Alt). */
  pick(ctx, toBackground = ctx.alt) {
    const {editor, p} = ctx;
    let color = null;
    if (app.options.eyedropper.sampleAll) color = sampleComposite(editor, p.x, p.y);
    else {
      const s = editor.active?.surface;
      if (s && p.x >= s.x && p.y >= s.y && p.x < s.x + s.width && p.y < s.y + s.height) {
        const [r, g, b, a] = s.ctx.getImageData(Math.floor(p.x - s.x), Math.floor(p.y - s.y), 1, 1).data;
        color = {r, g, b, a};
      }
    }
    if (!color || color.a === 0) return;
    const hex = rgbToHex(color);
    if (toBackground) app.bg = hex; else app.fg = hex;
  },
};
