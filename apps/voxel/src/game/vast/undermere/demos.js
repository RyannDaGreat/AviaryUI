/**
 * Demos of Undermere (DEMO RULE), in the sample world "penguin". The numbers come from the Places rows of the nearest city to the origin
 * (agents/.scratchpad/voxel_undermere2/check.mjs prints them); `node tests/demos_node.mjs undermere undermere_relit undermere_skyglass`
 * checks the starts.
 */

/** The sample world's nearest city: its flag key (plan middle "x,z"), so the later demos can start with its devices worked. */
const SITE_KEY = "1233,-590";
/** Eight districts. */
const WELLS = 8;
/** Starts [x, y, z, yaw, pitch]: on the balcony over the dark city; halfway down the Hearth avenue over the lit terraces; in the Skyglass. */
const BALCONY = [1581.5, -359, -589.5, Math.PI / 2, -0.05], VIEW = [1477.5, -399, -589.5, Math.PI / 2, -0.05], SKYGLASS = [1229.5, -344, -923.5, -Math.PI / 2, 0.05];
/** In the Skyglass the demo looks at the daylight coming down through the open hatch (the tower's middle, mid-room). */
const BEAM = [1233.5, -341, -923.5];
/** What a visitor carries: light for the wells, the three books of the Library of Ages for the reading stands of the Stacks, a pick for the counterweight. */
const KIT = [["torch", 24], ["hand_lantern", 1], ["book_kettle", 1], ["book_bough", 1], ["book_noonwatch", 1], ["iron_pickaxe", 1], ["trail_loaf", 6], ["leaf_glider", 1]];
/** Flags of a city with every well lit, the sump empty and the Heart running (runtime.js); the Skyglass adds the open sky. */
const RELIT = [...Array.from({length: WELLS}, (_, s) => `um:well:${SITE_KEY}:${s}`), `um:drained:${SITE_KEY}`, `um:heart:${SITE_KEY}`, `um:awake:${SITE_KEY}`, `um:seen:${SITE_KEY}`];

/** Pure function. A demo's player start from a [x, y, z, yaw, pitch] row. @example startAt([1, 2, 3, 0.5, 0]) // {x: 1, y: 2, z: 3, yaw: 0.5, pitch: 0} */
const startAt = ([x, y, z, yaw, pitch], more = {}) => ({x, y, z, yaw, pitch, ...more});

export const DEMOS = [
  {
    id: "undermere", name: "Undermere (underground city)", icon: "mdi:castle", blurb: "A balcony high in the wall of a cavern four hundred blocks under the ground. Below: a city of terraces round a lake, every lamp out, supper still on the tables. Where did everyone go? Read what they left, count what they counted, and wake the machine under the island. The command palette keeps a log of what you find.",
    spec: {name: "Undermere (underground city)", seed: "penguin", mode: "survival", time: 0.3, give: KIT, wear: ["lamp_cap", "hide_vest"], player: startAt(BALCONY)},
    subject: {open: true},
  },
  {
    id: "undermere_relit", name: "Undermere Relit (underground city)", icon: "mdi:lightbulb-on", blurb: "The same city with the Heart running again: every street lamp lit on every terrace and the roof awake. You stand halfway down the Hearth Quarter's avenue, looking over the terraces to the Moot Hall on its island.",
    spec: {name: "Undermere Relit (underground city)", seed: "penguin", mode: "creative", time: 0.3, give: KIT, player: startAt(VIEW), vignettes: {flags: RELIT}},
    subject: {open: true},
  },
  {
    id: "undermere_skyglass", name: "Undermere: the Skyglass", icon: "mdi:weather-sunny", blurb: "The room at the top of Pell's tower, under the cavern roof, with the hatch open and daylight falling down the shaft. The page on the stand can be read now.",
    spec: {name: "Undermere Skyglass", seed: "penguin", mode: "creative", time: 0.3, give: KIT, player: startAt(SKYGLASS, {flying: true}), vignettes: {flags: [...RELIT, `um:sky:${SITE_KEY}`]}},
    subject: {at: BEAM},
  },
];
