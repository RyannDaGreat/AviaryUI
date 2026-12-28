/*
  What the editor draws over the table: the snap grid, the table edge, the colliders, selection outlines with handles,
  the hover outline, the ghost of the part being placed, the unfinished path and the selection box.
  Everything is in table units; the caller has set the transform (table -> pixels). Line widths and handle sizes are given in
  pixels and divided by the zoom so they stay the same size on screen.
*/
import {partShapes, partHandles, GRID} from "./geometry.js";
import {TAU} from "../../game/geom.js";

const LINE_PX = 2;                 // outline width on screen
const HANDLE_PX = 5;               // half the side of a handle square
const DASH_PX = [6, 4];
const MIN_GRID_GAP_PX = 8;         // the grid is thinned until dots are at least this far apart on screen
const GRID_DOT_PX = 1.2;
const COLLIDER = "#ff5a5a";
const GHOST_ALPHA = 0.7;
const HOVER_ALPHA = 0.45;
const PATH_DOT_PX = 4;
const FLIPPER_SWING_STEPS = 12;    // line segments of a flipper's swing arc
const MARQUEE_FILL_ALPHA = 0.1;
const BODY_ALPHA = 0.25;           // a thick part's body band is drawn this much fainter than its outline

/** Command. Strokes one shape of a part (circle or path), in the current style. */
function strokeShape(ctx, shape, zoom) {
  ctx.setLineDash(shape.dashed ? DASH_PX.map(each => each / zoom) : []);
  ctx.beginPath();
  if (shape.kind === "circle") ctx.arc(shape.x, shape.y, shape.r, 0, TAU);
  else shape.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  if (shape.thick) {  // a thick path (ramp, flipper) shows its body as a faint band
    const [alpha, width] = [ctx.globalAlpha, ctx.lineWidth];
    ctx.globalAlpha = alpha * BODY_ALPHA; ctx.lineWidth = shape.thick * 2; ctx.lineCap = "round"; ctx.setLineDash([]);
    ctx.stroke(); ctx.lineWidth = width; ctx.globalAlpha = alpha;
  }
  ctx.setLineDash([]);
}

/** Command. Outlines a whole part. */
function outline(ctx, part, color, alpha, zoom) {
  ctx.save();
  ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = LINE_PX / zoom; ctx.lineJoin = "round";
  for (const shape of partShapes(part)) strokeShape(ctx, shape, zoom);
  ctx.restore();
}

/** Command. The snap grid as dots. */
function drawGrid(ctx, table, color, zoom) {
  const every = Math.max(1, Math.ceil(MIN_GRID_GAP_PX / (GRID * zoom)));
  const step = GRID * every, dot = GRID_DOT_PX / zoom;
  ctx.fillStyle = color;
  for (let x = 0; x <= table.width; x += step) for (let y = 0; y <= table.height; y += step) ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
}

/** Command. The collision shapes the physics uses (this is what the ball touches). */
function drawColliders(ctx, world, zoom) {
  ctx.save();
  ctx.strokeStyle = COLLIDER; ctx.lineWidth = 1.5 / zoom; ctx.globalAlpha = 0.9; ctx.lineCap = "round";
  ctx.beginPath();
  for (const s of world.segs) { ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); }
  for (const s of world.spinners) { ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); }
  ctx.stroke();
  for (const c of [...world.circles, ...world.rollovers, ...world.saucers]) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.stroke(); }
  for (const f of world.flippers) {
    for (const angle of [f.rest, f.up]) {
      const tx = f.x + Math.cos(angle) * f.length, ty = f.y + Math.sin(angle) * f.length;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.rb, 0, TAU); ctx.moveTo(tx + f.rt, ty); ctx.arc(tx, ty, f.rt, 0, TAU); ctx.moveTo(f.x, f.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    ctx.globalAlpha = 0.3; ctx.beginPath();
    for (let i = 0; i <= FLIPPER_SWING_STEPS; i++) { const a = f.rest + ((f.up - f.rest) * i) / FLIPPER_SWING_STEPS; ctx.lineTo(f.x + Math.cos(a) * f.length, f.y + Math.sin(a) * f.length); }
    ctx.stroke(); ctx.globalAlpha = 0.9;
  }
  ctx.restore();
}

/** Command. One handle: a square moves a point, a circle sizes, a diamond turns, a plus inserts a point. */
function drawHandle(ctx, handle, accent, fill, zoom) {
  const r = (handle.shape === "plus" ? HANDLE_PX * 0.7 : HANDLE_PX) / zoom;
  ctx.save();
  ctx.lineWidth = 1.5 / zoom; ctx.strokeStyle = accent; ctx.fillStyle = fill;
  ctx.beginPath();
  if (handle.shape === "circle") ctx.arc(handle.x, handle.y, r, 0, TAU);
  else if (handle.shape === "diamond") { ctx.moveTo(handle.x, handle.y - r * 1.3); ctx.lineTo(handle.x + r * 1.3, handle.y); ctx.lineTo(handle.x, handle.y + r * 1.3); ctx.lineTo(handle.x - r * 1.3, handle.y); ctx.closePath(); }
  else if (handle.shape === "plus") { ctx.moveTo(handle.x - r, handle.y); ctx.lineTo(handle.x + r, handle.y); ctx.moveTo(handle.x, handle.y - r); ctx.lineTo(handle.x, handle.y + r); }
  else ctx.rect(handle.x - r, handle.y - r, 2 * r, 2 * r);
  if (handle.shape !== "plus") ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Command. Draws the overlay.
 * @param {CanvasRenderingContext2D} ctx  transform already table -> pixels
 * @param {object} view  {zoom, table, world, colors: {accent, line, ink, panel}, snap, colliders, selected: object[], hovered, ghost, draft: number[][], cursor, marquee: number[]|null}
 */
export function drawOverlay(ctx, view) {
  const {zoom, table, colors} = view;
  if (view.snap) drawGrid(ctx, table, colors.line, zoom);
  ctx.strokeStyle = colors.line; ctx.lineWidth = 1 / zoom; ctx.strokeRect(0, 0, table.width, table.height);
  if (view.colliders) drawColliders(ctx, view.world, zoom);
  if (view.hovered && !view.selected.includes(view.hovered)) outline(ctx, view.hovered, colors.accent, HOVER_ALPHA, zoom);
  for (const part of view.selected) outline(ctx, part, colors.accent, 1, zoom);
  if (view.selected.length === 1) for (const handle of partHandles(view.selected[0])) drawHandle(ctx, handle, colors.accent, colors.panel, zoom);
  if (view.ghost) outline(ctx, view.ghost, colors.accent, GHOST_ALPHA, zoom);
  if (view.draft.length) {
    ctx.save();
    ctx.fillStyle = colors.accent;
    for (const [x, y] of view.draft) { ctx.beginPath(); ctx.arc(x, y, PATH_DOT_PX / zoom, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  if (view.marquee) {
    const [x0, y0, x1, y1] = view.marquee;
    ctx.save();
    ctx.fillStyle = colors.accent; ctx.globalAlpha = MARQUEE_FILL_ALPHA; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.globalAlpha = 1; ctx.strokeStyle = colors.accent; ctx.lineWidth = 1 / zoom; ctx.setLineDash(DASH_PX.map(each => each / zoom)); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }
}
