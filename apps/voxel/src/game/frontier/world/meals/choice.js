/**
 * Where a person eats a meal, and the reason the resident card can say, from facts the snapshot and the plan hold (food in store, a house, a seat at its table, whether their work keeps them out through the
 * midday break). Pure: the same facts always give the same place, so it reads the same at any speed. The sim has no meal or hunger-for-company need; nothing here adds one. There is no meal hour that a meal
 * must fit: a person who gets home late sits down when they get there and the household waits for those on their way. Wording invented, not approved by owner.
 *
 * Glossary: kind = the place and manner of a meal: `table` (at the table of their own house, with their household), `picnic` (out at their workplace with the workmates, from the pack they took from the larder at
 * breakfast), `bare` (no house: no table to eat at yet), `hand` (their house has no seat left for them, so a bite from the hand), `hungry` (the town has no food in store, so no dish is served and no pack is taken).
 */

/** The kinds of meal and the words of the resident card for each: `doing` is the schedule word (peoplecard.js knows it), `why` the reason. */
export const MEAL_KINDS = {
  table: {doing: "is eating at home", why: "the household eats together at the table of its house, and waits for those who are on their way home"},
  picnic: {doing: "is having a picnic with workmates", after: "is resting after the picnic", why: "the walk home and back would take longer than the meal itself, so they stay out at work through midday: they took a pack from the larder at breakfast and eat it with the workmates"},
  bare: {doing: "is without a table", why: "they have no house in town, and the tavern and the hall have no table to eat at yet"},
  hand: {doing: "eats on the go", why: "there is no seat left at the table of their house, so a bite from the hand will do"},
  hungry: {doing: "has nothing to eat", why: "the larder of their house holds no bread or fish (for a person the sim feeds: the town has none in store), so no dish is served and no pack could be taken"},
};

/**
 * Pure function. The kind of meal of a person, in order: no food in store -> hungry; no house -> bare; a house but no seat for them -> hand; work keeps them out through the midday break and they have a pack
 * -> picnic; otherwise the table of their house.
 *
 * @param {{dish: string|null, hasHouse: boolean, hasSeat: boolean, packed?: boolean}} facts - dish: the dish the town can serve them (null: none); hasSeat: their house has a seat at its table for them;
 *   packed: this meal is the midday one of a person whose work keeps them out, and they took a pack at breakfast
 * @returns {{kind: string, doing: string, why: string}}
 * @example mealKind({dish: "plate_bread", hasHouse: true, hasSeat: true}).kind // "table"
 * @example mealKind({dish: null, hasHouse: true, hasSeat: true}).kind // "hungry"
 * @example mealKind({dish: "porridge", hasHouse: false, hasSeat: false}).kind // "bare"
 * @example mealKind({dish: "roast_fish", hasHouse: true, hasSeat: true, packed: true}).kind // "picnic"
 * @example mealKind({dish: "roast_fish", hasHouse: true, hasSeat: false}).kind // "hand"
 */
export function mealKind({dish, hasHouse, hasSeat, packed = false}) {
  const kind = !dish ? "hungry" : !hasHouse ? "bare" : !hasSeat ? "hand" : packed ? "picnic" : "table";
  return {kind, ...MEAL_KINDS[kind]};
}
