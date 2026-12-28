// Checks of the creatures of the Still Cenote and the Root Mat (bestiary/underground/cenote.js, root_mat.js, sounds_flooded.js, reactions.js)
// with the real registry, kit and physics, on small fake worlds (a lake over a stone bed, a peat floor) and a fake creature manager:
//  - every kind loads (entry() checks the Buddy record), has the numbers of the plan, models bake and animate in every state;
//  - every tell lasts 0.8 s or more, in the constants and as measured from the first sign to the damage;
//  - the examples (@example expr // result) of the pure helpers in the two kind files run and give their results;
//  - 200+ simulated steps of every kind's AI without throwing, with the expected state changes: the clam opens and shuts by the hour, sinks and stays, clicks then
//    snaps (and misses if you step back); the pike lies, dims, lunges along one straight lane, rests; the snare twitches, snaps, holds, rests; the shoal scatters,
//    is drawn by a lit lure; the beetles graze and flee;
//  - reaction rows and loud sounds are well formed; every sound id the kinds use is defined in sounds_flooded.js (or is an existing bst_ sound).
// `drops` name items the lead registers separately (tide_pearl, root_fibre): they are allowed to be missing from items.js here, every other drop must exist.
// Run: node apps/voxel/tests/deep_flooded_kinds.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {CENOTE_KINDS, CLAM, PIKE, SHRIMP, LURE} from "../src/game/bestiary/underground/cenote.js";
import {ROOT_MAT_KINDS, SNARE, CLAW, BEETLE} from "../src/game/bestiary/underground/root_mat.js";
import * as cenoteModule from "../src/game/bestiary/underground/cenote.js";
import * as rootMatModule from "../src/game/bestiary/underground/root_mat.js";
import {registerFloodedSfx} from "../src/game/bestiary/underground/sounds_flooded.js";
import {registerCrystalSfx} from "../src/game/bestiary/underground/sounds_crystal.js";
import {registerGlowcapSfx} from "../src/game/bestiary/underground/sounds_glowcap.js";
import {registerBasaltSfx} from "../src/game/bestiary/underground/sounds_basalt.js";
import {registerGlowwormSfx} from "../src/game/bestiary/underground/sounds_glowworm.js";
import {UNDERGROUND_REACTIONS, UNDERGROUND_LOUD} from "../src/game/bestiary/underground/reactions.js";
import {REACTIONS, rowsByKind} from "../src/game/alive/reactions.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {isWaterId} from "../src/game/animals.js";
import {FAMILIES} from "../src/game/bestiary/voices.js";
const CRY_IDS = new Set(FAMILIES.flatMap(f => [`cv_${f}_hurt`, `cv_${f}_die`])); // the family cries assignVoices gives a kind (bestiary/voices.js)

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/** The shortest tell of an attack (seconds): the plan's readability rule (agents/plans/underground_biomes.md 5.6). */
const TELL_MIN = 0.8;
/** Items the lead registers in items.js separately; a drop naming one of them may be missing from the registry here. */
const PENDING_ITEMS = ["tide_pearl", "root_fibre"];
/** Simulation: seconds per step, and the least number of steps of every AI run. */
const DT = 0.05, MIN_STEPS = 200;
const NOON = 0.25, MIDNIGHT = 0.75;
const KEYS = {...CENOTE_KINDS, ...ROOT_MAT_KINDS};

/* a fixed random sequence, so a run gives the same result every time */
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* ---------- loading: kinds, plan numbers, drops ---------- */
check("kind keys", Object.keys(CENOTE_KINDS).join() === "glass_shrimp,pearl_clam,glimmer_pike" && Object.keys(ROOT_MAT_KINDS).join() === "litter_beetle,root_snare");
for (const [key, k] of Object.entries(KEYS)) {
  let ok = true; try { validBuddy(k.def.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: Buddy record valid, an AI and a model`, ok && typeof k.ai === "function" && typeof k.model === "function");
  for (const [item, lo, hi, chance] of k.def.drops) {
    check(`${key}: drop ${item}`, lo >= 1 && hi >= lo && chance > 0 && chance <= 1 && (ITEM[item] !== undefined || PENDING_ITEMS.includes(item)), ITEM[item] === undefined ? "(item not registered yet)" : "");
  }
  for (const s of Object.values(k.def.snd)) check(`${key}: sound ${s}`, s.startsWith("ug_") || s.startsWith("bst_") || CRY_IDS.has(s));
}
const D = k => KEYS[k].def;
check("shrimp: a passive shoal of 6-12, water, danger 0", D("glass_shrimp").herd.join() === "6,12" && !D("glass_shrimp").hostile && D("glass_shrimp").danger === 0 && D("glass_shrimp").buddy.element === "water" && D("glass_shrimp").swim);
check("clam: sessile guardian, 0.7 x 0.4, danger 1, drops 1-2 tide pearls and chop", D("pearl_clam").size.join() === "0.7,0.4" && D("pearl_clam").speed === 0 && D("pearl_clam").danger === 1
  && D("pearl_clam").drops.some(([k, lo, hi]) => k === "tide_pearl" && lo === 1 && hi === 2) && D("pearl_clam").drops.some(([k]) => k === "chop"));
check("pike: hostile, danger 2, drops chop and rarely a pearl (0.15)", D("glimmer_pike").hostile && D("glimmer_pike").danger === 2 && D("glimmer_pike").drops.some(([k]) => k === "chop") && D("glimmer_pike").drops.some(([k, , , c]) => k === "tide_pearl" && c === 0.15));
check("beetle: herd of 3-5, danger 0, grass, drops root fibre 0.5", D("litter_beetle").herd.join() === "3,5" && D("litter_beetle").danger === 0 && D("litter_beetle").buddy.element === "grass" && D("litter_beetle").drops.some(([k, , , c]) => k === "root_fibre" && c === 0.5));
check("snare: hostile, danger 2, grass, never walks, drops root fibre 1-2 and a stick", D("root_snare").hostile && D("root_snare").danger === 2 && D("root_snare").speed === 0 && D("root_snare").buddy.element === "grass"
  && D("root_snare").drops.some(([k, lo, hi]) => k === "root_fibre" && lo === 1 && hi === 2) && D("root_snare").drops.some(([k]) => k === "stick"));

/* ---------- tells ---------- */
check("tell constants are at least 0.8 s", CLAM.tell >= TELL_MIN && PIKE.tell >= TELL_MIN && SNARE.tell >= TELL_MIN, `clam ${CLAM.tell} pike ${PIKE.tell} snare ${SNARE.tell}`);
check("a step back dodges: the clam and snare reach are shorter than their trigger", CLAM.reach < CLAM.trigger && SNARE.reach < SNARE.trigger);
check("the pike lane is the plan's 6 blocks", PIKE.lane === 6);

/* ---------- examples of the pure helpers ---------- */
/** Pure function. Whether two results are the same: numbers within a tolerance, everything else by JSON. */
const same = (a, b) => typeof a === "number" && typeof b === "number" ? near(a, b, 1e-9) : JSON.stringify(a) === JSON.stringify(b);
const SOURCES = [["cenote.js", cenoteModule], ["root_mat.js", rootMatModule]];
const PURE = {"cenote.js": ["dayGap", "clamOpen", "shellFactor", "restFactor", "pikeLure", "lureGlow"], "root_mat.js": ["approach", "clawTilt", "clawGoal", "wake", "sapGlow", "snareFactor"]};
for (const [file, ns] of SOURCES) {
  const src = fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want}));
  const names = Object.keys(ns), values = Object.values(ns), run = code => new Function(...names, `return (${code});`)(...values);
  let bad = 0;
  for (const {expr, want} of examples) { let got; try { got = run(expr); } catch (e) { got = e.message; } if (!same(got, run(want))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); } }
  check(`${file}: ${examples.length} examples give their results`, bad === 0 && examples.length > 0);
  for (const name of PURE[file]) check(`${file}: ${name} has an example`, examples.some(e => e.expr.includes(`${name}(`)));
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
  if (key !== "litter_beetle") check(`${key}: has a glow part`, glows.length > 0, glows.join()); // the beetle is plain
}

/* ---------- fakes: worlds, the creature manager, a step ---------- */
const WATER = ID.water_8, BED = ID.stone, PEAT = ID.dirt, LAKE_TOP = 12, LAKE_HALF = 40;
/** Query. A lake: stone under y 0, water from y 0 to LAKE_TOP within LAKE_HALF of the middle, stone walls round it, air over it. */
const lakeWorld = {minY: -1000, getBlock: (x, y, z) => y < 0 ? BED : Math.abs(x) >= LAKE_HALF || Math.abs(z) >= LAKE_HALF ? BED : y < LAKE_TOP ? WATER : 0};
/** Query. A peat floor under y 0 and air over it. */
const peatWorld = {minY: -1000, getBlock: (x, y, z) => y < 0 ? PEAT : 0};

/** Command. A fake creature manager on a world, with logs of what the kinds do through the hooks. `player` is the one `ctx.player`. */
function makeMobs(world, player) {
  const log = {sounds: [], hurts: [], pushes: [], particles: 0};
  const mobs = {world, time: 0, list: [], groups: new Map(), log, nextGroup: 1,
    hooks: {
      sound: name => log.sounds.push({name, t: mobs.time}),
      hurtPlayer: (amount, fx, fz, knock, tag) => log.hurts.push({amount, knock, tag, t: mobs.time}),
      pushPlayer: (dx, dz) => { log.pushes.push([dx, dz]); player.x += dx; player.z += dz; },
      particles: {add: () => { log.particles++; }, burst: (pos, rgb, n) => { log.particles += n; }},
      drop: () => {},
    },
    grid: {nearest: (x, z, r, test, self) => mobs.list.filter(o => o !== self && !o.removed && Math.hypot(o.body.x - x, o.body.z - z) <= r && test(o)).sort((p, q) => Math.hypot(p.body.x - x, p.body.z - z) - Math.hypot(q.body.x - x, q.body.z - z))[0] ?? null},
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
const makeCtx = (player, timeOfDay = NOON, playerSpeed = 0) => ({player, timeOfDay, day: 1, lamp: 0, playerSpeed});
/** Command. Steps a creature `n` times, calling `each(i)` after every step. Returns the creature. */
function run(mobs, m, ctx, n, each) { for (let i = 0; i < n; i++) { step(mobs, m, ctx); each?.(i); } return m; }
/** Command. Steps until `until()` holds (at most `max` steps); returns the steps made, or -1. */
function runUntil(mobs, m, ctx, until, max = 400) { for (let i = 0; i < max; i++) { step(mobs, m, ctx); if (until()) return i + 1; } return -1; }
const sounded = (mobs, name) => mobs.log.sounds.filter(s => s.name === name);
/** Pure function. A mob's `speedNow` after a step is read by anim; poses call anim in every state. */
const poseOf = (key, m) => { m.bst ??= {}; const pose = fakePose(m); KEYS[key].anim?.(m, pose); return pose; };

/* ---------- the pearl clam ---------- */
{
  const player = makePlayer(30, 0, 0), ctx = makeCtx(player, NOON), mobs = makeMobs(lakeWorld, player);
  const clam = spawn(mobs, "pearl_clam", 0, 6, 0);
  run(mobs, clam, ctx, 220);
  check("clam: at noon it is open", clam.state === "open" && near(clam.bst.lid, 1), `${clam.state} lid ${clam.bst.lid}`);
  check("clam: it sank to the bed and stayed (x, z unchanged, 200+ steps)", near(clam.body.y, 0, 0.02) && clam.body.x === 0 && clam.body.z === 0 && clam.body.onGround, `y ${clam.body.y}`);
  check("clam: open it shows its lid up and its pearl in the pose", near(poseOf("pearl_clam", clam).calls.lid[0], CLAM.lidOpen));
  ctx.timeOfDay = MIDNIGHT; step(mobs, clam, ctx);
  check("clam: at midnight it shuts", clam.state === "shut");
  run(mobs, clam, ctx, 30);
  check("clam: the lid comes down", near(clam.bst.lid, 0) && near(poseOf("pearl_clam", clam).calls.lid[0], 0));
  check("clam: a shut clam takes a share of a blow, an open one all of it", KEYS.pearl_clam.hurt({state: "shut"}, 10) < 5 && KEYS.pearl_clam.hurt({state: "open"}, 10) === 10);
  player.x = 1; mobs.log.hurts.length = 0; mobs.log.sounds.length = 0;
  run(mobs, clam, ctx, MIN_STEPS);
  check("clam: shut at midnight it does not attack, even with you beside it", mobs.log.hurts.length === 0 && clam.state === "shut" && sounded(mobs, "ug_clam_click").length === 0);
  ctx.timeOfDay = NOON; player.x = 30; run(mobs, clam, ctx, 5);
  check("clam: the open hours reopen it", clam.state === "open");

  // the tell: click, a second, snap, damage 2
  player.x = 1.2; const t0 = mobs.time; step(mobs, clam, ctx);
  check("clam: within 2 blocks it clicks (state, sound, blink)", clam.state === "click" && sounded(mobs, "ug_clam_click").length === 1 && clam.tell === CLAM.tell);
  poseOf("pearl_clam", clam);
  runUntil(mobs, clam, ctx, () => mobs.log.hurts.length > 0);
  const hurt = mobs.log.hurts[0];
  check("clam: the snap hurts you for 2, after at least 0.8 s", hurt?.amount === 2 && hurt.tag === "pearl_clam" && hurt.t - t0 >= TELL_MIN, `${(hurt?.t - t0).toFixed(2)} s`);
  check("clam: the snap sounds (and it is a loud sound)", sounded(mobs, "ug_clam_snap").length === 1 && UNDERGROUND_LOUD.ug_clam_snap > 0);
  run(mobs, clam, ctx, 20);
  check("clam: then it stays shut for a while, lid down", clam.state === "shut" && clam.bst.lid < 0.2);
  player.x = 30; run(mobs, clam, ctx, 100);
  check("clam: and opens again at noon", clam.state === "open");

  // dodges: step well back after the click; step just back (within the cancel range): the snap misses
  player.x = 1.2; mobs.log.hurts.length = 0; step(mobs, clam, ctx); player.x = 5;
  run(mobs, clam, ctx, 30);
  check("clam: backing off after the click drops it (no snap, no damage)", clam.state === "open" && mobs.log.hurts.length === 0);
  run(mobs, clam, ctx, 40); player.x = 1.2; step(mobs, clam, ctx); player.x = 2.6;
  runUntil(mobs, clam, ctx, () => clam.state === "snap");
  check("clam: a step back out of its reach makes the snap miss", mobs.log.hurts.length === 0 && clam.state === "snap");
  // a hit while open makes it click (a new hit only)
  run(mobs, clam, ctx, 150); player.x = 30; run(mobs, clam, ctx, 5); mobs.log.sounds.length = 0; clam.provoked = 10; step(mobs, clam, ctx);
  check("clam: a hit while open makes it click", clam.state === "click");
}

/* ---------- the glimmer pike ---------- */
{
  const player = makePlayer(30, 0.1, 0), ctx = makeCtx(player), mobs = makeMobs(lakeWorld, player);
  const pike = spawn(mobs, "glimmer_pike", 0, 5, 0);
  run(mobs, pike, ctx, 400);
  check("pike: lies still near the bed, lure bright, no attack with you far (400 steps)", pike.state === "lie" && pike.body.y < PIKE.lieHeight + 0.35 && mobs.log.hurts.length === 0 && Math.hypot(pike.body.x, pike.body.z) <= PIKE.roam + 1, `y ${pike.body.y.toFixed(2)} state ${pike.state}`);
  const lie = poseOf("glimmer_pike", pike).calls;
  check("pike: the pose waves the body and holds the rod up", lie.s1 && lie.rod[0] < 0);
  // the tell: lure dims >= 1 s with a falling tone, then a straight lane
  player.x = pike.body.x - PIKE.strike + 1.5; player.z = pike.body.z; player.y = 0.1;
  const t0 = mobs.time; step(mobs, pike, ctx);
  check("pike: you in the water within 5.5 blocks starts the tell (state, sound, blink)", pike.state === "tell" && sounded(mobs, "ug_pike_dim").length === 1 && pike.tell === PIKE.tell);
  const lure0 = cenoteModule.lureGlow("tell", 0), lure1 = cenoteModule.lureGlow("tell", 1);
  check("pike: the lure dims through the tell", lure0 === 1 && near(lure1, PIKE.dim) && cenoteModule.lureGlow("tell", 0.5) < lure0 && cenoteModule.lureGlow("tell", 0.5) > lure1);
  const lureAt = cenoteModule.pikeLure(pike.body, pike.yaw);
  check("pike: the lure hangs ahead of and above its head", Math.hypot(lureAt.x - pike.body.x, lureAt.z - pike.body.z) > 1.5 && lureAt.y > pike.body.y + 0.5);
  const midTell = []; run(mobs, pike, ctx, 10, () => midTell.push(pike.state)); const pose = poseOf("glimmer_pike", pike).calls;
  check("pike: through the tell it holds still and the rod droops", midTell.every(s => s === "tell") && Math.hypot(pike.body.vx, pike.body.vz) < 0.5 && pose.rod[0] > LURE.rod);
  runUntil(mobs, pike, ctx, () => pike.state === "lunge");
  check("pike: the tell lasted at least 1 s before the lunge", mobs.time - t0 >= TELL_MIN && sounded(mobs, "ug_pike_lunge").length === 1, `${(mobs.time - t0).toFixed(2)} s`);
  // the lane: a straight line; the player steps aside, so no hit
  const start = {x: pike.body.x, y: pike.body.y, z: pike.body.z}, dirs = []; let travelled = 0;
  player.z = 3; // a side step, off the lane
  runUntil(mobs, pike, ctx, () => { const b = pike.body, dx = b.x - start.x, dy = b.y - start.y, dz = b.z - start.z, d = Math.hypot(dx, dy, dz); if (d > 0.3) dirs.push([dx / d, dy / d, dz / d]); travelled = d; return pike.state !== "lunge"; });
  const straight = dirs.every(v => Math.hypot(v[0] - dirs[0][0], v[1] - dirs[0][1], v[2] - dirs[0][2]) < 0.05);
  check("pike: the lunge runs along one straight lane of about 6 blocks, even though you moved", dirs.length > 3 && straight && travelled > PIKE.lane - 1.5 && travelled < PIKE.lane + 1, `${travelled.toFixed(2)} blocks`);
  check("pike: the side step dodged it (no damage), then it rests", mobs.log.hurts.length === 0 && pike.state === "rest");
  check("pike: resting it is open to blows", KEYS.glimmer_pike.hurt({state: "rest"}, 10) > 10 && KEYS.glimmer_pike.hurt({state: "lie"}, 10) === 10);
  const restPose = poseOf("glimmer_pike", pike); // runs anim in rest
  check("pike: rest pose runs", !!restPose.calls.rod);
  run(mobs, pike, ctx, Math.ceil(PIKE.rest / DT) + 2);
  check("pike: then it lies again", pike.state === "lie");

  // a hit on the lane: damage 4, once
  const player2 = makePlayer(3, 0.1, 0), ctx2 = makeCtx(player2), mobs2 = makeMobs(lakeWorld, player2), pike2 = spawn(mobs2, "glimmer_pike", 0, 0.4, 0);
  const s1 = step(mobs2, pike2, ctx2); // first step starts the tell, so its tell time counts from here
  runUntil(mobs2, pike2, ctx2, () => mobs2.log.hurts.length > 0);
  check("pike: the lunge hurts you for 4, once", mobs2.log.hurts.length === 1 && mobs2.log.hurts[0].amount === 4 && mobs2.log.hurts[0].tag === "glimmer_pike", JSON.stringify(mobs2.log.hurts));
  run(mobs2, pike2, ctx2, 10);
  check("pike: after a hit it rests and does not lunge again at once", pike2.state === "rest" && mobs2.log.hurts.length === 1);
  const t1 = sounded(mobs2, "ug_pike_lunge")[0].t;
  runUntil(mobs2, pike2, ctx2, () => sounded(mobs2, "ug_pike_lunge").length === 2, 600);
  check("pike: lunges are at least the cooldown apart", sounded(mobs2, "ug_pike_lunge").length === 2 && sounded(mobs2, "ug_pike_lunge")[1].t - t1 >= PIKE.cooldown + PIKE.tell, `${(sounded(mobs2, "ug_pike_lunge")[1]?.t - t1).toFixed(2)} s`);

  // backing off: the tell is dropped
  const player3 = makePlayer(3, 0.1, 0), ctx3 = makeCtx(player3), mobs3 = makeMobs(lakeWorld, player3), pike3 = spawn(mobs3, "glimmer_pike", 0, 0.4, 0);
  step(mobs3, pike3, ctx3); player3.x = 20; step(mobs3, pike3, ctx3);
  check("pike: you backing off drops the tell (no lunge)", pike3.state === "lie" && pike3.tell === 0);
  // out of the water: you on the shore are not a target; a pike out of water flops without throwing
  const player4 = makePlayer(2, 20, 0), ctx4 = makeCtx(player4), mobs4 = makeMobs(lakeWorld, player4), pike4 = spawn(mobs4, "glimmer_pike", 0, 0.4, 0);
  run(mobs4, pike4, ctx4, MIN_STEPS);
  check("pike: you above the lake (out of the water) are not hunted", mobs4.log.hurts.length === 0 && pike4.state === "lie");
  const beached = spawn(mobs4, "glimmer_pike", 0, 30, 0); let threw = false; try { run(mobs4, beached, ctx4, 40); } catch (e) { threw = true; console.log(e.stack); }
  check("pike: out of water it flops without throwing", !threw);
}

/* ---------- the glass shrimp ---------- */
{
  const wetAll = (mobs, list) => list.every(m => isWaterId(mobs.world.getBlock(Math.floor(m.body.x), Math.floor(m.body.y + m.body.h / 2), Math.floor(m.body.z))));
  const player = makePlayer(30, 0.1, 0), ctx = makeCtx(player, NOON, 0), mobs = makeMobs(lakeWorld, player);
  const shoal = Array.from({length: 8}, (_, i) => spawn(mobs, "glass_shrimp", (i % 4) * 0.5, 6 + (i >> 2) * 0.5, 0, 1));
  for (let i = 0; i < MIN_STEPS; i++) for (const m of shoal) step(mobs, m, ctx);
  check("shrimp: a shoal cruises 200 steps in the water, near home, calm", wetAll(mobs, shoal) && shoal.every(m => m.state !== "scatter" && Math.hypot(m.body.x - m.home[0], m.body.z - m.home[1]) < SHRIMP.roam + 4), shoal.map(m => m.state).join());
  const startX = shoal.map(m => m.body.x);
  // a player moving fast within 8 scatters it, mates too
  player.x = shoal[0].body.x + 5; player.z = shoal[0].body.z; player.y = shoal[0].body.y; ctx.playerSpeed = 4;
  step(mobs, shoal[0], ctx);
  check("shrimp: a player moving fast within 8 scatters it", shoal[0].state === "scatter");
  const px = player.x;
  for (let i = 0; i < 20; i++) for (const m of shoal) step(mobs, m, ctx);
  check("shrimp: the mates scatter with it", shoal.every(m => m.state === "scatter" || m.bst.scareT > 0));
  check("shrimp: it scattered away from the player, and stayed in the water", shoal[0].body.x < startX[0] + 1 && Math.abs(shoal[0].body.x - px) > 5 && wetAll(mobs, shoal));
  const poseS = poseOf("glass_shrimp", shoal[0]); check("shrimp: tail pose", !!poseS.calls.tail);
  // a player moving slowly does not scare it
  const mobsB = makeMobs(lakeWorld, player), calm = spawn(mobsB, "glass_shrimp", 0, 6, 0, 1), ctxB = makeCtx(makePlayer(4, 6, 0), NOON, 0.5);
  run(mobsB, calm, ctxB, 40);
  check("shrimp: a player moving slowly does not scare it", calm.state !== "scatter");
  // a reaction row's flee (alive/reactions.js)
  const mobsC = makeMobs(lakeWorld, player), flee = spawn(mobsC, "glass_shrimp", 0, 6, 0, 2), ctxC = makeCtx(makePlayer(30, 6, 0), NOON, 0);
  flee.fleeTimer = 2.5; flee.fleeFrom = {x: 3, z: 0}; run(mobsC, flee, ctxC, 20);
  check("shrimp: it flees what a reaction row names", flee.state === "scatter" && flee.body.x < -0.5, `x ${flee.body.x.toFixed(2)}`);
  // a pike's lit lure draws it; a pike within 8 does not
  const mobsD = makeMobs(lakeWorld, player), drawn = spawn(mobsD, "glass_shrimp", 0, 3, 0, 3), pikeFar = spawn(mobsD, "glimmer_pike", 15, 0.4, 0); pikeFar.state = "lie"; pikeFar.yaw = Math.PI / 2; // faces -x: toward the shrimp
  run(mobsD, drawn, makeCtx(makePlayer(0, 3, 25), NOON, 0), 120); // the player is near enough (under 36 blocks) that the shrimp thinks every step
  check("shrimp: a pike's lit lure draws it, but not nearer than it dares", drawn.body.x > 3 && Math.hypot(drawn.body.x - 15, drawn.body.z) >= SHRIMP.shy - 2, `x ${drawn.body.x.toFixed(2)}`);
  const mobsE = makeMobs(lakeWorld, player), edge = spawn(mobsE, "glass_shrimp", 0, 3, 0, 4), pikeNear = spawn(mobsE, "glimmer_pike", 6, 0.4, 0); pikeNear.state = "lunge"; pikeNear.speedNow = 5;
  run(mobsE, edge, makeCtx(makePlayer(0, 3, 25), NOON, 0), 20);
  check("shrimp: a pike lunging within 8 scatters it", edge.state === "scatter" && edge.body.x < 0.5);
  // out of the water it flops without throwing
  const dry = spawn(mobsE, "glass_shrimp", 0, 30, 0, 5); let threw = false; try { run(mobsE, dry, makeCtx(makePlayer(0, 3, 25)), 40); } catch (e) { threw = true; console.log(e.stack); }
  check("shrimp: out of water it flops without throwing", !threw);
}

/* ---------- the litter beetle ---------- */
{
  const player = makePlayer(40, 0, 0), ctx = makeCtx(player, NOON, 0), mobs = makeMobs(peatWorld, player);
  const herd = Array.from({length: 4}, (_, i) => spawn(mobs, "litter_beetle", i * 0.5, 0, 0, 1));
  const states = new Set();
  for (let i = 0; i < MIN_STEPS; i++) for (const m of herd) { step(mobs, m, ctx); states.add(m.state); }
  check("beetle: a herd grazes and walks for 200 steps, near its home, on the floor", [...states].every(s => ["graze", "walk", "idle"].includes(s)) && herd.every(m => Math.hypot(m.body.x, m.body.z) < BEETLE.roam + 5 && near(m.body.y, 0, 0.05)), [...states].join());
  check("beetle: it grazes (head down in the pose) and scuttles", herd.some(m => m.state === "graze") && !!poseOf("litter_beetle", herd[0]).calls.legML);
  const from = {x: herd[0].body.x - 3, z: herd[0].body.z}, x0 = herd[0].body.x;
  herd[0].fleeTimer = 2.5; herd[0].fleeFrom = from; run(mobs, herd[0], ctx, 40);
  check("beetle: it runs from what a reaction row names, and its herd with it", herd[0].state === "flee" && herd[0].body.x > x0 + 1.5 && herd.slice(1).some(m => m.bst.fleeT > 0), `dx ${(herd[0].body.x - x0).toFixed(2)}`);
  const mobsB = makeMobs(peatWorld, player), shy = spawn(mobsB, "litter_beetle", 0, 0, 0, 2); run(mobsB, shy, makeCtx(makePlayer(3, 0, 0), NOON, 4), 5);
  check("beetle: a player running at it within 5 blocks scares it", shy.state === "flee");
}

/* ---------- the root snare ---------- */
{
  const snareAt = (px, pz = 0, py = 0) => { const player = makePlayer(px, py, pz), ctx = makeCtx(player), mobs = makeMobs(peatWorld, player); return {player, ctx, mobs, snare: spawn(mobs, "root_snare", 0, 0, 0)}; };
  {
    const {ctx, mobs, snare} = snareAt(5); run(mobs, snare, ctx, MIN_STEPS);
    check("snare: with you 5 blocks off it stays dormant for 200 steps (silent, claws folded, lump low)", snare.state === "idle" && mobs.log.sounds.length === 0 && near(snare.bst.claw, CLAW.dormant) && poseOf("root_snare", snare).g.scale.y < 0.7);
    const p = ctx.player; p.x = SNARE.trigger + 0.3; run(mobs, snare, ctx, 40);
    check("snare: it does not wake from beyond 2.5 blocks", snare.state === "idle" && mobs.log.particles === 0);
    p.x = 5; p.y = 3; run(mobs, snare, ctx, 4); p.x = 1.5;
    check("snare: nor for a player 3 blocks above", (run(mobs, snare, ctx, 10), snare.state === "idle"));
    p.y = 0; mobs.log.sounds.length = 0; snare.provoked = 10; p.x = 5; step(mobs, snare, ctx);
    check("snare: a hit wakes it (a new hit only)", snare.state === "twitch" && sounded(mobs, "ug_snare_creak").length === 1);
  }
  {
    const miss = snareAt(2); run(miss.mobs, miss.snare, miss.ctx, 60);
    check("snare: standing 2 blocks away (inside the trigger, outside its reach) it snaps on nothing: no damage, no hold", miss.mobs.log.hurts.length === 0 && miss.mobs.log.pushes.length === 0 && sounded(miss.mobs, "ug_snare_snap").length === 1);
  }
  const {player, ctx, mobs, snare} = snareAt(2);
  const t0 = mobs.time; step(mobs, snare, ctx); player.x = 1.2; // it twitches at 2 blocks; you walk in to 1.2
  check("snare: within 2.5 blocks the roots twitch (state, creak, blink)", snare.state === "twitch" && sounded(mobs, "ug_snare_creak").length === 1 && snare.tell === SNARE.tell);
  const puffs = []; run(mobs, snare, ctx, 10, () => puffs.push(mobs.log.particles));
  const woke = poseOf("root_snare", snare);
  check("snare: soil puffs through the tell, the claws open and shake, the lump rises", puffs[puffs.length - 1] > puffs[0] && snare.bst.claw < CLAW.dormant && poseOf("root_snare", snare).g.scale.y > woke.g.scale.y - 1e-9 && woke.calls.claw0[0] !== 0);
  runUntil(mobs, snare, ctx, () => snare.state === "twitch" && snare.timer <= DT);
  check("snare: the claws are open at the end of the tell", near(snare.bst.claw, CLAW.open, 0.08), `${snare.bst.claw.toFixed(2)}`);
  runUntil(mobs, snare, ctx, () => snare.state === "snap");
  const hurt = mobs.log.hurts[0];
  check("snare: it snaps closed: damage 3 after at least 0.8 s", hurt?.amount === 3 && hurt.tag === "root_snare" && hurt.knock === 0 && hurt.t - t0 >= TELL_MIN && sounded(mobs, "ug_snare_snap").length === 1, `${(hurt?.t - t0).toFixed(2)} s`);
  // it holds you for 1 s: you try to walk away at 3 blocks per second
  let maxAway = 0, holdStart = -1, holdEnd = -1; const walker = 3 * DT;
  for (let i = 0; i < 80; i++) {
    if (snare.state === "snap" || snare.state === "hold") player.x += walker;
    step(mobs, snare, ctx);
    if (snare.state === "hold" && holdStart < 0) holdStart = mobs.time;
    if (snare.state === "rest" && holdEnd < 0) holdEnd = mobs.time;
    if ((snare.state === "snap" || snare.state === "hold") && snare.bst.anchor) maxAway = Math.max(maxAway, Math.abs(player.x - snare.bst.anchor.x));
  }
  check("snare: it holds you in place for 1 s (you cannot walk off)", holdStart > 0 && near(holdEnd - holdStart, SNARE.hold, DT * 1.5) && maxAway < 0.8 && mobs.log.pushes.length >= SNARE.hold / DT - 2, `held ${(holdEnd - holdStart).toFixed(2)} s, away ${maxAway.toFixed(2)}, pushes ${mobs.log.pushes.length}`);
  check("snare: then it rests, open to blows", KEYS.root_snare.hurt({state: "rest"}, 10) > 10 && KEYS.root_snare.hurt({state: "idle"}, 10) === 10);
  player.x = 6; run(mobs, snare, ctx, Math.ceil(SNARE.rest / DT) + 60);
  check("snare: it folds back to a dormant lump afterwards", snare.state === "idle" && near(snare.bst.claw, CLAW.dormant, 0.05), `${snare.state} ${snare.bst.claw.toFixed(2)}`);
  // a step back after the creak: it closes on nothing
  const b2 = snareAt(2); step(b2.mobs, b2.snare, b2.ctx); b2.player.x = 3.2;
  runUntil(b2.mobs, b2.snare, b2.ctx, () => b2.snare.state === "snap");
  run(b2.mobs, b2.snare, b2.ctx, 40);
  check("snare: a step back (past its reach, within the trigger slack) makes it snap on nothing: no damage, no hold", b2.mobs.log.hurts.length === 0 && b2.mobs.log.pushes.length === 0 && b2.mobs.log.sounds.some(s => s.name === "ug_snare_snap"));
  const b3 = snareAt(2); step(b3.mobs, b3.snare, b3.ctx); b3.player.x = 8; step(b3.mobs, b3.snare, b3.ctx);
  check("snare: backing off far drops the tell", b3.snare.state === "idle" && b3.snare.tell === 0);
  check("snare: it never moved", [b3.snare, snare, b2.snare].every(s => s.body.x === 0 && s.body.z === 0));
}

/* ---------- reactions and sounds ---------- */
{
  const by = rowsByKind(REACTIONS), has = (watcher, seen, within) => (by.get(watcher) ?? []).some(r => r.seen === seen && r.within === within && r.act === "flee");
  check("rows: shrimp flee a pike within 8", has("glass_shrimp", "glimmer_pike", 8));
  check("rows: beetles flee a snare within 6, a mudmaw within 6", has("litter_beetle", "root_snare", 6) && has("litter_beetle", "mudmaw", 6));
  check("rows: shrimp and beetles flee loud sounds", has("glass_shrimp", "loud", 24) && has("litter_beetle", "loud", 24));
  check("rows: they are in the game's table", UNDERGROUND_REACTIONS.every(r => REACTIONS.includes(r)));
  const known = new Set([...Object.keys(KEYS), ...Object.keys(KINDS), "hostile", "loud", "fleeing"]);
  check("rows: every watcher and seen kind exists (mudmaw is an existing cave kind)", UNDERGROUND_REACTIONS.every(r => r.watcher.every(w => known.has(w)) && known.has(r.seen)) && !!KINDS.mudmaw);
  check("rows: chance, cooldown and distance are numbers", UNDERGROUND_REACTIONS.every(r => r.chance > 0 && r.chance <= 1 && r.cooldown > 0 && r.within > 0));

  const ids = new Map(), voiceCalls = [];
  const sfx = (name, play, wet) => ids.set(name, {play, wet});
  const voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, (v, o) => voiceCalls.push([n, o])]));
  registerFloodedSfx(sfx, voices);
  const crystalIds = new Set(); registerCrystalSfx(name => crystalIds.add(name), voices); registerGlowcapSfx(name => crystalIds.add(name), voices); registerBasaltSfx(name => crystalIds.add(name), voices); registerGlowwormSfx(name => crystalIds.add(name), voices); // the loud ids of the later biomes live in their own sound files
  check("sounds: ten ids, all start with ug_", ids.size === 10 && [...ids.keys()].every(n => n.startsWith("ug_")), [...ids.keys()].join());
  let threw = false; try { for (const {play} of ids.values()) play({r: lo => lo, rand: () => 0.5}); } catch (e) { threw = true; console.log(e.stack); }
  check("sounds: every sound builds its voices without throwing", !threw && voiceCalls.length >= ids.size);
  const used = new Set();
  for (const file of ["cenote.js", "root_mat.js", "glowworm.js"]) for (const [, id] of fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8").matchAll(/"(ug_[a-z_]+)"/g)) used.add(id);
  check("sounds: every ug_ id the kinds use is defined", [...used].every(id => ids.has(id) || crystalIds.has(id)), [...used].filter(id => !ids.has(id) && !crystalIds.has(id)).join());
  check("sounds: every sound defined is used by a kind", [...ids.keys()].every(id => used.has(id)), [...ids.keys()].filter(id => !used.has(id)).join());
  check("sounds: loud ids are defined", Object.keys(UNDERGROUND_LOUD).every(id => ids.has(id) || crystalIds.has(id)));
}

/* ---------- every kind: anim in every state of its AI ---------- */
{
  const states = {glass_shrimp: ["walk", "scatter"], pearl_clam: ["open", "click", "snap", "shut"], glimmer_pike: ["lie", "tell", "lunge", "rest"], litter_beetle: ["graze", "walk", "flee"], root_snare: ["idle", "twitch", "snap", "hold", "rest"]};
  let threw = null;
  for (const [key, list] of Object.entries(states)) for (const state of list) {
    const m = spawn(makeMobs(lakeWorld, makePlayer(0, 0, 0)), key, 0, 1, 0); m.state = state; m.timer = 0.5; m.tell = 0.5; m.tellMax = 1; m.speedNow = 1;
    try { poseOf(key, m); } catch (e) { threw = `${key}/${state}: ${e.message}`; }
  }
  check("anim: every state of every kind poses without throwing", threw === null, threw ?? "");
}

console.log(failed ? `${failed} checks FAILED` : "all Still Cenote and Root Mat kind checks passed");
process.exit(failed ? 1 : 0);
