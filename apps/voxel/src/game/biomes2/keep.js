/**
 * Vesper Keep: a dark fortress on the surface with three dungeon floors below it. A pure function of (seed, cell), like every structure.
 *
 * All offsets are relative to the keep's middle (dx, dz; +dz is the gate side) and all heights relative to the ground level L.
 * Surface: a levelled plateau, a curtain wall with four hollow corner towers and a gate, a paved courtyard and the great keep
 * (a high hall, an upper floor, battlements) with an open stairwell down into the dungeons.
 * Floors below (each a list of rooms, shelled in keep brick, then carved):
 *   B1 "the halls" (floor L-10): a cross of long halls with chained lanterns and spike plates, a rotunda, a guardroom (brass key chest,
 *      armoured guards), a library behind a brass lock (tome shelves, living pages), and a dead end with a chest and its mimic.
 *   B2 "the cells" (floor L-22): reached through a second brass lock; a corridor with prison cells behind cage bars, ghosts, a warden's room
 *      with the jailer who carries the regent key.
 *   B3 "the throne of the Lampless" (floor L-36): reached through the regent lock; the boss hall with the seal under Vesper, and a treasury
 *      with chests and mimics.
 * Keys: guardroom chest -> library lock; library chest -> cell block lock; jailer -> regent lock. Locks are unbreakable but the rock around
 * them is not: digging round is allowed (nothing here forbids it).
 *
 * SEMANTIC BINDING: keep-geometry (see agents/.scratchpad/voxel2/changes2.md: the stair runs, locks and rooms share these numbers)
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {levelTerrain, stairId, ladderId} from "../structures/kit.js";

/** Floor block levels of the three dungeon floors and the room heights above them (air blocks). */
const FLOOR = {b1: -10, b2: -22, b3: -36}, HEIGHT = {b1: 6, b2: 7, b3: 10};
/** Surface sizes: curtain wall ring, tower half width and centre, great keep half width, plateau and blend. */
const WALL = {lo: 27, hi: 29, height: 9}, TOWER = {at: 28, half: 4, height: 18, floor: 9}, KEEP = {half: 11, inner: 9, hall: 9, upper: 17, floorAt: 10};
const PLATEAU = 34, BLEND = 6, CLEAR_ABOVE = 40;
/** Rectangle of the whole plan relative to the middle: [west, north, east, south] blocks. */
const EXTENT = [42, 42, 42, 64];
/** Lowest ground a keep may stand on (so the deepest floor stays above y 4), and the allowed height spread under the footprint. */
export const KEEP_MIN_GROUND = 46, KEEP_SPREAD = 9;
const SALT = 7600;

/** Pure function. The six stair directions: heading of the run [dx, dz] and the facing a stair needs to climb back toward its start. */
const RUN = {n: {step: [0, -1], face: 2}, s: {step: [0, 1], face: 0}, e: {step: [1, 0], face: 3}, w: {step: [-1, 0], face: 1}};

/**
 * Query. Plans a keep.
 *
 * @param {object} gen - terrain generator
 * @param {number} cx @param {number} cz - the middle
 * @param {number} L - ground level over the plateau
 * @returns {{kind: string, rect: number[], parts: object[]}}
 */
export function planKeep(gen, cx, cz, L) {
  const rect = [cx - EXTENT[0], cz - EXTENT[1], cx + EXTENT[2], cz + EXTENT[3]];
  const h = (x, y, z, s) => rand01(hash3(gen.seed + SALT + s, x, y, z));
  const kit = {cx, cz, L, h};
  const parts = [
    {rect, draw: b => levelTerrain(b, (x, z, g) => {
      const m = Math.max(Math.abs(x - cx), Math.abs(z - cz));
      if (m <= PLATEAU) return L;
      if (m >= PLATEAU + BLEND) return null;
      const t = (m - PLATEAU) / BLEND;
      return Math.round(L + (g - L) * t * t * (3 - 2 * t));
    }, CLEAR_ABOVE)},
    {rect, draw: b => drawDungeon(b, kit)},
    {rect, draw: b => drawStairs(b, kit)},
    {rect, draw: b => drawSurface(b, kit)},
    {rect, draw: b => drawFurnishings(b, kit)},
  ];
  return {kind: "keep", rect, centre: [cx, cz], parts};
}

/** Command-style helpers bound to a keep: world writes at keep-relative offsets. */
function writer(b, kit) {
  const {cx, cz, L} = kit;
  return {
    set: (dx, y, dz, id) => b.set(cx + dx, L + y, cz + dz, id),
    box: (dx0, y0, dz0, dx1, y1, dz1, id, only) => b.fill(cx + dx0, L + y0, cz + dz0, cx + dx1, L + y1, cz + dz1, id, only),
    spawn: (kind, dx, y, dz) => b.spawn(kind, cx + dx, L + y, cz + dz),
    cells: (x0, z0, x1, z1, fn) => {
      for (let z = Math.max(b.z0, cz + z0); z <= Math.min(b.z1, cz + z1); z++) for (let x = Math.max(b.x0, cx + x0); x <= Math.min(b.x1, cx + x1); x++) fn(x - cx, z - cz, x, z);
    },
  };
}

/** Pure function. The wall block of a cell: keep brick, with trim on one cell in fifteen. @example wallBlock(0.99) === ID.keep_trim // true */
const wallBlock = r => r > 0.93 ? ID.keep_trim : ID.keep_brick;

/** Pure function. The floor block of a dungeon cell: a checker of tile and brick. @example floorBlock(0, 0) === ID.keep_tile // true */
const floorBlock = (dx, dz) => (dx + dz) & 1 ? ID.keep_brick : ID.keep_tile;

/* ---------------------------------------------------------------- dungeon rooms ---------------------------------------------------------------- */

/** A room: inclusive local ranges, the floor block level (y of its floor), the number of air blocks above it, and an optional round shape. */
const room = (x0, x1, z0, z1, f, h, round = 0) => ({x0, x1, z0, z1, f, h, round});

/** Pure function. The rooms of the three dungeon floors. */
const ROOMS = [
  // B1: the halls
  room(-20, 20, -3, 3, FLOOR.b1, HEIGHT.b1), room(-3, 3, -20, 20, FLOOR.b1, HEIGHT.b1), room(-9, 9, -9, 9, FLOOR.b1, HEIGHT.b1, 9),
  room(-36, -22, -6, 6, FLOOR.b1, HEIGHT.b1), room(-21, -21, -1, 1, FLOOR.b1, HEIGHT.b1),          // guardroom and its open arch
  room(22, 36, -7, 7, FLOOR.b1, HEIGHT.b1), room(21, 21, -1, 1, FLOOR.b1, HEIGHT.b1),               // library and its lock plane
  room(-1, 1, -22, -21, FLOOR.b1, HEIGHT.b1),                                                          // lock plane and landing of the stair down
  // B2: the cells
  room(-2, 2, -37, 10, FLOOR.b2, HEIGHT.b2), room(-7, 7, 11, 17, FLOOR.b2, HEIGHT.b2), room(-1, 1, 18, 19, FLOOR.b2, HEIGHT.b2),
  ...[-1, 1].flatMap(side => [0, 1, 2, 3, 4, 5].map(k => room(side > 0 ? 3 : -8, side > 0 ? 8 : -3, -30 + k * 8 - 2, -30 + k * 8 + 2, FLOOR.b2, HEIGHT.b2))),
  // B3: the throne hall and the treasury
  room(-12, 12, 34, 56, FLOOR.b3, HEIGHT.b3), room(13, 24, 40, 50, FLOOR.b3, 6), room(13, 13, 44, 46, FLOOR.b3, 5),
];

/** Pure function. Whether a local cell is inside a room's shape. @example inRoom(room(0, 4, 0, 4, 0, 3), 2, 2) // true */
const inRoom = (r, dx, dz) => dx >= r.x0 && dx <= r.x1 && dz >= r.z0 && dz <= r.z1 && (!r.round || dx * dx + dz * dz <= r.round * r.round);

/** Command. Shells every room in brick (floor, walls, ceiling), then carves the air, so neighbouring rooms join without a wall between. */
function drawDungeon(b, kit) {
  const w = writer(b, kit);
  for (const r of ROOMS) {
    w.cells(r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1 + 1, (dx, dz, x, z) => {
      if (r.round && dx * dx + dz * dz > (r.round + 1) * (r.round + 1)) return;
      const rr = kit.h(x, r.f, z, 1);
      for (let y = r.f; y <= r.f + r.h + 1; y++) {
        const edge = !inRoom(r, dx, dz) || y === r.f || y === r.f + r.h + 1;
        if (edge) b.set(x, kit.L + y, z, y === r.f ? floorBlock(dx, dz) : wallBlock(rr));
      }
    });
  }
  for (const r of ROOMS) w.cells(r.x0, r.z0, r.x1, r.z1, (dx, dz, x, z) => {
    if (inRoom(r, dx, dz)) b.fill(x, kit.L + r.f + 1, z, x, kit.L + r.f + r.h, z, 0);
  });
}

/* ---------------------------------------------------------------- stairs ---------------------------------------------------------------- */

/**
 * Command. A descending run of stair blocks: `n` steps of a `width` wide staircase from the floor block level `topY` heading `dir`,
 * with four blocks of headroom carved over each step. The upper floor ends at the step before the first; the lower floor block level is topY - n.
 *
 * @param {number} u0 @param {number} v0 - local cell of the first step's middle (u across, v along the run when heading n/s; swapped for e/w)
 */
function stairRun(w, {dx, dz, dir, n, width, topY}) {
  const {step, face} = RUN[dir], across = step[0] ? [0, 1] : [1, 0], half = (width - 1) / 2;
  for (let i = 0; i < n; i++) for (let k = -half; k <= half; k++) {
    const x = dx + step[0] * i + across[0] * k, z = dz + step[1] * i + across[1] * k, y = topY - i;
    w.box(x, y + 1, z, x, y + 4, z, 0);
    w.set(x, y, z, stairId("deep_brick", face));
  }
}

/** Command. The three descents: the keep's great hall to B1, B1 to B2 (north end of the long hall), B2 to B3 (south of the warden's room). */
function drawStairs(b, kit) {
  const w = writer(b, kit);
  stairRun(w, {dx: 0, dz: -4, dir: "n", n: 10, width: 3, topY: 0});
  stairRun(w, {dx: 0, dz: -23, dir: "n", n: 12, width: 3, topY: FLOOR.b1});
  stairRun(w, {dx: 0, dz: 20, dir: "s", n: 14, width: 3, topY: FLOOR.b2});
}

/* ---------------------------------------------------------------- surface ---------------------------------------------------------------- */

/** Command. Curtain wall, towers, courtyard paving and the great keep. */
function drawSurface(b, kit) {
  const {cx, cz, L, h} = kit, w = writer(b, kit);
  // courtyard paving and the curtain wall
  w.cells(-WALL.hi, -WALL.hi, WALL.hi, WALL.hi, (dx, dz, x, z) => {
    const m = Math.max(Math.abs(dx), Math.abs(dz)), g = b.groundAt(x, z), r = h(x, L, z, 2);
    if (m < WALL.lo) { if (m > KEEP.half + 1) b.set(x, g, z, r < 0.82 ? ID.keep_tile : ID.keep_brick); return; }
    const gate = dz >= WALL.lo && Math.abs(dx) <= 2;
    for (let y = 1; y <= WALL.height; y++) b.set(x, L + y, z, gate && y <= 7 ? 0 : y === WALL.height ? ID.keep_trim : wallBlock(h(x, y, z, 3)));
    if (!gate && (dx + dz) % 2 === 0) b.set(x, L + WALL.height + 1, z, ID.keep_brick);
    if (gate) b.set(x, L + 8, z, ID.keep_trim);
  });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) drawTower(b, kit, w, sx * TOWER.at, sz * TOWER.at, sz);
  drawGreatKeep(b, kit, w);
}

/** Command. One hollow corner tower: walls, two floors, a ladder up, battlements, a door toward the courtyard. */
function drawTower(b, kit, w, tx, tz, sz) {
  const {half} = TOWER;
  w.cells(tx - half, tz - half, tx + half, tz + half, (dx, dz, x, z) => {
    const ux = dx - tx, uz = dz - tz, m = Math.max(Math.abs(ux), Math.abs(uz)), wall = m >= half - 1;
    for (let y = 1; y <= TOWER.height; y++) b.set(x, kit.L + y, z, wall ? (y === TOWER.height ? ID.keep_trim : wallBlock(kit.h(x, y, z, 4))) : 0);
    if (!wall) { b.set(x, kit.L + TOWER.floor, z, ux === -2 && uz === 0 ? 0 : ID.keep_tile); b.set(x, kit.L, z, ID.keep_tile); }
    if (wall && (ux + uz) % 2 === 0) b.set(x, kit.L + TOWER.height + 1, z, ID.keep_brick);
    if (m === half - 1 && Math.abs(ux) <= 1 && uz === -sz * (half - 1)) for (let y = 1; y <= 3; y++) b.set(x, kit.L + y, z, 0); // door toward the courtyard
    if (m === half - 1 && uz === 0 && Math.abs(ux) === half - 1) b.set(x, kit.L + 5, z, 0); // arrow slit
  });
  for (let y = 1; y < TOWER.height; y++) w.set(tx - 2, y, tz, ladderId(1));
  w.set(tx, 8, tz, ID.chain); w.set(tx, 7, tz, ID.hang_lantern);
}

/** Command. The great keep: ring wall, high hall, upper floor with a ladder, roof battlements, door, arrow slits, pillars, lanterns. */
function drawGreatKeep(b, kit, w) {
  const {half, inner} = KEEP, {L, h} = kit;
  w.cells(-half, -half, half, half, (dx, dz, x, z) => {
    const m = Math.max(Math.abs(dx), Math.abs(dz)), wall = m > inner;
    for (let y = 1; y <= 19; y++) {
      let id = 0;
      if (wall) id = y === 19 ? ID.keep_trim : wallBlock(h(x, y, z, 5));
      else if (y === KEEP.floorAt) id = dx === 8 && dz === -9 ? 0 : ID.keep_tile;
      else if (y === 18) id = ID.keep_tile;
      b.set(x, L + y, z, id);
    }
    if (m === half && (dx + dz) % 2 === 0) b.set(x, L + 20, z, ID.keep_brick);
    if (!wall) b.set(x, L, z, ID.keep_tile);
  });
  // door, arrow slits
  w.box(-2, 1, KEEP.half - 1, 2, 5, KEEP.half, 0);
  w.box(-3, 6, KEEP.half, 3, 6, KEEP.half, ID.keep_trim);
  for (const t of [-8, -4, 0, 4, 8]) for (const [[ax, az], [bx, bz]] of [[[-half, t], [-half + 1, t]], [[half, t], [half - 1, t]], [[t, -half], [t, -half + 1]]]) {
    for (const [ex, ez] of [[ax, az], [bx, bz]]) { w.box(ex, 4, ez, ex, 5, ez, 0); w.box(ex, 13, ez, ex, 15, ez, 0); } // slits through both layers of the wall
  }
  // pillars of the hall, chained lanterns, the ladder to the upper floor
  for (const [px, pz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) w.box(px, 1, pz, px, 9, pz, ID.keep_trim);
  for (const [lx, lz] of [[-3, 3], [3, 3], [-3, -3], [3, -3], [-7, 0], [7, 0]]) { w.box(lx, 8, lz, lx, 9, lz, ID.chain); w.set(lx, 7, lz, ID.hang_lantern); }
  for (let y = 1; y <= KEEP.floorAt + 1; y++) w.set(8, y, -9, ladderId(2));
}

/* ---------------------------------------------------------------- furnishings and creatures ---------------------------------------------------------------- */

/** Command. Locks, lanterns, traps, shelves, bars, chests, the seal and every creature spawn point. */
function drawFurnishings(b, kit) {
  const w = writer(b, kit), {h} = kit;
  const stand = f => f + 1;
  // locks (3 wide, 3 high) and the regent lock
  w.box(21, stand(FLOOR.b1), -1, 21, FLOOR.b1 + HEIGHT.b1, 1, ID.lock_brass);
  w.box(-1, stand(FLOOR.b1), -21, 1, FLOOR.b1 + HEIGHT.b1, -21, ID.lock_brass);
  w.box(-1, stand(FLOOR.b2), 18, 1, FLOOR.b2 + HEIGHT.b2, 18, ID.lock_regent);
  // chained lanterns down the halls
  const lamp = (x, z, top, drop) => { w.box(x, top - drop + 1, z, x, top, z, ID.chain); w.set(x, top - drop, z, ID.hang_lantern); };
  const b1Top = FLOOR.b1 + HEIGHT.b1;
  for (const t of [-18, -12, -6, 6, 12, 18]) { lamp(t, 0, b1Top, 2); lamp(0, t, b1Top, 2); }
  lamp(0, 0, b1Top, 2); lamp(-29, 0, b1Top, 2); lamp(29, 0, b1Top, 2);
  for (const t of [-33, -25, -17, -9, -1, 7]) lamp(0, t, FLOOR.b2 + HEIGHT.b2, 2);
  lamp(0, 14, FLOOR.b2 + HEIGHT.b2, 3);
  for (const [lx, lz] of [[-8, 40], [8, 40], [-8, 52], [8, 52], [-8, 46], [8, 46]]) lamp(lx, lz, FLOOR.b3 + HEIGHT.b3, 5);
  // spike plate traps: a strip across each hall a jump wide
  w.box(-12, stand(FLOOR.b1), -3, -10, stand(FLOOR.b1), 3, ID.spike_plate);
  w.box(-3, stand(FLOOR.b1), -14, 3, stand(FLOOR.b1), -12, ID.spike_plate);
  w.box(-2, stand(FLOOR.b2), -20, 2, stand(FLOOR.b2), -18, ID.spike_plate);
  w.box(-2, stand(FLOOR.b2), -6, 2, stand(FLOOR.b2), -4, ID.spike_plate);
  // pillars in the halls and in the throne hall
  for (const t of [-15, -9, 9, 15]) for (const s of [-3, 3]) { w.box(t, stand(FLOOR.b1), s, t, b1Top, s, ID.keep_trim); w.box(s, stand(FLOOR.b1), t, s, b1Top, t, ID.keep_trim); }
  for (const [px, pz] of [[-8, 38], [8, 38], [-8, 46], [8, 46], [-8, 54], [8, 54]]) for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.box(px + ox, stand(FLOOR.b3), pz + oz, px + ox, FLOOR.b3 + HEIGHT.b3, pz + oz, ID.keep_trim);
  // library: shelves along the walls and two island rows
  for (let x = 23; x <= 35; x++) for (const z of [-7, 7]) w.box(x, stand(FLOOR.b1), z, x, stand(FLOOR.b1) + 2, z, ID.tome_shelf);
  for (let x = 25; x <= 33; x++) for (const z of [-3, 3]) w.box(x, stand(FLOOR.b1), z, x, stand(FLOOR.b1) + 2, z, h(x, z, 0, 6) < 0.15 ? 0 : ID.tome_shelf);
  // prison: bars in front of each cell, one cell open
  for (const side of [-1, 1]) [0, 1, 2, 3, 4, 5].forEach(k => {
    const zc = -30 + k * 8, plane = side > 0 ? 3 : -3;
    const open = side > 0 && k === 2;
    for (let z = zc - 2; z <= zc + 2; z++) w.box(plane, stand(FLOOR.b2), z, plane, FLOOR.b2 + HEIGHT.b2, z, open && z === zc ? 0 : ID.cage_bars);
    w.set(side > 0 ? 7 : -7, stand(FLOOR.b2), zc, ID.cot);
    w.box(side > 0 ? 6 : -6, FLOOR.b2 + HEIGHT.b2 - 1, zc, side > 0 ? 6 : -6, FLOOR.b2 + HEIGHT.b2, zc, ID.chain);
  });
  // seal under the boss, the dais around it, torch-like lanterns of the throne
  w.set(0, FLOOR.b3, 46, ID.seal_keep);
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) w.set(dx, FLOOR.b3, 46 + dz, ID.keep_trim);
  // chests (loot: see loot.js tables) and creatures
  const chest = (dx, f, dz) => w.set(dx, stand(f), dz, ID.keep_chest);
  chest(-35, FLOOR.b1, 0); chest(35, FLOOR.b1, 0); chest(-2, FLOOR.b1, 19); chest(3, 0, -8);
  chest(6, FLOOR.b2, -14); chest(15, FLOOR.b3, 45); chest(15, FLOOR.b3, 48); chest(22, FLOOR.b3, 42);
  for (const [dx, dz] of [[-15, 18], [15, 18], [-15, -14], [15, -14]]) w.spawn("hollowarmor", dx, 1, dz);
  w.spawn("wickimp", -10, 20, 10); w.spawn("wickimp", 10, 20, -10);
  w.spawn("hollowarmor", -30, stand(FLOOR.b1), -3); w.spawn("hollowarmor", -30, stand(FLOOR.b1), 3);
  w.spawn("cellghost", 0, stand(FLOOR.b1), 12); w.spawn("cellghost", 12, stand(FLOOR.b1), 0); w.spawn("wickimp", -12, stand(FLOOR.b1), 0);
  w.spawn("chestmimic", 2, stand(FLOOR.b1), 19);
  for (let i = 0; i < 6; i++) w.spawn("pagefly", 24 + i * 2, stand(FLOOR.b1) + 2, i % 2 ? -1 : 1);
  w.spawn("gloombat", 8, stand(FLOOR.b1) + 4, 8); w.spawn("gloombat", -8, stand(FLOOR.b1) + 4, -8);
  for (const k of [0, 2, 4]) w.spawn("cellghost", k % 4 ? -6 : 6, stand(FLOOR.b2), -30 + k * 8);
  w.spawn("hollowarmor", 0, stand(FLOOR.b2), -12); w.spawn("hollowarmor", 0, stand(FLOOR.b2), 4);
  w.spawn("jailer", 0, stand(FLOOR.b2), 14);
  w.spawn("vesper", 0, stand(FLOOR.b3) + 0, 46);
  w.spawn("chestmimic", 17, stand(FLOOR.b3), 42); w.spawn("chestmimic", 21, stand(FLOOR.b3), 48);
}
