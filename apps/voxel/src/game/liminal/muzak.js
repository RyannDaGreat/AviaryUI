/**
 * The mall's music: an original, endlessly looping easy-listening tune played through small ceiling speakers (band-limited, a little
 * boxy), cheerful and slightly too slow. A four-chord loop in D major: soft electric piano arpeggios, a round bass, a pad that swells.
 * Scheduled a little ahead on the Web Audio clock from `tick()` (called each frame); level set with `set(level)`. Main thread only.
 */

/** Tempo (beats per minute) and how far ahead notes are scheduled (seconds). */
const BPM = 84, LOOKAHEAD = 0.25;
/** The loop: four chords of two bars each, as MIDI note numbers (root, then the chord tones the piano walks through). */
const CHORDS = [[50, 62, 66, 69, 74], [47, 59, 62, 66, 71], [43, 55, 59, 62, 67], [45, 57, 61, 64, 69]];
/** Eighth notes per chord (two bars of four beats). */
const STEPS_PER_CHORD = 16;
/** The arpeggio pattern: indices into a chord's upper tones for each eighth note (-1 rests). */
const PATTERN = [1, 2, 3, 2, 4, 3, 2, -1, 1, 3, 4, 3, 2, 3, 1, -1];
/** The loop as data, for the Penguin Beats song importer (apps/beats/scripts/import_voxel_songs.mjs): the same constants the player runs on. */
export const MUZAK_LOOP = {BPM, CHORDS, STEPS_PER_CHORD, PATTERN};
/** Ceiling speaker band (Hz) and the time constant of level changes (s). */
const SPEAKER_LOW = 280, SPEAKER_HIGH = 3200, LEVEL_TAU = 0.8;
/** Voice levels and decays (s). */
const PIANO = {g: 0.16, d: 0.9}, BASS = {g: 0.22, d: 0.5}, PAD = {g: 0.05, a: 1.2};

/** Pure function. Frequency in Hz of a MIDI note. @example midiHz(69) // 440 */
export const midiHz = n => 440 * 2 ** ((n - 69) / 12);

/**
 * Command. Builds the muzak on the ambience bus (silent until `set`).
 *
 * @param {{ctx: AudioContext, bus: object, now: Function}} I - audio.js internals
 * @returns {{tick: () => void, set: (level: number) => void, dispose: () => void}}
 */
export function createMuzak(I) {
  const {ctx, bus} = I, out = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = SPEAKER_LOW; lp.type = "lowpass"; lp.frequency.value = SPEAKER_HIGH;
  out.gain.value = 0; hp.connect(lp); lp.connect(out); out.connect(bus.amb);
  const eighth = 60 / BPM / 2;
  let next = I.now() + 0.1, step = 0, level = 0;

  /** Command. One plucked note: a triangle with a quick attack and a long fall. */
  const note = (f, t, g, d, type = "triangle") => {
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.type = type; o.frequency.value = f;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(e); e.connect(hp); o.start(t); o.stop(t + d + 0.05);
  };
  /** Command. The pad of a chord: two detuned saws through a soft filter, swelling over the chord. */
  const pad = (tones, t, len) => {
    for (const n of tones.slice(1, 4)) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), e = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = midiHz(n); o.detune.value = det; f.type = "lowpass"; f.frequency.value = 900;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(PAD.g, t + PAD.a); e.gain.linearRampToValueAtTime(0, t + len);
      o.connect(f); f.connect(e); e.connect(hp); o.start(t); o.stop(t + len + 0.05);
    }
  };
  return {
    tick() {
      if (level <= 0.001) { next = Math.max(next, I.now() + 0.1); return; } // silent: schedule nothing, start on the beat when it comes back
      while (next < I.now() + LOOKAHEAD) {
        const chord = CHORDS[Math.floor(step / STEPS_PER_CHORD) % CHORDS.length], s = step % STEPS_PER_CHORD;
        if (s === 0) pad(chord, next, eighth * STEPS_PER_CHORD);
        if (s % 4 === 0) note(midiHz(chord[0] - 12), next, BASS.g, BASS.d, "sine");
        const k = PATTERN[s];
        if (k >= 0) note(midiHz(chord[k]), next, PIANO.g, PIANO.d);
        next += eighth; step++;
      }
    },
    set(l) { level = l; out.gain.setTargetAtTime(l, I.now(), LEVEL_TAU); },
    dispose() { out.disconnect(); },
  };
}
