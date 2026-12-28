/**
 * The layout of the Ash Dunes (ash_dunes.js): where the ground is flat on purpose, and the ruins that stand on the flat places. All pure functions of the seed and a position.
 *
 * The towering dunes make the ground steep and unknown, so every set piece stands on ground that the shape numbers have made flat at one known height, FLOOR_Y:
 *  - the BASIN at the middle of each lens (the Great Worm's bones lie in it, dune_bones.js), a wide hollow the dunes rise round like the walls of a bowl;
 *  - a PAD, a small flat scoop, under each ruin. The dunes rise right round it, so the ruin stands in a hole in the sand with the slopes over its lower walls: half buried.
 * The shape numbers read `openAt`: 0 on flat ground, 1 in the open dunes, and ease between (ash_dunes.js uw).
 */
import {hash3, rand01, smoothstep} from "../../noise.js";
import {SEA_Y, SHORE} from "../underworld.js";
import {voxels, jag, columnsOfVoxels, columnReader} from "./site_kit.js";

/** The height of the flat ground over the cavern's sea level: the biome's `peak` where the dunes are off. FLOOR_Y is the first solid-over-air line: the floor's top block is at FLOOR_Y. */
export const FLAT_PEAK = 6;
export const FLOOR_Y = SEA_Y + SHORE + FLAT_PEAK;
/** The basin at the middle of a lens: radius of the flat floor and the width of the slope up to the dunes (blocks). Technical reason for 62: the worm skeleton reaches 45 from its middle across and along. */
export const BASIN = {flat: 62, fade: 60};
/**
 * The ruins: a grid of RUIN.cell blocks, the chance a cell holds one, the radius of the flat pad under it and the width of the slope round the pad, how many blocks inside the biome's rim the ruin must be,
 * and how near to the middle of a lens (blocks) a ruin may not be (the basin's slope would cut its pad). Cells are large enough that the pad of one never reaches the next: a site sits at least
 * `edge` blocks from its cell's edge, which is more than the pad's flat radius and slope together.
 */
export const RUIN = {cell: 112, chance: 0.5, flat: 7, fade: 12, rim: 40, clear: BASIN.flat + BASIN.fade + 20, edge: 28};
/** The kinds of ruin, in the order a roll picks them, and the share of the towers that hold a chest. */
export const RUIN_KINDS = ["gate", "tower", "head"];
export const TOWER_CHEST = 0.7;
/** Hash salts. */
const SALT = {chance: 7001, x: 7002, z: 7003, kind: 7004, rot: 7005, chest: 7006};

/**
 * Pure function. The ruin of one cell of the grid, or null: its middle, kind, quarter turns and whether it holds a chest.
 *
 * @param {number} seed @param {number} ix @param {number} iz - the cell
 * @returns {{x: number, z: number, kind: string, rot: number, chest: boolean}|null}
 * @example ruinSite(1, 0, 0) === null || RUIN_KINDS.includes(ruinSite(1, 0, 0).kind) // true
 * @example JSON.stringify(ruinSite(1, 3, 4)) === JSON.stringify(ruinSite(1, 3, 4)) // true
 */
export function ruinSite(seed, ix, iz) {
  const h = salt => rand01(hash3(seed + salt, ix, 0, iz));
  if (h(SALT.chance) >= RUIN.chance) return null;
  const span = RUIN.cell - 2 * RUIN.edge;
  return {x: ix * RUIN.cell + RUIN.edge + Math.floor(h(SALT.x) * span), z: iz * RUIN.cell + RUIN.edge + Math.floor(h(SALT.z) * span),
    kind: RUIN_KINDS[Math.floor(h(SALT.kind) * RUIN_KINDS.length)], rot: Math.floor(h(SALT.rot) * 4), chest: h(SALT.chest) < TOWER_CHEST};
}

/**
 * Pure function. How open the dunes are at a column from the pad of the ruin in its cell: 0 on the pad's flat, 1 from RUIN.flat + RUIN.fade blocks away or where the cell holds no ruin.
 *
 * @example (() => { const s = ruinSite(1, 0, 0) || ruinSite(1, 1, 0); return ruinOpen(1, s.x, s.z) })() // 0 (the middle of a pad)
 */
export function ruinOpen(seed, x, z) {
  const s = ruinSite(seed, Math.floor(x / RUIN.cell), Math.floor(z / RUIN.cell));
  return s ? smoothstep(RUIN.flat, RUIN.flat + RUIN.fade, Math.hypot(x - s.x, z - s.z)) : 1;
}

/**
 * Pure function. How open the dunes are at a distance from the middle of a lens: 0 in the basin, 1 from BASIN.flat + BASIN.fade out.
 *
 * @example basinOpen(0) // 0
 * @example basinOpen(BASIN.flat + BASIN.fade) // 1
 * @example basinOpen(BASIN.flat + BASIN.fade / 2) // 0.5
 */
export const basinOpen = dist => smoothstep(BASIN.flat, BASIN.flat + BASIN.fade, dist);

/* ---------- the ruins' voxels ---------- */

/** The blocks a ruin is made of (the sandstone of the Still Cenote's temple, deep/biomes/cenote_geom.js) and the ash that has drifted against it. */
const WALL = "dg_sand_brick", CARVED = "dg_sand_carved", PILLAR = "dg_sand_pillar", DRIFT = "grey_ash", CHEST = "hoard_chest";

/** Command. The gate: two stout pillars and the end of a lintel across them, the right pillar broken, with rubble and a drift against the right side. */
function gate(v) {
  for (const [x, h] of [[-5, 14], [5, 9]]) { v.box(x - 1, 0, -1, x + 1, 1, 1, WALL); v.box(x - 1, 2, -1, x + 1, h, 1, PILLAR); v.box(x - 1, h + 1, -1, x + 1, h + 1, 1, CARVED); }
  v.box(-5, 15, -1, 0, 16, 1, WALL); v.box(-5, 17, -1, 0, 17, 1, CARVED);
  for (const [x, z, h] of [[-1, 2, 0], [0, 3, 0], [2, 1, 1], [3, -2, 0], [-3, -2, 0], [6, 3, 1], [7, 0, 0], [-7, 2, 0]]) v.box(x, 0, z, x, h, z, WALL);
  for (let x = 6; x <= 12; x++) for (let z = -3; z <= 3; z++) v.box(x, 0, z, x, Math.floor(7 - (x - 6) * 1.1 - Math.abs(z) * 0.8), z, DRIFT);
}

/** Command. The tower: a square wall 7 across, broken lower on the south side, slits for windows, a doorway on the south, drift in the door. `chest`: a hoard chest on the floor inside. */
function tower(v, chest) {
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    if (Math.abs(x) < 3 && Math.abs(z) < 3) continue;
    const south = (z + 3) / 6, top = Math.round(16 - 9 * south * south) - (jag(x, z) % 4);
    v.box(x, 0, z, x, Math.max(2, top), z, WALL);
  }
  for (const [x, z] of [[0, -3], [-3, 0], [3, 0]]) v.box(x, 7, z, x, 9, z, null); // slits: an air hole
  v.box(0, 0, 3, 0, 2, 3, null); v.box(1, 0, 3, 1, 2, 3, null);
  v.box(-3, 10, -3, 3, 10, -3, CARVED);
  if (chest) v.set(0, 0, -1, CHEST);
  for (let z = 4; z <= 10; z++) for (let x = -2; x <= 4; x++) v.box(x, 0, z, x, Math.floor(4 - (z - 4) * 0.6 - Math.abs(x - 1) * 0.5), z, DRIFT);
}

/**
 * Command. The head: a giant stone head lying on its back, half sunk, its face to the roof: eye sockets, a nose ridge and a mouth, with a drift over the crown.
 */
function head(v) {
  const R = {x: 7, y: 9, z: 9}, surface = (x, z) => { const e = 1 - (x / R.x) ** 2 - (z / R.z) ** 2; return e > 0 ? Math.floor(R.y * Math.sqrt(e)) : -1; };
  for (let x = -R.x; x <= R.x; x++) for (let z = -R.z; z <= R.z; z++) { const top = surface(x, z); if (top >= 0) v.box(x, 0, z, x, top, z, WALL); }
  for (const sx of [-1, 1]) { const x = sx * 3, z = -3; v.box(x - 1, surface(x, z) - 2, z - 1, x, surface(x, z), z, null); }
  v.box(-1, surface(0, 1), 1, 0, surface(0, 1) + 2, 3, WALL); // the nose
  v.box(-3, surface(0, 5) - 1, 5, 3, surface(0, 5), 5, null); // the mouth
  v.box(-R.x - 1, 0, -2, -R.x - 1, 3, 2, DRIFT); v.box(R.x + 1, 0, -2, R.x + 1, 2, 2, DRIFT);
  for (let z = R.z + 1; z <= R.z + 8; z++) for (let x = -4; x <= 4; x++) v.box(x, 0, z, x, Math.floor(6 - (z - R.z) * 0.7 - Math.abs(x) * 0.5), z, DRIFT);
}

/** Pure function. The voxels of a kind of ruin (turned `rot` quarter turns about its middle), as columns: a map from packUV(x, z) to [y, key, y, key, ...]. `key` null is an air hole. */
function columnsOf(kind, chest, rot) {
  const v = voxels();
  ({gate: () => gate(v), tower: () => tower(v, chest), head: () => head(v)})[kind]();
  return columnsOfVoxels(v, rot);
}

const MEMO = new Map();
/**
 * Pure function (memoized). The columns of a ruin: `at(x, z)` is [y, key, y, key, ...] of the voxels standing at that offset from the ruin's middle, or undefined.
 *
 * @param {string} kind - one of RUIN_KINDS @param {boolean} chest @param {number} rot - quarter turns, 0 to 3
 * @returns {{at: (x: number, z: number) => (number|string|null)[]|undefined}}
 * @example ruinColumns("gate", false, 0).at(-5, 0)[1] // "dg_sand_brick" (the foot of the left pillar)
 * @example ruinColumns("head", false, 0).at(0, 0).length > 8 // true (the crown: many voxels in the column)
 */
export function ruinColumns(kind, chest, rot) {
  const key = `${kind}:${chest}:${rot}`;
  if (!MEMO.has(key)) MEMO.set(key, columnReader(columnsOf(kind, chest, rot)));
  return MEMO.get(key);
}
/** The farthest a ruin's voxels reach from its middle (blocks): the head's drift. */
export const RUIN_REACH = 18;
