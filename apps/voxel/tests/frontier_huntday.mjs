// A hunter lives his days UNDER THE EMERGENT DAY (the page's default; frontier_huntrun runs the clock day instead): the day layer carries his work task and ends it by its own rules, on the page's real light.
// D1 the emergent day is on and covers him. D2 his hunt errand starts in his work stretch and at least one hunt is done (not cut short) in the days run. D3 every work stretch of his ends by the walk home or hunger,
// before the real dark (tasks.js DARK_SHARE): the day sends him home in time, the dark does not catch him in the woods. D4 while his task is work his card never says asleep or eating. D5 from the real dark to the morning
// no body of his works (no work task, no work word). Not approved by the owner: DAYS and DEER (a few days with a few deer; the hunt itself is tested by frontier_huntrun, on the clock day).
// Run: node tests/frontier_huntday.mjs   (minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {newDay} from "../src/game/frontier/match/embody.js";
import {setDaylight} from "../src/game/frontier/match/daycycle.js";
import {DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {bodyDoing} from "../src/game/frontier/world/peoplecard.js";

const DAYS = Number(process.env.DAYS ?? 3), DEER = 6, MORNING = 0.9; // MORNING: the time of day (share of the day, game.js timeOfDay) by which night work would have to be over; the clock's own midnight turn is at 1
const rig = makeRig({people: {hunter: 1}, deer: DEER, emergent: true}), {rt, av, head} = rig, [hunter] = rig.people.hunter, em = av.emergent, DS = rt.g.ages.daySeconds;
rt.actors.hunts.kits.hunter = [["hunting_bow"], ["rnd_arrow", 12]]; // a TEST FIXTURE: this test is about the hunter's day, not the chain that makes his bow and arrows (frontier_huntchain.mjs: nobody is given a kit)
assert.equal(em.enabled, true, "D1 the emergent day is on");
assert.ok(em.covers(hunter), "D1 the hunter's day is the emergent one");
rt.clock = 1;
const end = rt.clock + DAYS, words = {}, nightWork = [], stretches = [];
let day = Math.floor(rt.clock);
while (rt.clock < end - 1e-9) {
  setDaylight(head);
  rig.tick();
  const plan = hunter.mob ? av.placeAt(hunter, rt.timeOfDay()) : null;
  const word = hunter.mob ? av.notes.get(hunter.person.id) ?? bodyDoing(plan.doing, plan, {...hunter.mob.body, resting: !!hunter.bd?.resting}).doing : "indoors";
  const task = hunter.day ? currentOf(hunter.day) : null, step = task?.kind ?? "none";
  (words[step] ??= {})[word] = (words[step][word] ?? 0) + TICK;
  if (step === "work" && rt.timeOfDay() > DARK_SHARE && rt.timeOfDay() < MORNING) nightWork.push(+rt.timeOfDay().toFixed(3));
  for (const s of hunter.day?.outcome?.stretches ?? []) if (!stretches.includes(s)) stretches.push(s);
  if (Math.floor(rt.clock + 1e-9) > day) { day = Math.floor(rt.clock + 1e-9); newDay(head); }
}
const hunts = rt.actors.hunts.record.filter(r => r.person === hunter.person.id), ends = stretches.map(s => ({why: s.why, share: s.at / DS}));
console.log("hunts:", JSON.stringify(hunts.map(r => `${r.job}:${r.what}${r.why ? " (" + r.why + ")" : ""}`)));
console.log("stretches:", JSON.stringify(ends.map(s => ({...s, share: +s.share.toFixed(3)}))));
console.log("card words by task kind (seconds):", JSON.stringify(Object.fromEntries(Object.entries(words).map(([k, w]) => [k, Object.fromEntries(Object.entries(w).map(([word, s]) => [word, Math.round(s)]))]))));

assert.ok(hunts.length > 0 && hunts.some(r => r.what === "done"), `D2 a hunt was done in ${DAYS} days: ${JSON.stringify(hunts.map(r => r.what))}`);
assert.ok(ends.length > 0 && ends.every(s => (s.why === "home" || s.why === "hungry") && s.share <= DARK_SHARE), `D3 every work stretch ends by the walk home or hunger before the dark: ${JSON.stringify(ends)}`);
assert.ok(!Object.keys(words.work ?? {}).some(w => /asleep|eating/.test(w)), `D4 the card says neither asleep nor eating at his work: ${JSON.stringify(words.work)}`);
assert.deepEqual(nightWork, [], "D5 no work task of his runs from the real dark to the morning");
console.log("4 ok");
