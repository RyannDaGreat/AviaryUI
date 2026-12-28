// Tests for the era 5 mountains (agents/reports/terrain295.md): the slope histogram that fails on "steep walls everywhere", the massif field (kinds,
// frequency, every massif inside its cell, no seams), the shape of a volcano and of a giant, the beds of rock (strata.js), determinism, era gating and
// the soil rule on steep slopes. Old worlds are pinned by tests/terrain_golden.mjs and tests/village_golden.mjs.
// Usage: node apps/voxel/tests/terrain295.mjs        (exit code 1 on a failed check; prints the numbers it checked)
import {createTerrain} from "../src/game/terrain.js";
import {createMassifs, CELL, VOLCANO_CELL, GIANT_CELL, KINDS} from "../src/game/relief/massifs.js";
import {ledge, bedAt, hardnessOf, cliffShare} from "../src/game/relief/strata.js";
import {makeNoise, fbm2} from "../src/game/noise.js";
import {ID} from "../src/game/blocks.js";
import {CS, SEA} from "../src/game/constants.js";
import {ERA_ORGANIC, ERA_FARMS, ERA_STORE, ERA_TERRAIN, CURRENT_ERA} from "../src/game/world/era.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? "  " + detail : ""}`); if (!ok) failed++; };
const pct = x => (100 * x).toFixed(2) + "%";

/* ---------- slope histogram ---------- */
/** Seeds and window of the slope histogram: WINDOW blocks square around the origin, sampled every STEP blocks. */
const SEEDS = ["s01", "s02", "s03", "s04", "s05", "s06", "s07", "s08"], WINDOW = 1280, STEP = 2, BLOCK_WINDOW = 64;
/** Limits for era 5, measured over SEEDS: era 3 had 9.7% of land steeper than 60 degrees, 1.4% steeper than 80, mean slope 23.5 degrees, 24% of 64-block windows holding a wall steeper than 80. */
const LIMIT = {over60: 0.025, over80: 0.002, mean: 15, windowsOver80: 0.06};
/** What era 3 must exceed, so the test can tell the old walls from the new mountains (if it cannot, the limits above mean nothing). */
const OLD_MIN = {over60: 0.07, over80: 0.008, mean: 20, windowsOver80: 0.15};

/**
 * Query. Slope statistics of the land of one era over SEEDS: share of land columns steeper than 60 and 80 degrees, mean slope, and the share of
 * 64-block windows whose steepest column is steeper than 80 degrees. Slope is the gradient of the profile height over STEP blocks.
 */
function slopeStats(era) {
  let land = 0, over60 = 0, over80 = 0, sum = 0, windows = 0, windowsOver80 = 0;
  const n = WINDOW / STEP, win = BLOCK_WINDOW / STEP;
  for (const seed of SEEDS) {
    const gen = createTerrain(seed, era), h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = gen.profile(-WINDOW / 2 + i * STEP, -WINDOW / 2 + j * STEP).h;
    const steepest = new Float32Array(Math.ceil(n / win) ** 2);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      if (h[j * n + i] < SEA) continue;
      const gx = (h[j * n + i + 1] - h[j * n + i - 1]) / (2 * STEP), gz = (h[(j + 1) * n + i] - h[(j - 1) * n + i]) / (2 * STEP), a = Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
      land++; sum += a; if (a > 60) over60++; if (a > 80) over80++;
      const w = Math.floor(j / win) * Math.ceil(n / win) + Math.floor(i / win); steepest[w] = Math.max(steepest[w], a);
    }
    for (const s of steepest) { windows++; if (s > 80) windowsOver80++; }
  }
  return {over60: over60 / land, over80: over80 / land, mean: sum / land, windowsOver80: windowsOver80 / windows};
}
const old = slopeStats(ERA_FARMS), now = slopeStats(ERA_TERRAIN);
console.log("era 3 slopes", JSON.stringify(old)); console.log("era 5 slopes", JSON.stringify(now));
check("era 3 has the steep walls (the test can see them)", Object.keys(OLD_MIN).every(k => old[k] >= OLD_MIN[k]), `limits ${JSON.stringify(OLD_MIN)}`);
for (const k of Object.keys(LIMIT)) check(`era 5 ${k} within limit`, now[k] <= LIMIT[k], `${k === "mean" ? now[k].toFixed(1) + " deg" : pct(now[k])} <= ${k === "mean" ? LIMIT[k] + " deg" : pct(LIMIT[k])} (era 3: ${k === "mean" ? old[k].toFixed(1) : pct(old[k])})`);

/* ---------- massif field ---------- */
const SEED_INT = 7919, noiseOf = salt => makeNoise(SEED_INT, salt);
const [Nt, Nh, Nm] = ["temp", "humid", "mmask"].map(noiseOf);
const climate = (x, z) => ({temp: fbm2(Nt.n2, x / 700, z / 700, 2), humid: fbm2(Nh.n2, x / 650, z / 650, 2)});
const field = createMassifs(SEED_INT, climate, Nm.n2);
const BOX = 30000, boxArea = (2 * BOX / 1000) ** 2;
const all = field.massifsIn([-BOX, -BOX, BOX, BOX]), byKind = {};
for (const m of all) (byKind[m.kind] ??= []).push(m);
console.log("massifs per kind in", boxArea, "km2:", Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.length])));
check("every kind occurs", Object.keys(KINDS).every(k => byKind[k]?.length > 0));
const per = kind => boxArea / (byKind[kind]?.length ?? 1e-9);
check("volcano frequency: one per 10 to 40 km2 (about one per 4000 blocks)", per("volcano") >= 10 && per("volcano") <= 40, `one per ${per("volcano").toFixed(1)} km2`);
check("giant frequency: one per 40 to 200 km2", per("giant") >= 40 && per("giant") <= 200, `one per ${per("giant").toFixed(1)} km2`);
check("spires are rare: one per 30 km2 or rarer", per("spires") >= 30, `one per ${per("spires").toFixed(1)} km2`);
check("hills are the most common kind", Object.keys(byKind).every(k => k === "hills" || byKind[k].length <= byKind.hills.length));

/** Every massif lies inside its own cell with its warp, so a point asks one cell only. */
const cellSize = m => m.kind === "volcano" ? VOLCANO_CELL : m.kind === "giant" ? GIANT_CELL : CELL;
let outside = 0;
for (const m of all) { const s = cellSize(m), reach = m.R + m.warp, ix = Math.floor(m.cx / s), iz = Math.floor(m.cz / s); if (m.cx - reach < ix * s || m.cx + reach > (ix + 1) * s || m.cz - reach < iz * s || m.cz + reach > (iz + 1) * s) outside++; }
check("every massif (with its warp) lies inside its cell", outside === 0, `${outside} of ${all.length} outside`);

/** No seams: the uplift changes across a cell border no more than it changes across the same step inside the cell (a massif that left its cell would jump). */
let worstSeam = 0;
const STEP_HALF = 0.25, INSIDE = 3;
for (let k = 0; k < 4000; k++) {
  const along = -BOX / 4 + k * 13.37, border = Math.round((k % 40 - 20)) * CELL;
  for (const flip of [false, true]) {
    const up = (a, b) => (flip ? field.at(b, a, 0) : field.at(a, b, 0))?.up ?? 0;
    const jump = Math.abs(up(border - STEP_HALF, along) - up(border + STEP_HALF, along));
    const inside = Math.max(Math.abs(up(border - INSIDE - STEP_HALF, along) - up(border - INSIDE + STEP_HALF, along)), Math.abs(up(border + INSIDE - STEP_HALF, along) - up(border + INSIDE + STEP_HALF, along)));
    worstSeam = Math.max(worstSeam, jump - 1.5 * inside);
  }
}
check("no seams at cell borders", worstSeam < 0.5, `largest excess of the jump at a border over the jump inside the cell: ${worstSeam.toFixed(3)} blocks`);

/* ---------- volcano and giant shapes ---------- */
/** Mean slope angle (degrees) of the volcano flank between two shares of its radius, averaged over 16 directions. */
function flankAngle(m, from, to) {
  let sum = 0, n = 0;
  for (let k = 0; k < 16; k++) {
    const th = k * Math.PI / 8, at = t => field.at(m.cx + Math.cos(th) * t * m.R, m.cz + Math.sin(th) * t * m.R, 0)?.up ?? 0;
    sum += Math.atan((at(from) - at(to)) / ((to - from) * m.R)) * 180 / Math.PI; n++;
  }
  return sum / n;
}
const fuji = byKind.volcano[0];
const top = flankAngle(fuji, 0.12, 0.3), foot = flankAngle(fuji, 0.75, 0.9);
check("volcano: about 30 to 35 degrees high on the cone", top >= 28 && top <= 38, `${top.toFixed(1)} deg`);
check("volcano: flattens to about 10 degrees at the foot", foot >= 5 && foot <= 14, `${foot.toFixed(1)} deg`);
const rim = field.at(fuji.cx + fuji.craterR * 1.1, fuji.cz, 0).up, bowl = field.at(fuji.cx, fuji.cz, 0).up;
check("volcano: a crater at the summit (the bowl lies well under the rim)", rim - bowl > 0.05 * fuji.H, `rim ${rim.toFixed(0)}, bowl ${bowl.toFixed(0)}, height ${fuji.H.toFixed(0)}`);
check("volcano: side cones", fuji.cones.length >= 2);
const giant = byKind.giant[0], giantAt = t => field.at(giant.cx + Math.cos(0.3) * t * giant.R, giant.cz + Math.sin(0.3) * t * giant.R, 0)?.up ?? 0;
let widthAtHalf = 0;
for (let t = 0; t < 1; t += 0.01) if (giantAt(t) >= 0.5 * giant.H) widthAtHalf = 2 * t * giant.R;
check("giant: at least 400 blocks high", giant.H >= 400, `${giant.H.toFixed(0)} blocks`);
check("giant: a massif, not a wall (width at half height at least 2 x its height)", widthAtHalf >= 2 * giant.H, `${widthAtHalf.toFixed(0)} wide at half of ${giant.H.toFixed(0)}`);

/* ---------- beds of rock ---------- */
let monotone = true, inverse = true, continuous = true;
for (let k = 0; k < 4000; k++) {
  const w = (k % 5) / 4, P = 9 + (k % 12), id = 1000 + (k % 17), u = k * 0.37 - 300, o = (k % 23) - 11;
  const h = u + ledge(u, P, w, id), h2 = u + 0.05 + ledge(u + 0.05, P, w, id);
  if (h2 < h - 1e-9) monotone = false;
  if (Math.abs(ledge(Math.round(u / P) * P, P, w, id)) > 1e-9) continuous = false;
  const kk = Math.floor(u / P), c = cliffShare(hardnessOf(id, kk)), phi = u / P - kk, bed = bedAt(h - o + o, P, w, id); // height h with bed offset o is v = h (o is added to both sides)
  if (w === 1 && Math.abs(phi - (1 - c)) > 0.02 && Math.abs(phi) > 0.02 && Math.abs(phi - 1) > 0.02 && bed.cliff !== phi >= 1 - c) inverse = false;
}
check("beds: the ground never goes down as the smooth ground goes up", monotone);
check("beds: the stair is continuous at every bed boundary", continuous);
check("beds: bedAt is the inverse of ledge (cliff cells are on the cliff)", inverse);

/* ---------- determinism, era gating ---------- */
const sample = (gen, n = 40) => { let s = 0; for (let i = 0; i < n * n; i++) s += gen.profile((i % n) * 311 - 6000, Math.floor(i / n) * 311 - 6000).h * (1 + (i % 7)); return s; };
check("determinism: the same seed gives the same ground", sample(createTerrain("det-seed", ERA_TERRAIN)) === sample(createTerrain("det-seed", ERA_TERRAIN)));
check("determinism: a different seed gives different ground", sample(createTerrain("det-seed", ERA_TERRAIN)) !== sample(createTerrain("det-seed-2", ERA_TERRAIN)));
check("era gating: eras 1 to 4 have the same ground", sample(createTerrain("gate", 1)) === sample(createTerrain("gate", ERA_ORGANIC)) && sample(createTerrain("gate", 1)) === sample(createTerrain("gate", ERA_STORE)) && sample(createTerrain("gate", 1)) === sample(createTerrain("gate", ERA_FARMS)));
check("era gating: era 5 has other ground", sample(createTerrain("gate", 1)) !== sample(createTerrain("gate", ERA_TERRAIN)));
check("a new world gets era 5 or later", CURRENT_ERA >= ERA_TERRAIN);
const g3 = createTerrain("gate", ERA_FARMS), g4 = createTerrain("gate", ERA_TERRAIN);
check("only era 5 has massifs on profiles", g3.profile(0, 0).rel == null && "rel" in g4.profile(0, 0));

/* ---------- soil on steep ground (blocks) ---------- */
/** Query. The first 16 x 16 column, scanning a seed's land, that holds at least MIN_STEEP columns of slope 1.2 or more inside a massif. */
function steepColumn(gen) {
  for (let cz = -40; cz < 40; cz++) for (let cx = -40; cx < 40; cx++) {
    let steep = 0;
    for (let z = 1; z < CS - 1; z++) for (let x = 1; x < CS - 1; x++) {
      const wx = cx * CS + x, wz = cz * CS + z, p = gen.profile(wx, wz);
      if (p.rel && p.h > SEA + 8 && Math.max(Math.abs(gen.profile(wx + 1, wz).h - p.h), Math.abs(gen.profile(wx, wz + 1).h - p.h)) >= 1.2) steep++;
    }
    if (steep >= 12) return [cx, cz];
  }
  return null;
}
const MIN_STEEP_FOUND = 1;
const soilGen = createTerrain("s05", ERA_TERRAIN), spot = steepColumn(soilGen);
check("found a column with steep massif ground", spot !== null, spot ? `column ${spot}` : "none in 80 x 80 columns");
if (spot) {
  const col = soilGen.generateColumn(spot[0], spot[1]).blocks, colH = col.length / CS / CS;
  const SOIL = new Set([ID.grass, ID.dirt, ID.snowdirt, ID.peat, ID.mud]);
  let steepSoil = 0, steepRock = 0;
  for (let z = 1; z < CS - 1; z++) for (let x = 1; x < CS - 1; x++) {
    const wx = spot[0] * CS + x, wz = spot[1] * CS + z, p = soilGen.profile(wx, wz);
    if (!p.rel || Math.max(Math.abs(soilGen.profile(wx + 1, wz).h - p.h), Math.abs(soilGen.profile(wx, wz + 1).h - p.h), Math.abs(soilGen.profile(wx - 1, wz).h - p.h), Math.abs(soilGen.profile(wx, wz - 1).h - p.h)) < 1) continue;
    let y = colH - 1; while (y > 0 && (col[(y * CS + z) * CS + x] === 0 || col[(y * CS + z) * CS + x] === ID.snow)) y--;
    if (SOIL.has(col[(y * CS + z) * CS + x])) steepSoil++; else steepRock++;
  }
  check("no soil on ground steeper than 45 degrees", steepSoil === 0 && steepRock >= MIN_STEEP_FOUND, `${steepSoil} soil, ${steepRock} rock surface blocks on steep columns`);
  const again = soilGen.generateColumn(spot[0], spot[1]).blocks;
  check("determinism: a generated column is identical the second time", again.length === col.length && again.every((v, i) => v === col[i]));
}
console.log(failed ? `terrain295: ${failed} check(s) failed` : "terrain295: all checks passed");
process.exit(failed ? 1 : 0);
