// Checks of the Ossuary's dead (bestiary/underground/ossuary.js, deep/biomes/ossuary_wake.js, deep/biomes/lairs.js; owner msg 301), without a browser:
//  - the Skeleton and the Necromancer are registered (hostile, health, size, drops that exist, sounds that exist), the Necromancer is the one boss of its throne (cap 1);
//  - the pure parts: the sink of a rise, the wave size, the floor spots (a ring round you, on real floor, two cells of air, in sight first, never in a wall);
//  - lairKeeper: the Necromancer near a Bone Throne in the Ossuary (the nook's own keeper elsewhere), on the real Ossuary of the seed;
//  - in the contact arena: a rising skeleton is harmless and unhurtable for RISE.hold seconds and then fights; the Necromancer summons (his skeletons rise round the player), shoots teal bolts,
//    slams a nova that only hurts a grounded player, roars and calls three more at half health, and every skeleton falls apart when he dies;
//  - the wake: the first take from a hoard chest of the Ossuary raises 3 to 5 skeletons after the warning, a chest wakes once, other chests and other biomes stay quiet;
//  - game.js emits "crate-take" for both ways of taking an item out of a crate.
// Run: node tests/ossuary294_creatures.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import * as THREE from "three";
import {KINDS, Mobs} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";
import {SFX, loadSfxLibrary} from "../src/game/audio.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {keeperChoice, lairKeeper, findBlock, THRONE} from "../src/game/deep/biomes/lairs.js";
import {RISE, RISE_TOTAL, SKELETON, NECROMANCER, sinkDepth, hurtproof, waveSize, riseSpots, spawnRising, cellOf, SPOTS} from "../src/game/bestiary/underground/ossuary.js";
import {OssuaryWake, chestKey, WAKE} from "../src/game/deep/biomes/ossuary_wake.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {Arena, PLAYER} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
/** A seeded random generator (0..1), so the checks repeat. */
const lcg = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- the kinds ---------- */
const {skeleton, necromancer} = KINDS;
check("both kinds are registered, hostile, with a name and a note", skeleton?.name === "Skeleton" && necromancer?.name === "Necromancer" && skeleton.hostile && necromancer.hostile && skeleton.note && necromancer.note);
check("skeleton: about 14 health, tall and thin", skeleton.health === 14 && skeleton.size[1] > 1.8 && skeleton.size[0] < 0.7, `${skeleton.health} health, size ${skeleton.size}`);
check("necromancer: about 120 health, tall, alone (cap 1), a boss with a health bar", necromancer.health === 120 && necromancer.size[1] > 2.2 && necromancer.cap === 1 && necromancer.boss === true);
check("every drop is an item that exists", [skeleton, necromancer].every(k => k.drops.every(([key]) => ITEM[key] !== undefined)), [skeleton, necromancer].flatMap(k => k.drops.map(d => d[0]).filter(key => ITEM[key] === undefined)).join());
check("the necromancer drops coins 12 to 24, bones, lenses, sunstone and frostgem", ["gnome_coin", "bone", "lens", "sunstone", "frostgem"].every(key => necromancer.drops.some(d => d[0] === key)) && necromancer.drops.find(d => d[0] === "gnome_coin").slice(1, 3).join() === "12,24");
check("the skeleton drops 0 to 2 bones, sometimes a coin", skeleton.drops.some(d => d[0] === "bone" && d[2] === 2 && d[3] < 1) && skeleton.drops.some(d => d[0] === "gnome_coin" && d[3] < 0.5));
await loadSfxLibrary();
const SOUNDS = [...Object.values(skeleton.snd), ...Object.values(necromancer.snd), "ug_bone_rattle", "ug_necro_chant"];
check("every sound the kinds use exists in the sound table", SOUNDS.every(s => SFX[s]), SOUNDS.filter(s => !SFX[s]).join());

/* ---------- pure parts ---------- */
check("sinkDepth: hidden at the start, head and shoulders at RISE.hold, out at the end", sinkDepth(0) === RISE.deep && sinkDepth(RISE.hold - 0.01) === RISE.sunk && sinkDepth(RISE_TOTAL) === 0 && sinkDepth(RISE_TOTAL + 5) === 0);
check("sinkDepth: never rises back down once it climbs", Array.from({length: 40}, (_, i) => sinkDepth(RISE.hold + i * 0.02)).every((d, i, all) => i === 0 || d <= all[i - 1]));
check("hurtproof: until RISE.hold, not after, not for one that never rose", hurtproof(0) && hurtproof(RISE.hold - 0.01) && !hurtproof(RISE.hold) && !hurtproof(undefined));
check("a rise takes about 1.4 s half sunk", RISE.hold === 1.4);
check("waveSize: 3 to 5 for every roll", [0, 0.2, 0.5, 0.7, 0.999].map(r => waveSize(() => r)).join() === "3,3,4,5,5" && Array.from({length: 200}, lcg(7)).every(r => { const n = waveSize(() => r); return n >= 3 && n <= 5; }));

const flat = (x, y) => y < 0 ? "solid" : "open";
const [ringLo, ringHi] = SPOTS.ring, CELL = 0.75; // a spot is the middle of a cell: up to 0.71 off the sampled point
const spots = riseSpots(flat, [0, 0, 0], 5, lcg(3));
check("riseSpots on flat floor: the 5 asked for, on the floor, in the ring", spots.length === 5 && spots.every(([x, y, z]) => y === 0 && Math.hypot(x, z) >= ringLo - CELL && Math.hypot(x, z) <= ringHi + CELL), spots.map(s => s.join(" ")).join(" | "));
check("riseSpots: at least `apart` blocks between any two", spots.every((a, i) => spots.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[2] - b[2]) >= SPOTS.apart)));
check("riseSpots: the middle of a cell", spots.every(([x, , z]) => Math.abs(x % 1) === 0.5 && Math.abs(z % 1) === 0.5));
const pit = (x, y) => (x >= 0 && y < 0) || (x < 0 && y < -5) ? "solid" : "open"; // floor only where x >= 0; the other side drops away (the cell under y 0 is air there)
check("riseSpots: never a spot without floor under it", riseSpots(pit, [0, 0, 0], 8, lcg(5)).every(([x]) => x >= 0));
const lowCeiling = (x, y) => y < 0 ? "solid" : y >= 1 && y < 10 && x > 0 ? "solid" : "open"; // solid rock from one cell up for x > 0: a skeleton (two cells tall) does not fit, and the rock is no floor within reach
check("riseSpots: never where two cells of air do not fit above the floor", riseSpots(lowCeiling, [0, 0, 0], 8, lcg(9)).every(([x]) => x < 1));
const wall = (x, y) => y < 0 ? "solid" : x === 2 && y < 4 ? "solid" : "open"; // a wall across x = 2 (all z): the far side cannot be seen from x = 0
check("riseSpots: spots in sight come first (3 asked: none behind the wall)", riseSpots(wall, [0, 0, 0], 3, lcg(11)).every(([x]) => x < 2));
check("... and hidden spots only fill up when too few can be seen", riseSpots(wall, [0, 0, 0], 30, lcg(13)).some(([x]) => x > 2));
const corridor = (x, y, z) => y < 0 ? "solid" : z === 0 ? "open" : "solid"; // a one wide corridor along x at z 0; (floor y < 0 is solid, walls z != 0)
check("riseSpots in a corridor: only inside it", riseSpots((x, y, z) => y < 0 ? "solid" : z === 0 ? "open" : "solid", [0, 0, 0], 4, lcg(17)).every(([, , z]) => z === 0.5) && corridor(0, 0, 1) === "solid");
check("riseSpots: none in a closed cell (fewer than asked is fine)", riseSpots(() => "solid", [0, 0, 0], 4, lcg(1)).length === 0);
check("cellOf: air and plants are open, stone solid, water liquid, unloaded none", (() => {
  const c = cellOf({getBlock: (x) => [0, ID.stone, ID.water_8, -1][x]});
  return c(0, 0, 0) === "open" && c(1, 0, 0) === "solid" && c(2, 0, 0) === "liquid" && c(3, 0, 0) === "none";
})());

/* ---------- lairKeeper: the Necromancer near the throne ---------- */
const ALWAYS = () => 0, NEVER = () => 0.99, yes = () => true, no = () => false;
check("keeperChoice: the Ossuary's throne wins over its hoard chest", keeperChoice({id: "ossuary", boss: "bone_warden"}, 0, yes, yes) === "necromancer");
check("keeperChoice: no throne near: the nook's own keeper at a chest, none without", keeperChoice({id: "ossuary", boss: "bone_warden"}, 0, no, yes) === "bone_warden" && keeperChoice({id: "ossuary", boss: "bone_warden"}, 0, no, no) === null);
check("keeperChoice: a throne means nothing outside the Ossuary", keeperChoice({id: "fossil_gallery", boss: "bone_warden"}, 0, yes, no) === null && keeperChoice(undefined, 0, yes, yes) === null);
check("keeperChoice: the deep boss under its height still works", keeperChoice({id: "magma_chamber", boss: "slagheart", deepBoss: {kind: "cinder_colossus", below: -800}}, -900, no, yes) === "cinder_colossus");
check("findBlock: the cell of the block, or null", (() => { const w = {getBlock: (x, y, z) => x === 3 && y === 1 && z === -2 ? 7 : 0}; return findBlock(w, 0, 0, 0, 5, [-1, 2], 7).join() === "3,1,-2" && findBlock(w, 0, 0, 0, 5, [-1, 0], 7) === null; })());
check("the Necromancer's registry: kinds exist and the biome the throne rule names exists", KINDS[THRONE.keeper] && BIOMES.some(b => b.id === THRONE.biome));

const gen = createTerrain("penguin"), world = new GenWorld(gen), ossuary = BIOMES.find(b => b.id === THRONE.biome);
const spot = findBiomeSpot(gen, 0, 0, ossuary), [sx, sy, sz] = [spot.x, spot.y, spot.z].map(Math.floor), onThrone = (dx, dy, dz) => ({terrain: world.terrain, getBlock: (x, y, z) => x === sx + dx && y === sy + dy && z === sz + dz ? ID.bone_throne : world.getBlock(x, y, z)});
check("a real Ossuary spot of the seed was found", !!spot, spot ? `${spot.x} ${spot.y} ${spot.z}` : "");
check("a spawn spot within 16 blocks of a Bone Throne in the real Ossuary gets the Necromancer", lairKeeper(onThrone(9, 0, 8), sx, sy, sz, ALWAYS) === "necromancer");
check("... a throne 3 blocks above (a dais) still counts, one 30 blocks off does not", lairKeeper(onThrone(2, 3, 2), sx, sy, sz, ALWAYS) === "necromancer" && lairKeeper(onThrone(30, 0, 0), sx, sy, sz, ALWAYS) !== "necromancer");
check("... only when the roll passes", lairKeeper(onThrone(2, 0, 2), sx, sy, sz, NEVER) === null);
check("... and no throne, no Necromancer", lairKeeper(world, sx, sy, sz, ALWAYS) !== "necromancer");

/* ---------- the arena ---------- */
const STEP = 1 / 60, ARENA_NIGHT = 0.75;
/** Command. A creature manager in the contact arena with a player standing at the origin on the ground, and what it did recorded: {mobs, player, hits, shots, sounds, bursts, step(seconds)}. */
function harness() {
  const hits = [], shots = [], sounds = [], bursts = [], player = {x: 0, y: 0, z: 0, ...PLAYER, yaw: 0, dead: false, onGround: true};
  const mobs = new Mobs(new THREE.Scene(), new Arena(false), {
    sound: n => sounds.push(n), drop: () => {}, particles: {add: () => {}, burst: (at, rgb, n) => bursts.push(n)}, shoot: s => shots.push(s), say: () => {}, tracer: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => hits.push({amount, tag}), pushPlayer: (dx, dz) => { player.x += dx; player.z += dz; }, drops: {list: [], remove: () => {}, spawn: () => {}},
  });
  const ctx = {player, timeOfDay: ARENA_NIGHT, day: 0, lamp: 0, heldKey: null, spawning: false, players: [player]};
  const step = (seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { mobs.update(STEP, ctx); each(t); } };
  return {mobs, player, hits, shots, sounds, bursts, step};
}
const dark = Arena.prototype.getLight;
Arena.prototype.getLight = () => ({sky: 0, block: 0});
try {
  /* a rising skeleton */
  {
    const h = harness(), m = spawnRising(h.mobs, 0.5, 0, -1.2);
    check("spawnRising: a skeleton that starts under the floor and already knows where you are", m.kind === "skeleton" && m.bst.rise === 0 && m.bst.alertT > 0);
    let sank = true, hurtOk = true;
    h.step(RISE.hold - 0.2, () => { sank &&= m.model.group.position.y < m.body.y - 0.5; });
    const health = m.health;
    h.mobs.hurt(m, 5, 5, 0);
    hurtOk = m.health === health;
    check("while it rises it is deep in the floor (the model is pushed down) and takes no damage", sank && hurtOk && m.state === "rise", `state ${m.state}, health ${m.health}`);
    check("... and it does not hit you, one block away", h.hits.length === 0);
    h.step(RISE_TOTAL - RISE.hold + 0.5);
    check("after the climb it stands in the floor (the model is back up) and can be hurt", Math.abs(m.model.group.position.y - m.body.y) < 1e-6 && (h.mobs.hurt(m, 5, 5, 0), m.health === health - 5), `y ${m.model.group.position.y} body ${m.body.y}`);
    h.step(6);
    check("then it fights: it hits the player (3 damage, tagged skeleton) after a wind-up", h.hits.length > 0 && h.hits.every(x => x.tag === "skeleton" && Math.abs(x.amount - SKELETON.damage) < 1e-9), `${h.hits.length} hits`);
    check("the rise made dust and a rattle", h.bursts.length > 0 && h.sounds.includes("ug_bone_rattle"));
    const dying = spawnRising(h.mobs, 3.5, 0, -3), n0 = h.bursts.length;
    h.step(RISE_TOTAL + 0.1);
    h.mobs.hurt(dying, 99, 0, 0);
    check("a skeleton that dies flies apart: bones burst, the clatter plays", h.mobs.list.every(o => o !== dying) && h.bursts.length - n0 >= 2 && h.sounds.includes("ug_bone_clatter"));
  }
  /* an ordinary skeleton (no rise) */
  {
    const h = harness(), m = h.mobs.spawn("skeleton", 0.5, 0, -8, {});
    h.step(20);
    check("an ordinary skeleton walks without rising and goes for a player in sight", m.bst.rise === undefined && Math.hypot(m.body.x - h.player.x, m.body.z - h.player.z) < 3, `${Math.hypot(m.body.x, m.body.z).toFixed(1)} blocks off`);
  }
  /* the Necromancer */
  {
    const h = harness(), nec = h.mobs.spawn("necromancer", 0.5, 0, -9.5, {}), states = new Set(), most = [];
    let flockMax = 0;
    h.step(45, t => { states.add(nec.state); const flock = h.mobs.list.filter(o => o.kind === "skeleton" && o.bst?.master === nec.id); flockMax = Math.max(flockMax, flock.length); most.push(Math.hypot(nec.body.x, nec.body.z)); });
    const tells = ["stell", "bwind"].every(s => states.has(s));
    check(`the Necromancer summons (tell "stell"), and winds up a bolt (tell "bwind")`, tells, [...states].join(" "));
    check("he summoned skeletons that belong to him, and never more than 4 alive before half health", flockMax >= 2 && flockMax <= NECROMANCER.summon.alive, `most alive ${flockMax}`);
    const rising = h.mobs.list.filter(o => o.kind === "skeleton" && o.bst.master === nec.id);
    check("his skeletons rose 3 to 6 blocks round the PLAYER (not on top of them)", rising.length > 0 && rising.every(o => o.bst.rise !== undefined && Math.hypot(o.home[0] - 0, o.home[1] - 0) > 2));
    check("he shot slow teal bolts for about 4 damage", h.shots.length > 0 && h.shots.every(s => s.kind === NECROMANCER.bolt.look && Math.abs(s.damage - NECROMANCER.bolt.damage) < 1e-9 && Math.hypot(s.vx, s.vy, s.vz) < 12), `${h.shots.length} bolts`);
    check("the chant played for the summon tell", h.sounds.includes("ug_necro_chant"));
    check("he keeps his distance (7 to 12 blocks, with room for knock and circling)", Math.min(...most.slice(300)) > 4, `nearest ${Math.min(...most.slice(300)).toFixed(1)}`);
    const before = h.mobs.list.filter(o => o.kind === "skeleton").length;
    h.mobs.hurt(nec, nec.health - 1, 0, 0);
    check("he can be hurt like any creature", nec.health === 1 || nec.health < nec.def.health);
    h.mobs.kill(nec);
    check("when he dies every skeleton near him falls apart", before > 0 && h.mobs.list.every(o => o.kind !== "skeleton" && o !== nec), `${before} skeletons were alive`);
  }
  /* the nova: only hurts a grounded player, and the half-health change */
  for (const onGround of [true, false]) {
    const h = harness(), nec = h.mobs.spawn("necromancer", 0.5, 0, -3, {}), seen = new Set();
    h.player.onGround = onGround;
    h.step(12, () => { seen.add(nec.state); h.player.onGround = onGround; });
    const novaHits = h.hits.filter(x => x.tag === "necromancer" && Math.abs(x.amount - NECROMANCER.nova.damage) < 1e-9);
    check(`nova (${onGround ? "player on the ground" : "player in the air: jumped it"}): staff slam tell ("ntell"), then ${onGround ? "it hurts" : "it does not hurt"}`, seen.has("ntell") && seen.has("nova") && (onGround ? novaHits.length > 0 : novaHits.length === 0), `${novaHits.length} nova hits`);
  }
  {
    const h = harness(), nec = h.mobs.spawn("necromancer", 0.5, 0, -9, {});
    h.step(1);
    nec.health = nec.def.health * NECROMANCER.angry - 1;
    const roar = h.sounds.filter(s => s === "foe_roar").length;
    let ntell = false;
    h.step(3, () => { ntell ||= nec.state === "ntell"; });
    const flock = h.mobs.list.filter(o => o.kind === "skeleton" && o.bst.master === nec.id).length;
    check("at half health: a roar, a nova tell at once, three more skeletons, once", ntell && h.sounds.filter(s => s === "foe_roar").length > roar && flock >= NECROMANCER.extra, `${flock} skeletons`);
    const raged = flock;
    h.step(1);
    check("... the extra call comes only once", h.mobs.list.filter(o => o.kind === "skeleton" && o.bst.master === nec.id).length <= Math.max(raged, NECROMANCER.summon.alive + NECROMANCER.extra) && nec.bst.raged === true);
  }
} finally { Arena.prototype.getLight = dark; }

/* ---------- the wake ---------- */
{
  const CHEST = [10, 0, 10], OTHER = [14, 0, 10];
  const arena = new Arena(false), real = arena.getBlock.bind(arena);
  arena.getBlock = (x, y, z) => (x === CHEST[0] && y === CHEST[1] && z === CHEST[2]) || (x === OTHER[0] && y === OTHER[1] && z === OTHER[2]) ? ID.hoard_chest : real(x, y, z);
  const log = {sounds: [], says: [], shakes: [], bursts: 0};
  const player = {body: {x: 8, y: 0, z: 8}, mode: "survival", dead: false}, mobs = new Mobs(new THREE.Scene(), arena, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, tracer: () => {}, hurtPlayer: () => {}, pushPlayer: () => {}, drops: {list: [], remove: () => {}, spawn: () => {}}});
  const game = {world: arena, player, mobs, particles: {burst: () => log.bursts++}, sound: n => log.sounds.push(n), say: t => log.says.push(t), shakeView: s => log.shakes.push(s)};
  let biome = "ossuary";
  const wake = new OssuaryWake(game, () => ({biome: {id: biome}})), take = cell => wake.take({x: cell[0], y: cell[1], z: cell[2], slots: []});
  take([9, 0, 9]);
  check("a take from something that is not a hoard chest wakes nothing", wake.pending.length === 0 && wake.woken.size === 0);
  biome = "fossil_gallery"; take(CHEST);
  check("a hoard chest outside the Ossuary stays quiet", wake.pending.length === 0 && wake.woken.size === 0);
  biome = "ossuary"; take(CHEST);
  check("the first take from a hoard chest in the Ossuary starts the warning: rattle, tremble, a line, a wave of 3 to 5 spots", wake.pending.length === 1 && log.sounds[0] === "ug_bone_rattle" && log.shakes.length === 1 && log.says.length === 1 && wake.pending[0].spots.length >= 3 && wake.pending[0].spots.length <= 5, `${wake.pending[0]?.spots.length} spots`);
  wake.update(WAKE.warn / 2);
  check("during the warning: dust at the spots, no skeleton yet", log.bursts > 0 && mobs.list.length === 0);
  wake.update(WAKE.warn / 2 + 0.01);
  const made = mobs.list.filter(m => m.kind === "skeleton");
  check("when it is out: 3 to 5 skeletons rise, 3 to 7 blocks from the player, none inside a wall", made.length >= 3 && made.length <= 5 && made.every(m => m.bst.rise === 0 && Math.hypot(m.body.x - 8, m.body.z - 8) > SPOTS.ring[0] - CELL && Math.hypot(m.body.x - 8, m.body.z - 8) < SPOTS.ring[1] + CELL && arena.getBlock(Math.floor(m.body.x), Math.floor(m.body.y), Math.floor(m.body.z)) === 0), `${made.length} skeletons`);
  const count = mobs.list.length;
  take(CHEST); wake.update(WAKE.warn + 0.1);
  check("the same chest does not wake twice", mobs.list.length === count && wake.pending.length === 0 && wake.woken.has(chestKey({x: 10, y: 0, z: 10})));
  take(OTHER); wake.update(WAKE.warn + 0.1);
  check("another chest wakes its own wave", mobs.list.length > count);
}

/* ---------- game.js ---------- */
const gameSource = fs.readFileSync(new URL("../src/game/game.js", import.meta.url), "utf8");
check("game.js emits crate-take in clickSlot and quickMove, and listens for it", (gameSource.match(/emit\("crate-take"/g) ?? []).length === 2 && /on\("crate-take"/.test(gameSource) && /new OssuaryWake\(this\)/.test(gameSource) && /ossuaryWake\.update\(dt\)/.test(gameSource));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Ossuary creature checks passed");
