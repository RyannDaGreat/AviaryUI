/**
 * Blocks and tiles of the Maintenance Chasm: the banded cliff stone (three bands), the grit on top of every terrace. Everything else is the
 * game's ordinary concrete, plaster, parquet, glass and furniture.
 */
import {darken, lighten} from "../../../textures/color.js";

const STONE_A = [172, 168, 156], STONE_B = [122, 120, 114], STONE_C = [146, 152, 142], GRIT = [150, 150, 146];

/** Command. Registers the chasm's blocks. */
export function chasmBlocks(def, own) {
  const rock = {...own, hardness: 3, sound: "stone"};
  def("lvl_strata_a", "Pale Cliff Stone", "lvl_strata_a", {...rock, color: "#aca89c"});
  def("lvl_strata_b", "Dark Cliff Stone", "lvl_strata_b", {...rock, color: "#7a7872"});
  def("lvl_strata_c", "Green-Grey Cliff Stone", "lvl_strata_c", {...rock, color: "#929892"});
  def("lvl_grit", "Grey Grit", "lvl_grit", {...own, hardness: 0.6, sound: "gravel", color: "#969692"});
}

/** Command. A cliff stone tile: a base colour with fine grain and a few horizontal seams. */
function strata(t, r, base, seams) {
  t.each(() => { const n = (r() - 0.5) * 14; return [base[0] + n, base[1] + n, base[2] + n * 0.9]; });
  for (const y of seams) for (let x = 0; x < 16; x++) if (r() < 0.8) t.set(x, y, darken(base, 0.18));
  for (let i = 0; i < 6; i++) t.set(Math.floor(r() * 16), Math.floor(r() * 16), lighten(base, 0.12));
}

/** Query. The chasm's tile painters. */
export function chasmTiles() {
  return {
    lvl_strata_a: (t, c, r) => strata(t, r, STONE_A, [3, 11]),
    lvl_strata_b: (t, c, r) => strata(t, r, STONE_B, [6]),
    lvl_strata_c: (t, c, r) => strata(t, r, STONE_C, [2, 9, 14]),
    lvl_grit: (t, c, r) => t.each(() => { const n = (r() - 0.5) * 30; return [GRIT[0] + n, GRIT[1] + n, GRIT[2] + n]; }),
  };
}
