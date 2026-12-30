// The column key keeps the old numbers near the origin (saved edits) and stays unique and reversible far out, where `cx * 65536 + cz` collided.
// Run: node tests/column_key.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {columnKey, columnFromKey} from "../src/game/world.js";

const OLD_RANGE = 32768;
const NEAR_SAMPLES = [[0, 0], [1, 2], [-3, 5], [100, -32768], [-2000, 32767], [33554431, 7]];
const FAR_LIMIT = 2 ** 25;
const FAR_SAMPLES = [[0, 32768], [1, -25536], [-1, -32769], [700000, -9000000], [FAR_LIMIT - 1, FAR_LIMIT - 1], [-FAR_LIMIT, -FAR_LIMIT], [-FAR_LIMIT, FAR_LIMIT - 1]];

for (const [cx, cz] of NEAR_SAMPLES) assert.equal(columnKey(cx, cz), cx * 65536 + cz, `the old key for (${cx}, ${cz}) stays`);
for (const [cx, cz] of [...NEAR_SAMPLES, ...FAR_SAMPLES]) assert.deepEqual(columnFromKey(columnKey(cx, cz)), [cx, cz], `(${cx}, ${cz}) comes back`);
assert.notEqual(columnKey(0, 40000), columnKey(1, -25536), "the pair that collided before is told apart");

/** Every key in a grid that crosses the old limit in both directions is different. */
const seen = new Map();
for (let cx = -3; cx <= 3; cx++) for (let cz = -OLD_RANGE - 3; cz <= OLD_RANGE + 3; cz++) {
  const key = columnKey(cx, cz);
  assert.ok(!seen.has(key), `(${cx}, ${cz}) and ${seen.get(key)} share a key`);
  seen.set(key, `(${cx}, ${cz})`);
  assert.ok(Number.isSafeInteger(key));
}
for (const [cx, cz] of FAR_SAMPLES) assert.ok(Number.isSafeInteger(columnKey(cx, cz)), "far keys are exact JS integers");
console.log(`column_key: ok (${seen.size} keys across the old limit are all different; far columns up to ${FAR_LIMIT} come back exact)`);
