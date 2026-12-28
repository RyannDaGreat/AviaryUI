/**
 * Buddy movement and fighting. mobs.js asks `buddyStep` for every creature that is a Buddy (`m.buddy` set); it returns true when it moved the
 * creature itself (follow, stay, a gentle kind's tackle) and false to let the creature's own AI run against its target (a hostile kind fights
 * with its own moves: mobs.js hands that AI a stand-in "player" at the target, see `standIn`).
 *
 * The block-game companion rules (shared by both big block games): follow the player, run when far, teleport when lost or stuck, sit / follow
 * on a right click, attack what hurts or threatens the player and what the player hits.
 *
 * A trainer's Buddy (battle.js) is the same kind of creature with `m.owner` set to the trainer: it keeps near its trainer instead of the
 * player and never teleports.
 */
import {steer, drive, hover, heading} from "../enemies/kit.js";
import {findStandSpot, hdist} from "../animals.js";
import {tackleDamage, TACKLE_PERIOD} from "./rules.js";
import {workStep} from "./workjobs.js";

/** Following: stop this close (blocks), run beyond RUN, teleport beyond TELEPORT; trot and run speeds as shares of the kind's speed. */
export const FOLLOW = {near: 3, run: 8, teleport: 40, trot: 1.2, runShare: 1.8};
/** A Buddy farther than STUCK_DISTANCE that barely moves (under STUCK_SPEED) for STUCK_SECONDS is stuck behind something: it teleports. */
const STUCK_DISTANCE = 12, STUCK_SPEED = 0.5, STUCK_SECONDS = 4;
/** Flyers (and fish, which swim through the air as Buddies) keep this far above the player's feet. */
const FLY_HEIGHT = 2;
/** Tackle: reach beyond the two bodies' half widths (blocks), the hop (blocks/s) and the knock it gives. */
const TACKLE_REACH = 0.7, TACKLE_HOP = 4.5, TACKLE_KNOCK = 3;
/** Teleporting next to the player: distances tried (blocks) and headings tried per distance. */
const NEAR_RINGS = [2, 3, 1.5], NEAR_HEADINGS = 8;

/** Pure function. Whether a Buddy flies: flyers, and swimmers (a fish Buddy swims through the air beside you). @example flies({def: {fly: true}}) // true */
export const flies = m => !!(m.def.fly || m.def.water || m.kind === "fish");

/** Pure function. Whether a kind fights with its own AI (hostile kinds); gentle kinds tackle. @example ownFighter({def: {hostile: true}}) // true */
export const ownFighter = m => !!m.def.hostile;

/**
 * Pure function. The stand-in "player" a creature's AI aims at when it fights another creature: the target's feet, body width and height (the
 * AI's `touching` and `arrived` tests need them: without a width the distance at which the bodies touch is NaN and a melee kind never swings),
 * its heading, and the pair (so the runtime knows who hits whom when the AI calls the `hurtPlayer` or `shoot` hook).
 *
 * @param {object} target - the creature fought
 * @param {object} by - the creature that fights it
 * @returns {{x: number, y: number, z: number, w: number, h: number, yaw: number, dead: boolean, mob: object, by: object}}
 * @example standIn({body: {x: 1, y: 2, z: 3, w: 0.6, h: 1.8}, yaw: 0.5}, {}).w // 0.6
 */
export const standIn = (target, by) => ({x: target.body.x, y: target.body.y, z: target.body.z, w: target.body.w, h: target.body.h, yaw: target.yaw, dead: false, mob: target, by});

/**
 * Command. One step of a Buddy (called from mobs.js `think` after its timers). Returns false when its own AI should run (fighting with a hostile
 * kind's moves against `m.buddyTarget`), true when it moved itself.
 *
 * @param {object} rt - the Buddies runtime (strike, player)
 * @param {object} m - the Buddy creature
 * @param {number} dt
 * @returns {boolean}
 */
export function buddyStep(rt, m, dt) {
  const a = {mobs: rt.g.mobs, m, dt, face: yaw => { m.dir = yaw; m.yaw += angle(yaw - m.yaw) * Math.min(1, dt * 8); }};
  const p = m.owner ? m.owner.body : rt.g.player.body;
  const target = m.buddyTarget;
  if (target) {
    if (ownFighter(m)) return false;
    return tackle(a, rt, target);
  }
  if (m.buddy.work && workStep(rt, m, a, flies(m))) return true; // a Buddy in a job works at its post (work.js, workjobs.js); fetch with nothing to bring follows
  return follow(a, rt, p);
}

/** Pure function. An angle wrapped to [-PI, PI]. @example angle(3 * Math.PI) // Math.PI (up to rounding) */
const angle = d => Math.atan2(Math.sin(d), Math.cos(d));

/** Command. Follow the owner (or stay, when told to): trot, run when far; a player's Buddy teleports when lost or stuck. */
function follow(a, rt, p) {
  const {m, dt} = a, b = m.body, fly = flies(m), d = hdist(b, p), toP = heading(p.x - b.x, p.z - b.z);
  m.state = "idle";
  if (m.buddy.stay) { steer(a, toP, 0, {fly}); if (d < FOLLOW.run) a.face(toP); if (fly) hover(a, b.y); return drive(a, fly ? {gravity: 0, drag: 2, jump: 0} : {}); }
  if (d > FOLLOW.teleport && !m.owner && teleportNear(rt, m)) return true;
  if (d > FOLLOW.near) { m.state = "walk"; steer(a, toP, m.def.speed * (d > FOLLOW.run ? FOLLOW.runShare : FOLLOW.trot), {fly}); }
  else { steer(a, toP, 0, {fly}); a.face(toP); }
  m.stuck = d > STUCK_DISTANCE && m.speedNow < STUCK_SPEED ? m.stuck + dt : 0;
  if (m.stuck > STUCK_SECONDS && !m.owner) teleportNear(rt, m);
  if (fly) hover(a, p.y + FLY_HEIGHT + Math.sin(m.age * 2) * 0.2);
  return drive(a, fly ? {gravity: 0, drag: 1, jump: 0} : {});
}

/** Command. A gentle kind fights by running at the target and bumping it (TACKLE_PERIOD apart). */
function tackle(a, rt, t) {
  const {m} = a, b = m.body, tb = t.body, fly = flies(m), d = hdist(b, tb), yaw = heading(tb.x - b.x, tb.z - b.z);
  const reach = TACKLE_REACH + (b.w + tb.w) / 2;
  m.state = "walk";
  steer(a, yaw, d > reach * 0.8 ? m.def.speed * FOLLOW.runShare : 0, {fly});
  a.face(yaw);
  if (fly) hover(a, tb.y + tb.h * 0.5);
  if (d < reach && Math.abs(tb.y - b.y) < 1.6 && m.cooldown <= 0) {
    m.cooldown = TACKLE_PERIOD;
    if (!fly && b.onGround) { b.vy = TACKLE_HOP; b.onGround = false; }
    rt.strike(standIn(t, m), tackleDamage(m.def.health, m.buddy.level), b.x, b.z, TACKLE_KNOCK, true);
  }
  return drive(a, fly ? {gravity: 0, drag: 1, jump: 0} : {});
}

/**
 * Command. Puts a Buddy on a free spot next to the player (puffs at both ends). Returns whether it moved (false while no spot is loaded).
 * @param {object} rt - the runtime (game)
 * @param {object} m
 */
export function teleportNear(rt, m) {
  const g = rt.g, p = g.player.body, b = m.body;
  for (const r of NEAR_RINGS) for (let k = 0; k < NEAR_HEADINGS; k++) {
    const h = g.player.yaw + Math.PI + k * Math.PI * 2 / NEAR_HEADINGS; // behind the player first
    const x = Math.floor(p.x - Math.sin(h) * r), z = Math.floor(p.z - Math.cos(h) * r), y = findStandSpot(g.world, x, Math.floor(p.y), z);
    if (y === null) continue;
    g.particles.burst([b.x, b.y + 0.4, b.z], [1, 1, 0.9], 8, 1.5, 0.1, 0.5, 0);
    b.x = x + 0.5; b.y = flies(m) ? y + 1 : y; b.z = z + 0.5; b.vx = b.vy = b.vz = 0; m.stuck = 0;
    g.particles.burst([b.x, b.y + 0.4, b.z], [1, 1, 0.9], 8, 1.5, 0.1, 0.5, 0);
    return true;
  }
  return false;
}
