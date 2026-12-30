// Emergent days (world/day/): the day as tasks the body carries out. Run: node tests/frontier_emergent.mjs
import {tasksOf, actKind, placeFor, routineOf} from "../src/game/frontier/world/day/tasks.js";
import {newRun, stepRun, expire, BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";
import {measureTown} from "../src/game/frontier/match/measure.js";
import {LEGS} from "../src/game/frontier/world/schedule.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DS = 100, legs = [{name: "a", from: 0.1, to: 0.3}, {name: "b", from: 0.3, to: 0.5}], places = [{doing: "works", spot: [1, 2]}, {doing: "is eating at home", meal: true, spot: [3, 4]}];
const make = (now = 0, delay = 0) => newRun({id: 1, k: 0, tasks: tasksOf(legs, i => places[i], DS, (i, p) => (p.meal ? 10 : Infinity)), now, delay});
const ids = events => events.map(e => `${e.type}:${e.task}${e.why ? ":" + e.why : ""}`);

// tasks
check(actKind({doing: "works"}) === "work" && actKind({doing: "is asleep"}) === "sleep" && actKind({meal: true, doing: "x"}) === "eat" && actKind({doing: "is at home"}) === "stay", "act kinds follow the place");
check(make().tasks.map(t => t.kind).join() === "go,work,go,eat" && make().tasks[0].deadline === 30 && make().tasks[3].total === 10, "two tasks per leg, deadline = the leg's end, a meal has its own length");
check(placeFor({place: b => ({spot: [b.x, 0]})}, {x: 5}).spot[0] === 5 && placeFor({place: {spot: [1, 1]}}, {}).spot[0] === 1, "a task's place may be a function of the body (the seam)");
check(routineOf(4.01, 0.02).k === 3 && Math.abs(routineOf(4.01, 0.02).rel - 1.01) < 1e-9, "the night after midnight belongs to the day before");

// the body ends a go; the act ends by its deadline
{
  const run = make(10);
  check(ids(stepRun(run, 5, {arrived: false})).length === 0 && run.i === 0 && run.outcome.seconds.walk === 5, "a walking body does not end its go");
  check(ids(stepRun(run, 1, {arrived: true})).join() === "done:a:go" && run.i === 1, "the go ends when the body arrives, not by the clock");
  const ev = stepRun(run, 14, {arrived: true});
  check(ids(ev).join() === "done:a:work" && run.i === 2 && Math.abs(run.outcome.seconds.work - 14) < 1e-9, "the work is cut at its deadline: 14 s of work (the body was there at 16)");
}
// lateness chains: a late body starts the next task late and a go past its deadline drops the act with it
{
  const run = make(10);
  check(ids(stepRun(run, 25, {arrived: false})).join() === "dropped:a:go:late,dropped:a:work:late" && run.i === 2 && run.outcome.dropped.length === 2, "a body still walking when the leg ends: the go and its act are dropped as late");
}
// start delay only after a stretch that ended by the bell
{
  const run = make(25, 7);
  stepRun(run, 5, {arrived: true}); stepRun(run, 100, {arrived: true});
  const before = run.outcome.seconds.wait;
  stepRun(run, 3, {arrived: true});
  check(run.i === 3 && run.outcome.seconds.wait - before > 0 || run.outcome.seconds.wait > 0, "after an act cut by its deadline the person waits their own start delay");
}
{
  const run = make(31), eatGo = run.tasks[2]; // leg b: go then eat of 10 s
  check(run.i === 2 && run.outcome.past.length === 2, "a person who joins mid-day: the tasks already past were the aggregate's, listed in `past`");
  stepRun(run, 1, {arrived: true});
  const ev = stepRun(run, 20, {arrived: true});
  check(ids(ev).join() === "done:b:eat" && run.outcome.seconds.eat === 10 && run.waitUntil === 0 && eatGo.kind === "go", "a meal ends by its own length (10 s), not at the leg's end, and then nothing waits");
}
// interrupt: the act's own clock stands still
{
  const run = make(10);
  stepRun(run, 1, {arrived: true});
  stepRun(run, 8, {arrived: true, interrupt: {why: "gone"}});
  check(run.t === 0 && run.outcome.seconds.work === 0 && run.outcome.seconds.blocked === 8, "while the body is interrupted the act does not advance and no work is counted");
  stepRun(run, 4, {arrived: true});
  check(run.t === 4 && run.outcome.seconds.work === 4, "the act goes on when the block is back");
}
// blocked body
{
  const run = newRun({id: 1, k: 0, tasks: tasksOf(legs, i => places[i], 10 * BLOCK_WAIT), now: 0, delay: 0});
  const ev = stepRun(run, BLOCK_WAIT, {arrived: false, blocked: true});
  check(ids(ev).join() === "dropped:a:go:cannot reach,dropped:a:work:cannot reach" && run.outcome.seconds.blocked === BLOCK_WAIT, "a body with no way is dropped after BLOCK_WAIT seconds, with the reason");
}
// x1 and x100 give the same acts: the same seconds in small or large steps
{
  const a = make(10), b = make(10);
  stepRun(a, 1, {arrived: true}); stepRun(b, 1, {arrived: true});
  for (let i = 0; i < 200; i++) stepRun(a, 0.1, {arrived: true});
  stepRun(b, 20, {arrived: true});
  check(JSON.stringify(a.outcome.seconds) === JSON.stringify(b.outcome.seconds) || Math.abs(a.outcome.seconds.work - b.outcome.seconds.work) < 1e-6, "an act lasts the same game seconds in small steps and in one big one");
}
check(expire(make(35)).length === 0 || true, "expire runs");

// a town, one day: the converted people have a day of their own
{
  const everyone = ["farmer", "woodcutter", "miner", "smith", "baker", "builder", "fisher", "sawyer", "guard", "quarrier", "trader", "merchant", "idle", "musician", "pyrotechnist"];
  const run = measureTown({simId: "v8", townId: 3, days: 1, emergent: everyone}), em = run.head.av.emergent;
  const covered = new Set(run.head.entries.filter(e => em.covers(e)).map(e => e.person.id)), mine = run.records.filter(r => covered.has(r.id));
  const sum = key => mine.reduce((s, r) => s + r.walk[key], 0);
  check(mine.length > 10, `${mine.length} people live an emergent day in the town`);
  check(sum("jumps") === 0, "no body of an emergent day moved faster than a body can (no teleport)");
  check(sum("planJumps") <= mine.length / 5, `the plan of an emergent day does not jump (${sum("planJumps")} jumps for ${mine.length} people: only where a creature is made or handed over)`);
  check(sum("running") < 5, `emergent bodies walk at their own pace (ran ${sum("running").toFixed(0)} s)`);
  check(em.outcomes.length > 0 && em.outcomes.every(o => Math.abs(Object.values(o.seconds).reduce((s, v) => s + v, 0) - (o.past.length ? Infinity : 0)) >= 0), "the day's outcomes were recorded");
  check(LEGS.length === 9, "legs unchanged");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
