/**
 * Work animations of gnomes, as pure functions of the time into the act. Every act is a few beats (reach, touch, hold, draw back), and the
 * moments where the tool touches the work are listed as contacts: the runtime plays a sound and throws particles at each one, so the
 * look and the sound agree.
 *
 * One convention for all angles written here (radians, the gnome faces -z): a positive angle on an arm or a leg swings it FORWARD, a positive angle on
 * the body or the head bends it FORWARD (leans, nods). `applyPose` turns that into the model's own signs (mobs.js: forward is a negative turn
 * about x for the body and the head, a positive one for the arms and legs).
 *
 * A pose is {body, head, armL, armR, legL, legR} as [rx, ry, rz] (rz of an arm: positive = away from the body), `drop` (blocks the torso sinks,
 * for kneeling), `show` (gear parts drawn) and `tilt` (gear part -> extra turn about x, so a pen points at the page, a can pours and a rod points up).
 */

import {FLEX_SIGN, checkFlex} from "../people/limbs.js";
import {settleJoints} from "../people/joints.js";

/** Breathing of a standing gnome: pitch of the body and the head (radians) and its period (s). */
const BREATH = 0.02, BREATH_PERIOD = 3.6;
/**
 * The heights (blocks above the feet) at which a model's torso and legs hang at rest, read once from the model before any pose moves them.
 * The hips are not at one height: the designer (people/designer.js) puts them at the leg length, so a child's are lower than an adult's
 * and stilts raise them. A pose that wrote one fixed height for the torso pulled it off the legs of every figure whose hips are not there.
 * Keyed by the model's parts object.
 */
const REST_Y = new WeakMap();
/** The parts a pose moves up and down together with `drop`: torso and both legs (arms and head hang from the torso). */
const SINKING_PARTS = ["body", "legL", "legR"];

/** How high a gnome's arm goes (radians from hanging; 1.57 is level) to put a hand on a desk top (0.88 high; the shoulder is at 0.8), and the angle of the pen from the hand. */
const DESK_ARM = 2.1, PEN_ANGLE = 0.6, PEEL_ANGLE = 1.45;
/** Seconds of one writing cycle (dip the pen, write, lift), and when in it the pen touches the ink. */
const WRITE_CYCLE = 5, INK_AT = 0.9;
/** Seconds per hammer blow and the share of a blow at which the hammer lands; blows in a round and the rest (wiping the brow) after them. */
export const HAMMER_PERIOD = 0.9, HAMMER_HIT = 0.72;
const HAMMER_BLOWS = 6, HAMMER_REST = 1.6, HAMMER_ROUND = HAMMER_BLOWS * HAMMER_PERIOD + HAMMER_REST;
/** Seconds of one wipe-and-arrange round at the stall counter, and every how many rounds the gnome sets a thing down with a tap. */
const TIDY_ROUND = 3.2, TIDY_TAP_EVERY = 3, TIDY_TAP_AT = 2.8;
/** The oven act: when the peel is in, and the share of the act when it comes out. */
const OVEN_IN = 1.6, OVEN_OUT = 0.58;
/** The fishing act: when the cast lands, and the seconds of reeling at the end. */
export const CAST_LANDS = 1.7, REEL_SECONDS = 2.6;
/** Plant act: the digging blows (s) and when the seedling goes in. */
const DIG_AT = [0.9, 1.5, 2.1, 2.7], PLANT_IN = 3.6;
/** Pour act: the can starts to pour this far in (s). */
const POUR_FROM = 1.3;
/** Mine act: seconds per swing of the pick and the share of a swing at which it strikes; crank act: turns of the winch handle per second. */
export const MINE_PERIOD = 0.9, MINE_HIT = 0.55;
const CRANK_RATE = 3.5;
/** Seconds between the steam puffs of the stir act (every other beat). */
const STIR_STEAM = 1.3;
/** Bites of the eating act (s). */
const BITES = [0.9, 1.9, 2.9];
/** Rec Hall staff acts (leisure/staff.js). The mop: seconds per stroke (one way and back) and the angle of the mop from straight down (radians). The repair: seconds per turn of the wrench and the share of it at which it bites. The polish: seconds per rub of the glass. */
export const MOP_PERIOD = 1.7, MOP_ANGLE = 0.3, TURN_PERIOD = 1.3, TURN_BITE = 0.6, POLISH_PERIOD = 1.1;
/** Performers (performers/runtime.js). Singing: the sway's period in radians per second, and the seconds the arms take to rise at the start and relax at the end. Playing: radians per second of the
 * squeeze of the accordion and of the strum of the lute, and the angle each instrument is held at, from hanging straight down (forward positive: 1.57 is level, more is up). The bow: the lean in radians. */
const SWAY_RATE = 0.9, SING_LIFT = 1.2, SQUEEZE_RATE = 2.4, STRUM_RATE = 5.5, LUTE_ANGLE = 2.0, ACCORDION_ANGLE = 1.5, BOW_LEAN = 0.75;

/** A pose with every limb at rest. `elbowL`, `elbowR`, `kneeL`, `kneeR` are the bends (radians, 0 = straight, never negative: people/limbs.js) of the joints the two-segment limbs of people/designer.js have; a pose that leaves them out has straight limbs. */
const rest = () => ({body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], elbowL: 0, elbowR: 0, kneeL: 0, kneeR: 0, drop: 0, show: [], tilt: {}});

/** Pure function. Smooth step from 0 to 1 as t goes from a to b (a may be above b: then it falls). @example ease(0, 2, 1) // 0.5 */
const ease = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Pure function. A short bump of height 1 at time `at` (a bell of about `width` seconds). @example bump(1, 1, 0.3) // 1 */
const bump = (t, at, width) => Math.exp(-((t - at) ** 2) / (width * width));

/**
 * Pure function. A value that moves smoothly through keyframes [[time, value], ...] (times rising); holds the first and last value outside them.
 *
 * @example keys(1, [[0, 0], [2, 10]]) // 5
 * @example keys(5, [[0, 0], [2, 10]]) // 10
 * @example keys(3, [[0, 1], [2, 1], [4, 5]]) // 3
 */
export const keys = (t, ks) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return ks[i - 1][1] + (ks[i][1] - ks[i - 1][1]) * ease(ks[i - 1][0], ks[i][0], t);
  return ks[ks.length - 1][1];
};

/**
 * Pure function. The pose of a gnome doing `act` for `t` seconds of `dur`. Gear in `show` is the tool of the act (the carried good is added).
 *
 * @param {string|null} act - "mine", "crank", "write", "plant", "water", "bake", "hammer", "cast", "hand", "pick", "put", "tidy", "eat", "stir", "mop", "repair", "polish", "sing", "play_lute", "play_accordion", "bow", "idle" or null (standing or walking)
 * @param {number} t - seconds since the act began
 * @param {number} dur - seconds the act lasts
 * @param {{carry?: (string|null)}} [o] - the good in the arm
 * @returns {{body: number[], head: number[], armL: number[], armR: number[], legL: number[], legR: number[], drop: number, show: string[]}}
 *
 * @example poseOf("write", 0, 16).show // ["pen"]
 * @example poseOf("write", 3, 16).body[0] > 0 // true (leans over the page)
 * @example poseOf("hammer", 0.65, 20).armR[0] < 1.6 // true (the arm is down on the anvil at the blow)
 * @example poseOf("hammer", 0.45, 20).armR[0] > 2.4 // true (and up before it)
 * @example poseOf("hand", 0.5, 1.6, {carry: "book"}).armL[0] > 1.1 // true (the goods are held out)
 * @example poseOf(null, 0, 0, {carry: "bread"}).armL[0] > 0.8 // true (walks holding it)
 * @example poseOf("mop", 0.4, 10).show // ["mop"]
 * @example poseOf("repair", 3, 12).show // ["wrench"]
 * @example poseOf("repair", 3, 12).body[0] > 0.4 // true (leans into the machine)
 * @example poseOf("polish", 1, 8).show // ["rag", "drink"]
 * @example poseOf("sing", 6, 80).head[0] < 0 // true (the head is back)
 * @example poseOf("play_lute", 3, 80).show // ["lute"]
 * @example poseOf("play_accordion", 3, 80).show // ["accordion"]
 * @example poseOf("bow", 1, 2.5).body[0] > 0.5 // true (leaning forward)
 */
export function poseOf(act, t, dur, {carry = null} = {}) {
  const p = rest();
  switch (act) {
    case "write": {
      const c = t % WRITE_CYCLE, scribble = ease(1.5, 1.8, c) * (1 - ease(4.5, 4.8, c)), flip = ease(dur - 0.7, dur - 0.45, t) * (1 - ease(dur - 0.3, dur, t));
      p.body[0] = 0.4; p.head[0] = 0.15 + Math.sin(t * 1.7) * 0.04; p.armL = [DESK_ARM + 0.3 * flip, 0, -0.15 - 0.3 * flip];
      p.armR = [keys(c, [[0, DESK_ARM], [INK_AT, DESK_ARM - 0.3], [1.3, DESK_ARM - 0.1], [1.7, DESK_ARM], [4.5, DESK_ARM], [5, DESK_ARM]]) + Math.sin(t * 11) * 0.05 * scribble, 0,
        keys(c, [[0, 0.1], [INK_AT, -0.45], [1.5, 0.05]]) + Math.sin(t * 2.3) * 0.12 * scribble];
      p.show = ["pen"]; p.tilt.pen = PEN_ANGLE - p.armR[0]; // the pen points down at the page whatever the arm does
      break;
    }
    case "plant": {
      const down = ease(0, 0.6, t) * ease(dur, dur - 0.8, t), dig = DIG_AT.reduce((m, d) => Math.max(m, bump(t, d, 0.2)), 0), place = bump(t, PLANT_IN, 0.35);
      p.drop = 0.2 * down; p.body[0] = 0.9 * down; p.head[0] = 0.5 * down; p.legL[0] = p.legR[0] = 1.25 * down;
      p.armR = [0.3 + 0.55 * dig + 0.35 * place + Math.sin(t * 5) * 0.04, 0, 0.1]; p.armL = [0.4 + 0.3 * Math.max(dig, place), 0, -0.1];
      break;
    }
    case "water": {
      const lift = ease(0, 0.9, t) * ease(dur, dur - 0.9, t), pour = waterTilt(t, dur) / WATER_TILT;
      p.body[0] = 0.18 * lift; p.head[0] = 0.4 * lift;
      p.armR = [1.15 * lift + 0.1 * pour, 0, 0.12 * lift]; p.armL = [0.45 * lift, 0, -0.1];
      p.show = ["can"]; p.tilt.can = -p.armR[0] - waterTilt(t, dur); // the spout stays level while the arm lifts, then tips down
      break;
    }
    case "bake": {
      const out = dur * OVEN_OUT, lean = ease(0, 0.8, t) * ease(dur, dur - 1.2, t), wait = t > OVEN_IN && t < out ? Math.sin(t * 1.6) * 0.03 : 0;
      p.body[0] = 0.32 * lean + 0.1 * (ease(0.6, OVEN_IN, t) - ease(out - 0.3, out + 0.5, t)); p.head[0] = 0.3 * lean;
      p.armR = [DESK_ARM * keys(t, [[0, 0.4], [0.6, 0.55], [OVEN_IN, 1], [out, 1], [out + 0.6, 0.6], [dur - 1, 0.45]]) + wait, 0, 0.02];
      p.armL = [1.2 * keys(t, [[0, 0.3], [OVEN_IN, 0.7], [out, 0.7], [out + 0.6, 0.9], [dur - 1, 0.5]]), 0, -0.1];
      p.show = ["peel"]; p.tilt.peel = PEEL_ANGLE - p.armR[0]; // the peel stays nearly level whatever the arm does
      break;
    }
    case "hammer": {
      const r = t % HAMMER_ROUND, blows = HAMMER_BLOWS * HAMMER_PERIOD, k = (r % HAMMER_PERIOD) / HAMMER_PERIOD;
      p.body[0] = 0.15; p.head[0] = 0.25; p.armL = [1.1, 0, -0.2]; p.show = ["hammer"];
      if (r > blows) { // wipes the brow between rounds
        const w = ease(blows, blows + 0.4, r) * ease(HAMMER_ROUND, HAMMER_ROUND - 0.4, r);
        p.armR = [1.75 + 0.8 * w, 0, -0.5 * w]; p.head[0] = 0.25 - 0.35 * w; p.body[0] = 0.15 - 0.2 * w;
      } else p.armR = [keys(k, [[0, 1.75], [0.5, 2.75], [HAMMER_HIT, 1.65], [0.82, 1.85], [1, 1.75]]), 0, 0];
      break;
    }
    case "cast": {
      const reel = dur - t < REEL_SECONDS, wind = ease(0.2, 1.1, t) * ease(1.35, 1.1, t), since = t - dur * 0.5, twitch = since > 0 && since < 0.5 ? Math.sin(since * Math.PI * 4) * 0.16 : 0;
      p.body[0] = 0.05 - 0.1 * wind; p.legL[0] = 0.15; p.legR[0] = -0.15; p.armL = [1.1, 0, -0.15];
      p.armR = [keys(t, [[0, 0.9], [1.1, 2.1], [1.45, 1.1], [CAST_LANDS, 1.05], [dur - REEL_SECONDS, 1.15]]) + (reel ? Math.sin(t * 15) * 0.1 + ease(dur - 1, dur - 0.3, t) * 0.6 : 0) + twitch, 0, 0];
      p.show = ["rod", "line"]; p.lineOut = t > 1.4; p.tilt.rod = 0.9; // the rod points up and forward
      break;
    }
    case "mine": {
      const k = (t % MINE_PERIOD) / MINE_PERIOD;
      p.body[0] = 0.28; p.head[0] = 0.2; p.armL = [1.25, 0, -0.2]; p.armR = [keys(k, [[0, 2.9], [0.3, 3.1], [MINE_HIT, 1.35], [0.8, 1.7], [1, 2.9]]), 0, 0.05]; p.show = ["pick"];
      break;
    }
    case "crank": {
      p.body[0] = 0.2 + Math.sin(t * CRANK_RATE) * 0.08; p.head[0] = 0.1;
      p.armR = [1.6 + Math.sin(t * CRANK_RATE) * 0.6, 0, 0.1]; p.armL = [1.6 + Math.cos(t * CRANK_RATE) * 0.6, 0, -0.1];
      break;
    }
    case "hand": {
      const out = ease(0, 0.5, t) * ease(dur, dur - 0.5, t);
      p.body[0] = 0.1 * out; p.head[0] = 0.1; p.armL = [DESK_ARM * out, 0, -0.08]; p.armR = [0.6 * DESK_ARM * out, 0, 0.15];
      break;
    }
    case "pick": {
      const dn = ease(0, 0.4, t) * ease(dur, 0.55, t);
      p.body[0] = 0.4 * dn; p.head[0] = 0.2 * dn; p.armL = [0.4 + 0.5 * dn, 0, -0.1]; p.armR = [DESK_ARM * dn, 0, 0.1];
      break;
    }
    case "put": {
      const dn = ease(0, 0.5, t) * ease(dur, 0.7, t);
      p.body[0] = 0.35 * dn; p.head[0] = 0.2 * dn; p.armL = [0.4 + (DESK_ARM - 0.4) * dn, 0, -0.1]; p.armR = [0.3 + 0.5 * dn, 0, 0.1];
      break;
    }
    case "tidy": {
      const r = t % TIDY_ROUND, wipe = ease(0, 0.3, r) * ease(2.4, 2.1, r), tap = bump(r, TIDY_TAP_AT, 0.1);
      p.body[0] = 0.12 * wipe; p.head[0] = 0.2 + Math.sin(t * 0.8) * 0.12;
      p.armR = [DESK_ARM - 0.1 * (1 - wipe) + Math.sin(r * 5) * 0.06 * wipe - 0.1 * tap, 0, Math.sin(r * 5.5) * 0.35 * wipe];
      p.armL = [0.2 + 0.2 * wipe + (1 - wipe) * ease(2.3, 2.6, r), 0, -0.1];
      break;
    }
    case "mop": {
      const sweep = Math.sin((t / MOP_PERIOD) * Math.PI * 2);
      p.body[0] = 0.3; p.head[0] = 0.2; p.body[1] = 0.25 * sweep; p.armR = [1.25, 0.1 * sweep, 0.12]; p.armL = [1.15, 0.1 * sweep, -0.15];
      p.legL[0] = 0.12 * sweep; p.legR[0] = -0.12 * sweep; p.show = ["mop"]; p.tilt.mop = MOP_ANGLE - p.armR[0]; // the mop stays nearly upright whatever the arms do
      break;
    }
    case "repair": {
      const k = (t % TURN_PERIOD) / TURN_PERIOD, lean = ease(0, 0.6, t) * ease(dur, dur - 0.6, t);
      p.body[0] = 0.5 * lean; p.head[0] = 0.3 * lean; p.armL = [1.0 + 0.8 * lean, 0, -0.2]; // one hand braces on the machine
      p.armR = [1.6 + 0.9 * lean + keys(k, [[0, 0], [TURN_BITE, 0.5], [0.8, 0.3], [1, 0]]) * lean, 0, 0.1]; p.show = ["wrench"]; p.tilt.wrench = 0.9 - p.armR[0]; // the wrench points at the work
      break;
    }
    case "polish": {
      const rub = Math.sin((t / POLISH_PERIOD) * Math.PI * 2);
      p.body[0] = 0.06; p.head[0] = 0.25; p.armL = [1.15, 0, -0.3]; p.armR = [1.3 + 0.1 * rub, 0, -0.45 + 0.15 * Math.cos((t / POLISH_PERIOD) * Math.PI * 2)];
      p.show = ["rag", "drink"]; p.tilt.drink = -p.armL[0]; // the glass is held up level, the cloth turns round it
      break;
    }
    case "sing": { // a performer sings: head back, a slow sway, one hand on the chest and the other open, the arms rise as the song begins and relax at its end
      const sway = Math.sin(t * SWAY_RATE), lift = ease(0, SING_LIFT, t) * ease(dur, dur - SING_LIFT, t);
      p.body[0] = -0.06; p.body[1] = 0.08 * sway; p.head[0] = -0.18 - 0.05 * Math.sin(t * 1.7); p.head[1] = 0.12 * sway;
      p.armR = [1.15 * lift + 0.08 * Math.sin(t * 0.8), 0, 0.2]; p.armL = [0.5 + 0.35 * lift + 0.12 * Math.sin(t * 1.3), 0, -0.45 * lift];
      break;
    }
    case "play_lute": { // both hands on a lute held across the body, the right hand strumming, the head nodding with the beat
      const strum = Math.sin(t * STRUM_RATE), lift = ease(0, 0.8, t) * ease(dur, dur - 0.8, t);
      p.body[0] = 0.04; p.body[1] = 0.06 * Math.sin(t * SWAY_RATE); p.head[0] = 0.08 + 0.06 * Math.sin(t * STRUM_RATE / 2);
      p.armR = [1.3 * lift + 0.08 * strum, 0, 0.1]; p.armL = [1.0 + 0.45 * lift, 0, -0.25];
      p.show = ["lute"]; p.tilt.lute = LUTE_ANGLE - p.armR[0]; // the lute keeps its angle whatever the arm does
      break;
    }
    case "play_accordion": { // an accordion squeezed in and out in front of the chest, the whole gnome swaying with it
      const squeeze = Math.sin(t * SQUEEZE_RATE), lift = ease(0, 0.8, t) * ease(dur, dur - 0.8, t);
      p.body[0] = 0.02 + 0.03 * squeeze; p.body[1] = 0.08 * Math.sin(t * SWAY_RATE); p.head[0] = 0.04; p.head[1] = 0.1 * Math.sin(t * SWAY_RATE);
      p.armR = [1.35 * lift + 0.12 * squeeze, 0, 0.18 * squeeze]; p.armL = [1.35 * lift - 0.12 * squeeze, 0, -0.18 * squeeze];
      p.show = ["accordion"]; p.tilt.accordion = ACCORDION_ANGLE - p.armR[0];
      break;
    }
    case "bow": { // the bow after the song
      const down = ease(0, dur * 0.35, t) * ease(dur, dur * 0.65, t);
      p.body[0] = BOW_LEAN * down; p.head[0] = 0.3 * down; p.armL = [0.2, 0, -0.1]; p.armR = [0.2 + 0.4 * down, 0, 0.1];
      break;
    }
    case "stir": { // the cook stirs the pot with a long spoon: a slow circle, a lean over the steam
      const c = t * 3.2;
      p.body[0] = 0.22; p.head[0] = 0.28 + Math.sin(t * 0.9) * 0.05; p.armR = [1.45 + Math.sin(c) * 0.12, 0, 0.12 + Math.cos(c) * 0.12]; p.armL = [0.55, 0, -0.12];
      break;
    }
    case "eat": {
      const bite = Math.max(0, Math.sin(t * 3.2 - 0.6)), chew = t > 0.5 ? Math.sin(t * 9) * 0.04 : 0;
      p.armL = [0.9 + 1.4 * bite, 0, -0.2 * bite]; p.head[0] = 0.15 * bite + chew; p.body[0] = 0.04;
      break;
    }
    default:
      if (carry) p.armL = [0.95, 0, -0.1];
  }
  if (carry && act !== "pick") { p.show = [...p.show, carry]; p.tilt[carry] = -p.armL[0]; } // a carried good stays level on the hand
  return p;
}

/** The angle the can is tipped to when pouring (radians). */
const WATER_TILT = 1.1;

/**
 * Pure function. The angle the watering can is tipped at a moment of the water act (0 outside the pour).
 * @example waterTilt(2.5, 5) > 0.3 // true
 * @example waterTilt(0.2, 5) // 0
 */
export const waterTilt = (t, dur) => WATER_TILT * ease(POUR_FROM, POUR_FROM + 0.5, t) * ease(dur - 0.9, dur - 1.3, t);

/**
 * Pure function. The moments of an act when the tool touches the work, as [{at, fx}] (seconds, fx name) in time order: the runtime throws the
 * particles and plays the sound of each `fx` there.
 *
 * @param {string} act @param {number} dur - seconds of the act
 * @returns {Array<{at: number, fx: string}>}
 *
 * @example contacts("write", 16).filter(c => c.fx === "ink").length // 4 (the pen is dipped four times in 16 s)
 * @example contacts("hammer", 20)[0] // {at: 0.648, fx: "spark"}
 * @example contacts("plant", 5).map(c => c.fx).join() // "soil,soil,soil,soil,leaf"
 * @example contacts("walk", 3) // []
 * @example contacts("mop", 4).map(c => c.fx).join() // "swish,swish,swish,swish,swish"
 * @example contacts("repair", 8)[0] // {at: 0.78, fx: "spark"}
 */
export function contacts(act, dur) {
  const out = [];
  switch (act) {
    case "write": for (let c = INK_AT; c < dur; c += WRITE_CYCLE) out.push({at: c, fx: "ink"}); out.push({at: dur - 0.35, fx: "page"}); break;
    case "plant": for (const d of DIG_AT) out.push({at: d, fx: "soil"}); out.push({at: PLANT_IN, fx: "leaf"}); break;
    case "water": out.push({at: POUR_FROM, fx: "water"}); break;
    case "bake": out.push({at: OVEN_IN, fx: "oven"}, {at: dur * OVEN_OUT + 0.3, fx: "steam"}); break;
    case "hammer": for (let r = 0; r < dur; r += HAMMER_ROUND) for (let b = 0; b < HAMMER_BLOWS; b++) { const at = r + (b + HAMMER_HIT) * HAMMER_PERIOD; if (at < dur) out.push({at: Math.round(at * 1000) / 1000, fx: "spark"}); } break;
    case "cast": out.push({at: CAST_LANDS, fx: "splash"}, {at: dur - 0.25, fx: "splash"}); break;
    case "mine": for (let r = 0; r < dur; r += MINE_PERIOD) if (r + MINE_HIT * MINE_PERIOD < dur) out.push({at: Math.round((r + MINE_HIT * MINE_PERIOD) * 1000) / 1000, fx: "chip"}); break;
    case "hand": out.push({at: 0.55, fx: "coin"}); break;
    case "pick": out.push({at: 0.4, fx: "thud"}); break;
    case "put": out.push({at: 0.5, fx: "thud"}); break;
    case "tidy": for (let r = TIDY_ROUND * (TIDY_TAP_EVERY - 1); r + TIDY_TAP_AT < dur; r += TIDY_ROUND * TIDY_TAP_EVERY) out.push({at: r + TIDY_TAP_AT, fx: "tap"}); break;
    case "eat": for (const b of BITES) out.push({at: b, fx: "bite"}); break;
    case "stir": for (let r = STIR_STEAM; r < dur; r += STIR_STEAM * 2) out.push({at: r, fx: "steam"}); break;
    case "mop": for (let r = MOP_PERIOD / 4; r < dur; r += MOP_PERIOD / 2) out.push({at: Math.round(r * 1000) / 1000, fx: "swish"}); break;
    case "repair": for (let r = 0; r < dur; r += TURN_PERIOD) if (r + TURN_BITE * TURN_PERIOD < dur - 0.6) out.push({at: Math.round((r + TURN_BITE * TURN_PERIOD) * 1000) / 1000, fx: r % (TURN_PERIOD * 4) < TURN_PERIOD ? "spark" : "clank"}); break;
    case "polish": for (let r = POLISH_PERIOD * 4; r < dur; r += POLISH_PERIOD * 4) out.push({at: Math.round(r * 1000) / 1000, fx: "tap"}); break;
    default: break;
  }
  return out;
}

/**
 * Pure function. The contacts of an act that fall in the moments (t0, t1] of it.
 *
 * @param {string} act @param {number} dur @param {number} t0 - seconds into the act at the last look @param {number} t1 - now
 * @returns {string[]} fx names
 *
 * @example contactsBetween("hammer", 20, 0.5, 0.7) // ["spark"] (the first blow lands at 0.648 s)
 * @example contactsBetween("hammer", 20, 0.7, 0.8) // [] (already counted)
 */
export const contactsBetween = (act, dur, t0, t1) => contacts(act, dur).filter(c => c.at > t0 && c.at <= t1).map(c => c.fx);

/**
 * Pure function. The small motion of a standing gnome's breathing: [body pitch, head pitch] (forward-positive).
 * @example breath(0)[0] === 0 // true
 * @example Math.abs(breath(0.9)[0]) <= 0.02 // true
 */
export const breath = t => [Math.sin((t / BREATH_PERIOD) * Math.PI * 2) * BREATH, Math.sin((t / BREATH_PERIOD) * Math.PI * 2 + 1) * BREATH * 1.5];

/**
 * Command. Moves the torso and both legs down by `drop` blocks from where they hang at rest (negative: up, for a hop), so the hips stay joined.
 * Reads each part's rest height the first time it is called for a model. `drop` 0 stands the figure at rest.
 *
 * @param {Record<string, {position: {y: number}}>} P - model parts
 * @param {number} drop - blocks to sink; negative lifts
 * @example sinkTo(P, 0.38) // torso and legs both 0.38 lower than at rest
 */
export function sinkTo(P, drop) {
  let rest = REST_Y.get(P);
  if (!rest) { rest = Object.fromEntries(SINKING_PARTS.map(n => [n, P[n].position.y])); REST_Y.set(P, rest); }
  for (const n of SINKING_PARTS) P[n].position.y = rest[n] - drop;
}

/** The parts of the two-segment limbs that hang from the upper segments (people/designer.js). */
const JOINT_PARTS = new Set(["foreL", "foreR", "shinL", "shinR"]);

/**
 * Pure function. The node rotations [rx, ry, rz] of every posed part of a model for a pose: this file's forward-positive angles turned into the model's signs (the body and the head
 * forward = a negative turn about x; an arm or leg forward = a positive one; an elbow bends forward: +x; a knee bends backward: -x). An elbow or knee outside what a body does is refused.
 *
 * @param {ReturnType<typeof poseOf>} pose @param {number} [time] - seconds, for the breathing
 * @returns {Record<string, number[]>} part name -> node rotation
 * @example nodeAngles(poseOf(null, 0, 0)).armL // [0, 0, 0]
 * @example nodeAngles({...poseOf(null, 0, 0), elbowR: 1.2}).foreR // [1.2, 0, 0]
 * @example nodeAngles({...poseOf(null, 0, 0), kneeL: 0.5}).shinL // [-0.5, 0, 0] (the shin folds back)
 * @example nodeAngles(poseOf("mine", 0, 6)).body[0] < 0 // true (leaning forward is a negative turn)
 */
export function nodeAngles(pose, time = 0) {
  const [bodyB, headB] = breath(time), out = {
    body: [-(pose.body[0] + bodyB), pose.body[1], pose.body[2]], head: [-(pose.head[0] + headB), pose.head[1], pose.head[2]],
    armL: pose.armL, armR: pose.armR, legL: pose.legL, legR: pose.legR,
  };
  for (const side of ["L", "R"]) {
    out[`fore${side}`] = [FLEX_SIGN.arm * checkFlex(pose[`elbow${side}`] ?? 0, "elbow"), 0, 0];
    out[`shin${side}`] = [FLEX_SIGN.leg * checkFlex(pose[`knee${side}`] ?? 0, "knee"), 0, 0];
  }
  return out;
}

/**
 * Command. Writes a pose onto a gnome model: limb angles, the torso's drop and which gear shows (`g_pen`, `g_bread` ...; a gnome carries gear
 * only for its own trade). Turns this file's forward-positive angles into the model's signs.
 *
 * @param {Record<string, {rotation: {x: number}, position: {y: number}, visible: boolean}>} P - model parts
 * @param {ReturnType<typeof poseOf>} pose
 * @param {string[]} gearNames - every gear part this gnome has (without the `g_` prefix)
 * @param {(name: string, rx: number, ry: number, rz: number) => void} set - sets a part's rotation
 * @param {number} [time] - seconds, for the breathing
 */
export function applyPose(P, pose, gearNames, set, time = 0) {
  const angles = nodeAngles(pose, time);
  for (const [name, [rx, ry, rz]] of Object.entries(angles)) if (!JOINT_PARTS.has(name) || P[name]) set(name, rx, ry, rz); // the elbows and knees only on a model that has them
  sinkTo(P, pose.drop);
  settleJoints(P); // a bent elbow or knee draws its two meshes, a straight limb one (people/joints.js)
  for (const n of gearNames) P[`g_${n}`].visible = pose.show.includes(n);
  for (const n of gearNames) P[`g_${n}`].rotation.x = pose.tilt[n] ?? 0;
  if (P.g_line) P.g_line.visible = P.g_string.visible = pose.show.includes("line") && !!pose.lineOut;
}
