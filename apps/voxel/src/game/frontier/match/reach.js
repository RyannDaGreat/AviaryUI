/**
 * Static reachability of the places a villager's day sends them to: no town run, only the plan's places and the real blocks (with the game's own door code). For every person: from their bed, can a body reach their table, their work stand(s) and their evening spot?
 * A failure is given an OWNER (the part of the game that has to change), so the list can be sent to whoever owns it.
 * Glossary: spot = the plan's x/z of a place at some time of the day (life.js placeAt); kind = bed | table | work | evening; owner = house | workshop layout | work site | evening kit | wall or terrain.
 */
import {findRoute, MARGIN} from "../world/walk.js";
import {NEAR_ENOUGH} from "../world/bodies.js";

/** Day fractions at which the plan is asked where each person is: 1/96 of a day is 7.5 game seconds, finer than any leg or round of the plan, so each place of the day is seen. Not approved by owner. */
export const SAMPLES_PER_DAY = 96;
/** Jobs that work inside a workshop yard (their stand lies in the workshop's own layout); the other jobs work at a site in the field, forest, pit or water. */
const WORKSHOP_JOBS = new Set(["smith", "sawyer", "baker", "tailor", "potter", "weaver", "brewer", "cook", "butcher", "mason", "carpenter", "cooper", "tanner", "chandler"]);

/** The widest search window (blocks round the box of both ends) a body's route search grows to: a COPY of bodies.js WIDE_MAX, which is not exported (asked body2 to export it). */
const WIDE_MAX = 128;

/**
 * Query (reads blocks). A route the way bodies.js finds one: the search window starts at walk.js MARGIN and doubles while the search met the window's edge (`clipped`) without finding the goal, up to WIDE_MAX (a way round a long wall).
 * @param {object} world @param {{x: number, y: number, z: number}} from @param {number[]} to - [x, z] @param {Function} doorAt
 * @returns {object} findRoute result
 */
function widenedRoute(world, from, to, doorAt) {
  let margin = MARGIN, route = findRoute(world, from, to, {doorAt, margin});
  while (!route.complete && route.clipped && margin < WIDE_MAX) { margin = Math.min(WIDE_MAX, margin * 2); route = findRoute(world, from, to, {doorAt, margin}); }
  return route;
}

/**
 * Pure function. The kind of place a plan label stands for, or null when it is none of the four checked.
 * @param {string} doing - life.js `doing` label @param {boolean} round - the plan is a work round (w.round)
 * @returns {"bed"|"table"|"work"|"evening"|null}
 * @example kindOf("is asleep", false) // "bed"
 * @example kindOf("is eating at home", false) // "table"
 * @example kindOf("rests by the tool rack", true) // "work"
 * @example kindOf("sits on the bench by the door", false) // "evening"
 * @example kindOf("is walking", false) // null
 */
export function kindOf(doing, round) {
  if (/asleep/.test(doing)) return "bed";
  if (/eating at home/.test(doing)) return "table";
  if (/bench by the door/.test(doing)) return "evening";
  if (round || /^works/.test(doing)) return "work";
  return null;
}

/**
 * Pure function. Who has to change something so that a failed place becomes reachable.
 * @param {string} kind - kindOf result @param {string} job - the person's job @param {boolean} insideBlock - the spot lies inside a solid block (furniture, fence, ore, log) @param {boolean} gotOut - the route search got away from the bed (out of the starting room)
 * @returns {string}
 * @example ownerOf("work", "smith", true, true) // "workshop layout (spot inside a block)"
 * @example ownerOf("bed", "farmer", false, false) // "house (cannot leave the room)"
 * @example ownerOf("work", "woodcutter", false, true) // "wall or terrain (no route to a free spot)"
 */
export function ownerOf(kind, job, insideBlock, gotOut) {
  const what = insideBlock ? "spot inside a block" : "no route to a free spot";
  if (kind === "bed" || kind === "table") return insideBlock ? `house (${what})` : gotOut ? "wall or terrain (no route to a free spot)" : "house (cannot leave the room)";
  if (kind === "evening") return insideBlock ? `evening kit (${what})` : "wall or terrain (no route to a free spot)";
  if (insideBlock) return `${WORKSHOP_JOBS.has(job) ? "workshop layout" : "work site"} (${what})`;
  return "wall or terrain (no route to a free spot)";
}

/**
 * Query (reads the plan at SAMPLES_PER_DAY clock times; moves the stand-in clock of the head town to the day's end). The distinct spots (rounded to a cell) of each checked kind that a person's day has them at.
 * @param {object} head - makeHeadTown result @param {object} e - entry @returns {Array<{kind: string, x: number, z: number, doing: string}>}
 */
export function spotsOf(head, e) {
  const seen = new Map();
  for (let i = 0; i < SAMPLES_PER_DAY; i++) {
    head.rt.clock = 1 + i / SAMPLES_PER_DAY;
    const w = head.av.placeAt(e, head.rt.timeOfDay()), kind = kindOf(w.doing, !!w.round);
    if (kind && !seen.has(`${kind}:${Math.floor(w.x)},${Math.floor(w.z)}`)) seen.set(`${kind}:${Math.floor(w.x)},${Math.floor(w.z)}`, {kind, x: w.x, z: w.z, doing: w.doing, w: {...w}});
  }
  return [...seen.values()];
}

/**
 * Query. Whether a body that starts at the person's bed can get to each of their other spots the way the game's bodies try (bodies.js findRouteFor: a route to the spot, or to a standing cell within NEAR_ENOUGH of it; for a work stand only a complete route counts), and for each failure the block the spot lies in and the owner.
 * @param {object} head @param {object} e - entry @param {(id: number) => string|undefined} nameOf - block id -> key
 * @returns {{person: string, job: string, spots: number, failures: Array<{kind: string, doing: string, spot: number[], owner: string, block: string|null, away: number}>}} away = blocks from the spot to where the route ended
 */
export function checkPerson(head, e, nameOf) {
  const spots = spotsOf(head, e), bed = spots.find(s => s.kind === "bed"), failures = [], {av} = head, world = head.world;
  for (const s of spots.filter(s => (s.w.lift ?? 0) > 0 && !s.w.moving)) { // a rest pose (bed, bench) needs a real top to rest on (bodies.js restTop: else the town log says "no bed or seat")
    const sy = av.standY(e, s.x, s.z);
    if (av.bodies.restTop({...e, bd: null}, s.w, s.x, s.z, sy) === null) failures.push({kind: s.kind, doing: s.doing, spot: [s.x, sy, s.z].map(v => Math.round(v * 10) / 10), owner: s.kind === "evening" ? "evening kit (no seat under the spot)" : "house (no bed under the spot)", block: null, away: 0});
  }
  if (bed) {
    const y =av.standY(e, bed.x, bed.z), from = {x: bed.x, y, z: bed.z};
    for (const s of spots.filter(s => s.kind !== "bed")) {
      const sy = av.standY(e, s.x, s.z), route = widenedRoute(world, from, [s.x, s.z], av.bodies.doorAt), end = route.points.at(-1) ?? [from.x, from.y, from.z], away = Math.hypot(end[0] - s.x, end[2] - s.z);
      if (route.complete || (away <= NEAR_ENOUGH && s.kind !== "work")) continue; // work counts only when the body stands AT the stand (workview.js workDone, ARRIVED_GAP): "near enough" is not enough there
      const id = world.getBlock(Math.floor(s.x), sy, Math.floor(s.z)), insideBlock = id > 0, endBed = Math.hypot(end[0] - bed.x, end[2] - bed.z) < NEAR_ENOUGH * 2;
      failures.push({kind: s.kind, doing: s.doing, spot: [s.x, sy, s.z].map(v => Math.round(v * 10) / 10), owner: ownerOf(s.kind, e.person.job, insideBlock, !endBed), block: insideBlock ? nameOf(id) ?? String(id) : null, away: Math.round(away * 10) / 10});
    }
  }
  return {person: e.person.name, job: e.person.job, spots: spots.length, failures};
}
