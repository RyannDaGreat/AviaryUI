/**
 * Reaction rows and loud sounds of the underground biomes added after the Ash Dunes and the Lava Delta (their rows sit in alive/reactions.js).
 * alive/reactions.js spreads both into its tables, so a biome adds its rows here and never edits that file again. Row form: see the head of
 * alive/reactions.js. A sound named in UNDERGROUND_LOUD goes on the hearing bus when it plays (value: how far in blocks it carries).
 */

/** Reaction rows: {watcher: [kinds], seen: kind | "hostile" | "loud" | "fleeing", within, act: "flee" | "look" | "scatter" | "bark", chance, cooldown, hold?}. */
export const UNDERGROUND_REACTIONS = [
  // the Still Cenote (cenote.js): the shoal scatters from a pike; shrimp and beetles bolt from loud cracks
  {watcher: ["glass_shrimp"], seen: "glimmer_pike", within: 8, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["glass_shrimp", "litter_beetle"], seen: "loud", within: 24, act: "flee", chance: 1, cooldown: 1},
  // the Root Mat (root_mat.js): beetles keep away from snares and from the mudmaws at the edge
  {watcher: ["litter_beetle"], seen: "root_snare", within: 6, act: "flee", chance: 1, cooldown: 2},
  {watcher: ["litter_beetle"], seen: "mudmaw", within: 6, act: "flee", chance: 1, cooldown: 2},
  // the Vein Terraces and the Salt Bed (vein.js, salt.js): goats and hogs bolt from loud cracks, hogs keep away from scorpions
  {watcher: ["ledge_goat", "lick_hog"], seen: "loud", within: 24, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["lick_hog"], seen: "salt_scorpion", within: 8, act: "flee", chance: 1, cooldown: 2},
  // the Moon Meadow and the Hanging Caps (meadow.js, hanging.js): hares keep away from the dusk owl; capbacks, sloths and hares bolt from loud cracks
  {watcher: ["glow_hare"], seen: "dusk_owl", within: 10, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["capback", "hang_sloth", "glow_hare"], seen: "loud", within: 24, act: "flee", chance: 1, cooldown: 1},
  // the Glowworm Cave (glowworm.js): frogs hop off the bank at a loud crack
  {watcher: ["pale_frog"], seen: "loud", within: 24, act: "flee", chance: 1, cooldown: 1},
  // the Ember Orchard and the Column Hall (orchard.js, hall.js): elk and moths bolt from loud cracks, grubs keep away from adders
  {watcher: ["ember_elk", "lily_moth"], seen: "loud", within: 24, act: "flee", chance: 1, cooldown: 1},
  {watcher: ["slag_grub"], seen: "column_adder", within: 6, act: "flee", chance: 1, cooldown: 2},
];

/** Loud sounds of the biomes: sound id to how far it carries (blocks). */
export const UNDERGROUND_LOUD = {
  ug_clam_snap: 16, // a shell cracking shut (cenote.js)
  ug_snare_snap: 16, // roots closing with a crack (root_mat.js)
  ug_scorpion_sting: 16, // the sting's snap (salt.js)
  ug_owl_swoop: 16, // the owl's swoop (meadow.js)
  ug_jelly_leap: 16, // the jelly's leap (hanging.js)
  ug_elk_charge: 16, // the elk's charge (orchard.js)
  ug_adder_strike: 16, // the adder's strike (hall.js)
};
