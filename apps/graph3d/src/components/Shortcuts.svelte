<!--
  The shortcuts and syntax dialog: every key the app answers to, and a cheat sheet of what an expression can be.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  let modal;
  /** Command. Shows the dialog. */
  export const open = () => modal.open();

  const KEYS = [
    ["Ctrl Z / Ctrl Shift Z", "Undo / redo"], ["Ctrl S / Ctrl Shift S", "Save / save as"], ["Ctrl O", "Open"],
    ["Ctrl E / Ctrl Shift E", "Export PNG / STL"], ["Enter", "New row below"], ["Backspace in empty row", "Delete row"],
    ["↑ ↓ in a row", "Previous / next row"], ["N", "New row"], ["Space", "Play / pause sliders"], ["1 2 3 4", "Iso, top, front, side view"],
    ["F", "Reset view"], ["A G B L", "Axes, grid, box, labels"], ["C", "Clip to the box"], ["T", "Trace"], ["R", "Auto-rotate"], ["?", "This sheet"],
  ];
  const SYNTAX = [
    ["z = x^2 - y^2", "surface"], ["(cos u sin v, sin u sin v, cos v)", "parametric surface (u, v)"], ["x^2 + y^2 + z^2 = 4", "implicit surface"],
    ["(cos t, sin t, t/4)", "curve (t)"], ["z = sin(r)/r", "polar"], ["r = 2 + sin(3θ)", "cylindrical"], ["ρ = 1 + sin(4θ)/4", "spherical"],
    ["(-y, x, z)", "vector field"], ["(x, y, z)' = (-y, x, 0)", "trajectory"], ["[(0,0,0), (1,2,3)]", "points"], ["a = 2", "slider"], ["f(x, y) = x y", "function"],
  ];
</script>

<Modal bind:this={modal} title="Shortcuts and syntax" class="wide" cancel="Close">
  <div class="sheet">
    <table aria-label="Shortcuts"><tbody>{#each KEYS as [key, what] (key)}<tr><td class="key">{key}</td><td>{what}</td></tr>{/each}</tbody></table>
    <table aria-label="Syntax"><tbody>{#each SYNTAX as [text, what] (text)}<tr><td class="code">{text}</td><td>{what}</td></tr>{/each}</tbody></table>
  </div>
</Modal>

<style>
  .sheet { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-large); }
  table { border-collapse: collapse; width: var(--full); border: var(--line-width) solid var(--line); background: var(--panel); }
  td { height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-normal); }
  .key { color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); white-space: nowrap; }
  .code { font-family: var(--font-code); white-space: nowrap; }
</style>
