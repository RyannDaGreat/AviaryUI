/**
 * The Magma Field's layout (magma_field.js): one low, flat room under a cracked roof, as wide as a town. The floor is a plain of black rock with a net of glowing fissures in it (lava a block under the
 * floor, a rim of hot rock on each side), and across the whole room runs the Great Rift: a canyon twelve blocks deep with a sea of lava at the bottom, crossed in three places by bridges of Lava Crust
 * that give way a second after you step on them. Eruption sites stand on the rims of the fissures (`sitesIn`): they go off on a timer (vents.js, FISSURE).
 *
 * Everything here is a pure function of the lens (the biome's blob) and a world cell, so any slab of the world draws its own part of the room.
 */
import {clamp, hash3, rand01, smoothstep} from "../../noise.js";
import {segmentDistance} from "./lake_layout.js";

/** What a column of the field is. */
export const KIND = {none: 0, plain: 1, rim: 2, crack: 3, rift: 4, bridge: 5, gate: 6};
/** The pool top of a column with no lava at all: nothing is that low. */
export const NO_LAVA = -999;

/** Numbers of the layout, in blocks unless said. Heights are relative to the lens middle (the first air cell of the plain is 0). */
export const D = {
  noise: "rift", // the name of the biome's seeded noise (kit.js biomeNoise)
  domeMax: 190, domeShare: 0.85, // dome radius: a share of the lens radius, never more than this
  roof: 9, roofSharp: 8, roofWobble: 1.5, roofWobbleScale: 24, // the roof: height * sqrt(1 - u^sharp), a little wobble
  plainWobble: 0.8, plainWobbleScale: 9, // the plain's floor is flat to within this much
  crackScale: 34, crackScale2: 13, crackMix: 0.28, // the fissures are the zero line of a smooth noise (a big one and a small one mixed in): scale in blocks, share of the small one
  crackHalf: 0.09, rimHalf: 0.24, // half width of a fissure and of its rim, in noise units (about 2 and 5 blocks)
  crackFloor: -5, crackTop: -2, // inside a fissure: first air cell, lava surface (cells at or under it are lava): the lava lies a block under the plain's top
  riftHalf: 6.5, riftFloor: -14, riftTop: -10, riftBed: -17, riftRoof: 6, riftRoofReach: 14, riftSwing: 0.2, riftTurns: 2.6, // the Great Rift: half width, floor, lava surface, bed, extra roof over it, reach of that roof, swing of the curve (share of dome radius), bends
  riftPoints: 30, bridges: 3, bridgeHalf: 1.5, // the centre line is this many segments; bridges of crust across it, half their width
  gates: 3, gateHalf: 3.2, gateHeight: 5, gateFrom: 0.9, gateTo: 0.97, // tunnels in through the dome's wall: count, half width, air height, where they run (shares of dome and lens radius)
  siteCell: 44, siteChance: 0.7, siteTolerance: 0.02, siteRim: 0.2, siteStep: 2, // an eruption site per cell of this size, chance, how close to siteRim (noise units) its spot is, lattice step it is searched on
};
const TAU = 2 * Math.PI;
/** Hash salts of the field's rift angle, its phase, its bridge places and its gates; of a site's chance, its period and its start. */
const SALT = {angle: 51, phase: 52, bridge: 53, gate: 54, chance: 8901, period: 8902, phase_: 8903};

/**
 * Pure function. The lens of a field: the blob's world middle, its sizes, the Rift's centre line (a polyline from one side of the dome to the other, with its length along it), the bridge places and the gate angles.
 *
 * @param {{x: number, z: number, r: number, y: number, h: number}} blob - the lens: world middle, radius, middle height, hash
 * @returns {{x: number, z: number, R: number, Rd: number, mid: number, h: number, line: number[][], span: number[], bridges: number[], gates: number[]}}
 * @example makeField({x: 0, z: 0, r: 200, y: -700, h: 3}).Rd // 170 (a share of the radius, 0.85)
 * @example makeField({x: 0, z: 0, r: 400, y: -700, h: 3}).Rd // 190 (never more than domeMax)
 * @example makeField({x: 0, z: 0, r: 200, y: -700, h: 3}).line.length // 31
 */
export function makeField({x, z, r, y, h}) {
  const Rd = Math.min(D.domeMax, D.domeShare * r), ang = rand01(hash3(SALT.angle, h, 0, 0)) * TAU, ph = rand01(hash3(SALT.phase, h, 0, 0)) * TAU;
  const dir = [Math.cos(ang), Math.sin(ang)], side = [-dir[1], dir[0]];
  const line = Array.from({length: D.riftPoints + 1}, (_, i) => {
    const t = (i / D.riftPoints) * 2 - 1, swing = Math.sin(t * D.riftTurns + ph) * D.riftSwing * Rd;
    return [x + dir[0] * t * Rd * 0.97 + side[0] * swing, z + dir[1] * t * Rd * 0.97 + side[1] * swing];
  });
  const span = [0]; // length along the line at each point
  for (let i = 1; i < line.length; i++) span.push(span[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = span[span.length - 1];
  const bridges = Array.from({length: D.bridges}, (_, j) => total * (0.2 + 0.6 * ((j + rand01(hash3(SALT.bridge, h, j, 0)) * 0.6) / D.bridges)));
  const gates = Array.from({length: D.gates}, (_, j) => rand01(hash3(SALT.gate, h, 0, 0)) * TAU + (j * TAU) / D.gates + (rand01(hash3(SALT.gate, h, j + 1, 0)) - 0.5) * 0.4);
  return {x, z, R: r, Rd, mid: Math.round(y), h, line, span, bridges, gates};
}

/**
 * Pure function. How far a point is from the Rift's centre line, and where along it the nearest point lies (its length from the first end).
 *
 * @param {object} field - makeField(...) @param {number} x @param {number} z
 * @returns {{dist: number, along: number}}
 * @example (() => { const f = makeField({x: 0, z: 0, r: 200, y: -700, h: 3}); return riftAt(f, f.line[10][0], f.line[10][1]).dist < 1e-9; })() // true
 */
export function riftAt(field, x, z) {
  let best = Infinity, along = 0;
  for (let i = 0; i < field.line.length - 1; i++) {
    const a = field.line[i], b = field.line[i + 1], d = segmentDistance(a, b, x, z);
    if (d < best) { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (len * len), 0, 1); best = d; along = field.span[i] + t * len; }
  }
  return {dist: best, along};
}

/**
 * Pure function of the noise. The crack value of a cell: near 0 on a fissure, growing with the distance from it. `n` is a noise with `n2`.
 *
 * @example crackValue({n2: () => 0.3}, 10, 10) // 0.3
 */
export function crackValue(n, x, z) {
  const big = n.n2(x / D.crackScale, z / D.crackScale), small = n.n2(x / D.crackScale2 + 17, z / D.crackScale2 + 5);
  return Math.abs((1 - D.crackMix) * big + D.crackMix * small);
}

/** Pure function. A tunnel through the dome's wall along a gate angle: flat floor at the plain, a few blocks of air. Null where there is none. */
function gateAt(field, r, th) {
  if (r < field.Rd * D.gateFrom || r > field.R * D.gateTo || !field.gates.some(g => Math.cos(th - g) > 0 && Math.abs(Math.sin(th - g)) * r < D.gateHalf)) return null;
  return {kind: KIND.gate, floor: 0, roof: D.gateHeight, top: NO_LAVA, bed: -3};
}

/**
 * Pure function. The column of the field at a world cell: kind, floor and roof (first and last air cell, relative to the lens middle), the lava surface (`top`) and the bed (the last solid cell under the
 * floor). Null outside the dome unless a tunnel runs there.
 *
 * @param {object} field - makeField(...) @param {{n2: function}} n - a noise @param {number} x @param {number} z - world cell
 * @returns {{kind: number, floor: number, roof: number, top: number, bed: number}|null}
 * @example layoutAt(makeField({x: 0, z: 0, r: 200, y: -700, h: 3}), {n2: () => 0.5}, 0, 0).kind // 1 or the Rift or a bridge: the middle of the dome is either plain or canyon
 * @example layoutAt(makeField({x: 0, z: 0, r: 200, y: -700, h: 3}), {n2: () => 0.5}, 300, 300) // null (outside the dome, no tunnel here)
 */
export function layoutAt(field, n, x, z) {
  const dx = x - field.x, dz = z - field.z, r = Math.hypot(dx, dz), u = r / field.Rd;
  if (u >= 1) return gateAt(field, r, Math.atan2(dz, dx));
  const wobble = n.n2(x / D.roofWobbleScale + 31, z / D.roofWobbleScale), plain = Math.round(D.plainWobble * n.n2(x / D.plainWobbleScale + 7, z / D.plainWobbleScale + 3));
  const rift = riftAt(field, x, z), toward = smoothstep(D.riftHalf + D.riftRoofReach, D.riftHalf, rift.dist);
  const roof = Math.round((D.roof + D.riftRoof * toward) * Math.sqrt(1 - u ** D.roofSharp) + D.roofWobble * wobble);
  if (rift.dist < D.riftHalf) {
    const onBridge = field.bridges.some(s => Math.abs(rift.along - s) < D.bridgeHalf + 0.5 && rift.dist < D.riftHalf);
    return {kind: onBridge ? KIND.bridge : KIND.rift, floor: D.riftFloor, roof, top: D.riftTop, bed: D.riftBed};
  }
  const c = crackValue(n, x, z);
  if (c < D.crackHalf) return {kind: KIND.crack, floor: D.crackFloor, roof, top: D.crackTop, bed: D.crackFloor - 3};
  return {kind: c < D.rimHalf ? KIND.rim : KIND.plain, floor: plain, roof, top: NO_LAVA, bed: plain - 3};
}

/**
 * Pure function. Whether a cell of a bridge is under the crust of its bridge (the deck is three blocks wide across the Rift, so the cells of the Rift's walls in `bridge` columns are the deck).
 *
 * @example (() => { const f = makeField({x: 0, z: 0, r: 200, y: -700, h: 3}), [px, pz] = f.line[10]; return layoutAt(f, {n2: () => 0}, px, pz).kind !== 0; })() // true
 */
export const isDeck = kind => kind === KIND.bridge;

/**
 * Pure function. The eruption site of one cell of the grid, or null: the spot on a fissure's rim (crack value near siteRim) nearest to a hash point, searched on a lattice of the cell, with its period
 * and start. A site needs no lens: where no plain, rim or fissure was laid out the generator puts nothing there.
 *
 * @param {number} seed @param {{n2: function}} n - the field's noise @param {number} ix @param {number} iz - cell of the grid
 * @returns {{x: number, z: number, period: number, phase: number}|null}
 * @example siteOf(1, {n2: (a, b) => Math.sin(a * 0.7) * Math.cos(b * 0.5)}, 0, 0) === null || typeof siteOf(1, {n2: (a, b) => Math.sin(a * 0.7) * Math.cos(b * 0.5)}, 0, 0).x === "number" // true
 */
export function siteOf(seed, n, ix, iz) {
  if (rand01(hash3(seed + SALT.chance, ix, 0, iz)) >= D.siteChance) return null;
  let best = null, bestError = D.siteTolerance;
  for (let dz = 0; dz < D.siteCell; dz += D.siteStep) for (let dx = 0; dx < D.siteCell; dx += D.siteStep) {
    const x = ix * D.siteCell + dx, z = iz * D.siteCell + dz, error = Math.abs(crackValue(n, x, z) - D.siteRim);
    if (error < bestError) { bestError = error; best = {x, z}; }
  }
  if (!best) return null;
  const [low, high] = FISSURE_PERIOD, period = low + rand01(hash3(seed + SALT.period, ix, 0, iz)) * (high - low);
  return {...best, period, phase: rand01(hash3(seed + SALT.phase_, ix, 0, iz)) * period};
}
/** The least and most seconds between two eruptions of a site. */
export const FISSURE_PERIOD = [40, 70];

/**
 * Pure function of the noise. The eruption sites inside a square of the world (both corners inclusive).
 *
 * @param {number} seed @param {{n2: function}} n @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @returns {object[]} siteOf rows
 * @example sitesIn(1, {n2: (a, b) => Math.sin(a * 0.7) * Math.cos(b * 0.5)}, 0, 0, 400, 400).length >= 0 // true
 */
export function sitesIn(seed, n, x0, z0, x1, z1) {
  const out = [];
  for (let iz = Math.floor(z0 / D.siteCell); iz <= Math.floor(z1 / D.siteCell); iz++) for (let ix = Math.floor(x0 / D.siteCell); ix <= Math.floor(x1 / D.siteCell); ix++) {
    const s = siteOf(seed, n, ix, iz);
    if (s && s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1) out.push(s);
  }
  return out;
}
