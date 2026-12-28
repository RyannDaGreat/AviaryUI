/**
 * The themes of the places added in 2.3.8 to 2.3.11: the Front, the carrier and the air, Dinosaur Valley, the Cinderlands, the cave nooks,
 * meteor storms, fallen villages, great coasters and the wild places. Every one of them is made of song files only (music made with Penguin
 * Beats, see tools/music/README.md): `songsOnly` themes have no generated arrangements, `pick: "single"` means all their songs sit in the
 * `day` pool and the time of day does not matter, and `box: false` means no recorded music box block exists for them (block ids are frozen
 * after a release, and a box would only repeat what the place itself already plays).
 *
 * The Front has three themes, one per level of fighting (calm, alert, combat), chosen by `frontLevel` in rules.js. The cave nooks have one
 * theme per family of nooks (`NOOK_FAMILY` below maps each underground biome id to its theme).
 *
 * Plain data: no DOM, no three.js (the world profiles and the node tests import it).
 */

const songs = name => ({name, pick: "single", songsOnly: true, box: false, day: [], night: []});

/** The themes, in the order of themes.js (appended after the older ones). */
export const PLACE_THEMES = {
  front: songs("The Front"),
  frontAlert: songs("The Front (alert)"),
  frontCombat: songs("The Front (combat)"),
  carrier: songs("Carrier"),
  dogfight: songs("Dogfight"),
  dinoland: songs("Dinosaur Valley"),
  cinder: songs("Cinderlands"),
  meteor: songs("Meteor Storm"),
  fallen: songs("Fallen Village"),
  coaster: songs("Great Coaster"),
  wild: songs("Wild Places"),
  nookWater: songs("Drowned Nooks"),
  nookCrystal: songs("Crystal Nooks"),
  nookRoots: songs("Root Nooks"),
  nookWorks: songs("Old Works Nooks"),
  nookBone: songs("Bone and Ember Nooks"),
};

/** The Front's three levels, calmest first (rules.js picks one by the fighting near the player). */
export const FRONT_THEMES = ["front", "frontAlert", "frontCombat"];

/**
 * The cave nooks (deep/biomes/nooks.js, nooks2.js) by family. A family shares one ambient piece: drowned halls (water), glass and ice
 * (crystal), living roots and silk, old machines and buried halls (works), bones and heat.
 */
export const NOOK_FAMILY = {
  flooded_cathedral: "nookWater", sunken_library: "nookWater",
  crystal_geode_hall: "nookCrystal", fossil_gallery: "nookCrystal", rime_hollows: "nookCrystal", falls_reach: "nookWater",
  root_caverns: "nookRoots", silk_warren: "nookRoots",
  clockwork_ruins: "nookWorks", buried_halls: "nookWorks",
  ossuary: "nookBone", magma_chamber: "nookBone",
};

/** The themes of the new places that are not Ages' own: allowed in the home world only unless a profile lists them (universe/profiles.js). */
export const PLACE_THEME_IDS = Object.keys(PLACE_THEMES);

/**
 * Pure function. The theme of a cave nook, or null for any other underground biome.
 *
 * @param {string|undefined} biomeId - the id of the underground biome record (deep/biomes/index.js)
 * @returns {string|null}
 * @example nookTheme("flooded_cathedral") // "nookWater"
 * @example nookTheme("lava_delta") // null
 */
export const nookTheme = biomeId => NOOK_FAMILY[biomeId] ?? null;
