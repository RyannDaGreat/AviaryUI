/*
  Picture undo / redo as patches, so the history stays deep without holding a whole picture per step.
  A patch is the changed box of one edit, before and after:

    patch = {x, y, before: bitmap, after: bitmap, sizeBefore: {w, h}, sizeAfter: {w, h}}

  A brush stroke stores only the few pixels it touched; a whole-picture change (resize, rotate) stores whole pictures
  with their sizes. The history keeps patches until their pixels pass a memory budget, then drops the oldest.
*/

export const HISTORY_BYTES = 96 * 2 ** 20;  // pixel memory the undo history may hold (about 300 full 320 x 240 steps): a memory bound, as a tab past a few GB is killed and each Doodle window has its own history

/** Pure function. An empty history. Example: emptyHistory().done // [] */
export function emptyHistory() {
  return {done: [], undone: [], bytes: 0};
}

/**
 * Pure function. Bytes of pixel data a patch holds.
 *
 * Examples:
 *   patchBytes({before: {data: {length: 16}}, after: {data: {length: 16}}}) // 32
 */
export function patchBytes(patch) {
  return patch.before.data.length + patch.after.data.length;
}

/**
 * Pure function. Adds a patch as the newest step, clears redo, and drops the oldest steps while the history holds
 * more than `limit` bytes (the newest step always stays).
 *
 * Examples:
 *   const p = {before: {data: {length: 4}}, after: {data: {length: 4}}};
 *   pushPatch(emptyHistory(), p).done.length     // 1
 *   pushPatch(pushPatch(emptyHistory(), p, 8), p, 8).done.length // 1 (the budget holds one 8-byte step)
 */
export function pushPatch(history, patch, limit = HISTORY_BYTES) {
  const done = [...history.done, patch];
  let bytes = history.bytes - history.undone.reduce((sum, p) => sum + patchBytes(p), 0) + patchBytes(patch);
  while (bytes > limit && done.length > 1) bytes -= patchBytes(done.shift());
  return {done, undone: [], bytes};
}

/**
 * Pure function. Moves the newest step to the redo list. Returns {history, patch} (patch null when nothing to undo);
 * the caller applies patch.before.
 *
 * Examples:
 *   const p = {before: {data: {length: 4}}, after: {data: {length: 4}}};
 *   stepBack(pushPatch(emptyHistory(), p)).history.undone.length // 1
 *   stepBack(emptyHistory()).patch                                // null
 */
export function stepBack(history) {
  const patch = history.done.at(-1) ?? null;
  if (!patch) return {history, patch};
  return {history: {...history, done: history.done.slice(0, -1), undone: [patch, ...history.undone]}, patch};
}

/**
 * Pure function. Moves the next redo step back onto the history. Returns {history, patch} (patch null when nothing
 * to redo); the caller applies patch.after.
 *
 * Examples:
 *   const p = {before: {data: {length: 4}}, after: {data: {length: 4}}};
 *   stepForward(stepBack(pushPatch(emptyHistory(), p)).history).history.done.length // 1
 */
export function stepForward(history) {
  const patch = history.undone[0] ?? null;
  if (!patch) return {history, patch};
  return {history: {...history, done: [...history.done, patch], undone: history.undone.slice(1)}, patch};
}
