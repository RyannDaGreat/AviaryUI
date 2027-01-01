// A hunter who sees no game searches by his own legs (frontier/world/huntsearch.js): the spiral and the order of leads are checked on fakes; then in a real head town with NO deer in his own woods and a folded herd
// (alive/herds.js token) in another town's woods, he walks there, the herd comes back by the world's rule (a body within 56 blocks), and he shoots a deer and carries the catch home.
// Run: node tests/frontier_huntsearch.mjs   (about three minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {makeRig, TICK, groundOf} from "./frontier_huntrig.mjs";
import {HuntSearch, spiralPoint, LEGS_PER_PLACE, SPIRAL_SPACING, RIM_SPACING} from "../src/game/frontier/world/huntsearch.js";
import {Places} from "../src/game/frontier/world/knownplaces.js";
import {Herds} from "../src/game/alive/herds.js";

const WORK_TIME = 0.125, MAX_SECONDS = 2400, FAR = 5000, HERD_SIZE = 3, HOME_SPREAD = 2;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("spiralPoint: leg 0 is one spacing out, later legs fan out and none repeats", () => {
  const c = {x: 100, z: 50}, pts = Array.from({length: LEGS_PER_PLACE}, (_, k) => spiralPoint(c, k));
  assert.deepEqual(pts[0], {x: 100 + SPIRAL_SPACING, z: 50});
  assert.equal(new Set(pts.map(p => `${Math.round(p.x)},${Math.round(p.z)}`)).size, LEGS_PER_PLACE);
  assert.ok(Math.hypot(pts[7].x - c.x, pts[7].z - c.z) > Math.hypot(pts[0].x - c.x, pts[0].z - c.z));
});

test("HuntSearch: a sighting first, then the spiral round it, then gone places, then other woods, then nothing", () => {
  const sightings = [{x: 10, z: 0}], gones = [{x: 50, z: 0}], woods = [{x: 300, z: 0}], pop = list => () => list.shift() ?? null;
  const s = new HuntSearch({centre: {x: 0, z: 0}, there: pop(sightings), gone: pop(gones), woods: pop(woods), reach: () => "end", goNear: (a, p) => ({...p, y: 1}), legs: 2});
  const goes = Array.from({length: 10}, () => s.next({}));
  assert.deepEqual(s.record.map(r => r.lead), ["there", "gone", "woods"]);
  assert.deepEqual(goes[0], {x: 10, z: 0, y: 1}, "the sighting first");
  assert.ok(Math.hypot(goes[1].x - 10, goes[1].z) <= SPIRAL_SPACING * Math.sqrt(2) + 1e-9, "then the spiral round the sighting");
  assert.deepEqual(goes[3], {x: 50, z: 0, y: 1}, "then the gone place");
  assert.deepEqual(goes[6], {x: 300, z: 0, y: 1}, "then the other woods");
  assert.equal(goes[9], null, "and then nothing is left");
});

test("HuntSearch rim: wide spiral points round home while the day reaches them (a skip is passed over), and it ends when the day cannot", () => {
  const verdicts = ["skip", "ok", "ok", "end"], s = new HuntSearch({centre: {x: 0, z: 0}, there: () => null, gone: () => null, woods: () => null, reach: () => verdicts.shift(), goNear: (a, p) => ({...p, y: 1}), legs: 0});
  const goes = [s.next({}), s.next({}), s.next({})];
  assert.deepEqual(s.record.map(r => r.lead), ["rim", "rim"]);
  assert.equal(Math.round(Math.hypot(goes[0].x, goes[0].z)), Math.round(RIM_SPACING * Math.sqrt(2)), "point j = 0 was skipped, j = 1 is the first walked");
  assert.equal(goes[2], null);
});

test("Places.nearest by state: a gone place is offered only when asked for", () => {
  const m = new Places(); m.see("deer", "deer", 10, 41, 0, 1, 0.2);
  m.gone(m.nearest(["deer"], {x: 0, z: 0}), 0.3);
  assert.equal(m.nearest(["deer"], {x: 0, z: 0}), null);
  assert.equal(m.nearest(["deer"], {x: 0, z: 0}, new Set(), "gone").x, 10);
});

const rig = makeRig({people: {hunter: 1}, deer: 0});
const {rt, people, wild} = rig, [hunter] = people.hunter, own = rt.ground.groves.find(g => g.town === rig.town.id);
rt.actors.hunts.kits.hunter = [["hunting_bow"], ["rnd_arrow", 12]];
rig.world.topY = (x, z) => rt.ground.heightAt(x, z); // the rig's world has no topY (the real world does): the ground height of a column (animals.js spawnSpot, herds.js comeBack)
const RIM_POINT = 1; // the herd stands on this point of the rim spiral round the hunter's start: SPIRAL radius RIM_SPACING x sqrt(2) = 79 blocks, beyond the world's 56 (RETURN_RADIUS) so it does not come back when the sim starts, and where the rim walks to, so he passes close enough to see it (sight 48 blocks, a herd that returns at 47 is not seen through trees)
const faraway = spiralPoint({x: hunter.mob.body.x, z: hunter.mob.body.z}, RIM_POINT, RIM_SPACING); // a herd in open land: no woods of its own, only the rim of the search reaches it (placed from the hunter, not from the grove: town layouts move the grove next to the hunter)
const herds = new Herds(() => true), regions = new Map(), group = wild.nextGroup++, home = [faraway.x, faraway.z];
let comeBacks = 0; const comeBack = herds.comeBack.bind(herds); herds.comeBack = (...args) => { const ok = comeBack(...args); if (ok) comeBacks++; return ok; };
wild.hooks.leaving = m => herds.leaving(m, rt.clock);
for (let i = 0; i < HERD_SIZE; i++) { // a herd of the far woods, folded: placed on the ground there and folded at once (as the world folds a herd out of every body's reach)
  const x = Math.floor(faraway.x + i - HOME_SPREAD), z = Math.floor(faraway.z), y = rt.ground.heightAt(x, z) + 1;
  assert.ok(y !== null, "the far woods have ground");
  const m = wild.spawn("deer", x + 0.5, y, z + 0.5, {group, home, wild: true}); herds.leaving(m, rt.clock); wild.remove(m);
}

test("no deer in his own woods, a folded herd in another: he walks there, the herd comes back, he shoots one and carries it home", () => {
  assert.equal(herds.tokens.size, 1);
  assert.equal(wild.list.filter(m => m.kind === "deer").length, 0, "no deer anywhere before the hunt");
  let seconds = 0, nearest = Infinity, lifeClock = 0; const searches = []; // the search of each errand the hunter had
  for (; seconds < MAX_SECONDS; seconds += TICK) {
    rig.setTime(WORK_TIME); rig.tick();
    { const s = rt.actors.hunts.searches.get(hunter.person.id); if (s && !searches.includes(s)) searches.push(s); }
    nearest = Math.min(nearest, Math.hypot(hunter.mob.body.x - home[0], hunter.mob.body.z - home[1]));
    if (process.env.TRACE && Math.round(seconds / TICK) % 300 === 0) console.log(`t=${seconds.toFixed(0)} hunter ${hunter.mob.body.x.toFixed(0)},${hunter.mob.body.z.toFixed(0)} step="${rt.actors.hunts.states.get(hunter.person.id)?.errand?.at?.label}"`);
    lifeClock += TICK; if (lifeClock >= 1) { lifeClock = 0; herds.update(1, wild, {x: FAR, z: FAR}, regions, rt.clock); }
    if (rt.actors.hunts.record.some(r => r.person === hunter.person.id)) break;
  }
  console.log("search leads", JSON.stringify(searches.map(s => s.record.map(r => [r.lead, Math.round(r.at.x), Math.round(r.at.z)]))));
  const rec = rt.actors.hunts.record.filter(r => r.person === hunter.person.id);
  console.log("records:", JSON.stringify(rec.map(r => `${r.what}${r.why ? " (" + r.why + ")" : ""}`)), "seconds", seconds.toFixed(0), "nearest to the far herd", nearest.toFixed(0), "comeBacks", comeBacks);
  assert.ok(nearest < 56, "he walked to within the world's 56 blocks of the folded herd");
  assert.ok(comeBacks >= 1, "the herd came back by the world's rule");
  assert.ok(searches[0].record.some(r => r.lead === "rim"), "he found it by the search going out (the rim), not by luck");
  assert.equal(rec[0]?.what, "done", `the hunt: ${JSON.stringify(rec[0])?.slice(0, 300)}`);
  assert.ok(rec[0].log.some(l => l.verb === "shoot"), "he shot with the player's verb");
  assert.ok(rig.crateOf(hunter).count("chop") + rig.crateOf(hunter).count("hide") > 0, "meat or hide is in his crate");
});

console.log(`${passed} passed`);
process.exit(0);
