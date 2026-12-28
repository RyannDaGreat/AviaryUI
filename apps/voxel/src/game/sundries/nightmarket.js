/**
 * Night markets: a block of four stalls in every market town big enough for a day market (K 2 and up, structures/town.js). By day the stalls
 * stand shut, crates stacked; from dusk to dawn a trader keeps each one and sells night wares (sundries/nightwares.js) you find nowhere else.
 *
 * This file is read by the world generator (worker side). It reports each stall as a `night_stall` prop record; the runtime (sundries/
 * runtime.js) opens and shuts them.
 */
import {ID} from "../blocks.js";
import {drawStall, drawLamp} from "../structures/buildings.js";
import {offsetFrame} from "../structures/townparts.js";
import {NIGHT_SHOPS} from "./nightwares.js";

/** Stall spots (local u, v of the stall frame) in the 11 x 11 block, and the theme of each. */
const STALLS = [[-3, -4, "night_lights"], [3, -4, "night_herbs"], [-3, 1, "night_curios"], [3, 1, "night_stars"]];
/** Corner posts of the block that carry a light rod on a fence, local (u, v). */
const POSTS = [[-5, -5], [5, -5], [-5, 5], [5, 5]];

/**
 * Command. Draws a night market block (11 x 11, centred on the frame): a path floor, four stalls under night awnings, light rods at the
 * corners, lamps down the walkway, and one `night_stall` prop record per stall where its trader stands.
 *
 * @param {object} f - frame centred on the block centre (structures/kit.js makeFrame)
 * @param {number} L - ground y
 */
export function drawNightMarket(f, L) {
  f.fill(-5, L, -5, 5, L, 5, ID.path); f.fill(-5, L + 1, -5, 5, L + 6, 5, 0, id => id !== 0);
  for (const [u, v, shop] of STALLS) {
    const [a, b] = NIGHT_SHOPS[shop].awning;
    drawStall(offsetFrame(f, u, v), L, a, b);
    f.prop("night_stall", u, L + 1, v + 1, {shop});
  }
  for (const [u, v] of POSTS) { f.fill(u, L + 1, v, u, L + 2, v, ID.fence); f.set(u, L + 3, v, ID.light_rod); }
  for (const v of [-5, 5]) drawLamp(f, 0, L, v);
}
