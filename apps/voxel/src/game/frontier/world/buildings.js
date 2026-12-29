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
import {homeFrame, placeKind, roof, roofTopAt} from "./homepaint.js";
import {furnId} from "../../furniture/place.js";

/** Wall heights (blocks over the floor block) of a building and of the tall hall; windows sit WINDOW_Y blocks over the floor. */
export const BUILDING_H = 3, HALL_H = 8, WINDOW_Y = 2; // HALL_H: taller than the wealthiest two-storey house (6), so the hall reads as the tallest from afar (invented, not approved by owner)
/** The forge opening: cells either side of the door that stay open in a smithy's front wall (so the forge shows from the street). */
const FORGE_OPEN = 1;
/** Blocks a chimney stands above the roof surface before its cap. */
const CHIMNEY_RISE = 2;

/** Wall height of the library: a block taller than a house, so its two-block tall windows fit under the plate (invented, not approved by owner). */
export const LIBRARY_H = 4;

/**
 * What a trade stands in the front margin of its lot, by job (u along the door wall, negative from the right end, one block out): what the trade does shows from the street. `h` is the
 * stack height, `face` means the object turns to face the street. The cell right of the door is the yard stack (paint.js yard), so these keep to the two left cells and the far right one. Invented, not approved by owner.
 */
const TRADE_MARKS = {
  smith: [{u: 0, key: "anvil"}, {u: 1, key: "forge"}, {u: -1, key: "barrel"}],
  baker: [{u: 0, key: "shelf_cubes_oak", face: true}, {u: 1, key: "shelf_cubes_oak", face: true}, {u: -1, key: "crate"}],
  sawyer: [{u: 0, key: "oak_log", h: 2}, {u: 1, key: "oak_log", h: 2}, {u: -1, key: "workbench"}],
  woodcutter: [{u: 0, key: "oak_log", h: 2}, {u: 1, key: "oak_log", h: 2}, {u: -1, key: "oak_log"}],
};
/** The jobs whose front gets a stone apron under the forge opening. */
const APRON_JOBS = ["smith"];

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
 * @param {{height?: number, openFront?: boolean, bulge?: boolean, chimney?: string|null, wideChimney?: boolean, sign?: boolean, benches?: boolean, bell?: boolean, banners?: boolean}} [feat] - the features of the function (see above)
 * @returns {{top: number, roofY: number}} y of the lowest roof layer and of the roof at the middle
 */
export function paintBuilding(put, lot, style, feat = {}) {
  const G = GROUND_Y, {w: W, d: D} = lotFrame(lot), h = feat.height ?? BUILDING_H;
  const fr = homeFrame(lot, W, D), cell = (u, v) => fr.at(u, v), doorU = (W - 1) >> 1;
  const solid = (u, v, y0, y1, key) => { const [x, z] = cell(u, v); for (let y = y0; y <= y1; y++) put(x, y, z, idOf(key)); };
  const plate = !style.wall.startsWith("logwall"), footing = style.footing ?? style.wall;
  const open = u => feat.openFront && Math.abs(u - doorU) <= FORGE_OPEN;
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) solid(u, v, G, G, "oak_planks");
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    if (u > 0 && u < W - 1 && v > 0 && v < D - 1) continue;
    const corner = (u === 0 || u === W - 1) && (v === 0 || v === D - 1), jamb = v === 0 && Math.abs(u - doorU) === 1 + (feat.openFront ? FORGE_OPEN : 0);
    if (corner || jamb) { solid(u, v, G + 1, G + h, style.post); continue; }
    if (v === 0 && open(u)) { solid(u, v, G + h, G + h, style.post); continue; } // the forge opening: a beam over it, nothing under
    solid(u, v, G + 1, G + 1, footing);
    solid(u, v, G + 2, G + h - (plate ? 1 : 0), style.wall);
    if (plate) solid(u, v, G + h, G + h, style.post);
  }
  const win = (u, v) => solid(u, v, G + WINDOW_Y, G + WINDOW_Y + (feat.tallWindows ? 1 : 0), style.windows === "open" ? "air" : style.windows);
  for (const u of [doorU - 2, doorU + 2]) if (u > 0 && u < W - 1 && !open(u)) win(u, 0);
  win(0, D >> 1); win(W - 1, D >> 1); win(doorU, D - 1);
  const [dx, dz] = cell(doorU, 0);
  for (let y = G + 1; y <= G + 2; y++) put(dx, y, dz, 0);
  if (!feat.openFront) placeKind(put, "door_oak", G + 1, dx, dz, dx, dz, fr.face(0));
  const top = G + h + 1, ridgeAlongU = !lot.core, st = {roof: style.roof, wall: style.wall, flat: style.flat};
  roof(put, fr, W, D, top, st, ridgeAlongU);
  const roofAt = (u, v) => roofTopAt(u, v, W, D, top, ridgeAlongU, style.flat);
  if (feat.chimney) { // a stone stack on the back wall, rising through the roof, wide for a smithy
    const cells = feat.wideChimney ? [W - 4, W - 3] : [W - 3];
    for (const u of cells) { const [x, z] = cell(u, D - 1), ry = roofAt(u, D - 1); for (let y = top; y <= ry + CHIMNEY_RISE; y++) put(x, y, z, idOf("stone_brick")); put(x, ry + CHIMNEY_RISE + 1, z, idOf(feat.chimney)); }
  }
  if (feat.bulge) for (const u of [doorU - 1, doorU, doorU + 1]) { const [x, z] = cell(u, D); put(x, G + 1, z, idOf("stone_brick")); if (u === doorU) put(x, G + 2, z, idOf("stone_brick_slab")); } // the oven against the back wall
  if (feat.sign) { const [x, z] = cell(doorU + 2, -1); put(x, G + 1, z, idOf("sign_post_" + lot.face)); }
  if (feat.benches) for (const u of [1, W - 2]) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf("bench_oak")); }
  if (feat.sign || feat.benches) { const [x, z] = cell(doorU - 2, -1); put(x, G + 1, z, idOf("barrel")); } // a barrel at the door
  if (feat.bell) { const mid = roofAt(doorU, D >> 1), [x, z] = cell(doorU, D >> 1); put(x, mid + 1, z, idOf("bell")); }
  if (feat.banners) for (const u of [doorU - 2, doorU + 2]) { const [x, z] = cell(u, -1); put(x, G + 1, z, idOf("banner_post_" + lot.face)); }
  return {top, roofY: roofAt(doorU, D >> 1)};
}
