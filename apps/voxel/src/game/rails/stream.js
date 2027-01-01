/**
 * Look-ahead streaming for rides (R272: "the world gen doesn't always keep up ... but we know where we're gonna go").
 * The route of a cart is known, so the world is told the route ahead each frame (World.setAhead): it generates, loads and keeps the land along it before
 * the cart gets there, ahead of the ring round the eye. If the cart would still outrun the loading, it is slowed, and a cart held in a station waits
 * there, rather than showing void: the route cannot be skipped, and a rider hanging in front of nothing is the failure this exists to prevent.
 */
import {PHYS} from "./cart.js";
import {ROUTE_STEP, brakingSpeed} from "../world/lookahead.js";

/** Seconds of ride (at the cart's current speed) whose land is asked for ahead of a moving cart, before every other job of the world (World.setAhead, tier 0). Not approved by owner: 8 s is 400 blocks at the top speed of 52. */
export const AHEAD_SECONDS = 8;

/**
 * Command (tells the world its route ahead). Streams the land along a cart's route and returns the most speed the loaded land allows.
 *
 * The look-ahead is worked out by the world from the speed and the measured job times (World.lookAheadFor); it is never less than the cart's braking
 * distance, so a cap can always be kept. Until the world has measured a job of every kind only the cart's own place is asked for, and the cap holds
 * the cart until it is loaded. A cart waiting in a station (boarding) is held until the whole look-ahead for its top speed is loaded: the ride is prepared while the
 * rider boards, and it leaves only when the land it will cover first is there.
 *
 * @param {import("../world.js").World} world
 * @param {import("./cart.js").Cart} cart
 * @param {import("./net.js").RailNet} net
 * @param {-1|0|1} wish - junction choice
 * @param {boolean} [slow] - the setting "Slow rides while the world loads" (settings.slowRides): true, a moving cart is braked toward the land that is loaded; false (the setting's default), a moving cart is never held back: the land ahead is loaded for AHEAD_SECONDS of ride at least and the cart keeps its physical speed. A cart waiting in the station it was boarded in is held until the first stretch is there either way (it has not started yet).
 * @param {boolean} [boarding] - true (the default) while the cart has not left the station the rider boarded in; false at a stop later in the ride (rails/runtime.js `r.left`): with `slow` false only the boarding station holds for land, a stop later leaves after its dwell
 * @returns {number | undefined} the cap for `intent.cap` (Cart.step), or undefined when the whole route ahead is loaded (or `slow` is false and the cart is moving)
 */
export function streamAhead(world, cart, net, wish, slow = true, boarding = true) {
  const waiting = !!cart.station, speed = waiting ? cartTopSpeed(cart) : Math.abs(cart.v), stop = speed * speed / (2 * PHYS.brake);
  const estimate = world.lookAheadFor(speed, PHYS.gravity); // the speed can grow by gravity on a drop while the land loads; a cart waiting in a station is looked ahead for as if at its top speed
  const seconds = waiting ? 0 : speed * AHEAD_SECONDS; // a moving cart: the land of its next AHEAD_SECONDS is asked for with priority, whatever the workers' measured times say
  const points = cart.routeAhead(net, wish, Math.max(estimate?.blocks ?? 0, stop, seconds), ROUTE_STEP);
  world.setAhead(points);
  if (!slow && !(waiting && boarding)) return undefined; // a stop in the middle of a ride (the grotto, the forge hall of the hell coaster) leaves after its dwell: the land of the stretch after it loads while the cart comes (the route is known), it is not held for
  const unready = world.routeReadyUntil(points);
  if (waiting) {
    const gate = corridorGate(world, cart, speed);
    const routeLate = Number.isFinite(unready) && !(!slow && gate); // setting off and a corridor: the corridor gate alone decides; the first stretch not drawn yet does not hold the cart (it held a rider in the Emberdeep hall for minutes, the stretch never showed)
    return routeLate || gate && !gate.safe ? 0 : undefined; // boarding: the cart leaves once the route it could cover while the land loads is there, and the whole corridor will be loaded before it could get to the end
  }
  return Number.isFinite(unready) ? brakingSpeed(unready, PHYS.brake) : undefined;
}

/** Blocks of track the walk of railAhead may cross: only a guard against a ring of zero-length tracks (every real piece is far longer), so the walk always ends. */
const RAIL_WALK_GUARD = 10000;

/**
 * Query. Blocks of loaded track ahead of the cart, following the way it goes (`wish` at junctions), counted up to `reach`: the walk stops at `reach` (returned as it is, or more) or at the
 * end of the loaded rails (a dead end, or a piece not loaded yet).
 *
 * @param {import("./cart.js").Cart} cart @param {import("./net.js").RailNet} net @param {-1|0|1} wish @param {number} reach
 * @returns {number} blocks, at most one track past `reach`
 */
export function railAhead(cart, net, wish, reach) {
  let tr = cart.track, end = cart.v < 0 ? 0 : 1, d = end === 1 ? tr.length - cart.s : cart.s;
  for (let k = 0; d < reach && k < RAIL_WALK_GUARD; k++) {
    const next = net.exits(tr, end, wish);
    if (!next) return d;
    tr = next.track; end = 1 - next.end; d += tr.length;
  }
  return d;
}

/** Query. The most speed a cart can have on its track (the cap Cart.substep applies). */
const cartTopSpeed = cart => cart.track.flags.maxSpeed ?? (cart.track.flags.coaster ? PHYS.maxSpline : PHYS.maxCell);

/** Command. A cart is off the route (the ride ended): the world streams round the eye alone again. */
export const stopStreaming = world => world.setAhead([]);

/**
 * Query. The state of the corridor of the route a waiting cart is about to ride (World.setCorridor), or null when no corridor is set: how much of it is loaded and whether the cart may leave (the whole of it will
 * be loaded before the cart could reach the end of the route, World.corridorStatus).
 *
 * @param {import("../world.js").World} world @param {import("./cart.js").Cart} cart @param {number} speed - the cart's top speed
 * @returns {ReturnType<import("../world.js").World["corridorStatus"]>}
 */
export function corridorGate(world, cart, speed) {
  const c = world.corridor;
  if (!c) return null;
  const [x, y, z] = cart.frame.p;
  return world.corridorStatus(speed, Math.max(0, c.length - world.corridorAlong(x, y, z)));
}
