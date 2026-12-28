/**
 * Projectiles of every faction. Behaviours: normal, boomerang, spinner, lingering, laser, wave, orbit, falling (see data/SCHEMA.md).
 * A projectile is {kind: "proj", key, def, x, y (centre px), vx, vy, w, h, life, pierce, owner: "player" | "enemy", dmg, kb, critChance, ...}.
 * DOM-free.
 */
import {PROJECTILES} from "../data/projectiles.js";
import {overlapsSolid} from "./physics.js";
import {hurtCreature, hurtPlayer} from "./combat.js";
import {TILE} from "../consts.js";

const HOMING_RANGE = 360;  // px a homing shot looks for a target
const SPINNER_REHIT = 0.18;  // seconds before a spinner can hit the same creature again
const LINGER_REHIT = 0.4;  // seconds between hits of a lingering hazard on one target
const BOOMERANG_RETURN_ACCEL = 2400;  // px/s^2 pulling a boomerang home
const BOOMERANG_CATCH = 14;  // px from the owner at which it is caught
const LASER_STEP = 6;  // px between collision samples along a beam
const LASER_REHIT = 0.15;
const WAVE_STEP_CLIMB = 2;  // tiles a ground wave can climb or drop per step
const DEFAULT_LIFE = 3;

/**
 * Command. Create a projectile and add it to the game.
 *
 * @param {object} game
 * @param {string} key key in PROJECTILES
 * @param {number} x centre px
 * @param {number} y centre px
 * @param {number} vx px/s
 * @param {number} vy px/s
 * @param {{owner?: "player"|"enemy", dmg?: number, kb?: number, critChance?: number, pierce?: number, life?: number, debuff?: object, source?: string, ownerEntity?: object, angle?: number, length?: number, width?: number, rotation?: number, data?: object}} [o]
 * @returns {object} the projectile
 */
export function spawnProjectile(game, key, x, y, vx, vy, o = {}) {
  const def = PROJECTILES[key];
  if (!def) throw new Error(`unknown projectile "${key}"`);
  const p = {
    kind: "proj", id: game.nextId++, key, def, x, y, vx, vy, w: def.w ?? 8, h: def.h ?? 8, life: o.life ?? def.life ?? DEFAULT_LIFE, age: 0,
    pierce: o.pierce ?? def.pierce ?? 1, owner: o.owner ?? "player", dmg: o.dmg ?? 10, kb: o.kb ?? 0, critChance: o.critChance ?? 0,
    rot: Math.atan2(vy, vx), spin: def.spin ?? 0, hits: new Map(), dead: false, debuff: o.debuff ?? def.debuff, source: o.source ?? key,
    ownerEntity: o.ownerEntity ?? null, state: "out", angle: o.angle ?? 0, length: o.length ?? 0, width: o.width ?? 6, data: o.data ?? {}, startX: x, startY: y, bounces: 0,
  };
  game.projectiles.push(p);
  if (def.sound) game.emit("sfx", {key: def.sound, x, y});
  return p;
}

/** Command. Advance every projectile by dt, resolve hits, and remove the dead. */
export function updateProjectiles(game, dt) {
  const list = game.projectiles;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p.dead) stepProjectile(game, p, dt);
  }
  game.projectiles = list.filter(p => !p.dead);
}

/** Command. End a projectile, exploding if its definition says so. */
export function killProjectile(game, p, hitSomething = false) {
  if (p.dead) return;
  p.dead = true;
  const ex = p.def.explode;
  if (ex) game.explode(p.x, p.y, ex.radius, p.dmg * (ex.dmg ?? 1), {kb: ex.kb ?? 1, tiles: ex.tiles, owner: p.owner, source: p.source});
  if (p.def.hitSound && hitSomething) game.emit("sfx", {key: p.def.hitSound, x: p.x, y: p.y});
  const c = p.def.c?.[0] ?? "#ffffff";
  game.particles.burst(p.x, p.y, ex ? 0 : 4, {color: c, speed: 60, life: 0.3, size: 2, add: true});
}

/** Command. One tick of one projectile. */
function stepProjectile(game, p, dt) {
  p.age += dt;
  p.life -= dt;
  if (p.life <= 0) { killProjectile(game, p); return; }
  const def = p.def;
  switch (def.behavior ?? "normal") {
    case "boomerang": stepBoomerang(game, p, dt); break;
    case "spinner": stepSpinner(game, p, dt); break;
    case "lingering": break;
    case "laser": stepLaser(game, p, dt); break;
    case "wave": stepWave(game, p, dt); break;
    case "orbit": stepOrbit(game, p, dt); break;
    default: stepNormal(game, p, dt);
  }
  if (p.dead) return;
  if (def.trail && game.rng.next() < (def.trail.rate ?? 0.5)) game.particles.emit({x: p.x, y: p.y, vx: (game.rng.next() - 0.5) * 20, vy: (game.rng.next() - 0.5) * 20, life: 0.3, size: 2, color: def.trail.color, add: true, shrink: true});
  if (def.light) game.addLight(p.x / TILE, p.y / TILE, def.light);
  p.rot += p.spin * dt;
  if ((def.behavior ?? "normal") !== "laser") resolveHits(game, p);
}

/** Command. Ballistic motion with drag, gravity, homing and tile collision. */
function stepNormal(game, p, dt) {
  const def = p.def;
  if (def.grav) p.vy += def.grav * dt;
  if (def.drag) { const k = Math.max(0, 1 - def.drag * dt); p.vx *= k; p.vy *= k; }
  if (def.homing) homeIn(game, p, dt);
  if (def.tileCollide === false) { p.x += p.vx * dt; p.y += p.vy * dt; }
  else moveWithBounce(game, p, dt);
  if (def.rotate !== "none" && !def.spin) p.rot = Math.atan2(p.vy, p.vx);
}

/** Command. Turn the velocity toward the nearest valid target. */
function homeIn(game, p, dt) {
  let best = null, bestD = HOMING_RANGE;
  if (p.owner === "player") {
    for (const e of game.enemies) {
      if (e.dead || e.friendly) continue;
      const d = Math.hypot(e.x + e.w / 2 - p.x, e.y + e.h / 2 - p.y);
      if (d < bestD) { bestD = d; best = {x: e.x + e.w / 2, y: e.y + e.h / 2}; }
    }
  } else if (!game.player.dead) best = {x: game.player.x + game.player.w / 2, y: game.player.y + game.player.h / 2};
  if (!best) return;
  const want = Math.atan2(best.y - p.y, best.x - p.x), have = Math.atan2(p.vy, p.vx);
  let diff = want - have;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-p.def.homing * dt, Math.min(p.def.homing * dt, diff)), speed = Math.hypot(p.vx, p.vy);
  p.vx = Math.cos(have + turn) * speed; p.vy = Math.sin(have + turn) * speed;
}

/** Command. Move by velocity; on a tile either bounce (def.bounce) or end. */
function moveWithBounce(game, p, dt) {
  const w = game.world, nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
  const hx = p.w / 2, hy = p.h / 2;
  if (!overlapsSolid(w, nx - hx, ny - hy, p.w, p.h)) { p.x = nx; p.y = ny; return; }
  if (!p.def.bounce) { killProjectile(game, p); game.emit("sfx", {key: "tink", x: p.x, y: p.y, vol: 0.3}); return; }
  const xFree = !overlapsSolid(w, nx - hx, p.y - hy, p.w, p.h), yFree = !overlapsSolid(w, p.x - hx, ny - hy, p.w, p.h);
  if (xFree) { p.x = nx; p.vy = -p.vy * p.def.bounce; } else if (yFree) { p.y = ny; p.vx = -p.vx * p.def.bounce; } else { p.vx = -p.vx * p.def.bounce; p.vy = -p.vy * p.def.bounce; }
  p.bounces++;
  if (p.bounces > 12 || Math.hypot(p.vx, p.vy) < 20) killProjectile(game, p);
}

/** Command. Flies out, then returns to the owner and is caught. */
function stepBoomerang(game, p, dt) {
  const owner = p.ownerEntity ?? game.player;
  const ox = owner.x + owner.w / 2, oy = owner.y + owner.h / 2;
  if (p.state === "out") {
    p.x += p.vx * dt; p.y += p.vy * dt;
    const range = p.data.range ?? 280;
    if (Math.hypot(p.x - p.startX, p.y - p.startY) > range || overlapsSolid(game.world, p.x - 3, p.y - 3, 6, 6)) p.state = "back";
  } else {
    const dx = ox - p.x, dy = oy - p.y, d = Math.hypot(dx, dy) || 1;
    p.vx += (dx / d) * BOOMERANG_RETURN_ACCEL * dt; p.vy += (dy / d) * BOOMERANG_RETURN_ACCEL * dt;
    const speed = Math.hypot(p.vx, p.vy), cap = (p.data.speed ?? 420) * 1.3;
    if (speed > cap) { p.vx *= cap / speed; p.vy *= cap / speed; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (d < BOOMERANG_CATCH) { p.dead = true; p.data.caught?.(); }
    p.hits.clear();
  }
}

/** Command. A top on a tether: chases the cursor point within range of the player. */
function stepSpinner(game, p, dt) {
  const owner = game.player;
  const ox = owner.x + owner.w / 2, oy = owner.y + owner.h / 2;
  const holding = owner.input.use1 && owner.spinner === p && !owner.dead;
  let tx = owner.input.aimX, ty = owner.input.aimY;
  if (!holding) { tx = ox; ty = oy; if (Math.hypot(p.x - ox, p.y - oy) < BOOMERANG_CATCH + 6) { p.dead = true; return; } }
  const range = p.data.range ?? 150, dx = tx - ox, dy = ty - oy, d = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, range / d);
  const gx = ox + dx * k, gy = oy + dy * k;
  p.vx += ((gx - p.x) * 40 - p.vx * 7) * dt; p.vy += ((gy - p.y) * 40 - p.vy * 7) * dt;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.life = Math.max(p.life, 0.1);
  if (p.age > (p.data.maxLife ?? 6)) holding || (p.dead = true);
}

/** Command. A beam from (x, y) along `angle`, cut short by the first solid tile; hurts targets it crosses. */
function stepLaser(game, p, dt) {
  const maxLen = p.length || 600;
  const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
  let len = 0;
  while (len < maxLen) {
    const tx = Math.floor((p.x + cos * len) / TILE), ty = Math.floor((p.y + sin * len) / TILE);
    if (game.world.isSolid(tx, ty)) break;
    len += LASER_STEP;
  }
  p.beamLength = len;
  const targets = p.owner === "player" ? game.enemies.filter(e => !e.dead && !e.friendly) : (game.player.dead ? [] : [game.player]);
  for (const t of targets) {
    for (let s = 0; s <= len; s += LASER_STEP) {
      const px = p.x + cos * s, py = p.y + sin * s;
      const half = p.width / 2;
      if (px + half > t.x && px - half < t.x + t.w && py + half > t.y && py - half < t.y + t.h) {
        const last = p.hits.get(t) ?? -1;
        if (p.age - last > LASER_REHIT) { p.hits.set(t, p.age); damageTarget(game, p, t); }
        break;
      }
    }
  }
}

/** Command. A shock wave that runs along the ground, following its contour. */
function stepWave(game, p, dt) {
  const w = game.world;
  p.x += p.vx * dt;
  const tx = Math.floor(p.x / TILE);
  let ty = Math.floor((p.y + p.h / 2) / TILE);
  let found = -1;
  for (let k = -WAVE_STEP_CLIMB; k <= WAVE_STEP_CLIMB; k++) {
    if (w.isSolid(tx, ty + k) && !w.isSolid(tx, ty + k - 1)) { found = ty + k; break; }
  }
  if (found < 0) { killProjectile(game, p); return; }
  p.y = found * TILE - p.h / 2;
}

/** Command. Orbit an entity at radius data.r with angular speed data.w (rad/s). */
function stepOrbit(game, p, dt) {
  const c = p.ownerEntity;
  if (!c || c.dead) { p.dead = true; return; }
  p.data.a = (p.data.a ?? p.angle) + (p.data.w ?? 3) * dt;
  p.x = c.x + c.w / 2 + Math.cos(p.data.a) * (p.data.r ?? 40);
  p.y = c.y + c.h / 2 + Math.sin(p.data.a) * (p.data.r ?? 40);
}

/** Command. Hurt whatever the projectile overlaps (enemies for player shots, the player for hostile ones). */
function resolveHits(game, p) {
  const box = {x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h};
  const rehit = p.def.behavior === "spinner" ? SPINNER_REHIT : p.def.behavior === "lingering" ? LINGER_REHIT : Infinity;
  const targets = p.owner === "player" ? game.enemies : (game.player.dead ? [] : [game.player]);
  for (const t of targets) {
    if (t.dead || (p.owner === "player" && t.friendly) || t.untouchable) continue;
    if (!(box.x < t.x + t.w && box.x + box.w > t.x && box.y < t.y + t.h && box.y + box.h > t.y)) continue;
    const last = p.hits.get(t);
    if (last !== undefined && p.age - last < rehit) continue;
    p.hits.set(t, p.age);
    damageTarget(game, p, t);
    if (p.dead) return;
    if (p.def.behavior !== "spinner" && p.def.behavior !== "lingering" && p.def.behavior !== "boomerang") {
      p.pierce--;
      if (p.pierce <= 0) { killProjectile(game, p, true); return; }
    }
  }
}

/** Command. Apply a projectile's hit to a creature or the player. */
function damageTarget(game, p, t) {
  const debuff = p.debuff;
  if (t === game.player) { hurtPlayer(game, {dmg: p.dmg, fromX: p.x, kb: p.kb || 1, debuff, source: p.source, attacker: p.ownerEntity ?? undefined}); return; }
  const crit = p.owner === "player" && game.rng.chance(p.critChance);
  hurtCreature(game, t, {dmg: p.dmg, kb: p.kb, crit, fromX: p.x, debuff, source: p.source, lifeSteal: p.data.lifeSteal});
}
