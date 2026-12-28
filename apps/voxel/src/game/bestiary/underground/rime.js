/**
 * The creatures of Rime Hollows (the ice cave): two hostile kinds, both made of ice.
 *
 *  - rime lurker: a low crystalline four-legged shape with pale blue spikes on its back. It lies perfectly still, looking like part of the floor. You within 4.5 blocks
 *    (and within 2 in height): the spikes rattle for 0.7 s (the tell), then it lunges about 3 blocks along one straight line (damage 5, knock 4), goes back to where it lay,
 *    rests for 3 s with its guard down (1.5x damage), then lies again. A carried light does not bother it. It hurts the player with the tag "rime_lurker".
 *  - frost wisp: a small floating cold light. It drifts toward you at 1.3 blocks per second, about 1.5 blocks over the floor, bobbing. Within 1.2 blocks it bursts
 *    (damage 3, knock 2, tag "frost_wisp") and is gone. One hit kills it (health 4). It shines, so it shows from afar in the dark.
 *
 * The chill that the tags "rime_lurker" and "frost_wisp" add is applied by game.js hurtPlayer, not here.
 */
import {part, blk, limb, deco, tail, pair, legs4, trot, stride, entry, go, warn, say, steer, drive, heading, hover, touching, hurtPlayer, power, glowLevel} from "../kit.js";
import {progress, AIM_HEIGHT} from "../../enemies/kit.js";
import {move} from "../schema.js";
import {LAVA, lavaSafe} from "./orchard.js";
import {surfaceUnder} from "./ground.js";

/* ---------- numbers ---------- */

/** The item key of the lurker's rare drop. */
const GEM_KEY = "frostgem";
/**
 * The lurker's numbers. `trigger`: you this near (horizontal) and within `dy` in height start the rattle; `slack`: the rattle is dropped when you get this much farther
 * than `trigger`. `tell`: the rattle's length in seconds (at least 0.6 s). `lunge`: the strike's speed; `distance`: it ends the strike after this many blocks (it stops
 * dead there and turns back); `strikeMax`: seconds after which a strike that is stuck ends anyway. `reach`: how far past the touching distance the spikes hit.
 * `damage`, `knock`. `retreat`: its speed back to where it lay, `nest`: how near that counts as back, `retreatMax`: seconds after which it rests wherever it is.
 * `restTime`: seconds it rests, `restHit`: damage taken then (times). `cooldown`: least seconds between two rattles. `gem`: chance of one frostgem when it dies.
 */
export const LURKER = {trigger: 4.5, slack: 1, dy: 2, tell: 0.7, lunge: 7, distance: 2.6, strikeMax: 0.8, reach: 1.4, damage: 5, knock: 4, retreat: 2.5, nest: 0.4, retreatMax: 3,
  restTime: 3, restHit: 1.5, cooldown: 1.5, gem: 0.1};
/** The rattle of the crest (radians): how fast it shakes and how far (rate, amp), at full tell; and the lurker's eye glow (1 = as built): calm, what the rattle adds, spent. */
export const RATTLE = {rate: 70, amp: 0.07}, EYE_GLOW = {calm: 0.4, rattle: 0.9, spent: 0.3, hunt: 1.3};

/**
 * The wisp's numbers. `sight`: it drifts toward you from this far (horizontal). `speed`: its drift; `height`: blocks over the floor (and over your feet) it floats at;
 * `bob`, `bobRate`: the sway of its float (blocks, radians per second); `floorScan`: how far down it looks for the floor. `climb`: the vertical pull (bestiary/kit.js `hover`),
 * `hop`: blocks it rises when it is stuck on a wall. `burst`: it bursts when you are this near (horizontal) and within `burstDy` in height of your chest. `damage`, `knock`.
 * `roam`, `turn`: its wander round home and seconds per heading. `light`: the light level it gives (mobs.js `lights`). `call`: seconds between idle chimes.
 */
export const WISP = {sight: 14, speed: 1.3, height: 1.5, bob: 0.15, bobRate: 2, floorScan: 8, climb: {gain: 1.5, max: 1.5}, hop: 1.5, burst: 1.2, burstDy: 1, damage: 3, knock: 2,
  roam: 6, turn: 3, light: 6, call: 10};
/** The flakes that orbit the wisp's core sit at these heights (blocks over the core's middle) and this far out; they turn at `rate` (radians per second). The glow pulses by `pulse` (share of full) at `pulseRate` (radians per second). */
export const ORBIT = {heights: [0.1, -0.05, 0.02], radius: 0.22, rate: 1.4, pulse: 0.2, pulseRate: 3};

/* ---------- pure helpers ---------- */

/**
 * Pure function. How much of a blow a lurker takes: more while it rests after a lunge.
 *
 * @param {string} state - the lurker's state
 * @returns {number} factor on the damage
 * @example lurkerFactor("rest") // 1.5
 * @example lurkerFactor("lie") // 1
 */
export const lurkerFactor = state => state === "rest" ? LURKER.restHit : 1;

/**
 * Pure function. The shake (radians) of the lurker's crest: nothing while it lies still, rising through the rattle (`u`, progress through the tell, 0 to 1).
 *
 * @param {string} state - the lurker's state @param {number} u - progress through the tell, 0 to 1 @param {number} t - seconds (its age)
 * @returns {number}
 * @example rattleAngle("lie", 0.5, 1) // 0
 * @example rattleAngle("rattle", 1, Math.PI / 2 / RATTLE.rate) // RATTLE.amp
 * @example rattleAngle("rattle", 0.5, Math.PI / 2 / RATTLE.rate) // RATTLE.amp / 2
 */
export const rattleAngle = (state, u, t) => state === "rattle" ? Math.sin(t * RATTLE.rate) * RATTLE.amp * u : 0;

/**
 * Pure function. How bright the lurker's eyes shine (1 = as built): dim while it lies, rising through the rattle, bright through the lunge and the retreat, dim at rest.
 *
 * @param {string} state - the lurker's state @param {number} u - progress through the tell, 0 to 1
 * @returns {number}
 * @example eyeGlow("lie", 0) // 0.4
 * @example eyeGlow("rattle", 1) // 1.3
 * @example eyeGlow("rest", 0) // 0.3
 */
export function eyeGlow(state, u) {
  if (state === "rattle") return EYE_GLOW.calm + EYE_GLOW.rattle * u;
  if (state === "lunge" || state === "retreat") return EYE_GLOW.hunt;
  return state === "rest" ? EYE_GLOW.spent : EYE_GLOW.calm;
}

/**
 * Pure function. Whether a wisp bursts: you within WISP.burst blocks (horizontal) and the wisp's middle within WISP.burstDy of your chest in height.
 *
 * @param {number} dist - horizontal blocks to the player @param {number} dy - the wisp's middle minus the player's chest, blocks
 * @returns {boolean}
 * @example bursts(1, 0.5) // true
 * @example bursts(3, 0) // false (too far)
 * @example bursts(1, 2) // false (too high)
 */
export const bursts = (dist, dy) => dist < WISP.burst && Math.abs(dy) < WISP.burstDy;

/**
 * Pure function. The orbit angle (radians) of flake `i` of the wisp at time `t`: the flakes sit evenly round the core and turn together.
 *
 * @param {number} i - flake number, 0 to the last @param {number} t - seconds (its age)
 * @returns {number}
 * @example flakeAngle(0, 0) // 0
 * @example flakeAngle(1, 0) // 2 * Math.PI / 3
 * @example flakeAngle(0, 1) // ORBIT.rate
 */
export const flakeAngle = (i, t) => i * 2 * Math.PI / ORBIT.heights.length + t * ORBIT.rate;

/* ---------- rime lurker ---------- */

const LURKER_SKIN = "#5a8db5", LURKER_DARK = "#27486b", LURKER_LEG = "#355f88", SPIKE = "#d6f1ff", SPIKE_MID = "#a6d6f0", LURKER_EYE = "#c4f6ff";
/** The back spikes: [x, z, height, lean x, lean z] on the crest (blocks, radians). Heights run from 0.2 to 0.4 over a crest 0.55 high. */
const SPIKES = [[0, -0.18, 0.34, -0.15, 0], [0.14, 0, 0.4, 0, 0.18], [-0.14, 0.05, 0.36, 0, -0.18], [0, 0.16, 0.3, 0.15, 0], [0.18, -0.2, 0.22, -0.1, 0.2], [-0.18, -0.16, 0.24, -0.1, -0.2], [0.06, 0.3, 0.2, 0.3, 0]];

/**
 * Command. One AI step of the rime lurker. States: "lie" (still on the floor, wherever it spawned), "rattle" (the tell, LURKER.tell s: facing you, spikes shaking, a crackle;
 * dropped when you back off beyond LURKER.trigger + LURKER.slack), "lunge" (a committed straight lunge; hurts once on touching; it stops short of lava), "retreat" (back to
 * where it lay), "rest" (LURKER.restTime s, guard down), then "lie" again. A carried light changes nothing.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function lurkerAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const near = distance => !p.dead && a.dist < distance && Math.abs(p.y - b.y) < LURKER.dy;
  if (m.state === "rattle") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    if (!near(LURKER.trigger + LURKER.slack)) { go(m, "lie", 0); S.cool = LURKER.cooldown; m.tell = 0; } // you backed off
    else if (m.timer <= 0) { m.dir = a.toP; S.struck = false; S.from = {x: b.x, z: b.z}; go(m, "lunge", LURKER.strikeMax); say(a, "ug_lurker_lunge"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "lunge") {
    const lavaAhead = lavaSafe(a, m.dir, LAVA.ground, true) !== m.dir;
    steer(a, m.dir, LURKER.lunge);
    if (!S.struck && touching(a, b.w / 2 + LURKER.reach, LURKER.dy)) { S.struck = true; hurtPlayer(a, LURKER.damage * power(m), LURKER.knock, "rime_lurker"); }
    if (S.struck || b.hitWall || lavaAhead || m.timer <= 0 || Math.hypot(b.x - S.from.x, b.z - S.from.z) >= LURKER.distance) { b.vx = b.vz = 0; go(m, "retreat", LURKER.retreatMax); } // the lunge is spent: no coasting on
    return drive(a, {jump: 0});
  }
  if (m.state === "retreat") {
    const dx = m.home[0] - b.x, dz = m.home[1] - b.z;
    steer(a, lavaSafe(a, heading(dx, dz), LAVA.ground), LURKER.retreat);
    if (Math.hypot(dx, dz) <= LURKER.nest || m.timer <= 0) go(m, "rest", LURKER.restTime);
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "lie", 0); S.cool = LURKER.cooldown; }
    return drive(a, {jump: 0});
  }
  m.state = "lie"; // a new creature starts "idle"
  steer(a, 0, 0, {face: false});
  if (S.cool <= 0 && near(LURKER.trigger)) { go(m, "rattle", LURKER.tell); warn(m, LURKER.tell); say(a, "ug_lurker_rattle"); }
  return drive(a, {jump: 0});
}

const rime_lurker = entry("rime_lurker", {
  def: {name: "Rime Lurker", note: "Ice spikes that look like floor. Back off when they rattle.",
    size: [0.9, 0.9], health: 26, speed: LURKER.retreat, hostile: true, danger: 2, cap: 5, weight: 0.3, blood: [0.7, 0.9, 1], drops: [[GEM_KEY, 1, 1, LURKER.gem]],
    snd: {idle: "ug_lurker_rattle", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "ice", rarity: 3, catch: 0.3, size: "small", moves: [move("spike_lunge", "Spike Lunge", "ice", 5, "melee"), move("rime_guard", "Rime Guard", "ice", 2, "buff")]}},
  model: () => [
    blk("body", "root", [0.7, 0.34, 0.74], [0, 0.42, 0.04], LURKER_SKIN),
    deco("belly", "body", [0.66, 0.08, 0.7], [0, -0.14, 0], LURKER_DARK), deco("flank", "body", [0.72, 0.1, 0.5], [0, -0.04, 0.1], LURKER_DARK),
    blk("crest", "body", [0.5, 0.1, 0.55], [0, 0.2, 0.02], LURKER_DARK),
    ...SPIKES.map(([x, z, h, tx, tz], i) => deco(`spike${i}`, "crest", [0.1, h, 0.1], [x, 0.05 + h / 2, z], i % 2 ? SPIKE_MID : SPIKE, {rot: [tx, 0, tz]})),
    blk("head", "body", [0.4, 0.28, 0.3], [0, 0.02, -0.5], LURKER_SKIN),
    deco("brow", "head", [0.42, 0.06, 0.3], [0, 0.14, 0], LURKER_DARK), deco("browSpikeL", "head", [0.07, 0.2, 0.07], [-0.12, 0.2, 0.04], SPIKE, {rot: [-0.3, 0, -0.2]}), deco("browSpikeR", "head", [0.07, 0.2, 0.07], [0.12, 0.2, 0.04], SPIKE, {rot: [-0.3, 0, 0.2]}),
    ...pair("eye", "head", [0.08, 0.05, 0.04], [0.12, 0.03, -0.16], LURKER_EYE, {glow: true}),
    ...legs4((n, sx, sz) => limb(n, "root", [0.14, 0.3, 0.14], [sx * 0.3, 0.3, sz * 0.25], LURKER_LEG)),
  ],
  ai: lurkerAi,
  /** Query. A lurker resting after its lunge takes more of a blow. */
  hurt: (m, amount) => amount * lurkerFactor(m.state),
  /** Command. Poses the crest (shaking through the rattle), the body (pitched forward in the lunge) and the head (down at rest); the eyes brighten through the rattle. */
  anim(m, {set}) {
    const u = m.state === "rattle" ? progress(m.timer, LURKER.tell) : 0, shake = rattleAngle(m.state, u, m.age);
    set("crest", shake, 0, -shake);
    set("body", m.state === "lunge" ? -0.25 : 0, 0, shake * 0.5);
    set("head", m.state === "rest" ? 0.4 : 0);
    trot(set, stride(m, 1.1, 0.5, 0.6));
    glowLevel(m, eyeGlow(m.state, u));
  },
});

/* ---------- frost wisp ---------- */

const WISP_CORE = "#d8f6ff", WISP_FLAKE = "#ffffff", WISP_TRAIL = "#9fdcf5";

/**
 * Command. One AI step of the frost wisp. States: "drift" (wanders slowly round home, WISP.height over the floor) and "chase" (you within WISP.sight: it floats to you at
 * your height plus WISP.height). Within WISP.burst of you it hurts you once and bursts: it kills itself (mobs.js `kill`: its die sound, its particles).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function wispAi(a) {
  const {m, mobs} = a, b = m.body, p = a.ctx.player, bob = Math.sin(m.age * WISP.bobRate + m.id) * WISP.bob;
  if (!p.dead && a.dist < WISP.sight) {
    m.state = "chase";
    if (bursts(a.dist, b.y + b.h / 2 - (p.y + AIM_HEIGHT))) { hurtPlayer(a, WISP.damage * power(m), WISP.knock, "frost_wisp"); mobs.kill(m); return true; }
    steer(a, a.toP, WISP.speed, {fly: true}); hover(a, p.y + WISP.height + bob + (b.hitWall ? WISP.hop : 0), WISP.climb);
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.state === "chase") go(m, "drift", 0);
  a.idleSound(WISP.call);
  if (m.timer <= 0) {
    go(m, "drift", WISP.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > WISP.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2;
  }
  const floor = surfaceUnder(mobs.world, b.x, b.y, b.z, WISP.floorScan);
  steer(a, m.dir, WISP.speed / 2, {fly: true}); hover(a, (floor ? floor.y : b.y) + WISP.height + bob, WISP.climb);
  return drive(a, {gravity: 0, jump: 0});
}

const frost_wisp = entry("frost_wisp", {
  def: {name: "Frost Wisp", note: "A blue light that bursts into cold on you. Pop it first.",
    size: [0.5, 0.5], health: 4, speed: WISP.speed, fly: true, hostile: true, danger: 1, cap: 6, weight: 0.1, light: WISP.light, blood: [0.7, 0.9, 1], drops: [],
    snd: {idle: "ug_wisp_chime", hurt: "bst_hurt_small", die: "ug_wisp_burst"},
    buddy: {element: "ice", rarity: 2, catch: 0.5, size: "tiny", moves: [move("frost_prick", "Frost Prick", "ice", 2, "melee")]}},
  model: () => [
    blk("core", "root", [0.26, 0.26, 0.26], [0, 0.25, 0], WISP_CORE, {glow: true}),
    ...ORBIT.heights.map((y, i) => part(`flake${i}`, "core", [0.12, 0.03, 0.12], [0, y, 0], [ORBIT.radius, 0, 0], WISP_FLAKE, {glow: true})),
    tail("trail0", "core", [0.14, 0.14, 0.2], [0, -0.02, 0.1], WISP_TRAIL, {glow: true}), tail("trail1", "trail0", [0.08, 0.08, 0.18], [0, 0, 0.18], WISP_TRAIL, {glow: true}),
  ],
  ai: wispAi,
  /** Command. Turns the flakes round the core (evenly spaced), sways the trail, and pulses the glow. */
  anim(m, {set}) {
    ORBIT.heights.forEach((_, i) => set(`flake${i}`, 0, flakeAngle(i, m.age), 0));
    set("trail0", 0, Math.sin(m.age * 2 + m.id) * 0.3); set("trail1", 0, Math.sin(m.age * 2 + m.id - 1) * 0.4);
    glowLevel(m, 1 + Math.sin(m.age * ORBIT.pulseRate + m.id) * ORBIT.pulse);
  },
});

export const RIME_KINDS = {rime_lurker, frost_wisp};
