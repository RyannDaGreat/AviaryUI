// Unit checks of the front-line arsenal (no browser): every new gun, ammo, attachment and armour piece is registered once with an icon, a
// description of at most 12 words, a recipe or a loot source; gun data is consistent with the firing code; weapon levels, attachments and
// the saved state behave; the loot tables only name real items. Usage: node apps/voxel/tests/weapons.mjs
import assert from "node:assert/strict";
import {items, ITEM, recipes} from "../src/game/items.js";
import {GUNS, AMMO} from "../src/game/military/data.js";
import {MILITARY_POSES as POSES} from "../src/game/military/poses.js";
import {WEAPON_GUNS as FIRST_GUNS, MORE_GUNS, WEAPON_AMMO as FIRST_AMMO, ATTACHMENTS, MILITARY_SETS as FIRST_SETS} from "../src/game/weapons/data.js";
import {BATCH3_GUNS, BATCH3_AMMO, BATCH3_SETS, BLADES} from "../src/game/weapons/batch3.js";

import {ARSENAL_LOADOUTS} from "../src/game/front/weapon_loadouts.js";
import {registerWeaponSfx} from "../src/game/weapons/sounds.js";
import {RELOAD_SCRIPTS} from "../src/game/sfx/gunwire.js";
import {BATCH5_GUNS, BATCH5_AMMO} from "../src/game/weapons/batch5.js";
import {wornEffects, wornLines, effectLine} from "../src/game/armor/catalog.js";
import {SET_BONUS, PIECE_PERKS, SET_SIZE} from "../src/game/weapons/setbonus.js";
import {LEGENDS, LEGEND_BASES, RARITIES, rarityOf, variantOf, withPerk, isFreeShot, addBossDrops, BOSS_DROP_CHANCE} from "../src/game/weapons/legend.js";
import {SHELL_TYPES, nextShell, mountDirection, fireVariantShell, mountedGunStep, MOUNT_AMMO} from "../src/game/weapons/mounts.js";
import {BENCH_ATTACHMENTS, mostWorn, repairGun, benchTileRecipes, REPAIR_SHARE} from "../src/game/weapons/bench.js";
import {blocks} from "../src/game/blocks.js";
import {BATCH6_AMMO} from "../src/game/weapons/batch6.js";
import {BOWS, ARROWS} from "../src/game/weapons/bows.js";
import {reloadCost, shellIsFree} from "../src/game/weapons/pouch.js";
import {SHIELDS, guardHit, Guard} from "../src/game/weapons/shield.js";
import {wheelChoices, segmentAt, takeSlot, Wheel} from "../src/game/weapons/wheel.js";
import {Input, ACTIONS} from "../src/game/input.js";
import {SKINS, skinRgb, skinLook, wearsSkin, gunSeed, CAMO_KINDS, INSPECT_KEYS} from "../src/game/weapons/skins.js";
import {ID} from "../src/game/blocks.js";
import {CREDIT, STOCK, ARMORY_SHOPS, creditsFor, offerOf} from "../src/game/weapons/armory.js";
import {beachKeeperRow, payCredits} from "../src/game/front/armory.js";
import {HOOKS} from "../src/game/front/hooks.js";
import {SHOPS} from "../src/game/trades.js";
import {MODES, GUN_LADDER, TDM_TARGET, WAVE_REST, newMatch, addPlayer, dropPlayer, applyKill, applyCreature, nextWave, rangePoints, waveSize, waveCrew, scoreRows, headline, arenaBoxes, startSpot, loadoutFor, gunFor, SITES} from "../src/game/weapons/arena.js";
import {ArenaRun} from "../src/game/weapons/arena_run.js";
import {modeLines} from "../src/game/weapons/arena_commands.js";
import {ARENA_PLACES} from "../src/game/weapons/arena_places.js";
import {Mastery, CHALLENGES, FAR_KILL, addHit, newlyDone, nextSkin, masteryLines} from "../src/game/weapons/mastery.js";
import {Guns} from "../src/game/military/guns.js";
import {HitFeed, hitKind, screenPercent, numberText, MARK_TIME, NUMBER_LIFE} from "../src/game/weapons/hitfeed.js";
import {ATTACH2} from "../src/game/weapons/attach2.js";
import {passKind, wallScale, grazes, reflect, THIN_HARDNESS, KEEP_THIN} from "../src/game/weapons/ballistics.js";
import {blocks as blockTable} from "../src/game/blocks.js";
import {MELEE} from "../src/game/weapons/melee.js";
import {pullVelocity, arrived, Grapple} from "../src/game/weapons/grapple.js";
import {chainTargets, applyAmmoEffects, updateChilled} from "../src/game/weapons/ammofx.js";
import {nearestMob, turretStep, supply} from "../src/game/weapons/deployables.js";
import {THROWN, Clouds, faces, smokePoint, mineTriggered, runEffect} from "../src/game/weapons/thrown.js";
import {WEAPONS, isArsenalWeapon} from "../src/game/arsenal/designs.js";
import {WEAPON_MODELS} from "../src/game/weapons/models.js";
import {gunModelOf} from "../src/game/arsenal/gunsmith.js";

const WEAPON_GUNS = {...FIRST_GUNS, ...MORE_GUNS, ...BATCH3_GUNS, ...BATCH5_GUNS, ...BOWS}, WEAPON_AMMO = {...FIRST_AMMO, ...BATCH3_AMMO, ...BATCH5_AMMO, ...BATCH6_AMMO, ...ARROWS}, MILITARY_SETS = [...FIRST_SETS, ...BATCH3_SETS];
import {WEAPON_GUN_ART} from "../src/game/weapons/icons.js";
import {levelOf, xpForLevel, hitXp, levelProgress, activeAttachments, tuned, unlockLines} from "../src/game/weapons/progress.js";
import {Levels} from "../src/game/weapons/levels.js";
import {FieldGuide, weaponEntry, rarityLines} from "../src/game/sundries/fieldguide.js";
import {FRONT_TABLES} from "../src/game/front/loot.js";
import {lootFor, TABLES} from "../src/game/loot.js";

/** Most words in an item description (descriptions.js MAX_DESC_WORDS). */
const MAX_WORDS = 12;
/** Icon grid. */
const GRID = 16;

let count = 0;
/** Async tests are started in order and all awaited before the summary line (an assertion in one rejects `finished`). */
const running = [];
const test = (name, fn) => { const r = fn(); running.push(Promise.resolve(r).then(() => { count++; console.log("ok  ", name); })); };

test("progress: levels, xp, tuned doctests", () => {
  assert.equal(levelOf(0), 1); assert.equal(levelOf(60), 2); assert.equal(levelOf(959), 4); assert.equal(levelOf(960), 5);
  assert.equal(xpForLevel(5), 960);
  assert.equal(hitXp(5, 5, {}), 5); assert.equal(hitXp(10, 5, {head: true}), 15); assert.equal(hitXp(5, 5, {killed: true}), 15);
  assert.deepEqual(levelProgress(100), {level: 2, into: 40, need: 180});
  assert.deepEqual(activeAttachments(2, ["scope_x4", "suppressor"]), []);
  assert.deepEqual(activeAttachments(5, ["suppressor", "scope_x4"]), ["scope_x4", "suppressor"]);
  const base = {dmg: 10, mag: 30, reload: 2, spread: 1, flash: 0.14};
  assert.equal(tuned(base, "x", 1, []).dmg, 10); assert.equal(tuned(base, "x", 9, []).dmg, 13);
  assert.equal(tuned(base, "x", 9, ["extended_mag"]).mag, 54); assert.equal(tuned(base, "x", 5, ["suppressor"]).quiet, true);
  assert.equal(tuned(base, "x", 5, ["suppressor"]).flash, 0.03); assert.equal(tuned({...base, flash: 0.02}, "x", 5, ["suppressor"]).flash, 0.02);
  assert.equal(tuned(base, "x", 3, ["scope_x4"]).zoom, 0.4); assert.equal(tuned({...base, zoom: 0.2}, "x", 3, ["scope_x4"]).zoom, 0.2);
  assert.equal(unlockLines(3)[0], "Level 3: Scope (unlocked)"); assert.equal(unlockLines(1)[0], "Level 3: Scope");
  // level 1 changes nothing; bonuses only grow and stay under their ceilings however high the level
  const t = lvl => tuned(base, "x", lvl, []);
  assert.deepEqual([t(1).dmg, t(1).mag, t(1).reload], [10, 30, 2]);
  for (let l = 2; l < 400; l++) assert.ok(t(l).dmg > t(l - 1).dmg && t(l).dmg < 16 && t(l).reload < t(l - 1).reload && t(l).reload > 1.4);
});

test("data: every new gun is consistent with the firing code", () => {
  for (const [key, g] of Object.entries(WEAPON_GUNS)) {
    assert.ok(g.ammo.length > 0 && g.ammo.every(k => AMMO[k] || WEAPON_AMMO[k]), `${key} ammo`);
    assert.ok(POSES[g.pose], `${key} pose ${g.pose}`);
    assert.ok(g.dmg > 0 && g.mag > 0 && g.reload > 0 && g.cooldown > 0 && g.range > 0 && g.flash > 0 && g.sfx, `${key} numbers`);
    assert.ok(g.desc.split(/\s+/).length <= MAX_WORDS, `${key} desc "${g.desc}"`);
    if (g.proj) assert.ok(["flare", "grenade", "rocket", "plasma", "arrow"].includes(g.proj.kind) && g.proj.speed > 0, `${key} proj`);
    if (g.falloff) assert.ok(g.falloff[0] < g.falloff[1] && g.falloff[2] > 0 && g.falloff[2] <= 1, `${key} falloff`);
    const art = WEAPON_GUN_ART[key];
    assert.ok(art && art.length <= GRID && art.every(r => r.length <= GRID), `${key} icon art fits ${GRID}x${GRID}`);
    assert.ok(art.some(r => /[^.\s]/.test(r)), `${key} icon is not empty`);
  }
  for (const key of Object.keys(WEAPON_GUN_ART)) assert.ok(WEAPON_GUNS[key], `art for unknown gun ${key}`);
  assert.ok(Object.keys(WEAPON_GUNS).length >= 23);
});

test("models: every model is well formed and sits in the registry", () => {
  const RIGS = new Set(["mag", "shells", "tube", "breech", "revolver"]);
  for (const [key, m] of Object.entries(WEAPON_MODELS)) {
    assert.ok(WEAPON_GUNS[key], `model for unknown gun ${key}`);
    assert.ok(m.muzzle && m.muzzle[0] <= GRID + 1 && m.muzzle[1] <= GRID, `${key} muzzle`);
    for (const [x0, y0, z0, x1, y1, z1] of m.boxes) assert.ok(x1 > x0 && y1 > y0 && z1 > z0 && x0 >= 0 && x1 <= GRID + 1 && y0 >= 0 && y1 <= GRID, `${key} box ${[x0, y0, x1, y1]}`);
    for (const [part, idx] of Object.entries(m.parts)) assert.ok(idx.every(i => m.boxes[i]), `${key} part ${part}`);
    assert.ok(RIGS.has(m.rig.kind), `${key} rig ${m.rig.kind}`);
    if (m.rig.rack) assert.ok(m.parts[m.rig.rack.part], `${key} rack part`);
    assert.equal(gunModelOf(items[ITEM[key]]), m);
  }
  assert.ok(Object.keys(WEAPON_MODELS).length >= 20);
});

test("thrown: designs, items, smoke clouds, mines and flashbangs", () => {
  for (const [key, w] of Object.entries(THROWN)) {
    assert.ok(isArsenalWeapon(key) && WEAPONS[key] === w && items[ITEM[key]].arsenal === key, `${key} is an arsenal weapon`);
    assert.equal(w.kind, "grenade"); assert.ok(w.speed > 0 && w.gravity > 0 && w.desc.split(/\s+/).length <= MAX_WORDS);
    assert.ok(w.fuse > 0 || w.mine || w.turret, `${key} needs a fuse, to be a mine or a turret`);
  }
  assert.equal(faces([0, 0, 0], [0, 0, -1], [0, 0, -5], 0.2), true); assert.equal(faces([0, 0, 0], [0, 0, -1], [0, 0, 5], 0.2), false);
  assert.deepEqual(smokePoint([10, 5, 10], 4, 1, 0, 0), [14, 5, 10]);
  const puffs = [], blinded = [], mob = {def: {hostile: true}, health: 5, state: "aim", bst: {}, body: {x: 0, y: 0, z: 0, h: 1}};
  const game = {particles: {add: (...a) => puffs.push(a)}, mobs: {near: () => [mob]}};
  const clouds = new Clouds(game); clouds.add([0, 1, 0], 4, 10);
  clouds.update(0.5); assert.ok(puffs.length > 10, "smoke puffs"); assert.ok(mob.bst.restT > 0 && mob.state === "chase", "a shooter in smoke loses its aim");
  assert.ok(clouds.covers([1, 1, 1]) && !clouds.covers([20, 1, 0]));
  clouds.update(10); assert.equal(clouds.list.length, 0, "the cloud ends");
  const mine = {age: 0, weapon: THROWN.claymore_mine, pos: [0, 0, 0]};
  assert.equal(mineTriggered(game, mine, 0.1), false, "not armed yet");
  mine.age = 2; assert.equal(mineTriggered(game, mine, 0.1), true, "armed and a hostile is near");
  game.mobs.near = () => [{def: {hostile: false}, health: 5}]; mine.look = 0; assert.equal(mineTriggered(game, mine, 0.1), false, "a friendly creature does not set it off");
  assert.equal(runEffect({}, {weapon: THROWN.frag_grenade}), false);
});

test("deployables: the turret picks the nearest visible hostile and runs dry, the crate spills ammo", () => {
  assert.equal(nearestMob([0, 0, 0], [{body: {x: 9, y: 0, z: 0, h: 2}}, {body: {x: 3, y: 0, z: 0, h: 2}}]).body.x, 3);
  const hits = [], tracers = [], near = {def: {hostile: true}, health: 5, body: {x: 4, y: 0, z: 0, h: 2}}, far = {def: {hostile: true}, health: 5, body: {x: 12, y: 0, z: 0, h: 2}}, friend = {def: {hostile: false}, health: 5, body: {x: 2, y: 0, z: 0, h: 2}};
  const game = {mobs: {near: () => [far, friend, near]}, rayShot: () => null, damageMob: (m, d) => hits.push([m, d]), military: {fx: {tracer: (...a) => tracers.push(a)}}, sound() {}, particles: {burst() {}}};
  const turret = {weapon: {turret: {range: 22, damage: 2, every: 0.1, rounds: 3, life: 50}}, pos: [0, 0, 0]};
  assert.equal(turretStep(game, turret, 0.01), false); assert.equal(hits[0][0], near, "shoots the nearest hostile, not the friend or the far one");
  assert.equal(hits.length, 1); turretStep(game, turret, 0.01); assert.equal(hits.length, 1, "waits between rounds");
  turretStep(game, turret, 0.2); turretStep(game, turret, 0.2); assert.equal(hits.length, 3); assert.equal(tracers.length, 3);
  assert.equal(turretStep(game, turret, 0.2), true, "out of rounds");
  game.rayShot = () => ({t: 1}); const hidden = {weapon: turret.weapon, pos: [0, 0, 0]};
  turretStep(game, hidden, 0.01); assert.equal(hits.length, 3, "a wall hides the creature");
  const dropped = [], crateGame = {g: {drops: {spawn: (stack, p) => dropped.push([stack, p])}, particles: {burst() {}}, sound() {}}};
  supply(crateGame, {weapon: THROWN.ammo_drop, pos: [1, 2, 3]});
  assert.equal(dropped.length, THROWN.ammo_drop.supply.length); assert.ok(dropped.every(([stack]) => items[stack.id].key.startsWith("rnd_") && stack.n > 0));
});

test("enemy loadouts: front290's row format, hitscan guns that exist, drops that exist", () => {
  const FIELDS = ["id", "name", "note", "gun", "health", "speed", "role", "tier", "weight", "keep", "aim", "burst", "gap", "reloadSlow", "sight", "look", "drops"];
  const ROLES = new Set(["line", "officer", "sniper", "heavy", "scout"]), ids = new Set();
  for (const r of ARSENAL_LOADOUTS) {
    for (const f of FIELDS) assert.ok(r[f] !== undefined, `${r.id} lacks ${f}`);
    assert.ok(!ids.has(r.id)); ids.add(r.id);
    assert.ok(GUNS[r.gun] && !GUNS[r.gun].proj, `${r.id}: ${r.gun} must be a hitscan gun`);
    assert.ok(ROLES.has(r.role) && r.keep[0] < r.keep[1] && r.tier >= 0 && r.tier <= 5 && r.weight > 0, `${r.id} numbers`);
    assert.ok(r.keep[0] < GUNS[r.gun].range, `${r.id} keeps inside its gun's range`);
    for (const [key, lo, hi, chance] of r.drops) assert.ok(ITEM[key] !== undefined && hi >= lo && chance > 0 && chance <= 1, `${r.id} drop ${key}`);
  }
  assert.ok(ARSENAL_LOADOUTS.length >= 8);
});

test("items: guns, ammo, attachments and armour are registered once, with a description and a way to get them", () => {
  const lootKeys = new Set(Object.values(TABLES).flat().flatMap(roll => roll.rows.map(r => r[0])));
  const madeKeys = new Set(recipes.map(r => r.out));
  const all = [...Object.keys(WEAPON_GUNS), ...Object.keys(WEAPON_AMMO), ...Object.keys(ATTACHMENTS), ...Object.keys(BLADES), ...Object.keys(THROWN), ...MILITARY_SETS.flatMap(s => ["helmet", "vest", "legs", "boots"].map(p => `${s.key}_${p}`))];
  assert.equal(new Set(all).size, all.length);
  for (const key of all) {
    const it = items[ITEM[key]];
    assert.ok(it, `${key} not registered`);
    assert.equal(it.key, key);
    assert.ok(it.desc && it.desc.split(/\s+/).length <= MAX_WORDS, `${key} desc "${it.desc}"`);
    assert.ok(it.icon?.kind, `${key} icon`);
    assert.ok(lootKeys.has(key) || madeKeys.has(key), `${key} has neither a recipe nor a loot source`);
  }
  for (const key of Object.keys(WEAPON_GUNS)) { assert.equal(items[ITEM[key]].kind, "gun"); assert.equal(items[ITEM[key]].mil, true); assert.equal(GUNS[key], WEAPON_GUNS[key]); }
  for (const key of Object.keys(WEAPON_AMMO)) assert.equal(AMMO[key], WEAPON_AMMO[key]);
  // appended last: every new item comes after every older one
  const first = Math.min(...all.map(k => ITEM[k]));
  assert.ok(first > ITEM.pocket_pistol && first > ITEM.burst_grenade && first > ITEM.glint_beam);
});

test("armour: four pieces per set in the right slots, points add up, effects present", () => {
  for (const s of MILITARY_SETS) ["head", "chest", "legs", "feet"].forEach((slot, i) => {
    const it = items[ITEM[`${s.key}_${["helmet", "vest", "legs", "boots"][i]}`]];
    assert.equal(it.slot, slot); assert.equal(it.defense, s.points[i]); assert.equal(it.dur, s.wear); assert.equal(it.kind, "armor");
  });
  assert.equal(items[ITEM.recon_boots].speed, 0.2); assert.equal(items[ITEM.sapper_vest].heat, 0.7);
});

test("loot: front tables name real items, roll without error and hand out the guns", () => {
  for (const [name, rolls] of Object.entries(FRONT_TABLES)) {
    assert.ok(TABLES[name], `${name} not merged into loot.js`);
    for (const {rows} of rolls) for (const [key, lo, hi, weight] of rows) assert.ok(ITEM[key] !== undefined && lo >= 1 && hi >= lo && weight > 0, `${name}: ${key}`);
  }
  const seen = new Set();
  for (let i = 0; i < 400; i++) for (const name of Object.keys(FRONT_TABLES)) for (const s of lootFor("front", i, 20, i * 3, name)) if (s) seen.add(items[s.id].key);
  for (const key of Object.keys(WEAPON_GUNS)) assert.ok(seen.has(key), `${key} never dropped`);
  for (const key of Object.keys(ATTACHMENTS).filter(k => !BENCH_ATTACHMENTS[k] && !ATTACH2[k])) assert.ok(seen.has(key), `${key} never dropped`);
});

test("levels: experience, level-up message, attachments from the pack, save and load", () => {
  const said = [], sounds = [], pack = new Set();
  const game = {player: {mode: "survival"}, inventory: {count: k => pack.has(k) ? 1 : 0}, say: m => said.push(m), sound: n => sounds.push(n)};
  const lv = new Levels(game);
  assert.equal(lv.gunOf("assault_rifle").level, 1); assert.equal(lv.gunOf("assault_rifle").dmg, GUNS.assault_rifle.dmg);
  const first = lv.gunOf("assault_rifle"); assert.equal(lv.gunOf("assault_rifle"), first, "cached while nothing changes");
  lv.gain("assault_rifle", 100);
  assert.equal(lv.level("assault_rifle"), 2); assert.match(said.at(-1), /Assault Rifle is now level 2/); assert.deepEqual(sounds, ["level"]);
  lv.gain("assault_rifle", 900);
  assert.equal(lv.level("assault_rifle"), 5); assert.match(said.at(-1), /Unlocked: Scope, Suppressor/);
  pack.add("suppressor"); lv.look = 0; lv.update(0.1);
  const g = lv.gunOf("assault_rifle");
  assert.ok(g.quiet && g.dmg > GUNS.assault_rifle.dmg && g.key === "assault_rifle");
  assert.equal(lv.gunOf("pocket_pistol").quiet, false); // another gun, no level, no attachment use
  const saved = JSON.parse(JSON.stringify(lv.toJSON())), lv2 = new Levels(game);
  lv2.fromJSON({...saved, gone_gun: 50});
  assert.equal(lv2.level("assault_rifle"), 5); assert.equal(lv2.xp.gone_gun, undefined);
  game.player.mode = "creative"; lv2.look = 0; lv2.update(0.1);
  assert.equal(lv2.gunOf("assault_rifle").zoom, 0.4, "creative mode has every attachment");
});

test("Field Guide weapons page: every gun and blade has an entry, found when first in the pack, saved", () => {
  const said = [], slots = [], b = {x: 0, y: 0, z: 0};
  const game = {inventory: {slots}, player: {body: b, eyeHeight: 1.6}, atlas: {regionOf: () => ({name: "Test Region"})}, sound() {}, say: m => said.push(m)};
  const guide = new FieldGuide(game), keys = guide.entries.weapons.map(w => w.key);
  for (const k of [...Object.keys(FIRST_GUNS), ...Object.keys(MORE_GUNS), ...Object.keys(BATCH3_GUNS), ...Object.keys(BLADES), ...Object.keys(THROWN), "pocket_pistol"]) assert.ok(keys.includes(k), `${k} has no guide entry`);
  assert.ok(!keys.includes("iron_sword") && !keys.includes("stone"));
  slots.push({id: ITEM.assault_rifle, n: 1}, null, {id: ITEM.machete, n: 1}, {id: ITEM.stone, n: 4});
  guide.noteWeapons(3); guide.noteWeapons(4);
  assert.deepEqual([...guide.weapons.keys()], ["assault_rifle", "machete"]);
  assert.equal(guide.weapons.get("machete").day, 3);
  assert.equal(said.filter(m => m.startsWith("Field Guide:")).length, 2);
  const again = new FieldGuide(game); again.start(JSON.parse(JSON.stringify(guide.toJSON())));
  assert.ok(again.weapons.has("assault_rifle"));
  const old = new FieldGuide(game); old.start({creatures: [], plants: []}); assert.equal(old.weapons.size, 0);
  assert.deepEqual(weaponEntry("machete").facts, ["Damage 8", "Reach 3 blocks"]);
  assert.match(weaponEntry("combat_shotgun").facts.join("|"), /Damage 3 x 8 pellets\|Magazine 8\|One shot per click\|Ammo: .*Shell/);
  assert.deepEqual(weaponEntry("frag_grenade").facts, []);
});

test("sounds: every dedicated gun sound is registered and reloads like a real gun", () => {
  const names = [], noop = () => {};
  registerWeaponSfx((name, run, wet) => { assert.equal(typeof run, "function"); assert.equal(typeof wet, "number"); names.push(name); }, {tone: noop, noise: noop, grains: noop, modal: noop});
  for (const k of ["mil_minigun", "mil_carbine", "mil_sawed", "mil_hushlong", "mil_mortar", "mil_pulse", "mil_arc", "mil_storm", "mil_plasma", "mil_ion"]) assert.ok(names.includes(k), k);
  for (const name of names) assert.ok(RELOAD_SCRIPTS[name], `${name} has a reload script`);
  assert.equal(GUNS.minigun.sfx, "mil_minigun"); assert.equal(GUNS.field_mortar.sfx, "mil_mortar");
});

test("ammo effects: explosive blasts, shock chains to the nearest two, frost slows then wears off, armour-piercing breaches", () => {
  const mob = (x, health = 5) => ({body: {x, y: 0, z: 0, h: 1, w: 1, vx: 4, vz: 0}, health});
  const hit = mob(0), a = mob(2), b = mob(4), far = mob(9), dead = mob(1, 0);
  assert.deepEqual(chainTargets([0, 0, 0], [hit, far, b, a, dead], hit, 2, 5), [a, b]);
  const blasts = [], damaged = [], tracers = [];
  const guns = {chilled: new Map(), fx: {tracer: (...t) => tracers.push(t)}, g: {explode: (...x) => blasts.push(x), damageMob: (m, d) => damaged.push([m, d]), mobs: {list: [hit, a, b, far]}, particles: {add() {}}}};
  applyAmmoEffects(guns, hit, [0, 0.5, 0], 10, AMMO.rnd_explosive); assert.equal(blasts.length, 1); assert.equal(blasts[0][3], 1.2);
  applyAmmoEffects(guns, hit, [0, 0.5, 0], 10, AMMO.rnd_shock); assert.deepEqual(damaged.map(([m, d]) => [m, d]), [[a, 5], [b, 5]]); assert.equal(tracers.length, 2);
  applyAmmoEffects(guns, hit, [0, 0.5, 0], 10, AMMO.rnd_frost); assert.equal(guns.chilled.get(hit), 3);
  updateChilled(guns, 1 / 60); assert.ok(hit.body.vx < 4 && hit.body.vx > 3, "slower, not stopped");
  updateChilled(guns, 5); assert.equal(guns.chilled.size, 0, "frost wears off");
  applyAmmoEffects(guns, hit, [0, 0.5, 0], 10, AMMO.rnd_light); assert.equal(blasts.length, 1); assert.equal(guns.chilled.size, 0);
  assert.ok(AMMO.rnd_ap.breach > 2 && AMMO.rnd_ap.pierce >= 4 && AMMO.rnd_thermite.burn > 3 && AMMO.rnd_thermite.fire);
  assert.ok(GUNS.assault_rifle.ammo.includes("rnd_ap") && GUNS.pocket_pistol.ammo.includes("rnd_shock") && !GUNS.double_barrel.ammo.includes("rnd_ap"));
});

test("armour set bonuses: a full set gives its bonus, three pieces do not, perks add up", () => {
  const def = key => items[ITEM[key]], full = set => ["helmet", "vest", "legs", "boots"].map(p => def(`${set}_${p}`));
  for (const set of Object.keys(SET_BONUS)) assert.equal(full(set).filter(d => d.set === set && d.setBonus === SET_BONUS[set]).length, SET_SIZE, `${set} pieces carry the bonus`);
  for (const key of Object.keys(PIECE_PERKS)) assert.ok(ITEM[key] !== undefined, `perk piece ${key} exists`);
  const plain = wornEffects(full("recon").map(d => ({...d, set: undefined, setBonus: undefined}))), recon = wornEffects(full("recon"));
  assert.equal(recon.points, plain.points); assert.equal(recon.sets.length, 1); assert.equal(recon.sets[0].key, "recon");
  assert.ok(recon.speed >= 0.35 && recon.jump >= 0.2 && recon.glow >= 9, "recon bonus and helmet perk");
  assert.equal(wornEffects(full("recon").slice(0, 3)).sets, undefined); assert.ok(wornEffects(full("recon").slice(0, 3)).speed < 0.35, "three pieces: no bonus");
  assert.equal(wornEffects(full("heavy")).points, wornEffects(full("heavy").map(d => ({...d, set: undefined}))).points + 8);
  assert.equal(wornEffects([def("recon_vest"), def("heavy_boots"), def("field_helmet"), def("pilot_legs")]).sets, undefined, "mixed pieces: no bonus");
  assert.match(wornLines(recon).join("|"), /Full recon set: You run 35% faster/);
  assert.match(effectLine(def("recon_vest")), /^Full recon set:/); assert.match(effectLine(def("recon_boots")), /^Swims|faster|Full recon set/);
});

test("named guns: variants of a base gun with a perk, rarities, thrifty shots, boss drops, loot", () => {
  for (const [key, l] of Object.entries(LEGENDS)) {
    const gun = GUNS[key], base = GUNS[l.base];
    assert.ok(gun && base && gun.perk === l.perk && gun.perk.line, `${key} registered with a perk`);
    assert.ok(RARITIES.includes(rarityOf(gun)) && rarityOf(gun) !== "common", `${key} rarity`);
    assert.ok(gun.ammo !== base.ammo && gun.ammo.join() === base.ammo.join(), `${key} has its own copy of the ammo list`);
    assert.equal(items[ITEM[key]].gun, key); assert.ok(items[ITEM[key]].desc.split(/\s+/).length <= MAX_WORDS, `${key} desc`);
    assert.ok(gun.dmg >= base.dmg && gun.name !== base.name);
  }
  assert.equal(GUNS.widowmaker.dmg, GUNS.marshal_revolver.dmg * 1.5);
  assert.equal(rarityOf(GUNS.pocket_pistol), "common"); assert.equal(rarityOf(GUNS.assault_rifle), "uncommon"); assert.equal(rarityOf(GUNS.minigun), "rare");
  assert.equal(withPerk(GUNS.assault_rifle, AMMO.rnd_rifle), AMMO.rnd_rifle);
  const marksman = withPerk(GUNS.last_word, AMMO.rnd_long); assert.equal(marksman.pierce, AMMO.rnd_long.pierce + 3);
  const hell = withPerk(GUNS.hellbringer, AMMO.rnd_rifle); assert.ok(hell.fire && hell.burn === 5);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(n => isFreeShot(GUNS.free_lunch, n)), [false, false, true, false, false, true]);
  const kinds = {lord: {name: "Vampire Lord", boss: true, drops: []}, dragon: {name: "Cinder Dragon", boss: true}, cow: {name: "Cow", drops: []}};
  assert.ok(addBossDrops(kinds) >= 3); assert.equal(addBossDrops(kinds), 0, "once only");
  assert.ok(kinds.lord.drops.some(d => d[0] === "widowmaker" && d[3] === BOSS_DROP_CHANCE) && kinds.dragon.drops.some(d => d[0] === "hellbringer") && kinds.cow.drops.length === 0);
  assert.equal(weaponEntry("mercy").facts.at(-1), "Perk: Each kill heals you three."); assert.ok(weaponEntry("mercy").facts.includes("Rarity: Epic"));
  const seen = new Set();
  for (let i = 0; i < 3000; i++) for (const name of ["front_officer", "front_heavy", "front_armoury"]) for (const s of lootFor("front", i, 20, i * 3, name)) if (s) seen.add(items[s.id].key);
  for (const key of Object.keys(LEGENDS)) assert.ok(seen.has(key), `${key} never dropped`);
  assert.deepEqual(Object.keys(LEGEND_BASES), Object.keys(LEGENDS));
});

test("vehicle weapons: shell types cycle, variant shells fly or scatter, the jeep gun uses rifle rounds and keeps to its arc", () => {
  assert.deepEqual(SHELL_TYPES.map(nextShell), ["tank_ap_shell", "tank_canister", "tank_shell"]);
  for (const k of Object.keys(MOUNT_AMMO)) assert.ok(AMMO[k] && items[ITEM[k]].kind === "ammo" && recipes.some(r => r.out === k) && items[ITEM[k]].desc.split(/\s+/).length <= MAX_WORDS, k);
  assert.deepEqual(mountDirection([0, 0, 0], [0, 0, -10], [0, 0, -1], 0.34), [0, 0, -1]);
  assert.deepEqual(mountDirection([0, 0, 0], [10, 0, 0], [0, 0, -1], 0.34), [0, 0, -1]);
  const launched = [], traced = [], guns = {launch: (...a) => launched.push(a), trace: (...a) => traced.push(a)}, g = {military: {guns}};
  assert.equal(fireVariantShell(g, "tank_shell", [0, 0, 0], [0, 0, -1]), false, "the plain shell is the caller's");
  assert.equal(fireVariantShell(g, "tank_ap_shell", [0, 0, 0], [0, 0, -1]), true); assert.equal(launched.length, 1); assert.equal(launched[0][0].proj.kind, "rocket");
  assert.equal(fireVariantShell(g, "tank_canister", [0, 0, 0], [0, 0, -1]), true); assert.equal(traced.length, 10);
  const said = [], taken = [], bursts = [];
  const world = {raycast: () => ({t: 30})}, player = {mode: "survival", eye: [0, 5, 0], dir: [0, 0, -1]};
  const jeep = {g: {military: {guns}, player, world, inventory: {count: () => 5, remove: (k, n) => taken.push([k, n])}, say: m => said.push(m), sound() {}, particles: {burst: (...a) => bursts.push(a)}}, centre: [0, 0, 0], yaw: 0, spec: {halfLen: 2.5}, occupied: true, mgFire: true};
  traced.length = 0; mountedGunStep(jeep, 0.1);
  assert.equal(traced.length, 1); assert.deepEqual(taken, [["rnd_rifle", 1]]); assert.ok(Math.abs(traced[0][0][2] + 2.9) < 1e-9, "muzzle ahead of the bonnet"); assert.ok(traced[0][2][2] < -0.99, "fires ahead");
  mountedGunStep(jeep, 0.01); assert.equal(traced.length, 1, "waits between shots");
  mountedGunStep(jeep, 0.1); assert.equal(traced.length, 2);
  jeep.mgFire = false; mountedGunStep(jeep, 0.2); assert.equal(traced.length, 2, "trigger released");
  jeep.mgFire = true; jeep.g.inventory.count = () => 0; mountedGunStep(jeep, 1.1); assert.match(said.at(-1), /No Rifle Rounds/); assert.equal(traced.length, 2);
  jeep.g.player.mode = "creative"; jeep.mgCool = 0; mountedGunStep(jeep, 0.1); assert.equal(traced.length, 3, "creative needs no rounds");
});

test("gunsmith bench: the block is a station, upgrades tune a gun, the repair kit mends the most worn gun", () => {
  const bench = blocks.find(b => b.key === "gunsmith_bench");
  assert.equal(bench.station, "gunsmith"); assert.equal(items[ITEM.gunsmith_bench].block, bench.id);
  assert.deepEqual(Object.keys(benchTileRecipes()), ["gunsmith_top", "gunsmith_side"]);
  assert.ok(recipes.some(r => r.out === "gunsmith_bench" && r.station === "bench"));
  for (const [key, a] of Object.entries(BENCH_ATTACHMENTS)) {
    assert.ok(ATTACHMENTS[key] === a && items[ITEM[key]] && recipes.some(r => r.out === key && r.station === "gunsmith"), key);
    assert.ok(a.desc.split(/\s+/).length <= MAX_WORDS, key);
  }
  const base = {dmg: 10, mag: 30, reload: 2, spread: 2, kick: 4, flash: 0.14};
  const tuned1 = tuned(base, "x", 1, []), full = tuned(base, "x", 9, Object.keys(BENCH_ATTACHMENTS));
  assert.equal(tuned1.spread, 2); assert.equal(tuned1.kick, 4);
  assert.ok(full.spread < 2 * (1 - 0.3) && full.kick === 4 * (1 - 0.4) && full.reload < 2 * 0.76 && full.dmg > 10 * 1.15);
  assert.deepEqual(activeAttachments(2, ["match_barrel", "heavy_receiver"]), ["match_barrel"]);
  const defs = items, gunId = ITEM.assault_rifle, max = items[gunId].dur, said = [], taken = [];
  const g = {inventory: {slots: [{id: gunId, dur: Math.round(max * 0.2)}, null, {id: ITEM.pocket_pistol, dur: items[ITEM.pocket_pistol].dur}, {id: ITEM.repair_kit, n: 2}], selected: 3, takeOne: i => taken.push(i)}, player: {mode: "survival"}, say: m => said.push(m), sound() {}};
  assert.equal(mostWorn(g.inventory.slots, defs).index, 0);
  repairGun(g, defs); assert.equal(g.inventory.slots[0].dur, Math.round(max * 0.2) + Math.round(max * REPAIR_SHARE)); assert.deepEqual(taken, [3]); assert.match(said.at(-1), /Mended Assault Rifle/);
  g.inventory.slots[0].dur = max; repairGun(g, defs); assert.match(said.at(-1), /Nothing to mend/); assert.equal(taken.length, 1, "no kit is used when nothing is worn");
  assert.ok(items[ITEM.repair_kit].repair && recipes.some(r => r.out === "repair_kit" && r.station === "gunsmith"));
});

test("bows: every bow takes every arrow, arrows carry their effects, each has a recipe", () => {
  for (const [key, b] of Object.entries(BOWS)) {
    assert.equal(b.proj.kind, "arrow"); assert.deepEqual(b.ammo, Object.keys(ARROWS)); assert.equal(GUNS[key], b);
    assert.ok(recipes.some(r => r.out === key), key); assert.ok(b.dmg > 0 && b.proj.speed > 0 && b.proj.gravity > 0, key);
  }
  for (const [key, a] of Object.entries(ARROWS)) { assert.equal(AMMO[key], a); assert.ok(recipes.some(r => r.out === key) && items[ITEM[key]].kind === "ammo", key); }
  assert.ok(ARROWS.rnd_fire_arrow.fire && ARROWS.rnd_blast_arrow.blast && ARROWS.rnd_shock_arrow.shock && ARROWS.rnd_frost_arrow.chill);
  const sfx = {}; registerWeaponSfx((name) => { sfx[name] = true; }, {tone() {}, noise() {}, grains() {}, modal() {}});
  assert.ok(sfx.mil_bow && RELOAD_SCRIPTS.mil_bow);
});

test("melee: spear reaches furthest, hammer hits hardest and slowest, saber is quickest, all in the blade table", () => {
  for (const [key, m] of Object.entries(MELEE)) {
    const it = items[ITEM[key]]; assert.equal(it.kind, "weapon"); assert.equal(BLADES[key], m);
    assert.deepEqual([it.damage, it.reach, it.cooldown], [m.damage, m.reach, m.cooldown]); assert.ok(recipes.some(r => r.out === key), key);
  }
  const all = Object.values(BLADES), most = f => all.reduce((a, b) => f(b) > f(a) ? b : a);
  assert.equal(most(b => b.reach), MELEE.field_spear); assert.equal(most(b => b.damage), MELEE.war_hammer); assert.equal(most(b => b.cooldown), MELEE.war_hammer);
  assert.ok(MELEE.dusk_saber.cooldown < BLADES.machete.cooldown && MELEE.dusk_saber.damage > BLADES.machete.damage);
});

test("grapple hook: the pull eases toward the hook, arriving lets go, the item is a gadget with a recipe and a guide entry", () => {
  assert.deepEqual(pullVelocity([0, 0, 0], [0, 0, 0], [10, 0, 0], 1 / 12), [12, 0, 0]);
  const v = pullVelocity([-30, 0, 0], [0, 0, 0], [10, 0, 0], 1 / 12); assert.ok(v[0] < 0 && v[0] > -30 && Math.abs(v[0] + 3) < 1e-9, "your own speed gives way");
  assert.ok(arrived([0, 0, 0], [1, 0, 0]) && !arrived([0, 0, 0], [9, 0, 0]));
  const it = items[ITEM.grapple_hook]; assert.equal(it.kind, "gadget"); assert.ok(it.grapple > 0 && recipes.some(r => r.out === "grapple_hook") && it.desc.split(/\s+/).length <= MAX_WORDS);
  const body = {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0}, said = [], traced = [], down = new Set();
  const g = {player: {body, get eye() { return [0, 1.6, 0]; }, dir: [1, 0, 0], dead: false, fallDistance: 9}, rayShot: (o, d, r) => r >= 20 ? {t: 20} : null, say: m => said.push(m), sound() {}, input: {isDown: k => down.has(k)}, interact: {held: it}, military: {fx: {tracer: (a, b) => traced.push([a, b])}}};
  const gr = new Grapple(g);
  gr.fire(); assert.ok(gr.hook && gr.hook.to[0] === 20);
  for (let i = 0; i < 10; i++) { gr.update(0.05); body.x += body.vx * 0.05; }
  assert.ok(body.vx > 5 && traced.length === 10 && g.player.fallDistance === 0, "pulled toward the hook, rope drawn");
  down.add("jump"); gr.update(0.05); assert.equal(gr.hook, null, "jump lets go"); assert.ok(body.vx > 5, "speed kept");
  down.clear(); gr.fire(); gr.fire(); assert.equal(gr.hook, null); assert.match(said.at(-1), /Let go/);
  g.rayShot = () => null; gr.fire(); assert.equal(gr.hook, null); assert.match(said.at(-1), /Nothing to hook/);
  g.rayShot = () => ({t: 20}); gr.fire(); body.x = 19.5; gr.update(0.05); assert.equal(gr.hook, null, "arriving lets go");
});

test("Field Guide rarity page: rules first, found named guns best first with their perk, a count of the rest", () => {
  const none = rarityLines(LEGENDS, new Set());
  assert.match(none[0], /Common, Uncommon, Rare, Epic, Legendary/); assert.equal(none.at(-1), `${Object.keys(LEGENDS).length} named guns not found yet.`);
  assert.ok(none.length === 3 && !none.join().includes("Widowmaker"), "perks stay hidden until the gun is found");
  const some = rarityLines(LEGENDS, new Set(["mercy", "widowmaker", "old_faithful"]));
  assert.deepEqual(some.slice(2, 5).map(l => l.split(" (")[0]), ["Widowmaker", "Mercy", "Old Faithful"]);
  assert.equal(some[3], "Mercy (Epic): Each kill heals you three."); assert.equal(rarityLines(LEGENDS, new Set(Object.keys(LEGENDS))).at(-1).includes("not found"), false);
  assert.equal(rarityLines({a: {name: "A", rarity: "epic", perk: {line: "x."}}}, new Set()).at(-1), "1 named gun not found yet.");
});

test("ammo pouch: a quarter fewer rounds from the pack per reload, every fourth shell free, item registered", () => {
  assert.equal(reloadCost(30, true), 23); assert.equal(reloadCost(30, false), 30); assert.equal(reloadCost(3, true), 3);
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(n => shellIsFree(n, true)), [false, false, false, true, false, true]); assert.equal(shellIsFree(4, false), false);
  const it = items[ITEM.ammo_pouch]; assert.equal(it.kind, "gadget"); assert.ok(it.pouch && recipes.some(r => r.out === "ammo_pouch") && it.desc.split(/\s+/).length <= MAX_WORDS);
  assert.ok(weaponEntry("ammo_pouch").facts.length === 0, "an entry with no gun facts");
});

test("shields: front hits are cut, small ones stop dead, side and rear hits go through, each block wears the shield", () => {
  const riot = SHIELDS.riot_shield;
  assert.deepEqual(guardHit(riot, [0, -1], [0, -5], 8, 4), {amount: 3, knock: 1}); assert.equal(guardHit(riot, [0, -1], [0, 5], 8, 4), null);
  assert.equal(guardHit(riot, [0, -1], [5, 0], 8, 4), null, "from the side"); assert.equal(guardHit(riot, [0, -1], [0, -0.1], 8, 4), null, "too close to have a direction");
  assert.equal(guardHit(SHIELDS.tower_shield, [0, -1], [1, -1], 2, 4).amount, 0);
  for (const [key, s] of Object.entries(SHIELDS)) { const it = items[ITEM[key]]; assert.ok(it.guard === s.guard && it.kind === "weapon" && recipes.some(r => r.out === key) && it.desc.split(/\s+/).length <= MAX_WORDS, key); }
  assert.ok(SHIELDS.tower_shield.guard > riot.guard && SHIELDS.tower_shield.dur > riot.dur);
  const worn = [], sounds = [], down = new Set(["use"]), held = items[ITEM.riot_shield];
  const g = {interact: {held, wearHeld: n => { worn.push(n); return false; }}, input: {isDown: k => down.has(k)}, player: {dead: false, dir: [0, 0, -1], body: {x: 0, y: 0, z: 0}}, sound: n => sounds.push(n), say() {}};
  const guard = new Guard(g);
  assert.deepEqual(guard.absorb(20, 0, -6, 4), {amount: 8, knock: 1}); assert.deepEqual(worn, [3]); assert.deepEqual(sounds, ["mil_metal_hit"]);
  assert.equal(guard.absorb(20, 0, 6, 4), null, "behind"); down.clear(); assert.equal(guard.absorb(20, 0, -6, 4), null, "not raised");
  down.add("use"); g.interact.held = items[ITEM.machete]; assert.equal(guard.absorb(20, 0, -6, 4), null, "a blade is not a shield");
});

test("weapon wheel: ring by angle, hotbar select or pack swap, tap swaps back, the view stays still while open", () => {
  assert.deepEqual([[0, -100], [100, 0], [0, 100], [-100, 0], [5, -5]].map(([x, y]) => segmentAt(x, y, 4)), [0, 1, 2, 3, null]);
  assert.equal(segmentAt(70, -70, 8), 1); assert.equal(segmentAt(0, -100, 0), null); assert.equal(segmentAt(-1, -100, 3), 0); assert.equal(segmentAt(-90, 40, 3), 2);
  assert.deepEqual(takeSlot(2, 5), {select: 5, swap: null}); assert.deepEqual(takeSlot(2, 14), {select: 2, swap: [2, 14]});
  const slots = Array(36).fill(null); slots[0] = {id: ITEM.machete}; slots[3] = {id: ITEM.dirt ?? 1}; slots[4] = {id: ITEM.assault_rifle}; slots[20] = {id: ITEM.war_hammer};
  assert.deepEqual(wheelChoices(slots, items).map(c => c.slot), [0, 4, 20]);
  const down = new Set(), input = {locked: true, isDown: k => down.has(k), captured: {dx: 0, dy: 0}, captureLook: false, takeCaptured() { const o = {...this.captured}; this.captured = {dx: 0, dy: 0}; return o; }};
  const g = {input, inventory: {slots, selected: 0}, player: {dead: false}, military: {vehicles: {driving: false}}};
  const wheel = new Wheel(g);
  wheel.update(0.016); assert.equal(wheel.open, false);
  down.add("weaponWheel"); wheel.update(0.016); assert.ok(wheel.open && input.captureLook && wheel.choices.length === 3 && wheel.hud().hovered === null);
  input.captured = {dx: 87, dy: 50}; wheel.update(0.3); assert.equal(wheel.hud().hovered, 1, "down and to the right of three: the second weapon, clockwise");
  input.captured = {dx: 400, dy: 0}; wheel.update(0.1); assert.ok(Math.hypot(...wheel.pointer) <= 140.0001, "the pointer stays in reach");
  input.captured = {dx: -600, dy: -150}; wheel.update(0.1); assert.equal(wheel.hud().hovered, 2);
  down.clear(); wheel.update(0.016);
  assert.equal(wheel.open, false); assert.equal(input.captureLook, false); assert.equal(g.inventory.selected, 0);
  assert.equal(slots[0].id, ITEM.war_hammer, "pack weapon swapped into the hand slot"); assert.equal(slots[20].id, ITEM.machete);
  g.inventory.selected = 4; wheel.update(0.016); g.inventory.selected = 0; wheel.update(0.016); g.inventory.selected = 4; wheel.update(0.016);
  down.add("weaponWheel"); wheel.update(0.05); down.clear(); wheel.update(0.016); assert.equal(g.inventory.selected, 0, "a tap swaps to the last weapon");
  assert.ok(ACTIONS.some(a => a.id === "weaponWheel" && a.key === "KeyY") && ACTIONS.filter(a => a.key === "KeyY").length === 1, "the key is free");
  const ev = Object.create(Input.prototype); ev.look = {dx: 8, dy: -4}; ev.captured = {dx: 0, dy: 0}; ev.sensitivity = 0.0024; ev.captureLook = true;
  assert.deepEqual(ev.takeLook(), {yaw: 0, pitch: 0}); assert.deepEqual(ev.takeCaptured(), {dx: 8, dy: -4}); ev.captureLook = false; ev.look = {dx: 8, dy: 0}; assert.ok(ev.takeLook().yaw !== 0);
});

test("camo skins and inspect: kits paint the gun held last, saved per gun, the hand gets the wash; inspect turn starts and ends at rest", () => {
  assert.deepEqual(skinRgb("jungle"), SKINS.jungle.rgb); assert.equal(skinRgb("nope"), null); assert.equal(skinRgb(undefined), null);
  for (const [key, s] of Object.entries(SKINS).filter(([, s]) => !s.mastery)) {
    const it = items[ITEM[`skin_${key}`]]; assert.equal(it.skinKit, key); assert.ok(it.desc.split(/\s+/).length <= MAX_WORDS, key);
    assert.ok(recipes.some(r => r.out === `skin_${key}` && r.station === "gunsmith" && r.in.some(([k]) => k === s.dye)), key);
    assert.ok(s.rgb.length === 3 && s.rgb.every(v => v >= 0 && v <= 1));
  }
  for (const [key, s] of Object.entries(SKINS)) { assert.ok(CAMO_KINDS.includes(s.kind), key); assert.equal(s.colorsRgb.length, 3, key); assert.ok(s.colorsRgb.flat().every(v => v >= 0 && v <= 1), key); }
  assert.equal(Object.values(SKINS).filter(s => !s.mastery).length, 12, "twelve kits, one skin row each");
  assert.equal(skinLook("jungle", "carbine").kind, 1); assert.equal(skinLook("nope", "carbine"), null); assert.equal(skinLook("jungle", "carbine"), skinLook("jungle", "carbine"), "cached: the hand asks every frame");
  assert.notEqual(gunSeed("carbine"), gunSeed("assault_rifle"), "each gun is cut from its own place in the pattern");
  const wearers = items.filter(it => wearsSkin(it)); assert.ok(wearers.length >= 60 && wearers.every(it => it.kind === "gun" && it.stack === 1));
  for (const key of ["pebble_pistol", "assault_rifle", "rivet_bow", "glint_beam"]) assert.ok(wearsSkin(items[ITEM[key]]), `${key} takes a skin`);
  for (const key of ["frag_grenade", "claymore_mine", "machete"]) assert.ok(!wearsSkin(items[ITEM[key]]), `${key} does not`);
  assert.ok(INSPECT_KEYS[0].t === 0 && INSPECT_KEYS.at(-1).t === 1 && INSPECT_KEYS.every((k, i) => i === 0 || k.t > INSPECT_KEYS[i - 1].t));
  assert.deepEqual(INSPECT_KEYS[0].rot, [0, 0, 0]); assert.deepEqual(INSPECT_KEYS.at(-1).pos, [0, 0, 0]);
  const said = [], taken = [], g = {say: m => said.push(m), sound() {}, player: {mode: "survival"}, inventory: {selected: 3, takeOne: i => taken.push(i)}};
  const guns = Object.create(Guns.prototype); Object.assign(guns, {g, skins: {}, mastery: new Mastery(g), lastKey: null, mags: {}, levels: {fromJSON() {}, toJSON: () => ({})}});
  assert.equal(guns.paintLast(items[ITEM.skin_desert]), true); assert.match(said.at(-1), /Hold a gun first/); assert.deepEqual(taken, []);
  guns.lastKey = "assault_rifle"; guns.paintLast(items[ITEM.skin_desert]); assert.equal(guns.skins.assault_rifle, "desert"); assert.deepEqual(taken, [3]); assert.match(said.at(-1), /Assault Rifle: Desert skin/);
  assert.deepEqual(guns.handSkin(items[ITEM.assault_rifle]), skinLook("desert", "assault_rifle")); assert.equal(guns.handSkin(items[ITEM.machete]), null); assert.equal(guns.handSkin(items[ITEM.carbine]), null);
  guns.lastKey = "pebble_pistol"; guns.paintLast(items[ITEM.skin_woodland]); assert.equal(guns.skins.pebble_pistol, "woodland", "an old gun takes a kit too"); assert.match(said.at(-1), /Pebble Pistol: Woodland skin/);
  assert.equal(guns.handSkin(items[ITEM.pebble_pistol]).kind, CAMO_KINDS.indexOf("splinter") + 1);
  const saved = JSON.parse(JSON.stringify(guns.toJSON())); const back = Object.create(Guns.prototype); Object.assign(back, {mastery: new Mastery(g), levels: {fromJSON() {}, toJSON: () => ({})}}); back.fromJSON({...saved, skins: {...saved.skins, gone_gun: "desert", carbine: "nope"}});
  assert.deepEqual(back.skins, {assault_rifle: "desert", pebble_pistol: "woodland"}, "unknown guns and skins are dropped");
});

test("weapon mastery: counts per gun, challenges unlock camos only that gun wears, saved, no new kit items", () => {
  assert.deepEqual(addHit({heads: 0, kills: 0, far: 0}, {head: true, killed: true, distance: FAR_KILL}), {heads: 1, kills: 1, far: 1});
  assert.deepEqual(addHit({heads: 0, kills: 0, far: 0}, {head: true, killed: false, distance: 90}), {heads: 1, kills: 0, far: 0}, "a far hit that does not kill is not a far kill");
  assert.deepEqual(newlyDone({heads: 50, kills: 100, far: 20}, ["veteran"]), ["headhunter", "sharpshooter"]);
  assert.equal(nextSkin(["gold", "crimson"], undefined), "gold"); assert.equal(nextSkin(["gold", "crimson"], "crimson"), ""); assert.equal(nextSkin(["gold"], "desert"), "gold");
  assert.equal(masteryLines({heads: 99, kills: 5, far: 0}, ["headhunter"])[0], "Headhunter: done, Crimson skin");
  for (const c of Object.values(CHALLENGES)) assert.ok(SKINS[c.skin].mastery && !ITEM[`skin_${c.skin}`], c.skin + " has no kit");
  const said = [], g = {say: m => said.push(m), sound() {}}, m = new Mastery(g);
  for (let i = 0; i < 49; i++) assert.equal(m.record("assault_rifle", {head: true, killed: false, distance: 1}), null);
  assert.equal(m.record("assault_rifle", {head: true, killed: false, distance: 1}), "crimson"); assert.match(said.at(-1), /Mastery: Headhunter with Assault Rifle\. Crimson skin earned/);
  assert.deepEqual(m.earned("assault_rifle"), ["crimson"]); assert.deepEqual(m.earned("carbine"), [], "another gun earned nothing");
  assert.equal(m.lines("assault_rifle")[0], "Headhunter: done, Crimson skin"); assert.equal(m.lines("carbine")[2], "Veteran: 0 / 100 kills");
  const back = new Mastery(g); back.fromJSON(JSON.parse(JSON.stringify({...m.toJSON(), stats: {...m.toJSON().stats, gone_gun: {heads: 1, kills: 1, far: 1}}})), k => !!GUNS[k]);
  assert.deepEqual(back.toJSON(), m.toJSON());
  const guns = Object.create(Guns.prototype); Object.assign(guns, {g, skins: {}, mastery: m});
  assert.equal(guns.cycleMastered("carbine"), false); assert.equal(guns.cycleMastered("assault_rifle"), true); assert.equal(guns.skins.assault_rifle, "crimson");
  guns.cycleMastered("assault_rifle"); assert.equal(guns.skins.assault_rifle, undefined, "steps back to none");
});

test("Armory: credits by rank and mission, a stock of real items sold for credits only, a keeper on the beach, credits paid when a mission ends", () => {
  assert.equal(creditsFor("S", 0), 50); assert.equal(creditsFor("B", 5), 60); assert.ok(creditsFor("S", 3) > creditsFor("A", 3) && creditsFor("D", 8) > creditsFor("D", 0));
  assert.ok(ITEM[CREDIT] !== undefined && items[ITEM[CREDIT]].desc.split(/\s+/).length <= MAX_WORDS);
  const keys = STOCK.map(r => r[0]); assert.equal(new Set(keys).size, keys.length, "no item twice");
  for (const [key, n, price] of STOCK) assert.ok(ITEM[key] !== undefined && n >= 1 && price >= 1 && price <= 99, key);
  for (const k of [...Object.keys(ATTACHMENTS), ...Object.keys(ATTACH2)]) assert.ok(keys.includes(k), k + " is on sale");
  for (const k of Object.keys(AMMO)) assert.ok(keys.includes(k), k + " is on sale");
  assert.deepEqual(offerOf(["rnd_rifle", 30, 4]), {give: [CREDIT, 4], get: ["rnd_rifle", 30]});
  assert.equal(SHOPS.armory, ARMORY_SHOPS.armory); assert.ok(SHOPS.armory.special && SHOPS.armory.sells.every(o => o.give[0] === CREDIT), "repricing leaves credit offers alone"); assert.deepEqual(SHOPS.armory.buys, []);
  assert.deepEqual(beachKeeperRow(() => 43), {kind: "gnome", shop: "armory", x: 22, y: 44, z: 4});
  const said = [], added = [], rt = {g: {player: {body: {x: 0, y: 0, z: 0}}, inventory: {add: (id, n) => { added.push([id, n]); return 0; }}, drops: {}}, last: {rank: "A"}, state: {mission: 2}, say: m => said.push(m)};
  payCredits(rt); assert.deepEqual(added, [[ITEM[CREDIT], 56]]); assert.match(said[0], /Rank A: 56 Supply Credits/);
  assert.ok(HOOKS.onAnyMissionEnd.includes(payCredits));
});

test("Shooting Arena rules: gun game climbs the ladder, team deathmatch counts teams and ignores team mates, waves cost lives, the range scores by distance", () => {
  const who = (...names) => names.map(n => ({id: n.toLowerCase(), name: n}));
  let m = newMatch("gungame", who("Pip", "Moss"));
  for (let i = 0; i < GUN_LADDER.length - 1; i++) m = applyKill(m, "pip", "moss");
  assert.equal(m.over, null); assert.equal(gunFor(m.players.pip.tier), GUN_LADDER.at(-1)); assert.equal(m.players.moss.deaths, GUN_LADDER.length - 1);
  assert.equal(applyKill(m, "pip", "moss").over.winner, "Pip"); assert.equal(applyKill(m, "pip", "moss").over.text, "Pip won with every gun");
  assert.equal(applyKill(newMatch("gungame", who("Pip", "Moss")), "pip", "pip").players.pip.tier, 0, "no tier below the first");
  assert.equal(applyKill(applyKill(newMatch("gungame", who("Pip", "Moss")), "pip", "moss"), "pip", "pip").players.pip.tier, 0, "putting yourself down costs a tier");
  let t = newMatch("tdm", who("Pip", "Moss", "Rue")); assert.deepEqual(Object.values(t.players).map(p => p.team), ["red", "blue", "red"]);
  assert.equal(applyKill(t, "pip", "rue").players.pip.kills, 0, "a team mate does not count"); assert.equal(applyKill(t, "pip", "rue").players.rue.deaths, 1);
  for (let i = 0; i < TDM_TARGET - 1; i++) t = applyKill(t, i % 2 ? "rue" : "pip", "moss");
  assert.equal(t.over, null); assert.equal(applyKill(t, "pip", "moss").over.winner, "red"); assert.equal(applyKill(applyKill(t, "pip", "moss"), "pip", "moss").players.pip.kills, t.players.pip.kills + 1, "nothing counts after the end");
  let w = nextWave(newMatch("waves", who("Pip", "Moss"))); assert.equal(w.wave, 1); assert.equal(w.left, waveSize(1, 2)); assert.ok(waveSize(1, 2) > waveSize(1, 1) && waveSize(4, 1) > waveSize(1, 1));
  w = applyCreature(w, "pip", 0); assert.deepEqual([w.left, w.players.pip.kills], [waveSize(1, 2) - 1, 1]);
  for (let i = 0; i < 5; i++) w = applyKill(w, null, "moss");
  assert.equal(w.over, null); assert.equal(applyKill(w, null, "moss").over.winner, "creatures", "six deaths, three lives each for two players");
  assert.deepEqual(waveCrew(1, 3), ["runner", "runner", "runner"]); assert.ok(waveCrew(5, 5).includes("armored"));
  const r = applyCreature(newMatch("range", who("Pip")), "pip", rangePoints(40, true)); assert.equal(r.players.pip.score, 26); assert.ok(rangePoints(40, false) > rangePoints(10, false) && rangePoints(10, true) > rangePoints(10, false));
  assert.deepEqual(Object.keys(addPlayer(newMatch("tdm", who("Pip")), "moss", "Moss").players), ["pip", "moss"]); assert.deepEqual(Object.keys(dropPlayer(newMatch("tdm", who("Pip", "Moss")), "pip").players), ["moss"]);
  const twins = newMatch("tdm", [{id: "x1", name: "Pip"}, {id: "x2", name: "Pip"}]); assert.equal(applyKill(twins, "x1", "x2").players.x1.kills, 1, "two players with one name stay apart");
  assert.deepEqual(scoreRows(applyKill(newMatch("tdm", who("Pip", "Moss")), "pip", "moss")).map(r => r.name), ["Pip", "Moss"]);
  assert.equal(headline(newMatch("tdm", who("Pip", "Moss"))), "Team Deathmatch: red 0, blue 0 (15 to win)");
  assert.throws(() => newMatch("nope", who("Pip")), /no mode/);
  for (const mode of Object.keys(MODES)) for (const key of loadoutFor(mode, 0)) assert.ok(GUNS[key] && ITEM[key] !== undefined, key);
  for (const key of GUN_LADDER) assert.ok(GUNS[key], key);
  assert.equal(modeLines().length, 4);
  for (const [key, site] of Object.entries(SITES)) {
    const boxes = arenaBoxes(site), [x0, , z0, x1, , z1] = boxes[0];
    assert.deepEqual([x1 - x0, z1 - z0], [2 * site.half, 2 * site.half], key); for (const b of boxes) assert.ok(ID[b[6]] !== undefined && b[0] <= b[3] && b[1] <= b[4] && b[2] <= b[5], `${key} ${b[6]}`);
    for (const team of ["red", "blue"]) { const [x, y, z] = startSpot(team, 0, site); assert.ok(Math.abs(x - site.x) < site.half && Math.abs(z - site.z) < site.half && y === site.y + 1); }
    assert.equal(ARENA_PLACES.find(p => p.id === `arena:${key}`).locate().sameWorld, true);
  }
});

test("Shooting Arena online: the host keeps the match, a guest joins and falls, team mates cannot hurt each other, waves come and go, friendly fire is restored on leaving", async () => {
  const runs = {}, said = [];
  const make = (id, name = id) => {
    const me = {display: name}, listeners = {}, self = {id, display: name};
    const peers = () => Object.keys(runs).filter(n => n !== id).map(n => ({id: n, display: runs[n].myName, ext: 1, hi: true}));
    const net = {active: true, selfId: id, me, online: {shared: {broadcast: (type, payload) => peers().forEach(p => runs[p.id].onMessage(self, JSON.parse(JSON.stringify(payload))))}, hiPeers: peers, net: {send: (type, payload, to) => runs[to].onMessage(self, JSON.parse(JSON.stringify(payload)))}}};
    const mobs = {list: [], spawn: (kind, x, y, z) => { const mob = {kind, x, y, z, health: 10}; mobs.list.push(mob); return mob; }, remove: mob => { mobs.list.splice(mobs.list.indexOf(mob), 1); }};
    const g = {net, mobs, on: (t, fn) => (listeners[t] ??= []).push(fn), emit: t => listeners[t]?.forEach(f => f()), say: m => said.push([id, m]), sound() {}, settings: {friendlyFire: false}, player: {spawn: [1, 2, 3], teleport() {}},
      inventory: {slots: [], selected: 0, count: () => 999, add() {}}};
    const run = new ArenaRun(g); run.goTo = async () => [0, 0, 0]; run.giveGear = () => {}; runs[id] = run; return {run, g};
  };
  const A = make("a", "Pip"), B = make("b", "Pip"); // the same name twice
  await A.run.begin("tdm", "duel");
  assert.equal(A.run.hosting, true); assert.equal(A.run.inside, true); assert.equal(A.g.settings.friendlyFire, true, "shots hurt in the match"); assert.equal(B.run.remote.match.mode, "tdm");
  await B.run.join(); assert.deepEqual(Object.keys(A.run.match.players), ["a", "b"]); assert.deepEqual(Object.keys(B.run.match.players), ["a", "b"], "the host sent the match round");
  assert.equal(B.run.team, "blue", "the guest walked in as the team the host dealt"); assert.equal(B.run.vetoes("a"), false, "a is red, b is blue"); assert.equal(B.run.hud().rows.length, 2); assert.equal(B.run.hud().me, "b");
  B.run.noteHit("a"); B.g.emit("die"); assert.equal(A.run.match.players.a.kills, 1); assert.equal(B.run.match.players.b.deaths, 1, "the kill reached the guest");
  B.g.emit("die"); assert.equal(B.run.match.players.b.deaths, 2); assert.equal(B.run.match.players.a.kills, 1, "a fall with no recent hit is no one's kill");
  A.run.match = addPlayer(A.run.match, "c", "Rue"); assert.equal(A.run.match.players.c.team, "red"); assert.equal(A.run.vetoes("c"), true); assert.equal(A.run.vetoes("b"), false);
  for (let i = 0; i < TDM_TARGET; i++) { B.run.noteHit("a"); B.g.emit("die"); }
  assert.equal(A.run.match.over.winner, "red"); assert.match(B.run.hud().over, /Team red won/); assert.ok(said.some(([n, m]) => n === "b" && /Team red won/.test(m)));
  B.run.leave(); assert.equal(B.g.settings.friendlyFire, false); assert.deepEqual(B.g.player.spawn, [1, 2, 3]); assert.equal(B.run.match, null); assert.equal(A.run.match.players.b, undefined, "the host dropped the player who left");
  A.run.leave(); assert.equal(A.g.settings.friendlyFire, false);
  // waves, alone
  const S = make("s", "Solo"); await S.run.begin("waves"); S.run.update(0.1); const first = S.g.mobs.list.length; assert.equal(first, waveSize(1, 1)); assert.ok(S.g.mobs.list.every(m => m.kind === "runner"));
  for (const m of [...S.g.mobs.list]) { S.run.onHit(m, {head: false, distance: 5, killed: true}); S.g.mobs.remove(m); }
  assert.equal(S.run.match.players.s.kills, first); S.run.update(0.1); assert.equal(S.run.match.wave, 1, "the rest between waves"); S.run.update(WAVE_REST + 1);
  assert.equal(S.run.match.wave, 2); assert.equal(S.g.mobs.list.length, waveSize(2, 1)); assert.ok(S.g.mobs.list.some(m => m.kind === "spitter"));
  S.run.leave(); assert.equal(S.g.mobs.list.length, 0, "leaving clears the creatures");
  // range, alone: a hit on a dummy scores by distance; the clock ends the run
  const R = make("r", "Ann"); await R.run.begin("range"); R.run.update(0.1); assert.equal(R.g.mobs.list.length, 6);
  R.run.onHit(R.g.mobs.list[0], {head: true, distance: 40, killed: false}); assert.equal(R.run.match.players.r.score, 26); R.run.onHit({}, {head: true, distance: 40, killed: false}); assert.equal(R.run.match.players.r.score, 26, "only dummies score");
  R.run.update(61); assert.match(R.run.match.over.text, /time up, 26 points/); assert.equal(R.g.mobs.list.length, 0);
});

test("hit feedback: kill beats headshot beats body, marker times out, numbers rise then go, screen position", () => {
  assert.deepEqual([hitKind(true, true), hitKind(false, true), hitKind(false, false)], ["kill", "head", "body"]);
  assert.deepEqual(screenPercent([0, 0, 0.5]), {x: 50, y: 50}); assert.deepEqual(screenPercent([-1, 1, 0.5]), {x: 0, y: 0}); assert.equal(screenPercent([0, 0, 1.5]), null); assert.equal(screenPercent([2, 0, 0.5]), null);
  assert.equal(numberText(12.4), "12"); assert.equal(numberText(0.2), "1");
  const feed = new HitFeed();
  assert.equal(feed.marker(), null); feed.add("body", 9.6, null); assert.equal(feed.marker(), "body"); assert.deepEqual(feed.numbers(), [], "no number when off");
  feed.add("head", 20, {x: 40, y: 60}); assert.equal(feed.marker(), "head"); assert.deepEqual(feed.numbers(), [{id: 1, x: 40, y: 60, text: "20", kind: "head"}]);
  feed.update(MARK_TIME.head + 0.01); assert.equal(feed.marker(), null); assert.equal(feed.numbers().length, 1);
  feed.add("kill", 5, {x: 10, y: 10}); feed.update(NUMBER_LIFE - 0.1); assert.deepEqual(feed.numbers().map(n => n.id), [2], "the first number is gone, the newer one still rises");
  assert.ok(MARK_TIME.kill > MARK_TIME.head && MARK_TIME.head > MARK_TIME.body);
});

test("attachment variety: optics with real zoom, grips, barrels and magazines; only the best of each slot counts", () => {
  for (const [key, a] of Object.entries(ATTACH2)) { assert.ok(ATTACHMENTS[key] === a && items[ITEM[key]].kind === "gadget" && recipes.some(r => r.out === key && r.station === "gunsmith") && a.desc.split(/\s+/).length <= MAX_WORDS, key); assert.ok(a.level >= 1 && a.recipe[0].length > 0); }
  const base = {dmg: 10, mag: 30, reload: 2, spread: 2, kick: 4, flash: 0.14, range: 100, falloff: [30, 90, 0.5]};
  assert.deepEqual(activeAttachments(6, ["scope_x4", "long_scope", "short_scope"]), ["long_scope"]); assert.deepEqual(activeAttachments(3, ["scope_x4", "long_scope", "short_scope", "red_dot"]), ["scope_x4"]);
  assert.deepEqual(activeAttachments(9, ["extended_mag", "drum_mag", "quick_mag"]), ["drum_mag"]); assert.deepEqual(activeAttachments(5, ["extended_mag", "quick_mag"]), ["quick_mag"]);
  const dot = tuned(base, "x", 1, ["red_dot"]), far = tuned(base, "x", 6, ["long_scope"]), mid = tuned(base, "x", 3, ["scope_x4"]);
  assert.ok(dot.zoom === 0.85 && dot.scoped === false && far.zoom < mid.zoom && mid.zoom < dot.zoom && far.scoped === true && tuned(base, "x", 1, []).scoped === undefined);
  const bar = tuned(base, "x", 5, ["long_barrel"]); assert.equal(bar.range, 130); assert.deepEqual(bar.falloff, [39, 117, 0.5]); assert.ok(bar.spread < 2 && bar.dmg > 10);
  const drum = tuned(base, "x", 9, ["drum_mag"]), none = tuned(base, "x", 9, []); assert.ok(drum.mag > none.mag * 1.9 && drum.reload > none.reload, "a drum holds twice and reloads slower");
  assert.ok(tuned(base, "x", 4, ["compensator", "angled_grip"]).kick < 4 * 0.65);
});

test("bullet physics: thin blocks let every bullet through for a damage cost, hard walls stop it, a shallow shot ricochets weaker", () => {
  assert.equal(passKind({hardness: 0.2}, {pierce: 0}, 0), "thin"); assert.equal(passKind({hardness: 1.5}, {pierce: 1}, 1), "pierce"); assert.equal(passKind({hardness: 1.5}, {pierce: 1}, 0), null);
  assert.equal(passKind({hardness: 3}, {pierce: 3}, 3), null); assert.equal(passKind({hardness: 3}, {pierce: 3, breach: 6}, 3), "pierce"); assert.equal(passKind({hardness: 3, glass: true}, {pierce: 0}, 0), "thin");
  assert.equal(wallScale(0, 0), 1); assert.ok(Math.abs(wallScale(2, 0) - KEEP_THIN ** 2) < 1e-12); assert.ok(grazes([1, 0, 0.1], [0, 0, 1]) && !grazes([0, 0, 1], [0, 0, 1]));
  assert.deepEqual(reflect([1, -1, 0], [0, 1, 0]), [1, 1, 0]);
  const leaf = Object.values(blockTable).find(b => b.key === "oak_leaves"), stone = Object.values(blockTable).find(b => b.key === "stone");
  assert.ok(leaf.hardness <= THIN_HARDNESS && stone.hardness > THIN_HARDNESS);
  // the trace through a fake world: leaves, then a creature; then a stone wall hit at a shallow angle
  const hits = [], tracers = [], shots = [];
  const build = walls => {
    const guns = Object.create(Guns.prototype);
    let call = 0;
    guns.g = {portals: {thread: () => null}, rayShot: (o, d, r) => walls(o, d, r, call++), mobs: {rayHit: (o, d, r) => o[0] > 5 && r > 2 ? {mob: {id: 1}, t: 2} : null}, settings: {}};
    guns.fx = {tracer: (a, b) => tracers.push([a, b]), impacts: {scare: () => {}}};
    guns.hitBlock = () => {}; guns.hitMob = (mob, point, distance, from, gun, ammo, keep) => hits.push(keep);
    return guns;
  };
  const gun = {range: 50}, ammo = {pierce: 0, tracer: [1, 1, 1]};
  const g1 = build((o, d, r, n) => n === 0 ? {id: leaf.id, t: 6, nx: -1, ny: 0, nz: 0} : null);
  g1.trace([0, 1, 0], [0, 1, 0], [1, 0, 0], gun, ammo); assert.deepEqual(hits, [KEEP_THIN], "through the leaves, then a creature, at three quarters damage");
  hits.length = 0; const g2 = build((o, d, r, n) => n === 0 ? {id: stone.id, t: 4, nx: 0, ny: 0, nz: 1} : null);
  g2.trace = Guns.prototype.trace; const seen = []; const orig = g2.trace.bind(g2); g2.trace = (...a) => { seen.push(a); return orig(...a); };
  g2.trace([0, 1, 0], [0, 1, 0], [1, 0, 0.05], gun, ammo);
  assert.equal(seen.length, 2, "one bounce"); assert.ok(seen[1][5].keep === 0.5 && seen[1][5].range < 50 && seen[1][2][0] > 0.99, "the bounce flies on along the wall at half damage");
  seen.length = 0; g2.trace([0, 1, 0], [0, 1, 0], [0, 0, 1], gun, ammo); assert.equal(seen.length, 1, "straight on: no ricochet");
});

await Promise.all(running);
console.log(`\n${count} weapon checks passed`);
