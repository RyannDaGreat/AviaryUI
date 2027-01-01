/**
 * Supper as company: at dusk a person chooses between the table and carrying on (work by lamp, or rest alone). Who joins is not a clock and not a formula of mine: it is the measured choice of the role-play
 * reviewer "theory4" (agents/.scratchpad/qwenplay/f1/answers.jsonl, Qwen stated choices, "join" vs "work" vs "rest"), read as LEVELS (low / mid / high at 0.1 / 0.5 / 0.9), never as a line (the reviewer's
 * hold-out test showed a line is wrong), in the JOINT cells the role-play crossed (kindness x greed x store, friends free, pooled over the debt arm and the renderings). The one draw is a hash of the person and
 * the day (hash.js hash01), so a person's day does not change with the frame rate.
 * Glossary: level = low | mid | high of a trait; store level = low | full by the days of need the person's own household's food covers; table = the supper sit-down, counted apart from eating (run.js seconds.table).
 * Every number here is a measured level of theory4's role-play, not approved by the owner as a rule of the game; the two thresholds (LEVEL_EDGES, LOW_STORE_DAYS) are not approved by the owner.
 */

/** Share who chose "join", friends free, by "kindness level / greed level / store level" (72 answers a cell: 3 renderings x 2 debt arms x 12 samples). The debt arm is pooled: due 0.12, none 0.44 (not read yet). */
export const JOIN_CELLS = {
  "low/low/full": 0.28, "low/low/low": 0.03, "low/mid/full": 0.22, "low/mid/low": 0.07, "low/high/full": 0.10, "low/high/low": 0.00,
  "mid/low/full": 0.63, "mid/low/low": 0.51, "mid/mid/full": 0.51, "mid/mid/low": 0.19, "mid/high/full": 0.17, "mid/high/low": 0.07,
  "high/low/full": 0.61, "high/low/low": 0.50, "high/mid/full": 0.54, "high/mid/low": 0.24, "high/high/full": 0.26, "high/high/low": 0.13,
};
/** Share who chose "join" with friends busy: 3 of 1296 answers, about none. */
export const JOIN_FRIENDS_BUSY = 0;
/** Trait levels are the thirds of 0..1 (the role-play asked at 0.1, 0.5 and 0.9, the middles of the thirds). Not approved by the owner. */
export const LEVEL_EDGES = [1 / 3, 2 / 3];
/** Days of need under which a store is "low" (theory4's L1 prediction groups the people with under 3 days stored). Not approved by the owner. */
export const LOW_STORE_DAYS = 3;

/**
 * Pure function. The level of a trait.
 * @param {number} trait - 0..1
 * @returns {"low"|"mid"|"high"}
 * @example levelOf(0.1) // "low"
 * @example levelOf(0.5) // "mid"
 * @example levelOf(0.9) // "high"
 */
export const levelOf = trait => (trait < LEVEL_EDGES[0] ? "low" : trait < LEVEL_EDGES[1] ? "mid" : "high");

/**
 * Pure function. The level of a household's store from the days of need it holds.
 * @param {number} days @returns {"low"|"full"}
 * @example storeLevelOf(1.5) // "low"
 * @example storeLevelOf(12) // "full"
 */
export const storeLevelOf = days => (days < LOW_STORE_DAYS ? "low" : "full");

/**
 * Pure function. The chance that a person joins the table at dusk: the measured cell of their levels. Friends busy: about none join.
 * @param {{kindness: number, greed: number, store: "low"|"full", friendsFree: boolean}} o
 * @returns {number} 0..1
 * @example joinChance({kindness: 0.9, greed: 0.1, store: "full", friendsFree: true}) // 0.61
 * @example joinChance({kindness: 0.1, greed: 0.9, store: "low", friendsFree: true}) // 0
 * @example joinChance({kindness: 0.9, greed: 0.1, store: "full", friendsFree: false}) // 0
 */
export const joinChance = ({kindness, greed, store, friendsFree}) => (friendsFree ? JOIN_CELLS[`${levelOf(kindness)}/${levelOf(greed)}/${store}`] : JOIN_FRIENDS_BUSY);

/**
 * Pure function. Days of need that a stock of food covers: points held (a unit's points plus its saturation, the player's rule) over what `persons` pay each day.
 * @param {Object<string, number>} stock - units by sim food kind (bread, fish, grain) @param {Object<string, number>} pointsPerUnit - hunger + saturation points of one unit of each kind @param {number} persons @param {number} dayPoints - points one person pays a day
 * @returns {number}
 * @example daysOfNeed({bread: 10, fish: 0}, {bread: 19.2, fish: 12}, 20, 5.69).toFixed(2) // "1.69"
 * @example daysOfNeed({}, {bread: 19.2}, 20, 5.69) // 0
 */
export const daysOfNeed = (stock, pointsPerUnit, persons, dayPoints) => Object.entries(pointsPerUnit).reduce((sum, [kind, pts]) => sum + (stock[kind] ?? 0) * pts, 0) / (persons * dayPoints);
