// Checks of the sound environment code that need no browser: ray scan of synthetic worlds, preset choice, occlusion, impulse responses.
// Usage: node apps/voxel/tests/sound.mjs   (exit code 1 when a check fails)
import {buildTables} from "../src/game/sound/materials.js";
import {Environment} from "../src/game/sound/environment.js";
import {createOcclusion} from "../src/game/sound/occlusion.js";
import {PRESETS, makeImpulseResponse} from "../src/game/sound/reverbs.js";
import {presetWeights, reverbTime} from "../src/game/sound/analysis.js";
import * as W from "../src/game/sound/testworlds.js";
import {ambienceFilter, wetScale, returnCutoff} from "../src/game/sound/analysis.js";
import {birdRate, surfLevel, humLevel} from "../src/game/sound/scene.js";
import {stepSound} from "../src/game/sound/footsteps.js";
import {toFilter} from "../src/game/sound/occlusion.js";

const tables = buildTables();
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const top = w => Object.entries(w).sort((a, b) => b[1] - a[1])[0];
const fmt = o => Object.entries(o).filter(([, v]) => v > 0.01).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ");

const EXPECT = [[W.meadow(), "field"], [W.snowField(), "field"], [W.cave(12, 6), "cave"], [W.cave(40, 22, "cavern", undefined), "cavern"], [W.hall(), "hall"], [W.smallRoom(), "smallRoom"], [W.forest(), "forest"]];
for (const [world, want] of EXPECT) {
  const env = new Environment(world.get, tables);
  env.setHead(...world.head, false);
  env.scanNow();
  const m = env.description, [best, share] = top(presetWeights(m, false));
  check(`scan ${world.name}: ${want}`, best === want && share > 0.6, `-> ${best} ${share.toFixed(2)}; sky ${m.sky.toFixed(2)} open ${m.openness.toFixed(2)} dist ${m.meanDist.toFixed(1)} rt60 ${m.rt60.toFixed(2)} natural ${m.natural.toFixed(2)} leaf ${m.leaf.toFixed(2)} snow ${m.snow.toFixed(2)}`);
}
check("underwater preset", presetWeights({sky: 1, leaf: 0, walled: 0, rt60: 1, natural: 1}, true).underwater === 1);
check("eyring: open ground is short", reverbTime(30, 0.9) < 1.2);

// occlusion
const cases = [["clear line", W.twoRooms(1), [-8.5, 31.6, 0.5], 1, 0], ["one stone block between rooms", W.twoRooms(1), [3.5, 31.6, 0.5], 1, 1], ["three stone blocks", W.twoRooms(3), [5.5, 31.6, 0.5], 1, 3]];
for (const [name, world, src] of cases) {
  const occ = createOcclusion(world.get, tables), l = world.head, r = occ.occlude(...src, ...l);
  console.log("    ", name, JSON.stringify({gain: +r.gain.toFixed(4), cutoff: r.cutoff, blocked: r.blocked, detour: r.detour}));
}
{
  const a = createOcclusion(W.twoRooms(1).get, tables), l = W.twoRooms(1).head;
  const clear = a.occlude(-8.5, 31.6, 0.5, ...l), wall = a.occlude(3.5, 31.6, 0.5, ...l);
  check("clear line is untouched", clear.gain === 1 && clear.cutoff === Infinity);
  check("wall muffles and softens", wall.gain < 0.3 && wall.cutoff < 5000, `gain ${wall.gain.toFixed(3)} cutoff ${wall.cutoff}`);
  const door = W.twoRooms(1, true), b = createOcclusion(door.get, tables), around = b.occlude(3.5, 31.6, 2.5, ...door.head);
  console.log("     doorway", JSON.stringify(around));
  check("doorway beats the wall", around.detour && around.gain > wall.gain * 3 && around.cutoff > wall.cutoff * 2, `gain ${around.gain.toFixed(3)} cutoff ${Math.round(around.cutoff)}`);
  const thick = W.twoRooms(3), c = createOcclusion(thick.get, tables), t3 = c.occlude(5.5, 31.6, 0.5, ...thick.head);
  check("thicker wall muffles more", t3.gain < wall.gain && t3.cutoff < wall.cutoff, `gain ${t3.gain.toFixed(4)} cutoff ${t3.cutoff}`);
}

// pure helpers: the examples in their docstrings
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;
check("birdRate noon wood", near(birdRate({daylight: 1, dawn: 0, sky: 1, leaf: 0.3, birdy: 1, rain: 0}), 13.3, 0.5), String(birdRate({daylight: 1, dawn: 0, sky: 1, leaf: 0.3, birdy: 1, rain: 0})));
check("birdRate night zero", birdRate({daylight: 0, dawn: 0, sky: 1, leaf: 0.3, birdy: 1, rain: 0}) === 0);
check("birdRate cave is faint", birdRate({daylight: 1, dawn: 0, sky: 0, leaf: 0, birdy: 1, rain: 0}) < 2, String(birdRate({daylight: 1, dawn: 0, sky: 0, leaf: 0, birdy: 1, rain: 0})));
check("surfLevel beach / inland / none", surfLevel(40, 10) === 1 && surfLevel(40, 44) === 0 && surfLevel(0, 5) === 0);
check("humLevel", humLevel(0) === 0 && near(humLevel(30), 0.5));
check("stepSound", stepSound("stone", {sprint: false, sneak: false, foot: 0, u: 0.5}).name === "step_stone" && stepSound("liquid", {sprint: false, sneak: true, foot: 0, u: 0}).name === "step_liquid" && near(stepSound("snow", {sprint: true, sneak: false, foot: 1, u: 0}).volume, 0.459));
check("ambienceFilter", ambienceFilter(1).cutoff === 20000 && ambienceFilter(1).gain === 1 && near(ambienceFilter(0).cutoff, 1100, 1) && near(ambienceFilter(0).gain, 0.55));
check("wetScale / returnCutoff", wetScale(0) === 1 && near(wetScale(0.5), 0.4) && near(wetScale(0.25), 0.7) && near(returnCutoff(0), 16000, 1) && near(returnCutoff(0.6), 4600, 100), `${returnCutoff(0.6)}`);
check("toFilter", toFilter(0, 0).gain === 1 && toFilter(0, 0).cutoff === Infinity && near(toFilter(20, 2).gain, 0.1) && toFilter(20, 2).cutoff === 4000);

// impulse responses: unit energy, decay time near the preset
const sr = 48000;
/** Seeded random in [0,1) so the impulse checks give the same result every run. */
const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const IR_ENERGY_TOLERANCE = 0.15; // the two channels share one normalisation, so each differs a little from 1
for (const [name, p] of Object.entries(PRESETS)) {
  const [l, r] = makeImpulseResponse(sr, p, seeded(7));
  let eL = 0, eR = 0;
  for (let i = 0; i < l.length; i++) { eL += l[i] * l[i]; eR += r[i] * r[i]; }
  // Schroeder backward integration -> time at -20 dB (T20 x 3)
  const edc = new Float64Array(l.length);
  let acc = 0;
  for (let i = l.length - 1; i >= 0; i--) { acc += l[i] * l[i]; edc[i] = acc; }
  const at = db => { const target = edc[0] * 10 ** (db / 10); for (let i = 0; i < edc.length; i++) if (edc[i] < target) return i / sr; return NaN; };
  const t20 = (at(-25) - at(-5)) * 3;
  check(`IR ${name}: energy 1, RT near ${p.rt}`, Math.abs(eL - 1) < IR_ENERGY_TOLERANCE && Math.abs(eR - 1) < IR_ENERGY_TOLERANCE && t20 > p.rt * 0.5 && t20 < p.rt * 1.6, `energy ${eL.toFixed(2)}/${eR.toFixed(2)} T20x3 ${t20.toFixed(2)} s (preset ${p.rt})`);
}

// ray cost
{
  const world = W.forest(), env = new Environment(world.get, tables);
  env.setHead(...world.head, false);
  for (let i = 0; i < 4000; i++) env.step(1 / 60);
  console.log(`     ray cost (node, forest): ${env.microsecondsPerRay.toFixed(1)} us per ray, ${(env.microsecondsPerRay * 4).toFixed(1)} us per frame`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
