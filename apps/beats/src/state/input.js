/**
 * Live input: the computer-keyboard piano, global shortcuts, and Web MIDI note input.
 */
import {app, noteOn, noteOff, togglePlay, undo, redo, setMode, soloSelected, clearAllSolos} from "./app.svelte.js";
import {saveProject, openProjectFile, exportWav} from "./files.svelte.js";

/**
 * Two piano rows, as on pattern studios: Z row = the octave from app.keyboardOctave, Q row = one octave up.
 * Values are semitones above the Z key's C. KeyboardEvent.code, so the layout of the user's keyboard does not matter.
 */
export const PIANO_KEYS = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
  KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};
const OCTAVE_RANGE = [0, 9];  // the piano's Z key stays within MIDI 0..119, so every mapped key is a valid MIDI note (0..127)
const DEFAULT_VELOCITY = 0.8;

/**
 * Pure function. MIDI pitch for a piano key code at an octave, or null for keys that are not piano keys.
 *
 * @example pianoPitch("KeyZ", 5) // 60
 * @example pianoPitch("KeyQ", 5) // 72
 * @example pianoPitch("KeyA", 5) // null
 */
export function pianoPitch(code, octave) {
  return code in PIANO_KEYS ? octave * 12 + PIANO_KEYS[code] : null;
}

/** Query. Whether a key event belongs to a text field (typing must not play notes or fire shortcuts). */
const typing = event => event.target.closest?.("input, textarea, select, [contenteditable='true']") !== null;

/** Ctrl+S, Ctrl+O and Ctrl+E (save, open, export) also work in a text field: otherwise the browser's own "Save page" dialog opens. */
const FILE_KEYS = new Set(["KeyS", "KeyO", "KeyE"]);
/** Query. Whether a file shortcut key event is for the app even though a text field has focus. */
const fileShortcut = event => (event.ctrlKey || event.metaKey) && FILE_KEYS.has(event.code);

const down = new Map();  // key code → pitch it started, so a release after an octave change stops the right note

/** Command. Change the keyboard piano's octave by delta, within the MIDI range. */
export function shiftOctave(delta) {
  app.keyboardOctave = Math.min(OCTAVE_RANGE[1], Math.max(OCTAVE_RANGE[0], app.keyboardOctave + delta));
}

/** App-wide shortcuts: [test, action, description]; listed in the status bar help. */
export const SHORTCUTS = [
  [e => e.code === "Space" && !e.ctrlKey && !e.metaKey, () => togglePlay(), "Space: play / pause"],
  [e => (e.ctrlKey || e.metaKey) && e.code === "KeyZ" && !e.shiftKey, () => undo(), "Ctrl+Z: undo"],
  [e => (e.ctrlKey || e.metaKey) && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)), () => redo(), "Ctrl+Y: redo"],
  [e => (e.ctrlKey || e.metaKey) && e.code === "KeyS", e => saveProject(e.shiftKey), "Ctrl+S: save (Shift: save as)"],
  [e => (e.ctrlKey || e.metaKey) && e.code === "KeyO", () => openProjectFile(), "Ctrl+O: open"],
  [e => (e.ctrlKey || e.metaKey) && e.code === "KeyE", () => exportWav(), "Ctrl+E: export WAV"],
  [e => !e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyL", () => setMode(app.mode === "song" ? "pattern" : "song"), "L: pattern / song"],
  [e => (e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === "KeyB", () => { app.showBrowser = !app.showBrowser; }, "Ctrl+B: browser"],
  [e => (e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === "KeyJ", () => { app.showInspector = !app.showInspector; }, "Ctrl+J: inspector"],
  [e => e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyS", () => soloSelected(), "Shift+S: solo selected channel or mixer track"],
  [e => e.shiftKey && e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyS", () => clearAllSolos(), "Shift+Alt+S: clear all solos"],
  [e => e.shiftKey && e.code === "Digit1", () => { app.dock = "rack"; }, "Shift+1: channel rack"],
  [e => e.shiftKey && e.code === "Digit2", () => { app.dock = "piano"; }, "Shift+2: piano roll"],
  [e => e.shiftKey && e.code === "Digit3", () => { app.dock = "mixer"; }, "Shift+3: mixer"],
  [e => !e.ctrlKey && !e.metaKey && e.code === "BracketLeft", () => shiftOctave(-1), "[ ]: keyboard octave"],
  [e => !e.ctrlKey && !e.metaKey && e.code === "BracketRight", () => shiftOctave(1), null],
];

/**
 * Command. Window keydown: shortcuts first, then the keyboard piano (unmodified keys). Views that handle a key themselves
 * (Delete in the piano roll) call event.preventDefault(), and this skips such events.
 */
export function keydown(event) {
  if (event.defaultPrevented || (typing(event) && !fileShortcut(event))) return;
  const shortcut = SHORTCUTS.find(([test]) => test(event));
  if (shortcut) {
    if (event.repeat && event.code !== "BracketLeft" && event.code !== "BracketRight") { event.preventDefault(); return; }
    event.preventDefault();
    shortcut[1](event);
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !app.keyboardPiano) return;
  const pitch = pianoPitch(event.code, app.keyboardOctave);
  if (pitch === null) return;
  event.preventDefault();
  if (event.repeat || down.has(event.code)) return;
  down.set(event.code, pitch);
  noteOn(pitch, DEFAULT_VELOCITY);
}

/**
 * Command. Window keydown in the capture phase: Space on a closed dropdown trigger plays or stops. After a pick the
 * trigger keeps focus, and its own Space handler would open the menu again instead of playing. Query for the menu:
 * an open one keeps Space for choosing a row.
 */
export function keydownCapture(event) {
  if (event.code !== "Space" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (!event.target.closest?.(".dd-trigger") || document.querySelector(".dd-menu")) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) togglePlay();
}

/** Command. Window keyup: release a keyboard-piano note. */
export function keyup(event) {
  const pitch = down.get(event.code);
  if (pitch === undefined) return;
  down.delete(event.code);
  noteOff(pitch);
}

/** Command. Release every held keyboard note (window lost focus: keyup will never come). */
export function releaseAll() {
  for (const pitch of down.values()) noteOff(pitch);
  down.clear();
}

const MIDI_NOTE_ON = 0x90, MIDI_NOTE_OFF = 0x80, MIDI_STATUS_MASK = 0xf0, MIDI_VELOCITY_MAX = 127;

/**
 * Pure function. Decode a MIDI message into a note event, or null for other messages. Note-on with velocity 0 is a note-off.
 *
 * @example decodeMidi([0x90, 60, 100]) // {on: true, pitch: 60, vel: 0.787}
 * @example decodeMidi([0x80, 60, 0])   // {on: false, pitch: 60, vel: 0}
 * @example decodeMidi([0xb0, 7, 100])  // null
 */
export function decodeMidi([status, data1, data2]) {
  const kind = status & MIDI_STATUS_MASK;
  if (kind === MIDI_NOTE_ON && data2 > 0) return {on: true, pitch: data1, vel: Math.round(data2 / MIDI_VELOCITY_MAX * 1000) / 1000};
  if (kind === MIDI_NOTE_OFF || kind === MIDI_NOTE_ON) return {on: false, pitch: data1, vel: 0};
  return null;
}

/**
 * Command. Ask for Web MIDI access (on a user action) and play notes from every input on the selected channel. Sets
 * app.midi to a readable status ("2 MIDI inputs", or why MIDI is unavailable).
 */
export async function connectMidi() {
  if (!window.isSecureContext) { app.midi = "MIDI needs https or localhost"; return; }
  if (typeof navigator.requestMIDIAccess !== "function") { app.midi = "This browser has no Web MIDI"; return; }
  let access;
  try {
    access = await navigator.requestMIDIAccess();
  } catch (error) {
    app.midi = `MIDI refused: ${error.message}`;  // the user denied permission: shown, not hidden
    return;
  }
  const listen = () => {
    const inputs = [...access.inputs.values()];
    for (const input of inputs) input.onmidimessage = message => {
      const note = decodeMidi(message.data);
      if (note) note.on ? noteOn(note.pitch, note.vel) : noteOff(note.pitch);
    };
    app.midi = inputs.length ? `${inputs.length} MIDI input${inputs.length > 1 ? "s" : ""}` : "No MIDI inputs";
  };
  access.onstatechange = listen;
  listen();
}
