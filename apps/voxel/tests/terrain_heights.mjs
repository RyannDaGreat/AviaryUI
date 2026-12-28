// Ground height statistics of the generator: how high the land and its peaks reach, which put the cloud layer (clouds/cells.js CLOUD_BASE_Y) over them. Run: node tests/terrain_heights.mjs (a few minutes)
import {createTerrain} from "../src/game/terrain.js";
/** Seeds sampled, the half width of the square around the origin (blocks) and the spacing of the samples. */
const SEEDS = ["penguin", "a", "b", "c"], HALF = 6000, STEP = 24;
for (const seed of SEEDS) {
  const t = createTerrain(seed), hs = [];
  let best = {h: -1};
  for (let x = -HALF; x <= HALF; x += STEP) for (let z = -HALF; z <= HALF; z += STEP) { const h = t.surfaceY(x, z); hs.push(h); if (h > best.h) best = {h, x, z}; }
  hs.sort((a, b) => a - b);
  const q = p => hs[Math.floor(p * (hs.length - 1))];
  console.log(seed, "n", hs.length, "p50", q(0.5).toFixed(0), "p99", q(0.99).toFixed(0), "p99.9", q(0.999).toFixed(0), "p99.99", q(0.9999).toFixed(0), "max", best.h, "at", best.x, best.z);
}
