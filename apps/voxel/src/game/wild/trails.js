/**
 * Trails and signposts of the wild places. Every place has a footpath of gravel that runs in from the edge of its rectangle toward the middle, and a signpost
 * at the outer end that names the place and points to the nearest other wild place within a few cells (so the signs lead you from one to the next). The path
 * only changes natural ground (grass, dirt, sand...), never a floor or a wall, and it takes the way inland at a shore.
 */
import {ID, unit, valueNoise, groundOf, clearSoft, forCells} from "../structures/finds/wonders/shared.js";
import {STEP} from "../structures/kit.js";
import {boxAround} from "../structures/finds/common.js";
import {SEA} from "../constants.js";
import {drawSignPost} from "../landmarks/common.js";
import {ruleApplies} from "../signs/rule.js";
import {planAt} from "../structures.js";

/** The trail starts this share of the way from the middle to the edge, is this many blocks either side of its line wide, and the line wobbles this much over this many blocks. */
const TRAIL = {from: 0.55, half: 1, wobble: 1.6, scale: 7, pebbleShare: 0.1, signSide: 3, signSize: [5.2, 2.4], salt: 300};
/** Ground the path may be laid over. */
const NATURAL = new Set([ID.grass, ID.dirt, ID.humus, ID.snowdirt, ID.sand, ID.redsand, ID.mud, ID.peat, ID.gravel, ID.coarse_dirt].filter(id => id !== undefined));
/** Cells of the wild grid to look through for the nearest other place (a ring of this many cells round the place's own). */
const NEIGHBOUR_CELLS = 1;
/** The sign: the cell grid size of the wild places, repeated here because wild/index.js imports this file. */
const GRID_CELL = 144;
/** Compass words by eighth of a turn, clockwise from north (north is -z, east is +x). */
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/**
 * Pure function. The compass word of an offset (north is -z, east is +x).
 *
 * @param {number} dx - blocks east @param {number} dz - blocks south
 * @returns {string}
 * @example compassWord(0, -10) // "north"
 * @example compassWord(10, 10) // "south-east"
 * @example compassWord(-10, 0) // "west"
 */
export const compassWord = (dx, dz) => COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];

/**
 * Pure function. The three lines of a signpost: the place's own name, then the nearest other place and how far and which way it lies (or a plain line when none is near).
 *
 * @param {string} own - name of this place @param {number[]} here - [x, z] of this place
 * @param {{name: string, centre: number[]}|null} next - the nearest other wild place
 * @returns {string}
 * @example signLines("Salt Pan", [0, 0], {name: "Hermit Hut", centre: [0, -200]}) // "Salt Pan\nNext: Hermit Hut\n200 paces north"
 * @example signLines("Salt Pan", [0, 0], null) // "Salt Pan\nNothing else signed near here"
 */
export function signLines(own, here, next) {
  if (!next) return `${own}\nNothing else signed near here`;
  const dx = next.centre[0] - here[0], dz = next.centre[1] - here[1];
  return `${own}\nNext: ${next.name}\n${Math.round(Math.hypot(dx, dz))} paces ${compassWord(dx, dz)}`;
}

/**
 * Query. The nearest other wild place round a place: looks through the cells next to its own.
 *
 * @param {object} gen @param {number} x @param {number} z - the place's middle
 * @returns {{name: string, centre: number[]}|null}
 */
function nearestOther(gen, x, z) {
  const ix = Math.floor(x / GRID_CELL), iz = Math.floor(z / GRID_CELL);
  let best = null, bestD = Infinity;
  for (let dz = -NEIGHBOUR_CELLS; dz <= NEIGHBOUR_CELLS; dz++) for (let dx = -NEIGHBOUR_CELLS; dx <= NEIGHBOUR_CELLS; dx++) {
    if (!dx && !dz) continue;
    const plan = planAt(gen, "wild", ix + dx, iz + dz), d = plan && Math.hypot(plan.centre[0] - x, plan.centre[1] - z);
    if (plan && d < bestD) { best = plan; bestD = d; }
  }
  return best && {name: best.name, centre: best.centre};
}

/**
 * Query. The parts of a trail and its signpost: a gravel path from `from` of the reach out to the edge along a quarter-turn direction, and a sign at the edge.
 *
 * @param {object} gen
 * @param {{x: number, z: number, seed: number, name: string}} spec - the place
 * @param {number} reach - the place's half size
 * @param {number} dir - quarter turn the trail leaves in (0 n, 1 e, 2 s, 3 w)
 * @returns {{rect: number[], draw: Function}[]}
 */
export function trailParts(gen, spec, reach, dir) {
  const T = TRAIL, [sx, sz] = STEP[dir], [px, pz] = [-sz, sx], k0 = Math.round(reach * T.from), k1 = reach - 1;
  const wobbleAt = k => Math.round((valueNoise(spec, T.salt + 1, spec.x + sx * k, spec.z + sz * k, T.scale) - 0.5) * 2 * T.wobble);
  const cell = k => [spec.x + sx * k + px * wobbleAt(k), spec.z + sz * k + pz * wobbleAt(k)];
  const [ax, az] = cell(k0), [bx, bz] = cell(k1), pad = T.half + T.signSide + 1;
  const own = boxAround(spec.x, spec.z, reach), rect = [Math.max(own[0], Math.min(ax, bx) - pad), Math.max(own[1], Math.min(az, bz) - pad), Math.min(own[2], Math.max(ax, bx) + pad), Math.min(own[3], Math.max(az, bz) + pad)];
  const path = {rect, draw: b => forCells(b, rect, (x, z) => {
    const k = (x - spec.x) * sx + (z - spec.z) * sz, lateral = (x - spec.x) * px + (z - spec.z) * pz;
    if (k < k0 || k > k1 || Math.abs(lateral - wobbleAt(k)) > T.half) return;
    const g = groundOf(gen, x, z);
    if (g < SEA || !NATURAL.has(b.get(x, g, z))) return;
    clearSoft(b, x, z, g + 1, g + 3);
    b.set(x, g, z, ID.gravel);
    if (unit(spec, T.salt + 2, x, 0, z) < T.pebbleShare) b.set(x, g + 1, z, ID.pebbles);
  })};
  const [gx, gz] = [spec.x + sx * k1 + px * (T.half + T.signSide), spec.z + sz * k1 + pz * (T.half + T.signSide)];
  const sign = {rect: [gx, gz, gx, gz], draw: b => {
    if (!b.inside(gx, gz)) return;
    const next = nearestOther(gen, spec.x, spec.z);
    if (ruleApplies(b.era) && !next) return; // a post that points nowhere says only the name of the place it stands at: no post (signs/rule.js)
    clearSoft(b, gx, gz, groundOf(gen, gx, gz) + 1, groundOf(gen, gx, gz) + 4);
    drawSignPost(b, gx, groundOf(gen, gx, gz) + 1, gz, dir, signLines(spec.name, [spec.x, spec.z], next), "sign", ...T.signSize);
  }};
  return [path, sign];
}
