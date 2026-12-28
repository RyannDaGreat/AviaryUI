<script>
  import { app, undo, redo, saveFile, openFile, newDocument, openDemo, DEMOS, toggleAllAnimation, fitBounds, copyShareLink, setEqual } from '../lib/store.svelte.js';
  import { openDialog, resetView, toggleTrace, toggleView, toggleClip, toggleTheme, toggleSidebar, viewPreset } from '../lib/commands.js';
  import Menu from './Menu.svelte';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';

  const fileItems = $derived([
    { label: 'New graph', action: newDocument },
    { label: 'Open file…', kbd: 'Ctrl+O', action: openFile },
    { label: 'Save', kbd: 'Ctrl+S', action: () => saveFile(false) },
    { label: 'Save as…', kbd: 'Ctrl+Shift+S', action: () => saveFile(true) },
    { sep: true },
    { label: 'Export PNG image…', kbd: 'P', action: () => openDialog('png') },
    { label: 'Export STL mesh…', kbd: 'M', action: () => openDialog('stl') },
    { label: 'Copy share link', action: copyShareLink },
    { sep: true },
    { label: 'Welcome screen', action: () => openDialog('start') },
  ]);
  const editItems = $derived([
    { label: 'Undo', kbd: 'Ctrl+Z', action: undo, disabled: !app.ui.canUndo },
    { label: 'Redo', kbd: 'Ctrl+Shift+Z', action: redo, disabled: !app.ui.canRedo },
    { sep: true },
    { label: 'Play / pause sliders', kbd: 'Space', action: toggleAllAnimation },
    { label: 'Fit bounds to graphs', kbd: 'F', action: fitBounds },
  ]);
  const viewItems = $derived([
    { label: 'Grid', kbd: 'G', checked: app.doc.view.grid, action: () => toggleView('grid') },
    { label: 'Axes', kbd: 'A', checked: app.doc.view.axes, action: () => toggleView('axes') },
    { label: 'Bounding box', kbd: 'B', checked: app.doc.view.box, action: () => toggleView('box') },
    { label: 'Axis labels', kbd: 'L', checked: app.doc.view.labels, action: () => toggleView('labels') },
    { label: 'Wall grids', checked: app.doc.view.walls, action: () => toggleView('walls') },
    { label: 'Equal axis scale', checked: app.doc.equal, action: () => setEqual(!app.doc.equal) },
    { label: 'Clipping box', kbd: 'C', checked: app.doc.clip.on, action: toggleClip },
    { label: 'Auto-rotate', kbd: 'O', checked: app.doc.view.autoRotate, action: () => toggleView('autoRotate') },
    { label: 'Trace mode', kbd: 'T', checked: app.ui.trace, action: toggleTrace },
    { sep: true },
    { head: 'Camera' },
    { label: 'Reset view', kbd: 'R', action: resetView },
    { label: 'Isometric', kbd: '1', action: () => viewPreset('iso') },
    { label: 'Top', kbd: '2', action: () => viewPreset('top') },
    { label: 'Front', kbd: '3', action: () => viewPreset('front') },
    { label: 'Side', kbd: '4', action: () => viewPreset('right') },
    { sep: true },
    { label: 'Side panel', kbd: '[', checked: app.ui.sidebarOpen, action: toggleSidebar },
    { label: app.doc.theme === 'dark' ? 'Light theme' : 'Dark theme', action: toggleTheme },
  ]);
  const demoItems = $derived(DEMOS.map((d) => ({ label: d.name, sub: d.tags.join(' · '), action: () => openDemo(d.id) })));
  const helpItems = $derived([
    { label: 'Keyboard shortcuts', kbd: '?', action: () => openDialog('keys') },
    { label: 'Expression syntax guide', action: () => openDialog('syntax') },
    { label: 'Welcome screen', action: () => openDialog('start') },
    { sep: true },
    { label: 'About Penguin Graph 3D', action: () => openDialog('about') },
  ]);

  function rename(e) { app.doc.name = e.currentTarget.value.slice(0, 80); app.ui.dirty = true; }
</script>

<header class="topbar">
  <button class="btn icon ghost" aria-label="Toggle side panel" title="Side panel  ([)" onclick={toggleSidebar}><Icon name="sidebar" /></button>
  <div class="brand">
    <Logo size={30} />
    <b>Penguin <span>Graph 3D</span></b>
  </div>
  <nav class="menubar" aria-label="Main menu">
    <Menu id="file" label="File" items={fileItems} />
    <Menu id="edit" label="Edit" items={editItems} />
    <Menu id="view" label="View" items={viewItems} />
    <Menu id="demos" label="Demos" items={demoItems} />
    <Menu id="help" label="Help" items={helpItems} />
  </nav>
  <input class="docname" aria-label="Document name" value={app.doc.name} oninput={rename} spellcheck="false" />
  {#if app.ui.dirty}<span class="chip" title="Changes are autosaved in this browser; use File → Save to keep a file">● edited</span>{/if}
  <span class="spacer"></span>
  <button class="btn icon ghost" aria-label="Undo" title="Undo  (Ctrl+Z)" disabled={!app.ui.canUndo} onclick={undo}><Icon name="undo" /></button>
  <button class="btn icon ghost" aria-label="Redo" title="Redo  (Ctrl+Shift+Z)" disabled={!app.ui.canRedo} onclick={redo}><Icon name="redo" /></button>
  <button class="btn icon ghost" aria-label="Toggle light or dark theme" title="Theme" onclick={toggleTheme}><Icon name={app.doc.theme === 'dark' ? 'sun' : 'moon'} /></button>
  <a class="suite-link" href="../../" title="Back to the hub with all Penguin apps">← <span>Penguin Suite</span></a>
</header>
