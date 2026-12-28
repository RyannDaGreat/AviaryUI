/**
 * "Storm Pagoda": Amateria by day, which is always dusk. D hirajoshi (D E F A Bb) at 64 BPM, slow and wide. A D drone sits under a wordless
 * choir that swells and falls, with a shimmer of overtones above it; a distant storm that never arrives answers with a soft rumble every few
 * bars and a slow taiko pulse far away. A koto, then a wooden flute, sing an eight bar tune that comes back higher; a bell and wind chimes
 * mark the chords. Six sections of eight bars (180 s): the drone and choir alone, the koto sings the tune, the flute takes it, the flute
 * climbs higher with the choir at its fullest, the bell carries the tune thinly, then the drone and choir again (which is also how the song
 * begins, so the loop closes).
 *
 * Harmony (two bars each): Dm(add9) - Bb(maj7) - Esus (E A D) - Asus (A D E). Every chord is voiced without a semitone between its voices;
 * the half steps of the mode (E-F, A-Bb) only appear one after another in the tune.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {pitch, melody, joinBars, humanize, pattern, param, automation, arpeggio, scaleVel, place, rest, project, BAR, STEP, DRIFT} from "../underground_lib.js";
import {amateriaKit, scatter, chordHolds, taikoPulse, rumble, AMATERIA_COLOR as COLOR, AMATERIA_LEVEL as LEVEL, PAD_OVERLAP} from "./amateria-common.mjs";

export const META = {id: "amateria-storm-pagoda", title: "Storm Pagoda", bpm: 64, swing: 0};

const SECTION = 8, CHORD_BARS = 2;
/** How quiet the choir is at the edges of the loop, as a factor of its level, and how full at the peak. */
const CHOIR_EDGE = 0.5, CHOIR_PEAK = 1.35;
const CHORDS = [
  {bass: "D3", choir: ["D4", "F4", "A4", "D5"], air: ["D6", "A6"], koto: ["D4", "F4", "A4"], chime: ["A6", "D7", "F7"]},
  {bass: "Bb2", choir: ["Bb3", "F4", "D5"], air: ["D6", "F6", "D7"], koto: ["Bb3", "D4", "F4"], chime: ["D7", "F7"]},
  {bass: "E3", choir: ["E4", "A4", "D5"], air: ["A5", "D6", "E6"], koto: ["E4", "A4", "D5"], chime: ["A6", "D7", "A7"]},
  {bass: "A2", choir: ["A3", "E4", "D5"], air: ["A5", "E6", "A6"], koto: ["A3", "E4", "D5"], chime: ["A6", "D7", "A7"]},
];
const midi = names => names.map(pitch);
const TUNE_A = joinBars(["A5:6 Bb5:2 A5:4 F5:4", "E5:8 D5:8", "F5:4 A5:4 D6:8", "Bb5:4 A5:4 F5:8", "E6:6 D6:2 A5:8", "E6:4 D6:4 A5:8", "F5:4 A5:4 E5:8", "D5:12 -:4"]);
const TUNE_B = joinBars(["D6:6 E6:2 F6:4 E6:4", "A6:4 F6:4 E6:4 D6:4", "D6:8 F6:4 D6:4", "Bb5:6 A5:2 F5:8", "A5:4 D6:4 E6:8", "E6:6 D6:2 A5:4 D6:4", "E6:8 D6:4 A5:4", "D6:12 -:4"]);
const BELL_TUNE = joinBars(["A5:16", "-:8 D6:8", "F5:16", "-:8 Bb5:8", "E5:16", "-:8 A5:8", "D6:16", "-:8 A5:8"]);
/** The koto rake: the mode climbing from D4, a finger sweeping the strings. Ticks between strings, loudest string's velocity, and the softest as a factor of it. */
const RAKE = midi(["D4", "E4", "F4", "A4", "Bb4", "D5", "E5", "F5", "A5"]);
const RAKE_STEP = 10, RAKE_VEL = 0.55, RAKE_SOFT = 0.7;

export function build() {
  const {channels, mixer, bus, ch} = amateriaKit({decay: 10, echoTime: "1/4d"});
  let seed = 0;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const make = (name, color, channel, notes, bars = SECTION) => pattern(name, bars, color, [[channel, notes]]);

  const voiced = key => CHORDS.map(chord => midi(chord[key]));
  const droneP = make("Drone", COLOR.drone, ch.drone, midi(["D3"]).map(each => ({tick: 0, dur: SECTION * BAR + PAD_OVERLAP, vel: 0.7, pitch: each})));
  const choirP = make("Choir", COLOR.choir, ch.choir, loose(chordHolds(voiced("choir"), CHORD_BARS, 0.65)));
  const airP = make("Overtone shimmer", COLOR.air, ch.air, loose(chordHolds(voiced("air"), CHORD_BARS, 0.55)));
  const bassP = make("Bass", COLOR.bass, ch.bass, loose(chordHolds(CHORDS.map(chord => pitch(chord.bass)), CHORD_BARS, 0.7)));
  const windP = make("Wind", COLOR.wind, ch.wind, [{tick: 0, dur: SECTION * BAR + PAD_OVERLAP, vel: 0.6, pitch: pitch("D4")}]);
  const kotoTune = make("Koto tune", COLOR.koto, ch.koto, loose(melody(TUNE_A, {gate: 0.8, vel: 0.65})));
  const kotoArp = make("Koto arpeggio", COLOR.koto, ch.koto, loose(arpeggio(voiced("koto"), CHORD_BARS * BAR, {order: [0, 2, 1, 3, 2, 4, 1, 3], stepTicks: 4 * STEP, octaves: 2, gate: 1.2, vel: 0.5})));
  const kotoRake = make("Koto rake", COLOR.koto, ch.koto, RAKE.map((each, k) => ({tick: k * RAKE_STEP, pitch: each, dur: 3 * STEP, vel: RAKE_VEL * (RAKE_SOFT + (1 - RAKE_SOFT) * k / RAKE.length)})));
  const fluteA = make("Flute tune", COLOR.flute, ch.flute, loose(melody(TUNE_A, {gate: 0.96, vel: 0.62})));
  const fluteB = make("Flute tune (higher)", COLOR.flute, ch.flute, loose(melody(TUNE_B, {gate: 0.96, vel: 0.7})));
  const bellTune = make("Bell tune", COLOR.bell, ch.bell, loose(melody(BELL_TUNE, {gate: 0.98, vel: 0.6})));
  const bellStrike = make("Bell strike", COLOR.bell, ch.bell, [{tick: 0, pitch: pitch("D5"), dur: 2 * BAR, vel: 0.55}, {tick: 4 * BAR, pitch: pitch("A5"), dur: 2 * BAR, vel: 0.45}]);
  const chimeTones = CHORDS.flatMap(chord => Array.from({length: CHORD_BARS}, () => midi(chord.chime)));
  const chimes = (name, chance, vel) => make(name, COLOR.chime, ch.chime, scatter(chimeTones, {seed: ++seed * 7, chance, vel}));
  const chimesSoft = chimes("Wind chimes (few)", 0.25, 0.45), chimesMore = chimes("Wind chimes", 0.45, 0.55);
  const taikoP = make("Far taiko", COLOR.taiko, ch.taiko, scaleVel(loose(taikoPulse(SECTION)), 0.7));
  const rumbleLate = rumble(ch, "Rumble (late)", SECTION, 5), rumbleEarly = rumble(ch, "Rumble (early)", SECTION, 2);

  const choirVolume = param(bus.choir, "volume"), edge = LEVEL.choir * CHOIR_EDGE, peak = LEVEL.choir * CHOIR_PEAK, edgeLength = SECTION * BAR;
  const auto = {
    swellIn: automation("Choir swells in", COLOR.air, choirVolume, [[0, edge], [edgeLength, LEVEL.choir]]),
    swellFull: automation("Choir swells to full", COLOR.air, choirVolume, [[0, LEVEL.choir], [edgeLength, peak]]),
    swellDown: automation("Choir settles", COLOR.air, choirVolume, [[0, peak], [edgeLength, LEVEL.choir]]),
    swellOut: automation("Choir fades", COLOR.air, choirVolume, [[0, LEVEL.choir], [edgeLength, edge]]),
  };
  const base = {Drone: droneP, Choir: choirP, Wind: windP};
  const sections = [
    {name: "Drone and choir", bars: SECTION, play: {...base, "Bell strike": bellStrike, "Choir volume": auto.swellIn, Rumble: rumbleLate}},
    {name: "Koto", bars: SECTION, play: {...base, "Overtone shimmer": airP, Bass: bassP, "Koto tune": [kotoTune], "Wind chimes": chimesSoft, "Far taiko": [rest(4), place(taikoP, 4)]}},
    {name: "Flute", bars: SECTION, play: {...base, "Overtone shimmer": airP, Bass: bassP, Flute: fluteA, "Koto arpeggio": kotoArp, "Wind chimes": chimesSoft, "Far taiko": taikoP, Rumble: rumbleEarly}},
    {name: "Higher", bars: SECTION, play: {...base, "Overtone shimmer": airP, Bass: bassP, Flute: fluteB, "Koto arpeggio": kotoArp, "Koto rake": kotoRake, "Bell strike": bellStrike, "Wind chimes": chimesMore, "Far taiko": taikoP, Rumble: rumbleLate, "Choir volume": auto.swellFull}},
    {name: "Bell", bars: SECTION, play: {...base, "Overtone shimmer": airP, Bass: bassP, Bell: bellTune, "Koto arpeggio": kotoArp, "Wind chimes": chimesMore, "Choir volume": auto.swellDown, Rumble: rumbleEarly}},
    {name: "Drone again", bars: SECTION, play: {...base, "Choir volume": auto.swellOut, Rumble: rumbleLate, "Wind chimes": chimesSoft}},
  ];
  return project(META, channels, mixer, sections, {Drone: COLOR.drone, Choir: COLOR.choir, "Overtone shimmer": COLOR.air, Wind: COLOR.wind, Bass: COLOR.bass, Flute: COLOR.flute, Bell: COLOR.bell, "Wind chimes": COLOR.chime, "Far taiko": COLOR.taiko, Rumble: COLOR.thunder});
}

export default build;
