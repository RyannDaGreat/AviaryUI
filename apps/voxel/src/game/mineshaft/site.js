/**
 * The plan of a Mine Shaft Colony: where it stands (natural kind `mineshaft`, rare, on high dry flat ground), its levelled pad, and the parts that draw it. A pure function of the
 * seed and the middle: the kit (surface S, the cart route, tunnel lengths) is computed once per plan and every part draws from it into one column (draw.js, level.js, camp.js).
 */
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {median, growRect, rectsOverlap, levelTerrain, Y_MAX} from "../structures/kit.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {claimedBy, footprintOf} from "../structures/claims.js";
import {routeTrack} from "../rails/lay.js";
import {rectTarget} from "../fleet/base_site.js";
import {MIN_GROUND, LEVELS, HALL, LIFT, FRAME, SHEAVE, floorOf, spiralPath, spiralTarget, tunnelLengths} from "./layout.js";
import {drawWell, drawDocks, drawSpiral, drawHeadframe} from "./draw.js";
import {levelParts, drawLift} from "./level.js";
import {drawCamp, drawPeople} from "./camp.js";

/** Cell size, margin from the cell edge (the plan reaches PAD.rect + PAD.blend), chance per cell, tries per cell, salt. Rare: the colony is a big site and one is a trip. */
export const GRID = {cell: 1200, margin: 70, chance: 0.4, tries: 16, salt: 7990};
/** The levelled pad: flat part [x0, z0, x1, z1] in offsets from the shaft's middle (it holds the camp and the lift tower), and the skirt that blends it back into the land. */
export const PAD = {rect: [-30, -26, 30, 28], blend: 12};
/** Rings (radius) of ground samples round the middle, the most the ground may differ over them, the clearance kept from other sites. */
const RINGS = [16, 30], SPREAD = 14, CLEARANCE = 10;
/** The most the pad is built up above the ground when the land is lower than the shaft needs (the skirt blends the mound into the land over PAD.blend blocks). */
const RAISE_MAX = 4;
/** Rock left over the roof of the first level's tunnels, and the places along a tunnel (share of its length) where the ground over it is looked at. */
const ROCK_COVER = 2, TUNNEL_LOOKS = [0.5, 1];
/** Earlier kinds the colony keeps clear of. */
const BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "road", "farm", "camp", "homestead", "library", "undermere", "giantland", "keep", "mine", "lattice", "wonder", "vault", "works", "testlab", "vignette", "secret", "story", "wizard", "army_camp", "police_station", "gun_shop", "checkpoint", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "pier", "portal_shrine", "beacon", "gate_ruin", "dinoland"];
/** The highest ground a site may stand on: the sheave and its posts must fit under the top of the world (kit.js Y_MAX); and the lowest, MIN_GROUND. */
export const MAX_GROUND = Y_MAX - FRAME.height - SHEAVE.posts - 2;
/** Rail cells after the last station: the track runs on a little and ends in a station of its own (the ride's end). */
const RUN_OUT = 4;
/** Blocks of rock kept in the plan's rect beyond the longest tunnel's face, and of air cleared over the pad above the headframe's top. */
const TUNNEL_MARGIN = 6, CLEAR_MARGIN = 4;

/**
 * Query. The cart route down the spiral: rail pieces and heights for the cells from the top station down to the last level and a few cells beyond. Stations at the top, at each
 * level and at the end; a brake two cells before each level station so the cart arrives slowly.
 *
 * @param {number} S - ground level @returns {{path: number[][], heights: number[], keys: string[], stations: number[]}}
 */
export function spiralRoute(S) {
  const {path, crossings} = spiralPath(), cells = path.slice(0, crossings[crossings.length - 1] + RUN_OUT + 1), {target, fixed, flat} = spiralTarget(S, crossings, cells.length);
  const last = cells.length - 1, special = new Map([[0, "station"], [last, "station"], ...crossings.flatMap(c => [[c, "station"], [c - 2, "brake"]])]);
  return {...routeTrack(cells, {target, fixed, flat, range: [2, S + 2], special}), stations: [0, ...crossings, last]};
}

/**
 * Query. The plan of the colony whose shaft is at (cx, cz) on ground level S.
 *
 * @param {object} gen @param {number} cx @param {number} cz @param {number} S
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], S: number}}
 */
export function planMineshaft(gen, cx, cz, S) {
  const {seed} = gen, lens = [1, 2, 3].map(level => tunnelLengths(seed, cx, cz, level)), kit = {cx, cz, S, seed, lens, route: spiralRoute(S)};
  const [x0, z0, x1, z1] = PAD.rect, flat = [cx + x0, cz + z0, cx + x1, cz + z1], skirt = growRect(flat, PAD.blend);
  const reach = Math.max(...lens.flat()) + HALL.half + TUNNEL_MARGIN, tunnels = [cx + HALL.x0 - 2, cz - reach, cx + LIFT.x + 6, cz + reach]; // the tunnels run north and south from the halls
  const around = r => [cx - r, cz - r, cx + r, cz + r], full = [Math.min(skirt[0], tunnels[0]), Math.min(skirt[1], tunnels[1]), Math.max(skirt[2], tunnels[2]), Math.max(skirt[3], tunnels[3])];
  const part = (rect, draw) => ({rect, draw: b => draw(b, kit)});
  const shaft = around(FRAME.corner + 2), level = n => levelParts(cx, cz, lens, n).map(p => part(p.rect, p.draw));
  const parts = [
    {rect: skirt, draw: b => levelTerrain(b, rectTarget(...flat, S, PAD.blend), FRAME.height + SHEAVE.posts + CLEAR_MARGIN)},
    part(shaft, drawWell), part(shaft, drawDocks), part(shaft, drawSpiral), part(shaft, drawHeadframe), ...[1, 2, 3].flatMap(level),
    part([cx + LIFT.x - 1, cz - 4, cx + LIFT.x + 6, cz + 4], drawLift), part(flat, drawCamp), part(full, drawPeople),
  ];
  return {kind: "mineshaft", rect: full, surface: skirt, flat, centre: [cx, cz], S, kit, parts, claim: [flat]}; // only the camp stands on the surface (its skirt blends into the ground, as the lantern shrines were always allowed to touch it): the tunnels lie under rock and the people span the plan, so they do not claim
}

/** Query. Ground samples (surface y) on the centre and rings of eight, or null when any is bay, canyon, island, landmark or near the sea. */
function heightsAround(gen, x, z) {
  const ys = [];
  for (const [dx, dz] of [[0, 0], ...RINGS.flatMap(r => Array.from({length: 8}, (_, i) => [Math.round(Math.cos(i * Math.PI / 4) * r), Math.round(Math.sin(i * Math.PI / 4) * r)]))]) {
    const p = gen.profile(x + dx, z + dz);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm) return null;
    const y = gen.surfaceY(x + dx, z + dz);
    if (y < SEA + 2) return null;
    ys.push(y);
  }
  return ys;
}

/** Query. Whether the ground over the first level's tunnels is high enough to cover them (the roof and ROCK_COVER blocks of rock) at the middle and the end of each. */
function covered(gen, {cx, cz, S, lens}) {
  const need = floorOf(S, 1) + LEVELS.hall + 1 + ROCK_COVER;
  return [-1, 1].every((dir, k) => TUNNEL_LOOKS.every(share => gen.surfaceY(cx + HALL.tunnelX, cz + dir * (HALL.half + Math.round(lens[0][k] * share))) >= need));
}

/** Query. Whether a drawing part of a lantern shrine plan meets a part of the colony but its skirt (the shrine plans are big and mostly empty: only their parts count). */
const meetsShrine = (plan, shrines) => shrines.some(sh => sh.parts.some(q => plan.parts.slice(1, -1).some(r => rectsOverlap(q.rect, r.rect)))); // not the skirt (first) and the people (last: they span the plan)

/** Query. The colony plan of a grid cell, or null. */
function planNaturalMineshaft(gen, ix, iz, near) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt));
  if (rnd() >= GRID.chance) return null;
  const span = GRID.cell - 2 * GRID.margin;
  for (let t = 0; t < GRID.tries; t++) {
    const x = ix * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1)), z = iz * GRID.cell + GRID.margin + Math.floor(rnd() * (span + 1));
    const ys = heightsAround(gen, x, z);
    if (!ys || Math.max(...ys) - Math.min(...ys) > SPREAD) continue;
    const S = Math.max(median(ys), MIN_GROUND);
    if (median(ys) < MIN_GROUND - RAISE_MAX || S > MAX_GROUND) continue;
    const plan = planMineshaft(gen, x, z, S), wide = growRect(plan.surface, CLEARANCE); // the tunnels lie under rock: only the camp and its skirt must be clear
    if (!covered(gen, plan.kit) || BLOCKERS.some(kind => near(kind, wide).length) || meetsShrine(plan, near("lshrine", wide)) || touchesFixedSiteIn(gen.seed, wide) || claimedBy(gen, "mineshaft", footprintOf(plan)).length) continue; // a spot that touches the claim of an earlier structure is skipped (structures/claims.js)
    return plan;
  }
  return null;
}

/** The natural kind (structures/kinds.js). */
export const MINESHAFT_KIND = {name: "mineshaft", cell: GRID.cell, plan: planNaturalMineshaft};

/** Query. The plan of a forced `mineshaft` request {x, z}: the ground level is read at the spot (the pad is levelled to it) and raised to the least the shaft needs. */
export const forcedMineshaft = (gen, req) => planMineshaft(gen, req.x, req.z, Math.max(MIN_GROUND, Math.min(MAX_GROUND, req.S ?? gen.surfaceY(req.x, req.z))));
