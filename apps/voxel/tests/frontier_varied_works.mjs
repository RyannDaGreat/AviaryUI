// The builders' works on the varied land (lots with their own level, `lot.y`): a new house, a change of a house and a wall under way are laid block by block there as on the flat Frontier, in the cells they
// stand in (the model is lifted to the lot's level, the wall to each column's ground), with the builders standing at the lot's own level. Run: cd apps/voxel && node tests/frontier_varied_works.mjs
import {paintLot, makeGround, levelLots, standLevel, levelOf, GROUND_Y, onGround} from "../src/game/frontier/world/paint.js";
import {modelOf, liftBlocks, placedAt} from "../src/game/frontier/world/underway.js";
import {wallLayModel, liftWallBlocks, paintWall} from "../src/game/frontier/world/walls.js";
import {designOf, cellKey} from "../src/game/frontier/world/buildwork.js";
import {townOpen} from "../src/game/frontier/world/schedule.js";
import {Works, lotKey} from "../src/game/frontier/world/works.js";
import {SiteCrews} from "../src/game/frontier/world/crew.js";
import {Mender} from "../src/game/frontier/world/mend.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {LAND_DATA} from "../src/game/frontier/world/land/data.js";
import {createLand} from "../src/game/frontier/world/land/land.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SIM = "v7", plan = structuredClone(LAND_PLANS[SIM]), land = createLand({rivers: LAND_DATA.rivers, towns: plan.towns, pads: true}), ground = makeGround(plan, land);
levelLots(plan, ground);
const stripY = ({y, ...flat}) => flat, drawn = (paint) => designOf(paint);
const person = id => ({id, age: 30, slot: id, partner: null}), homeOf = (tier, n) => ({people: Array.from({length: n}, (_, i) => person(i + 1)), tier});

// a town with a house lot that stands well off the flat level: the lot the checks are about
const offLevel = plan.towns.map(t => ({t, lot: t.lots.filter(l => l.kind === "house").sort((a, b) => Math.abs(b.y - GROUND_Y) - Math.abs(a.y - GROUND_Y))[0]})).filter(c => c.lot).sort((a, b) => Math.abs(b.lot.y - GROUND_Y) - Math.abs(a.lot.y - GROUND_Y))[0];
const {t: TOWN, lot: HOUSE} = offLevel, DY = HOUSE.y - GROUND_Y;
console.log(`town ${TOWN.name}: house lot ${HOUSE.x0},${HOUSE.z0} stands at y ${HOUSE.y} (${DY > 0 ? "+" : ""}${DY} from the flat level)`);
check(DY !== 0, "the checks use a lot that stands off the flat level");

// ---------- the model stands where the lot stands ----------
const flatModel = modelOf(TOWN, stripY(HOUSE), "house"), liftedModel = modelOf(TOWN, HOUSE, "house");
check(liftedModel.blocks.length === flatModel.blocks.length && liftedModel.blocks.every((b, i) => b[0] === flatModel.blocks[i][0] && b[1] === flatModel.blocks[i][1] + DY && b[2] === flatModel.blocks[i][2] && b[3] === flatModel.blocks[i][3]), "a lot at its own level has its model lifted by the lot's level, block for block and in the same order");
check(JSON.stringify(liftedModel.phases) === JSON.stringify(flatModel.phases) && JSON.stringify(liftedModel.tops) === JSON.stringify(flatModel.tops), "phases and heights over the floor are the same at any level (scaffold stages do not move)");
check(Math.min(...liftedModel.blocks.map(b => b[1])) === HOUSE.y, "the first course of the model is the floor of the lot, at the lot's level");
const flatLot = stripY(HOUSE), a = modelOf(TOWN, flatLot, "house"), b = modelOf(TOWN, {...flatLot}, "house");
check(a === b && modelOf(TOWN, {...flatLot, y: GROUND_Y}, "house") === a, "a lot on the flat level keeps the one memoised model (the flat Frontier is unchanged)");
check(liftBlocks([[1, 2, 3, 4, 1]], 5)[0].join() === "1,7,3,4,1", "liftBlocks keeps a take flag");

// ---------- a painter honours the laid count, in the lot's cells ----------
const underwayLot = {...HOUSE, kind: "underway:house:50"}, paintedUnder = laid => drawn(put => paintLot(put, TOWN, underwayLot, null, laid));
const K = Math.floor(liftedModel.blocks.length / 2), mid = paintedUnder(K);
check(liftedModel.blocks.slice(0, K).every(([x, y, z, id]) => mid.get(cellKey(x, y, z)) === id), `laid ${K}: the first ${K} blocks of the model stand in the lot's own cells`);
const wrongFrame = liftedModel.blocks.slice(0, K).filter(([x, y, z, id]) => mid.get(cellKey(x, y - DY, z)) === id && !liftedModel.blocks.slice(0, K).some(c => c[0] === x && c[1] === y - DY && c[2] === z && c[3] === id)).length;
check(wrongFrame === 0, "nothing of the model is drawn at the flat level instead");

// ---------- Works on a varied lot: a lot under way is a work, in the world's cells ----------
const world = new Map(), filled = [];
const baseTown = structuredClone(TOWN), rt = {ground: {...ground, land: {}}, clock: 100, live: {applied: new Set(), rediff: () => {}, fill: (x, y, z, id) => { world.set(cellKey(x, y, z), id); }}, mender: {filled: (...c) => filled.push(c)}, base: {towns: [baseTown]}, state: {}, g: {world: {getBlock: (x, y, z) => world.get(cellKey(x, y, z)) ?? 0}}};
const works = new Works(rt), snapTown = {id: TOWN.id, buildings: {underway: ["house"], progress: [{kind: "house", name: "house", daysDone: 4, daysTotal: 8}], rings: 0}};
const liveTown = {...structuredClone(TOWN), lots: TOWN.lots.map(l => (l === HOUSE ? {...l, kind: "underway:house:50"} : structuredClone(l)))};
works.sync({towns: [liveTown]}, {towns: [snapTown]}); // a snapshot's towns are an array of towns with ids, found by townOf (0591880ff); here and below
const liveLot = liveTown.lots.find(l => l.x0 === HOUSE.x0 && l.z0 === HOUSE.z0), w = works.works.get(lotKey(liveLot));
check(!!w && w.kind === "build", "Works.sync makes the work of a lot under way on the varied land (it did nothing there before)");
if (w) {
  check(w.ops.every((o, i) => o[1] === liftedModel.blocks[i][1]) && w.ops[0][1] === HOUSE.y, "its ops are the lifted model: the builders set blocks at the lot's level, the first at the floor");
  check(w.laid === placedAt(w.ops.length, 50), "it starts with what the sim's percent says (what the generator draws)");
  const draw = () => drawn(put => works.paintLot(put, liveTown, liveLot, ground)), before = w.laid, op = w.ops[w.laid];
  works.put(w, op);
  const after = draw();
  check(w.laid === before + 1 && world.get(cellKey(op[0], op[1], op[2])) === op[3] && after.get(cellKey(op[0], op[1], op[2])) === op[3], "a block set by the builders is in the world's cell at the lot's level and in every later repaint");
  check([...draw()].some(([k, id]) => Number(k.split(",")[1]) < HOUSE.y && id !== 0), "the repaint writes the footing of the lot (earth below its level, paintLot with the ground)");
}

// ---------- a change of a house on a varied lot ----------
{
  const small = {...structuredClone(HOUSE), home: homeOf(0, 1)}, big = {...structuredClone(HOUSE), home: homeOf(2, 4)};
  const bt = {...structuredClone(TOWN), lots: TOWN.lots.map(l => (l === HOUSE ? small : structuredClone(l)))}, lt = {...structuredClone(TOWN), lots: TOWN.lots.map(l => (l === HOUSE ? big : structuredClone(l)))};
  const rt2 = {...rt, base: {towns: [bt]}, live: {...rt.live, applied: new Set()}}, ws = new Works(rt2);
  ws.sync({towns: [lt]}, {towns: [{id: TOWN.id, buildings: {underway: ["house"], progress: [], rings: 0}}]});
  const change = ws.works.get(lotKey(big));
  check(!!change && change.kind === "change" && change.ops.length > 0, `a household change on a varied lot is a work of ${change?.ops.length} ops`);
  if (change) {
    const ys = change.ops.map(o => o[1]);
    check(Math.min(...ys) >= HOUSE.y - 1 && Math.max(...ys) <= HOUSE.y + 40, `its ops are in the lot's cells (y ${Math.min(...ys)} to ${Math.max(...ys)} for a lot at ${HOUSE.y})`);
    const shown = drawn(put => ws.paintLot(put, lt, big, ground));
    check(change.ops.every(([x, y, z]) => shown.get(cellKey(x, y, z)) === change.from.get(cellKey(x, y, z))), "with nothing laid the house is drawn as it was (nothing of the change shows before it is laid)");
  }
}

// ---------- the wall: ops on each column's own ground ----------
{
  const wt = plan.towns.find(t => t.wall && t.y !== undefined), lay = wallLayModel(wt, ground), ops = liftWallBlocks(lay.blocks, wt, ground);
  const some = lay.blocks.findIndex(b => ground.heightAt(b[0], b[2]) !== GROUND_Y);
  check(ops.length === lay.blocks.length && ops.every((o, i) => o[1] === lay.blocks[i][1] + ground.heightAt(lay.blocks[i][0], lay.blocks[i][2]) - GROUND_Y), `wall ops of ${wt.name} stand on each column's ground (${ops.length} blocks, the ground is off the flat level under ${lay.blocks.filter(b => ground.heightAt(b[0], b[2]) !== GROUND_Y).length} of them)`);
  check(some >= 0, "the wall of the checked town crosses ground off the flat level");
  const N = Math.floor(ops.length / 3), cells = designOf(put => paintWall(onGround(put, ground), {...wt, wallUnderway: true, wallStage: 0, wallPct: 50}, ground, {laid: N}));
  check(ops.slice(0, N).every(([x, y, z, id]) => cells.get(cellKey(x, y, z)) === id), `the painter at laid ${N} puts the first ${N} ops in the cells the builders set them in`);
  check(liftWallBlocks(lay.blocks, {...wt, y: undefined}, ground) === lay.blocks, "a flat town's wall ops are its model");
}

// ---------- repair: a hole in a lot at its own level is found in the cell it is in ----------
{
  const listeners = [], building = {id: 7, kind: "house", job: null, damage: 0}, only = {...TOWN, lots: [HOUSE]}, cell = liftedModel.blocks.find(b => b[3] !== 0 && b[1] > HOUSE.y + 1 && b[0] >= HOUSE.x0 && b[0] <= HOUSE.x1 && b[2] >= HOUSE.z0 && b[2] <= HOUSE.z1); // a block inside the lot: the evening kit by the door (homekit.js) stands in the margin around the lot, which the mender does not cover (mend.js covers)
  const mrt = {clock: 100.4, timeOfDay: () => 0.4, ground, plan: {towns: [only]}, g: {world: {on: (e, f) => listeners.push(f), getBlock: () => 0}}, live: {fill: () => {}}, state: {people: {[TOWN.id]: []}}, works: {works: new Map()}, avatars: {}, sim: {command: async () => true}};
  const mender = new Mender(mrt);
  mender.refresh({towns: [only]}, {towns: [{id: TOWN.id, buildings: {list: [building], progress: []}}]});
  for (const f of listeners) f(cell[0], cell[1] - DY, cell[2], cell[3], 0, true);
  check(mender.untold().length === 0, "a block gone at the flat level under a lot at its own level is no hole of the house (it is not in the house)");
  for (const f of listeners) f(cell[0], cell[1], cell[2], cell[3], 0, true);
  check(mender.untold().length === 1, "a block gone from the house at the lot's own level is a hole (the mender knows the model where it stands)");
}

// ---------- the crew: a standing place at the lot's level, the stack on the square's level ----------
{
  const goods = Object.keys(TOWN.stock), open = townOpen(TOWN, goods, () => false), level = (x, z) => standLevel(TOWN, ground, x, z);
  const solid = (x, y, z) => y <= level(x, z) - 1; // the painted ground: the lot's pad and the square at their levels, the natural land elsewhere
  const crewRt = {plan: {towns: [TOWN]}, avatars: {openOf: () => open}, ground, g: {world: {solid, getBlock(x, y, z) { return this.solid(x, y, z) ? 1 : 0; }}}}, crews = new SiteCrews({...crewRt, g: {...crewRt.g, ages: {daySeconds: 1}}});
  const door = [HOUSE.x0 + 3, HOUSE.y + 2, HOUSE.z0 + 1], stand = crews.standFor({townId: TOWN.id}, door);
  check(!!stand, "a builder has somewhere to stand beside a block of a lot at its own level");
  if (stand) check(level(stand[0], stand[1]) === HOUSE.y || Math.abs(level(stand[0], stand[1]) - HOUSE.y) <= 1, `the place is on the lot's pad (level ${level(stand[0], stand[1])}, the lot at ${HOUSE.y})`);
  const pile = crews.pileFor({townId: TOWN.id, key: "repair:x", remaining: () => []}, [...door, 5 /* a block id: its good picks the pile */]);
  check(!!pile, "a repair at a lot has a builders' pile beside the block");
  if (pile) check(Math.abs(level(pile.stand[0], pile.stand[1]) - HOUSE.y) <= 1 && pile.y === level(pile.at[0], pile.at[1]) + 1, `the pile stands on the ground beside the block (the lot's level ${HOUSE.y}), at the ground's own height`);
}

console.log(failed ? `${failed} FAILED` : "all varied-land works checks pass");
process.exit(failed ? 1 : 0);
