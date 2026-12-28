// Web MIDI input. navigator.requestMIDIAccess only exists in secure contexts (https / localhost) and in
// browsers that implement it. Every failure mode is reported to the user (never silent).
import { UI, noteOn, noteOff, controller, toast } from './store.svelte.js';

let access = null;

export async function enableMidi() {
  if (UI.midi.state === 'on') { refresh(); toast(UI.midi.msg, 'info'); return; }
  if (!('requestMIDIAccess' in navigator)) {
    const why = window.isSecureContext ? 'This browser does not support Web MIDI (try Chrome or Edge).' : 'Web MIDI needs a secure context: open this page via https:// or http://localhost instead of a plain-http network address.';
    UI.midi = { state: 'unavailable', inputs: [], msg: why };
    toast(why, 'warn', 8000);
    return;
  }
  try {
    access = await navigator.requestMIDIAccess();
    access.onstatechange = refresh;
    refresh();
    toast(UI.midi.msg, 'ok');
  } catch (e) {
    const msg = 'MIDI access was not granted: ' + (e && e.message ? e.message : e);
    UI.midi = { state: 'unavailable', inputs: [], msg };
    toast(msg, 'warn', 7000);
  }
}

function refresh() {
  if (!access) return;
  const inputs = [];
  for (const inp of access.inputs.values()) {
    inp.onmidimessage = onMessage;
    inputs.push(inp.name || 'MIDI input');
  }
  UI.midi = {
    state: 'on', inputs,
    msg: inputs.length ? 'MIDI in: ' + inputs.join(', ') : 'MIDI enabled — no input devices found yet (plug one in).',
  };
}

function onMessage(e) {
  const [st, d1, d2] = e.data;
  const cmd = st & 0xf0;
  if (cmd === 0x90 && d2 > 0) noteOn(d1, d2 / 127);
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) noteOff(d1);
  else if (cmd === 0xe0) controller('bend', (((d2 << 7) | d1) - 8192) / 8192);
  else if (cmd === 0xb0 && d1 === 1) controller('mod', d2 / 127);
}
