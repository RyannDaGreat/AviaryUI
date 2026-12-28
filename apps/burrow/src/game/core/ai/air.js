/**
 * Flying and floating archetypes: flier, swooper, ghost, flutter (harmless critters) and swimmer.
 * Same interface as ground.js: `{physics, init, update, onHurt?}`.
 */
import {steerTo, airStep, groundStep, delta, playerTarget, sightPx, speedOf, setPose, telegraph, approach, faceMotion, fireShot, canSee, insideSolid, sign} from "./common.js";
import {liquidAround} from "../physics.js";
import {TILE, LIQ} from "../../consts.js";

const BOB_RATE = 3;  // rad/s of the hover bob
const SWAY_RATE = 0.8;  // rad/s of the side-to-side drift above the player
const SWAY_TILES = 4;  // tiles of that drift
const FLIER_SWOOP_SPEED = 1.25;  // swoop speed as a multiple of cruise speed
const FLIER_WINDUP = 0.3;  // seconds of wing flare before a swoop
const FLIER_SWOOP_TIME = 1.1;  // seconds a swoop lasts
const FLIER_HOVER_TIME = [1.4, 2.8];  // seconds between swoops
const WANDER_SPEED = 0.4;  // fraction of cruise speed while idle
const WANDER_RADIUS_TILES = 5;
const WANDER_RETARGET = [1.5, 3.5];  // seconds between new wander goals
const ESCAPE_SECONDS = 0.5;  // how long a flier steers away after bumping a wall
const ESCAPE_SPEED = 0.8;  // fraction of cruise speed while escaping
const AIM_LOCK = 0.7;  // fraction of an aimed shot's wind-up after which the aim stops following the player
const AIM_PARTICLES = 3;
const SWOOPER_MIN_ABOVE = 2;  // tiles above the player a swooper must be before it winds up
const SWOOPER_DIVE_TIME = 1.3;  // seconds before a dive gives up
const SWOOPER_DIVE_ARRIVE = 10;  // px from the aim point that ends a dive
const SWOOPER_CLIMB_SPEED = 0.7;  // fraction of cruise speed while recovering
const SWOOPER_SWAY = 0.9;  // sway width as a fraction of altitude
const SWOOPER_COOLDOWN = [0.8, 2];
const GHOST_WOBBLE_PX = 36;  // px of weave around the player
const GHOST_WOBBLE_RATE = 2.2;  // rad/s
const GHOST_ACCEL = 160;  // px/s^2
const LUNGE_TIME = 0.45;  // seconds a ghost lunge lasts
const ALPHA_VISIBLE = 0.85, ALPHA_PULSE = 0.1, ALPHA_IN_WALL = 0.45;
const FLEE_SPEED = 1.3;  // critters flee faster than they wander
const CRITTER_ACCEL = 500;
const WATER_MIN_AMOUNT = 0.5;  // fraction of a swimmer's body that must be wet to swim
const SWIM_ACCEL = 300;
const FLOP_HOP = 160;  // px/s a stranded swimmer flops upward
const FLOP_INTERVAL = [0.5, 1.2];
const BUOYANCY_DRAG = 4;  // per second: water slows what moves in it

/** Command. Pick a random goal near the creature's home point. */
function pickWander(game, e, radiusTiles) {
  const ai = e.ai, r = radiusTiles * TILE;
  ai.goal = {x: ai.home.x + game.rng.range(-r, r), y: ai.home.y + game.rng.range(-r / 2, r / 2)};
  ai.goalT = game.rng.range(WANDER_RETARGET[0], WANDER_RETARGET[1]);
}

/** Command. Wander around the home point at a fraction of cruise speed. */
function wander(game, e, dt, speed, accel) {
  const ai = e.ai;
  ai.goalT = (ai.goalT ?? 0) - dt;
  if (!ai.goal || ai.goalT <= 0) pickWander(game, e, WANDER_RADIUS_TILES);
  steerTo(e, ai.goal.x, ai.goal.y, speed * WANDER_SPEED, accel, dt);
}

/** Command. After a bump, steer along a random heading for a moment. */
function escapeBump(game, e, dt, speed, accel) {
  const ai = e.ai;
  ai.escapeT -= dt;
  steerTo(e, e.x + Math.cos(ai.escapeA) * TILE * 4, e.y + Math.sin(ai.escapeA) * TILE * 4, speed * ESCAPE_SPEED, accel, dt);
}

/** Command. After air movement: if a tile stopped the body, start an escape heading. */
function noteBump(game, e) {
  if ((e.hitWall || e.hitCeiling) && !(e.ai.escapeT > 0)) { e.ai.escapeT = ESCAPE_SECONDS; e.ai.escapeA = game.rng.range(0, Math.PI * 2); }
}

/** Command (archetype: `update` moves one creature per step). Flier: hovers above the player bobbing, flares its wings (telegraph), swoops through the player, backs off. Optional `shoot` (aimed, telegraphed). */
export const flier = {
  physics: "air",
  init(e, game) { e.ai.home = {x: e.x + e.w / 2, y: e.y + e.h / 2}; e.ai.mode = "hover"; e.ai.t = game.rng.range(FLIER_HOVER_TIME[0], FLIER_HOVER_TIME[1]); e.ai.phase = game.rng.range(0, Math.PI * 2); e.ai.cool = 1; e.ai.escapeT = 0; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e), accel = p.accel;
    ai.phase += dt; ai.cool = Math.max(0, ai.cool - dt);
    setPose(e, "fly");
    if (ai.escapeT > 0) escapeBump(game, e, dt, speed, accel);
    else if (!d || d.dist > sightPx(e)) { ai.mode = "hover"; wander(game, e, dt, speed, accel); }
    else if (e.struck > 0) steerTo(e, e.x + e.w / 2 - d.dx, e.y + e.h / 2 - d.dy - TILE * 2, speed, accel, dt);
    else if (ai.mode === "hover") {
      const gx = t.x + t.w / 2 + Math.sin(ai.phase * SWAY_RATE) * SWAY_TILES * TILE, gy = t.y - p.hoverH * TILE + Math.sin(ai.phase * BOB_RATE) * p.bob;
      steerTo(e, gx, gy, speed, accel, dt);
      ai.t -= dt;
      if (p.shoot && ai.cool <= 0 && canSee(game, e, t.x + t.w / 2, t.y + t.h / 2) && d.dist < sightPx(e) * 0.8) { ai.mode = "aim"; ai.t = p.shoot.windup; ai.aim = null; telegraph(game, e, p.shoot.windup, "tele_charge", "#a8c0ff"); }
      else if (ai.t <= 0) { ai.mode = "windup"; ai.t = FLIER_WINDUP; telegraph(game, e, FLIER_WINDUP, "tele_dive", "#ffffff"); }
    } else if (ai.mode === "windup") {
      e.vx = approach(e.vx, 0, accel * 2 * dt); e.vy = approach(e.vy, 0, accel * 2 * dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "swoop"; ai.t = FLIER_SWOOP_TIME; }
    } else if (ai.mode === "swoop") {
      steerTo(e, t.x + t.w / 2, t.y + t.h / 2 + Math.sin(ai.phase * BOB_RATE * 2) * p.bob, speed * FLIER_SWOOP_SPEED, accel * 2, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "hover"; ai.t = game.rng.range(FLIER_HOVER_TIME[0], FLIER_HOVER_TIME[1]); }
    } else {  // aim: hold still, lock the aim late in the wind-up, fire
      e.vx = approach(e.vx, 0, accel * 2 * dt); e.vy = approach(e.vy, 0, accel * 2 * dt);
      const total = p.shoot.windup;
      if (!ai.aim && ai.t < total * (1 - AIM_LOCK)) ai.aim = {x: t.x + t.w / 2, y: t.y + t.h / 2};
      const aimAt = ai.aim ?? {x: t.x + t.w / 2, y: t.y + t.h / 2};
      if (p.shoot.beam && !ai.aim) { const a = Math.atan2(aimAt.y - (e.y + e.h / 2), aimAt.x - (e.x + e.w / 2)); for (let i = 1; i <= AIM_PARTICLES; i++) game.particles.emit({x: e.x + e.w / 2 + Math.cos(a) * i * TILE * 2, y: e.y + e.h / 2 + Math.sin(a) * i * TILE * 2, life: 0.1, size: 2, color: "#a8c0ff", add: true}); }
      if ((ai.t -= dt) <= 0) { fireShot(game, e, p.shoot, aimAt.x, aimAt.y); ai.cool = p.shoot.cooldown; ai.mode = "hover"; ai.t = game.rng.range(FLIER_HOVER_TIME[0], FLIER_HOVER_TIME[1]); }
    }
    airStep(game, e, dt);
    noteBump(game, e);
    faceMotion(e, d ? d.dx : 0);
  },
};

/** Command (archetype: `update` moves one creature per step). Swooper: circles above the player, hangs still and flashes (wind-up), dives at where the player was, climbs back. */
export const swooper = {
  physics: "air",
  init(e, game) { e.ai.home = {x: e.x + e.w / 2, y: e.y + e.h / 2}; e.ai.mode = "hover"; e.ai.cool = game.rng.range(SWOOPER_COOLDOWN[0], SWOOPER_COOLDOWN[1]); e.ai.phase = game.rng.range(0, Math.PI * 2); e.ai.escapeT = 0; e.ai.t = 0; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e), accel = speed * 3;
    ai.phase += dt; ai.cool = Math.max(0, ai.cool - dt);
    const seen = !!d && d.dist < sightPx(e);
    setPose(e, "fly");
    if (!seen && ai.mode !== "dive") { ai.mode = "hover"; wander(game, e, dt, speed, accel); }
    else if (ai.escapeT > 0 && ai.mode !== "dive") escapeBump(game, e, dt, speed, accel);
    else if (ai.mode === "hover") {
      const gx = t.x + t.w / 2 + Math.sin(ai.phase * SWAY_RATE) * p.altitude * SWOOPER_SWAY * TILE, gy = t.y - p.altitude * TILE;
      steerTo(e, gx, gy, speed, accel, dt);
      if (ai.cool <= 0 && e.y < t.y - SWOOPER_MIN_ABOVE * TILE && canSee(game, e, t.x + t.w / 2, t.y + t.h / 2)) { ai.mode = "windup"; ai.t = p.windup; telegraph(game, e, p.windup, "tele_dive", "#ffffff"); }
    } else if (ai.mode === "windup") {
      setPose(e, "windup"); e.vx = approach(e.vx, 0, accel * dt); e.vy = approach(e.vy, 0, accel * dt); e.jitter = 1;
      if ((ai.t -= dt) <= 0) { ai.mode = "dive"; ai.t = SWOOPER_DIVE_TIME; ai.aim = {x: t.x + t.w / 2, y: t.y + t.h / 2}; }
    } else if (ai.mode === "dive") {
      setPose(e, "dive");
      const a = delta(e, {x: ai.aim.x, y: ai.aim.y, w: 0, h: 0});
      e.vx = (a.dx / (a.dist || 1)) * p.diveSpeed * (e.speedMul ?? 1); e.vy = (a.dy / (a.dist || 1)) * p.diveSpeed * (e.speedMul ?? 1);
      if (a.dist < SWOOPER_DIVE_ARRIVE || (ai.t -= dt) <= 0 || e.hitWall || e.hitCeiling || e.onGround) { ai.mode = "climb"; ai.t = p.recover; }
    } else {  // climb
      steerTo(e, e.x + e.w / 2 + sign(e.vx) * TILE * 2, e.y - TILE * p.altitude, speed * SWOOPER_CLIMB_SPEED, accel, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "hover"; ai.cool = game.rng.range(SWOOPER_COOLDOWN[0], SWOOPER_COOLDOWN[1]); }
    }
    airStep(game, e, dt);
    noteBump(game, e);
    faceMotion(e, d ? d.dx : 0);
  },
};

/** Command (archetype: `update` moves one creature per step). Ghost: floats through walls toward the player, weaving. Within range it holds still and glows (wind-up), then lunges in a straight line. */
export const ghost = {
  physics: "free",
  init(e, game) { e.ai.home = {x: e.x + e.w / 2, y: e.y + e.h / 2}; e.ai.mode = "drift"; e.ai.cool = game.rng.range(0.5, 2); e.ai.phase = game.rng.range(0, Math.PI * 2); e.ai.t = 0; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e);
    ai.phase += dt; ai.cool = Math.max(0, ai.cool - dt);
    setPose(e, "idle");
    e.alpha = (insideSolid(game, e) ? ALPHA_IN_WALL : ALPHA_VISIBLE) + Math.sin(ai.phase * 2) * ALPHA_PULSE;
    if (ai.mode === "drift") {
      if (d && d.dist < sightPx(e)) {
        steerTo(e, t.x + t.w / 2 + Math.sin(ai.phase * GHOST_WOBBLE_RATE) * GHOST_WOBBLE_PX, t.y + t.h / 2 + Math.cos(ai.phase * GHOST_WOBBLE_RATE) * GHOST_WOBBLE_PX, speed, GHOST_ACCEL, dt);
        if (d.dist < p.lunge.range * TILE && ai.cool <= 0) { ai.mode = "windup"; ai.t = p.lunge.windup; telegraph(game, e, p.lunge.windup, "tele_wail", "#e8f0ff"); }
      } else wander(game, e, dt, speed, GHOST_ACCEL);
    } else if (ai.mode === "windup") {
      setPose(e, "windup"); e.dmgMul = 0; e.jitter = 1;
      e.vx = approach(e.vx, 0, GHOST_ACCEL * 3 * dt); e.vy = approach(e.vy, 0, GHOST_ACCEL * 3 * dt);
      if ((ai.t -= dt) <= 0) {
        const a = delta(e, t ?? e);
        ai.mode = "lunge"; ai.t = LUNGE_TIME;
        ai.lx = (a.dx / (a.dist || 1)) * p.lunge.speed; ai.ly = (a.dy / (a.dist || 1)) * p.lunge.speed;
      }
    } else {  // lunge
      setPose(e, "rush"); e.vx = ai.lx * (e.speedMul ?? 1); e.vy = ai.ly * (e.speedMul ?? 1);
      if ((ai.t -= dt) <= 0) { ai.mode = "drift"; ai.cool = p.lunge.cooldown; }
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    faceMotion(e, d ? d.dx : 0);
  },
};

/** Command (archetype: `update` moves one creature per step). Flutter: a harmless critter. Wanders in the air and flies away from the player when he comes close. Collides with tiles. */
export const flutter = {
  physics: "air",
  init(e, game) { e.ai.home = {x: e.x + e.w / 2, y: e.y + e.h / 2}; e.ai.escapeT = 0; e.ai.phase = game.rng.range(0, Math.PI * 2); },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e);
    ai.phase += dt;
    setPose(e, "fly");
    if (ai.escapeT > 0) escapeBump(game, e, dt, speed, CRITTER_ACCEL);
    else if (d && d.dist < p.flee * TILE) steerTo(e, e.x + e.w / 2 - d.dx, e.y + e.h / 2 - d.dy - TILE, speed * FLEE_SPEED, CRITTER_ACCEL, dt);
    else wander(game, e, dt, speed, CRITTER_ACCEL);
    e.vy += Math.sin(ai.phase * BOB_RATE * 2) * 12;
    airStep(game, e, dt);
    noteBump(game, e);
    faceMotion(e);
  },
};

/** Command (archetype: `update` moves one creature per step). Swimmer: lives in water, chases the player along it, bobs. Stranded on land it flops about. */
export const swimmer = {
  physics: "ground",
  init(e, game) { e.ai.home = {x: e.x + e.w / 2, y: e.y + e.h / 2}; e.ai.phase = game.rng.range(0, Math.PI * 2); e.ai.flopT = 0; },
  update(e, game, dt) {
    const ai = e.ai, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e);
    ai.phase += dt;
    const wet = liquidAround(game.world, e);
    setPose(e, "swim");
    if (wet.amount >= WATER_MIN_AMOUNT && wet.type === LIQ.WATER) {
      const near = d && d.dist < sightPx(e) && liquidAround(game.world, {x: t.x, y: t.y, w: t.w, h: t.h}).amount > 0;
      if (near) steerTo(e, t.x + t.w / 2, t.y + t.h / 2, speed, SWIM_ACCEL, dt);
      else { ai.goalT = (ai.goalT ?? 0) - dt; if (!ai.goal || ai.goalT <= 0) pickWander(game, e, WANDER_RADIUS_TILES); steerTo(e, ai.goal.x, ai.goal.y, speed * WANDER_SPEED, SWIM_ACCEL, dt); }
      e.vx *= 1 - Math.min(1, BUOYANCY_DRAG * dt * 0.2); e.vy += Math.sin(ai.phase * BOB_RATE) * 6;
      const ahead = {x: e.x + e.vx * dt * 6, y: e.y + e.vy * dt * 6, w: e.w, h: e.h};
      if (liquidAround(game.world, ahead).amount < WATER_MIN_AMOUNT) { e.vx *= -0.5; e.vy = Math.min(e.vy, 0) + 20; }
      airStep(game, e, dt);
    } else {  // stranded
      ai.flopT -= dt;
      if (e.onGround && ai.flopT <= 0) { e.vy = -FLOP_HOP; e.vx = game.rng.sign() * FLOP_HOP * 0.5; ai.flopT = game.rng.range(FLOP_INTERVAL[0], FLOP_INTERVAL[1]); }
      groundStep(game, e, dt);
      if (e.onGround) e.vx = approach(e.vx, 0, 600 * dt);
    }
    faceMotion(e, d ? d.dx : 0);
  },
};

