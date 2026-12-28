<!--
  Status bar: the computer-keyboard piano (on/off, octave), MIDI input, the latest message, and the shortcuts list.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {app, selectedChannel} from "../state/app.svelte.js";
  import {shiftOctave, connectMidi, SHORTCUTS} from "../state/input.js";
  import {pitchName} from "../model/time.js";

  const EDITOR_SHORTCUTS = [
    "Z–M, Q–P: play notes ([ ] octave)", "Piano roll: click draws, drag edge resizes, Delete removes, Ctrl+A / C / V / D, Ctrl+Q quantize",
    "Rack: click a step toggles it, drag over steps paints, right-drag sets velocity", "Playlist: click paints the pattern, right-click deletes, Ctrl+wheel zooms",
  ];
  let help;
  const SECURE = window.isSecureContext;
  const channel = $derived(selectedChannel());
</script>

<footer class="theme-toolbar" aria-label="Status bar">
  <button class="icon-button theme-control" class:active={app.keyboardPiano} type="button" aria-label="Keyboard piano" aria-pressed={app.keyboardPiano} onclick={() => { app.keyboardPiano = !app.keyboardPiano; }}><iconify-icon icon="mdi:piano"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Octave down ([)" onclick={() => shiftOctave(-1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
  <span class="joined-control bar-readout sq-2" aria-label="Keyboard octave">{pitchName(app.keyboardOctave * 12)}</span>
  <button class="icon-button theme-control" type="button" aria-label="Octave up (])" onclick={() => shiftOctave(1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
  <button class="theme-control sq-3" class:active={app.midi.endsWith("input") || app.midi.endsWith("inputs")} type="button" title="Connect MIDI keyboard" onclick={connectMidi}><iconify-icon icon="mdi:midi-port"></iconify-icon>MIDI</button>
  <span class="bar-text plays">{channel ? `Keys play ${channel.name}` : "No channel selected"}</span>
  <span class="bar-text http" title={SECURE ? undefined : "MIDI needs https or localhost"}>{SECURE ? "" : "Plain http: no MIDI"}</span>
  <span class="bar-text message" role="status">{app.midi}{app.midi && app.status ? " · " : ""}{app.status}</span>
  <button class="icon-button theme-control" class:active={app.showBrowser} type="button" aria-label="Browser (Ctrl+B)" aria-pressed={app.showBrowser} onclick={() => { app.showBrowser = !app.showBrowser; }}><iconify-icon icon="mdi:page-layout-sidebar-left"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={app.showInspector} type="button" aria-label="Inspector (Ctrl+J)" aria-pressed={app.showInspector} onclick={() => { app.showInspector = !app.showInspector; }}><iconify-icon icon="mdi:page-layout-sidebar-right"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Shortcuts" onclick={() => help.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
</footer>

<Modal bind:this={help} title="Keyboard shortcuts" class="fit" cancel="Close">
  <ul class="keys">
    {#each SHORTCUTS.filter(each => each[2]) as [, , text]}<li>{text}</li>{/each}
    {#each EDITOR_SHORTCUTS as text}<li>{text}</li>{/each}
  </ul>
</Modal>

<style>
  .plays { flex: none; width: calc(6 * var(--toolbar-step)); }  /* a fixed column, so the message after it never moves */
  .http { flex: none; width: calc(4 * var(--toolbar-step) + var(--line-width)); }  /* a fixed column when shown: the message after it never moves */
  .http:empty { display: none; }
  .message { flex: 1; }
  .keys { margin: var(--zero); padding: var(--zero); list-style: none; display: grid; gap: var(--space-small); }
</style>
