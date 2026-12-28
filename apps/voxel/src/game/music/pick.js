/**
 * Which piece plays next, how long the silence before it is, and how one play differs from the last (owner R248: "the overworld music got so repetitive
 * and tiring it's the same song every time"). Cause, found in the code: nearly every song sidecar says `exclusive: true`, which drops the generated pieces
 * from the pool (songs.js mergePool), so most overworld pools hold ONE or TWO songs, and `pickArrangement` walked a fixed circle through them.
 * Here the pick keeps a history, never repeats the piece just played, leans toward pieces whose moods fit the moment, and a play is varied in key and tempo.
 * All functions are pure (they take the random source).
 */

/** Weight of a piece whose moods include one of the moment's moods, and of a piece tagged only with moods that do not fit (a rain song on a dry day). Untagged pieces weigh 1. */
export const MOOD_MATCH = 3, MOOD_MISS = 0.4;
/** Chance that a silence is a long rest, and how many times longer a long rest is than the drawn gap (music that rests is less tiring). */
export const LONG_REST_CHANCE = 0.25, LONG_REST_FACTOR = 2;
/** Rain level above which "rain" is a mood (the Storm theme starts at the same level: rules.js STORM_RAIN). */
export const RAIN_MOOD = 0.15;
/** Largest key change of a play, in semitones either way. Taste, not a hard limit: a recorded voice moved by more than this by speeding the file up or down sounds like a different singer (not heard: tune by ear). */
export const MAX_SHIFT = 2;
/** Tempo change per semitone for a recorded song: a file played faster by 2^(1/12) is also that much higher (the speed and the key move together, like a record). */
export const SEMITONE = 2 ** (1 / 12);
/** Largest tempo change of a generated piece (a share either way); its key is changed apart from its tempo. */
export const MAX_TEMPO = 0.06;

/**
 * Pure function. How many of the last picks of a pool are not allowed again: half the pool, at least the last one. A pool of one has nothing to avoid.
 *
 * @param {number} size - pieces in the pool
 * @returns {number}
 * @example recentWindow(2) // 1 (the piece just played)
 * @example recentWindow(6) // 3 (three others come before any of the last three again)
 * @example recentWindow(1) // 0 (one piece: it has to repeat)
 */
export const recentWindow = size => (size <= 1 ? 0 : Math.max(1, Math.floor(size / 2)));

/**
 * Pure function. The weight of one piece for the moods of the moment: untagged 1, tagged and fitting MOOD_MATCH, tagged and not fitting MOOD_MISS.
 *
 * @param {string[]|undefined} tags - the piece's moods
 * @param {string[]} moods - the moods of the moment
 * @example moodWeight(["rain"], ["rain", "night"]) // 3
 * @example moodWeight(["rain"], ["day"]) // 0.4
 * @example moodWeight(undefined, ["day"]) // 1
 */
export const moodWeight = (tags, moods) => (!tags?.length ? 1 : tags.some(t => moods.includes(t)) ? MOOD_MATCH : MOOD_MISS);

/**
 * Pure function. The index of the next piece in a pool: not one of the last `recentWindow` picks (history holds pool indices, newest last), drawn at random by mood weight.
 * Every piece can come up (a piece leaves the allowed set only while it is recent, and weights are above zero).
 *
 * @param {{moods?: string[]}[]} pool - arrangements
 * @param {number[]} history - indices picked before, oldest first
 * @param {string[]} moods - the moods of the moment
 * @param {number} u - a uniform random number in [0, 1)
 * @returns {number}
 * @example pickIndex([{}, {}, {}, {}], [1, 2], [], 0) // 0 (1 and 2 are recent)
 * @example pickIndex([{}, {}], [0], [], 0.99) // 1 (never the piece just played)
 * @example pickIndex([{moods: ["rain"]}, {}], [], ["rain"], 0.7) // 0 (weights 3 and 1: 0.7 falls in the first three quarters)
 */
export function pickIndex(pool, history, moods, u) {
  const window = recentWindow(pool.length), recent = new Set(window ? history.slice(-window) : []); // slice(-0) would be the whole history
  const allowed = pool.map((_, i) => i).filter(i => !recent.has(i));
  const weights = allowed.map(i => moodWeight(pool[i].moods, moods)), total = weights.reduce((a, b) => a + b, 0);
  let x = u * total;
  for (let k = 0; k < allowed.length; k++) { x -= weights[k]; if (x < 0) return allowed[k]; }
  return allowed[allowed.length - 1];
}

/**
 * Pure function. Seconds of silence before the next performance: drawn from the preset's gap, and now and then (LONG_REST_CHANCE) a long rest.
 *
 * @param {[number, number]} gap - the preset's [min, max]
 * @param {() => number} rand - uniform in [0, 1)
 * @example restSeconds([60, 180], (() => { const u = [0.5, 0.9]; return () => u.shift(); })()) // 120 (a plain gap)
 * @example restSeconds([60, 180], (() => { const u = [0.5, 0.1]; return () => u.shift(); })()) // 240 (a long rest)
 */
export function restSeconds([lo, hi], rand) {
  const gap = lo + (hi - lo) * rand();
  return rand() < LONG_REST_CHANCE ? gap * LONG_REST_FACTOR : gap;
}

/**
 * Pure function. How one play differs: a key change in semitones (-MAX_SHIFT..MAX_SHIFT, whole numbers, 0 about one in five) and a tempo factor.
 * For a generated piece `shift` moves the notes and `tempo` is a small extra; for a recorded song only `rate` is used (the file played at that speed, which moves its pitch the same).
 *
 * @param {() => number} rand - uniform in [0, 1)
 * @returns {{shift: number, tempo: number, rate: number}}
 * @example variation(() => 0) // {shift: -2, tempo: 0.94, rate: 0.8908987181403393}
 * @example variation(() => 0.5).shift // 0
 */
export function variation(rand) {
  const shift = Math.floor(rand() * (2 * MAX_SHIFT + 1)) - MAX_SHIFT;
  return {shift, tempo: 1 + MAX_TEMPO * (2 * rand() - 1), rate: SEMITONE ** shift};
}

/**
 * Pure function. The moods of the moment, from the sky and the weather: the words a sidecar's `moods` are matched with.
 *
 * @param {{day: number, night: number, dusk: number, dawn: boolean}} sky - skyState
 * @param {{rain: number, snow?: boolean, danger?: number}} weather
 * @returns {string[]}
 * @example moodsOf({day: 0, night: 0, dusk: 0.8, dawn: true}, {rain: 0}) // ["dawn"]
 * @example moodsOf({day: 1, night: 0, dusk: 0, dawn: false}, {rain: 0.5}) // ["day", "rain"]
 */
export function moodsOf(sky, {rain, snow = false, danger = 0}) {
  const out = [];
  if (sky.dusk > 0.3) out.push(sky.dawn ? "dawn" : "dusk");
  if (sky.day > 0.5) out.push("day");
  if (sky.night > 0.5) out.push("night");
  if (rain > RAIN_MOOD) out.push("rain");
  if (snow) out.push("snow");
  if (danger > 0.3) out.push("tense");
  return out;
}
