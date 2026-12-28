/**
 * What gnome performers sing and play (owner R247: "more music ... particularly ones where villagers perform"). One table of the songs gnomes perform, and the pure rule that
 * picks one for a performer. The songs are the opus files of music/songs/<theme>/<name>.json (made by the music agents); a performer only PLAYS them, positioned at itself
 * (performers/audio.js). They also join the ambient pool of their theme (music/songs.js), as any song file does.
 *
 * Time of day `tod` is 0..1 with the sun rising at 0 and setting at 0.5 (alive/dayphase.js); the gnomes' bedtime is 0.56 (alive/daily.js).
 */
import {hash3, seedToInt} from "../noise.js";

/** Site kinds (performers/sites.js): where a performance may happen. */
export const SITE_KINDS = ["plaza", "tavern", "camp", "festival"];

/**
 * The songs of the performers. `id` is the song key of the sidecar (music/songs.js songKey: "<theme>/<name>"), `kind` what sort of song it is, `sites` the places it suits,
 * `hours` the windows of the day [from, to) it suits, `act` how the performer shows it ("sing": standing, head up; "play_lute", "play_accordion": with `tool` in the hands, see occupations/poses.js
 * and gear.js) and `seconds` the length of the file. `seconds` only sizes the schedule slots (sites.js); the length that counts is the file's own (FileSong.duration), read when it plays.
 * `measured: false` marks a length that is an ESTIMATE because the file did not exist when this table was written; tests/performers295.mjs compares every length with its file (ffprobe) once it exists.
 */
export const SONGS = [
  {id: "town/lullaby-for-the-long-night", kind: "lullaby", sites: ["plaza", "tavern", "camp"], hours: [[0.44, 0.6]], act: "sing", seconds: 81.1, measured: true},
  {id: "town/harvest-home", kind: "harvest", sites: ["plaza", "festival", "tavern"], hours: [[0.04, 0.46]], act: "play_accordion", tool: "accordion", seconds: 78.65, measured: true},
  {id: "meadow/long-road", kind: "road", sites: ["camp", "plaza", "tavern"], hours: [[0, 0.4]], act: "play_lute", tool: "lute", seconds: 75.84, measured: true},
  {id: "town/plaza-dance", kind: "dance", sites: ["plaza", "festival"], hours: [[0.2, 0.5]], act: "play_accordion", tool: "accordion", seconds: 65.91, measured: true},
  {id: "ocean/net-song-for-the-harbour", kind: "shanty", sites: ["tavern", "plaza"], hours: [[0.04, 0.46]], act: "sing", seconds: 71.89, measured: true},
  {id: "cave/lament-for-the-lower-hall", kind: "lament", sites: ["camp", "tavern"], hours: [[0.46, 0.62]], act: "sing", seconds: 78.85, measured: true},
];

/** Pure function. A song of the table by its id; an unknown id is a bug and throws. @example songById("town/plaza-dance").kind // "dance" */
export function songById(id) {
  const song = SONGS.find(s => s.id === id);
  if (!song) throw new Error(`performers: no song "${id}" in the repertoire (${SONGS.map(s => s.id).join(", ")})`);
  return song;
}

/**
 * Pure function. Whether a time of day falls in one of a song's hour windows.
 *
 * @param {{hours: number[][]}} song @param {number} tod - 0..1
 * @returns {boolean}
 * @example inHours({hours: [[0.44, 0.6]]}, 0.5) // true
 * @example inHours({hours: [[0.44, 0.6]]}, 0.3) // false
 * @example inHours({hours: [[0, 0.4], [0.5, 0.58]]}, 0.55) // true (its second window)
 */
export const inHours = (song, tod) => song.hours.some(([from, to]) => tod >= from && tod < to);

/**
 * Pure function. The songs that suit a kind of site at a time of day, in table order.
 *
 * @param {string} siteKind - one of SITE_KINDS @param {number} tod - 0..1
 * @returns {object[]}
 * @example suitable("camp", 0.5).map(s => s.kind).join() // "lullaby,lament"
 * @example suitable("festival", 0.3).map(s => s.kind).join() // "harvest,dance"
 * @example suitable("camp", 0.9) // [] (nobody sings at that hour)
 */
export function suitable(siteKind, tod) {
  if (!SITE_KINDS.includes(siteKind)) throw new Error(`performers: unknown site kind "${siteKind}" (use ${SITE_KINDS.join(", ")})`);
  return SONGS.filter(s => s.sites.includes(siteKind) && inHours(s, tod));
}

/** Salt of the song pick hash (unused elsewhere). */
const PICK_SALT = 295;

/**
 * Pure function. The song a performer sings: one that suits the site and the hour, never the one it sang last, and (when the repertoire allows) none that another performer is singing
 * at this site now. The choice is a hash of the performer's seed, so the same performer at the same place and hour always sings the same song, and different seeds spread over every
 * suitable song. Returns null when nothing may be sung (no song suits the hour; or the only one that does is the one just sung): a performer then does not perform. Nothing is repaired.
 *
 * @param {number|string} seed - the performer's seed
 * @param {string} siteKind - one of SITE_KINDS @param {number} tod - 0..1
 * @param {string[]} [history] - song ids the performer sang before, oldest first (only the last one is excluded)
 * @param {string[]} [playing] - song ids other performers are singing at this site now
 * @returns {object|null} a SONGS row
 *
 * @example songFor(1, "camp", 0.5).kind === songFor(1, "camp", 0.5).kind // true (deterministic)
 * @example songFor(1, "camp", 0.5, ["meadow/long-road"]).id !== "meadow/long-road" // true (never the last one again)
 * @example songFor(1, "festival", 0.3, [], ["town/plaza-dance"]).id // "town/harvest-home" (the other performer has the dance)
 * @example songFor(1, "camp", 0.9) // null
 * @example songFor(1, "festival", 0.3, ["town/harvest-home"], ["town/plaza-dance"]).id // "town/plaza-dance" (all that is left, so two may share)
 */
export function songFor(seed, siteKind, tod, history = [], playing = []) {
  const last = history.at(-1), fresh = suitable(siteKind, tod).filter(s => s.id !== last);
  const free = fresh.filter(s => !playing.includes(s.id)), pool = free.length ? free : fresh;
  if (!pool.length) return null;
  return pool[hash3(seedToInt(seed), PICK_SALT, 0, 0) % pool.length];
}
