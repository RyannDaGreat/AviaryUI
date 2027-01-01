// A resident whose entry is made again (his job changed at the day step, or the plan or the builders' muster did: life.js entry()) keeps his hunger bar. Before, the fresh entry had no bar and the day's begin() made it full:
// a hungry adult whose job changed was fed by the change (mind14: 20 of 44 Glenrock adults in 7 days at hunger rate 3, found as "unbooked" bar rises of 7 to 20 points at the first second of a day).
// Run: node tests/frontier_barkept.mjs
import assert from "node:assert/strict";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";

const head = makeHeadTown({work: true}), {av} = head;
const e = head.entries[0], other = head.entries.find(x => x.person.job !== e.person.job);
assert.ok(other, "the town has someone with another job");
const bar = {hunger: 7.5, saturation: 0};
e.bar = bar;
const changed = {...e.person, job: other.person.job}; // the day step gave him another job
const again = av.entry(changed, e.town);
assert.notEqual(again, e, "a changed job makes a fresh entry");
assert.deepEqual(again.bar, bar, "the fresh entry keeps his bar");
const same = av.entry(changed, e.town);
assert.equal(same, again, "an unchanged person keeps the entry");
console.log("1 passed");
