/**
 * Layout of the Yellow Rooms (the endless backrooms-style level): pure functions of (seed, x, z) that say where the walls, lights and damp
 * patches are, and which set piece owns a piece cell. Nothing here touches blocks; gen.js turns the answers into a column.
 *
 * The main storey is low rooms: carpet at y FLOOR, open air y FLOOR + 1 .. CEIL - 1 (three blocks: the player is 1.8 high), ceiling
 * tiles and light panels at y CEIL, filler rock above up to FILL_TOP. A district may also have a storey above and one below, STOREY (stack.js) blocks
 * apart, with stair towers, an atrium, pits and more between them (stack.js plans them, features.js draws them). Districts of DISTRICT x DISTRICT blocks each have their own wall grid
 * (rooms, pillared halls, narrow mazes, parallel corridors), so the same rule never runs for long. Set pieces own whole piece cells of PIECE x
 * PIECE blocks; both sizes are multiples of the 16-block column, so a column lies in exactly one district and one piece cell, and the
 * generator asks once per column.
 */
import {hash3, rand01} from "../noise.js";

/** Carpet top, ceiling row, top of the filler rock (y). Three open rows between carpet and ceiling: low enough to press down on you. */
export const FLOOR = 40, CEIL = 44, FILL_TOP = 100;
/** District and piece cell sizes in blocks (multiples of the 16-block column: see the top of the file). */
export const DISTRICT = 64, PIECE = 64;
/** Blocks kept free between a piece's rectangle and its cell's edge, and the ring around a piece where the base layout puts no walls (so every piece can be walked into). */
export const PIECE_MARGIN = 4, PIECE_RING = 2;

/** Salts that keep the hashes of the different questions apart. */
const SALT = {district: 7101, segX: 7102, segZ: 7103, doorX: 7104, doorZ: 7105, light: 7106, piece: 7107, damp: 7108, decor: 7109, offset: 7110};

/**
 * Wall grids of the district kinds: grid size R (blocks between wall lines), share of grid edges that carry a wall, door width, light
 * spacing L, ceiling height above the carpet, and the weight of the kind (how often a district is that kind).
 * rooms: the classic yellow rooms; halls: wide rooms where only the posts stand; maze: tight one-block passages; lanes: long parallel corridors.
 */
export const DISTRICTS = {
  rooms: {R: [6, 7, 8, 9], wall: 0.62, door: [1, 3], L: 5, weight: 52},
  halls: {R: [8, 10], wall: 0.12, door: [3, 5], L: 6, weight: 16},
  maze: {R: [3, 4], wall: 0.78, door: [1, 1], L: 4, weight: 16},
  lanes: {R: [4, 5], wall: 0, door: [2, 3], L: 5, weight: 16, lanes: true},
};
const KIND_LIST = Object.entries(DISTRICTS), KIND_TOTAL = KIND_LIST.reduce((s, [, k]) => s + k.weight, 0);
/** Lane districts: share of grid edges along the lanes that are wall, share of cross edges that are wall, and share of lane wall segments with no doorway. */
const LANE_WALL = 0.96, LANE_CROSS = 0.06, LANE_SOLID = 0.7;
/** Share of light panels that are dead (dark grey) and dim (a weak buzzing tube). */
export const DEAD_LIGHT = 0.07, DIM_LIGHT = 0.06;
/** Damp carpet: size of the damp blob grid (blocks), share of grid nodes that are wet, and the blob radius in blocks. */
const DAMP_GRID = 11, DAMP_SHARE = 0.22, DAMP_RADIUS = 3.2;

/** Pure function. Non-negative remainder. @example mod(-1, 5) // 4 @example mod(7, 5) // 2 */
export const mod = (a, n) => ((a % n) + n) % n;

/** Pure function. A hash of (seed, a, b, salt) in [0, 1). @example h01(1, 2, 3, 4) === h01(1, 2, 3, 4) // true */
export const h01 = (seed, a, b, salt) => rand01(hash3(seed ^ salt, a, salt, b));

/**
 * Pure function. The district that holds (x, z): its kind, wall grid and the grid's offset (so wall lines of neighbouring districts do not line up).
 *
 * @param {number} seed - integer seed
 * @param {number} x @param {number} z
 * @returns {{kind: string, ix: number, iz: number, R: number, ox: number, oz: number, wall: number, door: number[], L: number, lanes: boolean, axis: number}}
 * @example districtAt(5, 10, 10).ix // 0
 * @example districtAt(5, -1, 10).ix // -1
 * @example Object.keys(DISTRICTS).includes(districtAt(5, 10, 10).kind) // true
 */
export function districtAt(seed, x, z) {
  const ix = Math.floor(x / DISTRICT), iz = Math.floor(z / DISTRICT);
  let pick = h01(seed, ix, iz, SALT.district) * KIND_TOTAL, kind = KIND_LIST[0];
  for (const k of KIND_LIST) { if (pick < k[1].weight) { kind = k; break; } pick -= k[1].weight; }
  const [name, k] = kind, R = k.R[Math.floor(h01(seed, ix, iz, SALT.offset) * k.R.length)];
  const ox = Math.floor(h01(seed, ix, iz, SALT.offset + 1) * R), oz = Math.floor(h01(seed, ix, iz, SALT.offset + 2) * R);
  return {kind: name, ix, iz, R, ox, oz, wall: k.wall, door: k.door, L: k.L, lanes: !!k.lanes, axis: h01(seed, ix, iz, SALT.offset + 3) < 0.5 ? 0 : 1};
}

/**
 * Pure function. Whether the grid edge (a wall segment between two posts) at grid cell (gx, gz) carries a wall at position t (1 .. R - 1
 * along it), leaving its doorway open. `along` is the direction the wall runs: 0 along x, 1 along z. Lane districts keep long walls along
 * their axis (most without a doorway) and open almost every cross wall.
 *
 * @returns {boolean} true when the cell is wall
 * @example segmentWall(1, {R: 6, wall: 0, door: [1, 1], lanes: false}, 0, 0, 0, 3) // false (no walls in this district)
 * @example segmentWall(1, {R: 6, wall: 1, door: [6, 6], lanes: false}, 0, 0, 0, 3) // true (a door too wide to fit is clipped to the posts)
 */
export function segmentWall(seed, d, along, gx, gz, t) {
  const salt = along === 0 ? SALT.segX : SALT.segZ, laneWall = d.lanes && along === d.axis;
  const share = d.lanes ? (laneWall ? LANE_WALL : LANE_CROSS) : d.wall;
  if (h01(seed, gx, gz, salt) >= share) return false;
  if (laneWall && h01(seed, gx, gz, salt + 29) < LANE_SOLID) return true;
  const w = Math.min(d.R - 1, d.door[0] + Math.floor(h01(seed, gx, gz, salt + 17) * (d.door[1] - d.door[0] + 1)));
  if (w >= d.R - 1) return true;
  const start = 1 + Math.floor(h01(seed, gx, gz, along === 0 ? SALT.doorX : SALT.doorZ) * (d.R - w));
  return !(t >= start && t < start + w);
}

/**
 * Pure function. Whether the base layout puts a full-height wall at (x, z) in district d: posts on every grid node, and the wall segments
 * between them (segmentWall).
 *
 * @param {number} seed @param {object} d - districtAt(...) @param {number} x @param {number} z
 * @returns {boolean}
 * @example wallAt(3, {R: 6, ox: 0, oz: 0, wall: 1, door: [2, 2], lanes: false}, 0, 0) // true (a post)
 * @example wallAt(3, {R: 6, ox: 0, oz: 0, wall: 0, door: [2, 2], lanes: false}, 3, 3) // false (inside a room)
 */
export function wallAt(seed, d, x, z) {
  const u = x - d.ox, v = z - d.oz, lx = mod(u, d.R), lz = mod(v, d.R);
  if (lx !== 0 && lz !== 0) return false;
  if (lx === 0 && lz === 0) return true;
  const gx = Math.floor(u / d.R), gz = Math.floor(v / d.R);
  return lx === 0 ? segmentWall(seed, d, 1, gx, gz, lz) : segmentWall(seed, d, 0, gx, gz, lx);
}

/**
 * Pure function. The ceiling light at (x, z): 0 none, 1 lit panel, 2 dim, 3 dead. Panels are two cells long (a tube fitting) on a grid of
 * spacing L, offset per district.
 *
 * @example [0, 1, 2, 3].includes(lightAt(4, {L: 5, ox: 0, oz: 0}, 0, 0)) // true
 * @example lightAt(4, {L: 5, ox: 0, oz: 0}, 3, 3) // 0
 */
export function lightAt(seed, d, x, z) {
  const lx = mod(x - d.ox, d.L), lz = mod(z - d.oz, d.L);
  if (lz !== 0 || lx > 1) return 0;
  const gx = Math.floor((x - d.ox) / d.L), gz = Math.floor((z - d.oz) / d.L), r = h01(seed, gx, gz, SALT.light);
  return r < DEAD_LIGHT ? 3 : r < DEAD_LIGHT + DIM_LIGHT ? 2 : 1;
}

/**
 * Pure function. Whether the carpet at (x, z) is damp: blobs of radius DAMP_RADIUS round a share of the nodes of a coarse grid.
 *
 * @example typeof dampAt(1, 0, 0) // "boolean"
 */
export function dampAt(seed, x, z) {
  const gx = Math.round(x / DAMP_GRID), gz = Math.round(z / DAMP_GRID);
  for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    if (h01(seed, i, j, SALT.damp) >= DAMP_SHARE) continue;
    const cx = i * DAMP_GRID + (h01(seed, i, j, SALT.damp + 1) - 0.5) * 6, cz = j * DAMP_GRID + (h01(seed, i, j, SALT.damp + 2) - 0.5) * 6;
    const r = DAMP_RADIUS * (0.6 + h01(seed, i, j, SALT.damp + 3));
    if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) return true;
  }
  return false;
}

/** Pure function. A per-cell hash in [0, 1) for scattering small things (outlets, vents, stains). @example decorHash(1, 2, 3, 0) >= 0 // true */
export const decorHash = (seed, x, z, k) => h01(seed, x, z, SALT.decor + k);

/**
 * Pure function. The piece cell that holds (x, z) and the rectangle a piece of size (w, d) takes in it, centred with a little jitter, kept
 * PIECE_MARGIN from the cell's edges. Sizes larger than the cell allows are cut to fit.
 *
 * @param {number} seed @param {number} pi @param {number} pj - piece cell
 * @param {number} w @param {number} d - wanted size in blocks
 * @returns {number[]} [x0, z0, x1, z1] inclusive
 * @example pieceRect(1, 0, 0, 20, 10)[2] - pieceRect(1, 0, 0, 20, 10)[0] // 19
 * @example pieceRect(1, 0, 0, 200, 10)[2] - pieceRect(1, 0, 0, 200, 10)[0] // 55
 */
export function pieceRect(seed, pi, pj, w, d) {
  const room = PIECE - 2 * PIECE_MARGIN, W = Math.min(w, room), D = Math.min(d, room);
  const jx = Math.floor(h01(seed, pi, pj, SALT.piece + 5) * (room - W + 1)), jz = Math.floor(h01(seed, pi, pj, SALT.piece + 6) * (room - D + 1));
  const x0 = pi * PIECE + PIECE_MARGIN + jx, z0 = pj * PIECE + PIECE_MARGIN + jz;
  return [x0, z0, x0 + W - 1, z0 + D - 1];
}

/** Pure function. A hash in [0, 1) of a piece cell for the choice of piece. @example pieceHash(1, 0, 0, 0) === pieceHash(1, 0, 0, 0) // true */
export const pieceHash = (seed, pi, pj, k) => h01(seed, pi, pj, SALT.piece + k);
