/**
 * Edge bodies (edge1; theory35 ruling T35-6): the LOADED LAND is the radius of the near. A villager has a body wherever the world has land loaded; a day leg whose place lies on unloaded land is walked as far as the land
 * is loaded and handed to the far day at that edge (a body never waits or gives up because of unloaded land); a person the far day brings back appears at the edge cell of his route when his clock walk reaches loaded land.
 * Switch: `edgeBodies` (default 0: life.js keeps SHOW_RADIUS / HIDE_RADIUS and today's refusals exactly). Set it with ?edgeBodies=1 on the page, FRONTIER_EDGE_BODIES=1 in node, or globalThis.__frontierEdgeBodies = 1 (tests).
 * The books are untouched by a hand-over: a villager's pack and purse live in his actor (actorwork.js actorOfPerson: "their pack lasts through the creature being dropped") and the pack desk keeps the sim's pack equal to it at every step.
 * Glossary: edge = the last loaded cell on the straight line from the body toward a leg's place; hold = the mark that keeps the far day's clock from giving the body back inside the same leg.
 * Hard technical reason for the only radius: a column the world has not loaded has no ground to stand on or walk through (bodies.js BLOCK.UNLOADED). No invented number lives here.
 */
import {loadedEdgeToward} from "../../farm/handlogs.js";

/**
 * Query (reads the environment). Whether the edge-bodies switch is on: ?edgeBodies=1 on the page, FRONTIER_EDGE_BODIES=1 in node, or globalThis.__frontierEdgeBodies = 1.
 * @returns {boolean} @example edgeBodiesOn() // false unless one of the three says 1
 */
export const edgeBodiesOn = () => (globalThis.__frontierEdgeBodies ?? globalThis.process?.env?.FRONTIER_EDGE_BODIES ?? new URLSearchParams(globalThis.location?.search ?? "").get("edgeBodies")) + "" === "1";

/**
 * Pure function. Where a body bound for `dest` must stop because the land ends: null when the place itself is loaded (walk to it), else the last loaded cell centre on the line from `from` (the cell the body stands in when not even
 * the first step is on loaded land).
 * @param {(x: number, y: number, z: number) => number} get - the world's getBlock (-1: not loaded) @param {{x: number, z: number}} from - the body @param {{x: number, z: number}} dest - the leg's place @param {number} y - the height the columns are read at
 * @returns {{x: number, z: number}|null}
 * @example edgeFor((x, y, z) => (x > 10 ? -1 : 0), {x: 0.5, z: 0.5}, {x: 100.5, z: 0.5}, 40) // {x: 10.5, z: 0.5}
 * @example edgeFor(() => 0, {x: 0.5, z: 0.5}, {x: 100.5, z: 0.5}, 40) // null (the place is loaded)
 * @example edgeFor((x, y, z) => (x > 0 ? -1 : 0), {x: 0.5, z: 0.5}, {x: 9.5, z: 0.5}, 40) // {x: 0.5, z: 0.5} (the body is on the edge already)
 */
export const edgeFor = (get, from, dest, y) => get(Math.floor(dest.x), y, Math.floor(dest.z)) >= 0 ? null : loadedEdgeToward(get, from, dest, y) ?? {x: Math.floor(from.x) + 0.5, z: Math.floor(from.z) + 0.5};

/**
 * Pure function. The hold left by a hand-over at the edge: the person's routine day `k` and the leg index he was handed over in.
 * @param {number} k @param {number} leg @returns {{k: number, leg: number}} @example holdOf(4, 2) // {k: 4, leg: 2}
 */
export const holdOf = (k, leg) => ({k, leg});

/**
 * Pure function. Whether a hold still keeps the far day's person from being given a body: it does for the rest of the leg he was handed over in (a second hand-over inside one leg is the pop the rule forbids).
 * @param {{k: number, leg: number}|undefined} hold @param {number} k - routine day now @param {number} leg - leg index now @returns {boolean}
 * @example isHeld({k: 4, leg: 2}, 4, 2) // true
 * @example isHeld({k: 4, leg: 2}, 4, 3) // false (the leg is over)
 * @example isHeld(undefined, 4, 2) // false
 */
export const isHeld = (hold, k, leg) => !!hold && hold.k === k && hold.leg === leg;

/**
 * Pure function. The distance within which a person is given a body (life.js select): the fixed show radius with the switch off, every loaded place with it on.
 * @param {boolean} edgeOn @param {number} fixed - SHOW_RADIUS or HIDE_RADIUS @returns {number}
 * @example rangeOf(false, 90) // 90
 * @example rangeOf(true, 90) // Infinity (the loaded land decides: life.js asks bodies.loaded)
 */
export const rangeOf = (edgeOn, fixed) => edgeOn ? Infinity : fixed;
