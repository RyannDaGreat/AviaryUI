/**
 * Creature glue: builds creature and minion entities from data/creatures.js, steps them every fixed step (AI, debuffs, contact damage, sprite frame)
 * and removes the dead. The entity shape is in core/ENTITIES.md; the archetypes are in core/ai.js.
 *
 *   spawnCreature(game, key, x, y, opt)                  -> entity pushed to game.enemies (x, y = centre-bottom px); a minion key is routed to spawnMinion
 *   updateCreatures(game, dt)                            -> steps game.enemies and game.minions, removes the dead
 *   spawnMinion(game, key, x, y, dmg, slots, duration)   -> entity pushed to game.minions, or null when the summon slots are full
 *
 * Extra fields on a creature entity: def (its data row), pose, animT, dmgMul (contact damage multiplier this step, 0 during a telegraph), warn / warnMax (telegraph
 * pulse), jitter (px of shake), sx / sy (sprite squash), rot (radians, crawlers), alpha, scale, stun (seconds), speedMul (debuffs), struck (seconds since it hurt the player).
 * Events: `kill {entity}` for every creature that dies (also counts game.stats.kills).
 */
import {creatureDef, tierScale} from "../data/creatures.js";
import {BUFFS} from "../data/buffs.js";
import {ARCHETYPES, physicsOf} from "./ai.js";
import {airStep, groundStep, approach} from "./ai/common.js";
import {hurtCreature} from "./combat.js";
import {boxesOverlap} from "./physics.js";
import {TILE} from "../consts.js";

const MAX_LIGHT_DISTANCE_TILES = 40;  // creatures further than this from the player add no light (it would be off screen)
const DEBUFF_TICK = 1;  // seconds between damage-over-time hits
const MIN_SPEED_MUL = 0.1;  // slowed creatures never stop completely from slows alone (a stun does that)
const STRIKE_BACKOFF = 0.9;  // seconds a creature that hurt the player keeps `struck` set (fliers back off)
const NPC_IFRAMES = 0.6;  // seconds an NPC cannot be hurt again after a hit
const MINION_IFRAMES = 0.5;
const MINION_DAMAGE_TAKEN = 0.5;  // fraction of a creature's contact damage a minion takes
const STUN_DRAG = 600;  // px/s^2 a stunned ground creature loses speed
const AIR_DRAG = 3;  // per second, for stunned flying creatures
const HURT_FLASH = 0.8;  // how white a hurt creature is drawn
const WARN_FLASH = 0.55;  // peak whiteness of a telegraph pulse
const WARN_PULSE_RATE = 24;  // rad/s of the pulse
const JITTER_RATE = 90;  // rad/s of the wind-up shake
const FIRE_TICK_COLORS = ["#ff9a3a", "#ffd070"];
const BURN_PARTICLE_RATE = 0.3;  // chance per step that a burning creature drops a spark
const POOF_COLORS = ["#ffffff", "#c0e0ff"];
const POSE_FPS = {idle: 3, walk: 8, crawl: 6, fly: 10, swim: 8, rush: 10, dive: 10, jump: 6, crouch: 6, windup: 6, fire: 6, dazed: 6, disguise: 1, reveal: 1};
const DEFAULT_FPS = 6;
const POSE_FALLBACK = ["idle", "walk", "fly", "crawl", "swim"];  // used when a creature has no frames for the pose the AI asked for

/** Pure function. The sprite frame key for a pose at an animation time: picks the pose's frames (or the first fallback pose it has) and cycles them. @example frameKey({a: ["x0", "x1"]}, "a", 0.5, {a: 2}) // "x0" */
export function frameKey(frames, pose, t, fps = POSE_FPS) {
  const list = frames[pose] ?? frames[POSE_FALLBACK.find(p => frames[p])];
  return list[Math.floor(t * (fps[pose] ?? DEFAULT_FPS)) % list.length];
}

/**
 * Command. Create a creature, put it in `game.enemies` and return it.
 *
 * @param {object} game
 * @param {string} key creature key in data/creatures.js
 * @param {number} x centre px
 * @param {number} y bottom px (the feet)
 * @param {{scale?: number, hp?: number, damage?: number, generation?: number, facing?: number, persistent?: boolean, tier?: number}} [opt]
 *   scale: size multiplier; hp, damage: replace the tier-scaled numbers; generation: how many splits deep; persistent: the spawner never despawns it; tier: world tier used for scaling (default game.tier())
 * @returns {object} the entity
 */
export function spawnCreature(game, key, x, y, opt = {}) {
  const def = creatureDef(key);
  if (def.minion) return spawnMinion(game, key, x, y, def.params.dmg, 1, 0, true);
  const e = buildEntity(game, def, x, y, opt);
  game.enemies.push(e);
  return e;
}

/** Command. Build the entity object for a creature (not yet added to a list). */
function buildEntity(game, def, x, y, opt) {
  const scale = opt.scale ?? 1, mul = tierScale(def.tier, opt.tier ?? game.tier());
  const w = Math.max(1, Math.round(def.w * scale)), h = Math.max(1, Math.round(def.h * scale));
  const hp = opt.hp ?? Math.max(1, Math.round(def.hp * mul));
  const e = {
    kind: "creature", id: game.nextId++, key: def.key, name: def.name, def, x: x - w / 2, y: y - h, w, h, vx: 0, vy: 0, facing: opt.facing ?? game.rng.sign(), onGround: false,
    hp, maxHp: hp, defense: def.defense, damage: opt.damage ?? Math.round(def.damage * mul), dead: false, flash: 0, friendly: false, kbResist: def.kbResist, noHealthBar: def.critter,
    boss: false, coins: def.coins ? [Math.round(def.coins[0] * mul), Math.round(def.coins[1] * mul)] : null, bloodColors: def.blood, hitSound: `hit_${def.snd}`, deathSound: `kill_${def.snd}`,
    sprite: def.sprite, spriteW: Math.round(def.size[0] * scale), spriteH: Math.round(def.size[1] * scale), scale, pose: "idle", animT: game.rng.next() * 10, dmgMul: 1,
    alpha: 1, sx: 1, sy: 1, jitter: 0, rot: 0, warn: 0, warnMax: 1, stun: 0, speedMul: 1, struck: 0, debuffs: new Map(), persistent: !!opt.persistent, noDrops: def.critter,
    contactKb: def.kb, contactDebuff: def.contact?.debuff ?? null, ai: {generation: opt.generation ?? 0},
  };
  if (def.snd === "flesh") { e.hitSound = "hit"; e.deathSound = "kill"; }
  attachHooks(e, ARCHETYPES[def.ai]);
  e.draw = (batch, g, time) => drawCreature(e, batch, time);
  ARCHETYPES[def.ai].init(e, game);
  return e;
}

/** Command. Route the optional archetype hooks (onHurt, onDeath, damageTaken) to the entity fields combat.js calls. */
function attachHooks(e, arch) {
  if (arch.onHurt) e.onHurt = (game, dealt, hit) => arch.onHurt(game, e, dealt, hit);
  if (arch.onDeath) e.onDeath = game => arch.onDeath(game, e);
  if (arch.damageTaken) e.damageTaken = (game, hit) => arch.damageTaken(e, hit);
}

/**
 * Command. Create a player minion. Returns null when the summon slots are full (the item code checks first; this is the safety net).
 *
 * @param {object} game
 * @param {string} key minion key in MINIONS
 * @param {number} x centre px
 * @param {number} y bottom px
 * @param {number} dmg damage the minion deals per touch or shot (already scaled by the player's summon bonus)
 * @param {number} [slots=1] summon slots it takes
 * @param {number} [duration=0] seconds it lasts (0 = until it dies or is dismissed)
 * @param {boolean} [ignoreSlots=false] skip the slot check (tests, creative mode)
 */
export function spawnMinion(game, key, x, y, dmg, slots = 1, duration = 0, ignoreSlots = false) {
  const def = creatureDef(key);
  if (!def.minion) throw new Error(`spawnMinion: "${key}" is not a minion`);
  if (!ignoreSlots && !game.creative && game.minionSlotsUsed() + slots > 1 + game.player.stats.minions) return null;
  const e = buildEntity(game, def, x, y, {tier: def.tier});
  Object.assign(e, {kind: "minion", friendly: true, damage: 0, minionDmg: dmg, slots, lifeLeft: duration > 0 ? duration : Infinity, noDrops: true, noHealthBar: true, iframes: 0});
  e.coins = null;
  e.onDeath = g => poof(g, e);
  game.minions.push(e);
  game.emit("sfx", {key: "poof", x: e.x, y: e.y, vol: 0.5});
  return e;
}

/** Command. A puff of light where a minion appeared or vanished. */
function poof(game, e) { game.particles.burst(e.x + e.w / 2, e.y + e.h / 2, 12, {colors: POOF_COLORS, speed: 70, life: 0.4, add: true}); }

/** Command. Step every creature, boss part and minion once, then remove the dead (counting kills). */
export function updateCreatures(game, dt) {
  const near = MAX_LIGHT_DISTANCE_TILES * TILE, p = game.player;
  for (const e of game.enemies) {
    if (e.dead) continue;
    tickDebuffs(game, e, dt);
    if (e.dead) continue;
    if (e.kind === "creature") stepCreature(game, e, dt, near, p);
    else if (e.update) e.update(game, dt);
    contactDamage(game, e);
  }
  for (const m of game.minions) {
    if (m.dead) continue;
    tickDebuffs(game, m, dt);
    stepMinion(game, m, dt, near, p);
  }
  for (const e of game.enemies) if (e.dead && e.kind === "creature" && !e.counted) { e.counted = true; game.stats.kills++; game.emit("kill", {entity: e}); }
  game.enemies = game.enemies.filter(e => !e.dead);
  game.minions = game.minions.filter(e => !e.dead);
}

/** Command. One step of a hostile creature: timers, AI (or stunned physics), light, sprite frame. */
function stepCreature(game, e, dt, near, p) {
  e.flash = Math.max(0, e.flash - dt); e.warn = Math.max(0, e.warn - dt); e.struck = Math.max(0, e.struck - dt);
  if (e.stun > 0) { e.stun -= dt; moveStunned(game, e, dt); }
  else {
    e.dmgMul = 1; e.alpha = 1; e.jitter = 0; e.sx = 1; e.sy = 1;
    ARCHETYPES[e.def.ai].update(e, game, dt);
  }
  finishStep(game, e, dt, near, p);
}

/** Command. One step of a minion: lifetime, AI, light, sprite frame. */
function stepMinion(game, e, dt, near, p) {
  e.flash = Math.max(0, e.flash - dt); e.iframes = Math.max(0, e.iframes - dt);
  e.lifeLeft -= dt;
  if (e.lifeLeft <= 0) { e.dead = true; poof(game, e); return; }
  if (e.stun > 0) { e.stun -= dt; moveStunned(game, e, dt); }
  else ARCHETYPES[e.def.ai].update(e, game, dt);
  finishStep(game, e, dt, near, p);
}

/** Command. Shared end of a step: carried light and the sprite frame for the pose. */
function finishStep(game, e, dt, near, p) {
  if (e.def.light && Math.hypot(e.x - p.x, e.y - p.y) < near) game.addLight((e.x + e.w / 2) / TILE, (e.y + e.h / 2) / TILE, e.def.light);
  e.animT += dt;
  e.sprite = frameKey(e.def.frames, e.pose, e.animT);
}

/** Command. Movement of a knocked-back or stunned creature: its normal physics with friction, no AI. */
function moveStunned(game, e, dt) {
  const mode = physicsOf(e);
  if (mode === "ground") { if (e.onGround) e.vx = approach(e.vx, 0, STUN_DRAG * dt); groundStep(game, e, dt); }
  else if (mode === "air") { const k = Math.max(0, 1 - AIR_DRAG * dt); e.vx *= k; e.vy *= k; airStep(game, e, dt); }
  else { const k = Math.max(0, 1 - AIR_DRAG * dt); e.vx *= k; e.vy *= k; e.x += e.vx * dt; e.y += e.vy * dt; }
}

/** Command. Damage over time and slows from `e.debuffs` (Map key -> {t}) using the tick and effect rules of data/buffs.js. A stun stops the AI. */
function tickDebuffs(game, e, dt) {
  if (!e.debuffs || e.debuffs.size === 0) { if (e.speedMul !== undefined) e.speedMul = 1; return; }
  let mul = 1;
  for (const [key, b] of e.debuffs) {
    if (e.def?.immune?.includes(key)) { e.debuffs.delete(key); continue; }
    b.t -= dt;
    const buff = BUFFS[key];
    if (buff?.tick) {
      b.acc = (b.acc ?? 0) + dt;
      if (b.acc >= DEBUFF_TICK) { b.acc -= DEBUFF_TICK; hurtCreature(game, e, {dmg: buff.tick.dps * DEBUFF_TICK, ignoreDefense: true, source: key}); if (e.dead) return; }
      if (key === "burning" && game.rng.chance(BURN_PARTICLE_RATE)) game.particles.emit({x: e.x + game.rng.next() * e.w, y: e.y + game.rng.next() * e.h, vy: -30, life: 0.4, size: 2, color: game.rng.pick(FIRE_TICK_COLORS), add: true});
    }
    mul += buff?.effects?.moveSpeed ?? 0;
    if (key === "stunned") e.stun = Math.max(e.stun ?? 0, dt * 2);
    if (b.t <= 0) e.debuffs.delete(key);
  }
  e.speedMul = Math.max(MIN_SPEED_MUL, mul);
}

/** Command. A hostile body that touches the player, an NPC or a minion hurts it (once per its invulnerability window). */
function contactDamage(game, e) {
  if (e.friendly || !(e.damage > 0) || e.noContactDamage || e.untouchable) return;
  const mul = e.dmgMul ?? 1;
  if (mul <= 0) return;
  const dmg = e.damage * mul, p = game.player, fromX = e.x + e.w / 2;
  if (!p.dead && boxesOverlap(e, p)) {
    const taken = game.hurtPlayerSource({dmg, fromX, kb: e.contactKb ?? 1, source: e.name, debuff: e.contactDebuff ?? undefined, attacker: e});
    if (taken > 0) e.struck = STRIKE_BACKOFF;
  }
  for (const n of game.npcs) {
    if (n.dead || n.iframes > 0 || !boxesOverlap(e, n)) continue;
    n.iframes = NPC_IFRAMES;
    hurtCreature(game, n, {dmg, kb: e.contactKb ?? 1, fromX, source: e.name});
  }
  for (const m of game.minions) {
    if (m.dead || m.iframes > 0 || !boxesOverlap(e, m)) continue;
    m.iframes = MINION_IFRAMES;
    hurtCreature(game, m, {dmg: dmg * MINION_DAMAGE_TAKEN, kb: e.contactKb ?? 1, fromX, source: e.name});
  }
}

/** Query. How white a telegraphing creature is drawn right now (0 when it is not telegraphing). */
function warnPulse(e) { return e.warn > 0 ? WARN_FLASH * (0.5 + 0.5 * Math.sin(e.warn * WARN_PULSE_RATE)) : 0; }

/** Command. Draw a creature or minion: the current sprite frame at the bottom centre (or turned, for crawlers), mirrored by facing, squashed, shaken, faded and flashed. */
export function drawCreature(e, batch, time) {
  if (e.dead) return;
  const flash = Math.max(e.flash > 0 ? HURT_FLASH : 0, warnPulse(e));
  const shake = e.jitter ? Math.sin(time * JITTER_RATE) * e.jitter : 0, color = e.alpha < 1 ? [1, 1, 1, e.alpha] : undefined;
  const o = {w: e.spriteW, h: e.spriteH, flip: e.facing < 0, flash, color, sx: e.sx, sy: e.sy};
  const cx = e.x + e.w / 2 + shake;
  if (e.rot) batch.draw(e.sprite, cx, e.y + e.h / 2, {...o, ox: e.spriteW / 2, oy: e.spriteH / 2, rot: e.rot});
  else batch.draw(e.sprite, cx, e.y + e.h, {...o, ox: e.spriteW / 2, oy: e.spriteH});
}
