<script>
  import { onMount } from 'svelte';
  import { app, toast } from './lib/store.svelte.js';
  import { handleKey } from './lib/actions.js';
  import { ix } from './lib/interact.svelte.js';
  import { installDropHandler, fsaStatus } from './lib/io.js';
  import { installFonts } from './lib/fonts.js';
  import MenuBar from './ui/MenuBar.svelte';
  import OptionsBar from './ui/OptionsBar.svelte';
  import Toolbar from './ui/Toolbar.svelte';
  import Canvas from './ui/Canvas.svelte';
  import Inspector from './ui/Inspector.svelte';
  import LayersPanel from './ui/LayersPanel.svelte';
  import StartScreen from './ui/StartScreen.svelte';
  import ExportDialog from './ui/ExportDialog.svelte';
  import SmallDialogs from './ui/SmallDialogs.svelte';

  const fsa = fsaStatus();
  let fontsReady = $state(false);

  onMount(() => {
    installFonts().then(() => { fontsReady = true; });
    installDropHandler();
    const kd = (e) => {
      if (e.code === 'Space' && !e.repeat) {
        const t = e.target;
        const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.tagName === 'BUTTON');
        if (!typing && !app.editText && !app.dialog) { ix.space = true; e.preventDefault(); return; }
      }
      handleKey(e);
    };
    const ku = (e) => { if (e.code === 'Space') ix.space = false; };
    const click = () => { app.openMenu = null; };
    const bu = (e) => { if (app.dirty && app.doc.layers.some((l) => l.children.length)) { e.preventDefault(); e.returnValue = ''; } };
    const onErr = (e) => { toast('Something went wrong: ' + (e.message || e.reason?.message || e.reason || 'unknown error') + ' — your document is unchanged by this error; try Undo if something looks off.', 'error', 8000); };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onErr);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('click', click);
    window.addEventListener('beforeunload', bu);
    return () => {
      window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('click', click); window.removeEventListener('beforeunload', bu);
    };
  });
  let split = $state(0.6);
  let rightEl;
  function startSplit(e) {
    e.preventDefault();
    const r = e.currentTarget.parentElement.getBoundingClientRect();
    const move = (ev) => { split = Math.min(0.85, Math.max(0.25, (ev.clientY - r.top) / r.height)); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  const selInfo = $derived(app.sel.length ? `${app.sel.length} selected` : 'Nothing selected');
  const objCount = $derived(app.doc.layers.reduce((s, l) => s + l.children.length, 0));
</script>

<div class="app" data-testid="app">
  <MenuBar />
  <OptionsBar />
  <div class="main">
    <Toolbar />
    <Canvas />
    <aside class="right" data-testid="right-panel">
      <div class="top" style:height="{split * 100}%"><Inspector /></div>
      <div class="splitter" role="separator" aria-orientation="horizontal" aria-label="Resize panels" data-testid="splitter" onpointerdown={startSplit}></div>
      <div class="bottom"><LayersPanel /></div>
    </aside>
  </div>
  <footer class="status" data-testid="statusbar">
    <span>{selInfo}</span>
    {#if app.enter}<span class="pill">Editing group</span>{/if}
    <span class="mut">{objCount} top-level objects · {app.doc.artboards.length} artboard{app.doc.artboards.length > 1 ? 's' : ''}</span>
    <span class="sp"></span>
    <span class="fs" title={fsa === 'native' ? 'Direct file saving available' : 'Save uses a download; Open uses a file chooser'}>
      <i class={[{ ok: fsa === 'native', warn: fsa !== 'native' }]}></i>
      {fsa === 'native' ? 'Native file access' : fsa === 'insecure' ? 'Plain http: Save = download (needs https for native save)' : 'Save = download'}
    </span>
    <span>{Math.round(app.view.z * 100)}%</span>
  </footer>

  {#if app.dialog === 'start'}<StartScreen />{/if}
  {#if app.dialog === 'export'}<ExportDialog />{/if}
  <SmallDialogs />

  <div class="toasts" aria-live="polite" data-testid="toasts">
    {#each app.toasts as t (t.id)}
      <div class="toast {t.kind}" role="status">{t.msg}</div>
    {/each}
  </div>
</div>

<style>
  :global(html, body, #app) { height: 100%; margin: 0; }
  :global(body) { background: #0b141e; overflow: hidden; font-family: Inter, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  :global(*) { box-sizing: border-box; }
  :global(::-webkit-scrollbar) { width: 10px; height: 10px; }
  :global(::-webkit-scrollbar-thumb) { background: #2b4157; border-radius: 6px; border: 2px solid transparent; background-clip: padding-box; }
  :global(::-webkit-scrollbar-track) { background: transparent; }
  :global(button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible) { outline: 2px solid #5ad1ff; outline-offset: 1px; }
  .app { display: flex; flex-direction: column; height: 100vh; width: 100vw; color: #dbe9f6; }
  .main { flex: 1; display: flex; min-height: 0; }
  .right { width: 300px; flex: none; display: flex; flex-direction: column; background: #101b28; border-left: 1px solid #22364a; min-height: 0; }
  .top { flex: none; overflow: auto; min-height: 0; }
  .splitter { flex: none; height: 7px; margin: -3px 0; position: relative; z-index: 5; cursor: row-resize; background: transparent; }
  .splitter::after { content: ''; position: absolute; left: 0; right: 0; top: 3px; height: 1px; background: #22364a; }
  .splitter:hover::after { background: #4aa3ff; height: 2px; top: 2px; }
  .bottom { flex: 1; min-height: 0; }
  .status { display: flex; align-items: center; gap: 14px; height: 26px; padding: 0 12px; background: #0c1520; border-top: 1px solid #1c2e40; font: 500 11px Inter, sans-serif; color: #8aa3ba; flex: none; }
  .status .sp { flex: 1; }
  .mut { color: #5d7489; }
  .pill { background: #3b2a18; color: #ffb15c; border-radius: 10px; padding: 1px 8px; font-weight: 600; }
  .fs { display: flex; align-items: center; gap: 6px; }
  .fs i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .fs i.ok { background: #34c759; } .fs i.warn { background: #ff9a3c; }
  .toasts { position: fixed; bottom: 40px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; z-index: 200; align-items: center; pointer-events: none; }
  .toast { background: #1a2d40; border: 1px solid #36587a; color: #e7f2fc; padding: 10px 16px; border-radius: 10px; font: 500 13px/1.4 Inter, sans-serif; box-shadow: 0 10px 30px #0009; max-width: 640px; text-align: center; animation: pop .18s ease-out; }
  .toast.success { border-color: #2f8f55; background: #15301f; }
  .toast.error { border-color: #b4483c; background: #3a1a17; }
  @keyframes pop { from { opacity: 0; transform: translateY(8px); } }
  @media (max-width: 900px) { .right { width: 240px; } }
</style>
