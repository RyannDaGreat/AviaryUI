// The Moon's lava tubes without a browser: the helper maths, determinism, how many tubes there are and how big, that every tube has two collapsed
// ends and can be walked from one to the other, that the roof is always at least three blocks thick (a radiation shelter), that no tube lies in a
// reserved place or over a face edge or in another tube, the real terrain columns, and the cache, its loot and the finds.
// Run: node tests/lavatubes.mjs     Exit code 1 when a check fails.
import {archHeight, lowerEnvelope, rampFloor, at, locate, floorAt} from "../src/game/space/lavatubes.js";
import {createTerrain} from "../src/game/terrain.js";
import {makeChart, chartToExtra, cornerDistance} from "../src/game/space/cube.js";
import {cubeWorld} from "../src/game/space/worlds.js";
import {PAD_HALF, PAD_CLEAR} from "../src/game/space/station.js";
import {HARDWARE_KINDS} from "../src/game/space/moonsites.js";
import {PLAZA, PLAZA_BLEND} from "../src/game/space/pillars.js";
import {SHIELD_BLOCKS} from "../src/game/space/radrules.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {lootFor, lootKeys} from "../src/game/loot.js";
import {CS, colIndex} from "../src/game/constants.js";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {MOON_POOL} from "../src/game/space/creatures.js";
import {faceBiome} from "../src/game/space/worlds.js";
import {installMobShading} from "../src/game/shaders/mob.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const moon = cubeWorld("moon"), N = moon.N, SEEDS = ["penguin", "moonwalk", "tubes"], FACES = [0, 1, 2, 3, 4, 5];

/* ---------- helper maths (the doc examples) ---------- */
check("archHeight: middle, side, outside", archHeight(0, 9, 6) === 6 && archHeight(4, 9, 6) === 4 && archHeight(5, 9, 6) === 0, `${archHeight(0, 9, 6)} ${archHeight(4, 9, 6)} ${archHeight(5, 9, 6)}`);
check("lowerEnvelope: dips toward a low station, one block per station", lowerEnvelope([30, 30, 20, 30, 30]).join() === "22,21,20,21,22" && lowerEnvelope([5]).join() === "5");
check("rampFloor rises one block per three", rampFloor(20, 0) === 20 && rampFloor(20, 7) === 22);
const line = {segs: [{x0: 0, z0: 0, ux: 1, uz: 0, len: 10, s0: 0}], L: 10};
check("at: on the line and on its extension", at(line, 4).x === 4 && at(line, -5).x === -5 && at(line, 14).x === 14);
check("locate: along and sideways, also past the end", locate(line, 4, 3).s === 4 && locate(line, 4, 3).d === 3 && locate(line, 14, -1).s === 14 && locate(line, 14, -1).d === -1);
check("floorAt: stations inside, ramp past the ends", floorAt({floors: [20, 21, 21], L: 8, ns: 2}, 2) === 21 && floorAt({floors: [20, 21, 21], L: 8, ns: 2}, -6) === 22);

/* ---------- determinism, other worlds ---------- */
const terrains = Object.fromEntries(SEEDS.map(s => [s, createTerrain(`age:moon:${s}`)]));
const sig = t => FACES.map(f => t.lavaTubes.onFace(f).map(x => `${x.key}:${x.L.toFixed(2)}:${x.floors.join(".")}`).join("|")).join("#");
check("same seed, same tubes", sig(terrains.penguin) === sig(createTerrain("age:moon:penguin")));
check("another seed, other tubes", sig(terrains.penguin) !== sig(terrains.moonwalk));
check("other cube worlds have no tubes", createTerrain("age:garden:penguin").lavaTubes === null);

/* ---------- how many, how big ---------- */
const all = SEEDS.flatMap(s => FACES.flatMap(f => terrains[s].lavaTubes.onFace(f).map(tube => ({s, f, tube}))));
const perFace = all.length / (SEEDS.length * FACES.length);
check("tubes per face: a handful to a few dozen", perFace >= 4 && perFace <= 40, perFace.toFixed(1));
check("every face of every seed has a tube", SEEDS.every(s => FACES.every(f => terrains[s].lavaTubes.onFace(f).length > 0)));
check("tubes are long and wide", all.every(({tube}) => tube.L >= 75 && tube.w >= 7 && tube.w <= 13 && tube.ht >= 5 && tube.ht <= 9), `L ${Math.min(...all.map(a => a.tube.L)).toFixed(0)} to ${Math.max(...all.map(a => a.tube.L)).toFixed(0)}`);
check("every tube has two ramps", all.every(({tube}) => tube.ramps.every(r => r >= 3 && r <= 93)), `ramps ${Math.min(...all.flatMap(a => a.tube.ramps))} to ${Math.max(...all.flatMap(a => a.tube.ramps))}`);
check("every tube floor is above bedrock", all.every(({tube}) => Math.min(...tube.floors) >= 6));
check("floors change by at most 1 per station", all.every(({tube}) => tube.floors.every((f, i) => i === 0 || Math.abs(f - tube.floors[i - 1]) <= 1)));
check("most tubes have skylights", all.filter(({tube}) => tube.skylights.length).length / all.length > 0.8, `${all.filter(a => a.tube.skylights.length).length}/${all.length}`);

/* ---------- not in reserved places, not over an edge, not in each other ---------- */
const KEEP = 40;
let badPlace = 0, badEdge = 0, badOverlap = 0;
for (const {s, f, tube} of all) {
  for (let d = -tube.ramps[0]; d <= tube.L + tube.ramps[1]; d += 4) {
    const p = at(tube, d), mid = Math.max(Math.abs(p.x - N / 2), Math.abs(p.z - N / 2));
    if (f === moon.arrival.face && mid < PAD_HALF + PAD_CLEAR + PLAZA_BLEND + KEEP) badPlace++;
    if (cornerDistance(f, p.x, p.z, N).r < 48 + PLAZA + PLAZA_BLEND + KEEP) badPlace++;
    if (moon.shackleton && f === moon.shackleton.face && mid < moon.shackleton.r * 1.35 + KEEP) badPlace++;
    if (Math.min(p.x, p.z, N - p.x, N - p.z) < 1) badEdge++;
    for (const site of terrains[s].hardwareSites(f)) if (Math.max(Math.abs(p.x - site.u), Math.abs(p.z - site.v)) < HARDWARE_KINDS[site.kind].flat + HARDWARE_KINDS[site.kind].blend + KEEP) badPlace++;
  }
  for (const other of terrains[s].lavaTubes.onFace(f)) {
    if (other.key >= tube.key) continue;
    for (let d = 0; d <= tube.L; d += 4) { const p = at(tube, d), q = locate(other, p.x, p.z); if (Math.abs(q.d) < (tube.w + other.w) / 2 && q.s >= 0 && q.s <= other.L) badOverlap++; }
  }
}
check("no tube in the pad, the pillar plazas, the hardware sites, the great crater or Shackleton (with 40 blocks to spare)", badPlace === 0, `${badPlace} bad`);
check("no tube reaches a face edge", badEdge === 0);
check("no two tubes cross", badOverlap === 0, `${badOverlap} bad`);

/* ---------- the ground the tubes are cut into ---------- */
const penguin = terrains.penguin, faceChart = f => makeChart(N, f);
const bare = (f, iu, iv) => penguin.heightAt(faceChart(f), iu - N / 2, iv - N / 2);
const sample = bare(2, 100, 200);
check("face cell (u, v) is chart cell (u - N/2, v - N/2), the cell's middle at +0.5", sample.u === 100.5 && sample.v === 200.5 && sample.face === 2, `${sample.u},${sample.v} face ${sample.face}`);

/* ---------- roofs, walking ---------- */
const solid = key => !key.startsWith("spike_");
const standOf = cell => cell.open ? cell.top : cell.floorY + Math.max(0, ...cell.props.filter(p => solid(p[1])).map(p => p[0]));
let thin = 0, cellsSeen = 0;
const walks = [];
for (const {f, tube} of all.filter(a => a.s === "penguin")) {
  const cells = new Map(), put = (iu, iv) => { const k = iu * 4096 + iv; if (!cells.has(k)) cells.set(k, penguin.lavaTubes.cellAt(f, iu, iv, bare(f, iu, iv).h)); return cells.get(k); };
  const [x0, z0, x1, z1] = tube.box;
  for (let iu = Math.floor(x0); iu <= Math.ceil(x1); iu++) for (let iv = Math.floor(z0); iv <= Math.ceil(z1); iv++) {
    const cell = put(iu, iv);
    if (!cell || !cell.carve || cell.open) continue;
    cellsSeen++;
    if (bare(f, iu, iv).h - cell.carve[1] < SHIELD_BLOCKS) thin++;
  }
  // walk: from the middle of the first ramp, over the floor, to the middle of the last ramp (4-neighbour steps of one block up or down, two blocks of air over the feet)
  const ok = (iu, iv) => { const c = put(iu, iv); return c && c.carve && (c.open || c.carve[1] - standOf(c) >= 2) ? c : null; };
  const firstOpen = (from, step) => { for (let d = from; ; d += step) { const p = at(tube, d); if (ok(Math.floor(p.x), Math.floor(p.z))) return p; } }; // the first carved cell from the middle of a ramp inward (the ramp tops end on natural ground, which is not carved)
  const start = firstOpen(-tube.ramps[0] / 2, 1), goal = firstOpen(tube.L + tube.ramps[1] / 2, -1), key = p => `${Math.floor(p.x)},${Math.floor(p.z)}`;
  const seen = new Set([key(start)]), queue = [[Math.floor(start.x), Math.floor(start.z)]];
  while (queue.length) {
    const [iu, iv] = queue.pop(), here = ok(iu, iv);
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${iu + du},${iv + dv}`, next = ok(iu + du, iv + dv);
      if (!seen.has(k) && next && here && Math.abs(standOf(next) - standOf(here)) <= 1) { seen.add(k); queue.push([iu + du, iv + dv]); }
    }
  }
  walks.push({reached: seen.has(key(goal)), face: f, key: tube.key, size: seen.size});
}
check("roofs are at least three blocks thick everywhere", thin === 0 && cellsSeen > 0, `${cellsSeen} roofed cells, ${thin} thin`);
const stuck = walks.filter(w => !w.reached);
check("every tube can be walked from one ramp to the other", stuck.length === 0, `${walks.length - stuck.length}/${walks.length}${stuck.length ? " stuck: " + stuck.map(w => `${w.face}:${w.key}`).join(" ") : ""}`);

/* ---------- real terrain columns ---------- */
{
  const {f, tube} = all.find(a => a.s === "penguin" && a.f === 2), chart = faceChart(f), extras = [chartToExtra(chart)];
  penguin.chart = chart;
  /** The generated column holding face cell (iu, iv): block reader, ground height. */
  const column = (iu, iv) => {
    const x = iu - N / 2, z = iv - N / 2, cx = Math.floor(x / CS), cz = Math.floor(z / CS), col = penguin.generateColumn(cx, cz, extras), lx = x - cx * CS, lz = z - cz * CS;
    return {blockAt: y => col.blocks[colIndex(lx, y, lz)], surf: col.surf[lz * CS + lx], h: bare(f, iu, iv).h};
  };
  const mid = at(tube, tube.L / 2), iu = Math.floor(mid.x), iv = Math.floor(mid.z), cell = penguin.lavaTubes.cellAt(f, iu, iv, bare(f, iu, iv).h), col = column(iu, iv);
  check("a tube cell exists in the middle of a tube", !!cell);
  check("floor is basalt or lunar ice", [ID.basalt, ID.lunar_ice].includes(col.blockAt(cell.floorY)));
  check("air from the floor up to the arch", Array.from({length: cell.carve[1] - cell.floorY}, (_, k) => col.blockAt(cell.floorY + 1 + k)).every(b => b === 0 || b === ID.moon_cache || blocks[b].key?.startsWith("crystal_") || blocks[b].key?.startsWith("spike_") || b === ID.basalt));
  check("a lined roof over the arch, rock up to the surface", col.blockAt(cell.carve[1] + 1) === ID.basalt && col.blockAt(col.h) !== 0 && col.h - cell.carve[1] >= SHIELD_BLOCKS);
  check("surf stays the ground height under a roof", col.surf === col.h, `${col.surf} vs ${col.h}`);
  const sky = tube.skylights[0], sp = at(tube, sky.s), sIu = Math.floor(sp.x - sp.uz * sky.o), sIv = Math.floor(sp.z + sp.ux * sky.o), skyCell = penguin.lavaTubes.cellAt(f, sIu, sIv, bare(f, sIu, sIv).h), skyCol = column(sIu, sIv);
  check("a skylight is open to the sky, with a heap of at most two blocks", skyCell.open && skyCol.blockAt(skyCell.carve[1]) === 0 && skyCell.top - skyCell.floorY <= 2 && skyCol.surf === skyCell.top, `top ${skyCell.top} floor ${skyCell.floorY} surf ${skyCol.surf}`);
  const ramp = at(tube, -tube.ramps[0] / 2), rIu = Math.floor(ramp.x), rIv = Math.floor(ramp.z), rCol = column(rIu, rIv), rCell = penguin.lavaTubes.cellAt(f, rIu, rIv, rCol.h);
  check("a collapsed end is an open trench below the ground", !!rCell && rCell.open && rCol.surf < rCol.h && rCol.blockAt(rCell.floorY + 1) === 0 && rCol.blockAt(rCol.h) === 0, `surf ${rCol.surf} ground ${rCol.h}`);
  const far = column(Math.floor(mid.x) + 500 > N - 1 ? Math.floor(mid.x) - 500 : Math.floor(mid.x) + 500, iv);
  check("ground far from any tube is whole to its surface", far.blockAt(far.h) !== 0 && far.surf === far.h);
  const plain = penguin.lavaTubes.cellAt(f, N / 2, N / 2, 46);
  check("the landing pad is untouched", plain === null);
}

/* ---------- cache, loot, finds ---------- */
check("the cache block is a container with its own loot table", blocks[ID.moon_cache].container === 27 && blocks[ID.moon_cache].loot === "lunar_cache");
const cacheLoot = lootFor("penguin", 10, 30, 10, "lunar_cache").filter(Boolean);
check("a cache holds several stacks", cacheLoot.length >= 3, `${cacheLoot.length} stacks: ${cacheLoot.map(s => items[s.id].key + "x" + s.n).join(" ")}`);
check("loot rows all name real items", ["moon_glass", "star_marble", "radiation_shield", "shield_visor", "lunar_ice", "moon_cheese"].every(k => ITEM[k] !== undefined && lootKeys().has(k)));

/* ---------- creatures under the ground ---------- */
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
{
  const GROUND = 44, FLOOR = 30, CEIL = 36; // a stone plain at 44 with a hall in it from FLOOR + 1 to CEIL
  const hall = {terrain: {cube: moon, gravityScale: moon.gravity, shadowAt: () => false, age: {}, lavaTubes: {}}, biome: faceBiome(0, 2), minY: -64, seed: "penguin",
    getBlock: (x, y, z) => (y <= GROUND && !(y > FLOOR && y <= CEIL) ? ID.stone : 0), getLight: (x, y) => ({sky: y > GROUND ? 15 : 0, block: 0}), topY: () => GROUND,
    column() { return {ready: true, biomes: new Uint8Array(256).fill(this.biome)}; }, raycast: () => null};
  const mobs = new Mobs(new THREE.Scene(), hall, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
  const ctx = player => ({player, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: true}); // noon: only the dark brings hostiles
  const inside = {x: 0, y: FLOOR + 1, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, outside = {...inside, y: GROUND + 1};
  for (let i = 0; i < 600; i++) mobs.randomSpawn(ctx(inside));
  const moonKinds = MOON_POOL.map(([k]) => k), found = [...mobs.list];
  check("inside a tube the Moon's creatures spawn on its floor, even at noon", found.length > 3 && found.every(m => moonKinds.includes(m.kind) && Math.abs(m.body.y - (FLOOR + 1)) < 2.5), `${found.length} creatures, y ${[...new Set(found.map(m => Math.round(m.body.y)))].join(",")}`);
  for (const m of [...mobs.list]) mobs.remove(m);
  for (let i = 0; i < 600; i++) mobs.randomSpawn(ctx(outside));
  check("outside, at noon in the sun, only the cheese robots and the friendly Glimmerling spawn (the dark creatures need the dark)", mobs.list.every(m => m.kind === "cheesebot" || m.kind === "glimmerling"), mobs.list.map(m => m.kind).join());
}

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nall lava tube checks passed");
