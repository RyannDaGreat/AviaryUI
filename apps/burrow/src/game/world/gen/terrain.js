/**
 * Stage 1: terrain heights and the surface biome map.
 * Fills `ctx.ground` (top solid y per column), `ctx.biomeIdx / altIdx / mix` (dominant biome, neighbour biome and how much of it bleeds in),
 * `ctx.ponds`, `ctx.ocean`, `ctx.spawnX`, and `meta.surfaceBiomes`. Writes no tiles.
 */
import {smoothstep, clamp} from "../../rng.js";

export const BIOME_KEYS = ["shore", "meadow", "dunes", "frost", "bog"];  // index = code stored in ctx.biomeIdx
const SHORE = 0, MEADOW = 1, DUNES = 2, FROST = 3, BOG = 4;

const SHORE_FRACTION = 0.07;  // each shore takes this share of the world width
const MEADOW_WEIGHT = 1.15, OTHER_WEIGHT_MIN = 0.8, OTHER_WEIGHT_SPAN = 0.45;  // relative widths of the middle biomes
const TRANSITION_HALF = 55;  // terrain character blends over this many columns each side of a biome border
const SOIL_BLEND_HALF = 70;  // soil types mix over this many columns each side of a border

// Per-biome terrain character: amp scales hills, off shifts the mean (positive = lower ground), ridge adds dune ridges.
const CHARACTER = {
  [SHORE]: {amp: 0.5, off: 0, ridge: 0}, [MEADOW]: {amp: 1, off: 0, ridge: 0}, [DUNES]: {amp: 0.45, off: 3, ridge: 1},
  [FROST]: {amp: 1.5, off: -4, ridge: 0}, [BOG]: {amp: 0.3, off: 9, ridge: 0},
};

const HILL_AMP = 26, HILL_WAVE = 260;  // rolling hills: amplitude (tiles) and wavelength (columns)
const BUMP_AMP = 9, BUMP_WAVE = 80;
const FINE_AMP = 1.4, FINE_WAVE = 18;
const DUNE_AMP = 28, DUNE_WAVE = 120;
const MAX_STEP = 3;  // largest height difference between neighbouring columns: keeps the surface walkable from spawn to both shores

const MOUNTAIN_SPACING = 800;  // roughly one mountain per this many columns
const MOUNTAIN_HALF_MIN = 110, MOUNTAIN_HALF_MAX = 260, MOUNTAIN_HEIGHT_MIN = 32, MOUNTAIN_HEIGHT_MAX = 88;
const FROST_MOUNTAIN_BONUS = 1.35, FROST_MOUNTAINS_MIN = 2;
const VALLEY_SPACING = 1100, VALLEY_HALF_MIN = 60, VALLEY_HALF_MAX = 140, VALLEY_DEPTH_MIN = 8, VALLEY_DEPTH_MAX = 22;
const SPAWN_CLEAR = 130;  // no mountain centre within this many columns of the spawn
const SPAWN_FLAT_HALF = 22;  // columns around the spawn that are flattened

const SEA_OFFSET = 4;  // sea level = layers.surface + this
const BEACH_CREST = 3;  // beach crest sits this far above sea level
const SHORELINE_FRACTION = 0.62;  // of the shore width: where the beach crest is
const OCEAN_DEPTH = 34;  // deepest ocean floor below sea level, in tiles (scaled by height)
const OCEAN_SLOPE_FRACTION = 0.6;  // share of the shoreline distance over which the ocean floor deepens

const POND_SPECS = {  // per biome index: columns per pond, half-width range, depth range
  [MEADOW]: {every: 260, hw: [7, 15], depth: [3, 6]}, [FROST]: {every: 300, hw: [8, 16], depth: [3, 6]},
  [BOG]: {every: 90, hw: [9, 22], depth: [2, 4]}, [DUNES]: {every: 1400, hw: [6, 9], depth: [3, 5]},
};
const POND_FLAT_FADE = 12;  // columns over which terrain blends into a pond's flat rim
const POND_RIM = 3;  // flat rim columns each side of the water
const POND_MARGIN = 16;  // columns between ponds and from biome borders
const SPAWN_POND_CLEAR = 30;

/**
 * Pure function. Split the middle of the world into biome spans: shore, meadow, a seeded order of dunes/frost/bog, shore.
 * @returns {{key: string, x0: number, x1: number}[]} x1 inclusive, covering every column
 * @example layoutBiomes(4200, rng(1)).map(s => s.key) // ["shore", "meadow", "frost", "bog", "dunes", "shore"]
 */
export function layoutBiomes(width, rnd) {
  const shoreW = Math.round(width * SHORE_FRACTION);
  const middle = ["dunes", "frost", "bog"];
  for (let i = middle.length - 1; i > 0; i--) { const j = rnd.int(0, i); [middle[i], middle[j]] = [middle[j], middle[i]]; }
  const order = ["meadow", ...middle];
  const weights = order.map((k, i) => (i === 0 ? MEADOW_WEIGHT : OTHER_WEIGHT_MIN + rnd.next() * OTHER_WEIGHT_SPAN));
  const total = weights.reduce((a, b) => a + b, 0), span = width - 2 * shoreW;
  const spans = [{key: "shore", x0: 0, x1: shoreW - 1}];
  let x = shoreW;
  order.forEach((key, i) => {
    const x1 = i === order.length - 1 ? width - shoreW - 1 : x + Math.round((weights[i] / total) * span) - 1;
    spans.push({key, x0: x, x1});
    x = x1 + 1;
  });
  spans.push({key: "shore", x0: width - shoreW, x1: width - 1});
  return spans;
}

/** Pure function. Smooth mound profile, 1 at the centre and 0 at |d| = half. @example bump(0, 10) // 1 ; bump(10, 10) // 0 */
export const bump = (d, half) => { const u = Math.abs(d) / half; return u >= 1 ? 0 : (1 - u * u) * (1 - u * u); };

/** Command. Blend heights toward a flat level y across columns [x0, x1] with a smooth `fade` on both sides. */
function flatten(h, x0, x1, y, fade) {
  for (let x = Math.max(0, x0 - fade); x <= Math.min(h.length - 1, x1 + fade); x++) {
    const outside = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
    const w = 1 - smoothstep(0, fade, outside);
    h[x] += (y - h[x]) * w;
  }
}

/** Command. Clamp neighbouring height differences to MAX_STEP with a forward and a backward sweep. */
function limitSlopes(h) {
  for (let x = 1; x < h.length; x++) h[x] = clamp(h[x], h[x - 1] - MAX_STEP, h[x - 1] + MAX_STEP);
  for (let x = h.length - 2; x >= 0; x--) h[x] = clamp(h[x], h[x + 1] - MAX_STEP, h[x + 1] + MAX_STEP);
}

/** Query. Per-column blended biome character weights; returns {amp, off, ridge} Float32Arrays. */
function blendCharacter(spans, W) {
  const amp = new Float32Array(W), off = new Float32Array(W), ridge = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let sum = 0, a = 0, o = 0, r = 0;
    for (const s of spans) {
      const key = BIOME_KEYS.indexOf(s.key);
      const w = smoothstep(s.x0 - TRANSITION_HALF, s.x0 + TRANSITION_HALF, x) * (1 - smoothstep(s.x1 - TRANSITION_HALF, s.x1 + TRANSITION_HALF, x));
      const c = CHARACTER[key];
      sum += w; a += w * c.amp; o += w * c.off; r += w * c.ridge;
    }
    amp[x] = a / sum; off[x] = o / sum; ridge[x] = r / sum;
  }
  return {amp, off, ridge};
}

/** Command. Fill per-column biome index, neighbour biome and mix amount (0..0.5 at the border, 0 beyond SOIL_BLEND_HALF). */
function fillBiomeMap(ctx, spans) {
  const {W} = ctx;
  ctx.biomeIdx = new Uint8Array(W); ctx.altIdx = new Uint8Array(W); ctx.mix = new Float32Array(W);
  spans.forEach((s, si) => {
    const key = BIOME_KEYS.indexOf(s.key);
    for (let x = s.x0; x <= s.x1; x++) {
      ctx.biomeIdx[x] = key; ctx.altIdx[x] = key; ctx.mix[x] = 0;
      const left = x - s.x0, right = s.x1 - x;
      if (left < SOIL_BLEND_HALF && si > 0) { ctx.altIdx[x] = BIOME_KEYS.indexOf(spans[si - 1].key); ctx.mix[x] = 0.5 * (1 - left / SOIL_BLEND_HALF); }
      else if (right < SOIL_BLEND_HALF && si < spans.length - 1) { ctx.altIdx[x] = BIOME_KEYS.indexOf(spans[si + 1].key); ctx.mix[x] = 0.5 * (1 - right / SOIL_BLEND_HALF); }
    }
  });
}

/** Command. Mountains and valleys as extra bumps added to the height curve `h` (y grows downward, so mountains subtract). */
function addRelief(ctx, rnd, h, spans, spawnX) {
  const {W, vscale} = ctx, shoreW = spans[0].x1 + 1;
  const mountains = [];
  const place = (cx, forceFrost) => mountains.push({cx, half: rnd.range(MOUNTAIN_HALF_MIN, MOUNTAIN_HALF_MAX), tall: rnd.range(MOUNTAIN_HEIGHT_MIN, MOUNTAIN_HEIGHT_MAX) * (forceFrost ? FROST_MOUNTAIN_BONUS : 1)});
  const frost = spans.find(s => s.key === "frost");
  for (let i = 0; i < FROST_MOUNTAINS_MIN; i++) place(rnd.int(frost.x0 + 40, frost.x1 - 40), true);
  for (let i = 0, n = Math.round(W / MOUNTAIN_SPACING); i < n; i++) {
    const cx = rnd.int(shoreW + 60, W - shoreW - 60);
    if (Math.abs(cx - spawnX) > SPAWN_CLEAR) place(cx, false);
  }
  const valleys = [];
  for (let i = 0, n = Math.round(W / VALLEY_SPACING); i < n; i++) {
    valleys.push({cx: rnd.int(shoreW + 80, W - shoreW - 80), half: rnd.range(VALLEY_HALF_MIN, VALLEY_HALF_MAX), deep: rnd.range(VALLEY_DEPTH_MIN, VALLEY_DEPTH_MAX) * vscale});
  }
  const ridgeNoise = ctx.noiseFor("terrain", "ridge");
  for (const m of mountains) for (let x = Math.max(0, Math.floor(m.cx - m.half)); x <= Math.min(W - 1, Math.ceil(m.cx + m.half)); x++) {
    h[x] -= bump(x - m.cx, m.half) * m.tall * vscale * (0.82 + 0.18 * ridgeNoise(x * 0.05, m.cx));
  }
  for (const v of valleys) for (let x = Math.max(0, Math.floor(v.cx - v.half)); x <= Math.min(W - 1, Math.ceil(v.cx + v.half)); x++) h[x] += bump(x - v.cx, v.half) * v.deep;
}

/** Command. Beach and ocean floor at both world sides (mirror images); returns {left, right, seaY} with the shoreline columns. */
function shapeShores(ctx, h, spans) {
  const {W, vscale, layers} = ctx, shoreW = spans[0].x1 + 1;
  const seaY = layers.surface + SEA_OFFSET, crest = seaY - BEACH_CREST;
  const shoreX = Math.round(shoreW * SHORELINE_FRACTION), slopeW = Math.round(shoreX * OCEAN_SLOPE_FRACTION);
  const depth = OCEAN_DEPTH * vscale, beachNoise = ctx.noiseFor("terrain", "beach");
  for (const mirror of [false, true]) {
    for (let d = 0; d < shoreW + POND_MARGIN * 2; d++) {  // d = distance from the world edge
      const x = mirror ? W - 1 - d : d;
      let y;
      if (d < shoreX) y = crest + (depth + BEACH_CREST) * smoothstep(0, slopeW, shoreX - d);
      else {
        const t = smoothstep(shoreX, shoreW + POND_MARGIN, d);
        y = Math.min(crest + (h[x] - crest) * t, seaY - 2) + 1.2 * beachNoise(x * 0.2, 1) * t;
      }
      h[x] = y;
    }
  }
  return {left: shoreX, right: W - 1 - shoreX, seaY};
}

/** Command. Choose pond sites (flat rim, parabolic bed) and shape `h` accordingly; fills ctx.ponds. */
function placePonds(ctx, rnd, h, spans, spawnX) {
  const ponds = ctx.ponds;
  for (const s of spans) {
    const key = BIOME_KEYS.indexOf(s.key), spec = POND_SPECS[key];
    if (!spec) continue;
    const tries = Math.round((s.x1 - s.x0) / spec.every);
    for (let t = 0; t < tries * 4 && ponds.filter(p => p.biome === s.key).length < tries; t++) {
      const hw = rnd.int(spec.hw[0], spec.hw[1]), depth = rnd.int(spec.depth[0], spec.depth[1]);
      const lo = s.x0 + POND_MARGIN + hw + POND_RIM + POND_FLAT_FADE, hi = s.x1 - POND_MARGIN - hw - POND_RIM - POND_FLAT_FADE;
      if (hi <= lo) continue;
      const cx = rnd.int(lo, hi);
      if (Math.abs(cx - spawnX) < SPAWN_POND_CLEAR + hw) continue;
      if (ponds.some(p => Math.abs(p.cx - cx) < p.hw + hw + POND_RIM * 2 + POND_FLAT_FADE * 2)) continue;
      let sum = 0, n = 0;
      for (let x = cx - hw - POND_RIM; x <= cx + hw + POND_RIM; x++) { sum += h[x]; n++; }
      const yR = Math.round(sum / n);
      flatten(h, cx - hw - POND_RIM, cx + hw + POND_RIM, yR, POND_FLAT_FADE);
      ponds.push({cx, hw, yR, depth, biome: s.key});
    }
  }
}

/** Command. Stage entry point. */
export function runTerrain(ctx) {
  const {W, ground, vscale, layers} = ctx;
  const rnd = ctx.rngFor("terrain");
  const spans = layoutBiomes(W, rnd);
  ctx.meta.surfaceBiomes = spans;
  fillBiomeMap(ctx, spans);
  const meadow = spans[1];
  ctx.spawnX = Math.round((meadow.x0 + meadow.x1) / 2) + rnd.int(-30, 30);
  ctx.progress(0.1);

  const n1 = ctx.noiseFor("terrain", "hills"), n2 = ctx.noiseFor("terrain", "bumps"), n3 = ctx.noiseFor("terrain", "fine"), n4 = ctx.noiseFor("terrain", "dunes");
  const {amp, off, ridge} = blendCharacter(spans, W);
  const h = new Float64Array(W);
  for (let x = 0; x < W; x++) {
    const spawnDamp = 1 - 0.7 * (1 - smoothstep(SPAWN_FLAT_HALF, SPAWN_FLAT_HALF * 4, Math.abs(x - ctx.spawnX)));
    const hills = (HILL_AMP * n1(x / HILL_WAVE, 0.5) + BUMP_AMP * n2(x / BUMP_WAVE, 4.5)) * amp[x] * spawnDamp;
    const dunes = DUNE_AMP * ridge[x] * ((1 - Math.abs(n4(x / DUNE_WAVE, 9.5))) - 0.5);
    h[x] = layers.surface + off[x] * vscale - (hills + dunes) * vscale + FINE_AMP * n3(x / FINE_WAVE, 2.5);
  }
  ctx.progress(0.4);
  addRelief(ctx, rnd, h, spans, ctx.spawnX);
  flatten(h, ctx.spawnX - SPAWN_FLAT_HALF / 2, ctx.spawnX + SPAWN_FLAT_HALF / 2, h[ctx.spawnX], SPAWN_FLAT_HALF);
  ctx.ocean = shapeShores(ctx, h, spans);
  ctx.progress(0.7);
  placePonds(ctx, rnd, h, spans, ctx.spawnX);
  limitSlopes(h);
  for (const p of ctx.ponds) {  // ponds after the limiter: rims are already flat, the limiter does not move them by more than rounding
    for (let x = p.cx - p.hw - POND_RIM; x <= p.cx + p.hw + POND_RIM; x++) {
      const d = Math.abs(x - p.cx);
      h[x] = d > p.hw ? p.yR : p.yR + 1 + Math.round(p.depth * (1 - (d / p.hw) * (d / p.hw)));
    }
  }
  for (let x = 0; x < W; x++) ground[x] = clamp(Math.round(h[x]), layers.sky1 + 10, layers.cavern - 40);
  ctx.meta.surface = Array.from(ground);  // provisional; the polish stage recomputes it from the finished tiles
  ctx.progress(1);
}
