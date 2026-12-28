/**
 * The limit list: cards that may appear fewer than 3 times in a deck (0 = banned, 1 = one copy, 2 = two copies).
 * Each is here because it ends games or locks the opponent out too reliably (or draws too cheaply); the reason is next to the card.
 * The deck builder enforces the list. The prebuilt decks follow it (tests/limits.test.js).
 */
export const LIMITS = {
  'avalanche-writ': 1,     // clears both fields at once for one card; every deck can play it
  'avalanche-call': 1,     // clears the opponent's creatures and keeps golems
  'tidestorm-empress': 1,  // returns the whole opposing field to the hand when summoned
  'scorched-pact': 1,      // draws 2 for life alone, no card cost
  'ebb-and-flow': 1,       // draws 2 and returns counters, so it pays for itself
  'travelers-pack': 2,     // a free draw 2 that any deck can play, with only an attack drawback
  'overclock': 2,          // draws 2 with only a summon drawback
  'cull-the-weak': 2,      // draws 2 and the cost fuels the graveyard
};

/** Pure function. The text for a limited card's tooltip. @example limitText('avalanche-writ') // 'Limited to 1' */
export const limitText = id => (LIMITS[id] === 0 ? 'Banned' : `Limited to ${LIMITS[id]}`);

/**
 * Pure function. How many copies of a card a deck may hold.
 * @example copiesAllowed('no-such-card') // 3
 * @example copiesAllowed('avalanche-writ') // 1
 */
export const copiesAllowed = id => Math.min(3, LIMITS[id] ?? 3);
