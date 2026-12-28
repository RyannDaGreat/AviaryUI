/**
 * Stilt village: huts on posts over shallow water, tied together by plank piers. One long main pier crosses the water, short branch piers
 * leave it sideways, and every hut stands on legs beside a pier with its door on the boards. Lanterns hang from pier posts.
 * Nothing is dug or filled: posts reach down to the bed, so the water keeps its shape.
 */
import {SEA} from "../../constants.js";
import {ID} from "../../blocks.js";
import {vocabFor} from "./vocab.js";
import {cellSet, boundsOf} from "./grid.js";
import {lotsAlong, cellsIn, MIN_HOME_DEPTH} from "./lots.js";
import {homeItem} from "./items.js";
import {B} from "./homes.js";
import {postDown} from "./pads.js";
import {growRect} from "../kit.js";
import {finishPlan, itemParts} from "./assemble.js";

/** Half size of the area the village may use. */
const REACH = 31;
/** Height of the boards: the water level plus this (a hut floor sits on the same row). */
const DECK_ABOVE_SEA = 2;
/** Cells of landing the main pier runs past the water at each end. */
const LANDING = 2;
/** Pier posts stand on cells where (x + z) is a multiple of this. */
const POST_SPACING = 3;
/** One lantern on a pier post where (x * 7 + z * 3) is a multiple of this. */
const LANTERN_SPACING = 11;
/** Branch piers: spacing along the main pier, shortest and longest. */
const BRANCH_SPACING = 9, BRANCH_MIN = 5, BRANCH_MAX = 14;
/** Cells above the boards that are cleared of plants. */
const CLEAR = 10;
/** Hut half widths and depths. */
const HUT_HW = [1, 2, 2], HUT_D = [4, 5, 6];
/** Offsets from the centre tried for the main pier line. */
const OFFSETS = [-12, -9, -6, -3, 0, 3, 6, 9, 12];

/**
 * Pure function. The longest run of consecutive true values, as [start, length].
 *
 * @example longestRun([false, true, true, false, true]) // [1, 2]
 */
export function longestRun(flags) {
  let best = [0, 0], start = -1;
  [...flags, false].forEach((f, i) => {
    if (f && start < 0) start = i;
    if (!f && start >= 0) { if (i - start > best[1]) best = [start, i - start]; start = -1; }
  });
  return best;
}

/**
 * Pure function. Adds the cells of a pier path to a cell set at height y, two cells wide (the second cell on the +z side of a sideways move,
 * the +x side of a straight one, as lanes do).
 *
 * @example const s = cellSet(); addBand(s, [[0, 0], [1, 0], [2, 0]], 5); s.size() // 4
 */
export function addBand(set, cells, y) {
  const add = (x, z) => { if (!set.has(x, z)) set.set(x, z, {y, stair: -1}); };
  cells.forEach(([x, z], i) => {
    add(x, z);
    if (i + 1 < cells.length) cells[i + 1][0] !== x ? add(x, z + 1) : add(x + 1, z);
  });
}

/** Command. Draws every pier cell: boards, posts to the bed, now and then a lantern on a post. */
function drawPier(b, set, post, deck) {
  for (const [x, z, c] of set.cells()) {
    if (!b.inside(x, z)) continue;
    b.fill(x, c.y + 1, z, x, c.y + CLEAR, z, 0, id => id !== 0 && id !== ID.water_8);
    b.set(x, c.y, z, deck);
    if ((x + z) % POST_SPACING === 0) postDown(b, x, z, c.y - 1, post);
    if ((x * 7 + z * 3) % LANTERN_SPACING === 0) { b.set(x, c.y + 1, z, B("fence")); b.set(x, c.y + 2, z, ID.lantern); }
  }
}

/**
 * Query. Plans a stilt village.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record
 */
export function planStilts(site) {
  const {cx, cz, rnd, survey} = site, P = SEA + DECK_ABOVE_SEA;
  const v = vocabFor("wetland", {storeys: [[1, 3], [2, 2]], modes: [["plain", 3], ["jetty", 1]], balcony: 0.3, stairs: 0.1, chimney: 0.3, leanTo: 0.25, flowers: 0.2, spawnChance: 0.7});
  const alongX = rnd() < 0.5, at = (t, o) => alongX ? [cx + t, cz + o] : [cx + o, cz + t];
  const ts = Array.from({length: 2 * REACH + 1}, (_, i) => i - REACH);
  let best = null;
  for (const o of OFFSETS) { const [s, n] = longestRun(ts.map(t => survey.wet(...at(t, o)))); if (!best || n > best.n) best = {o, s, n}; }
  const t0 = ts[best.s] - LANDING, t1 = ts[best.s] + best.n - 1 + LANDING;
  const main = Array.from({length: t1 - t0 + 1}, (_, i) => at(t0 + i, best.o));
  const pier = cellSet(), taken = [], lanes = [main];
  addBand(pier, main, P);
  for (let i = BRANCH_SPACING; i < main.length - BRANCH_SPACING / 2; i += BRANCH_SPACING + Math.floor(rnd() * 4)) {
    const [x, z] = main[i], dir = rnd() < 0.5 ? -1 : 1, cells = [];
    for (let k = 3; k <= BRANCH_MAX + 2; k++) {
      const p = alongX ? [x, z + dir * k] : [x + dir * k, z];
      if (!survey.inside(...p) || !survey.wet(...p) || Math.abs(p[alongX ? 1 : 0] - (alongX ? cz : cx)) > REACH) break;
      cells.push(p);
    }
    if (cells.length < BRANCH_MIN) continue;
    const branch = [[x, z], ...(alongX ? [[x, z + dir], [x, z + dir * 2]] : [[x + dir, z], [x + dir * 2, z]]), ...cells];
    lanes.push(branch); addBand(pier, branch, P);
  }
  const rect = [cx - REACH - 2, cz - REACH - 2, cx + REACH + 2, cz + REACH + 2];
  const fits = r => r[0] >= cx - REACH && r[2] <= cx + REACH && r[1] >= cz - REACH && r[3] <= cz + REACH && cellsIn(r).every(([x, z]) => survey.wet(x, z));
  const size = t => ({hw: HUT_HW[Math.floor(rnd() * HUT_HW.length)] - (t > 0 ? 1 : 0) || 1, d: Math.max(MIN_HOME_DEPTH, HUT_D[Math.floor(rnd() * HUT_D.length)] - t)});
  const spec = sz => ({...homeItem(rnd, sz, v), stilts: true, pad: false});
  const huts = lanes.flatMap(cells => lotsAlong({survey, rnd, cells, laneSet: pier, taken, fits, size, spec, opt: {gap: 1, yard: [0, 1], maxRange: 99, dry: false, levelOf: () => P, why: site.why}}));
  const post = B(v.beams[0]), deck = B("oak_planks");
  const parts = [{rect: growRect(boundsOf(pier.cells()), 1), draw: b => drawPier(b, pier, post, deck)}, ...itemParts(huts)];
  return finishPlan(site, parts, {rect, houses: huts.length, radius: REACH, level: P, layout: []});
}
