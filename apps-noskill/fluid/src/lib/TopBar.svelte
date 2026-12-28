<script>
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import {
    app, SCENES, loadScene, newCanvas, openScene, saveScene, pickImage, snapshotPNG, toggleRecord, saveLastRecording,
    exportPresetFile, importPresetFile, undo, redo, clearAll, clearEmitters, toggleFullscreen, togglePause,
  } from './app.svelte.js';

  const toggle = (m) => { app.ui.menu = app.ui.menu === m ? '' : m; };
  const hoverOpen = (m) => { if (app.ui.menu && app.ui.menu !== m) app.ui.menu = m; };
  const run = (fn) => () => { app.ui.menu = ''; fn(); };
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl+';
</script>

{#snippet item(label, keys, fn, disabled = false, id = '')}
  <button class="mi" role="menuitem" {disabled} onclick={run(fn)} data-testid={id}>
    <span>{label}</span><span class="keys">{keys}</span>
  </button>
{/snippet}

<header class="topbar glass" data-menu-root>
  <button class="brand" onclick={() => (app.ui.start = true)} title="Show the demo gallery (M)">
    <Logo size={30} />
    <span class="name">Penguin <b>Fluid</b></span>
  </button>

  <div class="menus" role="menubar" aria-label="Main menu">
    <div class="menu">
      <button class="mbtn" role="menuitem" aria-haspopup="true" aria-expanded={app.ui.menu === 'demos'} data-testid="menu-demos" onclick={() => toggle('demos')} onpointerenter={() => hoverOpen('demos')}>
        <Icon name="demos" size={16} /> Demos
      </button>
      {#if app.ui.menu === 'demos'}
        <div class="drop glass" role="menu">
          {#each SCENES as s}
            <button class="mi demo" role="menuitem" data-testid={`demo-${s.id}`} onclick={run(() => { loadScene(s.id); app.ui.start = false; })}>
              <span class="dot" style="background:{s.card}"></span>
              <span class="dn"><b>{s.name}</b><small>{s.blurb}</small></span>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="menu">
      <button class="mbtn" role="menuitem" aria-haspopup="true" aria-expanded={app.ui.menu === 'file'} data-testid="menu-file" onclick={() => toggle('file')} onpointerenter={() => hoverOpen('file')}>
        <Icon name="file" size={16} /> File
      </button>
      {#if app.ui.menu === 'file'}
        <div class="drop glass" role="menu">
          {@render item('New blank canvas', '', newCanvas, false, 'file-new')}
          {@render item('Open scene…', mod + 'O', openScene, false, 'file-open')}
          {@render item('Save scene…', mod + 'S', saveScene, false, 'file-save')}
          <hr />
          {@render item('Import image as dye…', '', pickImage, false, 'file-import')}
          {@render item('Save snapshot (PNG)', 'P', snapshotPNG, false, 'file-png')}
          {@render item(app.recording ? 'Stop recording' : 'Record video (WebM)', 'Shift+R', toggleRecord, false, 'file-record')}
          {@render item('Save last recording…', '', saveLastRecording, !app.lastRecording, 'file-lastrec')}
          <hr />
          {@render item('Export preset file…', '', exportPresetFile, false, 'file-preset-export')}
          {@render item('Import preset file…', '', importPresetFile, false, 'file-preset-import')}
          <div class="note">{app.picker ? 'Native file dialogs available.' : 'Saving uses downloads here (native save dialogs need https).'}</div>
        </div>
      {/if}
    </div>

    <div class="menu">
      <button class="mbtn" role="menuitem" aria-haspopup="true" aria-expanded={app.ui.menu === 'edit'} data-testid="menu-edit" onclick={() => toggle('edit')} onpointerenter={() => hoverOpen('edit')}>
        <Icon name="undo" size={16} /> Edit
      </button>
      {#if app.ui.menu === 'edit'}
        <div class="drop glass" role="menu">
          {@render item(app.canUndo ? `Undo ${app.undoLabel}` : 'Undo', mod + 'Z', undo, !app.canUndo, 'edit-undo')}
          {@render item(app.canRedo ? `Redo ${app.redoLabel}` : 'Redo', mod + 'Shift+Z', redo, !app.canRedo, 'edit-redo')}
          <hr />
          {@render item('Clear fluid', 'C', () => clearAll(false), false, 'edit-clear')}
          {@render item('Clear fluid and walls', 'Shift+C', () => clearAll(true), false, 'edit-clear-all')}
          {@render item(`Remove emitters (${app.emitterCount})`, '', clearEmitters, app.emitterCount === 0, 'edit-emitters')}
        </div>
      {/if}
    </div>

    <div class="menu">
      <button class="mbtn" role="menuitem" aria-haspopup="true" aria-expanded={app.ui.menu === 'view'} data-testid="menu-view" onclick={() => toggle('view')} onpointerenter={() => hoverOpen('view')}>
        <Icon name="eye" size={16} /> View
      </button>
      {#if app.ui.menu === 'view'}
        <div class="drop glass" role="menu">
          {@render item('Hide interface', 'H', () => (app.ui.hidden = true), false, 'view-hide')}
          {@render item('Toggle side panel', 'Tab', () => (app.ui.panel = !app.ui.panel), false, 'view-panel')}
          {@render item('Fullscreen', 'Shift+F', toggleFullscreen, false, 'view-full')}
          {@render item(app.ui.showStats ? 'Hide statistics' : 'Show statistics', '', () => (app.ui.showStats = !app.ui.showStats), false, 'view-stats')}
          <hr />
          {@render item('Demo gallery', 'M', () => (app.ui.start = true), false, 'view-gallery')}
          {@render item('Keyboard shortcuts', '?', () => (app.ui.help = true), false, 'view-help')}
        </div>
      {/if}
    </div>
  </div>

  <div class="spacer"></div>

  <div class="actions">
    <button class="iconbtn" onclick={undo} disabled={!app.canUndo} title={`Undo${app.undoLabel ? ': ' + app.undoLabel : ''} (${mod}Z)`} aria-label="Undo" data-testid="btn-undo"><Icon name="undo" /></button>
    <button class="iconbtn" onclick={redo} disabled={!app.canRedo} title={`Redo${app.redoLabel ? ': ' + app.redoLabel : ''} (${mod}Shift+Z)`} aria-label="Redo" data-testid="btn-redo"><Icon name="redo" /></button>
    <a class="suite" href="../../" data-testid="suite-link" title="Back to the hub with all Penguin apps"><Icon name="suite" size={16} /> Penguin Suite</a>
    <button class="iconbtn" onclick={() => (app.ui.help = true)} title="Keyboard shortcuts (?)" aria-label="Help" data-testid="btn-help"><Icon name="help" /></button>
    <button class="iconbtn" onclick={toggleFullscreen} title="Fullscreen (Shift+F)" aria-label="Fullscreen"><Icon name="full" /></button>
    <button class={['iconbtn', { on: app.ui.panel }]} onclick={() => (app.ui.panel = !app.ui.panel)} title="Settings panel (Tab)" aria-label="Toggle settings panel" data-testid="btn-panel"><Icon name="panel" /></button>
  </div>
</header>

<style>
  .topbar { position: absolute; top: 10px; left: 10px; right: 10px; height: 52px; display: flex; align-items: center; gap: 6px; padding: 0 8px 0 6px; z-index: 30; }
  .brand { display: flex; align-items: center; gap: 9px; background: none; border: none; padding: 4px 10px 4px 6px; border-radius: 10px; }
  .brand:hover { background: rgba(255, 255, 255, 0.07); }
  .name { font-size: 16px; letter-spacing: 0.2px; font-weight: 500; white-space: nowrap; }
  .name b { background: linear-gradient(90deg, #7fe3ff, #b59bff 60%, #ffb13b); -webkit-background-clip: text; background-clip: text; color: transparent; font-weight: 800; }
  .menus { display: flex; gap: 2px; margin-left: 4px; }
  .menu { position: relative; }
  .mbtn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 11px; border-radius: 9px; background: none; border: none; font-size: 13.5px; color: var(--text); }
  .mbtn:hover, .mbtn[aria-expanded='true'] { background: rgba(255, 255, 255, 0.1); }
  .drop { position: absolute; top: 44px; left: 0; min-width: 260px; padding: 6px; z-index: 50; background: rgba(12, 19, 36, 0.94); max-height: calc(100vh - 90px); overflow: auto; }
  .mi { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 18px; padding: 8px 10px; background: none; border: none; border-radius: 8px; text-align: left; font-size: 13px; }
  .mi:hover:not(:disabled), .mi:focus-visible { background: rgba(127, 227, 255, 0.16); }
  .mi:disabled { opacity: 0.4; cursor: default; }
  .keys { color: var(--dim); font-size: 11.5px; font-family: ui-monospace, Menlo, monospace; }
  hr { border: none; border-top: 1px solid var(--line); margin: 5px 4px; }
  .note { color: var(--dim); font-size: 11px; padding: 6px 10px 4px; max-width: 280px; }
  .demo { justify-content: flex-start; gap: 12px; align-items: center; min-width: 360px; }
  .demo .dot { width: 44px; height: 30px; border-radius: 8px; flex: none; border: 1px solid var(--line); }
  .dn { display: flex; flex-direction: column; gap: 2px; }
  .dn small { color: var(--dim); font-size: 11px; line-height: 1.25; max-width: 290px; }
  .spacer { flex: 1; }
  .actions { display: flex; align-items: center; gap: 2px; }
  .suite { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; margin: 0 6px; border-radius: 10px; text-decoration: none; font-size: 13px; font-weight: 600; background: rgba(255, 177, 59, 0.14); border: 1px solid rgba(255, 177, 59, 0.45); color: #ffd9a0; white-space: nowrap; }
  .suite:hover { background: rgba(255, 177, 59, 0.26); }
  @media (max-width: 860px) {
    .name { display: none; }
    .mbtn { padding: 8px 8px; }
    .mbtn :global(svg) { display: none; }
  }
  @media (max-width: 640px) {
    .topbar { left: 6px; right: 6px; padding: 0 4px; }
    .menu:nth-child(4) { display: none; }
    .suite { font-size: 0; padding: 9px; gap: 0; margin: 0 2px; }
    .iconbtn { width: 34px; }
    .actions .iconbtn[aria-label='Fullscreen'], .actions .iconbtn[aria-label='Help'] { display: none; }
    .demo { min-width: 0; }
  }
</style>
