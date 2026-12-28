/**
 * More wild places that are marks on the land itself: a geyser field, rock pools, a cairn trail, a glacier crevasse, a mushroom ring, a meteor fall site, a fossil
 * dig and a sunken road. Like patches.js each draws over the natural ground of its disc (no levelling), and creatures of the biome live round it.
 */
import {
  ID, BIOME, columnPlan, unit, valueNoise, treeKit, groundOf, clearSoft, isSoft, stampCylinder, stampEllipsoid, poolPart,
  localFrame, turnsOf, toLocal, boxAround, mix, bowlDepth,
} from "../structures/finds/wonders/shared.js";
import {mushroomSpots} from "../structures/finds/wonders/growth.js";
import {groundCritters as critters, biomeAt, swept} from "./common.js";

const {DUNES, MESA, SAVANNA, OASIS, WOODS, WEALD, GLADE, DELL, BLOOM, SINKHOLE, BOG, HOLLOW, MOONSPORE, FROST, TAIGA, NEEDLE, PEAKS, FLATS, CRATER} = BIOME;

/** Pure function. The disc of a place: how far from the middle it reaches at (x, z), with a wobbling edge. @example discRadius({seed: 1}, 20, 4, 0, 0, 1, 9) // about 20 */
const discRadius = (spec, radius, wobble, x, z, salt, scale) => radius + wobble * 2 * (valueNoise(spec, salt, x, z, scale) - 0.5);

/** Pure function. A block of a weighted list picked by a roll in [0, 1): the list is [id, weight] pairs. @example pickBlock([[1, 1], [2, 3]], 0.9) // 2 */
const pickBlock = (list, roll) => {
  let at = roll * list.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of list) { if (at < w) return id; at -= w; }
  return list[list.length - 1][0];
};

/** A pit is open (any block) this far above the ground, and plants and leaves are cleared this much higher, so a tall plant (a cactus, a shrub) does not hang over the hole. */
const OPEN_ABOVE = 3, SOFT_ABOVE = 9;

/** Command. Digs the cell (x, z) open from y0 up past the ground g: air to OPEN_ABOVE over it, then plants and leaves to SOFT_ABOVE. */
function dig(b, x, z, y0, g) {
  b.fill(x, y0, z, x, g + OPEN_ABOVE, z, ID.air);
  clearSoft(b, x, z, g + OPEN_ABOVE + 1, g + SOFT_ABOVE);
}

/* ---------------- geyser field ---------------- */

const GEYSER = {reach: 26, radius: 21, wobble: 4, edgeScale: 9, vents: 4, orbit: 13, gap: 8, rim: 2.6, pools: [[-9, 5, 3], [8, -7, 3.5]], ground: [[ID.chalk, 3], [ID.mesa_cream, 3], [ID.slagrock, 2], [ID.mesa_orange, 1]], plantShare: 0.04};

/** Query. Plans the geyser field: bare mineral ground in cream and orange, a few steam vents in white rims that throw you up if you stand on one, and two hot pools. */
function planGeyserField(gen, spec) {
  const G = GEYSER, L = spec.L;
  const vents = mushroomSpots(i => unit(spec, 100, i), G.vents, G.orbit, G.gap).map(([ox, oz]) => [spec.x + ox, spec.z + oz]);
  const pools = G.pools.map(([du, dv, r]) => poolPart(spec.x + du, spec.z + dv, L, r, 2, 3));
  const nearPool = (x, z) => G.pools.some(([du, dv, r]) => Math.hypot(x - spec.x - du, z - spec.z - dv) <= r + 3);
  const drawCell = (b, x, z) => {
    if (Math.hypot(x - spec.x, z - spec.z) > discRadius(spec, G.radius, G.wobble, x, z, 1, G.edgeScale) || nearPool(x, z)) return;
    const g = b.groundAt(x, z), rim = vents.some(([vx, vz]) => Math.hypot(x - vx, z - vz) <= G.rim);
    clearSoft(b, x, z, g + 1, g + 3);
    b.set(x, g, z, rim ? ID.chalk : pickBlock(G.ground, unit(spec, 101, x, 0, z)));
    if (!rim && unit(spec, 102, x, 0, z) < G.plantShare) b.set(x, g + 1, z, ID.pebbles);
  };
  const stand = {rect: boxAround(spec.x, spec.z, G.reach), draw: b => { for (const [x, z] of vents) b.set(x, b.groundAt(x, z) + 1, z, ID.steam_vent); }};
  return columnPlan(spec, G.reach, drawCell, [stand, ...critters(gen, spec, G.radius, 2)], pools);
}

/* ---------------- rock pools ---------------- */

const ROCKPOOL = {reach: 20, radius: 16, wobble: 3, edgeScale: 8, pools: 6, orbit: 11, gap: 5, size: [1.6, 2.8], rock: [[ID.stone, 4], [ID.basalt, 3], [ID.slate, 2]], bed: [[ID.sand, 4], [ID.coral_pink, 1], [ID.coral_blue, 1]], weedShare: 0.2, fanShare: 0.12, fans: [ID.coral_fan_pink, ID.coral_fan_blue, ID.coral_fan_orange]};

/** Query. Plans the rock pools: a shelf of dark rock pitted with small basins of clear water, sand floored, with seaweed and coral fans in them. */
function planRockPools(gen, spec) {
  const R = ROCKPOOL, basins = mushroomSpots(i => unit(spec, 110, i), R.pools, R.orbit, R.gap).map(([ox, oz], i) => [spec.x + ox, spec.z + oz, mix(R.size[0], R.size[1], unit(spec, 111, i))]);
  const drawCell = (b, x, z) => {
    if (Math.hypot(x - spec.x, z - spec.z) > discRadius(spec, R.radius, R.wobble, x, z, 1, R.edgeScale)) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 3);
    const basin = basins.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) <= r);
    if (!basin) { b.set(x, g, z, pickBlock(R.rock, unit(spec, 112, x, 0, z))); return; }
    b.set(x, g - 1, z, pickBlock(R.bed, unit(spec, 113, x, 0, z)));
    const r = unit(spec, 114, x, 0, z);
    b.set(x, g, z, r < R.weedShare ? ID.seaweed : r < R.weedShare + R.fanShare ? R.fans[Math.floor(unit(spec, 115, x, 0, z) * R.fans.length)] : ID.water_8);
  };
  return columnPlan(spec, R.reach, drawCell, critters(gen, spec, R.radius, 3));
}

/* ---------------- cairn trail ---------------- */

const CAIRN = {reach: 26, count: 6, spacing: 8, layers: [1.9, 1.5, 1.1, 0.7], tall: 2, stones: [[ID.stone, 3], [ID.gravel, 2], [ID.rubble, 2], [ID.mossstone, 1]], wander: 2};

/** Query. Plans the cairn trail: a line of stacked stone cairns, a few steps apart, with a taller one at the end that carries a lantern. */
function planCairnTrail(gen, spec) {
  const C = CAIRN, frame = localFrame(spec, turnsOf(spec)), rect = boxAround(spec.x, spec.z, C.reach);
  const cairns = Array.from({length: C.count}, (_, i) => {
    const u = (i - (C.count - 1) / 2) * C.spacing, v = Math.round((unit(spec, 120, i) - 0.5) * 2 * C.wander), [x, , z] = frame.pt(u, 0, v);
    return {x, z, last: i === C.count - 1, layers: C.layers.length - (i % 2) + (i === C.count - 1 ? C.tall : 0)};
  });
  const draw = b => {
    for (const c of cairns) {
      const g = groundOf(gen, c.x, c.z);
      clearSoft(b, c.x, c.z, g + 1, g + 4);
      for (let k = 0; k < c.layers; k++) {
        const r = C.layers[Math.min(k, C.layers.length - 1)] * (c.last ? 1.15 : 1);
        stampCylinder(b, c.x, c.z, g + 1 + k, g + 1 + k, r, (x, z) => pickBlock(C.stones, unit(spec, 121, x, k, z)), id => id === 0 || isSoft(id));
      }
      if (c.last && b.inside(c.x, c.z)) b.set(c.x, g + 1 + c.layers, c.z, ID.lantern);
    }
  };
  return {rect, parts: [{rect, draw}, ...critters(gen, spec, C.reach / 2, 2)]};
}

/* ---------------- glacier crevasse ---------------- */

const CREVASSE = {reach: 24, half: 17, width: 2.6, depth: 9, wallReach: 1.6, bridges: [-6, 8], bridgeHalf: 1, wall: [[ID.ice, 5], [ID.packedsnow, 2]], floor: ID.ice, icicleShare: 0.07};

/** Query. Plans the glacier crevasse: a long crack in the ice, deep and blue-walled, wide in the middle and closing at the ends, with snow bridges across it and icicles under them. */
function planCrevasse(gen, spec) {
  const C = CREVASSE, rot = turnsOf(spec);
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot);
    if (Math.abs(u) > C.half + 1) return;
    const hw = C.width * Math.max(0, Math.cos(u / C.half * Math.PI / 2)) + 0.4 * valueNoise(spec, 1, x, z, 5), off = Math.abs(v) - hw;
    if (off > C.wallReach) return;
    const g = b.groundAt(x, z);
    if (off > 0) { b.fill(x, g - 2, z, x, g, z, pickBlock(C.wall, unit(spec, 130, x, 0, z))); return; }
    const bridge = C.bridges.some(bu => Math.abs(u - bu) <= C.bridgeHalf);
    dig(b, x, z, g - C.depth, g);
    b.set(x, g - C.depth - 1, z, C.floor);
    if (bridge) { b.set(x, g, z, ID.packedsnow); if (unit(spec, 131, x, 0, z) < 0.5) b.set(x, g - 1, z, ID.icicle); return; }
    if (unit(spec, 132, x, 0, z) < C.icicleShare) b.set(x, g - C.depth, z, ID.icemound_4_2);
  };
  return columnPlan(spec, C.reach, drawCell, critters(gen, spec, C.half, 2));
}

/* ---------------- mushroom ring ---------------- */

const FAIRY = {reach: 11, ring: 5.5, caps: 16, centre: 1, mossRadius: 7.5, small: [ID.toadcap, ID.glowcap, ID.toadcap]};

/** Query. Plans the mushroom ring: a circle of red and glowing toadstools round a mossy middle with an old stump in it. */
function planMushroomRing(gen, spec) {
  const F = FAIRY, kit = treeKit(biomeAt(gen, spec));
  const drawCell = (b, x, z) => {
    const d = Math.hypot(x - spec.x, z - spec.z);
    if (d > F.mossRadius) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 3);
    if (b.get(x, g, z) === ID.grass || b.get(x, g, z) === ID.dirt) b.set(x, g, z, d < F.ring - 1 ? ID.lushmoss : ID.grass);
  };
  const ring = {rect: boxAround(spec.x, spec.z, F.reach), draw: b => {
    for (let i = 0; i < F.caps; i++) {
      const a = (i + unit(spec, 140, i) * 0.5) / F.caps * Math.PI * 2, x = Math.round(spec.x + Math.cos(a) * F.ring), z = Math.round(spec.z + Math.sin(a) * F.ring);
      if (b.inside(x, z)) b.set(x, b.groundAt(x, z) + 1, z, F.small[i % F.small.length]);
    }
    const g = b.groundAt(spec.x, spec.z);
    if (b.inside(spec.x, spec.z)) b.fill(spec.x, g + 1, spec.z, spec.x, g + 1 + F.centre, spec.z, kit.log);
  }};
  return columnPlan(spec, F.reach, drawCell, [ring, ...critters(gen, spec, F.ring, 2)]);
}

/* ---------------- meteor fall ---------------- */

const METEOR = {reach: 22, bowl: 9, depth: 4, scorch: 16, rim: 12, rimShare: 0.5, chunks: 6, chunkOrbit: 6, chunkSize: [1.1, 2], core: 2.6, crust: [[ID.basalt, 3], [ID.slagrock, 3], [ID.ashsoil, 2]]};

/** Query. Plans the meteor fall site: a round crater with a scorched skirt and a raised rim of rubble, and chunks of asteroid half buried in its floor. */
function planMeteorFall(gen, spec) {
  const M = METEOR, L = spec.L;
  const drawCell = (b, x, z) => {
    const d = Math.hypot(x - spec.x, z - spec.z);
    if (d > M.scorch) return;
    const g = b.groundAt(x, z), dip = Math.round(bowlDepth(d, M.bowl, M.depth));
    clearSoft(b, x, z, g + 1, g + 4);
    if (d <= M.bowl) dig(b, x, z, g - dip + 1, g);
    if (d <= M.scorch && unit(spec, 150, x, 0, z) > d / M.scorch) b.set(x, g - dip, z, pickBlock(M.crust, unit(spec, 151, x, 0, z)));
    if (d > M.bowl && d <= M.rim && unit(spec, 152, x, 0, z) < M.rimShare) b.set(x, g + 1, z, ID.rubble);
  };
  const chunks = {rect: boxAround(spec.x, spec.z, M.reach), draw: b => {
    stampEllipsoid(b, spec.x, L - M.depth + 1, spec.z, M.core, M.core * 0.8, M.core, ID.mt_asteroid, id => id !== ID.bedrock);
    for (let i = 0; i < M.chunks; i++) {
      const a = unit(spec, 153, i) * Math.PI * 2, d = M.chunkOrbit * (0.4 + 0.6 * unit(spec, 154, i)), x = Math.round(spec.x + Math.cos(a) * d), z = Math.round(spec.z + Math.sin(a) * d);
      const g = groundOf(gen, x, z), dip = Math.round(bowlDepth(d, M.bowl, M.depth)), r = mix(M.chunkSize[0], M.chunkSize[1], unit(spec, 155, i));
      stampEllipsoid(b, x, g - dip + 1, z, r, r * 0.8, r, ID.mt_asteroid, id => id !== ID.bedrock);
    }
  }};
  return columnPlan(spec, M.reach, drawCell, [chunks, ...critters(gen, spec, M.rim, 1)]);
}

/* ---------------- fossil dig ---------------- */

const FOSSIL = {reach: 18, half: [8, 5], depth: 2, ribs: [-4, -2, 0, 2, 4], spine: [-6, 7], ribHeight: 3, stake: 1, floor: [[ID.fossil_stone, 3], [ID.sand, 2], [ID.gravel, 2]]};

/** Query. Plans the fossil dig: a square pit cut two blocks into the ground with a great ribcage and spine of bone standing in it, staked off with rope and a lantern. */
function planFossilDig(gen, spec) {
  const F = FOSSIL, rot = turnsOf(spec), frame = localFrame(spec, rot), rect = boxAround(spec.x, spec.z, F.reach);
  const draw = b => {
    for (let v = -F.half[1] - 1; v <= F.half[1] + 1; v++) for (let u = -F.half[0] - 1; u <= F.half[0] + 1; u++) {
      const [x, , z] = frame.pt(u, 0, v);
      if (!b.inside(x, z)) continue;
      const g = b.groundAt(x, z), edge = Math.abs(u) > F.half[0] || Math.abs(v) > F.half[1], pit = g - F.depth;
      clearSoft(b, x, z, g + 1, g + 3);
      if (edge) {
        const corner = Math.abs(u) > F.half[0] && Math.abs(v) > F.half[1];
        if (corner) b.fill(x, g + 1, z, x, g + 2, z, ID.fence);
        else if ((u + v) % 2 === 0) b.set(x, g + 1, z, ID.rope_rail);
        continue;
      }
      dig(b, x, z, pit + 1, g);
      b.set(x, pit, z, pickBlock(F.floor, unit(spec, 160, x, 0, z)));
    }
    const floorAt = (u, v) => { const [x, , z] = frame.pt(u, 0, v); return [x, groundOf(gen, x, z) - F.depth, z]; };
    for (let u = F.spine[0]; u <= F.spine[1]; u++) { const [x, y, z] = floorAt(u, 0); if (b.inside(x, z)) b.set(x, y + 1, z, ID.bone_block); }
    for (const ru of F.ribs) for (const s of [-1, 1]) for (let k = 1; k <= F.ribHeight; k++) {
      const [x, y, z] = floorAt(ru, s * Math.min(k + 1, F.ribHeight));
      if (b.inside(x, z)) b.set(x, y + k, z, ID.bone_block);
    }
    const [sx, sy, sz] = floorAt(F.spine[1] + 1, 0);
    if (b.inside(sx, sz)) b.fill(sx, sy + 1, sz, sx, sy + 2, sz, ID.bone_block);
    const [lx, , lz] = frame.pt(-F.half[0] - 2, 0, 0);
    if (b.inside(lx, lz)) { const g = b.groundAt(lx, lz); b.fill(lx, g + 1, lz, lx, g + 2, lz, ID.fence); b.set(lx, g + 3, lz, ID.lantern); }
  };
  return {rect, parts: [{rect, draw}, ...critters(gen, spec, F.reach, 1)]};
}

/* ---------------- sunken road ---------------- */

const SUNKEN = {reach: 26, half: 22, width: 1, cut: 2, curb: 1, collapses: [[-12, 3], [7, 4]], paving: [[ID.cobble, 5], [ID.gravel, 2], [ID.dirt, 1]], verge: [ID.fern, ID.bush, ID.fern], vergeShare: 0.3, post: 11};

/** Query. Plans the sunken road: an old paved lane cut two blocks into the ground between earth banks, paving gone in places, two collapses of rubble, a milestone and a lantern at each end. */
function planSunkenRoad(gen, spec) {
  const S = SUNKEN, rot = turnsOf(spec), collapsed = u => S.collapses.some(([cu, len]) => u >= cu && u < cu + len);
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot), av = Math.abs(v);
    if (Math.abs(u) > S.half || av > S.width + S.curb) return;
    const g = b.groundAt(x, z);
    clearSoft(b, x, z, g + 1, g + 3);
    if (av > S.width) { // the bank: moss and ferns on the lip
      if (b.get(x, g, z) === ID.grass && unit(spec, 170, x, 0, z) < S.vergeShare) b.set(x, g + 1, z, S.verge[Math.floor(unit(spec, 171, x, 0, z) * S.verge.length)]);
      return;
    }
    dig(b, x, z, g - S.cut + 1, g);
    b.set(x, g - S.cut, z, collapsed(u) ? ID.dirt : pickBlock(S.paving, unit(spec, 172, x, 0, z)));
    if (collapsed(u)) b.fill(x, g - S.cut + 1, z, x, g - S.cut + 1 + Math.floor(unit(spec, 173, x, 0, z) * (S.cut + 1)), z, ID.rubble);
  };
  const frame = localFrame(spec, rot);
  const marks = {rect: boxAround(spec.x, spec.z, S.reach), draw: b => {
    const [mx, , mz] = frame.pt(S.post, 0, S.width + S.curb + 1);
    if (b.inside(mx, mz)) { const g = b.groundAt(mx, mz); b.fill(mx, g + 1, mz, mx, g + 2, mz, ID.pillar); }
    for (const eu of [-S.half, S.half]) {
      const [x, , z] = frame.pt(eu, 0, S.width + 1);
      if (b.inside(x, z)) { const g = b.groundAt(x, z); b.fill(x, g + 1, z, x, g + 2, z, ID.fence); b.set(x, g + 3, z, ID.lantern); }
    }
  }};
  return columnPlan(spec, S.reach, drawCell, [marks, ...critters(gen, spec, S.half, 2)]);
}

/** The terrains the road runs through. */
const COUNTRY = [WOODS, WEALD, GLADE, DELL, BLOOM, FLATS, TAIGA, NEEDLE, SAVANNA];
const GREENS = [WOODS, WEALD, GLADE, DELL, BLOOM, SINKHOLE, TAIGA, NEEDLE, BOG, HOLLOW, MOONSPORE];

/** The land-mark types, in the shape of the finds registries (structures/finds/kinds.js). `range` relaxes how flat the ground must be. */
export const LAND_WILD = [
  {key: "geyser_field", name: "Geyser Field", weight: 2, reach: GEYSER.reach, range: 8, pure: true, biomes: [FROST, PEAKS, MESA, CRATER, FLATS, TAIGA, DUNES], plan: swept(planGeyserField),
    blurb: "Bare cream and orange ground round four steam vents in white rims and two hot pools. Stand on a vent and it throws you up."},
  {key: "rock_pools", name: "Rock Pools", weight: 3, reach: ROCKPOOL.reach, range: 6, pure: true, biomes: [FROST, PEAKS, CRATER, MESA, FLATS, TAIGA, NEEDLE, DUNES], plan: planRockPools,
    blurb: "A shelf of dark rock pitted with small basins of clear water, sand floored, with seaweed and coral fans in them."},
  {key: "cairn_trail", name: "Cairn Trail", weight: 3, reach: CAIRN.reach, range: 9, pure: true, biomes: [PEAKS, NEEDLE, TAIGA, FROST, MESA, DUNES, FLATS, SAVANNA], plan: planCairnTrail,
    blurb: "A line of stacked-stone cairns a few steps apart, with a taller one at the end that carries a lantern. Somebody marked a way here."},
  {key: "glacier_crevasse", name: "Glacier Crevasse", weight: 2, reach: CREVASSE.reach, range: 8, pure: true, biomes: [FROST, PEAKS, TAIGA, NEEDLE], plan: planCrevasse,
    blurb: "A long crack in the ice, nine blocks deep with blue walls, closing at both ends. Snow bridges cross it, with icicles under them."},
  {key: "mushroom_ring", name: "Mushroom Ring", weight: 3, reach: FAIRY.reach, range: 6, pure: true, biomes: GREENS, plan: planMushroomRing,
    blurb: "A circle of red and glowing toadstools round a mossy middle with an old stump in it."},
  {key: "meteor_fall", name: "Meteor Fall Site", weight: 1.5, reach: METEOR.reach, range: 8, pure: true, biomes: [FLATS, DUNES, MESA, SAVANNA, FROST, TAIGA, PEAKS, CRATER, NEEDLE, WOODS, WEALD], plan: planMeteorFall,
    blurb: "A round crater with a scorched skirt and a rim of rubble. Chunks of asteroid lie half buried in its floor."},
  {key: "fossil_dig", name: "Fossil Dig", weight: 2, reach: FOSSIL.reach, range: 6, pure: true, biomes: [MESA, DUNES, SAVANNA, FLATS, CRATER, OASIS], plan: swept(planFossilDig),
    blurb: "A square pit cut into the ground with the ribs and spine of something huge standing in it, staked off with rope and a lantern."},
  {key: "sunken_road", name: "Sunken Road", weight: 3, reach: SUNKEN.reach, range: 9, pure: true, biomes: COUNTRY, plan: planSunkenRoad,
    blurb: "An old paved lane cut two blocks into the ground between earth banks, the paving gone in places, with two collapses, a milestone and a lantern at each end."},
];

