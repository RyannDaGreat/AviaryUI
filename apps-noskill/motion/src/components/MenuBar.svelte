<script>
  import {
    S, env, undo, redo, splitAtPlayhead, deleteSelected, rippleDeleteSelected, duplicateSelected, copySelected, pasteClips, addTrack,
    addMarker, addTitleClip, addSolidClip, addAdjustClip, select, toast, detachAudio,
  } from '../lib/store.svelte.js';
  import { saveProject, openProject, importDialog } from '../lib/fileio.js';
  import { DEMOS } from '../lib/demos.js';
  import { openDemo, startNew } from '../lib/actions.js';
  import { player } from '../lib/engine.js';
  import Icon from './Icon.svelte';

  const menus = $derived([
    ['file', 'File', [
      { label: 'New project', action: () => { if (!S.dirty || confirm('Discard unsaved changes?')) startNew(); } },
      { label: 'Open project…', key: 'Ctrl+O', action: openProject },
      { sep: true },
      { label: 'Save project', key: 'Ctrl+S', action: () => saveProject(false) },
      { label: 'Save project as…', key: 'Ctrl+Shift+S', action: () => saveProject(true) },
      { sep: true },
      { label: 'Import media…', key: 'Ctrl+I', action: importDialog },
      { label: 'Record webcam / mic…', action: () => (S.dialog = 'webcam') },
      { sep: true },
      { label: 'Export video…', key: 'Ctrl+E', action: () => (S.dialog = 'export') },
      { sep: true },
      { label: 'Project settings…', action: () => { S.selection = []; S.rightTab = 'clip'; } },
      { label: 'Start screen', action: () => (S.startScreen = true) },
    ]],
    ['edit', 'Edit', [
      { label: 'Undo', key: 'Ctrl+Z', action: undo, disabled: !S.canUndo },
      { label: 'Redo', key: 'Ctrl+Shift+Z', action: redo, disabled: !S.canRedo },
      { sep: true },
      { label: 'Copy', key: 'Ctrl+C', action: copySelected },
      { label: 'Paste', key: 'Ctrl+V', action: pasteClips },
      { label: 'Duplicate', key: 'Ctrl+D', action: duplicateSelected },
      { label: 'Select all', key: 'Ctrl+A', action: () => select(S.project.clips.map((c) => c.id)) },
      { sep: true },
      { label: 'Split at playhead', key: 'S', action: splitAtPlayhead },
      { label: 'Delete', key: 'Del', action: deleteSelected },
      { label: 'Ripple delete', key: 'Shift+Del', action: rippleDeleteSelected },
      { label: 'Detach audio', action: detachAudio },
    ]],
    ['add', 'Add', [
      { label: 'Title', action: () => addTitleClip('basic') },
      { label: 'Lower third', action: () => addTitleClip('lowerThird') },
      { label: 'Solid colour', action: () => addSolidClip() },
      { label: 'Adjustment layer', action: () => addAdjustClip() },
      { sep: true },
      { label: 'Video track', action: () => addTrack('video') },
      { label: 'Audio track', action: () => addTrack('audio') },
      { label: 'Marker at playhead', key: 'M', action: () => addMarker() },
    ]],
    ['view', 'View', [
      { label: 'Zoom timeline in', key: '+', action: () => (S.zoom = Math.min(900, S.zoom * 1.3)) },
      { label: 'Zoom timeline out', key: '−', action: () => (S.zoom = Math.max(6, S.zoom / 1.3)) },
      { label: 'Fit timeline', key: 'Shift+Z', action: () => document.dispatchEvent(new CustomEvent('pm-fit')) },
      { sep: true },
      { label: (S.snap ? '✓ ' : '') + 'Snapping', key: 'N', action: () => (S.snap = !S.snap) },
      { label: (S.showSafe ? '✓ ' : '') + 'Safe-area guides', action: () => (S.showSafe = !S.showSafe) },
      { label: (S.showEnv ? '✓ ' : '') + 'Volume envelopes', action: () => (S.showEnv = !S.showEnv) },
      { label: (S.loop ? '✓ ' : '') + 'Loop playback', key: 'Ctrl+L', action: () => (S.loop = !S.loop) },
    ]],
    ['demos', 'Demos', [
      ...DEMOS.map((d) => ({ label: d.name, sub: d.tag, action: () => openDemo(d.id) })),
    ]],
    ['help', 'Help', [
      { label: 'Keyboard shortcuts', key: '?', action: () => (S.dialog = 'shortcuts') },
      { label: 'About & browser capabilities', action: () => (S.dialog = 'about') },
    ]],
  ]);

  function toggle(id) { S.menu = S.menu === id ? null : id; }
  function hover(id) { if (S.menu && S.menu !== id) S.menu = id; }
  function run(it) { S.menu = null; if (!it.disabled) it.action(); }
</script>

<svelte:window onpointerdown={(e) => { if (S.menu && !e.target.closest('.mbar')) S.menu = null; if (S.ctxMenu && !e.target.closest('.ctx')) S.ctxMenu = null; }} />

<header class="top">
  <div class="brand">
    <svg viewBox="0 0 64 64" width="24" height="24" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0e1726"/><ellipse cx="32" cy="36" rx="16" ry="21" fill="#1b2b4a"/><ellipse cx="32" cy="40" rx="10" ry="15" fill="#f4f7ff"/><circle cx="26" cy="24" r="3" fill="#fff"/><circle cx="38" cy="24" r="3" fill="#fff"/><circle cx="26.6" cy="24.4" r="1.4" fill="#0e1726"/><circle cx="37.4" cy="24.4" r="1.4" fill="#0e1726"/><path d="M28 29h8l-4 5z" fill="#ff9a2e"/><path d="M14 22l3 20-6-6z M50 22l-3 20 6-6z" fill="#3a8dff"/></svg>
    <span class="bn">Penguin <b>Motion</b></span>
  </div>
  <nav class="mbar" aria-label="Main menu">
    {#each menus as [id, label, items]}
      <div class="mw">
        <button class={['mbtn', { open: S.menu === id }]} aria-haspopup="true" aria-expanded={S.menu === id} onclick={() => toggle(id)} onpointerenter={() => hover(id)}>{label}</button>
        {#if S.menu === id}
          <div class="dd" role="menu">
            {#each items as it}
              {#if it.sep}<div class="sep"></div>
              {:else}
                <button class="mi" role="menuitem" disabled={it.disabled} onclick={() => run(it)}>
                  <span class="ml">{it.label}{#if it.sub}<em>{it.sub}</em>{/if}</span>{#if it.key}<kbd>{it.key}</kbd>{/if}
                </button>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </nav>
  <div class="pname">
    <span class="nm">{S.project.name}</span>{#if S.dirty}<span class="dot" title="Unsaved changes">●</span>{/if}
    {#if S.fileName}<span class="dim fn">{S.fileName}</span>{/if}
  </div>
  <div class="right">
    {#if !env.secure}
      <button class="chip warn" title="Opened over plain http — click for what this limits" onclick={() => (S.dialog = 'about')}>⚠ http: limited mode</button>
    {/if}
    <button class="icon ghost" disabled={!S.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" onclick={undo}><Icon name="undo" /></button>
    <button class="icon ghost" disabled={!S.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onclick={redo}><Icon name="redo" /></button>
    <button onclick={() => saveProject(false)} title="Save project (Ctrl+S)"><Icon name="save" size={14} /> Save</button>
    <button class="accent2" onclick={() => (S.dialog = 'export')} title="Export video (Ctrl+E)"><Icon name="export" size={14} /> Export</button>
    <a class="suite" href="../../" title="Back to the Penguin Suite hub">Penguin Suite</a>
  </div>
</header>

<style>
  .top { display: flex; align-items: center; gap: 14px; height: 42px; padding: 0 10px; background: linear-gradient(#141e31, #0f1727); border-bottom: 1px solid var(--line2); position: relative; z-index: 50; }
  .brand { display: flex; align-items: center; gap: 8px; }
  .bn { font-size: 14px; letter-spacing: 0.02em; }
  .bn b { color: var(--accent); }
  .mbar { display: flex; gap: 2px; }
  .mw { position: relative; }
  .mbtn { background: transparent; border-color: transparent; padding: 5px 10px; color: var(--text); }
  .mbtn:hover, .mbtn.open { background: var(--bg3); border-color: transparent; }
  .dd { position: absolute; top: 100%; left: 0; min-width: 230px; background: var(--bg2); border: 1px solid var(--line2); border-radius: 8px; padding: 4px; box-shadow: 0 14px 40px #000b; z-index: 60; display: flex; flex-direction: column; }
  .mi { background: transparent; border: none; justify-content: space-between; padding: 6px 10px; border-radius: 5px; text-align: left; width: 100%; gap: 20px; }
  .mi:hover:not(:disabled) { background: var(--accent-d); }
  .ml { display: flex; flex-direction: column; }
  .ml em { font-style: normal; font-size: 10.5px; color: var(--dim); }
  .sep { height: 1px; background: var(--line); margin: 4px 2px; }
  .pname { flex: 1; text-align: center; display: flex; gap: 8px; justify-content: center; align-items: baseline; min-width: 0; }
  .pname .nm { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dot { color: var(--accent2); font-size: 10px; }
  .fn { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }
  .right { display: flex; align-items: center; gap: 6px; }
  .chip { padding: 2px 8px; border-radius: 10px; font-size: 11px; }
  .chip.warn { background: #3a2f10; border-color: #8a6a1c; color: var(--warn); }
  .suite { margin-left: 6px; padding: 5px 11px; border-radius: 6px; color: #dff6ff; text-decoration: none; font-weight: 600; border: 1px solid #2f6f90; background: #12394f; white-space: nowrap; }
  .suite:hover { background: #1a5273; }
</style>
