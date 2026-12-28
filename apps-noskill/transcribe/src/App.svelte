<script>
  import { onMount } from 'svelte';
  import Header from './components/Header.svelte';
  import StartScreen from './components/StartScreen.svelte';
  import Player from './components/Player.svelte';
  import Transcript from './components/Transcript.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import RecorderPanel from './components/RecorderPanel.svelte';
  import ExportDialog from './components/ExportDialog.svelte';
  import HelpDialog from './components/HelpDialog.svelte';
  import Modal from './components/Modal.svelte';
  import Icon from './components/Icon.svelte';
  import {
    app, initEnv, openAny, undo, redo, togglePlay, skip, seekWord, setRate, seek, openFind, closeFind, saveSession, pickAndOpen,
    pickSession, toggleRecording, runRecognition, startEdit, deleteSelected, insertAfterSelected, toggleParaBreak, dismissToast, findStep,
  } from './lib/store.svelte.js';

  let dragging = $state(false);
  let dragDepth = 0;

  onMount(() => {
    initEnv();
    const onClickBlur = (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (b && e.detail > 0 && !b.closest('[role="dialog"]')) b.blur();
    };
    document.addEventListener('click', onClickBlur);
    return () => document.removeEventListener('click', onClickBlur);
  });

  function typing(e) {
    const t = e.target;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }
  function textInput(e) {
    const t = e.target;
    return !!t && ((t.tagName === 'INPUT' && !['checkbox', 'range', 'radio', 'button'].includes(t.type)) || t.tagName === 'TEXTAREA');
  }

  function onKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (app.dialog) return; // dialogs handle their own keys (Esc closes)
    if (k === 'Escape') {
      if (app.menu) app.menu = '';
      else if (app.find.open) closeFind();
      else if (app.sel >= 0 && !typing(e)) app.sel = -1;
      return;
    }
    if (mod) {
      const kl = k.toLowerCase();
      if (kl === 'z' && !textInput(e)) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (kl === 'y' && !textInput(e)) { e.preventDefault(); redo(); return; }
      if (kl === 's') { e.preventDefault(); saveSession(); return; }
      if (kl === 'o') { e.preventDefault(); e.shiftKey ? pickSession() : pickAndOpen(); return; }
      if (kl === 'e') { e.preventDefault(); if (app.words.length) app.dialog = 'export'; return; }
      if (kl === 'f' && app.hasDoc) { e.preventDefault(); openFind(false); return; }
      if (kl === 'h' && app.hasDoc) { e.preventDefault(); openFind(true); return; }
      if (k === 'Enter' && e.shiftKey) { e.preventDefault(); runRecognition(); return; }
      if (k === 'Enter' && !typing(e) && app.hasDoc) { e.preventDefault(); toggleParaBreak(); return; }
      return;
    }
    if (typing(e)) {
      if (k === 'F3' ) { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); }
      return;
    }
    if (k === 'F3' && app.find.open) { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); return; }
    if (k === '?') { e.preventDefault(); app.dialog = 'help'; return; }
    if (k === 'r' || k === 'R') { e.preventDefault(); toggleRecording(); return; }
    if (k === 'd' || k === 'D') { e.preventDefault(); app.menu = app.menu === 'demos' ? '' : 'demos'; return; }
    if (!app.hasDoc) return;
    if (k === ' ' ) {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A') return;
      e.preventDefault(); togglePlay(); return;
    }
    if (e.altKey && k === 'ArrowLeft') { e.preventDefault(); seekWord(-1); return; }
    if (e.altKey && k === 'ArrowRight') { e.preventDefault(); seekWord(1); return; }
    if (k === 'ArrowLeft') { e.preventDefault(); skip(e.shiftKey ? -1 : -5); return; }
    if (k === 'ArrowRight') { e.preventDefault(); skip(e.shiftKey ? 1 : 5); return; }
    if (k === 'Home') { e.preventDefault(); seek(0); return; }
    if (k === '[') { setRate(app.rate - 0.25); return; }
    if (k === ']') { setRate(app.rate + 0.25); return; }
    if (k === 'Enter' || k === 'F2') { if (app.sel >= 0) { e.preventDefault(); startEdit(); } return; }
    if (k === 'Delete') { if (app.sel >= 0) { e.preventDefault(); deleteSelected(); } return; }
    if (k === 'Insert') { e.preventDefault(); insertAfterSelected(); return; }
  }

  function hasFiles(e) {
    return e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  }
  function dragEnter(e) { if (hasFiles(e)) { e.preventDefault(); dragDepth++; dragging = true; } }
  function dragOver(e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }
  function dragLeave(e) { if (hasFiles(e)) { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dragging = false; } }
  function drop(e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dragging = false;
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) openAny(f);
  }
  function beforeUnload(e) {
    if (app.dirty && app.words.length) { e.preventDefault(); e.returnValue = ''; }
  }
</script>

<svelte:window onkeydown={onKey} ondragenter={dragEnter} ondragover={dragOver} ondragleave={dragLeave} ondrop={drop} onbeforeunload={beforeUnload} onclick={() => (app.menu = '')} />

<div class="shell">
  <Header />
  {#if app.notice}
    <div class="notice {app.notice.kind}" role="status" data-testid="notice">
      <span>{app.notice.text}</span>
      <button class="btn sm ghost" onclick={() => (app.notice = null)} aria-label="Dismiss notice">Dismiss</button>
    </div>
  {/if}

  {#if app.docNotice && app.hasDoc}
    <div class="notice info" role="status" data-testid="doc-notice">
      <span>{app.docNotice.text}</span>
      <button class="btn sm ghost" onclick={() => (app.docNotice = null)} aria-label="Dismiss notice">Dismiss</button>
    </div>
  {/if}

  {#if app.hasDoc}
    <div class="work">
      <div class="main">
        <RecorderPanel />
        <Player />
        <Transcript />
      </div>
      <Sidebar />
    </div>
  {:else}
    <div class="startwrap">
      <StartScreen />
      {#if app.rec}<div class="recfloat"><RecorderPanel /></div>{/if}
    </div>
  {/if}
</div>

{#if app.busy}
  <div class="busy" role="status"><i class="spin"></i>{app.busy}</div>
{/if}

{#if dragging}
  <div class="drop" aria-hidden="true"><div><Icon name="load" size={40} /><b>Drop audio, video or a session file</b><span>It will be transcribed right here in your browser</span></div></div>
{/if}

{#if app.dialog === 'export'}<ExportDialog />{/if}
{#if app.dialog === 'help'}<HelpDialog />{/if}
{#if app.dialog === 'mic-help'}
  <Modal title="Microphone not available" onclose={() => (app.dialog = '')} testid="mic-dialog">
    <p data-testid="mic-reason">{app.dialogText}</p>
    <p class="muted">Everything else works here: drop or open an audio/video file and it is transcribed locally.</p>
    <div class="row">
      <button class="btn primary" onclick={() => { app.dialog = ''; pickAndOpen(); }}>Open a file instead</button>
      <button class="btn" onclick={() => (app.dialog = '')}>Close</button>
    </div>
  </Modal>
{/if}

<div class="toasts" aria-live="polite">
  {#each app.toasts as t (t.id)}
    <div class="toast {t.kind}" role="status">
      <span>{t.msg}</span>
      <button class="x" onclick={() => dismissToast(t.id)} aria-label="Dismiss">✕</button>
    </div>
  {/each}
</div>

<style>
  .shell { display: flex; flex-direction: column; height: 100%; }
  .work { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 12px; padding: 12px; }
  .main { display: flex; flex-direction: column; gap: 12px; min-height: 0; min-width: 0; }
  .startwrap { flex: 1; min-height: 0; position: relative; }
  .recfloat { position: absolute; left: 50%; transform: translateX(-50%); bottom: 18px; width: min(760px, 92%); z-index: 5; background: var(--panel); border-radius: 12px; }
  .notice { display: flex; align-items: center; gap: 12px; padding: 8px 16px; font-size: 13px; border-bottom: 1px solid var(--line); background: color-mix(in srgb, var(--warn) 14%, var(--panel)); }
  .notice.info { background: color-mix(in srgb, var(--ice) 12%, var(--panel)); }
  .notice span { flex: 1; }
  .busy { position: fixed; left: 50%; top: 80px; transform: translateX(-50%); background: var(--panel); border: 1px solid var(--aurora); padding: 10px 18px; border-radius: 99px; z-index: 90; display: flex; gap: 10px; align-items: center; box-shadow: var(--shadow); }
  .spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--aurora); animation: sp .8s linear infinite; }
  @keyframes sp { to { transform: rotate(360deg); } }
  .drop { position: fixed; inset: 0; z-index: 120; background: rgba(5, 20, 32, .82); display: grid; place-items: center; border: 3px dashed var(--aurora); margin: 10px; border-radius: 22px; }
  .drop div { display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--aurora); text-align: center; }
  .drop b { font-size: 22px; color: var(--text); } .drop span { color: var(--muted); }
  .toasts { position: fixed; right: 14px; bottom: 14px; display: flex; flex-direction: column; gap: 8px; z-index: 200; max-width: min(440px, calc(100vw - 28px)); }
  .toast { display: flex; gap: 10px; align-items: flex-start; background: var(--panel); border: 1px solid var(--line); border-left: 4px solid var(--ice); padding: 10px 12px; border-radius: 10px; box-shadow: var(--shadow); font-size: 13.5px; animation: pop .18s ease-out; }
  .toast.ok { border-left-color: var(--ok); } .toast.warn { border-left-color: var(--warn); } .toast.error { border-left-color: var(--danger); }
  .toast span { flex: 1; }
  .toast .x { background: none; border: 0; color: var(--muted); padding: 0 2px; }
  @keyframes pop { from { transform: translateY(8px); opacity: 0; } }
  .row { display: flex; gap: 8px; margin-top: 12px; }
  @media (max-width: 960px) {
    .work { grid-template-columns: 1fr; overflow-y: auto; }
    .main { min-height: 90vh; }
    .shell { overflow: auto; }
  }
</style>
