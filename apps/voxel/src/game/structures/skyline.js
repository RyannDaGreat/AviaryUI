/**
 * Skylines of Lantern City districts (variety295). Every district used to be the same 7 x 7 picture: the tallest towers at the middle, lower and lower to the edge,
 * every tower a square box with a flat roof. A district now rolls one skyline style from its seed (where the peaks stand, how high, how fast the towers fall away),
 * its own mix of block kinds, two pier materials, a base tower width, and each tower a crown (mast, twin masts, water tank, beacon, or none).
 * All functions here are pure. Heights are counted in floors; the caller caps them to the sky (citybuildings.js floorsFor).
 */
import {hash3} from "../noise.js";

/**
 * Skyline styles. `peaks`: block offsets of the tallest towers from the middle (a function of the district's hash, so a style can lean either way); `base` floors everywhere,
 * `rise` extra floors at a peak, `spread` how many blocks a peak's height takes to fall off, `jitter` random extra floors on any tower; `weight` how common the style is.
 */
export const SKYLINE_STYLES = {
  downtown: {peaks: () => [[0, 0]], base: 3, rise: 9, spread: 2.2, jitter: 3, weight: 3},
  twin: {peaks: h => (h & 1 ? [[-2, -1], [2, 1]] : [[-2, 1], [2, -1]]), base: 3, rise: 8, spread: 1.6, jitter: 2, weight: 2},
  ridge: {peaks: h => (h & 1 ? [[-2, 0], [0, 0], [2, 0]] : [[0, -2], [0, 0], [0, 2]]), base: 3, rise: 6, spread: 1.4, jitter: 3, weight: 2},
  lowrise: {peaks: () => [[0, 0]], base: 3, rise: 3, spread: 3, jitter: 2, weight: 2},
  highrise: {peaks: () => [[0, 0]], base: 6, rise: 6, spread: 3, jitter: 4, weight: 1},
  offcentre: {peaks: h => [[[2, 1], [-2, 1], [1, -2], [-1, 2]][(h >>> 1) & 3]], base: 3, rise: 9, spread: 2, jitter: 3, weight: 2},
};
/** Cumulative shares (out of 100) of the outer blocks that are towers, shop rows and midrises (the rest are gardens): one list per district kind. */
export const BLOCK_MIXES = [[40, 65, 80], [55, 70, 85], [25, 55, 75], [35, 50, 85], [30, 70, 80]];
/** Crown kinds of a tower roof, with weights, and the tallest mast in blocks. */
export const CROWNS = [["none", 35], ["mast", 25], ["twin", 15], ["tank", 15], ["beacon", 10]], MAST_MIN = 5, MAST_SPAN = 9;

/**
 * Pure function. The character of a district from its hash `h` (uint32): skyline style, block mix, two pier indexes, base tower half width.
 *
 * @param {number} h - hash of the district
 * @param {number} pierCount - how many pier materials there are
 * @returns {{style: string, mix: number[], piers: number[], hwBase: number, h: number}}
 * @example cityCharacter(12345, 5).style // "ridge"
 * @example cityCharacter(12345, 5).piers.length // 2
 */
export function cityCharacter(h, pierCount) {
  const names = Object.keys(SKYLINE_STYLES), total = names.reduce((s, n) => s + SKYLINE_STYLES[n].weight, 0);
  let roll = (hash3(h, 1, 0, 9301) >>> 0) % total, style = names[0];
  for (const n of names) { if (roll < SKYLINE_STYLES[n].weight) { style = n; break; } roll -= SKYLINE_STYLES[n].weight; }
  const first = (hash3(h, 2, 0, 9301) >>> 0) % pierCount, second = (first + 1 + (hash3(h, 3, 0, 9301) >>> 0) % (pierCount - 1)) % pierCount;
  return {style, mix: BLOCK_MIXES[(hash3(h, 4, 0, 9301) >>> 0) % BLOCK_MIXES.length], piers: [first, second], hwBase: 5 + ((hash3(h, 5, 0, 9301) >>> 0) & 1), h};
}

/**
 * Pure function. How many floors a tower of block (bi, bj) wants in a district of this character: the base plus every peak's rise falling off with distance, plus a random extra.
 *
 * @param {{style: string, h: number}} c - cityCharacter
 * @param {number} bi @param {number} bj - block offsets from the middle
 * @param {number} rand - uint32 random for the block
 * @returns {number} floors (at least 2)
 * @example towerFloors({style: "downtown", h: 0}, 0, 0, 0) // 12
 * @example towerFloors({style: "downtown", h: 0}, 3, 3, 0) // 3
 */
export function towerFloors(c, bi, bj, rand) {
  const s = SKYLINE_STYLES[c.style];
  const rise = s.peaks(c.h).reduce((m, [pi, pj]) => Math.max(m, s.rise * Math.exp(-(((bi - pi) ** 2 + (bj - pj) ** 2) / s.spread ** 2))), 0);
  return Math.max(2, Math.round(s.base + rise) + rand % (s.jitter + 1));
}

/**
 * Pure function. The crown of a tower from a random number: its kind and the height of its mast.
 *
 * @param {number} rand - uint32 random for the tower
 * @returns {{kind: string, mast: number}}
 * @example crownOf(0).kind // "none"
 * @example crownOf(500).kind // "mast"
 * @example crownOf(999).kind // "beacon"
 */
export function crownOf(rand) {
  const total = CROWNS.reduce((s, [, w]) => s + w, 0);
  let roll = (rand % 1000) / 1000 * total, kind = CROWNS[0][0];
  for (const [k, w] of CROWNS) { if (roll < w) { kind = k; break; } roll -= w; }
  return {kind, mast: MAST_MIN + ((rand >>> 10) % MAST_SPAN)};
}
