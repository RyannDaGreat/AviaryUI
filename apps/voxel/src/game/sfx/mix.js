/**
 * How a sound mixes when many sources near the player play it at once (a hall of 30 residents eating, a market crowd, a row of smiths).
 * The one place that decides, per sound name; audio.js `sfx` merges a row into the sound's entry and `play` obeys it:
 *   share - the fraction of plays that sound at all (a crowd's every bite is not heard; the others are skipped before any work)
 *   poly  - how many copies of the sound may play together. Hard reason: copies of one take add up; n copies that line up are
 *           20 log10 n dB louder at the peak (30 eaters: +30 dB, into the master limiter and soft clipper) and many short copies
 *           smear into one noise. At the cap, a new copy plays only if it is louder (nearer) than the quietest playing copy,
 *           which is then faded out (audio.js DROP_RELEASE).
 *   range - blocks the sound carries (audio.js `range`): it fades to silence there, along the same curve as every positional sound.
 *
 * Every number here is a judgment of what a listener expects, not measured from life, and none is approved by the owner.
 */

/**
 * The rows. eat_soft is the bite of anyone who is not the player (Frontier residents, village gnomes, workers at their break): a bite is
 * small, heard across a table and not across a square, and a resident takes three bites in a 3.5 s eating cycle (poses.js BITES).
 */
export const MIX = {
  eat_soft: {share: 1 / 3, poly: 2, range: 16},
  // Town work (sfx/town.js). A field of reapers or sowers: the nearest few are heard, the rest are the field's quiet.
  town_scythe: {poly: 3, range: 24},
  town_sow: {share: 1 / 2, poly: 2, range: 16},
  town_fish_flop: {poly: 2, range: 20},
  town_reel: {poly: 2, range: 16},
  town_tree_fall: {poly: 2, range: 64}, // a big event: heard across the valley
  town_paper: {poly: 2, range: 10},
  town_lute: {poly: 3, range: 28}, // a chord's notes ring together
  // Beds are called again every TOWN_BED_REPEAT s, so two takes overlap for a cross-fade: two copies is one bed, three is two beds on top.
  town_hearth: {poly: 2, range: 12},
  town_sizzle: {poly: 2, range: 10},
  town_stew: {poly: 2, range: 8},
  town_crowd: {poly: 2, range: 32},
};

/**
 * Pure function. Whether a new copy of a capped sound plays, given the levels of the copies of it playing now.
 *
 * @param {number[]} levels - levels of the copies playing (after distance and walls)
 * @param {number} level - level of the new copy
 * @param {number} poly - copies allowed together
 * @returns {{play: boolean, drop: number}} drop: index in `levels` of the copy to fade out to make room, or -1
 * @example crowdVerdict([0.2], 0.1, 2) // {play: true, drop: -1} (room for one more)
 * @example crowdVerdict([0.2, 0.05], 0.1, 2) // {play: true, drop: 1} (nearer than the quietest: it takes that one's place)
 * @example crowdVerdict([0.2, 0.3], 0.1, 2) // {play: false, drop: -1} (two nearer ones are playing)
 */
export function crowdVerdict(levels, level, poly) {
  if (levels.length < poly) return {play: true, drop: -1};
  const quietest = levels.reduce((best, x, i) => (x < levels[best] ? i : best), 0);
  return levels[quietest] < level ? {play: true, drop: quietest} : {play: false, drop: -1};
}
