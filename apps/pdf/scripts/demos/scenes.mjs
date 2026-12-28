// Procedural "photographs" for the demos. Each make*Scene returns a scene function for renderScene.
// Coordinates: x in [0, aspect] left to right, y in [0, 1] top to bottom.
import { fbm, ridged, voronoi, hash2, gradientNoise } from './noise.mjs';
import { hexToRgb as c, mix, add, scale, gradient, smoothstep, clamp } from './raster.mjs';

const COLUMN_SAMPLES = 4096; // resolution of per-column caches; finer than any image we render

/**
 * Pure function. Caches a function of x on [0, aspect] and returns a linearly interpolated lookup.
 * Used for things that depend only on the column (mountain crests, aurora curtains), which saves
 * millions of noise evaluations per image.
 *
 * @param {(x: number) => number} fn
 * @param {number} aspect
 * @returns {(x: number) => number}
 *
 * @example const f = columnCache((x) => 2 * x, 1.5); f(0.75) // 1.5
 */
export function columnCache(fn, aspect) {
  const lo = -0.1, hi = aspect + 0.1; // margin so ripple-displaced lookups stay inside
  const step = (hi - lo) / (COLUMN_SAMPLES - 1);
  const table = Float64Array.from({ length: COLUMN_SAMPLES }, (_, i) => fn(lo + i * step));
  return (x) => {
    const t = clamp((x - lo) / step, 0, COLUMN_SAMPLES - 1.001);
    const i = Math.floor(t);
    return table[i] + (table[i + 1] - table[i]) * (t - i);
  };
}

/**
 * Pure function. Night landscape: aurora curtains over mountains and a frozen lake that mirrors them.
 *
 * @param {number} aspect - width / height of the image that will be rendered
 * @param {number} seed
 * @param {{horizon?: number}} [options] - horizon as a fraction of height
 * @returns {(x: number, y: number) => number[]} scene, [r, g, b] in about [0, 1]
 *
 * @example makeAuroraScene(1.5, 3)(0.75, 0.2).length // 3
 */
export function makeAuroraScene(aspect, seed, { horizon = 0.66 } = {}) {
  const H = horizon;
  const SKY = [[0, c('#02050f')], [0.45, c('#071531')], [0.82, c('#123059')], [1, c('#1d4877')]];
  const GREEN = c('#35f0a0'), VIOLET = c('#8a5cff'), ROSE = c('#d65bd0');
  const curtains = [
    { base: H - 0.30, amp: 0.16, strength: 1.0, k: 0 },
    { base: H - 0.47, amp: 0.10, strength: 0.6, k: 1 },
    { base: H - 0.18, amp: 0.06, strength: 0.45, k: 2 },
  ].map((cu) => ({
    ...cu,
    baseline: columnCache((x) => cu.base + cu.amp * fbm(x * 1.6 + cu.k * 13, cu.k * 3.1, seed, 5), aspect),
    rays: columnCache((x) => clamp(0.35 + 0.9 * fbm(x * 24 + 3 * fbm(x * 1.7, cu.k, seed + 5, 3), cu.k * 9, seed + 7, 3)) ** 1.5, aspect),
    envelope: columnCache((x) => smoothstep(-0.05, 0.45, fbm(x * 0.9 + cu.k * 4, 1.3 * cu.k, seed + 11, 3)), aspect),
  }));
  const farRidge = columnCache((x) => H - (0.03 + 0.13 * ridged(x * 1.2 + 3, 0.5, seed + 21, 6) ** 1.4), aspect);
  const nearRidge = columnCache((x) => H - (0.01 + 0.075 * ridged(x * 2.6 + 11, 2.5, seed + 23, 6) ** 1.2) * smoothstep(-0.2, 0.25, fbm(x * 0.9, 7, seed + 25, 2)), aspect);

  const aurora = (x, y) => {
    let col = [0, 0, 0];
    for (const cu of curtains) {
      const d = cu.baseline(x) - y; // > 0 above the lower edge
      const env = cu.envelope(x) * cu.strength;
      if (env < 0.002) continue;
      const rays = cu.rays(x);
      const fall = d < 0 ? Math.exp(d / 0.01) : Math.exp(-d / (0.06 + 0.1 * rays));
      const edge = Math.exp(-Math.abs(d) / 0.018);
      const hue = d < 0 ? GREEN : gradient([[0, GREEN], [0.08, GREEN], [0.2, VIOLET], [0.34, ROSE]], d);
      col = add(col, hue, env * (fall * (0.3 + 0.7 * rays) + 0.6 * edge * rays) * 0.9);
      col = add(col, GREEN, env * Math.exp(-Math.abs(d) / 0.25) * 0.1);
    }
    return col;
  };

  const mountain = (x, y) => {
    const near = nearRidge(x), far = farRidge(x);
    const e = 0.002;
    const shade = (ridge, ridgeY) => clamp(0.5 - ((ridge(x + e) - ridge(x - e)) / (2 * e)) * 1.5) * smoothstep(H, ridgeY, y + 0.01);
    if (y >= near) {
      const snow = smoothstep(-0.15, 0.35, fbm(x * 70, y * 140, seed + 31, 3));
      return add(mix(c('#08111f'), c('#36577f'), shade(nearRidge, near) * snow * 0.8), GREEN, 0.02);
    }
    if (y >= far) {
      const snow = smoothstep(-0.2, 0.3, fbm(x * 50, y * 100, seed + 33, 3));
      const base = mix(c('#112342'), c('#4b6f9c'), shade(farRidge, far) * snow * 0.7);
      return add(mix(base, c('#1d4877'), smoothstep(far, H, y) * 0.35), GREEN, 0.04);
    }
    return null;
  };

  const sky = (x, y) => {
    let col = add(gradient(SKY, clamp(y / H)), aurora(x, y));
    const cell = 650;
    const cx = Math.floor(x * cell), cy = Math.floor(y * cell);
    const h = hash2(cx, cy, seed + 3);
    if (h > 0.993) {
      const px = cx + hash2(cx, cy, seed + 4), py = cy + hash2(cx, cy, seed + 6);
      const dist = Math.hypot(x * cell - px, y * cell - py);
      const star = Math.exp(-dist * dist * 9) * ((h - 0.993) / 0.007) * (1 - smoothstep(H * 0.6, H, y));
      col = add(col, [0.9, 0.95, 1], star);
    }
    return col;
  };

  const above = (x, y) => mountain(x, y) ?? sky(x, y);

  return (x, y) => {
    if (y <= H) return above(x, y);
    const dist = y - H;
    const rx = x + 0.004 * fbm(x * 6, dist * 140, seed + 41, 3);
    const refl = scale(above(rx, H - dist * 1.6), 0.6);
    const z = dist + 0.012;
    const gx = (x - aspect / 2) / z, gz = 1 / z;
    const v = voronoi(gx * 0.35, gz * 0.2, seed + 51);
    const crack = smoothstep(0.04, 0, v.f2 - v.f1) * smoothstep(0, 0.06, dist);
    const ice = add(add(scale(refl, 1.05), c('#0a1a33'), 0.45), c('#7aa8de'), crack * 0.05);
    const drift = 0.9 + 0.04 * fbm(x * 2.2, 3, seed + 63, 4);
    const snowMask = Math.max(smoothstep(0.25, 0.5, fbm(gx * 0.03, gz * 0.015, seed + 61, 4)), smoothstep(drift, drift + 0.02, y));
    const sparkle = hash2(Math.floor(x * 900), Math.floor(y * 900), seed + 71) > 0.996 ? 0.35 : 0;
    const snow = add(add(mix(c('#2c4a74'), c('#4d6f9e'), 0.5 + 0.5 * fbm(x * 90, y * 160, seed + 65, 3)), GREEN, 0.05), [1, 1, 1], sparkle);
    return mix(ice, snow, snowMask);
  };
}

/**
 * Pure function. Bright polar day: tabular icebergs on a deep blue sea under drifting cloud.
 *
 * @param {number} aspect
 * @param {number} seed
 * @returns {(x: number, y: number) => number[]}
 *
 * @example makeIcebergScene(1.6, 5)(0.8, 0.8).length // 3
 */
export function makeIcebergScene(aspect, seed) {
  const H = 0.58;
  const SKY = [[0, c('#5d97cf')], [0.6, c('#a9cfeb')], [1, c('#e9f4fb')]];
  const bergs = [
    { cx: 0.3 * aspect, w: 0.42 * aspect, h: 0.14, tabular: true },
    { cx: 0.8 * aspect, w: 0.16 * aspect, h: 0.075, tabular: false },
    { cx: 0.6 * aspect, w: 0.05 * aspect, h: 0.018, tabular: true },
  ];
  const profile = (b, x) => {
    const half = b.w / 2, sx = (x - b.cx) / half;
    if (Math.abs(sx) >= 1) return 0;
    if (b.tabular) {
      const sides = smoothstep(-1, -0.86, sx) * (1 - smoothstep(0.8, 1, sx));
      return b.h * sides * (1 + 0.05 * fbm(x * 9, b.cx, seed + 3, 3));
    }
    return b.h * (1 - Math.abs(sx)) ** 0.7 * (1 + 0.25 * fbm(x * 14, b.cx, seed + 5, 4));
  };
  const tops = bergs.map((b) => columnCache((x) => H - profile(b, x), aspect));
  const facets = columnCache((x) => fbm(x * 22, 0, seed + 7, 3), aspect);

  const berg = (x, y) => {
    for (let i = 0; i < bergs.length; i++) {
      const top = tops[i](x);
      if (top >= H - 1e-4 || y < top) continue;
      const b = bergs[i];
      const sx = (x - b.cx) / (b.w / 2);
      const rel = (y - top) / (H - top);
      const strata = 0.04 * fbm(x * 3, y * 160, seed + 9, 3);
      const lit = smoothstep(b.tabular ? 0.75 : 0.25, b.tabular ? 0.45 : -0.05, sx + 0.12 * facets(x));
      let col = mix(mix(c('#a7cbe4'), c('#6f9fc6'), rel * 0.8), mix(c('#fbfdff'), c('#b9daef'), rel * 0.75), lit);
      col = scale(col, 0.97 + 0.03 * facets(x) + strata);
      if (y - top < 0.004) col = mix(col, [1, 1, 1], 0.7);
      const haze = i === 2 ? 0.45 : 0;
      return mix(col, c('#e9f4fb'), haze);
    }
    return null;
  };

  const sky = (x, y) => {
    const base = gradient(SKY, clamp(y / H));
    const cl = fbm(x * 2.2, y * 7, seed + 11, 6) + (y / H) * 0.35 - 0.15;
    const mask = smoothstep(0.05, 0.45, cl) * (1 - smoothstep(0.7, 1, y / H));
    const shade = 0.82 + 0.18 * smoothstep(-0.3, 0.4, fbm(x * 2.2, y * 7 - 0.08, seed + 11, 6));
    return mix(base, scale([0.97, 0.98, 1], shade), mask * 0.85);
  };

  return (x, y) => {
    if (y <= H) return berg(x, y) ?? sky(x, y);
    const d = y - H;
    const base = gradient([[0, c('#5a93b9')], [0.08, c('#2d6c98')], [0.42, c('#0c355c')]], d);
    const z = d + 0.01;
    const ripple = 0.006 * fbm(x * 3 / z, 1 / z * 0.6, seed + 13, 3) * smoothstep(0, 0.02, d);
    const ry = H - d, rx = x + ripple;
    const r = berg(rx, ry);
    let col = r ? mix(base, scale(r, 0.8), 0.55 * (1 - smoothstep(0, 0.25, d))) : mix(base, sky(rx, ry), 0.18);
    const glow = bergs.reduce((g, b) => g + (Math.abs(x - b.cx) < b.w * 0.45 ? Math.exp(-d / 0.03) * (b.h / 0.14) : 0), 0);
    col = add(col, c('#3fc8c8'), glow * 0.25);
    const wave = fbm(x * 1.2 / z, 0.5 / z, seed + 15, 4);
    col = add(col, [1, 1, 1], smoothstep(0.35, 0.65, wave) * 0.22 * (1 - smoothstep(0, 0.4, d) * 0.5));
    return col;
  };
}

/**
 * Pure function. Sunset over pack ice: warm sky, low sun, floes in perspective.
 *
 * @param {number} aspect
 * @param {number} seed
 * @returns {(x: number, y: number) => number[]}
 *
 * @example makeSunsetScene(1.5, 9)(0.5, 0.9).length // 3
 */
export function makeSunsetScene(aspect, seed) {
  const H = 0.5;
  const SKY = [[0, c('#1b2150')], [0.4, c('#4d3a78')], [0.72, c('#d86a7b')], [0.9, c('#f6a46a')], [1, c('#ffd79c')]];
  const sun = { x: 0.64 * aspect, y: H - 0.05, r: 0.04 };
  const sky = (x, y) => {
    let col = gradient(SKY, clamp(y / H));
    const dist = Math.hypot(x - sun.x, y - sun.y);
    col = add(col, c('#ffcf8a'), Math.exp(-dist / 0.07) * 0.6 + Math.exp(-dist / 0.3) * 0.25);
    if (dist < sun.r) col = mix(col, c('#fff4d6'), smoothstep(sun.r, sun.r * 0.85, dist));
    const streak = fbm(x * 1.4, y * 26, seed + 3, 5);
    const cloud = smoothstep(0.15, 0.55, streak) * smoothstep(0.1, 0.5, y / H) * (1 - smoothstep(0.85, 1, y / H));
    const lit = smoothstep(0.4, 0, dist) * 0.6;
    return mix(col, mix(c('#3a2a5e'), c('#ffb27a'), lit + 0.15), cloud * 0.75);
  };
  return (x, y) => {
    if (y <= H) return sky(x, y);
    const d = y - H;
    const z = d + 0.004;
    const gx = (x - sun.x) / z * 0.6, gz = 0.9 / z;
    const wx = gx + 0.3 * fbm(gx * 0.5, gz * 0.5, seed + 5, 3), wz = gz + 0.3 * fbm(gx * 0.5 + 7, gz * 0.5, seed + 6, 3);
    const v = voronoi(wx * 1.3, wz * 2.6, seed + 7);
    const gap = 0.07 + 0.08 * v.id;
    const edge = v.f2 - v.f1;
    const isFloe = v.id > 0.18 && edge > gap;
    const refl = sky(x + 0.004 * gradientNoise(x * 40, d * 300, seed), H - 0.08 - d * 0.8);
    const glitter = smoothstep(0.03 + d * 0.5, 0, Math.abs(x - sun.x)) * smoothstep(0.2, 0.6, fbm(x * 80, d * 900, seed + 9, 2));
    const water = add(mix(scale(refl, 0.5), c('#12163a'), 0.35 + smoothstep(0, 0.3, d) * 0.5), c('#ffd59a'), glitter * 0.8);
    let col = water;
    if (isFloe) {
      const surf = 0.5 + 0.5 * fbm(wx * 3, wz * 3, seed + 11, 3);
      const sunward = smoothstep(0.6, 0, Math.abs(x - sun.x)) * 0.25;
      col = mix(c('#8a7fb4'), c('#f8dcd4'), clamp(surf * 0.8 + sunward));
      const rim = smoothstep(gap + 0.05, gap, edge);
      col = mix(col, c('#ffe8d2'), rim * 0.6);
    }
    return mix(col, gradient(SKY, 1), Math.exp(-d / 0.018) * 0.8);
  };
}

/**
 * Pure function. Macro close-up of glacier ice: cracks, trapped bubbles, frost at the edges.
 *
 * @param {number} aspect
 * @param {number} seed
 * @returns {(x: number, y: number) => number[]}
 *
 * @example makeIceMacroScene(1, 2)(0.5, 0.5).length // 3
 */
export function makeIceMacroScene(aspect, seed) {
  return (x, y) => {
    const s = 5;
    const wx = x * s + 0.6 * fbm(x * 2, y * 2, seed, 4), wy = y * s + 0.6 * fbm(x * 2 + 5, y * 2, seed + 1, 4);
    let col = mix(c('#06203f'), c('#2f86c8'), 0.5 + 0.5 * fbm(x * 1.5, y * 1.5, seed + 2, 5));
    col = add(col, c('#8fd4ff'), Math.exp(-Math.hypot(x - aspect * 0.3, y - 0.25) / 0.35) * 0.35);
    const big = voronoi(wx * 0.6, wy * 0.6, seed + 3);
    const fine = voronoi(wx * 2.2, wy * 2.2, seed + 4);
    col = add(col, c('#d8f3ff'), Math.exp(-(big.f2 - big.f1) * 50) * 0.9 + Math.exp(-(fine.f2 - fine.f1) * 70) * 0.25);
    col = add(col, c('#5fb6ff'), Math.exp(-(big.f2 - big.f1) * 12) * 0.15);
    const bcell = 9;
    const bx = Math.floor(x * bcell * 3), by = Math.floor(y * bcell * 3);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const h = hash2(bx + ox, by + oy, seed + 5);
        if (h < 0.7) continue;
        const px = (bx + ox + hash2(bx + ox, by + oy, seed + 6)) / (bcell * 3), py = (by + oy + hash2(bx + ox, by + oy, seed + 7)) / (bcell * 3);
        const r = 0.004 + 0.012 * hash2(bx + ox, by + oy, seed + 8) ** 3;
        const dist = Math.hypot(x - px, y - py);
        if (dist < r * 1.3) {
          const ring = Math.exp(-((dist - r) ** 2) / (r * r * 0.02));
          const hi = Math.exp(-Math.hypot(x - px + r * 0.35, y - py + r * 0.35) / (r * 0.18));
          col = add(add(col, c('#cfefff'), ring * 0.55), [1, 1, 1], hi * 0.7);
        }
      }
    }
    const frost = smoothstep(0.38, 0.52, Math.max(Math.abs(x / aspect - 0.5), Math.abs(y - 0.5)) + 0.08 * fbm(x * 30, y * 30, seed + 9, 4));
    return mix(col, add(c('#cfe6f7'), [1, 1, 1], 0.1 * fbm(x * 120, y * 120, seed + 10, 2)), frost * 0.55);
  };
}

/**
 * Pure function. Abstract marbled art (domain-warped noise) in the suite's icy palette with gold veins.
 *
 * @param {number} aspect
 * @param {number} seed
 * @returns {(x: number, y: number) => number[]}
 *
 * @example makeMarbleScene(1, 4)(0.2, 0.7).length // 3
 */
export function makeMarbleScene(aspect, seed) {
  const PALETTE = [[0, c('#0b1f3a')], [0.35, c('#1f5f8b')], [0.6, c('#7fb8d8')], [0.8, c('#e8f1f8')], [1, c('#ffffff')]];
  return (x, y) => {
    const px = x * 1.6, py = y * 1.6;
    const qx = fbm(px, py, seed, 5), qy = fbm(px + 5.2, py + 1.3, seed, 5);
    const rx = fbm(px + 3 * qx + 1.7, py + 3 * qy + 9.2, seed + 1, 5), ry = fbm(px + 3 * qx + 8.3, py + 3 * qy + 2.8, seed + 1, 5);
    const f = fbm(px + 3 * rx, py + 3 * ry, seed + 2, 5);
    let col = gradient(PALETTE, clamp(0.5 + 0.55 * f));
    col = mix(col, c('#e76f51'), smoothstep(0.45, 0.85, Math.hypot(qx, qy)) * 0.85);
    col = mix(col, c('#f4c27a'), Math.exp(-Math.abs(rx - ry) * 25) * 0.8);
    return col;
  };
}
