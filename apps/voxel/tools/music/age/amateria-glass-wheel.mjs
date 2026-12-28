/**
 * "Glass Wheel": Amateria on the elevated glass-ball track, the ride song. A hirajoshi in A (A B C E F) at 90 BPM, the same island sounds as
 * "Storm Pagoda" but driven. A quick glass pluck rolls down the chord every bar like a ball running downhill, a soft heartbeat keeps time,
 * a flute sings an eight bar tune that comes back higher, a koto doubles it, and strings and choir climb. The last third lifts: the
 * progression starts a chord higher (F instead of Am), the strings and choir rise bar by bar, far drums beat the off beats and the plucks
 * climb instead of falling; then the song settles back into the drone, choir and soft plucks it began with, so the loop closes.
 * Eight sections of eight bars (171 s): station, roll, descent, descent higher, breath, lift, lift high, settle.
 *
 * Harmony (one chord per bar): the descent is Am - F - Cadd6 (C E A) - Esus (E A, the B only in the plucks and the tune), twice; the lift is F - C - Esus - Am, twice. Every chord is
 * voiced without a semitone between its voices; the half steps of the mode (B-C, E-F) only meet in the tune, one after another.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {pitch, melody, joinBars, humanize, pattern, param, automation, arpeggio, hits, slotNotes, scaleVel, project, BAR, STEP, DRIFT} from "../underground_lib.js";
import {amateriaKit, barSteps, scatter, chordHolds, rumble, AMATERIA_COLOR as COLOR, AMATERIA_LEVEL as LEVEL, PAD_OVERLAP} from "./amateria-common.mjs";

export const META = {id: "amateria-glass-wheel", title: "Glass Wheel", bpm: 90, swing: 0};

const SECTION = 8, CYCLES = 2;
/** The choir and strings: how quiet at the edges of the loop and how full in the lift, as factors of their levels. */
const EDGE = 0.5, FULL = 1.3, LIFT = 1.15;
const AM = {bass: "A2", pad: ["A3", "E4", "A4", "C5"], arp: ["A4", "C5", "E5"], chime: ["A6", "E7"]};
const F = {bass: "F2", pad: ["F3", "C4", "A4", "C5"], arp: ["F4", "A4", "C5"], chime: ["A6", "C7"]};
const C = {bass: "C3", pad: ["C4", "E4", "A4", "C5"], arp: ["C5", "E5", "A5"], chime: ["C7", "E7", "A6"]};
const E = {bass: "E3", pad: ["E4", "A4", "E5", "A5"], arp: ["E5", "A5", "B5"], chime: ["E7", "A6"]};
const DESCENT = [AM, F, C, E], LIFT_PROGRESSION = [F, C, E, AM];
/** The top voice of the lift, one note a bar above the lift chords (F, C, E, Am): a rising line. */
const RISE = ["A5", "C6", "E6", "A6"];
const TUNE_A = joinBars(["A5:4 C6:4 E6:6 C6:2", "F6:6 E6:2 C6:8", "E6:4 C6:4 B5:4 C6:4", "A5:8 B5:4 E6:4", "A5:4 C6:4 E6:4 F6:4", "A6:8 F6:4 C6:4", "E6:6 C6:2 E6:4 B5:4", "B5:8 A5:8"]);
const TUNE_B = joinBars(["C6:4 E6:4 A6:4 E6:4", "C6:4 F6:4 A6:8", "E6:8 C6:4 E6:4", "B5:4 E6:4 A6:8", "A6:6 E6:2 C6:8", "F6:6 E6:2 A5:8", "C6:4 E6:4 B5:4 E6:4", "A5:4 B5:4 E6:8"]);
const TUNE_LIFT = joinBars(["C6:4 F6:4 A6:8", "E6:6 C6:2 E6:8", "B5:4 E6:4 A6:8", "A6:8 E6:4 C6:4", "A6:4 C6:4 F6:4 A6:4", "E6:4 C6:4 E6:4 A5:4", "B5:4 E6:4 B5:4 A5:4", "E6:4 C6:4 A5:8"]);
/** The heartbeat: a lub-dub on beats one and three of every bar. */
const HEARTBEAT = "x.o.....x.o.....";
/** The soft taiko of "Descent higher" and the driven one of the lift (the off beats, two and four), and a tom fill at the end of a four bar phrase. */
const TAIKO_SOFT = "....o.......o...", TAIKO_LIFT = "....x.......x...", TOM_FILL = "............x.xx";
/** A syncopated bass for the lift: four notes a bar. */
const BASS_PULSE = "x.....x.x.....x.";
/** The loop's quiet edges play at this fraction of the plucks' velocity. */
const ROLL_SOFT = 0.5;
const BASS_PULSE_STEPS = 3, OCTAVE = 12;

export function build() {
  const {channels, mixer, bus, ch} = amateriaKit({decay: 8, echoTime: "1/8d"});
  let seed = 100;
  const loose = notes => humanize(notes, {seed: ++seed, vel: 0.05, timing: DRIFT});
  const make = (name, color, channel, notes) => pattern(name, SECTION, color, [[channel, notes]]);
  const midi = names => names.map(pitch);
  const cycle = progression => Array.from({length: CYCLES}, () => progression).flat();
  const voiced = (progression, key, semis = 0) => cycle(progression).map(chord => midi(chord[key]).map(each => each + semis));
  const holds = (name, color, channel, progression, key, vel, semis = 0) => make(name, color, channel, loose(chordHolds(voiced(progression, key, semis), 1, vel)));
  const tune = (name, channel, color, text, gate, vel, semis = 0) => make(name, color, channel, loose(melody(text, {gate, vel}).map(note => ({...note, pitch: note.pitch + semis}))));
  const rolling = (name, progression, order, vel) => make(name, COLOR.roll, ch.roll, loose(arpeggio(voiced(progression, "arp"), BAR, {order, octaves: 2, gate: 0.8, vel})));
  const bassOf = progression => cycle(progression).map(chord => pitch(chord.bass));
  const chimes = (name, progression, chance, vel) => make(name, COLOR.chime, ch.chime, scatter(voiced(progression, "chime"), {seed: ++seed, chance, vel}));
  const stringsOf = (name, progression) => holds(name, COLOR.strings, ch.strings, progression, "pad", 0.6);
  const bellStrikes = (name, first, second) => make(name, COLOR.bell, ch.bell, [{tick: 0, pitch: pitch(first), dur: 2 * BAR, vel: 0.55}, {tick: 4 * BAR, pitch: pitch(second), dur: 2 * BAR, vel: 0.45}]);

  const base = {
    Drone: make("Drone", COLOR.drone, ch.drone, [{tick: 0, pitch: pitch("A2"), dur: SECTION * BAR + PAD_OVERLAP, vel: 0.7}]),
    Wind: make("Wind", COLOR.wind, ch.wind, [{tick: 0, pitch: pitch("D4"), dur: SECTION * BAR + PAD_OVERLAP, vel: 0.6}]),
    Heartbeat: make("Heartbeat", COLOR.heart, ch.heart, loose(hits(HEARTBEAT.repeat(SECTION)))),
  };
  const choir = holds("Choir", COLOR.choir, ch.choir, DESCENT, "pad", 0.65), choirLift = holds("Choir (lift)", COLOR.choir, ch.choir, LIFT_PROGRESSION, "pad", 0.7);
  const strings = stringsOf("Strings", DESCENT), stringsLift = stringsOf("Strings (lift)", LIFT_PROGRESSION);
  const shimmer = holds("Overtone shimmer", COLOR.air, ch.air, LIFT_PROGRESSION, "pad", 0.55, OCTAVE);
  const rise = make("Rising line", COLOR.choir, ch.choir, loose(chordHolds(cycle(RISE.map(name => [pitch(name)])), 1, 0.7)));
  const bassHold = make("Bass", COLOR.bass, ch.bass, loose(chordHolds(bassOf(DESCENT), 1, 0.7)));
  const bassPulse = (name, progression) => make(name, COLOR.bass, ch.bass, loose(slotNotes(bassOf(progression), BAR, hits(BASS_PULSE, {dur: BASS_PULSE_STEPS * STEP}))));
  const roll = rolling("Rolling plucks", DESCENT, "down", 0.7), rollSoft = rolling("Rolling plucks (soft)", DESCENT, "down", 0.7 * ROLL_SOFT);
  const rollLift = rolling("Rolling plucks (lift)", LIFT_PROGRESSION, "updown", 0.75), rollClimb = rolling("Rolling plucks (climb)", LIFT_PROGRESSION, "up", 0.75);
  const flute = (name, text, vel) => tune(name, ch.flute, COLOR.flute, text, 0.96, vel);
  const fluteA = flute("Flute tune", TUNE_A, 0.62), fluteB = flute("Flute tune (higher)", TUNE_B, 0.7), fluteLift = flute("Flute tune (lift)", TUNE_LIFT, 0.75);
  const kotoA = tune("Koto tune", ch.koto, COLOR.koto, TUNE_A, 0.6, 0.6), kotoLift = tune("Koto tune (lift)", ch.koto, COLOR.koto, TUNE_LIFT, 0.6, 0.65);
  const strikes = bellStrikes("Bell strike", "A5", "C6"), strikesLift = bellStrikes("Bell strike (lift)", "A5", "C6");
  const chimesFew = chimes("Wind chimes (few)", DESCENT, 0.25, 0.45), chimesMore = chimes("Wind chimes", DESCENT, 0.45, 0.55), chimesLift = chimes("Wind chimes (lift)", LIFT_PROGRESSION, 0.5, 0.55);
  const taikoSoft = make("Far taiko (soft)", COLOR.taiko, ch.taiko, hits(TAIKO_SOFT.repeat(SECTION)));
  const taikoLift = pattern("Far taiko (lift)", SECTION, COLOR.taiko, [[ch.taiko, loose(hits(TAIKO_LIFT.repeat(SECTION)))],
    [ch.taikoHigh, scaleVel(hits(barSteps(SECTION, {3: TOM_FILL, 7: TOM_FILL})), 0.8)]]);
  const rumbleMid = rumble(ch, "Rumble (mid)", SECTION, 4), rumbleStart = rumble(ch, "Rumble (start)", SECTION, 0);

  const length = SECTION * BAR;
  const swell = (name, bus, level, from, to) => automation(name, COLOR.air, param(bus, "volume"), [[0, level * from], [length, level * to]]);
  const choirSwell = (name, from, to) => swell(name, bus.choir, LEVEL.choir, from, to), stringsSwell = (name, from, to) => swell(name, bus.strings, LEVEL.strings, from, to);
  const heartSwell = (name, from, to) => swell(name, bus.heart, LEVEL.heart, from, to);
  const auto = {
    choirIn: choirSwell("Choir swells in", EDGE, 1), choirFull: choirSwell("Choir swells to full", 1, FULL), choirHold: choirSwell("Choir holds", FULL, FULL), choirOut: choirSwell("Choir fades", FULL, EDGE),
    stringsBreath: stringsSwell("Strings swell", EDGE, 1), stringsLift: stringsSwell("Strings rise", 1, LIFT), stringsHigh: stringsSwell("Strings rise higher", LIFT, FULL),
    heartIn: heartSwell("Heartbeat comes in", EDGE, 1), heartOut: heartSwell("Heartbeat fades", 1, EDGE),
  };
  const edge = {...base, Choir: choir, Bass: bassHold, "Rolling plucks": rollSoft, "Bell strike": strikes, Rumble: rumbleMid, "Wind chimes": chimesFew};
  const lift = {Drone: base.Drone, Heartbeat: base.Heartbeat, Bass: bassPulse("Bass (lift)", LIFT_PROGRESSION), Choir: choirLift, Strings: stringsLift, "Rising line": rise, "Rolling plucks": rollLift,
    Flute: fluteLift, "Koto tune": kotoLift, "Far taiko": taikoLift, "Bell strike": strikesLift, "Wind chimes": chimesLift};
  const sections = [
    {name: "Station", bars: SECTION, play: {...edge, "Choir volume": auto.choirIn, "Heartbeat volume": auto.heartIn}},
    {name: "Roll", bars: SECTION, play: {...base, Choir: choir, Bass: bassHold, "Rolling plucks": roll, "Bell strike": strikes, "Wind chimes": chimesFew}},
    {name: "Descent", bars: SECTION, play: {...base, Choir: choir, Bass: bassPulse("Bass (descent)", DESCENT), "Rolling plucks": roll, Flute: fluteA, "Koto tune": kotoA, "Bell strike": strikes, "Wind chimes": chimesMore}},
    {name: "Descent higher", bars: SECTION, play: {...base, Choir: choir, Strings: strings, Bass: bassPulse("Bass (descent 2)", DESCENT), "Rolling plucks": roll, Flute: fluteB, "Far taiko": taikoSoft, "Bell strike": strikes, "Wind chimes": chimesMore}},
    {name: "Breath", bars: SECTION, play: {Drone: base.Drone, Wind: base.Wind, Heartbeat: base.Heartbeat, Choir: choir, Strings: strings, "Rolling plucks": rollSoft, "Bell strike": strikes, Rumble: rumbleStart,
      "Wind chimes": chimesFew, "Choir volume": auto.choirFull, "Strings volume": auto.stringsBreath}},
    {name: "Lift", bars: SECTION, play: {...lift, "Choir volume": auto.choirHold, "Strings volume": auto.stringsLift}},
    {name: "Lift high", bars: SECTION, play: {...lift, "Rolling plucks": rollClimb, "Overtone shimmer": shimmer, Rumble: rumbleStart, "Choir volume": auto.choirHold, "Strings volume": auto.stringsHigh}},
    {name: "Settle", bars: SECTION, play: {...edge, "Choir volume": auto.choirOut, "Heartbeat volume": auto.heartOut}},
  ];
  return project(META, channels, mixer, sections, {Drone: COLOR.drone, Wind: COLOR.wind, Heartbeat: COLOR.heart, Choir: COLOR.choir, Strings: COLOR.strings, "Rising line": COLOR.choir, "Overtone shimmer": COLOR.air,
    Bass: COLOR.bass, "Rolling plucks": COLOR.roll, Flute: COLOR.flute, "Koto tune": COLOR.koto, "Bell strike": COLOR.bell, "Wind chimes": COLOR.chime, "Far taiko": COLOR.taiko, Rumble: COLOR.thunder});
}

export default build;
