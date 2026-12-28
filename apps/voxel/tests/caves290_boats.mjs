// Checks of the rowboats on underground water (boats/index.js adoptCave, boats/moorings.js waterLevel): the water level of a lake, and boats that find free water
// in every moored biome near its Places spot. Run: node tests/caves290_boats.mjs     Exit code 1 when a check fails.
import {worldBiomeAt, BIOMES} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {mooringSpots, searchPoints, waterLevel} from "../src/game/boats/moorings.js";
import {MOORING_BIOMES} from "../src/game/boats/index.js";
import {surfaceY} from "../src/game/waterline.js";
import {hullFree} from "../src/game/boats/boat.js";

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };

check("waterLevel: a pool top below the middle", waterLevel({mid: -137, biome: {pool: {top: -6}}}) === -143);
check("waterLevel: no pool is the middle", waterLevel({mid: -50, biome: {}}) === -50);

const terrain = createTerrain("penguin"), world = new GenWorld(terrain);
const raw = (x, y, z) => world.getBlock(x, y, z), idAt = (x, y, z) => Math.max(0, raw(x, y, z));
for (const id of MOORING_BIOMES) {
  const spot = findBiomeSpot(terrain, 0, 0, BIOMES.find(b => b.id === id));
  let boats = 0;
  for (const s of mooringSpots(terrain.seed, spot.x, spot.z)) for (const [x, z] of searchPoints(s)) {
    const lake = worldBiomeAt(terrain, x, spot.y, z);
    if (lake?.biome.id !== id) continue;
    const surface = surfaceY(idAt, x, z, waterLevel(lake), 2);
    if (surface === null || !hullFree(raw, x, z, s.yaw, surface)) continue;
    boats++; break;
  }
  check(`${id}: a mooring near the Places spot finds free water for a boat`, boats > 0, `${boats} boats`);
}
console.log(failed ? `${failed} checks FAILED` : "all boat checks passed");
process.exit(failed ? 1 : 0);
