/**
 * Tokyo: the konbini (convenience store) on the ground floor of the konbini lot (buildings.js lotsOf, `konbini: true`): a glass front facing the avenue, lit white inside, a stripe of
 * teal and white over the glass, rows of shelves with goods, a fridge wall at the back, a counter with a clerk who sells provisions, a few customers. The vending machines beside its door are the lot's own (buildings.js vendingSpots). Drawn after the lot's own building, over its west face and its ground floor. Commands draw into a frame (kit.js makeFrame) at the plateau level L.
 */
import {GROUND_STOREY} from "./layout.js";
import {faceCells, SIDES, doorOf, KONBINI_DOOR_W} from "./buildings.js";
import {T} from "./palette.js";

/** Blocks between two shelf rows, the first shelf's distance from the glass, how far from the north wall the door's aisle ends (shelf rows stay south of it), and the shelves' goods (one per row). */
const ROW_PITCH = 3, SHELF_FROM = 3, AISLE_BACK = 9, GOODS = [T.mugs, T.toys, T.plants];
/** The counter is this long (along the face), and how many customers stand in the aisles. */
const COUNTER_LEN = 4, CUSTOMERS = 3;
/** The shop theme of the clerk (the game's shop themes: trades.js). */
const CLERK_THEME = "provisions";

/**
 * Command. The konbini inside and on the west face of its lot.
 *
 * @param {object} f - frame
 * @param {number} L - plateau level
 * @param {object} lot - the konbini lot (west face on the avenue)
 */
export function drawKonbini(f, L, lot) {
  const {u0, u1, v0, v1} = lot, west = SIDES[3], cells = faceCells(lot, west), door = doorOf(cells);
  f.fill(u0 + 1, L, v0 + 1, u1 - 1, L, v1 - 1, T.terrazzo);
  for (const c of cells) {
    if (c.t === 0 || c.t === cells.length - 1) continue;
    const isDoor = c.t >= door && c.t < door + KONBINI_DOOR_W;
    for (let y = L + 1; y <= L + GROUND_STOREY - 1; y++) f.set(c.u, y, c.v, isDoor ? 0 : T.lit);
    f.set(c.u, L + GROUND_STOREY, c.v, c.t % 2 === 0 ? T.teal : T.white); // the stripe over the glass
  }
  for (let v = v0 + 1; v <= v1 - 1; v += 3) for (let u = u0 + 2; u <= u1 - 2; u += 3) f.set(u, L + GROUND_STOREY, v, T.ceiling); // the lit ceiling
  for (let k = 0, v = v1 - 2; v >= v0 + AISLE_BACK && k < GOODS.length; k++, v -= ROW_PITCH) { // shelf rows run from the glass inward along u, south of the door's aisle
    for (let u = u0 + SHELF_FROM; u <= u1 - 3; u++) { f.set(u, L + 1, v, T.shelf); f.set(u, L + 2, v, GOODS[k]); }
  }
  for (let v = v0 + 1; v <= v1 - 1; v++) { f.set(u1 - 1, L + 1, v, T.fridge); f.set(u1 - 1, L + 2, v, T.fridge); } // the fridge wall
  f.fill(u0 + 2, L + 1, v0 + 1, u0 + 2, L + 1, v0 + COUNTER_LEN, T.counter); // the counter by the north end
  f.spawn("gnome", u0 + 1, L + 1, v0 + 2, {shop: CLERK_THEME});
  for (let i = 0; i < CUSTOMERS; i++) f.spawn("gnome", u0 + 4 + i, L + 1, v1 - 3 - i, {});
}
