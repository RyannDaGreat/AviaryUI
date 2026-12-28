// Farms that make sense (farm295), without a browser: fields/rules.js, the crop growth in sim.js (water, light), the farmers' real harvest and
// delivery (fields/work.js, finds/people.js), the miller in the supply chain, and the strip-field layout (fields/layout.js).
// Run: node tests/fields.mjs        (exit code 1 on a failure)
import * as THREE from "three";
import {ID, blocks} from "../src/game/blocks.js";
import {Sim} from "../src/game/sim.js";
import {irrigated, soilKeyFor, lightAllows, harvestOf, sproutKeyOf, stripsOf, IRRIGATION_REACH, CROP_MIN_LIGHT} from "../src/game/fields/rules.js";
import {stageOfRow, drawStripFields} from "../src/game/fields/layout.js";
import {FarmWork} from "../src/game/fields/work.js";
import {People} from "../src/game/finds/people.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {JOBS, buildRoster, startState, stepState, advance} from "../src/game/shops/chain.js";
import {recipeOf} from "../src/game/light/machines.js";
import {ITEM} from "../src/game/items.js";
import {rng} from "../src/game/noise.js";
import {installMobShading} from "../src/game/shaders/mob.js";
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // what the renderer does: the figures' creature material needs the shared uniforms; nothing is drawn

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const eq = (a, b, what) => check(JSON.stringify(a) === JSON.stringify(b), what, JSON.stringify(a) === JSON.stringify(b) ? "" : `${JSON.stringify(a)} != ${JSON.stringify(b)}`);

/** A small world in a Map: air by default, stone under y 0. `light` is what getLight answers. */
function fakeWorld(light = {sky: 15, block: 0}) {
  const cells = new Map();
  return {
    cells, light,
    getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y < 0 ? ID.stone : 0),
    setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return old; },
    getLight() { return this.light; },
  };
}
const noHooks = {onBreak() {}, sound() {}, quench() {}, landed() {}};
/** Runs a sim for `seconds` in quarter-second frames. */
const run = (sim, seconds) => { for (let t = 0; t < seconds; t += 0.25) sim.update(0.25); };
/** A field row: tilled soil at y 0 from x 0 to 8, a crop sprout at (x, 1, 0) for each x in `xs`. */
function field(w, xs) { for (let x = 0; x <= 8; x++) w.setBlock(x, 0, 0, ID.tilled); for (const x of xs) w.setBlock(x, 1, 0, ID.crop_wheat_sprout); }

// ---------- rules.js ----------
{
  check(irrigated((x, y) => x === IRRIGATION_REACH && y === 0, 0, 0, 0), "a ditch at the reach wets the soil");
  check(!irrigated((x, y) => x === IRRIGATION_REACH + 1 && y === 0, 0, 0, 0), "one block past the reach does not");
  check(!irrigated((x, y) => y === -1, 0, 0, 0), "water under the soil does not");
  eq(soilKeyFor("tilled", true), "tilled_wet", "soilKeyFor wets tilled soil");
  eq(soilKeyFor("dirt", true), "dirt", "soilKeyFor leaves other soil alone");
  check(lightAllows({sky: 15, block: 0}) && lightAllows({sky: 0, block: 12}) && !lightAllows({sky: 4, block: 6}), "lightAllows", `minimum ${CROP_MIN_LIGHT}`);
  eq(harvestOf({drop: "wheat", dropMin: 1, dropMax: 2}, 0.9), {item: "wheat", n: 2}, "a wheat harvest");
  eq(harvestOf({drop: "carrot", dropMin: 1, dropMax: 3}, 0), {item: "carrot", n: 0}, "a root harvest pays for its replanting");
  eq(sproutKeyOf("crop_potato"), "crop_potato_sprout", "sprout of a staged crop");
  eq(sproutKeyOf("crop_cabbage"), null, "no sprout for a crop with no stages");
  eq(stripsOf(15, [4, 2]), [[0, 4], [5, 2], [8, 4], [13, 2]], "strips fill 15 blocks");
  eq(stripsOf(15, [3, 3]).reduce((s, [, w]) => s + w + 1, -1), 15, "strips of 3 fill the width exactly");
  eq([0, 3, 6, 9].map(r => stageOfRow(r, 3, 0)), ["", "_young", "_sprout", null], "sown in turns along a strip");
}

// ---------- the crop blocks form chains ----------
for (const crop of ["wheat", "carrot", "potato"]) {
  const keys = [`crop_${crop}_sprout`, `crop_${crop}_young`, `crop_${crop}`];
  check(keys.every(k => ID[k] !== undefined), `${crop}: three stage blocks exist`);
  check(blocks[ID[keys[0]]].ripens === keys[1] && blocks[ID[keys[1]]].ripens === keys[2] && !blocks[ID[keys[2]]].ripens, `${crop}: sprout -> young -> ripe`);
  check(blocks[ID[keys[2]]].drop === crop || crop === "wheat", `${crop}: the ripe block drops its crop`);
}

// ---------- growth: water and light ----------
{
  const w = fakeWorld(), sim = new Sim(w, noHooks), dry = fakeWorld(), dsim = new Sim(dry, noHooks);
  field(w, []); field(dry, []);
  w.setBlock(4, 0, 0, ID.water_8); // a ditch 4 blocks from the crop at x = 0
  sim.set(0, 1, 0, ID.crop_wheat_sprout); dsim.set(0, 1, 0, ID.crop_wheat_sprout);
  eq(sim.soilKeyUnder(0, 1, 0), "tilled_wet", "soil beside a ditch grows as wet soil");
  eq(dsim.soilKeyUnder(0, 1, 0), "tilled", "soil with no water near is dry");
  const stageAfter = (wd, s, secs) => { run(s, secs); return blocks[wd.getBlock(0, 1, 0)].key; };
  // wet soil takes 30 to 60 s a stage x 2 = ripe within 60 s at the latest; dry takes 60 to 120 s
  eq(stageAfter(w, sim, 61), "crop_wheat", "wheat beside a ditch is ripe in 61 s");
  check(stageAfter(dry, dsim, 61) !== "crop_wheat", "the same wheat on dry soil is not");
  eq(stageAfter(dry, dsim, 70), "crop_wheat", "and it ripens later (131 s in all)");
}
{
  const w = fakeWorld({sky: 2, block: 0}), sim = new Sim(w, noHooks);
  field(w, []); w.setBlock(1, 0, 0, ID.tilled_wet);
  sim.set(1, 1, 0, ID.crop_wheat_sprout);
  run(sim, 400);
  eq(blocks[w.getBlock(1, 1, 0)].key, "crop_wheat_sprout", "a crop in the dark does not grow in 400 s");
  w.light = {sky: 0, block: 14}; // a lamp is lit over it
  run(sim, 100);
  eq(blocks[w.getBlock(1, 1, 0)].key, "crop_wheat", "with a lamp it grows to ripe");
}

// ---------- the farmer: real harvest, replanting and delivery ----------
{
  const w = fakeWorld(), sim = new Sim(w, noHooks);
  field(w, []);
  w.setBlock(2, 1, 0, ID.crop_wheat); w.setBlock(3, 1, 0, ID.crop_carrot); w.setBlock(4, 1, 0, ID.crop_wheat_young);
  const ledger = {id: "town:0,0", state: {at: 0, stock: {wheat: 5, carrot: 1}}};
  const shops = {settlementNear: () => ledger, catchUp() {}};
  const farm = new FarmWork({world: w, sim, shops, day: () => 3});
  const wheat = farm.harvest([2, 1, 0, ID.crop_wheat]);
  check(wheat?.item === "wheat" && wheat.n >= 1 && wheat.n <= 2, "harvesting ripe wheat gives 1 to 2 wheat", JSON.stringify(wheat));
  eq(blocks[w.getBlock(2, 1, 0)].key, "crop_wheat_sprout", "the harvested cell is replanted as a sprout");
  const carrot = farm.harvest([3, 1, 0, ID.crop_carrot]);
  check(carrot?.item === "carrot" && carrot.n >= 0 && carrot.n <= 2, "carrots: one root stays in the ground", JSON.stringify(carrot));
  eq(farm.harvest([4, 1, 0, ID.crop_wheat]), null, "young wheat is not harvested");
  eq(blocks[w.getBlock(4, 1, 0)].key, "crop_wheat_young", "and is left standing");
  w.setBlock(5, 1, 0, ID.crop_wheat); w.setBlock(5, 0, 0, ID.dirt);
  eq(farm.harvest([5, 1, 0, ID.crop_wheat]), null, "ripe wheat on soil that is not crop soil is left (no replanting there)");
  const where = farm.deliver({x: 0, z: 0}, {wheat: 4, carrot: 2, string: 1});
  eq([where, ledger.state.stock.wheat, ledger.state.stock.carrot], ["town:0,0", 9, 3], "the bundle adds exactly its goods to the town's stock");
  eq(farm.stacks.get("string"), 1, "a good the town does not stock stays in the farm's own store");
  const alone = new FarmWork({world: w, sim, shops: {settlementNear: () => null}, day: () => 0});
  eq(alone.deliver({x: 0, z: 0}, {wheat: 3}), "farm stack", "with no town near, the bundle stays at the farm");
  eq(alone.stacks.get("wheat"), 3, "and is kept there");
}
{
  // a farmer walking a field for a whole shift: what the town gains equals what the harvests gave, and every harvested cell grows again
  const w = fakeWorld(), sim = new Sim(w, noHooks);
  field(w, []);
  const cells = [];
  for (let x = 0; x < 8; x++) { w.setBlock(x, 1, 0, ID.crop_wheat); cells.push([x, 1, 0, ID.crop_wheat]); }
  const ledger = {id: "t", state: {at: 0, stock: {wheat: 0}}}, shops = {settlementNear: () => ledger, catchUp() {}};
  const people = new People(new THREE.Scene(), w);
  people.farm = new FarmWork({world: w, sim, shops, day: () => 0});
  people.addFarmer({x: 0, y: 1, z: 0, home: [0, 2], stack: [0, 4], crops: cells, tunic: "#4a8a3a", phase: 0}, "c0");
  const f = [...people.farmers.values()][0];
  const DAY = 720, player = {x: 0, z: 0};
  let given = 0, picked = 0;
  const origHarvest = people.farm.harvest.bind(people.farm);
  people.farm.harvest = c => { const g = origHarvest(c); if (g) { given += g.n; picked++; } return g; };
  for (let t = 0.02; t < 0.5; t += 1 / DAY) { people.updateFarmer(f, 1, t * DAY, player, t, DAY, false); }
  people.updateFarmer(f, 1, 0.5 * DAY, player, 0.5, DAY, false);
  check(picked >= 3, "the farmer harvested ripe cells during the shift", `picked ${picked}`);
  eq(ledger.state.stock.wheat + (people.farm.stacks.get("wheat") ?? 0) + Object.values(f.bundle).reduce((a, b) => a + b, 0), given, "the stock gained exactly what the harvests gave (nothing made from nothing)");
  const grown = cells.filter(([x, y, z]) => blocks[w.getBlock(x, y, z)].key === "crop_wheat_sprout").length;
  check(grown === picked, "every harvested cell stands as a sprout", `${grown} sprouts, ${picked} picks`);
  run(sim, 130);
  check(cells.filter(([x, y, z]) => w.getBlock(x, y, z) === ID.crop_wheat).length === cells.length, "two minutes later the whole field is ripe again");
  const adopted = fakeWorld(); const asim = new Sim(adopted, noHooks); field(adopted, []);
  adopted.setBlock(1, 1, 0, ID.crop_wheat_sprout); // a generated sprout nothing has queued
  new FarmWork({world: adopted, sim: asim, shops: null, day: () => 0}).adopt([[1, 1, 0, ID.crop_wheat]]);
  run(asim, 130);
  eq(adopted.getBlock(1, 1, 0), ID.crop_wheat, "a field's generated sprouts start growing when a farmer adopts the field");
}

// ---------- the miller in the supply chain ----------
{
  const miller = JOBS.find(j => j.key === "miller"), baker = JOBS.find(j => j.key === "baker");
  check(miller && ITEM.flour !== undefined && miller.makes.flour && miller.needs.wheat, "there is a miller: wheat in, flour out");
  check(baker.needs.flour && !baker.needs.wheat, "the baker works from flour, not wheat");
  eq(recipeOf("millstone", "wheat"), {out: [["flour", 1]], work: 60}, "the millstone takes the farm's wheat");
  const roster = buildRoster(["bakery"], 1);
  check(["farmer", "miller", "baker"].every(k => roster.jobs.some(j => j.key === k)), "a bakery town has farmer, miller and baker");
  const state = startState(roster, 0);
  for (let d = 0; d < 30; d++) stepState(state, roster, 1);
  check(state.stock.bread > 0 && state.stock.flour > 0, "30 days: bread and flour are both in stock", `bread ${state.stock.bread.toFixed(1)}, flour ${state.stock.flour.toFixed(1)}`);
  const stopped = startState(roster, 0), idle = {...roster, jobs: roster.jobs.filter(j => j.key !== "miller")};
  for (let d = 0; d < 20; d++) stepState(stopped, idle, 1);
  check((stopped.short?.bread ?? 0) > (state.short?.bread ?? 0), "stop the miller for 20 days and the town runs short of bread", `short ${(stopped.short?.bread ?? 0).toFixed(1)}`);
}

// ---------- the strip fields ----------
{
  /** A builder on a Map with no column clipping; mb records the multi-block kinds placed. */
  const draw = seed => {
    const cells = new Map(), spawns = [], kinds = [], key = (x, y, z) => `${x},${y},${z}`;
    const b = {
      set: (x, y, z, id) => cells.set(key(x, y, z), id), get: (x, y, z) => cells.get(key(x, y, z)) ?? 0, inside: () => true, hits: () => true,
      fill(x0, y0, z0, x1, y1, z1, id, only) { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (!only || only(this.get(x, y, z))) this.set(x, y, z, id); },
      mb: (kind, x, y, z) => kinds.push(kind), spawn: (...a) => spawns.push(a), prop: (name, x, y, z, extra) => spawns.push({name, ...extra}),
    };
    const L = 10, rot = seed & 3, f = makeFrame(b, 0, 0, rot);
    drawStripFields(f, L, rng(seed * 7919 + 1));
    return {cells, spawns, kinds, L, f};
  };
  const hashes = new Set(), SEEDS = 24;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const {cells, spawns, L, kinds} = draw(seed);
    hashes.add([...cells].sort().join("|").length + ":" + [...cells.values()].reduce((a, v, i) => (a * 31 + v * (i % 7 + 1)) | 0, 7));
    const farmer = spawns.find(s => s.name === "farmer");
    check(!!farmer && farmer.crops.length > 0, `seed ${seed}: one farmer with crop cells`);
    const wet = (x, y, z) => cells.get(`${x},${y},${z}`) === ID.water_8;
    const crops = [...cells].filter(([k, id]) => blocks[id]?.key?.startsWith("crop_") && k.split(",")[1] === String(L + 1));
    const dry = crops.filter(([k]) => { const [x, y, z] = k.split(",").map(Number); return !irrigated(wet, x, y - 1, z); });
    if (dry.length) check(false, `seed ${seed}: every crop is within reach of water`, `${dry.length} of ${crops.length} are not`);
    const under = crops.filter(([k]) => cells.get(k.replace(/,(\d+),/, (m, y) => `,${y - 1},`)) !== ID.tilled);
    if (under.length) check(false, `seed ${seed}: every crop stands on tilled soil`, `${under.length} do not`);
    check(kinds.includes("gate_oak") && kinds.includes("door_barn"), `seed ${seed}: a gate and a shed door`);
    check([...cells.values()].includes(ID.hay_bale_x) && [...cells.values()].some(id => id === ID.pumpkin || id === ID.fluff_orange), `seed ${seed}: haystack and scarecrow`);
    const reach = [...cells.keys()].map(k => k.split(",").map(Number)).reduce((m, [x, , z]) => Math.max(m, Math.hypot(x, z)), 0);
    if (reach > 14) check(false, `seed ${seed}: drawn inside the plan's radius`, `reach ${reach.toFixed(1)}`);
  }
  check(hashes.size >= SEEDS - 2, "no two fields are the same", `${hashes.size} different in ${SEEDS}`);
}

console.log(failures ? `\n${failures} FAILED` : "\nall field checks passed");
process.exit(failures ? 1 : 0);
