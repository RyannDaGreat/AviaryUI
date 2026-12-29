/**
 * Occasions: the days the sim itself gives a town a reason to come together, and who gathers where for each. Built from the sim's events only:
 *   - a fireworks festival (event kind "festival", data.phase "show"): the town's residents come to the hall (the square when the town has no hall) in the evening;
 *   - a wedding (event kind "married", actors [bride, groom]): the couple, their kin and their friends (the sim's own records) come to the hall,
 *     or to the couple's house when the town has no hall.
 * Dancing is not decided here: it needs a performer's song audible near the dancer (performances.js heardAt, activities.js "dance").
 * Pure functions of the events and the one clock, so a jump over the day shows nothing and x1 and x100 agree.
 *
 * Glossary: occasion = {kind, id, site, guests, couples?} of a town today; site = where they gather ({kind: "hall" | "square" | "house", spot: [x, z]});
 * guests = Set of resident ids, or null for every resident; gathering = {spot, doing, kind} of one resident at an occasion.
 * Every share of the day and distance here is invented, not approved by owner.
 */
import {callsOf, homeOf, doorSpot, lotsOf, hash01} from "./schedule.js";
import {deathsOf, graveSpot} from "./graves.js";

/** The `doing` of a resident at each kind of occasion (schedule.js whereIn). */
export const OCCASION_DOING = {festival: "is at the festival", wedding: "is at a wedding", funeral: "stands at the funeral"};

/**
 * Share of a town's residents who come to a funeral, and how far from the grave they stand (blocks: from FUNERAL_RING_NEAR, plus up to FUNERAL_RING_SPREAD more). The sim keeps no record of who
 * mourned whom, so the guests are a hash share of the town. Invented, not approved by owner.
 */
export const FUNERAL_GUESTS = 0.4, FUNERAL_RING_NEAR = 1.2, FUNERAL_RING_SPREAD = 1.6;
/** Salts of the hashes that pick a funeral's guests and place one round the grave. */
const FUNERAL_SALT = 5, RING_ANGLE_SALT = 6, RING_RADIUS_SALT = 7;

/** Where the fireworks of a festival rise: times of day (0 sunrise, 0.5 sunset) of the first and last shell (the evening leg ends at 0.62), the gap between shells, and how far from the site and how high they burst (blocks). */
export const SHELL_FROM = 0.52, SHELL_TO = 0.62, SHELL_GAP = 0.006, SHELL_SPREAD = 7, SHELL_HEIGHT = [14, 10];
/** Salt of the hash that places a shell. */
const SHELL_SALT = 41;

/**
 * Pure function. The ids of the people a couple's wedding brings together: the couple, everyone they may call on (kin and friends), and everyone who may call on them.
 *
 * @param {Array<{id: number, kin?: object, friends?: number[]}>} people - the town's residents @param {number[]} couple - [bride id, groom id]
 * @returns {Set<number>}
 * @example [...weddingGuests([{id: 1}, {id: 2, friends: [1]}, {id: 3}], [1, 9])].sort() // [1, 2, 9]
 */
export function weddingGuests(people, couple) {
  const guests = new Set(couple);
  for (const p of people) {
    const calls = callsOf(p).map(([id]) => id);
    if (calls.some(id => couple.includes(id))) guests.add(p.id); // they may call on the couple
    if (couple.includes(p.id)) for (const id of calls) guests.add(id); // the couple may call on them
  }
  return guests;
}

/**
 * Pure function. Where a town's occasion happens: its hall, else (a festival) the square, else (a wedding) the couple's house door, else the square.
 *
 * @param {{cx: number, cz: number, lots: object[]}} town - plan town @param {Array<{id: number}>} people @param {{kind: string, couples: number[][]}} occasion
 * @returns {{kind: "hall" | "square" | "house", spot: number[]}} spot [x, z]
 * @example occasionSite({cx: 10, cz: 20, lots: []}, [], {kind: "festival", couples: []}) // {kind: "square", spot: [10, 20]}
 */
export function occasionSite(town, people, occasion) {
  if (occasion.kind === "funeral") return {kind: "grave", spot: occasion.grave}; // a funeral is at the grave, hall or not
  const hall = lotsOf(town, "venue")[0];
  if (hall) return {kind: "hall", spot: [(hall.x0 + hall.x1) / 2 + 0.5, (hall.z0 + hall.z1) / 2 + 0.5]};
  if (occasion.kind === "wedding") {
    const bride = people.find(p => p.id === occasion.couples[0][0]), lot = bride && homeOf(lotsOf(town, "house").filter(l => l.kind === "house"), bride, people)?.lot;
    if (lot) return {kind: "house", spot: doorSpot(lot, bride.id, 0, 0)};
  }
  return {kind: "square", spot: [town.cx, town.cz]};
}

/**
 * Pure function. The occasion a town has on the clock's day, from the sim's events (null on an ordinary day). A festival wins over a wedding of the same day.
 *
 * @param {{id: number, cx: number, cz: number, lots: object[]}} town @param {Array<{index: number, day: number, kind: string, town: number, actors?: number[], data?: object}>} events - in order
 * @param {number} clock - game days since the pre-sim ended @param {number} baseDay - the sim day the clock started at @param {Array<{id: number}>} people - the town's residents
 * @returns {{kind: "festival" | "wedding", id: number, couples: number[][], site: object, guests: Set<number>|null}|null}
 * @example occasionOn({id: 1, cx: 5, cz: 5, lots: []}, [{index: 3, day: 1201, kind: "festival", town: 1, actors: [], data: {phase: "show"}}], 1.4, 1200, []).kind // "festival"
 * @example occasionOn({id: 1, cx: 5, cz: 5, lots: []}, [{index: 3, day: 1201, kind: "festival", town: 1, actors: [], data: {phase: "show"}}], 2.4, 1200, []) // null
 */
export function occasionOn(town, events, clock, baseDay, people) {
  const today = Math.floor(clock), couples = [], deaths = [];
  let festival = null;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i], offset = e.day - baseDay;
    if (offset < today) break; // events are in order: nothing earlier is today
    if (offset > today || e.town !== town.id) continue;
    if (e.kind === "festival" && e.data?.phase === "show") festival = e;
    else if (e.kind === "married" && e.actors?.length === 2) couples.push(e.actors);
    else if (e.kind === "died") deaths.push(e);
  }
  const kind = festival ? "festival" : couples.length ? "wedding" : deaths.length ? "funeral" : null;
  if (!kind) return null;
  const funeral = kind === "funeral", death = deaths[0]; // the newest death of the day (the scan runs backwards)
  const occasion = {kind, id: festival ? festival.index : funeral ? death.index : events.findLast(e => e.kind === "married" && e.town === town.id && e.day - baseDay === today).index, couples: kind === "wedding" ? couples : []};
  if (funeral) occasion.grave = graveSpot(town, deathsOf(events, town.id).findIndex(d => d.index === death.index)).map(c => c + 0.5);
  occasion.site = occasionSite(town, people, occasion);
  occasion.guests = festival ? null : funeral ? new Set(people.filter(p => hash01(p.id, occasion.id + FUNERAL_SALT) < FUNERAL_GUESTS).map(p => p.id)) : new Set(couples.flatMap(c => [...weddingGuests(people, c)]));
  return occasion;
}

/**
 * Pure function. Whether a resident goes to an occasion (a festival: every resident; a wedding: the couple's guests).
 *
 * @param {{id: number}} person @param {{guests: Set<number>|null}|null} occasion
 * @returns {boolean}
 * @example attends({id: 4}, {guests: null}) // true
 * @example attends({id: 4}, {guests: new Set([1, 2])}) // false
 * @example attends({id: 4}, null) // false
 */
export const attends = (person, occasion) => !!occasion && (!occasion.guests || occasion.guests.has(person.id));

/**
 * Pure function. The residents of a town that gather at an occasion (those who are in town).
 *
 * @param {Array<{id: number, away?: boolean}>} people @param {object|null} occasion
 * @returns {number[]} ids
 * @example whoGathers([{id: 1}, {id: 2, away: true}, {id: 3}], {guests: null}) // [1, 3]
 */
export const whoGathers = (people, occasion) => people.filter(p => !p.away && attends(p, occasion)).map(p => p.id);

/**
 * Pure function. A mourner's place in the ring round a grave: an angle and a radius from hashes of the resident and the occasion.
 *
 * @param {number[]} grave - [x, z] @param {number} personId @param {number} occasionId
 * @returns {number[]} [x, z] within FUNERAL_RING_NEAR + FUNERAL_RING_SPREAD of the grave
 * @example ringAround([10, 10], 3, 7).every(c => Math.abs(c - 10) <= 2.8) // true
 */
export function ringAround(grave, personId, occasionId) {
  const a = hash01(personId, occasionId + RING_ANGLE_SALT) * 2 * Math.PI, r = FUNERAL_RING_NEAR + hash01(personId, occasionId + RING_RADIUS_SALT) * FUNERAL_RING_SPREAD;
  return [grave[0] + Math.cos(a) * r, grave[1] + Math.sin(a) * r];
}

/**
 * Pure function. Where and what one resident does at an occasion: null when they do not go.
 *
 * @param {{evening: number[], market: number[]}} places - schedule.js placesOf (evening = a spot at the hall door, market = a spot of the square)
 * @param {{id: number}} person @param {{kind: string, site: {kind: string, spot: number[]}, guests: Set<number>|null}|null} occasion
 * @returns {{spot: number[], doing: string, kind: string}|null}
 * @example gatheringFor({evening: [1, 2], market: [3, 4]}, {id: 1}, {kind: "festival", site: {kind: "hall", spot: [0, 0]}, guests: null}) // {spot: [1, 2], doing: "is at the festival", kind: "festival"}
 * @example gatheringFor({evening: [1, 2], market: [3, 4]}, {id: 1}, null) // null
 */
export function gatheringFor(places, person, occasion) {
  if (!attends(person, occasion)) return null;
  const spot = occasion.site.kind === "hall" ? places.evening : occasion.site.kind === "square" ? places.market : occasion.site.kind === "grave" ? ringAround(occasion.site.spot, person.id, occasion.id) : occasion.site.spot;
  return {spot, doing: OCCASION_DOING[occasion.kind], kind: occasion.kind};
}

/**
 * Pure function. The fireworks shells due between two times of day (a shell goes up every SHELL_GAP from SHELL_FROM to SHELL_TO).
 *
 * @param {number} t0 @param {number} t1 - times of day, t1 later than t0 on the same day
 * @returns {number[]} shell numbers (0 for the first)
 * @example shellsDue(0.5, 0.529) // [0, 1]
 * @example shellsDue(0.3, 0.4) // []
 * @example shellsDue(0.7, 0.8) // []
 */
export function shellsDue(t0, t1) {
  const last = Math.floor((SHELL_TO - SHELL_FROM) / SHELL_GAP), out = [];
  for (let k = Math.max(0, Math.floor((t0 - SHELL_FROM) / SHELL_GAP) + 1); k <= last; k++) if (SHELL_FROM + k * SHELL_GAP <= t1) out.push(k); else break;
  return out;
}

/**
 * Pure function. Where shell k of an occasion bursts: a spread round the site, high over it.
 *
 * @param {number[]} site - [x, z] @param {number} id - occasion id @param {number} k - shell number
 * @returns {{x: number, z: number, up: number}} up = blocks above the ground
 * @example shellAt([10, 10], 3, 0).up >= 10 // true
 */
export function shellAt(site, id, k) {
  const a = hash01(id * 977 + k, SHELL_SALT) * 2 * Math.PI, r = hash01(id * 977 + k, SHELL_SALT + 1) * SHELL_SPREAD;
  return {x: site[0] + Math.cos(a) * r, z: site[1] + Math.sin(a) * r, up: SHELL_HEIGHT[0] + hash01(id * 977 + k, SHELL_SALT + 2) * SHELL_HEIGHT[1]};
}
