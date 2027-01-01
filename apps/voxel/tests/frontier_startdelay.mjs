// A worker with a midday pack who waits out the start delay at his door must not be called "is walking" (play-tester fault: Elsa's card said "is walking" for 49 game minutes = her 24 s start delay, while she stood at her door).
// The clock's plan (life.js placeNormal) of every far worker of a head town, in the first seconds of the work leg: a pose that does not move never carries the word "is walking". Run: node tests/frontier_startdelay.mjs
import assert from "node:assert/strict";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {LEGS} from "../src/game/frontier/world/schedule.js";
import {standingWord, WAITS_TO_SET_OFF} from "../src/game/frontier/world/peoplecard.js";
import {MAX_START_DELAY} from "../src/game/frontier/world/life.js";

const SIM = "v8", TOWN = 4, SAMPLE_EVERY_S = 1;
assert.equal(standingWord("is walking", false, null), WAITS_TO_SET_OFF);
assert.equal(standingWord("is walking", false, "set_pack"), "is setting the pack down");
assert.equal(standingWord("is walking", true, "set_pack"), "is walking");
const head = makeHeadTown({simId: SIM, townId: TOWN, work: true, doorsOpen: true}), {rt, av} = head, DS = rt.g.ages.daySeconds, WORK = LEGS.find(l => l.name === "work").from;
rt.clock = 1;
const far = head.entries.filter(e => av.isFar(e));
assert.ok(far.length > 0, "the town has far workers (midday pack)");
let samples = 0, still = 0;
for (const e of far) for (let s = 0; s <= MAX_START_DELAY + 5; s += SAMPLE_EVERY_S) {
  const w = av.placeAt(e, WORK + s / DS); samples++;
  if (!w.moving) { still++; assert.notEqual(w.doing, "is walking", `${e.person.name} stands at ${s} s of the work leg and the plan calls it "is walking"`); }
}
console.log(`ok: ${far.length} far workers, ${samples} samples, ${still} standing, none called "is walking"`);
