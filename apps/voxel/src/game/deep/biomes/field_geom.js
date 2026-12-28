/**
 * Geometry of the Geode Field (geode_field.js): the plain's floor, the big half-buried geodes that lie on it, and the loose geodes (lumps) that you can tap and crack.
 * Everything here is a pure function of the seed and the position, so every slab of the world draws its own part of a geode and the parts meet.
 *
 * A big geode (a boulder) is a sphere of agate with a crystal-lined hollow, sunk into the floor. It comes in three kinds:
 *  - "sealed": a closed dome. Nothing shows from outside; dig through the shell and the best lumps lie inside.
 *  - "cracked": a dome with a vertical gash down one side. The lit crystal inside shows through it, and you can walk in.
 *  - "split": only the lower half of the sphere, lying open like a geode cut in two. A bowl of crystal in the floor.
 *
 * The grade of a lump (dull, bright or rich) is a block (blocks have one id per grade and the same look), so it needs no stored state: the tap and the crack read the block.
 */
import {hash3, rand01, lerp} from "../../noise.js";
import {zoneHues} from "../../biomes2/xtalmodels.js";

/** The floor: blocks over the lens middle, rolling over this range, and the scales (blocks) of the two noises that make it. */
export const FLOOR = {base: -9, hill: 4, ridge: 2, hillScale: 55, ridgeScale: 18};
/** The roof: blocks of air over the floor at full ease: [lowest, highest], the scale (blocks) of its noise, and blocks over which it eases to the floor at the lens rim. */
export const ROOF = {gap: [22, 34], scale: 90, rimEdge: 40};
/** The boulder grid: cell size (blocks), the share of cells that hold a boulder, the radius range, and the margin that keeps a boulder inside its cell (the widest boulder's radius, so a column sees only its own cells and their neighbours). */
export const BOULDER = {cell: 48, chance: 0.6, radius: [6, 12], margin: 12};
/** Kinds by cumulative share of one roll: sealed, cracked, split (the rest). */
const KIND_SHARE = {sealed: 0.35, cracked: 0.75};
/** Shell thickness and lining thickness (blocks), and the share of 2-block patches of the lining that are crystal (the rest stays agate). */
export const SHELL = 1.5, LINING = 1, PATCH_SHARE = 0.7;
/** The width (blocks) of the gash of a cracked boulder, and how far under the floor level it starts (it opens from the foot). */
const CRACK_WIDTH = 1.3, CRACK_FOOT = 1;
/** How deep a dome sits: its middle is this many blocks under the floor; a split geode's middle is this share of its radius over the floor. */
const FOOT_STEP = 2, DOME_SINK = 2, BOWL_LIFT = 0.5;
/** Lumps in a boulder: how many (most, least) and the grades of the lumps inside each kind, listed best first. A cracked boulder's best lump is there only part of the time (`CRACKED_BEST`). */
const INSIDE = {sealed: ["rich", "rich", "bright"], cracked: ["rich", "bright", "bright"], split: ["bright", "bright", "dull"]};
const CRACKED_BEST = 0.6, SPLIT_BEST = 0.3;
/** Loose lumps on the floor: chance per floor cell far from a boulder and near one, and how far from a boulder's edge "near" reaches (blocks). */
export const LUMP = {far: 0.004, near: 0.03, reach: 6};
/** Cumulative shares of the grade of a loose lump: dull, bright (the rest is rich). */
export const GRADE_SHARE = {dull: 0.68, bright: 0.93};
/** Hash salts. */
const SALT = {boulder: 9201, patch: 9202, grade: 9203, inside: 9204};

/**
 * Pure function of the noise. The floor of the plain at a column, blocks over the lens middle: wide hills with a little ridging.
 *
 * @param {{n2: Function}} n - the biome noise @param {number} x @param {number} z
 * @returns {number} integer
 * @example Number.isInteger(floorRel({n2: () => 0.5}, 10, 10)) // true
 */
export const floorRel = (n, x, z) => Math.round(FLOOR.base + FLOOR.hill * n.n2(x / FLOOR.hillScale, z / FLOOR.hillScale) + FLOOR.ridge * n.n2(x / FLOOR.ridgeScale + 31, z / FLOOR.ridgeScale));

/**
 * Pure function of the noise. The roof's height over the floor at a column at full ease.
 *
 * @example roofGap({n2: () => 1}, 0, 0) // 34
 * @example roofGap({n2: () => -1}, 0, 0) // 22
 */
export const roofGap = (n, x, z) => Math.round(lerp(ROOF.gap[0], ROOF.gap[1], 0.5 + 0.5 * n.n2(x / ROOF.scale + 70, z / ROOF.scale)));

/**
 * Pure function of the seed. The boulder of one grid cell, or null: its middle, radius, kind, crystal hues and the direction of its gash.
 *
 * @param {number} seed @param {number} gx @param {number} gz - grid cell
 * @returns {null|{x: number, z: number, R: number, kind: string, hues: number[], h: number, crack: number[], best: boolean}}
 * @example JSON.stringify(boulderOf(7, 3, 5)) === JSON.stringify(boulderOf(7, 3, 5)) // true
 */
export function boulderOf(seed, gx, gz) {
  const h = hash3(seed + SALT.boulder, gx, 0, gz), roll = i => rand01(hash3(h, i, 0, 0));
  if (roll(0) >= BOULDER.chance) return null;
  const span = BOULDER.cell - 2 * BOULDER.margin, R = BOULDER.radius[0] + Math.floor(roll(1) * (BOULDER.radius[1] - BOULDER.radius[0] + 1));
  const k = roll(2), kind = k < KIND_SHARE.sealed ? "sealed" : k < KIND_SHARE.cracked ? "cracked" : "split", a = roll(3) * Math.PI * 2;
  return {
    x: gx * BOULDER.cell + BOULDER.margin + Math.floor(roll(4) * span), z: gz * BOULDER.cell + BOULDER.margin + Math.floor(roll(5) * span), R, kind, hues: zoneHues(h >>> 5), h,
    crack: [Math.cos(a), Math.sin(a)], best: roll(6) < (kind === "cracked" ? CRACKED_BEST : kind === "split" ? SPLIT_BEST : 1),
  };
}

/**
 * Pure function of the seed. The boulders whose sphere can touch a rectangle of the world (their cells, and the neighbours: a boulder stays inside its own cell).
 *
 * @param {number} seed @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {number} [reach] - extra blocks round the rectangle
 * @returns {object[]} boulderOf records
 * @example boulderRect(1, {x0: 0, z0: 0, x1: 15, z1: 15}).every(b => b.R >= 4) // true
 */
export function boulderRect(seed, rect, reach = 0) {
  const out = [];
  for (let gz = Math.floor((rect.z0 - reach) / BOULDER.cell); gz <= Math.floor((rect.z1 + reach) / BOULDER.cell); gz++) {
    for (let gx = Math.floor((rect.x0 - reach) / BOULDER.cell); gx <= Math.floor((rect.x1 + reach) / BOULDER.cell); gx++) { const b = boulderOf(seed, gx, gz); if (b) out.push(b); }
  }
  return out;
}

/**
 * Pure function of the noise. The highest floor (blocks over the lens middle) under a boulder's footprint, sampled every second block: the floor is bumpy at the scale of a boulder (pits of 3 blocks),
 * and a dome set on the middle's floor alone would sit in a pit with only its top showing.
 *
 * @param {{n2: Function}} n - the biome noise @param {{x: number, z: number, R: number}} b
 * @returns {number} integer
 * @example footFloor({n2: () => 0.5}, {x: 0, z: 0, R: 6}) === floorRel({n2: () => 0.5}, 0, 0) // true (flat floor)
 */
export function footFloor(n, b) {
  let top = -Infinity;
  for (let dz = -b.R; dz <= b.R; dz += FOOT_STEP) for (let dx = -b.R; dx <= b.R; dx += FOOT_STEP) if (dx * dx + dz * dz <= b.R * b.R) top = Math.max(top, floorRel(n, b.x + dx, b.z + dz));
  return top;
}

/**
 * Pure function. The height of the middle of a boulder's sphere, given the floor height at its middle.
 *
 * @example centreY({kind: "sealed", R: 7}, -100) // -102
 * @example centreY({kind: "split", R: 8}, -100) // -96
 */
export const centreY = (b, floorY) => b.kind === "split" ? floorY + Math.round(b.R * BOWL_LIFT) : floorY - DOME_SINK;

/**
 * Pure function. What a cell is, in a boulder whose sphere has its middle at height `cy`: 0 outside it, -1 hollow (air: the inside, the gash), 1 agate shell, or 10 + hue the crystal lining of that hue.
 *
 * @param {object} b - boulderOf record @param {number} cy @param {number} seed @param {number} x @param {number} y @param {number} z - world cell
 * @returns {number}
 * @example cellOf({x: 0, z: 0, R: 7, kind: "sealed", hues: [1, 2], crack: [1, 0]}, -100, 1, 0, -100, 0) // -1 (the middle of a sealed dome is hollow)
 * @example cellOf({x: 0, z: 0, R: 7, kind: "sealed", hues: [1, 2], crack: [1, 0]}, -100, 1, 6, -100, 0) // 1 (the shell)
 * @example cellOf({x: 0, z: 0, R: 7, kind: "sealed", hues: [1, 2], crack: [1, 0]}, -100, 1, 20, -100, 0) // 0
 */
export function cellOf(b, cy, seed, x, y, z) {
  const dx = x - b.x, dy = y - cy, dz = z - b.z, d = Math.hypot(dx, dy, dz);
  if (d > b.R || (b.kind === "split" && dy > 0)) return 0;
  if (b.kind === "cracked" && dy >= -CRACK_FOOT && d > b.R - SHELL - LINING && dx * b.crack[0] + dz * b.crack[1] > 0 && Math.abs(-dx * b.crack[1] + dz * b.crack[0]) < CRACK_WIDTH) return -1;
  if (d <= b.R - SHELL - LINING) return -1;
  if (d <= b.R - SHELL) {
    const patch = rand01(hash3(seed + SALT.patch, Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2)));
    return patch < PATCH_SHARE ? 10 + b.hues[patch < PATCH_SHARE * 0.2 ? 1 : 0] : 1;
  }
  return 1;
}

/**
 * Pure function. The lumps inside a boulder: [dx, dz, grade] with the offset from its middle, one to three of them standing on the floor of the hollow.
 *
 * @param {object} b - boulderOf record @returns {Array<[number, number, string]>}
 * @example boulderLumps({R: 8, h: 5, kind: "sealed", best: true}).length // 3
 */
export function boulderLumps(b) {
  const room = b.R - SHELL - LINING - 1.5, grades = b.best ? INSIDE[b.kind] : INSIDE[b.kind].slice(1);
  return grades.map((grade, i) => {
    const a = rand01(hash3(b.h, i, SALT.inside, 0)) * Math.PI * 2, d = room * Math.sqrt(rand01(hash3(b.h, i, SALT.inside, 1)));
    return [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), grade];
  });
}

/**
 * Pure function. The height of the lowest hollow cell of a boulder at an offset from its middle: where a lump inside stands. Null when no hollow lies over that column.
 *
 * @param {object} b @param {number} cy @param {number} dx @param {number} dz
 * @returns {number|null}
 * @example boulderFloor({R: 8, kind: "sealed"}, -100, 0, 0) // -105 (the hollow's radius is 5.5 blocks: 5 under the middle)
 */
export function boulderFloor(b, cy, dx, dz) {
  const hollow = b.R - SHELL - LINING, under = hollow * hollow - dx * dx - dz * dz;
  return under < 0 ? null : cy - Math.floor(Math.sqrt(under));
}

/**
 * Pure function of the seed and the cell. The grade of a loose lump at a floor cell: "dull", "bright" or "rich".
 *
 * @example ["dull", "bright", "rich"].includes(lumpGrade(1, 5, -90, 5)) // true
 */
export function lumpGrade(seed, x, y, z) {
  const r = rand01(hash3(seed + SALT.grade, x, y, z));
  return r < GRADE_SHARE.dull ? "dull" : r < GRADE_SHARE.bright ? "bright" : "rich";
}
