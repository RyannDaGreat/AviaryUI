/**
 * In-page half of tests/whoosh_audio.mjs: renders the game's whoosh graph (sound/whoosh.js on the game's createAudio, default volumes) on an
 * OfflineAudioContext from a timeline of frame parameters, in stereo. Runs in headless Chrome (tests/helpers/audio_page.mjs): node has no Web Audio.
 */
import {createAudio} from "../../src/game/audio.js";
import {windowLoudnessDb} from "../../src/game/sfx/samples.js";
import {createWhoosh} from "../../src/game/sound/whoosh.js";
import {SAMPLE_RATE} from "./offline_audio.mjs";

/** Pure function. Float32 samples as base64 (the way out of the page). @example toBase64(new Float32Array(1)) // "AAAAAA==" */
const toBase64 = samples => {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/**
 * Command, async. Renders a timeline.
 *
 * @param {object} o
 * @param {{t: number, p: object, setting: number}[]} o.frames - one per game frame that runs (a gap in t is a pause: no update comes)
 * @param {number} o.seconds - length of the render
 * @param {"noise"|"envelope"|"none"} [o.mode="noise"] - "envelope" feeds each ear's gain stage a constant 1 instead of the noise, so the output is
 *   the gain the graph really applies, sample by sample (for clicks and rattle, free of the noise's own ripple); "none" renders without the whoosh
 * @returns {Promise<{L: string, R: string, loud: number, renderMs: number}>} channels as base64 Float32; loud: the game's meter (loudest 100 ms above 150 Hz) of the mono mix
 */
export async function renderWhoosh({frames, seconds, mode = "noise"}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const audio = createAudio({context: ctx, seed: 1, dynamics: false});
  audio.startContext();
  const I = audio.internals, w = mode === "none" ? null : createWhoosh(I); // "none": the game's buses alone, the baseline of the render time
  if (mode === "envelope") for (const side of ["L", "R"]) {
    const e = w.graph[side], dc = ctx.createConstantSource();
    e.src.disconnect(); dc.connect(e.gain); dc.start(0);
  }
  if (w) for (const f of frames) w.update(f.p, f.setting, f.t);
  const t0 = performance.now(), buf = await ctx.startRendering(), renderMs = performance.now() - t0;
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  return {L: toBase64(L), R: toBase64(R), loud: windowLoudnessDb(Float32Array.from(L, (x, i) => (x + R[i]) / 2), SAMPLE_RATE), renderMs};
}
