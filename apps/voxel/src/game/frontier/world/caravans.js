/**
 * Caravans of the Frontier: when the sim says a trader brought goods from one town to another (event `caravan_arrived`), a trader walks the
 * straight road between the two towns, carrying a sack in the good's colour, into the destination, and walks back empty-handed. The sim
 * decides that the trip happened, what was carried and who carried it; the world only shows it. The sim does not publish where a caravan is
 * on the road, so the walker appears CARAVAN_LEAD blocks before the destination and arrives when the event fires.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: route = the straight road line from the origin's gate to the destination's gate; gate = the road's end at a town's reach;
 * lead = how far before the destination's gate the walker appears; dwell = seconds the trader stays inside the destination (unseen).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {GROUND_Y} from "./paint.js";
import {workerAppearance} from "./life.js";

/** Walking pace (blocks per second), the same as the residents'. */
const WALK_SPEED = 1.7;
/** Blocks before the destination's gate where the walker appears: about three minutes of walking, so a player near the road meets one. */
const CARAVAN_LEAD = 300;
/** Seconds the trader stays unseen inside the destination before walking back. */
const DWELL = 20;
/** Blocks from a town's centre past its reach where a road's walkers start and end (the roads stop ROAD_STOP = 2 blocks short of the reach, paint.js). */
const GATE_MARGIN = 2;
/** A walker has a creature within SHOW_RADIUS blocks of the player and loses it past HIDE_RADIUS (each is an animated model). */
const SHOW_RADIUS = 90, HIDE_RADIUS = 110;
/** Hard cap on caravan creatures alive at once: every one is its own animated, lit gnome model with a sack; the cap keeps a burst of events (a x10 clock) from piling up models. Walkers past it stay on their timeline unseen. */
const MAX_SHOWN = 24;
/** Brightness of the sack material (0..1); the sack is unlit, so it must not glow at night. */
const SACK_LIGHT = 0.8;
/** Sack colour per good (hex). */
const SACK_COLOR = {grain: "#d8b84a", fish: "#6a9ec0", bread: "#c88a4a", wood: "#8a5a2a", plank: "#c8a060", stone: "#8a8e96", ore: "#b0705a", tools: "#7a7e88", paper: "#e8e4d0", fireworks: "#c84a4a"};
/** Units of a good at which the sack is drawn at full size. */
const FULL_SACK_UNITS = 20;
/** Sack size (blocks) when empty-ish and full: width, height, depth. */
const SACK_MIN = [0.3, 0.3, 0.2], SACK_MAX = [0.55, 0.55, 0.3];

/**
 * Pure function. The origin and destination town ids of a `caravan_arrived` event: the destination is `e.town`; the origin is the town
 * named after "from" in the text ("Greta Stone brought 4 tools from Dunfell to Ashglade").
 *
 * @param {{town: number, text: string}} e @param {Array<{id: number, name: string}>} towns
 * @returns {{from: number, to: number}|null} null when the text names no known town
 * @example originOf({town: 0, text: "Greta Stone brought 4 tools from Dunfell to Ashglade"}, [{id: 0, name: "Ashglade"}, {id: 4, name: "Dunfell"}]) // {from: 4, to: 0}
 */
export function originOf(e, towns) {
  const m = / from (.+?) to /.exec(e.text), from = m && towns.find(t => t.name === m[1]);
  return from ? {from: from.id, to: e.town} : null;
}

/**
 * Pure function. The route of a caravan: a straight line from `lead` blocks before the destination's gate to the gate (or from the
 * origin's gate when the road is shorter than the lead).
 *
 * @param {{cx: number, cz: number, reach: number}} a - origin town plan @param {{cx: number, cz: number, reach: number}} b - destination town plan @param {number} lead
 * @returns {{x0: number, z0: number, x1: number, z1: number, len: number}} len = blocks walked in
 * @example routeOf({cx: 0, cz: 0, reach: 20}, {cx: 400, cz: 0, reach: 30}, 300) // {x0: 68, z0: 0, x1: 368, z1: 0, len: 300}
 */
export function routeOf(a, b, lead) {
  const dx = b.cx - a.cx, dz = b.cz - a.cz, dist = Math.hypot(dx, dz), ux = dx / dist, uz = dz / dist;
  const start = a.reach + GATE_MARGIN, end = dist - b.reach - GATE_MARGIN, len = Math.max(0, Math.min(lead, end - start));
  return {x0: a.cx + ux * (end - len), z0: a.cz + uz * (end - len), x1: a.cx + ux * end, z1: a.cz + uz * end, len};
}

/**
 * Pure function. Where a caravan walker is `t` seconds after it appeared: in along the route, unseen in the town, then back out.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, len: number}} r @param {number} t seconds
 * @returns {{x: number, z: number, dx: number, dz: number, phase: "in"|"inside"|"out"|"done"}}
 * @example caravanAt({x0: 0, z0: 0, x1: 100, z1: 0, len: 100}, 10).x // 17
 * @example caravanAt({x0: 0, z0: 0, x1: 100, z1: 0, len: 100}, 10).phase // "in"
 * @example caravanAt({x0: 0, z0: 0, x1: 100, z1: 0, len: 100}, 100 / 1.7 + 5).phase // "inside"
 */
export function caravanAt(r, t) {
  const ux = r.len > 0 ? (r.x1 - r.x0) / r.len : 1, uz = r.len > 0 ? (r.z1 - r.z0) / r.len : 0, inTime = r.len / WALK_SPEED;
  const at = d => ({x: r.x0 + ux * d, z: r.z0 + uz * d});
  if (t < inTime) return {...at(t * WALK_SPEED), dx: ux, dz: uz, phase: "in"};
  if (t < inTime + DWELL) return {...at(r.len), dx: ux, dz: uz, phase: "inside"};
  const back = (t - inTime - DWELL) * WALK_SPEED;
  if (back < r.len) return {...at(r.len - back), dx: -ux, dz: -uz, phase: "out"};
  return {...at(0), dx: -ux, dz: -uz, phase: "done"};
}

/**
 * Pure function. The boxes of a sack for `qty` units of a good (a box in the good's colour with a darker lid).
 * @param {string} good @param {number} qty
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example sackBoxes("grain", 20)[0].size // [0.55, 0.55, 0.3]
 * @example sackBoxes("grain", 0)[0].size // [0.3, 0.3, 0.2]
 */
export function sackBoxes(good, qty) {
  const f = Math.min(1, qty / FULL_SACK_UNITS), size = SACK_MIN.map((lo, i) => lo + (SACK_MAX[i] - lo) * f);
  const lid = new THREE.Color(SACK_COLOR[good]).multiplyScalar(0.7).getStyle();
  return [{size, at: [0, 0, size[2] / 2], hex: SACK_COLOR[good]}, {size: [size[0], 0.06, size[2]], at: [0, size[1] / 2, size[2] / 2], hex: lid}];
}

export class Caravans {
  /** @param {object} rt - the FrontierRuntime (g, ground, plan, state) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.walkers = []; this.since = null; }

  /**
   * Command. Takes the events of a new state: each caravan that arrived after the first state becomes a walker.
   * @param {Array<object>} events @param {object} snap
   */
  take(events, snap) {
    if (this.since === null) this.since = snap.day - 0.5; // the pre-sim's events are history, not traffic to draw
    const towns = this.rt.plan.towns;
    for (const e of events) {
      if (e.kind !== "caravan_arrived" || e.day <= this.since) continue;
      const ends = originOf(e, snap.towns), a = ends && towns.find(t => t.id === ends.from), b = ends && towns.find(t => t.id === ends.to);
      if (!a || !b) { console.error("frontier caravans: cannot place", e.text); continue; }
      this.walkers.push({e, route: routeOf(a, b, CARAVAN_LEAD), mob: null, from: ends.from, good: e.data.good, qty: e.data.qty});
    }
  }

  /** Command. Gives a walker its creature: a named trader with a sack of the good on the back. */
  show(w) {
    const rt = this.rt, person = rt.state.people[w.from]?.find(p => p.id === w.e.actors[0]);
    const m = this.g.mobs.spawn("gnome", w.route.x0, GROUND_Y + 1, w.route.z0, {home: [w.route.x0, w.route.z0], spawnKey: "frontier:caravan:" + w.e.index, ages: ["adult"], appearance: workerAppearance(person?.job ?? "trader", "caravan" + w.e.index, ["adult"])});
    m.puppet = true; m.job = null; m.health = 1e9; m.gnomeName = person?.name ?? "Trader"; m.frontier = {id: w.e.actors[0], town: w.from};
    const model = m.model, material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true});
    material.color.setScalar(SACK_LIGHT);
    w.sack = boxGroup(sackBoxes(w.good, w.qty), material);
    model.parts.body.add(w.sack);
    w.mob = m;
  }

  /** Command. Takes a walker's creature out of the world. */
  drop(w) { if (w.mob) { this.g.mobs.remove(w.mob); w.mob = null; } }

  /** Command. Removes every creature and walker (leaving the world). */
  clear() { for (const w of this.walkers) this.drop(w); this.walkers = []; }

  /** Command. One game step: places every walker where the clock says and moves the shown ones. @param {number} dt */
  update(dt) {
    const rt = this.rt, p = this.g.player.body;
    let shown = this.walkers.filter(w => w.mob).length;
    for (const w of this.walkers) {
      const at = caravanAt(w.route, walkerTime(w, rt.clock, this.g.ages.daySeconds)), d = Math.hypot(p.x - at.x, p.z - at.z);
      if (at.phase === "done") { this.drop(w); continue; }
      const visible = at.phase !== "inside";
      if (w.mob && (!visible || d > HIDE_RADIUS)) { this.drop(w); shown--; }
      else if (!w.mob && visible && d < SHOW_RADIUS && shown < MAX_SHOWN) { this.show(w); shown++; }
      const m = w.mob;
      if (!m) continue;
      if (at.phase === "out" && w.sack) { w.sack.visible = false; }
      m.body.x = at.x; m.body.z = at.z; m.body.y = (rt.ground.waterAt(Math.floor(at.x), Math.floor(at.z)) ? GROUND_Y : rt.ground.heightAt(Math.floor(at.x), Math.floor(at.z)) + 1);
      m.yaw = Math.atan2(-at.dx, -at.dz); m.state = "wander"; m.doing = "is carrying " + w.good + " to " + rt.plan.towns.find(t => t.id === w.e.town)?.name;
      m.body.vx = m.body.vy = m.body.vz = 0;
      this.g.mobs.animate(m, rt.animStep(dt));
    }
    this.walkers = this.walkers.filter(w => stillWalking(w, rt.clock, this.g.ages.daySeconds));
  }
}

/**
 * Pure function. Seconds a walker's trip has run at a clock: the game seconds since its event's sim day began (one clock, no walker timer).
 * @param {{e: {day: number}}} w @param {number} clock - fractional sim days (runtime.js clock) @param {number} daySeconds - game seconds in a day
 * @returns {number}
 * @example walkerTime({e: {day: 10}}, 10.5, 720) // 360
 */
export const walkerTime = (w, clock, daySeconds) => (clock - w.e.day) * daySeconds;

/**
 * Pure function. Whether a walker still has a timeline to run (its trip is not done at that clock).
 * @param {{route: object, e: {day: number}}} w @param {number} clock @param {number} daySeconds
 * @returns {boolean}
 * @example stillWalking({route: {x0: 0, z0: 0, x1: 10, z1: 0, len: 10}, e: {day: 10}}, 10.001, 720) // true
 * @example stillWalking({route: {x0: 0, z0: 0, x1: 10, z1: 0, len: 10}, e: {day: 10}}, 12, 720) // false
 */
export const stillWalking = (w, clock, daySeconds) => caravanAt(w.route, walkerTime(w, clock, daySeconds)).phase !== "done";
