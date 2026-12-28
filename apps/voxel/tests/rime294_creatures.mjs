// Checks of the creatures of Rime Hollows (bestiary/underground/rime.js, sounds_rime.js): the rime lurker and the frost wisp.
//  - both kinds are in KINDS (the real registry), hostile, with the sizes, health and danger of the plan, a valid ice Buddy record, drops that exist, sounds that are defined;
//  - both are declared in the World Profiles (universe/profiles.js);
//  - the real creature manager on a small block world: the lurker lies still, rattles for at least 0.6 s, lunges and hurts once with the tag "rime_lurker", goes back and rests
//    (taking 1.5x damage), then lies again; backing off in the tell cancels it; a carried light changes nothing;
//  - the wisp floats about 1.5 blocks over the floor, drifts to you at about 1.3 blocks per second, bursts only when near (tag "frost_wisp"), is gone after the burst, and dies to one hit;
//  - the examples (@example expr // result) of the pure helpers of rime.js run and give their results; no word of agents/ai_words.txt in names and notes.
// Run: node apps/voxel/tests/rime294_creatures.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import * as rimeModule from "../src/game/bestiary/underground/rime.js";
import {RIME_KINDS, LURKER, WISP} from "../src/game/bestiary/underground/rime.js";
import {registerUndergroundSfx} from "../src/game/bestiary/underground/sounds.js";
import {registerRimeSfx} from "../src/game/bestiary/underground/sounds_rime.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** The shortest tell of an attack (seconds) the test accepts. */
const TELL_MIN = 0.6;
/** Seconds per simulated step. */
const DT = 0.05;
/** The night time of day (the kinds do not care; it keeps daylight rules out of the way). */
const NIGHT = 0.75;
/** Width and height of the test player (blocks), as mobs.js asks for them. */
const PLAYER = {w: 0.6, h: 1.8};

/** A fixed random sequence, so a run gives the same result every time. */
let seed = 4242;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* ---------- the kinds ---------- */
const lurker = KINDS.rime_lurker, wisp = KINDS.frost_wisp;
check("both kinds are registered in KINDS", !!lurker && !!wisp && Object.keys(RIME_KINDS).join() === "rime_lurker,frost_wisp");
check("lurker: hostile, danger 2, health 26, cap 5, about 0.9 blocks tall", lurker.hostile && lurker.danger === 2 && lurker.health === 26 && lurker.cap === 5 && lurker.size[1] === 0.9, JSON.stringify(lurker.size));
check("wisp: hostile flier, danger 1, health 4, 0.5 blocks, gives light", wisp.hostile && wisp.fly && wisp.danger === 1 && wisp.health === 4 && wisp.size.join() === "0.5,0.5" && wisp.light > 0);
for (const [key, d] of [["rime_lurker", lurker], ["frost_wisp", wisp]]) {
  let ok = true; try { validBuddy(d.buddy, key); } catch (e) { ok = false; console.log(e.message); }
  check(`${key}: Buddy record valid, element ice, a name and a note`, ok && d.buddy.element === "ice" && !!d.name && !!d.note);
  check(`${key}: every drop is an item that exists`, d.drops.every(([item]) => ITEM[item] !== undefined), d.drops.map(x => x[0]).join());
}
check("World Profile: both kinds are declared", isDeclared("creature:rime_lurker") && isDeclared("creature:frost_wisp"));

/* ---------- sounds ---------- */
{
  const ids = new Map(), voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, () => {}])), all = new Map();
  registerRimeSfx((name, run) => ids.set(name, run), voices);
  registerUndergroundSfx((name, run) => all.set(name, run), voices);
  let threw = false; try { for (const run of ids.values()) run({}); } catch (e) { threw = true; console.log(e.message); }
  check("sounds: four ug_ ids, all build their voices without throwing", ids.size === 4 && [...ids.keys()].every(n => n.startsWith("ug_")) && !threw, [...ids.keys()].join());
  check("sounds: registerUndergroundSfx adds them to the sound table", [...ids.keys()].every(n => all.has(n)));
  const used = [...new Set([lurker, wisp].flatMap(d => Object.values(d.snd)))].filter(s => s.startsWith("ug_"));
  check("sounds: every ug_ sound the kinds use exists", used.every(s => ids.has(s)), used.join());
  check("sounds: every sound defined is used by an AI or a definition", [...ids.keys()].every(id => fs.readFileSync(fileURLToPath(new URL("../src/game/bestiary/underground/rime.js", import.meta.url)), "utf8").includes(`"${id}"`)));
}

/* ---------- models ---------- */
for (const [key, k] of Object.entries(RIME_KINDS)) {
  const parts = k.model({}), names = parts.map(p => p.name);
  check(`${key}: model bakes (${parts.length} parts), unique names, shared geometry, known parents`, new Set(names).size === names.length && parts.every(p => p.geometry && (p.parent === "root" || names.includes(p.parent))));
  check(`${key}: has glowing parts`, parts.some(p => p.glow));
}

/** Command. A fake pose for anim: `set` records the rotations by part name; the model has no meshes to traverse. */
const fakePose = m => { const calls = {}; m.model = {group: {traverse() {}}, bright: {}}; return {g: {position: {x: 0, y: 0, z: 0}, scale: {x: 1, y: 1, z: 1, setScalar() {}}}, calls, set: (name, rx, ry = 0, rz = 0) => { calls[name] = [rx, ry, rz]; }}; };
{
  const throwsNone = (key, states) => { try { for (const state of states) { const m = {state, timer: 0.3, age: 1.3, id: 1, phase: 2, speedNow: 1, bst: {}}; RIME_KINDS[key].anim(m, fakePose(m)); } return true; } catch (e) { console.log(e.message); return false; } };
  check("lurker: every state poses without throwing", throwsNone("rime_lurker", ["lie", "rattle", "lunge", "retreat", "rest"]));
  const m = {state: "drift", timer: 0, age: 0.5, id: 2, phase: 0, speedNow: 0, bst: {}}, pose = fakePose(m); RIME_KINDS.frost_wisp.anim(m, pose);
  check("wisp: poses, the three flakes sit at different angles round the core", throwsNone("frost_wisp", ["drift", "chase"]) && new Set([0, 1, 2].map(i => pose.calls[`flake${i}`][1].toFixed(3))).size === 3);
}

/* ---------- a small block world and the real creature manager ---------- */
/** Command. A test world: stone below y = 0, air above (offers what mobs.js, kit.js and physics.js read). */
class FlatWorld {
  constructor() { this.minY = -64; this.seed = "penguin"; }
  getBlock(x, y, z) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 0, block: 0}; }
  topY() { return -1; }
  raycast() { return null; }
}
/** Command. A creature manager on a flat world with logs of the hits on the player, the sounds and the drops. */
function arena() {
  const log = {hits: [], sounds: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: name => log.sounds.push({name, t: mobs.time}), drop: key => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, knock, tag, t: mobs.time}),
  });
  return {mobs, log};
}
const makePlayer = (x, z) => ({x, y: 0, z, ...PLAYER, yaw: 0, dead: false});
const ctxOf = (player, lamp = 0) => ({player, timeOfDay: NIGHT, day: 0, lamp, heldKey: null, spawning: false});
/** Command. Steps the manager `seconds` long; `each(t)` sees every step. */
function run(mobs, ctx, seconds, each = () => {}) { for (let t = 0; t < seconds; t += DT) { mobs.update(DT, ctx); each(t); } }

/* ---------- the lurker ---------- */
{
  const {mobs, log} = arena(), player = makePlayer(0.5, -3.5), ctx = ctxOf(player, 15), m = mobs.spawn("rime_lurker", 0.5, 0, 0.5); // a lamp of level 15 in hand
  const states = []; let rattleAt = null;
  run(mobs, ctx, 12, t => { if (states.at(-1) !== m.state) states.push(m.state); if (rattleAt === null && m.state === "rattle") rattleAt = mobs.time; });
  check("lurker: you at 4 blocks (a lamp in your hand) start the rattle: the light changes nothing", states.includes("rattle") || rattleAt !== null, states.join(">"));
  check("lurker: the states run rattle > lunge > retreat > rest > lie", /rattle.*lunge.*retreat.*rest.*lie/.test(states.join(">")), states.join(">"));
  const rattled = log.sounds.find(s => s.name === "ug_lurker_rattle"), lunged = log.sounds.find(s => s.name === "ug_lurker_lunge");
  check("lurker: the tell (first rattle sound to the lunge) lasts at least 0.6 s, and the hit comes after it", !!rattled && !!lunged && lunged.t - rattled.t >= TELL_MIN && log.hits[0].t >= lunged.t, `${(lunged.t - rattled.t).toFixed(2)} s, hit ${(log.hits[0].t - rattled.t).toFixed(2)} s after the first sign`);
  check("lurker: the tell constant is at least 0.6 s", LURKER.tell >= TELL_MIN, `${LURKER.tell}`);
  const first = log.hits[0];
  check("lurker: one lunge hurts once: damage 5, knock 4, tag rime_lurker", log.hits.filter(h => h.t < first.t + LURKER.strikeMax).length === 1 && first.amount === LURKER.damage && first.knock === LURKER.knock && first.tag === "rime_lurker", JSON.stringify(first));
  check("lurker: the lunge sounds", log.sounds.some(s => s.name === "ug_lurker_lunge"));
  check("lurker: it is back where it lay and lying after the rest", m.state === "lie" && Math.hypot(m.body.x - 0.5, m.body.z - 0.5) < LURKER.nest + 0.1, `${m.state} at ${m.body.x.toFixed(2)},${m.body.z.toFixed(2)}`);
}
{ // a blow while it rests does 1.5x (the kind's `hurt` hook), a blow while it lies does 1x
  const {mobs} = arena(), m = mobs.spawn("rime_lurker", 0.5, 0, 0.5), hurt = RIME_KINDS.rime_lurker.hurt;
  check("lurker: takes 1.5x damage while resting, 1x while lying", hurt({state: "rest"}, 4) === 6 && hurt({state: "lie"}, 4) === 4 && m.state !== undefined);
}
{ // it rests for 3 s with its guard down
  const {mobs, log} = arena(), player = makePlayer(0.5, -3.5), ctx = ctxOf(player), m = mobs.spawn("rime_lurker", 0.5, 0, 0.5);
  let restFrom = null, restTo = null;
  run(mobs, ctx, 10, () => { if (m.state === "rest" && restFrom === null) restFrom = mobs.time; if (m.state !== "rest" && restFrom !== null && restTo === null) restTo = mobs.time; });
  check("lurker: it rests for about 3 s", restFrom !== null && restTo !== null && Math.abs(restTo - restFrom - LURKER.restTime) < 2 * DT, restFrom === null ? "never rested" : `${(restTo - restFrom).toFixed(2)} s`);
  check("lurker: while it rests it does not hit", log.hits.every(h => h.t < restFrom || h.t > restTo));
}
{ // backing off during the tell
  const {mobs, log} = arena(), player = makePlayer(0.5, -3.5), ctx = ctxOf(player), m = mobs.spawn("rime_lurker", 0.5, 0, 0.5);
  let sawRattle = false;
  run(mobs, ctx, 4, () => { if (m.state === "rattle" && !sawRattle) { sawRattle = true; player.z = -12; } });
  run(mobs, ctx, 3);
  check("lurker: you back off during the rattle: it drops back to lying, no hit", sawRattle && log.hits.length === 0 && m.state === "lie" && Math.hypot(m.body.x - 0.5, m.body.z - 0.5) < 0.05, `${m.state}, ${log.hits.length} hits`);
}
{ // nobody near: lies perfectly still. Far beyond the trigger, and at the trigger's edge in height
  const {mobs, log} = arena(), far = makePlayer(0.5, -10), up = {...makePlayer(0.5, -2), y: 5}, m = mobs.spawn("rime_lurker", 0.5, 0, 0.5);
  run(mobs, ctxOf(far), 5); const calm = m.state === "lie" && log.sounds.length === 0 && Math.hypot(m.body.x - 0.5, m.body.z - 0.5) < 0.05;
  run(mobs, ctxOf(up), 3);
  check("lurker: with you far off, or 5 blocks above it, it lies perfectly still (no sound)", calm && m.state === "lie" && log.sounds.length === 0, `${m.state}, ${log.sounds.length} sounds`);
}
{ // a dead player is not a target
  const {mobs, log} = arena(), player = {...makePlayer(0.5, -2), dead: true}, m = mobs.spawn("rime_lurker", 0.5, 0, 0.5);
  run(mobs, ctxOf(player), 3);
  check("lurker: a dead player does not wake it", m.state === "lie" && log.hits.length === 0);
}

/* ---------- the wisp ---------- */
{ // it floats 1.5 blocks over the floor
  const {mobs} = arena(), player = makePlayer(0.5, 40), m = mobs.spawn("frost_wisp", 0.5, 3, 0.5); // 40 blocks off: it wanders
  let lo = Infinity, hi = -Infinity;
  run(mobs, ctxOf(player), 15, t => { if (t > 5) { lo = Math.min(lo, m.body.y); hi = Math.max(hi, m.body.y); } });
  check("wisp: wandering, it floats about 1.5 blocks over the floor, bobbing", lo > WISP.height - 0.4 && hi < WISP.height + 0.4 && hi - lo > 0.05, `${lo.toFixed(2)} to ${hi.toFixed(2)}`);
}
{ // it drifts to you at about 1.3 blocks per second, and bursts only when near
  const {mobs, log} = arena(), player = makePlayer(0.5, -8), ctx = ctxOf(player), m = mobs.spawn("frost_wisp", 0.5, 1.5, 0.5);
  let burstAt = null, distAtBurst = null, topSpeed = 0, hitsBefore = 0, heights = [];
  run(mobs, ctx, 15, t => {
    if (mobs.list.includes(m)) { topSpeed = Math.max(topSpeed, m.speedNow); heights.push(m.body.y); }
    if (burstAt === null && !mobs.list.includes(m)) { burstAt = mobs.time; distAtBurst = Math.hypot(m.body.x - player.x, m.body.z - player.z); }
    if (burstAt === null) hitsBefore += log.hits.length;
  });
  check("wisp: it drifts at about 1.3 blocks per second", topSpeed > 1.0 && topSpeed < 1.6, `${topSpeed.toFixed(2)}`);
  check("wisp: it bursts within 1.2 blocks of you, once: damage 3, knock 2, tag frost_wisp", burstAt !== null && distAtBurst < WISP.burst + 0.05 && log.hits.length === 1 && log.hits[0].amount === WISP.damage && log.hits[0].knock === WISP.knock && log.hits[0].tag === "frost_wisp", `burst at ${burstAt?.toFixed(1)} s, ${distAtBurst?.toFixed(2)} blocks, ${JSON.stringify(log.hits)}`);
  check("wisp: nothing hurt you before the burst, and it is gone from the list after", hitsBefore === 0 && !mobs.list.includes(m));
  check("wisp: the burst sounds (its die sound)", log.sounds.some(s => s.name === "ug_wisp_burst"));
  check("wisp: it flew at your height plus about 1.5 blocks", heights.length > 10 && heights.at(-5) > 1 && heights.at(-5) < 2.5, `${heights.at(-5)?.toFixed(2)}`);
}
{ // too far: no burst; a flyer 2 blocks above does not burst either
  const {mobs, log} = arena(), player = makePlayer(0.5, 3), m = mobs.spawn("frost_wisp", 0.5, 1.5, 0.5);
  run(mobs, ctxOf(player), 1);
  check("wisp: 2.5 blocks off after a second, no burst yet", mobs.list.includes(m) && log.hits.length === 0 && Math.hypot(m.body.x - player.x, m.body.z - player.z) > WISP.burst);
}
{ // one hit kills it
  const {mobs, log} = arena(), m = mobs.spawn("frost_wisp", 0.5, 1.5, 0.5), died = mobs.hurt(m, 4, 5, 5);
  check("wisp: a hit of 4 kills it at once (health 4)", died && !mobs.list.includes(m) && log.hits.length === 0);
}

/* ---------- examples of the pure helpers ---------- */
{
  const src = fs.readFileSync(fileURLToPath(new URL("../src/game/bestiary/underground/rime.js", import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want}));
  const names = Object.keys(rimeModule), values = Object.values(rimeModule), runCode = code => new Function(...names, `return (${code});`)(...values);
  const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
  let bad = 0;
  for (const {expr, want} of examples) { let got; try { got = runCode(expr); } catch (e) { got = e.message; } if (!same(got, runCode(want.replace(/ \(.*\)$/, "")))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); } }
  check(`rime.js: ${examples.length} examples give their results`, bad === 0 && examples.length >= 10);
  for (const name of ["lurkerFactor", "rattleAngle", "eyeGlow", "bursts", "flakeAngle"]) check(`rime.js: ${name} has an example`, examples.some(e => e.expr.includes(`${name}(`)));
}

/* ---------- names and notes ---------- */
{
  const lines = fs.readFileSync(fileURLToPath(new URL("../../../agents/ai_words.txt", import.meta.url)), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  const hits = [];
  for (const [key, k] of Object.entries(RIME_KINDS)) for (const text of [k.def.name, k.def.note]) for (const line of lines) if (new RegExp(`\\b${line}`, "i").test(text)) hits.push(`${key}: "${line}" in "${text}"`);
  check("names and notes use no word of ai_words.txt", hits.length === 0, hits.join("; "));
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Rime Hollows creature checks passed");
