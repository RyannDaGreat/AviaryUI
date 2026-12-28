/**
 * The app's state. One score (replaced, never edited in place, so undo keeps the old one), the selection, the note-input
 * caret, the view options and the player's status. Components read these fields; commands change them through the methods.
 */
import {cloneScore, normalizeScore, indexScore, newScore, eachEvent} from './model/score.js';

const MODES = {select: 'select', input: 'input'};

/** Reads a view option from the address (?view=continuous&paper=letter ...), else its default. */
const SIDE_PANEL_MIN_WINDOW = 900;  // px; a narrower window starts with the side panel closed (matches the .tier-narrow breakpoint in app.css)
const fromAddress = (name, fallback) => new URLSearchParams(location.search).get(name) ?? fallback;

class Store {
  score = $state.raw(newScore({title: 'Untitled score', parts: [{name: 'Piano', clefs: ['treble', 'bass']}], measureCount: 8}));
  undoStack = $state.raw([]);
  redoStack = $state.raw([]);
  fileName = $state('Untitled score');
  dirty = $state(false);
  message = $state('');  // one line status: errors and confirmations show in the status readout, never silently
  messageIsError = $state(false);

  selection = $state.raw({ids: [], noteId: null});  // ids of selected events; noteId is the clicked note inside a chord
  mode = $state(MODES.select);
  caret = $state.raw({staff: 0, voice: 0, measure: 0, tick: 0});
  clipboard = $state.raw([]);  // copied events (plain data), for paste
  lastEventId = $state(null);  // the event the caret just wrote, for chord entry
  duration = $state({type: 'quarter', dots: 0});
  restEntry = $state(false);
  accidental = $state(0);  // pending accidental for the next entered note: -1 flat, 0 key, 1 sharp, 2 natural
  naturalNext = $state(false);

  view = $state(fromAddress('view', 'page'));  // 'page' | 'continuous'
  paper = $state(fromAddress('paper', 'a4'));
  font = $state(fromAddress('font', 'Leipzig'));
  nightPaper = $state(fromAddress('paper-ink', 'paper') === 'night');
  zoom = $state(1);
  scale = $state(Number(fromAddress('scale', 45)));  // engraver scale (percent); zoom is the on-screen magnification of the result
  partView = $state(null);  // null = full score, else the index of the part shown alone (part extraction)

  theme = $state(fromAddress('theme', 'light'));
  family = $state(fromAddress('family', 'nocturne'));
  sidePanel = $state(fromAddress('panel', 'palette'));
  sideOpen = $state(fromAddress('side', innerWidth > SIDE_PANEL_MIN_WINDOW ? '1' : '0') !== '0');
  focus = $state(fromAddress('focus', '0') === '1');  // page only: hides the note entry bar, side panel and shortcut bar

  playing = $state(false);
  position = $state(0);  // played position in quarter notes from the start
  loop = $state(false);
  metronome = $state(false);
  tempoPercent = $state(100);
  masterVolume = $state(0.8);
  countIn = $state(false);
  midiStatus = $state('');  // Web MIDI: what is connected, or why it is not available
  mixerRevision = $state(0);  // bumped when a mixer value changes (those edit the staves in place: no re-engraving, no undo step)
  engraverReady = $state(false);
  busy = $state('');  // a long job in progress (export, import)

  /** Pure function. The index of the score's ids. */
  get index() { return indexScore(this.score); }

  /** Query. Selected events, in score order. */
  get selectedEvents() {
    const wanted = new Set(this.selection.ids);
    return [...eachEvent(this.score)].filter(address => wanted.has(address.event.id));
  }

  /**
   * Command. Show a status line. Errors are marked so the readout can colour them.
   * @param {string} text
   * @param {boolean} [isError]
   */
  say(text, isError = false) { this.message = text; this.messageIsError = isError; }

  /**
   * Command. Replace the score by an edited clone. The old score goes on the undo stack and redo is cleared.
   * @param {string} label What the step did (shown in the Edit menu and the status line)
   * @param {(draft: object) => *} mutate Edits the draft in place; its return value is returned
   * @returns {*}
   */
  commit(label, mutate) {
    const draft = cloneScore(this.score);
    const result = mutate(draft);
    normalizeScore(draft);
    this.undoStack = [...this.undoStack, {score: this.score, selection: this.selection, caret: this.caret, label, fileName: this.fileName}];
    this.redoStack = [];
    this.score = draft;
    this.dirty = true;
    this.pruneSelection();
    return result;
  }

  /**
   * Command. Change a staff's mixer settings (volume, pan, mute, solo, instrument) in place. This does not engrave again or
   * add an undo step; the score is marked as changed so the project asks to be saved.
   * @param {number} staff
   * @param {object} patch
   */
  setStaff(staff, patch) {
    Object.assign(this.score.staves[staff], patch);
    this.mixerRevision += 1;
    this.dirty = true;
  }

  /** Command. Drop selected ids that no longer exist after an edit. */
  pruneSelection() {
    const events = this.index.events;
    const ids = this.selection.ids.filter(id => events.has(id));
    if (ids.length !== this.selection.ids.length) this.selection = {ids, noteId: this.index.notes.has(this.selection.noteId) ? this.selection.noteId : null};
  }

  /** Command. Step back one edit. */
  undo() {
    const step = this.undoStack.at(-1);
    if (!step) return false;
    this.redoStack = [...this.redoStack, {score: this.score, selection: this.selection, caret: this.caret, label: step.label, fileName: this.fileName}];
    this.undoStack = this.undoStack.slice(0, -1);
    this.score = step.score;
    this.selection = step.selection;
    this.caret = step.caret;
    this.fileName = step.fileName;  // a title edit renames the file readout; undo and redo take the name back with it
    this.dirty = true;
    this.pruneSelection();
    this.say(`Undid: ${step.label}`);
    return true;
  }

  /** Command. Redo the last undone edit. */
  redo() {
    const step = this.redoStack.at(-1);
    if (!step) return false;
    this.undoStack = [...this.undoStack, {score: this.score, selection: this.selection, caret: this.caret, label: step.label, fileName: this.fileName}];
    this.redoStack = this.redoStack.slice(0, -1);
    this.score = step.score;
    this.selection = step.selection;
    this.caret = step.caret;
    this.fileName = step.fileName;  // a title edit renames the file readout; undo and redo take the name back with it
    this.dirty = true;
    this.pruneSelection();
    this.say(`Redid: ${step.label}`);
    return true;
  }

  /**
   * Command. Load a whole new score (new, open, import, demo): history and selection reset.
   * @param {object} score
   * @param {string} name File name shown in the bar
   * @param {boolean} [dirty]
   */
  load(score, name, dirty = false) {
    this.score = normalizeScore(score);
    this.undoStack = [];
    this.redoStack = [];
    this.selection = {ids: [], noteId: null};
    this.caret = {staff: 0, voice: 0, measure: 0, tick: 0};
    this.lastEventId = null;
    this.partView = null;
    this.mode = MODES.select;
    this.position = 0;
    this.fileName = name;
    this.dirty = dirty;
  }
}

export const store = new Store();
export {MODES};
