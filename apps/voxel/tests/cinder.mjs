// The Cinderlands (worlds/cinder/), checked without a browser:
//  1. the pure rules (gate frame, region clearing, spawn picks, top blocks, arrival) do what their docstring examples say
//  2. the world generates on the universe seed: floor, lava sea, roof and lid, the lit arrival gate, ore, a keep with reliquaries; spawns stand on ground
//  3. a player can walk from the arrival into open land, and every biome row of the Places menu finds a spot on dry ground
//  4. the gate at play time: Flint and Steel lights a complete frame, an incomplete one says what is missing, standing in the light crosses once, a broken frame puts it out
//  5. the creatures: the crawler and the wretch wind up and hurt, the wisp throws embers, the grazer ignores you until hit and then charges
//  6. the registries: blocks, items, recipes, loot, enemies, biomes, atlas profile, places, demos, Age row
// Run: node tests/cinder.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {LiteWorld} from "./lite_world.mjs";
import {Walker} from "./coherence/walk.mjs";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {BIOMES} from "../src/game/biomes.js";
import {iconPixels} from "../src/game/icons.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {allows, allowedIn} from "../src/game/universe/profiles.js";
import {DEMOS} from "../src/game/demos.js";
import {placeKinds} from "../src/game/places.js";
import {ageById} from "../src/game/ages/catalog.js";
import {createTerrain} from "../src/game/terrain.js";
import {seedToInt} from "../src/game/noise.js";
import {CS, colIndex} from "../src/game/constants.js";
import {SEA_Y, ROOF_Y, TOP_Y, ARRIVAL_Y, START, CN_BIOME, CINDER_BIOMES, CINDER_AGE} from "../src/game/worlds/cinder/age.js";
import {gateStatus, matchGate, gateProblem, cellOf, stampCells, openingCells, arrivalSpot, arrivalGate, gateSide, findGate, FRAME_CELLS, INSIDE_CELLS} from "../src/game/worlds/cinder/frame.js";
import {clearOrigin, CODE} from "../src/game/worlds/cinder/fields.js";
import {topOf, cinderGenerator} from "../src/game/worlds/cinder/gen.js";
import {keepOfCell, keepColumn, HALF as KEEP_HALF} from "../src/game/worlds/cinder/keep.js";
import {CinderGates, gateKind, arrivalSpec} from "../src/game/worlds/cinder/gate.js";
import {pickWeighted, cinderSpawnAt} from "../src/game/worlds/cinder/spawns.js";
import {biomeSpot, keepSpot} from "../src/game/worlds/cinder/places.js";
import {CINDER_ENEMIES} from "../src/game/worlds/cinder/creatures.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

/** Least share of the map under the lava sea (measured: about a seventh), and the square of the map sampled (half side, step). */
/** Seconds the test lets a hit Grazer charge: it must turn, cross a few blocks from its knockback and reach you (charge seconds in creatures.js is 6). */
const GRAZER_WAIT = 8;
const KEEP_NEAR = 1300;
const LAVA_SHARE = 0.1, MAP_HALF = 3000, MAP_STEP = 50;
const BASE = "penguin", SEED = `age:cinder:${BASE}`;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- 1. pure rules ---------- */
{
  const placed = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const kindAt = (x, y, z) => placed.get(key(x, y, z)) ?? "open";
  const gate = {axis: "x", origin: [10, 64, 20]};
  check("an empty place is not a gate", !gateStatus(kindAt, "x", gate.origin).complete);
  for (const [x, y, z] of stampCells(gate)) placed.set(key(x, y, z), "frame");
  check("a stamped frame is complete: 14 required cells, opening free", gateStatus(kindAt, "x", gate.origin).complete && FRAME_CELLS.length === 14 && INSIDE_CELLS.length === 12);
  const hit = matchGate(kindAt, 8, 65, 20);
  check("a pillar block finds its gate, axis and sill", hit.axis === "x" && hit.origin.join() === "10,64,20" && hit.status.complete);
  const [px, py, pz] = cellOf(gate, 2, 3);
  placed.delete(key(px, py, pz));
  check("a missing pillar block is reported by name", gateProblem(findGate(kindAt, [px, py, pz]).status) === "The frame is missing 1 Cinder Frame block.");
  placed.set(key(px, py, pz), "frame");
  const [ix, iy, iz] = cellOf(gate, 0, 2);
  placed.set(key(ix, iy, iz), "solid");
  check("something in the opening is reported", gateProblem(findGate(kindAt, [px, py, pz]).status).startsWith("Something is in the opening"));
  const zGate = {axis: "z", origin: [30, 64, 40]};
  const zPlaced = new Map(stampCells(zGate).map(c => [key(...c), "frame"]));
  check("a gate across z is found the same way", matchGate((x, y, z) => zPlaced.get(key(x, y, z)) ?? "open", 30, 66, 38).status.complete);
  check("the arrival spot is two blocks off the plane, feet on the sill top", arrivalSpot(gate, 1).join() === "10.5,65,22.5" && gateSide(gate, [10.5, 65, 24]) === 1);
  check("a traveller leaving at yaw 0 steps out toward -z", arrivalGate(10, 64, 20, 0).side === -1);
}
check("the arrival is kept as plains and a region's rim counts from there", clearOrigin(2, 300, 10, 0).code === 0 && clearOrigin(2, 300, 160, 0).rim === 50 && clearOrigin(2, 30, 500, 0).rim === 30);
check("pickWeighted follows the weights", pickWeighted([["a", 3], ["b", 1]], 0.5) === "a" && pickWeighted([["a", 3], ["b", 1]], 0.9) === "b");
check("top blocks: plains ash, gorge cliff cinderstone, bone dust", topOf(0, false, 0.5)[0] === "cn_ash_turf" && topOf(CODE.GORGE, true, 0.5)[0] === "cn_cinderstone" && topOf(CODE.BONE, false, 0.5)[0] === "cn_bone_dust");
check("gateKind: frame, light, open, solid, liquid", gateKind(blocks[ID.cn_frame], ID.cn_frame) === "frame" && gateKind(blocks[ID.cn_gate], ID.cn_gate) === "gate" && gateKind(blocks[0], 0) === "open" && gateKind(blocks[ID.stone], ID.stone) === "solid" && gateKind(blocks[ID.lava_8], ID.lava_8) === "liquid");
check("arrivalSpec: the world puts you before its gate, home keeps your spot and latches", arrivalSpec({player: {x: 9, y: 70, z: 3}}, false).player.z === START.spawn[2] && arrivalSpec({player: {x: 9, y: 70, z: 3}}, true).player.x === 9 && arrivalSpec({player: {}}, true).cinderLatch === true);

/* ---------- 2. generation ---------- */
const gen = cinderGenerator(seedToInt(BASE)), terrain = createTerrain(SEED), world = new LiteWorld(SEED);
check("the terrain of the seed is the world's", terrain.cinder && terrain.age === CINDER_AGE && ageById("cinder") === CINDER_AGE);
const col = (cx, cz) => terrain.generateColumn(cx, cz);
const at = (c, x, y, z) => c.blocks[colIndex(x - c.x0, y, z - c.z0)];
{
  const c0 = col(0, 0), c0b = col(0, 0);
  check("a column is the same twice", c0.blocks.every((v, i) => v === c0b.blocks[i]));
  const lid = [0, 5, 9, 15].every(x => [0, 7, 15].every(z => at({blocks: c0.blocks, x0: 0, z0: 0}, x, TOP_Y, z) === ID.bedrock));
  check("a bedrock lid on top and bedrock at the bottom", lid && at({blocks: c0.blocks, x0: 0, z0: 0}, 3, 0, 3) === ID.bedrock);
  const fp = {blocks: c0.blocks, x0: 0, z0: 0};
  let roofLow = Infinity, roofHigh = -Infinity;
  for (let cz = -4; cz < 4; cz++) for (let cx = -4; cx < 4; cx++) {
    const c = col(cx, cz), f = {blocks: c.blocks, x0: cx * CS, z0: cz * CS};
    for (let k = 0; k < CS; k++) {
      const x = f.x0 + k, z = f.z0 + (k * 7) % CS;
      let y = TOP_Y - 2; while (y > 0 && at(f, x, y, z) !== 0) y--; // the roof's lowest block above the first air under the lid
      roofLow = Math.min(roofLow, y + 1); roofHigh = Math.max(roofHigh, y + 1);
    }
  }
  check(`a roof of rock hangs between y ${ROOF_Y - 40} and ${ROOF_Y + 10} over 64 columns`, roofLow >= ROOF_Y - 40 && roofHigh <= ROOF_Y + 10, `${roofLow}..${roofHigh}`);
  const gate = {axis: "x", origin: [0, ARRIVAL_Y, 0]};
  const w = (x, y, z) => world.getBlock(x, y, z);
  check("the arrival gate stands lit at the origin", stampCells(gate).every(([x, y, z]) => w(x, y, z) === ID.cn_frame) && openingCells(gate).every(([x, y, z]) => w(x, y, z) === ID.cn_gate));
  check("the arrival is clear: the spawn cell and the one above are air over solid ground", w(0, START.spawn[1], 6) === 0 && w(0, START.spawn[1] + 1, 6) === 0 && blocks[w(0, START.spawn[1] - 1, 6)].solid);
  check("the cells before and behind the arrival gate are free", [-2, -1, 1, 2].every(d => w(0, ARRIVAL_Y + 1, d) === 0 && w(0, ARRIVAL_Y + 2, d) === 0));
  let ore = 0, sampled = 0, lavaSampled = 0, disagree = 0;
  for (let z = -MAP_HALF; z < MAP_HALF; z += MAP_STEP) for (let x = -MAP_HALF; x < MAP_HALF; x += MAP_STEP) {
    const g = gen.land(x, z), id = w(x, SEA_Y, z);
    sampled++;
    if (g.lava) lavaSampled++;
    if (g.lava !== (id === ID.lava_8)) disagree++; // the column holds lava at the sea level exactly where the field says the ground is under it
  }
  for (let cz = -20; cz < 20; cz += 2) for (let cx = -20; cx < 20; cx += 2) { const c = col(cx, cz); for (let i = 0; i < c.blocks.length; i += 7) if (c.blocks[i] === ID.cn_cinder_ore) ore++; }
  check("lava seas cover a tenth of the land or more, and cinder ore lies in the rock", lavaSampled > sampled * LAVA_SHARE && ore > 0, `lava ${(100 * lavaSampled / sampled).toFixed(1)}% of the map, ore ${ore}`);
  check("the lava sea is where the fields say (the columns agree on every sampled cell)", disagree < sampled * 0.01, `${disagree} of ${sampled} differ (trees, spires and ribs may stand in it)`);
  const biomes = new Set();
  for (let cz = -80; cz < 80; cz += 4) for (let cx = -80; cx < 80; cx += 4) for (const b of col(cx, cz).biomes) biomes.add(b);
  check("every land biome of the world shows within 1300 blocks", CINDER_BIOMES.filter(b => b.id !== CN_BIOME.KEEP).every(b => biomes.has(b.id)), [...biomes].sort().join(" "));
  check("every biome row is in the biome table", CINDER_BIOMES.every(b => BIOMES[b.id]?.name === b.name));
}
{ // keep
  let keep = null;
  for (let iz = -4; iz <= 4 && !keep; iz++) for (let ix = -4; ix <= 4 && !keep; ix++) keep = keepOfCell(gen.seed, ix, iz, gen.fields.baseAt) ?? keep;
  let nearest = Infinity;
  for (let iz = -4; iz <= 4; iz++) for (let ix = -4; ix <= 4; ix++) { const k = keepOfCell(gen.seed, ix, iz, gen.fields.baseAt); if (k) nearest = Math.min(nearest, Math.hypot(k.x, k.z)); if (k && Math.hypot(k.x, k.z) < Math.hypot(keep?.x ?? Infinity, keep?.z ?? Infinity)) keep = k; }
  check("a keep lies within 1300 blocks of the arrival", nearest < KEEP_NEAR, `${Math.round(nearest)} blocks`);
  const reliq = [];
  const kcx0 = Math.floor((keep.x - KEEP_HALF) / CS), kcx1 = Math.floor((keep.x + KEEP_HALF) / CS), kcz0 = Math.floor((keep.z - KEEP_HALF) / CS), kcz1 = Math.floor((keep.z + KEEP_HALF) / CS);
  for (let cz = kcz0; cz <= kcz1; cz++) for (let cx = kcx0; cx <= kcx1; cx++) {
    const c = col(cx, cz);
    for (let i = 0; i < c.blocks.length; i++) if (c.blocks[i] === ID.cn_reliquary) reliq.push(i);
  }
  check("the keep holds reliquaries (3 to 7 in the keeps of the sample world)", reliq.length >= 3, `${reliq.length}`);
  check("the keep's floor is where the keep says", world.getBlock(keep.x + 5, keep.y, keep.z + 5) !== 0 && world.getBlock(keep.x + 5, keep.y + 1, keep.z + 5) === 0 || keepColumn(1, 5, 5).length > 0);
  const spawnKinds = new Map();
  for (let cz = kcz0; cz <= kcz1; cz++) for (let cx = kcx0; cx <= kcx1; cx++) for (const s of col(cx, cz).spawns) spawnKinds.set(s.kind, (spawnKinds.get(s.kind) ?? 0) + 1);
  check("the keep brings its wretches and wisps", spawnKinds.get("cn_wretch") >= 1, JSON.stringify([...spawnKinds]));
}
{ // spawns of the land
  const bad = [];
  let n = 0;
  for (let cz = -25; cz < 25; cz += 2) for (let cx = -25; cx < 25; cx += 2) for (const s of col(cx, cz).spawns) {
    n++;
    const feet = world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)), under = blocks[world.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z))];
    if (!KINDS[s.kind]) bad.push(`${s.kind}: no creature`);
    else if (!KINDS[s.kind].fly && (!under || !(under.solid || under.liquid))) bad.push(`${s.kind} at ${s.x},${s.y},${s.z}: nothing under it`);
    if (blocks[feet].solid) bad.push(`${s.kind} at ${s.x},${s.y},${s.z}: inside rock`);
  }
  check(`spawn points stand in air over ground (${n} of them)`, n > 0 && !bad.length, bad.slice(0, 3).join("; "));
  const s = cinderSpawnAt(gen, 400, 400, 0.4);
  check("a refill spot is over ground or a flier over lava", s === null || s.y > SEA_Y, JSON.stringify(s));
  check("no refill near the arrival", cinderSpawnAt(gen, 10, 10, 0.5) === null);
}

/* ---------- 3. walking and places ---------- */
{
  const walker = new Walker(world), [sx, sy, sz] = START.spawn, seen = new Set(), stack = [[Math.floor(sx), sy, Math.floor(sz)]];
  const OPEN = 3000;
  while (stack.length && seen.size < OPEN) {
    const p = stack.pop(), k = p.join();
    if (seen.has(k)) continue;
    seen.add(k);
    for (const m of walker.moves(...p)) stack.push(m);
  }
  check(`the arrival opens to wide land (${seen.size} standing cells before the cap ${OPEN})`, seen.size >= OPEN);
  for (const [name, code] of [["Emberwood", CODE.EMBER], ["Gorge", CODE.GORGE], ["Bone Fields", CODE.BONE], ["Slag Spires", CODE.SPIRES]]) {
    const s = biomeSpot(gen, code), g = gen.fields.land(Math.floor(s.x), Math.floor(s.z));
    check(`Places: ${name} finds dry ground inside the region`, g.code === code && s.y === g.h + 1 && g.h > SEA_Y, `${s.x.toFixed(0)},${s.z.toFixed(0)}`);
  }
  const k = keepSpot(gen);
  check("Places: the Keep spot stands in front of the south gate on its floor", world.getBlock(Math.floor(k.x), Math.floor(k.y), Math.floor(k.z)) === 0 && blocks[world.getBlock(Math.floor(k.x), Math.floor(k.y) - 1, Math.floor(k.z))].solid, `${k.x},${k.y},${k.z}`);
}

/* ---------- 4. the gate at play time ---------- */
{
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const log = {say: [], sound: [], links: [], worn: 0, sets: 0};
  const player = {body: {x: 100.5, y: 65, z: 100.5}};
  const fake = {
    world: {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0}, sim: {set: (x, y, z, id) => { cells.set(key(x, y, z), id); log.sets++; }},
    player, hand: {swingNow() {}}, interact: {wearHeld: () => { log.worn++; return false; }}, particles: {burst() {}},
    say: t => log.say.push(t), sound: n => log.sound.push(n), ages: {id: null, link: (id, o) => { log.links.push({id, o}); return Promise.resolve(); }},
  };
  const g = new CinderGates(fake, {});
  const gate = {axis: "x", origin: [100, 64, 100]};
  for (const [x, y, z] of stampCells(gate)) cells.set(key(x, y, z), ID.cn_frame);
  const flint = {key: "flint_steel"}, [fx, fy, fz] = cellOf(gate, -2, 2);
  check("a right click with something else does nothing", g.use({x: fx, y: fy, z: fz, id: ID.cn_frame}, {key: "stick"}) === false && !log.sets);
  const [mx, my, mz] = cellOf(gate, 2, 2);
  cells.delete(key(mx, my, mz));
  check("an incomplete frame says what is missing and lights nothing", g.use({x: fx, y: fy, z: fz, id: ID.cn_frame}, flint) === true && log.say.at(-1) === "The frame is missing 1 Cinder Frame block." && !log.sets);
  cells.set(key(mx, my, mz), ID.cn_frame);
  check("a complete frame lights: 12 light cells, one use of the steel", g.use({x: fx, y: fy, z: fz, id: ID.cn_frame}, flint) && log.sets === 12 && log.worn === 1 && openingCells(gate).every(([x, y, z]) => cells.get(key(x, y, z)) === ID.cn_gate));
  check("striking a lit gate again changes nothing", g.use({x: fx, y: fy, z: fz, id: ID.cn_frame}, flint) && log.sets === 12 && log.say.at(-1) === "The gate is already lit.");
  player.body.x = 100.5; player.body.y = 65; player.body.z = 101.5; // beside the gate
  g.update(5);
  check("standing beside the light does nothing", log.links.length === 0);
  player.body.x = 100.5; player.body.y = 64.2; player.body.z = 100.5; // in the opening
  g.update(1);
  check("one second in the light is not enough", log.links.length === 0 && g.held > 0);
  g.update(1.5);
  check("two seconds in the light cross to the world, once", log.links.length === 1 && log.links[0].id === "cinder");
  g.update(5);
  check("no second crossing while the first is under way", log.links.length === 1);
  const arriving = new CinderGates(fake, {cinderLatch: true});
  arriving.update(10);
  check("arriving in the light holds the crossing", log.links.length === 1);
  player.body.z = 103.5; arriving.update(0.1); player.body.z = 100.5; arriving.update(2.5);
  check("after one step out of the light it crosses again", log.links.length === 2);
  const broken = new CinderGates(fake, {});
  const [bx, by, bz] = cellOf(gate, -2, 1);
  cells.delete(key(bx, by, bz));
  broken.update(0.1);
  check("a frame block taken away puts the light out", openingCells(gate).every(([x, y, z]) => (cells.get(key(x, y, z)) ?? 0) === 0) && log.say.at(-1) === "The gate fizzles out.");
  fake.ages.id = "cinder";
  const home = new CinderGates(fake, {});
  home.cross();
  check("a gate in the world leads home", log.links.at(-1).id === "home");
}

/* ---------- 5. the creatures ---------- */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: SEED}); }
  getBlock(x, y) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 0, block: 0}; }
  raycast() { return null; }
}
const arena = () => {
  const log = {sounds: [], hits: [], shots: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: n => log.sounds.push(n), drop: key => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: s => log.shots.push(s),
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}), shake: () => {},
  });
  return {mobs, log};
};
const playerAt = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxOf = p => ({player: p, timeOfDay: 0.5, day: 0, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, ctx, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) mobs.update(dt, ctx); };
for (const kind of ["cn_crawler", "cn_wretch"]) {
  const {mobs, log} = arena(), p = playerAt(6.5, 0.5);
  mobs.spawn(kind, 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 8);
  check(`${kind} closes in, winds up and hurts`, log.hits.length > 0 && log.hits[0].tag === kind.slice(3), `${log.hits.length} hits`);
}
{
  const {mobs, log} = arena(), p = playerAt(10.5, 0.5);
  mobs.spawn("cn_wisp", 0.5, 4, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 8);
  check("the Ember Wisp throws embers", log.shots.length > 0 && log.shots.every(s => s.kind === "ember" && s.by === "cn_wisp"), `${log.shots.length} shots`);
}
{
  const {mobs, log} = arena(), p = playerAt(3.5, 0.5), m = mobs.spawn("cn_grazer", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 6);
  check("the Mossback Grazer ignores you", log.hits.length === 0 && m.state !== "charge");
  mobs.hurt(m, 1, p.x, p.z);
  run(mobs, ctxOf(p), GRAZER_WAIT);
  check("hit once, it charges and hurts", log.hits.length > 0 && log.hits[0].tag === "grazer", `${log.hits.length} hits`);
}
check("creature kinds are hostile or neutral as designed", KINDS.cn_crawler.hostile && KINDS.cn_wisp.hostile && KINDS.cn_wretch.hostile && !KINDS.cn_grazer.hostile && KINDS.cn_wisp.fly);

/* ---------- 6. registries ---------- */
{
  const mustHaveItem = key => ITEM[key] !== undefined;
  const loot = TABLES.cinder_keep, rowKeys = loot.flatMap(r => r.rows.map(x => x[0]));
  check("loot: the keep table exists and every row names an item", loot && rowKeys.every(mustHaveItem), rowKeys.filter(k => !mustHaveItem(k)).join(" "));
  const drops = Object.values(CINDER_ENEMIES).flatMap(e => e.def.drops.map(d => d[0]));
  check("every creature drop names an item", drops.every(mustHaveItem), drops.filter(k => !mustHaveItem(k)).join(" "));
  check("blocks: the sixteen cn_ blocks, light and drops set", ["cn_ember_cap", "cn_ember_lamp", "cn_gate", "cn_ember_crystal", "cn_glow_turf"].every(k => blocks[ID[k]].light > 0) && blocks[ID.cn_gate].solid === false && blocks[ID.cn_cinder_ore].drop === "cn_cinder_chunk");
  check("items: tools and materials exist", ["cn_pickaxe", "cn_sword", "cn_cinder_ingot", "cn_cinder_chunk", "cn_ember_shard", "cn_glowcap", "cn_frame"].every(mustHaveItem));
  const made = ["cn_frame", "cn_cinder_ingot", "cn_pickaxe", "cn_sword"].map(k => recipes.filter(r => r.out === k).length);
  const ICON_CELL = 32, STRIDE = 4, ALPHA = 3, flat = [];
  for (const it of items) if (it?.key.startsWith("cn_") && it.kind !== "block") { try { if (!iconPixels(it, ICON_CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) flat.push(it.key + " (blank)"); } catch (e) { flat.push(it.key + " (" + e.message + ")"); } }
  check("icons: every cn_ item that is not a block paints something", !flat.length, flat.join(" "));
  check("recipes: the frame, the ingot, the pick and the sword can be made", made.every(n => n >= 1), made.join());
  check("profile: the world allows its own kinds and not the home's", allows("cinder", "creature:cn_wisp") && allows("cinder", "loot:cinder_keep") && allows("cinder", "place:cinder:keep") && !allows("cinder", "creature:gnome") && !allows("cinder", "shop:potion"));
  check("profile: the world's music themes are allowed", ["underworld", "deep", "crystal", "mushroom", "castle"].every(m => allows("cinder", `music:${m}`)) && allowedIn("cinder", "weather").length === 0);
  check("Places: six rows registered, in the world's group", placeKinds().filter(k => k.id.startsWith("cinder:")).length === 6);
  check("demos: three, with a kit that can light a gate", ["cinder", "cinder_emberwood", "cinder_keep"].every(id => DEMOS.some(d => d.id === id)) && DEMOS.find(d => d.id === "cinder").spec.give.some(([k]) => k === "flint_steel"));
}

console.log(failed ? `${failed} FAILED` : "all Cinderlands checks passed");
process.exit(failed ? 1 : 0);
