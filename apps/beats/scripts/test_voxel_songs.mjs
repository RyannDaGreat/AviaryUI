/**
 * Node test of the Penguin Voxel songs in Beats (run: node apps/beats/scripts/test_voxel_songs.mjs; exits 1 on the first failed group,
 * after printing every failed check).
 *
 *   1. The built-in demos are all still listed, in order, with their names (23 before the Voxel section existed).
 *   2. The committed files equal what the importer gives now (nothing stale, nothing hand-edited) and every sidecar of the game has a song.
 *   3. Every Voxel song loads into the Beats model (normalizeProject), has notes that compile to events, and its tempo and length match its
 *      source in the game: song files exactly (the project is the source's own), generated pieces to a tick.
 */
import {readFileSync, readdirSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {DEMOS} from "../src/demos/index.js";
import {inflateProject} from "../src/demos/voxel/inflate.js";
import {matchesQuery} from "../src/demos/match.js";
import {normalizeProject, compileEvents, songLength} from "../src/model/project.js";
import {PPQ} from "../src/model/time.js";
import {allSources} from "./voxel_import/sources.mjs";
import {outputFiles} from "./import_voxel_songs.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = join(ROOT, "apps/beats/src/demos/voxel");
/** The built-in demos before the Voxel section: id -> name, in list order. Adding a demo to the end is fine (update this list); removing, renaming or reordering one is not. */
const ORIGINAL_DEMOS = [
  ["floe-motion", "Floe Motion"], ["snowfall-tapes", "Snowfall Tapes"], ["aurora-drive", "Aurora Drive"], ["glacier-breaks", "Glacier Breaks"], ["emperor-drift", "Emperor Drift"],
  ["pixel-floe", "Pixel Floe"], ["iceberg-alley", "Iceberg Alley"], ["slush-light", "Slush Light"], ["rink-boogie", "Rink Boogie"], ["snow-day-sprint", "Snow Day Sprint"],
  ["blizzard-highway", "Blizzard Highway"], ["black-ice", "Black Ice"], ["thin-ice-dub", "Thin Ice Dub"], ["last-stand", "Last Stand"], ["still-water", "Still Water"],
  ["ferry-waltz", "Ferry Waltz"], ["ice-song", "Ice Song"], ["flight-under-ice", "Flight Under Ice"], ["neon-tide", "Neon Tide"], ["static-bloom", "Static Bloom"],
  ["glass-harbor", "Glass Harbor"], ["deep-current", "Deep Current"], ["mayday-signal", "Mayday Signal"],
];
/** Seconds the length of a generated piece may differ from the game's: one tick of rounding, at the slowest tempo (a tick is 60 / (bpm * 96) s). */
const TICK_SLACK = 1.5;

const failures = [];
const check = (ok, what) => { if (!ok) { failures.push(what); console.error(`FAIL ${what}`); } };

// 1. the built-in demos
check(DEMOS.length >= ORIGINAL_DEMOS.length, `built-in demos: ${DEMOS.length} listed, ${ORIGINAL_DEMOS.length} before the Voxel section`);
ORIGINAL_DEMOS.forEach(([id, name], index) => check(DEMOS[index]?.id === id && DEMOS[index]?.name === name, `built-in demo ${index + 1} is ${id} "${name}" (found ${DEMOS[index]?.id} "${DEMOS[index]?.name}")`));
console.log(`built-in demos: ${DEMOS.length} listed (before: ${ORIGINAL_DEMOS.length})`);
check(matchesQuery("snow cold", ["Frost Clock", "Snow", "cold"]) && !matchesQuery("piano", ["Hearthlight"]), "matchesQuery");

// 2. the files are what the importer gives now
const {entries, failures: unconverted} = await allSources(ROOT);
check(unconverted.length === 0, `songs the importer cannot convert: ${unconverted.map(each => `${each.id} (${each.why})`).join("; ")}`);
const expected = outputFiles(entries);
for (const [path, text] of expected) check(readFileSync(join(OUT, path), "utf8") === text, `${path} differs from the importer's output (run apps/beats/scripts/import_voxel_songs.mjs)`);
const onDisk = readdirSync(join(OUT, "songs")).map(name => `songs/${name}`);
check(onDisk.length === entries.length && onDisk.every(path => expected.has(path)), `songs folder holds ${onDisk.length} files, the importer makes ${entries.length}`);
const sidecars = readdirSync(join(ROOT, "apps/voxel/src/game/music/songs")).flatMap(theme => readdirSync(join(ROOT, "apps/voxel/src/game/music/songs", theme)).filter(name => name.endsWith(".json")));
const fromSidecars = entries.filter(entry => ["song", "composition"].includes(entry.kind)).length;
check(fromSidecars === sidecars.length, `${sidecars.length} song files in the game, ${fromSidecars} converted`);

// 3. every song loads and matches its source
const index = JSON.parse(readFileSync(join(OUT, "index.json"), "utf8"));
const music = path => import(pathToFileURL(join(ROOT, "apps/voxel/src/game/music", path)));
const {THEMES} = await music("themes.js"), {buildPerformance} = await music("engine.js"), {LOADERS} = await music("scores/index.js");
const lastStartSeconds = events => Math.max(...events.map(event => event.t));
for (const meta of index) {
  const label = `${meta.id}`;
  const project = normalizeProject(inflateProject(JSON.parse(readFileSync(join(OUT, `songs/${meta.id}.json`), "utf8"))));
  const {events} = compileEvents(project, "song");
  check(events.length > 0, `${label}: no notes play`);
  const stored = project.patterns.flatMap(pattern => Object.values(pattern.notes).flat());  // patterns repeat in the playlist, so events can outnumber stored notes
  check(stored.length === meta.notes, `${label}: ${stored.length} stored notes, index says ${meta.notes}`);
  check(new Set(stored.map(note => note.id)).size === stored.length, `${label}: note ids are not unique`);
  check(meta.where && meta.mood && meta.description && meta.name, `${label}: missing where, mood, description or name`);
  check(meta.channels === project.channels.length && project.channels.every(channel => project.mixer.some(track => track.id === channel.mixer)), `${label}: channel routing`);
  const seconds = tick => tick * 60 / (project.bpm * PPQ), lastStart = seconds(Math.max(...events.map(event => event.tick)));
  check(Math.abs(seconds(songLength(project)) - meta.seconds) < 1e-9, `${label}: index length ${meta.seconds} s, project ${seconds(songLength(project))} s`);
  if (meta.kind === "song") {
    const entry = entries.find(each => each.id === meta.id), source = entry.project;
    check(project.bpm === source.bpm, `${label}: tempo ${project.bpm}, source ${source.bpm}`);
    check(songLength(project) === songLength(source), `${label}: length ${songLength(project)} ticks, source ${songLength(source)}`);
    check(JSON.stringify(project.timeSig) === JSON.stringify(source.timeSig), `${label}: time signature`);
  } else if (meta.kind === "composition") {
    const {SONG} = await import(pathToFileURL(join(ROOT, meta.source))), sourceNotes = SONG.tracks.reduce((sum, track) => sum + track.notes.length, 0);
    check(project.bpm === SONG.bpm, `${label}: tempo ${project.bpm}, composition ${SONG.bpm}`);
    check(stored.length === sourceNotes, `${label}: ${stored.length} notes, composition ${sourceNotes}`);
    check(project.channels.length === SONG.tracks.length, `${label}: ${project.channels.length} channels, composition ${SONG.tracks.length} tracks`);
    const lastBeat = Math.max(...SONG.tracks.flatMap(track => track.notes.map(n => n.beat)));
    check(Math.abs(lastStart - lastBeat * 60 / SONG.bpm) < TICK_SLACK / (SONG.bpm / 60 * PPQ), `${label}: last note at ${lastStart} s, composition ${lastBeat * 60 / SONG.bpm} s`);
    const sungTracks = SONG.tracks.filter(track => track.instrument === "voice");
    check(project.channels.filter(channel => channel.instrument.type === "voice").length === sungTracks.length, `${label}: sung channels`);
    check(stored.filter(note => note.lyric !== undefined).length === sungTracks.reduce((sum, track) => sum + track.notes.length, 0), `${label}: lyrics lost`);
  } else if (meta.kind === "arranged") {
    const [theme, pool, piece] = [meta.theme, meta.pool, meta.id.split("-").at(-1)];
    const arrangement = THEMES[theme][pool].find(each => String(each.piece) === piece), data = (await LOADERS[arrangement.piece]()).default;
    const performance = buildPerformance(data, arrangement);
    check(project.bpm === arrangement.bpm, `${label}: tempo ${project.bpm}, game ${arrangement.bpm}`);
    check(Math.abs(lastStart - lastStartSeconds(performance.events)) < TICK_SLACK / (arrangement.bpm / 60 * PPQ), `${label}: last note at ${lastStart} s, game ${lastStartSeconds(performance.events)} s`);
    check(meta.notes === performance.events.reduce((sum, event) => sum + [event.midi].flat().length, 0), `${label}: ${meta.notes} notes, game ${performance.events.reduce((sum, event) => sum + [event.midi].flat().length, 0)}`);
  }
}
console.log(`${index.length} Voxel songs checked: ${["song", "composition", "arranged", "scored", "muzak", "stinger"].map(kind => `${index.filter(meta => meta.kind === kind).length} ${kind}`).join(", ")}`);
if (failures.length) { console.error(`${failures.length} checks failed`); process.exit(1); }
console.log("OK");
