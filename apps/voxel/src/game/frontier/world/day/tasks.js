/**
 * The tasks of a villager's day (emergent days, owner's rule: "they should actually be agents"). A day is an ordered list of tasks that the BODY carries out: a body that arrives ends a "go" task, an
 * act that is done ends an "act" task, and the next one starts. The clock only gives DEADLINES (the legs of schedule.js): an act is cut at its leg's end, never started by it.
 * Glossary: task = {id, kind, leg, place, deadline, needs, total?}; kind = go | eat | work | sleep | stay; place = a whereIn-shaped place (spot, doing, hidden, route, round, meal) or a function
 * of the body (the seam for places that depend on the real world at the moment the task starts, such as the next untilled cell of a field); deadline = seconds since the routine day's midnight in the
 * person's own time, by which the leg's act must be over; routine day = the day of legs that runs from LEGS[0].from to LEGS[0].from + 1.
 * Every number here is invented, not approved by owner (the "clock" rule's HUNGRY_AFTER, TIRED_AFTER, MEAL_WINDOW_SHARE; the "body" rule, collapseWork and needStop below, has none: it reads the player's hunger and the sunset).
 */
import {SPRINT_BLOCKED} from "./hunger.js";
import {skyScaleAt} from "../../match/daycycle.js";
import {DARK_SPAWN, OPEN_SKY} from "../../../enemies/night.js";

/** Pure function. The kind of act a place asks for. @example actKind({doing: "works"}) // "work" @example actKind({meal: true, doing: "is eating at home"}) // "eat" @example actKind({doing: "is asleep"}) // "sleep" @example actKind({doing: "is at home"}) // "stay" */
export const actKind = place => (place.meal ? "eat" : /asleep|sleeps/.test(place.doing) ? "sleep" : place.doing === "works" ? "work" : "stay");

/**
 * Pure function. The deadline of the tasks of a leg: seconds from the routine day's midnight. A meal with a length of its own (a timeline) is never cut to fit its leg (life.js lagOf: "no meal is cut to
 * fit a window"): its walk and its eating may run to the end of the leg after, and that leg's own tasks then start late. Every other act ends with its leg.
 * @param {Array<{to: number}>} legs @param {number} idx @param {number} total - seconds the act takes by itself, Infinity when it has no length of its own @param {number} daySeconds @returns {number}
 * @example deadlineOf([{to: 0.1}, {to: 0.2}], 0, 5, 100) // 20 (a meal of 5 s may run into the next leg)
 * @example deadlineOf([{to: 0.1}, {to: 0.2}], 0, Infinity, 100) // 10
 */
export const deadlineOf = (legs, idx, total, daySeconds) => (Number.isFinite(total) ? legs[Math.min(idx + 1, legs.length - 1)].to : legs[idx].to) * daySeconds;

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
  const tasks = [];
  legs.forEach((leg, idx) => {
    const place = placeOf(idx), before = idx > 0 ? placeOf(idx - 1) : null;
    if (carriesOn(before, place)) { tasks.slice(-2).forEach(t => { t.deadline = leg.to * daySeconds; }); return; } // the same work through the next leg: one stretch, not a walk home and back
    const kind = actKind(place), total = totalOf(idx, place), deadline = deadlineOf(legs, idx, total, daySeconds), needs = place.needs ?? null;
    tasks.push({id: `${leg.name}:go`, kind: "go", leg: idx, place, deadline, needs}, {id: `${leg.name}:${kind}`, kind, leg: idx, place, deadline, needs, total});
  });
  return tasks;
}

/**
 * Pure function. Whether a leg's act is the same act at the same spot as the leg before's (a worker without a stall carries on through the market leg: schedule.js whereIn): one stretch, not a trip. A
 * farmer's day is planned stretch by stretch (a round with byDay): their stretches stay apart; a meal and a sleep are their own.
 * @param {object|null} before - place of the leg before @param {object} place @returns {boolean}
 * @example carriesOn({doing: "works", spot: [1, 2]}, {doing: "works", spot: [1, 2]}) // true
 * @example carriesOn({doing: "works", spot: [1, 2]}, {doing: "works", spot: [4, 4]}) // false (another place)
 */
export const carriesOn = (before, place) => !!before && !!place.spot && before.doing === place.doing && !place.meal && before.spot[0] === place.spot[0] && before.spot[1] === place.spot[1] && !place.round?.byDay && !/asleep|sleeps/.test(place.doing);

/**
 * Pure function. The tasks of a routine day of a worker with a midday pack (a far worker: life.js packDay). The breakfast ends with the pack in the hand; the walk to the workplace carries it to its
 * set-down slot and sets it down ("set"); the morning and the market leg are ONE stretch of work (one task, to the end of the market leg); at midday the worker walks to the slot and eats the picnic;
 * the afternoon works; at supper the worker walks to where the empty pack lies, picks it up ("pick") and carries it home to the larder before the meal. `packAt` says where the pack is during a task
 * (null: in a hand or the larder, "dry" / "put": lying at that slot, "set" / "picnic" / "pick": decided by the act's own seconds, emergent.js packOnGround).
 *
 * @param {Array<{name: string, from: number, to: number}>} legs @param {(idx: number) => object} placeOf @param {number} daySeconds
 * @param {(idx: number, place: object, tag?: string) => number} totalOf - seconds an act takes by itself @param {{dry: {at: number[]}, put: {at: number[]}, door: number[]}} pack - slots and the doorstep
 * @returns {object[]} tasks in order
 * @example packTasksOf([{name: "breakfast", from: 0, to: 0.1}, {name: "work", from: 0.1, to: 0.2}, {name: "market", from: 0.2, to: 0.3}, {name: "lunch", from: 0.3, to: 0.4}, {name: "work", from: 0.4, to: 0.5}, {name: "supper", from: 0.5, to: 0.6}], () => ({doing: "works", spot: [0, 0]}), 100, () => Infinity, {dry: {at: [1, 1]}, put: {at: [1, 1]}, door: [5, 5]}).map(t => t.id).slice(2, 6).join() // "work:go-dry,work:set,work:go,work:work"
 */
export function packTasksOf(legs, placeOf, daySeconds, totalOf, pack) {
  const at = i => legs[i].to * daySeconds, first = n => legs.findIndex(l => l.name === n), morning = first("work"), afternoon = legs.findLastIndex(l => l.name === "work"), market = first("market"), lunch = first("lunch"), supper = first("supper");
  const go = (id, leg, deadline, place, more = {}) => ({id, kind: "go", leg, place, deadline, needs: null, ...more});
  const pair = (idx, more = {}) => { const place = placeOf(idx), kind = actKind(place), total = totalOf(idx, place), deadline = deadlineOf(legs, idx, total, daySeconds); return [go(`${legs[idx].name}:go`, idx, deadline, place, more), {id: `${legs[idx].name}:${kind}`, kind, leg: idx, place, deadline, needs: null, total, ...more}]; };
  return legs.flatMap((leg, idx) => {
    const place = placeOf(idx);
    if (idx === market) return []; // one stretch with the morning's work
    if (idx === morning) {
      const stretch = {...place, doing: "works"}, end = at(market);
      return [go("work:go-dry", idx, end, {...place, spot: pack.dry.at}, {at: pack.dry.at, carry: "pack", packAt: null}),
        {id: "work:set", kind: "set", leg: idx, place: {...place, spot: pack.dry.at, doing: "is walking"}, deadline: end, needs: null, total: totalOf(idx, place, "set"), tag: "set", packAt: "set"},
        go("work:go", idx, end, stretch, {packAt: "dry"}), {id: "work:work", kind: actKind(stretch), leg: idx, place: stretch, deadline: end, needs: null, total: Infinity, packAt: "dry"}];
    }
    if (idx === lunch) { const total = totalOf(idx, place), deadline = deadlineOf(legs, idx, total, daySeconds); return [go("lunch:go-dry", idx, deadline, {...place, spot: pack.dry.at}, {at: pack.dry.at, packAt: "dry"}), {id: "lunch:eat", kind: "eat", leg: idx, place, deadline, needs: null, total, tag: "picnic", packAt: "picnic"}]; }
    if (idx === afternoon) return pair(idx, {packAt: "put"});
    if (idx === supper) {
      const total = totalOf(idx, place), deadline = deadlineOf(legs, idx, total, daySeconds);
      return [go("supper:go-put", idx, deadline, {...place, spot: pack.put.at}, {at: pack.put.at, packAt: "put"}),
        {id: "supper:pick", kind: "pick", leg: idx, place: {...place, spot: pack.put.at, doing: "is walking"}, deadline, needs: null, total: totalOf(idx, place, "pick"), tag: "pick", packAt: "pick"},
        go("supper:go", idx, deadline, place, {at: pack.door, carry: "pack_empty", packAt: null}), {id: "supper:eat", kind: "eat", leg: idx, place, deadline, needs: null, total, packAt: null}];
    }
    return pair(idx, {packAt: null});
  });
}

/** Hunger, tiredness, dusk and the share of a meal's window a work stretch may run into, all invented, not approved by owner: days of the person's own time since the last meal ended / since they woke / of the day's clock (sunset is 0.5). */
const HUNGRY_AFTER = 0.18, TIRED_AFTER = 0.55, MEAL_WINDOW_SHARE = 0.5;

/**
 * Pure function. Work no longer ends by the leg's bell: a work act (and the walk to it) may run on into the window of the next meal, up to its middle (so a person who never gets hungry still eats inside the
 * window); what ends it sooner is the body's state (workStop). Marks the work acts `until: true`. Tasks that are not work (meals, sleep, markets, lessons, the evening) are appointments and keep their deadlines.
 * @param {object[]} tasks - tasksOf / packTasksOf @param {Array<{from: number, to: number}>} legs @param {number} daySeconds @returns {object[]} new task list
 * @example untilNeeded([{kind: "go", leg: 0, deadline: 20}, {kind: "work", leg: 0, deadline: 20}, {kind: "eat", leg: 1, deadline: 40}], [{from: 0.1, to: 0.2}, {from: 0.3, to: 0.4}], 100).map(t => t.deadline) // [35, 35, 40]
 */
export const untilNeeded = (tasks, legs, daySeconds) => tasks.map((task, i) => {
  const works = task.kind === "work", walksToWork = task.kind === "go" && tasks[i + 1]?.kind === "work" && tasks[i + 1].leg === task.leg;
  const meal = works || walksToWork ? tasks.slice(i).find(t => t.kind === "eat") : null;
  if (!meal) return task;
  const leg = legs[meal.leg];
  return {...task, deadline: Math.max(task.deadline, (leg.from + (leg.to - leg.from) * MEAL_WINDOW_SHARE) * daySeconds), until: works};
});

/**
 * Pure function. Why a person at work stops now, from their body's state: "dark" (the body layer says the place they work at is too dark to see: bodies.js interrupt why "dark", the real light of the block world, not a clock), "hungry" (the last meal ended HUNGRY_AFTER days ago), "tired" (awake TIRED_AFTER days), or null.
 * @param {number} now - seconds since the routine day's midnight (own time) @param {number} fed - when the last meal ended (same clock) @param {number} daySeconds @param {number} wokeAt - the routine day's first leg start (days) @param {boolean} dark - the body is interrupted by the dark
 * @returns {string|null}
 * @example workStop(30, 0, 100, 0.02, false) // "hungry"
 * @example workStop(10, 0, 100, 0.02, false) // null
 * @example workStop(60, 55, 100, 0.02, false) // "tired"
 * @example workStop(10, 0, 100, 0.02, true) // "dark"
 */
export const workStop = (now, fed, daySeconds, wokeAt, dark) => dark ? "dark" : now - fed >= HUNGRY_AFTER * daySeconds ? "hungry" : now / daySeconds - wokeAt >= TIRED_AFTER ? "tired" : null;

/**
 * Pure function. Whether a body cannot see to work (owner: villagers act by what they can see): its act was interrupted by the dark (bodies.js), or it stands at a work stretch in the dim (bodies.js `dim`: under the light it takes to work by) with
 * no act to interrupt, for instance a farmer whose field has nothing due waiting at his post after sunset. Walking in the dim is not stopped.
 * @param {{interrupt: {why: string}|null, dim: boolean}} r - bodies.js step result @param {boolean} atWork - the task now is a work stretch @returns {boolean}
 * @example tooDark({interrupt: {why: "dark"}, dim: true}, true) // true
 * @example tooDark({interrupt: null, dim: true}, true) // true (waiting at the post after sunset)
 * @example tooDark({interrupt: null, dim: true}, false) // false (walking home in the dim)
 */
export const tooDark = (r, atWork) => r.interrupt?.why === "dark" || (atWork && !!r.dim);

/** Time of day (share of the day, game.js timeOfDay: 0 sunrise, 0.25 noon) at which the sun sets (render.js skyState: the sun's elevation reaches 0 at 0.5). The light rule: nobody works unseeing, so the work window ends by it. */
export const SUNSET = 0.5;

/** Resolution of the search for the dark: one game second of the 720 s day. A numerical step of the search, not a rule. */
const DARK_SEARCH_STEP = 1 / 720;

/**
 * Pure function. The share of the day, after noon, at which the open sky turns dark: the first time the light of open sky (OPEN_SKY x the game's sky scale) is at or under the level at which hostile creatures spawn (DARK_SPAWN, the same
 * boundary bodies.js seesToWork uses: "if they can't see anything, they can't do anything"). Measured from the game's own sky, not typed in: the light rule's walk home is budgeted against it (SUNSET is 0.028 of a day later).
 * @param {(tod: number) => number} [scaleAt] - the sky scale at a share of the day (0.15 night .. 1 day) @returns {number} share of the day
 * @example darkShare(tod => (tod < 0.6 ? 1 : 0.1)).toFixed(2) // "0.60" (the sky goes from full light to 1.5 at 0.6)
 * @example darkShare().toFixed(3) // "0.476" (the game's own sky: dark from 0.476 of the day, 0.024 before the sunset of 0.5)
 */
export function darkShare(scaleAt = skyScaleAt) {
  for (let tod = NOON; tod < 1; tod += DARK_SEARCH_STEP) if (OPEN_SKY * scaleAt(tod) <= DARK_SPAWN) return tod;
  throw new Error("darkShare: the sky never gets dark after noon");
}
/** The share of the day at which the sun is highest (game.js timeOfDay: 0 sunrise, 0.25 noon). */
const NOON = 0.25;
/** The open sky's dark, as a share of the day (darkShare). */
export const DARK_SHARE = darkShare();

/**
 * Pure function. The body's day (hunger rule, not the clock's legs): ONE work stretch from the first work act to the time the body must start home to be indoors by sunset; the market, the midday meal and the
 * second work leg of the clock are not appointments (a body eats when its bar says so, and carries on working: day/hunger.js). The meals that stay are the first leg's (breakfast) and the last's (supper). A
 * day whose first work act has other tasks between it and the last meal that are not work or a meal (a stall, a lesson) is left as it is.
 * @param {object[]} tasks - tasksOf @param {number} daySeconds @param {(task: object) => boolean} [droppable] - tasks that may lie between the work and supper and are dropped (a duty took them over: emergent.js addDuty) @param {number} [endShare] - share of the day by which the stretch's bell rings (the sunset; the light rule: the outer bound of a lamp-lit stretch) @param {boolean} [fieldWork] - the person's work is done on a real field by their body (fieldwork.js farms): the clock's farm round has nothing to keep apart @returns {object[]} new task list; the work act is marked `until`
 * @example collapseWork([{id: "w:go", kind: "go", leg: 1, deadline: 20, place: {doing: "works"}}, {id: "w:work", kind: "work", leg: 1, deadline: 20, place: {doing: "works"}}, {id: "l:go", kind: "go", leg: 3, deadline: 40, place: {meal: true}}, {id: "l:eat", kind: "eat", leg: 3, deadline: 40, place: {meal: true}}, {id: "s:go", kind: "go", leg: 5, deadline: 60, place: {meal: true}}, {id: "s:eat", kind: "eat", leg: 5, deadline: 60, place: {meal: true}}], 100).map(t => t.id + "@" + t.deadline).join() // "w:go@50,w:work@50,s:go@60,s:eat@60"
 */
export function collapseWork(tasks, daySeconds, droppable = () => false, endShare = SUNSET, fieldWork = false) {
  const at = tasks.findIndex(t => t.kind === "work"), last = tasks.findLastIndex(t => t.kind === "eat");
  if (at < 0 || last < at) return tasks;
  const supper = tasks.findIndex((t, i) => i > at && t.leg === tasks[last].leg), between = tasks.slice(at + 1, supper);
  const bystander = t => !(droppable(t) || t.kind === "eat" || t.place?.doing === "works" || (t.kind === "go" && (t.place?.meal || t.place?.doing === "works")));
  if (between.some(bystander) || (tasks[at].place?.round?.byDay && !fieldWork)) return tasks; // a farm round planned by the clock (byDay) keeps its stretches; a farmer whose real body works the real field (fieldwork.js) has no round to keep
  const sunset = endShare * daySeconds, from = tasks[at - 1]?.kind === "go" ? at - 1 : at;
  return [...tasks.slice(0, from), ...tasks.slice(from, at + 1).map(t => ({...t, deadline: sunset, until: t.kind === "work"})), ...tasks.slice(supper)];
}

/**
 * Pure function. Why a body at work stops now, by the light rule and the bar (not by a clock): "dark" (the body layer says it cannot see to work), "home" (it must set off now to be indoors by sunset: the walk
 * home takes `walkSeconds`), "hungry" (the bar is at the level where the player cannot sprint and the body carries no food), or null.
 * @param {number} now - seconds since the routine day's midnight @param {number} daySeconds @param {number} walkSeconds - seconds the walk home takes from here @param {boolean} dark @param {{hunger: number}} bar @param {boolean} hasFood @param {number} [indoorsBy] - share of the day by which the body must be indoors (the sunset; a person who works on by lamp and not at the table: the clock's bedtime, supper.js)
 * @returns {string|null}
 * @example needStop(40, 100, 5, false, {hunger: 15}, true) // null
 * @example needStop(46, 100, 5, false, {hunger: 15}, true) // "home"
 * @example needStop(10, 100, 5, false, {hunger: 2}, false) // "hungry"
 * @example needStop(10, 100, 5, true, {hunger: 15}, true) // "dark"
 * @example needStop(46, 100, 5, false, {hunger: 15}, true, 0.7) // null (works on by lamp: bed is at 70)
 */
export const needStop = (now, daySeconds, walkSeconds, dark, bar, hasFood, indoorsBy = SUNSET) => dark ? "dark" : now + walkSeconds >= indoorsBy * daySeconds ? "home" : bar.hunger <= SPRINT_BLOCKED && !hasFood ? "hungry" : null;

/** Pure function. The place of a task for a body: a function place is asked with the body (the seam), a plain place is itself. @example placeFor({place: {spot: [1, 2]}}, {}).spot // [1, 2] @example placeFor({place: b => ({spot: [b.x, 0]})}, {x: 5}).spot // [5, 0] */
export const placeFor = (task, body) => (typeof task.place === "function" ? task.place(body) : task.place);

/**
 * Pure function. The `doing` of the place a body is walking to: while the task now is a "go", the first later task that has a place with a `doing` (the act it walks to); null when the task now is not a walk.
 * The card of a person says "heading to ..." from this, so it names the place the body goes to and not the clock's next leg.
 * @param {{tasks: object[], i: number}} run @returns {string|null}
 * @example destinationOf({tasks: [{kind: "go", place: {doing: "works"}}, {kind: "work", place: {doing: "works"}}], i: 0}) // "works"
 * @example destinationOf({tasks: [{kind: "go", place: {doing: "works"}}, {kind: "work", place: {doing: "works"}}], i: 1}) // null
 */
export const destinationOf = run => run.tasks[run.i]?.kind === "go" ? run.tasks.slice(run.i).find(t => t.kind !== "go" && t.place?.doing)?.place.doing ?? null : null;

const DAY_FLOAT = 1e-6; // days: the clock sum (clock + START_TIME + shift) carries float error; a time a hair before the turn must count as the turn, or the new day starts already over (a loop in emergent.js placeOf)

/**
 * Pure function. The routine day a time falls in, and the seconds into it: a day runs from `from` of its first leg to the same time next day, so the night after midnight belongs to the day before.
 * @param {number} days - the person's own time in days since the world began (clock + START_TIME + their trade's shift) @param {number} first - LEGS[0].from
 * @returns {{k: number, rel: number}} rel in days
 * @example routineOf(3.5, 0.02) // {k: 3, rel: 0.5}
 * @example routineOf(4.01, 0.02) // {k: 3, rel: 1.01} (still the night of day 3)
 * @example routineOf(4.0199999999, 0.02).k // 4 (float error at the turn)
 */
export const routineOf = (days, first) => { const k = Math.floor(days - first + DAY_FLOAT); return {k, rel: days - k}; };

/**
 * Pure function. A farmer's work stretches (a farm round, `place.round.byDay`) stay the clock's legs, but the body's need stops (the dark, hunger, the sunset: needStop) apply to them like to everyone's work: marks them `until`.
 * @param {object[]} tasks @returns {object[]} new task list
 * @example untilFarm([{kind: "work", place: {round: {byDay: () => 1}}}, {kind: "work", place: {}}]).map(t => !!t.until) // [true, false]
 */
export const untilFarm = tasks => tasks.map(t => (t.kind === "work" && t.place?.round?.byDay ? {...t, until: true} : t));
