/**
 * Friendly archetypes for the player's summons (MINIONS in data/items/magic.js): minion_ground, minion_fly, minion_orbit, minion_turret.
 * All of them follow the player, pick the nearest hostile creature in `params.range`, and either touch it (damage `e.minionDmg`) or, when the minion
 * has a `projectile`, shoot it. A minion further than TELEPORT_TILES from the player pops next to him.
 */
import {steerTo, airStep, groundStep, walkStep, jumpUp, delta, setPose, approach, sign, faceMotion, fireShot, canSee, speedOf} from "./common.js";
import {hurtCreature} from "../combat.js";
import {boxesOverlap} from "../physics.js";
import {TILE} from "../../consts.js";

const TELEPORT_TILES = 24;  // tiles from the player at which a minion pops next to him: further than the camera shows, so it never pops in view
const STRIKE_COOLDOWN = 0.45;  // seconds between touch hits of one minion
const STRIKE_KNOCKBACK = 1.5;
const SHOT_SPEED = 420;  // px/s of minion projectiles
const SHOT_COOLDOWN = 0.9;
const FOLLOW_GAP_PX = 36;  // a walking minion stays this far from the player
const FOLLOW_RUN_PX = 160;  // beyond this it runs
const FOLLOW_RUN_FACTOR = 1.4;
const FOLLOW_JUMP_TILES = 3.2;  // jump height when the player is on a ledge above
const FOLLOW_JUMP_TRIGGER_TILES = 2;
const HOVER_OFFSET = {x: 30, y: 28};  // px behind and above the player a flier idles
const HOVER_SWAY = {x: 14, y: 6};
const ATTACK_ACCEL = 1.3;  // dive speed multiplier
const RETREAT_SECONDS = 0.35;  // a flying minion backs off this long after a hit
const ORBIT_RATE = 3;  // rad/s
const ORBIT_RADIUS_MAX = 56;  // px
const ORBIT_RADIUS_FRACTION = 0.5;  // of the minion's range
const ORBIT_SQUASH = 0.7;  // vertical flattening of the orbit
const ORBIT_DASH_SECONDS = 0.7;
const FIRE_DISTANCE_FRACTION = 0.6;  // ranged minions hold this fraction of their range from the target
const POOF_PARTICLES = 10;

/** Query. Nearest living hostile creature within `range` px of the minion (critters excluded); null if none. `needSight` also requires a clear line. */
export function nearestEnemy(game, e, range, needSight) {
  let best = null, bestD = range;
  for (const f of game.enemies) {
    if (f.dead || f.friendly || f.untouchable || f.hp <= 0 || f.def?.critter) continue;
    const d = delta(e, f).dist;
    if (d >= bestD) continue;
    if (needSight && !canSee(game, e, f.x + f.w / 2, f.y + f.h / 2)) continue;
    best = f; bestD = d;
  }
  return best;
}

/** Command. Hurt a creature by touch, at most once per STRIKE_COOLDOWN. */
function strike(game, e, foe) {
  if (e.ai.hitCd > 0 || !boxesOverlap(e, foe)) return false;
  hurtCreature(game, foe, {dmg: e.minionDmg, kb: STRIKE_KNOCKBACK, fromX: e.x + e.w / 2, source: e.name});
  e.ai.hitCd = STRIKE_COOLDOWN;
  return true;
}

/** Command. Shoot at a foe if the shot is ready. Returns true when it fired. */
function shoot(game, e, foe) {
  if (e.ai.shotCd > 0) return false;
  fireShot(game, e, {proj: e.def.params.projectile, speed: SHOT_SPEED}, foe.x + foe.w / 2, foe.y + foe.h / 2, "player", e.minionDmg);
  e.ai.shotCd = SHOT_COOLDOWN;
  e.ai.fireT = 0.2;
  return true;
}

/** Command. Tick the cooldowns every minion keeps. */
function tick(e, dt) {
  const ai = e.ai;
  ai.hitCd = Math.max(0, (ai.hitCd ?? 0) - dt); ai.shotCd = Math.max(0, (ai.shotCd ?? 0) - dt); ai.fireT = Math.max(0, (ai.fireT ?? 0) - dt);
  ai.retreat = Math.max(0, (ai.retreat ?? 0) - dt); ai.phase = (ai.phase ?? 0) + dt;
}

/** Command. If the minion is far from the player, put it beside him with a puff. */
function teleportIfFar(game, e) {
  const p = game.player;
  if (delta(e, p).dist < TELEPORT_TILES * TILE) return;
  game.particles.burst(e.x + e.w / 2, e.y + e.h / 2, POOF_PARTICLES, {colors: ["#ffffff", "#c0e0ff"], speed: 70, life: 0.4, add: true});
  e.x = p.x + p.w / 2 - e.w / 2; e.y = p.y + p.h - e.h; e.vx = 0; e.vy = 0;
  game.particles.burst(e.x + e.w / 2, e.y + e.h / 2, POOF_PARTICLES, {colors: ["#ffffff", "#c0e0ff"], speed: 70, life: 0.4, add: true});
  game.emit("sfx", {key: "poof", x: e.x, y: e.y, vol: 0.5});
}

/** Query. Does this minion shoot? */
const ranged = e => !!e.def.params.projectile;

/** Command (archetype: `update` moves one creature per step). Walking minion: follows on foot, jumps up ledges, runs at the nearest enemy and touches it (or shoots it from a distance). */
export const minion_ground = {
  physics: "ground",
  init(e) { Object.assign(e.ai, {dir: 1, hitCd: 0, shotCd: 0, fireT: 0}); },
  update(e, game, dt) {
    const p = game.player, speed = speedOf(e), range = e.def.params.range;
    tick(e, dt); teleportIfFar(game, e);
    const foe = nearestEnemy(game, e, range, ranged(e));
    let want = 0;
    if (foe && ranged(e)) {
      const d = delta(e, foe);
      want = d.dist > range * FIRE_DISTANCE_FRACTION ? sign(d.dx) * speed : 0;
      e.facing = sign(d.dx, e.facing);
      shoot(game, e, foe);
    } else if (foe) { want = sign(foe.x + foe.w / 2 - (e.x + e.w / 2)) * speed; strike(game, e, foe); }
    else {
      const d = delta(e, p);
      if (Math.abs(d.dx) > FOLLOW_GAP_PX) want = sign(d.dx) * speed * (Math.abs(d.dx) > FOLLOW_RUN_PX ? FOLLOW_RUN_FACTOR : 1);
      if (e.onGround && d.dy < -FOLLOW_JUMP_TRIGGER_TILES * TILE && Math.abs(d.dx) < FOLLOW_GAP_PX * 2) jumpUp(e, FOLLOW_JUMP_TILES);
    }
    walkStep(game, e, dt, want, {chase: true});
    setPose(e, e.ai.fireT > 0 ? "idle" : Math.abs(e.vx) > 6 ? "walk" : "idle");
  },
};

/** Command (archetype: `update` moves one creature per step). Flying minion: hovers behind the player, dives at the nearest enemy and backs off after each hit (or shoots from range). */
export const minion_fly = {
  physics: "air",
  init(e) { Object.assign(e.ai, {hitCd: 0, shotCd: 0, fireT: 0, retreat: 0, phase: 0}); },
  update(e, game, dt) {
    const p = game.player, speed = speedOf(e), range = e.def.params.range, ai = e.ai, accel = speed * 4;
    tick(e, dt); teleportIfFar(game, e);
    setPose(e, "fly");
    const foe = nearestEnemy(game, e, range, ranged(e));
    const home = {x: p.x + p.w / 2 - p.facing * HOVER_OFFSET.x + Math.sin(ai.phase * 1.3) * HOVER_SWAY.x, y: p.y + p.h / 2 - HOVER_OFFSET.y + Math.sin(ai.phase * 2.1) * HOVER_SWAY.y};
    if (foe && ranged(e)) {
      const d = delta(e, foe), hold = range * FIRE_DISTANCE_FRACTION;
      steerTo(e, foe.x + foe.w / 2 - sign(d.dx) * hold, foe.y + foe.h / 2 - TILE, speed, accel, dt);
      e.facing = sign(d.dx, e.facing);
      shoot(game, e, foe);
    } else if (foe && ai.retreat <= 0) {
      steerTo(e, foe.x + foe.w / 2, foe.y + foe.h / 2, speed * ATTACK_ACCEL, accel * 2, dt);
      if (strike(game, e, foe)) ai.retreat = RETREAT_SECONDS;
    } else if (foe) steerTo(e, e.x + e.w / 2 - (foe.x - e.x), e.y - TILE * 2, speed, accel, dt);
    else steerTo(e, home.x, home.y, speed * (delta(e, {x: home.x, y: home.y, w: 0, h: 0}).dist > TILE * 6 ? 1.6 : 1), accel, dt);
    airStep(game, e, dt);
    faceMotion(e);
  },
};

/** Command (archetype: `update` moves one creature per step). Orbiting minion: circles the player, flies at a nearby enemy for a moment and touches it, then returns to the ring (or shoots from the ring). */
export const minion_orbit = {
  physics: "air",
  init(e) { Object.assign(e.ai, {hitCd: 0, shotCd: 0, fireT: 0, a: 0, dashT: 0, phase: 0}); },
  update(e, game, dt) {
    const p = game.player, speed = speedOf(e), range = e.def.params.range, ai = e.ai;
    tick(e, dt); teleportIfFar(game, e);
    setPose(e, "fly");
    ai.a += ORBIT_RATE * dt; ai.dashT = Math.max(0, ai.dashT - dt);
    const radius = Math.min(ORBIT_RADIUS_MAX, range * ORBIT_RADIUS_FRACTION);
    const foe = nearestEnemy(game, e, range, ranged(e));
    let gx = p.x + p.w / 2 + Math.cos(ai.a) * radius, gy = p.y + p.h / 2 + Math.sin(ai.a) * radius * ORBIT_SQUASH;
    if (foe && ranged(e)) shoot(game, e, foe);
    else if (foe && ai.hitCd <= 0) { gx = foe.x + foe.w / 2; gy = foe.y + foe.h / 2; ai.dashT = ORBIT_DASH_SECONDS; strike(game, e, foe); }
    steerTo(e, gx, gy, speed * ATTACK_ACCEL, speed * 6, dt);
    airStep(game, e, dt);
    faceMotion(e);
  },
};

/** Command (archetype: `update` moves one creature per step). Turret minion: stays where it was planted, falls to the floor, shoots the nearest enemy in range and in sight. */
export const minion_turret = {
  physics: "ground",
  init(e) { Object.assign(e.ai, {hitCd: 0, shotCd: 0, fireT: 0}); },
  update(e, game, dt) {
    tick(e, dt);
    e.vx = approach(e.vx, 0, 900 * dt);
    const foe = nearestEnemy(game, e, e.def.params.range, true);
    if (foe) { e.facing = sign(foe.x + foe.w / 2 - (e.x + e.w / 2), e.facing); if (ranged(e)) shoot(game, e, foe); }
    setPose(e, e.ai.fireT > 0 ? "fire" : "idle");
    groundStep(game, e, dt);
  },
};
