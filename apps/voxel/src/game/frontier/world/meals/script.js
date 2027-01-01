/**
 * The meal of one person at the table of their own house, as a round (rounds.js): walk in from the door or from bed, wait at the pantry counter for their turn, take a dish from it, carry it to the seat,
 * sit, set it down on the table, eat it bite by bite, pick it up, stand, carry it back to the counter and put it down, leave by the door. Where the person is and what they hold at any second is a pure
 * function of the seconds since the meal began (roundAt), so a jump in time or x1000 speed leaves nothing half-placed. A cooked meal (porridge, fish) is first cooked by one of the household at the hearth.
 * Every duration here is invented and not approved by owner.
 *
 * Glossary: phase = the part of the meal a step is (`wait`, `take`, `stir`, `sit_down`, `set_down`, `eat`, `linger`, `pick_up`, `stand_up`, `put_back`, `leave`); slot = the place on the counter where this person's
 * dish waits; arrival order = who goes first to the counter (the deepest seat first, so nobody has to climb past a seated one); bite = one trip of the hand from the dish to the mouth.
 */
import {roundTimeline} from "../rounds.js";
import {hash01} from "../hash.js";

/** Seconds (invented, not approved by owner) of each part of a meal: the hand taking a dish, setting it down, taking it up and putting it back; sitting and standing; one bite; stirring a pot. */
export const MEAL_S = {take: 1.6, set_down: 1.4, pick_up: 1.4, put_back: 1.6, sit_down: 1.2, stand_up: 1.0, bite: 2.4, stir: 4, leave: 1};
/** Bites in a meal: a person eats this many to this many (picked by their id), each a pass of the hand from the dish to the mouth. */
export const BITES = [4, 6];
/** Seconds from the larder to the seat (carrying the dish), an upper bound for the leave plan. Invented, not approved by owner. */
const SEAT_WALK = 5;
/** Seconds after the start of the meal (invented, not approved by owner): when the cook starts stirring; between one person's turn at the counter and the next; when the first person leaves the table and the gap between leavers. */
export const MEAL_AT = {cook: 9, stagger: 2.4, leave: 46, leaveStagger: 2.2};
/** Blocks from the seat's centre to the place the person steps up onto it from (just inside the next cell). */
const APPROACH = 0.62;

/**
 * Pure function. How many bites a person takes: from BITES, by their id.
 * @param {number} id - person id @returns {number}
 * @example bitesOf(7) >= 4 && bitesOf(7) <= 6 // true
 */
export const bitesOf = id => BITES[0] + Math.floor(hash01(id, 61) * (BITES[1] - BITES[0] + 1));

/**
 * Pure function. The point from which a person steps onto a seat: on the cell boundary just inside the neighbouring cell that the way to the seat comes from.
 *
 * @param {{seats: object[], walk: Function}} site - homeSite result @param {number} seatIx
 * @param {number[]} fromPoint - [x, z] where the person is when they head for the seat
 * @returns {number[]} [x, z]
 */
export function approachOf(site, seatIx, fromPoint) {
  const s = site.seats[seatIx], centre = [s.stand[0] - s.face[0] * 0.24, s.stand[1] - s.face[1] * 0.24];
  const way = site.walk(fromPoint, s.stand), last = way.length > 1 ? way[way.length - 2] : fromPoint, d = [last[0] - centre[0], last[1] - centre[1]], len = Math.hypot(...d) || 1;
  return [centre[0] + d[0] / len * APPROACH, centre[1] + d[1] / len * APPROACH];
}

/**
 * Pure function. Who goes to the counter first: seats from the deepest in the hall (furthest from the door) to the shallowest.
 * @param {{seats: object[], door: number[]}} site @returns {number[]} seat indices, deepest first
 * @example arrivalOrder({door: [0, 0], seats: [{stand: [1, 0]}, {stand: [5, 0]}, {stand: [3, 0]}]}) // [1, 2, 0]
 */
export const arrivalOrder = site => site.seats.map((s, i) => i).sort((a, b) => Math.hypot(...site.seats[b].stand.map((v, k) => v - site.door[k])) - Math.hypot(...site.seats[a].stand.map((v, k) => v - site.door[k])) || a - b);

/** Pure function. A step of a meal round. @param {string} act @param {number[]} at @param {number[]} face - a point to face @param {number} dur @param {object} [more] @returns {object} */
export const stepOf = (act, at, face, dur, more = {}) => ({act, at, face, dur, ...more});

/** Pure function. The live step of a seated or hopping act: the place and the act follow `place(k)`. @param {string} act @param {number[]} at @param {number} dur @param {(k: number) => object} place @param {object} more @returns {object} */
export const liveStep = (act, at, dur, place, more) => ({act, at, face: at, dur, ...more, live: k => ({...place(k), moving: false, act, t: k})});

/**
 * Pure function. The turns at the larder: who is there first goes first, and nobody takes before the one ahead has finished taking.
 *
 * @param {number[]} arrivals - seconds when each diner gets to the larder @param {number} start - seconds before which nobody takes (the cook has the pot on) @param {number} [stagger] - seconds between two takes
 * @returns {{slot: number[], place: number[]}} slot: seconds when each diner takes (same order as arrivals); place: each diner's place in the queue (0 first)
 * @example queueOf([0, 0, 20], 9) // {slot: [9, 11.4, 20], place: [0, 1, 2]}
 * @example queueOf([30, 5], 9) // {slot: [30, 9], place: [1, 0]}
 * @example queueOf([0], 9, 2.4, [[8, 15]], 3) // {slot: [15], place: [0]}: `busy` = [from, to] seconds when someone else is at the stand, `span` = seconds one take holds it
 */
export function queueOf(arrivals, start, stagger = MEAL_AT.stagger, busy = [], span = 0) {
  const byTurn = arrivals.map((a, i) => i).sort((a, b) => arrivals[a] - arrivals[b] || a - b), slot = [], place = [];
  byTurn.forEach((i, k) => { slot[i] = clearOf(Math.max(start, arrivals[i], k ? slot[byTurn[k - 1]] + stagger : 0), span, busy); place[i] = k; });
  return {slot, place};
}

/**
 * Pure function. The first time at or after t when a stay of `span` seconds does not touch any busy interval (someone else is at the stand).
 * @param {number} t @param {number} span @param {number[][]} busy - [from, to] seconds, any order
 * @returns {number}
 * @example clearOf(10, 3, [[0, 5], [12, 20]]) // 20: 10..13 meets 12..20; the first interval is over
 * @example clearOf(10, 1, [[0, 5], [12, 20]]) // 10
 */
export function clearOf(t, span, busy) {
  for (const [from, to] of [...busy].sort((a, b) => a[0] - b[0])) if (t < to && t + span > from) t = to;
  return t;
}

/** The phases of a meal in which the person stands at the larder stand and handles something there. */
const STAND_PHASES = new Set(["take", "put_back", "take_pack", "put_pack_back"]);
/**
 * Pure function. The seconds (from the start of the timeline) in which a meal holds the larder stand: every act of a stand phase.
 * @param {{segs: object[]}} timeline - from roundTimeline @returns {number[][]} [from, to] pairs
 * @example standIntervals({segs: [{kind: "walk", seconds: 5}, {kind: "act", step: {meal: {phase: "take"}}, seconds: 2}, {kind: "act", step: {meal: {phase: "eat"}}, seconds: 9}]}) // [[5, 7]]
 */
export function standIntervals(timeline) {
  let t = 0; const spans = [];
  for (const s of timeline.segs) { if (s.kind === "act" && STAND_PHASES.has(s.step.meal?.phase)) spans.push([t, t + s.seconds]); t += s.seconds; }
  return spans;
}

/** Pure function. The point one step ahead of p along f. @param {number[]} p @param {number[]} f @returns {number[]} @example lookAt([1, 2], [0, 1]) // [1, 3] */
const lookAt = (p, f) => [p[0] + f[0], p[1] + f[1]];
/** Pure function. Path finding that stays a straight step inside the house. @param {object} site @param {(a: number[], b: number[]) => number[][]} pathOf @returns {(a: number[], b: number[]) => number[][]} @example pathToOf(site, pathOf)(outside, cellInsideHouse) // [cellInsideHouse] */
const pathToOf = (site, pathOf) => (a, b) => (site.contains(b[0], b[1]) ? [b] : pathOf(a, b));
/** Pure function. The `via` cells of a walk inside the house from a to b (without b), or nothing. @param {object} site @param {number[]} a @param {number[]} b @returns {{via?: number[][]}} @example insideOf(site, [0, 0], [2, 0]) // {via: [[0, 0], [1, 0]]} when site.walk gives [[0, 0], [1, 0], [2, 0]]; {} when a and b are one cell */
const insideOf = (site, a, b) => { const cells = site.walk(a, b).slice(0, -1); return cells.length ? {via: cells} : {}; };

/**
 * Pure function. A diner's way to the larder: the steps before the take (exit, pack pick-up, stir, wait, goto) and the seconds into the meal when the diner gets to the larder stand (`arrive`). `wait.dur` is 0: the caller pads it to the diner's turn.
 * @param {object} p - the same fields as mealRound (site, seatIx, cooks, cooked, from, fromBed, bedWay, pathOf, exit, pack); `arrivals`, `order`, `bites`, `people`, `end` are not needed
 * @returns {{pre: object[], wait: object, goto: object, arrive: number}} pre holds the steps before wait (wait and goto are not in it yet)
 */
export function larderApproach({site, seatIx, cooks, cooked, from, fromBed, bedWay = [], pathOf, exit = [], pack = {}}) {
  const {before = [], carryIn = null} = pack, L = site.larder, H = site.hearth, dish = {seat: seatIx}, pathTo = pathToOf(site, pathOf);
  const enterTo = p => (fromBed ? {via: [...bedWay, site.lane, ...site.walk(site.lane, p).slice(0, -1)]} : {via: [site.out, site.door, site.lane, ...site.walk(site.lane, p).slice(0, -1)]});
  const pre = [];
  if (exit.length) pre.push(stepOf("exit", exit.at(-1), exit.at(-1), 0, {via: exit, meal: {phase: "wait", ...dish}})); // a worker comes out of their workshop first
  pre.push(...before); // the empty pack picked up from where it was left at work
  const stirs = cooks && cooked && !before.length;
  if (stirs) pre.push(stepOf("stir", H.stand, lookAt(H.stand, H.face), MEAL_S.stir, {meal: {phase: "stir", ...dish}, ...enterTo(H.stand)}));
  const spot = stirs ? H.stand : pre.length ? pre.at(-1).at : from; // everybody waits where they are (the hearth for the cook, the bed or the door outside for the rest): nobody queues on one spot
  const phase = carryIn ? "carry_pack_empty" : "wait";
  const wait = stepOf("wait", spot, lookAt(spot, L.stand.map((v, k) => v - spot[k])), 0, {carry: carryIn, meal: {phase, ...dish}});
  const goto = stepOf("goto", L.stand, lookAt(L.stand, L.face), 0, {carry: carryIn, meal: {phase, ...dish}, ...(stirs ? insideOf(site, H.stand, L.stand) : enterTo(L.stand))});
  const arrive = roundTimeline({pre: [...pre, wait, goto], loop: []}, from, pathTo).segs.reduce((t, s) => t + s.seconds, 0);
  return {pre, wait, goto, arrive};
}

/**
 * Pure function. The seconds into the meal when each diner of a household gets to the larder stand, each worked out from the diner's own start (where they are, the way out of a workshop, the pack to pick up, the stir): the real arrival, not a guess. The takes and the put-backs of the household are queued on these (queueOf), so a late one lands in his own turn and not in another's.
 * @param {{site: object, cooked: boolean, pathOf: Function, members: object[]}} p - members: one per diner in arrival order (seatIx, cooks, from, fromBed, bedWay, exit, pack) as larderApproach takes them
 * @returns {number[]} seconds, one per member
 * @example householdArrivals({site, cooked: true, pathOf, members: [near, far]}) // [4.2, 31.5]: the far one comes from his workshop
 */
export const householdArrivals = ({site, cooked, pathOf, members}) => members.map(m => larderApproach({...m, site, cooked, pathOf}).arrive);

/**
 * Pure function. The round (rounds.js) of one person's meal.

 *
 * @param {object} p
 * @param {object} p.site - homeSite result @param {number} p.seatIx - the person's seat @param {number} p.order - their place in the arrival order (0 first)
 * @param {boolean} p.cooks - this person stirs the pot at the hearth first @param {boolean} p.cooked - the food needs cooking (porridge, fish) @param {number} p.bites @param {number} p.people - how many sit at the table
 * @param {number[]} p.arrivals - estimated seconds into the meal when each diner (by order) gets to the larder @param {number[]} p.from - [x, z] where the person is when the meal begins @param {boolean} p.fromBed - they start in their bed (inside the house) @param {number[][]} [p.bedWay] - with fromBed: the waypoints from the bed to the cell inside the door (schedule.js bedRouteOf backwards, through the bedroom doorway: a straight line from the bed would cut through the partition) @param {number[]} p.end - [x, z] the doorstep spot of the leg they end at
 * @param {(a: number[], b: number[]) => number[][]} p.pathOf - outdoor path finding (life.js) @param {number[][]} [p.exit] - waypoints out of the building they come from @param {object} [p.pack] - the midday pack: steps `before` (at the door), `atLarder`, `after` the dish is back, `carryIn`/`carryOut` (what the hands hold), `takeGap`/`leaveGap` (seconds more between two at the larder when a pack is taken or put back there)
 * @param {number[][]} [p.busy] - [from, to] seconds into this meal when a housemate of another shift (an earlier starter) is at the larder stand: no take and no put-back of this household falls inside
 * @returns {{pre: object[], loop: object[]}} a round for roundTimeline (the last step is the person at the doorstep)
 */
export function mealRound({site, seatIx, order, cooks, cooked, bites, people, from, fromBed, bedWay = [], end, pathOf, arrivals, exit = [], pack = {}, busy = []}) {
  const {atLarder = [], after = [], carryOut = null} = pack;
  const L = site.larder, S = site.seats[seatIx], seat = S.stand, sit = [seat[0] - S.face[0] * 0.24, seat[1] - S.face[1] * 0.24];
  const A = approachOf(site, seatIx, L.stand);
  const pathTo = pathToOf(site, pathOf), inside = (a, b) => insideOf(site, a, b);
  const {slot, place} = queueOf(arrivals, cooked ? MEAL_AT.cook + MEAL_S.stir : MEAL_AT.cook, MEAL_AT.stagger + (pack.takeGap ?? 0), busy, (pack.takeGap ?? 0) + MEAL_S.take), takeAt = slot[order], dish = {seat: seatIx}; // one at a time at the larder, in the order they get home (and not while someone of another shift is there)
  const lastEatsAt = Math.max(...slot) + (pack.takeGap ?? 0) + MEAL_S.take + SEAT_WALK + MEAL_S.sit_down + MEAL_S.set_down + BITES[1] * MEAL_S.bite, leaveWindow = (people - 1) * (MEAL_AT.leaveStagger + (pack.leaveGap ?? 0)) + MEAL_S.put_back + (pack.leaveGap ?? 0); // the last one to take may be a packer: his pack is put back first
  const leaveBase = clearOf(Math.max(MEAL_AT.leave, lastEatsAt + MEAL_S.pick_up + MEAL_S.stand_up + SEAT_WALK), leaveWindow, busy); // the first to leave is not before the last has finished: the dishes go back one by one
  const timeOf = steps => roundTimeline({pre: steps, loop: []}, from, (a, b) => pathTo(a, b)).segs.reduce((t, s) => t + s.seconds, 0);
  const {pre, wait, goto, arrive} = larderApproach({site, seatIx, cooks, cooked, from, fromBed, bedWay, pathOf, exit, pack});
  wait.dur = Math.max(0, takeAt - arrive);
  pre.push(wait, goto, ...atLarder);
  pre.push(stepOf("take", L.stand, lookAt(L.stand, L.face), MEAL_S.take, {meal: {phase: "take", ...dish}}));
  pre.push(stepOf("walk_seat", A, lookAt(A, S.face), 0, {carry: "dish", meal: {phase: "walk_seat", ...dish}, ...inside(L.stand, A)}));
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], face = {dx: S.face[0], dz: S.face[1]}, seated = k => ({x: seat[0], z: seat[1], ...face});
  pre.push(liveStep("sit_down", A, MEAL_S.sit_down, k => { const m = Math.min(1, Math.max(0, (k / MEAL_S.sit_down - 0.35) / 0.65)), [x, z] = lerp(A, seat, m); return {x, z, ...face}; }, {carry: "dish", meal: {phase: "sit_down", ...dish}}));
  pre.push(liveStep("set_down", A, MEAL_S.set_down, seated, {meal: {phase: "set_down", ...dish}}));
  pre.push(liveStep("eat", A, bites * MEAL_S.bite, seated, {meal: {phase: "eat", bites, ...dish}}));
  const eatDone = timeOf(pre) + 0; // seconds into the meal when the last bite is swallowed
  const post = [];
  post.push(liveStep("pick_up", A, MEAL_S.pick_up, seated, {meal: {phase: "pick_up", bites, ...dish}}));
  post.push(liveStep("stand_up", A, MEAL_S.stand_up, k => { const m = Math.min(1, Math.max(0, k / MEAL_S.stand_up / 0.65)), [x, z] = lerp(seat, A, m); return {x, z, ...face}; }, {carry: "dish", meal: {phase: "stand_up", bites, ...dish}}));
  post.push(stepOf("put_back", L.stand, lookAt(L.stand, L.face), MEAL_S.put_back, {carry: "dish_empty", meal: {phase: "put_back", bites, ...dish}, ...inside(A, L.stand)}));
  const toLarder = timeOf([...pre, ...post]) - MEAL_S.put_back - eatDone, arriveAt = leaveBase + (people - 1 - place[order]) * (MEAL_AT.leaveStagger + (pack.leaveGap ?? 0)), linger = Math.max(0, arriveAt - eatDone - toLarder); // each reaches the larder at their own turn, however far their seat is from it
  if (linger > 0) pre.push(liveStep("linger", A, linger, seated, {meal: {phase: "linger", bites, ...dish}}));
  pre.push(...post, ...after);
  pre.push(stepOf("leave", end, end, MEAL_S.leave, {carry: carryOut, meal: {phase: carryOut ? "leave_pack" : "leave", ...dish}, via: [...site.walk(L.stand, site.lane).slice(0, -1), site.lane, site.door, site.out]}));
  return {pre, loop: []};
}

/**
 * Pure function. The seconds a meal round takes from its start (every walk and act).
 * @param {{pre: object[], loop: object[]}} round @param {number[]} from @param {(a: number[], b: number[]) => number[][]} pathOf @returns {number}
 */
export const roundSeconds = (round, from, pathOf) => roundTimeline(round, from, pathOf).segs.reduce((t, s) => t + s.seconds, 0);


/**
 * Pure function. The least seconds a meal takes from the larder to the door, for one person alone with the fewest bites (no waiting for the household, no cook): what a person's midday break must hold.
 * @returns {number}
 * @example soloMealSeconds().toFixed(1) // "28.8"
 */
export const soloMealSeconds = () => MEAL_S.take + SEAT_WALK + MEAL_S.sit_down + MEAL_S.set_down + BITES[0] * MEAL_S.bite + MEAL_S.pick_up + MEAL_S.stand_up + SEAT_WALK + MEAL_S.put_back + MEAL_S.leave;
