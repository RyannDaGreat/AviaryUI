<script>
  import { app } from '../lib/app.svelte.js';
  import { evalExpr } from '../lib/expr.js';
  let { value, oninput, label = '', id = undefined, suffix = '' } = $props();
  const res = $derived.by(() => {
    try { return { v: evalExpr(String(value ?? ''), app.scope) }; } catch (e) { return { err: e.message }; }
  });
  const plain = $derived(/^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(String(value ?? '')));
  const fmt = (v) => (Math.round(v * 10000) / 10000).toString();
</script>

<div class={['expr', { 'bad': res.err }]}>
  <input {id} aria-label={label} value={value ?? ''} oninput={(e) => oninput(e.currentTarget.value)} spellcheck="false" autocomplete="off" />
  {#if res.err}<span class="tag err" title={res.err}>⚠ {res.err}</span>
  {:else if !plain}<span class="tag">= {fmt(res.v)}{suffix}</span>
  {:else if suffix}<span class="tag dim">{suffix}</span>{/if}
</div>

<style>
  .expr { display: flex; align-items: center; background: var(--field); border: 1px solid var(--line); border-radius: 5px; min-width: 0; }
  .expr:focus-within { border-color: var(--accent); }
  .expr.bad { border-color: var(--bad); }
  input { flex: 1; min-width: 0; background: transparent; border: 0; color: var(--text); padding: 5px 7px; font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; outline: none; }
  .tag { padding: 0 7px; font-size: 11px; color: var(--accent); white-space: nowrap; max-width: 55%; overflow: hidden; text-overflow: ellipsis; }
  .tag.err { color: var(--bad); }
  .tag.dim { color: var(--muted); }
</style>
