<!--
  HelpDialog: the keyboard and mouse controls of the editor and of play.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";

  const EDITOR = [
    ["Paint, rectangle, fill, erase", "B  R  F  E"], ["Pick, select and move", "I  V"], ["Layers back, main, front", "1  2  3"],
    ["Undo, redo", "Ctrl+Z  Ctrl+Shift+Z"], ["Delete selected object", "Delete"], ["Erase with any brush", "right mouse button"],
    ["Pan the view", "middle mouse  or  Space + drag"], ["Zoom, fit level", "wheel  +  -  0"], ["Play from the start", "Enter"], ["Play from the pointer", "Shift+Enter  or  Alt + click"],
    ["Save, open", "Ctrl+S  Ctrl+O"], ["Grid", "G"],
  ];
  const PLAY = [
    ["Move", "arrows  or  A D  or  d-pad"], ["Jump (hold for height)", "Space  Z  K  or  A button"], ["Run, throw a snowball", "Shift  X  J  or  X button"],
    ["Duck (big penguin)", "Down  S"], ["Pause", "Esc  P  or  Start"], ["Restart the level", "R"],
  ];
  let modal;
  /** Command. Opens the dialog. */
  export function open() { modal.open(); }
</script>

<Modal bind:this={modal} title="Controls" cancel="Close">
  {#each [["Editor", EDITOR], ["Play", PLAY]] as [title, rows]}
    <table class="facts" aria-label={title}>
      <thead><tr><th colspan="2">{title}</th></tr></thead>
      <tbody>{#each rows as [action, combo]}<tr><td>{action}</td><td class="keys">{combo}</td></tr>{/each}</tbody>
    </table>
  {/each}
</Modal>

<style>
  .facts { border-collapse: collapse; width: var(--full); margin-bottom: var(--space-large); }
  .facts :is(th, td) { height: var(--row-height); padding: var(--zero) var(--text-inset); text-align: left; border-bottom: var(--line-width) solid var(--line); }
  .facts th { color: var(--accent); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .keys { font-family: var(--font-code); font-size: var(--font-size-small); text-align: right; color: var(--muted); }
</style>
