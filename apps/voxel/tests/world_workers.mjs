// How many world workers fit in the process's heap (world.js workersFitting, worldWorkers; owner msg 293).
// Run: node tests/world_workers.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {workersFitting, worldWorkers} from "../src/game/world.js";

const ok = name => console.log("ok", name);

assert.equal(worldWorkers(64), 8); assert.equal(worldWorkers(8), 7); assert.equal(worldWorkers(1), 1); assert.equal(worldWorkers(undefined), 3);
ok("one per core but one, up to what fits at the worst measured heap");

// a bigger heap per worker or per page never allows more workers
for (let m = 20; m < 1500; m += 7) assert.ok(workersFitting(64, m + 7, 850) <= workersFitting(64, m, 850) && workersFitting(64, m, 950) <= workersFitting(64, m, 850));
assert.equal(workersFitting(64, 1e6, 850), 1);
assert.equal(workersFitting(64, 194, 1300), 13);
ok("monotone in the heap of a worker and of the page; at least one worker");

// the sum of heaps never goes past the process's 4 GiB: workers x heap + page + the frozen page + the other workers
for (let m = 40; m < 800; m += 13) for (const page of [300, 850, 1500]) { const n = workersFitting(64, m, page); assert.ok(n === 1 || n * m + page + 48 + 217 <= 4096, `${n} workers of ${m} MiB, page ${page}`); }
ok("the pool fits the heap");

console.log("world workers checks pass");
