/**
 * Builders for the Project / Track / Clip / Label shapes of src/audio/types.js, with the defaults the demos use.
 * Ids come from uid() (model.js).
 */
import { uid } from '../audio/model.js';

/**
 * Near-pure function (new random id). A clip.
 *
 * @param {string} name
 * @param {number} start  samples
 * @param {Float32Array[]} channels  1 (mono) or 2 (stereo) equal-length arrays
 * @param {{gain?: number, fadeIn?: number, fadeOut?: number}} [options]  fades in samples
 * @returns {import('../audio/types.js').Clip}
 * @example makeClip('Kick', 48000, [kickSamples], {fadeOut: 480}) // {id, name: 'Kick', start: 48000, channels, gain: 1, fadeIn: 0, fadeOut: 480}
 */
export function makeClip(name, start, channels, { gain = 1, fadeIn = 0, fadeOut = 0 } = {}) {
  const length = channels[0].length;
  if (!(channels.length === 1 || channels.length === 2) || channels.some((c) => c.length !== length)) {
    throw new Error(`makeClip "${name}": need 1 or 2 channels of equal length`);
  }
  if (!Number.isInteger(start) || start < 0) throw new Error(`makeClip "${name}": start must be a whole sample >= 0`);
  if (fadeIn + fadeOut > length) throw new Error(`makeClip "${name}": fades are longer than the clip`);
  return { id: uid(), name, start, channels, gain, fadeIn: Math.round(fadeIn), fadeOut: Math.round(fadeOut) };
}

/**
 * Near-pure function (new random id). A track; clips are sorted by start and must not overlap.
 *
 * @param {string} name
 * @param {number} color  palette index 0..7
 * @param {import('../audio/types.js').Clip[]} clips
 * @param {{volume?: number, pan?: number, mute?: boolean, solo?: boolean, view?: 'wave'|'spectrum'|'both',
 *          height?: number, envelope?: {t: number, v: number}[]}} [options]
 * @returns {import('../audio/types.js').Track}
 * @example makeTrack('Voice', 2, [clipA, clipB], {volume: -3, view: 'both'})
 */
export function makeTrack(name, color, clips, options = {}) {
  const sorted = [...clips].sort((a, b) => a.start - b.start);
  sorted.forEach((c, i) => {
    const prev = sorted[i - 1];
    if (prev && prev.start + prev.channels[0].length > c.start) {
      throw new Error(`makeTrack "${name}": clip "${c.name}" overlaps "${prev.name}"`);
    }
  });
  const envelope = (options.envelope ?? []).map((p) => ({ t: Math.round(p.t), v: p.v }));
  envelope.forEach((p, i) => {
    if (p.v < 0 || p.v > 1) throw new Error(`makeTrack "${name}": envelope value ${p.v} outside 0..1`);
    if (i && p.t < envelope[i - 1].t) throw new Error(`makeTrack "${name}": envelope points not sorted`);
  });
  return {
    id: uid(), name, color, volume: 0, pan: 0, mute: false, solo: false, view: 'wave', height: 3,
    ...options, clips: sorted, envelope,
  };
}

/**
 * Near-pure function (new random id). A label; start === end makes a point label.
 *
 * @param {number} start  samples
 * @param {number} end  samples
 * @param {string} text
 * @returns {import('../audio/types.js').Label}
 * @example makeLabel(0, 96000, 'Intro') // {id, start: 0, end: 96000, text: 'Intro'}
 */
export function makeLabel(start, end, text) {
  return { id: uid(), start: Math.round(start), end: Math.round(end), text };
}

/**
 * Pure function. A project (labels sorted by start).
 *
 * @param {string} name
 * @param {number} sampleRate
 * @param {import('../audio/types.js').Track[]} tracks
 * @param {import('../audio/types.js').Label[]} labels
 * @returns {import('../audio/types.js').Project}
 * @example makeProject('Podcast intro', 48000, [music, voice], [intro]) // {version: 1, name, sampleRate: 48000, tracks, labels}
 */
export function makeProject(name, sampleRate, tracks, labels) {
  return { version: 1, name, sampleRate, tracks, labels: [...labels].sort((a, b) => a.start - b.start) };
}
