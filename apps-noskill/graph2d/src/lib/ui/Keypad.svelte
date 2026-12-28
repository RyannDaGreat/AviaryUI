<script>
  import { handles, toast } from '../store.svelte.js';

  const KEYS = [
    ['x', 'y', 'a', 'b', 't', 'θ', 'π', 'e'].map((l) => ({ l, t: { θ: 'theta', π: 'pi' }[l] || l })),
    [
      { l: 'x²', t: '^2' }, { l: 'xʸ', t: '^' }, { l: '√', t: 'sqrt()', b: 1 }, { l: '|a|', t: 'abs()', b: 1 }, { l: 'a/b', t: '/' },
      { l: '( )', t: '()', b: 1 }, { l: '[ ]', t: '[]', b: 1 }, { l: ',', t: ',' },
    ],
    [
      { l: '<', t: '<' }, { l: '>', t: '>' }, { l: '≤', t: '<=' }, { l: '≥', t: '>=' }, { l: '=', t: '=' },
      { l: '{ }', t: '{}', b: 1 }, { l: '…', t: '...' }, { l: '~', t: '~' },
    ],
    [
      { l: 'sin', t: 'sin()', b: 1 }, { l: 'cos', t: 'cos()', b: 1 }, { l: 'tan', t: 'tan()', b: 1 }, { l: 'ln', t: 'ln()', b: 1 },
      { l: 'Σ', t: 'sum(k,1,10,)', b: 1 }, { l: '∫', t: 'int(0,1,)', b: 1 }, { l: 'd/dx', t: "d/dx " }, { l: 'f(x)', t: 'f(x)=' },
    ],
  ];

  function insert(k) {
    const el = handles.activeInput;
    if (!el || !el.isConnected) { toast('Click into an expression first, then use the keypad.', 'info', 2500); return; }
    el.focus();
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    el.setRangeText(k.t, s, e, 'end');
    if (k.b) { const p = el.selectionStart - k.b; el.setSelectionRange(p, p); }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
</script>

<div class="pad" role="group" aria-label="Math keypad">
  {#each KEYS as row}
    <div class="r">
      {#each row as k}
        <button class="k" onmousedown={(e) => e.preventDefault()} onclick={() => insert(k)} title="Insert {k.t}">{k.l}</button>
      {/each}
    </div>
  {/each}
</div>

<style>
  .pad { border-top: 1px solid var(--line); background: var(--panel-2); padding: 8px; display: grid; gap: 5px; }
  .r { display: grid; grid-template-columns: repeat(8, 1fr); gap: 5px; }
  .k {
    padding: 6px 0; border-radius: 7px; border: 1px solid var(--line-2); background: var(--panel); font-family: var(--math); font-size: 15px; min-width: 0;
  }
  .k:hover { background: var(--accent-soft); border-color: var(--accent); }
  .k:active { transform: translateY(1px); }
</style>
