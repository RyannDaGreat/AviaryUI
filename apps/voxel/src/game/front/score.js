/**
 * The score of a mission and its rank. Points: a base, soldiers put down (a share of the mission's soldiers), time (full under the par, none at twice the par), and a loss for each death.
 * The rank (S, A, B, C, D) comes from the points before the level's multiplier, so a rank says how well you played, and the score says how hard the level was.
 * Pure functions: no DOM, no game state.
 */

/** Points: the base, the most the soldiers can give, the most the time can give, the loss per death. */
export const POINTS = {base: 500, kills: 800, time: 700, death: 250};
/** The least points (before the level's multiplier) for each rank, best first. Below the last is D. */
export const RANKS = [["S", 1750], ["A", 1450], ["B", 1100], ["C", 800]];
/** Blocks per second a mission's par time assumes along its stretch (fighting included); a mission row's `par` (seconds) replaces it. */
export const PAR_SPEED = 1.2;

/**
 * Pure function. The par time of a mission in seconds.
 * @param {{x0: number, x1: number, par?: number}} mission
 * @example parSeconds({x0: 0, x1: 300}) // 250
 * @example parSeconds({x0: 900, x1: 1280, par: 120}) // 120
 */
export const parSeconds = m => m.par ?? Math.round((m.x1 - m.x0) / PAR_SPEED);

/**
 * Pure function. The points of a mission before the level's multiplier.
 * @param {{down: number, total: number, seconds: number, deaths: number}} stats - soldiers down of the mission's total, seconds spent, deaths
 * @param {number} par - par seconds
 * @returns {number} whole points, never below 0
 * @example rawPoints({down: 30, total: 30, seconds: 100, deaths: 0}, 200) // 2000
 * @example rawPoints({down: 15, total: 30, seconds: 300, deaths: 2}, 200) // 750
 * @example rawPoints({down: 0, total: 0, seconds: 200, deaths: 0}, 200) // 2000
 */
export function rawPoints({down, total, seconds, deaths}, par) {
  const share = total ? down / total : 1, time = Math.min(1, Math.max(0, (2 * par - seconds) / par));
  return Math.max(0, Math.round(POINTS.base + POINTS.kills * share + POINTS.time * time - POINTS.death * deaths));
}

/**
 * Pure function. The rank letter of raw points.
 * @example rankOf(2000) // "S"
 * @example rankOf(1200) // "B"
 * @example rankOf(100) // "D"
 */
export const rankOf = points => (RANKS.find(([, least]) => points >= least) ?? ["D"])[0];

/**
 * Pure function. The result of a mission: points (with the level's multiplier) and the rank.
 * @param {{down: number, total: number, seconds: number, deaths: number}} stats @param {number} par @param {number} multiplier - the level's score multiplier
 * @returns {{score: number, rank: string}}
 * @example scoreOf({down: 30, total: 30, seconds: 100, deaths: 0}, 200, 1.5) // {score: 3000, rank: "S"}
 */
export function scoreOf(stats, par, multiplier) {
  const raw = rawPoints(stats, par);
  return {score: Math.round(raw * multiplier), rank: rankOf(raw)};
}

/**
 * Pure function. Whether a new result beats the best kept (more points).
 * @example better({score: 10}, null) // true
 * @example better({score: 10}, {score: 12}) // false
 */
export const better = (result, best) => !best || result.score > best.score;

/**
 * Pure function. Seconds as m:ss.
 * @example clock(250) // "4:10"
 * @example clock(59.6) // "1:00"
 */
export function clock(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
