/*
  Find and replace in plain text, for Jotter.
*/

/**
 * Pure function. Index of the next match of `query` in `text` searching from `from` (forward: at or after it;
 * backward: ending before it), wrapping around the end; -1 if there is none.
 *
 * Examples:
 *   findNext("one two one", "one", 1)                       // 8
 *   findNext("one two one", "one", 9)                       // 0   (wrapped)
 *   findNext("One two", "one", 0, {matchCase: true})        // -1
 *   findNext("one two one", "one", 8, {backwards: true})    // 0
 *   findNext("abc", "", 0)                                  // -1
 */
export function findNext(text, query, from, {matchCase = false, backwards = false} = {}) {
  if (!query) return -1;
  const hay = matchCase ? text : text.toLowerCase(), needle = matchCase ? query : query.toLowerCase();
  if (backwards) {
    const at = hay.lastIndexOf(needle, from - needle.length);
    return at >= 0 && from - needle.length >= 0 ? at : hay.lastIndexOf(needle);
  }
  const at = hay.indexOf(needle, from);
  return at >= 0 ? at : hay.indexOf(needle);
}

/**
 * Pure function. Replaces every match; returns {text, count}.
 *
 * Examples:
 *   replaceAll("a-b-a", "a", "c")                     // {text: "c-b-c", count: 2}
 *   replaceAll("A a", "a", "x", {matchCase: true})    // {text: "A x", count: 1}
 *   replaceAll("abc", "", "x")                        // {text: "abc", count: 0}
 */
export function replaceAll(text, query, replacement, {matchCase = false} = {}) {
  if (!query) return {text, count: 0};
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let count = 0;
  const result = text.replace(new RegExp(escaped, matchCase ? "g" : "gi"), () => { count++; return replacement; });
  return {text: result, count};
}

/**
 * Pure function. Line and column (1-based) of a caret index.
 *
 * Examples:
 *   lineCol("ab\ncd", 4) // {line: 2, col: 2}
 *   lineCol("", 0)       // {line: 1, col: 1}
 */
export function lineCol(text, index) {
  const before = text.slice(0, index).split("\n");
  return {line: before.length, col: before.at(-1).length + 1};
}
