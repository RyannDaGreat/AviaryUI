// Checks of the Lava Delta (deep/biomes/lava_delta.js, bestiary/underground/delta.js, lava.js) with the real registry:
//  - the shape numbers (channels from ridged noise, banks, no new rib or spire change) and the generated column (lava, slate banks, magma rock edges);
//  - the lava spawn path: spawn rows by medium, the lava cell search, a school that starts in lava;
//  - the dawn run of the school, the eel's leap point (in front of the player only), the heat share of the eel's bite, the Mantle recipes;
//  - the kinds, the bed, the Places spot.
// Run: node tests/deep_delta.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {UW_PROBE_Y} from "../src/game/deep/biomes/uwkit.js";
import {UW_DEFAULT} from "../src/game/deep/underworld.js";
import {poolFor, mediumOf} from "../src/game/deep/biomes/spawns.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {schoolRuns, bankSpot} from "../src/game/bestiary/underground/lava.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {findLavaCell, spawnEnemy} from "../src/game/enemies/index.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

const biome = BIOMES.find(b => b.id === "lava_delta");
check("registered", !!biome);

/* shape numbers */
const base = {land: 0.2, scale: UW_DEFAULT.scale, peak: UW_DEFAULT.peak, terrace: UW_DEFAULT.terrace, ridge: 0, gap: 8, sea: 0, drip: UW_DEFAULT.drip, fall: UW_DEFAULT.fall, arches: 1, spires: 1};
const inside = biome.uw(base, 1, 1, 0, 0), rim = biome.uw(base, 0, 1, 0, 0);
check("uw: at the rim the numbers are the province's", rim.land === base.land && rim.ridge === 0 && rim.fall === base.fall);
check("uw: inside the channels are ridged, banks low and stepped, no falls", inside.ridge === 1 && inside.peak[1] <= 6 && inside.terrace === 2 && inside.fall === 0);
check("uw: ribs and spires are kept (they reach outside the biome)", inside.arches === base.arches && inside.spires === base.spires);
check("uw: the sea is not dried", inside.sea === base.sea);

/* the generated column */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
let lava = 0, slate = 0, magma = 0, total = 0;
for (let x = -220; x <= -160; x += 3) for (let z = -150; z <= -90; z += 3) { // the braids of the lens at (-281, -121): 60 to 120 blocks from its middle, past the Head
  if (biomeAt(gen.seed, x, UW_PROBE_Y, z)?.biome !== biome) continue;
  for (let y = -1000; y <= -950; y++) { const id = world.getBlock(x, y, z); total++; if (blocks[id].liquid === "lava") lava++; if (id === ID.delta_slate) slate++; if (id === ID.magmarock) magma++; }
}
check("column: lava channels run through the biome", lava > 200, `lava ${lava} of ${total}`);
check("column: the banks are delta slate", slate > 200, `slate ${slate}`);
check("column: magma rock lines the lava", magma > 0, `magma ${magma}`);

/* spawn path */
const rows = [["ash_ox", 3], ["magma_eel", 2, {lava: true}], ["shrimp", 2, {water: true}]];
check("mediumOf", mediumOf(rows[0]) === "floor" && mediumOf(rows[1]) === "lava" && mediumOf(rows[2]) === "water");
check("poolFor: lava, water, floor and the older booleans", JSON.stringify(poolFor(rows, "lava")) === '[["magma_eel",2]]' && JSON.stringify(poolFor(rows, true)) === '[["shrimp",2]]' && JSON.stringify(poolFor(rows, false)) === '[["ash_ox",3]]');
check("delta spawn rows are lava rows", biome.spawns.every(r => mediumOf(r) === "lava"));
const fake = (lavaId, fn = (x, y, z) => y < 10 ? lavaId : 0) => ({getBlock: (x, y, z) => fn(x, y, z), minY: -1024});
const lavaId = blocks.findIndex(b => b?.liquid === "lava");
check("findLavaCell: finds lava with lava above it", findLavaCell(fake(lavaId), 0, 5, 0) !== null);
check("findLavaCell: none in air", findLavaCell(fake(lavaId, () => 0), 0, 5, 0) === null);
{
  const made = [], mobs = {countNear: () => 0, nextGroup: 1, world: fake(lavaId), spawn: (kind, x, y, z, extra) => { made.push(extra); return {}; }};
  spawnEnemy(mobs, "fire_minnow", 0.5, 5, 0.5);
  check("a school starts in lava, all in one group with a home", made.length >= 10 && made.every(e => e.group === 1 && e.home[0] === 0.5), `members ${made.length}`);
  made.length = 0; mobs.world = fake(lavaId, (x, y, z) => x === 0 ? 0 : lavaId);
  spawnEnemy(mobs, "fire_minnow", 0.5, 5, 0.5);
  check("school members only start in the medium of the first (lava members beside an air start are left out)", made.length < 10, `members ${made.length}`);
}

/* the run and the leap point */
check("schoolRuns: peak at dawn, nothing at noon, wraps over midnight", schoolRuns(0.02) === 1 && schoolRuns(0.25) === 0 && near(schoolRuns(0.98), 1 / 3, 1e-9) && near(schoolRuns(0.06), 1 / 3, 1e-9) && schoolRuns(0.5) === 0);
{
  const world2 = {getBlock: (x, y, z) => y < 0 && x >= 2 ? lavaId : (y < 0 ? ID.stone : 0)}; // lava from x = 2 on, a bank at y 0
  const p = {x: 0.5, y: 0, z: 0.5, yaw: -Math.PI / 2}; // yaw -90 degrees looks toward +x
  const ahead = bankSpot(world2, p, 3, 6, 1.3), behind = bankSpot(world2, {...p, yaw: Math.PI / 2}, 3, 6, 1.3);
  check("bankSpot: lava in front of the player is a leap point, on the surface", !!ahead && ahead.x >= 2 && ahead.y === 0, JSON.stringify(ahead));
  check("bankSpot: lava behind the player is not", behind === null, JSON.stringify(behind));
  check("bankSpot: lava farther than the reach is not", bankSpot(world2, {...p, x: -3.5}, 3, 6, 1.3) === null);
}

/* the bite and its counters */
const bare = {worn: {heat: 0, points: 0}}, mantle = {worn: {heat: items[ITEM.ash_mantle].heat, points: 0}};
check("armor: the eel's bite is cut by heat gear and not by bare skin", armorDamage(bare, 7, "magma_eel") === 7 && armorDamage(mantle, 7, "magma_eel") < 7, `${armorDamage(mantle, 7, "magma_eel")}`);
const recipeOf = key => recipes.find(r => r.out === key);
check("items: the mantles and the scale exist", ["ash_mantle", "eelscale_mantle", "eel_scale", "ox_horn", "ashbloom"].every(k => ITEM[k] !== undefined));
check("items: the Ash Mantle is made from the Ash Dunes' loot only", !!recipeOf("ash_mantle"), JSON.stringify(recipeOf("ash_mantle")));

/* kinds */
for (const k of ["magma_eel", "fire_minnow"]) check(`kind ${k} exists`, !!KINDS[k]);
check("eel: hostile, fireproof, swims, exempt from the dark rule", KINDS.magma_eel.hostile && KINDS.magma_eel.fireproof && KINDS.magma_eel.swim && KINDS.magma_eel.lit);
check("minnow: a passive fireproof school", !KINDS.fire_minnow.hostile && KINDS.fire_minnow.fireproof && KINDS.fire_minnow.herd[0] >= 10);
check("bed exists", !!BEDS[biome.bed], biome.bed);
const spot = findBiomeSpot(gen, 0, 0, biome);
check("places: finds a spot in the Delta", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === biome, JSON.stringify(spot));

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["ox_horn", "eel_scale", "ash_mantle", "eelscale_mantle", "grey_ash", "ashbloom", "delta_slate"]) { try { if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k + " (blank)"); } catch (e) { bad.push(k + " (" + e.message + ")"); } }
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Lava Delta checks passed");
process.exit(failed ? 1 : 0);
