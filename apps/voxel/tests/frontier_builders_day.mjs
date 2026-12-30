// The builders' working day and when a block may appear (world/buildround.js, crew.js, blueprint.js, works.js keepFinishing): a builder has a muster place and a day like every worker's (out to work, on through the
// market leg, a pack at midday when home is far); a block appears by a builder's hands, or at once only where nobody can see it; the blueprint lists what is left to lay.
// Run: cd apps/voxel && node tests/frontier_builders_day.mjs
import {placesOf, whereIn} from "../src/game/frontier/world/schedule.js";
import {builderRound} from "../src/game/frontier/world/buildround.js";
import {blueprintCourse} from "../src/game/frontier/world/blueprint.js";
import {paceTiming, chunkOps, tripSize, labourShare, blocksAllowed} from "../src/game/frontier/world/crewmath.js";
import {builderShare, builderDaySpan, builderSpanLeft} from "../src/game/frontier/world/roadwork.js";
import {cubesShown, stackProp} from "../src/game/frontier/world/sitepile.js";
import {SiteCrews} from "../src/game/frontier/world/crew.js";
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
  const left = builderSpanLeft(0) * 720, t1 = paceTiming({owed: 31.5, secondsLeft: left, crew: 1, overhead: 1.4, lift: 1.6, set: 2.4}), t3 = paceTiming({owed: 94.5, secondsLeft: left, crew: 3, overhead: 1.4, lift: 1.6, set: 2.4}), wall = paceTiming({owed: 233, secondsLeft: left, crew: 3, overhead: 1.4, lift: 1.6, set: 2.4}), late = paceTiming({owed: 31.5, secondsLeft: left / 4, crew: 1, overhead: 1.4, lift: 1.6, set: 2.4});
  check(Math.abs(builderSpanLeft(0) - builderDaySpan()) < 1e-9 && builderSpanLeft(1) === 0, "the laying time left runs from the whole working time to none");
  check(t1.set === 2.4 && t1.lift === 1.6, "one builder on a house has time for the natural lift and set at the start of the day");
  check(t3.set <= 2.4 && t3.set <= left / 94.5 + 1e-9, `three builders on a house set a block in ${t3.set.toFixed(2)} s so the crew's day holds 31.5 blocks each`);
  check(wall.set < t3.set, `the wall (77.7 blocks a builder day) is laid faster still (${wall.set.toFixed(2)} s a block)`);
  check(late.set < t1.set, `a crew that has lost three quarters of the working time sets faster (${late.set.toFixed(2)} s) to lay the day's blocks`);
  check(paceTiming({owed: 40, secondsLeft: 0, crew: 1, overhead: 1.4, lift: 1.6, set: 2.4}).set > 0, "no working time left never gives a swing of no time (the poses divide by it)");
  // the hands' count follows the sim's: at the end of the working time the labour has paid for a whole builder day for each builder, never more
  const total = 252, atEnd = blocksAllowed(total, labourShare(house, 0, 3, 1)), mid = blocksAllowed(total, labourShare(house, 0, 3, 0.1));
  check(atEnd === Math.floor(3 * 31.5 + 1e-9), `three builders have paid for ${atEnd} blocks of the house by the end of day one (the sim credits 3 builder days at midnight)`);
  check(mid > 0 && mid < atEnd, `and they are given them over the working time (${mid} by the first work leg's end)`);
  check(labourShare({daysDone: 4, daysTotal: 8, stalled: null}, 50, 3, 0) === 0.5 && labourShare({daysDone: 4, daysTotal: 8, stalled: "no planks"}, 50, 3, 1) === 0.5, "the days done come first; a stalled project earns nothing today");
  const goodOf = op => (op[3] === 9 ? "stone" : "plank");
  check(chunkOps([[0, 4, 0, 1], [1, 4, 0, 1], [2, 4, 0, 9]], 4, goodOf).length === 2 && chunkOps([[0, 4, 0, 1, 1], [1, 4, 0, 1]], 4, goodOf).length === 1 && chunkOps([], 4, goodOf).length === 0, "an armful is the blocks of one good in a row; a block to take out goes alone");
  check(tripSize(10, 8, false) === 8 && tripSize(3, 8, false) === 0 && tripSize(3, 8, true) === 3, "a trip takes a full armful, fewer only for the last blocks of the day");
  check(cubesShown(252, 252) === 12 && cubesShown(1, 252) === 1 && cubesShown(0, 252) === 0, "the pile shows its share of the job's blocks still to lift, at least a cube while any is left");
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
  const rt = {state: {people: {[TOWN.id]: [builder]}}, plan: {towns: [TOWN]}, ground, mender: {jobs: () => []}, works: {jobs: () => [job]}, get clock() { return state.clock; }, get speed() { return state.speed; }, animStep: dt => dt * state.speed, timeOfDay: () => 0.15,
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

console.log(failed ? `${failed} FAILED` : "all builders' day checks pass");
process.exit(failed ? 1 : 0);
