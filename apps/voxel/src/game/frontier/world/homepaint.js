/**
 * Painter of a household's house (see homes.js for the rules): maps the design's cells to blocks through `put`. Walls with corner posts, windows, a door, partition
 * walls with doorways between the hall and each bedroom, real furniture (furniture/catalog.js pieces and multi.js beds), a hearth with a chimney that really draws, a roof.
 * Every colour, height and number here is invented and not approved by owner.
 */
import {partsOf, kindOf} from "../../multiblock/define.js";
import {furnId} from "../../furniture/place.js";
import {designHome} from "./homes.js";
import {ID} from "../../blocks.js";
import {GROUND_Y, idOf, lotFrame} from "./paint.js";

/** Wall height (blocks above the floor block), window height, and the height of a doorway between rooms (the lintel is wall). */
const WALL_H = 3, WINDOW_Y = 2, DOORWAY_H = 2;
/** A second storey (the wealthiest households): its headroom in blocks, and the narrowest plan (blocks) that can carry one (every house plan, 7 up). */
const UPPER_H = 2, UPPER_MIN_W = 7;
/** Largest plan (blocks, each way) a poor household can afford to build (invented, not approved by owner). */
const POOR_PLAN = 7;
/** Row v of the side wall where the ladder to the loft hatch stands: past the hall window at row 1, inside every plan. */
const HATCH_V = 3;
/** A roof ridge this long (cells) or longer gets trusses: every TRUSS_EVERY cells along the ridge a triangle of roof material stands under the stairs. Without them a row of stairs that long hangs 3 or more blocks from its end walls while the roof is half laid (sanity.js MAX_CANTILEVER is 2), which a real crew would prop with a truss (invented, not approved by owner). */
const TRUSS_FROM = 9, TRUSS_EVERY = 4;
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
  const room = home.tier === 0 ? POOR_PLAN : Infinity; // a poor household builds small: the plan caps at POOR_PLAN blocks each way
  return designHome(home.people, {maxW: Math.min(f.w, room), maxD: Math.min(f.d, room), tier: home.tier, seed: lot.x0 * 7 + lot.z0});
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
  const wall = style.wall, post = style.post, footing = style.footing ?? wall, plate = !wall.startsWith("logwall"), jamb = [d.doorU - 1, d.doorU + 1];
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
  if (style.porch && lot.core && ID[slab] !== undefined) {
    for (const u of [d.doorU - 1, d.doorU, d.doorU + 1]) { const [x, z] = cell(u, -1); put(x, G + WALL_H, z, idOf(slab)); }
    for (const u of [d.doorU - 1, d.doorU + 1]) { const [x, z] = cell(u, -1); for (let y = G + 1; y < G + WALL_H; y++) put(x, y, z, idOf(post)); }
  }
  if (style.garden) for (const u of [d.doorU - 2, d.doorU + 2]) if (u > 0 && u < W - 1) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf(style.garden)); } // a flower bed under each window beside the door
  if (style.woodpile) { const [x, z] = cell(1, -1); for (let y = G + 1; y <= G + 2; y++) put(x, y, z, idOf(post)); }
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
  const top = G + wallH + 1, ridgeAlongU = !lot.core;
  if (up) { // the second storey: a plank floor over the rooms, windows above, a loft hatch in the side wall reached by a ladder up its outside
    for (let v = 1; v < D - 1; v++) for (let u = 1; u < W - 1; u++) solid(u, v, F, F, "oak_planks");
    const upWin = (u, v) => solid(u, v, F + 1, F + 1, style.windows === "open" ? "air" : style.windows);
    upWin(d.doorU, 0); upWin(d.doorU, D - 1); upWin(0, D >> 1); upWin(W - 1, D >> 1);
    const hatchV = HATCH_V; solid(W - 1, hatchV, F + 1, F + up, "air"); // the loft hatch is in the east side wall, which has no window, porch or garden at that row
    for (let y = G + 1; y <= F; y++) { const [x, z] = cell(W, hatchV); put(x, y, z, idOf(`ladder_${"nesw"[fr.face(1)]}`)); }
  }
  roof(put, fr, W, D, top, style, ridgeAlongU);
  if (fire) chimney(put, cell, fire.u, fire.v, top, W, D, ridgeAlongU, style.flat);
}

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
 * Command. The roof: a gable roof of stairs rising one block per cell from both eaves to a ridge, the eaves hanging one block over the wall on all four sides, the gable
 * ends filled with wall up to the roof; flat (one layer) in desert towns where it hardly rains. The ridge runs along the lane for lots on wide edge plots (eaves to the street)
 * and across it on narrow core plots (gable to the street), the way the plots' shape wants it.
 *
 * @param {Function} put @param {{at: Function, face: Function}} fr @param {number} W @param {number} D @param {number} top - y of the lowest roof layer over the wall
 * @param {{roof: string, wall: string, flat: boolean}} style @param {boolean} ridgeAlongU - ridge parallel to the front wall
 */
export function roof(put, fr, W, D, top, style, ridgeAlongU) {
  const id = idOf(style.roof);
  if (style.flat) { for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) { const [x, z] = fr.at(u, v); put(x, top, z, id); } return; }
  const n = ridgeAlongU ? D : W, m = ridgeAlongU ? W : D, STAIR = "nesw";
  const upslope = c => (c < (n - 1) / 2 ? 1 : -1); // +1: the roof rises towards larger c
  const facing = c => (ridgeAlongU ? fr.face(upslope(c) > 0 ? 2 : 0) : fr.face(upslope(c) > 0 ? 1 : 3));
  for (let a = -1; a <= m; a++) for (let c = -1; c <= n; c++) {
    const [u, v] = ridgeAlongU ? [a, c] : [c, a], [x, z] = fr.at(u, v), eave = c < 0 || c >= n, rise = eave ? -1 : riseAt(c, n);
    const ridge = !eave && n % 2 === 1 && c === (n - 1) / 2;
    put(x, top + rise, z, ridge ? id : idOf(`${style.roof}_stair_${STAIR[facing(eave ? (c < 0 ? 0 : n - 1) : c)]}`));
    if (!eave && (a === 0 || a === m - 1)) for (let y = top; y < top + rise; y++) put(x, y, z, idOf(style.wall)); // the gable end, filled with wall up to the roof
    if (!eave && a > 0 && a < m - 1 && m >= TRUSS_FROM && a % TRUSS_EVERY === 0) for (let y = top; y < top + rise; y++) put(x, y, z, id); // a truss of roof material under the stairs
  }
}

/**
 * Pure function. The height (y of the highest roof block) of the gable roof over cell (u, v) of a W x D house whose lowest layer is at `top`.
 * @example roofTopAt(1, 1, 7, 7, 44, true, false) // 45 (ridge along u, across coordinate v = 1)
 * @example roofTopAt(3, 3, 7, 7, 44, true, false) // 47
 * @example roofTopAt(3, 3, 7, 7, 44, false, true) // 44 (flat)
 */
export const roofTopAt = (u, v, W, D, top, ridgeAlongU, flat) => (flat ? top : top + riseAt(ridgeAxes(u, v, ridgeAlongU).c, ridgeAlongU ? D : W));

/**
 * Command. A chimney over the hearth at interior cell (u, v): the roof is cut open over the fireplace so the shaft (air from the fireplace up) is clear, a ring of stone brick
 * stands round the opening up to above the roof, and a smokestack on the top (chimneys/heat.js: it smokes while the fireplace below burns).
 */
function chimney(put, cell, u, v, top, W, D, ridgeAlongU, flat) {
  const G = GROUND_Y, roofY = roofTopAt(u, v, W, D, top, ridgeAlongU, flat), stackY = roofY + CHIMNEY_RISE, [cx, cz] = cell(u, v);
  for (let y = G + 2; y < stackY; y++) put(cx, y, cz, idOf("stone_brick")); // a one-block shaft, standing on the hearth
  for (const [du, dv] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { // the wider cap: a slab ring just under the smokestack, left out where the roof already is that high
    const [x, z] = cell(u + du, v + dv);
    if (roofTopAt(u + du, v + dv, W, D, top, ridgeAlongU, flat) < stackY - 1) put(x, stackY - 1, z, idOf("stone_brick_slab"));
  }
  put(cx, stackY, cz, idOf("smokestack"));
}
