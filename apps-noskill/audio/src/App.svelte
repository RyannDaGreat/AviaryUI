<script>
  import { onMount } from 'svelte';
  import MenuBar from './components/MenuBar.svelte';
  import MenuList from './components/MenuList.svelte';
  import Toolbar from './components/Toolbar.svelte';
  import Timeline from './components/Timeline.svelte';
  import StartScreen from './components/StartScreen.svelte';
  import Overlays from './components/Overlays.svelte';
  import EffectDialog from './components/EffectDialog.svelte';
  import ExportDialog from './components/ExportDialog.svelte';
  import GenerateDialog from './components/GenerateDialog.svelte';
  import MiscDialog from './components/MiscDialog.svelte';
  import SpectrumDialog from './components/SpectrumDialog.svelte';
  import Icon from './components/Icon.svelte';
  import * as S from './lib/state.svelte.js';
  import { app, fmtTime, hooks, refreshDevices, toast } from './lib/state.svelte.js';
  import * as Proj from './lib/project.js';
  import * as AE from './lib/audio.js';
  import { onKeydown } from './lib/commands.js';
  import { quickSaveWav, importFiles } from './lib/io.js';

  let dragOver = $state(false);
  hooks.quickSaveWav = quickSaveWav;

  onMount(() => {
    window.__pa = { app, S, Proj, AE }; // debugging / test handle
    window.addEventListener('keydown', onKeydown);
    const bu = (e) => { if (app.dirty && app.project.tracks.length) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', bu);
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
    const onErr = (e) => { console.error(e.error || e.message); };
    window.addEventListener('error', onErr);
    const onRej = (e) => { console.error(e.reason); toast('Unexpected error: ' + ((e.reason && e.reason.message) || e.reason), 'error'); };
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('keydown', onKeydown);
      window.removeEventListener('beforeunload', bu);
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  });

  function onDragOver(e) {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dragOver = true; }
  }
  function onDrop(e) {
    e.preventDefault();
    dragOver = false;
    if (e.dataTransfer && e.dataTransfer.files.length) { app.screen = 'editor'; importFiles(e.dataTransfer.files); }
  }

  $effect(() => { document.title = (app.screen === 'editor' ? app.project.name + (app.dirty ? ' •' : '') + ' — ' : '') + 'Penguin Audio'; });

  const total = $derived.by(() => { app.rev; let m = 0; for (const t of app.project.tracks) for (const c of t.clips) m = Math.max(m, c.start + c.len); return m; });
  const d = $derived(app.dialog);
</script>

<svelte:window ondragleave={() => (dragOver = false)} />

<div class="app" role="presentation" ondragover={onDragOver} ondrop={onDrop}>
  <header class="top">
    <button class="brand" title="Start screen" onclick={() => (app.screen = 'start')}>
      <img src="./favicon.svg" width="26" height="26" alt="" />
      <span class="name">Penguin Audio</span>
    </button>
    <MenuBar />
    <div class="spacer"></div>
    {#if app.screen === 'editor'}
      <div class="proj" title={app.fileName || 'Not saved yet'}>{app.project.name}{#if app.dirty}<span class="dot" title="Unsaved changes"> ●</span>{/if}</div>
    {/if}
    <a class="suite" href="../../" title="Back to the Penguin Suite hub"><Icon name="penguin" size={15} /> Penguin Suite</a>
  </header>

  {#if app.screen === 'start'}
    <StartScreen />
  {:else}
    <Toolbar />
    <div class="editor">
      <div class="tl"><Timeline /></div>
      {#if app.notes && app.notesOpen}
        <aside class="notes" aria-label="Session notes">
          <div class="nh"><b>{app.project.name}</b><button class="x" aria-label="Hide notes" onclick={() => (app.notesOpen = false)}>✕</button></div>
          <ul>{#each app.notes as n}<li>{n}</li>{/each}</ul>
        </aside>
      {:else if app.notes}
        <button class="notes-tab" onclick={() => (app.notesOpen = true)}>Session notes</button>
      {/if}
    </div>
    <footer class="status">
      <span class="msg">{app.recording ? '● Recording ' + app.recElapsed.toFixed(1) + ' s' : app.status || 'Ready'}</span>
      <span class="sp"></span>
      {#if app.hoverTime != null}<span class="chip">Pointer {fmtTime(app.hoverTime)}</span>{/if}
      <span class="chip">{app.project.tracks.length} track{app.project.tracks.length === 1 ? '' : 's'}</span>
      <span class="chip">{fmtTime(total)}</span>
      <span class="chip">{app.project.sampleRate / 1000} kHz</span>
      <span class="chip">{(1 / app.view.spp) >= 1 ? (1 / app.view.spp).toFixed(1) + ' px/sample' : Math.round(app.view.spp) + ' samples/px'}</span>
      {#if !app.secure.secure}<button class="chip warn" onclick={() => (app.dialog = { type: 'env' })} title="Microphone and native file dialogs need https or localhost">http: mic off (i)</button>{/if}
    </footer>
  {/if}

  {#if d}
    {#if d.type === 'effect'}<EffectDialog id={d.id} />
    {:else if d.type === 'export'}<ExportDialog scope={d.scope} />
    {:else if d.type === 'generate'}<GenerateDialog kind={d.kind} />
    {:else if d.type === 'spectrum'}<SpectrumDialog />
    {:else}<MiscDialog {d} />{/if}
  {/if}

  {#if app.ctxMenu}
    <div class="ctx-scrim" role="presentation" onpointerdown={() => (app.ctxMenu = null)} oncontextmenu={(e) => { e.preventDefault(); app.ctxMenu = null; }}></div>
    <MenuList items={app.ctxMenu.items} x={Math.min(app.ctxMenu.x, window.innerWidth - 250)} y={Math.min(app.ctxMenu.y, window.innerHeight - 320)} onclose={() => (app.ctxMenu = null)} />
  {/if}

  <Overlays />
  {#if dragOver}<div class="drop"><div>Drop audio files or a .pgaudio project to import</div></div>{/if}
</div>

<style>
  .app { height: 100%; display: flex; flex-direction: column; min-width: 920px; }
  .top { display: flex; align-items: center; gap: 8px; padding: 4px 10px; background: linear-gradient(#142443, #0f1b34); border-bottom: 1px solid var(--line2); flex: none; position: relative; z-index: 30; }
  .brand { display: flex; align-items: center; gap: 8px; background: none; border: none; padding: 2px 8px 2px 2px; color: var(--text); border-radius: 8px; }
  .brand:hover { background: #1d3358; }
  .name { font-weight: 700; font-size: 15px; letter-spacing: -0.01em; }
  .spacer { flex: 1; }
  .proj { color: var(--muted); max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-right: 10px; }
  .dot { color: var(--warm); }
  .suite { display: inline-flex; align-items: center; gap: 6px; color: var(--accent); text-decoration: none; border: 1px solid var(--line2); padding: 4px 11px; border-radius: 99px; background: #0d1830; font-weight: 600; }
  .suite:hover { background: #17325c; border-color: var(--accent); }
  .editor { flex: 1; min-height: 0; display: flex; flex-direction: row; position: relative; }
  .tl { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .status { display: flex; align-items: center; gap: 8px; padding: 3px 10px; background: #0b1424; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; flex: none; }
  .status .sp { flex: 1; }
  .chip { background: #101d37; border: 1px solid var(--line); border-radius: 99px; padding: 0 9px; font-family: var(--mono); font-size: 11px; }
  .chip.warn { color: #ffdf9a; border-color: #8a6a1e; background: #2f2409; cursor: pointer; }
  .notes { flex: none; width: 300px; overflow: auto; border-radius: 0; border-width: 0 0 0 1px; background: rgba(16, 28, 52, 0.96); border: 1px solid var(--line2); border-radius: 12px; padding: 10px 14px 12px; z-index: 20; user-select: text; }
  .nh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; color: var(--mint); }
  .nh .x { background: none; border: none; color: var(--muted); }
  .notes ul { margin: 0; padding-left: 18px; color: var(--text); line-height: 1.5; font-size: 12.5px; }
  .notes li { margin-bottom: 4px; }
  .notes-tab { position: absolute; right: 22px; top: 8px; z-index: 20; background: #14223f; border: 1px solid var(--line2); border-radius: 99px; color: var(--mint); padding: 3px 12px; }
  .ctx-scrim { position: fixed; inset: 0; z-index: 99; }
  .drop { position: fixed; inset: 0; background: rgba(10, 30, 60, 0.82); z-index: 500; display: flex; align-items: center; justify-content: center; font-size: 24px; color: var(--accent); border: 3px dashed var(--accent); pointer-events: none; }
</style>
