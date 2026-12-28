/**
 * The marks of the sound listing page (a heart on a sound or clip): kept in this browser's localStorage. A browser without storage
 * (a private window, blocked site data) is reported to the caller, never swallowed: the page shows the message and the marks last for
 * the visit only.
 */

/** localStorage key of the marked names. */
export const MARKS_KEY = "penguin-voxel-sound-marks";

/**
 * Query (reads storage). The saved marks.
 *
 * @param {Storage} storage - localStorage, or a stand-in with getItem
 * @returns {{marks: Set<string>, error: string|null}} `error` says why the marks could not be read
 *
 * @example loadMarks({getItem: () => '["dig_stone"]'}).marks.has("dig_stone") // true
 * @example loadMarks({getItem: () => null}).marks.size // 0
 * @example loadMarks({getItem() { throw new Error("blocked"); }}).error // "Marks cannot be read: blocked"
 */
export function loadMarks(storage) {
  try {
    return {marks: new Set(JSON.parse(storage.getItem(MARKS_KEY) ?? "[]")), error: null};
  } catch (err) {
    console.error("Sound listing: marks could not be read", err);
    return {marks: new Set(), error: `Marks cannot be read: ${err.message}`};
  }
}

/**
 * Command (writes storage). Saves the marks.
 *
 * @param {Storage} storage - localStorage, or a stand-in with setItem
 * @param {Set<string>} marks
 * @returns {string|null} the reason it failed, or null
 *
 * @example saveMarks({setItem() {}}, new Set(["a"])) // null
 * @example saveMarks({setItem() { throw new Error("full"); }}, new Set(["a"])) // "Marks cannot be saved: full"
 */
export function saveMarks(storage, marks) {
  try {
    storage.setItem(MARKS_KEY, JSON.stringify([...marks]));
    return null;
  } catch (err) {
    console.error("Sound listing: marks could not be saved", err);
    return `Marks cannot be saved: ${err.message}`;
  }
}
