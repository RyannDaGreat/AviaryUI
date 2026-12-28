/**
 * The creatures of the Still Cenote (agents/plans/underground_biomes.md F1, in the Flooded Deep): a big still lake under an air dome.
 *
 *  - glass shrimp: a clear shoal with one glowing dot each. It scatters from anything that moves fast near it, and a pike's lure draws it
 *    (it swims toward a lit lure until it is within `shy` blocks of the pike, then scatters).
 *  - pearl clam: sits on the lake bed. It opens at noon. When you come within 2 blocks it clicks (the tell, a second), then snaps shut
 *    (damage 2) on whatever is still within reach. Step back after the click and it misses. Shut, it is armoured. Its pearl glows
 *    brighter through the tell and shows only while the shell is open.
 *  - glimmer pike: lies still near the bed with a hanging lure. When you come near, the lure dims for a second (the tell, with a falling
 *    tone), then it lunges along one straight lane (a committed line: a side step dodges it), damage 4, then rests open to blows.
 *
 * Times of day: 0 is dawn, 0.25 noon (ctx.timeOfDay; ctx.day is daylight and is not used here).
 */
import {blk, deco, tail, stalk, part, pair, eyes, entry, go, warn, say, steer, drive, hover, touching, hurtPlayer, power, heading, mates, wet, swimmer, glowLevel} from "../kit.js";
import {progress} from "../../enemies/kit.js";
import {move} from "../schema.js";

/* ---------- numbers ---------- */

/**
 * The shrimp's numbers. Distances in blocks, speeds in blocks per second, times in seconds. `shy`: it scatters from a fast mover this near.
 * `still`: player speed under which an approach does not scare (the same number as bestiary/kit.js grazer). `scatter`, `scatterTime`: dash speed and how
 * long a scare lasts. `jitter`, `jitterRate`: the zigzag of a dash (radians, hertz). `dart`: random up and down push of a dash. `top`: a dash stays
 * this far under the surface. `look`: how far ahead it checks for water. `pull`: it notices a pike's lure from this far; `draw`: speed of the
 * drift toward a lit lure; `ring`: it keeps this far beyond `shy` from the pike. `scan`, `scanSlots`: seconds between looks for a pike, and how many
 * start times the shoal's looks are spread over (so they do not all look in one frame). `roam`, `depth`, `turn`, `speed`, `call`: the cruise
 * (bestiary/kit.js swimmer) and how often it ticks. `spread`: the share of the scare time a mate gets.
 */
export const SHRIMP = {shy: 8, still: 1.2, scatter: 3.6, scatterTime: 2.2, jitter: 0.5, jitterRate: 4, dart: 2, top: 0.5, look: 1, pull: 16, draw: 0.9, ring: 1, scan: 0.6, scanSlots: 5,
  roam: 10, depth: [0.5, 6], turn: 3, speed: 0.9, call: 24, spread: 0.8};
/** Turns (radians) a scattering shrimp tries from its escape heading when water does not lie ahead: straight on, either side, more sharply, back. */
const SHRIMP_TURNS = [0, 0.8, -0.8, 1.6, -1.6, Math.PI];

/**
 * The clam's numbers. `noon`, `openHalf`: it is open when the time of day is within `openHalf` of `noon`. `trigger`: it clicks when you are this
 * near (horizontal) and within `dy` blocks in height; `cancel`: the click is dropped when you get farther than this. `tell`: the time between the
 * click and the snap. `reach`: how near you must still be at the snap to be hurt (less than `trigger`, so a step back dodges). `snap`: seconds the
 * shell takes to shut. `shut`: seconds it stays shut after a snap. `rearm`: seconds after a dropped click before it clicks again.
 * `sink`, `sinkSpeed`: gravity and the fastest fall in water (blocks per second squared / per second). `armour`: share of a blow that gets through
 * a shut shell. `lidRate`, `snapRate`, `lidOpen`: how fast the lid moves (shares of its travel per second), and its opening angle (radians).
 * `restGlow`, `tellGlow`: pearl brightness at rest, and what the click adds.
 */
export const CLAM = {noon: 0.25, openHalf: 0.12, trigger: 2, cancel: 3.2, dy: 1.5, tell: 1, reach: 1.6, damage: 2, knock: 2.5, snap: 0.25, shut: 4, rearm: 1.5,
  sink: 4, sinkSpeed: 3, armour: 0.35, lidRate: 3, snapRate: 14, lidOpen: 0.9, restGlow: 0.8, tellGlow: 1};
/** The states a clam has; anything else (a new creature starts "idle") is set on the first step. */
const CLAM_STATES = ["open", "shut", "click", "snap"];
/** The states in which the shell is shut. */
const CLAM_CLOSED = ["shut", "snap"];

/**
 * The pike's numbers. `strike`: the tell starts when you are this near (horizontal), within `vertical` blocks in height and in water; `slack`: the tell
 * is dropped when you get this much farther than `strike`. `tell`: the lure dims for this long. `lunge`, `lane`: the lunge speed and its length
 * (a straight line, no steering). `chest`: height above your feet the lane aims at. `reach`, `dy`: touching distance of the bite. `rest`: seconds it
 * rests open to blows after a lunge, `restHit`: damage taken then (times). `cooldown`: least seconds between two lunges. `dim`: lure brightness
 * at its darkest. `lieHeight`: how high over the bed it lies. `creep`, `creepGo`, `creepStay`, `roam`: its slow drift round home (speed, seconds
 * moving, seconds still, blocks). `bedEvery`, `bedScan`: how often (s) and how far down (blocks, the limit of the loop) it looks for the bed.
 * `drag`: braking after a lunge. `call`: seconds between lure hums.
 */
export const PIKE = {strike: 5.5, slack: 2.5, vertical: 4, tell: 1, lunge: 7, lane: 6, chest: 0.6, reach: 1.1, dy: 1.6, damage: 4, knock: 4, rest: 3, restHit: 1.5, cooldown: 4, dim: 0.15,
  lieHeight: 0.4, creep: 0.5, creepGo: [2, 3], creepStay: [4, 6], roam: 6, bedEvery: 0.5, bedScan: 40, drag: 2.5, call: 18};
/** The states a pike has. */
const PIKE_STATES = ["lie", "tell", "lunge", "rest"];
/** Where the lure hangs from the body's middle: blocks ahead and above (see the model: rod and bulb). The rod's resting angle (radians from upright, forward). */
export const LURE = {forward: 1.8, up: 0.85, rod: -1};
/** The kind key of the pike (the shoal looks for it). */
const PIKE_KIND = "glimmer_pike";
/** Largest nose up or down (radians) the body shows in a lunge. */
const PITCH_MAX = 0.8;

/** Bubble colour (linear rgb) and counts: a clam snap, a lunge. */
const BUBBLE = [0.8, 0.95, 1], SNAP_BUBBLES = 10, LUNGE_BUBBLES = 12, BUBBLE_SIZE = 0.09;

/* ---------- pure helpers ---------- */

/**
 * Pure function. Distance between two times of day (the day wraps), 0 to 0.5.
 *
 * @param {number} a - time of day, 0 to 1 @param {number} b - time of day, 0 to 1
 * @returns {number}
 * @example dayGap(0.1, 0.25) // 0.15
 * @example dayGap(0.9, 0.1) // 0.2
 */
export const dayGap = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

/**
 * Pure function. Whether a clam is open at a time of day: from the morning to the afternoon round noon.
 *
 * @param {number} t - time of day, 0 to 1
 * @returns {boolean}
 * @example clamOpen(0.25) // true
 * @example clamOpen(0.2) // true
 * @example clamOpen(0.1) // false
 * @example clamOpen(0) // false
 * @example clamOpen(0.6) // false
 */
export const clamOpen = t => dayGap(t, CLAM.noon) < CLAM.openHalf;

/**
 * Pure function. How much of a blow gets through the shell: a shut clam takes only `CLAM.armour` of it.
 *
 * @param {string} state - the clam's state
 * @returns {number} factor on the damage
 * @example shellFactor("open") // 1
 * @example shellFactor("shut") // 0.35
 */
export const shellFactor = state => CLAM_CLOSED.includes(state) ? CLAM.armour : 1;

/**
 * Pure function. How much of a blow a pike takes: more while it rests after a lunge (open to blows).
 *
 * @param {string} state - the pike's state
 * @returns {number} factor on the damage
 * @example restFactor("rest") // 1.5
 * @example restFactor("lie") // 1
 */
export const restFactor = state => state === "rest" ? PIKE.restHit : 1;

/**
 * Pure function. Where the lure of a pike hangs.
 *
 * @param {{x: number, y: number, z: number}} body - the pike's feet position
 * @param {number} yaw - its heading (0 faces -z)
 * @returns {{x: number, y: number, z: number}}
 * @example pikeLure({x: 0, y: 0, z: 0}, 0) // {x: 0, y: 0.85, z: -1.8}
 * @example pikeLure({x: 10, y: 2, z: 0}, Math.PI / 2).x // 8.2
 */
export const pikeLure = (body, yaw) => ({x: body.x - Math.sin(yaw) * LURE.forward, y: body.y + LURE.up, z: body.z - Math.cos(yaw) * LURE.forward});

/**
 * Pure function. How bright the lure shines (1 as built): full while it lies, fading to PIKE.dim through the tell, dark in the lunge, and
 * coming back through the rest.
 *
 * @param {string} state - the pike's state @param {number} u - progress through the state, 0 to 1
 * @returns {number}
 * @example lureGlow("lie", 0) // 1
 * @example lureGlow("tell", 1) // 0.15
 * @example lureGlow("tell", 0.5) // 0.575
 * @example lureGlow("lunge", 0.3) // 0.15
 * @example lureGlow("rest", 1) // 1
 */
export function lureGlow(state, u) {
  if (state === "tell") return 1 - (1 - PIKE.dim) * u;
  if (state === "lunge") return PIKE.dim;
  if (state === "rest") return PIKE.dim + (1 - PIKE.dim) * u;
  return 1;
}

/** Query. The height of the bed under a point: y of the bottom of the lowest water cell of the column at (x, z) at or under y, looking down at most PIKE.bedScan cells. */
export function bedUnder(world, x, y, z) {
  let cy = Math.floor(y);
  for (let n = 0; n < PIKE.bedScan && wet(world, x, cy - 1, z); n++) cy--;
  return cy;
}

/** Query. Whether the player is alive, within `range` blocks of the pike (horizontal), within PIKE.vertical in height and in water (their chest cell). */
const playerInReach = (a, range) => { const p = a.ctx.player, b = a.m.body; return !p.dead && a.dist < range && Math.abs(p.y - b.y) < PIKE.vertical && wet(a.mobs.world, p.x, p.y + PIKE.chest + 0.2, p.z); };

/** Pure function. Whether a creature is a pike. */
const isPike = o => o.kind === PIKE_KIND;

/* ---------- glass shrimp ---------- */

const SHRIMP_BODY = "#cfe6ea", SHRIMP_BACK = "#e6f4f6", SHRIMP_TAIL = "#bfdde2", SHRIMP_LEG = "#b0cfd6", SHRIMP_DOT = "#8ff7e0", SHRIMP_EYE = "#10202a";

/**
 * Command. Marks a shrimp as scared of a point for SHRIMP.scatterTime seconds (`share` of it for a mate).
 *
 * @param {object} m - the shrimp @param {{x: number, z: number}} from - what it runs from @param {number} share - 0 to 1
 */
function scare(m, from, share) {
  const S = m.bst ??= {};
  S.scareT = SHRIMP.scatterTime * share;
  S.scareFrom ??= {x: 0, z: 0};
  S.scareFrom.x = from.x; S.scareFrom.z = from.z;
}

/**
 * Query. What the shrimp runs from this step, as a point {x, z}, or null: what hit it or a reaction row named (alive/reactions.js), a player
 * who comes fast within SHRIMP.shy, a pike that moves fast within SHRIMP.shy.
 *
 * @param {object} a - an AI step
 * @returns {{x: number, z: number}|null}
 */
function threatOf(a) {
  const {m, ctx} = a, p = ctx.player, pike = m.bst.pike;
  if (m.fleeTimer > 0 && m.fleeFrom) return m.fleeFrom;
  if (m.provoked > 0) return p;
  if (!p.dead && a.dist < SHRIMP.shy && ctx.playerSpeed > SHRIMP.still) return p;
  if (pike && !pike.removed && (pike.state === "lunge" || pike.speedNow > SHRIMP.still) && Math.hypot(pike.body.x - m.body.x, pike.body.z - m.body.z) < SHRIMP.shy) return pike.body;
  return null;
}

/** Query. The first heading from `yaw` (SHRIMP_TURNS) with water a little ahead of the shrimp, or `yaw` when none has. */
function openHeading(a, yaw) {
  const b = a.m.body, w = a.mobs.world;
  for (const turn of SHRIMP_TURNS) { const h = yaw + turn; if (wet(w, b.x - Math.sin(h) * SHRIMP.look, b.y + b.h * 0.5, b.z - Math.cos(h) * SHRIMP.look)) return h; }
  return yaw;
}

/**
 * Command. One AI step of the glass shrimp. States: "scatter" (a fast dash away from a threat, zigzagging; its mates scatter with it), "walk" (the
 * shoal cruises round its home, or drifts toward a pike's lit lure while the pike lies still and is not yet within SHRIMP.shy + SHRIMP.ring).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function shrimpAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1}); // beached: flops
  S.scareT = Math.max(0, (S.scareT ?? 0) - dt);
  S.scanT = (S.scanT ?? (m.id % SHRIMP.scanSlots) * SHRIMP.scan / SHRIMP.scanSlots) - dt;
  if (S.scanT <= 0) { S.scanT = SHRIMP.scan; S.pike = mobs.grid.nearest(b.x, b.z, SHRIMP.pull, isPike, m); }
  const threat = threatOf(a);
  if (threat) {
    const fresh = !(S.scareT > 0);
    scare(m, threat, 1);
    if (fresh) for (const o of mates(a)) if (!(o.bst?.scareT > 0)) scare(o, threat, SHRIMP.spread); // panic spreads through the shoal
  }
  if (S.scareT > 0) {
    if (m.state !== "scatter") go(m, "scatter", 0);
    m.dir = openHeading(a, heading(b.x - S.scareFrom.x, b.z - S.scareFrom.z) + Math.sin(m.age * SHRIMP.jitterRate + m.id) * SHRIMP.jitter);
    steer(a, m.dir, SHRIMP.scatter, {fly: true});
    b.vy += Math.sin(m.age * SHRIMP.dart * 2.5 + m.id * 1.7) * SHRIMP.dart * dt;
    if (!wet(mobs.world, b.x, b.y + SHRIMP.top, b.z)) b.vy = Math.min(b.vy, 0); // never out of the water
    return drive(a, {gravity: 0, jump: 0, drag: 0.5});
  }
  if (m.state === "scatter") go(m, "walk", 0);
  const pike = S.pike && !S.pike.removed && S.pike.state === "lie" ? S.pike : null;
  if (pike && Math.hypot(pike.body.x - b.x, pike.body.z - b.z) > SHRIMP.shy + SHRIMP.ring) { // the lit lure draws it
    const lure = pikeLure(pike.body, pike.yaw);
    steer(a, heading(lure.x - b.x, lure.z - b.z), SHRIMP.draw, {fly: true});
    hover(a, lure.y, {gain: 1, max: 1});
    return drive(a, {gravity: 0, jump: 0, drag: 0.5});
  }
  a.idleSound(SHRIMP.call);
  return swimmer(a, {speed: SHRIMP.speed, roam: SHRIMP.roam, depth: SHRIMP.depth, turn: SHRIMP.turn});
}

const glass_shrimp = entry("glass_shrimp", {
  def: {name: "Glass Shrimp", note: "A clear shrimp with a glowing dot. Pike lures draw it in.", size: [0.25, 0.2], health: 2, speed: SHRIMP.speed, cap: 24,
    herd: [6, 12], water: true, swim: true, weight: 0.05, blood: [0.8, 0.95, 1], drops: [], snd: {idle: "ug_shrimp_tick", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "water", rarity: 1, catch: 0.8, size: "tiny", moves: [move("flick", "Flick", "water", 1, "melee")]}},
  model: () => [
    blk("body", "root", [0.1, 0.1, 0.26], [0, 0.12, 0], SHRIMP_BODY),
    deco("back", "body", [0.08, 0.03, 0.2], [0, 0.065, 0.02], SHRIMP_BACK),
    blk("dot", "body", [0.06, 0.06, 0.06], [0, 0.07, -0.02], SHRIMP_DOT, {glow: true}),
    deco("head", "body", [0.1, 0.09, 0.1], [0, -0.005, -0.17], SHRIMP_BODY), ...pair("eyeS", "body", [0.025, 0.025, 0.025], [0.04, 0.02, -0.21], SHRIMP_EYE),
    ...pair("feeler", "body", [0.012, 0.012, 0.22], [0.03, 0.03, -0.3], SHRIMP_LEG),
    ...[-0.08, 0, 0.08].flatMap((z, i) => pair(`leg${i}`, "body", [0.015, 0.06, 0.015], [0.03, -0.075, z], SHRIMP_LEG)),
    tail("tail", "body", [0.08, 0.07, 0.14], [0, 0, 0.13], SHRIMP_TAIL), tail("fan", "tail", [0.13, 0.03, 0.07], [0, 0, 0.14], SHRIMP_BACK),
  ],
  ai: shrimpAi,
  /** Command. Poses the tail: it curls down and flicks faster when it moves. */
  anim(m, {set}) {
    const flick = Math.sin(m.age * (6 + m.speedNow * 5) + m.id);
    set("tail", 0.4 + flick * 0.4); set("fan", flick * 0.3);
  },
});

/* ---------- pearl clam ---------- */

const CLAM_SHELL = "#b7a3c2", CLAM_RIDGE = "#8f7ea0", CLAM_LIP = "#e6dcea", CLAM_PEARL = "#f6f1ff";
/** x of the shell's ridges across its width. */
const RIDGES = [-0.24, -0.12, 0, 0.12, 0.24];

/**
 * Command. One AI step of the pearl clam. States: "open" (lid up from morning to afternoon round noon; it clicks at you within CLAM.trigger blocks, or when
 * hit), "click" (the tell: still, pearl bright, double click), "snap" (shuts; hurts you once if you are still within CLAM.reach), "shut" (lid down: it
 * stays shut at other hours and for CLAM.shut seconds after a snap). It never moves: it sinks to the bed and stays.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function clamAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player, want = clamOpen(ctx.timeOfDay);
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const hit = m.provoked > (S.hitSeen ?? 0); S.hitSeen = m.provoked; // provoked counts down: a rise is a new hit
  if (!CLAM_STATES.includes(m.state)) go(m, want ? "open" : "shut", 0);
  const near = !p.dead && a.dist < CLAM.trigger && Math.abs(p.y - b.y) < CLAM.dy;
  if (m.state === "open") {
    if (!want) go(m, "shut", 0);
    else if ((near || hit) && S.cool <= 0) { go(m, "click", CLAM.tell); warn(m, CLAM.tell); say(a, "ug_clam_click"); }
  } else if (m.state === "click") {
    if (a.dist > CLAM.cancel && !(m.provoked > 0)) { go(m, "open", 0); S.cool = CLAM.rearm; m.tell = 0; } // you backed off: it opens again
    else if (m.timer <= 0) {
      go(m, "snap", CLAM.snap); say(a, "ug_clam_snap");
      a.mobs.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], BUBBLE, SNAP_BUBBLES, 1.2, BUBBLE_SIZE, 0.8, -0.8);
      if (!p.dead && a.dist < CLAM.reach && Math.abs(p.y - b.y) < CLAM.dy) hurtPlayer(a, CLAM.damage * power(m), CLAM.knock, "pearl_clam");
    }
  } else if (m.state === "snap") {
    if (m.timer <= 0) go(m, "shut", CLAM.shut);
  } else if (want && m.timer <= 0) go(m, "open", 0); // shut: opens again in the open hours
  const goal = m.state === "open" || m.state === "click" ? 1 : 0, rate = m.state === "snap" ? CLAM.snapRate : CLAM.lidRate;
  S.lid ??= goal;
  S.lid += Math.max(-rate * dt, Math.min(rate * dt, goal - S.lid));
  b.vx = b.vz = 0; b.vy = Math.max(b.vy, -CLAM.sinkSpeed);
  return drive(a, {gravity: CLAM.sink, jump: 0, step: 0});
}

const pearl_clam = entry("pearl_clam", {
  def: {name: "Pearl Clam", note: "A ridged shell that opens at noon. Step back when it clicks.", size: [0.7, 0.4], health: 14, speed: 0, hostile: true, danger: 1, cap: 6,
    water: true, swim: true, lit: true, weight: 0, step: 0, blood: [0.9, 0.85, 0.95], // lit: the lake is lit by lanternweed, so the dark rule of spawning (mobs.js) does not apply
    drops: [["tide_pearl", 1, 2, 1], ["chop", 1, 1, 1]], snd: {idle: "ug_clam_click", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "water", rarity: 3, catch: 0.35, size: "small", moves: [move("shell_snap", "Shell Snap", "water", 3, "melee"), move("pearl_glow", "Pearl Glow", "light", 2, "area")]}},
  model: () => [
    blk("foot", "root", [0.7, 0.26, 0.5], [0, 0.13, 0], CLAM_SHELL),
    ...RIDGES.map((x, i) => deco(`ridgeF${i}`, "foot", [0.06, 0.2, 0.04], [x, 0, -0.26], CLAM_RIDGE)),
    deco("lipF", "foot", [0.66, 0.04, 0.46], [0, 0.15, 0], CLAM_LIP),
    blk("pearl", "foot", [0.14, 0.14, 0.14], [0, 0.14, 0.02], CLAM_PEARL, {glow: true}),
    part("lid", "root", [0.7, 0.12, 0.5], [0, 0.26, 0.25], [0, 0.06, -0.25], CLAM_SHELL),
    ...RIDGES.map((x, i) => deco(`ridgeL${i}`, "lid", [0.06, 0.05, 0.42], [x, 0.1, -0.25], CLAM_RIDGE)),
    deco("hinge", "lid", [0.5, 0.1, 0.06], [0, 0.05, 0.04], CLAM_RIDGE), deco("lidLip", "lid", [0.66, 0.04, 0.04], [0, 0.01, -0.5], CLAM_LIP),
  ],
  ai: clamAi,
  /** Query. A shut shell takes only a share of a blow. */
  hurt: (m, amount) => amount * shellFactor(m.state),
  /** Command. Poses the lid from the eased lid value the AI keeps, and the pearl's glow: brighter through the click. */
  anim(m, {set}) {
    set("lid", (m.bst.lid ?? 0) * CLAM.lidOpen);
    glowLevel(m, CLAM.restGlow + (m.state === "click" ? CLAM.tellGlow * progress(m.timer, CLAM.tell) : 0));
  },
});

/* ---------- glimmer pike ---------- */

const PIKE_BODY = "#26333a", PIKE_BACK = "#1c272c", PIKE_BELLY = "#5f6e6c", PIKE_FIN = "#34424a", PIKE_SPOT = "#6a7a60", PIKE_TOOTH = "#e8e4d0", PIKE_EYE = "#e6d27a", PIKE_LURE = "#8ff0e0";
/** The body after the head: [name, parent, length, width, height]. Each hangs from the back of the one before it; head 0.6 + these = 3.0 long. */
const PIKE_SEGS = [["s1", "head", 0.7, 0.46, 0.42], ["s2", "s1", 0.7, 0.36, 0.34], ["s3", "s2", 0.55, 0.26, 0.26]];

/**
 * Command. One AI step of the glimmer pike. States: "lie" (still near the bed, lure bright, a slow creep now and then), "tell" (still, turns to you, lure
 * dims for PIKE.tell, a falling tone), "lunge" (a committed straight lane of PIKE.lane blocks at PIKE.lunge blocks per second: it cannot steer; hurts once on
 * touching), "rest" (drifts, lure relights, takes more damage).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function pikeAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  if (!a.water) return swimmer(a, {speed: 0, roam: 0, depth: [0, 0], turn: 1}); // beached: flops
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  if (!PIKE_STATES.includes(m.state)) go(m, "lie", 0);
  if (!(S.bedAt > mobs.time - PIKE.bedEvery)) { S.bedAt = mobs.time; S.bed = bedUnder(mobs.world, b.x, b.y, b.z); }
  if (m.state === "lunge") {
    b.vx = S.aim[0] * PIKE.lunge; b.vy = S.aim[1] * PIKE.lunge; b.vz = S.aim[2] * PIKE.lunge; // committed: the lane is fixed
    if (!S.struck && touching(a, PIKE.reach, PIKE.dy)) { S.struck = true; hurtPlayer(a, PIKE.damage * power(m), PIKE.knock, PIKE_KIND); }
    if (S.struck || m.timer <= 0 || b.hitWall) { go(m, "rest", PIKE.rest); S.cool = PIKE.cooldown; }
    return drive(a, {gravity: 0, jump: 0});
  }
  if (m.state === "tell") {
    a.face(a.toP); steer(a, 0, 0, {fly: true, face: false});
    if (!playerInReach(a, PIKE.strike + PIKE.slack)) { go(m, "lie", 0); S.cool = PIKE.cooldown / 2; m.tell = 0; } // you backed off or left the water
    else if (m.timer <= 0) {
      const d = [p.x - b.x, p.y + PIKE.chest - (b.y + b.h / 2), p.z - b.z], len = Math.hypot(...d) || 1;
      S.aim = d.map(v => v / len); S.struck = false;
      go(m, "lunge", PIKE.lane / PIKE.lunge); a.face(heading(d[0], d[2])); say(a, "ug_pike_lunge");
      mobs.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], BUBBLE, LUNGE_BUBBLES, 1.5, BUBBLE_SIZE, 0.9, -0.8);
    }
    return drive(a, {gravity: 0, jump: 0, drag: PIKE.drag});
  }
  hover(a, S.bed + PIKE.lieHeight, {gain: 1, max: 1});
  if (m.state === "rest") {
    steer(a, 0, 0, {fly: true, face: false});
    if (m.timer <= 0) go(m, "lie", 0);
    return drive(a, {gravity: 0, jump: 0, drag: PIKE.drag});
  }
  if (S.cool <= 0 && playerInReach(a, PIKE.strike)) { go(m, "tell", PIKE.tell); warn(m, PIKE.tell); say(a, "ug_pike_dim"); return drive(a, {gravity: 0, jump: 0, drag: PIKE.drag}); }
  S.creepT = (S.creepT ?? 0) - dt; // a slow creep round home, now and then
  if (S.creepT <= 0) {
    S.creeping = !S.creeping;
    const [lo, hi] = S.creeping ? PIKE.creepGo : PIKE.creepStay;
    S.creepT = lo + Math.random() * (hi - lo);
    if (S.creeping) m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > PIKE.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
  }
  const ahead = wet(mobs.world, b.x - Math.sin(m.dir) * (b.w + 0.6), b.y + b.h * 0.5, b.z - Math.cos(m.dir) * (b.w + 0.6));
  if (S.creeping && !ahead) S.creepT = 0; // water ends there: pick another heading
  steer(a, m.dir, S.creeping && ahead ? PIKE.creep : 0, {fly: true});
  a.idleSound(PIKE.call);
  return drive(a, {gravity: 0, jump: 0, drag: 0.5});
}

const glimmer_pike = entry(PIKE_KIND, {
  def: {name: "Glimmer Pike", note: "A dark pike with a glowing lure. Step aside when it dims.", size: [0.8, 0.6], health: 36, speed: 2.2,
    hostile: true, danger: 2, cap: 2, water: true, swim: true, lit: true, weight: 0.3, blood: [0.5, 0.7, 0.8], // lit: its lure shines on the lake, so the dark rule of spawning (mobs.js) does not apply
    drops: [["chop", 1, 2, 0.9], ["tide_pearl", 1, 1, 0.15]], snd: {idle: "ug_pike_lure", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "water", rarity: 3, catch: 0.3, size: "large", moves: [move("lure_lunge", "Lure Lunge", "water", 5, "melee"), move("lantern_flash", "Lantern Flash", "light", 2, "area")]}},
  model: () => [
    blk("head", "root", [0.42, 0.38, 0.6], [0, 0.35, -1.2], PIKE_BODY),
    deco("snout", "head", [0.28, 0.13, 0.5], [0, -0.06, -0.5], PIKE_BACK), deco("jaw", "head", [0.26, 0.08, 0.5], [0, -0.2, -0.42], PIKE_BELLY), deco("teeth", "head", [0.22, 0.04, 0.34], [0, -0.14, -0.5], PIKE_TOOTH),
    deco("brow", "head", [0.3, 0.06, 0.3], [0, 0.2, 0.0], PIKE_BACK), ...eyes("head", 0.22, 0.1, -0.18, 0.08, PIKE_EYE),
    ...PIKE_SEGS.flatMap(([name, parent, length, width, height], i) => [
      tail(name, parent, [width, height, length], [0, 0, i === 0 ? 0.3 : PIKE_SEGS[i - 1][2]], i % 2 ? PIKE_BACK : PIKE_BODY),
      deco(`${name}belly`, name, [width * 0.86, height * 0.25, length * 0.9], [0, -height * 0.45, length / 2], PIKE_BELLY),
      deco(`${name}spot`, name, [width * 0.5, 0.04, length * 0.4], [0, height / 2 + 0.01, length * 0.3], PIKE_SPOT),
    ]),
    deco("dorsal", "s2", [0.05, 0.24, 0.5], [0, 0.27, 0.35], PIKE_FIN), ...pair("pelvic", "s2", [0.18, 0.04, 0.2], [0.2, -0.16, 0.2], PIKE_FIN),
    tail("s4", "s3", [0.06, 0.5, 0.45], [0, 0, 0.55], PIKE_FIN),
    stalk("rod", "head", [0.04, 0.55, 0.04], [0, 0.19, -0.1], PIKE_FIN, {rot: [LURE.rod, 0, 0]}),
    blk("lure", "rod", [0.16, 0.16, 0.16], [0, 0.6, 0], PIKE_LURE, {glow: true}),
  ],
  ai: pikeAi,
  /** Query. A pike at rest is open to blows. */
  hurt: (m, amount) => amount * restFactor(m.state),
  /** Command. Waves the body (faster and wider when it moves), droops the rod through the tell, tilts the nose in a lunge, and sets the lure's brightness. */
  anim(m, {set, g}) {
    const wave = Math.sin(m.age * (2 + m.speedNow * 1.5) + m.id), amp = 0.12 + m.speedNow * 0.05;
    set("head", 0, wave * amp * 0.5); PIKE_SEGS.forEach(([name], i) => set(name, 0, wave * amp * (i + 1) * (i % 2 ? -1 : 1))); set("s4", 0, wave * amp * 4);
    const u = m.state === "tell" ? progress(m.timer, PIKE.tell) : m.state === "rest" ? progress(m.timer, PIKE.rest) : 0;
    set("rod", LURE.rod + (m.state === "tell" ? 0.35 * u : 0) + Math.sin(m.age * 1.3 + m.id) * 0.08);
    g.rotation.x = m.state === "lunge" ? Math.max(-PITCH_MAX, Math.min(PITCH_MAX, Math.atan2(m.body.vy, m.speedNow))) : 0;
    glowLevel(m, lureGlow(m.state, u));
  },
});

export const CENOTE_KINDS = {glass_shrimp, pearl_clam, glimmer_pike};
