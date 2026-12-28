/**
 * Recorded sound effects. The effect library (`index.js`) was synthesized; the sounds a player hears most are now built from recordings
 * (CC0 packs, cut, levelled and processed offline by `agents/.scratchpad/voxel2/sfx/build.py`, sources in `agents/.scratchpad/voxel2/sfx/sources.md`).
 * The build writes a few opus atlases (one file per group, many takes each) and `samples/index.js` (where each take lives). An atlas is
 * fetched and decoded when its group is first wanted: the groups of the first seconds of play (`EAGER_GROUPS`) when the audio starts, the
 * others when a sound of the group is first asked for (all 8 base groups decoded are about 176 MB of samples, the creature group alone 78 MB,
 * so a session that never hears a creature never pays for it). A take is played straight out of its decoded atlas (start offset and length), so
 * no take is copied and each atlas sits in memory once. A play picks a take (never the same twice in a row), then adds a small random rate and
 * low-pass change, so ten steps never sound like one file ten times.
 *
 * Layers (`samples/layers.js`, built by `agents/.scratchpad/voxel_sound/tools/build_layers.py`) are recorded parts that layered designs
 * combine (a gun's crack and body, a magazine going in, an outdoor tail). They are not sounds by themselves; `playLayer` plays one. Their
 * atlases are decoded only when a group is first wanted (`wantGroup`: the first gun sound, or the player picking up a gun).
 *
 * Until the atlases are decoded (or when they cannot be: tests, offline contexts), the synthesized version of the same name plays. Names
 * that only exist as recordings are registered by `registerSamples` too.
 */
import {pickRound} from "./vary.js";
import {SAMPLE_ATLASES} from "./samples/index.js";
import {LAYER_ATLASES} from "./samples/layers.js";

/** Semitones of random pitch change when the recipe does not say (a tenth of a semitone is about what a listener can hear). */
const DEFAULT_PITCH_JITTER = 0.5;
/** Random level change of a play, as a factor range around 1 (+-1 dB). */
const LEVEL_SPREAD = 0.12;
/** Seconds of silence kept after a take for the stop time (the take already fades to zero; this only avoids cutting a filter tail). */
const STOP_PAD = 0.03;
/** Level of a play whose `intensity` option is 0, against one with intensity 1 (soft landings and light taps are quieter, never silent). */
const MIN_INTENSITY_LEVEL = 0.45;
/**
 * Highest sample a play of a take may reach at full volume: the build's own soft-limit ceiling (0.89 of full scale). The random level spread
 * (+1 dB) on a take that the build already limited at 0.89 reached 0.98 (break_glass, break_clay), into the master limiter and soft clipper,
 * so the spread is held back on the loudest takes. Hard reason: clipping.
 */
const PLAY_CEILING = 0.89;
/**
 * Sounds whose takes are levelled again when they are loaded, to their family target (dB, the build's targets) on the game's meter
 * (`windowLoudnessDb`). The build levels a take with a 35 Hz high-passed meter over the take itself; the game's meter (also the one of
 * `agents/.scratchpad/voxel2/sfx/measure.cjs`) reads the loudest 100 ms above 150 Hz, and read these far under target: ui_click -7.2 dB (takes
 * of 7 to 53 ms are short against the window), mob_cat_purr -8.5 dB (most of a purr is under 150 Hz).
 */
export const METER_TARGETS = {ui_click: -31, mob_cat_purr: -26};
/** The game's loudness meter: a one-pole high-pass at METER_HIGHPASS Hz, then the loudest METER_WINDOW seconds of RMS, every METER_HOP seconds. */
const METER_HIGHPASS = 150, METER_WINDOW = 0.1, METER_HOP = 0.01;

/** Decoded takes: sound or layer name -> {buffer: the decoded atlas, at: [[start s, duration s]], peaks, gains, jit, lp, group}. */
const BANK = new Map();
/** Group -> audio clock time (seconds) of its last play or decode: a group nobody plays for a while gives its atlases back (`releaseIdleGroups`). */
const LAST_USED = new Map();
/**
 * Seconds of audio clock a decoded group may go unplayed before `releaseIdleGroups` lets it go. A group is up to 78 MB of decoded samples (the creature group), and a long
 * flight over several biomes decoded 150 MB more than the start held; the sound plays from its synthesized version for a moment when the group is wanted again.
 */
export const IDLE_RELEASE_SECONDS = 300;
/** Groups being decoded or decoded (base recordings and layers): group -> Promise. */
const GROUPS = new Map();
/** Every atlas file: the base recordings (samples/index.js) and the layers (samples/layers.js). Group names are unique across both. */
const ATLASES = [...SAMPLE_ATLASES, ...LAYER_ATLASES];
/** Base recorded sound name -> the group of its atlas. */
const GROUP_OF_SOUND = new Map(SAMPLE_ATLASES.flatMap(a => Object.keys(a.takes).map(name => [name, a.group])));
/**
 * Groups decoded as soon as the audio starts: what is heard in the first seconds of play (menu clicks, steps, digging and placing). Every other
 * group decodes when a sound of it is first asked for; until then (a fraction of a second) the synthesized version of the sound plays.
 */
export const EAGER_GROUPS = ["ui", "material"];
/** The live audio context and file fetcher that `loadSamples` was given: only plays on that context start decoding groups (offline renders and tests never do). */
let live = null;

/**
 * Query. The decoded takes of a sound or layer, or undefined while they are not loaded.
 *
 * @param {string} name
 * @returns {{buffer: AudioBuffer, at: number[][], peaks: number[], gains: number[], jit: number, lp: number[]|null}|undefined}
 */
export function sampleOf(name) { return BANK.get(name); }

/**
 * Query. Bytes of decoded audio held by the bank (each atlas counted once): what the recordings cost in memory.
 *
 * @returns {{bytes: number, atlases: number, seconds: number}}
 */
export function bankMemory() {
  const atlases = new Set([...BANK.values()].map(e => e.buffer));
  let bytes = 0, seconds = 0;
  for (const b of atlases) { bytes += b.length * b.numberOfChannels * Float32Array.BYTES_PER_ELEMENT; seconds += b.duration; }
  return {bytes, atlases: atlases.size, seconds};
}

/** Query. Number of recorded sounds (not layers) in the bank so far (0 before `loadSamples` is done). */
export function sampleCount() { return [...BANK.keys()].filter(name => GROUP_OF_SOUND.has(name)).length; }

/**
 * Pure function. The playback rate of a play: pitch option times a random semitone offset.
 *
 * @param {number} pitch - the play's pitch option (1 = as recorded)
 * @param {number} jitterSemis - half range of the random offset in semitones
 * @param {() => number} rand - uniform random in [0, 1)
 * @returns {number}
 * @example rateFor(1, 0, () => 0.3) // 1
 * @example rateFor(1.5, 1, () => 1) // 1.5 * 2^(1/12), about 1.59
 */
export function rateFor(pitch, jitterSemis, rand) { return pitch * 2 ** (((rand() * 2 - 1) * jitterSemis) / 12); }

/**
 * Pure function. The level of a play from its `intensity` option (undefined = full) and a random spread.
 *
 * @param {number|undefined} intensity - 0..1
 * @param {() => number} rand
 * @returns {number}
 * @example levelFor(undefined, () => 0.5) // 1
 * @example levelFor(0, () => 0.5) // 0.45
 */
export function levelFor(intensity, rand) {
  const base = intensity === undefined ? 1 : MIN_INTENSITY_LEVEL + (1 - MIN_INTENSITY_LEVEL) * Math.min(1, Math.max(0, intensity));
  return base * (1 + (rand() * 2 - 1) * LEVEL_SPREAD);
}

/**
 * Pure function. The level of a play, held back so the take's peak stays at or under PLAY_CEILING.
 *
 * @param {number} level - from `levelFor`
 * @param {number} peak - the take's highest absolute sample, after its levelling gain
 * @returns {number}
 * @example ceilingLevel(1.1, 0.5) // 1.1 (0.55 is under the ceiling)
 * @example ceilingLevel(1.12, 0.885) // 1.0056 (0.89 / 0.885: the take of break_glass that reached 0.98)
 */
export function ceilingLevel(level, peak) { return Math.min(level, PLAY_CEILING / peak); }

/**
 * Pure function. Loudness in dB of a mono signal on the game's meter: one-pole high-pass at METER_HIGHPASS Hz, then the loudest RMS over a
 * window of METER_WINDOW seconds (moved by METER_HOP); a signal shorter than the window is measured as if padded with silence.
 *
 * @param {Float32Array} data - samples
 * @param {number} sampleRate - Hz
 * @returns {number} dB of full scale
 * @example windowLoudnessDb(Float32Array.from({length: 4410}, (_, i) => Math.sin(i * 2 * Math.PI * 1000 / 44100)), 44100) // about -3.2 (a full-scale 1 kHz sine)
 * @example windowLoudnessDb(Float32Array.from({length: 441}, (_, i) => Math.sin(i * 2 * Math.PI * 1000 / 44100)), 44100) // about -13.2 (the same sine for 10 ms)
 */
export function windowLoudnessDb(data, sampleRate) {
  const a = Math.exp(-2 * Math.PI * METER_HIGHPASS / sampleRate), w = Math.round(sampleRate * METER_WINDOW), hop = Math.round(sampleRate * METER_HOP);
  const hp = new Float32Array(Math.max(data.length, w));
  let px = 0, py = 0;
  data.forEach((x, i) => { py = a * (py + x - px); px = x; hp[i] = py; });
  let best = 0;
  for (let i = 0; i + w <= hp.length; i += hop) { let sum = 0; for (let j = i; j < i + w; j++) sum += hp[j] ** 2; best = Math.max(best, sum); }
  return 10 * Math.log10(best / w + 1e-24);
}

/**
 * Command. Plays one take of a recorded sound into the voice (see audio.js `play`): random take, rate and low-pass; extends `v.end`.
 *
 * @param {object} v - the voice
 * @param {string} name - sound name (key of the bank)
 * @param {{takes: AudioBuffer[], peaks: number[], gains: number[], jit: number, lp: number[]|null}} entry
 */
export function playTake(v, name, entry) {
  const {ctx} = v.k, take = pickRound(`take:${name}`, entry.at.length, v.rand), [start, length] = entry.at[take];
  LAST_USED.set(entry.group, ctx.currentTime);
  const rate = rateFor(v.pitch, entry.jit, v.rand) * (v.o.size ? v.o.size ** -0.4 : 1);
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = entry.buffer; src.playbackRate.value = rate;
  const levelling = entry.gains[take];
  gain.gain.value = levelling * ceilingLevel(levelFor(v.o.intensity, v.rand), entry.peaks[take] * levelling);
  let tail = src;
  if (entry.lp) { // a different brightness every time: cut-off between the recipe's two corners
    const lp = ctx.createBiquadFilter(), [lo, hi] = entry.lp;
    lp.type = "lowpass"; lp.frequency.value = lo + (hi - lo) * v.rand(); lp.Q.value = 0.5;
    tail.connect(lp); tail = lp;
  }
  tail.connect(gain); gain.connect(v.out);
  const dur = length / rate;
  src.start(v.t, start, length); src.stop(v.t + dur + STOP_PAD);
  v.end = Math.max(v.end, v.t + dur);
}

/**
 * Command. Plays one take of a layer into the voice (or into `o.out`), at `o.at` seconds after the voice start. Returns the take index
 * (so an echo can repeat the same take), or -1 when the layer is not decoded yet (the caller plays its fallback).
 *
 * @param {object} v - the voice
 * @param {string} key - layer name
 * @param {{at?: number, g?: number, rate?: number, jit?: number, lp?: number, hp?: number, take?: number, out?: AudioNode}} [o]
 *   g: level; rate: playback rate on top of the voice pitch; jit: semitones of random pitch (default the layer's); lp, hp: filter corners Hz
 * @returns {number}
 */
export function playLayer(v, key, o = {}) {
  const entry = BANK.get(key);
  if (!entry) return -1;
  const {ctx} = v.k, take = o.take ?? pickRound(`layer:${key}`, entry.at.length, v.rand), [start, length] = entry.at[take];
  LAST_USED.set(entry.group, ctx.currentTime);
  const t = v.t + (o.at ?? 0), rate = rateFor(v.pitch * (o.rate ?? 1), o.jit ?? entry.jit, v.rand);
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = entry.buffer; src.playbackRate.value = rate;
  gain.gain.value = (o.g ?? 1) * entry.gains[take];
  let tail = src;
  for (const [type, f] of [["lowpass", o.lp], ["highpass", o.hp]]) {
    if (!f) continue;
    const filt = ctx.createBiquadFilter();
    filt.type = type; filt.frequency.value = f; filt.Q.value = 0.5;
    tail.connect(filt); tail = filt;
  }
  tail.connect(gain); gain.connect(o.out ?? v.out);
  const dur = length / rate;
  src.start(t, start, length); src.stop(t + dur + STOP_PAD);
  v.end = Math.max(v.end, t + dur);
  return take;
}

/**
 * Command. Stores the takes of a decoded atlas in the bank (no copies: a take is a start and a length inside the atlas).
 *
 * @param {AudioBuffer} atlas - decoded atlas
 * @param {object} takes - the atlas entry of `samples/index.js` or `samples/layers.js`: {name: {jit, lp, gain, at: [[start s, duration s], ...]}}
 * @param {string} group - the group of the atlas
 */
function bankAtlas(atlas, takes, group) {
  const sr = atlas.sampleRate, data = atlas.getChannelData(0);
  for (const [name, {jit = DEFAULT_PITCH_JITTER, lp = null, gain = 0, at}] of Object.entries(takes)) {
    const views = at.map(([start, dur]) => data.subarray(Math.round(start * sr), Math.round((start + dur) * sr)));
    const peaks = views.map(x => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0));
    const target = METER_TARGETS[name], gains = views.map(x => 10 ** (gain / 20) * (target === undefined ? 1 : 10 ** ((target - windowLoudnessDb(x, sr)) / 20)));
    BANK.set(name, {buffer: atlas, at, peaks, gains, jit, lp, group});
  }
}

/** Query (network). Fetches a file's bytes; rejects on an HTTP error. */
async function fetchBytesOf(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`sound atlas ${url}: HTTP ${r.status}`);
  return r.arrayBuffer();
}

/** Layer name -> its group (from the generated atlas list). */
const LAYER_GROUP = new Map(LAYER_ATLASES.flatMap(a => Object.keys(a.takes).map(key => [key, a.group])));

/**
 * Pure function (reads the generated atlas list, a constant). The group whose atlas holds a layer, or undefined.
 *
 * @param {string} key - layer name
 * @returns {string|undefined}
 * @example groupOfLayer("gun_pistol") // "weapon"
 * @example groupOfLayer("blast_big") // "blast"
 */
export function groupOfLayer(key) { return LAYER_GROUP.get(key); }

/**
 * Command (network, fills the bank). Decodes the atlases of a group (a base group such as "creature" or a layer group such as "weapon") the
 * first time it is wanted; later calls return the same promise. A failed fetch or decode rejects (the caller lets it reach the console; the
 * sounds keep their synthesized fallback).
 *
 * @param {BaseAudioContext} ctx - decodes
 * @param {string} group - e.g. "weapon", "creature"
 * @param {(url: string) => Promise<ArrayBuffer>} [fetchBytes]
 * @returns {Promise<number>} takes banked for the group
 */
export function wantGroup(ctx, group, fetchBytes = fetchBytesOf) {
  if (!GROUPS.has(group)) {
    const atlases = ATLASES.filter(a => a.group === group);
    if (!atlases.length) throw new Error(`wantGroup: no sound group "${group}"`);
    GROUPS.set(group, Promise.all(atlases.map(async ({url, takes}) => {
      bankAtlas(await ctx.decodeAudioData(await fetchBytes(url)), takes, group);
      LAST_USED.set(group, ctx.currentTime);
      return Object.keys(takes).length;
    })).then(counts => counts.reduce((a, b) => a + b, 0)));
  }
  return GROUPS.get(group);
}

/**
 * Command (frees memory). Lets go of the decoded atlases of every group that was decoded or played more than `idle` seconds of audio clock ago, except the groups of
 * the first seconds of play (EAGER_GROUPS: steps, clicks, digging go on all the time). A sound of a released group asks for its group again (`wantSound`) and plays
 * its synthesized version meanwhile, as at its first play. A voice that is playing from a released atlas goes on to its end (it holds the buffer).
 *
 * @param {number} now - the audio clock, seconds (ctx.currentTime)
 * @param {number} [idle] - seconds a group may stay unplayed
 * @returns {string[]} the groups released
 */
export function releaseIdleGroups(now, idle = IDLE_RELEASE_SECONDS) {
  const released = [];
  for (const [group, last] of LAST_USED) {
    if (EAGER_GROUPS.includes(group) || now - last <= idle) continue;
    for (const atlas of ATLASES) if (atlas.group === group) for (const name of Object.keys(atlas.takes)) BANK.delete(name);
    GROUPS.delete(group); LAST_USED.delete(group); released.push(group);
  }
  return released;
}

/**
 * Command (network, fills the bank). Starts the audio's recordings: remembers the live context (from now on a play of a recorded sound whose
 * group is not decoded asks for the group) and decodes the groups in `groups`. Rejects when a file cannot be fetched or decoded (the
 * synthesized effects keep working; the caller lets the rejection reach the console).
 *
 * @param {BaseAudioContext} ctx - decodes (a suspended AudioContext is fine)
 * @param {(url: string) => Promise<ArrayBuffer>} [fetchBytes] - how to get a file (default: fetch)
 * @param {string[]} [groups] - groups to decode now (default `EAGER_GROUPS`)
 * @returns {Promise<number>} number of recorded sounds in the bank
 */
export async function loadSamples(ctx, fetchBytes = fetchBytesOf, groups = EAGER_GROUPS) {
  live = {ctx, fetchBytes};
  await Promise.all(groups.map(group => wantGroup(ctx, group, fetchBytes)));
  return sampleCount();
}

/**
 * Command. A recorded sound was asked for while its take is not in the bank: starts decoding its group (live context only). The caller plays
 * the synthesized version this time.
 *
 * @param {BaseAudioContext} ctx - the context of the play
 * @param {string} name - recorded sound name
 */
function wantSound(ctx, name) { if (ctx === live?.ctx) wantGroup(ctx, GROUP_OF_SOUND.get(name), live.fetchBytes); }

/**
 * Command. Makes every recorded name play its recording (the synthesized `run` of the same name, when there is one, stays as the
 * fallback until the takes are loaded). Names without a synthesized version are registered here.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} table - audio.js `SFX` table (`{name: {run, wet, trim}}`)
 */
export function registerSamples(sfx, table) {
  for (const {takes} of SAMPLE_ATLASES) {
    for (const [name, {wet = 0}] of Object.entries(takes)) {
      const old = table[name], fallback = old?.run ?? (() => {});
      // the recorded take carries its own level (set by the build, or by METER_TARGETS), so the trim of the synthesized sound does not apply
      const {run, wet: oldWet, trim, ...extra} = old ?? {}; // keep range, choke and duck of the synthesized entry
      sfx(name, v => { const entry = BANK.get(name); if (entry) return playTake(v, name, entry); wantSound(v.k.ctx, name); return fallback(v); }, oldWet ?? wet, 1, extra);
    }
  }
}
