/**
 * Loudness measurement of the game's audio, in-page: the game's own `createAudio` on an OfflineAudioContext, driven by its virtual clock
 * (everything is scheduled first, then rendered in one go). Runs in a browser (`tests/helpers/audio_page.mjs` loads it in headless Chrome):
 * node has no Web Audio.
 */
import {createAudio} from "../../src/game/audio.js";
import {windowLoudnessDb} from "../../src/game/sfx/samples.js";

export const SAMPLE_RATE = 48000, FRAME = 1 / 30; // Hz; the game's frame step, in seconds, for the audio's per-frame update
/** Seconds the ambience layers take to fade in (their time constant is fadeSeconds / 5 = 0.8 s, about 99% after five of them) before a level is read. */
export const SETTLE = 6;
/** dB of an amplitude (1 = full scale = 0 dB). */
export const toDb = x => 20 * Math.log10(Math.max(x, 1e-12));

/**
 * Command, async. Renders the game's audio for `seconds`; `script(audio, t)` is called once per frame (to set ambience levels or play
 * sounds) and the mono mix at the output comes back.
 *
 * @param {object} o
 * @param {number} o.seconds
 * @param {(audio: object, t: number) => void} o.script - called at t = 0 and every frame after
 * @param {object} [o.volumes] - audio.setVolumes (the game's defaults when missing: master .8, sfx 1, music .6, ambience .7)
 * @param {boolean} [o.dynamics=false] - true adds the master compressor, limiter and soft clipper
 * @param {string[]} [o.groups] - recorded sound groups (sfx/samples.js, e.g. "body" for footsteps and the player's voice) decoded before the render, so the recordings play, not their synthesized stand-ins
 * @returns {Promise<Float32Array>} (seconds * SAMPLE_RATE) mono samples, the mean of the two channels
 */
export async function render({seconds, script, volumes = {}, dynamics = false, seed = 1, groups = []}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const audio = createAudio({context: ctx, seed, dynamics});
  audio.startContext();
  audio.setVolumes(volumes);
  const lib = await audio.ready;
  for (const group of groups) await lib.wantGroup(ctx, group);
  for (let t = 0; t < seconds; t += FRAME) { script(audio, t); audio.update(FRAME); }
  const buf = await ctx.startRendering();
  const [l, r] = [buf.getChannelData(0), buf.getChannelData(1)];
  return Float32Array.from(l, (x, i) => (x + r[i]) / 2);
}

/**
 * Pure function. Loudness (dB, the game's meter `windowLoudnessDb`: loudest 100 ms above 150 Hz) of the part of a render after `from`
 * seconds, and its peak (dBFS).
 *
 * @param {Float32Array} samples
 * @param {number} [from=SETTLE]
 * @returns {{loud: number, peak: number}}
 * @example measure(Float32Array.from({length: 96000}, (_, i) => Math.sin(i * 2 * Math.PI * 1000 / 48000)), 0).peak // 0
 */
export function measure(samples, from = SETTLE) {
  const part = samples.subarray(Math.floor(from * SAMPLE_RATE));
  let peak = 0;
  for (const x of part) peak = Math.max(peak, Math.abs(x));
  return {loud: windowLoudnessDb(part, SAMPLE_RATE), peak: toDb(peak)};
}

/**
 * Command, async. Renders `script` and measures it: the one-call form used by the page driver.
 *
 * @param {object} o - the arguments of `render` plus `from`
 * @returns {Promise<{loud: number, peak: number}>}
 */
export async function loudness({from = SETTLE, ...o}) { return measure(await render(o), from); }
