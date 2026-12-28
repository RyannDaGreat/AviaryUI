/**
 * The creatures of the Moon Meadow (agents/plans/underground_biomes.md G1, in the Glowcap Deep): a tall open field under a high roof. Nothing here is hostile.
 *
 *  - capback: a deer with a glowing fungus cap on its back. It grazes in a herd and stays calm. Shears take `capwool` from it (the farm's shear use, farm/uses.js
 *    `USES.capback`): the cap goes bald and grows back after one world day. At dusk the herd walks to water through the farm's dusk drink (`drives.dusk`).
 *  - glow hare: a small hare with a glowing ear tip. It forages in zigzags, bolts from you within 5 blocks, and bolts from a dusk owl within 10 (reaction row).
 *  - dusk owl: a big, silent glider. In its hours it hunts glow hares: it circles one, then the tell (the head swivels, the beak clacks for 0.8 s), then a swoop
 *    that catches it. It ignores you unless you hit it: then it clacks for 0.8 s and swoops at you (damage 3) along a line you can step out of.
 *
 * Times of day: 0 is dawn, 0.25 noon, 0.5 dusk to the sky (ctx.timeOfDay). The owl's hunting hours are the plan's numbers (0.7 to 0.9), see OWL.
 */
import {blk, limb, deco, pair, eyes, legs4, tail, trot, stride, entry, grazer, go, warn, say, steer, drive, heading, hover, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {clamp} from "../../noise.js";
import {move} from "../schema.js";
import {surfaceUnder} from "./ground.js";

/* ---------- numbers ---------- */

/**
 * The capback's numbers. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of bestiary/kit.js `grazer`. `step`: the ledge height it walks up (a deer's legs).
 */
export const CAPBACK = {shy: 7, roam: 10, stroll: 0.9, run: 4, rest: [3, 5], zigzag: 0.2, call: 22, step: 1};
/** The capback's drives (alive/drives.js): at dusk the herd walks to the nearest water and drinks (alive/routines.js). */
const CAPBACK_DRIVES = {dusk: "drink"};
/** The cap's glow: brightness (1 as built), how far it breathes, and how fast (radians per second). */
const CAP_GLOW = {base: 1, pulse: 0.15, rate: 1.5};

/**
 * The hare's numbers. `shy`: it bolts from you within this many blocks, `scare`: for this many seconds (the time a reaction row gives, alive/reactions.js). `roam`, `stroll`,
 * `run`, `rest`, `zigzag` (the weave of its run, radians): the herd walk of `grazer` (the hare makes no idle sound). `leg`: seconds of one foraging leg [least, extra]. `zig`, `zigRate`: the weave of its
 * foraging (radians, and radians per second of the swing between left and right). `hop`: its jump speed; `hopEvery`: seconds between hops; `hopMin`: it hops only when moving faster
 * than this (blocks per second).
 */
export const HARE = {shy: 5, scare: 2.5, roam: 8, stroll: 1.4, run: 4.6, rest: [1, 2], zigzag: 0.9, leg: [1.5, 1.5], zig: 0.6, zigRate: 5, hop: 3.5, hopEvery: 0.5, hopMin: 0.5, step: 0.6};

/**
 * The owl's numbers. Hours: `huntFrom`, `huntTo`: the times of day it hunts in. Hunting: `seekHare`: it looks for a hare within this many blocks; `circle`: seconds it
 * circles the hare, at `radius` blocks; `tell`: the clack's length (at least 0.8 s); `dive`: the swoop's speed; `swoopTime`: the longest swoop; `reach`: it catches
 * (or hits you) within this past touching; `dy`: and within this much in height; `aimLow`: the swoop aims this far above the prey's feet. `damage`, `knock`: its blow on you.
 * `recover`: seconds it climbs away after a swoop; `cooldown`: least seconds between two swoops. Cruise: `height`: [least, extra] blocks over the floor, `roam`, `speed`,
 * `turn` (seconds per new heading: it is slow), `gain`, `climb`: how hard it corrects height (kit `hover`), `wallClimb`: extra height when it hits a wall. `floorEvery`: seconds
 * between looks for the floor under it, `floorScan`: how far down (blocks; the loop must end, and the hall's hills are well inside it). `scan`, `scanSlots`: seconds between looks
 * for a hare, and how many start times the looks of the owls are spread over. The owl makes no idle sound: it is silent.
 */
export const OWL = {huntFrom: 0.7, huntTo: 0.9, seekHare: 14, circle: 3, radius: 4, tell: 0.8, dive: 9, swoopTime: 1.8, reach: 0.8, dy: 1.8, aimLow: 0.3, damage: 3, knock: 4, recover: 2.5, cooldown: 6,
  height: [5, 3], roam: 18, speed: 2, turn: 5, gain: 1.2, climb: 2, wallClimb: 3, floorEvery: 0.5, floorScan: 40, scan: 0.5, scanSlots: 5};
/** What the owl's prey is when it is you (a creature otherwise). */
const PLAYER = "player";
/** The kind key of a glow hare (the owl hunts it). */
const HARE_KIND = "glow_hare";
/** The owl's wing angles (radians from hanging down; 1.5 is out flat): `glide` held out, `fold` tucked back in the swoop. `glideFlap`, `glideRate`: its slow flap; `flap`, `flapRate`: the strong flap of its climb. */
const WING = {glide: 1.5, fold: 0.5, glideFlap: 0.12, glideRate: 1.2, flap: 0.5, flapRate: 6};
/** The tell's pose: the head sweeps `swivel` radians to each side (at `swivelRate` radians per second), easing out as the tell ends; the beak opens `jaw` radians, `clackRate` times a second. */
const CLACK = {swivel: 0.9, swivelRate: 9, jaw: 0.5, hz: 7};
/** The owl's talons hang this far forward (radians about x) in flight, and the ear tip's brightness while a hare bolts (1 is as built). */
const TALON_TUCK = 0.6, BOLT_GLOW = 1.4;
/** How far (radians) the diving owl pitches its nose per block per second of fall, and the most it pitches. */
const DIVE_PITCH = {per: 0.05, max: 0.6};

/* ---------- pure helpers ---------- */

/**
 * Pure function. The cap's brightness at a time: breathes round its base.
 *
 * @param {number} t - seconds @returns {number}
 * @example capGlow(0) // 1
 * @example capGlow(Math.PI / 3) // 1.15
 */
export const capGlow = t => CAP_GLOW.base + Math.sin(t * CAP_GLOW.rate) * CAP_GLOW.pulse;

/**
 * Pure function. The weave of the hare's foraging: a swing to one side, then the other, `amp` radians each way, switching `rate` times per 2 pi seconds.
 *
 * @param {number} t - seconds @param {number} rate - radians per second of the underlying sine @param {number} amp - radians
 * @returns {number} +amp or -amp
 * @example zigzag(0.1, 4, 0.6) // 0.6
 * @example zigzag(1, 4, 0.6) // -0.6
 */
export const zigzag = (t, rate, amp) => Math.sign(Math.sin(t * rate)) * amp;

/**
 * Pure function. Whether the owl is out hunting at a time of day.
 *
 * @param {number} t - time of day, 0..1 @returns {boolean}
 * @example huntHours(0.75) // true
 * @example huntHours(0.25) // false
 * @example huntHours(0.95) // false
 */
export const huntHours = t => t >= OWL.huntFrom && t <= OWL.huntTo;

/**
 * Pure function. The heading (yaw, 0 faces -z) of a creature circling a centre counter-clockwise at a radius: along the circle, drifting in when it is wider than the
 * radius and out when it is narrower.
 *
 * @param {number} dx @param {number} dz - from the centre to the creature @param {number} radius - blocks
 * @returns {number} yaw in radians
 * @example orbitHeading(4, 0, 4) // Math.PI
 * @example orbitHeading(8, 0, 4) // 3 * Math.PI / 4
 */
export function orbitHeading(dx, dz, radius) {
  const r = Math.hypot(dx, dz) || 1, pull = clamp((r - radius) / radius, -1, 1);
  return heading(-dz / r - dx / r * pull, dx / r - dz / r * pull);
}

/**
 * Pure function. The owl's pose in a state: wing angle (both wings), head turn about y, beak opening. In the tell (`u` is its progress, 0 to 1) the head sweeps from side to
 * side, easing to straight ahead at the end, and the beak clacks; in the swoop the wings fold; while it climbs away they beat; otherwise they hold out and move slowly.
 *
 * @param {string} state - the owl's state @param {number} u - progress through the tell, 0 to 1 @param {number} t - seconds (its age)
 * @returns {{wing: number, head: number, jaw: number}}
 * @example owlPose("swoop", 0, 0).wing // 0.5
 * @example owlPose("tell", 1, 0.3).head // 0
 * @example owlPose("tell", 1, 0.25 / 7).jaw // 0.5
 * @example owlPose("glide", 0, 0) // {wing: 1.5, head: 0, jaw: 0}
 */
export function owlPose(state, u, t) {
  if (state === "tell") return {wing: WING.glide, head: CLACK.swivel * (1 - u) * Math.sin(t * CLACK.swivelRate), jaw: Math.max(0, Math.sin(t * CLACK.hz * Math.PI * 2)) * CLACK.jaw};
  if (state === "swoop") return {wing: WING.fold, head: 0, jaw: 0};
  if (state === "recover") return {wing: WING.glide + Math.sin(t * WING.flapRate) * WING.flap, head: 0, jaw: 0};
  return {wing: WING.glide + Math.sin(t * WING.glideRate) * WING.glideFlap, head: 0, jaw: 0};
}

/* ---------- capback ---------- */

const CAPBACK_HIDE = "#b8b3a2", CAPBACK_BELLY = "#dcd8c8", CAPBACK_LEG = "#8d8878", CAPBACK_NOSE = "#6a5f58", CAPBACK_EYE = "#1b1714", CAP_TOP = "#6fe6d0", CAP_RIM = "#46c4b0", CAP_SPOT = "#d6fff4", CAPBACK_STALK = "#d8d2bc";

/**
 * Command. One AI step of the capback: the herd walk of `grazer` ("graze", "walk", "flee"; at dusk the farm's drink routine sets its spot, which `grazer` walks to). When
 * it has been sheared (`m.shorn`, set by farm/care.js) it makes a snip sound once.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function capbackAi(a) {
  const {m} = a, S = m.bst;
  if (S.shorn === undefined) S.shorn = !!m.shorn; // a creature loaded already bald does not snip
  if (m.shorn && !S.shorn) say(a, "ug_capback_snip");
  S.shorn = !!m.shorn;
  return grazer(a, CAPBACK);
}

const capback = entry("capback", {
  def: {name: "Capback", note: "A pale deer with a glowing cap. Shear it for capwool.", size: [1, 1.3], health: 20, speed: CAPBACK.stroll, cap: 12,
    herd: [4, 8], weight: 0.6, step: CAPBACK.step, drives: CAPBACK_DRIVES, blood: [0.8, 0.8, 0.7], drops: [["chop", 1, 2, 1], ["capwool", 1, 1, 1]], snd: {idle: "ug_capback_call", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "grass", rarity: 2, catch: 0.5, size: "medium", moves: [move("soft_nudge", "Soft Nudge", "beast", 2, "melee"), move("cap_glow", "Cap Glow", "light", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.12, 0.7, 0.12], [sx * 0.2, 0.72, sz * 0.36], CAPBACK_LEG)),
    blk("body", "root", [0.5, 0.5, 1], [0, 0.95, 0], CAPBACK_HIDE),
    deco("belly", "body", [0.44, 0.1, 0.8], [0, -0.22, 0], CAPBACK_BELLY), deco("tailStub", "body", [0.1, 0.16, 0.08], [0, 0.14, 0.52], CAPBACK_BELLY),
    deco("neck", "body", [0.22, 0.5, 0.24], [0, 0.34, -0.48], CAPBACK_HIDE),
    blk("head", "body", [0.24, 0.26, 0.4], [0, 0.62, -0.6], CAPBACK_HIDE),
    deco("muzzle", "head", [0.16, 0.14, 0.14], [0, -0.06, -0.24], CAPBACK_BELLY), deco("nose", "head", [0.1, 0.06, 0.03], [0, -0.04, -0.32], CAPBACK_NOSE),
    ...pair("ear", "head", [0.16, 0.07, 0.1], [0.18, 0.1, 0.1], CAPBACK_LEG, {rot: [0, 0, 0.5]}), ...eyes("head", 0.11, 0.05, -0.1, 0.05, CAPBACK_EYE),
    deco("stalk", "body", [0.16, 0.14, 0.16], [0, 0.31, 0.1], CAPBACK_STALK),
    blk("cap", "body", [0.95, 0.12, 0.8], [0, 0.42, 0.1], CAP_RIM, {glow: true}),
    blk("capTop", "cap", [0.62, 0.14, 0.52], [0, 0.12, 0], CAP_TOP, {glow: true}),
    ...pair("spot", "capTop", [0.1, 0.04, 0.1], [0.18, 0.09, 0.05], CAP_SPOT, {glow: true}), ...pair("spotBack", "capTop", [0.08, 0.04, 0.08], [0.1, 0.09, -0.12], CAP_SPOT, {glow: true}),
  ],
  ai: capbackAi,
  /** Command. Poses the legs (a walk), the head (down to graze), the cap (hidden while sheared, breathing otherwise). */
  anim(m, {set, P}) {
    trot(set, stride(m, 0.7, 0.3));
    set("head", m.state === "graze" ? -0.5 + Math.sin(m.age * 3 + m.id) * 0.08 : 0);
    P.cap.visible = !m.shorn;
    glowLevel(m, capGlow(m.age + m.id));
  },
});

/* ---------- glow hare ---------- */

const HARE_FUR = "#b9a58c", HARE_BACK = "#8f7c66", HARE_BELLY = "#e6dccb", HARE_EAR = "#a8937c", HARE_EAR_IN = "#e3b6a8", HARE_NOSE = "#d98a8a", HARE_EYE = "#17120e", HARE_TIP = "#ffe9a0";

/**
 * Command. One foraging step of the hare: legs of walking, each along one heading with a weave of `HARE.zig` radians to the left and right (a zigzag), each followed by a pause
 * head down. A leg that has strayed beyond HARE.roam blocks from home turns toward it.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function forage(a) {
  const {m} = a, b = m.body, walking = () => m.state === "forage";
  if (m.state === "flee") go(m, "graze", 0); // the bolt is over
  if (m.timer <= 0) {
    if (walking()) go(m, "graze", HARE.rest[0] + Math.random() * HARE.rest[1]);
    else { go(m, "forage", HARE.leg[0] + Math.random() * HARE.leg[1]); m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > HARE.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2; }
  }
  steer(a, m.dir + (walking() ? zigzag(m.age, HARE.zigRate, HARE.zig) : 0), walking() ? HARE.stroll : 0);
  return drive(a, {step: HARE.step});
}

/**
 * Command. One AI step of the hare. It bolts (the herd walk's flee, `grazer`) from you within HARE.shy blocks whether you are still or not, from a hit, and from a reaction row
 * (the owl); the first step of a bolt thumps a hind foot. It hops while it moves. Calm, it forages (`forage`).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function hareAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  if (!p.dead && a.dist < HARE.shy) { m.fleeTimer = Math.max(m.fleeTimer, HARE.scare); m.fleeFrom = {x: p.x, z: p.z}; } // the same mark a reaction row leaves
  const alarmed = m.provoked > 0 || m.fleeTimer > 0 || S.fleeT > 0;
  if (alarmed && !S.bolted) say(a, "ug_hare_thump");
  S.bolted = alarmed;
  S.hopT = (S.hopT ?? 0) - dt;
  if (b.onGround && m.speedNow > HARE.hopMin && S.hopT <= 0) { b.vy = HARE.hop; b.onGround = false; S.hopT = HARE.hopEvery; }
  return alarmed ? grazer(a, HARE) : forage(a);
}

const glow_hare = entry("glow_hare", {
  def: {name: "Glow Hare", note: "A lit-eared hare. It zigzags through grass and bolts from you.", size: [0.4, 0.4], health: 4, speed: HARE.stroll, cap: 10,
    weight: 0.2, blood: [0.8, 0.7, 0.5], drops: [["chop", 1, 1, 0.5]], snd: {idle: "ug_hare_thump", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "light", rarity: 2, catch: 0.6, size: "tiny", moves: [move("hind_kick", "Hind Kick", "beast", 2, "melee"), move("glint", "Glint", "light", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", sz < 0 ? [0.06, 0.18, 0.06] : [0.1, 0.24, 0.1], [sx * 0.09, sz < 0 ? 0.18 : 0.24, sz * 0.12], HARE_BACK)),
    blk("body", "root", [0.26, 0.26, 0.42], [0, 0.26, 0.02], HARE_FUR),
    deco("back", "body", [0.2, 0.06, 0.34], [0, 0.14, 0.02], HARE_BACK), deco("belly", "body", [0.2, 0.08, 0.3], [0, -0.1, 0], HARE_BELLY), deco("scut", "body", [0.1, 0.1, 0.08], [0, 0.04, 0.24], HARE_BELLY),
    blk("head", "body", [0.2, 0.2, 0.22], [0, 0.1, -0.3], HARE_FUR),
    deco("snout", "head", [0.1, 0.08, 0.1], [0, -0.04, -0.14], HARE_BELLY), deco("nose", "head", [0.04, 0.04, 0.03], [0, -0.02, -0.2], HARE_NOSE),
    ...pair("ear", "head", [0.05, 0.3, 0.06], [0.06, 0.24, 0.02], HARE_EAR), ...pair("earIn", "head", [0.03, 0.22, 0.03], [0.06, 0.24, 0], HARE_EAR_IN),
    ...pair("tip", "head", [0.06, 0.08, 0.07], [0.06, 0.42, 0.02], HARE_TIP, {glow: true}), ...eyes("head", 0.1, 0.05, -0.08, 0.04, HARE_EYE),
  ],
  ai: hareAi,
  /** Command. Poses the legs (a bound), the head (down to graze) and the ear tip's glow (brighter while it bolts). */
  anim(m, {set}) {
    trot(set, stride(m, 1.6, 0.5, 0.9));
    set("head", m.state === "graze" ? -0.5 + Math.sin(m.age * 6 + m.id) * 0.1 : 0);
    glowLevel(m, m.state === "flee" ? BOLT_GLOW : CAP_GLOW.base);
  },
});

/* ---------- dusk owl ---------- */

const OWL_FEATHER = "#8c7f6c", OWL_WING = "#6f6455", OWL_BELLY = "#d9cfba", OWL_DISC = "#e8e0cc", OWL_BEAK = "#d8a24a", OWL_EYE = "#f0c850", OWL_TALON = "#4a4036";

/** Query. The body of the owl's prey: you (the `ctx.player` snapshot), or a creature's body. @param {object} a - an AI step @param {string|object} prey - PLAYER or a creature */
const preyBody = (a, prey) => prey === PLAYER ? a.ctx.player : prey.body;

/** Query. Whether the prey can still be hunted: you alive, or a creature that is alive and in the world. */
const preyAlive = (a, prey) => prey === PLAYER ? !a.ctx.player.dead : !prey.removed && prey.health > 0;

/** Query. The owl's height over the floor it flies at: picked once, a little different for each owl. */
const altitude = S => S.alt ??= OWL.height[0] + Math.random() * OWL.height[1];

/**
 * Query (cached). The height of the floor under the owl: the first firm block under it, looked up every OWL.floorEvery seconds (the kit's `groundY` reads the top of the whole
 * column, which is the roof of the world here). Over a gap deeper than OWL.floorScan it keeps the last height it saw.
 *
 * @param {object} a - an AI step @returns {number}
 */
function floorUnder(a) {
  const {m, mobs} = a, b = m.body, S = m.bst;
  if (!(S.floorAt > mobs.time - OWL.floorEvery)) { S.floorAt = mobs.time; S.floor = surfaceUnder(mobs.world, b.x, b.y, b.z, OWL.floorScan)?.y ?? S.floor ?? b.y - altitude(S); }
  return S.floor;
}

/** Command. Flies one step along a heading at a speed, holding its height over the floor (and climbing when it meets a wall). Returns true (drive). */
function cruise(a, yaw, speed) {
  const {m} = a, b = m.body;
  steer(a, yaw, speed, {fly: true});
  hover(a, floorUnder(a) + altitude(m.bst) + (b.hitWall ? OWL.wallClimb : 0), {gain: OWL.gain, max: OWL.climb});
  return drive(a, {gravity: 0, jump: 0});
}

/**
 * Command. Starts the tell: the owl stops, faces its prey, the head swivels and the beak clacks for OWL.tell seconds (the model blinks).
 *
 * @param {object} a - an AI step @param {string|object} prey - PLAYER or a creature
 */
function startTell(a, prey) {
  const {m} = a;
  m.bst.prey = prey; go(m, "tell", OWL.tell); warn(m, OWL.tell); say(a, "ug_owl_clack");
}

/**
 * Command. Starts the swoop: a committed dive along a straight line (on you: at where you stand now; on a hare: it follows the hare).
 *
 * @param {object} a - an AI step
 */
function startSwoop(a) {
  const {m} = a, S = m.bst, q = preyBody(a, S.prey);
  S.aim = {x: q.x, y: q.y + OWL.aimLow, z: q.z};
  go(m, "swoop", OWL.swoopTime); say(a, "ug_owl_swoop");
}

/**
 * Command. The end of a swoop (hit, caught, missed or blocked): it climbs away and rests from hunting for OWL.cooldown seconds.
 *
 * @param {object} a - an AI step
 */
function endSwoop(a) {
  const {m} = a, S = m.bst, b = m.body;
  S.prey = null; S.cool = OWL.cooldown; m.dir = a.toP + Math.PI;
  b.vx *= 0.3; b.vz *= 0.3;
  go(m, "recover", OWL.recover);
}

/**
 * Command. One step of the swoop: flies at the aim at OWL.dive. Near enough it catches the hare (`mobs.kill`, eaten: no drops, like alive/hunt.js) or hits you for OWL.damage;
 * it ends on a hit, on a wall, when the prey is gone, or after OWL.swoopTime.
 *
 * @param {object} a - an AI step @returns {true}
 */
function swoop(a) {
  const {m, mobs} = a, b = m.body, S = m.bst, prey = S.prey, q = preyBody(a, prey);
  if (!preyAlive(a, prey)) { endSwoop(a); return drive(a, {gravity: 0, jump: 0}); }
  if (prey !== PLAYER) S.aim = {x: q.x, y: q.y + OWL.aimLow, z: q.z};
  const dx = S.aim.x - b.x, dy = S.aim.y - b.y, dz = S.aim.z - b.z, len = Math.hypot(dx, dy, dz) || 1;
  b.vx = dx / len * OWL.dive; b.vy = dy / len * OWL.dive; b.vz = dz / len * OWL.dive;
  a.face(heading(dx, dz));
  const caught = prey === PLAYER ? touching(a, b.w / 2 + OWL.reach, OWL.dy) : Math.hypot(q.x - b.x, q.z - b.z) <= (b.w + q.w) / 2 + OWL.reach && Math.abs(q.y - b.y) < OWL.dy;
  if (caught) { if (prey === PLAYER) hurtPlayer(a, OWL.damage * power(m), OWL.knock, "dusk_owl"); else mobs.kill(prey, true); endSwoop(a); }
  else if (m.timer <= 0 || b.hitWall) endSwoop(a);
  return drive(a, {gravity: 0, jump: 0});
}

/**
 * Command. One AI step of the dusk owl. States: "glide" (a slow cruise round home), "circle" (round a hare it found within OWL.seekHare in its hours, for OWL.circle s),
 * "tell" (still, facing its prey, head swivelling, beak clacking for OWL.tell s; dropped when the prey is gone), "swoop" (a committed dive, see `swoop`), "recover"
 * (climbs away for OWL.recover s). It ignores you unless you hit it: then it makes the tell and swoops at you once it is free (not already diving or cooling down).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function owlAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  if (m.provoked > (S.hitSeen ?? 0)) S.angry = true; // provoked counts down: a rise is a new hit
  S.hitSeen = m.provoked;
  if (m.state === "swoop") return swoop(a);
  if (m.state === "recover") { if (m.timer <= 0) go(m, "glide", 0); return cruise(a, m.dir, OWL.speed); }
  if (m.state === "tell") {
    const q = preyBody(a, S.prey);
    if (!preyAlive(a, S.prey)) { go(m, "glide", 0); S.prey = null; m.tell = 0; }
    else {
      a.face(heading(q.x - b.x, q.z - b.z));
      if (m.timer <= 0) startSwoop(a);
      return cruise(a, m.dir, 0);
    }
  }
  if (m.state === "circle") {
    const hare = S.prey;
    if (!preyAlive(a, hare)) { go(m, "glide", 0); S.prey = null; }
    else if (m.timer <= 0) { startTell(a, hare); return cruise(a, m.dir, 0); }
    else { m.dir = orbitHeading(b.x - hare.body.x, b.z - hare.body.z, OWL.radius); return cruise(a, m.dir, OWL.speed); }
  }
  if (S.angry && S.cool <= 0 && !p.dead) { S.angry = false; startTell(a, PLAYER); return cruise(a, m.dir, 0); }
  if (huntHours(ctx.timeOfDay) && S.cool <= 0) {
    S.scanT = (S.scanT ?? (m.id % OWL.scanSlots) * OWL.scan / OWL.scanSlots) - dt;
    if (S.scanT <= 0) { S.scanT = OWL.scan; S.hare = mobs.grid.nearest(b.x, b.z, OWL.seekHare, o => o.kind === HARE_KIND && o.health > 0, m); }
    if (S.hare && preyAlive(a, S.hare)) { S.prey = S.hare; go(m, "circle", OWL.circle); return cruise(a, m.dir, OWL.speed); }
  }
  if (m.state !== "glide" || m.timer <= 0) {
    go(m, "glide", OWL.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > OWL.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2;
  }
  return cruise(a, m.dir, OWL.speed);
}

const dusk_owl = entry("dusk_owl", {
  def: {name: "Dusk Owl", note: "A silent owl that hunts glow hares at dusk. Harmless unless hit.", size: [0.9, 0.8], health: 10, speed: OWL.speed, cap: 2,
    fly: true, herd: [1, 1], weight: 0.3, blood: [0.8, 0.5, 0.4], drops: [["feather", 1, 3, 1]], snd: {idle: "ug_owl_clack", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "air", rarity: 3, catch: 0.35, size: "small", moves: [move("silent_dive", "Silent Dive", "air", 4, "melee"), move("stare", "Stare", "shadow", 0, "buff")]}},
  model: () => [
    limb("legL", "root", [0.06, 0.2, 0.06], [-0.1, 0.22, 0.02], OWL_TALON), limb("legR", "root", [0.06, 0.2, 0.06], [0.1, 0.22, 0.02], OWL_TALON),
    blk("body", "root", [0.5, 0.46, 0.6], [0, 0.45, 0], OWL_FEATHER),
    deco("belly", "body", [0.4, 0.3, 0.46], [0, -0.1, -0.06], OWL_BELLY), deco("back", "body", [0.4, 0.06, 0.5], [0, 0.22, 0.04], OWL_WING),
    tail("tail", "body", [0.3, 0.05, 0.4], [0, 0.02, 0.3], OWL_WING),
    limb("wingL", "body", [0.04, 0.85, 0.55], [-0.25, 0.16, 0], OWL_WING), limb("wingR", "body", [0.04, 0.85, 0.55], [0.25, 0.16, 0], OWL_WING),
    blk("head", "body", [0.5, 0.4, 0.4], [0, 0.34, -0.22], OWL_FEATHER),
    deco("disc", "head", [0.4, 0.3, 0.02], [0, -0.02, -0.21], OWL_DISC), deco("beakTop", "head", [0.08, 0.07, 0.1], [0, -0.07, -0.26], OWL_BEAK),
    blk("jaw", "head", [0.07, 0.04, 0.09], [0, -0.13, -0.24], OWL_BEAK),
    ...pair("tuft", "head", [0.07, 0.12, 0.05], [0.18, 0.24, 0.02], OWL_WING), ...eyes("head", 0.12, 0.05, -0.2, 0.09, OWL_EYE),
  ],
  ai: owlAi,
  /** Command. Poses the wings, the head (swivelling in the tell), the beak (clacking) and the dive's pitch. */
  anim(m, {set, g}) {
    const pose = owlPose(m.state, m.state === "tell" ? progress(m.timer, OWL.tell) : 0, m.age + m.id);
    set("wingL", 0, 0, -pose.wing); set("wingR", 0, 0, pose.wing);
    set("legL", TALON_TUCK); set("legR", TALON_TUCK);
    set("head", 0, pose.head); set("jaw", pose.jaw);
    if (m.state === "swoop") g.rotation.x = clamp(m.body.vy * DIVE_PITCH.per, -DIVE_PITCH.max, DIVE_PITCH.max);
  },
});

export const MEADOW_KINDS = {capback, glow_hare, dusk_owl};
