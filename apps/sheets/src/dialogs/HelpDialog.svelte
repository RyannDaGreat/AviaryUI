<!--
  Help dialog: every keyboard shortcut, in groups. One list in one place; the menus show the same keys beside their commands.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";

  const SHORTCUTS = [
    {group: "Move", rows: [["Arrow keys", "Move the cell cursor"], ["Ctrl+Arrow", "Jump to the edge of the data"], ["Tab, Shift+Tab", "Next, previous cell (within a selection)"], ["Enter, Shift+Enter", "Down, up (within a selection)"],
      ["Home, Ctrl+Home", "Start of the row, of the sheet"], ["Ctrl+End", "Last used cell"], ["Page Up, Page Down", "One screen up, down (Alt for sideways)"], ["Name box", "Type a cell or range to go to it"]]},
    {group: "Select", rows: [["Shift+Arrow", "Grow the selection"], ["Ctrl+Shift+Arrow", "Grow to the edge of the data"], ["Ctrl+A", "Whole sheet, or the data around the cell"], ["Ctrl+Space, Shift+Space", "Whole column, whole row"], ["Ctrl+click", "Add a range"]]},
    {group: "Edit", rows: [["Type, F2", "Start typing in a cell, edit the cell"], ["Enter, Tab", "Accept and move"], ["Escape", "Cancel the edit"], ["Delete", "Clear contents"], ["Ctrl+Z, Ctrl+Y", "Undo, redo"],
      ["Ctrl+D, Ctrl+R", "Fill down, right"], ["Ctrl+;", "Today's date"], ["Ctrl+Shift+;", "The time now"], ["F4", "Cycle $ in a reference"], ["Alt+Enter", "New line in a cell"]]},
    {group: "Clipboard", rows: [["Ctrl+C, Ctrl+X, Ctrl+V", "Copy, cut, paste"], ["Ctrl+Shift+V", "Paste values only"]]},
    {group: "Format", rows: [["Ctrl+B, Ctrl+I, Ctrl+U", "Bold, italic, underline"], ["Ctrl+5", "Strikethrough"], ["Ctrl+1", "Number format"], ["Ctrl+Shift+L", "Turn the filter on, off"]]},
    {group: "Find and view", rows: [["Ctrl+F, Ctrl+H", "Find, replace"], ["Ctrl+`", "Show formulas"], ["Ctrl+wheel, Ctrl+plus, Ctrl+minus", "Zoom"], ["Ctrl+S, Ctrl+O", "Save, open"], ["F1", "This list"]]},
  ];

  let modal;

  /** Command. Show the list. */
  export function open() { modal.open(); }
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close">
  <div class="help">
    {#each SHORTCUTS as {group, rows} (group)}
      <section>
        <h2>{group}</h2>
        <dl>{#each rows as [keys, what] (keys)}<dt>{keys}</dt><dd>{what}</dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  .help { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(14 * var(--toolbar-step)), 1fr)); gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  dl { display: grid; grid-template-columns: calc(11 * var(--toolbar-step)) 1fr;  /* the same key column in every group, so the eye reads straight down */ gap: var(--space-small) var(--space-medium); margin: var(--zero); }
  dt { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); }
  dd { margin: var(--zero); }
</style>
