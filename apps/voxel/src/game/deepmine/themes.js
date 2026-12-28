/**
 * What each depth of the Deep Mine looks like and what lives and goes wrong there (owner msg 319: "you go deeper and deeper and see different things as you go deeper").
 * Data only (block keys, shares, creature kinds); the stope painters that use it are in stopes.js. A real mine changes with depth: shallow coal seams are timbered and dusty
 * and may hold firedamp (methane), the middle levels are wet and need pumps, and below that the rock itself is hot (about 3 degrees Celsius more per 100 m) and the ore turns
 * to metal and then to gems. The six themes follow that order; a mine with fewer levels shows the first ones.
 *
 * Per theme: `title` (what a sign calls the level), `rock` (the lining of every tunnel, two blocks thick), `floor`, `ores` (main ore first, the rest stud it), `veinShare` (share of
 * the face's vein cells that are ore), `wallShare` (share of the wall cells along the tunnels that are ore), `beam` (the roof beam), `post` (the timber post), `lampEvery`
 * (blocks between hanging lanterns along a tunnel: deeper is darker), `glow` (a block that lights the level on its own), `creatures` (spawned in the stope), `hazard` (one line for the
 * level card and the report).
 */

export const THEMES = [
  {title: "Coal Seam", rock: "stone", floor: "gravel", ores: ["coal_ore", "iron_ore"], veinShare: 0.8, wallShare: 0.18, beam: "oak_planks", post: "oak_log", lampEvery: 8, glow: null,
    creatures: ["gloombat", "gloombat"], hazard: "Firedamp: gas gathers in the roof pockets (the safety lamps and the canary mark them); an old fall of rubble blocks a corner."},
  {title: "Clay and Iron", rock: "red_clay", floor: "clay", ores: ["iron_ore", "coal_ore"], veinShare: 0.7, wallShare: 0.14, beam: "oak_planks", post: "oak_log", lampEvery: 10, glow: null,
    creatures: ["mudmaw", "mudmaw"], hazard: "Water seeps through the clay: puddles on the floor and a pump house with a boiler."},
  {title: "Copper and Flood", rock: "mossy_brick", floor: "stone_brick", ores: ["copper_ore", "iron_ore"], veinShare: 0.7, wallShare: 0.14, beam: "oak_planks", post: "oak_log", lampEvery: 10, glow: null,
    creatures: ["cavefin", "dripfang"], hazard: "The stope is flooded: a lake with a plank causeway, and the pumps that keep the lower workings dry."},
  {title: "Hot Rock", rock: "basalt", floor: "basalt", ores: ["ember_ore", "iron_ore"], veinShare: 0.7, wallShare: 0.22, beam: "iron_plate", post: "iron_plate", lampEvery: 14, glow: "magmarock",
    creatures: ["magmaleaper", "cinder_bat"], hazard: "The rock is hot: veins of magma, steam vents, and a pit of lava beside the catwalk."},
  {title: "Gold Reef", rock: "marble", floor: "stone", ores: ["gold_ore", "silver_ore"], veinShare: 0.75, wallShare: 0.3, beam: "oak_planks", post: "oak_log", lampEvery: 14, glow: null,
    creatures: ["orebeetle", "packrat"], hazard: "Scaffolds and ladders over a drop; loose rock hangs over the reef and the ore beetles nest in it."},
  {title: "Gem Hollow", rock: "slate", floor: "slate", ores: ["sunstone_ore", "frostgem_ore"], veinShare: 0.6, wallShare: 0.3, beam: "iron_plate", post: "iron_plate", lampEvery: 18, glow: "crystal_violet",
    creatures: ["geodebrute", "prismeye"], hazard: "Dark but for the crystals' own light; brittle crystal edges and the things that live in the geodes."},
];

/** Pure function. The theme of level i (1 is the first below the surface). @example themeOf(1).title // "Coal Seam" */
export const themeOf = i => THEMES[Math.min(i, THEMES.length) - 1];
