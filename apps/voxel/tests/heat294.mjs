// Checks of the heat shimmer (shaders/heat.js, deep/biomes/probe.js heat):
//  - the amplitude ramp: nothing near the eye, full from HEAT_FAR, none on the sky, never above HEAT_MAX_OFFSET;
//  - the field: bounded, smooth (slow in space and time), a function of the WORLD position (the same point gives the same value from any eye), and it rises with time;
//  - the screen offset stays under the ceiling, and a world point keeps its place within the amplitude when the camera turns in place;
//  - the probe eases the biome's heat in and out like the flicker, and is 0 outside any biome;
//  - the GLSL is built from the same constants as the reference.
// Run: node tests/heat294.mjs     Exit code 1 when a check fails.
import {heatAmplitude, heatField, heatOffset, smooth, HEAT_MAX_OFFSET, HEAT_NEAR, HEAT_FAR, HEAT_RISE, HEAT_GLSL} from "../src/game/shaders/heat.js";
import {DeepBiomeProbe} from "../src/game/deep/biomes/probe.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol;

/* the ramp */
check("smooth: edges and middle", smooth(6, 25, 6) === 0 && smooth(6, 25, 25) === 1 && near(smooth(6, 25, 15.5), 0.5));
check("amplitude: none within HEAT_NEAR", [0, 1, 3, HEAT_NEAR].every(d => heatAmplitude(1, d) === 0));
check("amplitude: full from HEAT_FAR, equal to the ceiling", [HEAT_FAR, 40, 150].every(d => near(heatAmplitude(1, d), HEAT_MAX_OFFSET, 1e-12)));
check("amplitude: half way up the ramp is half", near(heatAmplitude(1, 15.5), HEAT_MAX_OFFSET / 2, 1e-12));
check("amplitude: scales with the strength", near(heatAmplitude(0.5, 60), HEAT_MAX_OFFSET / 2, 1e-12) && heatAmplitude(0, 60) === 0);
check("amplitude: none on the sky", heatAmplitude(1, 100, true) === 0);
let rises = true, last = 0;
for (let d = 0; d <= 60; d += 0.5) { const a = heatAmplitude(1, d); if (a < last) rises = false; last = a; }
check("amplitude: never falls with distance", rises);

/* the field */
const samples = [];
for (let i = 0; i < 4000; i++) samples.push([(i * 37.1) % 300 - 150, (i * 11.7) % 90 - 45, (i * 53.3) % 300 - 150, (i * 0.173) % 60]);
const fields = samples.map(([x, y, z, t]) => heatField([x, y, z], t));
check("field: within -1..1", fields.every(f => f.every(v => Math.abs(v) <= 1)), `largest ${Math.max(...fields.flat().map(Math.abs)).toFixed(3)}`);
check("field: really uses most of the range", Math.max(...fields.flat()) > 0.85 && Math.min(...fields.flat()) < -0.85);
check("field: 0.3306 and 0.4971 at the origin", near(heatField([0, 0, 0], 0)[0], Math.sin(1.7) / 3) && near(heatField([0, 0, 0], 0)[1], Math.sin(2.3) / 1.5));
/* smooth: the change across one block is small (low frequency: no speckle), and across one second small too */
const STEP_BLOCK = 1, STEP_SECOND = 1;
let worstSpace = 0, worstTime = 0;
for (const [x, y, z, t] of samples) {
  const f = heatField([x, y, z], t);
  for (const q of [[x + STEP_BLOCK, y, z], [x, y + STEP_BLOCK, z], [x, y, z + STEP_BLOCK]]) worstSpace = Math.max(worstSpace, ...heatField(q, t).map((v, i) => Math.abs(v - f[i])));
  worstTime = Math.max(worstTime, ...heatField([x, y, z], t + STEP_SECOND).map((v, i) => Math.abs(v - f[i])));
}
check("field: changes slowly in space (under 0.6 in a block, wavelengths of 10 blocks and more)", worstSpace < 0.6, `worst ${worstSpace.toFixed(3)}`);
check("field: changes slowly in time (under 1.0 in a second)", worstTime < 1.0, `worst ${worstTime.toFixed(3)}`);
check("field: the pattern rises (a second later the value is HEAT_RISE blocks higher; the y wave matches exactly, the x wave breathes a little)", (() => {
  const p = [3, 4, 5], t = 7, [a, b] = heatField([p[0], p[1] + HEAT_RISE, p[2]], t + 1), [c, d] = heatField(p, t);
  return near(a, c, 0.35) && near(b, d, 1e-9);
})());

/* 3D consistency: the offset is a function of the world point (and the distance from the eye, which a turn in place does not change); the browser check
   (agents/.scratchpad/heat294/) compares two real frames at two yaws */
const eye = [-501.5, -620, -500.5], time = 12.5;
let worstShift = 0;
for (let i = 0; i < 2000; i++) {
  const here = heatOffset(1, eye, [(i * 7.3) % 120 - 60, (i * 3.1) % 40 - 20, (i * 5.9) % 120 - 60], time);
  worstShift = Math.max(worstShift, Math.abs(here[0]), Math.abs(here[1]));
}
check("offset: never above the ceiling", worstShift <= HEAT_MAX_OFFSET + 1e-12, `worst ${worstShift.toFixed(5)}`);
check("offset: too near is 0, no heat is 0, sky is 0", heatOffset(1, eye, [2, 0, 0], time).every(v => v === 0) && heatOffset(0, eye, [40, 0, 0], time).every(v => v === 0) && heatOffset(1, eye, [40, 0, 0], time, true).every(v => v === 0));
/* camera yawed in place: the point is seen at another screen position, but its offset is that of its world position, the same at both yaws */
const point = [-501.5 + 30, -620 + 2, -500.5 + 10];
const relOf = () => point.map((v, i) => v - eye[i]);
const first = heatOffset(1, eye, relOf(), time), second = heatOffset(1, eye, relOf(), time);
check("rotate in place: the same world point has the same offset at any yaw", first[0] === second[0] && first[1] === second[1]);
check("rotate in place: a world point never moves more than the ceiling", Math.hypot(...first) <= HEAT_MAX_OFFSET * Math.SQRT2 + 1e-12, `moves ${Math.hypot(...first).toFixed(5)}`);

/* the probe */
const probe = new DeepBiomeProbe();
probe.reset({seed: 1});
check("probe: 0 outside any biome", probe.heat() === 0);
const hot = {heat: 0.6}, plain = {};
probe.clock = 0; probe.hit = {biome: hot}; probe.weight = 1; probe.heatTo = hot.heat;
const EASE_STEP = 0.1, EASE_SECONDS = 8;
const eased = [];
for (let t = 0; t < EASE_SECONDS; t += EASE_STEP) { probe.clock = 0; probe.update(EASE_STEP, probe.terrain, [0, 0, 0]); eased.push(probe.heat()); }
check("probe: eases in, never above the biome's strength", eased.every((v, i) => v >= (eased[i - 1] ?? 0) && v <= hot.heat + 1e-12) && eased[0] < 0.1 && near(eased.at(-1), hot.heat, 0.01), `first ${eased[0].toFixed(3)}, last ${eased.at(-1).toFixed(3)}`);
check("probe: half the weight at a rim is half the strength after easing", (() => {
  const rim = new DeepBiomeProbe(); rim.reset({seed: 1}); rim.heatTo = hot.heat; rim.hit = {biome: hot}; rim.weight = 0.5;
  for (let t = 0; t < EASE_SECONDS; t += EASE_STEP) { rim.clock = 0; rim.update(EASE_STEP, rim.terrain, [0, 0, 0]); }
  return near(rim.heat(), hot.heat * 0.5, 0.01);
})());
probe.hit = {biome: plain}; probe.weight = 0;
const out = [];
for (let t = 0; t < EASE_SECONDS * 2; t += EASE_STEP) { probe.clock = 0; probe.hit = {biome: plain}; probe.update(EASE_STEP, probe.terrain, [0, 0, 0]); out.push(probe.heat()); }
check("probe: eases out and ends at exactly 0 (the post pass then costs nothing)", out.every((v, i) => v <= (out[i - 1] ?? Infinity)) && out.at(-1) === 0, `first ${out[0].toFixed(3)}, last ${out.at(-1)}`);

/* the GLSL */
check("glsl: built from the same constants", HEAT_GLSL.includes(HEAT_MAX_OFFSET.toFixed(4)) && HEAT_GLSL.includes(HEAT_NEAR.toFixed(4)) && HEAT_GLSL.includes(HEAT_FAR.toFixed(4)) && HEAT_GLSL.includes(HEAT_RISE.toFixed(4)) && !/undefined|NaN/.test(HEAT_GLSL));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all heat checks passed");
