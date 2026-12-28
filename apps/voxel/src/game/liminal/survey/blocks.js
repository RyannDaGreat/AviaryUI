/**
 * The block of the Way Out door (survey/): one block, reusing a tile that already exists, so no tile layer is added. blocks.js calls `registerSurveyBlocks(def)` once, at
 * the very end of the registrations, so no older block id moves. Flag `story: "door"` hands a use of the block to landmarks/story.js, which hands it to survey/door.js.
 */
const FIXED = {hardness: -1, drop: null, noItem: true, sound: "stone", cat: "function"};

/**
 * Command. Registers the Way Out door.
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerSurveyBlocks(def) {
  def("lim_survey_door", "White Door", "lim_pool_trim", {...FIXED, color: "#e8ece8", story: "door", desc: "A white door with five slots in a brass plate. Right click it with all five reels."});
}
