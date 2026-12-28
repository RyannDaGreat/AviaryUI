// Tests for the era 11 geology (agents/reports/geology295.md): the slope distribution of mountain ground, the new landform kinds, determinism, and that
// eras 1 to 9 keep their ground exactly (hashes recorded on master before the change).
// Usage: node apps/voxel/tests/geology295.mjs        (exit code 1 on a failed check; prints the numbers it checked)
import {createTerrain} from "../src/game/terrain.js";
import {createMassifs, CELL, KINDS, KINDS_GEO} from "../src/game/relief/massifs.js";
import {makeNoise, fbm2} from "../src/game/noise.js";
import {SEA} from "../src/game/constants.js";
import {terrainFor} from "../src/game/places.js";
import {ERA_TERRAIN, ERA_PADS, ERA_GEOLOGY, CURRENT_ERA} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? "  " + detail : ""}`); if (!ok) failed++; };
const pct = x => (100 * x).toFixed(1) + "%";

/* ---------- slope distribution of mountain ground ---------- */
/** Seeds and window: WINDOW blocks square round the origin, every column (STEP 1: a cliff of one block shows). Mountain ground = land where a massif (or, before era 5, the old ridge term) lifts the ground more than MOUNT_UP blocks. */
const SEEDS = ["geo0", "geo1", "geo2", "geo3", "geo4", "geo5"], WINDOW = 1000, STEP = 1, MOUNT_UP = 8;
/**
 * Limits for era 11, measured over SEEDS (agents/reports/geology295.md): slope = steepest step of the profile height to the four neighbours, blocks per block (1 = 45 degrees).
 * median: most mountain ground is walkable (the owner's complaint was walls everywhere; era 1 to 4 median is above 2). over1: ground steeper than 45 degrees is a
 * minority. over15 and over3: real walls (cliff bands, gorges, alpine teeth) are rare. They are not zero: plateau rims, buttes, gorges and the teeth of alpine ranges are steep by geology.
 */
const LIMIT = {median: 0.6, over1: 0.3, over15: 0.15, over3: 0.06};
/** What era 1 must exceed, so the test can tell the old walls from the new mountains. */
const OLD_MIN = {median: 1.5};

/** Query. Slope statistics of mountain ground in an era over SEEDS. */
function slopeStats(era) {
  const slopes = [], n = WINDOW / STEP;
  for (const seed of SEEDS) {
    const gen = createTerrain(seed, era), P = new Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P[j * n + i] = gen.profile(-WINDOW / 2 + i * STEP, -WINDOW / 2 + j * STEP);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const p = P[j * n + i];
      if (p.h < SEA || (era >= ERA_TERRAIN ? (p.rel?.up ?? 0) : p.mount) <= MOUNT_UP) continue;
      slopes.push(Math.max(Math.abs(P[j * n + i + 1].h - p.h), Math.abs(P[j * n + i - 1].h - p.h), Math.abs(P[(j + 1) * n + i].h - p.h), Math.abs(P[(j - 1) * n + i].h - p.h)) / STEP);
    }
  }
  slopes.sort((a, b) => a - b);
  const over = t => slopes.filter(s => s > t).length / slopes.length;
  return {columns: slopes.length, median: slopes[slopes.length >> 1], over1: over(1), over15: over(1.5), over3: over(3)};
}
const old = slopeStats(1), now = slopeStats(ERA_GEOLOGY), era5 = slopeStats(ERA_TERRAIN);
console.log("era 1 ", JSON.stringify(old)); console.log("era 5 ", JSON.stringify(era5)); console.log("era 11", JSON.stringify(now));
check("era 1 has the walls (the test can see them)", Object.keys(OLD_MIN).every(k => old[k] >= OLD_MIN[k]), `median ${old.median.toFixed(2)} >= ${OLD_MIN.median}`);
check("era 11 mountain ground exists in the sample", now.columns > 200000, `${now.columns} columns`);
check("era 11 median slope", now.median <= LIMIT.median, `${now.median.toFixed(2)} <= ${LIMIT.median}`);
for (const k of ["over1", "over15", "over3"]) check(`era 11 share of ground steeper (${k})`, now[k] <= LIMIT[k], `${pct(now[k])} <= ${pct(LIMIT[k])} (era 5: ${pct(era5[k])})`);

/* ---------- the new kinds ---------- */
const SEED_INT = 7919, [Nt, Nh, Nm] = ["temp", "humid", "mmask"].map(salt => makeNoise(SEED_INT, salt));
const climate = (x, z) => ({temp: fbm2(Nt.n2, x / 700, z / 700, 2), humid: fbm2(Nh.n2, x / 650, z / 650, 2)});
/** Distance every ordinary massif keeps from its cell's edge (massifs.js MARGIN.normal): at least its warp, so a massif never leaves its cell. */
const CELL_MARGIN = 64, BOX = 30000, field = createMassifs(SEED_INT, climate, Nm.n2, true), all = field.massifsIn([-BOX, -BOX, BOX, BOX]), byKind = {};
for (const m of all) (byKind[m.kind] ??= []).push(m);
/** Massifs of the ordinary grid (volcanoes and giants live in their own, larger cells). */
const ordinary = all.filter(m => m.kind !== "volcano" && m.kind !== "giant");
console.log("era 11 massifs per kind:", Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.length])));
check("every era 11 kind occurs", Object.keys(KINDS_GEO).every(k => byKind[k]?.length > 0));
check("some ranges are alpine and some are not", byKind.range.some(m => m.alpine) && byKind.range.some(m => !m.alpine));
check("some plateaus have a gorge and some do not", byKind.plateau.some(m => m.gorge) && byKind.plateau.some(m => !m.gorge));
check("jagged spires are rare in era 11 (under 3% of ordinary massifs)", (byKind.spires?.length ?? 0) / ordinary.length < 0.03);
check("every ordinary massif lies inside its cell", ordinary.every(m => Math.abs(m.cx - (Math.floor(m.cx / CELL) + 0.5) * CELL) + m.R + CELL_MARGIN <= CELL / 2 + 1e-6 && Math.abs(m.cz - (Math.floor(m.cz / CELL) + 0.5) * CELL) + m.R + CELL_MARGIN <= CELL / 2 + 1e-6));
const oldField = createMassifs(SEED_INT, climate, Nm.n2), oldKinds = new Set(oldField.massifsIn([-BOX, -BOX, BOX, BOX]).map(m => m.kind));
check("the era 5 field (geo false) has none of the new kinds", Object.keys(KINDS_GEO).every(k => !oldKinds.has(k)) && [...oldKinds].every(k => k in KINDS));

/* ---------- determinism, era gating, callers ---------- */
const FNV = 16777619, fnv = (h, v) => Math.imul((h ^ v) >>> 0, FNV) >>> 0;
/** Query. A hash of profile heights and biomes on a coarse grid. */
function profileHash(seed, era) {
  const T = createTerrain(seed, era); let h = 2166136261;
  for (let z = -1200; z <= 1200; z += 37) for (let x = -1200; x <= 1200; x += 37) { const p = T.profile(x, z); h = fnv(h, Math.round(p.h * 100)); h = fnv(h, p.biome); }
  return h;
}
check("determinism: a second generator gives the same ground", profileHash("hash-a", ERA_GEOLOGY) === profileHash("hash-a", ERA_GEOLOGY));
check("era 11 differs from era 10 (it is a new era)", profileHash("hash-a", ERA_GEOLOGY) !== profileHash("hash-a", ERA_PADS));
check("eras 5 to 10 share one ground", [6, 7, 8, 9, 10].every(e => profileHash("hash-b", e) === profileHash("hash-b", ERA_TERRAIN)));
/** Hashes of profileHash recorded on master (2.3.21, 9f775b29f) before the geology era existed: eras 1 to 4 share one ground, era 5 has the massifs. */
const GOLDEN = {"hash-a": [1557898525, 1801070101], "hash-b": [1249079629, 418051218], "hash-c": [2423492393, 2879650672]};
for (const [seed, [e1, e5]] of Object.entries(GOLDEN)) {
  check(`old worlds unchanged: ${seed} eras 1 to 4`, [1, 2, 3, 4].every(e => profileHash(seed, e) === e1));
  check(`old worlds unchanged: ${seed} era 5`, profileHash(seed, ERA_TERRAIN) === e5);
}
check("CURRENT_ERA is at or past the geology era", CURRENT_ERA >= ERA_GEOLOGY);
const probe = (() => { const T = createTerrain("geo0", ERA_GEOLOGY); for (let z = -2000; z < 2000; z += 50) for (let x = -2000; x < 2000; x += 50) { if (T.profile(x, z).rel?.up > 30) return [x, z]; } throw new Error("no mountain in the probe window"); })();
check("places.js terrainFor takes an era (default 1) and keeps one generator per seed and era",
  terrainFor("geo0").era === 1 && terrainFor("geo0", ERA_GEOLOGY).era === ERA_GEOLOGY && terrainFor("geo0", ERA_GEOLOGY) === terrainFor("geo0", ERA_GEOLOGY) && terrainFor("geo0", ERA_GEOLOGY).profile(...probe).h !== terrainFor("geo0").profile(...probe).h);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
