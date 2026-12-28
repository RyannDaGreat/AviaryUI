// Checks of the Crystal Garden (deep/biomes/crystal_garden.js, garden_geom.js, garden_house.js, garden_blocks.js) and its gardener (bestiary/underground/gardener.js, sounds_field.js).
//  - the blocks and the geometry: registered, pure, every key a plant or house uses is a real block, the lamp posts, the kinds of plots, the places a gardener can plant;
//  - the real generated world: path, loam, edging, plants and lamp posts in a garden, no white speckle blocks;
//  - the gardener in the real creature manager on a small garden world: it replants a missing plant (a bud first, then the whole plant), leaves tended places alone for a while,
//    runs when hit and never hurts anyone.
// Run: node tests/crystal294_garden.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {PLOT, KINDS, plotKind, groundAt, plantKey, slotsOf, seedKey, plotMiddle, isOrangery} from "../src/game/deep/biomes/garden_geom.js";
import {houseCells} from "../src/game/deep/biomes/garden_house.js";
import {GARDEN_BLOCKS} from "../src/game/deep/biomes/garden_blocks.js";
import {Mobs, KINDS as MOB_KINDS} from "../src/game/mobs.js";
import {GARDENER, jobAt, nearestJob} from "../src/game/bestiary/underground/gardener.js";
import {registerFieldSfx} from "../src/game/bestiary/underground/sounds_field.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const GARDEN = BIOMES.find(b => b.id === "crystal_garden"), seed = createTerrain("penguin").seed;

/* ---------- registration ---------- */
check("the garden has its record, no generic signature, its bed, an ambient and the gardener as a spawn", !!GARDEN && GARDEN.signature === undefined && GARDEN.bed === "garden_hush" && GARDEN.ambient > 1 && GARDEN.spawns.some(([k]) => k === "crystal_gardener"));
check("two garden blocks, with matt tiles of their own", GARDEN_BLOCKS.length === 2 && ID.garden_loam > 0 && ID.garden_path > 0);

/* ---------- geometry, pure ---------- */
const plots = []; for (let pz = 0; pz < 24; pz++) for (let px = 0; px < 24; px++) plots.push([px, pz]);
check("every kind of plot occurs among 576 plots, and an Orangery", KINDS.every(k => plots.some(([px, pz]) => plotKind(seed, px, pz) === k)) && plots.some(([px, pz]) => isOrangery(seed, px, pz)));
check("every plant and house block key is a real block", (() => {
  const keys = new Set();
  for (const [px, pz] of plots.slice(0, 120)) for (let z = pz * PLOT; z < pz * PLOT + PLOT; z++) for (let x = px * PLOT; x < px * PLOT + PLOT; x++) for (let h = 1; h <= 16; h++) { const k = plantKey(seed, x, z, h); if (k) keys.add(k); }
  for (const [px, pz] of plots) if (isOrangery(seed, px, pz)) for (const [, , , k] of houseCells(seed, px, pz)) keys.add(k);
  const missing = [...keys].filter(k => ID[k] === undefined);
  if (missing.length) console.log("missing", missing.join());
  return keys.size > 10 && missing.length === 0;
})());
check("paths: the paths round a plot are path ground, the edging is edge, a bed is loam (or a pond)", groundAt(seed, 0, 5) === "path" && groundAt(seed, 5, 1) === "path" && groundAt(seed, 3, 8) === "edge" && ["loam", "pondbed", "causeway", "floor"].includes(groundAt(seed, 10, 10)));
check("lamp posts: three of brick then a lantern at the corner of the paths", [1, 2, 3].every(h => plantKey(seed, 1, 1, h) === "stone_brick") && plantKey(seed, 1, 1, 4) === "lantern" && plantKey(seed, 1, 1, 5) === null);
{
  const rows = plots.find(([px, pz]) => plotKind(seed, px, pz) === "rows"), slots = slotsOf(seed, ...rows);
  check("a rows bed has 25 flowers, every one starts with a bud of its hue", slots.length === 25 && slots.every(s => s.keys[0].startsWith("xtal_") && seedKey(s.keys) === s.keys[0].replace(/_[a-zA-Z]+$/, "_bud")), `${slots.length}`);
  check("rows grow in height from one to three: the first row 1, the third row 3", slots.filter(s => s.keys.length === 1).length === 10 && slots.filter(s => s.keys.length === 3).length === 5, JSON.stringify([1, 2, 3].map(n => slots.filter(s => s.keys.length === n).length)));
}

/* ---------- the real generated world ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, GARDEN);
check("a Places spot for the garden exists, on a path", !!spot && groundAt(seed, Math.floor(spot.x), Math.floor(spot.z)) === "path");
if (spot) {
  const R = 40, seen = {};
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) for (let y = -2; y <= 22; y++) {
    const id = world.getBlock(Math.floor(spot.x) + x, Math.floor(spot.y) + y, Math.floor(spot.z) + z);
    if (id) seen[blocks[id].key] = (seen[blocks[id].key] ?? 0) + 1;
  }
  check("the garden's world holds paths, loam, brick edging and crystal plants", seen.garden_path > 100 && seen.garden_loam > 100 && seen.stone_brick > 100 && Object.keys(seen).filter(k => k.startsWith("xtal_")).length > 3, JSON.stringify({path: seen.garden_path, loam: seen.garden_loam, brick: seen.stone_brick}));
  check("a lantern stands on a post at a path corner near the spot", (seen.lantern ?? 0) >= 1);
}

/* ---------- the gardener: the kind and its sounds ---------- */
const kind = MOB_KINDS.crystal_gardener;
check("the kind is registered, peaceful, 0.7 x 1.4, with a valid Buddy record and a profile", !!kind && !kind.hostile && kind.size.join() === "0.7,1.4" && isDeclared("creature:crystal_gardener"));
{ let ok = true; try { validBuddy(kind.buddy, "crystal_gardener"); } catch (e) { ok = false; console.log(e.message); } check("the Buddy record is valid", ok); }
check("every drop is an item that exists", kind.drops.every(([item]) => ITEM[item] !== undefined));
{
  const ids = new Map(), voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, () => {}]));
  registerFieldSfx((name, run) => ids.set(name, run), voices);
  let threw = false; try { for (const run of ids.values()) run({}); } catch (e) { threw = true; console.log(e.message); }
  check("gardener sounds exist and build their voices", ["ug_gardener_hum", "ug_gardener_dig", "ug_gardener_plant"].every(n => ids.has(n)) && !threw);
  check("the kind's sounds exist", [kind.snd.idle].every(s => !s.startsWith("ug_") || ids.has(s)));
}

/* ---------- the job logic, pure ---------- */
check("an empty place gets a bud; a bud where a taller plant belongs gets the whole plant; a tended place needs nothing", (() => {
  const place = {x: 5, z: 6, keys: ["xtal_teal_shaftM", "xtal_teal_tipM"]};
  const empty = jobAt(() => 0, 0, place), bud = jobAt((x, y) => y === 0 ? ID.xtal_teal_bud : 0, 0, place), done = jobAt((x, y) => y <= 1 ? 1 : 0, 0, place);
  return empty.keys.join() === "xtal_teal_bud" && bud.keys.join() === place.keys.join() && done === null;
})());

/* ---------- the gardener in the real creature manager ---------- */
const DT = 0.05, NIGHT = 0.75, PLAYER = {w: 0.6, h: 1.8};
let rng = 4242;
Math.random = () => { rng = (rng * 1664525 + 1013904223) % 4294967296; return rng / 4294967296; };
/** Command. A test world: stone under y = 0 and air over it, with the blocks the gardener sets kept in a map. */
class GardenWorld {
  constructor() { this.minY = -64; this.terrain = {seed}; this.set = new Map(); }
  getBlock(x, y, z) { return this.set.get(`${x},${y},${z}`) ?? (y < 0 ? ID.garden_loam : 0); }
  setBlock(x, y, z, id) { this.set.set(`${x},${y},${z}`, id); }
  getLight() { return {sky: 0, block: 0}; }
  topY() { return -1; }
  raycast() { return null; }
}
const rowsPlot = plots.find(([px, pz]) => plotKind(seed, px, pz) === "rows"), [rpx, rpz] = rowsPlot, places = slotsOf(seed, rpx, rpz);
const NEIGHBOURS = 2; // plots round the rows bed that are planted too, so the gardener has nothing else to tend
const fullWorld = () => { // every plant of the plots round the rows bed standing
  const w = new GardenWorld();
  for (let pz = rpz - NEIGHBOURS; pz <= rpz + NEIGHBOURS; pz++) for (let px = rpx - NEIGHBOURS; px <= rpx + NEIGHBOURS; px++) for (const p of slotsOf(seed, px, pz)) p.keys.forEach((k, i) => w.setBlock(p.x, i, p.z, ID[k]));
  return w;
};
function arena(world) {
  const log = {hits: [], sounds: []};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: name => log.sounds.push({name, t: mobs.time}), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: (...a) => log.hits.push(a)});
  return {mobs, log};
}
const ctxOf = player => ({player, timeOfDay: NIGHT, day: 0, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, ctx, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += DT) { mobs.update(DT, ctx); each(t); } };
{
  const world = fullWorld(), gone = places.find(p => p.keys.length === 3), {mobs, log} = arena(world), [mx, mz] = plotMiddle(rpx, rpz);
  for (let i = 0; i < gone.keys.length; i++) world.setBlock(gone.x, i, gone.z, 0);
  const player = {x: mx + 40, y: 0, z: mz + 40, ...PLAYER, yaw: 0, dead: false}, m = mobs.spawn("crystal_gardener", mx - 2 + 0.5, 0, mz - 2 + 0.5);
  let budAt = null, grownAt = null, kneelSeen = false;
  run(mobs, ctxOf(player), 90, t => {
    if (m.state === "kneel") kneelSeen = true;
    if (budAt === null && world.getBlock(gone.x, 0, gone.z) === ID[seedKey(gone.keys)]) budAt = t;
    if (grownAt === null && gone.keys.every((k, i) => world.getBlock(gone.x, i, gone.z) === ID[k])) grownAt = t;
  });
  check("the gardener replants a plant that is gone: a bud first", budAt !== null && kneelSeen, budAt === null ? "never planted" : `bud at ${budAt.toFixed(1)} s`);
  check("then the whole plant on a later visit, after the rest", grownAt !== null && grownAt > budAt, grownAt === null ? "never grown" : `grown at ${grownAt.toFixed(1)} s`);
  check("it makes its sounds and never hurts anyone", log.sounds.some(s => s.name === "ug_gardener_plant") && log.sounds.some(s => s.name === "ug_gardener_dig") && log.hits.length === 0);
  check("a tended garden stays as it is: every place holds what it should", places.every(p => p.keys.every((k, i) => world.getBlock(p.x, i, p.z) === ID[k])));
}
{ // a hit: it runs from you
  const world = fullWorld(), {mobs} = arena(world), [mx, mz] = plotMiddle(rpx, rpz), player = {x: mx, y: 0, z: mz + 3, ...PLAYER, yaw: 0, dead: false};
  const m = mobs.spawn("crystal_gardener", mx + 0.5, 0, mz + 0.5);
  run(mobs, ctxOf(player), 2);
  const before = Math.hypot(m.body.x - player.x, m.body.z - player.z);
  m.provoked = 5;
  let top = 0; run(mobs, ctxOf(player), 2, () => { top = Math.max(top, m.speedNow); });
  const after = Math.hypot(m.body.x - player.x, m.body.z - player.z);
  check("hit, it runs away from you", m.state === "flee" || top > GARDENER.run * 0.5, `${before.toFixed(1)} -> ${after.toFixed(1)} blocks, top speed ${top.toFixed(2)}`);
  check("it ran farther away", after > before + 1);
}
{ // nearestJob: leaves the nearest place that is resting alone
  const world = fullWorld(), p = places[0];
  world.setBlock(p.x, 0, p.z, 0);
  const args = {getBlock: (x, y, z) => world.getBlock(x, y, z), seed, baseY: 0, x: p.x + 0.5, z: p.z + 0.5, resting: new Map(), now: 0};
  const job = nearestJob(args), rested = nearestJob({...args, resting: new Map([[`${p.x},${p.z}`, 100]])});
  check("nearestJob finds the empty place, and leaves it alone while it rests", job?.x === p.x && job?.z === p.z && rested === null);
}

console.log(failed ? `${failed} check(s) FAILED` : "all Crystal Garden checks passed");
process.exit(failed ? 1 : 0);
