<script>
  import Modal from './Modal.svelte';
  import Ico from './Ico.svelte';
  import { lsGet, lsSet } from '../lib/storage.js';
  import { serializeLevel, deserializeLevel } from '../lib/level.js';
  import { THEMES } from '../lib/defs.js';
  import { toast } from '../lib/ui.svelte.js';

  // "My levels": levels kept in this browser's localStorage.
  let { currentLevel = null, onopen, onclose } = $props();
  let items = $state(lsGet('penguin.library', []));
  function persist() {
    if (!lsSet('penguin.library', items)) { toast('Browser storage is full or blocked — could not update My levels. Save as a file instead.', 'error', 7000); return false; }
    return true;
  }
  function saveCurrent() {
    if (!currentLevel) return;
    const data = serializeLevel(currentLevel);
    const prev = items.slice();
    const i = items.findIndex((x) => x.name === data.name);
    const entry = { name: data.name, saved: new Date().toISOString().slice(0, 16).replace('T', ' '), theme: data.theme, w: data.w, h: data.h, data };
    if (i >= 0) items[i] = entry; else items.push(entry);
    if (persist()) toast('Saved “' + data.name + '” in this browser', 'good'); else items = prev;
  }
  function open(it) { try { onopen(deserializeLevel(it.data)); } catch (e) { toast('Could not open that level: ' + e.message, 'error'); } }
  function del(i) { const prev = items.slice(); items.splice(i, 1); if (!persist()) items = prev; }
</script>

<Modal title="My levels (this browser)" {onclose} width={620} testid="library-dialog">
  <div class="row" style="margin-bottom:12px">
    <button class="btn primary" onclick={saveCurrent} disabled={!currentLevel} data-testid="lib-save">Save current level here</button>
    <span class="dim sm">Stored in your browser’s local storage. Use File → Save for a shareable file.</span>
  </div>
  {#if !items.length}<p class="dim">Nothing saved yet.</p>{/if}
  <ul>
    {#each items as it, i}
      <li>
        <div class="grow"><b>{it.name}</b><br /><span class="dim sm">{THEMES[it.theme]?.name} · {it.w}×{it.h} · saved {it.saved}</span></div>
        <button class="btn small" onclick={() => open(it)}>Open</button>
        <button class="btn small danger" onclick={() => del(i)} aria-label="Delete {it.name}"><Ico name="trash" size={14} /></button>
      </li>
    {/each}
  </ul>
</Modal>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; gap: 8px; align-items: center; background: var(--bg0); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; }
  .sm { font-size: 12px; }
</style>
