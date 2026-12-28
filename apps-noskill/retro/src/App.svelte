<script>
  import { onMount } from 'svelte';
  import { app, ui, loadPrefs, writeDraft, mutate } from './lib/store.svelte.js';
  import * as cmd from './lib/commands.js';
  import { registerFileInput, caps } from './lib/fileio.js';
  import TopBar from './lib/TopBar.svelte';
  import Start from './lib/Start.svelte';
  import Board from './lib/Board.svelte';
  import Summary from './lib/Summary.svelte';
  import Dialogs from './lib/Dialogs.svelte';
  import Toasts from './lib/Toasts.svelte';
  import Icon from './lib/Icon.svelte';

  let fileInput = $state();
  let dropping = $state(false);

  loadPrefs();

  onMount(() => {
    registerFileInput(fileInput);
  });

  $effect(() => {
    document.documentElement.dataset.theme = ui.theme;
  });
  $effect(() => {
    document.title = (app.board && app.view !== 'start' ? app.board.title + (app.dirty ? ' •' : '') + ' · ' : '') + 'Penguin Retro';
  });

  function isTyping(t) {
    return t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]');
  }

  function onkey(e) {
    if (ui.confirm || ui.helpOpen || ui.settingsOpen) return; // dialogs own the keyboard
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const typing = isTyping(e.target);
    if (mod && !e.altKey) {
      if (key === 's') {
        e.preventDefault();
        cmd.save(e.shiftKey);
      } else if (key === 'o') {
        e.preventDefault();
        cmd.openFile();
      } else if (key === 'e') {
        e.preventDefault();
        cmd.exportMarkdown('download');
      } else if (key === 'z' || key === 'y') {
        // inside a text field with content, the browser's own text undo wins
        if (typing && e.target.value !== '' && e.target.readOnly !== true) return;
        if (!app.board) return;
        e.preventDefault();
        if (key === 'y' || e.shiftKey) cmd.redo();
        else cmd.undo();
      }
      return;
    }
    if (typing || e.altKey) return;
    if (e.target.closest && e.target.closest('[role=menu]')) return;
    if (e.key === '?') {
      e.preventDefault();
      ui.helpOpen = true;
      return;
    }
    if (!app.board || app.view === 'start') return;
    if (key === 'n') {
      e.preventDefault();
      cmd.focusColumn(0);
    } else if (/^[1-9]$/.test(e.key) && app.view === 'board') {
      e.preventDefault();
      cmd.focusColumn(Number(e.key) - 1);
    } else if (key === 'p') {
      cmd.stepPhase(e.shiftKey ? -1 : 1);
    } else if (key === 't') {
      cmd.toggleTimer();
    } else if (key === 'g') {
      cmd.toggleSummary();
    } else if (key === 'a') {
      cmd.toggleActions();
    } else if (key === 's' && app.view === 'board') {
      sortToggle();
    }
  }
  function sortToggle() {
    mutate('toggle sorting', (b) => {
      b.sortVotes = !b.sortVotes;
    });
  }

  function onbeforeunload(e) {
    if (app.board && app.dirty) {
      writeDraft();
      e.preventDefault();
      e.returnValue = '';
    }
  }

  let dragDepth = 0;
  function hasFiles(e) {
    return e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  }
  function ondragenter(e) {
    if (!hasFiles(e)) return;
    dragDepth++;
    dropping = true;
  }
  function ondragleave(e) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropping = false;
  }
  function ondragover(e) {
    if (hasFiles(e)) e.preventDefault();
  }
  function ondrop(e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropping = false;
    const f = e.dataTransfer.files[0];
    if (f) cmd.openDropped(f);
  }
</script>

<svelte:window onkeydown={onkey} {onbeforeunload} {ondragenter} {ondragleave} {ondragover} {ondrop} />

<div class="app">
  <TopBar />

  {#if !caps.secure && !ui.envNoticeDismissed}
    <div class="env" role="note" data-testid="env-notice">
      <Icon name="warn" size={16} />
      <span>
        Plain <b>http</b> page (not a secure context).
        {#if caps.fsAccess}Saving still works.{:else}The file picker and clipboard need https, so <b>Save</b> downloads a file and <b>Open</b> uses a file chooser.{/if}
      </span>
      <button aria-label="Dismiss notice" onclick={() => (ui.envNoticeDismissed = true)}>×</button>
    </div>
  {/if}

  {#if app.view === 'start' || !app.board}
    <Start />
  {:else if app.view === 'summary'}
    <Summary />
  {:else}
    <Board />
  {/if}
</div>

<input bind:this={fileInput} type="file" accept=".json,.penguinretro.json,application/json" class="sr" tabindex="-1" aria-label="Choose a board file to open" data-testid="file-input" />

{#if dropping}
  <div class="dropzone" aria-hidden="true"><div>Drop a Penguin Retro file to open it</div></div>
{/if}

<Dialogs />
<Toasts />

<style>
  .app {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .env {
    display: flex;
    align-items: center;
    gap: 10px;
    background: var(--c-gold-soft);
    color: var(--ink);
    border-bottom: 1px solid var(--line);
    padding: 7px 16px;
    font-size: 0.88rem;
  }
  .env span {
    flex: 1;
  }
  .env button {
    border: 0;
    background: none;
    font-size: 1.3rem;
    cursor: pointer;
    color: inherit;
  }
  .sr {
    position: fixed;
    width: 1px;
    height: 1px;
    opacity: 0;
    left: 0;
    top: 0;
    pointer-events: none;
  }
  .dropzone {
    position: fixed;
    inset: 0;
    z-index: 600;
    background: rgba(255, 138, 61, 0.2);
    border: 4px dashed var(--c-orange);
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .dropzone div {
    background: var(--panel);
    padding: 18px 28px;
    border-radius: 14px;
    font-size: 1.3rem;
    font-weight: 700;
    box-shadow: var(--shadow-lg);
  }
</style>
