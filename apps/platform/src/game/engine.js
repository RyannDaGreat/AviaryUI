/* The game simulation: one fixed step at a time, deterministic, with no DOM, audio or drawing. Sounds, music cues and
   screen shake leave the step as `game.events`, which the runner drains; the renderer reads the state. So the whole game
   runs headless in node for tests.
   Coordinates: world px; a body's (x, y) is the bottom-centre of its box. */

import {TILE, PHYS, PLAYER_SMALL, PLAYER_BIG, CAMERA, STEP_HZ, HURRY_SECONDS, ENEMY_GRAVITY} from "./constants.js";
import {solidity, TILE_BY_CODE, EMPTY} from "./tiles.js";
import {ENTITY_BY_TYPE} from "./entities.js";
import {boxOf, overlaps, moveX, moveY, standingOnTiles, boxHitsSolid} from "./physics.js";

/* Enemy and object tuning (px per step, steps). */
const ENEMY_MAX_FALL = 5;
const WADDLER_SPEED = 0.45;
const SPIKEBACK_SPEED = 0.32;
const HOPPER_WAIT = 70;  // steps on the ground between hops
const HOPPER_HOP_SPEED = 0.9;  // forward speed during a hop
const FLUTTER_PERIOD = 200;  // steps for one full back-and-forth
const ICICLE_TRIGGER_X = 28;  // px either side of the icicle that wakes it
const ICICLE_SHAKE = 24;  // steps of warning wobble before it drops
const CANNON_RANGE = 15 * TILE;  // a cannon fires only while the player is this close (horizontally)
const SHOT_SPEED = 1.35;
const SHOT_LIFE = 600;
const CHARGER_WALK = 0.35;
const CHARGER_RUN = 2.7;
const CHARGER_SIGHT = 8 * TILE;
const CHARGER_STUN = 90;
const CHARGER_HP = 2;  // stomps (or three snowballs: SNOWBALL_DAMAGE each)
const SNOWBALL_DAMAGE = 0.7;
const SNOWBALL_SPEED = 3.2;
const SNOWBALL_BOUNCE = 2.6;
const ITEM_SLIDE = 0.8;  // a herring out of a block slides along the floor
const EMERGE_STEPS = 32;  // an item rises out of its block over this many steps
const SQUASH_STEPS = 30;  // a stomped seal stays flat this long
const STOMP_ALLOWANCE = 7;  // px: the player's feet may be this far below an enemy's top and still stomp
const BUMP_STEPS = 10;  // a bumped block rises and falls over this many steps
const CRUMBLE_SHAKE = 28;  // steps standing on a crumble block before it falls
const CRUMBLE_RESPAWN = 260;  // steps until it comes back
const DYING_STEPS = 110;  // the death hop plays this long before a respawn
const WIN_STEPS = 200;  // the win walk and jingle
const SPRING_STEPS = 12;  // a spring stays compressed this long after a bounce
const SPRING_HELD_BONUS = 0.6;  // holding jump on a spring launches a little higher
const APEX_SPEED = 0.7;  // near the top of a held jump gravity halves, for a short hang time
// Enemies wake inside a box around the player, not around the camera: the camera's size follows the window, and the
// game must play the same in every window (the bot proof in tests/beat.mjs relies on it). 27 x 15 tiles is the
// 16:9 view; the margin keeps enemies awake just past the screen edge, for windows a little wider than that.
const ACTIVATE_HALF_W = 16.5 * TILE;
const ACTIVATE_HALF_H = 10.5 * TILE;
const SKID_DUST_EVERY = 5;  // steps between skid dust puffs
const LAND_HARD = 3.2;  // landing faster than this makes a dust burst
const DOOR_REACH = 3;  // px: touching a door this closely with its key opens it
const COMBO_SCORES = [100, 200, 400, 800, 1000, 2000, 4000, 8000];
const SCORE = {coin: 10, enemy: 100, brick: 50, gem: 1000, power: 1000, timeBonus: 10};

/* Hitboxes in px. */
const SIZE = {
  waddler: {w: 12, h: 12}, spikeback: {w: 12, h: 12}, hopper: {w: 10, h: 14}, flutter: {w: 12, h: 10}, icicle: {w: 8, h: 14},
  shot: {w: 7, h: 7}, charger: {w: 26, h: 20}, herring: {w: 12, h: 10}, frost: {w: 12, h: 12}, wing: {w: 12, h: 12},
  shard: {w: 12, h: 12}, gem: {w: 12, h: 12}, key: {w: 12, h: 10}, spring: {w: 14, h: 11}, door: {w: 16, h: 32},
  checkpoint: {w: 10, h: 32}, goal: {w: 26, h: 26}, sign: {w: 14, h: 14}, snowball: {w: 6, h: 6}, cannon: {w: 16, h: 16}, coinpop: {w: 8, h: 8},
};
const ENEMIES = new Set(["waddler", "spikeback", "hopper", "flutter", "icicle", "shot", "charger"]);
const STOMPABLE = new Set(["waddler", "hopper", "flutter", "shot", "charger"]);

/**
 * Pure function. A fresh input frame with nothing pressed.
 *
 * @example emptyInput().jump // false
 */
export function emptyInput() {
  return {left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, run: false, runPressed: false};
}

/**
 * Pure function. Approaches a target by at most `step`.
 *
 * @example approach(0, 5, 2) // 2
 * @example approach(4.5, 5, 2) // 5
 * @example approach(0, -5, 1) // -1
 */
export function approach(value, target, step) {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}

/**
 * Pure function. The world position (bottom-centre px) of an entity placed on the grid.
 *
 * @example entityAnchor({type: "spring", x: 2, y: 5}) // {x: 40, y: 96}
 */
export function entityAnchor(entity) {
  const width = entity.type === "platform" ? entity.width : ENTITY_BY_TYPE[entity.type].w;
  return {x: (entity.x + width / 2) * TILE, y: (entity.y + 1) * TILE};
}

/**
 * Pure function. Where play starts: a tile spawn point (play from here), a checkpoint, or the Start marker.
 * Returns the bottom-centre px of the spawn.
 *
 * @param {object} level
 * @param {{spawn?: {x: number, y: number}, checkpoint?: number}} options - spawn in tiles; checkpoint entity id
 * @returns {{x: number, y: number}}
 *
 * @example spawnPoint({entities: [{type: "start", x: 2, y: 9}]}, {}) // {x: 40, y: 160}
 */
export function spawnPoint(level, options) {
  if (options.spawn) return {x: (options.spawn.x + 0.5) * TILE, y: (options.spawn.y + 1) * TILE};
  const checkpoint = options.checkpoint && level.entities.find(e => e.id === options.checkpoint);
  if (checkpoint) return {x: (checkpoint.x + 0.5) * TILE, y: (checkpoint.y + 1) * TILE};
  const start = level.entities.find(e => e.type === "start");
  if (!start) throw new Error("This level has no Start marker");
  return {x: (start.x + 0.5) * TILE, y: (start.y + 1) * TILE};
}

/**
 * Pure function. A new game state for a level.
 *
 * @param {object} level - level in memory (not changed)
 * @param {object} [options] - spawn {x, y} tiles (play from here), checkpoint (entity id), big/power (carried from a
 *   previous level in a campaign), view {w, h} px (the camera's size)
 * @returns {object} game state
 *
 * @example createGame(createLevel()).status // "playing"
 */
export function createGame(level, options = {}) {
  const {width: w, height: h} = level;
  const game = {
    level, w, h, theme: level.theme, step: 0, status: "playing", statusTimer: 0,
    tiles: level.layers.main.slice(), block: new Uint8Array(w * h), crumbles: new Map(), bumps: [],
    actors: [], platforms: [], particles: [], events: [], keys: [], sign: null, combo: 0,
    checkpoint: options.checkpoint ?? null, shake: 0, flash: 0,
    timeLeft: level.timeLimit > 0 ? level.timeLimit * STEP_HZ : Infinity, hurry: false,
    stats: {coins: 0, gems: 0, enemies: 0, score: 0, gemsTotal: level.entities.filter(e => e.type === "gem").length},
    view: options.view ?? {w: 27 * TILE, h: CAMERA.viewTilesHigh * TILE},
    camera: {x: 0, y: 0, lead: 0},
    nextId: 1,
  };
  const spawn = spawnPoint(level, options);
  const size = options.big ? PLAYER_BIG : PLAYER_SMALL;
  game.player = {
    x: spawn.x, y: spawn.y, prevY: spawn.y, w: size.w, h: size.h, vx: 0, vy: 0,
    big: Boolean(options.big), power: options.power ?? "none", star: 0, invuln: 0,
    onGround: false, coyote: 0, buffer: 0, facing: 1, canDouble: true, ducking: false, platform: null,
    pose: "idle", animStep: 0, throwT: 0, skidT: 0, jumped: false,
  };
  for (const entity of level.entities) addEntity(game, entity);
  freeSpawn(game);
  snapCamera(game);
  return game;
}

/** Command (mutates game). Turns one placed entity into its live actor, platform or solid cells. */
function addEntity(game, entity) {
  const {x, y} = entityAnchor(entity);
  const actor = (kind, extra = {}) => {
    const size = SIZE[kind];
    const a = {id: game.nextId++, kind, x, y, w: size.w, h: size.h, vx: 0, vy: 0, dir: entity.dir === "right" ? 1 : -1, t: 0, alive: true, active: false, entity, ...extra};
    game.actors.push(a);
    return a;
  };
  switch (entity.type) {
    case "start": return;
    case "platform": {
      const left = entity.x * TILE, top = entity.y * TILE + TILE / 2;  // the slab sits in the lower half of its row
      game.platforms.push({x: left, y: top, w: entity.width * TILE, h: TILE / 2, ox: left, oy: top, axis: entity.axis, range: entity.range * TILE, speed: entity.speed, phase: 0, dx: 0, dy: 0});
      return;
    }
    case "door": {
      actor("door", {color: entity.color, open: false});
      setBlock(game, entity.x, entity.y, 1); setBlock(game, entity.x, entity.y - 1, 1);
      return;
    }
    case "cannon": actor("cannon", {cooldown: entity.interval * STEP_HZ}); setBlock(game, entity.x, entity.y, 1); return;
    case "checkpoint": actor("checkpoint", {on: game.checkpoint === entity.id}); return;
    case "flutter": actor("flutter", {ox: x, oy: y, axis: entity.axis, range: entity.range * TILE}); return;
    case "hopper": actor("hopper", {hop: entity.height}); return;
    case "icicle": actor("icicle", {state: "hang", y: entity.y * TILE + SIZE.icicle.h}); return;
    case "charger": actor("charger", {state: "walk", hp: CHARGER_HP}); return;
    case "waddler": actor("waddler", {ledges: entity.ledges}); return;
    case "key": actor("key", {color: entity.color, bob: true}); return;
    case "spring": actor("spring", {power: entity.power, squash: 0}); return;
    case "sign": actor("sign", {text: entity.text}); return;
    case "herring": case "frost": case "wing": case "shard": case "gem": actor(entity.type, {bob: true}); return;
    default: actor(entity.type);
  }
}

/** Command (mutates game). Marks or clears an entity-solid cell (doors, cannons). */
function setBlock(game, tx, ty, value) {
  if (tx >= 0 && ty >= 0 && tx < game.w && ty < game.h) game.block[ty * game.w + tx] = value;
}

/**
 * Query. How a world tile collides: the main layer plus doors and cannons; the side edges of the level are walls.
 *
 * @returns {"solid"|"oneway"|"none"}
 */
export function solidAt(game, tx, ty) {
  if (tx < 0 || tx >= game.w) return "solid";
  if (ty < 0 || ty >= game.h) return "none";
  const i = ty * game.w + tx;
  if (game.block[i]) return "solid";
  return solidity(game.tiles[i]);
}

/** Query. The main-layer code at a tile ("." outside). */
function codeAt(game, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= game.w || ty >= game.h) return EMPTY;
  return game.tiles[ty * game.w + tx];
}

/** Command (mutates game). Moves a "play from here" spawn up out of solid tiles. */
function freeSpawn(game) {
  const p = game.player;
  const solid = (tx, ty) => solidAt(game, tx, ty);
  while (p.y > p.h && boxHitsSolid(boxOf(p), solid)) p.y -= TILE;
}

/** Command (mutates game). Queues a sound for the runner. */
function sound(game, name, pitch = 1) {
  game.events.push({type: "sfx", name, pitch});
}

/** Command (mutates game). Adds a particle. kind: puff | sparkle | bit | ring | text | feather | splash. */
function particle(game, kind, x, y, extra = {}) {
  game.particles.push({kind, x, y, vx: 0, vy: 0, g: 0, t: 0, life: 24, ...extra});
}

/** Command (mutates game). A small burst of dust at the feet. */
function dust(game, x, y, count = 3, spread = 0.8) {
  for (let i = 0; i < count; i++) particle(game, "puff", x + (i - (count - 1) / 2) * 4, y, {vx: (i - (count - 1) / 2) * spread * 0.5, vy: -0.25 - (i % 2) * 0.2, life: 22});
}

/** Command (mutates game). Floating score text. */
function popup(game, text, x, y) {
  particle(game, "text", x, y, {text, vy: -0.6, life: 45});
}

/** Command (mutates game). Adds score. */
function addScore(game, points, x = null, y = null) {
  game.stats.score += points;
  if (x !== null) popup(game, String(points), x, y);
}

/**
 * Command (mutates game). Advances the game by one fixed step.
 *
 * @param {object} game
 * @param {object} input - see emptyInput()
 */
export function stepGame(game, input) {
  game.step += 1;
  game.shake = Math.max(0, game.shake - 0.35);
  game.flash = Math.max(0, game.flash - 1);
  stepPlatforms(game);
  if (game.status === "playing") {
    stepPlayer(game, input);
    stepTimer(game);
  } else stepEnding(game);
  stepActors(game);
  stepTiles(game);
  stepParticles(game);
  stepCamera(game);
}

/** Command. The time limit; the hurry cue; running out kills. */
function stepTimer(game) {
  if (game.status !== "playing" || !isFinite(game.timeLeft)) return;
  game.timeLeft -= 1;
  if (!game.hurry && game.timeLeft <= HURRY_SECONDS * STEP_HZ) { game.hurry = true; game.events.push({type: "hurry"}); sound(game, "time_warning"); }
  if (game.timeLeft <= 0) { game.timeLeft = 0; killPlayer(game); }
}

/** Command. The death hop and the win walk, then the event that ends the attempt. */
function stepEnding(game) {
  const p = game.player;
  game.statusTimer += 1;
  if (game.status === "dying") {
    if (game.statusTimer > 30) { p.vy = Math.min(p.vy + PHYS.gravityFall, PHYS.maxFall); p.y += p.vy; }  // a pause, then the hop
    if (game.statusTimer === DYING_STEPS) game.events.push({type: "respawn"});
  } else if (game.status === "won") {
    p.vx = 0; p.pose = "win"; p.animStep += 1;
    if (game.statusTimer % 4 === 0 && isFinite(game.timeLeft) && game.timeLeft > 0) {  // the clock drains into score
      const take = Math.min(game.timeLeft, STEP_HZ * 2);
      game.timeLeft -= take; addScore(game, SCORE.timeBonus * Math.ceil(take / STEP_HZ));
      if (game.statusTimer % 8 === 0) sound(game, "menu_move", 1.5);
    }
    if (game.statusTimer === WIN_STEPS) game.events.push({type: "finished"});
  }
}

/** Command. Moves platforms along their eased back-and-forth path and records how far each moved this step. */
function stepPlatforms(game) {
  for (const plat of game.platforms) {
    const period = Math.max(1, (2 * plat.range) / plat.speed);
    plat.phase += (2 * Math.PI) / period;
    const offset = ((1 - Math.cos(plat.phase)) / 2) * plat.range;
    const nx = plat.axis === "x" ? plat.ox + offset : plat.ox;
    const ny = plat.axis === "y" ? plat.oy - offset : plat.oy;  // vertical platforms start low and rise
    plat.dx = nx - plat.x; plat.dy = ny - plat.y;
    plat.x = nx; plat.y = ny;
  }
}

/** Query. The platform a body stands on (feet on its top, overlapping it), or null. */
function platformUnder(game, body) {
  const box = boxOf(body);
  for (const plat of game.platforms) {
    if (box.right > plat.x && box.left < plat.x + plat.w && Math.abs(box.bottom - plat.y) < 1.5) return plat;
  }
  return null;
}

/** Command. The player's step: input, run and jump physics, collisions, pickups, hazards. */
function stepPlayer(game, input) {
  const p = game.player;
  const solid = (tx, ty) => solidAt(game, tx, ty);
  p.prevY = p.y;

  // Ride a platform: move with it before anything else, so standing on it is exact.
  if (p.platform) {
    p.x += p.platform.dx;
    const before = p.vx; p.vx = 0; moveX(p, solid); p.vx = before;  // walls stop the ride
    p.y = p.platform.y;
  }

  // Duck (big only) and stand back up when there is room.
  const wantDuck = input.down && p.onGround && p.big;
  if (wantDuck && !p.ducking) { p.ducking = true; p.h = PLAYER_BIG.h * 0.6; }
  if (!wantDuck && p.ducking) {
    const standing = {...p, h: PLAYER_BIG.h};
    if (!boxHitsSolid(boxOf(standing), solid)) { p.ducking = false; p.h = PLAYER_BIG.h; }
  }

  // Horizontal: acceleration curves, skid turns, ice.
  const dir = p.ducking && p.onGround ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const top = input.run ? PHYS.runSpeed : PHYS.walkSpeed;
  const onIce = p.onGround && standingOnIce(game, p);
  const k = onIce ? PHYS.iceFactor : 1;
  let skidding = false;
  if (p.onGround) {
    if (dir !== 0) {
      if (Math.sign(p.vx) === -dir && Math.abs(p.vx) > 0.4) { p.vx += dir * PHYS.skidDecel * k; skidding = true; }
      else if (Math.abs(p.vx) <= top) p.vx = approach(p.vx, dir * top, (input.run ? PHYS.runAccel : PHYS.groundAccel) * k);
      else p.vx = approach(p.vx, dir * top, PHYS.groundDecel * k);
      p.facing = dir;
    } else p.vx = approach(p.vx, 0, PHYS.groundDecel * k);
  } else if (dir !== 0) {
    if (Math.abs(p.vx) <= top || Math.sign(p.vx) !== dir) p.vx = approach(p.vx, dir * top, PHYS.airAccel);
    p.facing = dir;
  } else p.vx = approach(p.vx, 0, PHYS.airDecel);

  // Jump: buffer, coyote time, variable height, double jump.
  p.buffer = input.jumpPressed ? PHYS.bufferSteps : Math.max(0, p.buffer - 1);
  const grounded = p.onGround || p.coyote > 0;
  if (p.buffer > 0 && grounded) {
    const runShare = Math.min(1, Math.abs(p.vx) / PHYS.runSpeed);
    p.vy = -(PHYS.jumpSpeed + PHYS.jumpRunBonus * runShare);
    p.onGround = false; p.coyote = 0; p.buffer = 0; p.platform = null; p.jumped = true;
    sound(game, p.big ? "bigjump" : "jump");
    dust(game, p.x, p.y, 2);
  } else if (input.jumpPressed && !grounded && p.power === "wing" && p.canDouble) {
    p.vy = -PHYS.doubleJumpSpeed; p.canDouble = false; p.buffer = 0;
    sound(game, "doublejump");
    for (let i = 0; i < 4; i++) particle(game, "feather", p.x + (i - 1.5) * 4, p.y - 4, {vx: (i - 1.5) * 0.4, vy: 0.4, g: 0.02, life: 40});
  }

  // Gravity: lighter while rising with the button held (a hang at the apex), heavier after release and when falling.
  let g = PHYS.gravityFall;
  if (p.vy < 0) g = input.jump ? (Math.abs(p.vy) < APEX_SPEED ? PHYS.gravity / 2 : PHYS.gravity) : PHYS.gravityRelease;
  p.vy = Math.min(p.vy + g, PHYS.maxFall);

  // Move and collide.
  const wasGround = p.onGround;
  const hitX = moveX(p, solid);
  if (hitX.hit) p.vx = 0;
  const fallSpeed = p.vy;
  const hitY = moveY(p, solid);
  if (hitY.ceiling) headBump(game, hitY);
  p.onGround = hitY.landed;
  p.platform = null;
  if (p.vy >= 0) landOnPlatforms(game, p);
  if (hitY.landed) p.vy = 0;
  if (!p.onGround && p.vy >= 0 && standingOnTiles(p, solid)) p.onGround = true;
  if (p.onGround) {
    p.canDouble = true; p.jumped = false; game.combo = 0;
    if (!wasGround && fallSpeed > LAND_HARD) { dust(game, p.x, p.y, 4, 1.2); sound(game, "land"); }
    p.coyote = 0;
  } else if (wasGround && !p.jumped) p.coyote = PHYS.coyoteSteps;
  else p.coyote = Math.max(0, p.coyote - 1);

  // Skid dust and the throw.
  p.skidT = skidding ? p.skidT + 1 : 0;
  if (skidding && p.skidT % SKID_DUST_EVERY === 1) { dust(game, p.x + p.facing * 4, p.y, 1); if (p.skidT === 1) sound(game, "skid"); }
  p.throwT = Math.max(0, p.throwT - 1);
  if (input.runPressed && p.power === "frost" && p.throwT === 0) throwSnowball(game);

  p.star = Math.max(0, p.star - 1);
  p.invuln = Math.max(0, p.invuln - 1);
  if (p.star === 1) game.events.push({type: "star", on: false});

  stepCrumbleUnderfoot(game);
  collectCoins(game);
  touchHazards(game);
  if (p.y - p.h > game.h * TILE + TILE) killPlayer(game);  // fell out of the level

  // Pose for the renderer.
  p.pose = poseOf(p, skidding);
  p.animStep += p.pose === "run" ? Math.max(0.5, Math.abs(p.vx) * 0.55) : 1;
}

/**
 * Pure function. The player's animation pose from its state.
 *
 * @example poseOf({onGround: true, vx: 0, vy: 0, ducking: false, throwT: 0}, false) // "idle"
 * @example poseOf({onGround: false, vx: 1, vy: -3, ducking: false, throwT: 0}, false) // "jump"
 */
export function poseOf(p, skidding) {
  if (p.throwT > 0) return "throw";
  if (p.ducking) return "duck";
  if (!p.onGround) return p.vy < 0 ? "jump" : "fall";
  if (skidding) return "skid";
  return Math.abs(p.vx) > 0.15 ? "run" : "idle";
}

/** Query. Whether the tile under the player's centre is ice. */
function standingOnIce(game, p) {
  return TILE_BY_CODE[codeAt(game, Math.floor(p.x / TILE), Math.round(p.y / TILE))]?.ice === true;
}

/** Command. Lands the player on a moving platform it fell onto this step. */
function landOnPlatforms(game, p) {
  const box = boxOf(p);
  for (const plat of game.platforms) {
    if (box.right <= plat.x || box.left >= plat.x + plat.w) continue;
    if (p.prevY <= plat.y - plat.dy + 0.5 && p.y >= plat.y) {
      p.y = plat.y; p.vy = 0; p.onGround = true; p.platform = plat;
      return;
    }
  }
  const under = platformUnder(game, p);
  if (under && p.vy >= 0) { p.onGround = true; p.platform = under; p.vy = 0; }
}

/**
 * Command. The head hit a ceiling: nudge round a corner the player only clipped, else bump the block over the
 * player's centre.
 */
function headBump(game, hit) {
  const p = game.player;
  const solid = (tx, ty) => solidAt(game, tx, ty);
  const CORNER_NUDGE = 5;  // px: clipping a block's corner by this little slides the player past it
  const centreBlocked = solidAt(game, Math.floor(p.x / TILE), hit.ty) === "solid";
  if (!centreBlocked) {  // only a corner was clipped: slide past it and keep rising
    for (let s = 1; s <= CORNER_NUDGE; s++) for (const sign of [1, -1]) {
      const test = {...p, x: p.x + sign * s, y: p.prevY + p.vy};
      if (!boxHitsSolid(boxOf(test), solid)) { p.x = test.x; p.y = test.y; return; }
    }
  }
  p.vy = 0.5;  // a small knock down so the bump reads
  const tx = hit.tiles.reduce((best, t) => Math.abs((t + 0.5) * TILE - p.x) < Math.abs((best + 0.5) * TILE - p.x) ? t : best, hit.tiles[0]);
  bumpTile(game, tx, hit.ty);
}

/** Command. Hitting a block from below: coins, power-ups, breaking bricks; knocks enemies and coins resting on top. */
function bumpTile(game, tx, ty) {
  const i = ty * game.w + tx;
  const code = game.tiles[i];
  const cx = (tx + 0.5) * TILE, top = ty * TILE;
  const p = game.player;
  if (code === "?") {
    game.tiles[i] = "U";
    game.stats.coins += 1; addScore(game, SCORE.coin);
    game.actors.push({id: game.nextId++, kind: "coinpop", x: cx, y: top, w: 8, h: 8, vx: 0, vy: -5, t: 0, alive: true, active: true});
    sound(game, "coin");
  } else if (code === "!") {
    game.tiles[i] = "U";
    const kind = p.big ? "frost" : "herring";
    game.actors.push({id: game.nextId++, kind, x: cx, y: top + TILE, w: SIZE[kind].w, h: SIZE[kind].h, vx: 0, vy: 0, t: 0, dir: p.x < cx ? 1 : -1, alive: true, active: true, emerging: EMERGE_STEPS, slides: kind === "herring", baseY: top});
    sound(game, "powerup_appear");
  } else if (code === "B" && p.big) {
    game.tiles[i] = EMPTY;
    for (let n = 0; n < 4; n++) particle(game, "bit", cx + (n % 2 ? 4 : -4), top + (n < 2 ? 4 : 12), {vx: (n % 2 ? 1.2 : -1.2), vy: n < 2 ? -4.5 : -3, g: 0.3, life: 70, spin: n});
    addScore(game, SCORE.brick);
    sound(game, "break"); game.shake = Math.max(game.shake, 2);
  } else sound(game, "bump");
  if (game.tiles[i] !== EMPTY) game.bumps.push({tx, ty, t: 0});
  // Things resting on the block are knocked.
  if (codeAt(game, tx, ty - 1) === "o") { game.tiles[(ty - 1) * game.w + tx] = EMPTY; game.stats.coins += 1; addScore(game, SCORE.coin); sound(game, "coin"); particle(game, "sparkle", cx, top - 4); }
  for (const a of game.actors) {
    if (!a.alive || !ENEMIES.has(a.kind) || a.kind === "icicle" || a.kind === "shot") continue;
    if (Math.abs(a.y - top) < 2 && Math.abs(a.x - cx) < TILE) defeatEnemy(game, a, "flip");
  }
}

/** Command. Throws a snowball in the facing direction. */
function throwSnowball(game) {
  const p = game.player;
  const size = SIZE.snowball;
  game.actors.push({id: game.nextId++, kind: "snowball", x: p.x + p.facing * 6, y: p.y - p.h + 12, w: size.w, h: size.h, vx: p.facing * SNOWBALL_SPEED + p.vx * 0.3, vy: 1, t: 0, alive: true, active: true});
  p.throwT = PHYS.snowballCooldown;
  sound(game, "snowball");
}

/** Command. Starts the crumble timer of crumble blocks under the player's feet. */
function stepCrumbleUnderfoot(game) {
  const p = game.player;
  if (!p.onGround || p.platform) return;
  const box = boxOf(p);
  const ty = Math.round(p.y / TILE);
  for (let tx = Math.floor(box.left / TILE); tx <= Math.floor((box.right - 0.01) / TILE); tx++) {
    const i = ty * game.w + tx;
    if (codeAt(game, tx, ty) === "X" && !game.crumbles.has(i)) { game.crumbles.set(i, {t: 0, state: "shaking"}); sound(game, "crumble", 1.3); }
  }
}

/** Command. Collects coin tiles the player touches. */
function collectCoins(game) {
  const p = game.player;
  const box = boxOf(p);
  for (let ty = Math.floor(box.top / TILE); ty <= Math.floor((box.bottom - 0.01) / TILE); ty++) {
    for (let tx = Math.floor(box.left / TILE); tx <= Math.floor((box.right - 0.01) / TILE); tx++) {
      if (codeAt(game, tx, ty) !== "o") continue;
      game.tiles[ty * game.w + tx] = EMPTY;
      game.stats.coins += 1; addScore(game, SCORE.coin);
      sound(game, "coin", 1 + (game.stats.coins % 5) * 0.02);  // a slight rise along a coin trail
      particle(game, "sparkle", (tx + 0.5) * TILE, (ty + 0.5) * TILE, {life: 20});
    }
  }
}

/** Command. Spikes, deep liquid. */
function touchHazards(game) {
  const p = game.player;
  const box = boxOf(p);
  const SPIKE_INSET = 3;  // px: the spike's points, not its whole tile, hurt
  for (let ty = Math.floor(box.top / TILE); ty <= Math.floor((box.bottom - 0.01) / TILE); ty++) {
    for (let tx = Math.floor(box.left / TILE); tx <= Math.floor((box.right - 0.01) / TILE); tx++) {
      const hazard = TILE_BY_CODE[codeAt(game, tx, ty)]?.hazard;
      if (!hazard) continue;
      const left = tx * TILE + SPIKE_INSET, right = (tx + 1) * TILE - SPIKE_INSET;
      if (hazard === "up" && overlaps(box, {left, right, top: ty * TILE + TILE / 2, bottom: (ty + 1) * TILE})) hurtPlayer(game);
      if (hazard === "down" && overlaps(box, {left, right, top: ty * TILE, bottom: ty * TILE + TILE / 2})) hurtPlayer(game);
      if (hazard === "liquid" && p.y - p.h / 2 > ty * TILE + TILE / 4) {
        for (let n = 0; n < 6; n++) particle(game, "splash", p.x + (n - 2.5) * 3, ty * TILE + 4, {vx: (n - 2.5) * 0.35, vy: -2.5 - (n % 3) * 0.6, g: 0.18, life: 40});
        sound(game, "splash");
        killPlayer(game);
        return;
      }
    }
  }
}

/** Command. A hit: shrink (and lose the power) or die. Stars and blink time protect. */
function hurtPlayer(game) {
  const p = game.player;
  if (game.status !== "playing" || p.star > 0 || p.invuln > 0) return;
  if (p.big) {
    p.big = false; p.power = "none"; p.ducking = false;
    p.w = PLAYER_SMALL.w; p.h = PLAYER_SMALL.h;
    p.invuln = PHYS.hurtInvulnSteps;
    sound(game, "hurt"); game.shake = Math.max(game.shake, 4);
  } else killPlayer(game);
}

/** Command. The player dies: a hop off the screen, then a respawn event. */
function killPlayer(game) {
  if (game.status !== "playing") return;
  const p = game.player;
  game.status = "dying"; game.statusTimer = 0;
  p.vy = -5.5; p.vx = 0; p.pose = "hurt"; p.star = 0;
  sound(game, "die"); game.events.push({type: "jingle", name: "death"});
  game.shake = Math.max(game.shake, 6);
}

/** Command. The player reached the goal. */
function winLevel(game) {
  if (game.status !== "playing") return;
  game.status = "won"; game.statusTimer = 0;
  game.player.star = 0;
  sound(game, "goal"); game.events.push({type: "jingle", name: "clear"});
  for (let n = 0; n < 16; n++) particle(game, "sparkle", game.player.x + Math.cos(n) * 12, game.player.y - 12 + Math.sin(n * 1.7) * 12, {vx: Math.cos(n * 2.4) * 1.4, vy: Math.sin(n * 2.4) * 1.4 - 1, g: 0.04, life: 60});
}

/** Command. Defeats an enemy: squash (stomped seal) or flip off the screen. */
function defeatEnemy(game, a, how) {
  a.alive = false; a.dead = how; a.t = 0;
  if (how === "flip") { a.vy = -3.5; a.vx = a.x < game.player.x ? -0.8 : 0.8; }
  game.stats.enemies += 1;
  addScore(game, SCORE.enemy);
  particle(game, "ring", a.x, a.y - a.h / 2, {life: 16});
  sound(game, how === "squash" ? "stomp" : "enemy_hit");
}

/** Command. Updates every actor and its contact with the player. */
function stepActors(game) {
  const p = game.player;
  const view = {left: p.x - ACTIVATE_HALF_W, right: p.x + ACTIVATE_HALF_W, top: p.y - ACTIVATE_HALF_H, bottom: p.y + ACTIVATE_HALF_H};
  const pbox = boxOf(p);
  for (const a of game.actors) {
    if (!a.active) a.active = overlaps(boxOf(a), view);
    if (!a.active) continue;
    a.t += 1;
    if (!a.alive) { stepDeadActor(game, a); continue; }
    BEHAVIOUR[a.kind]?.(game, a);
    if (game.status === "playing" && a.alive && overlaps(pbox, boxOf(a))) TOUCH[a.kind]?.(game, a, pbox);
  }
  game.actors = game.actors.filter(a => !a.gone);
}

/** Command. A defeated actor: squashed seals linger, flipped ones fall away. */
function stepDeadActor(game, a) {
  if (a.dead === "squash") { if (a.t > SQUASH_STEPS) a.gone = true; return; }
  if (a.dead === "flip") { a.vy += ENEMY_GRAVITY; a.x += a.vx; a.y += a.vy; if (a.y > (game.h + 4) * TILE) a.gone = true; return; }
  a.gone = true;
}

/** Command (mutates a). Gravity, walking and turning for ground enemies. Returns the collision results. */
function walk(game, a, speed, {ledges = false} = {}) {
  const solid = (tx, ty) => solidAt(game, tx, ty);
  a.vx = a.dir * speed;
  a.vy = Math.min(a.vy + ENEMY_GRAVITY, ENEMY_MAX_FALL);
  const hitX = moveX(a, solid);
  if (hitX.hit) a.dir = -a.dir;
  const hitY = moveY(a, solid);
  if (hitY.landed || hitY.ceiling) a.vy = 0;
  const ground = hitY.landed || standingOnTiles(a, solid);
  if (ground && ledges) {
    const aheadX = a.x + a.dir * (a.w / 2 + 1);
    if (solidAt(game, Math.floor(aheadX / TILE), Math.round(a.y / TILE)) === "none") a.dir = -a.dir;
  }
  if (a.y > (game.h + 2) * TILE) a.gone = true;
  return {hitX, ground};
}

/** Per-kind behaviour, one step each. */
const BEHAVIOUR = {
  waddler: (game, a) => walk(game, a, WADDLER_SPEED, {ledges: a.ledges}),
  spikeback: (game, a) => walk(game, a, SPIKEBACK_SPEED, {ledges: true}),
  hopper(game, a) {
    const solid = (tx, ty) => solidAt(game, tx, ty);
    a.vy = Math.min(a.vy + ENEMY_GRAVITY, ENEMY_MAX_FALL);
    const ground = standingOnTiles(a, solid) && a.vy >= 0;
    if (ground) {
      a.vx = 0; a.vy = 0; a.wait = (a.wait ?? HOPPER_WAIT / 2) - 1;
      a.dir = game.player.x < a.x ? -1 : 1;
      if (a.wait <= 0) { a.vy = -Math.sqrt(2 * ENEMY_GRAVITY * a.hop * TILE); a.vx = a.dir * HOPPER_HOP_SPEED; a.wait = HOPPER_WAIT; }
    }
    a.airborne = !ground;
    if (moveX(a, solid).hit) a.vx = 0;
    const hitY = moveY(a, solid);
    if (hitY.landed || hitY.ceiling) a.vy = 0;
    if (a.y > (game.h + 2) * TILE) a.gone = true;
  },
  flutter(game, a) {
    const offset = Math.sin((a.t / FLUTTER_PERIOD) * 2 * Math.PI) * a.range / 2;
    const prev = a.axis === "x" ? a.x : a.y;
    if (a.axis === "x") a.x = a.ox + offset; else a.y = a.oy + offset;
    if (a.axis === "x") a.dir = a.x >= prev ? 1 : -1; else a.dir = game.player.x < a.x ? -1 : 1;
  },
  icicle(game, a) {
    const p = game.player;
    if (a.state === "hang" && Math.abs(p.x - a.x) < ICICLE_TRIGGER_X && p.y > a.y) { a.state = "shake"; a.t = 0; sound(game, "crumble", 1.6); }
    if (a.state === "shake" && a.t > ICICLE_SHAKE) { a.state = "fall"; a.vy = 0; }
    if (a.state === "fall") {
      a.vy = Math.min(a.vy + ENEMY_GRAVITY, ENEMY_MAX_FALL);
      const hit = moveY(a, (tx, ty) => solidAt(game, tx, ty));
      if (hit.landed) {
        a.gone = true;
        for (let n = 0; n < 5; n++) particle(game, "bit", a.x, a.y - 4, {vx: (n - 2) * 0.7, vy: -2 - (n % 2), g: 0.25, life: 40, ice: true});
        sound(game, "break", 1.4);
      }
      if (a.y > (game.h + 2) * TILE) a.gone = true;
    }
  },
  cannon(game, a) {
    const p = game.player;
    a.cooldown -= 1;
    if (a.cooldown > 0 || Math.abs(p.x - a.x) > CANNON_RANGE) return;
    a.cooldown = a.entity.interval * STEP_HZ;
    const dir = a.entity.dir === "right" ? 1 : -1;
    game.actors.push({id: game.nextId++, kind: "shot", x: a.x + dir * 10, y: a.y - 4, w: SIZE.shot.w, h: SIZE.shot.h, vx: dir * SHOT_SPEED, vy: 0, dir, t: 0, alive: true, active: true});
    particle(game, "puff", a.x + dir * 10, a.y - 8, {vx: dir * 0.6, life: 18});
    sound(game, "cannon");
  },
  shot(game, a) {
    a.x += a.vx;
    if (solidAt(game, Math.floor((a.x + Math.sign(a.vx) * a.w / 2) / TILE), Math.floor((a.y - a.h / 2) / TILE)) === "solid" || a.t > SHOT_LIFE) {
      a.gone = true; particle(game, "puff", a.x, a.y - 2, {life: 16});
    }
  },
  charger(game, a) {
    const p = game.player;
    if (a.state === "stun") { a.vx = 0; walk(game, a, 0); if (a.t > CHARGER_STUN) { a.state = "walk"; a.t = 0; } return; }
    if (a.state === "walk") {
      walk(game, a, CHARGER_WALK, {ledges: true});
      const ahead = (p.x - a.x) * a.dir;
      if (ahead > 0 && ahead < CHARGER_SIGHT && Math.abs(p.y - a.y) < TILE * 1.5 && game.status === "playing") { a.state = "charge"; a.t = 0; sound(game, "kick", 0.7); }
      return;
    }
    const {hitX} = walk(game, a, a.t < 20 ? 0 : CHARGER_RUN);  // a short wind-up, then the charge
    if (a.t >= 20 && a.t % 6 === 0) dust(game, a.x - a.dir * 10, a.y, 1);
    if (hitX.hit) { a.dir = -a.dir; a.state = "stun"; a.t = 0; game.shake = Math.max(game.shake, 5); sound(game, "bump", 0.6); dust(game, a.x + a.dir * 14, a.y - 8, 3); }
  },
  coinpop(game, a) {
    a.vy += 0.35; a.y += a.vy;
    if (a.t > 22) { a.gone = true; particle(game, "sparkle", a.x, a.y - 4, {life: 16}); popup(game, String(SCORE.coin), a.x, a.y - 8); }
  },
  snowball(game, a) {
    const solid = (tx, ty) => solidAt(game, tx, ty);
    a.vy = Math.min(a.vy + ENEMY_GRAVITY, ENEMY_MAX_FALL);
    if (moveX(a, solid).hit || a.t > SHOT_LIFE / 4) { a.gone = true; particle(game, "puff", a.x, a.y, {life: 14}); return; }
    const hitY = moveY(a, solid);
    if (hitY.landed) a.vy = -SNOWBALL_BOUNCE;
    if (hitY.ceiling) a.vy = 0;
    for (const e of game.actors) {
      if (!e.alive || !ENEMIES.has(e.kind) || !e.active || !overlaps(boxOf(a), boxOf(e))) continue;
      a.gone = true; particle(game, "puff", a.x, a.y, {life: 14});
      if (e.kind === "charger") { e.hp -= SNOWBALL_DAMAGE; sound(game, "enemy_hit", 0.8); if (e.hp > 0) { e.state = "stun"; e.t = 0; return; } }
      defeatEnemy(game, e, "flip");
      return;
    }
    if (a.y > (game.h + 2) * TILE) a.gone = true;
  },
  herring: stepItem, frost: stepItem, wing: stepItem, shard: stepItem, gem: stepItem, key: stepItem,
  spring(game, a) { a.squash = Math.max(0, a.squash - 1); },
};

/** Command. Items: rise out of a block, then slide (herring), bounce (shard) or bob in place. */
function stepItem(game, a) {
  if (a.emerging > 0) { a.emerging -= 1; a.y = a.baseY + TILE * (a.emerging / EMERGE_STEPS); return; }
  if (a.bob) return;  // placed items float in place; the renderer bobs them
  const solid = (tx, ty) => solidAt(game, tx, ty);
  a.vy = Math.min(a.vy + ENEMY_GRAVITY, ENEMY_MAX_FALL);
  if (a.slides) { a.vx = a.dir * ITEM_SLIDE; if (moveX(a, solid).hit) a.dir = -a.dir; }
  const hit = moveY(a, solid);
  if (hit.landed) a.vy = 0;
  if (a.y > (game.h + 2) * TILE) a.gone = true;
}

/** Collect an item: remove it and apply its effect. */
function collect(game, a, effect) {
  a.alive = false; a.gone = true;
  particle(game, "ring", a.x, a.y - a.h / 2, {life: 18});
  effect();
}

/** Command. Grows the player to big size (from small). */
function grow(game) {
  const p = game.player;
  if (p.big) return;
  p.big = true; p.w = PLAYER_BIG.w; p.h = PLAYER_BIG.h;
  game.flash = 12;
}

/** Contact with the player, per kind. */
const TOUCH = {
  waddler: touchEnemy, spikeback: touchEnemy, hopper: touchEnemy, flutter: touchEnemy, icicle: touchEnemy, shot: touchEnemy, charger: touchEnemy,
  herring: (game, a) => collect(game, a, () => { grow(game); addScore(game, SCORE.power, a.x, a.y - 12); sound(game, "powerup"); }),
  frost: (game, a) => collect(game, a, () => { grow(game); game.player.power = "frost"; addScore(game, SCORE.power, a.x, a.y - 12); sound(game, "frost"); }),
  wing: (game, a) => collect(game, a, () => { grow(game); game.player.power = "wing"; addScore(game, SCORE.power, a.x, a.y - 12); sound(game, "wing"); }),
  shard: (game, a) => collect(game, a, () => { game.player.star = PHYS.starSteps; addScore(game, SCORE.power, a.x, a.y - 12); sound(game, "star"); game.events.push({type: "star", on: true}); }),
  gem: (game, a) => collect(game, a, () => { game.stats.gems += 1; addScore(game, SCORE.gem, a.x, a.y - 12); sound(game, "gem"); }),
  key: (game, a) => collect(game, a, () => { game.keys.push(a.color); sound(game, "key"); }),
  coinpop: () => {},
  spring(game, a, pbox) {
    const p = game.player;
    if (p.vy <= 0 || p.prevY > a.y - a.h + 4) return;  // only landing on its top
    const held = game.lastJumpHeld;
    p.vy = -(a.power === "super" ? PHYS.superSpringSpeed : PHYS.springSpeed) - (held ? SPRING_HELD_BONUS : 0);
    p.y = a.y - a.h; p.onGround = false; p.coyote = 0; p.canDouble = true; p.jumped = true;
    a.squash = SPRING_STEPS;
    sound(game, a.power === "super" ? "superspring" : "spring");
    dust(game, a.x, a.y - 2, 2);
    void pbox;
  },
  checkpoint(game, a) {
    if (a.on) return;
    for (const other of game.actors) if (other.kind === "checkpoint") other.on = false;
    a.on = true; game.checkpoint = a.entity.id;
    sound(game, "checkpoint"); game.events.push({type: "jingle", name: "checkpoint"});
    for (let n = 0; n < 8; n++) particle(game, "sparkle", a.x, a.y - 28, {vx: Math.cos(n * 0.8) * 1.2, vy: Math.sin(n * 0.8) * 1.2, life: 30});
  },
  goal: (game) => winLevel(game),
  sign(game, a) { game.signSeen = a; },
  door: () => {},
  cannon: () => {},
};

/** Command. An enemy touched the player: star kill, stomp, or a hit. */
function touchEnemy(game, a, pbox) {
  const p = game.player;
  if (p.star > 0) { defeatEnemy(game, a, "flip"); return; }
  const top = a.y - a.h;
  const stomp = STOMPABLE.has(a.kind) && p.vy > 0 && p.prevY <= top + STOMP_ALLOWANCE;
  if (!stomp) { hurtPlayer(game); return; }
  p.vy = -(game.lastJumpHeld ? PHYS.stompBounceHeld : PHYS.stompBounce);
  p.y = Math.min(p.y, top); p.canDouble = true; p.jumped = true;
  const points = COMBO_SCORES[Math.min(game.combo, COMBO_SCORES.length - 1)];
  game.combo += 1;
  if (a.kind === "charger") {
    a.hp -= 1;
    if (a.hp > 0) { a.state = "stun"; a.t = 0; sound(game, "stomp", 0.8); game.shake = Math.max(game.shake, 2); popup(game, "!", a.x, top - 6); return; }
  }
  defeatEnemy(game, a, a.kind === "waddler" ? "squash" : "flip");
  game.stats.score += points - SCORE.enemy; popup(game, String(points), a.x, top - 6);
  sound(game, "stomp", 1 + game.combo * 0.08);
  void pbox;
}

/** Command. Doors open when the player touches them with a matching key; the goal and signs are checked here. */
function stepTiles(game) {
  for (const bump of game.bumps) bump.t += 1;
  game.bumps = game.bumps.filter(b => b.t < BUMP_STEPS);
  for (const [i, c] of game.crumbles) {
    c.t += 1;
    if (c.state === "shaking" && c.t >= CRUMBLE_SHAKE) {
      c.state = "gone"; c.t = 0; game.tiles[i] = EMPTY;
      const tx = i % game.w, ty = Math.floor(i / game.w);
      for (let n = 0; n < 4; n++) particle(game, "bit", (tx + 0.5) * TILE + (n % 2 ? 4 : -4), (ty + 0.5) * TILE, {vx: (n % 2 ? 0.6 : -0.6), vy: -1 - n * 0.3, g: 0.3, life: 50, spin: n});
      sound(game, "crumble");
    } else if (c.state === "gone" && c.t >= CRUMBLE_RESPAWN) {
      const tx = i % game.w, ty = Math.floor(i / game.w);
      const cell = {left: tx * TILE, right: (tx + 1) * TILE, top: ty * TILE, bottom: (ty + 1) * TILE};
      if (!overlaps(cell, boxOf(game.player))) { game.tiles[i] = "X"; game.crumbles.delete(i); particle(game, "puff", (tx + 0.5) * TILE, (ty + 1) * TILE, {life: 18}); }
    }
  }
  if (game.status !== "playing") return;
  const p = game.player;
  const reach = {...boxOf(p)};
  reach.left -= DOOR_REACH; reach.right += DOOR_REACH;
  for (const a of game.actors) {
    if (a.kind !== "door" || a.open || !overlaps(reach, boxOf(a))) continue;
    const k = game.keys.indexOf(a.color);
    if (k < 0) continue;
    game.keys.splice(k, 1);
    a.open = true;
    setBlock(game, a.entity.x, a.entity.y, 0); setBlock(game, a.entity.x, a.entity.y - 1, 0);
    sound(game, "door");
    for (let n = 0; n < 6; n++) particle(game, "sparkle", a.x, a.y - 4 - n * 5, {vx: (n % 2 ? 0.5 : -0.5), life: 30});
  }
  game.sign = game.signSeen ?? null;
  game.signSeen = null;
}

/** Command. Moves and ages particles. */
function stepParticles(game) {
  for (const q of game.particles) { q.t += 1; q.vy += q.g; q.x += q.vx; q.y += q.vy; }
  game.particles = game.particles.filter(q => q.t < q.life);
}

/**
 * Pure function. The camera's top-left for a target, clamped to the level (centred when the level is smaller).
 *
 * @example clampCamera(-50, 10, 640, 240, 432, 240) // {x: 0, y: 0}
 * @example clampCamera(9999, 0, 640, 240, 432, 240) // {x: 208, y: 0}
 */
export function clampCamera(x, y, worldW, worldH, viewW, viewH) {
  const cx = worldW <= viewW ? (worldW - viewW) / 2 : Math.max(0, Math.min(worldW - viewW, x));
  const cy = worldH <= viewH ? (worldH - viewH) / 2 : Math.max(0, Math.min(worldH - viewH, y));
  return {x: cx, y: cy};
}

/** Query. Where the camera wants to be: the player a little below centre, led in the running direction. */
function cameraTarget(game) {
  const p = game.player;
  const lead = game.camera.lead;
  return clampCamera(p.x + lead - game.view.w / 2, p.y - p.h / 2 - game.view.h * 0.55, game.w * TILE, game.h * TILE, game.view.w, game.view.h);
}

/** Command. Puts the camera on its target at once (level start, respawn). */
export function snapCamera(game) {
  game.camera.lead = game.player.facing * CAMERA.lookAhead * 0.5;
  Object.assign(game.camera, cameraTarget(game));
}

/** Command. Eases the camera toward the player; vertical follow waits out small hops while grounded. */
function stepCamera(game) {
  const p = game.player;
  if (game.status === "dying") return;  // hold still while the player falls away
  const wantLead = Math.abs(p.vx) > 0.5 ? Math.sign(p.vx) * CAMERA.lookAhead : game.camera.lead;
  game.camera.lead = approach(game.camera.lead, wantLead, 0.8);
  const target = cameraTarget(game);
  game.camera.x += (target.x - game.camera.x) * CAMERA.lerp;
  const dy = target.y - game.camera.y;
  if (p.onGround || Math.abs(dy) > CAMERA.deadZoneY || p.y > game.camera.y + game.view.h * 0.8) game.camera.y += dy * CAMERA.lerp;
}

/**
 * Command (mutates game). Records whether jump is held this step (springs and stomps bounce higher with it) and steps.
 * The runner calls this instead of stepGame.
 */
export function tick(game, input) {
  game.lastJumpHeld = input.jump;
  stepGame(game, input);
}

/**
 * Pure function. The block offset of a main-layer cell for drawing: bumped blocks rise, crumbling blocks shake.
 *
 * @returns {{dx: number, dy: number}} px
 *
 * @example tileOffset({bumps: [{tx: 1, ty: 2, t: 5}], crumbles: new Map(), w: 10, step: 0}, 1, 2).dy // -4
 */
export function tileOffset(game, tx, ty) {
  const BUMP_HEIGHT = 4;  // px a bumped block rises at the top of its bump
  for (const b of game.bumps) if (b.tx === tx && b.ty === ty) return {dx: 0, dy: -Math.round(Math.sin((b.t / BUMP_STEPS) * Math.PI) * BUMP_HEIGHT)};
  const c = game.crumbles.get(ty * game.w + tx);
  if (c?.state === "shaking") return {dx: (game.step >> 1) % 2 ? 1 : -1, dy: c.t > CRUMBLE_SHAKE / 2 ? 1 : 0};
  return {dx: 0, dy: 0};
}
