/**
 * Carrier flight-deck systems: the catapult that throws a plane off the head of the runway, the arrestor wires that stop a landing plane, and the deck crew
 * that repairs and rearms planes parked on the deck. The zones are in the ship's frame (u along the ship, +u the bow; v across), so they hold on every carrier.
 */
import {SEA} from "../constants.js";
import {SHIP, nearestAnchorage} from "./place.js";
import {MARINE_KIND} from "./marines.js";
import {DAMAGE} from "./plane.js";

/** The runway: the strip the planes take off from, as the centre line (v) and half width, and where the catapult track runs (u from, to). */
const RUNWAY = {v: 3, half: 5, catapultFrom: -94, catapultTo: -24};
/** The arrestor wires lie across the deck between these u; they only catch a plane that is down on the deck. */
const WIRES = {from: -30, to: 12};
/** A plane is on the deck when its floor is this close (blocks) to the deck's top. */
const DECK_BAND = 2;
/** Catapult: extra speed (blocks per second squared) while the throttle is at full, up to this share over the stall speed. */
const CATAPULT_ACCEL = 38, CATAPULT_OVER_STALL = 1.15;
/** The catapult fires only with the throttle this high (share of full). */
const CATAPULT_THROTTLE = 0.9;
/** Arrestor wires: braking (blocks per second squared); a plane that keeps the throttle above this share pulls free of the wires (it is going around). */
const ARREST_BRAKE = 55, ARREST_FREE_THROTTLE = 0.5;
/**
 * Deck crew: a crew member within this many blocks (flat) of a parked plane's middle services it (the crew stands on the strip starboard of the parked planes, 16 to 22
 * blocks from their middles); seconds the service takes for a full repair.
 */
const SERVICE_REACH = 24, SERVICE_SECONDS = 20;

/**
 * Pure function. Where a point lies on its nearest carrier: the ship frame and whether it is on the flight deck.
 *
 * @param {number} x @param {number} y @param {number} z - world position of a plane's floor
 * @returns {{u: number, v: number, onDeck: boolean}}
 * @example deckZone(1640 - 80, SEA + 10, 1320 + 3).onDeck // true
 * @example deckZone(1640 - 80, SEA + 40, 1320 + 3).onDeck // false (in the air)
 * @example deckZone(1640, SEA + 10, 1320 + 30).onDeck // false (past the deck's edge)
 */
export function deckZone(x, y, z) {
  const a = nearestAnchorage(x, z), u = x - a.x, v = z - a.z;
  const onDeck = Math.abs(u) <= SHIP.halfU && Math.abs(v) <= SHIP.halfDeck && Math.abs(y - (SEA + SHIP.deckH + 1)) <= DECK_BAND;
  return {u, v, onDeck};
}

/**
 * Pure function. The ground speed of a plane on the deck after the deck's systems act: the catapult pushes a plane at full throttle on the runway's
 * catapult track until it is over its stall speed; the wires brake a plane that rolls over them with the throttle low.
 *
 * @param {{u: number, v: number, onDeck: boolean}} zone - deckZone of the plane
 * @param {number} speed - blocks per second, along the nose @param {number} throttle - 0..1 @param {number} stall - the type's stall speed @param {number} dt
 * @returns {number} the new speed
 * @example deckSpeed({u: -80, v: 3, onDeck: true}, 0, 1, 24, 0.5) // 19 (catapult)
 * @example deckSpeed({u: -80, v: 3, onDeck: true}, 30, 1, 24, 0.5) // 30 (already over the stall: no push)
 * @example deckSpeed({u: -10, v: 3, onDeck: true}, 30, 0, 24, 0.5) // 2.5 (wires)
 * @example deckSpeed({u: -10, v: 3, onDeck: true}, 30, 1, 24, 0.5) // 30 (going around)
 * @example deckSpeed({u: -10, v: 3, onDeck: false}, 30, 0, 24, 0.5) // 30 (not on the deck)
 */
export function deckSpeed(zone, speed, throttle, stall, dt) {
  if (!zone.onDeck) return speed;
  const onRunway = Math.abs(zone.v - RUNWAY.v) <= RUNWAY.half;
  if (onRunway && zone.u >= RUNWAY.catapultFrom && zone.u <= RUNWAY.catapultTo && throttle >= CATAPULT_THROTTLE && speed < stall * CATAPULT_OVER_STALL) return speed + CATAPULT_ACCEL * dt;
  if (zone.u >= WIRES.from && zone.u <= WIRES.to && throttle < ARREST_FREE_THROTTLE) return Math.max(0, speed - ARREST_BRAKE * dt);
  return speed;
}

/**
 * Command. The deck crew services parked planes: a plane that is down on a deck, stopped, not an enemy's, and has a crew member (a marine that is not off
 * on a mission: any marine near it) within reach gets health back and its missiles and flares rearmed. Changes the planes' `hp`, `missileClock`, `flareClock`.
 *
 * @param {object} game @param {number} seconds - time since the last call
 * @returns {number} planes serviced
 */
export function serviceDeck(game, seconds) {
  const crew = game.mobs.list.filter(m => m.kind === MARINE_KIND);
  let serviced = 0;
  for (const asm of game.assemblies.list) {
    const c = asm.controller;
    if (asm.kind !== "plane" || c.dying || c.team === "enemy" || !c.landed || Math.abs(c.speed) > 0.5) continue;
    if (!deckZone(asm.pos[0], asm.pos[1], asm.pos[2]).onDeck) continue;
    if (!crew.some(m => Math.hypot(m.body.x - asm.pos[0], m.body.z - asm.pos[2]) < SERVICE_REACH)) continue;
    const hurt = c.hp < c.maxHp;
    c.hp = Math.min(c.maxHp, c.hp + c.maxHp * seconds / SERVICE_SECONDS); c.missileClock = 0; c.flareClock = 0;
    if (c.hp >= c.maxHp * DAMAGE.mendAt && (c.fire || c.wing)) c.mend(asm);
    if (hurt && asm === game.assemblies.helm && c.hp >= c.maxHp) game.say("The deck crew has repaired and rearmed your plane");
    serviced++;
  }
  return serviced;
}
