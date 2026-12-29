/**
 * Song files: pure helpers for the audio-file songs of the music system (original music made with Penguin Beats, rendered to opus).
 * A song is one sidecar JSON, `songs/<theme>/<name>.json`, next to nothing else: the audio is `public/audio/music/<theme>/<name>.opus`.
 * The sidecar format is specified in `apps/voxel/tools/music/README.md`. Node-safe: no browser globals, no Vite.
 */

/** Folder of the audio files, relative to the page (like the voice clips). */
export const AUDIO_DIR = "audio/music/";
/** Prefix of a song's piece id, which keeps it apart from the converted pieces (numbers) and the scores (names). */
export const FILE_PREFIX = "file:";
/** The two pools of a theme (themes.js). */
const POOLS = ["day", "night"];
/** Fields a sidecar may have; any other field is a typo and an error. */
const FIELDS = ["title", "theme", "pool", "file", "loop", "gain", "world", "exclusive", "credit", "moods"];

/**
 * Pure function. The id of a song from its sidecar path.
 *
 * @param {string} path - any path ending in `<theme>/<name>.json`
 * @returns {string} `<theme>/<name>`
 * @example songKey("./songs/meadow/morning-fields.json") // "meadow/morning-fields"
 */
export function songKey(path) {
  const match = /([^/]+)\/([^/]+)\.json$/.exec(path);
  if (!match) throw new Error(`songs: "${path}" is not a songs/<theme>/<name>.json path`);
  return `${match[1]}/${match[2]}`;
}

/**
 * Pure function. A sidecar checked and completed: the defaults filled in, every mistake an error that names the file.
 *
 * Fields: title (string, required), theme (a theme id, required, must match the folder), pool ("day" | "night", required),
 * file (opus path under audio/music/, default `<theme>/<name>.opus`), loop ({start, end} seconds, default the whole file),
 * moods (words of the moment the song suits: dawn, day, dusk, night, rain, snow, tense; the pick leans to a song whose mood fits, pick.js), gain (linear loudness trim, default 1), world (play only in that world, default every world), exclusive (true: the
 * generated pieces of this theme and pool are not played, the scored Clair de Lune stays), credit (a line for Settings, About).
 *
 * @param {object} raw - the parsed JSON
 * @param {string} path - where it came from (for messages)
 * @param {string[]} themeIds - the valid theme ids
 * @returns {{key: string, title: string, theme: string, pool: string, file: string, loop: {start: number, end: number|null}, gain: number, world: string|null, exclusive: boolean, credit: string|null}}
 * @example parseSidecar({title: "Morning Fields", theme: "meadow", pool: "day"}, "songs/meadow/morning-fields.json", ["meadow"]).file // "meadow/morning-fields.opus"
 */
export function parseSidecar(raw, path, themeIds) {
  const key = songKey(path), [folder, name] = key.split("/"), fail = why => { throw new Error(`songs: ${path}: ${why}`); };
  for (const field of Object.keys(raw)) if (!FIELDS.includes(field)) fail(`unknown field "${field}" (use ${FIELDS.join(", ")})`);
  if (typeof raw.title !== "string" || !raw.title) fail("title is missing");
  if (!themeIds.includes(raw.theme)) fail(`theme "${raw.theme}" is not a theme id`);
  if (raw.theme !== folder) fail(`theme "${raw.theme}" does not match the folder "${folder}"`);
  if (!POOLS.includes(raw.pool)) fail(`pool must be "day" or "night", not "${raw.pool}"`);
  const loop = {start: 0, end: null, ...raw.loop}, gain = raw.gain ?? 1;
  if (!(loop.start >= 0) || (loop.end !== null && !(loop.end > loop.start))) fail(`loop {start: ${loop.start}, end: ${loop.end}} is not 0 <= start < end`);
  if (!(gain > 0) || !Number.isFinite(gain)) fail(`gain ${gain} is not a positive number`);
  const moods = raw.moods ?? [];
  if (!Array.isArray(moods) || moods.some(m => typeof m !== "string" || !m)) fail("moods must be a list of words (dawn, day, dusk, night, rain, snow, tense)");
  return {key, title: raw.title, theme: raw.theme, pool: raw.pool, file: raw.file ?? `${folder}/${name}.opus`, loop, gain, world: raw.world ?? null, exclusive: raw.exclusive === true, credit: raw.credit ?? null, moods};
}

/**
 * Pure function. The arrangement object of a song, in the shape the music engine keeps in a theme's pool (engine.js startPerformance
 * recognises it by `file`). `trim` is the sidecar gain; the stems of the generated pieces do not exist.
 *
 * @param {object} song - a parsed sidecar
 * @returns {{piece: string, file: object, trim: number, world: string|null, lead: null, bass: null, pad: null, color: null, perc: null, score: false}}
 * @example songArrangement({key: "meadow/a", file: "meadow/a.opus", loop: {start: 0, end: null}, gain: 1.2, world: null}).piece // "file:meadow/a"
 */
export function songArrangement(song) {
  const {key, file, loop, gain, world, moods} = song;
  return {piece: FILE_PREFIX + key, file: {url: AUDIO_DIR + file, loop}, trim: gain, world, moods, lead: null, bass: null, pad: null, color: null, perc: null, score: false};
}

/**
 * Pure function. The pool of a theme and variant: the generated arrangements plus the songs of that pool. An exclusive song drops the
 * generated arrangements that are not scores (a score, Clair de Lune, always stays). Songs come last, so the calibration keys
 * (`theme.set.index` of the generated pieces) do not move.
 *
 * @param {object[]} generated - the theme's own arrangements for this pool
 * @param {object[]} songs - parsed sidecars of this theme and pool
 * @returns {object[]}
 * @example mergePool([{piece: 5, score: false}, {piece: "clair", score: true}], [{key: "a/b", file: "a/b.opus", loop: {start: 0, end: null}, gain: 1, world: null, exclusive: true}]).map(a => a.piece) // ["clair", "file:a/b"]
 */
export function mergePool(generated, songs) {
  const kept = songs.some(s => s.exclusive) ? generated.filter(a => a.score) : generated;
  return [...kept, ...songs.map(songArrangement)];
}

/**
 * Pure function. The songs of a theme and pool.
 *
 * @param {object[]} songs - all parsed sidecars
 * @example songsFor([{theme: "cave", pool: "day"}, {theme: "cave", pool: "night"}], "cave", "night").length // 1
 */
export const songsFor = (songs, theme, pool) => songs.filter(s => s.theme === theme && s.pool === pool);

/**
 * A pool with fewer pieces than this (that play in every world) borrows the songs of its kin themes. Taste, not a hard limit: five songs of two to four minutes
 * with the "sometimes" silences last about forty minutes before a round of the shuffle bag starts again (pick.js pickFromBag). Not approved by owner.
 */
export const MIN_POOL = 5;
/**
 * Themes whose songs suit each other's places, nearest first (invented, not approved by owner). The Age theme (every Age, the Frontier on its roads) had one
 * song by day and one piece by night; it borrows the open-country songs.
 */
export const KIN = {
  age: ["meadow", "forest", "sky"], title: ["meadow"], meadow: ["forest"], forest: ["meadow"], wild: ["meadow", "forest"], swamp: ["forest"], mushroom: ["forest"],
  snow: ["mountain"], mountain: ["snow", "sky"], sky: ["mountain"], dinoland: ["forest"], cave: ["deep"], deep: ["cave"], crystal: ["nookCrystal"], town: ["meadow"],
};

/**
 * Pure function. The songs a pool borrows: when the pool has fewer than MIN_POOL pieces for every world, the songs of the same pool of each kin theme in KIN order
 * (only songs for every world, none it holds already) until it has MIN_POOL. They are appended, so the calibration keys of the generated pieces do not move.
 *
 * @param {object[]} pool - the theme's own pool (mergePool)
 * @param {object[]} songs - all parsed sidecars
 * @param {string} theme @param {string} pool name ("day" | "night")
 * @returns {object[]} arrangements (songArrangement) to append
 * @example kinSongs([], [{key: "meadow/a", theme: "meadow", pool: "day", file: "meadow/a.opus", loop: {start: 0, end: null}, gain: 1, world: null}], "age", "day").map(a => a.piece) // ["file:meadow/a"]
 * @example kinSongs([1, 2, 3, 4, 5].map(i => ({piece: i, world: null})), [], "age", "day") // [] (five pieces: nothing borrowed)
 */
export function kinSongs(pool, songs, theme, poolName) {
  const out = [], have = new Set(pool.map(a => String(a.piece)));
  let open = pool.filter(a => !a.world).length;
  for (const kin of KIN[theme] ?? []) for (const song of songsFor(songs, kin, poolName)) {
    if (open >= MIN_POOL) return out;
    const a = songArrangement(song);
    if (song.world || have.has(a.piece)) continue;
    out.push(a); have.add(a.piece); open++;
  }
  return out;
}

/**
 * Pure function. The line for Settings, About.
 *
 * @param {object} song - a parsed sidecar
 * @param {string} themeName - display name of the theme
 * @returns {string}
 * @example creditLine({title: "Morning Fields", credit: null}, "Meadow") // "Morning Fields (Meadow): original, made with Penguin Beats."
 */
export const creditLine = (song, themeName) => song.credit ?? `${song.title} (${themeName}): original, made with Penguin Beats.`;
