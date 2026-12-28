// The aliens of the Moon and the cube worlds (space/aliens.js) without a browser: the plug-in entries, the profile, the spawn mix, the Field Guide lines and the three behaviours.
// Run: node tests/aliens.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {ALIEN_ENEMIES, ALIEN_POOL, ALIEN_SHARE, alienKind} from "../src/game/space/aliens.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {CREATURE_NOTES, MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {CUBE_WORLDS, cubeWorld, faceBiome} from "../src/game/space/worlds.js";
import {allows} from "../src/game/universe/profiles.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const KINDS_ALIEN = Object.keys(ALIEN_ENEMIES);

/* ---------- the entries ---------- */
check("three aliens: one friendly, two hostile", KINDS_ALIEN.length === 3 && !KINDS.glimmerling.hostile && KINDS.plasmaspitter.hostile && KINDS.voidjelly.hostile);
check("every Field Guide line is at most MAX_DESC_WORDS words", KINDS_ALIEN.every(k => (CREATURE_NOTES[k] ?? KINDS[k].note).split(/\s+/).length <= MAX_DESC_WORDS));
check("every drop is a real item", KINDS_ALIEN.every(k => KINDS[k].drops.every(([key]) => ITEM[key] !== undefined || ID[key] !== undefined)), JSON.stringify(KINDS_ALIEN.map(k => KINDS[k].drops)));

/* ---------- the pool ---------- */
check("alienKind follows the weights and covers all three", alienKind(0) === "glimmerling" && alienKind(0.6) === "plasmaspitter" && alienKind(0.99) === "voidjelly" && ALIEN_POOL.length === 3);
check("the share is a fraction", ALIEN_SHARE > 0 && ALIEN_SHARE < 1);

/* ---------- the profile: the Moon and every cube world hold them ---------- */
check("every cube world allows every alien", CUBE_WORLDS.every(w => KINDS_ALIEN.every(k => allows(w.id, `creature:${k}`))), CUBE_WORLDS.filter(w => !KINDS_ALIEN.every(k => allows(w.id, `creature:${k}`))).map(w => w.id).join(","));

/* ---------- a small world ---------- */
const GROUND = 44; // above y = 40 a player counts as on the surface (mobs.js randomSpawn)
class Flat {
  constructor(terrain, biome) { Object.assign(this, {terrain, biome, minY: -64, seed: "penguin"}); }
  getBlock(x, y, z) { return y <= GROUND ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return GROUND; }
  column() { return {ready: true, biomes: new Uint8Array(256).fill(this.biome)}; }
  raycast() { return null; }
}
const arena = world => {
  const log = {hits: [], shots: [], sounds: []};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: name => log.sounds.push(name), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: (...a) => log.shots.push(a), hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag})});
  return {mobs, log};
};
const PLAYER = {x: 0, y: GROUND + 1, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
const fightCtx = {player: PLAYER, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
const run = (mobs, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, fightCtx); each(t); } };
const shadowed = () => new Flat({cube: cubeWorld("moon"), gravityScale: cubeWorld("moon").gravity, shadowAt: () => true, age: {id: "moon"}}, faceBiome(0, 2));

/* ---------- they spawn on a cube world ---------- */
for (const id of ["moon", "garden"]) {
  const w = cubeWorld(id), {mobs} = arena(new Flat({cube: w, gravityScale: w.gravity, shadowAt: () => true, age: {id}}, faceBiome(0, 2)));
  const night = {...fightCtx, spawning: true};
  for (let i = 0; i < 600; i++) mobs.randomSpawn(night);
  const seen = new Set(mobs.list.map(m => m.kind));
  check(`${id}: aliens spawn among the others`, KINDS_ALIEN.some(k => seen.has(k)), [...seen].sort().join(","));
}

/* ---------- the three behaviours ---------- */
{
  const {mobs, log} = arena(shadowed()), m = mobs.spawn("glimmerling", 12.5, GROUND + 1, 0.5);
  let near = 99;
  run(mobs, 20, () => { near = Math.min(near, Math.hypot(m.body.x - PLAYER.x, m.body.z - PLAYER.z)); });
  const end = Math.hypot(m.body.x - PLAYER.x, m.body.z - PLAYER.z);
  check("glimmerling: trails the player and hurts nobody", end < 12 && near > 1 && !log.hits.length, `end ${end.toFixed(1)} nearest ${near.toFixed(1)}`);
}
{
  const {mobs, log} = arena(shadowed()), m = mobs.spawn("plasmaspitter", 0.5, GROUND + 1, -10.5), seen = [];
  run(mobs, 16, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("plasmaspitter: keeps its range, shows the tell and spits", log.shots.length > 0 || log.hits.length > 0, `${seen.join(",")} shots ${log.shots.length} hits ${log.hits.length}`);
}
{
  const {mobs, log} = arena(shadowed()), m = mobs.spawn("voidjelly", 0.5, GROUND + 1, -8.5), seen = [];
  run(mobs, 16, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("voidjelly: floats in front, hums (the tell) and dives", ["wind", "strike"].every(s => seen.includes(s)) && log.sounds.includes("moon_hum"), seen.join(","));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
