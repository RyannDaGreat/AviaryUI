/**
 * Occasions: the days the sim itself gives a town a reason to come together, and who gathers where for each. Built from the sim's events only:
 *   - a fireworks festival (event kind "festival", data.phase "show"): the town's residents come to the hall (the square when the town has no hall) in the evening;
 *   - a wedding (event kind "married", actors [bride, groom]): the couple, their kin and their friends (the sim's own records) come to the hall,
 *     or to the couple's house when the town has no hall.
 * What the evening of an occasion is, step by step (walk, song, dance, fireworks, home), is gathering.js; who walks where and when is life.js (inOccasion). This file only says WHICH occasion a town has and
 * where its stage is. Pure functions of the events and the one clock, so a jump over the day shows nothing and x1 and x100 agree.
 *
 * Glossary: occasion = {kind, id, site, guests, couples?, shells?} of a town today; site = where they gather ({kind: "hall" | "square" | "house" | "grave", spot: [x, z], stage?, facing?}); stage = the spot the singer
 * (or the couple, the speaker) stands at, facing = the unit vector [x, z] its front looks along (null: all round); guests = Set of resident ids, or null for every resident; shells = how many shells the festival's show has.
 * Every share of the day and distance here is invented, not approved by owner.
 */
import {callsOf, homeOf, doorSpot, outsideDoor, lotsOf, hash01} from "./schedule.js";
import {deathsOf, graveSpot} from "./graves.js";
import {SHELLS_PER_UNIT} from "./gathering.js";

/** The `doing` of a resident at each kind of occasion (schedule.js whereIn), while they stand and wait for it to go on. Dancing and watching have their own words (life.js inOccasion). */
export const OCCASION_DOING = {festival: "is at the festival", wedding: "is at a wedding", funeral: "stands at the funeral"};
/** What a resident does once the song starts and the singer is heard, and when the shells go up (words, life.js inOccasion). */
export const DANCING_DOING = "dances to the song", WATCHING_DOING = "watches the fireworks";
/** The unit vector a lot's door looks along, by its `face` (schedule.js outsideDoor is on that side). @example FACING.s // [0, 1] */
export const FACING = {n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0]};
/** Blocks out from the cell outside a door that a stage stands: past the doorstep, on the open ground. */
export const STAGE_OUT = 1;

/**
 * Share of a town's residents who come to a funeral, and how far from the grave they stand (blocks: from FUNERAL_RING_NEAR, plus up to FUNERAL_RING_SPREAD more). The sim keeps no record of who
 * mourned whom, so the guests are a hash share of the town. Invented, not approved by owner.
 */
export const FUNERAL_GUESTS = 0.4, FUNERAL_RING_NEAR = 1.2, FUNERAL_RING_SPREAD = 1.6;
/** Salts of the hashes that pick a funeral's guests and place one round the grave. */
const FUNERAL_SALT = 5, RING_ANGLE_SALT = 6, RING_RADIUS_SALT = 7;

/** Where the shells of a festival burst: how far from the crowd's middle sideways and how high (blocks: the lowest, and up to this much more). When they go up is gathering.js. */
export const SHELL_SPREAD = 7, SHELL_HEIGHT = [14, 10];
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
 * Pure function. Where a town's occasion happens: its hall, else (a festival) the square, else (a wedding) the couple's house door, else the square. The stage is on the open ground in front of the
 * hall's (or the house's) door, or the square's middle; a funeral is at the grave.
 *
 * @param {{cx: number, cz: number, lots: object[]}} town - plan town @param {Array<{id: number}>} people @param {{kind: string, couples: number[][]}} occasion
 * @returns {{kind: "hall" | "square" | "house" | "grave", spot: number[], stage?: number[], facing?: number[]|null, square?: {stage: number[], facing: null}}} spot [x, z]; square = the market square's stage, the other ground when the first has no room
 * @example occasionSite({cx: 10, cz: 20, lots: []}, [], {kind: "festival", couples: []}) // {kind: "square", spot: [10, 20], stage: [10.5, 20.5], facing: null}
 * @example occasionSite({cx: 0, cz: 0, lots: [{kind: "venue:hall", x0: 0, z0: 0, x1: 12, z1: 10, face: "s"}]}, [], {kind: "festival", couples: []}).stage // [6.5, 12.5] (the door's cell outside is row 11, the stage one block on)
 */
export function occasionSite(town, people, occasion) {
  if (occasion.kind === "funeral") return {kind: "grave", spot: occasion.grave}; // a funeral is at the grave, hall or not
  const stageOf = lot => { const [x, z] = outsideDoor(lot), [fx, fz] = FACING[lot.face]; return {stage: [x + fx * STAGE_OUT, z + fz * STAGE_OUT], facing: FACING[lot.face]}; };
  const hall = lotsOf(town, "venue")[0];
  const square = {stage: [town.cx + 0.5, town.cz + 0.5], facing: null}; // beside the square's fire (paint.js squareSpots): the other ground, when the first has no room (life.js buildEvening decides from the open cells)
  if (hall) return {kind: "hall", spot: [(hall.x0 + hall.x1) / 2 + 0.5, (hall.z0 + hall.z1) / 2 + 0.5], ...stageOf(hall), square};
  if (occasion.kind === "wedding") {
    const bride = people.find(p => p.id === occasion.couples[0][0]), lot = bride && homeOf(lotsOf(town, "house").filter(l => l.kind === "house"), bride, people)?.lot;
    if (lot) return {kind: "house", spot: doorSpot(lot, bride.id, 0, 0), ...stageOf(lot), square};
  }
  return {kind: "square", spot: [town.cx, town.cz], ...square};
}

/**
 * Pure function. The occasion a town has on the clock's day, from the sim's events (null on an ordinary day). A festival wins over a wedding of the same day.
 *
 * @param {{id: number, cx: number, cz: number, lots: object[]}} town @param {Array<{index: number, day: number, kind: string, town: number, actors?: number[], data?: object}>} events - in order
 * @param {number} clock - game days since the pre-sim ended @param {number} baseDay - the sim day the clock started at @param {Array<{id: number}>} people - the town's residents
 * @returns {{kind: "festival" | "wedding", id: number, couples: number[][], site: object, guests: Set<number>|null}|null}
 * @example occasionOn({id: 1, cx: 5, cz: 5, lots: []}, [{index: 3, day: 1201, kind: "festival", town: 1, actors: [], data: {phase: "show", used: 3}}], 1.4, 1200, []).shells // 12 (3 units of fireworks)
 * @example occasionOn({id: 1, cx: 5, cz: 5, lots: []}, [{index: 3, day: 1201, kind: "festival", town: 1, actors: [], data: {phase: "show", used: 3}}], 2.4, 1200, []) // null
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
  if (festival) { // the sim says how many units of fireworks the show used; each makes SHELLS_PER_UNIT shells
    if (!Number.isFinite(festival.data?.used)) throw new Error(`occasions: the festival event ${festival.index} of town ${town.id} has no number of fireworks used (data.used), so the show has no size`);
    occasion.shells = Math.round(festival.data.used * SHELLS_PER_UNIT);
  }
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
 * Pure function. Where shell k of an occasion bursts: a spread round the middle of the crowd, high over it.
 *
 * @param {number[]} site - [x, z] the middle of the crowd @param {number} id - occasion id @param {number} k - shell number
 * @returns {{x: number, z: number, up: number}} up = blocks above the ground
 * @example shellAt([10, 10], 3, 0).up >= 10 // true
 */
export function shellAt(site, id, k) {
  const a = hash01(id * 977 + k, SHELL_SALT) * 2 * Math.PI, r = hash01(id * 977 + k, SHELL_SALT + 1) * SHELL_SPREAD;
  return {x: site[0] + Math.cos(a) * r, z: site[1] + Math.sin(a) * r, up: SHELL_HEIGHT[0] + hash01(id * 977 + k, SHELL_SALT + 2) * SHELL_HEIGHT[1]};
}
