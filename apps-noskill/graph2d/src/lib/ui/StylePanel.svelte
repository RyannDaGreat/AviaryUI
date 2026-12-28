<script>
  import { live, setColor, setStyle, PALETTE } from '../store.svelte.js';

  let { item } = $props();
  const info = $derived(live.info[item.id]);
  const kinds = $derived(info?.plotKinds || []);
  const hasPoints = $derived(kinds.includes('value') || kinds.includes('tablecol') || item.type === 'table');
  const hasFill = $derived(kinds.includes('region') || kinds.includes('value'));
  const hasLine = $derived(!!kinds.length && !(kinds.length === 1 && kinds[0] === 'value' && !item.style?.lines));
  const st = $derived(item.style || {});
</script>

<div class="panel" role="group" aria-label="Style options">
  <div class="line">
    <span class="lab">Color</span>
    <div class="sw">
      {#each PALETTE as c}
        <button class={['swatch', { on: item.color === c }]} style="background:{c}" aria-label="Color {c}" onclick={() => setColor(item.id, c)}></button>
      {/each}
      <input type="color" value={item.color} aria-label="Custom color" oninput={(e) => setColor(item.id, e.target.value)} />
    </div>
  </div>
  {#if hasLine}
    <div class="line">
      <label class="lab" for="w-{item.id}">Line</label>
      <input id="w-{item.id}" type="range" min="0" max="8" step="0.5" value={st.width ?? 2.5} oninput={(e) => setStyle(item.id, { width: +e.target.value })} />
      <span class="v">{(st.width ?? 2.5) === 0 ? 'hidden' : (st.width ?? 2.5) + ' px'}</span>
      <select aria-label="Dash style" value={st.dash || 'solid'} onchange={(e) => setStyle(item.id, { dash: e.target.value })}>
        <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
      </select>
    </div>
  {/if}
  {#if hasPoints}
    <div class="line">
      <label class="lab" for="s-{item.id}">Points</label>
      <input id="s-{item.id}" type="range" min="1" max="14" step="0.5" value={st.size ?? 5} oninput={(e) => setStyle(item.id, { size: +e.target.value })} />
      <span class="v">{st.size ?? 5} px</span>
      <label class="chk"><input type="checkbox" checked={st.points !== false} onchange={(e) => setStyle(item.id, { points: e.target.checked })} /> show</label>
      <label class="chk"><input type="checkbox" checked={!!st.lines} onchange={(e) => setStyle(item.id, { lines: e.target.checked })} /> connect</label>
    </div>
  {/if}
  {#if hasFill}
    <div class="line">
      <label class="lab" for="f-{item.id}">Fill</label>
      <input id="f-{item.id}" type="range" min="0" max="1" step="0.05" value={st.fill ?? 0.3} oninput={(e) => setStyle(item.id, { fill: +e.target.value })} />
      <span class="v">{Math.round((st.fill ?? 0.3) * 100)}%</span>
    </div>
  {/if}
  {#if kinds.includes('value')}
    <div class="line">
      <label class="lab" for="l-{item.id}">Label</label>
      <select id="l-{item.id}" value={st.label || 'none'} onchange={(e) => setStyle(item.id, { label: e.target.value })}>
        <option value="none">None</option><option value="coords">Coordinates</option><option value="text">Custom text</option>
      </select>
      {#if st.label === 'text'}
        <input class="txt" type="text" placeholder="Label text" value={st.labelText || ''} oninput={(e) => setStyle(item.id, { labelText: e.target.value })} />
      {/if}
    </div>
  {/if}
</div>

<style>
  .panel { margin-top: 8px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel-2); display: grid; gap: 7px; font-size: 12.5px; }
  .line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .lab { width: 44px; color: var(--muted); }
  .sw { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
  .swatch { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--panel); box-shadow: 0 0 0 1px var(--line-2); padding: 0; }
  .swatch.on { box-shadow: 0 0 0 2px var(--accent); }
  input[type='color'] { width: 24px; height: 24px; border: 0; padding: 0; background: none; border-radius: 6px; }
  input[type='range'] { flex: 1; min-width: 90px; accent-color: var(--accent); }
  .v { min-width: 46px; color: var(--muted); font-variant-numeric: tabular-nums; }
  select, .txt { background: var(--panel); border: 1px solid var(--line-2); border-radius: 6px; padding: 3px 6px; }
  .txt { flex: 1; min-width: 90px; }
  .chk { display: inline-flex; align-items: center; gap: 4px; color: var(--text); }
</style>
