// How much of the Underworld is open lava (owner msgs 282, 289: "the Underworld is 47 to 75% lava": lava should be a feature, not the floor).
// Samples the same numbers column.js uses (province, region, underworldColumn) over an 8000 x 8000 block area on five seeds and checks:
//  A. the share of columns whose sea surface is lava (not an island, not water, not a dry sea bed) stays between MIN_SHARE and MAX_SHARE on every seed;
//  B. no 1000 x 1000 block window is more than MAX_WINDOW lava (so no seed has a whole district of nothing but sea);
//  C. the lava regions are still the lava regions: Falls Reach holds more lava than the Underworld as a whole, Ash Plains and Ash Dunes less, and the Cinder Shoals (black dunes with lava only in the troughs) some, but less than the whole.
// Before the rebalance (2.3.8): mean 50.2% lava, windows 33 to 64%. Run: node tests/underworld_lava.mjs     Exit code 1 when a check fails.
import {makeNoise} from "../src/game/noise.js";
import {underworldColumn, seaLevel} from "../src/game/deep/underworld.js";
import {provinceAt, blendCharacter} from "../src/game/deep/provinces.js";
import {biomeAt} from "../src/game/deep/biomes/index.js";
import {underworldBiome, boundaryY, CAVE_LAYERS, UW_PROBE} from "../src/game/deep/column.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEEDS = [1, 2, 3, 4, 5], HALF = 4000, STEP = 80, WINDOW = 1000;
const MIN_SHARE = 0.15, MAX_SHARE = 0.4, MAX_WINDOW = 0.6;
const NOISE_NAMES = ["bound", "uw_roof", "uw_drip", "uw_isl", "uw_bed", "uw_hole"];

/**
 * Query (reads the seeded noise). Whether the sea surface of an Underworld column is open lava.
 *
 * @param {number} seed @param {object} N - noise fields @param {number} x @param {number} z
 * @returns {{lava: boolean, region: string}} region: the id of the biome the column lies in, or "plain"
 */
function lavaAt(seed, N, x, z) {
  const hit = biomeAt(seed, x, UW_PROBE, z);
  const u = underworldBiome(seed, x, z, blendCharacter(provinceAt(seed, x, z), "underworld", CAVE_LAYERS), hit);
  const col = underworldColumn(seed, N, x, z, boundaryY(N, CAVE_LAYERS - 1, x, z), u, false);
  return {lava: !u.water && seaLevel(u) > col.bed && (col.land === -Infinity || col.land < seaLevel(u)), region: hit?.biome?.id ?? "plain"};
}

/** The least share of lava the Cinder Shoals must keep: the troughs between the dunes. */
const SHOALS_MIN = 0.08;

const seeds = SEEDS.map(seed => {
  const N = Object.fromEntries(NOISE_NAMES.map(k => [k, makeNoise(seed, `deep_${k}`)]));
  const all = {lava: 0, n: 0}, windows = new Map(), regions = new Map();
  for (let z = -HALF; z < HALF; z += STEP) for (let x = -HALF; x < HALF; x += STEP) {
    const {lava, region} = lavaAt(seed, N, x, z), key = `${Math.floor(x / WINDOW)},${Math.floor(z / WINDOW)}`;
    for (const t of [all, windows.get(key) ?? windows.set(key, {lava: 0, n: 0}).get(key), regions.get(region) ?? regions.set(region, {lava: 0, n: 0}).get(region)]) { t.n++; t.lava += lava; }
  }
  return {seed, share: all.lava / all.n, windowMax: Math.max(...[...windows.values()].map(w => w.lava / w.n)), regions: new Map([...regions].map(([id, t]) => [id, t.lava / t.n]))};
});

for (const s of seeds) {
  check(`seed ${s.seed}: lava share ${(100 * s.share).toFixed(1)}% is between ${100 * MIN_SHARE}% and ${100 * MAX_SHARE}%`, s.share >= MIN_SHARE && s.share <= MAX_SHARE);
  check(`seed ${s.seed}: no 1000-block window over ${100 * MAX_WINDOW}% lava`, s.windowMax <= MAX_WINDOW, `worst ${(100 * s.windowMax).toFixed(0)}%`);
  const r = id => s.regions.get(id);
  if (r("lava_falls") !== undefined) check(`seed ${s.seed}: Lava Falls is lava-heavier than the whole`, r("lava_falls") > s.share, `${(100 * r("lava_falls")).toFixed(0)}%`);
  if (r("cinder_shoals") !== undefined) check(`seed ${s.seed}: Cinder Shoals is dunes with lava in the troughs: some lava, less than the whole`, r("cinder_shoals") > SHOALS_MIN && r("cinder_shoals") < s.share, `${(100 * r("cinder_shoals")).toFixed(0)}%`);
  if (r("ash_plains") !== undefined) check(`seed ${s.seed}: Ash Plains is lava-lighter than the whole`, r("ash_plains") < s.share, `${(100 * r("ash_plains")).toFixed(0)}%`);
  if (r("ash_dunes") !== undefined) check(`seed ${s.seed}: Ash Dunes is dry`, r("ash_dunes") < 0.1, `${(100 * r("ash_dunes")).toFixed(0)}%`);
}

console.log(failed ? `${failed} check(s) FAILED` : "all Underworld lava checks passed");
process.exit(failed ? 1 : 0);
