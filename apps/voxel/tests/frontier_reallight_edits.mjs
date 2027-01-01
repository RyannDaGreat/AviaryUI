// reallight.js: a new column replays only ITS OWN edits (editsByColumn), not the whole overlay (a pit's thousands of edits made every new column scan all of them: 90 percent of the time of an unlimited
// match run, 1 day of town 3: over 1000 s against 20 s for the limited one). The edits that exist when the light is installed are still replayed; later ones arrive by the "block" event.
// Run: node tests/frontier_reallight_edits.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {editsByColumn, makeRealLight} from "../src/game/frontier/match/reallight.js";
import {CS, MAX_Y} from "../src/game/constants.js";
import {ID} from "../src/game/blocks.js";

assert.deepEqual([...editsByColumn([["17,5,-1", 3], ["18,6,-2", 4], ["0,1,0", 9]])], [["1,-1", [[17, 5, -1, 3], [18, 6, -2, 4]]], ["0,0", [[0, 1, 0, 9]]]]);
assert.equal(editsByColumn([]).size, 0);

const STONE_Y = 64, SKY = 15, COLUMNS = 12, EDITS_PER_COLUMN = 50; // a flat world of air with an edit overlay
/** Query. A fake block world of air; `edits` is the overlay the light is installed over. */
const airWorld = edits => ({edits, columnOf: () => ({blocks: new Uint16Array(CS * CS * MAX_Y)}), on: () => {}});
const lit = makeRealLight(airWorld(new Map([[`3,${STONE_Y},3`, ID.stone]])));
assert.ok(lit.getLight(3, STONE_Y - 1, 3).sky < SKY, "an edit made before the light was installed shadows the cell under it (14: the sky light reaches it sideways)");
assert.equal(lit.getLight(3, STONE_Y + 1, 3).sky, SKY, "the sky is open over it");
assert.equal(lit.getLight(9, STONE_Y - 1, 9).sky, SKY, "and open beside it");

const big = new Map();
for (let c = 0; c < COLUMNS; c++) for (let e = 0; e < EDITS_PER_COLUMN; e++) big.set(`${c * CS + (e % CS)},${STONE_Y + e},${(e * 3) % CS}`, ID.stone);
const t0 = performance.now(), many = makeRealLight(airWorld(big));
for (let c = 0; c < COLUMNS; c++) many.getLight(c * CS, STONE_Y, 0);
console.log(`ok   ${big.size} early edits over ${COLUMNS} columns: ${(performance.now() - t0).toFixed(0)} ms`);
