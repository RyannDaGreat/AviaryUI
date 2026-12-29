/**
 * Pure builders for the Voxel song importer: a list of timed notes (the game's own performance, in seconds) becomes a Beats project,
 * and any project is made deterministic and small for storage (`stableProject`). No file access, no game imports.
 */
import {PRESETS} from "../../src/audio/presets.js";
import {INSTRUMENTS, defaults} from "../../src/model/specs.js";
import {PPQ, barTicks} from "../../src/model/time.js";
import {FORMAT, VERSION, MASTER, PALETTE, createChannel, createMixerTrack, createEffect, createPattern, createNote, uid} from "../../src/model/project.js";

/** Velocities in a Beats note are in (0, 1] (project.js); a louder game note is held at 1, the quietest at the smallest step Beats stores. */
const VEL_MIN = 0.001, VEL_MAX = 1;
/** Reverb send when the game's stem sets no `wet`, and the reverb insert's own level. */
const DEFAULT_SEND = 0.15, REVERB_LEVEL = 0.5, REVERB_DECAY = 2.8;
/** The drum pitch a Beats sampler channel plays at (compose.js DRUM_PITCH). */
const DRUM_PITCH = 60;
/** Velocities are stored to three decimals, like the demo songs. */
const VEL_STEPS = 1000;

/**
 * The closest Beats instrument for each voice of the game's music palette (`apps/voxel/src/game/music/voices.js`). `preset` names a Beats
 * preset (audio/presets.js); `params` overrides it or, without a preset, replaces the instrument's defaults. `drum` voices are samplers.
 * Every voice here is a stand-in made of Beats instruments, not the game's own synthesis, so a song sounds like itself but not identical.
 */
export const VOICE_MAP = {
  keys: {label: "Felt piano", type: "synth", preset: "Soft keys"},
  pluck: {label: "Pluck", type: "synth", preset: "Pluck"},
  bell: {label: "Bell", type: "fm", preset: "Glass bell"},
  glass: {label: "Glass", type: "fm", preset: "Glass bell", params: {gain: 0.3}},
  musicbox: {label: "Music box", type: "fm", preset: "Tine pluck"},
  flute: {label: "Flute", type: "synth", params: {wave1: "sine", wave2: "triangle", oscMix: 0.3, noise: 0.04, cutoff: 3200, resonance: 0.7, filterEnv: 0, keyTrack: 0.5,
    aA: 0.07, aD: 0.2, aS: 0.85, aR: 0.2, lfoRate: 5, lfoPitch: 5, gain: 0.4}},
  bass: {label: "Bass", type: "synth", preset: "Sub bass"},
  chip: {label: "Chip", type: "synth", preset: "Square lead", params: {gain: 0.3}},
  pad: {label: "Pad", type: "synth", preset: "Warm pad"},
  organ: {label: "Organ", type: "fm", preset: "Drawbar organ"},
  thump: {label: "Thump", type: "sampler", params: {sample: "kick-deep"}, drum: true},
  shaker: {label: "Shaker", type: "sampler", params: {sample: "shaker"}, drum: true},
};

/**
 * Beats instrument for each instrument name of a composition (`compositions/schema.js INSTRUMENTS`; "voice" is the Penguin Voice and is built separately).
 * Same shape as VOICE_MAP. Stand-ins again: the game renders compositions from a sampled soundfont, Beats plays its own synths, so the pitches and
 * timing are the song's and the sound is only the nearest family.
 */
const WOODWIND = VOICE_MAP.flute;
const SOFT_KEYS = {type: "synth", preset: "Soft keys"}, PLUCK = {type: "synth", preset: "Pluck"}, BASS = {type: "synth", preset: "Sub bass"};
const STRINGS = {type: "synth", preset: "String ensemble"}, BRASS = {type: "synth", preset: "Brass stab"}, MALLET = {type: "fm", preset: "Marimba"};
const BELL = {type: "fm", preset: "Glass bell"}, TINE = {type: "fm", preset: "Tine pluck"}, ORGAN = {type: "fm", preset: "Drawbar organ"};
const WARM_PAD = {type: "synth", preset: "Warm pad"}, FM_PAD = {type: "fm", preset: "Soft FM pad"};
export const COMPOSITION_MAP = {
  piano: SOFT_KEYS, "bright-piano": SOFT_KEYS, "electric-piano": {type: "fm", preset: "Electric piano"}, celesta: BELL, glockenspiel: BELL, "music-box": TINE,
  vibraphone: MALLET, marimba: MALLET, "tubular-bells": BELL, accordion: ORGAN, harmonica: WOODWIND, "nylon-guitar": PLUCK, "steel-guitar": PLUCK,
  "acoustic-bass": BASS, "fretless-bass": BASS, violin: STRINGS, viola: STRINGS, cello: STRINGS, contrabass: BASS, pizzicato: PLUCK, harp: PLUCK, timpani: BASS,
  strings: STRINGS, "slow-strings": STRINGS, choir: FM_PAD, "voice-oohs": FM_PAD, horn: BRASS, trumpet: BRASS, trombone: BRASS, oboe: WOODWIND, bassoon: WOODWIND,
  clarinet: WOODWIND, flute: WOODWIND, recorder: WOODWIND, "pan-flute": WOODWIND, ocarina: WOODWIND, "warm-pad": WARM_PAD, "bowed-pad": WARM_PAD, "halo-pad": FM_PAD,
  fiddle: STRINGS, bagpipe: ORGAN, "steel-drums": MALLET,
  "harpsichord": PLUCK, "xylophone": MALLET, "dulcimer": PLUCK, "church-organ": ORGAN, "reed-organ": ORGAN, "tremolo-strings": STRINGS, "synth-strings": STRINGS, "brass-section": BRASS, "english-horn": WOODWIND, "piccolo": WOODWIND, "blown-bottle": WOODWIND, "shakuhachi": WOODWIND, "whistle": WOODWIND, "new-age-pad": FM_PAD, "space-voice": FM_PAD, "sweep-pad": WARM_PAD, "crystal": BELL, "atmosphere": FM_PAD, "echo-drops": BELL, "sitar": PLUCK, "banjo": PLUCK, "shamisen": PLUCK, "koto": PLUCK, "kalimba": TINE,
};
/** The look of a sung track (the same as the game's voice renderer, apps/voxel/tools/music/voice_stem.mjs VOICE_LOOK): formant shift, brightness, breath, vibrato depth (cents), portamento (s), gain. */
const VOICE_LOOK = {formantShift: 2.5, brightness: 0.6, breath: 0.15, vibDepth: 30, port: 0.06, gain: 0.8};
/** The mixer volume (0..1) of a channel whose trim is 0 dB: Beats' default fader. */
const UNITY_VOLUME = 0.8;

/** Stem id (the game's engine.js) -> playlist row name. */
const ROW_NAMES = {lead: "Lead", bass: "Bass", pad: "Pad", color: "Colour", perc: "Drums", tension: "Tension"};

/**
 * Pure function (apart from ids). The Beats channel for a game voice.
 *
 * @param {string} voice - a key of VOICE_MAP
 * @param {string} name - channel name
 * @param {object} extra - channel fields (color, mixer, mute)
 * @example voiceChannel("bell", "Lead (Bell)", {}).instrument.type // "fm"
 */
export function voiceChannel(voice, name, extra) {
  const spec = VOICE_MAP[voice];
  if (!spec) throw new Error(`voxel_import: the game voice "${voice}" has no Beats instrument in VOICE_MAP (build.mjs); add one`);
  return specChannel(spec, voice, name, extra);
}

/** Pure function (apart from ids). The Beats channel for an instrument spec (`{type, preset?, params?, drum?}`, like VOICE_MAP's values); `what` names it in errors. */
function specChannel(spec, what, name, extra) {
  const preset = spec.preset ? PRESETS[spec.type].find(each => each.name === spec.preset)?.params : {};
  if (!preset) throw new Error(`voxel_import: Beats has no ${spec.type} preset "${spec.preset}" (needed by "${what}")`);
  const params = {...preset, ...spec.params};
  if ("octave" in defaults(INSTRUMENTS[spec.type].specs)) params.octave = 0; // the game's notes already sit in their own register
  return createChannel(name, spec.type, params, {...extra, ...(spec.drum ? {rootPitch: DRUM_PITCH} : {})});
}

/**
 * Pure function. The time signature that holds `beatsPerBar` quarter notes in a bar.
 *
 * @example timeSignature(3) // {num: 3, den: 4}
 * @example timeSignature(4.5) // {num: 9, den: 8}
 */
export function timeSignature(beatsPerBar) {
  return Number.isInteger(beatsPerBar) ? {num: beatsPerBar, den: 4} : {num: beatsPerBar * 2, den: 8};
}

/**
 * Pure function. Game events become note lists, one list per (stem, voice) channel. A chord event (a `midi` array) becomes one note per
 * tone; a drum voice plays at the sampler's pitch. Times convert from seconds at `bpm` into ticks.
 *
 * @param {{t: number, stem: string, voice: string, midi: number|number[], dur: number, vel: number}[]} events - seconds
 * @param {number} bpm - quarter notes per minute
 * @returns {Map<string, {stem: string, voice: string, notes: {tick: number, pitch: number, dur: number, vel: number}[]}>} key `stem/voice`
 * @example [...channelNotes([{t: 0.5, stem: "lead", voice: "keys", midi: [60, 64], dur: 1, vel: 0.5}], 120).values()][0].notes.length // 2
 */
export function channelNotes(events, bpm) {
  const ticksPerSecond = bpm / 60 * PPQ, byKey = new Map();
  for (const event of events) {
    const key = `${event.stem}/${event.voice}`;
    if (!byKey.has(key)) byKey.set(key, {stem: event.stem, voice: event.voice, notes: []});
    const drum = VOICE_MAP[event.voice]?.drum;
    for (const pitch of [event.midi].flat()) {
      byKey.get(key).notes.push({tick: Math.round(event.t * ticksPerSecond), pitch: drum ? DRUM_PITCH : pitch, dur: Math.max(1, Math.round(event.dur * ticksPerSecond)),
        vel: Math.round(Math.min(VEL_MAX, Math.max(VEL_MIN, event.vel)) * VEL_STEPS) / VEL_STEPS});
    }
  }
  for (const entry of byKey.values()) entry.notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
  return byKey;
}

/** Bars in one pattern: one screen of the piano roll, the same as MIDI import (src/model/midiImport.js PATTERN_BARS; that module cannot be loaded by node because of its `@tonejs/midi` import). */
const PATTERN_BARS = 4;

/**
 * Pure function (apart from ids). One channel's notes laid out as 4-bar patterns on a playlist row, like MIDI import does.
 *
 * @param {{tick: number, pitch: number, dur: number, vel: number}[]} notes - project ticks
 * @param {{channelId: string, row: number, name: string, color: string, bar: number}} where
 * @returns {{patterns: object[], clips: object[]}} one pattern and one clip for every 4 bars that hold a note; a note stays whole in the pattern it starts in
 * @example layoutNotes([{tick: 400, pitch: 60, dur: 96, vel: 0.5}], {channelId: "a", row: 0, name: "Lead", color: "#fff", bar: 384}).patterns[0].length // 1536
 */
export function layoutNotes(notes, {channelId, row, name, color, bar}) {
  const length = PATTERN_BARS * bar, chunks = new Map();
  for (const note of notes) {
    const index = Math.floor(note.tick / length);
    if (!chunks.has(index)) chunks.set(index, []);
    chunks.get(index).push(note);
  }
  const patterns = [], clips = [], lastIndex = Math.max(...chunks.keys());
  for (const [index, chunk] of [...chunks].sort((a, b) => a[0] - b[0])) {
    const pattern = createPattern(`${name} ${index * PATTERN_BARS + 1}`, length, {color});
    pattern.notes[channelId] = chunk.map(note => ({...createNote(note.tick - index * length, note.pitch, note.dur, note.vel), ...(note.lyric === undefined ? {} : {lyric: note.lyric, ph: note.ph})}));
    patterns.push(pattern);
    const lastTick = chunk.reduce((last, note) => Math.max(last, note.tick - index * length), 0);  // the last clip ends at the bar of the last note start, so the song has no empty bars at its end
    clips.push({id: uid(), track: row, start: index * length, length: index === lastIndex ? (Math.floor(lastTick / bar) + 1) * bar : length, type: "pattern", ref: pattern.id, offset: 0});
  }
  return {patterns, clips};
}

/**
 * Pure function (apart from ids). A Beats project from a game performance: one channel on its own mixer insert and one playlist row per
 * (stem, voice), notes in 4-bar patterns (the layout of MIDI import), a shared reverb. The tension stem is muted: the game fades it in
 * only when enemies are near.
 *
 * @param {object} piece
 * @param {string} piece.name - project name
 * @param {number} piece.bpm - quarter notes per minute (the time map of the performance is baked into the note times at this tempo)
 * @param {number} piece.beatsPerBar - quarter notes per bar
 * @param {object[]} piece.events - game events, in seconds
 * @param {Object<string, number>} [piece.wet] - stem -> reverb send (the game's stem `wet`)
 * @param {[string, object][]} [piece.masterEffects] - [effect type, params] on the master, before the loudness compressor
 * @returns {object} a Beats project (project.js)
 */
export function performanceProject({name, bpm, beatsPerBar, events, wet = {}, masterEffects = []}) {
  const timeSig = timeSignature(beatsPerBar), bar = barTicks(timeSig);
  const reverb = createMixerTrack("Reverb", {color: PALETTE[9], volume: REVERB_LEVEL, effects: [createEffect("reverb", {decay: REVERB_DECAY, mix: 1})]});
  const mixer = [reverb], channels = [], rows = [], patterns = [], clips = [];
  let endTick = 0;
  for (const {stem, voice, notes} of channelNotes(events, bpm).values()) {
    const row = rows.length, color = PALETTE[row % PALETTE.length], label = `${ROW_NAMES[stem] ?? stem} (${VOICE_MAP[voice]?.label ?? voice})`;
    const bus = createMixerTrack(label, {color, sends: [{to: reverb.id, amount: wet[stem] ?? DEFAULT_SEND}]});
    const channel = voiceChannel(voice, label, {color, mixer: bus.id, mute: stem === "tension"});
    mixer.push(bus); channels.push(channel);
    const laid = layoutNotes(notes, {channelId: channel.id, row, name: label, color, bar});
    patterns.push(...laid.patterns); clips.push(...laid.clips);
    rows.push({name: label, color, mute: false});
    endTick = notes.reduce((end, note) => Math.max(end, note.tick + note.dur), endTick);
  }
  if (!rows.length) throw new Error(`voxel_import: "${name}" has no notes`);
  const bars = Math.ceil(endTick / bar), master = createMixerTrack("Master", {id: MASTER, out: false, color: PALETTE[9], effects: [...masterEffects.map(([type, params]) => createEffect(type, params)), createEffect("compressor", {threshold: -14, ratio: 3, attack: 0.01, release: 0.25, knee: 6, makeup: 2})]});
  return {format: FORMAT, version: VERSION, name, bpm, timeSig, swing: 0, channels, patterns, tracks: rows, clips, automations: [], mixer: [master, ...mixer],
    loop: {enabled: false, start: 0, end: bars * bar}, samples: {}};
}

/** The shape of an id made by project.js `uid()`: time and random in base 36, a dash, a counter. Quoted whole, as it appears in JSON. */
const UID_TOKEN = /"[0-9a-z]{7,9}-\d+"/g;

/**
 * Pure function. A project made reproducible and small: every `uid()` id (they hold the clock and a random number) is replaced by `i1`,
 * `i2` ... in order of first appearance, and note ids are dropped (the loader gives them back, see `src/demos/voxel/index.js`).
 *
 * @param {object} project
 * @returns {string} the JSON text, on one line (keeps the files small)
 * @example stableProject({id: "k3f9a2x1-7", list: ["k3f9a2x1-7", "zzzzzzz9-8"]}) // '{"id":"i1","list":["i1","i2"]}'
 */
export function stableProject(project) {
  const noNoteIds = {...project, patterns: project.patterns?.map(pattern => ({...pattern, notes: Object.fromEntries(Object.entries(pattern.notes).map(([channel, list]) => [channel, list.map(({id, ...rest}) => rest)]))}))};
  const taken = new Map();
  return JSON.stringify(noNoteIds).replace(UID_TOKEN, token => {
    if (!taken.has(token)) taken.set(token, `"i${taken.size + 1}"`);
    return taken.get(token);
  });
}

/**
 * Pure function. Counts of a project: notes, length in seconds at its tempo, bars, channels, sung channels.
 *
 * @example projectStats({bpm: 120, timeSig: {num: 4, den: 4}, channels: [], patterns: [], clips: [{type: "pattern", start: 0, length: 768}]}).seconds // 4
 */
export function projectStats(project) {
  const notes = project.patterns.reduce((sum, pattern) => sum + Object.values(pattern.notes).reduce((count, list) => count + list.length, 0), 0);
  const ticks = project.clips.reduce((end, clip) => Math.max(end, clip.start + clip.length), 0);
  return {notes, ticks, seconds: ticks / PPQ * 60 / project.bpm, bars: ticks / barTicks(project.timeSig), channels: project.channels.length,
    sung: project.channels.filter(channel => channel.instrument.type === "voice").length};
}

/**
 * Pure function (apart from ids). A Beats project from a composition (`compositions/schema.js`): one channel on its own mixer insert and one
 * playlist row per track, in the song's own tempo and bar (nothing is baked: beats are ticks / 96). Each insert carries the track's pan,
 * its level in dB as the fader (0 dB is Beats' default fader, never above full) and its reverb send into a shared reverb. Sung tracks become
 * Penguin Voice channels with their lyrics and phonemes on the notes.
 *
 * @param {object} song - a validated composition (SONG)
 * @returns {object} a Beats project
 * @example compositionProject({title: "T", bpm: 90, beatsPerBar: 4, tracks: [{name: "Lead", instrument: "piano", pan: 0, level: -3, reverb: 0.2, notes: [{beat: 0, dur: 2, pitch: 60, vel: 0.5}]}]}).bpm // 90
 */
export function compositionProject(song) {
  const timeSig = timeSignature(song.beatsPerBar), bar = barTicks(timeSig);
  const reverb = createMixerTrack("Reverb", {color: PALETTE[9], volume: REVERB_LEVEL, effects: [createEffect("reverb", {decay: REVERB_DECAY, mix: 1})]});
  const mixer = [reverb], channels = [], rows = [], patterns = [], clips = [];
  let endTick = 0;
  song.tracks.forEach((track, row) => {
    const color = PALETTE[row % PALETTE.length], sung = track.instrument === "voice";
    const volume = Math.min(1, UNITY_VOLUME * 10 ** (track.level / 20));
    const bus = createMixerTrack(track.name, {color, volume, pan: track.pan, sends: [{to: reverb.id, amount: track.reverb}]});
    const spec = sung ? {type: "voice", params: {...VOICE_LOOK, ...(track.look ?? {})}} : COMPOSITION_MAP[track.instrument];
    if (!spec) throw new Error(`voxel_import: the composition instrument "${track.instrument}" has no Beats instrument in COMPOSITION_MAP (build.mjs); add one`);
    const channel = specChannel(spec, track.instrument, track.name, {color, mixer: bus.id});
    mixer.push(bus); channels.push(channel);
    const notes = track.notes.map(n => ({tick: Math.round(n.beat * PPQ), pitch: n.pitch, dur: Math.max(1, Math.round(n.dur * PPQ)), vel: Math.round(Math.min(VEL_MAX, Math.max(VEL_MIN, n.vel)) * VEL_STEPS) / VEL_STEPS,
      ...(sung ? {lyric: n.lyric, ph: n.ph} : {})})).sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
    const laid = layoutNotes(notes, {channelId: channel.id, row, name: track.name, color, bar});
    patterns.push(...laid.patterns); clips.push(...laid.clips);
    rows.push({name: track.name, color, mute: false});
    endTick = notes.reduce((end, note) => Math.max(end, note.tick + note.dur), endTick);
  });
  const bars = Math.ceil(endTick / bar), master = createMixerTrack("Master", {id: MASTER, out: false, color: PALETTE[9], effects: [createEffect("compressor", {threshold: -14, ratio: 3, attack: 0.01, release: 0.25, knee: 6, makeup: 2})]});
  return {format: FORMAT, version: VERSION, name: song.title, bpm: song.bpm, timeSig, swing: 0, channels, patterns, tracks: rows, clips, automations: [], mixer: [master, ...mixer],
    loop: {enabled: false, start: 0, end: bars * bar}, samples: {}};
}
