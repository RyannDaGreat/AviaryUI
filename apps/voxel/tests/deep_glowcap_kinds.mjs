// Checks of the creatures of the Moon Meadow and the Hanging Caps (bestiary/underground/meadow.js, hanging.js, sounds_glowcap.js, reactions.js, and the shear use of
// farm/uses.js + farm/care.js) with the real registry, kit and physics, on small fake worlds and a fake creature manager:
//  - every kind loads (entry() checks the Buddy record), has the numbers of the plan, models bake and animate in every state;
//  - every tell lasts 0.8 s or more, in the constants and as measured from the first sign to the damage (or the catch);
//  - the examples (@example expr // result) of the pure helpers in the two kind files run and give their results;
//  - 200+ simulated steps of every kind's AI without throwing, with the expected state changes: the capback herd grazes, its cap hides while it is shorn, Shears take capwool
//    and the cap regrows after a world day; the hare forages in zigzags and bolts from you within 5 blocks; the owl hunts a hare only in its hours (circle, 0.8 s clack, swoop,
//    the hare is eaten), leaves you alone unless hit, then clacks 0.8 s and swoops (damage 3, a step aside dodges); the sloth drops a moon spore about once a minute; the jelly
//    swells for 1 s, leaps, holds on for 3 s (3 damage in all, slows you), rests 3 s with its guard down;
//  - reaction rows and loud sounds are well formed; every sound id the kinds use is defined in sounds_glowcap.js (or is an existing bst_ sound);
//  - no word of agents/ai_words.txt in the names and notes.
// `drops` name items the lead registers separately (capwool, lumen_resin): they may be missing from items.js here, every other drop must exist.
// Run: node apps/voxel/tests/deep_glowcap_kinds.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {MEADOW_KINDS, CAPBACK, HARE, OWL} from "../src/game/bestiary/underground/meadow.js";
import {HANGING_KINDS, SLOTH, JELLY, SLOW} from "../src/game/bestiary/underground/hanging.js";
import * as meadowModule from "../src/game/bestiary/underground/meadow.js";
import * as hangingModule from "../src/game/bestiary/underground/hanging.js";
import {registerGlowcapSfx} from "../src/game/bestiary/underground/sounds_glowcap.js";
import {UNDERGROUND_REACTIONS, UNDERGROUND_LOUD} from "../src/game/bestiary/underground/reactions.js";
import {REACTIONS, rowsByKind} from "../src/game/alive/reactions.js";
import {drivesOf} from "../src/game/alive/drives.js";
import {USES} from "../src/game/farm/uses.js";
import {shear, tick as farmTick} from "../src/game/farm/care.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {isWaterId} from "../src/game/animals.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

/** The shortest tell of an attack (seconds): the plan's readability rule (agents/plans/underground_biomes.md 5.6). */
const TELL_MIN = 0.8;
/** Items the lead registers in items.js separately; a drop naming one of them may be missing from the registry here. */
const PENDING_ITEMS = ["capwool", "lumen_resin"];
/** Simulation: seconds per step, and the least number of steps of every AI run. */
const DT = 0.05, MIN_STEPS = 200;
const KEYS = {...MEADOW_KINDS, ...HANGING_KINDS};
/** Where the player stands when they are far from everything (still inside the creatures' far-think distance of 36). */
const FAR = 30;
/** Times of day: noon, and a time inside the owl's hunting hours. */
const NOON = 0.25, OWL_HOURS = 0.75;
/** Seconds of one world day (game.js DAY_SECONDS). */
const WORLD_DAY = 720;
/** Seconds of game time of a run of n steps. */
const secs = n => n * DT;

/* a fixed random sequence, so a run gives the same result every time */
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* ---------- loading: kinds, plan numbers, drops ---------- */
check("kind keys", Object.keys(MEADOW_KINDS).join() === "capback,glow_hare,dusk_owl" && Object.keys(HANGING_KINDS).join() === "hang_sloth,cap_jelly");
for (const [key, k] of Object.entries(KEYS)) {
  let ok = true; try { validBuddy(k.def.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: Buddy record valid, an AI and a model`, ok && typeof k.ai === "function" && typeof k.model === "function");
  for (const [item, lo, hi, chance] of k.def.drops) {
    check(`${key}: drop ${item}`, lo >= 1 && hi >= lo && chance > 0 && chance <= 1 && (ITEM[item] !== undefined || PENDING_ITEMS.includes(item)), ITEM[item] === undefined ? "(item not registered yet)" : "");
  }
  for (const s of Object.values(k.def.snd)) check(`${key}: sound ${s}`, s.startsWith("ug_") || s.startsWith("bst_"));
}
const D = k => KEYS[k].def, drops = (k, item) => D(k).drops.find(([key]) => key === item);
check("capback: 1.0 x 1.3, a herd of 4-8, passive, drops chop 1-2 and capwool 1", D("capback").size.join() === "1,1.3" && D("capback").herd.join() === "4,8" && !D("capback").hostile && D("capback").danger === 0
  && drops("capback", "chop")?.slice(1, 3).join() === "1,2" && drops("capback", "capwool")?.slice(1, 3).join() === "1,1" && D("capback").buddy.element === "grass");
check("glow hare: 0.4, passive, drops chop 1 at 50%", D("glow_hare").size[0] === 0.4 && !D("glow_hare").hostile && drops("glow_hare", "chop")?.join() === "chop,1,1,0.5" && D("glow_hare").buddy.element === "light");
check("dusk owl: 0.9 x 0.8, flies, passive, drops feathers", D("dusk_owl").size.join() === "0.9,0.8" && D("dusk_owl").fly === true && !D("dusk_owl").hostile && drops("dusk_owl", "feather") !== undefined && D("dusk_owl").buddy.element === "air");
check("hang sloth: 0.8 x 0.9, passive, drops chop 1 and moon spore 1 at 50%", D("hang_sloth").size.join() === "0.8,0.9" && !D("hang_sloth").hostile && drops("hang_sloth", "chop")?.slice(1, 3).join() === "1,1"
  && drops("hang_sloth", "moon_spore")?.join() === "moon_spore,1,1,0.5");
check("cap jelly: 0.9 wide, hostile, danger 2, drops lumen resin 1-2 and jelly 1 at 50%", D("cap_jelly").size[0] === 0.9 && D("cap_jelly").hostile && D("cap_jelly").danger === 2
  && drops("cap_jelly", "lumen_resin")?.slice(1, 3).join() === "1,2" && drops("cap_jelly", "jelly")?.join() === "jelly,1,1,0.5" && D("cap_jelly").buddy.element === "water");
check("plan numbers: owl looks 14 blocks, hunts 0.7 to 0.9, damage 3; hare bolts within 5; jelly senses 4 blocks and 2.5 high, holds 3 s for 3 damage",
  OWL.seekHare === 14 && OWL.huntFrom === 0.7 && OWL.huntTo === 0.9 && OWL.damage === 3 && HARE.shy === 5 && JELLY.sense === 4 && JELLY.dy === 2.5 && JELLY.hold === 3 && JELLY.damage === 3);
check("the capback joins the farm's dusk drink", drivesOf({kind: "capback", def: D("capback")}).dusk === "drink");

/* ---------- tells ---------- */
check("tell constants are at least 0.8 s", OWL.tell >= TELL_MIN && JELLY.tell >= TELL_MIN, `owl ${OWL.tell} jelly ${JELLY.tell}`);

/* ---------- examples of the pure helpers ---------- */
/** Pure function. Whether two results are the same: numbers within a tolerance, everything else by JSON. */
const same = (a, b) => typeof a === "number" && typeof b === "number" ? near(a, b, 1e-9) : JSON.stringify(a) === JSON.stringify(b);
const SOURCES = [["meadow.js", meadowModule], ["hanging.js", hangingModule]];
const PURE = {"meadow.js": ["capGlow", "zigzag", "huntHours", "orbitHeading", "owlPose"], "hanging.js": ["jellyFactor", "jellyShape", "shareDue"]};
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
  if (["capback", "glow_hare", "cap_jelly"].includes(key)) check(`${key}: has a glow part`, glows.length > 0, glows.join());
}
{
  const owlParts = MEADOW_KINDS.dusk_owl.model({}).map(p => p.name), cap = MEADOW_KINDS.capback.model({}).map(p => p.name);
  check("owl: wings, a head and a jaw to move; capback: a `cap` part to hide", ["wingL", "wingR", "head", "jaw"].every(n => owlParts.includes(n)) && cap.includes("cap"));
}

/* ---------- fakes: worlds, the creature manager, a step ---------- */
const PEAT = ID.dirt;
/**
 * Command. A fake world: `floor` under y 0, air over it, and cells that setBlock changed.
 * @param {number} floor - block id of the floor
 */
function makeWorld(floor = PEAT) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = {minY: -1000, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y < 0 ? floor : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; }};
  return world;
}

/** Command. A fake creature manager on a world, with logs of what the kinds do through the hooks. `player` is the one `ctx.player`. */
function makeMobs(world, player) {
  const log = {sounds: [], hurts: [], pushes: [], particles: 0, drops: [], mobHurts: [], kills: []};
  const mobs = {world, time: 0, list: [], groups: new Map(), log, nextGroup: 1,
    hooks: {
      sound: name => log.sounds.push({name, t: mobs.time}),
      hurtPlayer: (amount, fx, fz, knock, tag) => log.hurts.push({amount, knock, tag, t: mobs.time}),
      pushPlayer: (dx, dz) => { log.pushes.push([dx, dz, mobs.time]); player.x += dx; player.z += dz; },
      particles: {add: () => { log.particles++; }, burst: (pos, rgb, n) => { log.particles += n; }},
      drop: (key, n, x, y, z) => log.drops.push({key, n, x, y, z, t: mobs.time}),
      drops: {list: [], remove: () => {}, spawn: () => {}},
    },
    grid: {nearest: (x, z, r, test, self) => mobs.list.filter(o => o !== self && !o.removed && Math.hypot(o.body.x - x, o.body.z - z) <= r && test(o)).sort((p, q) => Math.hypot(p.body.x - x, p.body.z - z) - Math.hypot(q.body.x - x, q.body.z - z))[0] ?? null},
    hurt: (mob, amount, fx, fz, knock) => { log.mobHurts.push({mob, amount, knock, t: mobs.time}); mob.health -= amount; },
    kill: (mob, eaten) => { log.kills.push({mob, eaten, t: mobs.time}); mob.health = 0; mob.removed = true; },
    remove: m => { m.removed = true; },
  };
  return mobs;
}
let nextId = 1;
/** Command. A fake creature of a kind at a spot, in the shape mobs.js keeps (state "idle", `bst` null until its entry makes it). A group number joins it to a herd. */
function spawn(mobs, key, x, y, z, group) {
  const def = KEYS[key].def;
  const m = {kind: key, def, id: nextId++, body: {x, y, z, w: def.size[0], h: def.size[1], vx: 0, vy: 0, vz: 0, onGround: false, hitWall: false}, state: "idle", timer: 0, tell: 0, tellMax: 0, cooldown: 0, provoked: 0,
    fleeTimer: 0, fleeFrom: null, age: 0, bst: null, home: [x, z], group, yaw: 0, dir: 0, speedNow: 0, health: def.health, removed: false, spots: {shelter: null, bed: null}, goalSpot: null};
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
const makeCtx = (player, playerSpeed = 0, timeOfDay = NOON) => ({player, timeOfDay, day: 1, lamp: 0, playerSpeed});
/** Command. Steps a creature `n` times, calling `each(i)` after every step. Returns the creature. */
function run(mobs, m, ctx, n, each) { for (let i = 0; i < n; i++) { step(mobs, m, ctx); each?.(i); } return m; }
/** Command. Steps until `until()` holds (at most `max` steps); returns the steps made, or -1. */
function runUntil(mobs, m, ctx, until, max = 600) { for (let i = 0; i < max; i++) { step(mobs, m, ctx); if (until()) return i + 1; } return -1; }
const sounded = (mobs, name) => mobs.log.sounds.filter(s => s.name === name);
/** Command. A creature's pose in its state: anim runs with fake parts. */
const poseOf = (key, m) => { m.bst ??= {}; const pose = fakePose(m); KEYS[key].anim?.(m, pose); return pose; };
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- the capback ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player);
  const herd = [0, 1, 2, 3].map(i => spawn(mobs, "capback", 0.5 + i, 0, 0.5, 1));
  for (const c of herd) run(mobs, c, ctx, MIN_STEPS);
  check("capback: a herd grazes for 200 steps without trouble and stays together", herd.every(c => ["graze", "walk", "idle"].includes(c.state)) && herd.every(c => hdist(c.body, herd[0].body) < 14) && mobs.log.hurts.length === 0);
  ctx.playerSpeed = 3; player.x = herd[0].body.x + 3; player.z = herd[0].body.z; step(mobs, herd[0], ctx);
  check("capback: a fast approach makes it run and the herd follows", herd[0].state === "flee");
  ctx.playerSpeed = 0;
  // the cap: shown while it has wool, hidden while it is shorn, snips when it is sheared
  const c = herd[1]; c.shorn = false; player.x = FAR;
  check("capback: its cap shows and glows while it has wool", poseOf("capback", c).P.cap.visible === true);
  step(mobs, c, ctx); const before = sounded(mobs, "ug_capback_snip").length;
  c.shorn = true; step(mobs, c, ctx);
  check("capback: shorn, the cap goes bald (hidden) and it snips once", poseOf("capback", c).P.cap.visible === false && sounded(mobs, "ug_capback_snip").length === before + 1);
  run(mobs, c, ctx, 20);
  check("capback: the snip is not repeated while it stays shorn", sounded(mobs, "ug_capback_snip").length === before + 1);
  c.shorn = false;
  check("capback: when the wool is back the cap shows again", poseOf("capback", c).P.cap.visible === true);
  const loaded = spawn(mobs, "capback", 5.5, 0, 5.5); loaded.shorn = true; run(mobs, loaded, ctx, 5);
  check("capback: one that is loaded already bald does not snip", sounded(mobs, "ug_capback_snip").length === before + 1);
}
/* the shear use: farm/uses.js and farm/care.js, with a fake farm */
{
  check("shear: USES.capback gives capwool and regrows after one world day", USES.capback?.shear === "capwool" && USES.capback.regrow.join() === `${WORLD_DAY},${WORLD_DAY}`);
  const player = makePlayer(FAR, 0, 0), mobs = makeMobs(makeWorld(), player), cap = spawn(mobs, "capback", 0.5, 0, 0.5), said = [], dropped = [], worn = [];
  cap.variant = {}; cap.model = {parts: {}}; cap.name = undefined;
  const farm = {g: {mobs, say: t => said.push(t), drop: (...a) => dropped.push(a), sound: () => {}, interact: {wearHeld: n => worn.push(n)}}, own: () => {}};
  check("shear: no Shears in hand, nothing happens", shear(farm, cap, undefined) === false && !cap.shorn);
  check("shear: Shears take capwool (1 to 3), the cap goes bald, no kill", shear(farm, cap, {key: "shears"}) === true && cap.shorn === true && dropped.length === 1 && dropped[0][0] === "capwool" && dropped[0][1] >= 1 && dropped[0][1] <= 3 && cap.health === D("capback").health);
  check("shear: shearing twice says it has no wool", shear(farm, cap, {key: "shears"}) === true && dropped.length === 1 && said.some(t => t.includes("no wool")));
  mobs.time += WORLD_DAY - 1; farmTick(farm);
  check("shear: a world day less one second later it is still bald", cap.shorn === true);
  mobs.time += 2; farmTick(farm);
  check("shear: one world day later the cap is back", cap.shorn === false);
}

/* ---------- the glow hare ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), world = makeWorld(), mobs = makeMobs(world, player), hare = spawn(mobs, "glow_hare", 0.5, 0, 0.5);
  const side = [], states = new Set(); let hopped = false;
  run(mobs, hare, ctx, 400, () => {
    states.add(hare.state); if (hare.body.vy > 1) hopped = true;
    if (hare.state === "forage" && hare.speedNow > 0.5) { let d = Math.atan2(-hare.body.vx, -hare.body.vz) - hare.dir; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > 0.1) side.push(Math.sign(d)); }
  });
  check("hare: calm, it forages in legs and pauses (states forage and graze) and makes no sound", states.has("forage") && states.has("graze") && mobs.log.sounds.length === 0 && mobs.log.hurts.length === 0, [...states].join());
  check("hare: a leg weaves to both sides (a zigzag)", side.includes(1) && side.includes(-1), `${side.filter(s => s > 0).length} left, ${side.filter(s => s < 0).length} right`);
  check("hare: it hops while it moves", hopped);
  check("hare: it stays near home (within 8 blocks and a leg)", hdist(hare.body, {x: 0.5, z: 0.5}) < 14, hdist(hare.body, {x: 0.5, z: 0.5}).toFixed(1));
  // bolts from you within 5 blocks, even when you stand still
  const w2 = makeWorld(), p2 = makePlayer(3.5, 0, 0.5), c2 = makeCtx(p2), m2 = makeMobs(w2, p2), h2 = spawn(m2, "glow_hare", 0.5, 0, 0.5);
  const d0 = hdist(h2.body, p2); run(m2, h2, c2, 30);
  check("hare: you stand still 3 blocks off (within 5): it bolts, thumps once and gets away from you", h2.state === "flee" && sounded(m2, "ug_hare_thump").length === 1 && hdist(h2.body, p2) > d0 + 1, `${d0.toFixed(1)} -> ${hdist(h2.body, p2).toFixed(1)}`);
  const w3 = makeWorld(), p3 = makePlayer(7.5, 0, 0.5), c3 = makeCtx(p3), m3 = makeMobs(w3, p3), h3 = spawn(m3, "glow_hare", 0.5, 0, 0.5);
  run(m3, h3, c3, 60);
  check("hare: you 7 blocks off (beyond 5) do not make it bolt", sounded(m3, "ug_hare_thump").length === 0 && h3.state !== "flee");
  // bolts from the owl: the reaction row sets fleeTimer and fleeFrom, the grazer runs
  const w4 = makeWorld(), p4 = makePlayer(FAR, 0, 0), c4 = makeCtx(p4), m4 = makeMobs(w4, p4), h4 = spawn(m4, "glow_hare", 0.5, 0, 0.5);
  h4.fleeTimer = 2.5; h4.fleeFrom = {x: 4, z: 0.5}; run(m4, h4, c4, 20);
  check("hare: a reaction to the owl (fleeTimer, fleeFrom) makes it run away from it", h4.state === "flee" && h4.body.x < 0.5, `${h4.state} x ${h4.body.x.toFixed(2)}`);
  // a flee weaves
  const weave = new Set(); const h5 = spawn(m4, "glow_hare", 0.5, 0, 0.5); h5.fleeFrom = {x: 4, z: 0.5};
  run(m4, h5, c4, 60, () => { h5.fleeTimer = 2.5; weave.add(Math.sign(Math.round(h5.body.vz * 10))); });
  check("hare: while bolting it weaves (it does not run in a straight line)", weave.has(1) && weave.has(-1), [...weave].join());
}

/* ---------- the dusk owl ---------- */
{
  /** Command. An owl at (0.5, y 6, 0.5), a hare `hareAt` blocks east of it (or none), the player at `px` (default far), at a time of day. */
  const owlWorld = ({hareAt = null, px = FAR, tod = OWL_HOURS} = {}) => {
    const world = makeWorld(), player = makePlayer(px, 0, 0.5), ctx = makeCtx(player, 0, tod), mobs = makeMobs(world, player), owl = spawn(mobs, "dusk_owl", 0.5, 6, 0.5);
    const hare = hareAt === null ? null : spawn(mobs, "glow_hare", 0.5 + hareAt, 0, 0.5);
    return {world, player, ctx, mobs, owl, hare};
  };
  {
    const {ctx, mobs, owl} = owlWorld({tod: NOON}); const alt = [];
    run(mobs, owl, ctx, 400, () => alt.push(owl.body.y));
    const mean = alt.reduce((s, v) => s + v, 0) / alt.length;
    check("owl: alone it glides over the floor at 5 to 8 blocks (400 steps), quiet", mean > 4 && mean < 9.5 && mobs.log.sounds.length === 0 && mobs.log.hurts.length === 0, `mean height ${mean.toFixed(1)}`);
    check("owl: it flies slowly (cruise 2 blocks per second at the most)", Math.hypot(owl.body.vx, owl.body.vz) < OWL.speed + 0.3);
  }
  {
    const {ctx, mobs, owl, hare} = owlWorld({hareAt: 8, tod: NOON}); run(mobs, owl, ctx, MIN_STEPS * 2);
    check("owl: at noon it leaves a hare 8 blocks off alone (400 steps)", mobs.log.kills.length === 0 && owl.state !== "circle" && owl.state !== "tell" && owl.state !== "swoop" && hare.health === D("glow_hare").health);
  }
  {
    const {ctx, mobs, owl, hare} = owlWorld({hareAt: 20, tod: OWL_HOURS}); run(mobs, owl, ctx, MIN_STEPS * 2);
    check("owl: in its hours a hare 20 blocks off (beyond 14) is not hunted", mobs.log.kills.length === 0 && owl.state !== "circle" && hare.health > 0);
  }
  {
    const {ctx, mobs, owl, hare} = owlWorld({hareAt: 8, tod: OWL_HOURS});
    runUntil(mobs, owl, ctx, () => owl.state === "circle");
    check("owl: in its hours it circles a hare 8 blocks off", owl.state === "circle" && owl.bst.prey === hare);
    const radii = []; run(mobs, owl, ctx, Math.floor(OWL.circle / DT) - 5, () => radii.push(hdist(owl.body, hare.body)));
    const angles = []; // how far round the hare it went
    check("owl: it closes to about 4 blocks round the hare while it circles", Math.min(...radii) < OWL.radius + 2.5, `closest ${Math.min(...radii).toFixed(1)}`);
    void angles;
    runUntil(mobs, owl, ctx, () => owl.state === "tell");
    const t0 = mobs.time, clack = sounded(mobs, "ug_owl_clack").length;
    check("owl: then the tell: it stops, clacks its beak (sound, blink of 0.8 s)", owl.state === "tell" && clack >= 1 && owl.tell === OWL.tell);
    const head = [], jaw = [];
    run(mobs, owl, ctx, 12, () => { const pose = poseOf("dusk_owl", owl); head.push(pose.calls.head[1]); jaw.push(pose.calls.jaw[0]); });
    check("owl: through the tell the head swivels and the beak opens and shuts", new Set(head.map(h => h.toFixed(2))).size > 4 && Math.max(...head) > 0.1 && Math.min(...head) < -0.1 && Math.max(...jaw) > 0.2 && Math.min(...jaw) === 0);
    check("owl: through the tell it hangs nearly still", Math.hypot(owl.body.vx, owl.body.vz) < 1.2);
    runUntil(mobs, owl, ctx, () => mobs.log.kills.length > 0);
    const kill = mobs.log.kills[0];
    check("owl: the swoop catches the hare (eaten: no drops), at least 0.8 s after the clack began", kill?.mob === hare && kill.eaten === true && kill.t - t0 >= TELL_MIN - DT, `${(kill?.t - t0).toFixed(2)} s`);
    check("owl: the swoop sounds and is a loud sound the herds hear", sounded(mobs, "ug_owl_swoop").length === 1 && UNDERGROUND_LOUD.ug_owl_swoop === 16);
    step(mobs, owl, ctx);
    check("owl: afterwards it climbs away and does not hunt again at once", owl.state === "recover" && owl.bst.cool > 0 && mobs.log.hurts.length === 0);
    run(mobs, owl, ctx, Math.ceil(OWL.recover / DT) + 5);
    check("owl: then it glides again", owl.state === "glide");
  }
  {
    // you are close and still: it ignores you at dusk and at noon
    for (const tod of [NOON, OWL_HOURS]) {
      const {ctx, mobs, owl, player} = owlWorld({px: 2.5, tod}); player.y = 5; run(mobs, owl, ctx, MIN_STEPS * 2);
      check(`owl: you 2 blocks off, at ${tod}, it does not care (400 steps: no tell, no damage)`, mobs.log.hurts.length === 0 && owl.state !== "tell" && owl.state !== "swoop" && sounded(mobs, "ug_owl_clack").length === 0);
    }
  }
  {
    // hit: it clacks 0.8 s and swoops at you
    const {ctx, mobs, owl, player} = owlWorld({px: 5.5, tod: NOON}); player.y = 0; run(mobs, owl, ctx, 10);
    const t0 = mobs.time; owl.provoked = 10; step(mobs, owl, ctx);
    check("owl: hit, it makes the tell (clack, blink of 0.8 s)", owl.state === "tell" && sounded(mobs, "ug_owl_clack").length === 1 && owl.tell === OWL.tell && owl.bst.prey === "player");
    runUntil(mobs, owl, ctx, () => mobs.log.hurts.length > 0);
    const hurt = mobs.log.hurts[0];
    check("owl: the swoop hurts you for 3 with knock, after at least 0.8 s", hurt?.amount === 3 && hurt.tag === "dusk_owl" && hurt.knock > 0 && hurt.t - t0 >= TELL_MIN, `${(hurt?.t - t0).toFixed(2)} s`);
    step(mobs, owl, ctx);
    check("owl: after the blow it climbs away (recover) and rests from hunting", owl.state === "recover" && owl.bst.cool > 0);
    run(mobs, owl, ctx, Math.ceil((OWL.recover + OWL.cooldown) / DT) + 10);
    check("owl: it does not swoop twice without a new hit", mobs.log.hurts.length === 1);
    owl.provoked = 10; run(mobs, owl, ctx, Math.ceil(OWL.tell / DT) + 3);
    check("owl: a new hit after it has rested starts the tell again", sounded(mobs, "ug_owl_clack").length === 2);
  }
  {
    // stepping aside as the swoop starts makes it miss (a committed line)
    const {ctx, mobs, owl, player} = owlWorld({px: 5.5, tod: NOON}); player.y = 0; owl.provoked = 10; step(mobs, owl, ctx);
    runUntil(mobs, owl, ctx, () => owl.state === "swoop"); player.z += 5;
    run(mobs, owl, ctx, 60);
    check("owl: stepping aside as the swoop starts makes it miss", mobs.log.hurts.length === 0 && owl.state !== "swoop", owl.state);
  }
  {
    const {ctx, mobs, owl, player} = owlWorld({px: 5.5, tod: NOON}); player.y = 0; owl.provoked = 10; step(mobs, owl, ctx); player.dead = true; step(mobs, owl, ctx);
    check("owl: a dead player ends the tell", owl.state !== "tell" && mobs.log.hurts.length === 0 && owl.tell === 0);
  }
  {
    // a hare that is gone ends the circle
    const {ctx, mobs, owl, hare} = owlWorld({hareAt: 8, tod: OWL_HOURS}); runUntil(mobs, owl, ctx, () => owl.state === "circle"); hare.removed = true; step(mobs, owl, ctx);
    check("owl: when the hare is gone the circle ends", owl.state !== "circle");
  }
}

/* ---------- the hang sloth ---------- */
{
  const player = makePlayer(FAR, 0, 0), ctx = makeCtx(player), mobs = makeMobs(makeWorld(), player), sloth = spawn(mobs, "hang_sloth", 0.5, 0, 0.5), states = [];
  run(mobs, sloth, ctx, 3000, () => states.push(sloth.state));
  const piles = mobs.log.drops.filter(d => d.key === "moon_spore");
  check("sloth: in 150 s it drops 2 to 4 spore piles (about one a minute), one moon spore each, at its feet", piles.length >= 2 && piles.length <= 4 && piles.every(d => d.n === 1 && d.y < 0.5), `${piles.length} piles`);
  check("sloth: a pile comes with a grunt, and the piles are 45 s or more apart", sounded(mobs, "ug_sloth_grunt").length >= piles.length && piles.every((d, i) => i === 0 || d.t - piles[i - 1].t >= SLOTH.pile[0] - DT), piles.map(d => d.t.toFixed(0)).join());
  const rested = states.filter(s => s === "graze").length / states.length;
  check("sloth: it rests often (grazing or resting more than half the time)", rested > 0.5, `${(rested * 100).toFixed(0)}%`);
  check("sloth: it never hurts anyone and is not hostile", mobs.log.hurts.length === 0 && !D("hang_sloth").hostile);
  // running, it drops nothing
  const m2 = makeMobs(makeWorld(), player), s2 = spawn(m2, "hang_sloth", 0.5, 0, 0.5); s2.bst = {pileT: 0.01}; s2.state = "flee"; s2.fleeTimer = 5; s2.fleeFrom = {x: 3, z: 0.5};
  run(m2, s2, ctx, 3);
  check("sloth: running from something, it drops no pile", m2.log.drops.length === 0);
}

/* ---------- the cap jelly ---------- */
{
  /** Command. A jelly at the origin and the player `at` blocks east of it, `dy` higher. */
  const jellyWorld = (at, dy = 0) => {
    const world = makeWorld(), player = makePlayer(0.5 + at, dy, 0.5), ctx = makeCtx(player), mobs = makeMobs(world, player), jelly = spawn(mobs, "cap_jelly", 0.5, 0, 0.5);
    return {world, player, ctx, mobs, jelly};
  };
  {
    const quiet = [["far (30 blocks)", FAR, 0], ["5 blocks off (beyond 4)", 5, 0], ["3 blocks off but 3 higher (beyond 2.5)", 3, 3]];
    for (const [what, at, dy] of quiet) {
      const {ctx, mobs, jelly} = jellyWorld(at, dy); run(mobs, jelly, ctx, MIN_STEPS);
      check(`jelly: you ${what}: it stays flat on the floor (200 steps, quiet)`, jelly.state === "idle" && mobs.log.hurts.length === 0 && sounded(mobs, "ug_jelly_bulge").length === 0 && Math.hypot(jelly.body.x - 0.5, jelly.body.z - 0.5) < 0.2);
    }
  }
  {
    const {player, ctx, mobs, jelly} = jellyWorld(3);
    const t0 = mobs.time; step(mobs, jelly, ctx);
    check("jelly: you 3 blocks off: it swells (state, sound, blink of 1.0 s)", jelly.state === "bulge" && sounded(mobs, "ug_jelly_bulge").length === 1 && jelly.tell === JELLY.tell);
    const grow = []; run(mobs, jelly, ctx, Math.floor(JELLY.tell / DT) - 3, () => grow.push(poseOf("cap_jelly", jelly).P.body.scale.y));
    check("jelly: through the tell it holds still, swells taller and drips", grow.every((v, i) => i === 0 || v >= grow[i - 1]) && grow[grow.length - 1] > 1.4 && Math.hypot(jelly.body.vx, jelly.body.vz) < 0.5 && sounded(mobs, "ug_jelly_drip").length >= 1);
    runUntil(mobs, jelly, ctx, () => jelly.state === "leap");
    check("jelly: it leaps no sooner than 1.0 s after the first sign, with a sound the herds hear", mobs.time - t0 >= JELLY.tell - DT && sounded(mobs, "ug_jelly_leap").length === 1 && UNDERGROUND_LOUD.ug_jelly_leap === 16, `${(mobs.time - t0).toFixed(2)} s`);
    runUntil(mobs, jelly, ctx, () => jelly.state === "hold");
    const tGrab = mobs.time;
    check("jelly: the leap reaches you and it holds on", jelly.state === "hold" && mobs.log.hurts.length === 0 && hdist(jelly.body, player) < 1.2);
    // you walk away at 3 blocks per second for the hold
    const walker = 3 * DT, from = player.x, real = player; ctx.player = {...real}; mobs.log.pushes.length = 0;
    let walked = 0, netAtEnd = 0, steps = 0;
    while (jelly.state === "hold" && steps < 400) { real.x += walker; walked += walker; ctx.player = {...real}; step(mobs, jelly, ctx); steps++; netAtEnd = real.x - from; }
    const held = mobs.time - tGrab, tRest = mobs.time;
    check("jelly: it holds on for 3 s", held >= JELLY.hold - 2 * DT && held <= JELLY.hold + 3 * DT, `${held.toFixed(2)} s`);
    const total = mobs.log.hurts.reduce((s, h) => s + h.amount, 0);
    check("jelly: the hold deals 3 damage in all, in 3 equal shares, tagged, no knock", total === JELLY.damage && mobs.log.hurts.length === JELLY.ticks && mobs.log.hurts.every(h => h.tag === "cap_jelly" && h.knock === 0), mobs.log.hurts.map(h => `${h.amount}@${(h.t - t0).toFixed(1)}`).join());
    check("jelly: the first damage comes after the 1.0 s tell", mobs.log.hurts[0].t - t0 >= JELLY.tell);
    const share = netAtEnd / walked;
    check("jelly: held, you move at about half speed (pushed back half of each step)", share > 0.35 && share < 0.65, `${(share * 100).toFixed(0)}% of walking speed`);
    const pushesAfter = mobs.log.pushes.length; run(mobs, jelly, ctx, 20);
    check("jelly: when it lets go the slow ends (no more pushes)", mobs.log.pushes.length === pushesAfter);
    check("jelly: then it rests with its guard down", jelly.state === "rest" && KEYS.cap_jelly.hurt({state: "rest"}, 10) > 10 && KEYS.cap_jelly.hurt({state: "idle"}, 10) === 10);
    runUntil(mobs, jelly, ctx, () => jelly.state === "idle");
    check("jelly: the rest lasts 3 s", Math.abs(mobs.time - tRest - JELLY.restTime) <= 2 * DT, `${(mobs.time - tRest).toFixed(2)} s`);
    // it does not swell again at once even with you next to it
    const bulges = sounded(mobs, "ug_jelly_bulge").length; real.x = jelly.body.x + 2; ctx.player = {...real};
    run(mobs, jelly, ctx, Math.ceil(JELLY.cooldown / DT) - 10);
    check("jelly: after a hold it waits before it swells again", sounded(mobs, "ug_jelly_bulge").length === bulges);
    run(mobs, jelly, ctx, MIN_STEPS);
    check("jelly: later, with you still near, it swells again", sounded(mobs, "ug_jelly_bulge").length === bulges + 1);
  }
  {
    // a step aside as the leap starts makes it miss and rest
    const {player, ctx, mobs, jelly} = jellyWorld(3); step(mobs, jelly, ctx);
    runUntil(mobs, jelly, ctx, () => jelly.state === "leap"); player.z += 5;
    run(mobs, jelly, ctx, 40);
    check("jelly: stepping aside as it leaps makes it miss: no damage, no slow, and it rests", mobs.log.hurts.length === 0 && mobs.log.pushes.length === 0 && (jelly.state === "rest" || jelly.state === "idle"), jelly.state);
  }
  {
    const {player, ctx, mobs, jelly} = jellyWorld(3); step(mobs, jelly, ctx); player.x += 6; step(mobs, jelly, ctx);
    check("jelly: backing off beyond 5 blocks drops the swell", jelly.state === "idle" && jelly.tell === 0 && mobs.log.hurts.length === 0);
  }
  {
    const {player, ctx, mobs, jelly} = jellyWorld(3); step(mobs, jelly, ctx);
    runUntil(mobs, jelly, ctx, () => jelly.state === "hold"); player.dead = true; step(mobs, jelly, ctx);
    check("jelly: a dead player ends the hold", jelly.state === "rest");
  }
  {
    const {player, ctx, mobs, jelly} = jellyWorld(3.5);
    jelly.provoked = 10; step(mobs, jelly, ctx);
    check("jelly: hit with you within reach, it swells at once", jelly.state === "bulge");
  }
}

/* ---------- reactions ---------- */
{
  const by = rowsByKind(REACTIONS), has = (watcher, seen, within) => (by.get(watcher) ?? []).some(r => r.seen === seen && r.within === within && r.act === "flee");
  check("rows: hares flee a dusk owl within 10", has("glow_hare", "dusk_owl", 10));
  check("rows: capbacks, sloths and hares flee loud sounds within 24", ["capback", "hang_sloth", "glow_hare"].every(k => has(k, "loud", 24)));
  check("rows: they are in the game's table", UNDERGROUND_REACTIONS.every(r => REACTIONS.includes(r)));
  check("rows: chance, cooldown and distance are numbers", UNDERGROUND_REACTIONS.every(r => r.chance > 0 && r.chance <= 1 && r.cooldown > 0 && r.within > 0));
  check("rows: the existing rows are all still there", UNDERGROUND_REACTIONS.some(r => r.seen === "glimmer_pike") && UNDERGROUND_REACTIONS.some(r => r.seen === "salt_scorpion") && UNDERGROUND_REACTIONS.some(r => r.watcher.includes("ledge_goat")));
  check("loud: the owl's swoop and the jelly's leap carry 16 blocks", UNDERGROUND_LOUD.ug_owl_swoop === 16 && UNDERGROUND_LOUD.ug_jelly_leap === 16 && UNDERGROUND_LOUD.ug_scorpion_sting === 16);
}

/* ---------- sounds ---------- */
{
  const ids = new Map(), voiceCalls = [];
  const sfx = (name, play, wet) => ids.set(name, {play, wet});
  const voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, (v, o) => voiceCalls.push([n, o])]));
  registerGlowcapSfx(sfx, voices);
  check("sounds: ten ids, all start with ug_", ids.size === 10 && [...ids.keys()].every(n => n.startsWith("ug_")), [...ids.keys()].join());
  let threw = false; try { for (const {play} of ids.values()) play({r: lo => lo, rand: () => 0.5}); } catch (e) { threw = true; console.log(e.stack); }
  check("sounds: every sound builds its voices without throwing", !threw && voiceCalls.length >= ids.size);
  const used = new Set();
  for (const file of ["meadow.js", "hanging.js", "../../deep/biomes/moon_watch.js"]) for (const [, id] of fs.readFileSync(fileURLToPath(new URL(`../src/game/bestiary/underground/${file}`, import.meta.url)), "utf8").matchAll(/"(ug_[a-z_]+)"/g)) used.add(id);
  check("sounds: every ug_ id the kinds use is defined", [...used].every(id => ids.has(id)), [...used].filter(id => !ids.has(id)).join());
  check("sounds: every sound defined is used by a kind", [...ids.keys()].every(id => used.has(id)), [...ids.keys()].filter(id => !used.has(id)).join());
  check("sounds: the loud ids of reactions.js are defined", ["ug_owl_swoop", "ug_jelly_leap"].every(id => ids.has(id)));
}

/* ---------- every kind: anim in every state of its AI ---------- */
{
  const states = {capback: ["graze", "walk", "flee", "idle"], glow_hare: ["idle", "forage", "graze", "flee"], dusk_owl: ["glide", "circle", "tell", "swoop", "recover"], hang_sloth: ["graze", "walk", "flee", "idle"],
    cap_jelly: ["idle", "bulge", "leap", "hold", "rest"]};
  let threw = null;
  for (const [key, list] of Object.entries(states)) for (const state of list) {
    const m = spawn(makeMobs(makeWorld(), makePlayer(0, 0, 0)), key, 0, 1, 0); m.state = state; m.timer = 0.5; m.tell = 0.5; m.tellMax = 1; m.speedNow = 1;
    try { poseOf(key, m); } catch (e) { threw = `${key}/${state}: ${e.message}`; }
  }
  check("anim: every state of every kind poses without throwing", threw === null, threw ?? "");
}

console.log(failed ? `${failed} checks FAILED` : "all Moon Meadow and Hanging Caps kind checks passed");
process.exit(failed ? 1 : 0);
