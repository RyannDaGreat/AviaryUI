/**
 * The creatures of the Hanging Caps (agents/plans/underground_biomes.md G2, in the Glowcap Deep): a tall hall whose roof is hung with giant caps on long stems.
 *
 *  - hang sloth: a slow, shaggy grazer that walks the floor under the caps and rests often. About once a minute it drops a `moon_spore` at its feet (a loose item).
 *    Passive.
 *  - cap jelly: a blob that lies on the floor like a puddle. You within 4 blocks (and 2.5 in height) makes it swell for 1.0 s with slow drips (the tell), then it leaps
 *    at you along a line, holds on for 3 s (3 damage in all, and it slows you) and falls off to rest for 3 s with its guard down. A step aside from the leap makes it miss.
 *
 * The slow: nothing in the game slows the player from a creature, so the jelly does it through `hooks.pushPlayer` (the hook the salt scorpion and the root snare use):
 * while it holds on, each step pushes you back half of what you walked since the last step.
 */
import {blk, deco, pair, eyes, legs4, limb, trot, stride, entry, grazer, go, warn, say, steer, drive, heading, touching, hurtPlayer, power, glowLevel, puff} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/**
 * The sloth's numbers. `shy`, `roam`, `stroll`, `run`, `rest`, `zigzag`, `call`: the herd walk of bestiary/kit.js `grazer` (slow, with long rests). `pile`: [least, extra] seconds
 * between two spore piles. `spore`: the colour (linear rgb) of the puff that shows a pile dropping, with its count, speed, size, life and gravity (`puff`).
 */
export const SLOTH = {shy: 3, roam: 8, stroll: 0.5, run: 1.8, rest: [8, 10], zigzag: 0.1, call: 25, pile: [45, 30], spore: {rgb: [0.55, 0.9, 0.8], n: 6, speed: 0.6, size: 0.08, life: 0.9, gravity: -0.3}};
/** The item a sloth leaves, and how many. */
const PILE = {key: "moon_spore", n: 1};

/**
 * The jelly's numbers. `sense`, `dy`: it swells when you are this near (horizontal) and within this much in height; `slack`: the swell is dropped when you get this much farther than
 * `sense` (unless it was hit). `tell`: the swell's length (at least 0.8 s); `dripEvery`: seconds between drips while it swells. `leap`, `leapUp`, `leapTime`: the leap's speed, its upward speed
 * and its longest length (a straight line, no steering); `airMin`: seconds in the air before touching down ends a leap (a body still on the ground in the first frames is not a landing);
 * `reach`: it grabs you within this past touching. `hold`: seconds it holds on, `ticks`: how many equal shares of `damage` it deals in that time (the last at the end), `perch`: how high
 * over your feet it sits while it holds on. `restTime`: seconds it rests after a hold or a miss, `restHit`: damage taken then (times). `cooldown`: least seconds between two swells. `call`: seconds between idle drips.
 */
export const JELLY = {sense: 4, dy: 2.5, slack: 1, tell: 1, dripEvery: 0.5, leap: 8, leapUp: 7.5, leapTime: 0.9, airMin: 0.2, reach: 0.4, hold: 3, ticks: 3, damage: 3, perch: 0.6,
  restTime: 3, restHit: 1.5, cooldown: 3, call: 18};
/** The slow a hold puts on you: the share of your walking each step undoes. */
export const SLOW = {share: 0.5};
/** Slack (in shares) that keeps a share due at its exact second against rounding: 1 s of 3 in the hold must count as one, not 0.999. */
const SHARE_EDGE = 1e-9;
/** The jelly's shape in a state: how much its width and its height are stretched (1 is as built). `swell`: what the tell adds (1.0 = fully swollen), `leap`: the stretch in the air, `hold`: flattened on you, `rest`: slumped; `breathe`, `breatheRate`: the idle swell. */
const SHAPE = {swell: {x: 0.25, y: 0.8}, leap: {x: 0.85, y: 1.3}, hold: {x: 1.15, y: 0.7}, rest: {x: 1.1, y: 0.8}, breathe: 0.04, breatheRate: 1.5};
/** The core's brightness: at rest, and what the swell adds at its end. */
const CORE = {rest: 0.7, swell: 0.9};

/* ---------- pure helpers ---------- */

/**
 * Pure function. How much of a blow a jelly takes: more while it rests after a hold or a miss (its guard is down).
 *
 * @param {string} state - the jelly's state
 * @returns {number} factor on the damage
 * @example jellyFactor("rest") // 1.5
 * @example jellyFactor("idle") // 1
 */
export const jellyFactor = state => state === "rest" ? JELLY.restHit : 1;

/**
 * Pure function. The stretch of the jelly's body in a state: swelling taller and wider through the tell (`u` is its progress, 0 to 1), long in the leap, flat on you in the hold,
 * slumped in the rest, breathing a little otherwise.
 *
 * @param {string} state - the jelly's state @param {number} u - progress through the tell, 0 to 1 @param {number} t - seconds (its age), for the breathing
 * @returns {{x: number, y: number}} factors on width and height
 * @example jellyShape("bulge", 1, 0) // {x: 1.25, y: 1.8}
 * @example jellyShape("bulge", 0.5, 0).y // 1.4
 * @example jellyShape("hold", 0, 0) // {x: 1.15, y: 0.7}
 * @example jellyShape("idle", 0, 0) // {x: 1, y: 1}
 */
export function jellyShape(state, u, t) {
  if (state === "bulge") return {x: 1 + SHAPE.swell.x * u, y: 1 + SHAPE.swell.y * u};
  if (state === "leap") return SHAPE.leap;
  if (state === "hold") return SHAPE.hold;
  if (state === "rest") return SHAPE.rest;
  const breathe = 1 + Math.sin(t * SHAPE.breatheRate) * SHAPE.breathe;
  return {x: 1, y: breathe};
}

/**
 * Pure function. How many of the hold's damage shares are due after a time in the hold: one per `hold / ticks` seconds, all of them once the hold is over.
 *
 * @param {number} elapsed - seconds since the grab @returns {number} shares due so far (0 to JELLY.ticks)
 * @example shareDue(0.5) // 0
 * @example shareDue(1) // 1
 * @example shareDue(2.2) // 2
 * @example shareDue(3) // 3
 * @example shareDue(9) // 3
 */
export const shareDue = elapsed => Math.min(JELLY.ticks, Math.floor(elapsed / (JELLY.hold / JELLY.ticks) + SHARE_EDGE));

/* ---------- hang sloth ---------- */

const SLOTH_FUR = "#8d7f66", SLOTH_SHAG = "#a39478", SLOTH_DARK = "#5f5443", SLOTH_FACE = "#d8cdb0", SLOTH_NOSE = "#2c2620", SLOTH_MOSS = "#6f9a6a";
/** z of the shaggy tufts that hang from each side of the sloth's body. */
const SHAGS = [-0.26, 0, 0.26];

/**
 * Command. One AI step of the hang sloth: the herd walk of `grazer` (slow, long rests). Every SLOTH.pile seconds it drops a `moon_spore` at its feet with a grunt and a
 * small puff, unless it is running from something.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function slothAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst, sp = SLOTH.spore;
  S.pileT ??= Math.random() * (SLOTH.pile[0] + SLOTH.pile[1]); // the first one comes at any time in the first spell, so a herd does not drop together
  if (m.state !== "flee") S.pileT -= dt;
  if (S.pileT <= 0) {
    S.pileT = SLOTH.pile[0] + Math.random() * SLOTH.pile[1];
    mobs.hooks.drop(PILE.key, PILE.n, b.x, b.y + 0.1, b.z);
    say(a, "ug_sloth_grunt"); puff(a, sp.rgb, sp.n, sp.speed, sp.size, sp.life, sp.gravity, 0.1);
  }
  return grazer(a, SLOTH);
}

const hang_sloth = entry("hang_sloth", {
  def: {name: "Hang Sloth", note: "A shaggy sloth resting under the caps. It leaves spores every minute.", size: [0.8, 0.9], health: 14, speed: SLOTH.stroll, cap: 8,
    herd: [1, 3], weight: 0.5, blood: [0.55, 0.5, 0.35], drops: [["chop", 1, 1, 1], ["moon_spore", 1, 1, 0.5]], snd: {idle: "ug_sloth_grunt", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "air", rarity: 2, catch: 0.55, size: "small", moves: [move("slow_swipe", "Slow Swipe", "beast", 2, "melee"), move("spore_nap", "Spore Nap", "poison", 0, "buff")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", sz < 0 ? [0.12, 0.66, 0.12] : [0.14, 0.5, 0.14], [sx * 0.28, 0.62, sz * 0.2], SLOTH_DARK)),
    blk("body", "root", [0.6, 0.5, 0.7], [0, 0.66, 0.04], SLOTH_FUR),
    ...SHAGS.flatMap((z, i) => pair(`shag${i}`, "body", [0.1, 0.26, 0.12], [0.3, -0.2, z], SLOTH_SHAG)), deco("mane", "body", [0.5, 0.12, 0.6], [0, 0.28, 0], SLOTH_SHAG),
    deco("moss", "body", [0.3, 0.06, 0.3], [0.08, 0.33, 0.12], SLOTH_MOSS),
    blk("head", "body", [0.3, 0.28, 0.3], [0, 0.1, -0.44], SLOTH_FUR),
    deco("mask", "head", [0.24, 0.2, 0.02], [0, -0.02, -0.16], SLOTH_FACE), deco("nose", "head", [0.07, 0.05, 0.03], [0, -0.05, -0.18], SLOTH_NOSE),
    ...pair("patch", "head", [0.05, 0.06, 0.02], [0.07, 0.03, -0.17], SLOTH_DARK), ...eyes("head", 0.07, 0.03, -0.165, 0.04, "#1b1714"),
  ],
  ai: slothAi,
  /** Command. Poses the legs (a slow walk) and the head (down to graze, hanging low while it rests). */
  anim(m, {set}) {
    trot(set, stride(m, 0.5, 0.4, 0.5));
    set("head", m.state === "graze" ? -0.35 + Math.sin(m.age * 1.5 + m.id) * 0.06 : 0);
  },
});

/* ---------- cap jelly ---------- */

const JELLY_SKIN = "#8fe0d4", JELLY_DOME = "#b6f0e6", JELLY_SKIRT = "#6cc8bf", JELLY_CORE = "#c8fff4", JELLY_SPECK = "#3a6a66";

/**
 * Command. The slow while it holds on: each step moves you back SLOW.share of what you walked since the step before (`pushPlayer` is missing when you are not
 * simulated here: the host does it then).
 *
 * @param {object} a - an AI step
 */
function dragPlayer(a) {
  const S = a.m.bst, p = a.ctx.player;
  const dx = (p.x - S.slowFrom.x) * SLOW.share, dz = (p.z - S.slowFrom.z) * SLOW.share;
  a.mobs.hooks.pushPlayer?.(-dx, -dz);
  S.slowFrom = {x: p.x - dx, z: p.z - dz};
}

/**
 * Command. Ends a hold, a miss or a bad grab: the jelly rests for JELLY.restTime seconds with its guard down, and will not swell again before JELLY.cooldown more.
 *
 * @param {object} a - an AI step
 */
function rest(a) {
  const {m} = a;
  m.bst.cool = JELLY.restTime + JELLY.cooldown;
  go(m, "rest", JELLY.restTime);
}

/**
 * Command. One step of the hold: it sits on you (touching you, JELLY.perch over your feet: it moves with you), and deals the shares of its damage that are due (`shareDue`)
 * while it slows you (`dragPlayer`). It lets go after JELLY.hold seconds (paying what is left), or at once when you die.
 *
 * @param {object} a - an AI step
 */
function holdStep(a) {
  const {m} = a, b = m.body, S = m.bst, p = a.ctx.player, per = JELLY.damage / JELLY.ticks;
  const gap = Math.hypot(b.x - p.x, b.z - p.z) || 1, touch = (b.w + p.w) / 2;
  b.x = p.x + (b.x - p.x) / gap * touch; b.z = p.z + (b.z - p.z) / gap * touch; b.y = p.y + JELLY.perch; b.vx = b.vz = b.vy = 0;
  a.face(a.toP);
  dragPlayer(a);
  const over = m.timer <= 0, due = over ? JELLY.ticks : shareDue(JELLY.hold - m.timer);
  for (; S.paid < due; S.paid++) hurtPlayer(a, per * power(m), 0, "cap_jelly");
  if (over || p.dead) rest(a);
}

/**
 * Command. One AI step of the cap jelly. States: "idle" (lies still; you within JELLY.sense blocks and JELLY.dy in height start the swell), "bulge" (the tell: swelling with drips
 * for JELLY.tell s; dropped when you back off, unless it was hit), "leap" (a committed line at where you were; touching you it grabs on), "hold" (see `holdStep`), "rest"
 * (guard down: it takes more damage).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function jellyAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  if (m.state === "hold") { holdStep(a); return drive(a, {gravity: 0, jump: 0}); }
  if (m.state === "bulge") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    S.dripT -= dt;
    if (S.dripT <= 0) { S.dripT = JELLY.dripEvery; say(a, "ug_jelly_drip"); }
    if (a.dist > JELLY.sense + JELLY.slack && !(m.provoked > 0)) { go(m, "idle", 1); S.cool = JELLY.cooldown / 2; m.tell = 0; } // you backed off
    else if (m.timer <= 0) { m.dir = a.toP; b.vx = -Math.sin(m.dir) * JELLY.leap; b.vz = -Math.cos(m.dir) * JELLY.leap; b.vy = JELLY.leapUp; b.onGround = false; go(m, "leap", JELLY.leapTime); say(a, "ug_jelly_leap"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "leap") {
    a.face(m.dir); // the speed was given at the start: a committed line, no steering
    if (touching(a, b.w / 2 + JELLY.reach, JELLY.dy)) { S.paid = 0; S.slowFrom = {x: p.x, z: p.z}; go(m, "hold", JELLY.hold); }
    else if (m.timer <= 0 || (b.onGround && m.timer < JELLY.leapTime - JELLY.airMin)) rest(a); // it missed
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) go(m, "idle", 1);
    return drive(a, {jump: 0});
  }
  const near = !p.dead && a.dist < JELLY.sense && Math.abs(p.y - b.y) < JELLY.dy;
  if (S.cool <= 0 && (near || (hit && !p.dead && a.dist < JELLY.sense + JELLY.slack))) { go(m, "bulge", JELLY.tell); warn(m, JELLY.tell); say(a, "ug_jelly_bulge"); S.dripT = JELLY.dripEvery; return drive(a, {jump: 0}); }
  steer(a, 0, 0, {face: false});
  a.idleSound(JELLY.call);
  return drive(a, {jump: 0});
}

const cap_jelly = entry("cap_jelly", {
  def: {name: "Cap Jelly", note: "A floor puddle of jelly. It leaps and clings, slowing you.", size: [0.9, 0.45], health: 12, speed: JELLY.leap, hostile: true, danger: 2, cap: 4,
    weight: 0.3, blood: [0.55, 0.9, 0.85], drops: [["lumen_resin", 1, 2, 1], ["jelly", 1, 1, 0.5]], snd: {idle: "ug_jelly_drip", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "water", rarity: 3, catch: 0.4, size: "small", moves: [move("cling", "Cling", "water", 3, "melee"), move("drip", "Drip", "water", 2, "shot")]}},
  model: () => [
    blk("body", "root", [0.86, 0.26, 0.86], [0, 0.14, 0], JELLY_SKIN),
    deco("skirt", "body", [0.94, 0.1, 0.94], [0, -0.1, 0], JELLY_SKIRT), deco("dome", "body", [0.62, 0.18, 0.62], [0, 0.2, 0], JELLY_DOME),
    ...pair("speck", "body", [0.06, 0.04, 0.06], [0.14, 0.3, -0.12], JELLY_SPECK),
    blk("core", "body", [0.3, 0.14, 0.3], [0, 0.04, 0], JELLY_CORE, {glow: true}),
  ],
  ai: jellyAi,
  /** Query. A jelly resting after a hold or a miss takes more of a blow. */
  hurt: (m, amount) => amount * jellyFactor(m.state),
  /** Command. Stretches the body (swelling through the tell, long in the leap, flat on you in the hold, slumped to rest) and lights the core (brighter through the swell). */
  anim(m, {P}) {
    const u = m.state === "bulge" ? progress(m.timer, JELLY.tell) : 0, s = jellyShape(m.state, u, m.age + m.id);
    P.body.scale.x = s.x; P.body.scale.z = s.x; P.body.scale.y = s.y;
    glowLevel(m, CORE.rest + CORE.swell * u);
  },
});

export const HANGING_KINDS = {hang_sloth, cap_jelly};
