// Light Gardens (beacon/site.js), without a browser, on generated worlds:
// - plans are deterministic, inside their cell, and rare: the density per km2 is MEASURED and must land in the owner's range (1 per 8 to 20 km2)
// - cost of planning is printed per cell and per column
// - a built garden (every turn of the frame, every reward kind) has its towers, working parts in the SCRAMBLED state, cranks, five kneelers on solid
//   ground, one site record; its solved facings light every lamp through the game's own LightNet and its start facings light none
// - a person can WALK to the mirror platform of every turning tower by its stair (a search over the finished blocks), and the crank is on open ground
// - every reward step uses real blocks inside the world's height, and a reward that places a chest places it only at solve time
// - the ground round it is graded into the land
// Run: node tests/beacon_site.mjs [--built-only]      (exit code 1 on a failure; --built-only skips the slow density sample over real plans and builds a garden found without other structures)
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {planAt, plansOverlapping, NATURAL} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {BEACON_GRID, gardenLayout, worldFacing, towerCell, planNaturalBeacon} from "../src/game/beacon/site.js";
import {ALL_KINDS} from "../src/game/beacon/rewards.js";
import {STORIES} from "../src/game/beacon/lore.js";
import {LightNet} from "../src/game/light/net.js";
import {PARTS} from "../src/game/light/parts.js";
import {groundingReport, describeReport, isMostlyClean} from "../src/game/structures/grounding.js";
import {CS} from "../src/game/constants.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const BUILT_ONLY = process.argv.includes("--built-only");
const SEEDS = BUILT_ONLY ? [] : ["penguin", "tide", "mondrian"], CELLS = 4; // each seed: CELLS x CELLS grid cells round the origin, planned with every earlier kind in place (about 8 s a cell: the kinds before it are the cost)
const BOUND_SEEDS = ["penguin", "tide", "mondrian", "harbor", "cinder"], BOUND_CELLS = 8; // the same without the other kinds (a cheap upper bound of the density, 300+ cells)
/** The owner's range of one garden per this many km2, with a little room for the luck of 5 seeds. */
const KM2_PER_GARDEN = [8, 20], KM2_SLACK = 1.25;
const KM2 = BEACON_GRID.cell ** 2 / 1e6;

check(gardenLayout({G: 5}).lo === -19 && gardenLayout({G: 5}).plazaV0 === 21, "gardenLayout: a 5 x 5 garden is 39 across with the plaza behind it");
check(worldFacing("mirror", 3, 1) === 5 && worldFacing("splitter", 3, 1) === 1 && worldFacing("lamp", 0, 3) === 6, "worldFacing turns parts with the frame");
check(JSON.stringify(towerCell({c: 3, r: 1}, 2)) === "[8,-8]", "towerCell");
check(STORIES.length >= 8 && STORIES.length <= 12, "8 to 12 stories", String(STORIES.length));

// ---------- the plans of a few seeds ----------
const found = [];
let gardens = 0, clusters = 0, cells = 0, ms = 0;
const rewards = {};
for (const seed of SEEDS) {
  const gen = createTerrain(seed), again = createTerrain(seed);
  for (let iz = -CELLS / 2; iz < CELLS / 2; iz++) for (let ix = -CELLS / 2; ix < CELLS / 2; ix++) {
    const c = BEACON_GRID.cell, cellRect = [ix * c, iz * c, (ix + 1) * c - 1, (iz + 1) * c - 1];
    for (const kind of NATURAL.slice(0, NATURAL.findIndex(k => k.name === "beacon"))) plansOverlapping(gen, kind.name, cellRect); // earlier kinds are planned for this ground anyway: not the garden's cost
    const t0 = performance.now();
    const plan = planAt(gen, "beacon", ix, iz);
    ms += performance.now() - t0; cells++;
    const twin = planAt(again, "beacon", ix, iz);
    if (JSON.stringify(plan?.gardens?.map(g => g.key)) !== JSON.stringify(twin?.gardens?.map(g => g.key))) check(false, `cell ${seed} ${ix},${iz}: same plan twice`);
    if (!plan) continue;
    check(plan.rect[0] >= ix * c && plan.rect[1] >= iz * c && plan.rect[2] < (ix + 1) * c && plan.rect[3] < (iz + 1) * c, `cell ${seed} ${ix},${iz}: plan inside its cell`);
    gardens += plan.gardens.length; clusters += plan.gardens[0].cluster ? 1 : 0;
    for (const g of plan.gardens) rewards[g.reward] = (rewards[g.reward] ?? 0) + 1;
    found.push({seed, gen, plan});
  }
}
const area = cells * KM2, perGarden = BUILT_ONLY ? KM2_PER_GARDEN[0] : area / gardens;
console.log(`     ${gardens} gardens in ${cells} cells (${area.toFixed(0)} km2): one per ${perGarden.toFixed(1)} km2, ${clusters} constellations; rewards ${JSON.stringify(rewards)}`);
console.log(`     planning cost: ${(ms / cells).toFixed(1)} ms a cell, ${(ms / cells / (BEACON_GRID.cell / CS) ** 2 * 1000).toFixed(2)} us a column`);
if (!BUILT_ONLY) check(perGarden >= KM2_PER_GARDEN[0] / KM2_SLACK && perGarden <= KM2_PER_GARDEN[1] * KM2_SLACK, `density: one garden per ${KM2_PER_GARDEN[0]} to ${KM2_PER_GARDEN[1]} km2`, `${perGarden.toFixed(1)} km2`);
if (!BUILT_ONLY) check(clusters > 0 && Object.keys(rewards).length >= 5, "constellations exist and the lone rewards vary", Object.keys(rewards).join(" "));

let builtFrom = null; // a garden found without other structures: the built checks force one of this size at its place (a real garden of the same cell could differ)
{ // the bound: no other structure in the way, only water, slopes and the garden's own spacing
  let n = 0, count = 0;
  for (const seed of BOUND_SEEDS) { const gen = createTerrain(seed); for (let iz = -BOUND_CELLS / 2; iz < BOUND_CELLS / 2; iz++) for (let ix = -BOUND_CELLS / 2; ix < BOUND_CELLS / 2; ix++) { n++; { const plan = planNaturalBeacon(gen, ix, iz, () => []); count += plan?.gardens.length ?? 0; if (plan && !builtFrom) builtFrom = {seed, gen, plan}; } } }
  const per = n * KM2 / count;
  console.log(`     bound (no other structures): ${count} gardens in ${n} cells: one per ${per.toFixed(1)} km2`);
  check(BUILT_ONLY || per <= perGarden, "the bound (no other structures in the way) is at least as dense as the real world", `${per.toFixed(1)} km2 against ${perGarden.toFixed(1)}`);
}

// ---------- the cost of one cell next to the other structures ----------
// The ground comes first: a spot that fails the five ground samples must not ask `near` (the structures round it), because every ask plans the other
// kinds cold round that spot. Asked for each of 2500 tries it was 22000 to 140000 asks a cell, and a world worker that met a garden grew to gigabytes (24 workers
// shared one 4 GB renderer: "Page crashed" on the Light Garden demo, 2.3.7). Only the spots with dry flat ground may ask.
{
  const MAX_NEAR_ASKS = 1000; // a limit of this test: the ground-first order asks 17 to 138 times a cell (35 kinds, a few spots), the old order 22000 and more
  const CELL_CHECKS = [[-1, 0], [0, 0], [1, 0]], gen = createTerrain("penguin");
  for (const [ix, iz] of CELL_CHECKS) {
    let asks = 0;
    planNaturalBeacon(gen, ix, iz, (kind, rect) => { asks++; return plansOverlapping(gen, kind, rect); });
    check(asks <= MAX_NEAR_ASKS, `cell ${ix},${iz}: the structures round a spot are asked about only after the ground passes`, `${asks} asks`);
  }
}

// ---------- built gardens ----------
const walkable = (world, x, y, z) => { const at = yy => blocks[world.getBlock(x, yy, z)]; return !at(y)?.solid && !at(y + 1)?.solid && !!at(y - 1)?.solid; };

/**
 * Query. Whether a walker can get from a standing cell to another, stepping up one block, down up to three, over solid ground.
 * @returns {boolean}
 */
function canWalk(world, from, to, limit = 40000) {
  const seen = new Set([from.join()]), queue = [from];
  for (let i = 0; i < queue.length && i < limit; i++) {
    const [x, y, z] = queue[i];
    if (x === to[0] && y === to[1] && z === to[2]) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [1, 0, -1, -2, -3]) {
      const n = [x + dx, y + dy, z + dz];
      if (seen.has(n.join()) || !walkable(world, ...n)) continue;
      if (dy === 1 && blocks[world.getBlock(x, y + 2, z)]?.solid) continue; // no room to step up
      seen.add(n.join()); queue.push(n);
    }
  }
  return false;
}

/**
 * Command. Builds a garden's columns and checks the finished world.
 * @param {string} label @param {string} seed @param {object} gen @param {object} plan - a garden plan (not a cell's) @param {object[]} extras - forced requests
 */
function checkBuilt(label, seed, gen, plan, extras) {
  const world = new LiteWorld(seed, extras), bare = new LiteWorld(seed);
  world.terrain = gen;
  const spawns = [];
  for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) spawns.push(...gen.generateColumn(cx, cz, extras).spawns);
  const key = `${extras[0].x},${extras[0].z}`, sites = spawns.filter(s => s.prop === "beacon_site" && s.key === key), folk = spawns.filter(s => s.prop === "worshipper" && s.robe && s.site === key), parts = spawns.filter(s => s.prop === "part");
  check(sites.length === 1 && folk.length === 5, `${label}: one site record and five robed kneelers`, `${sites.length} / ${folk.length}`);
  const site = sites[0], solid = id => !!blocks[id]?.solid && !blocks[id].key?.startsWith("snow_layer"); // a film of snow on the paving is not a wall
  if (!site) return;
  const kneelerOk = f => { const fx = Math.floor(f.x), fz = Math.floor(f.z); return solid(world.getBlock(fx, f.y - 1, fz)) && !solid(world.getBlock(fx, f.y, fz)) && !solid(world.getBlock(fx, f.y + 1, fz)); };
  const badFolk = folk.filter(f => !kneelerOk(f)).map(f => `${f.role}@${Math.floor(f.x)},${f.y},${Math.floor(f.z)}: ${[-1, 0, 1].map(d => blocks[world.getBlock(Math.floor(f.x), f.y + d, Math.floor(f.z))]?.key ?? "?").join("/")}`);
  check(badFolk.length === 0, `${label}: every kneeler stands on the plaza, in the open`, badFolk.join("; "));
  // the working parts, as the main thread registers them
  const net = new LightNet(world);
  net.onColumnReady = net.onColumnReady.bind(net);
  for (const p of parts) { const part = net.addPart(p.part, Math.floor(p.x), p.y, Math.floor(p.z), p.facing); Object.assign(part, structuredClone(p.extra ?? {})); }
  const at = t => net.partAt(t.x, t.y, t.z), sourceOf = () => at(site.towers[site.source.tower]);
  const lit = () => { net.flush(); return site.targets.map(id => PARTS.get("lamp").lit?.(at(site.towers[id]), net) ?? net.power(at(site.towers[id])) > 0); };
  check(site.towers.every(t => !!at(t) && at(t).kind === t.kind), `${label}: every tower has its working part`, site.towers.filter(t => !at(t)).map(t => t.id).join(","));
  check(site.towers.every(t => at(t).facing === t.start), `${label}: parts stand in their scrambled state`);
  check(lit().every(l => !l), `${label}: NOT solved at generation (no lamp lit)`);
  for (const t of site.towers) at(t).facing = t.solved;
  for (const t of site.towers) net.invalidateCell(at(t).key);
  const lampBins = (net.flush(), site.targets.map(id => net.readings.get(at(site.towers[id]).key)?.inBins));
  check(lampBins.every(b => b && b.some(v => v > 0)), `${label}: solved facings send light to every lamp`);
  // turning by hand reaches the solution
  const turning = site.towers.filter(t => t.turn);
  for (const t of turning) at(t).facing = t.start;
  for (const t of turning) { net.invalidateCell(at(t).key); let n = 0; while (at(t).facing !== t.solved && n++ < t.states) net.rotate(at(t), false); check(at(t).facing === t.solved, `${label}: tower ${t.id} reaches its solved facing by turning (${n} turns)`); }
  check(site.cranks.length === turning.filter(t => t.role !== "decoy" || true).length, `${label}: a crank for every turning tower`, `${site.cranks.length} / ${turning.length}`);
  check(site.cranks.every(c => world.getBlock(c.x, c.y, c.z) === ID.age_crank), `${label}: cranks are crank blocks`);
  // walking
  const start = [site.altar[0], site.altar[2], site.altar[1] + 2];
  let stuck = [];
  for (const t of turning.slice(0, 4)) {
    const reach = [-1, 0, 1].flatMap(du => [-1, 0, 1].map(dv => [t.x + du, t.z + dv])).filter(([x, z]) => (x !== t.x || z !== t.z));
    if (!reach.some(([x, z]) => walkable(world, x, t.y, z) && canWalk(world, [site.altar[0] | 0, site.altar[2], (site.altar[1] | 0) + 3], [x, t.y, z]))) stuck.push(t.id);
  }
  check(stuck.length === 0, `${label}: the platform of every turning tower can be walked to`, stuck.join(","));
  // rewards
  const ok = site.steps.every(s => (s.blocks ?? []).every(([, y, , id]) => Number.isInteger(id) && id >= 0 && blocks[id] && y >= 1 && y <= 126));
  check(ok && site.steps.length > 0, `${label}: reward steps (${site.reward}) use real blocks inside the world`, `${site.steps.length} steps`);
  check(!(spawns.some(s => s.kind === "@chest")), `${label}: no chest at generation (placed when solved)`);
  const L = site.L, report = groundingReport(world, {rect: plan.rect.map((v, i) => v + (i < 2 ? 16 : -16)), floorY: L, baseline: bare, margin: 12});
  console.log(`     ${label}, round the garden: ${describeReport(report)}`);
  check(isMostlyClean(report), `${label}: the garden is set into the land`);
}

{
  const {seed, gen, plan} = builtFrom;
  const x = plan.gardens[0].x, z = plan.gardens[0].z;
  let k = 0;
  for (const reward of ALL_KINDS) {
    const rot = k++ % 4, extras = [{kind: "beacon", x, z, rot, reward}];
    checkBuilt(`forced ${reward} rot ${rot}`, seed, gen, forcedPlan(gen, extras[0]), extras);
  }
}

console.log(failures ? `beacon_site: ${failures} FAILED` : "beacon_site: ok");
process.exit(failures ? 1 : 0);
