// One villager's fault must stay his. Before, a throwing PitErrands.begin (a miner whose lot has no crate: "nothing at X,41,Z is not a container") ended ActorWork.update every frame
// before the errand loop, so no errand of any villager advanced. Now: the owners' tick loops (pits, trades, hunts) and the errand loop guard each villager; the fault is counted, reported once
// per villager and cause, goes in the town log and on his card, and he is tried again after FAULT_RETRY_SECONDS.
// Run: node tests/frontier_faultiso.mjs
import {ActorWork, FAULT_RETRY_SECONDS} from "../src/game/frontier/world/actorwork.js";
import {PitErrands} from "../src/game/frontier/world/pitdig.js";
import {TradeErrands} from "../src/game/frontier/world/tradeerrands.js";
import {HuntErrands} from "../src/game/frontier/world/huntrun.js";

const TICK_DT = 0.5; // game seconds one tick is given (the trades owner's tick(dt) throws without them; the frame's step is ACTOR_STEP, actorwork.js)
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const entry = (id, job) => ({person: {id, name: `P${id}`, job}, town: {id: 0}, mob: {}, goTo: {}, places: {}});

/** A work object with the real guard/fault/update of ActorWork and a fake runtime (no world): just what the owners' tick loops and update read. */
function fakeWork(entries) {
  const work = Object.create(ActorWork.prototype), shown = [];
  Object.assign(work, {rt: {g: {world: {}}, clock: 100, events: [], state: {snap: {day: 3}}, hud: {systemFailed: (n, e) => shown.push(n + ": " + e.message)}, timeOfDay: () => 0.3, avatars: {entries: new Map(entries.map(e => [e.person.id, e]))}},
    faults: new Set(), faultCount: 0, errands: new Set(), spares: new Map(), frameNo: 0, dt: 0, enabled: true, realm: {}, mends: {update() {}}, startNext() {}, converted: () => true});
  return {work, shown};
}

const origError = console.error, told = []; console.error = (...a) => told.push(a.join(" ")); // reportLoudly also throws from a timer: swallowed below, counted in `timers`
const origSetTimeout = globalThis.setTimeout, timers = []; globalThis.setTimeout = fn => { timers.push(fn); };

for (const [name, Owner, job, extra] of [["pits", PitErrands, "miner", {}], ["trades", TradeErrands, "woodcutter", {}], ["hunts", HuntErrands, "hunter", {}]]) {
  const entries = [entry(1, job), entry(2, job)], {work, shown} = fakeWork(entries), began = [];
  const owner = new Owner(work);
  owner.mayBegin = () => true; owner.follow = () => {}; owner.mindTick = () => {}; owner.keepDeerOutOfTowns = () => {}; owner.dayNow = () => 0;
  owner.begin = (e, s) => { if (e.person.id === 1) throw new Error("nothing at 1,41,2 is not a container"); began.push(e.person.id); };
  owner.tick(TICK_DT);
  check(began.join() === "2", `${name}: the second villager is still given his errand after the first one's begin threw (began: ${began})`);
  check(work.faultCount === 1 && shown.length === 1 && shown[0].includes(`P1`), `${name}: one fault, shown once by name (${shown})`);
  check(work.rt.events.length === 1 && work.rt.events[0].actors[0] === 1, `${name}: the town log says it`);
  check(entries[0].goTo.doing.startsWith("cannot work"), `${name}: his card says why (${entries[0].goTo.doing})`);
  owner.tick(TICK_DT); owner.tick(TICK_DT);
  check(work.faultCount === 1 && shown.length === 1 && began.length === 3, `${name}: not tried again before ${FAULT_RETRY_SECONDS} s (faults ${work.faultCount}, second villager began ${began.length} times)`);
  work.rt.clock += FAULT_RETRY_SECONDS + 1; owner.tick(TICK_DT);
  check(work.faultCount === 2 && shown.length === 1, `${name}: tried again after the wait (faults ${work.faultCount}), the same cause is not shown twice`);
}

{ // the errand loop: one errand that throws ends alone, with the reason in `failed`; the other advances
  const {work} = fakeWork([]), mk = (id, boom) => ({actor: {job: {}}, entry: entry(id, "farmer"), failed: null, steps: [], get over() { return this.failed !== null; }, updates: 0, update() { if (boom) throw new Error("boom"); this.updates++; }});
  const bad = mk(1, true), good = mk(2, false); work.errands.add(bad); work.errands.add(good);
  work.update(0.5);
  check(good.updates === 1, "errands: the good errand advanced although the first one threw");
  check(bad.failed?.why.includes("boom") && !work.errands.has(bad), "errands: the faulty errand is failed with the reason");
  check(work.faultCount === 1, "errands: counted once");
}

console.error = origError; globalThis.setTimeout = origSetTimeout;
check(timers.length >= 4, `every cause was thrown again from a timer for the page's error handler (${timers.length} timers)`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
