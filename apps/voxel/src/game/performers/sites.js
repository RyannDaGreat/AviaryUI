/**
 * Where and when gnomes perform. A SITE is a place with a stage spot: a plaza (the centre of a town, hamlet or city), a tavern (the bar of a Rec Hall), a camp (a camp fire) or a
 * festival (a town in the hours before its fireworks show). Which performances a site has on a day is a pure function of the world seed, the site and the day: its SCHEDULE. Nothing is
 * saved: the schedule is recomputed from the seed, the day and the clock, so SAVES ARE UNAFFECTED (a save written before this existed loads and plays exactly the same).
 *
 * Time of day `tod` is 0..1 (sun rises at 0, sets at 0.5); a day is DAY_SECONDS (alive/daily.js) long.
 */
import {hash3, rand01, seedToInt} from "../noise.js";
import {DAY_SECONDS} from "../alive/daily.js";
import {SONGS, SITE_KINDS, songFor} from "./repertoire.js";
import {gatherSeconds, BOW_SECONDS, APPLAUSE_SECONDS, walkSeconds, LEAVE_DISTANCE} from "./state.js";

/**
 * How each kind of site is used: the window of the day [from, to) that its performances fall in, and the chance that a slot of the window is used on a day (how busy the site is; the
 * slots themselves are as many as fit the window, see `slotsOf`). Camps sing at dusk, taverns in the evening, plazas by day, festivals before the show (their window comes from the show).
 */
export const SITE_RULES = {
  plaza: {window: [0.0, 0.5], chance: 0.7},
  tavern: {window: [0.2, 0.68], chance: 0.6},
  camp: {window: [0.42, 0.66], chance: 0.6},
  festival: {window: [0.0, 0.5], chance: 1},
};
/** Blocks within which the performer is picked from the gnomes about (a gnome farther than this is not walked in from across the village), and the speed that sizes the walk. */
export const PICK_RADIUS = 24, NOMINAL_SPEED = 2.2;
/** Seconds the player has, after a slot starts, to come near for it to be played (a performer needs this long to reach the stage and start; later the stage is empty again, never half a song). */
export const START_GRACE = 45;
/** Salts of the slot hashes (unused elsewhere). */
const CHANCE_SALT = 1, WHO_SALT = 2, JITTER_SALT = 3;

/**
 * Pure function. The seconds one performance of a song occupies a stage at most: the walk in from the edge of the pick radius, the gather, the song, the bow, the applause and the walk out.
 *
 * @param {number} songSeconds
 * @returns {number}
 * @example slotSeconds(100).toFixed(0) // "170"
 */
export const slotSeconds = songSeconds => walkSeconds(PICK_RADIUS, NOMINAL_SPEED) + gatherSeconds(NOMINAL_SPEED) + songSeconds + BOW_SECONDS + APPLAUSE_SECONDS + walkSeconds(LEAVE_DISTANCE, NOMINAL_SPEED);

/**
 * Pure function. The longest slot a kind of site may need: its longest song, as a share of a day.
 *
 * @param {string} kind - one of SITE_KINDS
 * @returns {number} share of a day (0..1)
 * @example slotShare("camp").toFixed(3) // "0.210"
 */
export const slotShare = kind => slotSeconds(Math.max(...SONGS.filter(s => s.sites.includes(kind)).map(s => s.seconds))) / DAY_SECONDS;

/**
 * Pure function. The performances a site has on a day, in time order. The window is cut into as many equal cells as hold the site's longest slot (one stage cannot host two
 * performances at once), a slot sits in each cell at a hashed place, a hashed chance decides whether it is used, and its performer seed and song follow from the hashes (the song
 * never repeats the one before it on the day).
 *
 * @param {number|string} worldSeed
 * @param {{id: string, kind: string, window?: number[]}} site - `window` overrides the kind's (a festival's)
 * @param {number} day - whole days the world has run
 * @returns {Array<{index: number, start: number, who: number, song: object}>} start: tod
 *
 * @example slotsOf(7, {id: "plaza:0,0", kind: "plaza"}, 3).length <= 2 // true (the window holds two slots)
 * @example JSON.stringify(slotsOf(7, {id: "plaza:0,0", kind: "plaza"}, 3)) === JSON.stringify(slotsOf(7, {id: "plaza:0,0", kind: "plaza"}, 3)) // true (a function of seed, site and day)
 * @example slotsOf(7, {id: "x", kind: "festival", window: [0.2, 0.3]}, 1) // [] (the window is shorter than one slot)
 */
export function slotsOf(worldSeed, site, day) {
  if (!SITE_KINDS.includes(site.kind)) throw new Error(`performers: unknown site kind "${site.kind}"`);
  const rule = SITE_RULES[site.kind], [from, to] = site.window ?? rule.window, slot = slotShare(site.kind), count = Math.floor((to - from) / slot + 1e-9);
  const base = hash3(seedToInt(worldSeed), seedToInt(site.id), day, 0), cell = count ? (to - from) / count : 0, out = [];
  let history = [];
  for (let index = 0; index < count; index++) {
    if (rand01(hash3(base, index, CHANCE_SALT, 0)) >= rule.chance) continue;
    const start = from + index * cell + rand01(hash3(base, index, JITTER_SALT, 0)) * (cell - slot), who = hash3(base, index, WHO_SALT, 0), song = songFor(who, site.kind, start, history);
    if (!song) continue; // nothing suits that hour: no performance
    history = [...history, song.id];
    out.push({index, start, who, song});
  }
  return out;
}

/**
 * Pure function. The slot of a schedule that is due: it began no longer ago than START_GRACE.
 *
 * @param {Array<{start: number}>} slots @param {number} tod
 * @returns {object|null}
 * @example dueSlot([{start: 0.2}, {start: 0.4}], 0.205)?.start // 0.2 (3.6 s after it began)
 * @example dueSlot([{start: 0.2}], 0.3) // null (72 s after: too late)
 * @example dueSlot([{start: 0.2}], 0.19) // null (not yet)
 */
export const dueSlot = (slots, tod) => slots.find(s => tod >= s.start && (tod - s.start) * DAY_SECONDS < START_GRACE) ?? null;

/** Where in a Rec Hall (leisure/hallstaff.js: the bartender's spot is [38, -20] facing south) a tavern performance is staged: in front of the bar, facing the room. Unverified in a built hall; the stage cell is checked at run time. */
export const HALL_STAGE = {at: [38, -16], face: Math.PI};

/**
 * Query. The sites of the world known now: plazas (the towns, hamlets and cities the player has found), taverns (the Rec Halls), camps (the camp fires gnomes use) and festivals (a town
 * with a fireworks show to come today). Reads the game; changes nothing.
 *
 * @param {object} g - the game (`finds.pois`, `finds.fireworks`, `finds.day`, `leisure.halls`, `alive.life`)
 * @returns {Array<{id: string, kind: string, x: number, z: number, y?: number, face?: number, window?: number[]}>}
 */
export function findSites(g) {
  const sites = [];
  for (const poi of g.finds?.pois?.values() ?? []) if (poi.type === "town" || poi.type === "hamlet" || poi.type === "city") sites.push({id: `plaza:${poi.key}`, kind: "plaza", x: poi.x + 0.5, z: poi.z + 0.5, face: 0});
  for (const show of g.finds?.fireworks?.shows.values() ?? []) {
    if (!show.plan) continue;
    const start = show.plan.startTod, town = show.town;
    sites.push({id: `festival:${town.key}`, kind: "festival", x: town.x + 0.5, z: town.z + 0.5, face: 0, window: [Math.max(0, start - 0.26), start - 0.01]});
  }
  for (const hall of g.leisure?.halls?.list ?? []) sites.push({id: `tavern:${hall.key}`, kind: "tavern", x: hall.o.x + HALL_STAGE.at[0] + 0.5, y: hall.o.y, z: hall.o.z + HALL_STAGE.at[1] + 0.5, face: HALL_STAGE.face});
  for (const [key, pot] of g.alive?.life?.pots ?? []) if (pot.kind === "fire" && !pot.kit) sites.push({id: `camp:${key}`, kind: "camp", x: pot.x, y: pot.y, z: pot.z, face: 0});
  return sites;
}
