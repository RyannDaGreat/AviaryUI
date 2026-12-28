/**
 * Sky events (review289 idea 14): shooting stars, meteor showers, solar and lunar eclipses. Plain maths only, so the node test can run it; render.js writes the
 * results into the sky shader's uniforms and shaders/sky.js draws them as square pixels.
 *
 * Nothing here allocates per frame: the meteors are written into three flat Float32Arrays (the shader's `uMeteorA/B/C`), the eclipse into one, and the
 * dimmed sky of an eclipse into a scratch object the caller owns. Nothing is saved: every event comes from the world's day number (sundries `days`, which is
 * saved) and the clock, so a world shows the same events in the same nights.
 *
 * Meteors. SLOTS meteors can be in the sky at once. Slot i has its own period; each period it may fire (a chance), and it lives LIFE seconds. A sporadic
 * meteor starts anywhere in the upper sky and runs along a random great circle. On a shower night (one night in SHOWER_ONE_IN) every slot fires nearly every
 * period and each meteor starts near the night's radiant (a fixed place among the stars, so it turns with them) and runs straight away from it.
 *
 * Eclipses. The moon cycle is MOON_PHASES days (a phase per day, 0 = new moon in the sky shader). A lunar cycle may hold an eclipse (a hashed chance): a solar
 * one at noon on the new-moon day (a dark square slides over the sun), a lunar one at midnight on the full-moon day (the moon goes copper).
 */
import * as THREE from "three";
import {hash3, rand01} from "./noise.js";

/** Moon phases in a cycle, one per game day (render.js: phase 0 is the new moon, 0.5 the full moon). */
export const MOON_PHASES = 8;
/**
 * Pure function. The lit share of the moon on a game day, 0..1: 1 on the full-moon day (day 0 of the cycle), 0 on the new-moon day (the sky shader's phase).
 *
 * @param {number} day - the world's day number
 * @returns {number}
 *
 * @example moonLight(0) // 1 (full moon)
 * @example moonLight(MOON_PHASES / 2) // 0 (new moon)
 * @example moonLight(2) // about 0.5 (a half moon)
 */
export function moonLight(day) { return (1 + Math.cos(2 * Math.PI * day / MOON_PHASES)) / 2; }
/** Meteors that can be in the sky at once. A count the shader loops over: it is a compile-time constant of the sky program. */
export const METEOR_SLOTS = 6;
/** Seconds a meteor lives, and how fast its head runs along its circle (radians per second). */
const LIFE = 1.4, SPEED = 0.62;
/** Seconds between the chances of one slot to fire, and the chance, on an ordinary night (about one meteor every 25 s) and on a shower night (about one every 1.5 s). */
const SPORADIC = {period: 30, chance: 0.2}, SHOWER = {period: 8, chance: 0.9};
/** One night in this many has a shower. */
const SHOWER_ONE_IN = 6;
/** Sporadic meteors start between these elevations (radians). */
const START_EL_MIN = 0.35, START_EL_SPAN = 0.68;
/** Shower meteors start this far from the radiant (radians), at least and at most. */
const SHOWER_NEAR = 0.1, SHOWER_REACH = 0.5;
/** Trail length of a meteor in radians, at least and at most. */
const TRAIL_MIN = 0.16, TRAIL_SPAN = 0.14;
/** Salts that keep the hashes of the different choices apart. */
const SALT = {fire: 1, azimuth: 2, elevation: 3, heading: 4, trail: 5, offset: 6, shower: 7, radiant: 8, ray: 9, solar: 10, lunar: 11};

/** Pure function. A float in [0, 1) from a salt and three integers. @example hashF(1, 2, 3, 4) === hashF(1, 2, 3, 4) // true */
const hashF = (salt, a, b, c) => rand01(hash3(salt * 7919 + a, b, c, salt));

/**
 * Pure function. Whether a night has a meteor shower.
 *
 * @param {number} day - the world's day number
 * @returns {boolean}
 * @example [...Array(60).keys()].filter(showerNight).length // 9 (about one night in six)
 * @example showerNight(7) === showerNight(7) // true
 */
export const showerNight = day => hashF(SALT.shower, day, 0, 0) < 1 / SHOWER_ONE_IN;

/**
 * Pure function. Writes a unit vector into out[at..at+2]: the direction of the shower's radiant in the sky, for the time of day. The radiant is fixed among
 * the stars and stands high near midnight.
 *
 * @param {Float32Array|number[]} out @param {number} at @param {number} day @param {number} timeOfDay - 0..1
 * @example const v = [0, 0, 0]; radiantAt(v, 0, 3, 0.75); v[1] > 0.4 // true (high at midnight)
 */
export function radiantAt(out, at, day, timeOfDay) {
  // the star frame turns with the sun (shaders/sky.js starAt): the world direction of a star-frame f is (c f.x - s f.y, s f.x + c f.y, f.z), c and s the cosine and sine of the sun angle. x toward the midnight zenith (negative), y and z free
  const fx = -(0.3 + 0.6 * hashF(SALT.radiant, day, 1, 0)), fy = (hashF(SALT.radiant, day, 2, 0) - 0.5) * 1.2, fz = (hashF(SALT.radiant, day, 3, 0) - 0.5) * 1.2;
  const len = Math.hypot(fx, fy, fz), a = timeOfDay * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  out[at] = (c * fx - s * fy) / len; out[at + 1] = (s * fx + c * fy) / len; out[at + 2] = fz / len;
}

/** Pure function. Writes a unit vector tangent to p at angle phi round it into out[at..]. p: [x, y, z] unit. */
function tangentOf(out, at, px, py, pz, phi) {
  // e1 = normalise(p x up) (straight overhead any horizontal direction will do), e2 = p x e1
  const flat = Math.hypot(px, pz) || 1, e1x = flat === 1 && !px && !pz ? 1 : -pz / flat, e1z = flat === 1 && !px && !pz ? 0 : px / flat;
  const e2x = py * e1z, e2y = pz * e1x - px * e1z, e2z = -py * e1x;
  const c = Math.cos(phi), s = Math.sin(phi);
  out[at] = e1x * c + e2x * s; out[at + 1] = e2y * s; out[at + 2] = e1z * c + e2z * s;
}

/**
 * Pure function (writes its arguments). Fills the shader's meteor uniforms for this moment. Per slot (4 floats each, in three arrays):
 * a = (start direction p, head angle), b = (direction of travel t, trail length), c = (normal of the circle n = p x t, brightness; 0 = no meteor).
 * The head is at p cos(angle) + t sin(angle).
 *
 * @param {Float32Array} a @param {Float32Array} b @param {Float32Array} c - METEOR_SLOTS * 4 floats each
 * @param {number} time - seconds (any steady clock) @param {number} day - the world's day number @param {number} timeOfDay - 0..1 @param {boolean} [storm] - a meteor storm is near: the sky shows a shower whatever the night
 * @returns {number} how many meteors are in the sky
 * @example const [a, b, c] = [1, 2, 3].map(() => new Float32Array(METEOR_SLOTS * 4)); meteorFill(a, b, c, 5, 0, 0.75) <= METEOR_SLOTS // true
 */
export function meteorFill(a, b, c, time, day, timeOfDay, storm = false) {
  const rain = storm || showerNight(day), rate = rain ? SHOWER : SPORADIC;
  let live = 0;
  for (let i = 0; i < METEOR_SLOTS; i++) {
    const at = i * 4, period = rate.period * (1 + i * 0.173), shifted = time + period * hashF(SALT.offset, i, 0, 0);
    const k = Math.floor(shifted / period), age = shifted - k * period;
    c[at + 3] = 0;
    if (age >= LIFE || hashF(SALT.fire, i, k, day) >= rate.chance) continue;
    const phi = hashF(SALT.heading, i, k, day) * Math.PI * 2;
    if (rain) {
      // from the radiant outwards: p = R cos(r) + u sin(r), t = u cos(r) - R sin(r), u a tangent of R
      radiantAt(a, at, day, timeOfDay);
      const rx = a[at], ry = a[at + 1], rz = a[at + 2], r = SHOWER_NEAR + SHOWER_REACH * hashF(SALT.ray, i, k, day);
      tangentOf(b, at, rx, ry, rz, phi);
      const ux = b[at], uy = b[at + 1], uz = b[at + 2], cr = Math.cos(r), sr = Math.sin(r);
      a[at] = rx * cr + ux * sr; a[at + 1] = ry * cr + uy * sr; a[at + 2] = rz * cr + uz * sr;
      b[at] = ux * cr - rx * sr; b[at + 1] = uy * cr - ry * sr; b[at + 2] = uz * cr - rz * sr;
    } else {
      const az = hashF(SALT.azimuth, i, k, day) * Math.PI * 2, el = START_EL_MIN + START_EL_SPAN * hashF(SALT.elevation, i, k, day);
      a[at] = Math.cos(el) * Math.sin(az); a[at + 1] = Math.sin(el); a[at + 2] = -Math.cos(el) * Math.cos(az);
      tangentOf(b, at, a[at], a[at + 1], a[at + 2], phi);
    }
    a[at + 3] = SPEED * age;
    b[at + 3] = TRAIL_MIN + TRAIL_SPAN * hashF(SALT.trail, i, k, day);
    const px = a[at], py = a[at + 1], pz = a[at + 2], tx = b[at], ty = b[at + 1], tz = b[at + 2];
    c[at] = py * tz - pz * ty; c[at + 1] = pz * tx - px * tz; c[at + 2] = px * ty - py * tx;
    c[at + 3] = Math.sqrt(Math.sin(Math.PI * age / LIFE)); // fades in and out
    live++;
  }
  return live;
}

/* ---------------- eclipses ---------------- */

/** A lunar cycle holds an eclipse of each kind with this chance (about one in four cycles: every 32 days or so). */
const ECLIPSE_CHANCE = 0.25;
/** The moon's phase day in its cycle where the sky shows a new moon (solar eclipse) and a full moon (lunar eclipse): render.js `(0.5 + day / MOON_PHASES) % 1`. */
const NEW_MOON_DAY = MOON_PHASES / 2, FULL_MOON_DAY = 0;
/** Time of day of noon and midnight, and the half length of an eclipse (share of a day): about 86 s and 115 s of a 720 s day. */
const NOON = 0.25, MIDNIGHT = 0.75, SOLAR_HALF = 0.06, LUNAR_HALF = 0.08;
/** The dark moon square against the sun square: half widths (tangent units, shaders/sky.js SUN_HALF = 0.07), so it covers the sun a while (a total eclipse). */
const SUN_HALF = 0.07, MOON_OVER_SUN = 1.5;
/** The moon runs across the sun along a slanted line: its height offset as a share of its sideways offset. */
const SLANT = 0.25;
/** The world's light only falls when most of the sun is covered: the dimming is cover to this power. */
const DIM_POWER = 5;

/** Pure function. Half width of the eclipse moon square (tangent units). @example eclipseMoonHalf() // 0.105 */
export const eclipseMoonHalf = () => SUN_HALF * MOON_OVER_SUN;

/**
 * Pure function. How much of a square of half width s centred on the origin an axis-aligned square of half width m centred at (ox, oy) covers, 0..1.
 *
 * @example squareOverlap(0.07, 0.105, 0, 0) // 1
 * @example squareOverlap(0.07, 0.105, 0.175, 0) // 0 (just touching)
 * @example squareOverlap(0.07, 0.07, 0.07, 0) // 0.5
 */
export function squareOverlap(s, m, ox, oy) {
  const w = Math.max(0, Math.min(s, ox + m) - Math.max(-s, ox - m)), h = Math.max(0, Math.min(s, oy + m) - Math.max(-s, oy - m));
  return (w * h) / ((2 * s) ** 2);
}

/** Pure function. Whether a lunar cycle of the day holds an eclipse of a kind ("solar" or "lunar"). @example eclipseCycle(5, "solar") === eclipseCycle(7, "solar") // true (same cycle) */
export const eclipseCycle = (day, kind) => hashF(SALT[kind], Math.floor(day / MOON_PHASES), 0, 0) < ECLIPSE_CHANCE;

/**
 * Pure function (writes out). The eclipse of this moment: out = [cover, dx, dy, lunar] with `cover` the share of the sun the moon hides (0..1), (dx, dy) the
 * moon square's centre relative to the sun square (tangent units) and `lunar` how far the full moon has turned copper (0..1).
 *
 * @param {Float32Array|number[]} out - 4 numbers @param {number} day @param {number} timeOfDay - 0..1
 * @example const e = [0, 0, 0, 0]; eclipseAt(e, firstSolarDay, 0.25); e[0] // 1 (noon on an eclipse day: the sun is covered)
 * @example eclipseAt(e, firstSolarDay, 0.1); e[0] // 0
 */
export function eclipseAt(out, day, timeOfDay) {
  out[0] = out[1] = out[2] = out[3] = 0;
  const phaseDay = ((day % MOON_PHASES) + MOON_PHASES) % MOON_PHASES;
  if (phaseDay === NEW_MOON_DAY && eclipseCycle(day, "solar")) {
    const p = (timeOfDay - NOON) / SOLAR_HALF;
    if (Math.abs(p) < 1) {
      const dx = p * (SUN_HALF + eclipseMoonHalf()), dy = dx * SLANT;
      out[0] = squareOverlap(SUN_HALF, eclipseMoonHalf(), dx, dy); out[1] = dx; out[2] = dy;
    }
  }
  if (phaseDay === FULL_MOON_DAY && eclipseCycle(day, "lunar")) {
    const p = Math.abs(timeOfDay - MIDNIGHT) / LUNAR_HALF;
    if (p < 1) out[3] = Math.min(1, (1 - p) * 2.5); // the shadow takes a while to cross, stays on the middle of the night
  }
}

/** The dark of totality: the sky colours the day light turns to (linear), and the light's share left. */
const TOTAL_ZENITH = [0.012, 0.024, 0.075], TOTAL_HORIZON = [0.34, 0.15, 0.09], TOTAL_AMB = [0.06, 0.075, 0.15], TOTAL_GROUND_AMB = [0.04, 0.045, 0.08];
const LIGHT_LEFT = 0.08, MOON_LIGHT_LEFT = 0.5, NIGHT_SHARE = 0.7, DUSK_SHARE = 0.2, DAY_LOST = 0.9;
/** A copper moon's light tint: red stays, green and blue fall. */
const COPPER = [0.75, 0.45, 0.3];
const [TZ, TH, TA, TG] = [TOTAL_ZENITH, TOTAL_HORIZON, TOTAL_AMB, TOTAL_GROUND_AMB].map(v => new THREE.Vector3(...v));

/**
 * Near-pure function (writes `out`, which the caller keeps between frames so nothing is allocated per frame). The sky state of an eclipse: the day light dims and the
 * sky turns dark blue with a ring of dusk at the horizon (solar, dim 0..1) and the moon light dims and goes copper (lunar 0..1). With neither, returns `s` itself.
 *
 * @param {object} s - a sky state (render.js skyState); not changed
 * @param {number} dim - 0..1, `cover ** 3` (see eclipseDim)
 * @param {number} lunar - 0..1
 * @param {object} out - scratch; on first use an empty object
 * @returns {object} `s` or `out`
 * @example eclipseSky(s, 0, 0, {}) === s // true
 * @example eclipseSky(skyState(0.25), 1, 0, {}).night > 0.6 // true (the day turned dark)
 */
export function eclipseSky(s, dim, lunar, out) {
  if (dim <= 0 && lunar <= 0) return s;
  Object.assign(out, s);
  for (const k of ["zenith", "horizon", "sunColor", "lightColor", "skyAmb", "groundAmb"]) (out[k] = out[`_${k}`] ??= new THREE.Vector3()).copy(s[k]);
  if (dim > 0) {
    out.zenith.lerp(TZ, dim); out.horizon.lerp(TH, dim); out.skyAmb.lerp(TA, dim); out.groundAmb.lerp(TG, dim);
    out.sunColor.multiplyScalar(1 - dim);
    const keep = 1 - dim * (1 - LIGHT_LEFT); out.lightColor.multiplyScalar(keep); out.lightStrength = s.lightStrength * keep;
    out.night = s.night + s.day * dim * NIGHT_SHARE; out.dusk = s.dusk + s.day * dim * DUSK_SHARE; out.day = s.day * (1 - dim * DAY_LOST);
  }
  if (lunar > 0) {
    out.lightColor.x *= 1 - lunar * (1 - COPPER[0]); out.lightColor.y *= 1 - lunar * (1 - COPPER[1]); out.lightColor.z *= 1 - lunar * (1 - COPPER[2]);
    out.lightStrength = out.lightStrength * (1 - lunar * (1 - MOON_LIGHT_LEFT));
  }
  return out;
}

/** Pure function. The dimming of the world's light for a cover (0..1): small until most of the sun is hidden. @example eclipseDim(0.5) // 0.03125 */
export const eclipseDim = cover => cover ** DIM_POWER;

/**
 * Pure function. The first day of an event kind from `from` on ("solar" or "lunar"), for the tests and for the line the game tells the player.
 * @example eclipseDay("solar", 0) % MOON_PHASES // 4
 */
export function eclipseDay(kind, from) {
  const phase = kind === "solar" ? NEW_MOON_DAY : FULL_MOON_DAY;
  for (let d = from; ; d++) if (d % MOON_PHASES === phase && eclipseCycle(d, kind)) return d;
}

/** Times of day the player is told about an event: the shower when the night is dark enough to see it (before the radiant rises), an eclipse as it begins. */
const SHOWER_NOTE_AT = 0.6;

/**
 * Pure function. The line the player is told when the clock passes the start of an event, or null. The sky events are never saved, so this is the only
 * place that says they exist.
 *
 * @param {number} day - the world's day number @param {number} from @param {number} to - the time of day last frame and now (0..1, no wrap)
 * @param {{meteors: boolean, eclipse: boolean}} has - whether this world has each (the World Profile)
 * @returns {string|null}
 * @example skyNotice(2, 0.59, 0.61, {meteors: true, eclipse: true}) // "Meteor shower tonight: look up after dark."
 * @example skyNotice(2, 0.59, 0.61, {meteors: false, eclipse: true}) // null
 * @example skyNotice(4, 0.18, 0.2, {meteors: true, eclipse: true}) // "A solar eclipse: the moon is crossing the sun."
 */
export function skyNotice(day, from, to, has) {
  const crossed = at => from < at && to >= at;
  if (has.meteors && showerNight(day) && crossed(SHOWER_NOTE_AT)) return "Meteor shower tonight: look up after dark.";
  const phaseDay = ((day % MOON_PHASES) + MOON_PHASES) % MOON_PHASES;
  if (has.eclipse && phaseDay === NEW_MOON_DAY && eclipseCycle(day, "solar") && crossed(NOON - SOLAR_HALF)) return "A solar eclipse: the moon is crossing the sun.";
  if (has.eclipse && phaseDay === FULL_MOON_DAY && eclipseCycle(day, "lunar") && crossed(MIDNIGHT - LUNAR_HALF)) return "A lunar eclipse: the full moon is turning copper.";
  return null;
}
