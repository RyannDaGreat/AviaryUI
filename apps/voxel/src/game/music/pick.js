/**
 * Which piece plays next, how long the silence before it is, and how one play differs from the last (owner R248: "the overworld music got so repetitive
 * and tiring it's the same song every time"). Cause, found in the code: nearly every song sidecar says `exclusive: true`, which drops the generated pieces
 * from the pool (songs.js mergePool), so most overworld pools hold ONE or TWO songs, and `pickArrangement` walked a fixed circle through them.
 * Here the pick keeps a history, never repeats the piece just played, leans toward pieces whose moods fit the moment, and a play is varied in key and tempo.
 * 2.3.31 (owner: "the same song plays over and over and over"): the pick is a shuffle bag (pickFromBag): no fitting piece plays twice before the others have
 * played, pieces heard lately in another place wait, and the half-pool window of 2.3.29 is gone (it walked a pool of three in a fixed circle).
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
 * Pure function. The id of a piece in a pool, as a string: the bag and the recent list hold ids, not pool indices, so a pool that changes (a world filter,
 * borrowed kin songs) cannot make a stale index point at another piece.
 *
 * @param {{piece: number|string}} a - an arrangement
 * @returns {string}
 * @example pieceId({piece: 218}) // "218"
 * @example pieceId({piece: "file:meadow/first-light"}) // "file:meadow/first-light"
 */
export const pieceId = a => String(a.piece);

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

/** An empty shuffle bag: nothing played in this round yet, no last piece. */
export const EMPTY_BAG = Object.freeze({played: [], last: null});

/**
 * Pure function. The next piece of a pool, drawn like a shuffle bag (owner, 2.3.30: "the same song plays over and over and over"): a piece that fits the moment
 * (untagged, or tagged with one of the moment's moods) is not played again until every other fitting piece of the pool has played in this round; then a new
 * round starts, and its first piece is never the one just played (when only that piece fits the moment, one that does not fit plays instead). Pieces heard lately in other places (`avoid`, the engine's recent list across themes) are
 * passed over while another piece is open; the piece that played last anywhere is never picked while the pool has another piece, even one played in this round
 * (a borrowed kin song can be open in two pools at once). Among the open pieces the draw leans to the ones whose moods fit (moodWeight).
 *
 * @param {{piece: number|string, moods?: string[]}[]} pool - arrangements
 * @param {{played: string[], last: string|null}} bag - this pool's round so far (EMPTY_BAG at first)
 * @param {string[]} moods - the moods of the moment
 * @param {number} u - a uniform random number in [0, 1)
 * @param {string[]} [avoid=[]] - piece ids played lately anywhere
 * @returns {{index: number, bag: {played: string[], last: string|null}}} the pool index and the bag after this pick
 * @example pickFromBag([{piece: 1}, {piece: 2}, {piece: 3}], {played: ["1", "2"], last: "2"}, [], 0).index // 2 (only 3 is left in this round)
 * @example pickFromBag([{piece: 1}, {piece: 2}, {piece: 3}], {played: ["1", "2", "3"], last: "3"}, [], 0.99).bag // {played: ["2"], last: "2"} (a new round, never 3 first)
 * @example pickFromBag([{piece: 1, moods: ["dusk"]}, {piece: 2}], EMPTY_BAG, ["day"], 0).index // 1 (the dusk song does not fit the day)
 * @example pickFromBag([{piece: 1}, {piece: 2}, {piece: 3}], EMPTY_BAG, [], 0, ["1"]).index // 1 (1 was just heard in another place)
 * @example pickFromBag([{piece: 1}, {piece: 2}], {played: ["2"], last: "2"}, [], 0, ["1"]).index // 1 (1 is the only piece left in this round, but it just played in another place)
 */
export function pickFromBag(pool, bag, moods, u, avoid = []) {
  const all = pool.map((_, i) => i), ids = pool.map(pieceId);
  const fitting = moods.length ? all.filter(i => moodWeight(pool[i].moods, moods) >= 1) : all, fit = fitting.length ? fitting : all; // no moods known, or nothing fits: every piece is fair
  const fresh = fit.filter(i => !bag.played.includes(ids[i])), newRound = !fresh.length;
  const notLast = fit.filter(i => ids[i] !== bag.last), otherwise = all.filter(i => ids[i] !== bag.last);
  const open = fresh.length ? fresh : notLast.length ? notLast : otherwise.length ? otherwise : all; // the one fitting piece just played: a piece that does not fit beats a repeat; a pool of one repeats
  const unheard = open.filter(i => !avoid.includes(ids[i])), justHeard = avoid.at(-1);
  const notJustHeard = open.filter(i => ids[i] !== justHeard), anyOther = all.filter(i => ids[i] !== justHeard);
  const choice = unheard.length ? unheard : notJustHeard.length ? notJustHeard : anyOther.length ? anyOther : open; // the piece that just played anywhere (a kin pool borrows it) never plays again next
  const weights = choice.map(i => moodWeight(pool[i].moods, moods)), total = weights.reduce((a, b) => a + b, 0);
  let x = u * total, index = choice[choice.length - 1];
  for (let k = 0; k < choice.length; k++) { x -= weights[k]; if (x < 0) { index = choice[k]; break; } }
  return {index, bag: {played: [...(newRound ? [] : bag.played), ids[index]], last: ids[index]}};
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
