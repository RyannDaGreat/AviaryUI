<script>
  import { ui, platformNotice } from '../store.svelte.js';
  import Modal from './Modal.svelte';

  const notice = platformNotice();
  const SHORTCUTS = [
    ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z / Ctrl+Y', 'Redo'], ['Ctrl+S', 'Save'], ['Ctrl+Shift+S', 'Save as…'], ['Ctrl+O', 'Open a file'],
    ['Ctrl+E', 'Export PNG…'], ['Ctrl+Shift+E', 'Export SVG…'], ['Alt+N', 'New expression'], ['Alt+T', 'New table'],
    ['Space', 'Play / pause all sliders'], ['+  /  −', 'Zoom in / out'], ['0  or  Home', 'Reset the view'], ['Arrow keys', 'Pan the graph'],
    ['Enter', 'New line after the current one'], ['↑ / ↓', 'Move between expressions'], ['Esc', 'Close menus and dialogs'], ['?  or  F1', 'This help'],
  ];
  const SYNTAX = [
    ['y = x^2', 'function; just type x^2 for the same thing'],
    ['f(x) = sin(x)/x', 'define a function, then use f(2), f\'(x), f(L)'],
    ['a = 3', 'a constant becomes a slider; undefined names offer “Add slider”'],
    ['x^2 + y^2 = 9', 'implicit equation (any relation of x and y)'],
    ['y < x^2  {x > 0}', 'inequality shading, with a {restriction}'],
    ['(cos(t), sin(t))', 'parametric curve; set the t-range under it'],
    ['r = 1 + cos(theta)', 'polar curve (θ range editable)'],
    ['(2, 3)  or  P = (a, b)', 'point; drag it if it uses numbers or sliders'],
    ['L = [1...10]', 'list; [1,3...11] steps by 2; L[2], L[L>5], mean(L)'],
    ['{x<0: -x, x}', 'piecewise; 0<x<2 chained comparisons work too'],
    ['y_1 ~ m x_1 + b', 'regression of a table column; any model with parameters'],
    ['d/dx x^3, f\'(x)', 'derivative;   int(0, 1, x^2)  integral;   sum(k,1,10,k^2)  series'],
    ['sqrt(), abs(), |x|, nthroot, ln, log, floor, mod, nCr, ...', 'also sin cos tan asin ... sinh, atan2, min/max, sort, polygon(A,B,C)'],
    ['2pi, 45°, π, θ, ≤, ≥', 'type them, or use the keypad'],
  ];
</script>

<Modal title="Help &amp; shortcuts" onclose={() => { ui.dialog = null; }} width={760}>
  <div class="cols">
    <section>
      <h3>Keyboard shortcuts</h3>
      <table>
        <tbody>
          {#each SHORTCUTS as [k, d]}
            <tr><td><kbd>{k}</kbd></td><td>{d}</td></tr>
          {/each}
        </tbody>
      </table>
      <h3>Mouse and touch</h3>
      <ul>
        <li>Drag to pan, scroll or pinch to zoom (Shift = x only, Alt = y only), double-click to zoom in.</li>
        <li>Click a curve to see its roots, extrema and intersections; click a dot to pin its label.</li>
        <li>Drag any point defined by numbers or sliders, or any table point.</li>
      </ul>
    </section>
    <section>
      <h3>Typing math</h3>
      <table class="syn">
        <tbody>
          {#each SYNTAX as [k, d]}
            <tr><td><code>{k}</code></td><td>{d}</td></tr>
          {/each}
        </tbody>
      </table>
    </section>
  </div>
  {#if notice}
    <p class="notice"><strong>Saving files:</strong> {notice}</p>
  {:else}
    <p class="notice ok"><strong>Saving files:</strong> your browser supports direct saving, so Save writes to the file you picked.</p>
  {/if}
</Modal>

<style>
  .cols { display: grid; grid-template-columns: 1fr 1.25fr; gap: 22px; }
  @media (max-width: 720px) { .cols { grid-template-columns: 1fr; } }
  h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.09em; color: var(--muted); }
  table { border-collapse: collapse; width: 100%; font-size: 13px; margin-bottom: 14px; }
  td { padding: 4px 6px 4px 0; vertical-align: top; }
  td:first-child { white-space: nowrap; }
  .syn td:first-child { padding-right: 12px; }
  code { font-family: var(--mono); font-size: 12px; background: var(--panel-3); padding: 1px 5px; border-radius: 5px; }
  ul { margin: 0 0 12px; padding-left: 18px; font-size: 13px; line-height: 1.5; }
  .notice { margin: 14px 0 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--warn) 14%, transparent); font-size: 12.5px; line-height: 1.45; }
  .notice.ok { background: color-mix(in srgb, var(--ok) 13%, transparent); }
</style>
