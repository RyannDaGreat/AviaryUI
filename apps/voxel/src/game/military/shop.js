/**
 * The gun shop: a small shop with a glass front, a long counter with a gunsmith gnome behind it, gun racks and ammo crates along the back wall and
 * footlockers at the sides. Local frame: the door faces north (-v). Loot: the racks hold guns, the crates ammo; the gnome buys and sells.
 */
import {building, furn, idOf, makePlan} from "./build.js";

/** Shop footprint (inclusive corners), wall height, pad radius and plan half size. */
const U0 = -7, U1 = 7, V0 = -5, V1 = 5, HEIGHT = 4, PAD = 14, REACH = 20;
/** Natural kind grid. A shop stands near a town, within these distances (blocks) of the town's edge. */
export const SHOP_GRID = {cell: 130, margin: 22, chance: 0.5, tries: 10, salt: 7820, nearMin: 16, nearMax: 120};

/** Command. Draws the shop. */
function drawShop(f, b, {L, pal}) {
  f.fill(U0 - 3, L, V0 - 3, U1 + 3, L, V1 + 3, idOf("pavers"));
  f.fill(U0 - 3, L + 1, V0 - 3, U1 + 3, L + 8, V1 + 3, 0, id => id !== 0);
  building(f, L, {u0: U0, v0: V0, u1: U1, v1: V1, h: HEIGHT, wall: pal.wall, floor: "polished", roof: pal.roof, doors: [{side: "n", at: 0, key: "door_glass"}], windows: true});
  for (const u of [-5, -4, 4, 5]) for (const y of [L + 2, L + 3]) f.set(u, y, V0, idOf("glass"));
  f.fill(-5, L + 1, -1, 5, L + 1, -1, furn(f, "desk_oak", 0)); // the counter
  f.fill(-5, L + 2, -1, 5, L + 2, -1, idOf("glass"));
  f.fill(0, L + 1, -1, 0, L + 2, -1, 0); // a gap in the counter for the gnome to walk through
  for (const u of [-4, 0, 4]) f.set(u, L + 1, V1 - 1, idOf("gun_rack"));
  for (const u of [-6, 6]) { f.set(u, L + 1, 3, idOf("ammo_crate")); f.set(u, L + 1, V0 + 2, idOf("footlocker")); }
  f.set(-2, L + 1, 2, furn(f, "chair_office_black", 0)); f.set(2, L + 3, 0, idOf("lantern")); f.set(-3, L + 3, 0, idOf("lantern"));
  f.spawn("gnome", 0, L + 1, 1, {shop: "gunsmith"});
}

/** Query. The plan of a gun shop. @param {object} gen @param {{x: number, z: number, L: number, rot?: number, palette: string}} site */
export const planShop = (gen, {x, z, L, rot = 0, palette}) => makePlan(gen, {kind: "gun_shop", name: "Gun shop", x, z, L, rot, reach: REACH, pad: PAD, viewV: V0 - 6, palette, draw: drawShop});
