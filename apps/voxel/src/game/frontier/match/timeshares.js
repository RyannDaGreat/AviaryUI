/**
 * Time shares: how a villager's game seconds divide into what they were doing, counted from what the BODY did (moved or stood, on the blocks) and, beside it, what the day's PLAN said.
 * Glossary: share = seconds in a class / seconds of the whole day; class = one of CLASSES; body view = classified from the real body's motion; plan view = classified from the plan's own `moving` flag
 * (what life.js placeAt says, which is what the sim-side picture of the day assumes: the plan walks at WALK_SPEED and arrives on time).
 */

/** The classes a second falls in. */
export const CLASSES = ["asleep", "indoors", "walking", "working", "eating", "other"];

/**
 * Pure function. The class of one second of one villager.
 * @param {{doing: string, hidden?: boolean, meal?: object, lift?: number}} w - the day's place for them now (life.js placeAt)
 * @param {boolean} moving - whether the body (or the plan, for the plan view) is moving @returns {string} one of CLASSES
 * @example classOf({doing: "works"}, false) // "working"
 * @example classOf({doing: "works"}, true) // "walking" (on the way, not at the work)
 * @example classOf({doing: "is asleep", lift: 1.25}, false) // "asleep"
 * @example classOf({doing: "is at home", hidden: true}, false) // "indoors"
 */
export function classOf(w, moving) {
  if (/asleep/.test(w.doing)) return "asleep";
  if (w.hidden) return "indoors";
  if (moving) return "walking";
  if (w.doing === "works") return "working";
  if (w.meal || /eat/.test(w.doing)) return "eating";
  return "other";
}

/** Pure function. An empty tally: {class: 0}. @example emptyTally().walking // 0 */
export const emptyTally = () => Object.fromEntries(CLASSES.map(c => [c, 0]));

/**
 * Pure function. Shares of the day that are in each class, as fractions of the total.
 * @example shareOf({asleep: 0, indoors: 0, walking: 1, working: 3, eating: 0, other: 0}).working // 0.75
 */
export function shareOf(tally) {
  const total = CLASSES.reduce((s, c) => s + tally[c], 0) || 1;
  return Object.fromEntries(CLASSES.map(c => [c, tally[c] / total]));
}

/**
 * Pure function. The tally of several people added up (the town's day).
 * @example sumTallies([{asleep: 1, indoors: 0, walking: 2, working: 0, eating: 0, other: 0}, {asleep: 0, indoors: 0, walking: 1, working: 4, eating: 0, other: 0}]).walking // 3
 */
export const sumTallies = list => list.reduce((s, t) => Object.fromEntries(CLASSES.map(c => [c, s[c] + t[c]])), emptyTally());
