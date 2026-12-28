/**
 * Coastal wild places (owner msg: "coastal ones"): tide pools, a lighthouse, stilt huts over the shallows, a wreck on a beach, a sea cave and sea stacks. Each is planned on
 * a shore found by coast.js (`site`), so its middle is the last land cell before open water and its frame faces the sea: local -v runs out over the water, +v is inland.
 * They are only offered where a shore suits (BAY anchors are allowed for these types alone, see index.js).
 */
import {
  ID, BIOME, unit, turnsOf, localFrame, valueNoise, stampTube, stampCylinder, clearSoft, groundOf, mix, rockPalette, rockAt, footing, treeKit,
} from "../structures/finds/wonders/shared.js";
import {makeFrame, ladderOnPost} from "../structures/kit.js";
import {boxAround} from "../structures/finds/common.js";
import {critterAt, frameEllipsoid, biomeAt, GROUND_CLEARANCE, sweepPart} from "./common.js";
import {shoreSite, shoreYard} from "./coast.js";

const {DUNES, MESA, SAVANNA, OASIS, WOODS, WEALD, GLADE, DELL, BLOOM, BOG, SINKHOLE, TAIGA, NEEDLE, PEAKS, FLATS, CRATER, BAY} = BIOME;

/** Pure function. The cells -n..n. @example span(1) // [-1, 0, 1] */
const span = n => Array.from({length: 2 * n + 1}, (_, i) => i - n);

/** Where the creature of a coastal place stands: local (u, v), a few blocks inland of the shore cell. */
const LAND_SPAWN = [6, 5];

/** Pure function. A block of a weighted [id, weight] list by a roll in [0, 1). @example pick([[1, 1], [2, 3]], 0.9) // 2 */
const pick = (list, roll) => {
  let at = roll * list.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of list) { if (at < w) return id; at -= w; }
  return list[list.length - 1][0];
};

/**
 * Query. The plan of a coastal place: the yard on the land, then `build(f, L, b, spec)` in the frame of the shore, then a creature on the land behind it.
 *
 * @param {{x: number, z: number, L: number, rot?: number, seed: number}} spec - rot is missing in a forced place: the seed turns it
 * @param {number} reach - half size @param {number[]} yard - [half, depth] of the levelled yard on the land
 * @param {(f: object, L: number, b: object, spec: object) => void} build - Command
 * @returns {{rect: number[], parts: object[]}}
 */
function shorePlan(gen, spec, reach, yard, build) {
  const at = {...spec, rot: spec.rot ?? turnsOf(spec)}, rect = boxAround(spec.x, spec.z, reach);
  const [cx, , cz] = localFrame(at, at.rot).pt(LAND_SPAWN[0], 0, LAND_SPAWN[1]);
  return {rect, parts: [shoreYard(at, yard[0], yard[1]), {rect, draw: b => build(makeFrame(b, spec.x, spec.z, at.rot), spec.L, b, at)}, sweepPart(rect, spec.L),
    critterAt(spec, biomeAt(gen, spec), 0, cx, cz, (x, z) => groundOf(gen, x, z) + GROUND_CLEARANCE)]};
}

/** Command. Writes a block at a local cell with a footing of the same block down to the sea bed or the ground. */
const settleAt = (f, b, u, y, v, id) => { const x = f.wx(u, v), z = f.wz(u, v); if (b.inside(x, z)) { footing(b, x, y, z, id); b.set(x, y, z, id); } };

/* ---------------- tide pools ---------------- */

const TIDE = {reach: 18, yard: [12, 5], ledge: [12, 6, 4], basins: 7, size: [1.2, 2.2], rock: [[ID.stone, 4], [ID.basalt, 3], [ID.slate, 2]], bed: [[ID.sand, 4], [ID.coral_pink, 1], [ID.coral_orange, 1]], weedShare: 0.2, fanShare: 0.12, fans: [ID.coral_fan_pink, ID.coral_fan_blue, ID.coral_fan_orange]};

/** Query. Plans the tide pools: a shelf of dark rock at the water's edge, pitted with basins of clear water with sand, coral and weed in them. */
function planTidePools(gen, spec) {
  const T = TIDE;
  return shorePlan(gen, spec, T.reach, T.yard, (f, L, b) => {
    const basins = Array.from({length: T.basins}, (_, i) => [Math.round((unit(spec, 320, i) - 0.5) * 2 * (T.ledge[0] - 3)), Math.round(-T.ledge[1] + 2 + unit(spec, 321, i) * (T.ledge[1] + T.ledge[2] - 4)), mix(T.size[0], T.size[1], unit(spec, 322, i))]);
    for (let v = -T.ledge[1]; v <= T.ledge[2]; v++) for (const u of span(T.ledge[0])) {
      const x = f.wx(u, v), z = f.wz(u, v), edge = (u / T.ledge[0]) ** 2 + ((v < 0 ? v / T.ledge[1] : v / T.ledge[2])) ** 2;
      if (!b.inside(x, z) || edge > 1 + 0.4 * (valueNoise(spec, 323, x, z, 4) - 0.5)) continue;
      settleAt(f, b, u, L, v, pick(T.rock, unit(spec, 324, x, 0, z)));
      clearSoft(b, x, z, L + 1, L + 3);
      if (basins.some(([bu, bv, r]) => Math.hypot(u - bu, v - bv) <= r)) {
        const r = unit(spec, 325, x, 0, z);
        b.set(x, L - 1, z, pick(T.bed, unit(spec, 326, x, 0, z)));
        b.set(x, L, z, r < T.weedShare ? ID.seaweed : r < T.weedShare + T.fanShare ? T.fans[Math.floor(unit(spec, 327, x, 0, z) * T.fans.length)] : ID.water_8);
      }
    }
  });
}

/* ---------------- lighthouse ---------------- */

const LIGHT = {reach: 20, yard: [12, 12], tower: [0, 6], height: 20, radius: [3.6, 2.4], wall: 1.3, stripe: 3, doorV: 8, platform: 4.6, lamp: 2.2, lampHeight: 3, roof: [2.8, 2, 1.2, 0.5], cottage: [-9, 4, 2]};

/** Query. Plans the lighthouse: a tall tapering tower in red and white bands with a gallery, a lamp room of glass and a red cap, a ladder inside and a keeper's cottage beside it. */
function planLighthouse(gen, spec) {
  const T = LIGHT;
  return shorePlan(gen, spec, T.reach, T.yard, (f, L, b) => {
    const cx = f.wx(...T.tower), cz = f.wz(...T.tower), top = L + T.height;
    stampCylinder(b, cx, cz, L, L, T.radius[0] + 1, ID.stone_brick);
    for (let k = 1; k <= T.height; k++) {
      const r = mix(T.radius[0], T.radius[1], k / T.height);
      stampCylinder(b, cx, cz, L + k, L + k, r, Math.floor((k - 1) / T.stripe) % 2 ? ID.shingle_red : ID.chalk_brick, undefined, r - T.wall);
    }
    stampCylinder(b, cx, cz, top + 1, top + 1, T.platform, ID.stone_brick);
    stampCylinder(b, cx, cz, top + 2, top + 2, T.platform, ID.fence, undefined, T.platform - 0.8);
    stampCylinder(b, cx, cz, top + 2, top + 1 + T.lampHeight, T.lamp, ID.glass, undefined, T.lamp - 0.9);
    b.fill(cx, top + 2, cz, cx, top + 1 + T.lampHeight, cz, ID.moonlamp);
    T.roof.forEach((r, i) => stampCylinder(b, cx, cz, top + 2 + T.lampHeight + i, top + 2 + T.lampHeight + i, r, ID.shingle_red));
    f.fill(0, L + 1, T.doorV - 1, 0, L + 2, T.doorV + 2, ID.air);
    ladderOnPost(f, T.tower[0], T.tower[1] + 1, L + 1, top + 1, 0, ID.pine_log);
    const [cu, cv, half] = T.cottage;
    for (const v of span(half)) for (const u of span(half + 1)) {
      const edge = Math.abs(u) === half + 1 || Math.abs(v) === half, door = u === half + 1 && v === 0;
      f.fill(cu + u, L, cv + v, cu + u, L, cv + v, ID.oak_planks);
      f.fill(cu + u, L + 1, cv + v, cu + u, L + 3, cv + v, edge && !door ? ID.stone_brick : ID.air);
    }
    for (let i = 0; i <= half; i++) f.fill(cu - half - 2 + i, L + 4 + i, cv - half - 1 + i, cu + half + 2 - i, L + 4 + i, cv + half + 1 - i, ID.shingle_red);
    f.set(cu, L + 1, cv, ID.hay_bale); f.set(cu - 2, L + 1, cv - 1, ID.barrel);
    f.set(cu + half + 2, L + 1, cv + 1, ID.fence); f.set(cu + half + 2, L + 2, cv + 1, ID.lantern);
  });
}

/* ---------------- stilt huts ---------------- */

const STILT = {reach: 26, yard: [6, 6], len: 18, huts: [[-4, -5], [4, -9], [-4, -15]], half: 2, roofRise: 2, post: 3};

/** Query. Plans the stilt huts: a plank walk out over the shallows on log posts, three thatched huts on stilts either side of it, nets, crates and a lantern at the end. */
function planStiltHuts(gen, spec) {
  const S = STILT, log = treeKit(biomeAt(gen, spec)).log;
  return shorePlan(gen, spec, S.reach, S.yard, (f, L, b) => {
    for (let v = 0; v >= -S.len; v--) {
      for (const u of span(1)) f.fill(u, L, v, u, L, v, ID.oak_planks);
      if (v % S.post === 0) for (const u of [-1, 1]) settleAt(f, b, u, L - 1, v, log);
      if (v % 2 === 0) for (const u of [-1, 1]) f.set(u, L + 1, v, ID.fence);
    }
    f.set(1, L + 2, -S.len + 2, ID.lantern);
    for (const [cu, cv] of S.huts) {
      const toWalk = cu < 0 ? 1 : -1;
      for (const v of span(S.half)) for (const u of span(S.half)) {
        const edge = Math.abs(u) === S.half || Math.abs(v) === S.half, door = u === toWalk * S.half && v === 0;
        f.fill(cu + u, L, cv + v, cu + u, L, cv + v, ID.oak_planks);
        if (Math.abs(u) === S.half && Math.abs(v) === S.half) settleAt(f, b, cu + u, L - 1, cv + v, log);
        f.fill(cu + u, L + 1, cv + v, cu + u, L + 2, cv + v, edge && !door ? ID.pine_planks : ID.air);
      }
      for (let k = 0; k <= S.roofRise; k++) { const h = S.half + 1 - k; f.fill(cu - h, L + 3 + k, cv - h, cu + h, L + 3 + k, cv + h, ID.thatch); }
      f.set(cu, L + 1, cv, ID.barrel); f.set(cu - toWalk, L + 1, cv + 1, ID.crate);
      for (let w = -S.half; w <= S.half; w++) f.set(cu - toWalk * (S.half + 1), L + 2, cv + w, ID.rope_rail); // a net hung on the far wall
    }
    f.fill(-2, L, -S.len - 3, 2, L, -S.len - 1, ID.oak_planks);
    f.set(-1, L + 1, -S.len - 2, ID.crate); f.set(0, L + 1, -S.len - 2, ID.barrel);
  });
}

/* ---------------- wreck beach ---------------- */

const WRECKB = {reach: 20, yard: [12, 8], half: 10, beam: 3.4, at: -3, side: [1, 3], ribEvery: 3, ribHeight: 4, chest: [3, -3]};

/** Query. Plans the shipwreck beach: a hull on its side in the sand and shallows, parallel to the shore, ribs standing out of its flank, a snapped mast, barrels and a chest. */
function planWreckBeach(gen, spec) {
  const W = WRECKB;
  return shorePlan(gen, spec, W.reach, W.yard, (f, L, b) => {
    for (let u = -W.half; u <= W.half; u++) {
      const w = Math.round(W.beam * Math.sqrt(Math.max(0, 1 - (u / (W.half + 0.5)) ** 2))), seaRise = u > 0 ? W.side[1] : W.side[0];
      for (let dv = -w; dv <= w; dv++) settleAt(f, b, u, L, W.at + dv, ID.oak_planks);
      for (const dv of [-w, w]) {
        const rise = dv > 0 ? W.side[0] : seaRise; // the flank toward the land has fallen in, so the inside can be walked into
        f.fill(u, L + 1, W.at + dv, u, L + rise, W.at + dv, unit(spec, 330, u, 0, dv) < 0.2 ? ID.bog_planks : ID.oak_planks);
        if (u % W.ribEvery === 0 && unit(spec, 331, u, 0, dv) < 0.8) f.fill(u, L + rise + 1, W.at + dv, u, L + W.ribHeight, W.at + dv, ID.oak_planks);
      }
    }
    f.fill(-2, L + 1, W.at, -2, L + 4, W.at, ID.oak_log); f.set(-2, L + 5, W.at, ID.fence);
    f.set(-5, L + 1, W.at + 1, ID.barrel); f.set(-7, L + 1, W.at - 1, ID.crate); f.set(7, L + 1, W.at + 1, ID.barrel);
    f.set(W.chest[0], L + 1, W.chest[1], ID.vault_chest);
    for (let i = 0; i < 6; i++) f.set(Math.round((unit(spec, 332, i) - 0.5) * 2 * W.half), L + 1, Math.round(W.at + 5 + unit(spec, 333, i) * 4), unit(spec, 334, i) < 0.5 ? ID.kelp_wrack : ID.rubble);
  });
}

/* ---------------- sea cave ---------------- */

const CAVE = {reach: 22, yard: [12, 12], mass: [11, 9, 9], massAt: 5, tube: {from: [0, -6], to: [0, 10], y: 3, radius: [3.4, 2.6]}, pool: [1, 3, 8], crystals: 5, stalags: 6, rock: [[ID.stone, 4], [ID.basalt, 3], [ID.slate, 2], [ID.mossstone, 1]]};

/** Query. Plans the sea cave mouth: a mass of dark rock at the shore with a tunnel opening to the sea, a still pool and stalagmites inside, and a few crystals that give light. */
function planSeaCave(gen, spec) {
  const C = CAVE;
  return shorePlan(gen, spec, C.reach, C.yard, (f, L, b) => {
    for (let v = C.massAt - C.mass[2]; v <= C.massAt + C.mass[2]; v++) for (const u of span(C.mass[0])) {
      if ((u / C.mass[0]) ** 2 + ((v - C.massAt) / C.mass[2]) ** 2 <= 1) { const x = f.wx(u, v), z = f.wz(u, v); if (b.inside(x, z)) footing(b, x, L, z, ID.stone); }
    }
    frameEllipsoid(f, b, 0, L, C.massAt, C.mass[0], C.mass[1], C.mass[2], (x, y, z) => pick(C.rock, unit(spec, 340, x, y, z)), id => id !== ID.bedrock);
    const a = [f.wx(...C.tube.from), L + C.tube.y, f.wz(...C.tube.from)], c = [f.wx(...C.tube.to), L + C.tube.y, f.wz(...C.tube.to)];
    stampTube(b, a, c, C.tube.radius[0], C.tube.radius[1], ID.air, id => id !== ID.bedrock);
    for (let v = C.pool[1]; v <= C.pool[2]; v++) for (const u of span(C.pool[0])) { const x = f.wx(u, v), z = f.wz(u, v); if (b.inside(x, z)) { b.set(x, L - 1, z, ID.water_8); b.set(x, L - 2, z, ID.sand); } }
    for (let i = 0; i < C.stalags; i++) { const u = Math.round((unit(spec, 341, i) - 0.5) * 4), v = 1 + Math.floor(unit(spec, 342, i) * 8); if (Math.abs(u) > C.pool[0] || v < C.pool[1] || v > C.pool[2]) f.set(u, L, v, [ID.stalag_a, ID.stalag_b, ID.stalag_c][i % 3]); }
    for (let i = 0; i < C.crystals; i++) f.set(i % 2 ? 3 : -3, L + 1 + (i % 3), 1 + i * 2, ID.crystal_teal);
  });
}

/* ---------------- sea stacks ---------------- */

const STACKS = {reach: 24, count: 5, lateral: 14, seaward: [4, 18], height: [5, 14], radius: [1.6, 3], tip: 0.55, capShare: 0.6};

/** Query. Plans the sea stacks: five pillars of rock standing in the water off the shore, wide at the foot and narrow at the top, some capped with grass. */
function planSeaStacks(gen, spec) {
  const S = STACKS, palette = rockPalette(biomeAt(gen, spec));
  return shorePlan(gen, spec, S.reach, [0, 0], (f, L, b) => {
    for (let i = 0; i < S.count; i++) {
      const u = Math.round((unit(spec, 350, i) - 0.5) * 2 * S.lateral), v = -Math.round(mix(S.seaward[0], S.seaward[1], unit(spec, 351, i)));
      const x = f.wx(u, v), z = f.wz(u, v), bed = groundOf(gen, x, z), top = L + Math.round(mix(S.height[0], S.height[1], unit(spec, 352, i))), r = mix(S.radius[0], S.radius[1], unit(spec, 353, i));
      stampTube(b, [x, bed - 1, z], [x, top, z], r * 1.25, r * S.tip, (px, py, pz) => rockAt(palette, spec, px, py, pz));
      if (unit(spec, 354, i) < S.capShare && b.inside(x, z)) { b.set(x, top + 1, z, ID.grass); b.set(x, top + 2, z, ID.bush); }
    }
  });
}

/** The coastal types, in the shape of the finds registries. `coastal` types are planned on a shore (coast.js) and may anchor in a bay. */
const SHORE_BIOMES = [FLATS, WOODS, WEALD, GLADE, DELL, BLOOM, TAIGA, NEEDLE, SAVANNA, DUNES, MESA, OASIS, BOG, SINKHOLE, PEAKS, CRATER, BAY];
export const COAST_WILD = [
  {key: "tide_pools", name: "Tide Pools", weight: 3, reach: TIDE.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planTidePools,
    blurb: "A shelf of dark rock at the water's edge, pitted with basins of clear water with sand, coral and weed in them."},
  {key: "lighthouse", name: "Lighthouse", weight: 1.5, reach: LIGHT.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planLighthouse,
    blurb: "A tall tapering tower in red and white bands with a gallery and a lamp room, a ladder inside and a keeper's cottage beside it."},
  {key: "stilt_huts", name: "Stilt Huts", weight: 2, reach: STILT.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planStiltHuts,
    blurb: "A plank walk out over the shallows on log posts, with three thatched huts on stilts either side, nets, crates and a lantern at the end."},
  {key: "wreck_beach", name: "Shipwreck Beach", weight: 2, reach: WRECKB.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planWreckBeach,
    blurb: "A hull on its side in the sand and the shallows, ribs standing out of its flank, a snapped mast, barrels and a chest."},
  {key: "sea_cave", name: "Sea Cave", weight: 1.5, reach: CAVE.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planSeaCave,
    blurb: "A mass of dark rock at the shore with a tunnel open to the sea, a still pool and stalagmites inside, and crystals that give light."},
  {key: "sea_stacks", name: "Sea Stacks", weight: 2.5, reach: STACKS.reach, coastal: true, site: shoreSite, biomes: SHORE_BIOMES, plan: planSeaStacks,
    blurb: "Five pillars of rock standing in the water off the shore, wide at the foot and narrow at the top, some capped with grass."},
];
