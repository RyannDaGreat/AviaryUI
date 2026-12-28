/**
 * Player stats from equipment and buffs. Pure: effect maps (see data/SCHEMA.md) are summed; numbers add, booleans OR,
 * `immune` arrays join, `light` takes the brightest per channel.
 */
import {ITEM, ARMOR_SETS} from "../data/items.js";
import {BUFFS} from "../data/buffs.js";

export const BASE_HP = 100;
export const BASE_MANA = 20;
export const HP_PER_HEART = 20;
export const MANA_PER_STAR = 20;
export const MAX_HEARTS = 15;  // 100 + 15 x 20 = 400 health, the design's cap
export const MAX_STARS = 9;  // 20 + 9 x 20 = 200 mana, the design's cap
const NUMERIC_DEFAULTS = {defense: 0, maxHp: 0, maxMana: 0, regenHp: 0, regenMana: 0, moveSpeed: 0, jump: 0, acceleration: 0, rocketTime: 0, wingTime: 0, wingSpeed: 0, lavaTime: 0, swim: 0,
  dmgMelee: 0, dmgRanged: 0, dmgMagic: 0, dmgSummon: 0, dmgAll: 0, crit: 0, atkSpeed: 0, manaCost: 0, kb: 0, thorns: 0, dodge: 0, magnet: 0, mine: 0, build: 0, minions: 0, ammoSave: 0, lifeSteal: 0};

/**
 * Pure function. Merge a list of effect maps into one.
 *
 * @param {object[]} maps effect maps (may contain undefined)
 * @returns {object} merged effects with every numeric key present
 *
 * @example mergeEffects([{defense: 2}, {defense: 3, doubleJump: true}]).defense // 5
 */
export function mergeEffects(maps) {
  const out = {...NUMERIC_DEFAULTS, immune: [], light: [0, 0, 0]};
  for (const m of maps) {
    if (!m) continue;
    for (const [k, v] of Object.entries(m)) {
      if (k === "immune") out.immune.push(...v);
      else if (k === "light") out.light = out.light.map((c, i) => Math.max(c, v[i]));
      else if (typeof v === "number") out[k] = (out[k] ?? 0) + v;
      else out[k] = out[k] || v;
    }
  }
  return out;
}

/**
 * Pure function. The effect maps contributed by worn gear: pieces, the set bonus when all three pieces of one set are worn, and accessories
 * (of accessories sharing a `slotGroup` only the strongest by value counts).
 *
 * @param {(string|null)[]} armor three item keys head, body, legs (or null)
 * @param {(string|null)[]} accessories item keys
 * @returns {object[]}
 */
export function gearEffects(armor, accessories) {
  const maps = [];
  const worn = armor.filter(Boolean).map(k => ITEM[k]);
  for (const piece of worn) { maps.push({defense: piece.defense ?? 0}); if (piece.effects) maps.push(piece.effects); }
  const sets = {};
  for (const piece of worn) if (piece.set) sets[piece.set] = (sets[piece.set] ?? 0) + 1;
  for (const [key, count] of Object.entries(sets)) if (count >= 3 && ARMOR_SETS[key]) maps.push(ARMOR_SETS[key].bonus);
  const groups = new Map();
  for (const key of accessories.filter(Boolean)) {
    const def = ITEM[key];
    if (!def.slotGroup) { maps.push(def.effects); continue; }
    const prev = groups.get(def.slotGroup);
    if (!prev || (def.value ?? 0) > (ITEM[prev].value ?? 0)) groups.set(def.slotGroup, key);
  }
  for (const key of groups.values()) maps.push(ITEM[key].effects);
  return maps;
}

/**
 * Pure function. Derived stats for a player: merged effects, hit points and mana caps.
 *
 * @param {{armor: (string|null)[], accessories: (string|null)[], buffs: Map<string, any>, hearts: number, stars: number}} p
 * @returns {object} effects plus `maxHpTotal` and `maxManaTotal`
 */
export function computeStats(p) {
  const maps = gearEffects(p.armor, p.accessories);
  for (const key of p.buffs.keys()) maps.push(BUFFS[key]?.effects);
  const s = mergeEffects(maps);
  s.maxHpTotal = BASE_HP + p.hearts * HP_PER_HEART + s.maxHp;
  s.maxManaTotal = BASE_MANA + p.stars * MANA_PER_STAR + s.maxMana;
  return s;
}
