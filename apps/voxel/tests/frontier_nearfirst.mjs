// BOOT RACE: on a near world the runtime's near marks (rt.nearMarks) must exist before the first avatar step, or a baker's step throws "rt.nearMarks is undefined" (bakerwork.js worksBread; the page makes the marks in syncNear, which used to run after the avatars and only after NEAR_MARK_SECONDS).
// Checks on the real FrontierRuntime.update with stub systems: the avatars step sees the marks on the first frame the state is open; no state: no marks (nothing to mark); a world without `near`: none; the marks are one object across frames; a baker's worksBread does not throw in the avatars step.
// Run: node tests/frontier_nearfirst.mjs   Exit code 1 on a failure.
import {FrontierRuntime} from "../src/game/frontier/world/runtime.js";
import {worksBread} from "../src/game/frontier/world/bakerwork.js";

let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${name} ${detail}`); };

/** Query. A stand-in for any system of the runtime: every property is another stand-in, a call gives []. */
const stub = () => new Proxy(function () {}, {get: (_, key) => key === Symbol.iterator ? undefined : stub(), apply: () => []});

/** Command. A runtime that has the real update and the real syncNear; every other system is a stub. `seen` records, for each avatars step, what the baker's guard would see. @example makeRt({near: true, open: true}) */
function makeRt({near, open}) {
  const seen = [], rt = Object.create(FrontierRuntime.prototype);
  Object.assign(rt, {
    ready: true, clock: 0, asked: 0, speed: 1, nearT: 0, failedSystems: new Set(), demo: {near}, state: open ? {snap: {day: 0}} : null, sim: {busy: true}, // sim.busy: the sync itself never starts in this test, only the order is looked at
    g: {weather: {forced: null, running: false, active: false}, ages: {daySeconds: 100}}, hud: {systemFailed() {}, update() {}},
    tickTimers() {}, timeOfDay: () => 0, updateMeetHint() {}, updateStallSigns() {}, noticeMends() {}, lines: () => ({}), godList: () => [], stepSim() {},
  });
  for (const name of ["scenes", "births", "honours", "racks", "actors", "fishLife", "goodsShow", "work", "bandits", "raids", "wayfarers", "roadcrews", "chat", "live", "fieldwork", "stalls", "bakers", "bakes", "shop", "sitecrews", "panel", "story", "rig"]) rt[name] = stub();
  rt.avatars = {update: () => seen.push(rt.nearMarks === undefined ? "no marks" : worksBread({person: {id: 1, job: "baker"}}, rt.nearMarks) ? "marked" : "marks, nobody near")};
  return {rt, seen};
}

{
  const {rt, seen} = makeRt({near: true, open: true});
  rt.update(0.016);
  check("near world, state open: the first avatars step sees the marks (the baker's guard does not throw)", seen[0] === "marks, nobody near", seen[0]);
  const first = rt.nearMarks; rt.update(0.016);
  check("the marks are one object across frames, still nobody near (no sync ran: nobody was marked)", rt.nearMarks === first && seen[1] === "marks, nobody near", seen[1]);
}
{
  const {rt, seen} = makeRt({near: true, open: false});
  rt.update(0.016);
  check("no state yet: nothing is made (there is nobody to mark)", rt.nearMarks === undefined && seen[0] === "no marks");
}
{
  const {rt, seen} = makeRt({near: false, open: true});
  rt.update(0.016);
  check("a world without near: no marks are made", rt.nearMarks === undefined && seen[0] === "no marks");
}
console.log(failures ? `FAIL: ${failures} checks` : "PASS");
process.exit(failures ? 1 : 0);
