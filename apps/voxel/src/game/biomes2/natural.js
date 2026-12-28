/**
 * Structure kinds of biomes2 for structures/kinds.js: the natural `keep` (Vesper Keep, one in about every second 520 block cell,
 * on high flat dry ground away from towns), the underground `mine` (Brightpick Mine) and `lattice` (the Halcyon Lattice station), and the
 * forced requests `{kind: "keep" | "mine" | "lattice", x, z}` used by demos.
 */
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {median, growRect} from "../structures/kit.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {planKeep, KEEP_MIN_GROUND, KEEP_SPREAD} from "./keep.js";
import {planMine, MINE_FLOOR, MINE_COVER, HEADFRAME_REACH} from "./mine.js";
import {planLattice, LATTICE_GROUND} from "./lattice.js";

/** Cell size, margin (the plan reaches 64 blocks south and 42 on the other sides), chance per cell, site tries per cell, hash salt. */
const KEEP = {cell: 520, margin: 70, chance: 0.5, tries: 14, salt: 7700};
/** The mine: cell 480, ground over its floor, rings of ground samples. The lattice: cell 640, rings. Both lie underground, so any dry ground that is high enough will do. */
const MINE = {cell: 480, margin: 56, chance: 0.6, tries: 10, salt: 7900, rings: [24, 44]};
const LATTICE = {cell: 640, margin: 80, chance: 0.4, tries: 12, salt: 7950, rings: [40, 64]};
/** Ground sample rings (radius in blocks) under the keep. */
const RINGS = [16, 32];
/** Biomes a keep never stands in. */
const AVOID = [BIOME.BAY, BIOME.PEAKS, BIOME.SINKHOLE, BIOME.CRATER, BIOME.OASIS, BIOME.GLADE, BIOME.MOONSPORE];
/** Earlier kinds a keep keeps clear of, and the clearance (blocks). */
const BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town"], CLEARANCE = 8;
/** Earlier kinds whose buildings the mine's headframe must not stand in (the Library of Ages stood on the first demo mine), (mine.js HEADFRAME_REACH is the headframe's reach). */
const SURFACE_KINDS = ["library", "undermere", "lshrine", "farm", "camp", "homestead", "village", "tower", "ruin", "bridge", "city", "town", "airport", "luckymile"];

/**
 * Query. Surface heights on a centre plus rings of eight points when all are dry land, else null.
 * @param {object} gen @param {number} x @param {number} z
 */
function heightsAround(gen, x, z, rings = RINGS) {
  const ys = [];
  for (const [dx, dz] of [[0, 0], ...rings.flatMap(r => Array.from({length: 8}, (_, i) => [Math.round(Math.cos(i * Math.PI / 4) * r), Math.round(Math.sin(i * Math.PI / 4) * r)]))]) {
    const p = gen.profile(x + dx, z + dz);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm) return null;
    const y = gen.surfaceY(x + dx, z + dz);
    if (y < SEA + 2) return null;
    ys.push(y);
  }
  return ys;
}

/** Query. The keep plan of a grid cell, or null. */
function planNaturalKeep(gen, ix, iz, near) {
  const rnd = rng(hash3(gen.seed, ix, iz, KEEP.salt));
  if (rnd() >= KEEP.chance) return null;
  const span = KEEP.cell - 2 * KEEP.margin;
  for (let t = 0; t < KEEP.tries; t++) {
    const x = ix * KEEP.cell + KEEP.margin + Math.floor(rnd() * (span + 1)), z = iz * KEEP.cell + KEEP.margin + Math.floor(rnd() * (span + 1));
    if (AVOID.includes(gen.profile(x, z).biome)) continue;
    const ys = heightsAround(gen, x, z);
    if (!ys || Math.min(...ys) < KEEP_MIN_GROUND || Math.max(...ys) - Math.min(...ys) > KEEP_SPREAD) continue;
    const plan = planKeep(gen, x, z, median(ys));
    if (BLOCKERS.some(kind => near(kind, growRect(plan.rect, CLEARANCE)).length)) continue;
    return plan;
  }
  return null;
}

/**
 * Query. The plan of an underground structure cell: a random site in the cell whose ground is dry and at least `minGround` high all round,
 * clear of keeps (the keep's dungeon lies at the same depths), of `blockers` (whole plans) and of `surfaceKinds` and the fixed sites (only the shaft mouth, HEADFRAME_REACH around it). Null when no site fits.
 */
function planUnderground(cfg, minGround, build, gen, ix, iz, near, blockers, surfaceKinds = []) {
  const rnd = rng(hash3(gen.seed, ix, iz, cfg.salt));
  if (rnd() >= cfg.chance) return null;
  const span = cfg.cell - 2 * cfg.margin;
  for (let t = 0; t < cfg.tries; t++) {
    const x = ix * cfg.cell + cfg.margin + Math.floor(rnd() * (span + 1)), z = iz * cfg.cell + cfg.margin + Math.floor(rnd() * (span + 1));
    if (gen.profile(x, z).biome === BIOME.BAY) continue;
    const ys = heightsAround(gen, x, z, cfg.rings);
    if (!ys || Math.min(...ys) < minGround) continue;
    const plan = build(gen, x, z, ys);
    if (["keep", ...blockers].some(kind => near(kind, growRect(plan.rect, CLEARANCE)).length)) continue;
    const mouth = [x - HEADFRAME_REACH, z - HEADFRAME_REACH, x + HEADFRAME_REACH, z + HEADFRAME_REACH];
    if (surfaceKinds.some(kind => near(kind, mouth).length) || surfaceKinds.length && touchesFixedSiteIn(gen.seed, mouth)) continue; // a fixed site (a carrier berth, a castle) cannot see this plan
    return plan;
  }
  return null;
}

export const BIOMES2_NATURAL = [
  {name: "keep", cell: KEEP.cell, plan: planNaturalKeep},
  {name: "mine", cell: MINE.cell, plan: (gen, ix, iz, near) => planUnderground(MINE, MINE_FLOOR + MINE_COVER, (g, x, z) => planMine(g, x, z, g.surfaceY(x, z)), gen, ix, iz, near, [], SURFACE_KINDS)},
  {name: "lattice", cell: LATTICE.cell, plan: (gen, ix, iz, near) => planUnderground(LATTICE, LATTICE_GROUND, (g, x, z) => planLattice(g, x, z), gen, ix, iz, near, ["mine"])},
];

/** Query. The plan of a forced `keep` request: ground level read at the spot, raised to the least a keep needs. */
export const forcedKeep = (gen, req, ground) => planKeep(gen, req.x, req.z, Math.max(KEEP_MIN_GROUND, ground));

/** Query. The plan of a forced `mine` request (the shaft mouth is the ground at the spot). */
export const forcedMine = (gen, req) => planMine(gen, req.x, req.z, gen.surfaceY(req.x, req.z));

/** Query. The plan of a forced `lattice` request. */
export const forcedLattice = (gen, req) => planLattice(gen, req.x, req.z);
