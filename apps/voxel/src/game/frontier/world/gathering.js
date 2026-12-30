/**
 * The evening of an occasion (a festival, a wedding, a funeral) as ONE ordered sequence that follows the people, not the clock. Each step starts when the one before has happened:
 *
 *   walk   everybody who goes leaves when the evening leg of the day begins (schedule.js LEGS: the leg after supper) and walks to the gathering ground;
 *   song   the singer or player the sim has is there; the song starts when MOST_ARRIVED of the guests have arrived (and the singer has), and lasts the song file's length;
 *   dance  the guests who can hear the singer dance while the song plays and stop when it ends (a pure function of distance: performers/mix.js gainAt);
 *   watch  when it is night and the song is over, the shells go up one after another from a place beside the gathering and the crowd turns to watch, faces up (festivals only);
 *   leave  when the last shell has burst they walk home.
 *
 * A wedding and a funeral are the same walk and the same leave, without the fireworks (a wedding has the song when the town has a performer and a hall). Rain at the start takes the festival
 * indoors (the hall) and has no fireworks: wet powder does not light and nobody stands in rain to look up; the song goes on under the roof.
 *
 * Every time in here is a time of day of the occasion's own day (`occasionTime`: the day runs START_TIME to START_TIME + 1, so the small hours are above 1) and is DERIVED: from the legs, from
 * the arrivals of the guests (their walk, worked out from the town's lanes by life.js), from the song's length, from the sun (alive/dayphase.js NIGHT). No fixed clock fraction decides a step.
 * Everything is a pure function of the sim day, the people's positions and the time, so a jump into the middle of the evening shows the right moment and x1 and x1000 agree.
 *
 * Glossary: guest = a resident who goes to the occasion; ground = the open, roof-free cells round the stage the guests stand on; stage = where the singer stands (the hall door's forecourt, the square's middle,
 * the couple's door, the grave); program = the times of the steps of one evening; phase = which step it is now; arrival = the time of day a guest stands at their spot.
 * Every number here is invented, not approved by owner.
 */
import {LEGS} from "./schedule.js";
import {START_TIME} from "./calendar.js";
import {hash01} from "./hash.js";
import {NIGHT} from "../../alive/dayphase.js";
import {gainAt} from "../../performers/mix.js";

/** The share of the guests who must have arrived before the song starts ("most of them": a late guest walks in and dances on). */
export const MOST_ARRIVED = 0.8;
/** The quietest song gain (performers/mix.js gainAt, 1 = beside the performer) at which a guest dances: about 8 blocks from the performer. */
export const DANCE_MIN_GAIN = 0.1;
/** Seconds the crowd takes to turn to the sky between the first light of the fuse and the first shell, the gap between shells, and how long a shell takes to climb, burst and fade (the last shell's tail). */
export const TURN_SECONDS = 4, SHELL_SECONDS = 3.6, BURST_SECONDS = 6;
/** Shells that one unit of the fireworks the sim used for the show makes (the sim's event says how many units: `used`). */
export const SHELLS_PER_UNIT = 4;
/** Seconds a wedding or a funeral lasts at least once most guests are there (when the song is shorter or there is none). */
export const CEREMONY_SECONDS = 40;
/** Blocks: the nearest a guest stands to the stage, the room a performer keeps clear, how far behind the stage's line (the hall's wall) the ground may reach, and how far a guest is moved off the middle of their cell (under a half block, so they stay in their own cell). */
export const GROUND_NEAREST = 2.5, GROUND_SIDE = 1, GROUND_JITTER = 0.25;
/** Blocks from the lots that a guest keeps clear of: a roof's eave reaches out over the lane, and nobody at a festival stands under one. */
export const ROOF_MARGIN = 1.5;
/** Blocks past the edge of the crowd that the fireworks are lit from. */
export const LAUNCH_GAP = 4;
/** Blocks the search for room to stand goes out to at most. Hard limit: the search must end; a town's reach is under it, and past it the ground is not the town's. */
const SEARCH_LIMIT = 96;
/** Salts of the hashes that move a guest in their cell, and pick the side the fireworks are lit from. */
const JITTER_SALT = 51, LAUNCH_SALT = 52;

/** The evening leg of the day (schedule.js LEGS): the occasion starts when it does. SEMANTIC BINDING: festival-evening */
export const EVENING_LEG = LEGS.find(l => l.name === "evening");

/**
 * Pure function. A time of day on the occasion's own day: the day runs from START_TIME to START_TIME + 1, so the small hours of the night count above 1.
 *
 * @param {number} tod - time of day 0..1
 * @returns {number} START_TIME to START_TIME + 1
 * @example occasionTime(0.62) // 0.62
 * @example occasionTime(0.05) // 1.05 (the small hours belong to the evening before)
 */
export const occasionTime = tod => (tod < START_TIME ? tod + 1 : tod);

/**
 * Pure function. The time at which a share of the arrivals have happened: the arrival of the guest who makes the count reach `share` of them.
 *
 * @param {number[]} times - arrival times, any order @param {number} share - 0..1
 * @returns {number} a time of `times`
 * @example quantileTime([0.6, 0.55, 0.58, 0.9], 0.75) // 0.6
 * @example quantileTime([0.7], 0.8) // 0.7
 */
export function quantileTime(times, share) {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];
}

/**
 * Pure function. The test "no roof over this point": a point is roof-free when it is further than ROOF_MARGIN from every built lot (a lot's roof and eaves reach out a block or so past its walls).
 *
 * @param {Array<{kind: string, x0: number, z0: number, x1: number, z1: number}>} lots - a town's lots (empty plots are not buildings)
 * @returns {(x: number, z: number) => boolean}
 * @example roofFree([{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6}])(10, 3) // true (3 blocks past the wall)
 * @example roofFree([{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6}])(8, 3) // false (1 block past the wall, under the eave)
 * @example roofFree([{kind: "plot", x0: 0, z0: 0, x1: 6, z1: 6}])(3, 3) // true (nothing is built on a plot)
 */
export const roofFree = lots => { const built = lots.filter(l => l.kind !== "plot"); return (x, z) => built.every(l => x < l.x0 - ROOF_MARGIN || x > l.x1 + 1 + ROOF_MARGIN || z < l.z0 - ROOF_MARGIN || z > l.z1 + 1 + ROOF_MARGIN); };

/**
 * Pure function. The cells a crowd stands on: open cells with no roof near them, nearest the stage first, in front of the stage (not behind its line), one cell for each guest, each guest moved a little
 * inside their cell so they do not stand in rows. The `ids` come nearest-first (the guests who live nearest take the front, as they get there first); the ground is as wide as it needs to be.
 *
 * @param {{open: (x: number, z: number) => boolean, clear: (x: number, z: number) => boolean, stage: number[], facing: number[]|null, ids: number[], salt: number}} o
 *   open = walkable cell test (integers); clear = no roof over this point; stage = [x, z]; facing = unit [x, z] the stage's front looks along, or null for all round (the square); salt = the occasion's id
 * @returns {Map<number, number[]>} guest id -> [x, z]
 * @example [...crowdSpots({open: () => true, clear: () => true, stage: [10.5, 10.5], facing: [0, 1], ids: [7, 8, 9], salt: 1}).values()].every(([x, z]) => z > 10.5 - GROUND_SIDE) // true
 * @example crowdSpots({open: () => true, clear: () => true, stage: [0.5, 0.5], facing: null, ids: Array.from({length: 40}, (_, i) => i), salt: 1}).size // 40
 */
export function crowdSpots({open, clear, stage, facing, ids, salt}) {
  const x0 = Math.floor(stage[0]), z0 = Math.floor(stage[1]);
  for (let radius = Math.ceil(GROUND_NEAREST) + 1; radius <= SEARCH_LIMIT; radius *= 2) {
    const cells = [];
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
      const cx = x0 + dx, cz = z0 + dz, mx = cx + 0.5 - stage[0], mz = cz + 0.5 - stage[1], d = Math.hypot(mx, mz);
      if (d < GROUND_NEAREST || d > radius || (facing && mx * facing[0] + mz * facing[1] < -GROUND_SIDE) || !open(cx, cz) || !clear(cx + 0.5, cz + 0.5)) continue;
      cells.push({cx, cz, d, angle: Math.atan2(mz, mx)});
    }
    if (cells.length < ids.length) continue;
    cells.sort((a, b) => a.d - b.d || a.angle - b.angle);
    return new Map(ids.map((id, i) => {
      const {cx, cz} = cells[i], jx = (hash01(id, salt * 7 + JITTER_SALT) - 0.5) * 2 * GROUND_JITTER, jz = (hash01(id, salt * 7 + JITTER_SALT + 1) - 0.5) * 2 * GROUND_JITTER;
      return [id, [cx + 0.5 + jx, cz + 0.5 + jz]];
    }));
  }
  throw new Error(`gathering: no room for ${ids.length} guests within ${SEARCH_LIMIT} blocks of the stage at ${stage}`);
}

/**
 * Pure function. The spot the fireworks are lit from: beside the crowd (to the side of the stage's front, a side picked by the occasion), past its edge by LAUNCH_GAP, on the open ground nearest that point
 * with no roof over it and clear of the guests.
 *
 * @param {{open: (x: number, z: number) => boolean, clear: (x: number, z: number) => boolean, stage: number[], facing: number[]|null, spots: number[][], salt: number}} o - spots = where the guests stand
 * @returns {number[]} [x, z]
 * @example launchSpot({open: () => true, clear: () => true, stage: [0.5, 0.5], facing: [0, 1], spots: [[0.5, 3.5], [1.5, 3.5]], salt: 1}).length // 2
 */
export function launchSpot({open, clear, stage, facing, spots, salt}) {
  const reach = Math.max(GROUND_NEAREST, ...spots.map(s => Math.hypot(s[0] - stage[0], s[1] - stage[1])));
  const sign = hash01(salt, LAUNCH_SALT) < 0.5 ? -1 : 1, angle = hash01(salt, LAUNCH_SALT + 1) * 2 * Math.PI;
  const side = facing ? [-facing[1] * sign, facing[0] * sign] : [Math.cos(angle), Math.sin(angle)];
  const ideal = [stage[0] + side[0] * (reach + LAUNCH_GAP), stage[1] + side[1] * (reach + LAUNCH_GAP)];
  const free = (cx, cz) => open(cx, cz) && clear(cx + 0.5, cz + 0.5) && spots.every(s => Math.hypot(s[0] - cx - 0.5, s[1] - cz - 0.5) >= 1);
  for (let radius = 0; radius <= SEARCH_LIMIT; radius++) {
    let best = null;
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
      const cx = Math.floor(ideal[0]) + dx, cz = Math.floor(ideal[1]) + dz, d = Math.hypot(cx + 0.5 - ideal[0], cz + 0.5 - ideal[1]);
      if (free(cx, cz) && (!best || d < best.d)) best = {cx, cz, d};
    }
    if (best) return [best.cx + 0.5, best.cz + 0.5];
  }
  throw new Error(`gathering: no open ground to light the fireworks from near ${ideal}`);
}

/**
 * Pure function. The times of one evening's steps (see the file header), from the guests' arrivals.
 *
 * @param {{kind: "festival"|"wedding"|"funeral", from: number, daySeconds: number, arrivals: number[], performer: number|null, song: {seconds: number}|null, shells: number, dry: boolean}} o
 *   from = the occasion time the guests set off at (the evening leg's start); arrivals = the occasion time each guest is at their spot; performer = the occasion time the singer is at the stage (null: the
 *   town has none); song = the song they play (null: none suits); shells = how many shells the sim's show has; dry = no rain at the start (the fireworks need it)
 * @returns {{kind: string, from: number, ready: number, songFrom: number|null, songTo: number|null, watchFrom: number|null, shellTimes: number[], watchTo: number|null, leave: number}}
 *   ready = most guests are there; watchFrom..watchTo = the crowd looks at the sky; leave = they walk home from this time
 * @example programOf({kind: "festival", from: 0.54, daySeconds: 720, arrivals: [0.58, 0.6, 0.62, 0.63, 0.7], performer: 0.59, song: {seconds: 72}, shells: 3, dry: true}).songFrom // 0.63 (the fourth of five: the late guest dances in when he comes)
 * @example programOf({kind: "festival", from: 0.54, daySeconds: 720, arrivals: [0.58, 0.6], performer: null, song: null, shells: 2, dry: true}).songFrom // null (no performer: no song, no dancing)
 * @example programOf({kind: "festival", from: 0.54, daySeconds: 720, arrivals: [0.58, 0.6], performer: null, song: null, shells: 2, dry: false}).shellTimes // [] (rain: no fireworks)
 */
export function programOf({kind, from, daySeconds, arrivals, performer, song, shells, dry}) {
  const day = seconds => seconds / daySeconds, ready = quantileTime(arrivals, MOST_ARRIVED);
  const songFrom = song && performer !== null ? Math.max(ready, performer) : null, songTo = songFrom === null ? null : songFrom + day(song.seconds), after = songTo ?? ready;
  if (kind !== "festival") return {kind, from, ready, songFrom, songTo, watchFrom: null, shellTimes: [], watchTo: null, leave: Math.max(occasionTime(EVENING_LEG.to), ready + day(CEREMONY_SECONDS), after)};
  const lit = dry && shells > 0, watchFrom = lit ? Math.max(after, occasionTime(NIGHT)) : null, first = lit ? watchFrom + day(TURN_SECONDS) : null;
  const shellTimes = lit ? Array.from({length: shells}, (_, k) => first + day(k * SHELL_SECONDS)) : [], watchTo = lit ? shellTimes.at(-1) + day(BURST_SECONDS) : null;
  return {kind, from, ready, songFrom, songTo, watchFrom, shellTimes, watchTo, leave: watchTo ?? after};
}

/**
 * Pure function. Which step an evening is at: "before" (the evening has not begun), "gather" (walking there, standing, talking), "song", "watch" (the sky), "leave" (walking home).
 *
 * @param {{from: number, songFrom: number|null, songTo: number|null, watchFrom: number|null, watchTo: number|null, leave: number}} program @param {number} t - occasion time
 * @returns {"before"|"gather"|"song"|"watch"|"leave"}
 * @example phaseAt({from: 0.54, songFrom: 0.6, songTo: 0.7, watchFrom: 0.72, watchTo: 0.8, leave: 0.8}, 0.65) // "song"
 * @example phaseAt({from: 0.54, songFrom: 0.6, songTo: 0.7, watchFrom: 0.72, watchTo: 0.8, leave: 0.8}, 0.71) // "gather" (between the song and the shells)
 * @example phaseAt({from: 0.54, songFrom: null, songTo: null, watchFrom: null, watchTo: null, leave: 0.66}, 0.7) // "leave"
 */
export function phaseAt(program, t) {
  if (t < program.from) return "before";
  if (t >= program.leave) return "leave";
  if (program.songFrom !== null && t >= program.songFrom && t < program.songTo) return "song";
  if (program.watchFrom !== null && t >= program.watchFrom && t < program.watchTo) return "watch";
  return "gather";
}

/**
 * Pure function. Whether a guest dances: the song plays now and its singer can be heard where they stand (the song's gain at their distance from the stage, performers/mix.js).
 *
 * @param {string} phase - phaseAt @param {number} distance - blocks from the stage to the guest
 * @returns {boolean}
 * @example dances("song", 5) // true
 * @example dances("song", 20) // false (too far to hear)
 * @example dances("gather", 2) // false (no song, no dance)
 */
export const dances = (phase, distance) => phase === "song" && gainAt(distance) >= DANCE_MIN_GAIN;

/**
 * Pure function. The shell numbers whose time came between two times of the occasion's day (the shells of the show, in order). Times are half open: a shell at t1 is in the next frame's range.
 *
 * @param {number[]} shellTimes @param {number} t0 @param {number} t1 - t1 later than t0
 * @returns {number[]}
 * @example shellsBetween([0.7, 0.705, 0.71], 0.7, 0.706) // [1] (the shell at 0.7 was due before; 0.705 is in range)
 * @example shellsBetween([0.7, 0.705, 0.71], 0.6, 0.65) // []
 */
export const shellsBetween = (shellTimes, t0, t1) => shellTimes.flatMap((t, k) => (t > t0 && t <= t1 ? [k] : []));
