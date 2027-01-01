/**
 * Daily routines of the Frontier's people: where a resident is at a time of day, from the town plan and the resident's record alone.
 * Pure: the same resident, plan and time always give the same place, so nothing is simulated and nothing drifts; the runtime only walks
 * the avatar to wherever this says it should be (life.js). The sim decides who lives where and works what; this file only draws a day.
 *
 * Glossary: time of day = 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight (ui/labels.js); spot = a continuous [x, z] position a person
 * stands at; leg = one stretch of the day ("sleep", "work", "market", "evening", "home"); hidden = indoors (asleep), not drawn.
 * Every hour and number here is invented, not approved by owner.
 */
import {doorOf, squareSpots, HOUSE_BED_SLOTS, stationsOf} from "./paint.js";
import {houseBedRoute} from "./homeroute.js";
import {hash01} from "./hash.js";
import {parentOf} from "./ages.js";
import {ZOMBIE_NIGHT_AT} from "./scenes/clock.js";
import {shelterPlace} from "./shelter.js";
import {kidOptions, kidPick, groupKey, SCHOOL_AGE} from "./kids.js";
import {roundOf} from "./workrounds.js";
import {farmersPerField} from "./farming.js";
import {turnAt, holdersAt} from "./seating.js";
import {WORK_AGE} from "../v9/data.js";

/** Legs of the day as [start, end) times of day, in order; the last wraps past 1 to the first. */
export const LEGS = [
  {name: "breakfast", from: 0.02, to: 0.12},
  {name: "work", from: 0.12, to: 0.2},
  {name: "market", from: 0.2, to: 0.28},
  {name: "lunch", from: 0.28, to: 0.38},
  {name: "work", from: 0.38, to: 0.44},
  {name: "supper", from: 0.44, to: 0.54}, // the third meal, at the table like breakfast and lunch (a window as wide as theirs: 72 s; invented, not approved by owner)
  {name: "evening", from: 0.54, to: 0.62}, // SEMANTIC BINDING: festival-evening (gathering.js EVENING_LEG: the occasion's guests set off when this leg begins, after supper)
  {name: "home", from: 0.62, to: 0.7},
  {name: "sleep", from: 0.7, to: 1.02},
];
/** Blocks along the lane that people at one door are spread over, by kind of spot; and how far out across the lane (its second block) they may stand (lanes are two blocks wide). */
const SPREAD = {home: 1.5, work: 4, wander: 3, evening: 6}, LANE_DEPTH = 0.9;
/** Blocks from the centre of the cell outside a door to the nearest spot a person waits at: past that cell's far edge (0.5), so nobody stands in the margin row, where the tool post, the firewood stack, the garden bed and the evening fixtures are. */
const LANE_NEAR = 0.6;
/**
 * Residents under WORK_FROM do not work (the sim's own WORK_AGE[0], 16); at or over RETIRED_AGE they do not work either.
 * Residents under KID_AGE are children here: they stay about the square and lanes, go to lessons, stay with the family. KID_AGE is the near side's own cut for how a
 * person is drawn and where he is, 14, NOT the sim's work age (invented, not approved by the owner); between KID_AGE and WORK_FROM a person is a grown youth who does not work yet.
 * WORK_FROM and RETIRED_AGE are the sim's own (v9/data.js WORK_AGE, 16 and 70): one fact, one source. It was an invented 65, so a baker of 65 to 69 was still a baker in the sim (listing bread) but
 * had no workshop, no kiln and no workday here (market14: Sven Carter, 67, bought 67 grain and never baked).
 */
export const KID_AGE = 14, WORK_FROM = WORK_AGE[0], RETIRED_AGE = WORK_AGE[1];
/** The share of residents without a workplace who spend the working day reading in a library (when the town has one; the rest are out and about). */
const READER_SHARE = 0.35; // children of SCHOOL_AGE and up all go to lessons in the morning (kids.js)
/** Places (keys of placesOf) that are not spots to snap to open ground: routes, targets and flags. */
export const UNSNAPPED_PLACES = /Route$|Target$|^(performer|elder|child|trader|post|stall|sleepsOutside|visitKind|kidCtx|workRound|workLot|homeLot)$/;
/** Time of day a trade's whole day is moved by: the baker's starts earlier (they work before dawn, sell their bread early and go to bed early). */
const JOB_SHIFT = {baker: 0.12};
/** Sim events that raise an alarm and the clock fraction of their day they start at (a fire in the day, zombies in the night), how long residents respond (days), and how long they take to go back. */
const ALARM_AT = {fire: 0.3, storm: 0.2, tornado: 0.2, zombies: ZOMBIE_NIGHT_AT, raid: 0.15}, ALARM_DAYS = 0.12, RETURN_DAYS = 0.04;
/** Share of the adults of a town who fight a fire (the rest shelter), and how far from the burning lot's middle they stand (blocks, plus up to RING_SPREAD more). */
const FIGHTERS = 0.6, RING_RADIUS = 5.5, RING_SPREAD = 1.5;
/** Where children play: a ring this far from their own door, plus up to PLAY_SPREAD more (blocks). */
const PLAY_RADIUS = 1, PLAY_SPREAD = 1;
/**
 * Visits (not approved by owner, the sim gives the people but not how often they call): a resident with kin or friends in town calls on one of them in the evening on a day when a
 * hash of the day is under their sociability. The v7 sim records a sociability trait (0..1); a sim without one gets VISIT_CHANCE_WITHOUT_TRAIT.
 */
const VISIT_CHANCE_WITHOUT_TRAIT = 0.5, VISIT_PICK_SALT = 16, VISIT_DOOR_SALT = 17, VISIT_DAY_SALT = 18;
/** Jobs done at the workshop door itself (a guard at the tower), with no work object in the room. */
const POST_JOBS = new Set(["guard"]);

export {hash01};

/**
 * Pure function. A person's own time of day: trades with their own hours (the baker's) are ahead of the clock.
 * @example ownTime({job: "baker"}, 0.95) // 0.07
 * @example ownTime({job: "smith"}, 0.95) // 0.95
 */
export const ownTime = (person, tod) => (tod + (JOB_SHIFT[person.job] ?? 0)) % 1;

/**
 * Pure function. The leg of the day at a time of day.
 *
 * @param {number} tod - 0..1
 * @returns {{name: string, from: number, to: number}}
 * @example legAt(0.15).name // "work"
 * @example legAt(0.25).name // "market"
 * @example legAt(0.9).name // "sleep"
 * @example legAt(0.01).name // "sleep" (the night runs on past midnight into the first hour of the day)
 */
export function legAt(tod) {
  const t = tod < LEGS[0].from ? tod + 1 : tod;
  return LEGS.find(l => t >= l.from && t < l.to);
}

/**
 * Pure function. The spot just outside a lot's door, at a cell's centre.
 *
 * @param {object} lot - plan lot {x0, z0, x1, z1, face}
 * @returns {number[]} [x, z]
 * @example outsideDoor({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}) // [3.5, 7.5]
 */
export function outsideDoor(lot) { const [x, z] = doorOf(lot).out; return [x + 0.5, z + 0.5]; }

/**
 * Pure function. A spot in the lane outside a lot's door, different for each person: slid along the lane by up to half of `spread`
 * either way and out across the lane's second block, so the people of one workshop stand about it instead of in one place.
 *
 * @param {object} lot - plan lot @param {number} id - person id @param {number} salt - which of the person's spots (keeps them apart) @param {number} spread - blocks along the lane
 * @returns {number[]} [x, z]
 * @example doorSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 5, 1, 0)[0] // 3.5 (no spread: straight out of the door)
 */
export function doorSpot(lot, id, salt, spread) {
  const [x, z] = outsideDoor(lot), along = (hash01(id, salt) - 0.5) * spread, out = LANE_NEAR + hash01(id, salt + 100) * LANE_DEPTH;
  if (lot.face === "n" || lot.face === "s") return [x + along, z + (lot.face === "n" ? -out : out)];
  return [x + (lot.face === "w" ? -out : out), z + along];
}

/** Pure function. Lots of a town whose kind is exactly `kind` or starts with `prefix:`. @example lotsOf({lots: [{kind: "house"}, {kind: "ruin:house"}]}, "house").length // 1 */
export const lotsOf = (town, kind) => town.lots.filter(l => l.kind === kind || l.kind.startsWith(kind + ":"));

/**
 * Pure function. A person's place in the town's order of residents (by id): their house is that rank spread round the houses, their bed the turn in that house. An even spread
 * (not a hash) so no house gets more people than it has beds while others stand empty. PLACEHOLDER: view-side, until the sim exposes household.home.
 * @param {Array<{id: number}>} people @param {{id: number}} person @param {number} count - houses (or fields, libraries)
 * @returns {{at: number, turn: number}} at = index of the house, turn = 0, 1, 2... among those who share it
 * @example rankSlot([{id: 4}, {id: 9}, {id: 2}], {id: 9}, 2) // {at: 0, turn: 1}
 */
export function rankSlot(people, person, count) {
  const rank = Math.max(0, people.map(p => p.id).sort((a, b) => a - b).indexOf(person.id));
  return {at: rank % count, turn: Math.floor(rank / count)};
}

/** Blocks apart two standing residents are kept (a gnome is about 0.6 wide), and the relaxation rounds that do it (each round moves every pair that is too close apart; it settles in a few). */
export const PERSONAL_SPACE = 0.8, SPREAD_ROUNDS = 12;
// Rounds of stepping aside per frame: crowds at the market need more than a standing-spot spread, and the cost is one pass over a few hundred pairs.
const SEPARATE_ROUNDS = 60;
// Share of a push taken by the one standing: a walker boxed in between standing people needs the standing ones to give a little (a person leans out of the way) or it cannot pass without touching one.
const HOLD_GIVE = 0.15;
// Only pairs that start within this many personal spaces of each other are ever pushed (found with a grid, so a frame costs the crowd, not the whole world squared): a push moves a body less than one space, so a pair further apart than this does not meet.
const NEIGHBOUR_REACH = 3;

/**
 * Pure function. The same points pushed apart until none are closer than `space` (or the rounds run out): each too-close pair moves half the shortfall each way, in the order given,
 * so the result depends only on the points and their order. Used for the residents who stand in one place together (the market square, a lane in front of a door).
 *
 * @param {number[][]} points - [x, z] each @param {number} [space] @param {number} [rounds] @param {boolean[]} [fixed] - these hold their place (the others yield to them) @param {boolean[]} [pinned] - these never move at all (the others take the whole push; two pinned ones are left as they are) @param {number[]} [layer] - only points on the same layer (a sleeper is above the floor) push each other
 * @returns {number[][]} new points, same order
 * @example spreadOut([[0, 0], [0.2, 0]], 1, 5).map(p => p[0].toFixed(1)) // ["-0.4", "0.6"]
 * @example spreadOut([[0, 0], [5, 0]], 1, 5) // [[0, 0], [5, 0]]
 * @example spreadOut([[0, 0], [0.2, 0]], 1, 5, [], [], [true, false]).map(p => p[0].toFixed(1)) // ["0.0", "1.0"] (the pinned one stays, the other takes the whole push)
 * @example spreadOut([[0, 0], [0.2, 0]], 1, 5, [true, false])[1][0] // about 0.9 (the walker steps aside almost the whole way, the one standing leans back a little)
 */
export function spreadOut(points, space = PERSONAL_SPACE, rounds = SPREAD_ROUNDS, fixed = [], layer = [], pinned = []) {
  const p = points.map(q => [...q]), cell = space * NEIGHBOUR_REACH, grid = new Map(), near = [];
  p.forEach((q, i) => { const k = `${Math.floor(q[0] / cell)},${Math.floor(q[1] / cell)}`; grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]); });
  for (let i = 0; i < p.length; i++) {
    const cx = Math.floor(p[i][0] / cell), cz = Math.floor(p[i][1] / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) for (const j of grid.get(`${gx},${gz}`) ?? []) if (j > i && (layer[i] ?? 0) === (layer[j] ?? 0)) near.push([i, j]);
  }
  near.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // the order of the all-pairs loop, so the result does not depend on the grid
  for (let r = 0; r < rounds; r++) {
    for (const [i, j] of near) {
      const dx = p[j][0] - p[i][0], dz = p[j][1] - p[i][1], d = Math.hypot(dx, dz);
      if (d >= space) continue;
      const ux = d > 1e-6 ? dx / d : Math.cos(i * 2.4), uz = d > 1e-6 ? dz / d : Math.sin(i * 2.4), push = space - d; // a pair on one spot is split along a direction picked by their index
      if (pinned[i] && pinned[j]) continue; // two exact places (a table's seats): their places are where the furniture is
      const wi = pinned[i] ? 0 : pinned[j] ? 1 : fixed[i] === fixed[j] ? 0.5 : fixed[i] ? HOLD_GIVE : 1 - HOLD_GIVE, wj = 1 - wi; // a fixed one (standing, indoors) holds its place almost wholly: the walker steps aside nearly the whole way
      p[i][0] -= ux * push * wi; p[i][1] -= uz * push * wi; p[j][0] += ux * push * wj; p[j][1] += uz * push * wj;
    }
  }
  return p;
}

/**
 * Pure function. Where residents are after nobody's body overlaps another's: walkers step aside from anyone (and from each other), those standing, at work, asleep or talking hold their place.
 * A function of the positions alone, so it is the same at any speed.
 *
 * @param {Array<{x: number, z: number, moving: boolean, hidden?: boolean, exact?: boolean, lift?: number}>} places - placeAt results
 * @returns {number[][]} [x, z] for each, same order (hidden ones are left where they are)
 * @example separate([{x: 0, z: 0, moving: false}, {x: 0.2, z: 0, moving: true}])[1][0] // about 0.7
 */
export function separate(places) {
  const idx = places.map((p, i) => (p.hidden ? -1 : i)).filter(i => i >= 0), out = places.map(p => [p.x, p.z]); // exact: seated at a table, on a bench, at a lamp (meals, the evening): their place is where the furniture is, they are never moved, and the others step round them (pinned)
  const moved = spreadOut(idx.map(i => out[i]), PERSONAL_SPACE, SEPARATE_ROUNDS, idx.map(i => !places[i].moving), idx.map(i => places[i].lift ?? 0), idx.map(i => !!places[i].exact));
  idx.forEach((i, k) => { out[i] = moved[k]; });
  return out;
}

/**
 * Pure function. The way through a lot's door to a spot inside it: the lane cell outside the door, the door, the cell inside, then the spot.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number[]} spot - [x, z] inside the lot
 * @returns {number[][]} cell centres [[x, z], ...], the spot last
 * @example doorRoute({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, [2.5, 2.5]) // [[3.5, 7.5], [3.5, 6.5], [3.5, 5.5], [2.5, 2.5]]
 */
export function doorRoute(lot, spot) {
  const {door, out} = doorOf(lot), centre = c => [c[0] + 0.5, c[1] + 0.5];
  return [centre(out), centre(door), centre([door[0] + (door[0] - out[0]), door[1] + (door[1] - out[1])]), spot];
}

/**
 * Pure function. Where a farmer stands to work their field, and what they face: furrow cell number `slot` (the field paints crop rows on the even rows counted from the lot's first
 * and furrows on the odd rows), facing the nearer crop row. Reached through the field's gate. Null when the field has no such cell (it is full).
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} field - a farmer's workplace lot @param {number} slot - 0, 1, 2... one per farmer of the field
 * @returns {{route: number[][], target: number[]}|null} route through the gate (spot last), target = the crop cell [x, z] they face
 * @example fieldSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 0).route.at(-1) // [1.5, 1.5]
 * @example fieldSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 99) // null
 */
export function fieldSpot(field, slot) {
  const {x0, z0, x1, z1} = field, cols = x1 - x0 - 1, furrows = Math.floor((z1 - z0) / 2);
  if (slot >= cols * furrows) return null;
  const x = x0 + 1 + Math.floor(slot / furrows), z = z0 + 1 + 2 * (slot % furrows), row = z + (z + 1 < z1 ? 1 : -1);
  return {route: doorRoute(field, [x + 0.5, z + 0.5]), target: [x + 0.5, row + 0.5]};
}

/**
 * Pure function. The place behind a market stall that is a seller's: the stall of their trade's good, one of its STALL_WIDTH places in turn among the town's sellers of that trade.
 * Null for a trade with no good, a child or an elder (no workplace) or when the stall's places are taken.
 *
 * @param {{cx: number, cz: number, lots: object[]}} town @param {{id: number, job: string, age: number}} person @param {Array<{id: number, job: string, age: number}>} people
 * @returns {{spot: number[], target: number[]}|null} spot = where they stand [x, z], target = the counter cell they face
 * @example stallOf({cx: 100, cz: 200, lots: [{kind: "workplace:baker"}]}, {id: 1, job: "baker", age: 30}, [{id: 1, job: "baker", age: 30}]).spot // [96.5, 194.5]
 * @example stallOf({cx: 0, cz: 0, lots: []}, {id: 1, job: "trader", age: 30}, []) // null
 */
export function stallOf(town, person, people) {
  const stall = squareSpots(town, []).stalls.find(s => s.job === person.job);
  if (!stall || !hasWork(town, person)) return null;
  const sellers = people.filter(p => p.job === person.job && hasWork(town, p)), turn = sellers.findIndex(p => p.id === person.id);
  return turn >= 0 && turn < stall.stand.length ? {spot: [stall.stand[turn][0] + 0.5, stall.stand[turn][1] + 0.5], target: [stall.target[turn][0] + 0.5, stall.target[turn][1] + 0.5]} : null;
}

/**
 * Pure function. Where a worker stands to work in their workshop, and what they face: work place number `slot` of their lot, reached through its door. Farmers work a furrow of their
 * field (fieldSpot), everyone else at a work object of their room (paint.js stationsOf: a bench, an anvil, a log pile, a rock face, the bank of a pond). Null when the job has no work object
 * (a guard works at the tower door) or all its places are taken.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot - the workshop @param {string} job @param {number} slot - 0, 1, 2... one per worker of the lot
 * @returns {{route: number[][], target: number[]}|null} route through the door (the place last), target = the cell [x, z] they face
 * @example workSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "smith", 0).target // [1.5, 1.5]
 * @example workSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "smith", 9) // null
 * @example workSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, "guard", 0) // null
 */
export function workSpot(lot, job, slot) {
  if (job === "farmer") return fieldSpot(lot, slot);
  const s = stationsOf(lot, job).spots[slot], centre = c => [c[0] + 0.5, c[1] + 0.5];
  return s ? {route: doorRoute(lot, centre(s.stand)), target: centre(s.target)} : null;
}

/**
 * Pure function. Where a reader stands in a library, and what they face: reading cell number `slot` in the room (rows along the shelf, which fills the column next to the west wall),
 * facing the shelf. Reached through the library's door. Null when the door is on the shelf's side (the way in would cross the shelf) or the room is full.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot - a library lot @param {number} slot - 0, 1, 2... one per reader
 * @returns {{route: number[][], target: number[]}|null}
 * @example readSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 0).target // [1.5, 2.5]
 * @example readSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "w"}, 0) // null
 */
export function readSpot(lot, slot) {
  const rows = lot.z1 - lot.z0 - 3, cells = rows * (lot.x1 - lot.x0 - 2);
  if (lot.face === "w" || slot >= cells) return null;
  const z = lot.z0 + 2 + slot % rows, x = lot.x0 + 2 + Math.floor(slot / rows);
  return {route: doorRoute(lot, [x + 0.5, z + 0.5]), target: [lot.x0 + 1.5, z + 0.5]};
}

/**
 * Pure function. The way into a person's bed: the lane cell outside their house's door, the door, the cell inside it, the cells through the hall and the doorway of their bedroom (homeroute.js), and the bed. Housemates (those whose id picks the same house) take
 * the beds in order of id, and share again once the house has more people than beds. Null when the town has no house. PLACEHOLDER: view-side, until the sim exposes household.home and bed slots.
 *
 * @param {object[]} houses - the town's house lots @param {{id: number}} person @param {Array<{id: number}>} people - everyone of the town
 * @returns {number[][]|null} [[x, z], ...] cell centres, the bed last
 * @example bedRouteOf([{x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], {id: 1}, [{id: 1}]).length // 3 + the cells of the way + the bed
 * @example bedRouteOf([], {id: 1}, [{id: 1}]) // null
 */
export function bedRouteOf(houses, person, people) {
  const home = homeOf(houses, person, people);
  if (!home || home.bed === null) return null;
  return houseBedRoute(home.lot, home.bed % HOUSE_BED_SLOTS);
}

/**
 * Pure function. Which house lot and which of its beds are a person's: the sim's own answer when it gives one (`person.home` = {house: index among the town's houses, bed}; households share a
 * house and take its beds in turn), else the placeholder of spreading the town's people over its houses and beds evenly by rank.
 *
 * @param {object[]} houses - the town's house lots @param {{id: number, home?: {house: number, bed: number}}} person @param {Array<{id: number}>} people - everyone of the town
 * @returns {{lot: object, bed: number|null}|null} bed null = the sim gives them no bed (they sleep outside); null when the town has no house
 * @example homeOf([{id: "a"}, {id: "b"}], {id: 1, home: {house: 1, bed: 2}}, []).lot.id // "b"
 * @example homeOf([{id: "a"}], {id: 1, home: {house: null, bed: null}}, [{id: 1}]).bed // null
 * @example homeOf([], {id: 1}, [{id: 1}]) // null
 */
export function homeOf(houses, person, people) {
  if (!houses.length) return null;
  if (person.home?.house != null) return {lot: houses[person.home.house % houses.length], bed: person.home.bed};
  const {at, turn} = rankSlot(people, person, houses.length);
  return {lot: houses[at], bed: person.home ? null : turn}; // the sim says they have no house or no bed: they sleep outside at a doorstep
}

/** Pure function. Whether a person has a workplace in their town: of working age, and a lot of their job stands. @example hasWork({lots: [{kind: "workplace:smith"}]}, {job: "smith", age: 30}) // true */
export const hasWork = (town, person) => person.age >= WORK_FROM && person.age < RETIRED_AGE && town.lots.some(l => l.kind === "workplace:" + person.job);

/**
 * Pure function. The ids of the living kin in a person's `kin` view (the sim's spouse, parents, children and siblings; viewkin.js).
 *
 * @param {{spouse: object|null, mother: object|null, father: object|null, kids: object[], sibs: object[]}} [kin]
 * @returns {number[]}
 * @example kinIdsOf({spouse: {id: 2, alive: true}, mother: {id: 3, alive: false}, father: null, kids: [{id: 4, alive: true}], sibs: []}) // [2, 4]
 * @example kinIdsOf(undefined) // []
 */
export const kinIdsOf = kin => (kin ? [kin.spouse, kin.mother, kin.father, ...kin.kids, ...kin.sibs].filter(r => r?.alive).map(r => r.id) : []);

/**
 * Pure function. The kin and friends a resident may call on: the sim's own records of who is family (spouse, parents, children) and who is a trusted friend, in the town.
 *
 * @param {{id: number, kin?: object, friends?: number[]}} person
 * @returns {Array<[number, string]>} [id, "family" | "a friend"]
 * @example callsOf({id: 1, kin: {spouse: {id: 2, alive: true}, mother: null, father: null, kids: [], sibs: []}, friends: [3, 1]}) // [[2, "family"], [3, "a friend"]]
 * @example callsOf({id: 1}) // []
 */
export const callsOf = person => [...kinIdsOf(person.kin).map(id => [id, "family"]), ...(person.friends ?? []).map(id => [id, "a friend"])].filter(([id]) => id !== person.id);

/**
 * Pure function. Whether a resident calls on kin or a friend in the evening of a sim day: they have someone to call on, and a hash of the day is under their sociability.
 *
 * @param {{id: number, kin?: object, friends?: number[], social?: number}} person @param {number} day - sim day
 * @returns {boolean}
 * @example visitsOn({id: 1, friends: [2], social: 1}, 1203) // true (always sociable)
 * @example visitsOn({id: 1, friends: [2], social: 0}, 1203) // false
 * @example visitsOn({id: 1, social: 1}, 1203) // false (nobody to call on)
 */
export const visitsOn = (person, day) => callsOf(person).length > 0 && hash01(person.id * 7919 + day, VISIT_DAY_SALT) < (person.social ?? VISIT_CHANCE_WITHOUT_TRAIT);

/**
 * Pure function. What a child's games need of its town: the square's fire and play ring, its own doorstep, a corner to hide in, the pond bank (when the town has a fisher's pond), and the door of
 * its parent's workshop to watch at (kids.js kidOptions turns this into the day's options).
 *
 * @param {object} town - plan town @param {{id: number, age: number, home?: object}} person - the child @param {Array<{id: number, job: string, age: number}>} people @param {Map<number, number[]>} born
 * @param {{fire: number[], home: number[], shelter: {lot: object}|null, built: object[]}} at - places placesOf already worked out
 * @returns {object} kids.js kidOptions input without day, half and group (they change daily)
 * @example kidContext({cx: 0, cz: 0, lots: []}, {id: 1, age: 8}, [{id: 1, age: 8}], new Map(), {fire: [-1, -1], home: [3, 3], shelter: null, built: []}).ring // about 3
 */
function kidContext(town, person, people, born, {fire, home, shelter, built}) {
  const parent = parentOf(person, people, born), centre = c => [c[0] + 0.5, c[1] + 0.5];
  const shops = parent ? town.lots.filter(l => l.kind === "workplace:" + parent.job) : [], working = parent && hasWork(town, parent) && shops.length;
  const watch = working ? {spot: doorSpot(shops[Math.floor(hash01(parent.id, 2) * shops.length)], parent.id, 18, SPREAD.work), target: workFaceOf(town, parent), job: parent.job} : null;
  const ponds = town.lots.filter(l => l.kind === "workplace:fisher"), pondLot = ponds.length ? ponds[Math.floor(hash01(person.id, 19) * ponds.length)] : null;
  const banks = pondLot ? stationsOf(pondLot, "fisher").spots : [], bank = banks.length ? banks[Math.floor(hash01(person.id, 20) * banks.length)] : null;
  const hideLot = built.length ? built[Math.floor(hash01(person.id, 21) * built.length)] : null;
  return {id: person.id, age: person.age, person: {id: person.id, age: person.age, home: person.home}, fire, ring: PLAY_RADIUS + hash01(person.id, 6) * PLAY_SPREAD, home,
    hide: hideLot ? [hideLot.x0 - 0.5, hideLot.z0 - 0.5] : null, pond: bank ? {spot: centre(bank.stand), target: centre(bank.target), route: doorRoute(pondLot, centre(bank.stand))} : null,
    watch, chores: home, homeTarget: shelter ? [(shelter.lot.x0 + shelter.lot.x1) / 2 + 0.5, (shelter.lot.z0 + shelter.lot.z1) / 2 + 0.5] : home};
}

/**
 * Pure function. The places a resident uses in their town: home door, workplace door (or null), market spot, evening spot.
 *
 * @param {object} town - plan town (layout.js townPlan)
 * @param {{id: number, job: string, age: number}} person @param {Array<{id: number}>} [people] - everyone of the town (they share the beds of the houses; a placeholder assignment: the sim has no household.home yet)
 * @param {Map<number, number[]>} [born] - baby id -> parent ids from the sim's birth events (ages.js parentsFromEvents); a child's games follow its parent
 * @param {Map<number, number>|null} [seats] - the farmers' seats (seating.js seatPeople): the field each farmer holds; a person with no seat in it gets the rank rule's place
 * @param {object|null} [sites] - the town's outdoor sites (sites.js); a worker of a job that works out in the landscape gets a `round` (rounds.js) when the town has the site
 * @returns {{home: number[], work: number[]|null, wander: number[], market: number[], evening: number[]}} spots [x, z]; wander = where someone without a workplace spends the working day (the door of a lot of their choice)
 * @example placesOf({cx: 0, cz: 0, lots: [{kind: "house", x0: 9, z0: 0, x1: 15, z1: 6, face: "w"}]}, {id: 1, job: "idle", age: 30}).home // [8.5, 3.5]
 */
export function placesOf(town, person, people = [person], born = new Map(), sites = null, seats = null) {
  const houses = lotsOf(town, "house").filter(l => l.kind === "house");
  const shelter = homeOf(houses, person, people), home = shelter ? doorSpot(shelter.lot, person.id, 11, SPREAD.home) : [town.cx + 0.5, town.cz + 0.5];
  const shops = town.lots.filter(l => l.kind === "workplace:" + person.job);
  const works = person.age >= WORK_FROM && person.age < RETIRED_AGE && shops.length ? doorSpot(shops[Math.floor(hash01(person.id, 2) * shops.length)], person.id, 12, SPREAD.work) : null;
  const built = town.lots.filter(l => l.kind !== "plot"), wander = built.length ? doorSpot(built[Math.floor(hash01(person.id, 7) * built.length)], person.id, 13, SPREAD.wander) : [town.cx + 0.5, town.cz + 0.5];
  const venue = town.lots.find(l => l.kind.startsWith("venue:"));
  const fire = [town.cx - 1, town.cz - 1], mx = town.cx - 6 + hash01(person.id, 3) * 9, mz = town.cz - 4 + hash01(person.id, 4) * 6; // shoppers stand between the two rows of stalls
  const market = Math.floor(mx) === fire[0] && Math.floor(mz) === fire[1] ? [mx + 2, mz] : [mx, mz]; // the middle of the square, clear of the piles on its north and west edges and of the fire
  const evening = venue ? doorSpot(venue, person.id, 14, SPREAD.evening) : market;
  const calls = callsOf(person), call = calls.length ? calls[Math.floor(hash01(person.id, VISIT_PICK_SALT) * calls.length)] : null, host = call && people.find(p => p.id === call[0]), hostLot = host && homeOf(houses, host, people)?.lot;
  const visit = hostLot && hostLot !== shelter?.lot ? doorSpot(hostLot, person.id, VISIT_DOOR_SALT, SPREAD.home) : null; // the door of the house of the one they call on
  const stall = stallOf(town, person, people);
  const crew = people.filter(p => p.job === person.job && hasWork(town, p));
  const seated = works && seats?.has(person.id), slot = works ? (seated ? {at: seats.get(person.id), turn: turnAt(seats, person.id)} : rankSlot(crew, person, shops.length)) : null; // which of the trade's workshops, and the turn in it: the seat he holds (seating.js, the farmers'), else the rank among the crew
  const builds = !works && sites?.build && person.job === "builder" && person.age >= WORK_FROM && person.age < RETIRED_AGE ? roundOf(person, 0, sites) : null; // a builder has no workshop: when the town has work for them, they work at the muster place by the square (buildround.js)
  const venueLot = town.lots.find(l => l.kind.startsWith("venue:")) ?? null;
  const workLot = works ? shops[slot.at] : builds ? venueLot : null; // the workshop lot they really work at (the midday pack is set down at its tool post, meals/pack.js); a builder's is the hall
  const workRound = works && sites ? roundOf(person, crew.findIndex(p => p.id === person.id), {...sites, field: {lot: shops[slot.at], turn: slot.turn, farmers: seated ? holdersAt(seats, slot.at) : farmersPerField(shops.length, crew.length)[slot.at]}}) : builds; // sites.field = their field, for the farmer round registered in farmround.js // out in the landscape: a round of walking and doing
  const field = works ? (({at, turn}) => workSpot(shops[at], person.job, turn))(slot) : null; // the workers of a trade fill its workshops in turn, a place each (a furrow, a bench, a spot on the bank)
  const libraries = town.lots.filter(l => l.kind === "library" && l.face !== "w"), readers = people.filter(p => !hasWork(town, p) && (p.age < KID_AGE ? p.age >= SCHOOL_AGE : hash01(p.id, 64) < READER_SHARE));
  const reads = !works && libraries.length && readers.some(p => p.id === person.id) ? (({at, turn}) => readSpot(libraries[at], turn))(rankSlot(readers, person, libraries.length)) : null; // readers fill the libraries in turn, a place each
  const angle = hash01(person.id, 5) * 2 * Math.PI, round = PLAY_RADIUS + hash01(person.id, 6) * PLAY_SPREAD;
  return {home, work: works, workLot, wander, market, evening, performer: !!person.performer && !!venue, hall: venue ? evening : null, elder: person.age >= RETIRED_AGE, visit, visitKind: visit ? call[1] : null, child: person.age < KID_AGE, kidCtx: person.age < KID_AGE ? kidContext(town, person, people, born, {fire, home, shelter, built}) : null, homeIn: shelter ? doorRoute(shelter.lot, [0, 0]).slice(0, 3) : null, venueIn: venue ? doorRoute(venue, [0, 0]).slice(0, 3) : null, trader: person.job === "trader" && person.age >= WORK_FROM && person.age < RETIRED_AGE,
    play: [home[0] + Math.cos(angle) * round, home[1] + Math.sin(angle) * round], guardPost: [town.cx + 4.5, town.cz - 6.5 + hash01(person.id, 8) * 4], boardSpot: [town.cx + 1.5, town.cz + 5.5], boardTarget: [town.cx + 1.5, town.cz + 6.5],
    homeLot: shelter?.lot ?? null, stall, post: POST_JOBS.has(person.job), sleepsOutside: shelter?.bed === null, bedRoute: bedRouteOf(houses, person, people), workRound, workRoute: field?.route ?? null, workTarget: field?.target ?? null, readRoute: reads?.route ?? null, readTarget: reads?.target ?? null};
}

/**
 * Pure function. The middle of a resident's workshop lot, the point they face while at work (null without a workplace).
 *
 * @param {{lots: object[]}} town - plan town @param {{id: number, job: string, age: number}} person
 * @returns {number[]|null} [x, z]
 * @example workFaceOf({lots: [{kind: "workplace:smith", x0: 10, z0: 0, x1: 16, z1: 6}]}, {id: 1, job: "smith", age: 30}) // [13, 3]
 * @example workFaceOf({lots: []}, {id: 1, job: "smith", age: 30}) // null
 */
export function workFaceOf(town, person) {
  const shops = town.lots.filter(l => l.kind === "workplace:" + person.job);
  if (!shops.length || person.age < WORK_FROM || person.age >= RETIRED_AGE) return null;
  const shop = shops[Math.floor(hash01(person.id, 2) * shops.length)]; // the same lot placesOf picks the door of
  return [(shop.x0 + shop.x1) / 2, (shop.z0 + shop.z1) / 2];
}

/**
 * Pure function. The context whereIn needs to pick a child's game: the sim day and which half of the working day a leg is (the morning legs start before the lunch leg, the afternoon ones after it).
 * @param {number} day - sim day @param {{from: number}} leg - a LEGS row @returns {{day: number, half: number}}
 * @example dayCtx(1200, LEGS[1]) // {day: 1200, half: 0}
 * @example dayCtx(1200, LEGS[4]) // {day: 1200, half: 1}
 */
export const dayCtx = (day, leg) => ({day, half: leg.from >= LEGS.find(l => l.name === "lunch").to ? 1 : 0});

/**
 * Pure function. Where a person is and what they do in a leg: the spot, whether they are indoors, and a short word for what they do.
 *
 * @param {object} places - placesOf result @param {string} leg - leg name @param {boolean} away - on a trip (not in town)
 * @param {{day?: number, half?: number}} [ctx] - the sim day and the half of the working day (0 morning, 1 afternoon: dayCtx), which pick a child's game; left out, children play at the square's fire
 * @returns {{spot: number[], hidden: boolean, doing: string}} (an occasion of the day, a festival, a wedding or a funeral, is not decided here: life.js inOccasion walks its guests over the ordinary day)
 * @example whereIn({home: [1, 1], work: [5, 5], wander: [2, 2], market: [3, 3], evening: [4, 4]}, "work", false) // {spot: [5, 5], hidden: false, doing: "works"}
 * @example whereIn({home: [1, 1], work: null, wander: [2, 2], market: [3, 3], evening: [4, 4]}, "sleep", false).hidden // true
 */
export function whereIn(places, leg, away, visiting = false, ctx = {}) {
  if (away) return {spot: places.market, hidden: true, doing: "is away on the road"};
  switch (leg) {
    case "work":
      if (places.workRound) return {spot: places.workRound.morning.loop[0].at, hidden: false, doing: "works", round: places.workRound, route: places.workRound.leave}; // leave: the way out of a fenced place (a field's gate)
      if (places.workRoute) return {spot: places.workRoute.at(-1), hidden: false, doing: "works", route: places.workRoute, target: places.workTarget};
      if (places.work && places.post) return {spot: places.work, hidden: false, doing: "works"}; // a guard stands at the tower door
      if (places.elder && !places.readRoute) return {spot: places.home, hidden: false, doing: "sits at their door"}; // the sim gives elders no work: they sit at their own door
      if (places.readRoute && !(places.child && ctx.half === 1)) return {spot: places.readRoute.at(-1), hidden: false, doing: places.child ? "is at lessons in the library" : "is reading", route: places.readRoute, target: places.readTarget}; // children have lessons in the morning and play in the afternoon
      if (places.trader) return {spot: places.boardSpot, hidden: false, doing: "reads the bounty board", target: places.boardTarget}; // traders read what the roads need
      if (places.child) return places.kidCtx && ctx.day !== undefined ? kidPick(kidOptions({...places.kidCtx, day: ctx.day, half: ctx.half ?? 0, group: groupKey(places.kidCtx.person, ctx.day)}), places.kidCtx.id, ctx.day, ctx.half ?? 0).place : {spot: places.play, hidden: false, doing: "is playing"};
      return places.work ? {spot: places.work, hidden: false, doing: "waits for a free place at work"} : {spot: places.home, hidden: false, doing: "is at home"}; // the sim gives no free-time place: at home
    case "breakfast": case "lunch": case "supper": return {spot: places.home, hidden: false, doing: "is eating at home", meal: true}; // meal: the table of their house (life.js mealPlace) when they have one and are near enough to eat there
    case "market": { // only sellers go to the square; a worker without a stall carries on at their work through the market leg (the morning and afternoon work are one stretch for them, with no trip home between)
      if (places.stall) return {spot: places.stall.spot, hidden: false, doing: "is selling at the stall", target: places.stall.target};
      const work = whereIn(places, "work", false, false, ctx);
      return work.doing === "works" && (work.route || work.round) ? work : {spot: places.home, hidden: false, doing: "is at home"}; // a work place without a way in (a guard at the tower door) is not carried on with: it is spread over the open ground with the others (life.js settle) and has no room for it
    }
    case "evening":
      if (places.performer) return {spot: places.hall, hidden: false, doing: "plays at the hall"}; // a performer the sim has plays at the venue in the evening show
      if (visiting && places.visit) return {spot: places.visit, hidden: false, doing: "is visiting " + places.visitKind};
      return {spot: places.home, hidden: false, doing: "is at home for the evening"}; // the hall is for the performer (and events), everyone else is home
    case "home": return {spot: places.home, hidden: false, doing: places.child ? "was called home at dusk" : "is heading home"};
    default: if (places.sleepsOutside) return {spot: places.home, hidden: false, doing: "sleeps outside"};
      return places.bedRoute ? {spot: places.bedRoute.at(-1), hidden: false, doing: "is asleep", route: places.bedRoute, target: places.bedRoute.at(-2)} : {spot: places.home, hidden: true, doing: "is asleep"};
  }
}

/**
 * Pure function. The alarm a town is in at a clock time, from the sim's events: a fire, a storm or tornado, zombies at night, a raid on a trader of the town. It starts at a fixed time of the
 * event's day, lasts ALARM_DAYS and is followed by RETURN_DAYS of going back to normal. Only a function of the events and the clock, so a jump over it shows nothing and x1 and x100 agree.
 *
 * @param {{id: number, lots: object[], cx: number, cz: number}} town @param {Array<{index: number, day: number, kind: string, town: number, text: string, data?: object}>} events - in order
 * @param {number} clock - game days since the pre-sim ended @param {number} baseDay - the sim day the clock started at
 * @returns {{id: number, kind: string, since: number, at: number[]|null}|null} since = days since it started; at = the middle of the burning lot (fire only)
 * @example alarmOf({id: 1, lots: [], cx: 0, cz: 0}, [{index: 5, day: 1201, kind: "hazard", town: 1, text: "A storm hit X", data: {hazard: "storm"}}], 1.4, 1200).kind // "storm"
 * @example alarmOf({id: 1, lots: [], cx: 0, cz: 0}, [{index: 5, day: 1201, kind: "hazard", town: 1, text: "A storm hit X", data: {hazard: "storm"}}], 3, 1200) // null
 */
export function alarmOf(town, events, clock, baseDay) {
  const scan = kindOf => {
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i], kind = kindOf(e);
      if (e.day - baseDay + 1 < clock - ALARM_DAYS - RETURN_DAYS) break; // events are in order: nothing earlier can still be on
      if (!ALARM_AT[kind] || e.town !== town.id) continue;
      const since = clock - (e.day - baseDay + ALARM_AT[kind]);
      if (since < 0 || since >= ALARM_DAYS + RETURN_DAYS) continue;
      const job = /Fire in the (\w+?)s' workshop/.exec(e.text)?.[1], lot = kind === "fire" && town.lots.find(l => l.kind === "workplace:" + job || l.kind === "ruin:" + job);
      if (kind === "fire" && !lot) continue;
      return {id: e.index, kind, since, at: lot ? [(lot.x0 + lot.x1) / 2 + 0.5, (lot.z0 + lot.z1) / 2 + 0.5] : null};
    }
    return null;
  };
  return scan(e => (e.kind === "raid" ? "raid" : e.kind === "hazard" ? e.data?.hazard : null)); // weddings and funerals are occasions (occasions.js), not alarms
}

/** Pure function. Whether an alarm is still on (its response lasts ALARM_DAYS; after that they walk back). @example alarmOn({since: 0.05}) // true */
export const alarmOn = alarm => (alarm.weather ? alarm.over === null : alarm.since < ALARM_DAYS);
/** Pure function. Game days since an alarm's response ended (the walk back), or 0 while it is on. @example backSince({since: 0.15}) // about 0.03 */
export const backSince = alarm => (alarm.weather ? alarm.over ?? 0 : Math.max(0, alarm.since - ALARM_DAYS));
/** Pure function. Game days a resident has been responding to an alarm (capped at its length). @example responseSince({since: 0.05}) // 0.05 */
export const responseSince = alarm => (alarm.weather ? alarm.since : Math.min(alarm.since, ALARM_DAYS));

/**
 * Pure function. What a resident does in an alarm, or null when it does not touch them: in a fire the adults fight it in a ring round the burning lot and the rest shelter at home; in a storm
 * or tornado everyone shelters; guards stand watch against zombies and raids.
 *
 * @param {object} places - placesOf result @param {{id: number, age: number, job: string}} person @param {{id: number, kind: string, at: number[]|null}} alarm @param {string} [doing] - what their day has them doing when the alarm begins (weather alarms only)
 * @returns {{spot: number[], hidden: boolean, doing: string, target?: number[]}|null}
 * @example alarmPlace({home: [1, 1], market: [3, 3]}, {id: 1, age: 30, job: "smith"}, {id: 9, kind: "storm", at: null}).hidden // true
 * @example alarmPlace({home: [1, 1], market: [3, 3]}, {id: 1, age: 30, job: "smith"}, {id: 9, kind: "zombies", at: null}) // null
 */
export function alarmPlace(places, person, alarm, doing = "") {
  if (alarm.weather) return shelterPlace(places, person, alarm, doing); // rain or hard snow (shelter.js)
  const shelter = {spot: places.home, hidden: true, doing: "is sheltering at home"}, adult = person.age >= WORK_FROM && person.age < RETIRED_AGE;
  if (alarm.kind === "storm" || alarm.kind === "tornado" || (alarm.kind === "zombies" && person.job !== "guard")) return shelter; // the bell: everyone but the guards is indoors before the dead come
  if (alarm.kind === "fire") {
    if (!adult || hash01(person.id, 31) >= FIGHTERS) return shelter;
    const a = hash01(person.id, 32) * 2 * Math.PI, r = RING_RADIUS + hash01(person.id, 33) * RING_SPREAD;
    return {spot: [alarm.at[0] + Math.cos(a) * r, alarm.at[1] + Math.sin(a) * r], hidden: false, doing: "fights the fire", target: alarm.at};
  }
  if (person.job === "guard") return {spot: places.guardPost, hidden: false, doing: "stands watch"};
  return null;
}

/** Cells' x and z are blocks, far under 2^22 in size (a world is a few thousand blocks across); a number key x * stride + z is exact in a double while that holds (a string key made garbage on every call of the walkable test). */
const CELL_STRIDE = 2 ** 22;

/**
 * Pure function. A number key of an integer cell, the same for the same cell and different for different cells.
 *
 * @param {number} x @param {number} z - block coordinates, |z| below CELL_STRIDE / 2
 * @returns {number}
 * @example cellKey(3, 5) === cellKey(3, 5) // true
 * @example cellKey(3, 5) === cellKey(5, 3) // false
 */
export const cellKey = (x, z) => x * CELL_STRIDE + z;

/**
 * Pure function. The cells of a town that a walker cannot enter: building lots (not empty plots), the square's piles, signs, fire and
 * lamps, and the wall ring except its gates and where a road crosses it.
 *
 * @param {object} town - plan town @param {string[]} goods - the sim's goods in order @param {(x: number, z: number) => boolean} isRoad
 * @returns {(x: number, z: number) => boolean} open(x, z) for integer cells
 * @example townOpen({cx: 0, cz: 0, lots: [{kind: "house", x0: 3, z0: 3, x1: 9, z1: 9}], stock: {}, wall: 0}, [], () => false)(5, 5) // false
 */
export function townOpen(town, goods, isRoad) {
  const solid = new Set(), key = cellKey;
  const spots = squareSpots(town, goods);
  for (const p of spots.piles) { solid.add(key(...p.at)); solid.add(key(...p.sign)); }
  solid.add(key(...spots.sign)); solid.add(key(...spots.board)); solid.add(key(...spots.fire));
  for (const l of spots.lamps) solid.add(key(...l));
  for (const s of spots.stalls) for (const c of s.counter) solid.add(key(...c));
  for (const l of town.lots) if (l.kind !== "plot") for (let x = l.x0; x <= l.x1; x++) for (let z = l.z0; z <= l.z1; z++) solid.add(key(x, z)); // built once per plan: a lookup answers a cell, not a loop over the lots
  const W = town.wall, gate = v => v === -2 || v === -1;
  return (x, z) => {
    if (solid.has(key(x, z))) return false;
    if (W) {
      const loX = town.cx - W, hiX = town.cx + W - 1, loZ = town.cz - W, hiZ = town.cz + W - 1;
      const onX = x === loX || x === hiX, onZ = z === loZ || z === hiZ;
      if ((onX && z >= loZ && z <= hiZ && !gate(z - town.cz) && !isRoad(x, z)) || (onZ && x >= loX && x <= hiX && !gate(x - town.cx) && !isRoad(x, z))) return false;
    }
    return true;
  };
}
