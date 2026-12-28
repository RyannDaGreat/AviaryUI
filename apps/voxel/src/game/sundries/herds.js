/**
 * Migrating herds: a few herds per world that walk a loop of waypoints in different regions, one leg a day. They set out after dawn, arrive
 * in the afternoon and graze there until the next morning. Where a herd is, is a pure function of the world, the day count and the time of
 * day (herdSpot), so the herd is in the same place whether you watched it walk or not.
 *
 * Only the herd near you is real: its members are spawned when you come within HERD_NEAR of its spot and the normal despawn of mobs.js takes
 * them when you go. Each member's home follows the herd's spot, and the herd behaviour of animals.js (regroup, panic spreading) keeps them
 * together. Members you kill stay gone until the next day. Cost: O(herds) per check, once a second.
 */
import {hash3} from "../noise.js";
import {isWaterId} from "../animals.js";
import {KINDS} from "../mobs.js";
import {SEA} from "../constants.js";
import {airless} from "../space/air.js";

/** The herds of a world: creature kind and head count. A kind of a later batch (the bestiary) joins by setting `migrates: n` on its definition. */
const HERDS = [["deer", 6], ["horse", 5], ["goat", 5]];
/** Waypoints per loop, and their distance range (blocks) from the world spawn. */
const WAYPOINTS = 4, RING = [120, 260];
/** Candidate spots tried per waypoint to find dry land in a new region (a bound so the search ends; a herd with no dry waypoint is left out). */
const TRIES = 16;
/** Part of the day the herd walks (time of day 0..1, 0 = dawn). */
const TRAVEL = [0.03, 0.45];
/** Members spawn within HERD_NEAR blocks of the spot (less than the despawn distance of mobs.js, 72), never closer than HERD_POP while you look that way. */
const HERD_NEAR = 60, HERD_POP = 28;
/** Seconds between checks, members' spread round the spot (blocks), and the view cone (cosine) that counts as looking at the spot. */
const HERD_EVERY = 1, SPREAD = 5, LOOK_COS = 0.5;
const SALT = 9311;

/**
 * Pure function. Share of today's leg walked at a time of day: 0 before the walk, 1 after it, eased in and out between.
 *
 * @param {number} tod - time of day 0..1
 * @param {number[]} travel - [start, end] time of day of the walk
 * @returns {number}
 *
 * @example legShare(0.02, [0.04, 0.4]) // 0
 * @example legShare(0.22, [0.04, 0.4]) // 0.5 (to rounding)
 * @example legShare(0.7, [0.04, 0.4]) // 1
 */
export function legShare(tod, travel) {
  const s = Math.min(1, Math.max(0, (tod - travel[0]) / (travel[1] - travel[0])));
  return s * s * (3 - 2 * s);
}

/**
 * Pure function. Where a herd is: on day `day` it walks from waypoint day % n to the next one.
 *
 * @param {number[][]} route - waypoints [x, z]
 * @param {number} day - whole days since the world began
 * @param {number} tod - time of day 0..1
 * @returns {{x: number, z: number, from: number, to: number, walking: boolean}}
 *
 * @example Math.round(herdSpot([[0, 0], [100, 0]], 0, 0.24).x) // 50 (half way through the walk)
 * @example herdSpot([[0, 0], [100, 0]], 1, 0.9).x // 0 (day 1 walks back to waypoint 0)
 */
export function herdSpot(route, day, tod) {
  const from = day % route.length, to = (from + 1) % route.length, s = legShare(tod, TRAVEL);
  const [ax, az] = route[from], [bx, bz] = route[to];
  return {x: ax + (bx - ax) * s, z: az + (bz - az) * s, from, to, walking: s > 0 && s < 1};
}

/**
 * Query. The waypoint loop of herd number `i`: WAYPOINTS spots round the spawn, each on dry land and in another region than the one before
 * (the last one also differs from the first, so every leg crosses into a new region).
 * Reads the world terrain (surface height, regions).
 *
 * @param {{seed: number, surfaceY: Function, regionAt: Function}} terrain
 * @param {number[]} centre - [x, z] of the world spawn
 * @param {number} i - herd number
 * @returns {number[][]|null} waypoints [x, z], or null when a waypoint finds no dry land
 */
export function herdRoute(terrain, centre, i) {
  const route = [], u = (j, k, s) => hash3(terrain.seed, i * 64 + j, k, SALT + s) / 2 ** 32;
  const start = u(0, 0, 0) * 2 * Math.PI;
  let lastRegion = null, firstRegion = null;
  for (let j = 0; j < WAYPOINTS; j++) {
    let spot = null;
    for (let k = 0; k < TRIES && !spot; k++) {
      const a = start + (j + u(j, k, 1) - 0.5) * 2 * Math.PI / WAYPOINTS, r = RING[0] + u(j, k, 2) * (RING[1] - RING[0]);
      const x = Math.round(centre[0] + Math.cos(a) * r), z = Math.round(centre[1] + Math.sin(a) * r);
      const region = terrain.regionAt(x, z).region.id;
      if (terrain.surfaceY(x, z) > SEA && region !== lastRegion && (j < WAYPOINTS - 1 || region !== firstRegion)) { spot = [x, z]; lastRegion = region; firstRegion ??= region; }
    }
    if (!spot) return null;
    route.push(spot);
  }
  return route;
}

export class Herds {
  /** @param {object} g - the game */
  constructor(g) { this.g = g; this.list = []; this.timer = 0; }

  /** Command. Plans the herds of the world just started (none in a world without regions, such as an Age). */
  start() {
    const g = this.g, t = g.world.terrain, spawn = g.player.spawn;
    const kinds = [...HERDS, ...Object.entries(KINDS).filter(([, d]) => d.migrates).map(([k, d]) => [k, d.migrates])];
    this.list = !t.surfaceY || t.age || airless(t) ? [] : kinds.flatMap(([kind, size], i) => {
      const route = herdRoute(t, [spawn[0], spawn[2]], i);
      return route ? [{kind, size, route, members: [], lost: 0, day: -1, told: false}] : [];
    });
    this.timer = 0;
  }

  /**
   * Command. Once a second: moves each herd's members' home to its spot, spawns the herd when you come near, says where it goes.
   * @param {number} dt
   * @param {number} day - whole days since the world began
   */
  update(dt, day) {
    if ((this.timer += dt) < HERD_EVERY) return;
    this.timer = 0;
    const g = this.g, p = g.player.body, look = [-Math.sin(g.player.yaw), -Math.cos(g.player.yaw)];
    for (const h of this.list) {
      if (h.day !== day) { h.day = day; h.lost = 0; h.told = false; }
      const spot = herdSpot(h.route, day, g.timeOfDay);
      for (const m of h.members) if (m.removed && m.health <= 0) h.lost++;
      h.members = h.members.filter(m => !m.removed);
      for (const m of h.members) m.home = [spot.x + m.herdOffset[0], spot.z + m.herdOffset[1]];
      const dx = spot.x - p.x, dz = spot.z - p.z, d = Math.hypot(dx, dz);
      if (d > HERD_NEAR) continue;
      const watched = d < HERD_POP && (dx * look[0] + dz * look[1]) / (d || 1) > LOOK_COS; // close and in view: it would pop up before your eyes
      if (h.members.length + h.lost < h.size && !watched) this.spawnHerd(h, spot);
      if (h.members.length && !h.told) {
        h.told = true;
        const herd = `A herd of ${KINDS[h.kind].name.toLowerCase()}`, at = legShare(g.timeOfDay, TRAVEL) >= 1 ? spot.to : spot.from;
        g.say(spot.walking ? `${herd} passes, bound for ${g.atlas.regionOf(...h.route[spot.to]).name}` : `${herd} grazes in ${g.atlas.regionOf(...h.route[at]).name}`);
      }
    }
  }

  /**
   * Command. Spawns the members the herd is missing (head count less the ones alive and the ones killed today) round its spot, on dry loaded
   * ground, in the herd's group (a new group when none is alive). A spot on unloaded ground or water is skipped and tried at the next check.
   */
  spawnHerd(h, spot) {
    const g = this.g, w = g.world;
    if (!h.members.length) h.group = g.mobs.nextGroup++;
    for (let n = h.members.length + h.lost; n < h.size; n++) {
      const off = [(Math.random() - 0.5) * 2 * SPREAD, (Math.random() - 0.5) * 2 * SPREAD], x = Math.floor(spot.x + off[0]), z = Math.floor(spot.z + off[1]);
      if (!w.column(x >> 4, z >> 4)?.ready) continue;
      const top = w.topY(x, z);
      if (isWaterId(w.getBlock(x, top, z))) continue;
      const m = g.mobs.spawn(h.kind, x + 0.5, top + 1, z + 0.5, {group: h.group, home: [spot.x + off[0], spot.z + off[1]]});
      m.herdOffset = off;
      h.members.push(m);
    }
  }
}
