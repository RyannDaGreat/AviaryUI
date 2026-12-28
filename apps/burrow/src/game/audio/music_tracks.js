/**
 * The music library: one data record per track. The composer (music_compose.js) turns a record into notes, bar by bar, forever.
 *
 * Track fields: mode (a key of SCALES), root (MIDI tonic, layers add octaves), bpm (beats per minute), beats and stepsPerBeat (a bar has beats * stepsPerBeat
 * steps), prog (scale degree of the chord root for each bar of the loop), chord (notes per chord), reverb (send level 0..1), swing (0..1, delay of odd steps),
 * tempoPerLevel (extra tempo share per intensity level above 1, used by boss tracks).
 * Layers (each is optional): pad {inst, vel, every (bars per chord)}, bass {inst, pattern, oct, vel}, mel {inst, bank, density, oct, vel},
 * arp {inst, every (steps per note), shape, density, oct, vel}, perc [{inst, pat, vel}] (pat: x hit, X accent, o ghost, . rest; repeats to fill the bar).
 * Every layer may carry `min`: the lowest intensity level at which it plays (boss tracks step up with each phase).
 */

const TRACK_DEFAULTS = {beats: 4, stepsPerBeat: 4, chord: 3, reverb: 0.35, swing: 0, tempoPerLevel: 0, bpm: 80};

/** Pure function. Fill a track record with the defaults. @example defineTrack("t", {mode: "major", root: 60, prog: [0]}).beats // 4 */
export const defineTrack = (name, spec) => ({name, ...TRACK_DEFAULTS, ...spec});

const BASS = (pattern, o = {}) => ({inst: "bass", pattern, oct: -2, vel: 0.8, ...o});
const PAD = (inst = "pad", o = {}) => ({inst, vel: 0.6, every: 1, ...o});
const MEL = (inst, bank, density, o = {}) => ({inst, bank, density, oct: 1, vel: 0.8, ...o});
const ARP = (inst, every, shape, density, o = {}) => ({inst, every, shape, density, oct: 1, vel: 0.5, ...o});
const P = (inst, pat, vel = 0.6, o = {}) => ({inst, pat, vel, ...o});

/** Surface tracks, day and night per biome. Night is slower, lower and sparser. */
const SURFACE = [
  ["meadow_day", {mode: "major", root: 55, bpm: 84, prog: [0, 4, 5, 3], reverb: 0.3, pad: PAD("airpad"), bass: BASS("root", {vel: 0.6}), mel: MEL("flute", "mid", 0.45), arp: ARP("harp", 4, "updown", 0.7), perc: [P("shaker", "x.x.x.x.x.x.x.x.", 0.6), P("wood", "..........x.....", 0.5)]}],
  ["meadow_night", {mode: "dorian", root: 55, bpm: 60, prog: [0, 5, 3, 4], reverb: 0.5, pad: PAD("pad", {vel: 0.5}), bass: BASS("half", {vel: 0.55}), mel: MEL("bell", "sparse", 0.3), arp: ARP("harp", 4, "up", 0.35, {vel: 0.4})}],
  ["shore_day", {mode: "mixolydian", root: 50, bpm: 66, beats: 6, stepsPerBeat: 2, prog: [0, 3, 0, 4], reverb: 0.35, pad: PAD("airpad", {vel: 0.5}), bass: BASS("walk", {vel: 0.6}), mel: MEL("flute", "mid", 0.5), arp: ARP("marimba", 2, "updown", 0.7, {vel: 0.45}), perc: [P("shaker", "x.xx.xx.xx.x", 0.5), P("doumbek", "x.....x.....", 0.4)]}],
  ["shore_night", {mode: "lydian", root: 50, bpm: 48, beats: 6, stepsPerBeat: 2, prog: [0, 3, 0, 4], reverb: 0.55, pad: PAD("airpad", {vel: 0.5}), bass: BASS("half", {vel: 0.5}), mel: MEL("bell", "sparse", 0.3), arp: ARP("harp", 3, "up", 0.5, {vel: 0.4})}],
  ["dunes_day", {mode: "harmMinor", root: 57, bpm: 92, prog: [0, 0, 3, 4], reverb: 0.25, pad: PAD("strings", {vel: 0.45}), bass: BASS("sync", {vel: 0.7}), mel: MEL("reed", "mid", 0.5), perc: [P("doumbek", "x..x..x...x.x...", 0.6), P("shaker", "x.x.x.x.x.x.x.x.", 0.4), P("tom", "............x...", 0.4)]}],
  ["dunes_night", {mode: "phrygian", root: 57, bpm: 64, prog: [0, 0, 1, 0], reverb: 0.5, pad: PAD("pad", {vel: 0.5}), bass: BASS("half", {vel: 0.55}), mel: MEL("reed", "sparse", 0.3, {vel: 0.7}), arp: ARP("harp", 4, "skip", 0.35, {vel: 0.4}), perc: [P("doumbek", "x.......x.......", 0.4)]}],
  ["frost_day", {mode: "lydian", root: 52, bpm: 76, prog: [0, 4, 5, 3], reverb: 0.5, pad: PAD("airpad"), bass: BASS("half", {vel: 0.5}), mel: MEL("glock", "mid", 0.4), arp: ARP("harp", 4, "updown", 0.6, {vel: 0.45}), perc: [P("hat", "....x.......x...", 0.4)]}],
  ["frost_night", {mode: "minor", root: 52, bpm: 54, prog: [0, 5, 3, 4], reverb: 0.65, pad: PAD("strings", {vel: 0.45, every: 2}), bass: BASS("half", {vel: 0.45}), mel: MEL("bell", "sparse", 0.25), arp: ARP("glock", 4, "up", 0.4, {vel: 0.4})}],
  ["bog_day", {mode: "dorian", root: 50, bpm: 70, beats: 3, prog: [0, 3, 0, 4], reverb: 0.35, pad: PAD("pad", {vel: 0.45}), bass: BASS("walk", {vel: 0.65}), mel: MEL("reed", "mid", 0.45, {vel: 0.7}), arp: ARP("marimba", 3, "skip", 0.6, {vel: 0.4}), perc: [P("wood", "x.....x.....", 0.5), P("tom", "......x..x..", 0.3)]}],
  ["bog_night", {mode: "phrygian", root: 50, bpm: 56, beats: 3, prog: [0, 1, 0, 4], reverb: 0.5, pad: PAD("drone", {vel: 0.5, every: 2}), bass: BASS("half", {vel: 0.5}), mel: MEL("flute", "sparse", 0.3, {vel: 0.6})}],
  ["sky_day", {mode: "lydian", root: 60, bpm: 88, prog: [0, 4, 1, 3], reverb: 0.5, pad: PAD("airpad", {vel: 0.5}), bass: BASS("root", {vel: 0.45}), mel: MEL("glock", "mid", 0.45), arp: ARP("harp", 2, "up", 0.7, {vel: 0.45}), perc: [P("shaker", "x.x.x.x.x.x.x.x.", 0.4)]}],
  ["sky_night", {mode: "majPent", root: 60, bpm: 56, prog: [0, 2, 4, 2], reverb: 0.7, pad: PAD("airpad", {vel: 0.45, every: 2}), bass: BASS("half", {vel: 0.35}), mel: MEL("bell", "sparse", 0.25), arp: ARP("glock", 4, "up", 0.4, {vel: 0.35})}],
];

/** Underground tracks, named like the biomes in world/biomes.js. */
const UNDERGROUND = [
  ["dirt", {mode: "dorian", root: 50, bpm: 72, prog: [0, 6, 3, 4], reverb: 0.4, pad: PAD("pad", {vel: 0.4}), bass: BASS("root", {vel: 0.6}), mel: MEL("pluck", "sparse", 0.35, {oct: 0}), perc: [P("wood", "....x.......x...", 0.35)]}],
  ["caverns", {mode: "minor", root: 45, bpm: 54, prog: [0, 5, 3, 6], reverb: 0.6, pad: PAD("pad", {vel: 0.55, every: 2}), bass: BASS("half", {vel: 0.5, oct: -1}), mel: MEL("bell", "sparse", 0.18, {vel: 0.6})}],
  ["glowcap", {mode: "lydian", root: 54, bpm: 62, prog: [0, 4, 1, 5], reverb: 0.6, pad: PAD("choir", {vel: 0.4, every: 2}), bass: BASS("half", {vel: 0.45}), mel: MEL("bell", "sparse", 0.25), arp: ARP("glock", 3, "skip", 0.5, {vel: 0.4, oct: 2})}],
  ["frost_caverns", {mode: "wholeTone", root: 50, bpm: 50, prog: [0, 2, 1, 3], reverb: 0.7, pad: PAD("airpad", {vel: 0.45, every: 2}), bass: BASS("half", {vel: 0.4}), mel: MEL("glock", "sparse", 0.2, {oct: 2}), arp: ARP("bell", 4, "up", 0.3, {vel: 0.35, oct: 1})}],
  ["sand_caverns", {mode: "harmMinor", root: 52, bpm: 80, prog: [0, 0, 5, 4], reverb: 0.4, pad: PAD("strings", {vel: 0.35, every: 2}), bass: BASS("sync", {vel: 0.6}), mel: MEL("reed", "sparse", 0.3, {vel: 0.65, oct: 0}), perc: [P("doumbek", "x..x....x.x.....", 0.5), P("tom", "........x.......", 0.35)]}],
  ["amberhive", {mode: "mixolydian", root: 53, bpm: 100, prog: [0, 3, 4, 3], reverb: 0.3, pad: PAD("buzz", {vel: 0.4}), bass: BASS("pulse", {vel: 0.55}), mel: MEL("pluck", "mid", 0.4), arp: ARP("marimba", 2, "updown", 0.8, {vel: 0.45}), perc: [P("shaker", "x.x.x.x.x.x.x.x.", 0.4), P("wood", "..x.....x.......", 0.4)]}],
  ["glimmerdeep", {mode: "lydian", root: 57, bpm: 58, prog: [0, 4, 3, 1], reverb: 0.65, pad: PAD("airpad", {vel: 0.45, every: 2}), bass: BASS("half", {vel: 0.45}), mel: MEL("bell", "sparse", 0.3, {oct: 2}), arp: ARP("glock", 2, "skip", 0.45, {vel: 0.35})}],
  ["cinderdeep", {mode: "phrygian", root: 52, bpm: 66, prog: [0, 1, 0, 4], reverb: 0.5, pad: PAD("drone", {vel: 0.6, every: 2}), bass: BASS("pulse", {inst: "growl", vel: 0.55}), mel: MEL("horn", "sparse", 0.3, {oct: 0, vel: 0.6}), perc: [P("taiko", "x.......x..x....", 0.55)]}],
  ["vault", {mode: "harmMinor", root: 48, bpm: 60, prog: [0, 0, 1, 0], reverb: 0.55, pad: PAD("strings", {vel: 0.3, every: 2}), bass: BASS("half", {vel: 0.45}), mel: MEL("bell", "sparse", 0.22, {oct: 2, vel: 0.55}), perc: [P("tick", "x...x...x...x...", 0.4)]}],
];

/** The title screen: a warm theme in a major key, eight bars. */
const TITLE = [
  ["title", {mode: "major", root: 50, bpm: 84, prog: [0, 4, 5, 2, 3, 0, 3, 4], reverb: 0.4, pad: PAD("strings", {vel: 0.5}), bass: BASS("walk", {vel: 0.6}), mel: MEL("flute", "mid", 0.55, {vel: 0.85}), arp: ARP("harp", 2, "up", 0.85, {vel: 0.45}), perc: [P("kick", "x.......x.......", 0.35), P("shaker", "x.x.x.x.x.x.x.x.", 0.4)]}],
];

/** Boss tracks, named like the `music` field of data/bosses.js. Layers with `min` join at that phase; tempo rises by tempoPerLevel per level. */
const BOSS = [
  ["boss_vigil", {mode: "minor", root: 45, bpm: 104, prog: [0, 5, 3, 4], reverb: 0.4, tempoPerLevel: 0.06, pad: PAD("strings", {vel: 0.5}), bass: BASS("pulse", {inst: "growl", vel: 0.5, oct: -1}), mel: MEL("bell", "mid", 0.4, {min: 2}), arp: ARP("pluck", 2, "up", 0.6, {min: 2}), perc: [P("kick", "x...x...x...x...", 0.6), P("hat", "..x...x...x...x.", 0.45, {min: 2}), P("snare", "....x.......x...", 0.5, {min: 3})]}],
  ["boss_tunnelmaw", {mode: "phrygian", root: 52, bpm: 96, prog: [0, 1, 0, 4], reverb: 0.4, tempoPerLevel: 0.06, pad: PAD("drone", {vel: 0.6, every: 2}), bass: BASS("sync", {inst: "growl", vel: 0.6}), mel: MEL("horn", "mid", 0.4, {oct: 0, min: 2}), perc: [P("taiko", "x..x..x.x.......", 0.65), P("tom", "..x...x...x...x.", 0.45, {min: 2}), P("clap", "....x.......x...", 0.4, {min: 3})]}],
  ["boss_amberwing", {mode: "harmMinor", root: 57, bpm: 128, prog: [0, 3, 4, 0], reverb: 0.3, tempoPerLevel: 0.05, pad: PAD("buzz", {vel: 0.45}), bass: BASS("pulse", {vel: 0.6}), mel: MEL("reed", "dense", 0.5, {min: 2, vel: 0.65}), arp: ARP("marimba", 2, "updown", 0.9, {vel: 0.45}), perc: [P("hat", "x.x.x.x.x.x.x.x.", 0.4), P("kick", "x...x...x...x...", 0.55, {min: 2}), P("snare", "....x.......x...", 0.5, {min: 3})]}],
  ["boss_rimeheart", {mode: "minor", root: 50, bpm: 80, prog: [0, 5, 3, 4], reverb: 0.55, tempoPerLevel: 0.07, pad: PAD("choir", {vel: 0.55, every: 2}), bass: BASS("half", {inst: "growl", vel: 0.5}), mel: MEL("glock", "mid", 0.4, {min: 2, oct: 2}), arp: ARP("harp", 2, "updown", 0.6, {min: 2}), perc: [P("taiko", "x.......x.......", 0.65), P("cymbal", "x...............", 0.5, {min: 3}), P("tom", "............x...", 0.4, {min: 2})]}],
  ["boss_gearwright", {mode: "dorian", root: 52, bpm: 120, prog: [0, 3, 0, 4], reverb: 0.25, tempoPerLevel: 0.06, pad: PAD("strings", {vel: 0.35}), bass: BASS("sync", {inst: "growl", vel: 0.55}), mel: MEL("pluck", "dense", 0.45, {min: 2}), arp: ARP("marimba", 2, "skip", 0.8, {vel: 0.45}), perc: [P("anvil", "x...x...x...x...", 0.5), P("tick", "x.x.x.x.x.x.x.x.", 0.35), P("snare", "....x.......x...", 0.4, {min: 3})]}],
  ["boss_pyrrhos", {mode: "phrygian", root: 52, bpm: 108, prog: [0, 1, 4, 0], reverb: 0.45, tempoPerLevel: 0.06, pad: PAD("choir", {vel: 0.5}), bass: BASS("pulse", {inst: "growl", vel: 0.6}), mel: MEL("horn", "mid", 0.45, {oct: 0}), perc: [P("taiko", "x..x....x.x.....", 0.65), P("tom", "..x...x...x...x.", 0.45, {min: 2}), P("cymbal", "x...............", 0.5, {min: 3})]}],
  ["boss_sovereign", {mode: "harmMinor", root: 50, bpm: 76, prog: [0, 5, 3, 4], reverb: 0.6, tempoPerLevel: 0.08, pad: PAD("choir", {vel: 0.65, every: 2}), bass: BASS("half", {inst: "growl", vel: 0.55}), mel: MEL("strings", "mid", 0.45, {min: 2}), arp: ARP("bell", 2, "up", 0.6, {min: 2, vel: 0.4}), perc: [P("taiko", "x.......x.......", 0.6), P("clap", "....x.......x...", 0.4, {min: 3})]}],
];

/** World event tracks. Keys match the event keys of core/events.js. */
const EVENTS = [
  ["event_gloam_moon", {mode: "phrygian", root: 52, bpm: 58, prog: [0, 1, 0, 4], reverb: 0.65, pad: PAD("choir", {vel: 0.55, every: 2}), bass: BASS("half", {vel: 0.5}), mel: MEL("bell", "sparse", 0.25, {oct: 2}), arp: ARP("glock", 4, "skip", 0.35, {vel: 0.35}), perc: [P("tom", "x...............", 0.4)]}],
  ["event_gremlin_raid", {mode: "minor", root: 50, bpm: 112, prog: [0, 0, 5, 4], reverb: 0.25, bass: BASS("pulse", {vel: 0.55}), mel: MEL("horn", "mid", 0.5, {oct: 0}), perc: [P("march", "x.xxx.xxx.xx.x.x", 0.6), P("kick", "x...x...x...x...", 0.5), P("taiko", "x.......x.......", 0.45)]}],
  ["event_starfall", {mode: "lydian", root: 60, bpm: 60, prog: [0, 4, 1, 3], reverb: 0.75, pad: PAD("airpad", {vel: 0.45, every: 2}), bass: BASS("half", {vel: 0.3}), mel: MEL("bell", "sparse", 0.25, {oct: 1}), arp: ARP("glock", 2, "up", 0.5, {vel: 0.35, oct: 2})}],
];

/** All tracks by name. */
export const TRACKS = Object.fromEntries([...SURFACE, ...UNDERGROUND, ...TITLE, ...BOSS, ...EVENTS].map(([name, spec]) => [name, defineTrack(name, spec)]));

/**
 * Stings: short one-shot phrases over silence. Each note is [seconds from start, MIDI note, duration seconds, instrument, velocity].
 * `length` is how long the music director keeps the loops silent so the sting is heard alone.
 */
export const STINGS = {
  death: {length: 5.5, notes: [[0, 69, 1.2, "bell", 0.9], [0.9, 65, 1.2, "bell", 0.8], [1.8, 64, 1.5, "bell", 0.7], [2.7, 57, 2.5, "bell", 0.8], [0, 45, 4.5, "pad", 0.8], [0, 52, 4.5, "pad", 0.6], [1.8, 40, 3.5, "drone", 0.8]]},
  victory: {length: 5, notes: [[0, 67, 0.4, "horn", 0.9], [0.25, 72, 0.4, "horn", 0.9], [0.5, 76, 0.5, "horn", 0.95], [0.9, 79, 1.6, "horn", 1], [0.9, 67, 2.6, "strings", 0.9], [0.9, 72, 2.6, "strings", 0.8], [0.9, 76, 2.6, "strings", 0.8], [1.2, 88, 1.8, "bell", 0.8], [1.5, 91, 2, "bell", 0.7], [0.9, 43, 2.6, "bass", 0.9]]},
};
