// STALL WORK FIRST (main's ruling 12-31, not approved by the owner: no market window).
// S1 stallduty.js: a farmer with today's field work still to do (rt.fieldwork.ownWorkLeft) does not go to his stall though he has goods and a buyer wants them; once the work is done he does, at any hour.
// S2 fieldwork.js ownWorkLeft: true until he has looked at his field today, true while an errand of his is under way, false after; not a farmer: false.
// Both fail on the code before the change (the duty stood at once, ownWorkLeft did not exist).
// Run: node tests/frontier_stallfirst.mjs
import assert from "node:assert/strict";
import {stallDuty} from "../src/game/frontier/world/stallduty.js";
import {STALL_DOING} from "../src/game/frontier/world/stallsale.js";
import {FieldWork} from "../src/game/frontier/world/fieldwork.js";

let passed = 0, failed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("ok", name); } catch (error) { failed++; console.log("FAIL", name, "->", error.message.split("\n")[0]); } }; // every case runs and every failure is printed; the exit code is 1 when any failed
const DAY = 720, MORNING = 0.1 * DAY, NOON = 0.5 * DAY;

const BUYER = {person: {id: 99, wants: {meals: 3}}, town: {id: 0}, places: {homeLot: "other"}};
const stall = {spot: [3.5, 4.5], target: [3.5, 5.5]};
const farmer = {person: {id: 1, job: "farmer", forSale: {good: "bread", units: 4}}, town: {id: 0}, places: {stall, homeLot: "mine"}};
const rtWith = fieldwork => ({g: {ages: {daySeconds: DAY}}, fieldwork, avatars: {entries: new Map([[99, BUYER]])}, stalls: {open: new Map(), actorOf: () => ({inv: {count: () => 0}}), onStall: () => 0}});

test("S1 a farmer with field work left does not stand; when it is done he stands, at any hour", () => {
  let left = true;
  const duty = stallDuty(rtWith({ownWorkLeft: () => left}));
  assert.equal(duty.wants(farmer, {now: MORNING}), null, "field work today first: no stall second");
  assert.equal(duty.wants(farmer, {now: NOON}), null);
  left = false;
  assert.deepEqual(duty.wants(farmer, {now: MORNING}), {doing: STALL_DOING, spot: stall.spot, target: stall.target, hidden: false});
  assert.deepEqual(duty.wants(farmer, {now: NOON}), {doing: STALL_DOING, spot: stall.spot, target: stall.target, hidden: false}, "no window: after the work he stands at noon too");
  assert.ok(stallDuty(rtWith(undefined)).wants(farmer, {now: MORNING}), "a sim with no field work (rt.fieldwork absent): a maker with no job work today is unchanged");
});

test("S2 ownWorkLeft: unlooked or working = left; looked and idle = done; not a farmer = nothing left", () => {
  const fw = Object.assign(Object.create(FieldWork.prototype), {rt: {clock: 3.2}, working: new Map(), lookedDay: new Map(), farms: e => e.person.job === "farmer"});
  const f = {person: {job: "farmer"}, mob: {}}, other = {person: {job: "baker"}, mob: {}};
  assert.equal(fw.ownWorkLeft(f), true, "not looked at the field today");
  fw.lookedDay.set(f, 3); fw.working.set(f, {});
  assert.equal(fw.ownWorkLeft(f), true, "an errand is under way");
  fw.working.delete(f);
  assert.equal(fw.ownWorkLeft(f), false, "looked, nothing under way");
  fw.rt.clock = 4.01;
  assert.equal(fw.ownWorkLeft(f), true, "the next day is a new day");
  assert.equal(fw.ownWorkLeft(other), false);
  assert.equal(fw.ownWorkLeft({person: {job: "farmer"}, mob: null}), false, "no body: nothing of his own is put first");
});

console.log(`stallfirst: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
