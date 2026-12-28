/**
 * The geometry of the Glass Hollows (glass_hollows.js): a desert that was buried, then fused into glass by one storm of lightning, as pure functions of the seed and a position, so every window of
 * the world draws the same hall (decorate.js slab independence). Heights called `rel` are blocks over the middle of the biome's lens; `heart` is the middle of the lens {x, z, cx, cz, mid, a0}.
 *
 *  - The island: a flat disc of fused sand round the heart, with the Bolt in its middle (a jagged column of storm glass from floor to roof, the lightning that did it).
 *  - The prisms: five clear glass spires on a ring round the Bolt, each crowned with a prism. A white ray runs from the Bolt into each, and six coloured beams (a rainbow) leave it.
 *  - The glass harp: eight rods of coloured glass in a row on the island. Each rings its own note (glass_harp.js).
 *  - The moat: a trench round the island (V-shaped, stepped, so it can be walked out of), crossed by three bridges of glass with rails.
 *  - The spire forest: tapered translucent spires on a jittered lattice outside the moat, some tinted.
 *  - Tendrils: fulgurite, branching down from the roof like the lightning that made it.
 */
import {hash3, rand01, lerp} from "../../noise.js";
import {latticeNear} from "./root_geom.js";
import {PRISM_COLORS} from "./glass_blocks.js";

const TAU = Math.PI * 2;
/** Hash salts of the lattices and rolls here (the roots use 9711 to 9715). */
const SALT = {spire: 9811, bolt: 9812, bridge: 9813, ring: 9814, tendril: 9815, harp: 9816, spawn: 9817};

/** The flat arena round the heart: its radius, the width it eases over to the wild floor, the floor level (the first air cell) and the least roof. */
export const ARENA = {r: 46, ease: 14, floor: -6, roof: 46};
/** The moat: the radius of its middle, its half width, and its depth. Its walls climb one block for each block across, so it is a stair, not a cliff. */
export const MOAT = {radius: 33, half: 11, depth: 8};
/** The island is what lies inside the moat. */
export const ISLAND_R = MOAT.radius - MOAT.half;
/** The Bolt: the radius of its shaft, the height of a node of its zigzag, how far a node strays from the middle, how wide it flares into the floor, and how far under the roof it spreads into a crown. */
export const BOLT = {radius: 2.6, node: 7, wander: 3.4, flare: 3, flareRate: 0.9, crown: 8, crownGrow: 2.5};
/** The prism ring: how many, the radius of the ring, the radius of a stem at its foot, the height of its top and the radius (L1, blocks) of the head. Beams and the rays start at RAY_REL. */
export const PRISMS = {count: 5, ring: 13, stem: 2.3, top: 18, head: 2.6};
/** The prism's head sits this far over the stem's top; the white ray leaves the Bolt at this height. */
export const HEAD_REL = PRISMS.top + 2;
/** The rainbow of beams, in order across the fan (block keys): six hues of the geode crystals that read as red to violet. */
export const RAINBOW = ["rose", "amber", "jade", "teal", "azure", "violet"];
/** Beams: radians between neighbouring beams, the dip below the horizon of the first beam and the extra dip each next one takes, the step along a ray, its start (blocks from the head's middle), its longest run. */
const BEAM = {fan: 0.085, dip: 0.52, dipStep: 0.03, step: 0.45, start: PRISMS.head + 0.6, longest: 70};
/** The harp: the ring it stands on, the gap between rods (blocks), the height of the first rod (the rest are one lower each), how far the plinth reaches past the rods (blocks). */
export const HARP = {ring: 18, gap: 2, tall: 10, margin: 1.5};
/** The bridges: how many, the half width of the deck, the half width of the walkway (the rest is rail), the gap between posts. */
export const BRIDGES = {count: 3, half: 2.5, walk: 1.5, post: 4};
/** The chest: the ring it stands on (opposite the harp) and how far its guard stand from it. */
export const CHEST = {ring: 18, guard: 3};
/** Spires of the forest: lattice spec, tip radius, least and most height, the tilt (blocks over the whole height), the reference level the taper starts from, the share left clear. */
export const SPIRES = {spec: {salt: SALT.spire, step: 15, odds: 0.8, jitter: 0.3, radius: [1.4, 2.6]}, tip: 0.45, tops: [14, 40], lean: 2.2, base: -8, clear: 0.5, tints: 8};
/** Tendrils: longest sideways stray from the start cell, steps of the main strand, the chance of a step sideways, of a branch at a step, and the branch length range. */
export const TENDRIL = {stray: 4, steps: [4, 13], sidestep: 0.32, branch: 0.16, branchSteps: [2, 5]};

/**
 * Pure function. How deep the moat is at a distance from the heart (blocks below the island's floor): 0 outside it, rising one block for each block in from the edge, flat at the bottom.
 *
 * @param {number} hd - blocks from the heart's middle
 * @returns {number}
 * @example moatDepth(33) // 8
 * @example moatDepth(0) // 0
 * @example moatDepth(33 + 9) // 2
 * @example moatDepth(33 + 11) // 0
 */
export const moatDepth = hd => Math.round(Math.min(MOAT.depth, Math.max(0, MOAT.half - Math.abs(hd - MOAT.radius))));

/**
 * Pure function. The point of a lattice cell index (i, j) of a spec as a spire of the forest: its middle (x, z), the height of its tip, its tilt, and its glass.
 *
 * @param {{h: number, x: number, z: number, r: number}} p - a root_geom.js lattice point
 * @returns {{x: number, z: number, r: number, top: number, lean: number[], tint: number}} `tint` is -1 for clear desert glass, else 0..7 (a prism glass colour)
 * @example spireOf({h: 1, x: 10, z: 20, r: 2}).x // 10
 * @example spireOf({h: 1, x: 10, z: 20, r: 2}).top >= 14 // true
 */
export function spireOf(p) {
  const roll = k => rand01(hash3(p.h, 20 + k, 0, 0)), a = roll(1) * TAU, tilt = roll(2) * SPIRES.lean;
  return {x: p.x, z: p.z, r: p.r, top: Math.round(lerp(SPIRES.tops[0], SPIRES.tops[1], roll(0))), lean: [Math.cos(a) * tilt, Math.sin(a) * tilt],
    tint: roll(3) < SPIRES.clear ? -1 : Math.floor(roll(4) * SPIRES.tints)};
}

/**
 * Pure function. Whether a cell of a spire's column is solid glass: inside the radius, which tapers from the spire's own radius at the reference level to a thin tip at the top,
 * on an axis that leans a little as it climbs.
 *
 * @param {{x: number, z: number, r: number, top: number, lean: number[]}} sp @param {number} px @param {number} pz - the cell's middle @param {number} rel
 * @returns {boolean}
 * @example spireSolid({x: 0, z: 0, r: 2, top: 20, lean: [0, 0]}, 0.5, 0.5, 0) // true
 * @example spireSolid({x: 0, z: 0, r: 2, top: 20, lean: [0, 0]}, 2.5, 0.5, 0) // false (past the radius)
 * @example spireSolid({x: 0, z: 0, r: 2, top: 20, lean: [0, 0]}, 0.5, 0.5, 21) // false (over the tip)
 * @example spireSolid({x: 0, z: 0, r: 2, top: 20, lean: [3, 0]}, 2.9, 0.5, 19) // true (the axis has leaned 3 blocks by the tip)
 */
export function spireSolid(sp, px, pz, rel) {
  const u = (rel - SPIRES.base) / (sp.top - SPIRES.base);
  if (u < 0 || u > 1) return false;
  return Math.hypot(px - (sp.x + sp.lean[0] * u), pz - (sp.z + sp.lean[1] * u)) < sp.r * Math.pow(1 - u, 0.85) + SPIRES.tip;
}

/**
 * Query (reads the lattice hashes). The spires of the forest whose cell lies within `reach` blocks of a rectangle, skipping those inside the arena.
 *
 * @param {number} seed @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {{x: number, z: number}} heart @param {number} reach
 * @returns {object[]} spireOf records
 */
export const spiresNear = (seed, rect, heart, reach) =>
  latticeNear(seed, SPIRES.spec, rect, reach, p => Math.hypot(p.x - heart.x, p.z - heart.z) < ARENA.r + 3).map(spireOf);

/**
 * Pure function. The middle of the Bolt at a height: it zigzags, a new offset from the heart every BOLT.node blocks and a straight run between, so it reads as lightning.
 *
 * @param {number} seed @param {{x: number, z: number, cx: number, cz: number}} heart @param {number} rel
 * @returns {number[]} [x, z] world position
 * @example boltCentre(1, {x: 0.5, z: 0.5, cx: 0, cz: 0}, 0).length // 2
 * @example boltCentre(1, {x: 0.5, z: 0.5, cx: 0, cz: 0}, 7).join() === boltCentre(1, {x: 0.5, z: 0.5, cx: 0, cz: 0}, 7).join() // true
 */
export function boltCentre(seed, heart, rel) {
  const k = Math.floor(rel / BOLT.node), f = rel / BOLT.node - k;
  const node = j => [(rand01(hash3(seed + SALT.bolt, heart.cx, j, heart.cz)) - 0.5) * 2 * BOLT.wander, (rand01(hash3(seed + SALT.bolt + 1, heart.cx, j, heart.cz)) - 0.5) * 2 * BOLT.wander];
  const a = node(k), b = node(k + 1);
  return [heart.x + lerp(a[0], b[0], f), heart.z + lerp(a[1], b[1], f)];
}

/**
 * Pure function. The radius of the Bolt at a height: the shaft, wider where it meets the floor and where it spreads into a crown under the roof.
 *
 * @param {number} rel @param {number} floor @param {number} roof - the island's floor and the roof over the heart
 * @returns {number} blocks
 * @example boltRadius(15, -6, 40) // 2.6
 * @example boltRadius(-6, -6, 40) // 5.6
 * @example boltRadius(40, -6, 40) // 5.1
 */
export const boltRadius = (rel, floor, roof) =>
  BOLT.radius + Math.max(0, BOLT.flare - (rel - floor) * BOLT.flareRate) + Math.max(0, (rel - (roof - BOLT.crown)) / BOLT.crown) * BOLT.crownGrow;

/**
 * Pure function. The middle of prism `k` of the ring (world x, z).
 *
 * @param {{x: number, z: number, a0: number}} heart @param {number} k
 * @returns {number[]} [x, z]
 * @example prismAt({x: 0, z: 0, a0: 0}, 0) // [13, 0]
 */
export const prismAt = (heart, k) => [heart.x + Math.cos(heart.a0 + k * TAU / PRISMS.count) * PRISMS.ring, heart.z + Math.sin(heart.a0 + k * TAU / PRISMS.count) * PRISMS.ring];

/**
 * Pure function. The ring angle of the harp: a quarter turn from the first prism, which is the middle of the gap between two bridges (the bridges are at a0 + 30, 150, 270 degrees).
 * @example harpAngle({a0: 0}) // 1.5707963267948966 */
export const harpAngle = heart => heart.a0 + Math.PI / 2;

/** Pure function. The ring angle of the chest: the middle of the next gap between bridges, 120 degrees on from the harp. @example chestAngle({a0: 0}) // 3.665191429188092 */
export const chestAngle = heart => harpAngle(heart) + TAU / BRIDGES.count;

/**
 * Pure function. The turn of a hall: the angle of its first prism, from the hash of the heart's cell. @example heartTurn(1, 0, 0) >= 0 // true */
export const heartTurn = (seed, cx, cz) => rand01(hash3(seed + SALT.ring, cx, 0, cz)) * TAU;

/**
 * Pure function. The three bridges' angles round the heart: evenly spaced, turned a sixth of a turn from the first prism so a bridge meets the ring between two prisms.
 *
 * @example bridgeAngles({a0: 0}).length // 3
 */
export const bridgeAngles = heart => Array.from({length: BRIDGES.count}, (_, b) => heart.a0 + Math.PI / 6 + b * TAU / BRIDGES.count);

/**
 * Pure function. The distance along a bridge's axis and across it of a point, with the bridge leaving the heart at `angle`.
 *
 * @param {{x: number, z: number}} heart @param {number} angle @param {number} px @param {number} pz
 * @returns {{along: number, across: number}}
 * @example bridgeCoords({x: 0, z: 0}, 0, 10, 2) // {along: 10, across: 2}
 */
export const bridgeCoords = (heart, angle, px, pz) => {
  const dx = px - heart.x, dz = pz - heart.z;
  return {along: dx * Math.cos(angle) + dz * Math.sin(angle), across: -dx * Math.sin(angle) + dz * Math.cos(angle)};
};

/**
 * Pure function. The cells of a tendril of fulgurite, relative to its first cell (the air cell under the roof): a main strand that mostly goes down and now and then steps sideways,
 * with short side branches. Every cell touches the one before it, and none strays more than TENDRIL.stray blocks sideways (so it stays inside the margin its caller keeps from a column's edge).
 *
 * @param {number} h - the strand's hash
 * @returns {number[][]} [dx, dy, dz] cells, the first [0, 0, 0]
 * @example tendrilCells(7)[0] // [0, 0, 0]
 * @example tendrilCells(7).every(([x, y, z]) => Math.abs(x) <= 4 && Math.abs(z) <= 4 && y <= 0) // true
 * @example tendrilCells(7).length >= 5 // true
 */
export function tendrilCells(h) {
  let n = 0;
  const roll = () => rand01(hash3(h, n++, 0, 0)), between = ([lo, hi]) => lo + Math.floor(roll() * (hi - lo + 1)), side = () => [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(roll() * 4)];
  const cells = [[0, 0, 0]], seen = new Set(["0,0,0"]);
  const add = (x, y, z) => {
    const key = `${x},${y},${z}`;
    if (seen.has(key) || Math.abs(x) > TENDRIL.stray || Math.abs(z) > TENDRIL.stray) return false;
    seen.add(key); cells.push([x, y, z]);
    return true;
  };
  const branch = (x, y, z) => {
    const [dx, dz] = side();
    for (let s = between(TENDRIL.branchSteps); s > 0; s--) {
      x += dx; z += dz;
      if (!add(x, y, z)) return;
      if (roll() < 0.4 && add(x, y - 1, z)) y--;
    }
  };
  let x = 0, y = 0, z = 0;
  for (let s = between(TENDRIL.steps); s > 0; s--) {
    if (roll() < TENDRIL.sidestep) { const [dx, dz] = side(); if (add(x + dx, y, z + dz)) { x += dx; z += dz; } }
    if (add(x, y - 1, z)) y--;
    if (roll() < TENDRIL.branch) branch(x, y, z);
  }
  return cells;
}

/**
 * Query (builds a list). The cells of the set pieces of one hall: the Bolt, the prism stems and heads, the rays and beams, the harp, the chest, the bridges. Each is
 * `[x, rel, z, block key]` in world x, z; a key `spawn:<kind>` is a creature's spawn point. Only air cells are drawn, so rock cuts a beam and a bridge's ends.
 * Every window of the world filters the same list for its own columns, so the pieces are whole across chunk edges (the list of a hall never changes: memoized by seed and heart).
 *
 * @param {number} seed @param {{x: number, z: number, cx: number, cz: number, a0: number}} heart
 * @returns {{cells: Array<[number, number, number, string]>}}
 * @example setPiece(1, {x: 0.5, z: 0.5, cx: 0, cz: 0, a0: 0}).cells.some(c => c[3] === "storm_glass") // true
 * @example setPiece(1, {x: 0.5, z: 0.5, cx: 0, cz: 0, a0: 0}).cells.filter(c => c[3] === "hoard_chest").length // 1
 */
export function setPiece(seed, heart) {
  const key = `${seed}:${heart.cx},${heart.cz}`;
  if (!PIECES.has(key)) PIECES.set(key, buildSetPiece(seed, heart));
  return PIECES.get(key);
}
/** The set pieces already built, by seed and heart. */
const PIECES = new Map();

/** Pure function. The key of the nine rainbow-ordered beam blocks: `prism_beam_<hue>`. @example beamKey(0) // "prism_beam_rose" */
export const beamKey = hue => `prism_beam_${RAINBOW[hue]}`;

function buildSetPiece(seed, heart) {
  const seen = new Set(), cells = [];
  const add = (x, rel, z, block) => { const k = `${x},${rel},${z}`; if (!seen.has(k)) { seen.add(k); cells.push([x, rel, z, block]); } };
  const roofRel = ARENA.roof;
  // the Bolt
  for (let rel = ARENA.floor; rel <= roofRel; rel++) {
    const [bx, bz] = boltCentre(seed, heart, rel), r = boltRadius(rel, ARENA.floor, roofRel), reach = Math.ceil(r);
    for (let x = Math.floor(bx) - reach; x <= Math.floor(bx) + reach; x++) for (let z = Math.floor(bz) - reach; z <= Math.floor(bz) + reach; z++)
      if (Math.hypot(x + 0.5 - bx, z + 0.5 - bz) < r) add(x, rel, z, "storm_glass");
  }
  // the prisms: a stem, a head, the white ray from the Bolt, the six beams
  const [sx, sz] = boltCentre(seed, heart, HEAD_REL);
  for (let k = 0; k < PRISMS.count; k++) {
    const [px, pz] = prismAt(heart, k), stem = {x: px, z: pz, r: PRISMS.stem, top: PRISMS.top, lean: [0, 0]}, reach = Math.ceil(PRISMS.stem + 1);
    for (let rel = ARENA.floor; rel <= PRISMS.top; rel++)
      for (let x = Math.floor(px) - reach; x <= Math.floor(px) + reach; x++) for (let z = Math.floor(pz) - reach; z <= Math.floor(pz) + reach; z++)
        if (spireSolid(stem, x + 0.5, z + 0.5, rel)) add(x, rel, z, "desert_glass");
    const head = Math.ceil(PRISMS.head);
    for (let dy = -head; dy <= head; dy++) for (let dx = -head; dx <= head; dx++) for (let dz = -head; dz <= head; dz++)
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) <= PRISMS.head && !(dx === 0 && dy === 0 && dz === 0)) add(Math.floor(px) + dx, HEAD_REL + dy, Math.floor(pz) + dz, "desert_glass");
    const toward = Math.atan2(pz - sz, px - sx), length = Math.hypot(px - sx, pz - sz);
    for (let t = BOLT.radius + 0.5; t < length - PRISMS.head; t += BEAM.step) add(Math.floor(sx + Math.cos(toward) * t), HEAD_REL, Math.floor(sz + Math.sin(toward) * t), "light_shaft");
    RAINBOW.forEach((_, hue) => {
      const heading = toward + (hue - (RAINBOW.length - 1) / 2) * BEAM.fan, dip = BEAM.dip + hue * BEAM.dipStep;
      const dx = Math.cos(heading) * Math.cos(dip), dz = Math.sin(heading) * Math.cos(dip), dy = -Math.sin(dip);
      for (let t = BEAM.start; t < BEAM.longest; t += BEAM.step) {
        const x = px + dx * t, z = pz + dz * t, rel = HEAD_REL + dy * t, hd = Math.hypot(x - heart.x, z - heart.z);
        if (hd > ARENA.r + ARENA.ease || rel < ARENA.floor - moatDepth(hd)) break;
        add(Math.floor(x), Math.floor(rel), Math.floor(z), beamKey(hue));
      }
    });
  }
  // the harp: a plinth and eight rods, tallest and lowest first
  const ha = harpAngle(heart), hx = heart.x + Math.cos(ha) * HARP.ring, hz = heart.z + Math.sin(ha) * HARP.ring, tx = -Math.sin(ha), tz = Math.cos(ha), span = (7 / 2) * HARP.gap + HARP.margin;
  for (let s = -span; s <= span; s += 0.5) for (const n of [-1, 0, 1]) add(Math.floor(hx + tx * s + Math.cos(ha) * n), ARENA.floor, Math.floor(hz + tz * s + Math.sin(ha) * n), "fused_sand");
  for (let note = 0; note < 8; note++) {
    const s = (note - 3.5) * HARP.gap, x = Math.floor(hx + tx * s), z = Math.floor(hz + tz * s);
    for (let h = 0; h < HARP.tall - note; h++) add(x, ARENA.floor + 1 + h, z, `prism_glass_${PRISM_COLORS[note][0]}`);
  }
  // the chest on the far side, four posts round it, two scorpions to guard it
  const ca = chestAngle(heart), cx = Math.floor(heart.x + Math.cos(ca) * CHEST.ring), cz = Math.floor(heart.z + Math.sin(ca) * CHEST.ring);
  add(cx, ARENA.floor, cz, "hoard_chest");
  for (const [dx, dz] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) for (let h = 0; h < 2; h++) add(cx + dx, ARENA.floor + h, cz + dz, "fulgurite");
  for (const s of [-1, 1]) add(cx + Math.round(-Math.sin(ca) * CHEST.guard * s), ARENA.floor, cz + Math.round(Math.cos(ca) * CHEST.guard * s), "spawn:glass_scorpion");
  // the bridges
  for (const angle of bridgeAngles(heart)) {
    const lo = ISLAND_R - 2, hi = MOAT.radius + MOAT.half + 2, reach = Math.ceil(hi + 1);
    for (let x = Math.floor(heart.x) - reach; x <= Math.floor(heart.x) + reach; x++) for (let z = Math.floor(heart.z) - reach; z <= Math.floor(heart.z) + reach; z++) {
      const {along, across} = bridgeCoords(heart, angle, x + 0.5, z + 0.5), a = Math.abs(across);
      if (along < lo || along > hi || a > BRIDGES.half) continue;
      add(x, ARENA.floor - 1, z, "desert_glass");
      if (a > BRIDGES.walk && Math.abs(Math.hypot(x + 0.5 - heart.x, z + 0.5 - heart.z) - MOAT.radius) < MOAT.half + 0.5) {
        const post = Math.round(along) % BRIDGES.post === 0;
        add(x, ARENA.floor, z, post ? "fulgurite" : "desert_glass");
        if (post) add(x, ARENA.floor + 1, z, "fulgurite");
      }
    }
  }
  return {cells};
}
