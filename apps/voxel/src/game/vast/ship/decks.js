/**
 * The decks of rooms: the saucer's three decks (rooms on a grid of corridors round the ladder well, cut by the octagonal hull) and the
 * secondary hull's three decks (one corridor down the middle, rooms on both sides). Each deck plan is pure data (rooms with their doors);
 * `drawDeck` cuts it into the solid hull and furnishes it (rooms.js).
 */
import {ID} from "../../blocks.js";
import {d8} from "../kit.js";
import {STEP, furnish} from "./rooms.js";
import {inTube} from "./hull.js";
import {SAUCER, GRID, ROOM_HALF, MIN_ROOM_CELLS, SAUCER_ROOMS, HULL_DECKS, CROSS, VESTIBULE, CORRIDOR_HALF, HULL_ROOMS, ENGINE, HANGAR, AIR, ROOM_NAMES} from "./layout.js";

/** The farthest grid cell from the saucer's middle that can hold a room (the widest deck reaches 58). */
const GRID_REACH = 5;
/** Corridor strip lights: one every STRIP_STEP cells along a corridor's middle line. */
const STRIP_STEP = 3;
/** Room ceiling lights: on a lattice every LIGHT_STEP cells, starting LIGHT_START cells in (the middle of a seven-cell room). */
const LIGHT_STEP = 4, LIGHT_START = 3;
/** Floor block by room type (anything else: hull grating). */
const SOFT_FLOOR = new Set(["cabin", "captain", "bunks", "mess", "lounge", "ready", "briefing", "sick"]);

/**
 * Pure function. Whether an offset from a room's first inner cell lies on the ceiling light lattice.
 *
 * @example onLightLattice(3) // true
 * @example onLightLattice(5) // false
 */
export const onLightLattice = off => ((off - LIGHT_START) % LIGHT_STEP + LIGHT_STEP) % LIGHT_STEP === 0;

/**
 * Pure function. The candidate door sides of a room, nearest the deck's middle first (outward normals 0 n, 1 e, 2 s, 3 w).
 *
 * @param {number} cu @param {number} cv - room middle relative to the deck's middle
 * @example doorSides(30, 2) // [3, 0, 1, 2]
 * @example doorSides(0, -12) // [2, 1, 0, 3]
 */
export function doorSides(cu, cv) {
  const xs = cu > 0 ? [3, 1] : [1, 3], zs = cv > 0 ? [0, 2] : [2, 0];
  return Math.abs(cu) > Math.abs(cv) ? [xs[0], zs[0], xs[1], zs[1]] : [zs[0], xs[0], zs[1], xs[1]];
}

/**
 * Pure function. The two wall cells [[u, v], [u, v]] of a door on a side of an inner box [u0, v0, u1, v1], at the middle of that wall.
 *
 * @example doorCells([0, 0, 6, 6], 0) // [[3, -1], [4, -1]]
 * @example doorCells([0, 0, 6, 6], 1) // [[7, 3], [7, 4]]
 */
export function doorCells([u0, v0, u1, v1], side) {
  const mu = Math.floor((u0 + u1) / 2), mv = Math.floor((v0 + v1) / 2);
  if (side === 0) return [[mu, v0 - 1], [mu + 1, v0 - 1]];
  if (side === 2) return [[mu, v1 + 1], [mu + 1, v1 + 1]];
  if (side === 1) return [[u1 + 1, mv], [u1 + 1, mv + 1]];
  return [[u0 - 1, mv], [u0 - 1, mv + 1]];
}

/**
 * Pure function. The plan of a saucer deck: its rooms (model cells) and `kindAt(u, v)`: "out" (hull or outside), "corridor", "wall" or
 * "room", with the room and the grid offsets (a, b) from the nearest grid cell's middle.
 *
 * @param {{id: string, f: number, R: number}} spec
 * @returns {{id: string, f: number, R: number, rooms: object[], kindAt: Function}}
 */
export function saucerDeck(spec) {
  const cv = SAUCER.cv, interior = (u, v) => d8(u, v - cv) <= spec.R - 1, rooms = [], byCell = new Map();
  const room = (type, i0, j0, i1, j1) => {
    const r = {type, deck: spec.id, f: spec.f, box: [i0 * GRID - ROOM_HALF, cv + j0 * GRID - ROOM_HALF, i1 * GRID + ROOM_HALF, cv + j1 * GRID + ROOM_HALF], big: i0 !== i1 || j0 !== j1};
    r.inside = (u, v) => u >= r.box[0] && u <= r.box[2] && v >= r.box[1] && v <= r.box[3] && interior(u, v);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) byCell.set(`${i},${j}`, r);
    rooms.push(r);
    return r;
  };
  for (const [type, i0, j0, i1, j1] of SAUCER_ROOMS[spec.id]) room(type, i0, j0, i1, j1);
  for (let j = -GRID_REACH; j <= GRID_REACH; j++) for (let i = -GRID_REACH; i <= GRID_REACH; i++) if (!byCell.has(`${i},${j}`)) room(i === 0 && j === 0 ? "core" : "cabin", i, j, i, j);
  const bigs = rooms.filter(r => r.big);
  const kindAt = (u, v) => {
    if (!interior(u, v)) return {kind: "out"};
    for (const r of bigs) {
      const [u0, v0, u1, v1] = r.box;
      if (u >= u0 - 1 && u <= u1 + 1 && v >= v0 - 1 && v <= v1 + 1) return {kind: u >= u0 && u <= u1 && v >= v0 && v <= v1 ? "room" : "wall", room: r};
    }
    const i = Math.round(u / GRID), j = Math.round((v - cv) / GRID), a = u - i * GRID, b = v - cv - j * GRID;
    if (Math.abs(a) <= ROOM_HALF && Math.abs(b) <= ROOM_HALF) return {kind: "room", room: byCell.get(`${i},${j}`), a, b};
    if (Math.abs(a) <= ROOM_HALF + 1 && Math.abs(b) <= ROOM_HALF + 1) return {kind: "wall", room: byCell.get(`${i},${j}`), a, b};
    return {kind: "corridor", a, b};
  };
  const isKind = (u, v, kind, r) => { const k = kindAt(u, v); return k.kind === kind && (!r || k.room === r); };
  const doorOk = (r, side) => doorCells(r.box, side).every(([u, v]) => {
    const [du, dv] = STEP[side];
    return isKind(u, v, "wall", r) && isKind(u + du, v + dv, "corridor") && isKind(u - du, v - dv, "room", r);
  });
  let n = 0;
  for (const r of rooms) {
    let cells = 0;
    for (let v = r.box[1]; v <= r.box[3]; v++) for (let u = r.box[0]; u <= r.box[2]; u++) if (interior(u, v)) cells++;
    const sides = cells < MIN_ROOM_CELLS ? [] : doorSides((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2 - cv).filter(s => doorOk(r, s));
    r.sealed = sides.length === 0;
    if (r.sealed) continue;
    r.doors = (r.type === "core" ? sides : sides.slice(0, 1)).map(facing => ({facing, cells: doorCells(r.box, facing)}));
    r.door = r.doors[0];
    r.n = n++;
  }
  return {...spec, rooms: rooms.filter(r => !r.sealed), sealed: rooms.filter(r => r.sealed), kindAt, strip: (k, u, v) => (Math.abs(k.b) === GRID / 2 && u % STRIP_STEP === 0) || (Math.abs(k.a) === GRID / 2 && (v - cv) % STRIP_STEP === 0)};
}

/**
 * Pure function. The plan of a secondary hull deck: rooms between the cross walls on both sides of the corridor, and `kindAt(u, v)`.
 * Engineering (between its walls) and the hangar are not part of it ("out").
 *
 * @param {{id: string, f: number}} spec
 */
export function hullDeck(spec) {
  const full = u => [1, 2, 3].every(dh => inTube(u, spec.f + dh)), rooms = [];
  let W = 0;
  while (full(W + 1)) W++;
  const half = v => v >= VESTIBULE.v0 && v <= VESTIBULE.v1 ? VESTIBULE.half : CORRIDOR_HALF;
  const segments = [];
  for (let k = 0; k + 1 < CROSS.length; k++) if (CROSS[k] !== ENGINE.v0) segments.push([CROSS[k], CROSS[k + 1]]);
  segments.forEach(([a, b], k) => {
    const cw = half(a + 1);
    for (const side of [-1, 1]) {
      const box = side > 0 ? [cw + 2, a + 1, W, b - 1] : [-W, a + 1, -(cw + 2), b - 1], mid = Math.floor((a + b) / 2);
      const r = {type: HULL_ROOMS[spec.id][k][side > 0 ? 1 : 0], deck: spec.id, f: spec.f, box, door: {facing: side > 0 ? 3 : 1, cells: [[side * (cw + 1), mid], [side * (cw + 1), mid + 1]]}, n: rooms.length};
      r.inside = (u, v) => u >= box[0] && u <= box[2] && v >= box[1] && v <= box[3] && full(u);
      r.doors = [r.door];
      rooms.push(r);
    }
  });
  const kindAt = (u, v) => {
    if (v < CROSS[0] || v >= HANGAR.v0 || (v >= ENGINE.v0 && v <= ENGINE.v1) || Math.abs(u) > W + 1) return {kind: "out"};
    if (v === CROSS[0]) return {kind: "wall"};
    const cw = half(v);
    if (Math.abs(u) <= cw) return {kind: "corridor"};
    if (Math.abs(u) === cw + 1 || CROSS.includes(v)) return {kind: "wall"};
    return {kind: "room", room: rooms.find(r => r.inside(u, v) || (u >= r.box[0] && u <= r.box[2] && v >= r.box[1] && v <= r.box[3]))};
  };
  return {...spec, W, rooms, sealed: [], kindAt, strip: (k, u, v) => u === 0 && v % STRIP_STEP === 0};
}

/**
 * Command. Cuts a deck plan into the hull: floors, walls, ceilings with lights, doors, furniture. Cells outside the hull's inner space
 * stay as they are. Returns the rooms with their names, spots and a cell just inside the door (`at`).
 *
 * @param {object} g - grid @param {object} deck - saucerDeck / hullDeck
 * @param {Function} open - (u, h, v) -> whether the hull's inner space includes that cell
 * @param {number[]} uRange @param {number[]} vRange - the cells to visit [from, to]
 * @returns {object[]} rooms
 */
export function drawDeck(g, deck, open, uRange, vRange) {
  const {f} = deck;
  for (let v = vRange[0]; v <= vRange[1]; v++) for (let u = uRange[0]; u <= uRange[1]; u++) {
    const k = deck.kindAt(u, v);
    if (k.kind === "out") continue;
    const sealed = k.room?.sealed || (k.kind === "room" && !k.room);
    const floor = k.kind === "room" && !sealed && SOFT_FLOOR.has(k.room.type) ? ID.terrazzo : ID.hull_floor;
    const lit = k.kind === "corridor" ? deck.strip(k, u, v) : k.kind === "room" && !sealed && onLightLattice(u - k.room.box[0]) && onLightLattice(v - k.room.box[1]);
    for (let h = f; h <= f + AIR + 1; h++) {
      if (!open(u, h, v)) continue; // the hull's own skin stays as it is
      const id = sealed ? ID.hull_panel : h === f ? floor : h === f + AIR + 1 ? (lit ? ID.hull_lit : ID.hull_panel) : k.kind === "wall" ? ID.tile_white : 0;
      g.set(u, h, v, id);
    }
  }
  for (const r of deck.rooms) {
    for (const d of r.doors) {
      const [[ua, va], [ub, vb]] = d.cells;
      g.mb("door_auto", Math.min(ua, ub), f + 1, Math.min(va, vb), d.facing);
    }
    r.spots = furnish(r, (u, h, v, id) => g.set(u, h, v, id));
    const [[du, dv]] = r.door.cells, [nu, nv] = STEP[r.door.facing];
    r.at = [du - nu, f + 1, dv - nv];
    r.name = ROOM_NAMES[r.type];
    r.key = `${deck.id}:${r.type}:${r.n}`;
    r.hRange = [f + 1, f + AIR];
  }
  return deck.rooms;
}

/** The deck plans, in drawing order. */
export const saucerDecks = () => SAUCER.decks.map(saucerDeck);
export const hullDecks = () => HULL_DECKS.map(hullDeck);
