/**
 * Offline render: the same rig and scheduler as live playback, run on an OfflineAudioContext. The scheduler is pumped
 * chunk by chunk (the context is suspended between chunks), so voices are created close to when they sound and torn
 * down when they end, instead of the whole song existing as nodes at once.
 */
import {compileEvents} from "../model/project.js";
import {secondsPerTick} from "../model/time.js";
import {Rig} from "./rig.js";
import {Scheduler} from "./scheduler.js";

/** Seconds of the song scheduled per chunk: big enough that suspend/resume overhead is small. */
export const RENDER_CHUNK_SECONDS = 2;
/** Web Audio renders in blocks of this many frames; suspend times snap to it. */
const RENDER_QUANTUM = 128;
/** Output channels of a render. */
const RENDER_CHANNELS = 2;
/** Chunks scheduled ahead of the render position: the notes of a chunk boundary must exist before the context reaches it. */
const SCHEDULE_AHEAD_CHUNKS = 2;
/** The offline context's length is fixed when it is made, so it gets this much extra for the mixer's delay (which is cut off the front); a longer delay is an error. */
const LATENCY_HEADROOM_SECONDS = 0.5;
/** The song starts this long after frame 0 of the context (cut off the front too). Chromium's compressors start with an envelope at full scale that takes about 0.1 s to settle, so a note at time 0 would come out up to 14 dB quiet. */
const WARMUP_SECONDS = 0.1;

/**
 * Pure function. Bytes of a base64 string.
 *
 * @param {string} text
 * @returns {ArrayBuffer}
 * @example new Uint8Array(base64Bytes("AQID"))  // Uint8Array [1, 2, 3]
 */
export function base64Bytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

/**
 * Command. Decode the project's user samples that the bank does not hold yet and put them in the bank as `user:<id>`.
 * A sample that cannot be decoded throws an error that names it.
 *
 * @param {BaseAudioContext} context - decodes (and resamples to its rate)
 * @param {{[id: string]: {name: string, data: string}}} samples - project.samples
 * @param {Map<string, AudioBuffer>} bank
 */
export async function decodeSamples(context, samples, bank) {
  for (const [id, sample] of Object.entries(samples ?? {})) {
    const key = `user:${id}`;
    if (bank.has(key)) continue;
    try {
      bank.set(key, await context.decodeAudioData(base64Bytes(sample.data)));
    } catch (error) {
      throw new Error(`The sample "${sample.name}" could not be decoded: ${error.message}`);
    }
  }
}

/**
 * Pure function. Seconds of the song (or of one pattern loop) at the project's tempo.
 *
 * @param {object} project
 * @param {"song"|"pattern"} mode
 * @param {string|null} patternId
 * @returns {number}
 * @example // 4 bars (1536 ticks) at 120 BPM: renderSeconds(project, "song", null)  // 8
 */
export function renderSeconds(project, mode, patternId) {
  return compileEvents(project, mode, patternId).length * secondsPerTick(project.bpm);
}

/**
 * Pure function. The first `skip` frames cut off every channel of a render (the mixer's own delay), keeping `length` frames.
 *
 * @param {Float32Array[]} channels
 * @param {number} skip
 * @param {number} length
 * @returns {Float32Array[]}
 * @example trimFrames([Float32Array.of(0, 0, 1, 2, 3)], 2, 2)  // [Float32Array [1, 2]]
 */
export function trimFrames(channels, skip, length) {
  return channels.map(channel => channel.slice(skip, skip + length));
}

/**
 * Command, async. Render a project to an AudioBuffer. The mixer delays the sound a few milliseconds (compressor
 * lookahead); the render includes that and cuts it off the front, so the first note sits at frame 0.
 *
 * @param {object} project
 * @param {{mode: "song"|"pattern", patternId: string|null, tailSeconds: number, bank: Map<string, AudioBuffer>, sampleRate: number}} options
 * @returns {Promise<AudioBuffer>} stereo, (song seconds + tail) × sampleRate frames
 */
export async function renderProject(project, {mode, patternId, tailSeconds, bank, sampleRate}) {
  const seconds = renderSeconds(project, mode, patternId);
  if (!(seconds > 0)) throw new Error(mode === "song" ? "Nothing to render: the playlist has no clips." : "Nothing to render: the pattern is empty or missing.");
  const wanted = Math.ceil((seconds + tailSeconds) * sampleRate);
  const frames = wanted + Math.ceil(LATENCY_HEADROOM_SECONDS * sampleRate);
  const context = new OfflineAudioContext({numberOfChannels: RENDER_CHANNELS, length: frames, sampleRate});
  const rig = new Rig(context, bank);
  const once = {...project, loop: {...project.loop, enabled: false}};  // a render plays the song once, whatever the loop says
  rig.apply(once);
  await rig.ready();  // WebSurge channels load their engine and preset first
  const delay = Math.round(rig.latency() * sampleRate);
  const warmup = Math.round(WARMUP_SECONDS * sampleRate);
  if (delay + warmup > frames - wanted) throw new Error(`The mixer delays the sound by ${((delay + warmup) / sampleRate * 1000).toFixed(0)} ms, more than a render can make room for (${LATENCY_HEADROOM_SECONDS * 1000} ms).`);
  const scheduler = new Scheduler(context, rig);
  scheduler.begin({project: once, mode, patternId, fromTick: 0, startTime: WARMUP_SECONDS, metronome: false});
  const pumpTo = until => {
    scheduler.pump(WARMUP_SECONDS + Math.min(until, seconds));
    rig.flush(until < seconds ? WARMUP_SECONDS + until : frames / sampleRate);  // WebSurge renders its audio now: to the horizon, and to the end of the context once the song's last note is scheduled
  };
  pumpTo(RENDER_CHUNK_SECONDS * SCHEDULE_AHEAD_CHUNKS);
  let failure = null;
  for (let chunk = RENDER_CHUNK_SECONDS; chunk < seconds; chunk += RENDER_CHUNK_SECONDS) {
    const frame = Math.ceil(chunk * sampleRate / RENDER_QUANTUM) * RENDER_QUANTUM;
    if (frame >= frames) break;
    context.suspend(frame / sampleRate).then(() => {
      try { pumpTo(chunk + RENDER_CHUNK_SECONDS * SCHEDULE_AHEAD_CHUNKS); } catch (error) { failure = error; }
      context.resume();
    });
  }
  const rendered = await context.startRendering();
  rig.dispose();
  if (failure) throw failure;
  const channels = trimFrames(Array.from({length: RENDER_CHANNELS}, (_, index) => rendered.getChannelData(index)), delay + warmup, wanted);
  const output = new AudioBuffer({length: wanted, numberOfChannels: RENDER_CHANNELS, sampleRate});
  channels.forEach((data, index) => output.copyToChannel(data, index));
  return output;
}
