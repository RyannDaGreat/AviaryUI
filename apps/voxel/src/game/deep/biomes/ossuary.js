/**
 * Ossuary (owner msg 301: "make each one special"): a catacomb. Before, it was a plain cave with bone-block walls and bone piles. Now it has a plan:
 *
 *  - the Skull Hall in the middle: a round hall HALL_SHARE of the lens radius wide, a dome over it, walls and roof of skulls, six bone piers, braziers of teal fire, and against
 *    one wall a bone throne on a stepped dais with a bone chest in front of it. The Necromancer holds the throne (bestiary/underground/ossuary.js).
 *  - round it, the maze: bone-walled corridors three blocks wide on a grid of PITCH blocks, a perfect maze in blocks of MAZE_BLOCK x MAZE_BLOCK cells joined by two doors per edge.
 *    Burial niches with a skull in them line the walls, junctions now and then hold a brazier, and one dead end in HOARD_ONE_IN holds a bone chest (taking from it wakes skeletons).
 *  - a nave: a five block wide straight avenue from the hall's gate on the side opposite the throne out through the maze, so you see the throne from the door.
 *    Two more gates lead into the hall from the sides.
 *  - the outer ring of the maze is ruined: its walls are the cave's own rock (RUIN), so the province's caves break into it and the maze has real doors from outside.
 *
 * Shape class H (as the Column Hall): the plan gives each column a kind (open air, solid, ruin or nothing), a floor and a roof relative to the lens middle, and the shaper cuts
 * them. Everything is a pure function of the world position and the lens (its true middle, radius and hash), so every slab and window builds the same thing: the maze comes
 * from hashes of its block, the set pieces from the lens hash, and decorateColumn writes the marked cells (chests, braziers, the throne's cushion, niche skulls) from the plan.
 * The hall's axes are cardinal (throne, gates, nave) so blocks line up; only the dome and the wall ring are round.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01, rng} from "../../noise.js";
import {eachSpan, warpFor, warpedOrigin} from "./field.js";
import {AREA, AIR, FORCE_AIR, FORCE_ROCK, GROUPS, PAD, SIDE, bigPlace, columnPos, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";

/** Kinds of a plan column: nothing (the cave's own value), open air from floor to roof, solid rock (wall, pier, hall ring), ruin (a wall the cave's own rock replaces). */
export const KIND = {none: 0, open: 1, solid: 2, ruin: 3};
/** Zones of a plan column, for the wall paint: maze, hall, throne dais, pier. */
export const ZONE = {none: 0, maze: 1, hall: 2, dais: 3, pier: 4};
/** Marks of a plan column, for decorateColumn: what stands on its floor. */
export const MARK = {none: 0, brazier: 1, chest: 2, seat: 3, niche: 4};

/** The maze: a cell is a room of ROOM x ROOM blocks and a wall slot of PITCH - ROOM blocks beside it; blocks of MAZE_BLOCK x MAZE_BLOCK cells are carved on their own. */
const PITCH = 5, ROOM = 3, MAZE_BLOCK = 8;
/** Bits of a cell's passages: open to the east (+x) neighbour, open to the north (+z) neighbour. */
const EAST = 1, NORTH = 2;
/** Salts of the maze and layout hashes. */
const SALT = {maze: 9431, door: 9432, niche: 9433, chest: 9434, lamp: 9435, lens: 9436};
/** Technical limit: the carved maze blocks are remembered (64 bytes each) and the memory stops at this many; the oldest half is dropped. */
const MAZE_CACHE_MAX = 4096;

/** Floor of the whole place, blocks under the lens middle; corridor height; the extra block over the middle line of a corridor (a barrel vault). */
const FLOOR_REL = -14, CORRIDOR_H = 4, VAULT = 1;
/** Rock kept under the floor and over the roof so the province's own caves do not open into the place; the least air a column needs to be carved; the height of a niche. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3, LEAST_AIR = 2, NICHE_H = 2;
/** The hall: share of the lens radius, thickness of its ring wall, wall height at the rim of the floor, extra height at the middle (the dome). */
const HALL_SHARE = 0.42, HALL_WALL = 3, HALL_SIDE_H = 20, DOME_H = 14;
/** Gates and nave: half width, height, how far a gate's court reaches past the ring, the nave's height. */
const GATE_HALF = 2, GATE_H = 7, COURT = 5, NAVE_H = 6;
/** The maze ends at MAZE_TO of the radius; from RUIN_FROM on its walls are ruined. */
const RUIN_FROM = 0.8, MAZE_TO = 0.96;
/** Piers: how far out (share of the hall radius), radius in blocks. Braziers stand this many blocks nearer the middle than their pier, and every BRAZIER_EVERY blocks along the nave. */
const PIER_AT = 0.58, PIER_R = 2.3, LAMP_BACK = 3.5, NAVE_LAMP_EVERY = 8;
/** Gap between the front of the throne and the hall wall, in blocks. */
const THRONE_BACK = 7;
/** A dead end holds a chest at one in HOARD_ONE_IN; a junction holds a brazier at one in JUNCTION_LAMP_ONE_IN; a wall slot holds a niche at one in NICHE_ONE_IN. */
const HOARD_ONE_IN = 14, JUNCTION_LAMP_ONE_IN = 10, NICHE_ONE_IN = 2;
/** Floor decoration chances per floor cell: a skull, then (cumulative) a pile of bones. */
const SKULL_CHANCE = 0.006, BONES_CHANCE = 0.04;
/** The floor of the hall has a ring of bone block every RING_EVERY blocks from the middle. */
const RING_EVERY = 6;
/** The four cardinal directions [dx, dz]: the throne's side and the gates are one of these. */
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const floorDiv = (a, n) => Math.floor(a / n), mod = (a, n) => ((a % n) + n) % n;

const mazeCache = new Map();

/**
 * Query (memoized, reads the seeded hash). The carved passages of one maze block: for each cell (index j * MAZE_BLOCK + i, i east, j north) the bits EAST and NORTH of the passages
 * from it to its east and north neighbours. Inside the block it is a perfect maze (a depth first carve); the last column and row each have two doors to the next block, so the blocks
 * join in loops and every cell of the whole maze can be reached.
 *
 * @param {number} seed @param {number} bi @param {number} bj - the block's coordinates (cell coordinates divided by MAZE_BLOCK, rounded down)
 * @returns {Uint8Array} MAZE_BLOCK * MAZE_BLOCK passage bits
 * @example mazeBlock(1, 0, 0).length // 64
 * @example mazeBlock(1, 0, 0) === mazeBlock(1, 0, 0) // true
 * @example mazeBlock(1, 0, 0).filter(b => b & 1).length + mazeBlock(1, 0, 0).filter(b => b & 2).length >= 63 // true: 63 inside passages plus the doors
 */
export function mazeBlock(seed, bi, bj) {
  const key = `${seed}/${bi}/${bj}`;
  let bits = mazeCache.get(key);
  if (bits) return bits;
  const n = MAZE_BLOCK, r = rng(hash3(seed + SALT.maze, bi, bj, 1)), seen = new Uint8Array(n * n), stack = [Math.floor(r() * n * n)];
  bits = new Uint8Array(n * n);
  seen[stack[0]] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1], ci = c % n, cj = (c - ci) / n, options = [];
    if (ci + 1 < n && !seen[c + 1]) options.push([c + 1, EAST, c]);
    if (ci > 0 && !seen[c - 1]) options.push([c - 1, EAST, c - 1]);
    if (cj + 1 < n && !seen[c + n]) options.push([c + n, NORTH, c]);
    if (cj > 0 && !seen[c - n]) options.push([c - n, NORTH, c - n]);
    if (!options.length) { stack.pop(); continue; }
    const [next, bit, owner] = options[Math.floor(r() * options.length)];
    bits[owner] |= bit; seen[next] = 1; stack.push(next);
  }
  const doors = hash3(seed + SALT.door, bi, bj, 2);
  for (const [k, shift] of [[0, 0], [1, 4], [2, 8], [3, 12]]) {
    const at = (doors >>> shift) % n;
    if (k < 2) bits[at * n + n - 1] |= EAST; else bits[(n - 1) * n + at] |= NORTH;
  }
  if (mazeCache.size >= MAZE_CACHE_MAX) for (const old of [...mazeCache.keys()].slice(0, MAZE_CACHE_MAX / 2)) mazeCache.delete(old);
  mazeCache.set(key, bits);
  return bits;
}

/**
 * Query. The passage bits of the maze cell (ci, cj) (cells are PITCH blocks wide, cell 0 starts at block 0).
 *
 * @param {number} seed @param {number} ci @param {number} cj
 * @returns {number} EAST and NORTH bits
 * @example passages(1, 0, 0) === passages(1, 0, 0) // true
 */
export const passages = (seed, ci, cj) => mazeBlock(seed, floorDiv(ci, MAZE_BLOCK), floorDiv(cj, MAZE_BLOCK))[mod(cj, MAZE_BLOCK) * MAZE_BLOCK + mod(ci, MAZE_BLOCK)];

/** Query. Whether cell (ci, cj) opens to its east neighbour. @example openEast(1, 3, 4) === openEast(1, 3, 4) // true */
export const openEast = (seed, ci, cj) => (passages(seed, ci, cj) & EAST) !== 0;
/** Query. Whether cell (ci, cj) opens to its north (+z) neighbour. @example openNorth(1, 3, 4) === openNorth(1, 3, 4) // true */
export const openNorth = (seed, ci, cj) => (passages(seed, ci, cj) & NORTH) !== 0;

/**
 * Query. How many neighbours a maze cell opens to (1 is a dead end, 3 or 4 a junction).
 *
 * @example degree(1, 0, 0) >= 1 // true: the maze has no sealed cell
 */
export const degree = (seed, ci, cj) => +openEast(seed, ci, cj) + +openEast(seed, ci - 1, cj) + +openNorth(seed, ci, cj) + +openNorth(seed, ci, cj - 1);

/**
 * Pure function. The height of the throne set piece over the hall floor at a place in its frame: `u` blocks from the seat's front toward the wall (negative: in front of it), `v`
 * blocks to its side. Three dais steps, a seat with arms, and a tall back that sweeps down at its sides with two spikes.
 *
 * @param {number} u @param {number} v
 * @returns {number} blocks of solid over the floor (0: none)
 * @example throneRise(-8, 0) // 1 (the bottom step)
 * @example throneRise(-3, 0) // 3 (the dais top, where the chest stands)
 * @example throneRise(1, 0) // 4 (the seat)
 * @example throneRise(1, 2) // 5 (an arm)
 * @example throneRise(4, 0) // 11 (the back)
 * @example throneRise(3, 1) // 13 (a spike)
 * @example throneRise(-20, 0) // 0
 */
export function throneRise(u, v) {
  const av = Math.abs(v);
  let h = 0;
  if (u >= -8 && u <= 6 && av <= 10) h = 1;
  if (u >= -6 && u <= 6 && av <= 8) h = 2;
  if (u >= -4 && u <= 6 && av <= 6) h = 3;
  if (u >= 0 && u <= 2) h = av <= 1 ? 4 : av === 2 ? 5 : h;
  if (u >= 3 && u <= 6) h = Math.max(h, u === 3 && av === 1 ? 13 : [11, 11, 9, 7, 5][av] ?? 0);
  return h;
}

/**
 * Pure function. The throne's frame: for a cardinal direction (index into DIRS) and the offset (dx, dz) from the hall's middle, `a` is the distance along the throne's axis
 * and `v` the signed distance across it; `u` is `a` measured from the seat's front.
 *
 * @param {number} dir - 0..3 @param {number} H - hall radius @param {number} dx @param {number} dz
 * @returns {{a: number, u: number, v: number}}
 * @example throneFrame(0, 40, 33, 0) // {a: 33, u: 0, v: -0}
 * @example throneFrame(1, 40, 2, 30).v // -2
 */
export function throneFrame(dir, H, dx, dz) {
  const [ex, ez] = DIRS[dir], a = dx * ex + dz * ez;
  return {a, u: a - (H - THRONE_BACK), v: -dx * ez + dz * ex};
}

/**
 * Pure function of the lens. The layout of one Ossuary: its true middle (integer blocks), radius, hall radius, the throne's direction, the piers, and the marks (what stands where,
 * as offsets from the middle). Everything the plan needs that is not a per-column number.
 *
 * @param {{r: number, h: number}} blob - the blobOf record (radius, hash) @param {number[]} origin - [x, z] the lens's true middle (field.js warpedOrigin)
 * @returns {{cx: number, cz: number, R: number, H: number, dir: number, piers: number[][], marks: Map<number, number>}}
 * @example layoutOf({r: 100, h: 7}, [10.4, -20.6]).H // 42
 * @example layoutOf({r: 100, h: 7}, [10.4, -20.6]).cx // 10
 * @example layoutOf({r: 100, h: 7}, [0, 0]).piers.length // 6
 */
export function layoutOf(blob, [ox, oz]) {
  const H = Math.round(HALL_SHARE * blob.r), dir = Math.floor(rand01(hash3(blob.h, SALT.lens, 0, 0)) * DIRS.length), marks = new Map(), piers = [];
  const at = (dx, dz, mark) => marks.set(markKey(dx, dz), mark);
  const [ex, ez] = DIRS[dir];
  for (const [u, v, mark] of [[1, 0, MARK.seat], [-3, 0, MARK.chest], [-3, 5, MARK.brazier], [-3, -5, MARK.brazier]]) {
    const a = u + H - THRONE_BACK;
    at(a * ex - v * ez, a * ez + v * ex, mark);
  }
  for (let j = 0; j < 8; j++) {
    const angle = (dir * 2 + j) * Math.PI / 4, c = Math.cos(angle), s = Math.sin(angle);
    if (j !== 0 && j !== 4) { // no pier behind the throne's axis nor on the nave's: you look down the nave at the throne
      const px = Math.round(c * PIER_AT * H), pz = Math.round(s * PIER_AT * H), pr = Math.hypot(px, pz);
      piers.push([px, pz]);
      at(Math.round(px * (1 - LAMP_BACK / pr)), Math.round(pz * (1 - LAMP_BACK / pr)), MARK.brazier);
    }
    if (j % 2) at(Math.round(c * (H - 1)), Math.round(s * (H - 1)), MARK.brazier); // a brazier on the wall at each diagonal (the gates and the throne have the axes)
  }
  return {cx: Math.floor(ox), cz: Math.floor(oz), R: blob.r, H, dir, piers, marks};
}

/**
 * Pure function. The height of the hall's roof over its floor at distance D from the middle: a round dome, HALL_SIDE_H at the wall and DOME_H more in the middle.
 *
 * @param {number} D @param {number} H - hall radius
 * @example domeTop(0, 40) // 34
 * @example domeTop(40, 40) // 20
 */
export const domeTop = (D, H) => HALL_SIDE_H + Math.round(DOME_H * Math.sqrt(Math.max(0, 1 - (D / H) ** 2)));

/** Pure function. The key of an offset from the lens middle in a layout's marks. @example markKey(0, 0) === markKey(0, 0) // true */
const markKey = (dx, dz) => (dx + 1024) * 2048 + dz + 1024;

/**
 * Command (fills `out`). The plan of one column cell at world position (x, z) in the lens `lay`: its kind, the height of its roof over the floor (`top`), how far a dais or throne
 * lifts its floor (`rise`), its zone, whether the floor has a bone ring, its mark and whether it is a niche. Heights are not yet fitted to the lens's room (the plan does that).
 *
 * @param {number} seed @param {ReturnType<typeof layoutOf>} lay @param {number} x @param {number} z
 * @param {{kind: number, top: number, rise: number, zone: number, ring: number, mark: number, niche: number}} out - overwritten
 * @example const o = {}; cellPlan(1, layoutOf({r: 100, h: 7}, [0, 0]), 0, 0, o); o.kind === KIND.open && o.zone === ZONE.hall // true: the middle of the hall
 * @example const o = {}; cellPlan(1, layoutOf({r: 100, h: 7}, [0, 0]), 400, 0, o); o.kind // 0: outside the lens
 */
export function cellPlan(seed, lay, x, z, out) {
  const {cx, cz, R, H, dir} = lay, dx = x - cx, dz = z - cz, D = Math.hypot(dx, dz);
  Object.assign(out, {kind: KIND.none, top: 0, rise: 0, zone: ZONE.none, ring: 0, mark: lay.marks.get(markKey(dx, dz)) ?? MARK.none, niche: 0});
  if (D > R * MAZE_TO) { out.mark = MARK.none; return; }
  if (D < H) { // the hall
    for (const [px, pz] of lay.piers) if (Math.hypot(dx - px, dz - pz) < PIER_R) { Object.assign(out, {kind: KIND.solid, top: domeTop(D, H), zone: ZONE.pier, mark: MARK.none}); return; }
    const {u, v} = throneFrame(dir, H, dx, dz), rise = throneRise(u, v);
    Object.assign(out, {kind: KIND.open, top: domeTop(D, H), rise, zone: rise ? ZONE.dais : ZONE.hall, ring: Math.round(D) % RING_EVERY === 0 ? 1 : 0});
    return;
  }
  const gate = gateAt(lay, dx, dz, D);
  if (gate) { Object.assign(out, {kind: KIND.open, top: gate.top, zone: D <= H + 1 ? ZONE.hall : ZONE.maze, mark: gate.lamp ? MARK.brazier : MARK.none}); return; }
  if (D < H + HALL_WALL) { Object.assign(out, {kind: KIND.solid, top: HALL_SIDE_H, zone: D <= H + 1 ? ZONE.hall : ZONE.maze, mark: MARK.none}); return; }
  mazePlan(seed, lay, x, z, D, out);
}

/**
 * Pure function. Whether the column at offset (dx, dz) lies in a gate or the nave, and how high its roof is (and whether a nave lamp stands there). Three gates lead into the hall:
 * the two on the throne's sides and the nave, opposite it; each has a court outside the ring, the nave runs on out through the maze.
 *
 * @param {ReturnType<typeof layoutOf>} lay @param {number} dx @param {number} dz @param {number} D - distance from the middle
 * @returns {{top: number, lamp: boolean}|null}
 * @example gateAt({H: 40, R: 100, dir: 0}, -41, 0, 41).top // 7: the nave's gate is opposite the throne (direction 0 is +x)
 * @example gateAt({H: 40, R: 100, dir: 0}, 41, 0, 41) // null: no gate behind the throne
 */
export function gateAt({H, R, dir}, dx, dz, D) {
  for (const turn of [1, 2, 3]) {
    const [gx, gz] = DIRS[(dir + turn) % 4], a = dx * gx + dz * gz, t = Math.abs(-dx * gz + dz * gx), nave = turn === 2;
    if (a <= 0 || t > GATE_HALF || D < H - 1 || a > (nave ? R * MAZE_TO : H + HALL_WALL + COURT)) continue;
    if (nave && a > H + HALL_WALL) return {top: NAVE_H + (t === 0 ? VAULT : 0), lamp: t === GATE_HALF && (a - H - HALL_WALL) % NAVE_LAMP_EVERY === NAVE_LAMP_EVERY / 2};
    return {top: t === GATE_HALF ? GATE_H - 1 : GATE_H, lamp: false};
  }
  return null;
}

/**
 * Command (fills `out`). The plan of a maze column: a room, a passage or a wall of the cell grid, with niches in the walls, chests in some dead ends and braziers at some junctions.
 *
 * @param {number} seed @param {ReturnType<typeof layoutOf>} lay @param {number} x @param {number} z @param {number} D - distance from the middle @param {object} out
 */
function mazePlan(seed, lay, x, z, D, out) {
  const ci = floorDiv(x, PITCH), cj = floorDiv(z, PITCH), lx = mod(x, PITCH), lz = mod(z, PITCH), inX = lx < ROOM, inZ = lz < ROOM;
  const open = inX && inZ || (!inX && inZ && openEast(seed, ci, cj)) || (inX && !inZ && openNorth(seed, ci, cj));
  const top = CORRIDOR_H + ((inX && lx === 1) || (inZ && lz === 1) ? VAULT : 0);
  out.zone = ZONE.maze;
  if (open) {
    out.kind = KIND.open; out.top = top;
    if (inX && inZ && lx === 1 && lz === 1 && D < lay.R * RUIN_FROM) {
      const deg = degree(seed, ci, cj), roll = rand01(hash3(seed + SALT.chest, ci, cj, 0));
      if (deg === 1 && roll < 1 / HOARD_ONE_IN) out.mark = MARK.chest;
      else if (deg >= 3 && rand01(hash3(seed + SALT.lamp, ci, cj, 0)) < 1 / JUNCTION_LAMP_ONE_IN) out.mark = MARK.brazier;
    }
    return;
  }
  out.kind = D > lay.R * RUIN_FROM ? KIND.ruin : KIND.solid; out.top = top;
  // a niche: in the middle of a closed wall slot, on one side of it only (so it never joins two corridors)
  const slotX = !inX && inZ && lz === 1, slotZ = inX && !inZ && lx === 1;
  if ((slotX || slotZ) && out.kind === KIND.solid) {
    const roll = hash3(seed + SALT.niche, ci, cj, slotX ? 0 : 1), side = slotX ? lx === 3 : lz === 3;
    if (rand01(roll) < 1 / NICHE_ONE_IN && side === ((roll >>> 20) % 2 === 0)) { out.niche = 1; out.mark = MARK.niche; }
  }
}

export const OSSUARY = {
  id: "ossuary", name: "Ossuary", layer: "glowcap", danger: 3,
  place: bigPlace(GROUPS.mo_nook.id, [90, 140], 46, [-330, -720], [-230, -820]),
  /**
   * Query (reads the seeded hashes and the warp). The per-column plan, see the file header.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, warp = warpFor(D.seed), lays = new Map(), cell = {};
    const p = {owner: OSSUARY.id, mid: new Int16Array(AREA), kind: new Uint8Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), zone: new Uint8Array(AREA), ring: new Uint8Array(AREA), mark: new Uint8Array(AREA), niche: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      const b = col.blob[i];
      if (!lays.has(b.h)) lays.set(b.h, layoutOf(b, warpedOrigin(warp, b.x, b.z)));
      const [x, z] = columnPos(ctx, k), room = spanRoom(col, i);
      cellPlan(D.seed, lays.get(b.h), x, z, cell);
      if (!cell.kind) return;
      const base = Math.max(FLOOR_REL, -(room.down - FLOOR_SEAL - 1)), floor = base + cell.rise, roof = Math.min(base + cell.top, room.up - ROOF_SEAL - 1);
      if (roof - floor < LEAST_AIR) return;
      p.mid[k] = col.mid[i]; p.kind[k] = cell.kind; p.floor[k] = floor; p.roof[k] = roof; p.zone[k] = cell.zone; p.ring[k] = cell.ring; p.mark[k] = cell.mark; p.niche[k] = cell.niche;
    });
    return p;
  },
  /** Pure function. A new cave value: air from floor to roof in an open column, rock round a solid one (a niche is air a block deep), the province's value in a ruin or where the plan is empty. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const kind = plan.kind[k];
    if (!kind || kind === KIND.ruin || col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel < floor - FLOOR_SEAL || rel > roof + ROOF_SEAL) return v;
    if (kind === KIND.open) return rel >= floor && rel <= roof ? FORCE_AIR : Math.min(v, FORCE_ROCK);
    if (plan.niche[k] && rel > floor && rel <= floor + NICHE_H) return FORCE_AIR;
    return Math.min(v, FORCE_ROCK);
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): the maze is bone blocks with a row of skulls every fourth block up, crypt brick underfoot; the hall is skulls in rows
   * with a band of bone, a bone ring in its floor; the dais and the throne are bone; the piers alternate skulls and bone.
   *
   * @example OSSUARY.wall({y: -299, r: 0.5, floor: false, ceiling: false}, 3, 0, 0, 1, {zone: Uint8Array.of(ZONE.hall), ring: Uint8Array.of(0)}, 0) === ID.skull_wall // true
   * @example OSSUARY.wall({y: -300, r: 0.5, floor: true, ceiling: false}, 3, 0, 0, 1, {zone: Uint8Array.of(ZONE.maze), ring: Uint8Array.of(0)}, 0) === ID.dg_crypt_brick // true
   * @example OSSUARY.wall({y: -299, r: 0.5, floor: false, ceiling: false}, 3, 0, 0, 1, {zone: Uint8Array.of(ZONE.pier), ring: Uint8Array.of(0)}, 0) === ID.skull_wall // true
   */
  wall(c, code, wx, wz, seed, plan, k) {
    switch (plan?.zone[k] ?? ZONE.none) {
      case ZONE.maze:
        if (c.floor) return c.r < 0.2 ? ID.bone_block : ID.dg_crypt_brick;
        return !c.ceiling && c.y % 4 === 0 ? ID.skull_wall : c.r < 0.08 ? ID.dg_crypt_brick : ID.bone_block;
      case ZONE.hall:
        if (c.floor) return plan.ring[k] ? ID.bone_block : ID.dg_crypt_brick;
        return c.y % 5 === 0 && !c.ceiling ? ID.bone_block : ID.skull_wall;
      case ZONE.dais: return c.floor && c.r < 0.15 ? ID.dg_crypt_brick : ID.bone_block;
      case ZONE.pier: return c.y % 2 ? ID.skull_wall : ID.bone_block;
      default: return c.r < 0.3 ? ID.bone_block : 0;
    }
  },
  /** Command. Bones and now and then a skull on the floor. */
  decorate(env, {x, y, z, c, floor, r}) {
    if (c !== AIR || !floor) return;
    if (r < SKULL_CHANCE) put(env, x, y, z, ID.dg_skull);
    else if (r < BONES_CHANCE) put(env, x, y, z, ID.dg_bones);
  },
  /** Command. Writes what the plan marks: chests, braziers, the throne's cushion and the skull in each niche, one block over the floor of the marked column. */
  decorateColumn(env) {
    const plan = env.ctx.plans.find(p => p?.owner === OSSUARY.id);
    if (!plan) return;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const k = (z + PAD) * SIDE + (x + PAD), mark = plan.mark[k];
      if (!mark) continue;
      const y = plan.mid[k] + plan.floor[k] + (mark === MARK.niche ? 1 : 0);
      put(env, x, y, z, MARK_BLOCK[mark]);
    }
  },
  /** Query. The Places spot stands on a hall or maze floor (crypt brick or bone), not in the ruined ring where the cave's own rock shows. */
  spot: (w, x, y, z) => FLOOR_BLOCKS.includes(w.getBlock(x, y - 1, z)),
  boss: "bone_warden",
  fog: [0.026, 0.030, 0.030], // grey with a little teal from the braziers
  bed: "ossuary_hum",
  spawns: [["bruntusk", 4], ["dusk_stalker", 3], ["delver_worm", 2], ["zombie", 1], ["skeleton", 5]],
  blurb: "A catacomb: a maze of bone-walled corridors round a round hall built of skulls, with a bone throne against the far wall. Skeletons rise from the floor, a necromancer holds the throne, and taking from a chest wakes the dead. Look for the teal fire.",
  inspect: [
    "Bone, stacked like timber. It was not stacked by chance.",
    "A niche in the wall with a skull in it, set to face the corridor.",
    "Skulls in rows, like bricks. Every one is looking at you.",
  ],
};

/** The block each mark puts on the floor (niche: a skull; a chest is a bone chest, whose keeper is the biome's `boss`). Defined after OSSUARY, read at call time. */
const MARK_BLOCK = {[MARK.brazier]: ID.soul_brazier, [MARK.chest]: ID.bone_chest, [MARK.seat]: ID.bone_throne, [MARK.niche]: ID.dg_skull};

/** The floor blocks of the hall and the maze (a Places spot stands on one of them). Defined after OSSUARY, read at call time. */
const FLOOR_BLOCKS = [ID.dg_crypt_brick, ID.bone_block];
