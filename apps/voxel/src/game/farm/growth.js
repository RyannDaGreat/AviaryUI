/**
 * When a farmer clears the next cell of ground (main's ruling, not approved by the owner): while it pays him. It pays when (1) the wheat has a use (the household is short, or he knows a buyer: he sold grain or was
 * asked for grain within the last year), (2) a cell brings wheat beyond the seed it takes, and (3) the work the cell costs him fits in the idle seconds of his work window (a farmer with time on his hands is the
 * one who expands; a farmer with no idle time is at the limit of his day). No cap and no radius: the time the farmer measures on his own field (walk included) is the brake.
 * Every number here is invented, not approved by owner.
 */

/**
 * What a farmer can know of a cell's yield (main's ruling: no number of the far sim is read by a near body): first the record of a field that has stood a year (his own, else one he sees: a neighbour's), read as
 * wheat picked, seed sown, cells held and days stood; before any such field, what the plant itself shows him: the wheat a ripe crop drops (the block's own drop range), the seed it gives back, and the crops the
 * season clock lets a plant ripen in a year (farm/fields.js growthBeforeFrost over a year, over the days a crop needs). Pure data, no constants of the far sim.
 *
 * @typedef {{picked: number, sown: number, cells: number, daysStood: number}} FieldRecord - wheat picked from the field's own crops, sowings made, cells held now, days the field has stood
 * @typedef {{cropsYear: number, wheatPerCrop: number, seedBack: number}} PlantFacts - crops a plant ripens in a year, wheat a ripe crop drops (mean), seed items a cut gives back (0 to 1)
 */

/** The kinds of a farmer's time (FieldWork `field.spent`) that are no cost of a cell: nothing to do ("idle") and work he does only for lack of other work ("optional": setting fence posts). Both are spare time. */
export const SPARE_KINDS = ["idle", "optional"];

/**
 * Pure function. Game seconds one cell costs a farmer in a day: what his field's work cost per sowing (all seconds at work except idle, walk included, over the sowings made) times the sowings a cell
 * gets in a year (`cropsYear`), spread over the days of the year. Before anything has been sown (nothing measured) the seconds the acts of one sowing take by the act table (`knownSowing`), never nothing and never Infinity.
 *
 * @param {Object<string, number>} spent - game seconds by kind a field's farmers spent (FieldWork `field.spent`)
 * @param {number} sown - sowings made on the field
 * @param {number} daysPerYear
 * @param {number} knownSowing - game seconds of the acts of one sowing by the act table, used while nothing is sown
 * @param {number} cropsYear - sowings a cell gets in a year (cropsYear below)
 * @returns {number}
 *
 * @example cellSecondsPerDay({walk: 600, use: 300, idle: 900}, 100, 12, 0.6, 2) // 1.5 (9 s a sowing, 2 sowings a year, over 12 days)
 * @example cellSecondsPerDay({idle: 900}, 0, 12, 0.84, 2) // 0.14 (a farmer who never worked a cell: 0.84 s of acts a sowing, 2 a year, over 12 days)
 */
export function cellSecondsPerDay(spent, sown, daysPerYear, knownSowing, cropsYear) {
  if (sown < 1) return knownSowing * cropsYear / daysPerYear;
  const work = Object.entries(spent).reduce((n, [kind, s]) => n + (SPARE_KINDS.includes(kind) ? 0 : s), 0);
  return work / sown * cropsYear / daysPerYear;
}

/**
 * Pure function. The first record of a field that has stood a full year and holds cells (the list is in the order he trusts: his own field, then those he sees), or null.
 *
 * @param {FieldRecord[]} records
 * @param {number} daysPerYear
 * @returns {FieldRecord|null}
 *
 * @example yearRecord([{picked: 5, sown: 4, cells: 25, daysStood: 3}, {picked: 300, sown: 100, cells: 40, daysStood: 24}], 12).cells // 40 (his own has not stood a year: the neighbour's does)
 * @example yearRecord([{picked: 5, sown: 4, cells: 25, daysStood: 3}], 12) // null
 */
export const yearRecord = (records, daysPerYear) => records.find(r => r.cells >= 1 && r.daysStood >= daysPerYear) ?? null;

/**
 * Pure function. Sowings a cell gets in a year: read from a field that has stood a year (sowings over cell-years), else what the season clock lets a plant ripen (`plant.cropsYear`).
 *
 * @param {FieldRecord[]} records - his own field first, then the fields he sees
 * @param {number} daysPerYear
 * @param {PlantFacts} plant
 * @returns {number}
 *
 * @example cropsYear([{picked: 300, sown: 100, cells: 40, daysStood: 24}], 12, {cropsYear: 2, wheatPerCrop: 1.5, seedBack: 0.9}) // 1.25 (100 sowings over 40 cells and 2 years)
 * @example cropsYear([], 12, {cropsYear: 2, wheatPerCrop: 1.5, seedBack: 0.9}) // 2
 */
export function cropsYear(records, daysPerYear, plant) {
  const r = yearRecord(records, daysPerYear);
  return r ? r.sown / (r.cells * r.daysStood / daysPerYear) : plant.cropsYear;
}

/**
 * Pure function. The wheat a cell gives a farmer in a year, net of the seed sown: read from a field that has stood a year (his own, else a neighbour's he sees), else what the plant shows him
 * (crops a year, times the wheat a crop drops less the seed item it does not give back).
 *
 * @param {FieldRecord[]} records - his own field first, then the fields he sees
 * @param {number} daysPerYear
 * @param {PlantFacts} plant
 * @returns {number}
 *
 * @example cellWheatYear([{picked: 300, sown: 100, cells: 40, daysStood: 24}], 12, {cropsYear: 2, wheatPerCrop: 1.5, seedBack: 0.9}) // 2.5 (200 net over 40 cells and 2 years)
 * @example cellWheatYear([{picked: 5, sown: 4, cells: 25, daysStood: 3}], 12, {cropsYear: 2, wheatPerCrop: 1.5, seedBack: 0.9}) // 2.8 (no year stood: 2 crops of 1.5 wheat less 0.1 seed each)
 */
export function cellWheatYear(records, daysPerYear, plant) {
  const r = yearRecord(records, daysPerYear);
  return r ? (r.picked - r.sown) / (r.cells * r.daysStood / daysPerYear) : plant.cropsYear * (plant.wheatPerCrop - (1 - plant.seedBack));
}

/**
 * Pure function. Why the next cell does not pay the farmer, in words; null when it pays. A cell pays when the wheat it gives is wanted (the household's yearly need not yet met by the cells held, or
 * the wheat a known buyer asked for within the year not yet met), it gives wheat beyond its seed, and the seconds it costs fit in the farmer's idle seconds. No count and no radius is named: only wants, wheat and time.
 *
 * @param {{short: boolean, cells: number, needCells: number, demandWheat: number, idleSeconds: number, cellSeconds: number, netWheat: number}} p - the household is short of wheat now; cells held; cells the household's yearly need takes; wheat a year the known buyers asked for (Infinity: any); his idle game seconds a day in his work window; the seconds a cell costs a day; net wheat a cell gives a year
 * @returns {string|null}
 *
 * @example whyNotPay({short: false, cells: 40, needCells: 33, demandWheat: 24.2, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42}) // null (the buyer's 24.2 wheat a year takes 10 cells beyond the 33: 40 < 43)
 * @example whyNotPay({short: false, cells: 33, needCells: 33, demandWheat: 0, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42}) // "the wheat of 33 cells is all the household and the buyers he knows want"
 * @example whyNotPay({short: true, cells: 10, needCells: 33, demandWheat: 0, idleSeconds: 0.5, cellSeconds: 1.5, netWheat: 2.42}) // "no idle time left in his work window (0.5 s a day, a cell costs 1.5 s)"
 */
export function whyNotPay({short, cells, needCells, demandWheat, idleSeconds, cellSeconds, netWheat}) {
  if (!(netWheat > 0)) return "a cell gives no wheat beyond its seed";
  if (!short && cells >= needCells + demandWheat / netWheat) return `the wheat of ${cells} cells is all the household and the buyers he knows want`;
  if (idleSeconds < cellSeconds) return `no idle time left in his work window (${idleSeconds.toFixed(1)} s a day, a cell costs ${cellSeconds.toFixed(1)} s)`;
  return null;
}

/**
 * Pure function. How many more cells pay the farmer now (the seed he must hold to sow them): the cells the wants still ask for (the household's need and the buyers' wheat beyond the cells held; any number when
 * the household is short), the cells his idle seconds fit, or the cells his hands sow before the growth runs out (`handCells`: cellsByHand), whichever is fewest, at least 1 when the next cell pays; 0 when it does not (whyNotPay). Not a cap: it is the wants and the farmer's time.
 *
 * @param {object} p - as whyNotPay, and `handCells`: the cells his hands can sow before the growth runs out (cellsByHand)
 * @returns {number}
 *
 * @example roomForCells({short: false, cells: 20, needCells: 33, demandWheat: 0, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42, handCells: 500}) // 13 (the need asks 13 more cells; 26 fit the time)
 * @example roomForCells({short: true, cells: 20, needCells: 33, demandWheat: 0, idleSeconds: 2900, cellSeconds: 2.2, netWheat: 2.42, handCells: 60}) // 60 (a household with no wheat wants any number: his hands sow 60 before the frost)
 * @example roomForCells({short: false, cells: 20, needCells: 33, demandWheat: 0, idleSeconds: 6, cellSeconds: 1.5, netWheat: 2.42}) // 4 (only 4 cells fit the idle time)
 * @example roomForCells({short: false, cells: 33, needCells: 33, demandWheat: 0, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42}) // 0
 */
export function roomForCells(p) {
  if (whyNotPay(p) !== null) return 0;
  const wanted = p.short ? Infinity : p.needCells + p.demandWheat / p.netWheat - p.cells;
  return Math.max(1, Math.floor(Math.min(wanted, p.idleSeconds / p.cellSeconds, p.handCells)));
}

/** Pure function. Whether the next cell pays the farmer (whyNotPay says no reason). @param {object} p - as whyNotPay @returns {boolean} @example cellPays({short: true, cells: 10, needCells: 33, demandWheat: 0, idleSeconds: 40, cellSeconds: 1.5, netWheat: 2.42}) // true */
export const cellPays = p => whyNotPay(p) === null;

/**
 * Pure function. The idle seconds a day a farmer has at work, as he measured them: the mean of the days he worked the field that are over; with none over yet, the day running (his first day's number, as before). One day's number
 * (a day he waited at a stall for a buyer: 278 s, the day before 21 s) is not his rate, so it does not size what he buys for the days to come.
 *
 * @param {{total: number, days: number, today: number}} had - idle seconds summed over the days that are over, how many those are, and the day running so far
 * @returns {number}
 *
 * @example measuredIdle({total: 299, days: 2, today: 5}) // 149.5 (days of 21 s and 278 s: the mean, not the last 278)
 * @example measuredIdle({total: 0, days: 0, today: 21}) // 21 (no day is over yet: the first day's number)
 * @example measuredIdle({total: 60, days: 3, today: 0}) // 20
 */
export const measuredIdle = ({total, days, today}) => (days > 0 ? total / days : today);

/**
 * Pure function. The cells a farmer's own hands can sow before the growth runs out (not approved by the owner): the days still left to sow in (the growth left, less the days a crop takes to ripen) times the spare seconds he has a day, over the seconds one cell takes to sow.
 *
 * @param {number} idleSeconds - spare seconds a day (seconds he could have worked a cell) @param {number} daysLeft - game days in which a sowing can still ripen @param {number} secondsPerCell - seconds to sow one cell
 * @returns {number} whole cells
 *
 * @example cellsByHand(2900, 8, 6) // 3866 (a whole day spare, eight days left)
 * @example cellsByHand(300, 8, 6) // 400
 * @example cellsByHand(300, 0, 6) // 0 (the growth has run out)
 */
export const cellsByHand = (idleSeconds, daysLeft, secondsPerCell) => Math.floor(Math.max(0, daysLeft) * idleSeconds / secondsPerCell);
