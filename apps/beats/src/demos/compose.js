/**
 * Composition helpers for the demo songs: pitches, chords and voice leading, note lists from text, drum hits from step
 * strings, humanizing, automation curves written in real units, and an arrangement builder that turns named song
 * sections into playlist clips. Songs call these inside their `build()` and return plain project JSON.
 *
 * "Note specs" here are id-free `{tick, pitch, dur, vel}` objects (with optional voice fields such as `lyric` and `ph`, which
 * `pattern()` keeps); `pattern()` turns them into project notes.
 * Pitch names follow the app: MIDI 60 = "C5" (one octave above scientific pitch), so "A5" = 440 Hz and "A2" = 55 Hz.
 */
import {createPattern, createMixerTrack, createEffect, createNote, uid, wouldCycle, FORMAT, VERSION, MASTER} from "../model/project.js";
import {findSpec, toNormal, CHANNEL_SPECS} from "../model/specs.js";
import {STEP, barTicks} from "../model/time.js";

export {STEP};
/** Ticks in one 4/4 bar: every demo is in 4/4. */
export const BAR = barTicks({num: 4, den: 4});
/** Ticks in one quarter-note beat. */
export const BEAT = BAR / 4;
/** Sampler notes play the sample untransposed at the channel's default rootPitch. */
export const DRUM_PITCH = 60;

const NOTE_INDEX = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};

/**
 * Pure function. MIDI pitch of a note name in the app's naming (C5 = 60), with "#" or "b".
 *
 * Examples:
 *     >>> pitch("C5")   // 60
 *     >>> pitch("A2")   // 33 (55 Hz)
 *     >>> pitch("Bb4")  // 58
 */
export function pitch(name) {
  const match = /^([A-G])([#b]?)(-?\d+)$/.exec(name);
  if (!match) throw new Error(`Not a pitch name: ${name}`);
  return 12 * Number(match[3]) + NOTE_INDEX[match[1]] + (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0);
}

/** Chord qualities as semitones above the root. */
export const CHORDS = {
  maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], dom7: [0, 4, 7, 10], m7b5: [0, 3, 6, 10], maj6: [0, 4, 7, 9], min6: [0, 3, 7, 9],
  maj9: [0, 4, 7, 11, 14], min9: [0, 3, 7, 10, 14], dom9: [0, 4, 7, 10, 14], min11: [0, 3, 7, 10, 14, 17], dom13: [0, 4, 10, 14, 21],
  "7sus4": [0, 5, 7, 10],
};

/**
 * Pure function. Pitches of a chord in root position.
 *
 * Args:
 *     root (string | number): pitch name or MIDI pitch
 *     quality (string): a CHORDS key
 *
 * Examples:
 *     >>> chord("A4", "min7")  // [57, 60, 64, 67]  (A C E G)
 *     >>> chord(48, "maj")     // [48, 52, 55]
 */
export function chord(root, quality) {
  const intervals = CHORDS[quality];
  if (!intervals) throw new Error(`Unknown chord quality: ${quality}`);
  const base = typeof root === "string" ? pitch(root) : root;
  return intervals.map(interval => base + interval);
}

/**
 * Pure function. Close voicing: every chord tone moved by octaves to the one nearest `center` (within a tritone), sorted,
 * duplicates dropped. Chords voiced around one center move by small steps, which is basic voice leading.
 *
 * Examples:
 *     >>> closeVoicing([57, 60, 64, 67], 62)  // [57, 60, 64, 67]
 *     >>> closeVoicing([50, 53, 57, 60], 62)  // [57, 60, 62, 65]  (Dm7 in second inversion)
 */
export function closeVoicing(pitches, center) {
  const placed = pitches.map(each => each + 12 * Math.round((center - each) / 12));
  return [...new Set(placed)].sort((a, b) => a - b);
}

/**
 * Pure function. Total voice movement from one voicing to the next: each new tone's distance to its nearest old tone.
 *
 * Examples:
 *     >>> movement([60, 64, 67], [60, 65, 69])  // 3
 */
export function movement(from, to) {
  return to.reduce((sum, tone) => sum + Math.min(...from.map(old => Math.abs(old - tone))), 0);
}

/** How much drifting away from the home register costs, per semitone of mean pitch, against voice movement. */
const DRIFT_WEIGHT = 0.5;
/** Voicings considered around the home register: one octave of centers covers every inversion. */
const VOICING_SEARCH = 6;

/**
 * Pure function. Voice a chord progression smoothly: the first chord closely around `center`, each next chord in the
 * inversion that moves the voices least (with a pull back to `center`, so the progression does not wander).
 *
 * Args:
 *     chords (number[][]): chord pitches (any octave)
 *     center (number): home register (MIDI pitch)
 *
 * Returns:
 *     number[][] voiced chords
 *
 * Examples:
 *     >>> voiceLead([chord("A4", "min"), chord("F4", "maj"), chord("C5", "maj"), chord("G4", "maj")], 62)
 *     >>> // [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]]  (common tones held)
 */
export function voiceLead(chords, center) {
  const mean = list => list.reduce((sum, each) => sum + each, 0) / list.length;
  const voiced = [];
  for (const pitches of chords) {
    if (!voiced.length) { voiced.push(closeVoicing(pitches, center)); continue; }
    const previous = voiced.at(-1);
    let best = null, bestCost = Infinity;
    for (let around = center - VOICING_SEARCH; around <= center + VOICING_SEARCH; around++) {
      const candidate = closeVoicing(pitches, around);
      const cost = movement(previous, candidate) + DRIFT_WEIGHT * Math.abs(mean(candidate) - center);
      if (cost < bestCost) { best = candidate; bestCost = cost; }
    }
    voiced.push(best);
  }
  return voiced;
}

/** Velocity per hit character in step strings: accent, normal, soft, ghost. */
export const HIT_VELOCITY = {X: 1, x: 0.8, o: 0.55, g: 0.3};

/**
 * Pure function. Note specs from a step string: one character per step ("X" accent, "x" normal, "o" soft, "g" ghost,
 * "." or "-" rest); spaces and "|" are ignored so bars can be grouped for reading.
 *
 * Args:
 *     text (string): e.g. "x...x...x...x..."
 *     options.pitch (number), options.stepTicks (number, default a sixteenth), options.dur (ticks), options.offset (ticks)
 *
 * Examples:
 *     >>> hits("x..o").map(n => [n.tick, n.vel])                // [[0, 0.8], [72, 0.55]]
 *     >>> hits("XX", {stepTicks: 12}).map(n => n.tick)          // [0, 12]  (32nds)
 */
export function hits(text, {pitch = DRUM_PITCH, stepTicks = STEP, dur = STEP, offset = 0} = {}) {
  const notes = [];
  [...text.replace(/[\s|]/g, "")].forEach((cell, index) => {
    if (cell === "." || cell === "-") return;
    const vel = HIT_VELOCITY[cell];
    if (vel === undefined) throw new Error(`Unknown hit "${cell}" in "${text}"`);
    notes.push({tick: offset + index * stepTicks, pitch, dur, vel});
  });
  return notes;
}

/** Velocity added by a ">" accent in melody text, and the factor of a "<" soft note. */
const ACCENT_BOOST = 0.18;
const SOFT_FACTOR = 0.65;

/**
 * Pure function. Note specs from melody text: tokens "NAME:steps" played one after another; "-:steps" is a rest,
 * "A4+C5+E5:steps" a chord, a trailing ">" accents and "<" softens. Steps may be fractional ("A5:1.5").
 *
 * Args:
 *     text (string)
 *     options.stepTicks (ticks per step, default a sixteenth), options.vel, options.gate (sounding fraction of each
 *     length; above 1 overlaps the next note, which makes mono synths glide), options.offset (start tick)
 *
 * Examples:
 *     >>> melody("A5:2 -:2 C6:4>").map(n => [n.tick, n.pitch, n.dur])  // [[0, 69, 43], [96, 72, 86]]
 *     >>> melody("C5+E5:4").length                                    // 2
 */
export function melody(text, {stepTicks = STEP, vel = 0.8, gate = 0.9, offset = 0} = {}) {
  const notes = [];
  let tick = offset;
  for (const token of text.trim().split(/\s+/)) {
    const match = /^([^:]+):(\d+(?:\.\d+)?)([><]?)$/.exec(token);
    if (!match) throw new Error(`Bad melody token "${token}" in "${text}"`);
    const length = Number(match[2]) * stepTicks;
    const noteVel = match[3] === ">" ? Math.min(1, vel + ACCENT_BOOST) : match[3] === "<" ? vel * SOFT_FACTOR : vel;
    if (match[1] !== "-") {
      for (const name of match[1].split("+")) notes.push({tick: Math.round(tick), pitch: pitch(name), dur: Math.round(length * gate), vel: noteVel});
    }
    tick += length;
  }
  return notes;
}

/**
 * Pure function. Play a rhythm once per slot on a list of pitch sets (chords, or single roots): each rhythm hit sounds
 * every pitch of the slot's set, moved by the hit's `semis` (octave jumps for basslines). A null set is a silent slot.
 *
 * Args:
 *     pitchSets ((number | number[] | null)[]): one per slot
 *     slotTicks (number): slot length (e.g. one bar)
 *     rhythm ({tick, dur, vel, semis?}[]): hits inside a slot, e.g. from hits()
 *
 * Examples:
 *     >>> slotNotes([[57, 60], 50], 384, [{tick: 0, dur: 48, vel: 0.8}]).map(n => [n.tick, n.pitch])
 *     >>> // [[0, 57], [0, 60], [384, 50]]
 */
export function slotNotes(pitchSets, slotTicks, rhythm) {
  return pitchSets.flatMap((set, index) => set === null ? [] : rhythm.flatMap(hit => [set].flat().map(each =>
    ({tick: index * slotTicks + hit.tick, pitch: each + (hit.semis ?? 0), dur: hit.dur, vel: hit.vel}))));
}

/**
 * Pure function. Give each hit of a rhythm a transposition, cycling through `semis` (e.g. [0, 12] for octave bass).
 *
 * Examples:
 *     >>> withSemis(hits("x.x."), [0, 12]).map(n => n.semis)  // [0, 12]
 */
export function withSemis(rhythm, semis) {
  return rhythm.map((hit, index) => ({...hit, semis: semis[index % semis.length]}));
}

/** Velocity factor of arpeggio notes off the beat, so the beat notes lead. */
const ARP_OFFBEAT = 0.8;

/**
 * Pure function. Arpeggiate pitch sets: one note per step through each slot, the set spread over `octaves` octaves and
 * walked "up", "down", "updown" or by an index list (indices into the sorted, spread tones).
 *
 * Args:
 *     pitchSets (number[][]): one chord per slot
 *     slotTicks (number)
 *     options.order, options.stepTicks, options.gate, options.vel, options.octaves
 *
 * Examples:
 *     >>> arpeggio([[60, 64, 67]], 96, {stepTicks: 24}).map(n => n.pitch)               // [60, 64, 67, 60]
 *     >>> arpeggio([[60, 64]], 96, {stepTicks: 24, octaves: 2}).map(n => n.pitch)       // [60, 64, 72, 76]
 *     >>> arpeggio([[60, 64, 67]], 96, {stepTicks: 24, order: "updown"}).map(n => n.pitch)  // [60, 64, 67, 64]
 */
export function arpeggio(pitchSets, slotTicks, {order = "up", stepTicks = STEP, gate = 0.8, vel = 0.7, octaves = 1} = {}) {
  return pitchSets.flatMap((set, index) => {
    const spread = Array.from({length: octaves}, (_, octave) => set.map(each => each + 12 * octave)).flat().sort((a, b) => a - b);
    const tones = Array.isArray(order) ? order.map(k => spread[k % spread.length])
      : order === "down" ? [...spread].reverse()
      : order === "updown" ? [...spread, ...spread.slice(1, -1).reverse()]
      : spread;
    return Array.from({length: Math.floor(slotTicks / stepTicks)}, (_, k) => ({
      tick: index * slotTicks + k * stepTicks, pitch: tones[k % tones.length], dur: Math.round(stepTicks * gate),
      vel: k % 4 === 0 ? vel : vel * ARP_OFFBEAT,
    }));
  });
}

/**
 * Near-pure function (returns a generator that advances its own state). Seeded pseudo-random numbers in [0, 1)
 * (mulberry32): the same seed always gives the same sequence, so demos build identically every time.
 *
 * Examples:
 *     >>> const random = randomSequence(7); random()  // 0.0782… (always the same for seed 7)
 */
export function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Quietest velocity humanizing may produce: below it a hit is inaudible and pointless. */
const MIN_VEL = 0.05;

/**
 * Pure function. Humanize note specs: random velocity offsets of up to ±`vel` and timing offsets up to ±`timing` ticks,
 * from a seed (deterministic). Ticks never go below 0; velocities stay in [MIN_VEL, 1].
 *
 * Examples:
 *     >>> humanize(hits("xxxx"), {seed: 3, vel: 0.1}).map(n => n.vel)  // e.g. [0.74, 0.86, 0.79, 0.71]
 */
export function humanize(notes, {seed = 1, vel = 0.08, timing = 0} = {}) {
  const random = randomSequence(seed);
  return notes.map(note => ({
    ...note,
    vel: Math.min(1, Math.max(MIN_VEL, note.vel + (random() * 2 - 1) * vel)),
    tick: Math.max(0, note.tick + Math.round((random() * 2 - 1) * timing)),
  }));
}

/**
 * Pure function. Velocities ramped linearly from `from` to `to` (as factors) across the notes' time span: crescendos
 * for snare rolls, fades for echoes.
 *
 * Examples:
 *     >>> crescendo(hits("xxx"), 0.5, 1).map(n => n.vel)  // [0.4, 0.6, 0.8]
 */
export function crescendo(notes, from, to) {
  const first = Math.min(...notes.map(n => n.tick)), last = Math.max(...notes.map(n => n.tick));
  const span = Math.max(1, last - first);
  return notes.map(note => ({...note, vel: note.vel * (from + (to - from) * (note.tick - first) / span)}));
}

/**
 * Pure function. Strum chords: notes that start together are spread upward by `ticksPerNote` each (lowest first), as a
 * hand rolls a chord on keys or strings.
 *
 * Examples:
 *     >>> strum([{tick: 0, pitch: 64}, {tick: 0, pitch: 60}, {tick: 96, pitch: 62}], 3).map(n => [n.tick, n.pitch])
 *     >>> // [[3, 64], [0, 60], [96, 62]]
 */
export function strum(notes, ticksPerNote) {
  return notes.map(note => ({...note, tick: note.tick + ticksPerNote * notes.filter(other => other.tick === note.tick && other.pitch < note.pitch).length}));
}

/**
 * Pure function. Note specs moved later by `ticks`.
 *
 * Examples:
 *     >>> shift(hits("x"), 384)[0].tick  // 384
 */
export function shift(notes, ticks) {
  return notes.map(note => ({...note, tick: note.tick + ticks}));
}

/**
 * Pure function. Note specs transposed by `semis`.
 *
 * Examples:
 *     >>> transpose(melody("C5:4"), 12)[0].pitch  // 72
 */
export function transpose(notes, semis) {
  return notes.map(note => ({...note, pitch: note.pitch + semis}));
}

/**
 * Pure function. Note specs repeated `times` times, every `period` ticks.
 *
 * Examples:
 *     >>> repeat(hits("x"), 3, 96).map(n => n.tick)  // [0, 96, 192]
 */
export function repeat(notes, times, period) {
  return Array.from({length: times}, (_, index) => shift(notes, index * period)).flat();
}

/**
 * Pure function. Note specs with velocities scaled by `factor`.
 *
 * Examples:
 *     >>> scaleVel(hits("x"), 0.5)[0].vel  // 0.4
 */
export function scaleVel(notes, factor) {
  return notes.map(note => ({...note, vel: Math.min(1, note.vel * factor)}));
}

/**
 * Pure function. Only the notes starting in [from, to).
 *
 * Examples:
 *     >>> window_(hits("xxxx"), 24, 72).map(n => n.tick)  // [24, 48]
 */
export function window_(notes, from, to) {
  return notes.filter(note => note.tick >= from && note.tick < to);
}

/**
 * Pure function (apart from ids). A pattern `bars` long holding note specs per channel. Throws on notes outside the
 * pattern, since they would never play.
 *
 * Args:
 *     name (string), bars (number), color (string: a PALETTE colour)
 *     parts ([channel, noteSpecs][]): the same channel may appear more than once (lists are merged)
 *     bar (number): ticks in one bar (default 4/4; use barTicks() of the song's time signature for others)
 *
 * Examples:
 *     >>> pattern("Beat", 1, PALETTE[0], [[kick, hits("x...x...x...x...")]]).notes[kick.id].length  // 4
 */
export function pattern(name, bars, color, parts, bar = BAR) {
  const result = createPattern(name, bars * bar, {color});
  for (const [channel, notes] of parts) {
    if (!channel?.id) throw new Error(`Pattern "${name}": a part has no channel`);
    for (const note of notes) {
      if (note.tick < 0 || note.tick >= result.length) throw new Error(`Pattern "${name}": note at tick ${note.tick} is outside its ${bars} bar(s)`);
      if (!(note.vel > 0 && note.vel <= 1)) throw new Error(`Pattern "${name}": velocity ${note.vel} is outside (0, 1]`);
      if (!(note.dur > 0)) throw new Error(`Pattern "${name}": note at tick ${note.tick} has no length`);
    }
    const created = notes.map(({tick, pitch, dur, vel, ...fields}) => ({...createNote(Math.round(tick), pitch, Math.round(dur), Math.round(vel * 1000) / 1000), ...fields}));
    result.notes[channel.id] = [...(result.notes[channel.id] ?? []), ...created].sort((a, b) => a.tick - b.tick);
  }
  return result;
}

/**
 * Pure function. An automatable parameter: its target (as automation stores it) and its spec (for unit conversion).
 *
 * Args:
 *     owner: a channel, or a mixer track; effect: an effect on that mixer track (or undefined); param (string)
 *
 * Examples:
 *     >>> param(bass, "cutoff").target         // {scope: "channel", id: bass.id, param: "cutoff"}
 *     >>> param(padTrack, "volume").spec.max   // 1.25
 *     >>> param(padTrack, "cutoff", filter).target.scope  // "effect"
 */
export function param(owner, key, effect) {
  if (effect) {
    if (!owner.effects?.includes(effect)) throw new Error(`Effect ${effect.type} is not on mixer track ${owner.name}`);
    return {target: {scope: "effect", id: owner.id, effect: effect.id, param: key}, spec: findSpec("effect", effect.type, key)};
  }
  if (owner.instrument) {
    const isChannelParam = CHANNEL_SPECS.some(spec => spec.key === key);
    return {target: {scope: "channel", id: owner.id, param: key}, spec: isChannelParam ? findSpec("channel", null, key) : findSpec("instrument", owner.instrument.type, key)};
  }
  return {target: {scope: "mixer", id: owner.id, param: key}, spec: findSpec("mixer", null, key)};
}

/**
 * Pure function (apart from the id). An automation curve written in the param's own units (Hz, %, dB…): each point is
 * converted to 0..1 knob travel. Between points the curve is linear in knob travel, so a two-point cutoff sweep rises
 * evenly per octave. Throws on values outside the param's range.
 *
 * Args:
 *     name (string), color (string), ref ({target, spec} from param()), points ([tick, value][]: ticks from clip start)
 *
 * Examples:
 *     >>> automation("Cutoff", PALETTE[5], param(bass, "cutoff"), [[0, 200], [1536, 20000]]).points
 *     >>> // [{tick: 0, value: 0.333}, {tick: 1536, value: 1}]
 */
export function automation(name, color, ref, points) {
  for (const [, value] of points) {
    if (!(value >= ref.spec.min && value <= ref.spec.max)) throw new Error(`Automation "${name}": ${value} is outside ${ref.spec.min}..${ref.spec.max}`);
  }
  return {id: uid(), name, color, target: ref.target,
    points: points.map(([tick, value]) => ({tick: Math.round(tick), value: Math.round(toNormal(ref.spec, value) * 10000) / 10000}))};
}

/**
 * Pure function (apart from the id). A mixer insert routed to the master.
 *
 * Args:
 *     name, color, effects (createEffect results), options: volume, pan, sends ([[track, amount]]), out
 *
 * Examples:
 *     >>> insert("Bass", PALETTE[6], [createEffect("eq")], {sends: [[reverbBus, 0.2]]}).sends  // [{to: reverbBus.id, amount: 0.2}]
 */
export function insert(name, color, effects = [], {volume = 0.8, pan = 0, sends = [], out = true} = {}) {
  return createMixerTrack(name, {color, effects, volume, pan, out, sends: sends.map(([track, amount]) => ({to: track.id, amount}))});
}

/**
 * The last master insert of every demo: a gentle compressor whose make-up gain brings the quiet mix up to a normal song
 * level (the mixes are balanced with headroom, so without it they play 10 dB under a mastered track). The engine's own
 * safety limiter after the master still catches any stray peak. Measured on the offline renders (see the beats report).
 */
const LOUDNESS = {threshold: -28, ratio: 3, attack: 0.01, release: 0.2, knee: 10, makeup: 15};

/**
 * Pure function (apart from effect ids). The master track (mixer[0]): the song's own master effects, then the loudness
 * compressor. A song whose quiet sections should stay clearly quieter than its loud ones passes a gentler `loudness`
 * (compressor params merged over the default).
 *
 * Examples:
 *     >>> masterTrack([], 0.8, {threshold: -22, ratio: 2, makeup: 10}).effects.at(-1).params.ratio  // 2
 *     >>> masterTrack([], 0.8).id  // "master"
 *     >>> masterTrack([], 0.8).effects.at(-1).type  // "compressor"
 */
export function masterTrack(effects, volume = 0.8, loudness = {}) {
  return createMixerTrack("Master", {id: MASTER, out: false, color: "#8a96a8", effects: [...effects, createEffect("compressor", {...LOUDNESS, ...loudness})], volume});
}

/**
 * Pure function. Melody texts for consecutive bars joined into one melody() text; throws if a bar is not exactly
 * `stepsPerBar` sixteenths long, which would push every later note off its chord. The number after each ":" counts
 * (a trailing "~", ">" or "<" is ignored).
 *
 * Examples:
 *     >>> joinBars(["C6:16", "G5:8 -:8"])  // "C6:16 G5:8 -:8"
 *     >>> joinBars(["C6:12"], 12)           // "C6:12" (one 3/4 bar)
 *     >>> joinBars(["C6:12"])               // throws: bar 1 is 12 steps, not 16
 */
export function joinBars(bars, stepsPerBar = BAR / STEP) {
  bars.forEach((text, index) => {
    const steps = text.trim().split(/\s+/).reduce((sum, token) => sum + Number(token.split(":")[1].replace(/[~><]/g, "")), 0);
    if (steps !== stepsPerBar) throw new Error(`Bar ${index + 1} "${text}" is ${steps} steps, not ${stepsPerBar}`);
  });
  return bars.join(" ");
}

/**
 * Pure function. A snare roll that speeds up and gets louder: quarters, eighths, sixteenths, then thirty-seconds, one
 * bar each (so `bars` 4 is a full build). Fewer bars keep the last ones.
 *
 * Examples:
 *     >>> snareRoll(4).length  // 4 + 8 + 16 + 32 = 60 hits
 *     >>> snareRoll(1).length  // 32 (the last bar only)
 */
export function snareRoll(bars = 4) {
  const stepTicksPerBar = [BEAT, BEAT / 2, BEAT / 4, BEAT / 8];
  const rolls = stepTicksPerBar.slice(-bars).flatMap((stepTicks, index) =>
    hits("x".repeat(BAR / stepTicks), {stepTicks, dur: stepTicks, offset: index * BAR}));
  return crescendo(rolls, 0.25, 1);
}

/**
 * Pure function. A silent gap inside a playlist row's clip list.
 *
 * Examples:
 *     >>> rest(2)  // {rest: 2}
 */
export function rest(bars) {
  return {rest: bars};
}

/**
 * Pure function. A pattern or automation placed for an explicit number of bars (patterns repeat to fill it).
 *
 * Examples:
 *     >>> place(beat, 7)  // {ref: beat, bars: 7}
 */
export function place(ref, bars) {
  return {ref, bars};
}

const isPattern = ref => Boolean(ref?.notes);
const isAutomation = ref => Boolean(ref?.target);

/**
 * Pure function (apart from clip ids). Turn song sections into playlist rows and clips.
 *
 * Each section has `name`, `bars` and `play: {rowName: item}`. An item is a pattern or automation (it fills the whole
 * section; a pattern repeats), or a list played in order of patterns (each for its own length), `place(ref, bars)` and
 * `rest(bars)`. A list may end early (the rest of the section is silent) but never run past the section end.
 *
 * Args:
 *     sections ({name, bars, play}[])
 *     rows ({name, color}[]): playlist rows, top to bottom
 *     bar (number): ticks in one bar (default 4/4)
 *
 * Returns:
 *     {tracks, clips, refs (patterns and automations in order of use), length (ticks), starts ({sectionName: tick})}
 *
 * Examples:
 *     >>> arrange([{name: "Intro", bars: 4, play: {Drums: beat}}], [{name: "Drums", color}]).clips[0].length  // 1536
 */
export function arrange(sections, rows, bar = BAR) {
  const rowIndex = new Map(rows.map((row, index) => [row.name, index]));
  const clips = [], refs = [], starts = {};
  let start = 0;
  for (const section of sections) {
    if (section.name in starts) throw new Error(`Two sections are named "${section.name}"`);
    starts[section.name] = start;
    const end = start + section.bars * bar;
    for (const [rowName, item] of Object.entries(section.play)) {
      const track = rowIndex.get(rowName);
      if (track === undefined) throw new Error(`Section "${section.name}": no playlist row "${rowName}"`);
      const entries = Array.isArray(item) ? item : [place(item, section.bars)];
      let at = start;
      for (const entry of entries) {
        const {ref, bars} = entry.rest !== undefined ? {ref: null, bars: entry.rest}
          : entry.bars !== undefined && entry.ref !== undefined ? entry
          : isPattern(entry) ? {ref: entry, bars: entry.length / bar}
          : null;
        if (bars === undefined || (ref && !isPattern(ref) && !isAutomation(ref))) {
          throw new Error(`Section "${section.name}", row "${rowName}": each list entry must be a pattern, place(ref, bars) or rest(bars)`);
        }
        const length = bars * bar;
        if (at + length > end) throw new Error(`Section "${section.name}", row "${rowName}": clips run past the section end`);
        if (ref) {
          clips.push(isPattern(ref) ? {id: uid(), track, start: at, length, type: "pattern", ref: ref.id, offset: 0}
            : {id: uid(), track, start: at, length, type: "automation", ref: ref.id});
          if (!refs.includes(ref)) refs.push(ref);
        }
        at += length;
      }
    }
    start = end;
  }
  return {tracks: rows.map(row => ({name: row.name, color: row.color, mute: false})), clips, refs, length: start, starts};
}

/**
 * Pure function. A complete project from a song's parts. Checks the routing: master first, every channel on an existing
 * mixer track, sends and sidechains pointing at existing tracks, no send loops.
 *
 * Args:
 *     song: {name, bpm, swing, timeSig (default 4/4), channels, mixer (master first), arrangement (arrange() result)}
 *
 * Returns:
 *     project JSON (see project.js)
 *
 * Examples:
 *     >>> buildProject({name: "Song", bpm: 124, channels, mixer, arrangement}).clips.length  // arrangement.clips.length
 */
export function buildProject({name, bpm, swing = 0, timeSig = {num: 4, den: 4}, channels, mixer, arrangement}) {
  if (mixer[0]?.id !== MASTER) throw new Error(`${name}: mixer[0] must be the master`);
  const ids = new Set(mixer.map(track => track.id));
  for (const channel of channels) {
    if (!ids.has(channel.mixer)) throw new Error(`${name}: channel ${channel.name} is routed to a missing mixer track`);
  }
  for (const track of mixer) {
    for (const send of track.sends) {
      if (!ids.has(send.to)) throw new Error(`${name}: mixer track ${track.name} sends to a missing track`);
      if (wouldCycle(mixer.map(each => each === track ? {...each, sends: []} : each), track.id, send.to)) throw new Error(`${name}: send loop from ${track.name}`);
    }
    for (const effect of track.effects) {
      if (effect.type === "compressor" && effect.params.sidechain && !ids.has(effect.params.sidechain)) throw new Error(`${name}: ${track.name} sidechain key is missing`);
    }
  }
  return {
    format: FORMAT, version: VERSION, name, bpm, timeSig, swing,
    channels,
    patterns: arrangement.refs.filter(isPattern),
    tracks: arrangement.tracks,
    clips: arrangement.clips,
    automations: arrangement.refs.filter(isAutomation),
    mixer,
    loop: {enabled: false, start: 0, end: arrangement.length},
    samples: {},
  };
}
