/**
 * Animals: ten creature kinds (dog, cat, sheep, goat, horse, deer, finch, fish, butterfly, firefly) as box models, their
 * kind definitions, herd and flock steering, daily rhythm, and the companion (a dog, or a wolf won over with food: befriending, following, finding hidden
 * things, fetching, guarding, saving). mobs.js owns the manager and calls in here: `ANIMAL_MODELS` and `ANIMAL_KINDS` merge
 * into its tables, `ANIMAL_AI[kind](ai)` runs one AI step and `animateAnimal` poses a model.
 *
 * Gaps: horses cannot be ridden yet; hidden-thing reports are not saved.
 */
import * as THREE from "three";
import {items, ITEM} from "./items.js";
import {blocks, ID} from "./blocks.js";
import {clamp, lerp} from "./noise.js";
import {perchTarget, flockState} from "./alive/perch.js";
import {skinGeometry} from "./skins/index.js";
import {hunt} from "./alive/hunt.js";
import {noticeChance, walkerSeen, CREEP_REACH} from "./alive/notice.js";
import {CAT_LOOKS, catModel, poseCat, HOUSE_SHAPE} from "./cats/model.js";
import {friendCat} from "./cats/index.js";
import {catVariant, isFishFood, CAT_NAMES, KITTEN_SECONDS} from "./cats/rules.js";
import {groundCellAt} from "./footing.js";
import {isPresent} from "./targeting.js"; // a creative player has a body for pets to follow, but is no target (targeting.js)

/* ---------- tuning constants (seconds, blocks, blocks per second) ---------- */
/** Gravity used by the one animal that needs it itself (a fish out of water); same value as the walkers in mobs.js. */
const GRAVITY = 26;
/** Eye height above the feet of the player (for sight lines). */
const PLAYER_EYE = 1.6;
/** Golden angle in radians: spreads group ids evenly around a circle. */
const GOLDEN_ANGLE = 2.399963;
/** Face brightness of a box model: +x, -x, +y, -y, +z, -z. */
export const FACE_SHADE = [0.82, 0.82, 1, 0.5, 0.92, 0.7];

/** Dog: how close a hand with food must be to befriend, how far a wild dog notices food, how near it stops to beg. */
const BEFRIEND_RANGE = 3.5, FOOD_LURE_RANGE = 10, FOOD_STOP_DISTANCE = 2.4;
/** Friend dog following: keeps this far from the player, runs when farther than RUN, teleports beyond TELEPORT. */
const FOLLOW_DISTANCE = 3, RUN_DISTANCE = 8, TELEPORT_DISTANCE = 40;
/** A friend dog that is farther than STUCK_DISTANCE and not moving for STUCK_SECONDS is stuck behind terrain: it teleports. */
const STUCK_DISTANCE = 14, STUCK_SECONDS = 5, STUCK_SPEED = 0.5;
/** Friend dog gait: speed multipliers of the kind speed for a trot, a run and a dash to a task. */
const TROT = 1.2, RUN = 1.8, DASH = 1.6;
/** A herd animal left behind calls about once in this many seconds while it trots back, and its mates answer (alive/voice.js Answers). */
const STRAY_CALL = 4;
/** Hidden-thing scan: every period, a box of radius and half-height around the dog. */
const HIDDEN_SCAN_PERIOD = 2, HIDDEN_RADIUS = 14, HIDDEN_HEIGHT = 8;
/** Things closer than this to a reported thing count as the same find (an ore vein is one report). */
const CLUSTER_RADIUS = 4;
/** Reporting: the dog stops this close (blocks, horizontal), barks BARKS times BARK_PERIOD apart, waits until the player is within RETURN. */
const ARRIVE_DISTANCE = 2, BARKS = 3, BARK_PERIOD = 0.7, RETURN_DISTANCE = 6;
/** Seconds a dog tries to reach a thing or a drop before it gives up. */
const TASK_GIVE_UP = 25;
/** Seconds the head stays raised after a bark (animation). */
const BARK_POSE = 0.25;
/** Fetching: drops within DOG_RADIUS of the dog while the player is within PLAYER_RADIUS; drops this close to the player are left for pickup. */
const FETCH_DOG_RADIUS = 12, FETCH_PLAYER_RADIUS = 20, FETCH_SKIP_NEAR_PLAYER = 3;
/** Fetching: a drop must be this old (s) to be taken, the dog takes it within TAKE blocks, hands it over within GIVE blocks, then rests COOLDOWN s. */
const FETCH_MIN_AGE = 1, FETCH_TAKE = 0.9, FETCH_GIVE = 1.4, FETCH_COOLDOWN = 4, FETCH_SCAN_PERIOD = 0.5;
/** Guarding: hostile creatures within this of the player are attacked; one bite (COMPANION bite) every BITE_PERIOD s within BITE_RANGE blocks. */
const GUARD_RADIUS = 8, BITE_PERIOD = 1, BITE_RANGE = 1.3, BITE_KNOCK = 3;
/** Teleporting near the player: distance range from the player and tries per attempt. */
const NEAR_RANGE = [2, 4], NEAR_TRIES = 8;
/** Heights (relative to a start y) tried, in order, when looking for a standable cell. */
const STAND_SEARCH = [0, 1, -1, 2, -2, 3, -3];

/** Herds: a skittish herd flees this far from the player; fleeing lasts at least FLEE_HOLD s; bounding hops jump at HOP_SPEED. */
const FLEE_HOLD = 2, HOP_SPEED = 7.5, HOP_PERIOD = 0.5;
/** A fleeing herd mate spreads its panic to mates closer than this. */
const PANIC_SPREAD = 10;
/** Cat: runs when the player closes in faster than RUN_SPEED within SCARE blocks; purrs when the player stands still (below STILL_SPEED) within PURR blocks. */
const CAT_SCARE = 7, CAT_RUN_SPEED = 4.2, CAT_PURR = 3.5, STILL_SPEED = 0.6, PURR_COOLDOWN = 9;
/** Fish: scared by a player closer than this; water scanned up and down at most this far; lookahead cells for the next-cell-is-water test. */
const FISH_SCARE = 3, WATER_SCAN = 64, FISH_LOOKAHEAD = [0.5, 1];
/** Fish keep this far under the surface (random in the range per fish) and never closer than this to floor or surface. */
const FISH_DEPTH = [0.8, 2.4], FISH_FLOOR_GAP = 0.2, FISH_SURFACE_GAP = 0.6;
/** Finch: scatter distance, scatter time, extra height while scattered, orbit radius and rate (rad/s) of the flock anchor. */
const FINCH_SCATTER = 5, FINCH_SCATTER_TIME = 2.5, FINCH_SCATTER_LIFT = 8, ORBIT_RADIUS = 6, ORBIT_RATE = 0.2;
/** Flyer pose (radians): most nose up or down, bank per radian of turn still to make, and most bank. */
const FLYER_PITCH_MAX = 0.6, FLYER_BANK_GAIN = 0.8, FLYER_BANK_MAX = 0.7;
/** Finch height above the ground: 6 + (flock id * 7) % FINCH_ALT_SPAN, giving 6..14. */
const FINCH_ALT_MIN = 6, FINCH_ALT_SPAN = 9;
/** Landing on a perch (alive/perch.js): a finch slows inside LAND_SLOW blocks of its spot (to LAND_PACE_MIN of its speed) and flies LAND_LIFT above it until then. */
const LAND_SLOW = 3, LAND_PACE_MIN = 0.15, LAND_LIFT = 1.5;
/** Seconds between ground height lookups of a flyer (the lookup scans a whole column). */
const GROUND_PERIOD = 0.5;
/** Butterfly: wanders within this of its flower; hovers this far above the ground (range). */
const BUTTERFLY_RANGE = 9, BUTTERFLY_HEIGHT = [0.8, 2.2];
/** Firefly: wanders within this of its home; hovers this far above the ground (range). */
const FIREFLY_RANGE = 9, FIREFLY_HEIGHT = [0.7, 3];
/** Animals out of their hours climb for this long (plus up to RETIRE_SPREAD s by id) and are removed. */
const RETIRE_SECONDS = 3, RETIRE_SPREAD = 4, RETIRE_CLIMB = 2.5;
/** Time of day (0..1) limits: day is before DAY_END or after NIGHT_END; night is between NIGHT_START and NIGHT_END (dusk is between DAY_END and NIGHT_START). */
const DAY_END = 0.45, NIGHT_START = 0.5, NIGHT_END = 0.98;
/** Colour of a carried item that has no icon colour, and the size of the carried box. */
const CARRY_COLOUR = "#e8c060", CARRY_SIZE = [0.14, 0.14, 0.14];

/* ---------- pure helpers ---------- */

/** Pure function. How far (radians, -PI..PI) heading `want` lies to the left of heading `now` (yaw grows to the left). @example turnLeft(0.5, 0) // 0.5 @example turnLeft(-3, 3).toFixed(3) // "0.283" (wraps the short way round) */
export const turnLeft = (want, now) => Math.atan2(Math.sin(want - now), Math.cos(want - now));
/** Pure function. Yaw (0 faces -z, PI/2 faces -x) that looks along (dx, dz). @example yawOf(0, -1) // 0 @example yawOf(-1, 0) // 1.5707963 */
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

/** Pure function. Horizontal distance between two things with x and z. @example hdist({x: 0, z: 0}, {x: 3, z: 4}) // 5 */
export const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Pure function. Whether it is daytime for animals (before dusk or after the night). @example isDay(0.2) // true @example isDay(0.7) // false */
export const isDay = t => t < DAY_END || t > NIGHT_END;

/** Pure function. Whether it is night (same window the spawner uses). @example isNight(0.7) // true @example isNight(0.2) // false */
export const isNight = t => t > NIGHT_START && t < NIGHT_END;

/** Pure function. Whether a block id is liquid water. @example isWaterId(0) // false */
export const isWaterId = id => id > 0 && blocks[id].liquid === "water";

/** Pure function. A cell body can stand in: air, or a non-solid non-liquid block (plants). @example isFreeId(0) // true @example isFreeId(-1) // false (unloaded) */
const isFreeId = id => id === 0 || (id > 0 && !blocks[id].solid && !blocks[id].liquid);

/** Pure function. Whether a block id is solid ground (unloaded cells are not). @example isGroundId(0) // false */
const isGroundId = id => id > 0 && blocks[id].solid;

/**
 * Pure function. Whether an item key is something a dog or wolf eats: any food, a raw chop or a bone.
 *
 * @param {string|null|undefined} key
 * @returns {boolean}
 *
 * @example isDogFood("chop") // true
 * @example isDogFood("bone") // true
 * @example isDogFood("berries") // true
 * @example isDogFood("stick") // false
 * @example isDogFood(null) // false
 */
export const isDogFood = key => !!key && (key === "chop" || key === "bone" || items[ITEM[key]]?.kind === "food");

/**
 * Pure function. Whether an item repairs a robot pet (K9, tardis/k9.js): a plain metal ingot, iron or copper.
 *
 * @example isRepairKit("iron_ingot") // true
 * @example isRepairKit("copper_ingot") // true
 * @example isRepairKit("bandage") // false
 * @example isRepairKit(undefined) // false
 */
export const isRepairKit = key => key === "iron_ingot" || key === "copper_ingot";

/**
 * Pure function. Mean position of things with x and z.
 *
 * @param {{x: number, z: number}[]} list - not empty
 * @returns {{x: number, z: number}}
 *
 * @example centreOf([{x: 0, z: 0}, {x: 4, z: 2}]) // {x: 2, z: 1}
 */
export const centreOf = list => ({x: list.reduce((s, o) => s + o.x, 0) / list.length, z: list.reduce((s, o) => s + o.z, 0) / list.length});

/**
 * Pure function. The member of a list closest to a point, skipping one member.
 *
 * @param {{x: number, z: number}[]} list
 * @param {{x: number, z: number}} point
 * @param {object} [skip] - member that is not a candidate
 * @returns {object|null} null when no candidate remains
 *
 * @example nearestTo([{x: 0, z: 0}, {x: 5, z: 0}], {x: 4, z: 0}).x // 5
 * @example const a = {x: 0, z: 0}; nearestTo([a], {x: 4, z: 0}, a) // null (the only member is skipped)
 */
export function nearestTo(list, point, skip) {
  let best = null, bestD = Infinity;
  for (const o of list) { const d = hdist(o, point); if (o !== skip && d < bestD) { best = o; bestD = d; } }
  return best;
}

/**
 * Pure function. Flock steering in the ground plane: the current heading is bent toward the flock centre (when farther than
 * its separation radius), away from mates that are too close, and toward an optional anchor point. `mates` may hold `self` (a whole
 * group's body list, mobs.js `groups`): it is skipped, so no list is built per animal.
 *
 * @param {{x: number, z: number}} self
 * @param {number} yaw - current heading (0 faces -z)
 * @param {{x: number, z: number}[]} mates
 * @param {{cohesion: number, separation: number, separationRadius: number, anchor?: {x: number, z: number, weight: number}}} o
 * @returns {number} new heading
 *
 * @example steerHeading({x: 0, z: 0}, 0, [{x: 10, z: 0}], {cohesion: 2, separation: 1, separationRadius: 1}).toFixed(2) // "-1.11" (bends toward the mate at +x)
 * @example const me = {x: 0, z: 0}; steerHeading(me, 0, [me, {x: 10, z: 0}], {cohesion: 2, separation: 1, separationRadius: 1}).toFixed(2) // "-1.11" (itself in the list is skipped)
 * @example steerHeading({x: 0, z: 0}, 0, [], {cohesion: 2, separation: 1, separationRadius: 1}) // 0 (alone: keeps its heading)
 */
export function steerHeading(self, yaw, mates, o) {
  let vx = -Math.sin(yaw), vz = -Math.cos(yaw), cx = 0, cz = 0, n = 0;
  for (const m of mates) if (m !== self) { cx += m.x; cz += m.z; n++; }
  if (n) {
    cx /= n; cz /= n;
    const d = Math.hypot(cx - self.x, cz - self.z);
    if (d > o.separationRadius) { vx += (cx - self.x) / d * o.cohesion; vz += (cz - self.z) / d * o.cohesion; }
  }
  for (const m of mates) {
    if (m === self) continue;
    const d = hdist(m, self);
    if (d < o.separationRadius && d > 1e-3) { const k = o.separation * (1 - d / o.separationRadius) / d; vx += (self.x - m.x) * k; vz += (self.z - m.z) * k; }
  }
  if (o.anchor) {
    const d = hdist(o.anchor, self);
    if (d > 1e-3) { vx += (o.anchor.x - self.x) / d * o.anchor.weight; vz += (o.anchor.z - self.z) / d * o.anchor.weight; }
  }
  return yawOf(vx, vz);
}

/**
 * Pure function (when `isClear` is). The first heading that passes a test, trying the wanted one, then wider turns left and right, then back.
 *
 * @param {number} yaw - wanted heading
 * @param {(yaw: number) => boolean} isClear
 * @returns {number|null} null when every heading is blocked
 *
 * @example clearHeading(0, y => y > 0.5) // 0.6 (turned one step to the left)
 * @example clearHeading(0, () => false) // null
 */
export function clearHeading(yaw, isClear) {
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, Math.PI]) if (isClear(yaw + turn)) return yaw + turn;
  return null;
}

/**
 * Pure function (random). How many animals a herd spawns with.
 *
 * @param {string} kind
 * @param {() => number} [rand] - uniform [0, 1)
 * @returns {number}
 *
 * @example groupSize("finch", () => 0) // 4
 * @example groupSize("finch", () => 0.99) // 6
 * @example groupSize("dog", () => 0) // 2 (a pack, alive/hunt.js)
 * @example groupSize("cat") // 1
 */
export function groupSize(kind, rand = Math.random) {
  const [lo, hi] = GROUP_SIZE[kind] ?? [1, 1];
  return lo + Math.floor(rand() * (hi - lo + 1));
}

/* ---------- models ---------- */

/**
 * Part spec: [name, parent, [w, h, d], pivot [x, y, z] relative to the parent, offset of the box centre from the pivot, colour, options].
 * options: glow (drawn unlit and bright), rot [x, y, z] (resting rotation in radians), hidden (not drawn until shown).
 */
export const part = (name, parent, size, pivot, offset, hex, o = {}) => ({name, parent, size, pivot, offset, hex, ...o});

/**
 * Query. Box geometry with the colour in vertex colours, per-face shading baked in for unlit materials.
 * @param {number[]} size - [w, h, d] blocks
 * @param {string} hex - base colour
 * @param {boolean} [shade] - bake FACE_SHADE into the faces (unlit materials); false for the lit creature material (shaders/mob.js), which shades by the light
 * @returns {THREE.BufferGeometry}
 */
export function shadedBox(size, hex, shade = true) {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const base = new THREE.Color(hex), colors = [];
  for (let face = 0; face < 6; face++) for (let v = 0; v < 4; v++) { const k = shade ? FACE_SHADE[face] : 1; colors.push(base.r * k, base.g * k, base.b * k); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/** Palettes per kind: a variant picks one key. */
const LOOKS = {
  dog: {
    tan: {body: "#c8955a", leg: "#e6d2a8", ear: "#7a5230"}, black: {body: "#35343a", leg: "#5c5c64", ear: "#22222a"},
    grey: {body: "#8e949c", leg: "#cfd3d8", ear: "#5a6068"}, ginger: {body: "#d2702e", leg: "#f0d8b0", ear: "#8a4018"},
    spotted: {body: "#efe9dc", leg: "#efe9dc", ear: "#4a3a30"},
  },
  cat: CAT_LOOKS,
  sheep: {
    white: {wool: "#efece4", fleece: "#fbfaf6", face: "#5a4a40"}, cream: {wool: "#e0cfae", fleece: "#efe2c4", face: "#6a5040"}, charcoal: {wool: "#6a665e", fleece: "#7e7a72", face: "#2a2622"},
  },
  goat: {
    white: {body: "#eeeae0", dark: "#8a8478", horn: "#cfc6a8"}, brown: {body: "#8a6040", dark: "#4a3424", horn: "#d8d0b8"}, grey: {body: "#a8a49a", dark: "#5a564e", horn: "#cfc6a8"},
  },
  horse: {
    chestnut: {body: "#9a5a30", mane: "#3a2214"}, black: {body: "#2e2c32", mane: "#16151a"}, palomino: {body: "#d8b070", mane: "#f2e6c8"}, grey: {body: "#aab0b6", mane: "#6a7076"},
  },
  deer: {
    doe: {body: "#b88050", tail: "#f2ece0", antlers: false}, stag: {body: "#9a6a40", tail: "#f2ece0", antlers: true},
  },
  finch: {
    red: {body: "#c8483a", wing: "#8a2a26"}, blue: {body: "#4a7ad0", wing: "#2a4a98"}, yellow: {body: "#e8c83a", wing: "#a8861e"}, brown: {body: "#9a7a58", wing: "#6a5038"},
  },
  fish: {
    orange: {body: "#f08a2a", fin: "#d8601a"}, silver: {body: "#b8c4cc", fin: "#8a98a4"}, blue: {body: "#4a8ae0", fin: "#2a5ab8"},
    // the looks of the seas (SEA_LOOKS): reef yellow with aqua stripes, herring silvery blue-grey, kelp green, indigo dark blue, pale, brown
    reef: {body: "#f2c82a", fin: "#30c8c0", stripe: "#30c8c0"}, herring: {body: "#a4b8c8", fin: "#6a7e8e"}, kelp: {body: "#5a9a4a", fin: "#3a6a30"},
    indigo: {body: "#26388a", fin: "#18205a"}, pale: {body: "#e4eef0", fin: "#b8cdd2"}, brown: {body: "#7a5632", fin: "#5a3c20"},
  },
  butterfly: {
    orange: {wing: "#f0a030"}, blue: {wing: "#5a9af0"}, pink: {wing: "#f06aa8"}, yellow: {wing: "#f2e84a"},
  },
  firefly: {glow: {}},
};

/**
 * Part options of a flat marking (an eye, a spot, a nostril, a patch): skins/flatdetail.js paints it on the part it sits on and draws no box. The model builder throws when
 * a part carrying this is not a flat marking (it sticks out of every part it touches by more than a texel): then it is a bump with a shape, and does not take this.
 * @example part("spot", "body", [0.3, 0.1, 0.3], [0, 0.15, 0], [0, 0, 0], "#000", DECAL).decal // true
 */
export const DECAL = Object.freeze({decal: true});

/** Both sides of a pair of parts: calls make(side) with -1 and 1 and returns both parts. */
const pair = make => [make(-1), make(1)];
/** The four legs of a walker: names legFL, legFR, legBL, legBR; make(name, sideX, sideZ) where sideZ -1 is the front. */
const legs = make => [[-1, -1, "legFL"], [1, -1, "legFR"], [-1, 1, "legBL"], [1, 1, "legBR"]].map(([sx, sz, name]) => make(name, sx, sz));

/** Model definitions per animal kind: functions of a variant {look} that return the part list, parent first. y = 0 is the feet, the front is -z. */
export const ANIMAL_MODELS = {
  dog: ({look}) => {
    const c = LOOKS.dog[look];
    return [
      ...legs((name, sx, sz) => part(name, "root", [0.11, 0.34, 0.11], [sx * 0.1, 0.34, sz * 0.26], [0, -0.17, 0], c.leg)),
      part("body", "root", [0.28, 0.28, 0.74], [0, 0.48, 0], [0, 0, 0], c.body),
      part("head", "body", [0.28, 0.27, 0.26], [0, 0.1, -0.37], [0, 0.06, -0.1], c.body),
      part("snout", "head", [0.16, 0.12, 0.14], [0, 0, -0.3], [0, 0, 0], c.leg),
      ...pair(s => part(s < 0 ? "eyeL" : "eyeR", "head", [0.05, 0.05, 0.03], [s * 0.09, 0.1, -0.235], [0, 0, 0], "#1e1a18", DECAL)),
      ...pair(s => part(s < 0 ? "earL" : "earR", "head", [0.08, 0.16, 0.07], [s * 0.13, 0.2, -0.06], [0, -0.05, 0], c.ear)),
      part("tail", "body", [0.08, 0.26, 0.08], [0, 0.12, 0.36], [0, 0.11, 0.03], c.body, {rot: [0.5, 0, 0]}),
      part("collar", "body", [0.32, 0.07, 0.1], [0, 0.1, -0.28], [0, 0, 0], "#d8402a", {hidden: true}),
      part("carry", "head", CARRY_SIZE, [0, -0.06, -0.4], [0, 0, 0], CARRY_COLOUR, {hidden: true}),
    ];
  },
  cat: v => catModel(v, part),
  sheep: ({look}) => {
    const c = LOOKS.sheep[look];
    return [
      ...legs((name, sx, sz) => part(name, "root", [0.12, 0.32, 0.12], [sx * 0.2, 0.32, sz * 0.3], [0, -0.16, 0], c.face)),
      part("body", "root", [0.7, 0.55, 0.95], [0, 0.6, 0], [0, 0, 0], c.wool),
      part("fleece", "body", [0.62, 0.14, 0.8], [0, 0.32, 0], [0, 0, 0], c.fleece),
      part("head", "body", [0.26, 0.3, 0.3], [0, 0.12, -0.5], [0, 0, -0.1], c.face),
      ...pair(s => part(s < 0 ? "eyeL" : "eyeR", "head", [0.06, 0.06, 0.03], [s * 0.08, 0.06, -0.255], [0, 0, 0], "#e8e4d8", DECAL)),
      ...pair(s => part(s < 0 ? "earL" : "earR", "head", [0.14, 0.06, 0.1], [s * 0.2, 0.08, -0.02], [s * 0.02, 0, 0], c.face, {rot: [0, 0, s * 0.3]})),
      part("tail", "body", [0.12, 0.12, 0.1], [0, 0.12, 0.5], [0, 0, 0], c.wool),
    ];
  },
  goat: ({look}) => {
    const c = LOOKS.goat[look];
    return [
      ...legs((name, sx, sz) => part(name, "root", [0.1, 0.4, 0.1], [sx * 0.13, 0.4, sz * 0.28], [0, -0.2, 0], c.dark)),
      part("body", "root", [0.38, 0.38, 0.78], [0, 0.6, 0], [0, 0, 0], c.body),
      part("head", "body", [0.22, 0.24, 0.28], [0, 0.16, -0.4], [0, 0.04, -0.1], c.body),
      part("beard", "head", [0.08, 0.14, 0.06], [0, -0.1, -0.22], [0, 0, 0], c.horn),
      ...pair(s => part(s < 0 ? "hornL" : "hornR", "head", [0.05, 0.26, 0.05], [s * 0.07, 0.14, 0], [0, 0.12, 0], c.horn, {rot: [0.55, 0, s * 0.15]})),
      ...pair(s => part(s < 0 ? "earL" : "earR", "head", [0.12, 0.05, 0.08], [s * 0.15, 0.08, 0.02], [0, 0, 0], c.body, {rot: [0, 0, s * 0.3]})),
      ...pair(s => part(s < 0 ? "eyeL" : "eyeR", "head", [0.04, 0.04, 0.02], [s * 0.07, 0.09, -0.245], [0, 0, 0], "#d8c050", DECAL)),
      part("tail", "body", [0.06, 0.12, 0.06], [0, 0.15, 0.4], [0, 0.05, 0.02], c.body, {rot: [-0.3, 0, 0]}),
    ];
  },
  horse: ({look}) => {
    const c = LOOKS.horse[look];
    return [
      ...legs((name, sx, sz) => part(name, "root", [0.15, 0.8, 0.15], [sx * 0.2, 0.8, sz * 0.5], [0, -0.4, 0], c.body)),
      part("body", "root", [0.6, 0.62, 1.35], [0, 1.1, 0], [0, 0, 0], c.body),
      part("neck", "body", [0.26, 0.7, 0.3], [0, 0.18, -0.55], [0, 0.3, 0], c.body, {rot: [-0.55, 0, 0]}),
      part("head", "neck", [0.24, 0.26, 0.55], [0, 0.68, 0], [0, 0, -0.2], c.body, {rot: [0.6, 0, 0]}),
      part("mane", "neck", [0.1, 0.66, 0.1], [0, 0.35, 0.16], [0, 0, 0], c.mane),
      ...pair(s => part(s < 0 ? "earL" : "earR", "head", [0.07, 0.14, 0.06], [s * 0.07, 0.19, 0.02], [0, 0, 0], c.body)),
      ...pair(s => part(s < 0 ? "eyeL" : "eyeR", "head", [0.03, 0.05, 0.05], [s * 0.125, 0.06, -0.2], [0, 0, 0], "#1e1a18", DECAL)),
      part("tail", "body", [0.12, 0.6, 0.12], [0, 0.22, 0.68], [0, -0.28, 0.04], c.mane, {rot: [0.15, 0, 0]}),
    ];
  },
  deer: ({look}) => {
    const c = LOOKS.deer[look];
    return [
      ...legs((name, sx, sz) => part(name, "root", [0.1, 0.62, 0.1], [sx * 0.12, 0.62, sz * 0.34], [0, -0.31, 0], c.body)),
      part("body", "root", [0.4, 0.42, 0.9], [0, 0.82, 0], [0, 0, 0], c.body),
      part("neck", "body", [0.16, 0.5, 0.18], [0, 0.12, -0.4], [0, 0.22, 0], c.body, {rot: [-0.45, 0, 0]}),
      part("head", "neck", [0.2, 0.2, 0.34], [0, 0.5, 0], [0, 0, -0.1], c.body, {rot: [0.2, 0, 0]}),
      part("nose", "head", [0.08, 0.08, 0.04], [0, -0.02, -0.285], [0, 0, 0], "#2a2018", DECAL),
      ...pair(s => part(s < 0 ? "earL" : "earR", "head", [0.1, 0.14, 0.04], [s * 0.12, 0.1, 0.06], [0, 0.04, 0], c.body, {rot: [0, 0, s * 0.5]})),
      part("tail", "body", [0.3, 0.3, 0.06], [0, 0.06, 0.45], [0, 0, 0], c.tail, DECAL), // the white rump patch (the thing that tells a deer from a horse at a distance): most of the rump face, a texel deep
      ...(c.antlers ? [...pair(s => part(s < 0 ? "antlerL" : "antlerR", "head", [0.07, 0.5, 0.07], [s * 0.07, 0.1, 0.04], [0, 0.25, 0], "#d8c8a0", {rot: [0, 0, s * 0.3]})), ...pair(s => part(s < 0 ? "tineL" : "tineR", "head", [0.06, 0.28, 0.06], [s * 0.13, 0.28, 0.04], [0, 0.14, 0], "#d8c8a0", {rot: [0.5, 0, -s * 0.5]}))] : []),
    ];
  },
  finch: ({look}) => {
    const c = LOOKS.finch[look];
    return [
      part("body", "root", [0.14, 0.14, 0.22], [0, 0.12, 0], [0, 0, 0], c.body),
      part("head", "body", [0.12, 0.12, 0.12], [0, 0.06, -0.14], [0, 0, 0], c.body),
      part("beak", "head", [0.04, 0.04, 0.06], [0, -0.01, -0.09], [0, 0, 0], "#f0a838"),
      ...pair(s => part(s < 0 ? "wingL" : "wingR", "body", [0.2, 0.02, 0.14], [s * 0.07, 0.06, 0], [s * 0.1, 0, 0], c.wing)),
      part("tail", "body", [0.06, 0.02, 0.14], [0, 0.02, 0.18], [0, 0, 0], c.wing),
    ];
  },
  fish: ({look}) => {
    const c = LOOKS.fish[look];
    return [
      part("body", "root", [0.14, 0.2, 0.4], [0, 0.15, 0], [0, 0, 0], c.body),
      ...(c.stripe ? [-0.08, 0.1].map((z, i) => part(`stripe${i}`, "body", [0.15, 0.21, 0.06], [0, 0, z], [0, 0, 0], c.stripe)) : []),
      part("tail", "body", [0.03, 0.2, 0.14], [0, 0, 0.2], [0, 0, 0.07], c.fin),
      part("fin", "body", [0.03, 0.1, 0.16], [0, 0.13, 0], [0, 0, 0], c.fin),
    ];
  },
  butterfly: ({look}) => {
    const c = LOOKS.butterfly[look];
    return [
      part("body", "root", [0.04, 0.04, 0.16], [0, 0.1, 0], [0, 0, 0], "#2a2018"),
      ...pair(s => part(s < 0 ? "wingL" : "wingR", "body", [0.2, 0.01, 0.2], [s * 0.02, 0.02, 0], [s * 0.1, 0, 0], c.wing)),
    ];
  },
  firefly: () => [
    part("body", "root", [0.05, 0.05, 0.1], [0, 0.1, 0], [0, 0, 0], "#2a2418"),
    part("glow", "body", [0.12, 0.12, 0.12], [0, 0, 0.1], [0, 0, 0], "#e6ff6a", {glow: true}),
    part("wings", "body", [0.14, 0.01, 0.08], [0, 0.03, -0.01], [0, 0, 0], "#bcb8a0"),
  ],
};

/* ---------- kind definitions ---------- */

/** The sounds of a kind with no voice: null names, which game.sound skips. */
const SILENT = Object.freeze({idle: null, hurt: null, die: null});

/**
 * Kind definitions of the animals (same fields as KINDS in mobs.js). Extra fields: jump (jump speed, blocks per second),
 * step (highest ledge walked up without a jump), air ([min, max] height above the ground a flyer spawns at), water (lives in water).
 */
export const ANIMAL_KINDS = {
  dog: {name: "Dog", tame: "food or a bone", size: [0.5, 0.7], health: 14, speed: 3.4, drops: [["bone", 1, 1, 0.5]], snd: {idle: "mob_dog_pant", hurt: "mob_dog_whine", die: "mob_dog_whine"}},
  cat: {name: "Cat", tame: "a fish", size: [0.4, 0.5], health: 8, speed: 3.2, drops: [], snd: {idle: "mob_cat_meow", hurt: "mob_cat_meow", die: "mob_cat_meow"}},
  sheep: {name: "Sheep", size: [0.8, 0.95], health: 8, speed: 2, drops: [["tuft", 1, 3, 1], ["chop", 1, 2, 1]], snd: {idle: "mob_sheep_baa", hurt: "mob_sheep_baa", die: "mob_sheep_baa"}},
  // jump 11.4 = sqrt(2 * 26 * 2.5): a jump of 2.5 blocks under the walker gravity of 26
  goat: {name: "Goat", size: [0.6, 0.9], health: 10, speed: 3, jump: 11.4, step: 1.05, drops: [["hide", 1, 1, 0.6], ["chop", 1, 1, 0.6]], snd: {idle: "mob_goat_bleat", hurt: "mob_goat_bleat", die: "mob_goat_bleat"}},
  horse: {name: "Horse", size: [0.9, 1.7], health: 20, speed: 3.4, step: 1.05, drops: [["hide", 1, 3, 1]], snd: {idle: "mob_horse_whinny", hurt: "mob_horse_whinny", die: "mob_horse_whinny"}},
  deer: {name: "Deer", size: [0.6, 1.2], health: 9, speed: 3.4, drops: [["hide", 1, 2, 1], ["chop", 1, 2, 1]], snd: {idle: "mob_deer_snort", hurt: "mob_deer_snort", die: "mob_deer_snort"}},
  finch: {name: "Finch", size: [0.25, 0.25], health: 2, speed: 3.2, fly: true, air: [6, 12], drops: [["feather", 1, 1, 0.5]], snd: {idle: "mob_finch_chirp", hurt: "mob_finch_chirp", die: "mob_finch_chirp"}},
  // fish, butterflies and fireflies have no voice (null: game.sound plays nothing); they used to borrow the puddlehop's hop and the glowmoth's flutter
  fish: {name: "Fish", size: [0.4, 0.3], health: 2, speed: 1.6, fly: true, water: true, drops: [["chop", 1, 1, 0.25]], snd: SILENT},
  butterfly: {name: "Butterfly", size: [0.25, 0.2], health: 1, speed: 1.2, fly: true, air: [1, 2], drops: [], snd: SILENT},
  firefly: {name: "Firefly", size: [0.15, 0.15], health: 1, speed: 0.6, fly: true, air: [1, 2.5], drops: [["glow_dust", 1, 1, 0.3]], snd: SILENT},
};

/** Natural spawning density of each animal kind: how many are kept within mobs.js DENSITY_RADIUS of a spawn spot (wild and friends together). Not a limit on how many can exist. */
export const ANIMAL_CAP = {dog: 4, cat: 4, sheep: 10, goat: 6, horse: 6, deer: 8, finch: 10, fish: 12, butterfly: 8, firefly: 0}; // firefly 0: the old creatures were too small to see; fireflies are particle swarms now (effects/fireflies.js)

/** Herd sizes [min, max] per kind; kinds not listed spawn alone. */
export const GROUP_SIZE = {dog: [2, 3], cat: [1, 2], sheep: [3, 5], goat: [2, 3], horse: [2, 3], deer: [2, 4], finch: [4, 6], fish: [3, 6], butterfly: [1, 3], firefly: [3, 6]};

/** The looks an animal kind wears in each sea (waters/seas.js look keys); a sea not listed here gives the kind's old random look. */
export const SEA_LOOKS = {fish: {lagoon: ["reef"], grey: ["herring"], kelp: ["kelp"], deep: ["indigo"], milk: ["pale"], tea: ["brown"]}};

/**
 * Pure function. The look a new animal wears in a sea, or undefined when the sea (or the kind) has none of its own.
 *
 * @param {string} kind - an animal kind
 * @param {string} seaKey - look key of the sea (waters/seas.js)
 * @param {number} roll - 0..1, picks among the looks of that sea
 * @returns {string|undefined}
 * @example seaLook("fish", "lagoon", 0.5) // "reef"
 * @example seaLook("fish", "open", 0.5) // undefined
 * @example seaLook("dog", "lagoon", 0.5) // undefined
 */
export const seaLook = (kind, seaKey, roll) => { const looks = SEA_LOOKS[kind]?.[seaKey]; return looks?.[Math.floor(roll * looks.length)]; };

/**
 * Near-pure function (random). The variant of a new animal: which palette (look) it wears.
 *
 * @param {string} kind - an animal kind
 * @param {{look?: string}} [wanted] - fixed look (when restoring a saved friend)
 * @returns {{look: string}}
 *
 * @example animalVariant("dog", {look: "black"}) // {look: "black"}
 * @example Object.keys(LOOKS.cat).includes(animalVariant("cat").look) // true
 * @example animalVariant("fish", {look: "herring"}) // {look: "herring"}
 * @example ["orange", "silver", "blue"].includes(animalVariant("fish").look) // true
 */
export function animalVariant(kind, wanted = {}) {
  if (kind === "cat") return catVariant(Object.keys(CAT_LOOKS), wanted); // a coat and whether it is a kitten (cats/index.js)
  const looks = Object.keys(LOOKS[kind]);
  if (wanted.look !== undefined && !looks.includes(wanted.look)) throw new Error(`animals: no ${kind} look "${wanted.look}"`);
  const seaOnly = new Set(Object.values(SEA_LOOKS[kind] ?? {}).flat()), free = looks.filter(l => !seaOnly.has(l)); // no sea info: the old random pool
  return {look: wanted.look ?? free[Math.floor(Math.random() * free.length)]};
}

/* ---------- world queries ---------- */

/** A creature with no group: no mates (shared, never written). */
const NO_GROUP = Object.freeze({mobs: Object.freeze([]), bodies: Object.freeze([])});

/**
 * Query. A creature's group as the manager keeps it (mobs.js `groups`, updated on spawn and removal): its members and their bodies,
 * itself included. O(1); no list is built (the old filter over every creature was O(n²) per frame and allocated per animal).
 * @param {object} mobs - the manager
 * @param {object} m
 * @returns {{mobs: object[], bodies: object[]}} read only
 */
export const groupOf = (mobs, m) => (m.group !== undefined && mobs.groups.get(m.group)) || NO_GROUP;

/**
 * Query. A group mate within PANIC_SPREAD of `m` whose `field` is above `above` (a fleeing or scattering mate spreads it), or null.
 * @param {{mobs: object[]}} group @param {object} m @param {string} field @param {number} above
 * @returns {object|null}
 */
function mateAlarmed(group, m, field, above) {
  for (const f of group.mobs) if (f !== m && f[field] > above && hdist(f.body, m.body) < PANIC_SPREAD) return f;
  return null;
}

/** Query. Whether the cell under a body is in a loaded column. */
export const isLoadedAt = (world, b) => world.getBlock(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)) >= 0;

/** Query. Whether a body fits standing at a cell: two free cells above solid ground. */
const canStandAt = (world, x, y, z) => isFreeId(world.getBlock(x, y, z)) && isFreeId(world.getBlock(x, y + 1, z)) && isGroundId(world.getBlock(x, y - 1, z));

/**
 * Query. A height near y where something can stand at the column (x, z), or null (also for unloaded ground).
 * @param {object} world
 * @param {number} x @param {number} y @param {number} z - integer cell coordinates
 * @returns {number|null}
 */
export function findStandSpot(world, x, y, z) {
  for (const dy of STAND_SEARCH) if (canStandAt(world, x, y + dy, z)) return y + dy;
  return null;
}

/** Query. y of the first cell above the water column that holds the cell (x, y, z). */
const waterTop = (world, x, y, z) => { let t = y; while (t - y < WATER_SCAN && isWaterId(world.getBlock(x, t, z))) t++; return t; };
/** Query. y of the lowest water cell of the column that holds the cell (x, y, z). */
const waterBottom = (world, x, y, z) => { let t = y; while (y - t < WATER_SCAN && isWaterId(world.getBlock(x, t - 1, z))) t--; return t; };

/**
 * Query. A place to put an animal at the column (x, z): [x, y, z] (cell centre) or null when the column is unloaded or wrong for it.
 * Land animals stand on natural ground (footing.js), flyers hover at their air height over it, fish sit 1 to 3 cells under the water surface.
 *
 * @param {object} world
 * @param {string} kind
 * @param {number} x @param {number} z - integer cell
 * @returns {number[]|null}
 */
export function spawnSpot(world, kind, x, z) {
  const def = ANIMAL_KINDS[kind], top = world.topY(x, z);
  if (top <= 1) return null;
  if (def.water) {
    if (!isWaterId(world.getBlock(x, top, z))) return null;
    for (let depth = 1 + Math.floor(Math.random() * 3); depth >= 1; depth--) if (isWaterId(world.getBlock(x, top - depth, z))) return [x + 0.5, top - depth, z + 0.5];
    return null;
  }
  const feet = groundCellAt(world, x, z); // natural ground only: no roof, tree top, vine or cloud (footing.js)
  if (feet === null) return null;
  const air = def.air ? lerp(def.air[0], def.air[1], Math.random()) : 0;
  return [x + 0.5, feet + air, z + 0.5];
}

/** Query. A flower block within `radius` cells of a cell, as [x, y, z], or null. Butterflies make their home there. */
export function flowerNear(world, x, y, z, radius) {
  for (let dy = -2; dy <= 2; dy++) for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const id = world.getBlock(x + dx, y + dy, z + dz);
    if (id > 0 && blocks[id].key.startsWith("flower_")) return [x + dx, y + dy, z + dz];
  }
  return null;
}

/** Block ids the dog reports, with what the toast calls them. */
const HIDDEN_FINDS = new Map([[ID.crate, "a crate"], [ID.hive, "a mite hive"], [ID.sunstone_ore, "sunstone ore"], [ID.frostgem_ore, "frostgem ore"]]);

/**
 * Query. Whether the sight line from a point reaches a block's cell first (the block is in plain view).
 * @param {object} world
 * @param {number[]} eye - [x, y, z]
 * @param {number} x @param {number} y @param {number} z - the block cell
 * @returns {boolean}
 */
function isInView(world, eye, x, y, z) {
  const d = [x + 0.5 - eye[0], y + 0.5 - eye[1], z + 0.5 - eye[2]], len = Math.hypot(...d);
  const hit = world.raycast(eye, d.map(v => v / len), len + 1, false);
  return !!hit && hit.x === x && hit.y === y && hit.z === z;
}

/**
 * Query. Hidden things (crates, hives, sunstone and frostgem ore) around a dog that are not in the player's view and not yet reported.
 *
 * @param {object} world
 * @param {{x: number, y: number, z: number}} dog - feet position
 * @param {{x: number, y: number, z: number}} player - feet position
 * @param {Set<string>} reported - keys "x,y,z" of things already reported
 * @returns {{x: number, y: number, z: number, id: number}[]} nearest to the dog first
 */
export function scanHidden(world, dog, player, reported) {
  const cx = Math.floor(dog.x), cy = Math.floor(dog.y), cz = Math.floor(dog.z), eye = [player.x, player.y + PLAYER_EYE, player.z], found = [];
  for (let y = cy - HIDDEN_HEIGHT; y <= cy + HIDDEN_HEIGHT; y++) for (let z = cz - HIDDEN_RADIUS; z <= cz + HIDDEN_RADIUS; z++) for (let x = cx - HIDDEN_RADIUS; x <= cx + HIDDEN_RADIUS; x++) {
    const id = world.getBlock(x, y, z);
    if (!HIDDEN_FINDS.has(id) || reported.has(`${x},${y},${z}`) || isInView(world, eye, x, y, z)) continue;
    found.push({x, y, z, id});
  }
  return found.sort((a, b) => Math.hypot(a.x - dog.x, a.z - dog.z) - Math.hypot(b.x - dog.x, b.z - dog.z));
}

/* ---------- AI ---------- */

/** Returned by an AI step that removed its creature (the manager stops working on it). */
const REMOVED = true;

/**
 * Command. A daytime or night-time animal out of its hours climbs away and is removed after a few seconds.
 *
 * @param {object} ai - AI context (see mobs.js `think`)
 * @param {boolean} outOfHours
 * @returns {"gone"|"going"|null} null when it is its hour (nothing done)
 */
function retire(ai, outOfHours) {
  const {mobs, m, dt, walk} = ai;
  if (!outOfHours) { m.retiring = 0; return null; }
  m.retiring = (m.retiring ?? 0) + dt;
  if (m.retiring > RETIRE_SECONDS + (m.id % RETIRE_SPREAD)) { mobs.remove(m); return "gone"; }
  walk(m.dir, m.def.speed); m.body.vy = RETIRE_CLIMB;
  return "going";
}

/** Command. Ground height under a flyer, looked up at most every GROUND_PERIOD seconds. Returns it (or the last known one). */
function groundUnder(ai) {
  const {mobs, m, dt} = ai, b = m.body;
  m.groundTimer = (m.groundTimer ?? 0) - dt;
  if (m.groundTimer <= 0) {
    m.groundTimer = GROUND_PERIOD;
    const top = mobs.world.topY(Math.floor(b.x), Math.floor(b.z));
    if (top >= 0) m.ground = top + 1;
  }
  return m.ground ?? b.y;
}

/** Command. Eases a flyer's vertical speed toward a target height. */
function climbTo(ai, targetY, maxSpeed, gain) {
  const {m, dt} = ai, b = m.body;
  b.vy = lerp(b.vy, clamp((targetY - b.y) * gain, -maxSpeed, maxSpeed), Math.min(1, dt * 3));
}

/**
 * Pure function. The body nearest to a creature within a radius (sideways), or null: who a skittish herd runs from besides the player (the people of the town and any walker a world names).
 *
 * @param {Array<{x: number, z: number}>} walkers
 * @param {{x: number, z: number}} body - the creature
 * @param {number} radius @param {(w: object, dist: number) => boolean} [accept] - whether a walker inside the radius counts (the herd must notice them: alive/notice.js)
 * @returns {{x: number, z: number}|null}
 *
 * @example nearestWalker([{x: 10, z: 0}, {x: 5, z: 0}], {x: 0, z: 0}, 14) // {x: 5, z: 0}
 * @example nearestWalker([{x: 10, z: 0}, {x: 5, z: 0}], {x: 0, z: 0}, 14, w => w.x > 6) // {x: 10, z: 0}
 * @example nearestWalker([{x: 30, z: 0}], {x: 0, z: 0}, 14) // null (too far to frighten)
 */
export function nearestWalker(walkers, body, radius, accept = () => true) {
  let best = null, bestD = radius;
  for (const w of walkers) { const d = Math.hypot(w.x - body.x, w.z - body.z); if (d < bestD && accept(w, d)) { best = w; bestD = d; } }
  return best;
}

/**
 * Command. Herd AI: panic, regrouping around the flock mate nearest to the group centre, and otherwise grazing and wandering.
 *
 * @param {object} ai
 * @param {object} o - {scare (player distance that panics, 0 = never), regroup (blocks before the herd walks back), rest [fixed, random] seconds of grazing, radius (home radius), hop (bounding flight), nimble (random hops while walking)}
 */
function herd(ai, o) {
  const {mobs, m, dt, ctx, dist, walk, wanderHome, flee, idleSound} = ai, b = m.body, group = groupOf(mobs, m);
  if (o.scare && dist < o.scare && !ctx.player.dead) { m.fleeTimer = Math.max(m.fleeTimer, FLEE_HOLD); m.fleeFrom = null; }
  const noticed = (w, d) => Math.random() < noticeChance(d, o.scare, w.creep ?? 1, dt) && walkerSeen(mobs.world, mobs.skyScale, b, w); // by sight, and a creeper only by chance (alive/notice.js)
  const walker = o.scare ? nearestWalker(mobs.walkers, b, o.scare * CREEP_REACH, noticed) : null; // a person walking up is a walker like the player: the herd runs from them too, from where they stand
  if (walker && !(m.fleeTimer > 0 && !m.fleeFrom)) { m.fleeTimer = Math.max(m.fleeTimer, FLEE_HOLD); m.fleeFrom = {x: walker.x, z: walker.z}; } // the player's own fright (fleeFrom null) is kept
  const alarmed = m.fleeTimer <= 0 && mateAlarmed(group, m, "fleeTimer", FLEE_HOLD / 4);
  if (alarmed) { m.fleeTimer = FLEE_HOLD; m.fleeFrom = alarmed.fleeFrom; } // runs from what its mate runs from
  if (m.fleeTimer > 0) {
    flee();
    if (o.hop && b.onGround && m.timer <= 0) { b.vy = HOP_SPEED; b.onGround = false; m.timer = HOP_PERIOD; }
    return;
  }
  const leader = group.bodies.length > 1 ? nearestTo(group.bodies, centreOf(group.bodies), b) : null;
  if (leader && hdist(leader, b) > o.regroup) { walk(yawOf(leader.x - b.x, leader.z - b.z), m.def.speed * TROT * 0.75); m.state = "walk"; idleSound(STRAY_CALL); return; }
  wanderHome(o.radius, o.rest);
  if (o.nimble && m.state === "walk" && b.onGround && Math.random() < dt * o.nimble) { b.vy = HOP_SPEED * 0.8; b.onGround = false; }
  idleSound(o.sound ?? 12);
}

/** Command. A wild dog: curious about food in the player's hand (comes close and sits), hunts deer with its pack when hungry (alive/hunt.js), otherwise wanders. */
function wildDog(ai) {
  const {m, ctx, dist, toP, walk, face, wanderHome, flee, idleSound} = ai;
  const lured = isDogFood(ctx.heldKey) && dist < FOOD_LURE_RANGE && isPresent(ctx.player);
  m.sitting = lured && dist <= FOOD_STOP_DISTANCE;
  if (m.fleeTimer > 0) flee();
  else if (m.sitting) face(toP);
  else if (lured) walk(toP, m.def.speed * DASH);
  else if (!hunt(ai, groupOf(ai.mobs, m))) { wanderHome(12, [2, 5]); idleSound(14); }
}

/** Command. Plays the voice of a friend (a bark, a wolf's snap) and raises its head for a moment. */
function bark(mobs, m, volume = 1) {
  m.bark = BARK_POSE;
  mobs.hooks.sound(COMPANION[m.kind].voice, m.body.x, m.body.y + 0.5, m.body.z, {volume});
}

/**
 * Command. Moves a friend dog next to the player on a standable cell (both ends puff). Does nothing when no cell is loaded and free yet.
 * @returns {boolean} whether it moved
 */
export function teleportNear(mobs, m, player) {
  const b = m.body;
  for (let k = 0; k < NEAR_TRIES; k++) {
    const a = Math.random() * Math.PI * 2, r = lerp(NEAR_RANGE[0], NEAR_RANGE[1], Math.random());
    const x = Math.floor(player.x + Math.cos(a) * r), z = Math.floor(player.z + Math.sin(a) * r), y = findStandSpot(mobs.world, x, Math.floor(player.y), z);
    if (y === null) continue;
    mobs.hooks.particles.burst([b.x, b.y + 0.4, b.z], [0.95, 0.95, 0.9], 8, 1.5, 0.1, 0.5, 0);
    b.x = x + 0.5; b.y = y; b.z = z + 0.5; b.vx = b.vy = b.vz = 0; m.fall = 0; m.lastY = undefined;
    mobs.hooks.particles.burst([b.x, b.y + 0.4, b.z], [0.95, 0.95, 0.9], 8, 1.5, 0.1, 0.5, 0);
    m.task = null; m.stuck = 0;
    return true;
  }
  return false;
}

/** Query. The hostile creature nearest to the dog within GUARD_RADIUS of the player, or null. */
function nearestFoe(mobs, m, player) {
  let best = null, bestD = Infinity;
  for (const o of mobs.list) {
    if (!o.def.hostile || o.friend || hdist(o.body, player) > GUARD_RADIUS) continue; // friend: a Buddy of a hostile kind is on your side (buddies/)
    const d = hdist(o.body, m.body);
    if (d < bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Command. Runs at a hostile creature and bites it (COMPANION bite per BITE_PERIOD). The bite does not anger it at the player. */
function guard(ai, foe) {
  const {mobs, m, walk} = ai, b = m.body;
  m.state = "guard";
  walk(yawOf(foe.body.x - b.x, foe.body.z - b.z), m.def.speed * RUN);
  if (hdist(foe.body, b) < BITE_RANGE && Math.abs(foe.body.y - b.y) < 1.4 && m.cooldown <= 0) {
    m.cooldown = BITE_PERIOD;
    bark(mobs, m, 0.7);
    mobs.hurt(foe, COMPANION[m.kind].bite, b.x, b.z, BITE_KNOCK);
    foe.provoked = 0;
  }
}

/** Query. The nearest drop a friend dog should fetch, or null: near the dog, not about to be picked up by the player, old enough. */
function fetchable(mobs, m, ctx) {
  if (m.fetchCooldown > 0 || hdist(m.body, ctx.player) > FETCH_PLAYER_RADIUS) return null;
  let best = null, bestD = Infinity;
  for (const d of mobs.hooks.drops.list) {
    const toDog = hdist(d.body, m.body);
    if (d.age < FETCH_MIN_AGE || toDog > FETCH_DOG_RADIUS || hdist(d.body, ctx.player) < FETCH_SKIP_NEAR_PLAYER || toDog >= bestD) continue;
    best = d; bestD = toDog;
  }
  return best;
}

/** Command. Picks a new job for an idle friend dog (fetch first, then a hidden-thing report) or returns null. Timers are on the dog. */
function chooseTask(ai) {
  const {mobs, m, dt, ctx} = ai;
  m.fetchTimer = (m.fetchTimer ?? 0) - dt; m.hiddenTimer = (m.hiddenTimer ?? 0) - dt;
  if (m.fetchTimer <= 0) {
    m.fetchTimer = FETCH_SCAN_PERIOD;
    const drop = fetchable(mobs, m, ctx);
    if (drop) return {type: "fetch", phase: "go", drop, time: 0};
  }
  if (m.hiddenTimer <= 0) {
    m.hiddenTimer = HIDDEN_SCAN_PERIOD;
    const found = scanHidden(mobs.world, m.body, ctx.player, mobs.reported);
    if (found.length) {
      const target = found[0];
      for (const f of found) if (Math.hypot(f.x - target.x, f.y - target.y, f.z - target.z) <= CLUSTER_RADIUS) mobs.reported.add(`${f.x},${f.y},${f.z}`);
      return {type: "find", phase: "go", target: {x: target.x + 0.5, y: target.y, z: target.z + 0.5, id: target.id}, time: 0, barks: 0, nextBark: 0};
    }
  }
  return null;
}

/** Command. One step of a "find" job: run to the thing, bark BARKS times, wait there until the player comes close. */
function findStep(ai, t) {
  const {mobs, m, dt, dist, walk, face} = ai, b = m.body, look = yawOf(t.target.x - b.x, t.target.z - b.z);
  if (t.phase === "go") {
    if (hdist(b, t.target) <= ARRIVE_DISTANCE) t.phase = "bark";
    else if (t.time > TASK_GIVE_UP) m.task = null;
    else walk(look, m.def.speed * DASH);
  } else if (t.phase === "bark") {
    face(look); t.nextBark -= dt;
    if (t.nextBark > 0) return;
    if (t.barks >= BARKS) t.phase = "wait";
    else {
      if (t.barks === 0) mobs.hooks.say(`${m.name} found ${HIDDEN_FINDS.get(t.target.id)}`);
      bark(mobs, m); t.barks++; t.nextBark = BARK_PERIOD;
    }
  } else {
    face(look);
    if (dist <= RETURN_DISTANCE) m.task = null;
  }
}

/** Command. One step of a "fetch" job: run to the drop, take it in the mouth, run to the player, drop it at their feet. */
function fetchStep(ai, t) {
  const {mobs, m, dist, ctx, toP, walk} = ai, b = m.body, drops = mobs.hooks.drops;
  if (t.phase === "go") {
    if (!drops.list.includes(t.drop) || t.time > TASK_GIVE_UP) { m.task = null; return; }
    const d = t.drop.body;
    if (hdist(b, d) < FETCH_TAKE && Math.abs(d.y - b.y) < 1.6) { m.carry = t.drop.stack; drops.remove(t.drop); t.phase = "bring"; }
    else walk(yawOf(d.x - b.x, d.z - b.z), m.def.speed * RUN);
  } else if (dist < FETCH_GIVE) {
    const p = ctx.player;
    drops.spawn(m.carry, [(b.x + p.x) / 2, b.y + 0.4, (b.z + p.z) / 2], [0, 1.5, 0]);
    m.carry = null; m.fetchCooldown = FETCH_COOLDOWN; m.task = null;
  } else walk(toP, m.def.speed * RUN);
}

/** Command. A friend (dog or wolf): sits, follows, finds hidden things, fetches drops and guards the player. A bestiary kind calls it from its own AI. */
export function friendCompanion(ai) {
  const {mobs, m, dt, ctx, dist, toP, walk, face} = ai, b = m.body, p = ctx.player;
  m.sitting = !!m.sit;
  m.bark = Math.max(0, (m.bark ?? 0) - dt); m.fetchCooldown = Math.max(0, (m.fetchCooldown ?? 0) - dt);
  if (!isLoadedAt(mobs.world, b)) return;
  if (m.sit) { if (dist < RUN_DISTANCE) face(toP); return; }
  if (dist > TELEPORT_DISTANCE && isPresent(p) && teleportNear(mobs, m, p)) return;
  const foe = m.carry || !isPresent(p) ? null : nearestFoe(mobs, m, p);
  if (foe) { guard(ai, foe); return; }
  m.task ??= chooseTask(ai);
  if (m.task) { m.task.time += dt; (m.task.type === "find" ? findStep : fetchStep)(ai, m.task); return; }
  if (dist > FOLLOW_DISTANCE) {
    walk(toP, m.def.speed * (dist > RUN_DISTANCE ? RUN : TROT));
    m.stuck = dist > STUCK_DISTANCE && m.speedNow < STUCK_SPEED ? (m.stuck ?? 0) + dt : 0;
    if (m.stuck > STUCK_SECONDS && isPresent(p)) teleportNear(mobs, m, p);
  } else { m.stuck = 0; face(toP); }
}

/** Command. A cat: sits and idles, runs from a player who runs at it, purrs when the player stands still close by, stalks perched finches (alive/hunt.js). */
function catThink(ai) {
  const {m, ctx, dist, toP, face, flee, wanderHome, idleSound} = ai, p = ctx.player;
  if (m.friend) return friendCat(ai); // a tame cat (cats/index.js)
  m.crouch = false; // hunt() sets it again while it stalks
  if (m.variant.young && m.age > KITTEN_SECONDS) m.variant.young = false;
  if (dist < CAT_SCARE && ctx.playerSpeed > CAT_RUN_SPEED && !p.dead) { m.fleeTimer = Math.max(m.fleeTimer, FLEE_HOLD); m.fleeFrom = null; }
  if (m.fleeTimer > 0) { flee(); return; }
  if (isFishFood(ctx.heldKey) && dist < FOOD_LURE_RANGE && isPresent(p)) { // a fish in your hand: it comes close and sits, waiting to be fed
    m.sitting = dist <= FOOD_STOP_DISTANCE;
    if (m.sitting) { m.state = "idle"; face(toP); } else ai.walk(toP, m.def.speed * DASH);
    return;
  }
  m.sitting = false;
  if (dist < CAT_PURR && ctx.playerSpeed < STILL_SPEED && isPresent(p)) {
    m.state = "idle"; face(toP);
    if (m.talkCooldown <= 0) { m.talkCooldown = PURR_COOLDOWN; ai.mobs.hooks.sound("mob_cat_purr", m.body.x, m.body.y + 0.3, m.body.z); }
    return;
  }
  if (hunt(ai, NO_GROUP)) return;
  wanderHome(8, [3, 6]); idleSound(16);
}

/** Command. A fish: schools with mates, turns when the next cell is not water, keeps its depth, and never leaves the water. */
function fishThink(ai) {
  const {mobs, m, dt, dist, walk} = ai, b = m.body, w = mobs.world, midY = b.y + b.h / 2;
  const wet = (x, y, z) => isWaterId(w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  if (!wet(b.x, midY, b.z)) { b.vy -= GRAVITY * dt; walk(m.dir, 0); return; } // stranded (the water was removed): flops; it suffocates by the hazard step (hazards.js)
  m.depth ??= lerp(FISH_DEPTH[0], FISH_DEPTH[1], Math.random());
  if (m.timer <= 0) { m.timer = 1 + Math.random() * 2; m.dir += (Math.random() - 0.5) * 1.4; }
  const heading = steerHeading(b, m.dir, groupOf(mobs, m).bodies, FISH_FLOCK);
  const clear = yaw => FISH_LOOKAHEAD.every(r => wet(b.x - Math.sin(yaw) * r, midY, b.z - Math.cos(yaw) * r));
  const yaw = clearHeading(heading, clear), scared = m.fleeTimer > 0 || dist < FISH_SCARE;
  if (yaw === null) walk(m.dir, 0); else walk(yaw, m.def.speed * (scared ? 2.2 : 1));
  const x = Math.floor(b.x), y = Math.floor(midY), z = Math.floor(b.z), top = waterTop(w, x, y, z), bottom = waterBottom(w, x, y, z);
  climbTo(ai, clamp(top - m.depth, bottom + FISH_FLOOR_GAP, top - FISH_SURFACE_GAP), 1, 1.2);
}

/**
 * Command. A finch: flocks loosely around an orbiting anchor 6 to 14 blocks above the ground, lands with its flock on leaves, fences, thatch
 * or crops and pecks, scatters upward when approached, roosts in a tree at night (alive/perch.js) or leaves when it found none.
 */
function finchThink(ai) {
  const {mobs, m, dt, ctx, toP, walk, idleSound, face} = ai, b = m.body, p = ctx.player, group = groupOf(mobs, m);
  const near = Math.hypot(b.x - p.x, b.y - (p.y + PLAYER_EYE), b.z - p.z) < FINCH_SCATTER && !p.dead;
  if (near || (m.scatter ?? 0) <= 0 && mateAlarmed(group, m, "scatter", FINCH_SCATTER_TIME / 2)) m.scatter = FINCH_SCATTER_TIME; // only a fresh scare spreads, so mates do not keep each other scattered for ever
  m.scatter = Math.max(0, (m.scatter ?? 0) - dt);
  const spot = perchTarget(mobs, m, group, ctx.timeOfDay, group.mobs.some(o => o.scatter > 0));
  const r = retire(ai, isNight(ctx.timeOfDay) && flockState(m, group) !== "roost");
  if (r) return r === "gone" ? REMOVED : undefined;
  if (spot && m.perched) { face(m.dir); b.vx = b.vz = b.vy = 0; m.speedNow = 0; idleSound(14); return true; } // sitting: no steering and no physics (a body in a fence post's box would be pushed off it)
  if (spot) {
    const dx = spot.x - b.x, dz = spot.z - b.z, d = Math.hypot(dx, dz);
    walk(Math.atan2(-dx, -dz), m.def.speed * Math.min(1, Math.max(LAND_PACE_MIN, d / LAND_SLOW)));
    climbTo(ai, spot.y + (d > LAND_SLOW ? LAND_LIFT : 0), 3, 1.2);
    if (b.hitWall) b.vy = RETIRE_CLIMB + 1; // over the leaves, not into them
    return;
  }
  const seed = m.group ?? m.id, phase = seed * GOLDEN_ANGLE, angle = mobs.time * ORBIT_RATE + phase;
  const flock = m.flock ??= {...FINCH_FLOCK, anchor: {x: 0, z: 0, weight: 1}}; // one steering record per finch, reused every step
  flock.anchor.x = m.home[0] + Math.cos(angle) * ORBIT_RADIUS; flock.anchor.z = m.home[1] + Math.sin(angle) * ORBIT_RADIUS;
  const scattered = m.scatter > 0;
  walk(scattered ? toP + Math.PI + Math.sin(m.age * 5) * 0.4 : steerHeading(b, m.dir, group.bodies, flock), m.def.speed * (scattered ? 1.8 : 1));
  const altitude = FINCH_ALT_MIN + (seed * 7) % FINCH_ALT_SPAN + (scattered ? FINCH_SCATTER_LIFT : 0) + Math.sin(m.age * 0.9 + m.id) * 1.2;
  climbTo(ai, groundUnder(ai) + altitude, 3.5, 0.8);
  if (b.hitWall) b.vy = RETIRE_CLIMB + 1;
  idleSound(7);
}

/** Command. A butterfly: erratic fluttering a little above the ground near its flower, daytime only, keeps away from the player. */
function butterflyThink(ai) {
  const {mobs, m, ctx, dist, toP, walk} = ai, b = m.body;
  const r = retire(ai, isNight(ctx.timeOfDay));
  if (r) return r === "gone" ? REMOVED : undefined;
  if (m.timer <= 0) {
    m.timer = 0.25 + Math.random() * 0.7;
    m.dir = hdist(b, {x: m.home[0], z: m.home[1]}) > BUTTERFLY_RANGE ? yawOf(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2.4;
    m.hover = lerp(BUTTERFLY_HEIGHT[0], BUTTERFLY_HEIGHT[1], Math.random());
  }
  const startled = dist < FISH_SCARE / 1.5;
  walk(startled ? toP + Math.PI : m.dir, m.def.speed * (0.6 + 0.8 * Math.abs(Math.sin(m.age * 3))) * (startled ? 2 : 1));
  climbTo(ai, groundUnder(ai) + (m.hover ?? 1) + Math.sin(m.age * 9) * 0.4, 1.5, 1);
  if (b.hitWall) b.vy = RETIRE_CLIMB;
}

/** Command. A firefly: drifts slowly 1 to 3 blocks above the ground near its home at night. */
function fireflyThink(ai) {
  const {mobs, m, ctx, walk} = ai, b = m.body;
  const r = retire(ai, isDay(ctx.timeOfDay));
  if (r) return r === "gone" ? REMOVED : undefined;
  if (m.timer <= 0) {
    m.timer = 1 + Math.random() * 2;
    m.dir = hdist(b, {x: m.home[0], z: m.home[1]}) > FIREFLY_RANGE ? yawOf(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
    m.hover = lerp(FIREFLY_HEIGHT[0], FIREFLY_HEIGHT[1], Math.random());
  }
  walk(m.dir, m.def.speed);
  climbTo(ai, groundUnder(ai) + (m.hover ?? 1) + Math.sin(m.age * 1.5 + m.id), 0.6, 1);
  if (b.hitWall) b.vy = 1;
}

/** Flocking weights: fish school tightly, finches loosely. */
const FISH_FLOCK = {cohesion: 0.6, separation: 1.2, separationRadius: 0.8};
const FINCH_FLOCK = {cohesion: 0.5, separation: 1.5, separationRadius: 1.5};

/**
 * AI steps per kind. Each takes the AI context built in mobs.js `think`:
 * {mobs, m, dt, ctx, dist, toP, water, walk, wanderHome, flee, idleSound, face} and returns true when it removed the creature.
 */
export const ANIMAL_AI = {
  dog: ai => { ai.m.crouch = ai.m.eating = false; if (ai.m.friend) friendCompanion(ai); else wildDog(ai); }, // hunt() sets the poses again while it drives
  cat: catThink,
  sheep: ai => herd(ai, {regroup: 3.5, rest: [3, 5], radius: 12, sound: 12}),
  goat: ai => herd(ai, {regroup: 5, rest: [1, 3], radius: 16, nimble: 0.3, sound: 14}),
  horse: ai => herd(ai, {scare: 8, regroup: 6, rest: [3, 6], radius: 16, sound: 16}),
  deer: ai => herd(ai, {scare: 14, regroup: 5, rest: [2, 5], radius: 14, hop: true, sound: 20}),
  finch: finchThink,
  fish: fishThink,
  butterfly: butterflyThink,
  firefly: fireflyThink,
};

/* ---------- animation ---------- */

/** A perched finch pecks (head pitched PECK_DIP: negative x pitch lowers the -z beak) while sin(age * PECK_RATE) is above PECK_SHARE: about a fifth of the time. */
const PECK_RATE = 2.3, PECK_SHARE = 0.8, PECK_DIP = -0.7;

/** Command. Swings the four legs of a walker (diagonal pairs). */
const walkLegs = (set, swing) => { set("legFL", swing); set("legBR", swing); set("legFR", -swing); set("legBL", -swing); };

/**
 * Command. Replaces the colour of a part's box with the same part painted in the new colour (skinned like the creature's other parts, so it keeps its
 * skin; the skinned geometry is cached and shared, never disposed).
 * @param {{kind: string, variant: object, def: object, model: {parts: object}}} m - the creature
 * @param {string} part - the part's name
 * @param {number[]} size
 * @param {string} hex
 */
export function recolour(m, part, size, hex) {
  const mesh = m.model.parts[part].children[0];
  if (!mesh.geometry.userData.shared) mesh.geometry.dispose(); // the first box is the kind's shared skinned one (skins/index.js)
  mesh.geometry = skinGeometry(null, {kind: m.kind, variant: m.variant, def: m.def, part, size, hex}); // creature parts use the lit material: no baked shade
}

/** Query. Colour of a carried stack: its icon colour, its block colour, or the default. */
const carryColour = stack => items[stack.id].icon?.c1 ?? blocks[items[stack.id].block]?.color ?? CARRY_COLOUR;

/** A stalking hunter carries its body this much lower (blocks); an eating dog holds its head at EAT_HEAD (radians, negative lowers it) and tears at the kill (alive/hunt.js). */
const CROUCH_DROP = {dog: 0.14, cat: 0.1}, EAT_HEAD = -0.85, EAT_TUG = 0.1;

/** Poses per kind. Each takes {m, b, g, P, set, swing} (the mob, its body, its root group, its parts, a rotation setter and the walk swing). */
const ANIMATE = {
  dog: ({m, g, P, set, swing}) => {
    const wag = m.friend || m.sitting || m.state === "guard" ? Math.sin(m.age * 16) * 0.6 : Math.sin(m.age * 3) * 0.15;
    if (m.sitting) {
      set("body", 0.55); P.body.position.y = 0.4;
      set("legFL", 0); set("legFR", 0); set("legBL", 1.3); set("legBR", 1.3); P.legBL.position.y = P.legBR.position.y = 0.18;
    } else {
      set("body", 0); P.body.position.y = 0.48 - (m.crouch ? CROUCH_DROP.dog : 0); P.legBL.position.y = P.legBR.position.y = 0.34;
      walkLegs(set, swing);
    }
    if (m.eating) set("head", EAT_HEAD + Math.sin(m.age * 7) * EAT_TUG);
    else set("head", (m.bark > 0 ? 0.45 : 0) + (m.state === "idle" || m.sitting ? Math.sin(m.age * 2) * 0.05 : 0), 0, m.sitting && !m.friend ? 0.25 : 0);
    P.tail.rotation.set(m.sitting ? 0.9 : m.crouch ? 0.1 : 0.5, 0, wag);
    P.collar.visible = !!m.friend;
    const carried = m.carry?.id ?? 0;
    if (m.carryShown !== carried) { m.carryShown = carried; P.carry.visible = carried > 0; if (carried) recolour(m, "carry", CARRY_SIZE, carryColour(m.carry)); }
  },
  cat: ({m, g, P, set, swing}) => poseCat(m, {g, P, set, swing}, HOUSE_SHAPE),
  sheep: ({m, set, swing}) => {
    walkLegs(set, swing);
    const graze = m.state === "idle" && m.fleeTimer <= 0 && m.speedNow < 0.2;
    set("head", graze ? -0.95 + Math.sin(m.age * 2.5) * 0.08 : -0.1);
  },
  goat: ({m, b, set, swing}) => {
    walkLegs(set, b.onGround ? swing : 0.5);
    set("head", m.state === "idle" ? -0.5 + Math.sin(m.age * 2) * 0.1 : 0);
  },
  horse: ({m, g, set, swing}) => {
    walkLegs(set, swing);
    g.position.y += Math.abs(Math.sin(m.phase)) * 0.07 * clamp(m.speedNow / 4, 0, 1);
    set("head", 0.6 + (m.state === "idle" ? -0.5 : Math.sin(m.phase) * 0.06));
    set("tail", 0.15 + clamp(m.speedNow * 0.12, 0, 0.7));
  },
  deer: ({m, b, set, swing}) => {
    walkLegs(set, b.onGround ? swing : 0.6);
    set("head", m.state === "idle" && m.fleeTimer <= 0 ? -0.7 + Math.sin(m.age * 2) * 0.05 : 0.2);
  },
  finch: ({m, b, g, set}) => {
    if (m.perched) { set("wingL", 0, 0, 0); set("wingR", 0, 0, 0); set("head", Math.sin(m.age * PECK_RATE + m.id) > PECK_SHARE ? PECK_DIP : 0); g.rotation.x = 0; g.rotation.z = 0; return; } // sitting: wings folded, pecking now and then
    set("head", 0);
    const flap = Math.sin(m.age * 32) * 0.9;
    set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap);
    g.rotation.x = clamp(Math.atan2(b.vy, m.speedNow), -FLYER_PITCH_MAX, FLYER_PITCH_MAX); // nose up when climbing (+x pitch lifts the -z nose)
    g.rotation.z = clamp(turnLeft(m.dir, m.yaw) * FLYER_BANK_GAIN, -FLYER_BANK_MAX, FLYER_BANK_MAX); // bank into the turn: a left turn dips the left wing
  },
  fish: ({m, b, g, set}) => {
    set("tail", 0, Math.sin(m.age * 12) * 0.5);
    g.rotation.x = clamp(b.vy * 0.4, -0.4, 0.4); // nose up when rising (+x pitch lifts the -z nose)
  },
  butterfly: ({m, set}) => {
    const flap = 0.2 + Math.abs(Math.sin(m.age * 18)) * 1.1;
    set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap);
  },
  firefly: ({m, P, set}) => {
    P.glow.scale.setScalar(0.65 + 0.35 * Math.sin(m.age * 3 + m.id));
    set("wings", 0, 0, Math.sin(m.age * 40) * 0.5);
  },
};

/**
 * Command. Poses the model of an animal for this frame (the manager has already placed and turned the root group).
 * @param {object} m - the mob
 * @param {object} pose - {b, g, P, set, swing}
 */
export function animateAnimal(m, pose) {
  const fn = ANIMATE[m.kind];
  if (!fn) throw new Error(`animals: no animation for ${m.kind}`);
  fn({m, ...pose});
}

/* ---------- the companion: a dog or a tamed wolf: befriending, saving, falling ---------- */

/** Original dog names, given to a friend (of any kind) in order of what is not taken yet. */
export const DOG_NAMES = ["Biscuit", "Pepper", "Maple", "Juniper", "Bramble", "Waffles", "Nutmeg", "Clover", "Pickle", "Mochi", "Tumble", "Sprout"];

/**
 * The kinds that can be a companion, with what differs: `bite` damage to a hostile creature, `voice` sound of its find and bite, `glad` sound when it
 * becomes a friend, `first` and `step` chance of the first feeding and its rise with each more (1 and 0: always), `leaves` whether a blow from you
 * makes a friend go wild again and run (a wolf; a dog forgives).
 */
export const COMPANION = {
  dog: {bite: 2, voice: "mob_dog_bark", glad: "mob_dog_bark", first: 1, step: 0, leaves: false},
  wolf: {bite: 3, voice: "bst_wolf_snap", glad: "mob_dog_whine", first: 0.2, step: 0.15, leaves: true},
  // cats (cats/): won with a fish, more easily the more it is fed; a blow sends a friend off; `food` is what feeds it, `names` what it is called, `soothed` the sound of a calmed one
  cat: {bite: 1, voice: "mob_cat_meow", glad: "mob_cat_purr", first: 0.4, step: 0.2, leaves: true, food: isFishFood, names: CAT_NAMES, soothed: "mob_cat_meow"},
  ocelot: {bite: 1, voice: "mob_cat_meow", glad: "mob_cat_purr", first: 0.25, step: 0.2, leaves: true, food: isFishFood, names: CAT_NAMES, soothed: "mob_cat_hiss"},
  // K9, the robot dog of the Tardis crew (tardis/k9.js): joins on a right click (his own interact), is repaired with an ingot (not fed, not bandaged), `robot` tells the pet menu and the down messages
  k9: {bite: 0, voice: "k9_beep", glad: "k9_happy", first: 1, step: 0, leaves: false, food: isRepairKit, names: ["K9"], soothed: "k9_beep", robot: true},
  lynx: {bite: 2, voice: "mob_cat_meow", glad: "mob_cat_purr", first: 0.2, step: 0.15, leaves: true, food: isFishFood, names: CAT_NAMES, soothed: "mob_cat_hiss"},
};
/** A wolf that is fed but not won yet stands calm and watching for this many seconds (a second feeding starts the time again). */
export const SOOTHE_SECONDS = 8;
/** A friend that you hit runs from you for this many seconds. */
const LEAVE_SECONDS = 12;
/** States of a wild creature in which food cannot be offered: it is in its lunge. */
const LUNGING = new Set(["charge", "pounce"]);

/**
 * Pure function. The chance that a feeding wins a wild companion, given how many feedings it has had (this one included): it rises with each.
 *
 * @param {string} kind - a COMPANION kind
 * @param {number} fed - feedings so far, 1 for the first
 * @returns {number} 0..1
 *
 * @example tameChance("dog", 1) // 1
 * @example tameChance("wolf", 1) // 0.2
 * @example tameChance("wolf", 4) // 0.65
 * @example tameChance("wolf", 9) // 1
 */
export const tameChance = (kind, fed) => Math.min(1, COMPANION[kind].first + COMPANION[kind].step * (fed - 1));

/** Command. A burst of specks above a creature: hearts (red) or smoke puffs (grey). */
function puffs(mobs, m, colour) {
  const b = m.body;
  mobs.hooks.particles.burst([b.x, b.y + b.h + 0.2, b.z], colour, 12, 1.4, 0.1, 1, -1.5);
}
const hearts = (mobs, m) => puffs(mobs, m, [1, 0.35, 0.5]);
const smoke = (mobs, m) => puffs(mobs, m, [0.7, 0.7, 0.72]);

/** Command. The creature becomes a named friend that follows you (the same state for every companion kind). */
function befriend(mobs, m) {
  const taken = new Set(mobs.list.filter(o => o.friend).map(o => o.name));
  m.friend = true; m.fleeTimer = 0; m.sit = false; m.provoked = 0; m.soothed = 0; m.tell = 0; m.state = "idle"; m.timer = 1;
  const names = COMPANION[m.kind].names ?? DOG_NAMES;
  m.name = names.find(n => !taken.has(n)) ?? names[Math.floor(Math.random() * names.length)];
  hearts(mobs, m);
  mobs.hooks.sound(COMPANION[m.kind].glad, m.body.x, m.body.y + 0.5, m.body.z, {volume: 0.6});
  mobs.hooks.say(`${m.def.name} befriended: ${m.name}`);
}

/** Command. A feeding that did not win the creature yet: it eats, stops growling, whines, and stands calm for SOOTHE_SECONDS (smoke puffs). */
function soothe(mobs, m) {
  m.provoked = 0; m.tell = 0; m.soothed = SOOTHE_SECONDS; m.state = "idle"; m.timer = SOOTHE_SECONDS;
  smoke(mobs, m);
  mobs.hooks.sound(COMPANION[m.kind].soothed ?? "mob_dog_whine", m.body.x, m.body.y + 0.5, m.body.z, {volume: 0.5});
  mobs.hooks.say(`The ${m.def.name.toLowerCase()} eats it and calms down. Offer more.`);
}

/**
 * Command. The player's right click on a companion kind (dog or wolf). Food in hand feeds a wild one (it eats one; a dog is won at once, a wolf by
 * chance, rising with each feeding: `tameChance`). A friend's click is the pet menu's (pets/down.js `petClick`, tried first by mobs.js `interact`).
 *
 * @param {object} mobs - the manager
 * @param {object} m - the animal that was clicked
 * @param {string|undefined} heldKey - item key in hand, or undefined
 * @param {{x: number, y: number, z: number}} player - feet position
 * @returns {boolean} true when the click was used (the caller does nothing else)
 */
export function interactAnimal(mobs, m, heldKey, player) {
  if (!COMPANION[m.kind]) return false;
  const food = (COMPANION[m.kind].food ?? isDogFood)(heldKey);
  if (!m.friend) {
    if (!food || hdist(m.body, player) > BEFRIEND_RANGE || LUNGING.has(m.state)) return false;
    mobs.hooks.consumeHeld();
    m.fed++;
    if (Math.random() < tameChance(m.kind, m.fed)) befriend(mobs, m); else soothe(mobs, m);
    return true;
  }
  return false;
}

/** Command. Hearts over a creature (a pet that was treated, a pet that got up). */
export const heartsOver = hearts;

/**
 * Command. A blow on a friend (mobs.js `hurt`: friends take no damage): a friend of a kind that `leaves` goes wild again and runs from the blow.
 * @param {object} mobs @param {object} m - the friend @param {number} fromX @param {number} fromZ - where the blow came from
 */
export function struckFriend(mobs, m, fromX, fromZ) {
  if (!COMPANION[m.kind]?.leaves) return;
  m.friend = false; m.name = null; m.sit = false; m.task = null; m.fed = 0; m.state = "idle";
  m.fleeTimer = LEAVE_SECONDS; m.fleeFrom = {x: fromX, z: fromZ};
  mobs.hooks.say(`The ${m.def.name.toLowerCase()} runs off`);
}

/**
 * Query. The friends of a manager as save data (Buddies save with the inventory instead, buddies/runtime.js; trainers belong to their place, buddies/battle.js).
 * @param {object} mobs
 * @returns {{kind: string, name: string, color: string, sit: boolean, young: boolean}[]}
 */
export const friendsToJson = mobs => mobs.list.filter(m => m.friend && !m.buddy && !m.trainer).map(m => ({kind: m.kind, name: m.name, color: m.variant.look ?? m.variant.hue, sit: !!m.sit, young: !!m.variant.young, injured: !!m.injured, health: m.health}));

/**
 * Command. Spawns saved friends next to the player (on standable cells; the world around the player must be loaded).
 * @param {object} mobs
 * @param {{kind: string, name: string, color: string, sit?: boolean, young?: boolean}[]} saved (a pet that was down is put down again by mobs.js `restoreFriends`)
 * @returns {object[]} the creatures made, in the order of `saved`
 * @param {{x: number, y: number, z: number}} player - feet position
 */
export function restoreFriends(mobs, saved, player) {
  const made = [];
  for (const f of saved) {
    const m = mobs.spawn(f.kind, player.x, player.y, player.z, {variant: {look: f.color, hue: f.color, young: !!f.young}});
    m.friend = true; m.name = f.name; m.sit = !!f.sit;
    teleportNear(mobs, m, player); // when no free cell is found the friend stays where it spawned: on the player
    made.push(m);
  }
  return made;
}

/** Command. A killed dog drops what it carried. */
export function dropCarried(mobs, m) {
  if (m.carry) mobs.hooks.drops.spawn(m.carry, [m.body.x, m.body.y + 0.4, m.body.z]);
}
