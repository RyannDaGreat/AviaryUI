// The underground is a mosaic, not a stack of layers (owner's complaints 90, 91, 201, 202, 249, 282: "a certain z in which everything is crystal, a certain z in
// which everything is lava", unlike Terraria). This test samples the biome of the underground over a 4000 x 4000 block area at every depth band, on several seeds,
// and checks the rules below. Run: node tests/biome_mosaic.mjs     Exit code 1 when a check fails.
//
// RULES (design numbers in comments; each rule is a hard test):
//  A. share: at any depth band no biome holds more than a third of the columns, and the plain background (no biome: the layer's own stone) holds at most 60%.
//  B. size: the horizontal autocorrelation length (1/e) of the biome id at each band lies in [100, 900] blocks. Regions are discs of radius 50 to 1000 (design: 100 to 1500
//     blocks across), whose correlation length is about their radius. A layer-wide look never decays (null), which fails.
//  C. mix: any 1000 x 1000 window holds at least 3 distinct ids (biomes or plain background) at every band.
//  D. repeat: every biome has at least 2 regions in the area on each seed, and over the seeds its regions differ in size by at least 1.4 times (largest / smallest radius).
//  E. depth: depth only limits where a biome can appear: at least 10 biomes reach across a layer boundary, and at every band at least 6 biomes can appear (their
//     clip window holds the band).
//  F. rock: hard and soft rock zones exist: some biome has an inner rock of pick tier 3 or more (needs an iron pick or better), some has a soft inner rock.
import {BIOMES, biomeAt, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {LAYERS} from "../src/game/deep/layers.js";
import {layerAt} from "../src/game/deep/index.js";
import {blocks, ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const SEEDS = [1, 2, 3], AREA = 4000, STEP = 80, N = AREA / STEP;
const BANDS = [-50, -150, -250, -350, -450, -550, -650, -750, -850, -950, -1005];
const MAX_BIOME_SHARE = 1 / 3, MAX_PLAIN_SHARE = 0.6;
const CORR_LENGTH = [100, 900], WINDOW = 1000, MIN_DISTINCT = 3;
const MIN_REGIONS = 2, MIN_SIZE_SPREAD = 1.4, MIN_CROSSING = 10, MIN_AT_BAND = 6;
const REGION_RINGS = 4;
/** Built set pieces whose lens must hold a plan of a fixed size, so they declare a narrow radius range on purpose: the Sunken Library hall (radius 125 to 160) and the Lava Lakes dome (160 to 230, a dome at most 190 blocks round). Their regions need not differ 1.4 times in size. */
const BUILT_SIZE = new Set(["sunken_library", "lava_lakes"]);
const HARD_TIER = 3, SOFT_HARDNESS = 0.7; // blocks.js: iron_ore is tier 2, lodestone 3; clay hardness 0.7

/**
 * Pure function. Share of each distinct value in an array, largest first.
 *
 * @param {string[]} ids @returns {[string, number][]}
 * @example shares(["a", "a", "b", "a"]) // [["a", 0.75], ["b", 0.25]]
 */
const shares = ids => { const m = new Map(); for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1); return [...m].map(([id, n]) => [id, n / ids.length]).sort((a, b) => b[1] - a[1]); };

/**
 * Pure function. Normalised autocorrelation of a square id grid along x and z at lags 1..maxLag cells: (P(same) - S) / (1 - S) with S the chance two random cells match.
 *
 * @param {string[][]} grid @param {number} maxLag @returns {number[]}
 * @example autocorr([["a", "a"], ["b", "b"]], 1) // [0] (x: same; z: never; at S = 0.5 the mix is 0.5)
 */
const autocorr = (grid, maxLag) => {
  const n = grid.length, S = shares(grid.flat()).reduce((s, [, v]) => s + v * v, 0), out = [];
  for (let d = 1; d <= maxLag; d++) {
    let same = 0, cnt = 0;
    for (let z = 0; z < n; z++) for (let x = 0; x + d < n; x++) { same += grid[z][x] === grid[z][x + d]; same += grid[x][z] === grid[x + d][z]; cnt += 2; }
    out.push(S >= 1 ? 1 : (same / cnt - S) / (1 - S));
  }
  return out;
};

/**
 * Pure function. The distance (blocks) where a correlation curve first falls under 1/e, interpolated; null when it never does.
 *
 * @param {number[]} r - correlation at lags of 1, 2, ... cells @returns {number|null}
 * @example corrLength([1, 0.5, 0.2, 0]) // 240 at STEP 80 (between lag 2 and 3 cells)
 */
const corrLength = r => {
  const T = Math.exp(-1);
  if (r[0] < T) return STEP;
  for (let i = 1; i < r.length; i++) if (r[i] < T) return STEP * (i + 1 - (T - r[i]) / (r[i - 1] - r[i]));
  return null;
};

/**
 * Pure function. The fewest distinct ids in any window of `win` blocks (cells step half a window) over a square id grid.
 *
 * @param {string[][]} grid @param {number} win @returns {number}
 * @example leastDistinct([["a", "b"], ["a", "b"]], 80) // 1 at STEP 80 (a window is one cell)
 */
const leastDistinct = (grid, win) => {
  const w = Math.max(1, Math.round(win / STEP)), n = grid.length;
  let least = Infinity;
  for (let z0 = 0; z0 + w <= n; z0 += Math.max(1, w >> 1)) for (let x0 = 0; x0 + w <= n; x0 += Math.max(1, w >> 1)) {
    const s = new Set();
    for (let z = z0; z < z0 + w; z++) for (let x = x0; x < x0 + w; x++) s.add(grid[z][x]);
    least = Math.min(least, s.size);
  }
  return least;
};

/** The id of a point: the biome's id, else `bg:` and the layer's own id. */
const idAt = (seed, x, y, z) => biomeAt(seed, x, y, z)?.biome.id ?? `bg:${layerAt(seed, x, y, z).id}`;

console.log(`sampling ${SEEDS.length} seeds x ${BANDS.length} bands of ${N * N} columns`);
for (const y of BANDS) {
  const grids = SEEDS.map(seed => Array.from({length: N}, (_, iz) => Array.from({length: N}, (_, ix) => idAt(seed, ix * STEP - AREA / 2, y, iz * STEP - AREA / 2))));
  const worstBiome = [], worstPlain = [], lengths = [], leasts = [];
  for (const grid of grids) {
    const sh = shares(grid.flat()), biomes = sh.filter(([id]) => !id.startsWith("bg:")), plain = sh.filter(([id]) => id.startsWith("bg:")).reduce((s, [, v]) => s + v, 0);
    worstBiome.push(biomes.length ? biomes[0] : ["none", 0]); worstPlain.push(plain);
    lengths.push(corrLength(autocorr(grid, N >> 1))); leasts.push(leastDistinct(grid, WINDOW));
  }
  const biggest = worstBiome.reduce((a, b) => (b[1] > a[1] ? b : a)), plainMax = Math.max(...worstPlain), tag = `y ${y}`;
  check(`A ${tag}: no biome over a third of the columns`, biggest[1] <= MAX_BIOME_SHARE, `${biggest[0]} ${(100 * biggest[1]).toFixed(0)}%`);
  check(`A ${tag}: plain background at most 60%`, plainMax <= MAX_PLAIN_SHARE, `${(100 * plainMax).toFixed(0)}%`);
  check(`B ${tag}: correlation length ${CORR_LENGTH[0]}..${CORR_LENGTH[1]} blocks`, lengths.every(l => l !== null && l >= CORR_LENGTH[0] && l <= CORR_LENGTH[1]), JSON.stringify(lengths.map(l => l && Math.round(l))));
  check(`C ${tag}: at least ${MIN_DISTINCT} distinct ids in any 1000 x 1000 window`, Math.min(...leasts) >= MIN_DISTINCT, `least ${Math.min(...leasts)}`);
}

/* D: regions per biome in the area, over the seeds */
const inArea = b => Math.abs(b.x) <= AREA / 2 && Math.abs(b.z) <= AREA / 2;
for (const [i, biome] of BIOMES.entries()) {
  const perSeed = SEEDS.map(seed => blobsOfBiome(seed, i + 1, 0, 0, REGION_RINGS).filter(inArea)), radii = perSeed.flat().map(b => b.r);
  const spread = radii.length ? Math.max(...radii) / Math.min(...radii) : 0;
  check(`D ${biome.id}: at least ${MIN_REGIONS} regions in the area on every seed`, perSeed.every(l => l.length >= MIN_REGIONS), JSON.stringify(perSeed.map(l => l.length)));
  // a biome with `place.first` is a built city drawn once at a fixed size (buried_halls.js: a lens of 160 to 170 blocks, because the whole plan must fit inside it), so its regions cannot differ in size
  check(`D ${biome.id}: regions differ in size`, biome.place.first === true || BUILT_SIZE.has(biome.id) || spread >= MIN_SIZE_SPREAD, `${spread.toFixed(2)}x`);
}

/* E: depth ranges overlap layers; any band has many biomes that can appear */
const bounds = LAYERS.slice(0, -1).map(l => l.bottom);
const windowOf = b => { const rows = [b.place].flat().filter(Boolean); return [Math.max(...rows.map(r => r.clip[0])), Math.min(...rows.map(r => r.clip[1]))]; };
const crossing = BIOMES.filter(b => { const [top, bottom] = windowOf(b); return bounds.some(y => y < top && y > bottom); });
check(`E at least ${MIN_CROSSING} biomes reach across a layer boundary`, crossing.length >= MIN_CROSSING, `${crossing.length}: ${crossing.map(b => b.id).join(" ")}`);
for (const y of BANDS) {
  const here = BIOMES.filter(b => { const [top, bottom] = windowOf(b); return y <= top && y >= bottom; });
  check(`E y ${y}: at least ${MIN_AT_BAND} biomes can appear`, here.length >= MIN_AT_BAND, `${here.length}`);
}

/* F: hard and soft rock */
const inner = BIOMES.map(b => b.inner && blocks[ID[b.inner]]).filter(Boolean);
check("F some biome has a hard inner rock (pick tier 3 or more)", inner.some(b => (b.tier ?? 0) >= HARD_TIER), inner.map(b => `${b.key}:${b.tier ?? 0}`).join(" "));
check("F some biome has a soft inner rock", inner.some(b => (b.tier ?? 0) === 0 && b.hardness <= SOFT_HARDNESS), "");

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all biome mosaic checks passed");
