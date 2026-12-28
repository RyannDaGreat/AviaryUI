/**
 * The plan of a Deep Mine: where it stands (natural kind `deepmine`, on high dry ground), its levelled pad, and the parts that draw it. A pure function of the seed and the middle of the
 * cage shaft; the kit (ground level S, levels N, the depth of each level's face) is made once per plan and every part draws from it into the one column it is given (decorate.js slab
 * independence: nothing reads another column). Geometry in layout.js, the dressing by depth in themes.js, the workings in underground.js and stopes.js, the cage and headframe in
 * shaft.js, the works on the surface in surface.js.
 */
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {median, growRect, levelTerrain, Y_MAX} from "../structures/kit.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {rectTarget} from "../fleet/base_site.js";
import {MIN_GROUND, levelCount, faceDepth, allRails, slopeLine} from "./layout.js";
import {drawUnderground, undergroundRect, boxes} from "./underground.js";
import {drawCage, drawHeadframe, FRAME} from "./shaft.js";
import {drawSurface, drawCart, faceCell} from "./surface.js";

/** Cell size, margin from the cell edge, chance per cell, tries per cell, salt. A Deep Mine is a place to visit but not a rare one: ordinary mines are everywhere there are hills. */
export const GRID = {cell: 900, margin: 90, chance: 0.5, tries: 16, salt: 7992};
/** The levelled pad: flat part [x0, z0, x1, z1] in offsets from the shaft's middle (it holds the yard, the headframe, the office and the fan house), and the skirt that blends it back into the land. */
export const PAD = {rect: [-58, -20, 8, 16], blend: 12};
/** Ground samples over the pad (offsets), the most the ground may differ over them, the clearance kept from other sites, the most the pad is built up above the ground when the land is lower than the shaft needs. */
const SAMPLES = {x: [-52, -34, -16, 0, 6], z: [-16, 0, 14]}, SPREAD = 14, CLEARANCE = 10, RAISE_MAX = 4;
/** Earlier kinds the Deep Mine keeps clear of (the Mine Shaft Colony too: they are two takes on one thing and do not stand side by side). */
const BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "road", "farm", "camp", "homestead", "library", "undermere", "giantland", "keep", "mine", "mineshaft", "lattice", "wonder", "vault", "works", "testlab", "vignette", "secret", "story", "wizard", "army_camp", "police_station", "gun_shop", "checkpoint", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "pier", "portal_shrine", "beacon", "gate_ruin", "dinoland"];
/** The highest ground a site may stand on: the headframe must fit under the top of the world (kit.js Y_MAX). */
export const MAX_GROUND = Y_MAX - FRAME.height - 2;
/** Blocks of air cleared over the pad above the headframe's top. */
const CLEAR_MARGIN = 4;

/**
 * Pure function. The offsets rectangle [x0, z0, x1, z1] moved to the world at (cx, cz). @example world([-1, -2, 3, 4], 10, 20) // [9, 18, 13, 24]
 */
const world = ([x0, z0, x1, z1], cx, cz) => [cx + x0, cz + z0, cx + x1, cz + z1];

/**
 * Query. The plan of the Deep Mine whose cage shaft is at (cx, cz) on ground level S.
 *
 * @param {object} gen @param {number} cx @param {number} cz @param {number} S
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], S: number}}
 */
export function planDeepMine(gen, cx, cz, S) {
  const {seed} = gen, N = levelCount(S), faces = Array.from({length: N}, (_, k) => faceDepth(seed, cx, cz, k + 1));
  const kit = {cx, cz, S, N, seed, faces, boxes: boxes(S, N), rails: allRails(S, N, k => faces[k - 1]), slope: slopeLine(S)}; // made once per plan: the columns that draw it only read them
  const flat = world(PAD.rect, cx, cz), skirt = growRect(flat, PAD.blend), under = world(undergroundRect(S, N), cx, cz);
  const full = [Math.min(skirt[0], under[0]), Math.min(skirt[1], under[1]), Math.max(skirt[2], under[2]), Math.max(skirt[3], under[3])];
  const part = (rect, draw) => ({rect, draw: b => draw(b, kit)});
  const cartPart = i => { const [fx, fz] = faceCell(kit, i); return {rect: growRect([fx, fz, fx, fz], 1), draw: b => drawCart(b, kit, i)}; };
  return {
    kind: "deepmine", rect: full, surface: skirt, flat, centre: [cx, cz], S, kit,
    parts: [
      {rect: skirt, draw: b => levelTerrain(b, rectTarget(...flat, S, PAD.blend), FRAME.height + CLEAR_MARGIN)},
      part(under, drawUnderground),
      part(world([-4, -4, 2, 4], cx, cz), drawCage), part(world([-6, -4, 5, 4], cx, cz), drawHeadframe),
      part(world([-52, -18, -5, 8], cx, cz), drawSurface),
      ...Array.from({length: N}, (_, k) => cartPart(k + 1)),
    ],
  };
}

/** Query. Ground samples (surface y) over the pad, or null when any is bay, canyon, island, landmark or near the sea. */
function heightsOver(gen, x, z) {
  const ys = [];
  for (const dz of SAMPLES.z) for (const dx of SAMPLES.x) {
    const p = gen.profile(x + dx, z + dz);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm) return null;
    const y = gen.surfaceY(x + dx, z + dz);
    if (y < SEA + 2) return null;
    ys.push(y);
  }
  return ys;
}

/** Query. The plan of a grid cell, or null. */
function planNaturalDeepMine(gen, ix, iz, near) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt));
  if (rnd() >= GRID.chance) return null;
  const span = GRID.cell - 2 * GRID.margin;
  for (let t = 0; t < GRID.tries; t++) {
    const x = ix * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1)), z = iz * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1));
    if (gen.surfaceY(x, z) < MIN_GROUND - RAISE_MAX - SPREAD) continue; // the middle is one of the samples: with a spread of at most SPREAD the median cannot reach the least ground the shaft needs (saves most of the tries on low land)
    const ys = heightsOver(gen, x, z);
    if (!ys || Math.max(...ys) - Math.min(...ys) > SPREAD) continue;
    const S = Math.max(median(ys), MIN_GROUND);
    if (median(ys) < MIN_GROUND - RAISE_MAX || S > MAX_GROUND) continue;
    const plan = planDeepMine(gen, x, z, S), wide = growRect(plan.surface, CLEARANCE); // the workings lie under rock: only the pad and its skirt must be clear
    if (BLOCKERS.some(kind => near(kind, wide).length) || touchesFixedSiteIn(gen.seed, wide)) continue;
    return plan;
  }
  return null;
}

/** The natural kind (structures/kinds.js). */
export const DEEPMINE_KIND = {name: "deepmine", cell: GRID.cell, plan: planNaturalDeepMine};

/** Query. The plan of a forced `deepmine` request {x, z, S?}: the ground level is read at the spot (the pad is levelled to it) and raised to the least the shaft needs. */
export const forcedDeepMine = (gen, req) => planDeepMine(gen, req.x, req.z, Math.max(MIN_GROUND, Math.min(MAX_GROUND, req.S ?? gen.surfaceY(req.x, req.z))));

