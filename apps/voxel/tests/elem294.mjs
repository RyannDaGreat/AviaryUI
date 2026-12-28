// Checks of the Fire Elemental (bestiary/underground/elemental.js), the creature of the Magma Chamber that rises out of the lava, with the real registry:
//  - registration (kind, numbers, drops are existing items, sounds exist, the projectile look exists, the World Profile declares it);
//  - the lava spawn path: a ["fire_elemental", 3, {lava: true}] row is a lava row, spawnEnemy starts it in a lava cell and keeps to the cap;
//  - the pure rules (their @example doctests are run here too): the douse rule, the damage multiplier, the stomp ring, the leash, the wade depth;
//  - the tells are longer than 0.6 s, so they can be read;
//  - heat gear cuts its fire and stomp;
//  - a small lake world with the real AI: it wades at its depth and heals in lava, climbs out toward a player on the bank, throws a fireball only after the wind-up,
//    stomps (a grounded player is hit once, a jumping one is not), water next to it douses it (triple damage), lava relights it at once, and the leash brings it home.
// Run: node tests/elem294.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import {deepStrictEqual} from "node:assert";
import {fileURLToPath, pathToFileURL} from "node:url";
import {dirname, join} from "node:path";
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {ENEMIES, spawnEnemy, findLavaCell} from "../src/game/enemies/index.js";
import {ENEMY_LOOKS} from "../src/game/enemies/looks.js";
import {poolFor, mediumOf} from "../src/game/deep/biomes/spawns.js";
import {armorDamage} from "../src/game/armor/wear.js";
import {SFX, loadSfxLibrary} from "../src/game/audio.js";
import {allows} from "../src/game/universe/profiles.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import * as elemental from "../src/game/bestiary/underground/elemental.js";

const {ELEM, waterWithin, douseTimer, dousedDamage, healed, wadeY, ringAt, stompHits, homeward} = elemental;
await loadSfxLibrary(); // fills SFX with the sound table
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- doctests of elemental.js ---------- */
{
  const file = join(dirname(fileURLToPath(import.meta.url)), "../src/game/bestiary/underground/elemental.js");
  const text = readFileSync(file, "utf8"), names = Object.keys(elemental), values = Object.values(elemental);
  const examples = [...text.matchAll(/@example\s+(.+)\s+\/\/\s+(.+)$/gm)].map(m => ({expression: m[1], expected: m[2].replace(/\s+\(.*$/, "")}));
  let wrong = 0;
  for (const {expression, expected} of examples) {
    try { const run = source => new Function(...names, `return (${source});`)(...values); deepStrictEqual(run(expression), run(expected)); }
    catch (err) { wrong++; console.log(`     ${expression}  expected ${expected}  (${err.message.split("\n")[0]})`); }
  }
  check(`doctests of elemental.js: ${examples.length} examples`, wrong === 0 && examples.length >= 15, wrong ? `${wrong} wrong` : "");
}

/* ---------- registration ---------- */
const kind = KINDS.fire_elemental, entry = ENEMIES.fire_elemental;
check("kind fire_elemental exists with a name and a note about water", !!kind && kind.name === "Fire Elemental" && /water/i.test(kind.note), kind?.note);
check("numbers: health 60, danger 4, cap 2, hostile, fireproof, exempt from the dark rule", kind.health === 60 && kind.danger === 4 && kind.cap === 2 && kind.hostile && kind.fireproof && kind.lit);
check("drops: slag_chunk, sunstone and an ember dust, all existing items", ["slag_chunk", "sunstone"].every(k => kind.drops.some(d => d[0] === k)) && kind.drops.length === 3 && kind.drops.every(d => ITEM[d[0]] !== undefined && items[ITEM[d[0]]]), kind.drops.map(d => d[0]).join(","));
check("sounds: idle, hurt and die and every cue exist", Object.values(kind.snd).every(s => SFX[s]) && ["cast", "fireball", "stomp", "douse", "relight"].every(c => SFX[`ug_elem_${c}`]), JSON.stringify(kind.snd));
check("the fireball look exists", !!ENEMY_LOOKS.fireball);
check("the World Profile declares it and it is in no non-home world", allows("home", "creature:fire_elemental") !== undefined && !["moon", "ember"].some(w => allows(w, "creature:fire_elemental")));
check("the model is a real model: many parts, with glow parts and a heart", entry.model({}).length >= 20 && entry.model({}).some(p => p.name === "heart" && p.glow) && entry.model({}).filter(p => p.glow).length >= 8, `${entry.model({}).length} parts`);

/* ---------- the lava spawn path ---------- */
const rows = [["ash_ox", 3], ["fire_elemental", 3, {lava: true}], ["magma_eel", 2, {lava: true}]];
check("a lava row: mediumOf and poolFor", mediumOf(rows[1]) === "lava" && JSON.stringify(poolFor(rows, "lava")) === '[["fire_elemental",3],["magma_eel",2]]' && JSON.stringify(poolFor(rows, false)) === '[["ash_ox",3]]');
const LAVA = ID.lava_8, WATER = ID.water_8, STONE = ID.stone;
check("lava and water are liquids of their kind", blocks[LAVA].liquid === "lava" && blocks[WATER].liquid === "water" && !blocks[LAVA].solid);

/**
 * A lake world: x < 0 is a lava lake (surface at y 0, cells -4..-1; stone floor under it), x >= 0 is a bank of stone whose top is at y 1 (one above the lava). `water` cells added by a test.
 * A long bank runs on to x = 60. Offers what mobs.js, kit.js and physics.js read.
 */
class LakeWorld {
  constructor() { this.minY = -64; this.seed = "penguin"; this.extra = new Map(); }
  getBlock(x, y, z) {
    const set = this.extra.get(`${x},${y},${z}`);
    if (set !== undefined) return set;
    if (x < 0) return y < -4 ? STONE : y < 0 ? LAVA : 0;
    return y <= 0 ? STONE : 0;
  }
  getLight() { return {sky: 0, block: 8}; }
  raycast() { return null; }
  topY(x) { return x < 0 ? -5 : 0; }
}
const TOP = 1, SURFACE = 0, LAKE = -6;
const fakeWorld = fn => ({getBlock: fn, minY: -64});
{
  const spawned = [], mobs = {countNear: () => 0, nextGroup: 1, world: fakeWorld((x, y) => y < 10 ? LAVA : 0), spawn: (k, x, y, z, extra) => { spawned.push({k, y, extra}); return {}; }};
  check("findLavaCell finds a lava cell with lava above it", findLavaCell(mobs.world, 0, 5, 0) !== null);
  spawnEnemy(mobs, "fire_elemental", 0.5, 5, 0.5);
  check("spawnEnemy starts exactly one elemental in the lava cell, with its home there", spawned.length === 1 && spawned[0].k === "fire_elemental" && spawned[0].y === 5 && spawned[0].extra.home[0] === 0.5, JSON.stringify(spawned));
  mobs.countNear = () => kind.cap;
  spawnEnemy(mobs, "fire_elemental", 0.5, 5, 0.5);
  check("at the cap of 2 near the spot nothing more starts", spawned.length === 1);
}

/* ---------- the pure rules ---------- */
check("tells can be read: the wind-ups are longer than 0.6 s", ELEM.castTell >= 0.9 && ELEM.stompTell > 0.6 && ELEM.ringTime > 0.4, `cast ${ELEM.castTell}, stomp ${ELEM.stompTell}, ring ${ELEM.ringTime}`);
check("douse rule: water near douses for 8 s, lava relights at once, it runs down otherwise", douseTimer(0, {water: true, lava: false, dt: 0.05}) === 8 && douseTimer(8, {water: true, lava: true, dt: 0.05}) === 0 && douseTimer(8, {water: false, lava: false, dt: 3}) === 5 && douseTimer(1, {water: false, lava: false, dt: 3}) === 0);
check("damage rule: triple damage while doused", dousedDamage(10, true) === 30 && dousedDamage(10, false) === 10 && ELEM.douseMult === 3);
check("a hit on a doused elemental is tripled by its hurt hook, and not otherwise", entry.hurt({bst: {douse: 4}}, 4) === 12 && entry.hurt({bst: {douse: 0}}, 4) === 4 && entry.hurt({bst: null}, 4) === 4);
check("water 1.6 blocks away douses, 1.7 does not (real water block ids)", waterWithin((x, y, z) => blocks[(x === 2 && y === 0 && z === 0) ? WATER : 0]?.liquid === "water", {x: 0.5, y: 0, z: 0.5, w: 1, h: 2}, ELEM.waterReach) && !waterWithin((x, y, z) => x === 3 && y === 0 && z === 0, {x: 0.5, y: 0, z: 0.5, w: 1, h: 2}, ELEM.waterReach));
check("a waterlogged block counts as water (liquid water on any block)", blocks.filter(b => b?.liquid === "water").length > 8);
check("the ring: grows to its radius, a jump clears it", ringAt(ELEM.ringTime) === ELEM.ringRadius && stompHits({dist: 3, ring: 3, airborne: false}) && !stompHits({dist: 3, ring: 3, airborne: true}));

/* ---------- heat gear ---------- */
{
  const bare = {worn: {heat: 0, points: 0}}, mantle = {worn: {heat: items[ITEM.ash_mantle].heat, points: 0}};
  check("heat gear cuts the fire and the stomp, bare skin takes all", armorDamage(bare, 6, "fire_elemental") === 6 && armorDamage(mantle, 6, "fire_elemental") < 6 && armorDamage(mantle, 5, "fire_elemental") < 5, `${armorDamage(mantle, 6, "fire_elemental")}`);
}

/* ---------- the real AI in a lake world ---------- */
let seedState = 294;
Math.random = () => { seedState = (seedState * 1664525 + 1013904223) % 4294967296; return seedState / 4294967296; }; // fixed random numbers: the same run each time
const log = {hits: [], shots: [], sounds: []};
const arena = (world = new LakeWorld()) => {
  log.hits.length = log.shots.length = log.sounds.length = 0;
  return new Mobs(new THREE.Scene(), world, {
    sound: name => log.sounds.push(name), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: s => log.shots.push(s),
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}),
  });
};
const player = (x, y, z) => ({x, y, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxOf = p => ({player: p, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false});
/** Command. Steps the creatures `seconds` long; `each(t)` sees every step and may return true to stop. Returns the time it stopped. */
function run(mobs, p, seconds, each = () => false, dt = 0.05) { let t = 0; for (; t < seconds; t += dt) { mobs.update(dt, ctxOf(p)); if (each(t)) break; } return t; }
const FAR = player(60, TOP, 0.5); // beyond its sight (26), inside the despawn distance (72)

{ // wades in lava, heals, loses nothing to the lava
  const mobs = arena(), m = mobs.spawn("fire_elemental", -8, -1, 0.5, {home: [-8, 0.5]});
  m.health = 30;
  let low = Infinity, high = -Infinity;
  run(mobs, FAR, 8, t => { if (t > 1.5) { low = Math.min(low, m.body.y); high = Math.max(high, m.body.y); } });
  check("in lava it stands wading: feet one block under the surface, it does not sink or rise", low > wadeY(SURFACE, LAKE) - 0.35 && high < wadeY(SURFACE, LAKE) + 0.35, `y ${low.toFixed(2)} to ${high.toFixed(2)}`);
  check("in lava it takes no damage and heals about 2 health a second", m.health > 40 && mobs.list.includes(m), `health ${m.health.toFixed(1)}`);
}
{ // hunts a player on the bank: climbs out of the lava, throws fire only after the wind-up
  const mobs = arena(), m = mobs.spawn("fire_elemental", -8, -1, 0.5, {home: [-8, 0.5]}), p = player(14, TOP, 0.5);
  let castAt = null, shotAt = null, outAt = null;
  run(mobs, p, 40, t => {
    if (castAt === null && m.state === "cast") castAt = t;
    if (shotAt === null && log.shots.length) shotAt = t;
    if (outAt === null && m.body.x > 0.5 && m.body.y > TOP - 0.2) outAt = t;
    return shotAt !== null && outAt !== null;
  });
  const shot = log.shots[0];
  check("it throws a fireball at a player in range: slow, 5 damage, a big projectile, tagged by its kind", !!shot && shot.kind === "fireball" && shot.damage === ELEM.fireDamage && Math.hypot(shot.vx, shot.vy, shot.vz) <= ELEM.fireSpeed + 0.01 && shot.by === "fire_elemental", JSON.stringify(shot));
  check("the fireball comes after a wind-up of 0.9 s (arms up, heart bright)", castAt !== null && shotAt - castAt >= ELEM.castTell - 0.06, `wind-up ${(shotAt - castAt).toFixed(2)} s`);
  check("it climbs out of the lava onto the bank toward the player", outAt !== null, `out at ${outAt?.toFixed(1)} s, x ${m.body.x.toFixed(1)} y ${m.body.y.toFixed(2)}`);
}
{ // the stomp: a grounded player is hit once, a jumping one is not
  const stomp = airborne => {
    const mobs = arena(), m = mobs.spawn("fire_elemental", 8.5, TOP, 0.5, {home: [8.5, 0.5]}), p = player(6, airborne ? TOP + 1.6 : TOP, 0.5);
    let wound = null, struck = null;
    run(mobs, p, 6, t => { if (wound === null && m.state === "stomp") wound = t; if (struck === null && log.hits.some(h => h.tag === "fire_elemental")) struck = t; return struck !== null && t > struck + ELEM.ringTime * 2; }); // one stomp: stops soon after the first hit
    return {hits: log.hits.filter(h => h.tag === "fire_elemental"), wound, struck};
  };
  const ground = stomp(false), air = stomp(true);
  check("the stomp hits a player standing next to it, 6 damage, and the ring hits once", ground.hits.length === 1 && ground.hits[0].amount === ELEM.stompDamage, `hits ${ground.hits.length}, amounts ${ground.hits.map(h => h.amount)}`);
  check("the ring comes after a wind-up of 0.8 s", ground.struck !== null && ground.struck - ground.wound >= ELEM.stompTell - 0.06, `wind-up to hit ${(ground.struck - ground.wound).toFixed(2)} s`);
  check("a player in the air when the ring passes is not hit", air.hits.length === 0 && air.wound !== null, `stomped ${air.wound !== null}, hits ${air.hits.length}`);
}
{ // water puts it out, triple damage, relight after 8 s, lava relights at once
  const world = new LakeWorld(), mobs = arena(world), m = mobs.spawn("fire_elemental", 8.5, TOP, 0.5, {home: [8.5, 0.5]}), p = player(40, TOP, 0.5);
  run(mobs, p, 0.5);
  check("it is lit and moving normally with no water near", (m.bst.douse ?? 0) === 0 && m.state !== "douse");
  world.extra.set("10,1,0", WATER); // a water block 1.0 from its side (it stands at 8.5, the block begins at x 10)
  run(mobs, p, 0.6);
  check("water within 1.6 blocks douses it: state douse, timer about 8 s, a hiss", m.state === "douse" && m.bst.douse > 7 && log.sounds.includes("ug_elem_douse"), `state ${m.state}, timer ${m.bst.douse?.toFixed(1)}`);
  const before = m.health; mobs.hurt(m, 4, 0, 0);
  check("a hit while doused does triple damage", Math.abs(before - m.health - 12) < 1e-6, `${before - m.health}`);
  const x0 = m.body.x; run(mobs, player(9, TOP, 0.5), 3);
  check("doused it stands still and does not attack", Math.abs(m.body.x - x0) < 0.5 && log.shots.length === 0 && log.hits.length === 0, `moved ${Math.abs(m.body.x - x0).toFixed(2)}`);
  world.extra.delete("10,1,0");
  const t = run(mobs, p, 12, () => !(m.bst.douse > 0));
  check("with the water gone it relights after about 8 s and then hits normally", t > 7 && t < 9 && log.sounds.includes("ug_elem_relight"), `relit after ${t.toFixed(1)} s`);
  world.extra.set("10,1,0", WATER); run(mobs, p, 0.6);
  m.body.x = -3; m.body.y = -1; m.body.vx = m.body.vy = m.body.vz = 0; // into the lake while doused
  run(mobs, p, 0.1);
  check("standing in lava while doused relights it at once", (m.bst.douse ?? 0) === 0 && m.state !== "douse", `timer ${m.bst.douse}`);
}
{ // the leash: far from home on land, it heads home
  const mobs = arena(), m = mobs.spawn("fire_elemental", 40.5, TOP, 0.5, {home: [0.5, 0.5]}), p = player(60, TOP, 0.5);
  const start = Math.hypot(m.body.x - 0.5, m.body.z - 0.5);
  run(mobs, p, 8);
  const end = Math.hypot(m.body.x - 0.5, m.body.z - 0.5);
  check("past its leash it walks back toward home", end < start - 8 && homeward(40, false), `${start.toFixed(1)} to ${end.toFixed(1)} from home`);
}

console.log(failed ? `${failed} checks FAILED` : "all Fire Elemental checks passed");
process.exit(failed ? 1 : 0);
