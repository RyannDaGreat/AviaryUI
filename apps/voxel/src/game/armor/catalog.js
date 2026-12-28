/**
 * Armour: four worn slots (head, chest, legs, feet), armour points that take a share off every hit, wear that breaks a piece in the end,
 * tiers from hide to crystal, and special pieces with an effect (light, breath, heat, falls, swimming).
 *
 * Armour points are the genre's usual sum: each point takes POINT_SHARE of a hit, up to MAX_BLOCKED. The pieces of items.js (hide, copper,
 * iron and slag caps, vests and boots, the hats, the military kit) get their points and wear here; the legs, the crystal tier and the special
 * pieces are new items, registered at the end of items.js so saved item ids never move.
 *
 * Pure data and pure functions, so the tests run in node.
 */

import {MOVE_EFFECT_KEYS, NO_MOVE_EFFECTS, moveEffectLine} from "../gaps/movegear/rules.js";
import {SET_SIZE} from "../weapons/setbonus.js";

/** Every field of a worn piece that is an effect: the strongest piece of each counts (the movement gear adds its own, gaps/movegear/). */
const EFFECT_KEYS = ["glow", "breath", "heat", "warm", "fall", "swim", "shield", ...MOVE_EFFECT_KEYS];

/** Worn slots in the order the Pack shows them. */
export const ARMOR_SLOTS = ["head", "chest", "legs", "feet"];
/** Slot order in a save: the first three are the order of older saves (legs came later, so it is last and missing from old saves). */
export const ARMOR_SAVE_ORDER = ["head", "chest", "feet", "legs"];
/** Share of a hit each armour point takes away. */
export const POINT_SHARE = 0.04;
/** Most of a hit armour can take away: a hit always does some harm, so nothing worn makes the player unkillable. */
export const MAX_BLOCKED = 0.8;
/** Wear: one point of wear per this much damage taken (before armour), at least one per hit. */
const DAMAGE_PER_WEAR = 4;

/**
 * Tiers of the four-piece sets: key (item key prefix), the name of each piece, points per slot, wear per piece (hits of four damage before
 * it breaks), colours (icon and model), the material, station, extra ingredient and costs of its recipes, and a glow (light level) each worn piece gives.
 */
export const ARMOR_TIERS = [
  {key: "hide", names: ["Hide Cap", "Hide Vest", "Hide Leggings", "Hide Boots"], points: [1, 2, 2, 1], wear: 70, c1: "#a8794c", mat: "hide", station: "bench"},
  {key: "copper", names: ["Copper Cap", "Copper Vest", "Copper Greaves", "Copper Boots"], points: [2, 3, 2, 1], wear: 120, c1: "#e29a62", mat: "copper_ingot", station: "bench"},
  {key: "iron", names: ["Iron Cap", "Iron Vest", "Iron Greaves", "Iron Boots"], points: [2, 5, 4, 2], wear: 220, c1: "#d4d8dc", mat: "iron_ingot", station: "bench"},
  {key: "slag", names: ["Slag Cap", "Slag Vest", "Slag Greaves", "Slag Boots"], points: [3, 6, 5, 3], wear: 380, c1: "#ff6a2a", mat: "slag_steel", station: "forge"},
  {key: "crystal", names: ["Crystal Helm", "Crystal Plate", "Crystal Greaves", "Crystal Boots"], points: [3, 7, 6, 3], wear: 520, c1: "#7fe0f5", c2: "#e9fbff", mat: "frostgem", station: "forge", glow: 4, extra: ["iron_ingot", 2],
    cost: {head: 3, chest: 5, legs: 4, feet: 2}}, // frostgems are rarer than ingots, so a crystal piece takes fewer
];
/** Item key suffix of each slot's piece in a tier set (the first three are the keys items.js has always used). */
const SLOT_SUFFIX = {head: "cap", chest: "vest", legs: "legs", feet: "boots"};
/** Material count of each slot's recipe (a chest piece takes the most); a tier's `cost` replaces it. */
const SLOT_COST = {head: 5, chest: 8, legs: 7, feet: 4};
/** Icon kind of each slot (icons.js painters; `legs` is armor/icons.js). */
const SLOT_ICON = {head: "helmet", chest: "vest", legs: "legs", feet: "boots"};

/**
 * Special pieces: one effect each. glow: light level worn; breath: breath lasts this many times longer; heat: share taken off fire, lava
 * and blast damage; fall: share of fall damage soaked up; swim: extra share of swimming speed.
 */
export const SPECIAL_ARMOR = [
  {key: "glow_visor", name: "Glow Visor", slot: "head", points: 2, wear: 160, glow: 13, c1: "#b86a3a", c2: "#9ff5e0",
    desc: "A copper visor with a glow-dust lamp. Lights the way while worn.", recipe: [[["copper_ingot", 3], ["glow_dust", 4], ["lens", 1]], "bench"]},
  {key: "diving_helm", name: "Diving Helm", slot: "head", points: 2, wear: 200, breath: 4, c1: "#c8963a", c2: "#bfe9ff",
    desc: "Brass bowl with a window. Breath lasts four times longer under water.", recipe: [[["copper_ingot", 6], ["glass", 2]], "bench"]},
  {key: "ember_coat", name: "Ember Coat", slot: "chest", points: 4, wear: 300, heat: 0.5, c1: "#5a3a34", c2: "#ff8a3a",
    desc: "Slag-plated leather. Halves burns from fire, lava and blasts.", recipe: [[["slag_steel", 3], ["hide", 4]], "forge"]},
  {key: "spring_boots", name: "Spring Boots", slot: "feet", points: 1, wear: 180, fall: 0.75, c1: "#6a7a8a", c2: "#7ad8a0",
    desc: "Jelly soles on iron coils. Soak up most of a fall.", recipe: [[["iron_ingot", 2], ["jelly", 4]], "bench"]},
  {key: "fin_boots", name: "Fin Boots", slot: "feet", points: 1, wear: 160, swim: 0.6, c1: "#3a8aa0", c2: "#7fe0f5",
    desc: "Leather boots with webbed fins. Swim much faster.", recipe: [[["hide", 3], ["jelly", 2], ["fiber", 2]], "bench"]},
];

/** Points and wear of the worn items that are not part of a tier set (hats, crowns, the military kit, the glider). */
const OTHER_ARMOR = {
  gnome_hat: {points: 1, wear: 60}, lamp_cap: {points: 2, wear: 160}, regent_crown: {points: 4, wear: 400}, sporecap_hat: {points: 3, wear: 260},
  ballistic_vest: {points: 7, wear: 320}, army_helmet: {points: 3, wear: 300}, combat_boots: {points: 2, wear: 300}, leaf_glider: {points: 0, wear: 0},
};

/**
 * Pure function. The item keys of a tier's set, head to feet.
 * @example tierSet("iron") // ["iron_cap", "iron_vest", "iron_legs", "iron_boots"]
 */
export const tierSet = tier => ARMOR_SLOTS.map(slot => `${tier}_${SLOT_SUFFIX[slot]}`);

/**
 * Pure function. Share of a hit taken away by armour points.
 * @example blockedShare(0) // 0
 * @example blockedShare(13) // 0.52
 * @example blockedShare(30) // 0.8 (MAX_BLOCKED)
 */
export const blockedShare = points => Math.min(MAX_BLOCKED, points * POINT_SHARE);

/**
 * Pure function. Damage left after armour: at least 1 for any hit, rounded to whole points like every other hit.
 * @example damageAfterArmor(10, 0) // 10
 * @example damageAfterArmor(10, 13) // 5
 * @example damageAfterArmor(2, 20) // 1
 */
export const damageAfterArmor = (amount, points) => Math.max(1, Math.round(amount * (1 - blockedShare(points))));

/**
 * Pure function. Wear one hit puts on each worn piece.
 * @example wearOfHit(3) // 1
 * @example wearOfHit(14) // 4
 */
export const wearOfHit = amount => Math.max(1, Math.round(amount / DAMAGE_PER_WEAR));

/**
 * Pure function. Everything worn pieces do together: points add up, effects take the strongest piece.
 *
 * @param {Array<object|null>} defs - item definitions of the worn pieces (null for an empty slot)
 * @returns {{points: number, glow: number, breath: number, heat: number, fall: number, swim: number, sets?: Array<{key: string, line: string}>}} `sets` is there only when a full set is worn: each with its bonus line
 *
 * @example wornEffects([{defense: 2, glow: 13}, {defense: 5}, null, {defense: 1, fall: 0.75}])
 *   // {points: 8, glow: 13, breath: 1, heat: 0, fall: 0.75, swim: 0, speed: 0, jump: 0, waterwalk: 0, skate: 0, claw: 0, rocket: 0}
 */
export function wornEffects(defs) {
  const out = {points: 0, glow: 0, breath: 1, heat: 0, warm: 0, fall: 0, swim: 0, shield: 0, ...NO_MOVE_EFFECTS};
  const pieces = {}; // set key -> {n worn, bonus}
  for (const d of defs) {
    if (!d) continue;
    out.points += d.defense ?? 0;
    for (const k of EFFECT_KEYS) if (d[k] !== undefined) out[k] = Math.max(out[k], d[k]);
    if (d.set) (pieces[d.set] ??= {n: 0, bonus: d.setBonus}).n++;
  }
  for (const [key, {n, bonus}] of Object.entries(pieces)) {
    if (n < SET_SIZE) continue; // a full set gives its bonus (weapons/setbonus.js)
    out.points += bonus.points ?? 0;
    for (const k of EFFECT_KEYS) if (bonus[k] !== undefined) out[k] = Math.max(out[k], bonus[k]);
    (out.sets ??= []).push({key, line: bonus.line});
  }
  return out;
}

/**
 * Pure function. One plain line of what a worn piece's effect does, or "" for none (tooltips and the Pack).
 * @example effectLine({fall: 0.75}) // "Soaks up 75% of fall damage."
 * @example effectLine({defense: 3}) // ""
 */
function ownEffectLine(d) {
  const move = moveEffectLine(d); if (move) return move; // movement gear (gaps/movegear/rules.js)
  if (d.breath) return `Breath lasts ${d.breath} times longer.`;
  if (d.heat) return `Takes ${Math.round(d.heat * 100)}% off fire, lava and blasts.`;
  if (d.warm) return `Keeps out ${Math.round(d.warm * 100)}% of the cold of the ice caves.`;
  if (d.fall) return `Soaks up ${Math.round(d.fall * 100)}% of fall damage.`;
  if (d.swim) return `Swims ${Math.round(d.swim * 100)}% faster.`;
  if (d.shield) return `Keeps ${Math.round(d.shield * 100)}% of the Moon's radiation off.`;
  if (d.glow) return `Gives light (level ${d.glow}).`;
  return "";
}

/**
 * Pure function. The line of a piece's effect plus what its full set gives (weapons/setbonus.js), or "" for neither.
 * @example effectLine({fall: 0.75}) // "Soaks up 75% of fall damage."
 * @example effectLine({set: "recon", setBonus: {line: "You run 35% faster."}}) // "Full recon set: You run 35% faster."
 */
export const effectLine = d => [ownEffectLine(d), d.setBonus ? `Full ${d.set} set: ${d.setBonus.line}` : ""].filter(Boolean).join(" ");

/**
 * Pure function. The lines that tell what a whole worn set does (the Pack's armour readout): its share off hits, then each effect.
 *
 * @param {{points: number, glow: number, breath: number, heat: number, fall: number, swim: number}} worn - from wornEffects
 * @returns {string[]}
 *
 * @example wornLines({points: 8, glow: 13, breath: 1, heat: 0, fall: 0.75, swim: 0})
 *   // ["Armour 8: takes 32% off hits.", "Gives light (level 13).", "Soaks up 75% of fall damage."]
 */
export function wornLines(worn) {
  const effects = EFFECT_KEYS.filter(k => worn[k] > (k === "breath" ? 1 : 0)).map(k => effectLine({[k]: worn[k]}));
  const sets = (worn.sets ?? []).map(s => `Full ${s.key} set: ${s.line}`);
  return [`Armour ${worn.points}: takes ${Math.round(blockedShare(worn.points) * 100)}% off hits.`, ...effects, ...sets];
}

/**
 * Command. Gives every worn item its points and wear (one piece per slot: stack 1), and registers the leg pieces, the crystal tier and the
 * special pieces with their recipes. Call once, at the end of items.js.
 *
 * @param {object[]} items - items.js item definitions by id (existing worn items are updated in place)
 * @param {Record<string, number>} ITEM - key to id
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 */
export function registerArmor(items, ITEM, item, R) {
  for (const t of ARMOR_TIERS) ARMOR_SLOTS.forEach((slot, i) => {
    const key = `${t.key}_${SLOT_SUFFIX[slot]}`, wear = t.wear;
    const fields = {slot, defense: t.points[i], dur: wear, stack: 1, ...(t.glow ? {glow: t.glow} : {}), icon: {kind: SLOT_ICON[slot], c1: t.c1, ...(t.c2 ? {c2: t.c2} : {})}};
    if (ITEM[key] !== undefined) Object.assign(items[ITEM[key]], fields, {name: t.names[i]});
    else item(key, t.names[i], "armor", fields);
    // items.js already has the cap, vest and boots recipes of the first four tiers; the legs and the whole crystal tier are new
    if (t.key === "crystal" || slot === "legs") R(key, 1, [[t.mat, (t.cost ?? SLOT_COST)[slot]], ...(t.extra ? [t.extra] : [])], t.station);
  });
  for (const [key, o] of Object.entries(OTHER_ARMOR)) if (ITEM[key] !== undefined) Object.assign(items[ITEM[key]], {defense: o.points, stack: 1, ...(o.wear ? {dur: o.wear} : {})});
  for (const s of SPECIAL_ARMOR) {
    item(s.key, s.name, "armor", {slot: s.slot, defense: s.points, dur: s.wear, stack: 1, desc: s.desc, icon: {kind: SLOT_ICON[s.slot], c1: s.c1, c2: s.c2},
      ...Object.fromEntries(EFFECT_KEYS.filter(k => s[k] !== undefined).map(k => [k, s[k]]))});
    R(s.key, 1, s.recipe[0], s.recipe[1]);
  }
}
