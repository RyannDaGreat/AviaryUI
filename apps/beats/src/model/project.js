/**
 * The project model: plain JSON that is saved to a .pbeats file, held in the app store, and read by the audio engine.
 *
 * project = {
 *   format: "penguin-beats", version: 1, name, bpm, timeSig: {num, den}, swing (0..1),
 *   channels:  [{id, name, color, instrument: {type, params}, volume, pan, mute, solo, mixer (mixer track id), rootPitch}],
 *   patterns:  [{id, name, color, length (ticks), notes: {[channelId]: [{id, tick, dur, pitch, vel (0..1)}]}}],
 *   tracks:    [{name, color, mute, solo}]                     playlist rows, addressed by index
 *   clips:     [{id, track (index), start, length, type: "pattern", ref: patternId, offset}]
 *            | [{id, track, start, length, type: "automation", ref: automationId}]
 *   automations: [{id, name, color, target: {scope, id, param, effect?}, points: [{tick, value (0..1)}]}]
 *   mixer:     [{id, name, color, volume, pan, mute, solo, effects: [{id, type, enabled, params}], out (bool: to master), sends: [{to, amount}]}]
 *              mixer[0] is the master, id "master".
 *   loop:      {enabled, start, end} (ticks, song mode)
 *   samples:   {[id]: {name, mime, data (base64)}}        user samples; sampler `sample: "user:<id>"`
 * }
 * Ticks: see time.js (PPQ 96, step = 24). A pattern clip repeats its pattern every pattern length from `offset`.
 * Automation targets: {scope: "channel", id, param}  (volume, pan, or any numeric instrument param, e.g. cutoff)
 *                     {scope: "mixer", id, param}    (volume, pan)
 *                     {scope: "effect", id: mixerTrackId, effect: effectId, param}
 * Automation values are knob travel 0..1, mapped through the param's spec (specs.js toNormal/fromNormal).
 */
import {INSTRUMENTS, EFFECTS, defaults} from "./specs.js";
import {barTicks, swingOffset} from "./time.js";
import {playlistAudibility} from "./solo.js";

export const FORMAT = "penguin-beats";
export const VERSION = 1;
export const MASTER = "master";
export const FILE_EXTENSION = ".pbeats";

/** Clip and channel colours: user data saved in the file, so plain hex, readable on light and dark surfaces. */
export const PALETTE = ["#e0685f", "#e8955a", "#d9b44a", "#8fc35b", "#4fb39a", "#4aa6d6", "#6f83e0", "#a173d9", "#d46fb4", "#8a96a8"];

let counter = 0;
/**
 * Near-pure function (advances a module counter and reads the clock). A short unique id.
 *
 * Examples:
 *     >>> uid()  // "k3f9a2-1"
 */
export function uid() {
  counter += 1;
  return `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 5)}-${counter}`;
}

/**
 * Pure function (apart from the id). A channel playing an instrument, routed to a mixer track.
 *
 * Args:
 *     name (string), type (string): instrument type (INSTRUMENTS key), params (object): overrides of the type's defaults,
 *     extra (object): any channel field (color, volume, pan, mixer, rootPitch, id)
 *
 * Examples:
 *     >>> createChannel("Kick", "sampler", {sample: "kick-909"}).instrument.params.sample  // "kick-909"
 */
export function createChannel(name, type, params = {}, extra = {}) {
  if (!INSTRUMENTS[type]) throw new Error(`Unknown instrument type: ${type}`);
  return {id: uid(), name, color: PALETTE[0], instrument: {type, params: {...defaults(INSTRUMENTS[type].specs), ...params}},
    volume: 0.8, pan: 0, mute: false, solo: false, mixer: MASTER, rootPitch: 60, ...extra};
}

/**
 * Pure function (apart from the id). An empty pattern one bar long (or `length` ticks).
 *
 * Examples:
 *     >>> createPattern("Beat", 384).length  // 384
 */
export function createPattern(name, length = 384, extra = {}) {
  return {id: uid(), name, color: PALETTE[5], length, notes: {}, ...extra};
}

/**
 * Pure function (apart from the id). A mixer insert routed to the master, with no effects.
 *
 * Examples:
 *     >>> createMixerTrack("Drums").out  // true
 */
export function createMixerTrack(name, extra = {}) {
  return {id: uid(), name, color: PALETTE[9], volume: 0.8, pan: 0, mute: false, solo: false, effects: [], out: true, sends: [], ...extra};
}

/**
 * Pure function (apart from the id). An insert effect with default params plus overrides.
 *
 * Examples:
 *     >>> createEffect("delay", {mix: 0.3}).params.time  // "1/8d"
 */
export function createEffect(type, params = {}) {
  if (!EFFECTS[type]) throw new Error(`Unknown effect type: ${type}`);
  return {id: uid(), type, enabled: true, params: {...defaults(EFFECTS[type].specs), ...params}};
}

/**
 * Pure function (apart from the id). A note.
 *
 * Examples:
 *     >>> createNote(0, 60, 24, 0.8)  // {id, tick: 0, pitch: 60, dur: 24, vel: 0.8}
 */
export function createNote(tick, pitch, dur, vel = 0.8) {
  return {id: uid(), tick, pitch, dur, vel};
}

/** Playlist rows in a new project; more can be added. */
const DEFAULT_TRACK_COUNT = 12;
/** Mixer inserts in a new project; more can be added. */
const DEFAULT_INSERT_COUNT = 8;

/**
 * Pure function (apart from ids). A new project: a four-piece drum kit and a synth on their own inserts, one empty
 * pattern placed at bar 1, empty playlist rows.
 *
 * Examples:
 *     >>> createProject().channels.length  // 5
 */
export function createProject() {
  const master = createMixerTrack("Master", {id: MASTER, out: false});
  const inserts = Array.from({length: DEFAULT_INSERT_COUNT}, (_, index) => createMixerTrack(`Insert ${index + 1}`));
  const kit = [["Kick", "kick-punch"], ["Clap", "clap"], ["Hat", "hat-closed"], ["Open hat", "hat-open"]];
  const channels = kit.map(([name, sample], index) => createChannel(name, "sampler", {sample}, {color: PALETTE[index], mixer: inserts[index].id}));
  channels.push(createChannel("Synth", "synth", {}, {color: PALETTE[6], mixer: inserts[4].id}));
  inserts.forEach((insert, index) => { insert.name = channels[index]?.name ?? insert.name; });
  const pattern = createPattern("Pattern 1");
  return {
    format: FORMAT, version: VERSION, name: "Untitled", bpm: 124, timeSig: {num: 4, den: 4}, swing: 0,
    channels, patterns: [pattern],
    tracks: Array.from({length: DEFAULT_TRACK_COUNT}, (_, index) => ({name: `Track ${index + 1}`, color: PALETTE[9], mute: false, solo: false})),
    clips: [{id: uid(), track: 0, start: 0, length: pattern.length, type: "pattern", ref: pattern.id, offset: 0}],
    automations: [], mixer: [master, ...inserts], loop: {enabled: false, start: 0, end: 4 * barTicks({num: 4, den: 4})}, samples: {},
  };
}

/**
 * Pure function. Fill missing fields of a loaded project from defaults, so older or hand-written files load. Throws
 * on a file that is not a Penguin Beats project.
 *
 * Examples:
 *     >>> normalizeProject({format: "penguin-beats", channels: [], patterns: []}).bpm  // 124
 */
export function normalizeProject(raw) {
  if (raw?.format !== FORMAT) throw new Error("This file is not a Penguin Beats project.");
  if (raw.version > VERSION) throw new Error(`This project needs a newer Penguin Beats (file version ${raw.version}).`);
  const base = createProject();
  const project = {...base, ...raw, version: VERSION};
  project.channels = (raw.channels ?? []).map(channel => ({...createChannel(channel.name, channel.instrument.type, channel.instrument.params), ...channel,
    instrument: {type: channel.instrument.type, params: {...defaults(INSTRUMENTS[channel.instrument.type].specs), ...channel.instrument.params}}}));
  project.patterns = (raw.patterns ?? []).map(pattern => ({...createPattern(pattern.name), ...pattern, notes: pattern.notes ?? {}}));
  project.mixer = raw.mixer?.length ? raw.mixer.map(track => ({...createMixerTrack(track.name), ...track,
    effects: (track.effects ?? []).map(effect => ({...effect, params: {...defaults(EFFECTS[effect.type].specs), ...effect.params}}))})) : base.mixer;
  project.tracks = raw.tracks?.length ? raw.tracks.map(track => ({solo: false, ...track})) : base.tracks;
  project.clips = raw.clips ?? [];
  project.automations = raw.automations ?? [];
  project.samples = raw.samples ?? {};
  project.loop = {...base.loop, ...raw.loop};
  project.timeSig = {...base.timeSig, ...raw.timeSig};
  return project;
}

/**
 * Pure function. Last tick of the song: the end of its last clip (0 for an empty playlist).
 *
 * Examples:
 *     >>> songLength({clips: [{start: 0, length: 384}, {start: 768, length: 384}]})  // 1152
 */
export function songLength(project) {
  return project.clips.reduce((end, clip) => Math.max(end, clip.start + clip.length), 0);
}

/**
 * Pure function. Value 0..1 of an automation curve at a tick relative to its clip; points sorted by tick, linear between
 * points, held flat before the first and after the last.
 *
 * Examples:
 *     >>> automationValueAt([{tick: 0, value: 0}, {tick: 100, value: 1}], 25)  // 0.25
 *     >>> automationValueAt([{tick: 10, value: 0.3}], 0)                      // 0.3
 */
export function automationValueAt(points, tick) {
  if (!points.length) return null;
  if (tick <= points[0].tick) return points[0].value;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    if (tick <= b.tick) return b.tick === a.tick ? b.value : a.value + (b.value - a.value) * (tick - a.tick) / (b.tick - a.tick);
  }
  return points.at(-1).value;
}

/**
 * Pure function. Every note the song (or one looping pattern) plays, as absolute events sorted by time. Song mode reads
 * pattern clips on tracks that are heard (not muted, and not outside a solo); each clip repeats its pattern every pattern length from its offset. Swing moves
 * off-beat sixteenths late (by their position inside the pattern).
 *
 * Args:
 *     project (object): the project
 *     mode ("song" | "pattern"): what plays
 *     patternId (string): the pattern for pattern mode
 *
 * Returns:
 *     {events: [{tick, channelId, pitch, vel, dur}], length: ticks of one loop}
 *
 * Examples:
 *     >>> // a pattern of length 384 with one kick at 0, clipped twice at 0 and 384:
 *     >>> compileEvents(project, "song").events.map(e => e.tick)  // [0, 384]
 */
export function compileEvents(project, mode, patternId = null) {
  const patterns = new Map(project.patterns.map(pattern => [pattern.id, pattern]));
  const events = [];
  const emit = (pattern, from, to, origin) => {  // notes of one pattern repeated over [from, to), with the pattern's tick 0 at `origin`
    for (const [channelId, notes] of Object.entries(pattern.notes)) {
      for (const note of notes) {
        for (let start = origin + Math.floor((from - origin) / pattern.length) * pattern.length; start < to; start += pattern.length) {
          const tick = start + note.tick + swingOffset(note.tick, project.swing);
          if (start + note.tick >= from && start + note.tick < to) events.push({tick, channelId, pitch: note.pitch, vel: note.vel, dur: note.dur, note});
        }
      }
    }
  };
  if (mode === "pattern") {
    const pattern = patterns.get(patternId);
    if (!pattern) return {events, length: barTicks(project.timeSig)};
    emit(pattern, 0, pattern.length, 0);
    return {events: linkEvents(events.sort((a, b) => a.tick - b.tick)), length: pattern.length};
  }
  const heard = playlistAudibility(project.tracks);
  for (const clip of project.clips) {
    if (clip.type !== "pattern" || heard[clip.track] === false) continue;
    const pattern = patterns.get(clip.ref);
    if (!pattern || pattern.length <= 0) continue;
    emit(pattern, clip.start, clip.start + clip.length, clip.start - (clip.offset ?? 0));
  }
  return {events: linkEvents(events.sort((a, b) => a.tick - b.tick)), length: songLength(project)};
}

/**
 * Command. Give every event of a channel a `next` link to the following event of the same channel (the singing voice
 * joins syllables across notes). The events are the caller's own fresh objects.
 *
 * @param {object[]} events - sorted by tick
 * @returns {object[]} the same list
 * @example linkEvents([{channelId: "a"}, {channelId: "b"}, {channelId: "a"}])[0].next.channelId  // "a" (the third)
 */
export function linkEvents(events) {
  const last = new Map();
  for (const event of events) {
    const previous = last.get(event.channelId);
    if (previous) previous.next = event;
    last.set(event.channelId, event);
  }
  return events;
}

/**
 * Pure function. Automation clips on unmuted tracks, with their curves, sorted by start: what the engine samples.
 *
 * Returns:
 *     [{target, start, end, points}] (points relative to start)
 *
 * Examples:
 *     >>> compileAutomation(project)[0].target  // {scope: "channel", id: "…", param: "cutoff"}
 */
export function compileAutomation(project) {
  const automations = new Map(project.automations.map(automation => [automation.id, automation]));
  return project.clips
    .filter(clip => clip.type === "automation" && !project.tracks[clip.track]?.mute && automations.has(clip.ref))
    .map(clip => ({target: automations.get(clip.ref).target, start: clip.start, end: clip.start + clip.length, points: automations.get(clip.ref).points}))
    .sort((a, b) => a.start - b.start);
}

/**
 * Pure function. Whether routing `from` to mixer track `to` (as a send) would make a loop. Web Audio mutes a cycle
 * that has no delay in it, so the mixer refuses such sends.
 *
 * Examples:
 *     >>> wouldCycle(mixer, "a", "a")  // true
 */
export function wouldCycle(mixer, from, to) {
  if (from === to || from === MASTER) return true;
  const byId = new Map(mixer.map(track => [track.id, track]));
  const stack = [to], seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const send of byId.get(id)?.sends ?? []) stack.push(send.to);
  }
  return false;
}
