/**
 * The app's one session state (Svelte runes): the project, selection, view, tool, transport flags and undo history.
 * The project is immutable ($state.raw): every edit commits a new Project object, so undo keeps old objects.
 */
import {emptyProject, projectLength} from "./audio/model.js";

const TAIL_SECONDS = 5;  // free timeline past the last clip, room to record or paste after it
const MIN_VISIBLE_SAMPLES = 2;  // the lane always shows at least one sample interval: the sample-level drawing and sample-snapped selection need two sample positions on screen
const ZOOM_STEP = 2;  // one zoom-in or zoom-out command doubles or halves the scale

class Session {
  project = $state.raw(emptyProject());
  past = $state.raw([]);    // [{project, label, selection}] oldest first
  future = $state.raw([]);  // [{project, label, selection}] next first
  savedAt = $state.raw(null);  // the project object last saved, to show unsaved changes

  /** Selection: [start, end) in samples, the selected track ids, and whether the label row is in it. */
  selection = $state({start: 0, end: 0, tracks: [], labels: false});
  /** View: first visible sample (may be fractional) and the scale in CSS pixels per sample. */
  view = $state({start: 0, scale: 0.01});
  laneWidth = $state(0);  // px width of the waveform lanes

  tool = $state("select");  // select | shift | envelope | draw
  playing = $state(false);
  recording = $state(false);
  loop = $state(false);
  playhead = $state(0);  // samples: where play starts, and the moving position while playing
  status = $state("");
  error = $state("");
  busy = $state("");  // a long task's name while it runs (effect, export)
  clipboard = $state.raw(null);  // {width, tracks: Clip[][]} relative to the copy start
  noiseProfile = $state.raw(null);
  dragBase = null;  // the project before a pointer drag began (not reactive: only the drag reads it)
  recordTake = $state.raw(null);  // {trackId, start, chunks: Float32Array[][]} while recording, for the live waveform
  panel = $state("effects");  // side panel tab
  family = $state("nocturne");  // colour family (data-family)
  mode = $state("dark");  // light | dark (data-theme)
  hover = $state(null);  // what the pointer is over in the lanes, for the cursor and hover handles
  effectId = $state("amplify");  // the effect or generator open in the Effects tab
  params = $state.raw({});  // effect/generator id -> the settings last used
  editLabel = $state(null);  // id of a label whose text the label row should open for editing
  dialog = $state(null);  // {name: 'export'|'help'|'about', trackId?} while a dialog is requested
  deviceId = $state("");  // chosen microphone ("" = the browser default)
  devices = $state.raw([]);  // [{value, label}] audio inputs
  micState = $state("idle");  // idle | open | blocked (permission or secure-context problem)
  micMessage = $state("");
  followPlayhead = $state(true);
  units = $state("time");  // time | samples: how the selection fields show positions
  outputLevels = $state.raw([0, 0]);

  /** Timeline length the view can scroll over (samples). */
  get extent() { return Math.max(projectLength(this.project), this.view.start + this.laneWidth / this.view.scale, 1) + TAIL_SECONDS * this.project.sampleRate; }
  get rate() { return this.project.sampleRate; }
  get hasSelection() { return this.selection.end > this.selection.start; }
  get dirty() { return this.savedAt !== this.project && (this.project.tracks.length > 0 || this.past.length > 0); }

  /** Command. Replaces the project with an edited one and records the old one for undo. */
  commit(project, label) {
    this.past = [...this.past, {project: this.project, label, selection: {...this.selection}}];
    this.future = [];
    this.project = project;
    this.status = label;
  }

  /** Command. Shows a live preview of an edit while the pointer drags (no undo step yet); `before` is what to restore. */
  preview(before, project) { this.dragBase ??= before; this.project = project; }
  /** Command. Ends a drag: commits the final project as one undo step from the state before the drag. */
  finishDrag(label) {
    const before = this.dragBase, after = this.project;
    this.dragBase = null;
    if (!before || before === after) return;
    this.project = before;
    this.commit(after, label);
  }

  /** Command. Opens a project as a fresh document (no undo history). */
  load(project) {
    this.project = project;
    this.past = [];
    this.future = [];
    this.savedAt = project;
    this.selection = {start: 0, end: 0, tracks: project.tracks.slice(0, 1).map(t => t.id), labels: false};
    this.playhead = 0;
    this.noiseProfile = null;
    this.fit();
  }

  /** Command. Steps back one edit. */
  undo() {
    const last = this.past.at(-1);
    if (!last) return;
    this.future = [{project: this.project, label: last.label, selection: {...this.selection}}, ...this.future];
    this.past = this.past.slice(0, -1);
    this.project = last.project;
    this.selection = {...last.selection, tracks: last.selection.tracks.filter(id => last.project.tracks.some(t => t.id === id))};
    this.status = `Undid ${last.label}`;
  }

  /** Command. Re-applies the next undone edit. */
  redo() {
    const next = this.future[0];
    if (!next) return;
    this.past = [...this.past, {project: this.project, label: next.label, selection: {...this.selection}}];
    this.future = this.future.slice(1);
    this.project = next.project;
    this.status = `Redid ${next.label}`;
  }

  /** Command. Jumps to a history entry: index into past (that entry's project), or past.length for the present. */
  jump(index) {
    while (this.past.length > index) this.undo();
    while (this.past.length < index && this.future.length) this.redo();
  }

  // View. x is a CSS pixel offset in the lanes, t a timeline sample.
  /** Query. Lane x of timeline sample t. */
  xOf(t) { return (t - this.view.start) * this.view.scale; }
  /** Query. Timeline sample (fractional) at lane x. */
  tOf(x) { return this.view.start + x / this.view.scale; }
  /** Query. Smallest scale: the whole extent fits the lane. */
  get minScale() { return this.laneWidth / Math.max(1, projectLength(this.project) + TAIL_SECONDS * this.rate); }
  get maxScale() { return this.laneWidth / MIN_VISIBLE_SAMPLES; }

  /** Command. Sets the view, keeping the scale and start in range. */
  setView(start, scale) {
    const s = Math.min(this.maxScale, Math.max(this.minScale, scale));
    const visible = this.laneWidth / s, limit = Math.max(0, Math.max(projectLength(this.project) + TAIL_SECONDS * this.rate, visible) - visible);
    this.view = {start: Math.min(limit, Math.max(0, start)), scale: s};
  }
  /** Command. Zooms by factor about lane x (default: the playhead if visible, else the centre). */
  zoom(factor, x) {
    const anchorX = x ?? (this.xOf(this.playhead) >= 0 && this.xOf(this.playhead) <= this.laneWidth ? this.xOf(this.playhead) : this.laneWidth / 2);
    const t = this.tOf(anchorX), scale = Math.min(this.maxScale, Math.max(this.minScale, this.view.scale * factor));
    this.setView(t - anchorX / scale, scale);
  }
  zoomIn() { this.zoom(ZOOM_STEP); }
  zoomOut() { this.zoom(1 / ZOOM_STEP); }
  /** Command. Fits the whole project in the lane. */
  fit() { if (this.laneWidth) this.setView(0, this.minScale); }
  /** Command. Fits [a, b) in the lane. */
  zoomTo(a, b) { if (b > a) this.setView(a, this.laneWidth / (b - a)); }
  /** Command. Scrolls by dx lane pixels. */
  pan(dx) { this.setView(this.view.start + dx / this.view.scale, this.view.scale); }
  /** Command. Scrolls so t is visible (paging when the playhead runs off the right edge). */
  follow(t) {
    const x = this.xOf(t);
    if (x < 0 || x > this.laneWidth) this.setView(t, this.view.scale);
  }
}

export const session = new Session();
