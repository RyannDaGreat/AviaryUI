// Footing and hops (owner msg 282): wild land animals stand on natural ground only (never a roof, a tree top, a vine, the beanstalk or its cloud realm),
// a wild animal left on a built floor goes away, and every hopper faces the way it hops.
//   1. the pure rules (footing.js);
//   2. a census over generated worlds: where do the spawn functions (animals.js spawnSpot, bestiary/spawner.js groundAt) put land animals? Counted per
//      floor kind and per biome, over villages, country, wild land, desert, snow and the Land of Giants (the beanstalk top and cloud realm);
//   3. a stranded wild animal on a built floor is taken away, one on grass stays, a climber stays;
//   4. hop heading: in the air the body faces the velocity (rabbit, frog, puddlehop, puffcap, shardhopper).
// Usage: node apps/voxel/tests/footing.mjs [--quiet]   (exit code 1 when a check fails)
// Slow, not broken: about 120 s of CPU (100 s wall on a loaded machine). 80 percent of it is the terrain generator (simplex noise 28 percent, regions.js 23 percent, terrain.js profile 15 percent)
// answering the census's 11000 cells x 7 spawn probes in 19 areas over 3 seeds, so give it a timeout of 300 s or more.
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {blocks, ID} from "../src/game/blocks.js";
import {BIOMES} from "../src/game/biomes.js";
import {spawnSpot, ANIMAL_KINDS} from "../src/game/animals.js";
import {groundAt} from "../src/game/bestiary/spawner.js";
import {isNaturalBlockId, isNaturalFloor, isSeeThroughId, perches} from "../src/game/footing.js";
import {ISLAND} from "../src/game/giants/realm.js";
import {angleDiff} from "../src/game/enemies/kit.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {CohWorld} from "./coherence/world.mjs";
import {anchorsOf} from "./coherence/run.mjs";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Census size: cells sampled per area, and half width (blocks) of an area round its anchor. */
const CELLS = 600, HALF = 96;
/** Seeds of the census. */
const SEEDS = [UNIVERSE_SEED, "coh-a", "coh-b"];
/** Land kinds of animals.js that the census puts down (fliers and water kinds have their own spawn rules). */
const LAND_KINDS = Object.entries(ANIMAL_KINDS).filter(([, d]) => !d.fly && !d.water).map(([k]) => k);

/* ---------- 1. pure rules ---------- */
check("natural floor: grass, dirt, sand, stone, snow yes", [ID.grass, ID.dirt, ID.sand, ID.stone, ID.snow, ID.gravel, ID.mud].every(isNaturalBlockId));
check("natural floor: planks, shingles, brick, cloud, bean leaf, slabs, stairs, leaves, water, air no", [ID.oak_planks, ID.shingle_red, ID.stone_brick, ID.cloud_block, ID.bean_leaf, ID.bean_stem, ID.stone_slab, ID.stone_stair_n, ID.oak_leaves, ID.water_8, 0, -1].every(id => !isNaturalBlockId(id)));
check("see-through: air, plants, leaves, trunks; not a plank or an unloaded cell", isSeeThroughId(0) && isSeeThroughId(ID.tallgrass) && isSeeThroughId(ID.oak_leaves) && isSeeThroughId(ID.oak_log) && !isSeeThroughId(ID.oak_planks) && !isSeeThroughId(-1));
check("perches: cats, goats and fliers", perches("cat", {}) && perches("goat", {}) && perches("finch", {fly: true}) && !perches("sheep", {}) && !perches("rabbit", {}));

/* ---------- 2. census ---------- */
/**
 * Query. What a creature put at (x, y, z) stands on after it falls: the first solid or liquid block below its feet, named by what it is.
 * @returns {{kind: string, key: string}} kind: ground | water | tree | giants (beanstalk, cloud) | built (any other block, a snow layer on a roof)
 */
function floorOf(world, x, y, z) {
  let fy = Math.floor(y) - 1;
  while (fy > world.minY && (world.getBlock(x, fy, z) === 0 || (world.getBlock(x, fy, z) > 0 && !blocks[world.getBlock(x, fy, z)].solid && !blocks[world.getBlock(x, fy, z)].liquid))) fy--;
  const id = world.getBlock(x, fy, z), d = blocks[id];
  if (d.liquid) return {kind: "water", key: d.key};
  if (/^(bean_|cloud_block)/.test(d.key)) return {kind: "giants", key: d.key};
  if (d.leaf || /_log$/.test(d.key)) return {kind: "tree", key: d.key};
  return {kind: isNaturalFloor(world, x, fy, z) ? "ground" : "built", key: d.key};
}

/** Command. Counts where the spawn functions put land animals over `cells` random cells of a rectangle. Returns {biome: {total, bad, kinds: {kind: n}}, keys: {key: n}}. */
function census(world, rect, cells, rng, keep = () => true) {
  const out = {byBiome: {}, keys: {}, tried: 0, placed: 0, bad: 0, plainRejected: 0, plain: 0};
  for (let i = 0; i < cells; i++) {
    const x = rect[0] + Math.floor(rng() * (rect[2] - rect[0] + 1)), z = rect[1] + Math.floor(rng() * (rect[3] - rect[1] + 1));
    if (!keep(x, z)) continue;
    const biome = BIOMES[world.terrain.biomeAt(x, z)]?.key ?? "?", row = out.byBiome[biome] ??= {tried: 0, placed: 0, bad: 0};
    const spots = [];
    for (const kind of LAND_KINDS) { const s = spawnSpot(world, kind, x, z); if (s) spots.push(s); }
    const g = groundAt(world, x, z); // the bestiary's spawner
    if (g?.ground === "land") spots.push([x + 0.5, g.y, z + 0.5]);
    out.tried += LAND_KINDS.length + 1; row.tried += LAND_KINDS.length + 1;
    for (const s of spots) {
      const f = floorOf(world, x, s[1], z);
      out.placed++; row.placed++;
      if (f.kind !== "ground" && f.kind !== "water") { out.bad++; row.bad++; out.keys[`${f.kind}:${f.key}`] = (out.keys[`${f.kind}:${f.key}`] ?? 0) + 1; }
    }
    // a plain natural column (the highest block is natural floor under open air) must keep taking animals
    const top = world.topY(x, z), tid = world.getBlock(x, top, z);
    if (isNaturalFloor(world, x, top, z) && world.getBlock(x, top + 1, z) === 0 && world.getBlock(x, top + 2, z) === 0) { out.plain++; if (!spawnSpot(world, "sheep", x, z)) out.plainRejected++; }
  }
  return out;
}

/** Pure function. A seeded random generator (mulberry32). @example mulberry(1)() < 1 // true */
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const total = {tried: 0, placed: 0, bad: 0, plain: 0, plainRejected: 0}, keys = {}, byBiome = {}, areas = [];
const merge = (c, label) => {
  for (const k of Object.keys(total)) total[k] += c[k];
  for (const [k, n] of Object.entries(c.keys)) keys[k] = (keys[k] ?? 0) + n;
  for (const [b, r] of Object.entries(c.byBiome)) { const t = byBiome[b] ??= {tried: 0, placed: 0, bad: 0}; t.tried += r.tried; t.placed += r.placed; t.bad += r.bad; }
  areas.push(`${label}: placed ${c.placed}, bad ${c.bad}`);
};
for (const seed of SEEDS) {
  const world = new CohWorld(seed), rng = mulberry(seed.length * 7919 + 17);
  for (const a of anchorsOf(seed)) merge(census(world, [a.x - HALF, a.z - HALF, a.x + HALF - 1, a.z + HALF - 1], CELLS, rng), `${seed} ${a.label}@${a.x},${a.z}`);
  if (seed === UNIVERSE_SEED) { // the Land of Giants: the foot of the beanstalk, and the cloud realm 260 blocks over it
    const stalk = world.terrain.vast.nearest("beanstalk", 0, 0);
    merge(census(world, [stalk.x - HALF, stalk.z - HALF, stalk.x + HALF - 1, stalk.z + HALF - 1], CELLS, rng), `${seed} giants@${stalk.x},${stalk.z}`);
    const cloud = census(world, [stalk.x - ISLAND.radius, stalk.z - ISLAND.radius, stalk.x + ISLAND.radius, stalk.z + ISLAND.radius], CELLS, rng, (x, z) => Math.hypot(x - stalk.x, z - stalk.z) < ISLAND.radius - 2); // only cells over the cloud island
    merge(cloud, `${seed} cloud realm`);
    let high = 0, tries = 0; // a spot up in the realm (the stalk's own ground-level yard far below is fine)
    for (let x = stalk.x - ISLAND.radius; x <= stalk.x + ISLAND.radius; x++) for (let z = stalk.z - ISLAND.radius; z <= stalk.z + ISLAND.radius; z++) {
      if (Math.hypot(x - stalk.x, z - stalk.z) >= ISLAND.radius - 2) continue;
      for (const kind of LAND_KINDS) { tries++; const s = spawnSpot(world, kind, x, z); if (s && s[1] > stalk.realmY - ISLAND.depth - 2) high++; }
      const g = groundAt(world, x, z); tries++; if (g?.ground === "land" && g.y > stalk.realmY - ISLAND.depth - 2) high++;
    }
    check(`the cloud realm takes no wild land animal (${tries} tries over every island column)`, high === 0, `${high} placed`);
  }
}
console.log(areas.join("\n"));
console.log("per biome (placed / bad):", Object.entries(byBiome).map(([b, r]) => `${b} ${r.placed}/${r.bad}`).join(", "));
console.log("bad floors:", Object.entries(keys).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} ${n}`).join(", ") || "none");
check(`census: no land animal put on a roof, tree, vine, cloud or built floor (${total.placed} placed over ${total.tried} tries)`, total.bad === 0, `${total.bad} bad (${(100 * total.bad / Math.max(1, total.placed)).toFixed(2)} %)`);
check("census: plain open ground keeps taking animals", total.plain > 0 && total.plainRejected === 0, `${total.plainRejected} of ${total.plain} refused`);

/* ---------- 3. stranded animals ---------- */
/** A block world: stone below y = 0, `planks` boxes of oak planks (a roof), air above. */
class FloorWorld {
  constructor(planks = []) { Object.assign(this, {planks, minY: -64, seed: "penguin", terrain: null}); }
  getBlock(x, y, z) { if (y < 0) return ID.stone; return this.planks.some(b => x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) ? ID.oak_planks : 0; }
  topY(x, z) { for (let y = 20; y >= 0; y--) if (this.getBlock(x, y, z)) return y; return -1; }
  getLight() { return {sky: 15, block: 0}; }
  column() { return {ready: true}; }
  raycast() { return null; }
}
const arena = world => new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, drops: {list: []}});
const NOON = 0.25, STEP = 0.05, NEAR_PLAYER = {x: 3, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, FAR_PLAYER = {...NEAR_PLAYER, x: 50};
const ctxOf = player => ({player, timeOfDay: NOON, day: 1, lamp: 0, heldKey: null, spawning: false});
/** Command. Runs `seconds` of game time. */
const run = (mobs, ctx, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { mobs.update(STEP, ctx); each(t); } };
{
  const roof = [-6, 3, -6, 6, 3, 6]; // a 13 x 13 plank roof at y = 3 with room to stand on it
  const mobs = arena(new FloorWorld([roof]));
  const onRoof = mobs.spawn("sheep", 0.5, 4, 0.5, {wild: true}), onGrass = mobs.spawn("sheep", 20.5, 0, 20.5, {wild: true}), cat = mobs.spawn("cat", 1.5, 4, 1.5, {wild: true}), friend = mobs.spawn("dog", 2.5, 4, 2.5, {wild: true});
  friend.friend = true;
  run(mobs, ctxOf(FAR_PLAYER), 20);
  check("a wild sheep left on a plank roof is taken away", !mobs.list.includes(onRoof));
  check("a wild sheep on the ground stays", mobs.list.includes(onGrass));
  check("a climber (cat) stays on the roof", mobs.list.includes(cat));
  check("a friend dog stays", mobs.list.includes(friend));
  const near = arena(new FloorWorld([roof])), watched = near.spawn("sheep", 0.5, 4, 0.5, {wild: true});
  run(near, ctxOf(NEAR_PLAYER), 20);
  check("one in the player's sight is not made to vanish in front of them", near.list.includes(watched));
}

/* ---------- 4. hops face the way they go ---------- */
/** Kinds that leap from the ground and the AI each runs under: [kind, seconds to sample]. */
const HOPPERS = [["rabbit", 40], ["frog", 60], ["puddlehop", 40], ["puffcap", 40], ["shardhopper", 60]];
/** Hop heading test: the body yaw may differ from the velocity heading by at most this (radians) while a hopper is in the air and moving. */
const HOP_FACING_TOLERANCE = 0.35, MIN_AIR_SPEED = 0.5;
/** Samples this close (blocks) to the player are skipped: a hopper that lands against the player is pushed aside by contact.js, which is not a hop. */
const PLAYER_CONTACT = 3, HOP_PLAYER_X = 14;
for (const [kind, seconds] of HOPPERS) {
  if (!KINDS[kind]) { check(`hop: ${kind} exists`, false); continue; }
  const mobs = arena(new FloorWorld()), m = mobs.spawn(kind, 0.5, 0, 0.5, {home: [0.5, 0.5]});
  let samples = 0, off = 0, worst = 0;
  run(mobs, ctxOf({...FAR_PLAYER, x: HOP_PLAYER_X}), seconds, () => {
    const b = m.body, speed = Math.hypot(b.vx, b.vz);
    if (b.onGround || speed < MIN_AIR_SPEED || Math.hypot(b.x - HOP_PLAYER_X, b.z) < PLAYER_CONTACT) return;
    const gap = Math.abs(angleDiff(Math.atan2(-b.vx, -b.vz), m.yaw));
    samples++; worst = Math.max(worst, gap);
    if (gap > HOP_FACING_TOLERANCE) off++;
  });
  check(`hop: a ${kind} faces its hop (${samples} airborne samples)`, samples > 0 && off === 0, `${off} off by more than ${HOP_FACING_TOLERANCE} rad, worst ${worst.toFixed(2)}`);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
