// The live plan after the year the world was drawn at: the runtime lays a new plan from every state the sim sends (runtime.js take), with the lot ledger of the plan before and the ground's say
// (water, cliffs) as the world has it. For all four sims, on the flat Frontier and on the Varied Land, YEARS sim years on (a sim year is 12 days; a plan every STEP_DAYS days) the plan must
// be made without throwing, no lot may move or change size, no two lots of ANY towns may touch (a lot's own one-block margin counts), no lot may have a cell in water, and the ledger of a town
// may not pile up plots (sims v3 and v6 list no buildings: a ledger that cannot find a building in its parcel gives it a new one every plan, and the old ones turn into plots).
// Run: node tests/frontier_replan.mjs   (YEARS=3 by default, SIMS=v7,v8)
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {DEMO, SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, levelLots} from "../src/game/frontier/world/paint.js";
import {rectsMeet} from "../src/game/frontier/world/graveground.js";
const {createAgeTerrain} = await import("../src/game/ages/terrainAge.js"), {ageSeed} = await import("../src/game/ages/catalog.js");

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const YEARS = Number(process.env.YEARS ?? 3), SIMS = (process.env.SIMS ?? SIM_CHOICES.join(",")).split(","), STEP_DAYS = 3;
/** The most entries a town's ledger may hold beyond the parcels its year-100 plan had, per sim year run: the sim grows by a few buildings a year, not by a plot for every building every plan. Not approved by owner. */
const GROWTH_PER_YEAR = 12;
const key = l => [l.x0, l.z0, l.x1, l.z1].join();
const touch = (a, b) => a.x0 <= b.x1 + 1 && b.x0 <= a.x1 + 1 && a.z0 <= b.z1 + 1 && b.z0 <= a.z1 + 1; // the margin of one block between two lots

for (const simId of SIMS) {
  for (const land of [false, true]) {
    const label = `${simId} ${land ? "Varied Land" : "flat Frontier"}`;
    const T = land ? createAgeTerrain(ageSeed("frontier", simId + ":land")) : null, base = land ? T.frontierPlan : PLANS[simId], ground = land ? T.frontierGround : makeGround(base);
    const site = land ? T.frontierSite : {blocked: ground.waterAt, wet: ground.waterAt}, paths = land ? base.paths : null;
    const sim = createDemoSim(simId, DEMO.seed, base.simOptions), perYear = sim.snapshot().daysPerYear, ledgers = new Map(), first = new Map();
    sim.step(DEMO.years * perYear);
    let plans = 0, moved = 0, touching = 0, wet = 0, graveMoved = 0, graveHit = 0, thrown = null, startEntries = null, example = ""; const graves = new Map();
    for (let d = 0; d <= YEARS * perYear && !thrown; d += STEP_DAYS) {
      if (d) sim.step(STEP_DAYS);
      let plan;
      try { plan = worldPlan(sim.snapshot(), paths, site, ledgers); } catch (e) { thrown = `day ${d}: ${e.message}`; break; }
      if (land) levelLots(plan, ground);
      plans++;
      if (startEntries === null) startEntries = new Map([...ledgers].map(([id, l]) => [id, l.entries.length]));
      const all = [];
      for (const t of plan.towns) { // the graveyard of a town is chosen once and no lot of its growing town comes onto it
        if (!graves.has(t.id)) graves.set(t.id, t.grave.join()); else if (graves.get(t.id) !== t.grave.join()) graveMoved++;
        if (t.lots.some(l => rectsMeet(t.grave, [l.x0, l.z0, l.x1, l.z1], 1) || (l.heap && rectsMeet(t.grave, l.heap, 1)))) { graveHit++; example ||= `grave hit ${t.name} day ${d}`; }
      }
      for (const t of plan.towns) t.lots.forEach((lot, i) => {
        const k = `${t.id}:${ledgers.get(t.id).slots[i]}`;
        if (!first.has(k)) first.set(k, key(lot)); else if (first.get(k) !== key(lot)) moved++;
        all.push({...lot, town: t.name});
        if (!/^ruin/.test(lot.kind)) { let inWater = false; for (let x = lot.x0; x <= lot.x1 && !inWater; x++) for (let z = lot.z0; z <= lot.z1; z++) if (ground.waterAt(x, z)) { inWater = true; break; } if (inWater) { wet++; example ||= `wet ${t.name} ${lot.kind}@${lot.x0},${lot.z0} day ${d}`; } }
      });
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (touch(all[i], all[j])) { touching++; example ||= `touch ${all[i].town}:${all[i].kind}@${all[i].x0},${all[i].z0} ${all[j].town}:${all[j].kind}@${all[j].x0},${all[j].z0} day ${d}`; }
    }
    check(thrown === null, `${label}: a plan is made every ${STEP_DAYS} days for ${YEARS} years (${plans} plans${thrown ? ", threw " + thrown : ""})`);
    check(moved === 0, `${label}: no lot moved or changed its size (${moved} moves)`);
    check(touching === 0, `${label}: no two lots of any towns touch (${touching} touching${example ? ", e.g. " + example : ""})`);
    check(wet === 0, `${label}: no lot has a cell in water (${wet} sightings)`);
    check(graveMoved === 0 && graveHit === 0, `${label}: no graveyard moved and no lot or heap comes onto one (${graveMoved} moves, ${graveHit} hits)`);
    const grown = [...ledgers].filter(([id, l]) => l.entries.length > startEntries.get(id) + GROWTH_PER_YEAR * YEARS);
    check(grown.length === 0, `${label}: no ledger piles up parcels (${grown.map(([id, l]) => `town ${id}: ${startEntries.get(id)} -> ${l.entries.length}`).join(", ")})`);
  }
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
