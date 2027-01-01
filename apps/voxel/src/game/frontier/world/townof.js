/**
 * The one way to find a snapshot's town from its id. A snapshot's `towns` array is NOT indexed by id everywhere: the near head's snapshot lists only the plan's towns (match/headtown.js readSim),
 * so once a town with a lower id has died, `snap.towns[id]` is undefined or another town. (The page's array is indexed by id, runtime.js withGravestones, and the far sim's w.towns keeps its
 * dead towns, so there the position is the id by construction: this helper reads the same on both.) Why a find and not a Map kept with the snapshot: a snapshot is a plain object the sim hands
 * over and the head/runtime re-filter, so a Map beside it would go stale; a snapshot holds a handful of towns, a find costs nothing.
 */

/**
 * Query (reads `snap`, changes nothing). The town of the snapshot that carries this id. THROWS when the snapshot has no such town: a villager must never act on another town's data, and
 * a town that is missing must be said, not skipped.
 *
 * @param {{towns: Array<{id: number}>}} snap - the snapshot
 * @param {number} id - the town's id (NOT its position in `snap.towns`)
 * @returns {object} the snapshot town
 * @example townOf({towns: [{id: 2, pop: 5}, {id: 4, pop: 9}]}, 4).pop // 9 (position 1 holds town 4)
 * @example townOf({towns: [{id: 2, pop: 5}]}, 0) // throws "frontier: town 0 is not in the snapshot (it lists towns 2)"
 */
export function townOf(snap, id) {
  const town = snap.towns.find(t => t?.id === id);
  if (!town) throw new Error(`frontier: town ${id} is not in the snapshot (it lists towns ${snap.towns.map(t => t?.id).join(", ")})`);
  return town;
}
