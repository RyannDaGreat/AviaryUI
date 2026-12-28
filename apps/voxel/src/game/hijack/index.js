/**
 * Hijacking (owner msg R259: "why cant i kill NPC pilots and take their vehicles commeon"). Whoever is at the controls of a machine can be driven off it, and the machine stays,
 * unattended, for you to take:
 *   - a plane, helicopter or ship that an enemy brain flies (fleet/ai.js, fleet/shipai.js): when its hull is down to BAIL_SHARE, or a bullet lands where the pilot sits, the crew bails out
 *     (under canopies from a plane, a leap into the sea from a ship), the brain is gone and the machine glides or drifts on its own (`crewGone`);
 *   - a ground vehicle with an enemy crew (vehicles/crew.js): a bullet near a held seat makes the crew jump out (the vehicle's own `bail`);
 *   - boarding takes the machine (`claim`): a hostile craft changes to your side, leaves the fleet's care (so it is saved) and keeps its damage.
 * No gore: the crew leaves alive and runs or floats away (they are ordinary creatures from then on and still hostile).
 * This file does not import the fleet (plane.js and combat.js import this file); it reads a craft through its controller (`brain`, `team`, `crewGone`, `release`, `label`).
 */
import {crewKind, ejectCrew, seatPoint} from "../vehicles/seats.js";

/** A hostile craft whose hull is down to this share of its full health loses its pilot (a tuning value: the fighter has 60 hull, so 18 left). */
export const BAIL_SHARE = 0.3;
/** A bullet that lands within this many blocks of a seated person (the chest) is a hit on them: a cockpit block (1) plus the width of the body. */
export const SEAT_REACH = 1.6;
/** Height of a person's chest over the seat point (blocks), seated and standing. */
export const CHEST = {sit: 0.5, stand: 0.9};
/** A hand gun's harm to a craft's hull per point of bullet damage (1: a hull point is a point of damage, like a vehicle's health). */
export const HAND_SHARE = 1;
/** In the air the C key takes an unattended craft this near (blocks, between the two seats): about a helicopter's width, so that the jump across reads true. */
export const AIR_BOARD_REACH = 12;
/** On foot (or at a ground vehicle) the C key takes an unattended craft this near (blocks): the same as the ground vehicles' (vehicles/index.js ENTER_RANGE). */
export const FOOT_BOARD_REACH = 6;
/** A helicopter nobody flies settles down at this share of its best climb rate (blocks per second share): it neither hovers for ever nor drops like a stone. */
export const SETTLE_SHARE = 0.3;

/**
 * Pure function. Whether a craft's hull is low enough that its crew gives up the controls.
 * @example bails(18, 60) // true
 * @example bails(19, 60) // false
 */
export const bails = (hp, maxHp) => hp <= maxHp * BAIL_SHARE;

/**
 * Pure function. Whether a controller is a craft (plane or ship): it has a `brain` slot (empty or not), unlike a ground vehicle or a space ship.
 * @example isCraftController({brain: null}) // true
 * @example isCraftController({crew: null}) // false
 */
export const isCraftController = c => !!c && c.brain !== undefined;

/**
 * Pure function. Whether an enemy brain is still at the controls of a craft.
 * @example hostileCrewed({team: "enemy", brain: {}, crewGone: false}) // true
 * @example hostileCrewed({team: "enemy", brain: null}) // false
 * @example hostileCrewed({team: "player", brain: {}}) // false
 */
export const hostileCrewed = c => isCraftController(c) && c.team === "enemy" && !!c.brain && !c.crewGone;

/**
 * Pure function. Whether a craft stands unattended and can be taken by C: its crew left (`crewGone`) and it is not going down.
 * @example takeable({brain: null, crewGone: true, dying: false}) // true
 * @example takeable({brain: null, crewGone: true, dying: true}) // false
 * @example takeable({brain: {}, crewGone: false}) // false
 */
export const takeable = c => isCraftController(c) && !!c.crewGone && !c.dying;

/**
 * Pure function. The index of the first seat a point hits (the chest of the person in it is within `reach`), or -1.
 *
 * @param {{at: number[], pose: string}[]} seats - world seat points with a pose ("sit" or "stand") @param {number[]} point - world [x, y, z] @param {number} [reach]
 * @returns {number}
 * @example seatHitIndex([{at: [0, 10, 0], pose: "sit"}], [0.5, 10.5, 0.5]) // 0
 * @example seatHitIndex([{at: [0, 10, 0], pose: "sit"}], [5, 10.5, 0]) // -1
 * @example seatHitIndex([{at: [0, 10, 0], pose: "sit"}, {at: [3, 10, 0], pose: "stand"}], [3, 11, 0]) // 1
 */
export const seatHitIndex = (seats, point, reach = SEAT_REACH) => seats.findIndex(s => Math.hypot(point[0] - s.at[0], point[1] - (s.at[1] + CHEST[s.pose]), point[2] - s.at[2]) <= reach);

/**
 * Query. The world seats of a machine that somebody holds now: [{at, pose}] for the first `crewShown` seats (at least the first).
 * @param {object} asm - a machine with seats (vehicles/seats.js `addSeats`)
 */
export function heldSeats(asm) {
  const seats = asm.seatState?.seats ?? [], held = Math.max(asm.controller.crewShown ?? 0, 1);
  return seats.slice(0, held).map(s => ({at: seatPoint(asm, s), pose: s.pose}));
}

/**
 * Command. Tells the player about a thing that happened out there, when it is near enough to see. @param {object} g @param {object} asm @param {string} text
 */
function sayNear(g, asm, text) {
  const b = g.player.body;
  if (Math.hypot(asm.pos[0] - b.x, asm.pos[2] - b.z) < NEWS_RANGE) g.say(text);
}
/** A bail-out is reported to the player within this many blocks (a raid is fought at about this range). */
const NEWS_RANGE = 220;

/**
 * Command. The crew of a craft or a vehicle bails out and the machine stays unattended. A craft's crew jumps out under canopies (plane) or into the sea (ship); a ground vehicle's crew
 * jumps out (its `bail`). The craft keeps its hull and damage, loses its brain (so it fights no more) and, for a plane, its engine fire goes out (the engine winds down).
 * Mutates the controller (`brain`, `crewGone`, keys), spawns the crew as creatures.
 *
 * @param {object} asm - the machine @param {object} g - the game
 * @returns {boolean} whether somebody left
 */
export function abandon(asm, g) {
  const c = asm.controller;
  if (c.bail) { if (!c.crew) return false; c.bail(); return true; }
  if (!isCraftController(c) || !c.brain || c.crewGone || c.dying || !asm.seatState) return false;
  const crew = ejectCrew(asm, g, {kind: crewKind(c.team)});
  if (asm.kind === "plane") { for (const m of crew) g.fleet.drops.add(m); c.fire = false; }
  c.brain = null; c.release();
  sayNear(g, asm, asm.kind === "plane" ? "The pilot bails out. The controls are free" : "The crew leaps overboard. The helm is free");
  return true;
}

/**
 * Command. A hit on a hostile craft with its pilot aboard: when the hull is low, or the bullet landed at a seat, the crew bails out.
 * @param {object} asm - a craft added to a game (`asm.manager.g`) @param {number[]|null} [point] - world point of the bullet, when there is one
 * @returns {boolean} whether somebody left
 */
export function crewTakesHit(asm, point = null) {
  const c = asm.controller;
  if (!hostileCrewed(c) || c.dying) return false;
  if (bails(c.hp, c.maxHp) || (point && seatHitIndex(heldSeats(asm), point) >= 0)) return abandon(asm, asm.manager.g);
  return false;
}

/**
 * Command. Changes a craft to the player's side: the fleet lets go of it (it is saved with the world from now on, not made again by the deck or the raid manager), its brain is gone and
 * its crew is no more. Its hull and damage stay as they are. Mutates the assembly and its controller.
 * @param {object} asm
 */
export function claim(asm) {
  const c = asm.controller;
  c.team = "player"; c.brain = null; c.crewGone = false;
  asm.owner = null; asm.mission = false; asm.name = `Captured ${c.label ?? asm.name}`;
}

/**
 * Command. The player takes the helm of a craft: a hostile crew still at the controls is thrown out first, then a hostile or unattended craft is claimed.
 * Called by `Assemblies.takeHelm` before the pilot is pinned to the seat.
 *
 * @param {object} g @param {object} asm
 * @returns {boolean} whether the craft was taken from the enemy or from nobody (the player is told: "You took the controls")
 */
export function onBoard(g, asm) {
  const c = asm.controller;
  if (!isCraftController(c)) return false;
  if (hostileCrewed(c)) abandon(asm, g);
  if (c.team !== "enemy" && !c.crewGone) return false;
  claim(asm);
  return true;
}

/**
 * Query. The unattended craft nearest to a point, with the seat distance within `reach`, or null.
 * @param {object} g @param {number[]} from - world [x, y, z] @param {number} reach @param {object|null} [except] - a craft to leave out (the one flown now)
 * @returns {object|null} the assembly
 */
export function nearestTakeable(g, from, reach, except = null) {
  let best = null, bestD = reach;
  for (const asm of g.assemblies.list) {
    if (asm === except || !takeable(asm.controller)) continue;
    const seat = pilotPoint(asm), d = Math.hypot(seat[0] - from[0], seat[1] - from[1], seat[2] - from[2]);
    if (d < bestD) { best = asm; bestD = d; }
  }
  return best;
}

/** Query. The world point of the pilot's seat of an unattended craft (its first seat, or its helm point). @param {object} asm @returns {number[]} [x, y, z] */
function pilotPoint(asm) {
  const seat = asm.seatState?.seats?.[0];
  return seat ? seatPoint(asm, seat) : asm.toWorld(asm.controller.seat);
}

/**
 * Command. The player jumps to an unattended craft nearby and takes its helm (the C key). From a craft in the air the reach is AIR_BOARD_REACH, else FOOT_BOARD_REACH.
 * @param {object} g @returns {boolean} whether a craft was taken
 */
export function takeNearest(g) {
  const p = g.player.body, helm = g.assemblies.helm, reach = helm ? AIR_BOARD_REACH : FOOT_BOARD_REACH;
  const asm = nearestTakeable(g, [p.x, p.y, p.z], reach, helm);
  if (!asm) return false;
  if (helm) { helm.controller.release?.(); g.assemblies.helm = null; }
  g.assemblies.takeHelm(asm);
  return true;
}
