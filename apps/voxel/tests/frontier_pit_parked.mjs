// A dig errand refused about its BLOCK (break, walk to reach, walk to the drop, pick it up) puts the block aside until a block changes within the player's reach of it (the way the builders park a block, crew.js);
// the miner goes on with another block at once (no 30 s timer). A refusal about anything else (the pick) keeps the timer.
// Run: node tests/frontier_pit_parked.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {PitErrands} from "../src/game/frontier/world/pitdig.js";
import {REACH} from "../src/game/blockwork.js";

const DAY_SECONDS = 720, listeners = [], rt = {g: {world: {on: (type, fn) => type === "block" && listeners.push(fn)}, ages: {daySeconds: DAY_SECONDS}}, events: [], clock: 5, state: null};
const pits = new PitErrands({rt}), person = {id: 7, name: "Quarrier"}, e = {person, town: {id: 4}};
const refuse = (label, cell) => { const s = {errand: {failed: {label, why: "x"}, log: []}, cell}; pits.finish(e, s, "x"); return s; };

let s = refuse("break the block at 12,37,9", "12,37,9");
assert.ok(pits.failedAt.has("12,37,9") && s.retryAt === undefined, "a refused block is put aside and the miner waits for nothing");
s = refuse("walk up to the drop at 3,36,3", "3,36,3");
assert.ok(pits.failedAt.has("3,36,3") && s.retryAt === undefined, "a drop with no stand puts its block aside, no timer");
s = refuse("take the pick in hand", "40,37,40");
assert.ok(!pits.failedAt.has("40,37,40") && s.retryAt > rt.clock, "a refusal about the pick is no refusal of the block: the timer stays");

assert.equal(listeners.length, 1, "the pit errands listen to the world's block changes");
const R = REACH.survival;
pits.failedAt.add("100,37,100"); pits.failedAt.add("14,37,9"); // 14,37,9: passed by for good by the heading code, not by a refused errand
listeners[0](12 - R, 37, 9); // as far as the reach on x
assert.ok(!pits.failedAt.has("12,37,9"), "a change within the reach lets the block go");
listeners[0](3 + R + 1, 36, 3); // one block past the reach
assert.ok(pits.failedAt.has("3,36,3"), "a change past the reach leaves it");
assert.ok(pits.failedAt.has("100,37,100"), "a far block stays");
assert.ok(pits.failedAt.has("14,37,9"), "a block the heading code passed by is not let go by a changed block");
console.log("ok  a refused block waits for a block to change within reach, not for a timer; a refused pick keeps the timer");
