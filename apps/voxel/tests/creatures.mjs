// Creature checks that need no browser: daylight burning of zombies, the darkness rule of spawning, the spawn tables (night surface, caves,
// calm day), bat roosts, and the fight plan of small flyers (they strike from the front and give up), run on a small block world.
// Usage: node apps/voxel/tests/creatures.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {BIOMES, BIOME} from "../src/game/biomes.js";
import {ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {CAVE_POOLS, BAT_CAVES} from "../src/game/enemies/index.js";
import {burnsInDaylight, spawnDark} from "../src/game/enemies/night.js";
import {roostRegion, seedHash, batRoost} from "../src/game/enemies/caves.js";
import {offView, frontSpot, angleDiff} from "../src/game/enemies/kit.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {calmKindAt, calmPlace} from "../src/game/enemies/calm.js";
import {createTerrain} from "../src/game/terrain.js";
import {forcedPlan} from "../src/game/structures/kinds.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure rules ---------- */
check("sun burns a zombie at noon under open sky", burnsInDaylight({day: 1, sky: 15, wet: false, hat: false}));
check("shade protects", !burnsInDaylight({day: 1, sky: 14, wet: false, hat: false}));
check("water protects", !burnsInDaylight({day: 1, sky: 15, wet: true, hat: false}));
check("a pail on the head protects", !burnsInDaylight({day: 1, sky: 15, wet: false, hat: true}));
check("no burning at night", !burnsInDaylight({day: 0, sky: 15, wet: false, hat: false}));
check("dark spawn: open field at midnight", spawnDark({sky: 15, block: 0}, 0));
check("dark spawn: not at noon", !spawnDark({sky: 15, block: 0}, 1));
check("dark spawn: not by a torch", !spawnDark({sky: 0, block: 13}, 0));
check("dark spawn: dark cave at noon", spawnDark({sky: 0, block: 1}, 1));
check("offView: ahead, side, behind", Math.abs(offView({x: 0, z: 0, yaw: 0}, {x: 0, z: -3})) < 1e-9 && Math.abs(offView({x: 0, z: 0, yaw: 0}, {x: -3, z: 0}) - Math.PI / 2) < 1e-9 && Math.abs(offView({x: 0, z: 0, yaw: 0}, {x: 0, z: 3}) - Math.PI) < 1e-9);
{
  const p = {x: 0, z: 0, yaw: 0}; let bearing = Math.PI; // start right behind the player; follow the spot round
  for (let i = 0; i < 5; i++) { const s = frontSpot(p, bearing, 4, 1); bearing = Math.atan2(-s.x, -s.z); }
  check("frontSpot arcs round to the front within a few steps", Math.abs(angleDiff(bearing, p.yaw)) < 1e-9, bearing.toFixed(3));
}
{
  const seed = seedHash("penguin"); let hits = 0, n = 0;
  for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) { n++; if (roostRegion(seed, i * 32, 20, j * 32)) hits++; }
  check("bats live in about a third of cave regions, not all", hits / n > 0.25 && hits / n < 0.45, `${(100 * hits / n).toFixed(1)} %`);
}

/* ---------- spawn tables ---------- */
const LAND = ["flats", "woods", "needle", "frost", "mesa", "dunes", "bog", "hollow", "peaks", "savanna", "taiga", "bloom", "weald", "dell", "oasis", "sinkhole", "crater", "glade", "bay", "moonspore"];
const byKey = Object.fromEntries(BIOMES.filter(Boolean).map(b => [b.key, b]));
check("every land biome has zombies at night", LAND.every(k => byKey[k].night.some(([kind]) => kind === "zombie")), LAND.filter(k => !byKey[k].night.some(([kind]) => kind === "zombie")).join(","));
check("zombies are the main night creature on the flats: the heaviest row (the signature spiders of enemies295 took a share of its weight)", byKey.flats.night[0][0] === "zombie" && byKey.flats.night.slice(1).every(([, w]) => w < byKey.flats.night[0][1]));
const kiteLands = LAND.filter(k => byKey[k].night.some(([kind]) => kind === "nightkite")).sort().join(","); // (cube world faces borrow a land row, space/worlds.js)
check("nightkites only in the high open country (mesa, peaks)", kiteLands === "mesa,peaks", kiteLands);
const HOSTILE_FLYERS = Object.entries(KINDS).filter(([, d]) => d.fly && d.hostile).map(([k]) => k);
check("no hostile flyer in any day table", BIOMES.filter(Boolean).every(b => b.fauna.every(([k]) => !HOSTILE_FLYERS.includes(k))), HOSTILE_FLYERS.join(","));
check("no biome spawns zombies by day", BIOMES.filter(Boolean).every(b => b.fauna.every(([k]) => k !== "zombie")));
check("gloombats are in no cave pool (only in roosts)", Object.values(CAVE_POOLS).every(pool => pool.every(([k]) => k !== "gloombat")));
const home = kind => Object.entries(CAVE_POOLS).filter(([, pool]) => pool.some(([k]) => k === kind)).map(([cave]) => cave).join(",");
check("glintswarm only in crystal caves", home("glintswarm") === "crystal", home("glintswarm"));
check("pagefly only in the keep", home("pagefly") === "keep", home("pagefly"));
check("wardrone only in the lattice", home("wardrone") === "lattice", home("wardrone"));
check("zombies walk plain caves and mines", home("zombie") === "mine,plain", home("zombie"));
check("bat roost caves are dark stone caves", [...BAT_CAVES].sort().join(",") === "flooded,ice,mine,plain");
check("gloombat is not hostile", !KINDS.gloombat.hostile);
check("zombie: slow, low health, useful drops", KINDS.zombie.speed < 1.5 && KINDS.zombie.health <= 10 && KINDS.zombie.drops.some(([k]) => k === "bone") && KINDS.zombie.dark);
const FLYERS = ["glintswarm", "pagefly", "wardrone", "nightkite", "gloombat"];
check("small flyers have a fair hit box (at least 0.8 wide)", FLYERS.every(k => KINDS[k].size[0] >= 0.8), FLYERS.map(k => `${k} ${KINDS[k].size[0]}`).join(", "));

/* ---------- a small block world ---------- */
/**
 * A test world: stone below y = 0, air above, optional roof boxes and water boxes. Sky light is 15 with nothing solid above, else 0; block light
 * comes from `lamps` (a fixed level inside a radius). Offers what mobs.js, kit.js and physics.js read.
 */
class BoxWorld {
  constructor({roofs = [], waters = [], lamps = [], ceiling = null} = {}) { Object.assign(this, {roofs, waters, lamps, ceiling, minY: -64, seed: "penguin"}); }
  inBox(box, x, y, z) { return x >= box[0] && x <= box[3] && y >= box[1] && y <= box[4] && z >= box[2] && z <= box[5]; }
  getBlock(x, y, z) {
    if (y < 0) return ID.stone;
    if (this.ceiling !== null && y >= this.ceiling) return ID.stone;
    if (this.roofs.some(r => this.inBox(r, x, y, z))) return ID.stone;
    if (this.waters.some(w => this.inBox(w, x, y, z))) return ID.water_8; // a full water cell
    return 0;
  }
  getLight(x, y, z) {
    const covered = this.ceiling !== null || this.roofs.some(r => x >= r[0] && x <= r[3] && z >= r[2] && z <= r[5] && y < r[1]);
    const block = this.lamps.reduce((best, [lx, ly, lz, level]) => Math.max(best, Math.max(0, level - Math.abs(x - lx) - Math.abs(y - ly) - Math.abs(z - lz))), 0);
    return {sky: covered ? 0 : 15, block};
  }
  raycast() { return null; }
}

/** Command. A creature manager on a box world, with hooks that record hits on the player and drops. */
function arena(world) {
  const log = {hits: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: () => {}, drop: (key, n) => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, fx, fz, tag}),
  });
  return {mobs, log};
}

/** Command. Runs the creatures for `seconds` in steps of `dt`; `each(t)` sees every step. */
function run(mobs, ctx, seconds, each = () => {}, dt = 0.05) { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctx); each(t); } }

const NOON = 0.25, MIDNIGHT = 0.75;
const ctxAt = (timeOfDay, player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, lamp = 0) => ({player, timeOfDay, day: timeOfDay === NOON ? 1 : 0, lamp, heldKey: null, spawning: false});
const FAR = {x: 30, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // a player beyond a zombie's sight (16) and inside the despawn distance (72): the zombie only stands in the sun or shade

// zombies and the sun
{
  const {mobs, log} = arena(new BoxWorld());
  const z = mobs.spawn("zombie", 0.5, 0, 0.5, {variant: {hue: "1"}});
  let diedAt = null;
  run(mobs, ctxAt(NOON, {...FAR}), 10, t => { if (diedAt === null && !mobs.list.includes(z)) diedAt = t; });
  check("a zombie in open noon sun burns and dies within 5 s", diedAt !== null && diedAt < 5, diedAt?.toFixed(2));
  check("it leaves its drops (bones)", log.drops.includes("bone"), log.drops.join(","));
}
{
  const {mobs} = arena(new BoxWorld({roofs: [[-4, 3, -4, 4, 3, 4]]}));
  const z = mobs.spawn("zombie", 0.5, 0, 0.5, {variant: {hue: "2"}});
  run(mobs, ctxAt(NOON, {...FAR}), 8);
  check("a zombie in the shade of a roof does not burn", mobs.list.includes(z) && z.health === KINDS.zombie.health, `${z.health}`);
}
{
  const {mobs} = arena(new BoxWorld());
  const z = mobs.spawn("zombie", 0.5, 0, 0.5, {variant: {hue: "3p"}});
  run(mobs, ctxAt(NOON, {...FAR}), 8);
  check("a zombie with a pail on its head does not burn", mobs.list.includes(z) && z.health === KINDS.zombie.health && z.variant.hat);
}
{
  const {mobs} = arena(new BoxWorld({waters: [[-3, 0, -3, 3, 2, 3]]}));
  const z = mobs.spawn("zombie", 0.5, 0, 0.5, {variant: {hue: "0"}});
  run(mobs, ctxAt(NOON, {...FAR}), 8);
  check("a zombie standing in water does not burn", mobs.list.includes(z) && z.health === KINDS.zombie.health);
}
{
  const {mobs, log} = arena(new BoxWorld());
  const player = {x: 0.5, y: 0, z: -8, w: 0.6, h: 1.8, yaw: Math.PI, dead: false}; // faces +z, toward the zombie
  const z = mobs.spawn("zombie", 0.5, 0, 0.5, {variant: {hue: "4"}});
  let maxSpeed = 0;
  run(mobs, ctxAt(MIDNIGHT, player), 12, () => { maxSpeed = Math.max(maxSpeed, z.speedNow); });
  check("at night the zombie lives, walks to the player slowly and hits", mobs.list.includes(z) && maxSpeed < 1.6 && log.hits.some(h => h.tag === "zombie"), `top speed ${maxSpeed.toFixed(2)}, hits ${log.hits.length}`);
  check("a zombie hit is weak", log.hits.every(h => h.amount <= 2));
  const swings = Math.ceil(KINDS.zombie.health / items[ITEM.wood_sword].damage);
  check("even a wooden sword kills a zombie in three swings", swings <= 3, `${swings}`);
}

// small flyers: the strike comes from the front, and they give up
for (const kind of ["glintswarm", "pagefly", "wardrone", "nightkite"]) {
  const {mobs, log} = arena(new BoxWorld());
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // stands still, looks toward -z
  const m = mobs.spawn(kind, 0.5, kind === "nightkite" ? 6 : 1.5, 6.5); // starts behind the player
  m.home = [0.5, 6.5];
  const hitsFrom = [], attackBehind = [];
  let t0 = null, approach = 0, longestApproach = 0;
  run(mobs, ctxAt(MIDNIGHT, player), 40, (t, dt = 0.05) => {
    if (!mobs.list.includes(m)) return;
    if (log.hits.length > hitsFrom.length) hitsFrom.push(offView(player, m.body));
    const back = offView(player, m.body) > Math.PI / 2;
    if (["wind", "strike", "back"].includes(m.state)) attackBehind.push(back); // the attack cycle: wind-up, strike, recoil
    approach = m.state === "close" && back ? approach + dt : 0; // coming round from behind to the front
    longestApproach = Math.max(longestApproach, approach);
    if (t0 === null && m.state === "leave") t0 = t;
  });
  const shareBehind = attackBehind.length ? attackBehind.filter(Boolean).length / attackBehind.length : 0;
  check(`${kind}: strikes only from the front`, hitsFrom.length > 0 && hitsFrom.every(a => a < 1.2), `${hitsFrom.length} hits at ${hitsFrom.map(a => a.toFixed(2)).join(" ")}`);
  check(`${kind}: its attack cycle stays out of the back half`, shareBehind < 0.05, `${(100 * shareBehind).toFixed(1)} % behind`);
  check(`${kind}: from behind it comes round to the front within 5 s`, longestApproach < 5, `${longestApproach.toFixed(1)} s`);
  check(`${kind}: gives up within 15 s`, t0 !== null && t0 < 15, t0?.toFixed(1));
}
{ // a flyer never winds up out of sight: the player turns away and it has to come round again
  const {mobs, log} = arena(new BoxWorld());
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const m = mobs.spawn("glintswarm", 0.5, 1.5, -3.5);
  let turned = 0, struckUnseen = 0, watch = false;
  run(mobs, ctxAt(MIDNIGHT, player), 12, () => {
    if (watch) { if (m.state === "strike") struckUnseen++; watch = false; }
    if (m.state === "wind" && turned < 4) { player.yaw += Math.PI; turned++; watch = true; }
  });
  check("glintswarm: turning away breaks its wind-up (no strike from out of sight)", turned > 0 && struckUnseen === 0 && log.hits.length === 0, `${turned} turns, ${struckUnseen} unseen strikes, ${log.hits.length} hits`);
}

// bats: dark roomy roosts, they keep away and fly from light
{
  const cave = new BoxWorld({ceiling: 8});
  let roosts = 0, n = 0;
  for (let i = -10; i < 10; i++) for (let j = -10; j < 10; j++) { n++; if (batRoost(cave, i * 32 + 5, 0, j * 32 + 5)) roosts++; }
  check("dark, roomy cave: bats roost in some regions, not all", roosts > 0 && roosts < n, `${roosts}/${n}`);
  const lit = new BoxWorld({ceiling: 8, lamps: [[5, 1, 5, 14]]});
  check("no roost by a lamp", !batRoost(lit, 5, 0, 5));
  const low = new BoxWorld({ceiling: 2});
  check("no roost in a low tunnel", ![...Array(40).keys()].some(i => batRoost(low, i * 32 + 5, 0, 5)));
}
{
  const {mobs, log} = arena(new BoxWorld({ceiling: 8}));
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const bats = [mobs.spawn("gloombat", 1.5, 1, -2.5), mobs.spawn("gloombat", -1.5, 1, -3.5), mobs.spawn("gloombat", 0.5, 1, 2.5)];
  let near = 0, steps = 0; const woke = new Set(), wokeAt = new Map();
  run(mobs, ctxAt(MIDNIGHT, player, 12), 40, t => { for (const b of bats) { steps++; if (Math.hypot(b.body.x, b.body.z) < 2) near++; if (b.state !== "hang" && !woke.has(b)) { woke.add(b); wokeAt.set(b, t); } } });
  check("bats wake and flit off at once when a lamp comes near", woke.size === bats.length && [...wokeAt.values()].every(t => t < 0.5), [...wokeAt.values()].map(t => t.toFixed(2)).join(","));
  check("they end up farther than the lamp reaches, or settle again where it is dark", bats.every(b => Math.hypot(b.body.x, b.body.z, b.body.y) > 6), bats.map(b => `${b.state} ${Math.hypot(b.body.x, b.body.z).toFixed(1)}`).join(", "));
  check("bats keep their distance (rarely within 2 blocks)", near / steps < 0.05, `${(100 * near / steps).toFixed(1)} %`);
  check("bats nip at most rarely and weakly", log.hits.length <= 2 && log.hits.every(h => h.amount <= 1), `${log.hits.length} nips`);
}



// the cavefin: in its water it comes round to the front, coils, darts once and swims off; it never kills an unarmed player in a few seconds
{
  const {mobs, log} = arena(new BoxWorld({waters: [[-12, 0, -12, 12, 3, 12]]}));
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // wading, looking toward -z
  const eel = mobs.spawn("cavefin", 0.5, 1, 5.5); // behind the player
  const from = [], hitTimes = [];
  run(mobs, ctxAt(NOON, player), 30, t => { if (log.hits.length > from.length) { from.push(offView(player, eel.body)); hitTimes.push(t); } });
  const gaps = hitTimes.slice(1).map((t, i) => t - hitTimes[i]), damage = log.hits.reduce((s, h) => s + h.amount, 0);
  check("cavefin: darts only from the front", from.length > 0 && from.every(a => a < 1.3), `${from.length} hits at ${from.map(a => a.toFixed(2)).join(" ")}`);
  check("cavefin: at least 2 s between darts", gaps.every(g => g >= 2), gaps.map(g => g.toFixed(1)).join(" "));
  check("cavefin: an unarmed player (20 health) lasts well over 10 s", damage * 10 / 30 < 20 * 0.5, `${damage} damage in 30 s`);
}

// slag mites: a fair hit box, a rear-up tell, one biter at a time, a rest after each bite
{
  const {mobs, log} = arena(new BoxWorld());
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const mites = [mobs.spawn("mite", 3.5, 0, -3.5), mobs.spawn("mite", -3.5, 0, -3.5), mobs.spawn("mite", 0.5, 0, 4.5)];
  let together = 0;
  const hitTimes = [];
  run(mobs, ctxAt(MIDNIGHT, player), 20, t => {
    if (mites.filter(m => m.state === "rear").length > 1) together++;
    if (log.hits.length > hitTimes.length) hitTimes.push(t);
  });
  const gaps = hitTimes.slice(1).map((t, i) => t - hitTimes[i]), damage = log.hits.reduce((s, h) => s + h.amount, 0);
  check("slag mite: hit box at least 0.8 wide", KINDS.mite.size[0] >= 0.8, `${KINDS.mite.size[0]}`);
  check("slag mites take turns (never two rearing at once)", together === 0, `${together} steps`);
  check("slag mite bites come at least 2 s apart and three mites deal under 1 health a second", hitTimes.length > 0 && gaps.every(g => g >= 2) && damage / 20 < 1, `${hitTimes.length} bites, ${damage} damage in 20 s, gaps ${gaps.map(g => g.toFixed(1)).join(" ")}`);
}
// flyers take turns: one winds up, strikes and rests while the others wait; hits never stack
{
  const {mobs, log} = arena(new BoxWorld());
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const flock = [-1.5, 0, 1.5].map(x => mobs.spawn("glintswarm", x, 1.5, -4));
  let together = 0, last = -Infinity, closest = Infinity, time = 0;
  run(mobs, ctxAt(MIDNIGHT, player), 10, t => {
    time = t;
    if (flock.filter(m => ["wind", "strike", "back"].includes(m.state)).length > 1) together++;
    if (log.hits.length && log.hits.length !== last) { closest = Math.min(closest, t - (flock.lastHit ?? -Infinity)); flock.lastHit = t; last = log.hits.length; }
  });
  check("a flock takes turns: never two in an attack at once", together === 0, `${together} steps with two attackers`);
  check("hits are at least a second apart", log.hits.length > 0 && closest >= 1, `${log.hits.length} hits, closest ${closest.toFixed(2)} s`);
}

/* ---------- spawning: hostiles only in the dark (block light and daylight), never in calm built places ---------- */
/** A box world that random spawning can use: flats biome columns, ground up to FLOOR - 1 (random spawning skips spots at y 1 and under), an Age terrain (no structures to look up). */
const FLOOR = 10;
class SpawnWorld extends BoxWorld {
  /* the age id "home": it has no structures (age set) and every creature may live (World Profile, universe/profiles.js) */ constructor(o = {}) { super(o); this.terrain = {age: {id: "home"}, surfaceY: () => FLOOR - 1}; this.extras = []; this.lit = o.lit ?? 0; }
  getBlock(x, y, z) { return y < FLOOR ? ID.stone : super.getBlock(x, y, z); }
  column() { return {ready: true, biomes: new Uint8Array(256).fill(BIOME.FLATS)}; }
  topY() { return this.ceiling === null ? FLOOR - 1 : this.ceiling - 1; }
  getLight(x, y, z) { const l = super.getLight(x, y, z); return {sky: l.sky, block: Math.max(l.block, this.lit)}; }
}
/** Command. Counts the hostile creatures that random spawning made in `tries` attempts (the list is emptied as it goes, so caps never stop it). */
function hostileSpawns(world, ctx, tries = 600) {
  const {mobs} = arena(world);
  let n = 0;
  for (let i = 0; i < tries; i++) { mobs.randomSpawn(ctx); for (const m of [...mobs.list]) { if (m.def.hostile) n++; mobs.remove(m); } }
  return n;
}
const surface = {x: 0, y: 50, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // above y 40: surface spawns
const underground = {x: 0, y: FLOOR + 2, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}; // below y 40: cave spawns
{
  const darkNight = hostileSpawns(new SpawnWorld(), ctxAt(MIDNIGHT, {...surface}));
  const litNight = hostileSpawns(new SpawnWorld({lit: 8}), ctxAt(MIDNIGHT, {...surface}));
  const day = hostileSpawns(new SpawnWorld(), ctxAt(NOON, {...surface}));
  check("surface at night, unlit: hostiles spawn (zombies)", darkNight > 50, `${darkNight} in 600 tries`);
  check("surface at night, lit (block light 8): no hostiles", litNight === 0, `${litNight}`);
  check("surface by day: no hostiles", day === 0, `${day}`);
  const darkCave = hostileSpawns(new SpawnWorld({ceiling: 30}), ctxAt(NOON, {...underground}));
  const litCave = hostileSpawns(new SpawnWorld({ceiling: 30, lit: 6}), ctxAt(NOON, {...underground}));
  check("unlit cave (any time of day): hostiles spawn", darkCave > 20, `${darkCave} in 600 tries`);
  check("lit cave or room (block light 6): no hostiles", litCave === 0, `${litCave}`);
  const dim = hostileSpawns(new SpawnWorld({ceiling: 30, lit: 4}), ctxAt(NOON, {...underground}));
  check("threshold: block light 4 still counts as dark", dim > 0, `${dim}`);
}
{ // calm places: the test facility at every depth, a village near the surface only; the keep stays wild
  const terrain = createTerrain("penguin");
  const lab = {kind: "testlab", x: 300, z: 200}, village = {kind: "village", x: 900, z: 900}, keep = {kind: "keep", x: -900, z: 900};
  const world = {terrain, extras: [lab, village, keep]};
  const mid = req => { const r = forcedPlan(terrain, req).rect; return [Math.round((r[0] + r[2]) / 2), Math.round((r[1] + r[3]) / 2)]; };
  const [lx, lz] = mid(lab), [vx, vz] = mid(village), [kx, kz] = mid(keep);
  check("test facility is calm at its surface and in its chambers", calmKindAt(world, lx, terrain.surfaceY(lx, lz) + 1, lz) !== null && calmKindAt(world, lx, 19, lz) === "testlab" && calmKindAt(world, lx, 6, lz) === "testlab");
  check("calmPlace: no hostiles in the test facility", calmPlace(world, lx, 19, lz));
  check("a village is calm on the surface", calmKindAt(world, vx, terrain.surfaceY(vx, vz) + 1, vz) !== null);
  check("caves deep under a village stay wild", calmKindAt(world, vx, terrain.surfaceY(vx, vz) - 30, vz) !== "village");
  check("Vesper Keep stays wild (it is a dungeon)", calmKindAt({terrain, extras: [keep]}, kx, terrain.surfaceY(kx, kz) + 1, kz) === null);
}
/* ---------- no creature cap: a time budget and a local density ---------- */
{
  const COUNT = 600, RING = 60, STEPS = 40;  // inside the despawn distance of 72
  const {mobs} = arena(new BoxWorld());
  const made = [];
  for (let i = 0; i < COUNT; i++) { const a = i * 2.399, r = 5 + (i % 11) * (RING / 11); made.push(mobs.spawn("sheep", Math.cos(a) * r, 0, Math.sin(a) * r)); }
  check("spawn adds as many creatures as asked (no total cap)", mobs.list.length === COUNT, `${mobs.list.length}`);
  const ctx = ctxAt(NOON, {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false});
  const slowest = [];
  let skipped = 0;
  for (let i = 0; i < STEPS; i++) {
    const t0 = performance.now(); mobs.update(0.05, ctx); slowest.push(performance.now() - t0);
    skipped = Math.max(skipped, made.filter(m => m.seen < mobs.time - 1e-9).length);
  }
  check("all creatures stay alive under load", mobs.list.length === COUNT);
  check("every creature is updated eventually, not only the nearest", made.every(m => mobs.time - m.seen < 0.05 * STEPS / 2), `oldest ${Math.max(...made.map(m => mobs.time - m.seen)).toFixed(2)} s`);
  const median = [...slowest].sort((x, y) => x - y)[STEPS >> 1], BUDGET_SLACK_MS = 10;  // the budget plus one creature's step and the sort
  check("a step is held near the budget, not 600 AI steps", median < BUDGET_SLACK_MS, `median ${median.toFixed(1)} ms, slowest (first, cold) ${Math.max(...slowest).toFixed(1)} ms, up to ${skipped} creatures skipped in one step`);
}
{
  const hills = new BoxWorld(); hills.topY = () => 4; hills.getBlock = (x, y) => (y <= 4 ? ID.stone : 0);  // ground at y = 4, so an animal can stand
  const {mobs} = arena(hills);
  const SPOTS = [[0, 0], [500, 0], [0, 500]];
  for (const [x, z] of SPOTS) for (let i = 0; i < 30; i++) mobs.spawnAnimals("sheep", x + (i % 5), z + Math.floor(i / 5));
  const per = SPOTS.map(([x, z]) => mobs.countNear("sheep", x, z));
  check("animal density is kept around each spawn spot, and each spot has its own", per.every(n => n >= 1 && n <= 10 + 4), per.join(","));
  check("so the world has more than one spot's worth", mobs.list.length > 10, `${mobs.list.length}`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
