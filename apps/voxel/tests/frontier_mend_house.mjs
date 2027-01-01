// A block taken out of an occupied house is put back by its household with the player's verbs (world/mendrun.js), in a real headless town: the witness walks to a person to tell, a member walks to the block
// (a drop the digging left, or a crate of the house), walks to where the player could set it and sets it. Items are counted (drops, packs, crates). No store of the town pays; the sim is not asked.
// Run: node tests/frontier_mend_house.mjs [--town 1] [--hours 24] [--only NAME]
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {addFieldWork, tickField} from "../src/game/frontier/match/fieldhead.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {dropOf, pickMender, mendWords, standKey} from "../src/game/frontier/world/mendrun.js";
import {ITEM} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";
import {multiblockInfo} from "../src/game/multiblock/define.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const ONLY = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : ""; // --only door: just the cases whose name starts with it
const townId = argOf("town", 1), // town 2's first house (lot 38,428) is one nobody ever notices a hole in (stranded: town7's), so the default is town 1; run --town 2 to see it
 HOURS = argOf("hours", 24), DAY_HOURS = 24;
const MORNING = 0.35; // time of day the block is taken out (08:24)
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/**
 * Pure function. Whether the block that stands is the planned block, or the same part of the same door (kind, facing, hinge, part) in the other state: a villager who walks through the mended door has opened it.
 * @example sameBlock(1557, 1557) // true; sameBlock(1565, 1557) // true (the same door, open); sameBlock(1561, 1557) // false (another facing)
 */
const sameBlock = (id, wanted) => { const a = multiblockInfo(id), b = multiblockInfo(wanted); return id === wanted || (!!a && !!b && a.kind === b.kind && a.facing === b.facing && a.variant === b.variant && a.pi === b.pi); };

// pure helpers
check(dropOf([{stack: {id: 5, n: 1}, body: {x: 3.5, y: 41.2, z: 2.5}}], 5, {x: 1, z: 1}, 48)?.x === 3.5 && dropOf([{stack: {id: 6, n: 1}, body: {x: 3.5, y: 41.2, z: 2.5}}], 5, {x: 1, z: 1}, 48) === null, "dropOf: the nearest drop of that item, null for another item");
check(pickMender([{id: 1, x: 10, z: 0, free: true, knows: true}, {id: 2, x: 3, z: 0, free: true, knows: true}, {id: 3, x: 1, z: 0, free: false, knows: true}], {x: 0, z: 0}).id === 2, "pickMender: the nearest member who knows and is free");
check(mendWords("Edda", "no oak_planks") === "Edda cannot mend the hole in the house: no oak_planks" && standKey({at: [3.5, 4.5], y: 41}) === "3.5,41,4.5", "mendWords, standKey");

/**
 * Command. One case in its own town: the first house with a household loses the block `pick` chooses, the player's digging leaves `give` (a drop beside it, a crate holding one, a crate holding `crateOf`, or nothing),
 * and the town runs `HOURS` game hours. Returns what happened.
 */
function runCase({pick, give, crateOf}) {
  const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId, sim, work: true, builders: true});
  addFieldWork(head);
  const {rt, world} = head, g = rt.g;
  rt.sim = {command: async c => sim.command(c)};
  rt.clock = MORNING;
  const s0 = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && s.planTown.id === townId && rt.mender.householdOf(s).length).sort((a, b) => a.pair.lot.x0 - b.pair.lot.x0)[0];
  const key0 = s0.key, cur = () => rt.mender.structs.get(key0), model = rt.mender.modelOf(s0), ground = Math.min(...model.map(b => b[1]));
  const there = model.filter(b => rt.mender.covers(s0, b[0], b[2]) && world.getBlock(b[0], b[1], b[2]) === b[3] && itemKeyOfBlock(b[3]));
  const cell = pick(there, ground, model), key = itemKeyOfBlock(cell[3]), tracked = [...new Set([key, ...(crateOf ? [crateOf] : [])])];
  const lot = s0.pair.lot, BESIDE = 3; // a drop of the digging lies beside the hole, which may be outside the wall: up to 3 cells beyond the lot (a stand-in distance; the 1-cell eaves of mend.js covers fall short of the drop beside a corner)
  const here = (x, z) => x >= lot.x0 - BESIDE && x <= lot.x1 + BESIDE + 1 && z >= lot.z0 - BESIDE && z <= lot.z1 + BESIDE + 1; // the town's woodcutters and carriers move logs all day, so only what lies at the house is counted
  const count = item => {
    let n = 0; for (const d of g.drops.list) if (d.stack.id === ITEM[item] && here(d.body.x, d.body.z)) n += d.stack.n;
    for (const p of rt.mender.householdOf(s0)) n += rt.actors.byPerson.get(p.id)?.count(item) ?? 0;
    for (const [at, slots] of g.containers) { const [x, , z] = at.split(",").map(Number); if (here(x, z)) for (const st of slots) if (st && st.id === ITEM[item]) n += st.n; }
    return n;
  };
  const gone = model.filter(b => b[0] === cell[0] && b[2] === cell[2] && /door/i.test(blocks[cell[3]].name) && /door/i.test(blocks[b[3]].name)); // a door is two cells
  for (const c of gone.length ? gone : [cell]) { world.setBlock(c[0], c[1], c[2], 0); rt.mender.onBlock(c[0], c[1], c[2], c[3], 0, true); }
  const crate = rt.actors.mends.cratesOf(s0)[0], put = (item) => { const at = `${crate.x},${crate.y},${crate.z}`, slots = g.containers.get(at) ?? Array(27).fill(null); slots[0] = {id: ITEM[item], n: 1}; g.containers.set(at, slots); };
  if (give === "drop") {
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [cell[0] + dx, cell[2] + dz]).find(([x, z]) => world.getBlock(x, ground + 1, z) === 0 && world.getBlock(x, ground, z) !== 0);
    g.drops.spawn({id: ITEM[key], n: 1}, [spot[0] + 0.5, ground + 1.3, spot[1] + 0.5], [0, 0, 0]);
  }
  if (give === "crate") put(key);
  if (give === "ingredient") put(crateOf);
  const before = Object.fromEntries(tracked.map(i => [i, count(i)])), start = rt.clock;
  let closedAt = null, asked = 0;
  const original = rt.sim.command; rt.sim = {command: async c => { asked++; return original(c); }};
  runDays(head, HOURS / DAY_HOURS, {onTick: h => {
    tickField(h, 1); rt.actors.update(1); rt.mender.notice().catch(e => { throw e; });
    if (!cur().holes.size && closedAt === null) closedAt = h.rt.clock;
  }});
  return {s: cur(), hoursToClose: closedAt === null ? null : (closedAt - start) * DAY_HOURS, block: world.getBlock(cell[0], cell[1], cell[2]), wanted: cell[3], before, after: Object.fromEntries(tracked.map(i => [i, count(i)])), words: cur().mendWhy ?? "", asked, key};
}

const wall = (cells, ground) => cells.filter(b => b[1] === ground + 1 && !/door/i.test(blocks[b[3]].name))[0];
const roof = (cells, ground) => cells.filter(b => b[1] === ground + 4).sort((a, b) => a[0] - b[0])[0];
const chimney = (cells, ground, model) => model.find(b => /smokestack/i.test(blocks[b[3]].name));
const door = (cells, ground, model) => model.find(b => /door/i.test(blocks[b[3]].name));
/** Pure function. The plank of the floor nearest the middle of the house's blocks: a hole by the doorway or the wall is not seen by the household (nobody tells of it), one in the middle of the room is. */
const floor = (cells, ground) => {
  const mid = axis => cells.reduce((sum, b) => sum + b[axis], 0) / cells.length, [mx, mz] = [mid(0), mid(2)];
  return cells.filter(b => b[1] === ground && /planks/i.test(blocks[b[3]].name)).sort((a, b) => Math.hypot(a[0] - mx, a[2] - mz) - Math.hypot(b[0] - mx, b[2] - mz))[0];
};

for (const [name, spec] of Object.entries({
  "wall block, the digging dropped it beside the hole": {pick: wall, give: "drop"},
  "wall block, a crate of the house holds one": {pick: wall, give: "crate"},
  "roof block, a crate of the house holds one": {pick: roof, give: "crate"},
  "door, a crate of the house holds one": {pick: door, give: "crate"},
})) {
  if (ONLY && !name.startsWith(ONLY)) continue;
  const r = runCase(spec);
  console.log(`  ${name}: closed after ${r.hoursToClose?.toFixed(2)} game hours; ${r.key} before ${r.before[r.key]} after ${r.after[r.key]}; sim asked ${r.asked} times`);
  check(r.hoursToClose !== null && r.hoursToClose < DAY_HOURS && sameBlock(r.block, r.wanted), `${name}: back within one game day, the same block`);
  check(r.after[r.key] === r.before[r.key] - 1, `${name}: one item left a drop or a crate (the block in the wall); none came from nowhere`);
  check(r.asked === 0, `${name}: the sim was not asked (no town store pays for a household's wall)`);
}
const wanted = name => !ONLY || name.startsWith(ONLY);
if (wanted("floor plank")) {
  const r = runCase({pick: floor, give: "ingredient", crateOf: "oak_log"});
  console.log(`  floor plank, a crate holds a log: closed after ${r.hoursToClose?.toFixed(2)} h; planks ${r.before.oak_planks} -> ${r.after.oak_planks}, logs ${r.before.oak_log} -> ${r.after.oak_log}; block ${r.block} wanted ${r.wanted}; words: ${r.words}; holes ${r.s.holes.size}, told ${r.s.told.size}, block ${blocks[r.wanted]?.name}`);
  check(r.hoursToClose !== null && r.block === r.wanted && r.after.oak_log === r.before.oak_log - 1 && r.after.oak_planks === r.before.oak_planks + 3, "made by hand: the log in the crate became 4 planks (the player's recipe), one is in the floor, 3 are in the pack");
}
if (wanted("no material")) {
  const r = runCase({pick: wall, give: "nothing"});
  console.log("  nothing to be had:", r.words);
  check(r.hoursToClose === null && r.block === 0 && new RegExp(`no ${r.key}`).test(r.words) && /no crate of the house holds one/.test(r.words), "no material: the hole stays and the town words name what is missing");
}
if (wanted("chimney")) {
  const r = runCase({pick: chimney, give: "crate"});
  console.log("  chimney:", r.words);
  check(r.hoursToClose === null && /no place to stand/.test(r.words), "a block no body can reach from the ground (the chimney): refused in words, left reported (it needs scaffolding)");
}
console.log(failed ? failed + " FAILED" : ONLY ? `the cases named "${ONLY}" pass (the rest were not run)` : "all frontier mend house checks pass");
process.exit(failed ? 1 : 0);
