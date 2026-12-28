// The Coin-Op Cheese Robot without a browser: the use rules (coin wakes it, cheese calms it), the chase (walking speed, outrun, gives up, powers down),
// the bat (tell, then a modest hit with a knock), the calm, the spawn on the Moon only, the Field Guide line, the inspect lines and the sounds.
// Run: node tests/cheesebot.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {cheesebot, useResult, isCheese, awake, BOT, COIN} from "../src/game/space/cheesebot.js";
import {MOON_ENEMIES, moonSpawnKind, ROBOT_SHARE} from "../src/game/space/creatures.js";
import {registerBotSfx} from "../src/game/space/botsounds.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {cubeWorld, faceBiome} from "../src/game/space/worlds.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {PLAYER as PLAYER_STATS} from "../src/game/player.js";
import {allows} from "../src/game/universe/profiles.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/* ---------- the rules ---------- */
check("useResult: a coin wakes a sleeping robot, cheese calms an awake one, the rest is told what it wants",
  useResult("idle", COIN) === "coin" && useResult("chase", "moon_cheese") === "feed" && useResult("boot", "moon_cheese") === "feed" && useResult("idle", "moon_cheese") === "hungry" && useResult("chase", COIN) === "busy" && useResult("fed", "moon_cheese") === "busy" && useResult("chase", undefined) === null && useResult("idle", "stick") === null);
check("the coin and the cheese are real items", ITEM[COIN] !== undefined && ITEM.moon_cheese !== undefined && isCheese("moon_cheese") && !isCheese("bread") && !isCheese(undefined));
check("awake: boot, chase, wind, fed, off; a fresh creature (idle) is powered down", ["boot", "chase", "wind", "fed", "off"].every(awake) && !awake("idle") && !awake("walk"));
check("walking speed is the player's walk (sprinting outruns it)", BOT.speed === PLAYER_STATS.walk && PLAYER_STATS.sprint > BOT.speed);
check("def: a machine on the Moon with a note of at most 12 words, drops that exist, Moon-style voices", (() => { const d = cheesebot.def; return d.name === "Coin-Op Cheese Robot" && d.note.split(/\s+/).length <= MAX_DESC_WORDS && d.drops.every(([k]) => ITEM[k] !== undefined) && Object.values(d.snd).every(n => /^moon_/.test(n)); })(), cheesebot.def.note);
check("no borrowed names", !/wallace|gromit|cracker|cheese robot of/i.test(JSON.stringify(cheesebot.def)) && /Coin-Op Cheese Robot/.test(cheesebot.def.name));
check("it is in the Moon's creature table", MOON_ENEMIES.cheesebot === cheesebot);
check("the Moon's profile allows it", allows("moon", "creature:cheesebot"));
check("a world with air (the Garden Cube) does not allow it", !allows("garden", "creature:cheesebot"));
check("moonSpawnKind: a small share of the draws are robots, the rest are the hostile pool", moonSpawnKind(0) === "cheesebot" && moonSpawnKind(ROBOT_SHARE - 1e-9) === "cheesebot" && moonSpawnKind(ROBOT_SHARE + 1e-9) !== "cheesebot" && moonSpawnKind(0.999) === "gritback" && ROBOT_SHARE < 0.15);

/* ---------- the arena ---------- */
const moon = cubeWorld("moon"), GROUND = 44;
class Flat {
  constructor(terrain, biome) { Object.assign(this, {terrain, biome, minY: -64, seed: "penguin"}); }
  getBlock(x, y, z) { return y <= GROUND ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return GROUND; }
  column() { return {ready: true, biomes: new Uint8Array(256).fill(this.biome)}; }
  raycast() { return null; }
}
const TERRAIN = {cube: moon, gravityScale: moon.gravity, shadowAt: () => false, age: {id: "moon"}}, BIOME = faceBiome(0, 2);
const arena = () => {
  const log = {hits: [], drops: [], sounds: [], says: [], held: 0};
  const mobs = new Mobs(new THREE.Scene(), new Flat(TERRAIN, BIOME), {sound: name => log.sounds.push(name), drop: key => log.drops.push(key), say: t => log.says.push(t), consumeHeld: () => log.held++,
    particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, knock, tag})});
  return {mobs, log};
};
const player = (o = {}) => ({x: 0, y: GROUND + 1, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false, ...o});
const ctx = p => ({player: p, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, c, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, c); each(t); } };

{
  const {mobs, log} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 1, -6.5), p = player();
  mobs.ctx = ctx(p);
  run(mobs, ctx(p), 5);
  check("powered down: it stands still, however close you are, and hurts nobody", Math.hypot(m.body.x - 0.5, m.body.z + 6.5) < 0.1 && log.hits.length === 0 && !awake(m.state));
  check("a hit does not wake it (it needs a coin)", (mobs.hurt(m, 1, 0, 0), !awake(m.state)));
  check("cheese on a sleeping robot: told it wants a coin first, nothing eaten", mobs.interact(m, "moon_cheese") === true && log.held === 0 && /coin/.test(log.says.at(-1)));
  check("a stick does nothing", mobs.interact(m, "stick") === false);
  check("a coin: eaten, the robot boots, a toast tells the rule", mobs.interact(m, COIN) === true && log.held === 1 && m.state === "boot" && /cheese/.test(log.says.at(-1)) && log.sounds.includes("cheesebot_coin"));
  check("a second coin while awake is not spent", mobs.interact(m, COIN) === true && log.held === 1 && /awake/.test(log.says.at(-1)));
}
{
  // the chase: starts after the boot, at walking speed, a bat after a tell, a modest hit, gives up, powers down
  const {mobs, log} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 1, -14.5), p = player(), c = ctx(p);
  mobs.interact(m, COIN);
  const seen = [], speeds = [];
  run(mobs, c, BOT.boot - 0.2, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("boot: it does not move while it boots", seen.join() === "boot" && Math.hypot(m.body.vx, m.body.vz) < 0.01);
  run(mobs, c, 8, () => { if (!seen.includes(m.state)) seen.push(m.state); if (m.state === "chase") speeds.push(Math.hypot(m.body.vx, m.body.vz)); });
  const top = Math.max(...speeds);
  check("chase: starts, never faster than walking speed", seen.includes("chase") && top <= BOT.speed + 0.05 && top > BOT.speed * 0.9, `top ${top.toFixed(2)} of ${BOT.speed}`);
  check("the bat: a wind-up (the tell) comes first, then one modest hit with a knock", seen.includes("wind") && log.hits.length >= 1 && log.hits.every(h => h.tag === "cheesebot" && h.amount > 0 && h.amount <= 4 && h.knock >= 5) && log.sounds.includes("cheesebot_swing"), `${log.hits.length} hits`);
  check("the hits are spaced by the rest time", (() => { const n = log.hits.length; return n <= Math.ceil(8 / (BOT.rest + BOT.wind)) + 1; })(), `${log.hits.length} in 8 s`);
  check("bodies do not overlap the player's", Math.hypot(m.body.x - p.x, m.body.z - p.z) >= (m.body.w + p.w) / 2 - 0.1);
}
{
  // outrun it: a player who sprints away leaves it behind, and it gives up past GIVE_UP and powers down; a new coin wakes it again
  const {mobs, log} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 1, -3.5), p = player(), c = ctx(p);
  mobs.interact(m, COIN);
  const gap = [];
  run(mobs, c, 20, t => { p.z += PLAYER_STATS.sprint * 0.05; gap.push(Math.hypot(m.body.x - p.x, m.body.z - p.z)); });
  check("a sprinting player outruns it (the gap grows)", gap.at(-1) > gap[40] + 5, `gap ${gap[40].toFixed(1)} to ${gap.at(-1).toFixed(1)}`);
  run(mobs, c, BOT.down + 1);
  check("past GIVE_UP it loses interest and powers down", !awake(m.state) && log.sounds.includes("cheesebot_down"), m.state);
  check("a powered down robot needs another coin", (mobs.interact(m, COIN), m.state === "boot"));
}
{
  // battery: standing close and not being hit is not forever
  const {mobs} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 1, -3.5), p = player(), c = ctx(p);
  mobs.interact(m, COIN);
  run(mobs, c, BOT.power + BOT.boot + BOT.down + 3);
  check("it runs on a battery: after POWER seconds it powers down", !awake(m.state), m.state);
}
{
  // cheese: calm
  const {mobs, log} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 1, -9.5), p = player(), c = ctx(p);
  mobs.interact(m, COIN);
  run(mobs, c, BOT.boot + 1);
  check("feeding cheese while it chases: it eats (cheese spent), goes calm and glad", mobs.interact(m, "moon_cheese") === true && m.state === "fed" && log.held === 2 && log.sounds.includes("cheesebot_happy") && /calms/.test(log.says.at(-1)));
  const hits = log.hits.length;
  run(mobs, c, BOT.fed - 0.5);
  check("fed: it stays and hurts nobody", log.hits.length === hits && m.state === "fed");
  run(mobs, c, 0.6 + BOT.down + 0.5);
  check("then it powers down; it needs a coin again", !awake(m.state));
}
{
  // gravity: low (it is on the Moon): a hop off a ledge falls slowly
  const {mobs} = arena(), m = mobs.spawn("cheesebot", 0.5, GROUND + 6, -3.5), ys = [];
  run(mobs, ctx(player()), 0.6, () => ys.push(m.body.y));
  const fallen = GROUND + 6 - ys.at(-1);
  check("it falls in the Moon's gravity (slowly: about 0.3 of Earth's drop in the same time)", fallen > 0.1 && fallen < 0.5 * 0.5 * 26 * 0.36, `${fallen.toFixed(2)} blocks in 0.6 s`);
}
{
  // random spawns on the Moon: only robots by day in the sun, and they are the ones that stay
  const {mobs} = arena();
  for (let i = 0; i < 600; i++) mobs.randomSpawn({...ctx(player()), spawning: true});
  const kinds = [...new Set(mobs.list.map(m => m.kind))];
  check("by day in the sun the Moon spawns only robots and the friendly Glimmerling (the dark creatures need the dark), and does spawn some", mobs.list.length > 0 && kinds.includes("cheesebot") && kinds.every(k => k === "cheesebot" || k === "glimmerling"), kinds.join());
  check("a robot never spawns awake", mobs.list.every(m => !awake(m.state)));
}
{
  const names = [];
  registerBotSfx((name, run, wet) => { names.push(name); if (typeof run !== "function" || typeof wet !== "number") check("sfx shape", false, name); }, {tone() {}, noise() {}, grains() {}});
  check("sounds: coin, boot, swing, down, happy", names.join() === "cheesebot_coin,cheesebot_boot,cheesebot_swing,cheesebot_down,cheesebot_happy");
}
check("model: has the bat, the coin slot with its light, the head lamps and the limbs", ["bat", "slot", "slotGlow", "lampL", "lampR", "lampG", "armR", "legL", "legR", "head"].every(n => cheesebot.model().some(p => p.name === n)));

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
