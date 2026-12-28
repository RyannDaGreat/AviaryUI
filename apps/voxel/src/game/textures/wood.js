/**
 * Wood, leaves, mushroom blocks, and the roofing and wool blocks that share their warm, soft look.
 * All woods share one brown range (a species only moves the base colour); all leaves share one green range.
 */
import {
  BANDS_BARK, N, OCT_FINE, OCT_SOFT, STD_BARK, cells, clamp, emboss, fbm, grain, nudge, pick, rankLevels, ri, shade, surface, tones, wrap,
} from "./core.js";

const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
const WOOL_AMP = 0.55; // woolly lumps are soft: half the tone range (families.js: wool)
const BOARD_AMP = 0.72; // boards, thatch and shingles take their contrast from seams and rows; a tone step this size keeps it moderate (families.js: planks)

/** Command. Planks: four boards with a dark seam between them, grain streaks, one butt joint and two nails per board. */
export function planks(t, c, r) {
  const sh = tones(c, FIVE, BOARD_AMP), grain = rankLevels(fbm(r, [[2, 16, 1], [4, 16, 0.4]]), [0.2, 0.6, 0.2]);
  const joint = Array.from({length: 4}, () => ri(r, N)), boardTone = Array.from({length: 4}, () => pick(r, [0, 0, 1, -1]));
  t.each((x, y) => {
    const b = y >> 2, row = y & 3, rel = wrap(x - joint[b]);
    if (row === 3) return sh[0];
    if (rel === 0) return sh[1];
    return sh[clamp(2 + grain[y * N + x] - 1 + boardTone[b] + (row === 0 ? 1 : 0), 1, 4)];
  });
  joint.forEach((j, b) => t.set(j + 2, b * 4 + 1, sh[0]));
}

/**
 * Command. Bark: vertical grain with grooves; style picks the species look (oak, pine, cloud is pale with dashes, bog is mossy).
 * Contrast comes from the grooves and the grain direction, not from noise: a medium std with energy at low and mid frequencies.
 *
 * @param {string} style - oak | pine | cloud | bog
 * @param {number[]} moss - green used by the bog style
 */
export function bark(t, c, r, style, moss) {
  const s = grain(t, r, c, {bands: BANDS_BARK, dir: 0.6, std: style === "cloud" ? STD_BARK - 3 : STD_BARK});
  const grooves = style === "cloud" ? 2 : style === "pine" ? 5 : 3;
  for (let i = 0; i < grooves; i++) {
    const x = ri(r, N), y = ri(r, N), len = 5 + ri(r, 5);
    for (let k = 0; k < len; k++) { t.set(x, y + k, s.sh[0]); t.set(x + 1, y + k, s.sh[4]); }
  }
  if (style === "cloud") {
    for (let i = 0; i < 6; i++) { const x = ri(r, N), y = ri(r, N), len = 2 + ri(r, 3); for (let k = 0; k < len; k++) t.set(x + k, y, s.sh[1]); }
    const kx = ri(r, 12), ky = ri(r, 12); t.rect(kx, ky, 2, 2, s.sh[0]);
  }
  if (style === "bog") {
    const m = tones(moss, [-0.6, -0.4, -0.1]);
    for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N), len = 3 + ri(r, 3); for (let k = 0; k < len; k++) t.set(x, y + k, m[k % 2 ? 1 : 0]); }
  }
}

const LEAF_TONES = [-0.55, -0.25, 0, 0.28, 0.5];

/** Command. Leaf canopy: clumps lit from the top left, holes only along the gaps between clumps (cutout). */
export function leaves(t, c, r, {style = "oak", picks = 6} = {}) {
  const sh = tones(c, LEAF_TONES), cl = cells(r, 4), f = rankLevels(fbm(r, OCT_FINE), [0.12, 0.2, 0.38, 0.2, 0.1]);
  const clumpTone = Array.from({length: 16}, () => pick(r, [-1, 0, 0, 1])), lv = Uint8Array.from(f, (v, i) => clamp(v + clumpTone[cl.id[i]], 1, 3));
  emboss(t, cl.id, sh, lv);
  if (style === "pine") {
    for (let i = 0; i < 16; i++) { const x = ri(r, N), y = ri(r, N), d = i % 2 ? 1 : -1; t.set(x, y, sh[3]); t.set(x + d, y + 1, sh[3]); t.set(x + 2 * d, y + 2, sh[1]); }
  }
  if (style === "bog") for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N); for (let k = 0; k < 4; k++) t.set(x, y + k, k % 2 ? sh[4] : sh[3]); }
  if (style === "ember") for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, sh[4]); t.set(x + 1, y, sh[4]); t.set(x, y + 1, sh[3]); }
  if (style === "blossom") for (let i = 0; i < 8; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, [244, 224, 234]); t.set(x + 1, y, [236, 200, 218]); t.set(x, y + 1, [236, 200, 218]); }
  const gap = [];
  for (let i = 0; i < 256; i++) if (cl.d2[i] - cl.d1[i] < 0.8) gap.push(i);
  const holes = [];
  for (const i of gap.sort(() => r() - 0.5)) {
    if (holes.length >= picks) break;
    const x = i % N, y = Math.floor(i / N);
    if (holes.every(([hx, hy]) => Math.min(Math.abs(hx - x), N - Math.abs(hx - x)) + Math.min(Math.abs(hy - y), N - Math.abs(hy - y)) > 4)) holes.push([x, y]);
  }
  for (const [x, y] of holes) {
    t.set(x, y, sh[0], 0);
    const dx = r() < 0.5 ? 1 : 0, nx = x + dx, ny = y + 1 - dx;
    if (cl.d2[wrap(ny) * N + wrap(nx)] - cl.d1[wrap(ny) * N + wrap(nx)] < 1.2) t.set(nx, ny, sh[0], 0);
  }
}

/** Command. Mushroom cap block: dome texture with round pale spots. */
export function capBlock(t, c, r, glowing) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.9});
  const spot = glowing ? [226, 248, 240] : [240, 226, 208];
  [[3, 3, 1.8], [11, 5, 2.2], [6, 11, 2.1], [14, 13, 1.7]].forEach(([x, y, rad]) => t.ellipse(x, y, rad, rad, (nd, dx, dy) => nd > 0.6 || dy > 0.5 ? shade(spot, -0.3) : spot));
}

/** Command. Mushroom stem side: cream vertical fibres. */
export function stemSide(t, c, r) {
  const s = surface(t, r, c, {oct: [[8, 2, 1], [8, 4, 0.5]], amp: 0.8});
  nudge(t, r, s, 6, -1);
}

/** Command. Thatch: rows of golden straw with ragged shadow lines. */
export function thatch(t, c, r) {
  const sh = tones(c, FIVE, BOARD_AMP), f = rankLevels(fbm(r, [[2, 16, 1], [4, 16, 0.5]]), [0.2, 0.6, 0.2]);
  t.each((x, y) => {
    const row = y & 3, i = y * N + x;
    if (row === 3) return sh[(x * 7 + y) % 3 === 0 ? 1 : 0];
    return sh[clamp(2 + f[i] - 1 + (row === 0 ? 1 : 0), 1, 4)];
  });
}

/** Command. Roof shingles: scalloped rows, each row offset half a shingle. */
export function shingle(t, c, r) {
  const sh = tones(c, FIVE, BOARD_AMP), tone = Array.from({length: 16}, () => pick(r, [-1, 0, 0, 1]));
  t.each((x, y) => {
    const row = y >> 2, v = y & 3, u = wrap(x - (row & 1) * 2) & 3, id = row * 4 + (wrap(x - (row & 1) * 2) >> 2);
    if (v === 3) return u === 0 || u === 3 ? sh[0] : sh[1];
    return sh[clamp(2 + tone[id] + (v === 0 ? 1 : 0), 1, 4)];
  });
}

/** Command. Fluff: woolly lumps, each lit on its top-left edge. */
export function fluff(t, c, r) {
  const cl = cells(r, 3), sh = tones(c, [-0.5, -0.15, 0.2, 0.5], WOOL_AMP), tone = Array.from({length: 9}, () => 1 + ri(r, 2));
  emboss(t, cl.id, sh, Uint8Array.from(cl.id, id => tone[id]));
}

/** Command. Plaster: flat and hard, a fine grit and a few trowel strokes. */
export function plaster(t, c, r) {
  const s = grain(t, r, c, {std: 4.5});
  for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); for (let k = 0; k < 5; k++) t.set(x + k, y + (k > 2 ? 1 : 0), s.sh[4]); }
}

