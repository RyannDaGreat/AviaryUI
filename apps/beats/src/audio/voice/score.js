/**
 * Score compiler of the singing voice: turns notes with phonemes into control frames for the synthesizer (synth.js).
 *
 * A phrase is a list of notes in one go. The first note starts a new sound (its consonants lead into it); each later
 * note with `connect` continues the voice (the pitch glides, the vowel moves, nothing is retriggered).
 *
 * Timing of one syllable, with the note starting at `start` and ending at `end`:
 *     [onset consonants] [sung vowel .......................] [coda consonants]
 * The onset sits before the beat by `lead` (1: the vowel lands exactly on the beat, 0: the consonants sit on it). The
 * coda ends at `end`. Consonants shrink when the note is too short for them.
 *
 * Output frames hold one row of FIELD_COUNT control values every CONTROL_SECONDS (see FIELD). Everything here is pure
 * and uses plain data, so it runs in node, on the page and in a worker.
 */
import {BANDWIDTHS, UPPER_FORMANTS, VOWELS, DIPHTHONGS, CONSONANTS, LOCI, splitSyllable, checkOneSyllable, isVowel} from "./phonemes.js";
import {RD_MIN, RD_MAX} from "./glottal.js";

/** Seconds between control frames: the formants and pitch are sampled this often and interpolated between. */
export const CONTROL_SECONDS = 0.0025;

/** Index of each control value in a frame. */
export const FIELD = {F0: 0, AV: 1, AH: 2, AF: 3, F1: 4, F2: 5, F3: 6, F4: 7, F5: 8, B1: 9, B2: 10, B3: 11, B4: 12, B5: 13, FC: 14, FBW: 15, NASAL: 16, NZ: 17, RD: 18};
export const FIELD_COUNT = 19;

/** The vowel gets at least this share of a note's length; consonants shrink to make room. */
const MIN_VOWEL_SHARE = 0.5;
/** Shortest sung vowel in seconds, whatever the note length. */
const MIN_VOWEL_SECONDS = 0.03;
/** Syllable sung for a note with no lyric: "la". */
const DEFAULT_SYLLABLE = ["L", "AA"];
/** Half-width (seconds) of the formant and level transition at each kind of joint; the window is twice this wide. */
const JOINT = {stopToVowel: 0.03, fricToVowel: 0.015, nasalToVowel: 0.03, glideToVowel: 0.035, aspToVowel: 0.01, burst: 0.003, inside: 0.004,
  vowelToStop: 0.012, vowelToFric: 0.015, vowelToNasal: 0.025, vowelToGlide: 0.03, vowelToVowel: 0.04, release: 0.03, toSilence: 0.01, attack: 0.012};
/** Voiced consonant closures hum at this level with F1 pulled down to VOICE_BAR_F1 (the "voice bar" of a B, D or G). */
const VOICE_BAR_LEVEL = 0.22, VOICE_BAR_F1 = 200;
/** A voiced fricative (Z, V) hums at this level. */
const VOICED_FRIC_LEVEL = 0.35;
/** Aspiration level after a voiceless stop and for HH. */
const STOP_ASPIRATION = 0.35, HH_ASPIRATION = 0.7;
/** Breath noise added inside voiced sounds per unit of the breath setting, relative to the voice level. */
const BREATH_NOISE = 0.22;
/** Rd of the glottal model at brightness 0 and 1 (breathy and pressed); 0.5 is the modal voice. How much louder notes pinch it: DYNAMIC_RD_SWING. */
const RD_SOFT = 1.9, RD_PRESSED = 0.6, DYNAMIC_RD_SWING = 0.9, LOUDNESS_PIVOT = 0.6, BREATH_RD = 0.8;
/** Loudness of a velocity: vel^LOUD_CURVE (0..1). */
const LOUD_CURVE = 1.3;
/** Vibrato fades in over this many seconds after its delay. */
const VIBRATO_RAMP = 0.25;
/** Vibrato rate wanders by this fraction at WANDER_HZ. */
const VIBRATO_WANDER = 0.06, WANDER_HZ = 0.37;
/** Slow pitch drift: sine components (Hz, cents). The phases come from the seed so a render is repeatable. */
const DRIFT = [[0.7, 3.0], [1.9, 2.0], [3.1, 1.0]];
/** Pitch scoop at the start of a vowel: semitones below the note at the start (times the voice's `scoop`), and how fast it closes. */
const SCOOP_SEMITONES = 0.7, SCOOP_SECONDS = 0.05;
/** The first formant is raised towards the pitch when the pitch is above it (formant tuning); never beyond this multiple of the vowel's own F1. */
const TUNING_FRACTION = 0.92, TUNING_MAX_RATIO = 2.2;
/** A diphthong's glide takes this share of the vowel, within these bounds in seconds (the first target holds before it). */
const DIPHTHONG_GLIDE_SHARE = 0.35, DIPHTHONG_GLIDE_MIN = 0.04, DIPHTHONG_GLIDE_MAX = 0.16;
/** Loudness changes between two joined notes over this many seconds. */
const LOUDNESS_GLIDE = 0.03;
/** Formant tuning only applies to sounds at least this loud (voiced). */
const TUNING_MIN_LEVEL = 0.02;
/** Seconds of silence kept before the first sound and after the last. */
const EDGE_SECONDS = 0.01, TAIL_SECONDS = 0.06;
/** Far past both ends: the silent head and tail segments reach here. */
const FOREVER = 1e6;

/**
 * Pure function. Smoothstep from 0 to 1 as x goes 0..1.
 *
 * @param {number} x
 * @returns {number}
 * @example smoothstep(0.5)  // 0.5
 * @example smoothstep(2)    // 1
 */
export const smoothstep = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Pure function. A small seeded random generator (mulberry32): the same seed gives the same sequence.
 *
 * @param {number} seed
 * @returns {() => number} each call returns a number in [0, 1)
 * @example seededRandom(1)() === seededRandom(1)()  // true
 */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Value of a piecewise-linear curve [{t, s}, ...] (sorted by t) at t, held flat beyond its ends; 0 for an empty curve.
 *
 * @param {{t: number, s: number}[]|undefined} points
 * @param {number} t
 * @returns {number}
 * @example curveAt([{t: 0, s: 0}, {t: 1, s: 2}], 0.25)  // 0.5
 * @example curveAt([], 0.5)                             // 0
 */
export function curveAt(points, t) {
  if (!points?.length) return 0;
  if (t <= points[0].t) return points[0].s;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    if (t <= b.t) return b.t === a.t ? b.s : a.s + (b.s - a.s) * (t - a.t) / (b.t - a.t);
  }
  return points.at(-1).s;
}

/**
 * Pure function. Control values of a sound, with the voice's constants filled in. `scale` is the formant scale of the voice.
 *
 * @param {object} o - av, ah, af, f ([F1, F2, F3] Hz before scaling), b ([B1..B5]), fc, fbw, nasal, nz
 * @param {number} scale
 * @returns {Float64Array} FIELD_COUNT values
 */
function sound(o, scale) {
  const v = new Float64Array(FIELD_COUNT);
  const f = o.f ?? [500, 1500, 2500], b = o.b ?? BANDWIDTHS;
  v[FIELD.AV] = o.av ?? 0; v[FIELD.AH] = o.ah ?? 0; v[FIELD.AF] = o.af ?? 0;
  for (let index = 0; index < 3; index++) v[FIELD.F1 + index] = f[index] * scale;
  v[FIELD.F4] = UPPER_FORMANTS[0] * scale; v[FIELD.F5] = UPPER_FORMANTS[1] * scale;
  for (let index = 0; index < 5; index++) v[FIELD.B1 + index] = b[index];
  v[FIELD.FC] = (o.fc ?? 5000) * Math.sqrt(scale); v[FIELD.FBW] = o.fbw ?? 3000;
  v[FIELD.NASAL] = o.nasal ?? 0; v[FIELD.NZ] = (o.nz ?? 1000) * scale;
  return v;
}

/**
 * Pure function. Formant triple halfway between two (used for the aspirated release of a stop).
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 * @example mix3([0, 100, 200], [100, 200, 300])  // [50, 150, 250]
 */
export const mix3 = (a, b) => a.map((value, index) => (value + b[index]) / 2);

/**
 * Pure function. Formants of a vowel symbol: [F1, F2, F3] for a monophthong, or the first target of a diphthong.
 *
 * @param {string} symbol
 * @returns {number[]}
 * @example vowelFormants("IY")  // [270, 2290, 3010]
 */
export const vowelFormants = symbol => (VOWELS[symbol]?.f ?? DIPHTHONGS[symbol]?.from);

/**
 * Pure function. Segments (sound pieces in time order) of one consonant next to a vowel. Each segment is {dur, h, v}:
 * its length in seconds (before shrinking), the half-width of the transition into the next piece, and its control values.
 * `enter` is the transition half-width from a vowel into the first segment (for a coda consonant).
 *
 * @param {string} symbol
 * @param {number[]} vowelF - [F1, F2, F3] of the vowel next to it (before scaling)
 * @param {number} scale - formant scale
 * @param {"onset"|"coda"} side
 * @returns {{segments: {dur: number, h: number, v: Float64Array}[], enter: number}}
 * @example consonantSegments("T", [730, 1090, 2440], 1, "onset").segments.length  // 3
 */
export function consonantSegments(symbol, vowelF, scale, side) {
  const c = CONSONANTS[symbol];
  if (!c) throw new Error(`Unknown phoneme: ${symbol}`);
  const toVowel = side === "onset";
  const locus = c.place ? LOCI[c.place] : vowelF;
  const velarLocus = c.place === "velar" ? [LOCI.velar[0], (vowelF[1] + 1700) / 2, (vowelF[1] + 1700) / 2 + 700] : locus;
  const place = c.place === "velar" ? velarLocus : locus;
  const out = [];
  const push = (dur, h, o) => out.push({dur, h, v: sound(o, scale)});
  const after = toVowel ? null : JOINT.toSilence;
  if (c.kind === "stop") {
    const closure = c.voiced ? {av: VOICE_BAR_LEVEL, f: [VOICE_BAR_F1, place[1], place[2]]} : {f: place};
    push(c.closure, JOINT.burst, closure);
    const burst = {af: c.burst.amp, fc: c.burst.fc, fbw: c.burst.bw, f: place, av: c.voiced ? 0.3 : 0};
    const aspirated = toVowel && !c.voiced && c.asp > 0;
    push(c.burst.dur, aspirated ? JOINT.burst : toVowel ? JOINT.stopToVowel : after, burst);
    if (aspirated) push(c.asp, JOINT.stopToVowel, {ah: STOP_ASPIRATION, f: mix3(place, vowelF)});
    return {segments: out, enter: JOINT.vowelToStop};
  }
  if (c.kind === "fric") {
    const o = {af: c.noise.amp, fc: c.noise.fc, fbw: c.noise.bw, av: c.voiced ? VOICED_FRIC_LEVEL : 0, f: c.voiced ? [300, vowelF[1], vowelF[2]] : vowelF};
    push(c.dur, toVowel ? JOINT.fricToVowel : after, o);
    return {segments: out, enter: JOINT.vowelToFric};
  }
  if (c.kind === "affr") {
    push(c.closure, JOINT.burst, c.voiced ? {av: VOICE_BAR_LEVEL, f: [VOICE_BAR_F1, place[1], place[2]]} : {f: place});
    push(c.dur, toVowel ? JOINT.fricToVowel : after, {af: c.noise.amp, fc: c.noise.fc, fbw: c.noise.bw, av: c.voiced ? VOICED_FRIC_LEVEL : 0, f: place});
    return {segments: out, enter: JOINT.vowelToStop};
  }
  if (c.kind === "nasal") {
    push(c.dur, toVowel ? JOINT.nasalToVowel : after, {av: c.amp, nasal: 1, nz: c.zero, f: c.f, b: [110, 160, 220, 250, 300]});
    return {segments: out, enter: JOINT.vowelToNasal};
  }
  if (c.kind === "glide") {
    push(c.dur, toVowel ? JOINT.glideToVowel : after, {av: c.amp, f: c.f});
    return {segments: out, enter: JOINT.vowelToGlide};
  }
  push(c.dur, toVowel ? JOINT.aspToVowel : after, {ah: HH_ASPIRATION, f: vowelF});
  return {segments: out, enter: JOINT.vowelToFric};
}

/**
 * Pure function. The sung sound of a note: its onset, nucleus (the vowel, or a held consonant) and coda, from its
 * phonemes. A hold note keeps the previous nucleus; a note with no phonemes sings "la".
 *
 * @param {{ph?: string[]|null, hold?: boolean}} note
 * @param {string|null} previousNucleus
 * @returns {{onset: string[], nucleus: string|null, coda: string[]}}
 * @example singable({ph: ["HH", "AH", "L"]})                       // {onset: ["HH"], nucleus: "AH", coda: ["L"]}
 * @example singable({hold: true}, "AA")                            // {onset: [], nucleus: "AA", coda: []}
 * @example singable({ph: []}, null)                                // {onset: ["L"], nucleus: "AA", coda: []}
 */
export function singable(note, previousNucleus = null) {
  if (note.hold) return {onset: [], nucleus: previousNucleus ?? "AA", coda: []};
  if (!note.ph?.length) return splitSyllable(DEFAULT_SYLLABLE);
  return splitSyllable(checkOneSyllable(note.ph));
}

/**
 * Pure function. Seconds the onset consonants of a note take before its vowel at the given consonant speed (unshrunk).
 *
 * @param {{ph?: string[]|null, hold?: boolean}} note
 * @param {number} speed - consonant speed multiplier (1: as in the table; 2: twice as fast)
 * @returns {number}
 * @example onsetSeconds({ph: ["T", "AA"]}, 1)  // 0.087
 * @example onsetSeconds({ph: ["AA"]}, 1)       // 0
 */
export function onsetSeconds(note, speed) {
  const {onset, nucleus} = singable(note);
  const f = vowelFormants(nucleus) ?? [500, 1500, 2500];
  let total = 0;
  for (const symbol of onset) for (const segment of consonantSegments(symbol, f, 1, "onset").segments) total += segment.dur;
  return total / speed;
}

/**
 * Pure function. Whether a note can continue the voice of the one before it: it starts with a vowel or holds one.
 *
 * @param {{ph?: string[]|null, hold?: boolean}} note
 * @returns {boolean}
 * @example startsWithVowel({ph: ["AA", "M"]})  // true
 * @example startsWithVowel({hold: true})       // true
 * @example startsWithVowel({ph: ["M", "AA"]})  // false
 */
export function startsWithVowel(note) {
  return Boolean(note.hold) || (note.ph?.length > 0 && isVowel(note.ph[0]));
}

/**
 * Pure function. Whether a note ends in a vowel (no coda consonants).
 *
 * @param {{ph?: string[]|null, hold?: boolean}} note
 * @returns {boolean}
 * @example endsWithVowel({ph: ["L", "OW"]})  // true
 * @example endsWithVowel({ph: ["L", "OW", "N"]})  // false
 */
export function endsWithVowel(note) {
  if (note.hold || !note.ph?.length) return true;
  return isVowel(note.ph.at(-1));
}

/**
 * Pure function. Breath and brightness of the voice at a loudness, as the glottal shape Rd.
 *
 * @param {number} brightness - 0 breathy .. 1 pressed
 * @param {number} breath - 0..1 extra breathiness
 * @param {number} loud - 0..1 loudness of the note
 * @param {number} dynamics - 0..1 how much loudness changes the timbre
 * @returns {number} Rd
 * @example glottalShape(0.5, 0, 0.6, 0)  // 1.25
 */
export function glottalShape(brightness, breath, loud, dynamics) {
  const base = RD_SOFT + (RD_PRESSED - RD_SOFT) * brightness;
  return base + breath * BREATH_RD - dynamics * (loud - LOUDNESS_PIVOT) * DYNAMIC_RD_SWING;
}

/**
 * Pure function. Segments of the consonants of one side of a syllable, in time order. Inside a cluster the joints are
 * short; the last joint of the side is the one given.
 *
 * @param {string[]} symbols
 * @param {number[]} vowelF
 * @param {number} scale
 * @param {"onset"|"coda"} side
 * @returns {{segments: object[], enter: number}} enter: half-width of the joint from the vowel into the first segment
 */
function consonantRun(symbols, vowelF, scale, side) {
  const parts = symbols.map(symbol => consonantSegments(symbol, vowelF, scale, side));
  parts.slice(0, -1).forEach(part => { part.segments.at(-1).h = JOINT.inside; });
  return {segments: parts.flatMap(part => part.segments), enter: parts.length ? parts[0].enter : JOINT.release};
}

/**
 * Pure function. Build the segment list of a phrase (see the file header). Each segment is {t0, t1, h, v}; the notes
 * get `vowelStart` (seconds) added, which the pitch track and the vibrato use.
 *
 * @param {object[]} notes - mutated: vowelStart
 * @param {object} params
 * @param {number} scale - formant scale
 * @returns {{segments: object[], vowelStart: number, tail: number}} tail: seconds where the last sound ends
 */
function buildSegments(notes, params, scale) {
  const segments = [];
  const add = (t0, t1, h, v) => segments.push({t0, t1, h, v});
  const speed = params.consSpeed;
  let nucleus = null, cursor = 0, tail = 0;
  notes.forEach((note, j) => {
    const next = notes[j + 1];
    const syl = singable(note, nucleus);
    nucleus = syl.nucleus ?? nucleus;
    const vowelF = vowelFormants(syl.nucleus) ?? [500, 1500, 2500];
    const end = Math.max(note.end, note.start + 2 * MIN_VOWEL_SECONDS);
    const isLast = !next || !next.connect;
    let coda = {segments: [], enter: JOINT.release}, codaSeconds = 0;
    if (!note.connect) {
      const onset = consonantRun(syl.onset, vowelF, scale, "onset");
      coda = isLast ? consonantRun(syl.coda, vowelF, scale, "coda") : coda;
      const onsetTotal = onset.segments.reduce((sum, item) => sum + item.dur, 0) / speed;
      const codaTotal = coda.segments.reduce((sum, item) => sum + item.dur, 0) / speed;
      const need = onsetTotal * (1 - params.lead) + codaTotal;
      const room = (end - note.start) * (1 - MIN_VOWEL_SHARE);
      const squeeze = need > room ? room / need : 1;
      const factor = squeeze / speed;
      let t = note.start - onsetTotal * squeeze * params.lead;
      for (const item of onset.segments) { add(t, t + item.dur * factor, item.h, item.v); t += item.dur * factor; }
      cursor = t;
      codaSeconds = codaTotal * squeeze;
      coda.segments = coda.segments.map(item => ({...item, dur: item.dur * factor}));
    }
    note.vowelStart = note.connect ? note.start : cursor;
    const vowelEnd = isLast ? end - codaSeconds : next.start;
    const length = Math.max(MIN_VOWEL_SECONDS, vowelEnd - cursor);
    const joint = isLast ? (coda.segments.length ? coda.enter : JOINT.release) : JOINT.vowelToVowel;
    const sym = syl.nucleus;
    if (sym) {
      const diphthong = DIPHTHONGS[sym];
      const level = (VOWELS[sym] ?? diphthong)?.gain ?? 1;
      const glides = diphthong && (isLast || (next.connect && !next.hold));
      if (glides) {
        const glide = Math.min(DIPHTHONG_GLIDE_MAX, Math.max(DIPHTHONG_GLIDE_MIN, length * DIPHTHONG_GLIDE_SHARE));
        add(cursor, cursor + length - glide, glide * 0.45, sound({av: level, f: diphthong.from}, scale));
        add(cursor + length - glide, cursor + length, joint, sound({av: level, f: diphthong.to}, scale));
      } else if (!VOWELS[sym] && !diphthong) {
        add(cursor, cursor + length, joint, consonantSegments(sym, vowelF, scale, "onset").segments.at(-1).v);
      } else {
        add(cursor, cursor + length, joint, sound({av: level, f: vowelFormants(sym)}, scale));
      }
      cursor += length;
    }
    if (isLast) {
      for (const item of coda.segments) { add(cursor, cursor + item.dur, item.h, item.v); cursor += item.dur; }
      tail = cursor;
    }
  });
  return {segments, vowelStart: notes[0].vowelStart, tail};
}

/**
 * Pure function. Limit every transition half-width so two windows never overlap inside a short segment.
 *
 * @param {object[]} segments - mutated: h
 */
function limitJoints(segments) {
  segments.forEach((segment, index) => {
    const own = segment.t1 - segment.t0, following = segments[index + 1] ? segments[index + 1].t1 - segments[index + 1].t0 : Infinity;
    segment.h = Math.min(segment.h, own / 2, following / 2);
  });
}

/**
 * Pure function. The same sound with every level at zero (the formants stay, so nothing swings at the edges).
 *
 * @param {Float64Array} v
 * @returns {Float64Array}
 */
function silenced(v) {
  const copy = Float64Array.from(v);
  for (const field of [FIELD.AV, FIELD.AH, FIELD.AF, FIELD.NASAL]) copy[field] = 0;
  return copy;
}

/**
 * Pure function. Control values of the segment list at a time: the segment's own values, blended with the neighbour
 * inside the transition window around each joint.
 *
 * @param {object[]} segments - with a silent head and tail
 * @param {number} index - the segment holding t
 * @param {number} t
 * @param {Float32Array} out - written at out[row + field] for the blended fields
 * @param {number} row
 */
function blendInto(segments, index, t, out, row) {
  const here = segments[index], before = segments[index - 1], after = segments[index + 1];
  let from = here.v, to = here.v, w = 0;
  if (before && t < here.t0 + before.h) { from = before.v; w = smoothstep(0.5 + (t - here.t0) / (2 * before.h)); }
  else if (after && t > here.t1 - here.h) { to = after.v; w = smoothstep(0.5 + (t - here.t1) / (2 * here.h)); }
  for (let field = FIELD.AV; field <= FIELD.NZ; field++) out[row + field] = from[field] + (to[field] - from[field]) * w;
}

/**
 * Pure function. Compile a phrase into control frames.
 *
 * @param {{notes: object[], params: object, sampleRate: number}} spec
 *   notes[j]: {start, end, pitch, vel, ph?, hold?, connect?, bend?, vib?, breath?, dyn?} in seconds from the first note's start;
 *             every note after the first must have connect: true
 *   params: formantShift (semitones), lead, consSpeed, vibDepth (cents), vibRate (Hz), vibDelay (s), port (s), breath, brightness,
 *           dynamics, scoop (0..1), tune (0..1), drift (0..1), seed
 * @returns {{frames: Float32Array, frameCount: number, hop: number, startTime: number}}
 *   hop: samples per frame at sampleRate; startTime: seconds (relative to the first note's start) of frame 0
 */
export function compileScore({notes, params, sampleRate}) {
  if (!notes.length) throw new Error("compileScore needs at least one note.");
  if (notes.some((note, index) => index > 0 && !note.connect)) throw new Error("Every note after the first in a phrase must connect to the one before it.");
  const hop = Math.round(CONTROL_SECONDS * sampleRate), dt = hop / sampleRate;
  const scale = 2 ** (params.formantShift / 12);
  const prepared = notes.map(note => ({...note}));
  const {segments, vowelStart, tail} = buildSegments(prepared, params, scale);
  const first = segments[0], last = segments.at(-1);
  segments.unshift({t0: -FOREVER, t1: first.t0, h: JOINT.attack, v: silenced(first.v)});
  segments.push({t0: last.t1, t1: FOREVER, h: 0, v: silenced(last.v)});
  limitJoints(segments);
  const startTime = first.t0 - EDGE_SECONDS;
  const frameCount = Math.ceil((tail + TAIL_SECONDS - startTime) / dt);
  const frames = new Float32Array(frameCount * FIELD_COUNT);
  const random = seededRandom(params.seed ?? 1);
  const driftPhases = DRIFT.map(() => random() * 2 * Math.PI), wanderPhase = random() * 2 * Math.PI;
  let vibratoPhase = random() * 2 * Math.PI;
  let seg = 0, note = 0;
  const loudness = prepared.map(each => Math.max(0, Math.min(1, each.vel)) ** LOUD_CURVE);
  for (let frame = 0; frame < frameCount; frame++) {
    const t = startTime + frame * dt, row = frame * FIELD_COUNT;
    while (seg < segments.length - 1 && t >= segments[seg].t1) seg++;
    while (note < prepared.length - 1 && t >= prepared[note + 1].start - params.port / 2) note++;
    const cur = prepared[note], previous = prepared[note - 1];
    blendInto(segments, seg, t, frames, row);
    const u = Math.min(1, Math.max(0, (t - cur.start) / Math.max(1e-3, cur.end - cur.start)));
    let pitch = cur.pitch, loud = loudness[note];
    if (previous) {
      pitch = previous.pitch + (cur.pitch - previous.pitch) * smoothstep((t - (cur.start - params.port / 2)) / params.port);
      loud = loudness[note - 1] + (loudness[note] - loudness[note - 1]) * smoothstep((t - (cur.start - LOUDNESS_GLIDE / 2)) / LOUDNESS_GLIDE);
    } else {
      pitch -= params.scoop * SCOOP_SEMITONES * Math.exp(-Math.max(0, t - cur.vowelStart) / SCOOP_SECONDS);
    }
    pitch += curveAt(cur.bend, u);
    const fade = smoothstep((t - (vowelStart + params.vibDelay)) / VIBRATO_RAMP);
    vibratoPhase += 2 * Math.PI * params.vibRate * (1 + VIBRATO_WANDER * Math.sin(2 * Math.PI * WANDER_HZ * t + wanderPhase)) * dt;
    pitch += params.vibDepth / 100 * (cur.vib ?? 1) * fade * Math.sin(vibratoPhase);
    DRIFT.forEach(([hz, cents], index) => { pitch += (params.drift ?? 1) * cents / 100 * Math.sin(2 * Math.PI * hz * t + driftPhases[index]); });
    loud *= 1 + (cur.dyn ?? 0) * (u - 0.5);
    const f0 = 440 * 2 ** ((pitch - 69) / 12), breath = params.breath + (cur.breath ?? 0);
    frames[row + FIELD.F0] = f0;
    frames[row + FIELD.AV] *= loud;
    frames[row + FIELD.AF] *= Math.sqrt(loud);
    frames[row + FIELD.AH] = (frames[row + FIELD.AH] + BREATH_NOISE * breath * frames[row + FIELD.AV]) * Math.sqrt(loud);
    if (frames[row + FIELD.AV] > TUNING_MIN_LEVEL && params.tune > 0) {
      const f1 = frames[row + FIELD.F1];
      frames[row + FIELD.F1] = Math.max(f1, Math.min(f1 * TUNING_MAX_RATIO, TUNING_FRACTION * f0 * params.tune));
    }
    frames[row + FIELD.RD] = Math.min(RD_MAX, Math.max(RD_MIN, glottalShape(params.brightness, breath, loud, params.dynamics)));
  }
  return {frames, frameCount, hop, startTime};
}

/** Notes closer than this many seconds (end to start) with a vowel on both sides are sung as one connected voice. */
export const JOIN_GAP_SECONDS = 0.03;
/** When a following syllable's consonants must fit before it, the note keeps at least this share of its length and never less than this many seconds. */
const TRIM_KEEP_SHARE = 0.5, TRIM_KEEP_SECONDS = 0.06;

/**
 * Pure function. Whether the next note continues the voice of the previous one (no new attack): a vowel ends the first
 * and a vowel starts the second, with no gap.
 *
 * @param {{ph?: string[], hold?: boolean}} previous
 * @param {{ph?: string[], hold?: boolean}} next
 * @param {number} gap - seconds from the end of the first to the start of the second
 * @returns {boolean}
 * @example joins({ph: ["L", "OW"]}, {hold: true}, 0)        // true
 * @example joins({ph: ["L", "OW"]}, {ph: ["M", "AA"]}, 0)   // false
 * @example joins({ph: ["L", "OW"]}, {hold: true}, 0.5)      // false
 */
export function joins(previous, next, gap) {
  return gap <= JOIN_GAP_SECONDS && startsWithVowel(next) && endsWithVowel(previous);
}

/**
 * Pure function. Split notes into phrases (connected runs) and give each note the timing compileScore wants.
 *
 * @param {{start: number, dur: number, pitch: number, vel: number, ph?: string[], hold?: boolean}[]} notes - sorted by start, seconds
 * @param {object} params - lead and consSpeed are used
 * @returns {{origin: number, notes: object[]}[]} origin: absolute start of the first note; notes start at 0 for the first and carry `end` and `connect`
 * @example planPhrases([{start: 1, dur: 0.5, pitch: 60, vel: 1, ph: ["AA"]}, {start: 1.5, dur: 0.5, pitch: 62, vel: 1, hold: true}], {lead: 1, consSpeed: 1})[0].notes.length  // 2
 */
export function planPhrases(notes, params) {
  const phrases = [];
  notes.forEach((note, index) => {
    const next = notes[index + 1], previous = notes[index - 1];
    let end = next ? Math.min(note.start + note.dur, next.start) : note.start + note.dur;
    const connect = Boolean(previous) && joins(previous, note, note.start - phrases.at(-1).lastEnd);
    if (next && !joins(note, next, next.start - end)) {
      const room = next.start - onsetSeconds(next, params.consSpeed) * params.lead;
      end = Math.max(Math.min(end, room), note.start + Math.max(TRIM_KEEP_SECONDS, (end - note.start) * TRIM_KEEP_SHARE));
    }
    if (!connect) phrases.push({origin: note.start, notes: [], lastEnd: end});
    const phrase = phrases.at(-1);
    phrase.notes.push({...note, start: note.start - phrase.origin, end: end - phrase.origin, connect});
    phrase.lastEnd = end;
  });
  return phrases.map(({origin, notes: list}) => ({origin, notes: list}));
}
