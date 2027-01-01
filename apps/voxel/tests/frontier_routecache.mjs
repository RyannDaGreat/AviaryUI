// The routes villagers know (world/routecache.js): kept once found, handed out as copies, dropped when a block changes next to the line, the oldest dropped past the memory cap.
// Run: node tests/frontier_routecache.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {RouteCache, ROUTE_CACHE_MAX} from "../src/game/frontier/world/routecache.js";

const listeners = [], world = {on: (type, fn) => { assert.equal(type, "block"); listeners.push(fn); }}, fire = (x, y, z) => listeners.forEach(fn => fn(x, y, z));
const from = {x: 0.5, y: 40, z: 0.5}, goal = [10.5, 0.5], route = () => ({points: [[5.5, 40, 0.5], [10.5, 40, 0.5]], complete: true, doors: [[5, 40, 0]], expanded: 100, clipped: false});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok  ", name); };

test("a route put is got back as a copy the walker may take points off", () => {
  const cache = new RouteCache(world);
  cache.put(from, goal, route());
  const a = cache.get(from, goal); a.points.shift(); a.doors.length = 0;
  const b = cache.get(from, goal);
  assert.equal(b.points.length, 2); assert.equal(b.doors.length, 1);
  assert.deepEqual(cache.stats, {hits: 2, misses: 0, puts: 1, dropped: 0, evicted: 0});
});

test("another start cell or goal is a miss; the same cell from another point in it is a hit", () => {
  const cache = new RouteCache(world); cache.put(from, goal, route());
  assert.equal(cache.get({x: 1.5, y: 40, z: 0.5}, goal), null);
  assert.equal(cache.get(from, [11.5, 0.5]), null);
  assert.notEqual(cache.get({x: 0.9, y: 40, z: 0.1}, goal), null);
});

test("an incomplete route is not kept", () => {
  const cache = new RouteCache(world); cache.put(from, goal, {...route(), complete: false});
  assert.equal(cache.get(from, goal), null);
});

test("a block changed on the line, beside it, or two over it drops the route; far away or far above does not", () => {
  const cache = new RouteCache(world);
  for (const [x, y, z, drops] of [[5, 40, 0, true], [5, 40, 1, true], [5, 42, 0, true], [5, 40, 5, false], [5, 60, 0, false], [30, 40, 0, false]]) {
    cache.put(from, goal, route()); fire(x, y, z);
    assert.equal(cache.get(from, goal) === null, drops, `block (${x}, ${y}, ${z})`);
  }
});

test("past ROUTE_CACHE_MAX the oldest route goes", () => {
  const cache = new RouteCache(world);
  for (let i = 0; i <= ROUTE_CACHE_MAX; i++) cache.put({x: 0.5, y: 40, z: i + 0.5}, goal, route());
  assert.equal(cache.routes.size, ROUTE_CACHE_MAX); assert.equal(cache.stats.evicted, 1);
  assert.equal(cache.get({x: 0.5, y: 40, z: 0.5}, goal), null); assert.notEqual(cache.get({x: 0.5, y: 40, z: ROUTE_CACHE_MAX + 0.5}, goal), null);
});

test("a world without block events is allowed (a bare grid in a test)", () => { new RouteCache({}); });

console.log(`all ${passed} passed`);
