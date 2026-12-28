<script>
  import { onMount } from 'svelte';
  import {
    app, openDemo, setDocument, loadAutosave, docFromHash, toast, openDropped, startAnimation, demoToDoc, DEMOS, resetHistory,
  } from './lib/store.svelte.js';
  import { handleKey } from './lib/commands.js';
  import { fmtNum } from './lib/expr.js';
  import TopBar from './components/TopBar.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Viewport from './components/Viewport.svelte';
  import Dialogs from './components/Dialogs.svelte';
  import Toasts from './components/Toasts.svelte';

  // ----- choose the starting document (synchronously, before children mount) -----
  function initialLoad() {
    const hash = location.hash || '';
    const dm = /demo=([\w-]+)/.exec(hash);
    try {
      if (dm && DEMOS.some((d) => d.id === dm[1])) { openDemo(dm[1]); app.ui.dialog = ''; return; }
      if (/doc=/.test(hash)) {
        const d = docFromHash(hash);
        if (d) { setDocument(d); app.ui.playing = d.rows.some((r) => r.slider && r.slider.playing); return; }
      }
    } catch (e) {
      console.warn(e);
      queueMicrotask(() => toast('The link in the address bar could not be read: ' + e.message, 'error', 8000));
    }
    const saved = loadAutosave();
    const sp = /nostart/.test(hash);
    if (saved && saved.rows.some((r) => r.text.trim()) ) {
      setDocument(saved);
      app.ui.playing = saved.rows.some((r) => r.slider && r.slider.playing);
      app.ui.dialog = sp ? '' : 'start';
      return;
    }
    // first visit: show the wave demo behind the welcome screen
    openDemo('waves');
    app.ui.dialog = sp ? '' : 'start';
  }
  initialLoad();
  if (typeof window !== 'undefined' && window.innerWidth <= 820) app.ui.sidebarOpen = false;

  let dropping = $state(false);
  let dragSplit = $state(false);

  onMount(() => {
    startAnimation();
    resetHistory();
    const onErr = (ev) => {
      console.error(ev.error || ev.message);
    };
    window.addEventListener('error', onErr);
    return () => window.removeEventListener('error', onErr);
  });

  $effect(() => {
    document.documentElement.dataset.theme = app.doc.theme;
    document.title = (app.doc.name ? app.doc.name + ' — ' : '') + 'Penguin Graph 3D';
  });

  function closeMenus(e) {
    if (app.ui.menu && !(e.target.closest && e.target.closest('[data-menu]'))) app.ui.menu = '';
  }
  function onDragOver(e) { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dropping = true; } }
  function onDragLeave(e) { if (e.relatedTarget === null) dropping = false; }
  function onDrop(e) {
    dropping = false;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    openDropped(f);
  }

  function splitDown(e) {
    dragSplit = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function splitMove(e) {
    if (!dragSplit) return;
    app.ui.sidebarW = Math.max(300, Math.min(760, e.clientX));
  }
  function splitUp() { dragSplit = false; }
  function splitKey(e) {
    if (e.key === 'ArrowLeft') { app.ui.sidebarW = Math.max(300, app.ui.sidebarW - 24); e.preventDefault(); }
    if (e.key === 'ArrowRight') { app.ui.sidebarW = Math.min(760, app.ui.sidebarW + 24); e.preventDefault(); }
  }

  const hv = $derived(app.ui.hover);
  const nErr = $derived(Object.values(app.info).filter((i) => i.kind === 'error').length);
</script>

<svelte:window onkeydown={handleKey} onclick={closeMenus} ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop} />

<div class="app">
  <TopBar />
  <div class="main {app.ui.sidebarOpen ? '' : 'nosidebar'}" style="--sw: {app.ui.sidebarW}px">
    <Sidebar />
    <div class="splitter {dragSplit ? 'drag' : ''}" role="slider" aria-orientation="vertical" aria-label="Resize side panel" aria-valuenow={app.ui.sidebarW} aria-valuemin="300" aria-valuemax="760" tabindex="0"
      onpointerdown={splitDown} onpointermove={splitMove} onpointerup={splitUp} onkeydown={splitKey}></div>
    <Viewport />
  </div>
  <footer class="statusbar">
    <span class="grow" data-testid="status-text">
      {#if app.ui.trace && hv}
        Trace: x = {fmtNum(hv.point[0], 5)}, y = {fmtNum(hv.point[1], 5)}, z = {fmtNum(hv.point[2], 5)}
      {:else if app.ui.trace}
        Trace mode — hover a surface or curve
      {:else}
        Drag to orbit · right-drag to pan · scroll to zoom · <kbd>T</kbd> trace · <kbd>?</kbd> shortcuts
      {/if}
    </span>
    {#if nErr}<span class="chip warn">{nErr} row{nErr === 1 ? '' : 's'} with errors</span>{/if}
    <span data-testid="tri-count">{app.ui.tris.toLocaleString()} triangles</span>
    {#if app.ui.storageWarn}<span class="chip warn" title={app.ui.storageWarn}>autosave off</span>{/if}
    {#if !app.ui.secure}
      <span class="chip warn" title={app.ui.fileNote}>http · files via download</span>
    {:else}
      <span class="chip ok" title={app.ui.fileNote}>{app.ui.fsa ? 'file picker' : 'downloads'}</span>
    {/if}
  </footer>
</div>

<Dialogs />
<Toasts />
{#if dropping}<div class="dropzone">Drop a Penguin Graph file to open it</div>{/if}
