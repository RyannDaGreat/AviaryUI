/**
 * The Halcyon Lattice: a vast sealed station of graphite and steel hull buried in the rock, one of the underground biomes of the map
 * (see changes2.md). A pure function of (seed, cell), like every structure.
 *
 * The whole footprint is solid hull. Seven straight corridors run each way (4 wide, 5 high, with light strips), the outer two make a ring road.
 * Between them lie eight by eight modules of 10 x 10 rooms: halls with pillars and consoles, flooded pools lit from below, solid blocks, and
 * one control room. Some corridors have a lit trench between two catwalks, bridged every 8 blocks. In the middle a round reactor shaft
 * (core pillar, ring walkways, a glowing pad) rises through the whole station. Four access shafts with ladders climb to the surface, each
 * ending in a low hull collar. Palette: graphite and steel hull, one cyan accent (light strips, consoles, the core).
 * Offsets (dx, dz) are relative to the middle of the footprint; heights to the corridor floor level F.
 *
 * SEMANTIC BINDING: lattice-geometry (see agents/.scratchpad/voxel2/changes2.md: the corridor line spacing, floor level and reactor position are read by places.js)
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {ladderId} from "../structures/kit.js";

/** Corridor spacing (blocks) and the number of corridor lines on each side of the middle line (lines at -4..4 times the spacing). */
export const LINE = 16, LINES = 4;
/** The footprint is [-LATTICE_LOW, +LATTICE_HIGH] around the middle on both axes: the outermost lines lie wholly inside. */
export const LATTICE_LOW = 66, LATTICE_HIGH = 65;
/** Corridor floor block level, and the least ground height needed at every sample point so that the reactor top stays under rock. */
export const LATTICE_FLOOR = 12, LATTICE_GROUND = 46;
/** Corridor air height, room air height, mass above the floor (the ceiling is the mass), trench depth. */
const CORRIDOR = 5, ROOM = 8, MASS_TOP = 11, TRENCH = 6;
/** Reactor: radius of the open shaft, ring walkway width, core radius, casing radius, depth below the floor, height above it. */
/** Thickness of the reactor wall: the hull ring round the shaft (blocks). */
const REACTOR_WALL = 1.5;
const REACTOR = {r: 13, ring: 4, core: 1.5, casing: 3, depth: 6, top: 26};
/** Catwalk levels above the floor in the reactor shaft, and the catwalk ring radii. */
const CATWALKS = [8, 16], CATWALK_RING = [7.5, 12.5];
/** Positions (dx, dz) of the lower corner cell of the four access shafts (2 x 2 cells), on corridor crossings. */
const ACCESS = [[-33, -33], [31, -33], [-33, 31], [31, 31]];
/** The reactor ladder cell (dx, dz): next to the shaft wall on its east side, reaching the top catwalk. */
const LADDER = [7, 10];
/** Chances (0..1): a corridor line has a trench, a room wall has a door, a room is solid / a flooded pool. */
const CHANCE = {trench: 0.4, door: 0.75, solid: 0.15, pool: 0.2};
/** The control room module (module index each axis, -4..3). */
const CONTROL = [1, -3];
/** Offset from a module's line to the cell nearest its room's middle. */
const ROOM_MIDDLE = 8;
/** Hash salts. */
const SALT = {trench: 7910, door: 7911, room: 7912, mass: 7913, spawn: 7914};
/** Pool half width in cells, and its depth below the floor (lit bottom block, then water up to one under the floor). */
const POOL = {half: 4, depth: 3};

/**
 * Pure function. Position of a coordinate relative to the corridor lines: `{t, corridor, centre, module}`; `t` counts 0..15 across one
 * spacing, starting two cells before a line (cells t = 0..3 are the corridor, t = 1 and 2 its centre cells), `module` is the index of the
 * room strip it belongs to.
 *
 * @example lineCell(0) // {t: 2, corridor: true, centre: true, module: 0}
 * @example lineCell(9) // {t: 11, corridor: false, centre: false, module: 0}
 * @example lineCell(-66) // {t: 0, corridor: true, centre: false, module: -4}
 */
export function lineCell(d) {
  const shifted = d + 2, t = ((shifted % LINE) + LINE) % LINE;
  return {t, corridor: t < 4, centre: t === 1 || t === 2, module: Math.floor(shifted / LINE)};
}

/**
 * Pure function. What a room strip cell is: `wall` (the ring one cell inside the module), `door` (the middle four cells of a wall), or interior.
 *
 * @example roomCell(4) // {wall: true, door: false}
 * @example roomCell(9) // {wall: false, door: true}
 */
export const roomCell = t => ({wall: t === 4 || t === 15, door: t >= 8 && t <= 11});

/**
 * Query-free decision of what kind a room is: "solid", "pool", "control" or "hall".
 *
 * @param {(a: number, b: number, c: number, salt: number) => number} h - keyed hash in 0..1
 * @example roomKind(() => 0.9, 0, 0) // "hall"
 * @example roomKind(() => 0.9, 1, -3) // "control"
 * @example roomKind(() => 0.05, 0, 0) // "solid"
 */
export function roomKind(h, mi, mj) {
  if (mi === CONTROL[0] && mj === CONTROL[1]) return "control";
  const r = h(mi, mj, 0, SALT.room);
  return r < CHANCE.solid ? "solid" : r < CHANCE.solid + CHANCE.pool ? "pool" : "hall";
}

/**
 * Query. Plans a lattice.
 *
 * @param {object} gen - terrain generator
 * @param {number} cx @param {number} cz - the middle
 */
export function planLattice(gen, cx, cz) {
  const rect = [cx - LATTICE_LOW, cz - LATTICE_LOW, cx + LATTICE_HIGH, cz + LATTICE_HIGH];
  const h = (a, b, c, salt) => rand01(hash3(gen.seed + salt, a, b, c));
  const accesses = ACCESS.map(([dx, dz]) => ({dx, dz, S: gen.surfaceY(cx + dx, cz + dz)}));
  const kit = {cx, cz, F: LATTICE_FLOOR, h, accesses};
  return {kind: "lattice", rect, centre: [cx, cz], parts: [{rect, draw: b => drawLattice(b, kit)}]};
}

/** Pure function. The mass block of a cell: mostly dark hull, now and then plate or panel. @example massBlock(0.99) === ID.hull_panel // true */
const massBlock = r => r < 0.1 ? ID.hull_plate : r > 0.96 ? ID.hull_panel : ID.hull_dark;

/** Command. Draws every cell of this column. */
function drawLattice(b, kit) {
  const {cx, cz} = kit;
  for (let z = Math.max(b.z0, cz - LATTICE_LOW); z <= Math.min(b.z1, cz + LATTICE_HIGH); z++) for (let x = Math.max(b.x0, cx - LATTICE_LOW); x <= Math.min(b.x1, cx + LATTICE_HIGH); x++) drawCell(b, kit, x, z, x - cx, z - cz);
  drawSpawns(b, kit);
  for (const a of kit.accesses) drawAccess(b, kit, a);
}

/** Command. One cell column: the hull mass, then the carved space and its fittings. */
function drawCell(b, kit, x, z, dx, dz) {
  const {F, h} = kit, mass = massBlock(h(x, z, 0, SALT.mass));
  b.fill(x, F - TRENCH - 1, z, x, F + MASS_TOP, z, mass);
  const radius = Math.hypot(dx + 0.5, dz + 0.5);
  if (radius < REACTOR.r) { drawReactor(b, kit, x, z, radius, dx, dz); return; }
  const u = lineCell(dx), v = lineCell(dz), lining = radius < REACTOR.r + REACTOR_WALL;
  if (lining) b.fill(x, F + MASS_TOP + 1, z, x, F + REACTOR.top + 1, z, ID.hull_plate);
  if (u.corridor || v.corridor) drawCorridor(b, kit, x, z, u, v);
  else if (!lining) drawRoom(b, kit, x, z, u, v);
}

/** Command. A corridor cell: floor, air, lit ceiling, and a trench with catwalks where the line has one. */
function drawCorridor(b, kit, x, z, u, v) {
  const {F, h} = kit, junction = u.corridor && v.corridor;
  b.set(x, F, z, ID.hull_floor);
  b.fill(x, F + 1, z, x, F + CORRIDOR, z, 0);
  const along = u.corridor && !v.corridor ? v.t + 16 * v.module : u.t + 16 * u.module;
  if ((along % 4 === 0 || junction) && (u.corridor ? u.centre : true) && (v.corridor ? v.centre : true)) b.set(x, F + CORRIDOR + 1, z, ID.hull_lit);
  if (junction) return;
  const line = u.corridor ? u : v, side = u.corridor ? v : u, key = u.corridor ? h(0, u.module, 0, SALT.trench) : h(1, v.module, 0, SALT.trench);
  const centreCell = line.centre, bridge = ((along % 8) + 8) % 8 >= 3 && ((along % 8) + 8) % 8 <= 4;
  if (key < CHANCE.trench && centreCell && !bridge) { b.fill(x, F - TRENCH + 1, z, x, F, z, 0); b.set(x, F - TRENCH, z, ID.hull_lit); }
  else if (line.t === 0 || line.t === 3) { if (side.t % 4 === 0) b.set(x, F + 2, z, ID.hull_panel); }
}

/** Command. A room strip cell: walls with doors, and inside a hall, pool, solid block or control room. */
function drawRoom(b, kit, x, z, u, v) {
  const {F, h} = kit, kind = roomKind(h, u.module, v.module);
  const ru = roomCell(u.t), rv = roomCell(v.t);
  if (kind === "solid") return;
  if (ru.wall || rv.wall) {
    const doorU = rv.wall && ru.door && h(u.module, v.module, v.t === 4 ? 0 : 1, SALT.door) < CHANCE.door;
    const doorV = ru.wall && rv.door && h(u.module, v.module, u.t === 4 ? 2 : 3, SALT.door) < CHANCE.door;
    if ((doorU || doorV) && !(ru.wall && rv.wall)) { b.set(x, F, z, ID.hull_floor); b.fill(x, F + 1, z, x, F + CORRIDOR - 1, z, 0); }
    return;
  }
  const cu = u.t - 9.5, cv = v.t - 9.5;
  b.set(x, F, z, ID.hull_floor);
  b.fill(x, F + 1, z, x, F + ROOM, z, 0);
  const pillar = Math.abs(cu) === 3.5 && Math.abs(cv) === 3.5;
  if (pillar) { b.fill(x, F + 1, z, x, F + ROOM - 1, z, ID.hull_panel); b.set(x, F + ROOM, z, ID.hull_lit); return; }
  if (Math.abs(cu) < 1 && Math.abs(cv) < 1) b.set(x, F + ROOM, z, ID.hull_lit);
  if (kind === "pool" && Math.abs(cu) <= POOL.half && Math.abs(cv) <= POOL.half) {
    b.fill(x, F - POOL.depth + 1, z, x, F, z, 0); b.set(x, F - POOL.depth, z, ID.hull_lit); b.fill(x, F - POOL.depth + 1, z, x, F - 1, z, ID.water_8);
  }
  const onWall = Math.abs(cu) === 4.5 || Math.abs(cv) === 4.5;
  if (onWall && (kind === "control" || h(x, z, 1, SALT.room) < 0.18) && (u.t + v.t) % 2 === 0 && !(ru.door || rv.door)) b.set(x, F + 1, z, ID.hull_console);
  if (kind === "control" && Math.abs(cu) < 2 && Math.abs(cv) < 2) b.set(x, F, z, ID.hull_lit);
}

/** Command. The reactor shaft: a round open space with a lit pad, ring walkways, catwalks, a casing and the glowing core. */
function drawReactor(b, kit, x, z, radius, dx, dz) {
  const {F} = kit, R = REACTOR, bottom = F - R.depth, top = F + R.top;
  b.fill(x, bottom, z, x, top, z, 0);
  b.set(x, bottom, z, radius < R.r - R.ring ? ID.hull_lit : ID.hull_dark);
  b.set(x, top + 1, z, ID.hull_dark);
  const onRing = radius >= R.r - R.ring, onAxis = Math.abs(dx + 0.5) <= 1 || Math.abs(dz + 0.5) <= 1;
  if (onRing || (onAxis && radius > R.casing)) b.set(x, F, z, ID.hull_floor);
  if (radius <= R.casing) {
    b.fill(x, bottom + 1, z, x, F + R.top - 4, z, radius <= R.core ? ID.core_glow : ID.hull_dark);
    if (radius > R.core) for (let y = bottom + 3; y <= F + R.top - 4; y += 6) b.set(x, y, z, ID.hull_lit);
  }
  for (const level of CATWALKS) if (radius >= CATWALK_RING[0] && radius <= CATWALK_RING[1]) b.set(x, F + level, z, ID.hull_floor);
  for (const level of CATWALKS) if (onAxis && radius > R.casing && radius < CATWALK_RING[1]) b.set(x, F + level, z, ID.hull_floor);
  if (dx === LADDER[0] && dz === LADDER[1]) for (let y = F + 1; y <= F + CATWALKS[CATWALKS.length - 1] + 1; y++) b.set(x, y, z, ladderId(3));
}

/** Command. Creatures: sentries in the halls and the control room, drones over the reactor pad. */
function drawSpawns(b, kit) {
  const {cx, cz, F, h} = kit;
  for (let mj = -4; mj < 4; mj++) for (let mi = -4; mi < 4; mi++) {
    const kind = roomKind(h, mi, mj), x = cx + mi * LINE + ROOM_MIDDLE, z = cz + mj * LINE + ROOM_MIDDLE;
    if (Math.hypot(x - cx, z - cz) < REACTOR.r + 6 || kind === "solid") continue;
    const r = h(mi, mj, 0, SALT.spawn);
    if (kind === "control") { b.spawn("sentinel", x + 0.5, F + 1, z + 3.5); b.spawn("sentinel", x + 0.5, F + 1, z - 2.5); b.spawn("wardrone", x + 0.5, F + 4, z + 0.5); }
    else if (r < 0.6) b.spawn(r < 0.4 ? "sentinel" : "wardrone", x + 0.5, F + (r < 0.4 ? 1 : 4), z + 0.5);
  }
  for (let i = 0; i < 3; i++) b.spawn("wardrone", cx + Math.cos(i * 2.1) * 6, F + 6 + i * 4, cz + Math.sin(i * 2.1) * 6);
}

/** Command. An access shaft: ladder, lining and the collar on the surface. */
function drawAccess(b, kit, {dx, dz, S}) {
  const {cx, cz, F} = kit, y0 = F + CORRIDOR + 1;
  for (let y = y0; y <= S; y++) for (let k = -1; k <= 2; k++) for (let m = -1; m <= 2; m++) {
    const inner = k >= 0 && k <= 1 && m >= 0 && m <= 1;
    b.set(cx + dx + k, y, cz + dz + m, inner ? 0 : ID.hull_plate);
  }
  for (let y = F + 1; y <= S + 1; y++) b.set(cx + dx, y, cz + dz, ladderId(1));
  for (let y = F + 1; y < y0; y++) b.set(cx + dx - 1, y, cz + dz, ID.hull_plate);
  for (let k = -1; k <= 2; k++) for (let m = -1; m <= 2; m++) if (k < 0 || k > 1 || m < 0 || m > 1) { b.set(cx + dx + k, S + 1, cz + dz + m, ID.hull_plate); b.set(cx + dx + k, S + 2, cz + dz + m, k % 3 === 0 && m % 3 === 0 ? ID.hull_lit : ID.hull_plate); }
}
