/**
 * Downhold: a city in a buried octagonal shaft, 140 floors deep, round a spiral stair in an open well (the stair is its street). A small
 * concrete hatch house on the surface holds a heavy door and a square spiral tube down to floor 0; a skylight shaft lets a little daylight
 * down onto floor 1. Floor bands, rooms and the Root at the bottom are in plan.js; the rings of the shaft in shape.js. The KIND contract
 * is in vast/index.js.
 *
 * PALETTE (PALETTE DISCIPLINE): main hues are the greys of concrete (concrete, dark concrete, concrete panel, terrazzo, white tile) and
 * iron (iron plate, grating, cage bars), with pale pine and oak furniture and the greens of the farm floors; ONE accent: brass (brass plate,
 * brass pipes) with the warm light of its lamps. The glow of the engine cores is the one bright light, kept to the Engine Halls and the Root.
 */
import {d8} from "../kit.js";
import {PITCH, FLOORS, HALF, SIDE, OUTER_R, CAP_ROWS, COVER, FOUNDATION, floorTop, floorAt} from "./shape.js";
import {groupPlan, groupStart, bandOf, TUBE_U} from "./plan.js";
import {idOf, KEEP} from "./paint.js";
import {SEA} from "../../constants.js";

/** The site grid: one city per cell of CELL blocks (a multiple of 16), its middle in the middle half of the cell, so two cities are at least half a cell apart. */
const CELL = 4096, INNER = CELL / 2;
/** Tries for a dry site in a cell; samples of the ground every SAMPLE_STEP blocks over the shaft. */
const TRIES = 16, SAMPLE_STEP = 6;
/** The ground over the shaft must stand this far over the sea (no lake or shore over the city). */
const DRY_MARGIN = 3;
/** The foundation must stay above this y: over the Underworld's roof (-864), with its 14-block wobble and a margin of rock. */
const LOWEST = -840;
/** The hatch house: its middle (the tube's middle) is (0, TUBE_Z) from the shaft's middle; half its outer width; height of its walls. */
const TUBE_Z = TUBE_U, HOUSE_HALF = 4, HOUSE_H = 4;
/** The apron in front of the house door (+z side): half width (the house's), depth (to the edge of the site's square: 21 + 4 + 4 = HALF) and the rows of concrete under it (so it never hangs over a dip), in blocks; and the sign beside the door (blocks from the door). */
const APRON_HALF = HOUSE_HALF, APRON_DEPTH = 4, APRON_FOOT = 3, SIGN_I = 2;
/** The square spiral of the tube: the 16 cells of its 5 x 5 ring, in climbing order from the exit (toward the shaft's middle). */
const TUBE_RING = [[0, -2], [1, -2], [2, -2], [2, -1], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-2, -1], [-2, -2], [-1, -2]];
/** Rows over a tube tread kept open under the house floor (head room for the last steps). */
const TUBE_HEAD = 4;
/** The skylight shaft's middle: (-SKY_U, 0). */
const SKY_U = TUBE_U;

let B = null;
/** Query (memoized). Block ids the drawing uses (looked up on first use, after every block is registered). */
const ids = () => (B ??= Object.fromEntries(["concrete", "concrete_dark", "concrete_panel", "iron_grating", "glass", "lantern_hanging", "sign_wall_s"].map(k => [k, idOf(k)])));

/** Pure function. The climbing index (0..15) of a cell of the tube's ring, or -1. @example tubeIndex(0, -2) // 0 @example tubeIndex(-1, -2) // 15 @example tubeIndex(0, 0) // -1 */
export function tubeIndex(i, j) { return TUBE_RING.findIndex(([a, b]) => a === i && b === j); }

/**
 * Pure function. The block of the hatch tube at a cell (offset i, j from the tube's middle) and height y, or KEEP. The tube climbs from
 * floor 0 (its exit on the shaft side is at j = -3) to the house floor at yHouse: a 3 x 3 core, a ring of 16 steps one row apart, a wall.
 *
 * @param {number} i @param {number} j @param {number} y
 * @param {number} base - floor 0's slab (the lowest tread)
 * @param {number} yHouse - the house floor
 * @param {object} b - block ids
 * @returns {number}
 * @example tubeBlock(0, 0, 40, 30, 50, {concrete: 1}) // 1 (the core)
 * @example tubeBlock(1, -2, 31, 30, 50, {iron_grating: 2}) // 2 (the second step)
 * @example tubeBlock(1, -2, 32, 30, 50, {iron_grating: 2}) // 0 (air over it)
 * @example tubeBlock(0, -3, 31, 30, 50, {concrete_dark: 3}) // 0 (the exit)
 */
export function tubeBlock(i, j, y, base, yHouse, b) {
  const ring = Math.max(Math.abs(i), Math.abs(j));
  if (ring > 3 || y <= base || y > yHouse) return KEEP;
  if (ring <= 1) return b.concrete;
  if (ring === 3) return y === yHouse ? b.concrete : i === 0 && j === -3 && y <= base + 2 ? 0 : b.concrete_dark;
  const k = y - base - tubeIndex(i, j), steps = TUBE_RING.length;
  if (k < 0) return b.concrete; // under the first turn
  if (y < yHouse) return k % steps === 0 ? b.iron_grating : 0;
  const over = k % steps; // the house floor: open over the last steps, a tread where one meets it
  return over === 0 ? b.iron_grating : over <= TUBE_HEAD ? 0 : b.concrete;
}

/** Cells of the shaft's square (index (dz + HALF) * SIDE + dx + HALF) that lie inside its wall: 1 inside, 0 outside. */
const INSIDE = new Uint8Array(SIDE * SIDE);
for (let dz = -HALF; dz <= HALF; dz++) for (let dx = -HALF; dx <= HALF; dx++) INSIDE[(dz + HALF) * SIDE + dx + HALF] = d8(dx, dz) < OUTER_R ? 1 : 0;

/**
 * Query (reads the terrain). Whether a spot is a site: dry land over the whole shaft (no sea, canyon or landmark), and its lowest ground.
 *
 * @returns {number|null} the lowest surface y over the shaft, or null
 */
function lowestDryGround(gen, x, z) {
  let low = Infinity;
  for (let dz = -HALF; dz <= HALF; dz += SAMPLE_STEP) for (let dx = -HALF; dx <= HALF; dx += SAMPLE_STEP) {
    const p = gen.profile(x + dx, z + dz);
    if (p.h < SEA + DRY_MARGIN || p.canF > 0 || p.lm) return null;
    low = Math.min(low, gen.surfaceY(x + dx, z + dz));
  }
  return low;
}

/**
 * Query (reads the terrain). The site of a cell: the first of TRIES random spots in the middle half of the cell that is dry land.
 *
 * @returns {object|null} {x, z, box, seed, t0 (floor 0's slab), yHouse, ySky, memo}
 */
function pick(seed, ix, iz, rnd, gen) {
  for (let t = 0; t < TRIES; t++) {
    const x = ix * CELL + CELL / 4 + Math.floor(rnd() * INNER), z = iz * CELL + CELL / 4 + Math.floor(rnd() * INNER);
    const low = lowestDryGround(gen, x, z);
    if (low === null) continue;
    const t0 = low - COVER - CAP_ROWS - PITCH + 1, bottom = floorTop(t0, FLOORS - 1) - FOUNDATION;
    if (bottom < LOWEST) continue;
    const yHouse = Math.max(t0 + PITCH + CAP_ROWS, gen.surfaceY(x, z + TUBE_Z + HOUSE_HALF + 2));
    const ySky = Math.max(t0 + PITCH + CAP_ROWS, gen.surfaceY(x - SKY_U, z));
    return {x, z, seed, t0, yHouse, ySky, memo: new Map(), box: [x - HALF, z - HALF, x + HALF, z + HALF, bottom, yHouse + HOUSE_H + 1]};
  }
  return null;
}

/**
 * Command. Draws the rows of the shaft that fall in the writer: every floor group (plan.js volumes), the cap over floor 0 and the
 * foundation under the bottom floor.
 */
function drawShaft(site, w, xa, xb, za, zb) {
  const b = ids(), t0 = site.t0, bottom = floorTop(t0, FLOORS - 1), capTop = t0 + PITCH + CAP_ROWS - 1;
  const ya = Math.max(w.y0, bottom - FOUNDATION), yb = Math.min(w.y1 - 1, capTop);
  for (let y = yb; y >= ya; y--) {
    let vol = null, row = 0, fixed = 0;
    if (y > t0 + PITCH - 1) fixed = b.concrete;
    else if (y < bottom) fixed = b.concrete_dark;
    else {
      const [n, h] = floorAt(t0, y), a = groupStart(n);
      vol = groupPlan(site, a).a; row = (a + bandOf(a).group - 1 - n) * PITCH + h;
    }
    for (let z = za; z <= zb; z++) {
      const dz = z - site.z, base = vol ? (row * SIDE + dz + HALF) * SIDE + HALF - site.x : 0;
      for (let x = xa; x <= xb; x++) {
        if (fixed) { if (INSIDE[(dz + HALF) * SIDE + x - site.x + HALF]) w.set(x, y, z, fixed); continue; }
        const id = vol[base + x];
        if (id !== KEEP) w.set(x, y, z, id);
      }
    }
  }
}

/**
 * Command. Draws what stands over floor 0: the skylight shaft (glass column in floor 0, concrete up through the soil, a glass pane at
 * the ground), the house's foundation, the tube, and the house with its heavy door, apron and sign.
 */
function drawTop(site, w) {
  const b = ids(), {x: sx, z: sz, t0, yHouse, ySky} = site, capTop = t0 + PITCH + CAP_ROWS - 1;
  if (w.y1 - 1 < t0) return;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { // the skylight shaft
    const x = sx - SKY_U + i, z = sz + j, inner = Math.abs(i) <= 1 && Math.abs(j) <= 1;
    if (!w.inside(x, z)) continue;
    for (let y = Math.max(w.y0, t0); y <= Math.min(w.y1 - 1, ySky); y++) {
      if (inner) w.set(x, y, z, y === ySky ? b.glass : 0);
      else if (y > t0) w.set(x, y, z, y < t0 + PITCH ? b.glass : b.concrete);
    }
  }
  const hx = sx, hz = sz + TUBE_Z;
  for (let j = -HOUSE_HALF; j <= HOUSE_HALF + APRON_DEPTH; j++) for (let i = -HOUSE_HALF; i <= HOUSE_HALF; i++) {
    const x = hx + i, z = hz + j, ring = Math.max(Math.abs(i), Math.abs(j));
    if (!w.inside(x, z)) continue;
    if (j > HOUSE_HALF) { // the apron before the door
      if (Math.abs(i) > APRON_HALF) continue;
      w.run(x, yHouse - APRON_FOOT, yHouse, z, b.concrete); w.run(x, yHouse + 1, yHouse + HOUSE_H, z, 0);
      continue;
    }
    if (ring === HOUSE_HALF) w.run(x, capTop + 1, yHouse + HOUSE_H, z, b.concrete_panel); // walls and their foundation
    else {
      for (let y = Math.max(w.y0, t0 + 1); y <= Math.min(w.y1 - 1, yHouse); y++) { const id = tubeBlock(i, j, y, t0, yHouse, b); if (id !== KEEP) w.set(x, y, z, id); }
      w.run(x, yHouse + 1, yHouse + HOUSE_H, z, 0);
    }
    w.set(x, yHouse + HOUSE_H + 1, z, b.concrete_dark); // roof
  }
  w.set(hx + HOUSE_HALF - 1, yHouse + HOUSE_H, hz + HOUSE_HALF - 1, b.lantern_hanging);
  w.mb("door_vault", hx, yHouse + 1, hz + HOUSE_HALF, 2);
  w.set(hx + SIGN_I, yHouse + 3, hz + HOUSE_HALF + 1, b.sign_wall_s);
}

/**
 * Command. Draws every block of a site that falls in the writer (one surface column or one deep slab).
 *
 * @param {object} site @param {object} w - vast/kit.js columnWriter
 */
function draw(site, w) {
  const xa = Math.max(w.x0, site.x - HALF), xb = Math.min(w.x1, site.x + HALF), za = Math.max(w.z0, site.z - HALF), zb = Math.min(w.z1, site.z + HALF);
  if (xa > xb || za > zb) return;
  drawShaft(site, w, xa, xb, za, zb);
  drawTop(site, w);
}

export const SILO = {name: "silo", cell: CELL, salt: 23110, pick, draw};

/** Pure function. The house's middle and floor, the hatch door and the apron spot of a site (for Places, the runtime and tests). */
export const hatchOf = site => ({x: site.x, z: site.z + TUBE_Z, y: site.yHouse, door: [site.x, site.yHouse + 1, site.z + TUBE_Z + HOUSE_HALF], apron: [site.x, site.yHouse + 1, site.z + TUBE_Z + HOUSE_HALF + APRON_DEPTH]});
/** Pure function. The sign by the hatch door [x, y, z]. */
export const hatchSign = site => [site.x + SIGN_I, site.yHouse + 3, site.z + TUBE_Z + HOUSE_HALF + 1];
