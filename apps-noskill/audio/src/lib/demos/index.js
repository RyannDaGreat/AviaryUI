// Synthesized demo sessions for Penguin Audio. Everything is generated in code (no audio files, no network).
// See docs/demos-contract.md for the DemoSpec shape.
import { buildPodcast } from './podcast.js';
import { buildSoundDesign } from './sounddesign.js';
import { buildNoisy } from './noisy.js';
import { buildBeat } from './beat.js';

/**
 * Scale every clip of a spec by one common factor so the (unmuted) mix peaks at about -3 dBFS.
 * Two pan-law assumptions are checked (mono centred at -3 dB or at 0 dB per side) so neither can clip.
 */
function finalizeSpec(spec, sr) {
  const anySolo = spec.tracks.some((t) => t.solo);
  const audible = spec.tracks.filter((t) => !(t.mute || (anySolo && !t.solo)));
  let n = 1;
  for (const t of audible) for (const c of t.clips) n = Math.max(n, Math.round(c.start * sr) + c.channels[0].length + 1);
  const mixA = [new Float32Array(n), new Float32Array(n)];
  const mixB = [new Float32Array(n), new Float32Array(n)];
  for (const t of audible) {
    const tg = Math.pow(10, (t.gainDb || 0) / 20);
    const th = (((t.pan || 0) + 1) * Math.PI) / 4;
    const pl = Math.cos(th) * Math.SQRT2, pr = Math.sin(th) * Math.SQRT2;
    for (const c of t.clips) {
      const off = Math.round(c.start * sr);
      const len = c.channels[0].length;
      const g = (c.gain ?? 1) * tg;
      const fi = (c.fadeIn || 0) * sr, fo = (c.fadeOut || 0) * sr;
      const env = c.env;
      let ep = 0;
      const stereo = c.channels.length > 1;
      for (let i = 0; i < len && off + i < n; i++) {
        let e = g;
        if (fi && i < fi) e *= i / fi;
        if (fo && len - i < fo) e *= (len - i) / fo;
        if (env && env.length) {
          const tt = i / sr;
          while (ep + 1 < env.length && env[ep + 1].t < tt) ep++;
          let v;
          if (tt <= env[0].t) v = env[0].g;
          else if (ep + 1 >= env.length) v = env[env.length - 1].g;
          else { const a = env[ep], b = env[ep + 1]; v = a.g + ((b.g - a.g) * (tt - a.t)) / (b.t - a.t || 1e-9); }
          e *= v;
        }
        const l = c.channels[0][i] * e, r = (stereo ? c.channels[1][i] : c.channels[0][i]) * e;
        if (stereo) {
          mixA[0][off + i] += l * Math.min(1, pl); mixA[1][off + i] += r * Math.min(1, pr);
          mixB[0][off + i] += l * Math.min(1, pl); mixB[1][off + i] += r * Math.min(1, pr);
        } else {
          mixA[0][off + i] += l * pl * 0.7071; mixA[1][off + i] += l * pr * 0.7071;
          mixB[0][off + i] += l * pl; mixB[1][off + i] += l * pr;
        }
      }
    }
  }
  let pa = 0, pb = 0;
  for (let i = 0; i < n; i++) {
    pa = Math.max(pa, Math.abs(mixA[0][i]), Math.abs(mixA[1][i]));
    pb = Math.max(pb, Math.abs(mixB[0][i]), Math.abs(mixB[1][i]));
  }
  if (pa <= 0) return spec;
  const g = Math.min(0.708 / pa, 0.92 / Math.max(pb, 1e-9));
  const done = new Set();
  for (const t of spec.tracks) for (const c of t.clips) for (const ch of c.channels) {
    if (done.has(ch)) continue;
    done.add(ch);
    for (let i = 0; i < ch.length; i++) ch[i] *= g;
  }
  return spec;
}

const wrap = (fn) => async (rate, hooks) => {
  const sr = rate || 44100;
  return finalizeSpec(await fn(sr, hooks || {}), sr);
};

export const DEMOS = [
  {
    id: 'podcast',
    title: 'Podcast Intro',
    tagline: 'Voice, ducked music bed, stinger and whoosh',
    description: 'A produced podcast opener: a synthesized announcer voice over a music bed that ducks automatically, with a jingle stinger and a riser. Practice envelopes, mixing, fades and track controls.',
    icon: 'mic',
    build: wrap(buildPodcast),
  },
  {
    id: 'sounddesign',
    title: 'Sound Design Lab',
    tagline: 'Lasers, impacts, drones, glitch bells and a riser',
    description: 'Five layers of synthesized sound effects that look great in the spectrogram. Practice time-shifting clips, effects, reversing, pitch and speed changes.',
    icon: 'wave',
    build: wrap(buildSoundDesign),
  },
  {
    id: 'noisy',
    title: 'Noisy Recording Rescue',
    tagline: 'Hiss, hum, rumble, clicks and a clipped peak',
    description: 'A voice recording ruined by hiss, 60 Hz hum, rumble, pops, clicks and clipping, plus a clean reference. Practice noise reduction, filters, click removal and clip repair.',
    icon: 'broom',
    build: wrap(buildNoisy),
  },
  {
    id: 'beat',
    title: 'Beat Sketch',
    tagline: 'Drums, bass, chords and lead in short clips',
    description: 'An 8-bar loop-based sketch cut into short clips on five tracks. Practice splitting, duplicating, moving and arranging clips.',
    icon: 'wave',
    build: wrap(buildBeat),
  },
];

export function getDemo(id) {
  return DEMOS.find((d) => d.id === id) || null;
}
