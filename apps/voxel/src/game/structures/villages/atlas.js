/**
 * The village rows of the universe atlas (universe/index.js imports them with one line): one fixed village of each style in the home world, so
 * every kind is a real place that can be walked to, listed in Places and shown by a demo. Each row forces a village of its style at a free spot
 * (agents/.scratchpad/villages/find_sites.mjs) and starts the visitor in the outskirts facing the middle (find_starts.mjs, tests/demos_node.mjs).
 * Kept light: it reads nothing.
 */

/** How far a village plan reaches from its centre (structures.js skips columns beyond it): every style stays inside this. */
const REACH = 34;
/** How far from the village the subject may be, and how far above the ground of its middle the subject's point sits. */
const SUBJECT_WITHIN = 60, SUBJECT_UP = 3, TANGLE_SUBJECT_UP = 10;

/** [style, x, z, ground level at the middle, start [x, y, z, yaw, pitch], name, icon, blurb]. */
const TABLE = [
  ["terrace", -520, -520, 40, [-507.5, 41, -519.5, 1.531, 0.12], "Terrace Village", "mdi:terrain", "A hillside village of small stone houses on stepped terraces, with flooded rice paddies between the stairs."],
  ["burrow", 880, 120, 54, [830.5, 59, 121.5, -0.889, 0.18], "Burrow Village", "mdi:home-roof", "Round turf homes dug into the hills, with grass roofs, wooden fronts and little chimney pipes along a winding lane."],
  ["stilts", -80, 600, 34, [-69.5, 34, 606.5, 1.016, 0.12], "Stilt Village", "mdi:home-flood", "Huts on posts over shallow water, joined by plank piers with lanterns."],
  ["tangle", 560, 920, 42, [557.5, 43, 932.5, -0.197, 0.12], "Tangle Village", "mdi:home-city", "A dense cluster of tall colourful houses on crooked alleys, with flat roofs, balconies and outside stairs."],
  ["market", -440, 880, 68, [-451.5, 69, 883.5, -1.275, 0.12], "Market Village", "mdi:store", "A walled village with three gates, a flagstone square with a well and market stalls, and houses facing the streets."],
  ["hamlet", -1040, 0, 43, [-1029.5, 41, 6.5, 1.016, 0.12], "Scattered Hamlet", "mdi:barn", "Farmsteads strung out along one lane: a farmhouse, a barn and a field each, with meadow between."],
];

export const VILLAGE_ROWS = TABLE.map(([style, x, z, level, start, name, icon, blurb]) => ({
  id: `village_${style}`, name, icon, blurb, body: "home", ring: "core", made: "site", reach: "walk",
  sites: [{kind: "village", style, x, z, reach: REACH}],
  start,
  subject: {at: [x, level + (style === "tangle" ? TANGLE_SUBJECT_UP : SUBJECT_UP), z], within: SUBJECT_WITHIN},
}));
