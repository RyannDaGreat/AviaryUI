// The stalk: the hunter's shooting range is read from his own record of hits and misses (huntrange.js), he creeps as he nears game, a deer notices a creeper by sight and only by chance (alive/notice.js),
// Run: node tests/frontier_huntstalk.mjs
import assert from "node:assert/strict";
import {rangeOf, creepOf, START_RANGE, MISS_SHRINK, CREEP_MIN} from "../src/game/frontier/world/huntrange.js";
import {noticeChance, walkerSeen} from "../src/game/alive/notice.js";
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const shot = (dist, hit) => ({dist, hit});

test("a new hunter has no record: the start range; each miss pulls it in; a hit sets it", () => {
  assert.equal(rangeOf([]), START_RANGE);
  assert.ok(Math.abs(rangeOf([shot(20, false), shot(18, false)]) - START_RANGE * MISS_SHRINK ** 2) < 1e-9);
  assert.equal(rangeOf([shot(10, true), shot(8, true), shot(25, false)]), 10);
  assert.equal(rangeOf([shot(6, true), shot(14, false), shot(15, false), shot(16, false)]), 6, "a lone close hit among far misses: the range stays close");
});

test("the creep slows from twice the range to the slowest at the range", () => {
  assert.equal(creepOf(40, 12), 1); assert.equal(creepOf(12, 12), CREEP_MIN); assert.equal(creepOf(5, 12), CREEP_MIN);
  assert.ok(creepOf(18, 12) > CREEP_MIN && creepOf(18, 12) < 1);
});

test("a strider is noticed at once inside the scare radius, a creeper only by chance, nearer is likelier", () => {
  assert.equal(noticeChance(8, 14, 1, 0.1), 1); assert.equal(noticeChance(20, 14, 1, 0.1), 0);
  assert.ok(noticeChance(10, 14, 0.5, 1) > noticeChance(20, 14, 0.5, 1) && noticeChance(20, 14, 0.5, 1) > 0);
  assert.ok(noticeChance(10, 14, 0.3, 1) < noticeChance(10, 14, 0.6, 1), "slower: less likely");
  assert.equal(noticeChance(30, 14, 0.5, 1), 0);
});

test("sight: a wall hides the walker, the dark hides him", () => {
  const open = {getBlock: () => 0, getLight: () => ({sky: 15, block: 0})};
  assert.equal(walkerSeen(open, 1, {x: 0.5, y: 40, z: 0.5}, {x: 10.5, y: 40, z: 0.5, h: 1.2}), true);
  assert.equal(walkerSeen(open, 0.1, {x: 0.5, y: 40, z: 0.5}, {x: 10.5, y: 40, z: 0.5, h: 1.2}), false, "night");
});

console.log(`${passed} tests passed`);
