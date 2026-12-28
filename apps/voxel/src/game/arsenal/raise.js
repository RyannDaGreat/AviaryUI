/**
 * The raised (aimed down the sights) pose of one gun, from its voxel model or else its own icon: each gun has its sight line at a different height, so the offset is
 * worked out per item, not per hold pose (see sights.js for the maths).
 */
import {iconPixels, isOutlinePixel} from "../icons.js";
import {adsOffset, sightLine} from "./sights.js";
import {gunModelOf, sightOf} from "./gunsmith.js";

/** Icon pixels per side: the hand extrudes one cube per icon pixel. */
const ICON_CELLS = 16;
/** Icon pixels with alpha below this are not part of the model (the same cut as the hand's extrusion, itemmesh.js ALPHA_CUT). */
const ALPHA_CUT = 100;

/**
 * Query (paints the icon). The `use` offset that raises a gun to its sights.
 *
 * @param {object} it - item definition (a gun)
 * @param {{pos: number[], rot: number[], size: number, grip: number[]}} pose - hand.js POSES entry
 * @returns {{pos: number[], rot: number[]}}
 */
export function raisedOffset(it, pose) {
  const model = gunModelOf(it);
  if (model) return adsOffset(pose, sightOf(model), ICON_CELLS);  // a voxel model (gunsmith.js): its named sight line
  const px = iconPixels(it, ICON_CELLS), mask = new Uint8Array(ICON_CELLS * ICON_CELLS);
  for (let i = 0; i < mask.length; i++) {
    const o = i * 4;
    mask[i] = px[o + 3] >= ALPHA_CUT && !isOutlinePixel(px[o], px[o + 1], px[o + 2], px[o + 3]) ? 1 : 0;  // the outline is not modelled
  }
  return adsOffset(pose, sightLine(mask, ICON_CELLS, ICON_CELLS), ICON_CELLS);
}
