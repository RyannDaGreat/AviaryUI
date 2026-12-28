/**
 * Undermere at full scale: the plan (pure). Design: agents/plans/undermere2.md (Undermere 2: the Wickfolk, and where they went); the first
 * full-scale city was agents/plans/voxel2-ages.md, the reduced build on the old 128-high world is ages/undermere.js.
 *
 * - a cavern of octagon radius CAVERN (about 700 across), open 160 blocks over the Mere at the middle and 80 at the wall (ratio rule 3); the
 *   quay at y FLOOR, in the Crystal Depths, the Heart's chamber under the island in the Glowcap Deep;
 * - the Mere, a lake round an island; on the island the Moot Hall round the Spindle (a column from the Heart into the roof); under it the Heart;
 * - a quay ring, then seven terraces of TERRACE_W blocks, each TERRACE_RISE higher, then a rim path at the foot of the wall;
 * - eight districts (sectors of 45 degrees), each with its own craft, hall silhouette, house interiors, wick well and story piece (DISTRICTS);
 *   sixteen avenues with stairs climb the terraces; two causeways (to the Stacks and to the Hearth Quarter) cross the Mere;
 * - the way in: a gatehouse on the surface, a long spiral stair down to the seal and a balcony high in the cavern wall over the Hearth Quarter,
 *   a stair cut by a rock fall, and a winch that needs a counterweight (show it, bar it, earn it: rule 5);
 * - story parts (story.js): the Lamp Court and Pell's cell, the Fallen Quarter's heap and cairns, the Harbor's piers, boats, water gate and
 *   tally board, the Fen plots, Pell's Listening Tower with the Skyglass and the shaft to the surface; the letters and the spots that count as
 *   a find when you come near (`looks`).
 *
 * Every built form is an octagon (kit.js d8): NO ROUND THINGS. Doors, steps and lamps keep their small fixed size beside the giant forms (rule 4).
 * Palette (PALETTE DISCIPLINE): deep brick, slate tile and polished stone, oak, brass, amber lamp light, plaster for the murals; the accent is
 * the teal-white of the ceiling crystals and the lake glow. The cavern rock stays the deep layers' own deepstone.
 * RESERVATION: one site per CELL x CELL cell of the vast/ grid (vast/index.js); its box (siteAt) holds the cavern, the Heart, the stair and
 * Pell's shaft, so nothing else of vast/ draws there.
 */
import {hash3, rand01} from "../../noise.js";
import {SEA, CS} from "../../constants.js";
import {d8, angleOf, angleGap} from "../kit.js";
import {rotateOffset} from "../../structures/kit.js";

/** Quay top y: deep in the Crystal Depths, so the roof (160 over the quay, plus its shell) stays far under the Flooded Deep's water. */
export const FLOOR = -420;
/** Octagon radii (blocks from the middle): island, Mere, quay, terraces' width and count, rim (terraces' outer edge), cavern wall (before its wobble). */
export const ISLAND = 40, LAKE = 150, QUAY = 164, TERRACE_W = 22, TERRACES = 7, RIM = QUAY + TERRACES * TERRACE_W, CAVERN = 352;
/** Each terrace stands this much over the one inside it; the rim path is at the last terrace's height. */
export const TERRACE_RISE = 5;
/** Open height over the quay at the middle and at the wall (the dome falls off with the square of the distance). */
export const OPEN_MIDDLE = 160, OPEN_RIM = 80;
/** Noise wobble of the cavern wall and roof (blocks): natural rock, not a drawn shape. */
const WALL_WOBBLE = 5, ROOF_WOBBLE = 5;
/** Blocks of solid floor under the quay (the city never sits on a cave). */
export const FOUNDATION = 16;
/** Water: the Mere's surface is one under the quay; the deepest bed is LAKE_DEPTH under the surface. */
export const LAKE_DEPTH = 10;
/** The Spindle: octagon radius of the column; lamp slots in its faces every SPINDLE_LAMP_STEP blocks up (they wake with the Heart). */
export const SPINDLE = 7, SPINDLE_LAMP_STEP = 6;
/** The Moot Hall on the island: octagon radius of its walls, wall height (the murals hang in it), and the vote bowls' distance from the middle. */
export const MOOT_R = 30, MOOT_WALL = 14, BOWL_AT = 18, BOWL_R = 3;
/** The Heart under the island: octagon radius of its chamber, floor and ceiling under the quay, and the stair down to it (local u, v of its newel in the island frame). */
export const HEART_R = 18, HEART_DOWN = 34, HEART_TALL = 12, HEART_STAIR = [10, -10];
/** Avenues: sixteen radial streets (sector middles and borders) with stair flights at each terrace wall; half width in blocks; flight length. */
export const AVENUES = 16, AVENUE_HALF = 2.5, FLIGHT = TERRACE_RISE;
/** The causeways from the quay to the island along the Stacks axis and the entrance axis (half width). */
export const CAUSEWAY_HALF = 2;
/** Ceiling crystals: one in this many roof cells; the share that still glow faintly before the Heart wakes. */
const CRYSTAL_EVERY = 12, DIM_SHARE = 0.04;
/** Lake glow: one lamp of cold light on the bed in this many lake cells. */
const GLOW_EVERY = 36;
/** The balcony: its floor over the quay, its front edge (octagon radius), half width, depth into the wall; the newel of the long stair (octagon radius). */
export const BALCONY_RISE = 60, BALCONY_FRONT = 342, BALCONY_HALF = 6, BALCONY_DEPTH = 14, NEWEL_AT = 370;
/** Houses: lots along each terrace every HOUSE_STEP blocks of arc; a house is HOUSE_HALF either side of its door line and HOUSE_DEPTH deep, its front HOUSE_SET in from the terrace edge. */
export const HOUSE_STEP = 15, HOUSE_HALF = 3, HOUSE_DEPTH = 6, HOUSE_SET = 3;
/** Street lamps: every LAMP_STEP blocks of arc along each terrace edge and the quay. */
const LAMP_STEP = 12;
/** A house or lamp keeps this far (blocks, across) from an avenue's middle line, and from a hall, well or story part (blocks around its footprint). */
const AVENUE_CLEAR = 6.5, FEATURE_CLEAR = 3;
/** Wells: on the second terrace, this far to the side of the district's avenue. */
const WELL_TERRACE = 2, WELL_SIDE = 9;
/** A sector is an eighth of the turn. */
const SECTOR = Math.PI / 4;
/**
 * Districts by sector (0 lies on the Stacks axis, 4 on the entrance axis), with the hall each has (null: none), how ruined it is, and the house
 * interior its homes get. The order of leaving (story.js): the Quarry first after the Fall, the Stacks last.
 */
export const DISTRICTS = [
  {id: "stacks", name: "The Stacks", hall: "stacks", damage: 0, homes: "books"},
  {id: "inkworks", name: "Inkworks", hall: "inkworks", damage: 1, homes: "books"},
  {id: "measure", name: "Measure Hall", hall: "measure", damage: 1, homes: "plain"},
  {id: "harbor", name: "The Harbor", hall: "haulers", damage: 1, homes: "haulers"},
  {id: "hearth", name: "The Hearth Quarter", hall: null, damage: 0, homes: "supper"},
  {id: "court", name: "The Lamp Court", hall: "lampwrights", damage: 2, homes: "plain"},
  {id: "fallen", name: "The Fallen Quarter", hall: "quarry", damage: 5, homes: "plain"},
  {id: "fen", name: "The Fen Terraces", hall: "granary", damage: 2, homes: "plain"},
];
/** Sector index of each district by id. */
export const SECTOR_OF = Object.fromEntries(DISTRICTS.map((d, s) => [d.id, s]));
/** The Moot Hall's lamps count as a ninth "district" that only the Heart wakes. */
export const MOOT_SECTOR = DISTRICTS.length;
/** Halls: the front (octagon radius) of the Stacks and of the other halls. */
export const STACKS_FRONT = 240, HALL_FRONT = 262;
/** Half width and depth of the Stacks and of the other halls (local u either side, v back from the front). */
export const STACKS_SIZE = [12, 40], HALL_SIZE = [10, 22];
/** Fen plots instead of houses on the Fen Terraces up to this terrace. */
const FEN_TERRACES = 5;
/** The Fallen Quarter: the heap's middle (radians off the sector axis, octagon radius), its radius and height, the roof scar's depth over it. */
export const HEAP = {off: -0.16, d: 238, r: 58, tall: 30, scar: 22};
/** The memorial: on the first terrace on the sector axis; the cairns in rows of eight (the number of the lost: story.js, 29 = 3 5 in eights). */
export const LOST = 29, CAIRN_ROW = 8, CAIRN_STEP = 2, MEMORIAL_D = QUAY + 8;
/** The Harbor: piers (radians off the axis), how far each reaches into the Mere, and the boats moored beside them (side and offset along the pier). */
const PIER_OFF = [-0.07, 0, 0.07], PIER_REACH = 26, BOATS = [[0, 1, 8], [1, -1, 14], [2, -1, 5], [2, -1, 19]];
/** The water gate, the tally board and the Haulers' gantry on the quay (radians off the Harbor's axis); the gantry's box (half width, reach over the water, depth behind). */
const GATE_OFF = 0.035, TALLY_OFF = -0.12, GANTRY_OFF = 0.14, GANTRY_BOX = [8, 12, 4];
/** The Lamp Court room: on the third terrace of the court district, this far (radians) off its axis. */
const COURT_TERRACE = 3, COURT_OFF = 0.11;
/** The Listening Tower: on the Measure Hall's axis at this octagon radius (its foot on the rim path). */
export const TOWER_D = 334;
/** Box sizes (local u half width, v depth) of the story parts, for their footprints. */
export const COURT_SIZE = [7, 14], TALLY_SIZE = [6, 3], GATE_SIZE = [3, 3], MEMORIAL_SIZE = [9, 9], TOWER_SIZE = 8;
/** Site grid: cell size (a multiple of the column width) and the margin that keeps the whole box (cavern, stair, gatehouse) in its cell. */
export const CELL = 3072, MARGIN = NEWEL_AT + 2 * CS;
const SALT = 23100;
/** Tries per cell to find a dry spot for the gatehouse; then the city is placed anyway (the stair then ends in a sealed shaft under the sea floor). */
const DRY_TRIES = 12, DRY_MARGIN = 3;
/** Gatehouse and Pell's cap on the surface: their top over the ground (the box's upper bound). */
const GATE_TOP = 10;

/** Pure function. Inner edge (octagon radius) of terrace k (1..TERRACES). @example terraceStart(1) // 164 @example terraceStart(7) // 296 */
export const terraceStart = k => QUAY + (k - 1) * TERRACE_W;

/**
 * Pure function. Top y of the ground at octagon radius d off the avenues (the lake bed is not included: see bedTop).
 *
 * @param {number} d
 * @returns {number}
 * @example groundTop(0) // -420 (the island)
 * @example groundTop(160) // -420 (the quay)
 * @example groundTop(170) // -415 (first terrace)
 * @example groundTop(340) // -385 (the rim path)
 */
export function groundTop(d) {
  if (d < QUAY) return FLOOR;
  return FLOOR + TERRACE_RISE * Math.min(TERRACES, 1 + Math.floor((d - QUAY) / TERRACE_W));
}

/**
 * Pure function. Top y of an avenue's paving at octagon radius d: level stretches and a flight of one-block steps up to each terrace.
 *
 * @example avenueTop(158) // -420
 * @example avenueTop(161) // -418 (on the first flight)
 * @example avenueTop(170) // -415
 */
export function avenueTop(d) {
  const t = d - QUAY;
  for (let k = 1; k <= TERRACES; k++) {
    const start = (k - 1) * TERRACE_W - FLIGHT;
    if (t < start) return FLOOR + TERRACE_RISE * (k - 1);
    if (t < start + FLIGHT) return FLOOR + TERRACE_RISE * (k - 1) + 1 + Math.floor(t - start);
  }
  return FLOOR + TERRACE_RISE * TERRACES;
}

/**
 * Pure function. Top y of the lake bed at octagon radius d (ISLAND < d < LAKE): shallow at both shores, LAKE_DEPTH under the surface in the middle.
 *
 * @example bedTop(41) // -422
 * @example bedTop(95) // -431
 */
export const bedTop = d => FLOOR - 1 - Math.min(LAKE_DEPTH, 1 + Math.floor(Math.min(d - ISLAND, LAKE - d) / 2));

/**
 * Pure function. y of the highest open cell of the dome at octagon radius d, before the noise wobble.
 *
 * @example roofY(0) // -260
 * @example roofY(352) // -340
 */
export const roofY = d => FLOOR + Math.round(OPEN_MIDDLE - (OPEN_MIDDLE - OPEN_RIM) * Math.min(1, d / CAVERN) ** 2);

/**
 * Pure function. Which avenue (0..AVENUES-1) a point lies on, or -1: within AVENUE_HALF across its middle line, on the outward side.
 *
 * @param {number} dx @param {number} dz - offset from the middle
 * @param {number} theta0 - the Stacks axis
 * @returns {number}
 * @example avenueAt(200, 0, 0) // 0
 * @example avenueAt(200, 10, 0) // -1
 */
export function avenueAt(dx, dz, theta0) {
  const step = 2 * Math.PI / AVENUES, a = angleOf(dx, dz) - theta0, j = ((Math.round(a / step) % AVENUES) + AVENUES) % AVENUES;
  const ja = theta0 + j * step, across = Math.abs(-dx * Math.sin(ja) + dz * Math.cos(ja)), along = dx * Math.cos(ja) + dz * Math.sin(ja);
  return across <= AVENUE_HALF && along > 0 ? j : -1;
}

/** Pure function. The district (sector) index of a direction. @example sectorOf(0.1, 0) // 0 @example sectorOf(Math.PI, 0) // 4 */
export const sectorOf = (theta, theta0) => ((Math.round((theta - theta0) / SECTOR) % 8) + 8) % 8;

/** Pure function. The axis direction (radians) of a sector. @example sectorAxis(2, 0) // 1.5707963267948966 */
export const sectorAxis = (s, theta0) => theta0 + s * SECTOR;

/** Pure function. A float in [0, 1) for a cell and a salt. @example roll(1, 2, 3, 4, 5) === roll(1, 2, 3, 4, 5) // true */
export const roll = (seed, x, y, z, salt) => rand01(hash3(seed + SALT + salt, x, y, z));

/** Pure function. Quarter turns that make a front face the direction `a` (radians; 0 is +x). @example facingTurns(Math.PI / 2) // 2 (south) @example facingTurns(-Math.PI / 2) // 0 */
export const facingTurns = a => ((Math.round(a / (Math.PI / 2)) + 1) % 4 + 4) % 4;

/**
 * Pure function. The world cell at octagon radius d in direction theta from (cx, cz).
 *
 * @example pointAt(0, 0, 0, 10) // [10, 0]
 * @example pointAt(0, 0, Math.PI / 2, 10) // [0, 10]
 */
export function pointAt(cx, cz, theta, d) {
  const c = Math.cos(theta), s = Math.sin(theta), rho = d / d8(c, s);
  return [Math.round(cx + c * rho), Math.round(cz + s * rho)];
}

/**
 * Pure function. A local frame at octagon radius d in direction theta whose front (v = 0) faces the middle and whose v runs outward.
 *
 * @example frameAt(0, 0, 0, 100) // {x: 100, z: 0, rot: 3}
 */
export function frameAt(cx, cz, theta, d) {
  const [x, z] = pointAt(cx, cz, theta, d);
  return {x, z, rot: facingTurns(theta + Math.PI)};
}

/**
 * Pure function. World rectangle of a local rectangle in a frame at (ox, oz) turned rot quarter turns.
 *
 * @example localRect(10, 10, 1, -1, 0, 1, 2) // [8, 9, 10, 11]
 */
export function localRect(ox, oz, rot, u0, v0, u1, v1) {
  const a = rotateOffset(u0, v0, rot), c = rotateOffset(u1, v1, rot);
  return [ox + Math.min(a[0], c[0]), oz + Math.min(a[1], c[1]), ox + Math.max(a[0], c[0]), oz + Math.max(a[1], c[1])];
}

/** Pure function. World cell of local (u, v) in a frame. @example frameCell({x: 10, z: 10, rot: 0}, 1, 2) // [11, 12] */
export const frameCell = (f, u, v) => { const [dx, dz] = rotateOffset(u, v, f.rot); return [f.x + dx, f.z + dz]; };

/**
 * Query. The site of a grid cell: one city per cell, its middle placed so the gatehouse stands on dry land when it can.
 *
 * @param {number} seed @param {number} ix @param {number} iz @param {() => number} rnd - seeded by the cell
 * @param {{surfaceY: Function, profile: Function}} gen
 * @returns {object} site: x, z (middle), rot (quarter turns of the Stacks axis), theta0, thetaE (entrance), newel [x, z], surface (ground y at the newel), shaftTop, box
 */
export function pickSite(seed, ix, iz, rnd, gen) {
  const span = CELL - 2 * MARGIN, rot = Math.floor(rnd() * 4);
  let best = null;
  for (let t = 0; t < DRY_TRIES && !best?.dry; t++) {
    const x = ix * CELL + MARGIN + Math.floor(rnd() * span), z = iz * CELL + MARGIN + Math.floor(rnd() * span);
    const s = siteAt(seed, x, z, rot, gen);
    if (!best || s.dry) best = s;
  }
  return best;
}

/**
 * Query. A site with its middle at (x, z) and the Stacks axis `rot` quarter turns from +z (forced placement and tests use it directly).
 *
 * @returns {object} see pickSite
 */
export function siteAt(seed, x, z, rot, gen) {
  const [sx, sz] = rotateOffset(0, 1, rot), theta0 = angleOf(sx, sz), thetaE = theta0 + Math.PI;
  const newel = pointAt(x, z, thetaE, NEWEL_AT), surface = gen.surfaceY(newel[0], newel[1]), p = gen.profile(newel[0], newel[1]);
  const dry = surface > SEA + DRY_MARGIN && !(p.canF > 0) && !p.lm && !p.isl;
  const shaft = pointAt(x, z, sectorAxis(SECTOR_OF.measure, theta0), TOWER_D), shaftTop = Math.max(gen.surfaceY(shaft[0], shaft[1]), SEA);
  const reach = NEWEL_AT + CS;
  return {kind: "undermere", seed, x, z, rot, theta0, thetaE, newel, surface, dry, shaftTop,
    box: [x - reach, z - reach, x + reach, z + reach, FLOOR - HEART_DOWN - FOUNDATION, Math.max(surface, shaftTop, FLOOR) + GATE_TOP]};
}

/**
 * Pure function. The layout of a site (memoized per site object by the caller): halls, wells, houses, lamps, the way in, and the story parts,
 * letters and looks. Everything is in world coordinates; each part has a `rect` [x0, z0, x1, z1] for the column test.
 *
 * @param {object} site
 * @returns {object} halls, wells, houses, lamps, balcony, heap, piers, boats, gate, tally, court, memorial, tower, moot, letters, looks
 */
export function layoutOf(site) {
  const {seed, x: cx, z: cz, theta0, thetaE} = site, axis = s => sectorAxis(s, theta0);
  const halls = DISTRICTS.flatMap((dist, s) => {
    if (!dist.hall) return [];
    const theta = axis(s), front = s === 0 ? STACKS_FRONT : HALL_FRONT, {x: ox, z: oz, rot} = frameAt(cx, cz, theta, front), size = s === 0 ? STACKS_SIZE : HALL_SIZE;
    return [{type: dist.hall, sector: s, x: ox, z: oz, rot, L: groundTop(front + 2), theta, rect: localRect(ox, oz, rot, -size[0] - 2, -4, size[0] + 2, size[1] + 2)}];
  });
  const wells = DISTRICTS.map((dist, s) => {
    const theta = axis(s), d = terraceStart(WELL_TERRACE) + TERRACE_W / 2, [ax, az] = pointAt(cx, cz, theta, d);
    const x = Math.round(ax - Math.sin(theta) * WELL_SIDE), z = Math.round(az + Math.cos(theta) * WELL_SIDE);
    return {sector: s, x, z, L: groundTop(d), rect: [x - 3, z - 3, x + 3, z + 3]};
  });
  // story parts with a footprint
  const court = (() => {
    const theta = axis(SECTOR_OF.court) + COURT_OFF, front = terraceStart(COURT_TERRACE) + HOUSE_SET, f = frameAt(cx, cz, theta, front);
    return {...f, L: groundTop(front + 1), rect: localRect(f.x, f.z, f.rot, -COURT_SIZE[0], 0, COURT_SIZE[0], COURT_SIZE[1])};
  })();
  const memorial = (() => {
    const f = frameAt(cx, cz, axis(SECTOR_OF.fallen) + 0.05, MEMORIAL_D);
    return {...f, L: groundTop(MEMORIAL_D), rect: localRect(f.x, f.z, f.rot, -MEMORIAL_SIZE[0], -1, MEMORIAL_SIZE[0], MEMORIAL_SIZE[1])};
  })();
  const harborAxis = axis(SECTOR_OF.harbor);
  const gate = (() => { const f = frameAt(cx, cz, harborAxis + GATE_OFF, LAKE + 3); return {...f, rect: localRect(f.x, f.z, f.rot, -GATE_SIZE[0], -2, GATE_SIZE[0], GATE_SIZE[1])}; })();
  const tally = (() => { const f = frameAt(cx, cz, harborAxis + TALLY_OFF, QUAY - 4); return {...f, rect: localRect(f.x, f.z, f.rot, -TALLY_SIZE[0], -2, TALLY_SIZE[0], TALLY_SIZE[1])}; })();
  const tower = (() => { const f = frameAt(cx, cz, axis(SECTOR_OF.measure), TOWER_D); return {...f, L: groundTop(TOWER_D), rect: [f.x - TOWER_SIZE, f.z - TOWER_SIZE, f.x + TOWER_SIZE, f.z + TOWER_SIZE]}; })();
  const heapTheta = axis(SECTOR_OF.fallen) + HEAP.off, [hx, hz] = pointAt(cx, cz, heapTheta, HEAP.d);
  const heap = {x: hx, z: hz, r: HEAP.r, rect: [hx - HEAP.r, hz - HEAP.r, hx + HEAP.r, hz + HEAP.r]};
  const parts = [...halls, ...wells, court, memorial, tower];
  const blocked = (x, z, pad) => parts.some(f => x >= f.rect[0] - pad && x <= f.rect[2] + pad && z >= f.rect[1] - pad && z <= f.rect[3] + pad);
  const nearAvenue = (x, z, clear) => { const dx = x - cx, dz = z - cz, step = 2 * Math.PI / AVENUES; for (let j = 0; j < AVENUES; j++) { const a = theta0 + j * step; if (Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) < clear && dx * Math.cos(a) + dz * Math.sin(a) > 0) return true; } return false; };
  const houses = [];
  for (let k = 1; k <= TERRACES; k++) {
    const front = terraceStart(k) + HOUSE_SET, count = Math.floor(2 * Math.PI * front / HOUSE_STEP);
    for (let i = 0; i < count; i++) {
      const theta = theta0 + (i + 0.5) * 2 * Math.PI / count, {x, z, rot} = frameAt(cx, cz, theta, front);
      const rect = localRect(x, z, rot, -HOUSE_HALF, 0, HOUSE_HALF, HOUSE_DEPTH), mid = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
      if (nearAvenue(mid[0], mid[1], AVENUE_CLEAR) || blocked(mid[0], mid[1], HOUSE_HALF + FEATURE_CLEAR)) continue;
      const sector = sectorOf(theta, theta0), dist = DISTRICTS[sector];
      houses.push({x, z, rot, L: groundTop(front + 1), k, sector, theta, damage: dist.damage, homes: dist.homes, plot: dist.id === "fen" && k <= FEN_TERRACES, rect, seed: hash3(seed, x, k, z)});
    }
  }
  const hearth = houses.filter(h => h.sector === SECTOR_OF.hearth && h.k >= TERRACES - 1).sort((a, b) => angleGap(a.theta, thetaE) - angleGap(b.theta, thetaE));
  if (hearth[0]) hearth[0].lived = true; // a lit window: Gran's lamp, left burning; Sefa's note on the table
  if (hearth[1]) hearth[1].pinned = true; // the Ferrans' note at the door
  const lamps = [];
  const lampRing = (d, top) => {
    const count = Math.floor(2 * Math.PI * d / LAMP_STEP);
    for (let i = 0; i < count; i++) {
      const theta = theta0 + (i + 0.25) * 2 * Math.PI / count, [x, z] = pointAt(cx, cz, theta, d);
      if (nearAvenue(x, z, AVENUE_HALF + 1) || blocked(x, z, 1) || Math.hypot(x - hx, z - hz) < HEAP.r) continue;
      lamps.push({x, y: top + 3, z, sector: sectorOf(theta, theta0)});
    }
  };
  lampRing(LAKE + 2, FLOOR);
  for (let k = 1; k <= TERRACES + 1; k++) lampRing(terraceStart(k) + 1, groundTop(terraceStart(k) + 1)); // each terrace's edge, and the rim path's
  for (const w of wells) for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) lamps.push({x: w.x + dx, y: w.L + 3, z: w.z + dz, sector: w.sector});
  for (const h of halls) for (const u of [-3, 2]) { const [dx, dz] = rotateOffset(u, -1, h.rot); lamps.push({x: h.x + dx, y: h.L + 3, z: h.z + dz, sector: h.sector}); }
  const moot = {x: cx, z: cz, rot: site.rot, rect: [cx - ISLAND, cz - ISLAND, cx + ISLAND, cz + ISLAND]};
  for (const [u, v] of MOOT_LAMPS) { const [dx, dz] = rotateOffset(u, v, site.rot); lamps.push({x: cx + dx, y: FLOOR + 3, z: cz + dz, sector: MOOT_SECTOR}); }
  const {x: bx, z: bz, rot: brot} = frameAt(cx, cz, thetaE, BALCONY_FRONT);
  const balcony = {x: bx, z: bz, rot: brot, y: FLOOR + BALCONY_RISE, rect: localRect(bx, bz, brot, -BALCONY_HALF - 8, -2, BALCONY_HALF + 8, NEWEL_AT - BALCONY_FRONT + 4)};
  const piers = PIER_OFF.map(off => { const f = frameAt(cx, cz, harborAxis + off, QUAY - 1); return {...f, reach: PIER_REACH, lamp: off === 0, rect: localRect(f.x, f.z, f.rot, -7, -PIER_REACH - 1, 7, 1)}; });
  const boats = BOATS.map(([p, side, along]) => ({pier: piers[p], side, along}));
  const gantry = (() => { const f = frameAt(cx, cz, harborAxis + GANTRY_OFF, QUAY - 4); return {...f, rect: localRect(f.x, f.z, f.rot, -GANTRY_BOX[0], -GANTRY_BOX[1], GANTRY_BOX[0], GANTRY_BOX[2])}; })();
  const L = {halls, wells, houses, lamps, balcony, heap, piers, boats, gate, tally, gantry, court, memorial, tower, moot};
  L.letters = lettersOf(site, L);
  L.looks = looksOf(site, L);
  return L;
}

/** Lamps on posts inside the Moot Hall (local u, v in the island frame): the Heart wakes them. */
const MOOT_LAMPS = [[-22, -8], [-22, 8], [22, -8], [22, 8], [-8, -22], [8, -22], [-8, 22], [8, 22]];

/**
 * Pure function. Where each letter of story.js lies: {id, x, y, z} (the block's cell), from the parts of a layout. The drawing code places a
 * letter block at each (draw.js), and the runtime finds the letter by its cell.
 *
 * @param {object} site @param {object} L - the layout so far
 * @returns {Array<{id: string, x: number, y: number, z: number, stand: boolean}>}
 */
export function lettersOf(site, L) {
  const at = (id, f, u, y, v) => { const [x, z] = frameCell(f, u, v); return {id, x, y, z, stand: STANDING.has(id)}; };
  const hall = type => L.halls.find(h => h.type === type), isle = {x: site.x, z: site.z, rot: site.rot};
  const lived = L.houses.find(h => h.lived) ?? L.houses[0], pinned = L.houses.find(h => h.pinned) ?? L.houses[1];
  const out = [
    at("wenna_desk", hall("stacks"), 8, hall("stacks").L + 2, STACKS_SIZE[1] - 2),
    at("wenna_last", hall("stacks"), STACKS_SIZE[0] - 2, hall("stacks").L + 1, STACKS_SIZE[1] - 4),
    at("copyist_note", hall("inkworks"), 3, hall("inkworks").L + 1, 3),
    at("pell_desk", hall("measure"), 5, hall("measure").L + 2, 4),
    at("mara_log", hall("granary"), 0, hall("granary").L + 2, HALL_SIZE[1] - 3),
    at("odo_ledger", L.court, -3, L.court.L + 1, 1),
    at("odo_judgment", L.court, 0, L.court.L + 3, COURT_SIZE[1] - 3),
    at("pell_cell", L.court, COURT_SIZE[0] - 2, L.court.L + 1, 4),
    at("corin_memorial", L.memorial, 0, L.memorial.L + 2, 0),
    at("bram_log", L.gate, -1, FLOOR + 1, 1),
    at("sefa_note", lived, 1, lived.L + 2, 3),
    at("ferran_note", pinned, 2, pinned.L + 1, -1),
    at("tull_tally", isle, -BOWL_AT + BOWL_R + 2, FLOOR + 1, 0),
    at("heart_card", isle, HEART_CONSOLE[0] + 1, FLOOR - HEART_DOWN + 2, HEART_CONSOLE[1]),
    at("seal_notice", L.balcony, 4, L.balcony.y + 1, 17),
    at("daylight_page", L.tower, 0, skyglassFloor(site) + 1, -3),
  ];
  return out;
}

/** Letters that lie on a low reading stand (the rest lie flat on a table, a bench or a plinth). */
const STANDING = new Set(["copyist_note", "odo_ledger", "pell_cell", "bram_log", "ferran_note", "tull_tally", "seal_notice", "daylight_page", "wenna_last"]);

/** The Heart's desk (local u, v in the island frame): two dials stacked on it and the lever beside them. */
export const HEART_CONSOLE = [-4, -12];

/** Pure function. y of the Skyglass room's floor at the top of the Listening Tower: under the roof there, with room for the hatch. */
export function skyglassFloor(site) {
  const [x, z] = pointAt(site.x, site.z, sectorAxis(SECTOR_OF.measure, site.theta0), TOWER_D);
  return roofY(d8(x - site.x, z - site.z)) - SKYGLASS_DROP;
}
/** The Skyglass room's floor stands this far under the roof's nominal height (the room is 6 tall; the roof wobbles by up to 5). */
export const SKYGLASS_DROP = 14;

/**
 * Pure function. The spots that count as a find when the player comes within `r` blocks: {id, x, y, z, r}.
 *
 * @param {object} site @param {object} L
 * @returns {Array<{id: string, x: number, y: number, z: number, r: number}>}
 */
export function looksOf(site, L) {
  const isle = {x: site.x, z: site.z, rot: site.rot}, at = (id, f, u, y, v, r) => { const [x, z] = frameCell(f, u, v); return {id, x, y, z, r}; };
  const lived = L.houses.find(h => h.lived) ?? L.houses[0], stacks = L.halls.find(h => h.type === "stacks");
  const [mx, mz] = pointAt(site.x, site.z, sectorAxis(SECTOR_OF.fallen, site.theta0) + 0.05, MEMORIAL_D + 5);
  return [
    at("seal", L.balcony, 0, L.balcony.y + 1, SEAL_V, 4),
    at("supper", lived, 0, lived.L + 1, 3, 4),
    ...[[0, 1], [0, -1], [1, 0], [-1, 0]].map(([nu, nv]) => at("murals", isle, nu * (MOOT_R - 6), FLOOR + 1, nv * (MOOT_R - 6), 7)), // near any painted wall
    at("chalk", isle, MOOT_R - 6, FLOOR + 1, 7, 6),
    at("bowls", isle, BOWL_AT, FLOOR + 1, 0, 6),
    at("census", stacks, -3, stacks.L + 1, STACKS_SIZE[1] - 3, 6),
    at("cell", L.court, COURT_SIZE[0] - 3, L.court.L + 1, 4, 4),
    at("tally_board", L.tally, 0, FLOOR + 1, -2, 6),
    {id: "cairns", x: mx, y: L.memorial.L + 1, z: mz, r: 8},
  ];
}

/** The seal at the foot of the long stair: its place along the tunnel from the balcony (local v in the balcony frame). */
export const SEAL_V = 22;

/**
 * Query (reads the seeded noise through `roofAt`). The ceiling crystal of a roof cell: its y and whether it glows faintly, or null.
 *
 * @param {object} site @param {number} x @param {number} z
 * @param {(x: number, z: number) => number} roofAt - the dome's top open y at (x, z) (draw.js, with its wobble)
 * @returns {{y: number, dim: boolean}|null}
 */
export function crystalAt(site, x, z, roofAt) {
  if (roll(site.seed, x, 0, z, 1) >= 1 / CRYSTAL_EVERY) return null;
  return {y: roofAt(x, z), dim: roll(site.seed, x, 1, z, 2) < DIM_SHARE};
}

/** Pure function. Whether a lake cell holds a glow lamp on its bed. @example typeof glowAt(1, 5, 5) // "boolean" */
export const glowAt = (seed, x, z) => roll(seed, x, 2, z, 3) < 1 / GLOW_EVERY;

/** Wall and roof wobble amplitudes, for draw.js. */
export const WOBBLE = {wall: WALL_WOBBLE, roof: ROOF_WOBBLE};
