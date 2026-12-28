/**
 * The land of the super island: strip fields, orchards, pens, windmills, the market square with its stalls and lamp posts, the gatehouse, and the airship harbour.
 * Each function draws into a `Frame` (frame.js) or with a plain `put(x, y, z, key)`; `level` is the ground row of the pad it stands on.
 */
import {mix} from "./houses.js";

/** The crops of a strip, by position: [block, young block or null]. Wheat, carrots and potatoes show three growth stages; a strip is sown in one stage (a farm is never all one colour). */
const CROPS = [
  ["crop_wheat", "crop_wheat_young", "crop_wheat_sprout"], ["crop_carrot", "crop_carrot_young", "crop_carrot_sprout"], ["crop_potato", "crop_potato_young", "crop_potato_sprout"],
  ["crop_cabbage", "crop_cabbage", "crop_cabbage"], ["crop_sunflower", "crop_sunflower", "crop_sunflower"], ["crop_wheat", "crop_wheat", "crop_wheat_young"],
];
/** Strip width and the path between strips (blocks). */
const STRIP = 4, PATH = 1;

/**
 * Command. A field of strips: long beds of tilled soil sown with one crop each, a path between every two, a fence round it with a gate, a hedge on the far end, and a scarecrow.
 * The strips run along v. Draws u in [u0, u1], v in [v0, v1].
 *
 * @param {import("./frame.js").Frame} fr @param {number} level @param {number} u0 @param {number} u1 @param {number} v0 @param {number} v1 @param {number} seed
 */
export function field(fr, level, u0, u1, v0, v1, seed) {
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
    const edge = u === u0 || u === u1 || v === v0 || v === v1;
    if (edge) { fr.put(u, level + 1, v, v === v1 ? "hedge" : u === u0 || u === u1 || v === v0 ? "fence" : "hedge"); continue; }
    const pitch = STRIP + PATH, k = Math.floor((u - u0 - 1) / pitch), within = (u - u0 - 1) % pitch;
    if (within >= STRIP) { fr.put(u, level, v, "path"); continue; }
    fr.put(u, level, v, "tilled");
    const crop = CROPS[(k + seed) % CROPS.length], stage = Math.floor(mix(k, seed) * 3), along = Math.floor((v - v0) / 6) % 3; // sown in sections along the strip
    fr.put(u, level + 1, v, crop[(stage + along) % 3]);
  }
  fr.put(Math.floor((u0 + u1) / 2), level + 1, v0, 0); // the gate: a gap in the fence at the street end
  fr.put(u0 + 2 + PATH + STRIP, level + 1, v0 + 3, "scarecrow");
}

/** Command. An orchard: fruit trees on a 5 block grid, grass between, a fence round it. Draws u in [u0, u1], v in [v0, v1]. */
export function orchard(fr, level, u0, u1, v0, v1, seed, tree) {
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) if (u === u0 || u === u1 || v === v0 || v === v1) fr.put(u, level + 1, v, "fence");
  fr.put(Math.floor((u0 + u1) / 2), level + 1, v0, 0);
  for (let u = u0 + 3; u <= u1 - 2; u += 5) for (let v = v0 + 3; v <= v1 - 2; v += 5) tree(fr, u, level, v, mix(u, v + seed) < 0.4);
}

/** Command. A tree on the ground row `level`: a log trunk and a round crown (blossom or oak leaves), written only into air cells (`isAir`). */
export function makeTree(isAir) {
  return (fr, u, level, v, blossom, trunk = 4) => {
    const leaf = blossom ? "blossom_leaves" : "oak_leaves";
    for (let y = 1; y <= trunk; y++) fr.put(u, level + y, v, "oak_log");
    for (let du = -2; du <= 2; du++) for (let dv = -2; dv <= 2; dv++) for (let dy = -1; dy <= 1; dy++) {
      if (Math.hypot(du, dv, dy * 1.3) > 2.4 || (du === 0 && dv === 0 && dy < 0)) continue;
      if (isAir(fr, u + du, level + trunk + dy, v + dv)) fr.put(u + du, level + trunk + dy, v + dv, leaf);
    }
  };
}

/** Command. A pen: a fence round u in [u0, u1], v in [v0, v1] with a gate gap on the street side, a trough and a bale. Returns the cells animals start in. */
export function pen(fr, level, u0, u1, v0, v1, count) {
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) if (u === u0 || u === u1 || v === v0 || v === v1) fr.put(u, level + 1, v, "fence");
  fr.put(Math.floor((u0 + u1) / 2), level + 1, v0, 0);
  fr.put(u0 + 1, level + 1, v1 - 1, "hay_bale"); fr.put(u1 - 1, level + 1, v1 - 1, "barrel");
  const cells = [];
  for (let i = 0; i < count; i++) cells.push({u: u0 + 2 + (i * 3) % Math.max(1, u1 - u0 - 3), v: v0 + 2 + (i * 2) % Math.max(1, v1 - v0 - 4), y: level + 1});
  return cells;
}

/** Command. A stack of hay: bales in a pyramid. */
export function haystack(fr, level, u, v) { fr.put(u, level + 1, v, "hay_bale"); fr.put(u + 1, level + 1, v, "hay_bale"); fr.put(u, level + 1, v + 1, "hay_bale"); fr.put(u, level + 2, v, "hay_bale"); }

/** Command. A lamp post: three fence blocks and a lantern. */
export function lampPost(put, x, level, z) { for (let k = 1; k <= 3; k++) put(x, level + k, z, "fence"); put(x, level + 4, z, "lantern"); }

/**
 * Command. A windmill: a stone tower, a plaster upper tower, a thatched cone, and four sails (a wooden cross with cloth) on the front. Draws in the frame; the cross is in the plane v = -3.
 * @returns {{door: number[], top: number}}
 */
export function windmill(fr, level) {
  const L = level;
  for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) {
    const edge = Math.abs(u) === 2 || Math.abs(v) === 2;
    fr.put(u, L, v, "stone_brick");
    for (let y = 1; y <= 5; y++) fr.put(u, L + y, v, edge ? (mix(u + v * 5, y) < 0.3 ? "rubble_brick" : "stone_brick") : 0);
  }
  fr.put(0, L + 1, -2, 0); fr.put(0, L + 2, -2, 0); fr.put(0, L + 3, -2, "bog_planks");
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
    fr.put(u, L + 6, v, "oak_planks");
    for (let y = 7; y <= 10; y++) fr.put(u, L + y, v, Math.abs(u) === 1 || Math.abs(v) === 1 ? (u === 0 && v === -1 && y === 9 ? "glass" : "plaster_white") : 0);
  }
  for (let k = 0; k < 3; k++) for (let u = -1 + k; u <= 1 - k; u++) for (let v = -1 + k; v <= 1 - k; v++) fr.put(u, L + 11 + k, v, "thatch");
  fr.put(0, L + 14, 0, "thatch");
  // ladder-less: the inside is one room, a stair up
  for (let k = 0; k < 4; k++) fr.stair("oak_planks", 0, L + 1 + k, 1, 0, 1);
  const hub = L + 9, plane = -3;
  fr.put(0, hub, plane, "oak_log"); fr.put(0, hub, plane + 1, "oak_log");
  for (let r = 1; r <= 8; r++) for (const [du, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    fr.put(du * r, hub + dy * r, plane, "oak_planks");
    if (r >= 3) { // cloth on one side of each arm
      const side = du !== 0 ? [0, 1] : [1, 0], su = du * r + side[0], sy = hub + dy * r + side[1];
      for (let w = 0; w < 1; w++) fr.put(su, sy, plane, "fluff_white");
    }
  }
  return {door: [0, -2], top: L + 14};
}

/**
 * Command. The market square: a round cobbled floor with a pattern, a well with a roof post at the middle, four lamp posts, four stalls with awnings, banners, and a bench or two.
 * Draws with `put(x, y, z, key)` in island coordinates around (0, 0).
 */
export function plaza(put, radius, level) {
  for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
    const d = Math.hypot(x, z);
    if (d > radius) continue;
    const ring = Math.floor(d) % 6 === 5 || d > radius - 1.2;
    put(x, level, z, ring ? "stone_brick" : (x + z) % 2 ? "cobble" : mix(x, z) < 0.15 ? "polished" : "cobble");
  }
  // the well
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) { const d = Math.hypot(x, z); if (d >= 1.5 && d <= 2.6) { put(x, level + 1, z, "chalk_brick"); } else if (d < 1.5) put(x, level + 1, z, "chalk_brick"), put(x, level, z, "polished"); }
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) for (let y = 2; y <= 4; y++) put(x, level + y, z, "oak_log");
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) put(x, level + 5, z, "slate_tile");
  put(0, level + 6, 0, "slate_tile"); put(0, level + 4, 0, "lantern_chained");
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x, level + 1, z, 0);
  // lamp posts and banners round the square
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, x = Math.round(Math.cos(a) * (radius - 2)), z = Math.round(Math.sin(a) * (radius - 2));
    if (k % 2) lampPost(put, x, level, z); else { for (let y = 1; y <= 5; y++) put(x, level + y, z, "oak_log"); put(x, level + 6, z, `banner_post_${"nesw"[k / 2 % 4]}`); }
  }
  // stalls: four awnings with a counter, at the diagonals
  for (const [sx, sz, colour] of [[-8, -6, "red"], [8, -6, "blue"], [-8, 6, "orange"], [8, 6, "green"]]) {
    for (const dx of [-2, 2]) for (const dz of [-1, 1]) for (let y = 1; y <= 3; y++) put(sx + dx, level + y, sz + dz, "fence");
    for (let dx = -2; dx <= 2; dx++) for (let dz = -1; dz <= 1; dz++) put(sx + dx, level + 4, sz + dz, (dx + dz) % 2 ? "fluff_white" : `fluff_${colour}`);
    for (let dx = -1; dx <= 1; dx++) put(sx + dx, level + 1, sz, dx === 0 ? "barrel" : "crate");
    put(sx - 1, level + 2, sz, "hay_bale");
  }
}

/** Command. A road: every cell within `width / 2` of the segment gets `key` on the ground row of its column (`ground(x, z)` gives the row; a cell inside `skip` keeps what it has). */
export function road(put, ground, skip, x0, z0, x1, z1, width, key) {
  const dx = x1 - x0, dz = z1 - z0, len2 = dx * dx + dz * dz || 1, half = width / 2;
  for (let x = Math.floor(Math.min(x0, x1) - half); x <= Math.ceil(Math.max(x0, x1) + half); x++) for (let z = Math.floor(Math.min(z0, z1) - half); z <= Math.ceil(Math.max(z0, z1) + half); z++) {
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / len2));
    if (Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) > half || skip(x, z)) continue;
    const g = ground(x, z);
    if (g !== undefined) put(x, g, z, mix(x, z) < 0.12 ? "gravel" : key);
  }
}
