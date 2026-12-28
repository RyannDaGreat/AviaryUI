/**
 * Brightpick Mine: an old timber-framed mine network under the hills, one of the underground biomes of the map (see changes2.md).
 * A pure function of (seed, cell), like every structure.
 *
 * A grid of galleries (5 wide, 4 high, rails down the middle, a timber frame every 4 blocks, a hanging lantern every 8) on lines 16 blocks
 * apart, with junction chambers, dead ends, ore in the walls, crates and barrels, ore carts on the rails, a treasure chest at the end of
 * the west spine, and a cutting (a wide pit with a pool at its bottom) crossed by two galleries on timber trestles. A headframe on the surface
 * stands over the main shaft (cribbing, a ladder and a hanging chain lift rope) that drops into the middle junction.
 * Palette: dark oak timber, iron rail, amber lantern, grey rock. Offsets are relative to the middle (dx, dz); heights to the gallery floor level F.
 *
 * Every rail goes somewhere (owner msg 282): a line that ends in rock ends at a working face (a vein of ore, rails/haul.js), the west spine's face has a gnome miner
 * and a cart that rides the spine to an ore bin beside a station at the middle chamber, and the cutting's trestles cross where their galleries do (a cross piece).
 */
import {ID, blocks} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {ladderId} from "../structures/kit.js";
import {shapeFor, shapeForSwitch} from "../rails/pieces.js";
import {railCells, haulProp, oreFace, oreWall, oreBin} from "../rails/haul.js";

/** Half size of the footprint, the spacing of the gallery lines, and how many lines lie on each side of the middle line. */
export const MINE_HALF = 48, LINE = 16, LINES = 2;
/** The headframe over the shaft mouth reaches this far (blocks) from the plan's centre: nothing else may stand or run there (structures keep clear of it). */
export const HEADFRAME_REACH = 8;
/** Gallery floor block level, and the shallowest ground above the floor that a mine needs (blocks of rock over the ceiling and the shaft). */
export const MINE_FLOOR = 22, MINE_COVER = 14;
/** Gallery half width and air height; junction chamber half width and air height. */
const GALLERY = {half: 2, height: 4}, CHAMBER = {half: 3, height: 5};
/** Timber frame spacing along a gallery, lantern spacing, and the chance a non-spine gallery segment exists. */
const FRAME = 4, LANTERN = 8, SEGMENT_CHANCE = 0.7;
/** The cutting: middle (dx, dz), half size, depth below the floor, pool depth. The two galleries that cross it ride on trestles. */
const CUT = {x: 32, z: -32, half: 12, depth: 12, pool: 3};
/** Shaft half width, and the ring of cribbing round it. */
const SHAFT = {half: 1, lining: 2};
/** Per-cell chances (one in N) of a crate, a barrel, an ore cart, and of ore in a wall cell. */
const ONE_IN = {crate: 45, barrel: 55, cart: 70, ore: 9};
/** Hash salts. */
const SALT = {segment: 7810, decor: 7811, ore: 7812, spawn: 7813};
/** Where the treasure chest stands: in the west spine's last stretch, against the wall (its face is the vein at the end of the line). */
const CHEST = {dx: -MINE_HALF + 4, dz: 2};
/** The west spine's haul: the bin station stands this far (blocks) west of the middle (outside the junction chamber); the line's face is the spine's end. */
const BIN_DX = -CHAMBER.half - 2;
/** Blocks past the footprint that the plan's rectangle reaches, so the columns holding the ore of a face at the edge are drawn too (rails/haul.js VEIN.depth). */
const FACE_MARGIN = 3;
/** Cells of the west spine before its face that run along the vein (ore in the walls). */
const WEST_WALL_CELLS = 8;
/** Creatures that live in the galleries. */
const RESIDENTS = ["mudmaw", "gloombat", "dripfang"];

/**
 * Pure function. Whether a gallery segment is drawn by chance or by rule (before the connection test of `segmentExists`). `axis` "x" runs along x on line z = line*16,
 * "z" runs along z on line x = line*16; `seg` is floor(coordinate / 16). The two spines (line 0) are always whole; the cutting's galleries are always whole.
 *
 * @param {(a: number, b: number, c: number, d: number) => number} h - keyed hash in 0..1 (axis index, line, seg, salt)
 * @returns {{exists: boolean, always: boolean}}
 * @example rawSegment(() => 0.99, "x", 0, 1) // {exists: true, always: true} (a spine)
 * @example rawSegment(() => 0.99, "x", 1, 0) // {exists: false, always: false} (a side gallery that lost the roll)
 */
export function rawSegment(h, axis, line, seg) {
  const always = line === 0 || (axis === "x" && line === -2 && seg >= 1) || (axis === "z" && line === 2 && seg <= -2);
  return {exists: always || h(axis === "x" ? 0 : 1, line, seg, SALT.segment) < SEGMENT_CHANCE, always};
}

/** The crossings (line numbers) the grid has, and the segment numbers a line has (the outermost reach the footprint's edge: floor(-48 / 16) = -3 .. floor(48 / 16) = 3). */
const SEGMENTS = Array.from({length: 2 * LINES + 3}, (_, i) => i - LINES - 1), LINE_NUMBERS = Array.from({length: 2 * LINES + 1}, (_, i) => i - LINES);

/** Memo of liveSegments per hash function (a mine plan makes one). */
const liveCache = new WeakMap();

/**
 * Near-pure function (memoized per hash function). The gallery segments that connect to a spine: a segment drawn by chance that no other segment meets would be a rail
 * that goes nowhere (owner msg 282), so it is dropped. Two segments are joined where at least two of them meet at a crossing (that is where a chamber stands).
 *
 * @param {Function} h - keyed hash (see rawSegment)
 * @returns {Set<string>} keys "axis,line,seg" of the segments that stay
 * @example liveSegments(() => 0.99).has("x,0,0") // true
 * @example liveSegments(() => 0.99).has("x,1,0") // false
 */
export function liveSegments(h) {
  if (liveCache.has(h)) return liveCache.get(h);
  const key = (axis, line, seg) => `${axis},${line},${seg}`, parent = new Map(), roots = [];
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  for (const axis of ["x", "z"]) for (const line of LINE_NUMBERS) for (const seg of SEGMENTS) {
    const {exists, always} = rawSegment(h, axis, line, seg);
    if (!exists) continue;
    parent.set(key(axis, line, seg), key(axis, line, seg));
    if (always) roots.push(key(axis, line, seg));
  }
  for (const lz of LINE_NUMBERS) for (const lx of LINE_NUMBERS) {
    const arms = [key("x", lz, lx - 1), key("x", lz, lx), key("z", lx, lz - 1), key("z", lx, lz)].filter(k => parent.has(k));
    for (const k of arms.slice(1)) parent.set(find(k), find(arms[0]));
  }
  const live = new Set(roots.map(find)), out = new Set([...parent.keys()].filter(k => live.has(find(k))));
  liveCache.set(h, out);
  return out;
}

/**
 * Pure function. Whether a gallery segment exists and joins the network (see rawSegment, liveSegments).
 *
 * @param {(a: number, b: number, c: number, d: number) => number} h - keyed hash in 0..1 (axis index, line, seg, salt)
 * @example segmentExists(() => 0.99, "x", 0, 1) // true (a spine)
 * @example segmentExists(() => 0.99, "x", 1, 0) // false (a side gallery that lost the roll)
 */
export const segmentExists = (h, axis, line, seg) => liveSegments(h).has(`${axis},${line},${seg}`);

/**
 * Pure function. The galleries a cell lies in: `[{axis, off, u}, ...]` (off across the gallery, u along it), the x gallery first; empty outside every gallery.
 * Two entries only where a gallery crosses another without a chamber (the cutting, where the junction chambers are not drawn).
 *
 * @example galleriesAt(() => 0, 10, 1) // [{axis: "x", off: 1, u: 10}]
 * @example galleriesAt(() => 0, 5, 8) // []
 * @example galleriesAt(() => 0, 32, -32).map(g => g.axis) // ["x", "z"]
 */
export function galleriesAt(h, dx, dz) {
  const lz = Math.round(dz / LINE), lx = Math.round(dx / LINE), out = [];
  if (Math.abs(lz) <= LINES && Math.abs(dz - lz * LINE) <= GALLERY.half && segmentExists(h, "x", lz, Math.floor(dx / LINE))) out.push({axis: "x", off: dz - lz * LINE, u: dx});
  if (Math.abs(lx) <= LINES && Math.abs(dx - lx * LINE) <= GALLERY.half && segmentExists(h, "z", lx, Math.floor(dz / LINE))) out.push({axis: "z", off: dx - lx * LINE, u: dz});
  return out;
}

/**
 * Pure function. Which gallery a cell lies in: `{axis, off, u}`, or null. Crossings report the x gallery.
 *
 * @example galleryAt(() => 0, 10, 1) // {axis: "x", off: 1, u: 10}
 * @example galleryAt(() => 0, 5, 8) // null
 */
export const galleryAt = (h, dx, dz) => galleriesAt(h, dx, dz)[0] ?? null;

/**
 * Pure function. The junction chamber a cell lies in: `{lx, lz, ox, oz, arms}` or null. A chamber exists where at least two galleries meet.
 * `arms` tells which of the four galleries leave it: {w, e, n, s}.
 *
 * @example chamberAt(() => 0, 0, 0).arms // {w: true, e: true, n: true, s: true}
 * @example chamberAt(() => 0, 8, 8) // null
 */
export function chamberAt(h, dx, dz) {
  const lx = Math.round(dx / LINE), lz = Math.round(dz / LINE), ox = dx - lx * LINE, oz = dz - lz * LINE;
  if (Math.abs(lx) > LINES || Math.abs(lz) > LINES || Math.abs(ox) > CHAMBER.half || Math.abs(oz) > CHAMBER.half) return null;
  const arms = {w: segmentExists(h, "x", lz, lx - 1), e: segmentExists(h, "x", lz, lx), n: segmentExists(h, "z", lx, lz - 1), s: segmentExists(h, "z", lx, lz)};
  return Object.values(arms).filter(Boolean).length >= 2 ? {lx, lz, ox, oz, arms} : null;
}

/** Pure function. Whether a cell is inside the cutting. @example inCutting(32, -32) // true */
export const inCutting = (dx, dz) => Math.abs(dx - CUT.x) <= CUT.half && Math.abs(dz - CUT.z) <= CUT.half;

/**
 * Query. Plans a mine.
 *
 * @param {object} gen - terrain generator
 * @param {number} cx @param {number} cz - the middle
 * @param {number} surface - ground height at the middle (the shaft's mouth)
 */
export function planMine(gen, cx, cz, surface) {
  const rect = [cx - MINE_HALF - FACE_MARGIN, cz - MINE_HALF - FACE_MARGIN, cx + MINE_HALF + FACE_MARGIN, cz + MINE_HALF + FACE_MARGIN];
  const h = (a, l, s, salt) => rand01(hash3(gen.seed + salt, a * 1000 + l, s, 0));
  const kit = {cx, cz, F: MINE_FLOOR, S: surface, h};
  return {kind: "mine", rect, centre: [cx, cz], parts: [{rect, draw: b => drawGalleries(b, kit)}, {rect, draw: b => drawShaft(b, kit)}, {rect, draw: b => drawWorkings(b, kit)}], claim: [[cx - HEADFRAME_REACH, cz - HEADFRAME_REACH, cx + HEADFRAME_REACH, cz + HEADFRAME_REACH]]}; // the galleries lie under rock: only the headframe at the shaft mouth claims surface ground (structures/claims.js)
}

/** Command. Writes the cell column of a gallery or chamber: floor, carved air, timber, rails, lanterns, clutter. */
function drawCell(b, kit, x, z, dx, dz) {
  const {F, h} = kit, gals = galleriesAt(h, dx, dz), gal = gals[0] ?? null, room = chamberAt(h, dx, dz), cut = inCutting(dx, dz);
  const r = rand01(hash3(kit.cx, x, z, SALT.decor)), airTop = room ? F + CHAMBER.height : gal ? F + GALLERY.height : 0;
  if (cut) { drawCutting(b, kit, x, z, gals); return; }
  if (!gal && !room) return;
  const floor = b.get(x, F, z);
  if (floor <= 0 || !blocks[floor].solid || blocks[floor].liquid || blocks[floor].attached) b.set(x, F, z, ID.stone); // a gallery under the water table has a stone floor, not water under its rails; a hanging or standing decoration (a stalactite piece left where the ceiling was cut) is no floor
  b.fill(x, F + 1, z, x, airTop, z, 0);
  const along = room ? room.ox : gal.u, off = room ? room.oz : gal.off;
  const wide = room ? CHAMBER.half : GALLERY.half;
  if (room) {
    const corner = Math.abs(room.ox) === CHAMBER.half && Math.abs(room.oz) === CHAMBER.half;
    if (corner) { b.fill(x, F + 1, z, x, F + CHAMBER.height, z, ID.oak_log); b.set(x, F + CHAMBER.height, z, ID.oak_planks); }
    else if (Math.abs(room.ox) === CHAMBER.half || Math.abs(room.oz) === CHAMBER.half) b.set(x, airTop, z, ID.oak_planks);
    else if (room.ox === 0 && room.oz === 0) b.set(x, airTop, z, ID.hang_lantern); // hangs from the rock over the chamber (only its edge has a plank ceiling)
  } else if (((along % FRAME) + FRAME) % FRAME === 0) {
    if (Math.abs(off) === wide) b.fill(x, F + 1, z, x, F + GALLERY.height - 1, z, ID.oak_log);
    b.set(x, airTop, z, ID.oak_planks);
    if (off === 0 && ((along % LANTERN) + LANTERN) % LANTERN === 0) b.set(x, airTop - 1, z, ID.hang_lantern);
  }
  decorateFloor(b, kit, x, z, room, gal, r, dx, dz);
  decorateWalls(b, kit, x, z, wide, room, gal, off);
}

/**
 * Pure function. Whether a chamber cell carries a rail, and along which axis: [rail, alongX].
 *
 * @example chamberRail({ox: -2, oz: 0, arms: {w: true, e: false, n: false, s: false}}) // [true, true]
 * @example chamberRail({ox: 1, oz: 1, arms: {w: true, e: true, n: true, s: true}}) // [false, false]
 */
function chamberRail({ox, oz, arms}) {
  const onX = oz === 0 && (ox < 0 ? arms.w : ox > 0 ? arms.e : arms.w || arms.e), onZ = ox === 0 && (oz < 0 ? arms.n : oz > 0 ? arms.s : arms.n || arms.s);
  return [onX || onZ, onX];
}

/**
 * Pure function. The rail piece in the middle of a junction chamber, for the galleries that leave it: a cross, a tee, a curve or a straight.
 *
 * @example armsPiece({w: true, e: true, n: true, s: true}) // "track_cross"
 * @example armsPiece({w: true, e: true, n: false, s: true}) // "track_tee_n0"
 * @example armsPiece({w: true, e: false, n: true, s: false}) // "track_wn"
 */
export function armsPiece({w, e, n, s}) {
  const dirs = [n && 0, e && 1, s && 2, w && 3].filter(d => d !== false);
  return dirs.length > 2 ? shapeForSwitch(dirs, 0) : shapeFor(dirs);
}

/**
 * Pure function. Which way a gallery rail cell's line ends: the direction (0 n, 1 e, 2 s, 3 w) toward the rock when the next cell along the rail that way is neither gallery, chamber nor
 * cutting, else -1. That cell gets a buffer beam instead of a rail (see decorateFloor) and the rock behind it a vein of ore (drawWorkings): the line ends at a working face.
 *
 * @param {(a: number, b: number, c: number, d: number) => number} h - keyed hash (see segmentExists)
 * @param {{axis: string, off: number, u: number}} gal - the gallery of the cell
 * @param {number} dx @param {number} dz - the cell's offset from the middle
 * @example endDirection(() => 0, {axis: "x", off: 0, u: 5}, 5, 0) // -1: the neighbours are gallery cells too
 * @example endDirection(() => 0.99, {axis: "x", off: 0, u: 20}, 20, 16) // 1: on a side line (z = 16) the segments around cell 20 do not exist
 */
export function endDirection(h, gal, dx, dz) {
  const ahead = (ax, az) => {
    const x = dx + ax, z = dz + az;
    if (Math.abs(x) > MINE_HALF || Math.abs(z) > MINE_HALF) return false; // the mine ends at its footprint (the decline of the deep line, rails/lines.js, starts on the east spine's last cell, replacing its buffer beam and the ore behind it)
    return !!(galleryAt(h, x, z) || chamberAt(h, x, z)) || inCutting(x, z);
  };
  const [back, forward, dirBack, dirForward] = gal.axis === "x" ? [ahead(-1, 0), ahead(1, 0), 3, 1] : [ahead(0, -1), ahead(0, 1), 0, 2];
  return !forward ? dirForward : !back ? dirBack : -1;
}

/** Pure function. Whether a gallery rail cell is the last of its line. @example railEnds(() => 0, {axis: "x", off: 0, u: 5}, 5, 0) // false */
export const railEnds = (h, gal, dx, dz) => endDirection(h, gal, dx, dz) >= 0;

/** Pure function. Whether a cell (offset from the middle) is on the west spine's haul line: the rails the miner's cart rides. @example onHaul(-20, 0) // true @example onHaul(-4, 0) // false (the chamber) */
const onHaul = (dx, dz) => dz === 0 && dx >= -MINE_HALF && dx <= BIN_DX;

/** Command. Rails down the middle, with an ore cart, crates and barrels on the floor. The last cell of a line that ends in rock is a buffer beam (an oak log): a cart that reaches it stops there (rails/cart.js brakes it before). The west spine is the haul line: no ore cart block stands on it (the miner's cart rides it) and it ends at a station. */
function decorateFloor(b, kit, x, z, room, gal, r, dx, dz) {
  const [rail, alongX] = room ? chamberRail(room) : [gal.off === 0, gal.axis === "x"];
  if (!room && rail && railEnds(kit.h, gal, dx, dz)) { b.set(x, kit.F + 1, z, ID.oak_log); return; }
  if (room && room.ox === 0 && room.oz === 0) b.set(x, kit.F + 1, z, ID[armsPiece(room.arms)]); // the middle of a junction chamber is a switch (rails/pieces.js)
  else if (!room && onHaul(dx, dz) && dx === BIN_DX) b.set(x, kit.F + 1, z, ID.track_station_x); // the bin station of the west spine
  else if (rail) b.set(x, kit.F + 1, z, r < 1 / ONE_IN.cart && !onHaul(dx, dz) ? ID.mine_cart : alongX ? ID.mine_rail_x : ID.mine_rail_z);
  else if (r < 1 / ONE_IN.crate) b.set(x, kit.F + 1, z, ID.crate);
  else if (r > 1 - 1 / ONE_IN.barrel) b.set(x, kit.F + 1, z, ID.barrel);
}

/** Command. Ore in the rock beside a gallery. Only stone is replaced. */
function decorateWalls(b, kit, x, z, wide, room, gal, off) {
  const side = room ? Math.max(Math.abs(room.ox), Math.abs(room.oz)) === wide : Math.abs(off) === wide;
  if (!side) return;
  const dirs = gal ? (gal.axis === "x" ? [[0, Math.sign(off)]] : [[Math.sign(off), 0]]) : [];
  for (const [ax, az] of dirs) for (let y = kit.F + 1; y <= kit.F + 3; y++) {
    const wx = x + ax, wz = z + az, r = rand01(hash3(kit.cx, wx, y * 4 + wz, SALT.ore));
    if (r * ONE_IN.ore < 1 && b.get(wx, y, wz) === ID.stone) b.set(wx, y, wz, r * ONE_IN.ore < 0.35 ? ID.iron_ore : ID.coal_ore);
  }
}

/**
 * Command. One cell of the cutting: a pit carved from the floor down, a pool at the bottom, and where a gallery crosses it a trestle:
 * a plank deck with rails and fences, on log posts every 8 blocks with cross braces. Where two galleries cross on the deck the rails meet in a cross piece.
 */
function drawCutting(b, kit, x, z, gals) {
  const {F} = kit, bottom = F - CUT.depth;
  b.fill(x, bottom + 1, z, x, F + GALLERY.height + 3, z, 0);
  b.set(x, bottom, z, ID.stone);
  b.fill(x, bottom + 1, z, x, bottom + CUT.pool, z, ID.water_8);
  if (!gals.length) return;
  b.set(x, F, z, ID.oak_planks);
  const onRail = gals.filter(g => g.off === 0);
  if (onRail.length > 1) b.set(x, F + 1, z, ID.track_cross);
  else if (onRail.length) b.set(x, F + 1, z, onRail[0].axis === "x" ? ID.mine_rail_x : ID.mine_rail_z);
  else if (gals.some(g => Math.abs(g.off) === GALLERY.half)) b.set(x, F + 1, z, ID.fence);
  for (const {off, u} of gals) {
    if (Math.abs(off) === GALLERY.half && ((u % 8) + 8) % 8 === 0) b.fill(x, bottom + 1, z, x, F - 1, z, ID.oak_log);
    if (((u % 8) + 8) % 8 === 0 && Math.abs(off) < GALLERY.half) b.set(x, F - 5, z, ID.oak_planks);
  }
}

/** Command. Every gallery cell of this column, plus the treasure beside the west spine's face and the residents. */
function drawGalleries(b, kit) {
  const {cx, cz} = kit;
  for (let z = Math.max(b.z0, cz - MINE_HALF); z <= Math.min(b.z1, cz + MINE_HALF); z++) for (let x = Math.max(b.x0, cx - MINE_HALF); x <= Math.min(b.x1, cx + MINE_HALF); x++) drawCell(b, kit, x, z, x - cx, z - cz);
  b.set(cx + CHEST.dx, kit.F + 1, cz + CHEST.dz, ID.vault_chest);
  for (let lz = -LINES; lz <= LINES; lz++) for (let lx = -LINES; lx <= LINES; lx++) {
    const rn = kit.h(2, lx * 10 + lz, 0, SALT.spawn), room = chamberAt(kit.h, lx * LINE, lz * LINE);
    if (room && !inCutting(lx * LINE, lz * LINE) && rn < 0.55) b.spawn(RESIDENTS[Math.floor(rn * 100) % RESIDENTS.length], cx + lx * LINE + 0.5, kit.F + 1, cz + lz * LINE + 2.5);
  }
}

/**
 * Command. The workings of this column: a vein of ore (a working face) in the rock behind every buffer beam, ore in the walls along the west spine's last stretch, and on the
 * west spine the ore bin at its station and the miner's cart prop (face to bin, 40-odd blocks of the real rails). Cells up to FACE_MARGIN around the column are looked at, since a vein
 * reaches into the next column.
 */
function drawWorkings(b, kit) {
  const {cx, cz, F, h} = kit, y = F + 1, m = FACE_MARGIN;
  for (let z = Math.max(cz - MINE_HALF, b.z0 - m); z <= Math.min(cz + MINE_HALF, b.z1 + m); z++) for (let x = Math.max(cx - MINE_HALF, b.x0 - m); x <= Math.min(cx + MINE_HALF, b.x1 + m); x++) {
    const gal = galleryAt(h, x - cx, z - cz);
    if (!gal || gal.off || chamberAt(h, x - cx, z - cz) || inCutting(x - cx, z - cz)) continue;
    const dir = endDirection(h, gal, x - cx, z - cz);
    if (dir < 0) continue;
    oreFace(b, [x, z], dir, y, kit.cx + x);
    if (z === cz && x < cx) oreWall(b, Array.from({length: WEST_WALL_CELLS}, (_, i) => [x + WEST_WALL_CELLS - 1 - i, z]), y, kit.cx, GALLERY.half + 1); // the west spine runs along its vein (ore in the gallery walls)
  }
  const spine = Array.from({length: BIN_DX + MINE_HALF}, (_, i) => [cx - MINE_HALF + 1 + i, cz]), route = {path: spine, heights: spine.map(() => y)}; // from the last rail cell at the face (the buffer beam is the cell west of it) to the bin station
  oreBin(b, route);
  b.prop("cart", spine[0][0] + 0.5, y, spine[0][1] + 0.5, haulProp(railCells(route)));
}

/** Command. The main shaft from the middle chamber up to the surface: cribbing rings, a ladder, a rope; and the headframe over its mouth. */
function drawShaft(b, kit) {
  const {cx, cz, F, S} = kit, R = SHAFT.lining, top = S + 8;
  const at = (dx, y, dz, id) => b.set(cx + dx, y, cz + dz, id);
  for (let y = F + 1; y <= S; y++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const ring = Math.max(Math.abs(dx), Math.abs(dz)) === R, floorRow = y === F + 1; // the floor row keeps the chamber's rails: the switch in the middle and the four arms (the ladder starts above them)
    if (!ring) { if (!floorRow) at(dx, y, dz, 0); }
    else if (y > F + CHAMBER.height || (dx === -R && dz === 0 && !floorRow)) at(dx, y, dz, (y - F) % FRAME === 0 ? ID.oak_log : ID.oak_planks);
  }
  for (let y = F + 2; y <= S + 1; y++) at(-SHAFT.half, y, 0, ladderId(1));
  for (const [dx, dz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) b.fill(cx + dx, S + 1, cz + dz, cx + dx, top, cz + dz, ID.oak_log);
  for (let d = -R; d <= R; d++) for (const e of [-R, R]) { at(d, top, e, ID.oak_planks); at(e, top, d, ID.oak_planks); }
  for (let d = -R + 1; d < R; d++) for (const e of [-R, R]) { at(d, S + 1, e, ID.fence); at(e, S + 1, d, ID.fence); }
  b.fill(cx + 1, top - 3, cz, cx + 1, top - 1, cz, ID.chain);
  at(1, top, 0, ID.oak_planks);
}
