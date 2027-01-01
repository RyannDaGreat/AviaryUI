// Deer where hunters hunt (hunt11, main's ruling, not approved by the owner): at world start one deer herd is folded into a token at each grove home (alive/herds.js seedGroves), so a hunter far from the player meets deer.
// Pure part: herd size, one per grove, the claim radius and the region's cap are the natural spawn rule's own numbers. Rig part: a real head town with NO live deer and tokens only at the groves: the hunter walks to the woods,
// the herd comes back by the world's 56-block rule (any body), he shoots one with the player's verbs, and the herd is smaller afterwards (no refill by this code: breeding is farm/deer.js, as for any wild herd).
// The deer here are the GAME'S token herds, not the rig's placed deer. Run: node tests/frontier_grovedeer.mjs   (about three minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {Herds, CLAIM_RADIUS} from "../src/game/alive/herds.js";
import {GROUP_SIZE, ANIMAL_CAP} from "../src/game/animals.js";

const WORK_TIME = 0.125, MAX_SECONDS = 2400, FAR = 5000;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const [MIN_HERD, MAX_HERD] = GROUP_SIZE.deer;

test("seedGroves: one herd per grove of the natural size, counted in the region's stock; a grove inside the claim radius of a token gets none", () => {
  const h = new Herds(() => true), regions = new Map(); let next = 1;
  const groves = [{x: 0, z: 0}, {x: CLAIM_RADIUS - 1, z: 0}, {x: 3 * CLAIM_RADIUS, z: 0}];
  const made = h.seedGroves(groves, regions, 0, () => next++);
  assert.equal(made, 2, "the second grove is claimed by the first token");
  assert.equal(h.tokens.size, 2);
  for (const t of h.tokens.values()) assert.ok(t.looks.length >= MIN_HERD && t.looks.length <= MAX_HERD, "natural herd size " + t.looks.length);
  assert.equal([...regions.values()].reduce((s, r) => s + r.n, 0), [...h.tokens.values()].reduce((s, t) => s + t.looks.length, 0), "the stock counts every folded deer");
  assert.deepEqual([...h.tokens.keys()], [...h.tokens.values()].map(t => t.group), "the token's group is its key");
});

test("seedGroves: none outside the real rules; none where the region's stock is at the cap (a reload)", () => {
  assert.equal(new Herds(() => false).seedGroves([{x: 0, z: 0}], new Map(), 0, () => 1), 0);
  const h = new Herds(() => true), full = new Map([["stock:deer:0,0", {n: ANIMAL_CAP.deer, day: 0}]]);
  assert.equal(h.seedGroves([{x: 0, z: 0}], full, 0, () => 1), 0);
});

const rig = makeRig({people: {hunter: 1}, deer: 0});
const {rt, people, wild} = rig, [hunter] = people.hunter, own = rt.ground.groves.find(g => g.town === rig.town.id);
rt.actors.hunts.kits.hunter = [["hunting_bow"], ["rnd_arrow", 12]];
rig.world.topY = (x, z) => rt.ground.heightAt(x, z); // the rig's world has no topY (the real world does)
const herds = new Herds(() => true), regions = new Map();
let comeBacks = 0; const comeBack = herds.comeBack.bind(herds); herds.comeBack = (...args) => { const ok = comeBack(...args); if (ok) comeBacks++; return ok; };
wild.hooks.leaving = m => herds.leaving(m, rt.clock);
const seeded = herds.seedGroves(rt.ground.groves, regions, rt.clock, () => wild.nextGroup++);
const startStock = [...herds.tokens.values()].reduce((s, t) => s + t.looks.length, 0);

test("the world's groves hold folded herds and no deer stand anywhere yet", () => {
  assert.ok(seeded >= 1 && herds.tokens.size === seeded);
  assert.equal(wild.list.filter(m => m.kind === "deer").length, 0);
});

test("a hunter with no live deer anywhere walks to the woods, the grove herd comes back, he shoots one and carries it home; the herd is smaller afterwards", () => {
  let seconds = 0, lifeClock = 0, nearest = Infinity;
  for (; seconds < MAX_SECONDS; seconds += TICK) {
    rig.setTime(WORK_TIME); rig.tick();
    nearest = Math.min(nearest, Math.hypot(hunter.mob.body.x - own.x, hunter.mob.body.z - own.z));
    lifeClock += TICK; if (lifeClock >= 1) { lifeClock = 0; herds.update(1, wild, {x: FAR, z: FAR}, regions, rt.clock); }
    if (rt.actors.hunts.record.some(r => r.person === hunter.person.id)) break;
  }
  const rec = rt.actors.hunts.record.filter(r => r.person === hunter.person.id);
  console.log("records:", JSON.stringify(rec.map(r => `${r.what}${r.why ? " (" + r.why + ")" : ""}`)), "seconds", seconds.toFixed(0), "nearest to the grove home", nearest.toFixed(0), "comeBacks", comeBacks);
  assert.ok(comeBacks >= 1, "the herd came back by the world's rule");
  assert.equal(rec[0]?.what, "done", `the hunt: ${JSON.stringify(rec[0])?.slice(0, 300)}`);
  assert.ok(rec[0].log.some(l => l.verb === "shoot"), "he shot with the player's verb");
  assert.ok(rig.crateOf(hunter).count("chop") + rig.crateOf(hunter).count("hide") > 0, "meat or hide is in his crate");
  const left = wild.list.filter(m => m.kind === "deer" && !m.removed).length + [...herds.tokens.values()].reduce((s, t) => s + t.looks.length, 0);
  assert.ok(left < startStock, `the groves hold fewer deer after the kill (${startStock} before, ${left} after; the seeding adds no refill)`);
});

console.log(`${passed} passed`);
process.exit(0);
