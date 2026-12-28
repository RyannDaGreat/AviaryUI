/**
 * Village kinds. One natural structure kind, "village", comes in several styles; each style has its own building vocabulary, materials,
 * roofs and layout logic and fits its own land: see the style files and `sites.js` (which land fits which style). The "ring" style (the round
 * green, the key of the flat-land village) is the organic village of `organic.js` in worlds of era 2 and later; older worlds keep the row layout.
 */
import {makeSite} from "./assemble.js";
import {planHamlet} from "./hamlet.js";
import {planTerrace} from "./terrace.js";
import {planBurrow} from "./burrow.js";
import {planStilts} from "./stilts.js";
import {planTangle} from "./tangle.js";
import {planMarket} from "./market.js";
import {planOrganic} from "./organic.js";
import {planVillage} from "../village.js";
import {median} from "../kit.js";
import {atLeast, ERA_ORGANIC} from "../../world/era.js";

/** Style key to planner. */
export const STYLES = {
  ring: site => (atLeast(site.gen, ERA_ORGANIC) ? planOrganic(site) : planRing(site)),
  hamlet: planHamlet,
  terrace: planTerrace,
  burrow: planBurrow,
  stilts: planStilts,
  tangle: planTangle,
  market: planMarket,
};

/** Ring villages of worlds before era 2 have a fence of this radius, and their level is the median of the ground on two rings of this many points at these radii. */
const RING_FENCE = 24, RING_SAMPLE_RADII = [12, 24], RING_POINTS = 8;

/** Query. The classic ring village of worlds before era 2: a flat disc with a well, houses on rings and a fence. The level is the median of the ground on two rings. */
function planRing(site) {
  const {gen, cx, cz, survey} = site, ys = [survey.h(cx, cz)];
  for (const r of RING_SAMPLE_RADII) for (let i = 0; i < RING_POINTS; i++) ys.push(survey.h(Math.round(cx + Math.cos(i * Math.PI / 4) * r), Math.round(cz + Math.sin(i * Math.PI / 4) * r)));
  return planVillage(gen, cx, cz, median(ys), RING_FENCE);
}

/**
 * Query. Plans a village of a style at a centre.
 *
 * @param {object} gen - terrain generator
 * @param {string} style - key of STYLES
 * @param {number} cx @param {number} cz - centre
 * @returns {object} plan: {rect, parts, houses, centre, radius, level, layout, style}
 */
export function planStyled(gen, style, cx, cz) {
  const planner = STYLES[style];
  if (!planner) throw new Error(`villages: unknown style "${style}"`);
  return planner(makeSite(gen, style, cx, cz));
}

/** Places rows of the village styles: [style, label, blurb]. */
export const VILLAGE_PLACES = [
  ["ring", "Village: round green", "The classic village: houses on rings round a well, inside a fence. In worlds made since era 2 it is an old town: a crooked square with a well and a church, winding lanes, houses of every size and age."],
  ["hamlet", "Village: scattered hamlet", "Farmsteads strung out along one winding lane."],
  ["terrace", "Village: hillside terraces", "Small stone houses on stepped terraces with flooded paddies."],
  ["burrow", "Village: burrow homes", "Turf homes dug into the hills, with grass roofs and chimney pipes."],
  ["stilts", "Village: stilt huts", "Huts on posts over shallow water, joined by plank piers."],
  ["tangle", "Village: tangled alleys", "Tall colourful houses packed along crooked alleys."],
  ["market", "Village: walled market", "A walled village with gates, a square, a well and market stalls."],
];
