// Checks of the Land of Giants creatures (giants/creatures.js, giants/sounds.js) that need no browser: the pure helpers, the models and Buddy records,
// the sounds each kind names, and small simulations on a block world (a giant walks its plan, sits, sleeps, shakes the view with its steps, swats once
// and calms down; the golden goose lays an egg every GOOSE_EGG_SECONDS unless it was hit).
// Usage: node apps/voxel/tests/giants_creatures.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ENEMY_KINDS} from "../src/game/enemies/index.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {buddyOf} from "../src/game/bestiary/schema.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {GIANT_KINDS, GOOSE_EGG_SECONDS, GOOSE_HIT_PAUSE, POSE_PARTS, giantParts, gooseParts, inWindow, activeStop, restSpot, routeOf, routeStart, turnStep, stepCrossed, shakeStrength, handPoint, inHandReach, sitDims, layDue, poseFor, blendPose} from "../src/game/giants/creatures.js";
import {registerGiantSfx, GIANT_SOUNDS} from "../src/game/giants/sounds.js";
import {FAMILIES} from "../src/game/bestiary/voices.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

/* ---------- pure helpers (the examples in their docstrings) ---------- */
check("inWindow: plain and wrapped", inWindow(0.3, 0.1, 0.5) && inWindow(0.9, 0.75, 0.15) && inWindow(0.05, 0.75, 0.15) && !inWindow(0.5, 0.75, 0.15) && !inWindow(0.3, 0.3, 0.3));
check("inWindow: no bounds means all day", inWindow(0.6) && inWindow(0));
{
  const plan = {stops: [{act: "eat", from: 0.1, to: 0.2}, {act: "sleep", from: 0.7, to: 0.1}]};
  check("activeStop: the first stop holding the time; none outside", activeStop(plan, 0.05).act === "sleep" && activeStop(plan, 0.15).act === "eat" && activeStop(plan, 0.5) === null);
  check("activeStop: the first of two overlapping windows wins", activeStop({stops: [{act: "a", from: 0, to: 0.5}, {act: "b", from: 0.2, to: 0.6}]}, 0.3).act === "a");
}
{
  const r = restSpot({path: [[0, 0], [10, 20]], yaw: 0, act: "sleep"});
  check("restSpot: a sleeper's feet are half a body from the spot, turned away from the pillow", near(r.x, 10) && near(r.z, 24.7) && near(r.yaw, Math.PI), JSON.stringify(r));
  check("restSpot: other acts stand on the spot", JSON.stringify(restSpot({path: [[3, 4]], yaw: 1, act: "sit"})) === JSON.stringify({x: 3, z: 4, yaw: 1}));
  check("routeOf: the last waypoint becomes the rest spot", JSON.stringify(routeOf({path: [[0, 0], [10, 20]], yaw: 0, act: "sleep"})) === JSON.stringify([[0, 0], [10, 24.7]]));
}
check("routeStart: nearest ahead", routeStart([[0, 0], [10, 0], [10, 10]], [4, 1]) === 1 && routeStart([[0, 0], [10, 0], [10, 10]], [-3, 0]) === 0 && routeStart([[0, 0], [10, 0], [10, 10]], [10, 12]) === 2);
check("turnStep: limited, short way round", near(turnStep(0, 1, 0.25), 0.25) && near(turnStep(0, 0.1, 0.25), 0.1) && near(turnStep(3, -3, 0.5), 3 + (2 * Math.PI - 6)) && near(turnStep(3, -3, 0.1), 3.1));
check("stepCrossed", stepCrossed(0.4, -0.1) && !stepCrossed(0.4, 0.2) && !stepCrossed(0, 0.3));
check("shakeStrength: 0.12 at the foot, nothing at 45 blocks and beyond", near(shakeStrength(0), 0.12) && near(shakeStrength(22.5), 0.06) && shakeStrength(45) === 0 && shakeStrength(90) === 0);
check("handPoint and inHandReach", JSON.stringify(handPoint({x: 0, y: 10, z: 0}, 0)) === JSON.stringify([0, 14.5, -3]) && inHandReach([0, 4.5, -3], {x: 0, y: 0, z: -4}, 6) && !inHandReach([0, 4.5, -3], {x: 0, y: 0, z: -20}, 6));
check("sitDims: bench height 3 and the floor", near(sitDims(3).drop, 1.2) && near(sitDims(3).thigh, Math.acos(1.1 / 2.3)) && sitDims(0).thigh === 1.45 && near(sitDims(0).drop, 4.05), JSON.stringify(sitDims(3)));
check("sitDims: a higher seat gives straighter legs", sitDims(4).thigh < sitDims(3).thigh && sitDims(3).thigh < sitDims(2).thigh);
check("layDue: the clock and the hit pause", layDue(GOOSE_EGG_SECONDS, GOOSE_HIT_PAUSE + 1) && !layDue(GOOSE_EGG_SECONDS, 30) && !layDue(100, 999));
check("poseFor and blendPose", poseFor("sleep", 0, 0, 3).lie === 1 && near(poseFor("sit", 0, 0, 3).drop, 1.2) && near(poseFor("swat", 0, 1, 3).upR, 0.5) && near(blendPose({a: 0}, {a: 1}, 0.25).a, 0.25));
check("poseFor: the book is shown only while reading", poseFor("sit", 0, 0, 3).book === 1 && poseFor("ground", 0, 0, 3).book === 1 && ["eat", "sleep", "wait", "stroll", "swat"].every(s => poseFor(s, 0, 0, 3).book === 0));

/* ---------- definitions, models, Buddy records ---------- */
const KIND_NAMES = Object.keys(GIANT_KINDS);
check("three kinds", KIND_NAMES.join(",") === "giant_reader,giant_shepherd,golden_goose");
check("every kind is in the bestiary and in the mob table", KIND_NAMES.every(k => BESTIARY[k] && ENEMY_KINDS[k] && KINDS[k]));
for (const k of KIND_NAMES) {
  const e = GIANT_KINDS[k], def = e.def, parts = e.model({});
  const names = parts.map(p => p.name), seen = new Set(["root"]);
  let ordered = true;
  for (const p of parts) { if (!seen.has(p.parent)) ordered = false; seen.add(p.name); }
  check(`${k}: parts are parent first, with unique names and a geometry each`, ordered && new Set(names).size === names.length && parts.every(p => p.geometry && p.size.every(s => s > 0)), `${parts.length} parts`);
  check(`${k}: no habitat (placed, never wild)`, def.habitat === undefined);
  const b = buddyOf(k, def);
  check(`${k}: a valid Buddy record`, b.moves.length >= 1 && b.element && b.rarity >= 1 && b.size);
  check(`${k}: names its three sounds`, def.snd.idle && def.snd.hurt && def.snd.die);
}
for (const k of ["giant_reader", "giant_shepherd"]) {
  const def = GIANT_KINDS[k].def, b = def.buddy;
  check(`${k}: size [2.4, 9.5], health 400, speed 1.4, step over 3 blocks, leash 40, keepNear 110`, def.size[0] === 2.4 && def.size[1] === 9.5 && def.health === 400 && def.speed === 1.4 && def.step > 3 && def.leash === 40 && def.keepNear === 110 && def.danger === 0);
  check(`${k}: beast, rarity 5, cannot be caught, huge, one stomp`, b.element === "beast" && b.rarity === 5 && b.catch === 0 && b.size === "huge" && b.moves.length === 1 && b.moves[0].id === "stomp");
  const names = new Set(GIANT_KINDS[k].model({}).map(p => p.name)), wanted = POSE_PARTS.filter(n => k === "giant_shepherd" ? n !== "book" : n !== "staff");
  check(`${k}: every part the animation turns is in the model`, wanted.every(n => names.has(n)), wanted.filter(n => !names.has(n)).join(","));
}
check("the reader has a book, the shepherd a crook and a hat", giantParts(false).some(p => p.name === "book") && !giantParts(false).some(p => p.name === "staff") && giantParts(true).some(p => p.name === "staff") && giantParts(true).some(p => p.name === "hatBrim"));
check("a giant is built from about 35 parts before merging, from few boxes after", giantParts(false).length >= 30 && giantParts(false).length <= 60 && GIANT_KINDS.giant_reader.model({}).length <= 16, `${giantParts(false).length} -> ${GIANT_KINDS.giant_reader.model({}).length}`);
check("goose: size 0.9 x 0.95, gold, peaceful", GIANT_KINDS.golden_goose.def.size.join() === "0.9,0.95" && gooseParts().some(p => p.hex === "#e8b830") && !GIANT_KINDS.golden_goose.def.hostile);

/* ---------- sounds ---------- */
const table = {};
{
  const calls = [];
  const voice = name => (v, o) => calls.push([name, o]);
  registerGiantSfx((name, run, wet) => { table[name] = {run, wet}; }, {tone: voice("tone"), noise: voice("noise"), grains: voice("grains"), modal: voice("modal")});
  check("sounds.js registers exactly its list, giant_, goose_ and harp_ ids", Object.keys(table).sort().join() === [...GIANT_SOUNDS].sort().join() && Object.keys(table).every(n => /^(giant|goose|harp)_/.test(n)));
  const KEYS = {tone: "type wave f f1 glide at a d len g hold vib cents filt to", noise: "color at a d len g filt to", modal: "f ratios amps d tilt g at a cents"};
  let bad = [];
  for (const [name, {run}] of Object.entries(table)) { calls.length = 0; run({}); if (!calls.length) bad.push(`${name}: silent`); for (const [fn, o] of calls) for (const key of Object.keys(o)) if (!KEYS[fn].split(" ").includes(key)) bad.push(`${name}.${fn}.${key}`); }
  check("every sound plays through the voices with known options", bad.length === 0, bad.join(" "));
  const named = KIND_NAMES.flatMap(k => Object.values(GIANT_KINDS[k].def.snd));
  const isCry = n => FAMILIES.some(f => n === `cv_${f}_hurt` || n === `cv_${f}_die`); // family cries assignVoices gives a kind (bestiary/voices.js)
  check("every sound a kind names is registered", named.every(n => table[n] || isCry(n)), named.filter(n => !table[n] && !isCry(n)).join(","));
  check("giants step, snore, hum, yawn, grunt; the goose honks and lays", ["giant_step", "giant_snore", "giant_hum", "giant_yawn", "giant_grunt", "goose_honk", "goose_egg"].every(n => table[n]));
}

/* ---------- a small block world ---------- */
/** Stone below y = 0, air above. */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); }
  getBlock(x, y, z) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}

/** Command. A creature manager with hooks that record sounds, shakes, hits on the player and drops. */
function arena() {
  const log = {sounds: [], shakes: [], hits: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: (name) => log.sounds.push(name), drop: (key, n) => log.drops.push({key, n, t: mobs.time}), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, knock, tag, t: mobs.time}), shake: s => log.shakes.push(s),
  });
  return {mobs, log};
}
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxAt = (timeOfDay, p) => ({player: p, timeOfDay, day: 1, lamp: 0, heldKey: null, spawning: false});
/** Command. Runs the creatures for `seconds` in steps of `dt`; `each(t)` sees every step. */
function run(mobs, ctx, seconds, each = () => {}, dt = 0.05) { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctx); each(t); } }
const NOON = 0.25, MIDNIGHT = 0.75;
const KNOCK_SETTLE = 0.5; // seconds: mobs.hurt adds a tiny knock to the speed at the first frames
const FAR = player(60, 60); // far from the creatures, inside every keep-near range

/* a giant walks its plan: footsteps, shake, arrival, the act */
{
  const {mobs, log} = arena();
  const plan = {stops: [{path: [[0, -20], [14, -20], [14, -10]], y: 0, yaw: 0, act: "stand", from: 0, to: 1}]};
  const m = mobs.spawn("giant_reader", 0.5, 0, -30, {plan});
  check("a mob carries the plan it was given, null otherwise", m.plan === plan && arena().mobs.spawn("giant_shepherd", 5, 0, 5).plan === null);
  let top = 0, start = [m.body.x, m.body.z], travelled = 0, last = start;
  run(mobs, ctxAt(NOON, player(0, 5)), 45, () => { top = Math.max(top, m.speedNow); travelled += Math.hypot(m.body.x - last[0], m.body.z - last[1]); last = [m.body.x, m.body.z]; });
  check("it walks the waypoints and ends on the spot, in the act of standing", Math.hypot(m.body.x - 14, m.body.z + 10) < 0.5 && m.state === "wait", `${m.body.x.toFixed(2)}, ${m.body.z.toFixed(2)} ${m.state}`);
  check("it never walks faster than 1.4 blocks per second", top < 1.45, top.toFixed(2));
  check("it plays giant_step and shakes the view with each step", log.sounds.filter(s => s === "giant_step").length >= 6 && log.shakes.length >= 6 && log.shakes.every(s => s > 0 && s <= 0.12), `${log.shakes.length} shakes, strongest ${Math.max(...log.shakes).toFixed(3)}`);
  const steps = log.sounds.filter(s => s === "giant_step").length;
  check("steps are about one stride apart (half stride: 1.9 blocks)", Math.abs(travelled / steps - 1.9) < 0.8, `${(travelled / steps).toFixed(2)} blocks per step`);
}
/* a shepherd far away: no shake beyond 45 blocks */
{
  const {mobs, log} = arena();
  mobs.spawn("giant_shepherd", 0.5, 0, 0.5);
  run(mobs, ctxAt(NOON, player(80, 0)), 25);
  check("far from the player the steps shake nothing (and the shepherd wanders on its own with no plan)", log.shakes.every(s => s === 0), `${log.shakes.length} calls`);
}
/* sit and read, eat, sleep by the time of day */
{
  const {mobs} = arena();
  const plan = {stops: [
    {path: [[0, -20], [0, -12]], y: 0, yaw: 0, act: "sit", seat: 3, from: 0, to: 0.25},
    {path: [[0, -12], [10, -12]], y: 0, yaw: Math.PI / 2, act: "eat", from: 0.25, to: 0.5},
    {path: [[10, -12], [20, 0]], y: 0, yaw: 0, act: "sleep", from: 0.5, to: 1},
  ]};
  const m = mobs.spawn("giant_reader", 0, 0, -20, {plan}), p = player(-30, 30);
  run(mobs, ctxAt(0.1, p), 30);
  check("it sits at the first stop", m.state === "sit" && Math.hypot(m.body.x, m.body.z + 12) < 0.3, `${m.state} ${m.body.x.toFixed(2)}, ${m.body.z.toFixed(2)}`);
  const P = m.model.parts;
  P.armLowerL.updateWorldMatrix(true, false); m.model.group.updateMatrixWorld(true);
  check("while reading the book shows, the hips are lowered onto the seat, the legs reach forward", P.book.visible && near(P.hips.position.y, 4.6 - 1.2, 0.05) && P.thighL.rotation.x > 1 && near(P.shinL.rotation.x, -P.thighL.rotation.x, 0.05), `hips ${P.hips.position.y.toFixed(2)}`);
  for (const s of ["L", "R"]) {
    const hand = P[`armLower${s}`].localToWorld(new THREE.Vector3(0, -1.78, 0)), local = P.book.worldToLocal(hand.clone());
    check(`the ${s} hand is on the book's edge (book space ${local.toArray().map(v => v.toFixed(2))})`, Math.abs(local.x) < 1.35 && Math.abs(local.y) < 1.2 && Math.abs(local.z) < 0.9);
  }
  const feet = P.shinL.localToWorld(new THREE.Vector3(0, -2.2, 0));
  check("a sitter's feet reach the floor (within 0.3 blocks)", Math.abs(feet.y) < 0.3, feet.y.toFixed(2));
  run(mobs, ctxAt(0.3, p), 40);
  check("later in the day it eats at the table: state, no book, a bite motion", m.state === "eat" && !P.book.visible, m.state);
  const lifts = []; run(mobs, ctxAt(0.3, p), 6, () => lifts.push(P.armLowerR.rotation.x));
  check("eating moves the right forearm (spoon to mouth)", Math.max(...lifts) - Math.min(...lifts) > 0.8, `${(Math.max(...lifts) - Math.min(...lifts)).toFixed(2)} rad`);
  run(mobs, ctxAt(MIDNIGHT, p), 50);
  const g = m.model.group;
  check("at night it sleeps flat on its back", m.state === "sleep" && near(g.rotation.x, Math.PI / 2, 0.05), `${m.state} rot.x ${g.rotation.x.toFixed(3)}`);
  check("it lies with its middle on the spot, turned back to the pillow", Math.hypot(m.body.x - 20, m.body.z - 4.7) < 0.3 && near(Math.cos(m.yaw), -1, 0.01), `${m.body.x.toFixed(2)}, ${m.body.z.toFixed(2)} yaw ${m.yaw.toFixed(3)}`);
  g.updateMatrixWorld(true);
  const head = P.head.localToWorld(new THREE.Vector3(0, 0, 0));
  check("its head is at the pillow end (toward the plan's yaw, -z): 3.75 blocks beyond the spot, just over the bed", near(head.x, 20, 0.5) && near(head.z, -3.75, 0.6) && head.y > 0.3 && head.y < 1.4, head.toArray().map(v => v.toFixed(2)).join(", "));
  const nose = P.head.localToWorld(new THREE.Vector3(0, 0, -1)); // a point in front of the face
  check("it lies face up", nose.y > head.y + 0.9, nose.y.toFixed(2));
  run(mobs, ctxAt(0.1, p), 60);
  check("morning: it gets up and walks back to its seat", m.state === "sit", `${m.state}`);
}
/* no plan: wanders near home, sits on the ground when idle */
{
  const {mobs} = arena();
  const m = mobs.spawn("giant_reader", 0, 0, 0), states = new Set(); let far = 0;
  run(mobs, ctxAt(NOON, FAR), 120, () => { states.add(m.state); far = Math.max(far, Math.hypot(m.body.x, m.body.z)); });
  check("without a plan the reader wanders within about 12 blocks and sits on the ground", far < 16 && states.has("ground") && states.has("stroll"), `${[...states]} max ${far.toFixed(1)}`);
}
/* the fight: one slow swat of 3, a rest, calm after 8 seconds; no hit out of reach */
{
  const {mobs, log} = arena();
  const m = mobs.spawn("giant_shepherd", 0, 0, 0), p = player(0, -6);
  run(mobs, ctxAt(NOON, p), 3);
  m.yaw = 0; m.dir = 0;
  const pos0 = [m.body.x, m.body.z];
  mobs.hurt(m, 1, 0, -6); // hit from the player's side
  const states = [];
  let maxSpeed = 0, tellSeen = false;
  run(mobs, ctxAt(NOON, p), 14, t => { states.push(m.state); if (t > KNOCK_SETTLE) maxSpeed = Math.max(maxSpeed, m.speedNow); if (m.state === "raise" && m.tell > 0) tellSeen = true; });
  check("hit giants swat: only 3 damage a blow, with a gentle big knock, tagged giant", log.hits.length >= 1 && log.hits.every(h => h.amount === 3 && h.knock >= 5 && h.tag === "giant"), JSON.stringify(log.hits));
  check("the swat is slow: raise, swat, then a 3 s rest between blows", states.includes("raise") && states.includes("swat") && states.includes("tire") && log.hits.every((h, i) => i === 0 || h.t - log.hits[i - 1].t > 4.5), log.hits.map(h => h.t.toFixed(1)).join(","));
  check("at most two blows in the 8 s it stays angry", log.hits.length <= 2 && log.hits[log.hits.length - 1].t < 3 + 9, `${log.hits.length} blows`);
  check("it calms down about 8 s after the last hit", !["rise", "face", "raise", "swat", "tire"].includes(m.state), m.state);
  check("it did not run at the player (never over 1.4 blocks per second)", maxSpeed < 1.45, maxSpeed.toFixed(2));
  check("a hit warns first: the tell blinks while the hand is raised", tellSeen);
}
{
  const {mobs, log} = arena();
  const m = mobs.spawn("giant_reader", 0, 0, 0), p = player(0, -30);
  run(mobs, ctxAt(NOON, p), 2);
  mobs.hurt(m, 1, 0, -30);
  let maxSpeed = 0;
  run(mobs, ctxAt(NOON, p), 12, () => { maxSpeed = Math.max(maxSpeed, m.speedNow); });
  check("a player out of reach is never hurt", log.hits.length === 0, `${log.hits.length}`);
  check("an angry giant walks toward a far player at no more than 1.4 blocks per second", maxSpeed < 1.45 && m.body.z < -3, `top ${maxSpeed.toFixed(2)}, z ${m.body.z.toFixed(1)}`);
  const quiet = arena(); const q = quiet.mobs.spawn("giant_reader", 0, 0, 0);
  run(quiet.mobs, ctxAt(NOON, player(0, -3)), 60);
  check("a giant ignores the player until hit", quiet.log.hits.length === 0);
}
/* a sleeper is woken by a hit: stands up first */
{
  const {mobs, log} = arena();
  const plan = {stops: [{path: [[0, -3]], y: 0, yaw: 0, act: "sleep", from: 0, to: 1}]};
  const m = mobs.spawn("giant_reader", 0, 0, 0, {plan}), p = player(0, -9);
  run(mobs, ctxAt(MIDNIGHT, p), 20);
  const lay = m.state === "sleep";
  mobs.hurt(m, 1, 0, -9);
  const seen = new Set(); run(mobs, ctxAt(MIDNIGHT, p), 12, () => seen.add(m.state));
  check("a sleeping giant stands up before it fights", lay && seen.has("rise") && seen.has("swat"), [...seen].join(","));
  check("a giant that is hit makes its grunt", log.sounds.includes("giant_grunt"));
}

/* ---------- the golden goose ---------- */
{
  const {mobs, log} = arena();
  const m = mobs.spawn("golden_goose", 0, 0, 0), p = player(6, 0);
  run(mobs, ctxAt(NOON, p), GOOSE_EGG_SECONDS - 5);
  check("no egg before the clock runs out", log.drops.length === 0);
  const states = new Set(); run(mobs, ctxAt(NOON, p), 12, () => states.add(m.state));
  check("the goose sits and lays one golden egg after 150 s, with its sounds", log.drops.length === 1 && log.drops[0].key === "golden_egg" && log.drops[0].n === 1 && states.has("lay") && log.sounds.includes("goose_egg"), JSON.stringify(log.drops));
  run(mobs, ctxAt(NOON, p), GOOSE_EGG_SECONDS);
  check("and another 150 s later", log.drops.length === 2, `${log.drops.length}`);
  check("the goose wanders round home (8 blocks) and honks now and then", Math.hypot(m.body.x, m.body.z) < 12 && log.sounds.includes("goose_honk"), `${Math.hypot(m.body.x, m.body.z).toFixed(1)} blocks, ${log.sounds.filter(s => s === "goose_honk").length} honks`);
}
{
  const {mobs, log} = arena();
  const m = mobs.spawn("golden_goose", 0, 0, 0), p = player(6, 0);
  run(mobs, ctxAt(NOON, p), 100);
  mobs.hurt(m, 1, 6, 0);
  const states = new Set(); let away = 0, start = Math.hypot(m.body.x - 6, m.body.z);
  run(mobs, ctxAt(NOON, p), 5, () => { states.add(m.state); away = Math.max(away, Math.hypot(m.body.x - 6, m.body.z)); });
  check("hit, the goose runs away (and never hurts anyone)", states.has("flee") && away > start + 2 && log.hits.length === 0, `${[...states]} ${start.toFixed(1)} -> ${away.toFixed(1)}`);
  run(mobs, ctxAt(NOON, p), 52);
  check("it lays no egg for a minute after a hit, even when the clock is out", log.drops.length === 0, `${log.drops.length} at ${mobs.time.toFixed(0)} s`);
  run(mobs, ctxAt(NOON, p), 12);
  check("then it lays", log.drops.length === 1, `${log.drops.length}`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
