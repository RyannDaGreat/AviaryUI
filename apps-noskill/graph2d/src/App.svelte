<script>
  import { onMount } from 'svelte';
  import {
    doc, live, engine, ui, prefs, handles, init, undo, redo, saveDoc, openDoc, addItem, playAll, toast, dismissToast, openFromText, flushAutosave,
  } from './lib/store.svelte.js';
  import TopBar from './lib/ui/TopBar.svelte';
  import ExprList from './lib/ui/ExprList.svelte';
  import GraphCanvas from './lib/ui/GraphCanvas.svelte';
  import HelpDialog from './lib/ui/HelpDialog.svelte';
  import ExportDialog from './lib/ui/ExportDialog.svelte';
  import ViewDialog from './lib/ui/ViewDialog.svelte';
  import ShareDialog from './lib/ui/ShareDialog.svelte';
  import StartScreen from './lib/ui/StartScreen.svelte';
  import Icon from './lib/ui/Icon.svelte';

  let sysDark = $state(false);
  let sidebarW = $state(390);
  let resizing = false;
  let dropping = $state(false);

  const resolved = $derived(prefs.theme === 'auto' ? (sysDark ? 'dark' : 'light') : prefs.theme);
  $effect(() => { document.title = `${doc.name} · Penguin Graph`; });
  $effect(() => {
    handles.resolvedTheme = resolved;
    document.documentElement.dataset.theme = resolved;
  });

  function typingTarget(t) {
    const tag = t && t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
  }

  function onKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (ui.openMenu) { ui.openMenu = null; return; }
      if (ui.dialog) { ui.dialog = null; return; }
      if (ui.selectedId) { ui.selectedId = null; }
      if (typingTarget(e.target)) e.target.blur();
      return;
    }
    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (k === 'y') { e.preventDefault(); redo(); return; }
      if (k === 's') { e.preventDefault(); saveDoc({ as: e.shiftKey }); return; }
      if (k === 'o') { e.preventDefault(); openDoc(); return; }
      if (k === 'e') { e.preventDefault(); ui.exportKind = e.shiftKey ? 'svg' : 'png'; ui.dialog = 'export'; return; }
      return;
    }
    if (e.altKey && !mod) {
      if (e.code === 'KeyN') { e.preventDefault(); addItem('expr'); return; }
      if (e.code === 'KeyT') { e.preventDefault(); addItem('table'); return; }
      return;
    }
    if (typingTarget(e.target) || ui.dialog) return;
    const api = handles.canvasApi;
    switch (e.key) {
      case ' ': if (e.target?.tagName === 'BUTTON') return; e.preventDefault(); playAll(); break;
      case '+': case '=': api?.zoomBy(1.4); break;
      case '-': case '_': api?.zoomBy(1 / 1.4); break;
      case '0': case 'Home': api?.reset(); break;
      case 'ArrowLeft': api?.panByPx(70, 0); break;
      case 'ArrowRight': api?.panByPx(-70, 0); break;
      case 'ArrowUp': api?.panByPx(0, 70); break;
      case 'ArrowDown': api?.panByPx(0, -70); break;
      case '?': case 'F1': e.preventDefault(); ui.dialog = 'help'; break;
      default: break;
    }
  }

  function startResize(e) {
    resizing = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveResize(e) {
    if (!resizing) return;
    sidebarW = Math.min(Math.max(300, e.clientX), Math.min(760, window.innerWidth - 240));
  }
  function endResize() { resizing = false; }

  function onDrop(e) {
    e.preventDefault();
    dropping = false;
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    f.text().then((t) => openFromText(t, f.name)).catch((err) => toast(`Could not read ${f.name}: ${err.message}`, 'error', 7000));
  }

  onMount(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    sysDark = mq.matches;
    const onMq = (e) => { sysDark = e.matches; };
    mq.addEventListener('change', onMq);
    init();
    window.__pg = { doc, ui, live, engine, handles };
    let lastReport = 0;
    const report = (msg) => {
      const now = Date.now();
      if (now - lastReport < 4000) return;
      lastReport = now;
      toast(`Something went wrong: ${msg}. Your work is autosaved; try Undo or reload the page.`, 'error', 9000);
    };
    const onErr = (e) => report(e.message || String(e.error || 'unknown error'));
    const onRej = (e) => report((e.reason && e.reason.message) || String(e.reason));
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    const flush = () => flushAutosave();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    if (window.innerWidth < 900) ui.sidebar = true;
    return () => { mq.removeEventListener('change', onMq); window.removeEventListener('pagehide', flush); window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); };
  });
</script>

<svelte:window onkeydown={onKey} ondragover={(e) => { e.preventDefault(); dropping = true; }} ondragleave={(e) => { if (!e.relatedTarget) dropping = false; }} ondrop={onDrop} />

<div class={['app', { 'side-open': ui.sidebar }]}>
  <TopBar {resolved} />
  <div class="main" style="--sw:{sidebarW}px">
    <aside class="side" aria-label="Expressions">
      <ExprList />
    </aside>
    <div class="grip" role="slider" aria-orientation="horizontal" aria-valuemin="300" aria-valuemax="760" aria-valuenow={sidebarW} aria-label="Resize the expression list" tabindex="0"
      onpointerdown={startResize} onpointermove={moveResize} onpointerup={endResize} onpointercancel={endResize}
      onkeydown={(e) => { if (e.key === 'ArrowLeft') sidebarW = Math.max(300, sidebarW - 20); if (e.key === 'ArrowRight') sidebarW = Math.min(760, sidebarW + 20); }}></div>
    <section class="stage" aria-label="Graph">
      <GraphCanvas theme={resolved} />
    </section>
  </div>

  {#if ui.dialog === 'start'}<StartScreen theme={resolved} />{/if}
  {#if ui.dialog === 'help'}<HelpDialog />{/if}
  {#if ui.dialog === 'export'}<ExportDialog />{/if}
  {#if ui.dialog === 'view'}<ViewDialog />{/if}
  {#if ui.dialog === 'share'}<ShareDialog />{/if}

  <div class="toasts" aria-live="polite">
    {#each ui.toasts as t (t.id)}
      <div class="toast {t.kind}" role="status">
        <Icon name={t.kind === 'error' || t.kind === 'warn' ? 'warn' : t.kind === 'ok' ? 'check' : 'help'} size={16} />
        <span>{t.msg}</span>
        <button class="x" aria-label="Dismiss" onclick={() => dismissToast(t.id)}>×</button>
      </div>
    {/each}
  </div>
  {#if dropping}<div class="drop">Drop a Penguin Graph file to open it</div>{/if}
</div>

<style>
  .app { display: flex; flex-direction: column; height: 100%; }
  .main { flex: 1; display: flex; min-height: 0; }
  .side { width: var(--sw); flex: none; min-width: 0; border-right: 1px solid var(--line-2); background: var(--panel); display: flex; flex-direction: column; }
  .grip { width: 7px; margin-left: -4px; margin-right: -3px; z-index: 5; cursor: col-resize; background: transparent; flex: none; position: relative; }
  .grip:hover, .grip:focus-visible { background: color-mix(in srgb, var(--accent) 35%, transparent); outline: none; }
  .stage { flex: 1; min-width: 0; position: relative; }
  .toasts { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 500; display: grid; gap: 8px; width: min(560px, 94vw); pointer-events: none; }
  .toast {
    pointer-events: auto; display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--navy); color: #eaf3fb;
    box-shadow: var(--shadow); font-size: 13.5px; line-height: 1.4; border-left: 4px solid #7cc4ff; animation: up 0.2s ease-out;
  }
  .toast.ok { border-left-color: #4cc983; }
  .toast.warn { border-left-color: #ffb86b; }
  .toast.error { border-left-color: #ff6b66; }
  .toast span { flex: 1; }
  .toast .x { background: none; border: 0; color: inherit; font-size: 18px; line-height: 1; opacity: 0.7; padding: 0 2px; }
  @keyframes up { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  .drop {
    position: fixed; inset: 10px; z-index: 600; display: grid; place-items: center; border: 3px dashed var(--accent); border-radius: 18px; font-size: 22px; font-weight: 600;
    color: var(--accent); background: color-mix(in srgb, var(--panel) 80%, transparent); pointer-events: none;
  }
  @media (max-width: 900px) {
    .main { flex-direction: column-reverse; }
    .side { width: 100%; height: 46%; border-right: 0; border-top: 1px solid var(--line-2); }
    .app:not(.side-open) .side { display: none; }
    .grip { display: none; }
    .stage { flex: 1; }
  }
</style>
