/**
 * The player: body, movement (walk, sprint, sneak, swim, climb, fly, glide), survival numbers (health, hunger, breath)
 * and fall damage. Reads input each frame; reports sounds and hurt events through `emit`.
 */
import {walkAxis} from "./input.js";
import {moveBody, surroundings} from "./physics.js";
import {eyeDropOf, standUp} from "./furniture/sit.js";
import {glide, hang, BOOST_TIME, HANG_TURN_RATE, HANG_LAUNCH_SPEED} from "./glide.js";
import {SPECTATOR, SPECTATOR_START_SPEED, spectatorStep} from "./spectator.js";
import {SWIM, POOL_EXIT, updateSwim, swimWish, swimVelocity, swimBob, lyingFlat, approachVelocity, treadVy, canPullOut} from "./swim.js";
import {NO_MOVE_GEAR, moveMultipliers, iceAccel, fallCap, clawGrips, clawSpeed} from "./gaps/movegear/rules.js";
import {newAirState, walkOnWater, settleOnWater, stepAirGear} from "./gaps/movegear/body.js";
import {takeoffSpeed} from "./jumpfloor.js";
import {FLIP_RATE, flipBody, mirrorWorld, mirrorInput, eyeOver} from "./gravity/flip.js";
import {isPathKey} from "./pathblocks.js";
import {EXHAUSTION, START_SATURATION, FAST_COST, SLOW_COST, REGEN, regenMode, regenPeriod, fedHunger, fedSaturation, drainedHunger, drainedSaturation} from "./saturation.js";

/** Worn armour effects when nothing is worn (armor/catalog.js wornEffects of an empty set). */
const NO_GEAR = Object.freeze({points: 0, glow: 0, breath: 1, heat: 0, warm: 0, fall: 0, swim: 0, shield: 0, ...NO_MOVE_GEAR});
/** Seconds a splash must be after the last one (the waterline of a pool flickers when the player walks along it). */
/** Blocks climbed between two climbing sounds (about one rung of a ladder). */
const CLIMB_STEP = 0.5;
const SPLASH_COOLDOWN = 0.5;
/** Drips after leaving water: only a body that was wet for DRIP_MIN_WET seconds drips, for DRIP_PER_WET_SECOND seconds per second it was wet, at most DRIP_MAX. */
const DRIP_MIN_WET = 0.5, DRIP_PER_WET_SECOND = 1.2, DRIP_MAX = 4;
/** A fall of more than this many blocks (a drop of one block, a jump off a ledge) makes the landing sound and dust; a hop does not (a stair is half a block). */
const LAND_EVENT_FALL = 0.9;
/** A player who falls this far under the world floor is hurt and sent back to the spawn. */
export const VOID_DEPTH = 30;
export const PLAYER = {
  width: 0.6, height: 1.8, eye: 1.62, sneakEye: 1.42,
  walk: 4.4, sprint: 6.6, sneak: 1.7, swim: 2.4, fly: 11, flySprint: 22, climb: 3.4,
  gravity: 30, terminalFall: 55, jump: 9.6, groundAccel: 70, iceAccel: 3.2, airAccel: 14, waterAccel: 9,
  stepDistance: 2.1, safeFall: 3.2, maxHealth: 20, maxHunger: 20, maxBreath: 14,
  doubleTap: 0.4, stepHeight: 0.6,
};
/**
 * Relative speed of a made path (pathblocks.js) under the feet of any walker, villager or player: the sprint speed over the walking speed (6.6 / 4.4 = 1.5), so on a path a walker goes as fast as a sprint and pays the cost of a walk;
 * no speed is above the player's sprint. The one surface rule. Not approved by owner.
 */
export const PATH_BONUS = PLAYER.sprint / PLAYER.walk;

/** Pure function. Gravity of a world as a share of the usual (the Moon's is 0.3: space/worlds.js, read through the terrain). @example gravityOf({terrain: {}}) // 1 */
export const gravityOf = world => world.terrain?.gravityScale ?? 1;

/** Input actions that make a seated player stand up. */
const SEAT_RELEASE_KEYS = ["forward", "back", "left", "right", "jump", "sneak"];

/** Seconds between two presses of the forward key that start a sprint (double-tap W). */
export const SPRINT_TAP_WINDOW = 0.3;
/** A tap-started sprint ends when a wall stops you and your forward speed is below this share of walking speed. */
const WALL_STOP_SHARE = 0.5;
/** Air acceleration (blocks per second squared) while flung (out of a gate or off a launch pad): the speed is kept, only a little steering is left. */
const FLUNG_AIR_ACCEL = 2;

/** Gliding ends on landing: horizontal speed is cut to this share (you skid to a stop on the ground), and an impact faster than this (blocks/s down) is a hard landing. */
const GLIDE_LANDING_KEEP = 0.4, GLIDE_HARD_LANDING = 12;
/** A rigged hang glider opens once you have fallen this many blocks (a stair or a ramp step down is less, so running down a ramp does not spend the wing). */
const HANG_OPEN_FALL = 2;

/** Seconds after the feet clear the surface in which a swimmer can still pull out (the head of a swimmer rises a little above the water). */
const SWIM_GRACE = 0.4;
/** Seconds after the last ladder cell in which holding jump or forward carries you over the top (a ladder ends at the wall top). */
const TOP_OUT_TIME = 0.25;
/** How quickly the eye height follows sneaking, per second. */
const EYE_EASE = 18;
/** Seconds of invulnerability after a hit. */
const HURT_COOLDOWN = 0.55;
/** Seconds between damage ticks from standing in lava or touching a cactus. */
export const ENV_DAMAGE_PERIOD = 0.5;
/** Drowning: health lost per hit and seconds between hits once the breath is gone (creatures drown by the same rule: hazards.js). */
export const DROWN_DAMAGE = 2, DROWN_PERIOD = 1;

export class Player {
  constructor() {
    this.body = {x: 0, y: 80, z: 0, w: PLAYER.width, h: PLAYER.height, vx: 0, vy: 0, vz: 0, onGround: false};
    this.yaw = 0; this.pitch = 0;
    this.mode = "survival";
    this.flying = false;
    this.spectatorSpeed = SPECTATOR_START_SPEED;  // blocks per second in spectator mode (the wheel changes it: spectator.js)
    this.health = PLAYER.maxHealth; this.hunger = PLAYER.maxHunger; this.breath = PLAYER.maxBreath;
    this.saturation = START_SATURATION; // the hidden buffer behind hunger (saturation.js)
    this.invuln = 0; this.dead = false;
    this.fallDistance = 0; this.stepAcc = 0; this.climbAcc = 0; this.envTimer = 0; this.healTimer = 0; this.drownTimer = 0;
    this.sprinting = false; this.tapSprint = false; this.lastForwardTap = -10; this.sneaking = false; this.gliding = false; this.wing = "leaf"; this.rigged = false; this.boostTime = 0; this.inWater = false; this.inLava = false; this.underwater = false;
    this.lastJumpTap = -10; this.jumpWasDown = false; this.time = 0;
    this.flipC = null; this.flipWas = null; this.flipBlend = 0; this.flipFall = false; // a room with flipped gravity: its mirror constant (gravity/flip.js), how far the view has turned over (0..1), a fall that began by the flip (never hurts)
    this.eyeHeight = PLAYER.eye; this.climbTimer = 0; this.swimTimer = 0; this.tiredWarned = false;
    this.swimming = false; this.swimPhase = 0; // fast swimming, lying flat (swim.js)
    this.wasWet = null; this.wetFor = 0; this.splashCooldown = 0; this.dripTime = 0; this.dripMax = 1; // entering and leaving water: the splash, the drips of a wet body (below, `trackWater`)
    this.external = null; // {vx, vy, vz} set by hooks and explosions, consumed on the next update
    this.locked = null;   // while riding a zip line: {x, y, z} position override
    this.seat = null;     // while sitting on furniture: {x, y, z} the body is pinned to (furniture/sit.js)
    this.spawn = [0, 80, 0];
    this.speedBoost = 0;
    this.speedScale = 1; // set by the /speed command: scales every kind of movement
    this.curseSpeed = 1; this.vampire = false; // the vampire's curse (vampire/curse.js): its speed factor, and whether the player is one of them now
    this.gear = NO_GEAR;  // effects of the worn armour (armor/catalog.js wornEffects), set by the game every frame
    this.air = newAirState(); // state of the movement gear: extra jumps, rocket, claws, water walking, queued sounds (gaps/movegear/body.js)
    this.hookVel = null; // [vx, vy, vz] while a reel hook pulls the player
    /** True from a portal exit or a launch pad until the next landing: the air does not slow you and the landing does not hurt (testlab/). */
    this.flung = false;
    /** True from a steam-vent lift until the next landing, which then does not hurt (ages/blocks.js `steamLift`). */
    this.steamLifted = false;
    /** Downward speed (negative vy) the body had the frame it landed, else 0: a floor gate entered on landing keeps it (portals.js). */
    this.landedVy = 0;
  }

  /** Query. Eye position [x, y, z]. */
  get eye() { return [this.body.x, this.body.y + eyeOver(this.eyeHeight, this.body.h, this.flipBlend) - eyeDropOf(this.seat) + swimBob(this.swimPhase), this.body.z]; }

  /** Query. Unit look direction [x, y, z]. */
  get dir() { return [-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]; }

  /** Command. Puts the player at a position, clearing motion. */
  teleport(x, y, z) { Object.assign(this.body, {x, y, z, vx: 0, vy: 0, vz: 0}); this.fallDistance = 0; this.wasWet = null; } // wasWet null: the next frame adopts the new surroundings without a splash

  /**
   * Command. Stands the body up for a pin (a seat, a boat, a zip line): full height, no fast swim, the eye at the standing height at once. The pinned branches of `step`
   * return before the swim and eye code runs, so a player who boarded lying flat in the water kept an eye 0.4 over its feet and sat with the eye under the water.
   * Changes body.h, swimming, swimPhase, eyeHeight.
   */
  standTall() { this.body.h = PLAYER.height; this.swimming = false; this.swimPhase = 0; this.eyeHeight = PLAYER.eye; }

  /** Command. Adds a velocity change (recoil, knockback, explosions). */
  push(vx, vy, vz) { this.body.vx += vx; this.body.vy += vy; this.body.vz += vz; this.body.onGround = false; }

  /**
   * Command. Applies damage unless invulnerable; returns whether it landed.
   * @param {number} amount - health points (already reduced by armour)
   * @param {(type: string, data?: object) => void} emit
   * @param {string} [cause] - "fall", "drown" or "burn" picks the voice (sfx/body.js `hurtSound`); other hurts leave it out
   */
  hurt(amount, emit, cause) {
    if (this.dead || this.mode !== "survival" || this.invuln > 0 || amount <= 0) return false;  // creative and spectator are never hurt
    this.health = Math.max(0, this.health - amount);
    this.invuln = HURT_COOLDOWN;
    emit("hurt", {amount, cause});
    if (this.health <= 0) { this.dead = true; emit("die", {cause}); }  // the cause names the death on the death card
    return true;
  }

  /**
   * Command. Slow harm that is not a hit: takes health with no grace time, no knock, no cry and no red flash, and stops natural healing for a moment
   * (the Moon's radiation, space/radiation.js). It can kill: the death goes through the usual "die" event. Creative and spectator are never harmed.
   *
   * @param {number} amount - health points (may be a fraction: the caller adds up small shares each frame)
   * @param {(type: string, data?: object) => void} emit
   */
  drain(amount, emit) {
    if (this.dead || this.mode !== "survival" || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.healTimer = 0;
    if (this.health <= 0) { this.dead = true; emit("die"); }
  }

  /** Command. Fall damage, less the share worn spring boots soak up (armor/catalog.js). Returns whether it hurt. */
  hurtByFall(amount, emit) { return this.hurt(Math.round(amount * (1 - this.gear.fall)), emit, "fall"); }

  /** Command. Restores the player after death. */
  respawn() {
    this.dead = false; this.health = PLAYER.maxHealth; this.hunger = PLAYER.maxHunger; this.saturation = START_SATURATION; this.breath = PLAYER.maxBreath; this.invuln = 2;
    this.teleport(...this.spawn);
  }

  /**
   * Command. Advances the player one frame.
   *
   * @param {number} dt - seconds
   * @param {object} world
   * @param {import("./input.js").Input} input
   * @param {object} ctx
   * @param {boolean} ctx.glider - wearing a leaf glider (chest slot)
   * @param {boolean} [ctx.hangHeld] - a Hang Glider is the held item
   * @param {(body: object) => number} [ctx.rise] - blocks per second the air rises at the body (thermals), asked only while hang gliding
   * @param {(type: string, data?: object) => void} ctx.emit - "step" {material}, "land" {hard}, "hurt", "die", "splash", "jump" {material}
   */
  update(dt, world, input, ctx) {
    const C = this.flipC;
    this.flipBlend += ((C === null ? 0 : 1) - this.flipBlend) * Math.min(1, dt * FLIP_RATE);
    if (C !== this.flipWas) { this.flipWas = C; if (this.flipBlend > 0 || C !== null) { this.fallDistance = 0; this.flipFall = true; } } // the room turned over: the fall to its new floor is no fall
    if (C === null) { this.step(dt, world, input, ctx); return; }
    flipBody(this.body, C); // the step runs in a world mirrored about the room's middle, where the room's ceiling is the floor
    this.step(dt, mirrorWorld(world, C), mirrorInput(input), ctx);
    flipBody(this.body, C);
  }

  /** Command. One frame of body physics, in whatever world it is given (the mirror of the real one in a flipped room). Same arguments as `update`. */
  step(dt, world, input, ctx) {
    this.time += dt;
    const b = this.body;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dead) return;
    if (this.seat) {
      if (SEAT_RELEASE_KEYS.some(k => input.isDown(k)) && !this.seat.asm?.belted?.()) standUp(this); // a ride's belt (funfair/runtime.js) holds its rider while it moves
      else { this.standTall(); b.x = this.seat.x; b.y = this.seat.y; b.z = this.seat.z; b.vx = b.vy = b.vz = 0; return; }
    }
    if (this.locked) { this.standTall(); b.x = this.locked.x; b.y = this.locked.y; b.z = this.locked.z; b.vx = b.vy = b.vz = 0; return; }
    walkOnWater(this, world, input.isDown("sneak"), dt); // Water Walking Boots put the body on the surface before it is read (gaps/movegear/body.js)
    const env = surroundings(world, b);
    this.inWater = env.water; this.inLava = env.lava; this.underwater = env.headWater || env.headLava;
    this.trackWater(dt, env.water || env.feetWater, ctx.emit);
    if (this.mode === SPECTATOR) { spectatorStep(this, input, dt, PLAYER); return; }  // free flight through blocks; water and lava only tint the view
    this.swimTimer = env.water ? SWIM_GRACE : Math.max(0, this.swimTimer - dt);
    this.climbTimer = env.climb && !env.water ? TOP_OUT_TIME : Math.max(0, this.climbTimer - dt);
    const topOut = !env.climb && this.climbTimer > 0 && !this.flying && (input.isDown("jump") || input.isDown("forward")); // at the ladder's top: step on over the edge
    const fwd = topOut ? 1 : walkAxis(input, "forward", "back"); // analog: a touch stick or game pad walks slowly when pushed lightly (input.js)
    const side = walkAxis(input, "right", "left");
    const jumpDown = input.isDown("jump");
    this.sneaking = input.isDown("sneak") && !this.flying;
    // creative: double-tap jump to toggle flight
    if (this.mode === "creative" && jumpDown && !this.jumpWasDown) {
      if (this.time - this.lastJumpTap < PLAYER.doubleTap) { this.flying = !this.flying; this.lastJumpTap = -10; } else this.lastJumpTap = this.time;
    }
    if (this.mode !== "creative") this.flying = false;
    const jumpEdge = jumpDown && !this.jumpWasDown;
    this.jumpWasDown = jumpDown;
    this.updateTapSprint(input, fwd, env);
    const sprintHeld = input.isDown("sprint") || this.tapSprint;
    this.sprinting = sprintHeld && fwd > 0 && !this.sneaking && this.hunger > 3 || (this.flying && sprintHeld);
    // sprinting in water is fast swimming: lying flat, where you look (swim.js); treading water otherwise
    updateSwim(this, world, env, {fwd, sprintHeld, fed: this.hunger > 3 || this.mode !== "survival", standHeight: PLAYER.height, dt, emit: ctx.emit});
    if ((env.water || env.lava) && !this.swimming && !this.flying) this.sprinting = false;
    const flat = lyingFlat(b, PLAYER.height);
    this.eyeHeight += ((flat ? SWIM.eye : this.sneaking ? PLAYER.sneakEye : PLAYER.eye) - this.eyeHeight) * Math.min(1, dt * EYE_EASE);
    if (sprintHeld && fwd > 0 && !this.sneaking && this.hunger <= 3) { if (!this.tiredWarned) ctx.emit("tired"); this.tiredWarned = true; } else if (this.hunger > 3) this.tiredWarned = false;
    // glider (worn on the back): a jump press while falling spreads the wings; landing, water, a ladder, a wall, flying or sneaking folds them
    // the hang glider (held, wing up: `rigged`): it opens the moment the feet leave the ground, whether by a jump, a ramp or a cliff
    const airborneFree = !b.onGround && !this.flying && !env.water && !env.lava && !env.climb;
    if (!ctx.hangHeld || env.water || env.lava || env.climb || this.flying || input.wasPressed("sneak")) this.rigged = false;
    if (!this.gliding && ctx.glider && jumpEdge && airborneFree && b.vy < 0) { this.gliding = true; this.wing = "leaf"; this.fallDistance = 0; ctx.emit("glide_open"); }  // the wings catch the fall
    else if (!this.gliding && this.rigged && airborneFree && this.fallDistance >= HANG_OPEN_FALL) { this.launchHang(); ctx.emit("glide_open"); }
    else if (this.gliding && (b.onGround || env.water || env.lava || env.climb || this.flying || (this.wing === "leaf" && !ctx.glider) || input.wasPressed("sneak"))) this.stopGliding(ctx);
    this.boostTime = this.gliding ? Math.max(0, this.boostTime - dt) : 0;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = -sin * fwd + cos * side, wz = -cos * fwd - sin * side;
    const len = Math.hypot(wx, wz);
    if (len > 1) { wx /= len; wz /= len; }
    let speed = this.flying ? (this.sprinting ? PLAYER.flySprint : PLAYER.fly) : this.sneaking || flat ? PLAYER.sneak : this.sprinting ? PLAYER.sprint : PLAYER.walk; // flat on land (a low gap): a crawl
    if (env.water || env.lava) speed = PLAYER.swim * (env.lava ? 0.6 : 1 + this.gear.swim);
    speed *= env.slow < 1 && !this.flying ? Math.max(env.slow, 0.3) : 1;
    speed *= b.onGround && !this.flying && !this.sprinting && !env.water && !env.lava && isPathKey(env.under?.key) ? PATH_BONUS : 1; // a made path under the feet: a walk is as fast as a sprint, a sprint is not faster (the one surface rule; the villagers' bodies have it too)
    const move = moveMultipliers(this.gear, b.onGround && !!env.under?.slip); // speed boots, jump boots, skates (gaps/movegear/rules.js)
    speed *= (1 + this.speedBoost) * this.speedScale * this.curseSpeed * move.speed;
    let accel = this.flying ? 40 : b.onGround ? (env.under?.slip ? iceAccel(this.gear, PLAYER.iceAccel, len > 0) : PLAYER.groundAccel) : PLAYER.airAccel;
    if (env.water || env.lava) accel = PLAYER.waterAccel;
    else if (this.flung && !b.onGround && !this.flying) accel = FLUNG_AIR_ACCEL;
    const approach = (v, target) => approachVelocity(v, target, accel, dt);
    const carry = b.onGround && !this.flying && env.carry; // escalator steps move whoever stands on them
    const stream = !this.flying && env.stream; // running water carries a swimmer (rapids, the foot of a fall)
    if (!this.gliding && !this.swimming) { b.vx = approach(b.vx, wx * speed + (carry ? carry[0] : 0) + (stream ? stream[0] : 0)); b.vz = approach(b.vz, wz * speed + (carry ? carry[1] : 0) + (stream ? stream[1] : 0)); }
    const takeoff = takeoffSpeed(PLAYER.jump * move.jump, PLAYER.gravity, gravityOf(world)); // a heavy world raises it just enough to still clear a block (jumpfloor.js)
    // vertical. Gravity moves the body by the mean of the old and the new speed: an exact parabola, so a jump is the same height at any frame rate
    this.air.clawing = clawGrips(this.gear, b, jumpDown, !env.climb && !env.water && !env.lava && !this.flying && !this.swimming && !this.gliding, PLAYER.climb); // Climbing Claws hold a wall (gaps/movegear/)
    let meanVy = null, endVy = null;
    if (this.gliding) {
      const gravity = PLAYER.gravity * gravityOf(world), boost = this.boostTime > 0;
      if (this.wing === "hang") { // A and D bank: the view turns, the heading follows it (glide.js)
        this.yaw -= side * HANG_TURN_RATE * dt;
        [b.vx, b.vy, b.vz] = hang([b.vx, b.vy, b.vz], this.dir, dt, gravity, {turn: side, rise: ctx.rise?.(b) ?? 0, boost});
      } else [b.vx, b.vy, b.vz] = glide([b.vx, b.vy, b.vz], this.dir, dt, gravity, boost);
      this.fallDistance = 0;
    } else if (this.flying) {
      b.vy = ((jumpDown ? 1 : 0) - (input.isDown("sneak") ? 1 : 0)) * speed * 0.8;
    } else if (this.swimming) {
      const swimSpeed = SWIM.speed * (1 + (this.gear?.swim ?? 0)) * (1 + this.speedBoost) * this.speedScale; // fin boots add a share (armor/catalog.js)
      const wish = swimWish(this.dir, this.yaw, fwd, side, swimSpeed, !env.headWater);
      if (stream) { wish[0] += stream[0]; wish[2] += stream[1]; }
      [b.vx, b.vy, b.vz] = swimVelocity([b.vx, b.vy, b.vz], wish, dt);
      this.fallDistance = 0;
    } else if (this.air.clawing) { // Climbing Claws: jump held against a wall climbs it (gaps/movegear/)
      b.vy = clawSpeed(this.gear, PLAYER.climb);
      this.fallDistance = 0;
    } else if (env.climb && !env.water) {
      b.vy = (jumpDown || fwd > 0) ? PLAYER.climb : input.isDown("sneak") ? -PLAYER.climb : 0;
      this.fallDistance = 0;
      this.climbAcc += Math.abs(b.vy) * dt;
      if (this.climbAcc > CLIMB_STEP) { this.climbAcc = 0; ctx.emit("step", {material: env.climbBlock.sound ?? "wood", def: env.climbBlock}); } // a rung or a handful of vine
    } else if (env.water || env.lava) {
      b.vy = treadVy(b.vy, jumpDown, this.sneaking, dt); // treading water: jump rises, sneak sinks faster (swim.js, the rule the villagers' bodies use too)
      if (env.water) this.fallDistance = 0;
    } else {
      const jumping = b.onGround && jumpDown, before = jumping ? takeoff : b.vy; // a jump starts at jump speed and falls like any other frame
      b.vy = Math.max(before - PLAYER.gravity * gravityOf(world) * dt, -fallCap(this.gear, PLAYER.terminalFall)); // an umbrella slows the fall
      meanVy = (before + b.vy) / 2; endVy = b.vy;
      if (jumping) { b.onGround = false; this.exhaust(EXHAUSTION.jump); ctx.emit("jump", {material: env.under?.sound ?? "stone"}); }
    }
    stepAirGear(this, env, {press: jumpEdge, held: jumpDown, jumpSpeed: takeoff, dt}); // extra jump, rocket burst, umbrella fall, gear sounds (gaps/movegear/body.js)
    // pull out of the water onto a bank: swimming up against a block whose top is within reach, with room above it
    if (!this.flying && this.swimTimer > 0 && (jumpDown || this.swimming && !this.underwater && fwd > 0) && b.hitWall && (wx || wz) && canPullOut(world, b, wx, wz)) { b.vy = POOL_EXIT.speed; b.onGround = false; }
    if (this.external) { b.vx += this.external.vx; b.vy += this.external.vy; b.vz += this.external.vz; this.external = null; b.onGround = false; }
    if (this.hookVel) { [b.vx, b.vy, b.vz] = this.hookVel; this.fallDistance = 0; }
    const wasGround = b.onGround, vyBefore = b.vy, moveVy = meanVy !== null && b.vy === endVy ? meanVy : b.vy; // a glider, a push or a hook changed vy: move by that instead
    this.landedVy = 0; const yBefore = b.y;
    moveBody(world, b, b.vx * dt, moveVy * dt, b.vz * dt, {edgeGuard: this.sneaking && !this.flying && wasGround, step: this.flying ? 0 : PLAYER.stepHeight});
    settleOnWater(this); // water walking: the surface is the floor (gaps/movegear/body.js)
    if (b.hitX) b.vx = 0; // only the blocked axis stops, so you slide along a wall at any frame rate
    if (b.hitZ) b.vz = 0;
    if (this.gliding && b.hitWall) this.stopGliding(ctx);
    if (this.tapSprint && b.hitWall && !this.swimming && -(b.vx * sin + b.vz * cos) < PLAYER.walk * WALL_STOP_SHARE) this.tapSprint = false; // a swimmer keeps swimming along a wall (and climbs out at a low bank)
    // landing: a glider lands with a skid
    // (the glide is not a fall: fallDistance stops growing while the wings are open, and a glide landing never hurts)
    if (this.gliding && b.onGround) { const hard = -vyBefore > GLIDE_HARD_LANDING; b.vx *= GLIDE_LANDING_KEEP; b.vz *= GLIDE_LANDING_KEEP; this.stopGliding(ctx); ctx.emit("land", {hard, material: env.under?.sound, def: env.under, fall: this.fallDistance}); this.fallDistance = 0; }
    if (!this.gliding && !(wasGround && b.onGround) && b.y < yBefore) this.fallDistance += yBefore - b.y; // the blocks the body really dropped this frame, landing frame included (not -vy * dt: that is the end speed times the frame, twice the distance in a 0.5 s frame that starts a fall)
    if (b.onGround && !wasGround) {
      this.landedVy = Math.min(vyBefore, 0);
      const lift = env.under?.steamLift ?? 0; // a steam vent (ages/blocks.js): landing on it never hurts, nor does the landing after its lift
      const safeFall = PLAYER.safeFall / gravityOf(world); // a fall hurts by the speed it lands with, which is the same for a fall 1/g times as long
      const hard = this.mode === "survival" && this.fallDistance > safeFall && !this.flung && !this.flipFall && !this.steamLifted && !lift && !env.under?.cushion; // a cushion block (jelly, syrup: sundries/blockdefs.js) breaks any fall
      const bounce = env.under?.bounce ?? 0;
      if (this.fallDistance > LAND_EVENT_FALL || bounce || lift) ctx.emit("land", {hard, bounce: bounce || lift, material: env.under?.sound, def: env.under, fall: this.fallDistance});
      if (this.mode === "survival" && hard && !env.water) this.hurtByFall(Math.floor((this.fallDistance - safeFall) * gravityOf(world)) + 1, ctx.emit);
      if (bounce) { b.vy = Math.max(-vyBefore, 6) * bounce; b.onGround = false; }
      this.steamLifted = lift > 0 && !this.sneaking; // sneak to stand on a vent
      if (this.steamLifted) { b.vy = lift; b.onGround = false; }
      this.fallDistance = 0;
    }
    if (b.onGround) { this.fallDistance = 0; this.flung = false; this.flipFall = false; }
    if (b.hitCeiling && b.vy > 0) b.vy = 0;
    // steps
    if (b.onGround && !this.flying && !this.swimming) { // no footsteps while swimming along the bottom
      this.stepAcc += Math.hypot(b.vx, b.vz) * dt;
      if (this.stepAcc > PLAYER.stepDistance * (this.sprinting ? 1.15 : this.sneaking ? 1.8 : 1)) { this.stepAcc = 0; ctx.emit("step", {material: env.under?.sound ?? "stone", def: env.under}); }
    } else this.stepAcc = 0;
    if (this.mode === "survival") this.survival(dt, env, ctx);
    else { this.health = PLAYER.maxHealth; this.hunger = PLAYER.maxHunger; this.breath = PLAYER.maxBreath; }
    if (b.y < (world.minY ?? 0) - VOID_DEPTH) { this.hurt(4, ctx.emit); if (!this.dead) this.teleport(this.spawn[0], this.spawn[1], this.spawn[2]); } // fell out under the world floor (world.minY: the deep band, or 0 in an Age)
  }

  /**
   * Command. Entering and leaving water. Entering reports "splash" {vy, speed, x, y, z} (vy the vertical and speed the horizontal velocity at the entry, before
   * the water slows them); leaving after a swim reports "leave_water" {wet, x, y, z} and starts the drip timer (`dripTime`, seconds left of dripping, of `dripMax`).
   * Spectators make no splash. A splash within SPLASH_COOLDOWN seconds of the last one is skipped, so the edge of a pool does not stutter.
   *
   * @param {number} dt - seconds
   * @param {boolean} wet - the feet or the chest are in water (physics.js `surroundings`)
   * @param {(type: string, data?: object) => void} emit
   */
  trackWater(dt, wet, emit) {
    this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    this.dripTime = Math.max(0, this.dripTime - dt);
    const b = this.body;
    if (this.wasWet !== null && this.mode !== SPECTATOR) {
      if (wet && !this.wasWet && !this.flying && this.splashCooldown <= 0) { this.splashCooldown = SPLASH_COOLDOWN; emit("splash", {vy: b.vy, speed: Math.hypot(b.vx, b.vz), x: b.x, y: b.y, z: b.z}); }
      if (!wet && this.wasWet && this.wetFor >= DRIP_MIN_WET) { this.dripMax = this.dripTime = Math.min(DRIP_MAX, this.wetFor * DRIP_PER_WET_SECOND); emit("leave_water", {wet: this.wetFor, x: b.x, y: b.y, z: b.z}); }
    }
    this.wetFor = wet ? this.wetFor + dt : 0;
    this.wasWet = wet;
  }

  /** Command. Right click with a Hang Glider: wing up (it opens when you step off an edge and fall) or wing down again. Returns whether it is up now. */
  rigHang() { return this.rigged = !this.rigged && !this.gliding; }

  /** Command. The hang glider opens: gliding starts, and the horizontal speed is raised to the launch speed along the heading (the run down the ramp). */
  launchHang() {
    const b = this.body, d = this.dir, c = Math.hypot(d[0], d[2]) || 1, h = Math.hypot(b.vx, b.vz);
    this.gliding = true; this.wing = "hang"; this.rigged = false; this.fallDistance = 0;
    if (h < HANG_LAUNCH_SPEED) { b.vx = d[0] / c * HANG_LAUNCH_SPEED; b.vz = d[2] / c * HANG_LAUNCH_SPEED; }
  }

  /** Command. Folds the wings. */
  stopGliding(ctx) { this.gliding = false; this.boostTime = 0; ctx.emit("glide_close"); }

  /** Command. A firework rocket pushes a glide along the look direction for a moment. Returns false when not gliding. */
  boostGlide() {
    if (!this.gliding) return false;
    this.boostTime = BOOST_TIME;
    return true;
  }

  /**
   * Command. Double-tap W: a second press of forward within SPRINT_TAP_WINDOW seconds of the first starts a sprint (`tapSprint`).
   * It lasts while forward is held and ends on release, sneaking, low hunger or entering lava. In water it is fast swimming. (Walls end it in `update`.)
   *
   * @param {import("./input.js").Input} input
   * @param {number} fwd - 1 forward, -1 back, 0 none
   * @param {{water: boolean, lava: boolean}} env
   */
  updateTapSprint(input, fwd, env) {
    if (input.wasPressed("forward")) {
      this.tapSprint = this.time - this.lastForwardTap < SPRINT_TAP_WINDOW;
      this.lastForwardTap = this.tapSprint ? -10 : this.time;
    }
    if (fwd <= 0 || this.sneaking || this.hunger <= 3 || env.lava) this.tapSprint = false; // in water a double tap starts fast swimming (swim.js)
  }

  /** Command. Pays a cost of living (a jump, a mined block, a swing, time passing): saturation first, then the hunger bar. Mutates `hunger` and `saturation`. */
  exhaust(cost) {
    this.hunger = drainedHunger(this.hunger, this.saturation, cost);
    this.saturation = drainedSaturation(this.saturation, cost);
  }

  /** Command. Eats: fills the bar by `points` and adds `saturation` (never above the bar). Mutates `hunger` and `saturation`. */
  feed(points, saturation) {
    this.hunger = fedHunger(this.hunger, points, PLAYER.maxHunger);
    this.saturation = fedSaturation(this.saturation, saturation, this.hunger);
  }

  /** Command. Hunger, saturation, healing, breath and environment damage. Healing is fast on a nearly full bar with saturation (saturation.js), slow on a lower bar. */
  survival(dt, env, ctx) {
    const sprint = this.sprinting && (Math.abs(this.body.vx) + Math.abs(this.body.vz) > 1);
    this.exhaust(dt * (sprint ? EXHAUSTION.sprint : EXHAUSTION.idle));
    const mode = regenMode(this.hunger, this.saturation);
    this.healTimer += dt;
    if (this.healTimer >= regenPeriod(mode)) {
      this.healTimer = 0;
      if (mode === REGEN.fast && this.health < PLAYER.maxHealth) { this.health = Math.min(PLAYER.maxHealth, this.health + 1); this.saturation = drainedSaturation(this.saturation, FAST_COST); }
      else if (mode === REGEN.slow && this.health < PLAYER.maxHealth) { this.health = Math.min(PLAYER.maxHealth, this.health + 1); this.exhaust(SLOW_COST); }
      else if (mode === REGEN.none && this.hunger <= 0 && this.health > 1) this.hurt(1, ctx.emit);
    }
    if (this.underwater) {
      this.breath = Math.max(-1, this.breath - dt / this.gear.breath);  // a diving helm makes it last longer
      if (this.breath < 0) { this.drownTimer += dt; if (this.drownTimer > DROWN_PERIOD) { this.drownTimer = 0; this.hurt(DROWN_DAMAGE, ctx.emit, "drown"); } }
    } else { this.breath = Math.min(PLAYER.maxBreath, this.breath + dt * 6); this.drownTimer = 0; }
    this.envTimer += dt;
    if (env.damage > 0 && this.envTimer >= ENV_DAMAGE_PERIOD) { this.envTimer = 0; this.hurt(env.lava ? Math.max(1, Math.round(env.damage * (1 - this.gear.heat))) : env.damage, ctx.emit, env.lava ? "burn" : undefined); if (env.lava) ctx.emit("lava"); }  // heat armour takes a share off lava
    else if (env.damage === 0) this.envTimer = ENV_DAMAGE_PERIOD;
  }
}
