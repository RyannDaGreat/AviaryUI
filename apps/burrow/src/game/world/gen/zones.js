/**
 * Underground zone helpers: soft-edged zone shapes (an ellipse bent by noise), cell iteration inside a zone, cavity carving with a noise
 * threshold, and the placement of zone rectangles under surface biomes. A zone is recorded in `meta.zones` as its bounding rectangle.
 */
import {makeField, NATURAL, EDGE_MARGIN} from "./grid.js";

const SHAPE_NOISE_CELL = 5, SHAPE_NOISE_FREQ = 1 / 22, SHAPE_NOISE_AMP = 0.35;  // edge ragged-ness of a zone
const CAVITY_CELL = 4;  // coarse grid step of the cavity noise
const EDGE_FADE = 0.18;  // inside this shape value near the edge, cells convert with growing probability (ragged border)

/**
 * Pure-ish function (builds a noise field). Shape function of a rectangle: positive inside a noise-bent ellipse, larger toward the centre.
 * @param {{x0: number, y0: number, x1: number, y1: number}} rect
 * @returns {(x: number, y: number) => number} world coordinates in, value out (> 0 inside, about 1 at the centre)
 */
export function makeZoneShape(ctx, rect, salt) {
  const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
  const field = makeField(ctx.fractalFor("zones", 2, salt), w, h, SHAPE_NOISE_CELL, SHAPE_NOISE_FREQ, SHAPE_NOISE_FREQ);
  const cx = w / 2, cy = h / 2;
  return (x, y) => {
    const lx = x - rect.x0, ly = y - rect.y0, nx = (lx - cx) / cx, ny = (ly - cy) / cy;
    return 1 - (nx * nx + ny * ny) + SHAPE_NOISE_AMP * field.sample(lx, ly);
  };
}

/** Command. Call `fn(i, x, y, s)` for every cell of the rectangle whose shape value s is > 0. */
export function eachInZone(ctx, rect, shape, fn) {
  const {W} = ctx;
  for (let y = rect.y0; y <= rect.y1; y++) for (let x = rect.x0; x <= rect.x1; x++) {
    const s = shape(x, y);
    if (s > 0) fn(y * W + x, x, y, s);
  }
}

/** Pure function. Should a border cell convert? Always in the interior, with rising chance from the edge; `u` is a uniform random number in [0, 1). @example borderTakes(0.05, 0.5) // false */
export const borderTakes = (s, u) => s >= EDGE_FADE || u < s / EDGE_FADE;

/**
 * Command. Carve a winding cavern complex inside the zone: a cell opens where noise + centre weight exceeds `threshold`.
 * @param {number} threshold higher = less open; around 0.7 gives roughly half open at the centre
 */
export function carveCavity(ctx, rect, shape, salt, wavelength, threshold) {
  const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
  const field = makeField(ctx.fractalFor("zones", 2, salt), w, h, CAVITY_CELL, 1 / wavelength, 1 / wavelength);
  const {W, tile, ground} = ctx;
  let carved = 0;
  eachInZone(ctx, rect, shape, (i, x, y, s) => {
    if (x < EDGE_MARGIN || x >= W - EDGE_MARGIN || y < ground[x] + 8) return;
    if (field.sample(x - rect.x0, y - rect.y0) + 0.8 * Math.min(1, s) > threshold && tile[i] !== 0) { tile[i] = 0; carved++; }
  });
  return carved;
}

/** Query. Does an open (air) cell touch (x, y) on its four sides? */
export function touchesAir(ctx, i) {
  const {W, tile} = ctx;
  return tile[i - 1] === 0 || tile[i + 1] === 0 || tile[i - W] === 0 || tile[i + W] === 0;
}

/** Query. Candidate floor cells inside a rectangle: solid natural cell with air above and two air cells above that. Returns the indexes. */
export function floorCells(ctx, rect, shape) {
  const {W, tile} = ctx, out = [];
  eachInZone(ctx, rect, shape, (i, x, y) => { if (NATURAL[tile[i]] && tile[i - W] === 0 && tile[i - 2 * W] === 0) out.push(i); });
  return out;
}

/** Pure function. Rectangle {key, x0, y0, x1, y1} for meta.zones from a bounding box. */
export const zoneRect = (key, x0, y0, x1, y1) => ({key, x0, y0, x1, y1});

/** Pure function. Convert a zone rectangle to a {x, y, w, h} rectangle for the reserved list. @example toBox({x0: 1, y0: 2, x1: 4, y1: 5}) // {x: 1, y: 2, w: 4, h: 4} */
export const toBox = r => ({x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1});
