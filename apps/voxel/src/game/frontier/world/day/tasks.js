/**
 * The tasks of a villager's day (emergent days, owner's rule: "they should actually be agents"). A day is an ordered list of tasks that the BODY carries out: a body that arrives ends a "go" task, an
 * act that is done ends an "act" task, and the next one starts. The clock only gives DEADLINES (the legs of schedule.js): an act is cut at its leg's end, never started by it.
 * Glossary: task = {id, kind, leg, place, deadline, needs, total?}; kind = go | eat | work | sleep | stay; place = a whereIn-shaped place (spot, doing, hidden, route, round, meal) or a function
 * of the body (the seam for places that depend on the real world at the moment the task starts, such as the next untilled cell of a field); deadline = seconds since the routine day's midnight in the
 * person's own time, by which the leg's act must be over; routine day = the day of legs that runs from LEGS[0].from to LEGS[0].from + 1.
 * Every number here is invented, not approved by owner.
 */

/** Pure function. The kind of act a place asks for. @example actKind({doing: "works"}) // "work" @example actKind({meal: true, doing: "is eating at home"}) // "eat" @example actKind({doing: "is asleep"}) // "sleep" @example actKind({doing: "is at home"}) // "stay" */
export const actKind = place => (place.meal ? "eat" : /asleep|sleeps/.test(place.doing) ? "sleep" : place.doing === "works" ? "work" : "stay");

/**
 * Pure function. The tasks of a routine day: for each leg a "go" to the leg's place and an act at it. The go has the same deadline as the act (a body still walking when the leg ends has missed it).
 *
 * @param {Array<{name: string, from: number, to: number}>} legs - schedule.js LEGS
 * @param {(idx: number) => object} placeOf - the place of leg idx (life.js whereLeg)
 * @param {number} daySeconds - game seconds in a day
 * @param {(idx: number, place: object) => number} [totalOf] - seconds an act takes by itself (a meal's timeline); none: the act lasts to its deadline
 * @returns {object[]} tasks in order
 * @example tasksOf([{name: "work", from: 0.1, to: 0.2}], () => ({doing: "works", spot: [1, 2]}), 100).map(t => t.kind + "@" + t.deadline) // ["go@20", "work@20"]
 */
export function tasksOf(legs, placeOf, daySeconds, totalOf = () => Infinity) {
  return legs.flatMap((leg, idx) => {
    const place = placeOf(idx), kind = actKind(place), deadline = leg.to * daySeconds, needs = place.needs ?? null;
    return [{id: `${leg.name}:go`, kind: "go", leg: idx, place, deadline, needs}, {id: `${leg.name}:${kind}`, kind, leg: idx, place, deadline, needs, total: totalOf(idx, place)}];
  });
}

/** Pure function. The place of a task for a body: a function place is asked with the body (the seam), a plain place is itself. @example placeFor({place: {spot: [1, 2]}}, {}).spot // [1, 2] @example placeFor({place: b => ({spot: [b.x, 0]})}, {x: 5}).spot // [5, 0] */
export const placeFor = (task, body) => (typeof task.place === "function" ? task.place(body) : task.place);

/**
 * Pure function. The routine day a time falls in, and the seconds into it: a day runs from `from` of its first leg to the same time next day, so the night after midnight belongs to the day before.
 * @param {number} days - the person's own time in days since the world began (clock + START_TIME + their trade's shift) @param {number} first - LEGS[0].from
 * @returns {{k: number, rel: number}} rel in days
 * @example routineOf(3.5, 0.02) // {k: 3, rel: 0.5}
 * @example routineOf(4.01, 0.02) // {k: 3, rel: 1.01} (still the night of day 3)
 */
export const routineOf = (days, first) => { const k = Math.floor(days - first); return {k, rel: days - k}; };
