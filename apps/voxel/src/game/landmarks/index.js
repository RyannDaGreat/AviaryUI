/**
 * Landmarks: the five great places (canyon, mountain, harbour, house, occupied quarter). This file is the one door the rest of the game
 * uses: the terrain profile asks `landmarkShape`, the column generator asks `landmarkBlock`, the structure list takes `LANDMARK_KIND`.
 */
import {siteAt} from "./sites.js";
import {shapeCanyon, blockCanyon} from "./canyon.js";
import {shapeMountain, blockMountain} from "./mountain.js";
import {shapeHarbour} from "./harbour.js";
import {shapeHouse, blockHouse} from "./house.js";
import {shapeOccupied} from "./occupied.js";
import "./canyonplan.js";
import "./harbourplan.js";
import "./houseplan.js";
import "./occupiedplan.js";
import "./mountainplan.js";

export {landmarkView} from "./plan.js";
export {LM_CELL, KINDS, KIND_LIST, siteOfCell, siteAt, nearestSites, toWorld, toLocal} from "./sites.js";

/** Terrain shapers by kind: (site, seed, x, z, hNat) -> {h, biome, amp, noTrees, strata, ...}. */
const SHAPES = {canyon: shapeCanyon, mountain: shapeMountain, harbour: shapeHarbour, house: shapeHouse, occupied: shapeOccupied};
/** Block pickers by kind: (seed, x, y, z, layer, id, wet, lm) -> block id. */
const BLOCKS = {canyon: blockCanyon, mountain: blockMountain, house: blockHouse};

/**
 * Query. The landmark terrain at a world point, or null outside every landmark. Called for every column the terrain profiles, so the
 * miss path is one hash lookup and a distance test.
 *
 * @param {number} seed
 * @param {number} x @param {number} z
 * @param {number} hNat - natural height
 * @returns {object|null} shape result with `kind` and `site` added
 */
export function landmarkShape(seed, x, z, hNat) {
  const site = siteAt(seed, x, z);
  if (!site) return null;
  const shaper = SHAPES[site.kind];
  if (!shaper) return null;
  const lm = shaper(site, seed, x, z, hNat);
  lm.kind = site.kind; lm.site = site; lm.seed = seed;
  return lm;
}

/**
 * Command-free picker. The block a landmark puts in a solid cell, or `id` when it has no opinion.
 *
 * @param {object} lm - what landmarkShape returned for the column
 * @param {number} x @param {number} y @param {number} z
 * @param {number} layer - 0 for the top block of the column, up to 3, then -1 below
 * @param {number} id - the ordinary choice
 * @param {boolean} wet - water lies above this cell
 */
export function landmarkBlock(lm, x, y, z, layer, id, wet) {
  return BLOCKS[lm.kind] ? BLOCKS[lm.kind](lm.seed, x, y, z, layer, id, wet, lm) : id;
}
