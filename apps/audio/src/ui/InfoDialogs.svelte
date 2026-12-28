<script>
  /**
   * Two read-only dialogs: Keyboard shortcuts (every bound key, from the command table, and the mouse gestures of the
   * lanes) and About (what the app is, what it reads and writes).
   */
  import {session} from "../state.svelte.js";
  import {COMMANDS} from "../commands.js";
  import {displayKeys} from "../keys.js";
  import Modal from "../aviary/svelte/Modal.svelte";

  let help = $state(), about = $state();
  const GROUPS = ["Transport", "Edit", "View", "Tracks", "Effects", "File"];
  const MOUSE = [["Drag in a lane", "Select a time range"], ["Shift + drag", "Extend the selection"], ["Double-click a clip", "Select the whole clip"],
    ["Drag a clip's name bar", "Move it in time, or to another track"], ["Drag a fade handle", "Fade in or out"], ["Envelope tool: click", "Add a volume point"],
    ["Envelope tool: Alt + click", "Remove a point"], ["Ctrl + wheel, pinch", "Zoom around the pointer"], ["Shift + wheel, sideways swipe", "Scroll in time"],
    ["Drag the navigator window", "Scroll; drag its edges to zoom"], ["Drop audio files", "Import them"]];
  const rows = group => COMMANDS.filter(command => command.group === group && command.keys);

  $effect(() => {
    if (session.dialog?.name === "help") help.open();
    else if (session.dialog?.name === "about") about.open();
  });
</script>

<Modal bind:this={help} title="Keyboard shortcuts" class="wide" cancel="Close" onclose={() => { session.dialog = null; }}>
  <div class="columns">
    {#each GROUPS as group}
      <section>
        <h3>{group}</h3>
        {#each rows(group) as command}<div class="row"><span>{command.label}</span><kbd>{displayKeys(command.keys)}</kbd></div>{/each}
      </section>
    {/each}
    <section>
      <h3>Mouse</h3>
      {#each MOUSE as [gesture, result]}<div class="row"><span>{result}</span><kbd>{gesture}</kbd></div>{/each}
    </section>
  </div>
</Modal>

<Modal bind:this={about} title="About Penguin Audio" class="fit" cancel="Close" onclose={() => { session.dialog = null; }}>
  <div class="about">
    <h3>Penguin Audio</h3>
    <p>A multitrack recorder and editor that runs in this page. Nothing is uploaded: recording, editing, effects and export all happen on your computer.</p>
    <p>Opens WAV, MP3, Ogg, FLAC and whatever else your browser can decode. Exports WAV, FLAC, MP3, Ogg Vorbis and WebM Opus. Projects save as a .penguinaudio file with every clip's audio inside.</p>
    <p>The demos are synthesized from scratch when you open them.</p>
  </div>
</Modal>

<style>
  .columns { columns: 3 calc(10 * var(--toolbar-step)); column-gap: calc(2 * var(--space-large)); }
  section { break-inside: avoid; margin-bottom: var(--space-large); }
  h3 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .row { display: flex; justify-content: space-between; align-items: center; gap: var(--space-medium); height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  kbd { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); text-align: right; }
  .about { max-width: calc(12 * var(--toolbar-step)); }
  .about h3 { color: var(--text); font-size: var(--font-size-normal); }
  .about p { margin: var(--space-medium) var(--zero) var(--zero); line-height: 1.5; letter-spacing: normal; }
</style>
