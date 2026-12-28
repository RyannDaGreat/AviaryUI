/**
 * Keeps (storage and useful decor), the numbers and rules, pure (no game state): the music discs and the tunes made from them, the armor stand's
 * slots, the sundial's reading, the piggy bank's coin stacks, how far a jukebox can be heard. The runtime (runtime.js) applies them in the game.
 */
import {makeRng, hashString} from "../../textures/core.js";

/** Slots in every storage block (the game's crate dialog shows this many; blocks.js `container`, interact.js, loot.js CRATE_SLOTS). */
export const KEEP_SLOTS = 27;
/** Armor stand: the slot order of the worn pieces (armor/catalog.js ARMOR_SLOTS), so a slot name is an index into the stand's slots. */
export const STAND_SLOTS = ["head", "chest", "legs", "feet"];
/** Jukebox: blocks a disc can be heard from, and the range inside which it plays at full volume. */
export const HEAR_RANGE = 14, FULL_VOLUME_RANGE = 3;
/** Seconds of silence between two plays of a disc (it repeats while you stay near, like a music box). */
export const DISC_GAP = 4;
/** Sundial: a reading is rounded to this many minutes (a shadow is not exact). */
const SUNDIAL_MINUTES = 30;
/** Time of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight): the sundial has a shadow from sunrise to sunset. */
const SUNSET = 0.5;
const DAY_MINUTES = 24 * 60, SUNRISE_MINUTE = 6 * 60;

/** Scales by mode (semitones above the tonic), the same modes the music themes use. */
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
};
/** MIDI note of the tonic's octave: the lead sits about an octave and a half above, the bass about an octave below. */
const TONIC_BASE = 60, BASS_OFFSET = -24, PAD_OFFSET = -12;
/** Lowest and highest lead note in scale degrees from the tonic (a ninth either side keeps it singable). */
const LEAD_LOW = -2, LEAD_HIGH = 11;
/** Beats in a bar, and bars in a phrase (the chord progression has one chord per bar). */
const BEATS = 4, PHRASE_BARS = 4;
/** Phrases of a tune in order: A, A with a new last bar, B, A with a long last note. */
const FORM = ["A", "A2", "B", "A3"];
/** Ways to cut a bar of four beats into notes (lengths in beats, each row sums to 4). */
const RHYTHMS = [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 1, 2], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [1, 1, 0.5, 0.5, 1]];
/** Steps a melody takes between notes, in scale degrees (small steps are the most common). */
const STEPS = [-2, -1, -1, -1, 0, 1, 1, 1, 2];
/** Chance that a note on the first beat of a bar jumps to a chord tone, instead of stepping. */
const CHORD_TONE_CHANCE = 0.6;
/** Velocity of each part (0..1, the voices of music/voices.js). */
const VEL = {lead: 0.62, bass: 0.5, pad: 0.4};

/**
 * The discs: key, a plain line on what it sounds like, name, label colour, and how the tune is made. `chords` are the root degrees of the four chords (one per bar); `lead`, `bass`
 * and `pad` are voices of music/voices.js.
 */
export const DISCS = [
  {key: "brook", blurb: "A gentle flute tune", name: "Brook", label: "#4a8fd0", tonic: 0, mode: "major", bpm: 100, chords: [0, 5, 3, 4], lead: "flute", bass: "bass", pad: "pad"},
  {key: "lantern", blurb: "A soft music box tune", name: "Lantern", label: "#e8b83e", tonic: 7, mode: "lydian", bpm: 84, chords: [0, 3, 0, 4], lead: "musicbox", bass: "bass", pad: "pad"},
  {key: "dune", blurb: "A plucked desert tune", name: "Dune", label: "#d9823a", tonic: 2, mode: "dorian", bpm: 108, chords: [0, 0, 3, 4], lead: "pluck", bass: "bass", pad: "pad"},
  {key: "frost", blurb: "A glassy winter tune", name: "Frost", label: "#4cc0c0", tonic: 9, mode: "major", bpm: 76, chords: [0, 4, 5, 3], lead: "glass", bass: "bass", pad: "pad"},
  {key: "deep", blurb: "A slow bell tune from below", name: "Deep", label: "#8a5ac8", tonic: 4, mode: "phrygian", bpm: 66, chords: [0, 1, 0, 6], lead: "bell", bass: "bass", pad: "pad"},
  {key: "market", blurb: "A bright chip tune", name: "Market", label: "#d4503f", tonic: 5, mode: "mixolydian", bpm: 124, chords: [0, 3, 0, 4], lead: "chip", bass: "bass", pad: "pad"},
  {key: "moon", blurb: "A quiet night tune", name: "Moon", label: "#e88ab8", tonic: 3, mode: "minor", bpm: 72, chords: [0, 5, 2, 6], lead: "keys", bass: "bass", pad: "pad"},
  {key: "harbour", blurb: "A plucked sea tune", name: "Harbour", label: "#58a346", tonic: 10, mode: "mixolydian", bpm: 92, chords: [0, 4, 0, 3], lead: "pluck", bass: "bass", pad: "pad"},
];

/** Pure function. Item key of a disc. @example discItemKey("brook") // "disc_brook" */
export const discItemKey = key => `disc_${key}`;

/**
 * Pure function. The MIDI note of a scale degree (0 is the tonic, 7 the octave above it, negative degrees go below).
 *
 * @param {object} disc - a DISCS row
 * @param {number} degree
 * @param {number} [offset] - semitones added (the part's octave)
 * @returns {number}
 *
 * @example degreeMidi(DISCS[0], 0) // 60 (C)
 * @example degreeMidi(DISCS[0], 7) // 72
 * @example degreeMidi(DISCS[0], -1) // 59
 * @example degreeMidi(DISCS[0], 2, -24) // 40
 */
export function degreeMidi(disc, degree, offset = 0) {
  const scale = SCALES[disc.mode], octave = Math.floor(degree / 7), step = ((degree % 7) + 7) % 7;
  return TONIC_BASE + disc.tonic + offset + octave * 12 + scale[step];
}

/**
 * Near-pure function (advances the generator). One bar of melody: notes [{beat, degree, beats}] that start on a chord tone of the bar's chord
 * and walk by small steps after it.
 *
 * @param {() => number} rng - generator in [0, 1)
 * @param {number} root - root degree of the bar's chord
 * @param {number} from - degree of the note before this bar
 */
function melodyBar(rng, root, from) {
  const rhythm = RHYTHMS[Math.floor(rng() * RHYTHMS.length)], tones = [root, root + 2, root + 4, root + 7];
  const notes = [];
  let beat = 0, degree = from;
  rhythm.forEach((beats, i) => {
    if (i === 0 && rng() < CHORD_TONE_CHANCE) {
      const near = tones.filter(d => Math.abs(d - from) <= 3);
      degree = (near.length ? near : tones)[Math.floor(rng() * (near.length || tones.length))];
    } else degree += STEPS[Math.floor(rng() * STEPS.length)];
    degree = Math.min(LEAD_HIGH, Math.max(LEAD_LOW, degree));
    notes.push({beat, degree, beats});
    beat += beats;
  });
  return notes;
}

/**
 * Pure function. A whole tune from a disc, always the same: four phrases of four bars (a tune, the same tune with a new ending, a new tune, the
 * first again ending on a long tonic), lead over a bass that plays the chord root and fifth, and a pad that holds each chord for a bar.
 *
 * @param {object} disc - a DISCS row
 * @returns {{events: {t: number, voice: string, midi: number|number[], dur: number, vel: number}[], seconds: number, bars: number}}
 *   events sorted by time (seconds from the start); `seconds` is the length of the tune
 *
 * @example tuneFor(DISCS[0]).bars // 16
 * @example Math.round(tuneFor(DISCS[0]).seconds) // 38
 * @example tuneFor(DISCS[0]).events[0].voice // "pad"
 * @example JSON.stringify(tuneFor(DISCS[1])) === JSON.stringify(tuneFor(DISCS[1])) // true
 */
export function tuneFor(disc) {
  const rng = makeRng(hashString(`disc:${disc.key}`)), beat = 60 / disc.bpm, events = [];
  const phrases = {};
  let from = 0, bar = 0;
  const add = (t, voice, midi, dur, vel) => events.push({t, voice, midi, dur, vel});
  for (const name of FORM) {
    const base = name === "A2" || name === "A3" ? phrases.A : null;
    const notes = [];
    for (let i = 0; i < PHRASE_BARS; i++) {
      const last = i === PHRASE_BARS - 1;
      notes.push(base && !(last && name === "A2") ? base[i] : melodyBar(rng, disc.chords[i], from));
      if (name === "A3" && last) notes[i] = [{beat: 0, degree: 0, beats: BEATS}]; // the tonic, held to the end
      from = notes[i].at(-1).degree;
    }
    if (name === "A") phrases.A = notes;
    notes.forEach((barNotes, i) => {
      const t0 = (bar + i) * BEATS * beat, root = disc.chords[i];
      add(t0, "pad", [root, root + 2, root + 4].map(d => degreeMidi(disc, d, PAD_OFFSET)), BEATS * beat, VEL.pad);
      add(t0, "bass", degreeMidi(disc, root, BASS_OFFSET), 2 * beat, VEL.bass);
      add(t0 + 2 * beat, "bass", degreeMidi(disc, root + 4, BASS_OFFSET), 2 * beat, VEL.bass);
      for (const n of barNotes) add(t0 + n.beat * beat, disc.lead, degreeMidi(disc, n.degree), n.beats * beat, VEL.lead);
    });
    bar += PHRASE_BARS;
  }
  events.sort((a, b) => a.t - b.t);
  return {events, seconds: bar * BEATS * beat, bars: bar};
}

/**
 * Pure function. Volume of a jukebox heard from a distance: full inside FULL_VOLUME_RANGE, falling to nothing at HEAR_RANGE.
 *
 * @param {number} distance - blocks from the listener to the jukebox
 * @returns {number} 0..1
 *
 * @example earshotGain(2) // 1
 * @example earshotGain(HEAR_RANGE) // 0
 * @example earshotGain(8.5) // 0.25
 */
export function earshotGain(distance) {
  if (distance <= FULL_VOLUME_RANGE) return 1;
  if (distance >= HEAR_RANGE) return 0;
  return ((HEAR_RANGE - distance) / (HEAR_RANGE - FULL_VOLUME_RANGE)) ** 2;
}

/**
 * Pure function. The jukebox among candidates that is nearest to the listener.
 *
 * @param {{x: number, y: number, z: number, disc: string}[]} found
 * @param {number[]} at - [x, y, z] of the listener
 * @returns {{x: number, y: number, z: number, disc: string, distance: number}|null}
 *
 * @example nearestJuke([{x: 0, y: 0, z: 9, disc: "a"}, {x: 0, y: 0, z: 3, disc: "b"}], [0, 0, 0]).disc // "b"
 * @example nearestJuke([], [0, 0, 0]) // null
 */
export function nearestJuke(found, at) {
  let best = null;
  for (const f of found) {
    const distance = Math.hypot(f.x + 0.5 - at[0], f.y + 0.5 - at[1], f.z + 0.5 - at[2]);
    if (distance <= HEAR_RANGE && (!best || distance < best.distance)) best = {...f, distance};
  }
  return best;
}

/**
 * Pure function. What a sundial says: the hour from the shadow in daylight (rounded to half an hour), nothing at night.
 *
 * @param {number} t - time of day, 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight)
 * @returns {string}
 *
 * @example sundialLine(0.25) // "The shadow says about 12:00"
 * @example sundialLine(0.1) // "The shadow says about 08:30"
 * @example sundialLine(0.75) // "No sun, no shadow"
 */
export function sundialLine(t) {
  if (t % 1 >= SUNSET) return "No sun, no shadow";
  const minutes = Math.round(((SUNRISE_MINUTE + (t % 1) * DAY_MINUTES) % DAY_MINUTES) / SUNDIAL_MINUTES) * SUNDIAL_MINUTES;
  const hh = String(Math.floor(minutes / 60) % 24).padStart(2, "0"), mm = String(minutes % 60).padStart(2, "0");
  return `The shadow says about ${hh}:${mm}`;
}

/**
 * Pure function. Whether an item stack is a piece of armor the stand can hold, and which slot index it goes in.
 *
 * @param {{kind: string, slot?: string}|null} def - item definition
 * @returns {number} index in STAND_SLOTS, or -1
 *
 * @example standSlotOf({kind: "armor", slot: "chest"}) // 1
 * @example standSlotOf({kind: "armor", slot: "feet"}) // 3
 * @example standSlotOf({kind: "tool"}) // -1
 */
export const standSlotOf = def => def?.kind === "armor" ? STAND_SLOTS.indexOf(def.slot) : -1;

/**
 * Pure function. Puts `n` of an item into a list of slots (topping up stacks of the same item first, then empty slots) without changing the list.
 *
 * @param {({id: number, n: number}|null)[]} slots
 * @param {number} id - item id
 * @param {number} n
 * @param {number} max - stack size of the item
 * @returns {{slots: ({id: number, n: number}|null)[], left: number}} the new slots, and how many did not fit
 *
 * @example addToSlots([null, {id: 5, n: 60}], 5, 10, 64) // {slots: [{id: 5, n: 6}, {id: 5, n: 64}], left: 0}
 * @example addToSlots([{id: 5, n: 64}], 5, 3, 64).left // 3
 */
export function addToSlots(slots, id, n, max) {
  const out = slots.map(s => s && {...s});
  let left = n;
  for (const s of out) if (s && s.id === id && s.n < max && left > 0) { const put = Math.min(max - s.n, left); s.n += put; left -= put; }
  for (let i = 0; i < out.length && left > 0; i++) if (!out[i]) { const put = Math.min(max, left); out[i] = {id, n: put}; left -= put; }
  return {slots: out, left};
}

/**
 * Pure function. Takes up to `n` of an item out of a list of slots (the last stacks first) without changing the list.
 *
 * @param {({id: number, n: number}|null)[]} slots
 * @param {number} id
 * @param {number} n
 * @returns {{slots: ({id: number, n: number}|null)[], taken: number}}
 *
 * @example takeFromSlots([{id: 5, n: 64}, {id: 5, n: 6}], 5, 10) // {slots: [{id: 5, n: 60}, null], taken: 10}
 */
export function takeFromSlots(slots, id, n) {
  const out = slots.map(s => s && {...s});
  let taken = 0;
  for (let i = out.length - 1; i >= 0 && taken < n; i--) {
    const s = out[i];
    if (!s || s.id !== id) continue;
    const take = Math.min(s.n, n - taken);
    s.n -= take; taken += take;
    if (s.n <= 0) out[i] = null;
  }
  return {slots: out, taken};
}

/**
 * Pure function. How many of an item a list of slots holds.
 *
 * @example countIn([{id: 5, n: 64}, null, {id: 5, n: 6}, {id: 7, n: 1}], 5) // 70
 */
export const countIn = (slots, id) => slots.reduce((sum, s) => sum + (s && s.id === id ? s.n : 0), 0);
