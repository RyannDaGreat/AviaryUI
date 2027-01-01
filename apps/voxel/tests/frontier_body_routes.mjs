// How bodies ask for routes (bodies.js findRouteFor, routecache.js): a trip walked before costs no search; a block changed on its line makes the next walk search again; a body that found no way
// (a spot inside a block) waits for a block to change instead of searching the whole window every RETRY_AFTER seconds; bodies that need a search take turns, oldest first, and say they wait.
// Run: node tests/frontier_body_routes.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {BODY} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const ONE_SEARCH = 20, GROUND = 40, TICK = 0.1, TRIP_SECONDS = 30, FULL_LIGHT = 15; // game seconds a trip is given (a way round a wall of 13 blocks at the walk speed is far less)
const WALL = [5, -6, 6], SOLID = [20, 22]; // a wall across x = 5 from z -6 to 6, three high; a solid block of 3 x 3 x 3 cells at x, z 20..22
const solid = (x, y, z) => (y < GROUND || (x === WALL[0] && z >= WALL[1] && z <= WALL[2] && y < GROUND + 3) || (x >= SOLID[0] && x <= SOLID[1] && z >= SOLID[0] && z <= SOLID[1] && y < GROUND + 3));
const listeners = [], extra = new Set();
const world = {getLight: () => ({sky: FULL_LIGHT, block: 0}), getBlock: (x, y, z) => (solid(x, y, z) || extra.has([x, y, z].join()) ? ID.stone : 0), on: (type, fn) => listeners.push(fn)};
const place = (x, y, z) => { extra.add([x, y, z].join()); listeners.forEach(fn => fn(x, y, z, 0, ID.stone, true)); }; // a block put in the world, the way world.setBlock tells its listeners
const bodies = new Bodies({g: {world, player: {body: {x: 1e6, y: GROUND, z: 1e6, w: 0.6, h: 1.8}}, mobs: {list: []}}, events: [], state: null});
const intent = goal => ({x: goal[0], z: goal[1], dx: 0, dz: 1, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: "walks"});
let searched = 0; const searchedBy = []; // cells the searches took (the bank spent); who a search ran for, in order
const spend = bodies.searchBank;
const orig = bodies.findRouteFor.bind(bodies);
bodies.findRouteFor = (e, st, b, w) => { const before = bodies.searchBank, ran = orig(e, st, b, w); const cost = Math.max(0, before - bodies.searchBank); searched += cost; if (cost > 0) searchedBy.push(e.person.id); return ran; }; // a body served from a route walked before ran no search and took no turn

/** Command. A fresh body at `from` with an intent to walk to `goal`: {e, w, goal}. */
const walker = (from, goal, id = 1) => ({e: {person: {id, name: "P" + id}, town: {id: 0}, mob: {body: {x: from[0], y: GROUND, z: from[1], vx: 0, vy: 0, vz: 0, w: BODY.w, h: BODY.h, onGround: true}}}, w: intent(goal), goal});
/** Command. Steps a walker for `seconds` (or until it is there); returns the cells searched meanwhile and whether it arrived. */
function walk(s, seconds = TRIP_SECONDS) {
  const b = s.e.mob.body, before = searched;
  for (let t = 0; t < seconds && Math.hypot(s.goal[0] - b.x, s.goal[1] - b.z) > 0.3; t += TICK) { bodies.frame(TICK); bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND); }
  return {cells: searched - before, arrived: Math.hypot(s.goal[0] - b.x, s.goal[1] - b.z) <= 0.3};
}
const trip = (from, goal) => walk(walker(from, goal));

const START = [2.5, 0.5], GOAL = [8.5, 0.5];
const first = trip(START, GOAL), second = trip(START, GOAL);
assert.ok(first.arrived && second.arrived, "both trips arrive");
assert.ok(first.cells > 0 && second.cells === 0, `the first trip searched ${first.cells} cells, the second ${second.cells}`);
console.log(`ok   a trip walked before costs no search (first ${first.cells} cells, second ${second.cells})`);

place(5, GROUND + 5, 0); // far above the line: the route stays
assert.equal(trip(START, GOAL).cells, 0);
place(5, GROUND, 7); place(5, GROUND, -7); // on the way round the wall's end (z 7): the route is dropped
const third = trip(START, GOAL);
assert.ok(third.arrived && third.cells > 0, "the third trip arrives");
console.log(`ok   a block changed beside the line drops the route (the third trip searched ${third.cells} cells)`);

const lost = walker([14.5, 21.5], [21.5, 21.5]), firstTry = walk(lost);
assert.ok(firstTry.cells > 0 && lost.e.bd.blocked, "a spot inside a block: searched, blocked at the nearest place");
const waited = walk(lost, TRIP_SECONDS);
assert.equal(waited.cells, 0, "a blocked body does not search again while the blocks are the same");
place(30, GROUND, 30); // any block changed in the world
const retried = walk(lost, 5);
assert.ok(retried.cells > 0, "after a block changes it searches again");
console.log(`ok   a spot inside a block: ${firstTry.cells} cells once, 0 cells in the next ${TRIP_SECONDS} s (it was every 2 s), ${retried.cells} cells after a block changed`);

bodies.speedCache.set(1, 1); bodies.frame(TICK);
assert.equal(bodies.speedCache.size, 0, "a frame starts with no cell speeds kept from the last one");
{ // bodies that need a search take turns, oldest first, and say they wait (bank of one search, ten bodies)
  const crowd = Array.from({length: 10}, (_, i) => walker([2.5, -5.5 + i], [8.5, -5.5 + i], 10 + i));
  bodies.searchBank = 0; // a frame pays for one search: the bank is cut to ONE_SEARCH cells, which the first search of the frame spends (a search here costs 30 to 250 cells; invented, not approved)
  const order = [], seenWaiting = new Set();
  const asked = new Set();
  for (let t = 0; t < 10 && order.length < crowd.length; t += TICK) {
    bodies.frame(TICK); bodies.searchBank = Math.min(bodies.searchBank, ONE_SEARCH); bodies.meanCells = ONE_SEARCH;
    for (const s of crowd) {
      bodies.step(s.e, s.w, TICK, 1, 4.4, false, GROUND);
      if (s.e.bd.waiting?.ahead !== undefined) seenWaiting.add(s.e.person.id);
      if (!asked.has(s.e.person.id) && s.e.bd.route) { asked.add(s.e.person.id); order.push(s.e.person.id); }
    }
  }
  assert.equal(order.length, crowd.length, "every body gets its route");
  assert.deepEqual(searchedBy.slice(-crowd.length).filter(id => id >= 10), [...searchedBy.slice(-crowd.length).filter(id => id >= 10)].sort((a, b) => a - b), "searches come in the order the bodies first asked");
  assert.ok(seenWaiting.size > 0, "a body that waits for its turn says so (waiting.ahead)");
  console.log(`ok   ten bodies, a bank for one search: searched in the order they asked (${searchedBy.filter(id => id >= 10).join(" ")}), ${seenWaiting.size} said they waited`);
}
console.log("all ok");

