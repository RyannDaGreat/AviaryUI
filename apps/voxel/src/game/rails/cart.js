/**
 * Cart: the ride physics. A cart is a point with a distance `s` along a Track and a signed speed `v` (positive toward the track's
 * end 1). It has no collision with the world, so it cannot fall through track at any speed: it only moves along the curve, and every
 * step it covers at most MAX_MOVE blocks, carrying what is left over into the next track.
 * Forces (see agents/.scratchpad/voxel2/rails/research.md, section 6): gravity along the slope, rolling friction, air drag, chain
 * lifts, boosters, brakes, stations, a speed limit on tight cell curves, and a G readout from the curve for coasters.
 * No THREE and no world: the network is passed in.
 */

export const PHYS = {
  /** Gravity along the track, blocks per second squared. */
  gravity: 20,
  /** Rolling friction (blocks per second squared, opposes motion) and air drag (share of speed lost per second). */
  friction: 0.35, drag: 0.012,
  /** Top speed on cell rails and on coaster tracks (blocks per second). */
  maxCell: 30, maxSpline: 52,
  /** Booster: speed added in its arrow direction when the cart enters the piece (Terraria: 15 tiles per second). */
  boost: 12,
  /** Chain lift: pull speed and the most speed it can add per second. */
  chainSpeed: 3.2, chainPull: 40,
  /** Brake zone: crawl speed and deceleration. */
  crawl: 2.5, brake: 14,
  /** Station: braking to a stop, dwell time (seconds) and the speed a cart is pushed out with. */
  stationBrake: 9, dwell: 4, dispatch: 3.5,
  /** A cell curve scrubs speed at this rate when the cart is over the limit, and leaves the track above limit times this. */
  scrub: 30, derailFactor: 1.6,
  /** Hitting the end of a line: below this speed the cart bounces back at BOUNCE of its speed (a bumper), above it the cart leaves the track. */
  bumpLimit: 14, bounce: 0.7,
  /** Buffer stop: a cart rolling toward a dead end is held to a speed it can stop from (deceleration, blocks per second squared) and arrives at this speed at the buffer. Cell rails only; coasters have their own brake runs. */
  bufferBrake: 16, bufferSpeed: 3,
  /** The look-ahead for a dead end reaches the braking distance of the cart's speed plus this many blocks. */
  bufferMargin: 8,
  /** Lateral G above which a coaster scrubs speed (a badly banked curve is slow, not broken). */
  lateralLimit: 4,
  /** Most blocks moved in one sub-step, and the longest sub-step (seconds). */
  maxMove: 0.3, maxStep: 1 / 120,
  /** Below this speed with less force than friction, the cart is at rest. */
  rest: 0.02,
  /**
   * Rope haulage (a rope-hauled slope, rails/pieces.js `track_haul_*`): a cart going up, or at rest, is pulled up at `ropeSpeed`; a cart going down is held to `lowerSpeed`
   * (the rope pays out under a brake). `ropePull` is the most the rope adds in a second (above the 14 of a 45 degree slope's gravity, so it holds the speed on the slope).
   * A real mine incline moves at a walking to a jogging pace (about 2 to 5 m/s), not at the speed a free cart gains on the same slope.
   */
  ropeSpeed: 5, lowerSpeed: 6, ropePull: 40, ropeBrake: 30,
  /** The rider pushes a cell cart (acceleration, and the speed above which pushing does nothing) or drags a hand brake (deceleration). Coasters are not driven. */
  push: 7, pushLimit: 10, handBrake: 16,
  /** Cart tub size (blocks, matches the mesh in cartmesh.js). Carts closer than the length along a track touch (traffic.js). */
  cartLength: 1.4, cartWidth: 1.0,
  /** Share of the closing speed that bounces back when two carts meet (iron tubs: a dull clunk, not a rebound), and the reach of a coupler (blocks between the centres of two coupled carts, a tub plus a chain). */
  cartBounce: 0.5, couplerReach: 2.0,
  /** Two carts only meet when they run along the same line: the cosine of the largest angle between them (crossing tracks pass through each other). */
  crossAlign: 0.5,
};

let nextId = 1;

export class Cart {
  /**
   * @param {object} o
   * @param {import("./track.js").Track} o.track
   * @param {number} o.s - distance along the track
   * @param {number} [o.v] - speed, signed
   * @param {string} [o.id]
   */
  constructor({track, s, v = 0, id}) {
    this.id = id ?? `cart${nextId++}`;
    this.track = track; this.s = s; this.v = v;
    this.rider = false;
    /** Track whose booster has already pushed this cart (a booster works once per piece). */
    this.boostedOn = null;
    /** Station state: {track, hold} while stopped, `skip` the track whose station was just left. */
    this.station = null; this.skip = null;
    this.events = [];
    this.derailed = false;
    /** Blocks to the dead end ahead at the start of the step, and blocks run since (see deadEndDistance, bufferLimit). */
    this.endAhead = Infinity; this.ran = 0;
    this.gForce = {vertical: 1, lateral: 0};
    /** Blocks the cart is lifted above its track: a mine cage's cab carries it (rails/cage.js). */
    this.lift = 0;
    /** Way (+1 / -1) the cart was going when the land ahead slowed it (streamLimit): while set, a cart that falls below the crawl speed is driven (like a chain lift); cleared at a station. */
    this.streamHeld = 0;
    this.frame = {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]};
    this.refresh();
  }

  /** Command. Updates `frame` (position, tangent, up) from the track and `s`. */
  refresh() { this.track.sample(this.s, this.frame); this.frame.p[1] += this.lift; }

  /** Query. Unit direction of travel in the world (the tangent turned to the sign of the speed). */
  heading() { const t = this.frame.t, d = this.v < 0 ? -1 : 1; return [t[0] * d, t[1] * d, t[2] * d]; }

  /**
   * Command. Advances the cart by `dt` seconds. Returns the events of this step: {type: "enter"|"boost"|"detect"|"bump"|"derail"|
   * "stop"|"go"|"scrub"|"chain"|"junction", ...}.
   *
   * @param {number} dt
   * @param {import("./net.js").RailNet} net
   * @param {{wish?: -1|0|1, go?: boolean, push?: number, brake?: boolean}} [intent] - wish: junction choice; go: dispatch a held cart now; push: +1 toward end 1 of the track, -1 toward end 0; brake: hand brake
   * @returns {object[]}
   */
  step(dt, net, intent = {}) {
    this.events = [];
    let left = dt;
    this.endAhead = this.deadEndDistance(net, intent.wish ?? 0); this.ran = 0;
    while (left > 1e-9 && !this.derailed) {
      const h = Math.min(left, PHYS.maxStep, PHYS.maxMove / Math.max(Math.abs(this.v), 1));
      this.substep(h, net, intent);
      left -= h;
    }
    this.refresh();
    return this.events;
  }

  /** Command. One short step. */
  substep(h, net, intent) {
    const tr = this.track, f = tr.sample(this.s, this.frame), z = tr.zoneAt(this.s);
    if (this.skip && z !== this.skip) this.skip = null; // left the station that dispatched it
    if (this.station && this.holdStation(h, intent)) return;
    let v = this.v + -PHYS.gravity * f.t[1] * h;
    // friction opposes the motion; a cart at rest stays at rest when gravity cannot beat it
    const fr = PHYS.friction * h;
    v = Math.abs(v) <= fr ? 0 : v - Math.sign(v) * fr;
    v *= 1 - PHYS.drag * h;
    if (!tr.flags.coaster) { // the rider's hands: push toward an end of the track (sign), or the hand brake
      if (intent.push && Math.abs(v) < PHYS.pushLimit) v += intent.push * PHYS.push * h;
      if (intent.brake) v = Math.abs(v) <= PHYS.handBrake * h ? 0 : v - Math.sign(v) * PHYS.handBrake * h;
    }
    if (z) v = this.zoneForce(v, z, h, tr);
    const limit = tr.flags.limit;
    if (limit !== undefined && Math.abs(v) > limit) {
      if (tr.flags.derail && Math.abs(v) > limit * PHYS.derailFactor) { this.v = v; this.derail("speed"); return; }
      v -= Math.sign(v) * Math.min(PHYS.scrub * h, Math.abs(v) - limit);
      this.event("scrub");
    }
    if (tr.flags.coaster) {
      const g = tr.forces(this.s, v, PHYS.gravity); this.gForce = g;
      if (Math.abs(g.lateral) > PHYS.lateralLimit) { v -= Math.sign(v) * PHYS.scrub * 0.1 * h; this.event("scrub"); }
    }
    v = this.bufferLimit(v, h);
    v = this.streamLimit(v, h, intent);
    const cap = tr.flags.maxSpeed ?? (tr.flags.coaster ? PHYS.maxSpline : PHYS.maxCell);
    this.v = Math.max(-cap, Math.min(cap, v));
    this.s += this.v * h; this.ran += Math.abs(this.v) * h;
    if (this.station) return;
    if (this.s > tr.length) this.cross(1, this.s - tr.length, net, intent);
    else if (this.s < 0) this.cross(0, -this.s, net, intent);
  }

  /**
   * Query. Blocks of track between the cart and the dead end it is rolling toward, following the track the way it would go (`wish` at
   * junctions), or Infinity when there is none within the braking reach, a station comes first, or the cart is on a coaster.
   *
   * @param {import("./net.js").RailNet} net
   * @param {-1|0|1} wish
   */
  deadEndDistance(net, wish) {
    let tr = this.track;
    if (tr.flags.coaster || Math.abs(this.v) <= PHYS.bufferSpeed) return Infinity;
    const reach = this.v * this.v / (2 * PHYS.bufferBrake) + PHYS.bufferMargin;
    let end = this.v < 0 ? 0 : 1, d = end === 1 ? tr.length - this.s : this.s;
    for (let guard = 0; d <= reach && guard < 4 * reach; guard++) {
      const next = net.exits(tr, end, wish);
      if (!next) return d;
      tr = next.track; end = 1 - next.end; d += tr.length;
      if (tr.flags.coaster || tr.zones.some(z => z.kind === "station")) return Infinity; // it stops there anyway
    }
    return Infinity;
  }

  /**
   * Pure-ish step (reads this.endAhead and this.ran). The speed a buffer stop allows: the fastest speed that still stops in the blocks that
   * are left before the dead end at PHYS.bufferBrake, plus the arrival speed. A faster cart is braked toward it, at up to twice the rate.
   *
   * @param {number} v - speed now (signed)
   * @param {number} h - seconds
   * @returns {number} speed after the buffer's brake
   */
  bufferLimit(v, h) {
    if (!Number.isFinite(this.endAhead) || Math.abs(v) <= PHYS.bufferSpeed) return v;
    const allowed = Math.sqrt(2 * PHYS.bufferBrake * Math.max(0, this.endAhead - this.ran)) + PHYS.bufferSpeed;
    if (Math.abs(v) <= allowed) return v;
    this.event("scrub");
    return Math.sign(v) * Math.max(allowed, Math.abs(v) - 2 * PHYS.bufferBrake * h);
  }

  /**
   * Pure-ish step (reads `intent.cap`). The speed the loading of the land ahead allows (rails/stream.js): a cart faster than `intent.cap` is braked
   * toward it, at up to twice PHYS.brake (the rate the cap was worked out for), so it stops before the land that is not loaded yet instead of reaching it.
   *
   * @param {number} v - speed after this step's forces (signed)
   * @param {number} h - seconds
   * @param {{cap?: number}} intent - cap: the most speed the loaded land allows; absent when all of the route ahead is loaded
   * @returns {number} speed after the stream brake
   */
  streamLimit(v, h, intent) {
    const cap = intent.cap, land = cap === undefined || cap >= PHYS.dispatch; // the land ahead is there (enough for a crawl)
    if (this.streamHeld && land && Math.abs(v) < PHYS.dispatch) return this.streamHeld * Math.min(PHYS.dispatch, Math.abs(v) + PHYS.chainPull * h); // a cart the land stopped or slowed would stall on the next rise (the brake took the speed the hill needed) and never move again: it is driven at the crawl, like a chain lift, until it has speed of its own
    if (cap === undefined || Math.abs(v) <= cap) return v;
    this.streamHeld = this.track.flags.coaster ? 1 : Math.sign(v) || 1; // a coaster only goes on (a cart that rolled back on a rise is driven on, not back)
    return Math.sign(v) * Math.max(cap, Math.abs(this.v) - 2 * PHYS.brake * h); // from the speed the step began with: gravity on a drop has already pushed `v` up, and the brake must still take PHYS.brake off, as the cap assumes
  }

  /**
   * Query. Points of the route the cart will follow, from where it is: positions every `step` blocks for `length` blocks, through the tracks that
   * follow (`wish` at junctions), ending early at a dead end. The direction is the cart's travel, or a held cart's dispatch direction.
   *
   * @param {import("./net.js").RailNet} net
   * @param {-1|0|1} wish
   * @param {number} length - blocks of route to cover
   * @param {number} step - blocks between points
   * @returns {Array<{x: number, y: number, z: number, along: number}>} world position (blocks) and blocks of route from the cart
   */
  routeAhead(net, wish, length, step) {
    let tr = this.track, s = this.s, dir = this.v !== 0 ? Math.sign(this.v) : this.station ? (this.station.zone.dir ?? this.station.dir ?? 1) : 1;
    const out = [], f = {p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], k: [0, 0, 0]};
    for (let along = 0; along <= length; along += step) {
      tr.sample(s, f);
      out.push({x: f.p[0], y: f.p[1] + this.lift, z: f.p[2], along});
      s += dir * step;
      if (s <= tr.length && s >= 0) continue;
      const end = s > tr.length ? 1 : 0, over = end === 1 ? s - tr.length : -s, next = net.exits(tr, end, wish);
      if (!next) break;
      tr = next.track; s = next.end === 0 ? over : tr.length - over; dir = next.end === 0 ? 1 : -1;
    }
    return out;
  }

  /** Command. Zone forces on the speed; stations start their stop here. Returns the new speed. */
  zoneForce(v, z, h, tr) {
    if (z.kind === "chain" && v < (z.speed ?? PHYS.chainSpeed) * 1.001) {
      this.event("chain");
      return Math.min(z.speed ?? PHYS.chainSpeed, v + PHYS.chainPull * h);
    }
    if (z.kind === "haul") {
      const along = this.v * z.sign; // the speed the step began with: gravity has already pushed `v` down the slope in a cart at rest, which the rope must still lift
      if (along > -PHYS.rest) { this.event("chain"); return v + Math.max(-PHYS.ropePull * h, Math.min(PHYS.ropePull * h, z.sign * PHYS.ropeSpeed - v)); } // up, or standing: the rope pulls to its speed (it also eases a cart that ran in faster)
      return Math.abs(v) > PHYS.lowerSpeed ? v + z.sign * Math.min(PHYS.ropeBrake * h, Math.abs(v) - PHYS.lowerSpeed) : v; // down: lowered at a held speed
    }
    if (z.kind === "boost" && z.accel) return v + z.sign * z.accel * h;
    if (z.kind === "brake" && tr.flags.coaster && v < (z.speed ?? PHYS.crawl)) { this.event("chain"); return Math.min(z.speed ?? PHYS.crawl, v + PHYS.chainPull * h); } // a coaster's brake run holds a cart at its crawl speed from below too (drive tyres): a cart that was braked early and meets a rise before the end station would otherwise stall in the brake run and roll back (cell rails: a brake piece only slows)
    if (z.kind === "brake" && Math.abs(v) > (z.speed ?? PHYS.crawl)) {
      const pull = tr.flags.coaster ? Math.max(0, -PHYS.gravity * this.frame.t[1] * Math.sign(v)) : 0; // a coaster's brakes also take the slope's pull (a sky coaster's run-out can fall steeply: a brake that only matched flat track let carts reach the end station too fast and leave the rails)
      return z.hard ? Math.sign(v) * (z.speed ?? PHYS.crawl) : v - Math.sign(v) * Math.min((PHYS.brake + pull) * h, Math.abs(v) - (z.speed ?? PHYS.crawl));
    }
    if (z.kind === "station" && this.skip !== z) {
      const stop = z.stop ?? (z.from + z.to) / 2, ahead = (stop - this.s) * Math.sign(v || 1);
      if (ahead < 0.02 && Math.abs(v) < 1.5) { this.station = {zone: z, track: tr, hold: z.dwell ?? PHYS.dwell, dir: z.cage ? -Math.sign(v || 1) : Math.sign(v || 1)}; this.s = stop; this.event("stop"); return 0; } // a cage sends the cart back out the way it came
      const allowed = ahead > 0 ? Math.sqrt(2 * PHYS.stationBrake * ahead) + 0.4 : 1.2;
      if (Math.abs(v) > allowed) return Math.sign(v) * (z.hard ? allowed : Math.max(allowed, Math.abs(v) - PHYS.stationBrake * 2 * h));
    }
    return v;
  }

  /** Command. Stops the cart in a station zone and starts its dwell (a rider boarding a waiting train). */
  holdAt(zone, track) {
    this.s = zone.stop ?? (zone.from + zone.to) / 2; this.v = 0;
    this.station = {zone, track, hold: zone.dwell ?? PHYS.dwell, dir: 1};
  }

  /** Command. A cart held at a station: waits, then goes. Returns true while it is held. */
  holdStation(h, intent) {
    const st = this.station, z = st.zone;
    this.v = 0; this.streamHeld = 0;
    if (z.park && !this.rider) return true; // a coaster train waits for a rider
    if (intent.cap !== undefined && intent.cap < PHYS.dispatch) return true; // the land ahead is not loaded yet: the station holds the cart (see streamLimit)
    st.hold -= h;
    if (st.hold > 0 && !intent.go) return true;
    const dir = z.dir ?? st.dir;
    this.station = null; this.skip = z; this.v = dir * PHYS.dispatch;
    this.event("go");
    return false;
  }

  /** Command. The cart passed an end of its track: continue on the next track, bounce, or leave the rails. */
  cross(end, over, net, intent) {
    for (let guard = 0; guard < 8; guard++) {
      const next = net.exits(this.track, end, intent.wish ?? 0);
      if (!next) { this.deadEnd(end, over); return; }
      const t = next.track;
      this.track = t; this.skip = this.skip && t.zones.includes(this.skip) ? this.skip : null;
      this.s = next.end === 0 ? over : t.length - over;
      this.v = next.end === 0 ? Math.abs(this.v) : -Math.abs(this.v);
      this.event("enter", {junction: next.junction, exit: next.exit});
      this.enterZones(t);
      if (this.s >= 0 && this.s <= t.length) return;
      end = this.s > t.length ? 1 : 0; over = end === 1 ? this.s - t.length : -this.s;
    }
    this.derail("loop");
  }

  /** Command. Things that happen once on entering a track: booster push, detector. */
  enterZones(t) {
    for (const z of t.zones) {
      if (z.kind === "boost" && this.boostedOn !== t && (!this.v || Math.sign(this.v) === z.sign)) { // a booster only pushes a cart that rolls with its arrow (or stands still); against the arrow it rolls over
        this.boostedOn = t; this.v += z.sign * PHYS.boost; this.event("boost"); }
      if (z.kind === "detect") this.event("detect", {track: t, on: true});
    }
    if (t.flags.cell && !t.zones.length) this.boostedOn = null;
  }

  /** Command. No track ahead: a bumper at low speed, the cart leaves the rails above it. */
  deadEnd(end, over) {
    const t = this.track;
    this.s = end === 1 ? t.length - over : over;
    this.s = Math.max(0, Math.min(t.length, this.s));
    if (Math.abs(this.v) > PHYS.bumpLimit) { this.derail("end"); return; }
    this.v = -this.v * PHYS.bounce;
    this.event("bump");
  }

  /** Command. The cart leaves the track: the caller throws the rider with the cart's velocity. */
  derail(why) {
    this.derailed = true;
    this.event("derail", {why});
  }

  /** Command. Adds an event (a "scrub" or "chain" is reported once per step). */
  event(type, data = {}) {
    if ((type === "scrub" || type === "chain") && this.events.some(e => e.type === type)) return;
    this.events.push({type, ...data});
  }

  /** Query. Velocity in the world [vx, vy, vz]. */
  velocity() { const h = this.heading(), s = Math.abs(this.v); return [h[0] * s, h[1] * s, h[2] * s]; }
}
