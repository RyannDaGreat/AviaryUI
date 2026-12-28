/**
 * Damage rules for everything that can be hurt: enemies, bosses, NPCs and the player. DOM-free.
 * Formula: dealt = max(1, round(raw * variance) - defense / 2); a crit doubles the raw damage. Enemies flash when hit, knock back, and may drop loot.
 */
import {DROPS} from "../data/drops.js";
import {DT} from "../consts.js";

export const DAMAGE_VARIANCE = 0.1;  // +-10% on every hit
export const PLAYER_IFRAMES = 0.9;  // seconds of invulnerability after the player is hurt
export const ENEMY_FLASH = 0.12;  // seconds a hurt creature flashes white
export const KNOCKBACK_SPEED = 220;  // px/s of horizontal speed per unit of knockback
export const KNOCKBACK_LIFT = 0.45;  // fraction of that speed applied upward
const CRIT_MULTIPLIER = 2;
const COIN_SCATTER = 60;  // px/s of random speed given to dropped items

/**
 * Pure function. Final damage after defense.
 *
 * @param {number} raw
 * @param {number} defense
 * @returns {number}
 *
 * @example mitigate(20, 6) // 17
 * @example mitigate(2, 50) // 1
 */
export const mitigate = (raw, defense) => Math.max(1, Math.round(raw - defense / 2));

/**
 * Near-pure function (advances rng). Apply +-DAMAGE_VARIANCE to a damage number.
 *
 * @example varyDamage(100, rng(1)) // between 90 and 110
 */
export function varyDamage(raw, rng) { return Math.max(1, Math.round(raw * (1 + (rng.next() * 2 - 1) * DAMAGE_VARIANCE))); }

/**
 * Command. Hurt a creature (enemy, boss part, NPC). Applies defense, crit, knockback, flash, damage number and death.
 *
 * @param {object} game
 * @param {object} target an entity with hp, defense, kbResist, dead
 * @param {{dmg: number, kb?: number, crit?: boolean, fromX?: number, ignoreDefense?: boolean, debuff?: object, source?: string, lifeSteal?: number}} hit
 * @returns {number} damage dealt (0 if ignored)
 */
export function hurtCreature(game, target, hit) {
  if (target.dead || target.invulnerable || target.hp <= 0) return 0;
  if (target.armored && target.armored(game)) { game.emit("text", {x: target.x + target.w / 2, y: target.y, text: "Armored", color: "#aab2c0", size: 1}); game.emit("sfx", {key: "clang", x: target.x, y: target.y}); return 0; }
  let raw = varyDamage(hit.dmg, game.rng) * (hit.crit ? CRIT_MULTIPLIER : 1);
  const defense = hit.ignoreDefense ? 0 : (target.defense ?? 0);
  let dealt = mitigate(raw, defense);
  if (target.damageTaken) dealt = Math.max(1, Math.round(dealt * target.damageTaken(game, hit)));
  target.hp -= dealt;
  target.flash = ENEMY_FLASH;
  target.lastHitBy = hit.source ?? "player";
  const kb = (hit.kb ?? 0) * (1 - (target.kbResist ?? 0));
  if (kb > 0 && !target.noKnockback) {
    const dir = Math.sign(target.x + target.w / 2 - (hit.fromX ?? target.x)) || 1;
    target.vx = dir * kb * KNOCKBACK_SPEED;
    target.vy = Math.min(target.vy, -kb * KNOCKBACK_SPEED * KNOCKBACK_LIFT);
    target.stun = Math.max(target.stun ?? 0, 0.12);
  }
  game.emit("text", {x: target.x + target.w / 2, y: target.y - 2, text: String(dealt), color: hit.crit ? "#ffd84a" : "#ffffff", size: hit.crit ? 1.4 : 1});
  game.emit("sfx", {key: target.hitSound ?? "hit", x: target.x, y: target.y});
  game.particles.burst(target.x + target.w / 2, target.y + target.h / 2, 5, {colors: target.bloodColors ?? ["#c84a52", "#8a2a30"], speed: 70, grav: 300, life: 0.45});
  if (hit.debuff && game.rng.chance(hit.debuff.chance ?? 1)) game.applyDebuff?.(target, hit.debuff.key, hit.debuff.duration);
  if (hit.lifeSteal && game.player) game.healPlayer(Math.max(1, Math.round(dealt * hit.lifeSteal)));
  target.onHurt?.(game, dealt, hit);
  if (target.hp <= 0) killCreature(game, target);
  return dealt;
}

/** Command. Remove a creature, scatter its drops and coins, and tell the game. Bosses and parts use their own `onDeath`. */
export function killCreature(game, e) {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  game.emit("sfx", {key: e.deathSound ?? "kill", x: e.x, y: e.y});
  game.particles.burst(e.x + e.w / 2, e.y + e.h / 2, 18, {colors: e.bloodColors ?? ["#c84a52", "#8a2a30", "#ffffff"], speed: 130, grav: 400, life: 0.7, size: 2});
  if (e.onDeath) e.onDeath(game, e);
  if (e.noDrops) return;
  const table = DROPS[e.key];
  if (!table) return;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const entries = Array.isArray(table) ? table : [...(table.guaranteed ?? []).map(d => ({...d, chance: 1})), ...(table.rolls ?? [])];
  for (const d of entries) {
    if (!game.rng.chance(d.chance ?? 1)) continue;
    const n = Array.isArray(d.n) ? game.rng.int(d.n[0], d.n[1]) : d.n ?? 1;
    game.dropItem(d.item, n, cx, cy, (game.rng.next() - 0.5) * COIN_SCATTER, -COIN_SCATTER);
  }
  if (!Array.isArray(table) && table.bag) game.dropItem(table.bag, 1, cx, cy, 0, -COIN_SCATTER);
  const coins = table.coins ?? e.coins;
  if (coins) game.addCoins(game.rng.int(coins[0], coins[1]), cx, cy);
}

/**
 * Command. Hurt the player. Respects iframes, defense, dodge and the shield buff; reflects thorns; applies knockback; kills.
 *
 * @param {object} game
 * @param {{dmg: number, fromX?: number, kb?: number, ignoreDefense?: boolean, source?: string, debuff?: {key: string, chance?: number, duration: number}, attacker?: object}} hit
 * @returns {number} damage taken (0 if avoided)
 */
export function hurtPlayer(game, hit) {
  const p = game.player;
  if (p.dead || p.iframes > 0 || p.invulnerable) return 0;
  const s = p.stats;
  if (s.dodge > 0 && game.rng.chance(s.dodge)) { game.emit("text", {x: p.x + p.w / 2, y: p.y - 6, text: "Dodge", color: "#9ad8ff", size: 1}); p.iframes = 0.4; return 0; }
  const dealt = mitigate(varyDamage(hit.dmg, game.rng), hit.ignoreDefense ? 0 : s.defense);
  p.hp -= dealt;
  p.iframes = PLAYER_IFRAMES;
  p.flash = ENEMY_FLASH;
  const kb = hit.kb ?? 1;
  if (!s.knockbackImmune && kb > 0) {
    p.vx = (Math.sign(p.x + p.w / 2 - (hit.fromX ?? p.x)) || -p.facing) * kb * KNOCKBACK_SPEED * 0.6;
    p.vy = -kb * KNOCKBACK_SPEED * 0.55;
  }
  game.emit("text", {x: p.x + p.w / 2, y: p.y - 4, text: String(dealt), color: "#ff6a5a", size: 1.2});
  game.emit("sfx", {key: "player_hurt", x: p.x, y: p.y});
  game.emit("shake", {amount: Math.min(8, 2 + dealt / 12), time: 0.2});
  game.particles.burst(p.x + p.w / 2, p.y + p.h / 2, 8, {colors: ["#e8f0ff", "#8aa0c8"], speed: 90, grav: 300, life: 0.5});
  if (hit.debuff && game.rng.chance(hit.debuff.chance ?? 1) && !s.immune.includes(hit.debuff.key)) game.applyDebuff(p, hit.debuff.key, hit.debuff.duration);
  if (s.thorns > 0 && hit.attacker && !hit.attacker.dead) hurtCreature(game, hit.attacker, {dmg: Math.max(1, Math.round(dealt * s.thorns)), kb: 0.5, fromX: p.x, source: "thorns"});
  if (p.hp <= 0) game.killPlayer(hit.source ?? "something");
  return dealt;
}

export {DT};
