/**
 * Set bonuses and single-piece perks of the military armour (data.js and batch3.js MILITARY_SETS). Wearing all four pieces of a set gives its bonus
 * (armor/catalog.js `wornEffects` reads `set` and `setBonus` of every worn piece); a few single pieces carry a perk of their own.
 * Pure data and pure functions, so the tests run in node.
 */

/** Pieces a set has: the number of worn pieces of one set that gives its bonus. */
export const SET_SIZE = 4;

/**
 * Bonus of each set: `points` are armour points added, any other field is an armour effect (armor/catalog.js EFFECT_KEYS) that counts when it beats the pieces' own.
 * `line` is the plain sentence the tooltips and the Pack show.
 */
export const SET_BONUS = {
  field: {points: 3, line: "3 more armour."},
  assault: {points: 4, heat: 0.2, line: "4 more armour and 20% off fire and blasts."},
  recon: {speed: 0.35, jump: 0.2, line: "You run 35% faster and jump higher."},
  sapper: {points: 2, heat: 0.9, line: "2 more armour and 90% off fire and blasts."},
  heavy: {points: 8, line: "8 more armour."},
  stealth: {speed: 0.35, fall: 0.6, line: "You run 35% faster and soak 60% of a fall."},
  pilot: {breath: 5, fall: 0.8, line: "Breath lasts five times longer and 80% of a fall is soaked."},
};

/** Perks of single pieces (item key -> armour effect fields). They add to the `effects` a set already gives its pieces. */
export const PIECE_PERKS = {
  field_helmet: {glow: 6}, recon_helmet: {glow: 9}, assault_vest: {heat: 0.25}, assault_boots: {fall: 0.3}, heavy_vest: {heat: 0.4}, heavy_boots: {fall: 0.4},
  stealth_helmet: {glow: 4}, sapper_helmet: {glow: 7}, pilot_vest: {heat: 0.2},
};

/**
 * Pure function. The item options that make a piece part of a set: its set key and the set's bonus, and its own perk.
 *
 * @param {string} setKey - "recon"
 * @param {string} pieceKey - "recon_helmet"
 * @returns {object}
 *
 * @example pieceOptions("recon", "recon_helmet") // {set: "recon", setBonus: {speed: 0.35, jump: 0.2, line: "You run 35% faster and jump higher."}, glow: 9}
 * @example pieceOptions("field", "field_vest").set // "field"
 */
export const pieceOptions = (setKey, pieceKey) => ({set: setKey, setBonus: SET_BONUS[setKey], ...PIECE_PERKS[pieceKey]});
