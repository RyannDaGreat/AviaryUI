/**
 * Where a person eats a meal, and the reason the resident card can say, from facts the snapshot and the plan hold (food in store, a house, a seat at its table, whether the walk home and the meal fit in the
 * meal hour). Pure: the same facts always give the same place, so it reads the same at any speed. The sim has no meal or hunger-for-company need; nothing here adds one. Wording invented, not approved by owner.
 *
 * Glossary: kind = the place and manner of a meal: `table` (at the table of their own house, with their household), `bare` (no house: no table to eat at yet),
 * `hand` (pressed: a bite from the hand on the spot, the walk home and the meal do not fit the meal hour, or no seat is left at their table), `hungry` (the town has no food in store, so no dish is served and they go without).
 */

/** The kinds of meal and the words of the resident card for each: `doing` is the schedule word (peoplecard.js knows it), `why` the reason. */
export const MEAL_KINDS = {
  table: {doing: "is eating at home", why: "the household eats together at the table of its house"},
  bare: {doing: "is without a table", why: "they have no house in town, and the tavern and the hall have no table to eat at yet"},
  hand: {doing: "eats on the go", why: "home is too far to eat there within the meal hour, or no seat is left at its table, so a bite from the hand will do"},
  hungry: {doing: "has nothing to eat", why: "the town has no bread, fish or grain in store, so no dish is served"},
};

/**
 * Pure function. The kind of meal of a person, in order: no food in store -> hungry; a house with a seat for them and time for the walk and the meal -> table; a house but no seat -> hand;
 * no house -> bare.
 *
 * @param {{dish: string|null, hasHouse: boolean, hasSeat: boolean, fits: boolean}} facts - dish: the dish the town can serve them (null: none); hasSeat: their house has a seat at its table for them; fits: the walk home and the meal end within the meal hour
 * @returns {{kind: string, doing: string, why: string}}
 * @example mealKind({dish: "plate_bread", hasHouse: true, hasSeat: true, fits: true}).kind // "table"
 * @example mealKind({dish: null, hasHouse: true, hasSeat: true, fits: true}).kind // "hungry"
 * @example mealKind({dish: "porridge", hasHouse: false, hasSeat: false, fits: true}).kind // "bare"
 * @example mealKind({dish: "roast_fish", hasHouse: true, hasSeat: true, fits: false}).why // "home is too far to eat there within the meal hour, so a bite from the hand will do"
 */
export function mealKind({dish, hasHouse, hasSeat, fits}) {
  const kind = !dish ? "hungry" : !hasHouse ? "bare" : !fits || !hasSeat ? "hand" : "table";
  return {kind, ...MEAL_KINDS[kind]};
}
