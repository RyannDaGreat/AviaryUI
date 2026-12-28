/* Undo and redo for the editor. Each step stores whole level snapshots before and after an edit; layers are arrays of
   one-character strings, so a snapshot of a large level is a few hundred kB and copying is fast. */

const HISTORY_LIMIT = 200;  // steps kept: memory stays bounded on the largest levels (~200 × 1 MB worst case)

/**
 * Pure function. A deep copy of a level (layers and entities), safe to keep in history.
 *
 * @example cloneLevel({layers: {main: ["#"]}, entities: [{id: 1}]}).layers.main // ["#"]
 */
export function cloneLevel(level) {
  return {
    ...level,
    layers: Object.fromEntries(Object.entries(level.layers).map(([name, cells]) => [name, cells.slice()])),
    entities: level.entities.map(e => ({...e})),
  };
}

/**
 * Pure function. A new empty history.
 *
 * @example createHistory().undo.length // 0
 */
export function createHistory() {
  return {undo: [], redo: []};
}

/**
 * Pure function. The history after recording an edit from `before` (the level is already changed).
 *
 * @param {object} history
 * @param {object} before - cloneLevel() of the level before the edit
 * @param {string} label - what the edit was, for the undo tooltip
 * @returns {object}
 *
 * @example record(createHistory(), {}, "Paint").undo.length // 1
 */
export function record(history, before, label) {
  return {undo: [...history.undo.slice(-HISTORY_LIMIT + 1), {level: before, label}], redo: []};
}

/**
 * Pure function. Undo: returns the level to show and the new history, or null if there is nothing to undo.
 *
 * @param {object} history
 * @param {object} current - the level now (goes onto the redo stack)
 * @returns {{level: object, history: object, label: string}|null}
 *
 * @example undo(createHistory(), {}) // null
 */
export function undo(history, current) {
  const last = history.undo.at(-1);
  if (!last) return null;
  return {level: last.level, label: last.label, history: {undo: history.undo.slice(0, -1), redo: [...history.redo, {level: cloneLevel(current), label: last.label}]}};
}

/**
 * Pure function. Redo: the inverse of undo.
 *
 * @example redo(createHistory(), {}) // null
 */
export function redo(history, current) {
  const next = history.redo.at(-1);
  if (!next) return null;
  return {level: next.level, label: next.label, history: {undo: [...history.undo, {level: cloneLevel(current), label: next.label}], redo: history.redo.slice(0, -1)}};
}
