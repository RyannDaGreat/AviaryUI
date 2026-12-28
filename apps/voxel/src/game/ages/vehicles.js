/**
 * Rideable contraptions: a car that follows a path (rails, a wire, a shaft) and carries the player. A car is a real object in the
 * world: a small mesh, a position, a rider. Used by the Kettle tram and sub and the Greatbough lift.
 */
import * as THREE from "three";
import {skyState} from "../render.js";
import {PLAYER} from "../player.js";
import {skin, repeatPerMetre} from "./cartextures.js";
import {metalizeBasic, setBasicMetal} from "../shaders/metalbasic.js";

/** What the car of the Ages is made of: a painted steel body when the car has a skin, wood otherwise (chipped paint shows bare metal in the block shader; here a soft sheen), brass trim, plain steel underside. */
const VEHICLE_BODY_METAL = "painted", VEHICLE_TRIM_METAL = "brass", VEHICLE_UNDER_METAL = "steel";

/** The player's feet sit this far above the car floor. */
const FLOOR_OFFSET = 0.05;
/** A car is never drawn darker than this share of full colour. */
const MIN_BRIGHTNESS = 0.3;
/** Car build, in metres: wall thickness, deck thickness, the height of a wall as a share of the body height, the rail on top of it, the posts and bars of a cage, how far apart its bars stand, the roof. */
const WALL = 0.1, DECK = 0.14, WALL_SHARE = 0.55, RAIL_HEIGHT = 0.12, POST = 0.1, BAR = 0.05, BAR_GAP = 0.42, ROOF = 0.1, ROOF_OVERHANG = 0.12;
/** A car at least this tall (metres) is a cage: bars up to a roof and a lantern. A lower car is open (the rider's eyes are above it). */
const CAGE_MIN_HEIGHT = 2.5, WALL_MAX = 1.1; // WALL_MAX: a wall stays below the rider's eyes
/** The skirt under the deck, the wheel radius and thickness, and the lantern of a cage (size, colour). */
const SKIRT = 0.35, WHEEL_RADIUS = 0.17, WHEEL_WIDTH = 0.1, LANTERN = 0.28, LANTERN_COLOUR = "#ffcf6a";
/** Seconds a car takes to reach full speed from rest and to slow into the end of its path. */
const EASE_SECONDS = 0.8;

/**
 * Pure function. Cumulative length along a polyline.
 *
 * @param {number[][]} pts - [[x, y, z], ...]
 * @returns {number[]} distance of each point from the start
 *
 * @example cumulative([[0, 0, 0], [3, 4, 0], [3, 4, 5]]) // [0, 5, 10]
 */
export function cumulative(pts) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  return out;
}

/**
 * Pure function. Point and heading at a distance along a polyline (clamped to its ends).
 *
 * @param {number[][]} pts @param {number[]} cum - from `cumulative`
 * @param {number} s - distance
 * @returns {{p: number[], dir: number[]}} position [x, y, z] and unit direction of the segment
 *
 * @example pointAlong([[0, 0, 0], [10, 0, 0]], [0, 10], 4).p // [4, 0, 0]
 */
export function pointAlong(pts, cum, s) {
  const d = Math.max(0, Math.min(cum[cum.length - 1], s));
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const a = pts[i - 1], b = pts[i], len = cum[i] - cum[i - 1] || 1, k = (d - cum[i - 1]) / len;
  return {p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len]};
}

export class RailCar {
  /**
   * @param {object} game - the Game
   * @param {object} o
   * @param {number[][]} o.path - points the car runs through; the car stands at the first at the start
   * @param {number} o.speed - cruising speed, blocks per second
   * @param {number[]} o.size - [width, height, length] of the body
   * @param {string} o.color @param {string} o.trim - body and trim colours
   * @param {boolean} [o.sealed] - rider breathes (a sub): breath is refilled while riding underwater
   * @param {"planks"|"metal"} [o.skin] - the body skin (ages/cartextures.js): boards (default) or riveted painted steel
   * @param {boolean} [o.faceTravel] - the rider's view turns to the direction of travel at the start
   */
  constructor(game, o) {
    this.g = game; this.o = o; this.path = o.path; this.cum = cumulative(o.path); this.length = this.cum[this.cum.length - 1];
    this.s = 0; this.v = 0; this.target = 0; this.riding = false; this.onArrive = null; this.moving = false;
    this.group = new THREE.Group();
    const [w, h, l] = o.size, mat = (kind, hex, metal) => { const m = metalizeBasic(new THREE.MeshBasicMaterial({map: skin(kind, hex)})); setBasicMetal(m, metal); return m; };
    const body = mat(o.skin ?? "planks", o.color, o.skin ? VEHICLE_BODY_METAL : "none"), trim = mat("brass", o.trim, VEHICLE_TRIM_METAL), under = mat("metal", "#4a4f58", VEHICLE_UNDER_METAL);
    this.materials = [body, trim, under].map(m => [m, new THREE.Color(1, 1, 1)]); // brightness scales a white colour: the skin carries the hue
    const box = (m, sx, sy, sz, px, py, pz) => { const g = repeatPerMetre(new THREE.BoxGeometry(sx, sy, sz), sx, sy, sz), mesh = new THREE.Mesh(g, m); mesh.position.set(px, py, pz); this.group.add(mesh); };
    const wall = Math.min(h * WALL_SHARE, WALL_MAX), cage = h >= CAGE_MIN_HEIGHT;
    box(body, w, DECK, l, 0, -DECK / 2, 0);                                  // the deck the rider stands on
    box(under, w * 0.9, SKIRT, l * 0.9, 0, -DECK - SKIRT / 2, 0);            // the skirt under it
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // four wheels
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 10).rotateZ(Math.PI / 2), under);
      wheel.position.set(sx * (w * 0.45 + WHEEL_WIDTH / 2), -DECK - SKIRT + WHEEL_RADIUS, sz * l * 0.32); this.group.add(wheel);
    }
    for (const sx of [-1, 1]) box(body, WALL, wall, l, sx * (w - WALL) / 2, wall / 2, 0);        // the two long walls
    for (const sz of [-1, 1]) box(body, w - 2 * WALL, wall, WALL, 0, wall / 2, sz * (l - WALL) / 2); // the two end walls
    for (const sx of [-1, 1]) box(trim, WALL + 0.06, RAIL_HEIGHT, l + 0.06, sx * (w - WALL) / 2, wall + RAIL_HEIGHT / 2, 0); // a rail along the top of each wall
    for (const sz of [-1, 1]) box(trim, w + 0.06, RAIL_HEIGHT, WALL + 0.06, 0, wall + RAIL_HEIGHT / 2, sz * (l - WALL) / 2);
    box(trim, w + 0.1, 0.1, l + 0.1, 0, 0.05, 0);                                              // a band round the foot of the walls
    if (cage) {
      const top = h, bars = Math.floor(l / BAR_GAP);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(trim, POST, top - wall, POST, sx * (w - POST) / 2, (top + wall) / 2, sz * (l - POST) / 2); // corner posts
      for (const sx of [-1, 1]) for (let i = 1; i < bars; i++) box(under, BAR, top - wall, BAR, sx * (w - BAR) / 2, (top + wall) / 2, -l / 2 + i * l / bars); // bars along the long sides
      for (const sz of [-1, 1]) for (let i = 1; i < Math.floor(w / BAR_GAP); i++) box(under, BAR, top - wall, BAR, -w / 2 + i * w / Math.floor(w / BAR_GAP), (top + wall) / 2, sz * (l - BAR) / 2); // and the ends
      for (const sx of [-1, 1]) box(trim, POST, POST, l, sx * (w - POST) / 2, top, 0);          // the frame under the roof
      for (const sz of [-1, 1]) box(trim, w, POST, POST, 0, top, sz * (l - POST) / 2);
      box(body, w + ROOF_OVERHANG, ROOF, l + ROOF_OVERHANG, 0, top + ROOF / 2 + POST / 2, 0);   // the roof
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(LANTERN, LANTERN, LANTERN), new THREE.MeshBasicMaterial({color: LANTERN_COLOUR})); // a lantern: always lit, never shaded
      lamp.position.set(0, top - LANTERN / 2 - POST / 2, 0); this.group.add(lamp); this.lamp = lamp;
    }
    this.place();
    game.renderer.scene.add(this.group);
  }

  /** Command. Sends the car to a distance along the path; it eases in and out. */
  goto(s, onArrive) { this.target = Math.max(0, Math.min(this.length, s)); this.onArrive = onArrive ?? null; this.moving = true; }

  /** Command. Puts the player in the car. */
  board() {
    const p = this.g.player;
    this.riding = true;
    const {p: pos} = pointAlong(this.path, this.cum, this.s);
    p.locked = {x: pos[0], y: pos[1] + FLOOR_OFFSET, z: pos[2]};
    p.seat = null;
  }

  /** Command. Lets the player out (locked off); optionally pushes the player to a spot. */
  unboard(to) {
    const p = this.g.player;
    this.riding = false; p.locked = null;
    if (to) p.teleport(to[0], to[1], to[2]);
  }

  /** Command. Moves the mesh (and the rider) to the car's place. */
  place() {
    const {p, dir} = pointAlong(this.path, this.cum, this.s);
    this.group.position.set(p[0], p[1], p[2]);
    this.group.rotation.y = Math.atan2(-dir[0], -dir[2]);
    if (this.riding) this.g.player.locked = {x: p[0], y: p[1] + FLOOR_OFFSET, z: p[2]};
    return p;
  }

  /** Command. One step: moves toward the target, shades the mesh by the light, fires `onArrive` when it stops. */
  update(dt) {
    if (this.moving) {
      const dist = this.target - this.s, dir = Math.sign(dist);
      const brake = Math.min(1, Math.abs(dist) / (this.o.speed * EASE_SECONDS * 0.5 + 1e-6));
      const want = dir * this.o.speed * Math.max(0.15, brake);
      this.v += (want - this.v) * Math.min(1, dt / (EASE_SECONDS * 0.3));
      const step = this.v * dt;
      if (Math.abs(step) >= Math.abs(dist)) { this.s = this.target; this.v = 0; this.moving = false; const fn = this.onArrive; this.onArrive = null; this.place(); fn?.(); }
      else this.s += step;
    }
    const p = this.place(), l = this.g.world.getLight(Math.floor(p[0]), Math.floor(p[1] + 1), Math.floor(p[2])), day = skyState(this.g.timeOfDay).day;
    const bright = Math.min(1, Math.max(MIN_BRIGHTNESS, l.sky / 15 * (0.3 + 0.7 * day), l.block / 15));
    for (const [mat, base] of this.materials) mat.color.copy(base).multiplyScalar(bright);
    if (this.riding && this.o.sealed) this.g.player.breath = PLAYER.maxBreath;
  }

  /** Command. Removes the mesh (the car stops existing). */
  dispose() {
    if (this.riding) this.g.player.locked = null;
    this.g.renderer.scene.remove(this.group);
    this.group.traverse(o => { o.geometry?.dispose(); });
    for (const [mat] of this.materials) mat.dispose();
    this.lamp?.material.dispose(); // the skins are shared and stay
  }
}
