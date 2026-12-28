/**
 * Tree wonders: the tree city (a giant tree with platforms, ladders and rope bridges to smaller trees, with chests) and the door tree
 * (a lone huge hollow tree with a door in its foot, a ladder up the inside, a lit window and a chest).
 */
import {ID, BIOME, columnPlan, unit, mix, treeKit, biomeOf, groundOf, blockPart, blocksPart, boxAround, clearSoft, footing, stampTube, stampEllipsoid, turnsOf} from "./shared.js";
import {ladderId, STEP} from "../../kit.js";

/** Pure function. Distance of a cell from a point. @example reach2(3, 4) // 5 */
const reach2 = (dx, dz) => Math.hypot(dx, dz);

/* ---------------- door tree ---------------- */

const DOOR_TREE = {
  reach: 20, height: 32, trunk: 4.6, tip: 3.2, flare: 1.8, flareDecay: 0.45, room: 2.6, roomHeight: 5, shaft: [1, 2], floor2: 13, room2Height: 5, windowAt: 16,
  roots: 5, rootLength: 9, branches: 5, branchBase: 22, branchLength: [10, 13], crown: [[0, 6, 0, 10], [6, 2, 4, 7], [-6, 3, -4, 7], [3, 1, -7, 6], [-4, 0, 6, 6]],
};

/** Pure function. Trunk radius of the door tree at height k above the ground: tapering, with a flared foot. @example doorTreeRadius(0, DOOR_TREE) > 6 */
export const doorTreeRadius = (k, T = DOOR_TREE) => mix(T.trunk, T.tip, k / T.height) + Math.max(0, T.flare - k * T.flareDecay);

/** Query. Plans the door tree: a hollow trunk with two rooms, a door, branches and a huge crown. */
function planDoorTree(gen, spec) {
  const T = DOOR_TREE, L = spec.L, cx = spec.x, cz = spec.z, kit = treeKit(biomeOf(gen, spec)), facing = turnsOf(spec);
  const [sx, sz] = STEP[facing], doorD = Math.floor(doorTreeRadius(1, T)), shaft = [cx + T.shaft[0], cz + T.shaft[1]];
  /** Pure function. Whether a cell at height k and distance d from the middle is inside one of the two rooms. */
  const inRoom = (k, d) => d <= T.room && ((k >= 1 && k <= T.roomHeight) || (k >= T.floor2 + 1 && k <= T.floor2 + T.room2Height));
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = reach2(dx, dz);
    if (d > T.trunk + T.flare + 1) return;
    clearSoft(b, x, z, L + 1, L + T.height);
    for (let k = 0; k <= T.height; k++) {
      if (d > doorTreeRadius(k, T)) break;
      const isShaft = x === shaft[0] && z === shaft[1] && k > T.roomHeight && k <= T.floor2;
      if (isShaft || inRoom(k, d)) { b.set(x, L + k, z, ID.air); continue; }
      const floor = (k === 0 && d <= T.room) || (k === T.floor2 && d <= T.room);
      if (k === 0) footing(b, x, L, z, kit.log);
      b.set(x, L + k, z, floor ? ID.oak_planks : kit.log);
    }
    if (x === shaft[0] && z === shaft[1]) b.fill(x, L + 1, z, x, L + T.floor2 + 3, z, ladderId(0));
  };
  const doorway = Array.from({length: doorD - Math.ceil(T.room) + 1}, (_, i) => [cx + sx * (Math.ceil(T.room) + i), cz + sz * (Math.ceil(T.room) + i)]);
  const door = {rect: [Math.min(doorway[0][0], doorway.at(-1)[0]), Math.min(doorway[0][1], doorway.at(-1)[1]), Math.max(doorway[0][0], doorway.at(-1)[0]), Math.max(doorway[0][1], doorway.at(-1)[1])], draw: b => {
    for (const [x, z] of doorway) b.fill(x, L + 1, z, x, L + 3, z, ID.air);
    const [x, z] = doorway.at(-1);
    b.mb("door_oak", x, L + 1, z, facing);
  }};
  const stand = {rect: boxAround(cx, cz, T.reach), draw: b => {
    for (let i = 0; i < T.roots; i++) {
      const a = (i / T.roots) * Math.PI * 2 + unit(spec, 160, i), len = T.rootLength * (0.7 + 0.5 * unit(spec, 161, i));
      stampTube(b, [cx + Math.cos(a) * 3, L + 3, cz + Math.sin(a) * 3], [cx + Math.cos(a) * len, L - 1, cz + Math.sin(a) * len], 2.2, 0.8, kit.log);
    }
    for (let i = 0; i < T.branches; i++) {
      const a = (i / T.branches) * Math.PI * 2 + unit(spec, 162, i), len = mix(T.branchLength[0], T.branchLength[1], unit(spec, 163, i));
      stampTube(b, [cx, L + T.branchBase + i, cz], [cx + Math.cos(a) * len, L + T.branchBase + 5 + i, cz + Math.sin(a) * len], 2.2, 1.1, kit.log);
    }
    for (const [dx, dy, dz, r] of T.crown) {
      stampEllipsoid(b, cx + dx, L + T.height + dy, cz + dz, r, r * 0.75, r, (x, y, z) => unit(spec, 164, x, y, z) < 0.1 ? kit.alt : kit.leaves, id => id === 0);
    }
  }};
  const furniture = blocksPart([
    [cx - 2, L + T.floor2 + 1, cz + 1, ID.vault_chest], [cx + 2, L + T.floor2 + 1, cz - 1, ID.bookshelf], [cx - 2, L + T.floor2 + 1, cz - 1, ID.cot],
    [cx - 2, L + 1, cz + 1, ID.lantern], [cx + 2, L + 1, cz - 1, ID.barrel],
    [cx + 3, L + T.windowAt, cz - 1, ID.window_lit], [cx + 4, L + T.windowAt, cz - 1, ID.window_lit],
  ]);
  return columnPlan(spec, T.reach, drawCell, [door, furniture], [stand]);
}

/* ---------------- tree city ---------------- */

const CITY = {
  reach: 36, height: 40, trunk: 4.6, tip: 4, platforms: [[11, 8], [20, 7], [29, 6]], satellites: 3, satOrbit: 23, satTrunk: 1.6, satTop: 24, satPlatform: 4, satCrown: 6,
  crown: [[0, 2, 0, 11], [7, 0, 5, 8], [-7, 1, -5, 8], [4, -1, -8, 7]], bridgeAt: 1, rope: 1, lanternEvery: Math.PI / 2,
};

/** Pure function. The cells of a straight rope bridge between two points, as {x, z, rail: [[x, z], [x, z]]}: a plank per cell and two rails beside it. @example bridgeCells([0, 0], [4, 0]).length // 9 */
export function bridgeCells(from, to) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), steps = Math.ceil(length * 2), nx = -(to[1] - from[1]) / length, nz = (to[0] - from[0]) / length;
  const seen = new Set(), cells = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = Math.round(mix(from[0], to[0], t)), z = Math.round(mix(from[1], to[1], t)), key = `${x},${z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cells.push({x, z, rail: [[Math.round(x + nx), Math.round(z + nz)], [Math.round(x - nx), Math.round(z - nz)]]});
  }
  return cells;
}

/** Query. Plans the tree city: a main trunk with three platforms and a ladder, three satellite trees on platforms joined by rope bridges, and chests. */
function planCity(gen, spec) {
  const C = CITY, L = spec.L, cx = spec.x, cz = spec.z, kit = treeKit(biomeOf(gen, spec)), phase = unit(spec, 170, 0) * Math.PI * 2;
  const bridgeY = L + C.platforms[1][0], ladderCell = [cx, cz - 5];
  const sats = Array.from({length: C.satellites}, (_, i) => {
    const a = phase + (i * Math.PI * 2) / C.satellites + (unit(spec, 171, i) - 0.5) * 0.4, x = Math.round(cx + Math.cos(a) * C.satOrbit), z = Math.round(cz + Math.sin(a) * C.satOrbit);
    return {a, x, z, base: groundOf(gen, x, z)};
  });
  const features = new Map();
  /** Command. Records a block of a bridge at a cell, to be drawn by whichever column holds it. */
  const add = (x, z, y, id) => { const k = `${x},${z}`; features.set(k, [...(features.get(k) ?? []), [y, id]]); };
  const gaps = [];
  for (const s of sats) {
    const edge = C.platforms[1][1], from = [cx + Math.cos(s.a) * edge, cz + Math.sin(s.a) * edge], to = [s.x - Math.cos(s.a) * C.satPlatform, s.z - Math.sin(s.a) * C.satPlatform];
    gaps.push(from, to);
    const cells = bridgeCells(from, to), planks = new Set(cells.map(c => `${c.x},${c.z}`));
    for (const c of cells) {
      add(c.x, c.z, bridgeY, ID.bridge_plank);
      for (const [rx, rz] of c.rail) if (!planks.has(`${rx},${rz}`)) add(rx, rz, bridgeY + 1, ID.rope_rail);
    }
  }
  /** Pure function. Whether a cell is where a bridge meets a platform (the rail leaves a gap there). */
  const nearGap = (x, z) => gaps.some(g => Math.hypot(x - g[0], z - g[1]) <= C.rope + 1.2);
  /** Command. Draws a round plank platform cell and its fence at the rim. */
  const discAndRail = (b, x, z, d, radius, y) => {
    if (d > radius) return;
    if (!(x === ladderCell[0] && z === ladderCell[1])) b.set(x, y, z, ID.oak_planks);
    if (d > radius - 1 && !nearGap(x, z) && !(x === ladderCell[0] && z === ladderCell[1])) b.set(x, y + 1, z, ID.fence);
  };
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = reach2(dx, dz);
    if (d <= C.platforms[0][1] + 1) {
      clearSoft(b, x, z, L + 1, L + C.height);
      for (const [k, radius] of C.platforms) discAndRail(b, x, z, d, radius, L + k);
      for (let k = 0; k <= C.height; k++) if (d <= mix(C.trunk, C.tip, k / C.height)) { if (k === 0) footing(b, x, L, z, kit.log); b.set(x, L + k, z, kit.log); }
      if (x === ladderCell[0] && z === ladderCell[1]) b.fill(x, L + 1, z, x, L + C.platforms[2][0] + 1, z, ladderId(0));
    }
    for (const s of sats) {
      const sd = reach2(x - s.x, z - s.z);
      if (sd > C.satPlatform + 1) continue;
      discAndRail(b, x, z, sd, C.satPlatform, L + C.platforms[1][0]);
      if (sd <= C.satTrunk) b.fill(x, s.base + 1, z, x, L + C.satTop, z, kit.log);
    }
    for (const [y, id] of features.get(`${x},${z}`) ?? []) b.set(x, y, z, id);
  };
  const stand = {rect: boxAround(cx, cz, C.reach), draw: b => {
    for (const [dx, dy, dz, r] of C.crown) stampEllipsoid(b, cx + dx, L + C.height + dy, cz + dz, r, r * 0.75, r, (x, y, z) => unit(spec, 172, x, y, z) < 0.12 ? kit.alt : kit.leaves, id => id === 0);
    for (const s of sats) stampEllipsoid(b, s.x, L + C.satTop + 2, s.z, C.satCrown, C.satCrown * 0.7, C.satCrown, kit.leaves, id => id === 0);
  }};
  const chests = [[sats[0].x, sats[0].z], [sats[1].x, sats[1].z]].map(([x, z]) => blockPart(x + 2, bridgeY + 1, z, ID.vault_chest));
  const lamps = blocksPart(sats.map(s => [Math.round(s.x + Math.cos(s.a + Math.PI) * C.satPlatform), bridgeY + 2, Math.round(s.z + Math.sin(s.a + Math.PI) * C.satPlatform), ID.lantern]));
  return columnPlan(spec, C.reach, drawCell, [...chests, blockPart(cx + 2, L + C.platforms[2][0] + 1, cz + 2, ID.vault_chest), lamps], [stand]);
}

/** The tree wonders. */
export const TREE_WONDERS = [
  {key: "tree_city", name: "Tree City", weight: 3, reach: CITY.reach, biomes: [BIOME.WOODS, BIOME.WEALD, BIOME.GLADE, BIOME.DELL, BIOME.BLOOM, BIOME.TAIGA, BIOME.FLATS, BIOME.SAVANNA], plan: planCity},
  {key: "door_tree", name: "Tree with a Door", weight: 1.2, reach: DOOR_TREE.reach, plan: planDoorTree},
];
