/**
 * Archetypes with their own movement rules: burrower, crawler, caster and turret.
 * Same interface as ground.js: `{physics, init, update, onHurt?}`; `physics: "param"` means "air" when `params.fly` is set, else "ground".
 */
import {walkAI, walkStep, groundStep, airStep, steerTo, delta, playerTarget, sightPx, speedOf, setPose, telegraph, approach, sign, faceMotion, fireShot, canSee, insideSolid, dust, clamp, GRAVITY} from "./common.js";
import {overlapsSolid, moveBody} from "../physics.js";
import {TILE} from "../../consts.js";

// ---- burrower
const DIG_DUST_INTERVAL = 0.16;  // seconds between dust puffs while digging
const DIG_ALPHA = 0.4;  // a burrowed creature is drawn this faint (it is inside rock)
const DIG_BELOW_PLAYER = 2;  // tiles below the player's centre the burrower aims for
const ERUPT_TRIGGER_PX = 24;  // horizontal distance under the player that starts the rumble
const ERUPT_VX = 1.5;  // sideways speed of an eruption per px of offset to the player
const ERUPT_VX_MAX = 90;  // px/s
const ERUPT_CLIP_TIME = 0.25;  // seconds an erupting body ignores tiles so it can leave the rock
const ERUPT_DAMAGE = 1.3;  // contact damage multiplier while airborne
const SINK_SPEED = 1.5;  // retreat speed as a multiple of dig speed
const RUMBLE_SHAKE_EVERY = 0.2;  // seconds between screen shakes while a burrower rumbles
const WANDER_DIG_RETARGET = [1.5, 3.5];
const REACH_MARGIN_TILES = 2;  // the player can stand this far above an eruption's peak and still be hit

// ---- crawler
const CRAWL_TURN_COOLDOWN = 0.7;  // seconds before a crawler may reverse again
const CRAWL_PATROL_FLIP = [2, 5];  // seconds between random reversals when idle
const DROP_WINDUP = 0.5;  // seconds a ceiling crawler shakes before it lets go
const DROP_REACH_TILES = 8;  // how far below a ceiling crawler the player may stand and trigger it
const DROP_HALF_WIDTH = 12;  // px either side of the crawler
const DROP_COOLDOWN = 3;
const CRAWL_STEP = 1;  // px per collision sub-step

// ---- caster
const CASTER_BOB = 6;  // px of hover bob
const CASTER_BOB_RATE = 3;
const CASTER_ABOVE_TILES = 1;  // flying casters keep this far above the player
const CASTER_FIRE_POSE = 0.2;  // seconds the "fire" pose shows after a shot
const CASTER_COOLDOWN_JITTER = 0.5;
const AIM_LOCK = 0.7;  // fraction of a laser wind-up after which the aim stops following the player

/** Command (archetype: `update` moves one creature per step). Burrower: digs through rock toward the player (never leaves rock, never deletes tiles), rumbles under him (telegraph), erupts upward, fights on the ground for a while, sinks back. */
export const burrower = {
  physics: "free",
  init(e, game) { Object.assign(e.ai, {mode: "dig", cool: 1, t: 0, dustT: 0, goalT: 0, goal: null, phase: 0}); },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e);
    ai.cool = Math.max(0, ai.cool - dt); ai.phase += dt;
    e.alpha = 1; e.invulnerable = false;
    if (ai.mode === "dig") digging(game, e, dt, t, d, speed);
    else if (ai.mode === "rumble") {
      e.invulnerable = true; e.dmgMul = 0; e.alpha = DIG_ALPHA; e.jitter = 1; setPose(e, "windup");
      e.x = approach(e.x, ai.lockX - e.w / 2, speed * 2 * dt);
      ai.dustT -= dt; ai.shakeT = (ai.shakeT ?? 0) - dt;
      if (ai.dustT <= 0) { ai.dustT = DIG_DUST_INTERVAL; dust(game, {x: ai.lockX - e.w / 2, y: e.y - TILE * 2, w: e.w, h: e.h}, 3, ["#8a7a68", "#b8a890"]); }
      if (ai.shakeT <= 0) { ai.shakeT = RUMBLE_SHAKE_EVERY; game.emit("shake", {amount: 1, time: 0.12}); }
      if ((ai.t -= dt) <= 0) { ai.mode = "erupt"; ai.t = 0; e.vy = -p.eruptV; e.vx = d ? clamp(d.dx * ERUPT_VX, -ERUPT_VX_MAX, ERUPT_VX_MAX) : 0; game.emit("sfx", {key: "burst_out", x: e.x, y: e.y}); game.emit("shake", {amount: 3, time: 0.2}); dust(game, e, 10, ["#8a7a68", "#b8a890"]); }
    } else if (ai.mode === "erupt") {
      e.dmgMul = ERUPT_DAMAGE; setPose(e, "rush"); ai.t += dt;
      e.vy = Math.min(e.vy + GRAVITY * dt, 640);
      if (ai.t < ERUPT_CLIP_TIME || insideSolid(game, e)) { e.x += e.vx * dt; e.y += e.vy * dt; e.onGround = false; }
      else { moveBody(game.world, e, e.vx * dt, e.vy * dt); if (e.onGround) { ai.mode = "exposed"; ai.t = p.exposed; ai.dir = e.facing; } }
      if (ai.t > ERUPT_CLIP_TIME * 12) { ai.mode = "exposed"; ai.t = p.exposed; }  // a body that never lands (stuck in a ceiling) gives up
    } else if (ai.mode === "exposed") {
      e.vy = Math.min(e.vy + GRAVITY * dt, 640);
      walkAI(game, e, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "sink"; e.vx = 0; }
    } else {  // sink
      setPose(e, "idle"); e.vx = 0; e.alpha = 0.7;
      e.y += speed * SINK_SPEED * dt; e.vy = 0;
      if (e.hitWall) e.hitWall = 0;
      const buried = overlapsSolid(game.world, e.x + 2, e.y + e.h / 2, e.w - 4, e.h / 2 - 1);
      if (buried && insideSolid(game, e)) { ai.mode = "dig"; ai.cool = p.cooldown; e.onGround = false; }
    }
    faceMotion(e, d ? d.dx : 0);
  },
};

/** Command. The "dig" mode of a burrower: move through rock toward the player (or wander), puff dust, and start the rumble when under him. */
function digging(game, e, dt, t, d, speed) {
  const ai = e.ai, p = e.def.params;
  e.invulnerable = true; e.dmgMul = 0; e.alpha = DIG_ALPHA; setPose(e, "idle");
  const seen = !!d && d.dist < sightPx(e);
  let gx, gy;
  if (seen) { gx = t.x + t.w / 2; gy = t.y + t.h / 2 + DIG_BELOW_PLAYER * TILE; }
  else {
    ai.goalT -= dt;
    if (!ai.goal || ai.goalT <= 0) { ai.goal = {x: e.x + game.rng.range(-5, 5) * TILE, y: e.y + game.rng.range(-3, 3) * TILE}; ai.goalT = game.rng.range(WANDER_DIG_RETARGET[0], WANDER_DIG_RETARGET[1]); }
    gx = ai.goal.x; gy = ai.goal.y;
  }
  const a = delta(e, {x: gx, y: gy, w: 0, h: 0}), step = (speed * dt) / (a.dist || 1);
  const dx = a.dx * Math.min(1, step), dy = a.dy * Math.min(1, step);
  // rock only: each axis moves if the new box still overlaps solid tiles (or the body is already free of rock, so it can find some)
  const free = !insideSolid(game, e);
  if (free || overlapsSolid(game.world, e.x + dx, e.y, e.w, e.h)) e.x += dx;
  if (free || overlapsSolid(game.world, e.x, e.y + dy, e.w, e.h)) e.y += dy;
  ai.dustT -= dt;
  if (seen && d.dist < sightPx(e) && ai.dustT <= 0) { ai.dustT = DIG_DUST_INTERVAL; dust(game, e, 2, ["#8a7a68", "#b8a890"]); }
  const reach = (p.eruptV * p.eruptV) / (2 * GRAVITY) / TILE + REACH_MARGIN_TILES;
  const under = seen && Math.abs(d.dx) < ERUPT_TRIGGER_PX && d.dy < 0 && -d.dy / TILE < reach;
  if (under && ai.cool <= 0 && d.dy < 0) { ai.mode = "rumble"; ai.t = p.rumble; ai.lockX = t.x + t.w / 2; ai.dustT = 0; telegraph(game, e, p.rumble, "tele_rumble", "#b8a890"); }
}

/** Pure function. Surface tangent for a crawler on a surface with outward normal `n` moving in sense `s` (+1 or -1). @example tangent({x: 0, y: -1}, 1) // {x: 1, y: 0} */
export const tangent = (n, s) => ({x: -n.y * s || 0, y: n.x * s || 0});

/** Query. Is the crawler's box pressed against a solid tile on the side opposite its normal? */
const touching = (game, e, n) => overlapsSolid(game.world, e.x - n.x, e.y - n.y, e.w, e.h);

/** Command (archetype: `update` moves one creature per step). Crawler: sticks to floors, walls and ceilings and creeps around corners toward the player. A ceiling crawler may drop on him (shakes first). */
export const crawler = {
  physics: "ground",
  init(e, game) { Object.assign(e.ai, {n: {x: 0, y: -1}, s: game.rng.sign(), mode: "crawl", turnCd: 0, flipT: 1, cool: 0, t: 0}); },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null;
    ai.cool = Math.max(0, ai.cool - dt); ai.turnCd = Math.max(0, ai.turnCd - dt);
    if (ai.mode === "fall") {
      groundStep(game, e, dt); setPose(e, "crawl"); e.rot = 0;
      if (e.onGround) { ai.mode = "crawl"; ai.n = {x: 0, y: -1}; ai.cool = DROP_COOLDOWN; }
      return;
    }
    if (ai.mode === "windup") {
      setPose(e, "windup"); e.jitter = 1;
      if ((ai.t -= dt) <= 0) { ai.mode = "fall"; e.vy = 0; }
      return;
    }
    if (!touching(game, e, ai.n)) {  // the surface is gone (mined) or it was spawned in the air: fall until it lands
      ai.mode = "fall"; e.vy = 0;
      return;
    }
    const seen = !!d && d.dist < sightPx(e);
    if (p.drop && ai.n.y === 1 && seen && ai.cool <= 0 && Math.abs(d.dx) < DROP_HALF_WIDTH && d.dy > 0 && d.dy < DROP_REACH_TILES * TILE) {
      ai.mode = "windup"; ai.t = DROP_WINDUP; telegraph(game, e, DROP_WINDUP, "crawl_drop", "#c0505a"); return;
    }
    chooseSense(game, e, dt, seen ? d : null);
    crawlSteps(game, e, speedOf(e) * dt);
    setPose(e, "crawl");
    e.rot = Math.atan2(ai.n.x, -ai.n.y);
    e.facing = ai.s;
  },
};

/** Command. Turn a crawler around when its player lies behind it along the surface, or now and then when it has nobody to follow. */
function chooseSense(game, e, dt, d) {
  const ai = e.ai, tan = tangent(ai.n, ai.s);
  if (d) {
    if (tan.x * d.dx + tan.y * d.dy < 0 && ai.turnCd <= 0) { ai.s = -ai.s; ai.turnCd = CRAWL_TURN_COOLDOWN; }
  } else if ((ai.flipT -= dt) <= 0) { ai.flipT = game.rng.range(CRAWL_PATROL_FLIP[0], CRAWL_PATROL_FLIP[1]); ai.s = -ai.s; }
}

/** Command. Creep `dist` px along the surface in 1 px sub-steps, turning the surface normal at inner and outer corners. */
function crawlSteps(game, e, dist) {
  const ai = e.ai;
  for (let left = dist; left > 0; left -= CRAWL_STEP) {
    const step = Math.min(CRAWL_STEP, left), tan = tangent(ai.n, ai.s);
    if (!overlapsSolid(game.world, e.x + tan.x * step, e.y + tan.y * step, e.w, e.h)) {
      e.x += tan.x * step; e.y += tan.y * step;
      if (!touching(game, e, ai.n)) ai.n = tan;  // outer corner: the old tangent is the new surface normal
    } else ai.n = {x: -tan.x, y: -tan.y};  // inner corner: the thing in the way is the new surface
  }
}

/** Command. Hold still and shoot: `p.shot` after a telegraphed wind-up, for hostile casters and turrets. */
function castCycle(game, e, dt, t, d, hold) {
  const ai = e.ai, p = e.def.params, shot = p.shot ?? p.shoot, los = !!d && canSee(game, e, t.x + t.w / 2, t.y + t.h / 2);
  ai.cool = Math.max(0, ai.cool - dt); ai.fireT = Math.max(0, (ai.fireT ?? 0) - dt);
  if (ai.mode === "windup") {
    hold(); setPose(e, "windup"); e.jitter = 1;
    if (!ai.aim && ai.t < shot.windup * (1 - AIM_LOCK)) ai.aim = {x: t.x + t.w / 2, y: t.y + t.h / 2};
    if ((ai.t -= dt) <= 0) {
      const at = ai.aim && shot.beam ? ai.aim : {x: t.x + t.w / 2, y: t.y + t.h / 2};
      fireShot(game, e, shot, at.x, at.y); ai.mode = "move"; ai.cool = shot.cooldown + game.rng.range(0, CASTER_COOLDOWN_JITTER); ai.fireT = CASTER_FIRE_POSE;
    }
    return true;
  }
  if (ai.cool <= 0 && los && d.dist < sightPx(e)) { ai.mode = "windup"; ai.t = shot.windup; ai.aim = null; telegraph(game, e, shot.windup, "tele_charge", "#ffd0a0"); return true; }
  if (ai.fireT > 0) setPose(e, "fire");
  return false;
}

/** Command (archetype: `update` moves one creature per step). Caster: keeps its distance (retreats when the player is near, approaches when far), then stops, flashes (wind-up) and fires `shot`. Flying or walking. */
export const caster = {
  physics: "param",
  init(e, game) { Object.assign(e.ai, {mode: "move", cool: game.rng.range(0.5, 1.5), phase: game.rng.range(0, Math.PI * 2), home: {x: e.x + e.w / 2, y: e.y + e.h / 2}, dir: 1, fireT: 0}); },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null, speed = speedOf(e);
    ai.phase += dt;
    const seen = !!d && d.dist < sightPx(e);
    setPose(e, "idle");
    if (!seen && ai.mode === "windup") ai.mode = "move";
    if (p.fly) {
      const casting = seen && castCycle(game, e, dt, t, d, () => { e.vx = approach(e.vx, 0, speed * 4 * dt); e.vy = approach(e.vy, 0, speed * 4 * dt); });
      if (!casting) flyKeepRange(game, e, dt, t, d, seen, speed);
      airStep(game, e, dt);
    } else {
      const casting = seen && castCycle(game, e, dt, t, d, () => { e.vx = approach(e.vx, 0, speed * 6 * dt); });
      if (casting) groundStep(game, e, dt);
      else if (!seen) walkAI(game, e, dt);
      else {
        const want = d.dist < p.near * TILE ? -sign(d.dx) * speed : d.dist > p.far * TILE ? sign(d.dx) * speed : 0;
        walkStep(game, e, dt, want, {chase: true});
      }
    }
    if (d && seen) e.facing = sign(d.dx, e.facing);
  },
};

/** Command. Flying caster movement outside a cast: keep a distance band from the player, a little above him, bobbing; wander when he is far. */
function flyKeepRange(game, e, dt, t, d, seen, speed) {
  const ai = e.ai, p = e.def.params, accel = speed * 3;
  if (!seen) {
    ai.goalT = (ai.goalT ?? 0) - dt;
    if (!ai.goal || ai.goalT <= 0) { ai.goal = {x: ai.home.x + game.rng.range(-5, 5) * TILE, y: ai.home.y + game.rng.range(-2, 2) * TILE}; ai.goalT = game.rng.range(1.5, 3.5); }
    steerTo(e, ai.goal.x, ai.goal.y, speed * 0.4, accel, dt);
    return;
  }
  const mid = ((p.near + p.far) / 2) * TILE, bob = Math.sin(ai.phase * CASTER_BOB_RATE) * CASTER_BOB;
  if (d.dist < p.near * TILE || d.dist > p.far * TILE) {
    const ux = -d.dx / (d.dist || 1), uy = -d.dy / (d.dist || 1);
    steerTo(e, t.x + t.w / 2 + ux * mid, t.y + t.h / 2 + uy * mid - CASTER_ABOVE_TILES * TILE + bob, speed, accel, dt);
  } else { e.vx = approach(e.vx, 0, accel * dt); e.vy = approach(e.vy, bob * 4, accel * dt); }
}

/** Command (archetype: `update` moves one creature per step). Turret: does not move. Shoots `shot` at the player in range and sight after a telegraphed wind-up. */
export const turret = {
  physics: "ground",
  init(e, game) { Object.assign(e.ai, {mode: "move", cool: game.rng.range(0.5, 1.5)}); },
  update(e, game, dt) {
    const p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null;
    const inRange = !!d && d.dist < p.range * TILE;
    e.vx = 0; setPose(e, "idle");
    if (inRange) castCycle(game, e, dt, t, d, () => {}); else e.ai.mode = "move";
    groundStep(game, e, dt);
    if (d) e.facing = sign(d.dx, e.facing);
  },
};
