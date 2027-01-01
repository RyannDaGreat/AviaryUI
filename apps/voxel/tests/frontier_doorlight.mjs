// The door-sale light rule (day/unfed.js doorOpen; main's ruling 12-30, not approved by the owner): "If they can't see anything, they can't do anything".
// A door sale is made only where the light at the seller's cell is above DARK_SPAWN, and after DARK_SHARE of the day only with a seller who is at home. On the old code there is no doorOpen: this test throws.
// Run: node tests/frontier_doorlight.mjs   (a stand-in runtime: a second)
import assert from "node:assert/strict";
import {UnfedDesk} from "../src/game/frontier/world/day/unfed.js";
import {DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";
import {DARK_SPAWN} from "../src/game/enemies/night.js";

const NOON = 0.25, SKY_FULL = 1, ABOVE_DARK = DARK_SPAWN + 1;
/** Pure function. A runtime stand-in: the light `block` at every cell (sky 0), the time of day `tod`. @param {number|null} block - null: a world no job has lit (unknown) @param {number} tod */
const rtOf = (block, tod) => ({g: {world: {getLight: () => ({sky: 0, block: block ?? 0}), isLit: () => block !== null}, mobs: {skyScale: SKY_FULL}}, timeOfDay: () => tod});
/** Pure function. A seller stand-in with a body at a cell and a card word. @param {string} doing */
const sellerOf = doing => ({mob: {doing, body: {x: 5.5, y: 41, z: 5.5, h: 1.8}}});
const open = (block, tod, doing) => UnfedDesk.prototype.doorOpen.call({rt: rtOf(block, tod)}, sellerOf(doing));

assert.equal(open(0, NOON, "is at home for the evening"), false, "a dark cell: nobody trades, whatever the hour");
assert.equal(open(DARK_SPAWN, NOON, "works"), false, "light at the spawn level counts as dark");
assert.equal(open(ABOVE_DARK, NOON, "works"), true, "lit and by day: a seller at his work sells");
assert.equal(open(ABOVE_DARK, DARK_SHARE + 0.01, "works"), false, "after dark a seller at his work is not at home: no door sale");
assert.equal(open(ABOVE_DARK, DARK_SHARE + 0.01, "is at home for the evening"), true, "after dark a seller at home with the door lit sells");
assert.equal(open(null, NOON, "works"), true, "unknown light (no job has lit the section) is not dark");
console.log("frontier_doorlight passed");
