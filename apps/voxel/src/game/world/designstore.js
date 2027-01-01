/**
 * Keeping the finished Underworld designs between sessions (coasters/plan.js recipes). A recipe replays its course in a fraction of a second where the design took up to minutes, so the page keeps the recipes it has
 * (the browser's localStorage, one entry per seed and era) and the next session of the same world has them at once. An entry carries the version of the designer (plan.js DESIGN_VERSION): a recipe written by another
 * designer is not replayed, the cell is designed again. Where there is no storage, or it fails, the world designs as it does without one and says so in the console.
 */
import {DESIGN_VERSION} from "../coasters/plan.js";

/**
 * Pure function. The storage key of the designs of one world.
 *
 * @param {number|string} seed @param {number} era
 * @example storeKey(7, 28) // "penguin.underworld.designs.28.7"
 */
export const storeKey = (seed, era) => `penguin.underworld.designs.${era}.${seed}`;

/**
 * Pure function. The text of an entry: the designer's version and the table of recipes.
 *
 * @param {{[cell: string]: object|null}} designs
 * @example encodeDesigns({"0,0": null}) // '{"version":1,"designs":{"0,0":null}}'
 */
export const encodeDesigns = designs => JSON.stringify({version: DESIGN_VERSION, designs});

/**
 * Pure function. The table of recipes in an entry's text, or null when it was written by another version of the designer.
 *
 * @param {string} text @returns {{[cell: string]: object|null}|null}
 * @throws {SyntaxError} when the text is not JSON (a damaged entry: the caller says so)
 * @example decodeDesigns('{"version":1,"designs":{"0,0":null}}') // {"0,0": null}
 * @example decodeDesigns('{"version":0,"designs":{"0,0":null}}') // null
 */
export function decodeDesigns(text) {
  const entry = JSON.parse(text);
  return entry.version === DESIGN_VERSION ? entry.designs : null;
}

/**
 * Query. The browser's storage, or null (with a console warning) where there is none or reading it throws (a private window, blocked site data).
 *
 * @returns {Storage|null}
 */
export function browserStorage() {
  try { return globalThis.localStorage ?? null; }
  catch (error) { console.warn(`Underworld designs: the browser storage is not available (${error.message}); the courses are designed again each session`); return null; }
}

/**
 * Query (reads the storage). The saved designs of a world: {} when nothing is saved, the storage is missing, the entry is damaged or it is of another designer version (each said in the console but the first).
 *
 * @param {Storage|null} storage @param {number|string} seed @param {number} era
 * @returns {{[cell: string]: object|null}}
 */
export function loadDesigns(storage, seed, era) {
  if (!storage) { console.warn("Underworld designs: no storage, so the courses are designed again each session"); return {}; }
  let text;
  try { text = storage.getItem(storeKey(seed, era)); }
  catch (error) { console.warn(`Underworld designs: reading the storage failed (${error.message}); designing as without it`); return {}; }
  if (text === null) return {};
  let designs;
  try { designs = decodeDesigns(text); }
  catch (error) { console.warn(`Underworld designs: the saved entry is damaged (${error.message}); designing as without it`); return {}; }
  if (designs === null) console.info("Underworld designs: the saved designs are of another designer version; the courses are designed again");
  return designs ?? {};
}

/**
 * Command (writes the storage). Saves the designs of a world; a failure (the storage is full) is said in the console and the session goes on without saving.
 *
 * @param {Storage|null} storage @param {number|string} seed @param {number} era @param {Map<string, object|null>} designs - cell key to recipe
 */
export function saveDesigns(storage, seed, era, designs) {
  if (!storage) return;
  try { storage.setItem(storeKey(seed, era), encodeDesigns(Object.fromEntries(designs))); }
  catch (error) { console.warn(`Underworld designs: saving failed (${error.message}); this session's designs are not kept`); }
}
