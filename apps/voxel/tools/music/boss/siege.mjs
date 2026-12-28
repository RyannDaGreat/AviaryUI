/**
 * "Siege": fast boss battle music in F# minor at 172 BPM, in the drum and bass style. A pad and a dim arpeggio with a rising riser open it;
 * the verse holds a half-time beat under a growling reese bass; a snare roll and a riser drop into the full break-beat with the lead tune
 * over choppy strings; a bridge strips to choir, strings and a heartbeat of toms; the second verse comes back with the arpeggio doubled;
 * the last drop adds a lead an octave up and the choir. The outro lands on the opening pad, so the loop flows into its head.
 *
 * Harmony (one chord per bar): F#m - D - E - C# (i - VI - VII - V, the C# major from harmonic minor), in every part but the bridge,
 * which goes Bm - D - E - C#.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, BEAT, STEP, pitch, chord, voiceLead, hits, melody, slotNotes, arpeggio, withSemis, humanize, crescendo, scaleVel,
  joinBars, snareRoll, pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

export const BPM = 172;
export const NAME = "Siege";

/** Section lengths in bars. */
const INTRO = 8, VERSE = 16, BUILD = 4, DROP = 16, BRIDGE = 8, VERSE_B = 16, DROP_B = 16, OUTRO = 8;
/** Lengths in seconds of the kit's riser and reverse crash: started so that they end on the next downbeat. */
const RISER_SECONDS = 4, REVERSE_CRASH_SECONDS = 2;
const TICKS_PER_SECOND = BEAT * BPM / 60;
/** Ticks a held chord runs into the next bar, and the length of a string chop. */
const PAD_OVERLAP = STEP, CHOP = 20;
const COLOR = {drums: PALETTE[0], kick: PALETTE[1], bass: PALETTE[6], arp: PALETTE[4], lead: PALETTE[8], strings: PALETTE[5], choir: PALETTE[7], fx: PALETTE[9], auto: PALETTE[2]};

const chords = list => list.map(([root, quality]) => chord(root, quality));
const MAIN_CHORDS = chords([["F#3", "min"], ["D3", "maj"], ["E3", "maj"], ["C#3", "maj"]]);
const MAIN_ROOTS = ["F#2", "D2", "E2", "C#2"].map(pitch);
const BRIDGE_CHORDS = chords([["B2", "min"], ["D3", "maj"], ["E3", "maj"], ["C#3", "maj"]]);
const BRIDGE_ROOTS = ["B1", "D2", "E2", "C#2"].map(pitch);
const PAD_CENTER = pitch("A4"), STRINGS_CENTER = pitch("C#5"), CHOIR_CENTER = pitch("A4"), ARP_CENTER = pitch("A4");

/** The lead tune over F#m - D - E - C#, two times four bars (the second answers the first higher); one text per bar in sixteenths. */
const LEAD_LINE = joinBars([
  "C#6:4 F#6:4 A6:6 G#6:2", "F#6:6 A6:2 F#6:4 D6:4", "G#6:4 B6:4 E7:8", "F6:4 G#6:4 C#7:4 B6:2 G#6:2",
  "A6:4 C#7:4 F#7:8", "D7:6 C#7:2 A6:8", "B6:4 G#6:4 E6:4 G#6:4", "C#7:6 B6:2 G#6:4 F6:4",
]);

const LEVEL = {kick: 0.9, snare: 0.65, hats: 0.35, drums: 0.55, bass: 0.6, sub: 0.45, arp: 0.5, stab: 0.5, lead: 0.6, strings: 0.45, pad: 0.45, choir: 0.5, fx: 0.55, reverb: 0.55, delay: 0.35, master: 0.8};
const DIP = 0.55;
const BASS_CLOSED = 500, BASS_OPEN = 1800;

/**
 * Pure function. Tick where a sample of `seconds` length must start to end exactly `bars` bars after a pattern's start.
 *
 * Examples:
 *     >>> endingAt(4, 4)  // 4 bars minus 4 s of ticks
 */
const endingAt = (bars, seconds) => Math.round(bars * BAR - seconds * TICKS_PER_SECOND);

/** Pure function. One sustained chord per bar, slightly overlapping the next. */
const holds = (sets, vel, bars = 1) => slotNotes(sets, bars * BAR, [{tick: 0, dur: bars * BAR + PAD_OVERLAP, vel}]);

export default function build() {
  // Mixer
  const reverb = insert("Hall", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 3.2, predelay: 0.02, damping: 6000, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Echo", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, pingpong: true, tone: 3500, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 30, lowGain: 2, lowFreq: 60, midGain: -3, midFreq: 350})], {volume: LEVEL.kick});
  const pump = (threshold = -30) => createEffect("compressor", {threshold, ratio: 6, attack: 0.003, release: 0.12, knee: 4, sidechain: kickBus.id});
  const drumBus = insert("Drums", COLOR.drums, [createEffect("eq", {lowCut: 35}), createEffect("compressor", {threshold: -18, ratio: 3, attack: 0.012, release: 0.15, knee: 6})], {volume: LEVEL.drums, sends: [[reverb, 0.18]]});
  const snareBus = insert("Snare", COLOR.drums, [createEffect("eq", {lowCut: 150, midGain: 1.5, midFreq: 250}), createEffect("compressor", {threshold: -16, ratio: 4, attack: 0.004, release: 0.1})], {volume: LEVEL.snare, sends: [[reverb, 0.22]]});
  const hatBus = insert("Hats", COLOR.drums, [createEffect("eq", {lowCut: 700, highGain: 1})], {volume: LEVEL.hats, pan: 0.15, sends: [[reverb, 0.05]]});
  const bassFilter = createEffect("filter", {filterType: "lowpass", cutoff: BASS_OPEN, resonance: 3, lfoSync: "1/4", lfoDepth: 0.35, mix: 1});
  const bassBus = insert("Reese bass", COLOR.bass, [createEffect("eq", {lowCut: 30}), bassFilter, createEffect("distortion", {mode: "hard", drive: 0.4, tone: 5000, mix: 0.5}), pump(-26)], {volume: LEVEL.bass});
  const subBus = insert("Sub", COLOR.bass, [createEffect("eq", {lowCut: 26, highCut: 160}), pump(-28)], {volume: LEVEL.sub});
  const arpBus = insert("Arpeggio", COLOR.arp, [createEffect("eq", {lowCut: 250, highCut: 9000}), pump(-32)], {volume: LEVEL.arp, pan: -0.2, sends: [[echo, 0.3], [reverb, 0.25]]});
  const stabBus = insert("Chops", COLOR.strings, [createEffect("eq", {lowCut: 200}), createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.004, release: 0.1})], {volume: LEVEL.stab, pan: 0.2, sends: [[reverb, 0.2]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 250}), createEffect("distortion", {mode: "soft", drive: 0.2, mix: 0.3}), createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.015, release: 0.2})], {volume: LEVEL.lead, sends: [[reverb, 0.3], [echo, 0.18]]});
  const stringsBus = insert("Strings", COLOR.strings, [createEffect("eq", {lowCut: 150}), createEffect("chorus", {rate: 0.3, depth: 5, mix: 0.25}), pump(-34)], {volume: LEVEL.strings, sends: [[reverb, 0.4]]});
  const padBus = insert("Pad", COLOR.choir, [createEffect("eq", {lowCut: 180}), pump(-36)], {volume: LEVEL.pad, sends: [[reverb, 0.5]]});
  const choirBus = insert("Choir", COLOR.choir, [createEffect("eq", {lowCut: 180}), pump(-36)], {volume: LEVEL.choir, sends: [[reverb, 0.5]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 40})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const master = masterTrack([createEffect("eq", {lowCut: 25}), createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.2, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0})], LEVEL.master);
  const mixer = [master, kickBus, drumBus, snareBus, hatBus, bassBus, subBus, arpBus, stabBus, leadBus, stringsBus, padBus, choirBus, fxBus, reverb, echo];

  // Instruments
  const synth = (name, params, bus) => createChannel(name, "synth", params, {color: bus.color, mixer: bus.id});
  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const surge = (name, preset, bus, params = {}) => createChannel(name, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const bass = synth("Reese", {wave1: "saw", wave2: "saw", osc2Detune: 18, unison: 3, spread: 10, cutoff: 900, resonance: 1.5, filterEnv: 1, keyTrack: 0.3, fD: 0.2, fS: 0.5, aA: 0.005, aD: 0.2, aS: 0.9, aR: 0.08, mono: true, gain: 0.4}, bassBus);
  const sub = synth("Sub", {wave1: "sine", wave2: "sine", oscMix: 0, cutoff: 300, resonance: 0, aA: 0.01, aD: 0.3, aS: 1, aR: 0.08, mono: true, gain: 0.55}, subBus);
  const arp = synth("Arpeggio", {wave1: "square", wave2: "saw", osc2Detune: 7, oscMix: 0.4, cutoff: 2200, resonance: 1, filterEnv: 2.5, keyTrack: 0.5, fD: 0.12, fS: 0.2, aA: 0.002, aD: 0.14, aS: 0.1, aR: 0.08, gain: 0.3}, arpBus);
  const chop = synth("String chops", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 3000, resonance: 0.8, filterEnv: 1.5, keyTrack: 0.5, fD: 0.1, fS: 0.4, aA: 0.004, aD: 0.1, aS: 0.3, aR: 0.06, gain: 0.28}, stabBus);
  const lead = synth("Lead", {wave1: "saw", wave2: "saw", osc2Detune: 9, unison: 5, spread: 20, cutoff: 3500, resonance: 1.2, filterEnv: 2, keyTrack: 0.6, fD: 0.3, fS: 0.7, aA: 0.01, aD: 0.2, aS: 0.85, aR: 0.2, lfoRate: 5.5, lfoPitch: 8, mono: true, glide: 0.02, gain: 0.35}, leadBus);
  const leadHigh = synth("Lead (octave)", {wave1: "saw", wave2: "square", osc2Detune: 7, unison: 3, spread: 14, cutoff: 5000, resonance: 1, filterEnv: 1.5, aA: 0.01, aS: 0.85, aR: 0.2, mono: true, octave: 1, gain: 0.22}, leadBus);
  const strings = synth("Strings", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, filterEnv: 0, keyTrack: 0.5, aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6, lfoRate: 5.5, lfoPitch: 4, gain: 0.28}, stringsBus);
  const pad = surge("Warm pad", "Pads/MKS-70 Warm Pad", padBus, {gain: 0.7});
  const choir = surge("Choir", "Pads/Retro Choir", choirBus, {gain: 0.8});
  const kick = drum("Kick", "kick-dnb", kickBus);
  const snare = drum("Snare", "snare-dnb", snareBus);
  const clap = drum("Clap", "clap", snareBus, {gain: 0.5});
  const hat = drum("Hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus, {gain: 0.7});
  const tom = drum("Tom", "tom-low", drumBus, {tune: -7});
  const impact = drum("Impact", "impact", fxBus);
  const crash = drum("Crash", "crash", fxBus);
  const riser = drum("Riser", "riser", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const channels = [kick, snare, clap, hat, openHat, shaker, tom, bass, sub, arp, chop, lead, leadHigh, strings, pad, choir, impact, crash, riser, reverseCrash];

  const loose = (notes, seed, vel = 0.05, timing = 2) => humanize(notes, {seed, vel, timing});
  const set = (name, chordSet, roots, seed) => {
    const bars = roots.length;
    return {
      strings: pattern(`Strings ${name}`, bars, COLOR.strings, [[strings, holds(voiceLead(chordSet, STRINGS_CENTER), 0.7)]]),
      pad: pattern(`Pad ${name}`, bars, COLOR.choir, [[pad, holds(voiceLead(chordSet, PAD_CENTER), 0.7)]]),
      choir: pattern(`Choir ${name}`, bars, COLOR.choir, [[choir, holds(voiceLead(chordSet, CHOIR_CENTER), 0.7)]]),
      arp: pattern(`Arpeggio ${name}`, bars, COLOR.arp, [[arp, loose(arpeggio(voiceLead(chordSet, ARP_CENTER), BAR, {order: "updown", gate: 0.6, vel: 0.6, octaves: 2}), seed, 0.06)]]),
      arpDim: pattern(`Arpeggio ${name} (dim)`, bars, COLOR.arp, [[arp, loose(scaleVel(arpeggio(voiceLead(chordSet, ARP_CENTER), BAR, {order: "updown", gate: 0.6, vel: 0.6, octaves: 2}), 0.6), seed + 1, 0.06)]]),
      chops: pattern(`Chops ${name}`, bars, COLOR.strings, [[chop, loose(slotNotes(voiceLead(chordSet, pitch("E4")), BAR, hits("x..x..x...x..x..", {dur: CHOP})), seed + 2, 0.05)]]),
      reese: pattern(`Reese ${name}`, bars, COLOR.bass, [[bass, loose(slotNotes(roots, BAR, withSemis(hits("x.....x.x.....x.", {dur: 5 * STEP}), [0, 0, 12, 0])), seed + 3, 0.04)]]),
      reeseHalf: pattern(`Reese ${name} (half-time)`, bars, COLOR.bass, [[bass, loose(slotNotes(roots, BAR, [{tick: 0, dur: 7 * STEP, vel: 0.9}, {tick: 8 * STEP, dur: 6 * STEP, vel: 0.85}, {tick: 14 * STEP, dur: STEP, vel: 0.6, semis: 12}]), seed + 4, 0.04)]]),
      sub: pattern(`Sub ${name}`, bars, COLOR.bass, [[sub, slotNotes(roots, BAR, [{tick: 0, dur: BAR - STEP, vel: 0.85}])]]),
    };
  };
  const M = set("main", MAIN_CHORDS, MAIN_ROOTS, 10), G = set("bridge", BRIDGE_CHORDS, BRIDGE_ROOTS, 20);

  const tune = melody(LEAD_LINE, {gate: 0.95, vel: 0.85});
  const leadMain = pattern("Lead tune", 8, COLOR.lead, [[lead, loose(tune, 40, 0.05)]]);
  const leadOctave = pattern("Lead tune (octave)", 8, COLOR.lead, [[leadHigh, loose(tune, 41, 0.05)]]);

  // Drums
  const kitLoose = (name, bars, parts) => pattern(name, bars, COLOR.drums, parts.map(([channel, steps, amount = 0.06]) => [channel, humanize(hits(steps), {seed: steps.length + bars, vel: amount, timing: 1})]));
  const heart = kitLoose("Heartbeat", 1, [[tom, "X.......x.......", 0.03]]);
  const verseBeat = kitLoose("Beat (verse)", 2, [[kick, "x.....x...x..... x.........x.....", 0.04], [snare, "........x....... ........x......g"], [clap, "........x....... ........x......."],
    [hat, "x.x.x.x.x.x.x.x. x.x.x.x.x.x.xgxg", 0.1], [shaker, "xxxxxxxxxxxxxxxx xxxxxxxxxxxxxxxx", 0.15]]);
  const dropBeat = kitLoose("Beat (drop)", 2, [[kick, "x.........x..... x.x.......x.x...", 0.04], [snare, "....x.......x... ....x.......x..x"], [clap, "....x.......x... ....x.......x..."],
    [hat, "xgxgxgxgxgxgxgxg xgxgxgxgxgxgxgxg", 0.1], [openHat, "......x.......x. ......x.......x."], [shaker, "xxxxxxxxxxxxxxxx xxxxxxxxxxxxxxxx", 0.15]]);
  const dropBeatB = kitLoose("Beat (last drop)", 2, [[kick, "x.x.......x..x.. x.........x.x...", 0.04], [snare, "....x.......x... ....x...g...x.xx"], [clap, "....x.......x... ....x.......x..."],
    [hat, "xxgxxxgxxxgxxxgx xxgxxxgxxxgxxxgx", 0.1], [openHat, "..x...x...x...x. ..x...x...x...x."], [shaker, "xxxxxxxxxxxxxxxx xxxxxxxxxxxxxxxx", 0.15], [tom, "........X....... ........X......."]]);
  const introBeat = kitLoose("Beat (intro)", 2, [[hat, "..x...x...x...x. ..x...x...x...x.", 0.1], [shaker, "x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.x.", 0.15]]);
  const hit = pattern("Hit", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("X")]]);
  const hitSoft = pattern("Impact", 1, COLOR.fx, [[impact, scaleVel(hits("X"), 0.7)]]);

  // A rise into a downbeat: snare roll, riser and reverse crash, the arpeggio and chops climbing
  const rise = (name, bars, roots, chordSet, seed) => ({
    arp: pattern(`${name}: arpeggio`, bars, COLOR.arp, [[arp, loose(crescendo(arpeggio(voiceLead(chordSet, ARP_CENTER), BAR, {order: "up", gate: 0.6, vel: 0.6, octaves: 2}), 0.5, 1.1), seed, 0.05)]]),
    snare: pattern(`${name}: snare roll`, bars, COLOR.drums, [[snare, snareRoll(bars)]]),
    fx: pattern(`${name}: riser`, bars, COLOR.fx, [[riser, hits("x", {offset: endingAt(bars, RISER_SECONDS)})], [reverseCrash, hits("x", {offset: endingAt(bars, REVERSE_CRASH_SECONDS)})]]),
  });
  const risingChords = chords([["B2", "min"], ["B2", "min"], ["C#3", "maj"], ["C#3", "maj"]]);
  const buildRise = rise("Build", BUILD, ["B2", "B2", "C#2", "C#2"].map(pitch), risingChords, 50);
  const buildStrings = pattern("Build: strings", BUILD, COLOR.strings, [[strings, holds(voiceLead(risingChords, STRINGS_CENTER), 0.8)]]);

  // Intro and outro: the pad on F#m, a dim arpeggio, a thin hat
  const introPad = pattern("Intro pad", INTRO, COLOR.choir, [[pad, [{tick: 0, dur: INTRO * BAR, vel: 0.6, pitch: pitch("F#4")}, {tick: 0, dur: INTRO * BAR, vel: 0.6, pitch: pitch("C#5")}, {tick: 0, dur: INTRO * BAR, vel: 0.6, pitch: pitch("A5")}]]]);
  const introSub = pattern("Intro sub", INTRO, COLOR.bass, [[sub, [{tick: 0, dur: INTRO * BAR, vel: 0.85, pitch: pitch("F#2")}]]]);
  const introArp = pattern("Intro arpeggio", 4, COLOR.arp, [[arp, loose(scaleVel(arpeggio(voiceLead(MAIN_CHORDS, ARP_CENTER), BAR, {order: "updown", gate: 0.6, vel: 0.6, octaves: 2}), 0.5), 70, 0.06)]]);

  // Automation: every curve ends where the next part expects the parameter
  const bassCutoff = param(bassBus, "cutoff", bassFilter), stringsVolume = param(stringsBus, "volume");
  const auto = {
    bassOpen: automation("Reese filter opens", COLOR.auto, bassCutoff, [[0, BASS_CLOSED], [VERSE * BAR, BASS_OPEN]]),
    bridgeStrings: automation("Strings swell", COLOR.auto, stringsVolume, [[0, LEVEL.strings * DIP], [BRIDGE * BAR, LEVEL.strings]]),
  };

  const rows = [["Drums", "drums"], ["Fills", "drums"], ["Reese", "bass"], ["Sub", "bass"], ["Arpeggio", "arp"], ["Chops", "strings"], ["Lead", "lead"], ["Lead octave", "lead"], ["Strings", "strings"],
    ["Pad", "choir"], ["Choir", "choir"], ["FX", "fx"], ["Reese filter", "auto"], ["Strings volume", "auto"]].map(([name, color]) => ({name, color: COLOR[color]}));
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: introPad, Sub: introSub, Arpeggio: [rest(4), introArp], Drums: [rest(4), introBeat], FX: [hitSoft]}},
    {name: "Verse", bars: VERSE, play: {Drums: verseBeat, Reese: M.reeseHalf, Sub: M.sub, Arpeggio: [rest(8), M.arpDim, M.arpDim], Pad: M.pad, Strings: [rest(8), M.strings, M.strings], "Reese filter": auto.bassOpen, FX: [hit]}},
    {name: "Build", bars: BUILD, play: {Arpeggio: buildRise.arp, Strings: buildStrings, Fills: buildRise.snare, FX: buildRise.fx}},
    {name: "Drop", bars: DROP, play: {Drums: dropBeat, Reese: M.reese, Sub: M.sub, Arpeggio: M.arp, Chops: M.chops, Lead: [leadMain, leadMain], "Lead octave": [rest(8), leadOctave], Strings: M.strings, FX: [hit, rest(7), hitSoft, rest(7)]}},
    {name: "Bridge", bars: BRIDGE, play: {Drums: [place(heart, BRIDGE)], Strings: G.strings, Choir: G.choir, Pad: G.pad, Sub: G.sub, Arpeggio: [rest(4), G.arpDim], "Strings volume": auto.bridgeStrings, FX: [hitSoft]}},
    {name: "Verse B", bars: VERSE_B, play: {Drums: verseBeat, Reese: M.reeseHalf, Sub: M.sub, Arpeggio: M.arp, Chops: [rest(8), M.chops, M.chops], Pad: M.pad, Strings: M.strings, Choir: [rest(8), M.choir, M.choir], "Reese filter": auto.bassOpen, FX: [hit]}},
    {name: "Build B", bars: BUILD, play: {Arpeggio: buildRise.arp, Strings: buildStrings, Fills: buildRise.snare, FX: buildRise.fx}},
    {name: "Drop B", bars: DROP_B, play: {Drums: dropBeatB, Reese: M.reese, Sub: M.sub, Arpeggio: M.arp, Chops: M.chops, Lead: [leadMain, leadMain], "Lead octave": [leadOctave, leadOctave], Strings: M.strings, Choir: M.choir, FX: [hit, rest(7), hit, rest(7)]}},
    {name: "Outro", bars: OUTRO, play: {Pad: introPad, Sub: introSub, Arpeggio: [introArp, rest(4)], Drums: [introBeat, rest(2)], FX: [rest(4), hitSoft]}},
  ];
  return buildProject({name: NAME, bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}

