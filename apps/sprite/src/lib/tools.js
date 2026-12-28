/**
 * The drawing tools. beginStroke starts a gesture at a canvas pixel and returns {move(x, y, mods), end()}; the canvas
 * view feeds it pointer positions in canvas pixels. Every gesture that changes pixels is one undo step.
 */
import {Recorder} from "./recorder.js";
import {hexToPixel} from "./color.js";
import {linePoints, snapLineEnd, dragBox, rectPoints, ellipsePoints, brushOffsets, pixelPerfectDrop, mirrorPoints, ditherAt, floodIndices, shadeColor} from "./raster_ops.js";

const LABELS = {pencil: "Pencil", eraser: "Erase", line: "Line", rect: "Rectangle", ellipse: "Ellipse", fill: "Fill", dither: "Dither", shade: "Shade"};
const NONE = {move() {}, end() {}};

/**
 * Command. Start a tool gesture.
 *
 * @param {import("./editor.svelte.js").Editor} ed
 * @param {number} x @param {number} y - canvas pixel under the pointer (may be outside the canvas)
 * @param {number} button - 0 primary, 2 secondary
 * @param {{shift:boolean, alt:boolean, ctrl:boolean}} mods
 * @returns {{move: (x:number, y:number, mods:object) => void, end: () => void}}
 */
export function beginStroke(ed, x, y, button, mods) {
  const tool = ed.tool;
  if (tool === "picker") return pick(ed, x, y, button);
  if (tool === "select") return selectBox(ed, x, y, mods);
  if (tool === "wand") return wand(ed, x, y, mods);
  if (tool === "move") return move(ed, x, y);
  if (ed.layer.locked) { ed.say("Layer is locked"); return NONE; }
  if (!ed.layer.visible) { ed.say("Layer is hidden"); return NONE; }
  ed.commitFloating();
  return paint(ed, x, y, button, mods);
}

/** Pure function. Canvas pixel to the target's coordinates (tile cells in Map mode). */
function toTarget(ed, t, x, y) {
  if (t.kind !== "map") return [x, y];
  return [Math.floor(x / ed.doc.tileset.tileWidth), Math.floor(y / ed.doc.tileset.tileHeight)];
}

/** Command. The painting tools: pencil, eraser, line, rectangle, ellipse, fill, dither, shade. */
function paint(ed, x0, y0, button, mods) {
  const tool = ed.tool, t = ed.target(), rec = new Recorder(ed.doc), opt = ed.options, doc = ed.doc;
  if (tool === "shade" && t.kind === "map") { ed.say("Shade paints colours: switch the tilemap to Pixels"); return NONE; }
  const ink = tool === "eraser" ? 0 : ed.ink(button);
  const size = t.kind === "map" ? 1 : opt.size;
  const offsets = brushOffsets(size);
  const palette = doc.palette.map(hexToPixel);
  const shaded = new Set();  // shade each pixel once per stroke
  const inside = (x, y) => x >= 0 && y >= 0 && x < t.w && y < t.h && (t.kind === "map" || ed.allowed(x, y));

  /** Command. Write one point through the target, applying the tool's ink rule. */
  const put = (x, y) => {
    if (!inside(x, y)) return;
    const loc = t.loc(x, y);
    if (!loc) return;
    if (tool === "dither" && !ditherAt(x, y, opt.dither)) return;
    if (tool === "shade") {
      const id = `${loc[0]}/${loc[1]}`;
      if (shaded.has(id)) return;
      shaded.add(id);
      rec.write(loc[0], loc[1], shadeColor(t.get(x, y), palette, button === 2 ? -1 : 1));
      return;
    }
    rec.write(loc[0], loc[1], ink);
  };
  /** Command. Stamp the brush at a point and its mirror images. */
  const stamp = (x, y) => {
    for (const [mx, my] of mirrorPoints(x, y, t.w, t.h, {x: opt.mirrorX, y: opt.mirrorY}))
      for (const [ox, oy] of offsets) put(mx + ox, my + oy);
  };
  /** Command. Undo the stamp at a point (pixel-perfect corner removal; one-pixel brush). */
  const unstamp = (x, y) => {
    for (const [mx, my] of mirrorPoints(x, y, t.w, t.h, {x: opt.mirrorX, y: opt.mirrorY})) {
      const loc = inside(mx, my) && t.loc(mx, my);
      if (loc) rec.revert(loc[0], loc[1]);
    }
  };
  const done = () => { if (rec.commit(LABELS[tool])) doc.touch(); };

  const [sx, sy] = toTarget(ed, t, x0, y0);
  if (tool === "fill") {
    fillAt(ed, t, sx, sy, ink, rec);
    done();
    return NONE;
  }
  if (["line", "rect", "ellipse"].includes(tool)) {
    const draw = (x, y, m) => {
      rec.revertAll();
      [x, y] = toTarget(ed, t, x, y);
      if (tool === "line") {
        const [ex, ey] = m.shift ? snapLineEnd(sx, sy, x, y) : [x, y];
        for (const [px, py] of linePoints(sx, sy, ex, ey)) stamp(px, py);
      } else {
        const box = dragBox(sx, sy, x, y, m.shift);
        const points = tool === "rect" ? rectPoints(box, opt.filled) : ellipsePoints(box, opt.filled);
        for (const [px, py] of points) stamp(px, py);
      }
      doc.touch();
    };
    draw(x0, y0, mods);
    return {move: draw, end: done};
  }
  // Freehand: pencil, eraser, dither, shade.
  const perfect = opt.pixelPerfect && size === 1 && (tool === "pencil" || tool === "eraser");
  const path = [[sx, sy]];
  stamp(sx, sy);
  doc.touch();
  return {
    move(x, y) {
      [x, y] = toTarget(ed, t, x, y);
      const [lx, ly] = path.at(-1);
      if (x === lx && y === ly) return;
      for (const [px, py] of linePoints(lx, ly, x, y).slice(1)) {
        path.push([px, py]);
        stamp(px, py);
        const drop = perfect ? pixelPerfectDrop(path) : -1;
        if (drop >= 0) { unstamp(...path[drop]); path.splice(drop, 1); }
      }
      doc.touch();
    },
    end: done,
  };
}

/** Command. Flood fill from a target point (contiguous or global, clipped to the selection, plain or dithered). */
function fillAt(ed, t, x, y, ink, rec) {
  if (x < 0 || y < 0 || x >= t.w || y >= t.h) return;
  const view = new Float64Array(t.w * t.h);  // the target's values as one plane (tile pixels gathered across tiles)
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) {
    const masked = t.kind !== "map" && !ed.allowed(i, j);
    view[j * t.w + i] = masked ? -1 : t.get(i, j);  // -1: outside the selection, a wall for the fill
  }
  if (view[y * t.w + x] === -1) return;
  const dither = ed.tool === "fill" && ed.options.ditherFill;
  for (const index of floodIndices(view, t.w, t.h, x, y, ed.options.contiguous)) {
    const i = index % t.w, j = (index - i) / t.w;
    if (dither && !ditherAt(i, j, ed.options.dither)) continue;
    const loc = t.loc(i, j);
    if (loc) rec.write(loc[0], loc[1], ink);
  }
}

/** Command. Eyedropper: take the colour (or tile number in Map mode) under the pointer. */
function pick(ed, x, y, button) {
  const doc = ed.doc;
  const take = (px, py) => {
    if (px < 0 || py < 0 || px >= doc.width || py >= doc.height) return;
    if (ed.mapMode) {
      const n = ed.target().get(Math.floor(px / doc.tileset.tileWidth), Math.floor(py / doc.tileset.tileHeight));
      button === 2 ? (ed.secondaryTile = n) : (ed.primaryTile = n);
      return;
    }
    const c = ed.flatten()[py * doc.width + px];
    button === 2 ? (ed.secondary = c) : (ed.primary = c);
  };
  take(x, y);
  return {move: take, end() {}};
}

/** Pure function. Combine a new selection area with an old mask: replace, add (shift) or subtract (alt). */
function combine(old, area, mods) {
  if (!old || (!mods.shift && !mods.alt)) return area;
  return old.map((v, i) => (mods.alt ? (v && !area[i] ? 1 : 0) : v || area[i] ? 1 : 0));
}

/** Command. Rectangle selection drag. A click without a drag deselects. */
function selectBox(ed, x0, y0, mods) {
  ed.commitFloating();
  const W = ed.doc.width, H = ed.doc.height, start = ed.selection?.mask ?? null;
  let moved = false;
  const update = (x, y, m = mods) => {
    moved ||= x !== x0 || y !== y0;
    const box = dragBox(Math.max(0, Math.min(W - 1, x0)), Math.max(0, Math.min(H - 1, y0)), Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)), m.shift && !start);
    const area = new Uint8Array(W * H);
    for (let j = box.y; j < box.y + box.h; j++) area.fill(1, j * W + box.x, j * W + box.x + box.w);
    ed.setSelection(combine(start, area, mods));
  };
  update(x0, y0);
  return {move: update, end() { if (!moved && !mods.shift && !mods.alt) ed.selection = null; }};
}

/** Command. Magic wand: select the same-colour region under the pointer in the active layer (shift adds, alt subtracts). */
function wand(ed, x, y, mods) {
  ed.commitFloating();
  const W = ed.doc.width, H = ed.doc.height;
  if (x < 0 || y < 0 || x >= W || y >= H) return NONE;
  const t = ed.layer.kind === "pixels" || ed.tileMode === "pixels" ? ed.target() : null;
  const view = new Float64Array(W * H);
  const flat = t ? null : ed.flatten();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) view[j * W + i] = t ? t.get(i, j) : flat[j * W + i];
  const area = new Uint8Array(W * H);
  for (const i of floodIndices(view, W, H, x, y, ed.options.contiguous)) area[i] = 1;
  ed.setSelection(combine(ed.selection?.mask ?? null, area, mods));
  return NONE;
}

/** Command. Move tool: drag the floating pixels (lifting the selection, or the whole layer, first). */
function move(ed, x0, y0) {
  if (!ed.lift()) return NONE;
  const {dx: startX, dy: startY} = ed.floating;
  return {
    move(x, y) { ed.moveFloating(startX + x - x0, startY + y - y0); },
    end() { ed.say("Enter drops the pixels, Escape puts them back"); },
  };
}
