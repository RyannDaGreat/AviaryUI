/**
 * Undo history of JSON snapshots. Snapshots are strings, so a stored state can never be mutated by later edits.
 */

/**
 * Pure function. An empty history around a first snapshot.
 *
 * @param {string} snapshot
 * @returns {{past: string[], present: string, future: string[]}}
 *
 * @example startHistory("a") // {past: [], present: "a", future: []}
 */
export function startHistory(snapshot) {
  return {past: [], present: snapshot, future: []};
}

/**
 * Pure function. History after a new state; an unchanged state adds nothing, and any redo branch is dropped.
 *
 * @param {{past: string[], present: string, future: string[]}} history
 * @param {string} snapshot
 * @returns {{past: string[], present: string, future: string[]}}
 *
 * @example pushHistory({past: [], present: "a", future: ["z"]}, "b") // {past: ["a"], present: "b", future: []}
 * @example pushHistory({past: [], present: "a", future: []}, "a") // {past: [], present: "a", future: []}
 */
export function pushHistory(history, snapshot) {
  if (snapshot === history.present) return history;
  return {past: [...history.past, history.present], present: snapshot, future: []};
}

/**
 * Pure function. History one step back (or unchanged at the start).
 *
 * @example undoHistory({past: ["a"], present: "b", future: []}) // {past: [], present: "a", future: ["b"]}
 * @example undoHistory({past: [], present: "a", future: []}) // {past: [], present: "a", future: []}
 */
export function undoHistory(history) {
  if (!history.past.length) return history;
  return {past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future]};
}

/**
 * Pure function. History one step forward (or unchanged at the end).
 *
 * @example redoHistory({past: [], present: "a", future: ["b"]}) // {past: ["a"], present: "b", future: []}
 */
export function redoHistory(history) {
  if (!history.future.length) return history;
  return {past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1)};
}
