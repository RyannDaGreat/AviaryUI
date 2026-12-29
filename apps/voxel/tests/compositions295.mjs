// music295 (owner R247, R251): the compositions (songs as plain data) and their rendered files.
//   every composition validates and is plain data; its id matches its path; it has a sidecar and an opus; the opus is as long as the composed song plus a ring-out;
//   sung tracks: one syllable per note, phonemes present, syllables in time order without overlap, every sung note inside the song; helpers of schema.js and author.js work as documented.
// Usage: node apps/voxel/tests/compositions295.mjs   (exit code 1 when a check fails)
import {execFileSync} from "node:child_process";
import {existsSync, readdirSync, readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {INSTRUMENTS, pitch, noteName, beatsToSeconds, songEndBeat, songSeconds, syllableTimes, validateSong, checkEffects} from "../src/game/music/compositions/schema.js";
import {chord, humanize, line, roll, rng, voiceLead} from "../src/game/music/compositions/author.js";
import {THEMES} from "../src/game/music/themes.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const COMPOSITIONS = join(ROOT, "src/game/music/compositions"), SONGS = join(ROOT, "src/game/music/songs"), AUDIO = join(ROOT, "public/audio/music");
/** The longest a ring-out may be past the last note (master.py cuts the tail where the room has died away, so it is the room's reverberation time plus the sample release). */
const MAX_RING_SECONDS = 14;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- helpers, as documented ----------
check("pitch and noteName", pitch("C4") === 60 && pitch("Eb3") === 51 && pitch("F#5") === 78 && noteName(60) === "C4" && noteName(78) === "F#5");
check("beatsToSeconds", beatsToSeconds(8, 60) === 8 && beatsToSeconds(6, 90) === 4);
check("songEndBeat and songSeconds", songEndBeat({tracks: [{notes: [{beat: 0, dur: 2}, {beat: 3, dur: 4}]}]}) === 7 && songSeconds({bpm: 60, tracks: [{notes: [{beat: 0, dur: 30}]}]}) === 30);
check("chord", eq(chord("C3", "maj7"), [48, 52, 55, 59]) && eq(chord("D3", "sus2"), [50, 52, 57]));
check("voiceLead", eq(voiceLead([48, 52, 55], [41, 45, 48]), [53, 57, 60]));
check("line", eq(line(8, [["D4", 0, 2], ["F#4", 2, 1, 0.6]], 0.5), [{beat: 8, dur: 2, pitch: 62, vel: 0.5}, {beat: 10, dur: 1, pitch: 66, vel: 0.6}]));
check("roll", eq(roll(0, [48, 55], 4, 0.25, 0.5), [{beat: 0, dur: 4, pitch: 48, vel: 0.5}, {beat: 0.25, dur: 3.75, pitch: 55, vel: 0.5}]));
check("rng is seeded", rng(7)() === rng(7)() && rng(7)() !== rng(8)());
check("humanize with no jitter keeps the notes", eq(humanize([{beat: 4, dur: 1, pitch: 60, vel: 0.5}], {seed: 1, timing: 0, vel: 0, length: 0, rubato: 0}), [{beat: 4, dur: 1, pitch: 60, vel: 0.5}]));
const jittered = humanize([{beat: 0, dur: 1, pitch: 60, vel: 0.5}, {beat: 8, dur: 1, pitch: 62, vel: 0.5}], {seed: 3});
check("humanize moves notes but never before 0 and keeps velocity in (0, 1]", jittered.every(n => n.beat >= 0 && n.vel > 0 && n.vel <= 1) && jittered[1].beat !== 8);
check("validateSong rejects a bad song", (() => { try { validateSong({id: "a/b", title: "T", theme: "a", pool: "day", moods: [], bpm: 60, beatsPerBar: 4, key: {tonic: "C", mode: "major"}, tracks: [{name: "P", instrument: "kazoo", pan: 0, level: 0, reverb: 0, notes: [{beat: 0, dur: 1, pitch: 60, vel: 0.5}]}]}); } catch (e) { return e.message.includes("unknown instrument"); } return false; })());
const effectError = track => { try { checkEffects(track, why => { throw new Error(why); }); } catch (e) { return e.message; } return null; };
check("checkEffects passes good effects and no effects", effectError({filter: [[0, 400], [16, 3000]], delay: {send: 0.3, beats: 0.75, feedback: 0.4}, wobble: 0.2}) === null && effectError({}) === null && effectError({filter: 1200}) === null);
check("checkEffects rejects a cutoff outside hearing, points out of order, runaway feedback, a negative wobble",
  effectError({filter: 5}).includes("outside") && effectError({filter: [[4, 400], [2, 800]]}).includes("in order") && effectError({delay: {send: 0.2, beats: 1, feedback: 0.95}}).includes("feedback") && effectError({wobble: -1}).includes("wobble"));
check("the new instruments are GM programs", ["kalimba", "koto", "shakuhachi", "crystal", "harpsichord"].every(n => Number.isInteger(INSTRUMENTS[n]) && INSTRUMENTS[n] >= 0 && INSTRUMENTS[n] < 128));

// ---------- every composition on disk ----------
const files = readdirSync(COMPOSITIONS, {withFileTypes: true}).filter(d => d.isDirectory()).flatMap(d =>
  readdirSync(join(COMPOSITIONS, d.name)).filter(f => f.endsWith(".js") && !f.endsWith("_words.js") && !f.endsWith("_tokens.js")).map(f => `${d.name}/${f.slice(0, -3)}`));
check("there are compositions", files.length > 0, `${files.length} compositions`);
const ids = new Set();
for (const id of files) {
  const {SONG} = await import(pathToFileURL(join(COMPOSITIONS, `${id}.js`)));
  const song = validateSong(SONG);
  ids.add(id);
  check(`${id}: id matches its path`, song.id === id);
  check(`${id}: plain data (survives JSON)`, eq(JSON.parse(JSON.stringify(song)), song));
  check(`${id}: theme and pool exist`, !!THEMES[song.theme] && ["day", "night"].includes(song.pool));
  const sidecar = join(SONGS, `${id}.json`), opus = join(AUDIO, `${id}.opus`);
  check(`${id}: has a sidecar that names the same song`, existsSync(sidecar) && (() => { const s = JSON.parse(readFileSync(sidecar, "utf8")); return s.theme === song.theme && s.pool === song.pool && s.title === song.title && eq(s.moods ?? [], song.moods); })());
  check(`${id}: has its opus`, existsSync(opus));
  if (existsSync(opus)) {
    const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", opus], {encoding: "utf8"})), composed = songSeconds(song);
    check(`${id}: the opus (${seconds.toFixed(1)} s) is the composed length (${composed.toFixed(1)} s) plus a ring-out of at most ${MAX_RING_SECONDS} s, never shorter`, seconds >= composed - 0.5 && seconds <= composed + MAX_RING_SECONDS);
  }
  // sung tracks: words and notes line up
  for (const track of song.tracks.filter(t => t.instrument === "voice")) {
    const notes = [...track.notes].sort((a, b) => a.beat - b.beat);
    check(`${id} / ${track.name}: every sung note has one syllable and its phonemes (held syllables "_" have none)`, notes.every(n => typeof n.lyric === "string" && n.lyric.length > 0 && Array.isArray(n.ph) && (n.lyric === "_" ? n.ph.length === 0 : n.ph.length > 0)));
    check(`${id} / ${track.name}: syllables follow one another without overlap`, notes.every((n, i) => i === 0 || n.beat >= notes[i - 1].beat + notes[i - 1].dur - 1e-9));
    check(`${id} / ${track.name}: sung inside a singable range`, notes.every(n => n.pitch >= 52 && n.pitch <= 84), `${Math.min(...notes.map(n => n.pitch))}..${Math.max(...notes.map(n => n.pitch))}`);
    const times = syllableTimes({...song, tracks: [track]});
    check(`${id} / ${track.name}: syllable times are in seconds and inside the song`, times.length === notes.length && times.every(t => t.start >= 0 && t.end <= songSeconds(song) + 1e-9));
    const longest = Math.max(...times.map(t => t.end - t.start)), shortest = Math.min(...times.map(t => t.end - t.start));
    check(`${id} / ${track.name}: syllables last between 0.1 s and 12 s`, shortest >= 0.1 && longest <= 12, `${shortest.toFixed(2)}..${longest.toFixed(2)} s`);
  }
  check(`${id}: every instrument is known`, song.tracks.every(t => t.instrument in INSTRUMENTS));
}
// every opus under a composition folder's theme that has a composition source has a sidecar (the other direction is music_files.mjs)
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
