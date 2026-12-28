/**
 * "Deep Current": instrumental downtempo in G minor at 100 BPM, built to show WebSurge (Surge XT) presets and nothing else on the
 * melodic side. A Growth pad whose filter opens through the intro, a Flux Capacitor pad underneath, a Harmonic Sweep and a Spacematron
 * that drift in and out, a Sine Sequencer ostinato, Soft EP 1 chords, Delay Pops and Sinus Verby Pops plucks, a Sub 4 sub bass, a
 * Space Adventure drone, Fireworks glitter and Filter Buildup risers. One expressive lead (Violini Solo) carries the melody and a Dreamy
 * Flute answers it. The beat is the built-in kit played softly with swing, plus vinyl crackle. Filter cutoffs and one resonance of
 * three presets, a filter on the pad bus and the hall volume move by automation in the intro, the breakdown and the outro.
 *
 * Form (bars): intro 8, groove 8, groove with sequence 8, lead section 8, breakdown 8, drop 12, peak 8, outro 12.
 * Harmony (one chord per bar, four bars per loop):
 *   A (intro, grooves, drop, outro)  Gm9 – Ebmaj9 – Bbmaj7 – F6
 *   B (lead section, peak)           Cm9 – Gm9 – Ebmaj7 – D7sus4
 *   breakdown                        Ebmaj7 – Bbmaj7 – Cm9 – D7sus4
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, humanize, transpose, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 100;
/** Off-beat sixteenths land late by this fraction of the maximum shuffle: the relaxed downtempo feel. */
const SWING = 0.2;

/** Section lengths in bars. */
const INTRO = 8, GROOVE = 8, GROOVE_SEQ = 8, LEAD_SECTION = 8, BREAKDOWN = 8, DROP = 12, PEAK = 8, OUTRO = 12;
/** Bars in one chord loop, and in half a section. */
const LOOP = 4, HALF = 4;
/** Ticks a held pad note runs into the next bar: chords cross-fade. */
const PAD_OVERLAP = 2 * STEP;
/** How far humanized notes may drift off the grid (ticks). */
const DRIFT = 3;
/** The lowest bass note (MIDI 38, 73 Hz): every chord root is moved into the octave from here, and into the octave from SEQ_LOW for the sequencer. */
const BASS_LOW = pitch("D3"), SEQ_LOW = pitch("D4");

const COLOR = {drums: PALETTE[0], sub: PALETTE[6], pad: PALETTE[5], bed: PALETTE[7], drift: PALETTE[3], keys: PALETTE[4], pluck: PALETTE[2], seq: PALETTE[1], lead: PALETTE[8],
  wind: PALETTE[9], fx: PALETTE[9], auto: PALETTE[3]};

/** Chords as [root name, quality]. */
const PROG_A = [["G", "min9"], ["Eb", "maj9"], ["Bb", "maj7"], ["F", "maj6"]];
const PROG_B = [["C", "min9"], ["G", "min9"], ["Eb", "maj7"], ["D", "7sus4"]];
const PROG_BREAK = [["Eb", "maj7"], ["Bb", "maj7"], ["C", "min9"], ["D", "7sus4"]];
/** Registers (MIDI) the chords are voiced around. */
const CENTER = {growth: pitch("D5"), bed: pitch("G4"), drift: pitch("Bb5"), space: pitch("F5"), keys: pitch("Bb4"), pops: pitch("D6")};

/** The lead over the B chords (Cm9, Gm9, Ebmaj7, D7sus4), twice; the second pass climbs. One text per bar, sixteenth steps. */
const LEAD_B_BARS = [
  "-:2 G5:6 Bb5:4 D6:4", "C6:8 Bb5:4 G5:4", "G5:6 Bb5:2 D6:8", "C6:8 A5:4 -:4",
  "-:2 Eb6:6 D6:4 C6:4", "Bb5:8 D6:4 F6:4", "G6:6 F6:2 D6:8", "C6:6 A5:2 G5:8",
];
/** The lead over the A chords (Gm9, Ebmaj9, Bbmaj7, F6), twice, in the drop. */
const LEAD_A_BARS = [
  "-:4 D6:6 Bb5:2 D6:4", "G6:8 F6:4 Eb6:4", "D6:6 F6:2 Bb6:8", "A6:8 G6:4 F6:4",
  "-:4 D6:6 Bb5:2 G5:4", "Bb5:8 C6:4 D6:4", "D6:6 C6:2 Bb5:8", "A5:8 G5:8",
];
/** The flute answer over the B chords. */
const FLUTE_B_BARS = [
  "-:8 Eb6:4 D6:4", "Bb5:12 -:4", "-:4 Bb5:4 D6:4 G6:4", "F6:8 Eb6:4 D6:4",
  "-:8 G5:4 Bb5:4", "D6:12 -:4", "-:4 G5:4 Bb5:4 D6:4", "C6:8 A5:8",
];
/** The Sinus Verby Pops tunes: sparse notes over the A chords and over the B chords. */
const POPS_A = joinBars(["D6:2 -:6 Bb5:2 -:2 G5:4", "G5:2 -:6 Bb5:2 -:2 Eb6:4", "F6:2 -:6 D6:2 -:2 Bb5:4", "A5:2 -:6 C6:2 -:2 F6:4"]);
const POPS_B = joinBars(["G5:2 -:6 Eb6:2 -:2 D6:4", "D6:2 -:6 Bb5:2 -:2 G5:4", "Bb5:2 -:6 G6:2 -:2 D6:4", "C6:2 -:6 A5:2 -:2 G5:4"]);

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {kick: 0.6, snare: 0.55, hats: 0.3, perc: 0.45, sub: 0.55, growth: 0.33, bed: 0.38, drift: 0.32, keys: 0.75, pluck: 0.95, seq: 0.55, lead: 1.2, wind: 0.45, fx: 0.7,
  vinyl: 0.15, reverb: 0.6, delay: 0.4, master: 0.8};
/** The master loudness stage, gentler than the default so that the breakdown and the intro stay clearly under the groove. */
const GENTLE_LOUDNESS = {threshold: -24, ratio: 1.5, makeup: 7};
/** Knob positions (0..1) of the moving WebSurge cutoff and resonance, and the pad bus filter (Hz). */
const CUTOFF = {growthClosed: 0.3, growthOpen: 0.6, growthDark: 0.35, growthBright: 0.8, driftFaded: 0.25, driftOpen: 0.7, spaceClosed: 0.3, spaceOpen: 0.8, spaceRest: 0.45};
const RESONANCE = {low: 0.3, high: 0.65, rest: 0.45};
const PAD_FILTER = {closed: 500, open: 20000};
/** Fractions: how far a swell starts below its resting level; the hall's swell in the breakdown; where the master fade ends. */
const SWELL_START = 0.2, REVERB_SWELL = 1.6, FADE_END = 0.5;

/**
 * Pure function. MIDI pitch of a chord root, moved into the octave starting at `low`.
 *
 * Examples:
 *     >>> rootIn("G", BASS_LOW)  // 43
 *     >>> rootIn("Eb", BASS_LOW) // 39
 */
const rootIn = (name, low) => low + ((pitch(`${name}0`) - low) % 12 + 12) % 12;

/**
 * Pure function. An open voicing of a chord with no semitone between its voices: root, fifth, seventh and ninth in place, the third
 * an octave up (so a major seventh never sits next to the root, and a ninth never next to the third). The ninth of a minor chord is
 * dropped for the same reason. The whole voicing moves by octaves to sit nearest `center`.
 *
 * Args:
 *     name (string): root name, e.g. "G"
 *     quality (string): a chord quality of compose.js
 *     center (number): MIDI pitch of the register to sit around
 *
 * Returns:
 *     number[]: MIDI pitches, lowest first
 *
 * Examples:
 *     >>> openVoicing("G", "maj7", pitch("E5"))  // [55, 62, 66, 71]  (G D F# B)
 *     >>> openVoicing("D", "maj", pitch("E5"))   // [62, 69, 78]      (D A F#)
 */
const openVoicing = (name, quality, center) => {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < 12) : others;
  const tones = [base, ...upper, third + 12].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  const shift = 12 * Math.round((center - mean) / 12);
  return tones.map(tone => tone + shift);
};

/**
 * Pure function. The chords of a progression as open voicings around a center register.
 *
 * Examples:
 *     >>> voicings([["D", "maj"], ["A", "maj"]], pitch("E5"))  // [[62, 69, 78], [57, 64, 73]]
 */
const voicings = (prog, center) => prog.map(([name, quality]) => openVoicing(name, quality, center));

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 100
 */
export function build() {
  // Mixer
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 9000}), createEffect("reverb", {decay: 5, predelay: 0.04, damping: 5000, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.45, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.3]]});
  const kickBus = insert("Kick", COLOR.drums, [createEffect("eq", {lowCut: 35})], {volume: LEVEL.kick});
  const drumFeel = () => createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.2});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150}), drumFeel()], {volume: LEVEL.snare, sends: [[reverb, 0.3]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 500, highCut: 9000})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.1]]});
  const percBus = insert("Percussion", COLOR.drums, [createEffect("eq", {lowCut: 200})], {volume: LEVEL.perc, pan: -0.2, sends: [[reverb, 0.2], [delay, 0.15]]});
  const pump = (threshold = -34) => createEffect("compressor", {threshold, ratio: 3, attack: 0.005, release: 0.25, knee: 6, sidechain: kickBus.id});
  const subBus = insert("Sub", COLOR.sub, [createEffect("eq", {lowCut: 28, highCut: 300}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.03, release: 0.25})], {volume: LEVEL.sub});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: PAD_FILTER.open, resonance: 1.2});
  const growthBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 100}), padFilter, createEffect("chorus", {rate: 0.15, depth: 7, mix: 0.3}), pump()], {volume: LEVEL.growth, sends: [[reverb, 0.35]]});
  const bedBus = insert("Bed", COLOR.bed, [createEffect("eq", {lowCut: 80}), pump()], {volume: LEVEL.bed, pan: -0.15, sends: [[reverb, 0.25]]});
  const driftBus = insert("Drift", COLOR.drift, [createEffect("eq", {lowCut: 200}), pump()], {volume: LEVEL.drift, pan: 0.2, sends: [[reverb, 0.45], [delay, 0.15]]});
  const keysBus = insert("Keys", COLOR.keys, [createEffect("eq", {lowCut: 150}), createEffect("chorus", {rate: 0.4, depth: 6, mix: 0.35})], {volume: LEVEL.keys, pan: -0.1, sends: [[reverb, 0.35], [delay, 0.2]]});
  const pluckBus = insert("Plucks", COLOR.pluck, [createEffect("eq", {lowCut: 250}), pump(-36)], {volume: LEVEL.pluck, pan: 0.25, sends: [[delay, 0.3], [reverb, 0.35]]});
  const seqBus = insert("Sequence", COLOR.seq, [createEffect("eq", {lowCut: 120}), pump(-34)], {volume: LEVEL.seq, pan: -0.25, sends: [[delay, 0.3], [reverb, 0.3]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.2})], {volume: LEVEL.lead, sends: [[delay, 0.3], [reverb, 0.4]]});
  const windBus = insert("Flute", COLOR.wind, [createEffect("eq", {lowCut: 300})], {volume: LEVEL.wind, pan: 0.2, sends: [[delay, 0.25], [reverb, 0.45]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 100})], {volume: LEVEL.fx, sends: [[reverb, 0.4]]});
  const vinylBus = insert("Vinyl", COLOR.auto, [createEffect("eq", {lowCut: 400, highCut: 8000})], {volume: LEVEL.vinyl});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, snareBus, hatBus, percBus, subBus, growthBus, bedBus, driftBus, keysBus, pluckBus, seqBus, leadBus, windBus, fxBus, vinylBus, reverb, delay];

  // Instruments: WebSurge presets (channel name: "Role: Preset") and the built-in kit
  const surge = (role, preset, bus, params = {}) => createChannel(`${role}: ${preset.split("/").at(-1)}`, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const growth = surge("Pad", "Pads/Growth", growthBus);
  const bed = surge("Bed", "Pads/Flux Capacitor", bedBus);
  const sweepPad = surge("Drift", "Pads/Harmonic Sweep", driftBus);
  const space = surge("Glow", "Polysynths/Spacematron", driftBus);
  const keys = surge("Keys", "Keys/EP 1", keysBus);
  const delayPops = surge("Pluck", "Plucks/Delay Pops 5", pluckBus);
  const pops = surge("Bell", "Plucks/Sinus Verby Pops", pluckBus, {gain: 1});
  const sequence = surge("Sequence", "Sequences/Sine Sequencer 1", seqBus);
  const sub = surge("Sub", "Basses/Sub 4", subBus);
  const lead = surge("Lead", "Leads/Violini Solo", leadBus, {gain: 1});
  const flute = surge("Answer", "Winds/Dreamy Flute", windBus);
  const drone = surge("Drone", "FX/Space Adventure 2", fxBus);
  const glitter = surge("Glitter", "FX/Fireworks", fxBus, {gain: 0.55});
  const rise = surge("Riser", "Sequences/Filter Buildup", fxBus, {gain: 0.5});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-lofi", kickBus);
  const snare = drum("Snare", "snare-lofi", snareBus);
  const rim = drum("Rim", "rim", snareBus);
  const snap = drum("Snap", "snap", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus, {cutoff: 9000});
  const pedal = drum("Pedal hat", "hat-pedal", hatBus);
  const shaker = drum("Shaker", "shaker", percBus, {cutoff: 7000});
  const conga = drum("Conga", "conga", percBus);
  const wood = drum("Wood", "perc-wood", percBus);
  const crash = drum("Crash", "crash", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const vinyl = drum("Vinyl", "vinyl", vinylBus);
  const channels = [kick, snare, rim, snap, hat, pedal, shaker, conga, wood, crash, reverseCrash, vinyl, sub, growth, bed, sweepPad, space, keys, delayPops, pops, sequence, lead, flute, drone, glitter, rise];

  // Chord parts for one progression
  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const holdRhythm = vel => [{tick: 0, dur: BAR + PAD_OVERLAP, vel}];
  const set = (name, prog) => {
    const bars = prog.length;
    const part = (label, color, channel, notes) => pattern(`${label} ${name}`, bars, color, [[channel, notes]]);
    const chordSets = center => voicings(prog, center);
    return {
      growth: part("Pad", COLOR.pad, growth, loose(slotNotes(chordSets(CENTER.growth), BAR, holdRhythm(0.7)))),
      bed: part("Bed", COLOR.bed, bed, loose(slotNotes(chordSets(CENTER.bed), BAR, holdRhythm(0.65)))),
      drift: part("Drift", COLOR.drift, sweepPad, slotNotes(chordSets(CENTER.drift).map(tones => tones.slice(-2)), BAR, holdRhythm(0.6))),
      space: part("Glow", COLOR.drift, space, slotNotes(chordSets(CENTER.space).map(tones => tones.slice(0, 3)), BAR, holdRhythm(0.55))),
      keys: part("Keys", COLOR.keys, keys, loose(slotNotes(chordSets(CENTER.keys), BAR, hits("x.....x...x.....", {dur: 5 * STEP}).map(note => ({...note, vel: note.vel * 0.7}))))),
      keysFull: part("Keys (full)", COLOR.keys, keys, loose(slotNotes(chordSets(CENTER.keys), BAR, hits("x..x....x.x.....", {dur: 4 * STEP})))),
      delayPops: part("Pops", COLOR.pluck, delayPops, loose(arpeggio(chordSets(CENTER.pops), BAR, {stepTicks: 3 * STEP, order: [0, 1, 2, 3, 2], octaves: 2, vel: 0.65, gate: 0.6}))),
      sequence: part("Sequence", COLOR.seq, sequence, slotNotes(prog.map(([root]) => rootIn(root, SEQ_LOW)), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.7}])),
      sub: part("Sub", COLOR.sub, sub, loose(slotNotes(prog.map(([root]) => rootIn(root, BASS_LOW)), BAR,
        [{tick: 0, dur: 6 * STEP, vel: 0.85}, {tick: 6 * STEP, dur: 2 * STEP, vel: 0.6}, {tick: 8 * STEP, dur: 7 * STEP, vel: 0.75}]))),
      subLong: part("Sub (long)", COLOR.sub, sub, slotNotes(prog.map(([root]) => rootIn(root, BASS_LOW)), BAR, [{tick: 0, dur: BAR - STEP, vel: 0.8}])),
      glitter: part("Glitter", COLOR.fx, glitter, slotNotes(chordSets(CENTER.pops).map(tones => tones.slice(-1)), BAR, [{tick: 0, dur: BAR, vel: 0.6}])),
    };
  };
  const A = set("(A)", PROG_A), B = set("(B)", PROG_B), BREAK = set("(breakdown)", PROG_BREAK);

  // Melodies
  const tune = (name, channel, bars, text, vel, offset = 0) => pattern(name, bars, COLOR.lead, [[channel, loose(transpose(melody(joinBars(text), {gate: 1.02, vel}), offset))]]);
  const leadB = tune("Lead (B)", lead, LEAD_SECTION, LEAD_B_BARS, 0.75), leadA = tune("Lead (A)", lead, DROP - LOOP, LEAD_A_BARS, 0.75);
  const fluteB = tune("Flute answer (B)", flute, PEAK, FLUTE_B_BARS, 0.6);
  const popsA = pattern("Bells (A)", LOOP, COLOR.pluck, [[pops, loose(melody(POPS_A, {gate: 0.9, vel: 0.65}))]]);
  const popsB = pattern("Bells (B)", LOOP, COLOR.pluck, [[pops, loose(melody(POPS_B, {gate: 0.9, vel: 0.65}))]]);

  // Drums
  const loosen = (notes, amount = 0.08) => humanize(notes, {seed: ++seed, vel: amount, timing: 2});
  const kit = (name, parts) => pattern(name, 1, COLOR.drums, parts.map(([channel, steps, amount]) => [channel, loosen(hits(steps), amount)]));
  const beatGroove = kit("Beat (groove)", [[kick, "x.....x...x.....", 0.04], [rim, "....o.......o..."], [hat, "x.x.x.x.x.x.x.x."], [shaker, "..o...o...o...o."]]);
  const beatFull = kit("Beat (full)", [[kick, "x.....x..x.x....", 0.04], [snare, "....x.......x..."], [snap, "....o.......o..."], [hat, "x.xgx.xgx.xgx.xg"],
    [pedal, "g.g.g.g.g.g.g.g."], [shaker, "o.o.o.o.o.o.o.o."], [conga, "......g.....g.g."], [wood, "..g.....g......."]]);
  const beatPeak = kit("Beat (peak)", [[kick, "x.....x..x.x...x", 0.04], [snare, "....x.......x..g"], [snap, "....o.......o..."], [hat, "xoxoxoxoxoxoxoxo"],
    [shaker, "oooooooooooooooo"], [conga, "..g...g...g...g."], [wood, "g..g..g..g..g..g"]]);
  const beatOutro = kit("Beat (outro)", [[kick, "x.......x.......", 0.04], [shaker, "..o...o...o...o."]]);
  const roll = pattern("Snare roll", HALF, COLOR.drums, [[snare, snareRoll(HALF)]]);
  const crashHit = pattern("Crash", 1, COLOR.fx, [[crash, hits("x")]]);
  const backCrash = pattern("Reverse crash", 1, COLOR.fx, [[reverseCrash, hits("x")]]);
  const crackle = pattern("Vinyl", LOOP, COLOR.auto, [[vinyl, hits("x")]]);

  // Risers and drifting notes: one long note each
  const longNote = (name, channel, bars, pitchName, vel) => pattern(name, bars, COLOR.fx, [[channel, [{tick: 0, dur: bars * BAR - STEP, pitch: pitch(pitchName), vel}]]]);
  const riseBuild = longNote("Riser", rise, HALF, "G4", 0.75);
  const droneIntro = longNote("Drone (intro)", drone, INTRO, "G4", 0.6);
  const glitterBreak = longNote("Glitter (breakdown)", glitter, BREAKDOWN, "D6", 0.6);
  const driftOutro = longNote("Drift (outro)", sweepPad, OUTRO, "D6", 0.55);
  const bedOutro = longNote("Bed (outro)", bed, OUTRO, "G4", 0.6);
  const subOutro = longNote("Sub (outro)", sub, OUTRO, "G3", 0.8);

  // Automation: every clip ends on the value the next part expects, because a parameter keeps its last value
  const line = (name, ref, bars, from, to) => automation(name, COLOR.auto, ref, [[0, from], [bars * BAR, to]]);
  const growthCutoff = param(growth, "cutoff"), growthResonance = param(growth, "resonance"), driftCutoff = param(sweepPad, "cutoff"), spaceCutoff = param(space, "cutoff");
  const padCutoff = param(growthBus, "cutoff", padFilter), hall = param(reverb, "volume");
  const auto = {
    growthOpens: line("Pad filter opens", growthCutoff, INTRO, CUTOFF.growthClosed, CUTOFF.growthOpen),
    driftIn: line("Drift filter opens", driftCutoff, INTRO, CUTOFF.driftFaded, CUTOFF.driftOpen),
    growthDarkens: line("Pad filter closes", growthCutoff, HALF, CUTOFF.growthOpen, CUTOFF.growthDark),
    growthBrightens: line("Pad filter opens (build)", growthCutoff, HALF, CUTOFF.growthDark, CUTOFF.growthBright),
    growthResonates: line("Pad resonance rises", growthResonance, BREAKDOWN, RESONANCE.low, RESONANCE.high),
    growthSettles: line("Pad filter settles", growthCutoff, DROP, CUTOFF.growthBright, CUTOFF.growthOpen),
    growthRelaxes: line("Pad resonance relaxes", growthResonance, HALF, RESONANCE.high, RESONANCE.rest),
    spaceOpens: line("Glow filter opens", spaceCutoff, HALF, CUTOFF.spaceClosed, CUTOFF.spaceOpen),
    spaceRelaxes: line("Glow filter relaxes", spaceCutoff, HALF, CUTOFF.spaceOpen, CUTOFF.spaceRest),
    busCloses: line("Pad bus filter closes", padCutoff, HALF, PAD_FILTER.open, PAD_FILTER.closed),
    busOpens: line("Pad bus filter opens", padCutoff, HALF, PAD_FILTER.closed, PAD_FILTER.open),
    busOutro: line("Pad bus filter closes (outro)", padCutoff, OUTRO, PAD_FILTER.open, PAD_FILTER.closed),
    hallSwell: automation("Hall swells", COLOR.auto, hall, [[0, LEVEL.reverb], [BREAKDOWN * BAR / 2, LEVEL.reverb * REVERB_SWELL], [BREAKDOWN * BAR, LEVEL.reverb]]),
    riseVolume: line("Riser volume", param(rise, "volume"), HALF, SWELL_START, 0.8),
    masterFade: automation("Master fade", COLOR.auto, param(master, "volume"), [[0, LEVEL.master], [BAR * HALF, LEVEL.master], [OUTRO * BAR, LEVEL.master * FADE_END]]),
  };

  const rows = [["Drums", "drums"], ["Fills", "drums"], ["Vinyl", "auto"], ["Sub", "sub"], ["Pad", "pad"], ["Bed", "bed"], ["Drift", "drift"], ["Glow", "drift"], ["Keys", "keys"], ["Pluck", "pluck"],
    ["Bell", "pluck"], ["Sequence", "seq"], ["Lead", "lead"], ["Answer", "wind"], ["Drone", "fx"], ["Glitter", "fx"], ["Riser", "fx"],
    ["Pad cutoff", "auto"], ["Drift cutoff", "auto"], ["Pad resonance", "auto"], ["Glow cutoff", "auto"], ["Pad bus filter", "auto"], ["Hall volume", "auto"], ["Riser volume", "auto"], ["Master volume", "auto"]]
    .map(([name, color]) => ({name, color: COLOR[color]}));
  /** Plays a part (pattern or automation) in the second half of a section, after four silent bars. */
  const late = ref => [rest(HALF), place(ref, HALF)];
  /** Plays a part on every bar of a section that is `bars` long: the four-bar loops repeat. */
  const loops = (ref, bars) => [place(ref, bars)];
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: loops(A.growth, INTRO), "Pad cutoff": auto.growthOpens, Drift: loops(A.drift, INTRO), "Drift cutoff": auto.driftIn, Drone: [droneIntro], Vinyl: loops(crackle, INTRO),
      Sub: late(A.subLong), Bell: late(popsA), Fills: [rest(INTRO - 1), backCrash]}},
    {name: "Groove", bars: GROOVE, play: {Drums: beatGroove, Vinyl: loops(crackle, GROOVE), Sub: loops(A.sub, GROOVE), Pad: loops(A.growth, GROOVE), Keys: loops(A.keys, GROOVE), Pluck: loops(A.delayPops, GROOVE),
      Bell: loops(popsA, GROOVE), Fills: [rest(GROOVE - 1), backCrash]}},
    {name: "Groove with sequence", bars: GROOVE_SEQ, play: {Drums: beatFull, Vinyl: loops(crackle, GROOVE_SEQ), Sub: loops(A.sub, GROOVE_SEQ), Pad: loops(A.growth, GROOVE_SEQ), Bed: loops(A.bed, GROOVE_SEQ),
      Glow: late(A.space), "Glow cutoff": late(auto.spaceOpens), Keys: loops(A.keysFull, GROOVE_SEQ), Pluck: loops(A.delayPops, GROOVE_SEQ), Sequence: loops(A.sequence, GROOVE_SEQ),
      Bell: loops(popsA, GROOVE_SEQ), Fills: [rest(GROOVE_SEQ - 1), backCrash]}},
    {name: "Lead", bars: LEAD_SECTION, play: {Drums: beatFull, Vinyl: loops(crackle, LEAD_SECTION), Sub: loops(B.sub, LEAD_SECTION), Pad: loops(B.growth, LEAD_SECTION), Bed: loops(B.bed, LEAD_SECTION),
      Drift: loops(B.drift, LEAD_SECTION), Keys: loops(B.keysFull, LEAD_SECTION), Pluck: loops(B.delayPops, LEAD_SECTION), Sequence: loops(B.sequence, LEAD_SECTION), Bell: loops(popsB, LEAD_SECTION),
      Lead: [leadB], Fills: [crashHit]}},
    {name: "Breakdown", bars: BREAKDOWN, play: {Vinyl: loops(crackle, BREAKDOWN), Sub: late(BREAK.subLong), Pad: loops(BREAK.growth, BREAKDOWN), "Pad cutoff": [place(auto.growthDarkens, HALF), place(auto.growthBrightens, HALF)],
      "Pad resonance": auto.growthResonates, Bed: loops(BREAK.bed, BREAKDOWN), Drift: loops(BREAK.drift, BREAKDOWN), Glow: late(BREAK.space), "Glow cutoff": late(auto.spaceOpens),
      Keys: [BREAK.keys], Glitter: [glitterBreak], "Pad bus filter": [place(auto.busCloses, HALF), place(auto.busOpens, HALF)], "Hall volume": auto.hallSwell,
      Riser: late(riseBuild), "Riser volume": late(auto.riseVolume), Fills: [rest(HALF), roll]}},
    {name: "Drop", bars: DROP, play: {Drums: beatFull, Vinyl: loops(crackle, DROP), Sub: loops(A.sub, DROP), Pad: loops(A.growth, DROP), "Pad cutoff": auto.growthSettles, "Pad resonance": [place(auto.growthRelaxes, HALF)], "Glow cutoff": [place(auto.spaceRelaxes, HALF)], Bed: loops(A.bed, DROP),
      Glow: loops(A.space, DROP), Keys: loops(A.keysFull, DROP), Pluck: loops(A.delayPops, DROP), Sequence: loops(A.sequence, DROP), Bell: loops(popsA, DROP),
      Lead: [rest(LOOP), leadA], Fills: [crashHit]}},
    {name: "Peak", bars: PEAK, play: {Drums: beatPeak, Vinyl: loops(crackle, PEAK), Sub: loops(B.sub, PEAK), Pad: loops(B.growth, PEAK), Bed: loops(B.bed, PEAK), Drift: loops(B.drift, PEAK),
      Glow: loops(B.space, PEAK), Keys: loops(B.keysFull, PEAK), Pluck: loops(B.delayPops, PEAK), Sequence: loops(B.sequence, PEAK), Bell: loops(popsB, PEAK), Lead: [leadB], Answer: [fluteB],
      Glitter: loops(B.glitter, PEAK), Fills: [crashHit]}},
    {name: "Outro", bars: OUTRO, play: {Drums: [place(beatOutro, HALF)], Vinyl: loops(crackle, OUTRO), Sub: [subOutro], Pad: loops(A.growth, OUTRO), Bed: [bedOutro], Drift: [driftOutro], Keys: loops(A.keys, OUTRO),
      Bell: loops(popsA, OUTRO), "Pad bus filter": auto.busOutro, "Master volume": auto.masterFade}},
  ];
  return buildProject({name: "Deep Current", bpm: BPM, swing: SWING, channels, mixer, arrangement: arrange(sections, rows)});
}
