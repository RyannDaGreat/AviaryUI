/**
 * How near a hunter must get before he looses: the range of HIS OWN hits. Nobody tells him a number. He keeps a record of his shots (how far, hit or miss) and the range is read from it; a hunter who has
 * never shot starts from a guess, and learns the hard way: every miss pulls the range in. Also how he creeps: the nearer the game, the slower he walks.
 * Every figure here is invented and not approved by owner.
 *
 * Glossary: record = the hunter's list of shots, `{dist, hit}` (dist: blocks from his eye to the creature when he loosed); creep = the share (0..1) of his walking speed he keeps while closing in.
 */

/** A hunter with no record starts from this range in blocks. A guess, flagged: not approved by owner. */
export const START_RANGE = 12;
/** Each miss, while he has never hit, shrinks the range by this share. Not approved by owner. */
export const MISS_SHRINK = 0.7;
/** The share of his shots out to a distance that must have hit for that distance to count as his range. Not approved by owner. */
export const HIT_SHARE = 0.5;
/** The slowest creep (share of walking speed), kept when he is at his shooting range. Not approved by owner. */
export const CREEP_MIN = 0.3;

/**
 * Pure function. The range from a record of shots: the farthest distance at which he hit, among the hits that at least HIT_SHARE of the shots out to that distance made.
 * No hit yet: the start range, pulled in by MISS_SHRINK for each miss. Hits but none holds the share: his nearest hit.
 *
 * @param {Array<{dist: number, hit: boolean}>} record @param {number} [start]
 * @returns {number} blocks
 *
 * @example rangeOf([]) // 12
 * @example rangeOf([{dist: 20, hit: false}, {dist: 18, hit: false}]) // 5.88 (12 * 0.7 * 0.7)
 * @example rangeOf([{dist: 10, hit: true}, {dist: 8, hit: true}, {dist: 25, hit: false}]) // 10
 * @example rangeOf([{dist: 10, hit: true}, {dist: 14, hit: false}, {dist: 15, hit: false}, {dist: 16, hit: true}]) // 16 (out to 16, 2 of 4 shots hit: the half holds)
 */
export function rangeOf(record, start = START_RANGE) {
  const hits = record.filter(s => s.hit).map(s => s.dist);
  if (!hits.length) return start * MISS_SHRINK ** record.length;
  const holds = d => record.filter(s => s.dist <= d && s.hit).length / record.filter(s => s.dist <= d).length >= HIT_SHARE;
  const good = hits.filter(holds);
  return good.length ? Math.max(...good) : Math.min(...hits);
}

/**
 * Pure function. The creep: full speed at twice his range from the game or farther, slowing in a straight line to CREEP_MIN at his range.
 *
 * @param {number} dist - blocks to the nearest game he sees @param {number} range - blocks, his own (rangeOf)
 * @returns {number} 0..1
 *
 * @example creepOf(30, 12) // 1
 * @example creepOf(18, 12) // 0.5
 * @example creepOf(10, 12) // 0.3
 */
export const creepOf = (dist, range) => Math.min(1, Math.max(CREEP_MIN, (dist - range) / range));
