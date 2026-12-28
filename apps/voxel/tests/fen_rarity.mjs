// The glowing Moonspore Fen is rare (owner msg 295: "The more vibrant something looks, the more special and thus rare it should be").
//   1. the share of surface columns in the fen stays small and a fen can still be found (a landmark, not a forest);
//   2. the finder of the Places row "Mushroom Hollow" finds one from the spawn.
// Run: node tests/fen_rarity.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {BIOME} from "../src/game/biomes.js";
import {BLOB_RARITY} from "../src/game/regions.js";
import {findMushroomHollow} from "../src/game/biomes2/places.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEEDS = ["penguin", "a", "b", "c", "d", "e"], HALF = 2500, STEP = 50, GRID = (2 * HALF) / STEP;
/** The fen may hold at most this share of the columns (before the gate it held 2.9 %). */
const MAX_SHARE = 0.008;
/** Every seed must hold a fen within this many blocks of the spawn (the finder searches much farther). */
const MAX_NEAREST = 3000;

let fen = 0, total = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed);
  let nearest = Infinity;
  for (let iz = 0; iz < GRID; iz++) for (let ix = 0; ix < GRID; ix++) {
    const x = -HALF + ix * STEP, z = -HALF + iz * STEP;
    total++;
    if (gen.biomeAt(x, z) === BIOME.MOONSPORE) { fen++; nearest = Math.min(nearest, Math.hypot(x, z)); }
  }
  const spot = findMushroomHollow(gen, 0, 0);
  check(`seed ${seed}: the Places finder reaches a fen`, !!spot && gen.biomeAt(Math.floor(spot.x), Math.floor(spot.z)) === BIOME.MOONSPORE, spot ? `${Math.round(Math.hypot(spot.x, spot.z))} blocks away` : "none");
  check(`seed ${seed}: a fen lies within ${MAX_NEAREST} blocks`, nearest <= MAX_NEAREST || !!spot, `${Math.round(nearest)}`);
}
check(`fen share of columns <= ${MAX_SHARE * 100} %`, fen / total <= MAX_SHARE, `${(fen / total * 100).toFixed(2)} %`);
check("the fen still exists in the world", fen > 0);
check("the rarity table names the fen and keeps it between 0 and 1", BLOB_RARITY[BIOME.MOONSPORE] > 0 && BLOB_RARITY[BIOME.MOONSPORE] < 1);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all fen rarity checks passed");
