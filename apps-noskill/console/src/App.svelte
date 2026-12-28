<script>
  import { onMount } from 'svelte';
  import { app, DEMOS } from './lib/app.svelte.js';
  import Logo from './ui/Logo.svelte';
  import Menu from './ui/Menu.svelte';
  import Dock from './ui/Dock.svelte';
  import Screen from './ui/Screen.svelte';
  import Pad from './ui/Pad.svelte';
  import StartScreen from './ui/StartScreen.svelte';
  import HelpModal from './ui/HelpModal.svelte';
  import CodeEditor from './ui/CodeEditor.svelte';
  import SpriteEditor from './ui/SpriteEditor.svelte';
  import MapEditor from './ui/MapEditor.svelte';
  import SfxEditor from './ui/SfxEditor.svelte';
  import MusicEditor from './ui/MusicEditor.svelte';
  import { envNote } from './lib/fileio.js';
  import { serialize } from './lib/cart.js';

  const TABS = [
    { id: 'code', label: 'Code', key: 1, icon: '{ }' },
    { id: 'sprites', label: 'Sprites', key: 2, icon: '▦' },
    { id: 'map', label: 'Map', key: 3, icon: '▤' },
    { id: 'sfx', label: 'SFX', key: 4, icon: '∿' },
    { id: 'music', label: 'Music', key: 5, icon: '♪' },
  ];
  let openMenu = $state('');
  let metaTitle = $state(''), metaAuthor = $state(''), metaDesc = $state('');
  let size = $derived.by(() => { app.rev.code; app.rev.gfx; app.rev.map; app.rev.sfx; app.rev.song; try { return serialize(app.cart).length; } catch (e) { return 0; } });

  const fileItems = $derived([
    { label: 'New cart', shortcut: 'Alt+N', action: () => app.guardDirty(() => app.newCart()) },
    { label: 'Open cart…', shortcut: 'Ctrl+O', action: () => app.guardDirty(() => app.openCart()) },
    { sep: true },
    { label: 'Save cartridge (PNG)', shortcut: 'Ctrl+S', action: () => app.savePng() },
    { label: 'Save binary (.pgn)', action: () => app.saveBin() },
    { label: 'Export Lua code (.lua)', action: () => app.exportLua() },
    { sep: true },
    { label: 'Cart info…', action: openMeta },
    { label: 'Capture label from screen', shortcut: 'F7', action: () => app.captureLabel() },
    { label: 'Screenshot (PNG)', shortcut: 'F8', action: () => app.screenshot() },
    { label: app.recording ? 'Stop recording GIF' : 'Record GIF', shortcut: 'F9', action: () => app.toggleRecord() },
    { sep: true },
    { label: 'Welcome / demo browser', action: () => (app.modal = 'start') },
  ]);
  const demoItems = $derived(DEMOS.map((d) => ({ label: `${d.title}  ·  ${d.kind}`, action: () => app.guardDirty(() => app.loadDemo(d.id)) })));
  const editItems = $derived([
    { label: 'Undo', shortcut: 'Ctrl+Z', action: () => app.undo() },
    { label: 'Redo', shortcut: 'Ctrl+Y', action: () => app.redo() },
  ]);
  const runItems = $derived([
    { label: 'Run / restart', shortcut: 'F5', action: () => app.run() },
    { label: 'Stop', shortcut: 'Esc', disabled: !app.running, action: () => app.stop() },
    { label: app.paused ? 'Resume' : 'Pause', shortcut: 'F6', disabled: !app.running, action: () => app.togglePause() },
    { label: 'Full-screen play', shortcut: 'Alt+Enter', action: () => app.enterPlay() },
    { sep: true },
    { label: app.crt ? 'CRT effect: on' : 'CRT effect: off', action: () => (app.crt = !app.crt) },
  ]);
  const helpItems = $derived([
    { label: 'Keyboard shortcuts', shortcut: 'F1', action: () => ((app.helpTopic = 'keys'), (app.modal = 'help')) },
    { label: 'Console specs & cart format', action: () => ((app.helpTopic = 'specs'), (app.modal = 'help')) },
    { label: 'Lua API reference', action: () => ((app.tab = 'code'), (app.apiOpen = true)) },
  ]);

  function openMeta() {
    metaTitle = app.cart.title; metaAuthor = app.cart.author; metaDesc = app.cart.description;
    app.modal = 'meta';
  }
  function saveMeta() {
    app.cart.title = metaTitle.trim() || 'untitled'; app.cart.author = metaAuthor.trim(); app.cart.description = metaDesc.trim();
    app.touch('meta'); app.modal = null;
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const ctrl = e.ctrlKey || e.metaKey;
    // game input capture
    if (app.running || app.playMode) {
      if ((app.playMode || app.gameFocus) && app.isGameKey(e.code) && !ctrl && !e.altKey) {
        if (e.type === 'keydown') app.keys.add(e.code);
        e.preventDefault();
        if (e.type === 'keydown' && app.playMode === false) { /* keep focus */ }
      }
    }
    if (e.type === 'keyup') { app.keys.delete(e.code); return; }
    if (app.modal === 'start' || app.modal === 'help' || app.modal === 'meta') {
      if (e.key === 'Escape') { app.modal = null; e.preventDefault(); }
      return;
    }
    if (app.confirm) { if (e.key === 'Escape') app.confirm = null; return; }
    const k = e.key;
    if (k === 'F5' || (ctrl && k === 'Enter')) { e.preventDefault(); app.run(); return; }
    if (e.altKey && k === 'Enter') { e.preventDefault(); app.togglePlay(); return; }
    if (k === 'F6') { e.preventDefault(); app.togglePause(); return; }
    if (k === 'F1') { e.preventDefault(); app.helpTopic = 'keys'; app.modal = 'help'; return; }
    if (k === 'F7') { e.preventDefault(); app.captureLabel(); return; }
    if (k === 'F8') { e.preventDefault(); app.screenshot(); return; }
    if (k === 'F9') { e.preventDefault(); app.toggleRecord(); return; }
    if (k === 'Escape') {
      if (app.playMode) { e.preventDefault(); app.exitPlay(); return; }
      if (app.running) { e.preventDefault(); app.refocus(); app.stop(); return; }
    }
    if (ctrl && !e.shiftKey && k.toLowerCase() === 's') { e.preventDefault(); app.savePng(); return; }
    if (ctrl && !e.shiftKey && k.toLowerCase() === 'o') { e.preventDefault(); app.guardDirty(() => app.openCart()); return; }
    if (e.altKey && !ctrl && k.toLowerCase() === 'n') { e.preventDefault(); app.guardDirty(() => app.newCart()); return; }
    if (e.altKey && !ctrl && /^[1-5]$/.test(k)) { e.preventDefault(); app.tab = TABS[+k - 1].id; return; }
    if (e.code && e.altKey && !ctrl && /^Digit[1-5]$/.test(e.code)) { e.preventDefault(); app.tab = TABS[+e.code.slice(5) - 1].id; return; }
    if (ctrl && !typing && k.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); app.undo(); return; }
    if (ctrl && !typing && (k.toLowerCase() === 'y' || (k.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); app.redo(); return; }
  }

  async function onDrop(e) {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    app.loadBytes(f.name, new Uint8Array(await f.arrayBuffer()));
  }

  onMount(() => {
    const fs = () => { if (!document.fullscreenElement && app.playMode) app.playMode = false; };
    document.addEventListener('fullscreenchange', fs);
    const blur = () => app.keys.clear();
    window.addEventListener('blur', blur);
    window.__app = app; // handy for debugging / tests
    try {
      const q = new URLSearchParams(location.search);
      const d = q.get('demo');
      if (d && DEMOS.some((x) => x.id === d)) { app.loadDemo(d); if (q.get('run') === '1') app.run(); }
      if (q.get('tab') && ['code', 'sprites', 'map', 'sfx', 'music'].includes(q.get('tab'))) app.tab = q.get('tab');
    } catch (e) { /* ignore bad URL params */ }
    return () => { document.removeEventListener('fullscreenchange', fs); window.removeEventListener('blur', blur); };
  });
</script>

<svelte:window onkeydown={onKey} onkeyup={onKey} ondragover={(e) => e.preventDefault()} ondrop={onDrop} />

<div class="shell">
  <header class="top">
    <button class="brand" onclick={() => (app.modal = 'start')} title="Welcome screen">
      <Logo size={26} />
      <span class="pix">Penguin<br />Console</span>
    </button>
    <nav class="menus" aria-label="Main menu">
      {#each [['file', 'File', fileItems], ['edit', 'Edit', editItems], ['run', 'Run', runItems], ['demos', 'Demos', demoItems], ['help', 'Help', helpItems]] as [id, lbl, its]}
        <Menu label={lbl} items={its} isOpen={openMenu === id} anyOpen={!!openMenu} ontoggle={() => (openMenu = openMenu === id ? '' : id)} onhover={() => (openMenu = id)} onclose={() => (openMenu = '')} />
      {/each}
    </nav>
    <div class="runbar">
      <button class="btn primary" onclick={() => app.run()} title="Run (F5)">▶ Run</button>
      <button class="btn danger" onclick={() => app.stop()} disabled={!app.running} title="Stop (Esc)">■ Stop</button>
      <button class="btn" onclick={() => app.enterPlay()} title="Full-screen play (Alt+Enter)">⛶ Play</button>
    </div>
    <button class="title" onclick={openMeta} title="Edit cart title and author">
      <span class="label">Cart</span><b>{app.cart.title}</b>{#if app.dirty}<i class="dirty" title="unsaved changes">●</i>{/if}
    </button>
    <span class="spacer"></span>
    <button class="btn small" onclick={() => app.undo()} title="Undo (Ctrl+Z)" aria-label="Undo">↶ Undo</button>
    <button class="btn small" onclick={() => app.redo()} title="Redo (Ctrl+Y)" aria-label="Redo">↷ Redo</button>
    <a class="suite pix" href="../../" title="Back to the Penguin Suite hub">◂ Penguin Suite</a>
  </header>

  <div class="tabs" role="tablist">
    {#each TABS as t}
      <button role="tab" aria-selected={app.tab === t.id} class="tab pix" class:active={app.tab === t.id} onclick={() => (app.tab = t.id)} title="{t.label} (Alt+{t.key})" data-tab={t.id}>
        <span class="ti">{t.icon}</span> {t.label} <span class="kbd">{t.key}</span>
      </button>
    {/each}
    <span class="spacer"></span>
    <span class="meter" title="Compressed cartridge size">cart {(size / 1024).toFixed(1)} KB · code {(app.cart.code.length / 1000).toFixed(1)}k chars</span>
  </div>

  <div class="body">
    <main class="work">
      <div class="pane" hidden={app.tab !== 'code'}><CodeEditor /></div>
      <div class="pane" hidden={app.tab !== 'sprites'}><SpriteEditor /></div>
      <div class="pane" hidden={app.tab !== 'map'}><MapEditor /></div>
      <div class="pane" hidden={app.tab !== 'sfx'}><SfxEditor /></div>
      <div class="pane" hidden={app.tab !== 'music'}><MusicEditor /></div>
    </main>
    <Dock />
  </div>

  <footer class="status">
    <span class="msg">{app.status}</span>
    <span class="spacer"></span>
    {#if app.audioStatus !== 'running'}<span class="aud" title={app.audioError}>♪ audio {app.audioStatus}</span>{/if}
    <span title={envNote() || 'File System Access API available'}>{envNote() ? '⬇ downloads' : '▣ file picker'}</span>
    <span>PENGUIN-16 · 128×128 · 16 col · 4 ch</span>
  </footer>
</div>

{#if app.modal === 'start'}<StartScreen />{/if}
{#if app.modal === 'help'}<HelpModal />{/if}
{#if app.modal === 'meta'}
  <div class="scrim2" role="dialog" aria-label="Cart info">
    <form class="dlg panel" onsubmit={(e) => { e.preventDefault(); saveMeta(); }}>
      <h3 class="pix">Cart info</h3>
      <label>Title <input class="field" bind:value={metaTitle} maxlength="32" /></label>
      <label>Author <input class="field" bind:value={metaAuthor} maxlength="32" /></label>
      <label>Description <textarea class="field" rows="3" bind:value={metaDesc} maxlength="200"></textarea></label>
      <div class="row"><button type="button" class="btn" onclick={() => (app.modal = null)}>Cancel</button><button class="btn primary">Save</button></div>
    </form>
  </div>
{/if}
{#if app.confirm}
  <div class="scrim2" role="alertdialog" aria-label={app.confirm.title}>
    <div class="dlg panel">
      <h3 class="pix">{app.confirm.title}</h3>
      <p>{app.confirm.text}</p>
      <div class="row"><button class="btn" onclick={() => (app.confirm = null)}>Cancel</button><button class="btn danger" onclick={() => { const f = app.confirm.onOk; app.confirm = null; f(); }}>{app.confirm.okLabel}</button></div>
    </div>
  </div>
{/if}

{#if app.playMode}
  <div class="playmode" role="dialog" aria-label="Full-screen play">
    <div class="pm-screen"><Screen overlay /></div>
    <div class="pm-bar">
      <span class="pix">{app.cart.title}</span>
      <span class="hintx">Arrows + Z/X · Enter = start · Esc exits · P2: WASD + F/G</span>
      <span class="spacer"></span>
      <button class="btn small" onclick={() => app.run()}>↻ Restart</button>
      <button class="btn small" class:on={app.crt} onclick={() => (app.crt = !app.crt)}>CRT</button>
      <button class="btn small" onclick={() => app.exitPlay()}>✕ Exit</button>
    </div>
    <div class="pm-touch"><Pad player={0} big /></div>
  </div>
{/if}

<div class="toasts" class:hide={app.playMode} aria-live="polite">
  {#each app.toasts as t (t.id)}<div class="toast {t.kind}">{t.text}</div>{/each}
</div>

<style>
  .shell { display: flex; flex-direction: column; height: 100%; }
  .top { display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 6px; background: linear-gradient(180deg, #16224a, #0d1530); border-bottom: 2px solid var(--line2); flex: none; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 8px; background: none; border: 0; cursor: pointer; padding: 2px 8px 2px 2px; color: var(--snow); font-size: 10px; line-height: 1.1; text-align: left; }
  .brand:hover span { color: var(--beak); }
  .menus { display: flex; gap: 0; }
  .runbar { display: flex; gap: 6px; margin-left: 8px; }
  .title { display: flex; align-items: baseline; gap: 6px; background: var(--bg0); border: 2px solid var(--line); padding: 2px 10px; cursor: pointer; margin-left: 8px; color: var(--snow); min-height: 28px; align-items: center; }
  .title:hover { border-color: var(--ice); }
  .title b { color: var(--beak); font-weight: 600; max-width: 22ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dirty { color: var(--ember); font-style: normal; }
  .spacer { flex: 1; }
  .suite { color: var(--ice); text-decoration: none; border: 2px solid var(--line2); padding: 5px 10px; font-size: 10px; background: #0b1230; }
  .suite:hover { background: var(--ocean); color: var(--snow); }
  .tabs { display: flex; align-items: flex-end; gap: 3px; padding: 6px 10px 0; background: var(--bg1); border-bottom: 2px solid var(--line2); flex: none; }
  .tab { background: var(--bg2); color: var(--muted); border: 2px solid var(--line); border-bottom: 0; padding: 6px 14px 5px; cursor: pointer; font-size: 11px; display: flex; gap: 6px; align-items: center; position: relative; top: 2px; }
  .tab:hover { color: var(--snow); background: var(--bg3); }
  .tab.active { background: var(--bg0); color: var(--beak); border-color: var(--ice); z-index: 1; }
  .tab .ti { color: var(--sky); } .tab.active .ti { color: var(--ice); }
  .tab .kbd { font-size: 9px; }
  .meter { color: var(--dim); font-size: 10px; padding-bottom: 6px; }
  .body { display: flex; flex: 1; min-height: 0; }
  .work { flex: 1; min-width: 0; min-height: 0; position: relative; background: var(--bg0); }
  .pane { position: absolute; inset: 0; display: flex; }
  .pane[hidden] { display: none; }
  .status { display: flex; gap: 16px; padding: 2px 10px; background: #0a1030; border-top: 2px solid var(--line); color: var(--muted); font-size: 11px; flex: none; }
  .status .msg { color: var(--ice); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .aud { color: var(--beak); }
  .scrim2 { position: fixed; inset: 0; z-index: 600; background: #000a; display: flex; align-items: center; justify-content: center; }
  .dlg { padding: 16px 18px; width: min(460px, 92vw); display: flex; flex-direction: column; gap: 10px; border-color: var(--ice); box-shadow: 6px 6px 0 #000a; }
  .dlg h3 { margin: 0; color: var(--beak); }
  .dlg p { margin: 0; color: var(--muted); }
  .dlg label { display: flex; flex-direction: column; gap: 3px; color: var(--muted); }
  .dlg .row { display: flex; gap: 8px; justify-content: flex-end; }
  .playmode { position: fixed; inset: 0; z-index: 700; background: #020309; display: flex; align-items: center; justify-content: center; flex-direction: column; }
  .pm-screen { display: flex; justify-content: center; align-items: center; flex: 1; min-height: 0; width: 100%; padding-bottom: 0; }
  .pm-bar { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; gap: 10px; padding: 6px 12px; background: linear-gradient(#000c, #0000); opacity: .0; transition: opacity .3s; }
  .playmode:hover .pm-bar, .pm-bar:focus-within { opacity: 1; }
  .hintx { color: var(--muted); font-size: 11px; }
  .pm-touch { position: absolute; left: 12px; right: 12px; bottom: 12px; display: none; pointer-events: none; }
  .pm-touch :global(.pad) { pointer-events: none; }
  .pm-touch :global(button) { pointer-events: auto; opacity: .75; }
  @media (pointer: coarse) { .pm-touch { display: block; } }
  .toasts { position: fixed; bottom: 34px; left: 50%; transform: translateX(-50%); z-index: 900; display: flex; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
  .toasts.hide { display: none; }
  .toast { background: #0b1230; border: 2px solid var(--ice); padding: 6px 14px; box-shadow: 4px 4px 0 #000a; max-width: 80vw; animation: pop .15s ease-out; }
  .toast.ok { border-color: #7be39b; } .toast.error { border-color: #ff8f8f; background: #3a0f18; } .toast.warn { border-color: var(--beak); }
  @keyframes pop { from { transform: translateY(8px); opacity: 0; } }
</style>
