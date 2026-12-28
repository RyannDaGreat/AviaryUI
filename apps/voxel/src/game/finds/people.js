/**
 * People of the world who work to a schedule: farmers who tend and harvest the crop plots, and lamplighters and caravans who walk the
 * roads between towns. Each has no state of its own: where it is, which way it faces and what it is doing are pure functions of
 * the world clock (motion.js). A farmer also works the field for real (fields/work.js): it harvests a ripe wheat, carrot or potato block, replants
 * it as a sprout that sim.js grows, and delivers the bundle to the nearest town's stock. Crops with no growth stages (cabbage, sunflower) are
 * only picked for show and grow back overnight, and nothing is delivered for them.
 */
import {cellLightAt, cellSky} from "../shaders/mob.js";
import * as THREE from "three";
import {cumulative, alongPolyline, roundTrip, scheduleAt, hash01, roadLampSpots} from "./motion.js";
import {figureAppearance} from "../people/index.js"; // who each figure is to the eye (people/): half feminine, half masculine, a trade's clothes
import {buildFigure, personFigure, disposeFigure, carryParts, wagonParts, horseParts, poseGnome, lampPostParts, poseLighter, lighterBeat, animateFlame, LAMP_WICK} from "./figures.js";
import {townHue} from "./hue.js";
import {groundTopY} from "../footing.js";
import {blocks} from "../blocks.js";
import {sproutKeyOf} from "../fields/rules.js";
import {WORK_START, WORK_END, EVENING_ROUND, MORNING_ROUND, sinceDaily} from "../alive/dayphase.js";
import {minLightScale} from "../brightness.js";
/** The least light on a person, as the share of full (Settings Minimum light scales it). */
const PEOPLE_MIN_LIGHT = 0.12;

/** How far from the player a person is drawn, in blocks. */
const FARMER_RADIUS = 90, WALKER_RADIUS = 110;
/** Farmer schedule: walking speed (blocks per second) and the least time of a walk, seconds to pick one crop and to put a bundle down. Crops picked before each trip to the stack. */
const FARMER_SPEED = 1.5, MIN_WALK = 1.2, PICK_TIME = 3.4, DROP_TIME = 2.2, PICKS_PER_TRIP = 3;
/** Farmers of a farm start their shift up to this many seconds late (from the farm's phase), so they do not all walk out at once. */
const FARMER_STAGGER = 40;
/** `lastStep` of a farmer that is indoors (between shifts), and the step a farmer walking home is on (no work, no crop). */
const INDOORS = -2, WALK_HOME = {dur: 1, walk: 1};
/** Road walkers: speed in blocks per second and rest at each end in seconds. */
const LAMPLIGHTER_SPEED = 1.9, CARAVAN_SPEED = 1.5, COURIER_SPEED = 2.3, WALKER_REST = 20;
/** Couriers walk their letters between towns by day only (time of day from, until). */
const COURIER_HOURS = [0.06, 0.44];
/** Sideways offset from the road centre line of each walker kind (blocks), so they do not walk through each other. */
const LAMPLIGHTER_LANE = -0.9, CARAVAN_LANE = 0.9, COURIER_LANE = 0.2;
/** The shortest route that gets walkers (blocks), and the shortest that also gets a caravan. */
const MIN_ROUTE = 50, MIN_CARAVAN_ROUTE = 110;
/** Seconds between ground-height lookups of a walker. */
const GROUND_PERIOD = 0.5;
/** A leg swing of a walker at full speed (radians). */
const LEG_SWING = 0.8;
/** Road lamps (lit by the lamplighter, plan B2): one every LAMP_SPACING blocks of road, LAMP_SIDE blocks off the centre line on his side. */
export const LAMP_SPACING = 16, LAMP_SIDE = -1.8;
/** A lit road lamp as a shader light: its radius (blocks, like a placed lantern), how far away lamps are offered, and its height. */
const LAMP_LIGHT = 10, LAMP_LIGHT_SEARCH = 48, LAMP_LIGHT_Y = 2.3;
/** Glass brightness of an unlit lamp (1 = lit). */
const LAMP_DARK = 0.25;
/** The lamplighter's stop at each lamp (seconds), and the lamps' place on the road: the first one half a spacing in. */
const LAMP_STOP = {first: LAMP_SPACING / 2, spacing: LAMP_SPACING, pause: 4.2};
/**
 * The pause at a lamp is never shorter than this (seconds; the pole must be raised, touch and lowered), and the evening round gets this share of
 * the night (it has to end before the dawn round begins, or the two rounds would run into each other).
 */
const LAMP_PAUSE_LEAST = 1.5, NIGHT_SHARE = 0.9;
/** A flame grows to full (or dies) in 1 / FLAME_RATE seconds. */
const FLAME_RATE = 4;
/** While he reaches up to a lamp the lamplighter steps this much farther toward it (share of his lane). */
const LIGHTER_STEP_IN = 0.37;
/** Gnome tunic colours for farmers and lamplighters. */

/** Worshippers (round a portal shrine or a pedestal): drawn within this many blocks of the player. */
const WORSHIPPER_RADIUS = 80;
/** Worshippers kneel when the player is closer than BOW_RANGE (blocks) and stand and look at the player when closer than WARY_RANGE. */
const BOW_RANGE = 28, WARY_RANGE = 5;
/** How fast a kneeler rises or kneels (share of the whole bow per second), and how fast a figure turns (share of the angle left per second, so it eases out). */
const BOW_RATE = 1.4, TURN_RATE = 6;
/** How deep a kneeler bends (the stoop of poseGnome), how far the body drops, and the gentle sway of the breath (stoop). */
/** Body sizes of the figures (blocks) for their blob shadows: a person, a caravan's wagon with its horse. */
const PERSON_SIZE = {width: 0.6, height: 1.25}, CARAVAN_SIZE = {width: 1.5, height: 1.6};
const BOW_STOOP = 0.85, BOW_DROP = 0.3, BOW_SWAY = 0.04;
/** A player who moves farther than this in one frame has gone through a portal: kneelers within STARTLE_RANGE of the landing spot step back STARTLE_STEP blocks and look at them for STARTLE_SECONDS. */
const TELEPORT_JUMP = 8, STARTLE_RANGE = 14, STARTLE_STEP = 1.6, STARTLE_SECONDS = 7;
/** Glad Keepers (a solved Light Garden): look at the player within this many blocks, bounce this fast (radians a second), this high (blocks), and raise an arm at least this much (0..1). */
const GLAD_LOOK_RANGE = 12, GLAD_BEAT = 4, GLAD_HOP = 0.18, GLAD_RAISE_BASE = 0.55;
/** Height of a worshipper's talking box when standing and when kneeling (blocks), and its half width. */
const FOLK_HEIGHT = 1.5, FOLK_KNEEL_HEIGHT = 1.05, FOLK_HALF = 0.4;

/**
 * Pure function. Where a ray first meets an axis box, or null.
 *
 * @param {number[]} origin @param {number[]} dir - the ray
 * @param {number} range - blocks
 * @param {number[]} lo @param {number[]} hi - box corners [x, y, z]
 * @returns {number|null} distance along the ray
 * @example rayBoxHit([0, 0.5, -5], [0, 0, 1], 10, [-1, 0, -1], [1, 1, 1]) // 4
 * @example rayBoxHit([0, 5, -5], [0, 0, 1], 10, [-1, 0, -1], [1, 1, 1]) // null
 */
export function rayBoxHit(origin, dir, range, lo, hi) {
  let tmin = 0, tmax = range;
  for (let a = 0; a < 3 && tmin <= tmax; a++) {
    if (Math.abs(dir[a]) < 1e-9) { if (origin[a] < lo[a] || origin[a] > hi[a]) return null; continue; }
    let t1 = (lo[a] - origin[a]) / dir[a], t2 = (hi[a] - origin[a]) / dir[a];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  return tmin <= tmax && tmax >= 0 ? tmin : null;
}

/**
 * Pure function. The shortest signed turn (radians) from one heading to another.
 *
 * @example turnBetween(0, Math.PI / 2) // 1.5707963267948966
 * @example turnBetween(3, -3) // 0.2831853071795862 (round the short way, past pi)
 */
export const turnBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Pure function. What a worshipper does, from the player's distance and the seconds since a startle.
 *
 * @param {number} d - flat distance from the player to the doorway they face (blocks)
 * @param {number} sinceStartle - seconds since the player came through a portal near them (Infinity: never)
 * @returns {{bow: number, wary: boolean, back: number}} bow: 1 kneeling, 0 standing; wary: looks at the player; back: how far they step back (0..1)
 *
 * @example worshipperMood(20, Infinity) // {bow: 1, wary: false, back: 0}
 * @example worshipperMood(3, Infinity) // {bow: 0, wary: true, back: 0}
 * @example worshipperMood(40, Infinity) // {bow: 0, wary: false, back: 0}
 * @example worshipperMood(20, 2) // {bow: 0, wary: true, back: 1}
 */
export function worshipperMood(d, sinceStartle) {
  if (sinceStartle < STARTLE_SECONDS) return {bow: 0, wary: true, back: Math.min(1, sinceStartle / 0.5, (STARTLE_SECONDS - sinceStartle) / 0.5)};
  if (d < WARY_RANGE) return {bow: 0, wary: true, back: 0};
  return {bow: d < BOW_RANGE ? 1 : 0, wary: false, back: 0};
}

/**
 * Pure function. The steps of a farmer's round: walk to a crop, pick it (stoop), and every few crops carry the bundle to the stack,
 * put it down, and walk on. The first step is the start spot.
 *
 * @param {{home: number[], stack: number[], crops: number[][]}} spec - home [x, z], haystack [x, z], crops [[x, y, z, blockId], ...]
 * @returns {Array<{at: number[], dur: number, walk?: number, work?: string, crop?: number[]}>}
 *
 * @example farmerSteps({home: [0, 0], stack: [9, 0], crops: [[3, 5, 0, 7]]}).map(s => s.work ?? "walk") // ["walk", "pick", "drop"]
 */
export function farmerSteps({home, stack, crops}) {
  const walkTo = (from, to) => Math.max(MIN_WALK, Math.hypot(to[0] - from[0], to[1] - from[1]) / FARMER_SPEED);
  const steps = [{at: home, dur: MIN_WALK, walk: MIN_WALK}];
  const go = (at, work, extra = {}) => {
    const walk = walkTo(steps[steps.length - 1].at, at);
    steps.push({at, dur: walk + (work === "pick" ? PICK_TIME : DROP_TIME), walk, work, ...extra});
  };
  crops.forEach((c, i) => {
    go([c[0] + 0.5, c[2] + 0.5], "pick", {crop: c});
    if ((i + 1) % PICKS_PER_TRIP === 0 || i === crops.length - 1) go(stack, "drop");
  });
  // the first step's walk is the way back from the last stop to the start spot
  const back = walkTo(steps[steps.length - 1].at, home);
  steps[0] = {at: home, dur: back, walk: back};
  return steps;
}

/**
 * Pure function. Whether a farmer has a bundle in the arms in a step: picks since the last drop count, the pick in progress counts once it is
 * half done, and the bundle is put down half way through the drop.
 *
 * @param {Array<object>} steps - from farmerSteps
 * @param {number} i - step index
 * @param {boolean} halfDone - whether the step's work is more than half done
 * @returns {boolean}
 *
 * @example farmerCarries([{at: [0, 0]}, {at: [1, 1], crop: [1, 1, 1, 1], work: "pick"}], 1, true) // true
 * @example farmerCarries([{at: [0, 0]}, {at: [1, 1], crop: [1, 1, 1, 1], work: "pick"}], 1, false) // false
 */
export function farmerCarries(steps, i, halfDone) {
  let n = 0;
  for (let k = i - 1; k >= 1 && steps[k].work !== "drop"; k--) if (steps[k].crop) n++;
  if (steps[i].work === "pick" && halfDone) n++;
  if (steps[i].work === "drop" && halfDone) return false;
  return n > 0;
}

/**
 * Pure function. Where a farmer is at a time of day. During the shift (alive/dayphase.js WORK_START to WORK_END) it follows its round,
 * starting at home at the shift's start; when the shift ends it walks home from wherever it was; then it is indoors (null) until the next
 * shift. Returns what scheduleAt returns, with step -1 while walking home.
 *
 * @param {Array<object>} steps - from farmerSteps (steps[0].at is home)
 * @param {number} t - time of day 0..1
 * @param {number} daySeconds - seconds of one day
 * @returns {{x: number, z: number, step: number, working: string|null, progress: number, moving: boolean, yaw: number}|null}
 *
 * @example const steps = farmerSteps({home: [0, 0], stack: [9, 0], crops: [[3, 5, 0, 7]]});
 * @example farmerAt(steps, 0.75, 720) // null (night: indoors)
 * @example farmerAt(steps, WORK_START, 720).x // 0 (the shift starts at home)
 * @example farmerAt(steps, 0.2, 720).step >= 0 // true (in the field)
 * @example farmerAt(steps, WORK_END + 0.001, 720).step // -1 (walking home)
 */
export function farmerAt(steps, t, daySeconds) {
  const shift = (WORK_END - WORK_START) * daySeconds, s = sinceDaily(t, WORK_START, shift, daySeconds);
  if (s !== null) return scheduleAt(steps, steps[0].dur + s);
  const home = steps[0].at, end = scheduleAt(steps, steps[0].dur + shift), dx = home[0] - end.x, dz = home[1] - end.z;
  const walk = Math.hypot(dx, dz) / FARMER_SPEED, after = sinceDaily(t, WORK_END, daySeconds, daySeconds);
  if (after >= walk) return null;
  const k = after / walk;
  return {x: end.x + dx * k, z: end.z + dz * k, step: -1, working: null, progress: k, moving: true, yaw: Math.atan2(-dx, -dz)};
}

/**
 * Pure function. The pause (seconds) at each of `n` lamps that lets a round of walking `len` blocks and resting `rest` seconds end within `budget`
 * seconds: `pause` when it fits, less on a very long road, never below `least`.
 *
 * @example fitPause(100, 2, 10, 6, 4, 300, 1.5) // 4 (50 s walking, 10 resting, 24 pausing: fits)
 * @example fitPause(500, 2, 10, 31, 4, 300, 1.5) // 1.5 (250 s walking leaves only 40 s: the floor)
 * @example fitPause(300, 2, 10, 19, 4, 200, 1.5) // 2.1052631578947367 (40 s left for 19 stops, squeezed)
 */
export function fitPause(len, speed, rest, n, pause, budget, least) { return n ? Math.max(least, Math.min(pause, (budget - len / speed - rest) / n)) : pause; }

/**
 * Pure function. The signed turn (radians, -pi..pi) from one heading to another: the short way round.
 *
 * @example angleDelta(0, Math.PI / 2) // 1.5707963267948966
 * @example angleDelta(3, -3) // 0.2831853071795862 (past pi the short way is the other way round)
 */
export function angleDelta(from, to) { return Math.atan2(Math.sin(to - from), Math.cos(to - from)); }

/**
 * Pure function. How many road lamps there are on a road: one at `first`, then one every `spacing`, all before the end.
 *
 * @param {number} len - road length (blocks)
 * @param {{first: number, spacing: number}} stops
 * @returns {number}
 * @example lampCount(100, {first: 8, spacing: 16}) // 6 (at 8, 24, 40, 56, 72, 88)
 */
export function lampCount(len, stops) { return Math.max(0, Math.ceil((len - stops.first) / stops.spacing)); }

/**
 * Pure function. Where a walker is on a walk of `len` blocks that stops `pause` seconds at each distance in `ds`, `e` seconds after setting out.
 *
 * @param {number[]} ds - distances walked at which it stops, ascending
 * @param {number} len @param {number} speed - blocks per second @param {number} pause - seconds @param {number} e - seconds since the start
 * @param {number} contact - share of a stop at which the work is done (the lamp lights)
 * @returns {{d: number, stop: number, phase: number, touched: number, resting: boolean}} d: distance walked; stop: index in ds it is stopped at, or -1; phase: 0..1 through that stop; touched: stops whose work is done; resting: at the end
 *
 * @example stopWalk([10, 20], 30, 1, 5, 10.2).stop // 0 (just arrived at the first stop)
 * @example stopWalk([10, 20], 30, 1, 5, 12.5).phase // 0.5
 * @example stopWalk([10, 20], 30, 1, 5, 12.5).touched // 1 (past the contact at half the stop)
 * @example stopWalk([10, 20], 30, 1, 5, 20).d // 15 (5 s of pause so far, 15 walked)
 * @example stopWalk([10, 20], 30, 1, 5, 99).resting // true
 */
export function stopWalk(ds, len, speed, pause, e, contact = 0.5) {
  for (let k = 0; k < ds.length; k++) {
    const arrive = ds[k] / speed + k * pause;
    if (e < arrive) return {d: (e - k * pause) * speed, stop: -1, phase: 0, touched: k, resting: false};
    if (e < arrive + pause) { const phase = (e - arrive) / pause; return {d: ds[k], stop: k, phase, touched: k + (phase >= contact ? 1 : 0), resting: false}; }
  }
  const d = (e - ds.length * pause) * speed;
  return {d: Math.min(len, d), stop: -1, phase: 0, touched: ds.length, resting: d >= len};
}

/**
 * Pure function. Where a lamplighter is on its road at a time of day: from EVENING_ROUND it walks the road out from its first end
 * (lighting the lamps on the way) and stands `rest` seconds at the far end before going in for the night; from MORNING_ROUND it walks back
 * (putting them out) and rests at the first end; null otherwise (indoors). With `stops` it halts `stops.pause` seconds at every lamp.
 *
 * @param {number} len - road length in blocks
 * @param {number} t - time of day 0..1
 * @param {number} daySeconds
 * @param {number} speed - blocks per second
 * @param {number} rest - seconds standing at the end of a round
 * @param {{first: number, spacing: number, pause: number}|null} [stops] - the lamps and the pause at each (none: walks straight through)
 * @returns {{s: number, dir: 1|-1, resting: boolean, stop: number, phase: number, touched: number}|null} stop: index of the lamp (from the first end) he is at, or -1; phase: 0..1 through that stop; touched: lamps he has done this round
 *
 * @example lampRound(100, 0.25, 720, 2, 10) // null (day: indoors)
 * @example Math.round(lampRound(100, EVENING_ROUND + 10 / 720, 720, 2, 10).s) // 20 (10 s into the evening round)
 * @example Math.round(lampRound(100, MORNING_ROUND + 10 / 720, 720, 2, 10).s) // 80 (walking back at dawn)
 * @example lampRound(100, EVENING_ROUND + 4 / 720, 720, 2, 10, {first: 8, spacing: 16, pause: 4}).stop // 0 (4 s in: at the first lamp, 8 blocks along)
 */
export function lampRound(len, t, daySeconds, speed, rest, stops = null) {
  const n = stops ? lampCount(len, stops) : 0, walk = len / speed + n * (stops?.pause ?? 0);
  const leg = (e, dir) => {
    if (!stops) return e < len / speed ? {s: dir > 0 ? e * speed : len - e * speed, dir, resting: false, stop: -1, phase: 0, touched: 0} : {s: dir > 0 ? len : 0, dir, resting: true, stop: -1, phase: 0, touched: 0};
    const ds = Array.from({length: n}, (_, k) => dir > 0 ? stops.first + k * stops.spacing : len - (stops.first + (n - 1 - k) * stops.spacing));
    const w = stopWalk(ds, len, speed, stops.pause, e);
    return {s: dir > 0 ? w.d : len - w.d, dir, resting: w.resting, stop: w.stop < 0 ? -1 : dir > 0 ? w.stop : n - 1 - w.stop, phase: w.phase, touched: w.touched};
  };
  const evening = sinceDaily(t, EVENING_ROUND, walk + rest, daySeconds);
  if (evening !== null) return leg(evening, 1);
  const morning = sinceDaily(t, MORNING_ROUND, walk + rest, daySeconds);
  if (morning !== null) return leg(morning, -1);
  return null;
}

/**
 * Pure function. How far along a lamplighter's road the lamps are lit (blocks; a lamp at distance s from the first end is lit when
 * s <= the result, none when -1): he lights them one by one on his evening round, they burn all night, and he puts them out one by one
 * walking back at dawn. A pure function of the clock, like his walk (lampRound), so every client agrees and nothing is saved.
 *
 * @param {number} len - road length (blocks)
 * @param {number} t - time of day 0..1
 * @param {number} daySeconds @param {number} speed - blocks per second @param {number} rest - seconds at each end
 * @returns {number}
 * @example litUpTo(100, 0.25, 720, 2, 10) // -1 (day: all out)
 * @example Math.round(litUpTo(100, EVENING_ROUND + 10 / 720, 720, 2, 10)) // 20 (10 s into the evening round: the first 20 blocks)
 * @example litUpTo(100, 0.75, 720, 2, 10) // 100 (night: all lit)
 * @example Math.round(litUpTo(100, MORNING_ROUND + 10 / 720, 720, 2, 10)) // 80 (dawn: walking back, the far ones are out)
 */
export function litUpTo(len, t, daySeconds, speed, rest) {
  const at = lampRound(len, t, daySeconds, speed, rest);
  if (at) return at.dir > 0 ? at.s : at.resting ? -1 : at.s;
  return sinceDaily(t, EVENING_ROUND, (MORNING_ROUND - EVENING_ROUND) * daySeconds, daySeconds) !== null ? len : -1;
}

/**
 * Pure function. How many road lamps (counting from the first end) burn at a time of day, for a lamplighter who stops at each lamp: a
 * lamp lights at the moment his pole touches it (evening) or goes out then (dawn). Like lampRound, a function of the clock alone.
 *
 * @param {number} len @param {number} t @param {number} daySeconds @param {number} speed @param {number} rest - as in lampRound
 * @param {{first: number, spacing: number, pause: number}} stops
 * @returns {number} lamps 0 .. result - 1 are lit
 *
 * @example lampsLit(100, 0.25, 720, 2, 10, {first: 8, spacing: 16, pause: 4}) // 0 (day)
 * @example lampsLit(100, 0.75, 720, 2, 10, {first: 8, spacing: 16, pause: 4}) // 6 (night: all six)
 * @example lampsLit(100, EVENING_ROUND + 3 / 720, 720, 2, 10, {first: 8, spacing: 16, pause: 4}) // 0 (still walking to the first)
 * @example lampsLit(100, EVENING_ROUND + 7 / 720, 720, 2, 10, {first: 8, spacing: 16, pause: 4}) // 1 (the first is touched 6 s in)
 */
export function lampsLit(len, t, daySeconds, speed, rest, stops) {
  const n = lampCount(len, stops), at = lampRound(len, t, daySeconds, speed, rest, stops);
  if (at) return at.dir > 0 ? at.touched : n - at.touched;
  return sinceDaily(t, EVENING_ROUND, (MORNING_ROUND - EVENING_ROUND) * daySeconds, daySeconds) !== null ? n : 0;
}

export class People {
  /**
   * @param {THREE.Scene} scene
   * @param {object} world - World (getLight, topY, getBlock, setBlock)
   */
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.farmers = new Map();
    /** The farm work of the villagers' hands (fields/work.js), set by finds/index.js: null in a world without it, and farmers then only act. */
    this.farm = null;
    this.worshippers = new Map();
    /** Keys of the Light Gardens whose Keepers are glad (beacon/runtime.js): they stand, wave an arm and bob instead of kneeling. */
    this.joy = new Set();
    this.lastPlayer = null;
    this.routes = new Map();
    this.walkers = [];
    this.byColumn = new Map();
    this.skyScale = 1;
  }

  /** Command. A farmer record from a generated column. spec: {x, y, z (ground), home, stack, crops, tunic}. */
  addFarmer(spec, colKey) {
    const key = `farmer:${Math.round(spec.x)},${Math.round(spec.z)}`;
    if (this.farmers.has(key)) return;
    const steps = farmerSteps(spec);
    this.farmers.set(key, {spec, steps, col: colKey, live: null, lastStep: -1, bundle: {}, adopted: false, cycle: steps.reduce((s, st) => s + st.dur, 0), lightT: 0});
    if (!this.byColumn.has(colKey)) this.byColumn.set(colKey, []);
    this.byColumn.get(colKey).push(key);
  }

  /**
   * Command. A worshipper record from a generated column (a portal shrine's ring, a pedestal's ring). spec: {x, y, z (feet), focus: [x, z] the
   * doorway they face, tunic, hat, phase}.
   */
  addWorshipper(spec, colKey) {
    const key = `worshipper:${Math.round(spec.x * 2)},${Math.round(spec.z * 2)}`;
    if (this.worshippers.has(key)) return;
    this.worshippers.set(key, {spec, col: colKey, live: null, bow: 0, back: 0, heading: null, startled: -Infinity, lightT: 0, pos: null});
    if (!this.byColumn.has(colKey)) this.byColumn.set(colKey, []);
    this.byColumn.get(colKey).push(key);
  }

  /**
   * Command. Registers a road: {id, pts: [[x, z], ...], from, to (town keys)}. Routes stay known for the session, so walkers can be met
   * on a road far from either town once you have been near one end.
   */
  addRoute(spec) {
    if (this.routes.has(spec.id)) return;
    const cum = cumulative(spec.pts), len = cum[cum.length - 1];
    this.routes.set(spec.id, spec);
    if (len < MIN_ROUTE) return;
    const seed = hash01(len * 13 + spec.pts[0][0] * 7 + spec.pts[0][1]);
    const lamps = []; // the arm of a lamp reaches over the road
    for (const {s, x, z, yaw} of roadLampSpots(spec.pts, LAMP_SPACING, LAMP_SIDE)) lamps.push({s, x, z, yaw, wx: x + LAMP_WICK[0] * Math.cos(yaw), wz: z - LAMP_WICK[0] * Math.sin(yaw), y: null, live: null, lit: false, flame: 0, glow: 0, seed: lamps.length});
    this.walkers.push({id: `${spec.id}:lamp`, kind: "lamplighter", route: spec, cum, len, phase: seed * 500, speed: LAMPLIGHTER_SPEED, lane: LAMPLIGHTER_LANE, live: null, y: null, yT: 0, lightT: 0, pos: null, lamps});
    this.walkers.push({id: `${spec.id}:post`, kind: "courier", route: spec, cum, len, phase: seed * 700 + 31, speed: COURIER_SPEED, lane: COURIER_LANE, live: null, y: null, yT: 0, lightT: 0, pos: null});
    if (len >= MIN_CARAVAN_ROUTE) this.walkers.push({id: `${spec.id}:van`, kind: "caravan", route: spec, cum, len, phase: seed * 900 + 77, speed: CARAVAN_SPEED, lane: CARAVAN_LANE, live: null, y: null, yT: 0, lightT: 0, pos: null});
  }

  /** Command. Drops the farmers of an unloaded column. */
  removeColumn(colKey) {
    for (const key of this.byColumn.get(colKey) ?? []) { this.release(this.farmers.get(key) ?? this.worshippers.get(key)); this.farmers.delete(key); this.worshippers.delete(key); }
    this.byColumn.delete(colKey);
  }

  /** Command. Frees the figure of a farmer or walker. */
  release(p) {
    if (!p?.live) return;
    this.unblob?.(p);
    this.group.remove(p.live.group);
    disposeFigure(p.live);
    p.live = null;
  }

  /** Command. Removes everything (leaving a world). */
  clear() {
    for (const f of [...this.farmers.values(), ...this.worshippers.values()]) this.release(f);
    this.worshippers.clear(); this.joy.clear(); this.lastPlayer = null;
    for (const w of this.walkers) { this.release(w); for (const l of w.lamps ?? []) this.release(l); }
    this.farmers.clear(); this.routes.clear(); this.walkers = []; this.byColumn.clear();
  }

  /** Command. How bright daylight is now (0 night .. 1 noon). */
  setSkyScale(v) { this.skyScale = v; }

  /** Command. Puts the blob shadow of a figure standing at (x, y, z) through the game's hook (shaders/blob.js; none without one, as in tests). */
  shadowOf(owner, x, y, z, size) { this.blob?.(owner, {x, y, z, onGround: true}, size, cellSky(owner.live.lit)); }

  /** Command. Lights a figure the way this manager lights its own (the cell light of the point, eased by the renderer): for figures built outside its loops, such as a test scene. */
  lightFigure(fig, x, y, z) { cellLightAt(fig.lit, this.world, x, y, z); }

  /** Query. Light scalar at a point, like creatures. */
  lightAt(x, y, z) {
    const l = this.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    return Math.min(1, Math.max(PEOPLE_MIN_LIGHT * minLightScale(), Math.max(l.sky * this.skyScale, l.block) / 15));
  }

  /**
   * Command. Updates every farmer and walker near the player from the clock.
   * @param {number} dt @param {number} clock - world seconds @param {{x: number, z: number}} player @param {number} nightness - 0 day .. 1 night
   * @param {number} daySeconds - seconds of one day: farmers and lamplighters keep hours (alive/dayphase.js)
   * @param {boolean} [wet] - weather bad enough to seek cover (weather/index.js `wet`): farmers go in
   */
  update(dt, clock, player, nightness, daySeconds, wet = false) {
    const tod = (clock / daySeconds) % 1;
    for (const f of this.farmers.values()) this.updateFarmer(f, dt, clock, player, tod, daySeconds, wet);
    this.startleAfterJump(player, clock);
    for (const w of this.worshippers.values()) this.updateWorshipper(w, dt, clock, player);
    for (const w of this.walkers) { this.updateWalker(w, dt, clock, player, nightness, tod, daySeconds); if (w.lamps) this.updateLamps(w, dt, clock, player, tod, daySeconds); }
  }

  /** Command. A player who jumped (a portal) startles the worshippers round the landing spot: they step back and look at them for a while. */
  startleAfterJump(player, clock) {
    const last = this.lastPlayer;
    this.lastPlayer = {x: player.x, z: player.z};
    if (!last || Math.hypot(player.x - last.x, player.z - last.z) < TELEPORT_JUMP) return;
    for (const w of this.worshippers.values()) if (Math.hypot(w.spec.x - player.x, w.spec.z - player.z) < STARTLE_RANGE) w.startled = clock;
  }

  /**
   * Command. One worshipper: kneels to the doorway while the player is within BOW_RANGE, stands and looks at the player when they come close or have
   * just come through a portal (stepping back a little), and goes back to kneeling when they leave. Eased, so nothing snaps.
   */
  updateWorshipper(w, dt, clock, player) {
    const {spec} = w, d = Math.hypot(spec.x - player.x, spec.z - player.z);
    if (!w.live) {
      if (d > WORSHIPPER_RADIUS) return;
      w.live = personFigure(figureAppearance("monk", `${spec.x},${spec.z}`), {tool: false});
      this.group.add(w.live.group);
    } else if (d > WORSHIPPER_RADIUS * 1.15) { this.release(w); w.heading = null; return; }
    const [fx, fz] = spec.focus, doorDist = Math.hypot(fx - player.x, fz - player.z);
    const glad = this.joy.has(spec.site), mood = glad ? {bow: 0, wary: d < GLAD_LOOK_RANGE, back: 0} : worshipperMood(doorDist, clock - w.startled), ease = Math.min(1, dt * BOW_RATE);
    w.bow += Math.sign(mood.bow - w.bow) * Math.min(Math.abs(mood.bow - w.bow), ease);
    w.back += (mood.back - w.back) * Math.min(1, dt * TURN_RATE);
    const outx = spec.x - fx, outz = spec.z - fz, out = Math.hypot(outx, outz) || 1;
    const x = spec.x + outx / out * STARTLE_STEP * w.back, z = spec.z + outz / out * STARTLE_STEP * w.back;
    const toward = mood.wary ? [player.x - x, player.z - z] : [fx - x, fz - z], want = Math.atan2(-toward[0], -toward[1]);
    w.heading = w.heading === null ? want : w.heading + turnBetween(w.heading, want) * Math.min(1, dt * TURN_RATE);
    w.pos = {x, z};
    const g = w.live.group;
    const cheer = glad ? Math.abs(Math.sin(clock * GLAD_BEAT + (spec.phase ?? 0))) : 0;
    g.position.set(x, spec.y - BOW_DROP * w.bow + cheer * GLAD_HOP, z);
    g.rotation.y = w.heading;
    poseGnome(w.live.parts, {stoop: w.bow * BOW_STOOP + Math.sin(clock * 1.3 + (spec.phase ?? 0) * 2) * BOW_SWAY * w.bow, raise: glad ? GLAD_RAISE_BASE + (1 - GLAD_RAISE_BASE) * cheer : 0});
    w.lightT -= dt;
    if (w.lightT <= 0) { w.lightT = 0.4; cellLightAt(w.live.lit, this.world, x, spec.y + 1, z); }
    this.shadowOf(w, x, spec.y, z, PERSON_SIZE);
    w.live.bright.color.setScalar(1);
  }

  /**
   * Query. The nearest worshipper whose box a ray hits within range: {worshipper: {spec, pos, y}, t}, or null. Only drawn ones can be hit; a kneeler's box is lower.
   */
  worshipperHit(origin, dir, range) {
    let best = null;
    for (const w of this.worshippers.values()) {
      if (!w.live || !w.pos) continue;
      const hh = FOLK_HEIGHT + (FOLK_KNEEL_HEIGHT - FOLK_HEIGHT) * w.bow, y = w.spec.y;
      const t = rayBoxHit(origin, dir, range, [w.pos.x - FOLK_HALF, y, w.pos.z - FOLK_HALF], [w.pos.x + FOLK_HALF, y + hh, w.pos.z + FOLK_HALF]);
      if (t !== null && (!best || t < best.t)) best = {worshipper: w, t};
    }
    return best;
  }


  /** Query (caches on the walker). The stops a lamplighter makes: LAMP_STOP, with the pause squeezed on a road too long for the night. */
  stopsOf(w, daySeconds) {
    return w.stops ??= {...LAMP_STOP, pause: fitPause(w.len, w.speed, WALKER_REST, lampCount(w.len, LAMP_STOP), LAMP_STOP.pause, NIGHT_SHARE * (MORNING_ROUND - EVENING_ROUND) * daySeconds, LAMP_PAUSE_LEAST)};
  }

  /** Command. The road lamps of a lamplighter's road near the player: drawn; lit or dark by lampsLit; a flame that grows when his pole touches the wick and flickers while it burns. */
  updateLamps(w, dt, clock, player, tod, daySeconds) {
    const count = lampsLit(w.len, tod, daySeconds, w.speed, WALKER_REST, this.stopsOf(w, daySeconds));
    w.lamps.forEach((l, i) => {
      const was = l.lit;
      l.lit = i < count;
      const d = Math.hypot(l.x - player.x, l.z - player.z);
      if (!l.live) {
        if (d > WALKER_RADIUS) return;
        const top = groundTopY(this.world, Math.floor(l.x), Math.floor(l.z)); // under the trees: a lamp never stands on a crown
        if (top < 0) return; // its column is not loaded yet
        l.y = top + 1; l.live = buildFigure(lampPostParts());
        l.live.group.position.set(l.x, l.y, l.z); l.live.group.rotation.y = l.yaw;
        l.flame = l.lit ? 1 : 0;
        this.group.add(l.live.group);
      } else if (d > WALKER_RADIUS * 1.15) { this.release(l); return; }
      else if (was !== l.lit) this.fx?.(l.lit ? "ignite" : "snuff", l.wx, l.y + LAMP_WICK[1], l.wz);
      const target = l.lit ? 1 : 0, P = l.live.parts;
      l.flame += Math.sign(target - l.flame) * Math.min(Math.abs(target - l.flame), dt * FLAME_RATE);
      l.glow = LAMP_LIGHT * l.flame * (0.88 + 0.12 * animateFlame(P.flame, P.flameTip, clock, l.seed, l.flame));
      P.lantern.visible = l.flame < 0.02;
      l.live.bright.color.setScalar(l.flame > 0.02 ? 1 : LAMP_DARK);
      cellLightAt(l.live.lit, this.world, l.x, l.y + 1, l.z);
    });
  }

  /** Query. Lit road lamps near a point as shader lights [x, y, z, radius], nearest first (the caller trims to its limit). The radius flickers with the flame. */
  lights(eye) {
    const out = [];
    for (const w of this.walkers) for (const l of w.lamps ?? []) {
      if (l.flame < 0.02 || !l.live) continue;
      const d = Math.hypot(l.x - eye[0], l.z - eye[2]);
      if (d < LAMP_LIGHT_SEARCH) out.push({d, l: [l.wx, l.y + LAMP_LIGHT_Y, l.wz, l.glow]});
    }
    return out.sort((a, b) => a.d - b.d).map(o => o.l);
  }

  /** Command. One farmer: position and pose from its day (farmerAt), crop blocks picked at step changes and all regrown when a shift starts. */
  updateFarmer(f, dt, clock, player, tod, daySeconds, wet) {
    const {spec} = f, d = Math.hypot(spec.x - player.x, spec.z - player.z);
    if (wet) { this.goIn(f, dt); return; }
    f.goingIn = false;
    if (!f.live && d > FARMER_RADIUS) return;
    const s = farmerAt(f.steps, (tod + 1 - ((spec.phase ?? 0) % FARMER_STAGGER) / daySeconds) % 1, daySeconds); // a farm's own phase: its farmers start a little later
    if (!s) { this.release(f); f.lastStep = INDOORS; return; }
    if (!f.adopted && d <= FARMER_RADIUS) { f.adopted = true; this.farm?.adopt(spec.crops); } // the field's crops start growing the first time a farmer is near enough to work it
    if (!f.live) {
      if (d > FARMER_RADIUS) return;
      const fig = personFigure(figureAppearance("farmer", `${spec.x},${spec.z},${spec.phase ?? 0}`), {tool: false, extra: carryParts()});
      f.live = fig; this.group.add(fig.group);
    } else if (d > FARMER_RADIUS * 1.15) { this.release(f); f.lastStep = -1; return; }
    const g = f.live.group;
    if (f.lastStep !== s.step) {
      const prev = f.steps[f.lastStep];
      if (prev?.crop) this.pick(f, prev.crop);
      if (prev?.work === "drop") this.putDown(f);
      if (f.lastStep === INDOORS && s.step >= 0) for (const st of f.steps) if (st.crop && !this.staged(st.crop)) this.setCrop(st.crop, st.crop[3]); // a crop with no stages grew back overnight
      f.lastStep = s.step;
    }
    const st = f.steps[s.step] ?? WALK_HOME, local = s.progress * st.dur - (st.walk ?? 0), u = st.work && !s.moving ? Math.min(1, local / (st.work === "pick" ? PICK_TIME : DROP_TIME)) : 0;
    const stoop = st.work === "pick" ? Math.sin(u * Math.PI) : 0;
    poseGnome(f.live.parts, {swing: s.moving ? Math.sin(clock * FARMER_SPEED * 2.2) * LEG_SWING * 0.6 : 0, stoop, carry: s.step >= 0 && farmerCarries(f.steps, s.step, u > 0.5) ? "sheaf" : null});
    const y = spec.y;
    g.position.set(s.x, y, s.z);
    g.rotation.y = s.moving ? s.yaw : g.rotation.y;
    cellLightAt(f.live.lit, this.world, s.x, y + 1, s.z); f.live.bright.color.setScalar(1);
    this.shadowOf(f, s.x, y, s.z, PERSON_SIZE);
  }

  /** Command. Rain: a farmer out in the field walks home and goes in (the figure goes at the door); one indoors stays in. */
  goIn(f, dt) {
    if (!f.live) { f.lastStep = INDOORS; return; }
    const g = f.live.group, [hx, hz] = f.spec.home, dx = hx - g.position.x, dz = hz - g.position.z, d = Math.hypot(dx, dz), step = FARMER_SPEED * dt;
    f.goingIn = true;
    if (d <= step) { this.release(f); f.lastStep = INDOORS; return; }
    g.position.x += dx / d * step; g.position.z += dz / d * step; g.rotation.y = Math.atan2(-dx, -dz);
    poseGnome(f.live.parts, {swing: Math.sin(g.position.x * 3 + g.position.z * 3) * LEG_SWING * 0.6, carry: null});
  }

  /** Query. Whether a crop cell is a crop with growth stages (a farmer really harvests and replants it). @param {number[]} crop - [x, y, z, block id] */
  staged(crop) { return sproutKeyOf(blocks[crop[3]]?.key) !== null; }

  /** Command. A farmer finishes picking a cell: a ripe staged crop is harvested into the bundle and replanted, an unripe one is left, a crop with no stages is picked for show. */
  pick(f, crop) {
    if (!this.staged(crop)) { this.setCrop(crop, 0); return; }
    const got = this.farm?.harvest(crop);
    if (got) f.bundle[got.item] = (f.bundle[got.item] ?? 0) + got.n;
  }

  /** Command. A farmer finishes putting a bundle down at the stack: it goes to the nearest town's stock (fields/work.js). */
  putDown(f) {
    if (Object.keys(f.bundle).length) this.farm?.deliver(f.spec, f.bundle);
    f.bundle = {};
  }

  /** Command. Sets or clears a crop block (not saved); only where the block is the crop or air. */
  setCrop([x, y, z, id], to) {
    const here = this.world.getBlock(x, y, z);
    if (here === -1) return;
    if (to === 0 && here === id) this.world.setBlock(x, y, z, 0, false);
    else if (to !== 0 && here === 0) this.world.setBlock(x, y, z, to, false);
  }

  /** Command. One road walker: its place on the route from the clock, ground height under it, and a walking pose. */
  updateWalker(w, dt, clock, player, nightness, tod, daySeconds) {
    const t = w.kind === "lamplighter" ? lampRound(w.len, tod, daySeconds, w.speed, WALKER_REST, this.stopsOf(w, daySeconds)) : w.kind === "courier" && !(tod >= COURIER_HOURS[0] && tod < COURIER_HOURS[1]) ? null : roundTrip(w.len, clock + w.phase, w.speed, WALKER_REST); // lamplighters walk at dusk and dawn, couriers by day
    if (!t) { this.release(w); w.pos = null; return; }
    const p = alongPolyline(w.route.pts, w.cum, t.s);
    const stopped = t.stop >= 0, beat = stopped ? lighterBeat(t.phase) : null, lane = stopped ? w.lane * (1 + LIGHTER_STEP_IN * beat.reach) : w.lane; // at a lamp he steps in toward it as he reaches
    const dirx = p.dx * t.dir, dirz = p.dz * t.dir, x = p.x - dirz * lane * t.dir, z = p.z + dirx * lane * t.dir;
    w.pos = {x, z, dirx, dirz, moving: !t.resting && !stopped};
    const d = Math.hypot(x - player.x, z - player.z);
    if (!w.live) {
      if (d > WALKER_RADIUS) return;
      w.live = this.buildWalker(w);
      this.group.add(w.live.group);
    } else if (d > WALKER_RADIUS * 1.15) { this.release(w); return; }
    w.yT -= dt;
    if (w.yT <= 0 || w.y === null) {
      w.yT = GROUND_PERIOD;
      const top = groundTopY(this.world, Math.floor(x), Math.floor(z));
      w.y = top >= 0 ? top + 1 : w.y;
    }
    w.live.group.visible = w.y !== null;
    if (w.y === null) return;
    const g = w.live.group;
    g.position.set(x, w.y, z);
    if (!t.resting) {
      const walkYaw = Math.atan2(-dirx, -dirz), lamp = stopped ? w.lamps[t.stop] : null;
      g.rotation.y = lamp ? walkYaw + angleDelta(walkYaw, Math.atan2(x - lamp.wx, z - lamp.wz)) * beat.face : walkYaw; // at a lamp he turns to face it
    }
    const phaseWalk = clock * w.speed * 2.2, swing = t.resting ? 0 : Math.sin(phaseWalk) * LEG_SWING * 0.6;
    if (w.kind === "lamplighter") {
      if (stopped) poseLighter(w.live.parts, t.phase); else poseGnome(w.live.parts, {swing, carry: "lamp"});
      animateFlame(w.live.parts.poleFlame, null, clock, 1.5, t.dir > 0 ? 1 : 0); // the wick on his pole burns on the evening round only
    }
    else if (w.kind === "courier") poseGnome(w.live.parts, {swing, carry: t.resting ? null : "letter"});
    else this.poseCaravan(w, swing, clock);
    w.lightT -= dt;
    if (w.lightT <= 0) { w.lightT = 0.4; cellLightAt(w.live.lit, this.world, x, w.y + 1, z); }
    this.shadowOf(w, x, w.y, z, w.kind === "caravan" ? CARAVAN_SIZE : PERSON_SIZE);
    w.live.bright.color.setScalar(1);
    w.live.bright.color.setScalar(w.kind === "lamplighter" ? 0.7 + 0.3 * nightness : 1);
  }

  /** Command. Builds the figure of a walker (lamplighter: gnome with a lamp pole; caravan: horse, wagon and a driver gnome). */
  buildWalker(w) {
    if (w.kind === "lamplighter") return personFigure(figureAppearance("lamplighter", w.id), {tool: false, extra: carryParts()});
    if (w.kind === "courier") return personFigure(figureAppearance("courier", w.id), {tool: false, extra: carryParts()});
    const hue = townHue(w.route.from);
    const wagon = wagonParts({cloth: hue}), horse = horseParts("chestnut").map(p => p.parent === "root" ? {...p, pivot: [p.pivot[0], p.pivot[1], p.pivot[2] - 3.2]} : p);
    const driver = p => p.parent === "root" ? {...p, name: `d_${p.name}`, pivot: [p.pivot[0] + 0.55, p.pivot[1], p.pivot[2] - 1.5]} : {...p, name: `d_${p.name}`, parent: `d_${p.parent}`}; // the driver sits on the wagon, parts renamed d_*
    return personFigure(figureAppearance("merchant", w.id), {tool: false, rename: driver, extra: [...wagon, ...horse]});
  }

  /** Command. Poses a caravan: the horse's legs, the wagon wheels, and the driver's stride. */
  poseCaravan(w, swing) {
    const P = w.live.parts;
    for (const [n, s] of [["legFL", 1], ["legBR", 1], ["legFR", -1], ["legBL", -1]]) if (P[n]) P[n].rotation.x = swing * s;
    for (const n of ["wheelL", "wheelR"]) P[n].rotation.x = swing * 2;
    P.d_legL.rotation.x = swing; P.d_legR.rotation.x = -swing;
  }

  /** Query. The nearest walker or farmer whose box a ray hits within range: {walker, t}, or null. Only people that are drawn can be hit. A farmer comes back as {kind: "farmer", id, pos, y, phase}. */
  rayHit(origin, dir, range) {
    let best = null;
    for (const w of [...this.walkers, ...this.farmersDrawn()]) {
      if (!w.live || !w.pos || w.y === null) continue;
      const hw = w.kind === "caravan" ? 1.1 : 0.4, hh = w.kind === "caravan" ? 2.2 : 1.9;
      const lo = [w.pos.x - hw, w.y, w.pos.z - hw], hi = [w.pos.x + hw, w.y + hh, w.pos.z + hw];
      let tmin = 0, tmax = range;
      for (let a = 0; a < 3 && tmin <= tmax; a++) {
        if (Math.abs(dir[a]) < 1e-9) { if (origin[a] < lo[a] || origin[a] > hi[a]) tmax = -1; continue; }
        let t1 = (lo[a] - origin[a]) / dir[a], t2 = (hi[a] - origin[a]) / dir[a];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      }
      if (tmin <= tmax && tmax >= 0 && (!best || tmin < best.t)) best = {walker: w, t: tmin};
    }
    return best;
  }

  /** Query. The farmers that are drawn, as walker-like records for rayHit and the talk (kind, id, pos, y). */
  farmersDrawn() {
    const out = [];
    for (const [key, f] of this.farmers) if (f.live) { const p = f.live.group.position; out.push({kind: "farmer", id: key, live: f.live, pos: {x: p.x, z: p.z}, y: p.y, phase: f.spec.phase ?? 0}); }
    return out;
  }

  /** Query. Counts for tests: farmers, routes, walkers and how many are drawn. */
  get stats() { return {farmers: this.farmers.size, routes: this.routes.size, walkers: this.walkers.length, drawn: [...this.farmers.values(), ...this.walkers, ...this.worshippers.values()].filter(p => p.live).length, worshippers: this.worshippers.size}; }
}

