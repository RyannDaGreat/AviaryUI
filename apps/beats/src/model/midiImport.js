/**
 * MIDI import: a Standard MIDI File (.mid, .midi) becomes a Penguin Beats project. Every MIDI track becomes a channel on
 * its own mixer insert with the closest built-in preset for its General MIDI program; the drum channel (MIDI channel 10)
 * becomes a set of sampler channels, one per drum sound, on one "Drums" insert. Notes go into 4-bar patterns on the
 * playlist, one row per MIDI track, so they show in the piano roll and the song plays from the first bar. The parsing is
 * done by @tonejs/midi.
 *
 * Not imported (Penguin Beats has no place for them): tempo and time signature changes after the first, pitch bends,
 * sustain pedal, program changes in the middle of a track, drum kits other than the standard one. The import summary
 * says so when the file has any of them.
 */
import {Midi} from "@tonejs/midi";
import {PRESETS} from "../audio/presets.js";
import {INSTRUMENTS, defaults} from "./specs.js";
import {PPQ, barTicks} from "./time.js";
import {FORMAT, VERSION, MASTER, PALETTE, createChannel, createMixerTrack, createEffect, createPattern, createNote, uid} from "./project.js";

/** Pattern length in bars: one screen of the piano roll, and the length most loops repeat at. */
export const PATTERN_BARS = 4;
/** The tempo the MIDI standard assumes when a file gives none. */
const DEFAULT_BPM = 120;
/** MIDI channel 10 (index 9) is the drum channel. */
const DRUM_CHANNEL = 9;
/** Notes that overlap the one before by less than this fraction of a quarter note count as one line (legato playing). */
const LEGATO_FRACTION = 1 / 16;
/** Reverb send of every melodic insert, and the volume of the reverb insert. */
const REVERB_SEND = 0.15, REVERB_LEVEL = 0.5;
/** Velocities are kept to three decimals, as the demo songs do. */
const VELOCITY_PRECISION = 1000;
/** MIDI controllers: 7 is channel volume, 10 is pan. */
const CC_VOLUME = 7, CC_PAN = 10;
/** MIDI controller values run 0..127 and pan centre is 64. */
const MIDI_STEPS = 127, PAN_CENTRE = 64, PAN_HALF_RANGE = 63;
/** Master compressor: the summed tracks of a full file get a gentle ceiling before the engine's own limiter. */
const MASTER_COMPRESSOR = {threshold: -14, ratio: 3, attack: 0.01, release: 0.25, knee: 6, makeup: 2};

/**
 * General MIDI programs (0-based) as [first, last, instrument type, preset name]: the closest Beats preset for each of the
 * 128 sounds, by how the sound behaves (plucked, bowed, blown, bell-like, pad) since the built-ins are a small set.
 */
const GM_RANGES = [
  [0, 3, "synth", "Soft keys"], [4, 5, "fm", "Electric piano"], [6, 7, "fm", "Clav"],
  [8, 10, "fm", "Glass bell"], [11, 13, "fm", "Marimba"], [14, 14, "fm", "Glass bell"], [15, 15, "fm", "Marimba"],
  [16, 23, "fm", "Drawbar organ"],
  [24, 25, "synth", "Pluck"], [26, 27, "fm", "Tine pluck"], [28, 28, "synth", "Pluck"], [29, 30, "synth", "Brass stab"], [31, 31, "fm", "Tine pluck"],
  [32, 35, "synth", "Sub bass"], [36, 37, "fm", "FM bass"], [38, 38, "synth", "Acid bass"], [39, 39, "synth", "Reese bass"],
  [40, 44, "synth", "String ensemble"], [45, 45, "synth", "Pluck"], [46, 46, "fm", "Tine pluck"], [47, 47, "bass808", "Short thump"],
  [48, 51, "synth", "String ensemble"], [52, 54, "synth", "Warm pad"], [55, 55, "synth", "Brass stab"],
  [56, 67, "synth", "Brass stab"], [68, 79, "synth", "Square lead"],
  [80, 80, "synth", "Square lead"], [81, 87, "synth", "Supersaw lead"],
  [88, 97, "synth", "Warm pad"], [98, 98, "fm", "Glass bell"], [99, 103, "synth", "Warm pad"],
  [104, 107, "synth", "Pluck"], [108, 108, "fm", "Marimba"], [109, 109, "synth", "Square lead"], [110, 110, "synth", "String ensemble"], [111, 111, "synth", "Square lead"],
  [112, 112, "fm", "Glass bell"], [113, 115, "fm", "Marimba"], [116, 118, "bass808", "Short thump"], [119, 122, "synth", "Wind"], [123, 123, "fm", "Glass bell"], [124, 127, "synth", "Wind"],
];

/** The kit sample each drum sound is played with, and a channel name for it. */
const DRUM_SAMPLE_NAMES = {
  "kick-punch": "Kick", "kick-deep": "Kick 2", rim: "Side stick", "snare-fat": "Snare", "snare-tight": "Snare 2", clap: "Clap",
  "hat-closed": "Closed hat", "hat-pedal": "Pedal hat", "hat-open": "Open hat", "tom-low": "Tom low", "tom-mid": "Tom mid", "tom-high": "Tom high",
  crash: "Crash", ride: "Ride", shaker: "Shaker", cowbell: "Cowbell", conga: "Conga", "perc-wood": "Wood block",
};

/**
 * The General MIDI percussion map: MIDI note number to [kit sample, semitones above the sample's own pitch]. The semitones
 * tune the toms and congas apart, since the kit has one sample of each.
 */
const GM_DRUMS = {
  35: ["kick-deep", 0], 36: ["kick-punch", 0], 37: ["rim", 0], 38: ["snare-fat", 0], 39: ["clap", 0], 40: ["snare-tight", 0],
  41: ["tom-low", -3], 42: ["hat-closed", 0], 43: ["tom-low", 0], 44: ["hat-pedal", 0], 45: ["tom-low", 2], 46: ["hat-open", 0],
  47: ["tom-mid", -1], 48: ["tom-mid", 2], 49: ["crash", 0], 50: ["tom-high", 1], 51: ["ride", 0], 52: ["crash", -3], 53: ["ride", 3],
  54: ["shaker", 0], 55: ["crash", 3], 56: ["cowbell", 0], 57: ["crash", -1], 58: ["perc-wood", -5], 59: ["ride", -2],
  60: ["conga", 3], 61: ["conga", -2], 62: ["conga", 2], 63: ["conga", 0], 64: ["conga", -4],
  65: ["tom-high", 3], 66: ["tom-mid", 4], 67: ["cowbell", 4], 68: ["cowbell", -3], 69: ["shaker", 2], 70: ["shaker", -2],
  71: ["perc-wood", 7], 72: ["perc-wood", 4], 73: ["shaker", 4], 74: ["shaker", -4], 75: ["perc-wood", 0], 76: ["perc-wood", 2], 77: ["perc-wood", -2],
  78: ["perc-wood", 5], 79: ["perc-wood", 3], 80: ["perc-wood", 9], 81: ["cowbell", 7],
  82: ["shaker", 6], 83: ["shaker", 8], 84: ["cowbell", 9], 85: ["perc-wood", 10], 86: ["tom-low", -5], 87: ["tom-low", -7],
};

/** Sampler notes play the sample at its own pitch at this MIDI pitch (the sampler channel's rootPitch). */
const DRUM_ROOT = 60;

/**
 * Pure function. The instrument for a General MIDI program number.
 *
 * Args:
 *     program (number): 0..127
 *
 * Returns:
 *     {type: string, preset: string}  an instrument type and the name of one of its presets (audio/presets.js)
 *
 * Examples:
 *     >>> gmInstrument(0)    // {type: "synth", preset: "Soft keys"}   (acoustic grand piano)
 *     >>> gmInstrument(33)   // {type: "synth", preset: "Sub bass"}    (fingered bass)
 *     >>> gmInstrument(81)   // {type: "synth", preset: "Supersaw lead"}
 *     >>> gmInstrument(200)  // throws: not a General MIDI program
 */
export function gmInstrument(program) {
  const found = GM_RANGES.find(([first, last]) => program >= first && program <= last);
  if (!found) throw new Error(`${program} is not a General MIDI program (0 to 127)`);
  return {type: found[2], preset: found[3]};
}

/**
 * Pure function. The kit sound for a General MIDI percussion note, or null when the note is outside the General MIDI
 * map (35 to 87).
 *
 * Returns:
 *     {sample: string, semis: number, name: string} | null
 *
 * Examples:
 *     >>> gmDrum(36)  // {sample: "kick-punch", semis: 0, name: "Kick"}
 *     >>> gmDrum(42)  // {sample: "hat-closed", semis: 0, name: "Closed hat"}
 *     >>> gmDrum(41)  // {sample: "tom-low", semis: -3, name: "Tom low"}
 *     >>> gmDrum(20)  // null
 */
export function gmDrum(note) {
  const entry = GM_DRUMS[note];
  return entry ? {sample: entry[0], semis: entry[1], name: DRUM_SAMPLE_NAMES[entry[0]]} : null;
}

/**
 * Pure function. Midi ticks converted to Penguin Beats ticks (96 per quarter note), rounded.
 *
 * Examples:
 *     >>> toTicks(480, 480)  // 96
 *     >>> toTicks(240, 480)  // 48
 *     >>> toTicks(1, 960)    // 0
 */
export const toTicks = (midiTicks, midiPpq) => Math.round(midiTicks * PPQ / midiPpq);

/** A line with fewer notes than this share of the busiest line is an accent (a lone bell), not the melody. */
const MELODY_MIN_SHARE = 0.25;

/**
 * Pure function. The track most likely to be the melody: the highest one that plays a single line at a time (chords are
 * accompaniment), ignoring lines much sparser than the busiest one. When no track is a single line, the highest track.
 * Returns null when there are only drums.
 *
 * Args:
 *     tracks ({name, notes, chords, drum, meanPitch}[]): the summary's tracks
 *
 * Examples:
 *     >>> pickMelody([{name: "Bass", notes: 40, chords: false, drum: false, meanPitch: 36}, {name: "Lead", notes: 60, chords: false, drum: false, meanPitch: 72}]).name  // "Lead"
 *     >>> pickMelody([{name: "Piano", notes: 90, chords: true, drum: false, meanPitch: 64}, {name: "Bass", notes: 40, chords: false, drum: false, meanPitch: 36}]).name  // "Bass"
 *     >>> pickMelody([{name: "Drums", notes: 90, chords: false, drum: true, meanPitch: 0}])  // null
 */
export function pickMelody(tracks) {
  const pitched = tracks.filter(track => !track.drum);
  const lines = pitched.filter(track => !track.chords);
  const busiest = lines.reduce((most, track) => Math.max(most, track.notes), 0);
  const pool = lines.filter(track => track.notes >= busiest * MELODY_MIN_SHARE);
  const candidates = pool.length ? pool : pitched;
  return candidates.reduce((best, track) => (!best || track.meanPitch > best.meanPitch ? track : best), null);
}

/**
 * Pure function. How many notes start before the note ahead of them has ended (by more than a little legato), in a list
 * sorted by start. Zero means one line at a time, which is what a singing voice needs.
 *
 * Args:
 *     notes ({tick, dur}[]): sorted by tick, in project ticks
 *
 * Examples:
 *     >>> overlaps([{tick: 0, dur: 96}, {tick: 96, dur: 96}])   // 0
 *     >>> overlaps([{tick: 0, dur: 192}, {tick: 96, dur: 96}])  // 1  (a chord, or a held note under a melody)
 *     >>> overlaps([{tick: 0, dur: 100}, {tick: 96, dur: 96}])  // 0  (4 ticks of legato)
 */
export function overlaps(notes) {
  const legato = PPQ * LEGATO_FRACTION;
  let count = 0, end = -Infinity;
  for (const note of notes) {
    if (note.tick < end - legato) count += 1;
    end = Math.max(end, note.tick + note.dur);
  }
  return count;
}

/**
 * Pure function. Cut a note list into pattern-sized chunks by start tick: Map of chunk number to that chunk's notes with
 * ticks relative to the chunk start. A note stays whole in the chunk it starts in (it may ring on past the chunk end).
 *
 * Examples:
 *     >>> chunkNotes([{tick: 10}, {tick: 400}, {tick: 410}], 384)
 *     >>> // Map {0 => [{tick: 10}], 1 => [{tick: 16}, {tick: 26}]}
 */
export function chunkNotes(notes, chunkTicks) {
  const chunks = new Map();
  for (const note of notes) {
    const index = Math.floor(note.tick / chunkTicks);
    if (!chunks.has(index)) chunks.set(index, []);
    chunks.get(index).push({...note, tick: note.tick - index * chunkTicks});
  }
  return chunks;
}

/**
 * Pure function. Channel volume (0..1.25 knob range) from MIDI volume controller 7, or null when the track has none.
 *
 * Examples:
 *     >>> controllerValue({7: [{value: 0.5}]}, 7)  // 0.5
 *     >>> controllerValue({}, 7)                    // null
 */
export function controllerValue(controlChanges, number) {
  return controlChanges[number]?.[0]?.value ?? null;
}

/**
 * Pure function. Pan (-1..1) from the MIDI pan controller value 0..1 (64 of 127 is the centre).
 *
 * Examples:
 *     >>> panFromController(64 / 127)  // 0
 *     >>> panFromController(0)         // -1
 *     >>> panFromController(1)         // 1
 */
export function panFromController(value) {
  return Math.max(-1, Math.min(1, (value * MIDI_STEPS - PAN_CENTRE) / PAN_HALF_RANGE));
}

/**
 * Pure function. A name nobody else in the list has: "Piano", then "Piano 2", "Piano 3".
 *
 * Examples:
 *     >>> uniqueName("Piano", new Set(["Piano"]))  // "Piano 2"
 *     >>> uniqueName("Bass", new Set(["Piano"]))    // "Bass"
 */
export function uniqueName(name, taken) {
  let candidate = name, number = 1;
  while (taken.has(candidate)) { number += 1; candidate = `${name} ${number}`; }
  taken.add(candidate);
  return candidate;
}

/**
 * Pure function (apart from ids). The patterns and playlist clips for one row of notes: cut into 4-bar patterns. With `share`,
 * equal patterns are one pattern and neighbouring repeats one long clip (a drum loop that repeats for 40 bars). Without it every
 * 4 bars is its own pattern, so each note can carry its own lyric when the track is sung.
 *
 * Args:
 *     notes ({channelId, tick, pitch, dur, vel}[]): sorted by tick, in project ticks
 *     options: row (playlist row index), name (pattern name), color, bar (ticks in a bar), share (boolean)
 *
 * Returns:
 *     {patterns: [pattern], clips: [clip], endTick: number}  endTick is the end of the last clip
 *
 * Examples:
 *     >>> layoutRow([{channelId: "a", tick: 0, pitch: 60, dur: 96, vel: 0.8}], {row: 0, name: "Lead", color: "#fff", bar: 384, share: false}).clips.length  // 1
 */
export function layoutRow(notes, {row, name, color, bar, share}) {
  const chunkTicks = PATTERN_BARS * bar;
  const patterns = [], clips = [], known = new Map();
  const chunks = [...chunkNotes(notes, chunkTicks)].sort((a, b) => a[0] - b[0]);
  const lastIndex = chunks.at(-1)?.[0];
  for (const [index, chunk] of chunks) {
    const key = JSON.stringify(chunk.map(note => [note.channelId, note.tick, note.pitch, note.dur, note.vel]));
    let pattern = share ? known.get(key) : undefined;
    if (!pattern) {
      pattern = createPattern(`${name} ${index * PATTERN_BARS + 1}`, chunkTicks, {color});
      for (const note of chunk) (pattern.notes[note.channelId] ??= []).push({...createNote(note.tick, note.pitch, note.dur, note.vel)});
      known.set(key, pattern);
      patterns.push(pattern);
    }
    const lastTick = chunk.reduce((last, note) => Math.max(last, note.tick), 0);
    const length = index === lastIndex ? (Math.floor(lastTick / bar) + 1) * bar : chunkTicks;  // the last clip ends at the bar of the last note start
    const previous = clips.at(-1);
    const start = index * chunkTicks;
    if (share && previous && previous.ref === pattern.id && previous.start + previous.length === start && previous.length % chunkTicks === 0 && length === chunkTicks) previous.length += length;
    else clips.push({id: uid(), track: row, start, length, type: "pattern", ref: pattern.id, offset: 0});
  }
  return {patterns, clips, endTick: clips.at(-1) ? clips.at(-1).start + clips.at(-1).length : 0};
}

/**
 * Pure function. A mixer insert with the given volume, pan and effects, sending to the reverb.
 *
 * Examples:
 *     >>> insertFor("Lead", "#fff", {volume: 0.7}, reverb).sends  // [{to: reverb.id, amount: 0.15}]
 */
function insertFor(name, color, {volume = 0.8, pan = 0} = {}, reverb = null) {
  return createMixerTrack(name, {color, volume, pan, sends: reverb ? [{to: reverb.id, amount: REVERB_SEND}] : []});
}

/**
 * Pure function (apart from ids). The channel for a melodic MIDI track: the preset for its General MIDI program with the
 * octave back at 0 (the notes already sit in their own register) and polyphony on when the track plays chords.
 *
 * Examples:
 *     >>> melodicChannel("Piano", 0, false, {color, mixer}).instrument.params.octave  // 0
 */
function melodicChannel(name, program, chords, extra) {
  const {type, preset} = gmInstrument(program);
  const params = {...PRESETS[type].find(each => each.name === preset).params};
  if ("octave" in defaults(INSTRUMENTS[type].specs)) params.octave = 0;
  if (chords && type === "synth") params.mono = false;
  return {channel: createChannel(name, type, params, extra), preset};
}

/**
 * Pure function. A count with its noun: "1 note", "3 notes".
 *
 * Examples:
 *     >>> plural(1, "note")  // "1 note"
 *     >>> plural(3, "note")  // "3 notes"
 */
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Pure function. The tempo, time signature and the things the file has that Beats cannot hold.
 *
 * Returns:
 *     {bpm: number, timeSig: {num, den}, warnings: string[]}
 */
function readTiming(midi) {
  const {tempos, timeSignatures} = midi.header;
  const warnings = [];
  const bpm = tempos.length ? Math.round(tempos[0].bpm * 100) / 100 : DEFAULT_BPM;
  if (!tempos.length) warnings.push(`The file gives no tempo, so ${DEFAULT_BPM} BPM is used.`);
  if (new Set(tempos.map(each => Math.round(each.bpm))).size > 1) warnings.push(`The file changes tempo ${plural(tempos.length - 1, "time")}. A Beats project has one tempo, so only the first (${bpm} BPM) is used.`);
  const [num, den] = timeSignatures[0]?.timeSignature ?? [4, 4];
  if (new Set(timeSignatures.map(each => each.timeSignature.join("/"))).size > 1) warnings.push(`The file changes time signature. Only the first (${num}/${den}) is used.`);
  return {bpm, timeSig: {num, den}, warnings};
}

/**
 * Pure function (apart from ids). Convert the bytes of a MIDI file into a project and a summary.
 *
 * Args:
 *     bytes (ArrayBuffer | Uint8Array): the file
 *     fileName (string): shown in errors and used as the project name when the file has none
 *
 * Returns:
 *     {project, summary}  summary = {name, bpm, timeSig, bars, notes, tracks: [{name, instrument, notes, chords, drum, channelId, meanPitch}], melody ({name, channelId} | null: the likely melody track), skippedEmpty, skippedDrumNotes, warnings}
 *
 * Throws an Error naming the file when the bytes are not a readable MIDI file, or hold no notes.
 *
 * Examples:
 *     >>> midiToProject(bytes, "tune.mid").summary.bpm  // 128
 */
export function midiToProject(bytes, fileName) {
  let midi;
  try {
    midi = new Midi(bytes);
  } catch (error) {
    // the MIDI parser throws plain strings for a malformed file
    throw new Error(`${fileName} is not a readable MIDI file (${error instanceof Error ? error.message : error}).`);
  }
  const midiPpq = midi.header.ppq;
  if (!Number.isFinite(midiPpq) || midiPpq <= 0) throw new Error(`${fileName} counts time in SMPTE frames, which Penguin Beats does not read. Save it from your MIDI editor with beats per quarter note.`);
  const {bpm, timeSig, warnings} = readTiming(midi);
  const bar = barTicks(timeSig);

  const reverb = createMixerTrack("Reverb", {color: PALETTE[9], volume: REVERB_LEVEL, effects: [createEffect("reverb", {decay: 2.2, mix: 1})]});
  const drumBus = insertFor("Drums", PALETTE[1]);
  const mixer = [reverb];
  const channels = [], drumChannels = new Map(), rows = [], patterns = [], clips = [], summaryTracks = [];
  const channelNames = new Set(), rowNames = new Set();
  let skippedEmpty = 0, skippedDrumNotes = 0, endTick = 0, drumRow = null;

  const rowColor = () => PALETTE[rows.length % PALETTE.length];
  const drumChannel = sound => {
    if (!drumChannels.has(sound.sample)) {
      const channel = createChannel(uniqueName(sound.name, channelNames), "sampler", {sample: sound.sample}, {color: drumBus.color, mixer: drumBus.id, rootPitch: DRUM_ROOT});
      drumChannels.set(sound.sample, channel);
      channels.push(channel);
    }
    return drumChannels.get(sound.sample);
  };

  for (const track of midi.tracks) {
    if (!track.notes.length) { skippedEmpty += 1; continue; }
    const drum = track.channel === DRUM_CHANNEL;
    const base = track.notes.map(note => ({tick: toTicks(note.ticks, midiPpq), dur: Math.max(1, toTicks(note.durationTicks, midiPpq)), pitch: note.midi, vel: Math.round(Math.min(1, Math.max(1 / MIDI_STEPS, note.velocity)) * VELOCITY_PRECISION) / VELOCITY_PRECISION}))
      .sort((a, b) => a.tick - b.tick);
    endTick = base.reduce((end, note) => Math.max(end, note.tick + note.dur), endTick);
    if (drum) {
      const notes = [];
      for (const note of base) {
        const sound = gmDrum(note.pitch);
        if (!sound) { skippedDrumNotes += 1; continue; }
        notes.push({...note, channelId: drumChannel(sound).id, pitch: DRUM_ROOT + sound.semis});
      }
      if (!notes.length) continue;
      if (drumRow === null) {
        drumRow = {name: uniqueName("Drums", rowNames), color: drumBus.color, notes: [], share: true};
        rows.push(drumRow);
      }
      drumRow.notes.push(...notes);
      summaryTracks.push({name: "Drums", instrument: "Drum kit", notes: notes.length, chords: false, drum: true, channelId: null, meanPitch: 0});
      continue;
    }
    const chords = overlaps(base) > 0;
    const name = uniqueName(track.name.trim() || track.instrument.name || `Track ${rows.length + 1}`, channelNames);
    const color = rowColor();
    const volume = controllerValue(track.controlChanges, CC_VOLUME), pan = controllerValue(track.controlChanges, CC_PAN);
    const bus = insertFor(name, color, {...(volume === null ? {} : {volume: Math.min(1.25, volume)}), ...(pan === null ? {} : {pan: panFromController(pan)})}, reverb);
    mixer.push(bus);
    const {channel, preset} = melodicChannel(name, track.instrument.number, chords, {color, mixer: bus.id});
    channels.push(channel);
    rows.push({name: uniqueName(name, rowNames), color, notes: base.map(note => ({...note, channelId: channel.id})), share: false});
    summaryTracks.push({name, instrument: preset, notes: base.length, chords, drum: false, channelId: channel.id, meanPitch: Math.round(base.reduce((sum, note) => sum + note.pitch, 0) / base.length * 10) / 10});
  }
  if (!rows.length) throw new Error(`${fileName} has no notes to import.`);
  if (drumChannels.size) mixer.push(drumBus);

  rows.forEach((row, index) => {
    const laid = layoutRow(row.notes.sort((a, b) => a.tick - b.tick), {row: index, name: row.name, color: row.color, bar, share: row.share});
    patterns.push(...laid.patterns);
    clips.push(...laid.clips);
  });
  const bars = Math.ceil(endTick / bar);
  const notes = summaryTracks.reduce((sum, track) => sum + track.notes, 0);
  const name = midi.name.trim() || fileName.replace(/\.[^.]+$/, "");
  if (skippedEmpty) warnings.push(`${plural(skippedEmpty, "track")} without notes left out.`);
  if (skippedDrumNotes) warnings.push(`${plural(skippedDrumNotes, "drum note")} outside the General MIDI drum map (35 to 87) left out.`);

  const master = createMixerTrack("Master", {id: MASTER, out: false, color: PALETTE[9], effects: [createEffect("compressor", MASTER_COMPRESSOR)]});
  const project = {
    format: FORMAT, version: VERSION, name, bpm, timeSig, swing: 0, channels, patterns,
    tracks: rows.map(row => ({name: row.name, color: row.color, mute: false})), clips, automations: [], mixer: [master, ...mixer],
    loop: {enabled: false, start: 0, end: bars * bar}, samples: {},
  };
  const melody = pickMelody(summaryTracks);
  return {project, summary: {name, bpm, timeSig, bars, notes, tracks: summaryTracks, melody: melody ? {name: melody.name, channelId: melody.channelId} : null, skippedEmpty, skippedDrumNotes, warnings}};
}

/**
 * Pure function. The import summary as text for a dialog: tracks, notes, tempo, then one line per track and the warnings.
 *
 * Examples:
 *     >>> summaryText(summary).split("\n")[0]  // "tune.mid: 3 tracks, 412 notes, 128 BPM, 4/4, 32 bars."
 */
export function summaryText(summary, fileName) {
  const {tracks, notes, bpm, timeSig, bars, warnings, melody} = summary;
  const head = `${fileName}: ${plural(tracks.length, "track")}, ${plural(notes, "note")}, ${bpm} BPM, ${timeSig.num}/${timeSig.den}, ${plural(bars, "bar")}.`;
  const lines = tracks.map(track => `${track.name}: ${track.instrument}, ${plural(track.notes, "note")}${track.drum ? "" : track.chords ? ", plays chords" : ", one line (can be sung)"}`);
  const next = melody ? ["", `Likely melody: ${melody.name}. "Sing ${melody.name}" gives it the Penguin Voice, so you can put your own lyrics on it.`] : [];
  return [head, "", ...lines, ...next, ...(warnings.length ? ["", ...warnings] : [])].join("\n");
}
