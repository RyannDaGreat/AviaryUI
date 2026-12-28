/**
 * Rimeheart, the Frozen Colossus (boss 4, tier 4). A slow ice giant that walks at the player. The fight is about the ground and the weather.
 *
 *   Phase 1 (pale blue): ICICLE DROPS (round shadows on the floor, icicles fall on them), FROST STOMP (a ring under the foot, then a ground wave both ways: jump it).
 *   Phase 2 (blue):      a BLIZZARD rolls in: snow cuts the view and gusts push you sideways (the direction flips every few seconds, with a warning flurry). Ice shards ORBIT
 *                        the giant (chill on touch). SHARD VOLLEY: a cone, then a fan of frost bolts.
 *   Phase 3 (white):     ICE WALLS rise in a row toward you (stand in the gaps), COLD RING (a ring of frost with a gap that points at you).
 *   Always:              after every stomp the window in its chest OPENS for 2.2 s: hits there do double damage (the sprite glows).
 *
 * sfx keys: rime_stomp, rime_icicle, rime_wall, rime_ring, rime_wind, rime_step.
 */
import {centerOf, playerCenter, makeEntity, stepScript, stepGround, rest, pickWeighted, ring, groundWave, dropFrom, coneFan, floorUnder, sfx, shake, puff, shockRing, TAU, approachValue} from "./helpers.js";
import {spawnProjectile} from "../projectiles.js";
import {TILE} from "../../consts.js";

const WALK_SPEED = [38, 46, 58], WALK_ACCEL = 400, STOP_DISTANCE = 190;  // px/s per phase, px/s^2, it stops this close to the player (outside the reach of its orbiting shards)
const GRAVITY = 1500, MAX_FALL = 640, STEP_UP = 2 * TILE;  // a colossus steps over two-tile ledges
const TOUCH_MUL = 0.7;  // contact damage share of the heavy table value: standing under it hurts, but it is slow
const WIND_PARTICLE_SPEED = 4;  // snow flies this many times faster than the push, so it reads as a gale
const HEART_OPEN = 2.2, HEART_DAMAGE = 2;  // seconds the chest window stays open after a stomp, damage multiplier through it
const ICICLES = {count: [5, 6, 7], spacing: 78, warn: 0.9, stagger: 0.12, fall: 0.55, height: 340, radius: 24};  // columns, px between, seconds, seconds between columns, fall time, drop height px, shadow radius
const STOMP = {warn: 0.95, radius: 78, wave: 250, rise: 0.55, recover: 0.7};  // seconds, px, wave px/s, seconds the foot rises, seconds before the next attack
const SHARDS = {count: 4, radius: 118, speed: 1.6, rehit: 0.9};  // orbiting ice shards: how many, px, rad/s, seconds before a shard can hurt again
const VOLLEY = {key: "frost_bolt", count: 5, spread: 0.8, speed: 300, warn: 0.85, lock: 0.3, len: 380};
const WALLS = {count: 6, first: 80, spacing: 92, width: 26, height: 120, warn: 0.95, stagger: 0.17, hold: 0.45};  // a row of walls toward the player: px to the first, px between, px, px, seconds, seconds between walls, seconds standing
const COLD = {warn: 0.85, radius: 150, count: 22, speed: 135, gap: 0.8, rings: 2};  // the ring: gap rad wide pointing at the player
const STORM = [0, 0.55, 0.42], WIND = [0, 50, 0], GUST_SECONDS = 6.5, GUST_WARN = 1.2;  // storm per phase; wind push px/s per phase (run speed is 190); seconds per gust direction; seconds of flurry before a flip
const REST = [1.5, 1.1, 0.8];
const COLORS = {ice: [0.6, 0.85, 1], white: [0.9, 1, 1]};
const LIGHT = [[0.2, 0.3, 0.45], [0.25, 0.3, 0.6], [0.5, 0.6, 0.7]];
const SPRITE = {w: 112, h: 120}, WALL_SPRITE = {w: 24, h: 120}, FRAME_HZ = 2.5;

/** Command. Create the colossus standing at floor level `y` (px), centred on x. */
export function spawn(game, x, y, def) {
  const [w, h] = def.size;
  const b = makeEntity(game, {key: "rimeheart", name: def.name, kind: "boss", x, y: y - h / 2 - 1, w, h, hp: def.hp, defense: def.defense, blood: def.blood});
  Object.assign(b, {def, damage: def.damage.heavy, dmgMul: TOUCH_MUL, script: null, wait: 0, hover: true, parts: [], age: 0, heartOpen: 0, shards: [],
    ai: {last: null, shardClock: 0, gust: 1, nextGust: GUST_SECONDS, walls: [], pose: "stand", wind: 0}});
  b.update = (g, dt) => update(g, b, dt);
  b.damageTaken = () => (b.heartOpen > 0 ? HEART_DAMAGE : 1);
  b.onPhase = (g, n) => { if (n === 2) spawnShards(g, b); const c = centerOf(b); puff(g, c.x, c.y, 30, ["#d8f8ff", "#ffffff"], 190); };
  b.draw = (batch, g, time) => draw(batch, g, b, time);
  return b;
}

// ---------------------------------------------------------------- frame

/** Command. One frame: timers, the running attack, walking, the weather, the orbiting shards, light. */
function update(game, b, dt) {
  if (b.dead) return;
  b.age += dt;
  b.flash = Math.max(0, b.flash - dt);
  b.heartOpen = Math.max(0, b.heartOpen - dt);
  stepScript(b, game, dt, nextAttack);
  if (b.hover) walk(game, b, dt); else b.vx *= 0.8;
  stepGround(game, b, dt, {gravity: GRAVITY, maxFall: MAX_FALL, stepUp: STEP_UP});
  keepInside(game, b);
  upkeepShards(game, b);
  weather(game, b, dt);
  const c = centerOf(b);
  game.addLight(c.x / 16, c.y / 16, LIGHT[b.phase - 1]);
}

/** Command. Walk toward the player and stop a little short; it never leaves the arena. */
function walk(game, b, dt) {
  const p = playerCenter(game), c = centerOf(b), dx = p.x - c.x, s = game.bosses.speed();
  b.dmgMul = TOUCH_MUL;
  b.facing = dx >= 0 ? 1 : -1;
  b.vx = approachValue(b.vx, Math.abs(dx) > STOP_DISTANCE ? Math.sign(dx) * WALK_SPEED[b.phase - 1] * s : 0, WALK_ACCEL * dt);
  b.ai.pose = Math.abs(b.vx) > 1 ? "walk" : "stand";
}

/** Command. Keep the colossus inside the arena's side walls. */
function keepInside(game, b) {
  const a = game.bosses.arena();
  b.x = Math.max(a.x - a.rx, Math.min(a.x + a.rx - b.w, b.x));
}

/**
 * Command. The blizzard: storm (view) and wind (push) rise toward the phase's value. The wind flips direction every GUST_SECONDS; a flurry in the new
 * direction shows GUST_WARN seconds before the flip.
 */
function weather(game, b, dt) {
  const fx = game.bosses.fx, ai = b.ai, p = b.phase - 1;
  fx.storm += (STORM[p] - fx.storm) * Math.min(1, dt * 0.8);
  if (WIND[p] === 0) { fx.wind = 0; return; }
  if (b.age >= ai.nextGust) { ai.gust = -ai.gust; ai.nextGust = b.age + GUST_SECONDS; sfx(game, "rime_wind", playerCenter(game)); }
  const flurry = b.age >= ai.nextGust - GUST_WARN, dir = flurry ? -ai.gust : ai.gust;  // the flurry blows the NEW way first, lightly
  ai.wind += ((flurry ? 0.25 : 1) * dir * WIND[p] - ai.wind) * Math.min(1, dt * 3);
  fx.wind = ai.wind;
  const pc = playerCenter(game);
  if (game.rng.next() < 0.5) game.particles.emit({x: pc.x - Math.sign(ai.wind) * 220, y: pc.y + (game.rng.next() - 0.5) * 260, vx: ai.wind * WIND_PARTICLE_SPEED, vy: 30, life: 0.9, size: 2, color: "#ffffff", add: true});
}

// ---------------------------------------------------------------- orbiting shards

/** Command. Phase 2: ice shards circle the giant. */
function spawnShards(game, b) {
  const c = centerOf(b), dmg = game.bosses.dmg("light", 0.8);
  b.shards = Array.from({length: SHARDS.count}, (_, i) => spawnProjectile(game, "ice_orbit", c.x, c.y, 0, 0, {owner: "enemy", dmg, kb: 1.2, ownerEntity: b, life: 1e6, source: b.name, data: {r: SHARDS.radius, w: SHARDS.speed, a: (i / SHARDS.count) * TAU}}));
}

/** Command. A shard can hurt again every SHARDS.rehit seconds (the engine lets a projectile hit a target only once). */
function upkeepShards(game, b) {
  b.shards = b.shards.filter(s => !s.dead);
  b.ai.shardClock += b.dt ?? 0;
  if (b.ai.shardClock >= SHARDS.rehit) { b.ai.shardClock = 0; for (const s of b.shards) s.hits.clear(); }
}

// ---------------------------------------------------------------- attack choice

const ATTACKS = [
  [[3, icicleDrops], [3, frostStomp]],
  [[2.5, icicleDrops], [2.5, frostStomp], [2, shardVolley]],
  [[2, icicleDrops], [2.5, frostStomp], [2.5, iceWalls], [2.5, coldRing]],
];

/** Command (returns a generator). A weighted pick that avoids repeating, followed by a rest (it keeps walking during the rest). */
function nextAttack(b, game) {
  const pick = pickWeighted(game.rng, ATTACKS[b.phase - 1], b.ai.last);
  b.ai.last = pick;
  return (function* () { yield* pick(b, game); yield* rest(b, REST[b.phase - 1]); })();
}

// ---------------------------------------------------------------- attacks

/** Command (generator). Round shadows on the floor around the player; icicles fall on them. */
function* icicleDrops(b, game) {
  const n = ICICLES.count[b.phase - 1], p = playerCenter(game), zones = game.bosses.zones;
  b.hover = true;
  sfx(game, "rime_icicle", b);
  for (let i = 0; i < n; i++) {
    const x = p.x + (i - (n - 1) / 2) * ICICLES.spacing + (game.rng.next() - 0.5) * 30, floorY = floorUnder(game, x);
    zones.add({shape: {type: "circle", x, y: floorY - 4, r: ICICLES.radius}, warn: ICICLES.warn + i * ICICLES.stagger, hold: ICICLES.fall, color: COLORS.ice, source: "Icicle",
      onStart: () => dropFrom(game, b, "icicle", x, floorY, ICICLES.height, {dmg: game.bosses.dmg("medium"), vy: ICICLES.height / ICICLES.fall, life: 2})});
  }
  yield ICICLES.warn + n * ICICLES.stagger + ICICLES.fall;
}

/** Command (generator). The stomp: a ring under the foot, the foot rises, the stomp, a wave each way, the chest window opens. */
function* frostStomp(b, game) {
  b.hover = false;
  const c = centerOf(b), foot = {x: c.x, y: b.y + b.h};
  b.ai.pose = "stomp";
  game.bosses.zones.add({shape: {type: "circle", x: c.x, y: foot.y - 4, r: STOMP.radius}, warn: STOMP.warn, hold: 0.25, dmg: game.bosses.dmg("heavy"), kb: 2.5, color: COLORS.white, source: "Frost stomp",
    track: z => { const cc = centerOf(b); z.shape.x = cc.x; z.shape.y = b.y + b.h - 4; }});
  sfx(game, "rime_stomp", b);
  yield STOMP.warn;
  shake(game, 8, 0.35);
  const y = b.y + b.h;
  puff(game, c.x, y, 26, ["#d8f8ff", "#ffffff"], 190, {grav: 300, size: 3});
  for (const dir of [-1, 1]) groundWave(game, b, "shockwave", centerOf(b).x + dir * (b.w / 2 + 10), y - 8, dir, STOMP.wave * game.bosses.speed(), {dmg: game.bosses.dmg("medium"), life: 2.6});
  b.heartOpen = HEART_OPEN;
  b.ai.pose = "stand";
  yield STOMP.recover;
}

/** Command (generator). Phase 2: a cone toward the player, then a fan of frost bolts. */
function* shardVolley(b, game) {
  b.hover = false;
  const o = {...VOLLEY, color: COLORS.ice, dmg: game.bosses.dmg("light", 1.1), life: 3, source: "Frost volley", dt: () => b.dt};
  yield* coneFan(game, b, o);
  yield 0.2;
  yield* coneFan(game, b, {...o, warn: 0.6});
}

/** Command (generator). Phase 3: a row of ice walls toward the player. All show at once; they rise one after the other from the giant outward. */
function* iceWalls(b, game) {
  b.hover = false;
  const c = centerOf(b), dir = playerCenter(game).x >= c.x ? 1 : -1, zones = game.bosses.zones;
  sfx(game, "rime_wall", b);
  b.ai.pose = "stomp";
  for (let i = 0; i < WALLS.count; i++) {
    const x = c.x + dir * (WALLS.first + i * WALLS.spacing), floorY = floorUnder(game, x);
    zones.add({shape: {type: "rect", x: x - WALLS.width / 2, y: floorY - WALLS.height, w: WALLS.width, h: WALLS.height}, warn: WALLS.warn + i * WALLS.stagger, hold: WALLS.hold, dmg: game.bosses.dmg("heavy"), kb: 2.5, color: COLORS.ice, source: "Ice wall",
      onStart: z => { b.ai.walls.push({x, y: floorY, until: b.age + WALLS.hold}); shake(game, 3, 0.15); puff(game, x, floorY, 10, ["#d8f8ff", "#ffffff"], 120, {grav: 200}); }});
  }
  yield WALLS.warn + WALLS.count * WALLS.stagger + WALLS.hold;
  b.ai.pose = "stand";
  b.heartOpen = HEART_OPEN;
}

/** Command (generator). Phase 3: a ring shows around the chest; rings of frost fly out with a gap that points at the player. */
function* coldRing(b, game) {
  b.hover = false;
  const c0 = centerOf(b);
  sfx(game, "rime_ring", b);
  game.bosses.zones.add({shape: {type: "circle", x: c0.x, y: c0.y, r: COLD.radius}, warn: COLD.warn, hold: 0.15, color: COLORS.white, source: "Cold ring", track: z => { const c = centerOf(b); z.shape.x = c.x; z.shape.y = c.y; }});
  yield COLD.warn;
  for (let i = 0; i < COLD.rings; i++) {
    const c = centerOf(b), toPlayer = Math.atan2(playerCenter(game).y - c.y, playerCenter(game).x - c.x);
    ring(game, b, "frost_bolt", c.x, c.y, COLD.count, COLD.speed * (1 + 0.2 * i), {dmg: game.bosses.dmg("light", 1.2), life: 4}, 0, {angle: toPlayer, width: COLD.gap});
    shockRing(game, c.x, c.y, 70, ["#d8f8ff", "#ffffff"], 22);
    shake(game, 3, 0.2);
    yield 0.6;
  }
}

// ---------------------------------------------------------------- drawing

/** Command. Draw the colossus (closed or open chest, walking frames) and any ice walls that are standing. */
function draw(batch, game, b, time) {
  const c = centerOf(b), alpha = b.alpha ?? 1, flash = b.flash > 0 ? 0.85 : 0, foot = b.y + b.h;
  const frame = b.ai.pose === "walk" ? Math.floor(time * FRAME_HZ) % 2 : 0, open = b.heartOpen > 0 ? "open" : "closed";
  batch.glow(c.x, c.y, 90, [...LIGHT[b.phase - 1].map(v => v * 2), 0.35 * alpha]);
  batch.draw(`boss_rimeheart_${b.phase}_${open}_${frame}`, c.x, foot, {w: SPRITE.w, h: SPRITE.h, ox: SPRITE.w / 2, oy: SPRITE.h, flip: b.facing < 0, flash, color: [1, 1, 1, alpha]});
  if (b.heartOpen > 0) batch.glow(c.x, c.y - 6, 34, [0.8, 1, 1, 0.5 + 0.3 * Math.sin(time * 12)]);
  b.ai.walls = b.ai.walls.filter(w => w.until > b.age);
  for (const w of b.ai.walls) batch.draw("boss_rimeheart_wall", w.x, w.y, {w: WALL_SPRITE.w, h: WALL_SPRITE.h, ox: WALL_SPRITE.w / 2, oy: WALL_SPRITE.h});
  game.bosses.drawFx(batch, time);
}
