/**
 * The weather model: pure functions. Weather is a slow moving map, not a global switch. A field of "moisture" drifts across the world on the
 * wind (fronts), and the climate of the place decides what that moisture becomes: rain in mild country, snow where it is cold, drizzle over
 * the harbour, dust instead of rain in the dunes. Everything is a function of (seed, x, z, time), so it is the same for every player and
 * can be asked about places far from the camera (the sky draws storms on the horizon from it).
 *
 * Fields, all 0..1 unless noted:
 *   cover   cloud cover          rain  liquid rain intensity     snow  snowfall intensity     sand  dust storm intensity
 *   fog     morning mist         charge  how much lightning the cloud holds     wind  wind speed     windX, windZ  unit wind direction
 * The kind (clear, cloudy, drizzle, light rain, heavy rain, thunderstorm, snow, blizzard, fog, sandstorm) is a label made from the fields.
 */
import {hash3, rand01, smoothstep, clamp, lerp} from "../noise.js";
import {BIOME} from "../biomes.js";
import {coldShare, coldNow, seasonNow, seasonHumid} from "../seasons.js";

/** Weather kinds: the label shown to the player and the command word that forces it. */
export const KINDS = {
  clear: "Clear", cloudy: "Cloudy", drizzle: "Drizzle", rain: "Light rain", heavy: "Heavy rain", storm: "Thunderstorm",
  snow: "Snow", blizzard: "Blizzard", fog: "Fog", sand: "Sandstorm",
};
export const KIND_WORDS = Object.keys(KINDS);

/** Length of a game day in seconds (the weather clock and the time of day agree on it). Same as DAY_SECONDS in game.js. */
export const DAY_SECONDS = 720;
/** Size in blocks of the biggest moisture features (a front), and of the storm cores inside them, the dust clouds and the fog banks. */
const FRONT_SCALE = 520, CORE_SCALE = 240, DUST_SCALE = 380, FOG_SCALE = 700;
/** Seconds the moisture pattern takes to change into a different one, in place (the pattern also drifts with the wind). */
const EVOLVE_SECONDS = 1100;
/** How fast the pattern drifts across the world, in blocks per second. A walker (5 blocks/s) can leave a front behind. */
const DRIFT_SPEED = 2.6;
/** Size in blocks of the slow sideways sway of the drift, and how many seconds one sway takes. Bounded, so it never grows with the clock. */
const DRIFT_SWAY = 400, DRIFT_SWAY_SECONDS = 1300;

/**
 * Pure function. Where the whole weather pattern has been carried by the wind at a time: ONE offset for the whole world
 * (it must not depend on the place, else the difference between two places grows with the clock and the pattern shears into thin stripes).
 * A straight drift along the seed's heading plus a bounded sway across it.
 *
 * @param {number} seed @param {number} t - seconds on the weather clock @param {number} [speedGain] - 1 for the clouds, more for the dust
 * @returns {number[]} [driftX, driftZ] in blocks
 *
 * @example driftOffset(1, 0)[0] // 0 (at the start of the clock nothing has moved)
 * @example Math.hypot(...driftOffset(1, 1000)) > 2000 // true (about 2.6 blocks per second)
 */
export function driftOffset(seed, t, speedGain = 1) {
  const heading = rand01(hash3(seed, SALT.dir, 1, 0)) * Math.PI * 2, cx = Math.cos(heading), cz = Math.sin(heading);
  const sway = DRIFT_SWAY * Math.sin(t / DRIFT_SWAY_SECONDS), along = DRIFT_SPEED * speedGain * t;
  return [cx * along - cz * sway, cz * along + cx * sway];
}
/** Moisture that starts rain and gives full rain; and the cloud cover ramp (cover starts before the rain does). */
const RAIN_FROM = 0.6, RAIN_FULL = 1.02, COVER_FROM = 0.36, COVER_FULL = 0.66;
/** Moisture pushed in by climate: per unit of the humid field (about -0.5..0.6), by the harbour, away by dryness, and for cold places (cold air snows often). */
const HUMID_GAIN = 0.34, HARBOUR_GAIN = 0.2, ARID_GAIN = 0.4, COLD_GAIN = 0.07;
/** Rain below this intensity in the harbour is drizzle. The harbour scales its rain by HARBOUR_SOFTEN and keeps a floor of HARBOUR_FLOOR while any front is near. */
const DRIZZLE_TOP = 0.5, HARBOUR_FLOOR = 0.24, HARBOUR_SOFTEN = 0.55;
/** A cloud core (the field `core`) above this level holds lightning where there is also rain; the ramp to full charge. */
const CHARGE_FROM = 0.62, CHARGE_FULL = 0.78;
/** Kinds are cut from the fields at these levels. */
export const KIND_AT = {drizzle: 0.1, rain: 0.3, heavy: 0.58, storm: 0.3, blizzardSnow: 0.6, blizzardWind: 0.62, fog: 0.35, sand: 0.4, cloudy: 0.45};
/** Dust needs dryness above this (the share of `arid`) and a dust cloud above this level. */
const DUST_ARID = 0.45, DUST_FROM = 0.68, DUST_FULL = 0.86;
/** Wind: quiet level, what the cloud cover (cloud edge winds), the rain and the lightning add, and the share a gust field varies it by. */
const WIND_BASE = 0.12, WIND_COVER = 0.14, WIND_RAIN = 0.3, WIND_CHARGE = 0.3, WIND_GUST = 0.22, WIND_SNOW = 0.22;
/** Snow starts when the cold share (0..1) is above this, with a ramp. */
const SNOW_COLD_FROM = 0.35, SNOW_COLD_FULL = 0.65;
/** Morning mist: it builds from this time of day in the pre-dawn (the night wraps at 1), stands until this time and is gone by this one. */
const MIST_BUILD = 0.86, MIST_STAND = 0.06, MIST_GONE = 0.24;
/** Fog banks: the level of the bank field and the humidity that make fog, the ramp width. */
const FOG_FROM = 0.42, FOG_FULL = 0.62, FOG_HUMID = 0.3, FOG_ARID = 0.35;
/** Hash salts for the fields of one seed. */
const SALT = {front: 0x51ed, core: 0x7a31, dust: 0x3c91, fog: 0x2b47, gust: 0x6d13, dir: 0x4e55};

/** Pure function. Smooth value noise in 0..1 at a 3D point (lattice values from the hash, smooth interpolation). @example vnoise3(1, 0, 0, 0) === vnoise3(1, 0, 0, 0) // true */
export function vnoise3(seed, x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const v = (a, b, c) => rand01(hash3(seed, ix + a, iy + b, iz + c));
  return lerp(
    lerp(lerp(v(0, 0, 0), v(1, 0, 0), sx), lerp(v(0, 1, 0), v(1, 1, 0), sx), sy),
    lerp(lerp(v(0, 0, 1), v(1, 0, 1), sx), lerp(v(0, 1, 1), v(1, 1, 1), sx), sy), sz);
}

/**
 * Pure function. Fractal value noise in 0..1, stretched around 0.5 so it reaches the ends of the range (value noise sums stay near the middle).
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z
 * @param {number} [octaves] - 3 by default
 * @returns {number} 0..1
 *
 * @example fbm3v(7, 0.3, 0.2, 0.9) >= 0 // true
 * @example fbm3v(7, 0.3, 0.2, 0.9) === fbm3v(7, 0.3, 0.2, 0.9) // true
 */
export function fbm3v(seed, x, y, z, octaves = 3) {
  let sum = 0, norm = 0, amp = 1, f = 1;
  for (let i = 0; i < octaves; i++) { sum += vnoise3(seed + i * 977, x * f, y * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return clamp(0.5 + (sum / norm - 0.5) * STRETCH, 0, 1);
}
/** Factor that widens the spread of fractal value noise (its standard deviation is about 0.12 before, 0.2 after). */
const STRETCH = 1.7;

/**
 * Pure function. How dry a biome is, 0..1 (the dunes are 1).
 *
 * @param {number} biome - BIOME id
 * @param {number} humid - the climate humidity field (about -0.5..0.6)
 * @returns {number}
 *
 * @example aridOf(BIOME.DUNES, 0) // 1
 * @example aridOf(BIOME.WOODS, 0.3) // 0
 * @example aridOf(BIOME.FLATS, -0.4) > 0.3 // true (a dry climate dries any biome)
 */
export function aridOf(biome, humid) {
  const byBiome = {[BIOME.DUNES]: 1, [BIOME.MESA]: 0.85, [BIOME.SAVANNA]: 0.3, [BIOME.OASIS]: 0.2}[biome] ?? 0;
  return Math.max(byBiome, 0.5 * smoothstep(-0.05, -0.45, humid));
}

/**
 * Pure function. The climate of a place for the model, from the terrain profile (`terrain.profile(x, z)`) and the standing height.
 *
 * @param {{biome: number, humid: number, season?: string, h?: number, lm?: {rain?: number}}} profile - season: the region's (seasons.js), absent in worlds without seasons
 * @param {number} y - height in blocks (the snow line depends on it)
 * @param {number} [phase] - the year phase of the season clock (seasons.js yearPhase); left out, the region's own season holds all year
 * @returns {{humid: number, cold: number, arid: number, harbour: number, biome: number}}
 *
 * @example siteOf({biome: BIOME.FROST, humid: 0}, 40).cold // 1
 * @example siteOf({biome: BIOME.PEAKS, humid: 0, season: "summer"}, 100).cold // 0 (only winter peaks snow at this height)
 * @example siteOf({biome: BIOME.FLATS, humid: 0, season: "spring"}, 40).humid // 0.15
 * @example siteOf({biome: BIOME.FLATS, humid: 0, season: "summer"}, 40, 0.8).cold // 0.7 (a clock winter: lowland snows too)
 * @example siteOf({biome: BIOME.DUNES, humid: -0.3}, 40).arid // 1
 * @example siteOf({biome: BIOME.FLATS, humid: 0, lm: {rain: 1}}, 40).harbour // 1
 */
export function siteOf(profile, y, phase) {
  const season = phase === undefined ? profile.season : seasonNow(profile.season, phase);
  const cold = phase === undefined ? coldShare(profile.biome, y, profile.season) : coldNow(profile.biome, y, profile.season, phase);
  return {humid: profile.humid + seasonHumid(season), cold, arid: aridOf(profile.biome, profile.humid), harbour: profile.lm?.rain ?? 0, biome: profile.biome};
}

/**
 * Pure function. How much of a pre-dawn or morning mist the time of day allows, 0..1: it builds late in the night, stands at sunrise and is gone by mid morning.
 *
 * @param {number} tod - time of day 0..1 (0 sunrise, 0.25 noon)
 * @returns {number}
 *
 * @example mistTime(0.02) // 1 (just after sunrise)
 * @example mistTime(0.25) // 0 (noon)
 * @example mistTime(0.93) > 0.5 // true (late night)
 */
export function mistTime(tod) {
  if (tod >= MIST_BUILD) return smoothstep(MIST_BUILD, 1, tod);
  return 1 - smoothstep(MIST_STAND, MIST_GONE, tod);
}

/**
 * Pure function. The wind direction (unit vector [x, z]) at a time: it turns slowly through the day and differs a little from place to place.
 *
 * @param {number} seed @param {number} t - seconds on the weather clock @param {number} x @param {number} z - world position
 * @returns {number[]} [windX, windZ]
 *
 * @example Math.hypot(...windDirection(1, 0, 0, 0)) // 1
 */
export function windDirection(seed, t, x, z) {
  const base = rand01(hash3(seed, SALT.dir, 0, 0)) * Math.PI * 2 + 0.9 * Math.sin(t / 1300) + 0.5 * Math.sin(t / 410 + 1);
  const local = (vnoise3(seed + SALT.dir, x / 700, z / 700, t / 600) - 0.5) * 1.2;
  return [Math.cos(base + local), Math.sin(base + local)];
}

/**
 * Pure function. A front made by hand (a command or a demo): where it is at a time, a circle that moves in a straight line.
 *
 * @param {{x: number, z: number, vx: number, vz: number, radius: number, t0: number}} front
 * @param {number} t
 * @returns {{x: number, z: number, radius: number}}
 *
 * @example frontAt({x: 100, z: 0, vx: -2, vz: 0, radius: 300, t0: 0}, 10).x // 80
 */
export function frontAt(front, t) { return {x: front.x + front.vx * (t - front.t0), z: front.z + front.vz * (t - front.t0), radius: front.radius}; }

/**
 * Pure function. The label for a set of fields.
 *
 * @param {{cover: number, rain: number, snow: number, sand: number, fog: number, charge: number, wind: number}} f
 * @param {number} [harbour] - 0..1, a rainy harbour turns light rain into drizzle
 * @returns {string} a key of KINDS
 *
 * @example kindOf({cover: 0.1, rain: 0, snow: 0, sand: 0, fog: 0, charge: 0, wind: 0.2}) // "clear"
 * @example kindOf({cover: 1, rain: 0.9, snow: 0, sand: 0, fog: 0, charge: 0.8, wind: 0.6}) // "storm"
 * @example kindOf({cover: 1, rain: 0, snow: 0.9, sand: 0, fog: 0, charge: 0, wind: 0.8}) // "blizzard"
 * @example kindOf({cover: 0.9, rain: 0.2, snow: 0, sand: 0, fog: 0, charge: 0, wind: 0.3}) // "drizzle"
 */
export function kindOf(f, harbour = 0) {
  if (f.sand > KIND_AT.sand) return "sand";
  if (f.snow > KIND_AT.drizzle) return f.snow >= KIND_AT.blizzardSnow && f.wind >= KIND_AT.blizzardWind ? "blizzard" : "snow";
  if (f.rain > KIND_AT.drizzle) {
    if (f.charge > KIND_AT.storm && f.rain > KIND_AT.heavy) return "storm";
    if (f.rain >= KIND_AT.heavy) return "heavy";
    if (f.rain >= KIND_AT.rain && !(harbour > 0.5 && f.rain < DRIZZLE_TOP)) return "rain";
    return "drizzle";
  }
  if (f.fog > KIND_AT.fog) return "fog";
  return f.cover > KIND_AT.cloudy ? "cloudy" : "clear";
}

/**
 * Pure function. The fields of a forced kind (the `/weather <kind>` command): a full strength example of that weather.
 *
 * @param {string} kind - a key of KINDS
 * @param {number} cold - the cold share of the place (a forced "rain" in the cold falls as snow, so forcing never gives rain on a glacier)
 * @returns {{cover: number, rain: number, snow: number, sand: number, fog: number, charge: number, wind: number}}
 *
 * @example forcedFields("storm", 0).charge // 1
 * @example forcedFields("rain", 1).snow > 0.3 // true
 * @example forcedFields("clear", 0).cover < 0.2 // true
 */
export function forcedFields(kind, cold) {
  const base = {clear: [0.12, 0, 0, 0, 0, 0, 0.15], cloudy: [0.75, 0, 0, 0, 0, 0, 0.3], drizzle: [0.85, 0.22, 0, 0, 0, 0, 0.25], rain: [0.95, 0.45, 0, 0, 0, 0, 0.4],
    heavy: [1, 0.8, 0, 0, 0, 0, 0.6], storm: [1, 0.95, 0, 0, 0, 1, 0.75], snow: [0.95, 0.4, 0, 0, 0, 0, 0.3], blizzard: [1, 0.9, 0, 0, 0, 0, 0.95],
    fog: [0.6, 0, 0, 0, 0.95, 0, 0.1], sand: [0.5, 0, 0, 0.95, 0, 0, 0.9]}[kind];
  if (!base) throw new Error(`weather: unknown kind "${kind}"`);
  const [cover, wet, , sand, fog, charge, wind] = base;
  const snowing = kind === "snow" || kind === "blizzard" || (wet > 0 && cold > 0.5);
  return {cover, rain: snowing ? 0 : wet, snow: snowing ? wet : 0, sand, fog, charge: snowing ? 0 : charge, wind};
}

/** How far under a kind's threshold a limited world holds a field (a world with no heavy rain keeps rain just under the level where heavy rain starts). */
const BELOW = 0.01;
const RAIN_KINDS = ["drizzle", "rain", "heavy", "storm"], SNOW_KINDS = ["snow", "blizzard"];

/**
 * Pure function. The fields of a world that does not have every weather: what it cannot have is taken out. Rain in a world with only snow falls as snow (and the other
 * way round), a world with no heavy rain keeps its rain under the heavy level, no storm kind means no lightning, no blizzard keeps snow under the blizzard level, and a
 * world without dust or fog has none. The input is not changed.
 *
 * @param {{cover: number, rain: number, snow: number, sand: number, fog: number, charge: number}} f - fields (more fields pass through)
 * @param {string[]} kinds - the kinds the world has (keys of KINDS)
 * @returns {object} the fields
 *
 * @example restrictFields({cover: 1, rain: 0.8, snow: 0, sand: 0, fog: 0, charge: 1}, ["clear", "snow", "blizzard"]).snow // 0.8
 * @example restrictFields({cover: 1, rain: 0.8, snow: 0, sand: 0, fog: 0, charge: 1}, ["clear", "drizzle", "rain"]).charge // 0
 * @example restrictFields({cover: 1, rain: 0.8, snow: 0, sand: 0, fog: 0, charge: 1}, ["clear", "drizzle", "rain"]).rain // 0.57
 * @example restrictFields({cover: 1, rain: 0.8, snow: 0, sand: 0.5, fog: 0.4, charge: 0}, ["clear", "sand"]).rain // 0 (no rain falls, here nothing replaces it)
 * @example restrictFields({cover: 1, rain: 0.8, snow: 0, sand: 0, fog: 0, charge: 0}, KIND_WORDS).rain // 0.8 (every kind: unchanged)
 */
export function restrictFields(f, kinds) {
  const has = k => kinds.includes(k), rainOk = RAIN_KINDS.some(has), snowOk = SNOW_KINDS.some(has);
  let {rain, snow} = f;
  if (!rainOk && snowOk) { snow = Math.min(1, snow + rain); rain = 0; }
  else if (!snowOk && rainOk) { rain = Math.min(1, rain + snow); snow = 0; }
  else if (!rainOk && !snowOk) { rain = 0; snow = 0; }
  const rainTop = has("storm") || has("heavy") ? 1 : has("rain") ? KIND_AT.heavy - BELOW : KIND_AT.rain - BELOW;
  const snowTop = has("blizzard") ? 1 : KIND_AT.blizzardSnow - BELOW;
  return {...f, rain: Math.min(rain, rainTop), snow: Math.min(snow, snowTop), sand: has("sand") ? f.sand : 0, fog: has("fog") ? f.fog : 0, charge: has("storm") ? f.charge : 0};
}

/**
 * Pure function. The weather map of one world. `sample(x, z, clock, site)` returns the fields at a place, `at` also adds the kind.
 *
 * @param {number} seed - uint32 world seed
 * @param {Array<object>} [fronts] - hand made fronts (see `frontAt`; each also has `boost` and `charge`), a live array the caller may change
 * @param {string[]|null} [kinds] - the kinds this world has (`restrictFields`); null: all of them (the home world)
 * @returns {{sample: Function, at: Function, fronts: object[], state: {calm: number}}}
 *
 * @example const m = createModel(5); m.at(0, 0, {t: 0, tod: 0.3}, {humid: 0, cold: 0, arid: 0, harbour: 0}).kind // one of the kinds, same every time
 */
export function createModel(seed, fronts = [], kinds = null) {
  const state = {calm: 0}; // `calm` is taken off the moisture everywhere but inside the hand made fronts (a demo that starts under a clear sky)
  const sample = (x, z, clock, site) => (kinds ? restrictFields(sampleAll(x, z, clock, site), kinds) : sampleAll(x, z, clock, site));
  const sampleAll = (x, z, clock, site) => {
    const {t, tod} = clock, day = Math.floor(t / DAY_SECONDS);
    const [windX, windZ] = windDirection(seed, t, x, z);
    // the whole pattern drifts downwind; "evolve" changes its shape in place
    const [driftX, driftZ] = driftOffset(seed, t), [dustX, dustZ] = driftOffset(seed, t, 1.8);
    const dx = x - driftX, dz = z - driftZ, evolve = t / EVOLVE_SECONDS;
    let moist = fbm3v(seed + SALT.front, dx / FRONT_SCALE, dz / FRONT_SCALE, evolve)
      + HUMID_GAIN * site.humid + HARBOUR_GAIN * site.harbour - ARID_GAIN * site.arid + COLD_GAIN * site.cold - state.calm;
    let core = fbm3v(seed + SALT.core, dx / CORE_SCALE, dz / CORE_SCALE, evolve * 1.7, 2);
    for (const f of fronts) {
      const at = frontAt(f, t), d = Math.hypot(x - at.x, z - at.z), s = smoothstep(at.radius, at.radius * 0.35, d);
      moist += (f.boost ?? 0.6) * s; core = Math.max(core, lerp(core, 1, s * (f.charge ?? 0)));
    }
    let rainRaw = smoothstep(RAIN_FROM, RAIN_FULL, moist);
    // the harbour is mostly drizzle: the same moisture gives a gentler rain, and a thin rain stays even when the front is weak
    if (site.harbour > 0) rainRaw = lerp(rainRaw, rainRaw * HARBOUR_SOFTEN + HARBOUR_FLOOR * smoothstep(0.3, 0.5, moist), site.harbour);
    const cover = Math.max(smoothstep(COVER_FROM, COVER_FULL, moist + 0.04), rainRaw);
    const snowShare = smoothstep(SNOW_COLD_FROM, SNOW_COLD_FULL, site.cold);
    const gust = vnoise3(seed + SALT.gust, dx / 160, dz / 160, t / 70);
    // dust: only in dry country, and instead of rain
    const dust = smoothstep(DUST_FROM, DUST_FULL, fbm3v(seed + SALT.dust, (x - dustX) / DUST_SCALE, (z - dustZ) / DUST_SCALE, evolve * 1.3, 2))
      * smoothstep(DUST_ARID, 1, site.arid);
    const charge = (1 - snowShare) * smoothstep(CHARGE_FROM, CHARGE_FULL, core) * smoothstep(0.5, 0.8, rainRaw);
    const rain = rainRaw * (1 - snowShare) * (1 - dust), snow = rainRaw * snowShare;
    const wind = clamp(WIND_BASE + WIND_COVER * cover + WIND_RAIN * rainRaw + WIND_CHARGE * charge + WIND_SNOW * snow + WIND_GUST * (gust - 0.5) + 0.35 * dust, 0, 1);
    const fogBank = smoothstep(FOG_FROM, FOG_FULL, fbm3v(seed + SALT.fog, x / FOG_SCALE, z / FOG_SCALE, day * 1.9 + 3) + FOG_HUMID * site.humid - FOG_ARID * site.arid);
    const fog = mistTime(tod) * fogBank * (1 - rainRaw) * (1 - 0.7 * wind) * (1 - dust);
    return {cover: Math.max(cover, dust * 0.9), rain, snow, sand: dust * (1 - rainRaw), fog, charge, wind, windX, windZ};
  };
  const at = (x, z, clock, site) => { const f = sample(x, z, clock, site); return {...f, kind: kindOf(f, site.harbour)}; };
  return {sample, at, fronts, state};
}
