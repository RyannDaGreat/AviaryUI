/**
 * Sleds: the per-world manager. Put a Sled on the ground with right click, right click it to sit, and it slides down any slope: fast and loose on ice and
 * snow, dragging on grass and dirt, stopping on sand (slide.js has the numbers). W kicks along while it is slow, A and D steer, S brakes, Space jumps off
 * with the sled's speed, Shift gets out. A hit on an empty sled takes it back as an item. A sled left on a slope slides away by itself. A Toboggan is a longer sled
 * with two seats (model.js SHAPES): the player sits in front, and a friend dog or wolf that follows hops on behind (passenger.js) and hops off when the player does.
 *
 * The rider is pinned to the seat like any seat (`player.locked`, the way the Rowboat does it, boats/index.js), the runners hiss on the surface with the
 * footstep sound of the material, and snow flies off them.
 */
import * as THREE from "three";
import {Sled} from "./sled.js";
import {SHAPES, buildSled} from "./model.js";
import {pickPassenger} from "./passenger.js";
import {groundAt} from "./ground.js";
import {rayHull, standingY} from "../boats/index.js";
import {PLAYER} from "../player.js";
import {stepSound} from "../sound/footsteps.js";

/** Sleds within this many blocks of the player are simulated (the world around them is loaded there). */
export const SIM_RADIUS = 80;
/** How far the player reaches to a sled (blocks). */
const REACH = 4.5;
/** Lowest and highest point of a sled's aiming box over the ground (blocks). */
const AIM_LOW = 0, AIM_HIGH = 0.45;
/** The kind each item puts down ("sled" puts down a sled, "toboggan" a toboggan). */
const KIND_OF_ITEM = Object.fromEntries(Object.entries(SHAPES).map(([kind, shape]) => [shape.item, kind]));
/** Query. A sled's box for aiming: half width, lowest and highest point over the ground, half length (the rope is not part of it). */
const aimBox = shape => ({hw: shape.width / 2, lo: AIM_LOW, hi: AIM_HIGH, hl: shape.length / 2});
/** Seconds after boarding before Shift or Space lets go again (the click that boarded must not get you out at once). */
const BOARD_GRACE = 0.4;
/** How far past the edge of the sled (blocks) a rider gets off, and how much further out the second try beside it is. */
const EXIT_GAP = 0.8, EXIT_FAR = 1.65;
/**
 * Pure function. Where a rider gets off a sled of a shape: offsets [along, across] from the middle (blocks) tried in this order, the sides first, then the ends, then further out.
 *
 * @param {{width: number, length: number}} shape
 * @returns {number[][]}
 *
 * @example exitSpots({width: 0.7, length: 1.7})[0] // [0, 1.15]: beside the sled
 * @example exitSpots({width: 0.85, length: 2.7})[2] // [-2.15, 0]: a toboggan is longer, so the end spots are further out
 */
export const exitSpots = shape => {
  const side = shape.width / 2 + EXIT_GAP, end = shape.length / 2 + EXIT_GAP;
  return [[0, side], [0, -side], [-end, 0], [end, 0], [0, side + EXIT_FAR / 2], [0, -side - EXIT_FAR / 2]];
};
/** Jumping off keeps this share of the sled's speed and hops up at BAIL_HOP (blocks per second). */
const BAIL_KEEP = 0.8, BAIL_HOP = 5;
/** A rider falling faster than this (blocks per second) off a high ledge is thrown clear, so the fall is the player's own (fall damage included). */
const THROWN_FALL_SPEED = 14;
/** Sound of the runners: seconds between hisses at the speed SOUND_SPEED (the interval shrinks as it goes faster), how much louder than a footstep at that speed, and the pitch (lower than a footstep). */
const HISS_EVERY = 0.3, SOUND_SPEED = 6, HISS_GAIN = 1.4, HISS_PITCH = 0.7;
/** Spray: seconds between puffs, the lowest speed that throws snow, and the puff's number, speed, size, life and gravity. */
const SPRAY_EVERY = 0.07, SPRAY_SPEED = 3, SPRAY = {count: 3, speed: 1.4, size: 0.08, life: 0.5, gravity: 7};
/** Colour of spray (r, g, b 0..1) by surface material: snow and ice throw white, the rest throws nothing. */
const SPRAY_COLOUR = {snow: [0.95, 0.97, 1], ice: [0.85, 0.93, 1]};
/** Placing: the ray looks this far (blocks) for the top of a block. */
const PLACE_REACH = 5;
export const RIDE_HINT = "W kicks, A and D steer, S brakes, Space bails, Shift gets out", BOARD_HINT = "Right click to sit on the sled";

const IDLE = {forward: 0, turn: 0};

export class Sleds {
  /**
   * @param {object} game
   * @param {{sleds?: object[]}|null} spec - saved state (toJSON)
   */
  constructor(game, spec) {
    this.g = game;
    this.root = new THREE.Group();
    game.renderer.scene.add(this.root);
    this.list = []; this.riding = null; this.passenger = null; this.boardedFor = 0; this.hissClock = 0; this.sprayClock = 0;
    this.light = {sky: 1, block: 0};
    for (const s of spec?.sleds ?? []) this.spawn(s);
  }

  /** Command. Puts a sled in the world. @returns {Sled} */
  spawn(spec) {
    const sled = new Sled(spec, buildSled(spec.kind ?? "sled"));
    this.list.push(sled);
    this.root.add(sled.part.group);
    return sled;
  }

  /** Command. Takes a sled out of the world (the model is freed). */
  remove(sled) {
    if (this.riding === sled) this.exit({announce: false});
    this.list.splice(this.list.indexOf(sled), 1);
    this.root.remove(sled.part.group);
    sled.part.group.traverse(o => o.geometry?.dispose());
  }

  /** Query. The sled the ray from the eye hits within reach and in front of the first block that stops a body (plants hide nothing, world.js firstSolidT): {sled, t} or null. */
  aim(eye, dir) {
    let best = null;
    for (const sled of this.list) {
      if (Math.hypot(sled.state.x - eye[0], sled.state.z - eye[2]) > REACH + sled.shape.length) continue;
      const t = rayHull(eye, dir, sled.state, sled.y, aimBox(sled.shape));
      if (t !== null && t <= REACH && (!best || t < best.t)) best = {sled, t};
    }
    return best && best.t < this.g.world.firstSolidT(eye, dir, best.t) ? best : null;
  }

  /** Query. The hint line: how to ride while riding, how to get on while aiming at a sled, else "". */
  hint() {
    if (this.riding) return RIDE_HINT;
    const p = this.g.player;
    return this.aim(p.eye, p.dir) ? BOARD_HINT : "";
  }

  /**
   * Command. The use button (right click): sits on the sled under the crosshair; with a Sled in hand and the top of a block in reach, puts the sled down.
   * While riding the click is used up (nothing else happens). Returns whether it used the click.
   *
   * @param {object|null} target - block hit {x, y, z, ny, t}
   * @param {number[]} eye @param {number[]} dir
   * @param {{key: string}|null} [held] - the item in hand
   */
  use(target, eye, dir, held = null) {
    if (this.riding) return true;
    const hit = this.aim(eye, dir);
    if (hit) { this.board(hit.sled); return true; }
    return KIND_OF_ITEM[held?.key] !== undefined && this.place(target, eye, dir, KIND_OF_ITEM[held.key]);
  }

  /**
   * Command. Puts a sled of a kind on the top of the block under the crosshair (the item is used up outside creative mode). Says why when there is no room.
   * @param {"sled"|"toboggan"} kind
   * @returns {boolean} whether the click was used
   */
  place(target, eye, dir, kind) {
    const g = this.g, p = g.player;
    if (!target || target.ny !== 1 || target.t > PLACE_REACH) return false;
    const x = eye[0] + dir[0] * target.t, z = eye[2] + dir[2] * target.t, ground = groundAt(g.world, x, z, target.y + 0.5);
    if (!ground || ground.wet || ground.unloaded) { g.say(`A ${kind} needs dry ground`); return true; }
    this.spawn({x, y: ground.top, z, yaw: p.yaw, kind});
    if (p.mode !== "creative") g.inventory.takeOne(g.inventory.selected);
    g.sound("equip", x, ground.top, z, {volume: 0.4});
    return true;
  }

  /**
   * Command. A hit on an empty sled takes it back as the item of its kind. Returns whether it used the click.
   */
  attack(eye, dir) {
    const hit = this.riding ? null : this.aim(eye, dir);
    if (!hit) return false;
    const {sled} = hit, st = sled.state;
    this.remove(sled);
    this.g.drop(sled.shape.item, 1, st.x, sled.y + 0.5, st.z);
    this.g.sound("equip", st.x, sled.y, st.z, {volume: 0.4});
    return true;
  }

  /** Command. The player sits on a sled: pinned to its seat, no longer swimming. */
  board(sled) {
    const g = this.g, p = g.player;
    if (p.seat || p.locked) { g.say(p.seat ? "Get up first" : "Let go of what you are riding first"); return; }
    this.riding = sled; sled.rider = true; this.boardedFor = 0; this.hissClock = 0; this.sprayClock = 0;
    p.swimming = false; p.underwater = false; p.inWater = false;
    this.pin(sled);
    g.sound("equip", sled.state.x, sled.y, sled.state.z, {volume: 0.4});
    this.takePassenger(sled);
  }

  /** Command. Pins the player's body to the rider's seat. */
  pin(sled) {
    const p = this.g.player, [x, y, z] = sled.seatPosition();
    p.locked = {x, y: y + sled.shape.seatEye - PLAYER.eye, z};
    Object.assign(p.body, p.locked, {vx: 0, vy: 0, vz: 0});
  }

  /** Command. A toboggan takes a friend along: the nearest following dog or wolf hops on the second seat (passenger.js). A sled has no second seat. */
  takePassenger(sled) {
    if (sled.shape.seats.length < 2) return;
    const m = pickPassenger(this.g.mobs.list, sled.state);
    if (!m) return;
    m.ridden = true; this.passenger = m;
    this.g.say(`${m.name ?? "Your friend"} hops on behind you`);
  }

  /** Command. The passenger's frame: sits on the second seat, faces forward, rides the sled's heading. A passenger that was removed meanwhile is forgotten. */
  seatPassenger(sled, dt) {
    const m = this.passenger;
    if (!m) return;
    if (m.removed) { this.passenger = null; return; }
    const [x, y, z] = sled.seatPosition(1);
    Object.assign(m.body, {x, y, z, vx: 0, vy: 0, vz: 0});
    m.yaw = sled.state.yaw; m.speedNow = 0; m.sitting = true;
    this.g.mobs.animate(m, dt);
  }

  /** Command. The passenger hops off at a standing place (the player's own spot is taken, so the next one), and follows the player again. */
  dropPassenger(spot) {
    const m = this.passenger;
    if (!m) return;
    this.passenger = null;
    m.ridden = false; m.sitting = false; m.state = "idle"; m.timer = 0;
    if (spot) Object.assign(m.body, {x: spot.x, y: spot.y, z: spot.z});
  }

  /**
   * Command. The rider gets off: beside the sled where a standing place is within reach, else on the sled's own spot. Jumping off (`bail`) keeps most of the
   * sled's speed and hops.
   * @param {{announce?: boolean, bail?: boolean}} [how] - announce: play the sound
   */
  exit({announce = true, bail = false} = {}) {
    const sled = this.riding, g = this.g, p = g.player, st = sled.state, c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    const spots = exitSpots(sled.shape).map(([a, b]) => [st.x + s * a + c * b, st.z + c * a - s * b])
      .map(([x, z]) => ({x, z, y: standingY(g.world, x, z, sled.y)})).filter(o => o.y !== null), spot = spots[0];
    const [x, y, z] = spot ? [spot.x, spot.y, spot.z] : [st.x, sled.y + 0.1, st.z];
    p.locked = null; sled.rider = false; this.riding = null;
    p.teleport(x, y, z);
    this.dropPassenger(spots[1] ?? spot);
    if (bail) p.push(st.vx * BAIL_KEEP, BAIL_HOP, st.vz * BAIL_KEEP);
    if (announce) g.sound("equip", x, y, z, {volume: 0.3});
  }

  /** Command. One frame: sleds near the player move; the rider's keys steer; runners hiss and throw snow. */
  update(dt) {
    const g = this.g, b = g.player.body;
    if (this.list.length === 0) return;
    const l = g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z));
    this.light.sky = (l?.sky ?? 15) / 15; this.light.block = (l?.block ?? 0) / 15;
    for (const sled of this.list) {
      if (sled.puppet) continue; // another player moves it (net/things.js)
      if (sled !== this.riding && Math.hypot(sled.state.x - b.x, sled.state.z - b.z) > SIM_RADIUS) continue;
      if (!sled.awake()) { sled.rest -= dt; continue; }
      const mine = sled === this.riding, out = sled.step(dt, g.world, mine ? this.commands(g.input) : IDLE);
      sled.placeModel(this.light.sky, this.light.block);
      if (mine) { this.effects(sled, out, dt); this.seatPassenger(sled, dt); }
      else if (out.knock > 0) g.sound(`step_${out.material}`, sled.state.x, sled.y, sled.state.z, {volume: Math.min(1, out.knock / 8)});
    }
    if (this.riding) this.rideFrame(dt);
  }

  /** Query. The steering command from the keys held: W/S forward and brake, D/A turn (both of a pair cancel). */
  commands(input) {
    return {forward: (input.isDown("forward") ? 1 : 0) - (input.isDown("back") ? 1 : 0), turn: (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0)};
  }

  /** Command. The rider's frame: keep the player on the seat; Shift or Space gets off; death or a long fall throws the rider clear. */
  rideFrame(dt) {
    const g = this.g, p = g.player, sled = this.riding;
    this.boardedFor += dt;
    this.pin(sled);
    if (p.dead) { this.exit({announce: false}); return; }
    if (sled.airborne && -sled.vy > THROWN_FALL_SPEED) { this.exit({announce: false, bail: true}); return; }
    if (this.boardedFor <= BOARD_GRACE) return;
    if (g.input.wasPressed("sneak")) this.exit();
    else if (g.input.wasPressed("jump")) this.exit({bail: true});
  }

  /** Command. What the ride does to the world: the hiss of the runners (the footstep of the surface, lower and by speed), snow thrown up, a landing, a knock on a wall. */
  effects(sled, out, dt) {
    const g = this.g, st = sled.state, speed = sled.speed;
    if (out.knock > 0) g.sound(`step_${out.material}`, st.x, sled.y, st.z, {volume: Math.min(1, out.knock / 8)});
    if (out.landed > 0) g.sound(`land_${out.material}`, st.x, sled.y, st.z, {volume: Math.min(1, out.landed / 12)});
    if (sled.airborne || speed < 0.5) return;
    this.hissClock -= dt;
    if (this.hissClock <= 0) {
      this.hissClock = HISS_EVERY * SOUND_SPEED / Math.max(speed, SOUND_SPEED / 2);
      const s = stepSound(out.material, {sprint: false, sneak: false, foot: 0, u: 0.5});
      g.sound(s.name, st.x, sled.y, st.z, {volume: s.volume * Math.min(1, speed / SOUND_SPEED) * HISS_GAIN, pitch: s.pitch * HISS_PITCH});
    }
    const colour = SPRAY_COLOUR[out.material];
    this.sprayClock -= dt;
    if (colour && speed > SPRAY_SPEED && this.sprayClock <= 0) {
      this.sprayClock = SPRAY_EVERY;
      g.particles.burst([st.x, sled.y + 0.1, st.z], colour, SPRAY.count, SPRAY.speed, SPRAY.size, SPRAY.life, SPRAY.gravity);
    }
  }

  /** Query. The saved state: every sled (position, heading, velocity). */
  toJSON() { return {sleds: this.list.map(s => s.toJSON())}; }

  /** Command. Frees every sled and the group. */
  stop() {
    if (this.riding) { this.g.player.locked = null; this.riding = null; }
    this.dropPassenger(null);
    for (const sled of this.list) sled.part.group.traverse(o => o.geometry?.dispose());
    this.g.renderer.scene.remove(this.root);
    this.list = [];
  }
}
