// A run that throws in a loop of ActorWork.update that had no guard (mends, the baker's firings and lightings, the unfed desks) must end ALONE. Before, one throwing mend run ended update() for every villager, every
// frame, and (these loops run before startNext) the trade, pit and hunt errands of the others were never started. This isolates a fault; it does not fix the fault.
// Run: node tests/frontier_guardeach.mjs   (fails on the old code: update() throws and nobody else is given an errand)
import {ActorWork, FAULT_RETRY_SECONDS} from "../src/game/frontier/world/actorwork.js";
import {MendErrands} from "../src/game/frontier/world/mendrun.js";
import {BakeDesk} from "../src/game/frontier/world/homebake.js";
import {TradeErrands} from "../src/game/frontier/world/tradeerrands.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const entry = (id, job) => ({person: {id, name: `P${id}`, job}, town: {id: 0}, mob: {body: {}}, goTo: {}, places: {}, day: {tasks: [{duty: "bake"}], i: 0}});
const boomRun = (e, why) => ({e, s: {}, errand: {over: false, update() { throw new Error(why); }, walker: {released: false, release() { this.released = true; }}, actor: {job: {}}}});

const origError = console.error; console.error = () => {}; // reportLoudly prints; the checks below read what was shown
const origSetTimeout = globalThis.setTimeout; globalThis.setTimeout = () => {}; // and throws again from a timer for the page's error handler

/** A work object with the real update/guard/guardEach of ActorWork, real mends, real trades owner, and a fake runtime (no world). */
function fakeWork(entries) {
  const work = Object.create(ActorWork.prototype), shown = [];
  Object.assign(work, {rt: {g: {world: {}}, clock: 100, events: [], state: {snap: {day: 3}}, mender: {structs: new Map()}, hud: {systemFailed: (n, e) => shown.push(n + ": " + e.message)}, timeOfDay: () => 0.3,
    avatars: {entries: new Map(entries.map(e => [e.person.id, e])), notes: new Map(), placeAt: () => ({}), alarmOf: () => false}}, faults: new Set(), faultCount: 0, retryAt: new Map(), errands: new Set(), spares: new Map(), frameNo: 0, dt: 0, enabled: true, realm: {},
    converted: () => true, hunts: {tick() {}}, pits: {tick() {}}});
  work.rt.actors = work; work.mends = new MendErrands(work);
  const trades = work.trades = new TradeErrands(work), began = [];
  trades.mayBegin = () => true; trades.follow = () => {}; trades.mindTick = () => {}; trades.dayNow = () => 0;
  trades.begin = e => { began.push(e.person.id); };
  return {work, shown, began};
}

{ // a mend run that throws: the trader of another villager still gets his errand in the same frame
  const mender = entry(1, "farmer"), trader = entry(2, "woodcutter"), {work, shown, began} = fakeWork([mender, trader]);
  const run = boomRun(mender, "the crate is not there"); work.mends.running.set(1, run);
  let threw = null; try { work.update(0.5); } catch (error) { threw = error; }
  check(threw === null, `update() did not throw (${threw?.message})`);
  check(began.includes(2), `the trade errand of the other villager began in the same frame (began: ${began})`);
  check(shown.length === 1 && shown[0].includes("P1") && shown[0].includes("the crate is not there"), `the red line names the person and the cause (${shown})`);
  check(work.rt.events.length === 1 && work.rt.events[0].actors[0] === 1 && work.rt.events[0].text.includes("P1") && work.rt.events[0].text.includes("the crate is not there"), `the town log names the person and the cause (${work.rt.events.map(e => e.text)})`);
  check(mender.goTo.doing === "cannot work: the crate is not there", `his card says why (${mender.goTo.doing})`);
  check(!work.mends.running.has(1) && run.errand.walker.released && run.errand.actor.job === null, "his run left the map, his walk is released and his actor is free");
  check(work.cooling(1) && !work.cooling(2), "he waits; the other villager does not");
  work.mends.running.set(1, boomRun(mender, "the crate is not there")); work.update(0.5);
  check(work.rt.events.length === 1 && shown.length === 1 && work.faultCount === 2, `the same cause is booked once (events ${work.rt.events.length}, shown ${shown.length}, faults ${work.faultCount})`);
  check(!work.mends.free(mender) && work.mends.busyWhy(mender) === "is cooling off after a fault", `the mend does not give him a new run while he waits (${work.mends.busyWhy(mender)})`);
  work.rt.clock += FAULT_RETRY_SECONDS + 1;
  check(!work.cooling(1), `he is tried again after FAULT_RETRY_SECONDS (${FAULT_RETRY_SECONDS} s)`);
}

{ // a baker's firing that throws: it ends alone, his claim on the oven is given up, the trade errand of the other goes on
  const baker = entry(1, "baker"), trader = entry(2, "woodcutter"), {work, shown, began} = fakeWork([baker, trader]);
  const bakes = work.rt.bakes = new BakeDesk(work.rt), run = {...boomRun(baker, "no wood"), baked: {n: 0}};
  bakes.firings.set(1, run); bakes.claims.set("5,40,5", 1);
  let threw = null; try { work.update(0.5); } catch (error) { threw = error; }
  check(threw === null && began.includes(2), `firing: update() went on and the other villager began (${threw?.message}; began ${began})`);
  check(!bakes.firings.has(1) && !bakes.claims.has("5,40,5"), "firing: the run left the map and the oven claim is given up");
  check(shown.length === 1 && shown[0].includes("P1") && baker.goTo.doing === "cannot work: no wood", `firing: named on the red line and the card (${shown}; ${baker.goTo.doing})`);
}

console.error = origError; globalThis.setTimeout = origSetTimeout;
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
