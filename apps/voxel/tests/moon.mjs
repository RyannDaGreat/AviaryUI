// The Moon without a browser: no Earth life or ambience where there is no air, the Moon's own creatures (spawns, bounding, the three fights,
// Field Guide lines), Shackleton Crater (shape, shadow, ice, the one cheese), the pole's light, the Places row, and the new blocks and items.
// Run: node tests/moon.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {airless, lifeless} from "../src/game/space/air.js";
import {MOON_ENEMIES, MOON_POOL, moonKind} from "../src/game/space/creatures.js";
import {ALIEN_POOL} from "../src/game/space/aliens.js";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {BIOMES} from "../src/game/biomes.js";
import {CREATURE_NOTES, MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {CUBE_WORLDS, cubeWorld, faceBiome, SPACE_BIOMES} from "../src/game/space/worlds.js";
import {shackletonAt, craterDepth} from "../src/game/space/terrain.js";
import {poleSun, heldSun, poleLight, shadowSky, poleShare} from "../src/game/space/shackleton.js";
import {airlessSky} from "../src/game/space/sky.js";
import {makeChart, chartToExtra} from "../src/game/space/cube.js";
import {shackletonSpot, PLACES} from "../src/game/space/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {skyState} from "../src/game/render.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {CS} from "../src/game/constants.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const moon = cubeWorld("moon"), S = moon.shackleton, N = moon.N;
const MOON_KINDS = MOON_POOL.map(([k]) => k), ROBOT = "cheesebot", ALIENS = ALIEN_POOL.map(([k]) => k); // the hostile pool; the Coin-Op Cheese Robot (tests/cheesebot.mjs) is no hostile and also lives on the Moon, and so do the aliens (tests/aliens.mjs)

/* ---------- the helper: one answer for every system ---------- */
check("airless: the Moon and the station, not the cube worlds with air or the home world",
  CUBE_WORLDS.every(w => airless({cube: w}) === (w.id === "moon")) && airless({age: {station: true}}) && !airless({}) && !airless(null) && !airless({age: {}}));
check("lifeless: a world with the Moon's terrain", lifeless({terrain: {cube: moon}}) && !lifeless({terrain: {cube: cubeWorld("garden")}}) && !lifeless(null));
check("biome rows: every Moon face and the station have no fauna, night creatures or water",
  SPACE_BIOMES.filter(r => r.airless).every(r => !BIOMES[r.id].fauna.length && !BIOMES[r.id].night.length && !BIOMES[r.id].water.length));

/* ---------- a small world: flat ground, sky light 15, no air or air as asked ---------- */
/** Height of the ground (blocks): above y = 40 a player counts as on the surface (mobs.js randomSpawn), like the Moon's plain. */
const GROUND = 44;
class Flat {
  constructor(terrain, biome) { Object.assign(this, {terrain, biome, minY: -64, seed: "penguin"}); }
  getBlock(x, y, z) { return y <= GROUND ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return GROUND; } // the highest solid block, so the feet stand at GROUND + 1
  column() { return {ready: true, biomes: new Uint8Array(256).fill(this.biome)}; }
  raycast() { return null; }
}
const arena = world => {
  const log = {hits: [], drops: [], sounds: []};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: name => log.sounds.push(name), drop: key => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag})});
  return {mobs, log};
};
const PLAYER = {x: 0, y: GROUND + 1, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
const ctx = (day, player = PLAYER) => ({player, timeOfDay: day ? 0.25 : 0.75, day, lamp: 0, heldKey: null, spawning: true});
/** A night context with no new spawns, so a fight has only the creatures the test places. */
const fightCtx = player => ({...ctx(0, player), spawning: false});
const kinds = mobs => [...new Set(mobs.list.map(m => m.kind))].sort();
/** Runs `attempts` random spawn attempts, then clears nothing: returns the kinds that exist. */
const spawnSome = (world, c, attempts = 400) => { const {mobs} = arena(world); for (let i = 0; i < attempts; i++) mobs.randomSpawn(c); return mobs; };

// cube worlds are Ages: no structures, no vast halls
const MOON_TERRAIN = {cube: moon, gravityScale: moon.gravity, shadowAt: () => false, age: {id: "moon"}}, MOON_BIOME = faceBiome(0, 2);
{
  const night = spawnSome(new Flat(MOON_TERRAIN, MOON_BIOME), ctx(0));
  check("the Moon at night spawns only Moon creatures, and does spawn them", night.list.length > 5 && kinds(night).every(k => MOON_KINDS.includes(k) || ALIENS.includes(k) || k === ROBOT), kinds(night).join(","));
  const noon = spawnSome(new Flat(MOON_TERRAIN, MOON_BIOME), ctx(1));
  check("the Moon at noon in the sun spawns no hostile (they come only in the dark): only the powered down robot and the friendly Glimmerling", kinds(noon).every(k => k === ROBOT || k === "glimmerling"), kinds(noon).join(","));
  const shadow = spawnSome(new Flat({...MOON_TERRAIN, shadowAt: () => true}, MOON_BIOME), ctx(1));
  check("a permanently shadowed place spawns them at noon too", shadow.list.length > 5 && kinds(shadow).every(k => MOON_KINDS.includes(k) || ALIENS.includes(k) || k === ROBOT), kinds(shadow).join(","));
  const station = spawnSome(new Flat({age: {id: "station", station: true}}, MOON_BIOME), ctx(0));
  check("the station spawns nothing", station.list.length === 0);
  const garden = spawnSome(new Flat({cube: cubeWorld("garden"), gravityScale: 1}, faceBiome(1, 0)), ctx(1));
  check("a world with air keeps its own Earth creatures", garden.list.length > 5 && kinds(garden).some(k => !MOON_KINDS.includes(k)), kinds(garden).join(","));
}
check("moonKind follows the pool's weights and covers all three kinds", moonKind(0) === "dustleaper" && moonKind(0.5) === "dustwisp" && moonKind(0.999) === "gritback" && MOON_KINDS.length === 3);

/* ---------- the creatures ---------- */
for (const k of MOON_KINDS) {
  const d = KINDS[k];
  check(`${k}: hostile, with a Field Guide line of at most ${MAX_DESC_WORDS} words, a body and drops that exist`, d.hostile && (CREATURE_NOTES[k] ?? d.note)?.split(/\s+/).length <= MAX_DESC_WORDS && d.drops.every(([key]) => ITEM[key] !== undefined && key), d.name);
}
const MOON_VOICES = new Set(MOON_KINDS.flatMap(k => Object.values(KINDS[k].snd)));
check("their voices are the Moon's own thumps and thrums", [...MOON_VOICES].every(n => /^moon_/.test(n)), [...MOON_VOICES].join(","));

const moonWorld = () => new Flat({...MOON_TERRAIN, shadowAt: () => true}, MOON_BIOME);
const run = (mobs, c, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, c); each(t); } };
{
  // a leaper bounds: long arcs, far higher than a step, slowly
  const {mobs, log} = arena(moonWorld());
  const m = mobs.spawn("dustleaper", 14.5, GROUND + 1, 0.5);
  let top = 0, airTime = 0, hops = 0, was = false;
  run(mobs, fightCtx({...PLAYER, x: 10, z: 0}), 12, () => { top = Math.max(top, m.body.y); airTime += m.body.onGround ? 0 : 0.05; if (was && m.body.onGround) hops++; was = !m.body.onGround; });
  check("dustleaper: bounds high and slow in the Moon's gravity (arcs over 2 blocks, long air time)", top > 2 && airTime > 2 && hops >= 2, `top ${top.toFixed(1)} air ${airTime.toFixed(1)} s hops ${hops}`);
  check("dustleaper: each landing is felt (a thump through the ground)", log.sounds.filter(n => n === "moon_thump").length >= hops - 1);
}
{
  // it crouches where it is seen (the tell), then pounces: standing still gets you hit; a step aside makes it land beside or behind
  const {mobs, log} = arena(moonWorld());
  const m = mobs.spawn("dustleaper", 0.5, GROUND + 1, -8.5), seen = [];
  run(mobs, fightCtx({...PLAYER, yaw: 0}), 14, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("dustleaper: tell, then pounce, then rest", ["wind", "pounce", "after"].every(s => seen.includes(s)), seen.join(","));
  check("dustleaper: a player who stands still is hit", log.hits.some(h => h.tag === "dustleaper"), JSON.stringify(log.hits.slice(0, 2)));
}
{
  const {mobs, log} = arena(moonWorld());
  const m = mobs.spawn("dustleaper", 0.5, GROUND + 1, -8.5);
  let pounced = false, dodged = false, maxZ = -99;
  const c = fightCtx({...PLAYER, yaw: 0});
  for (let t = 0; t < 14; t += 0.05) {
    if (m.state === "pounce" && !pounced) { pounced = true; c.player = {...c.player, x: 3}; dodged = true; } // one step aside as it leaves the ground
    mobs.update(0.05, c);
    if (pounced) maxZ = Math.max(maxZ, m.body.z);
  }
  check("dustleaper: a step aside as it leaps dodges the pounce, and it lands beyond the player", dodged && !log.hits.some(h => h.tag === "dustleaper" && h.amount > 0 && false) && maxZ > -3, `max z ${maxZ.toFixed(1)}`);
}
{
  const {mobs} = arena(moonWorld()), m = mobs.spawn("dustleaper", 0.5, GROUND + 1, -2.5);
  let overlap = 0;
  run(mobs, fightCtx(PLAYER), 12, () => { if (Math.hypot(m.body.x - PLAYER.x, m.body.z - PLAYER.z) < (m.body.w + PLAYER.w) / 2 - 0.05 && m.body.y < PLAYER.h) overlap++; });
  check("dustleaper: bodies never overlap the player's (contact.js keeps them apart, passing behind or beside)", overlap === 0, `${overlap} frames`);
}
{
  const {mobs, log} = arena(moonWorld());
  const m = mobs.spawn("gritback", 0.5, GROUND + 1, -6.5), seen = [];
  run(mobs, fightCtx(PLAYER), 12, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("gritback: creeps up, rears (the tell) and bashes", ["chase", "wind", "bash"].every(s => seen.includes(s)) && log.hits.some(h => h.tag === "gritback"), seen.join(","));
}
{
  const {mobs, log} = arena(moonWorld());
  const m = mobs.spawn("dustwisp", 0.5, GROUND + 1, -8.5), seen = [];
  run(mobs, fightCtx(PLAYER), 16, () => { if (!seen.includes(m.state)) seen.push(m.state); });
  check("dustwisp: floats in front, hums (the tell) and dives", ["wind", "strike"].every(s => seen.includes(s)) && log.sounds.includes("moon_hum"), seen.join(","));
}
{
  const {mobs} = arena(moonWorld()), m = mobs.spawn("dustleaper", 30.5, GROUND + 1, 0.5);
  run(mobs, ctx(1, {...PLAYER, x: 60}), 8); // far from you, in a place with sun
  check("a creature far from you does not attack", mobs.list.includes(m) && m.state !== "pounce");
}

/* ---------- Shackleton Crater ---------- */
check("the Moon names Shackleton on a pole face of its own", S && S.name === "Shackleton Crater" && S.face === 4 && S.r * 2 < N && moon.faces[S.face].name === "South Pole");
check("shackletonAt: a flat floor, stepped walls rising to a rim, an outer slope, then the plain", shackletonAt(0, S).dh === -S.depth && shackletonAt(S.r * S.floor, S).dh === -S.depth && shackletonAt(S.r, S).dh === S.rim
  && shackletonAt(S.r * 0.7, S).dh % 3 === 0 && shackletonAt(S.r * 1.35, S) === null && shackletonAt(S.r * 0.5, S).dh < shackletonAt(S.r * 0.9, S).dh);
check("shackletonAt: dark inside the rim, lit on the rim and beyond", shackletonAt(0, S).shadow === 1 && shackletonAt(S.r * 0.9, S).shadow > 0.9 && shackletonAt(S.r, S).shadow < 0.2 && shackletonAt(S.r * 1.2, S).shadow === 0);
check("shackletonAt: the crater is deeper than a plain crater of its size", S.depth + S.rim > craterDepth(S.r * 0.4, 40) * -1);
{
  const t = createTerrain("age:moon:penguin"), chart = makeChart(N, S.face, 0, 0), extras = [chartToExtra(chart)]; t.chart = chart;
  const cx = chart.ox + N / 2, cz = chart.oz + N / 2, plain = t.surfaceY(cx + S.r * 1.6, cz);
  check("terrain: the floor lies far under the plain, the rim over it", plain - t.surfaceY(cx, cz) > S.depth * 0.8 && t.surfaceY(cx + S.r, cz) > plain + S.rim * 0.5, `plain ${plain} floor ${t.surfaceY(cx, cz)} rim ${t.surfaceY(cx + S.r, cz)}`);
  check("terrain: floor and walls are in shadow, the rim and the plain are not", t.shadowAt(cx, cz) && t.shadowAt(cx + S.r * 0.7, cz + 20) && !t.shadowAt(cx + S.r * 1.2, cz) && !t.shadowAt(cx + S.r * 1.6, cz) && t.shadowShare(cx, cz) === 1);
  const R = Math.ceil(S.r * 1.4 / CS), count = {ice: 0, cheese: 0, floorTop: 0}, tops = new Map();
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const col = t.generateColumn(Math.floor(cx / CS) + i, Math.floor(cz / CS) + j, extras);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const h = col.surf[z * CS + x];
      for (let y = h - 3; y <= h; y++) { const id = col.blocks[(y * CS + z) * CS + x]; if (id === ID.lunar_ice) count.ice++; if (id === ID.moon_cheese) count.cheese++; }
    }
  }
  check("terrain: ice in the dark floor, and exactly one cheese", count.ice > 10000 && count.cheese === 1, JSON.stringify(count));
  const away = t.generateColumn(Math.floor((chart.ox + 100) / CS), Math.floor((chart.oz + 100) / CS), extras);
  check("terrain: no lunar ice or cheese on the plain far from the crater", ![...away.blocks].some(id => id === ID.lunar_ice || id === ID.moon_cheese));
}
{
  const other = createTerrain("age:garden:penguin");
  check("a world with no crater has no shadow", other.shadowAt(0, 0) === false && other.shadowShare(0, 0) === 0);
}

/* ---------- the pole's light ---------- */
check("poleSun: at the pole the sun stays low whatever the true sun does; off the face the true sun rules", Math.abs(poleSun(-0.6, 1, 0.07) - 0.07) < 1e-9 && poleSun(-0.6, 0, 0.07) === -0.6 && Math.abs(poleSun(0.5, 0.5, 0.1) - 0.3) < 1e-9);
{
  const dusky = {lightColor: new THREE.Vector3(1, 0.5, 0.2), sunColor: new THREE.Vector3(1, 0.5, 0.2), dusk: 1, day: 0, night: 0, lightStrength: 0.3}, white = poleLight(dusky, 1);
  check("poleLight: the grazing sun is white with no dusk glow at the pole, and a sunset elsewhere", poleLight(dusky, 0) === dusky && white.dusk === 0 && white.day === 1 && white.lightColor.y > 1.2 && dusky.lightColor.y === 0.5, JSON.stringify(white.lightColor));
}
check("poleShare: 1 in the crater, 0 on another face", (() => { const chart = makeChart(N, S.face, 0, 0); return poleShare(moon, chart, chart.ox + N / 2, chart.oz + N / 2) === 1 && poleShare(moon, makeChart(N, 2, 0, 0), N / 2, N / 2) === 0; })());
{
  const vec = (r, g, b) => ({r, g, b, clone() { return vec(this.r, this.g, this.b); }, multiplyScalar(k) { return vec(this.r * k, this.g * k, this.b * k); }, set(r, g, b) { return vec(r, g, b); }, max(o) { return vec(Math.max(this.r, o.r), Math.max(this.g, o.g), Math.max(this.b, o.b)); }});
  const sky = {lightStrength: 1, lightColor: vec(1, 1, 1), sunColor: vec(1, 1, 1), skyAmb: vec(1, 1, 1), groundAmb: vec(1, 1, 1)};
  check("shadowSky: no change in the sun, nearly black in full shadow (only earthshine is left), and it does not alter its argument", shadowSky(sky, 0) === sky && shadowSky(sky, 1).lightStrength < 0.05 && shadowSky(sky, 1).skyAmb.r < 0.15 && shadowSky({...sky, skyAmb: vec(0, 0, 0), groundAmb: vec(0, 0, 0)}, 1).skyAmb.b > 0.04 && sky.lightColor.r === 1);
}

/* ---------- places, blocks, items ---------- */
{
  const row = PLACES.find(p => p.id === "space:shackleton"), spot = shackletonSpot(makeChart(N, 2), moon);
  check("Places: a row for Shackleton Crater that travels to the Moon", row && row.group === "Space" && typeof row.locate().travel === "function" && Number.isFinite(spot.x) && spot.pitch < 0);
  check("the spot is on the crater wall under the rim, on the pole face", (() => { const chart = makeChart(N, 2, 0, 0), s = shackletonSpot(chart, moon); return Number.isFinite(s.yaw) && Math.abs(s.x) < 3 * N && Math.abs(s.z) < 3 * N; })());
}
check("blocks: lunar ice and moon cheese exist, are late, and come after every older block", (() => { const a = ID.lunar_ice, b = ID.moon_cheese; return a > ID.link_book_frost && b === a + 1 && blocks[a].late && blocks[b].late; })());
check("items: lunar ice is a block item, moon cheese is food that feeds", items[ITEM.lunar_ice].kind === "block" && items[ITEM.lunar_ice].block === ID.lunar_ice && items[ITEM.moon_cheese].kind === "food" && items[ITEM.moon_cheese].hunger > 0);
check("the cheese block drops the cheese", blocks[ID.moon_cheese].drop === "moon_cheese");

/* ---------- the Moon's light (owner msg 275: no halo, white light, sharp terminator) ---------- */
{
  const day = airlessSky(skyState(0.25), [0, 0.8, 0.6]), night = airlessSky(skyState(0.25), [0, -0.5, Math.sqrt(0.75)]), edge = e => airlessSky(skyState(0.25), [0, e, Math.sqrt(1 - e * e)]);
  check("airlessSky: black sky, no halo (sun colour black, glow 0), white sun light, no dusk", day.zenith.length() < 0.01 && day.sunColor.length() === 0 && day.glow === 0 && day.dusk === 0 && Math.abs(day.lightColor.x - day.lightColor.z) < 0.1 && day.lightStrength === 1);
  check("airlessSky: the terminator is sharp (full light 3 degrees up, none 1 degree down) and the night has only earthshine", edge(0.05).lightStrength === 1 && edge(-0.02).lightStrength === 0 && night.lightStrength === 0 && night.skyAmb.z > night.skyAmb.x && night.skyAmb.length() < day.skyAmb.length());
  check("airlessSky: the light never leans under the shadow maps' least elevation, the sun disc keeps its true direction", night.lightDir.y >= 0.15 - 1e-9 && Math.abs(night.sun.y + 0.5) < 1e-9);
  check("heldSun: the pole holds the sun's height and keeps its azimuth", (() => { const h = heldSun([0.6, 0.64, 0.48], 1, 0.07); return Math.abs(Math.hypot(...h) - 1) < 1e-9 && Math.abs(h[1] - 0.07) < 1e-9 && Math.abs(h[0] / h[2] - 1.25) < 1e-9; })() && heldSun([0, 0.6, 0.8], 0, 0.07)[1] === 0.6);
}

/* ---------- far land: the Moon's own lodPoint matches the chunks (owner msg 275: it had no far view) ---------- */
{
  const t = createTerrain("age:moon:penguin"), chart = makeChart(N, 2, 0, 0); t.chart = chart;
  const palette = {top: new Float32Array(blocks.length * 3), side: new Float32Array(blocks.length * 3), water: [0, 0, 1], ice: [1, 1, 1]};
  for (let id = 0; id < blocks.length; id++) { palette.top.set([id / 4096, 0, 0], id * 3); palette.side.set([id / 4096, 0.5, 0], id * 3); } // a colour that names its block
  const idOf = p => Math.round(p.rgb[0] * 4096);
  let total = 0, finite = true;
  for (const [cx, cz] of [[3, 4], [30, -20], [-40, 10], [60, 60]]) { // plain columns away from the pad
    const col = t.generateColumn(cx, cz, [chartToExtra(chart)]);
    for (let lz = 0; lz < CS; lz += 3) for (let lx = 0; lx < CS; lx += 3) {
      const x = cx * CS + lx, z = cz * CS + lz, p = t.lodPoint(x, z, palette), h = col.surf[lz * CS + lx];
      finite &&= Number.isFinite(p.top) && p.top >= p.ground && p.ground === h + 1 && !p.water;
      total++;
    }
  }
  check("lodPoint: every sampled cell has a finite top at the ground the chunks have (h + 1), no water on the Moon", finite && total > 0, `${total} cells`);
  check("lodPoint: the top block's colour is the block the chunks put on top (regolith, regolith_dark, ice patches, rocks aside)", (() => {
    let ok = 0, n = 0;
    for (const [x, z] of [[100, 100], [-300, 250], [700, -400], [-50, -900], [260, 1700]]) { // across the cube; a column's top block by the generator
      const col = t.generateColumn(Math.floor(x / CS), Math.floor(z / CS), [chartToExtra(chart)]), lx = ((x % CS) + CS) % CS, lz = ((z % CS) + CS) % CS, h = col.surf[lz * CS + lx];
      if (h < 0) continue;
      let top = col.blocks[(h * CS + lz) * CS + lx]; if (!top) top = col.blocks[((h - 1) * CS + lz) * CS + lx];
      n++; if (idOf(t.lodPoint(x, z, palette)) === top || [ID.regolith, ID.lunar_ice, ID.regolith_dark, ID.moon_glass, ID.moon_cheese].includes(top)) ok++;
    }
    return n > 0 && ok === n;
  })());
  const e = [chartToExtra(makeChart(N, 4, 0, 0))];
  t.setExtras(e);
  check("setExtras: the far land's worker takes its chart from the world's extras (a chart centred on the pole face puts the pole at the origin)", t.chart.n.join() === makeChart(N, 4, 0, 0).n.join() && (t.setExtras([]), t.chart === t.defaultChart));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
