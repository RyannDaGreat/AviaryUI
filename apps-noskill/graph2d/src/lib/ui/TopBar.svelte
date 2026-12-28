<script>
  import {
    doc, ui, prefs, handles, undo, redo, newDocument, openDoc, saveDoc, shareLink, loadDemo, setTheme, setSettings, setName, platformNotice,
  } from '../store.svelte.js';
  import { DEMOS } from '../demos.js';
  import Menu from './Menu.svelte';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';

  const notice = platformNotice();
  const fileItems = $derived([
    { label: 'New graph', action: newDocument },
    { label: 'Open…', hint: 'Ctrl+O', action: openDoc },
    { label: 'Save', hint: 'Ctrl+S', action: () => saveDoc() },
    { label: 'Save as…', hint: 'Ctrl+Shift+S', action: () => saveDoc({ as: true }) },
    { divider: true },
    { label: 'Export PNG image…', hint: 'Ctrl+E', action: () => { ui.exportKind = 'png'; ui.dialog = 'export'; } },
    { label: 'Export SVG vector…', hint: 'Ctrl+Shift+E', action: () => { ui.exportKind = 'svg'; ui.dialog = 'export'; } },
    { divider: true },
    { label: 'Share link…', action: shareLink },
    ...(notice ? [{ divider: true }, { note: notice.length > 150 ? notice.slice(0, notice.indexOf('.', 60) + 1) + ' (see Help)' : notice }] : []),
  ]);
  const demoItems = $derived([
    { heading: 'Built-in demos' },
    ...DEMOS.map((d) => ({ label: d.title, action: () => loadDemo(d.id) })),
    { divider: true },
    { label: 'Start screen…', action: () => { ui.dialog = 'start'; } },
  ]);
  const s = $derived(doc.settings);
  const viewItems = $derived([
    { label: 'Reset view', hint: '0', action: () => handles.canvasApi?.reset() },
    { label: 'Zoom to fit points', action: () => handles.canvasApi?.fit() },
    { label: 'Graph settings…', action: () => { ui.dialog = 'view'; } },
    { label: 'Help & shortcuts…', hint: '?', action: () => { ui.dialog = 'help'; } },
    { divider: true },
    { label: 'Grid', check: s.showGrid, action: () => setSettings({ showGrid: !s.showGrid }) },
    { label: 'Axes', check: s.showAxes, action: () => setSettings({ showAxes: !s.showAxes }) },
    { label: 'Axis numbers', check: s.showNumbers, action: () => setSettings({ showNumbers: !s.showNumbers }) },
    { label: 'x-axis in multiples of π', check: s.piX, action: () => setSettings({ piX: !s.piX }) },
    { divider: true },
    { heading: 'Theme' },
    { label: 'Match system', check: prefs.theme === 'auto', action: () => setTheme('auto') },
    { label: 'Light', check: prefs.theme === 'light', action: () => setTheme('light') },
    { label: 'Dark', check: prefs.theme === 'dark', action: () => setTheme('dark') },
  ]);

  let { resolved = 'light' } = $props();
</script>

<header class="top">
  <button class="icon-btn menu-toggle" aria-label="Show or hide the expression list" aria-pressed={ui.sidebar} onclick={() => { ui.sidebar = !ui.sidebar; }}><Icon name="sidebar" /></button>
  <div class="brand">
    <Logo size={30} />
    <span class="word">Penguin <b>Graph</b></span>
  </div>
  <input class="docname" aria-label="Graph name" spellcheck="false" value={doc.name} onchange={(e) => setName(e.target.value.trim() || 'Untitled graph')} />
  {#if ui.dirty}<span class="dirty" title="Changes are saved in this browser automatically. Use File → Save to keep a file.">edited</span>{/if}
  <nav class="menus" aria-label="Main menu">
    <Menu id="file" label="File" items={fileItems} btnClass="tbtn" />
    <Menu id="demos" label="Demos" items={demoItems} btnClass="tbtn" />
    <Menu id="view" label="View" items={viewItems} btnClass="tbtn" />
  </nav>
  <div class="hist">
    <button class="tbtn sq" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!ui.canUndo} onclick={undo}><Icon name="undo" /></button>
    <button class="tbtn sq" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!ui.canRedo} onclick={redo}><Icon name="redo" /></button>
  </div>
  <span class="sp"></span>
  <button class="tbtn sq hide-sm" title="Save (Ctrl+S)" aria-label="Save" onclick={() => saveDoc()}><Icon name="save" /></button>
  <button class="tbtn sq hide-xs" title="Help and shortcuts (?)" aria-label="Help and keyboard shortcuts" onclick={() => { ui.dialog = 'help'; }}><Icon name="help" /></button>
  <button class="tbtn sq hide-xs" title="Switch light / dark theme" aria-label="Toggle theme" onclick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}><Icon name={resolved === 'dark' ? 'sun' : 'moon'} /></button>
  <a class="suite" href="../../" title="Back to the Penguin Suite hub">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>
    Penguin Suite
  </a>
</header>

<style>
  .top {
    display: flex; align-items: center; gap: 4px; height: 52px; padding: 0 10px; color: #eaf3fb; flex: none;
    background: linear-gradient(180deg, var(--navy-2), var(--navy)); border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .brand { display: flex; align-items: center; gap: 9px; margin-right: 6px; }
  .word { font-size: 17px; letter-spacing: 0.01em; white-space: nowrap; }
  .word b { color: #7cc4ff; font-weight: 700; }
  .docname {
    width: 160px; min-width: 60px; background: transparent; border: 1px solid transparent; border-radius: 7px; color: #eaf3fb; padding: 5px 8px; font-size: 13.5px; text-overflow: ellipsis;
  }
  .docname:hover { border-color: rgba(255, 255, 255, 0.22); }
  .docname:focus { background: rgba(255, 255, 255, 0.1); border-color: #7cc4ff; outline: none; }
  .dirty { font-size: 11px; color: #ffb86b; padding: 1px 7px; border: 1px solid rgba(255, 184, 107, 0.4); border-radius: 999px; margin-right: 6px; }
  .menus, .hist { display: flex; align-items: center; gap: 2px; }
  .hist { margin-left: 6px; padding-left: 8px; border-left: 1px solid rgba(255, 255, 255, 0.14); }
  .sp { flex: 1; }
  :global(.tbtn) {
    display: inline-flex; align-items: center; gap: 4px; padding: 6px 10px; border-radius: 8px; border: 0; background: transparent; color: #eaf3fb; font-size: 13.5px;
  }
  :global(.tbtn:hover:not(:disabled)) { background: rgba(255, 255, 255, 0.12); }
  :global(.tbtn[aria-expanded='true']) { background: rgba(255, 255, 255, 0.18); }
  :global(.tbtn:disabled) { opacity: 0.35; cursor: default; }
  :global(.tbtn.sq) { padding: 6px; width: 34px; height: 34px; justify-content: center; }
  .suite {
    display: inline-flex; align-items: center; gap: 7px; margin-left: 6px; padding: 7px 13px; border-radius: 999px; text-decoration: none; font-size: 13px; font-weight: 600;
    color: #2b1500; background: var(--accent-2); box-shadow: 0 1px 0 rgba(255, 255, 255, 0.35) inset; white-space: nowrap;
  }
  .suite:hover { filter: brightness(1.07); }
  .menu-toggle { display: none; color: #eaf3fb; }
  @media (max-width: 900px) {
    .word { display: none; }
    .docname { width: 110px; }
    .menu-toggle { display: inline-grid; }
    .dirty { display: none; }
  }
  @media (max-width: 640px) {
    .docname, .hist, :global(.tbtn.hide-sm) { display: none; }
    .suite { padding: 7px 10px; }
    .top { gap: 2px; padding: 0 6px; }
    :global(.top .tbtn) { padding: 6px 7px; }
  }
  @media (max-width: 420px) {
    .brand { display: none; }
    :global(.top .tbtn) { font-size: 13px; padding: 6px 5px; }
    .suite { font-size: 12px; padding: 6px 9px; }
  }
  @media (max-width: 520px) {
    :global(.tbtn.hide-xs) { display: none; }
    .brand { margin-right: 0; }
    .suite svg { display: none; }
    .suite { padding: 7px 10px; font-size: 12.5px; }
  }
</style>
