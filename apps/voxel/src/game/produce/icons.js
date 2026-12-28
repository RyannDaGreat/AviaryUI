/**
 * Food icons of the produce module (16 x 16 pixel art): a melon slice and a pumpkin pie. They join the table of `food()` in icons.js by item key;
 * icons.js adds the outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Rind and flesh colours of the melon slice. */
const RIND_DARK = [52, 112, 54], RIND_PALE = [206, 224, 162], SEED = [48, 36, 36];
/** Crust and cream colours of the pie. */
const CRUST = [206, 150, 78], CREAM = [244, 226, 190];

/** Command. Melon slice: a half disc, flat edge up, red flesh with seeds, a pale then dark green rind. */
function melonSlice(p, ic) {
  const flesh = hex(ic.c1), RIM = 0.78, PALE = 0.62;
  p.ellipse(8, 3.5, 7, 9.5, (nd, dx, dy) => dy < 0 ? null : nd > RIM ? RIND_DARK : nd > PALE ? RIND_PALE : dx < -2 && dy < 2.5 ? lighten(flesh, 0.2) : flesh);
  for (const [x, y] of [[5, 6], [8, 8], [11, 6], [7, 5], [10, 9]]) p.set(x, y, SEED);
}

/** Command. Pumpkin pie: a crust ring round orange filling, cream swirl on top, a thick plate edge below. */
function pumpkinPie(p, ic) {
  const fill = hex(ic.c1);
  p.ellipse(8, 10, 7, 3.6, (nd, dx, dy) => dy > 0 ? darken(CRUST, 0.35) : null);
  p.ellipse(8, 8.5, 7, 4.2, (nd, dx, dy) => nd > 0.72 ? (dy < 0 ? lighten(CRUST, 0.2) : CRUST) : dx < -1.5 && dy < 0 ? lighten(fill, 0.25) : fill);
  p.line(6, 8, 10, 8, CREAM); p.line(7, 9, 9, 9, CREAM); p.set(8, 7, CREAM);
  for (const x of [2, 5, 11, 13]) p.set(x, 6 + Math.abs(8 - x) % 2, lighten(CRUST, 0.3));
}

/** Food icon painters by item key (icons.js `food` table). */
export const PRODUCE_FOOD = {melon_slice: melonSlice, pumpkin_pie: pumpkinPie};
