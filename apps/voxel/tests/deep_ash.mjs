// Checks of the Ash Dunes (deep/biomes/ash_dunes.js, bestiary/underground/ash.js) with the real registry:
//  - the kit constants that copy another file's number (ISLAND, UW_PROBE) still match it;
//  - the shape numbers: dry sea, land blend with distance from the rim, other numbers untouched far from it;
//  - the generated column: no lava inside the biome, its own blocks on the floor, ash under the worm's ground check;
//  - the kinds exist, the worm only runs on ash (bestiary/underground/ground.js), the sound and bed exist.
// Run: node tests/deep_ash.mjs     Exit code 1 when a check fails.
import {ISLAND as SHAPE_ISLAND} from "../src/game/deep/shape.js";
import {UW_PROBE} from "../src/game/deep/column.js";
import {ISLAND, UW_PROBE_Y} from "../src/game/deep/biomes/uwkit.js";
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {UW_DEFAULT} from "../src/game/deep/underworld.js";
import {ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {LOUD} from "../src/game/alive/reactions.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {paintTiles} from "../src/game/textures.js";
import {surfaceUnder, isAshId} from "../src/game/bestiary/underground/ground.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

let painted = "";
try { paintTiles(); } catch (e) { painted = e.message; } // every tile of every block: an alpha class that does not hold stops the game from loading
check("every block tile paints (cutouts are listed in textures.js)", painted === "", painted);

const biome = BIOMES.find(b => b.id === "ash_dunes");
check("registered", !!biome);
check("uwkit ISLAND matches shape.js", ISLAND === SHAPE_ISLAND);
check("uwkit UW_PROBE_Y matches column.js", UW_PROBE_Y === UW_PROBE);

const base = {land: 0.2, scale: UW_DEFAULT.scale, peak: UW_DEFAULT.peak, terrace: UW_DEFAULT.terrace, ridge: 0, dune: 0, gap: 8, sea: 0, water: 0, drip: UW_DEFAULT.drip, fall: UW_DEFAULT.fall, arches: 1, spires: 1};
const rim = biome.uw(base, 1, 1, 0, 0), edge = biome.uw(base, 0, 1, 0, 0);
check("uw: at the rim the numbers are the province's", edge.land === base.land && edge.sea === base.sea && edge.fall === base.fall);
check("uw: deep inside the sea is dry", rim.sea === -40);
check("uw: deep inside there is no lava fall, rib or spire (they would hide the worm bones)", rim.fall === 0 && rim.arches === 0 && rim.spires === 0);
check("uw: at the rim the ribs and spires are the province's", edge.arches === base.arches && edge.spires === base.spires);
check("uw: dunes appear and more land", rim.dune > 0 && rim.land < base.land);

const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, biome);
check("places: finds a spot", !!spot, JSON.stringify(spot));
const x = Math.floor(spot.x), z = Math.floor(spot.z);
let lava = 0, own = 0, total = 0;
for (let dx = -40; dx <= 40; dx += 4) for (let dz = -40; dz <= 40; dz += 4) {
  if (biomeAt(gen.seed, x + dx, UW_PROBE_Y, z + dz)?.rim < 12) continue;
  for (let y = UW_PROBE_Y - 40; y <= UW_PROBE_Y + 20; y++) { const id = world.getBlock(x + dx, y, z + dz); total++; if (id === ID.lava) lava++; if (id === ID.grey_ash) own++; }
}
check("column: no lava inside the biome", lava === 0, `lava ${lava} of ${total}`);
check("column: grey ash is the floor", own > 100, `grey_ash ${own}`);
const under = surfaceUnder(world, spot.x, spot.y + 1, spot.z);
check("worm ground: the start spot stands on ash", !!under && isAshId(under.id), JSON.stringify(under));
const rock = surfaceUnder(world, spot.x, spot.y + 400, spot.z);
check("worm ground: rock far above is not ash", !rock || !isAshId(rock.id), JSON.stringify(rock));

for (const k of ["ash_ox", "dune_worm"]) check(`kind ${k} exists`, !!KINDS[k]);
check("ox is a herd animal", Array.isArray(KINDS.ash_ox.herd) && !KINDS.ash_ox.hostile);
check("worm is hostile", !!KINDS.dune_worm.hostile);
check("bed exists", !!BEDS[biome.bed], biome.bed);
check("worm rumble is loud", LOUD.ug_worm_rumble > 0);
check("ox and worm are in the biome's spawns", ["ash_ox", "dune_worm"].every(k => biome.spawns.some(r => r[0] === k)));

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["ox_horn", "grey_ash", "ashbloom"]) { try { if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k + " (blank)"); } catch (e) { bad.push(k + " (" + e.message + ")"); } }
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Ash Dunes checks passed");
process.exit(failed ? 1 : 0);
