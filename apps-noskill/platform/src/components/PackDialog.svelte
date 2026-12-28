<script>
  import Modal from './Modal.svelte';
  import Ico from './Ico.svelte';
  import { THEMES } from '../lib/defs.js';
  import { cloneLevel } from '../lib/level.js';
  import { toast } from '../lib/ui.svelte.js';

  let { pack, currentLevel = null, isBuiltin = false, onchange, onplay, onedit, onsave, onload, onreset, onclose } = $props();
  let rev = $state(0);
  const levels = $derived((void rev, pack.levels.slice()));
  // undo / redo for pack edits (snapshots of the level list and name)
  let undoStack = $state([]), redoStack = $state([]);
  const snap = () => ({ levels: pack.levels.slice(), name: pack.name });
  const restore = (s) => { pack.levels = s.levels.slice(); pack.name = s.name; };
  function record() { undoStack.push(snap()); if (undoStack.length > 100) undoStack.shift(); redoStack.length = 0; }
  function undo() { const s = undoStack.pop(); if (!s) return; redoStack.push(snap()); restore(s); bump(true); }
  function redo() { const s = redoStack.pop(); if (!s) return; undoStack.push(snap()); restore(s); bump(true); }
  function bump(skip) { rev++; onchange && onchange(); }
  function move(i, d) { const j = i + d; if (j < 0 || j >= pack.levels.length) return; record(); const a = pack.levels; [a[i], a[j]] = [a[j], a[i]]; bump(); }
  function remove(i) { if (pack.levels.length <= 1) { toast('A pack needs at least one level.', 'warn'); return; } record(); pack.levels.splice(i, 1); bump(); }
  function add() { if (!currentLevel) return; if (pack.levels.length >= 60) { toast('A pack can hold up to 60 levels.', 'warn'); return; } record(); pack.levels.push(cloneLevel(currentLevel)); bump(); toast('Added “' + currentLevel.name + '” to the pack', 'good'); }
  let nameBefore = null;
  function nameFocus() { nameBefore = pack.name; }
  function nameChange() { if (nameBefore !== null && nameBefore !== pack.name) { const cur = pack.name; pack.name = nameBefore; record(); pack.name = cur; } bump(); }
  function key(e) {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  }
</script>

<svelte:window onkeydown={key} />
<Modal title="Level pack / campaign" {onclose} width={700} testid="pack-dialog">
  <div class="row" style="margin-bottom:10px">
    <label class="grow nm">Pack name <input bind:value={pack.name} maxlength="60" onfocus={nameFocus} onchange={nameChange} data-testid="pack-name" /></label>
    <button class="btn" onclick={undo} disabled={!undoStack.length} aria-label="Undo pack edit" title="Undo (Ctrl+Z)" data-testid="pack-undo"><Ico name="undo" size={15} /></button>
    <button class="btn" onclick={redo} disabled={!redoStack.length} aria-label="Redo pack edit" title="Redo (Ctrl+Y)" data-testid="pack-redo"><Ico name="redo" size={15} /></button>
    <button class="btn primary" onclick={() => onplay(0)} data-testid="pack-play-all"><Ico name="play" size={15} /> Play all</button>
  </div>
  {#if isBuiltin}<p class="dim sm">This is the built-in <b>Penguin Parade</b> campaign. Edit it freely — your changes are kept in this browser, and you can reset it any time.</p>{/if}
  <ol data-testid="pack-list">
    {#each levels as lv, i}
      <li>
        <span class="n">{i + 1}</span>
        <div class="grow"><b>{lv.name}</b><br /><span class="dim sm">{THEMES[lv.theme]?.name} · {lv.w}×{lv.h}{lv.timeLimit ? ' · ' + Math.floor(lv.timeLimit / 60) + ':' + String(lv.timeLimit % 60).padStart(2, '0') : ''}</span></div>
        <button class="btn small green" onclick={() => onplay(i)} title="Play from this level" aria-label="Play {lv.name}"><Ico name="play" size={13} /></button>
        <button class="btn small" onclick={() => onedit(lv)} title="Edit this level">Edit</button>
        <button class="btn small" onclick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Ico name="up" size={13} /></button>
        <button class="btn small" onclick={() => move(i, 1)} disabled={i === levels.length - 1} aria-label="Move down"><Ico name="down" size={13} /></button>
        <button class="btn small danger" onclick={() => remove(i)} aria-label="Remove {lv.name}"><Ico name="trash" size={13} /></button>
      </li>
    {/each}
  </ol>
  <div class="row wrap" style="margin-top:12px">
    <button class="btn" onclick={add} disabled={!currentLevel} data-testid="pack-add">+ Add current editor level</button>
    <span class="grow"></span>
    <button class="btn" onclick={onload} data-testid="pack-load">Load pack file…</button>
    <button class="btn" onclick={onsave} data-testid="pack-save">Save pack file…</button>
    <button class="btn danger small" onclick={onreset}>Reset to built-in</button>
  </div>
</Modal>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 46vh; overflow: auto; }
  li { display: flex; gap: 6px; align-items: center; background: var(--bg0); border: 1px solid var(--line); border-radius: 10px; padding: 6px 10px; }
  .n { width: 26px; height: 26px; border-radius: 50%; background: var(--bg3); display: grid; place-items: center; font-weight: 800; color: var(--accent2); }
  .nm { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--dim); }
  .wrap { flex-wrap: wrap; } .sm { font-size: 12px; }
</style>
