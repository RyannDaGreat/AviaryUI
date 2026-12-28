/**
 * What the Survey left in its boxes (loot.js reads TABLES by name; loot/places.js gives each a place). A row is [item key, least, most, weight].
 *
 * backrooms_reel      the box beside a level's reel: the reel, always, and a drink or a tool
 * backrooms_outpost   a safe room's chest: what a person would leave for the next one through
 */
const SPARES = [["amber_water", 1, 2, 5], ["rope", 1, 3, 2], ["torch", 2, 6, 3], ["trail_loaf", 1, 3, 3], ["glow_stick", 2, 4, 3]];

export const SURVEY_TABLES = {
  backrooms_reel: [{rows: [["reel_fragment", 1, 1, 1]], least: 1, spread: 0}, {rows: SPARES, least: 1, spread: 2}],
  backrooms_outpost: [{rows: SPARES, least: 2, spread: 3}],
};
