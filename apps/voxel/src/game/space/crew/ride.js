/**
 * The paid ride on the visiting ship (review289 idea 7). The astronaut ship that lands in the launch yard has a passenger seat (space/ship.js
 * PASSENGER_SEAT, a Vehicle Seat). The first right click on the seat names the fare, the second one within ASK_SECONDS pays it and sits you down:
 * the seat is the ordinary seat pin (`player.seat`, furniture/sit.js) that follows the ship, so there is no new way to hold a player.
 *
 * The ship stays the real ship the whole way (an Assembly with its own ShipController), so it is the thing you stand in, up close, at every height.
 * An autopilot only presses the ship's keys: climb to the top of the air, turn once round there to look at the world, and come down on the landing
 * assist (flight.js) over the same pad. Nothing else moves the ship and nothing pins the player but the seat, so:
 *   - any move key (or sneak) stands you up, at any time; before the ship has left the ground that also cancels the ride and gives the fare back;
 *   - walking out of the door is caught (Space.keepAboard puts you back on the deck);
 *   - a ride that does not get anywhere (the hull is blocked) or takes too long comes down at once on the landing assist, and the player is stood up;
 *   - if the player takes the console, the ship is theirs and the autopilot lets go (show.js).
 * While the ride runs, show.js stops the visit's clock; afterwards the ship stands on the pad again and waits a little for the player to step off.
 */
import {askFor, valueOf} from "../../shops/value.js";
import {COIN} from "../../shops/offers.js";
import {ITEM} from "../../items.js";
import {angleDiff} from "../flight.js";
import {standUp} from "../../furniture/sit.js";

/**
 * The ride's numbers. viewHeight: blocks over the pad where the sky is fully black (sky.js groundShare reaches 1 at 9000 over the ground, so the top of the
 * ride is the real "orbit view" of the home world). view: seconds at the top; spin: seconds the ship takes to turn once round (the turn key moves at 0.9
 * radians per second at most, flight.js CLIMB.turn, so 8 s is well within it). cans: fuel cans the climb burns, the fare's price base. ask: seconds the
 * named fare stands. liftoff: height (blocks) under which a player who stands up cancels the ride. returnPark: seconds a landed ship waits on the show
 * clock after a ride. stall: a climb that gains under stallGain blocks in stall seconds is blocked. limit: seconds after which a ride is cut short; a
 * normal ride takes about two minutes (a minute up, a quarter minute at the top, a minute down), so this only ever ends a ride that is stuck (hard reason: the player must not be carried forever by a stuck autopilot);
 * twice that the autopilot lets go whatever the ship is doing (the landing assist, flight.js, goes on by itself).
 */
export const RIDE = {viewHeight: 9000, view: 12, spin: 8, cans: 6, ask: 10, liftoff: 2, returnPark: 25, stall: 10, stallGain: 2, limit: 240};
/** How hard the turn key follows the heading error (key per radian): 1 at a 1.2 radian error. */
const TURN_GAIN = 0.8;
const NO_KEYS = {fwd: 0, turn: 0, climb: 0, boost: 0};

/**
 * Pure function. The fare in brass coins: the price of the fuel the ride burns, from the one price table (shops/value.js), as a shop would ask for it.
 *
 * @returns {number}
 * @example fare() // 12 (6 fuel cans at 1.5 coins, asked at 130 percent)
 */
export const fare = () => askFor(valueOf("fuel_can"), RIDE.cans);

/**
 * Pure function. The turn key (-1..1, left positive) that brings a heading to a target.
 *
 * @param {number} target - radians @param {number} yaw - radians
 * @example spinKey(0, 0) // 0
 * @example spinKey(Math.PI / 4, 0).toFixed(2) // "0.63"
 * @example spinKey(0.1, 2 * Math.PI) // 0.08 (the same heading a turn later: only the 0.1 left counts)
 * @example spinKey(-3, 0) // -1
 */
export const spinKey = (target, yaw) => Math.max(-1, Math.min(1, angleDiff(target, yaw) * TURN_GAIN));

/**
 * Pure function. One step of the autopilot: what keys to hold, whether the landing assist is on, and the next state.
 *   climb: straight up (heading held) until the ship is RIDE.viewHeight over the ground; view: hover, turning once round in RIDE.spin seconds, for
 *   RIDE.view seconds; descend: the landing assist, heading held, until the ship stands on the ground; done.
 *
 * @param {{phase: string, t: number, heading: number}} s - the state: phase, seconds in it, the heading to keep (radians)
 * @param {{height: number, yaw: number, landed: boolean}} o - what the ship says: blocks over the ground, heading (radians), standing on the ground
 * @param {number} dt - seconds
 * @returns {{phase: string, t: number, heading: number, keys: {fwd: number, turn: number, climb: number, boost: number}, descend: boolean}}
 * @example autopilot({phase: "climb", t: 0, heading: 0}, {height: 0, yaw: 0, landed: true}, 0.1).keys.climb // 1
 * @example autopilot({phase: "climb", t: 5, heading: 0}, {height: 9001, yaw: 0, landed: false}, 0.1).phase // "view"
 * @example autopilot({phase: "view", t: 2, heading: 0}, {height: 9000, yaw: 0, landed: false}, 0.1).keys.turn > 0 // true (turning round)
 * @example autopilot({phase: "view", t: 11.95, heading: 0}, {height: 9000, yaw: 6.28, landed: false}, 0.1).phase // "descend"
 * @example autopilot({phase: "descend", t: 9, heading: 0}, {height: 0, yaw: 0, landed: true}, 0.1).phase // "done"
 */
export function autopilot(s, o, dt) {
  const t = s.t + dt, hold = {...NO_KEYS, turn: spinKey(s.heading, o.yaw)};
  switch (s.phase) {
    case "climb": return o.height >= RIDE.viewHeight ? {...s, phase: "view", t: 0, keys: hold, descend: false} : {...s, t, keys: {...hold, climb: 1}, descend: false};
    case "view": {
      if (t >= RIDE.view) return {...s, phase: "descend", t: 0, keys: hold, descend: true};
      const turned = Math.min(1, t / RIDE.spin) * 2 * Math.PI;
      return {...s, t, keys: {...NO_KEYS, turn: spinKey(s.heading + turned, o.yaw)}, descend: false};
    }
    case "descend": return o.landed ? {...s, phase: "done", t, keys: NO_KEYS, descend: false} : {...s, t, keys: hold, descend: true};
    default: throw new Error(`ride: no phase "${s.phase}"`);
  }
}

/**
 * Query. Whether the player may be offered a ride now, and if not, why not (a plain line).
 *
 * @param {{asm: object|null, state: {phase: string}}} show - the show ship
 * @param {{dead: boolean}} player
 * @returns {string} "" when a ride may start
 * @example canRide({asm: null, state: {phase: "park"}}, {dead: false}) // "The shuttle has not landed yet"
 * @example canRide({asm: {}, state: {phase: "ascent"}}, {dead: false}) // "The shuttle is leaving"
 * @example canRide({asm: {}, state: {phase: "park"}}, {dead: false}) // ""
 */
export function canRide(show, player) {
  if (player.dead) return "You are in no state to fly";
  if (!show.asm) return "The shuttle has not landed yet";
  const phase = show.state.phase;
  return phase === "park" || phase === "ignite" ? "" : "The shuttle is leaving";
}

/**
 * Command. The seat of the visiting ship was used (assembly/interact.js calls it through `asm.onSeat`): the first use names the fare, the second one
 * pays it and starts the ride. Returns whether the player sits down now.
 *
 * @param {object} show - the ShowShip (g, asm, state, clock, fareUntil, ride)
 * @returns {boolean}
 */
export function useSeat(show) {
  const g = show.g, why = canRide(show, g.player), price = fare(), have = g.inventory.count(COIN);
  if (why) { g.say(why); return false; }
  if (show.ride) return true; // already on the ride (a second click on the seat while seated cannot happen, but a stood-up rider may sit again)
  if (show.clock > show.fareUntil) {
    show.fareUntil = show.clock + RIDE.ask;
    g.say(`Fare: ${price} brass coins, up to the top of the sky and back. Right click the seat again to pay`);
    return false;
  }
  if (have < price) { g.say(`The fare is ${price} brass coins. You have ${have}`); return false; }
  g.inventory.remove(COIN, price);
  show.fareUntil = -Infinity; // the next ride is named and paid again
  show.ride = new Ride(g, show, price);
  g.say("Seat belt on. The shuttle is lifting off");
  return true;
}

export class Ride {
  /**
   * @param {object} game @param {object} show - the ShowShip: `asm` is the ship that flies, `pad` the place it came from
   * @param {number} paid - brass coins paid (given back when the ride is cancelled on the ground)
   */
  constructor(game, show, paid) {
    this.g = game; this.asm = show.asm; this.pad = show.pad; this.paid = paid;
    this.auto = {phase: "climb", t: 0, heading: this.asm.controller.yaw};
    this.clock = 0; this.mark = {t: 0, height: 0}; this.startY = this.asm.pos[1];
  }

  /** Query. Height of the ship over the pad it left from (blocks): the pad is levelled, the ground under it is not, so the ground is no yardstick for the first blocks. */
  height() { return this.asm.pos[1] - this.startY; }

  /** Query. Where a save should put the player: standing on the pad the ride left from (the ship is not saved while it is the yard's visitor). */
  groundPose() { return {x: this.pad.x, y: this.pad.y + 2, z: this.pad.z}; }

  /**
   * Command. One step: watches for the ways a ride ends early, then presses the ship's keys.
   *
   * @param {number} dt - seconds
   * @returns {boolean} true while the ride goes on; false when it is over (the show then takes the ship back)
   */
  update(dt) {
    const g = this.g, p = g.player, asm = this.asm, c = asm.controller, height = this.height();
    if (asm.dead) return false;
    this.clock += dt;
    if (this.auto.phase === "climb" && height < RIDE.liftoff && !p.seat) return this.cancel();
    if (!p.seat) g.space.keepAboard(asm);
    if (this.auto.phase === "climb") this.watchClimb(height);
    if (this.clock > RIDE.limit) this.abort("The ride is taking too long. The pilot brings the ship down");
    if (this.clock > 2 * RIDE.limit) { c.descending = true; return this.finish(); } // see RIDE.limit
    this.auto = autopilot(this.auto, {height, yaw: c.yaw, landed: c.landed}, dt);
    c.keys = this.auto.keys;
    if (this.auto.descend) c.descending = true; // the landing assist (flight.js landingKey)
    return this.auto.phase === "done" ? this.finish() : true;
  }

  /** Command. A climb that gains almost nothing for RIDE.stall seconds (the hull is blocked, or the engines do not lift) is cut short. @param {number} height */
  watchClimb(height) {
    if (height - this.mark.height >= RIDE.stallGain) { this.mark = {t: this.clock, height}; return; }
    if (this.clock - this.mark.t > RIDE.stall) this.abort("The shuttle cannot climb here. The pilot sets down again");
  }

  /** Command. Ends the climb or the view: the ship comes down at once on the landing assist. @param {string} line - said to the player */
  abort(line) {
    if (this.auto.phase === "descend") return;
    this.g.say(line);
    this.auto = {...this.auto, phase: "descend", t: 0};
  }

  /** Command. The player stood up before the ship left the ground: the fare goes back and the ride never was. @returns {false} */
  cancel() {
    const g = this.g, b = g.player.body, left = g.inventory.add(ITEM[COIN], this.paid);
    this.asm.controller.keys = {...NO_KEYS};
    if (left) g.drops.spawn({id: ITEM[COIN], n: left}, [b.x, b.y + 1, b.z]); // a full pack: the coins drop at your feet, not into nothing
    g.say(`You left the seat. ${this.paid} brass coins back`);
    return false;
  }

  /** Command. The autopilot lets go: the player is set down (stood up) and, once the ship stands on the ground, its landing assist is off. @returns {false} */
  finish() {
    const g = this.g, p = g.player, c = this.asm.controller;
    c.keys = {...NO_KEYS};
    if (c.landed) c.descending = false;
    if (p.seat) { standUp(p); g.say("Back on the pad. Mind the step"); }
    return false;
  }

  /** Command. The autopilot lets go of the ship (the player took the console, or the world is going away). */
  end() { const c = this.asm.controller; if (!this.asm.dead) { c.keys = {...NO_KEYS}; } if (this.g.player.seat?.asm === this.asm) standUp(this.g.player); }
}
