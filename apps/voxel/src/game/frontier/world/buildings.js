/**
 * Painter of the non-house buildings of a town (venues, library, workshops that stand in a house): the same construction as a home (footing, corner posts, wall plate, gable roof with
 * eaves, barred or open windows, a real door) with the features that make each one readable from outside by its function, not by its roof colour:
 *   smithy  - the front wall is open at the forge (three cells), a wide stone chimney at the back, the anvil under the roof;
 *   bakery  - a stone oven bulge against the back wall and a chimney;
 *   tavern  - the widest house of the street (a venue gets the 9-block lot of a house), a sign post and benches at the door, a lantern;
 *   hall    - the tallest (walls 5 high), a bell on the ridge, banner posts at the door;
 *   library - stone walls, rows of bookshelves inside.
 * Every height and size here is invented and not approved by owner.
 */
import {GROUND_Y, idOf, lotFrame} from "./paint.js";
import {homeFrame, placeKind, roof, roofTopAt, ridgeAlongFront} from "./homepaint.js";
import {furnId} from "../../furniture/place.js";
import {ID} from "../../blocks.js";
import {venueLayout} from "./venues.js";
import {MAX_SPAN} from "./sanity.js";

/** Wall heights (blocks over the floor block) of a building and of the tall hall; windows sit WINDOW_Y blocks over the floor. */
export const BUILDING_H = 3, HALL_H = 8, WINDOW_Y = 2; // HALL_H: taller than the wealthiest two-storey house (6), so the hall reads as the tallest from afar (invented, not approved by owner)
/** Blocks a chimney stands above the roof surface before its cap. */
const CHIMNEY_RISE = 2;
/** Blocks of the tavern's sign pole (fence posts) before its board: the board hangs above the door height so it is seen along the street (invented, not approved by owner). */
const SIGN_POLE = 4; // 4: the board hangs a block over the veranda roof (VERANDA_H 3), so the veranda does not hide it from the lane
/** A flat roof of slabs over an open room spans at most this many cells between its walls (sanity.js MAX_SPAN): a wider hall or tavern in a desert town gets a pitched roof instead. */
const FLAT_MAX_SPAN = 8;

/** Wall height of the library: four blocks taller than a house, so its three-block tall windows (TALL_WINDOW_EXTRA more than a plain one) fit under the plate and it is the tall stone building of the street (invented, not approved by owner). */
export const LIBRARY_H = 7, TALL_WINDOW_EXTRA = 2;
/** Wall height of the tavern (a block over a house, so it is the tallest timber building after the hall) and its chimney rise (invented, not approved by owner). */
export const TAVERN_H = 4, TAVERN_CHIMNEY_RISE = 3;

/**
 * What a trade stands in the front margin of its lot, by job (u along the door wall, negative from the right end, one block out): what the trade does shows from the street. `h` is the
 * stack height, `face` means the object turns to face the street. The cell right of the door is the yard stack (paint.js yard), so these keep to the two left cells and the far right one. Invented, not approved by owner.
 */
const TRADE_MARKS = {
  smith: [{u: 0, key: "anvil"}, {u: 1, key: "forge"}, {u: -1, key: "barrel"}],
  baker: [{u: 0, key: "shelf_cubes_oak", face: true}, {u: 1, key: "shelf_cubes_oak", face: true}, {u: -1, key: "crate"}],
  sawyer: [{u: 0, key: "oak_log", h: 2}, {u: 1, key: "workbench"}, {u: -1, key: "oak_log", h: 2}],
  woodcutter: [{u: 0, key: "oak_log", h: 2}, {u: 1, key: "oak_log"}, {u: -1, key: "oak_log", h: 2}],
};
/** The jobs whose front gets a stone apron under the forge opening. */
const APRON_JOBS = ["smith"];

/**
 * Pure function. The front-margin cell of a trade mark of a job (TRADE_MARKS), so a villager can walk to the forge the painter stood there.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job @param {string} key - the mark's block key (e.g. "forge")
 * @returns {number[]} [x, z] of the cell
 * @example markCell({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"}, "smith", "forge").length // 2
 */
export function markCell(lot, job, key) {
  const mark = (TRADE_MARKS[job] ?? []).find(m => m.key === key), f = lotFrame(lot);
  if (!mark) throw new Error(`buildings: job ${job} has no trade mark ${key}`);
  return f.at(mark.u < 0 ? f.w + mark.u : mark.u, -1);
}

/**
 * Command. Stands the trade marks of a job (TRADE_MARKS) in the front margin of a workshop lot, and a cobble apron before the forge of a smithy.
 *
 * @param {Function} put - (x, y, z, id)
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @param {string} job - workshop job ("smith", "baker", "sawyer", "woodcutter"; others have no marks)
 */
export function paintTradeMarks(put, lot, job) {
  const G = GROUND_Y, f = lotFrame(lot), facing = "nesw".indexOf(lot.face);
  (TRADE_MARKS[job] ?? []).forEach(({u, key, h = 1, face}) => {
    const [x, z] = f.at(u < 0 ? f.w + u : u, -1);
    for (let k = 0; k < h; k++) put(x, G + 1 + k, z, face ? furnId(key, facing) : idOf(key));
  });
  if (APRON_JOBS.includes(job)) for (const u of [(f.w - 1) / 2 - 1, (f.w - 1) / 2 + 1].map(Math.floor)) { const [x, z] = f.at(u, -1); put(x, G, z, idOf("cobble")); }
}

/**
 * Command. Paints one building filling its lot.
 *
 * @param {Function} put - (x, y, z, id)
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, core?: boolean}} lot
 * @param {{wall: string, post: string, footing: string|null, roof: string, flat: boolean, windows: string}} style - a palette (palette.js paletteOf)
 * @param {{height?: number, openFront?: Set<number>, bulge?: boolean, chimney?: string|null, wideChimney?: boolean, sign?: boolean, benches?: boolean, bell?: boolean, banners?: boolean}} [feat] - the features of the function (see above); openFront: the cells along the street wall that must stay open (a bench trade's stations and its doorway): the whole front is then an open shopfront with posts only between them (frontPosts), and there is no door leaf
 * @returns {{top: number, roofY: number}} y of the lowest roof layer and of the roof at the middle
 */
export function paintBuilding(put, lot, style, feat = {}) {
  const G = GROUND_Y, {w: W, d: D} = lotFrame(lot), h = feat.height ?? BUILDING_H;
  const fr = homeFrame(lot, W, D), cell = (u, v) => fr.at(u, v), doorU = (W - 1) >> 1;
  const solid = (u, v, y0, y1, key) => { const [x, z] = cell(u, v); for (let y = y0; y <= y1; y++) put(x, y, z, idOf(key)); };
  const plate = !style.wall.startsWith("logwall"), footing = style.footing ?? style.wall;
  const posts = feat.openFront ? new Set(frontPosts(W, feat.openFront)) : null, open = u => posts && !posts.has(u); // an open front: a post where frontPosts puts one, a beam over every other cell, nothing under it
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) solid(u, v, G, G, "oak_planks");
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    if (u > 0 && u < W - 1 && v > 0 && v < D - 1) continue;
    const corner = (u === 0 || u === W - 1) && (v === 0 || v === D - 1), jamb = v === 0 && posts?.has(u);
    if (corner || jamb) { solid(u, v, G + 1, G + h, style.post); continue; }
    if (v === 0 && open(u)) { solid(u, v, G + h, G + h, style.post); continue; }
    solid(u, v, G + 1, G + 1, footing);
    solid(u, v, G + 2, G + h - (plate ? 1 : 0), style.wall);
    if (plate) solid(u, v, G + h, G + h, style.post);
  }
  const win = (u, v) => solid(u, v, G + WINDOW_Y, G + WINDOW_Y + (feat.tallWindows ? TALL_WINDOW_EXTRA : 0), style.windows === "open" ? "air" : style.windows);
  if (!posts) for (const u of [doorU - 2, doorU + 2]) if (u > 0 && u < W - 1) win(u, 0);
  win(0, D >> 1); win(W - 1, D >> 1); win(doorU, D - 1);
  const [dx, dz] = cell(doorU, 0);
  for (let y = G + 1; y <= G + 2; y++) put(dx, y, dz, 0);
  if (!posts) placeKind(put, "door_oak", G + 1, dx, dz, dx, dz, fr.face(0));
  const flat = style.flat && W - 2 <= FLAT_MAX_SPAN && D - 2 <= FLAT_MAX_SPAN, top = G + h + 1, ridgeAlongU = ridgeAlongFront(W, D, lot.core), st = {roof: style.flat && !flat ? "stone_brick" : style.roof, wall: style.wall, flat, post: posts ? "fence" : undefined}; // an open front keeps the roof's king posts thin (fence), so one in the middle of the room does not stand in front of a worker // a desert roof of sandstone has no stairs: the wide hall that cannot be flat gets stone brick ones
  roof(put, fr, W, D, top, st, ridgeAlongU);
  const roofAt = (u, v) => roofTopAt(u, v, W, D, top, ridgeAlongU, flat);
  if (feat.chimney) { // a stone stack on the back wall, rising through the roof, wide for a smithy
    const cells = feat.wideChimney ? [W - 4, W - 3] : [W - 3];
    for (const u of cells) { const [x, z] = cell(u, D - 1), ry = roofAt(u, D - 1); const rise = feat.chimneyRise ?? CHIMNEY_RISE; for (let y = top; y <= ry + rise; y++) put(x, y, z, idOf("stone_brick")); put(x, ry + rise + 1, z, idOf(feat.chimney)); }
  }
  if (feat.bulge) ovenDome(put, cell, G, doorU, D); // the oven against the back wall
  if (feat.sign) { const [x, z] = cell(doorU + 2, -1); put(x, G + 1, z, idOf("sign_post_" + lot.face)); }
  if (feat.hangingSign) { const [x, z] = cell(doorU + 3, -1); for (let k = 1; k <= SIGN_POLE; k++) put(x, G + k, z, idOf("fence")); put(x, G + SIGN_POLE + 1, z, idOf("sign_post_" + lot.face)); } // a tall post with its board over the street: the tavern is known from the lane end
  if (feat.benches) for (const u of [1, W - 2]) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf("bench_oak")); }
  if (feat.sign || feat.benches) { const [x, z] = cell(doorU - 2, -1); put(x, G + 1, z, idOf("barrel")); } // a barrel at the door
  if (feat.bell) { const mid = roofAt(doorU, D >> 1), [x, z] = cell(doorU, D >> 1); put(x, mid + 1, z, idOf("bell")); }
  if (feat.belfry && !flat) belfry(put, cell, W, D, ridgeAlongU, roofAt);
  if (feat.veranda && ID[`${style.roof}_slab`] !== undefined) veranda(put, cell, W, doorU, style, G + VERANDA_H);
  if (feat.portico) portico(put, cell, doorU, G, h);
  if (feat.venue) paintVenue(put, fr, G, h, venueLayout(feat.venue, W, D));
  if (feat.banners) for (const u of [doorU - 2, doorU + 2]) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf("banner_post_" + lot.face)); }
  return {top, roofY: roofAt(doorU, D >> 1)};
}

/** Blocks over the floor the roof of a tavern's veranda lies at (the posts under it are VERANDA_H - 1 high: head room), and the blocks the belfry's posts stand over the ridge before the cap (invented, not approved by owner). */
const VERANDA_H = 3, BELFRY_POST_H = 5;
/** Blocks of the stone pole over the belfry cap, with a lantern on its tip: the hall's light and its top are seen over every roof from the far end of a lane (invented, not approved by owner). */
const SPIRE_H = 2;
/** The cells (u) the tavern's front margin keeps free of veranda posts: the doorway, and where the barrel, the sign and the hanging sign stand (paintBuilding). */
const VERANDA_KEEP = (doorU, W) => new Set([doorU - 1, doorU, doorU + 1, doorU - 2, doorU + 2, doorU + 3, 1, W - 2]);

/**
 * Command. A covered veranda along the whole front of a tavern: a strip of roof slabs one block deep over the front margin, held on posts at the two ends and every fourth cell between, clear of the door and the sign.
 * @param {Function} put @param {(u: number, v: number) => number[]} cell - door-terms cell to world [x, z] @param {number} W @param {number} doorU @param {{roof: string, post: string}} style @param {number} slabY - y of the slab strip
 */
function veranda(put, cell, W, doorU, style, slabY) {
  const keep = VERANDA_KEEP(doorU, W), G = GROUND_Y;
  for (let u = 0; u < W; u++) { const [x, z] = cell(u, -1); put(x, slabY, z, idOf(`${style.roof}_slab`)); }
  for (let u = 0; u < W; u++) if ((u === 0 || u === W - 1 || u % VERANDA_POST_EVERY === 0) && !keep.has(u)) { const [x, z] = cell(u, -1); for (let y = G + 1; y < slabY; y++) put(x, y, z, idOf(style.post)); }
  for (const u of [1, doorU - 2, doorU + 2, W - 2]) { const [x, z] = cell(u, -1); put(x, slabY - 1, z, idOf("lantern_chained")); } // a lantern hangs under the roof strip at each end and either side of the door: the veranda is lit in the evening
}
/** Cells between the posts of a tavern veranda. */
const VERANDA_POST_EVERY = 4;

/**
 * Command. An open stone belfry on the ridge of a hall: four stone posts standing on the roof round the ridge middle, a cap of stone slabs over them, the bell hanging between (the bell is put by the caller).
 * Needs an odd roof across (a ridge row of whole blocks); otherwise nothing is built.
 * @param {Function} put @param {(u: number, v: number) => number[]} cell @param {number} W @param {number} D @param {boolean} ridgeAlongU @param {(u: number, v: number) => number} roofAt - y of the roof block over a cell
 */
function belfry(put, cell, W, D, ridgeAlongU, roofAt) {
  const n = ridgeAlongU ? D : W, m = ridgeAlongU ? W : D;
  if (n % 2 === 0) return;
  const cr = (n - 1) / 2, a0 = m >> 1, uv = (a, c) => (ridgeAlongU ? [a, c] : [c, a]), ridgeY = roofAt(...uv(a0, cr)), brick = idOf("stone_brick");
  for (const da of [-1, 1]) for (const dc of [-1, 1]) { const [u, v] = uv(a0 + da, cr + dc), [x, z] = cell(u, v); for (let y = roofAt(u, v) + 1; y <= ridgeY + BELFRY_POST_H; y++) put(x, y, z, brick); }
  for (let da = -1; da <= 1; da++) for (let dc = -1; dc <= 1; dc++) { const [u, v] = uv(a0 + da, cr + dc), [x, z] = cell(u, v); put(x, ridgeY + BELFRY_POST_H + 1, z, idOf("stone_brick_slab")); }
  const [sx, sz] = cell(...uv(a0, cr));
  for (let k = 1; k <= SPIRE_H; k++) put(sx, ridgeY + BELFRY_POST_H + 1 + k, sz, brick);
  put(sx, ridgeY + BELFRY_POST_H + SPIRE_H + 2, sz, idOf("lantern"));
}

/**
 * Command. A columned porch on a public building (the library): two stone pillars in front of the door and a stone beam over them, so the way in is framed.
 * @param {Function} put @param {(u: number, v: number) => number[]} cell @param {number} doorU @param {number} G - ground y @param {number} h - wall height (the beam lies on top of the wall plate row)
 */
function portico(put, cell, doorU, G, h) {
  const brick = idOf("stone_brick");
  for (const u of [doorU - PORTICO_REACH, doorU + PORTICO_REACH]) { const [x, z] = cell(u, -1); for (let y = G + 1; y <= G + h - 1; y++) put(x, y, z, brick); }
  for (let rise = 0; rise <= PORTICO_REACH; rise++) for (let u = doorU - PORTICO_REACH + rise; u <= doorU + PORTICO_REACH - rise; u++) { const [x, z] = cell(u, -1); put(x, G + h + rise, z, brick); } // the beam, then the stepped pediment over it: the front of a temple
}
/** Cells either side of the door the library's two pillars stand at; the pediment over them is a stepped triangle of the same width (invented, not approved by owner). */
const PORTICO_REACH = 2;

/** The furniture and blocks of a venue's inside: tables and seats (as a house's, meals/hall.js HALL_KEYS tier 1), the counters of the kitchen, and the store's barrels and crates (a crate on every other cell). */
const VENUE_KEYS = {table: "table_dining_oak", seat: "stool_oak", pantry: "counter_drawers_oak", sink: "sink_kitchen_oak", hearth: "fireplace"};

/**
 * Command. Furnishes a tavern or a hall as venues.js lays it out: tables and a stool on every seat cell, the hearth in the back wall (a column of stone above it carries the chimney), the pantry counter and
 * the sink counter beside the cook's place, and barrels and crates along the back wall.
 *
 * @param {Function} put @param {{at: Function, face: Function}} fr - homeFrame @param {number} G - ground y @param {number} h - wall height @param {object} lay - venueLayout result
 */
function paintVenue(put, fr, G, h, lay) {
  const at = ([u, v]) => fr.at(u, v), facing = fr.face(0);
  for (const t of lay.tables) { const [x, z] = at(t); put(x, G + 1, z, furnId(VENUE_KEYS.table, facing)); }
  for (const s of lay.seats) { const [x, z] = at([s.u, s.v]); put(x, G + 1, z, furnId(VENUE_KEYS.seat, fr.face(s.lf))); }
  const [fx, fz] = at([lay.fire.u, lay.fire.v]);
  put(fx, G + 1, fz, furnId(VENUE_KEYS.hearth, fr.face(lay.fire.lf)));
  for (let y = G + 2; y <= G + h; y++) put(fx, y, fz, idOf("stone_brick")); // the chimney column starts in the wall, over the hearth
  for (const [key, cell] of [[VENUE_KEYS.pantry, lay.pantry], [VENUE_KEYS.sink, lay.sink]]) { const [x, z] = at(cell); put(x, G + 1, z, furnId(key, facing)); }
  lay.store.forEach((c, i) => { const [x, z] = at(c); put(x, G + 1, z, idOf(i % 2 === 0 ? "barrel" : "crate")); });
}

/** How high each trade's chimney rises over the roof: the smith's is the tallest in the street, the baker's next (invented, not approved by owner). */
export const CHIMNEY_RISES = {smith: 6, baker: 4};

/** An open shed: post height (blocks over the floor) and the most cells between two posts along a side (a beam over a longer gap would hang, sanity.js MAX_SPAN) (invented, not approved by owner). */
const SHED_POST_H = 3, SHED_POST_GAP = 4;

/**
 * Pure function. The positions 0 .. len - 1 of the posts along a side `len` cells long: both ends and enough between that no gap is wider than SHED_POST_GAP cells.
 * @example shedPosts(11) // [0, 5, 10] (gaps of 4 cells)
 * @example shedPosts(7) // [0, 3, 6]
 */
export function shedPosts(len) {
  const parts = Math.ceil((len - 1) / (SHED_POST_GAP + 1));
  return Array.from({length: parts + 1}, (_, i) => Math.round(i * (len - 1) / parts));
}

/**
 * Pure function. The posts of a street front `len` cells wide that keep clear of the cells a worker stands in line with (so a passer-by on the lane sees the worker, not a post): both ends, and between them the
 * farthest free cell within SHED_POST_GAP + 1 of the last post; when no cell in that reach is free, the farthest free one within the beam's longest span (sanity.js MAX_SPAN).
 * @param {number} len - cells along the front @param {Set<number>} avoid - cells that stay open (the stations, the doorway; the two ends are posts whatever)
 * @returns {number[]} ascending cells, first 0, last len - 1
 * @throws {Error} when the front cannot be spanned without a post in front of an avoided cell
 * @example frontPosts(11, new Set([1, 3, 5, 7, 9])) // [0, 4, 8, 10]
 * @example frontPosts(9, new Set([1, 2, 3, 4, 5, 6, 7])) // [0, 8] (every cell has a station: one beam corner to corner)
 */
export function frontPosts(len, avoid) {
  const posts = [0], farthestFree = (last, reach) => { for (let c = Math.min(last + reach, len - 1); c > last; c--) if (c === len - 1 || !avoid.has(c)) return c; return null; };
  while (posts.at(-1) < len - 1) {
    const last = posts.at(-1), next = farthestFree(last, SHED_POST_GAP + 1) ?? farthestFree(last, MAX_SPAN + 1);
    if (next === null) throw new Error(`buildings: a front ${len} wide cannot keep ${[...avoid]} open and still be spanned (beams carry ${MAX_SPAN} cells)`);
    posts.push(next);
  }
  return posts;
}

/**
 * Command. An open-sided shed filling its lot (a sawyer's, a woodcutter's, a fisher's): log posts along the two long sides and the ends, log beams on top, a gable roof of planks over them and the gable
 * ends filled; the long sides stay open so the work and the timber stack inside show from the street.
 *
 * The street side (v = 0) keeps its posts off the cells in `open` (the cells the workers stand in line with: frontPosts), so the work shows from the lane.
 * @param {Function} put @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {{roof: string, wall: string}} style - the roof stair material and the gable fill @param {Set<number>} [open] - cells along the street side that get no post
 */
export function paintShed(put, lot, style, open = new Set()) {
  const G = GROUND_Y, {w: W, d: D} = lotFrame(lot), fr = homeFrame(lot, W, D), log = idOf("oak_log"), top = G + SHED_POST_H + 1;
  const put3 = (u, v, y) => { const [x, z] = fr.at(u, v); put(x, y, z, log); };
  for (const v of [0, D - 1]) for (const u of v === 0 && open.size ? frontPosts(W, open) : shedPosts(W)) for (let y = G + 1; y <= G + SHED_POST_H; y++) put3(u, v, y);
  for (const u of [0, W - 1]) for (const v of shedPosts(D)) for (let y = G + 1; y <= G + SHED_POST_H; y++) put3(u, v, y);
  for (let u = 0; u < W; u++) for (const v of [0, D - 1]) put3(u, v, G + SHED_POST_H); // the beams along the long sides
  for (let v = 0; v < D; v++) for (const u of [0, W - 1]) put3(u, v, G + SHED_POST_H); // and along the ends
  roof(put, fr, W, D, top, {roof: style.roof, wall: style.wall, flat: false}, ridgeAlongFront(W, D, false));
}

/** The baker's oven dome: how many cells wide it is (centred on the door), how many deep it stands out from the back wall, and how many blocks high its walls go before the cap (invented, not approved by owner). */
const OVEN_WIDTH = 5, OVEN_DEEP = 1, OVEN_HIGH = 3; // one deep: the lot's own margin is the only free ground behind a building (a neighbour row may start 2 blocks past it)

/**
 * Command. A big stone oven against the outside of the back wall of a bakery: a block of stone brick OVEN_WIDTH wide and OVEN_DEEP out, OVEN_HIGH high, rounded off by a row of slabs round a stone cap,
 * so it reads from the street as the bulge of a bread oven.
 *
 * @param {Function} put @param {(u: number, v: number) => number[]} cell - door-terms cell to world [x, z] @param {number} G - ground level @param {number} doorU @param {number} D - depth of the building (the back wall is row D - 1)
 */
function ovenDome(put, cell, G, doorU, D) {
  const half = OVEN_WIDTH >> 1, brick = idOf("stone_brick"), slab = idOf("stone_brick_slab");
  for (let v = D; v < D + OVEN_DEEP; v++) for (let u = doorU - half; u <= doorU + half; u++) {
    const [x, z] = cell(u, v), rim = Math.abs(u - doorU) === half || v === D + OVEN_DEEP - 1;
    for (let y = G + 1; y <= G + OVEN_HIGH; y++) put(x, y, z, brick);
    put(x, G + OVEN_HIGH + 1, z, rim ? slab : brick); // the cap: slabs round the rim, a full block in the middle
  }
}
