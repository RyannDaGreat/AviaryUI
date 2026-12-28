/**
 * Dog walkers (owner msg 253): on the roads that join towns (finds/people.js `routes`), a gnome walks out along the first stretch from the town and
 * back, a dog on a leash beside it: the dog wanders left and right and ahead, never farther than the leash lets it, and stops to sniff now and
 * then. The leash is a chain of tiny links from the gnome's hand to the dog's collar that sags when slack (figures.js `makeLeash`).
 *
 * Everything is a function of the world clock. Only roads within RADIUS of the player have figures, and the roads are looked over once a second,
 * so the cost far from any road is one loop a second over the known roads; near a road it is two figures and a leash per walker.
 */
import {cellLightAt} from "../shaders/mob.js";
import * as THREE from "three";
import {buildFigure, personFigure, disposeFigure, poseGnome} from "../finds/figures.js";
import {figureAppearance} from "../people/index.js";
import {cumulative, alongPolyline, roundTrip, hash01} from "../finds/motion.js";
import {dogParts, poseDog, makeLeash} from "./figures.js";
import {groundTopY} from "../footing.js";
import {DOG_WALK_LENGTH, DOG_WALK_SPEED, DOG_WALK_REST, LEASH_LENGTH, dogOffset, workingHours} from "./rules.js";

/** Distance (blocks) from the player within which a dog walk has figures; they go at RADIUS times DROP_MARGIN. */
export const RADIUS = 90, DROP_MARGIN = 1.15;
/** The shortest road (blocks) that gets a dog walker, seconds between looks over the known roads, and between ground height lookups. */
const MIN_ROAD = 50, SCAN_PERIOD = 1, GROUND_PERIOD = 0.5;
/** Sideways distance (blocks) of the walker from the road's middle line, so the walker keeps to one side and does not meet the lamplighter head on. */
const LANE = 0.5;
/** Height (blocks) of the hand holding the leash and of the dog's collar above the ground, and how far the collar sits ahead of the dog's middle. */
const HAND_HEIGHT = 0.75, COLLAR_HEIGHT = 0.5, COLLAR_AHEAD = 0.25;
/** Leg swing (radians) of the walker and of the dog, and a stride's rate per block walked. */
const LEG_SWING = 0.5, DOG_SWING = 0.7, STRIDE_PER_BLOCK = 2.2;
/** Coats of the dogs and tunics of the walkers. */
const COATS = ["tan", "black", "grey", "ginger", "spotted"];

/**
 * Pure function. What a dog walker does on a road at a world time.
 *
 * @param {number} len - road length (blocks) @param {number} clock - world seconds @param {number} tod - time of day 0..1 @param {number} phase - seconds, the walker's own
 * @returns {{s: number, dir: number, resting: boolean}|null} distance along the road from its start, travel direction; null when the walker is home
 *
 * @example walkAt(200, 0, 0.2, 0).dir // 1
 * @example walkAt(200, 0, 0.8, 0) // null
 */
export function walkAt(len, clock, tod, phase) {
  return workingHours(tod) ? roundTrip(Math.min(len, DOG_WALK_LENGTH), clock + phase, DOG_WALK_SPEED, DOG_WALK_REST) : null;
}

/**
 * Pure function. The walker's hand, the dog and its collar from the walker's place and heading.
 *
 * @param {{x: number, z: number}} at - walker @param {number} dx @param {number} dz - heading, unit @param {number} t - seconds (own phase added)
 * @returns {{dog: {x: number, z: number}, sniffing: boolean}}
 *
 * @example dogBeside({x: 0, z: 0}, 1, 0, 0).dog.x > 0 // true (ahead of the walker)
 */
export function dogBeside(at, dx, dz, t) {
  const o = dogOffset(t, LEASH_LENGTH);
  return {dog: {x: at.x + dx * o.ahead - dz * o.side, z: at.z + dz * o.ahead + dx * o.side}, sniffing: o.sniffing};
}

export class DogWalks {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {Map<string, object>} road id to {route, cum, len, phase, live, y, dogY, yT, near} */
    this.walks = new Map();
    this.scanT = 0;
  }

  /** Command. Looks over the roads: new ones get a walk, and the near ones are marked to update. */
  scan(routes, player) {
    for (const route of routes.values()) {
      if (!this.walks.has(route.id)) {
        const cum = cumulative(route.pts), len = cum[cum.length - 1];
        this.walks.set(route.id, {route, cum, len, ok: len >= MIN_ROAD, phase: hash01(len * 7 + route.pts[0][0]) * 1000, live: null, y: null, dogY: null, yT: 0, near: false, lightT: 0});
      }
    }
    for (const w of this.walks.values()) {
      const [sx, sz] = w.route.pts[0];
      w.near = w.ok && Math.hypot(sx - player.x, sz - player.z) < RADIUS + DOG_WALK_LENGTH;
      if (!w.near) this.release(w);
    }
  }

  /** Command. Frees the figures of a walk. */
  release(w) {
    if (!w.live) return;
    this.group.remove(w.live.group);
    w.live.dispose();
    w.live = null;
  }

  /** Command. Builds the walker, the dog and the leash of a walk. */
  build(w) {
    const walker = personFigure(figureAppearance("villager", w.phase), {tool: false});
    const dog = buildFigure(dogParts(COATS[Math.floor(hash01(w.phase + 1) * COATS.length)])), leash = makeLeash(), group = new THREE.Group();
    group.add(walker.group, dog.group, leash.mesh);
    return {group, walker, dog, leash, dispose() { disposeFigure(walker); group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); dog.lit.dispose(); dog.bright.dispose(); leash.dispose(); }};
  }

  /**
   * Command. One frame of every near walk.
   *
   * @param {number} dt @param {number} clock - world seconds @param {number} daySeconds @param {{x: number, z: number}} player
   * @param {{routes: Map, world: object, lightAt: Function}} people - finds/people.js People
   */
  update(dt, clock, daySeconds, player, people) {
    if ((this.scanT -= dt) <= 0) { this.scanT = SCAN_PERIOD; this.scan(people.routes, player); }
    const tod = (clock / daySeconds) % 1;
    for (const w of this.walks.values()) if (w.near) this.step(w, dt, clock, tod, player, people);
  }

  /** Command. One walk: place from the clock, ground under it, poses, leash. */
  step(w, dt, clock, tod, player, people) {
    const t = walkAt(w.len, clock, tod, w.phase);
    if (!t) { this.release(w); return; }
    const p = alongPolyline(w.route.pts, w.cum, t.s), dirx = p.dx * t.dir, dirz = p.dz * t.dir, x = p.x - dirz * LANE * t.dir, z = p.z + dirx * LANE * t.dir;
    if (Math.hypot(x - player.x, z - player.z) > RADIUS * (w.live ? DROP_MARGIN : 1)) { this.release(w); return; }
    if (!w.live) { w.live = this.build(w); this.group.add(w.live.group); }
    const {dog, sniffing} = dogBeside({x, z}, dirx, dirz, clock + w.phase);
    if ((w.yT -= dt) <= 0 || w.y === null) {
      w.yT = GROUND_PERIOD;
      const top = groundTopY(people.world, Math.floor(x), Math.floor(z)), dogTop = groundTopY(people.world, Math.floor(dog.x), Math.floor(dog.z));
      w.y = top >= 0 ? top + 1 : w.y; w.dogY = dogTop >= 0 ? dogTop + 1 : w.y;
    }
    const {walker, dog: dogFig, leash} = w.live;
    walker.group.position.set(x, w.y, z);
    dogFig.group.position.set(dog.x, w.dogY ?? w.y, dog.z);
    if (!t.resting) walker.group.rotation.y = Math.atan2(-dirx, -dirz);
    const toDogX = dog.x - x, toDogZ = dog.z - z;
    dogFig.group.rotation.y = sniffing || t.resting ? Math.atan2(-toDogX, -toDogZ) : Math.atan2(-dirx, -dirz);
    const stride = Math.sin(clock * DOG_WALK_SPEED * STRIDE_PER_BLOCK);
    poseGnome(walker.parts, {swing: t.resting ? 0 : stride * LEG_SWING, carry: null});
    poseDog(dogFig.parts, {swing: t.resting || sniffing ? 0 : Math.sin(clock * DOG_WALK_SPEED * STRIDE_PER_BLOCK * 2) * DOG_SWING, sniff: sniffing, t: clock});
    const yaw = dogFig.group.rotation.y;
    leash.set([x - dirz * 0.3, w.y + HAND_HEIGHT, z + dirx * 0.3], [dog.x - Math.sin(yaw) * COLLAR_AHEAD, (w.dogY ?? w.y) + COLLAR_HEIGHT, dog.z - Math.cos(yaw) * COLLAR_AHEAD], LEASH_LENGTH);
    w.lightT -= dt;
    if (w.lightT <= 0) { w.lightT = 0.4; for (const f of [walker, dogFig]) cellLightAt(f.lit, people.world, x, w.y + 1, z); }
    for (const f of [walker, dogFig]) f.bright.color.setScalar(1);
  }

  /** Query. The walkers that are drawn and can be talked to: [{x, y, z, key, title, doing}]. */
  talkers() {
    const out = [];
    for (const w of this.walks.values()) if (w.live) { const p = w.live.walker.group.position; out.push({x: p.x, y: p.y, z: p.z, key: `dogwalk:${w.route.id}`, title: "dog walker", doing: "walks the dog"}); }
    return out;
  }

  /** Command. Removes everything (leaving a world). */
  clear() { for (const w of this.walks.values()) this.release(w); this.walks.clear(); }
}
