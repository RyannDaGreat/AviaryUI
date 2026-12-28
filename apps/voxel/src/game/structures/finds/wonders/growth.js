/**
 * Growing wonders: the crystal grove (leaning crystals in amber, teal or rose, with spikes on the ground), the giant mushrooms (red and glowing
 * caps on tall stems) and the sinkhole garden (a round pit with a spiral path down, a pond, a tall tree and a hidden chest).
 */
import {ID, BIOME, columnPlan, unit, treeKit, biomeOf, groundOf, blockPart, bigTree, clearSoft, isSoft, stampTube, mix, choose, boxAround} from "./shared.js";

/* ---------------- crystal grove ---------------- */

const GROVE = {reach: 24, small: 7, medium: 5, orbit: 17, big: {height: 32, radius: 4.8}, mid: {height: [16, 24], radius: 3.2}, little: {height: [8, 12], radius: 2}, lean: 0.4, tip: 0.5, bury: 2, spikeShare: 0.07, spikeRadius: 22};
const GROVE_KINDS = ["amber", "teal", "rose"];

/** Query. Plans the crystal grove: one big crystal in the middle and rings of smaller ones, mostly one colour, leaning outward. */
function planGrove(gen, spec) {
  const G = GROVE, main = choose(GROVE_KINDS, unit(spec, 110, 0));
  /** Pure function. The crystal colour of crystal number i: mostly the grove's own colour. */
  const kindOf = i => unit(spec, 111, i) < 0.25 ? choose(GROVE_KINDS, unit(spec, 112, i)) : main;
  const sizes = [G.big, ...Array.from({length: G.medium}, () => G.mid), ...Array.from({length: G.small}, () => G.little)];
  const crystals = sizes.map((size, i) => {
    const angle = unit(spec, 113, i) * Math.PI * 2, orbit = i === 0 ? 0 : (0.35 + 0.65 * unit(spec, 114, i)) * G.orbit;
    const x = Math.round(spec.x + Math.cos(angle) * orbit), z = Math.round(spec.z + Math.sin(angle) * orbit);
    const height = Array.isArray(size.height) ? mix(size.height[0], size.height[1], unit(spec, 115, i)) : size.height;
    const lean = i === 0 ? 0.08 : G.lean * (0.4 + unit(spec, 116, i)), outward = i === 0 ? unit(spec, 117, 0) * Math.PI * 2 : angle + (unit(spec, 118, i) - 0.5);
    const base = groundOf(gen, x, z) - G.bury, kind = kindOf(i);
    return {kind, from: [x, base, z], to: [x + Math.cos(outward) * lean * height, base + height, z + Math.sin(outward) * lean * height], radius: size.radius, id: ID[`crystal_${kind}`]};
  });
  /** Command. Draws the cell (x, z) of the wonder: ground cover, and whatever else is written per cell. */
  const drawCell = (b, x, z) => {
    const g = b.groundAt(x, z), d = Math.hypot(x - spec.x, z - spec.z);
    if (d < G.spikeRadius && unit(spec, 119, x, 0, z) < G.spikeShare && isSoft(b.get(x, g + 1, z))) b.set(x, g + 1, z, ID[`spike_${choose(GROVE_KINDS, unit(spec, 120, x, 0, z))}`]);
  };
  const rect = boxAround(spec.x, spec.z, G.reach), stand = {rect, draw: b => { for (const c of crystals) stampTube(b, c.from, c.to, c.radius, G.tip, c.id); }};
  return columnPlan(spec, G.reach, drawCell, [stand]);
}

/* ---------------- giant mushrooms ---------------- */

const SHROOMS = {reach: 26, count: 7, orbit: 17, minGap: 8, height: [13, 26], stem: [1.6, 2.8], cap: [5, 10], capRise: 0.55, droop: 2, spotShare: 0.07, glowShare: 0.3, gillShare: 0.3, carpet: 0.75, plantShare: 0.18};
const SHROOM_PLANTS = [ID.glowcap, ID.toadcap, ID.fern, ID.glowcap];

/**
 * Pure function. Where mushrooms of a grove stand: points on a disc, each at least `gap` from the ones before it (a few tries each, so a crowded roll simply gives fewer).
 *
 * @param {(i: number) => number} roll - a random float in [0, 1) for a numbered draw
 * @example mushroomSpots(i => (i * 0.37) % 1, 3, 10, 4).length <= 3 // true
 */
export function mushroomSpots(roll, count, orbit, gap) {
  const spots = [];
  for (let i = 0; i < count * 6 && spots.length < count; i++) {
    const a = roll(i * 2) * Math.PI * 2, r = Math.sqrt(roll(i * 2 + 1)) * orbit, p = [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)];
    if (spots.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap)) spots.push(p);
  }
  return spots;
}

/** Query. Plans the giant mushrooms: stems with dome caps (red with pale spots, or glowing), on a carpet of spore turf with glow plants. */
function planShrooms(gen, spec) {
  const S = SHROOMS;
  const shrooms = mushroomSpots(i => unit(spec, 130, i), S.count, S.orbit, S.minGap).map(([ox, oz], i) => {
    const x = spec.x + ox, z = spec.z + oz, base = groundOf(gen, x, z), height = Math.round(mix(S.height[0], S.height[1], unit(spec, 131, i)));
    const stem = mix(S.stem[0], S.stem[1], unit(spec, 132, i)), cap = mix(S.cap[0], S.cap[1], unit(spec, 133, i));
    return {x, z, base, top: base + height, stem, cap, rise: Math.round(cap * S.capRise), glow: unit(spec, 134, i) < S.glowShare, lean: [(unit(spec, 135, i) - 0.5) * 3, (unit(spec, 136, i) - 0.5) * 3]};
  });
  /** Pure function. The cap block of mushroom m at a cell: glowing, spotted or plain red. */
  const capBlock = (m, x, y, z, underside) => {
    if (underside) return unit(spec, 137, x, y, z) < S.gillShare ? ID.cap_glow : m.glow ? ID.cap_glow : ID.cap_red;
    return m.glow ? ID.cap_glow : unit(spec, 138, x, y, z) < S.spotShare ? ID.cap_stem : ID.cap_red;
  };
  /** Command. Draws the cell (x, z) of the wonder: ground cover, and whatever else is written per cell. */
  const drawCell = (b, x, z) => {
    for (const m of shrooms) {
      const d = Math.hypot(x - m.x, z - m.z);
      if (d <= m.cap * S.carpet && b.get(x, b.groundAt(x, z), z) === ID.grass) b.set(x, b.groundAt(x, z), z, ID.sporeturf);
      if (d > m.cap + 3) continue;
      const g = b.groundAt(x, z);
      if (d <= m.cap) clearSoft(b, x, z, g + 1, m.top + m.rise);
      else if (unit(spec, 139, x, 0, z) < S.plantShare && b.get(x, g + 1, z) === ID.air) b.set(x, g + 1, z, SHROOM_PLANTS[Math.floor(unit(spec, 140, x, 0, z) * SHROOM_PLANTS.length)]);
    }
    for (const m of shrooms) {
      const cx = Math.round(m.x + m.lean[0]), cz = Math.round(m.z + m.lean[1]), d = Math.hypot(x - cx, z - cz);
      if (d > m.cap) continue;
      const roof = m.top + Math.floor(m.rise * Math.sqrt(1 - (d / m.cap) ** 2)), floor = m.top - Math.round(S.droop * (d / m.cap) ** 2);
      for (let y = floor; y <= roof; y++) b.set(x, y, z, capBlock(m, x, y, z, y === floor && d > m.stem));
    }
  };
  const stems = {rect: boxAround(spec.x, spec.z, S.reach), draw: b => { for (const m of shrooms) stampTube(b, [m.x, m.base - 1, m.z], [m.x + m.lean[0], m.top, m.z + m.lean[1]], m.stem + 0.8, m.stem, ID.cap_stem); }};
  return columnPlan(spec, S.reach, drawCell, [stems]);
}

/* ---------------- sinkhole garden ---------------- */

const GARDEN = {
  reach: 26, radius: 14, depth: 13, wall: 1.2, ledge: 2, rimRing: 3, rimShare: 0.2, floorShare: 0.4, pond: 3, pondAt: [5, -4], treeAt: [-2, 1],
  tree: {height: 27, trunk: 1.6, tip: 1.2, blobs: [[0, 0, 0, 7], [5, -2, 3, 5], [-5, -1, -3, 5], [2, -3, -5, 4], [-3, 1, 5, 4]]},
};
const FLOOR_PLANTS = [ID.tallgrass, ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl, ID.glowcap, ID.fern, ID.berry_bush, ID.glowcap];
const WALL_BLOCKS = [ID.mossstone, ID.mossstone, ID.dirt, ID.stone];

/** Query. Plans the sinkhole garden: a round pit with mossy walls and a spiral ledge, a lush floor, a pond, a tall tree and a chest between its roots. */
function planGarden(gen, spec) {
  const G = GARDEN, L = spec.L, floorY = L - G.depth, cx = spec.x, cz = spec.z, kit = treeKit(biomeOf(gen, spec));
  const treeX = cx + G.treeAt[0], treeZ = cz + G.treeAt[1], pondX = cx + G.pondAt[0], pondZ = cz + G.pondAt[1];
  /** Command. Draws the cell (x, z) of the wonder: ground cover, and whatever else is written per cell. */
  const drawCell = (b, x, z) => {
    const d = Math.hypot(x - cx, z - cz), g = b.groundAt(x, z);
    if (d > G.radius + G.rimRing) return;
    if (d > G.radius + G.wall) {
      if (unit(spec, 150, x, 0, z) < G.rimShare && b.get(x, g + 1, z) === ID.air) b.set(x, g + 1, z, ID.berry_bush);
      return;
    }
    if (d > G.radius - 0.5) { b.fill(x, floorY, z, x, g, z, WALL_BLOCKS[Math.floor(unit(spec, 151, x, 0, z) * WALL_BLOCKS.length)]); return; }
    b.fill(x, floorY + 1, z, x, Math.max(g, L) + 2, z, 0);
    b.fill(x, floorY - 2, z, x, floorY - 1, z, ID.dirt);
    b.set(x, floorY, z, ID.grass);
    const turn = (Math.atan2(z - cz, x - cx) + Math.PI) / (Math.PI * 2);
    if (d > G.radius - 0.5 - G.ledge) {
      const top = floorY + 1 + Math.floor(turn * (G.depth - 1));
      b.fill(x, floorY, z, x, top, z, ID.stone_brick);
      b.set(x, top, z, ID.mossy_brick);
      return;
    }
    if (Math.hypot(x - pondX, z - pondZ) <= G.pond) { b.fill(x, floorY - 1, z, x, floorY, z, ID.water_8); return; }
    if (d < G.radius - 3 && unit(spec, 152, x, 0, z) < G.floorShare) b.set(x, floorY + 1, z, FLOOR_PLANTS[Math.floor(unit(spec, 153, x, 0, z) * FLOOR_PLANTS.length)]);
  };
  const tree = {rect: [treeX - 8, treeZ - 8, treeX + 8, treeZ + 8], draw: b => bigTree(b, spec, treeX, floorY, treeZ, kit, G.tree)};
  return columnPlan(spec, G.reach, drawCell, [tree, blockPart(treeX + 2, floorY + 1, treeZ, ID.vault_chest)]);
}

/** The growing wonders. */
export const GROWTH_WONDERS = [
  {key: "crystal_grove", name: "Crystal Grove", weight: 1.3, reach: GROVE.reach, pure: true, plan: planGrove},
  {key: "giant_mushrooms", name: "Giant Mushrooms", weight: 3, reach: SHROOMS.reach, pure: true, biomes: [BIOME.WOODS, BIOME.BOG, BIOME.HOLLOW, BIOME.GLADE, BIOME.DELL, BIOME.WEALD, BIOME.TAIGA, BIOME.NEEDLE, BIOME.BLOOM], plan: planShrooms},
  {key: "sinkhole_garden", name: "Sunken Garden", weight: 1, reach: GARDEN.reach, odd: true, plan: planGarden},
];
