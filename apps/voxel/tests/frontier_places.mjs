// Known places (frontier/world/knownplaces.js) and the gatherer that walks to a place it knows (huntrun.js). Units first, then a real town (town 2: no tall grass or reed within the gatherer's look, the nearest is about 317 blocks away):
// an untold gatherer searches and knows nothing; a person who knows the meadow and stands beside it TELLS it (a line in the town log); the gatherer then walks to it. With the player's walk (FRONTIER_WALK=walk: 4.4 blocks
// a second) the day trip fits the daylight and fiber comes home; at the default 1.7 it does not fit and the errand says so before leaving.
// Run both: node tests/frontier_places.mjs   and   FRONTIER_WALK=walk node tests/frontier_places.mjs   (a few minutes each: the sim is run to the demo year)
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {cellKey, lattice, blockSightings, creatureSightings, ago, saying, Places, PlaceBook, CELL} from "../src/game/frontier/world/knownplaces.js";
import {TELL_SECONDS} from "../src/game/frontier/world/talk.js";
import {WALK_SPEED} from "../src/game/frontier/world/walkspeed.js";
import {huntSteps} from "../src/game/actor/hunt.js";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {findForage, forageIds} from "../src/game/frontier/world/forage.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Time of day inside the first working stretch, held there; the longest the run may take in game seconds (a hard stop so a bug fails instead of hanging). */
const WORK_TIME = 0.125, LATEST = 0.2, MAX_SECONDS = 2400; // the clock runs on inside the first working stretch (0.12 to 0.2) and is put back when it leaves it
/** Fiber a trip is for in the town test (a short trip). Blocks the nearest plant is searched for from the post (more than the 317 known). */
const TRIP = 6, FAR = 340;
/** Seconds of the untold gatherer's search before it is told. */
const SEARCH_SECONDS = 60;

test("units: cells, lattice, memory, news, words", () => {
  assert.equal(cellKey("tallgrass", 217.4, -34), "tallgrass|13,-3");
  assert.equal(lattice({x: 0, z: 0}, 2, 2).length, 5); // the circle of radius 2 on a 2-block lattice: the centre and 4 on the axes (the corners are 2.83 away)
  assert.equal(ago(3.2, 3.9), "earlier today"); assert.equal(ago(1.5, 3.5), "2 days ago");
  const a = new Places(), b = new Places();
  a.see("tallgrass", "tall grass", 100, 41, 0, 9, 0.2);
  a.see("reed", "reeds", 20, 40, 0, 3, 0.2);
  assert.equal(a.nearest(["tallgrass", "reed"], {x: 0, z: 0}).kind, "reed");
  assert.equal(a.nearest(["tallgrass", "reed"], {x: 0, z: 0}, new Set([a.nearest(["reed"], {x: 0, z: 0})])).kind, "tallgrass");
  assert.equal(a.newsFor(b, {x: 0, z: 0}).length, 2);
  b.hear(a.newsFor(b, {x: 0, z: 0}), 7);
  assert.equal(b.nearest(["tallgrass"], {x: 0, z: 0}).heardFrom, 7);
  assert.equal(a.newsFor(b, {x: 0, z: 0}).length, 0); // nothing new: a telling ends
  a.gone(a.nearest(["reed"], {x: 0, z: 0}), 1.5);
  assert.equal(a.newsFor(b, {x: 0, z: 0}).length, 1); // that the reeds are gone is news to one who thinks they are there
  assert.equal(saying({what: "tall grass", x: 217, z: -34, n: 40, seen: 1.2}, {x: 0, z: 0}, 2.4), "tall grass 220 blocks away at 217,-34, seen yesterday");
});

/** A flat fake world: ground at y 40, tall grass cells in a set, one opaque wall optional. */
const flat = (grass, wall = () => false) => ({getBlock: (x, y, z) => (grass.has(`${x},${y},${z}`) ? ID.tallgrass : wall(x, y, z) ? ID.stone : 0)});

test("sight: a plant is seen when near, lit and not behind a wall; a creature likewise; a squares count", () => {
  const grass = new Set(["10,41,0", "12,41,0", "200,41,0"]), env = world => ({getBlock: world.getBlock, surfaceAt: () => 40, visible: (feet, c) => PB.visible(feet, c)});
  const open = flat(grass), PB = new PlaceBook({world: open, surfaceAt: () => 40, lightAt: () => 1, now: () => 0, say() {}});
  const seen = blockSightings(env(open), {x: 0.5, y: 41, z: 0.5}, forageIds(["tallgrass"]), "tallgrass");
  assert.equal(seen.size, 1); assert.equal(seen.get("tallgrass|0,0").n, 2); assert.equal(seen.get("tallgrass|0,0").x, 10); // 200 blocks away is out of sight
  const walled = flat(grass, (x, y) => x === 5 && y >= 40 && y <= 45), PB2 = new PlaceBook({world: walled, surfaceAt: () => 40, lightAt: () => 1, now: () => 0, say() {}});
  assert.equal(blockSightings({getBlock: walled.getBlock, surfaceAt: () => 40, visible: (f, c) => PB2.visible(f, c)}, {x: 0.5, y: 41, z: 0.5}, forageIds(["tallgrass"]), "tallgrass").size, 0);
  const dark = new PlaceBook({world: open, surfaceAt: () => 40, lightAt: () => 0.1, now: () => 0, say() {}});
  assert.equal(blockSightings({getBlock: open.getBlock, surfaceAt: () => 40, visible: (f, c) => dark.visible(f, c)}, {x: 0.5, y: 41, z: 0.5}, forageIds(["tallgrass"]), "tallgrass").size, 0);
  assert.equal(creatureSightings({creatures: () => [{x: 5, y: 41, z: 5}, {x: 6, y: 41, z: 5}], visible: PB.visible}, {x: 0.5, y: 41, z: 0.5}, "deer").get("deer|0,0").n, 2);
});

test("a meadow that was cut is remembered as cut; seen again it is there again", () => {
  const grass = new Set(["10,41,0", "12,41,0"]); let now = 0.3;
  const world = flat(grass), book = new PlaceBook({world, surfaceAt: () => 40, lightAt: () => 1, now: () => now, say() {}});
  book.watch({kind: "tallgrass", what: "tall grass", blocks: ["tallgrass"]});
  assert.equal(book.glance(1, {x: 0.5, y: 41, z: 0.5}), 1);
  assert.equal(book.of(1).nearest(["tallgrass"], {x: 0, z: 0}).n, 2);
  assert.equal(book.of(2).nearest(["tallgrass"], {x: 0, z: 0}), null); // never there, never told: does not know
  grass.clear(); now = 0.4;
  book.glance(1, {x: 5.5, y: 41, z: 0.5}); // standing at the meadow: no plants
  assert.equal(book.of(1).nearest(["tallgrass"], {x: 0, z: 0}), null);
  assert.equal([...book.of(1).byKey.values()][0].state, "gone");
  grass.add("14,41,0"); now = 0.5;
  book.glance(1, {x: 5.5, y: 41, z: 0.5});
  assert.equal(book.of(1).nearest(["tallgrass"], {x: 0, z: 0}).state, "there");
});

test("two bodies near each other tell, and say so; far apart or with nothing new, no", () => {
  const said = [], world = flat(new Set()), book = new PlaceBook({world, surfaceAt: () => 40, lightAt: () => 1, now: () => 1.5, say: (t, a, b) => said.push([t, a.person.id, b.person.id])});
  book.of(1).see("tallgrass", "tall grass", 317, 41, 0, 30, 0.5);
  const ann = {person: {id: 1, name: "Ann"}, mob: {body: {x: 0, y: 41, z: 0}}}, bo = {person: {id: 2, name: "Bo"}, mob: {body: {x: 100, y: 41, z: 0}}};
  assert.equal(book.meet([ann, bo], 0), 0); // too far apart to talk
  bo.mob.body.x = 2;
  assert.equal(book.meet([ann, bo], 0), 0); assert.equal(book.meet([ann, bo], TELL_SECONDS - 1), 0); // the moment has begun, it is not up
  bo.mob.body.x = 100; assert.equal(book.meet([ann, bo], TELL_SECONDS), 0); bo.mob.body.x = 2; // they parted before it was up: nothing is told
  assert.equal(book.meet([ann, bo], 10), 0); assert.equal(book.meet([ann, bo], 10 + TELL_SECONDS), 1);
  assert.match(said[0][0], /^Ann tells Bo where there is tall grass 315 blocks away at 317,0, seen yesterday$/);
  assert.equal(book.of(2).nearest(["tallgrass"], {x: 0, z: 0}).heardFrom, 1);
  assert.equal(book.meet([ann, bo], 20), 0); // nothing new
});

test("the hunter's search goes first where deer are remembered, then walks on blindly", () => {
  const known = [{x: 50.5, y: 40, z: 0.5}], tools = {crate: {x: 0, y: 0, z: 0}, range: 30, prey: () => [], sees: () => false, closeIn: () => ({}), searchSpot: () => ({x: 24.5, y: 40, z: 0.5, blind: true}), goNear: () => null, near: () => [], onto: () => [], dusk: () => false, knownSpot: () => known.shift() ?? null};
  const hunt = huntSteps(tools)[1], a = {has: () => true, count: () => 1, feet: [0.5, 40, 0.5], body: {x: 0.5, y: 40, z: 0.5, w: 0.6, h: 1.8}};
  const first = hunt.steps(a)[0], second = hunt.steps(a)[0];
  assert.equal(first.walk(a).x, 50.5); assert.equal(second.walk(a).blind, true);
});

// The real town ---------------------------------------------------------------------------------------------------
const rig = makeRig({people: {gatherer: 1, fletcher: 1}, deer: 0, townId: 2});
const {rt, people} = rig, [gatherer] = people.gatherer, [scout] = people.fletcher, hunts = rt.actors.hunts, book = hunts.book, id = gatherer.person.id;
hunts.tripFiber = TRIP; rig.setTime(WORK_TIME);
const post = rig.posts.get(id).crate, meadow = findForage((x, y, z) => rig.get(x, y, z), post, forageIds(["tallgrass", "reed"]), FAR, new Set());
const dist = Math.round(Math.hypot(meadow.x - post.x, meadow.z - post.z));
console.log(`town 2: nearest plant ${dist} blocks from the post; walk ${WALK_SPEED} blocks a second`);
const found = () => book.of(id).nearest(["tallgrass", "reed"], gatherer.mob.body);
const run = (seconds, until = () => false) => { let t = 0; for (; t < seconds; t += TICK) { if (rt.timeOfDay() > LATEST) rig.setTime(WORK_TIME); rig.tick(); if (until()) break; } return t; };

test("town 2: the household knows nothing of the meadow, and an untold gatherer searches", () => {
  run(SEARCH_SECONDS);
  assert.equal(found(), null, "nothing is known of tall grass or reeds");
  assert.ok(hunts.states.get(id).errand, "it has an errand and walks on, looking");
  assert.ok(Math.hypot(gatherer.mob.body.x - post.x, gatherer.mob.body.z - post.z) < dist / 2, "it has not gone anywhere near the meadow");
});

test("the person who knows the meadow tells the gatherer when they meet", () => {
  book.of(scout.person.id).see("tallgrass", "tall grass", meadow.x, meadow.y, meadow.z, 1, hunts.book.env.now() - 0.5); // an endowment of the test: the scout walked there yesterday (not a measured thing)
  const b = gatherer.mob.body; Object.assign(scout.mob.body, {x: b.x + 1, y: b.y, z: b.z}); // the test brings the two bodies together (the town's own meetings are not measured here)
  const before = rt.events.length;
  const together = () => { const g = gatherer.mob.body; Object.assign(scout.mob.body, {x: g.x + 1, y: g.y, z: g.z}); }; // the scout walks beside the gatherer for a few moments (the test keeps them together; the town's own meetings are counted in tests/_measure_meetings.mjs)
  run(3 * TELL_SECONDS, () => { together(); return rt.events.slice(before).some(e => e.kind === "told"); });
  const told = rt.events.slice(before).filter(e => e.kind === "told");
  assert.equal(told.length, 1); console.log("  line:", told[0].text);
  assert.equal(found().heardFrom, scout.person.id);
  assert.equal(found().x, meadow.x);
});

test(WALK_SPEED > 4 ? "at the player's walk the day trip fits the daylight and fiber comes home" : "at 1.7 the trip does not fit the daylight and the errand says so before leaving", () => {
  let far = 0;
  const t = run(MAX_SECONDS, () => { const b = gatherer.mob.body; far = Math.max(far, Math.hypot(b.x - post.x, b.z - post.z)); return hunts.record.some(r => r.person === id); });
  const rec = hunts.record.find(r => r.person === id);
  console.log(`  after ${t.toFixed(0)} s: ${rec.what} ${rec.why ?? ""}; farthest from the post ${far.toFixed(0)}; fiber in the crate ${rig.crateOf(gatherer).count("fiber")}`);
  if (WALK_SPEED > 4) {
    assert.ok(far > dist * 0.9, `it walked to the meadow (${far} of ${dist})`);
    assert.equal(rec.what, "done", rec.why);
    assert.ok(rig.crateOf(gatherer).count("fiber") > 0);
  } else {
    assert.equal(rec.what, "failed");
    assert.match(rec.why, /daylight left/);
    assert.ok(!rec.log.some(l => l.verb === "break"), "it cut nothing");
    assert.equal(rig.crateOf(gatherer).count("fiber"), 0);
  }
});

console.log(`${passed} tests passed`);
process.exit(0);
