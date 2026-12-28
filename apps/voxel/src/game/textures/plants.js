/**
 * Cutout plants: grass, ferns, flowers, mushrooms, vines. Every pixel is fully solid or fully clear (no fringe), no outline
 * in a darker colour, stems at least one pixel and mostly two wide, and every green comes from the same plant ramp.
 */
import {N, clamp, noise, ri, shade, tones} from "./core.js";
import {baseColor} from "./palette.js";
import {leaves} from "./wood.js";

const LEAF5 = [-0.55, -0.25, 0.1, 0.4, 0.7];
const CLEAR = 0;

/** Query. The shared stem and leaf greens of every plant. */
const stem = () => tones(baseColor("tallgrass"), LEAF5);

/** Command. A stalk from (x0, 15) bending to (x1, top). */
function stalk(t, x0, x1, top, sh = stem()) {
  for (let y = 15; y >= top; y--) { const u = (15 - y) / Math.max(1, 15 - top); t.set(Math.round(x0 + (x1 - x0) * u * u), y, y % 3 ? sh[1] : sh[0]); }
}

/** Command. A small leaf: three pixels leaning dir (1 right, -1 left), tip lit. */
function smallLeaf(t, x, y, dir, sh = stem()) { t.set(x, y, sh[0]); t.set(x + dir, y - 1, sh[1]); t.set(x + 2 * dir, y - 1, sh[3]); t.set(x + 2 * dir, y - 2, sh[3]); }

/** Command. Tall grass: a tuft of tapering blades, two pixels wide at the root. */
export function tallgrass(t, c, r) {
  const sh = tones(c, LEAF5);
  for (let i = 0; i < 7; i++) {
    const x0 = 1.5 + i * 2 + (r() - 0.5), h = 7 + ri(r, 8), lean = (r() - 0.5) * 0.8;
    for (let k = 0; k < h; k++) {
      const u = k / h, x = x0 + lean * k + lean * u * u * 3;
      t.set(x, 15 - k, sh[u < 0.3 ? 1 : u < 0.7 ? 2 : 3]);
      if (k < h * 0.45) t.set(x + 1, 15 - k, sh[0]);
    }
  }
}

/** Command. Fern: arched fronds with paired leaflets. */
export function fern(t, c, r) {
  const sh = tones(c, LEAF5);
  [-62, -34, -8, 16, 42, 66].forEach((deg, i) => {
    const a = deg * Math.PI / 180, len = 9 + (i % 3) * 2 + ri(r, 2), steps = len * 2;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, d = u * len, bend = Math.sin(a) * u * u * 2.5;
      const x = 7.5 + Math.sin(a) * d + bend, y = 15 - Math.cos(a) * d * 0.9 + u * u * 1.2;
      t.set(x, y, sh[u < 0.3 ? 0 : 1 + (s % 2)]);
      if (s % 3 === 1 && u > 0.2 && u < 0.92) { const w = Math.round((1 - u) * 2) + 1; t.set(x - w, y + 1, sh[2]); t.set(x + w, y + 1, sh[3]); }
    }
  });
}

/** Command. Reeds: three jointed stalks with long leaves and a brown seed head on the tall one. */
export function reed(t, c, r) {
  const sh = tones(c, LEAF5), brown = tones([128, 90, 58], [-0.5, 0, 0.5]);
  [[5, 14], [8, 16], [11, 13]].forEach(([x, h], i) => {
    for (let k = 0; k < h; k++) { t.set(x, 15 - k, k % 5 === 4 ? sh[0] : sh[2]); t.set(x + 1, 15 - k, sh[1]); }
    for (const k of [5, 9]) if (k < h - 1) { const d = i % 2 ? -1 : 1; t.line(x, 15 - k, x + 3 * d, 15 - k - 3, sh[3]); t.set(x + 3 * d, 15 - k - 3, sh[4]); }
  });
  t.rect(8, 1, 2, 5, brown[1]); t.rect(8, 1, 1, 5, brown[2]); t.set(8, 0, brown[0]);
}

/** Command. Dry brush: bare forked twigs. */
export function dryBrush(t, c, r) {
  const sh = tones(c, LEAF5);
  const twig = (x0, y0, x1, y1) => { t.line(x0, y0, x1, y1, sh[2]); t.set(x1, y1, sh[4]); };
  for (let k = 0; k < 6; k++) { t.set(7, 15 - k, sh[1]); t.set(8, 15 - k, sh[0]); }
  twig(7, 10, 3, 5); twig(8, 11, 12, 6); twig(7, 8, 6, 2); twig(8, 7, 10, 2); twig(3, 5, 1, 4); twig(12, 6, 14, 5); twig(5, 4, 3, 2); twig(11, 4, 13, 2);
  twig(7, 14, 4, 12); twig(8, 13, 11, 12);
}

/** Command. One flower on a stem; kind picks the species. */
export function flower(t, c, r, kind) {
  const sh = tones(c, LEAF5), g = stem();
  if (kind === "sunpoppy") {
    stalk(t, 7, 8, 6); smallLeaf(t, 7, 13, -1); smallLeaf(t, 8, 11, 1);
    t.ellipse(8, 5, 4.5, 3.6, (nd, dx, dy) => nd > 0.66 ? sh[1] : dy < -0.5 ? sh[3] : sh[2]);
    t.ellipse(8, 5, 1.7, 1.4, (nd) => nd > 0.5 ? [150, 94, 54] : [104, 66, 42]);
    for (const [x, y] of [[3, 3], [12, 3], [4, 7], [11, 7]]) t.set(x, y, sh[1]);
  } else if (kind === "bluebell") {
    stalk(t, 6, 10, 4); smallLeaf(t, 6, 13, -1); smallLeaf(t, 7, 11, 1);
    [[8, 5], [10, 4], [11, 8]].forEach(([x, y], i) => {
      const y0 = y + (i === 1 ? 1 : 0);
      t.set(x, y0, sh[1]); t.rect(x - 1, y0 + 1, 3, 2, sh[2]); t.rect(x - 2, y0 + 3, 5, 1, sh[3]); t.set(x - 1, y0 + 1, sh[3]); t.set(x + 1, y0 + 2, sh[1]);
    });
  } else if (kind === "pinkwhorl") {
    stalk(t, 8, 8, 4); smallLeaf(t, 8, 13, -1); smallLeaf(t, 8, 11, 1);
    [[6, 9], [10, 7], [6, 5], [10, 3], [7, 1]].forEach(([x, y], i) => {
      t.set(x, y, sh[3]); t.set(x + 1, y, sh[2]); t.set(x, y - 1, sh[4]); t.set(x - 1, y, sh[3]); t.set(x, y + 1, sh[1]);
      if (i < 4) { t.set(x + 1, y - 1, sh[3]); t.set(x - 1, y + 1, sh[2]); t.set(x + 1, y + 1, sh[1]); t.set(x - 1, y - 1, sh[4]); }
      t.set(x, y, [246, 216, 130]);
    });
  } else if (kind === "frostbloom") {
    const fg = tones([128, 164, 150], LEAF5);
    stalk(t, 8, 8, 7, fg); smallLeaf(t, 8, 13, -1, fg); smallLeaf(t, 8, 11, 1, fg);
    for (const [dx, dy] of [[0, -5], [4, -3], [4, 3], [0, 5], [-4, 3], [-4, -3]]) { t.line(8, 6, 8 + dx, 6 + dy * 0.8, sh[3]); t.set(8 + dx, 6 + Math.round(dy * 0.8), [238, 246, 250]); }
    t.ellipse(8, 6, 1.6, 1.6, () => [248, 232, 186]);
  } else if (kind === "emberlily") {
    const lg = tones([100, 144, 70], LEAF5);
    stalk(t, 7, 8, 7, lg); smallLeaf(t, 7, 14, -1, lg); smallLeaf(t, 8, 12, 1, lg);
    for (const [x1, y1] of [[2, 2], [14, 2], [8, 0]]) { t.line(8, 7, x1, y1, sh[3]); t.line(8, 6, x1, y1 + 1, sh[2]); t.set(x1, y1, sh[4]); }
    for (const x of [6, 8, 10]) t.line(8, 6, x, 3, sh[1]);
    for (const x of [5, 8, 11]) t.set(x, 2, [244, 204, 100]);
    t.set(8, 6, [248, 218, 120]);
  } else throw new Error(`flower kind ${kind}`);
}

/** Command. Mushroom: dome cap, cream stem, spots; the glowing variant has pale teal spots. */
export function mushroom(t, c, r, spot, stemColor = [232, 222, 200]) {
  const cap = tones(c, LEAF5), st = tones(stemColor, [-0.5, 0, 0.4]);
  t.rect(6, 9, 4, 7, st[1]); t.rect(6, 9, 1, 7, st[2]); t.rect(9, 9, 1, 7, st[0]);
  t.ellipse(7.5, 9, 6.6, 6.4, (nd, dx, dy) => dy > 0.3 ? null : nd > 0.7 ? cap[1] : dx < -1.5 && dy < -1 ? cap[4] : dy < -2.5 ? cap[3] : dx > 2 ? cap[2] : cap[3]);
  for (let x = 2; x < 14; x++) t.set(x, 9, x % 2 ? cap[0] : cap[1]);
  [[5, 5, 1], [9, 4, 1], [11, 7, 1], [7, 7, 0.6]].forEach(([x, y, s]) => { t.rect(x, y, s > 0.8 ? 2 : 1, s > 0.8 ? 2 : 1, spot); });
}

/** Command. Berry bush: leafy dome with red berries (cutout). */
export function berryBush(t, c, r) {
  leaves(t, c, r, {picks: 0});
  const f = noise(r, 4);
  t.each((x, y) => {
    const dx = (x - 7.5) / 7.6, dy = (y - 9) / 6.8, keep = dx * dx + dy * dy < 1 + (f[y * N + x] - 0.5) * 0.5 && y > 1;
    return keep ? null : [0, 0, 0, CLEAR];
  });
  for (const [x, y] of [[3, 9], [8, 5], [11, 10], [6, 12], [13, 7], [9, 14]]) { t.rect(x, y, 2, 2, [190, 66, 68]); t.set(x, y, [232, 146, 132]); t.set(x + 1, y + 1, [138, 46, 62]); }
}

/** Command. Bog bulb: low lily pads with soft glowing bulbs. */
export function bogbulb(t, c, r) {
  const pad = tones([84, 130, 90], [-0.5, 0, 0.4]), glow = tones(c, LEAF5);
  for (const [x, y, rx] of [[4.5, 14, 4.4], [11.5, 13.5, 4.6]]) t.ellipse(x, y, rx, 1.7, (nd, dx) => nd > 0.7 ? pad[0] : dx < 0 ? pad[2] : pad[1]);
  for (const [x, y] of [[5, 10], [11, 9]]) {
    t.line(x, y + 1, x + (x > 8 ? 0 : 1), 14, pad[1]);
    t.ellipse(x, y, 3, 3, (nd, dx, dy) => nd > 0.7 ? glow[1] : nd < 0.2 ? [240, 252, 232] : dx < 0 && dy < 0 ? glow[4] : glow[3]);
  }
}

/** Command. Seedling: stalk with a pair of leaves; `big` is the taller sprout. */
export function sprout(t, c, r, big) {
  const sh = tones(c, LEAF5), top = big ? 3 : 8;
  stalk(t, 8, 8, top, sh);
  const leafAt = (x, y, side) => t.ellipse(x, y, 3, 1.7, (nd, dx) => nd > 0.6 ? sh[1] : (dx * side) > 0 ? sh[4] : sh[3]);
  leafAt(5.5, top + 2, -1); leafAt(10.5, top + 1, 1);
  if (big) { leafAt(5.5, top + 6, -1); leafAt(10.5, top + 7, 1); t.rect(7, top - 1, 2, 2, sh[4]); }
}

/** Command. Hanging glow vine: strands from the top edge ending in soft glowing bulbs (cutout). */
export function dangler(t, c, r) {
  const sh = tones(c, LEAF5), cord = tones([78, 128, 88], [-0.3, 0.2]);
  [[3, 10], [7, 15], [11, 8], [14, 12]].forEach(([x, len], i) => {
    for (let y = 0; y < len - 2; y++) t.set(x + (y > 5 && i % 2 ? 1 : 0), y, cord[y % 4 ? 0 : 1]);
    const bx = x + (len - 3 > 5 && i % 2 ? 1 : 0);
    t.ellipse(bx + 0.5, len - 2, 2.2, 2.4, (nd) => nd > 0.65 ? sh[2] : nd < 0.12 ? shade(c, 1.1) : sh[4]);
  });
}

/** Command. Hanging ivy: leafy strands from the top edge (cutout). */
export function hangvine(t, c, r) {
  const sh = tones(c, LEAF5);
  [[2, 11], [6, 15], [10, 9], [13, 13]].forEach(([x, len], i) => {
    for (let y = 0; y < len; y++) {
      const lx = x + (y % 6 > 2 ? 1 : 0);
      t.set(lx, y, sh[0]);
      if (y % 4 === 2) { const d = (y / 4 + i) % 2 ? 1 : -1; t.set(lx + d, y, sh[2]); t.set(lx + 2 * d, y + 1, sh[3]); t.set(lx + d, y + 1, sh[1]); t.set(lx + 2 * d, y, sh[4]); }
    }
  });
}

/** Command. Spider web: spokes and two rings (cutout), pale grey. */
export function web(t, c) {
  const sh = tones(c, [-0.35, 0, 0.3]), spokeEnds = [[0, 0], [7, 0], [15, 0], [0, 7], [15, 7], [0, 15], [7, 15], [15, 15], [8, 0], [8, 15], [0, 8], [15, 8]];
  for (const [x, y] of spokeEnds) t.line(7.5, 7.5, x, y, sh[1]);
  for (const rad of [3, 6]) {
    const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([dx, dy]) => [7.5 + dx * rad * (dx && dy ? 0.85 : 1) + (dx > 0 ? 0.5 : 0), 7.5 + dy * rad * (dx && dy ? 0.85 : 1) + (dy > 0 ? 0.5 : 0)]);
    ring.forEach((p, i) => t.line(p[0], p[1], ring[(i + 1) % 8][0], ring[(i + 1) % 8][1], sh[rad === 3 ? 2 : 1]));
  }
  t.set(7, 7, sh[2]); t.set(8, 8, sh[2]);
}

/** Command. Spikepost side: green ribs with pale spines. */
export function spikepostSide(t, c, r) {
  const sh = tones(c, LEAF5), g = noise(r, 8), spine = [232, 224, 184];
  t.each((x, y) => sh[clamp([3, 2, 1, 0][x & 3] - (g[y * N + x] > 0.85 ? 1 : 0), 0, 4)]);
  for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) { const yy = y + ((x >> 2) & 1) * 2; t.set(x, yy, spine); t.set(x + 1, yy, shade(spine, -0.5)); }
}

/** Command. Spikepost top: green disc with a ring of spines. */
export function spikepostTop(t, c, r) {
  const sh = tones(c, LEAF5);
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5), ang = Math.atan2(y - 7.5, x - 7.5);
    if (d > 7.8) return sh[0];
    if (d > 6 && Math.round(ang / (Math.PI / 4)) * (Math.PI / 4) - ang < 0.2) return [232, 224, 184];
    return sh[d < 2 ? 4 : d < 4.5 ? 3 : 2];
  });
}

