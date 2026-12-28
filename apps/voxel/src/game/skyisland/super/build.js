/**
 * Builds a super island's blocks from its plan (plan.js) and body (shape.js): rock, meadow, the market town, farms, mills, gate and harbour. Pure generation: the same site always gives the same island.
 *
 * Returns the same record as island.js `buildIsland` (grid, npcs, drips, attach, radius), so the Island of index.js treats both alike; an npc may also name an animal `kind`.
 */
import {VoxelGrid} from "../../assembly/grid.js";
import {ID} from "../../blocks.js";
import {makeNoise, rng, rand01, hash3} from "../../noise.js";
import {Frame, blockId, facingTo} from "./frame.js";
import {makeShape} from "./shape.js";
import {planIsland, padHeights, FARM, HARBOUR} from "./plan.js";
import {timberHouse, shopHouse, inn, stable, farmhouse, barn, cottage, PLASTERS, SLATE_ROOFS, mix} from "./houses.js";
import {field, orchard, pen, haystack, lampPost, windmill, plaza, road, makeTree} from "./farm.js";
import {gatehouse, pier, airship} from "./harbour.js";

/** Rows of grass-over-dirt: dirt layers under the grass, minimum thickness of rock (blocks) at any column. */
const DIRT_LAYERS = 3, MIN_THICK = 2;
/** Rock: noise scale (blocks), gravel and moss thresholds, moss depth and rim share, ore chance; below DEEP_DEPTH blocks under the top the rock is slate and deep stone. */
const ROCK_SCALE = 5, GRAVEL_BELOW = -0.6, MOSS_ABOVE = 0.3, MOSS_DEPTH = 10, MOSS_RIM = 0.65, ORE_CHANCE = 0.01, DEEP_DEPTH = 26;
/** Hanging roots: chance per underside cell, length range (blocks); a drip of water falls from every DRIP_STEP-th cell. */
const ROOT_CHANCE = 0.04, ROOT_MIN = 2, ROOT_RANGE = 6, DRIP_STEP = 17;
/** Rows the tallest building may reach above the top row, and rows an assembly grid holds (assembly/grid.js: 128 with a bottom row). */
const BUILD_ROOM = 40, GRID_ROWS = 126;
/** Flowers: chance per free meadow cell; groves: trees per free cell. */
const FLOWER_CHANCE = 0.035, TREE_CHANCE = 0.004;
/** Pillars of the chain brackets under the rim (a block cube of this side) and the fence height round the rim. */
const BRACKET = 3;
/** People: residents of a farmstead, and how many animals the harbour keeps. */
const FARM_FOLK = 2;

/** Pure function. The block id of a rock cell `depth` rows under the top. @example rockBlock(makeNoise(1, "t"), () => 0.5, 0, 0, 0, 5, 0.5) // a stone id */
export function rockBlock(noise, rand, x, y, z, depth, rr) {
  if (depth === 0) return ID.grass;
  if (depth <= DIRT_LAYERS) return ID.dirt;
  const v = noise.n3(x / ROCK_SCALE, y / ROCK_SCALE, z / ROCK_SCALE);
  if (v < GRAVEL_BELOW) return ID.gravel;
  if (v > MOSS_ABOVE && depth < MOSS_DEPTH && rr > MOSS_RIM) return ID.mossy_brick;
  if (rand() < ORE_CHANCE) return ID.iron_ore;
  return depth > DEEP_DEPTH ? (v > 0 ? ID.deepstone : ID.slate) : ID.stone;
}

/**
 * Command. Builds a super island.
 *
 * @param {object} site - from site.js
 * @returns {{grid: VoxelGrid, npcs: object[], drips: number[][], attach: number[][], radius: number, stats: object}}
 *   npcs: {x, y, z, shop: string|null, kind?: string} in local coordinates (y = the row the feet stand on); `attach`: local point where each chain meets the island (same order as `site.chains`)
 */
export function buildSuperIsland(site) {
  const R = site.radius, rand = rng(site.seed ^ 0x2545f491), noise = makeNoise(site.seed, "super-rock");
  const shape = makeShape(site), plan = planIsland(site, shape), topAt = padHeights(shape, plan.pads);
  const reach = shape.reach, tops = new Int16Array(shape.size * shape.size), bottoms = new Int16Array(shape.size * shape.size);
  let lowest = 0, highest = 0;
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    if (!shape.inside(x, z)) continue;
    const top = topAt(x, z), bottom = Math.min(top - MIN_THICK, -shape.depth(x, z)), i = shape.cell(x, z);
    tops[i] = top; bottoms[i] = bottom;
    lowest = Math.min(lowest, bottom); highest = Math.max(highest, top);
  }
  if (highest + BUILD_ROOM - lowest > GRID_ROWS) throw new Error(`super island ${site.key}: ${highest + BUILD_ROOM - lowest} rows do not fit an assembly grid of ${GRID_ROWS}`);
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(lowest - 1));
  const put = (x, y, z, id) => grid.set(x, y, z, blockId(id));
  const top = (x, z) => shape.inside(x, z) ? tops[shape.cell(x, z)] : undefined;
  const isAir = (fr, u, y, v) => { const [x, z] = fr.cell(u, v); return grid.get(x, y, z) === 0; };
  const tree = makeTree(isAir);
  const npcs = [], drips = [];

  // ---- the rock ----
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    if (!shape.inside(x, z)) continue;
    const i = shape.cell(x, z), ht = tops[i], bottom = bottoms[i], rr = shape.rr(x, z);
    for (let y = bottom; y <= ht; y++) put(x, y, z, rockBlock(noise, rand, x, y, z, ht - y, rr));
    if (rand() < ROOT_CHANCE && rr < 0.95) for (let k = 1, n = ROOT_MIN + Math.floor(rand() * ROOT_RANGE); k <= n; k++) put(x, bottom - k, z, "hanging_roots");
    if ((x * 7 + z * 13) % DRIP_STEP === 0 && rr < 0.9) drips.push([x + 0.5, bottom, z + 0.5]);
  }

  // ---- roads: avenues (cobble), lanes from each farm to the nearest avenue (path) ----
  const solid = (x, z) => plan.claim[shape.cell(x, z)] === 1 || (Math.hypot(x, z) <= plan.plaza.radius + 1);
  for (const a of plan.avenues) road(put, (x, z) => top(x, z), (x, z) => solid(x, z) || plan.claim[shape.cell(x, z)] === 3, a.from[0], a.from[1], a.to[0], a.to[1], 3, "cobble");
  const nearestOnAvenue = (x, z) => {
    let best = null;
    for (const a of plan.avenues) {
      const dx = a.to[0] - a.from[0], dz = a.to[1] - a.from[1], t = Math.max(0, Math.min(1, ((x - a.from[0]) * dx + (z - a.from[1]) * dz) / (dx * dx + dz * dz))), p = [a.from[0] + dx * t, a.from[1] + dz * t], d = Math.hypot(p[0] - x, p[1] - z);
      if (!best || d < best.d) best = {p, d};
    }
    return best.p;
  };
  for (const f of plan.farms) { const [tx, tz] = nearestOnAvenue(f.x, f.z); road(put, (x, z) => top(x, z), (x, z) => solid(x, z) || plan.claim[shape.cell(x, z)] === 3, f.x, f.z, tx, tz, 2, "path"); }

  // ---- the market square ----
  plaza((x, y, z, key) => put(x, y, z, key), plan.plaza.radius, plan.plaza.level);

  // ---- the twelve houses of the ring ----
  const frame = (x, z, facing) => new Frame(put, x, z, facing);
  for (const h of plan.houses) {
    const fr = frame(h.x, h.z, h.facing), wall = PLASTERS[h.wall % PLASTERS.length], roof = SLATE_ROOFS[h.roof % SLATE_ROOFS.length], hw = (h.w - 1) / 2;
    let built;
    if (h.kind === "inn") built = inn(fr, {level: h.level});
    else if (h.kind === "stable") built = stable(fr, {level: h.level, w: h.w, d: h.d});
    else built = shopHouse(fr, {level: h.level, w: h.w, d: h.d, floors: h.floors, shop: h.kind, wall, roof});
    const [lx, lz] = fr.cell(hw + 1, -3); lampPost(put, lx, h.level, lz);
    if (built.keeper) { const p = fr.stand(built.keeper.u, built.keeper.v); npcs.push({x: p.x, y: built.keeper.y, z: p.z, shop: h.kind === "inn" ? "tavern" : h.kind === "stable" ? "pets" : h.kind}); }
    for (const s of built.stalls ?? []) { const p = fr.stand(s.u, s.v); npcs.push({x: p.x, y: s.y, z: p.z, shop: null, kind: "horse"}); }
  }

  // ---- the gate and the harbour ----
  { const g = plan.gate, fr = frame(g.x, g.z, g.facing); gatehouse(fr, g.level); const p = fr.stand(0, 6); npcs.push({x: p.x, y: g.level + 1, z: p.z, shop: null}); }
  let crew = [];
  {
    const h = plan.harbour, fr = frame(h.x, h.z, h.facing);
    pier(fr, h.level);
    const stripes = [["red", "white"], ["blue", "white"]];
    [-1, 1].forEach((side, k) => { const ship = airship(fr, h.level, side, stripes[k]); const p = fr.stand(ship.crew.u, ship.crew.v); crew.push({x: p.x, y: ship.crew.y, z: p.z, shop: null}); });
    const p = fr.stand(0, 2); crew.push({x: p.x, y: h.level + 1, z: p.z, shop: "provisions"});
    npcs.push(...crew);
  }

  // ---- windmills ----
  for (const m of plan.mills) windmill(frame(m.x, m.z, m.facing), m.level);

  // ---- farmsteads ----
  const sub = (fr, u, v) => { const [x, z] = fr.cell(u, v); return frame(x, z, fr.facing); };
  for (const f of plan.farms) {
    const fr = frame(f.x, f.z, f.facing), L = f.level;
    for (let u = -FARM.hw; u <= FARM.hw; u++) fr.put(u, L, -1, "path");
    farmhouse(sub(fr, FARM.houseU, 0), {level: L, wall: PLASTERS[f.seed % PLASTERS.length]});
    barn(sub(fr, FARM.barnU, 0), {level: L, w: FARM.barnW, d: FARM.barnD});
    for (let du = -1; du <= 1; du++) for (let dv = 3; dv <= 5; dv++) fr.put(du, L + 1, dv, du === 0 && dv === 4 ? 0 : "stone_brick"); // a well: a ring of stone
    fr.put(0, L, 4, "polished"); haystack(fr, L, 4, 12); haystack(fr, L, 8, 13);
    const [lx, lz] = fr.cell(0, -2); lampPost(put, lx, L, lz);
    for (let k = 0; k < FARM_FOLK; k++) { const p = fr.stand(-9 + k * 3, -2); npcs.push({x: p.x, y: L + 1, z: p.z, shop: k === 0 ? "greengrocer" : null}); }
    const animals = pen(fr, L, FARM.pen[0], FARM.pen[1], FARM.pen[2], FARM.pen[3], 4);
    for (const a of animals) { const p = fr.stand(a.u, a.v); npcs.push({x: p.x, y: a.y, z: p.z, shop: null, kind: f.animals}); }
    const v0 = FARM.yard, v1 = FARM.yard + f.length;
    if (f.kind === "field") { field(fr, L, -FARM.hw + 1, FARM.hw - 1, v0, v1, f.seed); const p = fr.stand(0, v0 + 3); npcs.push({x: p.x, y: L + 1, z: p.z, shop: null}); }
    else orchard(fr, L, -FARM.hw + 1, FARM.hw - 1, v0, v1, f.seed, tree);
  }
  for (const p of plan.pastures) {
    const fr = frame(p.x, p.z, p.facing);
    for (const a of pen(fr, p.level, 0, 14, 0, 10, p.count)) { const s = fr.stand(a.u, a.v); npcs.push({x: s.x, y: a.y, z: s.z, shop: null, kind: p.animals}); }
  }

  // ---- the gate pillars, the rim fence, brackets for the chains ----
  const attach = site.chains.map(c => [...c.attach]);
  const gateDir = [Math.cos(plan.gate.angle), Math.sin(plan.gate.angle)];
  {
    let edge = R * 1.3;
    while (edge > 0 && shape.rr(Math.round(gateDir[0] * edge), Math.round(gateDir[1] * edge)) > 1) edge -= 0.25;
    const x = Math.round(gateDir[0] * edge), z = Math.round(gateDir[1] * edge), ht = top(x, z) ?? plan.gate.level;
    attach[0] = [gateDir[0] * (edge + 0.6), ht + 0.8, gateDir[1] * (edge + 0.6)];
  }
  site.chains.forEach((c, i) => {
    if (c.climb) return;
    const [ax, ay, az] = attach[i], x = Math.round(ax), y = Math.round(ay), z = Math.round(az);
    for (let dx = -1; dx <= 0; dx++) for (let dz = -1; dz <= 0; dz++) for (let dy = -1; dy <= 0; dy++) put(x + dx, y + dy, z + dz, "basalt_brick");
    for (let dx = -BRACKET; dx <= BRACKET - 1; dx++) for (let dz = -BRACKET; dz <= BRACKET - 1; dz++) if (shape.inside(x + dx, z + dz)) { const b = bottoms[shape.cell(x + dx, z + dz)]; if (b <= y && b >= y - 6) put(x + dx, b, z + dz, "basalt_brick"); }
  });
  const gateAt = (x, z) => Math.hypot(x - plan.gate.x, z - plan.gate.z) <= 5;
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    if (!shape.inside(x, z) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !shape.inside(x + dx, z + dz))) continue;
    const ht = tops[shape.cell(x, z)];
    if (gateAt(x, z) || nearHarbour(plan, x, z)) continue;
    if (grid.get(x, ht + 1, z) === 0) put(x, ht + 1, z, "fence");
  }

  // ---- trees, flowers and the odd resident on free meadow ----
  const flowers = ["flower_sunpoppy", "flower_bluebell", "flower_pinkwhorl"];
  for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
    if (!shape.inside(x, z) || shape.rr(x, z) > 0.93 || plan.claim[shape.cell(x, z)] !== 0 || Math.hypot(x, z) <= plan.plaza.radius + 1) continue;
    const ht = tops[shape.cell(x, z)], h = rand01(hash3(site.seed, x, z, 4));
    if (grid.get(x, ht, z) !== ID.grass || grid.get(x, ht + 1, z) !== 0) continue;
    if (h < TREE_CHANCE) tree(frame(x, z, 0), 0, ht, 0, h < TREE_CHANCE / 4, 4 + Math.floor(h * 1000) % 3);
    else if (h < FLOWER_CHANCE) put(x, ht + 1, z, flowers[Math.floor(h * 1000) % flowers.length]);
  }
  return {grid, npcs, drips, attach, radius: R, stats: {plan, lowest, highest, blocks: grid.count}};
}

/** Pure function. Whether a cell is in the harbour's opening in the rim fence: the quay's width along the pier. */
function nearHarbour(plan, x, z) {
  const h = plan.harbour, fr = new Frame(() => {}, h.x, h.z, h.facing), [x0, z0, x1, z1] = fr.rect(-HARBOUR.pierHalf - 3, -HARBOUR.quayBack, HARBOUR.pierHalf + 3, HARBOUR.pierOut);
  return x >= x0 && x <= x1 && z >= z0 && z <= z1;
}
