/**
 * Wild places that are patches of land with a look of their own: salt pans, bamboo highlands, fungal bogs, painted hoodoo fields, sinter terraces,
 * elder groves and floating-rock meadows. Each repaints the ground and plants of a disc (the ground block under a cell, never the shape of the land),
 * and a few things stand in it. Creatures of the biome live round each (common.js critterParts).
 */
import {
  ID, BIOME, columnPlan, unit, valueNoise, treeKit, groundOf, clearSoft, isSoft, stampTube, stampCylinder, stampEllipsoid, bigTree, smallTree, poolPart, yardPart,
  rockPalette, rockAt, mix, forCells, boxAround, ease,
} from "../structures/finds/wonders/shared.js";
import {mushroomSpots} from "../structures/finds/wonders/growth.js";
import {critterParts, biomeAt, groundCritters} from "./common.js";

const {DUNES, MESA, SAVANNA, OASIS, WOODS, WEALD, GLADE, DELL, BLOOM, SINKHOLE, BOG, HOLLOW, MOONSPORE, FROST, TAIGA, NEEDLE, PEAKS, FLATS, CRATER} = BIOME;

const critters = groundCritters;

/* ---------------- salt pan ---------------- */

const SALT = {reach: 28, radius: 22, wobble: 5, edgeScale: 10, crackScale: 9, crackWidth: 0.035, brickShare: 0.08, pebbleShare: 0.012, spires: 6, orbit: 17, gap: 7, height: [3, 9], tip: 0.5, lampShare: 0.3, spireSalt: [10, 11, 12, 13]};

/** Query. Plans the salt pan: a wide white flat of salt crust with hairline cracks, a few leaning salt spires and the odd salt lamp. */
function planSaltPan(gen, spec) {
  const S = SALT, radiusAt = (x, z) => S.radius + S.wobble * 2 * (valueNoise(spec, 1, x, z, S.edgeScale) - 0.5);
  const drawCell = (b, x, z) => {
    if (Math.hypot(x - spec.x, z - spec.z) > radiusAt(x, z)) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 4);
    const crack = Math.abs(valueNoise(spec, 2, x, z, S.crackScale) - 0.5) < S.crackWidth;
    b.set(x, g, z, crack ? ID.chalk : unit(spec, 3, x, 0, z) < S.brickShare ? ID.salt_brick : ID.salt);
    if (!crack && unit(spec, 4, x, 0, z) < S.pebbleShare) b.set(x, g + 1, z, ID.pebbles);
  };
  const spires = mushroomSpots(i => unit(spec, S.spireSalt[0], i), S.spires, S.orbit, S.gap).map(([ox, oz], i) => {
    const x = spec.x + ox, z = spec.z + oz, g = groundOf(gen, x, z), h = Math.round(mix(S.height[0], S.height[1], unit(spec, S.spireSalt[1], i)));
    const lean = (unit(spec, S.spireSalt[2], i) - 0.5) * 0.5 * h, dir = unit(spec, S.spireSalt[3], i) < 0.5;
    return {from: [x, g - 1, z], to: [x + (dir ? lean : 0), g + h, z + (dir ? 0 : lean)], r: 1.6 + unit(spec, S.spireSalt[1], i + 40) * 1.4, lamp: unit(spec, S.spireSalt[2], i + 40) < S.lampShare};
  });
  const stand = {rect: boxAround(spec.x, spec.z, S.reach), draw: b => {
    for (const s of spires) {
      stampTube(b, s.from, s.to, s.r, S.tip, ID.salt_brick);
      if (s.lamp) b.set(Math.round(s.to[0]), Math.round(s.to[1]) + 1, Math.round(s.to[2]), ID.salt_lamp);
    }
  }};
  return columnPlan(spec, S.reach, drawCell, [stand, ...critters(gen, spec, S.radius, 2)]);
}

/* ---------------- bamboo highland ---------------- */

const BAMBOO = {reach: 24, radius: 20, edgeScale: 9, wobble: 4, clumpScale: 5, clumpFrom: 0.5, density: 0.5, height: [5, 12], pathHalf: 1, lampSpacing: 6};

/** Query. Plans the bamboo highland: a dense stand of tall bamboo in clumps, a gravel path through it and a few lanterns on posts. */
function planBamboo(gen, spec) {
  const B = BAMBOO, radiusAt = (x, z) => B.radius + B.wobble * 2 * (valueNoise(spec, 1, x, z, B.edgeScale) - 0.5);
  const onPath = (x, z) => Math.abs(x - spec.x) <= B.pathHalf && z - spec.z > -B.radius && z - spec.z < B.radius;
  const drawCell = (b, x, z) => {
    const d = Math.hypot(x - spec.x, z - spec.z);
    if (d > radiusAt(x, z)) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 3);
    if (onPath(x, z)) { b.set(x, g, z, ID.gravel); if ((z - spec.z) % B.lampSpacing === 0 && Math.abs(x - spec.x) === B.pathHalf) { b.set(x, g + 1, z, ID.fence); b.set(x, g + 2, z, ID.lantern); } return; }
    b.set(x, g, z, unit(spec, 2, x, 0, z) < 0.3 ? ID.humus : ID.grass);
    if (valueNoise(spec, 6, x, z, B.clumpScale) < B.clumpFrom || unit(spec, 7, x, 0, z) > B.density) return;
    const h = Math.round(mix(B.height[0], B.height[1], unit(spec, 8, x, 0, z)));
    b.fill(x, g + 1, z, x, g + h, z, ID.bamboo);
    b.set(x, g + h + 1, z, ID.bamboo_leaf);
  };
  return columnPlan(spec, B.reach, drawCell, critters(gen, spec, B.radius, 3));
}

/* ---------------- fungal bog ---------------- */

const FUNGUS = {reach: 26, radius: 21, edgeScale: 9, wobble: 4, caps: 5, orbit: 14, gap: 7, stem: [4, 9], cap: [3, 5.5], pools: [[-7, 3, 3.5], [8, -5, 3]], plantShare: 0.1, walkHalf: 0};
const FUNGUS_PLANTS = [ID.glowcap, ID.toadcap, ID.bogbulb, ID.glowcap];

/** Query. Plans the fungal bog: peat and mud, two dark pools, glowing and red giant toadstools, and a plank walk across it. */
function planFungalBog(gen, spec) {
  const F = FUNGUS, L = spec.L, radiusAt = (x, z) => F.radius + F.wobble * 2 * (valueNoise(spec, 1, x, z, F.edgeScale) - 0.5);
  const pools = F.pools.map(([du, dv, r]) => poolPart(spec.x + du, spec.z + dv, L, r, 2, 3));
  const inPool = (x, z) => F.pools.some(([du, dv, r]) => Math.hypot(x - spec.x - du, z - spec.z - dv) <= r + 3);
  const drawCell = (b, x, z) => {
    if (Math.hypot(x - spec.x, z - spec.z) > radiusAt(x, z) || inPool(x, z)) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 3);
    const r = unit(spec, 2, x, 0, z);
    if (Math.abs(x - spec.x) <= F.walkHalf && Math.abs(z - spec.z) < F.radius - 4) { b.set(x, g, z, ID.bog_planks); return; }
    b.set(x, g, z, r < 0.45 ? ID.peat : r < 0.7 ? ID.mud : ID.grass);
    if (unit(spec, 3, x, 0, z) < F.plantShare) b.set(x, g + 1, z, FUNGUS_PLANTS[Math.floor(unit(spec, 4, x, 0, z) * FUNGUS_PLANTS.length)]);
  };
  const caps = mushroomSpots(i => unit(spec, 20, i), F.caps, F.orbit, F.gap).map(([ox, oz], i) => ({x: spec.x + ox, z: spec.z + oz, h: Math.round(mix(F.stem[0], F.stem[1], unit(spec, 21, i))), r: mix(F.cap[0], F.cap[1], unit(spec, 22, i)), glow: i % 2 === 1}));
  const stand = {rect: boxAround(spec.x, spec.z, F.reach), draw: b => {
    for (const c of caps) {
      if (inPool(c.x, c.z)) continue;
      const g = b.groundAt(c.x, c.z);
      b.fill(c.x, g + 1, c.z, c.x, g + c.h, c.z, ID.cap_stem, isSoft);
      stampEllipsoid(b, c.x, g + c.h, c.z, c.r, c.r * 0.55, c.r, c.glow ? ID.cap_glow : ID.cap_red, id => id === 0 || isSoft(id));
    }
  }};
  return columnPlan(spec, F.reach, drawCell, [stand, ...critters(gen, spec, F.radius, 3)], pools);
}

/* ---------------- painted hoodoos ---------------- */

const HOODOO = {reach: 30, count: 8, orbit: 22, gap: 8, height: [9, 22], base: [2.2, 3.6], neck: 0.55, neckFrom: 0.4, neckTo: 0.75, capFrom: 0.86, capGrow: 1.4, bury: 3, sandRadius: 5};

/** Pure function. Radius of a hoodoo at fraction t of its height: wide foot, a narrow neck, a heavy cap. @example hoodooRadius(1, 0.5, HOODOO) < 2 */
export function hoodooRadius(base, t, H = HOODOO) {
  const neck = ease(Math.min(1, Math.max(0, (t - H.neckFrom) / (H.neckTo - H.neckFrom))));
  return base * (1 - (1 - H.neck) * neck) * (t >= H.capFrom ? H.capGrow : 1);
}

/** Query. Plans the painted hoodoos: a field of banded rock pillars, each with a narrow neck and a capstone, on a skirt of red sand. */
function planHoodoos(gen, spec) {
  const H = HOODOO, palette = rockPalette(BIOME.MESA);
  const pillars = mushroomSpots(i => unit(spec, 30, i), H.count, H.orbit, H.gap).map(([ox, oz], i) => ({
    x: spec.x + ox, z: spec.z + oz, h: Math.round(mix(H.height[0], H.height[1], unit(spec, 31, i))), base: mix(H.base[0], H.base[1], unit(spec, 32, i)),
  }));
  const stand = {rect: boxAround(spec.x, spec.z, H.reach), draw: b => {
    for (const p of pillars) {
      const g = groundOf(gen, p.x, p.z);
      for (let k = -H.bury; k <= p.h; k++) {
        const y = g + k, r = hoodooRadius(p.base, Math.max(0, k) / p.h);
        stampCylinder(b, p.x, p.z, y, y, r, (x, z) => rockAt(palette, spec, x, y, z), id => id === 0 || isSoft(id) || k < 1);
      }
      stampCylinder(b, p.x, p.z, g, g, p.base + H.sandRadius * 0.5, ID.redsand, id => id === ID.grass || id === ID.dirt || id === ID.sand);
    }
  }};
  return {rect: boxAround(spec.x, spec.z, H.reach), parts: [stand, ...critters(gen, spec, H.orbit, 2)]};
}

/* ---------------- sinter terraces ---------------- */

const TERRACE = {reach: 13, yard: 11, tiers: 3, tierWidth: 3, tops: 3, waterFrom: 0.5, waterTo: 2, rims: ["mesa_cream", "mesa_orange", "chalk"], blend: 4, clear: 12};

/** Query. Plans the sinter terraces: three nested ring pools stepping down, rimmed in cream, orange and white mineral crust. */
function planTerraces(gen, spec) {
  const T = TERRACE, L = spec.L, yard = yardPart(boxAround(spec.x, spec.z, T.yard), L, T.blend, T.clear);
  const drawCell = (b, x, z) => {
    const d = Math.hypot(x - spec.x, z - spec.z), tier = Math.floor(d / T.tierWidth);
    if (tier >= T.tiers) return;
    const top = L + T.tops - tier, ring = d - tier * T.tierWidth, rim = ID[T.rims[tier]];
    clearSoft(b, x, z, L, top + 3);
    b.fill(x, L - 2, z, x, top - 1, z, ID.chalk);
    const water = ring >= T.waterFrom && ring < T.waterTo;
    b.set(x, top, z, water ? ID.water_8 : rim);
  };
  return columnPlan(spec, T.reach, drawCell, critterParts(spec, biomeAt(gen, spec), T.yard, () => L + 1, 1), [yard]);
}

/* ---------------- elder grove ---------------- */

const GROVE = {reach: 30, trees: 5, orbit: 17, gap: 12, height: [20, 32], trunk: 2.6, tip: 1.1, blobs: [[0, 2, 0, 7], [5, 0, 2, 5], [-4, -1, -3, 5], [2, -2, -5, 5], [-3, 0, 5, 4.5]], ringStones: 9, ringRadius: 5};

/** Query. Plans the elder grove: a ring of very tall old trees with a circle of mossy stones in their shade. */
function planElderGrove(gen, spec) {
  const G = GROVE, kit = treeKit(biomeAt(gen, spec));
  const trees = mushroomSpots(i => unit(spec, 40, i), G.trees, G.orbit, G.gap).map(([ox, oz], i) => ({x: spec.x + ox, z: spec.z + oz, shape: {height: Math.round(mix(G.height[0], G.height[1], unit(spec, 41, i))), trunk: G.trunk, tip: G.tip, blobs: G.blobs}}));
  const stand = {rect: boxAround(spec.x, spec.z, G.reach), draw: b => {
    for (const t of trees) {
      const g = groundOf(gen, t.x, t.z);
      clearSoft(b, t.x, t.z, g + 1, g + 3);
      bigTree(b, spec, t.x, g, t.z, kit, t.shape);
    }
    for (let i = 0; i < G.ringStones; i++) {
      const a = i / G.ringStones * Math.PI * 2, x = Math.round(spec.x + Math.cos(a) * G.ringRadius), z = Math.round(spec.z + Math.sin(a) * G.ringRadius), g = groundOf(gen, x, z);
      b.fill(x, g + 1, z, x, g + 1 + (i % 3), z, i % 2 ? ID.mossstone : ID.stone);
    }
    b.fill(spec.x, groundOf(gen, spec.x, spec.z), spec.z, spec.x, groundOf(gen, spec.x, spec.z), spec.z, ID.lushmoss);
  }};
  return {rect: boxAround(spec.x, spec.z, G.reach), parts: [stand, ...critters(gen, spec, G.ringRadius + 3, 3)]};
}

/* ---------------- floating-rock meadow ---------------- */

const FLOAT = {reach: 26, rocks: 6, orbit: 18, gap: 9, lift: [7, 17], radius: [3, 5.5], thick: 1.5, under: 4.5, meadow: 14, flowerShare: 0.3, vines: 0.35, treeShare: 0.3, flowers: [ID.flower_daisy, ID.flower_poppy, ID.flower_tulip, ID.flower_lavender, ID.flower_marigold]};

/** Query. Plans the floating-rock meadow: grassy slabs of rock hanging in the air over a flower field, trailing vines. They float on purpose: nothing holds them up. */
function planFloatMeadow(gen, spec) {
  const F = FLOAT, L = spec.L, palette = rockPalette(biomeAt(gen, spec)), kit = treeKit(biomeAt(gen, spec));
  const rocks = mushroomSpots(i => unit(spec, 50, i), F.rocks, F.orbit, F.gap).map(([ox, oz], i) => ({x: spec.x + ox, z: spec.z + oz, y: L + Math.round(mix(F.lift[0], F.lift[1], unit(spec, 51, i))), r: mix(F.radius[0], F.radius[1], unit(spec, 52, i)), tree: unit(spec, 53, i) < F.treeShare}));
  const drawCell = (b, x, z) => {
    if (Math.hypot(x - spec.x, z - spec.z) > F.meadow) return;
    const g = b.groundAt(x, z);
    if (unit(spec, 54, x, 0, z) < F.flowerShare && isSoft(b.get(x, g + 1, z)) && b.get(x, g, z) === ID.grass) b.set(x, g + 1, z, F.flowers[Math.floor(unit(spec, 55, x, 0, z) * F.flowers.length)]);
  };
  const stand = {rect: boxAround(spec.x, spec.z, F.reach), draw: b => {
    for (const k of rocks) {
      stampEllipsoid(b, k.x, k.y - 2, k.z, k.r * 0.85, F.under, k.r * 0.85, (x, y, z) => rockAt(palette, spec, x, y, z), id => id === 0);
      stampEllipsoid(b, k.x, k.y, k.z, k.r, F.thick, k.r, ID.dirt, id => id === 0);
      forCells(b, boxAround(k.x, k.z, Math.ceil(k.r)), (x, z) => {
        for (let y = k.y + 3; y >= k.y - 2; y--) {
          if (b.get(x, y, z) !== ID.dirt || b.get(x, y + 1, z) !== 0) continue;
          b.set(x, y, z, ID.grass);
          if (unit(spec, 56, x, y, z) < F.flowerShare) b.set(x, y + 1, z, F.flowers[Math.floor(unit(spec, 57, x, y, z) * F.flowers.length)]);
          break;
        }
      });
      if (k.tree) smallTree(b, spec, k.x, k.y + 1, k.z, kit, 4, 2.2);
      for (let i = 0; i < Math.round(k.r * 2); i++) {
        const a = unit(spec, 58, k.x, k.z, i) * Math.PI * 2, d = k.r * 0.6 * unit(spec, 59, k.x, k.z, i), x = Math.round(k.x + Math.cos(a) * d), z = Math.round(k.z + Math.sin(a) * d);
        if (unit(spec, 60, x, k.y, z) < F.vines) for (let y = k.y - 3; y >= k.y - 7; y--) if (b.get(x, y, z) === 0 && b.get(x, y + 1, z) !== 0) { b.set(x, y, z, ID.hangvine); break; }
      }
    }
  }};
  return columnPlan(spec, F.reach, drawCell, [stand, ...critters(gen, spec, F.meadow, 3)]);
}

const GREEN = [WOODS, WEALD, GLADE, DELL, BLOOM, TAIGA, NEEDLE, SINKHOLE];

/** The patch types, in the shape of the finds registries (structures/finds/kinds.js). `range` relaxes how flat the ground must be. */
export const PATCH_WILD = [
  {key: "salt_pan", name: "Salt Pan", weight: 3, reach: SALT.reach, range: 8, pure: true, biomes: [DUNES, MESA, SAVANNA, OASIS, FLATS], plan: planSaltPan,
    blurb: "A white flat of salt crust, cracked like old glaze, with leaning salt spires and a lamp or two cut from the crystal."},
  {key: "bamboo_highland", name: "Bamboo Highland", weight: 3, reach: BAMBOO.reach, range: 10, pure: true, biomes: [WOODS, WEALD, GLADE, DELL, BLOOM, SINKHOLE], plan: planBamboo,
    blurb: "A dense stand of tall bamboo in clumps, a gravel path through it with a lantern on a post every few steps."},
  {key: "fungal_bog", name: "Fungal Bog", weight: 3, reach: FUNGUS.reach, range: 6, pure: true, biomes: [BOG, HOLLOW, MOONSPORE, SINKHOLE], plan: planFungalBog,
    blurb: "Peat, mud and two dark pools under giant toadstools, red and glowing, with a plank walk across."},
  {key: "painted_hoodoos", name: "Painted Hoodoos", weight: 3, reach: HOODOO.reach, range: 10, pure: true, biomes: [MESA, DUNES, SAVANNA], plan: planHoodoos,
    blurb: "A field of banded rock pillars in orange, cream and brown, each with a narrow neck and a heavy cap."},
  {key: "sinter_terraces", name: "Sinter Terraces", weight: 2.5, reach: TERRACE.reach, range: 7, pure: true, biomes: [FROST, TAIGA, NEEDLE, PEAKS, MESA, FLATS], plan: planTerraces,
    blurb: "Three nested ring pools stepping down, rimmed in cream, orange and white mineral crust."},
  {key: "elder_grove", name: "Elder Grove", weight: 3, reach: GROVE.reach, range: 8, pure: true, biomes: GREEN, plan: planElderGrove,
    blurb: "A ring of very tall old trees with a circle of mossy stones in their shade."},
  {key: "floating_meadow", name: "Floating Rock Meadow", weight: 2, reach: FLOAT.reach, range: 8, pure: true, biomes: [FLATS, BLOOM, DELL, GLADE, CRATER, SAVANNA, WEALD], plan: planFloatMeadow,
    blurb: "Grassy slabs of rock hang in the air over a flower field, trailing vines. They float on purpose."},
];
