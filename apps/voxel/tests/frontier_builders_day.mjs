// The builders' working day and when a block may appear (world/buildround.js, crew.js, blueprint.js, works.js keepFinishing): a builder has a muster place and a day like every worker's (out to work, on through the
// market leg, a pack at midday when home is far); a block appears by a builder's hands, or at once only where nobody can see it; the blueprint lists what is left to lay.
// Run: cd apps/voxel && node tests/frontier_builders_day.mjs
import {placesOf, whereIn} from "../src/game/frontier/world/schedule.js";
import {builderRound} from "../src/game/frontier/world/buildround.js";
import {blueprintCourse} from "../src/game/frontier/world/blueprint.js";
import {chunkOps, tripSize, labourShare, blocksAllowed, retimeWalks} from "../src/game/frontier/world/crewmath.js";
import {builderShare, builderDaySpan, builderSpanLeft} from "../src/game/frontier/world/roadwork.js";
import {stackProp} from "../src/game/frontier/world/sitepile.js";
import {SiteCrews, contactTimes, poseTime} from "../src/game/frontier/world/crew.js";
import {makeGround, levelLots, idOf, standLevel} from "../src/game/frontier/world/paint.js";
import {townOpen} from "../src/game/frontier/world/schedule.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {LAND_DATA} from "../src/game/frontier/world/land/data.js";
import {createLand} from "../src/game/frontier/world/land/land.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// ---------- the blueprint outlines the course being laid ----------
{
  const ops = [[0, 5, 0, 1], [1, 5, 0, 1], [0, 6, 0, 1], [3, 4, 3, 1, 1]];
  check(blueprintCourse(ops).map(o => o.join()).join("|") === "0,5,0,1|1,5,0,1|3,4,3,1,1", "the blueprint outlines the lowest course to set and every block to take out, not the courses above");
  check(blueprintCourse([]).length === 0, "an empty job has no outline");
}

// ---------- the sim's pace in hands ----------
{
  const house = {daysDone: 0, daysTotal: 8, stalled: null};
  check(builderShare(0) === 0 && Math.abs(builderShare(1) - 1) < 1e-9 && builderShare(0.1) > builderShare(0.05), "the builder's day of laying runs from 0 to 1");
  check(Math.abs(builderSpanLeft(0) - builderDaySpan()) < 1e-9 && builderSpanLeft(1) === 0, "the laying time left runs from the whole working time to none");
  check(retimeWalks({segs: [{kind: "walk", seconds: 10}, {kind: "act", seconds: 2}], preCount: 2}, w => w.seconds / 2).preSeconds === 7, "a trip's walks take the seconds the body's own route gives, its acts keep the verbs' times");
  check(poseTime(0.125, 0.25, 1.5) === 0.75 && poseTime(0.5, 0.5, 1.5) === 1.5, "a pose is played over the verb's own time, its contact at the verb's end");
  // the hands' count follows the sim's: at the end of the working time the labour has paid for a whole builder day for each builder, never more
  const total = 252, atEnd = blocksAllowed(total, labourShare(house, 0, 3, 1)), mid = blocksAllowed(total, labourShare(house, 0, 3, 0.1));
  check(atEnd === Math.floor(3 * 31.5 + 1e-9), `three builders have paid for ${atEnd} blocks of the house by the end of day one (the sim credits 3 builder days at midnight)`);
  check(mid > 0 && mid < atEnd, `and they are given them over the working time (${mid} by the first work leg's end)`);
  check(labourShare({daysDone: 4, daysTotal: 8, stalled: null}, 50, 3, 0) === 0.5 && labourShare({daysDone: 4, daysTotal: 8, stalled: "no planks"}, 50, 3, 1) === 0.5, "the days done come first; a stalled project earns nothing today");
  const goodOf = op => (op[3] === 9 ? "stone" : "plank");
  check(chunkOps([[0, 4, 0, 1], [1, 4, 0, 1], [2, 4, 0, 9]], 4, goodOf).length === 2 && chunkOps([[0, 4, 0, 1, 1], [1, 4, 0, 1]], 4, goodOf).length === 1 && chunkOps([], 4, goodOf).length === 0, "an armful is the blocks of one good in a row; a block to take out goes alone");
  check(tripSize(10, 8) === 8 && tripSize(3, 64) === 3 && tripSize(-1, 64) === 0, "a trip takes what the labour has paid for, as many as the pack holds (it does not wait for a full pack)");
  check(stackProp(Array(20).fill("#aa8855")) === stackProp(Array(8).fill("#aa8855")), "the picture of an armful shows eight cubes however many blocks the pack holds");
  check(stackProp(["#aa8855", "#aa8855"]) === "stack_#aa8855_#aa8855", "an armful has its own prop");
}

// ---------- a builder's day: the muster place, the market leg, the pack's workplace ----------
const plan = structuredClone(LAND_PLANS.v7), land = createLand({rivers: LAND_DATA.rivers, towns: plan.towns, pads: true}), ground = makeGround(plan, land);
levelLots(plan, ground);
const TOWN = plan.towns.find(t => t.lots.some(l => l.kind.startsWith("venue:")) && t.lots.filter(l => l.kind === "house").length > 3);
const builder = {id: 7, job: "builder", age: 30}, smith = {id: 8, job: "idle", age: 30}, people = [builder, smith];
const site = {stand: [TOWN.cx - 3.5, TOWN.cz - 4.5], face: [TOWN.cx - 8.5, TOWN.cz - 8.5]};
{
  const idle = placesOf(TOWN, builder, people, new Map(), {build: () => null}), busy = placesOf(TOWN, builder, people, new Map(), {build: () => site});
  check(!idle.workRound && !idle.workLot, "a builder with no work to do has no round (they stay at home as before)");
  check(!!busy.workRound && busy.workRound.morning.loop[0].at === site.stand, "a builder with work has a round at the muster place");
  check(busy.workLot?.kind.startsWith("venue:"), "the workplace of a builder's pack is the hall");
  const work = whereIn(busy, "work", false), market = whereIn(busy, "market", false);
  check(work.doing === "works" && work.round, "a builder with work is at their round in the working leg");
  check(market.doing === "works" && market.round, "and carries on through the market leg (no trip home between)");
  check(!placesOf(TOWN, smith, people, new Map(), {build: () => site}).workRound, "nobody else gets a builder's round");
  check(builderRound(site).afternoon.loop[0].at === site.stand, "the afternoon round is at the same place");
}

// ---------- when a block may appear ----------
{
  const goods = Object.keys(TOWN.stock), open = townOpen(TOWN, goods, () => false), level = (x, z) => standLevel(TOWN, ground, x, z);
  const planks = idOf("oak_planks"), op = [TOWN.cx + 20, level(TOWN.cx + 20, TOWN.cz + 20) + 1, TOWN.cz + 20, planks];
  const state = {laid: 0, put: [], player: {x: 0, z: 0}, clock: 0.2, speed: 1, atPost: false};
  const job = {kind: "build", ordered: true, key: "lot:x#1", townId: TOWN.id, dead: () => false, remaining: () => (state.laid ? [] : [op]), placed: () => state.laid, put: o => { state.put.push(o); state.laid++; }, canPut: () => true, indexOf: () => 0, stalled: () => null, share: () => 1, tick: () => {}, words: () => ""};
  const rt = {builderRealm: {containers: new Map()}, live: {fill() {}}, state: {people: {[TOWN.id]: [builder]}}, plan: {towns: [TOWN]}, ground, mender: {jobs: () => []}, works: {jobs: () => [job]}, roadcrews: {crewIds: () => new Set()}, get clock() { return state.clock; }, get speed() { return state.speed; }, animStep: dt => dt * state.speed, timeOfDay: () => 0.15,
    avatars: {openOf: () => open, entry: () => ({places: {workRound: builderRound(site)}}), placeAt: () => (state.atPost ? {round: true, moving: false, x: site.stand[0], z: site.stand[1]} : {round: false, moving: false, x: 0, z: 0})},
    g: {player: {body: state.player}, world: {viewDistance: 6, getBlock: (x, y, z) => (y <= level(x, z) ? 1 : 0)}, renderer: {scene: {add() {}, remove() {}}}, ages: {daySeconds: 720}}};
  const crews = new SiteCrews(rt), run = (dt = 0.05) => { crews.update(dt); };
  const reset = () => { state.laid = 0; state.put.length = 0; crews.lastClock = undefined; crews.jobsT = 0; };
  const view = (6 + 1) * 16; // viewRadius of 6 columns
  state.player.x = op[0] + 5; state.player.z = op[2] + 5; reset(); run();
  check(state.laid === 0, "in view with no builder at the post, nothing is laid (the work waits for the builders)");
  check(crews.notShown.get(job.key) === "no builder is at the post now", `and the reason is kept (${crews.notShown.get(job.key)})`);
  state.player.x = op[0] + view + 40; reset(); run();
  check(state.laid === 1, "out of sight (beyond the drawn world), what the sim paid is laid at once");
  state.player.x = op[0] + 5; reset(); run(); state.clock += 1; run();
  check(state.laid === 0, "after a jump in time (a day in one look) nothing is laid in view: hands only");
  state.player.x = op[0] + 5; reset(); state.speed = 100; run();
  for (let i = 0; i < 20; i++) { state.clock += 0.05 * state.speed / 720; run(); } // x100: every frame is five sim seconds, and that is time going by, not a jump
  check(state.laid === 0, "running at x100 lays nothing in view either");
  state.speed = 1;
  state.player.x = op[0] + view - 5; reset(); run();
  check(state.laid === 0, "just inside the drawn world nothing is laid");
}

{ // a set shortened to one frame (a crew far behind its day's pay): its contact is not skipped by a frame as long as the set (the browser's builders stood still with 20 blocks in hand while every contact but the last was skipped)
  const FRAME = 1 / 60, SETS = 20, segs = [{kind: "act", seconds: 1.6, step: {role: "fetch"}}];
  for (let k = 0; k < SETS; k++) segs.push({kind: "act", seconds: FRAME, step: {role: "set", k}});
  const times = contactTimes({segs, preCount: segs.length});
  let t = 0, taken = 0, frames = 0;
  while (t < 1.6 + SETS * FRAME + 1 && frames < 10000) { t += FRAME; frames++; while (taken < times.length && times[taken].t <= t) taken++; }
  check(times.length === SETS + 1 && taken === SETS + 1, `every contact of a trip is taken when the clock moves a frame at a time (${taken} of ${SETS + 1})`);
  check(times.every((c, i) => i === 0 || c.t > times[i - 1].t), "the contacts are in time order");
}

console.log(failed ? `${failed} FAILED` : "all builders' day checks pass");
process.exit(failed ? 1 : 0);
