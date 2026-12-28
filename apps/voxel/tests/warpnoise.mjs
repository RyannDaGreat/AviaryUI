// Warped-noise checks without a browser (game/warpnoise/math.js): the doc examples, and the statistics of the rounded split rule
// (splitShares) that the GPU gather pass uses: every output standard normal, outputs of one source independent, and a whole rounded
// warp of a 1D noise line (stretch, squeeze, shift) keeping mean 0, variance 1 and no correlation between neighbours.
// Run: node tests/warpnoise.mjs     Exit code 1 when a check fails.
import {splitShares, starChance, disparityPx, focalPx, blueSigma, gaussWeights, densityLabel, BLUE_INV_SIGMA} from "../src/game/warpnoise/math.js";
import {WARP_DEFAULTS, WARP_MODES} from "../src/game/warpnoise/options.js";
import {prevWindGlsl, motionVert} from "../src/game/warpnoise/shaders.js";
import {WIND_GLSL} from "../src/game/wind/index.js";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// doc examples
check("splitShares one taker copies", splitShares(1.5, [0.3])[0] === 1.5);
const two = splitShares(2, [1, -1]);
check("splitShares two takers", near(two[0], 2.414213562373095, 1e-12) && near(two[1], 0.41421356237309515, 1e-12));
check("splitShares sum is sqrt(k) X", near(splitShares(2, [0.5, 0.5]).reduce((a, b) => a + b), 2 * Math.SQRT2, 1e-12));
let threw = false; try { splitShares(1, []); } catch { threw = true; }
check("splitShares with no taker throws", threw);
check("starChance black keeps the floor", near(starChance(0, {density: 0.02, floor: 0.25, gamma: 0.6}), 0.005, 1e-12));
check("starChance white is the density", near(starChance(1, {density: 0.02, floor: 0.25, gamma: 0.6}), 0.02, 1e-12));
check("starChance floor 0 gamma 1 sends black to zero", starChance(0, {density: 0.02, floor: 0, gamma: 1}) === 0);
check("focalPx", near(focalPx(1000, 90), 500, 1e-9) && Math.round(focalPx(1080, 78)) === 667);
check("disparityPx", near(disparityPx(10, 0.1, 1000, 90), 5, 1e-9) && disparityPx(1e9, 0.1, 1000, 90) < 1e-6);
check("blueSigma", near(blueSigma(), 1.2732395447351628, 1e-12));
check("gaussWeights", gaussWeights(1, 1).map(w => w.toFixed(3)).join() === "0.274,0.452,0.274" && near(gaussWeights(blueSigma(), 4).reduce((a, b) => a + b), 1, 1e-12));
check("gaussWeights has the shader's 9 taps", gaussWeights(blueSigma(), 4).length === 9);
check("densityLabel", densityLabel(-1.5) === "1 in 32 pixels" && densityLabel(0) === "every pixel");
check("BLUE_INV_SIGMA has 10 passes", BLUE_INV_SIGMA.length === 10);
check("prevWindGlsl renames the wind for the last frame", prevWindGlsl("uniform float uWindStrength;\nvec3 windSway(vec3 wp) { return vec3(uTime * uWindStrength); }") === "uniform float uWindStrengthP;\nvec3 windSwayP(vec3 wp) { return vec3(uTimeP * uWindStrengthP); }");
check("motionVert builds from the real wind code", motionVert({wind: WIND_GLSL, maxSway: 0.25, leafBend: 2, flowDrift: 3}).includes("windSwayP") && !/\bwindSway\(pp/.test(motionVert({wind: WIND_GLSL, maxSway: 0.25, leafBend: 2, flowDrift: 3})));
threw = false; try { prevWindGlsl("void main() {}"); } catch { threw = true; }
check("prevWindGlsl throws without windSway", threw);
check("default mode is a mode", WARP_MODES.some(([id]) => id === WARP_DEFAULTS.mode));

// seeded normals (mulberry32 + Box-Muller)
let state = 12345;
const rand = () => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), state | 1); t = (t + Math.imul(t ^ (t >>> 7), t | 61)) | 0; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; };
const randn = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());

// split statistics: k takers of one source
for (const k of [2, 3, 5]) {
  const N = 40000, sum = new Array(k).fill(0), sq = new Array(k).fill(0);
  let cross = 0;
  for (let i = 0; i < N; i++) {
    const out = splitShares(randn(), Array.from({length: k}, randn));
    out.forEach((v, j) => { sum[j] += v; sq[j] += v * v; });
    cross += out[0] * out[1];
  }
  const v0 = sq[0] / N - (sum[0] / N) ** 2;
  check(`split k=${k}: mean 0, variance 1, independent`, near(sum[0] / N, 0, 0.03) && near(v0, 1, 0.04) && near(cross / N, 0, 0.03), `mean ${(sum[0] / N).toFixed(3)} var ${v0.toFixed(3)} cov ${(cross / N).toFixed(3)}`);
}

/**
 * Near-pure function (advances the seeded RNG). One rounded warp step of a 1D noise line: pixel d takes source round(d + b(d)) (inside the line,
 * else fresh noise), every source split among its takers.
 */
function warpLine(noise, back) {
  const n = noise.length, src = Array.from({length: n}, (_, d) => Math.floor(d + 0.5 + back(d)));
  const takers = new Map();
  src.forEach((s, d) => { if (s >= 0 && s < n) (takers.get(s) ?? takers.set(s, []).get(s)).push(d); });
  const out = new Float64Array(n);
  src.forEach((s, d) => { if (!(s >= 0 && s < n)) out[d] = randn(); });
  for (const [s, ds] of takers) splitShares(noise[s], ds.map(() => randn())).forEach((v, j) => { out[ds[j]] = v; });
  return out;
}
const stats = a => {
  const n = a.length, mean = a.reduce((x, y) => x + y, 0) / n, v = a.reduce((x, y) => x + (y - mean) ** 2, 0) / n;
  let c = 0; for (let i = 1; i < n; i++) c += (a[i] - mean) * (a[i - 1] - mean);
  return {mean, v, corr: c / (n - 1) / v};
};
const L = 200000;
let line = Float64Array.from({length: L}, randn);
const steps = [["stretch (zoom in 1.3 %)", d => -0.013 * (d - L / 2)], ["squeeze (zoom out 2 %)", d => 0.02 * (d - L / 2)], ["shift 0.4 px", () => -0.4], ["shift 37.6 px", () => 37.6]];
for (let round = 0; round < 3; round++) for (const [name, back] of steps) {
  line = warpLine(line, back);
  const s = stats(line);
  check(`warp round ${round + 1} ${name}: white noise`, near(s.mean, 0, 0.01) && near(s.v, 1, 0.015) && Math.abs(s.corr) < 0.01, `mean ${s.mean.toFixed(4)} var ${s.v.toFixed(4)} lag-1 corr ${s.corr.toFixed(4)}`);
}
// a stretch carries the old values: neighbours that came from one source still add up to sqrt(k) X
const before = Float64Array.from({length: 1000}, randn);
const after = warpLine(before, d => -0.5 * (d - 500)); // 2x stretch
let carried = 0, pairs = 0;
for (let d = 0; d < 1000; d++) { const s = Math.floor(d + 0.5 - 0.5 * (d - 500)); if (s >= 0 && s < 1000) { carried += after[d] * before[s]; pairs++; } }
check("a 2x stretch keeps 1/sqrt(2) of each value", near(carried / pairs, Math.SQRT1_2, 0.1), `corr with source ${(carried / pairs).toFixed(3)}`);

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
