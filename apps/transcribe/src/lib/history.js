// Undo/redo as a pure value: a list of snapshots and a cursor. No step limit: each snapshot is a shared-structure
// transcript (a few KB), so memory stays small.

/**
 * Pure function. A history holding one snapshot.
 *
 * @param {any} value - The first snapshot
 * @returns {{past: any[], present: any, future: any[]}}
 *
 * @example createHistory({n: 1}) // {past: [], present: {n: 1}, future: []}
 */
export function createHistory(value) {
  return {past: [], present: value, future: []};
}

/**
 * Pure function. Records a new present; clears redo.
 *
 * @param {{past: any[], present: any, future: any[]}} history
 * @param {any} value - New snapshot
 * @returns {{past: any[], present: any, future: any[]}}
 *
 * @example pushHistory({past: [], present: 1, future: [3]}, 2) // {past: [1], present: 2, future: []}
 */
export function pushHistory(history, value) {
  if (value === history.present) return history;
  return {past: [...history.past, history.present], present: value, future: []};
}

/**
 * Pure function. Steps back one snapshot (no-op at the start).
 *
 * @param {{past: any[], present: any, future: any[]}} history
 * @returns {{past: any[], present: any, future: any[]}}
 *
 * @example undoHistory({past: [1], present: 2, future: []}) // {past: [], present: 1, future: [2]}
 */
export function undoHistory(history) {
  if (!history.past.length) return history;
  return {past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future]};
}

/**
 * Pure function. Steps forward one snapshot (no-op at the end).
 *
 * @param {{past: any[], present: any, future: any[]}} history
 * @returns {{past: any[], present: any, future: any[]}}
 *
 * @example redoHistory({past: [], present: 1, future: [2]}) // {past: [1], present: 2, future: []}
 */
export function redoHistory(history) {
  if (!history.future.length) return history;
  return {past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1)};
}
