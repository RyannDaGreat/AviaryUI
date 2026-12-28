/**
 * The fairground games of a park: ring toss, shooting gallery and whack-a-mole. Each game is a small object that lives while a park is near.
 * A right click on the stall's counter starts a round; while a round runs, a right click plays it (throws a ring, fires a pellet, whacks a
 * mole). A round ends by itself and drops a prize at the counter by score. Moving things are plain boxes in square pixels, in the stall's colours.
 *
 * The rules are pure functions (`ringLanding`, `prizeFor`, `boardCentre`, `stepMoles`); the classes only keep a round's state and the meshes.
 */
import * as THREE from "three";
import {rayBox} from "../vignettes/pick.js";

/** Round lengths in seconds for the timed games, rings in a round, and the time a finished round waits before the prize drops. */
export const ROUND = {gallery: 25, mole: 25, rings: 5, settle: 0.8};
/** Ring toss: the hole of a ring (a bottle top within this many blocks of where the ring lands is ringed), the flight time of a ring, the height of the bottle tops above the ground top. */
const RING = {reach: 0.42, flight: 0.45, topY: 4.0, size: 0.5};
/** Shooting gallery: board size, the rows' heights above the ground top, the speeds (blocks per second) and phases of the boards, and how long a hit board stays down. */
const BOARDS = [{y: 3.3, speed: 2.2, phase: 0, size: 1.1}, {y: 3.3, speed: 1.6, phase: 0.5, size: 1.1}, {y: 3.3, speed: 2.8, phase: 0.25, size: 1.1}, {y: 2.5, speed: 4.2, phase: 0.75, size: 0.6}];
const DOWN_TIME = 1.2;
/** How far from the counter a round can be played (blocks). */
const PLAY_REACH = 12;
/** Whack-a-mole: how long a mole stays up, the gap between pops, the box of a mole (half width, height) above the table top. */
const MOLE = {up: 1.1, gap: 0.75, half: 0.38, height: 0.85};
/** Prizes by game, best first: [score needed, item key, count]. */
export const PRIZES = {
  rings: [[5, "toy_bear", 1], [3, "toy_blocks", 1], [1, "gnome_coin", 1]],
  gallery: [[10, "toy_bear", 1], [6, "toy_blocks", 1], [3, "gnome_coin", 2]],
  mole: [[14, "toy_bear", 1], [9, "toy_blocks", 1], [5, "gnome_coin", 2]],
};
/** The colours of the boards and moles: red and cream like the stalls, oak brown for the moles. */
const COLOUR = {red: 0xb4352c, cream: 0xe9ddc0, brown: 0x6b4a2e, snout: 0xd8a98a, ring: 0xd9a441};

/**
 * Pure function. The prize of a score: the first row of the game's table whose score is reached, or null.
 *
 * @example prizeFor("rings", 4) // ["toy_blocks", 1]
 * @example prizeFor("mole", 2) // null
 */
export function prizeFor(game, score) {
  const row = PRIZES[game].find(([need]) => score >= need);
  return row ? [row[1], row[2]] : null;
}

/**
 * Pure function. Where a ray crosses a horizontal plane (in front of the origin), as [x, z], or null when it never does.
 *
 * @param {number[]} eye @param {number[]} dir @param {number} y - height of the plane
 *
 * @example ringLanding([0, 2, 0], [0, -0.5, -1], 1) // [0, -2]
 * @example ringLanding([0, 2, 0], [0, 0.5, -1], 1) // null (looking up)
 */
export function ringLanding(eye, dir, y) {
  if (dir[1] >= 0) return null;
  const t = (y - eye[1]) / dir[1];
  return t > 0 ? [eye[0] + dir[0] * t, eye[2] + dir[2] * t] : null;
}

/**
 * Pure function. The index of the bottle a ring that lands at a point goes over, or -1.
 *
 * @param {number[]} at - [x, z] @param {number[][]} bottles - [x, z] of each bottle top
 *
 * @example ringHit([5.1, 2.0], [[5.5, 1], [5.5, 2], [5.5, 3]], 0.42) // 1
 * @example ringHit([8, 2], [[5.5, 1]], 0.42) // -1
 */
export function ringHit(at, bottles, reach = RING.reach) {
  let best = -1, bestD = reach;
  bottles.forEach(([x, z], i) => { const d = Math.hypot(at[0] - x, at[1] - z); if (d < bestD) { bestD = d; best = i; } });
  return best;
}

/**
 * Pure function. Position of a board along its rail: a triangle wave between the two ends, so a board runs back and forth at a steady speed.
 *
 * @param {number} t - seconds @param {number} speed - blocks per second @param {number} phase - 0..1 of the whole back-and-forth at t = 0 @param {number} span - rail length
 * @returns {number} 0..span
 *
 * @example boardCentre(0, 2, 0, 8) // 0
 * @example boardCentre(5, 2, 0, 8) // 6
 * @example boardCentre(0, 2, 0.25, 8) // 4 (a quarter of the way round the back-and-forth)
 * @example boardCentre(0, 2, 0.5, 8) // 8
 */
export function boardCentre(t, speed, phase, span) {
  const u = ((t * speed + phase * 2 * span) % (2 * span) + 2 * span) % (2 * span);
  return u <= span ? u : 2 * span - u;
}

/**
 * Pure function. One step of the mole holes. `holes` is an array of {until} (seconds of the clock when the mole goes down; 0 = down) and
 * `clock` the time now. Returns the index of a mole to raise now (the pop is due and a free hole was picked by `pick` in 0..1), or -1.
 *
 * @param {{until: number}[]} holes @param {number} clock @param {number} nextAt - when the next pop is due @param {number} pick - a random number in [0, 1)
 *
 * @example stepMoles([{until: 0}, {until: 0}, {until: 0}], 5, 4.9, 0.5) // 1
 * @example stepMoles([{until: 0}], 1, 2, 0.5) // -1
 */
export function stepMoles(holes, clock, nextAt, pick) {
  if (clock < nextAt) return -1;
  const free = holes.map((h, i) => h.until <= clock ? i : -1).filter(i => i >= 0);
  return free.length ? free[Math.floor(pick * free.length)] : -1;
}

/** Command. A box mesh with one flat colour (square pixels: no shading needed, the games are lit by the park). */
const box = (sx, sy, sz, colour) => new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({color: colour}));

/** One round of a game at a stall. Subclasses fill in `begin`, `tick`, `click` and `dispose`. */
class Round {
  /**
   * @param {object} game - the Game (say, drop, renderer.scene, player)
   * @param {{game: string, x: number, z: number, half: number, back: number}} stall - local stall numbers (layout.js STALLS)
   * @param {number[]} origin - world position of the park's local (0, 0, 0): the ground top block
   */
  constructor(game, stall, origin) {
    this.g = game; this.stall = stall; this.O = origin;
    this.active = false; this.score = 0; this.clock = 0; this.endsAt = 0; this.finishAt = null;
    this.group = new THREE.Group(); this.g.renderer.scene.add(this.group);
  }

  /** Query. World position of a local park point. */
  at(x, y, z) { return [this.O[0] + x, this.O[1] + y, this.O[2] + z]; }

  /** Query. Whether a body (x, z) is within a round's reach of the stall: a running round is played only from near its counter. */
  near(body) { const [cx, , cz] = this.at(this.stall.x, 0, this.stall.z); return Math.hypot(cx - body.x, cz - body.z) <= PLAY_REACH; }

  /** Query. The counter's box (world lo and hi): what a right click starts a round on. */
  counterBox() {
    const {x, z, half} = this.stall;
    return {lo: this.at(x, 1, z - half + 1), hi: this.at(x + 1, 2, z + half)};
  }

  /** Command. Starts a round. */
  start() { this.active = true; this.score = 0; this.clock = 0; this.finishAt = null; this.begin(); }

  /** Command. Ends the round: says the score and drops the prize on the counter. */
  finish() {
    this.active = false; this.finishAt = null;
    const prize = prizeFor(this.stall.game, this.score), [cx, cy, cz] = this.at(this.stall.x + 0.5, 2.6, this.stall.z + 0.5);
    this.g.say(prize ? `Score ${this.score}. Prize: ${prize[0].replace(/_/g, " ")}` : `Score ${this.score}. No prize this time`);
    if (prize) this.g.drop(prize[0], prize[1], cx, cy, cz);
    this.end();
  }

  /** Command. One frame. */
  update(dt) {
    if (!this.active) { this.idle?.(dt); return; }
    this.clock += dt;
    this.tick(dt);
    if (this.finishAt === null && this.clock >= this.endsAt) this.finishAt = this.clock + ROUND.settle;
    if (this.finishAt !== null && this.clock >= this.finishAt) this.finish();
  }

  /** Command. A right click while a round runs. Returns true when it was used. */
  play(eye, dir) { return this.active && this.finishAt === null && this.click(eye, dir); }

  /** Command. Removes the meshes. */
  dispose() {
    this.g.renderer.scene.remove(this.group);
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  /** Hooks of the games (defaults do nothing). */
  begin() {} tick() {} click() { return false; } end() {}
}

/** Ring toss: five rings, thrown along the line of sight to the shelf of bottles. */
export class RingToss extends Round {
  constructor(game, stall, origin) {
    super(game, stall, origin);
    this.bottles = [-2, -1, 0, 1, 2].map(k => [origin[0] + stall.back + 2.5, origin[2] + stall.z + k + 0.5]);
    this.flying = []; this.left = 0; this.rest = [];
    this.endsAt = Infinity;
  }

  begin() {
    this.left = ROUND.rings; this.rest.forEach(m => this.group.remove(m)); this.rest = []; this.flying = [];
    this.g.say(`Ring toss: ${ROUND.rings} rings. Aim at a bottle and right click to throw`);
  }

  click(eye, dir) {
    if (this.left <= 0) return true;
    const land = ringLanding(eye, dir, this.O[1] + RING.topY);
    this.left--;
    const mesh = box(RING.size, 0.12, RING.size, COLOUR.ring);
    mesh.position.set(...eye); this.group.add(mesh);
    const to = land ?? [eye[0] + dir[0] * 8, eye[2] + dir[2] * 8], hit = land ? ringHit(land, this.bottles) : -1;
    this.flying.push({mesh, from: [...eye], to: [to[0], this.O[1] + (hit >= 0 ? RING.topY - 1.8 : 1.1), to[1]], t: 0, hit});
    return true;
  }

  tick(dt) {
    for (const r of [...this.flying]) {
      r.t += dt / RING.flight;
      const k = Math.min(1, r.t), arc = Math.sin(k * Math.PI) * 0.7;
      r.mesh.position.set(r.from[0] + (r.to[0] - r.from[0]) * k, r.from[1] + (r.to[1] - r.from[1]) * k + arc, r.from[2] + (r.to[2] - r.from[2]) * k);
      if (r.t >= 1) { this.flying.splice(this.flying.indexOf(r), 1); this.rest.push(r.mesh); if (r.hit >= 0) { this.score++; this.g.say(`Ringed a bottle! ${this.score} of ${ROUND.rings - this.left}`); } }
    }
    if (this.left <= 0 && !this.flying.length && this.endsAt === Infinity) this.endsAt = this.clock;
  }

  end() { this.endsAt = Infinity; }
}

/** Shooting gallery: boards run along a rail; a right click fires a pellet along the line of sight. */
export class Gallery extends Round {
  constructor(game, stall, origin) {
    super(game, stall, origin);
    this.endsAt = ROUND.gallery; this.span = (stall.half - 1) * 2 - 1;
    this.boards = BOARDS.map(b => {
      const mesh = box(b.size, b.size, 0.15, COLOUR.red), face = box(b.size * 0.45, b.size * 0.45, 0.17, COLOUR.cream);
      mesh.add(face); this.group.add(mesh);
      return {...b, mesh, downUntil: 0};
    });
    this.place();
  }

  /** Query. Where board `b` is now, in world coordinates [x, y, z]. */
  centre(b) { return this.at(this.stall.back + 1.5, b.y, this.stall.z - this.span / 2 + boardCentre(this.clock, b.speed, b.phase, this.span)); }

  /** Command. Moves the board meshes; a hit board lies flat. */
  place() {
    for (const b of this.boards) { const [x, y, z] = this.centre(b); b.mesh.position.set(x, y, z); b.mesh.rotation.x = this.clock < b.downUntil ? -Math.PI / 2 : 0; b.mesh.position.y = this.clock < b.downUntil ? this.O[1] + 2.3 : y; }
  }

  begin() { this.g.say(`Shooting gallery: ${ROUND.gallery} seconds. Right click fires`); for (const b of this.boards) b.downUntil = 0; }

  tick() { this.place(); }

  idle(dt) { this.clock += dt; this.place(); }

  click(eye, dir) {
    let best = null;
    for (const b of this.boards) {
      if (this.clock < b.downUntil) continue;
      const [x, y, z] = this.centre(b), h = b.size / 2, t = rayBox(eye, dir, [x - h, y - h, z - 0.2], [x + h, y + h, z + 0.2]);
      if (t !== null && (!best || t < best.t)) best = {b, t};
    }
    if (best) { best.b.downUntil = this.clock + DOWN_TIME; this.score += best.b.size < 1 ? 2 : 1; this.g.say(`Hit! Score ${this.score}`); }
    return true;
  }
}

/** Whack-a-mole: moles pop out of nine holes; a right click on one whacks it. */
export class Moles extends Round {
  constructor(game, stall, origin) {
    super(game, stall, origin);
    this.endsAt = ROUND.mole; this.nextAt = 0;
    this.holes = [];
    for (const dz of [-1, 0, 1]) for (const dx of [2, 3, 4]) {
      const mesh = box(MOLE.half * 2, MOLE.height, MOLE.half * 2, COLOUR.brown), snout = box(0.3, 0.2, 0.2, COLOUR.snout);
      snout.position.set(0, -0.05, -MOLE.half); mesh.add(snout); mesh.visible = false; this.group.add(mesh);
      this.holes.push({x: stall.back + dx + 0.5, z: stall.z + dz + 0.5, until: 0, mesh});
    }
  }

  begin() { this.g.say(`Whack-a-mole: ${ROUND.mole} seconds. Right click a mole`); this.nextAt = 0.4; for (const h of this.holes) { h.until = 0; h.mesh.visible = false; } }

  tick() {
    const i = stepMoles(this.holes, this.clock, this.nextAt, Math.random());
    if (i >= 0 && this.clock < this.endsAt) { this.holes[i].until = this.clock + MOLE.up; this.nextAt = this.clock + MOLE.gap * (0.6 + Math.random() * 0.8); }
    for (const h of this.holes) {
      const up = h.until > this.clock;
      h.mesh.visible = up;
      if (up) { const [x, y, z] = this.at(h.x, 2 + MOLE.height / 2, h.z); h.mesh.position.set(x, y, z); h.mesh.rotation.y = Math.PI / 2; }
    }
  }

  click(eye, dir) {
    let best = null;
    for (const h of this.holes) {
      if (h.until <= this.clock) continue;
      const [x, y, z] = this.at(h.x, 2 + MOLE.height / 2, h.z), a = MOLE.half + 0.15, t = rayBox(eye, dir, [x - a, y - MOLE.height / 2, z - a], [x + a, y + MOLE.height / 2, z + a]);
      if (t !== null && (!best || t < best.t)) best = {h, t};
    }
    if (best) { best.h.until = 0; best.h.mesh.visible = false; this.score++; this.g.say(`Whack! ${this.score}`); }
    return true;
  }
}

/** The round class of each game of layout.js STALLS. */
export const ROUNDS = {rings: RingToss, gallery: Gallery, mole: Moles};
