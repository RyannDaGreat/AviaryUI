// Checks of the creatures of the Ember Orchard and the Column Hall (bestiary/underground/orchard.js, hall.js, sounds_basalt.js, reactions.js)
// with the real registry, kit and physics, on small fake worlds (a basalt floor, lava pools, walls) and a fake creature manager:
//  - every kind loads (entry() checks the Buddy record), is fireproof, has the numbers of the plan, models bake and animate in every state;
//  - every tell lasts 0.8 s or more, in the constants and as measured from the first sign to the damage;
//  - the examples (@example expr // result) of the pure helpers in the two kind files run and give their results;
//  - 200+ simulated steps of every kind's AI without throwing, with the expected state changes: the moth drifts between ember lilies and hovers at each (and skips
//    one beside lava); the elk grazes, flares when cornered or hit, charges about 4 blocks along a line, rests with its guard down; the grub crawls to loose rubble,
//    eats it and leaves a slag nugget; the adder lies still, flares and hisses for 0.8 s, strikes about 2 blocks, goes back and rests;
//  - every kind keeps 3 blocks from lava while it wanders, and a charge or a strike toward lava stops short;
//  - reaction rows and loud sounds are well formed; every sound id the kinds use is defined in sounds_basalt.js (or is an existing bst_ sound);
//  - no word of agents/ai_words.txt in the names and notes.
// `drops` name items the lead registers separately (slag_nugget, glow_antler): they may be missing from items.js here, every other drop must exist.
// Run: node apps/voxel/tests/deep_basalt_kinds.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {ORCHARD_KINDS, MOTH, ELK, LAVA_MARGIN} from "../src/game/bestiary/underground/orchard.js";
import {HALL_KINDS, GRUB, ADDER, ADDER_LENGTH} from "../src/game/bestiary/underground/hall.js";
import * as orchardModule from "../src/game/bestiary/underground/orchard.js";
import * as hallModule from "../src/game/bestiary/underground/hall.js";
import {freeBehind} from "../src/game/bestiary/underground/vein.js";
import {registerBasaltSfx} from "../src/game/bestiary/underground/sounds_basalt.js";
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
const PENDING_ITEMS = ["slag_nugget", "glow_antler"];
/** Simulation: seconds per step, and the least number of steps of every AI run. */
const DT = 0.05, MIN_STEPS = 200;
const KEYS = {...ORCHARD_KINDS, ...HALL_KINDS};
/** Where the player stands when they are far from everything (still inside the creatures' far-think distance of 36). */
const FAR = 30;
/** Seconds of game time of a run of n steps. */
const secs = n => n * DT;
/** How far a charge or a lunge may fall from its plan number (blocks), counting the braking after it. */
const RUN_SLACK = 0.7;
/** The x of the lava pools of the lava tests: lava cells fill x from here east. */
const LAVA_X = 9;

/* a fixed random sequence, so a run gives the same result every time */
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* ---------- loading: kinds, plan numbers, drops ---------- */
check("kind keys", Object.keys(ORCHARD_KINDS).join() === "lily_moth,ember_elk" && Object.keys(HALL_KINDS).join() === "slag_grub,column_adder");
for (const [key, k] of Object.entries(KEYS)) {
  let ok = true; try { validBuddy(k.def.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: Buddy record valid, an AI and a model, fireproof, fire element`, ok && typeof k.ai === "function" && typeof k.model === "function" && k.def.fireproof === true && k.def.buddy.element === "fire");
  for (const [item, lo, hi, chance] of k.def.drops) {
    check(`${key}: drop ${item}`, lo >= 1 && hi >= lo && chance > 0 && chance <= 1 && (ITEM[item] !== undefined || PENDING_ITEMS.includes(item)), ITEM[item] === undefined ? "(item not registered yet)" : "");
  }
  for (const s of Object.values(k.def.snd)) check(`${key}: sound ${s}`, s.startsWith("ug_") || s.startsWith("bst_"));
}
const D = k => KEYS[k].def, drops = (k, item) => D(k).drops.find(([key]) => key === item);
check("lily moth: 0.5 wide, a flier, passive, drops nothing", D("lily_moth").size[0] === 0.5 && D("lily_moth").fly === true && !D("lily_moth").hostile && D("lily_moth").drops.length === 0);
check("ember elk: 1.6 x 1.8, a herd of 3-5, passive, drops chop 1-2 and glow antler 1 at 40%", D("ember_elk").size.join() === "1.6,1.8" && D("ember_elk").herd.join() === "3,5" && !D("ember_elk").hostile
  && drops("ember_elk", "chop")?.slice(1, 3).join() === "1,2" && drops("ember_elk", "glow_antler")?.join() === "glow_antler,1,1,0.4");
check("slag grub: 0.7 x 0.4, passive, drops slag nugget 1 at 40%", D("slag_grub").size.join() === "0.7,0.4" && !D("slag_grub").hostile && drops("slag_grub", "slag_nugget")?.join() === "slag_nugget,1,1,0.4");
check("column adder: hostile, danger 3, drops nothing", D("column_adder").hostile === true && D("column_adder").danger === 3 && D("column_adder").drops.length === 0);
check("plan numbers: moth sees lilies 10 blocks, grub sees rubble 4, adder wakes at 3.5, elk corner 2.5, damage 5 and 5, lava margin 3",
  MOTH.sight === 10 && GRUB.sight === 4 && ADDER.trigger === 3.5 && ELK.corner === 2.5 && ELK.damage === 5 && ADDER.damage === 5 && LAVA_MARGIN === 3 && ELK.restTime === 3 && ADDER.restTime === 3);
{
  const parts = KEYS.column_adder.model({}), head = parts.find(p => p.name === "head"), segs = parts.filter(p => /^seg\d$/.test(p.name));
  let z = head.pivot[2] + head.offset[2] - head.size[2] / 2; const front = z;
  let end = head.pivot[2];
  for (const [i, s] of segs.entries()) { end += s.pivot[2]; if (i === segs.length - 1) end += s.size[2]; }
  check("column adder: the model is 2.0 blocks long", near(end - front, ADDER_LENGTH, 1e-6) && ADDER_LENGTH === 2.0, `${(end - front).toFixed(3)}`);
}

/* ---------- tells ---------- */
check("tell constants are at least 0.8 s", ELK.tell >= TELL_MIN && ADDER.tell >= TELL_MIN, `elk ${ELK.tell} adder ${ADDER.tell}`);

/* ---------- examples of the pure helpers ---------- */
/** Pure function. Whether two results are the same: numbers within a tolerance, everything else by JSON. */
const same = (a, b) => typeof a === "number" && typeof b === "number" ? near(a, b, 1e-9) : JSON.stringify(a) === JSON.stringify(b);
const SOURCES = [["orchard.js", orchardModule], ["hall.js", hallModule]];
const PURE = {"orchard.js": ["isLavaId", "awayFromLava", "wingAngle", "elkFactor", "elkPose"], "hall.js": ["adderFactor", "hoodAngle", "emberGlow"]};
for (const [file, ns] of SOURCES) {
  const src = fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want}));
  const names = [...Object.keys(ns), "ID"], values = [...Object.values(ns), ID], run = code => new Function(...names, `return (${code});`)(...values);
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
  if (key === "ember_elk" || key === "column_adder") check(`${key}: has glow parts`, glows.length > 0, glows.join());
}

/* ---------- fakes: worlds, the creature manager, a step ---------- */
const FLOOR = ID.basalt, STONE = ID.stone, LILY = ID.flower_emberlily, LAVA = ID.lava_8;
/**
 * Command. A fake world: `floor` under y 0, air over it, `walls` (a function x, y, z -> block id or undefined) over that, and cells that setBlock changed.
 * @param {number} floor - block id of the floor @param {Function} [walls]
 */
function makeWorld(floor = FLOOR, walls = () => undefined) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {minY: -1000, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? walls(x, y, z) ?? (y < 0 ? floor : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; }};
  return world;
}
/** Command. Sets a box of cells (inclusive corners) to a block id. */
function fill(world, [x0, y0, z0], [x1, y1, z1], id) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) world.setBlock(x, y, z, id); }
/** Command. A pool: lava in the floor row from x east, over a wide strip of z. */
const lavaFrom = (world, x) => fill(world, [x, -1, -40], [x + 12, -1, 40], LAVA);

/** Command. A fake creature manager on a world, with logs of what the kinds do through the hooks and a fake `drops` of dropped items. `player` is the one `ctx.player`. */
function makeMobs(world, player) {
  const log = {sounds: [], hurts: [], particles: 0, drops: [], spawned: []};
  const mobs = {world, time: 0, list: [], groups: new Map(), log,
    hooks: {
      sound: name => log.sounds.push({name, t: mobs.time}),
      hurtPlayer: (amount, fx, fz, knock, tag) => log.hurts.push({amount, knock, tag, t: mobs.time}),
      pushPlayer: () => {},
      particles: {add: () => { log.particles++; }, burst: (pos, rgb, n) => { log.particles += n; }},
      drop: (key, n, x, y, z) => log.drops.push({key, n, x, y, z, t: mobs.time}),
      drops: {list: [], remove: d => { mobs.hooks.drops.list.splice(mobs.hooks.drops.list.indexOf(d), 1); }, spawn: (stack, pos) => log.spawned.push({stack, pos})},
    },
    grid: {nearest: (x, z, r, test, self) => mobs.list.filter(o => o !== self && !o.removed && Math.hypot(o.body.x - x, o.body.z - z) <= r && test(o)).sort((p, q) => Math.hypot(p.body.x - x, p.body.z - z) - Math.hypot(q.body.x - x, q.body.z - z))[0] ?? null},
    hurt: () => {},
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
/** The yaw of a heading toward +x (the lava is to the east). */
const EAST = -Math.PI / 2;

/* ---------- the lily moth ---------- */
{
  const player = makePlayer(FAR - 10, 0, 0), ctx = makeCtx(player); // 20 blocks off: idle sounds are heard within 24
  const world = makeWorld(); for (const [x, z] of [[4, 0], [-3, 3]]) world.setBlock(x, 0, z, LILY);
  const mobs = makeMobs(world, player), moth = spawn(mobs, "lily_moth", 0.5, 1.6, 0.5);
  const hovered = new Map(), holds = []; let hold = 0, minY = Infinity, maxY = -Infinity;
  run(mobs, moth, ctx, 1800, () => {
    const b = moth.body; minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y);
    if (moth.state === "hover") {
      hold++;
      const at = [[4, 0], [-3, 3]].find(([x, z]) => Math.hypot(x + 0.5 - b.x, z + 0.5 - b.z) < 0.8);
      if (at) hovered.set(at.join(), (hovered.get(at.join()) ?? 0) + 1);
    } else if (hold > 0) { holds.push(secs(hold)); hold = 0; }
  });
  check("moth: it flies to both lilies and hovers over each (1800 steps)", hovered.size === 2, [...hovered].map(([k, n]) => `${k}: ${secs(n).toFixed(0)} s`).join(" "));
  check("moth: each hover lasts 3 to 6 seconds", holds.length >= 3 && holds.every(t => t >= MOTH.hover[0] - 2 * DT && t <= MOTH.hover[0] + MOTH.hover[1] + 2 * DT), holds.map(t => t.toFixed(1)).join());
  check("moth: it keeps above the floor and never lands (between 0.5 and 3 blocks)", minY > 0.5 && maxY < 3, `${minY.toFixed(2)} to ${maxY.toFixed(2)}`);
  check("moth: it never hurts anyone and flutters now and then", mobs.log.hurts.length === 0 && !D("lily_moth").hostile && sounded(mobs, "ug_moth_flutter").length >= 1);
  const wings = []; for (let t = 0; t < 8; t++) { moth.age = t * 0.02; moth.state = "drift"; wings.push(poseOf("lily_moth", moth).calls.wingL[2]); }
  check("moth: the wings beat (the pose changes with time) and the two sides mirror", new Set(wings.map(w => w.toFixed(3))).size > 3 && poseOf("lily_moth", moth).calls.wingR[2] === -poseOf("lily_moth", moth).calls.wingL[2]);
  // lilies picked: it goes on wandering
  fill(world, [-5, 0, -5], [6, 0, 6], 0); run(mobs, moth, ctx, 100);
  check("moth: with every lily picked it wanders round home without trouble", moth.state === "drift" && hdist(moth.body, {x: 0.5, z: 0.5}) < 12);
  // a lily 12 blocks away is not seen
  const far = makeWorld(); far.setBlock(12, 0, 0, LILY);
  const m2 = makeMobs(far, player), moth2 = spawn(m2, "lily_moth", 0.5, 1.6, 0.5); run(m2, moth2, ctx, MIN_STEPS);
  check("moth: it does not see a lily 12 blocks away", moth2.state !== "hover" && moth2.bst.flower === null || moth2.bst.flower === undefined);
  // a lily beside lava is left alone
  const lava = makeWorld(); lava.setBlock(2, 0, 0, LILY); lava.setBlock(-6, 0, 0, LILY); lavaFrom(lava, 4);
  const m3 = makeMobs(lava, player), moth3 = spawn(m3, "lily_moth", 0.5, 1.6, 0.5); let atNear = 0, atFar = 0;
  run(m3, moth3, ctx, 900, () => { if (moth3.state === "hover") { if (moth3.body.x > 0) atNear++; else atFar++; } });
  check("moth: a lily 2 blocks from lava is never visited, the safe one is", atNear === 0 && atFar > 0, `near lava ${atNear} steps, safe ${atFar}`);
  // loud sound
  const m4 = makeMobs(makeWorld(), player), moth4 = spawn(m4, "lily_moth", 0.5, 1.6, 0.5); moth4.fleeTimer = 2.5; moth4.fleeFrom = {x: 4, z: 0.5}; run(m4, moth4, ctx, 20);
  check("moth: a reaction (fleeTimer, fleeFrom) makes it fly away from it", moth4.state === "flee" && moth4.body.x < 0.5, `${moth4.state} x ${moth4.body.x.toFixed(2)}`);
}

/* ---------- the ember elk ---------- */
{
  /** Command. An elk with a cliff wall right behind it (west) and the player 1.8 blocks east of it. */
  const corner = () => {
    const world = makeWorld(), player = makePlayer(2.65, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player);
    fill(world, [-8, 0, -8], [-1, 3, 8], STONE);
    return {world, player, ctx, mobs, elk: spawn(mobs, "ember_elk", 0.85, 0, 0.5)};
  };
  {
    const {player, ctx, mobs, elk} = corner();
    check("elk: cornered against a wall, you are within 2.5 blocks, there is no free cell behind it", !freeBehind(mobs.world, elk.body, Math.PI / 2));
    const t0 = mobs.time; step(mobs, elk, ctx);
    check("elk: it flares (state, sound, blink of 1.0 s)", elk.state === "flare" && sounded(mobs, "ug_elk_call").length === 1 && elk.tell === ELK.tell);
    const heads = [], midTell = []; run(mobs, elk, ctx, 10, () => { midTell.push(elk.state); heads.push(poseOf("ember_elk", elk).calls.head[0]); });
    check("elk: through the tell it holds still, the head lowers and the antlers brighten", midTell.every(s => s === "flare") && Math.hypot(elk.body.vx, elk.body.vz) < 0.5 && heads.every((h, i) => i === 0 || h < heads[i - 1]) && heads.at(-1) < -0.2
      && orchardModule.elkPose("flare", 1).glow > orchardModule.elkPose("flare", 0).glow);
    runUntil(mobs, elk, ctx, () => mobs.log.hurts.length > 0);
    const hurt = mobs.log.hurts[0];
    check("elk: the charge hurts you for 5 with knock, after at least 0.8 s (1.0 s)", hurt?.amount === 5 && hurt.tag === "ember_elk" && hurt.knock > 0 && hurt.t - t0 >= TELL_MIN, `${(hurt?.t - t0).toFixed(2)} s`);
    check("elk: the charge sounds, and it is a loud sound the herds hear", sounded(mobs, "ug_elk_charge").length === 1 && UNDERGROUND_LOUD.ug_elk_charge === 16);
    run(mobs, elk, ctx, 3);
    check("elk: afterwards it rests, open to blows", elk.state === "rest" && KEYS.ember_elk.hurt({state: "rest"}, 10) > 10 && KEYS.ember_elk.hurt({state: "graze"}, 10) === 10);
    const rested = [0]; run(mobs, elk, ctx, Math.ceil(ELK.restTime / DT) + 10, () => { if (elk.state === "rest") rested[0]++; });
    check("elk: the rest lasts 3 seconds, then it goes back to grazing", Math.abs(secs(rested[0]) - ELK.restTime) < 0.3 && elk.state !== "rest" && elk.state !== "charge", `${secs(rested[0]).toFixed(2)} s`);
  }
  {
    // a charge in the open at nobody: about 4 blocks along one line
    const {player, ctx, mobs, elk} = corner(); step(mobs, elk, ctx);
    runUntil(mobs, elk, ctx, () => elk.state === "charge"); const from = {x: elk.body.x, z: elk.body.z}; player.z += 6; // you step aside as it commits: the lane is fixed
    let far = 0, headings = new Set(); run(mobs, elk, ctx, 60, () => { far = Math.max(far, hdist(elk.body, from)); if (elk.state === "charge") headings.add(elk.dir.toFixed(3)); });
    check("elk: stepping aside as the charge starts makes it miss (a committed line)", mobs.log.hurts.length === 0 && headings.size === 1);
    check("elk: the charge runs about 4 blocks (3.3 to 4.7)", far > 4 - RUN_SLACK && far < 4 + RUN_SLACK, `${far.toFixed(2)} blocks`);
  }
  {
    const {player, ctx, mobs, elk} = corner(); step(mobs, elk, ctx); player.x = 7; run(mobs, elk, ctx, 10);
    check("elk: backing off beyond 3.5 blocks drops the flare", elk.state !== "flare" && elk.tell === 0 && mobs.log.hurts.length === 0);
  }
  {
    const world = makeWorld(), player = makePlayer(2.65, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), elk = spawn(mobs, "ember_elk", 0.85, 0, 0.5);
    run(mobs, elk, ctx, MIN_STEPS);
    check("elk: in the open, with you 1.8 blocks off and a free cell behind it, it stays calm (200 steps)", elk.state !== "flare" && elk.state !== "charge" && mobs.log.hurts.length === 0, elk.state);
    elk.provoked = 10; elk.fleeTimer = 6; elk.fleeFrom = {x: 2.65, z: 0.5}; step(mobs, elk, ctx);
    check("elk: hit, even in the open, it flares first", elk.state === "flare");
    check("elk: a cornered elk that is not near you does nothing (player 30 blocks off)", (() => { const c = corner(); c.player.x = FAR; run(c.mobs, c.elk, c.ctx, 40); return c.elk.state !== "flare"; })());
  }
  {
    const world = makeWorld(), player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), mobs = makeMobs(world, player);
    const herd = [0, 1, 2, 3].map(i => spawn(mobs, "ember_elk", 0.5 + i * 2, 0, 0.5, 1));
    for (const e of herd) run(mobs, e, ctx, MIN_STEPS);
    check("elk: a herd grazes for 200 steps without trouble and stays together", herd.every(e => ["graze", "walk", "idle"].includes(e.state)) && herd.every(e => hdist(e.body, herd[0].body) < 14));
    ctx.playerSpeed = 3; player.x = herd[0].body.x + 3; step(mobs, herd[0], ctx);
    check("elk: a fast approach makes it run and the herd follows", herd[0].state === "flee");
  }
  {
    // lava to the east: a walk that keeps pointing at it stops at the margin; a charge at it stops short
    const world = makeWorld(); lavaFrom(world, LAVA_X);
    const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), mobs = makeMobs(world, player), elk = spawn(mobs, "ember_elk", 4.5, 0, 0.5);
    let maxX = 0; run(mobs, elk, ctx, 600, () => { if (elk.state === "graze" || elk.state === "walk") { elk.dir = EAST; elk.state = "walk"; elk.timer = 1; } maxX = Math.max(maxX, elk.body.x); });
    check("elk: walking at lava all the time, it stays 3 blocks from the edge", maxX > 5 && LAVA_X - maxX >= LAVA_MARGIN - 0.1, `closest ${(LAVA_X - maxX).toFixed(2)} blocks`);
    const w2 = makeWorld(); lavaFrom(w2, LAVA_X); fill(w2, [5, 0, -2], [8, 0, 3], STONE); // a stone ledge for you beside the pool
    const p2 = makePlayer(8.5, 1, 0.5), c2 = makeCtx(p2), m2 = makeMobs(w2, p2), e2 = spawn(m2, "ember_elk", 6.0, 0, 0.5);
    e2.provoked = 10; e2.fleeTimer = 6; e2.fleeFrom = {x: 6, z: 3}; runUntil(m2, e2, c2, () => e2.state === "charge", 40);
    run(m2, e2, c2, 60);
    check("elk: a charge toward lava ends at once and never goes in (it rests, nobody hurt, still 2 blocks from the edge)", m2.log.hurts.length === 0 && e2.state !== "charge" && LAVA_X - e2.body.x >= 2, `x ${e2.body.x.toFixed(2)} ${e2.state}`);
  }
  {
    const by = rowsByKind(REACTIONS), has = (watcher, seen, within) => (by.get(watcher) ?? []).some(r => r.seen === seen && r.within === within && r.act === "flee");
    check("rows: elk and moths flee loud sounds within 24", has("ember_elk", "loud", 24) && has("lily_moth", "loud", 24));
  }
}

/* ---------- the slag grub ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player);
  const grub = spawn(mobs, "slag_grub", 0.5, 0, 0.5);
  run(mobs, grub, ctx, 5);
  const rubble = dropItem(mobs, "rubble", 3.5, 0.5), stick = dropItem(mobs, "stick", 0.5, 3.5), farRubble = dropItem(mobs, "rubble", 7.5, 0.5, 5), fresh = dropItem(mobs, "rubble", -2.5, -2.5, 0.1);
  run(mobs, grub, ctx, 20);
  check("grub: rubble that just dropped (0.1 s on the ground) is left alone for now", mobs.hooks.drops.list.includes(fresh));
  fresh.age = 1; mobs.hooks.drops.list.splice(mobs.hooks.drops.list.indexOf(fresh), 1);
  let ate = -1, at = null, dropped = null; const t0 = mobs.time;
  run(mobs, grub, ctx, 400, i => {
    if (ate < 0 && !mobs.hooks.drops.list.includes(rubble)) { ate = i; at = {x: grub.body.x, z: grub.body.z, t: mobs.time}; }
    if (!dropped && mobs.log.drops.length) dropped = {x: grub.body.x, z: grub.body.z};
  });
  check("grub: it crawls to the rubble 3 blocks off and eats it (the item entity is removed)", ate >= 0 && !mobs.hooks.drops.list.includes(rubble), `after ${(at?.t - t0).toFixed(1)} s`);
  check("grub: it ate from within 0.5 blocks of the item", at && Math.hypot(3.5 - at.x, 0.5 - at.z) <= GRUB.reach + 0.1, at ? Math.hypot(3.5 - at.x, 0.5 - at.z).toFixed(2) : "");
  check("grub: it leaves the stick and the rubble 7 blocks away", mobs.hooks.drops.list.includes(stick) && mobs.hooks.drops.list.includes(farRubble));
  check("grub: eating makes a munch sound and it stays still, head chewing", sounded(mobs, "ug_grub_munch").length >= 1);
  const nugget = mobs.log.drops.filter(d => d.key === "slag_nugget");
  check("grub: one slag nugget drops at its feet, inside the same minute, with a plop", nugget.length === 1 && nugget[0].n === 1 && nugget[0].t - at.t >= GRUB.digest - DT && nugget[0].t - at.t < 60 && hdist(nugget[0], dropped) < 0.1 && sounded(mobs, "ug_nugget_plop").length === 1,
    nugget[0] ? `${(nugget[0].t - at.t).toFixed(1)} s after the swallow` : "no nugget");
  check("grub: it never hurts anyone", mobs.log.hurts.length === 0 && !D("slag_grub").hostile);
  // two items, two nuggets; a killed grub gives back what it digests
  const m2 = makeMobs(world, player), g2 = spawn(m2, "slag_grub", 0.5, 0, 0.5);
  dropItem(m2, "rubble", 1.5, 0.5); dropItem(m2, "rubble", 0.5, 1.5); run(m2, g2, ctx, 600);
  check("grub: two rubble items make two nuggets", m2.log.drops.filter(d => d.key === "slag_nugget").reduce((n, d) => n + d.n, 0) === 2);
  const m3 = makeMobs(world, player), g3 = spawn(m3, "slag_grub", 0.5, 0, 0.5); dropItem(m3, "rubble", 1.0, 0.5); runUntil(m3, g3, ctx, () => g3.bst.belly?.length > 0);
  KEYS.slag_grub.death(m3, g3);
  check("grub: killed while digesting, it drops the nugget it holds", m3.log.drops.filter(d => d.key === "slag_nugget").length === 1);
  // rubble beyond 4 blocks is not seen; picked up first; frightened
  const m4 = makeMobs(world, player), g4 = spawn(m4, "slag_grub", 0.5, 0, 0.5); const far = dropItem(m4, "rubble", 5.2, 0.5); run(m4, g4, ctx, MIN_STEPS);
  check("grub: rubble 4.7 blocks away is not seen (it stays; the grub has not crawled to it)", m4.hooks.drops.list.includes(far) && g4.state !== "crawl" && g4.body.x < 4);
  const m5 = makeMobs(world, player), g5 = spawn(m5, "slag_grub", 0.5, 0, 0.5); const gone = dropItem(m5, "rubble", 3.5, 0.5); run(m5, g5, ctx, 3); m5.hooks.drops.list.length = 0; run(m5, g5, ctx, 40);
  check("grub: rubble picked up by someone else first is let go", g5.bst.target === null && m5.log.drops.length === 0 && gone);
  const m6 = makeMobs(world, player), g6 = spawn(m6, "slag_grub", 0.5, 0, 0.5); const keep = dropItem(m6, "rubble", 1.5, 0.5); g6.provoked = 10; g6.fleeTimer = 6; g6.fleeFrom = {x: 3, z: 0.5}; run(m6, g6, ctx, 40);
  check("grub: hit or scared, it runs from the adder and leaves the rubble", g6.state === "flee" && m6.hooks.drops.list.includes(keep) && g6.body.x < 0.5, `${g6.state} x ${g6.body.x.toFixed(2)}`);
  // rubble in lava's margin: it does not crawl in; pressure test
  const lw = makeWorld(); lavaFrom(lw, LAVA_X);
  const m7 = makeMobs(lw, player), g7 = spawn(m7, "slag_grub", 4.5, 0, 0.5); const bait = dropItem(m7, "rubble", 8.2, 0.5); // 3.8 blocks from the grub, 0.8 from the lava
  let maxX = 0; run(m7, g7, ctx, 800, () => { maxX = Math.max(maxX, g7.body.x); });
  check("grub: rubble 0.8 blocks from lava is not worth it: it stops 3 blocks from the edge and leaves it", m7.hooks.drops.list.includes(bait) && LAVA_X - maxX >= LAVA_MARGIN - 0.1, `closest ${(LAVA_X - maxX).toFixed(2)}`);
  const lw2 = makeWorld(); lavaFrom(lw2, LAVA_X);
  const m8 = makeMobs(lw2, player), g8 = spawn(m8, "slag_grub", 4.5, 0, 0.5); let maxX2 = 0;
  run(m8, g8, ctx, 600, () => { if (g8.state === "graze" || g8.state === "walk") { g8.dir = EAST; g8.state = "walk"; g8.timer = 1; } maxX2 = Math.max(maxX2, g8.body.x); });
  check("grub: walking at lava all the time, it stays 3 blocks from the edge", maxX2 > 5 && LAVA_X - maxX2 >= LAVA_MARGIN - 0.1, `closest ${(LAVA_X - maxX2).toFixed(2)}`);
  const by = rowsByKind(REACTIONS);
  check("rows: grubs flee a column adder within 6", (by.get("slag_grub") ?? []).some(r => r.seen === "column_adder" && r.within === 6 && r.act === "flee"));
}

/* ---------- the column adder ---------- */
{
  /** Command. An adder lying at the origin and the player `px` blocks east of it. */
  const adderAt = (px, world = makeWorld()) => {
    const player = makePlayer(px, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), adder = spawn(mobs, "column_adder", 0.5, 0, 0.5);
    return {world, player, ctx, mobs, adder};
  };
  {
    const {ctx, mobs, adder} = adderAt(FAR); run(mobs, adder, ctx, MIN_STEPS);
    check("adder: with nobody near it lies still (200 steps, no sound, no move)", adder.state === "lie" && hdist(adder.body, {x: 0.5, z: 0.5}) < 0.05 && mobs.log.hurts.length === 0 && mobs.log.sounds.length === 0);
    const out = adderAt(5); run(out.mobs, out.adder, out.ctx, MIN_STEPS);
    check("adder: you 4.5 blocks off do not wake it", out.adder.state === "lie" && out.mobs.log.hurts.length === 0);
    const dead = adderAt(2); dead.player.dead = true; run(dead.mobs, dead.adder, dead.ctx, 20);
    check("adder: a dead player does not wake it", dead.adder.state === "lie");
    const above = adderAt(2); above.player.y = 5; run(above.mobs, above.adder, above.ctx, 20);
    check("adder: you on a column top 5 blocks up do not wake it", above.adder.state === "lie");
  }
  {
    const {player, ctx, mobs, adder} = adderAt(3);
    check("adder: you at 3.0 blocks (within 3.5) wake it: the hood flares and it hisses", (step(mobs, adder, ctx), adder.state === "flare" && sounded(mobs, "ug_adder_hiss").length === 1 && adder.tell === ADDER.tell));
    const t0 = mobs.time - DT, hoods = [], midTell = [];
    run(mobs, adder, ctx, 8, () => { midTell.push(adder.state); hoods.push(poseOf("column_adder", adder).calls.hoodR[1]); });
    check("adder: through the tell it holds still and the hood opens wider and wider", midTell.every(s => s === "flare") && Math.hypot(adder.body.vx, adder.body.vz) < 0.5 && hoods.every((h, i) => i === 0 || h > hoods[i - 1]) && hoods.at(-1) > 0.3);
    runUntil(mobs, adder, ctx, () => mobs.log.hurts.length > 0);
    const hurt = mobs.log.hurts[0];
    check("adder: the strike hurts you for 5 with knock, after at least 0.8 s of hiss", hurt?.amount === 5 && hurt.tag === "column_adder" && hurt.knock > 0 && hurt.t - t0 >= TELL_MIN - DT, `${(hurt?.t - t0).toFixed(2)} s`);
    check("adder: the strike sounds, and it is a loud sound the herds hear", sounded(mobs, "ug_adder_strike").length === 1 && UNDERGROUND_LOUD.ug_adder_strike === 16);
    run(mobs, adder, ctx, 2);
    check("adder: after the strike it goes back to where it lay", adder.state === "retreat");
    runUntil(mobs, adder, ctx, () => adder.state === "rest"); const back = hdist(adder.body, {x: 0.5, z: 0.5}); let restSteps = 0;
    while (adder.state === "rest" && restSteps < 1000) { restSteps++; step(mobs, adder, ctx); }
    const rested = [restSteps];
    check("adder: it is back at its spot (within 0.4) when the rest starts, and rests for 3 seconds with its guard down", back <= ADDER.nest + 0.1 && Math.abs(secs(rested[0]) - ADDER.restTime) < 0.3 && KEYS.column_adder.hurt({state: "rest"}, 10) > 10 && KEYS.column_adder.hurt({state: "lie"}, 10) === 10,
      `back ${back.toFixed(2)} rest ${secs(rested[0]).toFixed(2)} s`);
    player.x = FAR; run(mobs, adder, ctx, 5);
    check("adder: when you are gone it lies still again", adder.state === "lie");
  }
  {
    // a lunge at nobody: about 2 blocks along one line
    const {player, ctx, mobs, adder} = adderAt(3); runUntil(mobs, adder, ctx, () => adder.state === "strike"); const from = {x: adder.body.x, z: adder.body.z}; player.z += 6;
    let far = 0; const headings = new Set(); run(mobs, adder, ctx, 40, () => { far = Math.max(far, hdist(adder.body, from)); if (adder.state === "strike") headings.add(adder.dir.toFixed(3)); });
    check("adder: stepping aside as it strikes makes it miss (a committed line)", mobs.log.hurts.length === 0 && headings.size === 1);
    check("adder: the lunge is about 2 blocks (1.3 to 2.7)", far > 2 - RUN_SLACK && far < 2 + RUN_SLACK, `${far.toFixed(2)} blocks`);
  }
  {
    const {player, ctx, mobs, adder} = adderAt(3); step(mobs, adder, ctx); player.x = 6; run(mobs, adder, ctx, 10);
    check("adder: backing off beyond 4.5 blocks drops the hiss", adder.state === "lie" && adder.tell === 0 && mobs.log.hurts.length === 0);
    const edge = adderAt(3.45); step(edge.mobs, edge.adder, edge.ctx); runUntil(edge.mobs, edge.adder, edge.ctx, () => edge.mobs.log.hurts.length > 0);
    check("adder: you at the edge of its range (3.45 blocks), standing still, are still reached by the strike", edge.mobs.log.hurts.length === 1);
  }
  {
    // lava: the adder lies 3.5 blocks from lava; a strike toward it ends at once
    const world = makeWorld(); lavaFrom(world, 8);
    const player = makePlayer(7, 0, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), adder = spawn(mobs, "column_adder", 5.0, 0, 0.5);
    run(mobs, adder, ctx, 60);
    check("adder: a strike toward lava 3 blocks away stops at once (nobody hurt, it never goes nearer the lava)", mobs.log.hurts.length === 0 && adder.body.x < 5.3 && sounded(mobs, "ug_adder_hiss").length >= 1, `x ${adder.body.x.toFixed(2)}`);
  }
}

/* ---------- sounds ---------- */
{
  const ids = new Map(), voiceCalls = [];
  const sfx = (name, play, wet) => ids.set(name, {play, wet});
  const voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, (v, o) => voiceCalls.push([n, o])]));
  registerBasaltSfx(sfx, voices);
  check("sounds: seven ids, all start with ug_", ids.size === 7 && [...ids.keys()].every(n => n.startsWith("ug_")), [...ids.keys()].join());
  let threw = false; try { for (const {play} of ids.values()) play({r: lo => lo, rand: () => 0.5}); } catch (e) { threw = true; console.log(e.stack); }
  check("sounds: every sound builds its voices without throwing", !threw && voiceCalls.length >= ids.size);
  const used = new Set();
  for (const file of ["orchard.js", "hall.js"]) for (const [, id] of fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8").matchAll(/"(ug_[a-z_]+)"/g)) used.add(id);
  check("sounds: every ug_ id the kinds use is defined", [...used].every(id => ids.has(id)), [...used].filter(id => !ids.has(id)).join());
  check("sounds: every sound defined is used by a kind", [...ids.keys()].every(id => used.has(id)), [...ids.keys()].filter(id => !used.has(id)).join());
  check("sounds: the loud ids of this file are defined", ids.has("ug_elk_charge") && ids.has("ug_adder_strike"));
}

/* ---------- reaction rows ---------- */
{
  check("rows: they are in the game's table", UNDERGROUND_REACTIONS.every(r => REACTIONS.includes(r)));
  check("rows: chance, cooldown and distance are numbers", UNDERGROUND_REACTIONS.every(r => r.chance > 0 && r.chance <= 1 && r.cooldown > 0 && r.within > 0));
  const known = new Set([...Object.keys(KEYS), "loud"]);
  const ours = UNDERGROUND_REACTIONS.filter(r => r.watcher.some(w => w in KEYS));
  check("rows: the rows of these kinds name only these kinds, or loud", ours.length === 2 && ours.every(r => r.watcher.every(w => known.has(w)) && known.has(r.seen)));
}

/* ---------- every kind: anim in every state of its AI ---------- */
{
  const states = {lily_moth: ["drift", "hover", "flee"], ember_elk: ["graze", "walk", "flee", "flare", "charge", "rest"], slag_grub: ["graze", "walk", "flee", "crawl", "eat"], column_adder: ["lie", "flare", "strike", "retreat", "rest"]};
  let threw = null;
  for (const [key, list] of Object.entries(states)) for (const state of list) {
    const m = spawn(makeMobs(makeWorld(), makePlayer(0, 0, 0)), key, 0, 1, 0); m.state = state; m.timer = 0.5; m.tell = 0.5; m.tellMax = 1; m.speedNow = 1;
    try { poseOf(key, m); } catch (e) { threw = `${key}/${state}: ${e.message}`; }
  }
  check("anim: every state of every kind poses without throwing", threw === null, threw ?? "");
}

console.log(failed ? `${failed} checks FAILED` : "all Ember Orchard and Column Hall kind checks passed");
process.exit(failed ? 1 : 0);
