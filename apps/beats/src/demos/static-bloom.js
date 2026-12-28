/**
 * "Static Bloom": instrumental bass music in G minor at 140 BPM, with a half-time feel in the drops (the snare lands on
 * beat 3). A cold intro of a haunted pad, alien noise and a glass-bell motif builds with a riser and a snare roll into
 * the first drop: kick, snare and a growling bass riff over a deep sub; the second half adds a neuro bass answering at the
 * bar ends and a gritty lead. The break swaps the drums for choir and a robot-voice melody; drop 2 brings in other basses
 * (a dirty grime bass through a tempo-synced filter wobble, a distorted FM bass) and a second lead; the last drop piles
 * everything up, adds an offbeat wub and a hoover, and the song fades through the bell motif.
 *
 * Sounds: every melodic and effect voice is a WebSurge (Surge XT) preset, named in its channel; the drums are the built-in kit.
 * Basses: Deep End (sub), Cybersoda's Growl, Altenberg's Neuro, Databroth's Dirty Grime, Distorted FM, Lopyt's Angry Wub, Kuniklo's
 * Hoover. Leads: Scream Lead and Nastyfication. Voice-like textures (the Vocoder category of Surge needs an audio input, which
 * a channel does not have, so robot and talking leads stand in): Damon Armani's RoboTalker and Talky 1 MW. Pads: Semihaunt and
 * Synth Choir O-Ah. Plucks: Fantasy Bell, Wire and Gliss Pluck Distorted. Risers, hits and noise: Filter Buildup, Sizzling Sweep,
 * Damage Dealer and Aliens.
 *
 * Harmony (one bar per chord): drops Gm – Eb – Cm – D (i – VI – iv – V); breaks Eb – Cm – Gm – D.
 */
import {createChannel, createEffect, PALETTE} from "../model/project.js";
import {
  BAR, STEP, pitch, chord, voiceLead, hits, melody, arpeggio, humanize, shift, transpose, scaleVel, joinBars, snareRoll,
  pattern, param, automation, insert, masterTrack, rest, place, arrange, buildProject,
} from "./compose.js";

export const BPM = 140;

/** Section lengths in bars. */
const INTRO = 8, BUILD_A = 8, DROP = 16, BREAK = 8, BUILD_B = 4, OUTRO = 8, END = 1;
/** Bars of the snare roll and of the riser before a drop. */
const ROLL_BARS = 2, RISER_BARS = 2;
/** Bars of one pass of the four-chord loop, and of one bass or lead pattern (two passes). */
const LOOP = 4, PHRASE = 8;

const COLOR = {kick: PALETTE[0], snare: PALETTE[1], hats: PALETTE[2], fx: PALETTE[9], sub: PALETTE[6], bass: PALETTE[7], dirty: PALETTE[3], lead: PALETTE[8],
  talk: PALETTE[10], pad: PALETTE[5], pluck: PALETTE[4], auto: PALETTE[1]};

/** Chords, one per bar (G minor): the drops' loop, and the breaks' loop. */
const DROP_CHORDS = [["G4", "min"], ["Eb4", "maj"], ["C4", "min"], ["D4", "maj"]].map(([root, quality]) => chord(root, quality));
const BREAK_CHORDS = [["Eb4", "maj"], ["C4", "min"], ["G4", "min"], ["D4", "maj"]].map(([root, quality]) => chord(root, quality));
/** The bass roots (MIDI) of the drop loop: G, Eb, C, D, two octaves below middle. */
const DROP_ROOTS = ["G2", "Eb2", "C2", "D2"].map(pitch);
/** Registers (MIDI) the pads and the arpeggio are voiced around. */
const PAD_CENTER = pitch("B4"), ARP_CENTER = pitch("D5"), BELL_CENTER = pitch("C6");
/** Velocity factor of the pad under the drops, so it stays behind the basses. */
const PAD_SOFTNESS = 0.6;
/** Semitones in an octave, and in a fifth: the bass riffs jump by them. */
const OCTAVE = 12;

/**
 * The bass riffs: "OFFSET:steps" plays the bar's root plus OFFSET semitones for that many sixteenths, "-:steps" rests. One text per bar;
 * a fill replaces the last bar of each pass.
 */
const RIFF = {
  growl: "0:6 0:2 -:2 12:2 0:2 -:2", growlFillA: "0:2 0:2 -:2 0:2 -:2 12:2 10:2 7:2", growlFillB: "0:6 0:2 -:2 12:2 12:1 10:1 7:1 -:1",
  dirty: "0:3 -:1 0:2 -:2 7:2 5:2 0:4", dirtyFill: "0:2 0:2 0:2 -:2 7:2 5:2 3:2 0:2",
  stutter: "12:1 -:1 12:1 -:1 12:2 10:2 -:2 7:2 5:2 3:2", stutterFill: "12:2 12:2 10:2 10:2 7:2 7:2 5:2 3:2",
  wub: "-:2 0:2 -:2 0:2 -:2 0:2 -:2 0:2",
  neuro: "-:8 0:1 0:1 -:1 0:1 12:2 7:2", neuroRest: "-:16",
  sub: "0:14 -:2", hoover: "12:14 -:2",
};

/** The gritty lead riff over Gm – Eb – Cm – D, eight bars: a call, then a higher answer. */
const LEAD_RIFF = joinBars([
  "G5:2 -:1 G5:1 Bb5:2 -:2 D6:2 -:1 D6:1 C6:4", "Bb5:2 -:1 Bb5:1 Eb6:2 -:2 G6:2 -:1 F6:1 Eb6:4", "C6:2 -:1 C6:1 Eb6:2 -:2 G6:2 -:1 F6:1 Eb6:2 D6:2", "D6:2 -:1 D6:1 F#6:2 -:2 A6:2 -:1 G6:1 F#6:2 D6:2",
  "G6:3 -:1 D6:3 -:1 Bb5:3 -:1 D6:4", "Eb6:3 -:1 Bb5:3 -:1 G5:3 -:1 Bb5:4", "Eb6:3 -:1 C6:3 -:1 G5:3 -:1 C6:4", "F#6:2 A6:2 D6:2 F#6:2 A6:2 F#6:2 D6:4",
]);
/** The robot-voice melody over Eb – Cm – Gm – D: long notes, one bar each. */
const TALK_TUNE = joinBars(["G5:6 Bb5:2 G5:4 Eb5:4", "C6:6 Eb6:2 D6:4 C6:4", "Bb5:6 D6:2 C6:4 Bb5:4", "A5:8 F#5:4 A5:4"]);

/** The loudness compressor of the master: gentler than the default, so the quiet sections stay clearly quieter than the drops. */
const GENTLE_LOUDNESS = {threshold: -22, ratio: 2, makeup: 12};
/** The filter wobble of the dirty bass: tempo-synced rate, depth in octaves and the cutoff (Hz) it swings around. */
const WOBBLE_SYNC = "1/8", WOBBLE_DEPTH = 1.4, WOBBLE_CUTOFF = 2200;

/** Mixer volumes: the gain staging of the whole song in one place. */
const LEVEL = {
  kick: 0.7, snare: 0.55, hats: 0.35, fx: 0.5, sub: 1.1, bass: 0.7, dirty: 0.6, lead: 0.5, talk: 0.45, pad: 0.55, choir: 0.5, bell: 0.5, pluck: 0.45, riser: 0.5, sizzle: 0.45,
  hit: 0.5, texture: 0.4, reverb: 0.6, delay: 0.5, master: 0.5,
};

/**
 * Pure function. Note specs from riff text: "OFFSET:steps" plays `root` + OFFSET semitones for that many steps, "-:steps" is a rest.
 *
 * Args:
 *     text (string): e.g. "0:6 -:2 12:4"
 *     root (number): MIDI pitch of the bar's root
 *     options.gate, options.vel: sounding fraction of each length, velocity
 *
 * Examples:
 *     >>> riff("0:6 -:2 12:4", 31).map(n => [n.tick, n.pitch, n.dur])  // [[0, 31, 130], [192, 43, 86]]
 */
function riff(text, root, {gate = 0.9, vel = 0.85} = {}) {
  const notes = [];
  let tick = 0;
  for (const token of text.trim().split(/\s+/)) {
    const [offset, steps] = token.split(":");
    const length = Number(steps) * STEP;
    if (offset !== "-") notes.push({tick, pitch: root + Number(offset), dur: Math.round(length * gate), vel});
    tick += length;
  }
  return notes;
}

/**
 * Pure function. Eight bars of a riff: bar `i` plays `texts[i]` on `roots[i % roots.length]`.
 *
 * Examples:
 *     >>> riffBars(["0:16", "0:16"], [31, 27]).map(n => [n.tick, n.pitch])  // [[0, 31], [384, 27]]
 */
function riffBars(texts, roots, options) {
  return texts.flatMap((text, bar) => shift(riff(text, roots[bar % roots.length], options), bar * BAR));
}

/** The eight riff texts of a pattern: `riffText` everywhere except the last bar of each pass, which plays the given fills. */
const withFills = (riffText, fillA, fillB = fillA) => Array.from({length: PHRASE}, (_, bar) => bar === LOOP - 1 ? fillA : bar === PHRASE - 1 ? fillB : riffText);

/**
 * Pure function (apart from ids). The whole song as a project.
 *
 * Examples:
 *     >>> build().bpm  // 140
 */
export function build() {
  const reverb = insert("Reverb", COLOR.fx, [createEffect("eq", {lowCut: 250, highCut: 9000}), createEffect("reverb", {decay: 3.2, predelay: 0.03, damping: 6500, mix: 1})], {volume: LEVEL.reverb});
  const delay = insert("Delay", COLOR.fx, [createEffect("delay", {time: "1/8d", feedback: 0.4, tone: 4200, mix: 1}), createEffect("eq", {lowCut: 350})], {volume: LEVEL.delay});
  const kickBus = insert("Kick", COLOR.kick, [createEffect("eq", {lowCut: 28, lowGain: 2, lowFreq: 65, midGain: -3, midFreq: 350, midQ: 1.2})], {volume: LEVEL.kick});
  const snareBus = insert("Snare", COLOR.snare, [createEffect("eq", {lowCut: 180})], {volume: LEVEL.snare, sends: [[reverb, 0.22]]});
  const hatBus = insert("Hats", COLOR.hats, [createEffect("eq", {lowCut: 600, highGain: 2})], {volume: LEVEL.hats, pan: 0.1, sends: [[reverb, 0.07]]});
  const fxBus = insert("FX", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.fx, sends: [[reverb, 0.3]]});
  const pump = (threshold = -30, release = 0.16) => createEffect("compressor", {threshold, ratio: 8, attack: 0.002, release, knee: 3, sidechain: kickBus.id});
  const subBus = insert("Sub", COLOR.sub, [createEffect("eq", {lowCut: 26, highCut: 450}), pump(-24, 0.12)], {volume: LEVEL.sub});
  const bassBus = insert("Bass", COLOR.bass, [createEffect("eq", {lowCut: 40}), createEffect("distortion", {mode: "soft", drive: 0.25, mix: 0.3}), pump(-20, 0.1)], {volume: LEVEL.bass});
  const wobble = createEffect("filter", {filterType: "lowpass", cutoff: 20000, resonance: 3, lfoSync: WOBBLE_SYNC, lfoDepth: 0, mix: 1});
  const dirtyBus = insert("Dirty bass", COLOR.dirty, [createEffect("eq", {lowCut: 40}), wobble, pump(-20, 0.1)], {volume: LEVEL.dirty, sends: [[reverb, 0.08]]});
  const leadBus = insert("Lead", COLOR.lead, [createEffect("eq", {lowCut: 260, highGain: 1}), pump(-26)], {volume: LEVEL.lead, pan: -0.1, sends: [[delay, 0.25], [reverb, 0.2]]});
  const talkBus = insert("Talk", COLOR.talk, [createEffect("eq", {lowCut: 250, highCut: 9000})], {volume: LEVEL.talk, pan: 0.15, sends: [[delay, 0.3], [reverb, 0.35]]});
  const padBus = insert("Pad", COLOR.pad, [createEffect("eq", {lowCut: 160}), createEffect("chorus", {rate: 0.3, depth: 6, mix: 0.4}), pump(-34, 0.2)], {volume: LEVEL.pad, sends: [[reverb, 0.4]]});
  const choirBus = insert("Choir", COLOR.pad, [createEffect("eq", {lowCut: 200}), pump(-34, 0.2)], {volume: LEVEL.choir, sends: [[reverb, 0.5]]});
  const bellBus = insert("Bell", COLOR.pluck, [createEffect("eq", {lowCut: 350, highCut: 10000})], {volume: LEVEL.bell, pan: 0.25, sends: [[delay, 0.35], [reverb, 0.4]]});
  const pluckBus = insert("Pluck", COLOR.pluck, [createEffect("eq", {lowCut: 300}), pump(-34)], {volume: LEVEL.pluck, pan: -0.2, sends: [[delay, 0.4], [reverb, 0.2]]});
  const riserBus = insert("Riser", COLOR.fx, [createEffect("eq", {lowCut: 100})], {volume: LEVEL.riser, sends: [[reverb, 0.3]]});
  const sizzleBus = insert("Sizzle", COLOR.fx, [createEffect("eq", {lowCut: 800})], {volume: 0, sends: [[reverb, 0.3]]});
  const hitBus = insert("Hit", COLOR.fx, [createEffect("eq", {lowCut: 60})], {volume: LEVEL.hit, sends: [[reverb, 0.4]]});
  const textureBus = insert("Texture", COLOR.fx, [createEffect("eq", {lowCut: 200, highCut: 8000})], {volume: LEVEL.texture, pan: -0.2, sends: [[reverb, 0.5]]});
  const master = masterTrack([
    createEffect("eq", {lowCut: 25}),
    createEffect("compressor", {threshold: -10, ratio: 2, attack: 0.02, release: 0.25, knee: 6}),
    createEffect("compressor", {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0}),
  ], LEVEL.master, GENTLE_LOUDNESS);
  const mixer = [master, kickBus, snareBus, hatBus, fxBus, subBus, bassBus, dirtyBus, leadBus, talkBus, padBus, choirBus, bellBus, pluckBus, riserBus, sizzleBus, hitBus, textureBus, reverb, delay];

  const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});
  const kick = drum("Kick", "kick-punch", kickBus);
  const kickLow = drum("Kick low", "kick-deep", kickBus);
  const snare = drum("Snare", "snare-fat", snareBus);
  const clap = drum("Clap", "clap", snareBus);
  const rim = drum("Rim", "rim", snareBus);
  const hat = drum("Closed hat", "hat-closed", hatBus);
  const openHat = drum("Open hat", "hat-open", hatBus);
  const shaker = drum("Shaker", "shaker", hatBus);
  const tom = drum("Tom", "tom-low", snareBus);
  const crash = drum("Crash", "crash", fxBus);
  const impact = drum("Impact", "impact", fxBus);
  const reverseCrash = drum("Reverse crash", "reverse-crash", fxBus);
  const surge = (name, patch, bus, gain = 0.8) => createChannel(name, "websurge", {patch, gain}, {color: bus.color, mixer: bus.id});
  const sub = surge("Sub: Deep End", "Factory/Basses/Deep End", subBus, 0.7);
  const growl = surge("Bass: Growl", "Cybersoda/Basses/Growl", bassBus, 0.5);
  const neuro = surge("Bass: Neuro", "Altenberg/Basses/Neuro", bassBus, 0.7);
  const fmBass = surge("Bass: Distorted FM", "Factory/Basses/Distorted FM", bassBus, 0.7);
  const hoover = surge("Bass: Hoover", "Kuniklo/Basses/Hoover", bassBus, 0.6);
  const dirty = surge("Bass: Dirty Grime", "Databroth/Basses/Dirty Grime", dirtyBus, 0.45);
  const wub = surge("Bass: Angry Wub", "Lopyt/Bass/Angry Wub", dirtyBus, 0.8);
  const scream = surge("Lead: Scream Lead", "Factory/Leads/Scream Lead", leadBus, 0.35);
  const nasty = surge("Lead: Nastyfication", "Factory/Leads/Nastyfication", leadBus, 0.8);
  const robot = surge("Talk: RoboTalker", "Damon Armani/Leads/RoboTalker", talkBus, 0.7);
  const talky = surge("Talk: Talky 1 MW", "Factory/Leads/Talky 1 MW", talkBus, 0.8);
  const pad = surge("Pad: Semihaunt", "Factory/Pads/Semihaunt", padBus, 0.9);
  const choir = surge("Pad: Synth Choir O-Ah", "Factory/Pads/Synth Choir MW O-Ah", choirBus, 0.9);
  const bell = surge("Bell: Fantasy Bell", "Factory/Plucks/Fantasy Bell", bellBus, 1);
  const wire = surge("Pluck: Wire", "Factory/Plucks/Wire", pluckBus, 0.8);
  const gliss = surge("Pluck: Gliss Pluck Distorted", "Factory/Plucks/Gliss Pluck Distorted", pluckBus, 0.7);
  const riser = surge("FX: Filter Buildup", "Factory/Sequences/Filter Buildup", riserBus);
  const sizzle = surge("FX: Sizzling Sweep", "Factory/Polysynths/Sizzling Sweep", sizzleBus);
  const hit = surge("FX: Damage Dealer", "Factory/FX/Damage Dealer", hitBus);
  const aliens = surge("FX: Aliens", "Factory/FX/Aliens", textureBus);
  const channels = [kick, kickLow, snare, clap, rim, hat, openHat, shaker, tom, crash, impact, reverseCrash, sub, growl, neuro, fmBass, hoover, dirty, wub, scream, nasty, robot, talky,
    pad, choir, bell, wire, gliss, riser, sizzle, hit, aliens];

  // Drums: half-time in the drops (kick on 1 and off-beat pushes, snare on 3)
  const halfKick = [[kick, humanize(hits("x.....o...x....."), {seed: 1, vel: 0.03})], [kickLow, hits("x.....o...x.....", {dur: 2 * STEP})]];
  const halfSnare = [[snare, hits("........x.......")], [clap, hits("........o.......")], [rim, humanize(hits("...o.......o...."), {seed: 2, vel: 0.05})]];
  const halfHats = [[hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 3, vel: 0.06})], [openHat, humanize(hits("......o.......o."), {seed: 4, vel: 0.05})]];
  const beatDrop = pattern("Beat (drop)", 1, COLOR.kick, [...halfKick, ...halfSnare, ...halfHats]);
  const beatDropBusy = pattern("Beat (drop, busy)", 1, COLOR.kick, [...halfKick, ...halfSnare, [hat, humanize(hits("xgxgxgxgxgxgxgxg"), {seed: 5, vel: 0.06})],
    [openHat, humanize(hits("......o.......o."), {seed: 6, vel: 0.05})], [shaker, humanize(hits("gogogogogogogogo"), {seed: 7})]]);
  const beatBuild = pattern("Beat (build)", 1, COLOR.kick, [[kick, humanize(hits("x...x...x...x..."), {seed: 8, vel: 0.03})], [hat, humanize(hits("..x...x...x...x."), {seed: 9, vel: 0.05})], [clap, hits("........x.......")]]);
  const beatBreak = pattern("Beat (break)", 1, COLOR.hats, [[shaker, humanize(hits("g.o.g.o.g.o.g.o."), {seed: 10})], [rim, humanize(hits("......o.......o."), {seed: 11, vel: 0.05})]]);
  const beatIntro = pattern("Beat (intro)", 1, COLOR.hats, [[hat, humanize(hits("..x...x...x...x."), {seed: 12, vel: 0.05})], [shaker, humanize(hits("g.g.g.g.g.g.g.g."), {seed: 13})]]);
  const beatOutro = pattern("Beat (outro)", 1, COLOR.kick, [...halfKick, [snare, hits("........x.......")], [hat, humanize(hits("x.x.x.x.x.x.x.x."), {seed: 14, vel: 0.06})]]);
  const fill = pattern("Tom fill", 1, COLOR.snare, [[tom, hits("x.x.x.x.x.x.xxxx")], [snare, hits("..............xx")]]);
  const roll = pattern("Snare roll", ROLL_BARS, COLOR.snare, [[snare, snareRoll(ROLL_BARS)]]);
  const bigRoll = pattern("Snare roll (long)", BUILD_B, COLOR.snare, [[snare, snareRoll(BUILD_B)]]);
  const crashHit = pattern("Crash + impact", 1, COLOR.fx, [[crash, hits("X")], [impact, hits("x")]]);
  const reverseHit = pattern("Reverse crash", RISER_BARS, COLOR.fx, [[reverseCrash, hits("x", {offset: (RISER_BARS - 1) * BAR})]]);
  const kickEnd = pattern("Kick end", 1, COLOR.kick, [[kick, hits("X")], [kickLow, hits("X")], [crash, hits("X")]]);

  // Basses: one pattern per riff, eight bars each (the riffs follow the drop loop's roots)
  const bassPart = (name, channel, texts, color = COLOR.bass, seed = 20) => pattern(name, PHRASE, color, [[channel, humanize(riffBars(texts, DROP_ROOTS), {seed, vel: 0.04})]]);
  const everyBar = text => Array.from({length: PHRASE}, () => text);
  const subPart = pattern("Sub", PHRASE, COLOR.sub, [[sub, riffBars(everyBar(RIFF.sub), DROP_ROOTS, {vel: 0.85})]]);
  const growlA = bassPart("Growl riff", growl, withFills(RIFF.growl, RIFF.growlFillA, RIFF.growlFillB), COLOR.bass, 21);
  const neuroFills = bassPart("Neuro fills", neuro, Array.from({length: PHRASE}, (_, bar) => bar === LOOP - 1 || bar === PHRASE - 1 ? RIFF.neuro : RIFF.neuroRest), COLOR.bass, 22);
  const dirtyB = bassPart("Dirty riff", dirty, withFills(RIFF.dirty, RIFF.dirtyFill), COLOR.dirty, 23);
  const fmStutter = bassPart("FM stutter", fmBass, withFills(RIFF.stutter, RIFF.stutterFill), COLOR.bass, 24);
  const wubOffbeat = bassPart("Wub", wub, everyBar(RIFF.wub), COLOR.dirty, 25);
  const hooverHeld = pattern("Hoover", PHRASE, COLOR.bass, [[hoover, riffBars(everyBar(RIFF.hoover), DROP_ROOTS, {vel: 0.75})]]);
  const subOutro = pattern("Sub (outro)", PHRASE, COLOR.sub, [[sub, riffBars(everyBar(RIFF.sub), DROP_ROOTS, {vel: 0.75})]]);

  // Leads, voices, plucks, pads
  const leadScream = pattern("Lead riff", PHRASE, COLOR.lead, [[scream, humanize(melody(LEAD_RIFF, {gate: 0.85}), {seed: 30, vel: 0.05})]]);
  const leadNasty = pattern("Lead riff (second lead)", PHRASE, COLOR.lead, [[nasty, humanize(melody(LEAD_RIFF, {gate: 0.85, vel: 0.75}), {seed: 31, vel: 0.05})]]);
  const leadNastyHigh = pattern("Lead riff (octave up)", PHRASE, COLOR.lead, [[nasty, humanize(transpose(melody(LEAD_RIFF, {gate: 0.85, vel: 0.7}), OCTAVE), {seed: 32, vel: 0.05})]]);
  const talkLine = text => melody(`${text} ${text}`, {gate: 0.95, vel: 0.75});
  const talkRobot = pattern("Robot melody", PHRASE, COLOR.talk, [[robot, talkLine(TALK_TUNE)]]);
  const talkTalky = pattern("Talky melody", PHRASE, COLOR.talk, [[talky, talkLine(TALK_TUNE)]]);
  const held = [{tick: 0, dur: BAR - 6, vel: 0.7}];
  const sustained = (chords, centre) => voiceLead(chords, centre).flatMap((tones, bar) => tones.map(tone => ({...held[0], tick: bar * BAR, pitch: tone})));
  const twice = notes => [...notes, ...shift(notes, LOOP * BAR)];
  const padDrop = pattern("Pad (drop)", PHRASE, COLOR.pad, [[pad, twice(sustained(DROP_CHORDS, PAD_CENTER))]]);
  const padSoft = pattern("Pad (drop, soft)", PHRASE, COLOR.pad, [[pad, scaleVel(twice(sustained(DROP_CHORDS, PAD_CENTER)), PAD_SOFTNESS)]]);
  const padBreak = pattern("Pad (break)", PHRASE, COLOR.pad, [[pad, twice(sustained(BREAK_CHORDS, PAD_CENTER))]]);
  const choirBreak = pattern("Choir (break)", PHRASE, COLOR.pad, [[choir, twice(sustained(BREAK_CHORDS, PAD_CENTER))]]);
  const padEnd = pattern("Pad (end)", 1, COLOR.pad, [[pad, chord("G4", "madd9").map(tone => ({tick: 0, pitch: tone, dur: BAR, vel: 0.7}))]]);
  /** Bell eighths over a four-chord loop, twice: root, third, fifth, third and back. */
  const bellOrder = [0, 1, 2, 1, 0, 1, 2, 2];
  const bellOver = (name, chords, octaves, vel, seed) => pattern(name, PHRASE, COLOR.pluck, [[bell, humanize(twice(transpose(arpeggio(voiceLead(chords, BELL_CENTER), BAR,
    {stepTicks: STEP * 2, order: bellOrder, vel, gate: 0.9}), OCTAVE * octaves)), {seed, vel: 0.05})]]);
  const bellDrop = bellOver("Bell (drop)", DROP_CHORDS, 0, 0.7, 33), bellDropHigh = bellOver("Bell (drop, octave up)", DROP_CHORDS, 1, 0.55, 34), bellBreak = bellOver("Bell (break)", BREAK_CHORDS, 0, 0.7, 35);
  const arpOrder = [0, 1, 2, 3, 4, 3, 2, 1];
  const wireBuild = pattern("Wire arpeggio", LOOP, COLOR.pluck, [[wire, humanize(arpeggio(voiceLead(DROP_CHORDS, ARP_CENTER), BAR, {stepTicks: STEP, order: arpOrder, octaves: 2, vel: 0.75}), {seed: 36, vel: 0.05})]]);
  const glissOver = (name, chords, seed) => pattern(name, LOOP, COLOR.pluck, [[gliss, humanize(arpeggio(voiceLead(chords, ARP_CENTER), BAR, {stepTicks: STEP * 2, order: "updown", octaves: 2, vel: 0.7}), {seed, vel: 0.05})]]);
  const glissBreak = glissOver("Gliss arpeggio (break)", BREAK_CHORDS, 37), glissDrop = glissOver("Gliss arpeggio (outro)", DROP_CHORDS, 38);

  // Effects
  const longNote = (name, bars, channel, note, vel = 0.8) => pattern(name, bars, COLOR.fx, [[channel, [{tick: 0, dur: bars * BAR - STEP, vel, pitch: note}]]]);
  const riseBuildA = longNote("Riser (build 1)", BUILD_A, riser, pitch("G4")), riseBuildB = longNote("Riser (build 2)", BUILD_B, riser, pitch("G4"));
  const riseIntro = longNote("Riser (intro)", LOOP, riser, pitch("G4"), 0.6), riseBreak = longNote("Riser (break)", RISER_BARS, riser, pitch("G4"), 0.6);
  const sizzleA = longNote("Sizzle (build 1)", LOOP, sizzle, pitch("G5")), sizzleB = longNote("Sizzle (build 2)", BUILD_B, sizzle, pitch("G5"));
  const aliensIntro = longNote("Aliens (intro)", INTRO, aliens, pitch("G3"), 0.7), aliensBreak = longNote("Aliens (break)", BREAK, aliens, pitch("G3"), 0.7);
  const boom = longNote("Hit", 1, hit, pitch("G3"), 0.9);
  const hitEnd = pattern("Hit (end)", 1, COLOR.fx, [[hit, [{tick: 0, dur: BAR, vel: 0.9, pitch: pitch("G3")}]], [impact, hits("x")]]);

  // Automation (WebSurge cutoff and resonance are 0..1 knobs; 0.5 means "the preset's own value")
  const sweep = (name, ref, from, to, bars) => automation(name, COLOR.auto, ref, [[0, from], [bars * BAR, to]]);
  const padOpen = sweep("Pad cutoff (intro)", param(pad, "cutoff"), 0.05, 0.8, INTRO), padClose = sweep("Pad cutoff (outro)", param(pad, "cutoff"), 0.8, 0.05, OUTRO);
  const bellOpen = sweep("Bell cutoff (intro)", param(bell, "cutoff"), 0.1, 0.9, INTRO / 2);
  const wireRise = sweep("Wire cutoff (build)", param(wire, "cutoff"), 0.1, 0.8, LOOP);
  const growlResonance = sweep("Growl resonance (build)", param(growl, "resonance"), 0.1, 0.9, BUILD_A);
  const leadOpen = sweep("Lead cutoff (drop)", param(scream, "cutoff"), 0.3, 0.9, PHRASE);
  const neuroOpenHalf = sweep("Neuro cutoff (half drop)", param(neuro, "cutoff"), 0.2, 0.9, PHRASE), neuroOpenFull = sweep("Neuro cutoff (drop)", param(neuro, "cutoff"), 0.2, 0.9, DROP);
  const robotOpen = sweep("Robot cutoff (break)", param(robot, "cutoff"), 0.2, 0.9, BREAK);
  const wobbleDepth = automation("Wobble depth (drop)", COLOR.auto, param(dirtyBus, "lfoDepth", wobble), [[0, WOBBLE_DEPTH], [(DROP - 2) * BAR, WOBBLE_DEPTH], [DROP * BAR, 0]]);
  const wobbleCutoff = automation("Wobble cutoff (drop)", COLOR.auto, param(dirtyBus, "cutoff", wobble), [[0, WOBBLE_CUTOFF], [(DROP - 2) * BAR, WOBBLE_CUTOFF], [DROP * BAR, 20000]]);
  const sizzleSwellA = sweep("Sizzle volume (build 1)", param(sizzleBus, "volume"), 0, LEVEL.sizzle, LOOP), sizzleSwellB = sweep("Sizzle volume (build 2)", param(sizzleBus, "volume"), 0, LEVEL.sizzle, BUILD_B);
  const textureSwell = sweep("Texture volume (intro)", param(textureBus, "volume"), 0, LEVEL.texture, INTRO);

  const rows = [["Kick", COLOR.kick], ["Beat", COLOR.hats], ["Fills", COLOR.snare], ["FX", COLOR.fx], ["Hit", COLOR.fx], ["Riser", COLOR.fx], ["Sizzle", COLOR.fx], ["Texture", COLOR.fx],
    ["Sub", COLOR.sub], ["Growl", COLOR.bass], ["Neuro", COLOR.bass], ["FM bass", COLOR.bass], ["Hoover", COLOR.bass], ["Dirty bass", COLOR.dirty], ["Wub", COLOR.dirty],
    ["Lead", COLOR.lead], ["Lead 2", COLOR.lead], ["Talk", COLOR.talk], ["Pad", COLOR.pad], ["Choir", COLOR.pad], ["Bell", COLOR.pluck], ["Wire", COLOR.pluck], ["Gliss", COLOR.pluck],
    ["Pad cutoff", COLOR.auto], ["Bell cutoff", COLOR.auto], ["Wire cutoff", COLOR.auto], ["Growl resonance", COLOR.auto], ["Lead cutoff", COLOR.auto], ["Neuro cutoff", COLOR.auto], ["Robot cutoff", COLOR.auto],
    ["Wobble depth", COLOR.auto], ["Wobble cutoff", COLOR.auto], ["Sizzle volume", COLOR.auto], ["Texture volume", COLOR.auto]].map(([name, color]) => ({name, color}));
  const endOf = (bars, item) => [rest(bars - 1), item];
  const lastHalf = (item, bars) => [rest(bars / 2), place(item, bars / 2)];
  const dropHits = [crashHit, rest(PHRASE - 1), crashHit];
  const buildFinish = bars => ({Fills: [rest(bars - ROLL_BARS), roll], FX: [rest(bars - RISER_BARS), reverseHit]});
  const sections = [
    {name: "Intro", bars: INTRO, play: {Pad: padDrop, "Pad cutoff": padOpen, Texture: aliensIntro, "Texture volume": textureSwell, Bell: lastHalf(bellDrop, INTRO), "Bell cutoff": [rest(INTRO / 2), place(bellOpen, INTRO / 2)],
      Beat: lastHalf(beatIntro, INTRO), Riser: [rest(INTRO - LOOP), riseIntro], FX: [crashHit, rest(INTRO - 1 - RISER_BARS), reverseHit]}},
    {name: "Build 1", bars: BUILD_A, play: {Kick: [place(beatBuild, BUILD_A - ROLL_BARS)], Pad: padDrop, Bell: bellDrop, Wire: [rest(LOOP), wireBuild], "Wire cutoff": [rest(LOOP), place(wireRise, LOOP)], Riser: riseBuildA,
      "Growl resonance": growlResonance, Sizzle: [rest(LOOP), sizzleA], "Sizzle volume": [rest(LOOP), place(sizzleSwellA, LOOP)], ...buildFinish(BUILD_A)}},
    {name: "Drop 1", bars: DROP, play: {Kick: beatDrop, Fills: endOf(DROP, fill), FX: dropHits, Hit: [boom], Sub: subPart, Growl: growlA, Neuro: lastHalf(neuroFills, DROP), "Neuro cutoff": [rest(PHRASE), place(neuroOpenHalf, PHRASE)],
      Lead: lastHalf(leadScream, DROP), "Lead cutoff": [rest(PHRASE), place(leadOpen, PHRASE)], Pad: padSoft, Bell: lastHalf(bellDropHigh, DROP)}},
    {name: "Break 1", bars: BREAK, play: {Beat: beatBreak, Pad: padBreak, Choir: choirBreak, Talk: talkRobot, "Robot cutoff": robotOpen, Texture: aliensBreak, Bell: bellBreak, FX: [crashHit],
      Riser: [rest(BREAK - RISER_BARS), riseBreak]}},
    {name: "Build 2", bars: BUILD_B, play: {Kick: [place(beatBuild, BUILD_B - 1)], Pad: padDrop, Wire: wireBuild, "Wire cutoff": wireRise, Riser: riseBuildB, Sizzle: sizzleB, "Sizzle volume": sizzleSwellB,
      Fills: bigRoll, FX: [rest(BUILD_B - RISER_BARS), reverseHit]}},
    {name: "Drop 2", bars: DROP, play: {Kick: beatDropBusy, Fills: endOf(DROP, fill), FX: dropHits, Hit: [boom], Sub: subPart, "Dirty bass": dirtyB, "FM bass": fmStutter, Neuro: neuroFills, "Neuro cutoff": neuroOpenFull,
      Wub: lastHalf(wubOffbeat, DROP), Lead: lastHalf(leadScream, DROP), "Lead 2": leadNasty, "Lead cutoff": [rest(PHRASE), place(leadOpen, PHRASE)], "Wobble depth": wobbleDepth, "Wobble cutoff": wobbleCutoff, Pad: padSoft, Bell: bellDropHigh}},
    {name: "Break 2", bars: BREAK, play: {Beat: beatBreak, Pad: padBreak, Choir: choirBreak, Talk: talkTalky, Gliss: glissBreak, Bell: bellBreak, FX: [crashHit], Texture: aliensBreak,
      Riser: [rest(BREAK - RISER_BARS), riseBreak]}},
    {name: "Build 3", bars: BUILD_B, play: {Kick: [place(beatBuild, BUILD_B - 1)], Pad: padDrop, Wire: wireBuild, "Wire cutoff": wireRise, Riser: riseBuildB, Sizzle: sizzleB, "Sizzle volume": sizzleSwellB,
      Fills: bigRoll, FX: [rest(BUILD_B - RISER_BARS), reverseHit]}},
    {name: "Drop 3", bars: DROP, play: {Kick: beatDropBusy, Fills: endOf(DROP, fill), FX: dropHits, Hit: [boom], Sub: subPart, Growl: growlA, "Dirty bass": lastHalf(dirtyB, DROP), "FM bass": [place(fmStutter, PHRASE)],
      Neuro: neuroFills, "Neuro cutoff": neuroOpenFull, Wub: lastHalf(wubOffbeat, DROP), Hoover: lastHalf(hooverHeld, DROP), Lead: leadScream, "Lead cutoff": [place(leadOpen, PHRASE), place(leadOpen, PHRASE)],
      "Lead 2": lastHalf(leadNastyHigh, DROP), "Wobble depth": wobbleDepth, "Wobble cutoff": wobbleCutoff, Pad: padSoft, Bell: bellDropHigh}},
    {name: "Outro", bars: OUTRO, play: {Kick: [place(beatOutro, OUTRO / 2)], Sub: [place(subOutro, OUTRO / 2)], Pad: padDrop, "Pad cutoff": padClose, Bell: bellDrop, Gliss: glissDrop, FX: [crashHit]}},
    {name: "End", bars: END, play: {Kick: kickEnd, Pad: padEnd, Hit: hitEnd}},
  ];
  return buildProject({name: "Static Bloom", bpm: BPM, swing: 0, channels, mixer, arrangement: arrange(sections, rows)});
}
