/**
 * The shared builder of the two Moon songs (quiet, wide, slow): a sub drone, a wide glass pad, a ghost pad, a faint shimmer of noise,
 * an electric piano that breathes one slow arpeggio, a bell that plays one sparse tune through a long ping-pong echo into a huge reverb,
 * and a music box and a high sine voice in the fullest section. No drums. It has six sections of eight bars: the drone and pad alone,
 * the bell comes in, the arpeggio and ghost pad come in, everything (the bell plays the higher tune), a thin section, and the drone again,
 * which is also how the song begins, so the loop flows into its head.
 *
 * A song file passes `{name, bpm, chords, roots, bellA, bellB}`: the four chords of the loop (as [root, quality]), their bass roots,
 * and two bell tunes of four bars each (melody texts, one text per bar of sixteenth steps).
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {
  BAR, STEP, pitch, chord, hits, melody, slotNotes, arpeggio, humanize, scaleVel, joinBars,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "../../../../beats/src/demos/compose.js";

/** Section lengths in bars: six sections of eight. */
const SECTION = 8;
/** Ticks a pad note runs into the next bar so chords cross over, and how far (ticks) humanized notes may drift off the grid. */
const PAD_OVERLAP = 2 * STEP, DRIFT = 4;
const COLOR = {drone: PALETTE[6], pad: PALETTE[5], ghost: PALETTE[7], dust: PALETTE[9], keys: PALETTE[4], bell: PALETTE[8], box: PALETTE[3], voice: PALETTE[2], fx: PALETTE[9], auto: PALETTE[1]};
const LEVEL = {drone: 0.6, pad: 0.45, ghost: 0.5, dust: 0.25, keys: 0.5, bell: 0.7, box: 0.5, voice: 0.4, reverb: 0.8, delay: 0.55, master: 0.8};
const DIP = 0.5;
const GENTLE_LOUDNESS = {threshold: -28, ratio: 1.5, makeup: 8};

/**
 * Pure function. An open voicing of a chord with no semitone between its voices: root, fifth, seventh and ninth in place, the third an
 * octave up; the whole voicing moves by octaves to sit nearest `center`.
 *
 * Examples:
 *     >>> openVoicing("G", "maj7", pitch("E5"))  // [55, 62, 66, 71]  (G D F# B)
 */
const openVoicing = (name, quality, center) => {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < 12) : others;
  const tones = [base, ...upper, third + 12].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  return tones.map(tone => tone + 12 * Math.round((center - mean) / 12));
};

/** Command (ids). The Moon song project for a config (see the file header). */
export function moonSong({name, bpm, chords, roots, bellA, bellB}) {
  const reverb = insert("Huge hall", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 8000}), createEffect("reverb", {decay: 12, predelay: 0.08, damping: 3800, mix: 1})], {volume: LEVEL.reverb});
  const echo = insert("Long echo", COLOR.fx, [createEffect("delay", {time: "1/4d", feedback: 0.6, pingpong: true, tone: 3000, mix: 1}), createEffect("eq", {lowCut: 400})], {volume: LEVEL.delay, sends: [[reverb, 0.4]]});
  const droneBus = insert("Drone", COLOR.drone, [createEffect("eq", {lowCut: 24, highCut: 400})], {volume: LEVEL.drone, sends: [[reverb, 0.15]]});
  const padFilter = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 0.8, lfoSync: "2/1", lfoDepth: 0.35});
  const padBus = insert("Glass pad", COLOR.pad, [createEffect("eq", {lowCut: 180}), padFilter, createEffect("chorus", {rate: 0.12, depth: 10, mix: 0.5})], {volume: LEVEL.pad, sends: [[reverb, 0.55]]});
  const ghostBus = insert("Ghost pad", COLOR.ghost, [createEffect("eq", {lowCut: 250}), createEffect("chorus", {rate: 0.1, depth: 9, mix: 0.4})], {volume: LEVEL.ghost, pan: -0.2, sends: [[reverb, 0.6]]});
  const dustFilter = createEffect("filter", {filterType: "bandpass", cutoff: 5500, resonance: 1.5, lfoSync: "2/1", lfoDepth: 0.5});
  const dustBus = insert("Dust", COLOR.dust, [createEffect("eq", {lowCut: 2000, highCut: 12000}), dustFilter], {volume: LEVEL.dust, pan: 0.2, sends: [[reverb, 0.5]]});
  const keysBus = insert("Electric piano", COLOR.keys, [createEffect("eq", {lowCut: 200, highCut: 6500}), createEffect("chorus", {rate: 0.3, depth: 6, mix: 0.35})], {volume: LEVEL.keys, pan: -0.15, sends: [[echo, 0.3], [reverb, 0.55]]});
  const bellBus = insert("Bell", COLOR.bell, [createEffect("eq", {lowCut: 400, highCut: 9000})], {volume: LEVEL.bell, pan: 0.15, sends: [[echo, 0.6], [reverb, 0.7]]});
  const boxBus = insert("Music box", COLOR.box, [createEffect("eq", {lowCut: 500})], {volume: LEVEL.box, pan: -0.25, sends: [[echo, 0.5], [reverb, 0.6]]});
  const voiceBus = insert("High voice", COLOR.voice, [createEffect("eq", {lowCut: 400, highCut: 7000})], {volume: LEVEL.voice, sends: [[echo, 0.4], [reverb, 0.8]]});
  const master = masterTrack([createEffect("eq", {lowCut: 22}), createEffect("compressor", {threshold: -12, ratio: 2, attack: 0.03, release: 0.4, knee: 6})], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, droneBus, padBus, ghostBus, dustBus, keysBus, bellBus, boxBus, voiceBus, reverb, echo];

  const synth = (channelName, params, bus) => createChannel(channelName, "synth", params, {color: bus.color, mixer: bus.id});
  const fm = (channelName, params, bus) => createChannel(channelName, "fm", params, {color: bus.color, mixer: bus.id});
  const surge = (channelName, preset, bus, params = {}) => createChannel(channelName, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}, {color: bus.color, mixer: bus.id});
  const drone = synth("Drone", {wave1: "sine", wave2: "triangle", oscMix: 0.2, sub: 0.4, cutoff: 500, resonance: 0.5, filterEnv: 0, keyTrack: 0, aA: 3, aD: 1, aS: 1, aR: 4, lfoRate: 0.1, lfoPitch: 3, mono: true, gain: 0.5}, droneBus);
  const pad = synth("Glass pad", {wave1: "triangle", wave2: "sine", osc2Semi: 12, osc2Detune: 9, oscMix: 0.5, unison: 3, spread: 24, cutoff: 5000, resonance: 0.6, filterEnv: 0, keyTrack: 0.5, aA: 3, aD: 1, aS: 0.9, aR: 4, lfoRate: 0.2, lfoPitch: 6, gain: 0.25}, padBus);
  const ghost = surge("Ghost pad", "Pads/Ghost Pad", ghostBus);
  const dust = synth("Dust", {wave1: "triangle", wave2: "sine", oscMix: 0, noise: 1, filterType: "bandpass", cutoff: 5500, resonance: 1.5, keyTrack: 0, aA: 3, aD: 1, aS: 1, aR: 4, lfoRate: 0.2, lfoCutoff: 0.5, gain: 0.6}, dustBus);
  const keys = fm("Electric piano", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, feedback: 0, mA: 0.001, mD: 0.25, mS: 0.1, mR: 0.2, aA: 0.002, aD: 1.4, aS: 0.15, aR: 0.35, gain: 0.45}, keysBus);
  const bell = fm("Glass bell", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1, aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}, bellBus);
  const box = surge("Music box", "Plucks/Magic Music Box", boxBus);
  const voice = synth("High sine", {wave1: "sine", wave2: "sine", osc2Detune: 6, oscMix: 0.4, cutoff: 6000, resonance: 0.5, aA: 1.5, aD: 1, aS: 0.9, aR: 3, lfoRate: 4.8, lfoPitch: 14, mono: true, glide: 0.08, gain: 0.35}, voiceBus);
  const channels = [drone, pad, ghost, dust, keys, bell, box, voice];

  let seed = 0;
  const loose = (notes, vel = 0.05) => humanize(notes, {seed: ++seed, vel, timing: DRIFT});
  const bars = chords.length, rootPitches = roots.map(pitch);
  const voiced = center => chords.map(([root, quality]) => openVoicing(root, quality, center));
  const holds = (channelSets, vel) => slotNotes(channelSets, BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]);
  const loop = (label, color, channel, notes) => pattern(label, bars, color, [[channel, notes]]);
  const longNote = (label, channel, count, names, vel, color) => pattern(label, count, color, [[channel, names.map(each => ({tick: 0, dur: count * BAR, vel, pitch: pitch(each)}))]]);
  const padChords = loop("Glass pad", COLOR.pad, pad, loose(holds(voiced(pitch("B5")), 0.65)));
  const ghostChords = loop("Ghost pad", COLOR.ghost, ghost, loose(holds(voiced(pitch("D5")), 0.6)));
  const droneRoots = loop("Drone (roots)", COLOR.drone, drone, slotNotes(rootPitches, BAR, [{tick: 0, dur: BAR + PAD_OVERLAP * 2, vel: 0.8}]));
    const keysArp = loop("Electric piano", COLOR.keys, keys, loose(arpeggio(voiced(pitch("A4")), BAR, {stepTicks: 4 * STEP, order: [0, 1, 2, 3, 2, 1, 3, 2], octaves: 1, vel: 0.5, gate: 2.5})));
  const boxArp = loop("Music box", COLOR.box, box, loose(arpeggio(voiced(pitch("A5")), BAR, {stepTicks: 2 * STEP, order: [3, 2, 1, 0, 1, 2, 3, 2], octaves: 2, vel: 0.45, gate: 1.5}), 0.08));
  const tune = (label, channel, text, vel, semis = 0) => pattern(label, SECTION / 2, COLOR.bell, [[channel, loose(melody(text, {gate: 0.98, vel}).map(note => ({...note, pitch: note.pitch + semis})))]]);
  const bellA1 = tune("Bell A", bell, joinBars(bellA), 0.7), bellB1 = tune("Bell B", bell, joinBars(bellB), 0.75), bellB2 = tune("Bell B (octave)", bell, joinBars(bellB), 0.45, 12);
  const voiceLine = tune("High voice", voice, joinBars(bellA), 0.5, 12);
  const dustBed = longNote("Dust", dust, SECTION, ["C6"], 0.6, COLOR.dust);

  const auto = {
    padIn: automation("Pad swells", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad * DIP], [SECTION * BAR, LEVEL.pad]]),
    padOut: automation("Pad fades", COLOR.auto, param(padBus, "volume"), [[0, LEVEL.pad], [SECTION * BAR, LEVEL.pad * DIP]]),
    dustIn: automation("Dust swells", COLOR.auto, param(dustBus, "volume"), [[0, LEVEL.dust * DIP], [SECTION * BAR, LEVEL.dust]]),
    dustOut: automation("Dust fades", COLOR.auto, param(dustBus, "volume"), [[0, LEVEL.dust], [SECTION * BAR, LEVEL.dust * DIP]]),
    padClose: automation("Pad filter dims", COLOR.auto, param(padBus, "cutoff", padFilter), [[0, 20000], [SECTION * BAR, 1800]]),
    padOpen: automation("Pad filter opens", COLOR.auto, param(padBus, "cutoff", padFilter), [[0, 1800], [SECTION * BAR, 20000]]),
    hall: automation("Hall swells", COLOR.auto, param(reverb, "volume"), [[0, LEVEL.reverb], [SECTION * BAR / 2, LEVEL.reverb * 1.3], [SECTION * BAR, LEVEL.reverb]]),
  };
  const rows = [["Drone", "drone"], ["Glass pad", "pad"], ["Ghost pad", "ghost"], ["Dust", "dust"], ["Electric piano", "keys"], ["Bell", "bell"], ["Music box", "box"], ["High voice", "voice"],
    ["Pad volume", "auto"], ["Dust volume", "auto"], ["Pad filter", "auto"], ["Hall volume", "auto"]].map(([rowName, color]) => ({name: rowName, color: COLOR[color]}));
  const sections = [
    {name: "Drone and pad", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, Dust: dustBed, "Pad volume": auto.padIn, "Dust volume": auto.dustIn, "Pad filter": auto.padOpen}},
    {name: "Bell", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, Dust: dustBed, "Bell": [bellA1, rest(4)], "Electric piano": [rest(4), keysArp]}},
    {name: "Arpeggio", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, "Ghost pad": ghostChords, Dust: dustBed, "Electric piano": keysArp, Bell: [bellA1, bellB1], "Music box": [rest(4), boxArp], "Hall volume": auto.hall}},
    {name: "Full", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, "Ghost pad": ghostChords, Dust: dustBed, "Electric piano": keysArp, Bell: [bellB1, bellA1], "Music box": boxArp, "High voice": [rest(4), voiceLine], "Hall volume": auto.hall}},
    {name: "Thin", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, "Ghost pad": [ghostChords, rest(4)], Dust: dustBed, Bell: [rest(2), bellB2, rest(2)], "Pad filter": auto.padClose, "Pad volume": auto.padOut}},
    {name: "Drone", bars: SECTION, play: {Drone: droneRoots, "Glass pad": padChords, Dust: dustBed, "Dust volume": auto.dustOut}},
  ];
  return buildProject({name, bpm, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
