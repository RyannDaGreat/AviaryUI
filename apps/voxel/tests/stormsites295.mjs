// Storm places (lightrods/stormsites.js): forced labs, towers and rod fields built on generated worlds; natural plans are rare, era gated and deterministic.
// Checks: the plan has rods with tips, the note spots hold story_note blocks that stormNoteAt answers, the lab has a patched table, the tower has an orb,
// no block is an unknown id, the plans of older eras are null, natural plans repeat.
// Run: node tests/stormsites295.mjs      (exit code 1 on a failed check)
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {planAt} from "../src/game/structures.js";
import {STORM_TYPES, STORM_GRID} from "../src/game/lightrods/stormsites.js";
import {stormNoteAt} from "../src/game/lightrods/stormnotes.js";
import {ERA_STORMS} from "../src/game/world/era.js";
import {noteKey} from "../src/game/landmarks/common.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const SEEDS = ["penguin", "tide", "mondrian"], CELLS = 3;

for (const seed of SEEDS) {
  const gen = createTerrain(seed);
  for (const {key} of STORM_TYPES) {
    const req = {kind: "stormwork", type: key, x: 0, z: 0}, label = `${seed} ${key}`;
    const plan = forcedPlan(gen, req), world = new LiteWorld(seed, [req]);
    world.terrain = gen;
    for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) gen.generateColumn(cx, cz, [req]);
    const count = {rod: 0, lightning_rod: 0, rod_pole: 0, patch_table: 0, storm_orb: 0, lab_coil: 0, story_note: 0}, bad = [];
    for (let y = 1; y < 126; y++) for (let z = plan.rect[1]; z <= plan.rect[3]; z++) for (let x = plan.rect[0]; x <= plan.rect[2]; x++) {
      const id = world.getBlock(x, y, z), k = blocks[id]?.key;
      if (id === undefined || !blocks[id]) { bad.push(`${x},${y},${z}:${id}`); continue; }
      if (k in count) count[k]++;
      if (k === "story_note") {
        if (!plan.notes.has(noteKey(x, y, z))) bad.push(`note without text at ${x},${y},${z}`);
      }
    }
    check(bad.length === 0, `${label}: every block real, every story note has text`, bad.slice(0, 3).join("; "));
    check(count.lightning_rod > 0, `${label}: has lightning rods`, JSON.stringify(count));
    if (key === "lab") check(count.patch_table === 1 && count.lab_coil > 0, `${label}: one patched table and coils`);
    if (key === "stormtower") check(count.storm_orb === 1, `${label}: one storm orb`);
    check(plan.notes.size === count.story_note, `${label}: note spots match placed notes`, `${plan.notes.size} / ${count.story_note}`);
  }
}

// natural plans
let found = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed, ERA_STORMS), old = createTerrain(seed, ERA_STORMS - 1);
  let oldFound = 0;
  for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const a = planAt(gen, "stormwork", ix, iz), b = planAt(gen, "stormwork", ix, iz);
    if (a) { found++; check([...a.notes].every(([k, v]) => { const [x, y, z] = k.split(",").map(Number); return stormNoteAt(gen, x, y, z)?.title === v.title; }), `${seed} ${ix},${iz}: stormNoteAt answers every note`); check(JSON.stringify(a.centre) === JSON.stringify(b.centre), `${seed} ${ix},${iz}: plan repeats`); }
    if (planAt(old, "stormwork", ix, iz)) oldFound++;
  }
  check(oldFound === 0, `${seed}: no storm places in the era before`);
}
check(found > 0, "natural storm places exist in the sample", `${found} in ${SEEDS.length * (2 * CELLS + 1) ** 2} cells of ${STORM_GRID.cell}`);
console.log(failures ? `stormsites295: ${failures} FAILED` : "stormsites295: ok");
process.exit(failures ? 1 : 0);
