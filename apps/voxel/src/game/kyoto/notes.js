/**
 * Kyoto: the few words of the district (original text). Five notes, as the story blocks read them (landmarks/story.js `storyEntry`): at the foot of the hill, in the hall of
 * the temple by the water basin of the shrine, on the counter of the small bar and on the Sunday table. The block holds no text; the plan keeps a table (position -> entry), so the text is a pure function of the seed.
 */
import {planAt, cellsAround} from "../structures.js";
import {noteKey} from "../landmarks/common.js";
import {rotateOffset} from "../structures/kit.js";
import {KYOTO_GRID, ROW0_V, SHRINE_AT, HALL, TERRACE_RISE} from "./layout.js";
import {BAR_AT, BAR_W, TABLE_AT} from "./nook.js";

/** The notes: key -> [title, text]. */
export const NOTES = {
  foot: ["The path of a thousand gates", "Each gate was given by someone who came home safe. The path winds up the hill, twenty turns of fifty gates, to the temple on top."],
  hall: ["The hall on the hill", "Sit a while. The town below is lit by lanterns at dusk, and the stage over the slope looks out on all of it."],
  bar: ["Six seats", "Mama pours. Bottles on the shelf keep their owners' names. Every spring the regulars go see the cherry trees."],
  table: ["The Sunday table", "Everyone eats here on Sundays, kin or not. Two chairs stay empty for whoever could not come."],
  basin: ["The water basin", "Rinse your hands before you go in. The water comes from the hill and runs on to the canal."],
};

/** Local places of the notes: [u, y above the plateau ground, v, key]. The hall's y is the terrace plus the veranda. */
export const NOTE_SPOTS = [[6, 1, ROW0_V + 6, "foot"], [HALL.cu + 2, TERRACE_RISE + 2, HALL.cv - HALL.hd + 3, "hall"], [SHRINE_AT[0] + 9, 1, SHRINE_AT[1] + 2, "basin"], [BAR_AT[0] + BAR_W - 2, 2, BAR_AT[1] + 3, "bar"], [TABLE_AT[0] + 6, 2, TABLE_AT[1], "table"]];

/**
 * Pure function. The notes table of a plan: world position of each note block (the frame turned `rot` quarter turns around (x, z)) -> {title, text}.
 *
 * @param {number} x @param {number} z @param {number} L @param {number} rot @param {Array<[number, number, number, string]>} spots - [u, dy, v, key]
 * @returns {Map<string, {title: string, text: string}>}
 * @example notesOf(100, 100, 50, 0, [[1, 1, -2, "foot"]]).get("101,51,98").title // "The path of a thousand gates"
 */
export function notesOf(x, z, L, rot, spots) {
  const out = new Map();
  for (const [u, dy, v, key] of spots) {
    const [du, dv] = rotateOffset(u, v, rot);
    out.set(noteKey(x + du, L + dy, z + dv), {title: NOTES[key][0], text: NOTES[key][1]});
  }
  return out;
}

/**
 * Query. The note of a story block of a Kyoto at a block position: {title, text}, or null.
 *
 * @param {object} terrain @param {number} x @param {number} y @param {number} z
 */
export function kyotoNoteAt(terrain, x, y, z) {
  for (const [ix, iz] of cellsAround(KYOTO_GRID, [x, z, x, z])) {
    const note = planAt(terrain, "kyoto", ix, iz)?.notes.get(noteKey(x, y, z));
    if (note) return note;
  }
  return null;
}
