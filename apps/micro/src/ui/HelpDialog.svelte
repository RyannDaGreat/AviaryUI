<!-- HelpDialog: how the app works and its keyboard shortcuts. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";

  let modal;
  const SHORTCUTS = [
    ["Ctrl+Enter", "Build and run in the simulator"],
    ["Ctrl+Shift+Enter", "Verify (build only)"],
    ["Ctrl+U", "Upload to a board"],
    ["Ctrl+S", "Save the sketch tab"],
    ["Ctrl+Shift+S", "Save the project (code and wiring)"],
    ["Ctrl+O", "Open a file"],
    ["Space", "Pause or resume the simulation (when the board has focus)"],
    ["R", "Rotate the selected part"],
    ["Delete", "Delete the selected part or wire"],
    ["Ctrl+Z / Ctrl+Y", "Undo / redo a circuit edit (in the editor: text)"],
    ["Escape", "Cancel placing a part"],
    ["Wheel", "Zoom the board"],
    ["Drag empty board", "Pan the board"],
  ];
  export const open = () => modal.open();
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close">
  <div class="cols">
    <div>
      <h2>How it works</h2>
      <p>Write a sketch on the left. <strong>Run</strong> compiles it with a real AVR compiler running in this page (WebAssembly), loads the machine code into an emulated ATmega328P and runs it at 16 MHz.</p>
      <p>Wire parts on the breadboard: pick a part from the palette, click the board to place it; drag from any hole or pin to run a wire. Click a part to change its settings (knob, temperature, distance, colour).</p>
      <p>Works with Uno-compatible boards (ATmega328P, 16 MHz). The Upload button flashes a real board over Web Serial (Chrome or Edge, https or localhost only).</p>
    </div>
    <div>
      <h2>Shortcuts</h2>
      <dl>{#each SHORTCUTS as [keys, what]}<dt>{keys}</dt><dd>{what}</dd>{/each}</dl>
    </div>
  </div>
</Modal>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--accent); }
  p { margin: var(--zero) var(--zero) var(--space-medium); }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero); font-size: var(--font-size-small); }
  dt { font-family: var(--font-code); color: var(--accent); }
  dd { margin: var(--zero); color: var(--muted); }
</style>
