/**
 * The creatures of the Land of Giants: the Reading Giant, the Shepherd Giant and the Golden Goose, as bestiary entries (bestiary/kit.js).
 *
 * A giant is placed, never spawned wild (no `habitat`). It lives by a day plan, `m.plan = {stops: [{path, y, yaw, act, from, to}]}` that giants/hall.js
 * hands to the spawn point: `path` is the walk, as waypoints [x, z] ending at the spot; `y` is the floor height at the spot; `from`/`to` are fractions of
 * the day (ctx.timeOfDay: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight; a window with from > to wraps past 1); `act` is
 *   "sit"   reads in a seat: the spot is where the hips go (the legs reach forward from it); `seat` (optional, blocks above the floor, default DEFAULT_SEAT)
 *           is the height of the seat top.
 *   "eat"   sits the same way and eats (spoon and bite motion).
 *   "sleep" lies on its back: the spot is the MIDDLE of the lying body and `yaw` is the direction its HEAD points (the pillow end).
 *   "stand" stands there (by the hearth, at the gate), swaying slowly; `yaw` is where it looks.
 * The active stop is the first whose window holds the time of day; with none it wanders within PLAN_GAP_RADIUS of home. Without a plan a giant
 * wanders round its home and sits on the ground when idle (the shepherd stands).
 *
 * Giants ignore the player until hit. Hit, a giant stands up, faces the player, raises a hand (the tell), swats once, rests, and goes on while it
 * was hit in the last CALM_AFTER seconds: damage SWAT_DAMAGE, never more, and only when the player is within SWAT_REACH blocks of the hand.
 * Each footstep plays `giant_step` and shakes the view (hooks.shake). All numbers are blocks, seconds and radians (a limb angle is positive when it
 * swings forward, a head angle positive when it looks up).
 */
import {clamp} from "../noise.js";
import {part, limb, deco, blk, stalk, pair, eyes, stride, entry, go, steer, drive, say, puff, warn, hurtPlayer, wander, heading, angleDiff} from "../bestiary/kit.js";
import {progress} from "../enemies/kit.js";
import {move} from "../bestiary/schema.js";

/* ---------- the numbers of a giant ---------- */

/** Body of a giant [width, height], its walking speed, the highest ledge it walks over (blocks), and its health. */
const GIANT_SIZE = [2.4, 9.5], GIANT_SPEED = 1.4, GIANT_STEP = 3.05, GIANT_HEALTH = 400;
/** Blocks from the player beyond which a giant is removed (mobs.js `keepNear`; the spawn points use radius 100), and blocks from home it is put back from. */
const KEEP_NEAR = 110, GIANT_LEASH = 40;
/** Height of the hips node standing; the hip joint hangs HIP_SOCKET below it; the thigh and shin bones (a straight leg reaches the floor). */
const HIP_Y = 4.6, HIP_SOCKET = 0.1, THIGH = 2.3, SHIN = 2.2;
/** Half the height of the pelvis box: the seat of a sitting giant is this far under the hips node. */
const PELVIS_HALF = 0.4;
/** Seat height (top, blocks over the floor) a plan gets by default: the bench of the hall. A sitter's legs stay straight-ish on a seat above about 3.4. */
export const DEFAULT_SEAT = 3;
/** Most the thighs swing forward when sitting (a seat so low that the giant sits on the floor), and the pitch of a leg when it just hangs. */
const SIT_THIGH_MAX = 1.45;
/** A giant on the ground: hips node over the floor, thighs forward and legs straight. */
const GROUND_HIPS = 0.55, GROUND_THIGH = 1.45;
/** Lying on the back: the group turns this far about its feet (the head ends behind where it looked), and rises by half the body's thickness. */
const LIE_ANGLE = Math.PI / 2, LIE_RAISE = 0.75;
/** A sleeper lies with its feet this far (half its length) from the spot of its plan, toward the foot end. */
const SLEEP_HALF = 4.7;

/* ---------- the routine ---------- */

/** Blocks from the next waypoint at which it counts as reached; at the last waypoint the giant then settles onto its spot. */
const WAYPOINT_NEAR = 1.5;
/** Walking turns the giant this fast (radians per second); a fight turns it faster; settling on a spot slowest. */
const TURN_RATE = 0.8, FIGHT_TURN = 1.2, SETTLE_TURN = 0.5;
/** Settling onto a spot: slowest and fastest approach speed (blocks per second), how fast it slows (per second) and how close and how well turned counts as there. */
const SETTLE_SPEED = 0.9, SETTLE_GAIN = 2, SETTLE_EPS = 0.12, YAW_EPS = 0.06;
/** A giant held against a wall this long (seconds) steps aside for SIDESTEP_TIME seconds. */
const STUCK_TIME = 0.5, SIDESTEP_TIME = 1;
/** After leaving a seat, a bed or a post the body passes through furniture for this long (seconds); the height eases to the target at this rate (per second). */
const GHOST_TIME = 2.5, GHOST_EASE = 3;
/** With no active stop a giant wanders within this many blocks of home; with no plan the reader within 12 and the shepherd within 25. */
const PLAN_GAP_RADIUS = 6;
/** A wandering giant walks [least, extra] seconds, then rests [least, extra] seconds. */
const STROLL_TIME = [3, 5], REST_TIME = [6, 10];
/** Seconds between calls (average) and how far (blocks) the voice carries: asleep it snores, awake it hums. */
const VOICES = {sleep: ["giant_snore", 6], sit: ["giant_hum", 30], ground: ["giant_hum", 30], eat: ["giant_hum", 30], wait: ["giant_hum", 40], stand: ["giant_hum", 40]}, HEAR_RANGE = 60;
/** Plan act -> the state a giant holds while doing it ("stand" is "wait": the state "stand" is the shepherd's rest). */
const ACT_STATE = {sit: "sit", eat: "eat", sleep: "sleep", stand: "wait"};
/** States a giant is held still in, in furniture: leaving one ghosts through it for GHOST_TIME. */
const ACT_STATES = new Set(["sit", "eat", "sleep", "wait"]);
/** Footsteps: the walk-phase rate of the stride (animation and sound share it), the slowest speed that steps, the view shake at the feet and the distance it fades out at. */
const WALK_RATE = 0.42, STEP_SPEED_MIN = 0.4, SHAKE_MAX = 0.12, SHAKE_RANGE = 45;
/** The walk: leg swing per blocks per second of speed and its largest (radians), how far a swinging knee bends, how much the arms swing against the legs, and the hips drop (blocks) at which the walk is gone (sitting). */
const SWING_GAIN = 0.33, SWING_MAX = 0.46, KNEE_BEND = 0.7, ARM_SWING = 0.6, WALK_GONE_AT = 1;
/** Breathing: share of the body's height that swells, and its rate (radians per second). */
const BREATH = 0.012, BREATH_RATE = 1.1;
/** The shepherd's right arm (the one with the crook) swings this share of the usual. */
const STAFF_ARM = 0.3;
/** Volume of the footsteps and of the stomp of a swat. */
const STEP_VOLUME = 1, STOMP_VOLUME = 1.2, TELL_VOLUME = 0.7;

/* ---------- the fight ---------- */

/** `m.provoked` is 10 after a hit and counts down: the giant fights while it is above CALM_AT, so it calms down CALM_AFTER (8) seconds after the last hit. */
const CALM_AT = 2, CALM_AFTER = 8;
/** A fight ends when the player is farther than this (blocks). */
const FIGHT_GIVEUP = 40;
/** Seconds: standing up from a seat, the raised hand (the tell), the swing, the rest after it. */
const RISE_TIME = 1.5, RAISE_TIME = 1.2, SWAT_TIME = 1.1, TIRE_TIME = 3;
/** The swing lands at this share of its time; the swat hurts by SWAT_DAMAGE (of 20 health) and knocks the player SWAT_KNOCK blocks per second away. */
const SWAT_HIT_AT = 0.55, SWAT_DAMAGE = 3, SWAT_KNOCK = 10, SWAT_TAG = "giant";
/** The hand reaches the player when the player's chest is within SWAT_REACH blocks of the hand point (HAND_FORWARD ahead of the feet at HAND_HEIGHT). */
const SWAT_REACH = 6, HAND_FORWARD = 3, HAND_HEIGHT = 4.5, CHEST = 0.9;
/** The giant starts the tell when the player is within this angle (radians) of dead ahead. */
const FACE_CONE = 0.5;
/** States of the fight. */
const FIGHT_STATES = new Set(["rise", "face", "raise", "swat", "tire"]);

/* ---------- herding ---------- */

/** Blocks from the shepherd's home beyond which a sheep has strayed, how far round itself the shepherd looks for strays, and seconds between two looks. */
export const STRAY_AT = 16;
const TEND_LOOK = 45, TEND_EVERY = 1.5;

/**
 * Pure function. Whether a sheep has strayed: farther than STRAY_AT blocks from the shepherd's home and not already homed on it.
 *
 * @param {number[]} sheepAt - [x, z] of the sheep
 * @param {number[]} sheepHome - [x, z] the sheep wanders round
 * @param {number[]} home - [x, z] of the shepherd's home (the pasture)
 * @returns {boolean}
 * @example strayed([40, 0], [40, 0], [0, 0]) // true (far from the pasture, wandering round a far spot)
 * @example strayed([5, 0], [5, 0], [0, 0]) // false (in the pasture)
 * @example strayed([40, 0], [0, 0], [0, 0]) // false (far, but already on its way home)
 */
export const strayed = (sheepAt, sheepHome, home) => Math.hypot(sheepAt[0] - home[0], sheepAt[1] - home[1]) > STRAY_AT && (sheepHome[0] !== home[0] || sheepHome[1] !== home[1]);

/** Command. The shepherd tends its flock: every TEND_EVERY seconds each sheep it can see that has strayed is turned home (the pasture becomes the spot the sheep wanders round, so it walks back). It never touches a sheep otherwise. */
function tendSheep(a) {
  const {m, dt, mobs} = a, S = m.bst, b = m.body;
  S.tendT = (S.tendT ?? 0) - dt;
  if (S.tendT > 0) return;
  S.tendT = TEND_EVERY;
  for (const o of mobs.list) {
    if (o.kind !== "sheep" || o.removed || Math.hypot(o.body.x - b.x, o.body.z - b.z) > TEND_LOOK) continue;
    if (strayed([o.body.x, o.body.z], o.home, m.home)) o.home = [m.home[0], m.home[1]];
  }
}

/* ---------- pure helpers ---------- */

/**
 * Pure function. Whether a time of day is inside a window of the day; a window with from > to wraps past the end of the day, from === to is empty.
 * @example inWindow(0.3, 0.1, 0.5) // true
 * @example inWindow(0.9, 0.75, 0.15) // true (from midnight past the day's end to the morning)
 * @example inWindow(0.5, 0.75, 0.15) // false
 */
export const inWindow = (t, from = 0, to = 1) => from <= to ? t >= from && t < to : t >= from || t < to;

/**
 * Pure function. The stop of a plan that is active at a time of day (the first whose window holds it), or null.
 * @example activeStop({stops: [{act: "eat", from: 0.1, to: 0.2}, {act: "sleep", from: 0.7, to: 0.1}]}, 0.05).act // "sleep"
 * @example activeStop({stops: [{act: "eat", from: 0.1, to: 0.2}]}, 0.5) // null
 */
export const activeStop = (plan, t) => plan.stops.find(s => inWindow(t, s.from, s.to)) ?? null;

/**
 * Pure function. Where a giant stands (its feet) and which way its model looks to do an act at a stop's spot: a sleeper stands foot-end and turns its back
 * to the pillow (it falls back into the bed, so its head ends toward the plan's yaw); every other act stands on the spot, facing the plan's yaw.
 * @example restSpot({path: [[0, 0], [10, 20]], yaw: 0, act: "sleep"}) // {x: 10, z: 24.7, yaw: Math.PI} (feet at z 24.7, the head 9.4 toward -z, the middle on the spot)
 * @example restSpot({path: [[3, 4]], yaw: 1, act: "sit"}) // {x: 3, z: 4, yaw: 1}
 */
export function restSpot(stop) {
  const [x, z] = stop.path[stop.path.length - 1];
  if (stop.act !== "sleep") return {x, z, yaw: stop.yaw};
  return {x: x + Math.sin(stop.yaw) * SLEEP_HALF, z: z + Math.cos(stop.yaw) * SLEEP_HALF, yaw: stop.yaw + Math.PI};
}

/**
 * Pure function. The waypoints a giant walks for a stop: the path, with its last point moved to where the body stands for the act (restSpot).
 * @example routeOf({path: [[0, 0], [5, 5]], yaw: 0, act: "sit"}) // [[0, 0], [5, 5]]
 */
export function routeOf(stop) {
  const {x, z} = restSpot(stop);
  return [...stop.path.slice(0, -1), [x, z]];
}

/**
 * Pure function. The waypoint to start a walk from at a position: the nearest one, or the next if the position is already past the nearest along the path.
 * @example routeStart([[0, 0], [10, 0], [10, 10]], [4, 1]) // 1 (past the start, on the way to [10, 0])
 * @example routeStart([[0, 0], [10, 0], [10, 10]], [-3, 0]) // 0
 */
export function routeStart(path, [x, z]) {
  let best = 0, bestD = Infinity;
  path.forEach(([px, pz], i) => { const d = Math.hypot(px - x, pz - z); if (d < bestD) { best = i; bestD = d; } });
  if (best < path.length - 1) {
    const [ax, az] = path[best], [bx, bz] = path[best + 1];
    if ((x - ax) * (bx - ax) + (z - az) * (bz - az) > 0) best++;
  }
  return best;
}

/**
 * Pure function. An angle turned toward a wanted angle by at most `maxStep` radians (the short way round).
 * @example turnStep(0, 1, 0.25) // 0.25
 * @example turnStep(0, 0.1, 0.25) // 0.1
 * @example turnStep(3, -3, 0.5) // 3.2831853 (the short way round passes pi)
 */
export const turnStep = (cur, want, maxStep) => cur + clamp(angleDiff(want, cur), -maxStep, maxStep);

/**
 * Pure function. Whether the stride has crossed zero since the last look (one foot came down).
 * @example stepCrossed(0.4, -0.1) // true
 * @example stepCrossed(0.4, 0.2) // false
 */
export const stepCrossed = (before, now) => before * now < 0;

/**
 * Pure function. How hard a footstep shakes the view at a distance (blocks): SHAKE_MAX under the foot, fading to nothing at SHAKE_RANGE.
 * @example shakeStrength(0) // 0.12
 * @example shakeStrength(22.5) // 0.06
 * @example shakeStrength(90) // 0
 */
export const shakeStrength = dist => SHAKE_MAX * clamp(1 - dist / SHAKE_RANGE, 0, 1);

/**
 * Pure function. The point the swatting hand sweeps through, HAND_FORWARD ahead of the giant's feet (yaw 0 faces -z) at HAND_HEIGHT.
 * @param {{x: number, y: number, z: number}} body
 * @returns {number[]} [x, y, z]
 * @example handPoint({x: 0, y: 10, z: 0}, 0) // [0, 14.5, -3]
 */
export const handPoint = (body, yaw) => [body.x - Math.sin(yaw) * HAND_FORWARD, body.y + HAND_HEIGHT, body.z - Math.cos(yaw) * HAND_FORWARD];

/**
 * Pure function. Whether a player's chest is within `range` blocks of a point.
 * @example inHandReach([0, 4.5, -3], {x: 0, y: 0, z: -4}, 6) // true
 * @example inHandReach([0, 4.5, -3], {x: 0, y: 0, z: -20}, 6) // false
 */
export const inHandReach = (hand, p, range = SWAT_REACH) => Math.hypot(hand[0] - p.x, hand[1] - (p.y + CHEST), hand[2] - p.z) < range;

/**
 * Pure function. Where a sitter's hips and legs go for a seat of a given height: the hips node drops so the pelvis rests on the seat, and the thighs
 * swing forward so the shins hang straight down to the floor (as far as the legs allow: on a high seat the legs hang nearly straight, on the floor
 * the thighs lie flat).
 * @param {number} seatTop - blocks over the floor
 * @returns {{drop: number, thigh: number}} drop of the hips node, forward angle of the thigh (the shin bends back by the same)
 * @example sitDims(3).thigh // 1.0735 (the knees sit above the feet)
 * @example sitDims(3).drop // 1.2
 * @example sitDims(0).thigh // 1.45
 */
export function sitDims(seatTop) {
  const drop = clamp(HIP_Y - seatTop - PELVIS_HALF, 0, HIP_Y - GROUND_HIPS), reach = (HIP_Y - drop - HIP_SOCKET - SHIN) / THIGH;
  return {drop, thigh: clamp(Math.acos(clamp(reach, -1, 1)), 0, SIT_THIGH_MAX)};
}

/**
 * Pure function. How long until the goose lays: whether an egg is due (its clock has run out) and it was not hit in the last GOOSE_HIT_PAUSE seconds.
 * @example layDue(150, 90) // true
 * @example layDue(150, 30) // false (hit half a minute ago)
 * @example layDue(100, 999) // false (not yet)
 */
export const layDue = (clock, sinceHit) => clock >= GOOSE_EGG_SECONDS && sinceHit > GOOSE_HIT_PAUSE;

/* ---------- poses ---------- */

/** The pose of a giant: `drop` (hips node lowered), `lean` (body forward is negative), `thigh`/`shin` (both legs), `head` (down is negative), `lie` (0 stand .. 1 flat on the back),
 * `book` (1 shows the book), and per arm `up` (the whole arm forward), `lo` (the forearm bent forward) and `roll` (the arm inward). */
const STAND = {drop: 0, lean: 0, thigh: 0, shin: 0, head: 0, lie: 0, book: 0, upL: 0, loL: 0.12, rollL: 0.06, upR: 0, loR: 0.12, rollR: -0.06};
const READ = {...STAND, lean: -0.14, head: -0.38, book: 1, upL: 0.75, loL: 1.35, rollL: 0.3, upR: 0.75, loR: 1.35, rollR: -0.3};
const EAT = {...STAND, lean: -0.2, head: -0.2, upL: 1.3, loL: 0.4, rollL: 0.15, upR: 1.3, loR: 0.4, rollR: -0.15};
const LIE = {...STAND, lie: 1, upL: 0.35, loL: 1.9, rollL: 0.6, upR: 0.35, loR: 1.9, rollR: -0.6};
const RAISE = {...STAND, lean: 0.05, head: 0.1, upR: 2.9, loR: 0.25, rollR: -0.15};
const TIRE = {...STAND, lean: -0.12, head: -0.25};
/** The swing of the swat: the arm comes down from RAISE to this, leaning the body into it. */
const SWAT_END = {upR: 0.5, loR: 0.4, lean: -0.3};
/** Standing sway (radians, per second) and the slow lean of a giant waiting at a post. */
const SWAY = 0.012, SWAY_RATE = 0.5;
/** An eating giant's bite cycle (per second) and how far the forearm lifts to the mouth. */
const BITE_RATE = 1.4, BITE_LIFT = 1.4;

/** Pure function. A pose blended: every number moves from `cur` toward `target` by `k` of the way. @example blendPose({a: 0}, {a: 1}, 0.25).a // 0.25 */
export const blendPose = (cur, target, k) => Object.fromEntries(Object.keys(target).map(f => [f, cur[f] + (target[f] - cur[f]) * k]));

/** How fast (per second) a pose settles onto its target: the body slowly (a giant sits down in a second or so), the arms and head quickly (a swing must not lag). */
const POSE_RATE = 2.5, LIMB_RATE = 7;

/**
 * Pure function. The pose a giant aims at for its state.
 * @param {string} state - m.state @param {number} age - seconds alive @param {number} u - progress 0..1 of the swat
 * @param {number} seat - seat height of the stop
 * @returns {object} a pose (STAND's fields)
 * @example poseFor("sleep", 0, 0, 3).lie // 1
 * @example poseFor("sit", 0, 0, 3).drop // 1.2
 * @example poseFor("swat", 0, 1, 3).upR // 0.5
 */
export function poseFor(state, age, u, seat) {
  const sit = sitDims(seat), seated = {drop: sit.drop, thigh: sit.thigh, shin: -sit.thigh};
  switch (state) {
    case "sit": return {...READ, ...seated};
    case "ground": return {...READ, drop: HIP_Y - GROUND_HIPS, thigh: GROUND_THIGH, shin: 0, lean: -0.1};
    case "eat": return {...EAT, ...seated, upR: 1.3, loR: 0.4 + BITE_LIFT * (0.5 + 0.5 * Math.sin(age * BITE_RATE)), head: -0.2 - 0.2 * (0.5 + 0.5 * Math.sin(age * BITE_RATE))};
    case "sleep": return LIE;
    case "raise": return RAISE;
    case "swat": { const k = u * u * (3 - 2 * u); return {...RAISE, upR: RAISE.upR + (SWAT_END.upR - RAISE.upR) * k, loR: RAISE.loR + (SWAT_END.loR - RAISE.loR) * k, lean: SWAT_END.lean * k}; }
    case "tire": return TIRE;
    case "wait": return {...STAND, lean: Math.sin(age * SWAY_RATE) * SWAY * 2};
    default: return {...STAND, lean: Math.sin(age * SWAY_RATE) * SWAY};
  }
}

/* ---------- the model of a giant ---------- */

const SKIN = "#d8a67c", SKIN_DARK = "#c48f66", BOOT = "#3a2a1c", BELT = "#4a3220", BUCKLE = "#d8b048", BOOK_COVER = "#7a3030", BOOK_PAGES = "#efe6cf";
const READER = {tunic: "#4f7a96", trim: "#d9d2bc", pants: "#5a4a3a", hair: "#6b4a2a"};
const SHEPHERD = {tunic: "#7d6c3e", trim: "#a98d4a", pants: "#4e5a3a", hair: "#cfc8b8", wool: "#e8e2d2", wood: "#7a5a32"};
/** The part names the animation turns (the test checks that every one is in the model). */
export const POSE_PARTS = ["hips", "body", "head", "thighL", "thighR", "shinL", "shinR", "armUpperL", "armUpperR", "armLowerL", "armLowerR", "book", "staff"];

/** Pure function. The parts of a giant, parent first (decorations merge into their parents when the model is baked). @param {boolean} shepherd - the shepherd (hat, beard, crook) or the reader (book) */
export function giantParts(shepherd) {
  const c = shepherd ? SHEPHERD : READER;
  const sides = [["L", -1], ["R", 1]];
  return [
    blk("hips", "root", [1.9, 0.8, 1.1], [0, HIP_Y, 0], c.tunic),
    deco("tunicHem", "hips", [2.3, 1.3, 1.4], [0, -0.55, 0], c.tunic), deco("hemTrim", "hips", [2.34, 0.18, 1.44], [0, -1.12, 0], c.trim),
    deco("belt", "hips", [2.25, 0.32, 1.35], [0, 0.32, 0], BELT), deco("buckle", "hips", [0.4, 0.3, 0.1], [0, 0.32, -0.7], BUCKLE),
    ...sides.flatMap(([s, sx]) => [
      limb(`thigh${s}`, "hips", [0.95, THIGH, 1.0], [sx * 0.55, -HIP_SOCKET, 0], c.pants),
      limb(`shin${s}`, `thigh${s}`, [0.85, SHIN, 0.9], [0, -THIGH, 0], c.pants),
      deco(`boot${s}`, `shin${s}`, [1.05, 0.7, 1.5], [0, -SHIN + 0.35, -0.25], BOOT), deco(`bootCuff${s}`, `shin${s}`, [0.98, 0.2, 0.98], [0, -SHIN + 0.8, 0], BELT),
    ]),
    blk("body", "hips", [2.1, 2.6, 1.2], [0, 1.7, 0], c.tunic),
    deco("placket", "body", [0.5, 2.0, 0.06], [0, 0.2, -0.62], c.trim), deco("collar", "body", [1.1, 0.3, 0.9], [0, 1.4, 0], c.trim), deco("neck", "body", [0.62, 0.35, 0.62], [0, 1.5, 0], SKIN_DARK),
    ...(shepherd ? [deco("cloak", "body", [2.3, 2.2, 0.3], [0, 0.3, 0.75], c.wool), deco("satchel", "body", [0.9, 0.9, 0.4], [0.9, -0.7, 0.9], BELT)] : []),
    ...sides.flatMap(([s, sx]) => [
      limb(`armUpper${s}`, "body", [0.85, 1.8, 0.85], [sx * 1.48, 1.05, 0], c.tunic),
      deco(`shoulder${s}`, `armUpper${s}`, [1.0, 0.4, 1.0], [0, -0.1, 0], c.trim),
      limb(`armLower${s}`, `armUpper${s}`, [0.72, 1.8, 0.72], [0, -1.8, 0], SKIN),
      deco(`cuff${s}`, `armLower${s}`, [0.84, 0.35, 0.84], [0, -0.2, 0], c.trim), deco(`hand${s}`, `armLower${s}`, [0.8, 0.85, 0.8], [0, -1.78, 0], SKIN),
      deco(`thumb${s}`, `armLower${s}`, [0.25, 0.45, 0.3], [-sx * 0.45, -1.55, -0.15], SKIN),
    ]),
    blk("head", "body", [1.3, 1.3, 1.3], [0, 2.15, 0], SKIN),
    deco("nose", "head", [0.4, 0.5, 0.5], [0, -0.1, -0.85], SKIN_DARK), deco("mouth", "head", [0.5, 0.07, 0.05], [0, -0.42, -0.66], "#8a4a40"),
    ...pair("ear", "head", [0.15, 0.45, 0.3], [0.72, 0, 0], SKIN), ...pair("brow", "head", [0.4, 0.1, 0.1], [0.3, 0.28, -0.66], c.hair),
    ...eyes("head", 0.3, 0.08, -0.66, 0.2),
    deco("hairBack", "head", [1.4, 1.0, 0.35], [0, 0.15, 0.62], c.hair), ...pair("sideburn", "head", [0.2, 0.6, 0.5], [0.7, 0.15, 0.1], c.hair),
    ...(shepherd ? [
      deco("hatBrim", "head", [2.0, 0.14, 2.0], [0, 0.62, 0], c.wood), deco("hatCrown", "head", [1.45, 0.6, 1.45], [0, 0.92, 0], c.wood), deco("hatBand", "head", [1.5, 0.14, 1.5], [0, 0.76, 0], BELT),
      deco("beard", "head", [1.35, 1.2, 0.55], [0, -0.75, -0.45], c.hair), deco("beardTip", "head", [0.9, 0.5, 0.4], [0, -1.45, -0.35], c.hair), deco("moustache", "head", [1.0, 0.22, 0.3], [0, -0.28, -0.72], c.hair),
    ] : [
      deco("hairTop", "head", [1.4, 0.42, 1.4], [0, 0.71, 0], c.hair), deco("moustache", "head", [0.8, 0.16, 0.2], [0, -0.3, -0.7], c.hair),
      blk("book", "body", [1.9, 1.5, 0.3], [0, 0.75, -2.7], BOOK_COVER, {rot: [0.3, 0, 0]}), deco("pages", "book", [1.75, 1.4, 0.36], [0, 0, 0], BOOK_PAGES), deco("spine", "book", [0.14, 1.5, 0.4], [0, 0, 0], BOOK_COVER),
    ]),
    ...(shepherd ? [part("staff", "armLowerR", [0.3, 10.5, 0.3], [0, -1.7, 0], [0, 1.95, 0], c.wood), deco("crook", "staff", [0.3, 0.3, 1.1], [0, 7.05, -0.5], c.wood), deco("crookEnd", "staff", [0.3, 0.9, 0.3], [0, 6.65, -1.0], c.wood), deco("grip", "staff", [0.4, 0.8, 0.4], [0, 0, 0], BELT)] : []),
  ];
}

/** Command. Poses a giant's model: the blended pose, the walk on top of it, the lie and the book. */
function applyPose(m, g, P, set, p, shepherd) {
  const upright = (1 - clamp(p.drop / WALK_GONE_AT, 0, 1)) * (1 - p.lie), walk = clamp(m.speedNow * SWING_GAIN, 0, SWING_MAX) / SWING_MAX * upright;
  const swing = stride(m, WALK_RATE, SWING_GAIN, SWING_MAX) * upright, cyc = Math.cos(m.phase * WALK_RATE);
  const upL = p.upL - swing * ARM_SWING, upR = p.upR + swing * ARM_SWING * (shepherd ? STAFF_ARM : 1);
  P.hips.position.y = HIP_Y - p.drop;
  P.body.scale.y = 1 + Math.sin(m.age * BREATH_RATE + m.id) * BREATH;
  set("body", p.lean); set("head", p.head);
  set("thighL", p.thigh + swing); set("thighR", p.thigh - swing);
  set("shinL", p.shin - KNEE_BEND * walk * Math.max(0, cyc)); set("shinR", p.shin - KNEE_BEND * walk * Math.max(0, -cyc));
  set("armUpperL", upL, 0, p.rollL); set("armUpperR", upR, 0, p.rollR);
  set("armLowerL", p.loL); set("armLowerR", p.loR);
  if (P.book) P.book.visible = p.book > 0.5; // only while reading
  if (P.staff) set("staff", -(upR + p.loR)); // the crook stays upright whatever the arm does
  g.rotation.x = p.lie * LIE_ANGLE;
  g.position.y += p.lie * LIE_RAISE;
}

/** Command. The animation of a giant: eases `m.bst.pose` toward the pose of its state, then poses the model. */
function animGiant(shepherd) {
  return (m, {g, P, set}) => {
    const S = m.bst, dt = m.age - (S.animAge ?? m.age), u = m.state === "swat" ? progress(m.timer, SWAT_TIME) : 0;
    S.animAge = m.age;
    const target = poseFor(m.state, m.age, u, S.seat ?? DEFAULT_SEAT);
    if (!S.pose) S.pose = target;
    const body = blendPose(S.pose, target, 1 - Math.exp(-dt * POSE_RATE)), limbs = blendPose(S.pose, target, 1 - Math.exp(-dt * LIMB_RATE));
    S.pose = {...body, ...Object.fromEntries(Object.keys(target).filter(f => /^(up|lo|roll|head)/.test(f)).map(f => [f, limbs[f]]))};
    applyPose(m, g, P, set, S.pose, shepherd);
  };
}

/* ---------- the routine of a giant ---------- */

/** Command. Sets the state of a giant's own bookkeeping on its first step (one shape, in `m.bst`). */
function initState(S) {
  if (S.ready) return;
  Object.assign(S, {ready: true, stop: null, route: [], leg: 0, stuck: 0, side: 0, sideDir: 1, ghost: 0, ghostY: 0, stepSin: 0, prevState: "idle", landed: false, seat: DEFAULT_SEAT, pose: null, animAge: undefined});
}

/** Command. Turns the giant's facing toward an angle, at most `rate` radians per second (the heading `m.dir` follows). */
function turnTo(m, dt, want, rate) { m.yaw = turnStep(m.yaw, want, rate * dt); m.dir = m.yaw; }

/** Command. Brakes to a stop in place, keeping its facing. */
const brake = a => steer(a, a.m.yaw, 0, {face: false});

/**
 * Command. Walks toward a heading: turns toward it, and moves forward along its facing, slower while it is turned away. Held against a wall for
 * STUCK_TIME it sidesteps for SIDESTEP_TIME.
 */
function walkYaw(a, want, speed) {
  const {m, dt} = a, b = m.body, S = m.bst;
  S.stuck = b.hitWall ? S.stuck + dt : Math.max(0, S.stuck - dt);
  if (S.stuck > STUCK_TIME) { S.stuck = 0; S.side = SIDESTEP_TIME; S.sideDir = -S.sideDir; }
  if (S.side > 0) { S.side -= dt; steer(a, m.yaw + S.sideDir * Math.PI / 2, speed, {face: false}); return; }
  turnTo(m, dt, want, TURN_RATE);
  steer(a, m.yaw, speed * clamp(Math.cos(angleDiff(want, m.yaw)), 0, 1), {face: false});
}

/** Command. Plays a footstep and shakes the view when a foot comes down (the walk phase's sine crosses zero while walking). */
function footsteps(a) {
  const {m} = a, S = m.bst, s = Math.sin(m.phase * WALK_RATE);
  if (m.speedNow > STEP_SPEED_MIN && stepCrossed(S.stepSin, s)) { say(a, "giant_step", STEP_VOLUME); a.mobs.hooks.shake?.(shakeStrength(a.dist)); }
  S.stepSin = s;
}

/** Command. The giant's voice: now and then a snore, a hum. */
function voice(a) {
  const {m, dt} = a, v = VOICES[m.state];
  if (v && a.dist < HEAR_RANGE && Math.random() < dt / v[1]) say(a, v[0]);
}

/** Command. Wanders round home: walks, then rests in `o.rest` ("ground": sits on the grass; "stand"). */
function roam(a, radius, o) {
  const {m} = a, b = m.body, S = m.bst, outside = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > radius;
  if (m.timer <= 0) {
    if (m.state === "stroll") go(m, o.rest, REST_TIME[0] + Math.random() * REST_TIME[1]);
    else { go(m, "stroll", STROLL_TIME[0] + Math.random() * STROLL_TIME[1]); S.want = Math.random() * Math.PI * 2; }
  }
  if (outside) S.want = heading(m.home[0] - b.x, m.home[1] - b.z); // past the radius: turn for home at once
  if (m.state === "stroll") walkYaw(a, S.want ?? m.yaw, m.def.speed); else brake(a);
}

/** Command. Follows a stop: walks the route (from the waypoint nearest ahead), then settles on its spot and does the act. @returns {boolean} true while the body is held without gravity */
function follow(a, stop) {
  const {m, dt} = a, b = m.body, S = m.bst;
  if (S.stop !== stop) { S.stop = stop; S.route = routeOf(stop); S.leg = routeStart(S.route, [b.x, b.z]); S.seat = stop.seat ?? DEFAULT_SEAT; }
  const last = S.leg >= S.route.length - 1, [wx, wz] = S.route[Math.min(S.leg, S.route.length - 1)], d = Math.hypot(wx - b.x, wz - b.z);
  if (d >= WAYPOINT_NEAR) { if (m.state !== "stroll") go(m, "stroll", 0); walkYaw(a, heading(wx - b.x, wz - b.z), m.def.speed); return false; }
  if (!last) { S.leg++; return false; }
  const spot = restSpot(stop), turn = angleDiff(spot.yaw, m.yaw), settled = d < SETTLE_EPS && Math.abs(turn) < YAW_EPS;
  if (!settled && !ACT_STATES.has(m.state)) go(m, "stroll", 0);
  turnTo(m, dt, spot.yaw, SETTLE_TURN);
  steer(a, heading(wx - b.x, wz - b.z), Math.min(SETTLE_SPEED, d * SETTLE_GAIN), {face: false});
  if (d < SETTLE_EPS) { b.vx = b.vz = 0; }
  if (settled && !ACT_STATES.has(m.state)) { go(m, ACT_STATE[stop.act], 0); if (stop.act === "sleep") say(a, "giant_yawn"); }
  S.ghostY = stop.y;
  return true;
}

/** Command. The fight: stands up, faces the player (walking toward it at the giant's slow speed while out of reach), raises a hand, swats once, rests. */
function fight(a) {
  const {m, dt, toP} = a, b = m.body, S = m.bst, p = a.ctx.player;
  if (!FIGHT_STATES.has(m.state)) { go(m, ACT_STATES.has(m.state) || m.state === "ground" ? "rise" : "face", ACT_STATES.has(m.state) || m.state === "ground" ? RISE_TIME : 0); S.stop = null; }
  const near = inHandReach(handPoint(b, m.yaw), p);
  if (m.state === "rise" || m.state === "tire") { brake(a); if (m.timer <= 0) go(m, "face", 0); return; }
  turnTo(m, dt, toP, FIGHT_TURN);
  if (m.state === "face") {
    if (near && Math.abs(angleDiff(toP, m.yaw)) < FACE_CONE) { go(m, "raise", RAISE_TIME); warn(m, RAISE_TIME); say(a, "giant_grunt", TELL_VOLUME); }
    else if (near) brake(a);
    else steer(a, m.yaw, m.def.speed * clamp(Math.cos(angleDiff(toP, m.yaw)), 0, 1), {face: false});
  } else if (m.state === "raise") {
    brake(a);
    if (m.timer <= 0) { go(m, "swat", SWAT_TIME); S.landed = false; }
  } else if (m.state === "swat") {
    brake(a);
    if (!S.landed && progress(m.timer, SWAT_TIME) >= SWAT_HIT_AT) {
      S.landed = true; say(a, "giant_step", STOMP_VOLUME); a.mobs.hooks.shake?.(shakeStrength(a.dist) * 2);
      if (near) hurtPlayer(a, SWAT_DAMAGE, SWAT_KNOCK, SWAT_TAG);
    }
    if (m.timer <= 0) go(m, "tire", TIRE_TIME);
  }
}

/**
 * Command. One AI step of a giant (see the top of this file): footsteps, voice, then the fight if it was hit, else its plan (or wandering).
 * @param {object} a - the AI argument (bestiary/kit.js) @param {{roam: number, rest: string, tend?: boolean}} o - blocks it wanders from home without a plan, what it does between walks ("ground" or "stand"), and whether it herds the sheep (tendSheep)
 * @returns {boolean} true
 */
export function routine(a, o) {
  const {m, dt} = a, b = m.body, S = m.bst;
  initState(S);
  footsteps(a); voice(a);
  if (o.tend) tendSheep(a);
  S.ghost = Math.max(0, S.ghost - dt);
  if (a.dist > FIGHT_GIVEUP || a.ctx.player.dead) m.provoked = 0;
  let held = false;
  if (m.provoked > CALM_AT) fight(a);
  else {
    if (FIGHT_STATES.has(m.state)) { go(m, "stand", 0); S.stop = null; }
    const stop = m.plan ? activeStop(m.plan, a.ctx.timeOfDay) : null;
    if (stop) held = follow(a, stop);
    else { S.stop = null; roam(a, m.plan ? PLAN_GAP_RADIUS : o.roam, o); }
  }
  if (ACT_STATES.has(S.prevState) && !ACT_STATES.has(m.state)) { S.ghost = GHOST_TIME; S.ghostY = b.y; if (S.prevState === "sleep") say(a, "giant_yawn"); }
  S.prevState = m.state;
  if (held || S.ghost > 0) { // held in furniture, or walking out of it: through blocks, at a fixed height
    b.y += (S.ghostY - b.y) * Math.min(1, dt * GHOST_EASE); b.vy = 0;
    return drive(a, {gravity: 0, noclip: true, jump: 0});
  }
  return drive(a, {step: m.def.step, jump: 0});
}

/* ---------- the giants ---------- */

/** What the two giants share. No `habitat`: they are placed, never random. */
const giantDef = {
  size: GIANT_SIZE, health: GIANT_HEALTH, speed: GIANT_SPEED, step: GIANT_STEP, cap: 2, danger: 0, leash: GIANT_LEASH, keepNear: KEEP_NEAR, weight: 0.02, blood: [0.8, 0.3, 0.3],
  drops: [], snd: {idle: "giant_hum", hurt: "giant_grunt", die: "giant_grunt"},
  buddy: {element: "beast", rarity: 5, catch: 0, size: "huge", moves: [move("stomp", "Stomp", "beast", 12, "area")]},
};
/** The skin: cloth tunic, bare skin for the head and forearms, a paper book, a wooden crook. */
const giantSkin = {coat: "cloth", parts: {head: {coat: "skin"}, "armLower*": {coat: "skin"}, book: {coat: "smooth"}, staff: {coat: "wood"}}};

const giant_reader = entry("giant_reader", {
  def: {...giantDef, name: "Reading Giant", note: "Asleep or deep in a book. Very big. Leave it alone.", skin: giantSkin},
  model: () => giantParts(false),
  ai: a => routine(a, {roam: 12, rest: "ground"}),
  anim: animGiant(false),
});

const giant_shepherd = entry("giant_shepherd", {
  def: {...giantDef, name: "Shepherd Giant", note: "Tall and slow. Minds the sheep. Does not like being hit.", skin: giantSkin},
  model: () => giantParts(true),
  ai: a => routine(a, {roam: 25, rest: "stand", tend: true}),
  anim: animGiant(true),
});

/* ---------- the golden goose ---------- */

/** Seconds of being alive near the player between two eggs, and the seconds after a hit during which it lays none. */
export const GOOSE_EGG_SECONDS = 150, GOOSE_HIT_PAUSE = 60;
/** Laying: seconds the goose sits, and the seconds left when the egg drops; the sparkle (colour, count). */
const GOOSE_LAY_TIME = 2.6, GOOSE_DROP_AT = 1, EGG_SPARKLE = [[1, 0.85, 0.25], 6];
/** Blocks round home it wanders, its walking speed, its flight speed when hit and the seconds it keeps running. */
const GOOSE_ROAM = 8, GOOSE_WALK = 0.9, GOOSE_RUN = 3.4, GOOSE_FLEE_TIME = 4;
/** Seconds between honks, on average. */
const GOOSE_HONK_EVERY = 18;
/** A laying goose folds its legs back under the body this far, sits this low, and tilts its tail down this much (radians). */
const GOOSE_FOLD = 1.2, GOOSE_SIT_Y = 0.3, GOOSE_STAND_Y = 0.44, GOOSE_TILT = 0.3;
/** The goose's colours. */
const GOLD = "#e8b830", GOLD_LIGHT = "#fff0b0", GOLD_DARK = "#c89820", ORANGE = "#f08a20";

/** Pure function. The parts of the golden goose, parent first. */
export function gooseParts() {
  return [
    ...[[-1, "L"], [1, "R"]].flatMap(([sx, s]) => [limb(`leg${s}`, "root", [0.07, 0.26, 0.07], [sx * 0.12, 0.26, 0.04], ORANGE), deco(`foot${s}`, `leg${s}`, [0.18, 0.04, 0.24], [0, -0.24, -0.06], ORANGE)]),
    blk("body", "root", [0.46, 0.36, 0.78], [0, 0.44, 0.02], GOLD),
    deco("breast", "body", [0.36, 0.26, 0.16], [0, 0, -0.36], GOLD_LIGHT), deco("tailFan", "body", [0.22, 0.14, 0.22], [0, 0.1, 0.42], GOLD_DARK, {rot: [-0.5, 0, 0]}), deco("tailTip", "body", [0.14, 0.05, 0.1], [0, 0.17, 0.5], GOLD_LIGHT, {rot: [-0.5, 0, 0]}),
    ...[[-1, "L"], [1, "R"]].flatMap(([sx, s]) => [limb(`wing${s}`, "body", [0.05, 0.24, 0.5], [sx * 0.25, 0.12, -0.05], GOLD_DARK), deco(`wingTip${s}`, `wing${s}`, [0.06, 0.05, 0.3], [0, -0.22, 0.12], GOLD_LIGHT)]),
    stalk("neck", "body", [0.15, 0.42, 0.15], [0, 0.1, -0.34], GOLD, {rot: [-0.35, 0, 0]}),
    blk("head", "neck", [0.19, 0.18, 0.26], [0, 0.46, -0.02], GOLD),
    deco("beak", "head", [0.11, 0.06, 0.18], [0, -0.03, -0.2], ORANGE), deco("beakTip", "head", [0.09, 0.04, 0.06], [0, -0.04, -0.3], GOLD_DARK), deco("crown", "head", [0.14, 0.04, 0.2], [0, 0.1, 0], GOLD_LIGHT),
    ...eyes("head", 0.1, 0.03, -0.06, 0.04),
  ];
}

/** Command. The goose's AI: wanders round home, pecks and honks; hit, it runs a few seconds (never attacks); every GOOSE_EGG_SECONDS it sits and lays an egg (not within GOOSE_HIT_PAUSE of a hit). */
function gooseAi(a) {
  const {m, dt} = a, b = m.body, S = m.bst;
  S.egg = (S.egg ?? 0) + dt; S.hitAt ??= -Infinity; S.lastProvoked ??= 0;
  if (m.provoked > S.lastProvoked) S.hitAt = m.age; // a fresh hit
  S.lastProvoked = m.provoked;
  if (m.fleeTimer > 0) {
    if (m.state !== "flee") { go(m, "flee", GOOSE_FLEE_TIME); say(a, "goose_honk"); }
    steer(a, m.fleeFrom ? heading(b.x - m.fleeFrom.x, b.z - m.fleeFrom.z) + Math.sin(m.age * 3) * 0.4 : a.toP + Math.PI, GOOSE_RUN);
  } else if (m.state === "lay") {
    steer(a, m.dir, 0, {face: false});
    if (!S.dropped && m.timer < GOOSE_DROP_AT) {
      S.dropped = true; a.mobs.hooks.drop("golden_egg", 1, b.x, b.y + 0.4, b.z); say(a, "goose_egg"); puff(a, EGG_SPARKLE[0], EGG_SPARKLE[1], 1.2, 0.08, 0.7, -0.5, 0.4);
    }
    if (m.timer <= 0) go(m, "idle", 1);
  } else if (layDue(S.egg, m.age - S.hitAt) && b.onGround) { go(m, "lay", GOOSE_LAY_TIME); S.egg = 0; S.dropped = false; }
  else { if (m.state === "flee" || m.state === "lay") go(m, "idle", 1); wander(a, GOOSE_ROAM, GOOSE_WALK, [2, 5]); if (Math.random() < dt / GOOSE_HONK_EVERY && a.dist < HEAR_RANGE) say(a, "goose_honk"); }
  return drive(a, {step: 0.6});
}

const golden_goose = entry("golden_goose", {
  def: {name: "Golden Goose", note: "Pecks by the beanstalk. Now and then it lays a golden egg.", size: [0.9, 0.95], health: 10, speed: 1.2, cap: 3, danger: 0, leash: 20, blood: [1, 0.85, 0.3],
    drops: [["feather", 1, 3, 1]], snd: {idle: "goose_honk", hurt: "goose_honk", die: "goose_honk"}, skin: {coat: "feather", parts: {head: {coat: "feather", amount: 0.5}}},
    buddy: {element: "light", rarity: 4, catch: 0.15, size: "small", moves: [move("honk", "Honk", "air", 3, "area"), move("gold_peck", "Gold Peck", "light", 4, "melee")]}},
  model: () => gooseParts(),
  ai: gooseAi,
  anim(m, {g, P, set}) {
    const lay = m.state === "lay", flee = m.state === "flee", peck = m.state === "idle" ? Math.max(0, Math.sin(m.age * 1.4 + m.id) - 0.5) * 2 : 0, flap = flee ? Math.sin(m.age * 20) * 0.7 + 0.9 : 0;
    const s = stride(m, 1.6, 0.8, 0.8);
    set("legL", lay ? -GOOSE_FOLD : s); set("legR", lay ? -GOOSE_FOLD : -s);
    set("wingL", 0, 0, -flap); set("wingR", 0, 0, flap);
    set("neck", -0.35 - peck * 1.1 + (lay ? 0.25 : 0)); set("head", peck * 0.4);
    P.body.position.y = lay ? GOOSE_SIT_Y : GOOSE_STAND_Y;
    g.rotation.x = lay ? GOOSE_TILT : 0; // sits with the tail down
    g.rotation.z = flee ? Math.sin(m.age * 14) * 0.1 : 0;
  },
});

export const GIANT_KINDS = {giant_reader, giant_shepherd, golden_goose};
