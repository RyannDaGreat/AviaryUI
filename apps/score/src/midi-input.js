/**
 * MIDI keyboard input through Web MIDI. Browsers allow it only in a secure context (https or localhost), so over plain http the
 * button says so instead of failing silently. In note input, each key pressed enters that pitch; keys pressed together
 * (within a short window) form a chord. Outside note input, a key sounds nothing and changes nothing.
 */
import {store} from './store.svelte.js';
import * as act from './actions.js';
import {spellMidi} from './model/pitch.js';
import {keyAt} from './model/score.js';

const NOTE_ON = 0x90;
const NOTE_OFF = 0x80;
const STATUS_MASK = 0xf0;
const CHORD_WINDOW_MS = 60;  // keys that go down within this time of the first one belong to one chord

let access = null;
let lastKeyTime = 0;

/** Command. Ask the browser for MIDI and listen to every input. Reports why it cannot, in the status line. */
export async function midiStart() {
  if (!window.isSecureContext) { store.midiStatus = 'MIDI keyboards need https or localhost'; store.say(`${store.midiStatus}. This page is plain http, so the browser hides MIDI.`, true); return; }
  if (!navigator.requestMIDIAccess) { store.midiStatus = 'This browser has no Web MIDI'; store.say(`${store.midiStatus}. Try Chrome or Edge.`, true); return; }
  try {
    access = await navigator.requestMIDIAccess();
  } catch (error) {
    store.midiStatus = 'MIDI access was refused';
    store.say(`MIDI access was refused: ${error.message}`, true);
    return;
  }
  const attach = () => {
    const inputs = [...access.inputs.values()];
    for (const input of inputs) input.onmidimessage = onMessage;
    store.midiStatus = inputs.length ? `MIDI: ${inputs.map(input => input.name).join(', ')}` : 'No MIDI keyboard found';
    store.say(store.midiStatus);
  };
  access.onstatechange = attach;
  attach();
  if (!store.mode || store.mode !== 'input') act.toggleNoteInput();
}

/** Command. One MIDI message from a keyboard. */
function onMessage(message) {
  const [status, note, velocity] = message.data;
  const kind = status & STATUS_MASK;
  if (kind !== NOTE_ON || velocity === 0 || kind === NOTE_OFF) return;
  if (store.mode !== 'input') return;
  const fifths = keyAt(store.score, store.caret.measure).fifths;
  const pitch = spellMidi(note, fifths);
  const now = performance.now();
  const asChord = now - lastKeyTime < CHORD_WINDOW_MS && Boolean(store.lastEventId);
  lastKeyTime = now;
  act.enterPitch(pitch, asChord);
}
