/**
 * Thrown Buddyballs: the ball model, its flight, and what happens where it lands.
 *  - An empty ball that hits a creature draws it in (the creature shrinks into the ball in a flash), drops to the ground and shakes up to three
 *    times; then it clicks shut (caught) or bursts (the creature breaks free, angry). An empty ball that hits nothing lies on the ground as an
 *    item, to be picked up again.
 *  - A full ball (design C) opens where it lands and the Buddy comes out.
 * The runtime (runtime.js) owns one `Balls` and is told about the outcomes through callbacks.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {mobMaterial, cellLight} from "../shaders/mob.js";
import {moveBody} from "../physics.js";
import {BALLS, FULL_LOOK, SHAKES, catchChance, shakesPassed, STUN_BONUS, BACK_BONUS} from "./rules.js";
import {angleDiff} from "../enemies/kit.js";
import {buddyOf} from "../bestiary/schema.js";

/** Throw: speed (blocks/s) along the view, extra lift (blocks/s), gravity (blocks/s^2), and where it leaves the eye (blocks forward, down). */
export const THROW = {speed: 17, lift: 2.5, gravity: 22, forward: 0.5, down: 0.25};
/** Size of the ball's body (blocks); its collision box is the same cube. */
const BALL_SIZE = 0.28;
/** Seconds a flying ball lives before it drops where it is. */
const FLIGHT_LIFE = 5;
/** Least light of a ball (0..1), so it stays visible in the dark. */
const BALL_LEAST_LIGHT = 0.25;
/** Capture timing (seconds): the creature is drawn in, the ball falls, each shake, the pause before the result. */
const DRAW_TIME = 0.45, SHAKE_TIME = 0.75, SETTLE_TIME = 0.35, RESULT_PAUSE = 0.3;
/** Wobble of a shake (radians) and how fast it rocks (radians per second of the shake). */
const WOBBLE = 0.55, WOBBLE_RATE = Math.PI * 2 / SHAKE_TIME;
/** A creature that breaks free stays angry this long (seconds), so it fights back (it resists). */
const ANGRY_TIME = 10, FLEE_TIME = 5;
/** A back throw counts when the ball comes from within this angle (radians) of straight behind the creature. */
const BACK_CONE = 1.2;

/**
 * Command (allocates meshes). A Buddyball model: a stepped, ribbed seed pod in the shell colour that narrows to a tip below, a wide cap on top
 * in the cap colour, and a stem on the cap (lit when full).
 * @param {number} tier - index of BALLS, or -1 for a full ball
 * @returns {{group: THREE.Group, material: THREE.ShaderMaterial}}
 */
export function ballModel(tier) {
  const look = tier >= 0 ? BALLS[tier] : FULL_LOOK;
  const material = mobMaterial(), group = new THREE.Group(), s = BALL_SIZE;
  const box = (size, at, hex) => { const m = new THREE.Mesh(shadedBox(size, hex, false), material); m.position.set(...at); group.add(m); };
  const rib = "#" + new THREE.Color(look.shell).multiplyScalar(0.72).getHexString();
  box([s, s * 0.5, s], [0, -s * 0.05, 0], look.shell); // the pod
  box([s * 0.12, s * 0.5, s * 1.02], [0, -s * 0.05, 0], rib); // ribs, front to back and side to side
  box([s * 1.02, s * 0.5, s * 0.12], [0, -s * 0.05, 0], rib);
  box([s * 0.7, s * 0.16, s * 0.7], [0, -s * 0.37, 0], look.shell);
  box([s * 0.3, s * 0.12, s * 0.3], [0, -s * 0.51, 0], rib); // the tip
  box([s * 1.12, s * 0.22, s * 1.12], [0, s * 0.3, 0], look.cap); // the cap, wider than the pod
  box([s * 0.7, s * 0.1, s * 0.7], [0, s * 0.46, 0], look.cap);
  box([s * 0.14, s * 0.2, s * 0.14], [0, s * 0.6, 0], tier >= 0 ? "#6a4a2a" : "#ffe27a"); // the stem
  return {group, material};
}

/**
 * Pure function. The catch bonus of a throw: the ball tier, a stunned creature, a throw from behind a creature that fights no one.
 *
 * @param {number} tier - index of BALLS
 * @param {{stunned: number, yaw: number, provoked: number, state: string}} m - the creature
 * @param {number} fromYaw - heading (yaw) the ball flies in
 * @returns {number}
 * @example throwBonus(0, {stunned: 0, yaw: 0, provoked: 0}, 0) // 1.5 (from straight behind: the ball flies the way it faces)
 * @example throwBonus(1, {stunned: 1, yaw: 0, provoked: 5}, Math.PI) // 2.25 (copper, stunned, face to face)
 */
export function throwBonus(tier, m, fromYaw) {
  const behind = Math.abs(angleDiff(fromYaw, m.yaw)) < BACK_CONE && !(m.provoked > 0);
  return BALLS[tier].bonus * (m.stunned > 0 ? STUN_BONUS : 1) * (behind ? BACK_BONUS : 1);
}

/** Query (memoized by kind). A creature's own catch rate, 0..1 (bestiary/schema.js `buddyOf`: lower for rarer kinds). */
const catchOf = (() => {
  const memo = new Map();
  return m => { if (!memo.has(m.kind)) memo.set(m.kind, buddyOf(m.kind, m.def).catch); return memo.get(m.kind); };
})();

/** Query. The chance (0..1) that a ball of a tier, thrown from a heading (yaw), catches a creature as it is now (rules.js catchChance). */
export const chanceOf = (m, tier, fromYaw) => catchChance({health: m.health, maxHealth: m.def.health, base: catchOf(m), boss: !!m.def.boss, bonus: throwBonus(tier, m, fromYaw)});

export class Balls {
  /**
   * @param {object} game
   * @param {object} on - {caught(mob, at), freed(mob), landed(ball, at) (a full ball came down), missed(tier, at) (an empty ball on the ground), refused(mob, tier, at, why)}
   */
  constructor(game, on) {
    this.g = game; this.on = on;
    this.list = [];
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
  }

  /**
   * Command. Throws a ball from the player's eye along the view.
   * @param {{tier: number, full?: {id: number}}} what - an empty ball of a tier, or a full ball (its Buddy's number)
   */
  throw(what) {
    const p = this.g.player, e = p.eye, d = p.dir, model = ballModel(what.full ? -1 : what.tier);
    const body = {x: e[0] + d[0] * THROW.forward, y: e[1] - THROW.down, z: e[2] + d[2] * THROW.forward, w: BALL_SIZE, h: BALL_SIZE, vx: d[0] * THROW.speed, vy: d[1] * THROW.speed + THROW.lift, vz: d[2] * THROW.speed, onGround: false};
    this.group.add(model.group);
    this.list.push({...what, model, body, age: 0, phase: "fly", spin: 0, yaw: p.yaw});
    this.g.sound("buddy_throw", body.x, body.y, body.z);
  }

  /** Query. Whether a ball is busy with a creature (so it is not caught twice). */
  holds(mob) { return this.list.some(b => b.mob === mob); }

  /** Command. One step of every ball. */
  update(dt) {
    for (const b of [...this.list]) {
      b.age += dt;
      if (b.phase === "fly") this.fly(b, dt);
      else this.capture(b, dt);
      const l = this.g.world.getLight(Math.floor(b.body.x), Math.floor(b.body.y + 0.1), Math.floor(b.body.z));
      cellLight(b.model.material, l, BALL_LEAST_LIGHT);
    }
  }

  /** Command. A ball in flight: hits a creature (empty: capture; full: opens there), or comes to rest on the ground. */
  fly(b, dt) {
    const g = this.g, body = b.body, from = [body.x, body.y + BALL_SIZE / 2, body.z];
    body.vy -= THROW.gravity * dt;
    const speed = Math.hypot(body.vx, body.vy, body.vz), dir = [body.vx / speed, body.vy / speed, body.vz / speed];
    const hit = g.mobs.rayHit(from, dir, speed * dt + BALL_SIZE);
    if (hit && !b.full && !hit.mob.buddy && !hit.mob.removed && !hit.mob.held) { this.strike(b, hit.mob); return; }
    moveBody(g.world, body, body.vx * dt, body.vy * dt, body.vz * dt, {step: 0});
    if (body.hitWall) { body.vx *= -0.3; body.vz *= -0.3; }
    if (body.onGround) { body.vx *= 0.5; body.vz *= 0.5; body.vy = Math.abs(body.vy) > 3 ? -body.vy * 0.3 : 0; }
    b.spin += dt * speed * 1.5;
    b.model.group.position.set(body.x, body.y + BALL_SIZE / 2, body.z);
    b.model.group.rotation.set(b.spin, b.yaw, 0, "YXZ");
    const resting = body.onGround && Math.hypot(body.vx, body.vz) < 0.5;
    if (resting || b.age > FLIGHT_LIFE || body.y < g.world.minY) {
      this.remove(b);
      if (b.full) this.on.landed(b, [body.x, body.y, body.z]);
      else this.on.missed(b.tier, [body.x, body.y + 0.2, body.z]);
    }
  }

  /** Command. An empty ball hits a creature: it starts drawing it in, or bounces off one that cannot be caught. */
  strike(b, mob) {
    const g = this.g, body = b.body, why = this.on.refuse(mob);
    if (why) { this.remove(b); this.on.refused(mob, b.tier, [body.x, body.y, body.z], why); return; }
    const chance = chanceOf(mob, b.tier, Math.atan2(-body.vx, -body.vz));
    b.mob = mob; b.chance = chance;
    b.passes = shakesPassed(chance, Array.from({length: SHAKES}, Math.random));
    b.phase = "draw"; b.t = 0; b.home = [mob.body.x, mob.body.y + mob.body.h / 2, mob.body.z];
    body.vx = body.vz = 0; body.vy = 0; body.y = b.home[1];
    mob.held = true; // mobs.js skips held creatures: it stands still in the light while it is drawn in
    g.particles.burst(b.home, [1, 1, 0.85], 24, 3, 0.1, 0.5, 0);
    g.sound("buddy_snap", body.x, body.y, body.z);
  }

  /** Command. The capture sequence: draw in, fall, shake, then caught or freed. */
  capture(b, dt) {
    const g = this.g, body = b.body, mob = b.mob, grp = b.model.group;
    b.t += dt;
    if (b.phase === "draw") {
      const u = Math.min(1, b.t / DRAW_TIME);
      mob.model.group.scale.setScalar(Math.max(0.01, 1 - u));
      mob.model.group.position.set(mob.body.x + (body.x - mob.body.x) * u, mob.body.y + (body.y - mob.body.y) * u, mob.body.z + (body.z - mob.body.z) * u);
      grp.position.set(body.x, body.y, body.z); grp.rotation.set(0, b.yaw + u * Math.PI * 2, 0);
      if (u >= 1) { mob.model.group.visible = false; b.phase = "fall"; b.t = 0; }
      return;
    }
    if (b.phase === "fall") {
      body.vy -= THROW.gravity * dt;
      moveBody(g.world, body, 0, body.vy * dt, 0, {step: 0});
      grp.position.set(body.x, body.y + BALL_SIZE / 2, body.z); grp.rotation.set(0, b.yaw, 0);
      if (body.onGround || b.t > 2) { b.phase = "settle"; b.t = 0; b.shake = 0; }
      return;
    }
    if (b.phase === "settle") { if (b.t >= SETTLE_TIME) { b.phase = "shake"; b.t = 0; } return; }
    if (b.phase === "shake") {
      grp.rotation.set(0, b.yaw, Math.sin(b.t * WOBBLE_RATE) * WOBBLE * (b.shake < b.passes ? 1 : 1.4));
      if (b.t >= SHAKE_TIME) {
        if (b.shake >= b.passes) { this.free(b); return; }
        g.sound(`buddy_shake${b.shake + 1}`, body.x, body.y, body.z);
        b.shake++; b.t = 0;
        if (b.shake === SHAKES) { b.phase = "done"; b.t = 0; }
      }
      return;
    }
    if (b.phase === "done" && b.t >= RESULT_PAUSE) {
      this.remove(b);
      g.particles.burst([body.x, body.y + 0.3, body.z], [1, 0.95, 0.5], 30, 2.5, 0.08, 0.8, -1);
      g.sound("buddy_caught", body.x, body.y, body.z);
      this.on.caught(mob, [body.x, body.y + 0.3, body.z]);
    }
  }

  /** Command. A failed shake: the ball bursts and the creature breaks out, angry (hostile) or running (gentle). */
  free(b) {
    const g = this.g, mob = b.mob, body = b.body;
    this.remove(b);
    mob.held = false; mob.model.group.visible = true; mob.model.group.scale.setScalar(1);
    mob.provoked = ANGRY_TIME; mob.fleeTimer = mob.def.hostile ? 0 : FLEE_TIME;
    g.particles.burst([body.x, body.y + 0.3, body.z], [0.95, 0.4, 0.3], 26, 3.5, 0.1, 0.6, 4);
    g.sound("buddy_break", body.x, body.y, body.z);
    this.on.freed(mob, b.shake);
  }

  /** Command. Removes a ball's model. */
  remove(b) {
    this.group.remove(b.model.group);
    b.model.group.traverse(o => o.geometry?.dispose());
    b.model.material.dispose();
    this.list.splice(this.list.indexOf(b), 1);
  }

  /** Command. Removes every ball; creatures being drawn in come back out. */
  clear() {
    for (const b of [...this.list]) { if (b.mob && !b.mob.removed) { b.mob.held = false; b.mob.model.group.visible = true; b.mob.model.group.scale.setScalar(1); } this.remove(b); }
    this.g.renderer.scene.remove(this.group);
  }
}
