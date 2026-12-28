/**
 * The spiders of the Silk Warren (deep/biomes/silk_warren.js). One model, one way of crawling, three jobs:
 *
 *  - spiderling: tiny, in swarms. Hatches from an egg sac (deep/biomes/silk_watch.js) and comes with the matron's call. Bites for 1.
 *  - giant spider: crawls up walls and across the roof, drops on you in a leap and runs back up the wall. Hunts toward the tremor of a web you touched (`mobs.silkAlarm`).
 *  - thread spider: hangs from the roof on a thread. You walk under it and it drops, bites, and climbs back up.
 *
 * Crawling: a spider that touches a surface (rock or silk, any of the six sides of its body) sticks to it and moves along it; at a ledge or a wall in its way it goes round onto the next surface;
 * with nothing to touch it falls. Its body is turned belly to the surface (`clingPose`), about the middle of its box (`poseOffset`).
 */
import {blk, deco, pair, limb, stalk, entry, go, warn, say, steer, drive, heading, touching, hurtPlayer, power} from "../kit.js";
import {blocks, ID} from "../../blocks.js";
import {clamp} from "../../noise.js";
import {SILK_KEYS} from "../../deep/biomes/silk_blocks.js";

/* ---------- numbers ---------- */

/**
 * The spiders' numbers. Distances in blocks, speeds in blocks per second, times in seconds.
 *  - `sight`: how far it sees you; `hunt`: its crawl at you; `alarmRange`: how far it feels the tremor of a web (0 = it does not);
 *  - `bite`: `reach` (past touching), `tell`, `damage`, `knock`, `rest` (seconds after);
 *  - `leap` (optional): `min`, `max` (range it is used from), `tell`, `speed`, `up`, `time` (longest), `damage`, `every`.
 */
export const SPIDER = {
  spiderling: {sight: 14, hunt: 3.2, alarmRange: 30, bite: {reach: 0.3, tell: 0.35, damage: 1, knock: 1.5, rest: 1.2}},
  giant_spider: {sight: 22, hunt: 4, alarmRange: 48, bite: {reach: 0.5, tell: 0.5, damage: 3, knock: 3, rest: 1.6}, leap: {min: 3.5, max: 10, tell: 0.6, speed: 9, up: 4.5, time: 1.2, damage: 4, every: 3.5}},
};
/** The thread spider: `radius` (horizontal, you under it), `fall` and `rise` speeds, `longest` the thread's length it can let out, `hang` its thread at rest, `hold` seconds at the bottom, `again` seconds before it drops again, `damage`, `knock`. */
export const DROPPER = {sight: 16, radius: 4.5, fall: 14, rise: 2.4, longest: 20, hang: 1.4, hold: 1.4, again: 4, damage: 3, knock: 3, bite: 0.9};
/** The pull toward the surface a spider clings to (blocks per second), and how far from its box it feels a surface. */
const ADHERE = 2.5, GRIP_GAP = 0.3;
/** Round an edge: how long (seconds) a spider that lost its surface keeps pulling toward where it was, and how hard (blocks per second). */
const WRAP_TIME = 0.35, WRAP_PULL = 6;
/** How fast a spider changes its crawl velocity (blocks per second squared). */
const CRAWL_ACCEL = 30;
/** A goal whose way along the surface is shorter than ARRIVE blocks lies straight off it: the spider goes round onto a surface that leads there (a way of at least NO_TANGENT of the whole way), else creeps down. */
const ARRIVE = 0.35, NO_TANGENT = 0.2;
/** A goal within this many blocks of the surface (and ARRIVE along it) is reached: the spider holds still. */
const REACHED = 0.9;
/** Seconds a spider flees up the wall after its bite, and how far (blocks) the point it flees to is. */
const FLEE_TIME = 1.6, FLEE_FAR = 9;
/** The six directions a spider can cling in: the surface lies that way from its body. Index 0 is the floor. */
export const CLING_DIRS = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
/** Order in which a free spider picks a surface when it has lost its own: the floor first, the roof last. */
const CLING_ORDER = [0, 2, 3, 4, 5, 1];

/** The matron: scale of the spider model (the thorax is 0.8 blocks at 1) and her colours. */
export const MATRON_SCALE = 2.1, MATRON_LOOK = {body: "#5b4f6a", mark: "#e0442f", leg: "#7a5646"};
const SPIDER_BODY = "#5a5266", SILK_MARK = "#d8d0e0", EYE = "#ff5a4a", FANG = "#d8d0c0", DUSKY = "#5a5266", BROWN = "#6a4e3c", PALE = "#a89e8a";

/* ---------- pure helpers ---------- */

/**
 * Pure function. Which surface a spider clings to: its own while it still touches it, else the first it touches (floor first).
 *
 * @param {boolean[]} grips - for each of CLING_DIRS, whether a surface touches the body that way @param {number} current - index of the surface it clings to, -1 for none
 * @returns {number} index into CLING_DIRS, -1 when it touches nothing
 * @example pickSurface([true, false, false, false, false, false], -1) // 0 (the floor)
 * @example pickSurface([true, true, false, false, false, false], 1) // 1 (it stays on the roof)
 * @example pickSurface([false, false, false, true, false, false], 1) // 3 (the roof is gone: the wall to its -x side)
 * @example pickSurface([false, false, false, false, false, false], 0) // -1
 */
export function pickSurface(grips, current) {
  if (current >= 0 && grips[current]) return current;
  return CLING_ORDER.find(i => grips[i]) ?? -1;
}

/**
 * Pure function. The surface a spider goes round onto when its way is blocked: the touched surface (not its own) that lies most along its way.
 *
 * @param {boolean[]} grips @param {number} current @param {number[]} way - unit direction [x, y, z] it was crawling
 * @returns {number} index into CLING_DIRS, -1 when none lies ahead
 * @example turnOnto([true, false, true, false, false, false], 0, [1, 0, 0]) // 2 (a wall ahead on its floor)
 * @example turnOnto([true, false, false, false, false, false], 0, [1, 0, 0]) // -1
 */
export function turnOnto(grips, current, way) {
  let best = -1, bestDot = 0.5;
  CLING_DIRS.forEach((d, i) => { const dot = d[0] * way[0] + d[1] * way[1] + d[2] * way[2]; if (i !== current && grips[i] && dot > bestDot) { best = i; bestDot = dot; } });
  return best;
}

/**
 * Pure function. The touched surface (not its own) on which the way to a goal is longest: where a spider whose goal is straight off its surface goes round to.
 *
 * @param {boolean[]} grips @param {number} current @param {number[]} dir - unit direction [x, y, z] to the goal
 * @returns {number} index into CLING_DIRS, -1 when no surface gives a way of at least NO_TANGENT
 * @example bestTurn([true, false, true, false, false, false], 0, [0, 1, 0]) // 2 (the goal is straight up, a wall touches: climb it)
 * @example bestTurn([true, false, false, false, false, false], 0, [0, 1, 0]) // -1
 */
export function bestTurn(grips, current, dir) {
  let best = -1, bestLen = NO_TANGENT;
  CLING_DIRS.forEach((d, i) => { const len = Math.hypot(...tangent(dir, d)); if (i !== current && grips[i] && len > bestLen) { best = i; bestLen = len; } });
  return best;
}

/**
 * Pure function. A vector with its part along the surface direction removed: the way along the surface.
 *
 * @param {number[]} v - [x, y, z] @param {number[]} c - unit surface direction
 * @returns {number[]}
 * @example tangent([3, 4, 0], [0, -1, 0]) // [3, 0, 0]
 * @example tangent([0, 0, 5], [0, 1, 0]) // [0, 0, 5]
 */
export function tangent(v, c) {
  const along = v[0] * c[0] + v[1] * c[1] + v[2] * c[2];
  return [v[0] - along * c[0], v[1] - along * c[1], v[2] - along * c[2]];
}

/**
 * Pure function. The roll (radians, about the creature's forward axis) that turns the belly to a surface: 0 on the floor, PI on the roof, a quarter turn on a wall.
 *
 * @param {number[]} c - unit surface direction [x, y, z] @param {number} yaw - heading (0 faces -z)
 * @returns {number}
 * @example rollFor([0, -1, 0], 0) // 0
 * @example rollFor([0, 1, 0], 0) // 3.141592653589793
 * @example rollFor([1, 0, 0], 0) // 1.5707963267948966 (a wall on its right, heading -z)
 * @example rollFor([0, 0, -1], 0) // 0 (the wall is straight ahead: it climbs it, belly to the wall, so it keeps its floor roll)
 */
export function rollFor(c, yaw) {
  const right = c[0] * Math.cos(yaw) - c[2] * Math.sin(yaw);
  return Math.abs(right) < 1e-9 && Math.abs(c[1]) < 1e-9 ? 0 : Math.atan2(right, -c[1]);
}

/**
 * Pure function. The pose of a clinging body: a quarter pitch when its surface lies ahead or behind (it climbs a wall head on), else the roll of `rollFor`.
 *
 * @param {number[]} c - unit surface direction [x, y, z] @param {number} yaw
 * @returns {{pitch: number, roll: number}} radians
 * @example clingPose([0, 1, 0], 0) // {pitch: 0, roll: 3.141592653589793}
 * @example clingPose([0, 0, -1], 0) // {pitch: 1.5707963267948966, roll: 0} (the wall is ahead: nose up, belly to the wall)
 */
export function clingPose(c, yaw) {
  const ahead = -c[0] * Math.sin(yaw) - c[2] * Math.cos(yaw);
  return Math.abs(ahead) > HEAD_ON ? {pitch: Math.sign(ahead) * Math.PI / 2, roll: 0} : {pitch: 0, roll: rollFor(c, yaw)};
}
/** The share of the way ahead (of 1) over which a surface counts as head on. */
const HEAD_ON = 0.7;

/**
 * Pure function. How far the model's position moves so a pose turns the body about the middle of its box, not about its feet.
 *
 * @param {{pitch: number, roll: number}} pose @param {number} yaw @param {number} h - body height
 * @returns {number[]} [dx, dy, dz]
 * @example poseOffset({pitch: 0, roll: 0}, 0, 1) // [0, 0, 0]
 * @example poseOffset({pitch: 0, roll: Math.PI}, 0, 1)[1] // 1 (flipped on the roof: the feet go up by the whole height)
 * @example poseOffset({pitch: Math.PI / 2, roll: 0}, 0, 1)[2] // -0.5 (nose up: the body leans back from the wall)
 */
export function poseOffset({pitch, roll}, yaw, h) {
  const x = -Math.sin(roll) * h / 2, y0 = Math.cos(roll) * h / 2;
  const y = y0 * Math.cos(pitch), z = y0 * Math.sin(pitch);
  return [-(x * Math.cos(yaw) + z * Math.sin(yaw)), h / 2 - y, -(-x * Math.sin(yaw) + z * Math.cos(yaw))];
}

/**
 * Pure function. The thread of a hanging spider: how long it is shown, from the roof to the top of the body.
 *
 * @param {number} top - y of the roof it hangs from @param {number} bodyTop - y of the top of its body
 * @returns {number} length in blocks, never negative
 * @example threadLength(30, 27.5) // 2.5
 * @example threadLength(30, 31) // 0
 */
export const threadLength = (top, bodyTop) => Math.max(0, top - bodyTop);

/** How far (blocks) a spider looks for a wall to climb when its goal is straight above or below it, and how long (s) it keeps the answer. */
const WALL_SEEK = 14, SEEK_KEEP = 3;
/**
 * Query (the answer is kept for SEEK_KEEP seconds, so it does not dither). The direction [x, 0, z] of the nearest wall (rock or silk) within WALL_SEEK blocks along the four horizontal axes at the middle of the body, or null.
 *
 * @param {object} a - an AI step
 */
function wallWay(a) {
  const {m, mobs} = a, b = m.body, S = m.bst;
  if (S.seek && S.seek.until > mobs.time && S.seek.cling === S.cling) return S.seek.dir;
  let best = null, bestAt = WALL_SEEK + 1;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= WALL_SEEK && k < bestAt; k++) {
    if (grippy(mobs.world.getBlock(Math.floor(b.x + dx * k), Math.floor(b.y + b.h / 2), Math.floor(b.z + dz * k)))) { best = [dx, 0, dz]; bestAt = k; break; }
  }
  S.seek = {dir: best, until: mobs.time + SEEK_KEEP, cling: S.cling};
  return best;
}

/** Pure function. The dot product of two vectors. @example dot([1, 2, 3], [4, 5, 6]) // 32 */
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

/** Pure function. A vector scaled to length 1 (the zero vector stays). @example unit([0, 3, 4]) // [0, 0.6, 0.8] */
const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };

/* ---------- surfaces ---------- */

let silkIds = null;
/** Query. The ids of the silk blocks (a spider clings to those as to rock). */
const silk = () => silkIds ??= new Set(SILK_KEYS.map(k => ID[k]));
/** Query. Whether a spider can cling to what a cell holds: rock, silk, or a column that is not loaded yet. */
const grippy = id => id === -1 || (id > 0 && (blocks[id].solid || silk().has(id)));

/**
 * Query. For each of CLING_DIRS, whether a surface touches the body that way. A body inside a silk cell counts as touching on all sides (it hangs in the web).
 *
 * @param {object} world - needs getBlock @param {object} b - the body {x, y, z, w, h}
 * @returns {boolean[]}
 */
export function gripsOf(world, b) {
  const at = (x, y, z) => grippy(world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  const r = b.w / 2 + GRIP_GAP, mid = b.y + b.h / 2;
  if (silk().has(world.getBlock(Math.floor(b.x), Math.floor(mid), Math.floor(b.z)))) return [true, true, true, true, true, true];
  return [at(b.x, b.y - GRIP_GAP, b.z), at(b.x, b.y + b.h + GRIP_GAP, b.z), at(b.x + r, mid, b.z), at(b.x - r, mid, b.z), at(b.x, mid, b.z + r), at(b.x, mid, b.z - r)];
}

/**
 * Command. One step of crawling: sticks to a surface, moves along it toward a point (or holds still), turns onto the next surface at an edge or a wall, falls when it touches nothing.
 * Sets `m.bst.cling` (index into CLING_DIRS) and `m.bst.way` (the way it crawled). Ends with `drive`.
 *
 * @param {object} a - an AI step @param {number[]|null} goal - [x, y, z] it crawls toward, null to hold @param {number} speed - blocks per second
 */
export function crawl(a, goal, speed) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  const grips = gripsOf(mobs.world, b);
  const blocked = (b.hitWall || b.hitCeiling) && S.way && S.cling >= 0 ? turnOnto(grips, S.cling, S.way) : -1;
  const before = S.cling ?? -1, picked = blocked >= 0 ? blocked : pickSurface(grips, before);
  S.lost = picked >= 0 ? 0 : (S.lost ?? 0) + dt;
  const wrapping = picked < 0 && before >= 0 && S.lost < WRAP_TIME; // the surface ended under it (the top of a wall): it swings on round the edge before it falls
  S.cling = wrapping ? before : picked;
  if (S.cling < 0) { S.way = null; return drive(a, {jump: 0}); } // nothing to touch: falls
  const mid = b.y + b.h / 2, pull = wrapping ? WRAP_PULL : ADHERE, way3 = goal && speed ? [goal[0] - b.x, goal[1] - mid, goal[2] - b.z] : null, toGoal = way3 && unit(way3);
  let c = CLING_DIRS[S.cling], t = way3 ? tangent(way3, c) : [0, 0, 0], len = Math.hypot(...t);
  const seeking = way3 && c[1] !== 0 && S.seek?.dir && S.seek.until > mobs.time && S.seek.cling === S.cling; // making for a wall it chose: it keeps to it
  if (seeking) { t = S.seek.dir; len = 1; }
  else if (toGoal && len < ARRIVE) {
    if (Math.abs(dot(way3, c)) < REACHED) t = [0, 0, 0]; // there
    else { // the goal is straight off the surface: it goes round onto a touching surface that leads there; else on the floor or the roof it makes for the nearest wall, on a wall it climbs up or creeps down toward the goal's height
      const turn = wrapping ? -1 : bestTurn(grips, S.cling, toGoal);
      if (turn >= 0) { S.cling = turn; c = CLING_DIRS[turn]; t = tangent(toGoal, c); }
      else t = (c[1] !== 0 && wallWay(a)) || [0, Math.sign(way3[1]) || -1, 0];
    }
    len = Math.hypot(...t);
  }
  const way = len > 1e-6 ? t.map(v => v / len) : [0, 0, 0];
  S.way = len > 1e-6 && speed ? way : null;
  const want = way.map((v, i) => v * speed + c[i] * pull), k = CRAWL_ACCEL * dt;
  b.vx += clamp(want[0] - b.vx, -k, k); b.vy += clamp(want[1] - b.vy, -k, k); b.vz += clamp(want[2] - b.vz, -k, k);
  if (speed && Math.hypot(way[0], way[2]) > 0.2) a.face(heading(way[0], way[2]));
  drive(a, {gravity: 0, jump: 0, step: 0});
  m.speedNow = Math.hypot(b.vx, b.vy, b.vz) * (speed ? 1 : 0);
  return true;
}

/* ---------- the shared AI ---------- */

/** Query. The point of the web's tremor a spider feels (`mobs.silkAlarm`, set by deep/biomes/silk_watch.js), or null. */
export function alarmFor(a, T) {
  const al = a.mobs.silkAlarm, b = a.m.body;
  if (!al || al.until < a.mobs.time || !T.alarmRange) return null;
  return Math.hypot(al.x - b.x, al.y - b.y, al.z - b.z) < T.alarmRange ? al : null;
}

/**
 * Command. One step of a crawling spider. States: "idle" (clings and drifts a little), "chase", "btell" then "bite", "ltell" then "leap" (when it has a leap), "flee" (up the wall after a bite).
 *
 * @param {object} a - an AI step @param {typeof SPIDER.giant_spider} T - its numbers @param {string} tag - the kind (for the death card)
 */
export function spiderAi(a, T, tag) {
  const {m, dt, toP, mobs} = a, b = m.body, S = m.bst, p = a.ctx.player, mid = b.y + b.h / 2;
  const prey = [p.x, p.y + 1, p.z], seen = a.dist < T.sight && !p.dead, alarm = alarmFor(a, T);
  S.leapT = (S.leapT ?? 0) - dt;
  if (m.state === "btell") {
    a.face(toP); crawl(a, null, 0);
    if (m.timer <= 0) {
      say(a, "foe_lunge");
      if (touching(a, b.w / 2 + T.bite.reach + 0.4, 2)) hurtPlayer(a, T.bite.damage * power(m), T.bite.knock, tag);
      go(m, "flee", FLEE_TIME);
    }
    return true;
  }
  if (m.state === "ltell") {
    a.face(toP); crawl(a, null, 0);
    if (m.timer <= 0) {
      const L = T.leap, d = [prey[0] - b.x, prey[1] - mid, prey[2] - b.z], len = Math.hypot(...d) || 1;
      b.vx = d[0] / len * L.speed; b.vz = d[2] / len * L.speed; b.vy = d[1] / len * L.speed + L.up; b.onGround = false; S.cling = -1; S.hit = false;
      go(m, "leap", L.time); say(a, "foe_lunge"); S.leapT = L.every;
    }
    return true;
  }
  if (m.state === "leap") {
    if (!S.hit && touching(a, b.w / 2 + 0.8, 2.2)) { S.hit = true; hurtPlayer(a, T.leap.damage * power(m), T.bite.knock, tag); }
    const landed = m.timer < T.leap.time - 0.25 && (b.onGround || b.hitWall || b.hitCeiling);
    if (m.timer <= 0 || landed) { go(m, "flee", FLEE_TIME); S.cling = -1; }
    return drive(a, {jump: 0});
  }
  if (m.state === "flee") {
    const away = heading(p.x - b.x, p.z - b.z) + Math.PI;
    crawl(a, [b.x - Math.sin(away) * FLEE_FAR, b.y + FLEE_FAR, b.z - Math.cos(away) * FLEE_FAR], T.hunt);
    if (m.timer <= 0) go(m, "idle", 0.5);
    return true;
  }
  if (seen || m.provoked > 0) {
    m.state = "chase";
    if (touching(a, b.w / 2 + T.bite.reach, 1.6) && m.cooldown <= 0) { m.cooldown = T.bite.rest; go(m, "btell", T.bite.tell); warn(m, T.bite.tell); say(a, "foe_hiss"); return crawl(a, null, 0); }
    const L = T.leap;
    if (L && a.dist > L.min && a.dist < L.max && S.leapT <= 0 && m.cooldown <= 0 && Math.abs(p.y - b.y) < 6) { go(m, "ltell", L.tell); warn(m, L.tell); say(a, "foe_hiss"); return crawl(a, null, 0); }
    return crawl(a, prey, T.hunt);
  }
  if (alarm) { m.state = "chase"; return crawl(a, [alarm.x, alarm.y, alarm.z], T.hunt * 0.8); }
  if (m.state === "chase") go(m, "idle", 1);
  return wanderOn(a, T);
}

/** Command. Idle: clings still, now and then walks a few blocks along its surface toward a point near its home. */
function wanderOn(a, T) {
  const {m} = a, b = m.body, S = m.bst;
  if (m.timer <= 0) {
    if (m.state === "walk") go(m, "idle", 2 + Math.random() * 4);
    else { go(m, "walk", 1.5 + Math.random() * 2.5); const t = Math.random() * 2 * Math.PI, r = 3 + Math.random() * 5; S.stroll = [b.x + Math.cos(t) * r, b.y + (Math.random() - 0.5) * 6, b.z + Math.sin(t) * r]; }
  }
  return crawl(a, m.state === "walk" ? S.stroll : null, T.hunt * 0.3);
}

/* ---------- the model ---------- */

/**
 * Pure function. The parts of a spider, scaled by `k` (1 is about a hand-sized body of 0.9 blocks across). Eight legs of two segments, a thorax, an abdomen with a mark, a head with fangs and eyes.
 *
 * @param {number} k - scale @param {{body: string, mark: string, leg: string}} look @param {boolean} [thread] - adds a thread above the body (scaled in `animSpider`)
 * @returns {object[]} parts, parent first
 * @example spiderParts(1, {body: "#000", mark: "#fff", leg: "#111"}).filter(p => p.name.startsWith("leg")).length // 8
 */
export function spiderParts(k, {body, mark, leg}, thread = false) {
  const S = v => v.map(x => x * k);
  return [
    blk("thorax", "root", S([0.8, 0.45, 0.8]), S([0, 1.1, -0.2]), body),
    blk("abdomen", "thorax", S([1.1, 0.8, 1.3]), S([0, 0.1, 0.95]), body),
    deco("mark", "abdomen", S([0.5, 0.06, 0.8]), S([0, 0.4, 0]), mark),
    blk("head", "thorax", S([0.55, 0.38, 0.4]), S([0, 0, -0.58]), body),
    ...pair("eye", "head", S([0.1, 0.1, 0.06]), S([0.13, 0.08, -0.21]), EYE, {glow: true}), ...pair("eyeB", "head", S([0.07, 0.07, 0.06]), S([0.24, 0, -0.21]), EYE, {glow: true}),
    ...pair("eyeC", "head", S([0.05, 0.05, 0.05]), S([0.06, 0.18, -0.2]), EYE, {glow: true}),
    ...pair("fang", "head", S([0.08, 0.28, 0.08]), S([0.12, -0.3, -0.18]), FANG),
    ...LEGS.flatMap(([s, z], i) => [limb(`leg${i}`, "thorax", S([0.1, 0.8, 0.1]), S([s * 0.45, 0.1, z * 0.7]), leg), limb(`shin${i}`, `leg${i}`, S([0.08, 0.8, 0.08]), S([0, -0.78, 0]), leg)]),
    ...(thread ? [stalk("thread", "thorax", [0.05, 1, 0.05], S([0, 0.2, 0]), mark)] : []),
  ];
}
/** The legs: [side (x), z along the body]. Odd ones swing the other way. */
const LEGS = [[-1, -0.55], [-1, -0.2], [-1, 0.2], [-1, 0.55], [1, -0.55], [1, -0.2], [1, 0.2], [1, 0.55]];
/** The states in which a spider winds up (legs rise) and in which it is in the air (legs splay): its own and the matron's (lairs.js keeperAi). */
const WINDING = new Set(["btell", "ltell", "tell", "stell"]), AIRBORNE = new Set(["leap", "lunge"]);
/** Splay of the upper leg and bend of the shin (radians): the foot lands about straight under the knee. */
const SPLAY = 1.1, BEND = 0.85;

/**
 * Command. Poses a spider: legs walk in two sets, rise when it winds up a bite or a leap, splay in the air; the body turns belly to the surface it clings to.
 *
 * @param {object} m - the mob @param {{set: Function, g: object}} pose
 */
export function animSpider(m, {set, g}) {
  const wind = WINDING.has(m.state) ? -1.1 : AIRBORNE.has(m.state) ? 1 : 0, s = Math.sin(m.phase * 1.6) * Math.min(0.7, m.speedNow * 0.25);
  LEGS.forEach(([side], i) => {
    const swing = (i % 2 ? 1 : -1) * s * (wind ? 0 : 1), up = wind ? wind * 0.5 : 0;
    set(`leg${i}`, swing + up, 0, side * (SPLAY + (wind ? 0.3 : 0))); set(`shin${i}`, 0, 0, -side * BEND);
  });
  const c = m.bst?.cling >= 0 ? CLING_DIRS[m.bst.cling] : null;
  if (!c || c[1] < 0) return;
  const pose = clingPose(c, m.yaw), [dx, dy, dz] = poseOffset(pose, m.yaw, m.body.h);
  g.rotation.x = pose.pitch; g.rotation.z = pose.roll; g.position.x += dx; g.position.y += dy; g.position.z += dz;
}

/* ---------- the kinds ---------- */

const spiderling = entry("spiderling", {
  def: {name: "Spiderling", note: "A hand-sized spider from an egg sac. They come in swarms.", size: [0.5, 0.3], health: 4, speed: SPIDER.spiderling.hunt, hostile: true, danger: 2, cap: 16, weight: 0.3,
    blood: [0.35, 0.4, 0.25], drops: [["string", 0, 1, 0.4]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => spiderParts(0.34, {body: DUSKY, mark: PALE, leg: DUSKY}),
  ai: a => spiderAi(a, SPIDER.spiderling, "spiderling"),
  anim: animSpider,
});

const giant_spider = entry("giant_spider", {
  def: {name: "Giant Spider", note: "A dog-sized spider. It climbs walls and roofs and leaps.", size: [1.2, 0.8], health: 26, speed: SPIDER.giant_spider.hunt, hostile: true, danger: 3, cap: 5, weight: 0.3, herd: [1, 2],
    blood: [0.4, 0.5, 0.3], drops: [["string", 2, 4, 1], ["bone", 0, 2, 0.3]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => spiderParts(0.72, {body: SPIDER_BODY, mark: SILK_MARK, leg: BROWN}),
  ai: a => spiderAi(a, SPIDER.giant_spider, "giant_spider"),
  anim: animSpider,
});

/** Query. The y of the roof over a point: the bottom of the first rock cell above it, within DROPPER.longest + 6 blocks; null when none. */
function roofAbove(world, x, y, z) {
  for (let up = 0; up < DROPPER.longest + 6; up++) if (world.getBlock(Math.floor(x), Math.floor(y) + up, Math.floor(z)) > 0 && blocks[world.getBlock(Math.floor(x), Math.floor(y) + up, Math.floor(z))].solid) return Math.floor(y) + up;
  return null;
}

/**
 * Command. One step of a thread spider. States: "hang" (on its short thread, swaying), "drop" (falls on the thread to your height), "hold" (bites once, waits at the bottom), "climb" (back up).
 * It never leaves its thread; a body with no roof above it just hangs where it was made.
 */
export function dropperAi(a) {
  const {m, dt, mobs, toP} = a, b = m.body, S = m.bst, p = a.ctx.player, D = DROPPER;
  S.top ??= roofAbove(mobs.world, b.x, b.y + b.h, b.z) ?? b.y + b.h + D.hang;
  S.rest ??= S.top - b.h - D.hang;
  S.again = (S.again ?? 0) - dt;
  const under = !p.dead && a.dist < D.radius && p.y < b.y + 1 && p.y > S.top - D.longest;
  const sway = Math.sin(m.age * 1.3 + m.id) * 0.2;
  b.vx = b.vz = 0;
  if (m.state === "drop") {
    const floor = Math.max(p.y - 0.2, S.top - b.h - D.longest);
    b.vy = -D.fall; b.vx = -Math.sin(toP) * 1.2; b.vz = -Math.cos(toP) * 1.2;
    if (b.y <= floor || b.onGround) { b.vy = 0; go(m, "hold", D.hold); S.hit = false; }
  } else if (m.state === "hold") {
    b.vy = 0;
    if (!S.hit && touching(a, b.w / 2 + D.bite, 2.2)) { S.hit = true; say(a, "foe_lunge"); hurtPlayer(a, D.damage * power(m), D.knock, "thread_spider"); }
    if (m.timer <= 0) go(m, "climb", 30);
  } else if (m.state === "climb") {
    b.vy = D.rise;
    if (b.y >= S.rest) { go(m, "hang", 1); S.again = D.again; }
  } else {
    if (m.state !== "hang") go(m, "hang", 1);
    b.vy += ((S.rest + sway - b.y) * 3 - b.vy) * Math.min(1, dt * 4);
    if (under && S.again <= 0 && a.dist < D.sight) { go(m, "drop", 4); warn(m, 0.3); say(a, "foe_hiss"); }
  }
  return drive(a, {gravity: 0, jump: 0, step: 0});
}

const thread_spider = entry("thread_spider", {
  def: {name: "Thread Spider", note: "Hangs on a roof thread. Drops on you when you walk under.", size: [0.9, 0.6], health: 14, speed: 0, hostile: true, danger: 3, cap: 8, weight: 0.2,
    blood: [0.4, 0.5, 0.3], drops: [["string", 1, 3, 1]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => spiderParts(0.5, {body: SPIDER_BODY, mark: SILK_MARK, leg: BROWN}, true),
  ai: dropperAi,
  /** Command. The same legs; the thread is stretched from the roof to the body. */
  anim(m, pose) {
    animSpider(m, pose);
    const thread = pose.P?.thread;
    if (thread && m.bst?.top !== undefined) thread.scale.y = threadLength(m.bst.top, m.body.y + m.body.h * 1.4);
  },
});

export const SPIDER_KINDS = {spiderling, giant_spider, thread_spider};
