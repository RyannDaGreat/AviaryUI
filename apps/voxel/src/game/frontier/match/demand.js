/**
 * Unlimited demand: the trade crews only work what the sim says is owed, so the work a body gets done is capped by the sim's own amount. To measure what a body COULD do in its working stretches (the capacity the sim needs),
 * the work view is made to owe a steady backlog all day: the snapshot's production is lifted far above anything the crews can do, and each tick the "done" counts are set back to a fixed number of pieces below what is shown.
 * Nothing in the crews is edited: only the books they read (the work view's own fields) are written, from outside, by this file.
 * Glossary: backlog = pieces (blows, pieces of work, fish) a worker still has to do at any moment; lift = the amount added to each good's cumulative production (far above what a run can do).
 */

/** Pieces owed at every moment under unlimited demand. Under worksync.js CATCHUP_STROKES (24): more than that and the view snaps the done count to the sim instead of letting the workers strike. */
export const BACKLOG = 20;
/** Units added to every good's cumulative production: so large that no run can use it up (a worker makes a few units a day). */
export const LIFT = 1e6;

/**
 * Pure function. A snapshot with every town's cumulative production of every good lifted by LIFT (a copy: the sim's snapshot is not changed).
 * @param {{towns: Array<{produced: Object<string, number>}>}} snap @returns {object}
 * @example liftSnapshot({day: 1, towns: [{id: 0, produced: {wood: 5}}]}).towns[0].produced.wood // 1000005
 */
export const liftSnapshot = snap => ({...snap, towns: snap.towns.map(t => ({...t, produced: Object.fromEntries(Object.entries(t.produced).map(([g, v]) => [g, v + LIFT]))}))});

/**
 * Command. Makes a head town's work view owe unlimited work: its `take` reads lifted snapshots. Call before the first `take` (makeHeadTown({work: true}) has made one: this makes the next).
 * @param {object} head - makeHeadTown({work: true}) result
 */
export function lift(head) {
  const view = head.rt.work, take = view.take.bind(view);
  view.take = snap => take(liftSnapshot(snap));
  view.take(head.rt.state.snap);
}

/**
 * Command. After a work-view update: sets every done count to BACKLOG pieces below what is shown, so there is always work to do and never more than the view lets a worker strike. Mutates the work view's books.
 * @param {object} head
 */
export function keepBacklog(head) {
  const view = head.rt.work;
  for (const s of view.towns.values()) if (s.grove && s.day !== null) s.done = Math.max(0, s.target - BACKLOG);
  for (const rec of view.pits.pits.values()) if (rec.target !== undefined) rec.done = Math.max(0, rec.target - BACKLOG);
  for (const led of view.shops.ledgers.values()) for (let k = 0; k < led.lots; k++) led.done[k] = Math.max(0, led.target(k, led.lots, led.share) - BACKLOG);
  for (const led of view.fishers.ledgers.values()) led.done[0] = Math.max(0, led.target(0, led.lots, led.share) - BACKLOG);
}

