/**
 * The geometry of the Silk Warren (silk_warren.js), as pure functions of the seed and a position, so every window of the world draws the same web (decorate.js slab independence).
 *
 *  - Pillars: rock columns on a jittered lattice (PILLAR_STEP blocks apart) that hold up the roof of the great cavern.
 *  - Edges: a cable runs between two neighbouring pillars (sagging like a rope), and often a sheet of silk hangs from it like a curtain.
 *  - The Great Web: a dome of silk over the matron's dais: cable spokes and rings with sheet between them.
 *
 * Heights called `rel` are blocks over the middle of the biome's lens (`mid`).
 */
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {warped} from "./field.js";

/** Hash salts of the pillar lattice and of its edges. */
const SALT = {pillar: 9611, edge: 9612};
/** The lattice step (blocks), the share of lattice cells that hold a pillar, how far a pillar strays from its cell's middle (share of the step) and the range of pillar radius (blocks). */
export const PILLAR_STEP = 20, PILLAR_ODDS = 0.85, PILLAR_JITTER = 0.3, PILLAR_RADIUS = [2.4, 5];
/** The shortest and longest edge (blocks) between two pillars, and the odds that a straight (x or z) and a diagonal neighbour pair is joined. */
const EDGE_LENGTH = [8, 34], EDGE_ODDS = {straight: 0.9, diagonal: 0.55};
/** A cable hangs between `CABLE_REL` over the lens middle, sags by up to `SAG` blocks in the middle of its run, and a sheet hangs `DROP` blocks under it, with this share of edges carrying one. */
const CABLE_REL = [4, 28], SAG = [2, 5], DROP = [8, 26], SHEET_SHARE = 0.6;
/** A second edge between the same pair (at its own height) is this share as likely as the first. */
const SECOND_LAYER = 0.7;
/** Half thickness (blocks) within which a cell lies on a cable, and on a sheet, of an edge. */
const CABLE_HALF = 0.72, SHEET_HALF = 0.55;
/** The sheet's lower hem is scalloped: its depth is this share of the drop at the least, plus up to the rest by a wave of this many cycles along the edge. */
const HEM_LEAST = 0.55, HEM_WAVES = 3.5;
/** A segment is kept for a rectangle when it comes within this many blocks of it. */
const EDGE_MARGIN = 2;

/**
 * Pure function. The pillar of lattice cell (i, j), or null: its middle (world x, z) and radius (blocks).
 *
 * @param {number} seed @param {number} i @param {number} j
 * @returns {{x: number, z: number, r: number}|null}
 * @example pillarCell(1, 0, 0) === null || pillarCell(1, 0, 0).r >= PILLAR_RADIUS[0] // true
 * @example JSON.stringify(pillarCell(1, 3, 4)) === JSON.stringify(pillarCell(1, 3, 4)) // true (a pure function of the cell)
 */
export function pillarCell(seed, i, j) {
  const h = hash3(seed + SALT.pillar, i, 0, j), roll = k => rand01(hash3(h, k, 0, 0));
  if (roll(0) >= PILLAR_ODDS) return null;
  return {x: (i + 0.5 + (roll(1) - 0.5) * 2 * PILLAR_JITTER) * PILLAR_STEP, z: (j + 0.5 + (roll(2) - 0.5) * 2 * PILLAR_JITTER) * PILLAR_STEP, r: lerp(PILLAR_RADIUS[0], PILLAR_RADIUS[1], roll(3))};
}

/**
 * Pure function. The pillar of cell (i, j) unless it stands inside the heart's keep-out circle (the arena stays open).
 *
 * @param {number} seed @param {number} i @param {number} j @param {{x: number, z: number}|null} heart @param {number} keepOut - blocks
 * @returns {{x: number, z: number, r: number, i: number, j: number}|null}
 * @example pillarOutside(1, 3, 4, {x: PILLAR_STEP * 3.5, z: PILLAR_STEP * 4.5}, 1000) // null (inside the keep-out)
 */
export function pillarOutside(seed, i, j, heart, keepOut) {
  const p = pillarCell(seed, i, j);
  return p && !(heart && Math.hypot(p.x - heart.x, p.z - heart.z) < keepOut) ? {...p, i, j} : null;
}

/**
 * Pure function. The pillars whose lattice cell lies within `reach` blocks of a rectangle.
 *
 * @param {number} seed @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {number} reach @param {{x: number, z: number}|null} heart @param {number} keepOut
 * @returns {{x: number, z: number, r: number, i: number, j: number}[]}
 * @example pillarsNear(1, {x0: 0, z0: 0, x1: 15, z1: 15}, 30, null, 0).every(p => p.x > -60 && p.x < 80) // true
 */
export function pillarsNear(seed, {x0, z0, x1, z1}, reach, heart, keepOut) {
  const out = [];
  for (let j = Math.floor((z0 - reach) / PILLAR_STEP); j <= Math.floor((z1 + reach) / PILLAR_STEP); j++)
    for (let i = Math.floor((x0 - reach) / PILLAR_STEP); i <= Math.floor((x1 + reach) / PILLAR_STEP); i++) {
      const p = pillarOutside(seed, i, j, heart, keepOut);
      if (p) out.push(p);
    }
  return out;
}

/**
 * Pure function. How far inside the nearest pillar a position is (blocks; negative outside every pillar).
 *
 * @param {{x: number, z: number, r: number}[]} pillars @param {number} x @param {number} z
 * @returns {number}
 * @example pillarDepth([{x: 0, z: 0, r: 3}], 1, 0) // 2
 * @example pillarDepth([{x: 0, z: 0, r: 3}], 5, 0) // -2
 * @example pillarDepth([], 5, 0) === -Infinity // true
 */
export function pillarDepth(pillars, x, z) {
  let best = -Infinity;
  for (const p of pillars) best = Math.max(best, p.r - Math.hypot(x - p.x, z - p.z));
  return best;
}

/**
 * Pure function. The edge between two pillars (a cable, and maybe a hanging sheet), or null. Lengths, heights and the sheet are drawn from the hash of the pair.
 *
 * @param {number} seed @param {{x: number, z: number, i: number, j: number}} a @param {{x: number, z: number, i: number, j: number}} b @param {number} [layer] - 0 or 1: a pair may be joined twice, at two heights
 * @returns {{ax: number, az: number, bx: number, bz: number, yc: number, sag: number, sheet: boolean, drop: number, phase: number, axis: string}|null}
 * `axis` is the sheet's pane: "z" for an edge that runs along x, "x" for one along z, "web" for a diagonal (cross-shaped web blocks).
 * @example pillarEdge(1, {x: 0, z: 0, i: 0, j: 0}, {x: 200, z: 0, i: 1, j: 0}) // null (too long)
 */
export function pillarEdge(seed, a, b, layer = 0) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < EDGE_LENGTH[0] || len > EDGE_LENGTH[1]) return null;
  const straight = a.i === b.i || a.j === b.j, h = hash3(seed + SALT.edge, a.i * 7919 + b.i, a.j * 104729 + b.j, layer), roll = k => rand01(hash3(h, k, 0, 0));
  if (roll(0) >= (straight ? EDGE_ODDS.straight : EDGE_ODDS.diagonal) * (layer ? SECOND_LAYER : 1)) return null;
  const dx = Math.abs(b.x - a.x), dz = Math.abs(b.z - a.z);
  return {ax: a.x, az: a.z, bx: b.x, bz: b.z, yc: lerp(CABLE_REL[0], CABLE_REL[1], roll(1)), sag: lerp(SAG[0], SAG[1], roll(2)), sheet: roll(3) < SHEET_SHARE,
    drop: lerp(DROP[0], DROP[1], roll(4)), phase: roll(5) * Math.PI * 2, axis: dx > 2 * dz ? "z" : dz > 2 * dx ? "x" : "web"};
}

/**
 * Pure function. The edges that come within a margin of a rectangle: every joined pair among the pillars of the lattice cells round it.
 *
 * @param {number} seed @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {{x: number, z: number}|null} heart @param {number} keepOut
 * @returns {object[]} pillarEdge records
 * @example pillarEdges(1, {x0: 0, z0: 0, x1: 15, z1: 15}, null, 0).every(e => e.yc >= CABLE_REL[0]) // true
 */
export function pillarEdges(seed, rect, heart, keepOut) {
  const reach = EDGE_LENGTH[1] + EDGE_MARGIN, byCell = new Map(pillarsNear(seed, rect, reach + PILLAR_STEP, heart, keepOut).map(p => [`${p.i},${p.j}`, p])), out = [];
  const NEIGHBOURS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const a of byCell.values()) for (const [di, dj] of NEIGHBOURS) {
    const b = byCell.get(`${a.i + di},${a.j + dj}`);
    if (b) for (const layer of [0, 1]) {
      const e = pillarEdge(seed, a, b, layer);
      if (!e) continue;
      if (Math.max(e.ax, e.bx) + EDGE_MARGIN < rect.x0 || Math.min(e.ax, e.bx) - EDGE_MARGIN > rect.x1 || Math.max(e.az, e.bz) + EDGE_MARGIN < rect.z0 || Math.min(e.az, e.bz) - EDGE_MARGIN > rect.z1) continue;
      out.push(e);
    }
  }
  return out;
}

/**
 * Pure function. What an edge puts in the cell at (x, rel, z): "cable", the sheet's axis ("y" never; "x", "z" or "web"), or null.
 * A cable follows a parabola between its two pillars; the sheet hangs under it, thin (one cell), with a scalloped lower hem.
 *
 * @param {object} e - a pillarEdge record @param {number} x - the cell's middle @param {number} rel - height of the cell's middle over the lens middle @param {number} z - the cell's middle
 * @returns {string|null}
 * @example const e = {ax: 0, az: 0, bx: 20, bz: 0, yc: 10, sag: 4, sheet: true, drop: 12, phase: 0, axis: "z"}; edgeCell(e, 10.5, 6.2, 0) // "cable" (the middle sags by 4)
 * @example const e = {ax: 0, az: 0, bx: 20, bz: 0, yc: 10, sag: 4, sheet: true, drop: 12, phase: 0, axis: "z"}; edgeCell(e, 10.5, 5, 0.5) // "z" (hanging sheet)
 * @example const e = {ax: 0, az: 0, bx: 20, bz: 0, yc: 10, sag: 4, sheet: true, drop: 12, phase: 0, axis: "z"}; edgeCell(e, 10.5, 5, 6.5) // null (far from the line)
 */
export function edgeCell(e, x, rel, z) {
  const dx = e.bx - e.ax, dz = e.bz - e.az, len2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - e.ax) * dx + (z - e.az) * dz) / len2));
  const off = Math.hypot(x - (e.ax + t * dx), z - (e.az + t * dz));
  if (off > CABLE_HALF) return null;
  const line = e.yc - e.sag * 4 * t * (1 - t), under = line - rel;
  if (Math.abs(under) < CABLE_HALF) return "cable";
  if (!e.sheet || off > SHEET_HALF || under < 0) return null;
  const hem = e.drop * (HEM_LEAST + (1 - HEM_LEAST) * (0.5 + 0.5 * Math.sin(t * HEM_WAVES * Math.PI * 2 + e.phase)));
  return under <= hem ? e.axis : null;
}

/** The Great Web: its radius (blocks), the cable spokes round it, the cable rings up it, and the half thickness (blocks) of its shell, a spoke and a ring. */
export const DOME = {radius: 34, spokes: 16, rings: 6, shell: 0.62, cable: 0.78};

/**
 * Pure function. The smallest angle (radians) between two directions. @example angleGap(0.1, 2 * Math.PI) // about 0.1 @example angleGap(0, Math.PI) // Math.PI
 */
export const angleGap = (a, b) => Math.abs(((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);

/**
 * Pure function. What the Great Web puts in a cell, from the cell's offset (dx, dy, dz) from the centre of the dome's base: "cable" on a spoke or a ring, the sheet's axis
 * ("x", "y" or "z": the axis the shell mostly faces) elsewhere on the shell, null off the shell or under the floor line. The shell is a hemisphere of DOME.radius.
 *
 * @param {number} dx @param {number} dy @param {number} dz @param {number} [phase] - turns the spokes (radians)
 * @returns {string|null}
 * @example domeCell(0, DOME.radius, 0) // "cable" (the top is the hub of every spoke)
 * @example domeCell(DOME.radius, 0.2, 0.0) !== null // true (the shell at the base)
 * @example domeCell(0, 3, 0) // null (inside the dome)
 * @example domeCell(DOME.radius, -3, 0) // null (under the floor line)
 */
export function domeCell(dx, dy, dz, phase = 0) {
  const d = Math.hypot(dx, dy, dz);
  if (dy < -0.5 || Math.abs(d - DOME.radius) > DOME.shell) return null;
  const lat = Math.asin(Math.min(1, dy / d)), azimuth = Math.atan2(dz, dx), step = 2 * Math.PI / DOME.spokes;
  const spoke = DOME.radius * Math.cos(lat) * angleGap(azimuth, Math.round((azimuth - phase) / step) * step + phase);
  const ringStep = Math.PI / 2 / (DOME.rings + 1), ring = DOME.radius * Math.abs(lat - Math.round(lat / ringStep) * ringStep);
  if (spoke < DOME.cable || (Math.round(lat / ringStep) > 0 && ring < DOME.cable)) return "cable";
  const nx = Math.abs(dx), ny = Math.abs(dy), nz = Math.abs(dz);
  return ny >= nx && ny >= nz ? "y" : nx >= nz ? "x" : "z";
}

/**
 * Pure function. How open the dome is at a cell: 0 solid .. 1 a doorway. The dome has `doors` doorways round its base (their azimuths from the seed), each DOOR_WIDTH
 * blocks wide and DOOR_HEIGHT high at the base, tapering up; a cell inside one is cleared whatever else is there.
 *
 * @param {number} seed @param {number} dx @param {number} dy @param {number} dz
 * @returns {boolean} whether the cell is inside a doorway
 * @example doorway(1, DOME.radius, 1, 0) === doorway(1, DOME.radius, 1, 0) // true
 */
export function doorway(seed, dx, dy, dz) {
  const azimuth = Math.atan2(dz, dx), ring = hash3(seed + SALT.edge, 77, 0, 77);
  for (let k = 0; k < DOORS; k++) {
    const at = rand01(hash3(ring, k, 1, 0)) * 2 * Math.PI, across = DOME.radius * Math.cos(Math.asin(Math.min(1, Math.max(0, dy) / DOME.radius))) * angleGap(azimuth, at);
    if (across < DOOR_WIDTH / 2 * (1 - smoothstep(0, DOOR_HEIGHT, dy)) + 0.01 && dy < DOOR_HEIGHT) return true;
  }
  return false;
}
/** The doorways of the dome: how many, their width at the floor and their height (blocks). */
const DOORS = 3, DOOR_WIDTH = 7, DOOR_HEIGHT = 8;

/**
 * Pure function. The warped world position whose warped image is a point: the middle of a lens in the biome field's own (warped) frame. The biome field warps every position by
 * a smooth noise (field.js `warped`), so the lens's own middle (blob.x, blob.z) lies at the unwarped point p with warped(p) = middle; a few fixed-point steps find it.
 *
 * @param {{a: Function, b: Function}} warp - field.js warp noises @param {number} mx @param {number} mz - the lens middle
 * @returns {{x: number, z: number}}
 * @example lensMiddle({a: () => 0, b: () => 0}, 10, 20) // {x: 10, z: 20}
 */
export function lensMiddle(warp, mx, mz) {
  let x = mx, z = mz;
  for (let n = 0; n < MIDDLE_STEPS; n++) { const [wx, wz] = warped(warp, x, z); x += mx - wx; z += mz - wz; }
  return {x, z};
}
/** Fixed-point steps of lensMiddle (the warp moves a point by at most 36 blocks over 170, so the error shrinks by about 4 each step). */
const MIDDLE_STEPS = 5;
