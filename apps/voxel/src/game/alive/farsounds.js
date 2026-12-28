/**
 * Far sounds that tell the truth (living-world plan D4) and town bells (plan D5, agents/plans/alive.md). Nothing is played that is not
 * there: a caravan's bell comes from a caravan walking its road (finds/people.js), a town's bell from a town at the end of a road, rung on
 * the world clock at dawn and dusk (owner default). How loud, which side, how dull and how late each arrives follows from the distance:
 * these are ranged sounds (audio.js `range`, alive/sounds.js), so a bell a valley away is heard a second or two after it is struck.
 * Clock-pure, so every player online hears the same bells; caravans shake their bells at random.
 */
import {DAWN, DAY, DUSK, NIGHT} from "./dayphase.js";

/** Times of day the town bells ring: the middle of dawn and the middle of dusk (alive/dayphase.js). */
export const BELL_TIMES = [((DAWN + DAY + 1) / 2) % 1, (DUSK + NIGHT) / 2];
/** Only the nearest BELL_TOWNS towns ring for you (plan D5: about three share any hearing disc, so more would be a din), each BELL_STROKES strokes STROKE_GAP seconds apart. */
export const BELL_TOWNS = 2, BELL_STROKES = 5, STROKE_GAP = 2.4;
/** How far a town bell and a caravan's bell carry (blocks); the sounds' `range` (alive/sounds.js). */
export const TOWN_BELL_RANGE = 600, CARAVAN_BELL_RANGE = 200;
/** A moving caravan shakes its bell about once every CARAVAN_BELL_EVERY seconds. */
const CARAVAN_BELL_EVERY = 14;
/** The far sounds are judged once a second. */
const FAR_PERIOD = 1;
/** A bell hangs this high above the player's feet when its town's ground is not loaded (blocks; height hardly changes the sound). */
const BELL_LIFT = 12;

/**
 * Pure function. The towns at the ends of the known roads, one entry per town.
 * @param {Iterable<{pts: number[][], from: string, to: string}>} routes - finds/people.js routes (`pts` [[x, z], ...] from town `from` to town `to`)
 * @returns {Array<{key: string, x: number, z: number}>}
 * @example roadTowns([{pts: [[0, 0], [50, 0], [100, 20]], from: "a", to: "b"}, {pts: [[100, 20], [100, 200]], from: "b", to: "c"}])
 *   // [{key: "a", x: 0, z: 0}, {key: "b", x: 100, z: 20}, {key: "c", x: 100, z: 200}]
 */
export function roadTowns(routes) {
  const towns = new Map();
  for (const r of routes) {
    const a = r.pts[0], b = r.pts[r.pts.length - 1];
    if (!towns.has(r.from)) towns.set(r.from, {key: r.from, x: a[0], z: a[1]});
    if (!towns.has(r.to)) towns.set(r.to, {key: r.to, x: b[0], z: b[1]});
  }
  return [...towns.values()];
}

/**
 * Pure function. The first of `times` (days, 0..1) the clock passed going from `prev` to `now` (it may wrap past midnight), or -1.
 * @returns {number} the time passed, or -1
 * @example clockPassed(0.48, 0.495, [0, 0.49]) // 0.49
 * @example clockPassed(0.995, 0.004, [0, 0.49]) // 0 (over midnight)
 * @example clockPassed(0.2, 0.3, [0, 0.49]) // -1
 */
export function clockPassed(prev, now, times) {
  for (const t of times) {
    if (prev <= now ? prev < t && t <= now : prev < t || t <= now) return t;
  }
  return -1;
}

/**
 * Pure function. The `n` towns nearest to (x, z) within `range` blocks, nearest first.
 * @example nearestTowns([{key: "a", x: 0, z: 0}, {key: "b", x: 300, z: 0}, {key: "c", x: 900, z: 0}], 280, 0, 2, 600).map(t => t.key) // ["b", "a"]
 */
export function nearestTowns(towns, x, z, n, range) {
  return towns.map(t => ({t, d: Math.hypot(t.x - x, t.z - z)})).filter(e => e.d <= range).sort((a, b) => a.d - b.d).slice(0, n).map(e => e.t);
}

/** The far sounds of one world. */
export class FarSounds {
  constructor() {
    this.wait = 0;
    this.prevTod = -1; // the clock at the last judgement (-1: none yet, so a world never starts with a bell)
  }

  /**
   * Command. Once a second: rings the nearest town bells when the clock passed a bell time, and lets nearby moving caravans shake theirs.
   * @param {number} dt - seconds
   * @param {number} tod - time of day 0..1
   * @param {{routes: Map, walkers: object[]}|null|undefined} people - finds/people.js People (null before the world has any)
   * @param {{x: number, y: number, z: number}} player - the listener's feet
   * @param {(name: string, o: object) => void} play - audio.play
   * @param {() => number} [rand] - uniform [0, 1)
   */
  update(dt, tod, people, player, play, rand = Math.random) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = FAR_PERIOD;
    const prev = this.prevTod;
    this.prevTod = tod;
    if (!people) return;
    if (prev >= 0 && clockPassed(prev, tod, BELL_TIMES) >= 0) {
      for (const town of nearestTowns(roadTowns(people.routes.values()), player.x, player.z, BELL_TOWNS, TOWN_BELL_RANGE)) {
        for (let i = 0; i < BELL_STROKES; i++) play("town_bell", {x: town.x, y: player.y + BELL_LIFT, z: town.z, delay: i * STROKE_GAP, occlude: false});
      }
    }
    for (const w of people.walkers) {
      if (w.kind !== "caravan" || !w.pos?.moving || rand() >= FAR_PERIOD / CARAVAN_BELL_EVERY) continue;
      if (Math.hypot(w.pos.x - player.x, w.pos.z - player.z) < CARAVAN_BELL_RANGE) play("caravan_bell", {x: w.pos.x, y: (w.y ?? player.y) + 1.5, z: w.pos.z, occlude: false});
    }
  }
}
