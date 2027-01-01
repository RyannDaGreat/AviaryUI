// Edge bodies (edge1, theory35 T35-6): the loaded land is the radius of the near.
// E1 edgeFor / isHeld / rangeOf (pure).
// E2 a leg to an unloaded place: the body is sent to the last loaded cell and handed over there (a hand-over record, a town log line, the body dropped); never a wait or a "gave up".
// E3 a leg begun with a body keeps it when the viewer moves far away mid-leg (select: no HIDE_RADIUS), and a far person is given a body wherever his place is loaded (no SHOW_RADIUS).
// E4 goods and coin are equal before and after a hand-over (a body carrying 3 logs and 5 coin): the hand-over sends no book command and touches neither pack nor purse.
// E5 a person handed over at the edge is not given a body again inside that leg; a person whose far leg walks onto loaded land appears there (on the route), not at his destination.
// Every check runs with the switch off too (globalThis.__frontierEdgeBodies = 0): the behaviour ones must then FAIL (today's wait / drop at HIDE_RADIUS).
// Run: node tests/frontier_edgebodies.mjs   Exit code 1 on a failure.
import {edgeFor, isHeld, holdOf, rangeOf} from "../src/game/frontier/world/edgebodies.js";
import {EmergentDays} from "../src/game/frontier/world/day/emergent.js";
import {Avatars, HIDE_RADIUS, SHOW_RADIUS} from "../src/game/frontier/world/life.js";
import {newRun, currentOf} from "../src/game/frontier/world/day/run.js";
import {classOf} from "../src/game/frontier/world/ages.js";
import {tasksOf} from "../src/game/frontier/world/day/tasks.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const ON = process.argv[2] !== "off"; // "off": the same checks on today's behaviour (they must fail where they are about the switch)
const UNLOADED = -1, LOADED_TO = 60, DEST_X = 150, DS = 100, GROUND = 40;
const getBlock = (x, y, z) => (x > LOADED_TO ? UNLOADED : 0);

// E1
check(edgeFor(getBlock, {x: 0.5, z: 0.5}, {x: DEST_X + 0.5, z: 0.5}, GROUND)?.x === LOADED_TO + 0.5, "E1 the edge is the last loaded cell on the line to an unloaded place");
check(edgeFor(getBlock, {x: 0.5, z: 0.5}, {x: 30.5, z: 0.5}, GROUND) === null, "E1 a loaded place has no edge");
check(edgeFor(getBlock, {x: LOADED_TO + 0.5, z: 0.5}, {x: DEST_X + 0.5, z: 0.5}, GROUND)?.x === LOADED_TO + 0.5, "E1 a body on the edge stays on it");
check(isHeld(holdOf(3, 2), 3, 2) && !isHeld(holdOf(3, 2), 3, 3) && !isHeld(holdOf(3, 2), 4, 2) && !isHeld(undefined, 3, 2), "E1 a hold lasts for its leg of its day");
check(rangeOf(true, 90) === Infinity && rangeOf(false, 90) === 90, "E1 the switch decides the range");

// E2: a day whose first task walks to the place at DEST_X
const legs = [{name: "work", from: 0.1, to: 0.3}], place = {doing: "works", spot: [DEST_X + 0.5, 0.5]};
const makeDay = () => {
  const av = {edgeBodies: ON, bodies: {lightAt: () => null, speedAt: () => 1}, g: {world: {getBlock}, ages: {daySeconds: DS}}, drops: [], drop(e) { this.drops.push(e.person.id); e.mob = null; },
    rt: {events: [], state: {snap: {day: 0}}, clock: 0, timeOfDay: () => 0.2, packsOn: false, actors: null, work: null}, canEnter: () => false};
  const days = new EmergentDays(av);
  days.poseOf = () => ({x: place.spot[0], z: place.spot[1], dx: 0, dz: 1, moving: false, hidden: false, doing: "works", lift: 0});
  days.judgeEvening = () => {}; days.homeWalkSeconds = () => 0;
  const e = {person: {id: 7, name: "Ada", age: 30, job: "miner"}, town: {id: 0}, mob: {body: {x: 10.5, y: GROUND, z: 0.5}}, bar: null, places: {}};
  e.day = newRun({id: 7, k: 0, tasks: tasksOf(legs, () => place, DS, () => Infinity), now: 10, delay: 0});
  return {av, days, e};
};
{
  const {av, days, e} = makeDay(), w = days.placeOf(e);
  const toEdge = ON ? w.edge === true && w.x === LOADED_TO + 0.5 : false;
  check(toEdge, "E2 the leg to an unloaded place is sent to the edge cell (" + (w ? w.x : "?") + ")");
  const there = {x: LOADED_TO + 0.5, y: GROUND, z: 0.5, arrived: true, moving: false, blocked: false, gap: 0, dx: 0, dz: 1};
  e.mob.body.x = there.x;
  days.after(e, w, there, 1);
  check(av.drops.length === 1 && days.handedOver.length === 1 && days.handedOver[0].at[0] === there.x, "E2 arriving at the edge hands the person over: the body is dropped, one hand-over record");
  check(av.rt.events.some(ev => ev.kind === "handover") && !av.rt.events.some(ev => ev.kind === "stuck"), "E2 the town log has a hand-over line and no 'gave up' line");
  check(e.edgeHold && e.edgeHold.leg === days.clockLegOf(e).leg, "E2 the hold is set for the clock's leg (unload1: it was the task's leg index, which the clock's leg does not follow)");
}

// E4: books. A body with 3 logs and 5 coin in its actor, and a desk that records every command.
{
  const {av, days, e} = makeDay(), pack = {logs: 3, coin: 5}, before = JSON.stringify(pack), commands = [];
  av.rt.packs = {sendBooked: c => commands.push(c), send: c => commands.push(c)}; av.rt.actors = {byPerson: new Map([[7, pack]]), holdsLight: () => false};
  const w = days.placeOf(e);
  days.after(e, w, {x: LOADED_TO + 0.5, y: GROUND, z: 0.5, arrived: true, moving: false, blocked: false, gap: 0, dx: 0, dz: 1}, 1);
  check(av.drops.length === 1 && JSON.stringify(pack) === before && commands.length === 0 && av.rt.actors.byPerson.get(7) === pack, "E4 3 logs and 5 coin are the same after the hand-over, no book command sent");
}

// E6 (unload1): the hold is made in the CLOCK's leg and read in it. His run lags the clock (the task's leg index is not the clock's): a hold made with the task's leg never matched, he was given a body again at once and handed over again (1014 hand-overs for 23 people in the rig).
{
  const {av, days, e} = makeDay();
  days.ownDays = () => 0; // routineOf(0, ...): routine day 0
  av.rt.timeOfDay = () => 0.95; // the clock is in a much later leg than the run's task (task.leg 0)
  days.after(e, days.placeOf(e), {x: LOADED_TO + 0.5, y: GROUND, z: 0.5, arrived: true, moving: false, blocked: false, gap: 0, dx: 0, dz: 1}, 1);
  check(ON && days.heldNow(e) === true, "E6 held right after the hand-over, though the run's task leg is not the clock's leg");
  av.rt.timeOfDay = () => 0.3; // the clock moves into another leg
  check(days.heldNow(e) === false && e.edgeHold === null, "E6 the hold ends with the clock's leg");
}

// E3 / E5: life.js select on stubs
const person = {id: 7, name: "Ada", age: 30, job: "miner"}, town = {id: 0, cx: 0, cz: 0, reach: 100};
const selection = ({viewer, where, mob, loaded, held = false}) => {
  const av = Object.create(Avatars.prototype), e = {person, town, mob, indoors: false, cls: classOf(person.age).name}, log = {drops: 0, shows: 0};
  Object.assign(av, {edgeBodies: ON, pass: 0, entries: new Map(), kept: new Map(), rt: {timeOfDay: () => 0.2, plan: {towns: [town]}, state: {people: {0: [person]}}, wayfarers: {hides: () => false}, roadcrews: {hides: () => false}, sitecrews: {hides: () => false}},
    g: {player: {body: {x: viewer, z: 0}}}, entry: () => e, placeAt: () => where, evening: {sync: () => {}}, bodies: {loaded: x => loaded(x)}, standY: () => GROUND, canEnter: () => false, release: () => {},
    emergent: {heldNow: () => held}, drop() { log.drops++; }, show() { log.shows++; }});
  av.select();
  return log;
};
const loadedAround = x => x <= LOADED_TO;
{
  const body = {x: 20.5, y: GROUND, z: 0.5}, far = HIDE_RADIUS + 50;
  const moved = selection({viewer: -far, where: {x: 20.5, z: 0.5, hidden: false}, mob: {body}, loaded: loadedAround});
  check(ON ? moved.drops === 0 : moved.drops === 1, "E3 a body in a leg stays when the viewer has moved " + far + " blocks away (switch off: dropped past HIDE_RADIUS)");
  const farShow = selection({viewer: -(SHOW_RADIUS + 50), where: {x: 40.5, z: 0.5, hidden: false}, mob: null, loaded: loadedAround});
  check(ON ? farShow.shows === 1 : farShow.shows === 0, "E3 a person whose place is loaded gets a body past SHOW_RADIUS (switch off: not)");
  const unloadedPlace = selection({viewer: 0, where: {x: DEST_X + 0.5, z: 0.5, hidden: false}, mob: null, loaded: loadedAround});
  check(unloadedPlace.shows === 0, "E3 no body on a place whose land is not loaded");
  const heldOne = selection({viewer: 0, where: {x: 40.5, z: 0.5, hidden: false}, mob: null, loaded: loadedAround, held: true});
  check(heldOne.shows === 0, "E5 a person handed over inside this leg is not given a body again");
  const comesIn = selection({viewer: 0, where: {x: LOADED_TO - 0.5, z: 0.5, hidden: false}, mob: null, loaded: loadedAround});
  check(comesIn.shows === 1, "E5 a person whose far walk is on the route at the loaded edge appears there (the clock's place, not his destination)");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
