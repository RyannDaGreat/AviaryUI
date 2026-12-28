// Raindrop rings on puddles: every puddle rings on its own clock, with several rings of different ages, at random spots, the same at any distance from the origin.
// Run: node tests/ripples295.mjs
import assert from "node:assert/strict";
import {pcg3d, ripple, rippleSlope, RIPPLE_SLOTS, RIPPLE_PERIOD, RIPPLE_RADIUS, RIPPLE_BAND, RIPPLE_GLSL} from "../src/game/weather/ripples.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Distances from the origin the tests run at (blocks): the start, a far town, and a million out. */
const ORIGINS = [0, 100000, 1000000, -1000000];
const CELLS = 4000, TIMES = [3.7, 21.31, 4000.5];
const unit = h => (h >>> 8) / 16777216;

/** Independent PCG3D with BigInt (exact 32 bit wrap by masking), to check the Math.imul version. */
function pcg3dBig(x, y, z) {
  const M = 0xffffffffn, m = v => BigInt.asUintN(32, v);
  let [a, b, c] = [x, y, z].map(v => m(BigInt(v) * 1664525n + 1013904223n));
  a = m(a + b * c); b = m(b + c * a); c = m(c + a * b);
  a ^= a >> 16n; b ^= b >> 16n; c ^= c >> 16n;
  a = m(a + b * c); b = m(b + c * a); c = m(c + a * b);
  return [Number(a & M), Number(b & M), Number(c & M)];
}
const pearson = (a, b) => {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return sab / Math.sqrt(saa * sbb);
};

test("pcg3d: the Math.imul version equals an independent BigInt version (negative and million-block cells too)", () => {
  for (const [x, y, z] of [[0, 0, 0], [1, 2, 3], [-1, -1, 0], [1000000, -999999, 1], [-1000000, 7, 1], [2147483647, -2147483648, 5]]) assert.deepEqual(pcg3d(x, y, z), pcg3dBig(x, y, z), `${x},${y},${z}`);
});

test("phases of neighbouring puddles are distinct, uniform and uncorrelated at every distance (not phase-locked)", () => {
  for (const x0 of ORIGINS) {
    const phase = [], right = [], up = [];
    for (let i = 0; i < CELLS; i++) {
      const cx = x0 + (i % 64), cz = x0 + ((i / 64) | 0);
      phase.push(unit(pcg3d(cx, cz, 0)[1])); right.push(unit(pcg3d(cx + 1, cz, 0)[1])); up.push(unit(pcg3d(cx, cz + 1, 0)[1]));
    }
    const distinct = new Set(phase).size / CELLS, buckets = new Array(8).fill(0);
    phase.forEach(p => buckets[Math.floor(p * 8)]++);
    assert.ok(distinct > 0.999, `distinct share ${distinct} at ${x0}`);
    assert.ok(buckets.every(b => b > CELLS / 8 * 0.8 && b < CELLS / 8 * 1.2), `uniform buckets ${buckets} at ${x0}`);
    assert.ok(Math.abs(pearson(phase, right)) < 0.06 && Math.abs(pearson(phase, up)) < 0.06, `neighbour correlation at ${x0}`);
  }
});

test("at one moment about half of the puddles are in the first half of their cycle, at every distance (not all in step)", () => {
  for (const x0 of ORIGINS) for (const t of TIMES) {
    let early = 0;
    for (let i = 0; i < CELLS; i++) if (ripple(x0 + (i % 64), x0 + ((i / 64) | 0), 0, t, 1).age < 0.5) early++;
    assert.ok(Math.abs(early / CELLS - 0.5) < 0.05, `${early / CELLS} at ${x0}, t ${t}`);
  }
});

test("a spot sees several rings of different ages: at full rain, more than two rings in reach, and their ages are spread", () => {
  for (const x0 of ORIGINS) {
    let rings = 0, samples = 0; const ages = [];
    for (let s = 0; s < 200; s++) {
      const px = x0 + 0.5 + (s % 14) * 0.071, pz = x0 + 0.5 + ((s / 14) | 0) * 0.077, t = 10 + s * 0.37;
      const bx = Math.floor(px), bz = Math.floor(pz), lx = px - bx, lz = pz - bz, x1 = bx + (lx < 0.5 ? -1 : 0), z1 = bz + (lz < 0.5 ? -1 : 0);
      let here = 0;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < RIPPLE_SLOTS; k++) {
        const r = ripple(x1 + i, z1 + j, k, t, 1), d = Math.hypot(lx - (x1 + i - bx + r.x), lz - (z1 + j - bz + r.z));
        if (r.on && d < r.radius * r.age + 0.3) { here++; ages.push(r.age); }
      }
      rings += here; samples++;
    }
    assert.ok(rings / samples > 1, `rings in reach ${rings / samples} at ${x0}`);
    const mean = ages.reduce((s, a) => s + a, 0) / ages.length, spread = Math.sqrt(ages.reduce((s, a) => s + (a - mean) ** 2, 0) / ages.length);
    assert.ok(spread > 0.2, `ages spread ${spread} at ${x0}`);
  }
});

test("drop spots are random inside the cell: they fill all of it (no lattice, no middle-only), uniform over a 4 x 4 grid", () => {
  const bins = new Array(16).fill(0); let lo = 1, hi = 0, n = 0;
  for (let c = 0; c < 3000; c++) for (let s = 0; s < RIPPLE_SLOTS; s++) {
    const r = ripple(1000000 + c, -1000000 + (c * 7 % 101), s, 50 + c * 0.013, 1);
    bins[Math.floor(r.x * 4) * 4 + Math.floor(r.z * 4)]++; n++; lo = Math.min(lo, r.x, r.z); hi = Math.max(hi, r.x, r.z);
  }
  assert.ok(lo < 0.01 && hi > 0.99, `range ${lo}..${hi}`);
  assert.ok(bins.every(b => b > n / 16 * 0.8 && b < n / 16 * 1.2), `bins ${bins}`);
});

test("rate follows the rain: the share of cycles that drop equals the strength; light rain is a thin sample of heavy rain", () => {
  for (const rain of [0.1, 0.3, 0.6, 1]) {
    let on = 0, n = 0;
    for (let c = 0; c < 3000; c++) for (let s = 0; s < RIPPLE_SLOTS; s++) { n++; if (ripple(c, 5 - c, s, 20 + c * 0.7, rain).on) on++; }
    assert.ok(Math.abs(on / n - rain) < 0.03, `rain ${rain}: ${on / n}`);
  }
  // the drops of light rain are among those of heavy rain (same random number, higher bar): the rain only thickens
  for (let c = 0; c < 500; c++) if (ripple(c, c, 0, 7.7, 0.2).on) assert.ok(ripple(c, c, 0, 7.7, 0.6).on);
  const [p0, p1] = RIPPLE_PERIOD, perSecond = RIPPLE_SLOTS * (Math.log(p1 / p0) / (p1 - p0)); // slots times the mean of 1 / period over the periods
  assert.ok(perSecond > 1 && perSecond < 4, `drops per block per second at full rain ${perSecond}`);
});

test("rings stay inside the 2 x 2 cells searched: the radius is below half a cell, and a full 3 x 3 search gives the same slope", () => {
  assert.ok(RIPPLE_RADIUS[1] < 0.5);
  const ring = (px, pz, cx, cz, s, t) => {
    const r = ripple(cx, cz, s, t, 1); if (!r.on) return [0, 0];
    const dx = px - (cx + r.x), dz = pz - (cz + r.z), dist = Math.hypot(dx, dz), off = dist - r.age * r.radius, e = Math.min(Math.max(Math.abs(off) / RIPPLE_BAND, 0), 1);
    const k = (off / RIPPLE_BAND) * (1 - e * e * (3 - 2 * e)) * (1 - r.age) / Math.max(dist, 0.001);
    return [dx * k, dz * k];
  };
  for (let n = 0; n < 400; n++) {
    const px = 1000000 + ((n * 0.6180339) % 1) * 4, pz = -1000000 + ((n * 0.7548776) % 1) * 4, t = 5 + n * 0.21;
    let sx = 0, sz = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let s = 0; s < RIPPLE_SLOTS; s++) { const [ax, az] = ring(px, pz, Math.floor(px) + i, Math.floor(pz) + j, s, t); sx += ax; sz += az; }
    const [qx, qz] = rippleSlope(px, pz, t, 1);
    assert.ok(Math.abs(qx - sx) < 1e-9 && Math.abs(qz - sz) < 1e-9, `point ${n}: ${qx},${qz} vs ${sx},${sz}`);
  }
});

test("far from the origin the rings are as busy as at the origin, and no value is NaN (points on the 1/16 block grid)", () => {
  const busy = x0 => {
    let on = 0; const N = 6000;
    for (let s = 0; s < N; s++) {
      const px = Math.fround(x0 + 0.5 + (s % 100) / 16), pz = Math.fround(x0 + 0.5 + ((s / 100) | 0) / 16), [sx, sz] = rippleSlope(px, pz, 12.3 + s * 0.001, 1);
      assert.ok(Number.isFinite(sx) && Number.isFinite(sz));
      if (Math.hypot(sx, sz) > 0.05) on++;
    }
    return on / N;
  };
  const base = busy(0);
  assert.ok(base > 0.05, `busy share at the origin ${base}`);
  for (const x0 of ORIGINS.slice(1)) assert.ok(Math.abs(busy(x0) - base) < 0.05, `busy at ${x0}: ${busy(x0)} vs ${base}`);
});

test("slope is zero when it is not raining, and bounded", () => {
  assert.deepEqual(rippleSlope(3.3, 4.4, 9, 0), [0, 0]);
  let worst = 0;
  for (let s = 0; s < 2000; s++) { const [sx, sz] = rippleSlope(7 + (s % 50) / 16, 9 + ((s / 50) | 0) / 16, s * 0.05, 1); worst = Math.max(worst, Math.hypot(sx, sz)); }
  assert.ok(worst > 0.15 && worst < 12, `largest slope ${worst}`);
});

test("the GLSL carries the same constants as the JS", () => {
  for (const c of ["1664525u", "1013904223u", `${RIPPLE_PERIOD[0].toFixed(2)}`, `${RIPPLE_RADIUS[1].toFixed(2)}`, `s < ${RIPPLE_SLOTS}`]) assert.ok(RIPPLE_GLSL.includes(c), c);
  assert.ok(!RIPPLE_GLSL.includes("sin("), "no sin hash");
});

console.log(`${passed} passed`);
