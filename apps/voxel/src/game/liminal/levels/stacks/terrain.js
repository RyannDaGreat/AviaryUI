/**
 * Shape of the Stacks, as pure functions of (seed, x, z, storey): which kind of cell every block column is in every storey. The level is a
 * building with no outside: STOREYS floors of STOREY blocks, each floor a lattice of streets (12 wide, every ZONE blocks, with a junction
 * where two cross) round zones whose inside is one of three kinds. Nothing here touches blocks (templates.js turns a cell class into the
 * blocks of one storey of that cell, gen.js writes them).
 *
 * Zones (ZONE x ZONE, the street half-bands included):
 *  - hall: a lattice of corridors and rooms, a new wallpaper on every floor, doors, holes in some floors, and the odd room that is upside down
 *    (flipped gravity: a floor door lets you in, a door high in the wall lets you drop out; `flipRoomAt`);
 *  - atrium: a void from the lowest floor (flooded) to the roof, a pylon of doors in its middle, grating bridges across;
 *  - archipelago: a void with floating chunks of maze, one or two floors thick, torn at the edges, and no floor at the bottom (you fall home).
 * The streets carry the vertical links: at every junction a spiral stair of 12 steps a storey (the tower) winds from the water at the bottom
 * to the roof.
 *
 * A cell class is an integer: `kind << 8 | param` (param: a palette number 0..PALETTES-1, plus flags, or a step number).
 */
import {hash3, rand01} from "../../../noise.js";

/** Blocks of one floor (slab included) and the number of floors. The column height is their product, a multiple of 16 (a column is allocated whole: 16 x 16 x COLUMN_H cells of 2 bytes). */
export const STOREY = 12, STOREYS = 40, COLUMN_H = STOREY * STOREYS;
/** Blocks between two street lines, and half the width of a street. */
export const ZONE = 128, STREET = 6;
/** The hall's lattice: blocks between two corridors, the corridors' width, and the room's side (period = room + wall + corridor + wall). */
export const HALL_PERIOD = 20, ROOM_SIDE = 16, CORRIDOR_AT = 17;
/** Cells of the hall inside the street bands, and the offset that puts a room's first cell at a multiple of the period. */
export const HALL_SIDE = ZONE - 2 * STREET, HALL_OFFSET = 8;
/** The last room of a hall's lattice that has all its cells (the rooms at the hall's edges are cut short). */
const LAST_FULL_ROOM = Math.floor((HALL_SIDE - 1 + HALL_OFFSET - ROOM_SIDE + 1) / HALL_PERIOD);
/** Share of hall rooms with a hole in the floor, and of those that are upside down; of halls' rooms, of zone kinds; each a hash threshold in [0, 1). */
const HOLE_SHARE = 0.05, INVERTED_SHARE = 0.07, DOOR_SHARE = 0.6, HALL_ZONE_SHARE = 0.45, ATRIUM_ZONE_SHARE = 0.3;
/** The spiral stair at a junction: steps per storey (one block up each), the ring's side, and the offset of its first cell from the junction's centre. */
export const RING_SIDE = 4, RING_FROM = -2;
/** Atrium: the pylon's square [from, to) in zone coordinates and its door pitch; the bridges' coordinates. Archipelago: the cell of an island, the inset of the island in it, the maze pitch. */
export const PYLON = [54, 74], PYLON_DOOR_PITCH = 4, PYLON_DOOR_DEPTH = 3;
export const BRIDGE_Z_AT = [40, 44], BRIDGE_X_AT = [84, 88], BRIDGE_EVERY = 4;
/** Share of maze walls with a doorway. */
const GAP_SHARE = 0.75;
export const ISLAND_CELL = 32, ISLAND_INSET = 2, MAZE_PITCH = 7, ISLAND_SHARE = 0.22, TORN_BLOCK = 4, TORN_SHARE = 0.12;
/** Palettes: wall / floor blocks per number are in templates.js. */
export const PALETTES = 12;
/** The portal closets at the junction on the origin: [kind of door, storey]. */
export const NOOK_FROM = 3, NOOK_TO = 5;

/** Cell kinds. */
export const KIND = Object.fromEntries([
  "STREET", "STREET_LIGHT", "STREET_PILLAR", "STREET_RAIL", "TOWER_STEP", "TOWER_WELL", "NOOK_WALL", "NOOK_PORTAL", "NOOK_FLOOR",
  "HALL_ROOM", "HALL_LIGHT", "HALL_TABLE", "HALL_CHAIR", "HALL_WALL", "HALL_DOOR", "HALL_DOOR_HIGH", "HALL_CORRIDOR", "HALL_CORRIDOR_LIGHT", "HALL_HOLE",
  "INV_FLOOR", "INV_LIGHT", "INV_TABLE", "INV_CHAIR", "INV_DESK", "INV_SOFA", "INV_LAMP",
  "VOID", "VOID_WATER", "VOID_PILE", "VOID_LAMP", "BRIDGE", "BRIDGE_RAIL", "PYLON", "PYLON_ALCOVE",
  "ISLAND_FLOOR", "ISLAND_WALL", "ISLAND_ROOF", "ISLAND_LIGHT",
].map((name, i) => [name, i]));
/** Zone kinds. */
export const ZONE_KIND = {HALL: 0, ATRIUM: 1, ARCHIPELAGO: 2};
/** Flag in the param of a hall room: the floor of this cell is the ceiling of an upside-down room below (carpet, so it looks like a floor from underneath). */
export const FLAG_CARPET = 0x10;

/** The four zones round the origin junction are fixed, whatever the seed, so every world has one of each kind in sight of the arrival (and the Places rows have somewhere to stand). */
const FIXED_ZONES = {"0,0": ZONE_KIND.ATRIUM, "-1,0": ZONE_KIND.ARCHIPELAGO, "0,-1": ZONE_KIND.HALL, "-1,-1": ZONE_KIND.HALL};
/** The one upside-down room that every world has: in the hall north of the origin, on this storey, in this room (the Places row stands in the corridor outside its door). */
export const FIXED_INVERTED = {zone: "0,-1", k: 14, rn: 3, rm: 3};

/** Pure function. A cell class. @example code(KIND.STREET, 3) // 3 */
export const code = (kind, param = 0) => kind << 8 | param;
/** Pure function. The kind of a cell class. @example kindOf(code(KIND.HALL_WALL, 2)) === KIND.HALL_WALL // true */
export const kindOf = c => c >> 8;
/** Pure function. The param of a cell class. @example paramOf(code(KIND.STREET, 7)) // 7 */
export const paramOf = c => c & 255;

/** Pure function. Remainder that is never negative. @example mod(-1, 128) // 127 */
export const mod = (a, n) => ((a % n) + n) % n;

/**
 * Pure function. Signed distance of a coordinate from the street line nearest to it (lines at multiples of ZONE): -64..63.
 *
 * @example lineOffset(0) // 0
 * @example lineOffset(127) // -1
 * @example lineOffset(70) // -58
 */
export const lineOffset = x => mod(x + ZONE / 2, ZONE) - ZONE / 2;

/** Pure function. Whether a line offset is inside the street band. @example isStreet(-6) // true; isStreet(5) // true; isStreet(6) // false */
export const isStreet = d => d >= -STREET && d < STREET;

/** Pure function. A float in [0, 1) from a seed and integers. */
const roll = (seed, a, b, c, d) => rand01(hash3(seed ^ Math.imul(d, 0x9e3779b1), a, b, c));

/**
 * Pure function. The kind of the inside of a zone.
 *
 * @param {number} seed
 * @param {number} zx - zone column (floor(x / ZONE))
 * @param {number} zz - zone row
 * @returns {number} a ZONE_KIND
 *
 * @example zoneKind(1, 0, 0) === zoneKind(1, 0, 0) // true
 */
export function zoneKind(seed, zx, zz) {
  const fixed = FIXED_ZONES[`${zx},${zz}`];
  if (fixed !== undefined) return fixed;
  const r = roll(seed, zx, zz, 0, 11);
  return r < HALL_ZONE_SHARE ? ZONE_KIND.HALL : r < HALL_ZONE_SHARE + ATRIUM_ZONE_SHARE ? ZONE_KIND.ATRIUM : ZONE_KIND.ARCHIPELAGO;
}

/** Pure function. The palette of a street or a hall floor: changes every `every` storeys. */
const paletteOf = (seed, a, b, k, every, salt) => Math.floor(roll(seed, a, b, Math.floor(k / every), salt) * PALETTES);

/**
 * Pure function. The step number (0..11) of a junction's stair ring for offsets from the junction centre, or -1 for a cell off the ring.
 * The ring goes round the well: along the north side east, down the east side, back along the south side, up the west side.
 *
 * @example ringStep(-2, -2) // 0
 * @example ringStep(1, -2) // 3
 * @example ringStep(1, 1) // 6
 * @example ringStep(-1, -1) // -1 (the well)
 */
export function ringStep(du, dv) {
  const a = du - RING_FROM, b = dv - RING_FROM, n = RING_SIDE - 1;
  if (a < 0 || b < 0 || a > n || b > n || (a > 0 && a < n && b > 0 && b < n)) return -1;
  if (b === 0) return a;
  if (a === n) return n + b;
  if (b === n) return 3 * n - a;
  return 4 * n - b;
}

/**
 * Pure function. Which way the step of a ring cell climbs: 0 north (-z), 1 east, 2 south, 3 west.
 *
 * @example stepFacing(0) // 1
 * @example stepFacing(3) // 2
 * @example stepFacing(11) // 0
 */
export function stepFacing(i) {
  const n = RING_SIDE - 1;
  return i < n ? 1 : i < 2 * n ? 2 : i < 3 * n ? 3 : 0;
}

/** Pure function. A cell of a zone interior as coordinates: zone column and row, and the cell's place in the hall (0 .. HALL_SIDE - 1). */
function interiorOf(x, z) {
  const zx = Math.floor(x / ZONE), zz = Math.floor(z / ZONE);
  return {zx, zz, u: x - zx * ZONE, v: z - zz * ZONE};
}

/**
 * Pure function. The room a cell of a hall belongs to, in the lattice: room column and row, and the cell's place in the period (0 .. 19).
 *
 * @param {number} iu - hall column (0 .. HALL_SIDE - 1)
 * @param {number} iv - hall row
 * @returns {{rn: number, rm: number, ru: number, rv: number}}
 *
 * @example roomOf(4, 4) // {rn: 0, rm: 0, ru: 12, rv: 12}
 * @example roomOf(12, 12) // {rn: 1, rm: 1, ru: 0, rv: 0}
 */
export const roomOf = (iu, iv) => ({rn: Math.floor((iu + HALL_OFFSET) / HALL_PERIOD), rm: Math.floor((iv + HALL_OFFSET) / HALL_PERIOD), ru: (iu + HALL_OFFSET) % HALL_PERIOD, rv: (iv + HALL_OFFSET) % HALL_PERIOD});

/**
 * Pure function. Whether a hall room is upside down on a storey (the top storey has no ceiling to walk on, so none there).
 *
 * @example invertedRoom(1, 0, 0, 3, 3, STOREYS - 1) // false
 */
export function invertedRoom(seed, zx, zz, rn, rm, k) {
  if (k < 0 || k >= STOREYS - 1 || rn < 1 || rm < 1 || rn > LAST_FULL_ROOM || rm > LAST_FULL_ROOM) return false;
  return (`${zx},${zz}` === FIXED_INVERTED.zone && k === FIXED_INVERTED.k && rn === FIXED_INVERTED.rn && rm === FIXED_INVERTED.rm) || roll(seed, zx * 977 + rn, zz * 991 + rm, k, 13) < INVERTED_SHARE;
}

/**
 * Pure function. The mirror constant of the flipped-gravity room at a point, or null (gravity/flip.js): the room's inside, one storey tall.
 *
 * @param {number} seed
 * @param {number} x @param {number} y @param {number} z - a point (the body's centre)
 * @returns {number|null}
 */
export function flipRoomAt(seed, x, y, z) {
  const k = Math.floor(y / STOREY), yy = y - k * STOREY;
  if (yy < 1 || k < 0 || k >= STOREYS - 1) return null;
  const xi = Math.floor(x), zi = Math.floor(z), du = lineOffset(xi), dv = lineOffset(zi);
  if (isStreet(du) || isStreet(dv)) return null;
  const {zx, zz, u, v} = interiorOf(xi, zi);
  if (zoneKind(seed, zx, zz) !== ZONE_KIND.HALL) return null;
  const {rn, rm, ru, rv} = roomOf(u - STREET, v - STREET);
  if (ru >= ROOM_SIDE || rv >= ROOM_SIDE || !invertedRoom(seed, zx, zz, rn, rm, k)) return null;
  return 2 * STOREY * k + STOREY + 1; // cells k * STOREY + 1 .. k * STOREY + STOREY - 1 map onto each other
}

/** Pure function. Whether the zone round a street cell has a void inside (a rail is needed at the street's edge). */
const voidKind = kind => kind !== ZONE_KIND.HALL;

/** Pure function. The class of a junction cell. */
function junctionClass(seed, x, z, du, dv, k) {
  const step = ringStep(du, dv);
  if (step >= 0) return code(KIND.TOWER_STEP, step);
  if (du >= RING_FROM && du < RING_FROM + RING_SIDE && dv >= RING_FROM && dv < RING_FROM + RING_SIDE) return code(KIND.TOWER_WELL);
  const pal = paletteOf(seed, Math.round(x / ZONE), Math.round(z / ZONE), k, 2, 21);
  if (du >= NOOK_FROM && du <= NOOK_TO && dv >= NOOK_FROM && dv <= NOOK_TO) return nookClass(du, dv, pal);
  const corner = (du === -STREET || du === STREET - 1) && (dv === -STREET || dv === STREET - 1);
  if (corner) return code(KIND.STREET_PILLAR, pal);
  const light = (du === -4 || du === 3) && (dv === -4 || dv === 3) && !(du === 3 && dv === 3);
  return code(light ? KIND.STREET_LIGHT : KIND.STREET, pal);
}

/** Pure function. The class of a cell of the portal closet (3 x 3 in the junction's north-east corner: open to the west, the portal in the east wall's middle). */
function nookClass(du, dv, pal) {
  if (du === NOOK_TO && dv === (NOOK_FROM + NOOK_TO) / 2) return code(KIND.NOOK_PORTAL, pal);
  if (du === NOOK_TO || dv === NOOK_FROM || dv === NOOK_TO) return code(KIND.NOOK_WALL, pal);
  return code(KIND.NOOK_FLOOR, pal);
}

/** Pure function. The class of a street cell (a band along one axis, not a junction). */
function streetClass(seed, x, z, du, dv, k) {
  const alongX = isStreet(dv) && !isStreet(du), d = alongX ? dv : du, a = alongX ? x : z, line = alongX ? Math.round(z / ZONE) : Math.round(x / ZONE);
  const {zx, zz, u, v} = interiorOf(x, z), own = alongX ? v : u;
  const pal = paletteOf(seed, alongX ? Math.floor(x / ZONE) : line, alongX ? line : Math.floor(z / ZONE), k, 2, 22);
  const edge = own === STREET - 1 || own === ZONE - STREET; // the cell next to the zone's inside
  if (edge && voidKind(zoneKind(seed, zx, zz))) return bridgeAt(u, v, k) === 1 ? code(KIND.STREET, pal) : code(KIND.STREET_RAIL, pal); // no rail where a bridge's deck meets the street
  if ((d === -5 || d === 4) && mod(a, 16) === 0) return code(KIND.STREET_PILLAR, pal);
  if ((d === -3 || d === 2) && mod(a, 8) === 0) return code(KIND.STREET_LIGHT, pal);
  return code(KIND.STREET, pal);
}

/**
 * Pure function. Whether the wall cell of a room's side is a doorway: 0 no, 1 a door at floor level, 2 a doorway high in the wall (the way out of
 * an upside-down room). Sides: 0 north (-v), 1 east (+u), 2 south (+v), 3 west (-u); `pos` is the cell's place along the wall (0..15).
 *
 * @example hallDoor(1, 0, 0, 5, 2, 2, 3, 7) // 0 or 1 or 2: the two middle cells (7, 8) of a wall may hold a door
 */
export function hallDoor(seed, zx, zz, k, rn, rm, side, pos) {
  if (pos < 7 || pos > 8) return 0;
  if (invertedRoom(seed, zx, zz, rn, rm, k)) return side === 3 ? 1 : side === 2 ? 2 : 0; // in by the floor door on the west side, out by the high door on the south
  return roll(seed, zx * 977 + rn, zz * 991 + rm, k * 4 + side, 17) < DOOR_SHARE ? 1 : 0;
}

/** Pure function. The class of a cell of a hall. */
function hallClass(seed, zx, zz, iu, iv, k) {
  const pal = paletteOf(seed, zx, zz, k, 1, 23), {rn, rm, ru, rv} = roomOf(iu, iv);
  const corridorU = ru >= CORRIDOR_AT && ru <= CORRIDOR_AT + 1, corridorV = rv >= CORRIDOR_AT && rv <= CORRIDOR_AT + 1;
  const edgeU = iu === 0 || iu === HALL_SIDE - 1, edgeV = iv === 0 || iv === HALL_SIDE - 1;
  if (edgeU || edgeV) return (edgeU && corridorV && !edgeV) || (edgeV && corridorU && !edgeU) ? code(KIND.HALL_DOOR, pal) : code(KIND.HALL_WALL, pal);
  if (corridorU || corridorV) return code(mod(iu + iv, 8) === 0 && corridorU !== corridorV ? KIND.HALL_CORRIDOR_LIGHT : KIND.HALL_CORRIDOR, pal);
  const wallU = ru === ROOM_SIDE || ru === ROOM_SIDE + 3, wallV = rv === ROOM_SIDE || rv === ROOM_SIDE + 3;
  if (wallU && rv < ROOM_SIDE) return wallCode(hallDoor(seed, zx, zz, k, ru === ROOM_SIDE ? rn : rn + 1, rm, ru === ROOM_SIDE ? 1 : 3, rv), pal); // a wall of the corridor along v
  if (wallV && ru < ROOM_SIDE) return wallCode(hallDoor(seed, zx, zz, k, rn, rv === ROOM_SIDE ? rm : rm + 1, rv === ROOM_SIDE ? 2 : 0, ru), pal);
  if (wallU || wallV) return code(KIND.HALL_WALL, pal);
  return roomClass(seed, zx, zz, rn, rm, ru, rv, k, pal);
}

/** Pure function. A wall cell's class from the door answer of `hallDoor`. */
const wallCode = (door, pal) => code(door === 1 ? KIND.HALL_DOOR : door === 2 ? KIND.HALL_DOOR_HIGH : KIND.HALL_WALL, pal);

/** Pure function. The class of a cell inside a hall room. */
function roomClass(seed, zx, zz, rn, rm, ru, rv, k, pal) {
  const below = invertedRoom(seed, zx, zz, rn, rm, k - 1) ? FLAG_CARPET : 0; // this floor is an upside-down room's ceiling
  if (invertedRoom(seed, zx, zz, rn, rm, k)) return invertedClass(ru, rv, pal);
  const quarter = (ru === 4 || ru === 11) && (rv === 4 || rv === 11);
  if (!below && roll(seed, zx * 977 + rn, zz * 991 + rm, k, 19) < HOLE_SHARE && ru >= 7 && ru <= 8 && rv >= 7 && rv <= 8) return code(KIND.HALL_HOLE, pal);
  if (quarter) return code(KIND.HALL_LIGHT, pal | below);
  const furniture = roll(seed, zx * 977 + rn, zz * 991 + rm, k, 29);
  if (furniture < 0.35 && ru >= 7 && ru <= 8 && rv >= 7 && rv <= 8) return code(KIND.HALL_TABLE, pal | below);
  if (furniture < 0.6 && ru === 6 && rv === 7) return code(KIND.HALL_CHAIR, pal | below);
  return code(KIND.HALL_ROOM, pal | below);
}

/** Pure function. The class of a cell of an upside-down room (its fittings hang from the ceiling the player will walk on). */
function invertedClass(ru, rv, pal) {
  if ((ru === 4 || ru === 11) && (rv === 4 || rv === 11)) return code(KIND.INV_LIGHT, pal);
  if (ru >= 7 && ru <= 8 && rv >= 7 && rv <= 8) return code(KIND.INV_TABLE, pal);
  if (ru === 6 && rv === 7) return code(KIND.INV_CHAIR, pal);
  if (ru === 1 && rv >= 6 && rv <= 8) return code(KIND.INV_SOFA, pal);
  if (ru === 14 && rv === 2) return code(KIND.INV_DESK, pal);
  if (ru === 14 && rv === 13) return code(KIND.INV_LAMP, pal);
  return code(KIND.INV_FLOOR, pal);
}

/** Pure function. Whether a cell of a void zone is on a bridge (grating, with rails at its two edges): 0 no, 1 deck, 2 rail. */
function bridgeAt(u, v, k) {
  if (k === 0) return 0;
  const [z0, z1] = BRIDGE_Z_AT, [x0, x1] = BRIDGE_X_AT;
  const alongZ = k % BRIDGE_EVERY === 0 && u >= z0 && u < z1, alongX = k % BRIDGE_EVERY === BRIDGE_EVERY / 2 && v >= x0 && v < x1;
  if (alongZ) return u === z0 || u === z1 - 1 ? 2 : 1;
  if (alongX) return v === x0 || v === x1 - 1 ? 2 : 1;
  return 0;
}

/** Pure function. The class of a cell inside an atrium. */
function atriumClass(u, v, k, pal) {
  const [p0, p1] = PYLON;
  if (u >= p0 && u < p1 && v >= p0 && v < p1) {
    const depthU = Math.min(u - p0, p1 - 1 - u), depthV = Math.min(v - p0, p1 - 1 - v), depth = Math.min(depthU, depthV);
    const along = depthU < depthV ? v : u; // a door cell lies along the face it is in; the four corners (equal depths) have none
    const door = depthU !== depthV && depth < PYLON_DOOR_DEPTH && mod(along, PYLON_DOOR_PITCH) >= 1 && mod(along, PYLON_DOOR_PITCH) <= 2;
    return code(door ? KIND.PYLON_ALCOVE : KIND.PYLON, pal);
  }
  const bridge = bridgeAt(u, v, k);
  if (bridge) return code(bridge === 2 ? KIND.BRIDGE_RAIL : KIND.BRIDGE, pal);
  if (k === 0) {
    if (u === 30 && v === 30) return code(KIND.VOID_LAMP);
    return mod(u, 16) < 2 && mod(v, 16) < 2 ? code(KIND.VOID_PILE) : code(KIND.VOID_WATER);
  }
  return code(KIND.VOID);
}

/** Pure function. The class of a cell inside an archipelago: floating chunks of maze, torn at the edges. */
function archipelagoClass(seed, zx, zz, u, v, k, pal) {
  const bridge = bridgeAt(u, v, k);
  const iu = u - STREET, iv = v - STREET, ia = Math.floor(iu / ISLAND_CELL), ib = Math.floor(iv / ISLAND_CELL), a = iu - ia * ISLAND_CELL, b = iv - ib * ISLAND_CELL;
  const onIsland = a >= ISLAND_INSET && a < ISLAND_CELL - ISLAND_INSET && b >= ISLAND_INSET && b < ISLAND_CELL - ISLAND_INSET && roll(seed, zx * 977 + ia, zz * 991 + ib, k, 31) < ISLAND_SHARE;
  const torn = onIsland && roll(seed, zx * 4001 + Math.floor(iu / TORN_BLOCK), zz * 4003 + Math.floor(iv / TORN_BLOCK), k, 37) < TORN_SHARE;
  if (!onIsland || torn) return bridge ? code(bridge === 2 ? KIND.BRIDGE_RAIL : KIND.BRIDGE, pal) : code(KIND.VOID);
  const la = a - ISLAND_INSET, lb = b - ISLAND_INSET, wallA = la % MAZE_PITCH === 0, wallB = lb % MAZE_PITCH === 0;
  if (wallA || wallB) {
    const along = (wallA ? lb : la) % MAZE_PITCH, segment = k * 64 + Math.floor(la / MAZE_PITCH) * 8 + Math.floor(lb / MAZE_PITCH);
    const gap = along >= 3 && along <= 4 && roll(seed, zx * 977 + ia, zz * 991 + ib, segment, 41) < GAP_SHARE; // a doorway in the middle of most maze walls
    if (!gap) return code(KIND.ISLAND_WALL, pal);
  }
  return code(la % MAZE_PITCH === 3 && lb % MAZE_PITCH === 3 ? KIND.ISLAND_LIGHT : KIND.ISLAND_FLOOR, pal);
}

/** Pure function. The class of a cell inside a zone (not on a street). */
function interiorClass(seed, x, z, k) {
  const {zx, zz, u, v} = interiorOf(x, z), kind = zoneKind(seed, zx, zz), pal = paletteOf(seed, zx, zz, k, 1, 24);
  if (kind === ZONE_KIND.HALL) return hallClass(seed, zx, zz, u - STREET, v - STREET, k);
  return kind === ZONE_KIND.ATRIUM ? atriumClass(u, v, k, pal) : archipelagoClass(seed, zx, zz, u, v, k, pal);
}

/**
 * Pure function. The class of a cell on a floor.
 *
 * @param {number} seed
 * @param {number} x @param {number} z - world cell
 * @param {number} k - storey, 0 at the bottom
 * @returns {number} a cell class (see `code`)
 */
export function classAt(seed, x, z, k) {
  const du = lineOffset(x), dv = lineOffset(z), sx = isStreet(du), sz = isStreet(dv);
  if (sx && sz) return junctionClass(seed, x, z, du, dv, k);
  if (sx || sz) return streetClass(seed, x, z, du, dv, k);
  return interiorClass(seed, x, z, k);
}
