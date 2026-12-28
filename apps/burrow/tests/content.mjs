/**
 * Content integrity test: `node tests/content.mjs` from apps/burrow. Validates items, recipes, loot, drops, shops, buffs and projectiles,
 * checks that every item can be obtained, and prints counts. Exits with code 1 if anything fails.
 */
import {ITEMS, ITEM, ARMOR_SETS, MINIONS, TOOL_GRADES, METALS} from "../src/game/data/items.js";
import {RECIPES, STATIONS, recipesFor} from "../src/game/data/recipes.js";
import {LOOT_TABLES, rollLoot, openBag} from "../src/game/data/loot.js";
import {DROPS, COINS, dropsFor} from "../src/game/data/drops.js";
import {SHOPS} from "../src/game/data/shops.js";
import {BUFFS} from "../src/game/data/buffs.js";
import {PROJECTILES} from "../src/game/data/projectiles.js";
import {TILES, WALLS} from "../src/game/data/tiles.js";
import {rng} from "../src/game/rng.js";
import {AMMO_DMG, TIER_DMG} from "../src/game/data/items/kit.js";

// ---------------------------------------------------------------- reference lists (SCHEMA.md and DESIGN.md)
const MIN_ITEMS = 550;
const MIN_RECIPES = 600;
const DMG_TOLERANCE = 0.15; // SCHEMA.md: weapon damage within the tier table +/- 15%
const MAX_NAME_WORDS = 3;
const MAX_DESC_LENGTH = 90; // a desc is one short line
const MIN_USE_TICKS = 12; // SCHEMA.md: use time (speed) 12-60 ticks
const MAX_USE_TICKS = 60;

const EFFECT_KEYS = new Set(`defense maxHp maxMana regenHp regenMana moveSpeed jump acceleration doubleJump rocketTime wingTime wingSpeed glide fallImmune waterWalk lavaTime breathe swim
dmgMelee dmgRanged dmgMagic dmgSummon dmgAll crit atkSpeed manaCost kb thorns dodge magnet light mine build minions ammoSave immune spelunker nightVision danger lifeSteal knockbackImmune coinMagnet`.split(/\s+/));
const ART_KEYS = new Set(`pickaxe axe hammer sword broadsword dagger spear spinner boomerang bow gun staff tome summon thrown helmet chestplate greaves ring amulet charm boots wings hook potion flask food bar ore gem orb
leaf herb lens scale fang cog shard key bag coin heart star bomb arrow bullet torch scroll crown idol feather claw gear bone shell lump rope`.split(/\s+/));
const KINDS = new Set(["block", "object", "wall", "pick", "axe", "hammer", "sword", "spear", "spinner", "boomerang", "bow", "gun", "thrown", "staff", "tome", "summon", "ammo", "armor", "accessory", "hook", "wings", "potion", "food", "consumable", "material", "bag", "bomb"]);
const BEHAVIORS = new Set(["normal", "boomerang", "spinner", "lingering", "laser", "wave", "orbit", "falling"]);
const REQUIRED_PROJECTILES = "arrow bullet bolt_wood spark fireball icicle star knife bomb beam_shot acid stinger sunsap_glob rocket shockwave ember void_orb lightning spark_homing".split(" ");
const REQUIRED_BUFFS = "regeneration swiftness ironskin mining spelunker night_vision archery magic_power battle featherfall gills heartreach lifeforce shine hunter endurance well_fed plenty_satisfied burning poisoned chilled frostbite bleeding weakened slowed stunned confused honey_stuck cursed darkness potion_sickness".split(" ");
const CHEST_TABLES = "chest_wood chest_cave chest_frozen chest_sand chest_bog chest_sky chest_vault chest_cinder chest_mine chest_hive chest_buried".split(" ");
const BOSSES = "vigil tunnelmaw amberwing rimeheart gearwright pyrrhos sovereign".split(" ");
const CREATURES = `dewjelly thistle_bug dusk_moth hollow_scarecrow grave_mote sand_skitter glassback_scarab dust_wraith mirage_hound snow_puff icicle_hare rime_wisp frostbite_bat mire_leech bog_hopper sporecap
lantern_gnat cloud_finch gale_spirit thunder_ray cave_newt stone_slug rock_gnat geode_mimic lurkworm dripfang cairn_golem sporeling glow_fly fungal_brute ice_slug frost_imp shard_golem drone hive_guard larva deep_skulker
crystal_bat gem_sprite cinder_imp magma_worm ash_hound ember_wraith gloamling moon_howler veil_witch gremlin_scrapper gremlin_sapper gremlin_warlock eyelet ${BOSSES.join(" ")}`.split(/\s+/);
const NPCS = "tinker herbalist smith nurse trader wanderer gunner wizard mechanic brewer".split(" ");
const SUMMON_ITEMS = {lantern_lure: "vigil", rumbling_lure: "tunnelmaw", royal_jelly_lure: "amberwing", frostheart_idol: "rimeheart", cogwork_beacon: "gearwright", warden_brand: "pyrrhos", sovereign_idol: "sovereign"};
/** Boss -> the tier the player is at while fighting it (the boss number), and so the highest tier of any item they can hold before it. */
const BOSS_TIER = {vigil: 1, tunnelmaw: 2, amberwing: 3, rimeheart: 4, gearwright: 5, pyrrhos: 6, sovereign: 7};
/** Armour set total defence (pieces + bonus) per tier: SCHEMA.md. T1 is a range because it holds five sets. */
const SET_DEFENSE = {1: [5, 10], 2: [12, 12], 3: [16, 16], 4: [20, 20], 5: [26, 26], 6: [32, 32], 7: [40, 40], 8: [50, 50]};
/** Items that no source gives, with the reason. Empty on purpose: everything has a source. */
const UNOBTAINABLE_OK = {};
/** Tiles that are found in the world (mined, chopped, picked, dug out of structures); everything else must come from a recipe. */
const NATURAL_BLOCKS = new Set(`dirt grass stone sand hardsand sandstone snow ice slush mud mire_grass clay ash ember_rock basalt amberstone cinder cloud raincloud hivecomb moss_stone glowmoss glowcap_mud deepstone frozen_stone
copper_ore ferrite_ore silvane_ore aurel_ore gloomite_ore cometite_ore hivesteel_ore rimesteel_ore cogmetal_ore emberite_ore nullstone_ore amethyst_gem topaz_gem sapphire_gem emerald_gem ruby_gem diamond_gem coal
vault_blue vault_green vault_rose spikes dart_trap flame_trap cobweb heartcrystal starcrystal`.split(/\s+/));
/**
 * Ore tiles whose `minPick` in tiles.js is higher than the power of the best pickaxe the player owns when they need that ore
 * (the previous grade in the SCHEMA.md power ladder). The ladder and the tile table disagree, so these ores cannot be mined by pickaxes alone.
 * Not fixable inside the content files: either lower these minPick values in tiles.js or raise the matching pick powers in tools.js (TOOL_GRADES).
 */
const KNOWN_CONTRACT_GAPS = new Set();
const LIQUID_BUCKETS = ["water_bucket", "lava_bucket", "sunsap_bucket"]; // made by using an empty bucket on a liquid

// ---------------------------------------------------------------- tiny test harness
const failures = [];
const fail = message => failures.push(message);
/** Record a failure unless the condition holds. */
const check = (ok, message) => { if (!ok) fail(message); };

const tileKeys = new Set(TILES.map(t => t.key));
const wallKeys = new Set(WALLS.map(w => w.key));
const tagCache = {};

/** Items whose tile carries `tag` (the engine's `tag:` expansion). */
function tagItems(tag) {
  tagCache[tag] ??= ITEMS.filter(i => i.place && TILES.find(t => t.key === i.place)?.tags?.includes(tag)).map(i => i.key);
  return tagCache[tag];
}

/** Item keys an ingredient may be: itself, or every item of a tag. */
function expand(ingredient) {
  if (!ingredient.startsWith("tag:")) return [ingredient];
  const options = tagItems(ingredient.slice(4));
  check(options.length > 0, `tag ${ingredient} matches no item`);
  return options;
}

const weaponKinds = new Set(["sword", "spear", "boomerang", "spinner", "thrown", "staff", "tome", "summon", "bow", "gun"]);
const AMMO_WEAPONS = new Set(["bow", "gun"]);

// ---------------------------------------------------------------- item checks
function checkItems() {
  const keys = new Set();
  const names = new Set();
  for (const item of ITEMS) {
    const tag = `item ${item.key}`;
    check(!keys.has(item.key), `${tag}: duplicate key`);
    keys.add(item.key);
    check(!names.has(item.name), `${tag}: duplicate name "${item.name}"`);
    names.add(item.name);
    check(/^[a-z][a-z0-9_]*$/.test(item.key), `${tag}: key is not snake_case`);
    check(KINDS.has(item.kind), `${tag}: unknown kind ${item.kind}`);
    check(typeof item.name === "string" && item.name.trim().split(/\s+/).length <= MAX_NAME_WORDS, `${tag}: name "${item.name}" is over ${MAX_NAME_WORDS} words`);
    check(typeof item.desc === "string" && item.desc.trim().length > 0, `${tag}: empty desc`);
    check(!/\n/.test(item.desc) && item.desc.length <= MAX_DESC_LENGTH, `${tag}: desc is not one short line`);
    check(Number.isInteger(item.tier) && item.tier >= 0 && item.tier <= 8, `${tag}: bad tier`);
    check(Number.isInteger(item.rarity) && item.rarity >= 0 && item.rarity <= 6, `${tag}: bad rarity`);
    check(Number.isInteger(item.value) && item.value >= 0, `${tag}: bad value`);
    check(Number.isInteger(item.stack) && item.stack >= 1, `${tag}: bad stack`);
    check(!("craft" in item), `${tag}: leftover craft field`);
    checkIcon(item, tag);
    if (item.kind === "block" || item.kind === "object") check(tileKeys.has(item.place), `${tag}: place ${item.place} is not a tile`);
    if (item.kind === "wall") check(wallKeys.has(item.wall), `${tag}: wall ${item.wall} is not a wall`);
    if ("state" in item) check(Number.isInteger(item.state) && item.state >= 0 && item.state <= 3, `${tag}: state must be 0..3`);
    if (item.effects) checkEffects(item.effects, tag);
    if (weaponKinds.has(item.kind) && item.tier > 0) checkDamage(item, tag);
    if (["pick", "axe", "hammer", "sword", "spear", "spinner", "boomerang", "bow", "gun", "thrown", "staff", "tome"].includes(item.kind)) {
      check(item.speed >= MIN_USE_TICKS && item.speed <= MAX_USE_TICKS, `${tag}: use time ${item.speed} is outside ${MIN_USE_TICKS}-${MAX_USE_TICKS} ticks`);
    }
    checkKindFields(item, tag);
  }
  for (const tile of TILES.filter(t => t.item !== false)) {
    const item = ITEM[tile.key];
    check(item && item.place === tile.key, `tile ${tile.key}: no placeable item with the same key`);
    if (item && tile.station) check(item.station === tile.station, `tile ${tile.key}: item lost its station ${tile.station}`);
  }
  for (const wall of WALLS.filter(w => w.key !== "none")) {
    const item = ITEM[wall.key];
    check(item && item.kind === "wall" && item.wall === wall.key, `wall ${wall.key}: no wall item with the same key`);
  }
}

function checkIcon(item, tag) {
  const {icon} = item;
  check(icon && typeof icon === "object", `${tag}: no icon`);
  if (!icon) return;
  if (icon.tile) check(tileKeys.has(icon.tile), `${tag}: icon.tile ${icon.tile} is not a tile`);
  else if (icon.wall) check(wallKeys.has(icon.wall), `${tag}: icon.wall ${icon.wall} is not a wall`);
  else {
    check(ART_KEYS.has(icon.art), `${tag}: icon.art ${icon.art} is not an art key`);
    check(Array.isArray(icon.c) && icon.c.length === 3 && icon.c.every(c => /^#[0-9a-f]{6}$/i.test(c)), `${tag}: icon.c must be three #rrggbb colours`);
  }
}

function checkEffects(effects, tag) {
  for (const [key, value] of Object.entries(effects)) {
    check(EFFECT_KEYS.has(key), `${tag}: effect key ${key} is not in the SCHEMA vocabulary`);
    if (key === "immune") for (const debuff of value) check(BUFFS[debuff]?.debuff, `${tag}: immune to unknown debuff ${debuff}`);
  }
}

function checkDamage(item, tag) {
  check(Number.isFinite(item.dmg), `${tag}: weapon without dmg`);
  const [lo, hi] = TIER_DMG[item.tier];
  const total = item.dmg + (AMMO_WEAPONS.has(item.kind) ? AMMO_DMG[item.tier] : 0);
  check(total >= lo * (1 - DMG_TOLERANCE) && total <= hi * (1 + DMG_TOLERANCE),
    `${tag}: damage ${total} is outside tier ${item.tier} table ${lo}-${hi} +/- 15%`);
}

/** Per kind required fields, and the references they hold (projectiles, buffs, minions, sets). */
function checkKindFields(item, tag) {
  const need = (...fields) => fields.forEach(f => check(item[f] !== undefined, `${tag}: kind ${item.kind} needs ${f}`));
  const proj = key => check(PROJECTILES[key], `${tag}: projectile ${key} does not exist`);
  const buff = key => check(BUFFS[key], `${tag}: buff ${key} does not exist`);
  switch (item.kind) {
    case "pick": case "axe": case "hammer": need("power", "speed", "dmg", "reach"); break;
    case "sword": need("dmg", "speed", "kb", "size", "crit"); if (item.proj) proj(item.proj.key); break;
    case "spear": need("dmg", "speed", "kb", "reach", "crit"); break;
    case "spinner": need("dmg", "range", "life", "speed", "kb", "proj"); proj(item.proj); break;
    case "boomerang": need("dmg", "speed", "kb", "proj", "range"); proj(item.proj); break;
    case "bow": need("dmg", "speed", "vel", "count", "spread"); check(item.ammo === "arrow", `${tag}: bow must use arrow ammo`); break;
    case "gun": need("dmg", "speed", "vel", "spread", "auto"); check(item.ammo === "bullet", `${tag}: gun must use bullet ammo`); break;
    case "thrown": need("dmg", "speed", "proj", "vel", "count"); proj(item.proj); break;
    case "staff": case "tome": need("dmg", "speed", "mana", "proj", "vel", "count", "spread", "kb"); proj(item.proj); break;
    case "summon":
      need("dmg", "mana", "minion", "slots", "duration");
      check(MINIONS[item.minion], `${tag}: minion ${item.minion} is not in MINIONS`);
      break;
    case "ammo": need("ammo", "dmg", "proj", "kb"); check(["arrow", "bullet"].includes(item.ammo), `${tag}: bad ammo type`); proj(item.proj); break;
    case "armor": need("slot", "defense", "set"); check(ARMOR_SETS[item.set]?.pieces.includes(item.key), `${tag}: not a piece of set ${item.set}`); break;
    case "accessory": need("effects"); break;
    case "hook": need("reach", "speed", "count", "proj"); proj(item.proj); break;
    case "wings": need("effects", "slotGroup"); check(item.effects.wingTime > 0 && item.effects.wingSpeed > 0, `${tag}: wings need wingTime and wingSpeed`); check(item.slotGroup === "wings", `${tag}: wings slotGroup`); break;
    case "potion": case "food": check(item.buff || item.heal || item.mana, `${tag}: does nothing`); if (item.buff) { buff(item.buff); need("duration"); } break;
    case "consumable": need("use"); if (item.use === "summon_boss") { need("boss", "area", "time"); check(BOSSES.includes(item.boss), `${tag}: unknown boss`); } break;
    case "bag": need("loot"); check(LOOT_TABLES[item.loot], `${tag}: loot table ${item.loot} missing`); break;
    case "bomb": need("dmg", "radius", "fuse", "tileDamage"); if (item.proj) proj(item.proj); break;
    default: break;
  }
  if (item.debuff) buff(item.debuff.key);
}

// ---------------------------------------------------------------- armour, minions, projectiles, buffs
function checkArmor() {
  const slots = new Set();
  for (const [id, set] of Object.entries(ARMOR_SETS)) {
    const pieces = set.pieces.map(key => ITEM[key]);
    check(pieces.length === 3 && pieces.every(Boolean), `set ${id}: needs three existing pieces`);
    check(pieces.map(p => p?.slot).join() === "head,body,legs", `set ${id}: pieces must be head, body, legs`);
    check(pieces.every(p => p?.set === id), `set ${id}: a piece names another set`);
    check(typeof set.desc === "string" && set.desc.length > 0, `set ${id}: no desc`);
    checkEffects(set.bonus, `set ${id} bonus`);
    const tier = pieces[0].tier;
    const total = pieces.reduce((sum, p) => sum + p.defense, 0) + (set.bonus.defense ?? 0);
    const [lo, hi] = SET_DEFENSE[tier];
    check(total >= lo && total <= hi, `set ${id}: total defence ${total} is outside ${lo}-${hi} for tier ${tier}`);
    pieces.forEach(p => slots.add(p.key));
  }
  for (const item of ITEMS.filter(i => i.kind === "armor")) check(slots.has(item.key), `armour ${item.key} belongs to no complete set`);
  check(Object.keys(ARMOR_SETS).length >= 11, "fewer than 11 armour sets");
}

function checkMinions() {
  for (const [key, m] of Object.entries(MINIONS)) {
    const tag = `minion ${key}`;
    check(m.key === key, `${tag}: key mismatch`);
    check(["fly_follow", "ground_follow", "orbit", "turret"].includes(m.behavior), `${tag}: bad behavior`);
    check(ART_KEYS.has(m.art) || CREATURES.includes(m.art), `${tag}: art ${m.art} unknown`);
    check(m.dmg > 0 && m.hp > 0 && m.range > 0 && Array.isArray(m.c) && m.c.length === 3, `${tag}: bad numbers or palette`);
    if (m.projectile) check(PROJECTILES[m.projectile], `${tag}: projectile ${m.projectile} missing`);
    check(ITEMS.some(i => i.minion === key), `${tag}: no summon item calls it`);
  }
}

function checkProjectiles() {
  for (const key of REQUIRED_PROJECTILES) check(PROJECTILES[key], `required projectile ${key} missing`);
  for (const [key, p] of Object.entries(PROJECTILES)) {
    const tag = `projectile ${key}`;
    check(BEHAVIORS.has(p.behavior), `${tag}: bad behavior`);
    check(ART_KEYS.has(p.art), `${tag}: art ${p.art} unknown`);
    check(p.w > 0 && p.h > 0 && p.life > 0 && p.pierce >= 1, `${tag}: bad size, life or pierce`);
    if (p.debuff) check(BUFFS[p.debuff.key]?.debuff, `${tag}: debuff ${p.debuff.key} is not a debuff`);
    if (p.leaves) check(PROJECTILES[p.leaves], `${tag}: leaves ${p.leaves} missing`);
    if (p.explode) check(p.explode.radius > 0, `${tag}: explode needs a radius`);
  }
  const unused = Object.keys(PROJECTILES).filter(k => !referencedProjectiles.has(k));
  return unused;
}

/** Every projectile key mentioned by an item, minion or projectile. */
const referencedProjectiles = new Set();
function collectProjectileRefs() {
  for (const i of ITEMS) {
    if (typeof i.proj === "string") referencedProjectiles.add(i.proj);
    else if (i.proj?.key) referencedProjectiles.add(i.proj.key);
  }
  for (const m of Object.values(MINIONS)) if (m.projectile) referencedProjectiles.add(m.projectile);
  for (const p of Object.values(PROJECTILES)) if (p.leaves) referencedProjectiles.add(p.leaves);
}

function checkBuffs() {
  for (const key of REQUIRED_BUFFS) check(BUFFS[key], `required buff ${key} missing`);
  for (const [key, b] of Object.entries(BUFFS)) {
    const tag = `buff ${key}`;
    check(b.name && b.desc, `${tag}: needs name and desc`);
    check(typeof b.debuff === "boolean", `${tag}: debuff flag missing`);
    check(/^#[0-9a-f]{6}$/i.test(b.color), `${tag}: bad colour`);
    check(ART_KEYS.has(b.icon?.art), `${tag}: icon art ${b.icon?.art} unknown`);
    checkEffects(b.effects, tag);
    if (b.tick) check(b.tick.dps > 0 && ["fire", "poison", "frost", "bleed"].includes(b.tick.type), `${tag}: bad tick`);
  }
  for (const item of ITEMS.filter(i => i.buff)) check(BUFFS[item.buff] && !BUFFS[item.buff].debuff, `item ${item.key}: ${item.buff} is not a helpful buff`);
  for (const key of Object.keys(BUFFS).filter(k => !BUFFS[k].debuff && !["well_fed", "plenty_satisfied"].includes(k))) {
    check(ITEMS.some(i => i.kind === "potion" && i.buff === key), `buff ${key}: no potion gives it`);
  }
}

// ---------------------------------------------------------------- recipes and tiers
function checkRecipes() {
  check(STATIONS.every(s => s.key === "hand" || (ITEM[s.tile] && ITEM[s.tile].station === s.key)), "a station tile does not give its station");
  const stationKeys = new Set(STATIONS.map(s => s.key));
  for (const s of STATIONS) check(s.requires === null || stationKeys.has(s.requires), `station ${s.key}: requires ${s.requires} unknown`);
  for (const [i, r] of RECIPES.entries()) {
    const tag = `recipe #${i} (${r.out})`;
    check(ITEM[r.out], `${tag}: output is not an item`);
    check(Number.isInteger(r.n) && r.n >= 1, `${tag}: bad count`);
    check(stationKeys.has(r.station), `${tag}: station ${r.station} unknown`);
    check(Object.keys(r.in).length > 0, `${tag}: no ingredients`);
    for (const [ing, count] of Object.entries(r.in)) {
      check(Number.isInteger(count) && count >= 1, `${tag}: bad count for ${ing}`);
      for (const key of expand(ing)) check(ITEM[key], `${tag}: ingredient ${key} is not an item`);
      check(!(ing === r.out), `${tag}: makes its own ingredient`);
    }
  }
  for (const r of RECIPES) {
    const station = STATIONS.find(s => s.key === r.station);
    const stationTier = station?.tile ? ITEM[station.tile].tier : 0;
    const out = ITEM[r.out];
    if (!out) continue;
    check(stationTier <= out.tier, `recipe ${r.out} (tier ${out.tier}) uses ${r.station}, a tier ${stationTier} station`);
    for (const ing of Object.keys(r.in)) {
      const lowest = Math.min(...expand(ing).map(k => ITEM[k]?.tier ?? 99));
      check(lowest <= out.tier, `recipe ${r.out} (tier ${out.tier}) needs ${ing} of tier ${lowest}`);
    }
  }
  check(ITEMS.filter(i => i.kind === "wall").every(w => recipesFor(w.key).length || WALLS.find(x => x.key === w.key).natural), "a non-natural wall has no recipe");
}

// ---------------------------------------------------------------- obtainability
/** Natural item sources: mined or chopped tiles, plants, natural walls. */
function naturalItems() {
  const found = new Set();
  for (const tile of TILES) {
    const natural = NATURAL_BLOCKS.has(tile.key) || tile.kind === "tree" || tile.kind === "plant";
    const drop = tile.drop === undefined ? (tile.item === false ? null : tile.key) : tile.drop;
    if (natural && drop) found.add(drop);
  }
  for (const wall of WALLS) if (wall.natural) found.add(wall.key);
  return found;
}

/** Item keys that appear in any loot table, creature drop or shop that is allowed at the given progression. */
function sourceItems({maxTier = 8, bossesBeaten = BOSSES}) {
  const found = new Set();
  const allowed = key => ITEM[key].tier <= maxTier;
  for (const table of Object.values(LOOT_TABLES)) {
    for (const e of table) for (const key of e.pick ? e.pick.map(p => p.item) : [e.item]) found.add(key);
  }
  for (const [creature, entry] of Object.entries(DROPS)) {
    if (BOSSES.includes(creature) && !bossesBeaten.includes(creature)) continue;
    const d = dropsFor(creature);
    for (const e of [...d.guaranteed, ...d.rolls]) found.add(e.item);
    if (d.bag) found.add(d.bag);
    if (d.bag) for (const e of LOOT_TABLES[d.bag]) for (const key of e.pick ? e.pick.map(p => p.item) : [e.item]) found.add(key);
  }
  for (const shop of Object.values(SHOPS)) {
    for (const row of shop.stock) {
      const tierOk = (row.needs?.tier ?? shop.unlock.tier) <= maxTier;
      const flagBoss = row.needs?.flag?.startsWith("beat_") ? row.needs.flag.slice(5) : null;
      if (tierOk && (!flagBoss || bossesBeaten.includes(flagBoss))) found.add(row.item);
    }
  }
  return new Set([...found].filter(allowed));
}

/** Fixed point of everything craftable and obtainable, restricted to items of tier <= maxTier. */
function reachable({maxTier = 8, bossesBeaten = BOSSES} = {}) {
  const have = new Set([...naturalItems(), ...sourceItems({maxTier, bossesBeaten})].filter(k => ITEM[k].tier <= maxTier));
  const stationOk = (recipeStation, haveSet) => recipeStation === "hand" || STATIONS.some(s => s.tile && haveSet.has(s.tile) && (s.key === recipeStation || s.covers.includes(recipeStation)));
  let changed = true;
  while (changed) {
    changed = false;
    if (have.has("empty_bucket")) for (const b of LIQUID_BUCKETS) if (!have.has(b) && ITEM[b].tier <= maxTier) { have.add(b); changed = true; }
    for (const r of RECIPES) {
      if (have.has(r.out) || ITEM[r.out].tier > maxTier) continue;
      if (!stationOk(r.station, have)) continue;
      if (Object.keys(r.in).every(ing => expand(ing).some(k => have.has(k)))) { have.add(r.out); changed = true; }
    }
  }
  return have;
}

function checkObtainable() {
  const have = reachable();
  for (const item of ITEMS) {
    if (have.has(item.key)) continue;
    check(UNOBTAINABLE_OK[item.key], `item ${item.key} cannot be obtained by any route`);
  }
  for (const key of Object.keys(UNOBTAINABLE_OK)) check(ITEM[key], `UNOBTAINABLE_OK lists unknown item ${key}`);
  for (const [summon, boss] of Object.entries(SUMMON_ITEMS)) {
    const item = ITEM[summon];
    check(item?.boss === boss && item.use === "summon_boss", `${summon}: must summon ${boss}`);
    const before = BOSSES.slice(0, BOSSES.indexOf(boss));
    const early = reachable({maxTier: BOSS_TIER[boss], bossesBeaten: before});
    check(early.has(summon), `${summon} cannot be crafted from items obtainable before ${boss} (tier <= ${BOSS_TIER[boss]})`);
  }
  // bootstrap: a bare-handed player reaches a furnace, an anvil and a copper pickaxe using only tier 0 and the natural world
  const start = reachable({maxTier: 0});
  for (const key of ["workbench", "furnace", "torch", "chest", "door", "chair", "table", "wood_platform", "flint_pick", "flint_axe", "flint_hammer"]) check(start.has(key), `bootstrap: ${key} is not reachable at tier 0`);
  return have;
}

/** Each ore must be minable with the pickaxe of the grade before it (otherwise the ore is needed to make the pick that mines it). */
function checkPickLadder() {
  const gaps = [];
  TOOL_GRADES.forEach(([id, , , , , metal], i) => {
    if (i === 0) return;
    const ore = METALS.find(m => m.id === metal).ore;
    const need = TILES.find(t => t.key === ore).minPick;
    const have = ITEM[`${TOOL_GRADES[i - 1][0]}_pick`].power;
    if (need > have) gaps.push(`${ore} (needs ${need}, the ${TOOL_GRADES[i - 1][0]} pick has ${have})`);
    check(need <= have || KNOWN_CONTRACT_GAPS.has(ore), `ore ${ore}: minPick ${need} is above the ${TOOL_GRADES[i - 1][0]} pick power ${have}`);
    check(need > have || !KNOWN_CONTRACT_GAPS.has(ore), `ore ${ore}: listed in KNOWN_CONTRACT_GAPS but the gap is gone, remove it`);
  });
  return gaps;
}

// ---------------------------------------------------------------- loot, drops, shops
function checkLoot() {
  for (const key of [...CHEST_TABLES, ...BOSSES.map(b => `bag_${b}`)]) check(LOOT_TABLES[key], `loot table ${key} missing`);
  const inTable = {};
  for (const [key, table] of Object.entries(LOOT_TABLES)) {
    for (const entry of table) {
      const items = entry.pick ? entry.pick.map(p => p.item) : [entry.item];
      for (const id of items) {
        check(ITEM[id], `loot ${key}: unknown item ${id}`);
        (inTable[id] ??= new Set()).add(key);
      }
      if (!entry.pick) check(entry.chance > 0 && entry.chance <= 1, `loot ${key}: bad chance for ${entry.item}`);
    }
  }
  for (const key of CHEST_TABLES) {
    const exclusive = LOOT_TABLES[key].filter(e => e.pick).flatMap(e => e.pick.map(p => p.item)).filter(id => inTable[id].size === 1);
    check(exclusive.length > 0, `loot ${key}: no exclusive item`);
  }
  for (const [key, table] of Object.entries(LOOT_TABLES)) {
    for (let seed = 1; seed <= 300; seed++) {
      const roll = rollLoot(key, rng(seed));
      check(roll.every(r => ITEM[r.id] && Number.isInteger(r.n) && r.n >= 1), `rollLoot ${key}: bad result`);
      if (key.startsWith("chest_")) check(roll.length >= 3, `rollLoot ${key}: a chest with fewer than 3 items (seed ${seed})`);
    }
  }
  for (const boss of BOSSES) {
    const unique = new Set(ITEMS.filter(i => LOOT_TABLES[`bag_${boss}`][0].pick.some(p => p.item === i.key)).map(i => i.key));
    for (let seed = 1; seed <= 100; seed++) check(openBag(boss, rng(seed)).some(r => unique.has(r.id)), `openBag ${boss}: no unique item (seed ${seed})`);
  }
  check(rollLoot("chest_cave", rng(5)).map(r => r.id).join() === rollLoot("chest_cave", rng(5)).map(r => r.id).join(), "rollLoot is not deterministic");
  let threw = false;
  try { rollLoot("no_such_table", rng(1)); } catch { threw = true; }
  check(threw, "rollLoot must throw on an unknown table");
}

function checkDrops() {
  for (const key of CREATURES) {
    const entry = DROPS[key];
    check(entry, `creature ${key} has no drops`);
    if (!entry) continue;
    const d = dropsFor(key);
    check(d.rolls.length + d.guaranteed.length > 0, `creature ${key}: empty drops`);
    check(d.coins && d.coins[0] >= 0 && d.coins[1] >= d.coins[0], `creature ${key}: bad coins`);
    for (const e of [...d.guaranteed, ...d.rolls]) {
      check(ITEM[e.item], `drops ${key}: unknown item ${e.item}`);
      check(e.n.length === 2 && e.n[0] >= 1 && e.n[1] >= e.n[0], `drops ${key}: bad n for ${e.item}`);
      if (e.chance !== undefined) check(e.chance > 0 && e.chance <= 1, `drops ${key}: bad chance for ${e.item}`);
    }
    if (BOSSES.includes(key)) {
      check(d.bag === `bag_${key}` && LOOT_TABLES[d.bag] && ITEM[d.bag], `boss ${key}: bag missing`);
      check(d.guaranteed.length >= 2, `boss ${key}: needs guaranteed drops`);
      check(d.rolls.some(r => r.item === `trophy_${key}` && r.chance === 0.1), `boss ${key}: trophy at 10% missing`);
    }
  }
  for (const key of Object.keys(DROPS)) check(CREATURES.includes(key), `drops for unknown creature ${key}`);
  for (const key of Object.keys(COINS)) check(CREATURES.includes(key), `coins for unknown creature ${key}`);
}

const FLAG = /^(beat_(vigil|tunnelmaw|amberwing|rimeheart|gearwright|pyrrhos|sovereign)|night_seen|npc_count_\d+)$/;
function checkShops() {
  for (const npc of NPCS) check(SHOPS[npc], `shop ${npc} missing`);
  for (const [npc, shop] of Object.entries(SHOPS)) {
    check(NPCS.includes(npc), `shop for unknown npc ${npc}`);
    check(shop.unlock && Number.isInteger(shop.unlock.tier), `shop ${npc}: unlock.tier missing`);
    if (npc === "nurse") { check(shop.stock.length === 0, "nurse stock must be empty"); continue; }
    check(shop.stock.length >= 8 && shop.stock.length <= 20, `shop ${npc}: ${shop.stock.length} items, need 8-20`);
    const seen = new Set();
    for (const row of shop.stock) {
      const item = ITEM[row.item];
      check(item, `shop ${npc}: unknown item ${row.item}`);
      check(!seen.has(row.item), `shop ${npc}: ${row.item} listed twice`);
      seen.add(row.item);
      if (row.needs?.flag) check(FLAG.test(row.needs.flag), `shop ${npc}: bad flag ${row.needs.flag}`);
      if (row.price !== undefined) check(row.price > 0, `shop ${npc}: bad price`);
      const gate = Math.max(row.needs?.tier ?? 0, shop.unlock.tier);
      if (item) check(item.tier <= gate, `shop ${npc}: ${row.item} (tier ${item.tier}) sold at gate tier ${gate}`);
    }
  }
}

// ---------------------------------------------------------------- minimum counts and the report
function checkCounts() {
  const count = pred => ITEMS.filter(pred).length;
  const min = (n, wanted, what) => check(n >= wanted, `${what}: ${n}, need at least ${wanted}`);
  min(ITEMS.length, MIN_ITEMS, "items");
  min(RECIPES.length, MIN_RECIPES, "recipes");
  min(count(i => i.kind === "accessory" && i.slotGroup !== "boots" && i.slotGroup !== "jump"), 40, "accessories");
  min(count(i => i.kind === "wings"), 4, "wings");
  min(count(i => i.kind === "hook"), 6, "hooks");
  min(count(i => i.kind === "potion"), 35, "potions");
  min(count(i => i.kind === "food"), 8, "food");
  min(count(i => i.kind === "summon"), 8, "summon staffs");
  min(Object.keys(MINIONS).length, 8, "minions");
  min(count(i => i.kind === "spinner"), 5, "spinners");
  min(count(i => i.kind === "boomerang"), 5, "boomerangs");
  min(count(i => i.kind === "bow"), 6, "bows");
  min(count(i => i.kind === "thrown"), 5, "thrown weapons");
  min(count(i => i.kind === "bomb"), 4, "bombs");
  for (let t = 1; t <= 8; t++) min(count(i => i.kind === "sword" && i.tier === t), 3, `swords of tier ${t}`);
  for (let t = 2; t <= 8; t++) min(count(i => i.kind === "gun" && i.tier === t), 2, `guns of tier ${t}`);
  for (const kind of ["pick", "axe", "hammer"]) {
    const powers = ITEMS.filter(i => i.kind === kind).map(i => i.power);
    min(new Set(powers).size, 12, `distinct ${kind} powers`);
  }
  const hooks = ITEMS.filter(i => i.kind === "hook").sort((a, b) => a.reach - b.reach);
  check(hooks.every((h, i) => i === 0 || h.speed >= hooks[i - 1].speed), "hooks: speed must not fall as reach grows");
  const groups = new Set(ITEMS.filter(i => i.slotGroup).map(i => i.slotGroup));
  min(groups.size, 6, "slot groups");
  check(ITEM.heart_crystal.use === "heart" && ITEM.star_crystal.use === "star", "heart and star crystal uses");
  for (const key of ["water_bucket", "lava_bucket", "sunsap_bucket", "empty_bucket", "gremlin_banner", "gloam_charm", "rope", "torch", "frost_torch", "mire_torch", "ember_torch", "crystal_torch", "recall_potion"]) {
    check(ITEM[key], `required item ${key} missing`);
  }
  for (const m of METALS) {
    const oreTile = TILES.find(t => t.key === m.ore);
    check(ITEM[m.bar].icon.c[0] === oreTile.gem, `metal ${m.id}: bar colour ${ITEM[m.bar].icon.c[0]} does not match the ore tile colour ${oreTile.gem}`);
  }
  for (const [metal] of [["copper"], ["ferrite"], ["silvane"], ["aurel"], ["gloomite"], ["cometite"], ["hivesteel"], ["rimesteel"], ["cogmetal"], ["emberite"], ["nullstone"]]) {
    check(ITEM[`${metal}_bar`] && ITEM[`${metal}_ore`], `metal ${metal}: bar or ore missing`);
  }
}

function report() {
  const by = (keyFn, label) => {
    const counts = {};
    for (const i of ITEMS) counts[keyFn(i)] = (counts[keyFn(i)] ?? 0) + 1;
    console.log(`${label}:`, Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(" "));
  };
  console.log(`items: ${ITEMS.length}   recipes: ${RECIPES.length}   projectiles: ${Object.keys(PROJECTILES).length}   buffs: ${Object.keys(BUFFS).length}   armour sets: ${Object.keys(ARMOR_SETS).length}   minions: ${Object.keys(MINIONS).length}`);
  console.log(`loot tables: ${Object.keys(LOOT_TABLES).length}   creatures with drops: ${Object.keys(DROPS).length}   shop stock: ${Object.values(SHOPS).map(s => s.stock.length).join("/")}`);
  by(i => i.kind, "by kind");
  by(i => i.tier, "by tier");
  by(i => i.rarity, "by rarity");
}

checkItems();
checkArmor();
checkMinions();
collectProjectileRefs();
const unusedProjectiles = checkProjectiles();
checkBuffs();
checkRecipes();
checkObtainable();
const pickGaps = checkPickLadder();
checkLoot();
checkDrops();
checkShops();
checkCounts();
report();
if (pickGaps.length) console.log(`CONTRACT GAP (tiles.js vs the pick power ladder), ores a pickaxe of the previous grade cannot mine:\n  ${pickGaps.join("\n  ")}`);
if (unusedProjectiles.length) console.log(`projectiles not used by any item or minion (boss, enemy or spawned by the engine): ${unusedProjectiles.join(" ")}`);

if (failures.length) {
  console.log(`\nFAILED: ${failures.length} problem(s)`);
  for (const f of failures.slice(0, 200)) console.log(" - " + f);
  if (failures.length > 200) console.log(` ... and ${failures.length - 200} more`);
  process.exit(1);
}
console.log("\nOK: all content checks passed");
