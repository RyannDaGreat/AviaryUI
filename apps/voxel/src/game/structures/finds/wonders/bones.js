/**
 * Bone wonders: the fossil giant (a standing ribcage with a skull and a long spine, half buried) and the beached sky whale (a long
 * skeleton lying on its belly, ribs open like a hull, with drifting dust). Both are drawn in a local frame: u along the spine, v across.
 */
import {ID, BIOME, columnPlan, localFrame, toLocal, turnsOf, unit, clamp, propPart, mix, footing} from "./shared.js";

const BONE = ID.bone_block;
/** Fill from this far under the base level, so that bones are buried and the ground never shows a gap under them. */
const BURY = 2;

/**
 * Pure function. The y span [low, high] (relative to the ground) of a rib arch at a lateral offset v: the band between two ellipses.
 *
 * @param {number} rv - half width of the arch
 * @param {number} ry - height of the arch
 * @param {number} thick - band thickness
 * @param {number} v - lateral offset
 * @returns {number[]|null} [low, high] or null outside the arch
 *
 * @example archSpan(10, 20, 2, 0) // [18, 20]
 * @example archSpan(10, 20, 2, 11) // null
 * @example archSpan(10, 20, 2, 9)[0] // -2 (the foot goes under the ground)
 */
export function archSpan(rv, ry, thick, v) {
  const a = Math.abs(v);
  if (a > rv) return null;
  const high = Math.floor(ry * Math.sqrt(1 - (a / rv) ** 2));
  if (a >= rv - thick) return [-BURY, high];
  return [Math.ceil((ry - thick) * Math.sqrt(1 - (a / (rv - thick)) ** 2)), high];
}

/**
 * Pure function. The y span [low, high] of a rib that curls outward from the spine (a hull): the part of a quarter ellipse over lateral offset w >= 0
 * (distance from the spine), as a connected band even where the curve is steep.
 *
 * @param {number} rv - sideways reach of the rib
 * @param {number} ry - height of the rib's tip
 * @param {number} w - distance from the spine
 * @returns {number[]|null}
 *
 * @example hullSpan(10, 12, 0) // [0, 1]
 * @example hullSpan(10, 12, 10)[1] // 12 (the tip)
 * @example hullSpan(10, 12, 11) // null
 */
export function hullSpan(rv, ry, w) {
  if (w > rv || w < 0) return null;
  /** Pure function. Height of the rib at distance x from the spine (a quarter ellipse). */
  const curve = x => ry * (1 - Math.sqrt(Math.max(0, 1 - (x / rv) ** 2)));
  const low = Math.round(curve(w)), high = Math.max(low + 1, Math.round(curve(Math.min(w + 1, rv))));
  return [low, high];
}

/** Pure function. Parabolic height of the spine above the base: `peak` at u = 0, 0 at |u| = half. @example spineHeight(0, 18, 24) // 18 */
export const spineHeight = (u, peak, half) => Math.max(0, peak * (1 - (u / half) ** 2));

/* ---------------- fossil giant ---------------- */

const FOSSIL = {
  reach: 42, ribFirst: -15, ribStep: 6, ribCount: 6, ribThick: 2, ribWidth: 1, ribHalf: 11, ribPeak: 18, spineHalf: 24, spineWidth: 1,
  skullU: -29, skullRadii: [7, 5.5, 5.5], skullLift: 5, snoutU: -35, tailEnd: 37, spikeEvery: 3, brokenShare: 0.4, brokenKeep: [0.45, 0.85],
};

/** Query. Plans the fossil giant: a standing ribcage, spine and tail along the ground, and a skull with tusks at the head end. */
function planFossil(gen, spec) {
  const F = FOSSIL, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot);
  const ribs = Array.from({length: F.ribCount}, (_, k) => {
    const u = F.ribFirst + F.ribStep * k, s = spineHeight(u, 1, F.spineHalf);
    const keep = unit(spec, 10, k) < F.brokenShare ? mix(F.brokenKeep[0], F.brokenKeep[1], unit(spec, 11, k)) : 1;
    return {u, rv: F.ribHalf * Math.sqrt(s), ry: F.ribPeak * s + 1, keep};
  });
  /** Pure function. World y of the top of the spine at local u. */
  const spineY = u => L + 2 + Math.round(spineHeight(u, F.ribPeak, F.spineHalf));
  /** Command. Draws the ribs and the spine in the column cell (x, z). */
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot);
    for (const rib of ribs) {
      if (u < rib.u || u >= rib.u + F.ribWidth) continue;
      const span = archSpan(rib.rv, rib.ry, F.ribThick, v);
      if (!span) continue;
      const cut = v > 0 ? Math.floor(rib.ry * rib.keep) : Infinity, high = Math.min(span[1], cut);
      if (high < span[0]) continue;
      footing(b, x, L + span[0], z, BONE);
      b.fill(x, L + span[0], z, x, L + high, z, BONE);
    }
    if (Math.abs(v) <= F.spineWidth && Math.abs(u) <= F.tailEnd) {
      const ys = [-1, 0, 1].map(d => spineY(clamp(u + d, -F.spineHalf, F.spineHalf))), low = Math.min(...ys) - 1, high = Math.max(...ys);
      footing(b, x, low, z, BONE);
      b.fill(x, low, z, x, high, z, BONE);
      if (v === 0 && u % F.spikeEvery === 0) b.fill(x, high + 1, z, x, high + 2 + (u & 1), z, BONE);
    }
  };
  const skull = {rect: frame.rect(F.snoutU - 6, -F.skullRadii[2] - 2, F.skullU + F.skullRadii[0] + 1, F.skullRadii[2] + 2), draw: b => {
    const [ru, ry, rv] = F.skullRadii, y = L + F.skullLift;
    frame.ellipsoid(b, F.skullU, y, 0, ru, ry, rv, BONE);
    frame.ellipsoid(b, F.snoutU, y - 2, 0, 5, 3, 3.5, BONE);
    frame.ellipsoid(b, F.skullU + 1, y - 4, 0, 8, 1.5, 5, BONE);
    for (const side of [-1, 1]) {
      frame.ellipsoid(b, F.skullU - 4, y + 2, side * (rv - 1), 1.6, 1.6, 1.6, 0);
      frame.tube(b, [F.snoutU + 3, L, side * 3], [F.snoutU - 4, L + 10, side * 5], 1.8, 0.6, BONE);
    }
    for (let u = F.snoutU - 2; u <= F.skullU + 4; u += 2) for (const side of [-1, 1]) frame.tube(b, [u, y - 4, side * 3], [u, y - 6, side * 3], 0.6, 0.4, BONE);
    footing(b, ...frame.pt(F.skullU, L + 1, 0), BONE);
  }};
  return columnPlan(spec, F.reach, drawCell, [skull]);
}

/* ---------------- sky whale ---------------- */

const WHALE = {
  reach: 42, ribFirst: -16, ribStep: 4, ribCount: 9, ribWidth: 1, ribHalfU: 22, ribSide: 9, ribHeight: 13, spineStart: -22, spineEnd: 34,
  tailRise: 0.018, flukeU: 36, flukeSpan: 9, skullU: -26, dust: 7, dustBoxes: 9,
};
const DUST = "#efe6d0", DUST_GLOW = "#bfe8ff";

/** Pure function. The dust boxes of one drifting cloud: small pale cubes scattered around the prop's origin. */
function dustBoxes(spec, k) {
  return Array.from({length: WHALE.dustBoxes}, (_, i) => {
    /** Pure function. A hash float for dust box number i, field j. */
    const r = j => unit(spec, 30 + j, k, i);
    return [(r(0) - 0.5) * 12, (r(1) - 0.5) * 6, (r(2) - 0.5) * 12, 0.5, 0.5, 0.5, r(3) < 0.3 ? DUST_GLOW : DUST, r(3) < 0.3];
  });
}

/** Query. Plans the sky whale: a flat spine with a curled tail and fluke, a long jawed skull, and hull ribs. */
function planWhale(gen, spec) {
  const W = WHALE, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot);
  const ribs = Array.from({length: W.ribCount}, (_, k) => {
    const u = W.ribFirst + W.ribStep * k, s = Math.sqrt(spineHeight(u, 1, W.ribHalfU));
    return {u, rv: Math.max(3, W.ribSide * s), ry: Math.max(3, Math.round(W.ribHeight * s))};
  });
  /** Pure function. How far the tail has curled up at local u. */
  const tailY = u => (u > 10 ? Math.round(W.tailRise * (u - 10) ** 2) : 0);
  /** Command. Draws the ribs and the spine in the column cell (x, z). */
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot);
    const base = L + 1;
    if (Math.abs(v) <= 1 && u >= W.spineStart && u <= W.spineEnd) {
      const lo = tailY(u), hi = Math.max(tailY(u + 1), lo + 1) + (v === 0 ? 1 : 0);
      footing(b, x, base + lo, z, BONE);
      b.fill(x, base + lo, z, x, base + hi, z, BONE);
      if (v === 0 && u % 2 === 0 && u < 10) b.set(x, base + hi + 1 + (u % 4 === 0 ? 1 : 0), z, BONE);
    }
    for (const rib of ribs) {
      if (u < rib.u || u >= rib.u + W.ribWidth) continue;
      const span = hullSpan(rib.rv, rib.ry, Math.abs(v) - 1);
      if (!span || Math.abs(v) < 2) continue;
      if (unit(spec, 20, rib.u, v > 0 ? 1 : 0) < 0.12 && span[1] > 4) continue;
      footing(b, x, base + span[0], z, BONE);
      b.fill(x, base + span[0], z, x, base + span[1], z, BONE);
    }
    if (u >= W.flukeU - 3 && u <= W.flukeU + 3 && Math.abs(v) <= W.flukeSpan) {
      const wing = Math.round(Math.abs(v) / W.flukeSpan * 3), y = base + tailY(W.spineEnd) + 1 + wing;
      if (Math.abs(u - W.flukeU) <= 3 - Math.floor(Math.abs(v) / 4)) b.fill(x, y, z, x, y, z, BONE);
    }
  };
  const skull = {rect: frame.rect(W.skullU - 15, -8, W.skullU + 11, 8), draw: b => {
    const y = L + 2, jaw = W.skullU - 5, cranium = W.skullU + 4;
    frame.ellipsoid(b, cranium, y + 2, 0, 6, 5, 5.5, BONE);
    frame.ellipsoid(b, jaw, y + 2, 0, 9, 2.5, 3.5, BONE);
    frame.ellipsoid(b, jaw, y - 1, 0, 9, 1.5, 3, BONE);
    for (const side of [-1, 1]) frame.ellipsoid(b, cranium - 1, y + 5, side * 4.5, 1.5, 1.5, 1.5, 0);
    for (let u = jaw - 8; u <= jaw + 8; u += 2) for (const side of [-3, 3]) frame.tube(b, [u, y, side], [u, y + 1, side], 0.5, 0.4, BONE);
    footing(b, ...frame.pt(cranium, y - 3, 0), BONE);
  }};
  const dust = Array.from({length: W.dust}, (_, k) => {
    const u = -30 + k * 9, v = (unit(spec, 31, k) - 0.5) * 10, [dx, , dz] = frame.pt(u, 0, v);
    return propPart("kinetic", dx, L + 6 + unit(spec, 32, k) * 8, dz, {boxes: dustBoxes(spec, k), bob: [0.8, 6 + 3 * unit(spec, 33, k)], spin: 0.08});
  });
  return columnPlan(spec, W.reach, drawCell, [skull, ...dust]);
}

/** The bone wonders. */
export const BONE_WONDERS = [
  {key: "fossil_giant", name: "Fossil Giant", weight: 2, reach: FOSSIL.reach, pure: true, biomes: [BIOME.FLATS, BIOME.SAVANNA, BIOME.DUNES, BIOME.MESA, BIOME.FROST, BIOME.WOODS, BIOME.NEEDLE, BIOME.TAIGA, BIOME.PEAKS, BIOME.BLOOM, BIOME.WEALD], plan: planFossil},
  {key: "sky_whale", name: "Beached Sky Whale", weight: 2.2, reach: WHALE.reach, odd: true, pure: true, biomes: [BIOME.FLATS, BIOME.SAVANNA, BIOME.DUNES, BIOME.MESA, BIOME.FROST, BIOME.BLOOM, BIOME.DELL, BIOME.GLADE], plan: planWhale},
];
