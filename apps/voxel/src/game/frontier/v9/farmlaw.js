// RF1 (econ10; theory16's law, working standard, not approved by the owner): the far farmer's wheat from what the near bodies measured, not from an invented rate.
// Per farmer-year: sowings S_far = min(S_cells, S_hand) with S_cells = N x kappa_max (N cells a farmer holds, kappa_max crops a cell-year of the plot clock) and S_hand = field seconds / seconds a sowing takes.
// S_reach (cells with a reaping errand path and a seated farmer) and S_want (cells the pays rule allows) are NOT modelled in the far: UNMODELLED, see unmatched.txt. rho = sowings seen / S_far is REPORTED, never fitted.
// No import from data.js (data.js imports this file).

/**
 * The near facts, one town (Glenrock v9, 14 farmers, 24 game days = 2 years, 60 cells a farmer rig grant, after the seating fix 4af70f0a2): NODE-ONLY (no page run), one town, one run: not MATCHED.
 * Source: agents/.scratchpad/farm6/j5_seat_cpf60_24d.json through farm6/fc2table.mjs (cells, reaps, wheat per reap, grain and seed items sown, gross and net) and econ10/farm_seasons.mjs (season shares, field seconds);
 * Seed returned per reap = seedItemsSown / reaps of the same j5 run (.742; farm6's j2 had theta .84 x .9 = .756 per reap); kappaMax 2 is the dry plot clock (farm6 plotkappa.mjs), wet share 0 (no watering code); secondsPerSowing 24.4 is farm5 FC1 (use 2.08 + break .12 + wait .77 + walk 21.4).
 */
export const NEAR_RF1 = {
  farmers: 14, years: 2, cellsPerFarmer: 59.4, kappaMax: 2, wetShare: 0, kappaMaxWet: 5,
  reaps: 1886, wheatPerReap: 1.48, grainSown: 1086, seedItemsSown: 1400,
  fieldSecondsPerFarmerYear: 3679, secondsPerSowing: 24.4,
  grossPerFarmerYear: 99.4, netPerFarmerYear: 60.6,
  seasonShare: [0.0029, 0.5792, 0.3805, 0.0374], // wheat picked up by season, pooled over the two years: spring, summer, autumn, winter
};

/**
 * Pure function. The near sowing rule for one day: seed items in the sack first, then the wheat picked at the day's reaps, grain from the household's store only for what is still short.
 *
 * @param {number} need - seed to sow today's cells (centi-units)
 * @param {number} sack - seed items held (centi-units)
 * @param {number} harvest - wheat the day's reaps give (centi-units)
 * @returns {{fromSack: number, fromHarvest: number, short: number}} short = what the household's store must give
 *
 * @example seedSplit(1000, 400, 1100) // {fromSack: 400, fromHarvest: 600, short: 0}
 * @example seedSplit(1000, 0, 300) // {fromSack: 0, fromHarvest: 300, short: 700}
 */
export function seedSplit(need, sack, harvest) {
  const fromSack = Math.min(sack, need), fromHarvest = Math.min(harvest, need - fromSack);
  return {fromSack, fromHarvest, short: need - fromSack - fromHarvest};
}

/**
 * Pure function. The far farm parameters (FARM_V2 shape) and the law's terms from near facts.
 *
 * @param {object} near - NEAR_RF1-shaped facts
 * @returns {{farmV2: {cellsInTime: number, cropsPerYear: number, wheatPerCell: number, seedBackPerCell: number, seedSownPerCell: number}, terms: object, binding: string, gross: number, net: number, rho: number, p: number, season: number[]}}
 *
 * @example rf1Farm(NEAR_RF1).farmV2.wheatPerCell // 1.1248 (p .758 reaped per sowing x 1.48 wheat a reap)
 * @example rf1Farm(NEAR_RF1).gross // 133.6 wheat a farmer-year (near 99.4), rho = .75 reported
 */
export function rf1Farm(near) {
  const kappa = near.kappaMax * (1 - near.wetShare) + near.kappaMaxWet * near.wetShare;
  const sowingsSeen = (near.grainSown + near.seedItemsSown) / near.farmers / near.years;
  const p = near.reaps / (near.grainSown + near.seedItemsSown); // share of sowings that were reaped in the window
  const S_cells = near.cellsPerFarmer * kappa, S_hand = near.fieldSecondsPerFarmerYear / near.secondsPerSowing;
  const S_far = Math.min(S_cells, S_hand), binding = S_far === S_cells ? "cells" : "hand";
  const R = p * S_far, gross = near.wheatPerReap * R;
  const seedFromReaps = near.seedItemsSown / near.reaps * R, grainSown = Math.max(0, S_far - seedFromReaps);
  const lossPerSowing = grainSown / S_far; // the far's sowFarm sows 1 and gets back seedBackPerCell: the rest is grain consumed
  const farmV2 = {cellsInTime: near.cellsPerFarmer, cropsPerYear: S_far / near.cellsPerFarmer, wheatPerCell: p * near.wheatPerReap, seedBackPerCell: 1 - lossPerSowing, seedSownPerCell: 1};
  const season = near.seasonShare.map(s => s * near.seasonShare.length);
  return {farmV2, terms: {S_cells, S_hand, S_far}, binding, gross, net: gross - grainSown, rho: sowingsSeen / S_far, p, season};
}
