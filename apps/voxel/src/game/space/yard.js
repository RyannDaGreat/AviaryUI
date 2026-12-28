/**
 * Where the home world's launch yard lies: a pure function of the terrain (the Places menu and the demos find it without the runtime). The yard
 * is a small complex: the pad of the player's shuttle, a second pad where a ship now and then takes off for show (show.js), a tall mast with a
 * light on it, and a signpost near the spawn that points the way.
 */
import {SEA} from "../constants.js";
import {findSpawnSpot} from "../spawn.js";
import {PAD_HALF} from "./station.js";
import {SKIRT_SLOPE} from "../structures/grade.js";
import {NATURAL, plansOverlapping} from "../structures.js";
import {rectsOverlap, growRect} from "../structures/kit.js";
import {outfitterRect, facingToward} from "./outfitter.js";

/**
 * A pad keeps this many blocks clear of every structure round its edge, and the yard only takes a site where no structure part (house, wall, road,
 * shrine, library ...) lies inside the pad and this margin: laying a pad clears the air over it, so a pad on a village would cut houses in half.
 */
const CLEAR_MARGIN = 6;
/** Structure kinds that lie underground: a pad over them cuts nothing. */
const UNDERGROUND_KINDS = new Set(["lattice", "mine", "undermere", "deepline"]);
/** The yard looks at most this many clear sites (best first) for one that also has dry ground for the show pad, then settles for the first clear one. */
const SHOW_TRIES = 8;

/** Candidate sites: rings round the spawn from YARD_NEAR to YARD_FAR blocks, YARD_STEP apart, YARD_ANGLES per ring. */
const YARD_NEAR = 44, YARD_FAR = 400, YARD_STEP = 8, YARD_ANGLES = 32;
/** A site's footprint is sampled every SAMPLE_STEP blocks and must lie DRY_MARGIN over the sea. */
const SAMPLE_STEP = 4, DRY_MARGIN = 2;
/**
 * The yard levels its own pad (launch.js fills under it and clears over it), so a slope is fine: a site may vary MAX_RANGE blocks in height. The
 * score of a site is its distance from the spawn plus SLOPE_COST per block of height range plus TURN_COST per radian of turn away from the way a new
 * player looks (north, yaw 0): the nearest, flattest site in front of you wins, so the yard is in view from the first moment.
 */
const MAX_RANGE = 10, SLOPE_COST = 6, TURN_COST = 30;
/** Distance (blocks) between the middle of the player's pad and the middle of the show pad; the show pad may vary this much in height (launch.js layPad grades the land to it, structures/grounding.js). */
export const SHOW_PAD_GAP = 38, SHOW_MAX_RANGE = 20;
/**
 * The show pad's floor lies at most this far (blocks) over or under the player's pad: the land between the two pads (the gap less the pad widths,
 * 13 blocks) is graded at slope 0.5 (structures/grounding.js), so 6 is as much height as it can join without a sheer wall. A hill is cut down to it.
 */
const SHOW_LEVEL_DIFF = 6;
/** The mast stands this far (blocks) beyond the edge of the player's pad, away from the show pad. */
const MAST_GAP = 4;
/** The signpost stands this many blocks from the spawn toward the yard. */
const SIGN_GAP = 6;

/**
 * Query. The launch yard site of a home world: the best dry footprint round the spawn (see MAX_RANGE: nearest, flattest and most in front of the
 * first view), or the flattest dry one when none is within MAX_RANGE, or null only when every site is under the sea. Returns the pad's middle and floor height
 * (the footprint's highest sample, so the pad is never buried). Sites that lie on or beside a structure (a village, a road, a library ... see
 * structureFree) rank after every clear site, and a clear site that also has clear dry ground for the show pad ranks before one that has not.
 *
 * @param {object} terrain - the home world's generator (surfaceY, and the structure plans)
 * @returns {{x: number, y: number, z: number}|null}
 */
export function yardSite(terrain) {
  if (siteMemo.has(terrain)) return siteMemo.get(terrain);
  const spawn = findSpawnSpot(terrain), sx = Math.floor(spawn[0]), sz = Math.floor(spawn[2]);
  const near = [], flat = [];
  for (let r = YARD_NEAR; r <= YARD_FAR; r += YARD_STEP) for (let k = 0; k < YARD_ANGLES; k++) {
    const a = k / YARD_ANGLES * Math.PI * 2, x = sx + Math.round(Math.cos(a) * r), z = sz + Math.round(Math.sin(a) * r);
    const {lo, hi} = footprint(terrain, x, z);
    if (lo <= SEA + DRY_MARGIN) continue;
    const range = hi - lo, turn = angleFromNorth(x - sx, z - sz), site = {x, y: Math.round(hi), z};
    if (range <= MAX_RANGE) near.push({...site, key: r + SLOPE_COST * range + TURN_COST * turn});
    flat.push({...site, key: range});
  }
  const byKey = (a, b) => a.key - b.key; // a stable sort: on a tie the site met first (nearer, then by angle) stays first, as before
  const ranked = [...near.sort(byKey), ...flat.sort(byKey)]; // the best site first (a village-crowded spawn takes the nearest clear one however far), the flattest dry one only when none is within MAX_RANGE
  const clear = [];
  for (const c of ranked) {
    if (!structureFree(terrain, c.x, c.z, PAD_HALF + CLEAR_MARGIN)) continue;
    clear.push(c);
    if (clear.length >= SHOW_TRIES) break;
  }
  const pick = clear.find(c => yardComplex(terrain, c).show) ?? clear[0] ?? ranked[0]; // ranked[0]: every dry site is built over (a world full of structures): the best one anyway
  const site = pick ? {x: pick.x, y: pick.y, z: pick.z} : null;
  siteMemo.set(terrain, site);
  return site;
}

/** The yard site found for each terrain (the sites are pure functions of it; the search looks at plans of many cells). */
const siteMemo = new WeakMap();

/**
 * Query. The whole yard of a home world in one answer: the player's pad, the complex round it and the Space Outfitter's place. The search plans the
 * structures of many cells, which takes seconds (6 to 11 s measured in node, cold), so the planner worker (planner.worker.js) runs it and the page takes the answer.
 * The answer is plain data (the worker sends it).
 *
 * @param {object} terrain - the home world's generator
 * @returns {{site: object|null, complex: object|null, outfitter: object|null}} each as returned by yardSite, yardComplex and outfitterFor (all null when every site is under the sea)
 */
export function yardPlan(terrain) {
  const site = yardSite(terrain), complex = site && yardComplex(terrain, site);
  return {site, complex, outfitter: site && outfitterFor(terrain, site, complex)};
}

/** Command. Tells `yardSite` the site that the yard worker found for a terrain, so the Places menu and the demos need no search of their own. */
export function rememberYardSite(terrain, site) { siteMemo.set(terrain, site); }

/**
 * Query. Whether no structure drawn on the surface lies within `half` blocks of (x, z): no part of any natural structure plan (houses, walls, roads,
 * shrines, libraries, farms ...) has a rectangle that overlaps the square. Underground structures are ignored.
 *
 * @param {object} terrain
 * @param {number} x @param {number} z - the middle of the square
 * @param {number} half - half the side of the square (blocks)
 * @returns {boolean}
 */
export function structureFree(terrain, x, z, half) { return rectFree(terrain, [x - half, z - half, x + half, z + half]); }

/**
 * Query. Whether no structure drawn on the surface touches a rectangle (the rule of structureFree, for any rectangle).
 * @param {object} terrain @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 */
export function rectFree(terrain, rect) {
  for (const kind of NATURAL) {
    if (UNDERGROUND_KINDS.has(kind.name)) continue;
    for (const plan of plansOverlapping(terrain, kind.name, rect)) if (plan.parts?.some(part => part.rect && rectsOverlap(part.rect, rect))) return false;
  }
  return true;
}

/**
 * Query. Lowest and highest ground sample under a pad-sized footprint.
 * @returns {{lo: number, hi: number}}
 */
function footprint(terrain, x, z) {
  let lo = Infinity, hi = -Infinity;
  for (let dz = -PAD_HALF; dz <= PAD_HALF; dz += SAMPLE_STEP) for (let dx = -PAD_HALF; dx <= PAD_HALF; dx += SAMPLE_STEP) {
    const y = terrain.surfaceY(x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return {lo, hi};
}

/**
 * Pure function. The angle (radians, 0 to pi) between north (-z, where a new player looks) and the direction (dx, dz).
 * @example angleFromNorth(0, -10) // 0
 * @example angleFromNorth(10, 0) // 1.5707963267948966
 * @example angleFromNorth(0, 10) // 3.141592653589793
 */
export const angleFromNorth = (dx, dz) => Math.acos(Math.max(-1, Math.min(1, -dz / (Math.hypot(dx, dz) || 1))));

/**
 * Pure function. A compass word for a direction: N is -z (yaw 0, where the ships' bows point), E is +x.
 * @example compassWord(0, -5) // "N"
 * @example compassWord(5, -5) // "NE"
 * @example compassWord(-9, 1) // "W"
 */
export function compassWord(dx, dz) {
  const WORDS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], eighth = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4));
  return WORDS[((eighth % 8) + 8) % 8];
}

/**
 * Query. The whole launch complex of a yard site: the show pad beside the player's pad (null when no dry ground lies there), the mast, and the
 * signpost near the spawn (null when the yard is too near the spawn to need one).
 *
 * @param {object} terrain
 * @param {{x: number, y: number, z: number}} site - from yardSite
 * @returns {{show: {x: number, y: number, z: number}|null, mast: {x: number, z: number}, sign: {x: number, z: number, face: string, lines: string[]}|null, heading: number}} heading: yaw of the way the show ship leaves (away from the spawn)
 */
export function yardComplex(terrain, site) {
  const spawn = findSpawnSpot(terrain), dx = site.x - spawn[0], dz = site.z - spawn[2], d = Math.hypot(dx, dz) || 1;
  const px = -dz / d, pz = dx / d, ux = dx / d, uz = dz / d; // perpendicular to the way from the spawn (to the right of it), and along it
  const WAYS = [[px, pz], [-px, -pz], [ux, uz], [-ux, -uz]]; // beside the yard first, then beyond it and short of it
  const dry = WAYS.map(([wx, wz], i) => ({i, wx, wz, x: Math.round(site.x + wx * SHOW_PAD_GAP), z: Math.round(site.z + wz * SHOW_PAD_GAP)}))
    .map(p => ({...p, ...footprint(terrain, p.x, p.z)})).filter(p => p.lo > SEA + DRY_MARGIN && p.hi - p.lo <= SHOW_MAX_RANGE && structureFree(terrain, p.x, p.z, PAD_HALF + CLEAR_MARGIN))
    .sort((a, b) => (a.hi - a.lo) - (b.hi - b.lo) || a.i - b.i);
  const show = dry[0] ? {x: dry[0].x, y: Math.max(site.y - SHOW_LEVEL_DIFF, Math.min(site.y + SHOW_LEVEL_DIFF, Math.round(dry[0].hi))), z: dry[0].z} : null;
  const [mx, mz] = dry[0] ? [-dry[0].wx, -dry[0].wz] : [-px, -pz]; // the mast stands on the far side from the show pad
  const mast = {x: Math.round(site.x + mx * (PAD_HALF + MAST_GAP)), z: Math.round(site.z + mz * (PAD_HALF + MAST_GAP))};
  const heading = Math.atan2(-dx, -dz);
  if (d < 2 * SIGN_GAP + PAD_HALF) return {show, mast, sign: null, heading};
  const sx = Math.floor(spawn[0] + dx / d * SIGN_GAP + px * 2), sz = Math.floor(spawn[2] + dz / d * SIGN_GAP + pz * 2);
  const face = Math.abs(spawn[2] - sz) >= Math.abs(spawn[0] - sx) ? (spawn[2] > sz ? "s" : "n") : (spawn[0] > sx ? "e" : "w");
  return {show, mast, heading, sign: {x: sx, z: sz, face, lines: ["LAUNCH YARD", `${Math.round(d)} BLOCKS`, `${compassWord(dx, dz)} OF HERE`, "MOON AND UP"]}};
}

/**
 * The Space Outfitter (outfitter.js) stands beside the player's pad, its front (with the awning) toward the pad. Distance (blocks) from the pad's edge to the
 * middle of its front; how far (blocks) a second try slides along the pad's side; the height range of ground it may be graded over (a slope is fine:
 * launch.js grades it, but a hillside would cut a deep scar); the margin (blocks) kept clear of every surface structure; how far its middle must be from the
 * show pad (the crew's huts stand round it, crew/hut.js); the sampling step (blocks) over its plot.
 */
const OUTFIT_GAP = 9, OUTFIT_SLIDE = 14, OUTFIT_RANGE = 5, OUTFIT_MARGIN = 3, OUTFIT_SHOW_DISTANCE = 34, OUTFIT_STEP = 2;
/**
 * Pure function. The clear distance (blocks) between two separate rectangles [x0, z0, x1, z1] (0 when they touch or overlap).
 * @example rectGap([0, 0, 4, 4], [10, 1, 14, 3]) // 5
 * @example rectGap([0, 0, 4, 4], [3, 3, 6, 6]) // 0
 */
export const rectGap = (a, b) => Math.max(0, a[0] - b[2] - 1, b[0] - a[2] - 1, a[1] - b[3] - 1, b[1] - a[3] - 1);

/** Where to try, as [steps along the way from the spawn (-1 toward it), steps sideways]: toward the spawn first (it is what the player meets first), then beyond the yard, then beside it. */
const OUTFIT_TRIES = [[-1, 0], [1, 0], [-1, 1], [-1, -1], [1, 1], [1, -1]];

/**
 * Query. Where the Space Outfitter stands: the first of OUTFIT_TRIES whose plot is dry, not steeper than OUTFIT_RANGE, clear of every surface structure by
 * OUTFIT_MARGIN, and clear of the pads, the mast, the signpost and the crew's huts. Null when no try fits (a yard in a crowded land has no shop).
 * Its floor lies at the mean ground height of the plot, moved toward the pad's level where the gap is too short for the aprons to join (the yard grades the rest).
 *
 * @param {object} terrain @param {{x: number, y: number, z: number}} site - the player's pad (yardSite)
 * @param {{show: object|null, mast: {x: number, z: number}, sign: {x: number, z: number}|null}} complex - from yardComplex
 * @returns {{x: number, y: number, z: number, rot: number}|null} the middle of the front, the floor's ground level, the quarter turns of the front (outfitter.js)
 */
export function outfitterFor(terrain, site, complex) {
  if (outfitMemo.has(terrain)) return outfitMemo.get(terrain);
  const spawn = findSpawnSpot(terrain), dx = site.x - spawn[0], dz = site.z - spawn[2], d = Math.hypot(dx, dz) || 1, reach = PAD_HALF + OUTFIT_GAP;
  const ux = dx / d, uz = dz / d, px = -uz, pz = ux, padRect = [site.x - PAD_HALF, site.z - PAD_HALF, site.x + PAD_HALF, site.z + PAD_HALF];
  let found = null;
  for (const [along, side] of OUTFIT_TRIES) {
    const x = Math.round(site.x + ux * along * reach + px * side * OUTFIT_SLIDE), z = Math.round(site.z + uz * along * reach + pz * side * OUTFIT_SLIDE);
    const rot = facingToward([x, z], [site.x, site.z]), rect = outfitterRect({x, z, rot}), plot = growRect(rect, 1);
    if (rectsOverlap(plot, padRect) || (complex.show && Math.hypot(x - complex.show.x, z - complex.show.z) < OUTFIT_SHOW_DISTANCE)) continue;
    if (complex.sign && rectsOverlap(plot, [complex.sign.x, complex.sign.z, complex.sign.x, complex.sign.z])) continue;
    if (rectsOverlap(plot, [complex.mast.x, complex.mast.z, complex.mast.x, complex.mast.z])) continue;
    const ground = [];
    for (let zz = rect[1]; zz <= rect[3]; zz += OUTFIT_STEP) for (let xx = rect[0]; xx <= rect[2]; xx += OUTFIT_STEP) ground.push(terrain.surfaceY(xx, zz));
    if (Math.min(...ground) <= SEA + DRY_MARGIN || Math.max(...ground) - Math.min(...ground) > OUTFIT_RANGE || !rectFree(terrain, growRect(rect, OUTFIT_MARGIN))) continue;
    // Its floor follows the land, but stays within what the two aprons can join over the gap to the pad: each slopes SKIRT_SLOPE blocks per block, so a floor
    // farther from the pad's level than SKIRT_SLOPE * gap would leave a wall between them.
    const mean = Math.round(ground.reduce((a, b) => a + b, 0) / ground.length), join = Math.floor(SKIRT_SLOPE * rectGap(rect, padRect));
    const y = Math.max(site.y - join, Math.min(site.y + join, mean));
    if (Math.abs(y - mean) > OUTFIT_RANGE) continue; // a deeper cut or fill than this would scar the hillside
    found = {x, y, z, rot};
    break;
  }
  outfitMemo.set(terrain, found);
  return found;
}

/** The outfitter site found for each terrain. */
const outfitMemo = new WeakMap();

/** Pure function. The pose height (local origin) that rests a ship's floor on the ground block at height groundY. @example restingY(40) // 41 */
export const restingY = groundY => groundY + 1;
