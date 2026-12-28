// The cloud layer's cells (plan A9): which cells are cloud, how tall, how deep the camera is inside one, and what the layer costs on the CPU.
// Run: node tests/clouds.mjs
import assert from "node:assert/strict";
import {CELL, STEP, LEVELS, FAIR_COVER, cellDensity, coverThreshold, cellLevel, cloudDepth, hash2, valueNoise} from "../src/game/clouds/cells.js";
import {cloudDarkness, cloudFogColour, CloudLayer} from "../src/game/clouds/layer.js";
import {noise3Bytes, NOISE_SIZE, NOISE_SPACING, SLAB, PERIOD, COARSE, occupancyBytes, sample3} from "../src/game/clouds/volume.js";
import {CLOUD_BASE_Y, cellThickness} from "../src/game/clouds/cells.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Share of the cells in a square that are cloud under a cover. */
const shareAt = (cover, n = 200) => { let k = 0; for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) k += cellLevel(cellDensity(x, z), coverThreshold(cover)) > 0; return k / (n * n); };

test("the noise is a fixed function of the cell (the same clouds every time and for every player)", () => {
  assert.equal(hash2(12, -7), hash2(12, -7));
  assert.notEqual(hash2(12, -7), hash2(-7, 12));
  assert.equal(valueNoise(3, 4), hash2(3, 4));
  for (let i = 0; i < 1000; i++) { const d = cellDensity(i * 7 - 3000, i * 13 - 5000); assert.ok(d >= 0 && d <= 1, `${d}`); }
});

test("more cover, more cloud: a fair sky is partly cloudy, overcast closes the deck, clear is almost empty", () => {
  const clear = shareAt(0), fair = shareAt(FAIR_COVER), overcast = shareAt(1);
  console.log(`   cloud share: clear ${clear.toFixed(3)}, fair ${fair.toFixed(3)}, overcast ${overcast.toFixed(3)}`);
  assert.ok(clear < 0.02, `clear ${clear}`);
  assert.ok(fair > 0.15 && fair < 0.6, `fair ${fair}`);
  assert.ok(overcast > 0.9, `overcast ${overcast}`);
});

test("denser cells stand taller, in whole levels", () => {
  const levels = new Set();
  for (let z = 0; z < 100; z++) for (let x = 0; x < 100; x++) levels.add(cellLevel(cellDensity(x, z), coverThreshold(FAIR_COVER)));
  for (let l = 0; l <= LEVELS; l++) assert.ok(levels.has(l), `level ${l} appears`);
  assert.equal(cellLevel(0.3, 0.6), 0);
  assert.ok(cellLevel(0.99, 0.1) === LEVELS);
});

test("the fog inside a cloud: 0 outside, growing with the depth to the nearest open face, no seam between two cloud cells", () => {
  const base = 100, one = (cx, cz) => (cx === 0 && cz === 0 ? 2 : 0), wide = (cx, cz) => (cx >= 0 && cx <= 1 && cz === 0 ? 2 : 0);
  assert.equal(cloudDepth([8, 99, 8], base, one), 0, "under the cloud");
  assert.equal(cloudDepth([8, base + 2 * STEP + 1, 8], base, one), 0, "over it");
  assert.equal(cloudDepth([-1, 103, 8], base, one), 0, "beside it");
  assert.equal(cloudDepth([8, 104, 8], base, one), 4, "in the middle of a 2-level cell: 4 from top and bottom");
  assert.equal(cloudDepth([1, 104, 8], base, one), 1, "near its open west side");
  assert.equal(cloudDepth([CELL - 0.5, 104, 8], base, wide), 4, "near the shared side of two cells: still deep inside");
});

test("rain clouds darken and the fog inside them takes the time of day", () => {
  assert.equal(cloudDarkness({precip: 0, charge: 0}, 0), 0);
  assert.equal(cloudDarkness({precip: 1, charge: 1}, 0.5), 1);
  const noon = cloudFogColour({horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, 0);
  const night = cloudFogColour({horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 1, day: 0}, 0);
  assert.deepEqual(noon, [1, 1, 1]);
  assert.ok(night.every(c => c < 0.05), JSON.stringify(night));
});

test("CPU cost: filling the whole 64 x 64 grid (a teleport) and one new row (moving a cell)", () => {
  const fill = n => { const t0 = performance.now(); let s = 0; for (let z = 0; z < n; z++) for (let x = 0; x < 64; x++) s += cellLevel(cellDensity(x + 1000, z), coverThreshold(FAIR_COVER)); return [performance.now() - t0, s]; };
  for (let i = 0; i < 5; i++) fill(64);
  const [full] = fill(64), [row] = fill(1);
  console.log(`   full grid ${full.toFixed(3)} ms, one row ${row.toFixed(4)} ms`);
  assert.ok(full < 20, `${full} ms`);
});

test("the layer draws exactly the visible faces: a top and a bottom per cloud cell, a wall where the neighbour is lower", () => {
  const layer = new CloudLayer({add() {}}, {}), eye = [100, 90, -60], sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1};
  layer.update(eye, 1, sky);
  const ex = Math.floor(eye[0] / CELL), ez = Math.floor(eye[2] / CELL), within = 20; // cells well inside the drawn reach
  let expected = 0;
  for (let cz = ez - within; cz <= ez + within; cz++) for (let cx = ex - within; cx <= ex + within; cx++) {
    const level = layer.levelOf(cx, cz);
    if (level === 0) continue;
    expected += 2 + [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => layer.levelOf(cx + dx, cz + dz) < level).length;
  }
  const faces = layer.mesh.geometry.drawRange.count / 6, f = layer.faces; // 4 vertices and 6 indices a face
  assert.ok(expected > 100, `the test area holds ${expected} faces`);
  assert.ok(faces >= expected, `${faces} faces drawn, ${expected} expected inside the test area`);
  // every face names a cloud cell and a face number, and no wall of it is hidden
  for (let n = 0; n < faces; n++) {
    const i = f[n * 12], j = f[n * 12 + 1], face = f[n * 12 + 2];
    for (let v = 1; v < 4; v++) assert.deepEqual([f[n * 12 + v * 3], f[n * 12 + v * 3 + 1], f[n * 12 + v * 3 + 2]], [i, j, face]);
    const bx = layer.uniforms.uBase.value.x, bz = layer.uniforms.uBase.value.y, level = layer.levelOf(bx + i, bz + j);
    assert.ok(level > 0, "a face of an empty cell");
    const off = [[1, 0], [-1, 0], null, null, [0, 1], [0, -1]][face];
    if (off) assert.ok(layer.levelOf(bx + i + off[0], bz + j + off[1]) < level, "a wall hidden by its neighbour");
  }
  const before = faces; layer.update(eye, 1, sky);
  assert.equal(layer.mesh.geometry.drawRange.count / 6, before, "an unchanged frame lists the same faces");
  layer.update([eye[0] + 3 * CELL, eye[1], eye[2]], 1, sky);
  assert.notEqual(layer.mesh.geometry.drawRange.count, 0, "the list follows the eye");
  layer.update([0, 5000, 0], 1, sky);
  assert.equal(layer.mesh.visible, false, "far above the clouds the layer is not drawn");
});

test("the volumetric option swaps the way the same clouds are drawn, and its noise is the same for everyone", () => {
  const bytes = noise3Bytes();
  assert.equal(bytes.length, NOISE_SIZE ** 3);
  assert.deepEqual(noise3Bytes(), bytes, "a fixed noise");
  assert.ok(new Set(bytes).size > 200 && Math.min(...bytes) < 20 && Math.max(...bytes) > 235, "the noise uses the whole byte range");
  const layer = new CloudLayer({add() {}}, {}), sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1};
  layer.update([0, 90, 0], 1, sky);
  assert.equal(layer.volume, null, "the volume is not made until it is wanted");
  assert.equal(layer.mesh.visible, true);
  layer.setVolumetric(true); layer.update([0, 90, 0], 1, sky);
  assert.equal(layer.mesh.visible, false, "the blocky faces give way");
  assert.equal(layer.volume.mesh.visible, true);
  layer.update([0, 90, 0], 0, sky);
  assert.equal(layer.volume.mesh.visible, false, "the Clouds setting off (share 0) hides the volume too");
  layer.setVolumetric(false); layer.update([0, 90, 0], 1, sky);
  assert.equal(layer.mesh.visible, true);
  assert.equal(layer.volume.mesh.visible, false);
  layer.dispose();
});

test("the cloud layer lies over every natural height (the generator's highest peak seen is 143, sky island trees about 155) and under the beanstalk's cloud realm", () => {
  assert.ok(CLOUD_BASE_Y >= 143 + 40 + 40, `${CLOUD_BASE_Y}`);
  assert.ok(CLOUD_BASE_Y + SLAB < 34 + 260 - 9, "the layer's top is under the realm island's lowest bottom (ground at the sea level 32, REALM_OVER 260, island depth 9)");
  assert.equal(cellThickness(0.5, 0.6), 0); assert.equal(cellThickness(0.95, 0.6), 1);
});

test("the density is a fixed function of the cloud-space point: the same from every camera, smooth, in three dimensions", () => {
  const sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, layer = new CloudLayer({add() {}}, {});
  layer.setVolumetric(true);
  // two cameras 300 blocks apart: each window refills the torus texture, and a point that both see must read the same density
  const at = (eye, q) => { layer.update(eye, 1, sky); return layer.volume.densityAt(q); };
  const eyeA = [0, CLOUD_BASE_Y + 5, 0], eyeB = [300, CLOUD_BASE_Y - 30, -200], points = [];
  for (let i = 0; i < 400; i++) points.push([-150 + hash2(i, 1) * 600, CLOUD_BASE_Y + hash2(i, 2) * SLAB, -300 + hash2(i, 3) * 500]);
  const a = points.map(q => at(eyeA, q)), b = points.map(q => at(eyeB, q)), again = points.map(q => at(eyeA, q));
  assert.deepEqual(a, b, "the camera is not an input");
  assert.deepEqual(a, again, "and nothing else changes it while the time stands still");
  const cloudy = a.filter(d => d > 0.01).length, solid = a.filter(d => d > 0.9).length;
  console.log(`   ${cloudy} of ${a.length} points hold cloud, ${solid} nearly solid`);
  assert.ok(cloudy > 3 && cloudy < a.length - 20, "a mix of cloud and clear sky");
  // smooth: no jump between points a block apart
  let worst = 0;
  for (const q of points.slice(0, 200)) { const d0 = layer.volume.densityAt(q), d1 = layer.volume.densityAt([q[0] + 0.25, q[1], q[2]]); worst = Math.max(worst, Math.abs(d0 - d1)); }
  assert.ok(worst < 0.25, `a quarter block moves the density by at most ${worst}`);
  // a true 3D field: the density changes with height inside a cloud (not an extruded 2D picture), and the noise lattice repeats
  let varies = 0;
  for (const q of points.filter((_, i) => a[i] > 0.5)) { const col = [0.2, 0.4, 0.6, 0.8].map(k => layer.volume.densityAt([q[0], CLOUD_BASE_Y + k * SLAB, q[2]])); if (Math.max(...col) - Math.min(...col) > 0.1) varies++; }
  assert.ok(varies > 0, `${varies} columns change along their height`);
  assert.ok(Math.abs(sample3(layer.volume.noiseData, NOISE_SIZE, 0.123, 0.456, 0.789) - sample3(layer.volume.noiseData, NOISE_SIZE, 1.123, -0.544, 2.789)) < 1e-9, "the noise tiles");
  assert.equal(PERIOD % (NOISE_SPACING[0] * NOISE_SIZE), 0); assert.equal(PERIOD % (NOISE_SPACING[1] * NOISE_SIZE), 0);
  // the eye far from the origin: the same cloud-space point, same density, with the reduced eye used by the shader
  const far = 400000 + 0.5 * PERIOD;
  layer.update([far, CLOUD_BASE_Y + 3, far], 1, sky);
  assert.ok(layer.volume.eyeLocal.x >= 0 && layer.volume.eyeLocal.x < PERIOD, `${layer.volume.eyeLocal.x}`);
  layer.dispose();
});

test("the occupancy blocks bound the density: no density in a block over the height it says (so a ray may leap over it)", () => {
  const sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, layer = new CloudLayer({add() {}}, {});
  layer.setVolumetric(true); layer.update([0, CLOUD_BASE_Y + 5, 0], 1, sky);
  const occ = occupancyBytes(layer.data), n = 64 / COARSE, block = COARSE * CELL;
  let checked = 0, inside = 0;
  for (let i = 0; i < 20000; i++) {
    const q = [-480 + hash2(i, 7) * 960, CLOUD_BASE_Y - 2 + hash2(i, 8) * (SLAB + 4), -480 + hash2(i, 9) * 960], d = layer.volume.densityAt(q);
    const bx = ((Math.floor(q[0] / block) % n) + n) % n, bz = ((Math.floor(q[2] / block) % n) + n) % n, reach = occ[bz * n + bx] / 255 * SLAB;
    checked++;
    if (d > 0) { inside++; assert.ok(q[1] - CLOUD_BASE_Y >= 0 && q[1] - CLOUD_BASE_Y <= reach + 1e-9, `density ${d} at ${q} over the block's reach ${reach}`); }
  }
  console.log(`   ${inside} of ${checked} points hold cloud, all inside their block's reach; ${occ.filter(v => v === 0).length} of ${occ.length} blocks are empty`);
  assert.ok(inside > 50);
});

test("the fog inside a volumetric cloud follows its density and is 0 outside", () => {
  const sky = {horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, layer = new CloudLayer({add() {}}, {});
  layer.setVolumetric(true);
  layer.update([0, CLOUD_BASE_Y - 60, 0], 1, sky);
  assert.equal(layer.fog.value, 0, "far under the layer");
  let best = null;
  for (let x = -480; x <= 480 && !best; x += 8) for (let z = -480; z <= 480 && !best; z += 8) if (layer.volume.densityAt([x, CLOUD_BASE_Y + 9, z]) > 0.95) best = [x, z];
  assert.ok(best, "a solid cloud near the origin");
  layer.update([best[0], CLOUD_BASE_Y + 9, best[1]], 1, sky);
  assert.ok(layer.fog.value > 0.9, `inside a cloud: ${layer.fog.value}`);
  layer.update([best[0], CLOUD_BASE_Y + 200, best[1]], 1, sky);
  assert.equal(layer.fog.value, 0, "above it");
  layer.dispose();
});

console.log(`${passed} cloud tests passed`);
