/**
 * Shared building blocks of the AI archetypes: targets, ground and air movement, obstacle probing, telegraphs and shots.
 * Everything random goes through `game.rng`, so a fixed seed replays the same fight.
 *
 * Sound keys emitted here and by the archetypes (the audio code maps them; unknown keys are ignored):
 *   tele_charge (a wind-up begins), tele_dive (swooper dive), tele_rumble (burrower under the player), tele_wail (ghost lunge), tele_pop (mimic reveals),
 *   thud (charger hits a wall), burst_out (burrower erupts), poof (minion teleports), crawl_drop (leech lets go of the ceiling).
 */
import {moveBody, overlapsSolid, hasLineOfSight} from "../physics.js";
import {spawnProjectile} from "../projectiles.js";
import {PROJECTILES} from "../../data/projectiles.js";
import {TILE, SHAPE} from "../../consts.js";
import {clamp} from "../../rng.js";

export const GRAVITY = 1500;  // px/s^2, same as the player so jump numbers feel the same
export const MAX_FALL = 640;  // px/s, terminal speed (the player's)
const GROUND_ACCEL = 900;  // px/s^2 a walker speeds up on the floor
const AIR_ACCEL = 260;  // px/s^2 of control in the air
const PROBE_LIMIT = 6;  // tiles of wall or drop the probe measures; beyond this a wall is "too tall" and a drop is "a cliff"
const GAP_SCAN = 6;  // tiles ahead the gap probe looks for the far side
const JUMP_CLEARANCE = 6;  // px above the obstacle's top a jump should reach (physics steps up the last 9 px, so the body slides over the edge)
const AIR_TIME_SLACK = 1.15;  // extra horizontal speed so a gap jump lands past the edge, not on it
const WARN_PARTICLES = 3;  // particles per telegraph start
const DEFAULT_SIGHT = 14;  // tiles
const PATROL_SPEED = 0.45;  // fraction of full speed while wandering
const STUCK_SECONDS = 1.2;  // a chasing walker that has not moved this long gives up and wanders away
const GIVE_UP_SECONDS = 2.5;  // how long it wanders before it hunts again

/** Pure function. Move `v` toward `goal` by at most `delta`. @example approach(0, 10, 3) // 3 */
export const approach = (v, goal, delta) => (goal > v ? Math.min(goal, v + delta) : Math.max(goal, v - delta));

/** Pure function. Sign that is never zero. @example sign(0, -1) // -1 */
export const sign = (v, fallback = 1) => Math.sign(v) || fallback;

/** Pure function. Centre of a box. @example centre({x: 0, y: 0, w: 10, h: 20}) // {x: 5, y: 10} */
export const centre = b => ({x: b.x + b.w / 2, y: b.y + b.h / 2});

/** Query. Vector from entity `e` centre to box `t` centre and its length: {dx, dy, dist}. */
export function delta(e, t) {
  const dx = t.x + t.w / 2 - (e.x + e.w / 2), dy = t.y + t.h / 2 - (e.y + e.h / 2);
  return {dx, dy, dist: Math.hypot(dx, dy)};
}

/** Query. The living player, or null. Hostile creatures hunt the player only. */
export const playerTarget = game => (game.player.dead ? null : game.player);

/** Query. The creature's sight radius in px. */
export const sightPx = e => (e.def.params.sight ?? DEFAULT_SIGHT) * TILE;

/** Query. Speed multiplier from debuffs (chilled, slowed ...), set each step by updateCreatures. */
export const speedOf = e => e.def.speed * (e.speedMul ?? 1);

/** Command. Choose the pose (animation name) the sprite shows. Poses the creature has no frames for fall back in drawing, not here. */
export function setPose(e, name) { e.pose = name; }

/**
 * Pure function. Vertical launch speed that lifts a body `tiles` tiles (plus a little clearance).
 *
 * @example Math.round(jumpSpeed(1)) // 239
 */
export const jumpSpeed = tiles => Math.sqrt(2 * GRAVITY * (tiles * TILE + JUMP_CLEARANCE));

/** Command. Gravity then tile collision for a body that walks. Sets onGround and hitWall. */
export function groundStep(game, e, dt) {
  e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
  moveBody(game.world, e, e.vx * dt, e.vy * dt);
}

/** Command. Tile collision for a body that flies (no gravity). Hitting a tile stops that velocity component. */
export function airStep(game, e, dt) {
  moveBody(game.world, e, e.vx * dt, e.vy * dt, {stepUp: 0});
}

/** Command. Fly toward a world point: accelerate the velocity toward `speed` along the line, limited by `accel` px/s^2. */
export function steerTo(e, tx, ty, speed, accel, dt) {
  const d = delta(e, {x: tx, y: ty, w: 0, h: 0});
  const k = d.dist > 1 ? speed / d.dist : 0;
  e.vx = approach(e.vx, d.dx * k, accel * dt);
  e.vy = approach(e.vy, d.dy * k, accel * dt);
}

/** Command. Face the way the body moves (or toward `toward` when it is nearly still). */
export function faceMotion(e, toward = 0) {
  if (Math.abs(e.vx) > 4) e.facing = e.vx > 0 ? 1 : -1;
  else if (toward) e.facing = toward > 0 ? 1 : -1;
}

/**
 * Query. What lies ahead of a walking body in direction `dir` (1 right, -1 left), measured in whole tiles.
 *
 * @param {object} world
 * @param {{x: number, y: number, w: number, h: number}} e body box
 * @param {number} dir 1 or -1
 * @param {number} maxDrop tiles of drop that still count as walkable ground
 * @returns {{wallH: number, drop: number, gapW: number}}
 *   wallH: height of the full block stack in the next column (0 = none, Infinity = no room to jump over it);
 *   drop: empty tiles between the feet and the floor in the next column (0 = flat, Infinity = a cliff);
 *   gapW: width in tiles of the hole to the far side when `drop` exceeds `maxDrop` (Infinity when there is none).
 */
export function probeAhead(world, e, dir, maxDrop) {
  const tx = Math.floor((dir > 0 ? e.x + e.w + 1 : e.x - 2) / TILE);
  const feetRow = Math.floor((e.y + e.h - 1) / TILE);
  const bodyRows = Math.ceil(e.h / TILE);
  const block = (x, y) => world.isSolid(x, y) && world.shape[world.idx(Math.max(0, Math.min(world.width - 1, x)), Math.max(0, Math.min(world.height - 1, y)))] === SHAPE.FULL;
  let wallH = 0;
  while (wallH < PROBE_LIMIT && block(tx, feetRow - wallH)) wallH++;
  if (wallH >= PROBE_LIMIT) wallH = Infinity;
  else if (wallH > 0) for (let k = 0; k < bodyRows; k++) if (world.isSolid(tx, feetRow - wallH - k)) { wallH = Infinity; break; }
  if (wallH > 0) return {wallH, drop: 0, gapW: Infinity};
  const floorBelow = x => { let d = 0; while (d < PROBE_LIMIT && !world.isSolid(x, feetRow + 1 + d) && !world.isPlatform(x, feetRow + 1 + d)) d++; return d >= PROBE_LIMIT ? Infinity : d; };
  const drop = floorBelow(tx);
  let gapW = Infinity;
  if (drop > maxDrop) for (let k = 1; k <= GAP_SCAN; k++) if (floorBelow(tx + dir * k) <= 1) { gapW = k; break; }
  return {wallH: 0, drop, gapW};
}

/** Command. Jump up `tiles` tiles now (only if standing). */
export function jumpUp(e, tiles) { if (e.onGround) { e.vy = -jumpSpeed(tiles); e.onGround = false; } }

/** Command. Leap across a hole `gapW` tiles wide in direction `dir`: a two-tile jump with the horizontal speed it needs to land on the far side. */
export function leapGap(e, dir, gapW) {
  const launch = jumpSpeed(2), airTime = (2 * launch) / GRAVITY;
  e.vy = -launch;
  e.vx = dir * Math.max(Math.abs(e.vx), ((gapW * TILE + e.w) / airTime) * AIR_TIME_SLACK);
  e.onGround = false;
}

/**
 * Command. One step of ground walking toward a goal, jumping steps, leaping short gaps and turning at ledges, then gravity and collision.
 * Used by walkers and by every other ground archetype between its special moves.
 *
 * @param {object} game
 * @param {object} e creature (ai.dir holds the heading)
 * @param {number} dt
 * @param {number} want horizontal speed wanted in px/s (negative = left); 0 stands still
 * @param {{chase: boolean}} o chase: the creature is after something (may leap gaps, stops at a ledge); otherwise it turns around at obstacles
 * @returns {boolean} true if it turned around or stopped because the way ahead was blocked
 */
export function walkStep(game, e, dt, want, o) {
  const p = e.def.params, ai = e.ai;
  let blocked = false;
  if (want !== 0) ai.dir = want > 0 ? 1 : -1;
  if (want !== 0 && e.onGround) {
    const look = probeAhead(game.world, e, ai.dir, p.drop ?? 3);
    if (look.wallH > 0) {
      if (look.wallH <= (p.jump ?? 1)) jumpUp(e, look.wallH);
      else { blocked = true; want = o.chase ? 0 : -want; if (!o.chase) ai.dir = -ai.dir; }
    } else if (look.drop > (p.drop ?? 3)) {
      if (o.chase && look.gapW <= (p.gap ?? 2)) leapGap(e, ai.dir, look.gapW);
      else { blocked = true; want = o.chase ? 0 : -want; if (!o.chase) ai.dir = -ai.dir; }
    }
  }
  const accel = e.onGround ? GROUND_ACCEL : AIR_ACCEL;
  const keepsLeap = !e.onGround && want !== 0 && Math.sign(e.vx) === Math.sign(want) && Math.abs(e.vx) >= Math.abs(want);  // a gap leap is never slowed in the air
  if (!keepsLeap) e.vx = approach(e.vx, want, accel * dt);
  groundStep(game, e, dt);
  if (e.hitWall && !o.chase) { ai.dir = -ai.dir; blocked = true; }
  faceMotion(e, ai.dir);
  return blocked;
}

/**
 * Command. Patrol / chase decision shared by every walking archetype: picks the wanted speed from sight, idle pauses and giving up after
 * being stuck, then calls `walkStep`. Returns what it decided so a caller can react.
 *
 * @param {object} game
 * @param {object} e creature; `e.ai` keeps {dir, think, idle, stuck, giveUp}
 * @param {number} dt
 * @param {{speedMul?: number, hold?: boolean}} [o] speedMul scales speed; hold stands still (wind-up) but still falls
 * @returns {{chasing: boolean, d: ({dx: number, dy: number, dist: number}|null)}}
 */
export function walkAI(game, e, dt, o = {}) {
  const ai = e.ai, t = playerTarget(game), d = t ? delta(e, t) : null;
  const seen = d && d.dist < sightPx(e);
  ai.giveUp = Math.max(0, (ai.giveUp ?? 0) - dt);
  const chasing = !!seen && ai.giveUp <= 0;
  const speed = speedOf(e) * (o.speedMul ?? 1);
  let want = 0;
  if (o.hold) want = 0;
  else if (chasing) want = sign(d.dx, ai.dir) * speed * (Math.abs(d.dx) < 4 ? 0 : 1);
  else {
    ai.think = (ai.think ?? 0) - dt;
    if (ai.think <= 0) {
      const idle = game.rng.chance(0.4);
      ai.idle = idle ? game.rng.range(0.6, 1.8) : 0;
      ai.think = game.rng.range(1.5, 4);
      if (game.rng.chance(0.3)) ai.dir = -ai.dir;
    }
    ai.idle = Math.max(0, (ai.idle ?? 0) - dt);
    want = ai.idle > 0 ? 0 : ai.dir * speed * PATROL_SPEED;
  }
  const x0 = e.x;
  walkStep(game, e, dt, want, {chase: chasing});
  if (chasing && want !== 0 && e.onGround && Math.abs(e.x - x0) < 0.2) {
    ai.stuck = (ai.stuck ?? 0) + dt;
    if (ai.stuck > STUCK_SECONDS) { ai.stuck = 0; ai.giveUp = GIVE_UP_SECONDS; ai.dir = -ai.dir; }
  } else ai.stuck = 0;
  setPose(e, Math.abs(e.vx) > 6 ? "walk" : "idle");
  return {chasing, d};
}

/**
 * Command. Start a telegraph: the creature pulses (see `e.warn` in creatures.js drawing), glows a little and makes a sound.
 *
 * @param {object} game
 * @param {object} e
 * @param {number} seconds how long the warning lasts
 * @param {string} sfx sound key
 * @param {string} [color] particle colour
 */
export function telegraph(game, e, seconds, sfx = "tele_charge", color = "#ffffff") {
  e.warn = seconds; e.warnMax = seconds;
  game.emit("sfx", {key: sfx, x: e.x, y: e.y});
  game.particles.burst(e.x + e.w / 2, e.y + e.h / 2, WARN_PARTICLES, {color, speed: 40, life: 0.3, size: 2, add: true});
}

/**
 * Pure function. Launch velocity for a ballistic shot from (0, 0) to (dx, dy) (y down) with gravity `grav`: the flatter of the two arcs at `speed`;
 * when `speed` cannot reach, the slowest speed that can (so a bomb always lands where aimed).
 *
 * @param {number} dx
 * @param {number} dy
 * @param {number} speed px/s
 * @param {number} grav px/s^2 (> 0)
 * @returns {{vx: number, vy: number}}
 *
 * @example Math.round(ballisticVelocity(100, 0, 400, 600).vx) // 393
 */
export function ballisticVelocity(dx, dy, speed, grav) {
  const x = Math.abs(dx), s = Math.sign(dx) || 1;
  const reach = v => {
    const k = v * v, disc = k * k - grav * (grav * x * x + 2 * -dy * k);  // y is down: a target above has negative dy
    return disc < 0 ? null : Math.atan2(k - Math.sqrt(disc), grav * x);
  };
  let angle = reach(speed), v = speed;
  if (angle === null) { v = Math.sqrt(grav * (-dy + Math.hypot(x, dy))) * 1.001; angle = reach(v) ?? Math.PI / 4; }
  return {vx: s * v * Math.cos(angle), vy: -v * Math.sin(angle)};
}

/**
 * Command. Fire a creature's shot at a point: `shot = {proj, speed, count?, spread? (degrees), dmg (multiplier of contact damage), beam? (laser length px)}`.
 * Gravity projectiles (bombs, spit) are aimed with the ballistic solution. Shots by hostile creatures hurt the player; by minions, enemies.
 *
 * @returns {object[]} the spawned projectiles
 */
export function fireShot(game, e, shot, tx, ty, owner = "enemy", dmg = e.damage * (shot.dmg ?? 1)) {
  const def = PROJECTILES[shot.proj];
  if (!def) throw new Error(`creature ${e.key} fires unknown projectile "${shot.proj}"`);
  const ox = e.x + e.w / 2, oy = e.y + e.h / 2, dx = tx - ox, dy = ty - oy;
  const count = shot.count ?? 1, spread = ((shot.spread ?? 0) * Math.PI) / 180, out = [];
  let vel;
  if (def.behavior === "laser") vel = {vx: Math.cos(Math.atan2(dy, dx)), vy: Math.sin(Math.atan2(dy, dx))};
  else if (def.grav > 0) vel = ballisticVelocity(dx, dy, shot.speed, def.grav);
  else { const k = shot.speed / (Math.hypot(dx, dy) || 1); vel = {vx: dx * k, vy: dy * k}; }
  for (let i = 0; i < count; i++) {
    const a = count > 1 ? (i / (count - 1) - 0.5) * spread : 0, c = Math.cos(a), s = Math.sin(a);
    const vx = vel.vx * c - vel.vy * s, vy = vel.vx * s + vel.vy * c;
    const opt = {owner, dmg: Math.max(1, Math.round(dmg)), kb: 1, source: e.name, ownerEntity: e};
    if (def.behavior === "laser") Object.assign(opt, {angle: Math.atan2(vy, vx), length: shot.beam ?? def.length});
    out.push(spawnProjectile(game, shot.proj, ox, oy, vx, vy, opt));
  }
  return out;
}

/** Query. Can this creature see a point in a straight line (no solid tile between)? */
export const canSee = (game, e, tx, ty) => hasLineOfSight(game.world, e.x + e.w / 2, e.y + e.h / 2, tx, ty);

/** Query. Does the creature's box overlap solid tiles (a burrower or ghost inside rock)? */
export const insideSolid = (game, e) => overlapsSolid(game.world, e.x, e.y, e.w, e.h);

/** Command. A few dust particles at the creature (a burrower digging, a charger landing). */
export function dust(game, e, n, color) {
  game.particles.burst(e.x + e.w / 2, e.y + e.h, n, {colors: color, speed: 50, grav: 200, life: 0.5, size: 2, angle: -Math.PI / 2, spread: Math.PI * 0.9});
}

/** Pure function. Clamp helper re-exported for the archetypes. @example clamp(5, 0, 3) // 3 */
export {clamp};
