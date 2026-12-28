/**
 * Natural villages: the plan of one grid cell. The cell's anchors are the same as ever (kinds.js `inCell`); at each anchor the land decides
 * which style fits (sites.js) and the style plans the village, or declines (a style that cannot place enough buildings gives up and the
 * next anchor is tried).
 */
import {chooseStyle} from "./sites.js";
import {planStyled} from "./index.js";

/** A village needs at least this many buildings, or the anchor is not used. */
const MIN_BUILDINGS = 3;
/**
 * Around the world's origin only the classic round green stands. The demo starts of the sample world (demoviews.js) are tuned to the
 * towns, lattices and farms there, and a new village would push one of them away (towns keep clear of villages): the Market Town and Lattice demos broke.
 */
const ORIGIN_KEEP_OUT = 260;

/**
 * Query. The village plan of a grid cell, or null.
 *
 * @param {Function} inCell - kinds.js `inCell` (tries the cell's anchors in order)
 * @param {object} spec - the village's cell spec ({cell, margin, chance, tries, salt})
 * @param {object} gen - terrain generator
 * @param {number} ix @param {number} iz - cell
 * @param {(gen: object, x: number, z: number) => boolean} roundGreenFits - the old rule of the classic round green (kinds.js)
 */
export const planNaturalVillage = (inCell, spec, gen, ix, iz, roundGreenFits) => inCell(gen, ix, iz, spec, (x, z) => {
  if (roundGreenFits(gen, x, z)) return planStyled(gen, "ring", x, z); // where there always was a village, there still is the same one
  if (Math.hypot(x, z) < ORIGIN_KEEP_OUT) return null;
  const style = chooseStyle(gen, x, z);
  if (!style) return null; // no style fits this land
  const plan = planStyled(gen, style, x, z);
  return plan && plan.houses >= MIN_BUILDINGS ? plan : null;
});
