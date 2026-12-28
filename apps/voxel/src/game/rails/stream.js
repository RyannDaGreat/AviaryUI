/**
 * Look-ahead streaming for rides (R272: "the world gen doesn't always keep up ... but we know where we're gonna go").
 * The route of a cart is known, so the world is told the route ahead each frame (World.setAhead): it generates, loads and keeps the land along it before
 * the cart gets there, ahead of the ring round the eye. If the cart would still outrun the loading, it is slowed, and a cart held in a station waits
 * there, rather than showing void: the route cannot be skipped, and a rider hanging in front of nothing is the failure this exists to prevent.
 */
import {PHYS} from "./cart.js";
import {ROUTE_STEP, brakingSpeed} from "../world/lookahead.js";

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
 * @returns {number | undefined} the cap for `intent.cap` (Cart.step), or undefined when the whole route ahead is loaded
 */
export function streamAhead(world, cart, net, wish) {
  const waiting = !!cart.station, speed = waiting ? cartTopSpeed(cart) : Math.abs(cart.v), stop = speed * speed / (2 * PHYS.brake);
  const estimate = world.lookAheadFor(speed, PHYS.gravity); // the speed can grow by gravity on a drop while the land loads; a cart waiting in a station is looked ahead for as if at its top speed
  const points = cart.routeAhead(net, wish, Math.max(estimate?.blocks ?? 0, stop), ROUTE_STEP);
  world.setAhead(points);
  const unready = world.routeReadyUntil(points);
  if (waiting) {
    const gate = corridorGate(world, cart, speed);
    return Number.isFinite(unready) || gate && !gate.safe ? 0 : undefined; // boarding: the cart leaves once the route it could cover while the land loads is there, and the whole corridor will be loaded before it could get to the end
  }
  return Number.isFinite(unready) ? brakingSpeed(unready, PHYS.brake) : undefined;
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
