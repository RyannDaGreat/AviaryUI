/**
 * The poses of the acted scenes (zombies.js and the scenes after it), in the form activities.js poseOf2 builds them: {body, head, armL, armR, legL, legR, drop, show, tilt}, [rx, ry, rz] per limb,
 * forward-positive, the gnome facing -z. The measured reach numbers below are held by tests/frontier_scene_contact.mjs, which poses a real gnome model and measures the spear tip and the
 * zombie hand in blocks; change a pose and that test says what the spacing has to be.
 * Every pose and timing here is invented, not approved by owner.
 */

/** Seconds of one spear thrust, and the fraction of it at which the tip is fully out (the impact frame). */
export const THRUST_CYCLE = 1.6, THRUST_IMPACT = 0.5;
/** Seconds a struck resident takes to go down, as the zombie scene reads it. */
export const STRUCK_FALL = 0.8;
/**
 * Blocks between a guard's feet and a zombie's feet at the thrust, and between a zombie's feet and its victim's at the strike: from the contact test (tests/frontier_scene_contact.mjs), the spear tip
 * ends just inside the front of the zombie's body and the zombie's hand ends just inside the front of the victim's.
 */
export const SPEAR_SPACING = 2.5, HAND_SPACING = 0.9;
/** Radians the spear leans forward (from upright) when held ready, and when thrust level. */
const SPEAR_READY = -0.5, SPEAR_LEVEL = -1.2;

/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. The thrust of a spear at a zombie: the spear is drawn back, driven level at the front, held an instant, drawn back. The tip is out furthest at THRUST_IMPACT of the cycle.
 * @param {number} t - seconds into the thrust (repeats every THRUST_CYCLE) @param {object} p - a rest pose to fill @returns {object} the pose
 * @example thrust(THRUST_IMPACT * THRUST_CYCLE, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}}).show // ["spear"]
 */
export function thrust(t, p) {
  const k = (t % THRUST_CYCLE) / THRUST_CYCLE, ext = smooth(0.2, THRUST_IMPACT, k) * (1 - smooth(0.62, 0.95, k));
  p.body[0] = 0.12 + 0.18 * ext; p.head[0] = 0.1; p.armR = [1.3 + 0.2 * ext, 0, 0]; p.armL = [0.9, 0, -0.5];
  p.tilt.spear = (SPEAR_READY + (SPEAR_LEVEL - SPEAR_READY) * ext) - p.armR[0];
  p.legL[0] = 0.5 * ext; p.legR[0] = -0.35 * ext; p.show = ["spear", "torch"]; p.tilt.torch = TORCH_TILT - p.armL[0];
  return p;
}
/** Radians the torch leans forward (from upright) in the guard's left hand. */
const TORCH_TILT = -0.3;

/** Pure function. A guard on the march with the spear upright: the legs stride (the walk animation is not used while an act is posed). @example march(0.3, restLike()).show // ["spear"] */
export function march(t, p) {
  const s = Math.sin(t * MARCH_RATE);
  p.armR = [0.15, 0, 0.12]; p.armL = [1.1, 0, -0.15]; p.legL[0] = 0.8 * s; p.legR[0] = -0.8 * s; p.show = ["spear", "torch"]; p.tilt.torch = TORCH_TILT - p.armL[0]; p.body[0] = 0.1; // the torch held out in front
  return p;
}
/** Radians per second of the legs of a marching guard (about the stride of a run). */
const MARCH_RATE = 11;

/** Pure function. Someone who sees the dead coming: arms thrown up and in front, leaning away, trembling. @example alarmed(0, restLike()).armL[0] > 2 // true */
export function alarmed(t, p) {
  const shake = 0.05 * Math.sin(t * 22);
  p.body[0] = -0.2; p.head[0] = -0.25; p.armL = [2.2 + shake, 0, -0.5]; p.armR = [2.2 - shake, 0, 0.5]; p.legL[0] = 0.25; p.legR[0] = -0.2;
  return p;
}

/** Pure function. Hit by a zombie: thrown back, then down on the back, arms flung wide; `t` is seconds since the blow. @example struck(2, restLike()).body[0] < -1 // true (lying) */
export function struck(t, p) {
  const fall = smooth(0.1, STRUCK_FALL, t), recoil = Math.sin(Math.PI * Math.min(1, t / 0.3)) * 0.5;
  p.body[0] = -0.2 - 1.3 * fall - recoil * (1 - fall); p.drop = 0.3 * fall; p.head[0] = -0.3 * (1 - fall); p.legL[0] = 1.5 * fall; p.legR[0] = 1.5 * fall;
  p.armL = [2.0 * (1 - fall) + 0.3, 0, -0.9 * fall - 0.5 * (1 - fall)]; p.armR = [2.0 * (1 - fall) + 0.3, 0, 0.9 * fall + 0.5 * (1 - fall)];
  return p;
}

/** Pure function. Getting up off the ground after the blow: the reverse of `struck`, slowly; `t` seconds since they began. @example rise(0, restLike()).body[0] < -1 // true */
export function rise(t, p) {
  const k = 1 - smooth(0, RISE_SECONDS, t);
  struck(STRUCK_FALL * k + 0.1, p); p.head[0] = 0.2 * k;
  return p;
}
/** Seconds the getting up takes (zombies.js NIGHT.rise is the time given to it). */
export const RISE_SECONDS = 2.5;

/** Seconds taking a spear off its rack (or putting it back) lasts, the fraction of it at which the hand closes on the shaft (take) or lets go (stow), and the blocks between the guard's body and the spear on the rack. */
export const TAKE_SECONDS = 1.4, GRASP_AT = 0.4, RACK_SPACING = 0.5, RACK_SIDE = 0.3;
/** Radians the arm is held out at the rack (forward, level with the shaft), and at rest. */
const REACH = 1.4, ARM_REST = 0.15;

/**
 * Pure function. Taking a spear off the rack in front: the hand reaches out, closes on the shaft at GRASP_AT (the spear is in the hand from then on, shown upright) and the arm comes back.
 * @param {number} t - seconds into the take @param {object} p - a rest pose @returns {object} the pose
 * @example take(0, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}}).show // []
 */
export function take(t, p) {
  const k = Math.min(1, t / TAKE_SECONDS), reach = smooth(0, GRASP_AT, k) * (1 - smooth(GRASP_AT + 0.1, 1, k));
  p.armR = [ARM_REST + (REACH - ARM_REST) * reach, 0, 0]; p.armL = [ARM_REST + (REACH - ARM_REST) * reach, 0, 0]; p.body[0] = 0.1 * reach; p.head[0] = 0.1; // both hands: the right on the spear, the left on the torch
  if (k >= GRASP_AT) { p.show = ["spear", "torch"]; p.tilt.spear = -p.armR[0]; p.tilt.torch = -p.armL[0]; } // upright in the hands whatever the arms do
  return p;
}

/** Pure function. Putting the spear back: the reverse of `take`: the spear is in the hand until the hand opens at GRASP_AT of the stow, then the arm comes back empty. @example stow(0, rest).show // ["spear"] */
export function stow(t, p) {
  const k = Math.min(1, t / TAKE_SECONDS), reach = smooth(0, GRASP_AT, k) * (1 - smooth(GRASP_AT + 0.1, 1, k));
  p.armR = [ARM_REST + (REACH - ARM_REST) * reach, 0, 0]; p.armL = [ARM_REST + (REACH - ARM_REST) * reach, 0, 0]; p.body[0] = 0.1 * reach; p.head[0] = 0.1; // both hands: the right on the spear, the left on the torch
  if (k < GRASP_AT) { p.show = ["spear", "torch"]; p.tilt.spear = -p.armR[0]; p.tilt.torch = -p.armL[0]; }
  return p;
}

/** Pure function. Someone running in panic from the dead: arms thrown up and flailing, leaning forward, the legs driving. `t` = seconds. @example flee(0, restLike()).armL[0] > 2 // true */
export function flee(t, p) {
  const s = Math.sin(t * FLEE_RATE);
  p.body[0] = 0.3; p.head[0] = -0.2; p.armL = [2.3 + 0.35 * s, 0, -0.35]; p.armR = [2.3 - 0.35 * s, 0, 0.35]; p.legL[0] = FLEE_STRIDE * s; p.legR[0] = -FLEE_STRIDE * s;
  return p;
}
/** Radians per second of the legs of a person running in panic, and the radians of their stride. */
export const FLEE_RATE = 13, FLEE_STRIDE = 1;

/** Pure function. Kneeling over someone who is down: sunk low, leaning over them, hands reaching to them, a slight sway. `t` = seconds. @example tend(0, restLike()).drop > 0.3 // true */
export function tend(t, p) {
  const sway = 0.06 * Math.sin(t * TEND_RATE);
  p.drop = 0.42; p.body[0] = 0.5 + sway; p.head[0] = 0.35; p.legL[0] = 1.45; p.legR[0] = 0.95; p.armL = [1.2 + sway, 0, -0.15]; p.armR = [1.0 - sway, 0, 0.15];
  return p;
}
/** Radians per second of the sway of someone kneeling. */
const TEND_RATE = 2.2;

/** Pure function. Walking with an arm round a hurt person: both arms held out and in to take their weight, a slow even step. `t` = seconds. @example support(0, restLike()).armL[0] > 0.5 // true */
export function support(t, p) {
  const s = Math.sin(t * SUPPORT_RATE);
  p.body[0] = 0.08; p.head[0] = 0.15; p.armL = [0.8, 0, -0.6]; p.armR = [0.8, 0, 0.6]; p.legL[0] = 0.45 * s; p.legR[0] = -0.45 * s;
  return p;
}
/** Radians per second of the legs of a helper walking a hurt person home. */
const SUPPORT_RATE = 5;

/** Pure function. A hurt person walking with help: bent forward, head hanging, both arms out and over the helpers' shoulders, short dragging steps. `t` = seconds. @example limp(0, restLike()).head[0] > 0.4 // true */
export function limp(t, p) {
  const s = Math.sin(t * SUPPORT_RATE);
  p.body[0] = 0.35; p.head[0] = 0.55; p.drop = 0.04; p.armL = [0.4, 0, -1.15]; p.armR = [0.4, 0, 1.15]; p.legL[0] = 0.3 * s; p.legR[0] = -0.3 * s;
  return p;
}

/** The zombie as the scenes draw it: its scale (a gnome's dead are gnome-sized; the model is the main game's own zombie, scaled), and measured on the model at scale 1 (tests/frontier_scene_contact.mjs): blocks of the shoulder above the feet and of the arm from the shoulder to the middle of the hand. Scale invented, not approved by owner. */
export const ZOMBIE_SCALE = 0.8, ZOMBIE_SHOULDER = 1.35, ZOMBIE_ARM = 0.66;
/** Radians of a zombie's arms raised for the blow (enemies/night.js "wind"). */
const ZOMBIE_UP = 2.6;
/** Blocks the middle of a zombie hand lands inside the victim front at the blow (so the hand ends just inside the body), and the largest forward lean (radians) the search tries: beyond it a zombie would be lying down. */
export const HAND_INSET = 0.1;
const MAX_LEAN = 1.2;

/**
 * Pure function. How a zombie holds its body and arms at the blow so that its hands land at a height on the victim: the whole figure leans forward from the feet by `lean` (the least that reaches) and the arms
 * hang `arm` radians forward of the body's line. Solved on the planar kinematics of the figure (shoulder at ZOMBIE_SHOULDER, arm ZOMBIE_ARM, both times the scale).
 *
 * @param {number} hitY - blocks above the ground where the hands land (the victim's chest) @param {number} reach - blocks from the zombie's feet to the hands' landing point
 * @returns {{lean: number, arm: number}} radians; lean 0 = upright
 * @example strikeFor(0.7, 0.9).lean > 0 // true (the dead are taller than the living but must lean over a gnome)
 * @example strikeFor(0.7, 0.9).lean > strikeFor(1, 0.9).lean // true (lower victim, deeper lean)
 */
export function strikeFor(hitY, reach) {
  const S = ZOMBIE_SHOULDER * ZOMBIE_SCALE, A = ZOMBIE_ARM * ZOMBIE_SCALE, STEP = 0.01;
  let best = {lean: 0, arm: 0, error: Infinity};
  for (let lean = 0; lean <= MAX_LEAN; lean += STEP) {
    for (let a = 0; a <= Math.PI; a += STEP) {
      const phi = a + lean, y = S * Math.cos(lean) - A * Math.cos(phi), z = S * Math.sin(lean) + A * Math.sin(phi), error = Math.hypot(y - hitY, z - reach);
      if (error < best.error - 1e-9) best = {lean, arm: a, error};
    }
    if (best.error < STRIKE_TOLERANCE) break; // the least lean that reaches
  }
  return {lean: best.lean, arm: best.arm};
}
/** Blocks the hand may miss its landing point by in the solution (a hand is 0.16 wide). */
const STRIKE_TOLERANCE = 0.03;

/**
 * Pure function. The angle (radians) of a zombie's arms `progress` of the way through the strike: raised at 0, at `arm` (forward of the body's line) at 1, the contact.
 * @example strikeAngle(0, 0.5) // 2.6
 * @example strikeAngle(1, 0.5) // 0.5
 */
export const strikeAngle = (progress, arm) => ZOMBIE_UP + (arm - ZOMBIE_UP) * smooth(0, 1, progress);

/**
 * Command. Sets a zombie's body lean and both arms to the strike (after mobs.js animate, which posed them for its own state). Mutates the model parts' and group's rotation.
 * @param {{model: {group: {rotation: {x: number}}, parts: Object<string, {rotation: {x: number}}>}}} mob @param {number} progress - 0 raised .. 1 at the victim @param {{lean: number, arm: number}} aim - strikeFor
 */
export function strikeArms(mob, progress, aim) {
  const P = mob.model.parts, a = strikeAngle(progress, aim.arm), k = smooth(0, 1, progress);
  P.armL.rotation.x = a; P.armR.rotation.x = a; P.body.rotation.x = 0; mob.model.group.rotation.x = -aim.lean * k;
}

/** Radians a zombie's arms are held out in front while it walks, and the body's hunch (both arms, the walk of the dead). */
const ZOMBIE_REACH = 1.45, ZOMBIE_HUNCH = -0.3;

/**
 * Command. Sets a walking zombie's arms both out in front of it, a deeper hunch and a slow lurch of the head (after mobs.js animate, which holds one arm out and lets the other hang). Mutates the model parts' rotation.
 * @param {{model: {parts: Object<string, {rotation: {x: number}}>}}} mob @param {number} t - seconds (the sway)
 */
export function walkOfTheDead(mob, t) {
  const P = mob.model.parts;
  P.armL.rotation.x = ZOMBIE_REACH + 0.08 * Math.sin(t * 1.7); P.armR.rotation.x = ZOMBIE_REACH + 0.08 * Math.sin(t * 1.9 + 1);
  P.body.rotation.x = ZOMBIE_HUNCH;
}

/** The poses by act name (joined to activities.js poseOf2) and the props each shows. */
export const SCENE_POSES = {thrust, march, alarmed, struck, rise, take, stow, flee, tend, support, limp};
export const SCENE_PROPS_FOR = {thrust: ["spear", "torch"], march: ["spear", "torch"], take: ["spear", "torch"], stow: ["spear", "torch"]};
/** Seconds of one cycle of the scene acts that the ordinary avatar path (activities.js apply) poses by cycle: a stride of the panic run. */
export const SCENE_CYCLE = {flee: 2 * Math.PI / FLEE_RATE};
/** The torch a guard carries: a stick with a flame (blocks; the grip is at the origin, the flame at the top). Invented, not approved by owner. */
export const TORCH_PROP = [{size: [0.05, 0.5, 0.05], at: [0, 0.12, 0], hex: "#6a4a2a"}, {size: [0.13, 0.16, 0.13], at: [0, 0.45, 0], hex: "#ff8a1e"}, {size: [0.07, 0.12, 0.07], at: [0, 0.55, 0], hex: "#ffe27a"}];
/** Blocks above the grip that the torch's flame burns (the light of a held torch is put there). */
export const TORCH_FLAME_HEIGHT = 0.5;

/** Blocks above the ground of the chest of a resident of each age class (ages.js AGE_CLASSES): the shoulders of the gnome figure of that class at its scale (0.80 adult, 0.80 child, 0.70 youth, 0.73 old, 0.44 baby; measured by tests/frontier_scene_contact.mjs) less a hand's height. Where a zombie's hands land. */
export const CHEST_Y = {baby: 0.34, child: 0.7, youth: 0.6, adult: 0.7, old: 0.63};
