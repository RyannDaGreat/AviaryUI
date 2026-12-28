/**
 * Page list edits: pure functions from a page list to a new page list. The document commits the result as one undo step.
 * A Page is {key, src, index, rotate, annots} (model.js).
 */
import {newId} from "./model.js";

/**
 * Pure function. Move the pages with the given keys, keeping their order among themselves, to sit before the page at
 * `before` (an index in the list as it is now; pages.length means the end).
 *
 * @param {object[]} pages - Page list
 * @param {Set<string>|string[]} keys - Keys of the pages to move
 * @param {number} before - Insertion index in the current list
 * @returns {object[]}
 *
 * @example movePages([{key: "a"}, {key: "b"}, {key: "c"}, {key: "d"}], ["a"], 3).map(p => p.key).join("") // "bcad"
 * @example movePages([{key: "a"}, {key: "b"}, {key: "c"}, {key: "d"}], ["c", "d"], 0).map(p => p.key).join("") // "cdab"
 * @example movePages([{key: "a"}, {key: "b"}, {key: "c"}], ["b"], 2).map(p => p.key).join("") // "abc" (already there)
 */
export function movePages(pages, keys, before) {
  const moving = new Set(keys);
  const moved = pages.filter(p => moving.has(p.key));
  const shift = pages.slice(0, before).filter(p => moving.has(p.key)).length;
  const rest = pages.filter(p => !moving.has(p.key));
  rest.splice(before - shift, 0, ...moved);
  return rest;
}

/**
 * Pure function. The list without the pages with the given keys.
 *
 * @param {object[]} pages - Page list
 * @param {Set<string>|string[]} keys - Keys to remove
 * @returns {object[]}
 *
 * @example removePages([{key: "a"}, {key: "b"}], ["a"]).map(p => p.key) // ["b"]
 */
export function removePages(pages, keys) {
  const gone = new Set(keys);
  return pages.filter(p => !gone.has(p.key));
}

/**
 * Pure function. The pages with the given keys turned by a number of degrees clockwise.
 *
 * @param {object[]} pages - Page list
 * @param {Set<string>|string[]} keys - Keys to turn
 * @param {number} degrees - 90, 180 or -90
 * @returns {object[]}
 *
 * @example rotatePages([{key: "a", rotate: 270}, {key: "b", rotate: 0}], ["a"], 90).map(p => p.rotate) // [0, 0]
 * @example rotatePages([{key: "a", rotate: 0}], ["a"], -90)[0].rotate // 270
 */
export function rotatePages(pages, keys, degrees) {
  const turning = new Set(keys);
  return pages.map(p => turning.has(p.key) ? {...p, rotate: ((p.rotate + degrees) % 360 + 360) % 360} : p);
}

/**
 * Near-pure function (new keys and ids come from a counter and the clock). Copies of pages, each placed right after the
 * original, with new keys and new annotation ids.
 *
 * @param {object[]} pages - Page list
 * @param {Set<string>|string[]} keys - Keys to copy
 * @returns {object[]}
 *
 * @example duplicatePages([{key: "a", annots: []}, {key: "b", annots: []}], ["a"]).length // 3
 */
export function duplicatePages(pages, keys) {
  const copying = new Set(keys);
  return pages.flatMap(p => copying.has(p.key)
    ? [p, {...p, key: newId("p"), annots: p.annots.map(a => ({...a, id: newId("a")}))}]
    : [p]);
}

/**
 * Pure function. New pages inserted at an index.
 *
 * @param {object[]} pages - Page list
 * @param {number} at - Index to insert before
 * @param {object[]} added - Pages to insert
 * @returns {object[]}
 *
 * @example insertPages([{key: "a"}, {key: "b"}], 1, [{key: "x"}]).map(p => p.key).join("") // "axb"
 */
export function insertPages(pages, at, added) {
  return [...pages.slice(0, at), ...added, ...pages.slice(at)];
}

/**
 * Pure function. The 0-based positions of the pages with the given keys, ascending.
 *
 * @param {object[]} pages - Page list
 * @param {Set<string>|string[]} keys - Keys
 * @returns {number[]}
 *
 * @example positionsOf([{key: "a"}, {key: "b"}, {key: "c"}], ["c", "a"]) // [0, 2]
 */
export function positionsOf(pages, keys) {
  const wanted = new Set(keys);
  return pages.flatMap((p, i) => wanted.has(p.key) ? [i] : []);
}

/**
 * Pure function. A page selection from one click: plain click selects only that page, Ctrl/Cmd adds or removes it, Shift
 * extends from the anchor.
 *
 * @param {string[]} selected - Keys selected now
 * @param {string} anchor - Key of the last plain-clicked page ("" for none)
 * @param {string[]} order - All page keys in order
 * @param {string} key - The clicked page
 * @param {{ctrl: boolean, shift: boolean}} mods - Modifier keys held
 * @returns {string[]} The new selection
 *
 * @example clickSelection([], "", ["a", "b", "c", "d"], "b", {ctrl: false, shift: false}) // ["b"]
 * @example clickSelection(["b"], "b", ["a", "b", "c", "d"], "d", {ctrl: false, shift: true}) // ["b", "c", "d"]
 * @example clickSelection(["b"], "b", ["a", "b", "c", "d"], "d", {ctrl: true, shift: false}) // ["b", "d"]
 * @example clickSelection(["b", "d"], "d", ["a", "b", "c", "d"], "d", {ctrl: true, shift: false}) // ["b"]
 */
export function clickSelection(selected, anchor, order, key, {ctrl, shift}) {
  if (shift && anchor) {
    const [i, j] = [order.indexOf(anchor), order.indexOf(key)].sort((a, b) => a - b);
    return order.slice(i, j + 1);
  }
  if (ctrl) return selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key];
  return [key];
}

/**
 * Pure function. The number ranges of a "1-3, 5, 8-" style page list, as 0-based sorted unique page indices.
 *
 * @param {string} text - e.g. "1-3, 5" ("8-" means 8 to the end, "-3" means 1 to 3)
 * @param {number} count - Page count
 * @returns {number[]} Indices; throws on text it cannot read or a page outside 1..count
 *
 * @example parsePageList("1-3, 5", 10) // [0, 1, 2, 4]
 * @example parsePageList("8-", 10) // [7, 8, 9]
 * @example parsePageList("3,1,3", 5) // [0, 2]
 */
export function parsePageList(text, count) {
  const out = new Set();
  for (const part of text.split(",").map(s => s.trim()).filter(Boolean)) {
    const m = /^(\d*)\s*(-)?\s*(\d*)$/.exec(part);
    if (!m || (!m[1] && !m[3])) throw new Error(`"${part}" is not a page or a range of pages.`);
    const from = m[1] ? +m[1] : 1, to = m[2] ? (m[3] ? +m[3] : count) : from;
    if (from < 1 || to > count || from > to) throw new Error(`"${part}" is outside pages 1 to ${count}.`);
    for (let p = from; p <= to; p++) out.add(p - 1);
  }
  if (!out.size) throw new Error("Enter at least one page.");
  return [...out].sort((a, b) => a - b);
}

/**
 * Pure function. Split a page count into chunks of at most `size` pages.
 *
 * @param {number} count - Page count
 * @param {number} size - Pages per file
 * @returns {number[][]} 0-based indices per chunk
 *
 * @example splitEvery(5, 2) // [[0, 1], [2, 3], [4]]
 */
export function splitEvery(count, size) {
  return Array.from({length: Math.ceil(count / size)}, (_, c) => Array.from({length: Math.min(size, count - c * size)}, (_, i) => c * size + i));
}
