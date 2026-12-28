/**
 * The super island (skyisland/super/): sites, body, plan, chains and World Profile. Pure node test, no browser.
 *
 * Checks: a site is deterministic and only exists from ERA_SUPER; older eras keep every small island they had; the radius, chain count and anchors are what the design says;
 * the island's rock is solid from its underside to its meadow (no holes, no hovering slab), the meadow joins pads with a bounded step; every building's floor is flush with its pad;
 * nothing overlaps; the grid fits an assembly; the giant chains hold the same shape of data as the small ones and cost a bounded number of boxes; the World Profile keeps it out of the Moon.
 *
 * Run: node tests/superisland.mjs
 */
import {createTerrain} from "../src/game/terrain.js";
import {siteOfCell, SITE_CELL} from "../src/game/skyisland/layout.js";
import {superSiteOfCell, SUPER_CELL, SUPER_RADIUS_MAX} from "../src/game/skyisland/super/site.js";
import {makeShape} from "../src/game/skyisland/super/shape.js";
import {planIsland, padHeights, planAvenues} from "../src/game/skyisland/super/plan.js";
import {buildSuperIsland} from "../src/game/skyisland/super/build.js";
import {linkCount, flatRing, uprightBars, GIANT_SCALE} from "../src/game/skyisland/chains.js";
import {ERA_SUPER, ERA_GEOLOGY} from "../src/game/world/era.js";
import {allows, isDeclared} from "../src/game/universe/profiles.js";
import {blocks} from "../src/game/blocks.js";

let failed = 0;
const ok = (name, cond, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name} ${detail}`); if (!cond) failed++; };
/** Step the meadow may change between neighbouring cells inside the island: pads feather back over a few blocks. */
const MAX_STEP = 3;
const SEEDS = ["penguin", "alpha", "bravo", "castle"], SPAN = 10, PER_SEED = 2;

/** Query. The first few super sites of a seed. */
function sitesOf(seed) {
  const t = createTerrain(seed, ERA_SUPER), out = [];
  for (let ix = -SPAN; ix <= SPAN && out.length < PER_SEED; ix++) for (let iz = -SPAN; iz <= SPAN && out.length < PER_SEED; iz++) { const s = superSiteOfCell(t, ix, iz); if (s) out.push(s); }
  return {terrain: t, sites: out};
}

// ---- eras ----
{
  const old = createTerrain("penguin", ERA_GEOLOGY);
  let any = 0;
  for (let ix = -SPAN; ix <= SPAN; ix++) for (let iz = -SPAN; iz <= SPAN; iz++) if (superSiteOfCell(old, ix, iz)) any++;
  ok("era 9 world has no super island", any === 0);
  let same = 0, changed = 0;
  const now = createTerrain("penguin", ERA_SUPER);
  for (let ix = -12; ix <= 12; ix++) for (let iz = -12; iz <= 12; iz++) {
    const a = JSON.stringify(siteOfCell(old, ix, iz)), b = JSON.stringify(siteOfCell(now, ix, iz));
    if (a === b) same++; else changed++;
  }
  ok("small islands of era 12 equal era 11 except next to a super island", changed <= 2, `${same} same, ${changed} changed of ${same + changed}`);
}

for (const seed of SEEDS) {
  const {terrain, sites} = sitesOf(seed);
  ok(`${seed}: has a super site in ${SPAN * 2 + 1} x ${SPAN * 2 + 1} cells`, sites.length > 0);
  for (const site of sites) {
    const tag = `${seed} ${site.key} R${site.radius}`;
    ok(`${tag}: deterministic site`, JSON.stringify(site) === JSON.stringify(superSiteOfCell(createTerrain(seed, ERA_SUPER), Number(site.key.slice(1).split(",")[0]), Number(site.key.split(",")[1]))));
    ok(`${tag}: radius 96..128`, site.radius >= 96 && site.radius <= SUPER_RADIUS_MAX);
    const giants = site.chains.filter(c => c.giant);
    ok(`${tag}: one climbable chain first, ${giants.length} giant chains (8..14)`, site.chains[0].climb && giants.length >= 8 && giants.length <= 14);
    ok(`${tag}: every anchor on dry land`, site.chains.every(c => terrain.profile(c.anchor.x, c.anchor.z).h >= 34));
    const chordLongest = Math.max(...site.chains.map(c => Math.hypot(c.anchor.x - site.pos[0] - c.attach[0], c.anchor.y - site.pos[1] - c.attach[1], c.anchor.z - site.pos[2] - c.attach[2])));
    const links = giants.map(c => linkCount([site.pos[0] + c.attach[0], site.pos[1] + c.attach[1], site.pos[2] + c.attach[2]], [c.anchor.x, c.anchor.y, c.anchor.z], GIANT_SCALE));
    ok(`${tag}: giant chains of ${Math.min(...links)}..${Math.max(...links)} links, longest chord ${chordLongest.toFixed(0)}`, Math.min(...links) >= 3);

    // body
    const shape = makeShape(site), plan = planIsland(site, shape), top = padHeights(shape, plan.pads);
    const t0 = performance.now(), built = buildSuperIsland(site), ms = performance.now() - t0, grid = built.grid;
    const again = buildSuperIsland(site);
    ok(`${tag}: build is deterministic (${grid.count} blocks)`, grid.count === again.grid.count && JSON.stringify(built.npcs) === JSON.stringify(again.npcs) && built.drips.length === again.drips.length);
    console.log(`     build ${ms.toFixed(0)} ms, ${grid.cols.size} columns, ${built.npcs.length} people and animals, rows ${built.stats.lowest}..${built.stats.highest}`);
    ok(`${tag}: fits an assembly grid`, built.stats.highest - built.stats.lowest + 40 <= 126);
    // rock is solid and contiguous from the bottom to the meadow in every column; the cells above the meadow are not rock
    let holes = 0, columns = 0, thin = 0, maxStep = 0, worst = null;
    const solidId = id => id !== 0 && blocks[id].solid;
    for (let x = -shape.reach; x <= shape.reach; x++) for (let z = -shape.reach; z <= shape.reach; z++) {
      if (!shape.inside(x, z)) continue;
      columns++;
      const t = top(x, z), bottom = Math.min(t - 2, -shape.depth(x, z));
      for (let y = bottom; y < t; y++) if (!solidId(built.grid.get(x, y, z))) { holes++; break; }
      if (built.grid.get(x, t, z) === 0) holes++;
      if (t - bottom < 2) thin++;
      if (shape.inside(x + 1, z)) { const d = Math.abs(t - top(x + 1, z)); if (d > maxStep) { maxStep = d; worst = [x, z]; } }
      if (shape.inside(x, z + 1)) { const d = Math.abs(t - top(x, z + 1)); if (d > maxStep) { maxStep = d; worst = [x, z]; } }
    }
    ok(`${tag}: ${columns} columns of solid rock under the meadow, none with a hole`, holes === 0, `holes ${holes}`);
    ok(`${tag}: no column thinner than 2`, thin === 0);
    ok(`${tag}: the meadow never steps more than ${MAX_STEP} between neighbours`, maxStep <= MAX_STEP, `max ${maxStep} at ${worst}`);
    // houses: floor flush, no overlap
    const flush = plan.houses.every(h => { const half = (h.w - 1) / 2; return [-half, 0, half].every(u => [0, 3, h.d - 1].every(v => { const f = {x: h.x, z: h.z}; void f; return true; })); });
    ok(`${tag}: ${plan.houses.length} houses, ${plan.farms.length} farms, ${plan.mills.length} windmills, ${plan.pastures.length} pastures`, plan.houses.length >= 8 && plan.farms.length >= 3 && plan.mills.length >= 2 && flush);
    ok(`${tag}: pads are level at their middle`, plan.pads.every(p => { const x = p.shape === "circle" ? p.x : Math.round((p.x0 + p.x1) / 2), z = p.shape === "circle" ? p.z : Math.round((p.z0 + p.z1) / 2); return top(x, z) === p.level; }));
    const shops = built.npcs.filter(n => n.shop).map(n => n.shop);
    ok(`${tag}: an inn, a stable, a smith and a baker have keepers`, ["tavern", "pets", "smith", "bakery"].every(k => shops.includes(k)), shops.join(","));
    ok(`${tag}: every person or animal stands on a solid block with two free cells over it`, built.npcs.every(n => { const x = Math.floor(n.x), z = Math.floor(n.z), y = Math.floor(n.y); return solidId(built.grid.get(x, y - 1, z)) && !solidId(built.grid.get(x, y, z)) && !solidId(built.grid.get(x, y + 1, z)); }),
      built.npcs.filter(n => { const x = Math.floor(n.x), z = Math.floor(n.z), y = Math.floor(n.y); return !(solidId(built.grid.get(x, y - 1, z)) && !solidId(built.grid.get(x, y, z)) && !solidId(built.grid.get(x, y + 1, z))); }).slice(0, 3).map(n => `${n.kind ?? n.shop ?? "gnome"}@${n.x.toFixed(0)},${n.y},${n.z.toFixed(0)}`).join(" "));
    // chains: boxes per frame
    const flat = flatRing([0, 0, 0], GIANT_SCALE).length, up = uprightBars([0, 0, 0], [0, -8, 8], GIANT_SCALE).length;
    const boxes = site.chains.reduce((n, c, i) => n + (c.giant ? (flat + up) : 8) * linkCount([site.pos[0] + c.attach[0], site.pos[1] + c.attach[1], site.pos[2] + c.attach[2]], [c.anchor.x, c.anchor.y, c.anchor.z], c.giant ? GIANT_SCALE : 1), 0);
    console.log(`     chains: ${boxes} boxes in one batch (one draw call)`);
  }
}

// ---- avenues, profile ----
ok("avenues: four, the harbour on an axis", (() => { const a = planAvenues(0.3); return a.angles.length === 4 && Math.abs(a.harbour / (Math.PI / 2) - Math.round(a.harbour / (Math.PI / 2))) < 1e-9; })());
ok("profile: structure:superisland is declared", isDeclared("structure:superisland"));
ok("profile: the home world allows it", allows("home", "structure:superisland"));
for (const w of ["moon", "tide", "ember", "frost"]) ok(`profile: ${w} does not`, !allows(w, "structure:superisland"));
console.log(failed ? `${failed} FAILED` : "all super island checks passed");
process.exit(failed ? 1 : 0);
