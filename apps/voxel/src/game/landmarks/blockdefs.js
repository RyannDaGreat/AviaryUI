/**
 * Blocks of the landmarks: the three story blocks of the family house (a letter, an object that changes the scene, and a shelf that hides a
 * passage). blocks.js calls `registerLandmarkBlocks(def)` once, after the last register call and before the derived typed arrays, so no
 * older block id moves. All tiles are reused from the Ages blocks (paper, lectern, bookshelf), so nothing new needs painting.
 *
 * Flag `story` ("note", "relic", "shelf") tells interact.js to hand the use to landmarks/story.js, which looks the text up by position.
 */

const BOX_DESK = [[2, 0, 2, 14, 10, 14]];
const BOX_RELIC = [[5, 0, 5, 11, 9, 11]];
const FIXED = {hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function"};

/**
 * Command. Registers the story blocks (appends to the registry).
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerLandmarkBlocks(def) {
  def("story_note", "Family Letter", {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"}, {...FIXED, shape: "box", boxes: BOX_DESK, opaque: false, color: "#d8c8a0", story: "note", desc: "A letter or a page left on a desk. Right click to read it."});
  def("story_relic", "Keepsake", {top: "lumen", bottom: "oak_planks", side: "lumen"}, {...FIXED, shape: "box", boxes: BOX_RELIC, opaque: false, color: "#f0d890", light: 7, story: "relic", desc: "An object somebody could not part with. Right click to touch it and see what it remembers."});
  def("story_shelf", "Loose Bookshelf", {top: "oak_planks", bottom: "oak_planks", side: "bookshelf"}, {...FIXED, color: "#8a6a3e", story: "shelf", desc: "A bookshelf that has been pushed aside before. Right click to try it."});
}
