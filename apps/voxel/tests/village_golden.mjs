// Golden test: villages of an old world (era 1, no `era` in the world file) are exactly what they were before the organic villages (era 2).
// For four seeds it plans every village in a block of grid cells and hashes each plan (style, houses, rectangle, level, layout) and, for the first
// villages of each style that the scan finds, the blocks of every column the plan touches; forced villages (a request, as the demos make them) too.
// tests/village_golden.json was recorded from the code before eras existed. A planner change that moves an old world's villages fails here.
// Usage: node apps/voxel/tests/village_golden.mjs            (exit code 1 when a hash differs)
//        node apps/voxel/tests/village_golden.mjs --update   (rewrite the golden file: only when old worlds are meant to change, which they never are)
import fs from "node:fs";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {CohWorld} from "./coherence/world.mjs";
import {CS} from "../src/game/constants.js";

const GOLDEN = fileURLToPath(new URL("./village_golden.json", import.meta.url));
/** Seeds, the half width (grid cells) of the scanned block, and how many villages of each style get their blocks hashed. */
const SEEDS = ["penguin", "coh-a", "coh-b", "golden-4"], SCAN = 9, COLUMNS_PER_STYLE = 2;
/** Forced villages: [seed, request]. */
const FORCED = [["penguin", {kind: "village", x: 900, z: 900}], ["penguin", {kind: "village", style: "ring", x: -700, z: 400}], ["penguin", {kind: "village", style: "hamlet", x: 300, z: -800}], ["coh-a", {kind: "village", style: "market", x: 500, z: 500}]];

const sha = x => crypto.createHash("sha1").update(x).digest("hex").slice(0, 16);
/** Query. Hash of a plan's data (not its drawing functions). */
const planHash = p => sha(JSON.stringify({style: p.style, houses: p.houses, rect: p.rect, centre: p.centre, radius: p.radius, level: p.level, layout: p.layout, parts: p.parts.map(q => q.rect)}));
/** Query (generates columns). Hash of the blocks of every column a plan's rectangle touches. */
function blocksHash(world, rect) {
  const h = crypto.createHash("sha1");
  for (let cz = Math.floor(rect[1] / CS); cz <= Math.floor(rect[3] / CS); cz++) for (let cx = Math.floor(rect[0] / CS); cx <= Math.floor(rect[2] / CS); cx++) { const col = world.surface(cx, cz); h.update(Buffer.from(col.buffer, col.byteOffset, col.byteLength)); }
  return h.digest("hex").slice(0, 16);
}

const out = {};
for (const seed of SEEDS) {
  const gen = createTerrain(seed, 1), world = new CohWorld(seed, [], 1), perStyle = {};
  for (let ix = -SCAN; ix <= SCAN; ix++) for (let iz = -SCAN; iz <= SCAN; iz++) {
    const plan = planAt(gen, "village", ix, iz);
    if (!plan) continue;
    const key = `${seed}:${ix},${iz}:${plan.style}`;
    out[key] = planHash(plan);
    if ((perStyle[plan.style] = (perStyle[plan.style] ?? 0) + 1) <= COLUMNS_PER_STYLE) out[`${key}:blocks`] = blocksHash(world, plan.rect);
  }
}
for (const [seed, req] of FORCED) {
  const plan = forcedPlan(createTerrain(seed, 1), req), key = `forced:${seed}:${JSON.stringify(req)}`;
  out[key] = planHash(plan); out[`${key}:blocks`] = blocksHash(new CohWorld(seed, [], 1), plan.rect);
}

if (process.argv.includes("--update")) { fs.writeFileSync(GOLDEN, JSON.stringify(out, null, 1) + "\n"); console.log(`wrote ${Object.keys(out).length} hashes to ${GOLDEN}`); process.exit(0); }
const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
let bad = 0;
for (const k of new Set([...Object.keys(golden), ...Object.keys(out)])) if (golden[k] !== out[k]) { console.log("FAIL", k, golden[k] ?? "(missing)", "now", out[k] ?? "(missing)"); bad++; }
console.log(bad ? `village_golden: ${bad} of ${Object.keys(golden).length} hashes differ` : `village_golden: ok, ${Object.keys(golden).length} hashes of old-world villages are unchanged`);
process.exit(bad ? 1 : 0);
