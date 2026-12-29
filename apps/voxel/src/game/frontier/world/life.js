/**
 * The Frontier's walking people: the residents of the towns near the player, drawn as named gnome figures that follow their day (schedule.js)
 * along the town's lanes (pathfind.js). They are creatures in the game's one creature list (mobs.js), marked `puppet` so the game's own
 * gnome behaviour leaves them alone: this class moves them every frame and animates their legs from the distance they really walk. They
 * never decide anything; what they say and do is read from the sim (diagnose.js speechOf).
 *
 * Glossary: resident = a person of snapshot people (id, name, job, age, away); entry = our record of one resident (their places and the path
 * cache); shown = the entry has a creature in the world (residents far from the player, asleep or on a trip have none).
 * Every number here is invented, not approved by owner.
 */
import {LEGS, hash01, legAt, placesOf, whereIn, townOpen, workFaceOf} from "./schedule.js";
import {findPath, walkAlong, nearestOpen} from "./pathfind.js";
import {GROUND_Y} from "./paint.js";
import {JOB_ROLE} from "./goods.js";
import {figureAppearance} from "../../people/index.js";
import {Activities} from "./activities.js";

/** Walking pace (blocks per second) and the longest a resident waits at the start of a leg before setting off (seconds), so a town does not move as one. */
const WALK_SPEED = 1.7, MAX_START_DELAY = 25;
/** A resident gets a creature within SHOW_RADIUS blocks of the player and loses it past HIDE_RADIUS (performance: each is an animated model; the gap stops flicker at the edge). */
const SHOW_RADIUS = 90, HIDE_RADIUS = 110;
/** Towns are looked at while the player is within this many blocks of their centre (their reach plus the show radius). */
const TOWN_REACH_PLUS = 140;
/** Health a resident's creature gets, so a swing does not kill them (the sim cannot hear about it). */
const HEALTH = 1e9;
/** A resident stops walking when the player is closer than this (blocks), so they never walk through the player. */
const PLAYER_ROOM = 1.3;
/** Ages below and at/above which a resident is drawn as a child or an elder. */
const CHILD_BELOW = 14, ELDER_FROM = 60;
/** Seconds between looks at which residents to show (the per-frame work is only moving the shown ones). */
const SELECT_EVERY = 0.5;

/**
 * Pure function. The way a resident faces on arrival: a worker faces their workshop, everyone else keeps the heading they walked in on.
 * @param {{workFace: number[]|null}} e @param {{doing: string}} now - whereIn result @param {{x: number, z: number, dx: number, dz: number}} w - walkAlong result
 * @returns {{dx: number, dz: number}}
 * @example faceOf({workFace: [10, 0]}, {doing: "works"}, {x: 4, z: 0, dx: 0, dz: 1}) // {dx: 6, dz: 0}
 * @example faceOf({workFace: null}, {doing: "works"}, {x: 4, z: 0, dx: 0, dz: 1}) // {dx: 0, dz: 1}
 */
export const faceOf = (e, now, w) => (now.doing === "works" && e.workFace ? {dx: e.workFace[0] - w.x, dz: e.workFace[1] - w.z} : {dx: w.dx, dz: w.dz});

/**
 * Pure function. The appearance of a resident: the outfit of their job (everyday clothes when idle) without the outfit's hand tool, so only the animated prop of the act is seen.
 * @param {string} job - sim job id @param {string} id - person id (the seed) @param {string[]} ages - e.g. ["adult"] @returns {object} appearance record
 * @example workerAppearance("miner", "p1", ["adult"]).look.tool // "none"
 * @example workerAppearance("baker", "p1", ["adult"]).outfit // "baker"
 */
export function workerAppearance(job, id, ages) {
  const a = figureAppearance(JOB_ROLE[job] ?? "villager", id, {ages});
  return {...a, look: {...a.look, tool: "none"}};
}

/** Blocks a sleeper lies above the floor: the height of a bed block. */
const BED_LIFT = 1.25;

/**
 * Pure function. The waypoints from one place to the next: over the town's open cells, and through the house door when the walker goes to bed (`now.route`) or gets up (`was.route`).
 *
 * @param {(x: number, z: number) => boolean} open - walkable test @param {{spot: number[], route?: number[][]}} was @param {{spot: number[], route?: number[][]}} now
 * @returns {number[][]} waypoints after `was.spot`, the last is `now.spot`
 * @example routeBetween(() => true, {spot: [0.5, 0.5]}, {spot: [9.5, 9.5]}) // [[9.5, 9.5]]
 * @example routeBetween(() => true, {spot: [0.5, 0.5]}, {spot: [4, 4], route: [[1.5, 0.5], [2.5, 0.5], [3.5, 0.5], [4, 4]]}).length // 4
 */
export function routeBetween(open, was, now) {
  if (now.route) return [...findPath(open, was.spot, now.route[0]) ?? [now.route[0]], ...now.route.slice(1)];
  if (was.route) return [...was.route.slice(0, -1).reverse(), ...findPath(open, was.route[0], now.spot) ?? [now.spot]];
  return findPath(open, was.spot, now.spot) ?? [now.spot];
}

export class Avatars {
  /** @param {object} rt - the FrontierRuntime (plan, state, clock, ground, game) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.entries = new Map(); // resident id -> entry
    this.opens = new Map(); // town id -> open(x, z) of the live plan
    this.selectT = 0; this.version = 0;
    this.acts = new Activities(rt);
  }

  /** Query. The walkable test of a town of the live plan (cached until the plan changes). */
  openOf(town) {
    if (!this.opens.has(town.id)) this.opens.set(town.id, townOpen(town, this.rt.goods, (x, z) => !!this.rt.ground.road(x, z)));
    return this.opens.get(town.id);
  }

  /** Query. A resident's entry, made on first need; it is made again when the resident's job changed or the plan did (their places follow both). */
  entry(person, town) {
    let e = this.entries.get(person.id);
    if (!e || e.planVersion !== this.version || e.person.job !== person.job || e.crowd !== this.rt.state.people[town.id].length) {
      if (e) this.drop(e);
      const open = this.openOf(town), places = Object.fromEntries(Object.entries(placesOf(town, person, this.rt.state.people[town.id])).map(([k, spot]) => [k, k === "bedRoute" ? spot : spot && nearestOpen(open, spot)]));
      e = {crowd: this.rt.state.people[town.id].length, person, town, places, workFace: workFaceOf(town, person), paths: new Map(), mob: null, delay: hash01(person.id, 9) * MAX_START_DELAY, planVersion: this.version};
      this.entries.set(person.id, e);
    }
    e.person = person; e.town = town; // age and trips change daily; the places do not
    return e;
  }

  /** Command. The lots of the live plan changed (not just its numbers): residents get new places and paths, and walkable tests are made again. */
  planChanged() { this.version++; this.opens.clear(); }

  /**
   * Query. Where a resident is at a time of day: position, heading, whether they walk, and whether they are indoors. A pure function of
   * the resident's places and the time (paths are cached).
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, hidden: boolean, doing: string, lift: number}} lift = blocks above the ground (a sleeper on a bed)
   */
  placeAt(e, tod) {
    const idx = LEGS.indexOf(legAt(tod)), leg = LEGS[idx], prev = LEGS[(idx + LEGS.length - 1) % LEGS.length];
    const now = whereIn(e.places, leg.name, e.person.away), was = whereIn(e.places, prev.name, e.person.away);
    const t = tod < LEGS[0].from ? tod + 1 : tod, elapsed = (t - leg.from) * this.g.ages.daySeconds - e.delay;
    if (elapsed <= 0) return {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: was.route ? BED_LIFT : 0};
    const key = prev.name + ">" + leg.name;
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), elapsed * WALK_SPEED);
    if (!w.done) return {x: w.x, z: w.z, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: "is walking", lift: 0};
    const face = now.route ? {dx: -w.dx, dz: -w.dz} : faceOf(e, now, w); // a sleeper lies on their back: head to the wall, the figure faces the door
    return {x: w.x, z: w.z, ...face, moving: false, hidden: now.hidden, doing: now.doing, lift: now.route ? BED_LIFT : 0};
  }

  /** Command. Gives an entry its creature. */
  show(e, where) {
    const p = e.person, mobs = this.g.mobs;
    const ages = p.age < CHILD_BELOW ? ["child"] : p.age >= ELDER_FROM ? ["elder"] : ["adult"];
    const m = mobs.spawn("gnome", where.x, GROUND_Y + 1, where.z, {home: [where.x, where.z], spawnKey: "frontier:" + p.id, ages, appearance: workerAppearance(p.job, p.id, ages)});
    m.puppet = true; m.job = null; m.health = HEALTH; m.gnomeName = p.name; m.frontier = {id: p.id, town: e.town.id};
    e.mob = m;
  }

  /** Command. Takes an entry's creature out of the world. */
  drop(e) { if (e.mob) { this.g.mobs.remove(e.mob); e.mob = null; } }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const e of this.entries.values()) this.drop(e); }

  /** Command. Picks which residents of the near towns get a creature, and removes the ones that left the circle. */
  select() {
    const rt = this.rt, b = this.g.player.body, tod = rt.timeOfDay(), live = new Set();
    for (const town of rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > TOWN_REACH_PLUS + town.reach) continue;
      for (const person of rt.state.people[town.id] ?? []) {
        const e = this.entry(person, town), where = this.placeAt(e, tod), d = Math.hypot(b.x - where.x, b.z - where.z);
        live.add(person.id);
        if (e.mob && (where.hidden || d > HIDE_RADIUS)) this.drop(e);
        else if (!e.mob && !where.hidden && d < SHOW_RADIUS) this.show(e, where);
      }
    }
    for (const e of this.entries.values()) if (!live.has(e.person.id)) this.drop(e);
  }

  /** Command. One game step: selects now and then, and moves (from the clock's schedule) and animates (by `rt.animStep`) every shown resident. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, game = rt.animStep(dt);
    this.acts.tick(game);
    this.selectT -= dt;
    if (this.selectT <= 0) { this.selectT = SELECT_EVERY; this.select(); }
    const tod = rt.timeOfDay(), p = this.g.player.body;
    for (const e of this.entries.values()) {
      if (!e.mob) continue;
      const w = e.chat ? {...e.chat, moving: false, doing: `is talking with ${e.chat.with.person.name}`} : this.placeAt(e, tod), m = e.mob, near = Math.hypot(p.x - w.x, p.z - w.z) < PLAYER_ROOM;
      if (!near) { m.body.x = w.x; m.body.z = w.z; m.body.y = rt.ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 1 + (w.lift ?? 0); m.yaw = Math.atan2(-w.dx, -w.dz); m.state = w.moving ? "wander" : "idle"; }
      m.doing = w.doing;
      m.body.vx = m.body.vy = m.body.vz = 0;
      this.g.mobs.animate(m, game);
      this.acts.apply(e, w, game);
    }
  }
}
