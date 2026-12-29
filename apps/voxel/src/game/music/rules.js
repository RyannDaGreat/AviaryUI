/**
 * Which theme plays: an ordered list of rules, first true wins (the way Terraria's `UpdateAudio_DecideOnNewMusic` is one long if/else
 * chain; see agents/.scratchpad/voxel2/music/research.md). The list is data: a rule is {id, label, when(scene), theme, variant?}.
 *
 * The scene (`scene.js`) is a plain object:
 *   musicBox: theme id | null         a switched-on music box near the player (overrides everything, like Terraria's ActiveMusicBox)
 *   boss: boolean                     a boss with its bar showing
 *   fireworks: boolean                a firework show is on near the player
 *   rain: 0..1                        rain level from the weather hook; outdoors: 0..1 sky exposure of the player's spot
 *   age: string | null                the id of the Age the player is in
 *   y: number, underground: boolean, deep: boolean, night: boolean
 *   land: number                      natural ground height under the player (alive/height.js landY); above: feet height over it
 *   is: {snow, sand, mud, shroom, crystal, leaf, sea, lava, castle, glassCity, town, rock}   biome flags from block counts (with hysteresis)
 *   region: string                    the mood of the region record under the player ("meadow", "forest", ...), the plain-surface fallback
 *   danger: 0..1                      hostile creatures near and hunting (drives the tension stem, not the theme)
 *   frontLevel: 0 | 1 | 2             in the Front (region "front"): 0 calm, 1 enemies near, 2 fighting (scene.js frontLevel)
 *   airFight: boolean                 enemy aircraft hunting the player's side, or an air mission with raiders (scene.js airFight)
 *   piloting: boolean, atCarrier: boolean   flying a plane; on or beside a carrier
 *   meteorStorm: boolean              a meteor storm is falling near the player
 *   coaster: boolean                  riding a coaster track
 *   fair: string | null               the music theme of the funfair the player stands in (funfair/layout.js THEMES[].music), above the ground
 *   nook: string | null               the theme of the cave nook the player is in (places.js nookTheme)
 *   site: "fallen" | "dinoland" | "wild" | null   the structure the player stands in (scene.js siteHere)
 *   agePlaces: boolean                an Age whose row says `placeMusic` (the Frontier): its places choose the music as at home, not the one Age theme
 *   frontier: {inTown, ruined, moods} | null   the Frontier's facts (situations.js frontierMoment)
 */
import {SKY_ABOVE} from "../alive/height.js";
import {FRONT_THEMES} from "./places.js";

/** The Sky theme plays with the feet this far over the natural ground (alive/height.js SKY_ABOVE): on a sky island, an airship, flying. An absolute
 *  height no longer works in the tall world: 7.8% of land within 3 km of the sample spawn stands above the old y 84, so hill tops played "High in the sky". */
export {SKY_ABOVE};
/** Rain level above which the Storm theme plays outdoors, and the level above which its night half (the thunderous one) is used. */
export const STORM_RAIN = 0.15, STORM_THUNDER = 0.7;
/** Natural ground height (block y, not the player's) above which exposed rock counts as a mountain: the highest 10.5% of land within 3 km of
 *  the sample spawn (median land 46, sea 32; agents/.scratchpad/voxel_alive/bench/land_heights.mjs). */
export const MOUNTAIN_Y = 72;
/** Sky exposure (0..1) above which the player counts as outdoors for rain and sky rules. */
export const OUTDOORS = 0.35;

/** Region moods (BIOMES[].music in biomes.js) to a theme, for the plain-surface fallback. */
export const REGION_THEME = {meadow: "meadow", forest: "forest", snow: "snow", desert: "desert", swamp: "swamp", fungus: "mushroom", sky: "mountain", cave: "cave", crystal: "crystal", deep: "deep", front: "front", cinder: "cinder"};

/** The rules, highest priority first. */
export const RULES = [
  {id: "music-box", label: "A music box is playing nearby", when: s => !!s.musicBox, theme: s => s.musicBox},
  {id: "boss", label: "A boss is awake nearby", when: s => s.boss, theme: () => "boss"},
  {id: "fireworks", label: "A firework show is on", when: s => s.fireworks, theme: () => "fireworks"},
  {id: "dogfight", label: "Enemy aircraft are hunting", when: s => s.airFight, theme: () => "dogfight"},
  {id: "front", label: "On the Front (calm, enemies near, or fighting)", when: s => s.region === "front", theme: s => FRONT_THEMES[s.frontLevel ?? 0]},
  {id: "cinder", label: "In the Cinderlands", when: s => s.region === "cinder", theme: () => "cinder"},
  {id: "age", label: "In an Age (a world reached by a linking book)", when: s => !!s.age && !s.agePlaces, theme: () => "age"},
  {id: "frontier-ruin", label: "In a Frontier town the sim lost", when: s => !!s.frontier?.ruined && !s.underground, theme: () => "fallen"},
  {id: "frontier-town", label: "In a Frontier town", when: s => !!s.frontier?.inTown && !s.underground, theme: () => "town"},
  {id: "coaster", label: "Riding a coaster", when: s => s.coaster, theme: () => "coaster"},
  {id: "funfair", label: "In a funfair (each park theme has its own tune)", when: s => !!s.fair && !s.underground, theme: s => s.fair},
  {id: "carrier", label: "Flying a plane, or on a carrier", when: s => s.piloting || s.atCarrier, theme: () => "carrier"},
  {id: "meteor", label: "A meteor storm is falling", when: s => s.meteorStorm && !s.underground, theme: () => "meteor"},
  {id: "nook", label: "In a cave nook", when: s => !!s.nook, theme: s => s.nook},
  {id: "underworld", label: "Lava all around", when: s => s.is.lava && s.underground, theme: () => "underworld"},
  {id: "sky", label: "High in the sky", when: s => s.above >= SKY_ABOVE, theme: () => "sky"},
  {id: "storm", label: "Rain outdoors", when: s => s.rain >= STORM_RAIN && s.outdoors >= OUTDOORS && !s.underground, theme: () => "storm", variant: s => (s.rain >= STORM_THUNDER ? "night" : "day")},
  {id: "fallen", label: "In a village the plague took", when: s => s.site === "fallen" && !s.underground, theme: () => "fallen"},
  {id: "dinoland", label: "In Dinosaur Valley", when: s => s.site === "dinoland" && !s.underground, theme: () => "dinoland"},
  {id: "wild", label: "At a wild place", when: s => s.site === "wild" && !s.underground, theme: () => "wild"},
  {id: "town", label: "In a town", when: s => s.is.town && !s.underground, theme: () => "town"},
  {id: "glass-city", label: "In a glass city", when: s => s.is.glassCity, theme: () => "glassCity"},
  {id: "dungeon", label: "Castle walls underground", when: s => s.is.castle && s.underground, theme: () => "dungeon"},
  {id: "castle", label: "At a castle", when: s => s.is.castle, theme: () => "castle"},
  {id: "mushroom", label: "Glowing mushrooms", when: s => s.is.shroom, theme: () => "mushroom"},
  {id: "crystal", label: "Crystals", when: s => s.is.crystal, theme: () => "crystal"},
  {id: "snow", label: "Snow and ice", when: s => s.is.snow, theme: () => "snow"},
  {id: "desert", label: "Sand and salt", when: s => s.is.sand && !s.is.sea, theme: () => "desert"},
  {id: "swamp", label: "Mud and bog trees", when: s => s.is.mud, theme: () => "swamp"},
  {id: "deep", label: "Deep underground", when: s => s.underground && s.deep, theme: () => "deep"},
  {id: "cave", label: "Underground", when: s => s.underground, theme: () => "cave"},
  {id: "ocean", label: "On a coast or the sea", when: s => s.is.sea, theme: () => "ocean"},
  {id: "mountain", label: "Bare rock high up", when: s => s.is.rock && s.land >= MOUNTAIN_Y, theme: () => "mountain"},
  {id: "forest", label: "Under trees", when: s => s.is.leaf, theme: () => "forest"},
  {id: "region", label: "The mood of the region (plain surface)", when: () => true, theme: s => REGION_THEME[s.region] ?? "meadow"},
];

/**
 * Pure function. The winning rule for a scene and the theme and variant it asks for.
 *
 * @param {object} scene - see the top of this file
 * @param {object[]} [rules=RULES]
 * @returns {{rule: string, theme: string, variant: "day"|"night", explicit: boolean}} variant follows the time of day unless the rule names
 *   one (`explicit` is true then)
 * @example decide({boss: true, is: {}}).theme // "boss"
 * @example decide({is: {snow: true}, night: true, y: 40, underground: false, deep: false, rain: 0, outdoors: 1, region: "meadow"}) // {rule: "snow", theme: "snow", variant: "night", explicit: false}
 * @example decide({is: {}, y: 40, underground: true, deep: true, rain: 0, outdoors: 0, region: "meadow"}).theme // "deep"
 */
export function decide(scene, rules = RULES) {
  const rule = rules.find(r => r.when(scene));
  return {rule: rule.id, theme: rule.theme(scene), variant: rule.variant ? rule.variant(scene) : scene.night ? "night" : "day", explicit: !!rule.variant};
}
