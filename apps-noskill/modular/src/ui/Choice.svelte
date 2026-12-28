<script>
  import { GLYPHS } from './glyphs.js';
  let { def, value, onchange, oncommit = () => {} } = $props();
  const n = $derived(def.options.length);
  const mode = $derived(def.glyphs ? 'glyph' : def.options.length <= 3 ? 'seg' : 'step');
  function set(i) { i = (i + n) % n; if (i !== value) { onchange(i); oncommit(); } }
  function wheel(e) { e.preventDefault(); e.stopPropagation(); set(value + (e.deltaY < 0 ? 1 : -1)); }
  function key(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { set(value + 1); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { set(value - 1); e.preventDefault(); e.stopPropagation(); }
  }
</script>

<div class="choice" role="toolbar" aria-label={def.label} onwheel={wheel} onkeydown={key} tabindex="-1">
  {#if mode === 'glyph'}
    <div class="seg glyphs">
      {#each def.options as o, i}
        <button class={[(i === value) && 'on']} onclick={() => set(i)} title={o} aria-label={o} aria-pressed={i === value}>
          <svg viewBox="0 0 24 14" width="22" height="13"><path d={GLYPHS[def.glyphs[i]]} /></svg>
        </button>
      {/each}
    </div>
  {:else if mode === 'seg'}
    <div class="seg">
      {#each def.options as o, i}
        <button class={[(i === value) && 'on']} onclick={() => set(i)} aria-pressed={i === value}>{o}</button>
      {/each}
    </div>
  {:else}
    <div class="stepper" title={def.label + ': click arrows or scroll'}>
      <button onclick={() => set(value - 1)} aria-label="previous {def.label}">◀</button>
      <span class="sv">{def.options[value]}</span>
      <button onclick={() => set(value + 1)} aria-label="next {def.label}">▶</button>
    </div>
  {/if}
</div>
