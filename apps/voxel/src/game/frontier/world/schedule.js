/**
 * Daily routines of the Frontier's people: where a resident is at a time of day, from the town plan and the resident's record alone.
 * Pure: the same resident, plan and time always give the same place, so nothing is simulated and nothing drifts; the runtime only walks
 * the avatar to wherever this says it should be (life.js). The sim decides who lives where and works what; this file only draws a day.
 *
 * Glossary: time of day = 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight (ui/labels.js); spot = a continuous [x, z] position a person
 * stands at; leg = one stretch of the day ("sleep", "work", "market", "evening", "home"); hidden = indoors (asleep), not drawn.
 * Every hour and number here is invented, not approved by owner.
 */
import {doorOf, squareSpots, bedSlots} from "./paint.js";

/** Legs of the day as [start, end) times of day, in order; the last wraps past 1 to the first. */
export const LEGS = [
  {name: "work", from: 0.04, to: 0.2},
  {name: "market", from: 0.2, to: 0.3},
  {name: "work", from: 0.3, to: 0.44},
  {name: "evening", from: 0.44, to: 0.62},
  {name: "home", from: 0.62, to: 0.7},
  {name: "sleep", from: 0.7, to: 1.04},
];
/** Blocks along the lane that people at one door are spread over, by kind of spot; and how far out across the lane (its second block) they may stand (lanes are two blocks wide). */
const SPREAD = {home: 1.5, work: 4, wander: 3, evening: 6}, LANE_DEPTH = 0.9;
/** Residents under this age stay about the square and lanes (children do not work); at or over RETIRED they do not work either. */
export const CHILD_AGE = 14, RETIRED_AGE = 65;

/** Pure function. A small stable hash of integers to 0..1. @example hash01(7, 3) === hash01(7, 3) // true */
export function hash01(a, b = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Pure function. The leg of the day at a time of day.
 *
 * @param {number} tod - 0..1
 * @returns {{name: string, from: number, to: number}}
 * @example legAt(0.1).name // "work"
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
  const [x, z] = outsideDoor(lot), along = (hash01(id, salt) - 0.5) * spread, out = hash01(id, salt + 100) * LANE_DEPTH;
  if (lot.face === "n" || lot.face === "s") return [x + along, z + (lot.face === "n" ? -out : out)];
  return [x + (lot.face === "w" ? -out : out), z + along];
}

/** Pure function. Lots of a town whose kind is exactly `kind` or starts with `prefix:`. @example lotsOf({lots: [{kind: "house"}, {kind: "ruin:house"}]}, "house").length // 1 */
export const lotsOf = (town, kind) => town.lots.filter(l => l.kind === kind || l.kind.startsWith(kind + ":"));

/** Pure function. Which house (index into `houses`) a person lives in: a stable pick from their id. @example homeIndex([{}, {}, {}], {id: 5}) // 0 */
const homeIndex = (houses, person) => Math.floor(hash01(person.id, 1) * houses.length);

/**
 * Pure function. The way into a person's bed: the lane cell outside their house's door, the door, the cell inside it, and the bed. Housemates (those whose id picks the same house) take
 * the beds in order of id, and share again once the house has more people than beds. Null when the town has no house. PLACEHOLDER: view-side, until the sim exposes household.home and bed slots.
 *
 * @param {object[]} houses - the town's house lots @param {{id: number}} person @param {Array<{id: number}>} people - everyone of the town
 * @returns {number[][]|null} [[x, z], ...] cell centres, the bed last
 * @example bedRouteOf([{x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], {id: 1}, [{id: 1}]).length // 4
 * @example bedRouteOf([], {id: 1}, [{id: 1}]) // null
 */
export function bedRouteOf(houses, person, people) {
  if (!houses.length) return null;
  const at = homeIndex(houses, person), lot = houses[at], mates = people.filter(p => homeIndex(houses, p) === at).map(p => p.id).sort((a, b) => a - b);
  const slots = bedSlots(lot), bed = slots[Math.max(0, mates.indexOf(person.id)) % slots.length], {door, out} = doorOf(lot), centre = c => [c[0] + 0.5, c[1] + 0.5];
  const inside = [door[0] + (door[0] - out[0]), door[1] + (door[1] - out[1])];
  return [centre(out), centre(door), centre(inside), bed.lie];
}

/**
 * Pure function. The places a resident uses in their town: home door, workplace door (or null), market spot, evening spot.
 *
 * @param {object} town - plan town (layout.js townPlan)
 * @param {{id: number, job: string, age: number}} person @param {Array<{id: number}>} [people] - everyone of the town (they share the beds of the houses; a placeholder assignment: the sim has no household.home yet)
 * @returns {{home: number[], work: number[]|null, wander: number[], market: number[], evening: number[]}} spots [x, z]; wander = where someone without a workplace spends the working day (the door of a lot of their choice)
 * @example placesOf({cx: 0, cz: 0, lots: [{kind: "house", x0: 9, z0: 0, x1: 15, z1: 6, face: "w"}]}, {id: 1, job: "idle", age: 30}).home // [8.5, 3.5]
 */
export function placesOf(town, person, people = [person]) {
  const houses = lotsOf(town, "house").filter(l => l.kind === "house");
  const home = houses.length ? doorSpot(houses[homeIndex(houses, person)], person.id, 11, SPREAD.home) : [town.cx + 0.5, town.cz + 0.5];
  const shops = town.lots.filter(l => l.kind === "workplace:" + person.job);
  const works = person.age >= CHILD_AGE && person.age < RETIRED_AGE && shops.length ? doorSpot(shops[Math.floor(hash01(person.id, 2) * shops.length)], person.id, 12, SPREAD.work) : null;
  const built = town.lots.filter(l => l.kind !== "plot"), wander = built.length ? doorSpot(built[Math.floor(hash01(person.id, 7) * built.length)], person.id, 13, SPREAD.wander) : [town.cx + 0.5, town.cz + 0.5];
  const venue = town.lots.find(l => l.kind.startsWith("venue:"));
  const fire = [town.cx - 1, town.cz - 1], mx = town.cx - 6 + hash01(person.id, 3) * 9, mz = town.cz - 5 + hash01(person.id, 4) * 9;
  const market = Math.floor(mx) === fire[0] && Math.floor(mz) === fire[1] ? [mx + 2, mz] : [mx, mz]; // the middle of the square, clear of the piles on its north and west edges and of the fire
  const evening = venue ? doorSpot(venue, person.id, 14, SPREAD.evening) : market;
  return {home, work: works, wander, market, evening, bedRoute: bedRouteOf(houses, person, people)};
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
  if (!shops.length || person.age < CHILD_AGE || person.age >= RETIRED_AGE) return null;
  const shop = shops[Math.floor(hash01(person.id, 2) * shops.length)]; // the same lot placesOf picks the door of
  return [(shop.x0 + shop.x1) / 2, (shop.z0 + shop.z1) / 2];
}

/**
 * Pure function. Where a person is and what they do in a leg: the spot, whether they are indoors, and a short word for what they do.
 *
 * @param {object} places - placesOf result @param {string} leg - leg name @param {boolean} away - on a trip (not in town)
 * @returns {{spot: number[], hidden: boolean, doing: string}}
 * @example whereIn({home: [1, 1], work: [5, 5], wander: [2, 2], market: [3, 3], evening: [4, 4]}, "work", false) // {spot: [5, 5], hidden: false, doing: "works"}
 * @example whereIn({home: [1, 1], work: null, wander: [2, 2], market: [3, 3], evening: [4, 4]}, "sleep", false).hidden // true
 */
export function whereIn(places, leg, away) {
  if (away) return {spot: places.market, hidden: true, doing: "is away on the road"};
  switch (leg) {
    case "work": return places.work ? {spot: places.work, hidden: false, doing: "works"} : {spot: places.wander, hidden: false, doing: "is out and about"};
    case "market": return {spot: places.market, hidden: false, doing: "is at the market"};
    case "evening": return {spot: places.evening, hidden: false, doing: "is out for the evening"};
    case "home": return {spot: places.home, hidden: false, doing: "is heading home"};
    default: return places.bedRoute ? {spot: places.bedRoute.at(-1), hidden: false, doing: "is asleep", route: places.bedRoute} : {spot: places.home, hidden: true, doing: "is asleep"};
  }
}

/**
 * Pure function. The cells of a town that a walker cannot enter: building lots (not empty plots), the square's piles, signs, fire and
 * lamps, and the wall ring except its gates and where a road crosses it.
 *
 * @param {object} town - plan town @param {string[]} goods - the sim's goods in order @param {(x: number, z: number) => boolean} isRoad
 * @returns {(x: number, z: number) => boolean} open(x, z) for integer cells
 * @example townOpen({cx: 0, cz: 0, lots: [{kind: "house", x0: 3, z0: 3, x1: 9, z1: 9}], stock: {}, wall: 0}, [], () => false)(5, 5) // false
 */
export function townOpen(town, goods, isRoad) {
  const solid = new Set(), key = (x, z) => x + "," + z;
  const spots = squareSpots(town, goods);
  for (const p of spots.piles) { solid.add(key(...p.at)); solid.add(key(...p.sign)); }
  solid.add(key(...spots.sign)); solid.add(key(...spots.board)); solid.add(key(...spots.fire));
  for (const l of spots.lamps) solid.add(key(...l));
  const lots = town.lots.filter(l => l.kind !== "plot");
  const W = town.wall, gate = v => v === -2 || v === -1;
  return (x, z) => {
    if (solid.has(key(x, z))) return false;
    for (const l of lots) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) return false;
    if (W) {
      const loX = town.cx - W, hiX = town.cx + W - 1, loZ = town.cz - W, hiZ = town.cz + W - 1;
      const onX = x === loX || x === hiX, onZ = z === loZ || z === hiZ;
      if ((onX && z >= loZ && z <= hiZ && !gate(z - town.cz) && !isRoad(x, z)) || (onZ && x >= loX && x <= hiX && !gate(x - town.cx) && !isRoad(x, z))) return false;
    }
    return true;
  };
}
