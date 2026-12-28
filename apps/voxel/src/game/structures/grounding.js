/**
 * Grounding: a structure must sit IN the terrain, not float over it. Two halves, both for any flat-based site (a gym, an arena, a camp):
 *
 *   - the grade (`gradeColumns`, `gradeSite`): fills under the base down to the real ground, cuts the hill above it, and ramps the apron outward
 *     (at most one block of height per two blocks of distance) until it meets the natural ground, so there is no floating slab, no pit and no cliff;
 *   - the survey (`groundingReport`): reads a finished world and lists floating slabs, sheer walls, undercuts and pits round a site, so a test can
 *     prove the grade worked (tests/grounding.mjs runs it on every gym and every forced site, at several seeds).
 *
 * Frame: a site is a rectangle [x0, z0, x1, z1] (inclusive world cells, or painter cells for `gradeSite`), the base is level at one height.
 */
import {blocks} from "../blocks.js";
import {CS, MAX_Y, colIndex} from "../constants.js";
import {columnKey} from "../world.js";
import {isSoft} from "./kit.js";

export {SKIRT_SLOPE, GRADE_REACH, rectDistance, gradeTarget, gradeColumns, groundSite} from "./grade.js";
import {SKIRT_SLOPE, GRADE_REACH, rectDistance, gradeColumns} from "./grade.js";

/** Blocks cleared above ground that was cut, and above the base (trees and bushes stand up to about this high). */
export const CLEAR_ABOVE = 14;
/** Blocks filled under the base below the lower of the natural ground and the base level: the estimate (terrain.surfaceY) can be off at a cave mouth, and a thin crust over a cave must not leave the base hollow. */
export const FILL_PAD = 6;
/** The same for the apron: its top block and two under it are written, so cutting into a thin crust over a cave leaves no ledge. */
export const APRON_PAD = 3;


/**
 * Command. Grades the ground round a site on a painter (`set(x, y, z, id)` and `get(x, y, z)` in one frame; buddies/gyms/kit.js `painter` in its
 * local cells, `worldPainter` for world cells): under the base the ground is filled down to the real ground, over it cut and cleared; outside
 * the base the apron ramps to the natural ground. Cells not loaded yet go into the world's edits when the painter does that, so it works on
 * land far from the player.
 *
 * @param {object} p - the painter @param {function(number, number): number} heightAt - natural ground height at (x, z) in the painter's frame
 * @param {object} o
 * @param {number[]} o.rect - the base [x0, z0, x1, z1] @param {number} [o.level] - the base's top ground block (default -1: a gym's floor is at 0)
 * @param {number} o.ground - the block under the top @param {number} o.top - the block of the base's surface, and of an apron's when the natural one cannot be read
 * @param {number} [o.air] - the id of air @param {number} [o.clearTo] - the base is cleared up to this height at least (the building's top)
 * @param {Array<{rect: number[], level: number}>} [o.others] - neighbouring bases built with this one (their columns are left alone, the apron joins their slope)
 * @returns {number} how many columns changed
 */
export function gradeSite(p, heightAt, {rect, ground, top, air = 0, level = -1, clearTo = level, others = []}) {
  const cols = gradeColumns(heightAt, rect, level, GRADE_REACH, SKIRT_SLOPE, others);
  for (const {x, z, g, t, inside} of cols) {
    const pad = inside ? FILL_PAD : APRON_PAD, surface = inside ? top : naturalTop(p, x, g, z, top);
    let y0 = Math.min(g, t) - pad + 1;
    while (y0 > 0 && p.get(x, y0 - 1, z) === air) y0--; // a thin crust over a cave: keep filling down until there is ground under the fill, or the base would hang over the hollow
    for (let y = y0; y < t; y++) p.set(x, y, z, ground); // fill under the new surface, down into the real ground (under the base also where the hill was cut: a cave mouth under it is closed)
    p.set(x, t, z, surface);
    const clearUp = inside ? Math.max(g + CLEAR_ABOVE, clearTo) : g > t ? g + CLEAR_ABOVE : t; // the apron clears only where it cut (a tree on filled ground just grows out of the slope), the base clears its whole volume
    for (let y = t + 1; y <= clearUp; y++) p.set(x, y, z, air);
  }
  return cols.length;
}

/**
 * Command-maker. A painter over a World in world cells, for `gradeSite` and the site builders: `set(x, y, z, id)` writes through world.setBlock
 * (saved as an edit; a cell that already holds the block is left alone); a cell whose column has not loaded yet (getBlock gives -1) is written into the world's edits, which the world lays down when
 * that column loads (as a saved world's edits are), and `get` reads it back from there. Cells at or above the world top are not written.
 *
 * @param {object} world - World: setBlock, getBlock, edits (Map: column key -> Map: cell index -> id)
 * @returns {{set: function(number, number, number, number): void, get: function(number, number, number): number}} get gives -1 for a cell not loaded and not edited
 */
export function worldPainter(world) {
  const editOf = (x, y, z) => {
    const key = columnKey(Math.floor(x / CS), Math.floor(z / CS));
    if (!world.edits.has(key)) world.edits.set(key, new Map());
    return [world.edits.get(key), colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
  };
  const set = (x, y, z, id) => {
    if (y >= MAX_Y - 1) return;
    const old = world.getBlock(x, y, z);
    if (old === id) return; // already so: no edit to save
    if (old >= 0) { world.setBlock(x, y, z, id); return; }
    const [edits, i] = editOf(x, y, z); edits.set(i, id);
  };
  const get = (x, y, z) => {
    const id = world.getBlock(x, y, z);
    if (id >= 0) return id;
    const [edits, i] = editOf(x, y, z); return edits.get(i) ?? -1;
  };
  return {set, get};
}

/** Query. The surface block of the natural ground at local (dx, dz) with top at dy g (read from the world when loaded), or `fallback`. */
function naturalTop(p, dx, g, dz, fallback) {
  const id = p.get(dx, g, dz);
  return id > 0 && blocks[id].solid && !isSoft(id) ? id : fallback;
}

/** Pure function. Whether a block id is natural ground: solid and not a tree part or plant. @example isGround(0) // false */
export const isGround = id => id > 0 && !!blocks[id].solid && !isSoft(id);

/**
 * Query. The y of the top ground block of a column, looking down from `from` (trees, plants and leaves skipped), or -Infinity when none.
 * @param {{getBlock: function(number, number, number): number}} world
 */
export function groundTop(world, x, z, from, minY = 0) {
  for (let y = from; y >= minY; y--) if (isGround(world.getBlock(x, y, z))) return y;
  return -Infinity;
}

/** How thick a solid slab may be and still count as "floating" if air lies under it: thicker is rock over a natural cave (blocks). A technical bound of the scan, not a rule. */
const MAX_SLAB = 16;
/** Shortest gap of air under a slab that counts as floating: a hollow of one or two blocks (a lava channel under a grating, a one-block step) is design, a base hanging in the sky has a real drop. */
const MIN_GAP = 3;
/** Blocks above the natural ground (terrain.surfaceY) that the survey looks for ground: a mountain built by a site stands this high at most; sky islands float higher. */
export const ISLAND_CLEARANCE = 50;
/** The height the survey looks down from when no base level is given (a little over the old world top; mountains standing higher read as this high). */
const DEFAULT_TOP = 100;
/** How far above the base the survey looks for the ground of a neighbouring column (a mountain wall higher than this reads as this high). */
const SCAN_UP = 64;

/**
 * Query. Surveys a finished site and lists what would look wrong: floating slabs under the base, sheer walls and pits round it, undercuts in
 * its apron. Problems that the natural land has at the same cell (from `baseline`, the same world generated without the site) are dropped.
 *
 * @param {{getBlock: function(number, number, number): number}} world - the finished world
 * @param {object} o
 * @param {number[]} o.rect - [x0, z0, x1, z1] the base, world cells, inclusive
 * @param {number} [o.floorY] - y of the base's top block (the walking surface is floorY + 1); enables the floating check
 * @param {number} [o.margin] - blocks outside the base surveyed (the apron)
 * @param {number} [o.maxStep] - the largest height difference between two neighbouring ground columns that is not a wall (4 blocks or more is a wall: a walker jumps one, a boulder or a stump left by the edge adds a couple)
 * @param {number} [o.stride] - sample every this many cells
 * @param {object} [o.baseline] - the world without the site
 * @returns {{floating: object[], cliffs: object[], overhangs: object[], pits: object[], columns: number}} each entry has x, z and its numbers
 */
export function groundingReport(world, {rect, floorY, margin = 24, maxStep = 3, stride = 2, baseline = null}) {
  const [x0, z0, x1, z1] = rect, report = {floating: [], cliffs: [], overhangs: [], pits: [], columns: 0, walks: 0, apron: 0};
  const from = (floorY ?? DEFAULT_TOP) + SCAN_UP;
  const rise = new Map(); // x,z -> how high the survey looks in that column: above the natural ground by ISLAND_CLEARANCE, never into a sky island
  const lookFrom = (x, z) => {
    if (!world.terrain) return from;
    const key = `${x},${z}`;
    if (!rise.has(key)) rise.set(key, Math.min(from, world.terrain.surfaceY(x, z) + ISLAND_CLEARANCE));
    return rise.get(key);
  };
  const heightIn = w => (x, z) => groundTop(w, x, z, lookFrom(x, z));
  const hAt = heightIn(world), naturalH = baseline && heightIn(baseline);
  const undercut = (w, h, x, z) => h !== -Infinity && !isGround(w.getBlock(x, h - 1, z)) && !isGround(w.getBlock(x, h - 2, z)); // two cells of air under the top: a ledge, not a single hollow
  const pitAt = (h, x, z) => h(x, z) <= Math.min(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => h(x + dx * stride, z + dz * stride))) - 3;
  // floating: a slab under the base that stands on air. Cells the site added (ground now, not in the bare land) count as `fresh`; a slab made only
  // of fresh cells over air is a base hanging in the sky. A slab that rests on any of the land's own ground (a thin crust over a cave) is not.
  if (floorY !== undefined) for (let z = z0; z <= z1; z += stride) for (let x = x0; x <= x1; x += stride) {
    report.columns++;
    if (!isGround(world.getBlock(x, floorY, z))) continue;
    let y = floorY, slab = 0, fresh = 0;
    while (slab <= MAX_SLAB && isGround(world.getBlock(x, y, z))) { if (baseline && !isGround(baseline.getBlock(x, y, z))) fresh++; y--; slab++; }
    if (slab > MAX_SLAB || y < 0 || (baseline && fresh < slab)) continue;
    let gap = 0; // air under the slab that the bare land has too (a hollow the site made itself, a lava channel under a grating, is not a gap)
    while (y >= 0 && !isGround(world.getBlock(x, y, z)) && !(baseline && isGround(baseline.getBlock(x, y, z)))) { y--; gap++; }
    if (gap >= MIN_GAP) report.floating.push({x, z, slab, gap, fresh});
  }
  // walls: from each point of the base's edge walk straight out and look at the height between neighbours (one entry per walk: its worst step)
  const edge = [];
  for (let x = x0; x <= x1; x += stride) edge.push([x, z0, 0, -1], [x, z1, 0, 1]);
  for (let z = z0; z <= z1; z += stride) edge.push([x0, z, -1, 0], [x1, z, 1, 0]);
  report.walks = edge.length;
  for (const [cx, cz, nx, nz] of edge) {
    let h = floorY ?? hAt(cx + nx, cz + nz), nh = naturalH?.(floorY === undefined ? cx + nx : cx, floorY === undefined ? cz + nz : cz), worst = 0, at = null; // no base level known: start at the first column outside, since a building may stand on the rectangle's edge
    for (let d = 1; d <= margin; d++) {
      const x = cx + nx * d, z = cz + nz * d, g = hAt(x, z), step = Math.abs(g - h), ng = naturalH?.(x, z);
      const naturalStep = naturalH ? Math.abs(ng - nh) : 0, natural = naturalStep > maxStep && step <= naturalStep + maxStep; // the land had this wall before the site (a cliff, a hut by the edge) and the site did not make it worse
      if (step > maxStep && step > worst && !natural) { worst = step; at = {x, z, d, step}; }
      h = g; nh = ng;
    }
    if (at) report.cliffs.push(at);
  }
  // undercuts and pits in the apron
  for (let z = z0 - margin; z <= z1 + margin; z += stride) for (let x = x0 - margin; x <= x1 + margin; x += stride) {
    if (rectDistance(x, z, rect) === 0) continue;
    report.apron++;
    const g = hAt(x, z);
    if (g === -Infinity) continue;
    if (undercut(world, g, x, z) && !(naturalH && undercut(baseline, naturalH(x, z), x, z))) report.overhangs.push({x, z, y: g});
    if (pitAt(hAt, x, z) && !(naturalH && pitAt(naturalH, x, z))) report.pits.push({x, z, y: g});
  }
  return report;
}

/**
 * Pure function. A one-line summary of a survey, with the worst numbers.
 * @example describeReport({floating: [], cliffs: [], overhangs: [], pits: [], columns: 9}) // "floating 0, walls 0, undercuts 0, pits 0"
 * @example describeReport({floating: [{slab: 6, gap: 9}], cliffs: [{step: 12}], overhangs: [], pits: [], columns: 9}) // "floating 1 (gap up to 9), walls 1 (up to 12), undercuts 0, pits 0"
 */
export const describeReport = r => `floating ${r.floating.length}${r.floating.length ? ` (gap up to ${Math.max(...r.floating.map(f => f.gap))})` : ""}, walls ${r.cliffs.length}${r.cliffs.length ? ` (up to ${Math.max(...r.cliffs.map(c => c.step))})` : ""}, undercuts ${r.overhangs.length}, pits ${r.pits.length}`;

/**
 * Pure function. Whether a survey found almost nothing: at most `share` of the sampled floor columns, edge walks and apron columns are bad (the land has its own
 * boulders and ledges, which a random place cannot be chosen round).
 * @example isMostlyClean({floating: [], cliffs: [1], overhangs: [], pits: [], columns: 100, walks: 100, apron: 100}) // true  (1 of 100 walks)
 */
export const isMostlyClean = (r, share = 0.02) => r.floating.length <= share * r.columns && r.cliffs.length <= share * r.walks && r.overhangs.length + r.pits.length <= share * r.apron;

/** Pure function. Whether a survey found nothing. @example isClean({floating: [], cliffs: [], overhangs: [], pits: []}) // true */
export const isClean = r => !r.floating.length && !r.cliffs.length && !r.overhangs.length && !r.pits.length;
