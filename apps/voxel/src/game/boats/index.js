/**
 * Boats: the per-world manager. Boats are found (a rowboat tied at the shore, vignettes/scenes_shore.js), crafted and put on the water, and rowed.
 *
 * Right click a boat to sit in it. W and S row forward and back, A and D turn, Shift (sneak) gets out. The boat glides on its momentum, is carried
 * by the current (boats/current.js) and stops at the shore. Each stroke dips the oars (a splash, the sound and a ring on the water, effects/ripples.js),
 * and a moving hull leaves a wake. The rider is pinned to the boat's seat like any seat (`player.locked`), and other players see the boat
 * (net/avatar.js draws one under a rider whose pose carries FLAG.boat).
 */
import * as THREE from "three";
import {Boat, SIM_RADIUS, hullFree} from "./boat.js";
import {HULL} from "./rowing.js";
import {riderBody} from "./seat.js";
import {disposeRowboat} from "./model.js";
import {collisionBoxes} from "../blocks.js";
import {mediumAt, surfaceY} from "../waterline.js";
import {PLAYER} from "../player.js";
import {worldBiomeAt} from "../deep/biomes/index.js";
import {mooringSpots, searchPoints, waterLevel, MOORING_APART} from "./moorings.js";

/** Seconds between looks at the vignette spots for rowboats to put on the water. */
const SCAN_PERIOD = 1;
/** How far the player reaches to a boat (blocks). */
const REACH = 4.5;
/** The hull as a box for aiming, in the model's frame: half width, lowest and highest point over the water, half length (the oars are not part of it). */
const AIM = {hw: HULL.width / 2 + 0.15, lo: -0.2, hi: 0.7, hl: HULL.length / 2 + 0.1};
/** Seconds after boarding before Shift lets go again (the click that boarded must not get you out at once if Shift was held). */
const BOARD_GRACE = 0.4;
/** Seconds between the rings of the wake of a moving hull, the speed (blocks per second) under which there is none, and its size. */
const WAKE_EVERY = 0.32, WAKE_SPEED = 0.8, WAKE_RADIUS = 1.2, WAKE_STRENGTH = 0.4;
/** Oar splash: the strength of a stroke's splash (effects/water.js) for a steady stroke, and how far out from the oarlock the blade is (blocks). */
const SPLASH_STRENGTH = 0.18, BLADE_REACH = 1.45;
/** Volume of the dip, and the creak of the oarlock on every CREAK_EVERY-th stroke. */
const DIP_VOLUME = 0.55, CREAK_VOLUME = 0.12, CREAK_EVERY = 2;
/** Where a rider climbs out: offsets from the middle [along (negative is toward the bow), across] tried in this order (blocks), shore first. */
const EXIT_SPOTS = [[0, 2.0], [0, -2.0], [-2.4, 0], [2.4, 0], [0, 3.0], [0, -3.0], [-3.2, 0], [3.2, 0]];
/** Placing a boat: the ray looks this far (blocks) for water, in steps of PLACE_STEP. */
const PLACE_REACH = 5, PLACE_STEP = 0.1;
/** The biomes whose water holds moored rowboats: the pools of the Glowworm Cave and the Still Cenote, and the Flooded Cathedral's flooded hall (deep/biomes/). */
export const MOORING_BIOMES = new Set(["glowworm_cave", "still_cenote", "flooded_cathedral"]);
/** The hint while rowing, and while aiming at a boat. */
export const ROW_HINT = "W and S row, A and D turn, Shift to get out", BOARD_HINT = "Right click to sit in the boat";

/**
 * Pure function. Whether a ray from the eye passes through the hull's box: the ray is taken into the boat's frame and tested against the box.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit direction [x, y, z]
 * @param {{x: number, z: number, yaw: number}} at - the boat's middle and heading
 * @param {number} y - height of the water surface under the boat
 * @param {{hw: number, lo: number, hi: number, hl: number}} [box] - half width, lowest and highest point over y, half length (the Rowboat's hull by default; a sled passes its own, sleds/index.js)
 * @returns {number|null} distance along the ray, or null
 *
 * @example rayHull([0, 1, 5], [0, 0, -1], {x: 0, z: 0, yaw: 0}, 0.5) // 3.6: straight at the stern of a boat 2.6 long (the box reaches 1.4 out)
 * @example rayHull([0, 1, 5], [1, 0, 0], {x: 0, z: 0, yaw: 0}, 0.5) // null: the ray runs past
 */
export function rayHull(eye, dir, at, y, box = AIM) {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  // into the model frame: undo the heading (the model is turned by yaw about y)
  const local = (x, z) => [c * x - s * z, s * x + c * z];
  const [ox, oz] = local(eye[0] - at.x, eye[2] - at.z), [dx, dz] = local(dir[0], dir[2]);
  const lo = [-box.hw, y + box.lo, -box.hl], hi = [box.hw, y + box.hi, box.hl], o = [ox, eye[1], oz], d = [dx, dir[1], dz];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) return null; continue; }
    const a = (lo[k] - o[k]) / d[k], b = (hi[k] - o[k]) / d[k];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 <= t1 ? t0 : null;
}

export class Boats {
  /**
   * @param {object} game
   * @param {{boats?: object[], keys?: string[]}|null} spec - saved state (toJSON)
   */
  constructor(game, spec) {
    this.g = game;
    this.root = new THREE.Group();
    game.renderer.scene.add(this.root);
    this.tried = new Set(); // mooring spots of this session that had no free water (not saved: the chunks around them are seen again after a reload)
    this.list = []; this.keys = new Set(spec?.keys ?? []); // keys: the found boats already put on the water (a boat that was rowed away must not come back)
    this.riding = null; this.boardedFor = 0; this.scanClock = 0; this.wakeClock = 0; this.strokes = 0;
    this.light = {sky: 1, block: 0};
    for (const b of spec?.boats ?? []) this.spawn(b);
  }

  /** Command. Puts a boat on the water. @returns {Boat} */
  spawn(spec) {
    const boat = new Boat(spec);
    boat.state.vx = spec.vx ?? 0; boat.state.vz = spec.vz ?? 0;
    this.list.push(boat);
    this.root.add(boat.part.group);
    return boat;
  }

  /** Command. Takes a boat out of the world (the model is freed). */
  remove(boat) {
    if (this.riding === boat) this.exit(false);
    this.list.splice(this.list.indexOf(boat), 1);
    this.root.remove(boat.part.group);
    disposeRowboat(boat.part);
  }

  /** Command. Puts the rowboats of the loaded "rowboat" scenes on the water once each (their spots have act "boat", vignettes/scenes_shore.js). */
  adoptFound() {
    const spots = this.g.vignettes.spots;
    for (const e of [...spots.values()]) {
      if (e.act !== "boat") continue;
      spots.delete(e.id); // the boat itself is the thing to click now
      if (this.keys.has(e.id)) continue;
      this.keys.add(e.id);
      this.spawn({x: e.x, y: e.y, z: e.z, yaw: -(e.rot ?? 0) * Math.PI / 2, key: e.id});
    }
  }

  /**
   * Command. In a MOORING_BIOMES cave: puts a rowboat on the first free water near each mooring spot (moorings.js) once, when the spot's chunks are loaded. A spot with no free
   * water is not tried again this session; a spot whose chunks are not loaded yet is tried on a later scan.
   */
  adoptCave() {
    const g = this.g, b = g.player.body, terrain = g.world.terrain, rawAt = (x, y, z) => g.world.getBlock(x, y, z), idAt = (x, y, z) => Math.max(0, rawAt(x, y, z));
    if (terrain.age || !MOORING_BIOMES.has(worldBiomeAt(terrain, b.x, b.y, b.z)?.biome.id)) return;
    for (const spot of mooringSpots(terrain.seed, b.x, b.z)) {
      if (this.keys.has(spot.key) || this.tried.has(spot.key)) continue;
      if (this.list.some(o => Math.hypot(o.state.x - spot.x, o.state.z - spot.z) < MOORING_APART)) { this.tried.add(spot.key); continue; }
      let loaded = true;
      for (const [x, z] of searchPoints(spot)) {
        const lake = worldBiomeAt(terrain, x, b.y, z);
        if (!MOORING_BIOMES.has(lake?.biome.id)) continue;
        const level = waterLevel(lake);
        if (rawAt(Math.floor(x), level, Math.floor(z)) < 0) { loaded = false; continue; }
        const surface = surfaceY(idAt, x, z, level, 2);
        if (surface === null || !hullFree(rawAt, x, z, spot.yaw, surface)) continue;
        this.keys.add(spot.key);
        this.spawn({x, z, y: surface, yaw: spot.yaw, key: spot.key});
        break;
      }
      if (!this.keys.has(spot.key) && loaded) this.tried.add(spot.key);
    }
  }

  /**
   * Query. The boat the ray from the eye hits within reach and in front of the first block that stops a body: {boat, t} or null. Plants, reeds and flowers
   * on the shore do not hide a boat (world.js firstSolidT); `blockT` replaces that distance when the caller has its own.
   */
  aim(eye, dir, blockT) {
    let best = null;
    for (const boat of this.list) {
      const t = rayHull(eye, dir, boat.state, boat.y);
      if (t !== null && t <= REACH && (!best || t < best.t)) best = {boat, t};
    }
    return best && best.t < (blockT ?? this.g.world.firstSolidT(eye, dir, best.t)) ? best : null;
  }

  /** Query. The hint line: how to row while riding, how to get in while aiming at a boat, else "". */
  hint() {
    if (this.riding) return ROW_HINT;
    const g = this.g, p = g.player;
    return this.aim(p.eye, p.dir) ? BOARD_HINT : "";
  }

  /**
   * Command. The use button (right click): sits in the boat under the crosshair; with a Rowboat in hand and water in reach, puts a boat on the water.
   * Returns whether it used the click.
   *
   * @param {object|null} target - block hit {t}
   * @param {number[]} eye @param {number[]} dir
   * @param {{key: string}|null} [held] - the item in hand
   */
  use(target, eye, dir, held = null) {
    if (this.riding) return false;
    const hit = this.aim(eye, dir);
    if (hit) { this.board(hit.boat); return true; }
    return held?.key === "rowboat" && this.place(eye, dir);
  }

  /**
   * Command. Puts a boat on the first water the ray meets (the item is used up outside creative mode). Says why when there is no room.
   * @returns {boolean} whether the click was used
   */
  place(eye, dir) {
    const g = this.g, p = g.player, idAt = (x, y, z) => Math.max(0, g.world.getBlock(x, y, z));
    for (let t = 0; t <= PLACE_REACH; t += PLACE_STEP) {
      const x = eye[0] + dir[0] * t, y = eye[1] + dir[1] * t, z = eye[2] + dir[2] * t;
      if (mediumAt(idAt, x, y, z) !== "water") continue;
      const surface = surfaceY(idAt, x, z, y, 1);
      if (surface === null) return false;
      const boat = this.spawn({x, z, y: surface, yaw: p.yaw});
      if (!boat.hullFree((a, b, c) => g.world.getBlock(a, b, c), x, z, p.yaw, surface)) { this.remove(boat); g.say("No room for a boat here"); return true; }
      if (p.mode !== "creative") g.inventory.takeOne(g.inventory.selected);
      g.sound("splash_plop", x, surface, z, {volume: DIP_VOLUME});
      return true;
    }
    return false;
  }

  /**
   * Command. A hit on an empty boat takes it back as a Rowboat item. Returns whether it used the click.
   */
  attack(eye, dir) {
    const hit = this.riding ? null : this.aim(eye, dir);
    if (!hit) return false;
    const {boat} = hit, st = boat.state;
    this.remove(boat);
    this.g.drop("rowboat", 1, st.x, boat.y + 0.5, st.z);
    this.g.sound("equip", st.x, boat.y, st.z, {volume: 0.4});
    return true;
  }

  /** Command. The player sits in a boat: pinned to its seat, no longer swimming. */
  board(boat) {
    const g = this.g, p = g.player;
    if (p.seat || p.locked) { g.say(p.seat ? "Get up first" : "Let go of what you are riding first"); return; } // a silent refusal looked like a boat that cannot be entered
    this.riding = boat; boat.rider = true; this.boardedFor = 0;
    p.boat = boat.id; p.swimming = false; p.underwater = false; p.inWater = false;
    this.pin(boat);
    g.sound("equip", boat.state.x, boat.y, boat.state.z, {volume: 0.4});
  }

  /** Command. Pins the player's body to the rider's seat. */
  pin(boat) {
    const p = this.g.player;
    p.locked = riderBody(boat.pose(), PLAYER.eye);
    p.standTall(); // a swimmer boards lying flat (eye 0.4 over the feet): sit upright, whatever the player did before
    Object.assign(p.body, p.locked, {vx: 0, vy: 0, vz: 0});
  }

  /**
   * Command. The rider climbs out: onto the shore if a standing place is within reach of the boat, else onto the water beside it (the player swims).
   * @param {boolean} announce - play the sound
   */
  exit(announce = true) {
    const boat = this.riding, g = this.g, p = g.player, st = boat.state, c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    const spot = EXIT_SPOTS.map(([a, b]) => [st.x + s * a + c * b, st.z + c * a - s * b])
      .map(([x, z]) => ({x, z, y: standingY(g.world, x, z, boat.y)})).find(o => o.y !== null);
    const [x, y, z] = spot ? [spot.x, spot.y, spot.z] : [st.x + c * EXIT_SPOTS[0][1], boat.y + 0.1, st.z - s * EXIT_SPOTS[0][1]];
    p.locked = null; p.boat = null; boat.rider = false; this.riding = null;
    p.teleport(x, y, z);
    if (announce) g.sound("equip", x, y, z, {volume: 0.3});
  }

  /** Command. One frame: boats near the player move; the rider's keys row; strokes make their splash, sound and wake. */
  update(dt) {
    const g = this.g, p = g.player, b = p.body;
    this.scanClock -= dt;
    if (this.scanClock <= 0) { this.scanClock = SCAN_PERIOD; this.adoptFound(); this.adoptCave(); }
    const l = g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z));
    this.light.sky = (l?.sky ?? 15) / 15; this.light.block = (l?.block ?? 0) / 15;
    for (const boat of this.list) {
      if (boat.puppet) continue; // another player moves it (net/things.js)
      if (boat !== this.riding && Math.hypot(boat.state.x - b.x, boat.state.z - b.z) > SIM_RADIUS) continue;
      const mine = boat === this.riding, cmd = mine ? this.commands(g.input) : IDLE;
      const out = boat.step(dt, g.world, cmd);
      boat.placeModel(dt, out.oars ?? IDLE_OARS, this.light.sky, this.light.block);
      this.effects(boat, out, dt);
    }
    if (this.riding) this.rideFrame(dt);
  }

  /** Query. The rowing command from the keys held: W/S forward, D/A turn (both of a pair cancel). */
  commands(input) {
    return {forward: (input.isDown("forward") ? 1 : 0) - (input.isDown("back") ? 1 : 0), turn: (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0)};
  }

  /** Command. The rider's frame: keep the player on the seat; Shift or death gets out. */
  rideFrame(dt) {
    const g = this.g, p = g.player, boat = this.riding;
    this.boardedFor += dt;
    this.pin(boat);
    if (p.dead) { this.exit(false); return; }
    if (this.boardedFor > BOARD_GRACE && g.input.wasPressed("sneak")) this.exit();
  }

  /** Command. What a step does to the world around it: the dip of the oars, the wake, the knock on the shore. */
  effects(boat, out, dt) {
    const g = this.g, st = boat.state, c = Math.cos(st.yaw), s = Math.sin(st.yaw), y = boat.y;
    if (out.knock > 0) g.sound("branch_creak", st.x, y, st.z, {volume: Math.min(1, out.knock / 4)});
    if (out.caught) {
      this.strokes++;
      g.sound("splash_plop", st.x, y, st.z, {volume: DIP_VOLUME});
      g.sound("swim", st.x, y, st.z, {volume: DIP_VOLUME * 0.5});
      if (this.strokes % CREAK_EVERY === 0) g.sound("bed_creak", st.x, y, st.z, {volume: CREAK_VOLUME});
      for (const side of [-1, 1]) {
        if ((side < 0 ? out.oars.left : out.oars.right) === 0) continue;
        const bx = st.x + c * side * BLADE_REACH - s * 0.2, bz = st.z - s * side * BLADE_REACH - c * 0.2;
        g.fx.water.splash(bx, y, bz, SPLASH_STRENGTH);
        g.fx.ripples.ring([bx, y, bz], {strength: 0.35, radius: 0.9, life: 1.0});
      }
    }
    if (boat.speed > WAKE_SPEED) {
      boat.wake = (boat.wake ?? 0) - dt;
      if (boat.wake <= 0) {
        boat.wake = WAKE_EVERY;
        g.fx.ripples.ring([st.x + s * HULL.length / 2, y, st.z + c * HULL.length / 2], {strength: WAKE_STRENGTH, radius: WAKE_RADIUS, life: 1.4});
      }
    }
  }

  /** Query. The saved state: every boat (position, heading, velocity), and the found boats already put on the water. */
  toJSON() {
    return {keys: [...this.keys], boats: this.list.map(b => ({id: b.id, key: b.key, x: b.state.x, y: b.y, z: b.state.z, yaw: b.state.yaw, vx: b.state.vx, vz: b.state.vz}))};
  }

  /** Command. Frees every boat and the group. */
  stop() {
    if (this.riding) { const p = this.g.player; p.locked = null; p.boat = null; this.riding = null; }
    for (const boat of this.list) disposeRowboat(boat.part);
    this.g.renderer.scene.remove(this.root);
    this.list = [];
  }
}

const IDLE = {forward: 0, turn: 0}, IDLE_OARS = {left: 0, right: 0};

/**
 * Query. The height a body can stand at near (x, z): the top of the highest block with a collision box within a block of `y`, with two free cells above it.
 *
 * @param {object} world - getBlock
 * @param {number} x @param {number} z @param {number} y - near this height
 * @returns {number|null}
 */
export function standingY(world, x, z, y) {
  const cx = Math.floor(x), cz = Math.floor(z), mid = Math.floor(y);
  const topOf = cy => { const boxes = collisionBoxes(Math.max(0, world.getBlock(cx, cy, cz))); return boxes ? cy + Math.max(...boxes.map(b => b[4])) / 16 : null; };
  for (let cy = mid + 1; cy >= mid - 1; cy--) {
    const top = topOf(cy);
    if (top === null || top < y - 1.2 || top > y + 1.2) continue;
    if (topOf(cy + 1) === null && topOf(cy + 2) === null) return top;
  }
  return null;
}
