/**
 * The layout of the Flooded Caves (drowned.js): a cave-diving system, as pure functions of the seed and a position (decorate.js slab independence).
 *
 * The system is drawn once on a template (blocks east `u` and south `v` of the heart of the lens, heights `rel` over the lens middle), then turned by the seed
 * (a quarter turn and a mirror) so no two look the same. Seven rooms joined by flooded passages ("sumps"); the water stands WATER_REL over the lens middle, so a room
 * whose roof is higher keeps an air pocket you can breathe in:
 *
 *   Dive Camp (E, a dry shore and a pool) -- Gallery (G, an air dome and the old Diving Bell) -- Shipwreck Cavern (S, the wreck) -- Vault (T, the drowned treasure room)
 *   Gallery -- Eel Gardens (EG, a forest of pillars with moray holes) -- Shipwreck Cavern;   Eel Gardens -- Angler Abyss (A, a deep pit, the cache of a lost diver)
 *
 * Each column of the system has one open interval (floor, roof): the union of every room and passage over it. Passages are tubes of a circular cross
 * section; an air chimney is a small room that reaches over the water. The rope lines (cave-diving guide lines) lie on the floor along their own legs.
 *
 * Coordinates of a cell are its integer indices (wx, wz): a line at integer coordinates covers exactly one column.
 */
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";

/** The water stands this many blocks over the lens middle (drowned.js pool top). */
export const WATER_REL = 4;
/** Zone codes of a column (the plan's `zone`). */
export const ZONE = {none: 0, entrance: 1, gallery: 2, gardens: 3, ship: 4, abyss: 5, vault: 6, tube: 7, squeeze: 8, pocket: 9, hole: 10};
/** Thickness of the rim of a room (blocks of air at its edge), and the least air a column needs to count as open. */
const LIP = 2.5, MIN_AIR = 1.5;
/** A tube's cross section is this much taller than it is wide (1 is a circle). */
const TUBE_STRETCH = 1;
/** The hole of an eel: radius, how far past the wall it runs (blocks), the least air of the room where it starts, and the rooms' share of holes (see HOLES). */
const HOLE_RADIUS = 1.9, HOLE_DEPTH = 6, HOLE_START_AIR = 4.2;

/**
 * The template. Rooms: `u, v` the middle, `R` the radius, `floor` and `roof` the heights at the middle, `edge` the floor at the rim (the roof is `edge + LIP` there),
 * `flat` and `dome` the shares of the radius over which the floor and the roof stay level. Tubes: `pts` the corners of the path, `ch` the height of the middle line at
 * [start, end], `a` the radius. Ropes: the path of a guide line. Holes: how many eel holes a room has.
 */
const TEMPLATE = {
  rooms: [
    {id: "camp", zone: ZONE.entrance, u: -78, v: 0, R: 17, floor: -14, edge: 12, roof: 18, flat: 0.1, dome: 0.1},
    {id: "gallery", zone: ZONE.gallery, u: -30, v: 22, R: 21, floor: -16, edge: -6, roof: 11, flat: 0.45, dome: 0.3},
    {id: "gardens", zone: ZONE.gardens, u: 10, v: -34, R: 22, floor: -30, edge: -24, roof: -4, flat: 0.5, dome: 0.4},
    {id: "ship", zone: ZONE.ship, u: 62, v: 0, R: 30, floor: -42, edge: -24, roof: 2, flat: 0.4, dome: 0.5},
    {id: "abyss", zone: ZONE.abyss, u: 14, v: 52, R: 11, floor: -58, edge: -14, roof: -4, flat: 0.5, dome: 0.4},
    {id: "vault", zone: ZONE.vault, u: 95, v: -35, R: 16, floor: -22, edge: -18, roof: 9, flat: 0.85, dome: 0.25},
    {id: "chimney1", zone: ZONE.pocket, u: 20, v: 11, R: 4, floor: -24, edge: -22, roof: 9, flat: 0.2, dome: 0.1},
    {id: "chimney2", zone: ZONE.pocket, u: 84, v: -26, R: 3.4, floor: -22, edge: -21, roof: 8, flat: 0.2, dome: 0.1},
  ],
  tubes: [
    {id: "p1", zone: ZONE.tube, pts: [[-78, 0], [-45, 0], [-45, 22], [-30, 22]], ch: [-12, -12], a: 3.6},
    {id: "p2", zone: ZONE.tube, pts: [[-12, 22], [20, 22], [20, 0], [62, 0]], ch: [-12, -26], a: 4, flow: 1.8},
    {id: "p3", zone: ZONE.squeeze, pts: [[84, -18], [84, -35], [95, -35]], ch: [-23, -17], a: 1.9, flow: -1.4},
    {id: "p4", zone: ZONE.tube, pts: [[-12, 18], [-12, -34], [10, -34]], ch: [-14, -24], a: 3.4},
    {id: "p5", zone: ZONE.tube, pts: [[10, -34], [48, -34], [48, -14]], ch: [-26, -34], a: 3.6},
    {id: "p6", zone: ZONE.tube, pts: [[10, -34], [10, 46]], ch: [-26, -44], a: 3.2},
  ],
  ropes: [
    {id: "main", pts: [[-62, 7], [-62, 0], [-45, 0], [-45, 22], [-12, 22], [20, 22], [20, 0], [40, 0], [40, 12], [46, 12]]},
    {id: "vault", pts: [[84, 12], [84, -35], [90, -35]]},
    {id: "cut", pts: [[10, -12], [10, 24], [10, 27]]},
  ],
  holes: [{room: "gardens", n: 6}, {room: "vault", n: 3}, {room: "ship", n: 2}],
  ship: {u: 64, v: 12}, bell: {u: -30, v: 22}, camp: {u: -64, v: 7}, cache: {u: 14, v: 52}, cutEnd: {u: 10, v: 30},
};

/**
 * Pure function. A template point turned into world cell coordinates: mirrored across the u axis when `flip`, turned `quarter` quarter turns, then moved to the heart.
 *
 * @param {{cx: number, cz: number, quarter: number, flip: boolean}} frame @param {number} u @param {number} v
 * @returns {{x: number, z: number}}
 * @example toWorld({cx: 100, cz: 50, quarter: 0, flip: false}, 10, 5) // {x: 110, z: 55}
 * @example toWorld({cx: 100, cz: 50, quarter: 1, flip: false}, 10, 5) // {x: 95, z: 60}
 * @example toWorld({cx: 0, cz: 0, quarter: 0, flip: true}, 10, 5) // {x: 10, z: -5}
 */
export function toWorld({cx, cz, quarter, flip}, u, v) {
  const w = flip ? -v : v;
  const [x, z] = [[u, w], [-w, u], [-u, -w], [w, -u]][quarter];
  return {x: cx + x, z: cz + z};
}

/**
 * Pure function. The height of a room's floor at a share `t` of its radius (0 the middle, 1 the rim).
 *
 * @example roomFloor({floor: -30, edge: -24, flat: 0.5}, 0) // -30
 * @example roomFloor({floor: -30, edge: -24, flat: 0.5}, 1) // -24
 */
export const roomFloor = (c, t) => lerp(c.floor, c.edge, smoothstep(c.flat, 1, t));

/**
 * Pure function. The height of a room's roof at a share `t` of its radius: level to `dome`, then down to the rim's lip.
 *
 * @example roomRoof({roof: 11, edge: -6, dome: 0.3}, 0) // 11
 * @example roomRoof({roof: 11, edge: -6, dome: 0.3}, 1) // -3.5
 */
export const roomRoof = (c, t) => lerp(c.roof, c.edge + LIP, smoothstep(c.dome, 1, t));

/**
 * Pure function. The squared distance from a point to a segment, and where along the segment the nearest point lies (blocks from its start).
 *
 * @param {number} px @param {number} pz @param {number[]} seg - [x0, z0, x1, z1]
 * @returns {{d: number, along: number}}
 * @example nearOnSegment(5, 3, [0, 0, 10, 0]) // {d: 3, along: 5}
 * @example nearOnSegment(-4, 0, [0, 0, 10, 0]) // {d: 4, along: 0}
 */
export function nearOnSegment(px, pz, [x0, z0, x1, z1]) {
  const dx = x1 - x0, dz = z1 - z0, len2 = dx * dx + dz * dz, t = len2 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / len2)) : 0;
  return {d: Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t)), along: t * Math.sqrt(len2)};
}

/**
 * Pure function. The legs of a path (world corner points) with the length walked before each: [{seg: [x0, z0, x1, z1], from, len}], and the whole length.
 *
 * @param {{x: number, z: number}[]} pts
 * @returns {{legs: {seg: number[], from: number, len: number}[], length: number}}
 * @example pathLegs([{x: 0, z: 0}, {x: 10, z: 0}, {x: 10, z: 5}]).length // 15
 */
export function pathLegs(pts) {
  const legs = []; let length = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = [pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z], len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
    legs.push({seg, from: length, len}); length += len;
  }
  return {legs, length};
}

/**
 * Pure function. The nearest point of a path to a cell: the distance and the walk from the path's start.
 *
 * @example nearOnPath(pathLegs([{x: 0, z: 0}, {x: 10, z: 0}, {x: 10, z: 5}]), 10, 3) // {d: 0, along: 13}
 */
export function nearOnPath({legs}, px, pz) {
  let best = {d: Infinity, along: 0};
  for (const leg of legs) { const n = nearOnSegment(px, pz, leg.seg); if (n.d < best.d) best = {d: n.d, along: leg.from + n.along}; }
  return best;
}

/**
 * Pure function. The direction (a unit vector [x, z]) of the leg of a path that holds the walk `along`.
 *
 * @param {{legs: {seg: number[], from: number, len: number}[]}} path - pathLegs(...)
 * @param {number} along - blocks walked from the start
 * @returns {number[]}
 * @example pathDirection(pathLegs([{x: 0, z: 0}, {x: 10, z: 0}, {x: 10, z: 5}]), 12) // [0, 1]
 * @example pathDirection(pathLegs([{x: 0, z: 0}, {x: 10, z: 0}]), 3) // [1, 0]
 */
export function pathDirection({legs}, along) {
  const leg = legs.find(l => along <= l.from + l.len) ?? legs[legs.length - 1], [x0, z0, x1, z1] = leg.seg;
  return [(x1 - x0) / leg.len, (z1 - z0) / leg.len];
}

/**
 * Pure function. The current of the system at a cell: [vx, vz] in blocks per second inside a tube that has a `flow` (positive runs along its path, negative against
 * it) and within its cross section in height (`lensMid` is the world height of the lens middle), else null.
 *
 * @param {object} L - layoutOf(...) @param {number} lensMid @param {number} wx @param {number} y @param {number} wz
 * @returns {number[]|null}
 * @example streamOf({tubes: [{a: 4, ch: [-12, -12], flow: 2, path: pathLegs([{x: 0, z: 0}, {x: 20, z: 0}])}]}, 0, 5, -12, 1) // [2, 0]
 * @example streamOf({tubes: [{a: 4, ch: [-12, -12], flow: 2, path: pathLegs([{x: 0, z: 0}, {x: 20, z: 0}])}]}, 0, 5, -12, 9) // null
 */
export function streamOf(L, lensMid, wx, y, wz) {
  for (const tb of L.tubes) {
    if (!tb.flow) continue;
    const {d, along} = nearOnPath(tb.path, wx, wz);
    if (d >= tb.a || Math.abs(y - lensMid - lerp(tb.ch[0], tb.ch[1], along / tb.path.length)) > tb.a) continue;
    const [ux, uz] = pathDirection(tb.path, along);
    return [ux * tb.flow, uz * tb.flow];
  }
  return null;
}

/**
 * Pure function. The eel holes of a room: for each of `n` angles round it, a short tube that starts inside the room where its air is at least HOLE_START_AIR
 * thick and runs out through the wall HOLE_DEPTH blocks. Each has the cell of the eel at its far end.
 *
 * @param {object} room - a world room {x, z, R, floor, edge, roof, flat, dome} @param {number} n @param {number} seed
 * @returns {{x0: number, z0: number, x1: number, z1: number, ch: number, eel: {x: number, z: number, y: number}}[]}
 * @example holesOf({x: 0, z: 0, R: 20, floor: -30, edge: -24, roof: -4, flat: 0.5, dome: 0.4}, 3, 1).length // 3
 */
export function holesOf(room, n, seed) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const angle = (k + rand01(hash3(seed, k, 7, 1)) * 0.6) * 2 * Math.PI / n, dx = Math.cos(angle), dz = Math.sin(angle);
    let t = 0.95;
    while (t > 0.3 && roomRoof(room, t) - roomFloor(room, t) < HOLE_START_AIR) t -= 0.05;
    const ch = Math.round((roomRoof(room, t) + roomFloor(room, t)) / 2), start = room.R * t, end = room.R + HOLE_DEPTH;
    out.push({x0: Math.round(room.x + dx * start), z0: Math.round(room.z + dz * start), x1: Math.round(room.x + dx * end), z1: Math.round(room.z + dz * end), ch,
      eel: {x: Math.round(room.x + dx * (end - 1)), z: Math.round(room.z + dz * (end - 1)), y: ch}});
  }
  return out;
}

const memo = new Map();

/**
 * Pure function of (seed, heart) (memoized). The whole system in world coordinates: rooms, tubes (with their holes), rope legs and the set pieces' places.
 *
 * @param {number} seed @param {{cx: number, cz: number}} heart - the cell at the middle of the lens
 * @returns {{seed: number, frame: object, rooms: object[], tubes: object[], ropes: object[], holes: object[], sets: object}}
 * @example layoutOf(1, {cx: 0, cz: 0}).rooms.length // 8
 * @example layoutOf(1, {cx: 0, cz: 0}) === layoutOf(1, {cx: 0, cz: 0}) // true
 */
export function layoutOf(seed, {cx, cz}) {
  const key = `${seed}:${cx}:${cz}`;
  if (memo.has(key)) return memo.get(key);
  const h = hash3(seed + 9701, cx, 0, cz), frame = {cx, cz, quarter: h % 4, flip: (h >>> 2) % 2 === 1};
  const at = (u, v) => toWorld(frame, u, v), rooms = TEMPLATE.rooms.map(r => ({...r, ...at(r.u, r.v)}));
  const holes = TEMPLATE.holes.flatMap(({room, n}, i) => holesOf(rooms.find(r => r.id === room), n, h + i * 101));
  const tubes = [...TEMPLATE.tubes.map(t => ({...t, path: pathLegs(t.pts.map(([u, v]) => at(u, v)))})),
    ...holes.map((o, i) => ({id: `hole${i}`, zone: ZONE.hole, ch: [o.ch, o.ch], a: HOLE_RADIUS, path: pathLegs([{x: o.x0, z: o.z0}, {x: o.x1, z: o.z1}])}))];
  const ropes = TEMPLATE.ropes.map(r => ({id: r.id, pts: r.pts.map(([u, v]) => at(u, v)), path: pathLegs(r.pts.map(([u, v]) => at(u, v)))}));
  const sets = Object.fromEntries(["ship", "bell", "camp", "cache", "cutEnd"].map(k => [k, at(TEMPLATE[k].u, TEMPLATE[k].v)]));
  const flats = [["ship", 24], ["bell", 7], ["camp", 6], ["cache", 6]].map(([k, r]) => ({...sets[k], r})).concat(rooms.filter(r => r.zone === ZONE.vault).map(r => ({x: r.x, z: r.z, r: r.R})));
  const L = {seed, frame, rooms, tubes, ropes, holes, sets, flats};
  memo.set(key, L);
  return L;
}

/**
 * Pure function. The open interval of a column: the union of every room and tube over it. `floor` and `roof` are heights over the lens middle (rounded), `zone` the
 * ZONE of the room or tube the column is deepest inside (the nearest to its middle), `rope` whether a rope line runs over the column. Null when nothing is open there.
 *
 * @param {object} L - layoutOf(...) @param {number} wx @param {number} wz - the cell @param {number} [lump] - -1..1 noise that lifts the floor and lowers the roof a little (0 gives the plain profile)
 * @returns {{floor: number, roof: number, zone: number, rope: boolean}|null}
 * @example columnShape(layoutOf(1, {cx: 0, cz: 0}), 1000, 1000) // null (far from every room)
 */
export function columnShape(L, wx, wz, lump = 0) {
  if (lump && L.flats.some(f => Math.hypot(wx - f.x, wz - f.z) < f.r)) lump = 0; // a set piece stands on level ground
  let floor = Infinity, roof = -Infinity, zone = 0, deepest = Infinity;
  for (const c of L.rooms) {
    const d = Math.hypot(wx - c.x, wz - c.z);
    if (d >= c.R) continue;
    const t = d / c.R, f = roomFloor(c, t), r = roomRoof(c, t);
    if (r - f < MIN_AIR) continue;
    floor = Math.min(floor, f); roof = Math.max(roof, r);
    if (t < deepest) { deepest = t; zone = c.zone; }
  }
  for (const tb of L.tubes) {
    const {d, along} = nearOnPath(tb.path, wx, wz);
    if (d >= tb.a) continue;
    const half = Math.sqrt(tb.a * tb.a - d * d) * TUBE_STRETCH;
    if (half < MIN_AIR / 2) continue;
    const ch = lerp(tb.ch[0], tb.ch[1], tb.path.length ? along / tb.path.length : 0);
    floor = Math.min(floor, ch - half); roof = Math.max(roof, ch + half);
    if (d / tb.a < deepest) { deepest = d / tb.a; zone = tb.zone; }
  }
  if (floor === Infinity) return null;
  const rope = L.ropes.some(r => nearOnPath(r.path, wx, wz).d < 0.5);
  return {floor: Math.round(floor + lump * 1.5), roof: Math.round(roof - Math.abs(lump) * 1.2), zone, rope};
}

/**
 * Pure function. Whether a pillar stands over a column of the Eel Gardens: a pillar on a jittered lattice of PILLAR_STEP blocks (about two in three cells), radius 1.2 to 2.5.
 *
 * @param {number} seed @param {number} wx @param {number} wz
 * @returns {boolean}
 * @example typeof pillarAt(1, 10, 10) // "boolean"
 */
export function pillarAt(seed, wx, wz) {
  const step = PILLAR_STEP, i0 = Math.floor(wx / step), j0 = Math.floor(wz / step);
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const h = hash3(seed + 9702, i, 0, j);
    if (rand01(h) > PILLAR_ODDS) continue;
    const px = (i + 0.15 + 0.7 * rand01(hash3(h, 1, 0, 0))) * step, pz = (j + 0.15 + 0.7 * rand01(hash3(h, 2, 0, 0))) * step, r = 1.2 + 1.3 * rand01(hash3(h, 3, 0, 0));
    if (Math.hypot(wx - px, wz - pz) < r) return true;
  }
  return false;
}
/** The pillar lattice step (blocks) and the share of its cells that hold a pillar. */
const PILLAR_STEP = 9, PILLAR_ODDS = 0.66;
