/**
 * One goal owner (living-world plan A3, agents/plans/alive.md): a creature has one goal at a time, so shelter, bed, reactions and hunts
 * never fight over it and the creature does not twitch between them.
 *
 * Goals, highest first: flee (fleeTimer > 0: alive/reactions.js, a hit, a scare) > shelter (weather/gameplay.js found it a dry spot) >
 * bed (its sleeping spot at night) > meal (a gnome's place to eat: alive/life.js) > wander (its own AI around `home`). A higher goal takes over at once. A lower one takes over only after
 * the higher one has been unwanted for GOAL_HOLD seconds, so a want that flickers (rain near the threshold, a spot found and lost) does
 * not flip the creature back and forth. Sources never write `home`: they set a spot in `m.spots`, and the AI walks to `anchor(m)`.
 *
 * What a kind wants comes from its drives: `def.drives` in its bestiary record, else KIND_DRIVES here. The fields:
 *   shelter: "roof" (only under a roof) or "cover" (a roof or a tree), missing = it likes weather.
 *   dusk: "drink" (a herd walks to water at dusk, then beds down at home: alive/routines.js), missing = no evening routine.
 * Later items add `hours`, `eats` and `fears` (plan A4, A5). A gnome's hours and meals are in alive/daily.js and run by alive/life.js, which sets `spots.bed` and `spots.meal`.
 */

/** Goal levels: a higher number wins. */
export const GOAL = {wander: 0, meal: 1, bed: 2, shelter: 3, flee: 4};
/** Seconds a lower goal waits after the higher goal stops being wanted. */
export const GOAL_HOLD = 1;
/** Drives of the kinds that have no `def.drives`. Frogs and penguins like weather; hostile creatures and fliers ignore it. */
export const KIND_DRIVES = {
  gnome: {shelter: "roof"},
  fluffback: {shelter: "cover", dusk: "drink"}, sheep: {shelter: "cover", dusk: "drink"}, horse: {shelter: "cover", dusk: "drink"},
  deer: {shelter: "cover", dusk: "drink"}, goat: {shelter: "cover", dusk: "drink"},
  dog: {shelter: "cover"}, cat: {shelter: "cover"},
};
const NO_DRIVES = Object.freeze({});

/**
 * Query. The drives of a creature (its bestiary record's `drives`, else its kind's row in KIND_DRIVES).
 * @param {{kind: string, def: object}} m
 * @returns {{shelter?: "roof"|"cover", dusk?: "drink"}}
 * @example drivesOf({kind: "gnome", def: {}}).shelter // "roof"
 * @example drivesOf({kind: "mite", def: {}}).shelter // undefined
 */
export const drivesOf = m => m.def.drives ?? KIND_DRIVES[m.kind] ?? NO_DRIVES;

/**
 * Pure function. The goal a creature wants right now, before the hold.
 * @param {{fleeTimer: number, spots: {shelter: number[]|null, bed: number[]|null, meal?: number[]|null}}} m
 * @returns {number} a GOAL level
 * @example wantedGoal({fleeTimer: 0, spots: {shelter: [3, 4], bed: [9, 9]}}) // 3 (GOAL.shelter: rain beats bed)
 * @example wantedGoal({fleeTimer: 1.5, spots: {shelter: [3, 4], bed: null}}) // 4 (GOAL.flee)
 * @example wantedGoal({fleeTimer: 0, spots: {shelter: null, bed: null, meal: [1, 1]}}) // 1 (GOAL.meal)
 * @example wantedGoal({fleeTimer: 0, spots: {shelter: null, bed: null}}) // 0 (GOAL.wander)
 */
export function wantedGoal(m) {
  if (m.fleeTimer > 0) return GOAL.flee;
  if (m.spots.shelter) return GOAL.shelter;
  if (m.spots.bed) return GOAL.bed;
  if (m.spots.meal) return GOAL.meal;
  return GOAL.wander;
}

/** The spot of each goal level, by GOAL (flee and wander have none). */
const SPOT_OF = [null, "meal", "bed", "shelter", null];

/**
 * Command. Settles a creature's goal at time `now` (seconds): sets `m.goal`, `m.goalLast` (when the goal was last wanted) and
 * `m.goalSpot` (the spot it heads for, kept through the hold), and ends its AI's current leg (`m.timer` = 0) when the goal changes.
 * Returns the goal.
 * @param {object} m - a creature with `fleeTimer`, `spots`, `goal`, `goalLast`, `goalSpot`, `timer`
 * @param {number} now
 * @returns {number} a GOAL level
 */
export function settleGoal(m, now) {
  const want = wantedGoal(m);
  if (want >= m.goal || now - m.goalLast >= GOAL_HOLD) {
    if (want !== m.goal) m.timer = 0; // a new goal starts a new leg of its AI: no finishing a walk that led somewhere else
    m.goal = want; m.goalLast = now;
    const spot = SPOT_OF[want];
    m.goalSpot = spot ? m.spots[spot] : null;
  }
  return m.goal;
}

/**
 * Query. Where the creature's AI wanders around: its goal's spot, else its own `home`.
 * @param {{goalSpot: number[]|null, home: number[]}} m
 * @returns {number[]} [x, z]
 * @example anchor({goalSpot: [3, 4], home: [0, 0]}) // [3, 4]
 * @example anchor({goalSpot: null, home: [0, 0]}) // [0, 0]
 */
export const anchor = m => m.goalSpot ?? m.home;

/**
 * Query. Whether the creature is waiting at a spot (shelter, bed or a place to eat): it stays put there instead of wandering.
 * @param {{goal: number}} m
 * @returns {boolean}
 * @example settled({goal: GOAL.shelter}) // true
 * @example settled({goal: GOAL.wander}) // false
 */
export const settled = m => m.goal === GOAL.shelter || m.goal === GOAL.bed || m.goal === GOAL.meal;
