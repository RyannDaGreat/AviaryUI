/**
 * Undo history of document snapshots. Typing coalesces: edits within COALESCE_MS of each other with the same tag are one step.
 */

const COALESCE_MS = 700;  // a pause this long while typing starts a new undo step, as in text editors

/**
 * Pure function. An empty history around a first snapshot.
 *
 * @example createHistory({a: 1}).past.length // 0
 */
export function createHistory(doc) {
  return {past: [], present: structuredClone(doc), future: [], tag: null, time: 0};
}

/**
 * Pure function. The history after the document changed to `doc`. Same `tag` within COALESCE_MS replaces the present step.
 *
 * @param {object} history
 * @param {object} doc - New document (cloned in)
 * @param {string|null} tag - Edit kind, e.g. "text:3" for typing in row 3; null never coalesces
 * @param {number} now - Time in ms (passed in so this stays pure)
 * @returns {object} history
 *
 * @example
 * let h = createHistory({n: 0});
 * h = commit(h, {n: 1}, "t", 0); h = commit(h, {n: 2}, "t", 100);
 * h.past.length // 1  (the two typed edits are one step)
 */
export function commit(history, doc, tag, now) {
  const coalesce = tag !== null && tag === history.tag && now - history.time < COALESCE_MS;
  const past = coalesce ? history.past : [...history.past, history.present];
  return {past, present: structuredClone(doc), future: [], tag, time: now};
}

/**
 * Pure function. One step back; unchanged when there is nothing to undo.
 *
 * @example undo(commit(createHistory({n: 0}), {n: 1}, null, 0)).present.n // 0
 */
export function undo(history) {
  if (!history.past.length) return history;
  return {past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future], tag: null, time: 0};
}

/**
 * Pure function. One step forward; unchanged when there is nothing to redo.
 *
 * @example redo(undo(commit(createHistory({n: 0}), {n: 1}, null, 0))).present.n // 1
 */
export function redo(history) {
  if (!history.future.length) return history;
  return {past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1), tag: null, time: 0};
}
