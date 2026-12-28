/**
 * Using the selected item: mining and chopping, hammering, placing, melee swings and thrusts, shooting, casting, summoning, consuming. DOM-free.
 * `useSelected` runs every tick while the use button is held. State lives on `player.use`:
 *   {cd: seconds until the next use, swing: {t, dur, angle0, angle1, hits: Set, item} | null, mineX, mineY}.
 */
import {TILES, T, isSolidTile} from "../data/tiles.js";
import {BUFFS} from "../data/buffs.js";
import {ITEM} from "../data/items.js";
import {TILE, DT} from "../consts.js";
import {breakTile, breakWall, placeItem, cycleShape, toggleDoor, useBucket, isChoppable, tileHardness} from "./tiles.js";
import {hurtCreature} from "./combat.js";
import {spawnProjectile} from "./projectiles.js";
import {itemDef} from "./inventory.js";
import {MAX_HEARTS, MAX_STARS} from "./stats.js";

const DEFAULT_REACH = 4.5;  // tiles a tool reaches from the player's centre
const MINE_DECAY = 1.5;  // seconds without hitting a tile before its damage resets
const SWING_ARC = [-1.9, 1.1];  // radians relative to the facing horizontal: blade starts high behind and ends low in front
const SWORD_BASE_REACH = 22;  // px added to the blade length for hit tests
const SPEAR_THRUST_FRACTION = 0.5;  // of the use time the spear is extended
const POTION_SICKNESS = 30;  // seconds before the next healing potion
const BASE_CRIT = 4;  // percent
const PROJECTILE_SPAWN_OFFSET = 14;  // px from the player's centre where shots start
const SPINNER_LIFE = 6;
const TICKS_PER_SECOND = 60;
const HAMMER_WALL_POWER = 0;
const CLASS_OF = {sword: "dmgMelee", spear: "dmgMelee", spinner: "dmgMelee", boomerang: "dmgMelee", bow: "dmgRanged", gun: "dmgRanged", thrown: "dmgRanged", staff: "dmgMagic", tome: "dmgMagic", summon: "dmgSummon", bomb: "dmgRanged"};

/** Query. The item in the selected hotbar slot as {slot, def} or null. */
export function heldItem(p) {
  const slot = p.inv.slots[p.selected];
  return slot ? {slot, def: itemDef(slot.id)} : null;
}

/** Pure function. Damage of an item with the player's class bonuses. @example scaledDamage({dmg: 10, kind: "sword"}, {dmgMelee: 0.2, dmgAll: 0.1}) // 13 */
export function scaledDamage(def, stats) {
  const bonus = stats.dmgAll + (stats[CLASS_OF[def.kind]] ?? 0);
  return Math.max(1, Math.round((def.dmg ?? 0) * (1 + bonus)));
}

/** Pure function. Use time in seconds from an item's speed (ticks) and the player's attack speed bonus. @example useSeconds({speed: 30}, {atkSpeed: 0.5}) // 0.33.. */
export const useSeconds = (def, stats) => ((def.speed ?? 20) / TICKS_PER_SECOND) / (1 + (stats.atkSpeed ?? 0));

/** Query. Crit chance (0..1) with the item's own bonus. */
export const critChance = (def, stats) => (BASE_CRIT + (def.crit ?? 0) + stats.crit) / 100;

/** Query. Aim angle from the player's centre to the cursor. */
function aimAngle(p) { return Math.atan2(p.input.aimY - (p.y + p.h / 2), p.input.aimX - (p.x + p.w / 2)); }

/** Command. Called every tick: handles cooldown, the use button, and drives the held item. */
export function useSelected(game, p, dt) {
  const u = p.use;
  if (u.cd > 0) u.cd -= dt;
  if (u.swing) advanceSwing(game, p, dt);
  if (u.swingVisual && (u.swingVisual.t += dt) >= u.swingVisual.dur) u.swingVisual = null;
  if (p.hook?.state === "hold" && p.input.use2) return;
  const wantsUse = p.input.use1 && !p.dead && !game.paused && !p.uiBlocking;
  if (!wantsUse) { u.mineKey = null; return; }
  const held = heldItem(p);
  if (!held || u.cd > 0 || p.cursed) return;
  const {def, slot} = held;
  switch (def.kind) {
    case "pick": case "axe": case "hammer": useTool(game, p, def); break;
    case "block": case "object": case "wall": usePlace(game, p, def, slot); break;
    case "sword": startMelee(game, p, def, "swing"); break;
    case "spear": startMelee(game, p, def, "thrust"); break;
    case "spinner": useSpinner(game, p, def); break;
    case "boomerang": case "thrown": useThrown(game, p, def, slot); break;
    case "bow": case "gun": useAmmoWeapon(game, p, def); break;
    case "staff": case "tome": useMagic(game, p, def); break;
    case "summon": useSummon(game, p, def); break;
    case "potion": case "food": useConsumable(game, p, def, slot); break;
    case "consumable": useSpecial(game, p, def, slot); break;
    case "bomb": useBomb(game, p, def, slot); break;
    case "hook": break;
    default: break;
  }
}

/** Command. Start the cooldown of an item use. */
function startCooldown(p, def, seconds) { p.use.cd = seconds ?? useSeconds(def, p.stats); }

/** Query. The tile under the cursor if it is within reach, else null. */
function cursorTile(game, p, reach = DEFAULT_REACH) {
  const tx = Math.floor(p.input.aimX / TILE), ty = Math.floor(p.input.aimY / TILE);
  const dx = (tx + 0.5) * TILE - (p.x + p.w / 2), dy = (ty + 0.5) * TILE - (p.y + p.h / 2);
  const range = (reach + p.stats.build) * TILE;
  if (Math.hypot(dx, dy) > range || !game.world.inBounds(tx, ty)) return null;
  return {tx, ty};
}

/** Command. Pickaxe, axe, hammer: hit the tile under the cursor; it breaks when its damage reaches its hardness. */
function useTool(game, p, def) {
  const target = cursorTile(game, p, def.reach);
  const face = Math.abs(p.input.aimX - (p.x + p.w / 2)) < 2 ? p.facing : Math.sign(p.input.aimX - (p.x + p.w / 2));
  p.facing = face;
  p.use.swingVisual = {t: 0, dur: useSeconds(def, p.stats), item: def.key, angle0: face > 0 ? SWING_ARC[0] : Math.PI - SWING_ARC[0], angle1: face > 0 ? SWING_ARC[1] : Math.PI - SWING_ARC[1]};
  startCooldown(p, def);
  if (!target) return;
  const {tx, ty} = target, w = game.world;
  const id = w.get(tx, ty);
  game.emit("sfx", {key: "swing", x: p.x, y: p.y, vol: 0.35});
  if (def.kind === "hammer") {
    if (id !== 0 && TILES[id].kind === "block") { cycleShape(game, tx, ty); return; }
    if (id === 0 || TILES[id].kind !== "block") { hitWall(game, p, def, tx, ty); return; }
    return;
  }
  if (id === 0) return;
  const tdef = TILES[id];
  if (def.kind === "axe" && !isChoppable(tdef)) { if (p.use.hint !== id) { p.use.hint = id; game.emit("text", {x: tx * TILE, y: ty * TILE, text: "Needs a pickaxe", color: "#c8c8d8", size: 1}); } return; }
  if (def.kind === "pick" && tdef.tags?.includes("tree") && tdef.styles) { if (p.use.hint !== id) { p.use.hint = id; game.emit("text", {x: tx * TILE, y: ty * TILE, text: "Needs an axe", color: "#c8c8d8", size: 1}); } return; }
  const power = def.power * (1 + p.stats.mine);
  if (power < tdef.minPick) { game.emit("sfx", {key: "tink", x: tx * TILE, y: ty * TILE, vol: 0.5}); game.emit("text", {x: tx * TILE, y: ty * TILE - 6, text: "Too hard", color: "#e8a0a0", size: 1}); return; }
  if (tdef.tags?.includes("container")) {
    const o = w.objectOrigin(tx, ty), chest = w.chests.get(w.idx(o.x, o.y));
    if (chest && chest.items.some(Boolean) && !game.creative) { game.emit("text", {x: tx * TILE, y: ty * TILE - 6, text: "Empty it first", color: "#e8c8a0", size: 1}); return; }
  }
  const key = w.idx(tx, ty);
  const dmgMap = game.tileDamage;
  let rec = dmgMap.get(key);
  if (!rec) { rec = {dmg: 0, t: 0, id}; dmgMap.set(key, rec); }
  if (rec.id !== id) { rec.dmg = 0; rec.id = id; }
  rec.dmg += game.creative ? 1e9 : power;
  rec.t = MINE_DECAY;
  p.use.mineX = tx; p.use.mineY = ty;
  game.emit("sfx", {key: `dig_${tdef.sound ?? "stone"}`, x: tx * TILE, y: ty * TILE, vol: 0.55});
  game.particles.burst(tx * TILE + TILE / 2, ty * TILE + TILE / 2, 2, {colors: [tdef.c[0], tdef.c[2]], speed: 50, grav: 400, life: 0.35, size: 2});
  if (rec.dmg >= tileHardness(tdef)) { dmgMap.delete(key); game.breakTile(tx, ty); }
}

/** Command. A hammer on empty ground with a wall behind: chip the wall. */
function hitWall(game, p, def, tx, ty) {
  const w = game.world;
  if (w.wall[w.idx(tx, ty)] === 0) return;
  if (def.power < HAMMER_WALL_POWER) return;
  const key = -w.idx(tx, ty) - 1;  // negative keys are walls
  const wallDef = game.walls[w.wall[w.idx(tx, ty)]];
  let rec = game.tileDamage.get(key);
  if (!rec) { rec = {dmg: 0, t: 0, id: -1}; game.tileDamage.set(key, rec); }
  rec.dmg += game.creative ? 1e9 : def.power;
  rec.t = MINE_DECAY;
  if (def.power < (wallDef.minPick ?? 0)) { game.emit("text", {x: tx * TILE, y: ty * TILE - 6, text: "Too hard", color: "#e8a0a0", size: 1}); return; }
  if (rec.dmg >= (wallDef.hard ?? 40)) { game.tileDamage.delete(key); breakWall(game, tx, ty); }
}

/** Command. Place a block, object or wall; buckets and seeds are handled by `useSpecial`. */
function usePlace(game, p, def, slot) {
  const target = cursorTile(game, p);
  if (!target) return;
  if (placeItem(game, def, target.tx, target.ty)) {
    if (!game.creative) { slot.n--; if (slot.n <= 0) p.inv.slots[p.selected] = null; }
    startCooldown(p, def, def.kind === "wall" ? 0.1 : 0.12);
  } else startCooldown(p, def, 0.08);
}

/** Command. Sword swings and spear thrusts: a timed hit area that sweeps in front of the player. */
function startMelee(game, p, def, mode) {
  const dur = useSeconds(def, p.stats);
  const face = Math.abs(p.input.aimX - (p.x + p.w / 2)) < 2 ? p.facing : Math.sign(p.input.aimX - (p.x + p.w / 2));
  p.facing = face;
  const aim = aimAngle(p);
  p.use.swing = {t: 0, dur, mode, def, hits: new Set(), face, aim, angle0: face > 0 ? SWING_ARC[0] : Math.PI - SWING_ARC[0], angle1: face > 0 ? SWING_ARC[1] : Math.PI - SWING_ARC[1]};
  startCooldown(p, def, dur);
  game.emit("sfx", {key: def.kind === "spear" ? "thrust" : "swing", x: p.x, y: p.y});
  if (def.proj) {  // a sword that throws a beam
    const dir = aim, speed = def.proj.vel ?? 420;
    spawnProjectile(game, def.proj.key, p.x + p.w / 2, p.y + p.h / 2, Math.cos(dir) * speed, Math.sin(dir) * speed, {owner: "player", dmg: Math.round(scaledDamage(def, p.stats) * (def.proj.dmgMul ?? 0.7)), kb: def.kb ?? 2, critChance: critChance(def, p.stats), ownerEntity: p});
  }
}

/** Command. Advance a swing or thrust and hit the creatures its area overlaps. */
function advanceSwing(game, p, dt) {
  const s = p.use.swing;
  s.t += dt;
  const f = Math.min(1, s.t / s.dur), def = s.def, stats = p.stats;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2 - 2;
  let tipX, tipY, reach;
  if (s.mode === "swing") {
    const a = s.angle0 + (s.angle1 - s.angle0) * f;
    reach = (def.size ?? 30) + SWORD_BASE_REACH * 0.4;
    s.angle = a;
    tipX = cx + Math.cos(a) * reach; tipY = cy + Math.sin(a) * reach;
  } else {
    const ext = f < SPEAR_THRUST_FRACTION ? f / SPEAR_THRUST_FRACTION : (1 - f) / (1 - SPEAR_THRUST_FRACTION);
    reach = (def.reach ?? 48) * ext;
    s.angle = s.aim; s.ext = ext;
    tipX = cx + Math.cos(s.aim) * reach; tipY = cy + Math.sin(s.aim) * reach;
  }
  for (const e of game.enemies) {
    if (e.dead || e.friendly || e.untouchable || s.hits.has(e)) continue;
    if (segmentHitsBox(cx, cy, tipX, tipY, e)) {
      s.hits.add(e);
      const crit = game.rng.chance(critChance(def, stats));
      hurtCreature(game, e, {dmg: scaledDamage(def, stats), kb: (def.kb ?? 3) * (1 + stats.kb), crit, fromX: cx, source: def.key, lifeSteal: stats.lifeSteal || undefined, debuff: def.debuff});
      game.emit("shake", {amount: 1, time: 0.06});
    }
  }
  if (s.t >= s.dur) p.use.swing = null;
}

/** Pure function. Does the segment (x0, y0)-(x1, y1) touch a box (sampled every 4 px, with a 3 px blade width)? @example segmentHitsBox(0, 0, 10, 0, {x: 5, y: -2, w: 4, h: 4}) // true */
export function segmentHitsBox(x0, y0, x1, y1, b) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 4)), pad = 3;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return true;
  }
  return false;
}

/** Command. Yo-yo style top: one out at a time, steered by the cursor while the button is held. */
function useSpinner(game, p, def) {
  if (p.spinner && !p.spinner.dead) { p.use.cd = 0.1; return; }
  startCooldown(p, def, 0.2);
  const proj = spawnProjectile(game, def.proj ?? "spinner_top", p.x + p.w / 2, p.y + p.h / 2, 0, 0, {owner: "player", dmg: scaledDamage(def, p.stats), kb: def.kb ?? 1, critChance: critChance(def, p.stats), life: def.life ?? SPINNER_LIFE, ownerEntity: p, data: {range: def.range ?? 150, maxLife: def.life ?? SPINNER_LIFE}});
  p.spinner = proj;
}

/** Command. Boomerangs and thrown weapons fly toward the cursor. */
function useThrown(game, p, def, slot) {
  if (def.kind === "boomerang" && p.boomerangs >= 1) return;
  const a = aimAngle(p), speed = def.vel ?? (def.kind === "boomerang" ? 480 : 520);
  const n = def.count ?? 1;
  for (let k = 0; k < n; k++) {
    const aa = a + (k - (n - 1) / 2) * 0.12;
    const proj = spawnProjectile(game, def.proj, p.x + p.w / 2 + Math.cos(aa) * PROJECTILE_SPAWN_OFFSET, p.y + p.h / 2 + Math.sin(aa) * PROJECTILE_SPAWN_OFFSET, Math.cos(aa) * speed, Math.sin(aa) * speed,
      {owner: "player", dmg: scaledDamage(def, p.stats), kb: def.kb ?? 2, critChance: critChance(def, p.stats), ownerEntity: p, data: {range: def.range ?? 280, speed}});
    if (def.kind === "boomerang") { p.boomerangs = (p.boomerangs ?? 0) + 1; proj.data.caught = () => { p.boomerangs--; }; proj.pierce = 99; }
  }
  if (def.kind === "thrown" && !game.creative) { slot.n--; if (slot.n <= 0) p.inv.slots[p.selected] = null; }
  startCooldown(p, def);
  game.emit("sfx", {key: "throw", x: p.x, y: p.y});
}

/** Query. The first ammo slot (anywhere in the pack, hotbar excluded when it is the held weapon) matching a type, or -1. */
export function findAmmo(p, type) {
  for (let i = 0; i < p.inv.slots.length; i++) {
    const s = p.inv.slots[i];
    if (s && ITEM[s.id]?.kind === "ammo" && ITEM[s.id].ammo === type) return i;
  }
  return -1;
}

/** Command. Bows and guns: take one ammo item, fire its projectile with the weapon's speed and spread. */
function useAmmoWeapon(game, p, def) {
  const type = def.ammo ?? (def.kind === "bow" ? "arrow" : "bullet");
  const ai = findAmmo(p, type);
  if (ai < 0) { game.emit("text", {x: p.x, y: p.y - 10, text: type === "arrow" ? "No arrows" : "No bullets", color: "#e0c8a0", size: 1}); startCooldown(p, def, 0.4); return; }
  const ammo = ITEM[p.inv.slots[ai].id];
  const a0 = aimAngle(p), speed = def.vel ?? 700, n = def.count ?? 1, spread = ((def.spread ?? 0) * Math.PI) / 180;
  const total = scaledDamage({...def, dmg: def.dmg + (ammo.dmg ?? 0)}, p.stats);
  for (let k = 0; k < n; k++) {
    const a = a0 + (n > 1 ? (k - (n - 1) / 2) * (spread || 0.1) : 0) + (game.rng.next() - 0.5) * spread;
    spawnProjectile(game, ammo.proj, p.x + p.w / 2 + Math.cos(a) * PROJECTILE_SPAWN_OFFSET, p.y + p.h / 2 + Math.sin(a) * PROJECTILE_SPAWN_OFFSET, Math.cos(a) * speed, Math.sin(a) * speed,
      {owner: "player", dmg: total, kb: (def.kb ?? 1) + (ammo.kb ?? 0), critChance: critChance(def, p.stats), ownerEntity: p, debuff: def.debuff});
  }
  if (!game.rng.chance(p.stats.ammoSave) && !game.creative) { p.inv.slots[ai].n--; if (p.inv.slots[ai].n <= 0) p.inv.slots[ai] = null; }
  startCooldown(p, def);
  game.emit("sfx", {key: def.kind === "bow" ? "bow" : "gun", x: p.x, y: p.y});
  p.use.recoil = 0.08;
}

/** Command. Staffs and tomes cost mana and fire their projectile(s). */
function useMagic(game, p, def) {
  const cost = Math.max(0, Math.round((def.mana ?? 4) * (1 + p.stats.manaCost)));
  if (p.mana < cost && !game.creative) { if (!tryQuickMana(game, p, cost)) { startCooldown(p, def, 0.25); return; } }
  if (!game.creative) { p.mana -= cost; p.manaDelay = 1.2; }
  const a0 = aimAngle(p), speed = def.vel ?? 520, n = def.count ?? 1, spread = ((def.spread ?? 0) * Math.PI) / 180;
  for (let k = 0; k < n; k++) {
    const a = a0 + (n > 1 ? (k - (n - 1) / 2) * (spread || 0.15) : (game.rng.next() - 0.5) * spread);
    spawnProjectile(game, def.proj, p.x + p.w / 2 + Math.cos(a) * PROJECTILE_SPAWN_OFFSET, p.y + p.h / 2 + Math.sin(a) * PROJECTILE_SPAWN_OFFSET, Math.cos(a) * speed, Math.sin(a) * speed,
      {owner: "player", dmg: scaledDamage(def, p.stats), kb: def.kb ?? 2, critChance: critChance(def, p.stats), ownerEntity: p, debuff: def.debuff});
  }
  startCooldown(p, def);
  game.emit("sfx", {key: "magic", x: p.x, y: p.y});
}

/** Command. Out of mana: drink a mana potion if one is in the pack (the quick-mana behaviour). Returns true if mana was restored. */
export function tryQuickMana(game, p) {
  for (let i = 0; i < p.inv.slots.length; i++) {
    const s = p.inv.slots[i];
    if (s && ITEM[s.id]?.kind === "potion" && ITEM[s.id].mana) { applyConsumable(game, p, ITEM[s.id], i); return true; }
  }
  return false;
}

/** Command. Quick heal: drink the weakest healing potion that is enough, else the strongest, when hurt and not sick. Returns true if one was used. */
export function tryQuickHeal(game, p) {
  if (p.hp >= p.stats.maxHpTotal || p.buffs.has("potion_sickness")) return false;
  const options = [];
  p.inv.slots.forEach((s, i) => { if (s && ITEM[s.id]?.kind === "potion" && ITEM[s.id].heal) options.push({i, heal: ITEM[s.id].heal}); });
  if (!options.length) return false;
  const missing = p.stats.maxHpTotal - p.hp;
  options.sort((a, b) => a.heal - b.heal);
  const pick = options.find(o => o.heal >= missing) ?? options[options.length - 1];
  applyConsumable(game, p, ITEM[p.inv.slots[pick.i].id], pick.i);
  return true;
}

/** Command. Summon staffs call a minion if there are free slots. */
function useSummon(game, p, def) {
  const slots = 1 + p.stats.minions;
  const used = game.minionSlotsUsed();
  const need = def.slots ?? 1;
  if (used + need > slots && !game.creative) { game.emit("text", {x: p.x, y: p.y - 10, text: "No free summon slot", color: "#e0c8a0", size: 1}); startCooldown(p, def, 0.4); return; }
  const cost = def.mana ?? 10;
  if (p.mana < cost && !game.creative) { startCooldown(p, def, 0.3); return; }
  if (!game.creative) { p.mana -= cost; p.manaDelay = 1.2; }
  game.spawnMinion(def.minion, p.x + p.w / 2, p.y, scaledDamage(def, p.stats), need, def.duration ?? 0);
  startCooldown(p, def, useSeconds(def, p.stats));
  game.emit("sfx", {key: "summon", x: p.x, y: p.y});
}

/** Command. Drink or eat: heal, restore mana, apply a buff. */
function useConsumable(game, p, def, slot) {
  const index = p.selected;
  if (def.heal && p.hp >= p.stats.maxHpTotal && !def.buff) return;
  if (def.mana && !def.heal && !def.buff && p.mana >= p.stats.maxManaTotal) return;
  if (def.heal && p.buffs.has("potion_sickness")) { game.emit("text", {x: p.x, y: p.y - 10, text: "Potion sickness", color: "#e0c8a0", size: 1}); startCooldown(p, def, 0.4); return; }
  applyConsumable(game, p, def, index);
}

/** Command. The effect of a potion or food from slot `index`, and consuming one. */
export function applyConsumable(game, p, def, index) {
  const slot = p.inv.slots[index];
  if (def.heal) { game.healPlayer(def.heal); applyBuff(game, p, "potion_sickness", def.cooldown ?? POTION_SICKNESS); }
  if (def.mana) { p.mana = Math.min(p.stats.maxManaTotal, p.mana + def.mana); game.emit("text", {x: p.x, y: p.y - 6, text: `+${def.mana}`, color: "#6ab0ff", size: 1}); }
  if (def.buff) applyBuff(game, p, def.buff, def.duration ?? 120);
  if (!game.creative) { slot.n--; if (slot.n <= 0) p.inv.slots[index] = null; }
  game.emit("sfx", {key: def.kind === "food" ? "eat" : "drink", x: p.x, y: p.y});
  p.use.cd = 0.5;
}

/** Command. Give the player a buff (refreshing the timer). */
export function applyBuff(game, p, key, seconds) {
  if (!BUFFS[key]) throw new Error(`unknown buff "${key}"`);
  if (BUFFS[key].debuff && p.stats?.immune?.includes(key)) return;
  const cur = p.buffs.get(key);
  p.buffs.set(key, {t: Math.max(seconds, cur?.t ?? 0), max: Math.max(seconds, cur?.max ?? 0)});
  p.statsDirty = true;
}

/** Command. Special consumables: seeds, buckets, hearts and stars, boss summons, recall, bags, rope. */
function useSpecial(game, p, def, slot) {
  const consume = () => { if (!game.creative) { slot.n--; if (slot.n <= 0) p.inv.slots[p.selected] = null; } };
  switch (def.use) {
    case "heart": if (p.hearts >= MAX_HEARTS) return; p.hearts++; p.statsDirty = true; p.hp += 20; consume(); game.emit("message", {text: "Max health up", color: "#ff7a80"}); game.emit("sfx", {key: "levelup", x: p.x, y: p.y}); p.use.cd = 0.5; break;
    case "star": if (p.stars >= MAX_STARS) return; p.stars++; p.statsDirty = true; p.mana += 20; consume(); game.emit("message", {text: "Max mana up", color: "#7ab0ff"}); game.emit("sfx", {key: "levelup", x: p.x, y: p.y}); p.use.cd = 0.5; break;
    case "seed": {
      const target = cursorTile(game, p);
      if (!target) return;
      if (placeItem(game, {...def, place: def.plant ?? "sapling", kind: "object", key: def.key}, target.tx, target.ty)) { consume(); p.use.cd = 0.2; }
      break;
    }
    case "summon_boss": if (game.bosses?.trySummon(def, p)) { consume(); p.use.cd = 1; } else p.use.cd = 0.6; break;
    case "event": if (game.events.tryTrigger(def)) { consume(); p.use.cd = 1; } else p.use.cd = 0.6; break;
    case "recall": if (!p.recall) { p.recall = {t: 3}; game.emit("message", {text: "Recalling home...", color: "#9ad8ff"}); consume(); } p.use.cd = 0.5; break;
    case "bucket": case undefined: break;
    default: p.use.cd = 0.3;
  }
  if (def.key.endsWith("_bucket")) {
    const target = cursorTile(game, p);
    if (!target) return;
    const newKey = useBucket(game, def, target.tx, target.ty);
    if (newKey) {
      slot.n--;
      if (slot.n <= 0) p.inv.slots[p.selected] = {id: newKey, n: 1}; else p.inv.add(newKey, 1);
      p.use.cd = 0.25;
    }
  }
}

/** Command. Throw a bomb toward the cursor. */
function useBomb(game, p, def, slot) {
  const a = aimAngle(p);
  spawnProjectile(game, def.proj ?? "bomb", p.x + p.w / 2, p.y + p.h / 2, Math.cos(a) * 320, Math.sin(a) * 320 - 80, {owner: "player", dmg: scaledDamage(def, p.stats) || def.dmg, kb: 4, life: def.fuse ?? 2.2, ownerEntity: p});
  if (!game.creative) { slot.n--; if (slot.n <= 0) p.inv.slots[p.selected] = null; }
  startCooldown(p, def, 0.5);
  game.emit("sfx", {key: "throw", x: p.x, y: p.y});
}

/**
 * Command. Right click: interact with what is under the cursor (door, chest, bed, sign, altar, station, NPC, hammer shape).
 * Returns true if something was interacted with.
 */
export function interact(game, p) {
  const tx = Math.floor(p.input.aimX / TILE), ty = Math.floor(p.input.aimY / TILE);
  const dist = Math.hypot((tx + 0.5) * TILE - (p.x + p.w / 2), (ty + 0.5) * TILE - (p.y + p.h / 2));
  const w = game.world;
  for (const n of game.npcs) {
    if (p.input.aimX > n.x && p.input.aimX < n.x + n.w && p.input.aimY > n.y && p.input.aimY < n.y + n.h && Math.hypot(n.x - p.x, n.y - p.y) < 6 * TILE) { game.talkTo(n); return true; }
  }
  if (dist > (DEFAULT_REACH + 1) * TILE || !w.inBounds(tx, ty)) return false;
  const id = w.get(tx, ty);
  if (id === 0) return false;
  const def = TILES[id], o = w.objectOrigin(tx, ty);
  if (def.doorLike) return toggleDoor(game, tx, ty);
  if (def.tags?.includes("container")) { game.emit("openChest", {x: o.x, y: o.y, idx: w.idx(o.x, o.y)}); game.emit("sfx", {key: "chest", x: tx * TILE, y: ty * TILE}); return true; }
  if (def.tags?.includes("bed")) { p.spawnTile = {x: o.x + 1, y: o.y}; game.emit("message", {text: "Spawn point set", color: "#c8e8ff"}); return true; }
  if (def.tags?.includes("sign")) { game.emit("readSign", {x: o.x, y: o.y, text: w.signs.get(w.idx(o.x, o.y)) ?? "", idx: w.idx(o.x, o.y)}); return true; }
  if (def.tags?.includes("altar") || def.tags?.includes("shrine")) return game.bosses?.interactAltar?.(def, o, p) ?? false;
  if (def.station) { game.emit("openCrafting", {station: def.station}); return true; }
  return false;
}

export {T, isSolidTile, MAX_HEARTS, MAX_STARS, DT};
