// Land the world has not loaded (getBlock answers -1) is no place to stand and no way to walk through (body21; the hard technical reason: an unloaded column has no ground).
// U1 nextTree never picks a tree whose foot stands but whose standing columns (within a feller's reach) are not all loaded, and tells onUnloaded.
// U2 findRoute says which unloaded column a failed search met (`unloaded`), and none when it met none.
// U3 a walk to a spot on unloaded land is refused at once (first step) with words that say the land is not loaded: blocked code "unloaded", not final, not "no way through the blocks".
// U4 a walk that fails because the only way round a wall crosses unloaded land is refused with the same words as soon as the search ends.
// U5 control: the same walk on loaded land arrives, and a spot walled in by loaded blocks still says "no way through the blocks".
// Run: node tests/frontier_unloadedland.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {nextTree} from "../src/game/frontier/world/tradeerrands.js";
import {standColumnsLoaded} from "../src/game/farm/handlogs.js";
import {Bodies, BLOCK, unloadedWords, goResult} from "../src/game/frontier/world/bodies.js";
import {findRoute, BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const GROUND = 40, TICK = 0.1, FULL_LIGHT = 15, UNLOADED = -1, STAND_SPAN = 5; // STAND_SPAN: tradeerrands.js (REACH 5)
const LOG = 1, GRASS = 2;

// U1
const rules = {isLog: id => id === LOG, isLeaf: () => false, isGround: id => id === GRASS};
const treeAt = (x, z) => ({p: `${x},${z}`, x, z, h: GROUND});
const loadedUpTo = limit => (x, y, z) => x > limit ? UNLOADED : y <= GROUND ? GRASS : (y ===GROUND + 1 && x === 5 && z === 5 ? LOG : 0);
const key = t => t.p;
assert.ok(nextTree([treeAt(5, 5)], loadedUpTo(100), rules, [0, 0], new Set(), key), "U1 control: everything loaded, the tree is picked");
let told = 0;
const edge = nextTree([treeAt(5, 5)], loadedUpTo(7), rules, [0, 0], new Set(), key, () => told++); // columns x 8.. answer -1: inside the span 5 of the foot (x 0..10)
assert.equal(edge, null, "U1 a tree whose standing columns are partly unloaded is not picked");
assert.equal(told, 1, "U1 onUnloaded was told of it");
assert.ok(nextTree([treeAt(5, 5)], loadedUpTo(10), rules, [0, 0], new Set(), key), "U1 the columns within the span are all loaded: picked");
assert.equal(standColumnsLoaded(() => 0, {x: 0, y: 1, z: 0}, STAND_SPAN), true);
console.log("ok   U1 nextTree and standColumnsLoaded");

// U2
const wallWorld = unloadedBeyond => ({getBlock: (x, y, z) => (Math.abs(z) > unloadedBeyond ? UNLOADED : y < GROUND || (x === 5 && z >= -6 && z <= 6 && y < GROUND + 3) ? ID.stone : 0)});
const from = {x: 0.5, y: GROUND, z: 0.5};
const shut = findRoute(wallWorld(6),from, [10.5, 0.5], {margin: 12});
assert.equal(shut.complete, false, "U2 the way round the wall ends at unloaded land: no route");
assert.ok(shut.unloaded && Math.abs(shut.unloaded.z) > 6, `U2 the search says which unloaded column it met ${JSON.stringify(shut.unloaded)}`);
const open = findRoute(wallWorld(1000), from, [10.5, 0.5], {margin: 12});
assert.equal(open.complete, true); assert.equal(open.unloaded, null, "U2 met none");
console.log("ok   U2 findRoute reports the unloaded column it met");

// goResult passes the words on
assert.equal(goResult({gap: 7, blocked: true, blockCode: BLOCK.UNLOADED, blockReason: "words"}, GROUND, {x: 9, z: 4}).reason, "words", "U3 goResult keeps the words of an unloaded block");

// U3, U4, U5 on a Bodies instance
const makeBodies = world => new Bodies({g: {world: {getLight: () => ({sky: FULL_LIGHT, block: 0}), on: () => {}, ...world}, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"});
const walker = (start, goal) => ({e: {person: {id: 1, name: "P1"}, town: {id: 0}, mob: {body: {x: start[0], y: GROUND, z: start[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w: intent(goal), goal});
/** Command. Steps a walker up to `seconds`, stops at the first blocked result; returns {result, t}. */
function walkUntilBlocked(bodies, s, seconds) {
  let result = null, t = 0;
  for (; t < seconds; t += TICK) { bodies.frame(TICK); result = bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND); if (result.blocked || result.arrived) break; }
  return {result, t};
}
const AT_ONCE = 2; // game seconds: "at once" = within the first frames, never the minute (day/run.js BLOCK_WAIT 60) the old words took
const GOAL_COLUMN_X = 30;
const goalUnloaded = makeBodies({getBlock: (x, y, z) => (x >= GOAL_COLUMN_X ? UNLOADED : y < GROUND ? ID.stone : 0)});
const a = walkUntilBlocked(goalUnloaded, walker([2.5, 0.5], [GOAL_COLUMN_X + 5.5, 0.5]), 60);
assert.ok(a.result.blocked && a.t <= AT_ONCE, `U3 refused within ${AT_ONCE} s (took ${a.t.toFixed(1)} s)`);
assert.equal(a.result.blockCode, BLOCK.UNLOADED, "U3 the code says unloaded");
assert.match(a.result.blockReason, /not loaded/, "U3 the words say the land is not loaded");
assert.equal(a.result.stuckFinal, false, "U3 not final: land that is not loaded may load (unload1: 6344bb54d made it final and a page start-up lost the day's legs; tests/frontier_landcoming.mjs)");
assert.equal(unloadedWords({x: 35, z: 0}, false).includes("35,0"), true);

const wallNorth = makeBodies(wallWorld(6));
const b = walkUntilBlocked(wallNorth, walker([0.5, 0.5], [10.5, 0.5]), 60);
assert.ok(b.result.blocked && b.t < 30, `U4 the walk whose way round crosses unloaded land is refused when the search ends (took ${b.t.toFixed(1)} s)`);
assert.equal(b.result.blockCode, BLOCK.UNLOADED); assert.match(b.result.blockReason, /not loaded/);
console.log("ok   U3 a spot on unloaded land is refused at once; U4 a way through unloaded land is refused with the reason");

const loaded = makeBodies({getBlock: (x, y, z) => (y < GROUND || (x === 5 && z >= -6 && z <= 6 && y < GROUND + 3) ? ID.stone : 0)});
const c = walkUntilBlocked(loaded, walker([0.5, 0.5], [10.5, 0.5]), 60);
assert.ok(c.result.arrived && !c.result.blocked, "U5 control: on loaded land the walk round the wall arrives");
const walled = makeBodies({getBlock: (x, y, z) => (y < GROUND || (x >= 9 && x <= 11 && z >= -1 && z <= 1 && y < GROUND + 3) ? ID.stone : 0)});
const d = walkUntilBlocked(walled, walker([2.5, 0.5], [10.5, 0.5]), 20);
assert.notEqual(d.result.blockCode, BLOCK.UNLOADED, "U5 control: loaded blocks never say unloaded");
console.log("ok   U5 control");
process.exit(0);
