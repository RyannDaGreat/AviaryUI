// The woodcutter's far tree search (tradeerrands.js farTree) keeps where trees GROW (paint.js treeCandidate, by ring of squares; treesquares.js) and asks the world on every look whether one stands.
// C1 repeated failed searches from one grove ask treeCandidate once (counted as ground.biomeAt calls, one per treeCandidate call), not once per search (old code: 641 000 calls per search).
// C2 fell the tree a search found: the next search does not return it (the world is asked on every look, no event is needed).
// C3 a column that was not loaded and then is: the tree on it is found (the search before said "unloaded", not "none").
// C4 addPad changes where a tree's foot is (heightAt): the next search finds the tree at its new foot (the memo is made again).
// C5 addRoad over a tree's square: the next search does not return the tree that no longer grows there.
// D1 one look is one search: handPatience then handLogs (woodcutter) ask farTree once, not twice; D2 farTreeRetry does not repeat a search whose skip set is unchanged by the clear, and still clears the failed set; D3 it does repeat when the clear changes the skip set.
// Run: node tests/frontier_farcache.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {treeCandidate, TREE_SQUARE, GROUND_Y} from "../src/game/frontier/world/paint.js";

const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), SETUP_DAYS = 0.05;
const AIR = 0, LOG = 1, DIRT = 2, TRUNK_HEIGHT = 3, UNLOADED = -1, SEARCHES = 3, ROAD_REACH = 3, FRESH_GROVE_OFFSET = 100000;
const RULES = {isLog: id => id === LOG, isLeaf: () => false, isGround: id => id === DIRT}; // the test's own block ids: a column of dirt with a trunk on it
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]}), {rt} = head;
await runNearDays(head, SETUP_DAYS);
const trades = rt.actors.trades, ground = rt.ground;
const woodcutter = head.entries.find(x => x.person.job === "woodcutter" && x.mob);
assert.ok(woodcutter, `town ${TOWN} has a woodcutter with a body`);
const grove = {x: woodcutter.mob.body.x, z: woodcutter.mob.body.z}, g0 = [Math.floor(grove.x / TREE_SQUARE), Math.floor(grove.z / TREE_SQUARE)];
trades.rules = RULES;

/** Query. The first tree (not cactus) of the landscape round the grove whose natural foot is not the flat pad height, scanned ring by ring. */
function aTree(skipKeys = new Set()) {
  for (let ring = 1; ring < 60; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
    const t = treeCandidate(ground, g0[0] + dx, g0[1] + dz);
    if (t && t.biome !== "desert" && t.h !== GROUND_Y && !skipKeys.has(`${t.x},${t.z}`)) return t;
  }
  assert.fail("no tree found near the grove");
}
const world = {tree: null, felled: false, unloaded: false}; // the test's world: one trunk, or nothing
const get = (x, y, z) => {
  if (world.unloaded) return UNLOADED;
  const t = world.tree;
  if (t && x === t.x && z === t.z) { if (y <= t.h) return DIRT; if (y <= t.h + TRUNK_HEIGHT && !world.felled) return LOG; }
  return AIR;
};
const search = (report = {}) => trades.farTree(woodcutter, grove, get, new Set(), report);
let calls = 0; const realBiomeAt = ground.biomeAt; ground.biomeAt = (x, z) => { calls++; return realBiomeAt(x, z); };

// C1: nothing stands anywhere
world.tree = null;
const fresh = {x: grove.x + FRESH_GROVE_OFFSET, z: grove.z}; // a grove square no search has been made from yet (the rig's own errands searched from the town's)
const searchFresh = () => trades.farTree(woodcutter, fresh, get, new Set(), {});
searchFresh(); const afterFirst = calls;
assert.ok(afterFirst > 0, "C1 the first search looked at the land");
for (let i = 1; i < SEARCHES; i++) assert.equal(searchFresh(), null);
assert.equal(calls, afterFirst, `C1 ${SEARCHES - 1} more failed searches asked treeCandidate ${calls - afterFirst} more times (want 0)`);

// C2: one tree stands, then it is felled
const tree = aTree();
world.tree = {x: tree.x, z: tree.z, h: tree.h}; world.felled = false;
assert.equal(search()?.tree.x, tree.x, "C2 the standing tree is found");
world.felled = true;
assert.equal(search(), null, "C2 the felled tree is not returned");
world.felled = false;
assert.equal(search()?.tree.x, tree.x, "C2 grown again (a replanted trunk): found");

// C3: its land was not loaded, then is
world.unloaded = true;
const unloadedReport = {};
assert.equal(search(unloadedReport), null, "C3 nothing is found on unloaded land");
assert.ok(unloadedReport.unloaded > 0, "C3 the search says land was unloaded");
world.unloaded = false;
assert.equal(search()?.tree.x, tree.x, "C3 the land is loaded: the tree is found");

// C4: a pad makes the foot flat: the trunk is built at the pad height, and only a search made again finds it
ground.addPad([tree.x - 1, tree.z - 1, tree.x + 1, tree.z + 1]);
assert.equal(ground.heightAt(tree.x, tree.z), GROUND_Y);
world.tree = {x: tree.x, z: tree.z, h: GROUND_Y};
const now = treeCandidate(ground, Math.floor(tree.x / TREE_SQUARE), Math.floor(tree.z / TREE_SQUARE));
assert.ok(now && now.h === GROUND_Y, "C4 the tree still grows there, at the pad height");
assert.equal(search()?.tree.h, GROUND_Y, "C4 the tree is found at its new foot");

// C5: a road over the square: no tree grows there any more, the cached one is not returned
ground.addRoad({segs: [{x0: tree.x - ROAD_REACH, z0: tree.z, x1: tree.x + ROAD_REACH, z1: tree.z, built: 1}]}, 9999, []);
assert.ok(ground.road(tree.x, tree.z), "C5 the road covers the tree's column");
assert.equal(search(), null, "C5 the road took the tree's place: not returned");
ground.biomeAt = realBiomeAt;

// D1: handPatience then handLogs (the axe ladder's first look): one search
const state = trades.states.get(woodcutter.person.id) ?? {}, realBuyable = trades.buyable, realBuyWait = trades.buyWait, realFar = trades.farTree;
let farCalls = 0; trades.farTree = () => { farCalls++; return null; };
trades.buyable = () => true; trades.buyWait = () => []; // somebody lists wood and his patience is over: he goes on to the hand rung
try {
  assert.throws(() => trades.axeLogs(woodcutter, state, 2), ActorRefusal);
  assert.equal(farCalls, 1, `D1 the axe ladder looked for a tree ${farCalls} times (want 1: the look is one search)`);
} finally { trades.buyable = realBuyable; trades.buyWait = realBuyWait; }

// D2, D3: farTreeRetry
farCalls = 0;
const failed = new Set(["far1,1"]);
trades.claimed.add("far1,1"); // the failed tree is also claimed: clearing changes nothing the search can see
assert.equal(trades.farTreeRetry(woodcutter, grove, get, failed, {}), null);
assert.equal(failed.size, 0, "D2 the failed set is cleared");
assert.equal(farCalls, 1, `D2 the same question was asked ${farCalls} times (want 1)`);
trades.claimed.delete("far1,1");
farCalls = 0; failed.add("far1,1");
assert.equal(trades.farTreeRetry(woodcutter, grove, get, failed, {}), null);
assert.equal(farCalls, 2, `D3 the retry with a changed skip set runs (${farCalls} searches, want 2)`);
trades.farTree = realFar;
console.log("farcache ok");
process.exit(0);
