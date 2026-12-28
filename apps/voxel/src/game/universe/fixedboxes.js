/**
 * The boxes of the fixed sites of the universe seed, as plain numbers with no imports. Natural generators that cannot see a forced request (wild places, landmarks)
 * keep out of them. universe/index.js cannot be imported from those: it loops back through places.js and structures/kinds.js, and the world workers never load it.
 */

import {seedToInt} from "../noise.js";
import {UNIVERSE_SEED} from "./seed.js";

/**
 * The fixed sites of the universe seed (universe/index.js FIXED_SITES): [x, z, reach], the box the site's plan stays inside. Beyond the home disc they are the villages,
 * the Fleet carriers and airbase, the vampire castle and the tank arena. The numbers are copied here and tests/wild.mjs fails when they differ from FIXED_SITES.
 * SEMANTIC BINDING: wild-fixed-sites (members: universe/index.js FIXED_SITES, tests/wild.mjs)
 */
export const FIXED_SITE_BOXES = [
  [0, 440, 45], [760, 1100, 70], [1160, -480, 70], [120, -300, 30], [256, -127, 80], [-99, 272, 110], [300, 200, 100], [8356, 9959, 104], [7840, 130, 176],
  [-520, -520, 34], [880, 120, 34], [-80, 600, 34], [560, 920, 34], [-440, 880, 34], [-1040, 0, 34], [1640, 1320, 182], [-1880, 80, 182], [-3040, -3240, 182], [-1440, -620, 114],
];

/** The middle of the deep mine line's fixed site. Its plan stands on the natural mine of its cell and beside the natural plans around it, so no keep-out runs for it: dropping or moving any of them moves that mine. */
export const DEEP_LINE_AT = [-99, 272];

/**
 * Sites whose keep-out is their real plan rect (plus TIGHT_MARGIN), not the box of their reach: the test facility's box (300, 200, reach 100) is far bigger than its plan
 * [279, 165, 387, 221] and held the fossil giant of Explorer's Road (released, its corner at 200, 290), which the keep-out had dropped. Key "x,z" of the site. tests/wild.mjs checks that each
 * fixed site's real plan still touches its keep-out.
 */
const TIGHT_MARGIN = 8;
const TIGHT_KEEP_OUT = new Map([["300,200", [279 - TIGHT_MARGIN, 165 - TIGHT_MARGIN, 387 + TIGHT_MARGIN, 221 + TIGHT_MARGIN]]]);

/** Pure function. The keep-out rect [x0, z0, x1, z1] of a fixed site: its box of reach, or its tight rect. @example siteKeepOut([300, 200, 100]) // [271, 157, 395, 229] */
export const siteKeepOut = ([x, z, reach]) => TIGHT_KEEP_OUT.get(`${x},${z}`) ?? [x - reach, z - reach, x + reach, z + reach];

/**
 * Pure function. Whether a rectangle touches the keep-out of a fixed site (the deep line's box does not count, see DEEP_LINE_AT).
 *
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 * @example touchesFixedSite([7700, 100, 7740, 140]) // true (the vampire castle reaches 176 blocks from 7840, 130)
 * @example touchesFixedSite([5000, 5000, 5040, 5040]) // false
 * @example touchesFixedSite([-120, 260, -100, 280]) // false (inside the deep line's box)
 * @example touchesFixedSite([160, 290, 210, 380]) // false (beside the test facility's box, clear of its plan)
 */
export const touchesFixedSite = rect => FIXED_SITE_BOXES.some(site => {
  const [x, z] = site, [x0, z0, x1, z1] = siteKeepOut(site);
  return !(x === DEEP_LINE_AT[0] && z === DEEP_LINE_AT[1]) && rect[0] <= x1 && x0 <= rect[2] && rect[1] <= z1 && z0 <= rect[3];
});

/**
 * Pure function. Whether a rectangle touches a fixed site in the world of this seed (only the universe seed has fixed sites).
 *
 * @param {number} seed - integer seed of the world
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 * @example touchesFixedSiteIn(seedToInt("penguin"), [7700, 100, 7740, 140]) // true
 * @example touchesFixedSiteIn(seedToInt("meadow"), [7700, 100, 7740, 140]) // false (no fixed sites in other seeds)
 */
export const touchesFixedSiteIn = (seed, rect) => seed === seedToInt(UNIVERSE_SEED) && touchesFixedSite(rect);

/**
 * Pure function. Whether a rectangle touches the tight keep-out of a fixed site (a site whose real plan is smaller than its box of reach: the test facility) in the world
 * of this seed. A settlement is allowed in the box of a fixed site (the home was laid out around the others) but never on the real plan of a tight one: the facility's
 * levelling cut two natural villages in half (tests/structure_overlap.mjs).
 *
 * @example touchesTightSiteIn(seedToInt("penguin"), [290, 170, 300, 180]) // true
 * @example touchesTightSiteIn(seedToInt("penguin"), [160, 290, 210, 380]) // false
 * @example touchesTightSiteIn(seedToInt("meadow"), [290, 170, 300, 180]) // false
 */
export const touchesTightSiteIn = (seed, rect) => seed === seedToInt(UNIVERSE_SEED) && [...TIGHT_KEEP_OUT.values()].some(k => rect[0] <= k[2] && k[0] <= rect[2] && rect[1] <= k[3] && k[1] <= rect[3]);
