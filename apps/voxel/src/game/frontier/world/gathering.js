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
 * @param {number[][]} [covered] - cells [x, z] with a roof that is no lot (the market stalls' awnings); a point within a cell of one is under a roof
 * @returns {(x: number, z: number) => boolean}
 * @example roofFree([{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6}])(10, 3) // true (3 blocks past the wall)
 * @example roofFree([{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6}])(8, 3) // false (1 block past the wall, under the eave)
 * @example roofFree([{kind: "plot", x0: 0, z0: 0, x1: 6, z1: 6}])(3, 3) // true (nothing is built on a plot)
 * @example roofFree([], [[10, 10]])(11.5, 10.5) // false (an awning is over the cell beside it)
 */
export const roofFree = (lots, covered = []) => {
  const built = lots.filter(l => l.kind !== "plot"), under = new Set(covered.map(([x, z]) => `${x},${z}`));
  return (x, z) => built.every(l => x < l.x0 - ROOF_MARGIN || x > l.x1 + 1 + ROOF_MARGIN || z < l.z0 - ROOF_MARGIN || z > l.z1 + 1 + ROOF_MARGIN) && ![-1, 0, 1].some(dx => [-1, 0, 1].some(dz => under.has(`${Math.floor(x) + dx},${Math.floor(z) + dz}`)));
};

/** Cells between two guests' places along x and along z: a guest (or a pair, which takes two cells along x) has a place of its own with a body's room round it, so a dance is seen as dancers and not a crush. */
export const PLACE_X = 3, PLACE_Z = 2;
/** A cell is roomy when this share of the square of cells reaching ROOMY_REACH round it is open ground with no roof near: nobody stands in a lane, and a lane two blocks wide is not room. */
export const ROOMY_REACH = 1, ROOMY_SHARE = 0.8;
/** Blocks from the stage within which every guest must fit for a ground to be wide enough: a little past where the song stops being heard well enough to dance to (DANCE_MIN_GAIN, about 8.4 blocks), so the edge listens. */
export const WIDE_REACH = 12;
/** Blocks from the stage within which a real light (the square's fire and lamps, a tavern veranda's lanterns) lights it. */
export const LIGHT_REACH = 7;
/** The cost, in blocks of reach, of a ground with no real light at its stage when grounds are compared (invented, not approved by owner). */
export const UNLIT_COST = 4;

/**
 * Pure function. Whether a cell is open ground with room round it: at least ROOMY_SHARE of the cells in the square reaching ROOMY_REACH round it are open and have no roof near.
 *
 * @param {(x: number, z: number) => boolean} open @param {(x: number, z: number) => boolean} clear @param {number} cx @param {number} cz - the cell
 * @returns {boolean}
 * @example roomy(() => true, () => true, 5, 5) // true (open all round)
 * @example roomy((x, z) => z === 5, () => true, 5, 5) // false (a lane one cell wide)
 */
export function roomy(open, clear, cx, cz) {
  if (!open(cx, cz) || !clear(cx + 0.5, cz + 0.5)) return false; // the cell itself is open ground
  let free = 0;
  for (let dx = -ROOMY_REACH; dx <= ROOMY_REACH; dx++) for (let dz = -ROOMY_REACH; dz <= ROOMY_REACH; dz++) if (open(cx + dx, cz + dz) && clear(cx + dx + 0.5, cz + dz + 0.5)) free++;
  return free >= ROOMY_SHARE * (2 * ROOMY_REACH + 1) ** 2;
}

/**
 * Pure function. The places a crowd can stand on round a stage: the roomy cells of a lattice (PLACE_X by PLACE_Z cells, anchored at the stage), nearest the stage first, in front of the stage when it has a
 * front, none within GROUND_NEAREST of it. A place is `pair` when the cell beside it (one more along x) is roomy too: two friends can stand side by side there.
 *
 * @param {{open: Function, clear: Function, stage: number[], facing: number[]|null, reach: number}} o - reach = blocks from the stage
 * @returns {Array<{cx: number, cz: number, d: number, pair: boolean}>} nearest first
 * @example standingPlaces({open: () => true, clear: () => true, stage: [10.5, 10.5], facing: null, reach: 8}).every(p => p.d >= GROUND_NEAREST && p.d <= 8) // true
 * @example standingPlaces({open: (x, z) => z === 10, clear: () => true, stage: [10.5, 10.5], facing: null, reach: 8}).length // 0 (a lane has no room)
 */
export function standingPlaces({open, clear, stage, facing, reach}) {
  const x0 = Math.floor(stage[0]), z0 = Math.floor(stage[1]), places = [];
  for (let dx = -Math.floor(reach / PLACE_X) * PLACE_X; dx <= reach; dx += PLACE_X) for (let dz = -Math.floor(reach / PLACE_Z) * PLACE_Z; dz <= reach; dz += PLACE_Z) {
    const cx = x0 + dx, cz = z0 + dz, mx = cx + 0.5 - stage[0], mz = cz + 0.5 - stage[1], d = Math.hypot(mx, mz);
    if (d < GROUND_NEAREST || d > reach || (facing && mx * facing[0] + mz * facing[1] < -GROUND_SIDE) || !roomy(open, clear, cx, cz)) continue;
    places.push({cx, cz, d, pair: roomy(open, clear, cx + 1, cz), angle: Math.atan2(mz, mx)});
  }
  return places.sort((a, b) => a.d - b.d || a.angle - b.angle);
}

/**
 * Pure function. The units of a crowd: a pair of guests (two who may call on each other, spouses and friends, both going) or a guest alone; the ids come nearest-first and the units keep that order.
 *
 * @param {number[]} ids - guests, nearest first @param {(id: number) => number[]} callsOf - the ids a guest may call on
 * @returns {number[][]} units of one or two ids
 * @example pairUnits([1, 2, 3, 4], id => ({1: [3], 3: [1]})[id] ?? []) // [[1, 3], [2], [4]]
 */
export function pairUnits(ids, callsOf) {
  const going = new Set(ids), used = new Set(), units = [];
  for (const id of ids) {
    if (used.has(id)) continue;
    used.add(id);
    const mate = callsOf(id).find(m => going.has(m) && !used.has(m) && m !== id);
    if (mate !== undefined) used.add(mate);
    units.push(mate === undefined ? [id] : [id, mate]);
  }
  return units;
}

/**
 * Pure function. Gives every unit a place: nearest places to the first units, a pair a place with room beside it (when none is left the two stand apart), each guest moved a little inside their cell so they
 * do not stand in rows. Null when the places are too few.
 *
 * @param {Array<{cx: number, cz: number, d: number, pair: boolean}>} places - standingPlaces @param {number[][]} units - pairUnits @param {number} salt
 * @returns {{spots: Map<number, number[]>, reach: number}|null} guest id -> [x, z]; reach = blocks from the stage to the farthest place used
 * @example [...assignPlaces([{cx: 0, cz: 0, d: 3, pair: true}, {cx: 3, cz: 0, d: 4, pair: false}], [[1, 2], [3]], 1).spots.values()].length // 3
 */
export function assignPlaces(places, units, salt) {
  const taken = new Set(), spots = new Map(); let reach = 0;
  const jitter = (id, k) => (hash01(id, salt * 7 + JITTER_SALT + k) - 0.5) * 2 * GROUND_JITTER;
  const take = (id, place, beside) => { taken.add(place); reach = Math.max(reach, place.d); spots.set(id, [place.cx + (beside ? 1.5 : 0.5) + jitter(id, 0), place.cz + 0.5 + jitter(id, 1)]); };
  const next = pair => places.find(p => !taken.has(p) && (!pair || p.pair));
  for (const unit of units) {
    const place = unit.length === 2 ? next(true) : null;
    if (place) { take(unit[0], place, false); spots.set(unit[1], [place.cx + 1.5 + jitter(unit[1], 0), place.cz + 0.5 + jitter(unit[1], 1)]); continue; }
    for (const id of unit) { const alone = next(false); if (!alone) return null; take(id, alone, false); }
  }
  return {spots, reach};
}

/**
 * Pure function. The ground for a crowd round one stage: the smallest reach (starting at WIDE_REACH, doubling) at which every unit has a place. Null when no reach up to SEARCH_LIMIT has room.
 *
 * @param {{open: Function, clear: Function, stage: number[], facing: number[]|null, units: number[][], salt: number}} o
 * @returns {{spots: Map<number, number[]>, reach: number}|null}
 * @example groundFor({open: () => true, clear: () => true, stage: [0.5, 0.5], facing: null, units: [[1], [2]], salt: 1}).spots.size // 2
 */
export function groundFor({open, clear, stage, facing, units, salt}) {
  for (let reach = WIDE_REACH; reach <= SEARCH_LIMIT; reach *= 2) {
    const found = assignPlaces(standingPlaces({open, clear, stage, facing, reach}), units, salt);
    if (found) return found;
  }
  return null;
}

/** Blocks round a centre (the market square's) within which the best open field is looked for, and the step between the stages tried (invented, not approved by owner: the square's stalls and lamps stand within about 10 blocks of its centre). */
export const FIELD_SPAN = 16, FIELD_STEP = 3;
/** The cost, in blocks of reach, of each block between a stage and the nearest real light: a field beside a lamp beats a slightly tighter one in the dark (invented, not approved by owner). */
export const DARK_COST = 0.5;

/**
 * Pure function. The best open field for a crowd near a centre: among the stages on a grid round it (FIELD_SPAN, FIELD_STEP), the one where the units fit with the least reach, counting each block from
 * the nearest light as DARK_COST blocks more. Null when no stage has room. This is how a town whose square is lined with stalls still gathers on open ground: beside the stalls, not in the lane between them.
 *
 * @param {{open: Function, clear: Function, around: number[], units: number[][], salt: number, lights: number[][]}} o - lights = [x, z] of the fire and lamps
 * @returns {{stage: number[], reach: number, lit: boolean}|null}
 * @example bestField({open: () => true, clear: () => true, around: [50, 50], units: [[1], [2]], salt: 1, lights: [[52, 50]]}).stage.length // 2
 */
export function bestField({open, clear, around, units, salt, lights}) {
  let best = null;
  for (let dx = -FIELD_SPAN; dx <= FIELD_SPAN; dx += FIELD_STEP) for (let dz = -FIELD_SPAN; dz <= FIELD_SPAN; dz += FIELD_STEP) {
    const stage = [Math.floor(around[0]) + dx + 0.5, Math.floor(around[1]) + dz + 0.5];
    if (!open(Math.floor(stage[0]), Math.floor(stage[1])) || !clear(stage[0], stage[1])) continue;
    const found = groundFor({open, clear, stage, facing: null, units, salt});
    if (!found) continue;
    const dark = lights.length ? Math.min(...lights.map(l => Math.hypot(l[0] - stage[0], l[1] - stage[1]))) : Infinity, cost = found.reach + DARK_COST * (Number.isFinite(dark) ? dark : 0);
    if (!best || cost < best.cost) best = {stage, reach: found.reach, lit: dark <= LIGHT_REACH, cost};
  }
  return best && {stage: best.stage, reach: best.reach, lit: best.lit};
}

/**
 * Pure function. Picks where the crowd gathers among the candidate grounds (the hall's forecourt, the square, the open field beside the square's stalls): of those wide enough (every guest within WIDE_REACH of
 * the stage) the one with the tightest crowd, counting UNLIT_COST blocks more for a ground with no real light; when none is wide enough, the one whose crowd needs the least reach. The `why` says it in words for the guests' cards.
 *
 * @param {Array<{name: string, stage: number[], facing: number[]|null, lit: boolean, open: Function, clear: Function}>} candidates - best liked first
 * @param {number[][]} units - pairUnits @param {number} salt
 * @returns {{name: string, stage: number[], facing: number[]|null, lit: boolean, spots: Map<number, number[]>, reach: number, why: string}}
 * @example pickGround([{name: "the hall's forecourt", stage: [0.5, 0.5], facing: null, lit: true, open: () => true, clear: () => true}], [[1]], 1).name // "the hall's forecourt"
 */
export function pickGround(candidates, units, salt) {
  const tried = candidates.map(c => ({...c, ...(groundFor({...c, units, salt}) ?? {spots: null, reach: Infinity})}));
  const cost = c => c.reach + (c.lit ? 0 : UNLIT_COST), fits = tried.filter(c => c.reach <= WIDE_REACH), chosen = [...(fits.length ? fits : tried)].sort((a, b) => (fits.length ? cost(a) - cost(b) : a.reach - b.reach))[0];
  if (!chosen.spots) throw new Error(`gathering: no ground with room for ${units.flat().length} guests within ${SEARCH_LIMIT} blocks of ${candidates.map(c => c.name).join(" or ")}`);
  const guests = units.flat().length, others = tried.filter(c => c !== chosen).map(c => (c.spots ? `${c.name} would stretch the crowd ${Math.ceil(c.reach)} blocks` : `${c.name} has no room`)), light = chosen.lit ? " and it is lit by the town's own fire and lanterns" : "";
  return {...chosen, why: `The town gathers at ${chosen.name}: ${guests} guests stand within ${Math.ceil(chosen.reach)} blocks of the singer${light}${others.length ? `; ${others.join(", ")}` : ""}.`};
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
