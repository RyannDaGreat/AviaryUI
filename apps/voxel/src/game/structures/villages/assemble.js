/**
 * Turns the parts of a village plan (lanes, items, ground work) into the draw parts a structure plan holds, and wraps a plan's metadata.
 * A part is {rect, draw(b)}: a world rectangle and a function that draws what it holds into any column that touches the rectangle.
 */
import {growRect} from "../kit.js";
import {hash3, rng} from "../../noise.js";
import {paletteAt} from "../../doors/palettes.js";
import {makeSurvey, boundsOf} from "./grid.js";
import {drawLane} from "./lanes.js";
import {drawItem} from "./items.js";
import {lotOf} from "./lots.js";

/** Margin round an item's pad that its part covers: roof overhang, a post, a ladder. */
const ITEM_REACH = 2;
/** Half size of the ground survey of a village: the village lies inside this square. */
export const SURVEY_RADIUS = 34;

/**
 * Query. Everything a style needs to start planning at a centre: the seeded random stream, the ground survey, the region palette.
 *
 * @param {object} gen - terrain generator
 * @param {string} style - style key (salts the random stream so styles differ at one place)
 * @param {number} cx @param {number} cz - village centre
 * @returns {{gen: object, style: string, cx: number, cz: number, seed: number, rnd: () => number, survey: object, palette: string, id: number}}
 */
export function makeSite(gen, style, cx, cz) {
  const id = hash3(gen.seed, cx, cz, styleSalt(style));
  return {gen, style, cx, cz, seed: gen.seed, rnd: rng(id), survey: makeSurvey(gen, cx, cz, SURVEY_RADIUS), palette: paletteAt(gen, cx, cz), id};
}

/** Pure function. A stable number for a style key. @example styleSalt("hamlet") === styleSalt("hamlet") // true */
export const styleSalt = style => [...style].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7200);

/**
 * Pure function. The part that draws a lane's cells.
 *
 * @param {object} set - cellSet of {y, stair}
 * @param {object} [o] - drawLane options (surface, stairFamily)
 */
export function lanePart(set, o) {
  const cells = set.cells(), rect = growRect(boundsOf(cells), 1);
  return {rect, draw: b => drawLane(b, set, o)};
}

/**
 * Pure function. The parts that draw placed items (homes, barns, fields...): one each, on its own pad.
 *
 * @param {object[]} items - placed items (items.drawItem)
 */
export const itemParts = items => items.map(h => ({rect: growRect(lotOf(h, 0), ITEM_REACH), draw: b => drawItem(b, h), item: h})); // `item`: the placed item, for measuring (tests/village_facing295.mjs reads the door sides)

/**
 * Pure function. A part that puts gnomes on lane cells: `n` cells spread along the lane.
 *
 * @param {number[][]} cells - lane centre cells in order
 * @param {object} set - cellSet of {y} for heights
 * @param {number} n - gnomes
 */
export function walkersPart(cells, set, n) {
  const spots = Array.from({length: n}, (_, k) => cells[Math.floor(cells.length * (k + 1) / (n + 1))]).map(([x, z]) => [x, set.get(x, z).y + 1, z]);
  return {rect: growRect(boundsOf(spots.map(([x, , z]) => [x, z])), 1), draw: b => { for (const [x, y, z] of spots) b.spawn("gnome", x, y, z); }};
}

/**
 * Pure function. The finished plan record of a village.
 *
 * @param {object} site - makeSite result
 * @param {object[]} parts - draw parts, in draw order
 * @param {object} info - {rect, houses, radius, level, layout, ...}: extra fields are kept
 */
export const finishPlan = (site, parts, info) => ({centre: [site.cx, site.cz], style: site.style, parts, ...info});

