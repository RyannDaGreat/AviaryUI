/**
 * The app's commands: every menu item, toolbar button and shortcut calls one of these. Each reads the session, makes a
 * new project with the pure model functions and commits it (one undo step), or drives playback, recording and files.
 */
import {session} from "./state.svelte.js";
import {engine} from "./audio/engine.js";
import {recorder, listInputs} from "./audio/recorder.js";
import {mixdown} from "./audio/graph.js";
import * as M from "./audio/model.js";
import {pickSaveTarget, openFiles, decodeAudioFile} from "./audio/io/files.js";
import {saveProject, loadProject} from "./audio/io/project-file.js";
import {labelsToText, labelsFromText} from "./audio/io/labels.js";
import {encode} from "./audio/io/formats.js";
import {DEMOS} from "./demos/index.js";

const AUDIO_EXTENSIONS = [".wav", ".mp3", ".ogg", ".oga", ".opus", ".flac", ".m4a", ".aac", ".webm", ".aif", ".aiff"];
const PROJECT_EXTENSION = ".penguinaudio";
const PROJECT_TYPE = {description: "Penguin Audio project", accept: {"application/zip": [PROJECT_EXTENSION]}};
const DEFAULT_GENERATE_SECONDS = 2;  // a generator fills the selection, or this long at the cursor

engine.onend = () => { session.playing = false; };  // playback and effect previews both end the same way

/** Query. The selected tracks, in project order. */
const selectedTracks = () => session.project.tracks.filter(t => session.selection.tracks.includes(t.id));

/**
 * Command. Runs a long task with a busy message; an error shows in the error banner (and is rethrown to the console).
 *
 * @param {string} name - shown while it runs
 * @param {() => Promise<any>} task
 */
export async function busy(name, task) {
  session.busy = name;
  session.error = "";
  try { return await task(); }
  catch (error) { session.error = `${name}: ${error.message}`; console.error(error); }
  finally { session.busy = ""; }
}

/** Command. Applies fn to every selected track as one undo step; nothing happens without a selected track. */
function editSelected(label, fn) {
  const ids = session.selection.tracks;
  if (!ids.length) { session.status = "Select a track first"; return false; }
  session.commit(M.mapTracks(session.project, ids, fn), label);
  return true;
}

/** Command. After a ripple edit of every track, moves the labels too (when the label row is selected). */
function rippleLabels(project, from, delta) {
  return session.selection.labels ? {...project, labels: M.shiftLabels(project.labels, from, delta)} : project;
}

// ---- Selection ----
/** Command. Selects everything: all tracks, the label row and the whole timeline. */
export function selectAll() {
  session.selection = {start: 0, end: M.projectLength(session.project), tracks: session.project.tracks.map(t => t.id), labels: true};
}
/** Command. Clears the time range (keeps the cursor and tracks). */
export function selectNone() { session.selection = {...session.selection, end: session.selection.start}; }
/** Command. Selects from the cursor to the start / end of the project. */
export function selectToStart() { session.selection = {...session.selection, start: 0, end: session.selection.end || session.playhead}; }
export function selectToEnd() { session.selection = {...session.selection, end: M.projectLength(session.project)}; }
/** Command. Sets the time range and moves the playhead to its start. */
export function setRange(start, end) {
  const [a, b] = [Math.round(Math.min(start, end)), Math.round(Math.max(start, end))];
  session.selection = {...session.selection, start: Math.max(0, a), end: Math.max(0, b)};
  if (!session.playing) session.playhead = Math.max(0, a);
}

// ---- Edit ----
/** Command. Copies the selection of the selected tracks to the clipboard. */
export function copy() {
  const {start, end} = session.selection;
  if (end <= start || !session.selection.tracks.length) { session.status = "Select audio to copy"; return; }
  session.clipboard = {width: end - start, tracks: selectedTracks().map(t => M.extractRange(t, start, end))};
  session.status = `Copied ${M.formatTime(end - start, session.rate)}`;
}
/** Command. Removes the selection, closing the gap (ripple). */
export function remove(label = "Delete") {
  const {start, end} = session.selection;
  if (end <= start) return;
  if (editSelected(label, t => M.removeRange(t, start, end, true))) {
    session.project = rippleLabels(session.project, end, start - end);
    session.selection = {...session.selection, end: start};
  }
}
/** Command. Copy, then delete. */
export function cut() { copy(); remove("Cut"); }
/** Command. Pastes the clipboard at the cursor (replacing the selection), into the selected tracks from the first down; makes tracks when there are not enough. */
export function paste() {
  const board = session.clipboard;
  if (!board) { session.status = "Nothing to paste"; return; }
  const {start, end} = session.selection;
  let project = session.project;
  let targets = selectedTracks().map(t => t.id);
  if (!targets.length) targets = project.tracks.slice(0, 1).map(t => t.id);
  while (targets.length < board.tracks.length) {
    const track = M.makeTrack({name: `Pasted ${project.tracks.length + 1}`, color: project.tracks.length % M.TRACK_COLORS});
    project = {...project, tracks: [...project.tracks, track]};
    targets.push(track.id);
  }
  project = {...project, tracks: project.tracks.map(track => {
    const index = targets.indexOf(track.id);
    if (index < 0 || index >= board.tracks.length) return track;
    const cleared = end > start ? M.removeRange(track, start, end, true) : track;
    return M.insertRange(cleared, start, board.tracks[index], board.width);
  })};
  if (session.selection.labels) project = {...project, labels: M.shiftLabels(M.shiftLabels(project.labels, end, start - end), start, board.width)};
  session.commit(project, "Paste");
  session.selection = {...session.selection, start, end: start + board.width, tracks: targets.slice(0, board.tracks.length)};
}
/** Command. Replaces the selection with silence. */
export function silence() {
  const {start, end} = session.selection;
  if (end > start) editSelected("Silence", t => M.silenceRange(t, start, end));
}
/** Command. Keeps only the selection in the selected tracks' clips. */
export function trim() {
  const {start, end} = session.selection;
  if (end > start) editSelected("Trim", t => M.trimToRange(t, start, end));
}
/** Command. Splits clips at the cursor, or at both ends of the selection. */
export function split() {
  const {start, end} = session.selection;
  editSelected("Split", t => end > start ? M.splitAt(M.splitAt(t, start), end) : M.splitAt(t, start));
}
/** Command. Copies the selection of each selected track into a new track at the same time. */
export function duplicate() {
  const {start, end} = session.selection;
  if (end <= start) return;
  const copies = selectedTracks().map(t => M.makeTrack({...t, id: undefined, name: `${t.name} copy`, envelope: [],
    clips: M.extractRange(t, start, end).map(c => ({...c, start: c.start + start}))})).map(t => ({...t, id: M.uid()}));
  session.commit({...session.project, tracks: [...session.project.tracks, ...copies]}, "Duplicate");
  session.selection = {...session.selection, tracks: copies.map(t => t.id)};
}

// ---- Tracks ----
/** Command. Adds an empty track and selects it. */
export function newTrack(name) {
  const count = session.project.tracks.length;
  const track = M.makeTrack({name: name ?? `Track ${count + 1}`, color: count % M.TRACK_COLORS});
  session.commit({...session.project, tracks: [...session.project.tracks, track]}, "New track");
  session.selection = {...session.selection, tracks: [track.id]};
  return track;
}
/** Command. Removes a track. */
export function removeTrack(id) {
  session.commit({...session.project, tracks: session.project.tracks.filter(t => t.id !== id)}, "Remove track");
  session.selection = {...session.selection, tracks: session.selection.tracks.filter(t => t !== id)};
}
/** Command. Changes fields of one track; mix changes (volume, pan) also reach the playing graph at once. */
export function updateTrack(id, fields, label = "Track settings") {
  const track = {...session.project.tracks.find(t => t.id === id), ...fields};
  session.commit(M.withTrack(session.project, track), label);
  if ("volume" in fields || "pan" in fields) engine.setTrackParams(track);
  else if (("mute" in fields || "solo" in fields) && session.playing) restart();
}
/** Command. Moves a track up or down by one. */
export function moveTrack(id, delta) {
  const tracks = [...session.project.tracks], i = tracks.findIndex(t => t.id === id), j = i + delta;
  if (j < 0 || j >= tracks.length) return;
  [tracks[i], tracks[j]] = [tracks[j], tracks[i]];
  session.commit({...session.project, tracks}, "Move track");
}

// ---- Labels ----
/** Command. Adds a label over the selection (a point label at the cursor) and returns it, for the label row to edit. */
export function addLabel(text = "") {
  const {start, end} = session.selection;
  const label = {id: M.uid(), start, end, text};
  session.commit({...session.project, labels: [...session.project.labels, label].sort((a, b) => a.start - b.start)}, "Add label");
  return label;
}
/** Command. Changes a label. */
export function updateLabel(id, fields, label = "Edit label") {
  session.commit({...session.project, labels: session.project.labels.map(l => l.id === id ? {...l, ...fields} : l).sort((a, b) => a.start - b.start)}, label);
}
/** Command. Removes a label. */
export function removeLabel(id) {
  session.commit({...session.project, labels: session.project.labels.filter(l => l.id !== id)}, "Remove label");
}
/** Command. Selects a label's region on every track. */
export function selectLabel(label) {
  session.selection = {start: label.start, end: label.end, tracks: session.project.tracks.map(t => t.id), labels: true};
  session.playhead = label.start;
  session.follow(label.start);
}

// ---- Effects ----
/** Query. The range an effect works on: the selection, or the whole clips of the selected tracks at a cursor. */
function effectRange() {
  const {start, end} = session.selection;
  if (end > start) return {start, end};
  const spans = selectedTracks().map(t => M.clipSpan(t, 0, Infinity)).filter(Boolean);
  return spans.length ? {start: Math.min(...spans.map(s => s.from)), end: Math.max(...spans.map(s => s.to))} : null;
}

/** Query. Context an effect may need: the noise profile, and the mix of the other tracks as the auto-duck control. */
function effectContext(start, end) {
  const others = session.project.tracks.filter(t => !session.selection.tracks.includes(t.id) && !t.mute);
  return {noiseProfile: session.noiseProfile, control: others.length ? M.mixBuffers(others.map(t => M.renderTrackRange(t, start, end))) : null};
}

/** Command. Applies an effect to the selected tracks over the selection, as one undo step. */
export function applyEffect(effect, params) {
  const range = effectRange();
  if (!range || !session.selection.tracks.length) { session.status = "Select audio first"; return; }
  return busy(effect.name, async () => {
    let project = session.project;
    const warps = [];
    for (const track of selectedTracks()) {
      const done = await M.processRange(track, range.start, range.end, (channels, at) => effect.apply(channels, session.rate, params, effectContext(at, at + channels[0].length)));  // the control is cut to each slice: a clip may be shorter than the selection
      warps.push(M.warpPoints(track, done, range.start, range.end));
      project = M.withTrack(project, done);
    }
    const warp = t => Math.round(M.warpTime(warps[0] ?? [], t));  // the first selected track's time warp
    if (effect.changesLength && session.selection.labels) project = {...project, labels: project.labels.map(label => ({...label, start: warp(label.start), end: warp(label.end)}))};  // labels follow, like a ripple delete
    session.commit(project, effect.name);
    if (effect.changesLength) session.selection = {...session.selection, start: warp(session.selection.start), end: warp(session.selection.end)};  // the selection keeps covering the same audio
  });
}

/** Command. Plays the selection of the selected tracks through an effect, without changing the project. */
export function previewEffect(effect, params) {
  const range = effectRange();
  if (!range || !session.selection.tracks.length) { session.status = "Select audio first"; return; }
  return busy(`Preview ${effect.name}`, async () => {
    const dry = M.mixBuffers(selectedTracks().map(t => M.renderTrackRange(t, range.start, range.end)));
    const wet = await effect.apply(dry, session.rate, params, effectContext(range.start, range.end));
    stop();
    session.playing = true;
    session.playhead = range.start;
    engine.preview(wet, session.rate, range.start);
  });
}

/** Command. Remembers the selected audio as the noise profile for Noise reduction. */
export function captureNoiseProfile() {
  const {start, end} = session.selection;
  if (end <= start || !session.selection.tracks.length) { session.error = "Select a stretch of noise only (no voice), then press Get profile."; return; }
  session.noiseProfile = M.mixBuffers(selectedTracks().map(t => M.renderTrackRange(t, start, end)));
  session.status = `Noise profile: ${M.formatTime(end - start, session.rate)} of audio`;
}

/** Command. Writes generated audio at the cursor into the selected track (replacing the selection), or into a new track. */
export function generate(generator, params) {
  return busy(generator.name, async () => {
    const {start, end} = session.selection;
    const length = end > start ? end - start : M.toSamples(params.duration ?? DEFAULT_GENERATE_SECONDS, session.rate);
    const channels = await generator.apply(length, session.rate, params);
    let target = selectedTracks()[0] ?? newTrack(generator.name);
    target = session.project.tracks.find(t => t.id === target.id);
    const cleared = end > start ? M.removeRange(target, start, end, true) : target;
    const clip = M.makeClip({name: generator.name, start: 0, channels});
    session.commit(M.withTrack(session.project, M.insertRange(cleared, start, [clip], length)), generator.name);
    session.selection = {...session.selection, start, end: start + length, tracks: [target.id]};
  });
}

// ---- Transport ----
/** Command. Plays from the playhead, or the selection; loops the selection (or the project) when loop is on. */
export function play() {
  if (session.recording) return;
  const {start, end} = session.selection, length = M.projectLength(session.project);
  const ranged = end > start;
  const to = ranged ? end : length, from = ranged ? start : (session.playhead >= length ? 0 : session.playhead);
  if (to <= from) { session.status = "Nothing to play"; return; }
  session.playing = true;
  if (!ranged) session.playhead = from;
  engine.play(session.project, from, to, session.loop ? (ranged ? {from: start, to: end} : {from: 0, to: length}) : null);
}
/** Command. Stops playback or recording; the playhead returns to where play started. */
export function stop() {
  if (session.recording) return stopRecording();
  engine.stop();
  session.playing = false;
}
/** Command. Play or stop. */
export const togglePlay = () => session.playing ? stop() : play();
/** Command. Restarts playback from the current position (after a change that needs a new graph). */
function restart() {
  const at = engine.position();
  stop();
  if (at !== null) { session.playhead = Math.round(at); play(); }
}
/** Command. Moves the playhead to the start / end. */
export function toStart() { if (session.playing) stop(); session.playhead = 0; session.selection = {...session.selection, start: 0, end: 0}; session.follow(0); }
export function toEnd() { if (session.playing) stop(); const end = M.projectLength(session.project); session.playhead = end; session.selection = {...session.selection, start: end, end}; session.follow(end); }

/**
 * Command. Opens the microphone (the browser asks permission the first time) and lists the input devices, whose names are
 * only known after permission. A failure marks the microphone blocked and is rethrown, for `busy` to show.
 */
async function openMic(deviceId) {
  try {
    await recorder.open(deviceId);
    session.micState = "open";
    session.deviceId = deviceId ?? "";
    session.devices = await listInputs();
  } catch (error) {
    session.micState = "blocked";
    throw error;
  }
}
/** Command. Starts monitoring the microphone (its level shows in the input meter) without recording. */
export const enableMic = deviceId => busy("Microphone", () => openMic(deviceId ?? session.deviceId));

/** Command. Starts recording a new track at the playhead while the other tracks play (overdub). */
export async function record(deviceId) {
  if (session.recording) return stopRecording();
  await busy("Record", async () => {
    stop();
    if (!recorder.isOpen) await openMic(deviceId || undefined);
    const at = session.selection.end > session.selection.start ? session.selection.start : session.playhead;
    const track = newTrack(`Recording ${session.project.tracks.filter(t => t.name.startsWith("Recording")).length + 1}`);
    session.recordTake = {trackId: track.id, start: at, chunks: [], rate: recorder.context.sampleRate};
    recorder.onchunk = chunk => { session.recordTake = {...session.recordTake, chunks: [...session.recordTake.chunks, chunk]}; };
    recorder.start();
    session.recording = true;
    session.playhead = at;
    const length = M.projectLength(session.project);
    if (length > at) engine.play(session.project, at, length);
  });
}
/** Command. Stops recording and puts the take on its track. */
export async function stopRecording() {
  engine.stop();
  session.recording = false;
  const take = session.recordTake;
  await busy("Finish recording", async () => {
    const channels = await recorder.stop(session.rate);
    session.recordTake = null;
    if (!channels[0].length) return;
    const track = session.project.tracks.find(t => t.id === take.trackId);
    const clip = M.makeClip({name: track.name, start: take.start, channels});
    session.project = M.withTrack(session.project, {...track, clips: [clip]});  // part of the "New track" step: undo removes the take and its track together
    session.selection = {...session.selection, start: take.start, end: take.start + channels[0].length, tracks: [track.id]};
    session.status = `Recorded ${M.formatTime(channels[0].length, session.rate)}. Export or save the project to keep it.`;
  });
}

// ---- Files ----
/** Command. Starts an empty project (the start screen shows). */
export function newProject() { stop(); session.load(M.emptyProject()); }

/** Command. Opens a demo session. */
export function openDemo(id) {
  const demo = DEMOS.find(d => d.id === id);
  return busy(`Open ${demo.name}`, async () => {
    stop();
    const project = await demo.build(M.DEFAULT_RATE);
    session.load(project);
    session.status = demo.description;
  });
}

/** Command. Imports audio files, one new track each, starting at 0. */
export async function importAudio(files) {
  files ??= await openFiles({accept: AUDIO_EXTENSIONS, multiple: true, description: "Audio files"});
  if (!files.length) return;
  await busy("Import", async () => {
    let project = session.project, ids = [];
    for (const file of files) {
      const decoded = await decodeAudioFile(file, session.rate);
      const name = decoded.name.replace(/\.[^.]+$/, "");
      const track = M.makeTrack({name, color: project.tracks.length % M.TRACK_COLORS, clips: [M.makeClip({name, start: 0, channels: decoded.channels})]});
      project = {...project, name: project.tracks.length ? project.name : name, tracks: [...project.tracks, track]};
      ids.push(track.id);
    }
    session.commit(project, `Import ${files.length === 1 ? files[0].name : `${files.length} files`}`);
    session.selection = {...session.selection, tracks: ids};
    session.fit();
  });
}

/** Command. Saves the project file to the computer. */
export async function saveProjectFile() {
  const target = await pickSaveTarget({suggestedName: `${session.project.name}${PROJECT_EXTENSION}`, types: [PROJECT_TYPE]});
  if (!target) return;
  await busy("Save project", async () => {
    const project = session.project;
    await target.write(saveProject(project));
    session.savedAt = project;
    session.status = `Saved ${target.name}`;
  });
}

/** Command. Opens a project file (or audio files, which are imported) from the computer. */
export async function openProjectFile(files) {
  files ??= await openFiles({accept: [PROJECT_EXTENSION, ...AUDIO_EXTENSIONS], multiple: true, description: "Penguin Audio project or audio"});
  if (!files.length) return;
  const projectFile = files.find(f => f.name.endsWith(PROJECT_EXTENSION));
  if (!projectFile) return importAudio(files);
  await busy("Open project", async () => {
    stop();
    session.load(loadProject(new Uint8Array(await projectFile.arrayBuffer())));
    session.status = `Opened ${projectFile.name}`;
  });
}

/**
 * Command. Exports the mix (or the selection, or one track) in a format, asking where to save first.
 *
 * @param {{format: {id: string, ext: string, mime: string, label: string}, options: object, range: 'all'|'selection', trackId?: string, name: string}} request
 */
export async function exportAudio({format, options, range, trackId, name}) {
  const target = await pickSaveTarget({suggestedName: `${name}.${format.ext}`, types: [{description: format.label, accept: {[format.mime]: [`.${format.ext}`]}}]});
  if (!target) return;
  await busy("Export", async () => {
    const {start, end} = session.selection;
    const [from, to] = range === "selection" && end > start ? [start, end] : [0, M.projectLength(session.project)];
    let project = session.project;
    if (trackId) project = {...project, tracks: project.tracks.filter(t => t.id === trackId).map(t => ({...t, mute: false, solo: false}))};
    const mix = await mixdown(project, from, to);
    const {bytes} = await encode(format.id, mix, session.rate, options, done => { session.busy = `Export ${Math.round(done * 100)}%`; });
    await target.write(bytes);
    session.status = `Exported ${target.name}`;
  });
}

/** Command. Saves the labels as an Audacity-style text file. */
export async function exportLabels() {
  const target = await pickSaveTarget({suggestedName: `${session.project.name} labels.txt`, types: [{description: "Labels", accept: {"text/plain": [".txt"]}}]});
  if (target) await busy("Export labels", () => target.write(new Blob([labelsToText(session.project.labels, session.rate)], {type: "text/plain"})));
}
/** Command. Adds labels from an Audacity-style text file. */
export async function importLabels() {
  const [file] = await openFiles({accept: [".txt"], multiple: false, description: "Labels"});
  if (!file) return;
  await busy("Import labels", async () => {
    const labels = labelsFromText(await file.text(), session.rate);
    session.commit({...session.project, labels: [...session.project.labels, ...labels].sort((a, b) => a.start - b.start)}, "Import labels");
  });
}
