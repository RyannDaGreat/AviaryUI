/**
 * Severe storms: the supercell (a severe thunderstorm) and the tornado under it. Pure functions of (world seed, weather clock, the biome map), so every player
 * sees the same storm and nothing needs saving; the sky can ask about a storm far away.
 *
 * THE RULE (owner R305): severe weather stays in the biomes that fit it. Storm country is Clover Flats and Tawny Plains (`STORM_COUNTRY`: open, flat, grassy land).
 * A storm is only born where its own biome fits, and it is dead from the moment the ground under or around it is not storm country: the supercell needs its core
 * (`SUPER_PROBE` blocks around its centre) inside storm country, the tornado its whole reach plus the distance it can travel between two checks. So a tornado can
 * never touch, pull or be seen to stand in another biome: it ropes out before the edge. This is decided once per storm by walking its straight path (`trackEnds`).
 *
 * Time is cut into slots of SLOT seconds. Each map cell (CELL blocks) may start at most one storm per slot, at a hashed time and place; a storm lives at most
 * LIFE[1] seconds from its start, which is short enough to end inside its slot, so only the current slot is ever asked.
 *
 * A storm: {id, x0, z0, vx, vz, t0, life, tornado: null | {born, life, intensity}}. `evaluate` turns it into what exists at a time.
 */
import {hash3, rand01, smoothstep, lerp} from "../noise.js";
import {BIOME} from "../biomes.js";

/** The biomes severe storms belong to (open flat grass country). Every other biome has none. */
export const STORM_COUNTRY = [BIOME.FLATS, BIOME.SAVANNA];

/** Slot length in seconds (1.7 game days), cell size in blocks, the chance a cell starts a storm in a slot. A cell with no room for one has none, so storms are rare where the biomes are patchy and common in a wide plain. */
const SLOT = 1200, CELL = 1600, CHANCE = 0.4;
/** A storm starts this many seconds into its slot at the latest; a life of at most LIFE[1] then ends inside the slot (START_SPREAD + LIFE[1] <= SLOT). */
const START_SPREAD = 480;
/** Life of a supercell in seconds (range), and its speed in blocks per second (range). The drift of the clouds is 2.6; a storm cell is slower. */
const LIFE = [420, 700], SPEED = [0.6, 1.3];
/** The supercell: radius of its rain and cloud in blocks, the radius around its centre that must be storm country, seconds to build up and to die away. */
export const SUPER_RADIUS = 260;
const SUPER_PROBE = 40, BUILD = 45, DIE = 60;
/** Chance a supercell drops a tornado; when (share of the storm's life) it is born, how long it lives in seconds (range); seconds to reach the ground and to rope out. */
const TORNADO_CHANCE = 0.6, BORN_SHARE = [0.1, 0.3], TORNADO_LIFE = [150, 330], FORM = 25, ROPE = 40;
/** The tornado stands this many blocks behind the supercell's centre (the rear flank), against its motion. */
const REAR = 50;
/** Tornado size: core radius (blocks) at low and high intensity, and the reach (outer band) as a multiple of the core. */
const CORE = [6, 18], REACH_PER_CORE = 2.5;
/** Seconds between two checks of the path for biome (the storm moves at most SPEED[1] * PATH_STEP blocks between them). */
const PATH_STEP = 12;
/** The probes of `holds`: rings at these shares of the radius, and the distance between two probes on a ring in blocks (patches of another biome are tens of blocks wide, so the spacing is small for the tornado and wide for the cloud). */
const PROBE_RINGS = [1, 0.75, 0.5, 0.25], TORNADO_SPACING = 6, CLOUD_SPACING = 40;
/** A map cell tries this many places for its storm in a slot and takes the first one where the storm can stand: the biomes are patchy (a few percent of the land has room), so one try would make storms almost never. Each try is one biome lookup unless the origin is storm country. */
const CANDIDATES = 48;
/** The path check is memoised by storm id, per biome map: cleared when it holds this many, only to bound the memory (a long trip makes new storms all the time). */
const MEMO_MAX = 4096;
/** Hash salts. */
const SALT = {on: 0x57a1, x: 0x57a2, z: 0x57a3, start: 0x57a4, life: 0x57a5, dir: 0x57a6, speed: 0x57a7, tornado: 0x57a8, born: 0x57a9, tlife: 0x57aa, power: 0x57ab};

/** Pure function. Whether a biome id is storm country. @example fitsStorm(BIOME.FLATS) // true  @example fitsStorm(BIOME.DUNES) // false */
export const fitsStorm = biome => STORM_COUNTRY.includes(biome);

/** Pure function. A value in [lo, hi] from a hash in [0, 1). @example span([10, 20], 0.5) // 15 */
const span = ([lo, hi], u) => lo + (hi - lo) * u;

/**
 * Pure function. The reach of a tornado (blocks): the distance out to which it pulls.
 *
 * @param {number} intensity - 0..1 (0 is the weakest, a small rope; 1 the biggest)
 * @returns {number}
 *
 * @example tornadoReach(0) // 24
 * @example tornadoReach(1) // 78
 */
export const tornadoReach = intensity => lerp(CORE[0], CORE[1], intensity) * REACH_PER_CORE;

/**
 * Query (calls `biomeAt`). Whether storm country holds around a point: the centre and rings of probes at PROBE_RINGS of `radius`, `spacing` blocks apart on a ring.
 *
 * @param {(x: number, z: number) => number} biomeAt - the world's biome map
 * @param {number} x @param {number} z @param {number} radius @param {number} [spacing] - blocks between probes on a ring
 * @returns {boolean}
 *
 * @example holds(() => BIOME.FLATS, 0, 0, 50) // true
 * @example holds((x) => x > 10 ? BIOME.DUNES : BIOME.FLATS, 0, 0, 50) // false (the east side is dunes)
 */
export function holds(biomeAt, x, z, radius, spacing = TORNADO_SPACING) {
  if (!fitsStorm(biomeAt(x, z))) return false;
  for (const share of PROBE_RINGS) {
    const r = radius * share, n = Math.max(8, Math.ceil(2 * Math.PI * r / spacing));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if (!fitsStorm(biomeAt(x + Math.cos(a) * r, z + Math.sin(a) * r))) return false; }
  }
  return true;
}

/**
 * Pure function. Where the supercell's centre is at a time (a straight path).
 *
 * @param {{x0: number, z0: number, vx: number, vz: number, t0: number}} s
 * @param {number} t
 * @returns {number[]} [x, z]
 *
 * @example centreAt({x0: 0, z0: 0, vx: 1, vz: 2, t0: 10}, 20) // [10, 20]
 */
export const centreAt = (s, t) => [s.x0 + s.vx * (t - s.t0), s.z0 + s.vz * (t - s.t0)];

/**
 * Pure function. Where a tornado of the storm stands at a time: the rear flank of the supercell.
 *
 * @example tornadoAt({x0: 0, z0: 0, vx: 3, vz: 4, t0: 0}, 0) // [-30, -40]
 */
export function tornadoAt(s, t) {
  const [x, z] = centreAt(s, t), speed = Math.hypot(s.vx, s.vz) || 1;
  return [x - s.vx / speed * REAR, z - s.vz / speed * REAR];
}

/** Memos of `trackEnds`, one per biome map function (the answer depends on the map, so two maps never share). */
const memos = new WeakMap();

/**
 * Query (memoised per `biomeAt` function, calls `biomeAt`). The storm a cell really has in a slot: the first of its CANDIDATES places where the storm stands in storm country
 * for at least the time it needs to build up (and, when it is to have a tornado, where the tornado can form), or null (the hash says none, or no place does).
 *
 * @param {number} seed @param {number} cx @param {number} cz @param {number} slot
 * @param {(x: number, z: number) => number} biomeAt
 * @returns {object|null}
 *
 * @example cellPick(1, 0, 0, 0, () => BIOME.DUNES) // null
 */
export function cellPick(seed, cx, cz, slot, biomeAt) {
  if (!memos.has(biomeAt)) memos.set(biomeAt, new Map());
  const memo = memos.get(biomeAt), key = `cell:${seed}:${cx}:${cz}:${slot}`;
  if (memo.has(key)) return memo.get(key);
  let pick = null;
  if (cellStorm(seed, cx, cz, slot, 0)) for (let k = 0; k < CANDIDATES && !pick; k++) {
    const s = cellStorm(seed, cx, cz, slot, k);
    if (!fitsStorm(biomeAt(s.x0, s.z0))) continue;
    const ends = trackEnds(s, biomeAt);
    if (ends.end - s.t0 >= BUILD && (!s.tornado || ends.tornadoEnd !== null)) pick = s; // a storm that is to have a tornado takes a place where the tornado can form
  }
  if (memo.size >= MEMO_MAX) memo.clear();
  memo.set(key, pick);
  return pick;
}

/**
 * Query (memoised per `biomeAt` function, calls `biomeAt`). When a storm dies: walks its straight path every PATH_STEP seconds. The supercell dies when its core is not storm country any more;
 * the tornado when its whole reach (plus the distance it may move before the next check, plus the pull of the storm) is not. A storm whose first step is outside is dead
 * at birth (`end` = t0).
 *
 * @param {object} s - a storm (see the file header)
 * @param {(x: number, z: number) => number} biomeAt
 * @returns {{end: number, tornadoEnd: number|null}} absolute times on the weather clock; tornadoEnd null for no tornado (or one that never formed)
 *
 * @example trackEnds({id: "a", x0: 0, z0: 0, vx: 0, vz: 0, t0: 0, life: 300, tornado: null}, () => BIOME.FLATS).end // 300
 * @example trackEnds({id: "b", x0: 0, z0: 0, vx: 1, vz: 0, t0: 0, life: 600, tornado: null}, x => x > 100 ? BIOME.DUNES : BIOME.FLATS).end < 400 // true (it dies as the east edge nears)
 */
export function trackEnds(s, biomeAt) {
  if (!memos.has(biomeAt)) memos.set(biomeAt, new Map());
  const memo = memos.get(biomeAt);
  if (memo.has(s.id)) return memo.get(s.id);
  if (memo.size >= MEMO_MAX) memo.clear();
  let end = s.t0 + s.life, tornadoEnd = null;
  const tornadoStart = s.tornado ? s.t0 + s.tornado.born : Infinity, tornadoLife = s.tornado ? s.tornado.life : 0;
  const speed = Math.hypot(s.vx, s.vz), tornadoReachNow = s.tornado ? tornadoReach(s.tornado.intensity) + speed * PATH_STEP : 0;
  let tornadoOpen = s.tornado ? tornadoStart + tornadoLife : null;
  for (let t = s.t0; t <= end; t += PATH_STEP) {
    const [cx, cz] = centreAt(s, t);
    if (!holds(biomeAt, cx, cz, SUPER_PROBE + speed * PATH_STEP, CLOUD_SPACING)) { end = t; break; }
    if (s.tornado && t >= tornadoStart - PATH_STEP && t <= tornadoOpen) {
      const [tx, tz] = tornadoAt(s, t);
      if (!holds(biomeAt, tx, tz, tornadoReachNow)) tornadoOpen = Math.min(tornadoOpen, t);
    }
  }
  if (s.tornado) tornadoEnd = Math.max(tornadoStart, Math.min(tornadoOpen, end));
  const out = {end, tornadoEnd: s.tornado && tornadoEnd > tornadoStart ? tornadoEnd : null};
  memo.set(s.id, out);
  return out;
}

/**
 * Pure function. The storm a map cell starts in a slot, or null (the hash says none, or the origin is not storm country: checked by the caller through `trackEnds`).
 *
 * @param {number} seed - uint32 world seed
 * @param {number} cx @param {number} cz - the cell
 * @param {number} slot - floor(t / SLOT)
 * @param {number} [k] - which place of the cell to try (0..CANDIDATES - 1): the storm is the same, only its starting place differs
 * @returns {object|null} a storm (see the file header)
 *
 * @example cellStorm(7, 0, 0, 0) === null || cellStorm(7, 0, 0, 0).life > 0 // true
 * @example JSON.stringify(cellStorm(7, 3, 4, 5)) === JSON.stringify(cellStorm(7, 3, 4, 5)) // true (the same every time)
 */
export function cellStorm(seed, cx, cz, slot, k = 0) {
  const h = salt => rand01(hash3(seed, cx * 73856093 + salt, cz * 19349663 + slot * 83492791, salt));
  const place = salt => rand01(hash3(seed, cx * 73856093 + salt + k * 7919, cz * 19349663 + slot * 83492791, salt + k));
  if (h(SALT.on) >= CHANCE) return null;
  const life = span(LIFE, h(SALT.life)), heading = h(SALT.dir) * Math.PI * 2, speed = span(SPEED, h(SALT.speed));
  const tornado = h(SALT.tornado) < TORNADO_CHANCE
    ? {born: life * span(BORN_SHARE, h(SALT.born)), life: span(TORNADO_LIFE, h(SALT.tlife)), intensity: h(SALT.power)} : null;
  return {id: `${seed}:${cx}:${cz}:${slot}:${k}`, x0: (cx + place(SALT.x)) * CELL, z0: (cz + place(SALT.z)) * CELL, vx: Math.cos(heading) * speed, vz: Math.sin(heading) * speed,
    t0: slot * SLOT + h(SALT.start) * START_SPREAD, life, tornado};
}

/**
 * Pure function. What exists of a storm at a time, given when it dies: null before it starts and after it ends.
 *
 * @param {object} s - a storm
 * @param {number} t - weather clock, seconds
 * @param {{end: number, tornadoEnd: number|null}} ends - `trackEnds`
 * @returns {null|{id: string, x: number, z: number, vx: number, vz: number, radius: number, strength: number, age: number, tornado: null|{id: string, x: number, z: number, radius: number, reach: number, strength: number, intensity: number, phase: string}}}
 *   strength 0..1 (builds over BUILD seconds, dies away over DIE); tornado strength 0..1 (reaches the ground over FORM seconds, ropes out over ROPE)
 *
 * @example const s = {id: "a", x0: 0, z0: 0, vx: 0, vz: 0, t0: 0, life: 600, tornado: {born: 200, life: 200, intensity: 1}};
 * evaluate(s, 300, {end: 600, tornadoEnd: 400}).tornado.phase // "on the ground"
 * @example evaluate({id: "a", x0: 0, z0: 0, vx: 0, vz: 0, t0: 0, life: 600, tornado: null}, 700, {end: 600, tornadoEnd: null}) // null
 */
export function evaluate(s, t, ends) {
  if (t < s.t0 || t >= ends.end) return null;
  const age = t - s.t0, [x, z] = centreAt(s, t);
  const strength = smoothstep(0, BUILD, age) * (1 - smoothstep(ends.end - s.t0 - DIE, ends.end - s.t0, age));
  let tornado = null;
  if (s.tornado && ends.tornadoEnd !== null) {
    const from = s.t0 + s.tornado.born, to = ends.tornadoEnd;
    if (t >= from && t < to) {
      const a = t - from, left = to - t, [tx, tz] = tornadoAt(s, t);
      const power = smoothstep(0, FORM, a) * (1 - smoothstep(ROPE, 0, left)), intensity = s.tornado.intensity;
      tornado = {id: `${s.id}:tornado`, x: tx, z: tz, radius: lerp(CORE[0], CORE[1], intensity), reach: tornadoReach(intensity), strength: power, intensity, phase: a < FORM ? "forming" : left < ROPE ? "roping out" : "on the ground"};
    }
  }
  return {id: s.id, x, z, vx: s.vx, vz: s.vz, radius: SUPER_RADIUS, strength, age, tornado};
}

/**
 * Query (calls `biomeAt`). The storms alive within `radius` blocks of a point at a time: the ones the map cells start, and the staged ones (a demo or a command).
 *
 * @param {number} seed @param {number} t - weather clock @param {number} x @param {number} z
 * @param {number} radius - blocks
 * @param {(x: number, z: number) => number} biomeAt
 * @param {object[]} [staged] - storms made by hand (`stageStorm`)
 * @returns {object[]} `evaluate` results, nearest first
 *
 * @param {boolean} [natural] - false for a world whose storms are all made by hand (the Frontier: only the sim's own tornado hazard makes one)
 * @example stormsNear(1, 0, 0, 0, 2000, () => BIOME.DUNES).length // 0 (no storm country, no storms)
 */
export function stormsNear(seed, t, x, z, radius, biomeAt, staged = [], natural = true) {
  const slot = Math.floor(t / SLOT), travel = LIFE[1] * SPEED[1], pad = radius + travel + SUPER_RADIUS;
  const out = [];
  const take = s => {
    const e = evaluate(s, t, trackEnds(s, biomeAt));
    if (e && Math.hypot(e.x - x, e.z - z) <= radius + SUPER_RADIUS) out.push(e);
  };
  for (let cz = Math.floor((z - pad) / CELL); natural && cz <= Math.floor((z + pad) / CELL); cz++) {
    for (let cx = Math.floor((x - pad) / CELL); cx <= Math.floor((x + pad) / CELL); cx++) { const s = cellPick(seed, cx, cz, slot, biomeAt); if (s) take(s); }
  }
  for (const s of staged) take(s);
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}

/** A staged tornado that lives at least this many seconds inside storm country is taken at once; else the longest one is. It is a preference, not a limit. */
export const WORTH_SEEING = 120;

/**
 * Query (calls `biomeAt`). Plans a storm made by hand for a demo or a command, near a point: it tries a ring of headings, nearest the way the player faces first, and takes the first
 * whose tornado (or storm) lives WORTH_SEEING seconds inside storm country, else the longest. It starts `distance` blocks away and passes the point at `miss` blocks (a tornado is
 * small: it has to be near to be felt).
 *
 * @param {{x: number, z: number, facing: number, t: number, tornado: boolean, intensity?: number, distance?: number, miss?: number}} o - facing: radians, 0 is +x, the way the player looks
 * @param {(x: number, z: number) => number} biomeAt
 * @returns {{storm: object, lasts: number}|null} the storm and the seconds it can be seen; null when there is no room (the point is not storm country, or too near its edge)
 *
 * @example planStorm({x: 0, z: 0, facing: 0, t: 0, tornado: true}, () => BIOME.FLATS).storm.tornado.intensity // 0.7
 * @example planStorm({x: 0, z: 0, facing: 0, t: 0, tornado: true}, () => BIOME.DUNES) // null
 */
export function planStorm({x, z, facing, t, tornado, intensity = 0.7, distance = 130, miss = 18}, biomeAt) {
  const speed = SPEED[1], headings = 16, life = LIFE[1], formAfter = 20, tornadoLife = TORNADO_LIFE[1];
  let best = null;
  for (let i = 0; i < headings; i++) {
    const turn = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI * 2 / headings, a = facing + turn;
    const x0 = x + Math.cos(a) * distance, z0 = z + Math.sin(a) * distance;
    const px = x + Math.cos(a + Math.PI / 2) * miss, pz = z + Math.sin(a + Math.PI / 2) * miss, d = Math.hypot(px - x0, pz - z0);
    const s = {id: `staged:${Math.round(x0)}:${Math.round(z0)}:${Math.round(t)}:${i}`, x0, z0, vx: (px - x0) / d * speed, vz: (pz - z0) / d * speed, t0: t, life,
      tornado: tornado ? {born: formAfter, life: tornadoLife, intensity} : null};
    const ends = trackEnds(s, biomeAt), lasts = tornado ? (ends.tornadoEnd ?? s.t0) - s.t0 - formAfter : ends.end - s.t0;
    if (lasts >= WORTH_SEEING) return {storm: s, lasts}; // the first heading (nearest to the way the player faces) that gives a tornado worth the trip
    if (!best || lasts > best.lasts) best = {storm: s, lasts};
  }
  return best && best.lasts >= PATH_STEP * 2 ? best : null; // under two checks of the path there is nothing to see
}

/**
 * Query (calls `biomeAt`). `planStorm`, but a storm with no room is an error: a demo or a command that cannot be honoured says so.
 *
 * @param {object} o - as `planStorm` @param {(x: number, z: number) => number} biomeAt
 * @returns {object} a storm
 * @throws {Error} when there is no room
 *
 * @example stageStorm({x: 0, z: 0, facing: 0, t: 0, tornado: false}, () => BIOME.FLATS).tornado // null (a supercell without a tornado)
 */
export function stageStorm(o, biomeAt) {
  const plan = planStorm(o, biomeAt);
  if (!plan) throw new Error(`storm: no room for ${o.tornado ? "a tornado" : "a storm"} here: storms stay in storm country (Clover Flats and Tawny Plains), and this spot is not inside a big enough stretch of it`);
  return plan.storm;
}

/**
 * Pure function. The wind a tornado blows at a point, in blocks per second: a swirl around the axis (counterclockwise seen from above), a pull in, and a lift in the core
 * that fades with height. A Rankine vortex: the speed rises linearly to the core radius and falls off as 1/distance outside, then fades to nothing at the reach.
 *
 * @param {{x: number, z: number, radius: number, reach: number, strength: number, intensity: number}} tor - an `evaluate` tornado
 * @param {number} x @param {number} y @param {number} z - the point; y is its height above the ground under it
 * @returns {number[]} [vx, vy, vz] blocks per second (all 0 beyond the reach)
 *
 * @example tornadoWind({x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, 20, 0, 0)[2] > 0 // true (east of the axis the swirl goes +z)
 * @example tornadoWind({x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, 10, 5, 0)[1] > 10 // true (lift in the core)
 * @example tornadoWind({x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, 80, 0, 0) // [0, 0, 0] (beyond the reach)
 */
export function tornadoWind(tor, x, y, z) {
  const dx = x - tor.x, dz = z - tor.z, d = Math.hypot(dx, dz);
  if (d >= tor.reach) return [0, 0, 0];
  const profile = (d <= tor.radius ? d / tor.radius : tor.radius / d) * smoothstep(tor.reach, tor.reach * REACH_FADE_FROM, d);
  const swirl = lerp(SWIRL[0], SWIRL[1], tor.intensity) * tor.strength * profile, inflow = INFLOW * swirl;
  const ux = d > 1e-6 ? dx / d : 0, uz = d > 1e-6 ? dz / d : 0;
  const top = lerp(LIFT_TOP[0], LIFT_TOP[1], tor.intensity);
  const lift = lerp(LIFT[0], LIFT[1], tor.intensity) * tor.strength * (1 - smoothstep(tor.radius * 0.6, tor.radius * 1.8, d)) * (1 - smoothstep(top * 0.6, top, y));
  return [-uz * swirl - ux * inflow, lift, ux * swirl - uz * inflow];
}
/**
 * Query (calls `biomeAt`). The wind of a tornado at a point, ZERO when the point itself is not storm country. This is the last guard of the rule: however a patch of another
 * biome slipped between the probes of `holds`, nothing standing on it is ever touched.
 *
 * @param {object} tor - an `evaluate` tornado @param {number} x @param {number} y @param {number} z - as `tornadoWind`
 * @param {(x: number, z: number) => number} biomeAt
 * @returns {number[]} [vx, vy, vz]
 *
 * @example tornadoWindIn({x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, 20, 0, 0, () => BIOME.DUNES) // [0, 0, 0]
 * @example tornadoWindIn({x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, 20, 0, 0, () => BIOME.FLATS)[2] > 0 // true
 */
export const tornadoWindIn = (tor, x, y, z, biomeAt) => fitsStorm(biomeAt(x, z)) ? tornadoWind(tor, x, y, z) : [0, 0, 0];

/** Wind speed (blocks per second) of the swirl at its fastest, at low and at high intensity (a player runs at 5); the pull-in as a share of the swirl; the lift in the core (blocks per second, gravity is 30); the height in blocks above the ground the lift is gone by; the swirl fades over the outer share of the reach. */
const SWIRL = [12, 40], INFLOW = 0.4, LIFT = [10, 24], LIFT_TOP = [40, 110], REACH_FADE_FROM = 0.75;

/**
 * Pure function. How strongly the tornado's wind shows in the weather wind at a distance from it (0..1, added to the weather's wind so the plants, the clouds and the
 * wind sound follow): full at the core, none a few reaches away. The wind sound follows the weather wind and has its own ceiling (sound/windlevel.js), so a tornado
 * is never louder than a gale.
 *
 * @param {{strength: number, reach: number}} tor @param {number} distance - from the axis, blocks
 * @returns {number} 0..1
 *
 * @example tornadoGale({strength: 1, reach: 60}, 0) // 1
 * @example tornadoGale({strength: 1, reach: 60}, 400) // 0
 */
export const tornadoGale = (tor, distance) => tor.strength * (1 - smoothstep(tor.reach * 0.5, tor.reach * GALE_REACHES, distance));
/** The tornado's wind reaches into the weather wind this many reaches out. */
const GALE_REACHES = 5;
