/**
 * Shared pieces of the boss fights: geometry, entity factories, the attack-script runner, projectile patterns and simple flying/ground movement.
 *
 * ATTACK SCRIPTS are generator functions: `function* attack(b, game) { ...; yield 0.6; ...; yield* during(b, 1, (k) => ...) }`.
 * `yield <seconds>` waits; `yield* during(b, seconds, fn)` runs `fn(progress 0..1, dt)` once per frame. A boss owns one running script at a time
 * (`b.script`); `stepScript` advances it. While a script runs, `b.hover` says whether the boss's idle movement may run (scripts that move
 * the boss themselves set `b.hover = false`).
 */
import {TILE} from "../../consts.js";
import {spawnProjectile} from "../projectiles.js";
import {PROJECTILES} from "../../data/projectiles.js";
import {moveBody} from "../physics.js";

export const TAU = Math.PI * 2;
const LOB_STAGGER = 0.35;  // seconds between the circles of a volley of lobbed globs, so they do not all land at once
const FLOOR_SEARCH_ABOVE = 80;  // px above the player's head where the search for the floor under a column starts
const SCRIPT_EPSILON = 1e-6;  // seconds: float slack when comparing a script's wait to zero
const MAX_SCRIPT_STEPS_PER_FRAME = 8;  // a script may chain several short yields in one frame; more than this means a zero-wait loop (a bug)
const BOSS_SFX_VOL = 1;
const DEFAULT_SCAN_TILES = 80;  // how far groundYBelow looks (tiles): far beyond any arena, cheap because it stops at the first solid

// ---------------------------------------------------------------- pure geometry

/**
 * Pure function. Centre of an entity box.
 * @example centerOf({x: 10, y: 20, w: 4, h: 6}) // {x: 12, y: 23}
 */
export const centerOf = e => ({x: e.x + e.w / 2, y: e.y + e.h / 2});

/**
 * Pure function. Angle (radians, 0 = right, positive = down) from point a to point b.
 * @example angleBetween({x: 0, y: 0}, {x: 0, y: 5}) // PI / 2
 */
export const angleBetween = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

/**
 * Pure function. Distance between two points.
 * @example distBetween({x: 0, y: 0}, {x: 3, y: 4}) // 5
 */
export const distBetween = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Pure function. Move `cur` toward `target` by at most `step`.
 * @example approachValue(0, 10, 3) // 3
 * @example approachValue(9, 10, 3) // 10
 */
export const approachValue = (cur, target, step) => (Math.abs(target - cur) <= step ? target : cur + Math.sign(target - cur) * step);

/**
 * Pure function. Evenly spaced angles around a circle, starting at `offset`.
 * @example evenAngles(4, 0) // [0, PI / 2, PI, 3 * PI / 2]
 */
export const evenAngles = (n, offset = 0) => Array.from({length: n}, (_, i) => offset + (i * TAU) / n);

/**
 * Pure function. A damage number scaled by a multiplier, at least 1.
 * @example scaledDmg(20, 1.5) // 30
 */
export const scaledDmg = (base, mult) => Math.max(1, Math.round(base * mult));

// ---------------------------------------------------------------- world queries

/** Query. The player's centre {x, y}. */
export const playerCenter = game => centerOf(game.player);

/**
 * Query. Top edge (px) of the first solid tile at or below (x, y) in the column of x, or null when there is none within `maxTiles`.
 * One-way platforms count as floor.
 */
export function groundYBelow(game, x, y, maxTiles = DEFAULT_SCAN_TILES) {
  const w = game.world, tx = Math.floor(x / TILE), ty0 = Math.max(0, Math.floor(y / TILE));
  for (let ty = ty0; ty < Math.min(w.height, ty0 + maxTiles); ty++) if (w.isSolid(tx, ty) || w.isPlatform(tx, ty)) return ty * TILE;
  return null;
}

/** Query. Bottom edge (px) of the first solid tile at or above (x, y), or null. Used to place falling things under a ceiling. */
export function ceilingYAbove(game, x, y, maxTiles = DEFAULT_SCAN_TILES) {
  const w = game.world, tx = Math.floor(x / TILE), ty0 = Math.floor(y / TILE);
  for (let ty = ty0; ty > Math.max(-1, ty0 - maxTiles); ty--) if (w.isSolid(tx, ty)) return (ty + 1) * TILE;
  return null;
}

/** Query. Is the world point (px) inside a solid tile? */
export const isSolidAt = (game, x, y) => game.world.isSolid(Math.floor(x / TILE), Math.floor(y / TILE));

// ---------------------------------------------------------------- effects

/** Command. Play a sound at an entity or point. */
export const sfx = (game, key, at, vol = BOSS_SFX_VOL) => game.emit("sfx", {key, x: at.x, y: at.y, vol});

/** Command. Screen shake. */
export const shake = (game, amount, time) => game.emit("shake", {amount, time});

/** Command. A message line for the player. */
export const message = (game, text, color = "#ffd8a0") => game.emit("message", {text, color});

/** Command. A burst of coloured particles at a point (particles may use Math.random: they are not game logic). */
export const puff = (game, x, y, n, colors, speed = 120, o = {}) => game.particles.burst(x, y, n, {colors, speed, life: 0.7, size: 3, add: true, ...o});

/** Command. An expanding ring of particles (a shock ring) around a point. */
export function shockRing(game, x, y, radius, colors, n = 28) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    game.particles.emit({x: x + Math.cos(a) * radius * 0.2, y: y + Math.sin(a) * radius * 0.2, vx: Math.cos(a) * radius * 2.2, vy: Math.sin(a) * radius * 2.2, life: 0.45, size: 3, color: colors[i % colors.length], add: true, shrink: true, drag: 1.5});
  }
}

// ---------------------------------------------------------------- entities

/**
 * Command. Build a boss or boss-part entity in the ENTITIES.md shape. (x, y) is the CENTRE in px.
 *
 * @param {object} game
 * @param {object} o {key, name, x, y, w, h, hp, defense, damage (contact), kind ("boss" | "part"), blood (colours), hitSound, noKnockback, ...extra fields copied on}
 * @returns {object} entity (not yet in game.enemies; the manager adds it)
 */
export function makeEntity(game, o) {
  const {x, y, w, h, blood, kind = "part", ...rest} = o;
  return {
    kind, id: game.nextId++, x: x - w / 2, y: y - h / 2, w, h, vx: 0, vy: 0, facing: 1, onGround: false, maxHp: o.hp, damage: 0, dead: false, flash: 0,
    friendly: false, untouchable: false, invulnerable: false, noKnockback: true, kbResist: 1, noHealthBar: true, boss: true, noDrops: kind === "part", coins: null,
    bloodColors: blood ?? ["#c84a52", "#8a2a30"], hitSound: "boss_hit", deathSound: "boss_part_die", phase: 1, ai: {}, timers: [], ...rest, w, h,
  };
}

/**
 * Command. Link a part's health to a main entity: damage that lands on the part is subtracted from the main's hit points and the part
 * is healed back, so every part is just another place to hit. Returns the part.
 *
 * @param {object} part
 * @param {object} main entity whose hp is the shared pool
 * @param {number} [multiplier] damage multiplier applied to hits on this part (a body segment can be tougher than a head)
 */
export function sharePool(part, main, multiplier = 1) {
  part.hp = part.maxHp = Number.MAX_SAFE_INTEGER;
  part.damageTaken = () => multiplier;
  part.onHurt = (game, dealt) => {
    part.hp = part.maxHp;
    main.hp -= dealt;
    main.flash = Math.max(main.flash, part.flash);
    main.onHurt?.(game, 0, {fromPart: true});
  };
  return part;
}

// ---------------------------------------------------------------- scripts

/**
 * Command. Advance an entity's attack script by dt. When the script ends, `next(b)` supplies the following one (so a boss always has one).
 * Scripts yield seconds to wait; see the file header.
 *
 * @param {object} b entity with {script, wait, hover, paused, dt}
 * @param {object} game
 * @param {number} dt seconds
 * @param {(b: object, game: object) => Generator} next picks the next attack
 */
export function stepScript(b, game, dt, next) {
  b.dt = dt;
  if (b.paused) return;
  b.wait = (b.wait ?? 0) - dt;
  for (let n = 0; b.wait <= SCRIPT_EPSILON; n++) {
    if (n >= MAX_SCRIPT_STEPS_PER_FRAME) throw new Error(`boss script of "${b.key}" yielded too many zero waits in one frame`);
    if (!b.script) { b.script = next(b, game); b.hover = true; }
    const r = b.script.next();
    if (r.done) { b.script = null; b.hover = true; continue; }
    if (!(r.value > 0)) throw new Error(`boss script of "${b.key}" yielded ${r.value}: a wait must be a positive number of seconds`);
    b.wait += r.value;
  }
}

/** Command. Drop the running script (phase change, death) so the next frame picks a new attack. */
export function cancelScript(b) { b.script = null; b.wait = 0; b.hover = true; }

/**
 * Command (generator). Call `fn(progress 0..1, dt)` once per frame for `seconds`.
 * @example yield* during(b, 0.5, k => { b.x += 10 * k; })
 */
export function* during(b, seconds, fn) {
  for (let t = 0; t < seconds; t += b.dt) { fn(Math.min(1, t / seconds), b.dt); yield b.dt; }
}

/** Command (generator). Idle for `seconds` with the boss's idle movement running. */
export function* rest(b, seconds) { b.hover = true; yield seconds; }

/**
 * Near-pure function (advances the rng). Pick an entry of [[weight, value], ...] avoiding `avoid` (the last pick) when there is another choice.
 *
 * @example pickWeighted(rng(1), [[1, "a"], [1, "b"]], "a") // "b"
 */
export function pickWeighted(rng, entries, avoid) {
  const pool = entries.filter(e => e[1] !== avoid || entries.length === 1);
  let r = rng.next() * pool.reduce((s, e) => s + e[0], 0);
  for (const [w, v] of pool) { r -= w; if (r <= 0) return v; }
  return pool[pool.length - 1][1];
}

// ---------------------------------------------------------------- projectiles

/**
 * Command. Fire one hostile projectile. Projectiles whose definition has `leaves` (a pool where they end) are tracked so the pool appears.
 *
 * @param {object} game
 * @param {object} b the boss (for the thorns attacker and the damage scale)
 * @param {string} key key in PROJECTILES
 * @param {number} x px
 * @param {number} y px
 * @param {number} angle radians
 * @param {number} speed px/s
 * @param {{dmg: number, kb?: number, life?: number, pierce?: number, debuff?: object, ownerEntity?: object, data?: object}} o dmg is the final damage number
 * @returns {object} the projectile
 */
export function shoot(game, b, key, x, y, angle, speed, o) {
  if (!PROJECTILES[key]) throw new Error(`shoot: unknown projectile "${key}"`);
  const p = spawnProjectile(game, key, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, {owner: "enemy", kb: 1.2, ownerEntity: b, source: b.name, ...o});
  if (p.def.leaves) game.bosses.watch(p);
  return p;
}

/**
 * Command. A fan of `count` shots centred on `angle`, `spread` radians from the first to the last.
 * @returns {object[]} the projectiles
 */
export function fan(game, b, key, x, y, angle, count, spread, speed, o) {
  return Array.from({length: count}, (_, i) => shoot(game, b, key, x, y, angle + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread), speed, o));
}

/**
 * Command. A ring of `count` shots. `gap` {angle, width} leaves out the shots within width / 2 radians of the angle (a way through).
 * @returns {object[]} the projectiles
 */
export function ring(game, b, key, x, y, count, speed, o, offset = 0, gap = null) {
  const out = [];
  for (const a of evenAngles(count, offset)) {
    if (gap && Math.abs(Math.atan2(Math.sin(a - gap.angle), Math.cos(a - gap.angle))) < gap.width / 2) continue;
    out.push(shoot(game, b, key, x, y, a, speed, o));
  }
  return out;
}

/**
 * Command. A ground wave (a projectile of behaviour "wave") that runs along the floor from `x` in direction `dir` (1 or -1).
 * Does nothing (returns null) when there is no floor under x within reach.
 */
export function groundWave(game, b, key, x, y, dir, speed, o) {
  const gy = groundYBelow(game, x, y);
  if (gy === null) return null;
  const def = PROJECTILES[key];
  const p = spawnProjectile(game, key, x, gy - def.h / 2, dir * speed, 0, {owner: "enemy", kb: 1.2, ownerEntity: b, source: b.name, ...o});
  return p;
}

/**
 * Pure function. Launch velocity that makes a ball under gravity `g` fly from (0, 0) to (dx, dy) in exactly `seconds` (y grows downward).
 *
 * @example lobVelocity(100, 0, 1, 600) // {vx: 100, vy: -300}
 */
export const lobVelocity = (dx, dy, seconds, g) => ({vx: dx / seconds, vy: dy / seconds - (g * seconds) / 2});

/**
 * Command. Lob a projectile with gravity from (x, y) so it arrives at (tx, ty) after `seconds`. Tracks pool-leaving shots like `shoot`.
 * @returns {object} the projectile
 */
export function lob(game, b, key, x, y, tx, ty, seconds, o) {
  const def = PROJECTILES[key];
  if (!def) throw new Error(`lob: unknown projectile "${key}"`);
  const {vx, vy} = lobVelocity(tx - x, ty - y, seconds, def.grav ?? 0);
  const p = spawnProjectile(game, key, x, y, vx, vy, {owner: "enemy", kb: 1.2, ownerEntity: b, source: b.name, ...o});
  if (p.def.leaves) game.bosses.watch(p);
  return p;
}

/**
 * Command. Push the player sideways: moves them `speed * dt` px with tile collision (wind). Not a velocity: the player's own friction (1900 px/s^2 on the
 * ground) would swallow any push the walking code can see, so the wind is applied as a drift on top of whatever the player does.
 *
 * @param {object} game
 * @param {number} speed px/s, signed (positive pushes right)
 * @param {number} dt seconds
 */
export function pushPlayerX(game, speed, dt) {
  const p = game.player;
  if (!p.dead && speed !== 0) moveBody(game.world, p, speed * dt, 0);
}

/**
 * Command. Drop a "falling" projectile at column x: it starts `height` px above `y` and falls with its own gravity.
 * @returns {object} the projectile
 */
export function dropFrom(game, b, key, x, y, height, o) {
  const p = spawnProjectile(game, key, x, y - height, 0, o?.vy ?? 40, {owner: "enemy", kb: 1.2, ownerEntity: b, source: b.name, ...o});
  if (p.def.leaves) game.bosses.watch(p);
  return p;
}

// ---------------------------------------------------------------- movement

/**
 * Command. Steer a flying entity toward a point: accelerate toward it, capped at `max` px/s, with drag; moves through anything (no tile collision).
 *
 * @param {object} e entity with x, y, w, h, vx, vy
 * @param {{x: number, y: number}} target px
 * @param {{accel: number, max: number, drag?: number}} o accel px/s^2, max px/s, drag 0..1 per second applied to the velocity
 * @param {number} dt seconds
 */
export function steerFlying(e, target, o, dt) {
  const c = centerOf(e), dx = target.x - c.x, dy = target.y - c.y, d = Math.hypot(dx, dy) || 1;
  const wantSpeed = Math.min(o.max, d * (o.arrive ?? 3));  // slow down when near so it does not orbit its target forever
  const wx = (dx / d) * wantSpeed, wy = (dy / d) * wantSpeed;
  const k = Math.min(1, o.accel * dt / Math.max(1, Math.hypot(wx - e.vx, wy - e.vy)));
  e.vx += (wx - e.vx) * k; e.vy += (wy - e.vy) * k;
  if (o.drag) { const f = Math.max(0, 1 - o.drag * dt); e.vx *= f; e.vy *= f; }
  e.x += e.vx * dt; e.y += e.vy * dt;
}

/** Command. Move a walking entity with gravity and tile collision, climbing up to `stepUp` px (big bodies climb whole blocks). */
export function stepGround(game, e, dt, {gravity, maxFall, stepUp}) {
  e.vy = Math.min(maxFall, e.vy + gravity * dt);
  moveBody(game.world, e, e.vx * dt, e.vy * dt, {stepUp});
}

// ---------------------------------------------------------------- shared attacks

/**
 * Pure function. The nearest point inside an ellipse (centre cx, cy; half sizes rx, ry) to (x, y): the point itself when it is inside.
 *
 * @example clampToEllipse(0, 0, 0, 0, 10, 5) // {x: 0, y: 0}
 * @example clampToEllipse(20, 0, 0, 0, 10, 5) // {x: 10, y: 0}
 */
export function clampToEllipse(x, y, cx, cy, rx, ry) {
  const dx = x - cx, dy = y - cy, k = Math.hypot(dx / rx, dy / ry);
  return k <= 1 ? {x, y} : {x: cx + dx / k, y: cy + dy / k};
}

/** Query. The floor's top (px) under column x, searched from just above the player; the player's feet when there is no floor in reach. */
export function floorUnder(game, x) {
  const p = game.player;
  return groundYBelow(game, x, p.y - FLOOR_SEARCH_ABOVE) ?? p.y + p.h;
}

/**
 * Command (generator). A telegraphed dash: a line shows the path (tracking the player until `lock` seconds before the dash), then the entity shoots along it.
 * `b` can be the boss or one of its parts (a guard); `b.dt` must be set (parts share the boss's script step, so pass `dt` in `o`).
 *
 * @param {object} game
 * @param {object} b entity that dashes (moves by x/y directly)
 * @param {{warn: number, lock: number, speed: number, time: number, length: number, width: number, color: number[], source: string, dmgMul: number, restMul: number, dt: () => number, angle?: number, steer?: (b: object, dt: number) => void, onFrame?: (c: {x: number, y: number}) => void}} o
 *   warn s of telegraph (>= 0.5), lock s before the dash the aim freezes (and `steer(b, dt)`, when given, stops moving the entity), angle (fixed direction in radians; the line aims at the player when omitted), speed px/s (eases out), time s, length px (the drawn line), width px, dmgMul contact damage while dashing, restMul after
 */
export function* lineDash(game, b, o) {
  const st = {angle: o.angle ?? angleBetween(centerOf(b), playerCenter(game))};
  const line = () => { const c = centerOf(b); return {type: "line", x0: c.x, y0: c.y, x1: c.x + Math.cos(st.angle) * o.length, y1: c.y + Math.sin(st.angle) * o.length, width: o.width}; };
  const zone = game.bosses.zones.add({shape: line(), warn: o.warn, hold: o.time, dmg: 0, color: o.color, source: o.source,
    track: z => { if (o.angle === undefined && z.t < o.warn - o.lock) st.angle = angleBetween(centerOf(b), playerCenter(game)); z.shape = line(); }});
  for (let t = 0; t < o.warn; t += o.dt()) {
    if (o.steer && t < o.warn - o.lock) o.steer(b, o.dt());
    else { b.vx *= 0.8; b.vy *= 0.8; b.x += (game.rng.next() - 0.5) * 1.2; }
    yield o.dt();
  }
  b.dmgMul = o.dmgMul;
  const speed = o.speed * game.bosses.speed();
  for (let t = 0; t < o.time; t += o.dt()) {
    const k = t / o.time, dt = o.dt();
    b.vx = Math.cos(st.angle) * speed * (1.15 - 0.5 * k); b.vy = Math.sin(st.angle) * speed * (1.15 - 0.5 * k);  // kept on the entity so readers of the motion (the bot, knockback) see it
    b.x += b.vx * dt; b.y += b.vy * dt;
    o.onFrame?.(centerOf(b));
    yield dt;
  }
  b.vx = b.vy = 0;
  zone.done = true;
  b.dmgMul = o.restMul;
}

/**
 * Command (generator). A telegraphed fan: a cone shows toward the player and follows them until it locks; then `count` shots fly down it.
 *
 * @param {object} game
 * @param {object} b the boss (shots leave from its centre; it slows down while aiming)
 * @param {{key: string, count: number, spread: number, speed: number, warn: number, lock: number, len: number, color: number[], dmg: number, life: number, source: string, dt: () => number}} o
 *   spread radians (full angle of the cone and of the fan), len px of the drawn cone, lock s before firing the aim freezes
 */
export function* coneFan(game, b, o) {
  const st = {angle: angleBetween(centerOf(b), playerCenter(game))};
  const cone = c => ({type: "cone", x: c.x, y: c.y, angle: st.angle, spread: o.spread, len: o.len});
  const zone = game.bosses.zones.add({shape: cone(centerOf(b)), warn: o.warn, hold: 0.15, color: o.color, source: o.source,
    track: z => { if (z.t < o.warn - o.lock) st.angle = angleBetween(centerOf(b), playerCenter(game)); z.shape = cone(centerOf(b)); }});
  for (let t = 0; t < o.warn; t += o.dt()) { b.vx *= 0.85; b.vy *= 0.85; yield o.dt(); }
  const c = centerOf(b);
  fan(game, b, o.key, c.x, c.y, st.angle, o.count, o.spread, o.speed * game.bosses.speed(), {dmg: o.dmg, life: o.life});
  zone.done = true;
}

/**
 * Command. Mark `count` landing circles around the player's feet and lob a glob at each (they arrive `flight` seconds after the circle turns active).
 * Players read the circles and leave. Each glob's pool is made by the manager.
 *
 * @param {object} game
 * @param {object} b the boss (the globs leave from its centre)
 * @param {string} key projectile with gravity ("acid", "sunsap_glob", "cinder_spit")
 * @param {{count: number, spread: number, warn: number, flight: number, radius: number, color: number[], dmg: number, source: string}} o
 *   spread px between neighbouring targets; the floor under each target is looked up with `floorUnder`
 */
export function markAndLob(game, b, key, o) {
  const p = playerCenter(game);
  for (let i = 0; i < o.count; i++) {
    const tx = p.x + (i - (o.count - 1) / 2) * o.spread, ty = floorUnder(game, tx) - 6;
    game.bosses.zones.add({shape: {type: "circle", x: tx, y: ty, r: o.radius}, warn: o.warn + i * LOB_STAGGER, hold: o.flight, color: o.color, source: o.source,
      onStart: () => { const c = centerOf(b); lob(game, b, key, c.x, c.y, tx, ty, o.flight, {dmg: o.dmg, life: o.flight + 2}); }});
  }
}
