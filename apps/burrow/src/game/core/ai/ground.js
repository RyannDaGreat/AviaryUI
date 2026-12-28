/**
 * Ground archetypes: walker, hopper, charger and mimic. Each is `{physics, init(e, game), update(e, game, dt), onHurt?(game, e, dealt, hit)}`.
 * `physics` tells updateCreatures how to move a stunned body: "ground" (gravity and tiles), "air" (tiles, no gravity) or "free" (no tiles).
 */
import {walkAI, groundStep, delta, playerTarget, sightPx, setPose, telegraph, approach, sign, probeAhead, jumpUp, dust, faceMotion, clamp} from "./common.js";
import {TILE} from "../../consts.js";

const HOP_FRICTION = 800;  // px/s^2 a resting hopper loses sideways speed
const HOP_NEAR = 48;  // px: closer than this a hopper takes a short hop so it does not overshoot
const HOP_MIN_FRACTION = 0.35;  // shortest hop as a fraction of full hop speed
const HOP_WANDER_FRACTION = 0.6;  // hop speed while wandering
const SQUASH_CROUCH = {sx: 1.15, sy: 0.8};  // sprite squash while a hopper loads its jump
const STRETCH_AIR = {sx: 0.92, sy: 1.12};  // and stretch while it flies
const CHARGER_RANGE_TILES = 8;  // a charger starts its wind-up from this far
const CHARGER_ROW_TILES = 3;  // and only when the player is within this many tiles vertically
const RUSH_DAMAGE = 1.3;  // contact damage multiplier while rushing
const CHARGER_WALK_FRACTION = 0.8;  // approach speed between rushes
const RUSH_RECOVER_COOLDOWN = 0.6;  // seconds after a rush before the next wind-up may start
const RUSH_ACCEL = 2400;  // px/s^2: a rush reaches full speed almost at once
const DAZED_DAMAGE_TAKEN = 1.5;  // a charger that hit a wall takes this much more damage
const DAZE_PARTICLES = 6;
const TELEGRAPH_JITTER = 1;  // px a winding-up body shakes

/** Command (archetype: `update` moves one creature per step). Walker: patrols, turns at walls and ledges, jumps steps and short gaps, hunts the player in sight. */
export const walker = {
  physics: "ground",
  init(e) { e.ai.dir = 1; e.ai.think = 0; },
  update(e, game, dt) { walkAI(game, e, dt); },
};

/** Command (archetype: `update` moves one creature per step). Hopper: rests, squashes (telegraph), then jumps in an arc toward the player. */
export const hopper = {
  physics: "ground",
  init(e, game) { e.ai.phase = "rest"; e.ai.timer = game.rng.range(0.2, 1); e.ai.dir = 1; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null;
    const chasing = !!d && d.dist < sightPx(e);
    if (!e.onGround && ai.phase !== "air") ai.phase = "air";
    if (e.onGround && ai.phase === "air") { ai.phase = "rest"; ai.timer = game.rng.range(p.rest[0], p.rest[1]); e.vx = 0; }
    e.sx = 1; e.sy = 1;
    if (ai.phase === "rest") {
      e.vx = approach(e.vx, 0, HOP_FRICTION * dt);
      ai.timer -= dt;
      setPose(e, "idle");
      if (ai.timer <= 0) { ai.phase = "crouch"; ai.timer = p.crouch; ai.dir = chasing ? sign(d.dx) : game.rng.sign(); telegraph(game, e, p.crouch, "tele_charge", "#ffffff"); }
    } else if (ai.phase === "crouch") {
      e.vx = 0; ai.timer -= dt; setPose(e, "crouch"); e.sx = SQUASH_CROUCH.sx; e.sy = SQUASH_CROUCH.sy;
      if (ai.timer <= 0 && e.onGround) {
        const reach = chasing ? clamp(Math.abs(d.dx) / HOP_NEAR, HOP_MIN_FRACTION, 1) : HOP_WANDER_FRACTION;
        e.vx = ai.dir * p.hopVx * reach * (e.speedMul ?? 1);
        e.vy = -p.hopVy;
        e.onGround = false; ai.phase = "air";
      }
    } else { setPose(e, "jump"); e.sx = STRETCH_AIR.sx; e.sy = STRETCH_AIR.sy; }
    groundStep(game, e, dt);
    if (e.hitWall) e.vx = 0;
    faceMotion(e, ai.dir);
  },
};

/** Command (archetype: `update` moves one creature per step). Charger: walks up to the player, stops and shakes (wind-up), rushes in a straight line, and is dazed if it hits a wall. */
export const charger = {
  physics: "ground",
  init(e) { e.ai.dir = 1; e.ai.mode = "walk"; e.ai.t = 0; e.ai.cool = 0; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params;
    ai.cool = Math.max(0, ai.cool - dt);
    e.jitter = 0; e.vulnerable = false;
    if (ai.mode === "walk") {
      const r = walkAI(game, e, dt, {speedMul: CHARGER_WALK_FRACTION});
      const close = r.chasing && Math.abs(r.d.dx) < CHARGER_RANGE_TILES * TILE && Math.abs(r.d.dy) < CHARGER_ROW_TILES * TILE;
      if (close && e.onGround && ai.cool <= 0) { ai.mode = "windup"; ai.t = p.windup; ai.dir = sign(r.d.dx); telegraph(game, e, p.windup, "tele_charge", "#ffd070"); }
    } else if (ai.mode === "windup") {
      e.vx = approach(e.vx, 0, 2 * HOP_FRICTION * dt); e.dmgMul = 0; e.jitter = TELEGRAPH_JITTER; setPose(e, "windup");
      groundStep(game, e, dt); e.facing = ai.dir;
      if ((ai.t -= dt) <= 0) { ai.mode = "rush"; ai.t = p.rushTime; }
    } else if (ai.mode === "rush") {
      e.dmgMul = RUSH_DAMAGE; setPose(e, "rush");
      e.vx = approach(e.vx, ai.dir * p.rushSpeed * (e.speedMul ?? 1), RUSH_ACCEL * dt);
      const look = e.onGround ? probeAhead(game.world, e, ai.dir, 99) : {wallH: 0};
      if (look.wallH > 0 && look.wallH <= (p.jump ?? 1)) jumpUp(e, look.wallH);
      groundStep(game, e, dt); e.facing = ai.dir;
      if (e.hitWall) { ai.mode = "dazed"; ai.t = p.daze; e.vx = -ai.dir * 60; e.vy = -140; game.emit("sfx", {key: "thud", x: e.x, y: e.y}); game.emit("shake", {amount: 2, time: 0.15}); dust(game, e, DAZE_PARTICLES, ["#c8c0b0"]); }
      else if ((ai.t -= dt) <= 0) { ai.mode = "recover"; ai.t = p.recover; }
    } else if (ai.mode === "dazed") {
      e.vx = approach(e.vx, 0, HOP_FRICTION * dt); e.dmgMul = 0.5; e.vulnerable = true; setPose(e, "dazed");
      groundStep(game, e, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "walk"; ai.cool = RUSH_RECOVER_COOLDOWN; }
    } else {  // recover
      e.vx = approach(e.vx, 0, HOP_FRICTION * dt); setPose(e, "idle");
      groundStep(game, e, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "walk"; ai.cool = RUSH_RECOVER_COOLDOWN; }
    }
  },
  damageTaken(e) { return e.vulnerable ? DAZED_DAMAGE_TAKEN : 1; },
};

/** Command (archetype: `update` moves one creature per step). Mimic: sits still looking like a chest (harmless, no health bar); when the player comes near or hits it, it shakes (wind-up), pops open and fights like a charger. */
export const mimic = {
  physics: "ground",
  init(e, game) { charger.init(e, game); e.ai.mode = "disguised"; e.noHealthBar = true; },
  update(e, game, dt) {
    const ai = e.ai, p = e.def.params, t = playerTarget(game), d = t ? delta(e, t) : null;
    if (ai.mode === "disguised") {
      e.dmgMul = 0; setPose(e, "disguise"); e.vx = 0; groundStep(game, e, dt);
      if (ai.provoked || (d && d.dist < p.reveal * TILE)) { ai.mode = "reveal"; ai.t = p.revealWindup; telegraph(game, e, p.revealWindup, "tele_pop", "#c898f0"); }
    } else if (ai.mode === "reveal") {
      e.dmgMul = 0; e.jitter = TELEGRAPH_JITTER; setPose(e, "reveal"); e.vx = 0; groundStep(game, e, dt);
      if ((ai.t -= dt) <= 0) { ai.mode = "walk"; e.noHealthBar = false; e.jitter = 0; game.emit("shake", {amount: 1.5, time: 0.12}); }
    } else charger.update(e, game, dt);
  },
  onHurt(game, e) { if (e.ai.mode === "disguised") e.ai.provoked = true; },
  damageTaken: charger.damageTaken,
};
