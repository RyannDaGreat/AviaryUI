/**
 * "Ash Road": the Cinderlands, a burnt world of ash, embers and a distant keep. D Phrygian (D Eb F G A Bb C) at 66 BPM. A very low drone with a
 * slowly moving filter and wind swells open it; then the road: a slow heartbeat of toms, a dry lo-fi snare, glassy ember bells with long echoes
 * and a far metal tick. A mournful bowed string plays the slow tune, with the flat second (Eb) as its sad note. The bridge slows to a bass pulse
 * and a brighter Bb major chord over the D drone, a flicker of hope in the bells; then the tune returns and fades back into ash. The first and
 * last four bars are the same drone and wind, so the loop closes.
 *
 * Harmony (one chord per bar): tune Dm - Eb - Dm - C - Dm - Eb - C - Dm; road Dm - Eb - Dm - C (twice); bridge Bbmaj7 - F - Bbmaj7 - C - Bbmaj7 - F - C - Dm;
 * ash Dm - Dm - Eb - Dm. The drone holds D and A through all of it.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, project, voicings, roots, pitch, melody, joinBars, slotNotes, hits,
  humanize, pattern, param, automation, randomSequence, rest, place, BAR, STEP, PAD_OVERLAP, DRIFT} from "../underground_lib.js";

export const META = {id: "ash-road", title: "Ash Road", theme: "cinder", pool: "day", bpm: 66, swing: 0};

const EDGE = 4, ASH = 4, ROAD = 8, TUNE = 8, BRIDGE = 8;
/** Bars of one wind swell (a long note fading in and out). */
const WIND_BARS = 2;
const COLOR = {drone: PALETTE[4], wind: PALETTE[9], bell: PALETTE[7], lead: PALETTE[8], pad: PALETTE[3], bass: PALETTE[5], drums: PALETTE[0], far: PALETTE[2], auto: PALETTE[1]};
const LEVEL = {drone: 0.32, wind: 0.3, bell: 0.8, lead: 1.1, pad: 0.4, bass: 0.5, drums: 0.7, far: 0.3, reverb: 0.75, echo: 0.5, master: 1};
const DRONE_DARK = 350, DRONE_OPEN = 1400, DRONE_BRIGHT = 3000;

const PROG_TUNE = [["D", "min"], ["Eb", "maj"], ["D", "min"], ["C", "maj"], ["D", "min"], ["Eb", "maj"], ["C", "maj"], ["D", "min"]];
const PROG_ROAD = [["D", "min"], ["Eb", "maj"], ["D", "min"], ["C", "maj"], ["D", "min"], ["Eb", "maj"], ["D", "min"], ["C", "maj"]];
const PROG_BRIDGE = [["Bb", "maj7"], ["F", "maj"], ["Bb", "maj7"], ["C", "maj"], ["Bb", "maj7"], ["F", "maj"], ["C", "maj"], ["D", "min"]];
const PROG_ASH = [["D", "min"], ["D", "min"], ["Eb", "maj"], ["D", "min"]];

const TUNE_TEXT = joinBars(["A4:8 F4:4 D4:4", "Eb4:8 G4:4 Bb4:4", "A4:6 G4:2 F4:4 Eb4:4", "D4:12 -:4",
  "D5:8 C5:4 A4:4", "Bb4:6 G4:2 Bb4:4 Eb5:4", "G4:6 E4:2 C5:4 A4:4", "Eb4:4 D4:12"]);
const HOPE_TEXT = joinBars(["-:4 F6:4 A6:4 Bb6:4", "A6:8 -:8", "-:4 D6:4 F6:4 A6:4", "G6:8 E6:8", "-:4 F6:4 A6:4 Bb6:4", "C7:8 A6:8", "-:4 G6:4 A6:4 C7:4", "A6:12 -:4"]);
const EDGE_BELL = joinBars(["-:16", "A6:2 -:14", "-:16", "-:8 F6:2 -:6"]);
const EMBER_TONES = ["A6", "F6", "D7", "Eb6", "C7", "G6", "Bb6"].map(pitch);

/**
 * Near-pure function (seeded). High ember bells at uneven times: up to one per bar, each with probability `density`.
 *
 * Examples:
 *     >>> embers(4, 1, 1).every(n => n.pitch >= 80)  // true
 */
function embers(bars, seed, density) {
  const random = randomSequence(seed);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    if (random() > density) continue;
    notes.push({tick: bar * BAR + Math.floor(random() * 16) * STEP, pitch: EMBER_TONES[Math.floor(random() * EMBER_TONES.length)], dur: 2 * STEP, vel: 0.35 + random() * 0.3});
  }
  return notes;
}

export function build() {
  const space = spaces({decay: 9, time: "1/4d", feedback: 0.5, tone: 2500, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const droneFilter = createEffect("filter", {filterType: "lowpass", cutoff: DRONE_DARK, resonance: 1.2, lfoSync: "2/1", lfoDepth: 0.5});
  const droneBus = voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 28, effects: [droneFilter], reverb: 0.2});
  const windBus = voiceBus("Wind", COLOR.wind, space, {volume: LEVEL.wind, pan: -0.15, lowCut: 200, highCut: 5000, reverb: 0.4});
  const bellBus = voiceBus("Ember bells", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.25, lowCut: 600, highCut: 9000, reverb: 0.7, echo: 0.6});
  const leadBus = voiceBus("Bowed lead", COLOR.lead, space, {volume: LEVEL.lead, lowCut: 120, reverb: 0.55, echo: 0.2,
    effects: [createEffect("compressor", {threshold: -24, ratio: 3, attack: 0.04, release: 0.3})]});
  const padBus = voiceBus("Ember pad", COLOR.pad, space, {volume: LEVEL.pad, pan: 0.1, lowCut: 180, effects: [createEffect("chorus", {rate: 0.15, depth: 8, mix: 0.4})], reverb: 0.5});
  const bassBus = voiceBus("Bass pulse", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 26, highCut: 400,
    effects: [createEffect("compressor", {threshold: -20, ratio: 3, attack: 0.03, release: 0.25})]});
  const drumBus = voiceBus("Drums", COLOR.drums, space, {volume: LEVEL.drums, lowCut: 40, highCut: 6000, reverb: 0.3,
    effects: [createEffect("compressor", {threshold: -22, ratio: 2.5, attack: 0.02, release: 0.25})]});
  const farBus = voiceBus("Far tick", COLOR.far, space, {volume: LEVEL.far, pan: -0.3, lowCut: 500, highCut: 5000, reverb: 0.8, echo: 0.5});
  const mixer = [master(LEVEL.master), droneBus, windBus, bellBus, leadBus, padBus, bassBus, drumBus, farBus, space.reverb, space.echo];

  const drone = voice("Drone", "drone", droneBus, {gain: 0.32});
  const wind = voice("Wind", "wind", windBus, {aA: 2.2, aR: 2.2, gain: 0.35});
  const bell = voice("Ember bell", "bell", bellBus, {aD: 3.5, mD: 2, gain: 0.32});
  const lead = voice("Bowed lead", "strings", leadBus, {cutoff: 1800, aA: 0.35, aS: 0.9, aR: 0.9, lfoRate: 5, lfoPitch: 14, unison: 3, mono: true, glide: 0.06, gain: 0.34});
  const pad = voice("Ember pad", "padFm", padBus, {gain: 0.22});
  const bass = voice("Bass pulse", "sub", bassBus, {aD: 0.4, aS: 0.6, aR: 0.3, gain: 0.6});
  const heart = drum("Heartbeat", "tom-low", drumBus, {tune: -8, gain: 0.9});
  const snare = drum("Dry snare", "snare-lofi", drumBus, {gain: 0.6});
  const cowbell = drum("Cowbell", "cowbell", farBus, {gain: 0.5});
  const ride = drum("Ride", "ride", farBus, {gain: 0.5});
  const channels = [drone, wind, bell, lead, pad, bass, heart, snare, cowbell, ride];

  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.06, timing: DRIFT});
  const longNotes = (name, bars, color, channel, pitches, vel) => pattern(name, bars, color, [[channel, pitches.map(each => ({tick: 0, dur: bars * BAR + PAD_OVERLAP, vel, pitch: each}))]]);
  const droneTones = ["D3", "A3"].map(pitch);
  const droneEdge = longNotes("Drone (edge)", EDGE, COLOR.drone, drone, droneTones, 0.6), droneLong = longNotes("Drone", ROAD, COLOR.drone, drone, droneTones, 0.65);
  const windSwells = (name, bars, color, tones) => pattern(name, bars, color, [[wind, Array.from({length: bars / WIND_BARS}, (_, index) =>
    ({tick: index * WIND_BARS * BAR, dur: WIND_BARS * BAR, vel: 0.6 + 0.1 * (index % 2), pitch: tones[index % tones.length]}))]]);
  const windEdge = windSwells("Wind (edge)", EDGE, COLOR.wind, [pitch("D5"), pitch("A4")]), windLong = windSwells("Wind", ROAD, COLOR.wind, [pitch("D5"), pitch("A4")]);

  const held = (name, prog, vel) => pattern(name, prog.length, COLOR.pad, [[pad, loose(slotNotes(voicings(prog, pitch("A5")), BAR, [{tick: 0, dur: BAR + PAD_OVERLAP, vel}]))]]);
  const padTune = held("Pad tune", PROG_TUNE, 0.5), padRoad = held("Pad road", PROG_ROAD, 0.45), padBridge = held("Pad bridge", PROG_BRIDGE, 0.6), padAsh = held("Pad ash", PROG_ASH, 0.4);
  const bassBridge = pattern("Bass pulse bridge", BRIDGE, COLOR.bass, [[bass, loose(slotNotes(roots(PROG_BRIDGE, pitch("D2")), BAR, hits("x.......x.......", {dur: 6 * STEP})))]]);
  const tune = pattern("Tune", TUNE, COLOR.lead, [[lead, loose(melody(TUNE_TEXT, {gate: 0.97, vel: 0.7}))]]);
  const hope = pattern("Hope bells", BRIDGE, COLOR.bell, [[bell, loose(melody(HOPE_TEXT, {gate: 1, vel: 0.55}))]]);
  const edgeBell = pattern("Bell (edge)", EDGE, COLOR.bell, [[bell, loose(melody(EDGE_BELL, {gate: 1, vel: 0.5}))]]);
  const embersAsh = pattern("Embers (ash)", ASH, COLOR.bell, [[bell, embers(ASH, 11, 0.5)]]);
  const embersRoad = pattern("Embers (road)", ROAD, COLOR.bell, [[bell, embers(ROAD, 12, 0.7)]]);
  const embersTune = pattern("Embers (tune)", TUNE, COLOR.bell, [[bell, embers(TUNE, 13, 0.45)]]);

  const kit = (name, bars, partsList) => pattern(name, bars, COLOR.drums, partsList.map(([channel, steps]) => [channel, humanize(hits(steps), {seed: ++seed, vel: 0.06, timing: 2})]));
  const roadBeat = kit("Road", 1, [[heart, "X.x.....X.x....."], [snare, "............x..."], [cowbell, "g.......g......."], [ride, "....g.......g..."]]);
  const heartOnly = kit("Heart", 1, [[heart, "X.x............."], [cowbell, "g..............."]]);
  const heartSlow = kit("Heart (slow)", 1, [[heart, "X.x............."]]);

  const droneCutoff = param(droneBus, "cutoff", droneFilter);
  const auto = {
    ashOpen: automation("Drone opens", COLOR.auto, droneCutoff, [[0, DRONE_DARK], [ASH * BAR, DRONE_OPEN]]),
    brighten: automation("Drone brightens", COLOR.auto, droneCutoff, [[0, DRONE_OPEN], [BRIDGE * BAR, DRONE_BRIGHT]]),
    settle: automation("Drone settles", COLOR.auto, droneCutoff, [[0, DRONE_BRIGHT], [TUNE * BAR, DRONE_OPEN]]),
    close: automation("Drone closes", COLOR.auto, droneCutoff, [[0, DRONE_OPEN], [EDGE * BAR, DRONE_DARK]]),
  };

  const edge = {Drone: droneEdge, Wind: windEdge, Bell: edgeBell};
  const sections = [
    {name: "Ash in", bars: EDGE, play: edge},
    {name: "Ash", bars: ASH, play: {Drone: droneEdge, "Drone filter": auto.ashOpen, Wind: windEdge, Bell: embersAsh, Pad: padAsh, Drums: heartSlow}},
    {name: "Road", bars: ROAD, play: {Drone: droneLong, Wind: windLong, Bell: embersRoad, Pad: padRoad, Drums: roadBeat}},
    {name: "Lead", bars: TUNE, play: {Drone: droneLong, Wind: windLong, Bell: embersTune, Pad: padTune, Lead: tune, Drums: roadBeat}},
    {name: "Bridge", bars: BRIDGE, play: {Drone: droneLong, "Drone filter": auto.brighten, Wind: windLong, Bell: hope, Pad: padBridge, Bass: bassBridge, Drums: heartOnly}},
    {name: "Lead again", bars: TUNE, play: {Drone: droneLong, "Drone filter": auto.settle, Wind: windLong, Bell: embersTune, Pad: padTune, Lead: tune, Drums: [place(roadBeat, 4), place(heartOnly, 4)]}},
    {name: "Ash out", bars: EDGE, play: {...edge, "Drone filter": auto.close}},
  ];
  return project(META, channels, mixer, sections, COLOR);
}

export default build;
