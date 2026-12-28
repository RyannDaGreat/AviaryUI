/**
 * The lantern release of a festival night (review289 idea 23), as a schedule. After a town's fireworks show on a festival night the villagers let go of paper
 * lanterns: on a pond, lake or the sea if one lies within reach of the plaza (the lanterns float out over the water, then lift off), else from the plaza
 * (they rise straight away). Like the fireworks, everything is a pure function of (world seed, town place, day) and the world clock, so every client sees the
 * same lanterns at the same moment and a reload does not change them. Nothing is simulated and nothing is saved.
 *
 * A lantern i of a plan: released `delay` seconds after the start, floats `floatTime` seconds (water sites only), then rises on a drag-limited climb and drifts
 * downwind for LIFE seconds, fading out over the last FADE seconds.
 */
import {hash3, rng} from "../../noise.js";
import {showPlan, festivalNight} from "./show.js";

/** Seconds after the last shell of the show that the first lantern is let go, and the seconds over which all of them are let go. */
export const RELEASE_GAP = 6, RELEASE_SPREAD = 50;
/** Lanterns of a release: base and spread. */
const COUNT = [30, 12];
/** Seconds a lantern floats on the water before it lifts: base and spread. */
const FLOAT_TIME = [24, 40];
/** Climb: blocks per second at full speed, the seconds it takes to get there; sideways drift on the water and in the air (blocks per second). */
const RISE_SPEED = 2.2, RISE_EASE = 6, WATER_DRIFT = 0.14, AIR_DRIFT = 0.8;
/** Seconds a lantern is seen after it lifts, and the last part of that in which it fades out. */
export const LIFE = 70, FADE = 14;
/** Seconds a lit lantern takes to come to full glow after it is let go. */
const KINDLE = 2.5;
/** Release disc radius (blocks) on water and round the plaza on land; the height a lantern is let go at on land (blocks above the plaza). */
export const WATER_DISC = 6.5, LAND_RING = 3.5, HAND_HEIGHT = 1.5;
/** A bob on the water: amplitude (blocks) and angular speed (radians per second). */
const BOB = 0.035, BOB_SPEED = 1.6;
/** The colours of the paper: mostly warm, a few rose and blue-white (linear-ish screen values 0..1). */
export const PAPER = [[1, 0.62, 0.2], [1, 0.62, 0.2], [1, 0.78, 0.38], [1, 0.5, 0.3], [1, 0.52, 0.6], [0.7, 0.85, 1]];
/** Salts of the hashes. */
const SALT_PLAN = 9201, SALT_WIND = 9202;
/** Water search: how far from the plaza (blocks), ring step, directions per ring; a candidate needs water this deep (blocks below the sea) over the disc. */
const SEARCH_FROM = 8, SEARCH_TO = 88, SEARCH_STEP = 10, SEARCH_DIRECTIONS = 12, WATER_DEPTH = 1.5;

/**
 * Pure function. The nearest spot to (x, z) with a pond, lake or sea under a whole release disc, or null. Looks at rings round the plaza.
 *
 * @param {(x: number, z: number) => number} heightAt - ground height at a column
 * @param {number} sea - the sea level (blocks) @param {number} x @param {number} z - the plaza
 * @returns {[number, number]|null} the centre of the disc
 * @example waterSpot((x, z) => x > 20 ? 10 : 50, 32, 0, 0) // [28, 0] (the first ring with the whole disc in the water)
 * @example waterSpot(() => 50, 32, 0, 0) // null
 */
export function waterSpot(heightAt, sea, x, z) {
  const wet = (px, pz) => heightAt(px, pz) < sea - WATER_DEPTH, probe = WATER_DISC;
  for (let r = SEARCH_FROM; r <= SEARCH_TO; r += SEARCH_STEP) for (let k = 0; k < SEARCH_DIRECTIONS; k++) {
    const a = (k / SEARCH_DIRECTIONS) * 2 * Math.PI, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
    if (wet(cx, cz) && wet(cx + probe, cz) && wet(cx - probe, cz) && wet(cx, cz + probe) && wet(cx, cz - probe)) return [Math.round(cx), Math.round(cz)];
  }
  return null;
}

/**
 * Pure function. The plan of a town's lantern release on one day, or null when the night is no festival night. `water` says whether the release is on water
 * (the lanterns float first), and decides where each one starts: on the disc round the spot, or on the ring round the plaza.
 *
 * @param {number} seed @param {number} x @param {number} z - world seed and the town's plaza @param {number} day
 * @param {boolean} water @param {number} daySeconds - length of a day (the show's start is a share of it)
 * @returns {null|{start: number, water: boolean, wind: number[], lanterns: Array<{delay: number, x: number, z: number, floatTime: number, colour: number[], phase: number, drift: number[]}>}}
 * `start` is seconds after the beginning of the day (world clock) of the first release; x, z the lantern's start relative to the release centre.
 *
 * @example lanternPlan(1, 100, 100, 6, true, 720).lanterns.length >= 24 // true
 * @example lanternPlan(1, 100, 100, 5, true, 720) // null (an ordinary night)
 * @example lanternPlan(1, 100, 100, 6, false, 720).lanterns.every(l => l.floatTime === 0) // true
 */
export function lanternPlan(seed, x, z, day, water, daySeconds) {
  if (!festivalNight(day)) return null;
  const show = showPlan(seed, x, z, day), r = rng(hash3(seed, x, z, SALT_PLAN + day * 17));
  const start = (show.startTod * daySeconds) + show.length + RELEASE_GAP, count = Math.round(COUNT[0] + (r() - 0.5) * COUNT[1]);
  const w = hash3(seed, x, z, SALT_WIND + day) / 4294967296 * 2 * Math.PI, wind = [Math.cos(w), Math.sin(w)];
  const lanterns = Array.from({length: count}, () => {
    const a = r() * 2 * Math.PI, d = water ? Math.sqrt(r()) * WATER_DISC : LAND_RING * (0.8 + 0.4 * r()), side = r() * 2 * Math.PI;
    return {
      delay: r() * RELEASE_SPREAD, x: Math.cos(a) * d, z: Math.sin(a) * d, floatTime: water ? FLOAT_TIME[0] + r() * FLOAT_TIME[1] : 0,
      colour: PAPER[Math.floor(r() * PAPER.length)], phase: r() * 2 * Math.PI,
      drift: [Math.cos(side) * WATER_DRIFT * r(), Math.sin(side) * WATER_DRIFT * r()],
    };
  });
  return {start, water, wind, lanterns};
}

/** Pure function. The time (seconds after the start of the day) the last lantern of a plan has faded. @example lanternsEnd({start: 100, lanterns: [{delay: 10, floatTime: 5}]}) // 185 */
export const lanternsEnd = plan => plan.start + Math.max(...plan.lanterns.map(l => l.delay + l.floatTime)) + LIFE;

/**
 * Pure function (writes `out`). Where one lantern is, `age` seconds after the plan's start: out = [dx, dy, dz, glow, on water (0 or 1)] with the offset from the
 * release centre (dy: blocks above the surface it floats on, or above the hand height on land) and glow 0..1 (0 = not there). Returns whether it is there.
 *
 * @param {object} plan @param {number} i - the lantern @param {number} age @param {number[]|Float32Array} out
 * @returns {boolean}
 * @example const o = [0, 0, 0, 0, 0]; const p = {water: true, wind: [1, 0], lanterns: [{delay: 0, x: 1, z: 2, floatTime: 10, phase: 0, drift: [0, 0]}]};
 * @example lanternAt(p, 0, 5, o) // true: floating, o[4] is 1, o[1] near 0
 * @example lanternAt(p, 0, 10 + 30, o) // true: in the air, o[1] > 30
 * @example lanternAt(p, 0, 500, o) // false: gone
 */
export function lanternAt(plan, i, age, out) {
  const l = plan.lanterns[i], a = age - l.delay;
  if (a < 0) return false;
  const rise = a - l.floatTime;
  if (rise >= LIFE) return false;
  const floating = rise < 0, t = Math.max(0, rise), climbed = RISE_SPEED * (t - RISE_EASE * (1 - Math.exp(-t / RISE_EASE)));
  const onWater = plan.water && floating;
  const driftTime = Math.min(a, l.floatTime), airTime = t;
  out[0] = l.x + l.drift[0] * driftTime + plan.wind[0] * AIR_DRIFT * airTime;
  out[2] = l.z + l.drift[1] * driftTime + plan.wind[1] * AIR_DRIFT * airTime;
  out[1] = (plan.water ? 0 : HAND_HEIGHT) + climbed + (onWater ? BOB * Math.sin(a * BOB_SPEED + l.phase) : 0);
  out[3] = Math.min(1, a / KINDLE) * (rise > LIFE - FADE ? (LIFE - rise) / FADE : 1);
  out[4] = onWater ? 1 : 0;
  return true;
}
