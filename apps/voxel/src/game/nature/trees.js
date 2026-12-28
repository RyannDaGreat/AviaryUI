/**
 * Tree, shrub and mushroom shapes. A shape is a list of [dx, dy, dz, blockId, soft] cells relative to the trunk base (dy 0 is the first
 * block above the ground); soft = true means "only place into air or a plant" (leaves, fruit, small plants).
 *
 * Every kind is a species with real variation drawn from the random function: an age (sapling, young, mature, old giant), trunk
 * thickness, lean, branch layout, crown shape and size. `ctx` adds what the world knows about the spot:
 *   tint    0..1 patch value: picks the shade of spring leaves (lime, plain, deep), or which autumn colour a tree takes
 *   autumn  0..1 how far the grove has turned (above 0.5 oak, birch and maple turn red, amber and gold)
 *   open    true on open ground (plains): crowns grow wider and lower
 *   base    wood a stump or fallen log is made of: oak, pine, cloud, bog, redwood or snag
 * Used by the world generator and by sapling growth on the main thread.
 */
import {ID} from "../blocks.js";

/** Largest horizontal distance in blocks a cell of each kind may lie from its base (columns around ask for trees that reach in). Default for kinds not listed: DEFAULT_REACH. */
export const TREE_REACH = {oak: 10, maple: 10, willow: 8, acacia: 9, baobab: 8, palm: 8, cherry: 7, blossom: 7, redwood: 8, spruce: 6, pine: 6, cypress: 5, fallen: 12, bamboo: 3, boulder: 4, capred: 10, capglow: 10, capbrown: 10};
const DEFAULT_REACH = 6;
/** Pure function. Reach of a kind in blocks. @example treeReach("redwood") // 8 */
export const treeReach = kind => TREE_REACH[kind] ?? DEFAULT_REACH;

/** Age shares: sapling, young, mature, old. */
const AGE_SHARES = [0.1, 0.3, 0.45, 0.15];

/** Pure function. Age class 0..3 from a random function. @example ageClass(() => 0.05) // 0 (a sapling) */
export function ageClass(rnd) {
  let u = rnd();
  for (let a = 0; a < AGE_SHARES.length; a++) { u -= AGE_SHARES[a]; if (u < 0) return a; }
  return AGE_SHARES.length - 1;
}

const keyOf = (x, y, z) => ((x + 64) * 256 + (z + 64)) * 256 + (y + 8);

/** Builder of one tree: collects cells, remembers which cells are taken so leaves and fruit do not pile up. */
class Shape {
  constructor(rnd, ctx) { this.rnd = rnd; this.ctx = {tint: 0.5, autumn: 0, open: false, base: null, ...ctx}; this.cells = []; this.taken = new Set(); this.leafCells = []; }

  /** Near-pure. Integer in [a, b] from the random function. */
  int(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); }
  /** Near-pure. True with probability p. */
  chance(p) { return this.rnd() < p; }

  /** Command. Adds one cell; a soft cell never doubles a taken one. */
  put(x, y, z, id, soft = false) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    const k = keyOf(x, y, z);
    if (soft && this.taken.has(k)) return;
    this.taken.add(k);
    this.cells.push([x, y, z, id, soft]);
    if (soft && this.leafMode) this.leafCells.push([x, y, z]);
  }

  /** Command. A straight run of log cells from one point to another (thick 2 adds the +x, +z and +x+z neighbours). */
  line(x0, y0, z0, x1, y1, z1, id, thick = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 1);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n, z = z0 + (z1 - z0) * i / n;
      this.put(x, y, z, id);
      if (thick > 1) { this.put(x + 1, y, z, id); this.put(x, y, z + 1, id); this.put(x + 1, y, z + 1, id); }
    }
  }

  /** Command. A trunk of h logs from the base with a bend: x and z drift to (lx, lz) by the top along a curve of the given power. Returns the top cell [x, y, z]. */
  trunk(h, id, {lx = 0, lz = 0, thick = 1, power = 1.6} = {}) {
    let top = [0, 0, 0];
    for (let y = 0; y < h; y++) {
      const u = Math.pow(y / Math.max(1, h - 1), power), x = Math.round(lx * u), z = Math.round(lz * u);
      this.put(x, y, z, id);
      if (thick > 1) { this.put(x + 1, y, z, id); this.put(x, y, z + 1, id); this.put(x + 1, y, z + 1, id); }
      top = [x, y, z];
    }
    return top;
  }

  /** Command. An ellipsoid of leaves around a centre, with a ragged edge; `leaf` is a function giving a block id per cell. */
  blob(cx, cy, cz, rx, ry, rz, leaf, rag = 0.4) {
    this.leafMode = true;
    for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz++) {
      const d = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
      if (d + (this.rnd() - 0.5) * rag <= 1) this.put(cx + dx, cy + dy, cz + dz, leaf(), true);
    }
    this.leafMode = false;
  }

  /** Command. A flat disk of leaves of radius rad at height y (corners chipped when skipCorners). */
  disk(cx, y, cz, rad, leaf, skipCorners = true) {
    this.leafMode = true;
    for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
      if (dx * dx + dz * dz > rad * rad + 1) continue;
      if (skipCorners && rad >= 2 && Math.abs(dx) === rad && Math.abs(dz) === rad && this.rnd() < 0.6) continue;
      this.put(cx + dx, y, cz + dz, leaf(), true);
    }
    this.leafMode = false;
  }

  /** Command. A branch of logs from a point outward at an angle, rising `rise` blocks over `len`. Returns the tip. */
  branch(x, y, z, angle, len, rise, id) {
    const tx = x + Math.cos(angle) * len, tz = z + Math.sin(angle) * len, ty = y + rise;
    this.line(x, y, z, tx, ty, tz, id);
    return [Math.round(tx), Math.round(ty), Math.round(tz)];
  }

  /** Command. Hangs `id` under leaf cells that have nothing below them, each with probability p (acorns, cones, apples, coconuts, moss). */
  hang(id, p, length = 1) {
    for (const [x, y, z] of this.leafCells) {
      if (this.taken.has(keyOf(x, y - 1, z)) || !this.chance(p)) continue;
      for (let k = 1; k <= length; k++) this.put(x, y - k, z, id, true);
    }
  }

  /** Command. Picks one of `ids` by weight: the first id with the largest share, others as speckle. */
  mixed(main, speck, share = 0.12) { return () => (this.rnd() < share ? speck : main); }
}

/** Pure function. Oak leaf block for a tint 0..1 and autumn value: lime in spring colours, deep green, or the autumn set. @example oakLeaf(0.5, 0) === ID.oak_leaves */
export function oakLeaf(tint, autumn) {
  if (autumn > 0.5) return tint < 0.34 ? ID.leaves_amber : tint < 0.67 ? ID.ember_leaves : ID.leaves_gold;
  return tint < 0.28 ? ID.oak_leaves_lime : tint > 0.72 ? ID.oak_leaves_deep : ID.oak_leaves;
}
/** Pure function. Maple leaf block: red, amber or gold by tint. @example mapleLeaf(0.1) === ID.leaves_red */
export const mapleLeaf = tint => (tint < 0.34 ? ID.leaves_red : tint < 0.67 ? ID.leaves_amber : ID.leaves_gold);

/** Command. Leaf function of a shape for oak-family trees: the grove colour with a tenth of its neighbour colour, so no tree is one flat tone. */
function oakLeafFn(s) {
  const main = oakLeaf(s.ctx.tint, s.ctx.autumn), speck = oakLeaf(Math.min(1, s.ctx.tint + 0.3), s.ctx.autumn);
  return s.mixed(main, speck, s.ctx.autumn > 0.5 ? 0.3 : 0.1);
}

/** Command. Random lean of the crown in blocks at the top of a trunk of height h. */
const leanOf = (s, h, k = 0.25) => ({lx: Math.round((s.rnd() - 0.5) * 2 * h * k), lz: Math.round((s.rnd() - 0.5) * 2 * h * k)});

/* -------------------------------------------------------------------------------------------------------- broadleaf */

/** Command. A broadleaf crown tree: oak, maple, orchard share it; `size` scales height and crown. */
function broadleaf(s, {log = ID.oak_log, leaf, acorns = 0, apples = 0, big = 1}) {
  const a = ageClass(s.rnd), open = s.ctx.open ? 1.3 : 1;
  if (a === 0) { const h = s.int(2, 3); const top = s.trunk(h, log); s.blob(top[0], h, top[2], 1.7, 1.3, 1.7, leaf); }
  else if (a === 1) { const h = s.int(3, 5); const top = s.trunk(h, log, leanOf(s, h, 0.15)); s.blob(top[0], h, top[2], 2.4 * open, 2, 2.4 * open, leaf); }
  else if (a === 2) {
    const h = Math.round(s.int(5, 8) * big), top = s.trunk(h, log, leanOf(s, h)), cx = top[0], cz = top[2];
    s.blob(cx, h, cz, 3.2 * open, 2.6 / (open > 1 ? 1.25 : 1), 3.2 * open, leaf);
    for (let b = s.int(1, 3); b > 0; b--) { const tip = s.branch(cx, h - 2, cz, s.rnd() * 6.28, s.int(2, 3), 1, log); s.blob(tip[0], tip[1] + 1, tip[2], 2.2, 1.8, 2.2, leaf); }
  } else {
    const h = Math.round(s.int(9, 13) * big), thick = 2, top = s.trunk(h, log, {...leanOf(s, h, 0.12), thick}), cx = top[0], cz = top[2];
    s.blob(cx + 0.5, h, cz + 0.5, 4.4 * open, 3.2, 4.4 * open, leaf);
    const arms = s.int(3, 5);
    for (let b = 0; b < arms; b++) {
      const base = Math.round(h * (0.5 + 0.3 * s.rnd())), ang = (b / arms) * 6.28 + s.rnd(), bx = Math.round(top[0] * Math.pow(base / h, 1.6)), bz = Math.round(top[2] * Math.pow(base / h, 1.6));
      const tip = s.branch(bx, base, bz, ang, s.int(3, 5), s.int(1, 3), log);
      s.blob(tip[0], tip[1] + 1, tip[2], 3, 2.2, 3, leaf);
    }
  }
  if (acorns) s.hang(ID.fruit_acorn, acorns);
  if (apples) s.hang(ID.fruit_apple, apples);
}

/** Command. A short fruit tree: trunk 3 to 4, round crown, apples under the leaves. */
function orchardTree(s) {
  const h = s.int(3, 4), top = s.trunk(h, ID.oak_log, leanOf(s, h, 0.1)), leaf = s.mixed(ID.oak_leaves, ID.oak_leaves_lime, 0.15);
  s.blob(top[0], h, top[2], 2.6, 2, 2.6, leaf); s.hang(ID.fruit_apple, 0.22);
}

/** Command. Birch (cloudbark): slim, tall, small airy crown on the upper third; gold in autumn. */
function birch(s) {
  const a = ageClass(s.rnd), leafId = s.ctx.autumn > 0.5 ? ID.leaves_gold : ID.cloud_leaves, leaf = s.mixed(leafId, s.ctx.autumn > 0.5 ? ID.leaves_amber : ID.oak_leaves_lime, 0.12);
  const h = [s.int(3, 4), s.int(5, 7), s.int(7, 11), s.int(10, 14)][a], top = s.trunk(h, ID.cloud_log, leanOf(s, h, 0.12));
  const r = [1.4, 1.9, 2.3, 2.8][a], cx = top[0], cz = top[2];
  s.blob(cx, h - 1, cz, r, Math.max(1.6, h * 0.28), r, leaf);
  if (a >= 2) for (let b = s.int(1, 2); b > 0; b--) { const tip = s.branch(cx, h - 3, cz, s.rnd() * 6.28, 2, 1, ID.cloud_log); s.blob(tip[0], tip[1], tip[2], 1.5, 1.4, 1.5, leaf); }
}

/** Command. Cherry: a crooked trunk and a wide, flat blossom crown; pink or white by tint. */
function cherry(s) {
  const a = ageClass(s.rnd), leafId = s.ctx.tint > 0.6 ? ID.blossom_white_leaves : ID.blossom_leaves, leaf = s.mixed(leafId, leafId === ID.blossom_leaves ? ID.blossom_white_leaves : ID.blossom_leaves, 0.08);
  const h = [2, s.int(3, 4), s.int(4, 6), s.int(5, 7)][a];
  let x = 0, z = 0;
  for (let y = 0; y < h; y++) { s.put(x, y, z, ID.cherry_log); if (y >= 1 && y < h - 1 && y % 2 === 1) { x += s.int(-1, 1); z += s.int(-1, 1); } }
  const wide = [1.6, 2.6, 3.4, 4.2][a], blobs = a === 0 ? 1 : s.int(2, 3);
  for (let b = 0; b < blobs; b++) { const ang = s.rnd() * 6.28, off = b === 0 ? 0 : 2; s.blob(x + Math.cos(ang) * off, h + (b === 0 ? 0 : -1), z + Math.sin(ang) * off, wide, wide > 2 ? 1.7 : 1.3, wide, leaf); }
  if (a >= 2) { const tip = s.branch(x, h - 2, z, s.rnd() * 6.28, 3, 1, ID.cherry_log); s.blob(tip[0], tip[1] + 1, tip[2], 2.2, 1.4, 2.2, leaf); }
  if (a >= 1) s.hang(ID.fruit_cherry, 0.05);
}

/** Command. Willow: leaning trunk, a broad dome and long hanging strands; the strands touch water when the tree stands on the shore. */
function willow(s) {
  const a = ageClass(s.rnd), h = [3, s.int(4, 5), s.int(5, 7), s.int(6, 8)][a], thick = a === 3 ? 2 : 1, top = s.trunk(h, ID.willow_log, {...leanOf(s, h, 0.2), thick}), cx = top[0], cz = top[2];
  const leaf = s.mixed(ID.willow_leaves, ID.oak_leaves_lime, 0.08), rad = [1.8, 2.8, 3.6, 4.4][a];
  s.blob(cx, h, cz, rad, rad * 0.55 + 0.6, rad, leaf);
  if (a >= 2) for (let b = s.int(2, 3); b > 0; b--) { const tip = s.branch(cx, h - 1, cz, s.rnd() * 6.28, s.int(2, 3), 1, ID.willow_log); s.blob(tip[0], tip[1], tip[2], 2, 1.4, 2, leaf); }
  // strands from the rim of the crown, 2 to 6 long
  for (const [x, y, z] of s.leafCells.slice()) {
    if (s.taken.has(keyOf(x, y - 1, z)) || Math.hypot(x - cx, z - cz) < rad * 0.5 || !s.chance(0.55)) continue;
    for (let k = 1, len = s.int(2, 3 + a); k <= len; k++) s.put(x, y - k, z, ID.willow_strand, true);
  }
}

/** Command. Palm: curved trunk, a crown of drooping fronds, coconuts under the crown. */
function palm(s) {
  const a = ageClass(s.rnd), h = [3, s.int(4, 6), s.int(6, 9), s.int(8, 11)][a], dir = s.int(0, 3), sx = [1, -1, 0, 0][dir], sz = [0, 0, 1, -1][dir], bend = s.int(1, 3);
  let top = [0, 0, 0];
  for (let y = 0; y < h; y++) { const u = (y / h) ** 2; top = [Math.round(sx * bend * u), y, Math.round(sz * bend * u)]; s.put(top[0], top[1], top[2], ID.palm_log); }
  const [tx, , tz] = top, fr = [1, 2, 3, 4][a], leaf = () => ID.palm_leaves;
  s.leafMode = true;
  s.put(tx, h, tz, leaf(), true); s.put(tx, h + 1, tz, leaf(), true);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    for (let k = 1; k <= fr; k++) s.put(tx + dx * k, h + (k === fr && fr > 1 ? -1 : k > 2 ? 0 : 1) - (k > 3 ? 1 : 0), tz + dz * k, leaf(), true);
    if (fr > 2 && (dx === 0 || dz === 0)) s.put(tx + dx * (fr + 1), h - 2, tz + dz * (fr + 1), leaf(), true);
  }
  s.leafMode = false;
  if (a >= 2) s.put(tx, h - 1, tz, ID.fruit_coconut, true);
  s.hang(ID.fruit_coconut, 0.1);
}

/** Command. Acacia: a bent, sometimes forked trunk and a wide flat umbrella of layered disks. */
function acacia(s) {
  const a = ageClass(s.rnd), h = [3, s.int(4, 5), s.int(5, 8), s.int(7, 10)][a], lean = s.chance(0.5) ? 1 : -1, bendAt = s.int(2, 3), fork = a >= 2 && s.chance(0.4);
  for (let y = 0; y < h; y++) { s.put(y >= bendAt ? lean : 0, y, 0, ID.acacia_log); if (fork && y >= bendAt + 1) s.put(-lean * Math.min(y - bendAt, 3), y, 0, ID.acacia_log); }
  const leaf = s.mixed(ID.acacia_leaves, ID.cloud_leaves, 0.1), tops = fork ? [lean, -lean * Math.min(h - 1 - bendAt, 3)] : [lean], size = [1, 2, 3, 4][a];
  s.leafMode = true;
  for (const tx of tops) for (const [r, dy] of [[Math.max(1, size - 1), 0], [size + 1, 1], [size, 2]]) s.disk(tx, h - 1 + dy, 0, r, leaf);
  s.leafMode = false;
}

/** Command. Baobab: a fat bottle trunk, a ring of short arms and sparse crowns. */
function baobab(s) {
  const h = s.int(7, 10);
  for (let y = 0; y < h; y++) {
    const r = (y === 0 ? 3.1 : 2.5) - 0.7 * (y / h) + (y > 1 && y < h * 0.6 ? 0.3 : 0);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (dx * dx + dz * dz <= r * r) s.put(dx, y, dz, ID.baobab_log);
  }
  const leaf = s.mixed(ID.baobab_leaves, ID.acacia_leaves, 0.1);
  for (let b = 0, n = s.int(4, 6); b < n; b++) { const tip = s.branch(0, h - 1, 0, (b / n) * 6.28 + s.rnd() * 0.6, s.int(3, 4), s.int(1, 2), ID.baobab_log); s.blob(tip[0], tip[1] + 1, tip[2], 2.8, 1.5, 2.8, leaf, 0.7); }
  s.blob(0, h + 1, 0, 3.2, 1.6, 3.2, leaf, 0.7);
}

/** Command. Bog tree (cypress): flared base with knees, a tall narrow crown, moss hanging from the lower edge. */
function cypress(s) {
  const a = Math.max(1, ageClass(s.rnd)), h = [0, s.int(6, 9), s.int(8, 13), s.int(11, 16)][a], log = ID.cypress_log;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (Math.abs(dx) + Math.abs(dz) < 3) s.put(dx, 0, dz, log);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.put(dx, 1, dz, log);
  s.trunk(h, log, leanOf(s, h, 0.05));
  const leaf = s.mixed(ID.cypress_leaves, ID.bog_leaves, 0.12), crown = h - Math.round(h * 0.55);
  for (let y = h - crown; y <= h + 1; y++) { const u = (y - (h - crown)) / (crown + 1), rad = u < 0.25 ? 1.6 + u * 4 : 3.2 - (u - 0.25) * 3.4; s.blob(0, y, 0, Math.max(0.8, rad), 0.55, Math.max(0.8, rad), leaf, 0.25); }
  s.hang(ID.hangvine, 0.22, 2);
  for (let k = s.int(0, 3); k > 0; k--) { const ang = s.rnd() * 6.28, d = 2.4 + s.rnd(); s.put(Math.cos(ang) * d, 0, Math.sin(ang) * d, log, true); if (s.chance(0.5)) s.put(Math.cos(ang) * d, 1, Math.sin(ang) * d, log, true); }
}

/** Command. Old bog tree: a leaning trunk, a broad crown, hanging vines. */
function bogTree(s) {
  const h = s.int(4, 6), lean = s.chance(0.5) ? 1 : -1;
  for (let y = 0; y < h; y++) s.put(y > 2 ? lean : 0, y, 0, ID.bog_log);
  const leaf = s.mixed(ID.bog_leaves, ID.cypress_leaves, 0.1);
  s.disk(lean, h - 1, 0, 3, leaf); s.disk(lean, h, 0, 2, leaf); s.disk(lean, h + 1, 0, 1, leaf, false);
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [2, -2], [-2, 2]]) if (s.chance(0.7)) for (let i = 0, len = 1 + s.int(0, 2); i < len; i++) s.put(dx + lean, h - 2 - i, dz, i === len - 1 ? ID.hangvine : ID.bog_leaves, true);
}

/** Command. Dead snag: a bare weathered trunk, stub branches, often a broken top. */
function snag(s) {
  const a = Math.max(1, ageClass(s.rnd)), h = [0, s.int(3, 5), s.int(5, 8), s.int(7, 11)][a], top = s.trunk(h, ID.snag_log, {...leanOf(s, h, 0.12), thick: a === 3 ? 2 : 1});
  for (let b = s.int(1, 3); b > 0; b--) s.branch(Math.round(top[0] * 0.5), s.int(2, h - 1), Math.round(top[2] * 0.5), s.rnd() * 6.28, s.int(1, 3), s.int(0, 2), ID.snag_log);
  if (s.chance(0.5)) s.put(top[0], h, top[2], ID.snag_log);
}

/** Command. Stump: one or two logs with a mushroom on top; the wood follows `ctx.base`. */
function stump(s) {
  const wood = {oak: ID.oak_log, pine: ID.pine_log, cloud: ID.cloud_log, bog: ID.bog_log, redwood: ID.redwood_log, snag: ID.snag_log}[s.ctx.base ?? "oak"], h = s.int(1, 2), thick = s.ctx.base === "redwood" ? 2 : 1;
  for (let y = 0; y < h; y++) { s.put(0, y, 0, wood); if (thick > 1) { s.put(1, y, 0, wood); s.put(0, y, 1, wood); s.put(1, y, 1, wood); } }
  if (s.chance(0.5)) s.put(0, h, 0, s.chance(0.5) ? ID.mushroom_brown : ID.toadcap, true);
  if (s.chance(0.3)) s.put(thick > 1 ? 2 : 1, 0, 0, ID.moss_patch, true);
}

/** Command. Fallen log lying along x or z, sometimes with its broken stump at one end and mushrooms on top. */
function fallen(s) {
  const base = s.ctx.base ?? "oak", axis = s.chance(0.5) ? "x" : "z", len = base === "redwood" ? s.int(8, 11) : s.int(3, 7), id = ID[`fallen_${base}_${axis}`];
  for (let i = 0; i < len; i++) {
    const x = axis === "x" ? i : 0, z = axis === "z" ? i : 0;
    s.put(x, 0, z, id);
    if (s.chance(0.22)) s.put(x, 1, z, s.chance(0.5) ? ID.mushroom_brown : ID.toadcap, true);
    else if (s.chance(0.2)) s.put(x, 1, z, ID.moss_patch, true);
  }
  if (s.chance(0.4)) { const log = ID[`${base}_log`]; const ex = axis === "x" ? -1 : 0, ez = axis === "z" ? -1 : 0; s.put(ex, 0, ez, log); if (s.chance(0.5)) s.put(ex, 1, ez, log); }
}

/* -------------------------------------------------------------------------------------------------------- conifers */

/** Command. Pine: tiered open layers; slim young trees, broad old giants with cones. */
function pine(s) {
  const a = ageClass(s.rnd), blue = s.ctx.tint > 0.82, leaf = s.mixed(blue ? ID.pine_leaves_blue : ID.pine_leaves, ID.pine_leaves, 0.08);
  const h = [s.int(3, 4), s.int(5, 8), s.int(8, 13), s.int(12, 18)][a], maxR = [1, 2, 3, 4][a], gap = a === 3 ? 3 : 2;
  s.trunk(h, ID.pine_log, {...leanOf(s, h, 0.06), thick: a === 3 ? 2 : 1});
  s.leafMode = true; s.put(0, h, 0, leaf(), true); s.put(0, h + 1, 0, leaf(), true); s.leafMode = false;
  for (let y = h - 1; y >= 2 + (a > 1 ? 1 : 0); y--) if ((h - y) % gap === 1) s.disk(0, y, 0, Math.min(maxR, 1 + Math.floor((h - y) / 3)), leaf, false);
  if (a >= 2) s.hang(ID.fruit_cone, 0.05);
}

/** Command. Spruce: a dense cone, narrow, every level carries leaves; blue spruce in tinted groves. */
function spruce(s) {
  const a = Math.max(1, ageClass(s.rnd)), blue = s.ctx.tint > 0.8, leaf = s.mixed(blue ? ID.pine_leaves_blue : ID.pine_leaves, ID.pine_leaves, 0.1);
  const h = [0, s.int(6, 9), s.int(10, 15), s.int(14, 20)][a], maxR = [0, 2, 3, 4][a], y0 = a === 1 ? 1 : 3;
  s.trunk(h, ID.pine_log, leanOf(s, h, 0.04));
  s.leafMode = true;
  for (let y = y0; y <= h + 1; y++) {
    const u = (h + 1 - y) / (h + 1 - y0), r = y >= h ? 0 : Math.max(1, Math.round(maxR * u + (y % 2 ? 0 : -0.6)));
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r * 1.5 && (dx || dz || y > h - 1)) s.put(dx, y, dz, leaf(), true);
  }
  s.leafMode = false;
  if (a >= 2) s.hang(ID.fruit_cone, 0.03);
}

/** Command. Giant redwood: a thick trunk (3 x 3 once grown), flared at the base, bare low, tufted branches high up and a narrow crown. */
function redwood(s) {
  const a = ageClass(s.rnd), h = [s.int(8, 11), s.int(14, 20), s.int(20, 28), s.int(28, 36)][a], log = ID.redwood_log, leaf = s.mixed(ID.redwood_leaves, ID.pine_leaves, 0.1);
  const span = a >= 2 ? [-1, 0, 1] : a === 1 ? [0, 1] : [0];
  for (let y = 0; y < h; y++) {
    const slim = y > h * 0.8;
    for (const dx of span) for (const dz of span) if (!slim || (dx === 0 && dz === 0)) s.put(dx, y, dz, log);
  }
  if (a >= 2) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) <= 3 && Math.max(Math.abs(dx), Math.abs(dz)) === 2) s.put(dx, 0, dz, log);
  s.leafMode = true;
  for (let y = Math.round(h * 0.55); y <= h + 1; y++) {
    const u = (h + 1 - y) / (h * 0.45 + 1), r = y >= h ? 1 : Math.max(1, Math.round(1 + 3 * u));
    if ((h - y) % 3 === 2 && y < h - 2) continue;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dz * dz <= r * r + 1) s.put(dx, y, dz, leaf(), true);
  }
  s.leafMode = false;
  if (a >= 2) for (let b = 0; b < 4; b++) { const y = Math.round(h * (0.55 + 0.12 * b)), tip = s.branch(0, y, 0, s.rnd() * 6.28, 3, 0, log); s.blob(tip[0], tip[1], tip[2], 2.4, 1.2, 2.4, leaf); }
  s.hang(ID.fruit_cone, 0.02);
}

/** Command. Krummholz: a short wind-bent pine of the mountain slopes. */
function krummholz(s) {
  const h = s.int(2, 4), top = s.trunk(h, ID.pine_log, {lx: s.int(-2, 2), lz: s.int(-2, 2), power: 1}), leaf = s.mixed(ID.pine_leaves, ID.juniper_leaves, 0.15);
  s.blob(top[0], h, top[2], 2.6, 1.1, 2.6, leaf);
}

/** Command. Juniper: a twisted small tree with ragged blobs, for dry hills. */
function juniper(s) {
  const a = ageClass(s.rnd), h = [2, s.int(3, 4), s.int(3, 6), s.int(5, 7)][a], top = s.trunk(h, ID.juniper_log, {lx: s.int(-2, 2), lz: s.int(-2, 2), power: 1.2}), leaf = s.mixed(ID.juniper_leaves, ID.cypress_leaves, 0.1);
  s.blob(top[0], h, top[2], 1.7 + a * 0.3, 1.6, 1.7 + a * 0.3, leaf);
  if (a >= 1) { const tip = s.branch(top[0], Math.max(1, h - 2), top[2], s.rnd() * 6.28, 2, 0, ID.juniper_log); s.blob(tip[0], tip[1] + 1, tip[2], 1.5, 1.3, 1.5, leaf); }
}

/* -------------------------------------------------------------------------------------------------------- plants as trees */

/** Command. Bamboo clump: 3 to 10 stalks of different heights with leaf tufts. */
function bamboo(s) {
  const n = s.int(3, 10), used = new Set();
  for (let i = 0; i < n; i++) {
    const x = s.int(-2, 2), z = s.int(-2, 2), k = `${x},${z}`;
    if (used.has(k)) continue;
    used.add(k);
    const h = s.int(5, 12);
    for (let y = 0; y < h; y++) s.put(x, y, z, ID.bamboo);
    s.put(x, h, z, ID.bamboo_leaf, true);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (s.chance(0.35)) s.put(x + dx, h - 1 - s.int(0, 1), z + dz, ID.bamboo_leaf, true);
  }
}

/** Command. Cactus: saguaro with arms, columns, barrel clusters, prickly pear and agave. */
function cactus(s) {
  const u = s.rnd(), post = ID.spikepost;
  if (u < 0.35) {
    const h = s.int(4, 8);
    for (let y = 0; y < h; y++) s.put(0, y, 0, post);
    for (let arm = s.int(1, 3), used = new Set(); arm > 0; arm--) {
      const dir = s.int(0, 3), dx = [1, -1, 0, 0][dir], dz = [0, 0, 1, -1][dir], y = s.int(2, Math.max(2, h - 2));
      if (used.has(dir)) continue;
      used.add(dir);
      const out = s.int(1, 2), up = s.int(1, 3);
      for (let k = 1; k <= out; k++) s.put(dx * k, y, dz * k, post);
      for (let k = 0; k < up; k++) s.put(dx * out, y + k + 1, dz * out, post);
      if (s.chance(0.5)) s.put(dx * out, y + up + 1, dz * out, ID.cactus_flower, true);
    }
    if (s.chance(0.4)) s.put(0, h, 0, ID.cactus_flower, true);
  } else if (u < 0.6) {
    const h = s.int(2, 5);
    for (let y = 0; y < h; y++) s.put(0, y, 0, post);
    if (s.chance(0.3)) s.put(0, h, 0, ID.cactus_flower, true);
  } else if (u < 0.8) {
    s.put(0, 0, 0, ID.cactus_barrel);
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [1, 1]]) if (s.chance(0.4)) s.put(dx, 0, dz, ID.cactus_barrel, true);
  } else if (u < 0.92) {
    s.put(0, 0, 0, ID.prickly_pear, true);
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0]]) if (s.chance(0.45)) s.put(dx, 0, dz, ID.prickly_pear, true);
  } else {
    s.put(0, 0, 0, ID.agave, true);
    if (s.chance(0.4)) s.put(1, 0, 1, ID.agave, true);
  }
}

/** Command. Giant mushroom: classic, tall and slim, flat umbrella, or a small cluster; cap colour by kind. */
function mushroomTree(s, cap) {
  const style = s.rnd(), stem = ID.cap_stem;
  const make = (ox, oz, h, R, dome) => {
    for (let y = 0; y < h; y++) s.put(ox, y, oz, stem);
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > R + 0.3) continue;
      s.put(ox + dx, h, oz + dz, cap);
      if (dome >= 1 && d < R - 1) s.put(ox + dx, h + 1, oz + dz, cap);
      if (dome >= 2 && d < R - 2.2) s.put(ox + dx, h + 2, oz + dz, cap);
      if (d > R - 1.2 && d < R + 0.3 && cap === ID.cap_glow) s.put(ox + dx, h - 1, oz + dz, cap);
    }
  };
  if (style < 0.4) make(0, 0, s.int(5, 9), s.int(3, 5), 2);
  else if (style < 0.6) make(0, 0, s.int(8, 14), s.int(2, 3), 2);
  else if (style < 0.8) make(0, 0, s.int(4, 7), s.int(5, 7), 0);
  else { make(0, 0, s.int(3, 5), 2, 1); make(3, 1, s.int(2, 4), 1, 1); make(-2, 3, s.int(2, 3), 1, 0); }
}

/** Command. A boulder: a half-buried ellipsoid of stone with moss and rubble patches. */
function boulder(s) {
  const rx = 1 + s.rnd() * 1.8, ry = 0.8 + s.rnd() * 1.2, rz = 1 + s.rnd() * 1.8, moss = s.ctx.base === "mossy" || s.chance(0.35);
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -1; dy <= 3; dy++) {
    const d = (dx / rx) ** 2 + ((dy - 0.2) / ry) ** 2 + (dz / rz) ** 2;
    if (d + (s.rnd() - 0.5) * 0.35 <= 1) s.put(dx, dy, dz, moss && s.rnd() < 0.4 ? ID.mossstone : s.rnd() < 0.12 ? ID.rubble : ID.stone);
  }
}

/** Table of species builders by kind. */
const KINDS = {
  oak: s => broadleaf(s, {leaf: oakLeafFn(s), acorns: 0.05, big: 1}),
  // ember and maple crowns turn only in the fall (seasons.js autumnOf); the rest of the year they are green like an oak of the same tint
  ember: s => broadleaf(s, {leaf: s.ctx.autumn > 0.5 ? s.mixed(ID.ember_leaves, ID.leaves_amber, 0.2) : s.mixed(oakLeaf(s.ctx.tint, 0), ID.oak_leaves_deep, 0.2), acorns: 0}),
  maple: s => broadleaf(s, {leaf: s.ctx.autumn > 0.5 ? s.mixed(mapleLeaf(s.ctx.tint), mapleLeaf(Math.min(1, s.ctx.tint + 0.35)), 0.25) : s.mixed(oakLeaf(s.ctx.tint, 0), oakLeaf(Math.min(1, s.ctx.tint + 0.35), 0), 0.25), big: 1.05}),
  orchard: orchardTree, cloud: birch, blossom: cherry, cherry, willow, palm, baobab, acacia, cypress, bog: bogTree, snag, stump, fallen, pine, spruce, redwood, krummholz, juniper,
  bamboo, cactus, boulder,
  capred: s => mushroomTree(s, ID.cap_red), capglow: s => mushroomTree(s, ID.cap_glow), capbrown: s => mushroomTree(s, ID.cap_brown),
};

/**
 * Near-pure function (advances `rnd`). Cells of one tree.
 *
 * @param {string} kind - oak, ember, maple, orchard, cloud (birch), blossom (cherry), willow, palm, baobab, acacia, cypress, bog, snag, stump, fallen,
 *   pine, spruce, redwood, krummholz, juniper, bamboo, cactus, boulder, capred, capglow, capbrown
 * @param {() => number} rnd - random function returning [0, 1)
 * @param {object} [ctx] - tint, autumn, open, base (see the top of this file)
 * @returns {Array<[number, number, number, number, boolean]>} [dx, dy, dz, id, soft]
 *
 * @example buildTree("oak", () => 0.5).length > 10 // true
 * @example buildTree("snag", () => 0.5).every(c => !c[4]) // true (a dead tree has no soft cells)
 * @example buildTree("fallen", () => 0.2, {base: "pine"})[0][3] === ID.fallen_pine_x // true
 */
export function buildTree(kind, rnd, ctx = {}) {
  const build = KINDS[kind];
  if (!build) throw new Error(`unknown tree kind ${kind}`);
  const s = new Shape(rnd, ctx);
  build(s);
  return s.cells;
}

/** Pure function. Whether a kind is one of the tree kinds above. @example isTreeKind("oak") // true */
export const isTreeKind = kind => kind in KINDS;
