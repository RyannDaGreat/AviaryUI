// Checks of the creature of Falls Reach (bestiary/underground/falls.js, sounds_falls.js): the sluice crab.
//  - the kind is in KINDS (the real registry), hostile, 1.4 x 0.8 blocks, health 24, a valid Buddy record, drops that exist, sounds that are defined, declared in the World Profiles;
//  - the real creature manager on a small block world: it scuttles near home, guards (front to you, claws up, 1.6 blocks per second toward you), winds up for at least 0.6 s,
//    snaps (damage 4, knock 6, tag "sluice_crab", the shove points straight away from the crab), rests 1.2 s, then guards again; backing out of the wind-up dodges the snap;
//  - the damage it takes through the real `Mobs.hurt`: 0.25x from the front while the claws are up, 1x from the side or back, 1.5x from any side at rest;
//  - it never walks into water, whether the water is at its feet or below a ledge;
//  - the examples (@example expr // result) of the pure helpers of falls.js run and give their results; no word of agents/ai_words.txt in names and notes.
// Run: node apps/voxel/tests/falls294_creatures.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {validBuddy} from "../src/game/bestiary/schema.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import * as fallsModule from "../src/game/bestiary/underground/falls.js";
import {FALLS_KINDS, CRAB, CLAW, shoveVector, frontAngle} from "../src/game/bestiary/underground/falls.js";
import {registerUndergroundSfx} from "../src/game/bestiary/underground/sounds.js";
import {registerFallsSfx} from "../src/game/bestiary/underground/sounds_falls.js";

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
/** The crab's start in every arena (x, z), and the test world's shore: from this x on there is water. */
const START = {x: 0.5, z: 0.5}, SHORE_X = 3;
/** A blow's damage in the damage checks, and the tolerance of float comparisons. */
const BLOW = 4, EPS = 1e-9;

/** Seeds of the idle walks beside the water (they gave overshoots of up to 0.7 blocks before the crab checked the side its heading drifts to). */
const WALK_SEEDS = [1, 4, 7, 9, 11, 12];

/** A fixed random sequence, so a run gives the same result every time. */
let seed = 4242;
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/* ---------- the kind ---------- */
const crab = KINDS.sluice_crab;
check("the kind is registered in KINDS", !!crab && Object.keys(FALLS_KINDS).join() === "sluice_crab");
check("crab: hostile, 1.4 wide and 0.8 high, health 24, a name and a note", crab.hostile && crab.size.join() === "1.4,0.8" && crab.health === 24 && !!crab.name && !!crab.note, JSON.stringify(crab.size));
{
  let ok = true; try { validBuddy(crab.buddy, "sluice_crab"); } catch (e) { ok = false; console.log(e.message); }
  check("crab: Buddy record valid", ok);
}
check("crab: every drop is an item that exists", crab.drops.length > 0 && crab.drops.every(([item]) => ITEM[item] !== undefined), crab.drops.map(x => x[0]).join());
check("World Profile: the kind is declared", isDeclared("creature:sluice_crab"));
check("numbers: wind-up at least 0.6 s, guard radius 10, advance 1.6, snap at 2.2, damage 4, knock 6, rest 1.2, front cone 70 degrees",
  CRAB.wind >= TELL_MIN && CRAB.sight === 10 && CRAB.advance === 1.6 && CRAB.snapRange === 2.2 && CRAB.damage === 4 && CRAB.knock === 6 && CRAB.rest === 1.2 && Math.abs(CRAB.front - 70 * Math.PI / 180) < EPS);

/* ---------- sounds ---------- */
{
  const ids = new Map(), voices = Object.fromEntries(["tone", "noise", "grains", "modal"].map(n => [n, () => {}])), all = new Map();
  registerFallsSfx((name, run) => ids.set(name, run), voices);
  registerUndergroundSfx((name, run) => all.set(name, run), voices);
  let threw = false; try { for (const run of ids.values()) run({}); } catch (e) { threw = true; console.log(e.message); }
  check("sounds: four ug_ ids, all build their voices without throwing", ids.size === 4 && [...ids.keys()].every(n => n.startsWith("ug_")) && !threw, [...ids.keys()].join());
  check("sounds: registerUndergroundSfx adds them to the sound table", [...ids.keys()].every(n => all.has(n)));
  const used = Object.values(crab.snd).filter(s => s.startsWith("ug_"));
  check("sounds: every ug_ sound the kind uses exists", used.length > 0 && used.every(s => ids.has(s)), used.join());
  const src = fs.readFileSync(fileURLToPath(new URL("../src/game/bestiary/underground/falls.js", import.meta.url)), "utf8");
  check("sounds: every sound defined is used by the AI or the definition", [...ids.keys()].every(id => src.includes(`"${id}"`)));
}

/* ---------- model and poses ---------- */
const parts = FALLS_KINDS.sluice_crab.model({}), names = parts.map(p => p.name);
check(`model bakes (${parts.length} parts), unique names, shared geometry, known parents`, new Set(names).size === names.length && parts.every(p => p.geometry && (p.parent === "root" || names.includes(p.parent))));
check("model: two claws with jaws, two eye stalks, eight legs", ["armL", "armR", "jawL", "jawR", "eyeStalkL", "eyeStalkR"].every(n => names.includes(n)) && names.filter(n => /^leg[LR]\d$/.test(n)).length === 8);

/** Command. A fake pose for anim: `set` records the rotations by part name; the model has no meshes to traverse. */
const fakePose = m => { const calls = {}; m.model = {group: {traverse() {}}, bright: {}}; return {g: {position: {x: 0, y: 0, z: 0}, scale: {x: 1, y: 1, z: 1, setScalar() {}}}, calls, set: (name, rx, ry = 0, rz = 0) => { calls[name] = [rx, ry, rz]; }}; };
{
  const poseOf = (state, timer = 0.3) => { const m = {state, timer, age: 1.3, id: 1, phase: 2, speedNow: 1, bst: {}}, pose = fakePose(m); FALLS_KINDS.sluice_crab.anim(m, pose); return pose.calls; };
  let ok = true; try { for (const s of ["scuttle", "guard", "snap", "rest"]) poseOf(s); } catch (e) { ok = false; console.log(e.message); }
  check("every state poses without throwing", ok);
  const arm = s => poseOf(s).armL[0];
  check("claws: low when it idles, raised in guard (higher than idle), drawn back in the wind-up, down again at rest", arm("scuttle") === CLAW.low && arm("guard") === CLAW.up && arm("snap", CRAB.wind) > CLAW.up - 1e-9 && arm("rest", 0) < arm("guard"), [arm("scuttle"), arm("guard"), arm("snap"), arm("rest")].map(x => x.toFixed(2)).join(" "));
  check("claws: both arms lean outward (mirrored) while up", poseOf("guard").armL[2] === -poseOf("guard").armR[2] && poseOf("guard").armR[2] > 0);
}

/* ---------- a small block world and the real creature manager ---------- */
/**
 * Command. A test world: stone below y = 0 for x < SHORE_X. From SHORE_X on: `pool` "level" has water at the feet (cells y -2 to 0, stone below), `pool` "below" has air down
 * to a ledge drop of two blocks and water under it (cells y -3 and -2), `pool` null is more stone.
 */
class FlatWorld {
  constructor(pool = null) { this.minY = -64; this.seed = "penguin"; this.pool = pool; }
  getBlock(x, y, z) {
    if (x < SHORE_X || !this.pool) return y < 0 ? ID.stone : 0;
    if (this.pool === "level") return y < -2 ? ID.stone : y <= 0 ? ID.water_8 : 0;
    return y < -3 ? ID.stone : y <= -2 ? ID.water_8 : 0;
  }
  getLight() { return {sky: 0, block: 0}; }
  topY() { return -1; }
  raycast() { return null; }
}
/** Command. A creature manager on a test world with logs of the hits on the player, the sounds and the drops. */
function arena(pool = null) {
  const log = {hits: [], sounds: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(pool), {
    sound: name => log.sounds.push({name, t: mobs.time}), drop: key => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, fx, fz, knock, tag, t: mobs.time}),
  });
  return {mobs, log};
}
const makePlayer = (x, z, y = 0) => ({x, y, z, ...PLAYER, yaw: 0, dead: false});
const ctxOf = player => ({player, timeOfDay: NIGHT, day: 0, lamp: 0, heldKey: null, spawning: false});
/** Command. Steps the manager `seconds` long; `each(t)` sees every step. */
function run(mobs, ctx, seconds, each = () => {}) { for (let t = 0; t < seconds; t += DT) { mobs.update(DT, ctx); each(t); } }
const spawnCrab = mobs => mobs.spawn("sluice_crab", START.x, 0, START.z);

/* ---------- idle: it scuttles near home ---------- */
{
  const {mobs, log} = arena(), player = makePlayer(START.x, 40), m = spawnCrab(mobs);
  let far = 0, topSpeed = 0, moved = false, sideways = 0, samples = 0;
  run(mobs, ctxOf(player), 60, () => {
    far = Math.max(far, Math.hypot(m.body.x - START.x, m.body.z - START.z)); topSpeed = Math.max(topSpeed, m.speedNow);
    if (m.speedNow > 0.3) { moved = true; samples++; sideways += Math.abs(Math.cos(Math.atan2(m.body.vx, m.body.vz) - Math.atan2(-Math.sin(m.yaw), -Math.cos(m.yaw)))) < 0.5 ? 1 : 0; }
  });
  check("idle: it scuttles (state scuttle), slowly, and stays within a few blocks of home", moved && m.state === "scuttle" && topSpeed <= CRAB.scuttle + 0.2 && far < CRAB.roam + 2, `top speed ${topSpeed.toFixed(2)}, ${far.toFixed(1)} blocks from home`);
  check("idle: it walks sideways (the body faces across its way)", samples > 20 && sideways / samples > 0.8, `${sideways}/${samples} steps`);
  check("idle: nothing hurts you, no attack sound", log.hits.length === 0 && !log.sounds.some(s => s.name === "ug_crab_snap" || s.name === "ug_crab_clack"));
}

/* ---------- guard: front to you, claws up, 1.6 blocks per second toward you ---------- */
{
  const {mobs} = arena(), player = makePlayer(START.x, -9), m = spawnCrab(mobs);
  let topSpeed = 0, guardAt = null;
  run(mobs, ctxOf(player), 3, t => { if (m.state === "guard") { guardAt ??= t; if (t > guardAt + 1) topSpeed = Math.max(topSpeed, m.speedNow); } });
  const toward = Math.abs(frontAngle(m.yaw, player.x - m.body.x, player.z - m.body.z));
  check("guard: you at 9.5 blocks put it in guard, its front toward you", m.state === "guard" && toward < 0.15, `${m.state}, ${toward.toFixed(2)} rad off`);
  check("guard: it advances toward you at about 1.6 blocks per second", topSpeed > CRAB.advance - 0.25 && topSpeed < CRAB.advance + 0.15, topSpeed.toFixed(2));
}
{ // you at 12 blocks, or 6 blocks above it: no guard
  const {mobs} = arena(), far = makePlayer(START.x, -12.5), m = spawnCrab(mobs);
  run(mobs, ctxOf(far), 3);
  const calmFar = m.state === "scuttle";
  const {mobs: mobs2} = arena(), up = makePlayer(START.x, -3, 6), m2 = spawnCrab(mobs2);
  run(mobs2, ctxOf(up), 3);
  const {mobs: mobs3} = arena(), dead = {...makePlayer(START.x, -2), dead: true}, m3 = spawnCrab(mobs3);
  run(mobs3, ctxOf(dead), 3);
  check("guard: no guard for you 12 blocks away, 6 blocks above, or dead", calmFar && m2.state === "scuttle" && m3.state === "scuttle", `${m.state} ${m2.state} ${m3.state}`);
}

/* ---------- the snap, the shove and the rest ---------- */
{
  const {mobs, log} = arena(), player = makePlayer(START.x + 0.8, -3), ctx = ctxOf(player), m = spawnCrab(mobs);
  const states = []; let windAt = null, restFrom = null, restTo = null, crabAtSnap = null;
  run(mobs, ctx, 6, () => {
    if (states.at(-1) !== m.state) states.push(m.state);
    if (windAt === null && m.state === "snap") windAt = mobs.time;
    if (m.state === "rest" && restFrom === null) { restFrom = mobs.time; crabAtSnap = {x: m.body.x, z: m.body.z}; }
    if (m.state !== "rest" && restFrom !== null && restTo === null) restTo = mobs.time;
  });
  check("snap: the states run guard > snap > rest > guard", /guard,snap,rest,guard/.test(states.join()), states.join(">"));
  const clack = log.sounds.find(s => s.name === "ug_crab_clack"), snap = log.sounds.find(s => s.name === "ug_crab_snap"), first = log.hits[0];
  check("snap: the tell (first clack to the snap) lasts at least 0.6 s, and the hit comes with the snap", !!clack && !!snap && snap.t - clack.t >= TELL_MIN - EPS && first.t >= snap.t - DT, `${(snap.t - clack.t).toFixed(2)} s`);
  check("snap: one snap hurts once: damage 4, knock 6, tag sluice_crab", log.hits.filter(h => h.t < first.t + CRAB.rest).length === 1 && first.amount === CRAB.damage && first.knock === CRAB.knock && first.tag === "sluice_crab", JSON.stringify(first));
  const [vx, vz] = shoveVector(first.fx, first.fz, player.x, player.z, first.knock), dx = player.x - first.fx, dz = player.z - first.fz, d = Math.hypot(dx, dz);
  check("snap: the shove is strong (6) and points straight away from the crab", Math.abs(Math.hypot(vx, vz) - CRAB.knock) < 1e-6 && Math.abs(vx - dx / d * CRAB.knock) < 1e-6 && Math.abs(vz - dz / d * CRAB.knock) < 1e-6 && Math.abs(first.fx - crabAtSnap.x) < 0.2 && Math.abs(first.fz - crabAtSnap.z) < 0.2, `(${vx.toFixed(2)}, ${vz.toFixed(2)}) from ${first.fx.toFixed(2)}, ${first.fz.toFixed(2)}`);
  check("snap: it rests about 1.2 s after the snap", restFrom !== null && restTo !== null && Math.abs(restTo - restFrom - CRAB.rest) < 2 * DT, restFrom === null ? "never rested" : `${(restTo - restFrom).toFixed(2)} s`);
  check("snap: while it rests it does not hit", log.hits.every(h => h.t < restFrom + DT || h.t > restTo));
}
{ // backing out of the wind-up (beyond the reach) dodges the snap
  const {mobs, log} = arena(), player = makePlayer(START.x, -2.3), ctx = ctxOf(player), m = spawnCrab(mobs);
  let dodged = false;
  run(mobs, ctx, 4, () => { if (m.state === "snap" && !dodged) { dodged = true; player.z -= CRAB.reach + 1; } });
  check("snap: you back out during the wind-up: it snaps at nothing, no hit", dodged && log.hits.length === 0 && log.sounds.some(s => s.name === "ug_crab_snap"), `${log.hits.length} hits`);
}

/* ---------- the damage it takes: the real Mobs.hurt ---------- */
{
  /** Command. The health a fresh crab in `state` loses to a blow of BLOW from (fromX, fromZ), facing yaw 0 (toward -z). */
  const lost = (state, fromX, fromZ) => { const {mobs} = arena(), m = spawnCrab(mobs); m.state = state; m.yaw = 0; const before = m.health; mobs.hurt(m, BLOW, fromX, fromZ, 0); return before - m.health; };
  const front = [START.x, START.z - 5], side = [START.x + 5, START.z], back = [START.x, START.z + 5], oblique = [START.x + 5 * Math.sin(1.0), START.z - 5 * Math.cos(1.0)], wide = [START.x + 5 * Math.sin(1.4), START.z - 5 * Math.cos(1.4)];
  check("damage, guard: from the front a quarter (1 of 4)", Math.abs(lost("guard", ...front) - BLOW * CRAB.guardHit) < EPS, `${lost("guard", ...front)}`);
  check("damage, guard: from the side and from the back full (4)", lost("guard", ...side) === BLOW && lost("guard", ...back) === BLOW);
  check("damage, guard: the cone is 70 degrees: 57 degrees off the front a quarter, 80 degrees off full", Math.abs(lost("guard", ...oblique) - BLOW * CRAB.guardHit) < EPS && lost("guard", ...wide) === BLOW);
  check("damage, wind-up (claws still up): from the front a quarter", Math.abs(lost("snap", ...front) - BLOW * CRAB.guardHit) < EPS && lost("snap", ...side) === BLOW);
  check("damage, rest: 1.5x (6) from the front, the side and the back", [front, side, back].every(from => lost("rest", ...from) === BLOW * CRAB.restHit));
  check("damage, idle: full from every side", [front, side, back].every(from => lost("scuttle", ...from) === BLOW));
  const {mobs, log} = arena(), m = spawnCrab(mobs); let died = false; for (let i = 0; i < 20 && !died; i++) died = mobs.hurt(m, 6, START.x + 5, START.z, 0);
  check("a crab dies to 24 health of side blows (4 blows of 6) and drops its meat", died && log.drops.length > 0 && log.drops.every(k => crab.drops.some(([item]) => item === k)), log.drops.join());
}

/* ---------- it never walks into water ---------- */
for (const pool of ["level", "below"]) {
  { // guard: you across the water
    const {mobs} = arena(pool), player = makePlayer(START.x + 8.5, START.z), m = spawnCrab(mobs);
    let edge = -Infinity;
    run(mobs, ctxOf(player), 12, () => { edge = Math.max(edge, m.body.x + m.body.w / 2); });
    check(`water (${pool}): in guard, with you across the water, it comes to the shore and stops there`, edge <= SHORE_X + EPS && m.body.x > SHORE_X - 2, `edge at ${edge.toFixed(2)} (shore ${SHORE_X}), now at ${m.body.x.toFixed(2)}`);
  }
  { // idle: home beside the water, over several random walks (a slight drift toward the shore once slipped through)
    let edge = -Infinity, wet = 0;
    for (const walkSeed of WALK_SEEDS) {
      seed = walkSeed;
      const {mobs} = arena(pool), player = makePlayer(START.x, 60), m = mobs.spawn("sluice_crab", SHORE_X - 1.2, 0, START.z, {home: [SHORE_X, START.z]});
      run(mobs, ctxOf(player), 120, () => { edge = Math.max(edge, m.body.x + m.body.w / 2); if (m.body.y < -0.5) wet++; });
    }
    check(`water (${pool}): idle, its home at the shore, it never enters the water (${WALK_SEEDS.length} random walks)`, edge <= SHORE_X + EPS && wet === 0, `edge at ${edge.toFixed(2)}, ${wet} steps under the ledge`);
  }
}

/* ---------- examples of the pure helpers ---------- */
{
  const src = fs.readFileSync(fileURLToPath(new URL("../src/game/bestiary/underground/falls.js", import.meta.url)), "utf8");
  const examples = [...src.matchAll(/@example (.+?) \/\/ (.+)$/gm)].map(([, expr, want]) => ({expr, want}));
  const exported = Object.keys(fallsModule), values = Object.values(fallsModule), runCode = code => new Function(...exported, `return (${code});`)(...values);
  const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < EPS : JSON.stringify(a) === JSON.stringify(b);
  let bad = 0;
  for (const {expr, want} of examples) { let got; try { got = runCode(expr); } catch (e) { got = e.message; } if (!same(got, runCode(want.replace(/ \(.*\)$/, "")))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); } }
  check(`falls.js: ${examples.length} examples give their results`, bad === 0 && examples.length >= 15);
  for (const name of ["frontAngle", "crabFactor", "shoveVector", "clawPose", "wetColumn", "wetAhead"]) check(`falls.js: ${name} has an example`, examples.some(e => e.expr.includes(`${name}(`)));
}

/* ---------- names and notes ---------- */
{
  const lines = fs.readFileSync(fileURLToPath(new URL("../../../agents/ai_words.txt", import.meta.url)), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  const hits = [];
  for (const text of [crab.name, crab.note]) for (const line of lines) if (new RegExp(`\\b${line}`, "i").test(text)) hits.push(`"${line}" in "${text}"`);
  check("name and note use no word of ai_words.txt", hits.length === 0, hits.join("; "));
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Falls Reach creature checks passed");
