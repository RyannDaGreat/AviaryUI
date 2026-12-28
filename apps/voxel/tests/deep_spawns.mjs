// Checks of the main-thread side of the underground biomes, with fake biomes (fixtures/deep_fake.mjs):
//  - the spawn path (deep/biomes/spawns.js, enemies/index.js caveEnemy): a biome's own kinds inside it, margin kinds up to MARGIN blocks past its rim,
//    water kinds only for water cells, nothing in an Age, and no cost or change while no biome is registered;
//  - the fog tint and the read rate of the probe (deep/biomes/probe.js), the ambience bed (sound/index.js runBiomeBed), the Places finder (deep/places.js);
//  - the rows of every REAL registered biome: each spawn kind exists, each bed exists, the Places row, the fog, the inspect lines (none registered yet).
// Run: node tests/deep_spawns.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt, worldBiomeAt} from "../src/game/deep/biomes/index.js";
import {poolFor, spawnRows, biomeSpawn, MARGIN} from "../src/game/deep/biomes/spawns.js";
import {DeepBiomeProbe, PROBE_PERIOD} from "../src/game/deep/biomes/probe.js";
import {caveEnemy} from "../src/game/enemies/index.js";
import {KINDS} from "../src/game/mobs.js";
import {Soundscape} from "../src/game/sound/index.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {findBiomeSpot, isStandingSpot} from "../src/game/deep/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {installBiomes, deepInside} from "./fixtures/deep_fake.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- the rows of every real registered biome ---------- */
/** Pure function. The problems of a list of biome records: spawn kinds that are not creatures, beds that do not exist, missing Places text, fog and inspect lines. */
function rowProblems(biomes) {
  const out = [];
  for (const b of biomes) {
    for (const [kind, weight] of b.spawns ?? []) if (!KINDS[kind] || !(weight > 0)) out.push(`${b.id}: spawn kind ${kind} (weight ${weight}) is not a creature`);
    if (b.bed && !BEDS[b.bed]) out.push(`${b.id}: bed ${b.bed} does not exist`);
    if (!b.blurb) out.push(`${b.id}: no blurb for the Places row`);
    if (b.fog && !(b.fog.length === 3 && b.fog.every(v => v >= 0))) out.push(`${b.id}: fog is not a linear rgb`);
    if (b.inspect && !(Array.isArray(b.inspect) && b.inspect.length)) out.push(`${b.id}: inspect needs a list of lines`);
  }
  return out;
}
check("the registered biomes' rows are sound", rowProblems(BIOMES).length === 0, rowProblems(BIOMES).join("; "));
check("the row check catches a missing kind and a missing bed", rowProblems([{id: "x", blurb: "b", spawns: [["no_such_creature", 1]], bed: "no_such_bed"}]).length === 2);

/* ---------- the spawn path, no biome ---------- */
installBiomes([], []); // the real biomes are registered by default now (checked above): this part needs an empty registry
check("poolFor: floor and water kinds", JSON.stringify(poolFor([["capback", 3], ["shrimp", 2, {water: true}]], false)) === '[["capback",3]]' && JSON.stringify(poolFor([["capback", 3], ["shrimp", 2, {water: true}]], true)) === '[["shrimp",2]]');
check("no biome registered: no rows, and the terrain is never touched", spawnRows(null, 0, -50, 0, () => { throw new Error("random must not be drawn"); }).length === 0);
check("no biome registered: no biome kind, and the terrain is never touched", biomeSpawn(null, 0, -50, 0, p => p[0][0]) === null);

/* ---------- the spawn path, a fake biome ---------- */
const gen = createTerrain("deep spawns"), SEED = gen.seed, FL_Y = -80;
const GROUP = {id: "t_fl", cell: 400, none: 2}; // two of three cells empty, so there is open ground between the lenses
const ROWS = [["mite", 3], ["glowmoth", 1, {margin: true}], ["cavefin", 2, {water: true}], ["fish", 1, {water: true, margin: true}]];
const FOG = [0.2, 0.1, 0.05], BED = Object.keys(BEDS)[0];
const biome = {id: "t_biome", name: "Test Biome", layer: "flooded", keepLayer: true, spawns: ROWS, fog: FOG, bed: BED, blurb: "A test biome.", inspect: ["A test line."],
  place: {group: "t_fl", weight: 1, radius: [400, 400], half: [70, 70], y: [FL_Y, FL_Y], clip: [-1, -155]}};
installBiomes([GROUP], [biome]);
const terrain = {seed: SEED}, pickFirst = pairs => pairs[0][0], constant = v => () => v;
const [cx, cz] = deepInside(SEED, 150, FL_Y), x0 = cx * 16 + 8, z0 = cz * 16 + 8;
check("a fake biome is there", biomeAt(SEED, x0, FL_Y, z0)?.biome === biome);
check("inside: every row of the biome applies", spawnRows(terrain, x0, FL_Y, z0, constant(0.5)).length === ROWS.length);
check("inside: a floor spot draws a floor kind, a water spot a water kind", biomeSpawn(terrain, x0, FL_Y, z0, pickFirst) === "mite" && biomeSpawn(terrain, x0, FL_Y, z0, pickFirst, true) === "cavefin");
// the world is empty air: lairKeeper and campCrew read blocks whenever their random roll passes (2 in 5 and 1 in 5), and the rolls are not seeded here
check("inside: caveEnemy answers with the biome's kind", caveEnemy({terrain, getBlock: () => 0}, x0, FL_Y, z0, pickFirst) === "mite");
check("an Age has no deep biomes", spawnRows({seed: SEED, age: {}}, x0, FL_Y, z0, constant(0.5)).length === 0 && worldBiomeAt({seed: SEED, age: {}}, x0, FL_Y, z0) === null);
check("above the deep band there is no biome", spawnRows(terrain, x0, 5, z0, constant(0.5)).length === 0);

// along +x from the middle: the first cell outside, and a point far outside
let edge = x0;
while (biomeAt(SEED, edge, FL_Y, z0)) edge++;
const FAR_SEARCH = 4000, MARGIN_STEP = 20, margin = spawnRows(terrain, edge, FL_Y, z0, constant(0.5)); // random 0.5: the margin point lies MARGIN / 2 blocks toward -x, which is inside
check(`margin: just outside the rim only the margin kinds apply (${MARGIN_STEP} blocks)`, MARGIN / 2 === MARGIN_STEP && margin.length === 2 && margin.every(r => r[2].margin), JSON.stringify(margin.map(r => r[0])));
check("margin: a water cell at the margin draws the water margin kind", biomeSpawn(terrain, edge, FL_Y, z0, pickFirst, true, constant(0.5)) === "fish" && biomeSpawn(terrain, edge, FL_Y, z0, pickFirst, false, constant(0.5)) === "glowmoth");
let far = edge, steps = 0;
while (biomeAt(SEED, far - MARGIN - 2, FL_Y, z0) || biomeAt(SEED, far, FL_Y, z0)) { far++; if (++steps > FAR_SEARCH) throw new Error("deep_spawns: no open ground beyond the margin"); }
check(`margin: ${MARGIN} blocks past the rim nothing applies`, spawnRows(terrain, far, FL_Y, z0, constant(0.99)).length === 0 && spawnRows(terrain, far + 200, FL_Y, z0, constant(0.5)).length === 0);

/* ---------- the probe: one read per PROBE_PERIOD, a fog tint that eases in and out ---------- */
{
  let reads = 0;
  const probe = new DeepBiomeProbe(), base = [0.01, 0.02, 0.03], counting = {get seed() { reads++; return SEED; }}; // one `seed` read per biomeAt call
  probe.update(0.016, counting, [x0, FL_Y, z0]);
  check("probe: the first update reads at once", probe.hit?.biome === biome && probe.weight === 1 && reads === 1);
  for (let i = 0; i < 20; i++) probe.update(0.01, counting, [x0, FL_Y, z0]); // 0.2 s more
  check("probe: no second read before PROBE_PERIOD", reads === 1);
  for (let i = 0; i < 6; i++) probe.update(0.01, counting, [x0, FL_Y, z0]);
  check("probe: a second read after PROBE_PERIOD", reads === 2, `${reads} reads, period ${PROBE_PERIOD}`);
  check("probe: the fog tint is still mostly the base after a quarter second", probe.mix > 0 && probe.mix < 0.25, `mix ${probe.mix.toFixed(3)}`);
  for (let i = 0; i < 600; i++) probe.update(0.016, counting, [x0, FL_Y, z0]); // about 10 s
  check("probe: fog reaches the biome's colour", probe.fog(base).every((v, i) => Math.abs(v - FOG[i]) < 0.002), JSON.stringify(probe.fog(base)));
  for (let i = 0; i < 1200; i++) probe.update(0.016, counting, [x0, 5, z0]); // out of the deep, 19 s
  check("probe: fog is back to the very same base array", probe.fog(base) === base && probe.hit === null);
  const age = new DeepBiomeProbe();
  age.update(1, {seed: SEED, age: {}}, [x0, FL_Y, z0]);
  check("probe: an Age never has a hit", age.hit === null && age.fog(base) === base);
  probe.update(0.016, {seed: SEED + 1}, [x0, FL_Y, z0]);
  check("probe: a new world starts again", probe.terrain.seed === SEED + 1 && probe.mix === 0);
}

/* ---------- the ambience bed ---------- */
{
  const calls = [], probe = new DeepBiomeProbe(), fake = {g: {deepBiome: probe}, biomeBed: null, setBed: (I, name, level) => calls.push([name, level])};
  probe.update(1, terrain, [x0, FL_Y, z0]);
  Soundscape.prototype.runBiomeBed.call(fake, {}, 0);
  check("bed: the biome's bed plays at the biome's level", calls.length === 1 && calls[0][0] === BED && calls[0][1] > 0 && fake.biomeBed === BED, JSON.stringify(calls));
  probe.update(1, terrain, [x0, 5, z0]);
  Soundscape.prototype.runBiomeBed.call(fake, {}, 1);
  check("bed: leaving the biome sets its bed to zero", calls.length === 2 && calls[1][0] === BED && calls[1][1] === 0 && fake.biomeBed === null);
  biome.bed = "no_such_bed";
  probe.update(1, terrain, [x0, FL_Y, z0]);
  let threw = "";
  try { Soundscape.prototype.runBiomeBed.call(fake, {}, 2); } catch (e) { threw = e.message; }
  biome.bed = BED;
  check("bed: a bed that does not exist throws", /does not exist/.test(threw), threw);
}

/* ---------- the Places finder ---------- */
{
  const world = new GenWorld(gen), t0 = performance.now(), spot = findBiomeSpot(gen, x0, z0, biome), ms = performance.now() - t0;
  const inside = spot && biomeAt(SEED, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === biome;
  check("places: findBiomeSpot finds a standing spot inside the biome", !!spot && inside && isStandingSpot(world, Math.floor(spot.x), spot.y, Math.floor(spot.z)), `${JSON.stringify(spot)} ${ms.toFixed(0)} ms`);
  let threw = false;
  try { findBiomeSpot(gen, 0, 0, {id: "not_registered"}); } catch { threw = true; }
  check("places: an unregistered biome throws", threw);
}

installBiomes([], []);
console.log(failed ? `${failed} checks FAILED` : "all deep spawn checks passed");
process.exit(failed ? 1 : 0);
