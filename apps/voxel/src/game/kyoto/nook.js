/**
 * Kyoto: two small ordinary places at the south-east edge of the town (gaylife295 report, "IYKYK" ideas 9, 12 and 4): a six-seat lantern bar whose owner is called "mama" whatever
 * their gender, with a shelf of bottles that keep their owners' names; and a long Sunday table under a roof where unrelated people of all ages eat together, two chairs left
 * empty for whoever could not come. A bed of violets grows by the bar. Nothing here is labelled: a visitor sees a tiny bar, a table and some flowers. Every function is a Command
 * that draws into a frame (kit.js makeFrame, u east, v south) and takes the plateau level L.
 */
import {P, slab, gableRoof, blockOf} from "./palette.js";

/** The bar's north-west corner (u, v) and its size: 9 wide, 6 deep, the doorway in the north wall. */
export const BAR_AT = [46, 41], BAR_W = 9, BAR_D = 6;
/** The Sunday table's west end (u, v), the number of table cells and the roof height over it. */
export const TABLE_AT = [58, 50], TABLE_LEN = 14, TABLE_ROOF = 4;
/** The stool, chair, bottle, shelf and violet blocks (ids by name: palette.js blockOf throws on an unknown name). */
const STOOL = blockOf("stool_oak"), CHAIR = blockOf("chair_oak"), BOTTLE = blockOf("lt_bottle_glass"), SHELF = blockOf("bookshelf"), MUGS = blockOf("goods_mugs"), VIOLET = blockOf("flower_violet");
/** The stools of the bar (six seats) and the number of regulars who sit at the Sunday table (of the chairs, two stay empty). */
const SEATS = 6, TABLE_PEOPLE = 6;

/**
 * Command. The six-seat bar: plank floor, timber walls, a counter with six stools, a shelf of bottles and mugs behind it, a lantern by the door, a gable roof, "mama" behind the
 * counter and four regulars, and a bed of violets along the east wall.
 *
 * @param {object} f - frame @param {number} L - plateau level
 */
export function drawBar(f, L) {
  const [u0, v0] = BAR_AT, u1 = u0 + BAR_W - 1, v1 = v0 + BAR_D - 1, top = L + 3;
  f.fill(u0, L, v0, u1, L, v1, P.timberLight);
  f.fill(u0, L + 1, v0, u1, top, v1, P.timber);
  f.fill(u0 + 1, L + 1, v0 + 1, u1 - 1, top, v1 - 1, 0);
  f.fill(u0 + 4, L + 1, v0, u0 + 4, L + 2, v0, 0); // the doorway
  f.fill(u0 + 1, L + 2, v1, u1 - 1, L + 2, v1, P.lattice); // a slatted window in the back wall
  for (const u of [u0, u1]) f.fill(u, L + 1, v0, u, top, v0, P.timberRed); // front corner posts
  f.set(u0 + 3, L + 3, v0 - 1, P.redLamp); f.set(u0 + 5, L + 3, v0 - 1, P.redLamp);
  const counterV = v0 + 3;
  f.fill(u0 + 1, L + 1, counterV, u1 - 1, L + 1, counterV, P.table); // the counter
  for (let i = 0; i < SEATS; i++) f.set(u0 + 1 + i, L + 1, counterV - 1, STOOL); // six seats
  f.fill(u0 + 1, L + 1, v1 - 1, u1 - 1, L + 1, v1 - 1, SHELF); // the shelf of kept bottles
  for (let u = u0 + 1; u <= u1 - 1; u++) f.set(u, L + 2, v1 - 1, (u - u0) % 2 ? BOTTLE : MUGS);
  f.set(u1 - 1, L + 2, counterV, P.note); // the note on the end of the counter (notes.js "bar")
  f.set(u0 + 1, L + 1, v1 - 2, P.warmLamp);
  gableRoof(f, u0, u1, v0, v1, top + 1, {over: 1, gable: P.white});
  // the owner behind the counter, and a few regulars on the stools (ordinary people)
  f.spawn("gnome", u0 + 4, L + 1, counterV + 1, {role: "cook"});
  for (const i of [0, 2, 3, 5]) f.spawn("gnome", u0 + 1 + i, L + 1, counterV - 2, {});
  // violets along the east wall
  f.fill(u1 + 1, L, v0, u1 + 2, L, v1, P.grass);
  f.fill(u1 + 1, L + 1, v0, u1 + 2, L + 1, v1, VIOLET);
}

/**
 * Command. The Sunday table: one long table under a tile roof on four posts, chairs along both sides, everyone seated of mixed age; the two chairs at the east end stay empty. A
 * lantern hangs over the middle.
 *
 * @param {object} f - frame @param {number} L - plateau level
 */
export function drawTable(f, L) {
  const [u0, v0] = TABLE_AT, u1 = u0 + TABLE_LEN - 1;
  f.fill(u0 - 1, L, v0 - 2, u1 + 1, L, v0 + 2, P.timberLight);
  f.fill(u0, L + 1, v0, u1, L + 1, v0, P.table);
  for (let u = u0; u <= u1; u++) { f.set(u, L + 1, v0 - 1, CHAIR); f.set(u, L + 1, v0 + 1, CHAIR); }
  for (const [u, v] of [[u0 - 1, v0 - 2], [u1 + 1, v0 - 2], [u0 - 1, v0 + 2], [u1 + 1, v0 + 2]]) f.fill(u, L + 1, v, u, L + TABLE_ROOF, v, P.timberRed);
  f.fill(u0 - 2, L + TABLE_ROOF + 1, v0 - 3, u1 + 2, L + TABLE_ROOF + 1, v0 + 3, slab("slate_tile"));
  f.set(u0 + 6, L + TABLE_ROOF, v0, P.hangLamp);
  f.set(u0 + 6, L + 2, v0, P.note); // the note on the table (notes.js "table")
  // six sit; the last chairs stay empty. Different ages: a child and an elder among them (no `ages` given: the village mix)
  for (let i = 0; i < TABLE_PEOPLE; i++) f.spawn("gnome", u0 + 2 * i, L + 1, v0 + (i % 2 ? 1 : -1), {});
}
