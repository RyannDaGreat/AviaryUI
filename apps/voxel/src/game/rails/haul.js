/**
 * Hauls (owner msg 282: "the rails we do have should always be functional and go to useful places"): the pieces of a working mine that every generator
 * shares. A haul is a route of real rail blocks (route.js, laid by lay.js) that starts at a WORKING FACE (a vein of ore in the rock, where a gnome miner swings a
 * pick) and ends at a BIN (a station with an ore bin beside it, or the bottom of a shaft). A cart prop (finds/propkinds.js `cart`) rides it: it is loaded at the face,
 * rolls to the bin, tips, and comes back. The rule the coherence checker holds every rail to (tests/coherence/railruns.mjs): no network shorter than MIN_RUN,
 * and no end that does not go to a face, a bin or station, a shaft or the surface.
 */
import {ID, blocks} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {DX, DZ} from "./pieces.js";
import {dirTo} from "./route.js";

/** The vein at a face: how far into the rock (blocks past the last rail cell) and how wide (blocks each side of the rail) it reaches, how high above the rail, and the share of those cells that are ore. */
export const VEIN = {depth: 2, half: 2, high: 3, share: 0.65};
/** Ores of a vein, the most common first (one is chosen for the vein; the others stud it). */
const ORES = ["coal_ore", "iron_ore", "copper_ore", "coal_ore", "sunstone_ore"];
/** The bin: cells along the track it spans, and its wall height. */
export const BIN = {length: 3, wall: 2};
/** Ore studs in the wall along the last WALL_CELLS cells before a face: share of the cells at 2 blocks from the rail that are ore, and how many cells it runs. */
const WALL = {share: 0.3, cells: 8};
/** Cart speed (blocks per second), seconds loading at the face and tipping at the bin. */
export const HAUL_TIMING = {rate: 3.2, load: 7, tip: 3};
/** Hash salt. */
const SALT = 8282;

/**
 * Pure function. The cell centres a route's rails stand on, as [x, y, z] (y is the rail block's y; x and z the block centres).
 *
 * @example railCells({path: [[4, 7], [5, 7]], heights: [20, 21]}) // [[4.5, 20, 7.5], [5.5, 21, 7.5]]
 */
export const railCells = route => route.path.map(([x, z], i) => [x + 0.5, route.heights[i], z + 0.5]);

/**
 * Pure function. The cells of a haul that starts out along a branch and returns along the main line: the branch reversed (face first), then the main line from the junction on to its end.
 *
 * @param {number[][]} branch - cells of the branch, its first cell the junction (a cell of `main`)
 * @param {number[][]} main - cells of the main line, its last cell the bin
 * @param {number} at - index in `main` of the junction
 * @example joinHaul([[1, 0, 0], [1, 0, 1]], [[0, 0, 0], [1, 0, 0], [2, 0, 0]], 1) // [[1, 0, 1], [1, 0, 0], [2, 0, 0]]
 */
export const joinHaul = (branch, main, at) => [...branch].reverse().concat(main.slice(at + 1));

/**
 * Pure function. The prop record for a haul: the rail cells from the face to the bin, the timing, and the miner's spot (beside the last rail cell at the face, facing the rock).
 *
 * @param {number[][]} cells - [x, y, z] from the face to the bin (railCells)
 * @returns {{path: number[][], rate: number, load: number, tip: number, miner: {x: number, z: number, yaw: number}}}
 * @example haulProp([[0.5, 9, 0.5], [1.5, 9, 0.5]]).miner // {x: 0.5, z: 1.5, yaw: 1.5707963267948966}
 */
export function haulProp(cells) {
  const [a, b] = cells, dx = Math.sign(a[0] - b[0]), dz = Math.sign(a[2] - b[2]), sx = dz ? 1 : 0, sz = dx ? 1 : 0; // forward is into the rock; one block across the rail from the face cell
  return {path: cells, ...HAUL_TIMING, miner: {x: a[0] + sx, z: a[2] + sz, yaw: Math.atan2(-dx, -dz)}};
}

/**
 * Command. A working face: a wall of rock with a vein of ore in it past the last rail cell of a route (a gap behind the end, a cave or a lake, is walled up first).
 *
 * @param {object} b - column builder (structures/kit.js) @param {number[]} cell - [x, z] of the last rail cell @param {number} dir - direction the rail points toward the face
 * @param {number} y - rail block y @param {number} seed - number that picks the ore
 */
export function oreFace(b, [x, z], dir, y, seed) {
  const [fx, fz] = [DX[dir], DZ[dir]], [sx, sz] = [-fz, fx], main = ORES[Math.floor(rand01(hash3(seed, x, z, SALT)) * ORES.length)];
  for (let d = 1; d <= VEIN.depth; d++) for (let s = -VEIN.half; s <= VEIN.half; s++) for (let h = 0; h < VEIN.high; h++) {
    const wx = x + fx * d + sx * s, wy = y + h, wz = z + fz * d + sz * s, r = rand01(hash3(seed + h, wx, wz, SALT + 1));
    if (!b.inside(wx, wz)) continue;
    if (!blocks[b.get(wx, wy, wz)]?.solid) b.set(wx, wy, wz, ID.stone); // a natural cave or lake behind the end would leave the rail at an open end: the face is a wall
    if (r < VEIN.share) b.set(wx, wy, wz, ID[r < VEIN.share * 0.25 ? ORES[Math.floor(r * 40) % ORES.length] : main]);
  }
}

/**
 * Command. An ore bin beside the end of a route: a plank trough along the last cells with a heap of ore in it, on the side away from the route's last turn.
 *
 * @param {object} b - column builder @param {{path: number[][], heights: number[]}} route - the route whose last cell is the bin station @param {number} side - 1 or -1: which side of the track
 */
export function oreBin(b, route, side = 1) {
  const n = route.path.length, ends = [n - BIN.length, n - 1];
  for (let i = ends[0]; i <= ends[1]; i++) {
    const [x, z] = route.path[i], y = route.heights[i], d = dirTo(route.path[i - 1], route.path[i]), bx = x - DZ[d] * side, bz = z + DX[d] * side, end = i === ends[0] || i === ends[1];
    if (!b.inside(bx, bz)) continue;
    b.fill(bx, y, bz, bx, y + BIN.wall - 1, bz, end ? ID.oak_planks : 0);
    if (!end) { b.set(bx, y, bz, ID.coal_ore); b.set(bx, y + 1, bz, i % 2 ? ID.iron_ore : ID.coal_ore); }
  }
}

/**
 * Command. Ore in the walls on both sides of the last cells of a route before its face, so the line seems to follow the vein to the face. Only solid rock is replaced.
 *
 * @param {object} b - column builder @param {number[][]} cells - [x, z] cells of the route ending at the face (the face last) @param {number} y - rail block y @param {number} seed
 * @param {number} [side] - blocks from the rail to the wall (2 for a cut three wide, 3 for a gallery five wide)
 */
export function oreWall(b, cells, y, seed, side = 2) {
  const near = cells.slice(-WALL.cells), main = ORES[Math.floor(rand01(hash3(seed, near[0][0], near[0][1], SALT + 2)) * ORES.length)];
  near.forEach(([x, z], i) => {
    if (!i) return;
    const [px, pz] = near[i - 1], [dx, dz] = [Math.sign(x - px), Math.sign(z - pz)];
    for (const s of [-side, side]) for (let h = 0; h < 3; h++) {
      const wx = x - dz * s, wz = z + dx * s, wy = y + h;
      if (rand01(hash3(seed + h, wx, wz, SALT + 3)) < WALL.share && b.inside(wx, wz) && blocks[b.get(wx, wy, wz)]?.solid) b.set(wx, wy, wz, ID[main]);
    }
  });
}
