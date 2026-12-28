/**
 * Every fixed line SADOS can say, with a stable id and the text its recorded voice reads. The recordings are rendered offline from this table
 * (tools/glados_voice/render.py) into public/audio/glados/<id>.ogg, so a line id is also its file name. Node-safe: no browser globals.
 */
import {CHAMBER_LINES, GENERAL_LINES} from "./lines.js";
import {OVERSEER} from "./constants.js";

/** How the voice reads the steward's name: the same two syllables the old synthesized voice used ("Say" "Dos"). */
const NAME_SPOKEN = "Say Dos";
/** Folder of the clips under the built page, relative to the page. */
export const CLIP_DIR = "audio/glados/";

/**
 * Pure function. The text the voice reads for a caption: the steward's name spelled as it is said.
 *
 * @param {string} text - caption text
 * @returns {string}
 *
 * @example speechOf("I am SADOS, the steward.") // "I am Say Dos, the steward."
 * @example speechOf("Chamber one.") // "Chamber one."
 */
export const speechOf = text => text.replaceAll(OVERSEER, NAME_SPOKEN);

/**
 * Pure function. Every spoken line as {id, text, speech}: chamber lists give `c<n>.<kind>.<i>`, general lists `g.<key>.<i>`.
 *
 * @param {object} [chambers] - chamber number -> {enter, win, fail, wander, idle, name}
 * @param {object} [general] - key -> list of lines
 * @returns {{id: string, text: string, speech: string}[]}
 *
 * @example lineTable({1: {name: "A", enter: ["Hi."]}}, {arrive: ["Oh, SADOS."]}) // [{id: "c1.enter.0", text: "Hi.", speech: "Hi."}, {id: "g.arrive.0", text: "Oh, SADOS.", speech: "Oh, Say Dos."}]
 */
export function lineTable(chambers = CHAMBER_LINES, general = GENERAL_LINES) {
  const row = (id, text) => ({id, text, speech: speechOf(text)});
  const fromChambers = Object.entries(chambers).flatMap(([n, {name, ...kinds}]) => Object.entries(kinds).flatMap(([kind, list]) => list.map((t, i) => row(`c${n}.${kind}.${i}`, t))));
  const fromGeneral = Object.entries(general).flatMap(([key, list]) => list.map((t, i) => row(`g.${key}.${i}`, t)));
  return [...fromChambers, ...fromGeneral];
}

/** Line text -> id, for the lines of the game (overseer.js asks it when a line is about to be spoken). */
const IDS = new Map(lineTable().map(({id, text}) => [text, id]));

/**
 * Query (reads the constant line table). The id of a caption text, or undefined for text that is not a fixed line.
 *
 * @param {string} text
 * @returns {string|undefined}
 *
 * @example lineIdOf(GENERAL_LINES.taken[0]) // "g.taken.0"
 * @example lineIdOf("not a line") // undefined
 */
export const lineIdOf = text => IDS.get(text);

/**
 * Pure function. The file name of a line's clip.
 *
 * @param {string} id - line id
 * @returns {string}
 *
 * @example clipFile("c3.enter.1") // "c3.enter.1.ogg"
 */
export const clipFile = id => `${id}.ogg`;
