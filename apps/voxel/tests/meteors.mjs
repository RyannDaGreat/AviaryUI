// Meteor storms (src/game/meteors/), checked without a browser:
//  1. storm.js: a storm is the same for every caller, rare, ends the same night, lands every impact inside its radius, and the pure helpers do what their examples say
//  2. the registries: the Asteroid Chunk block, ore, ingot, four armour pieces and the Asteroid Laser exist, recipes can be made, armour beats crystal, icons paint
//  3. the Moon Man: it never hurts, walks up to look at you, runs when hit
//  4. the runtime on a fake game: a warning once, craters and fires and hot meteorite for the impacts, only crater guards (guards.js) come, a world that does not allow storms gets none
//  5. the World Profile: home only
// Run: node tests/meteors.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {STORM_ONE_IN, CELL, RADIUS, DURATION_S, WARN_S, INTERVAL_S, FALL_S, stormOf, stormsNear, impactOf, impactsBetween, fallPosition, phaseOf, describeWhere} from "../src/game/meteors/storm.js";
import {MeteorStorms, warningText} from "../src/game/meteors/runtime.js";
import {METEOR_SLOTS, showerNight, meteorFill} from "../src/game/skyevents.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {iconPixels} from "../src/game/icons.js";
import {wornEffects, tierSet} from "../src/game/armor/catalog.js";
import {WEAPONS} from "../src/game/arsenal/designs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {allows} from "../src/game/universe/profiles.js";
import {CREATURE_NOTES} from "../src/game/descriptions.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const DAY = 720;

/* ---------- 1. storm.js ---------- */
const stormDays = [];
for (let d = 0; d < 400; d++) if (stormOf(0, 0, d, DAY)) stormDays.push(d);
check("storms are rare: about one cell-night in ten", stormDays.length > 400 / STORM_ONE_IN / 2 && stormDays.length < 400 / STORM_ONE_IN * 2, `${stormDays.length} of 400`);
const storm = stormOf(0, 0, stormDays[0], DAY);
check("a storm is the same every time it is asked", JSON.stringify(storm) === JSON.stringify(stormOf(0, 0, stormDays[0], DAY)));
check("the centre is inside its cell", storm.x >= 0 && storm.x < CELL && storm.z >= 0 && storm.z < CELL);
check("it ends the same night it starts", storm.end < (storm.day + 1) * DAY && storm.start > (storm.day + 0.5) * DAY, `${storm.start.toFixed(0)}..${storm.end.toFixed(0)} of day ${storm.day}`);
check("the warning comes before the start", storm.warn === storm.start - WARN_S && phaseOf(storm, storm.warn - 1) === "before" && phaseOf(storm, storm.warn + 1) === "warning" && phaseOf(storm, storm.start + 1) === "falling" && phaseOf(storm, storm.end + 1) === "over");
const all = impactsBetween(storm, storm.start - 1, storm.end + FALL_S);
check("a storm has about one impact per interval", all.length >= DURATION_S / INTERVAL_S * 0.95 && all.length <= DURATION_S / INTERVAL_S, `${all.length}`);
check("every impact lands inside the radius and inside the time", all.every(i => Math.hypot(i.x + 0.5 - storm.x, i.z + 0.5 - storm.z) <= RADIUS + 1 && i.t > storm.start && i.t <= storm.end));
check("impacts are in time order and a window query sees each one once", all.every((i, k) => k === 0 || i.t >= all[k - 1].t) && impactsBetween(storm, storm.start, storm.start + 30).length + impactsBetween(storm, storm.start + 30, storm.end + 1).length === all.length);
const chunky = all.filter(i => i.chunks > 0).length;
check("some impacts leave chunks, most do not", chunky > all.length * 0.2 && chunky < all.length * 0.6 && all.every(i => i.chunks <= 3), `${chunky} of ${all.length}`);
check("craters are between 1.8 and 3.4 blocks", all.every(i => i.crater >= 1.8 && i.crater <= 3.4));
check("a falling meteor lands on its spot and comes from above", JSON.stringify(fallPosition(all[0], 70, 0)) === JSON.stringify([all[0].x + 0.5, 70, all[0].z + 0.5]) && fallPosition(all[0], 70, FALL_S)[1] > 150);
check("impactOf is deterministic", JSON.stringify(impactOf(storm, 7)) === JSON.stringify(impactOf(storm, 7)));
check("stormsNear finds the storm from its cell and not from far away", stormsNear(storm.x, storm.z, storm.day, DAY, 50).length === 1 && stormsNear(storm.x + 20 * CELL, storm.z, storm.day, DAY, 50).every(s => s.id !== storm.id));
check("describeWhere reads as a compass", describeWhere(300, 0) === "about 300 blocks east" && describeWhere(-100, -100) === "about 140 blocks north-west" && describeWhere(0, -500) === "about 500 blocks north");

/* ---------- 2. registries ---------- */
check("the Asteroid Chunk block drops ore and needs a tier 2 pick", blocks[ID.mt_asteroid].drop === "mt_ore" && blocks[ID.mt_asteroid].tier === 2 && ITEM.mt_asteroid !== undefined);
check("ore, ingot, armour and the laser are items", ["mt_ore", "mt_ingot", "mt_helm", "mt_plate", "mt_greaves", "mt_boots", "asteroid_laser"].every(k => ITEM[k] !== undefined));
check("recipes exist: ingot (kiln), four armour pieces and the laser (forge)", ["mt_ingot", "mt_helm", "mt_plate", "mt_greaves", "mt_boots", "asteroid_laser"].every(k => recipes.some(r => r.out === k)) && recipes.find(r => r.out === "mt_ingot").station === "kiln" && recipes.find(r => r.out === "asteroid_laser").station === "forge");
const set = ["mt_helm", "mt_plate", "mt_greaves", "mt_boots"].map(k => items[ITEM[k]]), crystal = tierSet("crystal").map(k => items[ITEM[k]]);
check("the set takes four slots and beats crystal armour; the boots soak falls", set.map(d => d.slot).join() === "head,chest,legs,feet" && wornEffects(set).points > wornEffects(crystal).points && wornEffects(set).fall === 0.5, `${wornEffects(set).points} vs ${wornEffects(crystal).points}`);
const laser = items[ITEM.asteroid_laser];
check("the laser is an arsenal weapon on power cells", laser.arsenal === "asteroid_laser" && WEAPONS.asteroid_laser.kind === "charge" && WEAPONS.asteroid_laser.ammo === "power_cell" && ITEM.power_cell !== undefined);
const ICON_CELL = 32, STRIDE = 4, ALPHA = 3, flat = [];
for (const k of ["mt_ore", "mt_ingot", "mt_helm", "mt_plate", "mt_greaves", "mt_boots", "asteroid_laser"]) if (!iconPixels(items[ITEM[k]], ICON_CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) flat.push(k);
check("icons paint something", !flat.length, flat.join(" "));

/* ---------- 3. the Moon Man ---------- */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: 1}); }
  getBlock(x, y) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 0, block: 0}; }
  raycast() { return null; }
}
const arena = () => {
  const log = {hits: [], shots: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: s => log.shots.push(s), hurtPlayer: (a, fx, fz, kb, tag) => log.hits.push({a, tag}), shake: () => {}});
  return {mobs, log};
};
const playerAt = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxOf = p => ({player: p, timeOfDay: 0.5, day: 0, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, ctx, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) mobs.update(dt, ctx); };
{
  const {mobs, log} = arena(), p = playerAt(10.5, 0.5), m = mobs.spawn("moonman", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 14);
  const gap = Math.hypot(m.body.x - p.x, m.body.z - p.z);
  check("the Moon Man walks up to look at you and never hurts", gap < 4.5 && log.hits.length === 0 && log.shots.length === 0 && m.state === "look", `gap ${gap.toFixed(1)} state ${m.state}`);
  mobs.hurt(m, 1, p.x, p.z);
  const before = Math.hypot(m.body.x - p.x, m.body.z - p.z);
  run(mobs, ctxOf(p), 3);
  check("hit once, it runs away and still never hurts", Math.hypot(m.body.x - p.x, m.body.z - p.z) > before + 2 && log.hits.length === 0, `${before.toFixed(1)} -> ${Math.hypot(m.body.x - p.x, m.body.z - p.z).toFixed(1)}`);
}
check("the Moon Man is a calm kind with a Field Guide line", !KINDS.moonman.hostile && CREATURE_NOTES.moonman.length > 20 && KINDS.moonman.drops.some(d => d[0] === "mt_ore"));

/* ---------- 4. the runtime on a fake game ---------- */
function fakeGame({net = false, owns = true, world = "home"} = {}) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, log = {say: [], chat: [], explode: [], ignite: 0, set: [], spawns: [], particles: 0, sounds: 0};
  const GROUND = 40;
  const g = {
    log, cells, timeOfDay: 0.5, sundries: {days: storm.day}, space: {inSpace: false},
    net: {active: net, dayLength: DAY, owns: () => owns}, player: {body: {x: storm.x - RADIUS - 10, y: GROUND + 1, z: storm.z}, yaw: 0},
    world: {terrain: world === "home" ? {} : {age: {id: world}}, topY: () => GROUND, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y <= GROUND ? ID.stone : 0), id: world},
    say: t => log.say.push(t), chat: {post: t => log.chat.push(t)}, sound: () => { log.sounds++; }, particles: {add: () => { log.particles++; }},
    explode: (x, y, z, r) => log.explode.push({x, y, z, r}), weather: {fires: {ignite: () => { log.ignite++; return true; }}},
    sim: {set: (x, y, z, id) => { cells.set(key(x, y, z), id); log.set.push([x, y, z, id]); }},
    mobs: {mayLive: () => true, list: [], spawn: (kind, x, y, z, extra) => { const m = {kind, body: {x, z}, ...extra}; g.mobs.list.push(m); log.spawns.push(m); return m; }},
  };
  return g;
}
{
  const g = fakeGame(), ms = new MeteorStorms(g);
  ms.last = null;
  const at = t => { g.sundries.days = Math.floor(t / DAY); g.timeOfDay = (t % DAY) / DAY; };
  at(storm.warn - 3); ms.update(0.1);
  at(storm.warn + 2); ms.update(0.1);
  check("a warning line comes once, to the pill and the chat, with the distance", g.log.say.length === 1 && g.log.chat.length === 1 && g.log.say[0] === g.log.chat[0] && /Meteor storm warning/.test(g.log.say[0]) && /blocks east/.test(g.log.say[0]), g.log.say[0]);
  check("the sky shows a shower while the storm warns and falls", ms.skyActive());
  const dt = 0.25;
  for (let t = storm.warn + 2; t < storm.end + FALL_S + 2; t += dt) { at(t); ms.update(dt); }
  check("no second warning", g.log.say.length === 1);
  check("every impact made a crater", g.log.explode.length >= DURATION_S / INTERVAL_S * 0.95, `${g.log.explode.length}`);
  check("craters are small blasts of the impact's size", g.log.explode.every(e => e.r >= 1.8 && e.r <= 3.4));
  check("fires were set round the craters", g.log.ignite > g.log.explode.length);
  check("hot meteorite was placed on the crater floors (block id of the Hot Meteorite; it cools into the Asteroid Chunk, tests/hotore.mjs)", g.log.set.length > 0 && g.log.set.every(s => s[3] === ID.mt_hot && s[1] === 41), `${g.log.set.length}`);
  check("only the crater guards come to a crater field (owner R81, tests/meteorguards.mjs has the details)", g.log.spawns.every(m => ["moon_guard", "rock_miner", "crater_warden"].includes(m.kind)), [...new Set(g.log.spawns.map(m => m.kind))].join(" "));
  check("the meteors drew trails", g.log.particles > 100 && g.log.sounds > 50);
  const n = g.log.explode.length;
  for (let t = storm.end + FALL_S + 2; t < storm.end + 600; t += 1) { at(t); ms.update(1); }
  check("nothing falls after the storm", g.log.explode.length === n);
  check("and not after it", !ms.skyActive());
}
{
  const g = fakeGame({net: true, owns: false}), ms = new MeteorStorms(g);
  const t0 = storm.start + 20;
  g.net.dayLength = DAY;
  const realNow = Date.now; Date.now = () => t0 * 1000;
  ms.update(0.1);
  Date.now = () => (t0 + 30) * 1000; ms.update(0.1);
  Date.now = realNow;
  check("online the clock is the wall clock; craters still fall, but chunks are left to whoever owns the column", g.log.explode.length > 5 && g.log.set.length === 0, `${g.log.explode.length} craters`);
}
{
  const g = fakeGame(), ms = new MeteorStorms(g);
  const forced = ms.force();
  check("the command starts a storm a few seconds ahead, at the edge of the player's view", forced.start > ms.clockSeconds() && forced.start - ms.clockSeconds() < 10 && Math.hypot(forced.x - g.player.body.x, forced.z - g.player.body.z) > RADIUS);
  const s0 = g.log.say.length;
  ms.update(0.1);
  check("a forced storm warns at once", g.log.say.length === s0 + 1);
  check("warningText names the direction", /blocks south/.test(warningText(0, 300)));
}

{
  // the sky cue: on an ordinary night the storm flag turns the sporadic meteors into a shower (about one per 1.5 s instead of one per 25 s)
  const quiet = [...Array(60).keys()].find(d => !showerNight(d)), count = storm => {
    const a = new Float32Array(METEOR_SLOTS * 4), b = new Float32Array(METEOR_SLOTS * 4), c = new Float32Array(METEOR_SLOTS * 4), seen = new Set();
    for (let t = 0; t < 200; t += 0.1) { meteorFill(a, b, c, t, quiet, 0.75, storm); for (let i = 0; i < METEOR_SLOTS; i++) if (c[i * 4 + 3] > 0) seen.add(`${i}:${Math.floor(t / 1.5)}`); }
    return seen.size;
  };
  check("the storm flag makes the sky shower on a quiet night", count(true) > count(false) * 3, `${count(true)} vs ${count(false)}`);
}
/* ---------- 5. the World Profile ---------- */
check("the storm is home only; the Moon Man too; sky events elsewhere are unchanged", allows("home", "sky:meteor_storm") && !allows("moon", "sky:meteor_storm") && !allows("garden", "sky:meteor_storm") && allows("home", "creature:moonman") && !allows("moon", "creature:moonman") && allows("garden", "sky:meteors"));

console.log(failed ? `${failed} FAILED` : "all meteor storm checks passed");
process.exit(failed ? 1 : 0);
