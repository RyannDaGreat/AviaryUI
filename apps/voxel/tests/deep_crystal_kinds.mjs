// Checks of the creatures of the Vein Terraces and the Salt Bed (bestiary/underground/vein.js, salt.js, sounds_crystal.js, reactions.js)
// with the real registry, kit and physics, on small fake worlds (a peat floor, a salt floor, walls) and a fake creature manager:
//  - every kind loads (entry() checks the Buddy record), has the numbers of the plan, models bake and animate in every state;
//  - every tell lasts 0.8 s or more, in the constants and as measured from the first sign to the damage;
//  - the examples (@example expr // result) of the pure helpers in the two kind files run and give their results;
//  - 200+ simulated steps of every kind's AI without throwing, with the expected state changes: the orebeetle walks to lichen, eats it and leaves a pellet; the
//    packrat takes loose ore (and only that, only within 6 blocks), carries it to its nest, runs from you, gives it back when killed; the goat grazes, scrapes
//    when cornered or hit, butts along a line, rests; the hog walks to a salt post and licks it (not the salt floor); the scorpion hunts a hog or you, rattles,
//    stings (a step back dodges), slows you for 2 s;
//  - reaction rows and loud sounds are well formed; every sound id the kinds use is defined in sounds_crystal.js (or is an existing bst_ sound);
//  - no word of agents/ai_words.txt in the names and notes.
// `drops` name items the lead registers separately (ore_pellet, rock_salt): they may be missing from items.js here, every other drop must exist. The plant
// block `ore_lichen` is registered with the biome; until then the test lends the id of an ordinary plant block.
// Run: node apps/voxel/tests/deep_crystal_kinds.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {VEIN_KINDS, OREBEETLE, PACKRAT, GOAT} from "../src/game/bestiary/underground/vein.js";
import {SALT_KINDS, HOG, SCORPION, SLOW} from "../src/game/bestiary/underground/salt.js";
import {ROCKJAW_KINDS, ROCKJAW, blowFactor, digested, glowFor, nearestBait} from "../src/game/bestiary/underground/rockjaw.js";
import * as veinModule from "../src/game/bestiary/underground/vein.js";
import * as saltModule from "../src/game/bestiary/underground/salt.js";
import {registerCrystalSfx} from "../src/game/bestiary/underground/sounds_crystal.js";
import {UNDERGROUND_REACTIONS, UNDERGROUND_LOUD} from "../src/game/bestiary/underground/reactions.js";
import {REACTIONS, rowsByKind} from "../src/game/alive/reactions.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {isWaterId} from "../src/game/animals.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/** The shortest tell of an attack (seconds): the plan's readability rule (agents/plans/underground_biomes.md 5.6). */
const TELL_MIN = 0.8;
/** Items the lead registers in items.js separately; a drop naming one of them may be missing from the registry here. */
const PENDING_ITEMS = ["ore_pellet", "rock_salt"];
/** Simulation: seconds per step, and the least number of steps of every AI run. */
const DT = 0.05, MIN_STEPS = 200;
const KEYS = {...VEIN_KINDS, ...SALT_KINDS, ...ROCKJAW_KINDS};
/** Where the player stands when they are far from everything (still inside the creatures' far-think distance of 36). */
const FAR = 30;
/** Seconds of game time of a run of n steps. */
const secs = n => n * DT;

/* a fixed random sequence, so a run gives the same result every time */
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* the lichen block is registered by the lead: lend the id of an ordinary plant block until then */
const lent = ID.ore_lichen === undefined;
if (lent) ID.ore_lichen = blocks.find(b => b && b.id > 0 && !b.solid && !b.liquid).id;

/* ---------- loading: kinds, plan numbers, drops ---------- */
check("kind keys", Object.keys(VEIN_KINDS).join() === "orebeetle,packrat,ledge_goat" && Object.keys(SALT_KINDS).join() === "lick_hog,salt_scorpion" && Object.keys(ROCKJAW_KINDS).join() === "rockjaw");
for (const [key, k] of Object.entries(KEYS)) {
  let ok = true; try { validBuddy(k.def.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: Buddy record valid, an AI and a model`, ok && typeof k.ai === "function" && typeof k.model === "function");
  for (const [item, lo, hi, chance] of k.def.drops) {
    check(`${key}: drop ${item}`, lo >= 1 && hi >= lo && chance > 0 && chance <= 1 && (ITEM[item] !== undefined || PENDING_ITEMS.includes(item)), ITEM[item] === undefined ? "(item not registered yet)" : "");
  }
  for (const s of Object.values(k.def.snd)) check(`${key}: sound ${s}`, s.startsWith("ug_") || s.startsWith("bst_"));
}
const D = k => KEYS[k].def, drops = (k, item) => D(k).drops.find(([key]) => key === item);
check("orebeetle: 0.6 x 0.4, passive, danger 0, metal, drops ore pellet 1 at 30%", D("orebeetle").size.join() === "0.6,0.4" && !D("orebeetle").hostile && D("orebeetle").danger === 0 && D("orebeetle").buddy.element === "metal"
  && drops("orebeetle", "ore_pellet")?.join() === "ore_pellet,1,1,0.3");
check("packrat: 0.4 wide, not hostile, drops hide 1 at 50%", D("packrat").size[0] === 0.4 && !D("packrat").hostile && drops("packrat", "hide")?.join() === "hide,1,1,0.5" && D("packrat").buddy.element === "beast");
check("ledge goat: 0.9 x 1.1, a herd of 2-4, danger 1, stone, drops chop 1-2 and hide 1", D("ledge_goat").size.join() === "0.9,1.1" && D("ledge_goat").herd.join() === "2,4" && D("ledge_goat").danger === 1 && D("ledge_goat").buddy.element === "stone"
  && drops("ledge_goat", "chop")?.slice(1, 3).join() === "1,2" && drops("ledge_goat", "hide")?.[1] === 1);
check("lick hog: 1.0 x 0.8, a herd of 3-5, passive, drops chop 1-2 and rock salt 1 at 50%", D("lick_hog").size.join() === "1,0.8" && D("lick_hog").herd.join() === "3,5" && !D("lick_hog").hostile
  && drops("lick_hog", "chop")?.slice(1, 3).join() === "1,2" && drops("lick_hog", "rock_salt")?.join() === "rock_salt,1,1,0.5");
check("salt scorpion: 0.9 x 0.4, hostile, danger 2, poison, drops rock salt 1-2", D("salt_scorpion").size.join() === "0.9,0.4" && D("salt_scorpion").hostile && D("salt_scorpion").danger === 2 && D("salt_scorpion").buddy.element === "poison"
  && drops("salt_scorpion", "rock_salt")?.slice(1, 3).join() === "1,2");
check("plan numbers: eats within 1.2 blocks, packrat looks 6 blocks, hog 10, scorpion hog 10 and you 8, damage 3 and 4, slow 2 s",
  OREBEETLE.reach === 1.2 && PACKRAT.sight === 6 && HOG.seek === 10 && SCORPION.seekHog === 10 && SCORPION.seekPlayer === 8 && GOAT.damage === 3 && SCORPION.damage === 4 && SLOW.time === 2);

/* ---------- tells ---------- */
check("tell constants are at least 0.8 s", GOAT.tell >= TELL_MIN && SCORPION.tell >= TELL_MIN, `goat ${GOAT.tell} scorpion ${SCORPION.tell}`);
check("a still target is hit (the sting reaches as far as the rattle starts) and a step back past it dodges", SCORPION.reach >= SCORPION.tellRange && SCORPION.reach < SCORPION.tellRange + SCORPION.slack);

/* ---------- examples of the pure helpers ---------- */
/** Pure function. Whether two results are the same: numbers within a tolerance, everything else by JSON. */
const same = (a, b) => typeof a === "number" && typeof b === "number" ? near(a, b, 1e-9) : JSON.stringify(a) === JSON.stringify(b);
const SOURCES = [["vein.js", veinModule], ["salt.js", saltModule]];
const PURE = {"vein.js": ["passable", "standable", "takesKey", "goatFactor", "goatPose"], "salt.js": ["lickBob", "tailPose", "scorpionFactor"]};
for (const [file, ns] of SOURCES) {
  const src = fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want}));
  const names = Object.keys(ns), values = Object.values(ns), run = code => new Function(...names, `return (${code});`)(...values);
  let bad = 0;
  for (const {expr, want} of examples) { let got; try { got = run(expr); } catch (e) { got = e.message; } if (!same(got, run(want))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); } }
  check(`${file}: ${examples.length} examples give their results`, bad === 0 && examples.length > 0);
  for (const name of PURE[file]) check(`${file}: ${name} has an example`, examples.some(e => e.expr.includes(`${name}(`)));
}

/* ---------- names and notes ---------- */
{
  const lines = fs.readFileSync(fileURLToPath(new URL("../../../agents/ai_words.txt", import.meta.url)), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  const hits = [];
  for (const [key, k] of Object.entries(KEYS)) for (const text of [k.def.name, k.def.note]) for (const line of lines) if (new RegExp(`\\b${line}`, "i").test(text)) hits.push(`${key}: "${line}" in "${text}"`);
  check("names and notes use no word of ai_words.txt", hits.length === 0, hits.join("; "));
}

/* ---------- models and poses ---------- */
/** Command. A fake pose for anim: parts that record rotations, a group, and the rotations `set` made by name. */
function fakePose(m) {
  const calls = {}, node = () => ({rotation: {x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; }}, scale: {x: 1, y: 1, z: 1, set() {}}, position: {x: 0, y: 0, z: 0}, visible: true});
  const P = new Proxy({}, {get: (t, k) => t[k] ??= node()});
  m.model = {group: {traverse() {}}, bright: {}};
  return {P, g: {scale: {x: 1, y: 1, z: 1, setScalar() {}}, position: {x: 0, y: 0, z: 0}, rotation: {x: 0, y: 0, z: 0}}, swing: 0, calls, set: (name, rx, ry = 0, rz = 0) => { calls[name] = [rx, ry, rz]; }};
}
for (const [key, k] of Object.entries(KEYS)) {
  const parts = k.model({});
  const names = parts.map(p => p.name), glows = parts.filter(p => p.glow).map(p => p.name);
  check(`${key}: model bakes (${parts.length} parts), names are unique, every part has a shared geometry and a known parent`, new Set(names).size === names.length && parts.every(p => p.geometry && (p.parent === "root" || names.includes(p.parent))));
  if (key === "packrat" || key === "salt_scorpion") check(`${key}: has a glow part`, glows.length > 0, glows.join());
}

/* ---------- fakes: worlds, the creature manager, a step ---------- */
const PEAT = ID.dirt, STONE = ID.stone, SALT = ID.salt;
/**
 * Command. A fake world: `floor` under y 0, air over it, `walls` (a function x, y, z -> block id or undefined) over that, and cells that setBlock changed.
 * @param {number} floor - block id of the floor @param {Function} [walls]
 */
function makeWorld(floor = PEAT, walls = () => undefined) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {minY: -1000, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? walls(x, y, z) ?? (y < 0 ? floor : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; }};
  return world;
}
/** Command. Sets a box of cells (inclusive corners) to a block id. */
function fill(world, [x0, y0, z0], [x1, y1, z1], id) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) world.setBlock(x, y, z, id); }

/** Command. A fake creature manager on a world, with logs of what the kinds do through the hooks and a fake `drops` of dropped items. `player` is the one `ctx.player`. */
function makeMobs(world, player) {
  const log = {sounds: [], hurts: [], pushes: [], particles: 0, drops: [], mobHurts: [], spawned: []};
  const mobs = {world, time: 0, list: [], groups: new Map(), log, nextGroup: 1,
    hooks: {
      sound: name => log.sounds.push({name, t: mobs.time}),
      hurtPlayer: (amount, fx, fz, knock, tag) => log.hurts.push({amount, knock, tag, t: mobs.time}),
      pushPlayer: (dx, dz) => { log.pushes.push([dx, dz, mobs.time]); player.x += dx; player.z += dz; },
      particles: {add: () => { log.particles++; }, burst: (pos, rgb, n) => { log.particles += n; }},
      drop: (key, n, x, y, z) => log.drops.push({key, n, x, y, z, t: mobs.time}),
      drops: {list: [], remove: d => { mobs.hooks.drops.list.splice(mobs.hooks.drops.list.indexOf(d), 1); }, spawn: (stack, pos) => log.spawned.push({stack, pos})},
    },
    grid: {nearest: (x, z, r, test, self) => mobs.list.filter(o => o !== self && !o.removed && Math.hypot(o.body.x - x, o.body.z - z) <= r && test(o)).sort((p, q) => Math.hypot(p.body.x - x, p.body.z - z) - Math.hypot(q.body.x - x, q.body.z - z))[0] ?? null},
    hurt: (mob, amount, fx, fz, knock) => { log.mobHurts.push({mob, amount, knock, t: mobs.time}); mob.health -= amount; },
    remove: m => { m.removed = true; },
  };
  return mobs;
}
let nextId = 1;
/** Command. A fake creature of a kind at a spot, in the shape mobs.js keeps (state "idle", `bst` null until its entry makes it). A group number joins it to a herd. */
function spawn(mobs, key, x, y, z, group) {
  const def = KEYS[key]?.def ?? {name: key, size: [0.6, 0.6]};
  const m = {kind: key, def, id: nextId++, body: {x, y, z, w: def.size[0], h: def.size[1], vx: 0, vy: 0, vz: 0, onGround: false, hitWall: false}, state: "idle", timer: 0, tell: 0, tellMax: 0, cooldown: 0, provoked: 0,
    fleeTimer: 0, fleeFrom: null, age: 0, bst: null, home: [x, z], group, yaw: 0, dir: 0, speedNow: 0, health: def.health, removed: false};
  mobs.list.push(m);
  if (group !== undefined) { const g = mobs.groups.get(group) ?? {mobs: [], bodies: []}; g.mobs.push(m); g.bodies.push(m.body); mobs.groups.set(group, g); }
  return m;
}
/** Command. One AI step of a creature, as mobs.js `think` makes it: the countdowns, the step's numbers, the AI. */
function step(mobs, m, ctx, dt = DT) {
  mobs.time += dt;
  m.age += dt; m.timer -= dt; m.cooldown = Math.max(0, m.cooldown - dt); m.fleeTimer = Math.max(0, m.fleeTimer - dt); m.provoked = Math.max(0, m.provoked - dt); m.tell = Math.max(0, m.tell - dt);
  const b = m.body, p = ctx.player;
  const a = {mobs, m, dt, ctx, dist: Math.hypot(p.x - b.x, p.z - b.z), toP: Math.atan2(-(p.x - b.x), -(p.z - b.z)), water: isWaterId(mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z))),
    walk: () => {}, wanderHome: () => {}, flee: () => {}, face: yaw => { m.dir = yaw; m.yaw = yaw; },
    idleSound: period => { if (Math.random() < dt / period && Math.hypot(p.x - b.x, p.z - b.z) < 24) mobs.hooks.sound(m.def.snd.idle); }};
  return KEYS[m.kind].ai(a);
}
const makePlayer = (x, y, z) => ({x, y, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const makeCtx = (player, playerSpeed = 0) => ({player, timeOfDay: 0.25, day: 1, lamp: 0, playerSpeed});
/** Command. Steps a creature `n` times, calling `each(i)` after every step. Returns the creature. */
function run(mobs, m, ctx, n, each) { for (let i = 0; i < n; i++) { step(mobs, m, ctx); each?.(i); } return m; }
/** Command. Steps until `until()` holds (at most `max` steps); returns the steps made, or -1. */
function runUntil(mobs, m, ctx, until, max = 600) { for (let i = 0; i < max; i++) { step(mobs, m, ctx); if (until()) return i + 1; } return -1; }
const sounded = (mobs, name) => mobs.log.sounds.filter(s => s.name === name);
/** Command. A creature's pose in its state: anim runs with fake parts. */
const poseOf = (key, m) => { m.bst ??= {}; const pose = fakePose(m); KEYS[key].anim?.(m, pose); return pose; };
/** Command. A loose item for the fake `drops`: key, spot and age (seconds on the ground). */
function dropItem(mobs, key, x, z, age = 1) { const d = {stack: {id: ITEM[key], n: 1}, body: {x, y: 0.1, z}, age}; mobs.hooks.drops.list.push(d); return d; }
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- the orebeetle ---------- */
{
  const lichenAt = (world, x, z) => world.setBlock(x, 0, z, ID.ore_lichen);
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player);
  lichenAt(world, 3, 0);
  const beetle = spawn(mobs, "orebeetle", 0.5, 0, 0.5);
  let at = null, gone = -1;
  run(mobs, beetle, ctx, 800, i => { if (gone < 0 && world.getBlock(3, 0, 0) !== ID.ore_lichen) { gone = i; at = {x: beetle.body.x, z: beetle.body.z, t: mobs.time}; } });
  check("orebeetle: it walks to lichen 3 blocks off and eats it (the cell becomes air)", gone >= 0 && world.getBlock(3, 0, 0) === 0, `step ${gone}`);
  check("orebeetle: it ate from within 1.2 blocks of the cell's middle", at && Math.hypot(3.5 - at.x, 0.5 - at.z) <= OREBEETLE.reach + 0.05, at ? `${Math.hypot(3.5 - at.x, 0.5 - at.z).toFixed(2)}` : "");
  const pellet = mobs.log.drops.filter(d => d.key === "ore_pellet");
  check("orebeetle: one ore pellet drops at its feet in the same moment, with a tick", pellet.length === 1 && pellet[0].n === 1 && near(pellet[0].t, at.t, DT * 1.5) && Math.hypot(pellet[0].x - at.x, pellet[0].z - at.z) < 0.1 && sounded(mobs, "ug_orebeetle_tick").length >= 1);
  check("orebeetle: it never hurts anyone", mobs.log.hurts.length === 0);
  // eats head down, then goes on
  const lichen2 = makeWorld(); lichenAt(lichen2, 1, 0);
  const m2 = makeMobs(lichen2, player), b2 = spawn(m2, "orebeetle", 0.5, 0, 0.5);
  runUntil(m2, b2, ctx, () => b2.state === "eat");
  check("orebeetle: after a bite it stays still head down, then goes on grazing", b2.state === "eat" && poseOf("orebeetle", b2).calls.head[0] < 0 && (run(m2, b2, ctx, Math.ceil(OREBEETLE.eat / DT) + 5), b2.state !== "eat"));
  // lichen too far, lichen when frightened
  const far = makeWorld(); lichenAt(far, 12, 0);
  const m3 = makeMobs(far, player), b3 = spawn(m3, "orebeetle", 0.5, 0, 0.5);
  run(m3, b3, ctx, MIN_STEPS);
  check("orebeetle: it does not smell lichen 12 blocks away", far.getBlock(12, 0, 0) === ID.ore_lichen && b3.body.x < 6);
  const scared = makeWorld(); lichenAt(scared, 3, 0);
  const m4 = makeMobs(scared, player), b4 = spawn(m4, "orebeetle", 0.5, 0, 0.5);
  b4.provoked = 10; b4.fleeTimer = 6; b4.fleeFrom = {x: 0, z: 0};
  run(m4, b4, ctx, 60);
  check("orebeetle: hit, it runs and leaves the lichen alone", scared.getBlock(3, 0, 0) === ID.ore_lichen && b4.state === "flee", b4.state);
}

/* ---------- the packrat ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player);
  const rat = spawn(mobs, "packrat", 0.5, 0, 0.5);
  run(mobs, rat, ctx, 5);
  const lump = dropItem(mobs, "copper_lump", 5.5, 0.5), ingot = dropItem(mobs, "copper_ingot", 0.5, 4.5), stick = dropItem(mobs, "stick", -3.5, 0.5), farLump = dropItem(mobs, "iron_lump", 14.5, 0.5, 5);
  const fresh = dropItem(mobs, "coal", -2.5, -2.5, 0.1);
  run(mobs, rat, ctx, 20);
  check("packrat: an item that just dropped (0.1 s on the ground) is left alone for now", mobs.hooks.drops.list.includes(fresh));
  fresh.age = 1;
  run(mobs, rat, ctx, 600);
  const have = rat.bst.loot.map(s => s.id);
  check("packrat: it takes the copper lump 5 blocks away and the coal", have.includes(ITEM.copper_lump) && have.includes(ITEM.coal) && !mobs.hooks.drops.list.includes(lump) && !mobs.hooks.drops.list.includes(fresh), `loot ${have.join()}`);
  check("packrat: it leaves an ingot, a stick, and a lump 14 blocks off", mobs.hooks.drops.list.includes(ingot) && mobs.hooks.drops.list.includes(stick) && mobs.hooks.drops.list.includes(farLump));
  check("packrat: it carries the loot to its nest (its spawn home) and stays there", rat.state === "nest" && hdist(rat.body, {x: 0.5, z: 0.5}) <= PACKRAT.nest + 0.3, `${rat.state} ${hdist(rat.body, {x: 0.5, z: 0.5}).toFixed(2)} from home`);
  check("packrat: it chitters when it takes something, and never hurts anyone", sounded(mobs, "ug_packrat_chitter").length >= 2 && mobs.log.hurts.length === 0 && !D("packrat").hostile);
  const cheeks = poseOf("packrat", rat);
  check("packrat: the pose waves the tail", cheeks.calls.tail !== undefined);
  // it runs from you while it carries something
  player.x = rat.body.x + 3; player.z = rat.body.z; const before = hdist(rat.body, player);
  run(mobs, rat, ctx, 20);
  check("packrat: carrying, it runs from you when you come within 7 blocks", rat.state === "flee" && hdist(rat.body, player) > before + 1, `${rat.state} ${before.toFixed(2)} -> ${hdist(rat.body, player).toFixed(2)}`);
  // killed, it gives back what it carries
  KEYS.packrat.death(mobs, rat);
  check("packrat: killed, it drops everything it carries", mobs.log.spawned.length === 2 && mobs.log.spawned.some(s => s.stack.id === ITEM.copper_lump) && mobs.log.spawned.some(s => s.stack.id === ITEM.coal));
  // it takes only what is not about to be taken by the player: an item gone from the list ends the run
  const m2 = makeMobs(world, player), rat2 = spawn(m2, "packrat", 0.5, 0, 0.5); player.x = FAR;
  const d2 = dropItem(m2, "iron_lump", 4.5, 0.5); run(m2, rat2, ctx, 3); m2.hooks.drops.list.length = 0; run(m2, rat2, ctx, 40);
  check("packrat: an item picked up by someone else first is let go", (rat2.bst.loot ?? []).length === 0 && rat2.bst.target === null);
  // a hit makes it run too
  const m3 = makeMobs(world, player), rat3 = spawn(m3, "packrat", 0.5, 0, 0.5); rat3.provoked = 10; rat3.fleeTimer = 6; rat3.fleeFrom = {x: 0, z: 0};
  run(m3, rat3, ctx, 10);
  check("packrat: hit, it runs", rat3.state === "flee");
}

/* ---------- the ledge goat ---------- */
{
  /** Command. A goat with a cliff wall 1 block behind it (west), and the player 1.8 blocks east of it. */
  const corner = () => {
    const world = makeWorld(PEAT), player = makePlayer(2.3, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player);
    fill(world, [-8, 0, -8], [-1, 3, 8], STONE);
    return {world, player, ctx, mobs, goat: spawn(mobs, "ledge_goat", 0.5, 0, 0.5)};
  };
  {
    const {player, ctx, mobs, goat} = corner();
    check("goat: cornered against a wall, you are within 2.5 blocks, there is no free cell behind it", !veinModule.freeBehind(mobs.world, goat.body, Math.PI / 2));
    const t0 = mobs.time; step(mobs, goat, ctx);
    check("goat: it scrapes (state, sound, blink of 0.8 s)", goat.state === "scrape" && sounded(mobs, "ug_goat_scrape").length === 1 && goat.tell === GOAT.tell);
    const midTell = []; run(mobs, goat, ctx, 10, () => midTell.push(goat.state));
    const paw = poseOf("ledge_goat", goat);
    check("goat: through the tell it holds still and a fore hoof scrapes, head low", midTell.every(s => s === "scrape") && Math.hypot(goat.body.vx, goat.body.vz) < 0.5 && paw.calls.legFL !== undefined && paw.calls.head[0] < 0);
    runUntil(mobs, goat, ctx, () => mobs.log.hurts.length > 0);
    const hurt = mobs.log.hurts[0];
    check("goat: the butt hurts you for 3 with knock, after at least 0.8 s", hurt?.amount === 3 && hurt.tag === "ledge_goat" && hurt.knock > 0 && hurt.t - t0 >= TELL_MIN, `${(hurt?.t - t0).toFixed(2)} s`);
    check("goat: the butt sounds", sounded(mobs, "ug_goat_butt").length === 1);
    run(mobs, goat, ctx, 3);
    check("goat: afterwards it rests, open to blows", goat.state === "rest" && KEYS.ledge_goat.hurt({state: "rest"}, 10) > 10 && KEYS.ledge_goat.hurt({state: "graze"}, 10) === 10);
    run(mobs, goat, ctx, Math.ceil(GOAT.restTime / DT) + 10);
    check("goat: then it goes back to grazing", goat.state !== "rest" && goat.state !== "butt");
  }
  {
    const {player, ctx, mobs, goat} = corner(); step(mobs, goat, ctx); player.x = 7; run(mobs, goat, ctx, 10);
    check("goat: backing off beyond 3.5 blocks drops the scrape", goat.state !== "scrape" && goat.tell === 0 && mobs.log.hurts.length === 0);
  }
  {
    const {player, ctx, mobs, goat} = corner(); step(mobs, goat, ctx);
    runUntil(mobs, goat, ctx, () => goat.state === "butt"); player.z += 4; // you step aside as it commits: the lane is fixed
    run(mobs, goat, ctx, 30);
    check("goat: stepping aside as the butt starts makes it miss (a committed line)", mobs.log.hurts.length === 0 && goat.state !== "scrape", goat.state);
  }
  {
    const world = makeWorld(PEAT), player = makePlayer(2.3, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), goat = spawn(mobs, "ledge_goat", 0.5, 0, 0.5);
    run(mobs, goat, ctx, MIN_STEPS);
    check("goat: in the open, with you 1.8 blocks off and a free cell behind it, it stays calm (200 steps)", goat.state !== "scrape" && goat.state !== "butt" && mobs.log.hurts.length === 0, goat.state);
    check("goat: free ground behind it counts as free, a one-block step down too, a drop does not", veinModule.freeBehind(world, goat.body, Math.PI / 2)
      && (fill(world, [-2, -1, -2], [-1, -1, 2], 0), veinModule.freeBehind(world, {x: -0.5, y: 0, z: 0.5}, Math.PI / 2))
      && (fill(world, [-2, -3, -2], [-1, -1, 2], 0), !veinModule.freeBehind(world, {x: 0.5, y: 0, z: 0.5}, Math.PI / 2)));
    goat.provoked = 10; goat.fleeTimer = 6; goat.fleeFrom = {x: 2.3, z: 0.5}; step(mobs, goat, ctx);
    check("goat: hit, even in the open, it scrapes first", goat.state === "scrape");
    check("goat: a cornered goat that is not near you does nothing (player 30 blocks off)", (() => { const c = corner(); c.player.x = FAR; run(c.mobs, c.goat, c.ctx, 40); return c.goat.state !== "scrape"; })());
  }
  {
    const world = makeWorld(PEAT), player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), mobs = makeMobs(world, player);
    const herd = [0, 1, 2].map(i => spawn(mobs, "ledge_goat", 0.5 + i, 0, 0.5, 1));
    for (const g of herd) run(mobs, g, ctx, MIN_STEPS);
    check("goat: a herd grazes for 200 steps without trouble and stays together", herd.every(g => ["graze", "walk", "idle"].includes(g.state)) && herd.every(g => hdist(g.body, herd[0].body) < 14));
    ctx.playerSpeed = 3; player.x = herd[0].body.x + 3; step(mobs, herd[0], ctx);
    check("goat: a fast approach makes it run and the herd follows", herd[0].state === "flee");
    const fleeLoud = rowsByKind(REACTIONS).get("ledge_goat") ?? [];
    check("goat: the game's reaction table has its loud-sound row (within 24)", fleeLoud.some(r => r.seen === "loud" && r.within === 24 && r.act === "flee"));
  }
}

/* ---------- the lick hog ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player);
  const post = makeWorld(PEAT); fill(post, [6, 0, 0], [6, 2, 0], SALT);
  const mobs = makeMobs(post, player), hogs = [0, 1, 2].map(i => spawn(mobs, "lick_hog", 0.5, 0, 0.5 + i * 0.8, 1));
  const lickAt = [];
  const runs = [0]; // lengths (steps) of the licks of the first hog
  for (let i = 0; i < 1200; i++) {
    for (const h of hogs) step(mobs, h, ctx);
    if (hogs.some(h => h.state === "lick") && !lickAt.length) lickAt.push(...hogs.filter(h => h.state === "lick").map(h => hdist(h.body, {x: 6.5, z: 0.5})));
    if (hogs[0].state === "lick") runs[runs.length - 1]++; else if (runs[runs.length - 1] > 0) runs.push(0);
  }
  check("hog: the herd walks to the salt post 6 blocks away and licks it, standing within 1.4 blocks", lickAt.length > 0 && lickAt.every(d => d <= HOG.reach + 0.15), lickAt.map(d => d.toFixed(2)).join());
  check("hog: licking makes lick sounds and bobs the head", sounded(mobs, "ug_hog_lick").length >= 2);
  const licker = hogs.find(h => h.bst.post === null || h.bst.post) ?? hogs[0];
  const pa = poseOf("lick_hog", Object.assign(licker, {state: "lick", age: 0})).calls.head[0], pb = poseOf("lick_hog", Object.assign(licker, {state: "lick", age: 0.25})).calls.head[0];
  check("hog: the head bobs while it licks (the pose changes with time, head down)", pa !== pb && pa < 0 && pb < 0, `${pa.toFixed(2)} ${pb.toFixed(2)}`);
  const lickRuns = runs.filter(n => n > 0).map(secs);
  check("hog: it licks for 8 to 14 seconds at a time and wanders on between", lickRuns.length >= 1 && lickRuns.every(t => t >= HOG.lick[0] - DT && t <= HOG.lick[1] + 2 * DT), lickRuns.map(t => t.toFixed(1)).join());
  check("hog: it never hurts anyone", mobs.log.hurts.length === 0 && !D("lick_hog").hostile);
  // the salt floor is not a post
  const floorWorld = makeWorld(SALT), fm = makeMobs(floorWorld, player), fh = spawn(fm, "lick_hog", 0.5, 0, 0.5);
  run(fm, fh, ctx, 400);
  check("hog: salt crust floor is no post: on a salt floor it only grazes (400 steps)", fh.state !== "lick" && sounded(fm, "ug_hog_lick").length === 0);
  // fright drops the lick
  const w2 = makeWorld(PEAT); fill(w2, [1, 0, 0], [1, 2, 0], SALT);
  const m2 = makeMobs(w2, player), h2 = spawn(m2, "lick_hog", 0.5, 0, 0.5);
  runUntil(m2, h2, ctx, () => h2.state === "lick");
  check("hog: a post 1 block away is licked at once", h2.state === "lick", h2.state);
  player.x = h2.body.x + 3; player.z = h2.body.z; ctx.playerSpeed = 3; step(m2, h2, ctx);
  check("hog: a fast approach stops the lick and it runs", h2.state === "flee");
  ctx.playerSpeed = 0; player.x = FAR;
  // mined post
  const w3 = makeWorld(PEAT); fill(w3, [2, 0, 0], [2, 2, 0], SALT);
  const m3 = makeMobs(w3, player), h3 = spawn(m3, "lick_hog", 0.5, 0, 0.5);
  runUntil(m3, h3, ctx, () => h3.state === "lick"); fill(w3, [2, 0, 0], [2, 2, 0], 0); run(m3, h3, ctx, 5);
  check("hog: when the post is mined it stops licking", h3.state !== "lick");
}

/* ---------- the salt scorpion ---------- */
{
  const scorpionAt = (px, withHog) => {
    const world = makeWorld(PEAT), player = makePlayer(px, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), scorpion = spawn(mobs, "salt_scorpion", 0.5, 0, 0.5);
    const hog = withHog ? spawn(mobs, "lick_hog", 6.5, 0, 0.5) : null;
    return {world, player, ctx, mobs, scorpion, hog};
  };
  {
    const {ctx, mobs, scorpion} = scorpionAt(FAR); run(mobs, scorpion, ctx, MIN_STEPS);
    check("scorpion: with nobody near it only wanders (200 steps, quiet)", mobs.log.hurts.length === 0 && scorpion.state !== "rattle" && scorpion.state !== "hunt");
    const near = scorpionAt(11); run(near.mobs, near.scorpion, near.ctx, 60);
    check("scorpion: you 10.5 blocks off (beyond 8) are not prey", near.scorpion.state !== "hunt" && near.scorpion.state !== "rattle");
  }
  {
    const {ctx, mobs, scorpion, hog} = scorpionAt(FAR, true);
    const t0 = mobs.time; runUntil(mobs, scorpion, ctx, () => scorpion.state === "rattle");
    check("scorpion: it hunts the lick hog 6 blocks off first (the rattle starts beside the hog, not you)", scorpion.state === "rattle" && hdist(scorpion.body, hog.body) < 2.5 && sounded(mobs, "ug_scorpion_rattle").length === 1 && scorpion.tell === SCORPION.tell);
    const t1 = mobs.time; runUntil(mobs, scorpion, ctx, () => mobs.log.mobHurts.length > 0);
    const hit = mobs.log.mobHurts[0];
    check("scorpion: the sting on the hog does 4 after at least 0.8 s of rattle", hit?.amount === 4 && hit.mob === hog && hit.t - t1 >= TELL_MIN - DT && hog.health === D("lick_hog").health - 4, `${(hit?.t - t1).toFixed(2)} s`);
    check("scorpion: it did not touch you", mobs.log.hurts.length === 0 && mobs.log.pushes.length === 0);
    run(mobs, scorpion, ctx, Math.ceil(SCORPION.sting / DT) + 2);
    check("scorpion: then it rests with its guard down", scorpion.state === "rest" && KEYS.salt_scorpion.hurt({state: "rest"}, 10) > 10 && KEYS.salt_scorpion.hurt({state: "hunt"}, 10) === 10);
    run(mobs, scorpion, ctx, Math.ceil(SCORPION.restTime / DT) + 10);
    check("scorpion: and goes back to hunting", scorpion.state !== "rest" && scorpion.state !== "sting");
    void t0;
  }
  {
    // you are the prey: a rattle for 0.8 s with the tail rising, then a sting for 4 that slows you for 2 s
    const {player, ctx, mobs, scorpion} = scorpionAt(5);
    const t0 = mobs.time; runUntil(mobs, scorpion, ctx, () => scorpion.state === "rattle");
    check("scorpion: you 4.5 blocks off are prey: it walks at you and rattles when it is beside you", scorpion.state === "rattle" && sounded(mobs, "ug_scorpion_rattle").length === 1 && scorpion.tell === SCORPION.tell && hdist(scorpion.body, player) < 2);
    const rise = [], midTell = []; run(mobs, scorpion, ctx, 8, () => { midTell.push(scorpion.state); rise.push(poseOf("salt_scorpion", scorpion).calls.tail1[0]); });
    check("scorpion: through the rattle it stands still, the tail rises and shakes", midTell.every(s => s === "rattle") && Math.hypot(scorpion.body.vx, scorpion.body.vz) < 0.5 && Math.min(...rise) < saltModule.TAIL.curled[0] - 0.1 && new Set(rise.map(r => r.toFixed(3))).size > 3);
    const t1 = mobs.time - secs(8);
    runUntil(mobs, scorpion, ctx, () => mobs.log.hurts.length > 0);
    const hurt = mobs.log.hurts[0];
    check("scorpion: the sting hurts you for 4 after at least 0.8 s of rattle", hurt?.amount === 4 && hurt.tag === "salt_scorpion" && hurt.t - t1 >= TELL_MIN - DT && hurt.t - t0 >= TELL_MIN, `${(hurt?.t - t1).toFixed(2)} s`);
    check("scorpion: the sting sounds, and it is a loud sound the herds hear", sounded(mobs, "ug_scorpion_sting").length === 1 && UNDERGROUND_LOUD.ug_scorpion_sting === 16);
    // the slow: you try to walk away at 3 blocks per second for 4 s
    const walker = 3 * DT, from = player.x, steps = Math.round(4 / DT); let walked = 0, lastPush = -1, netAt2 = 0;
    const stingT = mobs.time; mobs.log.pushes.length = 0;
    const real = player; ctx.player = {...real}; // the game gives creatures a snapshot of the player each frame; pushPlayer moves the real one
    for (let i = 0; i < steps; i++) {
      real.x += walker; walked += walker; ctx.player = {...real}; step(mobs, scorpion, ctx);
      if (mobs.time - stingT <= SLOW.time) netAt2 = real.x - from;
    }
    for (const [dx, dz, t] of mobs.log.pushes) if (Math.abs(dx) + Math.abs(dz) > 1e-9) lastPush = Math.max(lastPush, t - stingT);
    const slowedShare = netAt2 / (3 * SLOW.time);
    check("scorpion: for 2 s after the sting you move at about half speed (pushed back half of each step)", slowedShare > 0.35 && slowedShare < 0.65, `${(slowedShare * 100).toFixed(0)}% of walking speed`);
    check("scorpion: the slow ends after 2 s (no pushes after it)", lastPush > 1.5 && lastPush <= SLOW.time + 2 * DT, `last push ${lastPush.toFixed(2)} s after the sting`);
    check("scorpion: after 4 s you walk free again (you made it past the slowed stretch)", real.x - from > 6, `walked ${walked.toFixed(1)}, net ${(real.x - from).toFixed(1)}`);
  }
  {
    // a step back dodges
    const {player, ctx, mobs, scorpion} = scorpionAt(5);
    runUntil(mobs, scorpion, ctx, () => scorpion.state === "rattle"); player.x += 0.9; // a step back: still inside the rattle's range, outside the sting's
    runUntil(mobs, scorpion, ctx, () => scorpion.state === "sting");
    run(mobs, scorpion, ctx, 20);
    check("scorpion: a step back during the rattle makes the sting miss (no damage, no slow)", mobs.log.hurts.length === 0 && mobs.log.pushes.length === 0 && sounded(mobs, "ug_scorpion_sting").length === 1, `${mobs.log.hurts.length} hurts`);
    const far = scorpionAt(5); runUntil(far.mobs, far.scorpion, far.ctx, () => far.scorpion.state === "rattle"); far.player.x += 6; step(far.mobs, far.scorpion, far.ctx);
    check("scorpion: backing off far drops the rattle", far.scorpion.state !== "rattle" && far.scorpion.tell === 0);
    const dead = scorpionAt(5); runUntil(dead.mobs, dead.scorpion, dead.ctx, () => dead.scorpion.state === "rattle"); dead.player.dead = true; step(dead.mobs, dead.scorpion, dead.ctx);
    check("scorpion: a dead player ends the hunt", dead.scorpion.state !== "rattle" && dead.mobs.log.hurts.length === 0);
  }
  {
    const by = rowsByKind(REACTIONS), has = (watcher, seen, within) => (by.get(watcher) ?? []).some(r => r.seen === seen && r.within === within && r.act === "flee");
    check("rows: hogs flee a scorpion within 8", has("lick_hog", "salt_scorpion", 8));
    check("rows: goats and hogs flee loud sounds within 24", has("ledge_goat", "loud", 24) && has("lick_hog", "loud", 24));
    check("rows: they are in the game's table", UNDERGROUND_REACTIONS.every(r => REACTIONS.includes(r)));
    check("rows: chance, cooldown and distance are numbers", UNDERGROUND_REACTIONS.every(r => r.chance > 0 && r.chance <= 1 && r.cooldown > 0 && r.within > 0));
    const known = new Set([...Object.keys(KEYS), "hostile", "loud", "fleeing"]);
    check("rows: the new rows name only kinds of this test, or loud", UNDERGROUND_REACTIONS.filter(r => r.watcher.some(w => w in KEYS)).every(r => r.watcher.every(w => known.has(w) || !(w in KEYS)) && (known.has(r.seen) || r.seen === "mudmaw" || r.seen === "root_snare" || r.seen === "glimmer_pike")));
    // a hog next to a scorpion flees: the reaction row sets fleeTimer and fleeFrom, the grazer runs
    const world = makeWorld(), player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), mobs = makeMobs(world, player), hog = spawn(mobs, "lick_hog", 0.5, 0, 0.5);
    hog.fleeTimer = 2.5; hog.fleeFrom = {x: 4, z: 0.5}; run(mobs, hog, ctx, 20);
    check("hog: a reaction to a scorpion (fleeTimer, fleeFrom) makes it run away from it", hog.state === "flee" && hog.body.x < 0.5, `${hog.state} x ${hog.body.x.toFixed(2)}`);
  }
}

/* ---------- the rockjaw ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player), jaw = spawn(mobs, "rockjaw", 0.5, 0, 0.5);
  run(mobs, jaw, ctx, 5);
  const nugget = dropItem(mobs, "gold_nugget", 6.5, 0.5), lump = dropItem(mobs, "copper_lump", 0.5, 5.5), ingot = dropItem(mobs, "iron_ingot", -4.5, 0.5), farNugget = dropItem(mobs, "gold_nugget", 20.5, 0.5, 5), fresh = dropItem(mobs, "gold_nugget", -2.5, -2.5, 0.1);
  const stepsToEat = runUntil(mobs, jaw, ctx, () => jaw.state === "eat", 400);
  check("rockjaw: it trots to a nugget 6 blocks off and swallows it, with a crunch", stepsToEat > 0 && !mobs.hooks.drops.list.includes(nugget) && sounded(mobs, "ug_rockjaw_munch").length === 1, `step ${stepsToEat}`);
  check("rockjaw: what it ate is kept, and counts as held", jaw.bst.eaten.length === 1 && jaw.bst.eaten[0].id === ITEM.gold_nugget && jaw.bst.held > 0.9);
  check("rockjaw: it leaves copper, an iron ingot, a nugget 20 blocks off and a nugget that has only just dropped", [lump, ingot, farNugget].every(d => mobs.hooks.drops.list.includes(d)) && mobs.hooks.drops.list.includes(fresh));
  check("rockjaw: chewing, it stands still, with the jaw working, and takes blows hard", jaw.state === "eat" && KEYS.rockjaw.hurt(jaw, 10) === 10 * ROCKJAW.open && poseOf("rockjaw", jaw).calls.jaw !== undefined);
  run(mobs, jaw, ctx, Math.ceil(ROCKJAW.chew / DT) + 5);
  check("rockjaw: after the chew its plates close: a blow takes only a third", jaw.state !== "eat" && KEYS.rockjaw.hurt(jaw, 10) === 10 * ROCKJAW.armor);
  check("rockjaw: it never hurts anyone", mobs.log.hurts.length === 0 && !KEYS.rockjaw.def.hostile);
  KEYS.rockjaw.death(mobs, jaw);
  check("rockjaw: killed, it spills every nugget it ate", mobs.log.spawned.length === 1 && mobs.log.spawned[0].stack.id === ITEM.gold_nugget);
  check("rockjaw: its own drops are a nugget or two and some iron", KEYS.rockjaw.def.drops.some(([k, lo, hi, c]) => k === "gold_nugget" && lo === 1 && hi === 2 && c === 1));
  // full: it takes no more
  const m2 = makeMobs(world, player), full = spawn(m2, "rockjaw", 0.5, 0, 0.5); run(m2, full, ctx, 2); full.bst.held = ROCKJAW.full;
  const bait = dropItem(m2, "gold_nugget", 3.5, 0.5); run(m2, full, ctx, 100);
  check("rockjaw: a full one leaves the nugget alone", m2.hooks.drops.list.includes(bait) && full.state !== "eat");
  // packrats take nuggets too
  check("packrat: it takes gold nuggets, so the two compete", veinModule.takesKey("gold_nugget"));
  check("rockjaw helpers: blowFactor, digested, glowFor, nearestBait", blowFactor("graze") === ROCKJAW.armor && blowFactor("eat") === ROCKJAW.open && digested(2, ROCKJAW.digest / 2) === 1.5 && digested(0.1, ROCKJAW.digest) === 0
    && near(glowFor(2), 1.3) && nearestBait([], {x: 0, y: 0, z: 0}, () => true, null) === null);
}

/* ---------- sounds ---------- */
{
  const ids = new Map(), voiceCalls = [];
  const sfx = (name, play, wet) => ids.set(name, {play, wet});
  const voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, (v, o) => voiceCalls.push([n, o])]));
  registerCrystalSfx(sfx, voices);
  check("sounds: eleven ids, all start with ug_", ids.size === 11 && [...ids.keys()].every(n => n.startsWith("ug_")), [...ids.keys()].join());
  let threw = false; try { for (const {play} of ids.values()) play({r: lo => lo, rand: () => 0.5}); } catch (e) { threw = true; console.log(e.stack); }
  check("sounds: every sound builds its voices without throwing", !threw && voiceCalls.length >= ids.size);
  const used = new Set();
  for (const file of ["vein.js", "salt.js", "rockjaw.js"]) for (const [, id] of fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8").matchAll(/"(ug_[a-z_]+)"/g)) used.add(id);
  check("sounds: every ug_ id the kinds use is defined", [...used].every(id => ids.has(id)), [...used].filter(id => !ids.has(id)).join());
  check("sounds: every sound defined is used by a kind", [...ids.keys()].every(id => used.has(id)), [...ids.keys()].filter(id => !used.has(id)).join());
  check("sounds: the loud id of this file is defined", ids.has("ug_scorpion_sting"));
}

/* ---------- every kind: anim in every state of its AI ---------- */
{
  const states = {orebeetle: ["graze", "walk", "flee", "eat"], packrat: ["idle", "walk", "fetch", "carry", "nest", "flee"], ledge_goat: ["graze", "walk", "flee", "scrape", "butt", "rest"],
    lick_hog: ["graze", "walk", "flee", "lick"], salt_scorpion: ["idle", "walk", "hunt", "rattle", "sting", "rest"], rockjaw: ["graze", "walk", "flee", "seek", "eat"]};
  let threw = null;
  for (const [key, list] of Object.entries(states)) for (const state of list) {
    const m = spawn(makeMobs(makeWorld(), makePlayer(0, 0, 0)), key, 0, 1, 0); m.state = state; m.timer = 0.5; m.tell = 0.5; m.tellMax = 1; m.speedNow = 1;
    try { poseOf(key, m); } catch (e) { threw = `${key}/${state}: ${e.message}`; }
  }
  check("anim: every state of every kind poses without throwing", threw === null, threw ?? "");
}

console.log(failed ? `${failed} checks FAILED` : "all Vein Terraces and Salt Bed kind checks passed");
process.exit(failed ? 1 : 0);
