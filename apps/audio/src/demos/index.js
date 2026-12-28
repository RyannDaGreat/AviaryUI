/**
 * The built-in demo sessions of Penguin Audio. Each build(sampleRate) synthesizes its audio from scratch
 * (deterministic: fixed seeds) and returns a full Project (see src/audio/types.js).
 */

import { buildNoisy } from './noisy.js';
import { buildPodcast } from './podcast.js';
import { buildSoundDesign } from './sounddesign.js';

/** @type {{id: string, name: string, description: string, icon: string, build: (sampleRate: number) => Promise<import('../audio/types.js').Project>}[]} */
export const DEMOS = [
  { id: 'podcast', name: 'Podcast intro', description: 'Music bed ducked under a host voice, stinger, fade-out', icon: 'mdi:microphone-variant', build: buildPodcast },
  { id: 'sounddesign', name: 'Sound design', description: 'Cinematic build: riser, suck-out, metal impact, whoosh pan, granular glitch, bell tail (7 stereo tracks, 26 s)', icon: 'mdi:waveform', build: buildSoundDesign },
  {
    id: 'noisy', name: 'Noisy recording', icon: 'mdi:microphone-off', build: buildNoisy,
    description: 'A bad voice recording to fix: select the first 2 s of Noisy voice, Noise reduction > Get profile, select all and apply; then High-pass, Notch (hum) at 50 Hz, Click removal, Noise gate, Compressor, Normalize. The muted Reference track is the clean voice',
  },
];
