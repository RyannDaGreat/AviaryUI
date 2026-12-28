/**
 * The notes of the storm places (lore.js) as the story blocks read them (landmarks/story.js `storyEntry`): the text is not in the block, it is in the plan of the
 * place the block stands in, so it is a pure function of the seed.
 */
import {planAt, cellsAround} from "../structures.js";
import {noteKey} from "../landmarks/common.js";
import {STORM_GRID} from "./stormsites.js";

/**
 * Query. The note of a story block of a storm place at a block position: {title, text}, or null when no storm place has a note there.
 *
 * @param {object} terrain @param {number} x @param {number} y @param {number} z
 */
export function stormNoteAt(terrain, x, y, z) {
  for (const [ix, iz] of cellsAround(STORM_GRID, [x, z, x, z])) {
    const note = planAt(terrain, "stormwork", ix, iz)?.notes.get(noteKey(x, y, z));
    if (note) return note;
  }
  return null;
}
