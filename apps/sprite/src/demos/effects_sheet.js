/**
 * Demo: "Spell & Spark FX", an original game-VFX sheet. Nine effects on a 48x48 canvas, each a tag over its own frames:
 * explosion, sparkle pickup, smoke puff, fire loop, portal loop, ice shatter, lightning, hit spark and heal loop.
 * Everything is procedural (seeded, so it is the same every load): soft shapes are value fields quantized onto colour
 * ramps with ordered (Bayer) dithering, crisp shapes are stars, shards, spikes and streaks.
 * Layers: Glow (soft halos, blended at partial opacity), Core (main shapes), Particles (sparks, debris, glints).
 */
import {Raster, rng} from "./draw.js";

export const meta = {id: "effects_sheet", name: "Spell & Spark FX", description: "Nine game effects: explosion, fire, portal, ice, lightning and more."};

const SIZE = 48, CX = 24, CY = 24;
const TAU = Math.PI * 2;
const GLOW_OPACITY = 0.7;  // the Glow layer blends at this opacity, so its halos read as light, not paint

// Palette: ramps from dark to light. Every drawn colour comes from here.
const SMOKE = ["#1b1424", "#2f2440", "#4a3b5c", "#6c5d7d", "#978aa6", "#c9bfd4"];
const FIRE = ["#3d1235", "#6e1a3e", "#a8263d", "#d9472b", "#f27b1f", "#fbae35", "#ffd95c", "#fff4b8"];
const WHITE = "#ffffff";
const ARCANE = ["#24124a", "#43218a", "#6f35c9", "#9d62f0", "#c99cff", "#eedcff"];
const FROST = ["#0e2546", "#1a4a7a", "#2b80b5", "#4cbde3", "#97e6f6", "#dcfaff"];
const VERDANT = ["#0f3326", "#1c6038", "#33a050", "#6fd666", "#bff59a"];
const PALETTE = [...SMOKE, ...FIRE, WHITE, ...ARCANE, ...FROST, ...VERDANT];
const BLAZE = [...FIRE, WHITE];  // full heat ramp, dark ember to white-hot
const GOLD = [FIRE[4], FIRE[5], FIRE[6], FIRE[7], WHITE];

const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const LIGHT = normalize3([-0.5, -0.65, 0.57]);  // light from the top left, toward the viewer
const SOFT_DITHER = 0.65;  // dither strength for colour bands: narrower dither zones than full Bayer, so shapes stay clean
const FLAME_DITHER = 0.45;  // fire bands: a hint of dither so heat steps blend without looking noisy
const SMOKE_DITHER = 0.3;  // smoke shading: mostly clean light/shadow bands
const HALO_DITHER = 0.5;  // halos dither only a thin seam between bands, so glows read as rings of light, not speckle
const EROSION_SCALE = 3.5;  // pixel size of the noise that eats fading smoke into wisps
const EROSION_RATE = 1.6;  // how hard fading eats in: at alpha 0 even the solid middle is gone
const NOISE_NO_REPEAT = 1 << 20;  // a noise period far larger than the canvas, for noise that never visibly repeats
const EDGE_DITHER = 0.3;  // dither only a narrow band at a fading edge; the inside stays solid

// ---------------------------------------------------------------- math

/** Pure function. Clamp to [0, 1]. @example clamp01(1.4) // 1 */
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

/** Pure function. Linear interpolation. @example lerp(2, 4, 0.5) // 3 */
function lerp(a, b, t) { return a + (b - a) * t; }

/** Pure function. Cubic ease-out: fast start, slow finish. @example easeOut(0.5) // 0.875 */
function easeOut(t) { return 1 - (1 - clamp01(t)) ** 3; }

/** Pure function. A 3-vector scaled to length 1. @example normalize3([3, 0, 4]) // [0.6, 0, 0.8] */
function normalize3(v) {
  const n = Math.hypot(...v);
  return v.map(c => c / n);
}

/** Pure function. 4x4 ordered-dither threshold in (0, 1) for pixel (x, y). @example bayer(0, 0) // 0.03125 */
function bayer(x, y) { return (BAYER4[y & 3][x & 3] + 0.5) / 16; }

/**
 * Pure function. Quantize t in [0, 1] to a level 0..n, ordered-dithering between neighbouring levels.
 * strength 1 is full dithering, 0 is hard bands.
 *
 * @example quantize(1, 4, 0, 0) // 4
 * @example quantize(0.5, 2, 0, 0) // 1
 */
function quantize(t, n, x, y, strength = 1) {
  return Math.max(0, Math.min(n, Math.floor(t * n + 0.5 + (bayer(x, y) - 0.5) * strength)));
}

/** Pure function. Ramp colour for t in [0, 1] with level 0 transparent (null). @example rampAt(1, ["#000", "#fff"], 0, 0) // "#fff" */
function rampAt(t, ramp, x, y, strength = 1) {
  const level = quantize(t, ramp.length, x, y, strength);
  return level ? ramp[level - 1] : null;
}

/**
 * Pure function. Smooth value noise in [0, 1], repeating every `period` cells along y (so it can scroll in a tileable loop).
 *
 * @example const v = noise2(3.5, 2.25, 7, 6); v >= 0 && v <= 1 // true
 */
function noise2(x, y, seed, period) {
  const hash = (i, j) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(((j % period) + period) % period, 668265263) ^ Math.imul(seed, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), sx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), sx), sy);
}

/** Pure function. Even-odd test: is point (px, py) inside the polygon [[x, y], ...]? @example insidePolygon(1, 1, [[0, 0], [3, 0], [0, 3]]) // true */
function insidePolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Pure function. Point at polar offset (radius, angle) from (cx, cy). @example polar(0, 0, 2, 0) // [2, 0] */
function polar(cx, cy, radius, angle) { return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]; }

/**
 * Near-pure function (advances `rand`). Jagged lightning path from (x0, y0) to (x1, y1) by midpoint displacement.
 *
 * @returns {number[][]} 2^depth + 1 points
 * @example boltPath(0, 0, 0, 8, 2, 4, rng(1)).length // 5
 */
function boltPath(x0, y0, x1, y1, depth, roughness, rand) {
  let pts = [[x0, y0], [x1, y1]];
  for (let d = 0, mag = roughness; d < depth; d++, mag *= 0.55) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay) || 1;
      const off = (rand() - 0.5) * 2 * mag;
      next.push([(ax + bx) / 2 - ((by - ay) / len) * off, (ay + by) / 2 + ((bx - ax) / len) * off], pts[i]);
    }
    pts = next;
  }
  return pts;
}

// ---------------------------------------------------------------- drawing (each is a Command on a Raster)

/** Command. Paint every pixel with colourAt(x, y); null leaves the pixel alone. */
function paint(r, colorAt) {
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const c = colorAt(x, y);
    if (c) r.set(x, y, c);
  }
  return r;
}

/** Command. Dithered radial halo: `peak` at the centre falling to nothing at `radius`, quantized onto `ramp`; squash < 1 flattens it. */
function halo(r, cx, cy, radius, ramp, peak = 1, gamma = 1.4, squash = 1) {
  if (radius <= 0) return r;
  return paint(r, (x, y) => {
    const d = Math.hypot(x - cx, (y - cy) / squash);
    if (d >= radius) return null;
    const t = peak * (1 - d / radius) ** gamma;
    return quantize(t, ramp.length, x, y, 1) ? rampAt(t, ramp, x, y, HALO_DITHER) : null;  // full dither only where it fades to nothing
  });
}

/**
 * Pure function. Is a pixel of a fading shape still there? Full shapes (alpha 1) keep a dithered
 * soft edge from `t`; as alpha falls, noise eats holes and the edge retreats, so smoke breaks into wisps instead of a screen door.
 *
 * @example survives(1, 1, 0, 0) // true
 * @example survives(0.3, 0, 5, 5) // false (faded out)
 */
function survives(t, alpha, x, y) {
  const left = t - (1 - alpha) * EROSION_RATE * (0.45 + noise2(x / EROSION_SCALE, y / EROSION_SCALE, 11, NOISE_NO_REPEAT));
  return left > 0.5 + (bayer(x, y) - 0.5) * EDGE_DITHER;
}

/** Command. Ring of `thickness` around radius `radius` (squash < 1 flattens it); fading `alpha` erodes it; colour from colorAt(x, y, t). */
function ring(r, cx, cy, radius, thickness, alpha, colorAt, squash = 1) {
  return paint(r, (x, y) => {
    const t = 1 - Math.abs(Math.hypot(x - cx, (y - cy) / squash) - radius) / thickness;
    return t > 0 && survives(Math.min(1, t * 2), alpha, x, y) ? colorAt(x, y, t) : null;
  });
}

/**
 * Command. Lit, overlapping spheres ("puffs" {x, y, r, z, alpha}) for smoke and fireballs. The union keeps a dithered soft
 * edge and erodes into wisps as alpha falls; each pixel takes the front-most puff's shading and colorAt({x, y, lambert, core})
 * picks its colour.
 */
function puffs(r, list, colorAt) {
  return paint(r, (x, y) => {
    let best = null, density = 0;
    for (const p of list) {
      const dx = (x - p.x) / p.r, dy = (y - p.y) / p.r, q = 1 - dx * dx - dy * dy;
      if (q <= 0) continue;
      const nz = Math.sqrt(q), z = p.z + p.r * nz;
      density = Math.max(density, Math.min(1, q * 2.5));
      if (!best || z > best.z) best = {z, lambert: dx * LIGHT[0] + dy * LIGHT[1] + nz * LIGHT[2], core: nz, alpha: p.alpha};
    }
    return best && survives(density, best.alpha, x, y) ? colorAt({x, y, lambert: best.lambert, core: best.core}) : null;
  });
}

/** Command. Fill a polygon (pixel centres inside) with one colour. */
function polygon(r, pts, color) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) if (insidePolygon(x, y, pts)) r.set(x, y, color);
  return r;
}

/** Command. Four-point star glint: tapering arms of `len`, shorter diagonals, thick base on big stars, hottest at the centre. */
function star(r, cx, cy, len, ramp, diag = Math.round(len * 0.4)) {
  const top = ramp.length - 1;
  const THICK_LEN = 6;  // stars at least this long get a 3-pixel-wide base on each arm
  if (len >= THICK_LEN) for (let k = 1; k <= Math.floor(len / 3); k++) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = ramp[Math.max(0, top - 2 - k)];
    r.set(cx + ax * k + ay, cy + ay * k + ax, c).set(cx + ax * k - ay, cy + ay * k - ax, c);
  }
  for (const [ax, ay, n] of [[1, 0, len], [-1, 0, len], [0, 1, len], [0, -1, len], [1, 1, diag], [1, -1, diag], [-1, 1, diag], [-1, -1, diag]])
    for (let k = n; k >= 1; k--) r.set(cx + ax * k, cy + ay * k, ramp[Math.round(top * (1 - k / (n + 1)))]);
  return r.set(cx, cy, ramp[top]);
}

/** Command. Motion streak from tail (x0, y0) to head (x1, y1), coloured along `ramp` (dim tail, bright head). */
function streak(r, x0, y0, x1, y1, ramp) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let s = 0; s <= steps; s++) r.set(lerp(x0, x1, s / steps), lerp(y0, y1, s / steps), ramp[Math.round((s / steps) * (ramp.length - 1))]);
  return r;
}

/** Command. Line drawn with a round brush of `radius`. */
function thickLine(r, x0, y0, x1, y1, radius, color) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let s = 0; s <= steps; s++) r.circle(Math.round(lerp(x0, x1, s / steps)), Math.round(lerp(y0, y1, s / steps)), radius, color);
  return r;
}

/** Command. Tapered spike from `inner` to `outer` along `angle`, `width` wide at the inner end, with a brighter spine. */
function spike(r, cx, cy, angle, inner, outer, width, color, spineColor) {
  const side = angle + Math.PI / 2;
  const base = (w) => [polar(...polar(cx, cy, inner, angle), w, side), polar(...polar(cx, cy, inner, angle), -w, side)];
  polygon(r, [...base(width / 2), polar(cx, cy, outer, angle)], color);
  if (spineColor) streak(r, ...polar(cx, cy, outer, angle), ...polar(cx, cy, inner, angle), [spineColor]);
  return r;
}

/**
 * Command. Faceted ice shard (a kite pointing along `angle`): the facet facing the light is bright, the other is mid
 * with a dark rim, and the tip glints. colors = [dark, mid, light, glint].
 */
function shard(r, cx, cy, len, wid, angle, [dark, mid, light, glint]) {
  const tip = polar(cx, cy, len, angle), tail = polar(cx, cy, len * 0.55, angle + Math.PI);
  const sideA = polar(cx, cy, wid, angle + Math.PI / 2), sideB = polar(cx, cy, wid, angle - Math.PI / 2);
  const [lit, shade] = sideA[0] + sideA[1] < sideB[0] + sideB[1] ? [sideA, sideB] : [sideB, sideA];
  const litTri = [tip, lit, tail], shadeTri = [tip, tail, shade], kite = [tip, lit, tail, shade];
  const xs = kite.map(p => p[0]), ys = kite.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      if (!insidePolygon(x, y, kite)) continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !insidePolygon(x + dx, y + dy, kite));
      r.set(x, y, insidePolygon(x, y, litTri) && !insidePolygon(x, y, shadeTri) ? light : edge ? dark : mid);
    }
  return r.set(Math.round(tip[0] - Math.cos(angle)), Math.round(tip[1] - Math.sin(angle)), glint);
}

// ---------------------------------------------------------------- particles

/**
 * Near-pure function (advances `rand`). Ballistic particles with drag and gravity, simulated frame by frame.
 *
 * @returns {{born:number, life:number, path:number[][]}[]} path[k] = [x, y] at frame born + k (k = 0..life)
 * @example simulateSparks(rng(1), {count: 2, frames: 4, x: 0, y: 0})[0].path.length >= 2 // true
 */
function simulateSparks(rand, {count, frames, x, y, speed = [2, 4], drag = 0.86, gravity = 0.3, life = [3, 6], born = [0, 0], spread = [0, TAU]}) {
  return Array.from({length: count}, (_, k) => {
    const angle = lerp(spread[0], spread[1], (k + rand()) / count), v = lerp(speed[0], speed[1], rand());
    const start = Math.round(lerp(born[0], born[1], rand())), span = Math.min(frames - 1 - start, Math.round(lerp(life[0], life[1], rand())));
    let px = x, py = y, vx = Math.cos(angle) * v, vy = Math.sin(angle) * v;
    const path = [[px, py]];
    for (let s = 0; s < span; s++) {
      px += vx; py += vy; vx *= drag; vy = vy * drag + gravity;
      path.push([px, py]);
    }
    return {born: start, life: span, path};
  });
}

/** Command. Draw each spark alive at `frame` as a streak from its last position, cooling along `ramp` (hot first) as it ages. */
function drawSparks(r, sparks, frame, ramp) {
  for (const s of sparks) {
    const age = frame - s.born;
    if (age < 1 || age > s.life) continue;
    const heat = ramp[Math.min(ramp.length - 1, Math.round((age / s.life) * (ramp.length - 1)))];
    const tailColor = ramp[Math.min(ramp.length - 1, ramp.indexOf(heat) + 1)];
    const [x0, y0] = s.path[age - 1], [x1, y1] = s.path[age];
    streak(r, lerp(x0, x1, 0.4), lerp(y0, y1, 0.4), x1, y1, [tailColor, heat]);
  }
  return r;
}

// ---------------------------------------------------------------- effects (each pure: returns its frames)

/** Pure function. A blank frame: duration plus empty Glow, Core and Particles rasters. */
function newFrame(ms) {
  return {ms, glow: new Raster(SIZE, SIZE), core: new Raster(SIZE, SIZE), parts: new Raster(SIZE, SIZE)};
}

const EXPLOSION_MS = [40, 50, 60, 70, 80, 90, 100, 120, 140, 160];
const EXPLOSION_HEAT = [1, 1, 0.92, 0.75, 0.55, 0.36, 0.2, 0.05, 0, 0];
const EXPLOSION_FADE = [1, 1, 1, 1, 1, 1, 0.97, 0.88, 0.74, 0.56];
const EXPLOSION_GLOW_R = [17, 22, 23, 21, 18, 14, 10, 0, 0, 0];
const EXPLOSION_RISE = 1.3;  // pixels per frame the cooling cloud floats up

/** Pure function. Explosion: white flash, shockwave, fireball cooling through red and plum into rising smoke, debris sparks. */
function explosion() {
  const rand = rng(1001), PUFFS = 10;
  const seeds = [{angle: 0, dist: 0, r: 8, z: 6, rise: 1}, ...Array.from({length: PUFFS}, (_, k) => ({
    angle: (k / PUFFS) * TAU + (rand() - 0.5) * 0.6, dist: 6 + rand() * 5, r: 4.5 + rand() * 3, z: rand() * 4, rise: 0.6 + rand() * 0.8}))];
  const sparks = simulateSparks(rand, {count: 14, frames: EXPLOSION_MS.length, x: CX, y: CY, speed: [5, 8], life: [4, 7], born: [0, 1]});
  return EXPLOSION_MS.map((ms, i) => {
    const f = newFrame(ms), heat = EXPLOSION_HEAT[i], lift = Math.max(0, i - 2) * EXPLOSION_RISE;
    halo(f.glow, CX, CY - lift, EXPLOSION_GLOW_R[i], FIRE.slice(4, 8), heat);
    if (i === 0) {
      f.core.circle(CX, CY, 8, FIRE[6]).circle(CX, CY, 7, FIRE[7]).circle(CX, CY, 5, WHITE);
      star(f.parts, CX, CY, 13, [FIRE[6], FIRE[7], WHITE, WHITE], 4);
      return f;
    }
    if (i <= 3) ring(f.core, CX, CY, [0, 13, 18, 22][i], 1.4, [0, 1, 0.8, 0.5][i], () => [0, WHITE, FIRE[7], FIRE[6]][i]);
    if (i >= 4) ring(f.core, CX, CY + 12, 14 + (i - 4) * 3, 2, EXPLOSION_FADE[i] * 0.8, (x, y) => (y < CY + 12 ? SMOKE[2] : SMOKE[3]), 0.4);
    const grow = easeOut(i / 3);
    const list = seeds.map(s => ({x: CX + Math.cos(s.angle) * s.dist * grow * (1 + i * 0.04), y: CY + Math.sin(s.angle) * s.dist * grow - lift * s.rise,
      r: s.r * (0.45 + 0.55 * grow) + Math.max(0, i - 3) * 0.45, z: s.z, alpha: EXPLOSION_FADE[i]}));
    puffs(f.core, list, ({x, y, lambert}) => {
      const centrality = 1 - Math.hypot(x - CX, y - CY + lift) / 18;
      const h = clamp01(heat * (0.25 + 0.8 * centrality + 0.25 * lambert));
      return rampAt(h, BLAZE, x, y, FLAME_DITHER) ?? SMOKE[1 + quantize(clamp01(lambert * 1.1), 3, x, y, SMOKE_DITHER)];
    });
    drawSparks(f.parts, sparks, i, [WHITE, FIRE[7], FIRE[6], FIRE[5], FIRE[4], FIRE[3], FIRE[2]]);
    return f;
  });
}

const SPARKLE_MS = [40, 50, 60, 70, 80, 100, 120];
const SPARKLE_LEN = [3, 8, 13, 10, 6, 3, 1];
const SPARKLE_RING = [0, 6, 10, 13, 15, 0, 0];
const SPARKLE_GLOW = [8, 13, 15, 13, 9, 5, 0];
const SATELLITE_LEN = [1, 3, 2, 1];  // a satellite glint's arm length over its short life

/** Pure function. Sparkle pickup: a big gold glint flares and collapses, a ring bursts out, satellite glints twinkle after. */
function sparkle() {
  const rand = rng(2002);
  const satellites = Array.from({length: 6}, (_, k) => {
    const [x, y] = polar(CX, CY, 10 + rand() * 7, (k / 6) * TAU + rand() * 0.7);
    return {x: Math.round(x), y: Math.round(y), born: 1 + (k % 3) + Math.floor(rand() * 2)};
  });
  const motes = Array.from({length: 5}, () => ({x: CX + (rand() - 0.5) * 22, y: CY + 4 + rand() * 8, born: 2 + Math.floor(rand() * 2)}));
  return SPARKLE_MS.map((ms, i) => {
    const f = newFrame(ms);
    halo(f.glow, CX, CY, SPARKLE_GLOW[i], FIRE.slice(4, 8), 0.9);
    if (SPARKLE_RING[i]) ring(f.core, CX, CY, SPARKLE_RING[i], 1.2, 1.1 - i * 0.2, (x, y, t) => (t > 0.6 ? FIRE[7] : FIRE[5]));
    star(f.core, CX, CY, SPARKLE_LEN[i], GOLD);
    for (const s of satellites) {
      const len = SATELLITE_LEN[i - s.born];
      if (len) star(f.parts, s.x, s.y, len, [FIRE[5], FIRE[7], WHITE], len > 2 ? 1 : 0);
    }
    for (const m of motes) if (i >= m.born) f.parts.set(m.x, m.y - (i - m.born) * 2, i - m.born < 2 ? FROST[5] : FROST[3]);
    return f;
  });
}

const SMOKE_MS = [50, 60, 70, 90, 100, 120, 140];
const SMOKE_FADE = [1, 1, 1, 0.8, 0.71, 0.65, 0.59];  // erosion is steep below ~0.75, so the tail is spaced finely
const SMOKE_BASE_Y = 37;
const SMOKE_LAYOUT = [  // [dx, dy, r, z, rise]: the main cluster, then two low dust puffs that skid outward
  [0, 0, 7, 4, 1], [-7, 2, 5, 2, 0.8], [7, 2, 5, 2, 0.8], [-4, -5, 5, 3, 1.3], [4, -6, 5, 5, 1.5], [-13, 5, 3, 1, 0], [13, 5, 3, 1, 0]];

/** Pure function. Smoke puff: a soft cluster pops out of the ground, spreads, rises and erodes into wisps. */
function smokePuff() {
  return SMOKE_MS.map((ms, i) => {
    const f = newFrame(ms), grow = easeOut((i + 1) / 3);
    const list = SMOKE_LAYOUT.map(([dx, dy, r, z, rise]) => ({x: CX + dx * (0.5 + 0.7 * grow + i * 0.06), y: SMOKE_BASE_Y + dy * grow - i * 1.8 * rise,
      r: r * (0.45 + 0.55 * grow) + i * 0.35, z, alpha: SMOKE_FADE[i]}));
    puffs(f.core, list, ({x, y, lambert}) => SMOKE[2 + quantize(clamp01(lambert * 1.15 - 0.05 - i * 0.03), 3, x, y, SMOKE_DITHER)]);
    return f;
  });
}

const FIRE_FRAMES = 6, FIRE_MS = 90;
const FIRE_BASE_Y = 40, FIRE_HEIGHT = 34, FIRE_HALF_WIDTH = 11;
const FIRE_CELL = 5, FIRE_PERIOD = 6;  // noise cell size (px) and how many cells before it repeats: one cell scrolls per frame
const LOGS = [[CX, FIRE_BASE_Y + 3, 24, 5, 0.3], [CX, FIRE_BASE_Y + 3, 24, 5, Math.PI - 0.3]];  // [cx, cy, length, thickness, angle]

/** Command. A charred log: a rotated bar of dark ember-red wood with a lit top edge and a pale cut end showing rings. */
function log(r, cx, cy, len, thick, angle) {
  const along = [Math.cos(angle), Math.sin(angle)], across = [-along[1], along[0]];
  const at = (u, v) => [cx + along[0] * u + across[0] * v, cy + along[1] * u + across[1] * v];
  polygon(r, [at(-len / 2, -thick / 2), at(len / 2, -thick / 2), at(len / 2, thick / 2), at(-len / 2, thick / 2)], FIRE[0]);
  r.line(...at(-len / 2, -thick / 2 + 0.5), ...at(len / 2, -thick / 2 + 0.5), FIRE[1]);
  r.line(...at(-len / 2, thick / 2 - 0.5), ...at(len / 2, thick / 2 - 0.5), SMOKE[0]);
  const [ex, ey] = at(len / 2, 0).map(Math.round);
  return r.circle(ex, ey, 2, SMOKE[2]).circle(ex, ey, 1, SMOKE[3]).set(ex, ey, SMOKE[2]);
}

/** Pure function. Fire loop: a flame licking up from crossed logs, noise scrolled exactly one period per loop, rising embers. */
function fireLoop() {
  return Array.from({length: FIRE_FRAMES}, (_, i) => {
    const f = newFrame(FIRE_MS), phase = (i / FIRE_FRAMES) * TAU;
    halo(f.glow, CX, FIRE_BASE_Y - 9, 15 + Math.sin(phase) * 1.2, FIRE.slice(4, 7), 0.8);
    paint(f.core, (x, y) => {
      const v = (FIRE_BASE_Y - y) / FIRE_HEIGHT;
      if (v < -0.1 || v > 1) return null;
      const sway = Math.sin(phase + v * 3.2) * v * 2.6;
      const u = (x - CX - sway) / (FIRE_HALF_WIDTH * (1 - Math.max(0, v)) ** 0.75 + 0.6);
      const scroll = i * FIRE_CELL;
      const n = 0.6 * noise2(x / FIRE_CELL, (y + scroll) / FIRE_CELL, 7, FIRE_PERIOD)
        + 0.4 * noise2(x / (FIRE_CELL / 2), (y + 2 * scroll) / (FIRE_CELL / 2), 8, FIRE_PERIOD * 2);
      const body = 1 - Math.abs(v) ** 1.1 - u * u - Math.max(0, -v) * 8;
      return rampAt(clamp01((body - n * (0.35 + 0.9 * v)) * 1.15), BLAZE.slice(1), x, y, FLAME_DITHER);
    });
    for (const l of LOGS) log(f.core, ...l);
    for (const [x, k] of [[CX - 8, 0], [CX - 3, 1], [CX + 4, 0], [CX + 9, 1]]) f.core.set(x, FIRE_BASE_Y + 3 + k, (k + i) % 2 ? FIRE[5] : FIRE[3]);
    for (let k = 0; k < 7; k++) {
      const age = (i + k * 5) % FIRE_FRAMES, ex = CX + ((k * 7) % 15) - 7 + Math.round(Math.sin(age + k) * 1.5);
      const ey = FIRE_BASE_Y - 14 - age * 4 - (k % 3) * 2;
      streak(f.parts, ex, ey + 1, ex, ey, age < 2 ? [FIRE[5], FIRE[7]] : age < 4 ? [FIRE[4], FIRE[6]] : [FIRE[2], FIRE[4]]);
    }
    return f;
  });
}

const PORTAL_FRAMES = 8, PORTAL_MS = 80;
const PORTAL_INNER = 12.5, PORTAL_OUTER = 17.5, PORTAL_RUNE_R = 15;
const RUNE_SLOTS = 12;  // glyphs alternate two shapes, so rotating two slots per loop has no visible join
const RUNES = [["l.l", ".l.", "l.l"], [".l.", "lll", ".l."]];

/** Pure function. Portal loop: swirling three-arm vortex inside a rotating rune ring, motes orbiting and specks drawn in. */
function portal() {
  return Array.from({length: PORTAL_FRAMES}, (_, i) => {
    const f = newFrame(PORTAL_MS), loop = i / PORTAL_FRAMES;
    halo(f.glow, CX, CY, 23, ARCANE.slice(2, 5), 0.9, 1.3);
    paint(f.core, (x, y) => {
      const d = Math.hypot(x - CX, y - CY), a = Math.atan2(y - CY, x - CX);
      if (d > PORTAL_OUTER + 0.5) return null;
      if (d >= PORTAL_INNER) return d < PORTAL_INNER + 1 || d > PORTAL_OUTER - 0.5 ? ARCANE[3] : ARCANE[1];
      const swirl = 0.5 + 0.5 * Math.cos(3 * a + d * 0.55 - loop * TAU);
      return ARCANE[Math.min(4, quantize(clamp01(swirl * (d / PORTAL_INNER) ** 0.8 + (d / PORTAL_INNER) ** 6 * 0.4), 4, x, y, SOFT_DITHER))];
    });
    for (let k = 0; k < RUNE_SLOTS; k++) {
      const [x, y] = polar(CX, CY, PORTAL_RUNE_R, ((k + 2 * loop) / RUNE_SLOTS) * TAU);
      f.core.art(Math.round(x) - 1, Math.round(y) - 1, RUNES[k % 2], {l: ARCANE[5]});
    }
    for (let k = 0; k < 4; k++) {  // orbiting motes: four, a quarter turn per loop
      const a = -((k + loop) / 4) * TAU;
      streak(f.parts, ...polar(CX, CY, 21, a + 0.3), ...polar(CX, CY, 21, a), [ARCANE[2], ARCANE[4], WHITE]);
    }
    for (let k = 0; k < 6; k++) {  // specks spiralling in
      const age = (i + k * 3) % PORTAL_FRAMES, a = (k / 6) * TAU + age * 0.35;
      f.parts.set(...polar(CX, CY, 11 - age * 1.2, a).map(Math.round), age < 4 ? ARCANE[5] : ARCANE[4]);
    }
    return f;
  });
}

const ICE_MS = [70, 40, 50, 70, 90, 110, 140];
const ICE_COLORS = [FROST[1], FROST[3], FROST[5], WHITE];
const ICE_FLASH = [FROST[4], FROST[5], WHITE, WHITE];
const ICE_GLOW_R = [12, 19, 14, 0, 0, 0, 0];
const ICE_RING_ALPHA = [0, 0, 1, 0.85, 0.72, 0.65, 0.58];
const CRYSTAL = [[0, 3, 15, 5, -Math.PI / 2], [-5, 5, 10, 3.5, -Math.PI / 2 - 0.6], [5, 5, 10, 3.5, -Math.PI / 2 + 0.55]];  // [dx, dy, len, wid, angle]
const CRACKS = [[0, -9], [5, -1], [-4, 4], [-7, -3]];  // crack ends, relative to the crystal heart

/** Pure function. Ice shatter: a crystal forms, cracks in a white flash, bursts into spinning shards inside a frost ring. */
function iceShatter() {
  const rand = rng(3003);
  const shards = Array.from({length: 10}, (_, k) => ({angle: (k / 10) * TAU + rand() * 0.4, len: 4 + rand() * 4, wid: 2 + rand() * 1.2, spin: (rand() - 0.5) * 1.4, speed: 15 + rand() * 6}));
  const glints = Array.from({length: 7}, () => ({x: Math.round(CX + (rand() - 0.5) * 34), y: Math.round(CY + (rand() - 0.5) * 30), born: 3 + Math.floor(rand() * 3)}));
  return ICE_MS.map((ms, i) => {
    const f = newFrame(ms);
    halo(f.glow, CX, CY, ICE_GLOW_R[i], FROST.slice(3, 6), 0.9);
    if (i <= 1) {
      if (i === 1) star(f.core, CX, CY, 15, [FROST[4], FROST[5], WHITE], 5);
      for (const [dx, dy, len, wid, angle] of CRYSTAL) shard(f.core, CX + dx, CY + dy, len, wid, angle, i ? ICE_FLASH : ICE_COLORS);
      if (i === 1) for (const [dx, dy] of CRACKS) f.core.line(CX, CY + 2, CX + dx, CY + 2 + dy, FROST[3]);
      return f;
    }
    const t = (i - 1) / (ICE_MS.length - 2);
    ring(f.core, CX, CY, 6 + (i - 2) * 3.8, 2.5, ICE_RING_ALPHA[i], (x, y, k) => (k > 0.55 ? FROST[5] : FROST[3]));
    if (i === 2) star(f.parts, CX, CY, 6, [FROST[4], FROST[5], WHITE]);
    for (const s of shards) {
      const [x, y] = polar(CX, CY, 4 + s.speed * easeOut(t), s.angle), fall = 3 * t * t;
      if (t < 0.95) shard(f.parts, x, y + fall, s.len * (1 - 0.5 * t), s.wid * (1 - 0.45 * t), s.angle + s.spin * (i - 2), ICE_COLORS);
      else f.parts.set(Math.round(x), Math.round(y + fall), FROST[4]);
    }
    for (const g of glints) if (i >= g.born && i - g.born < 2) star(f.parts, g.x, g.y, 2 - (i - g.born), [FROST[4], WHITE], 0);
    return f;
  });
}

const BOLT_MS = [40, 50, 40, 70, 110];
const BOLT_TOP = 1, BOLT_GROUND = 44;

/** Pure function. Lightning: a faint leader, a blinding strike with branches, a re-strike flicker, a fading scar and impact sparks. */
function lightning() {
  const rand = rng(4004);
  const main = boltPath(CX + 3, BOLT_TOP, CX, BOLT_GROUND, 5, 9, rand), restrike = boltPath(CX - 2, BOLT_TOP, CX, BOLT_GROUND, 5, 9, rand);
  const branches = [10, 16, 21].map(k => boltPath(...main[k], main[k][0] + (k % 2 ? 9 : -9), main[k][1] + 9, 3, 4, rand));
  const sparks = simulateSparks(rand, {count: 10, frames: BOLT_MS.length, x: CX, y: BOLT_GROUND - 1, speed: [2, 3.5], spread: [Math.PI * 1.05, Math.PI * 1.95], life: [2, 4], born: [1, 2], gravity: 0.5});
  const drawBolt = (f, pts, core, edge, glowColor, upTo = pts.length) => {
    for (let k = 1; k < upTo; k++) {
      if (glowColor) thickLine(f.glow, ...pts[k - 1], ...pts[k], 2, glowColor);
      if (edge) thickLine(f.core, ...pts[k - 1], ...pts[k], 1, edge);
    }
    for (let k = 1; k < upTo; k++) f.core.line(...pts[k - 1], ...pts[k], core);
  };
  return BOLT_MS.map((ms, i) => {
    const f = newFrame(ms);
    if (i === 0) drawBolt(f, main, FROST[3], null, null, 20);
    if (i === 1 || i === 2) {
      halo(f.glow, CX, BOLT_GROUND, 11, FROST.slice(3, 6), 1, 1.4, 0.6);
      drawBolt(f, i === 1 ? main : restrike, WHITE, FROST[4], ARCANE[3]);
      if (i === 1) for (const b of branches) drawBolt(f, b, FROST[5], null, ARCANE[2]);
      star(f.parts, CX, BOLT_GROUND, i === 1 ? 7 : 5, [FROST[3], FROST[5], WHITE]);
    }
    if (i === 3) for (let k = 1; k < restrike.length; k++) if (k % 3 !== 1) f.core.line(...restrike[k - 1], ...restrike[k], FROST[2]);
    if (i >= 2) ring(f.core, CX, BOLT_GROUND, 3 + (i - 2) * 4, 1.3, [0, 0, 1, 0.75, 0.35][i], (x, y, t) => (t > 0.6 ? FROST[5] : FROST[3]), 0.45);
    if (i >= 3) puffs(f.core, [[-3, 2.5], [3, 2], [0, 3]].map(([dx, r], k) => ({x: CX + dx * (i - 2), y: BOLT_GROUND - 2 - (i - 3) * 3 - k, r: r + (i - 3), z: k, alpha: i === 3 ? 0.95 : 0.7})),
      ({x, y, lambert}) => SMOKE[2 + quantize(clamp01(lambert), 2, x, y, SMOKE_DITHER)]);
    drawSparks(f.parts, sparks, i, [WHITE, FROST[5], FROST[4], FROST[3]]);
    return f;
  });
}

const HIT_MS = [30, 40, 50, 70];
const HIT_SPIKES = 8;

/** Pure function. Hit spark: a white starburst, spikes cooling to orange, spikes breaking off outward, last specks. */
function hitSpark() {
  return HIT_MS.map((ms, i) => {
    const f = newFrame(ms);
    halo(f.glow, CX, CY, [15, 16, 0, 0][i], FIRE.slice(4, 8), 1);
    for (let k = 0; k < HIT_SPIKES; k++) {
      const angle = (k / HIT_SPIKES) * TAU + 0.2, long = k % 2 === 0, len = long ? 19 : 11;
      if (i === 0) spike(f.core, CX, CY, angle, 2, len * 0.8, long ? 5 : 3, FIRE[7], WHITE);
      if (i === 1) spike(f.core, CX, CY, angle, 4, len, long ? 4 : 3, FIRE[5], FIRE[7]);
      if (i === 2) spike(f.core, CX, CY, angle, len * 0.6, len * 1.15, long ? 3 : 2, FIRE[4], FIRE[6]);
      if (i === 3) streak(f.parts, ...polar(CX, CY, len * 1.1, angle), ...polar(CX, CY, len * 1.3, angle), [FIRE[2], FIRE[4]]);
    }
    if (i === 0) f.core.circle(CX, CY, 4, WHITE);
    if (i === 1) f.core.circle(CX, CY, 4, FIRE[7]).circle(CX, CY, 2, WHITE);
    if (i >= 2) ring(f.core, CX, CY, [0, 0, 6, 9][i], 1.2, [0, 0, 1, 0.45][i], () => (i === 2 ? FIRE[5] : FIRE[3]));
    return f;
  });
}

const HEAL_FRAMES = 8, HEAL_MS = 90;
const HEAL_GROUND_Y = 40, HEAL_RISE = 4;  // pixels a mote climbs per frame
const CROSS_LARGE = ["..ddd..", "..dld..", "dddlddd", "dllwlld", "dddlddd", "..dld..", "..ddd.."];
const CROSS_SMALL = [".d.", "dld", ".d."];
const BUBBLE_SMALL = [".o.", "o.o", ".o."];
const HEAL_MOTES = [[-9, 0, "large"], [6, 3, "small"], [-3, 6, "bubble"], [10, 1, "small"], [-6, 4, "large"], [2, 7, "bubble"], [8, 5, "small"], [-12, 2, "bubble"]];  // [dx, phase, kind]
const HEAL_PILLARS = [[-9, 14], [-3, 22], [4, 18], [10, 12]];  // [dx, height]

/** Command. One rising heal mote of `kind` at (x, y), shrinking and dimming as it nears the top of its climb (age 0..7). */
function healMote(r, x, y, kind, age) {
  const late = age >= HEAL_FRAMES - 2;
  if (kind === "large" && !late) return r.art(x - 3, y - 3, CROSS_LARGE, {d: VERDANT[2], l: VERDANT[3], w: VERDANT[4]});
  if (kind !== "bubble") return late && kind === "small" ? r.set(x, y, VERDANT[2]) : r.art(x - 1, y - 1, CROSS_SMALL, {d: VERDANT[late ? 2 : 3], l: VERDANT[4]});
  if (age > 2 && !late) return r.circle(x, y, 2, VERDANT[3], false).set(x - 1, y - 1, VERDANT[4]);
  return r.art(x - 1, y - 1, BUBBLE_SMALL, {o: late ? VERDANT[2] : VERDANT[3]});
}

/** Pure function. Heal loop: a pulsing ground circle, light pillars, crosses and bubbles rising, wrapped so the loop is tileable. */
function heal() {
  return Array.from({length: HEAL_FRAMES}, (_, i) => {
    const f = newFrame(HEAL_MS), pulse = 0.5 + 0.5 * Math.cos((i / HEAL_FRAMES) * TAU);
    halo(f.glow, CX, HEAL_GROUND_Y, 18, VERDANT.slice(2, 5), 0.75 + 0.25 * pulse, 1.2, 0.35);
    ring(f.core, CX, HEAL_GROUND_Y, 15, 1.6, 1, (x, y) => (y < HEAL_GROUND_Y ? VERDANT[2] : VERDANT[pulse > 0.5 ? 4 : 3]), 0.27);
    for (const [dx, h] of HEAL_PILLARS)  // light pillars, dithered upward
      for (let y = HEAL_GROUND_Y - 1; y > HEAL_GROUND_Y - h; y--) if ((HEAL_GROUND_Y - y) / h < 1 - bayer(CX + dx, y + i * 2)) f.glow.set(CX + dx, y, VERDANT[3]);
    for (const [dx, phase, kind] of HEAL_MOTES) {
      const age = (i + phase) % HEAL_FRAMES;
      healMote(f.parts, CX + dx + Math.round(Math.sin(age * 0.9 + dx) * 1.2), HEAL_GROUND_Y - 3 - age * HEAL_RISE, kind, age);
    }
    return f;
  });
}

const EFFECTS = [
  ["Explosion", explosion, FIRE[4]], ["Sparkle", sparkle, FIRE[6]], ["Smoke Puff", smokePuff, SMOKE[4]], ["Fire Loop", fireLoop, FIRE[3]],
  ["Portal", portal, ARCANE[3]], ["Ice Shatter", iceShatter, FROST[3]], ["Lightning", lightning, FROST[5]], ["Hit Spark", hitSpark, FIRE[5]],
  ["Heal", heal, VERDANT[3]],
];

/** Pure function. Build the demo project. Returns ProjectData (see lib/composite.js). */
export default function build() {
  const frames = [], tags = [];
  for (const [name, make, color] of EFFECTS) {
    const made = make();
    tags.push({name, from: frames.length, to: frames.length + made.length - 1, color, direction: "forward"});
    frames.push(...made);
  }
  const layers = [
    {name: "Glow", kind: "pixels", visible: true, opacity: GLOW_OPACITY},
    {name: "Core", kind: "pixels", visible: true, opacity: 1},
    {name: "Particles", kind: "pixels", visible: true, opacity: 1},
  ];
  const cels = {};
  frames.forEach((f, index) => [f.glow, f.core, f.parts].forEach((r, layer) => {
    if (r.data.some(v => v)) cels[`${layer}:${index}`] = r.data;
  }));
  return {name: meta.name, width: SIZE, height: SIZE, palette: PALETTE, layers, frames: frames.map(f => ({duration: f.ms})), tags, cels, tileset: null};
}
