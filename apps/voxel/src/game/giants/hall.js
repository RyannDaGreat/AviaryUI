/**
 * The giants' great hall and the furniture in it, as drawing lists (ops.js). Everything is built from ordinary craftable blocks (bricks,
 * planks, wool, glass, shelves, barrels, crates), at about five times the player's size: a door 11 blocks high, a table whose top is 6 blocks
 * up, chairs with a seat 4 blocks up, a bed, a hearth, a kitchen and a workshop. A giant stands 9.5 blocks tall.
 *
 * The hall is drawn in a local frame: u runs east, v south, the door is in the north wall (v = -HALF_V). Heights are `h` blocks above the
 * floor surface (the floor block is at y = L, so h = 1 is the first block you stand in). Ladders on the legs let a small visitor climb on
 * the chairs, the table and the bed; the space under the table, the bed and the chairs is high enough to walk and hide in.
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {ladderId} from "../structures/kit.js";
import {textCells} from "./text.js";

/** Outer half widths of the hall (u and v), wall thickness, wall height, and how fast the roof climbs per block from the eave. */
export const HALL = {halfU: 22, halfV: 32, wall: 3, wallH: 24, pitch: 0.62, doorU: [-3, 2], doorH: 11};
/** Share of wall bricks that are mossy and that are slate, and the height of the plinth course. */
const MOSSY_SHARE = 0.18, SLATE_SHARE = 0.08, PLINTH_H = 2;
/** Windows: height range (h), width, and the v (or u) of each on the long walls and the front wall. */
const WINDOW = {from: 8, to: 17, wide: 4, longAt: [-20, -8, 4, 16], frontAt: [-13, 12]};
/** How high the chimney reaches above the floor: above the ridge of the roof (the ridge is at wallH + pitch * halfU = 38). */
const CHIMNEY_H = 42;
/** Seat top of the chairs and the benches, in blocks over the floor (giants/creatures.js DEFAULT_SEAT is the same number: the knee height of a giant). */
export const SEAT_TOP = 3;
/** The armchairs: the u of the middle of each (turned to face south) and the v of their front edge. A giant's hips go at [u, CHAIR_FRONT - 5] (the cushion's middle, toward the back). */
export const CHAIR_AT = [-12, 2], CHAIR_FRONT = 18;
/** Where giants sit and lie: local [u, v] of the hips on each bench (they face the table) and of the middle of each sleeper's body on the bed (the head points south). */
export const BENCH_HIPS = [[-7, -14], [9, -14]], BED_SPOTS = [[12, 17], [16, 17]];
/** Beams across the hall: the v of each, and the v of the three hanging lamps and the height (h) of the top of a lamp. */
const BEAMS = [-22, -8, 6, 20], LAMPS = [-15, 0, 17], LAMP_TOP_H = 19;
/** The u of each lamp in a row (a row of lamps along the hall is a lamp at each of these). A hall is 44 wide and a lamp lights about 13 blocks round it. */
const LAMP_US = [-14, 0, 14];

/**
 * Pure function. A wall block by position: mostly stone brick, some moss, a little slate. The same cell always gets the same block.
 *
 * @param {number} seed
 * @returns {(x: number, y: number, z: number) => number} block id
 * @example [ID.stone_brick, ID.mossy_brick, ID.slate_tile].includes(brickAt(7)(1, 2, 3)) // true
 */
export const brickAt = seed => (x, y, z) => {
  const r = rand01(hash3(seed, x, y, z));
  return r < MOSSY_SHARE ? ID.mossy_brick : r < MOSSY_SHARE + SLATE_SHARE ? ID.slate_tile : ID.stone_brick;
};

/** Pure function. Floor planks: oak, with a darker board now and then. @example [ID.oak_planks, ID.pine_planks].includes(plankAt(0, 0, 0)) // true */
export const plankAt = (x, y, z) => (x * 7 + z * 3) % 11 === 0 ? ID.pine_planks : ID.oak_planks;

/**
 * Command. The walls, floor, roof and door of a hall: walls `wall` thick with a plinth, corner pillars, a door in the north wall, windows,
 * a gabled roof of shingles lined with planks, and tie beams. `T` names the blocks: {brick, floor, roof, trim, glass}. `S.windows` ({longAt, frontAt}), `S.beams` and `S.lamps` (v of each) override the hall's.
 *
 * @param {object} f - ops frame
 * @param {number} L - floor y
 * @param {{halfU: number, halfV: number, wall: number, wallH: number, pitch: number, doorU: number[], doorH: number, windows?: object, beams?: number[], lamps?: number[]}} S - size
 * @param {object} T - blocks
 */
export function drawShell(f, L, S, T) {
  const iu = S.halfU - S.wall, iv = S.halfV - S.wall, top = L + S.wallH, W = S.windows ?? WINDOW, beams = S.beams ?? BEAMS, lamps = S.lamps ?? LAMPS, rise = u => Math.floor((S.halfU + 1 - Math.abs(u)) * S.pitch);
  f.box(-S.halfU, L - 1, -S.halfV, S.halfU, L - 1, S.halfV, T.trim);
  f.box(-S.halfU, L, -S.halfV, S.halfU, L, S.halfV, T.floor);
  f.box(-iu, L + 1, -iv, iu, top + S.pitch * S.halfU + 2, iv, ID.air); // the inside is air up to the roof
  for (const [u0, v0, u1, v1] of [[-S.halfU, -S.halfV, S.halfU, -S.halfV + S.wall - 1], [-S.halfU, S.halfV - S.wall + 1, S.halfU, S.halfV], [-S.halfU, -S.halfV, -S.halfU + S.wall - 1, S.halfV], [S.halfU - S.wall + 1, -S.halfV, S.halfU, S.halfV]])
    f.box(u0, L + 1, v0, u1, top, v1, T.brick);
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.box(u * S.halfU + (u < 0 ? 0 : -S.wall + 1), L + 1, v * S.halfV + (v < 0 ? 0 : -S.wall + 1), u * S.halfU + (u < 0 ? S.wall - 1 : 0), top + 1, v * S.halfV + (v < 0 ? S.wall - 1 : 0), ID.pillar);
  f.box(-S.halfU, L + 1, -S.halfV, S.halfU, L + PLINTH_H, S.halfV, T.trim);
  f.box(-iu, L + 1, -iv, iu, L + PLINTH_H, iv, ID.air);
  // the gables, the roof (two thick, one block of eave round) and its lining
  for (let u = -S.halfU - 1; u <= S.halfU + 1; u++) {
    const r = rise(u);
    if (Math.abs(u) <= S.halfU) for (const [v0, v1] of [[-S.halfV, -S.halfV + S.wall - 1], [S.halfV - S.wall + 1, S.halfV]]) f.box(u, top + 1, v0, u, top + r - 1, v1, T.brick);
    f.box(u, top + r, -S.halfV - 1, u, top + r + 1, S.halfV + 1, T.roof);
    if (Math.abs(u) < S.halfU - S.wall + 1) f.box(u, top + r - 1, -iv, u, top + r - 1, iv, ID.oak_planks);
  }
  // door: the opening, the frame, a lintel, and a porch of two pillars
  const [d0, d1] = S.doorU, dh = S.doorH, wallV = [-S.halfV, -S.halfV + S.wall - 1];
  f.box(d0, L + 1, wallV[0], d1, L + dh, wallV[1], ID.air);
  f.box(d0 - 2, L + 1, wallV[0], d0 - 1, L + dh + 1, wallV[1], ID.pillar);
  f.box(d1 + 1, L + 1, wallV[0], d1 + 2, L + dh + 1, wallV[1], ID.pillar);
  f.box(d0 - 2, L + dh + 1, wallV[0], d1 + 2, L + dh + 2, wallV[1], ID.polished);
  for (const u of [d0 - 4, d1 + 3]) f.box(u, L + 1, wallV[0] - 3, u + 1, L + dh + 3, wallV[0] - 2, ID.pillar);
  f.box(d0 - 4, L + dh + 3, wallV[0] - 3, d1 + 4, L + dh + 4, wallV[0] - 2, ID.polished);
  // windows: an opening through the wall with a pane in its outer layer
  const cut = (u0, v0, u1, v1, glass) => { f.box(u0, L + WINDOW.from, v0, u1, L + WINDOW.to, v1, ID.air); f.box(glass[0], L + WINDOW.from, glass[1], glass[2], L + WINDOW.to, glass[3], T.glass); };
  for (const side of [-1, 1]) for (const v of W.longAt) {
    const outer = side * S.halfU, inner = side * (S.halfU - S.wall + 1);
    cut(Math.min(outer, inner), v, Math.max(outer, inner), v + WINDOW.wide - 1, [outer, v, outer, v + WINDOW.wide - 1]);
  }
  for (const u of W.frontAt) cut(u, -S.halfV, u + WINDOW.wide - 1, -S.halfV + S.wall - 1, [u, -S.halfV, u + WINDOW.wide - 1, -S.halfV]);
  // tie beams across the hall, and the lamps that hang from them
  for (const v of beams) f.box(-iu, top - 2, v, iu, top - 1, v + 1, ID.oak_log);
  for (const v of lamps) for (const u of LAMP_US) {
    f.box(u, L + LAMP_TOP_H + 1, v, u, top - 3, v, ID.rope);
    f.box(u - 1, L + LAMP_TOP_H - 2, v - 1, u + 1, L + LAMP_TOP_H, v + 1, ID.emberlamp);
  }
}

/**
 * Command. A giant's armchair whose front edge is the sub-frame's v = 0 and that extends back to v = 8: a low seat (the cushion top is 3 blocks
 * over the floor, a sitting giant's knee height), a red cushion, arms (top 5 over the floor), a tall back with a stepped top, and a ladder on the
 * left front leg that climbs to the arm.
 *
 * @param {object} f - ops frame at the chair's front middle, turned so the sitter looks toward local north (-v)
 * @param {number} L - floor y
 */
export function armchair(f, L) {
  for (const [u, v] of [[-5, 0], [3, 0], [-5, 7], [3, 7]]) f.box(u, L + 1, v, u + 1, L + 1, v + 1, ID.oak_log);
  f.box(-5, L + 2, 0, 4, L + 2, 8, ID.oak_planks);
  f.box(-4, L + 3, 1, 3, L + 3, 7, ID.fluff_red);
  for (const u of [-5, 4]) { f.box(u, L + 3, 0, u, L + 4, 8, ID.oak_planks); f.box(u, L + 5, 0, u, L + 5, 8, ID.polished); }
  f.box(-5, L + 3, 7, 4, L + 12, 8, ID.oak_planks);
  f.box(-4, L + 13, 7, 3, L + 13, 8, ID.polished);
  f.box(-2, L + 14, 7, 1, L + 14, 8, ID.polished);
  f.box(-3, L + 4, 6, 2, L + 8, 6, ID.fluff_red);
  f.box(-6, L + 1, 0, -6, L + 5, 0, ladderId(f.face(3)));
}

/**
 * Command. A table of the given top rectangle with four legs and a plank apron, top 2 thick (h 5 and 6), and a ladder on the first leg.
 *
 * @param {object} f @param {number} L
 * @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 - the top, local
 */
export function table(f, L, u0, v0, u1, v1) {
  f.box(u0, L + 5, v0, u1, L + 6, v1, ID.oak_planks);
  for (const [u, v] of [[u0, v0], [u1 - 1, v0], [u0, v1 - 1], [u1 - 1, v1 - 1]]) f.box(u, L + 1, v, u + 1, L + 4, v + 1, ID.oak_log);
  f.box(u0 + 1, L + 4, v0 + 1, u1 - 1, L + 4, v0 + 1, ID.oak_planks);
  f.box(u0 + 1, L + 4, v1 - 1, u1 - 1, L + 4, v1 - 1, ID.oak_planks);
  f.box(u0 - 1, L + 1, v0, u0 - 1, L + 6, v0, ladderId(f.face(3)));
}

/** Command. A bench: a plank seat 3 blocks up on two plank ends. @param {object} f @param {number} L @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 */
export function bench(f, L, u0, v0, u1, v1) {
  f.box(u0, L + 3, v0, u1, L + 3, v1, ID.oak_planks);
  for (const v of [v0 + 1, v1 - 1]) f.box(u0, L + 1, v, u1, L + 2, v, ID.oak_planks);
}

/**
 * Command. A big flat book lying on the floor (1 thick, so you can step on it) with its title in block letters across the cover.
 *
 * @param {object} f @param {number} L @param {number} u0 @param {number} v0 - north-west corner
 * @param {number} wide @param {number} deep - size
 * @param {string[]} lines - title lines, centred
 * @param {number} cover - block id of the cover
 */
export function floorBook(f, L, u0, v0, wide, deep, lines, cover) {
  f.box(u0, L + 1, v0, u0 + wide - 1, L + 1, v0 + deep - 1, cover);
  f.box(u0 + 1, L + 1, v0 + deep - 1, u0 + wide - 2, L + 1, v0 + deep - 1, ID.fluff_white);
  const rows = lines.length * 6 - 1, top = v0 + Math.floor((deep - rows) / 2);
  lines.forEach((text, i) => {
    const cells = textCells(text), w = Math.max(...cells.map(c => c[0])) + 1, left = u0 + Math.floor((wide - w) / 2);
    for (const [c, r] of cells) f.put(left + c, L + 1, top + i * 6 + r, ID.plaster_yellow);
  });
}

/** Command. A giant's bed: a plank frame with high head and low foot, a white mattress, a red blanket and a pillow, with a ladder on its west side. @param {object} f @param {number} L */
function bed(f, L) {
  const [u0, u1, v0, v1] = [10, 18, 8, 28];
  for (const [u, v] of [[u0, v0], [u1 - 1, v0], [u0, v1 - 1], [u1 - 1, v1 - 1]]) f.box(u, L + 1, v, u + 1, L + 2, v + 1, ID.oak_log);
  f.box(u0, L + 3, v0, u1, L + 3, v1, ID.oak_planks);
  f.box(u0, L + 4, v0 + 1, u1, L + 4, v1 - 1, ID.fluff_white);
  f.box(u0 + 1, L + 5, v0 + 4, u1 - 1, L + 5, v1 - 7, ID.fluff_red);
  f.box(u0 + 1, L + 5, v1 - 5, u1 - 1, L + 6, v1 - 2, ID.fluff_white);
  f.box(u0, L + 4, v1, u1, L + 10, v1, ID.oak_planks);
  f.box(u0, L + 11, v1, u1, L + 11, v1, ID.polished);
  f.box(u0, L + 4, v0, u1, L + 6, v0, ID.oak_planks);
  f.box(u0 - 1, L + 1, v0, u0 - 1, L + 6, v0, ladderId(f.face(3)));
}

/** Command. The hearth: a stone breast with a wide firebox holding a log fire, a mantel beam, and a chimney through the south wall. @param {object} f @param {number} L @param {(x: number, y: number, z: number) => number} B */
function hearth(f, L, B) {
  f.box(-9, L + 1, 25, 8, L + 13, 29, B);
  f.box(-6, L + 1, 25, 5, L + 8, 29, ID.air);
  f.box(-6, L, 25, 5, L, 29, ID.slate);
  f.box(-4, L + 1, 27, 3, L + 1, 28, ID.campfire);
  f.box(-4, L + 2, 27, 3, L + 3, 28, ID.oak_log);
  f.box(-2, L + 4, 27, 1, L + 4, 28, ID.emberlamp);
  f.box(-5, L + 14, 28, 4, L + CHIMNEY_H, 35, B);
  f.box(-9, L + 14, 25, 8, L + 14, 29, ID.polished);
  f.box(-9, L + 13, 23, 8, L + 13, 24, ID.oak_log);
}

/** Command. The kitchen corner: a stone counter with a pot of water, a tall shelf, barrels, a stack of crates and two sacks. @param {object} f @param {number} L */
function kitchen(f, L) {
  f.box(16, L + 1, -25, 19, L + 4, -11, ID.stone_brick);
  f.box(16, L + 5, -25, 19, L + 5, -11, ID.polished);
  f.box(18, L + 7, -25, 19, L + 14, -22, ID.bookshelf);
  f.box(16, L + 6, -18, 19, L + 10, -15, ID.slate);
  f.box(17, L + 7, -17, 18, L + 9, -16, ID.water_8);
  f.box(17, L + 10, -17, 18, L + 10, -16, ID.air);
  for (const u of [10, 14]) f.box(u, L + 1, -29, u + 2, L + 4, -26, ID.barrel);
  f.box(10, L + 5, -29, 12, L + 8, -26, ID.barrel);
  f.box(6, L + 1, -29, 9, L + 4, -26, ID.crate);
  f.box(6, L + 5, -29, 8, L + 6, -27, ID.crate);
  f.box(14, L + 1, -24, 15, L + 3, -22, ID.fluff_white);
  f.box(14, L + 4, -24, 15, L + 4, -22, ID.fluff_yellow);
}

/** Command. The workshop corner: a workbench with a vise, a hammer and a lantern, an anvil on a stump, and a tool board on the west wall. @param {object} f @param {number} L */
function workshop(f, L) {
  table(f, L, -18, -28, -12, -22);
  f.box(-18, L + 7, -28, -17, L + 9, -27, ID.slate);
  f.box(-16, L + 7, -25, -13, L + 7, -25, ID.oak_planks);
  f.box(-13, L + 7, -27, -13, L + 7, -23, ID.oak_log);
  f.box(-14, L + 7, -27, -13, L + 9, -26, ID.slate);
  f.box(-14, L + 10, -27, -13, L + 10, -26, ID.lantern);
  f.box(-17, L + 1, -17, -13, L + 2, -14, ID.oak_log);
  f.box(-17, L + 3, -17, -13, L + 3, -14, ID.slate);
  f.box(-16, L + 4, -16, -14, L + 4, -15, ID.deepstone);
  f.box(-18, L + 5, -16, -12, L + 5, -15, ID.basalt);
  f.box(-19, L + 7, -16, -19, L + 14, -10, ID.oak_planks);
  f.box(-18, L + 9, -15, -18, L + 9, -11, ID.slate);
  f.box(-18, L + 11, -15, -18, L + 13, -14, ID.slate);
  f.box(-18, L + 11, -12, -18, L + 12, -11, ID.oak_planks);
}

/** Command. The table setting: plates, a loaf, two mugs and a candle on the table top (the surface is h 6, so things sit from h 7). @param {object} f @param {number} L */
function tableSetting(f, L) {
  for (const [u, v] of [[-5, -20], [0, -20], [-5, -11], [0, -11]]) { f.box(u, L + 7, v, u + 3, L + 7, v + 3, ID.plaster_white); }
  f.box(-4, L + 8, -19, -2, L + 9, -17, ID.thatch);
  f.box(1, L + 8, -10, 2, L + 9, -9, ID.plaster_red);
  for (const [u, v] of [[3, -16], [3, -14]]) { f.box(u, L + 7, v, u + 1, L + 10, v + 1, ID.glass_amber); f.box(u, L + 10, v, u, L + 10, v, ID.air); }
  f.box(-2, L + 7, -15, -1, L + 10, -14, ID.plaster_white);
  f.box(-2, L + 11, -15, -1, L + 11, -14, ID.emberlamp);
}

/** Command. A mouse hole at the foot of the west wall: a small arch with a lantern and a chest in a nook cut into the wall. @param {object} f @param {number} L */
function mouseHole(f, L) {
  f.box(-21, L + 1, -1, -20, L + 3, 0, ID.air);
  f.box(-21, L + 1, -1, -21, L + 1, -1, ID.vault_chest);
  f.box(-21, L + 2, 0, -21, L + 2, 0, ID.lantern);
}

/**
 * Command. The whole hall with its furniture, and the spawn points of its people. Each giant gets a `plan`: stops [{path: [[x, z], ...],
 * y, yaw, act, from, to}] (a window of the day, ctx.timeOfDay 0 sunrise .. 0.75 midnight) read by giants/creatures.js.
 *
 * @param {object} f - ops frame at the middle of the hall
 * @param {{x: number, z: number, L: number, rot: number, seed: number}} site
 * @returns {void}
 */
export function drawHall(f, site) {
  const L = site.L, B = brickAt(site.seed);
  drawShell(f, L, HALL, {brick: B, floor: plankAt, roof: ID.shingle_blue, trim: ID.stone_brick, glass: ID.glass});
  hearth(f, L, B); kitchen(f, L); workshop(f, L); bed(f, L); mouseHole(f, L);
  f.box(-16, L, 19, 7, L, 24, ID.plaster_red);
  f.box(-8, L, -22, 10, L, -6, ID.plaster_blue);
  table(f, L, -3, -20, 6, -8); tableSetting(f, L);
  bench(f, L, -8, -18, -6, -10); bench(f, L, 8, -18, 10, -10);
  armchair(f.sub(CHAIR_AT[0], CHAIR_FRONT, 2), L);
  armchair(f.sub(CHAIR_AT[1], CHAIR_FRONT, 2), L);
  floorBook(f, L, -17, -4, 24, 13, ["SMALL", "FOLK"], ID.plaster_blue);
  return {};
}
