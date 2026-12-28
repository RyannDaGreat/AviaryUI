<!-- Help: shortcuts, how to slice, and what plain-http pages cannot do. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {hasFilePickers} from "../lib/files.js";
  import {serialUnavailableReason} from "../lib/serial.js";

  let modal = $state();
  export const open = () => modal.open();
  const SHORTCUTS = [
    ["Ctrl+O", "Open model"], ["Ctrl+Shift+O", "Open project"], ["Ctrl+S", "Save project"], ["Ctrl+Enter", "Slice"], ["Ctrl+E", "Export G-code"],
    ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"], ["Ctrl+D", "Duplicate model"], ["Del", "Delete model"], ["G / R / S", "Move / rotate / scale"],
    ["L", "Lay flat on a face"], ["D", "Drop to bed"], ["A", "Arrange all"], ["T", "Turn 90°"],
    ["1 / 2", "Prepare / Preview"], ["Up / Down", "Layer (Preview)"], ["Space", "Play / pause (Preview)"], ["F", "Fit camera"], ["?", "This help"],
  ];
  const limits = [];
  if (!hasFilePickers()) limits.push("Files save as downloads and open through a file chooser: this page has no file-system access (plain http or an unsupported browser).");
  if (serialUnavailableReason()) limits.push("Sending to a printer is off here: Web Serial needs https or localhost.");
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close">
  <div class="cols">
    <section>
      <h2>Shortcuts</h2>
      <dl>{#each SHORTCUTS as [keys, what]}<dt>{keys}</dt><dd>{what}</dd>{/each}</dl>
    </section>
    <section>
      <h2>Workflow</h2>
      <ol>
        <li>Add models: Open, drop files on the plate, or pick a demo.</li>
        <li>Move, turn and scale them. Lay flat picks a face. Arrange packs the plate.</li>
        <li>Choose Print, Filament and Printer profiles on the right. Edits mark the profile with a leading *; save it as your own.</li>
        <li>Slice. Preview shows every layer and move, with the print as an animation.</li>
        <li>Export the G-code, or send it to a printer (experimental).</li>
      </ol>
      {#if limits.length}<h2>Limits of this page</h2>{#each limits as limit}<p>{limit}</p>{/each}{/if}
    </section>
  </div>
</Modal>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); font-weight: normal; }
  h2:not(:first-child) { margin-top: var(--space-large); }
  dl { display: grid; grid-template-columns: auto 1fr; margin: var(--zero); border-top: var(--line-width) solid var(--line); }
  dt, dd { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; border-bottom: var(--line-width) solid var(--line); }
  dt { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); padding-right: var(--space-large); }
  ol { margin: var(--zero); padding-left: var(--space-large); line-height: 1.6; }
  p { line-height: 1.5; }
</style>
