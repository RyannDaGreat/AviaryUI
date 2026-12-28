/**
 * Ancient portal shrines: a rare natural structure of the home world. A stone arch with a dark doorway stands on a small paved plaza, a
 * lit plinth in front of it, and a few small folk kneel round the plinth facing the doorway. The doorway is dormant until the player walks up
 * to it, uses it or shoots it (finds/shrines.js); then it opens a portal to a pedestal on another world of the belt (space/pedestals.js).
 *
 * The plan is a pure function of the seed and its grid cell, like every natural structure. It carries the facts the main thread needs as
 * records: one `portal_shrine` prop (the doorway's frame and a roll that picks the far world) and a `worshipper` prop per kneeler.
 *
 * Frame (structures/kit.js makeFrame): local north is -v, the doorway faces local -v. The arch stands at v 0..1, the plinth at v -3, the plaza
 * is u -6..6, v -10..2. The ground round the plaza is graded into the land (structures/grade.js: the same helper that sets gyms and pads in).
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3} from "../noise.js";
import {gradeTarget, rectDistance, SKIRT_SLOPE} from "./grade.js";
import {levelTerrain, makeFrame, rotateOffset, localRect, growRect} from "./kit.js";
import {blocked, groundPoints, insideCell, medianOf, poiPart, siteRng, spread, survey} from "./finds/common.js";
import {claimedBy, footprintOf} from "./claims.js";

/** Grid cell (blocks), share of cells that hold a shrine, site tries per cell, hash salt. About one shrine in 1000 blocks each way: rare enough to be found, not looked for. */
export const SHRINE_GRID = {cell: 640, chance: 0.8, tries: 6, salt: 7710};
/** Local plaza rectangle [u0, v0, u1, v1] and the plinth's v. */
const PLAZA = [-6, -10, 6, 2], PLINTH_V = -3;
/**
 * How far (blocks) the grade reaches past the plaza. The site is flat within SITE_RANGE over SITE_RINGS, and the apron climbs SKIRT_SLOPE a block per
 * block, so it joins the land inside this (SITE_RANGE / SKIRT_SLOPE). The land is crowded (about a third of anchors have room for a plan this wide), so no wider.
 */
const APRON = 16;
/** Ground samples (rings of eight, blocks out) the site must be dry and flat over: the plaza plus a bit of its apron. */
const SITE_RINGS = [8, 16];
/** The tallest hill or hollow (blocks) the ground samples may differ by; the apron rises half a block per block out, so this fits well inside APRON. */
const SITE_RANGE = APRON * SKIRT_SLOPE;
/** Blocks above the sea the lowest sample must stand (a shrine is not a pier). */
const DRY_MARGIN = 2;
/** Blocks cleared over graded ground (trees and bushes stand up to about this high). */
const CLEAR_ABOVE = 14;
/** Height of the arch wall, in blocks above the plaza. */
const ARCH_HEIGHT = 4;
/** Kinds of structure (planned earlier in structures/kinds.js) a shrine keeps clear of, beyond the finds' own list. */
const KEEP_CLEAR = ["library", "undermere", "wonder", "vault", "works", "shrine", "vignette", "secret", "story", "wizard", "testlab", "army_camp", "police_station", "gun_shop", "checkpoint", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "dinoland"];
/** Where the kneelers stand, local [u, v] (whole cells): two flanking the plinth, two behind them, one at the back. */
const WORSHIPPERS = [[-3, -2], [3, -2], [-4, -5], [4, -5], [0, -7]];
/** Tunic and hat colours of the kneelers (muted: a congregation, not a parade). */
const TUNICS = ["#5a6a8a", "#7a5a6a", "#6a7a5a", "#8a7a5a", "#5a7a7a"], HATS = ["#d8d0b0", "#c8a060", "#a8b8c8", "#b88a6a"];
/** The view of a Places visit: this far (blocks) in front of the doorway, looking at it, with this much downward tilt (radians). */
const VIEW_DISTANCE = 8, VIEW_PITCH = 0.12;
/** One in this many arch blocks is mossy. */
const MOSS_ONE_IN = 4;

/**
 * Pure function. The world frame of a shrine's doorway: the way it faces and the centre of the portal on its front face.
 *
 * @param {number} x @param {number} z - world cell of the arch's middle (local 0, 0)
 * @param {number} L - plaza ground level (top block)
 * @param {number} rot - quarter turns
 * @returns {{n: number[], c: number[]}} n: unit normal [x, y, z] pointing out of the doorway; c: portal centre [x, y, z], 2 blocks tall standing on the plaza
 * @example doorway(10, 20, 64, 0) // {n: [0, 0, -1], c: [10.5, 66, 20]}
 * @example doorway(10, 20, 64, 1).n // [1, 0, 0]
 */
export function doorway(x, z, L, rot) {
  const [nx, nz] = rotateOffset(0, -1, rot).map(v => v + 0); // + 0: no negative zero
  return {n: [nx, 0, nz], c: [x + 0.5 + nx / 2, L + 2, z + 0.5 + nz / 2]};
}

/**
 * Query. Dry, fairly flat ground round a point, sampled on rings: the plaza level (median height), or null.
 *
 * @param {object} gen
 * @param {number} x @param {number} z
 * @returns {{L: number}|null}
 */
function shrineSite(gen, x, z) {
  const {ys, bad, biomes} = survey(gen, groundPoints(x, z, SITE_RINGS));
  return bad || biomes.has(BIOME.BAY) || Math.min(...ys) < SEA + DRY_MARGIN || spread(ys) > SITE_RANGE ? null : {L: medianOf(ys)};
}

/**
 * Query. The plan of a shrine at a site: the plaza, arch and plinth, and the records of the doorway and its kneelers.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot: number}} site
 * @returns {{kind: string, rect: number[], centre: number[], radius: number, view: object, parts: object[]}}
 */
export function planShrineSite(gen, {x, z, L, rot}) {
  const plaza = localRect(x, z, rot, ...PLAZA), rect = growRect(plaza, APRON);
  const {n, c} = doorway(x, z, L, rot), roll = hash3(gen.seed, x, z, SHRINE_GRID.salt + 1);
  const heading = Math.atan2(n[0], n[2]); // yaw that looks along -n, from the front into the doorway
  const spot = [x + 0.5 + n[0] * VIEW_DISTANCE, z + 0.5 + n[2] * VIEW_DISTANCE];
  const targetOf = (wx, wz, g) => {
    const d = rectDistance(wx, wz, plaza);
    if (d > APRON) return null;
    const t = gradeTarget(L, g, d);
    return d > 0 && t === g ? null : t; // outside the plaza only ground that changes is touched: no bald ring round the grade
  };
  const draw = b => {
    const f = makeFrame(b, x, z, rot);
    levelTerrain(b, targetOf, CLEAR_ABOVE);
    drawPlaza(f, L, gen.seed, x, z);
    drawArch(f, L, gen.seed, x, z);
    f.set(0, L + 1, PLINTH_V, ID.pillar); f.set(0, L + 2, PLINTH_V, ID.lumen);
    f.prop("portal_shrine", 0, L + 2, 0, {c, n, roll, heading});
    WORSHIPPERS.forEach(([u, v], k) => {
      const h = hash3(gen.seed, f.wx(u, v), f.wz(u, v), SHRINE_GRID.salt + 2);
      f.prop("worshipper", u, L + 1, v, {focus: [c[0], c[2]], tunic: TUNICS[h % TUNICS.length], hat: HATS[(h >>> 8) % HATS.length], phase: k});
    });
  };
  return {kind: "portal_shrine", rect, centre: [x, z], radius: Math.max(APRON, 12), view: {x: spot[0], y: L + 1, z: spot[1], yaw: heading, pitch: VIEW_PITCH}, parts: [{rect, draw}, poiPart(x, L + 1, z, "shrine", "Ancient portal shrine")]};
}

/** Command. The paved plaza at level L: bricks with some moss, a ring of polished stone round the plinth. */
function drawPlaza(f, L, seed, x, z) {
  const [u0, v0, u1, v1] = PLAZA;
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    if (!f.inside(u, v)) continue;
    const ring = Math.abs(u) <= 1 && Math.abs(v - PLINTH_V) <= 1, moss = hash3(seed, f.wx(u, v), f.wz(u, v), SHRINE_GRID.salt + 3) % MOSS_ONE_IN === 0;
    f.set(u, L, v, ring ? ID.polished : moss ? ID.mossy_brick : ID.stone_brick);
  }
}

/** Command. The arch: a two block deep wall with a basalt doorway, pillars at the ends, a star marble keystone and four lit runes. */
function drawArch(f, L, seed, x, z) {
  for (let u = -2; u <= 2; u++) for (let y = L + 1; y <= L + ARCH_HEIGHT; y++) for (const v of [0, 1]) {
    const moss = hash3(seed, f.wx(u, v) + y, f.wz(u, v), SHRINE_GRID.salt + 4) % MOSS_ONE_IN === 0;
    f.set(u, y, v, moss ? ID.mossy_brick : ID.stone_brick);
  }
  for (const u of [-2, 2]) for (const v of [0, 1]) for (let y = L + 1; y <= L + ARCH_HEIGHT + 1; y++) f.set(u, y, v, ID.pillar);
  for (const v of [0, 1]) {
    for (const y of [L + 1, L + 2]) f.set(0, y, v, ID.basalt); // the doorway: solid, so the portal has a wall to sit on
    f.set(0, L + 3, v, ID.star_marble);
    for (const u of [-1, 1]) { f.set(u, L + 2, v, ID.lumen); f.set(u, L + 3, v, ID.lumen); }
    for (const u of [-1, 0, 1]) f.set(u, L + ARCH_HEIGHT + 1, v, ID.stone_brick_slab);
  }
}

/**
 * Query. The natural plan of one grid cell: a shrine on dry flat ground clear of everything else, or null. The cheap rolls come first (the
 * cell's chance, then three anchor tries each a few ground samples), so a cell that holds nothing costs a hash.
 *
 * @param {object} gen
 * @param {number} ix @param {number} iz - cell
 * @param {Function} near - plans of earlier kinds touching a rectangle
 * @returns {object|null}
 */
export function planNaturalPortalShrine(gen, ix, iz, near) {
  const {cell, chance, tries, salt} = SHRINE_GRID, rnd = siteRng(gen.seed, ix, iz, salt);
  if (rnd() >= chance) return null;
  const margin = APRON + Math.max(...PLAZA.map(Math.abs)) + 2, span = cell - 2 * margin;
  for (let t = 0; t < tries; t++) {
    const x = ix * cell + margin + Math.floor(rnd() * span), z = iz * cell + margin + Math.floor(rnd() * span), rot = Math.floor(rnd() * 4);
    const rect = growRect(localRect(x, z, rot, ...PLAZA), APRON);
    if (!insideCell(rect, ix, iz, cell) || blocked(near, rect, APRON, x, z, KEEP_CLEAR, gen.seed)) continue;
    const site = shrineSite(gen, x, z);
    if (!site) continue;
    const plan = planShrineSite(gen, {x, z, L: site.L, rot});
    if (!claimedBy(gen, "portal_shrine", footprintOf(plan)).length) return plan; // a spot that touches the claim of an earlier structure is skipped (structures/claims.js)
  }
  return null;
}
