// Evening acts by light (main's ruling 12-30, not approved by the owner): a visit or a performance after dusk is a real evening act only if the light at the person's cell passes the test work uses
// (bodies.js seesToWork); in the dark the person goes home (emergent.js judgeEvening). Head town v7 Coldfield, the emergent day, the page's real light (match/reallight.js). At dusk + 30 s and again
// when the evening leg is well under way, every adult is at home (or on the way) or at a lit evening act; the old arm (judgeEvening switched off through run.eveningJudged) is run beside it.
// Run: node tests/frontier_eveninglight.mjs   (about 2 minutes)
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";
import {isEveningAct} from "../src/game/frontier/world/day/emergent.js";
import {lightLevel, seesToWork} from "../src/game/frontier/world/bodies.js";

const TOWN = process.env.TOWN ?? "Coldfield", DAYS = 3, TICK_S = 0.5, ADULT_AGE = 16, AFTER_DUSK_S = 30; // 30 s after dark: main's score time
const EVENING_ACT_TOD = 0.58; // inside the evening leg (schedule.js 0.54 to 0.62)
const HOMEISH = /home|asleep|sleeps/;
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };

/**
 * Command. Plays DAYS game days; at each scored time reads every adult's place and the light at their body. `judge` false switches judgeEvening off (every day marked judged at its start).
 * @returns {{at: object}} per scored time: counts of {home, litAct, darkAct, other}
 */
function play(judge) {
  let head = makeHeadTown({work: true});
  const snapTown = head.sim.snapshot().towns.find(t => t.name === TOWN);
  if (!snapTown) throw new Error("no town " + TOWN);
  if (head.town.id !== snapTown.id) head = makeHeadTown({sim: head.sim, townId: snapTown.id, work: true});
  const {rt, av} = head, DS = rt.g.ages.daySeconds, times = {dusk: DARK_SHARE + AFTER_DUSK_S / DS, evening: EVENING_ACT_TOD}, out = {dusk: {}, evening: {}}, done = new Set();
  rt.clock = 1;
  const bump = (name, k) => { out[name][k] = (out[name][k] ?? 0) + 1; };
  runDays(head, DAYS, {tick: TICK_S, dayCycle: true, onTick: h => {
    if (!judge) for (const e of h.entries) if (e.day) e.day.eveningJudged = true;
    const day = Math.floor(rt.clock), tod = rt.timeOfDay();
    for (const [name, at] of Object.entries(times)) {
      const key = name + day;
      if (day < 2 || tod < at || done.has(key)) continue; // the first day starts mid-way: score from the second
      done.add(key);
      for (const e of h.entries) {
        if (e.person.age < ADULT_AGE || !e.mob) continue;
        const w = av.placeAt(e, tod), l = av.bodies.lightAt(e), lit = seesToWork(l.level), act = isEveningAct(w);
        bump(name, act ? (lit ? "litAct" : "darkAct") : HOMEISH.test(w.doing) ? "home" : "other:" + w.doing);
      }
    }
  }});
  return out;
}

{ // the rule alone: a visit at an unlit spot becomes the evening at home (walk and stay), at a lit spot it stays; judged once
  const {EmergentDays} = await import("../src/game/frontier/world/day/emergent.js"), {newRun} = await import("../src/game/frontier/world/day/run.js");
  const visit = {doing: "is visiting kin", spot: [10, 10]};
  const {LEGS} = await import("../src/game/frontier/world/schedule.js"), eveningLeg = LEGS.findIndex(l => l.name === "evening");
  const mk = (block, sky) => {
    const em = new EmergentDays(null), run = newRun({id: 1, k: 0, tasks: [{id: "evening:go", kind: "go", leg: eveningLeg, place: visit, deadline: 99}, {id: "evening:stay", kind: "stay", leg: eveningLeg, place: visit, deadline: 99}], now: 0, delay: 0});
    em.av = {g: {world: {getLight: () => ({sky, block}) }, mobs: {skyScale: 0.15}}, standY: () => 40, settle: (t, p, place) => place};
    em.judgeEvening({town: {id: 0}, person: {id: 1}, places: {home: [1, 1]}}, run);
    return run;
  };
  const dark = mk(0, 15), lamp = mk(12, 15);
  check(dark.tasks.every(t => t.place.doing === "is at home for the evening" && t.place.spot[0] === 1) && dark.outcome.eveningHome.was === "is visiting kin", "a visit at a spot with no block light after dark (sky 15 x 0.15 = 2.25) becomes the evening at home, walk and stay");
  check(lamp.tasks.every(t => t.place === visit) && !lamp.outcome.eveningHome, "a visit at a spot a lamp lights (block 12) stays a visit");
  { const em = new EmergentDays(null); em.av = {g: {world: {getLight: () => { throw new Error("asked twice"); }}, mobs: {}}}; const run = dark; run.eveningJudged = true; em.judgeEvening({}, run); check(true, "judged once: a second call asks nothing"); }
}
for (const judge of [false, true]) {
  const r = play(judge);
  console.log(judge ? "new (judgeEvening on):" : "old (judgeEvening off):", JSON.stringify(r));
  if (judge) check((r.dusk.darkAct ?? 0) + (r.evening.darkAct ?? 0) === 0, "nobody stands at a visit or a performance where the light does not pass the work test (dusk + 30 s and mid evening)");
}
check(isEveningAct({doing: "is visiting kin"}) && isEveningAct({doing: "plays at the hall"}) && !isEveningAct({doing: "is at home for the evening"}), "isEveningAct: a visit and a performance, not the evening at home");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
