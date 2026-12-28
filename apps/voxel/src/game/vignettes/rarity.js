/**
 * The rarity engine for the small details. Reads the numbers in rules.js and answers, from hashes of the seed and the cell alone: where is the
 * anchor of this cell, does it survive the spacing and budget rules, and may a given type stand at it? No answer depends on another plan, so the
 * workers and the main thread always agree and the order of generation never matters (the planner in plan.js asks, then sites the detail).
 *
 * Glossary: anchor = a hashed point in a lattice cell where a detail may go; priority = the anchor's hash, the higher one wins a clash;
 * passing = the anchor's cell passed the `chance` roll; viable = a detail can really be sited there; kept = passing, viable and not beaten by spacing or the region budget; free (for a type) =
 * no passing anchor of the same class within the type's spacing has a higher score for that type.
 * Spacing is Matern type II thinning: an anchor is dropped when ANY viable anchor within the distance has a higher priority (whether or not
 * that one is kept itself), which is why it needs no knowledge of other details' final plans.
 */
import {hash3, rand01} from "../noise.js";

/** Salt offsets inside one field, one per roll. */
const ROLL = {pass: 0, x: 1, z: 2, prio: 3, cls: 4, type: 5};
/** The most cells a field remembers per seed before it starts over (a lattice of 128 blocks over 30 km is about 55000 cells). */
const MAX_CELLS = 80000;
/** Cells are numbered for the memo within this many cells of the origin each way (2^20 cells of 128 blocks is far beyond any world). */
const CELL_RANGE = 1 << 20;

/** Pure function. A 32-bit hash of a string. @example stringHash("a") === stringHash("a") // true */
export const stringHash = text => { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * Pure function. Whether anchor `a` beats anchor `b` for a score (the higher score wins; the cell index breaks a tie).
 *
 * @example beats({score: 5, ix: 0, iz: 0}, {score: 3, ix: 1, iz: 1}) // true
 * @example beats({score: 5, ix: 0, iz: 0}, {score: 5, ix: 1, iz: 1}) // false
 */
export const beats = (a, b) => a.score > b.score || (a.score === b.score && (a.ix < b.ix || (a.ix === b.ix && a.iz < b.iz)));

/**
 * Command (fills its memo). A field of anchors for one set of rules.
 *
 * @param {object} rules - see rules.js (salt, cell, chance, inset, secretShare, spacing, region)
 * @returns {{anchor: Function, kept: Function, free: Function, ahead: Function, cellOf: Function, near: Function}}
 */
export function makeField(rules) {
  const {salt, cell, chance, inset, secretShare = 0, region} = rules;
  if (region.size % cell) throw new Error(`details: region size ${region.size} is not a multiple of the cell ${cell}`);
  if (cell <= 2 * inset) throw new Error(`details: cell ${cell} is too small for an inset of ${inset}`);
  const perRegion = region.size / cell;
  const memo = new Map(); // per seed: Map(cell key -> anchor)
  const seedMap = (table, seed) => { let m = table.get(seed); if (!m) table.set(seed, m = new Map()); return m; };
  /** Pure function. One number for a cell (cells stay within +-CELL_RANGE of the origin). */
  const cellKey = (ix, iz) => (ix + CELL_RANGE) * (2 * CELL_RANGE) + iz + CELL_RANGE;

  /** Query (memoised). The anchor of a cell: {ix, iz, x, z, pass, score, secret} (score is the priority). */
  function anchor(seed, ix, iz) {
    const table = seedMap(memo, seed), key = cellKey(ix, iz);
    let a = table.get(key);
    if (a) return a;
    if (table.size > MAX_CELLS) table.clear();
    const roll = k => hash3(seed, ix, iz, salt + k), span = cell - 2 * inset;
    a = {
      ix, iz, pass: rand01(roll(ROLL.pass)) < chance,
      x: ix * cell + inset + Math.floor(rand01(roll(ROLL.x)) * (span + 1)), z: iz * cell + inset + Math.floor(rand01(roll(ROLL.z)) * (span + 1)),
      score: roll(ROLL.prio), secret: rand01(roll(ROLL.cls)) < secretShare,
    };
    table.set(key, a);
    return a;
  }

  /** Pure function. The lattice cell [ix, iz] of a world point. @example makeField({salt: 1, cell: 128, chance: 1, inset: 8, region: {size: 1024}}).cellOf(130, -1) // [1, -1] */
  const cellOf = (x, z) => [Math.floor(x / cell), Math.floor(z / cell)];

  /** Query. The passing anchors within `radius` blocks of an anchor (itself left out), with `score` replaced by `scoreOf(anchor)` when given. */
  function near(seed, a, radius, scoreOf = null) {
    const out = [], reach = Math.ceil(radius / cell) + 1;
    for (let jz = a.iz - reach; jz <= a.iz + reach; jz++) for (let jx = a.ix - reach; jx <= a.ix + reach; jx++) {
      if (jx === a.ix && jz === a.iz) continue;
      const b = anchor(seed, jx, jz);
      if (b.pass && Math.hypot(b.x - a.x, b.z - a.z) < radius) out.push(scoreOf ? {...b, score: scoreOf(b)} : b);
    }
    return out;
  }

  /** Query. The passing anchors of the region of an anchor that beat it by priority, best first. */
  function ahead(seed, a) {
    const rx = Math.floor(a.ix / perRegion), rz = Math.floor(a.iz / perRegion), out = [];
    for (let jz = rz * perRegion; jz < (rz + 1) * perRegion; jz++) for (let jx = rx * perRegion; jx < (rx + 1) * perRegion; jx++) {
      const b = anchor(seed, jx, jz);
      if ((jx !== a.ix || jz !== a.iz) && b.pass && beats(b, a)) out.push(b);
    }
    return out.sort((p, q) => (beats(p, q) ? -1 : 1));
  }

  /**
   * Query. The anchor of a cell when it is kept, else null. Kept = passing, viable, within the region budget and not beaten by a viable anchor
   * within `spacing.any`. `viable(anchor)` says whether a detail can really be sited there (the planner sites it: terrain and other structures);
   * only viable anchors count against the budget and the spacing, so an anchor on a lake does not stop its neighbour. Default: every anchor is viable.
   *
   * @param {number} seed @param {number} ix @param {number} iz @param {(a: object) => boolean} [viable]
   */
  function kept(seed, ix, iz, viable = () => true) {
    const a = anchor(seed, ix, iz);
    if (!a.pass || !viable(a)) return null;
    let better = 0;
    for (const b of ahead(seed, a)) if (viable(b) && ++better >= region.max) return null;
    return near(seed, a, rules.spacing.any).some(b => beats(b, a) && viable(b)) ? null : a;
  }

  /**
   * Query. Whether a type may stand at a kept anchor: no passing anchor of the same class within `spacing` has a higher score FOR THIS TYPE.
   *
   * @param {number} seed @param {object} a - the anchor @param {string} typeKey @param {number} spacing - blocks
   */
  function free(seed, a, typeKey, spacing) {
    const typeSalt = stringHash(typeKey), mine = hash3(seed, a.ix, a.iz, typeSalt), reach = Math.ceil(spacing / cell) + 1;
    for (let jz = a.iz - reach; jz <= a.iz + reach; jz++) for (let jx = a.ix - reach; jx <= a.ix + reach; jx++) {
      if (jx === a.ix && jz === a.iz) continue;
      const b = anchor(seed, jx, jz);
      if (!b.pass || b.secret !== a.secret || Math.hypot(b.x - a.x, b.z - a.z) >= spacing) continue;
      const theirs = hash3(seed, jx, jz, typeSalt);
      if (theirs > mine || (theirs === mine && (jx < a.ix || (jx === a.ix && jz < a.iz)))) return false;
    }
    return true;
  }

  return {anchor, kept, free, ahead, cellOf, near, rules};
}
