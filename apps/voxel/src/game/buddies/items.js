/**
 * Items of the Buddyballs (rules.js BALLS): four tiers of empty ball, the full ball, the Buddy Box (blocks.js), their recipes, and the four gym
 * badges (BADGES). Registered at the very end of items.js
 * (saved item ids never move). Balls are gadgets with `ball` (the tier index) or `fullBall`; buddies/runtime.js handles their right click.
 *
 * A full ball keeps its Buddy's number in the stack's `dur` field: every inventory path (drops, crates, the cursor, saves) already carries `dur`,
 * and the full ball has no `dur` of its own, so no wear bar shows. The Buddy itself is a record in the inventory's `buddies` (runtime.js).
 */
import {BALLS, FULL_BALL, FULL_LOOK} from "./rules.js";
import {BUDDY_BOX} from "./blocks.js";

/** Empty balls stack like throwing things: this many fit one pack slot. */
const BALL_STACK = 16;

/** Recipes: [item key, how many it makes, inputs, station]. Each tier is made from the one below plus a better material. */
const RECIPES = [
  ["twig_ball", 2, [["stick", 2], ["fiber", 1], ["pebble", 1]], "bench"],
  ["copper_ball", 1, [["copper_ingot", 1], ["twig_ball", 1], ["jelly", 1]], "bench"],
  ["iron_ball", 1, [["iron_ingot", 1], ["copper_ball", 1], ["glow_dust", 1]], "bench"],
  ["crystal_ball", 1, [["frostgem", 1], ["iron_ball", 1], ["sunstone", 1]], "bench"],
  [BUDDY_BOX.key, 1, [["copper_ingot", 4], ["#plank", 4], ["twig_ball", 1]], "bench"],
];

/** Tooltip lines of the tiers, from the plainest to the best. */
const DESCS = [
  "Right click to throw and catch a creature. Weaken it first.",
  "Catches half again as well as a twig ball.",
  "Catches more than twice as well as a twig ball.",
  "The best ball: 3.5 times a twig ball. Bosses need one.",
];

/** The gym badges (a gym leader gives one, gyms/): item key, name, the gym's two colours, tooltip. */
export const BADGES = [
  ["badge_glasshouse", "Glasshouse Badge", "#2fbf6a", "#e0c060", "Leader Fern's green glass leaf on brass. You beat the Glasshouse Gym."],
  ["badge_frost", "Frost Rink Badge", "#8ad0ff", "#f2f6ff", "Leader Skadi's snowflake of blue ice. You beat the Frost Rink Gym."],
  ["badge_forge", "Forge Badge", "#ff7a1a", "#2a2222", "Leader Brann's warm black iron cog. You beat the Forge Gym."],
  ["badge_lantern", "Lantern Badge", "#ffd060", "#3a2060", "Leader Noctua's little gold lantern. You beat the Lantern Gym."],
];

/**
 * Command. Registers the ball items, their recipes and the badges.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 * @param {Array<object>} blocks - the block registry (for the Buddy Box's block id)
 */
export function registerBuddyItems(item, R, blocks) {
  BALLS.forEach((b, tier) => item(b.key, b.name, "gadget", {ball: tier, stack: BALL_STACK, desc: DESCS[tier], icon: {kind: "buddyball", c1: b.shell, c2: b.cap}}));
  item(FULL_BALL, "Buddyball", "gadget", {fullBall: true, stack: 1, desc: "A ball with your Buddy in it.", icon: {kind: "buddyball", c1: FULL_LOOK.shell, c2: FULL_LOOK.cap, full: true}});
  const box = blocks.find(b => b.key === BUDDY_BOX.key);
  item(box.key, box.name, "block", {block: box.id, cat: box.cat, desc: box.desc});
  for (const [out, n, ins, station] of RECIPES) R(out, n, ins, station);
  for (const [key, name, c1, c2, desc] of BADGES) item(key, name, "material", {stack: 1, desc, icon: {kind: "badge", c1, c2}});
}
