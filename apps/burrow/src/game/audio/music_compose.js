/**
 * The composer: turns a track record (music_tracks.js) into the notes of one bar, deterministically from the track name and the bar number.
 * The loop has a fixed chord progression and a fixed melodic motif; each pass through the loop varies the motif (sequence up a step, answer phrase,
 * octave lift, second motif) so the music stays recognisable without repeating exactly.
 * Everything here is pure: same track, bar and intensity give the same notes.
 *
 * A planned event is `{layer, step, dur, inst, vel, midi?}`: `step` and `dur` count steps of the bar; percussion events have no `midi`.
 */
import {SCALES, scaleNote, chordNotes, hashSeed, makeRandom, pick} from "./theory.js";

const OCTAVE = 12;
const BAR_STEPS_REFERENCE = 16;  // bass patterns are written for a 16 step bar and rescaled
const VELOCITY_JITTER = 0.1;  // each note's velocity varies by up to this share either way
const MOTIF_RANGE = [-2, 7];  // lowest and highest chord-relative degree a melody walk may reach
const BEAT_TONES = [0, 2, 4, 7];  // chord-relative degrees that sound settled (root, third, fifth, octave); melody notes on a beat snap to them
const WALK_STEPS = [-2, -1, -1, 1, 1, 2];  // chord-relative degree moves of the melody walk, stepwise moves most likely
const DENSITY_BOOST = 0.12;  // melody and arpeggio density gained per intensity level above 1
const ARP_SHAPES = {up: [0, 1, 2, 3], updown: [0, 1, 2, 3, 2, 1], skip: [0, 2, 1, 3]};
const LEGATO = 0.9;  // melody note length as a share of the gap to the next note

/** Melody rhythms: onset steps inside a bar, by bar length in steps and density name. */
export const RHYTHM_BANKS = {
  16: {sparse: [[0, 8], [0, 6, 10], [4, 12], [0, 10], [2, 8]], mid: [[0, 4, 8, 12], [0, 3, 6, 8, 12], [0, 4, 6, 10, 12], [2, 4, 8, 10, 14]], dense: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 3, 4, 7, 8, 10, 12, 14], [0, 3, 4, 6, 8, 11, 12, 14]]},
  12: {sparse: [[0, 6], [0, 4, 8], [3, 9]], mid: [[0, 3, 6, 9], [0, 2, 4, 6, 9], [0, 3, 4, 8]], dense: [[0, 2, 4, 6, 8, 10], [0, 1, 3, 4, 6, 8, 10]]},
};

/** Bass patterns for a 16 step bar: [step, chord-relative degree (a number, or "approach" = the degree just under the next chord root), length in steps]. */
export const BASS_PATTERNS = {
  half: [[0, 0, 16]],
  root: [[0, 0, 8], [8, 4, 8]],
  walk: [[0, 0, 4], [4, 4, 4], [8, 7, 4], [12, "approach", 4]],
  pulse: [0, 2, 4, 6, 8, 10, 12, 14].map(s => [s, s % 8 === 0 ? 0 : s % 4 === 0 ? 4 : 0, 2]),
  sync: [[0, 0, 3], [3, 0, 3], [6, 4, 2], [10, 0, 3], [13, 7, 3]],
};

/** Pure function. Steps in one bar of a track. @example barSteps({beats: 4, stepsPerBeat: 4}) // 16 */
export const barSteps = track => track.beats * track.stepsPerBeat;

/**
 * Pure function. Seconds per step of a track at an intensity level (tempo rises by `tempoPerLevel` per level above 1).
 * @example stepSeconds({bpm: 120, stepsPerBeat: 4, tempoPerLevel: 0}, 1) // 0.125
 * @example stepSeconds({bpm: 120, stepsPerBeat: 4, tempoPerLevel: 0.1}, 3) // 0.10416666666666667
 */
export const stepSeconds = (track, intensity) => 60 / (track.bpm * (1 + track.tempoPerLevel * (intensity - 1))) / track.stepsPerBeat;

/** Pure function. Does a layer play at this intensity? @example layerActive({min: 2}, 1) // false */
export const layerActive = (layer, intensity) => !!layer && (layer.min ?? 1) <= intensity;

/**
 * Pure function. Round a degree to the nearest settled chord tone (BEAT_TONES).
 * @example nearestBeatTone(3) // 2 (ties go to the lower tone)
 * @example nearestBeatTone(6) // 7
 */
export const nearestBeatTone = degree => BEAT_TONES.reduce((best, d) => (Math.abs(d - degree) < Math.abs(best - degree) ? d : best), BEAT_TONES[0]);

/**
 * Near-pure function (advances `random`). A melodic motif for one bar: onsets from the rhythm bank, degrees from a random walk that lands on
 * chord tones on the beats. Returns `[{step, off, dur}]` where `off` is a chord-relative scale degree.
 */
export function makeMotif(track, bank, random) {
  const steps = barSteps(track), rhythms = RHYTHM_BANKS[steps];
  if (!rhythms) throw new Error(`no rhythm bank for ${steps} steps per bar (track ${track.name})`);
  const onsets = pick(rhythms[bank], random);
  let off = pick([0, 2, 4], random);
  return onsets.map((step, i) => {
    if (i > 0) off = Math.max(MOTIF_RANGE[0], Math.min(MOTIF_RANGE[1], off + pick(WALK_STEPS, random)));
    if (step % track.stepsPerBeat === 0) off = nearestBeatTone(off);
    const next = onsets[i + 1] ?? steps;
    return {step, off, dur: Math.max(1, Math.round((next - step) * LEGATO))};
  });
}

/** Near-pure function (fills a cache). The two motifs (A and B) of a track: the same track always gets the same ones. */
const MOTIFS = new Map();
function motifsFor(track) {
  if (!MOTIFS.has(track.name)) {
    const random = makeRandom(hashSeed(track.name));
    MOTIFS.set(track.name, [makeMotif(track, track.mel.bank, random), makeMotif(track, track.mel.bank, random)]);
  }
  return MOTIFS.get(track.name);
}

/**
 * Pure function. The motif variant for a bar of the loop: role 0 and 2 play the motif, role 1 plays it a scale step higher, role 3 answers
 * (reversed contour that ends on the chord root). Later passes lift the last notes an octave, or switch to motif B.
 * @param {{step: number, off: number, dur: number}[]} motif
 * @param {number} role bar number in the loop, modulo 4
 * @param {number} pass how many times the loop has played
 * @param {number} octaveDegrees scale degrees in one octave (7 for a seven note mode, 5 for a pentatonic one)
 * @example varyMotif([{step: 0, off: 2, dur: 4}, {step: 4, off: 4, dur: 4}], 1, 0, 7).map(n => n.off) // [3, 5]
 * @example varyMotif([{step: 0, off: 2, dur: 4}, {step: 4, off: 4, dur: 4}], 3, 0, 7).map(n => n.off) // [4, 0]
 * @example varyMotif([{step: 0, off: 2, dur: 4}, {step: 4, off: 4, dur: 4}], 0, 2, 7).map(n => n.off) // [9, 11]
 */
export function varyMotif(motif, role, pass, octaveDegrees) {
  let notes = motif.map(n => ({...n}));
  if (role === 1) notes.forEach(n => { n.off += 1; });
  if (role === 3) {
    const offs = notes.map(n => n.off).reverse();
    notes.forEach((n, i) => { n.off = offs[i]; });
    notes[notes.length - 1].off = 0;
  }
  if (pass % 4 === 2) notes.slice(-2).forEach(n => { n.off += octaveDegrees; });
  return notes;
}

/** Pure function. Velocity with a small random variation. @example humanize(0.5, () => 0.5) // 0.5 */
export const humanize = (vel, random) => vel * (1 + (random() * 2 - 1) * VELOCITY_JITTER);

/** Near-pure function (advances `random`). Pad events: the chord held for `every` bars, written on the first bar of each group. */
function planPad(track, bar, chord, random) {
  const layer = track.pad;
  if (bar % layer.every !== 0) return [];
  return chord.map(midi => ({layer: "pad", step: 0, dur: barSteps(track) * layer.every, inst: layer.inst, midi: midi + (layer.oct ?? 0) * OCTAVE, vel: humanize(layer.vel, random)}));
}

/** Near-pure function (advances `random`). Bass events: a pattern of chord-relative degrees, with "approach" leading into the next chord. */
function planBass(track, scale, degree, nextDegree, random) {
  const layer = track.bass, steps = barSteps(track), k = steps / BAR_STEPS_REFERENCE, pattern = BASS_PATTERNS[layer.pattern];
  if (!pattern) throw new Error(`unknown bass pattern "${layer.pattern}" (track ${track.name})`);
  return pattern.map(([step, off, dur]) => {
    const rel = off === "approach" ? (nextDegree === degree ? 4 : nextDegree - degree - 1) : off;
    return {layer: "bass", step: Math.floor(step * k), dur: Math.max(1, Math.round(dur * k)), inst: layer.inst, midi: scaleNote(track.root + layer.oct * OCTAVE, scale, degree + rel), vel: humanize(layer.vel, random)};
  });
}

/** Near-pure function (advances `random`). Melody events for the bar, thinned by density. */
function planMelody(track, scale, degree, bar, intensity, random) {
  const layer = track.mel, [motifA, motifB] = motifsFor(track), loop = track.prog.length;
  const pass = Math.floor(bar / loop), role = (bar % loop) % 4;
  const base = pass % 4 === 3 ? motifB : motifA;
  const keep = Math.min(1, (layer.density + DENSITY_BOOST * (intensity - 1)) * 1.6);
  return varyMotif(base, role, pass, scale.length)
    .filter((n, i) => (role === 0 && i === 0) || random() < keep)
    .map(n => ({layer: "mel", step: n.step, dur: n.dur, inst: layer.inst, midi: scaleNote(track.root + layer.oct * OCTAVE, scale, degree + n.off), vel: humanize(layer.vel, random)}));
}

/** Near-pure function (advances `random`). Arpeggio events: chord tones in a shape, one every `every` steps, thinned by density. */
function planArp(track, chord, bar, intensity, random) {
  const layer = track.arp, steps = barSteps(track), shape = ARP_SHAPES[layer.shape];
  if (!shape) throw new Error(`unknown arp shape "${layer.shape}" (track ${track.name})`);
  const tones = [...chord, chord[0] + OCTAVE], keep = Math.min(1, layer.density + DENSITY_BOOST * (intensity - 1)), out = [];
  const perBar = Math.floor(steps / layer.every);
  for (let i = 0; i < perBar; i++) {
    if (random() >= keep) continue;
    const index = shape[(bar * perBar + i) % shape.length] % tones.length;
    out.push({layer: "arp", step: i * layer.every, dur: layer.every, inst: layer.inst, midi: tones[index] + layer.oct * OCTAVE, vel: humanize(layer.vel, random)});
  }
  return out;
}

/** Pure function. Percussion events from the pattern strings of the active percussion layers. */
function planPerc(track, intensity) {
  const steps = barSteps(track), out = [];
  for (const p of track.perc ?? []) {
    if (!layerActive(p, intensity)) continue;
    for (let step = 0; step < steps; step++) {
      const ch = p.pat[step % p.pat.length], level = ch === "X" ? 1 : ch === "x" ? 0.75 : ch === "o" ? 0.4 : 0;
      if (level) out.push({layer: "perc", step, dur: 1, inst: p.inst, vel: p.vel * level});
    }
  }
  return out;
}

/**
 * Near-pure function (seeded random only). All events of one bar of a track at an intensity level.
 * @param {object} track a record from TRACKS
 * @param {number} bar bar number since the track started (the loop is `track.prog.length` bars)
 * @param {number} intensity 1 for normal music, 2 and 3 for boss phases
 * @returns {{layer: string, step: number, dur: number, inst: string, vel: number, midi?: number}[]}
 * @example planBar(TRACKS.meadow_day, 0, 1).filter(e => e.layer === "bass").length // 2
 */
export function planBar(track, bar, intensity = 1) {
  const scale = SCALES[track.mode];
  if (!scale) throw new Error(`unknown mode "${track.mode}" (track ${track.name})`);
  const random = makeRandom(hashSeed(track.name) ^ Math.imul(bar + 1, 2654435761));
  const loop = track.prog.length, degree = track.prog[bar % loop], nextDegree = track.prog[(bar + 1) % loop];
  const chord = chordNotes(track.root, scale, degree, track.chord);
  const events = [];
  if (layerActive(track.pad, intensity)) events.push(...planPad(track, bar, chord, random));
  if (layerActive(track.bass, intensity)) events.push(...planBass(track, scale, degree, nextDegree, random));
  if (layerActive(track.mel, intensity)) events.push(...planMelody(track, scale, degree, bar, intensity, random));
  if (layerActive(track.arp, intensity)) events.push(...planArp(track, chord, bar, intensity, random));
  events.push(...planPerc(track, intensity));
  return events;
}
