// U1 near half (market26, theory31's U1 NEAR-HALF BAR; not approved by the owner). With mendUpkeep on, the near's wants carry no upkeep / comfort / works-upkeep line for plank, stone, tools or paper; off, they stay as before.
// N1 isFlatLine: only the flat kinds of the four goods, only with the switch on.
// N2 a v9 town over DAYS days: switch off has flat lines (plank, paper); switch on has none, and hearth wood and inputs still appear; asking changes nothing (hash equal).
// Run: node tests/frontier_u1near.mjs   (about a minute)
import assert from "node:assert/strict";
import {goodsWantedIn, isFlatLine} from "../src/game/frontier/v9/shopsync.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";

const SEED = "market26-u1near", TOWN = 0, DAYS = 100, WARM_DAYS = 400, FLAT = ["upkeep", "comfort", "upkeep_works"], FOUR = ["plank", "stone", "tools", "paper"];
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("N1 isFlatLine", () => {
  assert.equal(isFlatLine(true, "plank", "comfort"), true);
  assert.equal(isFlatLine(true, "paper", "upkeep"), true);
  assert.equal(isFlatLine(true, "stone", "upkeep_works"), true);
  assert.equal(isFlatLine(true, "wood", "hearth"), false);
  assert.equal(isFlatLine(true, "plank", "input"), false);
  assert.equal(isFlatLine(true, "plank", "project"), false);
  assert.equal(isFlatLine(false, "plank", "upkeep"), false);
});

/** Command (steps a fresh sim). Runs WARM_DAYS then DAYS days with the near switch `on`, asking TOWN's wants each day; returns {hash, counts: "good/kind" -> lines}. */
function run(on, ask) {
  ID.goods.on = 1; ID.v9.mendUpkeep = on;
  const sim = iterations.v9.create(SEED);
  sim.step(WARM_DAYS);
  const counts = {};
  for (let d = 0; d < DAYS; d++) {
    if (ask) for (const lines of goodsWantedIn(sim.world, TOWN).values()) for (const l of lines) counts[l.good + "/" + l.kind] = (counts[l.good + "/" + l.kind] ?? 0) + 1;
    sim.step(1);
  }
  ID.v9.mendUpkeep = 0;
  return {hash: sim.hash(), counts};
}
const flatLines = counts => Object.entries(counts).filter(([k]) => FOUR.includes(k.split("/")[0]) && FLAT.includes(k.split("/")[1]));

await test("N2 no flat line with mendUpkeep on; the uses stay; asking changes nothing", () => {
  const off = run(0, true), on = run(1, true), silent = run(1, false);
  console.log("  off:", JSON.stringify(off.counts)); console.log("  on:", JSON.stringify(on.counts));
  assert.ok(flatLines(off.counts).length > 0, "switch off: flat lines exist");
  assert.deepEqual(flatLines(on.counts), [], "switch on: no flat line of plank, stone, tools or paper");
  assert.ok(Object.keys(on.counts).some(k => k.startsWith("wood/")), "hearth wood is still a want");
  assert.equal(on.hash, silent.hash, "asking does not change the sim");
});
console.log(`${passed} passed`);
