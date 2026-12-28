<script>
  import { ENT_DEFS } from '../lib/defs.js';
  let { editor, ent, rev, ondelete } = $props();
  let live = $state({});
  const def = $derived(ent ? ENT_DEFS[ent.type] : null);
  const keys = $derived(def ? Object.keys(def.props) : []);
  function commit(k, v) { editor.setEntProp(ent, k, v); live[k] = undefined; }
  function val(k) { void rev; return live[k] ?? ent.props[k]; }
</script>

{#if ent && def}
  <div class="insp" data-testid="inspector">
    <div class="hd"><b>{def.label}</b><span class="dim">({ent.x}, {ent.y})</span>
      <button class="btn small danger" onclick={ondelete} aria-label="Delete object">Delete</button></div>
    {#if !keys.length}<p class="dim sm">No settings for this object.</p>{/if}
    {#each keys as k (ent.id + k)}
      <label class="f">
        <span>{def.props[k].label}</span>
        {#if def.props[k].type === 'num'}
          <span class="rg">
            <input type="range" min={def.props[k].min} max={def.props[k].max} step={def.props[k].step} value={val(k)} oninput={(e) => (live[k] = +e.target.value)} onchange={(e) => commit(k, +e.target.value)} data-testid={'prop-' + k} />
            <output>{val(k)}</output>
          </span>
        {:else if def.props[k].type === 'bool'}
          <input type="checkbox" checked={val(k)} onchange={(e) => commit(k, e.target.checked)} data-testid={'prop-' + k} />
        {:else if def.props[k].type === 'sel'}
          <select value={String(val(k))} onchange={(e) => commit(k, def.props[k].options.find((o) => String(o[0]) === e.target.value)[0])} data-testid={'prop-' + k}>
            {#each def.props[k].options as o}<option value={String(o[0])}>{o[1]}</option>{/each}
          </select>
        {:else}
          <textarea rows="3" maxlength="140" value={val(k)} onchange={(e) => commit(k, e.target.value)} data-testid={'prop-' + k}></textarea>
        {/if}
      </label>
    {/each}
  </div>
{:else}
  <p class="dim sm empty">Select an object with the <b>Select</b> tool (<kbd>S</kbd>) — or place one — to edit its settings here.</p>
{/if}

<style>
  .insp { display: flex; flex-direction: column; gap: 8px; }
  .hd { display: flex; gap: 8px; align-items: center; } .hd b { color: var(--accent2); flex: 1; }
  .f { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--dim); }
  .rg { display: flex; align-items: center; gap: 8px; } .rg input { flex: 1; } output { min-width: 34px; text-align: right; color: var(--text); font-variant-numeric: tabular-nums; }
  select, textarea { width: 100%; }
  textarea { resize: vertical; }
  .sm { font-size: 12.5px; } .empty { margin: 0; line-height: 1.5; }
</style>
