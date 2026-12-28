/**
 * Mover: anything solid that moves and can carry bodies (players, creatures, drops). The physics asks every mover for its collision
 * boxes (world axis-aligned boxes, `world.moverBoxes`) and, around each body move, carries the bodies that ride on it (`carry`) and finds out what
 * a body stands on (`track`). Assemblies and tether chains are movers; a lift, a cart or a drawbridge would be one too.
 *
 * A body that stands on a mover gets `body.ride = {mover, handle, world: [x, y, z], frame, until}`. `handle` is where the body is in the
 * mover's own frame (for an assembly its local position), so a moving mover puts the body back at the same spot of itself each frame.
 * A mover may also define `moveRider(world, body, dx, dy, dz, opts, core)` (see Assembly): the body then moves in the mover's own frame, so a turning deck collides exactly.
 * `mover.yawDelta` is the turn about the vertical axis in the last step; Assemblies.update adds it to the player's view yaw in the same tick, before the player moves.
 */

/** Seconds a body keeps riding after its feet leave the surface (a jump on a moving deck must not leave the deck behind). */
export const RIDE_GRACE = 0.8;
/** How far below the feet a surface may be to count as standing on it, and how far above (boxes the body just stepped onto). */
export const SUPPORT_BELOW = 0.08, SUPPORT_ABOVE = 0.02;
/** A body that moved this far (blocks) since it was last tracked was moved by something else (teleport): it stops riding. */
const MOVED_BY_OTHER = 1e-4;

export class Mover {
  constructor() {
    /** Counts steps; a body syncs at most once per frame. */
    this.frame = 0;
    /** Seconds this mover has been simulated. */
    this.time = 0;
    this.dead = false;
    /** Turn about the vertical axis in the last step, radians. */
    this.yawDelta = 0;
  }

  /** Query. Pushes the mover's collision boxes [x0, y0, z0, x1, y1, z1] (world, axis aligned) that overlap the region lo..hi. */
  boxes(lo, hi, out) { void lo; void hi; void out; throw new Error("Mover.boxes is not implemented"); }

  /** Query. Handle (the body's place in the mover's own frame) for a world position, or null when no part of the mover can carry a body there. */
  attach(pos) { void pos; throw new Error("Mover.attach is not implemented"); }

  /** Query. World position of a handle now, or null when the part it marks is gone (a snapped chain): the rider then stops riding where it is. */
  resolve(handle) { void handle; throw new Error("Mover.resolve is not implemented"); }

  /** Query. Velocity [vx, vy, vz] (blocks per second) of the point a handle marks. */
  velocityAt(handle) { void handle; return [0, 0, 0]; }

  /** Query. Whether a body stands on one of the mover's boxes (feet on a top face, within a hair). */
  supports(body) {
    const h = body.w / 2, found = [];
    this.boxes([body.x - h, body.y - SUPPORT_BELOW, body.z - h], [body.x + h, body.y + SUPPORT_ABOVE, body.z + h], found);
    return found.some(b => b[4] > body.y - SUPPORT_BELOW && b[1] < body.y && b[4] <= body.y + SUPPORT_ABOVE);
  }
}

/**
 * Command. Puts a riding body back at its spot on its mover (call before the body moves). Does nothing when it was already synced this frame.
 * A body whose mover is gone (removed, or the part it stood on broke) stops riding and stays exactly where it is.
 *
 * @param {object} body
 */
export function carryBody(body) {
  const r = body.ride;
  if (!r) return;
  const m = r.mover;
  if (m.dead) { body.ride = null; return; }
  if (Math.abs(body.x - r.world[0]) + Math.abs(body.y - r.world[1]) + Math.abs(body.z - r.world[2]) > MOVED_BY_OTHER) { body.ride = null; return; }
  if (r.frame === m.frame) return;
  const to = m.resolve(r.handle);
  if (!to) { body.ride = null; return; } // what it stood on is gone: it keeps its place and speed (never a jump to some stale or default spot)
  body.x = to[0]; body.y = to[1]; body.z = to[2];
  r.world = [body.x, body.y, body.z]; r.frame = m.frame;
}

/**
 * Command. After a body moved: finds what it stands on and updates `body.ride`. When it leaves its mover for good, it keeps the mover's velocity.
 *
 * @param {object} body - {x, y, z, w, h, vx, vy, vz, onGround}
 * @param {Iterable<Mover>} movers
 */
export function trackBody(body, movers) {
  let ride = body.ride;
  if (body.onGround) {
    const m = ride && !ride.mover.dead && ride.mover.supports(body) ? ride.mover : findSupport(body, movers);
    if (m) { setRide(body, m); return; }
  } else if (ride && !ride.mover.dead && ride.mover.time <= ride.until) { setRide(body, ride.mover, ride.until); return; }
  if (ride) release(body);
}

/** Query. The first mover that a body stands on, or undefined. */
function findSupport(body, movers) {
  for (const m of movers) if (!m.dead && m.supports(body)) return m;
  return undefined;
}

/** Command. Records that a body rides a mover right now (keeps the leave time while airborne). */
function setRide(body, mover, until = mover.time + RIDE_GRACE) {
  const pos = [body.x, body.y, body.z], handle = mover.attach(pos);
  body.ride = handle ? {mover, handle, world: pos, frame: mover.frame, until} : null; // no handle: no part of the mover is near enough to carry the body
}

/** Command. A body stops riding: the speed of the mover under it becomes the body's own, as it would in the air. */
function release(body) {
  const r = body.ride;
  body.ride = null;
  if (r.mover.dead) return;
  const v = r.mover.velocityAt(r.handle);
  body.vx += v[0]; body.vy += v[1]; body.vz += v[2];
}
