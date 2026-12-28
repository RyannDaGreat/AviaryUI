// Wild places (src/game/wild/), without a browser: natural plans exist on several seeds, stay inside their cell, repeat, and take their biomes; every type draws
// when forced (no throw, it changes blocks, its spawns are creatures the world profile knows); the Places menu has a row for each type.
// Run: node tests/wild.mjs      (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {planAt} from "../src/game/structures.js";
import {WILD, WILD_GRID, FIXED_SITE_BOXES, touchesFixedSite} from "../src/game/wild/index.js";
import {DEEP_LINE_AT} from "../src/game/universe/fixedboxes.js";
import {DECLARED} from "../src/game/universe/profiles.js";
import {placeKinds} from "../src/game/places.js";
import {blocks} from "../src/game/blocks.js";
import {WILD_LINES} from "../src/game/wild/text.js";
import {wildTableAt, TABLE_OF_TYPE} from "../src/game/wild/loot.js";
import {WILD_TABLES} from "../src/game/wild/tables.js";
import {lootFor} from "../src/game/loot.js";
import {STEP} from "../src/game/structures/kit.js";
import {SEA} from "../src/game/constants.js";
import {fireEntities} from "../src/game/wild/camp.js";
import {compassWord, signLines} from "../src/game/wild/trails.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
/** The scanned square starts this many cells from the origin: in the universe seed the home disc (wild/index.js HOME_SITES_RADIUS) holds none. */
const FIRST_CELL = 6;
const SEEDS = ["penguin", "tide", "mondrian", "garden", "ember"], CELLS = 8, MIN_TYPES = 8, MIN_PER_CELLS = 0.15;

const creatures = new Set(DECLARED.creature.map(k => k.replace("creature:", "")));
const seenTypes = new Set();
for (const seed of SEEDS) {
  const gen = createTerrain(seed), again = createTerrain(seed), c = WILD_GRID.cell, types = new Set();
  let n = 0, ms = 0;
  for (let iz = FIRST_CELL; iz < FIRST_CELL + CELLS; iz++) for (let ix = FIRST_CELL; ix < FIRST_CELL + CELLS; ix++) {
    const t0 = performance.now(), plan = planAt(gen, "wild", ix, iz);
    ms += performance.now() - t0;
    const twin = planAt(again, "wild", ix, iz);
    check(JSON.stringify(plan?.centre) === JSON.stringify(twin?.centre) && plan?.type === twin?.type, `cell ${seed} ${ix},${iz}: same plan twice`);
    if (!plan) continue;
    n++; types.add(plan.type); seenTypes.add(plan.type);
    const [x0, z0, x1, z1] = plan.rect, def = WILD.find(t => t.key === plan.type);
    check(x0 >= ix * c && z0 >= iz * c && x1 < (ix + 1) * c && z1 < (iz + 1) * c, `cell ${seed} ${ix},${iz}: plan inside its cell`);
    check(wildTableAt(gen, plan.centre[0], plan.centre[1]) === (TABLE_OF_TYPE[plan.type] ?? null), `cell ${seed} ${ix},${iz}: ${plan.type} chests use ${TABLE_OF_TYPE[plan.type] ?? "the vault table"}`);
    if (def.coastal) { // the middle of a coastal place is its shore cell: land, with open water ahead (the way its frame faces) and the yard level over the sea
      const [sx, sz] = STEP[plan.spec.rot], [cx, cz] = plan.centre;
      check(gen.surfaceY(cx, cz) >= SEA && [4, 8].every(k => gen.surfaceY(cx + sx * k, cz + sz * k) < SEA) && plan.spec.L > SEA, `cell ${seed} ${ix},${iz}: ${plan.type} stands on a shore facing water`);
    } else check(!def.biomes || def.biomes.includes(gen.profile(plan.centre[0], plan.centre[1]).biome), `cell ${seed} ${ix},${iz}: ${plan.type} stands in its biomes`);
    check(plan.parts.some(part => part.rect[2] - part.rect[0] <= 8 && part.rect[3] - part.rect[1] <= 8 && part.rect[0] >= x0 && part.rect[2] <= x1), `cell ${seed} ${ix},${iz}: ${plan.type} has its signpost part`);
  }
  console.log(`     ${seed}: ${n} wild places in ${CELLS * CELLS} cells (${types.size} types), ${(ms / (CELLS * CELLS)).toFixed(1)} ms a cell`);
  check(n >= CELLS * CELLS * MIN_PER_CELLS, `${seed}: wild places are common`, `${n}`);
}
check(seenTypes.size >= MIN_TYPES, `at least ${MIN_TYPES} types appear across the seeds`, [...seenTypes].join(" "));

/** Query. The blocks of a forced place's rectangle, and the spawn kinds its columns hold. */
function draw(type, x, z) {
  const req = {kind: "wild", type: type.key, x, z}, gen = createTerrain("penguin"), world = new GenWorld(gen, [req]), bare = new GenWorld(createTerrain("penguin"), []);
  let changed = 0;
  const r = type.reach + 4, spawns = new Set();
  for (let cz = (z - r) >> 4; cz <= (z + r) >> 4; cz++) for (let cx = (x - r) >> 4; cx <= (x + r) >> 4; cx++) {
    const col = gen.generateColumn(cx, cz, [req]);
    for (const s of col.spawns ?? []) spawns.add(s.kind);
  }
  for (let py = 20; py < 130; py += 1) for (let pz = z - r; pz <= z + r; pz += 2) for (let px = x - r; px <= x + r; px += 2) if (world.getBlock(px, py, pz) !== bare.getBlock(px, py, pz)) changed++;
  return {changed, spawns};
}
for (const type of WILD) {
  const {changed, spawns} = draw(type, 301, -203);
  check(changed > 20, `${type.key}: drawing changes blocks`, `${changed} sampled cells`);
  for (const kind of spawns) if (kind !== "@prop") check(creatures.has(kind), `${type.key}: spawn "${kind}" is a declared creature`);
}
const rows = new Set(placeKinds().map(k => k.id));
for (const type of WILD) check(rows.has(`wild:${type.key}`), `${type.key}: has a Places row`);
check(new Set(WILD.map(t => t.key)).size === WILD.length, "type keys are unique");
for (const type of WILD) check(WILD_LINES[type.key]?.length > 0, `${type.key}: has right-click lines`);
for (const name of Object.keys(WILD_TABLES)) check(lootFor("penguin", 1, 40, 2, name).filter(Boolean).length >= 3, `loot table ${name} rolls at least three stacks`);
check(compassWord(0, -10) === "north" && compassWord(10, 10) === "south-east" && compassWord(-10, 0) === "west", "compass words");
check(signLines("A", [0, 0], {name: "B", centre: [0, -200]}) === "A\nNext: B\n200 paces north" && signLines("A", [0, 0], null).includes("Nothing else"), "sign lines");
{ // a fire with a teller: one teller and the rest listening seats, all with distinct ids; no teller: only plain seats
  const spec = {x: 100, z: 200, L: 40, seed: 5}, seats = [[2, 0], [0, 2], [-2, 0]];
  const told = fireEntities(spec, 1, [0, 0], seats, 1), quiet = fireEntities(spec, 1, [0, 0], seats, 0);
  check(told.filter(e => e.act === "tell").length === 1 && told.filter(e => e.tick === "story").length === 2 && new Set(told.map(e => e.id)).size === 3, "a fire with a teller has one teller and two listeners");
  check(quiet.every(e => e.act === "sit" && !e.tick), "a quiet fire has plain seats");
}
for (const key of ["trapper_camp", "hermit_hut", "alpine_hut"]) { // the plans of the fire places carry their seats as entities
  const gen = createTerrain("penguin"), type = WILD.find(t => t.key === key), plan = type.plan(gen, {x: 301, z: -203, L: 40, seed: 7, name: key, type: key});
  check(plan.entities?.length === 3 && plan.entities.every(e => Number.isFinite(e.x) && Number.isFinite(e.z) && e.act), `${key}: three fire seats as entities`);
}
const {FIXED_SITES} = await import("../src/game/universe/index.js"), boxes = JSON.stringify([...FIXED_SITE_BOXES].sort()), fixed = JSON.stringify(FIXED_SITES.map(r => [r.x, r.z, r.reach]).sort());
check(boxes === fixed, "wild/index.js FIXED_SITE_BOXES lists every fixed site of the universe (x, z, reach)", boxes === fixed ? "" : `${fixed}`);
check(touchesFixedSite([7700, 100, 7740, 140]) && !touchesFixedSite([5000, 5000, 5040, 5040]) && !touchesFixedSite([-120, 260, -100, 280]), "touchesFixedSite examples (the deep line's box is left out)");
const universeGen = createTerrain("penguin"), {forcedPlan} = await import("../src/game/structures/kinds.js");
for (const site of FIXED_SITES) if (site.kind !== "deepline") check(touchesFixedSite(forcedPlan(universeGen, site).rect), `fixed site ${site.kind} ${site.x},${site.z}: its real plan touches its keep-out`);
const fossil = planAt(universeGen, "wonder", 1, 2); // the fossil giant of Explorer's Road (released): the test facility's box once held it
check(fossil?.type === "fossil_giant" && !touchesFixedSite(fossil.rect), "universe seed: the fossil giant of Explorer's Road stands at cell 1,2 beside the test facility", `${fossil?.type} ${fossil?.rect}`);
const deepLine = FIXED_SITES.find(r => r.kind === "deepline");
check(deepLine && deepLine.x === DEEP_LINE_AT[0] && deepLine.z === DEEP_LINE_AT[1], "fixedboxes.js DEEP_LINE_AT is the middle of the deepline fixed site");
check(WILD.every(t => t.blurb && t.name && t.reach <= 42), "every type has a name, a blurb and a reach the finds grid allows");

console.log(failures ? `${failures} FAILED` : "all wild checks passed");
process.exit(failures ? 1 : 0);
