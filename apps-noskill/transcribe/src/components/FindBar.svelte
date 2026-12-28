<script>
  import { app, closeFind, findStep, replaceCurrent, replaceAll } from '../lib/store.svelte.js';
  import Icon from './Icon.svelte';
  let findInput = $state();
  $effect(() => {
    if (app.find.open && findInput) { findInput.focus(); findInput.select(); }
  });
  const total = $derived(app.findResult.matches.length);
  // keep the cursor inside range when the match list shrinks
  $effect(() => {
    if (app.find.idx >= total && total > 0) app.find.idx = 0;
  });
  function key(e) {
    if (e.key === 'Enter') { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
  }
  function repKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); e.ctrlKey || e.metaKey ? replaceAll() : replaceCurrent(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
  }
</script>

<div class="find" role="search" data-testid="findbar">
  <div class="row">
    <input bind:this={findInput} type="text" placeholder="Find in transcript" bind:value={app.find.q} oninput={() => (app.find.idx = 0)} onkeydown={key} aria-label="Find" data-testid="find-input" />
    <span class="count" data-testid="find-count">
      {#if app.findResult.error}<span class="bad">{app.findResult.error}</span>
      {:else if app.find.q}{total ? `${Math.min(app.find.idx, total - 1) + 1} of ${total}` : 'No matches'}{/if}
    </span>
    <button class="btn sm icon" onclick={() => findStep(-1)} disabled={!total} title="Previous match (Shift+Enter)" aria-label="Previous match">↑</button>
    <button class="btn sm icon" onclick={() => findStep(1)} disabled={!total} title="Next match (Enter)" aria-label="Next match" data-testid="find-next">↓</button>
    <label class="opt" title="Match case"><input type="checkbox" bind:checked={app.find.matchCase} />Aa</label>
    <label class="opt" title="Whole word"><input type="checkbox" bind:checked={app.find.wholeWord} />Word</label>
    <label class="opt" title="Regular expression"><input type="checkbox" bind:checked={app.find.regex} />.*</label>
    <button class="btn sm ghost" onclick={() => (app.find.replace = !app.find.replace)} aria-expanded={app.find.replace}>Replace{app.find.replace ? ' ▴' : ' ▾'}</button>
    <button class="btn sm icon ghost" onclick={closeFind} title="Close (Esc)" aria-label="Close find"><Icon name="close" size={14} /></button>
  </div>
  {#if app.find.replace}
    <div class="row">
      <input type="text" placeholder="Replace with" bind:value={app.find.rep} onkeydown={repKey} aria-label="Replace with" data-testid="replace-input" />
      <button class="btn sm" onclick={replaceCurrent} disabled={!total} data-testid="replace-one">Replace</button>
      <button class="btn sm" onclick={replaceAll} disabled={!total} title="Replace all (Ctrl+Enter)" data-testid="replace-all">Replace all</button>
    </div>
  {/if}
</div>

<style>
  .find { padding: 8px 14px; border-bottom: 1px solid var(--line); background: var(--panel2); display: flex; flex-direction: column; gap: 6px; }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .row input[type='text'] { flex: 1; min-width: 140px; max-width: 320px; }
  .count { font-size: 12.5px; color: var(--muted); min-width: 64px; text-align: center; font-variant-numeric: tabular-nums; }
  .bad { color: var(--danger); }
  .opt { display: inline-flex; gap: 4px; align-items: center; font-size: 12.5px; color: var(--muted); padding: 2px 6px; border: 1px solid var(--line); border-radius: 7px; cursor: pointer; }
  .opt:has(input:checked) { color: var(--text); border-color: var(--aurora); background: color-mix(in srgb, var(--aurora) 14%, transparent); }
  .opt input { display: none; }
</style>
