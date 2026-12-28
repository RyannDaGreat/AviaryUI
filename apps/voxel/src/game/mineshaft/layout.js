/**
 * Mine Shaft Colony: the geometry of one site as pure functions of the surface level S (owner msg 295: "mine shafts are so horizontal, they should be more
 * vertical; carts that bring you up and down like a roller coaster; miner gnomes actually mining; who buys their mining stuff?").
 *
 * Local frame: (x, z) offsets from the middle of the shaft (+x east, +z south); y is absolute, S is the ground level of the camp's pad.
 *
 *   surface   headframe over the shaft (a tapering tower with a sheave at the top), a collar deck round the shaft, a smelter and its chimney to the west, a winch house
 *             and the man-lift tower to the east, the company store to the south, a bunkhouse to the north-west, an ore bin at the foot of the headframe.
 *   shaft     a square well 15 wide (SHAFT.half) with a timber lining, three levels of LEVELS.step blocks below the surface. A cart track spirals down the walls of it
 *             (the ride): a square spiral that gets one ring smaller every loop, with a station at each level. In the middle hangs the ore skip.
 *   levels    from the shaft a plank bridge crosses to the lining opening on the east side, a gallery goes east to a station hall with the man-lift at its east end,
 *             and from the hall two tunnels run north and south to working faces (ore veins). Real rails run from each face to an ore bin in the hall.
 */
import {hash3, rand01} from "../noise.js";

/** The shaft: half width of the open well, the lining ring, the outer ring of the collar deck. */
export const SHAFT = {half: 7, lining: 8, deck: 10};
/** Levels below the surface: how many, blocks between them, air height of a hall and a tunnel, blocks of sump under the lowest floor. */
export const LEVELS = {count: 3, step: 14, hall: 5, tunnel: 4, sump: 5};
/** The least ground level a site needs: the lowest floor, its sump and a floor of rock under it. */
export const MIN_GROUND = LEVELS.step * LEVELS.count + LEVELS.sump + 6;
/** The station hall of a level: east of the shaft, x range, half width (z), and where the two tunnels leave it (their middle x, half width). */
export const HALL = {x0: 11, x1: 22, half: 4, tunnelX: 17, tunnelHalf: 2};
/** The gallery between the shaft lining and the hall: half width. */
export const GALLERY_HALF = 1;
/** The lift: the frame origin x (the hall's east end), the cab's middle across (u) and the back row (v), see elevator/shaft.js. The frame turns so its front faces west. */
export const LIFT = {x: 22, rot: 3, cu: 0, vBack: 3};
/** Tunnel lengths (blocks from the hall's wall to the face): least and spread. */
export const TUNNEL = {least: 20, spread: 8};
/** The skip hangs in the middle of the shaft: half width of its cage. */
export const SKIP = {half: 1};
/** The headframe: leg height, how many blocks up per block the legs lean in, where it starts (the deck corner) and the apex platform half size. */
export const FRAME = {height: 24, corner: 9, apex: 3};
/** The sheave: wheel radius, the height of its centre above the apex platform, the guide posts' height over the platform (the cross beam on top), the wheel's centre offset from the shaft's middle (x). Its rope leaves down the middle of the shaft. */
export const SHEAVE = {r: 2, lift: 3.4, posts: 6, x: 2.5};
/** Salt of the layout hashes. */
const SALT = 9611;

/** Pure function. The floor y of level i (1 is the first below the surface). @example floorOf(80, 2) // 52 */
export const floorOf = (S, i) => S - LEVELS.step * i;

/**
 * Pure function. The cells [[x, z], ...] of the cart spiral, from the start on the east wall down through `loops` rings that shrink by one cell each loop, and the index of
 * the cell where each loop crosses z = 0 on the east side (the level stations). Cells are all different and each is the 4-neighbour of the next.
 *
 * @param {number} [half] - half width of the outer ring @param {number} [loops] - rings after the first partial one
 * @returns {{path: number[][], crossings: number[]}}
 * @example spiralPath(7, 3).path[0] // [7, 1]
 * @example spiralPath(7, 3).crossings.map(i => spiralPath(7, 3).path[i].join()) // ["6,0", "5,0", "4,0"]
 */
export function spiralPath(half = SHAFT.half, loops = LEVELS.count) {
  const path = [], crossings = [], add = (x, z) => path.push([x, z]);
  for (let z = 1; z <= half; z++) add(half, z);
  for (let j = 0; j < loops; j++) {
    const r = half - j, q = r - 1;
    for (let x = q; x >= -r; x--) add(x, r);
    for (let z = r - 1; z >= -r; z--) add(-r, z);
    for (let x = -r + 1; x <= q; x++) add(x, -r);
    for (let z = -q; z <= q; z++) { add(q, z); if (z === 0) crossings.push(path.length - 1); }
  }
  return {path, crossings};
}

/**
 * Pure function. The wanted rail heights and the fixed ones along the spiral: the surface at the start, each station at its level, flat run-ins before each station and a flat
 * stop after the last. Read by rails/route.js `planProfile`.
 *
 * @param {number} S - ground level
 * @param {number[]} crossings - station cell indices (spiralPath)
 * @param {number} length - number of cells in the track
 * @returns {{target: number[], fixed: Map<number, number>, flat: Set<number>, stations: number[]}}
 * @example spiralTarget(80, [50, 100, 150], 156).target[50] // 63
 * @example spiralTarget(80, [50, 100, 150], 156).fixed.get(0) // 81
 */
export function spiralTarget(S, crossings, length) {
  const ys = [S + 1, ...crossings.map((_, k) => floorOf(S, k + 1) + 1)], at = [0, ...crossings];
  const target = Array.from({length}, (_, i) => {
    const k = Math.max(0, at.findLastIndex(a => a <= i)), next = Math.min(k + 1, at.length - 1), span = at[next] - at[k] || 1;
    return ys[k] + (ys[next] - ys[k]) * Math.min(1, (i - at[k]) / span);
  });
  const fixed = new Map([[0, S + 1], ...crossings.map((c, k) => [c, ys[k + 1]])]), flat = new Set([0, 1, 2, length - 1]);
  for (const c of crossings) for (let d = -2; d <= 2; d++) if (c + d < length) { flat.add(c + d); fixed.set(c + d, fixed.get(c)); } // a flat run-in and run-out: the cart stops at the station and leaves from it
  return {target, fixed, flat, stations: crossings};
}

/**
 * Pure function. How long the tunnels of a level are, [north, south] blocks from the hall wall to the face.
 *
 * @param {number} seed @param {number} cx @param {number} cz @param {number} level
 * @example TUNNEL.least <= tunnelLengths(1, 0, 0, 1)[0] // true
 */
export const tunnelLengths = (seed, cx, cz, level) => [0, 1].map(k => TUNNEL.least + Math.floor(rand01(hash3(seed + SALT, cx + level * 31 + k, cz, level * 7 + k)) * (TUNNEL.spread + 1)));

/**
 * Pure function. The tunnel of a level in world coordinates: its x range, the z of the hall wall it leaves from, the direction (-1 north, 1 south), the last air cell and the face.
 *
 * @param {number} cx @param {number} cz @param {number} len - tunnel length @param {number} dir
 * @returns {{x0: number, x1: number, xm: number, zWall: number, zEnd: number, zFace: number, dir: number}}
 * @example tunnelOf(0, 0, 20, -1) // {x0: 15, x1: 19, xm: 17, zWall: -5, zEnd: -24, zFace: -25, dir: -1}
 */
export const tunnelOf = (cx, cz, len, dir) => ({x0: cx + HALL.tunnelX - HALL.tunnelHalf, x1: cx + HALL.tunnelX + HALL.tunnelHalf, xm: cx + HALL.tunnelX, zWall: cz + dir * (HALL.half + 1), zEnd: cz + dir * (HALL.half + len), zFace: cz + dir * (HALL.half + len + 1), dir});


/**
 * Pure function. The digging order at a face: depth by depth (the miner steps into the cells it has dug), across the five columns, then up the three rows of each. Each
 * step is the cell the miner stands in and the cell it digs. The cells are the vein the generator fills (draw.js), three blocks deep, five across and three high,
 * beginning one block behind the last air cell.
 *
 * @param {{xm: number, zEnd: number, dir: number}} t - a tunnel (tunnelOf) @param {number} F - floor y of the tunnel
 * @returns {Array<{stand: number[], target: number[]}>} stand [x, z] (a cell), target [x, y, z]
 * @example digPlan({xm: 17, zEnd: -24, dir: -1}, 40).length // 45
 * @example digPlan({xm: 17, zEnd: -24, dir: -1}, 40)[0] // {stand: [15, -24], target: [15, 41, -25]}
 * @example digPlan({xm: 17, zEnd: -24, dir: -1}, 40)[15].stand // [15, -25] (the second depth: it stands where the first was dug)
 */
export function digPlan(t, F) {
  const out = [];
  for (let d = 1; d <= VEIN.depth; d++) for (let s = -VEIN.half; s <= VEIN.half; s++) for (let h = 1; h <= VEIN.high; h++) out.push({stand: [t.xm + s, t.zEnd + t.dir * (d - 1)], target: [t.xm + s, F + h, t.zEnd + t.dir * d]});
  return out;
}
/** The vein at a face: blocks deep, half the width, rows high. */
export const VEIN = {depth: 3, half: 2, high: 3};

/** Pure function. The cell centre of a block cell as [x, z] (blocks are drawn from their corner). @example centre(3, -2) // [3.5, -1.5] */
export const centre = (x, z) => [x + 0.5, z + 0.5];

/** Pure function. The yaw that faces from (ax, az) toward (bx, bz) (yaw 0 faces -z). @example yawToward(0, 0, 0, -5) // 0 @example yawToward(0, 0, 5, 0) // -1.5707963267948966 */
export const yawToward = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));

/** The surface buildings as offset rectangles [x0, z0, x1, z1] from the middle of the shaft (footprints including the walls). */
export const CAMP = {smelter: [-27, -5, -16, 5], store: [-7, 15, 7, 24], bunk: [-27, -22, -16, -12], winch: [13, -14, 19, -8], bin: [-13, -2, -11, 2], scales: [5, 11, 6, 12]};
/** The doors of the buildings as offset rectangles [x0, z0, x1, z1] in their walls (two high). */
export const DOORS = {smelter: [-16, 0, -16, 1], store: [-1, 15, 1, 15], bunk: [-22, -12, -21, -12], winch: [15, -8, 16, -8]};

/**
 * Pure function. Where the colony's people stand and walk, in world cell centres. A miner walks from its stand along the row it digs in to the middle of the tunnel (`mid` is the
 * tunnel's middle at the hall's middle row), then west through the hall and gallery and over the bridge to the `dock` (every leg runs straight and the generator keeps it clear:
 * tests/mineshaft.mjs walks them); surface routes join the camp's doors.
 * A route is a list of [x, z]; a spot is [x, z, yaw] (the yaw a worker faces while working there).
 *
 * @param {number} cx @param {number} cz @param {number[]} lens - the north tunnel length of each level
 * @example colonyPoints(0, 0, [20, 20, 20]).levels[0].dock // [3.5, 0.5, 1.5707963267948966]
 * @example colonyPoints(0, 0, [20, 20, 20]).levels[0].mid // [17.5, 0.5]
 * @example colonyPoints(0, 0, [20, 20, 20]).surface.counter[0] // -0.5
 */
export function colonyPoints(cx, cz, lens) {
  const at = (x, z) => centre(cx + x, cz + z), spot = (x, z, toX, toZ) => [...at(x, z), yawToward(x, z, toX, toZ)];
  const levels = lens.map(len => {
    const t = tunnelOf(cx, cz, len, -1), dock = centre(cx + 3, cz);
    return {mid: centre(t.xm, cz), dock: [...dock, yawToward(3, 0, 2, 0)], tunnel: t};
  });
  const surface = {
    counter: spot(-1, 19, -1, 18), customer: spot(-1, 17, -1, 18), forge: spot(-20, -3, -20, -4), hopper: spot(-19, -1, -20, -1), shelf: spot(-24, 2, -24, 3), binStand: spot(-12, 3, -12, 2),
    winch: spot(16, -10, 16, -12), scales: spot(5, 10, 5, 11), foremanStart: spot(-10, 13, 10, 13), payRoute: [at(-1, 13), at(-1, 17)], bunk: spot(-20, -17, -20, -18),
    oreRoute: [at(-12, 3), at(-15, 3), at(-15, 0), at(-19, 0), at(-19, -1)],
    ingotRoute: [at(-24, 2), at(-18, 1), at(-15, 1), at(-15, 10), at(4, 10)],
    patrol: [at(-10, 13), at(10, 13), at(10, -13), at(-10, -13)],
  };
  return {levels, surface};
}
