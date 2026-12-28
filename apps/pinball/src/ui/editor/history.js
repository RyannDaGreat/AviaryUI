/*
  Undo and redo as a list of snapshots (JSON text of the whole table). A table is a few tens of kilobytes, so whole
  snapshots are simpler than patches and cannot drift. There is no cap on the depth.
*/

/**
 * Pure function (a closure over its own list). Makes a history that starts at one snapshot.
 * @param {string} initial  JSON text of the table
 * @returns {{push: (snapshot: string) => boolean, undo: () => string|null, redo: () => string|null, canUndo: () => boolean, canRedo: () => boolean, current: () => string}}
 * @example const h = createHistory("a"); h.push("b"); h.undo() // "a"
 * @example const h = createHistory("a"); h.push("b"); h.undo(); h.redo() // "b"
 * @example const h = createHistory("a"); h.push("a") // false: nothing changed, no entry
 */
export function createHistory(initial) {
  let stack = [initial], at = 0;
  return {
    /** Command. Adds a snapshot after the current one (dropping any redo entries). Returns false when it equals the current one. */
    push(snapshot) {
      if (snapshot === stack[at]) return false;
      stack = [...stack.slice(0, at + 1), snapshot];
      at = stack.length - 1;
      return true;
    },
    /** Command. Steps back; returns the snapshot to show, or null at the start. */
    undo() { if (at === 0) return null; at--; return stack[at]; },
    /** Command. Steps forward; returns the snapshot to show, or null at the end. */
    redo() { if (at === stack.length - 1) return null; at++; return stack[at]; },
    canUndo: () => at > 0,
    canRedo: () => at < stack.length - 1,
    current: () => stack[at],
  };
}
