// Renders a COMPOSITION (src/game/music/compositions/<theme>/<name>.js, plain data, see schema.js) to the shipped opus.
//
//   node apps/voxel/tools/music/compose_render.mjs <theme>/<name> [--bank=PATH] [--voice=WAV] [--lufs=-18]
//
// How: every instrument track becomes its own MIDI file and is played by spessasynth_core (a SoundFont synthesizer, pure JS) with a real
// sampled sound bank (GeneralUser GS, see SOUND_BANK below) into a stereo stem WAV. The sung tracks come from Penguin Beats (the Penguin Voice):
// pass their render with --voice=WAV (voice_stem.mjs makes it). master.py then mixes the stems (per-instrument EQ, pan, a convolution room, bus
// compression, soft tape saturation, a limiter), sets the loudness, writes the opus and a numbers file for the listening page.
import {execFileSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer, audioToWav} from "spessasynth_core";
import {validateSong, INSTRUMENTS, songSeconds, songEndBeat} from "../../src/game/music/compositions/schema.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const VOXEL = join(ROOT, "apps/voxel");
/** The sound bank: GeneralUser GS (a free GM SoundFont, 30 MB); downloaded by `tools/music/get_sound_bank.sh`, never shipped (only the rendered opus is). */
const SOUND_BANK = join(ROOT, "agents/.scratchpad/music/sound_bank/GeneralUser-GS.sf2");
const WORK_DIR = join(ROOT, "agents/.scratchpad/music");
const OPUS_DIR = join(VOXEL, "public/audio/music");
const SAMPLE_RATE = 48000;
/** Ticks per quarter note of the MIDI we write: fine enough for any humanised start (1/480 beat = 1 ms at 125 BPM). */
const PPQ = 480;
/** The synth's own buffer, in frames: the interval of its modulator and LFO updates (the library recommends a small one). */
const SYNTH_BUFFER = 128;
/** Seconds the stems run after the last note, for the room's tail (master.py cuts what has died away). */
const RING_SECONDS = 10;
/** A stem may sound this long before its first note's time and still count as in place (the synth starts a note within one buffer; nothing sounds earlier). */
const ONSET_TOLERANCE_S = 0.05;
/** A sample above this magnitude counts as sound for the onset check (-60 dBFS). */
const ONSET_LEVEL = 1e-3;
/** GM controller numbers: reverb send and chorus send are zeroed (master.py makes the room), expression is left at full. */
const CC_REVERB = 91, CC_CHORUS = 93;

/** Pure function. A SMF (type 0, one channel) for one track of a song, as bytes; the notes are placed by beat, so tempo changes would not move them. */
function midiOf(song, track, ToneMidi) {
  const midi = new ToneMidi();
  midi.header.tempos.push({bpm: song.bpm, ticks: 0});
  midi.header.timeSignatures.push({ticks: 0, timeSignature: [song.beatsPerBar, 4]});
  const t = midi.addTrack();
  t.instrument.number = INSTRUMENTS[track.instrument];
  t.addCC({number: CC_REVERB, value: 0, ticks: 0});
  t.addCC({number: CC_CHORUS, value: 0, ticks: 0});
  for (const n of track.notes) t.addNote({midi: n.pitch, ticks: Math.round(n.beat * PPQ), durationTicks: Math.max(1, Math.round(n.dur * PPQ)), velocity: n.vel});
  return midi.toArray();
}

/**
 * Pure function. The time in seconds of the first sample louder than `level` in either channel, or null for a silent stem.
 *
 * @param {Float32Array} left
 * @param {Float32Array} right
 * @param {number} rate - samples per second
 * @param {number} level - magnitude counted as sound
 * @returns {number|null}
 * @example firstSound(new Float32Array([0, 0, 0.5, 0]), new Float32Array(4), 2, 1e-3) // 1
 * @example firstSound(new Float32Array(4), new Float32Array(4), 2, 1e-3) // null
 */
export function firstSound(left, right, rate, level) {
  for (let i = 0; i < left.length; i++) if (Math.abs(left[i]) > level || Math.abs(right[i]) > level) return i / rate;
  return null;
}

/**
 * Command, async. Renders one MIDI to a stereo WAV (Float32 arrays through spessasynth_core) of `seconds`, with the shared sound bank, and fails when
 * the stem sounds before `firstNoteS` (a track out of place).
 */
async function renderStem(midiBytes, bank, seconds, firstNoteS) {
  const synth = new SpessaSynthProcessor(SAMPLE_RATE, {eventsEnabled: false});
  synth.soundBankManager.addSoundBank(bank, "main");
  await synth.ready;
  synth.setSystemParameter("autoAllocateVoices", true); // no voice limit: a long pedalled chord must not steal its own notes
  const seq = new SpessaSynthSequencer(synth);
  // The sequencer's default skipToFirstNoteOn jumps to the MIDI's first note. Each track is its own MIDI, so a track that enters at bar 20 played from
  // time 0 (found 2026-12-29 by the music2 composers). Every track must keep its own place in the song. It must be off BEFORE the song loads:
  // loading sets the time to 0, which is where the skip happens.
  seq.skipToFirstNoteOn = false;
  seq.loadNewSongList([BasicMIDI.fromArrayBuffer(midiBytes.buffer.slice(midiBytes.byteOffset, midiBytes.byteOffset + midiBytes.byteLength))]);
  seq.play();
  const frames = Math.ceil(seconds * SAMPLE_RATE), left = new Float32Array(frames), right = new Float32Array(frames);
  for (let done = 0; done < frames; done += SYNTH_BUFFER) {
    seq.processTick();
    synth.process(left, right, done, Math.min(SYNTH_BUFFER, frames - done));
  }
  const onset = firstSound(left, right, SAMPLE_RATE, ONSET_LEVEL);
  if (onset !== null && onset < firstNoteS - ONSET_TOLERANCE_S) throw new Error(`compose_render: a stem sounds at ${onset.toFixed(2)} s but its first note is at ${firstNoteS.toFixed(2)} s (track out of place)`);
  return new Uint8Array(audioToWav([left, right], SAMPLE_RATE));
}

/**
 * Pure function. Numbers that describe the composition itself (not the sound): notes per minute, the share of the song with no note sounding at all (deliberate silence),
 * the median pitch, the 12-bin pitch-class histogram (shares, C first) and the longest phrase (seconds between pauses of half a second or more in the busiest track).
 */
function songStats(song) {
  const seconds = songSeconds(song), notes = song.tracks.flatMap(t => t.notes), lead = song.tracks[0]; // the first track is the lead: its rests are the song's rests
  const spans = lead.notes.map(n => [n.beat, n.beat + n.dur]).sort((a, b) => a[0] - b[0]);
  let sounding = 0, cursor = 0;
  for (const [a, b] of spans) { if (b > cursor) { sounding += b - Math.max(a, cursor); cursor = b; } }
  const pitches = notes.map(n => n.pitch).sort((a, b) => a - b), histogram = Array(12).fill(0);
  for (const n of notes) histogram[n.pitch % 12] += 1;
  const gapBeats = 0.5 * song.bpm / 60;
  let longest = 0, from = null, last = null;
  for (const n of [...lead.notes].sort((a, b) => a.beat - b.beat)) {
    if (last !== null && n.beat - last > gapBeats) { longest = Math.max(longest, last - from); from = null; }
    if (from === null) from = n.beat;
    last = Math.max(last ?? 0, n.beat + n.dur);
  }
  if (from !== null) longest = Math.max(longest, last - from);
  const round = x => Math.round(x * 100) / 100;
  return {composed_seconds: round(seconds), silence_share: round(1 - sounding / songEndBeat(song)), median_pitch: pitches[pitches.length >> 1], pitch_classes: histogram.map(c => round(c / notes.length)), longest_phrase_s: round(longest * 60 / song.bpm)};
}

async function main() {
  const [id] = process.argv.slice(2).filter(a => !a.startsWith("--"));
  const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith("--")).map(a => { const [k, v] = a.slice(2).split("="); return [k, v ?? true]; }));
  if (!/^[\w-]+\/[\w-]+$/.test(id ?? "")) throw new Error("usage: node compose_render.mjs <theme>/<name> [--bank=PATH] [--voice=WAV] [--lufs=-18]");
  const song = validateSong((await import(pathToFileURL(join(VOXEL, "src/game/music/compositions", `${id}.js`)))).SONG);
  if (song.id !== id) throw new Error(`compose_render: ${id}.js exports a song with id "${song.id}"`);
  const bankPath = opt.bank ?? SOUND_BANK;
  if (!existsSync(bankPath)) throw new Error(`compose_render: the sound bank ${bankPath} is missing; run apps/voxel/tools/music/get_sound_bank.sh`);
  const ToneMidi = createRequire(join(VOXEL, "package.json"))("@tonejs/midi").Midi;
  const bytes = readFileSync(bankPath), bank = SoundBankLoader.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const seconds = songSeconds(song), dir = join(WORK_DIR, id);
  mkdirSync(dir, {recursive: true});
  const stems = [];
  for (const [i, track] of song.tracks.entries()) {
    if (track.instrument === "voice") continue;
    const file = join(dir, `stem${i}.wav`), t0 = Date.now();
    const firstNoteS = Math.min(...track.notes.map(n => n.beat)) * 60 / song.bpm;
    writeFileSync(file, await renderStem(midiOf(song, track, ToneMidi), bank, seconds + RING_SECONDS, firstNoteS));
    console.log(`compose_render: ${track.name} first note at ${firstNoteS.toFixed(2)} s`);
    console.log(`compose_render: ${track.name} (${track.instrument}, ${track.notes.length} notes) -> ${file} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    stems.push({file, name: track.name, instrument: track.instrument, pan: track.pan, level: track.level, reverb: track.reverb, filter: track.filter ?? null, wobble: track.wobble ?? 0, delay: track.delay ?? null});
  }
  const voices = song.tracks.filter(t => t.instrument === "voice");
  const voice = opt.voice ? {file: resolve(opt.voice), tracks: voices.map(v => ({name: v.name, pan: v.pan, level: v.level, reverb: v.reverb}))} : null;
  if (voices.length && !voice) throw new Error(`compose_render: ${id} has sung tracks; render them with voice_stem.mjs and pass --voice=WAV`);
  const plan = {id, title: song.title, seconds, bpm: song.bpm, room: song.room ?? "hall", stems, voice, noteCount: song.tracks.reduce((a, t) => a + t.notes.length, 0), lastOnset: Math.max(...song.tracks.flatMap(t => t.notes.map(n => n.beat))) * 60 / song.bpm, moods: song.moods,
    out: join(OPUS_DIR, `${id}.opus`), report: join(ROOT, "agents/reports/music295_audio", `${id.replace("/", "__")}.json`), stats: songStats(song)};
  const planFile = join(dir, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan, null, 1));
  execFileSync("python3", [join(HERE, "master.py"), planFile, ...(opt.lufs ? [`--target_lufs=${opt.lufs}`] : [])], {stdio: "inherit", cwd: HERE});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error); process.exit(1); });
