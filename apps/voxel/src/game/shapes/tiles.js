/**
 * Tile painters of the shape blocks: the horizontal pillar side and stripped logs. Each is a small change to a painter that
 * already exists, so the new tiles stay in the family of the old ones. `shapeTileRecipes(R)` returns tile name -> painter (tile, colour, rng, name);
 * R is the recipe table built so far (the pillar's carving is looked up there).
 */
import {N, Pixmap, TILE_BYTES} from "../textures/core.js";
import {mix} from "../textures/color.js";
import {baseColor} from "../textures/palette.js";
import {planks} from "../textures/wood.js";
import {ringTop} from "../textures/ground.js";
import {STRIPPED_WOODS} from "./materials.js";

/** Share of the plank colour the end grain of a stripped log is darkened by for its rim. */
const RIM_DARKEN = 0.3;

/** Command. Turns a painted tile a quarter: dst(x, y) = src(y, x), so vertical grain becomes horizontal grain. */
function transposeInto(src, dst) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = src.get(y, x); dst.set(x, y, p, p[3]); }
}

/** Command. Paints a tile with `paint` on a scratch pixmap and writes its transpose into `t`. */
function transposed(paint, t, c, r, name) {
  const scratch = new Pixmap(new Uint8ClampedArray(TILE_BYTES), true);
  paint(scratch, c, r, name);
  transposeInto(scratch, t);
}

/**
 * Pure function. Painters of the shape tiles.
 *
 * @param {Record<string, Function>} R - recipes built so far
 * @returns {Record<string, Function>} tile name to painter (tile, colour, rng, name)
 */
export function shapeTileRecipes(R) {
  const P = {};
  P.pillar_side_h = (t, c, r) => transposed(R.pillar_side, t, baseColor("pillar_side"), r, "pillar_side");
  for (const w of STRIPPED_WOODS) {
    P[`stripped_${w}_log_side_h`] = (t, c, r) => planks(t, c, r);
    P[`stripped_${w}_log_side`] = (t, c, r) => transposed(planks, t, c, r, "");
    P[`stripped_${w}_log_top`] = (t, c, r) => ringTop(t, r, c, mix(c, [0, 0, 0], RIM_DARKEN));
  }
  return P;
}
