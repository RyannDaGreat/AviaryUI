// Rain near the camera without a browser: the falling drops (weather/dropfield.js, the formulas of the vertex shader in float64 and in emulated float32).
// What it shows: (1) the old shader moved every drop sideways by metres each frame once the weather clock was in the thousands (the wind changes a little every frame and the
// shader multiplied the clock by the wind), so near rain was static; (2) a camera a million blocks out loses 1/16 block in the old formula; (3) the new formulas keep
// the drops on straight falls, and the rain around the camera is as thick at 1e6 as at the origin. Run: node tests/rainfx295.mjs
import assert from "node:assert/strict";
import {speedFactor, advanceDrift, cornerMod, boxSpot, wrap, SPEED_STEPS, SPEED_MIN, DRIFT_WRAP, DROP_GLSL} from "../src/game/weather/dropfield.js";
import {windNow} from "../src/game/weather/index.js";
import * as THREE from "three";
import {Precipitation, RAIN_BOX, NEAR_BOX, NEAR_COUNT, RAIN, RAIN_COUNT} from "../src/game/weather/precip.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const f32 = Math.fround;
let BOX = RAIN_BOX; const LEAN = RAIN.lean, FALL = RAIN.fall;
/** Seeded random numbers (mulberry32), so the tests do not change from run to run. */
const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seeds = (n, seed = 1) => { const r = rng(seed); return Array.from({length: n}, () => [r(), r(), r(), r()]); };
const mod32 = (x, m) => f32(x - f32(m * Math.floor(f32(x / m))));
const lAt = (centre, i) => centre[i] - BOX[i] / 2;

/** The old shader in float64: `mod(seed * box - uTime * vel * (0.85 + 0.3 w) - low, box)`, vel the wind of that moment. */
const oldRel = (s, t, vel, centre) => [0, 1, 2].map(i => wrap(s[i] * BOX[i] - t * vel[i] * (0.85 + 0.3 * s[3]) - lAt(centre, i), BOX[i]));
/** The old shader in float32 (each operation rounded; the uniforms are float32 too). */
const oldRel32 = (s, t, vel, centre) => [0, 1, 2].map(i => {
  const k = f32(0.85 + f32(0.3 * s[3])), low = f32(f32(centre[i]) - f32(BOX[i] * 0.5));
  return mod32(f32(f32(f32(s[i]) * BOX[i]) - f32(f32(t) * f32(f32(vel[i]) * k))) - low, BOX[i]);
});
/** The new shader in float32, from the uniforms the CPU would send (float64 -> float32 at the uniform). */
const newRel32 = (s, drift, lowMod) => {
  const k = f32(speedFactor(s[3]));
  return [0, 1, 2].map(i => mod32(f32(f32(f32(s[i] * BOX[i]) - f32(f32(drift[i]) * k)) - f32(lowMod[i])), BOX[i]));
};
/** The exact position of a drop in the box: float64, from the unwrapped drift. */
const exactRel = (s, driftTotal, centre) => [0, 1, 2].map(i => wrap(s[i] * BOX[i] - driftTotal[i] * speedFactor(s[3]) - lAt(centre, i), BOX[i]));
const circ = (a, b, m) => { const d = wrap(a - b, m); return Math.min(d, m - d); };

test("drift helpers: wrap, speed steps, drift wrap", () => {
  assert.equal(wrap(-1, 44), 43); assert.equal(wrap(90, 44), 2);
  assert.equal(speedFactor(0), SPEED_MIN); assert.ok(Math.abs(speedFactor(0.9999) - (SPEED_MIN + (SPEED_STEPS - 1) / DRIFT_WRAP)) < 1e-12);
  assert.deepEqual(advanceDrift([0, 0, 0], [1, -27, 0], 2, [44, 30, 44]), [2, 546, 0]);
  assert.deepEqual(cornerMod([1000000, 50, 0], [44, 30, 44]), [34, 5, 22]);
  assert.ok(DROP_GLSL.includes("speedFactor") && !DROP_GLSL.includes("sin("));
});

test("wrapping the drift moves no drop (any drop speed, any wrapped amount, camera a million blocks out)", () => {
  const centre = [1000000.37, 120.5, -1000000.81];
  for (const s of seeds(300)) {
    const total = [123456.789, -4.4e6, -98765.4321], wrapped = advanceDrift([0, 0, 0], total, 1, BOX);
    const a = boxSpot(s, speedFactor(s[3]), wrapped, cornerMod(centre, BOX), BOX), b = exactRel(s, total, centre);
    for (let i = 0; i < 3; i++) assert.ok(circ(a[i], b[i], BOX[i]) < 1e-6, `axis ${i}: ${a[i]} vs ${b[i]}`);
  }
});

test("OLD shader: with the clock at 3000 s and the real gusting wind, most drops jump metres between two frames (rain reads as static); NEW: none do", () => {
  const l = {wind: 0.5, charge: 0.3, windX: 3, windZ: 4}, dt = 1 / 60, centre = [10, 80, 10], list = seeds(400, 7);
  let oldJumps = 0, newJumps = 0, n = 0;
  let drift = [0, 0, 0];
  const velAt = t => { const w = windNow(l, t).vector; return [w[0] * LEAN, -FALL, w[1] * LEAN]; };
  for (let frame = 0; frame < 120; frame++) {
    const t0 = 3000 + frame * dt, t1 = t0 + dt, v0 = velAt(t0), v1 = velAt(t1);
    const driftNext = advanceDrift(drift, v1, dt, BOX);
    for (const s of list) {
      const k = speedFactor(s[3]);
      const oldStep = oldRel(s, t1, v1, centre).map((x, i) => circ(x, oldRel(s, t0, v0, centre)[i], BOX[i]));
      const newA = boxSpot(s, k, drift, cornerMod(centre, BOX), BOX), newB = boxSpot(s, k, driftNext, cornerMod(centre, BOX), BOX);
      const newStep = newB.map((x, i) => circ(x, newA[i], BOX[i]));
      const expected = v1.map(v => Math.abs(v) * k * dt);
      n++;
      if (oldStep.some((d, i) => d > expected[i] + 0.5)) oldJumps++;
      if (newStep.some((d, i) => Math.abs(d - Math.min(expected[i], BOX[i] - expected[i])) > 1e-6)) newJumps++;
    }
    drift = driftNext;
  }
  console.log(`   frames of drops that jumped more than half a block beyond their speed: old ${(100 * oldJumps / n).toFixed(1)}%, new ${(100 * newJumps / n).toFixed(1)}%`);
  assert.ok(oldJumps / n > 0.5, "the old formula should show the bug");
  assert.equal(newJumps, 0);
});

test("a camera far out: error of where the GPU puts a drop, in view space (blocks): OLD grows with the distance, NEW stays at 1e-4", () => {
  // view space = the drop's position from the camera. OLD: the shader rounds the world position (low + rel) and the view matrix adds a translation of the camera's size.
  // NEW: the shader works from the box corner and the camera, small numbers only. t is small here so that only the position matters (the clock is the next test).
  const rows = [];
  for (const x of [0, 1e5, 1e6]) {
    const centre = [x + 0.47, 90.2, -x - 0.61], list = seeds(500, 11), t = 100.5, vel = [8, -27, -4.5];
    let eOld = 0, eNew = 0;
    for (const s of list) {
      const total = vel.map(v => v * t), exact = exactRel(s, total, centre).map((r, i) => r - BOX[i] / 2), exactOld = oldRel(s, t, vel, centre).map((r, i) => r - BOX[i] / 2);
      const rel32 = oldRel32(s, t, vel, centre), low32 = centre.map((c, i) => f32(f32(c) - f32(BOX[i] * 0.5)));
      const dOld = rel32.map((r, i) => f32(f32(low32[i] + r) + f32(-centre[i])));
      const drift = advanceDrift([0, 0, 0], total, 1, BOX), dNew = newRel32(s, drift, cornerMod(centre, BOX)).map((r, i) => f32(r - BOX[i] / 2));
      for (let i = 0; i < 3; i++) { eOld = Math.max(eOld, circ(dOld[i], exactOld[i], BOX[i])); eNew = Math.max(eNew, circ(dNew[i], exact[i], BOX[i])); }
    }
    rows.push([x, eOld, eNew]); console.log(`   camera at ${x}: worst view-space error old ${eOld.toFixed(4)}, new ${eNew.toFixed(5)}`);
  }
  assert.ok(rows[2][1] > 0.03 && rows[2][1] > 10 * rows[0][1], "the old formula loses a few hundredths of a block at 1e6");
  for (const [, , e] of rows) assert.ok(e < 1e-3, `new error ${e}`);
});

/** Share of the 1-block cells within `radius` blocks of the camera that hold a piece of a streak (the head, a third and two thirds of the way to the tail), for drops placed by `place`. */
function coverage(list, place, centre, strength, radius) {
  const occupied = new Set();
  for (const s of list) {
    if ((s[0] * 37.17 + s[2] * 91.7) % 1 > strength * 1.1) continue; // the shader's `visible` (its own random numbers)
    const k = speedFactor(s[3]), rel = place(s), head = rel.map((r, i) => r - BOX[i] / 2);
    const vel = [0, -FALL * k, 0], len = RAIN.length * (0.7 + 0.6 * s[3]);
    for (const u of [0, 1 / 3, 2 / 3, 1]) {
      const p = [head[0] - vel[0] / FALL * len * u, head[1] + len * u, head[2]]; // straight fall: the tail is above the head
      const cell = p.map(Math.floor); if (Math.hypot(...cell.map(c => c + 0.5)) <= radius) occupied.add(cell.join()); // cells counted by their centre, as in the total below
    }
  }
  let total = 0; const r = Math.ceil(radius);
  for (let x = -r; x < r; x++) for (let y = -r; y < r; y++) for (let z = -r; z < r; z++) if (Math.hypot(x + 0.5, y + 0.5, z + 0.5) <= radius) total++;
  return occupied.size / total;
}

test("rain around the camera: the share of near cells with rain is the same at the origin, 1e5 and 1e6 (new formula, float32), matches exact, and the near box is much denser", () => {
  const strength = 0.5, t = 5000.25, vel = [4, -27, 2], byBox = [];
  for (const [box, count, radius] of [[RAIN_BOX, RAIN_COUNT, 10], [NEAR_BOX, NEAR_COUNT, 4]]) {
    BOX = box;
    const list = seeds(count, 3), shares = [];
    for (const x of [0, 1e5, 1e6, -1e6]) {
      const centre = [x + 0.37, 90.2, x * 0.5 + 0.61], total = vel.map(v => v * t), drift = advanceDrift([0, 0, 0], total, 1, BOX), low = cornerMod(centre, BOX);
      const share32 = coverage(list, s => newRel32(s, drift, low), centre, strength, radius), exact = coverage(list, s => exactRel(s, total, centre), centre, strength, radius);
      shares.push(share32); console.log(`   box ${box.join("x")}, camera at ${x}: cells within ${radius} blocks with rain ${(100 * share32).toFixed(2)}% (exact ${(100 * exact).toFixed(2)}%)`);
      assert.ok(Math.abs(share32 - exact) < 0.005, `float32 vs exact at ${x}`);
    }
    for (const s of shares) assert.ok(Math.abs(s - shares[0]) < 0.1 * shares[0], `share ${s} vs ${shares[0]}`); // the cells' alignment with the camera moves a few drops across the edge
    byBox.push(shares[0]);
  }
  BOX = RAIN_BOX;
  assert.ok(byBox[0] > 0.01, `wide box near rain ${byBox[0]}`);
  assert.ok(byBox[1] > 2 * byBox[0], `the near box should be at least twice as dense around the camera: ${byBox[1]} vs ${byBox[0]}`);
});

test("the streak quads are clockwise on screen, so the rain and sand materials must draw both sides (the front-face-only default culled every streak: no particle rain was ever drawn)", () => {
  const p = new Precipitation(new THREE.Scene(), null, {uniforms: {}, onEnd() {}}, {uHorizon: {value: new THREE.Vector3(1, 1, 1)}});
  for (const mesh of [p.rain, p.nearRain, p.sand]) {
    const geo = mesh.geometry, corner = geo.getAttribute("corner"), index = geo.index.array;
    // a streak falling straight down the screen: head below, tail above: direction (0, 1), the shader's normal (-dy, dx) = (-1, 0)
    const at = v => { const x = -1 * corner.getY(v) * 0.01, y = corner.getX(v); return [x, y]; };
    const [a, b, c] = [at(index[0]), at(index[1]), at(index[2])];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(area < 0, "the quad's first triangle is clockwise on screen");
    assert.equal(mesh.material.side, THREE.DoubleSide);
  }
  assert.equal(p.snow.material.side, THREE.FrontSide);
  p.dispose();
});

console.log(`${passed} passed`);
