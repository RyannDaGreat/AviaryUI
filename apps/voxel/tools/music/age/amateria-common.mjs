/**
 * The shared kit of the two Amateria songs (a dusk island of red pagodas, glass-ball tracks and a storm that never arrives). Both songs
 * use one family of sounds so they feel like one place: a low drone, a wordless choir with a shimmer of overtones above it, a koto-like
 * pluck, a wooden flute with breath, strings, a bell, wind chimes, a soft bass, a hush of wind, and far-off drums (a tom for the slow
 * taiko pulse, a deep kick for a heartbeat, an impact for the thunder). The modes are Japanese pentatonic scales: hirajoshi
 * (root, 2, 3, 7, 8 semitones above it), in D for "Storm Pagoda" and in A for "Glass Wheel".
 *
 * `amateriaKit()` makes every bus and channel; the song files write the notes. Only built-in Penguin Beats voices are used.
 * Original composition for Penguin Voxel, made with Penguin Beats (apps/beats).
 */
import {PALETTE, createEffect, voice, drum, spaces, voiceBus, master, slotNotes, randomSequence, hits, scaleVel, pattern, STEP, BAR, BEAT, PAD_OVERLAP} from "../underground_lib.js";

export {PAD_OVERLAP};

/** Sixteenth-note steps in one 4/4 bar. */
export const STEPS_PER_BAR = BAR / STEP;
const COLOR = {drone: PALETTE[6], choir: PALETTE[5], air: PALETTE[7], koto: PALETTE[2], flute: PALETTE[8], strings: PALETTE[3], bell: PALETTE[4], chime: PALETTE[9], bass: PALETTE[1],
  wind: PALETTE[0], taiko: PALETTE[6], heart: PALETTE[1], thunder: PALETTE[0], roll: PALETTE[2]};
const LEVEL = {drone: 0.45, choir: 0.5, air: 0.45, koto: 0.9, flute: 1, strings: 0.55, bell: 0.8, chime: 0.6, bass: 0.4, wind: 0.3, taiko: 0.6, heart: 0.5, thunder: 0.6, roll: 0.75, reverb: 0.75, echo: 0.4, master: 1};
export const AMATERIA_COLOR = COLOR;
export const AMATERIA_LEVEL = LEVEL;

/**
 * Pure function. A step string of `bars` bars (16 steps each) that is silent except for the bars named in `marks`.
 *
 * Args:
 *     bars (number): length in bars
 *     marks ({[bar: number]: string}): a 16-character step string for a bar index (0 is the first bar); see compose.js `hits`
 *
 * Examples:
 *     >>> barSteps(2, {1: "x...............", })  // "................x..............."
 */
export const barSteps = (bars, marks) => Array.from({length: bars}, (_, bar) => marks[bar] ?? ".".repeat(STEPS_PER_BAR)).join("");

/**
 * Pure function. Sparse wind chimes: for each beat of each bar, with probability `chance`, one note of that bar's tone set at a random
 * sixteenth inside the beat. A seed makes it the same every build.
 *
 * Args:
 *     tonesPerBar (number[][]): MIDI pitches the chimes may use in each bar
 *     options.seed, options.chance (per beat, 0 to 1), options.vel (average velocity), options.dur (ticks)
 *
 * Returns:
 *     {tick, pitch, dur, vel}[] note specs
 *
 * Examples:
 *     >>> scatter([[86, 93]], {seed: 1, chance: 1}).length  // 4 (a chime on every beat of the one bar)
 *     >>> scatter([[86]], {seed: 1, chance: 0}).length      // 0
 */
export function scatter(tonesPerBar, {seed, chance = 0.4, vel = 0.5, dur = 2 * BEAT}) {
  const random = randomSequence(seed);
  return tonesPerBar.flatMap((tones, bar) => Array.from({length: 4}, (_, beat) => beat).flatMap(beat => {
    if (random() >= chance) return [];
    const tick = bar * BAR + beat * BEAT + Math.floor(random() * 4) * STEP;
    return [{tick, pitch: tones[Math.floor(random() * tones.length)], dur, vel: vel * (0.7 + 0.6 * random())}];
  }));
}

/**
 * Pure function. A chord held for each slot, running a little into the next so the chords cross over.
 *
 * Args:
 *     voicings (number[][]): the pitches of each slot
 *     slotBars (number): bars per slot
 *     vel (number)
 *
 * Examples:
 *     >>> chordHolds([[62, 69]], 2, 0.6).map(n => [n.tick, n.pitch, n.dur])  // [[0, 62, 864], [0, 69, 864]]
 */
export const chordHolds = (voicings, slotBars, vel) => slotNotes(voicings, slotBars * BAR, [{tick: 0, dur: slotBars * BAR + PAD_OVERLAP, vel}]);

/**
 * Pure function. The soft hits of a slow taiko: a low tom on the first beat of every other bar and a lighter one on the third.
 *
 * Examples:
 *     >>> taikoPulse(2).length  // 2 hits
 */
export const taikoPulse = bars => hits(barSteps(bars, Object.fromEntries(Array.from({length: Math.ceil(bars / 2)}, (_, k) => [2 * k, "x.......o......."]))));

/** The step string of the low tom that mutters after a thunder impact, inside the one bar the thunder is placed in. */
const ROLL_TOM = "x...g.o.g.......";
/** How much quieter the low tom is than the impact. */
const ROLL_TOM_LEVEL = 0.8;

/**
 * Pure function (apart from ids). A pattern `bars` long with one distant thunder in bar index `bar`: an impact and a low tom muttering after it.
 *
 * Args:
 *     ch: the channels of amateriaKit(); name (string); bars (number); bar (number): 0-based bar of the thunder
 *
 * Examples:
 *     >>> rumble(ch, "Rumble", 8, 5).notes[ch.thunder.id][0].tick  // 1920 (the first beat of the sixth bar)
 */
export const rumble = (ch, name, bars, bar) => pattern(name, bars, COLOR.thunder, [[ch.thunder, hits(barSteps(bars, {[bar]: "X..............."}))],
  [ch.taiko, scaleVel(hits(barSteps(bars, {[bar]: ROLL_TOM})), ROLL_TOM_LEVEL)]]);

/**
 * Pure function (apart from ids). Every bus, channel and send return of the Amateria songs.
 *
 * Args:
 *     options.decay (number): reverb seconds; options.echoTime (string): the echo's note value
 *
 * Returns:
 *     {channels, mixer, bus, ch}: `channels` and `mixer` go to compose.js project(); `bus` and `ch` are the tracks and channels by name
 */
export function amateriaKit({decay = 9, echoTime = "1/4d"} = {}) {
  const space = spaces({decay, time: echoTime, feedback: 0.4, tone: 3200, reverbLevel: LEVEL.reverb, echoLevel: LEVEL.echo});
  const chorus = (rate, depth, mix) => createEffect("chorus", {rate, depth, mix});
  const squash = (threshold, ratio = 3) => createEffect("compressor", {threshold, ratio, attack: 0.03, release: 0.3});
  const bus = {
    drone: voiceBus("Drone", COLOR.drone, space, {volume: LEVEL.drone, lowCut: 30, highCut: 500, reverb: 0.15}),
    choir: voiceBus("Choir", COLOR.choir, space, {volume: LEVEL.choir, pan: -0.1, lowCut: 160, highCut: 7000, effects: [chorus(0.15, 9, 0.45)], reverb: 0.65}),
    air: voiceBus("Overtone shimmer", COLOR.air, space, {volume: LEVEL.air, pan: 0.2, lowCut: 500, highCut: 12000, effects: [chorus(0.1, 10, 0.5)], reverb: 0.8, echo: 0.3}),
    koto: voiceBus("Koto", COLOR.koto, space, {volume: LEVEL.koto, pan: -0.2, lowCut: 150, highCut: 9000, reverb: 0.45, echo: 0.3}),
    flute: voiceBus("Flute", COLOR.flute, space, {volume: LEVEL.flute, pan: 0.1, lowCut: 280, highCut: 9000, effects: [squash(-24)], reverb: 0.55, echo: 0.3}),
    strings: voiceBus("Strings", COLOR.strings, space, {volume: LEVEL.strings, pan: 0.15, lowCut: 160, highCut: 7500, effects: [chorus(0.2, 7, 0.35), squash(-26, 2)], reverb: 0.55}),
    bell: voiceBus("Bell", COLOR.bell, space, {volume: LEVEL.bell, pan: 0.15, lowCut: 400, highCut: 9000, reverb: 0.7, echo: 0.5}),
    chime: voiceBus("Wind chimes", COLOR.chime, space, {volume: LEVEL.chime, pan: 0.3, lowCut: 1200, highCut: 14000, reverb: 0.6, echo: 0.5}),
    bass: voiceBus("Bass", COLOR.bass, space, {volume: LEVEL.bass, lowCut: 28, highCut: 450, effects: [squash(-20)]}),
    wind: voiceBus("Wind", COLOR.wind, space, {volume: LEVEL.wind, pan: -0.15, lowCut: 300, highCut: 7000, reverb: 0.6}),
    taiko: voiceBus("Far drums", COLOR.taiko, space, {volume: LEVEL.taiko, lowCut: 40, highCut: 900, reverb: 0.7}),
    heart: voiceBus("Heartbeat", COLOR.heart, space, {volume: LEVEL.heart, lowCut: 35, highCut: 600, reverb: 0.2}),
    thunder: voiceBus("Thunder", COLOR.thunder, space, {volume: LEVEL.thunder, pan: 0.1, lowCut: 25, highCut: 500, reverb: 0.8}),
    roll: voiceBus("Rolling plucks", COLOR.roll, space, {volume: LEVEL.roll, pan: 0.1, lowCut: 250, highCut: 9000, effects: [squash(-28, 2)], reverb: 0.4, echo: 0.35}),
  };
  const ch = {
    drone: voice("Drone", "drone", bus.drone, {cutoff: 420, sub: 0.1, gain: 0.25}),
    choir: voice("Choir", "choir", bus.choir, {aA: 1.5, aR: 2.5, index2: 1.2, lfoPitch: 5, gain: 0.3}),
    air: voice("Overtone shimmer", "padGlass", bus.air, {osc2Semi: 19, osc2Detune: 7, aA: 2.5, aR: 3, cutoff: 8000, gain: 0.22}),
    koto: voice("Koto", "harp", bus.koto, {ratio2: 2, ratio3: 3, index2: 1.6, index3: 0.8, mD: 0.18, aD: 1.4, aR: 0.5, gain: 0.5}),
    flute: voice("Flute", "flute", bus.flute, {noise: 0.14, lfoPitch: 10, lfoRate: 4.6, aA: 0.14, aR: 0.5, cutoff: 3200, gain: 0.45}),
    strings: voice("Strings", "strings", bus.strings, {aA: 0.9, aR: 1.2, cutoff: 2400, gain: 0.3}),
    bell: voice("Bell", "bell", bus.bell, {gain: 0.35}),
    chime: voice("Wind chimes", "tine", bus.chime, {aD: 1.8, aR: 1, gain: 0.3}),
    bass: voice("Bass", "sub", bus.bass, {mono: false, sub: 0.1, aA: 0.08, aR: 0.4, gain: 0.4}),
    wind: voice("Wind", "wind", bus.wind, {aA: 2.5, aR: 3, gain: 0.3}),
    roll: voice("Rolling plucks", "tine", bus.roll, {ratio2: 5, index2: 1.4, aD: 0.45, mD: 0.1, gain: 0.4}),
    taiko: drum("Far taiko", "tom-low", bus.taiko, {gain: 0.6}),
    taikoHigh: drum("Far taiko (high)", "tom-mid", bus.taiko, {gain: 0.5}),
    heart: drum("Heartbeat", "kick-deep", bus.heart, {gain: 0.6}),
    thunder: drum("Thunder", "impact", bus.thunder, {gain: 0.6}),
  };
  const mixer = [master(LEVEL.master), ...Object.values(bus), space.reverb, space.echo];
  return {channels: Object.values(ch), mixer, bus, ch};
}
