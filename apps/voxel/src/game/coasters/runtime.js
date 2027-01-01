/**
 * Great coasters at run time (main thread): streams the rails of the long coasters near the player. A coaster is one Track made at plan time and cut into
 * segments of about 64 blocks (plan.js); a segment's rails are a spline on the rail network (rails/net.js) with its mesh, loaded while the player is within LOAD
 * blocks of it and let go beyond UNLOAD. Neighbouring loaded segments are linked end to end, so a cart rolls from one into the next like on any track; a far segment
 * costs nothing (no Track, no mesh, no scan of its samples). `game.park.coasters` owns one (themepark/runtime.js calls its update, draw and stop).
 */
import {forcedPlan} from "../structures/kinds.js";
import {Track} from "../rails/track.js";
import {greatMesh} from "./mesh.js";
import {railHang} from "./body.js";
import {skyState} from "../render.js";
import {segmentData} from "./plan.js";
import {courseRoute} from "../world/lookahead.js";
import {ReturnGates, CLOSE_RANGE} from "./returns_runtime.js";

/** A segment's rails load when the player is this close to it (blocks, along the ground; a cart at top speed covers about 50 blocks a second, and a segment is 64), and go when further than UNLOAD (more, so they do not flicker). */
export const LOAD = 280, UNLOAD = 360;
/** A rider's rails load this many seconds of ride ahead at least (so a cart's next segment exists before it arrives, however fast it goes: at the top speed of 52 blocks a second, 6 s is 312 blocks, more than LOAD), and go UNLOAD - LOAD blocks beyond. Not approved by owner. */
const LOAD_SECONDS = 6;

/** Pure function. The distance (blocks) within which a segment's rails load for a viewer going `speed` blocks per second. @example loadReach(0) // 280 @example loadReach(52) // 312 */
export const loadReach = speed => Math.max(LOAD, speed * LOAD_SECONDS);
/** A player this near the first station (blocks) may be about to board: the land along the whole course is loaded and kept from then on (World.setCorridor), so the ride can leave quickly and never stops for land. It is let go again when the player is this far from the station, twice as far, and not riding. */
export const PREPARE = 250;
/** Seconds between looks at the segments, and the most segments loaded in one look (a load builds a Track and a mesh). */
const SCAN_PERIOD = 0.25, LOADS_PER_SCAN = 3;
/** Day light the rails are shaded by: never darker than this share of full colour (as the park's coaster). */
const MIN_BRIGHT = 0.4;

/** Pure function. Distance along the ground from a point to a rectangle [x0, z0, x1, z1] (0 inside). @example distanceToRect([0, 0, 10, 10], 20, 5) // 10 */
export const distanceToRect = (r, x, z) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));

/** The natural kinds whose plans are great coasters: the coaster grid and the Underworld grid (plan.js). */
const COASTER_KINDS = ["greatcoaster", "underworld"];

export class GreatCoasters {
  /** @param {object} game - the Game */
  constructor(game) {
    this.g = game;
    /** Loaded segments: "planId#k" -> {track, mesh, plan, k}. */
    this.loaded = new Map();
    this.forced = new Map(); this.scanT = 0;
    this.returns = new ReturnGates(game); // the way back from the end of a coaster to its start (returns_runtime.js)
  }

  /**
   * Query. The plans of great coasters whose course may come within `radius` of a spot: the natural ones of the cells around and the forced requests of the world. A natural
   * plan comes as a plan card (structures/cards.js: rectangles and the packed course, which is all this class reads) from the planner worker (planner.js); planning one takes
   * a second. Until the worker has answered, only the forced coasters are found and the next scan asks again.
   */
  nearPlans(x, z, radius) {
    const terrain = this.g.world.terrain, rect = [x - radius, z - radius, x + radius, z + radius], found = COASTER_KINDS.flatMap(kind => this.g.world.scout.plans(kind, rect) ?? []);
    for (const req of this.g.world.extras ?? []) {
      if (req.kind !== "greatcoaster") continue;
      const key = JSON.stringify(req);
      if (!this.forced.has(key)) this.forced.set(key, forcedPlan(terrain, req));
      if (this.forced.get(key)) found.push(this.forced.get(key));
    }
    return found.filter(plan => distanceToRect(plan.rect, x, z) <= radius);
  }

  /** Command. Loads the segments that came near and lets go of those that went far. */
  scan(x, z, speed = 0) {
    let budget = LOADS_PER_SCAN;
    const reach = loadReach(speed), keep = reach + UNLOAD - LOAD;
    for (const plan of this.nearPlans(x, z, reach)) {
      for (const [k, part] of plan.parts.entries()) {
        const key = `${plan.coaster.id}#${k}`;
        if (!this.loaded.has(key) && budget > 0 && distanceToRect(part.rect, x, z) <= reach) { this.load(plan, k, key); budget--; }
      }
    }
    for (const [key, seg] of this.loaded) if (distanceToRect(seg.plan.parts[seg.k].rect, x, z) > keep) this.unload(key);
    this.prepare(x, z);
    this.returns.tend(this.nearPlans(x, z, CLOSE_RANGE));
  }

  /** Command. Sets the corridor of the course whose first station the player is near, and lets it go when the player has gone away and is not riding (see PREPARE). */
  prepare(x, z) {
    const world = this.g.world, held = world.corridor?.id, riding = !!this.g.rails.ride;
    for (const plan of this.nearPlans(x, z, 2 * PREPARE)) {
      const {course, id} = plan.coaster, away = Math.hypot(course.P[0] - x, course.P[2] - z);
      if (away <= PREPARE) world.setCorridor(id, courseRoute(course));
      else if (id === held && away > 2 * PREPARE && !riding) world.clearCorridor(id);
    }
    if (held && !riding && !this.nearPlans(x, z, 2 * PREPARE).some(plan => plan.coaster.id === held)) world.clearCorridor(held);
  }

  /** Command. Makes the rails of one segment: a Track on the network, its mesh, and links to the loaded neighbours. */
  load(plan, k, key) {
    const {course, ranges, id} = plan.coaster, [a, b] = ranges[k], d = segmentData(course, a, b);
    const style = plan.coaster.style, track = new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: key, flags: {coaster: true, great: true, style, hang: railHang(style)}});
    const mesh = greatMesh(track, style), net = this.g.rails.net;
    net.addSpline(track); this.g.renderer.scene.add(mesh.mesh);
    const seg = {track, mesh, plan, k};
    this.loaded.set(key, seg);
    const before = this.loaded.get(`${id}#${k - 1}`), after = this.loaded.get(`${id}#${k + 1}`);
    if (before) net.connect(before.track, 1, track, 0);
    if (after) net.connect(track, 1, after.track, 0);
  }

  /** Command. Removes a segment's rails and the links the neighbours hold to it. */
  unload(key) {
    const seg = this.loaded.get(key);
    this.g.rails.net.removeSpline(key);
    for (const other of this.loaded.values()) for (const list of other.track.links) { const at = list.findIndex(l => l.track === seg.track); if (at >= 0) list.splice(at, 1); }
    this.g.renderer.scene.remove(seg.mesh.mesh); seg.mesh.dispose();
    this.loaded.delete(key);
  }

  /** Command. One frame: looks at the segments every SCAN_PERIOD. */
  update(dt) {
    const p = this.g.player.body;
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = SCAN_PERIOD;
    this.scan(p.x, p.z, Math.abs(this.g.rails.ride?.cart.v ?? 0));
  }

  /** Command. Shades the rails by the light of the day. Call once per frame. */
  draw() {
    if (!this.loaded.size) return;
    const day = skyState(this.g.timeOfDay).day, bright = MIN_BRIGHT + (1 - MIN_BRIGHT) * day;
    for (const seg of this.loaded.values()) seg.mesh.setBright(bright);
  }

  /** Command. A new world is starting or the world closes: forget everything. */
  stop() {
    if (this.returns.open) this.returns.release(true);
    for (const key of [...this.loaded.keys()]) this.unload(key);
    this.forced.clear();
  }
}
