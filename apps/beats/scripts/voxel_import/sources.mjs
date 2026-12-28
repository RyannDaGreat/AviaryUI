/**
 * Everything the game plays that is music, read from the game's own modules and turned into Beats projects. Each source kind is one
 * function returning `{entries, failures}`; an entry is `{id, name, kind, theme, themeName, pool, where, mood, description, source, frozen, credit, project}`.
 *
 *   song       song files: `apps/voxel/src/game/music/songs/<theme>/<name>.json` sidecars, each with a Beats source in `apps/voxel/tools/music/`
 *              (a `build()` module or a `.pbeats`). The project is the source itself: nothing is lost.
 *   composition  a song of `compositions/<theme>/<name>.js` (music295): plain note data, one channel per track, sung tracks as Penguin Voice channels with lyrics.
 *   arranged   the game's generated music: a public-domain piece plus a theme arrangement (themes.js) run through the game's own arranger
 *              (`engine.js buildPerformance`, seeded, so the same notes every time) into stems. Frozen from generative.
 *   scored     Clair de Lune, played by `score.js performScore` with its rubato and pedal. Frozen: the tempo map is baked into the note times.
 *   stinger    the five short phrases of `stingers.js`, in C major.
 *   muzak      the mall tune of `liminal/muzak.js`, four cycles of its loop.
 */
import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {compositionProject, performanceProject, projectStats} from "./build.mjs";
import {THEMES_INFO, STINGERS_INFO, whereText} from "./where.mjs";

/** Sources that sound the same piece in another place are listed once: Clair de Lune plays in many themes. */
const CLAIR_ID = "clair";
/** Tempo of a stinger project (quarter notes a minute): one second is 96 ticks, a stinger's own seconds stay readable. */
const STINGER_BPM = 60;
/** How many times the mall loop is written out (the game plays it for ever). */
const MUZAK_CYCLES = 4;
/** Velocities of the mall voices (the game's gains 0.16 piano, 0.22 bass, 0.05 pad, as note loudness), and the pad's chord tones. */
const MUZAK_VEL = {piano: 0.6, bass: 0.75, pad: 0.3};
const MUZAK_PAD_TONES = [1, 4];
/** The mall's ceiling speakers (muzak.js SPEAKER_LOW / SPEAKER_HIGH), as the master EQ cuts. */
const MUZAK_SPEAKER = {lowCut: 280, highCut: 3200};

/** Pure function. A file-name-safe id. @example slug("Gymnopedie No. 1") // "gymnopedie-no-1" */
export const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Query. The first documentation comment of a source file as one paragraph: its description of the song.
 *
 * @param {string} path
 * @returns {string} the text of the comment up to its first blank line, or "" when the file has none
 */
export function headerParagraph(path) {
  const match = /\/\*\*([\s\S]*?)\*\//.exec(readFileSync(path, "utf8"));
  if (!match) return "";
  const lines = match[1].split("\n").map(line => line.replace(/^\s*\* ?/, "").trimEnd());
  const first = lines.findIndex(line => line.trim()), end = lines.findIndex((line, index) => index > first && !line.trim());
  return lines.slice(first, end < 0 ? undefined : end).join(" ").replace(/\s+/g, " ").trim();
}

/** Query, async. A module of the game, by its path under apps/voxel/src/game/music/. */
const gameModule = (root, file) => import(pathToFileURL(join(root, "apps/voxel/src/game/music", file)));

/**
 * Query, async. Song files: every sidecar and the project its source builds.
 *
 * @param {string} root - the repo root
 * @returns {Promise<{entries: object[], failures: {id: string, why: string}[]}>}
 */
export async function songFiles(root) {
  const {parseSidecar} = await gameModule(root, "songs.js"), {THEMES, THEME_IDS} = await gameModule(root, "themes.js");
  const dir = join(root, "apps/voxel/src/game/music/songs"), compositions = join(root, "apps/voxel/src/game/music/compositions"), tools = join(root, "apps/voxel/tools/music");
  const entries = [], failures = [];
  for (const theme of readdirSync(dir).sort()) for (const file of readdirSync(join(dir, theme)).filter(name => name.endsWith(".json")).sort()) {
    const name = file.replace(/\.json$/, ""), id = `${theme}-${name}`;
    try {
      const song = parseSidecar(JSON.parse(readFileSync(join(dir, theme, file), "utf8")), `songs/${theme}/${file}`, THEME_IDS);
      const candidates = [join(tools, theme, `${name}.pbeats`), join(tools, theme, `${name}.mjs`), join(tools, "surface/songs", `${name}.mjs`)];
      const composition = join(compositions, theme, `${name}.js`);
      const source = candidates.find(existsSync) ?? (existsSync(composition) ? composition : null);
      if (!source) throw new Error(`no Beats source: put ${candidates[0]} or ${candidates[1]} (or surface/songs/${name}.mjs) there, or a composition at ${composition}`);
      let project;
      if (source === composition) project = compositionProject((await import(pathToFileURL(source))).SONG);
      else if (source.endsWith(".pbeats")) project = JSON.parse(readFileSync(source, "utf8"));
      else { const module = await import(pathToFileURL(source)); project = (module.default ?? module.build)(); }
      const info = THEMES_INFO[song.theme], pick = THEMES[song.theme].pick;
      project.name = song.title;
      entries.push({id, name: song.title, kind: source === composition ? "composition" : "song", theme: song.theme, themeName: THEMES[song.theme].name, pool: song.pool, where: whereText(song.theme, song.pool, pick, song.world),
        mood: song.moods?.length ? `${info.mood}; suits ${song.moods.join(", ")}` : info.mood, description: headerParagraph(source) || `An original song for ${THEMES[song.theme].name}, made with Penguin Beats.`, source: source.slice(root.length + 1),
        frozen: false, credit: song.credit, project});
    } catch (error) {
      failures.push({id, why: error.message});
    }
  }
  return {entries, failures};
}

/**
 * Query, async. The generated music: every theme arrangement run through the game's arranger.
 *
 * @param {string} root
 * @returns {Promise<{entries: object[], failures: object[]}>}
 */
export async function arrangedPieces(root) {
  const {THEMES, THEME_IDS, CREDITS} = await gameModule(root, "themes.js"), {buildPerformance} = await gameModule(root, "engine.js");
  const {LOADERS} = await gameModule(root, "scores/index.js");
  const entries = [], failures = [], clair = {places: []};
  const seen = new Map(); // `${theme}/${piece}` -> count, to tell a piece used twice in one theme apart
  for (const themeId of THEME_IDS) for (const pool of ["day", "night"]) for (const [index, arrangement] of THEMES[themeId][pool].entries()) {
    const theme = THEMES[themeId], id = `${themeId}-${pool}-${arrangement.piece}`;
    try {
      const data = (await LOADERS[arrangement.piece]()).default;
      const where = whereText(themeId, pool, theme.pick, arrangement.world);
      if (arrangement.score) { clair.places.push({themeId, where, arrangement, data}); continue; }
      const performance = buildPerformance(data, arrangement);
      const wet = Object.fromEntries(["lead", "bass", "pad", "color"].filter(stem => arrangement[stem]).map(stem => [stem, arrangement[stem].wet]));
      const count = seen.get(`${themeId}/${arrangement.piece}`) ?? 0; seen.set(`${themeId}/${arrangement.piece}`, count + 1);
      const name = count ? `${data.title} (${pool})` : data.title;
      entries.push({id, name, kind: "arranged", theme: themeId, themeName: theme.name, pool, where, mood: THEMES_INFO[themeId].mood,
        description: `${data.composer}, ${data.title}. A public-domain piece that the game's arranger re-voices for ${theme.name}: ${arrangement.bpm} BPM, ${data.key.mode}${arrangement.mode ? ` turned ${arrangement.mode.split(">")[1]}` : ""}. The intro bar and both passes of the game's performance are here, with the same notes every time (the arranger is seeded).`,
        source: `apps/voxel/src/game/music/pieces (piece ${arrangement.piece}) + themes.js ${themeId}.${pool}[${index}]`, frozen: true, credit: CREDITS[arrangement.piece] ?? null,
        project: performanceProject({name: data.title, bpm: arrangement.bpm, beatsPerBar: data.beatsPerBar, events: performance.events, wet})});
    } catch (error) {
      failures.push({id, why: error.message});
    }
  }
  if (clair.places.length) {
    const {arrangement, data} = clair.places[0], id = "clair-de-lune";
    try {
      const performance = buildPerformance(data, arrangement), bpm = Math.round(data.tempo.reduce((sum, [, pulse]) => sum + pulse, 0) / data.tempo.length * data.beatsPerPulse);
      const events = performance.events.map(event => ({...event, t: event.t - data.preroll}));
      const places = [...new Set(clair.places.map(place => place.where.replace(/^Plays /, "").replace(/\.$/, "")))];
      entries.push({id, name: data.title, kind: "scored", theme: "title", themeName: "Piano score", pool: "night", where: `Plays ${places.join("; ")}.`, mood: "slow, quiet, rubato",
        description: `${data.composer}, ${data.title} (${data.key.mode} key, 9/8). The game plays the whole score with a tempo map, dynamics, a pedal and a rolled chord. The rubato is baked into the note times at ${bpm} BPM, so the bar lines drift from the notes by design.`,
        source: "apps/voxel/src/game/music/scores/clair_de_lune.js + score.js performScore", frozen: true, credit: CREDITS[CLAIR_ID],
        project: performanceProject({name: data.title, bpm, beatsPerBar: data.beatsPerBar, events, wet: {lead: arrangement.lead.wet, bass: arrangement.bass.wet}})});
    } catch (error) {
      failures.push({id, why: error.message});
    }
  }
  return {entries, failures};
}

/**
 * Query, async. The stingers.
 *
 * @param {string} root
 * @returns {Promise<{entries: object[], failures: object[]}>}
 */
export async function stingers(root) {
  const {STINGERS, degreeNote} = await gameModule(root, "stingers.js");
  const entries = [], failures = [];
  for (const [key, stinger] of Object.entries(STINGERS)) {
    const id = `stinger-${key}`;
    try {
      const info = STINGERS_INFO[key];
      if (!info) throw new Error(`no line for the stinger "${key}" in scripts/voxel_import/where.mjs STINGERS_INFO`);
      const events = stinger.notes.map(([at, degree, dur, vel]) => ({t: at, stem: "lead", voice: stinger.voice, midi: [degree].flat().map(each => degreeNote(0, "major", each)), dur, vel}));
      entries.push({id, name: info.title, kind: "stinger", theme: null, themeName: "Stinger", pool: null, where: `Plays ${info.where}, over the music.`, mood: info.mood,
        description: `A short phrase of ${stinger.notes.length} notes, in C major here (the game puts it in the key of the music that is playing) on the ${stinger.voice} voice. The game ducks the music for ${stinger.duck} seconds.`,
        source: "apps/voxel/src/game/music/stingers.js", frozen: true, credit: null,
        project: performanceProject({name: info.title, bpm: STINGER_BPM, beatsPerBar: 4, events})});
    } catch (error) {
      failures.push({id, why: error.message});
    }
  }
  return {entries, failures};
}

/**
 * Query, async. The mall muzak.
 *
 * @param {string} root
 * @returns {Promise<{entries: object[], failures: object[]}>}
 */
export async function muzak(root) {
  const id = "mall-muzak";
  try {
    const {MUZAK_LOOP} = await import(pathToFileURL(join(root, "apps/voxel/src/game/liminal/muzak.js")));
    const {BPM, CHORDS, STEPS_PER_CHORD, PATTERN} = MUZAK_LOOP, eighth = 60 / BPM / 2, events = [];
    for (let cycle = 0; cycle < MUZAK_CYCLES; cycle++) CHORDS.forEach((chord, chordIndex) => {
      const start = (cycle * CHORDS.length + chordIndex) * STEPS_PER_CHORD;
      events.push({t: start * eighth, stem: "pad", voice: "pad", midi: chord.slice(...MUZAK_PAD_TONES), dur: STEPS_PER_CHORD * eighth, vel: MUZAK_VEL.pad});
      for (let step = 0; step < STEPS_PER_CHORD; step++) {
        const t = (start + step) * eighth;
        if (step % 4 === 0) events.push({t, stem: "bass", voice: "bass", midi: chord[0] - 12, dur: eighth * 2, vel: MUZAK_VEL.bass});
        if (PATTERN[step] >= 0) events.push({t, stem: "lead", voice: "pluck", midi: chord[PATTERN[step]], dur: eighth, vel: MUZAK_VEL.piano});
      }
    });
    const project = performanceProject({name: "Mall Muzak", bpm: BPM, beatsPerBar: 4, events, masterEffects: [["eq", MUZAK_SPEAKER]]});
    return {entries: [{id, name: "Mall Muzak", kind: "muzak", theme: null, themeName: "Backrooms", pool: null,
      where: "Plays in the Backrooms mall, through small ceiling speakers: faint from far away, clear once the mall is awake.", mood: "cheerful, slightly too slow, empty",
      description: `An easy-listening loop in D major at ${BPM} BPM: four chords of two bars, a soft arpeggio, a round bass and a pad. The game plays it for ever; ${MUZAK_CYCLES} cycles are written out. The master EQ cuts to the speaker band (${MUZAK_SPEAKER.lowCut} to ${MUZAK_SPEAKER.highCut} Hz) like the game.`,
      source: "apps/voxel/src/game/liminal/muzak.js", frozen: true, credit: null, project}], failures: []};
  } catch (error) {
    return {entries: [], failures: [{id, why: error.message}]};
  }
}

/** Order of the kinds in the list: the composed songs first, then the arranged pieces, the score, the mall, the stingers. */
export const KIND_ORDER = ["song", "composition", "arranged", "scored", "muzak", "stinger"];

/**
 * Query, async. Every source, merged and put in list order (kind, then the theme order of the game, then name); ids must be unique.
 *
 * @param {string} root
 * @returns {Promise<{entries: object[], failures: {id: string, why: string}[]}>}
 */
export async function allSources(root) {
  const {THEME_IDS} = await gameModule(root, "themes.js");
  const parts = await Promise.all([songFiles(root), arrangedPieces(root), stingers(root), muzak(root)]);
  const entries = parts.flatMap(part => part.entries), failures = parts.flatMap(part => part.failures);
  const ids = new Set();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`voxel_import: two songs have the id "${entry.id}"`);
    ids.add(entry.id);
    Object.assign(entry, projectStats(entry.project));
  }
  const order = entry => [KIND_ORDER.indexOf(entry.kind), THEME_IDS.indexOf(entry.theme), entry.name];
  entries.sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]); });
  return {entries, failures};
}
