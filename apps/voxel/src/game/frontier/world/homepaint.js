/**
 * Painter of a household's house (see homes.js for the rules): maps the design's cells to blocks through `put`. Walls with corner posts, windows, a door, partition
 * walls with doorways between the hall and each bedroom, real furniture (furniture/catalog.js pieces and multi.js beds), a hearth with a chimney that really draws, a roof.
 * Every colour, height and number here is invented and not approved by owner.
 */
import {partsOf, kindOf} from "../../multiblock/define.js";
import {furnId} from "../../furniture/place.js";
import {designHome} from "./homes.js";
import {HOUSE_SIZES, POOR_FAMILY} from "./layout.js";
import {housePlaces, paintPlaces, TOOL_POST_HEIGHT} from "./places.js";
import {paintKit, KIT_SIDE} from "./homekit.js";
import {ID} from "../../blocks.js";
import {GROUND_Y, idOf, lotFrame} from "./paint.js";

/** Wall height (blocks above the floor block), window height, and the height of a doorway between rooms (the lintel is wall). */
const WALL_H = 3, WINDOW_Y = 2, DOORWAY_H = 2;
/** A second storey (the wealthiest households): its headroom in blocks, and the narrowest plan (blocks) that can carry one (every house plan, 7 up). */
const UPPER_H = 2, UPPER_MIN_W = 7;
/** Row v of the side wall where the ladder to the loft hatch stands: past the hall window at row 1, inside every plan. */
const HATCH_V = 3;
/** A roof ridge this long (cells) or longer gets trusses: every TRUSS_EVERY cells along the ridge a triangle of roof material stands under the stairs. Without them a row of stairs that long hangs 3 or more blocks from its end walls while the roof is half laid (sanity.js MAX_CANTILEVER is 2), which a real crew would prop with a truss (invented, not approved by owner). */
const TRUSS_FROM = 9, TRUSS_EVERY = 4;
/** The most cells of a truss's lowest beam that may hang between two supports: while it is laid from both ends the middle cell of a longer run hangs 3 from either end, and sanity.js allows 2 (MAX_CANTILEVER), so longer beams get a king post under them (invented, not approved by owner). */
const TIE_FREE_MAX = 5;
/** Blocks a chimney rises above the roof ridge line at its place, and its smokestack on top. */
const CHIMNEY_RISE = 2;
/** The house's bed-slot count the sim gives (HOUSE_BEDS in v7): a house with no household data is drawn for this many people at most. */
export const DEFAULT_HOME = {people: [{id: 0, age: 30, slot: 0, partner: null}], tier: 1};

/**
 * Pure function. The frame of a house standing on a lot: its (u, v) cells to world cells, the world facing of each local direction, and continuous points to world block space.
 * The house (W wide, D deep) is centred on the lot's door wall and flush with the front edge of the lot.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} W @param {number} D
 * @returns {{at: (u: number, v: number) => number[], face: (lf: number) => number, world: (U: number, V: number) => number[]}} at = block cell [x, z]; face(lf) = world facing (0 n, 1 e, 2 s, 3 w) of local direction lf (0 toward the door, 1 toward +u, 2 toward the back wall, 3 toward -u); world = block-space point of a continuous (U, V) in which cell c has its centre at c + 0.5
 * @example homeFrame({x0: 0, z0: 0, x1: 8, z1: 8, face: "s"}, 7, 7).at(3, 0) // [4, 8] (the door cell: the middle of the front wall)
 * @example homeFrame({x0: 0, z0: 0, x1: 8, z1: 8, face: "s"}, 7, 7).face(2) // 0 (the back wall is to the north)
 */
export function homeFrame(lot, W, D) {
  const f = lotFrame(lot), ou = (f.w - W) >> 1, at = (u, v) => f.at(ou + u, v), o = at(0, 0);
  const du = [at(1, 0)[0] - o[0], at(1, 0)[1] - o[1]], dv = [at(0, 1)[0] - o[0], at(0, 1)[1] - o[1]];
  const facing = ([dx, dz]) => (dx === 0 ? (dz < 0 ? 0 : 2) : dx > 0 ? 1 : 3);
  const dirs = [[-dv[0], -dv[1]], du, dv, [-du[0], -du[1]]].map(facing);
  return {at, face: lf => dirs[lf], world: (U, V) => [o[0] + 0.5 + du[0] * (U - 0.5) + dv[0] * (V - 0.5), o[1] + 0.5 + du[1] * (U - 0.5) + dv[1] * (V - 0.5)]};
}

/** Pure function. The design a house lot gets: its household and the room the lot allows. @example lotDesign({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [], tier: 1}}).W // 7 */
export function lotDesign(lot) {
  const f = lotFrame(lot), home = lot.home ?? DEFAULT_HOME;
  const poor = home.tier === 0 ? (home.people.length >= POOR_FAMILY ? HOUSE_SIZES.poorFamily : HOUSE_SIZES.poor) : null; // a poor household builds small: the plan caps at the poor lot size (layout.js), deeper for a family
  return designHome(home.people, {maxW: Math.min(f.w, poor?.w ?? Infinity), maxD: Math.min(f.d, poor?.d ?? Infinity), tier: home.tier, seed: lot.x0 * 7 + lot.z0});
}

/** Command. Places a multiblock kind so its footprint fills the world cells [x0..x1] x [z0..z1] (any order) with its bottom at y. */
export function placeKind(put, key, y, xa, za, xb, zb, facing) {
  const kind = kindOf(key), at0 = partsOf(kind, 0, 0, 0, facing), x0 = Math.min(xa, xb), z0 = Math.min(za, zb);
  const dx = x0 - Math.min(...at0.map(p => p[0])), dz = z0 - Math.min(...at0.map(p => p[2]));
  for (const [px, py, pz, id] of partsOf(kind, dx, y, dz, facing)) put(px, py, pz, id);
}

/**
 * Command. Draws the house of a house lot: shell, rooms, furniture, chimney, roof. Clears nothing (paintLot does).
 *
 * @param {Function} put - (x, y, z, id)
 * @param {{wall: string, roof: string, shape: string}} style - the biome's house materials (paint.js STYLE)
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, home?: object}} lot
 * @returns {void}
 */
export function paintHome(put, style, lot) {
  const G = GROUND_Y, d = lotDesign(lot), {W, D} = d, fr = homeFrame(lot, W, D), cell = (u, v) => fr.at(u, v);
  const solid = (u, v, y0, y1, key) => { const [x, z] = cell(u, v); for (let y = y0; y <= y1; y++) put(x, y, z, idOf(key)); };
  const up = style.upper && W >= UPPER_MIN_W ? UPPER_H : 0, wallH = up ? WALL_H + 1 + up : WALL_H, F = G + WALL_H + 1; // F: the upper floor level
  const wall = style.wall, post = style.post, footing = style.footing ?? wall, plate = !wall.startsWith("logwall"), jamb = [d.doorU - 1, d.doorU + 1], ridgeAlongU = ridgeOf(style.form, W, D, lot.core);
  // floor, then the outer walls with corner posts (the frame stands proud as a post)
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) solid(u, v, G, G, "oak_planks");
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    if (u > 0 && u < W - 1 && v > 0 && v < D - 1) continue;
    const corner = (u === 0 || u === W - 1) && (v === 0 || v === D - 1), jambed = v === 0 && jamb.includes(u);
    if (corner) { solid(u, v, G + 1, G + wallH, post); continue; }
    if (jambed) { solid(u, v, G + 1, G + WALL_H, post); if (up) { solid(u, v, G + WALL_H + 1, G + wallH - (plate ? 1 : 0), wall); if (plate) solid(u, v, G + wallH, G + wallH, post); } continue; }
    solid(u, v, G + 1, G + 1, footing); // the footing course: stone where the household can afford it and stone is local
    solid(u, v, G + 2, G + wallH - (plate ? 1 : 0), wall);
    if (plate) solid(u, v, G + wallH, G + wallH, post); // the wall plate: a timber on top of the wall the rafters stand on
  }
  // windows: either side of the door, the side walls of the hall, the back wall of each bedroom
  const glass = (u, v) => solid(u, v, G + WINDOW_Y, G + WINDOW_Y, style.windows === "open" ? "air" : style.windows); // no glass in the sim: barred or open
  for (const u of [d.doorU - 2, d.doorU + 2]) if (u > 0 && u < W - 1) glass(u, 0);
  glass(0, 1); glass(W - 1, 1);
  for (const r of d.rooms) glass((r.u0 + r.u1) >> 1, D - 1);
  // the front door: a real door kind, facing out
  const [dx, dz] = cell(d.doorU, 0);
  for (let y = G + 1; y <= G + DOORWAY_H; y++) put(dx, y, dz, 0);
  placeKind(put, "door_oak", G + 1, dx, dz, dx, dz, fr.face(0));
  // the porch: two posts and a slab roof over the doorstep, on the front of a house whose gable faces the lane (an eave already covers the door otherwise); a wood pile by the corner
  const slab = `${style.roof}_slab`;
  if (style.porch && !ridgeAlongU && ID[slab] !== undefined) {
    for (const u of [d.doorU - 1, d.doorU, d.doorU + 1]) { const [x, z] = cell(u, -1); put(x, G + WALL_H, z, idOf(slab)); }
    for (const u of [d.doorU - 1, d.doorU + 1]) { if (u === d.doorU + KIT_SIDE.lantern) continue; const [x, z] = cell(u, -1); for (let y = G + 1; y < G + WALL_H; y++) put(x, y, z, idOf(post)); } // the cell of the lantern post (homekit.js) has no porch post: the lantern stands there
  }
  if (style.garden) for (const u of [d.doorU - 2, d.doorU + 2]) if (u > 0 && u < W - 1) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf(style.garden)); } // a flower bed under each window beside the door
  const places = housePlaces(lot, d);
  if (style.woodpile) { const x = Math.floor(places.stack.x), z = Math.floor(places.stack.z); for (let y = G + 1; y < G + 1 + places.stack.height; y++) put(x, y, z, idOf(post)); } // the firewood stands at the end of the door kit (homekit.js pile), the chopping block beside it // firewood, stacked higher for a bigger household
  paintPlaces(put, places); // the tool post by the door
  paintKit(put, places.kit, {post: idOf("fence"), bench: furnId("bench_oak", places.kit.bench.facing), block: idOf("oak_log"), crate: idOf("crate")}, places.tool);
  for (let k = 1; k < TOOL_POST_HEIGHT; k++) put(Math.floor(places.tool.x), places.tool.y + k, Math.floor(places.tool.z), 0); // the post's upper cells: the crate stands alone // the lantern post, the bench and the chopping block of the evening (homekit.js)
  // partition walls and doorways
  for (const [u, v] of d.walls) solid(u, v, G + 1, G + WALL_H, wall);
  for (const [u, v] of d.doorways) { const [x, z] = cell(u, v); for (let y = G + 1; y <= G + DOORWAY_H; y++) put(x, y, z, 0); }
  // furniture
  for (const it of d.items) {
    if (it.t === "furn") { const [x, z] = cell(it.u, it.v); put(x, G + 1, z, furnId(it.key, fr.face(it.lf))); continue; }
    const [xa, za] = cell(it.u0, it.v0), [xb, zb] = cell(it.u1, it.v1);
    placeKind(put, it.key, G + 1, xa, za, xb, zb, fr.face(it.lf));
  }
  // a lamp on the front wall beside the door and one in each bedroom
  const lamp = (u, v, lf) => { const [x, z] = cell(u, v); put(x, G + 2, z, furnId("lamp_sconce", fr.face(lf))); };
  lamp(d.doorU - 1, 1, 2);
  // the hearth chimney: the fireplace is at (1, hearth row); the shaft above it is air through the roof, ringed by masonry, a smokestack on top
  const fire = d.items.find(i => i.t === "furn" && i.key === "fireplace");
  const top = G + wallH + 1;
  if (up) { // the second storey: a plank floor over the rooms, windows above, a loft hatch in the side wall reached by a ladder up its outside
    for (let v = 1; v < D - 1; v++) for (let u = 1; u < W - 1; u++) solid(u, v, F, F, "oak_planks");
    const upWin = (u, v) => solid(u, v, F + 1, F + 1, style.windows === "open" ? "air" : style.windows);
    upWin(d.doorU, 0); upWin(d.doorU, D - 1); upWin(0, D >> 1); upWin(W - 1, D >> 1);
    const hatchV = HATCH_V; solid(W - 1, hatchV, F + 1, F + up, "air"); // the loft hatch is in the east side wall, which has no window, porch or garden at that row
    for (let y = G + 1; y <= F; y++) { const [x, z] = cell(W, hatchV); put(x, y, z, idOf(`ladder_${"nesw"[fr.face(1)]}`)); }
  }
  roof(put, fr, W, D, top, {...style, keepClear: walkways(d)}, ridgeAlongU);
  if (style.patched && !style.flat) patchRoof(put, fr, W, D, top, ridgeAlongU, lot.x0 * PATCH_SEED_X + lot.z0);
  if (style.yard) yardWall(put, lot, style.yard, style.post, up ? [cell(W, HATCH_V)] : []);
  if (fire) chimney(put, cell, fire.u, fire.v, top, W, D, ridgeAlongU, style.flat);
}

/** Seed multiplier of a lot's patches (lot.x0 * this + lot.z0), the number of patches on a poor roof, and the plank block a hole is mended with (invented, not approved by owner). */
const PATCH_SEED_X = 7, PATCH_COUNT = 3, PATCH_BLOCK = "oak_planks";
/** Blocks the posts at the gate of a yard wall stand high (a person's height and a head more: the gate is found from the lane). */
const GATE_POST_H = 2;

/**
 * Pure function. The slope cells (a along the ridge, c across it) of the roof's holes a poor household has mended: PATCH_COUNT cells off the ridge, never at a gable end or the eaves' edge.
 * @param {number} n - roof cells across the ridge @param {number} m - roof cells along it @param {number} seed
 * @returns {Array<{a: number, c: number}>}
 * @example patchCells(7, 7, 3).length // 3
 * @example patchCells(7, 7, 3).every(p => p.a > 0 && p.a < 6 && p.c !== 3) // true
 */
export function patchCells(n, m, seed) {
  const out = [], across = Array.from({length: n}, (_, c) => c).filter(c => c !== (n - 1) / 2);
  for (let k = 0; k < PATCH_COUNT; k++) {
    const r = Math.imul(seed + k + 1, 2654435761) >>> 0;
    out.push({a: 1 + (r % Math.max(1, m - 2)), c: across[(r >>> 8) % across.length]});
  }
  return out;
}

/**
 * Command. Mends a poor roof: a few stair cells of the slope are a plank block instead (the mended holes), at the same height as the stair they replace.
 * @param {Function} put @param {{at: Function}} fr @param {number} W @param {number} D @param {number} top - y of the lowest roof layer @param {boolean} ridgeAlongU @param {number} seed
 */
function patchRoof(put, fr, W, D, top, ridgeAlongU, seed) {
  const n = ridgeAlongU ? D : W, m = ridgeAlongU ? W : D;
  for (const {a, c} of patchCells(n, m, seed)) { const [x, z] = fr.at(...(ridgeAlongU ? [a, c] : [c, a])); put(x, top + riseAt(c, n), z, idOf(PATCH_BLOCK)); }
}

/**
 * Command. The yard wall of a wealthy house: `block` (a wall or fence) one high along both sides and the back of the lot's one-block margin, open on the lane side, with a post of the house's
 * timber at each end of the gate. Cells in `skip` (where the loft ladder stands) are left open.
 * @param {Function} put @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} block - "stone_wall" or "fence" @param {string} post @param {number[][]} skip - [x, z] cells to leave
 */
function yardWall(put, lot, block, post, skip) {
  const G = GROUND_Y, f = lotFrame(lot), id = idOf(block), open = new Set(skip.map(([x, z]) => x + "," + z));
  const at = (u, v) => f.at(u, v), wallAt = (u, v) => { const [x, z] = at(u, v); if (!open.has(x + "," + z)) put(x, G + 1, z, id); };
  for (let v = 0; v <= f.d; v++) { wallAt(-1, v); wallAt(f.w, v); }
  for (let u = 0; u < f.w; u++) wallAt(u, f.d);
  for (const u of [-1, f.w]) { const [x, z] = at(u, -1); for (let k = 1; k <= GATE_POST_H; k++) put(x, G + k, z, idOf(post)); }
}

/**
 * Pure function. Whether a roof ridge runs along the front wall (u): along the longer side, so the slope across the ridge is as short as the house allows (a roof 13 cells across is a hill of
 * stairs a crew cannot hold up while it is half laid, sanity.js); for a square plan the plot decides: eaves to the lane on a wide edge plot, gable to the lane on a narrow core plot.
 * @param {number} W - width along the front @param {number} D - depth @param {boolean} core - the narrow core plot
 * @returns {boolean}
 * @example ridgeAlongFront(13, 11, true) // true (the long side wins)
 * @example ridgeAlongFront(9, 9, true) // false (square: a core plot turns its gable to the lane)
 * @example ridgeAlongFront(7, 9, false) // false
 */
export const ridgeAlongFront = (W, D, core) => (W === D ? !core : W > D);

/**
 * Pure function. Whether the ridge runs along the lane for a house of a form (palette.js form): a cottage turns its gable to the lane, a long house its eaves, any other house as ridgeAlongFront
 * says. The form only picks the way a plan allows: a roof more than 9 cells across cannot be held up half built, so a cottage wider than 9 or a long house deeper than 9 keeps the plot's way.
 * @param {string|undefined} form @param {number} W @param {number} D @param {boolean} core @returns {boolean}
 * @example ridgeOf("cottage", 7, 7, false) // false (gable to the lane; a plain 7 by 7 edge plot would have its eaves there)
 * @example ridgeOf("long house", 13, 9, true) // true
 * @example ridgeOf(undefined, 9, 9, true) // false
 */
export const ridgeOf = (form, W, D, core) => (form === "cottage" && W <= MAX_ROOF_ACROSS ? false : form === "long house" && D <= MAX_ROOF_ACROSS ? true : ridgeAlongFront(W, D, core));
/** The widest roof (cells across the ridge) that can be held up while it is half laid (sanity.js). */
const MAX_ROOF_ACROSS = 9;

/**
 * Pure function. The across-the-ridge and along-the-ridge coordinates of cell (u, v): a ridge along the front wall (the lane) is along u, one across the lane along v.
 * @example ridgeAxes(2, 5, true) // {c: 5, a: 2}
 * @example ridgeAxes(2, 5, false) // {c: 2, a: 5}
 */
const ridgeAxes = (u, v, ridgeAlongU) => (ridgeAlongU ? {c: v, a: u} : {c: u, a: v});

/**
 * Pure function. Roof rise (blocks over the lowest roof layer) at across-coordinate c of a roof n cells across: 0 at the eaves, rising one per cell to the ridge.
 * @example riseAt(0, 7) // 0
 * @example riseAt(3, 7) // 3 (the ridge)
 * @example riseAt(4, 7) // 2
 */
const riseAt = (c, n) => Math.min(c, n - 1 - c);

/**
 * Pure function. The across-coordinates c where a truss over a roof n cells across needs a king post under its lowest beam (cells 1 .. n-2) so that no run of beam between posts
 * or eaves is longer than TIE_FREE_MAX: none for narrow roofs, one in the middle for 8 to 13 across, more for wider ones.
 * @param {number} n - roof cells across
 * @returns {number[]}
 * @example tiePosts(7) // []
 * @example tiePosts(9) // [4]
 * @example tiePosts(15) // [5, 9]
 */
export const tiePosts = n => { const k = Math.max(0, Math.ceil((n - 2 - TIE_FREE_MAX) / (TIE_FREE_MAX + 1))); return Array.from({length: k}, (_, i) => Math.round((i + 1) * (n - 1) / (k + 1))); };

/** An empty set (the walkways of a roof that keeps none clear). */
const NONE = new Set();

/**
 * Pure function. The cells of a house a body must be able to walk through and so no roof post may stand on: each partition doorway and the cell on either side of it (the hall side and the bedroom side), and the cells inside the front door.
 * @param {{doorU: number, doorways: number[][]}} d - a design (homes.js designHome) @returns {Set<string>} "u,v" keys in door terms
 * @example [...walkways({doorU: 5, doorways: [[2, 4]]})].join(" ") // "2,4 2,3 2,5 5,0 5,1"
 */
export const walkways = d => new Set([...d.doorways.flatMap(([u, v]) => [[u, v], [u, v - 1], [u, v + 1]]), [d.doorU, 0], [d.doorU, 1]].map(([u, v]) => u + "," + v));

/**
 * Command. The roof: a gable roof of stairs rising one block per cell from both eaves to a ridge, the eaves hanging one block over the wall on all four sides, the gable
 * ends filled with wall up to the roof; flat (one layer) in desert towns where it hardly rains. The ridge runs along the lane for lots on wide edge plots (eaves to the street)
 * and across it on narrow core plots (gable to the street), the way the plots' shape wants it.
 *
 * @param {Function} put @param {{at: Function, face: Function}} fr @param {number} W @param {number} D @param {number} top - y of the lowest roof layer over the wall
 * @param {{roof: string, wall: string, flat: boolean}} style @param {boolean} ridgeAlongU - ridge parallel to the front wall
 */
export function roof(put, fr, W, D, top, style, ridgeAlongU) {
  const id = idOf(style.roof), logId = idOf(style.post ?? "oak_log");
  if (style.flat) { for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) { const [x, z] = fr.at(u, v); put(x, top, z, id); } return; }
  const n = ridgeAlongU ? D : W, m = ridgeAlongU ? W : D, STAIR = "nesw";
  const upslope = c => (c < (n - 1) / 2 ? 1 : -1); // +1: the roof rises towards larger c
  const facing = c => (ridgeAlongU ? fr.face(upslope(c) > 0 ? 2 : 0) : fr.face(upslope(c) > 0 ? 1 : 3));
  for (let a = -1; a <= m; a++) for (let c = -1; c <= n; c++) {
    const [u, v] = ridgeAlongU ? [a, c] : [c, a], [x, z] = fr.at(u, v), eave = c < 0 || c >= n, rise = eave ? -1 : riseAt(c, n);
    const ridge = !eave && n % 2 === 1 && c === (n - 1) / 2;
    put(x, top + rise, z, ridge ? id : idOf(`${style.roof}_stair_${STAIR[facing(eave ? (c < 0 ? 0 : n - 1) : c)]}`));
    if (!eave && (a === 0 || a === m - 1)) for (let y = top; y < top + rise; y++) put(x, y, z, idOf(style.wall)); // the gable end, filled with wall up to the roof
    if (!eave && a > 0 && a < m - 1 && m >= TRUSS_FROM && a % TRUSS_EVERY === 0) {
      for (let y = top; y < top + rise; y++) put(x, y, z, id); // a truss of roof material under the stairs
      if (tiePosts(n).includes(c) && !(style.keepClear ?? NONE).has(u + "," + v)) for (let y = GROUND_Y + 1; y < top; y++) put(x, y, z, logId); // a king post under the beam of a wide roof, down to the floor (not in a doorway or a walkway: keepClear)
    }
  }
  for (const a of dormerCentres(m, style.dormers ?? 0)) dormer(put, fr, top, a, ridgeAlongU, style, idOf(`${style.roof}_stair_${STAIR[facing(1)]}`));
}

/**
 * Pure function. Where along the ridge (cell a, 0 .. m-1) the dormers of a roof m cells long stand: one in the middle, two at the thirds. A dormer is 3 cells wide and stays
 * clear of the gable ends (a from 2 to m - 3); two need room for both side by side (m of 8 or more).
 * @example dormerCentres(9, 1) // [4]
 * @example dormerCentres(9, 2) // [2, 6]
 * @example dormerCentres(7, 2) // [3] (too short for two)
 */
export function dormerCentres(m, count) {
  if (!count || m < 5) return [];
  return count >= 2 && m >= 8 ? [2, m - 3] : [m >> 1];
}

/**
 * Command. One dormer on the front slope, at row c = 1 of the roof: two cheeks of roof material and a window between them, up one block above the slope, under a hood of roof stairs
 * that is level with the roof row behind it. The shed blocks it replaces are the slope's stairs at those cells.
 * @param {Function} put @param {{at: Function}} fr @param {number} top - y of the lowest roof layer @param {number} a - cell along the ridge of the dormer's middle
 * @param {boolean} ridgeAlongU @param {{wall: string, windows: string}} style @param {number} stairId - block id of the slope's stair at row 1
 */
function dormer(put, fr, top, a, ridgeAlongU, style, stairId) {
  const at = (da, y) => { const [x, z] = fr.at(...(ridgeAlongU ? [a + da, 1] : [1, a + da])); return [x, y, z]; };
  for (const da of [-1, 1]) put(...at(da, top), idOf(style.roof)); // the cheek's foot, held by the eave stair beside it (without it the cheek hangs from the stairs a cell off while the roof is half laid)
  for (const da of [-1, 1]) put(...at(da, top + 1), idOf(style.roof)); // roof material, so the build order lays the cheeks with the roof, not in the wall phase before the stairs that hold them
  put(...at(0, top + 1), style.windows === "open" ? 0 : idOf(style.windows));
  for (const da of [-1, 0, 1]) put(...at(da, top + 2), stairId);
}

/**
 * Pure function. The height (y of the highest roof block) of the gable roof over cell (u, v) of a W x D house whose lowest layer is at `top`.
 * @example roofTopAt(1, 1, 7, 7, 44, true, false) // 45 (ridge along u, across coordinate v = 1)
 * @example roofTopAt(3, 3, 7, 7, 44, true, false) // 47
 * @example roofTopAt(3, 3, 7, 7, 44, false, true) // 44 (flat)
 */
export const roofTopAt = (u, v, W, D, top, ridgeAlongU, flat) => (flat ? top : top + riseAt(ridgeAxes(u, v, ridgeAlongU).c, ridgeAlongU ? D : W));

/**
 * Command. A chimney over the hearth at interior cell (u, v): the roof is cut open over the fireplace so the shaft (air from the fireplace up) is clear, a column of stone brick
* stands up from it to clear above the ridge, and a smokestack on the top (chimneys/heat.js: it smokes while the fireplace below burns).
 */
function chimney(put, cell, u, v, top, W, D, ridgeAlongU, flat) {
  const G = GROUND_Y, roofY = roofTopAt(u, v, W, D, top, ridgeAlongU, flat), ridgeY = flat ? top : top + (((ridgeAlongU ? D : W) - 1) >> 1), [cx, cz] = cell(u, v);
  const stackY = Math.max(roofY, ridgeY) + CHIMNEY_RISE; // a plain stack that stands clear above the ridge, not only above the roof at its own cell
  for (let y = G + 2; y < stackY; y++) put(cx, y, cz, idOf("stone_brick")); // a one-block shaft, standing on the hearth
  put(cx, stackY, cz, idOf("smokestack")); // the cap: one smokestack block, no wider than the shaft (a ring of slabs round it read as a grey cross lying on the roof)
}
