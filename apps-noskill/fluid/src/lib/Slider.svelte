<script>
  import { commitParams } from './app.svelte.js';
  let { obj, key, label, min = 0, max = 1, step = 0.01, fmt = null, hint = '', onchange = null, commit = true, id = '' } = $props();
  const show = (v) => (fmt ? fmt(v) : Math.abs(step) >= 1 ? String(Math.round(v)) : Number(v).toFixed(step < 0.01 ? 3 : 2));
  const rid = Math.random().toString(36).slice(2, 7);
  const uid = $derived(id || `sl-${key}-${rid}`);
</script>

<div class="slider" title={hint}>
  <label for={uid}>{label}</label>
  <output>{show(obj[key])}</output>
  <input
    id={uid}
    type="range"
    {min}
    {max}
    {step}
    bind:value={obj[key]}
    oninput={() => onchange && onchange(obj[key], false)}
    onchange={() => { onchange && onchange(obj[key], true); if (commit) commitParams(`Change ${label.toLowerCase()}`); }}
    style="--pct:{((obj[key] - min) / (max - min)) * 100}%"
  />
</div>

<style>
  .slider { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 8px; margin: 9px 0; }
  label { font-size: 12px; color: var(--dim); }
  output { font-size: 11.5px; font-variant-numeric: tabular-nums; color: var(--text); opacity: 0.85; }
  input { grid-column: 1 / -1; }
</style>
