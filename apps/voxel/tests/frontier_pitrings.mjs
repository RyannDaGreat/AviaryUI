// pits.js galleryRings keeps the rings it built (ringKept): pitview.js items() calls it at every paint, and it rebuilt every ring from ring 0 each time (16 pct of a frontier_match_table run, profile in agents/.scratchpad/body12/prof_w).
// R1 the answer is the same as building every ring from nothing (buildRing, the old body of galleryRings), for blocks 0..2000 and several rubble sets, on two origins called in turn (the kept rings of one must not answer for the other).
// R2 a ring that did not change is the SAME object on the next call (the view finds it painted already); the ring that grew is a new one.
// R3 the same call twice gives the same rings (all objects the same).
// Run: node tests/frontier_pitrings.mjs   (seconds)
import assert from "node:assert/strict";
import {galleryRings, buildRing, rubbleColumns, hauledTarget, columnAt, FIRST_COLUMN} from "../src/game/frontier/world/pits.js";

/** Rubble hauled so far, as blows added to the pit's own count (pits.js hauledTarget), for the rubble sets of R1. */
const HAULED_STEPS = [0, 7, 60, 333];
const ORIGINS = [[10, 10], [-250, 931]];
const MAX_BLOCKS = 2000;
/** Blocks one by one up to here, then in steps: the early rings change at every block. */
const DENSE_BLOCKS = 120, SPARSE_STEP = 17;

/** Pure function. Every ring built from nothing, the old galleryRings. @param {number[]} origin @param {number} blocks @param {number[]} rubbleCols @returns {object[]} */
const fresh = (origin, blocks, rubbleCols) => {
  const lastColumn = blocks > 0 ? FIRST_COLUMN + Math.floor((blocks - 1) / 2) : FIRST_COLUMN - 1, rubble = new Set(rubbleCols);
  return Array.from({length: columnAt(lastColumn).r + 1}, (_, r) => buildRing(origin, r, blocks, rubble));
};

let compared = 0;
for (let blocks = 0; blocks <= MAX_BLOCKS; blocks += (blocks < DENSE_BLOCKS ? 1 : SPARSE_STEP)) for (const origin of ORIGINS) for (const hauled of HAULED_STEPS) {
  const rubble = rubbleColumns(blocks, hauledTarget(blocks * 4 + hauled));
  assert.deepEqual(galleryRings(origin, blocks, rubble), fresh(origin, blocks, rubble), `R1 blocks ${blocks} origin ${origin} hauled ${hauled}`);
  compared++;
}
console.log(`R1 ${compared} (blocks, origin, rubble) answers equal the rings built from nothing`);

{
  const o = ORIGINS[0], a = galleryRings(o, 500, []), b = galleryRings(o, 501, []), last = a.length - 1;
  assert.equal(b.length, a.length, "R2 one block more stays in the same ring count here");
  for (let r = 0; r < last; r++) assert.strictEqual(b[r], a[r], `R2 ring ${r} did not change: the same object`);
  assert.notStrictEqual(b[last], a[last], "R2 the ring the block was dug in is a new one");
  const c = galleryRings(o, 501, []);
  c.forEach((ring, r) => assert.strictEqual(ring, b[r], `R3 ring ${r} on a second identical call`));
  console.log(`R2/R3 ${last} unchanged rings are the same objects; the dug ring is new`);
}
console.log("pitrings ok");
