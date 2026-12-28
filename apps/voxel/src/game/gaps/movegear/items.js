/**
 * Movement gear (owner msg 191: what people would be sad to find missing). Worn pieces are armour with a special effect, like Spring Boots and Fin
 * Boots (armor/catalog.js): Speed Boots, Jump Boots, Water Walking Boots, Ice Skates, Rocket Boots (feet) and Climbing Claws (legs). The Umbrella
 * and the Jump Bottle work while held. What each field does in the physics is written at the top of movegear/rules.js.
 * Registered by its own call appended at the end of items.js (not inside registerGapItems), so saved item ids never move.
 *
 * There is one armour piece per slot, so only one of the five boots is worn at a time; the claws take the legs slot.
 */

/** Share of walking, sprinting and swimming speed Speed Boots add. */
const SPEED_BOOTS_SPEED = 0.3;
/** Share of the take-off speed Jump Boots add (jump height goes with its square: 0.2 is +44%, a jump of 2.2 blocks, over a two-block wall). */
const JUMP_BOOTS_JUMP = 0.2;
/** Share of top speed Ice Skates add on ice. */
const SKATE_SPEED = 0.5;
/** Share of the ladder climbing speed Climbing Claws climb a wall at. */
const CLAW_CLIMB_SHARE = 0.8;
/** Fastest fall with an Umbrella in hand (blocks per second). */
const UMBRELLA_FALL_SPEED = 4;
/** Extra jumps in the air with a Jump Bottle in hand. */
const BOTTLE_AIR_JUMPS = 1;
/** Share of fall damage Rocket Boots soak up (the burst ends high, so the way down must not be worse than the way up). */
const ROCKET_FALL_SOAK = 0.5;

/**
 * Pieces of worn movement gear: key, name, slot, points, wear (hits of four damage before it breaks), the effect fields, icon kind and colours,
 * description (12 words at most), aliases (the names other games use, searchable in the item list) and the recipe [ingredients, station].
 */
const WORN = [
  {key: "speed_boots", name: "Speed Boots", slot: "feet", points: 1, wear: 180, effect: {speed: SPEED_BOOTS_SPEED}, icon: {kind: "speed_boots", c1: "#c8503c", c2: "#f4efe0"},
    desc: "Feathered boots that make you run faster.", aliases: ["hermes boots", "running shoes", "sprint boots"],
    recipe: [[["hide", 3], ["feather", 4], ["copper_ingot", 2]], "bench"]},
  {key: "jump_boots", name: "Jump Boots", slot: "feet", points: 1, wear: 180, effect: {jump: JUMP_BOOTS_JUMP}, icon: {kind: "jump_boots", c1: "#4a8a4a", c2: "#c8c8d0"},
    desc: "Boots with springs in the heels. Jump much higher.", aliases: ["springy boots", "high jump"],
    recipe: [[["hide", 3], ["jelly", 4], ["copper_ingot", 2]], "bench"]},
  {key: "water_walking_boots", name: "Water Walking Boots", slot: "feet", points: 1, wear: 200, effect: {waterwalk: 1}, icon: {kind: "water_boots", c1: "#3a78c8", c2: "#bfe9ff"},
    desc: "Boots that let you walk across water. Sneak to sink.", aliases: ["water boots", "waders", "water walking"],
    recipe: [[["hide", 3], ["jelly", 3], ["frostgem", 2]], "bench"]},
  {key: "ice_skates", name: "Ice Skates", slot: "feet", points: 1, wear: 180, effect: {skate: SKATE_SPEED}, icon: {kind: "ice_skates", c1: "#e8ecf2", c2: "#9aa4b4"},
    desc: "Blades for your boots. Glide far and fast on ice.", aliases: ["skates", "skating"],
    recipe: [[["iron_ingot", 3], ["hide", 3], ["rope", 1]], "bench"]},
  {key: "rocket_boots", name: "Rocket Boots", slot: "feet", points: 2, wear: 240, effect: {rocket: 1, fall: ROCKET_FALL_SOAK}, icon: {kind: "rocket_boots", c1: "#b84a3a", c2: "#ffb347"},
    desc: "Hold jump in the air for a short burst of lift.", aliases: ["jet boots", "jetpack", "hover boots"],
    recipe: [[["iron_ingot", 2], ["slag_steel", 2], ["sunstone", 2]], "forge"]},
  {key: "climbing_claws", name: "Climbing Claws", slot: "legs", points: 2, wear: 200, effect: {claw: CLAW_CLIMB_SHARE}, icon: {kind: "climbing_claws", c1: "#cfd4da", c2: "#8a5a34"},
    desc: "Leg claws. Hold jump against a wall to climb it.", aliases: ["claws", "spiked boots", "wall climb"],
    recipe: [[["iron_ingot", 4], ["bone", 2], ["rope", 2]], "bench"]},
];

/**
 * Command. Registers the movement gear and its recipes.
 *
 * @param {object} reg
 * @param {Function} reg.item - items.js `item(key, name, kind, o)`
 * @param {Function} reg.R - items.js recipe adder `R(out, n, ins, station)`
 */
export function registerMoveGearItems({item, R}) {
  for (const w of WORN) {
    item(w.key, w.name, "armor", {slot: w.slot, defense: w.points, dur: w.wear, stack: 1, desc: w.desc, aliases: w.aliases, icon: w.icon, ...w.effect});
    R(w.key, 1, w.recipe[0], w.recipe[1]);
  }
  item("jump_bottle", "Jump Bottle", "gadget", {stack: 1, hold: "upright", airjumps: BOTTLE_AIR_JUMPS, icon: {kind: "jump_bottle", c1: "#8cc4ee", c2: "#ffffff"},
    desc: "Hold it, then press jump in the air to jump again.", aliases: ["cloud in a bottle", "double jump"]});
  R("jump_bottle", 1, [["glass", 2], ["tuft", 3], ["feather", 2]], "bench");
  item("umbrella", "Umbrella", "gadget", {stack: 1, hold: "upright", slowfall: UMBRELLA_FALL_SPEED, icon: {kind: "umbrella", c1: "#c8503c", c2: "#8a5a34"},
    desc: "Hold it to fall slowly and take no fall damage.", aliases: ["parachute", "brolly"]});
  R("umbrella", 1, [["hide", 4], ["stick", 3]], "bench");
}
