/**
 * The directional lights, in ONE table (every name, stat and number is invented here and was not approved by the owner). Owner (R253): "long beam flashlights, directional
 * light should be a thing so that I can light up caves with a flashlight instead of just having a torch ... different types of lights all with their advantages and
 * disadvantages and techniques: one you can keep lit if it's in your hotbar, one very strong, very directional, one more focused, one lights up all around you but only
 * in a weird color and has 'empowered by mushrooms' ... you need to keep consuming mushrooms".
 *
 * Reading a row:
 *   mode    "beam" (a cone ahead of the camera) or "aura" (a cone of 180 degrees: all around you).
 *   carry   "hand": lit only while held and switched on. "hotbar": lit all the time while it is anywhere in the hotbar (nine slots).
 *   power   how strong the light is. It is a share-out: beam.js peakIntensity gives a narrow cone more per angle, so the same power looks stronger in a tight beam.
 *           The RANGE of a light is worked out from it (beam.js spotRange): the distance where the light falls below what a dark cave can show. It is not a cap.
 *   cone    [inner, outer] half angles in degrees: full light inside the inner, none outside the outer, smooth between (the soft edge).
 *   focus   (Prism Spotlight) a list of cones the focus key steps through; each step has its own range.
 *   tank    seconds of light a full item holds. The stack's `dur` is the tank (the slot bar shows it; saves already keep `dur`).
 *   burn    tank seconds used per second lit.
 *   feed    what refills the tank: `items` (key -> seconds one item adds), `how`: "manual" (switch it on while empty and one item is taken from the pack) or "auto"
 *           (it eats one from the pack by itself when the tank runs low, so you keep a stock of mushrooms and it just keeps going).
 *   charge  (Sun Lens) no items: the tank fills in daylight under an open sky while the lens is in the hotbar (`recharge` tank seconds per second at full sun).
 *   dimBelow  share of the tank under which the light fades out (a weak battery is a weak light).
 *   level   the "light carried" level the rest of the game reads (bats keep away, the hand looks lit): the same scale as a torch's 14.
 *   hot     (Magma Lantern) sets burnable blocks near you alight; `wetHurt`: damage per second in water, and it goes out.
 */

/** Light colour is linear RGB, normalised so the brightest channel is 1. */
export const LIGHTS = {
  miner_flashlight: {
    name: "Miner's Flashlight", mode: "beam", carry: "hand",
    // White, long and narrow: the best at lighting a far cave wall. Costs oil, needs a free hand (no pickaxe in it), and burns whether you look at anything or not.
    color: [1, 0.97, 0.9], power: 1, cone: [5, 14], normalWeight: 0.65,
    tank: 900, burn: 1, feed: {how: "manual", items: {grub_oil: 600, glow_dust: 240}}, dimBelow: 0.08, level: 8,
    obtain: "Craft at the bench: iron, copper, a glass lens and glow dust. Cave miners and lighthouse keepers also carry them.",
    pro: "Long, narrow white beam. Reaches the far wall of a cave.", con: "Burns oil. Hand only. A small circle: you have to aim it.",
    technique: "Sweep it ahead down a tunnel and keep a stock of Grub Oil. Switch it on while it is empty and it takes one oil from your pack.",
  },
  mushroom_lamp: {
    name: "Mushroom Lamp", mode: "aura", carry: "hotbar",
    // Wide, strong, strange: a ring of pale violet that slowly drifts to acid green and colours everything it touches. It lives on mushrooms: it eats one from the pack when low.
    color: [0.62, 0.34, 1], colorB: [0.28, 1, 0.66], drift: 0.35, power: 7, cone: [0, 180], normalWeight: 0.45,
    tank: 120, burn: 1, feed: {how: "auto", items: {spore: 30, mushroom_brown: 30, toadcap: 45, moon_spore: 60, glowcap: 90}}, dimBelow: 0.15, level: 10,
    obtain: "Craft at the bench: glowcaps, spore pods, copper and glass. Mushroom caves grow the glowcaps; cave gnome traders sell the lamp.",
    pro: "Lights all around you, stays lit anywhere in the hotbar, no switch to remember.", con: "Eats a mushroom every minute or two or it dims out. Everything looks violet and green.",
    technique: "Carry a stack of glowcaps in the pack. Move the lamp to the pack to put it out and save the mushrooms.",
  },
  sun_lens: {
    name: "Sun Lens", mode: "beam", carry: "hand",
    // Very strong and very tight: the longest beam of all, in the colour of low sun. No fuel: it drinks daylight while it sits in the hotbar. Weak at night and in caves once its charge runs down.
    color: [1, 0.88, 0.58], power: 1.6, cone: [3, 10], normalWeight: 0.65,
    tank: 360, burn: 1, charge: {recharge: 2}, dimBelow: 0.3, level: 9,
    obtain: "Forge it: sunstone, glass lenses and iron. Sunstone lies in the sky islands and on high peaks; peak and island chests can hold one.",
    pro: "The strongest, longest beam. Needs no fuel: it recharges in daylight.", con: "Recharges only in the hotbar, under an open sky, by day. A flat charge is a dim beam.",
    technique: "Leave it in the hotbar while you work on the surface, then take the full charge into the cave.",
  },
  magma_lantern: {
    name: "Magma Lantern", mode: "aura", carry: "hand",
    // A caged lump of glowing magma: warm red-orange all round, no fuel ever. It is hot: it sets burnable blocks near you alight and it hisses and burns you if you wade in water.
    color: [1, 0.36, 0.1], power: 10, cone: [0, 180], normalWeight: 0.45, flicker: 0.12,
    hot: {reach: 2, every: 0.5}, wetHurt: 2, level: 12,
    obtain: "Forge it: slag steel, obsidian and magma rock from the lava seas of the deep. Dungeon chests can hold one.",
    pro: "No fuel, ever. Strong warm light all round. Lights fires.", con: "Hand only. Sets wood and leaves near you on fire. In water it burns you and goes out.",
    technique: "Keep it away from wooden mines and out of the sea. In a stone cave it is the lamp that never runs out.",
  },
  prism_spotlight: {
    name: "Prism Spotlight", mode: "beam", carry: "hand",
    // A lens on a rail: the focus key steps the same light between a wide flood and a tight long spot. The wide step is weak at range; the tight step is nearly a Sun Lens. It burns glow dust fast.
    color: [0.88, 0.95, 1], power: 1.5, focus: [[18, 46], [8, 22], [3, 9]], normalWeight: 0.65,
    tank: 600, burn: 1.6, feed: {how: "manual", items: {glow_dust: 300, lumen_resin: 400}}, dimBelow: 0.08, level: 9,
    obtain: "Found in lighthouses, observatories, mine offices and city workshops, or crafted at the forge from lenses, frostgem, iron and glow dust.",
    pro: "Focus it: a wide flood for a room, a tight spot for a far wall.", con: "Burns glow dust fast. Hand only. The wide flood is weak at a distance.",
    technique: "With the Spotlight in hand, press the Sprint key (R) to step the focus: wide, middle, tight.",
  },
};

/** Item keys of the lights in the order they are registered (items.js appends them in this order, so the ids never move). */
export const LIGHT_KEYS = Object.keys(LIGHTS);

/**
 * Pure function. The cone [inner, outer] a light uses at a focus step (a light with no `focus` has the one `cone`).
 *
 * @param {object} def - a row of LIGHTS
 * @param {number} focus - the focus step, 0 for the widest
 * @returns {number[]} [inner, outer] degrees
 *
 * @example coneOf(LIGHTS.miner_flashlight, 0) // [5, 14]
 * @example coneOf(LIGHTS.prism_spotlight, 2) // [3, 9]
 * @example coneOf(LIGHTS.prism_spotlight, 9) // [3, 9] (past the last step: the last)
 */
export const coneOf = (def, focus) => def.focus ? def.focus[Math.min(Math.max(0, focus), def.focus.length - 1)] : def.cone;

/** Pure function. How many focus steps a light has (1 when it cannot be focused). @example focusSteps(LIGHTS.prism_spotlight) // 3 */
export const focusSteps = def => def.focus ? def.focus.length : 1;
