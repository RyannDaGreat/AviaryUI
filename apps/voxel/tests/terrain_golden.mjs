// Golden test: the ground of an old world (era 1 to 4, every world made before the terrain era) is exactly what it was before era 5 changed the mountains.
// For four seeds it hashes the profile (height, biome, overhang strength, canyon) on a wide sparse grid and the blocks of generated columns beside the biggest
// ridges, so a change of the generator that moves the ground, the rock or the snow of an old world fails here. tests/terrain_golden.json was recorded from
// the code before era 5 existed.
// Usage: node apps/voxel/tests/terrain_golden.mjs            (exit code 1 when a hash differs)
//        node apps/voxel/tests/terrain_golden.mjs --update   (rewrite the golden file: only when old worlds are meant to change, which they never are)
import fs from "node:fs";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {createTerrain} from "../src/game/terrain.js";
import {CS} from "../src/game/constants.js";

const GOLDEN = fileURLToPath(new URL("./terrain_golden.json", import.meta.url));
const SEEDS = ["penguin", "coh-a", "coh-b", "golden-4"];
/** Profile grid: GRID x GRID points GRID_STEP blocks apart, centred on the origin (a sparse sample of 17 km x 17 km that crosses every biome). */
const GRID = 96, GRID_STEP = 181;
/** Columns hashed per seed: the first ones the scan finds where the ground rises MIN_RELIEF blocks inside one column (old mountains) and, as a control, the origin column. */
const COLUMNS_PER_SEED = 3, MIN_RELIEF = 30, SCAN_COLUMNS = 90;
/** The eras that must all give the old terrain. */
const OLD_ERAS = [1, 2, 3, 4];

const sha = bytes => crypto.createHash("sha1").update(bytes).digest("hex").slice(0, 16);

/** Query. Hash of the profile of the sparse grid. */
function profileHash(gen) {
  const a = new Float64Array(GRID * GRID * 4);
  let i = 0;
  for (let j = 0; j < GRID; j++) for (let k = 0; k < GRID; k++) {
    const p = gen.profile((k - GRID / 2) * GRID_STEP, (j - GRID / 2) * GRID_STEP);
    a[i++] = p.h; a[i++] = p.biome; a[i++] = p.amp; a[i++] = p.canF;
  }
  return sha(Buffer.from(a.buffer));
}

/** Query. The first column coordinates [cx, cz] (beside the origin, scanning outwards) whose 16 x 16 ground rises at least MIN_RELIEF blocks. */
function reliefColumns(gen) {
  const found = [];
  for (let n = 0; n < SCAN_COLUMNS * SCAN_COLUMNS && found.length < COLUMNS_PER_SEED; n++) {
    const cx = (n % SCAN_COLUMNS) * 7 - 300, cz = Math.floor(n / SCAN_COLUMNS) * 7 - 300;
    let lo = Infinity, hi = -Infinity;
    for (let z = 0; z < CS; z += 3) for (let x = 0; x < CS; x += 3) { const h = gen.profile(cx * CS + x, cz * CS + z).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo >= MIN_RELIEF) found.push([cx, cz]);
  }
  return found;
}

/** Query (generates columns). Every hash of one era: `seed:profile`, `seed:column cx,cz`. */
function hashesOf(era) {
  const out = {};
  for (const seed of SEEDS) {
    const gen = createTerrain(seed, era);
    out[`${seed}:profile`] = profileHash(gen);
    for (const [cx, cz] of [[0, 0], ...reliefColumns(gen)]) { const col = gen.generateColumn(cx, cz).blocks; out[`${seed}:column ${cx},${cz}`] = sha(Buffer.from(col.buffer, col.byteOffset, col.byteLength)); }
  }
  return out;
}

const now = Object.fromEntries(OLD_ERAS.map(era => [era, hashesOf(era)]));
for (const era of OLD_ERAS) for (const k of Object.keys(now[1])) if (now[era][k] !== now[1][k]) { console.log(`FAIL era ${era} differs from era 1 at ${k}`); process.exit(1); }
const out = now[1];
if (process.argv.includes("--update")) { fs.writeFileSync(GOLDEN, JSON.stringify(out, null, 1) + "\n"); console.log(`wrote ${Object.keys(out).length} hashes to ${GOLDEN}`); process.exit(0); }
const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
let bad = 0;
for (const k of new Set([...Object.keys(golden), ...Object.keys(out)])) if (golden[k] !== out[k]) { console.log("FAIL", k, golden[k] ?? "(missing)", "now", out[k] ?? "(missing)"); bad++; }
console.log(bad ? `terrain_golden: ${bad} of ${Object.keys(golden).length} hashes differ` : `terrain_golden: ok, ${Object.keys(golden).length} hashes of old-world ground (eras ${OLD_ERAS.join(", ")}) are unchanged`);
process.exit(bad ? 1 : 0);
