/**
 * Undermere at full scale as a vast/ KIND: one city per CELL x CELL blocks, deep in the Crystal Depths (plan.js, draw.js).
 * Palette (PALETTE DISCIPLINE): deep brick, slate tile, polished stone, oak and brass with amber lamp light; accent: the teal-white of the
 * ceiling crystals and the lake glow. The cavern rock is the layer's own deepstone.
 */
import {CELL, pickSite} from "./plan.js";
import {drawUndermere} from "./draw.js";

export const UNDERMERE = {
  name: "undermere", cell: CELL, salt: 23100,
  pick: pickSite,
  draw: (site, w) => drawUndermere(site, w),
};
