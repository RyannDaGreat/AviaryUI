/**
 * Ring gate ruins: a rare natural structure of the home world (owner msg 162: gates found in the world). A whole ring of Gate Ring blocks stands on a worn
 * paved plaza, a Gate Dialer beside it, two broken pillars flanking it and a lit post at each end. The gate works: right click the dialer (gates/runtime.js)
 * and pick a destination. Nobody lives here and nothing guards it; it is a door left standing.
 *
 * The plan is a pure function of the seed and its grid cell, like every natural structure. Frame (structures/kit.js makeFrame): the ring stands in the plane
 * v = 0 along u, its horizon facing local north (-v) and south (+v); the plaza is u -7..7, v -7..6. The ground round the plaza is graded into the land with the
 * same helper the shrines use (structures/grade.js). The gate itself is found by the dialer from the blocks (gates/frame.js), so a turned ruin needs no record.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3} from "../noise.js";
import {RING_CELLS} from "../gates/frame.js";
import {gradeTarget, rectDistance, SKIRT_SLOPE} from "./grade.js";
import {levelTerrain, makeFrame, rotateOffset, localRect, growRect} from "./kit.js";
import {blocked, groundPoints, insideCell, medianOf, poiPart, siteRng, spread, survey} from "./finds/common.js";

/** Grid cell (blocks), share of cells that hold a ruin, site tries per cell, hash salt. About one ruin in 1500 blocks each way: rare, and not near a shrine's grid. */
export const GATE_RUIN_GRID = {cell: 960, chance: 0.7, tries: 6, salt: 7790};
/** Local plaza rectangle [u0, v0, u1, v1]. */
const PLAZA = [-7, -7, 7, 6];
/** How far (blocks) the grade reaches past the plaza, and the ground samples (rings of eight, blocks out) the site must be dry and flat over (as portalshrine.js). */
const APRON = 16, SITE_RINGS = [8, 16], SITE_RANGE = APRON * SKIRT_SLOPE;
/** Blocks above the sea the lowest sample must stand. */
const DRY_MARGIN = 2;
/** Blocks cleared over graded ground (trees and bushes stand up to about this high). */
const CLEAR_ABOVE = 14;
/** Blocks of air filled under ground the grade cut (as grounding.js APRON_PAD): cutting into a thin crust over a cave or ravine must leave no bare ledge. */
const CUT_PAD = 3;
/** The ring's floor row is the plaza itself; the dialer stands this many cells along the plane from the middle, on the plaza. */
const DIALER_U = 3;
/** Pillars flanking the gate: local [u, v] and the most blocks each stands (the rest is rubble). */
const PILLARS = [[-5, -3, 3], [5, 3, 2], [-6, 4, 1]];
/** Posts with a light at each end of the plane: local u. */
const LAMP_POSTS = [-6, 6];
/** Kinds of structure a ruin keeps clear of (as portalshrine.js). */
const KEEP_CLEAR = ["library", "undermere", "wonder", "vault", "works", "shrine", "vignette", "secret", "story", "wizard", "testlab", "army_camp", "police_station", "gun_shop", "checkpoint", "bandit_camp", "pirate_cove", "dragon_crag", "safari", "portal_shrine", "beacon", "giantland", "dinoland"];
/** The view of a Places visit: this far (blocks) in front of the gate, looking at it, with this much downward tilt (radians). */
const VIEW_DISTANCE = 11, VIEW_PITCH = 0.1;
/** One paving block in this many is mossy; one in this many is missing (a gap showing the ground). */
const MOSS_ONE_IN = 4, GAP_ONE_IN = 14;

/**
 * Query. Dry, fairly flat ground round a point, sampled on rings: the plaza level (median height), or null.
 *
 * @param {object} gen
 * @param {number} x @param {number} z
 * @returns {{L: number}|null}
 */
export function ruinSite(gen, x, z) {
  const {ys, bad, biomes} = survey(gen, groundPoints(x, z, SITE_RINGS));
  return bad || biomes.has(BIOME.BAY) || Math.min(...ys) < SEA + DRY_MARGIN || spread(ys) > SITE_RANGE ? null : {L: medianOf(ys)};
}

/**
 * Query. The plan of a gate ruin at a site: the plaza, the ring and its dialer, the pillars and lamp posts, and a place record.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, rot: number}} site
 * @returns {{kind: string, rect: number[], centre: number[], radius: number, view: object, parts: object[]}}
 */
export function planGateRuinSite(gen, {x, z, L, rot}) {
  const plaza = localRect(x, z, rot, ...PLAZA), rect = growRect(plaza, APRON);
  const [nx, nz] = rotateOffset(0, -1, rot).map(v => v + 0); // local north (-v) in world axes: the way the gate faces (+ 0: no negative zero)
  const spot = [x + 0.5 + nx * VIEW_DISTANCE, z + 0.5 + nz * VIEW_DISTANCE];
  const targetOf = (wx, wz, g) => {
    const d = rectDistance(wx, wz, plaza);
    if (d > APRON) return null;
    const t = gradeTarget(L, g, d);
    return d > 0 && t === g ? null : t; // outside the plaza only ground that changes is touched
  };
  const draw = b => {
    const f = makeFrame(b, x, z, rot);
    levelTerrain(b, targetOf, CLEAR_ABOVE, CUT_PAD);
    drawPlaza(f, L, gen.seed, x, z);
    drawGate(f, L);
    for (const [k, [u, v, height]] of PILLARS.entries()) drawPillar(f, L, u, v, height, hash3(gen.seed, f.wx(u, v), f.wz(u, v), GATE_RUIN_GRID.salt + 5 + k));
    for (const u of LAMP_POSTS) { f.set(u, L + 1, 0, ID.pillar); f.set(u, L + 2, 0, ID.lumen); }
  };
  return {kind: "gate_ruin", rect, centre: [x, z], radius: Math.max(APRON, 12), view: {x: spot[0], y: L + 1, z: spot[1], yaw: Math.atan2(nx, nz), pitch: VIEW_PITCH},
    parts: [{rect, draw}, poiPart(x, L + 1, z, "wonder", "Ancient ring gate")]};
}

/** Command. The paved plaza at level L: bricks with some moss and a few gaps, a polished apron under the ring. */
function drawPlaza(f, L, seed, x, z) {
  const [u0, v0, u1, v1] = PLAZA;
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    if (!f.inside(u, v)) continue;
    const apron = Math.abs(u) <= 3 && Math.abs(v) <= 1, h = hash3(seed, f.wx(u, v), f.wz(u, v), GATE_RUIN_GRID.salt + 3);
    if (!apron && h % GAP_ONE_IN === 0) continue; // a gap: the ground shows
    f.set(u, L, v, apron ? ID.polished : h % MOSS_ONE_IN === 0 ? ID.mossy_brick : ID.stone_brick);
  }
}

/**
 * Command. The ring of Gate Ring blocks (gates/frame.js RING_CELLS: two uprights and a lintel on the floor row, which is the paving), a foot under each upright and
 * the Gate Dialer beside it.
 */
function drawGate(f, L) {
  for (const [a, row] of RING_CELLS) f.set(a, L + row, 0, ID.gate_ring);
  for (const a of [-2, 2]) f.set(a, L, 0, ID.gate_ring);
  f.set(DIALER_U, L + 1, 0, ID.gate_dialer);
  f.fill(-1, L, 0, 1, L, 0, ID.polished);
}

/** Command. A broken pillar: `height` blocks of pillar (fewer by hash), a mossy cap, and a block or two of rubble beside it. */
function drawPillar(f, L, u, v, height, h) {
  const stand = 1 + (h % height);
  for (let y = 1; y <= stand; y++) f.set(u, L + y, v, ID.pillar);
  f.set(u, L + stand + 1, v, ID.mossy_brick);
  f.set(u + (h & 1 ? 1 : -1), L + 1, v, ID.rubble);
}

/**
 * Query. The natural plan of one grid cell: a ruin on dry flat ground clear of everything else, or null. The cheap rolls come first (the cell's chance, then
 * the anchor tries each a few ground samples), so a cell that holds nothing costs a hash.
 *
 * @param {object} gen
 * @param {number} ix @param {number} iz - cell
 * @param {Function} near - plans of earlier kinds touching a rectangle
 * @returns {object|null}
 */
export function planNaturalGateRuin(gen, ix, iz, near) {
  const {cell, chance, tries, salt} = GATE_RUIN_GRID, rnd = siteRng(gen.seed, ix, iz, salt);
  if (rnd() >= chance) return null;
  const margin = APRON + Math.max(...PLAZA.map(Math.abs)) + 2, span = cell - 2 * margin;
  for (let t = 0; t < tries; t++) {
    const x = ix * cell + margin + Math.floor(rnd() * span), z = iz * cell + margin + Math.floor(rnd() * span), rot = Math.floor(rnd() * 4);
    const rect = growRect(localRect(x, z, rot, ...PLAZA), APRON);
    if (!insideCell(rect, ix, iz, cell) || blocked(near, rect, APRON, x, z, KEEP_CLEAR, gen.seed)) continue;
    const site = ruinSite(gen, x, z);
    if (site) return planGateRuinSite(gen, {x, z, L: site.L, rot});
  }
  return null;
}
