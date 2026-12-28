/**
 * The app store: the open project, what is selected, transport state, and undo history. Every view imports `app` and
 * edits the project only through `edit()` (one undo step) or `gesture()` (one undo step for a drag of many changes).
 */
import {untrack} from "svelte";
import {createProject, normalizeProject, MASTER} from "../model/project.js";
import {engine} from "../audio/engine.js";
import {clickSolo, clearSolos, soloCount, isExclusiveClick} from "../model/solo.js";

/**
 * Undo steps kept: a memory bound. Each step is a whole copy of the project (notes, clips, mixer). The demo songs are
 * 23 to 253 KB as JSON and several times that as live objects, so 400 copies of a big song is a few hundred MB.
 * Storing diffs instead of copies would let the cap go (flagged).
 */
const HISTORY_DEPTH = 400;

/**
 * Pure function. A copy of the project for the undo history, without user samples (they are large and never edited).
 *
 * Examples:
 *     >>> historyCopy({name: "a", samples: {x: {}}})  // {name: "a"}
 */
function historyCopy(project) {
  const {samples, ...rest} = $state.snapshot(project);
  return rest;
}

export const app = $state({
  project: createProject(),
  /** "pattern": the current pattern loops; "song": the playlist plays. */
  mode: "pattern",
  patternId: null,
  channelId: null,
  mixerId: MASTER,
  /** Side panes: the sound browser on the left and the inspector on the right can be hidden to give the playlist and dock the width. */
  showBrowser: true,
  showInspector: true,
  /** Bottom dock tab: "rack" | "piano" | "mixer". */
  dock: "rack",
  /** The inspector's subject: "channel" (selected channel's instrument) or "mixer" (selected mixer track's effects). */
  inspect: "channel",
  playing: false,
  position: 0,
  metronome: false,
  /** Lowest octave of the computer-keyboard piano (MIDI note of its Z key = 12 × octave). */
  keyboardOctave: 5,
  /** Whether unmodified letter keys play the selected channel (off: they are free for other uses). */
  keyboardPiano: true,
  /** Web MIDI status text ("" until the user connects). */
  midi: "",
  /** Notes held from the computer keyboard or MIDI, for the piano roll's keyboard highlight: {pitch: true}. */
  held: {},
  fileName: null,
  dirty: false,
  canUndo: false,
  canRedo: false,
  /** A message line for the status bar (errors from file and MIDI actions, hints). */
  status: "",
  /** Set to ask the piano roll to open the Lyrics panel for the selected channel (it clears it). */
  wantLyrics: false,
});
app.patternId = app.project.patterns[0].id;
app.channelId = app.project.channels[0].id;

const undoStack = [], redoStack = [];
let gestureBefore = null;

/** Command. Refresh the undo/redo availability flags. */
function refreshHistory() { app.canUndo = undoStack.length > 0; app.canRedo = redoStack.length > 0; }

/** Command. Push a before-copy as one undo step. */
function pushUndo(before) {
  undoStack.push(before);
  if (undoStack.length > HISTORY_DEPTH) undoStack.shift();
  redoStack.length = 0;
  app.dirty = true;
  refreshHistory();
}

/**
 * Command. Change the project as one undo step: fn(project) mutates it in place.
 *
 * @example edit(project => { project.bpm = 128; });
 */
export function edit(fn) {
  const before = historyCopy(app.project);
  fn(app.project);
  pushUndo(before);
}

/**
 * Command. A click on a Solo button of a channel, mixer track or playlist track: toggles it (one undo step); with Alt,
 * Ctrl or Cmd held, solos only that one (see clickSolo).
 *
 * @param {object} item - the live channel, mixer track or playlist track
 * @param {{altKey?: boolean, ctrlKey?: boolean, metaKey?: boolean}} event
 */
export function toggleSolo(item, event) {
  edit(project => clickSolo(project, item, isExclusiveClick(event)));
}

/** Command. Unsolo everything (one undo step); nothing is recorded when nothing was soloed. */
export function clearAllSolos() {
  if (soloCount(app.project) > 0) edit(project => clearSolos(project));
}

/**
 * Command. The Solo shortcut: toggle the solo of the selected mixer track while the mixer is showing, else of the
 * selected channel. Exclusive when `exclusive`.
 */
export function soloSelected(exclusive = false) {
  const item = app.dock === "mixer" ? app.project.mixer.find(track => track.id === app.mixerId) : app.project.channels.find(channel => channel.id === app.channelId);
  if (!item || item.id === MASTER) { app.status = "Select a channel or a mixer track (not the master) to solo."; return; }
  toggleSolo(item, {altKey: exclusive});
}

/**
 * Command. Start a gesture (a drag that changes the project many times): changes made until endGesture() are one undo
 * step. Change app.project directly in between.
 */
export function beginGesture() { gestureBefore ??= historyCopy(app.project); }

/** Command. End the gesture begun by beginGesture(); records the undo step if anything changed. */
export function endGesture() {
  if (!gestureBefore) return;
  const before = gestureBefore;
  gestureBefore = null;
  if (JSON.stringify(before) !== JSON.stringify(historyCopy(app.project))) pushUndo(before);
}

/** Command. Restore a history copy into the project, keeping its samples, and keep the selection valid. */
function restore(copy) {
  app.project = {...copy, samples: app.project.samples};
  fixSelection();
}

/** Command. Undo the last step. */
export function undo() {
  if (!undoStack.length) return;
  redoStack.push(historyCopy(app.project));
  restore(undoStack.pop());
  app.dirty = true;
  refreshHistory();
}

/** Command. Redo the last undone step. */
export function redo() {
  if (!redoStack.length) return;
  undoStack.push(historyCopy(app.project));
  restore(redoStack.pop());
  app.dirty = true;
  refreshHistory();
}

/** Command. Point the selection at things that still exist (after undo, delete or load). */
export function fixSelection() {
  const {project} = app;
  if (!project.patterns.some(pattern => pattern.id === app.patternId)) app.patternId = project.patterns[0]?.id ?? null;
  if (!project.channels.some(channel => channel.id === app.channelId)) app.channelId = project.channels[0]?.id ?? null;
  if (!project.mixer.some(track => track.id === app.mixerId)) app.mixerId = MASTER;
}

/**
 * Command. Replace the open project (load, demo, new). Clears history; stops playback.
 *
 * @param {object} raw - Project JSON (normalized here)
 * @param {{fileName?: string|null, mode?: string}} [options]
 */
export function openProject(raw, {fileName = null, mode = null} = {}) {
  stop();
  app.project = normalizeProject(raw);
  app.fileName = fileName;
  app.mode = mode ?? (app.project.clips.length > 1 ? "song" : "pattern");
  app.patternId = null; app.channelId = null; app.mixerId = MASTER;
  fixSelection();
  undoStack.length = 0; redoStack.length = 0; refreshHistory();
  app.dirty = false;
  app.position = app.mode === "song" && app.project.loop.enabled ? app.project.loop.start : 0;
}

/** Query. The selected channel, pattern and mixer track objects (live proxies). */
export const selectedChannel = () => app.project.channels.find(channel => channel.id === app.channelId);
export const selectedPattern = () => app.project.patterns.find(pattern => pattern.id === app.patternId);
export const selectedMixer = () => app.project.mixer.find(track => track.id === app.mixerId);

let frame = 0;
/** Command. Follow the engine's playhead each animation frame while playing. */
function follow() {
  app.position = engine.position();
  frame = app.playing ? requestAnimationFrame(follow) : 0;
}

/**
 * Command. Start playback from the current position (song mode) or the pattern start (pattern mode). Starts the
 * audio engine on first use (browsers allow audio only after a user action).
 */
export async function play() {
  await engine.start();
  engine.sync($state.snapshot(app.project));
  await engine.ready();
  const fromTick = app.mode === "song" ? app.position : 0;
  engine.play({mode: app.mode, patternId: app.patternId, fromTick});
  app.playing = true;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(follow);
}

/** Command. Pause: stop the sound, keep the playhead where it is (song mode resumes from there). */
export function pause() {
  if (app.playing) engine.stop();
  app.playing = false;
  cancelAnimationFrame(frame);
  frame = 0;
}

/** Command. Stop: stop the sound and return the playhead to the start (the loop start when a loop is on). */
export function stop() {
  pause();
  app.position = app.mode === "song" && app.project.loop.enabled ? app.project.loop.start : 0;
}

/** Command. Play if stopped, pause if playing. */
export const togglePlay = () => (app.playing ? pause() : play());

/** Command. Move the song playhead (seek while playing restarts from there). */
export function seek(tick) {
  app.position = Math.max(0, Math.round(tick));
  if (app.playing) { engine.stop(); engine.play({mode: app.mode, patternId: app.patternId, fromTick: app.position}); }
}

/** Command. Switch between pattern and song mode; restarts playback in the new mode if playing. */
export function setMode(mode) {
  if (app.mode === mode) return;
  const wasPlaying = app.playing;
  stop();
  app.mode = mode;
  app.position = 0;
  if (wasPlaying) play();
}

/**
 * Command. Live note from the computer keyboard, MIDI or a piano-roll key press, on the selected channel (or `channelId`).
 * Starts the engine on first use.
 */
export async function noteOn(pitch, vel = 0.8, channelId = app.channelId) {
  if (!channelId) return;
  app.held[pitch] = true;
  await engine.start();
  engine.noteOn(channelId, pitch, vel);
}

/**
 * Command. A short one-shot note on a channel (clicking a step, drawing or moving a piano-roll note). Starts the audio
 * engine on first use, as noteOn does, so the first click on a step makes its sound instead of failing.
 */
export async function previewNote(channelId, pitch, vel, seconds, note) {
  await engine.start();
  engine.preview(channelId, pitch, vel, seconds, note ? $state.snapshot(note) : undefined);
}

/** Command. Release a live note. */
export function noteOff(pitch, channelId = app.channelId) {
  delete app.held[pitch];
  if (channelId) engine.noteOff(channelId, pitch);
}

/**
 * Command. Keep the engine in step with the project: every change of the project (edits, knob drags, undo) is synced.
 * Call once from the root component (an $effect needs a component).
 */
export function syncEngine() {
  // Selecting a pattern whose notes are on other channels moves the channel selection to the first channel that plays in it,
  // so the piano roll and the rack show something. Only a pattern change triggers it: picking an empty channel on purpose stays.
  $effect(() => {
    const patternId = app.patternId;
    untrack(() => {
      const pattern = app.project.patterns.find(each => each.id === patternId);
      if (!pattern || pattern.notes[app.channelId]?.length) return;
      const playing = app.project.channels.find(channel => pattern.notes[channel.id]?.length);
      if (playing) app.channelId = playing.id;
    });
  });
  $effect(() => {
    const snapshot = $state.snapshot(app.project);
    engine.sync(snapshot);
  });
  $effect(() => { engine.setMetronome(app.metronome); });
  $effect(() => { engine.setPattern(app.patternId); });  // pattern mode follows the selected pattern, also while playing
}

/**
 * Command. Start the audio engine on the user's first click or key press, so the first note and the sampler waveforms do not
 * wait for it. Browsers allow audio only after such a gesture. A failure shows in the status bar.
 */
export function startAudioOnFirstGesture() {
  const start = () => engine.start().catch(error => { app.status = `Audio failed: ${error.message}`; throw error; });
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, start, {once: true, capture: true});
}
