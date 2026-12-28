// Renders the SUNG tracks of a composition (instrument "voice", see src/game/music/compositions/schema.js) with the Penguin Voice of Penguin Beats
// into one dry mono-ish WAV (the room, EQ and mix are made by master.py).
//
//   node apps/voxel/tools/music/voice_stem.mjs <theme>/<name> [--tail=4]
//
// Writes agents/.scratchpad/music/<theme>/<name>/voice.wav; pass it to compose_render.mjs with --voice=. Like render.mjs it starts the Beats dev server and a
// headless Chromium (run it through agents/.scratchpad/tools/browser_slot.sh on the shared machine).
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createChannel, createEffect, PALETTE} from "../../../beats/src/model/project.js";
import {pattern, arrange, buildProject, masterTrack} from "../../../beats/src/demos/compose.js";
import {barTicks} from "../../../beats/src/model/time.js";
import {validateSong} from "../../src/game/music/compositions/schema.js";
import {renderWav} from "./render.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
/** Beats ticks per quarter note (compose.js: a 4/4 bar is 384 ticks). */
const TICKS_PER_BEAT = 96;
/** The look of the sung voice: formant shift (a larger value is a smaller, brighter singer), brightness, breath, vibrato depth (cents), portamento (s) and gain. */
export const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};
const DEFAULT_TAIL = 4;
/** A master stage that does almost nothing (master.py does the dynamics): Beats' default loudness stage would squash the dry voice. */
const NEUTRAL_LOUDNESS = {threshold: 0, ratio: 1, makeup: 0};

/**
 * Pure function (apart from ids). A Beats project holding only the sung tracks of a song, one channel per voice track, one pattern, no effects.
 *
 * @param {object} song - a validated composition with at least one track of the instrument "voice"
 * @param {object} [look] - voice parameters over VOICE_LOOK
 * @returns {object} Beats project JSON
 */
export function voiceProject(song, look = {}) {
  const voices = song.tracks.filter(t => t.instrument === "voice");
  if (!voices.length) throw new Error(`voice_stem: ${song.id} has no sung track`);
  const bar = barTicks({num: song.beatsPerBar, den: 4}), end = Math.max(...voices.flatMap(t => t.notes.map(n => n.beat + n.dur)));
  const bars = Math.ceil(end / song.beatsPerBar);
  const channels = voices.map(t => createChannel(t.name, "voice", {...VOICE_LOOK, ...look, ...(t.look ?? {})}, {pan: 0, volume: 0.9}));
  const master = masterTrack([createEffect("eq", {lowCut: 20})], 0.8, NEUTRAL_LOUDNESS);
  channels.forEach(c => { c.mixer = master.id; });
  const parts = channels.map((c, i) => [c, voices[i].notes.map(n => ({tick: Math.round(n.beat * TICKS_PER_BEAT), dur: Math.max(1, Math.round(n.dur * TICKS_PER_BEAT)), pitch: n.pitch, vel: n.vel, lyric: n.lyric, ph: n.ph}))]);
  const vocal = pattern("Voice", bars, PALETTE[1], parts, bar);
  const sections = [{name: "Song", bars, play: {Voice: vocal}}];
  return buildProject({name: song.title, bpm: song.bpm, timeSig: {num: song.beatsPerBar, den: 4}, channels, mixer: [master], arrangement: arrange(sections, [{name: "Voice", color: PALETTE[1]}], bar)});
}

async function main() {
  const [id] = process.argv.slice(2).filter(a => !a.startsWith("--"));
  const tail = Number((process.argv.find(a => a.startsWith("--tail=")) ?? `--tail=${DEFAULT_TAIL}`).slice(7));
  if (!/^[\w-]+\/[\w-]+$/.test(id ?? "")) throw new Error("usage: node voice_stem.mjs <theme>/<name> [--tail=4]");
  const song = validateSong((await import(pathToFileURL(join(ROOT, "apps/voxel/src/game/music/compositions", `${id}.js`)))).SONG);
  await renderWav(voiceProject(song), join(ROOT, "agents/.scratchpad/music", id, "voice.wav"), tail);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error); process.exit(1); });
