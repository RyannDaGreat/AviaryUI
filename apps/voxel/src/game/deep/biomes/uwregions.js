/**
 * The Underworld regions that are only numbers (owner msgs 201, 249, 282i: the Underworld "is pretty boring ... so much monotony"). The Underworld is one
 * open cavern over a lava sea, so its shape is a handful of numbers per column (deep/underworld.js); a region here moves some of those numbers inside its
 * disc, blended in over the rim (column.js underworldBiome). The old province characters (ash plains, rib halls, ember spires) moved here too: they
 * were a map of 640 block cells that read as one layer; now they are regions of their own with sizes and depth-free X/Z placement like the rest.
 *
 * Cost class 2D: a region changes a few numbers per column; it adds no per-cell work.
 */
import {lerp} from "../../noise.js";
import {ID} from "../../blocks.js";
import {UW_DEFAULT} from "../underworld.js";
import {rainbowGlass} from "./glass_blocks.js";
import {RIB, UW_WIDE_GROUP, UW_BIG_GROUP, UW_DELTA_GROUP, uwPlace} from "./uwkit.js";
import {spireKey} from "./spire_geom.js";

/** The value a column has for a number when nothing (province, region) set it: the layer's defaults (underworld.js UW_DEFAULT) and the keys that start at zero or one. */
const BASE = {...UW_DEFAULT, land: -0.2, arches: 0.5, spires: 0.15, dripLength: 1, dripJoin: 0, curtains: 0, needles: 0, dune: 0, ridge: 0, gap: 0, sea: 0, ribs: [3, 7]};

/**
 * Pure function. A column's underworld numbers after a region has pulled the numbers in `want` toward its own values by `w` (0 at the rim, 1 inside).
 * A number may be a pair ([low, high] ranges: peak, ribs), blended end by end.
 *
 * @param {object} u - the column's numbers @param {number} w - 0..1 @param {object} want - {key: value | [low, high]}
 * @returns {object} u with the keys of `want` blended
 * @example towardNumbers({land: 0.2}, 1, {land: -0.1}).land // -0.1
 * @example towardNumbers({land: 0.2}, 0.5, {land: 0}).land // 0.1
 * @example towardNumbers({}, 1, {ribs: [6, 10]}).ribs // [6, 10]
 * @example towardNumbers({}, 0, {drip: 0}).drip // 0.55 (the layer's own value at the rim)
 */
export function towardNumbers(u, w, want) {
  const out = {...u};
  for (const [key, value] of Object.entries(want)) {
    const have = u[key] ?? BASE[key];
    out[key] = Array.isArray(value) ? value.map((v, i) => lerp(have[i], v, w)) : lerp(have, value, w);
  }
  return out;
}

/** Pure function. A region record from its numbers (everything else is data: see the records below). */
const uwRegion = ({numbers, ...rest}) => ({layer: "underworld", uw: (u, w) => towardNumbers(u, w, numbers), ...rest});

/**
 * Obsidian Spires: the old Ember Spires region, its place and numbers unchanged (the wide group's rows decide where every wide region goes, so a row cannot be removed without moving the Ash Plains),
 * with its spires of black glass and red bands like the Great Spire of the Spire City (ember_spires.js, which took the Ember Spires name and its own placement group).
 */
export const OBSIDIAN_SPIRES = uwRegion({
  id: "obsidian_spires", name: "Obsidian Spires", danger: 3, place: uwPlace([250, 600], UW_WIDE_GROUP.id),
  numbers: {land: 0.0, arches: 0.3, spires: 0.7},
  /** Pure function. The spires are obsidian with a band of magma rock every few blocks of height. @example OBSIDIAN_SPIRES.wall({y: 5}, RIB) === ID.obsidian // true */
  wall: (c, code) => code === RIB ? ID[spireKey(Math.floor(c.y))] : 0,
  innerAt: (code, y) => code === RIB ? spireKey(Math.floor(y)) : null,
  fog: [0.080, 0.022, 0.014],
  bed: "orchard_crackle",
  blurb: "A forest of narrow spires of black glass from the lava to the roof, banded in red every few blocks and glowing at the foot.",
  inspect: ["A spire of black glass, thin at the waist, with a band of red rock round it. Its foot is red from the lava round it."],
});

export const LAVA_FALLS = uwRegion({
  id: "lava_falls", name: "Lava Falls", danger: 3, place: uwPlace([110, 300], UW_DELTA_GROUP.id),
  numbers: {land: 0.05, fall: 0.9, curtains: 0.5},
  fog: [0.100, 0.032, 0.010],
  bed: "lava_lap",
  blurb: "Lava pours from the roof in ropes and wide curtains, and the sea under it boils white where it lands.",
  inspect: ["A curtain of lava, a dozen blocks wide, falling from the roof without a sound until it lands."],
});

/**
 * Long Drips: the roof is LONG_DRIP_GAP blocks lower and the islands are taller (their least height is LONG_DRIP_PEAK_LOW over the shore; the layer's roof never comes lower than 39
 * over the sea, and its islands never rise more than 34, so with the layer's own numbers no drip ever touched an island). A drip hanging within LONG_DRIP_JOIN blocks of an island
 * then reaches it, and about one column in a hundred is a black pillar from roof to island (underworld.js dripJoin).
 */
const LONG_DRIP_GAP = -14, LONG_DRIP_PEAK_LOW = 18, LONG_DRIP_PEAK_HIGH = 34, LONG_DRIP_JOIN = 44;

export const LONG_DRIPS = uwRegion({
  id: "long_drips", name: "Long Drips", danger: 2, place: uwPlace([100, 280], UW_DELTA_GROUP.id),
  numbers: {drip: 0.95, dripLength: 2.2, gap: LONG_DRIP_GAP, peak: [LONG_DRIP_PEAK_LOW, LONG_DRIP_PEAK_HIGH], dripJoin: LONG_DRIP_JOIN},
  fog: [0.070, 0.022, 0.010],
  bed: "lava_drips",
  blurb: "The roof hangs thick with cones of black rock, some long enough to touch the islands under them. Every drop that falls echoes under the roof.",
  inspect: ["A drip of black rock longer than a tree, hanging from the roof by its thick end."],
});

export const GLASS_SPIRES = uwRegion({
  id: "glass_spires", name: "Glass Spires", danger: 3, place: uwPlace([100, 270], UW_BIG_GROUP.id),
  numbers: {land: -0.15, needles: 0.55, spires: 0.05},
  /** Pure function. The needles and spires are rainbow glass here, not basalt: bands of colour by height, see through, so the lava shows through them. @example GLASS_SPIRES.wall({y: 0}, RIB) === ID.prism_glass_red // true */
  wall: (c, code) => code === RIB ? ID[rainbowGlass(c.y)] : 0,
  innerAt: (code, y) => code === RIB ? rainbowGlass(y) : null,
  fog: [0.040, 0.030, 0.050], // a cold violet in the red
  bed: "salt_dry",
  blurb: "Thin needles of coloured glass stand on every island, taller than the roof of a house. The colour changes with height, you can see the lava through them, and they ring when something knocks them.",
  inspect: ["A needle of glass in stripes of colour, thin enough to see the lava glow through it."],
});
