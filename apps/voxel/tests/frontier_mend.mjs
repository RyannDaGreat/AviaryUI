// Noticing and mending of damage (world/mend.js, sight.js, crew.js pure parts, wallmodel.js): only forced removals are holes, the sight test, the pure repair arithmetic, the witness-then-tell
// flow of the Mender against a fake runtime, and an untouched world (sim and Mender) that reports zero damage over a simulated year. Run: node tests/frontier_mend.mjs
import {Mender, pairBuildings, mendPercent, blockChanged, repairOrder, cellKey} from "../src/game/frontier/world/mend.js";
import {canSee, lineClear, firstWitness, SIGHT_RANGE, GUARD_FACTOR} from "../src/game/frontier/world/sight.js";
import {goodForName, labourShare, blocksAllowed, standNear} from "../src/game/frontier/world/crew.js";
import {modelOf} from "../src/game/frontier/world/underway.js";
import {iterations} from "../src/game/frontier/index.js";
import {repairWords} from "../src/game/frontier/world/diagnose.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = 7, TOWNS = 7, DAY = 1, NIGHT = 0.1;

// pairing and percent
check(pairBuildings({lots: [{kind: "house"}, {kind: "workplace:smith"}, {kind: "plot"}]}, {buildings: {list: [{id: 5, kind: "workplace", job: "smith"}, {id: 2, kind: "house", job: null}]}}).map(p => p.building.id).join() === "2,5", "pairBuildings pairs lots with buildings by kind");
check(mendPercent({id: 3, damage: 0.2}, [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4}]) === 25 && mendPercent({id: 3, damage: 0}, []) === 100, "mendPercent");
check(repairWords({progress: [{kind: "repair", mend: 4, daysDone: 1, daysTotal: 3, stalled: "no builders"}]}) === "Mending a building (1 of 3 days, stalled: no builders)", "repairWords says what is stalled");

// holes: only a force (record true) on a model cell is damage
const fresh = () => ({index: new Map([["1,41,1", 5], ["1,42,1", 5]]), holes: new Map(), told: new Set(), witness: null});
let s = fresh();
check(!blockChanged(s, 1, 41, 1, 5, 0, false) && s.holes.size === 0, "a painter removing a model block (crop cycle, yard pile, grove) is never damage");
check(!blockChanged(s, 9, 41, 9, 5, 0, true) && s.holes.size === 0, "a forced removal outside the model is not damage");
check(!blockChanged(s, 1, 41, 1, 5, 7, true) && s.holes.size === 0, "a forced swap to another block is not a hole");
check(blockChanged(s, 1, 41, 1, 5, 0, true) && s.holes.size === 1, "a forced removal of a model block is a hole");
s.told.add("1,41,1");
check(blockChanged(s, 1, 41, 1, 0, 5, true) && s.holes.size === 0 && s.told.size === 0, "the player putting the block back by hand closes the hole");
const order = [[0, 41, 0, 5], [0, 42, 0, 5], [1, 41, 0, 5]], holes = new Map([["0,42,0", 1], ["0,41,0", 1], ["1,41,0", 1]]);
check(repairOrder(order, holes, new Set(["0,42,0", "0,41,0"])).map(b => b[1]).join() === "41,42", "repairOrder: told holes only, in laying order");

// sight
const clear = () => false, lit = () => 1;
check(canSee({x: 0.5, y: 41, z: 0.5}, [10, 42, 0], lit, clear), "sight: seen in range, in the light, in the open");
check(!canSee({x: 0.5, y: 41, z: 0.5}, [SIGHT_RANGE + 5, 42, 0], lit, clear), "sight: not seen beyond the range");
check(canSee({x: 0.5, y: 41, z: 0.5, guard: true}, [SIGHT_RANGE + 5, 42, 0], lit, clear) && SIGHT_RANGE * GUARD_FACTOR > SIGHT_RANGE + 5, "sight: a guard on watch sees further");
check(!canSee({x: 0.5, y: 41, z: 0.5}, [10, 42, 0], () => NIGHT, clear), "sight: not seen in the dark");
check(!lineClear([0.5, 1.5, 0.5], [5.5, 1.5, 0.5], (x, y) => x === 3 && y === 1), "sight: a wall block in the way hides the hole");
const hole = [10, 42, 0], darkHole = (x, y, z) => (x === hole[0] && y === hole[1] && z === hole[2] ? 0.12 : 1), onlyHole = (x, y, z) => (x === hole[0] && y === hole[1] && z === hole[2] ? 1 : 0.1);
check(canSee({x: 0.5, y: 41, z: 0.5}, hole, darkHole, clear), "sight: a hole dark in its own cell (a wall line under a roof) is seen by the light of the face the viewer looks at");
check(!canSee({x: 0.5, y: 41, z: 0.5}, hole, () => 0.12, clear), "sight: dark on the viewer's side and behind the hole: not seen");
check(canSee({x: 0.5, y: 41, z: 0.5}, hole, (x, y, z) => (x > hole[0] ? 1 : 0.1), clear), "sight: seen from inside by the daylight coming in through the hole (the cell past it is lit)");
check(!canSee({x: 0.5, y: 41, z: 0.5}, hole, onlyHole, clear), "sight: a lit hole cell with dark light on the viewer's side is not what is read");
check(firstWitness([{id: 4, x: 90, y: 41, z: 0}, {id: 7, x: 0.5, y: 41, z: 0.5}], [[3, 42, 0]], lit, clear)?.id === 7 && firstWitness([], [[3, 42, 0]], lit, clear) === null, "firstWitness: the first who sees, null when nobody does");

// repair arithmetic
check(goodForName("stone_brick") === "stone" && goodForName("planks_oak") === "plank" && goodForName("door_oak_a") === "plank", "goodForName");
check(labourShare(null, 100, 0, 0.3) === 1 && labourShare({daysDone: 0, daysTotal: 2, stalled: "no stone"}, 0, 1, 0.9) === 0 && labourShare({daysDone: 1, daysTotal: 2, stalled: null}, 50, 1, 0) === 0.5, "labourShare: done, stalled, half");
check(blocksAllowed(10, 0.37) === 3 && blocksAllowed(10, 1) === 10 && blocksAllowed(10, 0) === 0, "blocksAllowed");
check(standNear(() => true, x => x !== 3, [3.5, 2.5], 3)?.join() === "2.5,2.5" && standNear(() => false, () => true, [0, 0], 3) === null, "standNear: nearest standable cell, null when none");

// the Mender against a fake runtime: a forced hole, a witness who sees it, the tell, the command
const LOT = {kind: "house", x0: 100, z0: 100, x1: 106, z1: 106, face: "s"}, TOWN = {id: 0, biome: "plains", lots: [LOT], stock: {}, wall: null, square: [94, 94, 98, 98]}; // square: every plan town has one (paint.js standLevel reads it)
const model = modelOf(TOWN, LOT, "house"), cell = model.blocks.find(b => b[3] !== 0);
const listeners = [], sent = [], notes = new Map(), building = {id: 7, kind: "house", job: null, damage: 0};
const person = {id: 11, name: "Edda Carter", job: "farmer", age: 30};
const rt = {
  clock: 100.4, timeOfDay: () => 0.4, ground: {heightAt: () => cell[1] - 1}, plan: {towns: [TOWN]},
  g: {world: {on: (e, f) => listeners.push(f), getBlock: () => 0}},
  live: {fill: () => {}}, state: {people: {0: [person]}}, works: {works: new Map()},
  avatars: {notes, acts: {lightAt: () => 1, seeLightAt: () => 1}, entry: () => ({}), placeAt: () => ({x: cell[0] - 4, z: cell[2], hidden: false})},
  sim: {command: async c => { sent.push(c); building.damage = c.lost; return true; }},
};
const mender = new Mender(rt);
mender.refresh({towns: [TOWN]}, {towns: [{id: 0, buildings: {list: [building], progress: []}}]});
for (const f of listeners) f(cell[0], cell[1], cell[2], cell[3], 0, false);
await mender.notice(); check(sent.length === 0 && mender.untold().length === 0, "Mender: a painter's removal makes no hole and sends nothing");
for (const f of listeners) f(cell[0], cell[1], cell[2], cell[3], 0, true);
check(mender.untold().length === 1, "Mender: a forced removal is a hole the town does not know yet");
check(rt.live.keeps(cell[0], cell[1], cell[2]) === true && rt.live.keeps(cell[0] + 1, cell[1], cell[2]) === false, "Mender: painters are told to leave an open hole alone (a repaint must not mend it for free)");
const other = {id: 9, kind: "house", job: null, damage: 0};
mender.refresh({towns: [TOWN]}, {towns: [{id: 0, buildings: {list: [other, building], progress: []}}]});
check(mender.untold()[0].pair.building.id === 7, "Mender: the hole stays with the building it was found at when the sim's list order changes");
await mender.notice(); check(mender.untold()[0].witness?.name === "Edda Carter" && sent.length === 0 && /on the way to tell/.test(notes.get(11) ?? ""), "Mender: a resident who sees it becomes the witness and carries the news (card says so), the sim is not told yet");
rt.clock = 101.1; await mender.notice();
check(sent.length === 1 && sent[0].kind === "damage_building" && sent[0].by === 11 && sent[0].id === 7 && sent[0].lost > 0 && !notes.has(11), "Mender: the next morning the witness tells the town: damage_building names the witness");
mender.refresh({towns: [TOWN]}, {towns: [{id: 0, buildings: {list: [building], progress: [{kind: "repair", mend: 7, daysDone: 0, daysTotal: 2, stalled: null}]}}]});
const job = mender.jobs();
check(job.length === 1 && job[0].remaining().length === 1 && job[0].remaining()[0].join() === cell.join() && job[0].project.daysTotal === 2, "Mender.jobs: one job with the told hole and the sim's project");
mender.refresh({towns: [TOWN]}, {towns: [{id: 0, buildings: {list: [], progress: []}}]});
check([...mender.structs.values()].some(s => s.holes.size === 1) && rt.live.keeps(cell[0], cell[1], cell[2]) === true, "Mender.refresh: a lot that lost its building in the pairing for a day keeps its hole (a hole is never lost with the pairing)");
mender.refresh({towns: [TOWN]}, {towns: [{id: 0, buildings: {list: [building], progress: [{kind: "repair", mend: 7, daysDone: 0, daysTotal: 2, stalled: null}]}}]});
mender.place(job[0].s, cell);
check(job[0].s.holes.size === 0 && job[0].s.placedN === 1 && mender.jobs().length === 0 && rt.live.keeps(cell[0], cell[1], cell[2]) === false, "Mender.place: the block is back, the job is done, the cell is open to painters again");

// a redrawn structure keeps the holes whose block the new design still has, and loses the rest
const was = {holes: new Map([["1,41,1", [1, 41, 1, 5]], ["1,42,1", [1, 42, 1, 5]]]), told: new Set(["1,41,1"]), boundId: 7, placedN: 2, witness: null, awaiting: null};
const redrawn = {holes: new Map(), told: new Set(), model: [[1, 41, 1, 5], [1, 42, 1, 9]], index: new Map([["1,41,1", 5], ["1,42,1", 9]])};
mender.carry(was, redrawn);
check(redrawn.holes.size === 1 && redrawn.holes.has("1,41,1") && redrawn.told.has("1,41,1") && redrawn.boundId === 7 && redrawn.placedN === 2, "Mender.carry: a hole stays a hole (and told, and bound) where the redrawn design has the same block, and is gone where it differs");
rt.works.works.set("lot:1,1", {kind: "change"});
const changed = {kind: "lot", pair: {lot: {x0: 1, z0: 1}}, holes: new Map(), told: new Set(), model: [[1, 41, 1, 6], [1, 42, 1, 9]], index: new Map([["1,41,1", 6], ["1,42,1", 9]])};
mender.carry(was, changed);
check(changed.holes.size === 2 && changed.holes.get("1,41,1")[3] === 6, "Mender.carry: in a house the builders are changing, a hole stays where the new design has any block (a redraw lays nothing; the builders lay the new block there)");
rt.works.works.clear();

// an untouched world:the sim itself reports zero damage over a simulated year in every town, in every sim that lists buildings
for (const id of Object.keys(iterations)) {
  const sim = iterations[id].create(SEED, {towns: TOWNS}), perYear = sim.snapshot().daysPerYear;
  if (!(sim.capabilities ?? []).includes("damage_building")) continue;
  let worst = 0;
  for (let d = 0; d < perYear; d++) { sim.step(1); for (const t of sim.snapshot().towns) for (const b of t.buildings?.list ?? []) worst = Math.max(worst, b.damage || 0); }
  check(worst === 0, id + ": an untouched world reports zero damage in every town over a year (worst " + worst + ")");
}

console.log(failed ? failed + " FAILED" : "all frontier mend checks pass");
process.exit(failed ? 1 : 0);
