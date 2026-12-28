<!--
  HelpDialog — keyboard shortcuts and what can be typed. Reads the same table as the key handler.
-->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {SHORTCUTS, displayKeys} from "../state/shortcuts.js";

  let modal;
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
  const KINDS = [
    ["y = x^2   or   x^2", "a curve; also y > sin x for shading"],
    ["x^2 + y^2 = 9", "an equation in x and y, or 0 < x < 3 and y < x"],
    ["(cos t, sin t)", "a parametric curve; set its t range in Style"],
    ["r = sin 3θ", "a polar curve"],
    ["a = 2", "a slider: drag it, or press play"],
    ["f(x) = x^3 - 3x", "a function; use f(2), f'(x), ∫, d/dx"],
    ["(2, 3)", "a point you can drag; also lists [1...10]"],
    ["y_1 ~ m x_1 + b", "a regression over a table's columns"],
    ["{x < 0: -x, x^2}", "a piecewise definition"],
  ];

  /** Command. Opens the dialog. */
  export function open() { modal.open(); }
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close">
  <div class="columns">
    <section aria-label="Shortcuts">
      <h2>Shortcuts</h2>
      <dl>
        {#each SHORTCUTS as shortcut}
          <dt><kbd>{displayKeys(shortcut.keys, MAC)}</kbd>{#if shortcut.alt}<kbd>{displayKeys(shortcut.alt, MAC)}</kbd>{/if}</dt>
          <dd>{shortcut.label}</dd>
        {/each}
        <dt><kbd>Enter</kbd></dt><dd>New row after this one</dd>
        <dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>Move between rows</dd>
        <dt><kbd>Click</kbd></dt><dd>On a curve: trace it. On a grey dot: pin its coordinates</dd>
      </dl>
    </section>
    <section aria-label="What to type">
      <h2>What to type</h2>
      <dl>
        {#each KINDS as [typed, meaning]}
          <dt><code>{typed}</code></dt>
          <dd>{meaning}</dd>
        {/each}
      </dl>
    </section>
  </div>
</Modal>

<style>
  .columns { display: grid; grid-template-columns: 1fr 1.3fr; gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: 400; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero); align-items: baseline; }
  dt { display: flex; gap: var(--space-small); }
  dd { margin: var(--zero); }
  kbd, code { font-family: var(--font-code); font-size: var(--font-size-small); background: var(--background); border: var(--line-width) solid var(--line); padding: var(--poi-pill-padding); white-space: nowrap; }
</style>
