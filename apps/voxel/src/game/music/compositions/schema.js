/**
 * Compositions: songs as PLAIN DATA (owner R251: every song must also be importable into Penguin Beats as an editable project). A composition module
 * (`compositions/<theme>/<name>.js`) exports `SONG`, a JSON-like object made of numbers, strings and lists only, with no functions and no playback code:
 *
 *   {id: "meadow/first-light", title, theme, pool: "day"|"night", moods: ["dawn"], bpm, beatsPerBar, key: {tonic: "D", mode: "major"},
 *    form: [{name: "intro", beat: 0, bars: 4}, ...],
 *    tracks: [{name, instrument, pan, level, reverb, notes: [{beat, dur, pitch, vel, lyric?, ph?}]}]}
 *
 * Times are in BEATS from the start of the song (a quarter note is one beat); `pitch` is a MIDI note number; `vel` is 0..1. A track of the instrument
 * "voice" is sung: every note has `lyric` (one syllable) and `ph` (its ARPAbet phonemes, [] for a held syllable written "_"). `level` is the track's
 * trim in dB (the renderer peak-normalizes every instrument stem before mixing, so `level` is the loudness of the track's loudest note relative to the other tracks' loudest notes; velocities still shape the track's own dynamics) and `reverb` its send to the room (0..1), `pan` is -1 (left) to 1 (right). The renderer (tools/music/compose_render.mjs) plays every other instrument with a
 * sampled sound bank (GM program from INSTRUMENTS) and the sung tracks with the Penguin Voice of Penguin Beats.
 *
 * Node-safe: no browser globals.
 */

/** GM program number of every instrument name a composition may use (`voice` is the Penguin Voice, not a GM program). */
export const INSTRUMENTS = {
  piano: 0, "bright-piano": 1, "electric-piano": 4, celesta: 8, glockenspiel: 9, "music-box": 10, vibraphone: 11, marimba: 12, "tubular-bells": 14,
  accordion: 21, harmonica: 22, "nylon-guitar": 24, "steel-guitar": 25, "acoustic-bass": 32, "fretless-bass": 35, violin: 40, viola: 41, cello: 42, contrabass: 43,
  pizzicato: 45, harp: 46, timpani: 47, strings: 48, "slow-strings": 49, choir: 52, "voice-oohs": 53, horn: 60, trumpet: 56, trombone: 57, oboe: 68, bassoon: 70, clarinet: 71,
  flute: 73, recorder: 74, "pan-flute": 75, ocarina: 79, "warm-pad": 89, "bowed-pad": 92, "halo-pad": 94, fiddle: 110, bagpipe: 109, "steel-drums": 114, voice: null,
};
/** The note names of a pitch class, sharps. */
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/**
 * Pure function. The MIDI note number of a name.
 *
 * @param {string} name - letter, optional # or b, octave (C4 is middle C = 60)
 * @returns {number}
 * @example pitch("C4") // 60
 * @example pitch("Eb3") // 51
 * @example pitch("F#5") // 78
 */
export function pitch(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`compositions: "${name}" is not a note name like C4, Eb3 or F#5`);
  return 12 * (Number(m[3]) + 1) + {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

/**
 * Pure function. The name of a MIDI note number (sharps).
 *
 * @example noteName(60) // "C4"
 * @example noteName(78) // "F#5"
 */
export const noteName = midi => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/**
 * Pure function. Seconds of a number of beats at a tempo. @example beatsToSeconds(8, 60) // 8  @example beatsToSeconds(6, 90) // 4
 */
export const beatsToSeconds = (beats, bpm) => beats * 60 / bpm;

/**
 * Pure function. The beat at which the last note of a song ends.
 *
 * @param {{tracks: {notes: {beat: number, dur: number}[]}[]}} song
 * @example songEndBeat({tracks: [{notes: [{beat: 0, dur: 2}, {beat: 3, dur: 4}]}]}) // 7
 */
export const songEndBeat = song => Math.max(0, ...song.tracks.flatMap(t => t.notes.map(n => n.beat + n.dur)));

/**
 * Pure function. The length of the song in seconds: the last note's end (the renderer adds the room's ring-out after it).
 *
 * @example songSeconds({bpm: 60, tracks: [{notes: [{beat: 0, dur: 30}]}]}) // 30
 */
export const songSeconds = song => beatsToSeconds(songEndBeat(song), song.bpm);

/**
 * Pure function. Checks a composition and returns it; every mistake is an error naming the song and the track (nothing is repaired).
 *
 * @param {object} song - the exported SONG
 * @returns {object} the same song
 * @example validateSong({id: "a/b", title: "T", theme: "a", pool: "day", moods: [], bpm: 60, beatsPerBar: 4, key: {tonic: "C", mode: "major"}, form: [], tracks: [{name: "P", instrument: "piano", pan: 0, level: 0, reverb: 0.3, notes: [{beat: 0, dur: 1, pitch: 60, vel: 0.5}]}]}).id // "a/b"
 */
export function validateSong(song) {
  const fail = why => { throw new Error(`composition ${song?.id ?? "?"}: ${why}`); };
  for (const field of ["id", "title", "theme", "pool"]) if (typeof song[field] !== "string" || !song[field]) fail(`${field} is missing`);
  if (song.id.split("/")[0] !== song.theme) fail(`id "${song.id}" does not start with the theme "${song.theme}"`);
  if (!["day", "night"].includes(song.pool)) fail(`pool "${song.pool}" is not day or night`);
  if (!Array.isArray(song.moods) || song.moods.some(m => typeof m !== "string")) fail("moods must be a list of words");
  if (!(song.bpm > 0)) fail(`bpm ${song.bpm} is not a positive number`);
  if (!Number.isInteger(song.beatsPerBar) || song.beatsPerBar < 1) fail("beatsPerBar must be a whole number");
  if (!song.key?.tonic || !song.key?.mode) fail("key needs tonic and mode");
  if (!Array.isArray(song.tracks) || !song.tracks.length) fail("no tracks");
  const names = new Set();
  for (const track of song.tracks) {
    const at = `track "${track.name}"`;
    if (!track.name || names.has(track.name)) fail(`${at}: a name is missing or used twice`);
    names.add(track.name);
    if (!(track.instrument in INSTRUMENTS)) fail(`${at}: unknown instrument "${track.instrument}" (use ${Object.keys(INSTRUMENTS).join(", ")})`);
    for (const f of ["pan", "level", "reverb"]) if (typeof track[f] !== "number") fail(`${at}: ${f} must be a number`);
    if (!Array.isArray(track.notes) || !track.notes.length) fail(`${at}: no notes`);
    track.notes.forEach((n, i) => {
      const note = `${at} note ${i} (beat ${n.beat})`;
      if (!(n.beat >= 0) || !(n.dur > 0)) fail(`${note}: beat must be 0 or more and dur above 0`);
      if (!Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127) fail(`${note}: pitch ${n.pitch} is not a MIDI note 0..127`);
      if (!(n.vel > 0 && n.vel <= 1)) fail(`${note}: vel ${n.vel} is not in (0, 1]`);
      if (track.instrument === "voice" && (typeof n.lyric !== "string" || !Array.isArray(n.ph))) fail(`${note}: a sung note needs lyric (a syllable) and ph (a list of phonemes)`);
    });
  }
  return song;
}

/**
 * Pure function. The sung syllables of a song with their times in seconds, for checking that words and notes line up.
 *
 * @param {object} song
 * @returns {{track: string, start: number, end: number, lyric: string, pitch: number}[]} in time order per track
 * @example syllableTimes({bpm: 120, tracks: [{name: "V", instrument: "voice", notes: [{beat: 2, dur: 1, pitch: 60, lyric: "la", ph: ["L", "AA"]}]}]}) // [{track: "V", start: 1, end: 1.5, lyric: "la", pitch: 60}]
 */
export const syllableTimes = song => song.tracks.filter(t => t.instrument === "voice").flatMap(t =>
  [...t.notes].sort((a, b) => a.beat - b.beat).map(n => ({track: t.name, start: beatsToSeconds(n.beat, song.bpm), end: beatsToSeconds(n.beat + n.dur, song.bpm), lyric: n.lyric, pitch: n.pitch})));
