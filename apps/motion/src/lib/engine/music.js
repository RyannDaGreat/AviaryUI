// Synthesized music: whole arrangements (drums, bass, pads, leads, arps, chords, risers, impacts) rendered offline in an
// OfflineAudioContext from a source {recipe, seed, bpm, duration}. Deterministic: the same source renders the same
// samples (one seeded generator drives every choice; the graph has no real-time inputs). Every section starts on a bar
// line, and structure() returns the bar, beat and section times so a demo can cut on the beat without rendering.
//
// Signal flow: voice -> channel strip (gain, filters, pan, reverb and delay sends) -> "music" bus (ducked by the kick
// when a recipe uses sidechain) or "drums" bus -> master -> glue compressor -> limiter -> output; then the rendered
// buffer is peak-normalized to PEAK_DBFS (so it never clips) with click-free edges.

const BEATS_PER_BAR = 4;
const STEPS_PER_BEAT = 4;  // sixteenth-note grid
const STEPS_PER_BAR = BEATS_PER_BAR * STEPS_PER_BEAT;
const SECONDS_PER_MINUTE = 60;
const MOTIF_BARS = 2;  // melodies are two-bar phrases (A, B, A, B…), the shortest span that sounds like a tune
const SILENCE = 1e-4;  // exponential ramps cannot reach 0; -80 dB is inaudible
const NOISE_SECONDS = 2;  // the shared white-noise loop every noise voice reads from a random offset
const PEAK_DBFS = -1;  // master peak after normalization: one dB of headroom for lossy encoders
const EDGE_FADE = 0.004;  // seconds of fade at both buffer edges so a cut never clicks
const TAIL_FADE = 0.35;  // seconds of fade at the very end, under the outro's last ring

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

/**
 * Near-pure function (returns a stateful generator). A seeded pseudo-random generator (mulberry32): floats in [0, 1).
 *
 * @param {number} seed - Any 32-bit integer
 * @returns {() => number}
 *
 * @example seededRandom(1)() // 0.6270739405881613
 * @example seededRandom(1)() === seededRandom(1)() // true (deterministic)
 */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. A 32-bit seed from a recipe id and a user seed (FNV-1a), so each recipe's seed 1 differs.
 *
 * @param {string} recipe
 * @param {number} seed
 * @returns {number}
 *
 * @example hashSeed("lofi-drift", 1) === hashSeed("lofi-drift", 1) // true
 * @example hashSeed("lofi-drift", 1) === hashSeed("lofi-drift", 2) // false
 */
export function hashSeed(recipe, seed) {
  let hash = 2166136261;
  for (const char of `${recipe}#${seed}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

/**
 * Pure function. Frequency in Hz of a MIDI note number (A4 = 69 = 440 Hz).
 *
 * @param {number} midi
 * @returns {number}
 *
 * @example midiHz(69) // 440
 * @example midiHz(57) // 220
 */
export const midiHz = midi => 440 * 2 ** ((midi - 69) / 12);

/**
 * Pure function. MIDI note of a scale degree (0-based, may be negative or past one octave) above a root.
 *
 * @param {number} root - MIDI note of degree 0
 * @param {string} scale - A key of SCALES
 * @param {number} degree
 * @returns {number}
 *
 * @example scaleMidi(60, "major", 2) // 64 (E above middle C)
 * @example scaleMidi(60, "major", 9) // 76 (E an octave up)
 * @example scaleMidi(57, "minor", -1) // 55 (G below A)
 */
export function scaleMidi(root, scale, degree) {
  const steps = SCALES[scale];
  const octave = Math.floor(degree / steps.length);
  return root + 12 * octave + steps[degree - octave * steps.length];
}

/**
 * Pure function. The scale degrees of a diatonic chord stacked in thirds on a degree.
 *
 * @param {number} degree - Chord root degree
 * @param {number} size - 3 for a triad, 4 for a seventh chord
 * @returns {number[]}
 *
 * @example chordDegrees(1, 4) // [1, 3, 5, 7] (ii7)
 */
export const chordDegrees = (degree, size) => Array.from({length: size}, (_, i) => degree + 2 * i);

/**
 * Pure function. Moves each note by octaves to the one nearest a centre pitch, then sorts: a compact, voice-led chord.
 *
 * @param {number[]} midis
 * @param {number} center - MIDI note
 * @returns {number[]}
 *
 * @example voiceNear([57, 60, 64], 70) // [64, 69, 72]
 */
export const voiceNear = (midis, center) => midis.map(midi => midi + 12 * Math.round((center - midi) / 12)).sort((a, b) => a - b);

/**
 * Pure function. The degree nearest to `degree` that is a tone of the chord on `chordRoot` (ties go down).
 *
 * @param {number} degree
 * @param {number} chordRoot
 * @param {number} size - Chord size (3 or 4)
 * @returns {number}
 *
 * @example snapToChord(3, 0, 3) // 2 (F over C major becomes E)
 * @example snapToChord(4, 0, 3) // 4
 */
export function snapToChord(degree, chordRoot, size) {
  const isTone = d => (((d - chordRoot) % 7) + 7) % 7 % 2 === 0 && (((d - chordRoot) % 7) + 7) % 7 <= 2 * (size - 1);
  for (let delta = 0; ; delta++) {
    if (isTone(degree - delta)) return degree - delta;
    if (isTone(degree + delta)) return degree + delta;
  }
}

/**
 * Pure function. Splits a total bar count over sections in proportion to their template bar counts (largest
 * remainder, every kept section gets at least one bar). With fewer bars than sections, middle sections are dropped
 * from the end first, keeping the first and the last (intro and ending matter most in a short cut).
 *
 * @param {Array<{name: string, bars: number}>} sections - The recipe's template arrangement
 * @param {number} totalBars
 * @returns {Array<{name: string, bars: number}>}
 *
 * @example fitSections([{name: "intro", bars: 2}, {name: "drop", bars: 4}, {name: "outro", bars: 2}], 16).map(s => s.bars) // [4, 8, 4]
 * @example fitSections([{name: "intro", bars: 1}, {name: "drop", bars: 3}, {name: "outro", bars: 1}], 2).map(s => s.name) // ["intro", "outro"]
 */
export function fitSections(sections, totalBars) {
  let kept = sections.slice();
  while (kept.length > Math.max(1, totalBars)) kept.splice(kept.length - 2, 1);
  const weight = kept.reduce((sum, section) => sum + section.bars, 0);
  const exact = kept.map(section => totalBars * section.bars / weight);
  const bars = exact.map(value => Math.max(1, Math.floor(value)));
  const byRemainder = () => exact.map((value, i) => [value - bars[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  while (bars.reduce((sum, b) => sum + b, 0) < totalBars) bars[byRemainder()[0][1]]++;
  while (bars.reduce((sum, b) => sum + b, 0) > totalBars) bars[byRemainder().reverse().find(([, i]) => bars[i] > 1)[1]]--;
  return kept.map((section, i) => ({...section, bars: bars[i]}));
}

/**
 * Pure function. Seconds per bar of 4/4 at a tempo.
 *
 * @param {number} bpm
 * @returns {number}
 *
 * @example barSeconds(120) // 2
 */
export const barSeconds = bpm => BEATS_PER_BAR * SECONDS_PER_MINUTE / bpm;

/**
 * Pure function. The arrangement of a piece: tempo grid, bars and sections with their times. The piece has
 * round(duration / bar) bars (at least one); give a duration that is a whole number of bars to land exactly.
 *
 * @param {string} recipe - Recipe id
 * @param {number} [bpm] - Default: the recipe's
 * @param {number} [duration] - Seconds; default: the recipe's
 * @returns {{bpm: number, beat: number, bar: number, bars: number, duration: number,
 *            sections: Array<{name: string, energy: number, startBar: number, bars: number, start: number, end: number}>,
 *            barTimes: number[], beatTimes: number[]}}
 *
 * @example structure("neon-sting", 120, 10).sections.map(s => [s.name, s.start]) // [["intro", 0], ["drop", 2], ["outro", 8]]
 * @example structure("neon-sting", 120, 10).barTimes // [0, 2, 4, 6, 8]
 */
export function structure(recipe, bpm, duration) {
  const def = recipeDef(recipe);
  bpm ??= def.defaultBpm;
  duration ??= def.defaultDuration;
  const bar = barSeconds(bpm), beat = bar / BEATS_PER_BAR;
  const bars = Math.max(1, Math.round(duration / bar));
  let startBar = 0;
  const sections = fitSections(def.sections, bars).map(section => {
    const placed = {name: section.name, energy: section.energy, startBar, bars: section.bars, start: startBar * bar, end: (startBar + section.bars) * bar};
    startBar += section.bars;
    return placed;
  });
  return {
    bpm, beat, bar, bars, duration: bars * bar, sections,
    barTimes: Array.from({length: bars}, (_, i) => i * bar),
    beatTimes: Array.from({length: bars * BEATS_PER_BAR}, (_, i) => i * beat),
  };
}

/**
 * Pure function. Every beat time of a piece, in seconds (the grid demos cut on).
 *
 * @param {string} recipe
 * @param {number} [bpm]
 * @param {number} [duration]
 * @returns {number[]}
 *
 * @example beatTimes("neon-sting", 120, 10).slice(0, 3) // [0, 0.5, 1]
 */
export const beatTimes = (recipe, bpm, duration) => structure(recipe, bpm, duration).beatTimes;

/**
 * Near-pure function (advances the generator). A melodic motif on the sixteenth grid: notes are likelier on strong
 * steps; the contour is a random walk of scale degrees reflected inside a range; each note lasts until the next one.
 *
 * @param {() => number} rand
 * @param {{steps?: number, density?: number, low?: number, high?: number, maxLength?: number}} [options]
 * @returns {Array<{step: number, length: number, degree: number}>}
 *
 * @example makeMotif(seededRandom(3), {density: 0.5}).length // 8 (notes over two bars)
 */
export function makeMotif(rand, {steps = MOTIF_BARS * STEPS_PER_BAR, density = 0.6, low = 0, high = 7, maxLength = 8} = {}) {
  const MOVES = [-2, -1, -1, 1, 1, 2, 3, -3, 0];  // mostly steps, some leaps, an occasional repeat
  const notes = [];
  let degree = low + Math.floor(rand() * (high - low + 1));
  for (let step = 0; step < steps; step++) {
    const strength = step % 8 === 0 ? 1 : step % 4 === 0 ? 0.8 : step % 2 === 0 ? 0.5 : 0.2;
    if (step > 0 && rand() >= density * strength * 1.4) continue;
    notes.push({step, degree});
    degree += MOVES[Math.floor(rand() * MOVES.length)];
    if (degree > high) degree = 2 * high - degree;
    if (degree < low) degree = 2 * low - degree;
  }
  return notes.map((note, i) => ({...note, length: Math.min(maxLength, (notes[i + 1]?.step ?? steps) - note.step)}));
}

/**
 * Pure function. Time of a sixteenth step inside a bar, with swing delaying the off-sixteenths.
 *
 * @param {number} barStart - Seconds
 * @param {number} step - Sixteenth index (may exceed one bar)
 * @param {number} stepSeconds
 * @param {number} [swing] - Fraction of a step the odd sixteenths are late
 * @returns {number}
 *
 * @example stepTime(2, 4, 0.125) // 2.5
 * @example stepTime(0, 1, 0.1, 0.5) // 0.15000000000000002
 */
export const stepTime = (barStart, step, stepSeconds, swing = 0) => barStart + (step + (step % 2 === 1 ? swing : 0)) * stepSeconds;

/**
 * Pure function. Hit velocities of a sixteenth pattern string: "x" accent 1, "o" normal 0.7, "." ghost 0.35, other rests.
 *
 * @param {string} pattern
 * @returns {Array<[number, number]>} [step, velocity] pairs
 *
 * @example patternHits("x-o.") // [[0, 1], [2, 0.7], [3, 0.35]]
 */
export function patternHits(pattern) {
  const VELOCITY = {x: 1, o: 0.7, ".": 0.35};
  return [...pattern].flatMap((char, step) => VELOCITY[char] ? [[step, VELOCITY[char]]] : []);
}

// ---------------------------------------------------------------- mix: buses, sends, mastering

const GLUE = {threshold: -18, knee: 8, ratio: 3, attack: 0.015, release: 0.25};  // bus "glue": 2–4 dB of gentle gain reduction
const LIMITER = {threshold: -5, knee: 0, ratio: 20, attack: 0.001, release: 0.09};  // catches peaks before normalization
const REVERB_PREDELAY = 0.018;  // seconds before the first reflection: keeps transients clear of the wash
const REVERB_DECAY_RATE = 6.9;  // e-folds over the impulse length: -60 dB at its end
const DELAY_FEEDBACK = 0.38;  // three or four audible echoes
const DELAY_DAMPING_HZ = 3200;  // echoes darken like tape
const SIDECHAIN_RELEASE_BEATS = 0.45;  // the duck recovers just before the next beat

/**
 * Near-pure function (advances the generator). A stereo reverb impulse response: decaying noise that darkens over
 * time (air absorption), with a short pre-delay.
 *
 * @param {BaseAudioContext} ctx
 * @param {number} seconds - Impulse length
 * @param {() => number} rand
 * @returns {AudioBuffer} (2, seconds * sampleRate)
 */
function impulseResponse(ctx, seconds, rand) {
  const length = Math.ceil(seconds * ctx.sampleRate), predelay = Math.round(REVERB_PREDELAY * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = predelay; i < length; i++) {
      const u = (i - predelay) / (length - predelay);
      low += (rand() * 2 - 1 - low) * (1 - 0.85 * u);  // one-pole lowpass closing as the tail ages
      data[i] = low * Math.exp(-REVERB_DECAY_RATE * u);
    }
  }
  return buffer;
}

/**
 * Command. Builds the mix graph on a context: music and drum buses, reverb and ping-pong delay returns, an optional
 * master lowpass (tape tone), glue compression and limiting into the destination.
 *
 * @param {BaseAudioContext} ctx
 * @param {{reverbSeconds: number, delayBeats: number, lowpass?: number}} options
 * @param {number} beat - Seconds per beat (the delay is tempo-synced)
 * @param {() => number} rand
 * @returns {{ctx, music: GainNode, drums: GainNode, reverbSend: GainNode, delaySend: GainNode}}
 */
function createMix(ctx, {reverbSeconds, delayBeats, lowpass}, beat, rand) {
  const glue = ctx.createDynamicsCompressor();
  for (const [key, value] of Object.entries(GLUE)) glue[key].value = value;
  const limiter = ctx.createDynamicsCompressor();
  for (const [key, value] of Object.entries(LIMITER)) limiter[key].value = value;
  glue.connect(limiter).connect(ctx.destination);
  let masterInput = glue;
  if (lowpass) {
    const tone = new BiquadFilterNode(ctx, {type: "lowpass", frequency: lowpass, Q: 0.5});
    tone.connect(glue);
    masterInput = tone;
  }
  const music = new GainNode(ctx), drums = new GainNode(ctx);
  music.connect(masterInput);
  drums.connect(masterInput);

  const reverbSend = new GainNode(ctx), convolver = new ConvolverNode(ctx, {buffer: impulseResponse(ctx, reverbSeconds, rand)});
  reverbSend.connect(convolver).connect(music);

  const delaySend = new GainNode(ctx), merger = new ChannelMergerNode(ctx, {numberOfInputs: 2});
  const left = new DelayNode(ctx, {delayTime: delayBeats * beat, maxDelayTime: 4 * beat}), right = new DelayNode(ctx, {delayTime: delayBeats * beat, maxDelayTime: 4 * beat});
  const damping = new BiquadFilterNode(ctx, {type: "lowpass", frequency: DELAY_DAMPING_HZ}), feedback = new GainNode(ctx, {gain: DELAY_FEEDBACK});
  delaySend.connect(left);
  left.connect(merger, 0, 0);
  left.connect(right);
  right.connect(merger, 0, 1);
  right.connect(damping).connect(feedback).connect(left);
  merger.connect(music);
  return {ctx, music, drums, reverbSend, delaySend};
}

/**
 * Command. A channel strip: input gain -> optional high/lowpass -> pan -> bus, with post-pan reverb and delay sends.
 *
 * @param {object} mix - From createMix
 * @param {{gain?: number, pan?: number, reverb?: number, delay?: number, bus?: "music"|"drums", lowpass?: number, highpass?: number}} [options]
 * @returns {{input: GainNode, lowpass?: BiquadFilterNode}}
 */
function strip(mix, {gain = 1, pan = 0, reverb = 0, delay = 0, bus = "music", lowpass, highpass} = {}) {
  const ctx = mix.ctx, input = new GainNode(ctx, {gain});
  let node = input, lowpassNode;
  if (highpass) node = node.connect(new BiquadFilterNode(ctx, {type: "highpass", frequency: highpass}));
  if (lowpass) node = node.connect(lowpassNode = new BiquadFilterNode(ctx, {type: "lowpass", frequency: lowpass}));
  const panner = node.connect(new StereoPannerNode(ctx, {pan}));
  panner.connect(mix[bus]);
  if (reverb) panner.connect(new GainNode(ctx, {gain: reverb})).connect(mix.reverbSend);
  if (delay) panner.connect(new GainNode(ctx, {gain: delay})).connect(mix.delaySend);
  return {input, lowpass: lowpassNode};
}

/**
 * Command. Sidechain pumping: dips the music bus at each kick and recovers over `release` seconds.
 *
 * @param {object} mix
 * @param {number[]} times - Kick times
 * @param {number} depth - 0..1 fraction removed at the kick
 * @param {number} release - Seconds to recover (shorter than the kick spacing)
 */
function duck(mix, times, depth, release) {
  const gain = mix.music.gain;
  gain.setValueAtTime(1, 0);
  for (const t of [...times].sort((a, b) => a - b)) {
    gain.setValueAtTime(1 - depth, t);
    gain.linearRampToValueAtTime(1, t + release);
  }
}

/**
 * Command. Peak-normalizes a rendered buffer to PEAK_DBFS and fades its edges (the "mastering" output stage).
 * Throws on a silent render, which is always a bug in a recipe.
 *
 * @param {AudioBuffer} buffer - Modified in place
 * @returns {AudioBuffer}
 */
function finish(buffer) {
  const channels = Array.from({length: buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i));
  let peak = 0;
  for (const data of channels) for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (!(peak > 0)) throw new Error("Music render produced silence");
  const gain = 10 ** (PEAK_DBFS / 20) / peak, sr = buffer.sampleRate;
  const edge = Math.round(EDGE_FADE * sr), tail = Math.round(TAIL_FADE * sr);
  for (const data of channels) {
    const n = data.length;
    for (let i = 0; i < n; i++) {
      const fade = Math.min(1, i / edge, (n - 1 - i) / tail);
      data[i] *= gain * Math.max(0, fade);
    }
  }
  return buffer;
}

// ---------------------------------------------------------------- voices

const KICK = {startHz: 155, endHz: 46, sweep: 0.075, decay: 0.42, click: 0.25};  // a punchy electronic kick
const SNARE = {toneHz: 185, toneDecay: 0.09, noiseDecay: 0.19, highpass: 1300};
const CLAP = {bandHz: 1450, spikes: 3, spacing: 0.011, tail: 0.17};  // three hand spikes then the room
const HAT = {highpass: 7200, closed: 0.045, open: 0.3};
const SHAKER = {bandHz: 6500, attack: 0.012, decay: 0.055};
const CRASH = {highpass: 3600, decay: 1.9};
const IMPACT = {startHz: 95, endHz: 27, sweep: 1.1, decay: 2.4, noiseDecay: 0.7};  // trailer boom
const MARIMBA_DECAY = 0.85;  // seconds at middle C; higher bars ring shorter (scaled by sqrt(f0 / f))
const MIDDLE_C_HZ = 261.63;
const VIBRATO = {rate: 5.4, cents: 16, delay: 0.18};  // a singer's late vibrato

/**
 * Command. The synthesizer voices for one render. Every voice schedules nodes into `out` (a strip input) at time t.
 *
 * @param {BaseAudioContext} ctx
 * @param {() => number} rand - Picks noise offsets (deterministic call order)
 * @returns {object} Voice functions
 */
function createKit(ctx, rand) {
  const noise = ctx.createBuffer(1, NOISE_SECONDS * ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;

  /** Command. A looping noise source from a random offset, playing t..t+duration. */
  const noiseAt = (t, duration) => {
    const source = new AudioBufferSourceNode(ctx, {buffer: noise, loop: true});
    source.start(t, rand() * NOISE_SECONDS);
    source.stop(t + duration);
    return source;
  };
  /** Command. An oscillator playing t..end. */
  const osc = (type, hz, t, end, detune = 0) => {
    const node = new OscillatorNode(ctx, {type, frequency: hz, detune});
    node.start(t);
    node.stop(end);
    return node;
  };
  /** Command. A gain with a linear attack to peak and an exponential decay to silence by t + attack + decay. */
  const hit = (t, peak, attack, decay) => {
    const gain = new GainNode(ctx, {gain: 0});
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(SILENCE, t + attack + decay);
    return gain;
  };
  /** Command. A sustained ADSR gain; returns the gain and the time its release has died out. */
  const adsr = (t, duration, peak, {attack = 0.01, decay = 0.2, sustain = 0.7, release = 0.3} = {}) => {
    const gain = new GainNode(ctx, {gain: 0});
    const rise = Math.min(attack, duration);  // a note shorter than its attack releases from where it got to
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + rise);
    gain.gain.setTargetAtTime(peak * sustain, t + rise, decay / 3);
    gain.gain.setTargetAtTime(0, t + duration, release / 5);
    return {gain, end: t + duration + release * 1.5};
  };
  /** Command. A filter node. */
  const filter = (type, frequency, Q = 0.7) => new BiquadFilterNode(ctx, {type, frequency, Q});

  return {
    kick(out, t, {vel = 1, startHz = KICK.startHz, endHz = KICK.endHz, decay = KICK.decay, click = KICK.click} = {}) {
      const body = osc("sine", startHz, t, t + decay + 0.05);
      body.frequency.setValueAtTime(startHz, t);
      body.frequency.exponentialRampToValueAtTime(endHz, t + KICK.sweep);
      body.connect(hit(t, vel, 0.002, decay)).connect(out);
      if (click) noiseAt(t, 0.02).connect(filter("highpass", 2500)).connect(hit(t, vel * click, 0.0005, 0.012)).connect(out);
    },
    snare(out, t, {vel = 1, toneHz = SNARE.toneHz, decay = SNARE.noiseDecay} = {}) {
      const tone = osc("triangle", toneHz, t, t + 0.2);
      tone.frequency.exponentialRampToValueAtTime(toneHz * 0.78, t + 0.06);
      tone.connect(hit(t, vel * 0.55, 0.001, SNARE.toneDecay)).connect(out);
      noiseAt(t, decay + 0.05).connect(filter("highpass", SNARE.highpass)).connect(hit(t, vel * 0.8, 0.001, decay)).connect(out);
    },
    clap(out, t, {vel = 1, bandHz = CLAP.bandHz, tail = CLAP.tail} = {}) {
      const gain = new GainNode(ctx, {gain: 0});
      for (let k = 0; k < CLAP.spikes; k++) {
        gain.gain.setValueAtTime(vel, t + k * CLAP.spacing);
        gain.gain.exponentialRampToValueAtTime(vel * 0.15, t + (k + 0.8) * CLAP.spacing);
      }
      const tailStart = t + CLAP.spikes * CLAP.spacing;
      gain.gain.setValueAtTime(vel * 0.85, tailStart);
      gain.gain.exponentialRampToValueAtTime(SILENCE, tailStart + tail);
      noiseAt(t, tail + 0.06).connect(filter("bandpass", bandHz, 1.1)).connect(gain).connect(out);
    },
    hat(out, t, {vel = 1, open = false} = {}) {
      const decay = open ? HAT.open : HAT.closed;
      noiseAt(t, decay + 0.02).connect(filter("highpass", HAT.highpass)).connect(filter("peaking", 10000, 1)).connect(hit(t, vel, 0.0008, decay)).connect(out);
    },
    shaker(out, t, {vel = 1} = {}) {
      noiseAt(t, SHAKER.attack + SHAKER.decay + 0.02).connect(filter("bandpass", SHAKER.bandHz, 0.9)).connect(hit(t, vel, SHAKER.attack, SHAKER.decay)).connect(out);
    },
    tom(out, t, {vel = 1, hz = 110, decay = 0.38} = {}) {
      const body = osc("sine", hz * 1.5, t, t + decay + 0.05);
      body.frequency.exponentialRampToValueAtTime(hz, t + 0.05);
      body.connect(hit(t, vel, 0.002, decay)).connect(out);
      noiseAt(t, 0.08).connect(filter("lowpass", 900)).connect(hit(t, vel * 0.35, 0.001, 0.05)).connect(out);
    },
    crash(out, t, {vel = 1, decay = CRASH.decay} = {}) {
      noiseAt(t, decay + 0.1).connect(filter("highpass", CRASH.highpass)).connect(hit(t, vel, 0.002, decay)).connect(out);
      noiseAt(t, decay * 0.6).connect(filter("bandpass", 9000, 2)).connect(hit(t, vel * 0.6, 0.002, decay * 0.5)).connect(out);
    },
    impact(out, t, {vel = 1} = {}) {
      const boom = osc("sine", IMPACT.startHz, t, t + IMPACT.decay + 0.1);
      boom.frequency.exponentialRampToValueAtTime(IMPACT.endHz, t + IMPACT.sweep);
      boom.connect(hit(t, vel, 0.004, IMPACT.decay)).connect(out);
      const thud = filter("lowpass", 2400);
      thud.frequency.exponentialRampToValueAtTime(180, t + IMPACT.noiseDecay);
      noiseAt(t, IMPACT.noiseDecay + 0.1).connect(thud).connect(hit(t, vel * 0.7, 0.002, IMPACT.noiseDecay)).connect(out);
    },
    subDrop(out, t, {vel = 1, duration = 1.2} = {}) {
      const body = osc("sine", 85, t, t + duration + 0.05);
      body.frequency.exponentialRampToValueAtTime(32, t + duration);
      body.connect(hit(t, vel, 0.01, duration)).connect(out);
    },
    riser(out, t0, t1, {vel = 1, fromMidi = 48, toMidi = 79} = {}) {
      const band = filter("bandpass", 350, 2.5);
      band.frequency.setValueAtTime(350, t0);
      band.frequency.exponentialRampToValueAtTime(9500, t1);
      const swell = new GainNode(ctx, {gain: 0});
      swell.gain.setValueAtTime(SILENCE, t0);
      swell.gain.exponentialRampToValueAtTime(vel, t1);
      noiseAt(t0, t1 - t0).connect(band).connect(swell).connect(out);
      const tone = osc("sawtooth", midiHz(fromMidi), t0, t1);
      tone.frequency.exponentialRampToValueAtTime(midiHz(toMidi), t1);
      const toneGain = new GainNode(ctx, {gain: 0});
      toneGain.gain.setValueAtTime(SILENCE, t0);
      toneGain.gain.exponentialRampToValueAtTime(vel * 0.18, t1);
      tone.connect(filter("lowpass", 2600)).connect(toneGain).connect(out);
    },
    reverseCymbal(out, t0, t1, {vel = 1} = {}) {
      const swell = new GainNode(ctx, {gain: 0});
      swell.gain.setValueAtTime(SILENCE, t0);
      swell.gain.exponentialRampToValueAtTime(vel, t1);
      noiseAt(t0, t1 - t0).connect(filter("highpass", 5200)).connect(swell).connect(out);
    },
    bass(out, t, midi, duration, {vel = 1, wave = "sawtooth", cutoff = 380, envelope = 1500, decay = 0.16, q = 5, sub = 0.5, release = 0.06} = {}) {
      const tone = filter("lowpass", cutoff + envelope, q);
      tone.frequency.setValueAtTime(cutoff + envelope, t);
      tone.frequency.setTargetAtTime(cutoff, t, decay / 3);
      const {gain, end} = adsr(t, duration, vel, {attack: 0.004, decay: 0.12, sustain: 0.8, release});
      osc(wave, midiHz(midi), t, end).connect(tone).connect(gain).connect(out);
      if (sub) osc("sine", midiHz(midi), t, end).connect(new GainNode(ctx, {gain: sub})).connect(gain);
    },
    pad(out, t, midis, duration, {vel = 1, wave = "sawtooth", attack = 0.6, release = 1.2, cutoff = 1800, cutoffEnd, detune = 11, spread = 0.7} = {}) {
      const tone = filter("lowpass", cutoff, 0.8);
      if (cutoffEnd) {
        tone.frequency.setValueAtTime(cutoff, t);
        tone.frequency.exponentialRampToValueAtTime(cutoffEnd, t + duration);
      }
      const {gain, end} = adsr(t, duration, vel / Math.sqrt(midis.length), {attack, decay: 0.8, sustain: 0.85, release});
      tone.connect(gain).connect(out);
      midis.forEach((midi, i) => [-detune, 0, detune].forEach((cents, j) => {
        const pan = new StereoPannerNode(ctx, {pan: spread * ((j - 1) * 0.8 + (i / Math.max(1, midis.length - 1) - 0.5) * 0.4)});
        osc(wave, midiHz(midi), t, end, cents).connect(new GainNode(ctx, {gain: 0.33})).connect(pan).connect(tone);
      }));
    },
    lead(out, t, midi, duration, {vel = 1, wave = "sawtooth", cutoff = 3200, attack = 0.012, release = 0.18, detune = 7, vibrato = 1} = {}) {
      const {gain, end} = adsr(t, duration, vel, {attack, decay: 0.25, sustain: 0.75, release});
      const tone = filter("lowpass", cutoff * 1.6, 1.2);
      tone.frequency.setValueAtTime(cutoff * 1.6, t);
      tone.frequency.setTargetAtTime(cutoff, t, 0.08);
      tone.connect(gain).connect(out);
      const lfo = osc("sine", VIBRATO.rate, t, end), depth = new GainNode(ctx, {gain: 0});
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(VIBRATO.cents * vibrato, t + VIBRATO.delay + 0.2);
      lfo.connect(depth);
      for (const cents of [-detune, detune]) {
        const voice = osc(wave, midiHz(midi), t, end, cents);
        depth.connect(voice.detune);
        voice.connect(new GainNode(ctx, {gain: 0.5})).connect(tone);
      }
    },
    pluck(out, t, midi, {vel = 1, decay = 0.32, cutoff = 4800, wave = "sawtooth"} = {}) {
      const tone = filter("lowpass", cutoff, 2);
      tone.frequency.setValueAtTime(cutoff, t);
      tone.frequency.exponentialRampToValueAtTime(Math.max(120, midiHz(midi) * 1.2), t + decay);
      osc(wave, midiHz(midi), t, t + decay + 0.05).connect(tone).connect(hit(t, vel, 0.002, decay)).connect(out);
    },
    marimba(out, t, midi, {vel = 1} = {}) {
      const hz = midiHz(midi), decay = MARIMBA_DECAY * Math.sqrt(MIDDLE_C_HZ / hz);
      const PARTIALS = [[1, 1, 1], [3.93, 0.22, 0.28], [9.9, 0.06, 0.06]];  // [ratio, level, decay share]: a tuned bar's overtones
      for (const [ratio, level, share] of PARTIALS) osc("sine", hz * ratio, t, t + decay * share + 0.05).connect(hit(t, vel * level, 0.0015, decay * share)).connect(out);
    },
    bell(out, t, midi, {vel = 1, decay = 2.2} = {}) {
      const PARTIALS = [[1, 1, 1], [2.76, 0.42, 0.55], [5.4, 0.22, 0.3], [8.93, 0.1, 0.18]];  // glockenspiel bar ratios
      for (const [ratio, level, share] of PARTIALS) osc("sine", midiHz(midi) * ratio, t, t + decay * share + 0.05).connect(hit(t, vel * level, 0.001, decay * share)).connect(out);
    },
    epiano(out, t, midi, duration, {vel = 1, wow} = {}) {
      const hz = midiHz(midi);
      const {gain, end} = adsr(t, duration, vel, {attack: 0.003, decay: 1.4, sustain: 0.35, release: 0.45});
      const index = new GainNode(ctx, {gain: hz * 2.2});
      index.gain.setValueAtTime(hz * 2.2, t);
      index.gain.setTargetAtTime(hz * 0.25, t, 0.25);
      const modulator = osc("sine", hz, t, end);
      modulator.connect(index);
      for (const [cents, pan] of [[-4, -0.25], [4, 0.25]]) {
        const carrier = osc("sine", hz, t, end, cents);
        index.connect(carrier.frequency);
        if (wow) wow.connect(carrier.detune);
        carrier.connect(new StereoPannerNode(ctx, {pan})).connect(gain);
      }
      gain.connect(out);
    },
    brass(out, t, midis, duration, {vel = 1, attack = 0.12, release = 0.9, open = 2600} = {}) {
      const tone = filter("lowpass", 220, 1.5);
      tone.frequency.setValueAtTime(220, t);
      tone.frequency.exponentialRampToValueAtTime(open, t + attack * 2.5);
      tone.frequency.setTargetAtTime(open * 0.5, t + attack * 2.5, 0.6);
      const {gain, end} = adsr(t, duration, vel / Math.sqrt(midis.length), {attack, decay: 0.6, sustain: 0.8, release});
      tone.connect(gain).connect(out);
      for (const midi of midis) for (const cents of [-6, 6]) osc("sawtooth", midiHz(midi), t, end, cents).connect(new GainNode(ctx, {gain: 0.4})).connect(tone);
    },
    drone(out, t, midi, duration, {vel = 1, cutoff = 320} = {}) {
      const tone = filter("lowpass", cutoff, 3);
      const lfo = osc("sine", 0.13, t, t + duration + 2.5), sweep = new GainNode(ctx, {gain: cutoff * 0.4});
      lfo.connect(sweep).connect(tone.frequency);
      const {gain, end} = adsr(t, duration, vel, {attack: 2, decay: 1, sustain: 1, release: 2});
      tone.connect(gain).connect(out);
      for (const cents of [-9, 9]) osc("sawtooth", midiHz(midi), t, end, cents).connect(tone);
      osc("sine", midiHz(midi), t, end).connect(new GainNode(ctx, {gain: 0.6})).connect(gain);
    },
    crackle(out, t0, t1) {
      const length = Math.ceil((t1 - t0) * ctx.sampleRate), buffer = ctx.createBuffer(1, length, ctx.sampleRate), samples = buffer.getChannelData(0);
      const POP_RATE = 9 / ctx.sampleRate, POP_DECAY = 0.82, HISS = 0.012;  // ~9 pops a second, each about a millisecond, under a faint hiss
      let pop = 0, hiss = 0;
      for (let i = 0; i < length; i++) {
        if (rand() < POP_RATE) pop = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.75);
        hiss += ((rand() * 2 - 1) - hiss) * 0.3;
        samples[i] = pop + hiss * HISS;
        pop *= POP_DECAY;
      }
      const source = new AudioBufferSourceNode(ctx, {buffer});
      source.connect(filter("bandpass", 2500, 0.6)).connect(out);
      source.start(t0);
    },
    lfo(hz, cents, t0, t1) {
      const depth = new GainNode(ctx, {gain: cents});
      osc("sine", hz, t0, t1).connect(depth);
      return depth;
    },
  };
}

// ---------------------------------------------------------------- arrangement helpers

/**
 * Pure function. One entry per bar of a structure with its section context.
 *
 * @param {object} plan - From structure()
 * @returns {Array<{index: number, t: number, section: object, inSection: number, first: boolean, last: boolean, progress: number}>}
 *
 * @example barList(structure("neon-sting", 120, 10))[1].section.name // "drop"
 */
export function barList(plan) {
  return plan.sections.flatMap(section => Array.from({length: section.bars}, (_, inSection) => ({
    index: section.startBar + inSection, t: (section.startBar + inSection) * plan.bar, section, inSection,
    first: inSection === 0, last: inSection === section.bars - 1, progress: inSection / section.bars,
  })));
}

/**
 * Near-pure function (advances the generator). The song-level choices shared by a recipe's bars: chord progression
 * and two motifs.
 *
 * @param {object} def - Recipe definition
 * @param {object} plan - From structure()
 * @param {() => number} rand
 * @returns {object} song
 */
function makeSong(def, plan, rand) {
  const progression = def.progressions[Math.floor(rand() * def.progressions.length)];
  const motifOptions = def.motif ?? {};
  return {
    def, plan, rand, progression, key: def.key, scale: def.scale, step: plan.beat / STEPS_PER_BEAT,
    motifs: [makeMotif(rand, motifOptions), makeMotif(rand, motifOptions)],
  };
}

/**
 * Pure function. The chord root degree of a bar (the progression loops; the final bar resolves home).
 *
 * @param {object} song
 * @param {number} barIndex
 * @returns {number}
 *
 * @example chordAt({progression: [0, 5, 2, 6], plan: {bars: 8}}, 5) // 5
 * @example chordAt({progression: [0, 5, 2, 6], plan: {bars: 8}}, 7) // 0 (final bar)
 */
export const chordAt = (song, barIndex) => barIndex === song.plan.bars - 1 ? 0 : song.progression[barIndex % song.progression.length];

/**
 * Pure function. MIDI notes of the bar's chord voiced near a centre.
 *
 * @param {object} song
 * @param {number} degree - Chord root degree
 * @param {number} size - 3 or 4
 * @param {number} center - MIDI
 * @returns {number[]}
 *
 * @example chordMidis({key: 57, scale: "minor"}, 0, 3, 64) // [60, 64, 69]
 */
export const chordMidis = (song, degree, size, center) => voiceNear(chordDegrees(degree, size).map(d => scaleMidi(song.key, song.scale, d)), center);

/**
 * Pure function. The bass note of a chord degree, the root placed in the octave at or below `top`.
 *
 * @param {object} song
 * @param {number} degree
 * @param {number} top - Highest allowed MIDI note
 * @returns {number}
 *
 * @example bassMidi({key: 57, scale: "minor"}, 5, 43) // 41 (F2)
 */
export function bassMidi(song, degree, top) {
  const midi = scaleMidi(song.key, song.scale, degree);
  return midi - 12 * Math.ceil((midi - top) / 12);
}

/**
 * Command. Plays the song's motif over one bar: the bar's half of a two-bar phrase, notes on strong steps snapped to
 * the chord, through `voice(t, midi, seconds, velocity)`.
 *
 * @param {object} song
 * @param {object} bar - From barList
 * @param {number} root - MIDI note of melody degree 0
 * @param {(t: number, midi: number, seconds: number, velocity: number) => void} voice
 * @param {{swing?: number, size?: number, legato?: number}} [options]
 */
function playMotif(song, bar, root, voice, {swing = 0, size = 3, legato = 0.9} = {}) {
  const motif = song.motifs[Math.floor(bar.index / MOTIF_BARS) % 2], half = bar.index % MOTIF_BARS;
  const chord = chordAt(song, bar.index);
  for (const note of motif) {
    if (Math.floor(note.step / STEPS_PER_BAR) !== half) continue;
    const step = note.step % STEPS_PER_BAR, strong = step % 4 === 0;
    const degree = strong ? snapToChord(note.degree, chord, size) : note.degree;
    const length = Math.min(note.length, STEPS_PER_BAR - step);
    voice(stepTime(bar.t, step, song.step, swing), scaleMidi(root, song.scale, degree), length * song.step * legato, strong ? 1 : 0.8);
  }
}

/**
 * Command. Plays a sixteenth drum pattern in one bar.
 *
 * @param {object} song
 * @param {object} bar
 * @param {string} pattern - See patternHits
 * @param {(t: number, velocity: number) => void} voice
 * @param {number} [swing]
 */
function playPattern(song, bar, pattern, voice, swing = 0) {
  for (const [step, velocity] of patternHits(pattern)) voice(stepTime(bar.t, step, song.step, swing), velocity);
}

/**
 * Command. An accelerating snare roll from t0 to t1 (quarters, eighths, sixteenths, thirty-seconds), getting louder.
 *
 * @param {object} kit
 * @param {object} out
 * @param {number} t0
 * @param {number} t1
 * @param {number} beat - Seconds per beat
 * @param {number} [vel]
 */
function snareRoll(kit, out, t0, t1, beat, vel = 1) {
  const quarters = (t1 - t0) / beat;
  for (let position = 0; position < quarters - 1e-6;) {
    const u = position / quarters;
    kit.snare(out, t0 + position * beat, {vel: vel * (0.3 + 0.7 * u * u)});
    position += u < 0.25 ? 1 : u < 0.5 ? 0.5 : u < 0.8 ? 0.25 : 0.125;
  }
}

// ---------------------------------------------------------------- recipes

/** Command. "Neon sting": synthwave channel intro, intro swell, a three-bar drop, a ringing final hit. */
function playNeon(kit, mix, song) {
  const {plan} = song;
  const s = {
    kick: strip(mix, {bus: "drums", gain: 1}), snare: strip(mix, {bus: "drums", gain: 0.55, reverb: 0.5}),
    hat: strip(mix, {bus: "drums", gain: 0.2, pan: 0.25}), tom: strip(mix, {bus: "drums", gain: 0.55, reverb: 0.3}),
    bass: strip(mix, {gain: 0.42}), pad: strip(mix, {gain: 0.3, reverb: 0.45}),
    arp: strip(mix, {gain: 0.13, pan: -0.25, delay: 0.35, reverb: 0.2}), lead: strip(mix, {gain: 0.2, pan: 0.1, delay: 0.28, reverb: 0.3}),
    fx: strip(mix, {gain: 0.45, reverb: 0.5}),
  };
  const kicks = [];
  for (const bar of barList(plan)) {
    const name = bar.section.name, degree = chordAt(song, bar.index);
    const chord = chordMidis(song, degree, 3, 64), bassNote = bassMidi(song, degree, 40);
    const arpNotes = [...chord, chord[0] + 12, chord[1] + 12];
    if (name === "intro") {
      kit.pad(s.pad.input, bar.t, chord, plan.bar, {cutoff: 500, cutoffEnd: 3000, attack: plan.bar * 0.6});
      for (let step = 0; step < STEPS_PER_BAR; step++) {
        const u = (bar.inSection * STEPS_PER_BAR + step) / (bar.section.bars * STEPS_PER_BAR);
        kit.pluck(s.arp.input, stepTime(bar.t, step, song.step), arpNotes[step % arpNotes.length], {vel: 0.35 + 0.65 * u, cutoff: 700 + 4000 * u});
      }
      if (bar.last) {
        kit.riser(s.fx.input, bar.t, bar.t + plan.bar, {vel: 0.55});
        kit.reverseCymbal(s.fx.input, bar.t + plan.bar / 2, bar.t + plan.bar, {vel: 0.5});
        snareRoll(kit, s.snare.input, bar.t + plan.bar / 2, bar.t + plan.bar, plan.beat, 0.5);
      }
    } else if (name === "drop") {
      const fill = bar.last;
      if (bar.first) { kit.crash(s.fx.input, bar.t, {vel: 0.6}); kit.impact(s.fx.input, bar.t, {vel: 0.7}); }
      playPattern(song, bar, fill ? "x---x---x-------" : "x---x---x---x---", (t, v) => { kit.kick(s.kick.input, t, {vel: v}); kicks.push(t); });
      playPattern(song, bar, "----x-------x---", (t, v) => kit.snare(s.snare.input, t, {vel: v, decay: 0.3}));
      playPattern(song, bar, fill ? ".-x-.-x-.-x-----" : ".-x-.-x-.-x-.-x-", (t, v) => kit.hat(s.hat.input, t, {vel: v}));
      if (fill) [0, 1, 2, 3].forEach(k => kit.tom(s.tom.input, stepTime(bar.t, 12 + k, song.step), {hz: 190 - 30 * k, vel: 0.7 + 0.1 * k}));
      for (let step = 0; step < STEPS_PER_BAR; step += 2) kit.bass(s.bass.input, stepTime(bar.t, step, song.step), bassNote + (step % 4 === 2 ? 12 : 0), song.step * 1.7, {vel: 0.9});
      kit.pad(s.pad.input, bar.t, chord, plan.bar * 0.95, {cutoff: 2600, attack: 0.08, release: 0.5});
      for (let step = 0; step < STEPS_PER_BAR; step++) kit.pluck(s.arp.input, stepTime(bar.t, step, song.step), arpNotes[[0, 1, 2, 3, 4, 3, 2, 1][step % 8]], {vel: 0.75});
      if (!fill || bar.section.bars === 1) playMotif(song, bar, song.key + 12, (t, midi, length, v) => kit.lead(s.lead.input, t, midi, length, {vel: v}));
    } else {
      if (bar.first) {
        const home = chordMidis(song, 0, 3, 64);
        kit.kick(s.kick.input, bar.t);
        kit.snare(s.snare.input, bar.t, {decay: 0.5});
        kit.crash(s.fx.input, bar.t, {vel: 0.8, decay: 2.6});
        kit.impact(s.fx.input, bar.t, {vel: 1});
        kit.pad(s.pad.input, bar.t, [...home, home[0] + 12], plan.bar * 0.5, {cutoff: 3200, attack: 0.02, release: plan.bar * 0.8});
        kit.lead(s.lead.input, bar.t, home[0] + 12, plan.bar * 0.45, {release: plan.bar * 0.5});
        kit.bass(s.bass.input, bar.t, bassMidi(song, 0, 40), plan.bar * 0.5, {release: 0.6});
      }
    }
  }
  duck(mix, kicks, 0.3, SIDECHAIN_RELEASE_BEATS * plan.beat);
}

/** Command. "Lo-fi drift": swung boom-bap, FM electric piano sevenths with tape wow, vinyl crackle, a soft flute line. */
function playLofi(kit, mix, song) {
  const {plan} = song;
  const SWING = 0.28;  // a lazy hip-hop swing on the off-sixteenths
  const s = {
    kick: strip(mix, {bus: "drums", gain: 0.85, lowpass: 2500}), snare: strip(mix, {bus: "drums", gain: 0.36, reverb: 0.25, lowpass: 5000}),
    hat: strip(mix, {bus: "drums", gain: 0.13, pan: 0.3, lowpass: 9000}), keys: strip(mix, {gain: 0.34, reverb: 0.3, lowpass: 900}),
    bass: strip(mix, {gain: 0.5}), flute: strip(mix, {gain: 0.17, pan: -0.15, reverb: 0.4, delay: 0.25}),
    vinyl: strip(mix, {bus: "drums", gain: 0.05}), bell: strip(mix, {gain: 0.12, reverb: 0.5, pan: 0.3}),
  };
  const wow = kit.lfo(0.55, 9, 0, plan.duration + 2);  // tape wow: ±9 cents at about one cycle every two seconds
  kit.crackle(s.vinyl.input, 0, plan.duration);
  const groove = plan.sections.find(section => section.name !== "intro") ?? plan.sections[0];
  s.keys.lowpass.frequency.setValueAtTime(900, 0);
  s.keys.lowpass.frequency.exponentialRampToValueAtTime(5200, Math.max(groove.start, plan.beat));  // the intro opens up like a filter sweep
  for (const bar of barList(plan)) {
    const name = bar.section.name, degree = chordAt(song, bar.index), final = bar.index === plan.bars - 1;
    const chord = chordMidis(song, degree, 4, 62), root = bassMidi(song, degree, 45);
    const strum = (t, length, vel) => chord.forEach((midi, i) => kit.epiano(s.keys.input, t + i * 0.014, midi, length, {vel, wow}));
    if (final) {
      strum(bar.t, plan.bar * 0.8, 0.9);
      kit.bass(s.bass.input, bar.t, root, plan.bar * 0.6, {wave: "triangle", cutoff: 400, envelope: 300, release: 0.8});
      kit.bell(s.bell.input, bar.t + plan.beat, scaleMidi(song.key + 24, song.scale, 4));
      continue;
    }
    const soft = name === "intro" ? 0.6 : 1;  // the intro keys sit under the groove that follows, not above it
    strum(bar.t, plan.beat * 2.4, 0.85 * soft);
    strum(stepTime(bar.t, 10, song.step, SWING), plan.beat * 1.4, 0.6 * soft);
    if (name === "intro") continue;
    playPattern(song, bar, bar.index % 2 ? "x------x-xx-----" : "x------x--x-----", (t, v) => kit.kick(s.kick.input, t, {vel: v * 0.9, decay: 0.5, click: 0.08}), SWING);
    playPattern(song, bar, bar.index % 4 === 3 ? "----x-------x-.o" : "----x-------x---", (t, v) => kit.snare(s.snare.input, t, {vel: v, toneHz: 210, decay: 0.16}), SWING);
    playPattern(song, bar, "x-o.x-o-x-o.x-oo", (t, v) => kit.hat(s.hat.input, t, {vel: v}), SWING);
    kit.bass(s.bass.input, bar.t, root, song.step * 6, {wave: "triangle", cutoff: 420, envelope: 400, sub: 0.7});
    kit.bass(s.bass.input, stepTime(bar.t, 7, song.step, SWING), root + 7, song.step * 2.5, {wave: "triangle", cutoff: 420, envelope: 400, sub: 0.7, vel: 0.7});
    kit.bass(s.bass.input, stepTime(bar.t, 10, song.step, SWING), root, song.step * 5, {wave: "triangle", cutoff: 420, envelope: 400, sub: 0.7, vel: 0.85});
    if (name === "melody") playMotif(song, bar, song.key + 12, (t, midi, length, v) => kit.lead(s.flute.input, t, midi, length, {vel: v, wave: "triangle", cutoff: 2400, attack: 0.05, release: 0.3, detune: 3}), {swing: SWING, size: 4});
  }
}

/** Command. "Horizon swell": cinematic drone, ostinato, taiko build with a riser, an impact into brass, a final boom. */
function playCinematic(kit, mix, song) {
  const {plan} = song;
  const s = {
    drone: strip(mix, {gain: 0.4, reverb: 0.3}), shimmer: strip(mix, {gain: 0.16, reverb: 0.8, delay: 0.3, highpass: 600}),
    ostinato: strip(mix, {gain: 0.16, pan: 0.2, delay: 0.2, reverb: 0.3}), taiko: strip(mix, {bus: "drums", gain: 0.75, reverb: 0.45}),
    brass: strip(mix, {gain: 0.36, reverb: 0.5}), lead: strip(mix, {gain: 0.2, reverb: 0.55, pan: -0.1}),
    fx: strip(mix, {gain: 0.55, reverb: 0.6}), sub: strip(mix, {gain: 0.6}),
  };
  for (const section of plan.sections) {
    if (section.name !== "outro") kit.drone(s.drone.input, section.start, bassMidi(song, 0, 45), section.end - section.start, {vel: 0.35 + 0.65 * section.energy});  // drone swells with the section: about 6 dB from intro to drop
  }
  for (const bar of barList(plan)) {
    const name = bar.section.name, degree = chordAt(song, bar.index);
    const high = chordMidis(song, degree, 3, 79), low = chordMidis(song, degree, 3, 52), root = bassMidi(song, degree, 45);
    const taiko = (t, vel) => kit.tom(s.taiko.input, t, {hz: 68, decay: 0.85, vel});
    if (name === "outro") {
      if (bar.first) {
        kit.impact(s.fx.input, bar.t, {vel: 1});
        kit.crash(s.fx.input, bar.t, {vel: 0.6, decay: 3});
        kit.brass(s.brass.input, bar.t, [root, ...chordMidis(song, 0, 3, 52)], plan.bar * 0.6, {release: plan.bar * 0.6});
        kit.pad(s.shimmer.input, bar.t, chordMidis(song, 0, 3, 79), plan.bar * 0.5, {wave: "triangle", attack: 0.05, release: plan.bar});
        taiko(bar.t, 1);
      }
      continue;
    }
    kit.pad(s.shimmer.input, bar.t, high, plan.bar, {wave: "triangle", attack: name === "intro" ? plan.bar * 0.7 : 0.4, release: 1.5, cutoff: 5000});
    if (name === "intro") {
      if (bar.first) taiko(bar.t, 0.45);
      continue;
    }
    const sectionU = (bar.inSection + 0.5) / bar.section.bars;
    const ostinato = [low[0], low[2], low[0] + 12, low[2]];
    for (let step = 0; step < STEPS_PER_BAR; step += 2) {
      kit.pluck(s.ostinato.input, stepTime(bar.t, step, song.step), ostinato[(step / 2) % 4], {vel: 0.8, cutoff: name === "build" ? 600 + 3400 * sectionU : 4200, decay: 0.28});
    }
    if (name === "build") {
      const pattern = bar.last ? "x-o-x-o-x-x-xxxx" : bar.inSection % 2 ? "x-------x---x---" : "x-------x-------";
      playPattern(song, bar, pattern, (t, v) => taiko(t, v * (0.45 + 0.5 * sectionU)));
      if (bar.last) kit.riser(s.fx.input, bar.t, bar.t + plan.bar, {vel: 0.7, fromMidi: 40, toMidi: 76});
    } else {
      if (bar.first) {
        kit.impact(s.fx.input, bar.t, {vel: 1});
        kit.crash(s.fx.input, bar.t, {vel: 0.55});
        kit.subDrop(s.sub.input, bar.t, {vel: 0.9});
      }
      playPattern(song, bar, "x--o--x-x-o-x-..", (t, v) => taiko(t, v * 0.9));
      kit.brass(s.brass.input, bar.t, [root, ...low], plan.bar * 0.92);
      playMotif(song, bar, song.key + 12, (t, midi, length, v) => kit.brass(s.lead.input, t, [midi], length, {vel: v, attack: 0.08, release: 0.5, open: 3400}));
    }
  }
}

/** Command. "Pulse house": four-on-the-floor, sidechained stabs and offbeat bass, a snare-roll build, a big drop. */
function playHouse(kit, mix, song) {
  const {plan} = song;
  const s = {
    kick: strip(mix, {bus: "drums", gain: 1}), clap: strip(mix, {bus: "drums", gain: 0.42, reverb: 0.25}),
    snare: strip(mix, {bus: "drums", gain: 0.32, reverb: 0.2}), hat: strip(mix, {bus: "drums", gain: 0.16, pan: 0.2}),
    open: strip(mix, {bus: "drums", gain: 0.15, pan: -0.15}), shaker: strip(mix, {bus: "drums", gain: 0.08, pan: 0.35}),
    bass: strip(mix, {gain: 0.45}), stab: strip(mix, {gain: 0.26, reverb: 0.2, delay: 0.15, lowpass: 600}),
    lead: strip(mix, {gain: 0.16, delay: 0.3, reverb: 0.25, pan: 0.1}), pad: strip(mix, {gain: 0.2, reverb: 0.5}),
    arp: strip(mix, {gain: 0.12, delay: 0.35, pan: -0.3}), fx: strip(mix, {gain: 0.45, reverb: 0.5}),
  };
  const kicks = [];
  const STAB = "---x--x---x--x--";  // the classic syncopated house chord rhythm
  const cutoffAt = (t, hz) => s.stab.lowpass.frequency.linearRampToValueAtTime(hz, t);
  s.stab.lowpass.frequency.setValueAtTime(600, 0);
  for (const bar of barList(plan)) {
    const name = bar.section.name, degree = chordAt(song, bar.index), final = bar.index === plan.bars - 1;
    const chord = chordMidis(song, degree, 4, 63), root = bassMidi(song, degree, 43);
    const kick = (t, v) => { kit.kick(s.kick.input, t, {vel: v, decay: 0.5, endHz: 44}); kicks.push(t); };
    const stabs = () => playPattern(song, bar, STAB, t => kit.pad(s.stab.input, t, chord, song.step * 1.5, {attack: 0.004, release: 0.12, cutoff: 6000, detune: 14}));
    if (final) {
      kick(bar.t, 1);
      kit.crash(s.fx.input, bar.t, {vel: 0.7, decay: 2.4});
      kit.pad(s.stab.input, bar.t, chord, plan.beat, {attack: 0.004, release: plan.bar * 0.6, cutoff: 6000});
      kit.bass(s.bass.input, bar.t, root, plan.beat * 2, {release: 0.4});
      cutoffAt(bar.t, 3000);
      continue;
    }
    if (name === "intro" || name === "outro") {
      playPattern(song, bar, "x---x---x---x---", kick);
      playPattern(song, bar, ".-o-.-o-.-o-.-o-", (t, v) => kit.hat(s.hat.input, t, {vel: v}));
      stabs();
      cutoffAt(bar.t + plan.bar, name === "intro" ? 600 + 1400 * (bar.inSection + 1) / bar.section.bars : 2000 - 1400 * (bar.inSection + 1) / bar.section.bars);
    } else if (name === "build") {
      const lastHalf = bar.last;
      playPattern(song, bar, lastHalf ? "x---x-----------" : "x---x---x---x---", kick);
      playPattern(song, bar, "----x-------x---", (t, v) => kit.clap(s.clap.input, t, {vel: v * 0.8}));
      stabs();
      cutoffAt(bar.t + plan.bar, 2000 + 4000 * (bar.inSection + 1) / bar.section.bars);
      if (bar.first) {
        kit.riser(s.fx.input, bar.t, bar.section.end, {vel: 0.6});
        snareRoll(kit, s.snare.input, bar.t, bar.section.end, plan.beat);
      }
    } else if (name === "break") {
      kit.pad(s.pad.input, bar.t, chord, plan.bar, {attack: 0.4, release: 1, cutoff: 1400 + 2000 * bar.progress});
      for (let step = 0; step < STEPS_PER_BAR; step++) kit.pluck(s.arp.input, stepTime(bar.t, step, song.step), [...chord, chord[0] + 12][[0, 2, 1, 3, 4, 3, 1, 2][step % 8]], {vel: 0.7, cutoff: 3000});
      cutoffAt(bar.t + plan.bar, 1500);
      if (bar.last) {
        kit.riser(s.fx.input, bar.t, bar.t + plan.bar, {vel: 0.55});
        snareRoll(kit, s.snare.input, bar.t + plan.bar / 2, bar.t + plan.bar, plan.beat, 0.8);
      }
    } else {
      if (bar.first) { kit.crash(s.fx.input, bar.t, {vel: 0.65}); kit.impact(s.fx.input, bar.t, {vel: 0.6}); cutoffAt(bar.t, 6000); }
      playPattern(song, bar, "x---x---x---x---", kick);
      playPattern(song, bar, "----x-------x---", (t, v) => kit.clap(s.clap.input, t, {vel: v}));
      playPattern(song, bar, "--x---x---x---x-", (t, v) => kit.hat(s.open.input, t, {vel: v, open: true}));
      playPattern(song, bar, "xoxoxoxoxoxoxoxo", (t, v) => kit.shaker(s.shaker.input, t, {vel: v}));
      playPattern(song, bar, "--x-.-x---x-.-xo", (t, v) => kit.bass(s.bass.input, t, root + (v < 0.5 ? 12 : 0), song.step * 1.6, {vel: 0.6 + 0.4 * v, wave: "square", cutoff: 300, envelope: 2200, q: 8}));
      stabs();
      playMotif(song, bar, song.key + 12, (t, midi, length, v) => kit.lead(s.lead.input, t, midi, length, {vel: v, wave: "square", cutoff: 2600, vibrato: 0.5}));
    }
  }
  duck(mix, kicks, 0.6, SIDECHAIN_RELEASE_BEATS * plan.beat);
}

/** Command. "Pocket pop": bouncy marimba hook, finger snaps, plucked offbeat chords, a glockenspiel answer. */
function playPop(kit, mix, song) {
  const {plan} = song;
  const s = {
    kick: strip(mix, {bus: "drums", gain: 0.8}), clap: strip(mix, {bus: "drums", gain: 0.34, reverb: 0.25}),
    snap: strip(mix, {bus: "drums", gain: 0.3, reverb: 0.2, pan: 0.2}), shaker: strip(mix, {bus: "drums", gain: 0.1, pan: -0.3}),
    bass: strip(mix, {gain: 0.5}), marimba: strip(mix, {gain: 0.5, reverb: 0.22, delay: 0.1}),
    pluck: strip(mix, {gain: 0.13, pan: 0.3, reverb: 0.15}), glock: strip(mix, {gain: 0.16, reverb: 0.4, delay: 0.25, pan: -0.2}),
    pad: strip(mix, {gain: 0.1, reverb: 0.4}),
  };
  const BOUNCE = [[0, 0, 1], [3, 0, 0.6], [6, 12, 0.8], [8, 7, 0.9], [11, 0, 0.6], [14, 12, 0.7]];  // [step, interval, velocity]: an octave-bouncing pop bassline
  for (const bar of barList(plan)) {
    const name = bar.section.name, degree = chordAt(song, bar.index), final = bar.index === plan.bars - 1;
    const chord = chordMidis(song, degree, 3, 67), root = bassMidi(song, degree, 45);
    const snap = (t, v) => kit.clap(s.snap.input, t, {vel: v, bandHz: 2600, tail: 0.06});
    if (final) {
      const home = chordMidis(song, 0, 3, 72);
      [...home, home[0] + 12].forEach((midi, i) => kit.marimba(s.marimba.input, bar.t + i * song.step * 0.5, midi, {vel: 0.9}));
      kit.bell(s.glock.input, bar.t + song.step * 2, home[0] + 12);
      kit.bass(s.bass.input, bar.t, root, plan.beat * 2, {wave: "triangle", cutoff: 600, envelope: 800, release: 0.5});
      kit.kick(s.kick.input, bar.t);
      kit.clap(s.clap.input, bar.t);
      kit.pad(s.pad.input, bar.t, home, plan.beat * 2, {wave: "triangle", attack: 0.02, release: 1.5});
      continue;
    }
    playMotif(song, bar, song.key + (name === "chorus" ? 12 : 0), (t, midi, length, v) => kit.marimba(s.marimba.input, t, midi, {vel: v}));
    playPattern(song, bar, "----x-------x---", snap);
    if (name === "intro") continue;
    for (const [step, interval, vel] of BOUNCE) kit.bass(s.bass.input, stepTime(bar.t, step, song.step), root + interval, song.step * 1.6, {vel, wave: "triangle", cutoff: 500, envelope: 1400, decay: 0.08, sub: 0.6});
    playPattern(song, bar, "x-o-x-o-x-o-x-o-", (t, v) => kit.shaker(s.shaker.input, t, {vel: v}));
    kit.pad(s.pad.input, bar.t, chord, plan.bar, {wave: "triangle", attack: 0.3, release: 0.6});
    if (name === "chorus") {
      playPattern(song, bar, "x-----x-x-------", (t, v) => kit.kick(s.kick.input, t, {vel: v, decay: 0.32}));
      playPattern(song, bar, "----x-------x---", (t, v) => kit.clap(s.clap.input, t, {vel: v}));
      playPattern(song, bar, "--x--x--x-x--x--", t => chord.forEach(midi => kit.pluck(s.pluck.input, t, midi + 12, {decay: 0.18, cutoff: 3800})));
      [0, 8].forEach(step => kit.bell(s.glock.input, stepTime(bar.t, step, song.step), chord[(bar.index + step / 8) % 3] + 12, {vel: 0.6, decay: 1.4}));
      if (bar.first) kit.crash(s.clap.input, bar.t, {vel: 0.35});
    } else {
      playPattern(song, bar, "x-------x-------", (t, v) => kit.kick(s.kick.input, t, {vel: v * 0.8, decay: 0.3}));
    }
  }
}

const RECIPE_DEFS = [
  {
    id: "neon-sting", name: "Neon sting", icon: "mdi:weather-night", mood: "Upbeat synthwave channel intro: swell, drop, final hit",
    defaultBpm: 120, defaultDuration: 10, key: 57, scale: "minor",
    progressions: [[0, 5, 2, 6], [0, 5, 3, 4], [0, 3, 5, 6]],  // i VI III VII · i VI iv v · i iv VI VII
    sections: [{name: "intro", bars: 1, energy: 0.35}, {name: "drop", bars: 3, energy: 1}, {name: "outro", bars: 1, energy: 0.45}],
    mix: {reverbSeconds: 3.2, delayBeats: 0.75}, motif: {density: 0.55, low: 0, high: 7}, play: playNeon,
  },
  {
    id: "lofi-drift", name: "Lo-fi drift", icon: "mdi:coffee-outline", mood: "Lo-fi chill for a travel montage: swung beat, warm keys, vinyl",
    defaultBpm: 84, defaultDuration: 34.29, key: 50, scale: "major",
    progressions: [[1, 4, 0, 5], [3, 2, 1, 4], [0, 5, 1, 4]],  // ii7 V7 Imaj7 vi7 · IVmaj7 iii7 ii7 V7 · Imaj7 vi7 ii7 V7
    sections: [{name: "intro", bars: 2, energy: 0.3}, {name: "groove", bars: 4, energy: 0.7}, {name: "melody", bars: 4, energy: 0.85}, {name: "outro", bars: 2, energy: 0.5}],
    mix: {reverbSeconds: 2.2, delayBeats: 0.75, lowpass: 7000}, motif: {density: 0.4, low: 2, high: 9}, play: playLofi,
  },
  {
    id: "horizon-swell", name: "Horizon swell", icon: "mdi:weather-sunset", mood: "Cinematic ambient swell: drone, taiko build, riser, impact, brass",
    defaultBpm: 90, defaultDuration: 24, key: 50, scale: "minor",
    progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 5, 3, 4]],
    sections: [{name: "intro", bars: 2, energy: 0.25}, {name: "build", bars: 3, energy: 0.6}, {name: "drop", bars: 3, energy: 1}, {name: "outro", bars: 1, energy: 0.5}],
    mix: {reverbSeconds: 4.5, delayBeats: 1}, motif: {density: 0.3, low: 0, high: 6, maxLength: 12}, play: playCinematic,
  },
  {
    id: "pulse-house", name: "Pulse house", icon: "mdi:speaker", mood: "Punchy electro house: four on the floor, sidechain pump, big drops",
    defaultBpm: 124, defaultDuration: 30.97, key: 55, scale: "minor",
    progressions: [[0, 5, 2, 6], [0, 3, 6, 5], [5, 6, 0, 0]],
    sections: [{name: "intro", bars: 2, energy: 0.45}, {name: "build", bars: 2, energy: 0.65}, {name: "drop", bars: 4, energy: 1}, {name: "break", bars: 2, energy: 0.4}, {name: "drop", bars: 4, energy: 1}, {name: "outro", bars: 2, energy: 0.5}],
    mix: {reverbSeconds: 2, delayBeats: 0.75}, motif: {density: 0.65, low: 0, high: 7}, play: playHouse,
  },
  {
    id: "pocket-pop", name: "Pocket pop", icon: "mdi:music-note-eighth", mood: "Playful marimba and pluck pop: snaps, bouncy bass, glockenspiel",
    defaultBpm: 110, defaultDuration: 17.45, key: 60, scale: "major",
    progressions: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5]],  // I V vi IV · I vi IV V · IV V I vi
    sections: [{name: "intro", bars: 1, energy: 0.3}, {name: "verse", bars: 3, energy: 0.6}, {name: "chorus", bars: 3, energy: 1}, {name: "outro", bars: 1, energy: 0.4}],
    mix: {reverbSeconds: 1.8, delayBeats: 0.5}, motif: {density: 0.7, low: 0, high: 8}, play: playPop,
  },
];

/** Public recipe list (menus, the media bin). */
export const RECIPES = RECIPE_DEFS.map(({id, name, icon, mood, defaultBpm, defaultDuration}) => ({id, name, icon, mood, defaultBpm, defaultDuration}));

/**
 * Pure function. The full definition of a recipe; throws on an unknown id.
 *
 * @param {string} id
 * @returns {object}
 *
 * @example recipeDef("pulse-house").defaultBpm // 124
 */
function recipeDef(id) {
  const def = RECIPE_DEFS.find(entry => entry.id === id);
  if (!def) throw new Error(`Unknown music recipe "${id}"`);
  return def;
}

/**
 * Query (renders audio; deterministic for a given source). Renders a piece of music to a stereo AudioBuffer of exactly
 * `duration` seconds. Missing bpm and duration take the recipe's defaults.
 *
 * @param {{recipe: string, seed?: number, bpm?: number, duration?: number}} source
 * @param {number} sampleRate - e.g. 48000
 * @returns {Promise<AudioBuffer>} (2, duration * sampleRate)
 *
 * @example await renderMusic({recipe: "neon-sting", seed: 1, bpm: 120, duration: 10}, 48000) // AudioBuffer, 480000 frames
 */
export async function renderMusic({recipe, seed = 1, bpm, duration}, sampleRate) {
  const def = recipeDef(recipe);
  bpm ??= def.defaultBpm;
  duration ??= def.defaultDuration;
  const ctx = new OfflineAudioContext({numberOfChannels: 2, length: Math.max(1, Math.ceil(duration * sampleRate)), sampleRate});
  const rand = seededRandom(hashSeed(recipe, seed));
  const plan = structure(recipe, bpm, duration);
  const mix = createMix(ctx, def.mix, plan.beat, rand);
  def.play(createKit(ctx, rand), mix, makeSong(def, plan, rand));
  return finish(await ctx.startRendering());
}
