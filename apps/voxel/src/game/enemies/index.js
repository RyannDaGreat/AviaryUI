/**
 * Enemy plug-in table for mobs.js. Each enemy file (mushroom, crystal, castle, caves, lattice, night, bosses) exports entries
 * `{def, model, ai, anim, hurt?, death?, variant?}`; this file merges them into the tables mobs.js spreads into its own
 * (MODELS, KINDS, KIND_CAP, think, animate) and holds the small hooks mobs.js calls: hurt, death, tint, spawn gate, spawn picker.
 *
 * Every enemy sticks to one rule: it moves its own body through kit.js `drive` and returns true from `ai`, so the generic steering
 * of mobs.js never runs on it. States named "dive", "rest" or "windup" are not used (mobs.js treats them specially).
 */
import * as THREE from "three";
import {ID, blocks} from "../blocks.js";
import {MUSHROOM_ENEMIES} from "./mushroom.js";
import {CRYSTAL_ENEMIES} from "./crystal.js";
import {CASTLE_ENEMIES} from "./castle.js";
import {CAVE_ENEMIES, batRoost, nestKind, seedHash} from "./caves.js";
import {NIGHT_ENEMIES} from "./night.js";
import {SURFACE_ENEMIES} from "./surface.js"; // four spiders, the hornet and the spore balloon (surface.js)
import {blend, applySignatures, CAVE_SIGNATURES} from "./signatures.js"; // the signature creature of each biome and the cave spiders, under the rarity rule (signatures.js)
import {BIOMES} from "../biomes.js";
import {LATTICE_ENEMIES} from "./lattice.js";
import {PLAGUE_ENEMIES} from "../plague/zombies.js"; // the plague: five more zombies and the rotted animals (plague/zombies.js)
import {BOSSES} from "./bosses.js";
import {BOSS_BAR_RANGE, maxHealthOf} from "./bossbar.js"; // the boss bar model (the HUD reads `mobs.bossList`)
import {addBossDrops} from "../weapons/legend.js";
import {DELVE_ENEMIES} from "./delve.js"; // the dungeon bosses and mini-bosses (dungeons/encounters.js places them)
import {HALLS_ENEMIES} from "./halls.js"; // the Hollow King of the Buried Halls (deep/biomes/halls.js)
import {LOWTIDE_ENEMIES} from "../worlds/lowtide/creatures.js";
import {BUDDY_CREATURES} from "../buddies/creatures.js";
import {SPOOK_ENEMIES} from "../liminal/entities.js"; // the Backrooms creatures: Faceless, Grin, Pale Hound, Greeter, Pipe Lurker (liminal/spook.js places them)
import {BESTIARY} from "../bestiary/index.js"; // savanna and zoo animals, sea life, Buddies, dragons, bandits, pirates (bestiary/)
import {isWaterId} from "../animals.js";
import {biomeSpawn} from "../deep/biomes/spawns.js";
import {lairKeeper} from "../deep/biomes/lairs.js";
import {campCrew} from "../deep/biomes/crews.js";
import {lavaAt} from "../bestiary/underground/ground.js";
import {MOON_ENEMIES} from "../space/creatures.js"; // the Moon's own creatures: Dust Leaper, Dust Wisp, Gritback (space/creatures.js)
import {VAMPIRE_ENEMIES} from "../vampire/creatures.js"; // the vampire castle's thralls, vampires and Lord (vampire/creatures.js)

import {FRONT_ENEMIES} from "../front/soldiers.js"; // the Front's soldiers, one kind per loadout row (front/loadouts.js)
import {FRONT_MACHINES} from "../front/machines.js"; // the Front's drone and tank (front/machines.js)
import {ACT3_GUN_MACHINES} from "../front/machines3.js"; // Act III: armoured car, Steel Hound, coast gun, flak gun
import {COLOSSUS} from "../front/colossus.js"; // the Iron Colossus
import {ALLY_ENTRIES} from "../front/convoy.js"; // the convoy truck (an ally)
import {HOSTAGE_ENTRIES} from "../front/hostage.js"; // the prisoners of Operation Lifeline (allies)
import {CINDER_ENEMIES} from "../worlds/cinder/creatures.js"; // the Cinderlands' Ash Crawler, Ember Wisp, Cinder Wretch and Mossback Grazer (worlds/cinder/creatures.js)
import {ALIEN_ENEMIES} from "../space/aliens.js"; // the Glimmerling, Plasma Spitter and Void Jelly of the Moon and the cube worlds (space/aliens.js)
import {METEOR_ENEMIES} from "../meteors/creatures.js"; // the Moon Man (meteors/creatures.js)
import {GUEST_ENEMIES} from "../liminal/guests.js"; // the pool guests of the Backrooms (liminal/guests.js): last in the table, so no older spawn egg id moves
import {CREW_PEOPLE} from "../tardis/crewkinds.js"; // the Tardis crew: the Doctor and the Schoolteacher (tardis/crewkinds.js)
import {PATCHWORK_ENTRY} from "../lightrods/patchwork.js"; // the Patchwork Golem of the laboratories (lightrods/patchwork.js)
import {K9_ENTRY} from "../tardis/k9.js"; // K9, the robot dog (tardis/k9.js)
import {METEOR_GUARDS} from "../meteors/guards.js"; // the crater guards: Moon Guard, Rock Miner, Crater Warden (meteors/guards.js)

export const ENEMIES = {...BUDDY_CREATURES, ...MUSHROOM_ENEMIES, ...CRYSTAL_ENEMIES, ...CASTLE_ENEMIES, ...CAVE_ENEMIES, ...LATTICE_ENEMIES, ...NIGHT_ENEMIES, ...SURFACE_ENEMIES, ...BOSSES, ...DELVE_ENEMIES, ...HALLS_ENEMIES, ...LOWTIDE_ENEMIES, ...BESTIARY, ...SPOOK_ENEMIES, ...MOON_ENEMIES, ...VAMPIRE_ENEMIES, ...CINDER_ENEMIES, ...METEOR_ENEMIES, ...ALIEN_ENEMIES, ...FRONT_ENEMIES, ...FRONT_MACHINES, ...ACT3_GUN_MACHINES, ...COLOSSUS, ...ALLY_ENTRIES, ...HOSTAGE_ENTRIES, ...PLAGUE_ENEMIES, ...METEOR_GUARDS, ...CREW_PEOPLE, k9: K9_ENTRY, patchwork: PATCHWORK_ENTRY, ...GUEST_ENEMIES};

/** Seconds of the hurt flash (mobs.js FLASH_TIME): the squash of a hit follows it. */
const HIT_FLASH = 0.22;
/** How much a hit squashes the model (share of its size) at the first frame, easing out with the flash. */
const HIT_SQUASH = 0.16;
/** Colour a telegraphing creature blinks toward, and how fast (Hz) and how far (share). */
const TELL_COLOUR = new THREE.Color(1, 0.8, 0.45), TELL_HZ = 7, TELL_MIX = 0.7;
/** Colour a burning creature flickers toward, how fast (Hz) and how far (least share, extra share). */
const BURN_COLOUR = new THREE.Color(1.6, 0.7, 0.2), BURN_HZ = 5, BURN_MIX = [0.35, 0.35];
/** Share of the old cave pools that the new cave enemies take over underground. */
const NEW_CAVE_SHARE = 0.65;
/** Cave kinds that can hold a monster nest (the dark stone caves; the glowing, built and magma ones have their own creatures), and the share of spawns in a nest that are its kind. */
const NEST_CAVES = new Set(["plain", "mine", "flooded", "ice"]), NEST_PICK = 0.75;
/** Samples of the cave scan: half-width and half-height (blocks) around the spawn spot, and the step between samples. */
const SCAN = {half: 5, up: 3, down: 1, step: 2};
/** Fewest matching blocks for the scan to call a place by its kind. */
const SCAN_MIN = 3;

/** Pure function. A table `{kind: value}` from the entries of every enemy. @example Object.keys(table(e => e.def.name)).includes("mycelid") // true */
const table = pick => Object.fromEntries(Object.entries(ENEMIES).filter(([, e]) => pick(e) !== undefined).map(([k, e]) => [k, pick(e)]));

export const ENEMY_KINDS = table(e => e.def);
applySignatures(BIOMES, kind => ENEMY_KINDS[kind]?.hostile === true); // the night rows of the surface biomes (signatures.js); the zombie's and the nightkite's weights shrink to make room
addBossDrops(ENEMY_KINDS); // the named guns (weapons/legend.js) drop from the bosses that list a word of their name, 30% each
export const ENEMY_CAP = table(e => e.def.cap);
export const ENEMY_MODELS = table(e => variant => e.model(variant));

/** Tables for the think and animate switches of mobs.js. The wrappers count the telegraph timer down and reset and squash the model. */
export const ENEMY_AI = table(e => a => { a.m.tell = Math.max(0, (a.m.tell ?? 0) - a.dt); return e.ai(a); });
export const ENEMY_ANIM = table(e => (m, c) => {
  c.g.scale.set(1, 1, 1);
  e.anim?.(m, c);
  const j = HIT_SQUASH * m.flash / HIT_FLASH;
  c.g.scale.x *= 1 + j; c.g.scale.z *= 1 + j; c.g.scale.y *= 1 - j;
});

/** Query. The variant of an enemy (its crystal colour), or {} for kinds without one. @param {string|undefined} given - a colour key to keep */
export const enemyVariant = (kind, given) => ENEMIES[kind]?.variant ? ENEMIES[kind].variant(given?.hue, given) : {};

/** Command. Armour and weak points: the damage after the creature's own rule (called by mobs.js `hurt`). @returns {number} damage to apply */
export const enemyHurt = (mobs, m, amount, fromX, fromZ) => ENEMIES[m.kind]?.hurt ? ENEMIES[m.kind].hurt(m, amount, fromX, fromZ, mobs) : amount;

/** Command. A right click on a creature that answers it itself (its entry's `use(mobs, m, heldKey)`: the Moon's Coin-Op Cheese Robot). @returns {boolean|undefined} whether the click was used; undefined when the kind has no `use` */
export const enemyUse = (mobs, m, heldKey) => ENEMIES[m.kind]?.use?.(mobs, m, heldKey);

/** Command. Extra death effects: a shard of its colour, a broken seal (called by mobs.js `kill`). */
export const enemyDeath = (mobs, m) => ENEMIES[m.kind]?.death?.(mobs, m);

/**
 * Command. Blinks a telegraphing creature toward a warm white so its wind-up reads, and flickers a burning one (a zombie in the sun) toward
 * orange (called by mobs.js `animate` after it sets the colour). A kind with a `tint` entry sets its own body colour first.
 */
export function enemyTint(m) {
  if (!ENEMIES[m.kind]) return;
  ENEMIES[m.kind].tint?.(m); // a kind that sets its own body colour (the Fire Elemental: hot slag, or grey when doused)
  if (m.burning || m.fire > 0) m.model.lit.color.lerp(BURN_COLOUR, BURN_MIX[0] + BURN_MIX[1] * Math.abs(Math.sin(m.age * BURN_HZ * Math.PI)));
  if (!(m.tell > 0)) return;
  const mix = (0.5 + 0.5 * Math.sin(m.age * TELL_HZ * Math.PI * 2)) * TELL_MIX;
  m.model.lit.color.lerp(TELL_COLOUR, mix);
}

/** Query. Whether a spawn point may spawn: a boss only while its seal block is in place under it (mobs.js `spawnPointsNear`). */
export function spawnGate(world, s) {
  const seal = ENEMIES[s.kind]?.def.seal;
  return !seal || world.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z)) === ID[seal];
}

/**
 * Command. Publishes the awake bosses in range: `mobs.bossList` (the creatures, a reused array, for the boss bar: bossbar.js) and the nearest real boss as `mobs.boss`
 * (name, health, full health, or null: the music reads it). A kind counts for the bar with `def.boss` or `def.phaseMarks`, within its `def.engage` blocks (default BOSS_BAR_RANGE).
 * Cost with no boss near: one pass over the creature list, two field reads each (called by mobs.js `update`).
 */
export function enemyFrame(mobs, ctx) {
  const list = mobs.bossList ??= [];
  list.length = 0;
  let best = null, bestD = Infinity;
  for (const m of mobs.list) {
    const def = m.def;
    if (!def.boss && !def.phaseMarks) continue;
    if (m.state === "dormant") continue;
    const d = Math.hypot(m.body.x - ctx.player.x, m.body.z - ctx.player.z);
    if (d >= (def.engage ?? BOSS_BAR_RANGE)) continue;
    list.push(m);
    if (def.boss && d < bestD) { best = m; bestD = d; }
  }
  mobs.boss = best && {name: best.def.name, health: best.health, max: maxHealthOf(best)};
}

/**
 * Query. What fills the cell at a point: "air", "water", "lava" (a block's `liquid`), "solid", or "none" (not loaded).
 * @example mediumAt({getBlock: () => 0}, 1, 2, 3) // "air"
 */
const mediumAt = (world, x, y, z) => { const id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return id === 0 ? "air" : id < 0 ? "none" : blocks[id].liquid ?? "solid"; };

/**
 * Command. Spawns an enemy, or its swarm (a few around one spot) when its definition has a `swarm` range. Stops at the kind's density (`cap`: how many natural spawning keeps within mobs.js DENSITY_RADIUS of the spot).
 * @returns {Mob[]} what was spawned
 */
export function spawnEnemy(mobs, kind, x, y, z) {
  const def = ENEMY_KINDS[kind], alive = mobs.countNear(kind, x, z);
  const range = def.swarm ?? def.herd; // a herd (grazers of the underground biomes) also shares a group id and a home
  const want = range ? range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1)) : 1;
  const n = Math.min(want, def.cap - alive);
  const hue = enemyVariant(kind).hue, made = [], group = def.herd && n > 1 ? mobs.nextGroup++ : undefined, home = [x, z];
  for (let i = 0; i < n; i++) {
    const ox = i ? (Math.random() - 0.5) * 3 : 0, oz = i ? (Math.random() - 0.5) * 3 : 0;
    if (i && mediumAt(mobs.world, x + ox, y, z + oz) !== mediumAt(mobs.world, x, y, z)) continue; // a swarm or herd member starts in the same medium (air, or lava for the school)
    made.push(mobs.spawn(kind, x + ox, y, z + oz, {variant: {hue}, group, home}));
  }
  return made;
}

/* ---------- where each cave enemy lives ---------- */

/** Pure function. The kind of place a block key belongs to, or null. @example placeOf("crystal_azure") // "crystal" */
export function placeOf(key) {
  if (/^(crystal_|spike_|xtal_|geode_shell)/.test(key)) return "crystal";
  if (/^(lum|moonturf|sporegrass|cap_|spore)/.test(key)) return "mushroom";
  if (/^(mine_)/.test(key)) return "mine";
  if (/^(hull_|core_glow)/.test(key)) return "lattice";
  if (/^(keep_|tome_shelf|chain|hang_lantern|lock_|spike_plate|seal_)/.test(key)) return "keep";
  if (/^(lushmoss|berry_vine|hangvine)/.test(key)) return "lush";
  if (/^(magmarock|lava)/.test(key)) return "magma";
  if (/^(frostrock|icicle|ice$)/.test(key)) return "ice";
  if (/^(cinder_glass|ash$)/.test(key)) return "underworld"; // the islands of the underworld (deep/)
  if (/^(water_|kelp|seaweed)/.test(key)) return "flooded"; // flooded caves and the Flooded Deep (deep/)
  return null;
}

/** Lookup by block id (built when first needed: the registry is complete by then). */
let placeById = null;

/**
 * Query. What kind of cave surrounds a spot, by counting marker blocks in a sparse sample: "crystal", "mushroom", "keep", "lush",
 * "magma", "ice", "mine", "lattice", "flooded", "underworld" or "plain" (fewer than SCAN_MIN markers of any kind).
 */
export function caveKind(world, x, y, z) {
  placeById ??= blocks.map(b => placeOf(b.key));
  const hits = {};
  for (let dy = -SCAN.down; dy <= SCAN.up; dy += SCAN.step) for (let dz = -SCAN.half; dz <= SCAN.half; dz += SCAN.step) for (let dx = -SCAN.half; dx <= SCAN.half; dx += SCAN.step) {
    const id = world.getBlock(x + dx, y + dy, z + dz);
    const place = id > 0 ? placeById[id] : null;
    if (place) hits[place] = (hits[place] ?? 0) + 1;
  }
  const [best, n] = Object.entries(hits).sort((p, q) => q[1] - p[1])[0] ?? [];
  return n >= SCAN_MIN ? best : "plain";
}

/**
 * Weights [[kind, weight]] of the enemies of each cave kind. Bats are not in these rows: they live only in dark, roomy bat regions of the
 * BAT_CAVES kinds (caves.js `batRoost`). Zombies walk the plain dark caves and the old mines.
 */
const OLD_CAVE_POOLS = {
  mushroom: [["mycelid", 3], ["sporedrifter", 2], ["glowsnail", 2], ["puffcap", 2]],
  crystal: [["glintswarm", 3], ["shardhopper", 3], ["prismeye", 2], ["geodebrute", 1]],
  keep: [["hollowarmor", 3], ["cellghost", 2], ["wickimp", 2], ["pagefly", 2]],
  lush: [["snarevine", 2], ["mudmaw", 3], ["glowmoth", 3]],
  magma: [["magmaleaper", 4], ["wickimp", 1], ["mite", 2]],
  ice: [["dripfang", 4], ["mite", 1]],
  mine: [["mudmaw", 3], ["dripfang", 2], ["zombie", 3], ["mite", 1]],
  lattice: [["sentinel", 3], ["wardrone", 3]],
  flooded: [["dripfang", 3], ["mudmaw", 2]],
  underworld: [["magmaleaper", 4], ["wickimp", 3], ["mite", 2]],
  plain: [["zombie", 3], ["mudmaw", 1]],
};
export const CAVE_POOLS = Object.fromEntries(Object.entries(OLD_CAVE_POOLS).map(([cave, rows]) => [cave, CAVE_SIGNATURES[cave] ? blend(rows, CAVE_SIGNATURES[cave]) : rows])); // the cave spiders and the balloon take their share of the old rows (signatures.js)
/** Cave kinds that can hold a bat roost (dark stone caves; not the glowing crystal, mushroom or magma caves, nor the built keep and lattice), and the share of spawns there that are bats when the spot is a roost. */
export const BAT_CAVES = new Set(["plain", "mine", "ice", "flooded"]), BAT_SHARE = 0.5;

/**
 * Query. A cave enemy kind for a floor spot, or undefined to let mobs.js use its old pools. In a deep biome (or the margin of one) its own
 * creatures come first (deep/biomes/spawns.js), the passive ones too: the spot is tested the same way afterwards. Elsewhere most of the time
 * the new pools of the kind of cave win; in a bat roost (caves.js `batRoost`) half of them are a colony of bats.
 *
 * @param {number} x @param {number} y @param {number} z - the air cell above the floor
 * @param {(pairs: Array) => string} pick - weighted picker
 */
export function caveEnemy(world, x, y, z, pick) {
  const keeper = lairKeeper(world, x, y, z); // a nook lair's keeper near its hoard chest (deep/biomes/lairs.js)
  if (keeper) return keeper;
  const crew = campCrew(world, x, y, z, pick); // the people of a hostile camp near its chest (deep/biomes/crews.js)
  if (crew) return crew;
  const own = biomeSpawn(world.terrain, x, y, z, pick);
  if (own) return own;
  const nest = nestKind(seedHash(String(world.seed)), x, y, z); // a nest in the plain, mined, flooded and ice caves: most spawns here are its kind (caves.js NEST)
  if (nest && NEST_CAVES.has(caveKind(world, x, y, z)) && Math.random() < NEST_PICK) return nest;
  if (Math.random() > NEW_CAVE_SHARE) return undefined;
  const kind = caveKind(world, x, y, z);
  if (BAT_CAVES.has(kind) && Math.random() < BAT_SHARE && batRoost(world, x, y, z)) return "gloombat";
  return pick(CAVE_POOLS[kind]);
}

/**
 * Query. A lava cell with lava above it near a start height, or null: where a magma eel or a fire minnow can start (deep/biomes/spawns.js `lava` rows).
 */
export function findLavaCell(world, x, y0, z, tries = 18) {
  for (let k = 0; k < tries; k++) {
    const y = Math.max((world.minY ?? 0) + 2, Math.min(100, y0 + Math.floor((Math.random() - 0.5) * 20)));
    if (lavaAt(world, x, y, z) && lavaAt(world, x, y + 1, z)) return y;
  }
  return null;
}

/**
 * Query. A water cell with water above it near a start height, or null: where a cavefin can start (flooded caves are rare, so the
 * ordinary floor search of mobs.js seldom lands there).
 */
export function findWaterCell(world, x, y0, z, tries = 18) {
  for (let k = 0; k < tries; k++) {
    const y = Math.max((world.minY ?? 0) + 2, Math.min(100, y0 + Math.floor((Math.random() - 0.5) * 20))); // down to the world floor (the deep band's, or 0 in an Age)
    if (isWaterId(world.getBlock(x, y, z)) && isWaterId(world.getBlock(x, y + 1, z))) return y;
  }
  return null;
}
