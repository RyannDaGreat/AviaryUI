/**
 * Dinosaur Valley, a natural structure kind (`dinoland`, structures/kinds.js): a broad green valley of tree ferns, cycads and tall conifers, with a swamp lake of
 * reeds and mud, three tar pits with bones in them, a smoking volcano at the north end, an old fossil skeleton, and dinosaurs of every kind walking about
 * (dinosaurs/creatures.js). It is placed by the seed like any structure: a pure function of the seed and its grid cell.
 *
 * Everything is drawn per world cell from a pure description (`kindAt`, `groundAt`, `volcanoHeight`), so every column that the valley touches draws its own part
 * with no state. Local coordinates (u east, v south) are blocks from the valley's middle. Trees are drawn by the columns round their trunk too, since their crowns
 * cross column borders. Request {kind: "dinoland", x, z}: a forced valley with its middle at (x, z).
 *
 * Glossary: middle = the valley's centre (x, z); L = ground level of the flat valley floor; plateau = the part levelled round the middle; blend = the ramp back to the land.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {levelTerrain} from "../structures/kit.js";
import {survey, groundPoints, medianOf} from "../structures/finds/common.js";
import {DINO_NAMES} from "./creatures.js";
import {OUTPOST, STABLE, ARENA, folkOf, outside, drawFolkBuildings} from "./outpost.js";

/**
 * The grid. `cell`: blocks on a side (the valley stays inside it: margin >= reach). `chance`: share of cells with a valley. `tries`: anchors tried per cell.
 * `away`: least distance from the spawn (the calm lands round it have no big predators: bestiary/zones.js HOME_RADIUS 300, with room round it). `salt`: hash salt.
 */
export const GRID = {cell: 1500, margin: 130, chance: 0.6, tries: 700, away: 450, salt: 8830};
/** Rings of ground samples (blocks from the middle) that must be dry, green and flat; the most the ground may differ over them; the least height over the sea. */
const RINGS = [20, 40, 60], SPREAD = 60, DRY = 3;
/** Biomes a valley never stands in (any sample in one rejects the anchor): open sea, mountains, frost, and the deep holes. Any other land is levelled and repainted with grass. */
const NOT_VALLEY = new Set([BIOME.BAY, BIOME.PEAKS, BIOME.FROST, BIOME.SINKHOLE, BIOME.CRATER, BIOME.MOONSPORE, BIOME.HOLLOW]);
/** The levelled floor: flat out to PLATEAU blocks from the middle (rolling a little), blended into the land over BLEND; plants and trees are cleared CLEAR above it. */
export const FLOOR = {plateau: 42, blend: 16, clear: 16};
/** Half the side of the plan's rectangle: the floor with its blend, and a little more. */
export const REACH = FLOOR.plateau + FLOOR.blend + 4;
/** Rolling hills of the floor: height (blocks) and the wavelengths (blocks) along u and v; they fade out near the volcano, the lake and the pits. */
const ROLL = {height: 2.4, wave: [19, 23]};
/** Blocks over which the rolling floor fades to flat round a feature. */
const FADE = 8;

/** The volcano (local u, v of its middle, base radius, height of the rim, radius of the crater, how far the crater floor lies under the rim). */
export const VOLCANO = {u: 4, v: -27, r: 17, height: 20, crater: 4, bowl: 4};
/** The swamp lake: its middle, radii along u and v, and depth (blocks) at the middle. */
export const LAKE = {u: -24, v: 13, ru: 14, rv: 9, depth: 3};
/** Tar pits: middle (u, v) and radius. */
const PITS = [{u: 20, v: 15, r: 4}, {u: 27, v: 2, r: 3}, {u: 11, v: 29, r: 3}];
/** The cold corner: a patch of snow and packed snow where the ice-age animals live. Middle (u, v) and radius. */
export const ICE = {u: -30, v: -24, r: 11};
/** Nests: middle (u, v). Each is a ring of hay (distance NEST.ring) round NEST.eggs eggs on the floor; the eggs hatch into Buddies (dinosaurs/egg.js). */
const NESTS = [{u: 30, v: 12}, {u: -6, v: 35}, {u: 2, v: 14}];
const NEST = {ring: 2, eggs: [[-1, 0], [1, 0], [0, 1]]};
/** Dig sites: patches of Fossil Seam on the open floor, [u, v] and the patch radius (blocks). The museum: middle (u, v) and half width of its hall, walls this high. */
const DIGS = [[-8, 8], [14, 22], [-20, -8], [34, 2], [-6, -14], [22, 36]], DIG_RADIUS = 1.5;
const MUSEUM = {u: 24, v: -6, half: 4, wall: 4};
/** The fossil skeleton: middle (u, v), the number of rib pairs, the gap between ribs, and the rib height (blocks). It lies along v. */
const FOSSIL = {u: 31, v: -15, ribs: 4, gap: 2, height: 4};
/** Where a visitor from the Places menu stands: this far (blocks) south of the middle, looking north over the valley at the volcano. */
export const VIEW = {back: 36, pitch: -0.1};
/** No hunter (raptor, dilophosaur, tyrant, carnotaurus, spinosaur) lives this close (blocks) to the visitor's spot: a pack of raptors three blocks away killed an unarmed visitor within seconds of arriving. The packs stay at the pits. */
export const ARRIVAL_CALM = 14;
/** No tree stands this close (blocks) to the visitor's spot: a trunk must not block the first view. */
const VIEW_CLEAR = 6;

/** Shares of floor cells (grass, not near a feature) with a plant: small fern, big fern, tree-fern cycad, tall conifer. */
const FLORA = {fern: 0.12, bigFern: 0.035, cycad: 0.0045, conifer: 0.0035};
/** Cycad: trunk height range and crown radius. Conifer: height range and widest ring radius. */
const CYCAD = {trunk: [3, 5], crown: 2}, CONIFER = {height: [10, 16], widest: 3};
/** The widest reach (blocks) of a tree's crown: columns look this far round for trunks. */
const TREE_REACH = Math.max(CYCAD.crown, CONIFER.widest);
/** Share of lake-shore mud cells with a reed or a cattail, and of volcano cells with a vein of magma rock. */
const SHORE_REED = 0.4, MAGMA_VEIN = 0.06;
/** Share of cold corner cells that are ice instead of snow. */
const ICE_SPECK = 0.08;
/** Bone columns standing in a pit's rim: how many, and how tall (blocks). */
const PIT_BONES = {count: 3, height: [2, 4]};

/** Pure function. A clamp to 0..1. @example unit(1.4) // 1 @example unit(-1) // 0 @example unit(0.25) // 0.25 */
const unit = t => Math.max(0, Math.min(1, t));

/**
 * Pure function. How far a floor cell lies from the lake in `e` units: under 1 is water, up to SHORE_E is the muddy shore.
 * @param {number} u - blocks east of the middle @param {number} v - blocks south of the middle
 * @example lakeE(LAKE.u, LAKE.v) // 0 (the middle)
 * @example lakeE(LAKE.u + LAKE.ru, LAKE.v) // 1 (the edge of the water)
 */
export const lakeE = (u, v) => Math.hypot((u - LAKE.u) / LAKE.ru, (v - LAKE.v) / LAKE.rv);
/** Lake-shore ring: out to this `e`. */
const SHORE_E = 1.28;

/**
 * Pure function. The tar pit a cell lies in or on the rim of (within `rim` blocks of its edge), or null.
 * @example pitAt(PITS[0].u, PITS[0].v, 0).r // 5
 * @example pitAt(0, 0, 0) // null
 */
export const pitAt = (u, v, rim) => PITS.find(p => Math.hypot(u - p.u, v - p.v) <= p.r + rim) ?? null;

/**
 * Pure function. Height (blocks over the floor) of the volcano at a cell: 0 outside the cone; a cone that climbs to a rim, then a bowl inside the crater.
 * @example volcanoHeight(VOLCANO.u + VOLCANO.r, VOLCANO.v) // 0
 * @example volcanoHeight(VOLCANO.u + VOLCANO.crater + 1, VOLCANO.v) > 20 // true (near the rim)
 * @example volcanoHeight(VOLCANO.u, VOLCANO.v) === VOLCANO.height - VOLCANO.bowl // true (the floor of the crater)
 */
export function volcanoHeight(u, v) {
  const d = Math.hypot(u - VOLCANO.u, v - VOLCANO.v);
  if (d >= VOLCANO.r) return 0;
  if (d <= VOLCANO.crater) return VOLCANO.height - VOLCANO.bowl;
  return Math.round(VOLCANO.height * unit((VOLCANO.r - d) / (VOLCANO.r - VOLCANO.crater)) ** 0.85);
}

/**
 * Pure function. Blocks from a cell to the nearest feature's edge (volcano, lake, pits): how far the rolling floor has to fade. Negative inside a feature.
 * @example featureGap(0, 0) > 0 // true (the middle is open meadow)
 */
function featureGap(u, v) {
  const lake = (lakeE(u, v) - SHORE_E) * Math.min(LAKE.ru, LAKE.rv), volcano = Math.hypot(u - VOLCANO.u, v - VOLCANO.v) - VOLCANO.r;
  const pits = PITS.map(p => Math.hypot(u - p.u, v - p.v) - p.r - 2);
  return Math.min(lake, volcano, ...pits, Math.hypot(u - FOSSIL.u, v - FOSSIL.v) - FOSSIL.ribs * FOSSIL.gap, Math.hypot(u - ICE.u, v - ICE.v) - ICE.r, ...NESTS.map(n => Math.hypot(u - n.u, v - n.v) - NEST.ring - 2), Math.hypot(u - MUSEUM.u, v - MUSEUM.v) - MUSEUM.half - 3, ...[OUTPOST, STABLE, ARENA].map(o => outside(o, u, v)), ...DIGS.map(([du, dv]) => Math.hypot(u - du, v - dv) - DIG_RADIUS - 2));
}

/**
 * Pure function. Height of the floor over L at a cell: gentle rolling hills that fade to flat round the volcano, the lake, the pits and the fossil.
 * @example floorRise(0, 0) // 0 or a small number: at most ROLL.height
 * @example floorRise(VOLCANO.u, VOLCANO.v) // 0
 */
export const floorRise = (u, v) => Math.round(ROLL.height * Math.sin(u / ROLL.wave[0] * Math.PI * 2) * Math.cos(v / ROLL.wave[1] * Math.PI * 2) * unit(featureGap(u, v) / FADE));

/**
 * Pure function. What a cell is, for drawing: "volcano", "lake", "shore", "ice" (the cold corner), "pit", "rim" (a pit's mud ring) or "floor".
 * @example kindAt(LAKE.u, LAKE.v) // "lake"
 * @example kindAt(PITS[0].u, PITS[0].v) // "pit"
 * @example kindAt(0, 0) // "floor"
 */
export function kindAt(u, v) {
  if (volcanoHeight(u, v) > 0) return "volcano";
  const e = lakeE(u, v);
  if (e < 1) return "lake";
  if (e < SHORE_E) return "shore";
  if (Math.hypot(u - ICE.u, v - ICE.v) <= ICE.r) return "ice";
  const pit = pitAt(u, v, 1.6);
  if (pit) return Math.hypot(u - pit.u, v - pit.v) <= pit.r ? "pit" : "rim";
  return "floor";
}

/** Pure function. A float in 0..1 from a hash of a world cell and a salt. @example cellRand(1, 2, 3, 4) // the same number each time */
const cellRand = (seed, x, z, salt) => (hash3(seed, x, z, salt) >>> 0) / 4294967296;

/** Query (memoized). The valley's blocks of the fossil: [[du, dy, dv, id], ...] in local offsets from its middle, y over the floor. */
const fossilBlocks = (() => {
  let blocks = null;
  return () => {
    if (blocks) return blocks;
    const out = [], H = FOSSIL.height, half = FOSSIL.ribs * FOSSIL.gap / 2;
    for (let k = 0; k < FOSSIL.ribs; k++) {
      const v = Math.round(-half + k * FOSSIL.gap), reach = 3 - Math.abs(k - (FOSSIL.ribs - 1) / 2) * 0.6 | 0;
      for (const s of [-1, 1]) { for (let y = 1; y <= H - 1; y++) out.push([s * (reach + 1), y, v, ID.bone_block]); out.push([s * reach, H, v, ID.bone_block]); }
      out.push([0, H + 1, v, ID.bone_block]);
    }
    for (let v = -half; v <= half; v++) out.push([0, H + 2, Math.round(v), ID.bone_block]); // the spine on top of the arches
    for (let du = -1; du <= 1; du++) for (let dv = 0; dv < 3; dv++) for (let y = 1; y <= 2; y++) out.push([du, y, Math.round(half) + 2 + dv, ID.bone_block]); // the skull
    blocks = out;
    return out;
  };
})();

/**
 * Pure function. The tree a cell holds, or null: a cycad or a conifer with its height, or a small plant "fern" / "bigFern". One roll per cell.
 * @param {number} seed @param {number} x @param {number} z - world cell
 * @returns {{kind: "cycad"|"conifer"|"fern"|"bigFern", h?: number}|null}
 * @example floraAt(1, 0, 0) // null or {kind: ...}: the same each time
 */
export function floraAt(seed, x, z) {
  const r = cellRand(seed, x, z, GRID.salt + 7);
  if (r < FLORA.conifer) return {kind: "conifer", h: CONIFER.height[0] + Math.floor(cellRand(seed, x, z, GRID.salt + 8) * (CONIFER.height[1] - CONIFER.height[0] + 1))};
  if (r < FLORA.conifer + FLORA.cycad) return {kind: "cycad", h: CYCAD.trunk[0] + Math.floor(cellRand(seed, x, z, GRID.salt + 8) * (CYCAD.trunk[1] - CYCAD.trunk[0] + 1))};
  if (r < FLORA.conifer + FLORA.cycad + FLORA.bigFern) return {kind: "bigFern"};
  if (r < FLORA.conifer + FLORA.cycad + FLORA.bigFern + FLORA.fern) return {kind: "fern"};
  return null;
}

/**
 * Command. Draws a tree at a trunk cell: a cycad (a short palm trunk with a fan of leaves) or a conifer (a tall pine with rings of needles that narrow upward).
 * Called for trunks in and around the column, since the crown crosses borders (the builder drops what falls outside).
 */
function drawTree(b, x, y, z, tree) {
  if (tree.kind === "cycad") {
    b.fill(x, y + 1, z, x, y + tree.h, z, ID.palm_log);
    const top = y + tree.h;
    for (let dx = -CYCAD.crown; dx <= CYCAD.crown; dx++) for (let dz = -CYCAD.crown; dz <= CYCAD.crown; dz++) if (Math.abs(dx) + Math.abs(dz) <= CYCAD.crown && (dx || dz)) b.set(x + dx, top, z + dz, ID.palm_leaves);
    b.fill(x - 1, top + 1, z, x + 1, top + 1, z, ID.palm_leaves); b.fill(x, top + 1, z - 1, x, top + 1, z + 1, ID.palm_leaves); b.set(x, top + 2, z, ID.palm_leaves);
    return;
  }
  b.fill(x, y + 1, z, x, y + tree.h, z, ID.pine_log);
  const rings = tree.h - 4;
  for (let k = 0; k < rings; k++) {
    const ring = Math.min(CONIFER.widest, 1 + Math.floor((rings - 1 - k) / 3)), yy = y + 4 + k;
    if (k % 2 === 0 || ring === 1) for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) if (Math.abs(dx) + Math.abs(dz) <= ring + (ring > 1 ? 1 : 0) && (dx || dz)) b.set(x + dx, yy, z + dz, ID.pine_leaves);
  }
  b.set(x, y + tree.h + 1, z, ID.pine_leaves);
}

/**
 * Command. Draws one column of the valley's features: the volcano, the lake with its mud shore and reeds, the tar pits, the fossil, and the plants of the floor.
 * Every decision is a pure function of the world cell, so columns agree. The floor is already levelled (`levelTerrain` of the plan's first part), so
 * the ground of a cell is exactly L + `floorRise`.
 */
function drawFeatures(b, site) {
  const {x: mx, z: mz, L, seed} = site, reachCell = FLOOR.plateau;
  for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) {
    const u = x - mx, v = z - mz;
    if (Math.hypot(u, v) > reachCell) continue;
    const g = L + floorRise(u, v), kind = kindAt(u, v);
    if (kind === "volcano") {
      const h = volcanoHeight(u, v), d = Math.hypot(u - VOLCANO.u, v - VOLCANO.v);
      for (let k = 1; k <= h; k++) {
        const high = k / VOLCANO.height, r = cellRand(seed, x * 31 + k, z, GRID.salt + 3);
        b.set(x, g + k, z, k === h ? (d <= VOLCANO.crater ? ID.basalt : high > 0.45 ? ID.basalt : ID.ash) : r < MAGMA_VEIN && high > 0.3 ? ID.magmarock : ID.basalt);
      }
      if (d <= VOLCANO.crater) { b.set(x, g + h, z, ID.basalt); b.set(x, g + h + 1, z, ID.lava_8); } // lava fills the floor of the crater
      continue;
    }
    if (kind === "lake") {
      const e = lakeE(u, v), deep = e < 0.5 ? LAKE.depth : e < 0.8 ? LAKE.depth - 1 : 1;
      b.fill(x, g - deep, z, x, g - deep, z, ID.mud); b.fill(x, g - deep + 1, z, x, g, z, ID.water_8);
      continue;
    }
    if (kind === "shore") {
      b.set(x, g, z, ID.mud);
      const r = cellRand(seed, x, z, GRID.salt + 4);
      if (r < SHORE_REED) b.set(x, g + 1, z, r < SHORE_REED / 2 ? ID.reed : ID.cattail);
      continue;
    }
    if (kind === "floor") b.set(x, g, z, ID.grass); // sand, rock or snow of the land that was levelled: the valley is green
    if (kind === "ice") { b.set(x, g, z, ID.snow); b.set(x, g - 1, z, ID.packedsnow); if (cellRand(seed, x, z, GRID.salt + 10) < ICE_SPECK) b.set(x, g, z, ID.ice); continue; }
    if (kind === "pit") { b.set(x, g, z, ID.basalt); b.set(x, g - 1, z, ID.basalt); continue; }
    if (kind === "rim") { b.set(x, g, z, ID.mud); continue; }
  }
  // the plants of the open floor: every trunk in reach of this column is judged by its own cell, so crowns match across borders
  for (let z = b.z0 - TREE_REACH; z <= b.z1 + TREE_REACH; z++) for (let x = b.x0 - TREE_REACH; x <= b.x1 + TREE_REACH; x++) {
    const u = x - mx, v = z - mz;
    if (Math.hypot(u, v) > reachCell || kindAt(u, v) !== "floor") continue;
    const flora = floraAt(seed, x, z);
    if (!flora) continue;
    if (flora.kind !== "fern" && flora.kind !== "bigFern" && (featureGap(u, v) < 2 || Math.hypot(u, v - VIEW.back) < VIEW_CLEAR)) continue;
    const g = L + floorRise(u, v);
    if (flora.kind === "fern") b.set(x, g + 1, z, ID.fern);
    else if (flora.kind === "bigFern") b.set(x, g + 1, z, ID.fern_big);
    else drawTree(b, x, g, z, flora);
  }
  // the nests: a ring of hay bales round the eggs
  for (const n of NESTS) for (let dv = -NEST.ring; dv <= NEST.ring; dv++) for (let du = -NEST.ring; du <= NEST.ring; du++) {
    const x = mx + n.u + du, z = mz + n.v + dv;
    if (Math.max(Math.abs(du), Math.abs(dv)) === NEST.ring && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) b.set(x, L + floorRise(n.u + du, n.v + dv) + 1, z, ID.hay_bale);
  }
  // dig sites: a patch of Fossil Seam in the grass
  for (const [du, dv] of DIGS) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = mx + du + dx, z = mz + dv + dz;
    if (Math.hypot(dx, dz) <= DIG_RADIUS && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) { const g = L + floorRise(du + dx, dv + dz); b.set(x, g, z, ID.fo_seam); b.set(x, g - 1, z, ID.fo_seam); }
  }
  drawMuseum(b, site);
  drawFolkBuildings(b, site);
  // bones standing in the rim of each tar pit, and the fossil
  PITS.forEach((p, i) => {
    for (let k = 0; k < PIT_BONES.count; k++) {
      const a = (k / PIT_BONES.count + cellRand(seed, i, k, GRID.salt + 5)) * Math.PI * 2, bu = Math.round(p.u + Math.cos(a) * (p.r + 1)), bv = Math.round(p.v + Math.sin(a) * (p.r + 1));
      const h = PIT_BONES.height[0] + Math.floor(cellRand(seed, bu, bv, GRID.salt + 6) * (PIT_BONES.height[1] - PIT_BONES.height[0] + 1)), g = L + floorRise(bu, bv);
      if (bu + mx >= b.x0 && bu + mx <= b.x1 && bv + mz >= b.z0 && bv + mz <= b.z1) b.fill(mx + bu, g + 1, mz + bv, mx + bu, g + h, mz + bv, ID.bone_block);
    }
  });
  for (const [du, dy, dv, id] of fossilBlocks()) b.set(mx + FOSSIL.u + du, L + floorRise(FOSSIL.u, FOSSIL.v) + dy, mz + FOSSIL.v + dv, id);
}

/** Command. The museum: a small stone-brick hall with a door in the south wall, a lantern, three Mounted Skeletons inside and a flat roof. Drawn per column from world cells only. */
function drawMuseum(b, site) {
  const {u, v, half, wall} = MUSEUM, x0 = site.x + u - half, z0 = site.z + v - half, x1 = site.x + u + half, z1 = site.z + v + half, g = site.L + floorRise(u, v);
  const inCol = (x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!inCol(x, z)) continue;
    const edge = x === x0 || x === x1 || z === z0 || z === z1, door = z === z1 && Math.abs(x - (site.x + u)) <= 1;
    b.set(x, g, z, ID.stone_brick); // the floor
    for (let k = 1; k <= wall; k++) b.set(x, g + k, z, edge && !(door && k <= 3) ? (k === 2 && !door && (x + z) % 3 === 0 ? ID.glass : ID.stone_brick) : 0);
    b.set(x, g + wall + 1, z, ID.stone_brick); // the roof
  }
  const at = (du, dv) => [site.x + u + du, site.z + v + dv];
  for (const [du, dv] of [[-2, -2], [2, -2], [0, 0]]) { const [x, z] = at(du, dv); if (inCol(x, z)) b.set(x, g + 1, z, ID.fo_mount); }
  const [lx, lz] = at(0, 2); if (inCol(lx, lz)) b.set(lx, g + wall, lz, ID.lantern);
}

/**
 * Residents: [kind, local u, local v, count, how far they scatter (blocks)]. They spread over the floor away from the volcano, the lake and the pits. The long-necks and
 * the duck-bills stand near the way in so that a visitor sees dinosaurs at once; the big biped stays toward the volcano and the raptors by the pits.
 */
const RESIDENTS = [
  ["longneck", -4, 7, 2, 6], ["longneck", 15, -5, 1, 4], ["duckbill", 3, 19, 5, 4], ["duckbill", -13, -5, 3, 4], ["threehorn", -9, -7, 2, 4], ["threehorn", 16, 10, 2, 3],
  ["plateback", 8, -4, 1, 3], ["plateback", -8, 26, 2, 3], ["tyrant", 16, -10, 1, 2], ["tyrant", -14, -16, 1, 2], ["raptor", 14, 4, 4, 3], ["raptor", 9, 17, 3, 3],
  ["pteranodon", 0, 0, 3, 25], ["plesiosaur", LAKE.u, LAKE.v, 2, 4],
  ["ankylosaur", 0, -3, 2, 3], ["ankylosaur", -10, -12, 1, 3], ["spinosaur", -5, 16, 1, 3], ["dilophosaur", 16, -9, 2, 3], ["dilophosaur", 4, 10, 1, 3],
  ["compsognathus", 8, 14, 7, 4], ["compsognathus", -16, -2, 6, 4], ["mammoth", ICE.u, ICE.v, 2, 5], ["sabretooth", ICE.u + 3, ICE.v + 3, 1, 4],
  ["pachycephalosaur", -2, 24, 4, 4], ["carnotaurus", 17, 35, 1, 2], ["quetzalcoatlus", 0, 0, 2, 30], ["mosasaur", LAKE.u - 6, LAKE.v + 2, 1, 1],
  ["dragonfly", LAKE.u, LAKE.v, 3, 8], ["dragonfly", 10, 20, 2, 8], ["ammonite", LAKE.u, LAKE.v, 4, 5],
];
/** Where each kind that does not live on the open floor is placed: the swimmers in the lake, the flyers in the air (at this height over the floor), the cold animals in the cold corner. */
const WATER_KINDS = ["plesiosaur", "ammonite", "mosasaur"], AIR_HEIGHT = {pteranodon: 14, dragonfly: 4, quetzalcoatlus: 22}, COLD_KINDS = ["mammoth", "sabretooth"];

/** Tries a resident gets to find a free cell of the right kind before the scatter gives up (a kind scatters over a few blocks, so most land at once). */
const PLACE_TRIES = 40;

/** Pure function. The spawn points of a site: [{kind, x, y, z}] (x, z are cell middles), placed by a seeded scatter. @example residentsOf({x: 0, z: 0, L: 60, seed: 1}).length > 10 // true */
export function residentsOf(site) {
  const eggs = NESTS.flatMap(n => NEST.eggs.map(([du, dv]) => ({kind: "dinoegg", x: site.x + n.u + du + 0.5, z: site.z + n.v + dv + 0.5, y: site.L + floorRise(n.u + du, n.v + dv) + 1})));
  const r = rng(hash3(site.seed, site.x, site.z, GRID.salt + 9)), out = [], taken = new Set();
  for (const [kind, u0, v0, count, scatter] of RESIDENTS) for (let k = 0; k < count; k++) {
    let u = u0, v = v0;
    for (let t = 0; t < PLACE_TRIES; t++) { // a cell of the right kind and not taken: water for the swimmer, open floor for the rest
      u = Math.round(u0 + (r() * 2 - 1) * scatter); v = Math.round(v0 + (r() * 2 - 1) * scatter);
      const here = kindAt(u, v);
      if (!taken.has(`${u},${v}`) && (WATER_KINDS.includes(kind) ? here === "lake" && lakeE(u, v) < 0.6 : kind in AIR_HEIGHT || (COLD_KINDS.includes(kind) ? here === "ice" : here === "floor" && featureGap(u, v) > 3))) break;
    }
    taken.add(`${u},${v}`);
    const g = site.L + floorRise(u, v);
    out.push({kind, x: site.x + u + 0.5, z: site.z + v + 0.5, y: AIR_HEIGHT[kind] ? g + AIR_HEIGHT[kind] : WATER_KINDS.includes(kind) ? g - 1 : g + 1});
  }
  return [...out, ...eggs];
}

/** Pure function. The levelling target of the floor: L plus the rolling rise inside the plateau, blended into the land. @example floorTarget({x: 0, z: 0, L: 60})(0, 0, 70) // 60 */
export const floorTarget = site => (x, z, g) => {
  const u = x - site.x, v = z - site.z, d = Math.hypot(u, v);
  if (d >= FLOOR.plateau + FLOOR.blend) return null;
  const base = site.L + floorRise(u, v);
  if (d <= FLOOR.plateau) return base;
  const t = (d - FLOOR.plateau) / FLOOR.blend, s = t * t * (3 - 2 * t);
  return Math.round(base + (g - base) * s);
};

/**
 * Query. The structure plan of a site: first the floor is levelled, then the features are drawn and the residents placed.
 * @param {{x: number, z: number, L: number, seed: number}} site
 * @returns {{rect: number[], parts: object[], kind: string, name: string, centre: number[], radius: number, L: number, view: object}}
 */
export function planDinoland(site) {
  const rect = [site.x - REACH, site.z - REACH, site.x + REACH, site.z + REACH], target = floorTarget(site), residents = [...residentsOf(site), ...folkOf(site)];
  return {
    rect, kind: "dinoland", name: "Dinosaur Valley", centre: [site.x, site.z], radius: FLOOR.plateau, L: site.L,
    view: {x: site.x + 0.5, y: site.L + 1, z: site.z + VIEW.back + 0.5, yaw: 0, pitch: VIEW.pitch}, // south of the middle, looking north at the volcano
    parts: [
      {rect, draw: b => levelTerrain(b, target, FLOOR.clear)},
      {rect, draw: b => { drawFeatures(b, site); for (const s of residents) b.spawn(s.kind, s.x, s.y, s.z, s.role ? {role: s.role} : {}); }},
    ],
  };
}

/** Pure function. Whether a world cell is dry green flat ground for a valley: every ring sampled from the middle out, the first bad one ends the look. Returns the floor level or null. */
function groundLevel(gen, x, z) {
  const ys = [], biomes = new Set();
  for (let k = 0; k <= RINGS.length; k++) {
    const part = survey(gen, k === 0 ? [{x, z}] : groundPoints(x, z, [RINGS[k - 1]]).slice(1));
    ys.push(...part.ys); part.biomes.forEach(bio => biomes.add(bio));
    if (part.bad || part.wet > 0 || Math.min(...ys) < SEA + DRY || Math.max(...ys) - Math.min(...ys) > SPREAD || [...biomes].some(bio => NOT_VALLEY.has(bio))) return null;
  }
  return Math.round(medianOf(ys));
}

/**
 * Query. The valley of a grid cell, if it has one: the first anchor of the cell whose ground fits and whose plan `clear` accepts, away from the spawn.
 * @param {object} gen @param {number} ix @param {number} iz
 * @param {(plan: object) => boolean} clear - whether a plan keeps clear of the other structures (always true for none)
 * @returns {{x: number, z: number, L: number, seed: number}|null}
 */
export function siteOfCell(gen, ix, iz, clear = () => true) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt)), span = GRID.cell - 2 * GRID.margin;
  if (rnd() >= GRID.chance) return null;
  for (let t = 0; t < GRID.tries; t++) {
    const x = ix * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1)), z = iz * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1));
    if (Math.hypot(x, z) < GRID.away) continue;
    const L = groundLevel(gen, x, z);
    if (L === null) continue;
    const site = {x, z, L, seed: hash3(gen.seed, x, z, GRID.salt + 1)};
    if (clear(planDinoland(site))) return site;
  }
  return null;
}

/** Structure kinds a valley keeps clear of (all planned before it in structures/kinds.js). */
const KEEP_CLEAR = ["village", "tower", "ruin", "bridge", "city", "town", "farm", "camp", "homestead", "library", "undermere", "keep", "mine", "lattice", "army_camp", "police_station", "gun_shop",
  "checkpoint", "wonder", "vault", "works", "shrine", "vignette", "secret", "story", "wizard", "testlab", "giantland", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "lshrine"];
/** Pure function. Whether two rectangles overlap. @example overlaps([0, 0, 2, 2], [2, 2, 3, 3]) // true */
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** The natural kind for structures/kinds.js: a valley of a grid cell, on an anchor that keeps clear of every settlement and site planned before it. */
export const DINOLAND_KIND = {name: "dinoland", cell: GRID.cell, plan(gen, ix, iz, near) {
  const clear = plan => !KEEP_CLEAR.some(k => near(k, plan.rect).some(p => (p.parts ?? [p]).some(part => overlaps(part.rect ?? p.rect, plan.rect))));
  const site = siteOfCell(gen, ix, iz, clear);
  return site && planDinoland(site);
}};

/** Query. The forced valley of a request {x, z}: the middle at (x, z), the floor at the ground there. */
export function forcedDinoland(gen, req) {
  return planDinoland({x: req.x, z: req.z, L: Math.max(SEA + DRY, gen.surfaceY(req.x, req.z)), seed: hash3(gen.seed, req.x, req.z, GRID.salt + 1)});
}

/** Every creature key a valley holds, for the World Profile's check. */
export const RESIDENT_KINDS = [...new Set([...RESIDENTS.map(r => r[0]), "dinoegg"])];
if (RESIDENT_KINDS.some(k => !DINO_NAMES.includes(k))) throw new Error("dinosaurs/site.js: a resident kind has no creature in dinosaurs/creatures.js");
