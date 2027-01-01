// Wild deer in the Frontier (hunt5 R1): a deer stays real while ANY body is near (the player or a villager), deer are not refilled from nothing (a region is rolled once up to the game's cap
// 8), deer have a sex (look doe / stag), a doe near a stag bears a fawn, the fawn grows up; other worlds are unchanged. Every step of the world is DT = 0.1 s or less. No browser.
// Run: node apps/voxel/tests/frontier_deer.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {DropList} from "../src/game/droplist.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {ANIMAL_CAP} from "../src/game/animals.js";
import {DEER, DAY_SECONDS} from "../src/game/farm/numbers.js";
import {stepDoe, liveDeers, sexOfLook, sexOfRoll, ageFolded} from "../src/game/farm/deer.js";
import {Herds, stockKey} from "../src/game/alive/herds.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

/** The longest world step of any test here (seconds): the task's ceiling of 0.1 s per tick. */
const DT = 0.1;
/** Blocks past the game's despawn distance (mobs.js DESPAWN_DISTANCE 72) where the player stands. */
const GROUND = 4; // the height of the grass (spawnSpot wants a top above 1)
const PLAYER_FAR = 300, NEAR_DEER = 40;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A flat world of grass; `age` is the world id (universe/profiles.js worldIdOf reads terrain.age.id). */
class FlatWorld {
  constructor(age) { Object.assign(this, {minY: -64, seed: "penguin", terrain: age ? {age: {id: age}} : {}}); }
  getBlock(x, y) { return y < GROUND ? ID.stone : y === GROUND ? ID.grass : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  topY() { return GROUND; }
}

/** A world with the creature manager, a person's body list and the clock the farm reads. */
function country(age) {
  const world = new FlatWorld(age), drops = new DropList(), people = [];
  const mobs = new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => {}, drops, walkers: () => people});
  const g = {world, mobs, drops, ages: {run: {clock: 0}}, seasons: {phase: 0.3}, sundries: {days: 0}, timeOfDay: 0.3, sound: () => {}, say: () => {}};
  const ctx = {day: 1, lamp: 0, timeOfDay: 0.3, season: 0, heldKey: null, spawning: false, player: {x: PLAYER_FAR, y: 0, z: 0, yaw: 0, w: 0.6, h: 1.8, dead: true}};
  return {g, mobs, people, ctx, farm: {g, own: () => {}}};
}
const deerAt = (mobs, x, look) => mobs.spawn("deer", x, GROUND + 1, 0.5, {variant: {look}});
const run = (c, seconds) => { for (let t = 0; t < seconds; t += DT) c.mobs.update(DT, c.ctx); };

test("pure: sexes of looks, a roll, and the doe's pregnancy step", () => {
  assert.equal(sexOfLook("stag"), "buck");
  assert.equal(sexOfLook("doe"), "doe");
  assert.equal(sexOfRoll(0.2), "doe");
  assert.equal(sexOfRoll(0.9), "buck");
  assert.deepEqual(stepDoe(null, 0.1, true, true), {pregnantDays: 0, born: 0});
  assert.deepEqual(stepDoe(null, 0.1, false, true), {pregnantDays: null, born: 0});
  assert.deepEqual(stepDoe(DEER.gestationDays - 0.1, 0.2, false, true), {pregnantDays: null, born: DEER.fawnsPerBirth});
  assert.deepEqual(stepDoe(DEER.gestationDays - 0.1, 0.2, false, false), {pregnantDays: DEER.gestationDays, born: 0}, "no room: she keeps carrying");
});

test("a deer far from the player stays while a villager body is near, in the Frontier; in another world it is removed (and a villager far too: removed)", () => {
  const stays = country("frontier"), home = country(undefined), far = country("frontier");
  for (const c of [stays, home, far]) deerAt(c.mobs, NEAR_DEER, "doe");
  stays.people.push({x: NEAR_DEER + 10, z: 0.5}); home.people.push({x: NEAR_DEER + 10, z: 0.5}); far.people.push({x: -PLAYER_FAR, z: 0.5});
  for (const c of [stays, home, far]) run(c, 3);
  assert.equal(stays.mobs.list.filter(m => m.kind === "deer").length, 1, "frontier: a villager is near, the deer stays");
  assert.equal(home.mobs.list.filter(m => m.kind === "deer").length, 0, "another world: only the player counts, the deer is removed");
  assert.equal(far.mobs.list.filter(m => m.kind === "deer").length, 0, "frontier, nobody near: removed");
});

test("natural stock: under the real rules a region is rolled once up to the cap, then only births; other worlds are rolled as ever", () => {
  const regions = new Map(), real = new Herds(() => true), classic = new Herds(() => false), X = 10, Z = 10, DAY = 1;
  assert.equal(real.allow("deer", X, Z, regions, DAY), true, "a fresh region may be rolled");
  real.stocked("deer", X, Z, ANIMAL_CAP.deer, regions, DAY);
  assert.equal(regions.get(stockKey("deer", X, Z)).n, ANIMAL_CAP.deer);
  assert.equal(real.allow("deer", X, Z, regions, DAY + 100), false, "the cap is reached: the land rolls no more deer, however many days pass");
  assert.equal(real.allow("sheep", X, Z, regions, DAY), true, "other kinds as ever");
  classic.stocked("deer", X, Z, ANIMAL_CAP.deer, regions, DAY);
  assert.equal(classic.allow("deer", 1000, 1000, new Map(), DAY), true);
});

test("deer tokens: a herd that folded is not forgotten in the Frontier and comes back for a villager's body; in another world it is forgotten after 3 days", () => {
  const frontier = country("frontier"), herds = new Herds(() => true), group = 7, DAY_LATER = 50;
  herds.tokens.set(group, {kind: "deer", group, home: [0, 0], looks: [{look: "doe"}, {look: "stag"}], day: 0});
  frontier.people.push({x: 5, z: 5}); frontier.mobs.walkers = frontier.people;
  herds.update(1, frontier.mobs, {x: PLAYER_FAR, z: 0}, new Map(), DAY_LATER);
  assert.ok(frontier.mobs.list.filter(m => m.kind === "deer").length >= 2, "both deer stand again at the home (and the 50 days away bred more)");
  const classic = new Herds(() => false);
  classic.tokens.set(group, {kind: "deer", group, home: [0, 0], looks: [{look: "doe"}], day: 0});
  classic.update(1, country(undefined).mobs, {x: 0, z: 0}, new Map(), DAY_LATER);
  assert.equal(classic.tokens.size, 0, "forgotten");
});

/** Lives `days` game days in steps of DT seconds with the world clock moving by that. Returns the count of deer by the end. */
function liveDays(c, days) {
  const steps = Math.ceil(days * DAY_SECONDS / DT), dayStep = DT / DAY_SECONDS;
  for (let i = 0; i < steps; i++) { c.g.ages.run.clock += dayStep; if (i % 10 === 0) liveDeers(c.farm); }
  return c.mobs.list.filter(m => m.kind === "deer" && !m.removed);
}

test("breeding: a doe and a stag bear a fawn after the term; a doe alone bears none; the fawn is small and grows up", () => {
  const pair = country("frontier"), alone = country("frontier");
  deerAt(pair.mobs, 0.5, "doe"); deerAt(pair.mobs, 2.5, "stag"); deerAt(alone.mobs, 0.5, "doe");
  assert.equal(liveDays(pair, DEER.gestationDays - 0.5).length, 2, "before the term: still two");
  const after = liveDays(pair, 1), fawns = after.filter(m => m.herdLife.fawn);
  assert.equal(after.length, 3, "after the term: a fawn");
  assert.ok(fawns[0].body.h < pair.mobs.list.find(m => !m.herdLife.fawn).body.h, "the fawn is smaller");
  const grown = liveDays(pair, DEER.adultDays);
  assert.ok(grown.every(m => !m.herdLife.fawn) && grown.every(m => m.body.h > 1), "it grew up (body height is the kind's)");
  assert.equal(liveDays(alone, DEER.gestationDays + 1).length, 1, "a wood with no stag has no more deer");
});

test("the cap: a doe in a full wood keeps carrying and bears when there is room (8 deer within reach is the game's own cap)", () => {
  const c = country("frontier");
  deerAt(c.mobs, 0.5, "doe"); deerAt(c.mobs, 2.5, "stag");
  for (let i = 0; i < ANIMAL_CAP.deer - 2; i++) deerAt(c.mobs, 4 + i, "doe").herdLife = {fawn: false, ageDays: 99, pregnantDays: null, lastDay: 0};
  const full = liveDays(c, DEER.gestationDays * 2);
  assert.ok(full.length >= ANIMAL_CAP.deer && full.length <= ANIMAL_CAP.deer + 1, "never over the cap by more than the births already carried: " + full.length);
});

test("the cap counts a herd's folded members: a doe and a stag in the world with 6 folded in range bear nothing (BR1b: the cap leaked to 10)", () => {
  const c = country("frontier"), herds = new Herds(() => true), FOLDED = ANIMAL_CAP.deer - 2;
  herds.tokens.set(3, {kind: "deer", group: 3, home: [0, 0], looks: Array.from({length: FOLDED}, () => ({look: "doe"})), day: 0});
  assert.equal(herds.foldedNear("deer", 0, 0, 72), FOLDED);
  assert.equal(herds.foldedNear("deer", 500, 0, 72), 0, "a token far away is not in range");
  c.mobs.hooks.folded = (kind, x, z, radius) => herds.foldedNear(kind, x, z, radius);
  deerAt(c.mobs, 0.5, "doe"); deerAt(c.mobs, 2.5, "stag");
  assert.equal(liveDays(c, DEER.gestationDays * 2).length, 2, "no room: the doe carries and does not bear");
  c.mobs.hooks.folded = undefined;
  assert.ok(liveDays(c, DEER.gestationDays * 2).length > 2, "without the folded count she would have borne");
});

test("a herd that comes back counts the deer already in the world: a doe at term bears nothing when the wood is full", () => {
  const c = country("frontier"), herds = new Herds(() => true), TERM = DEER.gestationDays;
  for (let i = 0; i < ANIMAL_CAP.deer - 1; i++) deerAt(c.mobs, 10 + i, "doe");
  const token = {kind: "deer", group: 4, home: [0, 0], looks: [{look: "doe", life: {look: "doe", fawn: false, ageDays: 99, pregnantDays: TERM}}, ], day: 0};
  herds.comeBack(c.mobs, token, 0.01);
  assert.equal(c.mobs.list.filter(m => m.kind === "deer").length, ANIMAL_CAP.deer, "she came back and the cap held");
});

test("a folded herd breeds by the days away (follow-up 1): 2 does + 1 stag folded 20 days come back with the fawns the live rule gives (within 1); 0 does come back unchanged; a token is aged by the real herd step", () => {
  const FOLDED_DAYS = 20, adult = look => ({look, fawn: false, ageDays: DEER.adultDays, pregnantDays: null});
  const live = country("frontier"), realRandom = Math.random;
  Math.random = () => 0; // every fawn a doe, in both
  try {
    deerAt(live.mobs, 0.5, "doe"); deerAt(live.mobs, 1.5, "doe"); deerAt(live.mobs, 2.5, "stag");
    const alive = liveDays(live, FOLDED_DAYS).length, folded = ageFolded([adult("doe"), adult("doe"), adult("stag")], FOLDED_DAYS, () => 0).length;
    assert.ok(Math.abs(alive - folded) <= 1, `live rule ${alive}, folded ${folded}`);
    assert.ok(folded > 3 && folded <= ANIMAL_CAP.deer, "it bred, and not over the cap: " + folded);
  } finally { Math.random = realRandom; }
  assert.equal(ageFolded([adult("stag"), adult("stag")], FOLDED_DAYS).length, 2, "no does: unchanged");
  assert.equal(ageFolded([adult("doe"), adult("doe")], FOLDED_DAYS).length, 2, "no stag: unchanged");
  const frontier = country("frontier"), herds = new Herds(() => true), group = 9, regions = new Map();
  herds.tokens.set(group, {kind: "deer", group, home: [0, 0], looks: [{look: "doe"}, {look: "doe"}, {look: "stag"}], day: 0});
  frontier.mobs.walkers = [{x: 5, z: 5}];
  herds.update(1, frontier.mobs, {x: PLAYER_FAR, z: 0}, regions, FOLDED_DAYS);
  assert.ok(frontier.mobs.list.filter(m => m.kind === "deer").length > 3, "the token unfolded with fawns");
});

console.log(`${passed} passed`);
