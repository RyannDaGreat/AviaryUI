/**
 * Highlights drawn on a transparent canvas laid over a board face: the highlighted net (bright copper, everything else dimmed) and the
 * thing under the pointer. Canvas 2D is used instead of SVG so a hover redraws in about a millisecond.
 * The canvas covers the board's bounding box like the face textures do, so the same UVs apply.
 */
import {ROUND_RECT_RATIO} from "../core/primitives.js";

export const OVERLAY_PX_PER_MM = 18;  // coarser than the face texture: highlights are soft shapes
const DIM_COLOR = "rgba(0, 0, 0, 0.45)";  // over every other net while one is highlighted
const NET_COLOR = "rgba(255, 213, 74, 0.78)";
const HOVER_FILL = "rgba(255, 255, 255, 0.28)";
const HOVER_EDGE = "rgba(255, 255, 255, 0.95)";
const HOVER_EDGE_MM = 0.09;  // outline width of the hover highlight, mm

/**
 * Query. A transparent canvas for a board box and a mm-to-pixel scale; its context is set up so drawing is in board mm.
 * @param {{x1: number, y1: number, w: number, h: number}} frame from boardFrame
 * @param {number} pxPerMm
 * @returns {{canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, scale: number}}
 */
export function makeOverlayCanvas(frame, pxPerMm) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(frame.w * pxPerMm));
  canvas.height = Math.max(1, Math.ceil(frame.h * pxPerMm));
  return {canvas, ctx: canvas.getContext("2d"), scale: pxPerMm};
}

/** Command. Reset the drawing space to board mm and wipe the canvas. */
export function beginOverlay({canvas, ctx, scale}, frame) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -frame.x1 * scale, -frame.y1 * scale);
  ctx.globalCompositeOperation = "source-over";
}

/** Command. Trace the outline of one primitive (flash, draw or region) on the context. Fill or stroke afterwards. */
function tracePrim(ctx, p) {
  ctx.beginPath();
  if (p.t === "flash") {
    if (p.shape === "circle" && Math.abs(p.w - p.h) < 1e-9) ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2);
    else {
      const r = p.shape === "oval" || p.shape === "circle" ? Math.min(p.w, p.h) / 2 : p.shape === "roundrect" ? Math.min(p.w, p.h) * ROUND_RECT_RATIO : 0;
      ctx.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, r);
    }
  } else if (p.t === "draw") p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  else for (const ring of [p.outer, ...p.holes]) { ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
}

/** Command. Paint primitives: strokes for draws, fills for the rest. `grow` widens every shape by that many mm. */
function paintPrims(ctx, prims, style, grow = 0) {
  ctx.fillStyle = style;
  ctx.strokeStyle = style;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const p of prims) {
    tracePrim(ctx, p);
    if (p.t === "draw") { ctx.lineWidth = p.w + grow; ctx.stroke(); } else { ctx.fill("evenodd"); if (grow) { ctx.lineWidth = grow; ctx.stroke(); } }
  }
}

/**
 * Command. Draw the net highlight: dim the whole face, cut the dimming away where the net's copper is, and paint that copper bright.
 * @param {{canvas, ctx, scale}} target from makeOverlayCanvas
 * @param {object} frame
 * @param {object[]} copperPrims primitives of the face's copper layer (layerPrimitives)
 * @param {string} net
 */
export function drawNetOverlay(target, frame, copperPrims, net) {
  beginOverlay(target, frame);
  const {ctx} = target, mine = copperPrims.filter(p => p.net === net);
  ctx.fillStyle = DIM_COLOR;
  ctx.fillRect(frame.x1, frame.y1, frame.w, frame.h);
  ctx.globalCompositeOperation = "destination-out";
  paintPrims(ctx, mine, "#000", HOVER_EDGE_MM);
  ctx.globalCompositeOperation = "source-over";
  paintPrims(ctx, mine, NET_COLOR);
}

/** Command. Draw the highlight of the thing under the pointer (a pad, via, track or pour) with a white edge. */
export function drawHoverOverlay(target, frame, prims) {
  beginOverlay(target, frame);
  const {ctx} = target;
  ctx.strokeStyle = HOVER_EDGE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const p of prims) {
    tracePrim(ctx, p);
    ctx.lineWidth = p.t === "draw" ? p.w + 2 * HOVER_EDGE_MM : HOVER_EDGE_MM;  // a track gets an edge on both sides; a shape gets an outline
    ctx.stroke();
  }
  paintPrims(ctx, prims, HOVER_FILL);
}

/**
 * Pure function. The primitives that make up a hit from hitTestBoard, to draw as a highlight.
 * @example hoverPrims({kind: 'via', via: {x: 1, y: 2, dia: 0.6}}).length // 1
 * @example hoverPrims({kind: 'mask'}) // []
 */
export function hoverPrims(hit, fills = []) {
  if (!hit) return [];
  if (hit.kind === "pad") return [{t: "flash", shape: hit.pad.shape, x: hit.pad.x, y: hit.pad.y, w: hit.pad.w, h: hit.pad.h}];
  if (hit.kind === "via") return [{t: "flash", shape: "circle", x: hit.via.x, y: hit.via.y, w: hit.via.dia, h: hit.via.dia}];
  if (hit.kind === "track") return [{t: "draw", pts: hit.track.pts, w: hit.track.w}];
  if (hit.kind === "zone") return fills.filter(f => f.layer === hit.layer && f.net === hit.net).flatMap(f => f.polys.map(poly => ({t: "region", outer: poly.outer, holes: poly.holes})));
  return [];
}
