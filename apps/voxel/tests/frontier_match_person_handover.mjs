// Hand-over of a person's other state: hours worked today, what is in their hands, hunger. Each is what the aggregate (the day's clock) says, set beside what a body that stayed embodied really did.
// Run: node tests/frontier_match_person_handover.mjs [--town 3]
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {workSecondsPlanned, carryAt, leaveHunger} from "../src/game/frontier/match/handover.js";
import {RIG_JOBS} from "../src/game/frontier/match/table.js";

/** Pure function. The value after `--name` in argv, or the default. @example argOf(["--town", "2"], "town", 3) // 2 */
const argOf = (argv, name, fallback) => { const i = argv.indexOf("--" + name); return i < 0 ? fallback : isNaN(fallback) ? argv[i + 1] : Number(argv[i + 1]); };
const townId = argOf(process.argv, "town", 3);
/** Time of day (share of the day) when the hours are read: after both work legs (they end at 0.44). */
const AFTER_WORK = 0.5;
/** Times of day when the hands are read: the market leg, lunch, supper. */
const HANDS_TIMES = [0.24, 0.33, 0.48];

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const head = makeHeadTown({simId: "v7", townId, work: true}), daySeconds = head.rt.g.ages.daySeconds;
head.rt.clock = 1;
const handsSeen = {};
const records = runDays(head, AFTER_WORK, {onTick: h => {
  const tod = h.rt.clock % 1, hit = HANDS_TIMES.find(s => Math.abs(tod - s) < 0.5 / daySeconds);
  if (hit !== undefined && !handsSeen[hit]) handsSeen[hit] = h.entries.map(e => ({e, carry: carryAt(h, e, hit)}));
}});

// ---------- hours worked today ----------
check(Math.abs(workSecondsPlanned(AFTER_WORK, daySeconds) - 0.14 * daySeconds) < 1e-6 && workSecondsPlanned(0.1, daySeconds) === 0, "planned working seconds: the two work legs are 0.14 of the day, none before dawn work");
console.log(`     STANDING LINE: working seconds in the day so far (tod ${AFTER_WORK}), plan says ${workSecondsPlanned(AFTER_WORK, daySeconds).toFixed(0)} for everybody; the bodies:`);
for (const job of RIG_JOBS) {
  const mine = [...records.values()].filter(r => r.job === job);
  if (!mine.length) continue;
  const mean = mine.reduce((s, r) => s + r.body.working, 0) / mine.length, planMean = mine.reduce((s, r) => s + r.plan.working, 0) / mine.length;
  console.log(`       ${job.padEnd(10)} ${mine.length} people: body worked ${mean.toFixed(0)} s, plan worked ${planMean.toFixed(0)} s`);
}

// ---------- what is in their hands ----------
for (const [time, seen] of Object.entries(handsSeen)) {
  const carriers = seen.filter(s => s.carry), props = [...new Set(carriers.map(s => s.carry.prop))];
  console.log(`     at ${time}: the day puts something in the hands of ${carriers.length} of ${seen.length} people (${props.slice(0, 6).join(", ") || "nothing"})`);
}
check(Object.keys(handsSeen).length === HANDS_TIMES.length, "hands read at every sample time");
const again = handsSeen[HANDS_TIMES[0]].every(s => JSON.stringify(carryAt(head, s.e, HANDS_TIMES[0])) === JSON.stringify(s.carry));
check(again, "the hands of the day are a pure function of the clock: asked again at the same time they are the same (so a returning body gets the same hands)");

// ---------- hunger ----------
const hungers = head.entries.map(e => leaveHunger(e.person).hunger);
check(hungers.every(h => h >= 0 && h <= 1), "hunger is kept exactly, 0..1");
console.log(`     the sim's hunger is ${Math.max(...hungers)} at most for ${hungers.length} villagers (it has no eating time: the bodies spend ${(100 * [...records.values()].reduce((s, r) => s + r.body.eating, 0) / [...records.values()].reduce((s, r) => s + r.seconds, 0)).toFixed(0)}% of the first half day eating)`);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
