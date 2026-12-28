/**
 * Ores, crystals, fluids and glass. Translucent materials (crystal, ice, water, glass, glimmer plank) each use ONE alpha
 * value, plus a solid 1 px frame where the guide asks for it, so they never fade out across a tile.
 */
import {N, OCT_CALM, OCT_SOFT, cells, fbm, mix, rankLevels, ri, shade, tones, wrap} from "./core.js";
import {baseColor} from "./palette.js";
import {rock} from "./ground.js";

const ORE_MIN_GAP = 5.5; // blobs of ore stay this far apart (px) so they read as separate veins
const ORE_PLACE_TRIES = 200; // placement is random; a tile that cannot fit another blob simply has fewer
const WATER_AMP = 0.45; // water and ice are calm: a smaller tone range than other fills (families.js: soft)
const ICE_AMP = 0.42;
const WATER_ALPHA = 176;
const ICE_ALPHA = 184;
const CRYSTAL_ALPHA = 214;
const GLASS_ALPHA = 64;
const TINTED_GLASS_ALPHA = 104;
const GLIMMER_ALPHA = 196;
const FRAME_ALPHA = 255;
const FOUR = [-0.55, 0, 0.42, 0.8];
const ORE_BASE_STD = 5; // the rock around an ore is calm; the inclusions carry the contrast (families.js: ore)

/**
 * Command. Ore: stone with blobs of ore colour, lit top-left, shaded bottom-right.
 *
 * @param {object} o - blobs (count), size (blob radius in px), halo (tint the stone around, for glowing ores), flecks ([metal, smooth] of the ore
 *   texels, see Pixmap.material: [1, 0.7] for metal flecks that glint, [0, 0.9] for gem flecks; the rock around them stays matt; null = all matt)
 */
export function ore(t, c, r, {blobs = 4, size = 1.7, halo = 0, flecks = null} = {}) {
  rock(t, baseColor("stone"), r, ORE_BASE_STD);
  const sh = tones(c, FOUR), inBlob = new Set(), key = (x, y) => wrap(y) * N + wrap(x), seeds = [];
  const torusDistance = (a, b) => Math.hypot(Math.min(Math.abs(a[0] - b[0]), N - Math.abs(a[0] - b[0])), Math.min(Math.abs(a[1] - b[1]), N - Math.abs(a[1] - b[1])));
  for (let tries = 0; seeds.length < blobs && tries < ORE_PLACE_TRIES; tries++) {
    const at = [ri(r, N), ri(r, N)];
    if (seeds.every(s => torusDistance(s, at) > ORE_MIN_GAP)) seeds.push(at);
  }
  for (const [sx, sy] of seeds) {
    const rad = size + (r() - 0.5) * 0.6;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (Math.hypot(dx, dy) < rad + (r() - 0.5) * 1.1) inBlob.add(key(sx + dx, sy + dy));
  }
  if (halo) for (const k of [...inBlob]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = (k % N) + dx, y = Math.floor(k / N) + dy;
    if (!inBlob.has(key(x, y))) t.set(x, y, mix(t.get(x, y), c, halo));
  }
  for (const k of inBlob) {
    const x = k % N, y = Math.floor(k / N), up = !inBlob.has(key(x, y - 1)) || !inBlob.has(key(x - 1, y)), down = !inBlob.has(key(x, y + 1)) || !inBlob.has(key(x + 1, y));
    t.set(x, y, up && !down ? sh[2] : down && !up ? sh[0] : sh[1]);
    if (flecks) t.material(x, y, flecks[0], flecks[1]);
  }
  for (const [sx, sy] of seeds) if (inBlob.has(key(sx, sy))) t.set(sx, sy, sh[3]);
}

/** Command. Crystal block: translucent facets with lit edges and a bright core, one alpha everywhere. */
export function crystal(t, c, r) {
  const cl = cells(r, 3), sh = tones(c, [-0.5, -0.15, 0.2, 0.55, 0.95]), tone = Array.from({length: 9}, () => 1 + ri(r, 2));
  t.each((x, y) => {
    const i = y * N + x, id = cl.id[i], core = Math.hypot(x - 7.5, y - 7.5);
    const lit = cl.id[wrap(y - 1) * N + wrap(x - 1)] !== id ? 1 : 0;
    if (core < 3.2) return [...sh[4], CRYSTAL_ALPHA];
    if (cl.d2[i] - cl.d1[i] < 1) return [...sh[3], CRYSTAL_ALPHA];
    return [...sh[tone[id] + lit], CRYSTAL_ALPHA];
  });
}

/** Command. One faceted shard: left half light, right half dark, a lit spine. */
function shard(t, cx, base, w, h, sh) {
  for (let k = 0; k < h; k++) {
    const hw = w / 2 * (1 - (k / h) ** 1.4);
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw - 0.01); x++) t.set(x, base - k, x < cx ? sh[2] : x === Math.round(cx) ? sh[3] : sh[0]);
  }
  t.set(cx, base - h, sh[3]);
}

/** Command. Crystal spike cluster standing on the bottom edge (cutout). */
export function spike(t, c, r) {
  const sh = tones(c, FOUR);
  shard(t, 3, 15, 5, 7 + ri(r, 2), sh); shard(t, 12, 15, 5, 9 + ri(r, 2), sh); shard(t, 7, 15, 8, 13, sh);
}

/** Command. Water: soft ripple bands under one constant alpha. */
export function water(t, c, r) {
  const lv = rankLevels(fbm(r, [[2, 2, 1], [4, 4, 0.6]]), [0.22, 0.56, 0.22]), sh = tones(c, [-0.45, 0, 0.45], WATER_AMP);
  t.each((x, y) => [...sh[lv[y * N + x]], WATER_ALPHA]);
}

/** Command. Lava: orange flow with a dull red crust and a few bright pockets; no black, no white. */
export function lava(t, c, r) {
  const lv = rankLevels(fbm(r, OCT_CALM), [0.14, 0.4, 0.34, 0.12]);
  const stops = [[168, 66, 34], [222, 98, 34], c, [250, 176, 80]];
  t.each((x, y) => stops[lv[y * N + x]]);
}

/** Command. Ice: pale blue, one constant alpha, thin lighter cracks. */
export function ice(t, c, r) {
  const cl = cells(r, 3), f = fbm(r, OCT_SOFT), lv = rankLevels(f, [0.2, 0.6, 0.2]), sh = tones(c, [-0.45, 0, 0.4], ICE_AMP);
  t.each((x, y) => {
    const i = y * N + x, crack = cl.d2[i] - cl.d1[i] < 0.75 && f[i] > 0.35;
    return [...(crack ? shade(c, 0.45) : sh[lv[i]]), ICE_ALPHA];
  });
}

/**
 * Command. Glass: a clear pane (one low alpha) in a solid 1 px frame, lit top and left, with one diagonal glint.
 * Tinted glass is the same with a stronger fill.
 */
export function glass(t, c, r, fill = GLASS_ALPHA) {
  const sh = tones(c, [-0.45, 0, 0.5, 0.9]);
  t.each((x, y) => {
    if (x === 0 || y === 0) return [...sh[2], FRAME_ALPHA];
    if (x === N - 1 || y === N - 1) return [...sh[0], FRAME_ALPHA];
    return [...c, fill];
  });
  for (const [x, y] of [[4, 9], [5, 8], [6, 7]]) t.set(x, y, sh[3], FRAME_ALPHA * 0.8);
}
export const tintedGlass = (t, c, r) => glass(t, c, r, TINTED_GLASS_ALPHA);

/** Command. Glimmer plank: translucent glowing crystal board with lighter edges, one alpha. */
export function glimmerPlank(t, c, r) {
  const sh = tones(c, [-0.35, 0, 0.5, 0.9]), f = rankLevels(fbm(r, OCT_SOFT), [0.3, 0.5, 0.2]);
  t.each((x, y) => {
    const edge = (y & 3) === 3, rim = x === 0 || x === N - 1;
    return [...(edge ? sh[3] : rim ? sh[2] : sh[f[y * N + x]]), GLIMMER_ALPHA];
  });
}

