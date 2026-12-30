// Whoosh (sound/whoosh_map.js), node checks of the pure part: the echo numbers per ear for known block layouts and speeds (open sky, one block, a row,
// a tunnel, a wall on the left only), silence when still or slow, teleports, the cost in block look-ups, and the smoothness of a row at speed.
// There are no speakers here: this proves the numbers that drive the audio graph, not how it sounds.  Run: node tests/whoosh.mjs
import assert from "node:assert/strict";
import {newTracker, advance, whooshParams, speedLevel, ringDirections, probeRing, rightShare, sideDistance, smoothSide, earParams, SPEED_SILENT, RING_RAYS, REACH, TELEPORT_STEP} from "../src/game/sound/whoosh_map.js";
import {SOLID, EAR_X, EAR_Y, YAW, LAYOUTS, fly, worldOf, wallAt} from "./helpers/whoosh_layouts.mjs";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Pure function. Frames after the speed estimate has settled (the first 0.5 s rises from 0). */
const settled = frames => frames.filter(f => f.t > 0.5);
const maxOf = (frames, key) => Math.max(...frames.map(key));
const meanOf = (frames, key) => frames.reduce((s, f) => s + key(f), 0) / frames.length;

test("ring: unit rays at right angles to the motion", () => {
  for (const u of [[0, 0, -1], [0, -1, 0], [0.6, 0, 0.8], [0.48, 0.6, 0.64]]) {
    const d = ringDirections(...u, RING_RAYS, 0.3);
    for (let i = 0; i < RING_RAYS; i++) {
      const v = [d[3 * i], d[3 * i + 1], d[3 * i + 2]];
      assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
      assert.ok(Math.abs(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) < 1e-9);
    }
  }
});

test("speed loudness: silent walking and sprinting, 9 dB per doubling, never a blast", () => {
  assert.equal(speedLevel(SPEED_SILENT), 0);
  assert.equal(speedLevel(4.4), 0); assert.equal(speedLevel(6.6), 0); // player.js walk and sprint
  const db = (a, b) => 20 * Math.log10(speedLevel(b) / speedLevel(a));
  assert.ok(Math.abs(db(13, 26) - 9) < 0.3, `13 -> 26: ${db(13, 26)} dB`);
  assert.ok(speedLevel(1000) <= 2 && speedLevel(1000) > speedLevel(52));
  console.log(`   speed level: 10 ${speedLevel(10).toFixed(3)}, 20 ${speedLevel(20).toFixed(3)}, 40 ${speedLevel(40).toFixed(3)}, 52 ${speedLevel(52).toFixed(3)}, 55 ${speedLevel(55).toFixed(3)}, 200 ${speedLevel(200).toFixed(3)}`);
});

test("open sky: no echo, no gain, at any speed", () => {
  for (const v of [10, 30, 55]) {
    const f = settled(fly(LAYOUTS.open, v, {seconds: 1}));
    assert.equal(maxOf(f, x => x.p.L.gain + x.p.R.gain), 0);
  }
});

test("still and slow: silent, and no block look-ups at all", () => {
  for (const v of [0, 1.5, 4.3, 5.6]) {
    const f = fly(LAYOUTS.tunnel, v, {seconds: 1, z0: 0});
    assert.equal(maxOf(f, x => x.p.L.gain + x.p.R.gain), 0, `speed ${v}`);
    assert.equal(maxOf(f, x => x.lookups), 0, `speed ${v}`);
  }
});

test("wall on the left only: the left ear hears it, the right ear much less", () => {
  const f = settled(fly(LAYOUTS.wallLeft, 30, {seconds: 2}));
  const L = meanOf(f, x => x.p.L.gain), R = meanOf(f, x => x.p.R.gain), dl = meanOf(f, x => x.p.L.delay);
  console.log(`   wall left, 30 b/s: gain L ${L.toFixed(4)} R ${R.toFixed(4)} (${(20 * Math.log10(L / R)).toFixed(1)} dB), delay L ${(dl * 1000).toFixed(2)} ms, highpass L ${meanOf(f, x => x.p.L.highpass).toFixed(0)} Hz`);
  // the ears' echo energies differ by about 16 dB (rays up and down the wall count half to each ear); the gain is the square root of the energy
  // (whoosh_map.js E_HALF), so about 8 dB here, and the graph pans each ear's chain (whoosh.js EAR_PAN: the other ear 10 dB down) on top
  assert.ok(L > 2 * R, "left gain at least 6 dB over right (12 dB in echo energy)");
  assert.ok(dl > 0.002 && dl < 0.008, "delay about 2 x 0.5..1 block / c");
  assert.ok(meanOf(f, x => x.p.L.highpass) < 200, "a wall reflects the bass: low highpass");
});

test("tunnel: both ears, equal, louder than a wall on one side", () => {
  const f = settled(fly(LAYOUTS.tunnel, 30, {seconds: 2})), w = settled(fly(LAYOUTS.wallLeft, 30, {seconds: 2}));
  const L = meanOf(f, x => x.p.L.gain), R = meanOf(f, x => x.p.R.gain);
  console.log(`   tunnel, 30 b/s: gain L ${L.toFixed(4)} R ${R.toFixed(4)}`);
  assert.ok(Math.abs(L - R) / L < 0.1);
  assert.ok(L > meanOf(w, x => x.p.L.gain));
});

test("one block: a single swell on the left, as long as the physics says (size + 2d) / speed", () => {
  for (const v of [10, 20, 40]) {
    const f = fly(LAYOUTS.oneBlock, v, {seconds: 4, z0: v * 2}), g = f.map(x => x.p.L.gain), peak = Math.max(...g), at = g.indexOf(peak);
    const above = f.filter(x => x.p.L.gain >= peak / 2), width = above[above.length - 1].t - above[0].t + 1 / 60;
    const predicted = (1 + 2 * 1) / v; // size 1 block, effective distance about 1 block (face 0.5 to centre 1.5)
    console.log(`   one block at ${v} b/s: peak gain ${peak.toFixed(4)} at z ${f[at].z.toFixed(2)}, half-level width ${(width * 1000).toFixed(0)} ms (physics about ${(predicted * 1000).toFixed(0)} ms), highpass at peak ${f[at].p.L.highpass.toFixed(0)} Hz`);
    assert.ok(peak > 0);
    assert.ok(width > predicted / 3 && width < predicted * 3, `width ${width} vs ${predicted}`);
    assert.ok(f[at].z < 1 && f[at].z > -v * 0.25, "peaks at or just after the block (the average along the path lags by about its length)");
    assert.ok(f[at].p.L.highpass > 200, "a single block reflects only the highs");
    const right = maxOf(f, x => x.p.R.gain);
    console.log(`      right ear at most ${(20 * Math.log10(right / peak)).toFixed(1)} dB under the left (the graph's pan, EAR_PAN, takes about 10 dB more off)`);
    assert.ok(right < peak / 2, "the far ear at least 6 dB down (12 dB in echo energy)");
  }
});

/** Seconds the audio graph's gains take to follow (sound/whoosh.js TAU): what reaches the ear is the frame values through this glide. */
const GLIDE_TAU = 0.03;
/** Pure function. A series through the graph's one-pole glide. @example glided([0, 1, 1], 60)[2] // about 0.67 */
const glided = (values, fps) => { let y = values[0]; const a = 1 - Math.exp(-1 / fps / GLIDE_TAU); return values.map(v => (y += (v - y) * a)); };
/**
 * Pure function. Depth of the fast wobble of a gain series in the band the ear hears as rattle or buzz (from ROUGH_FROM Hz up to half the frame
 * rate): RMS of those DFT components of (value / mean - 1). A steady rush is 0; a full on-off square rattle is about 0.6.
 */
function roughDepth(values, fps, from) {
  const n = values.length, mean = values.reduce((a, b) => a + b, 0) / n, x = values.map(v => v / mean - 1);
  let power = 0;
  for (let k = Math.ceil(from * n / fps); k <= Math.floor(n / 2); k++) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const w = (2 * Math.PI * k * i) / n; re += x[i] * Math.cos(w); im -= x[i] * Math.sin(w); }
    power += 2 * (re * re + im * im) / (n * n);
  }
  return Math.sqrt(power);
}

test("rows at speed: no rattle (the gain's wobble at 15 Hz and up stays small at 5..40 blocks per second)", () => {
  // ROUGH_FROM: the ear hears an amplitude wobble from about 15-20 Hz up as roughness (rattle, buzz) and slower ones as a rhythm, which a row
  // really makes (posts every 2 blocks at 10 b/s: 5 per second). ROUGH_MAX 0.05: the rattle 26 dB under the rush (modulation depth 5 percent,
  // where roughness is barely heard: about 10 percent is the usual threshold). Only 60 fps is checked: at 8 fps the band is above half the frame rate.
  const ROUGH_FROM = 15, ROUGH_MAX = 0.05;
  for (const [name, layout] of [["row (1-block pitch)", LAYOUTS.rowLeft], ["posts (2-block pitch)", LAYOUTS.postsLeft]]) {
    const parts = [];
    for (const v of [10, 20, 40]) {
      const f = settled(fly(layout, v, {seconds: 3})), d = roughDepth(glided(f.map(x => x.p.L.gain), 60), 60, ROUGH_FROM);
      parts.push(`${v} b/s ${d.toFixed(3)}`);
      assert.ok(d < ROUGH_MAX, `${name} ${v} b/s: rough depth ${d}`);
    }
    console.log(`   ${name} rattle depth (15-30 Hz of the gain, after the glide): ${parts.join(", ")}`);
  }
});

test("a slow frame misses nothing: 8 fps gives the same level as 60 fps past a row", () => {
  const a = meanOf(settled(fly(LAYOUTS.postsLeft, 40, {seconds: 3, fps: 60})), x => x.p.L.gain);
  const b = meanOf(settled(fly(LAYOUTS.postsLeft, 40, {seconds: 3, fps: 8})), x => x.p.L.gain);
  assert.ok(Math.abs(a - b) / a < 0.15, `${a} vs ${b}`);
});

test("teleport: starts afresh, no burst of speed", () => {
  let track = newTracker();
  for (let i = 0; i < 60; i++) track = advance(track, LAYOUTS.tunnel, SOLID, [EAR_X, EAR_Y, -i * 0.5], YAW, 1 / 60).track;
  assert.ok(track.speed > 20);
  const r = advance(track, LAYOUTS.tunnel, SOLID, [EAR_X, EAR_Y, -1000], YAW, 1 / 60);
  assert.ok(TELEPORT_STEP < 1000);
  assert.equal(r.track.speed, 0); assert.equal(r.lookups, 0);
  assert.equal(whooshParams(r.track).L.gain, 0);
});

test("cost: block look-ups per frame (60 fps) and per second", () => {
  const rows = [];
  for (const [name, layout] of [["open", LAYOUTS.open], ["wall", LAYOUTS.wallLeft], ["tunnel", LAYOUTS.tunnel]]) {
    for (const v of [10, 30, 55]) {
      const f = settled(fly(layout, v, {seconds: 1})), per = meanOf(f, x => x.lookups);
      rows.push(`${name} ${v}: ${per.toFixed(0)}/frame`);
      assert.ok(per <= Math.ceil(v / 60 / 0.5) * RING_RAYS * (REACH * Math.sqrt(3) + 3), "bounded by casts x rays x cells per ray");
    }
  }
  console.log(`   look-ups at 60 fps: ${rows.join(", ")}`);
  const t0 = performance.now(), f = fly(LAYOUTS.wallLeft, 55, {seconds: 10}), ms = (performance.now() - t0) / f.length;
  console.log(`   time per frame (node, wall at 55 b/s, includes the test's world lookup): ${(ms * 1000).toFixed(0)} us`);
});

test("probeRing reads only what it says", () => {
  const p = probeRing(LAYOUTS.open, SOLID, [EAR_X, EAR_Y, 0], [0, 0, -1], YAW, 0);
  assert.equal(p.L.e + p.R.e, 0);
  assert.ok(p.lookups > 0 && p.lookups <= RING_RAYS * (REACH * Math.sqrt(3) + 3));
});

test("the doc examples of whoosh_map.js hold", () => {
  const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
  assert.equal(speedLevel(6.6), 0); near(speedLevel(26), 0.35, 0.01); near(speedLevel(52), 0.89, 0.01); near(speedLevel(500), 2, 0.1);
  const ring = ringDirections(0, 0, -1, 4, 0);
  [1, 0, 0, 0, -1, 0, -1, 0, 0, 0, 1, 0].forEach((v, i) => near(ring[i], v, 1e-9));
  assert.equal(rightShare(1, 0, 0), 1); assert.equal(rightShare(-1, 0, 0), 0); assert.equal(rightShare(0, -1, 0), 0.5);
  const wall = worldOf(wallAt(-1)), p = probeRing(wall, SOLID, [EAR_X, EAR_Y, 0.5], [0, 0, -1], YAW, 0);
  near(p.L.e, 1.4, 0.15); assert.equal(probeRing(LAYOUTS.open, SOLID, [EAR_X, EAR_Y, 0.5], [0, 0, -1], YAW, 0).L.e, 0);
  assert.equal(sideDistance({e: 2, ed: 3}), 1.5); assert.equal(sideDistance({e: 0, ed: 0}), REACH);
  near(smoothSide({e: 0, ed: 0, k: 0}, {e: 1, ed: 1, k: 0.5}, 0.5, 20).e, 0.22, 0.01);
  const e = earParams({e: 1, ed: 1, k: 1}, 52);
  near(e.gain, 0.031, 0.001); near(e.delay, 0.0058, 0.0001); near(e.highpass, 90, 1e-9);
  assert.equal(earParams({e: 0, ed: 0, k: 0}, 30).gain, 0);
  console.log(`   probeRing beside a wall: L.e ${p.L.e.toFixed(3)}, R.e ${p.R.e.toFixed(3)}`);
});

console.log(`${passed} whoosh checks passed`);
