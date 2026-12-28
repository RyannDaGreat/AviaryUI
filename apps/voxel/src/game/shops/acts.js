/**
 * What a shopkeeper does behind the counter (owner msg 278): one act per kind of shop (stock the shelves, wrap a parcel, stir a cauldron, knead,
 * weigh, polish ...), each a loop of several beats: a rest, a reach or a wind-up, the stroke itself, a hold, and a rest again. A beat that lands
 * (the hammer comes down, the page turns) has a sound at the counter. Every pose is a pure function of the time, so the same keeper does the same at
 * the same moment for every client and nothing is saved.
 *
 * A pose names the joints of the gnome figure (finds/figures.js, mobs.js): armL, armR, head, body, legL, legR, each as [rx, ry, rz] radians.
 * The hooks that apply it to a keeper are in shops/runtime.js (`keepPose`).
 */

/** Joints an act moves, with their rest angle [rx, ry, rz]. Legs and body keep still unless an act says so. */
export const REST = {armL: [0, 0, 0], armR: [0, 0, 0], head: [0, 0, 0], body: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0]};
/** Seconds a keeper stands at rest between two rounds of an act (so the work reads as work, then as waiting for a customer). */
const PAUSE = 2.2;
/** Smoothing of a beat: how much of the way between two key poses is eased (0 linear, 1 full smoothstep). */
const EASE = 0.85;

/**
 * Pure function. A pose with some joints changed from rest.
 *
 * @param {Object<string, number[]>} joints - joint name to [rx, ry, rz]
 * @example pose({armR: [-1.2, 0, 0]}).armR[0] // -1.2
 * @example pose({}).head // [0, 0, 0]
 */
export const pose = joints => ({...REST, ...joints});

/** Pure function. Linear mix of two poses at 0..1, eased. @example mixPose(pose({}), pose({head: [1, 0, 0]}), 0.5).head[0] // 0.5 */
export function mixPose(a, b, u) {
  const e = (1 - EASE) * u + EASE * u * u * (3 - 2 * u), out = {};
  for (const j of Object.keys(REST)) out[j] = a[j].map((v, k) => v + (b[j][k] - v) * e);
  return out;
}

/**
 * Pure function. A loop of keyframes `[time, pose]` (strictly rising times starting at 0, the last time is the loop length before the pause) as a pose at
 * a moment. The pose at the last key is held until the loop's pause is over.
 *
 * @param {Array<[number, object]>} keys @param {number} t - seconds
 * @returns {object} a pose
 * @example poseOnKeys([[0, pose({})], [2, pose({head: [1, 0, 0]})]], 1).head[0] // 0.5
 */
export function poseOnKeys(keys, t) {
  const len = keys[keys.length - 1][0], u = ((t % (len + PAUSE)) + len + PAUSE) % (len + PAUSE);
  if (u >= len) return keys[keys.length - 1][1];
  let i = 0;
  while (keys[i + 1][0] <= u) i++;
  const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
  return mixPose(p0, p1, (u - t0) / (t1 - t0));
}

// ---------- the beats the acts are made of ----------
const UP = -2.5, FWD = -1.15, DOWN = 0.2, LOOK_DOWN = 0.55, LOOK_UP = -0.3;

/** A stroke: wind the right arm up, strike down twice, the left hand steadies. beats: where the strokes land. */
const strike = (hand = FWD, lift = -2.3) => ({
  keys: [[0, pose({})], [0.7, pose({armR: [lift, 0, 0], armL: [hand, 0, 0.3], head: [LOOK_UP, 0, 0]})], [1.0, pose({armR: [-0.7, 0, 0], armL: [hand, 0, 0.3], head: [LOOK_DOWN, 0, 0], body: [0.15, 0, 0]})],
    [1.5, pose({armR: [lift, 0, 0], armL: [hand, 0, 0.3]})], [1.8, pose({armR: [-0.7, 0, 0], armL: [hand, 0, 0.3], head: [LOOK_DOWN, 0, 0], body: [0.15, 0, 0]})], [2.6, pose({})]],
  beats: [1.0, 1.8],
});
/** A reach: right arm up to the shelf, a hold, down to the counter and set the goods out. */
const reach = (high = UP) => ({
  keys: [[0, pose({})], [0.8, pose({armR: [high, 0, -0.2], head: [LOOK_UP, 0.3, 0], body: [-0.1, 0, 0]})], [1.5, pose({armR: [high, 0, -0.2], armL: [-0.4, 0, 0], head: [LOOK_UP, 0.3, 0]})],
    [2.4, pose({armR: [FWD, 0, 0], armL: [FWD, 0, 0], head: [LOOK_DOWN, -0.2, 0]})], [3.0, pose({armR: [-0.8, 0, 0], armL: [-0.8, 0, 0], head: [LOOK_DOWN, 0, 0]})], [3.8, pose({})]],
  beats: [1.5, 3.0],
});
/** A stir: right arm forward over the work, going round in a circle, head following it. */
const circle = (reachX = FWD, radius = 0.35, turns = 3) => {
  const keys = [[0, pose({})]];
  const STEPS = 8;
  for (let k = 0; k <= turns * STEPS; k++) {
    const a = k / STEPS * 2 * Math.PI;
    keys.push([0.6 + k * 0.28, pose({armR: [reachX + Math.cos(a) * radius, 0, Math.sin(a) * radius], armL: [-0.5, 0, 0.3], head: [LOOK_DOWN, Math.sin(a) * 0.15, 0]})]);
  }
  keys.push([keys[keys.length - 1][0] + 0.7, pose({}) ]);
  return {keys, beats: [0.6 + turns * STEPS * 0.28 * 0.5, 0.6 + turns * STEPS * 0.28]};
};
/** A fold: both hands forward, one over the other, twice, then press the parcel flat. */
const fold = () => ({
  keys: [[0, pose({})], [0.7, pose({armL: [FWD, 0, 0.4], armR: [FWD, 0, -0.4], head: [LOOK_DOWN, 0, 0]})], [1.3, pose({armL: [-1.5, 0, -0.2], armR: [-0.9, 0, -0.1], head: [LOOK_DOWN, 0.1, 0], body: [0.1, 0, 0]})],
    [1.9, pose({armL: [-0.9, 0, 0.3], armR: [-1.5, 0, 0.2], head: [LOOK_DOWN, -0.1, 0], body: [0.1, 0, 0]})], [2.6, pose({armL: [-0.6, 0, 0], armR: [-0.6, 0, 0], head: [LOOK_DOWN, 0, 0], body: [0.2, 0, 0]})], [3.3, pose({})]],
  beats: [1.3, 1.9, 2.6],
});
/** A write: right hand scratching small marks, head down, then looks up and taps the page. */
const write = () => ({
  keys: [[0, pose({})], [0.6, pose({armR: [-0.9, 0, 0.1], armL: [-0.7, 0, 0.3], head: [LOOK_DOWN, 0, 0]})], [1.0, pose({armR: [-0.95, 0, -0.1], armL: [-0.7, 0, 0.3], head: [LOOK_DOWN, 0.1, 0]})],
    [1.4, pose({armR: [-0.9, 0, 0.1], armL: [-0.7, 0, 0.3], head: [LOOK_DOWN, -0.1, 0]})], [1.8, pose({armR: [-0.95, 0, -0.1], armL: [-0.7, 0, 0.3], head: [LOOK_DOWN, 0.1, 0]})],
    [2.4, pose({armR: [-1.3, 0, 0], armL: [-0.7, 0, 0.3], head: [LOOK_UP, 0, 0]})], [3.0, pose({})]],
  beats: [1.0, 2.4],
});
/** A weigh: left hand raised with the scale, right hand adds a little, then a nod. */
const weigh = () => ({
  keys: [[0, pose({})], [0.7, pose({armL: [-1.4, 0, 0.5], armR: [-0.6, 0, -0.2], head: [LOOK_DOWN, 0, 0]})], [1.4, pose({armL: [-1.3, 0, 0.5], armR: [-1.1, 0, -0.4], head: [LOOK_DOWN, 0.1, 0]})],
    [2.1, pose({armL: [-1.5, 0, 0.5], armR: [-0.9, 0, -0.2], head: [LOOK_DOWN, -0.1, 0]})], [2.8, pose({armL: [-1.4, 0, 0.5], armR: [-0.6, 0, 0], head: [-0.15, 0, 0]})], [3.4, pose({})]],
  beats: [1.4, 2.1],
});

/**
 * The act of each kind of keeper (`act` in shops/kinds.js): what the figure does, a loop of keyframes, the times in the loop when something lands,
 * and the sounds that go with them (cycled over the beats).
 */
export const ACTS = {
  knead: {...strike(FWD, -1.6), sounds: ["crate_thump"]},
  shelve: {...reach(), sounds: ["crate_thump"]},
  fold: {...fold(), sounds: ["map_fold"]},
  hammer: {...strike(), sounds: ["hammer_tap"]},
  unroll: {...fold(), sounds: ["map_fold"]},
  wind: {...circle(-1.0, 0.25, 2), sounds: ["music_box_note"]},
  tinker: {...strike(-0.9, -1.6), sounds: ["hammer_tap", "cup_set_down"]},
  stir: {...circle(FWD, 0.4, 3), sounds: ["bubble_pop", "steam_puff"]},
  wrap: {...fold(), sounds: ["page_flip", "craft_loom"]},
  chop: {...strike(FWD, -2.4), sounds: ["saw_cut"]},
  gut: {...strike(-0.9, -1.9), sounds: ["shear_snip"]},
  weigh: {...weigh(), sounds: ["coin_clink"]},
  whet: {...circle(-1.0, 0.2, 4), sounds: ["millstone_grind"]},
  polish: {...circle(-1.2, 0.3, 3), sounds: ["bell_small"]},
  write: {...write(), sounds: ["page_flip"]},
  feed: {...reach(-1.9), sounds: ["pour", "crate_thump"]},
  pot: {...reach(-1.6), sounds: ["crate_thump"]},
  sew: {...fold(), sounds: ["craft_loom"]},
  dust: {...circle(-2.0, 0.4, 3), sounds: ["page_flip"]},
  tune: {...circle(-0.9, 0.15, 2), sounds: ["music_box_note"]},
  pour: {...reach(-1.4), sounds: ["pour", "cup_set_down"]},
  count: {...weigh(), sounds: ["coin_clink", "coin_clink"]},
  coil: {...fold(), sounds: ["craft_loom", "cup_set_down"]},
};

/**
 * Pure function. The pose of an act at a time.
 *
 * @param {string} act - a key of ACTS @param {number} t - seconds @returns {object} pose
 * @example poseAt("stir", 2).armR[0] < 0 // true (the arm is out over the pot)
 */
export function poseAt(act, t) {
  const a = ACTS[act];
  if (!a) throw new Error(`shops/acts.js: no act "${act}"`);
  return poseOnKeys(a.keys, t);
}

/** Pure function. Seconds one round of an act lasts, with its rest. @example roundLength("hammer") > 3 // true */
export const roundLength = act => ACTS[act].keys[ACTS[act].keys.length - 1][0] + PAUSE;

/**
 * Pure function. The sounds that land in a stretch of time: every beat of the loop passed between two times, with the sound it makes.
 *
 * @param {string} act @param {number} t0 - seconds, exclusive @param {number} t1 - seconds, inclusive (t1 - t0 is a frame, far less than a round)
 * @returns {string[]} sound names, in order
 * @example beatsBetween("hammer", 0.9, 1.1) // ["hammer_tap"]
 * @example beatsBetween("hammer", 0.1, 0.2) // []
 */
export function beatsBetween(act, t0, t1) {
  const a = ACTS[act], len = roundLength(act), out = [];
  const loop0 = Math.floor(t0 / len), base = loop0 * len;
  for (let round = 0; round < 2; round++) {
    a.beats.forEach((b, k) => { const at = base + round * len + b; if (at > t0 && at <= t1) out.push(a.sounds[k % a.sounds.length]); });
  }
  return out;
}
