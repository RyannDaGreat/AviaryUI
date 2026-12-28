/*
  Undo / redo history as plain data: {past: [state...], present: state, future: [state...]}.
  Programs push a new present after each edit; quick runs of typing can be merged into one step (see `record`).
*/

const LIMIT = 500;  // steps kept, a memory bound: each step is the whole text (Jotter), so 500 steps of a 1 MB file hold about 1 GB (UTF-16). Diffs would let it go

/**
 * Pure function. A new history holding one state.
 *
 * Examples:
 *   initHistory("a") // {past: [], present: "a", future: []}
 */
export function initHistory(present) {
  return {past: [], present, future: []};
}

/**
 * Pure function. Records a new present. With merge true the previous present is replaced instead of kept (one undo
 * step for a run of typing). Recording clears the redo list.
 *
 * Examples:
 *   record(initHistory("a"), "ab").past          // ["a"]
 *   record(record(initHistory("a"), "ab"), "abc", true).past // ["a"]
 *   record(initHistory("a"), "a").past           // []   (no change, no step)
 */
export function record(history, present, merge = false) {
  if (present === history.present) return history;
  const past = merge ? history.past : [...history.past, history.present].slice(-LIMIT);
  return {past, present, future: []};
}

/**
 * Pure function. One step back; unchanged when there is nothing to undo.
 *
 * Examples:
 *   undo(record(initHistory("a"), "b")).present // "a"
 *   undo(initHistory("a")).present              // "a"
 */
export function undo(history) {
  if (!history.past.length) return history;
  return {past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future]};
}

/**
 * Pure function. One step forward again.
 *
 * Examples:
 *   redo(undo(record(initHistory("a"), "b"))).present // "b"
 */
export function redo(history) {
  if (!history.future.length) return history;
  return {past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1)};
}
