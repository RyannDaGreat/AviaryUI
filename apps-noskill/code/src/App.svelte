<script>
  import { onMount } from 'svelte';
  import {
    project,
    meta,
    ui,
    settings,
    hist,
    toast,
    dismissToast,
    ask,
    loadSettings,
    saveSettings,
    loadDraft,
    editorBridge,
    setActive,
    touch,
    record,
    saveDraftNow,
  } from './lib/state.svelte.js';
  import { actionById, findActionForEvent, appBridge, newFilePrompt, renameFilePrompt, deleteFilePrompt, MOD } from './lib/actions.js';
  import { storageInfo, handleFiles, directAccess } from './lib/fileio.js';
  import { languageOf } from './lib/highlight.js';
  import MenuBar from './lib/MenuBar.svelte';
  import Editor from './lib/Editor.svelte';
  import Preview from './lib/Preview.svelte';
  import Dialog from './lib/Dialog.svelte';
  import Palette from './lib/Palette.svelte';
  import StartScreen from './lib/StartScreen.svelte';
  import Help from './lib/Help.svelte';
  import Logo from './lib/Logo.svelte';

  const info = storageInfo();

  const hadSettings = loadSettings();
  if (!hadSettings && typeof window !== 'undefined' && window.innerWidth < 820) settings.consoleOpen = false;
  const hadDraft = loadDraft();
  ui.start = !hadDraft;
  meta.dirty = false;
  ui.notice = info.direct ? '' : info.detail;

  let innerWidth = $state(1200);
  let dragging = $state(false);
  let fileDrag = $state(false);
  let work = $state();
  let preview = $state();

  const stacked = $derived(settings.layout === 'stack' || innerWidth < 820);
  const lang = $derived(languageOf(project.active));

  $effect(() => {
    document.documentElement.dataset.theme = settings.theme;
  });
  $effect(() => {
    document.title = (meta.dirty ? '• ' : '') + project.name + ' — Penguin Code';
  });
  $effect(() => {
    appBridge.clearLogs = () => preview?.clearLogs();
  });

  function onkeydown(e) {
    if (e.key === 'Escape') {
      if (ui.menu) {
        ui.menu = null;
        return;
      }
    }
    if (ui.dialog || ui.palette || ui.help) return;
    const a = findActionForEvent(e);
    if (!a) return;
    const t = e.target;
    const inOtherField = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') && t !== editorBridge.el;
    if (inOtherField && ['edit.undo', 'edit.redo', 'edit.comment', 'edit.duplicate', 'edit.goto'].includes(a.id)) return;
    if (ui.start && a.group === 'Edit') return;
    e.preventDefault();
    if (a.enabled && !a.enabled()) return;
    a.run();
  }

  function onbeforeunload(e) {
    if (meta.dirty) {
      saveDraftNow();
      // The draft is kept in browser storage, so only warn when that is not possible.
      if (!ui.storageOk) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
  }

  // ----- splitter -----
  function startDrag(e) {
    e.preventDefault();
    dragging = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e) {
    if (!dragging || !work) return;
    const r = work.getBoundingClientRect();
    const pct = stacked ? ((e.clientY - r.top) / r.height) * 100 : ((e.clientX - r.left) / r.width) * 100;
    settings.splitPct = Math.round(Math.min(80, Math.max(20, pct)) * 10) / 10;
  }
  function endDrag() {
    if (dragging) {
      dragging = false;
      saveSettings();
    }
  }
  function splitKey(e) {
    const step = e.shiftKey ? 10 : 3;
    const inc = stacked ? 'ArrowDown' : 'ArrowRight';
    const dec = stacked ? 'ArrowUp' : 'ArrowLeft';
    if (e.key === inc || e.key === dec) {
      e.preventDefault();
      settings.splitPct = Math.min(80, Math.max(20, settings.splitPct + (e.key === inc ? step : -step)));
      saveSettings();
    }
  }

  // ----- drag & drop of files -----
  function ondragover(e) {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      fileDrag = true;
    }
  }
  function ondrop(e) {
    fileDrag = false;
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      handleFiles(Array.from(e.dataTransfer.files), 'auto');
    }
  }

  async function renameProject() {
    const v = await ask({ title: 'Project name', label: 'Name', input: true, value: project.name, confirmText: 'Rename', validate: (x) => (x.trim() ? null : 'Please enter a name.') });
    if (v == null || v.trim() === project.name) return;
    record('projname');
    project.name = v.trim();
    touch();
  }

  function showStorageInfo() {
    toast(info.detail, info.direct ? 'info' : 'warn', 9000);
  }

  const saveLabel = $derived(
    meta.dirty ? 'Unsaved changes' : meta.lastSaved ? `Saved ${meta.lastSaved}` : meta.fileLabel ? `Opened ${meta.fileLabel}` : 'No unsaved changes'
  );

  onMount(() => {
    window.__penguin = { project, meta, ui, settings, hist, directAccess }; // handy for debugging / tests
  });
</script>

<svelte:window bind:innerWidth onpointermove={moveDrag} onpointerup={endDrag} onpointercancel={endDrag} {onkeydown} {onbeforeunload} {ondragover} {ondrop} ondragleave={(e) => !e.relatedTarget && (fileDrag = false)} />

<div class={["app", fileDrag && "fileDrag"]}>
  <header class="top">
    <button class="brand" onclick={() => (ui.start = true)} title="Show start screen" aria-label="Penguin Code start screen">
      <Logo size={26} />
      <span>Penguin Code</span>
    </button>
    <MenuBar />
    <span class="spacer"></span>
    <button class="projname" onclick={renameProject} title="Rename project" data-testid="project-name">{project.name}{meta.dirty ? ' •' : ''}</button>
    <span class="spacer"></span>
    <div class="tools">
      <button class="icon" onclick={() => actionById('edit.undo').run()} disabled={!hist.canUndo} title="Undo ({MOD}+Z)" aria-label="Undo" data-testid="undo-btn">↶</button>
      <button class="icon" onclick={() => actionById('edit.redo').run()} disabled={!hist.canRedo} title="Redo ({MOD}+Y)" aria-label="Redo" data-testid="redo-btn">↷</button>
      <button class="icon" onclick={() => actionById('view.palette').run()} title="Command palette ({MOD}+Shift+P)" aria-label="Command palette" data-testid="palette-btn">⌘</button>
      <button class="icon" onclick={() => actionById('view.theme').run()} title="Toggle theme (Alt+T)" aria-label="Toggle theme" data-testid="theme-btn">{settings.theme === 'dark' ? '☀' : '☾'}</button>
      <button class="icon" onclick={() => (ui.help = true)} title="Keyboard shortcuts" aria-label="Keyboard shortcuts" data-testid="help-btn">?</button>
    </div>
    <a class="suite" href="../../" data-testid="suite-link">← Penguin Suite</a>
  </header>

  {#if ui.notice}
    <div class="notice" role="status" data-testid="notice">
      <span class="ico">▲</span>
      <span><b>{info.label}.</b> {ui.notice}</span>
      <button onclick={() => (ui.notice = '')} aria-label="Dismiss notice">✕</button>
    </div>
  {/if}

  <div class="tabs" role="tablist" aria-label="Project files">
    {#each project.files as f (f.name)}
      <div class={["tab", f.name === project.active && "active"]} role="presentation">
        <button
          class="name"
          role="tab"
          aria-selected={f.name === project.active}
          data-testid="tab"
          onclick={() => setActive(f.name)}
          ondblclick={() => renameFilePrompt(f.name)}
          title="Double-click to rename"
        >
          <span class="dot {languageOf(f.name)}"></span>{f.name}
        </button>
        <button class="x" onclick={() => deleteFilePrompt(f.name)} aria-label="Delete {f.name}" title="Delete {f.name}">×</button>
      </div>
    {/each}
    <button class="add" onclick={newFilePrompt} title="New file (Alt+N)" aria-label="New file" data-testid="add-file">+</button>
  </div>

  <div class={['work', stacked && 'stacked']} bind:this={work} style="--split:{settings.splitPct}%">
    <div class="pane editorpane"><Editor /></div>
    <!-- a focusable separator is the standard ARIA "window splitter" pattern -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class={['splitter', dragging && 'dragging']}
      role="separator"
      tabindex="0"
      aria-orientation={stacked ? 'horizontal' : 'vertical'}
      aria-label="Resize editor and preview"
      aria-valuenow={Math.round(settings.splitPct)}
      onpointerdown={startDrag}
      onkeydown={splitKey}
    ></div>
    <div class="pane previewpane"><Preview bind:this={preview} {dragging} /></div>
  </div>

  <footer class="status">
    <button class={["chip", !info.direct && "warn"]} onclick={showStorageInfo} title={info.detail} data-testid="storage-chip">
      {info.direct ? '●' : '▲'} {info.label}
    </button>
    <span class={["save", meta.dirty && "dirty"]} data-testid="save-status">{saveLabel}{meta.fileLabel && !meta.dirty && meta.lastSaved ? ' · ' + meta.fileLabel : ''}</span>
    <span class="spacer"></span>
    <span data-testid="cursor-pos">Ln {meta.cursor.line}, Col {meta.cursor.col}{meta.cursor.sel ? ` (${meta.cursor.sel} selected)` : ''}</span>
    <span>{lang.toUpperCase()}</span>
    <span>Spaces: 2</span>
    <span>{settings.fontSize}px</span>
  </footer>

  <StartScreen hasDraft={hadDraft} />
  <Palette />
  <Help />
  <Dialog />

  {#if fileDrag}
    <div class="dropveil">Drop to open a project or import files</div>
  {/if}

  <div class="toasts" aria-live="polite">
    {#each ui.toasts as t (t.id)}
      <div class="toast {t.kind}" role={t.kind === 'error' ? 'alert' : 'status'}>
        <span>{t.msg}</span>
        <button onclick={() => dismissToast(t.id)} aria-label="Dismiss">✕</button>
      </div>
    {/each}
  </div>
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    background: var(--bg);
    color: var(--fg);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 10px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    font-size: 13.5px;
    flex: none;
    flex-wrap: wrap;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: 0;
    color: var(--fg);
    font: inherit;
    font-weight: 700;
    font-size: 15px;
    letter-spacing: 0.01em;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 8px;
  }
  .brand:hover {
    background: var(--hover);
  }
  .spacer {
    flex: 1;
  }
  .projname {
    background: transparent;
    border: 1px dashed transparent;
    color: var(--muted);
    font: inherit;
    padding: 3px 10px;
    border-radius: 6px;
    cursor: pointer;
    max-width: 30vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .projname:hover {
    border-color: var(--border-strong);
    color: var(--fg);
  }
  .tools {
    display: flex;
    gap: 2px;
  }
  .icon {
    width: 30px;
    height: 30px;
    border-radius: 7px;
    border: 0;
    background: transparent;
    color: var(--fg);
    font-size: 16px;
    cursor: pointer;
  }
  .icon:hover:not(:disabled) {
    background: var(--hover);
  }
  .icon:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .suite {
    color: var(--accent);
    text-decoration: none;
    font-weight: 600;
    padding: 5px 10px;
    border: 1px solid var(--accent);
    border-radius: 8px;
    white-space: nowrap;
  }
  .suite:hover {
    background: var(--accent-soft);
  }
  .notice {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 6px 14px;
    background: var(--warn-bg);
    color: var(--warn);
    font-size: 12.5px;
    line-height: 1.4;
    border-bottom: 1px solid var(--border);
    flex: none;
  }
  .notice span:nth-child(2) {
    flex: 1;
  }
  .notice button {
    background: transparent;
    border: 0;
    color: inherit;
    cursor: pointer;
    font-size: 14px;
  }
  .tabs {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    padding: 6px 10px 0;
    background: var(--panel-2);
    border-bottom: 1px solid var(--border);
    overflow-x: auto;
    flex: none;
  }
  .tab {
    display: flex;
    align-items: center;
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: 8px 8px 0 0;
    background: transparent;
    white-space: nowrap;
  }
  .tab:hover {
    background: var(--hover);
  }
  .tab.active {
    background: var(--code-bg);
    border-color: var(--border);
    margin-bottom: -1px;
    padding-bottom: 1px;
  }
  .tab .name {
    display: flex;
    align-items: center;
    gap: 7px;
    background: transparent;
    border: 0;
    color: var(--muted);
    font: inherit;
    padding: 7px 4px 7px 12px;
    cursor: pointer;
  }
  .tab.active .name {
    color: var(--fg);
  }
  .tab .x {
    background: transparent;
    border: 0;
    color: var(--muted);
    cursor: pointer;
    font-size: 16px;
    line-height: 1;
    padding: 4px 8px 4px 2px;
    border-radius: 4px;
    opacity: 0;
  }
  .tab:hover .x,
  .tab.active .x,
  .tab .x:focus-visible {
    opacity: 1;
  }
  .tab .x:hover {
    color: var(--err);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--muted);
  }
  .dot.html {
    background: #ff8a4c;
  }
  .dot.css {
    background: #4cb1ff;
  }
  .dot.js {
    background: #ffd54c;
  }
  .dot.json {
    background: #7ddc8c;
  }
  .add {
    background: transparent;
    border: 0;
    color: var(--muted);
    font-size: 16px;
    padding: 5px 10px;
    cursor: pointer;
    border-radius: 6px;
    margin-bottom: 3px;
  }
  .add:hover {
    background: var(--hover);
    color: var(--fg);
  }
  .work {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: var(--split) 6px minmax(0, 1fr);
  }
  .work.stacked {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: var(--split) 6px minmax(0, 1fr);
  }
  .pane {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .previewpane > :global(*) {
    flex: 1;
  }
  .splitter {
    background: var(--border);
    cursor: col-resize;
    transition: background 0.1s;
  }
  .stacked .splitter {
    cursor: row-resize;
  }
  .splitter:hover,
  .splitter.dragging,
  .splitter:focus-visible {
    background: var(--accent);
    outline: none;
  }
  .status {
    display: flex;
    gap: 16px;
    align-items: center;
    padding: 3px 12px;
    background: var(--status-bg);
    color: var(--status-fg);
    font-size: 12px;
    flex: none;
    flex-wrap: wrap;
  }
  .chip {
    background: transparent;
    border: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
    padding: 1px 6px;
    border-radius: 4px;
  }
  .chip:hover {
    background: rgba(255, 255, 255, 0.15);
  }
  .chip.warn {
    color: var(--status-warn);
    font-weight: 600;
  }
  .save.dirty {
    font-weight: 600;
  }
  .dropveil {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(20, 100, 180, 0.55);
    color: #fff;
    font-size: 26px;
    font-weight: 700;
    border: 4px dashed #fff;
    pointer-events: none;
  }
  .toasts {
    position: fixed;
    left: 16px;
    bottom: 40px;
    z-index: 400;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: min(440px, 92vw);
  }
  .toast {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 10px 12px;
    border-radius: 9px;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-left-width: 4px;
    box-shadow: var(--shadow);
    font-size: 13px;
    line-height: 1.4;
  }
  .toast span {
    flex: 1;
  }
  .toast.ok {
    border-left-color: var(--ok);
  }
  .toast.warn {
    border-left-color: var(--warn);
  }
  .toast.error {
    border-left-color: var(--err);
  }
  .toast.info {
    border-left-color: var(--accent);
  }
  .toast button {
    background: transparent;
    border: 0;
    color: var(--muted);
    cursor: pointer;
  }
  @media (max-width: 700px) {
    .status span:nth-last-child(-n + 3) {
      display: none;
    }
    .projname {
      display: none;
    }
    .suite {
      order: 2;
    }
  }
</style>
