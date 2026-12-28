/**
 * The geometry of the Salt Bed (salt_bed.js), a salt mine cathedral, as pure functions of the frame position (u, v, h) so every window of the world draws the same rooms
 * (decorate.js slab independence). The frame: its origin is the middle of the biome's lens, u runs along the nave, v across it, and h is the height over the nave pavement.
 *
 *  - The nave: a long hall under a barrel vault with two rows of piers and twelve niches in its side walls. Pews stand in it.
 *  - The chapel: a round apse past the nave's east end, under a ribbed dome, with a dais and an altar.
 *  - The brine hall (north): a lake in a bowl, a causeway to an island of crystals.
 *  - The crystal grotto (south): a natural cave of salt columns and hopper crystals, with a few pits under thin crust.
 *  - The galleries: miners' tunnels on a grid, timbered every five blocks, running to the edge of the lens.
 * Everything else in the lens is solid salt.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** Cell kinds: ROCK (solid, natural), AIR, then solid kinds painted by block (salt_bed.js `wall`). */
export const K = {ROCK: 0, AIR: 1, BRICK: 2, CARVED: 3, POST: 4, BEAM: 5, SALT: 6, CRUST: 7, LAMP: 8};
/** Pure function. A remainder that is never negative. @example mod(-1, 8) // 7 */
const mod = (a, n) => ((a % n) + n) % n;
/** Pure function. The offset of a position from the nearest multiple of `step`, in [-step / 2, step / 2). @example wrap(9, 8) // 1 @example wrap(4, 8) // -4 */
export const wrap = (a, step) => mod(a + step / 2, step) - step / 2;

/** Height over the lens middle of the nave pavement (h 0). */
export const FLOOR_REL = -12;
/** The nave: its ends (u), half width, wall height and rise of the vault over the walls (blocks), the bay (blocks between piers), the |v| of the piers, the u of the first pier. */
export const NAVE = {u0: -36, u1: 20, w: 10, wall: 9, arch: 12, bay: 8, pier: 6, first: -32};
/** Bays of the nave (the piers stand BAYS + 1 times along it). Niches in its walls: depth (blocks past the wall), half width and height of the springing. */
const BAYS = 6, NICHE = {depth: 3, half: 2.5, spring: 7};
/** The chapel: its middle (u), radius, wall height, rise of the dome, ribs of the dome. */
export const CHAPEL = {u: 36, r: 14, wall: 12, rise: 14, ribs: 16};
/** The dais: middle (u) and the radii of its two steps. The altar: first u, half width (v), height of its top. The chest's u. The giant statue's u and scale. The oculus radius of the dome. */
export const DAIS = {u: 44, step1: 7, step2: 5};
export const ALTAR = {u: 41, half: 2, top: 3, chest: 44, statue: 46, scale: 2, oculus: 2.5};
/** The passage from the nave into the chapel: its u, half thickness, half width, height of the walls and the rise of the arch. */
const PASSAGE = {u: 21, half: 1.5, w: 4.5, top: 11, rise: 3};
/** The brine hall: middle (u, v), radius, roof base and rise; the bowl (shore radius, floor radius, depth); the water's top (h); the island radius; the causeway's half width. */
export const LAKE = {u: -8, v: 50, r: 28, roof: 12, rise: 15, shore: 22, floor: 6, depth: 9, top: -2, island: 5, causeway: 1};
/** The crystal grotto: middle (u, v), mean radius, roof base and rise, how far its outline wanders (two sines, shares of the radius). */
export const GROTTO = {u: -8, v: -46, r: 21, roof: 11, rise: 11, wobble: [0.12, 0.07]};
/** The passages from the nave to the brine hall and the grotto: u of the middle, half width, height of the walls, rise of the arch, v where the nave's wall ends and where the hall begins. */
export const DOORS = {u: -8, half: 3.5, top: 8, rise: 2.5, nearV: 9, farV: 30};
/** The galleries: spacing of the east-west lines (v) and of the north-south lines (u), u of one north-south line, half width, height, spacing of timber frames, chance a segment exists, how far from a line counts as near it. */
export const GALLERY = {stepV: 46, stepU: 56, u0: -8, half: 2, height: 4, frame: 5, chance: 0.7, reach: 3, none: 127};
/** The sanctum: from this u and within this |v| there are no galleries (the chapel keeps its secret). */
const SANCTUM = {u: 16, v: 18};
/** The frame box beyond which no room stands (u range, v range). */
export const NEAR = {u: [-46, 56], v: [-70, 80]};
/** Pews: u range, spacing, |v| range. */
const PEWS = {u: [-30, 2], every: 3, v: [2, 4]};
/** Hash salts: the statues of the niches, the gallery segments. */
const SALT = {statue: 9811, gallery: 9812};

/* ---------- statues ---------- */
/** Statue sprites, rows from the top, `#` is carved salt. Width 5. They stand on their own plinth rows (the bottom two or three). */
export const SPRITES = {
  saint: [".#.#.", ".###.", "..#..", "#####", ".###.", ".###.", ".###.", "#####", "#####", "#####"],
  miner: ["...##", "..#.#", ".####", ".###.", ".###.", ".#.#.", ".#.#.", ".#.#.", "#####", "#####"],
  queen: [".#.#.", ".###.", "..#..", ".###.", "#####", ".###.", ".###.", "#####", "#####", "#####"],
};
/** The kinds of statue in a niche, and the share of niches left empty. */
const STATUES = ["saint", "miner", "queen"], EMPTY_NICHE = 0.2;

/**
 * Pure function. Whether a sprite cell is carved salt: `col` 0..4 across (0 is the statue's left), `h` the height over the plinth's foot, `scale` blocks per sprite cell.
 *
 * @param {string[]} sprite @param {number} col @param {number} h @param {number} [scale]
 * @returns {boolean}
 * @example spriteHit(SPRITES.saint, 2, 7) // true (the neck)
 * @example spriteHit(SPRITES.saint, 0, 7) // false (nothing beside the neck)
 * @example spriteHit(SPRITES.saint, 0, 3 * 2, 2) // true (an arm, scale 2)
 */
export function spriteHit(sprite, col, h, scale = 1) {
  const row = sprite.length - 1 - Math.floor(h / scale), c = Math.floor(col / scale);
  return row >= 0 && row < sprite.length && c >= 0 && c < 5 && sprite[row][c] === "#";
}

/**
 * Pure function. The statue in the niche of bay `bay` (0..5) on a side (1 north, -1 south), or null for an empty one.
 *
 * @param {number} seed @param {number} bay @param {number} side
 * @returns {string[]|null} a sprite
 * @example nicheStatue(1, 0, 1) === nicheStatue(1, 0, 1) // true
 */
export function nicheStatue(seed, bay, side) {
  const roll = rand01(hash3(seed + SALT.statue, bay, side, 0));
  return roll < EMPTY_NICHE ? null : SPRITES[STATUES[Math.floor((roll - EMPTY_NICHE) / (1 - EMPTY_NICHE) * STATUES.length)]];
}

/* ---------- the rooms: a signed depth d in blocks. At most 0 is air; up to 1 is the shell, the wall's own layer ---------- */

/** Pure function. The vault's height (h) at a distance v from the nave's axis. @example naveTop(0) // 21 @example naveTop(10) // 13 */
export const naveTop = v => NAVE.wall + Math.round(NAVE.arch * Math.sqrt(Math.max(0, 1 - (v / (NAVE.w + 0.5)) ** 2)));
/** Pure function. The u offset from the middle of the nearest niche. @example nicheAlong(-28) // 0 @example nicheAlong(-24) // 4 */
export const nicheAlong = u => Math.abs(wrap(u - (NAVE.first + NAVE.bay / 2), NAVE.bay));
/** Pure function. The nave and its niches. @example naveD(0, 0, 5) // -5 @example naveD(0, 0, 30) // 9 */
export function naveD(u, v, h) {
  const av = Math.abs(v), main = Math.max(NAVE.u0 - u, u - NAVE.u1, av - NAVE.w, h - naveTop(v), -h);
  if (av <= NAVE.w || u < NAVE.first || u >= NAVE.first + BAYS * NAVE.bay) return main;
  const along = nicheAlong(u), top = NICHE.spring + Math.round(NICHE.half * Math.sqrt(Math.max(0, 1 - (along / (NICHE.half + 0.1)) ** 2)));
  return Math.min(main, Math.max(along - NICHE.half, av - (NAVE.w + NICHE.depth), h - top, -h));
}
/** Pure function. The dome's height (h) at radius r. */
const domeTop = r => CHAPEL.wall + CHAPEL.rise * Math.sqrt(Math.max(0, 1 - (r / CHAPEL.r) ** 2));
/** Pure function. The chapel, with the passage that joins it to the nave. @example chapelD(36, 0, 5) // -5 */
export function chapelD(u, v, h) {
  const r = Math.hypot(u - CHAPEL.u, v), round = Math.max(r - CHAPEL.r, h - domeTop(r), -h);
  if (Math.abs(u - PASSAGE.u) > PASSAGE.half + 3) return round;
  const top = PASSAGE.top + Math.round(PASSAGE.rise * Math.sqrt(Math.max(0, 1 - (v / PASSAGE.w) ** 2)));
  return Math.min(round, Math.max(Math.abs(u - PASSAGE.u) - PASSAGE.half, Math.abs(v) - PASSAGE.w, h - top, -h));
}
/** Pure function. The bed of the brine hall's bowl (h, at most 0) at radius r. @example lakeBed(30) // 0 @example lakeBed(0) // -9 */
export const lakeBed = r => -Math.round(LAKE.depth * (1 - smoothstep(LAKE.floor, LAKE.shore, r)));
/** Pure function. The passage between the nave and a hall; `side` is 1 (north, to the brine hall) or -1 (south, to the grotto). */
function doorD(u, v, h, side) {
  const along = side * v, top = DOORS.top + Math.round(DOORS.rise * Math.sqrt(Math.max(0, 1 - ((u - DOORS.u) / (DOORS.half + 0.1)) ** 2)));
  return Math.max(Math.abs(u - DOORS.u) - DOORS.half, DOORS.nearV - along, along - DOORS.farV, h - top, -h);
}
/** Pure function. The brine hall: a round hall over a bowl, with its passage. @example lakeD(-8, 50, -5) // -4 */
export function lakeD(u, v, h) {
  const r = Math.hypot(u - LAKE.u, v - LAKE.v), roof = LAKE.roof + Math.round(LAKE.rise * Math.sqrt(Math.max(0, 1 - (r / LAKE.r) ** 2)));
  return Math.min(Math.max(r - LAKE.r, h - roof, lakeBed(r) - h), doorD(u, v, h, 1));
}
/** Pure function. The grotto's radius toward an angle (radians): the mean, wandering. @example grottoR(0) > 15 // true */
export const grottoR = a => GROTTO.r * (1 + GROTTO.wobble[0] * Math.sin(3 * a + 0.7) + GROTTO.wobble[1] * Math.sin(5 * a + 2.1));
/** Pure function. The grotto floor's wave (h, -2 to 2). @example Math.abs(grottoFloor(3, 4)) <= 2 // true */
export const grottoFloor = (u, v) => Math.round(Math.sin(u * 0.23) + Math.sin(v * 0.19 + 1));
/** Pure function. The grotto: a natural cave with a wavy floor, and its passage. */
export function grottoD(u, v, h) {
  const du = u - GROTTO.u, dv = v - GROTTO.v, r = Math.hypot(du, dv), edge = grottoR(Math.atan2(dv, du));
  const roof = GROTTO.roof + Math.round(GROTTO.rise * Math.sqrt(Math.max(0, 1 - (r / edge) ** 2)));
  return Math.min(Math.max(r - edge, h - roof, grottoFloor(u, v) - h), doorD(u, v, h, -1));
}

/** The rooms: [u0, u1, v0, v1, depth function, name]. A cell is tested only by the rooms whose box holds it. The nave's niches reach past its walls; the doors reach into the halls. */
const REACH = NAVE.w + NICHE.depth + 1;
const ROOMS = [
  [NAVE.u0 - 1, NAVE.u1 + 1, -REACH, REACH, naveD, "nave"],
  [PASSAGE.u - 3, CHAPEL.u + CHAPEL.r + 1, -CHAPEL.r - 1, CHAPEL.r + 1, chapelD, "chapel"],
  [LAKE.u - LAKE.r - 1, LAKE.u + LAKE.r + 1, DOORS.nearV - 1, LAKE.v + LAKE.r + 1, lakeD, "lake"],
  [GROTTO.u - GROTTO.r * 1.3, GROTTO.u + GROTTO.r * 1.3, GROTTO.v - GROTTO.r * 1.3, -DOORS.nearV + 1, grottoD, "grotto"],
];

/**
 * Pure function. The room a cell belongs to by the least depth, and that depth: `{d, room}`. `room` is null far from every room.
 *
 * @param {number} u @param {number} v @param {number} h
 * @returns {{d: number, room: string|null}}
 * @example roomAt(0, 0, 5) // {d: -5, room: "nave"}
 * @example roomAt(-200, 200, 5).room // null
 * @example roomAt(36, 0, 25).room // "chapel"
 */
export function roomAt(u, v, h) {
  let d = Infinity, room = null;
  for (const [u0, u1, v0, v1, f, name] of ROOMS) {
    if (u < u0 || u > u1 || v < v0 || v > v1) continue;
    const e = f(u, v, h);
    if (e < d) { d = e; room = name; }
  }
  return {d, room};
}

/* ---------- solid features inside the rooms ---------- */

/** Pure function. Whether a pier of the nave stands at (u, v). @example pierAt(-32, 6) // true @example pierAt(-28, 6) // false */
export const pierAt = (u, v) => Math.abs(Math.abs(v) - NAVE.pier) <= 1 && u >= NAVE.first - 1 && u <= NAVE.first + BAYS * NAVE.bay + 1 && Math.abs(wrap(u - NAVE.first, NAVE.bay)) <= 1;
/** Pure function. The dais's height (blocks of solid) at (u, v) in the chapel. @example daisH(44, 0) // 2 @example daisH(36, 0) // 0 */
export const daisH = (u, v) => { const r = Math.hypot(u - DAIS.u, v); return r < DAIS.step2 ? 2 : r < DAIS.step1 ? 1 : 0; };
/** Pure function. Whether a cell is on the causeway or the island of the brine hall (the part below the walk). */
const onCauseway = (u, v) => (Math.abs(u - LAKE.u) <= LAKE.causeway && v >= LAKE.v - LAKE.shore && v <= LAKE.v) || Math.hypot(u - LAKE.u, v - LAKE.v) < LAKE.island;

/**
 * Pure function. The solid kind a cell of a room's air holds (a pier, a rib, the dais, the causeway, a pew), or 0 when it stays air.
 *
 * @param {number} u @param {number} v @param {number} h @param {string} room
 * @returns {number} a K kind or 0
 * @example solidIn(-32, 6, 5, "nave") // 3 (a pier: CARVED)
 * @example solidIn(0, 0, 5, "nave") // 0
 * @example solidIn(-8, 40, -3, "lake") // 2 (the causeway, below its walk)
 */
export function solidIn(u, v, h, room) {
  switch (room) {
    case "nave":
      if (pierAt(u, v) && h <= naveTop(v)) return K.CARVED;
      if (wrap(u - NAVE.first, NAVE.bay) === 0 && u >= NAVE.first && u <= NAVE.first + BAYS * NAVE.bay && h >= naveTop(v) - 1) return K.CARVED; // the rib
      if (h === 0 && u >= PEWS.u[0] && u <= PEWS.u[1] && mod(u, PEWS.every) === 0 && Math.abs(v) >= PEWS.v[0] && Math.abs(v) <= PEWS.v[1]) return K.BRICK;
      return 0;
    case "chapel": return h < daisH(u, v) ? K.BRICK : 0;
    case "lake": return h <= -1 && onCauseway(u, v) ? K.BRICK : 0;
    default: return 0;
  }
}

/**
 * Pure function. The kind of a wall cell (the shell, 0 < d <= 1) of a room: brick in the built rooms, with pilasters at the piers, the dome's ribs and the oculus in the chapel; natural rock elsewhere.
 *
 * @param {number} u @param {number} v @param {number} h @param {string} room
 * @returns {number} a K kind
 * @example shellKind(-32, 11, 5, "nave") // 3 (a pilaster, in line with a pier)
 * @example shellKind(-28, 11, 5, "nave") // 2 (plain brick between)
 * @example shellKind(0, 0, 20, "lake") // 0 (natural)
 */
export function shellKind(u, v, h, room) {
  if (room === "nave") return Math.abs(v) > NAVE.w && Math.abs(v) <= NAVE.w + 1 && Math.abs(wrap(u - NAVE.first, NAVE.bay)) <= 1 ? K.CARVED : K.BRICK;
  if (room !== "chapel") return K.ROCK;
  const du = u - CHAPEL.u, r = Math.hypot(du, v);
  if (h > CHAPEL.wall && r < ALTAR.oculus) return K.LAMP;
  if (h > CHAPEL.wall - 2 && Math.abs(wrap(Math.atan2(v, du) / (2 * Math.PI) * CHAPEL.ribs, 1)) < 0.12) return K.CARVED;
  return K.BRICK;
}

/* ---------- galleries ---------- */

/**
 * Pure function. How far a position is along a gallery, as `[lat1, lat2]`: lat1 from the nearest east-west line (v), lat2 from the nearest north-south line (u); `GALLERY.none` when the
 * position is not within reach of a line that has a segment here. The main adit (the line v 0 west of the nave) always exists, the others by chance per segment.
 *
 * @param {number} seed @param {number} u @param {number} v
 * @returns {number[]}
 * @example galleryLat(1, -100, 0)[0] // 0 (on the main adit)
 * @example galleryLat(1, -100, 20) // [127, 127] (between lines)
 */
export function galleryLat(seed, u, v) {
  const G = GALLERY, none = G.none, out = [none, none];
  if (u >= SANCTUM.u && Math.abs(v) <= SANCTUM.v) return out;
  const j = Math.round(v / G.stepV), lat1 = v - j * G.stepV, segU = Math.floor((u - G.u0) / G.stepU);
  if (Math.abs(lat1) <= G.reach && ((j === 0 && u < NAVE.u0 + 2) || rand01(hash3(seed + SALT.gallery, j, 0, segU)) < G.chance)) out[0] = lat1;
  const i = Math.round((u - G.u0) / G.stepU), lat2 = u - (G.u0 + i * G.stepU), segV = Math.floor(v / G.stepV);
  if (Math.abs(lat2) <= G.reach && rand01(hash3(seed + SALT.gallery, i, 1, segV)) < G.chance) out[1] = lat2;
  return out;
}

/**
 * Pure function. The kind of a cell of a gallery: air in the tunnel, timber posts and a beam at every frame, 0 when the cell is not part of it. `lat` is the distance from the line, `along` the position along it.
 *
 * @param {number} lat @param {number} along @param {number} h
 * @returns {number} a K kind or 0
 * @example galleryKind(0, 3, 0) // 1 (air)
 * @example galleryKind(3, 5, 1) // 4 (a post: lat 3 at a frame)
 * @example galleryKind(0, 5, 4) // 5 (the beam)
 * @example galleryKind(3, 3, 1) // 0 (rock between frames)
 */
export function galleryKind(lat, along, h) {
  const G = GALLERY, al = Math.abs(lat);
  if (h < 0 || h > G.height || al > G.half + 1) return 0;
  if (al <= G.half && h < G.height) return K.AIR;
  if (mod(along, G.frame) !== 0) return 0;
  return h === G.height ? K.BEAM : al > G.half ? K.POST : 0;
}

/* ---------- hopper crystals ---------- */

/** The hopper lattice (world x, z; root_geom.js latticeNear): its radius is half the size of the crystal. The salt columns of the grotto (floor to roof). */
export const HOPPERS = {salt: 9821, step: 9, odds: 0.55, jitter: 0.2, radius: [1.5, 2.5]};
export const COLUMNS = {salt: 9822, step: 17, odds: 0.5, jitter: 0.25, radius: [2, 3.5]};
/** How far (blocks) past a point's radius a hopper's cells reach (its sibling cube). */
export const HOPPER_REACH = 3;

/** Pure function. Whether a cell is in a cube crystal of side `s` (cells) centred on (0, 0) with its foot at 0: its top row is a ring, the hopper's hollow. @example cubeHit(0, 0, 1, 3) // true @example cubeHit(0, 0, 3, 3) // false (the hollow) */
export function cubeHit(du, dv, hh, s) {
  if (s < 1 || Math.abs(du) >= s / 2 || Math.abs(dv) >= s / 2 || hh < 0 || hh > s) return false;
  return hh < s || Math.max(Math.abs(du), Math.abs(dv)) >= s / 2 - 1;
}
/**
 * Pure function. Whether a cell is in a hopper crystal: a cube of side `n` with a smaller one against its corner (`sx`, `sz` are the signs of that corner).
 *
 * @param {number} du @param {number} dv - offset of the cell centre from the crystal's middle (blocks) @param {number} hh - height over its foot @param {number} n @param {number} sx @param {number} sz
 * @returns {boolean}
 * @example hopperHit(0, 0, 0, 4, 1, 1) // true
 * @example hopperHit(3, 3, 0, 4, 1, 1) // true (the small cube)
 * @example hopperHit(0, 0, 9, 4, 1, 1) // false
 */
export const hopperHit = (du, dv, hh, n, sx, sz) => cubeHit(du, dv, hh, n) || cubeHit(du - sx * n / 2, dv - sz * n / 2, hh, n - 2);

/**
 * Pure function. Whether crystals and columns grow at a position of the frame: inside the grotto, or on the shelf round the brine hall (not at the passage).
 *
 * @param {number} u @param {number} v
 * @returns {boolean}
 * @example crystalZone(GROTTO.u + 5, GROTTO.v) // true
 * @example crystalZone(0, 0) // false
 */
export function crystalZone(u, v) {
  const du = u - GROTTO.u, dv = v - GROTTO.v;
  if (Math.hypot(du, dv) < grottoR(Math.atan2(dv, du)) - 2) return Math.abs(u - DOORS.u) > DOORS.half + 1 || v < GROTTO.v;
  const r = Math.hypot(u - LAKE.u, v - LAKE.v);
  return r > LAKE.shore && r < LAKE.r - 2 && Math.abs(u - LAKE.u) > DOORS.half + 1;
}

/* ---------- the cell ---------- */

/**
 * Pure function. The kind of every cell of the lens in the frame: rooms with their features, then the galleries through whatever is solid, else rock. Hopper crystals, statues and the
 * other props are not here: they go into the air of the rooms in decorate (salt_props.js).
 *
 * @param {number} u @param {number} v @param {number} h - the frame position and the height over the pavement
 * @param {number} lat1 @param {number} lat2 - galleryLat
 * @param {number} column - depth (blocks) inside a salt column of the grotto, or less than 0 outside
 * @param {number} pit - blocks of pit under the thin crust at this column (0 for none)
 * @returns {number} a K kind
 * @example frameKind(0, 0, 5, 127, 127, -1, 0) // 1 (air in the nave)
 * @example frameKind(-32, 6, 5, 127, 127, -1, 0) // 3 (a pier)
 * @example frameKind(100, 100, 5, 127, 127, -1, 0) // 0 (rock)
 * @example frameKind(-100, 0, 1, 0, 127, -1, 0) // 1 (the main adit)
 */
export function frameKind(u, v, h, lat1, lat2, column, pit) {
  if (pit > 0) {
    const floor = grottoFloor(u, v);
    if (h === floor - 1) return K.CRUST;
    if (h < floor - 1 && h >= floor - 1 - pit) return K.AIR;
  }
  const {d, room} = roomAt(u, v, h);
  if (d <= 0) {
    const solid = solidIn(u, v, h, room);
    return solid || (column > 0 && room === "grotto" && h >= grottoFloor(u, v) ? K.SALT : K.AIR);
  }
  const wall = d <= 1 ? shellKind(u, v, h, room) : K.ROCK;
  if (wall === K.CARVED || wall === K.LAMP) return wall;
  if (lat1 !== GALLERY.none) { const g = galleryKind(lat1, u, h); if (g) return g; }
  if (lat2 !== GALLERY.none) { const g = galleryKind(lat2, v, h); if (g) return g; }
  return wall;
}
