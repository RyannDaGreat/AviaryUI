// Ring gate ruins (structures/gateruin.js), without a browser, on generated worlds:
// - plans are deterministic, rare, inside their cell, and cheap to ask for (cost per cell is printed)
// - a built ruin holds a COMPLETE working gate (gates/frame.js reads it from the blocks) and a dialer beside it, at each of the four turns
// - the ground round it is graded into the land (no floating plaza, no wall, no pit)
// Run: node tests/gate_ruin.mjs      (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {planAt, NATURAL, plansOverlapping, structuresIn} from "../src/game/structures.js";
import {GATE_RUIN_GRID, ruinSite} from "../src/game/structures/gateruin.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {groundingReport, describeReport, isMostlyClean} from "../src/game/structures/grounding.js";
import {findGate} from "../src/game/gates/frame.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const SEEDS = ["penguin", "tide", "mondrian", "garden", "ember"], CELLS = 4; // each seed: CELLS x CELLS grid cells round the origin

const found = [];
for (const seed of SEEDS) {
  const gen = createTerrain(seed), again = createTerrain(seed);
  let n = 0, ms = 0;
  for (let iz = -CELLS / 2; iz < CELLS / 2; iz++) for (let ix = -CELLS / 2; ix < CELLS / 2; ix++) {
    const c = GATE_RUIN_GRID.cell, cellRect = [ix * c, iz * c, (ix + 1) * c - 1, (iz + 1) * c - 1];
    for (const kind of NATURAL.slice(0, NATURAL.findIndex(k => k.name === "gate_ruin"))) plansOverlapping(gen, kind.name, cellRect); // earlier kinds are planned for this ground anyway: not the ruin's cost
    const t0 = performance.now();
    const plan = planAt(gen, "gate_ruin", ix, iz);
    ms += performance.now() - t0;
    const twin = planAt(again, "gate_ruin", ix, iz);
    check(JSON.stringify(plan?.centre) === JSON.stringify(twin?.centre) && plan?.view?.yaw === twin?.view?.yaw, `cell ${seed} ${ix},${iz}: same plan twice`);
    if (!plan) continue;
    n++;
    const [x0, z0, x1, z1] = plan.rect;
    check(x0 >= ix * c && z0 >= iz * c && x1 < (ix + 1) * c && z1 < (iz + 1) * c, `cell ${seed} ${ix},${iz}: plan inside its cell`);
    found.push({seed, gen, plan});
  }
  const cells = CELLS * CELLS;
  console.log(`     ${seed}: ${n} ruins in ${cells} cells, ${ms.toFixed(0)} ms for all plans (${(ms / cells).toFixed(1)} ms a cell)`);
}
check(found.length >= 3, "ruins exist, but rarely", `${found.length} in ${SEEDS.length * CELLS * CELLS} cells`);
check(found.length <= SEEDS.length * CELLS * CELLS * GATE_RUIN_GRID.chance, "no more than one per cell, at the grid's chance");

/**
 * Command. Builds a ruin's columns and checks the finished world: a complete gate the dialer finds, the dialer, the grade.
 * @param {string} label @param {string} seed @param {object} gen @param {object} plan @param {object[]} extras - forced requests
 */
function checkBuilt(label, seed, gen, plan, extras) {
  const [x, z] = plan.centre, L = plan.view.y - 1, world = new LiteWorld(seed, extras), bare = new LiteWorld(seed);
  world.terrain = gen;
  const kindAt = (px, py, pz) => { const id = world.getBlock(px, py, pz), d = blocks[id]; return id === ID.gate_ring ? "ring" : d.liquid ? "liquid" : d.solid ? "solid" : "open"; };
  const cells = [];
  for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) cells.push(gen.generateColumn(cx, cz, extras));
  // find the dialer in the plan's rectangle
  let dialer = null;
  for (let py = L - 1; py <= L + 2 && !dialer; py++) for (let pz = z - 8; pz <= z + 8 && !dialer; pz++) for (let px = x - 8; px <= x + 8; px++) if (world.getBlock(px, py, pz) === ID.gate_dialer) { dialer = [px, py, pz]; break; }
  check(!!dialer, `${label}: a Gate Dialer stands on the plaza`, String(dialer));
  const gate = dialer && findGate(kindAt, dialer);
  check(gate?.status.complete === true, `${label}: the dialer finds a complete gate (13 ring, clear inside, solid floor)`, gate && JSON.stringify(gate.status));
  check(gate && gate.origin[1] === L, `${label}: the gate's floor row is the plaza level`, gate && `origin y ${gate.origin[1]} vs ${L}`);
  const report = groundingReport(world, {rect: plan.rect.map((v, i) => v + (i < 2 ? 16 : -16)), floorY: L, baseline: bare, margin: 12});
  console.log(`     ${label}, round the plaza: ${describeReport(report)}`);
  check(isMostlyClean(report), `${label}: the ruin is set into the land`);
}

{
  const {seed, gen, plan} = found[0];
  checkBuilt("natural", seed, gen, plan, []);
  const STEP = 24, x = plan.centre[0]; // forced ruins go where the ground is dry and flat and clear of every natural structure (as natural ones), half a cell from the natural one so the two do not overlap
  const clearOfStructures = (px, pz) => [0, 1, 2, 3].every(rot => !structuresIn(gen, forcedPlan(gen, {kind: "gate_ruin", x: px, z: pz, rot}).rect).length); // a vault or lab under the plaza is a wall the ruin did not make
  let z = plan.centre[1] + GATE_RUIN_GRID.cell / 2;
  while (!ruinSite(gen, x, z) || !clearOfStructures(x, z)) z += STEP;
  for (let rot = 0; rot < 4; rot++) {
    const extras = [{kind: "gate_ruin", x, z, rot}];
    checkBuilt(`forced rot ${rot}`, seed, gen, forcedPlan(gen, extras[0]), extras);
  }
}

console.log(failures ? `gate_ruin: ${failures} FAILED` : "gate_ruin: ok");
process.exit(failures ? 1 : 0);
