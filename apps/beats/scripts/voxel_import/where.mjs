/**
 * Where each piece of Penguin Voxel music plays, and its mood, in plain words. The places come from the priority list in
 * `apps/voxel/src/game/music/rules.js` and the theme table in `themes.js` / `places.js`; the moods are the importer's own one-line
 * descriptions (the game has no mood field). `whereText` refuses a theme that is not in this table, so a theme added to the game
 * stops the importer until a line is written for it here.
 */

/** Theme id -> {where, mood}. `where` finishes the sentence "Plays ...". */
export const THEMES_INFO = {
  title: {where: "on the title screen, before a world is loaded, and from a title music box", mood: "warm, welcoming"},
  meadow: {where: "on plain grassland (the default surface music)", mood: "bright, easy, pastoral"},
  forest: {where: "under trees", mood: "woody, calm, a little mysterious"},
  snow: {where: "in snow and ice", mood: "cold, still, glassy"},
  desert: {where: "on sand and salt", mood: "dry, steady, wandering"},
  ocean: {where: "on a coast or at sea", mood: "swaying, slow, open"},
  swamp: {where: "in mud and bog trees", mood: "murky, slow, damp"},
  mushroom: {where: "among glowing mushrooms", mood: "playful, odd, glowing"},
  crystal: {where: "among crystals", mood: "clear, ringing, bright"},
  cave: {where: "underground", mood: "dim, dripping, patient"},
  deep: {where: "deep underground", mood: "heavy, dark, low"},
  castle: {where: "at a castle", mood: "stately, formal, marching"},
  dungeon: {where: "in castle walls underground", mood: "tense, organ-dark"},
  glassCity: {where: "in a glass city", mood: "airy, clean, cool"},
  town: {where: "in a town", mood: "busy, friendly, street-level"},
  age: {where: "in an Age (a world reached by a linking book)", mood: "strange, far from home"},
  sky: {where: "high in the sky (sky islands, airships, flying)", mood: "light, floating, open"},
  mountain: {where: "on bare high rock", mood: "wide, cold, striding"},
  storm: {where: "in rain outdoors (the night half plays in heavy thunder)", mood: "restless, driving"},
  boss: {where: "while a boss is awake nearby", mood: "urgent, heavy, fast"},
  fireworks: {where: "during a firework show", mood: "festive, bright, loud"},
  underworld: {where: "with lava all around underground", mood: "hot, threatening"},
  front: {where: "on the Front, while it is calm", mood: "tired, grey, waiting"},
  frontAlert: {where: "on the Front, when soldiers are within 90 blocks", mood: "tense, held back"},
  frontCombat: {where: "on the Front, while a soldier is fighting within 70 blocks", mood: "hard, driving, loud"},
  carrier: {where: "flying a plane, or on or beside a carrier", mood: "brisk, brave, wide"},
  dogfight: {where: "while enemy aircraft hunt you", mood: "fast, tight, urgent"},
  dinoland: {where: "in Dinosaur Valley, with a dinosaur within 45 blocks", mood: "heavy, curious, primeval"},
  cinder: {where: "in the Cinderlands", mood: "burnt, sparse, rough"},
  meteor: {where: "while a meteor storm is falling", mood: "alarmed, glittering, fast"},
  fallen: {where: "in a village the plague took", mood: "empty, sad, quiet"},
  coaster: {where: "while riding a coaster", mood: "climbing, building, thrilled"},
  wild: {where: "at a wild place", mood: "open, rugged, unowned"},
  nookWater: {where: "in drowned cave nooks (flooded halls, sunken libraries, Falls Reach)", mood: "still, wet, echoing"},
  nookCrystal: {where: "in glass and ice cave nooks (geode halls, fossil galleries, rime hollows)", mood: "cold, bright, sparse"},
  nookRoots: {where: "in living cave nooks (root caverns, silk warrens)", mood: "soft, tangled, creeping"},
  nookWorks: {where: "in old-machine cave nooks (clockwork ruins, buried halls)", mood: "mechanical, steady, hollow"},
  nookBone: {where: "in bone and heat cave nooks (ossuary, magma chamber)", mood: "dark, warm, slow"},
};

/** Stinger name -> {title, where, mood}: short phrases the game plays over the music when something is found. */
export const STINGERS_INFO = {
  chart: {title: "Chart found", where: "when a treasure chart is found or a chart quest is finished", mood: "rising, hopeful"},
  vault: {title: "Vault opened", where: "the first time a vault chest is opened", mood: "grand, short, gleaming"},
  book: {title: "Linking book", where: "when the player crosses into another Age", mood: "slow, strange, hushed"},
  discover: {title: "Discovery", where: "when a device or an odd place is found in the Undermere, or a lab room is solved", mood: "curious, small, tender"},
  victory: {title: "Boss beaten", where: "when a boss falls, and at the end of a test-lab course", mood: "triumphant, brief"},
};

/**
 * Pure function. The "plays" sentence of a theme and pool.
 *
 * @param {string} theme - a theme id
 * @param {"day"|"night"} pool
 * @param {"sky"|"chance"|"single"} pick - how the game chooses the pool (themes.js): by the time of day, by chance, or not at all
 * @param {string|null} [world] - a world id the song is limited to (sidecar `world`)
 * @returns {string}
 * @example whereText("snow", "night", "sky") // "Plays in snow and ice, at night."
 * @example whereText("cave", "night", "chance") // "Plays underground, in its second set."
 * @example whereText("boss", "day", "chance", "moon") // "Plays while a boss is awake nearby, in its first set, in the moon world only."
 */
export function whereText(theme, pool, pick, world = null) {
  const info = THEMES_INFO[theme];
  if (!info) throw new Error(`voxel_import: theme "${theme}" has no line in scripts/voxel_import/where.mjs THEMES_INFO; add its place and mood there`);
  const when = pick === "sky" ? (pool === "night" ? ", at night" : ", by day") : "";
  return `Plays ${info.where}${when}${world ? `, in the ${world} world only` : ""}.`;
}
