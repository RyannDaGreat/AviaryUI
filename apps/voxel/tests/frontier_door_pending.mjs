// A flip that arrives while a construct is mid-swing is kept in `pending` (manager.js flagFlip) and must start when the swing ends: finish() flushes it.
// Before: finish() never flushed `pending` and flagFlip had queued no flush for it, so the door ended in the first swing's state while the sim held the second (render and sim disagreed for good).
// Run: node tests/frontier_door_pending.mjs   Exit code 1 on a failure. The real MultiBlocks.finish and flushPending on a bare instance (no renderer).
import {MultiBlocks} from "../src/game/multiblock/manager.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const ANCHOR = [0, 41, 0], KEY = ANCHOR.join(","), SECOND_FLIP_OPEN = 1;

/**
 * Command. Ends a swing of a bare manager that holds a second flip in `pending`; returns the motions the manager then started (a stub `start` records them).
 * @returns {Promise<Array<{open: number}>>}
 */
async function startedAfterFinish() {
  const g = {world: {nextId: 0, column: () => null}, net: {isClient: true}, sound() {}};
  const started = [];
  const mb = Object.assign(Object.create(MultiBlocks.prototype), {g, anims: new Map(), cellAnim: new Map(), releases: [], specials: new Map(), pending: new Map()});
  mb.constructAt = () => ({open: SECOND_FLIP_OPEN, anchor: ANCHOR}); // the blocks hold the second flip's state
  mb.start = (c, to) => started.push({open: to});
  const anim = {c: {kind: {duration: 0.6}, anchor: ANCHOR}, key: KEY, to: 1, t: 1, wait: 0, cells: new Map([[KEY, {x: 0, y: 41, z: 0, id: 1}]]), started: true, sound: "wood"};
  mb.anims.set(KEY, anim); mb.cellAnim.set(KEY, anim);
  mb.flagFlip({anchor: ANCHOR, open: SECOND_FLIP_OPEN}); // mid-swing: kept, no flush queued
  mb.finish(anim);
  await new Promise(resolve => setTimeout(resolve, 0)); // every microtask has run
  return started;
}

const started = await startedAfterFinish();
check(started.length === 1 && started[0].open === SECOND_FLIP_OPEN, `the second flip starts when the first swing ends (${started.length} started)`);
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
