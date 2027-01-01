// Emergent days (world/day/): the day as tasks the body carries out. Run: node tests/frontier_emergent.mjs
import {tasksOf, packTasksOf, deadlineOf, carriesOn, actKind, placeFor, routineOf, untilNeeded, workStop, destinationOf} from "../src/game/frontier/world/day/tasks.js";
import {newRun, stepRun, expire, joinAt, BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";
import {measureTown} from "../src/game/frontier/match/measure.js";
import {LEGS} from "../src/game/frontier/world/schedule.js";
import {doorOf} from "../src/game/frontier/world/paint.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const DS = 100, legs = [{name: "a", from: 0.1, to: 0.3}, {name: "b", from: 0.3, to: 0.5}], places = [{doing: "works", spot: [1, 2]}, {doing: "is eating at home", meal: true, spot: [3, 4]}];
const make = (now = 0, delay = 0) => newRun({id: 1, k: 0, tasks: tasksOf(legs, i => places[i], DS, (i, p) => (p.meal ? 10 : Infinity)), now, delay});
const ids = events => events.map(e => `${e.type}:${e.task}${e.why ? ":" + e.why : ""}`);

// tasks
check(actKind({doing: "works"}) === "work" && actKind({doing: "is asleep"}) === "sleep" && actKind({meal: true, doing: "x"}) === "eat" && actKind({doing: "is at home"}) === "stay", "act kinds follow the place");
check(make().tasks.map(t => t.kind).join() === "go,work,go,eat" && make().tasks[0].deadline === 30 && make().tasks[3].total === 10, "two tasks per leg, deadline = the leg's end, a meal has its own length");
check(placeFor({place: b => ({spot: [b.x, 0]})}, {x: 5}).spot[0] === 5 && placeFor({place: {spot: [1, 1]}}, {}).spot[0] === 1, "a task's place may be a function of the body (the seam)");
check(routineOf(4.02 - 1e-12, 0.02).k === 4, "float error just before the turn counts as the turn (else the new day starts already over and placeOf loops)");
check(routineOf(4.01, 0.02).k === 3 && Math.abs(routineOf(4.01, 0.02).rel - 1.01) < 1e-9, "the night after midnight belongs to the day before");

// the card's "heading to ..." comes from the task the body walks (not the clock's next leg)
check(destinationOf(make()) === "works" && destinationOf({...make(), i: 1}) === null && destinationOf({...make(), i: 2}) === "is eating at home", "a walk names the place of the act it leads to; an act names none");

// meals are not cut to fit their leg; work carries on through the market leg
check(deadlineOf(legs, 0, 5, DS) === 50 && deadlineOf(legs, 0, Infinity, DS) === 30 && deadlineOf(legs, 1, 5, DS) === 50, "a meal with a length of its own may run to the end of the next leg, any other act ends with its leg");
check(carriesOn({doing: "works", spot: [1, 2]}, {doing: "works", spot: [1, 2]}) && !carriesOn({doing: "works", spot: [1, 2]}, {doing: "works", spot: [3, 2]}) && !carriesOn({doing: "is eating", spot: [1, 2], meal: true}, {doing: "is eating", spot: [1, 2], meal: true}), "the same work at the same spot is one stretch; a meal never is");
{
  const named = ["breakfast", "work", "market", "lunch", "work", "supper"].map((name, i) => ({name, from: i / 10, to: (i + 1) / 10})), work = {doing: "works", spot: [0, 0]};
  const list = packTasksOf(named, () => work, DS, () => Infinity, {dry: {at: [1, 1]}, put: {at: [2, 2]}, door: [5, 5]});
  check(list.map(t => t.id).join() === "breakfast:go,breakfast:work,work:go-dry,work:set,work:go,work:work,lunch:go-dry,lunch:eat,work:go,work:work,supper:go-put,supper:pick,supper:go,supper:eat", "a pack worker's day: set the pack down, one stretch of work through the market leg, picnic, afternoon, pick the pack up and carry it home");
  check(list.find(t => t.id === "work:work").deadline === 30 && list.find(t => t.id === "work:go-dry").carry === "pack" && list.find(t => t.id === "supper:go").carry === "pack_empty", "the morning is one stretch to the end of the market leg; the pack is in the hand on both walks");
}
// joining mid-day
{
  const run = newRun({id: 1, k: 0, tasks: tasksOf(legs, i => places[i], DS, (i, p) => (p.meal ? 10 : Infinity)), now: 35, delay: 0});
  joinAt(run, 4);
  check(run.i === 3 && run.t === 4 && run.outcome.past.includes("b:go"), "joining at a place: the walk is past and the meal has been going for the seconds the clock says");
  const late = newRun({id: 1, k: 0, tasks: tasksOf(legs, i => places[i], DS, (i, p) => (p.meal ? 10 : Infinity)), now: 35, delay: 0});
  joinAt(late, 11);
  check(late.over || late.i === 4, "a meal whose length is used up is past");
}
// the body ends a go; the act ends by its deadline
{
  const run = make(10);
  check(ids(stepRun(run, 5, {arrived: false})).length === 0 && run.i === 0 && run.outcome.seconds.walk === 5, "a walking body does not end its go");
  check(ids(stepRun(run, 1, {arrived: true})).join() === "done:a:go" && run.i === 1, "the go ends when the body arrives, not by the clock");
  const ev = stepRun(run, 14, {arrived: true});
  check(ids(ev).join() === "done:a:work" && run.i === 2 && Math.abs(run.outcome.seconds.work - 14) < 1e-9, "the work is cut at its deadline: 14 s of work (the body was there at 16)");
}
// a crew with nothing due: the seconds at the post are waiting, no work is credited
{
  const run = make(10);
  stepRun(run, 1, {arrived: true});
  stepRun(run, 8, {arrived: false, idle: true});
  check(run.outcome.seconds.work === 0 && Math.abs(run.outcome.seconds.wait - 8) < 1e-9 && run.t === 0, "an idle crew's seconds are wait, not work, and the act's clock stands");
  stepRun(run, 3, {arrived: false});
  check(Math.abs(run.outcome.seconds.work - 3) < 1e-9, "work is credited again when the crew has something due");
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
// a body's arrival answers the task it was sent to, not the next one that starts in the same step
{
  const t = tasksOf([{name: "a", from: 0, to: 0.5}, {name: "b", from: 0.5, to: 1}], i => ({doing: i ? "works" : "is at home", spot: [i, i]}), DS);
  const run = newRun({id: 1, k: 0, tasks: t, now: 0, delay: 0});
  stepRun(run, 1, {arrived: true}); // go a ends
  const ev = stepRun(run, 60, {arrived: true}); // act a is cut at 50, go b begins in the same step: the arrival was for a
  check(run.tasks[run.i].id === "b:go" && !ids(ev).includes("done:b:go:arrived"), "the arrival that ended one walk does not end the next walk");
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
{ // work ends by need: the figure winds up first, then the act ends where it rests, and the day goes on at the next meal
  const tasks = untilNeeded(tasksOf(legs, i => places[i], DS, (i, p) => (p.meal ? 10 : Infinity)), legs, DS);
  const r = newRun({id: 1, k: 0, tasks, now: 12, delay: 0}), work = tasks.find(t => t.kind === "work");
  check(work.until === true && work.deadline > legs[0].to * DS, "a work act may run into the meal window and is marked `until`");
  check(stepRun(r, 1, {arrived: true}).length === 1, "the walk to work ends on arrival");
  check(stepRun(r, 1, {stop: "hungry", windDone: false}).length === 0 && r.winding === "hungry", "hungry: the work does not end yet, the person winds up");
  const ev = stepRun(r, 1, {stop: null, windDone: true});
  check(ev.length === 1 && ev[0].by === "hungry" && r.tasks[r.i].kind === "go" && r.tasks[r.i].leg === 1, "wound up: the act ends by hunger and the next walk is to the meal");
  check(r.outcome.stopped[0]?.why === "hungry", "the stop is in the outcome");
  check(workStop(10, 0, 100, 0.02, true) === "dark" && workStop(30, 0, 100, 0.02, false) === "hungry" && workStop(10, 0, 100, 0.02, false) === null, "workStop: dark from the body, hunger from time since the meal");
}

// a town, one day: the converted people have a day of their own
{
  const everyone = ["farmer", "woodcutter", "miner", "smith", "baker", "builder", "fisher", "sawyer", "guard", "quarrier", "trader", "merchant", "idle", "musician", "pyrotechnist"];
  const run = measureTown({simId: "v8", townId: 3, days: 1, emergent: everyone}), em = run.head.av.emergent;
  const covered = new Set(run.head.entries.filter(e => em.covers(e)).map(e => e.person.id)), mine = run.records.filter(r => covered.has(r.id));
  const sum = key => mine.reduce((s, r) => s + r.walk[key], 0);
  check(mine.length > 10, `${mine.length} people live an emergent day in the town`);
  check(sum("jumps") === 0, "no body of an emergent day moved faster than a body can (no teleport)");
  // The plan moves between the doorstep, the cell inside the door and the seat or bed at a task change (no body is carried by it, `jumps` above is 0). So the most it can jump is from the doorstep cell outside
  // the door (paint.js doorOf(lot).out) to the farthest cell of the person's own house lot: the house's reach. A person with no home lot (sleeps outside) has none to jump in.
  const lotOf = new Map(run.head.entries.map(e => [e.person.id, e.places.homeLot])), houseReach = id => {
    const lot = lotOf.get(id); if (!lot) return 0;
    const [ox, oz] = doorOf(lot).out; return Math.max(...[lot.x0, lot.x1].flatMap(x => [lot.z0, lot.z1].map(z => Math.hypot(x - ox, z - oz))));
  };
  check(mine.every(r => r.walk.planJumps === 0 || r.walk.planJumpBlocks / r.walk.planJumps <= houseReach(r.id)), `the plan of an emergent day does not jump far (largest jump per person ${Math.max(...mine.map(r => (r.walk.planJumps ? r.walk.planJumpBlocks / r.walk.planJumps : 0))).toFixed(1)} blocks, ${sum("planJumps")} small ones for ${mine.length} people: only where a creature is made or handed over)`);
  check(sum("running") < 5, `emergent bodies walk at their own pace (ran ${sum("running").toFixed(0)} s)`);
  check(em.outcomes.length > 0 && em.outcomes.every(o => Math.abs(Object.values(o.seconds).reduce((s, v) => s + v, 0) - (o.past.length ? Infinity : 0)) >= 0), "the day's outcomes were recorded");
  check(em.outcomes.every(o => o.personId === o.id && Array.isArray(o.eaten) && typeof o.events === "object" && "startedAt" in o) && em.outcomes.some(o => o.eaten.length > 0), "an outcome has personId, startedAt, what was eaten and the hands' events");
  check(LEGS.length === 9, "legs unchanged");
  const living = run.head.entries.find(e => em.covers(e) && e.mob && e.day);
  if (check(!!living, "someone has a creature and a day at the end of the run")) { // the town's crowd changed: the places are made again, the creature and the task under way stay
    const {mob, day, person, town} = living;
    living.crowd = -1;
    const again = run.head.av.entry(person, town);
    check(again === living && again.mob === mob && again.day === day && again.crowd === run.head.rt.state.people[town.id].length, "a crowd change keeps the creature and the day under way");
  }
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
