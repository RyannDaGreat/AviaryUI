<script>
  import { onMount } from 'svelte';
  import { S, UI, MENU, noteOn, noteOff, allNotesOff, setCableColor, removeCable, removeModules, duplicateSelection, selectOnly, bringToFront, CABLE_COLORS, loadFromText, toast, saveRecording, discardRecording } from './lib/store.svelte.js';
  import { actions } from './lib/actions.js';
  import TopBar from './ui/TopBar.svelte';
  import Rack from './ui/Rack.svelte';
  import Palette from './ui/Palette.svelte';
  import StartScreen from './ui/StartScreen.svelte';
  import Help from './ui/Help.svelte';

  const KEYMAP = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
  const downKeys = new Map();
  let bannerHidden = $state(false);

  function typing(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function keydown(e) {
    if (typing(e.target) && e.key !== 'Escape') return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod) {
      if (k === 'z') { e.shiftKey ? actions.redo() : actions.undo(); e.preventDefault(); }
      else if (k === 'y') { actions.redo(); e.preventDefault(); }
      else if (k === 's') { e.shiftKey ? actions.saveAs() : actions.save(); e.preventDefault(); }
      else if (k === 'o') { actions.open(); e.preventDefault(); }
      else if (k === 'c') { actions.copy(); }
      else if (k === 'v') { actions.paste(); }
      else if (k === 'd') { actions.duplicate(); e.preventDefault(); }
      else if (k === 'a') { actions.selectAll(); e.preventDefault(); }
      else if (k === 'k') { actions.palette(); e.preventDefault(); }
      return;
    }
    if (e.altKey) {
      if (e.code === 'KeyR') { actions.record(); e.preventDefault(); }
      else if (e.code === 'KeyN') { actions.newPatch(); e.preventDefault(); }
      else if (e.code === 'KeyT') { actions.tidy(); e.preventDefault(); }
      else if (e.code === 'KeyP') { actions.panic(); e.preventDefault(); }
      else if (e.code === 'KeyF') { actions.fit(); e.preventDefault(); }
      return;
    }
    if (e.key === 'Escape') {
      if (UI.palette) UI.palette = false;
      else if (UI.help) UI.help = false;
      else if (UI.menu || MENU.cable || MENU.module) { UI.menu = null; MENU.cable = null; MENU.module = null; }
      else if (UI.start) UI.start = false;
      else { selectOnly([]); S.selCable = null; }
      return;
    }
    if (UI.start) return;
    if (UI.palette || UI.help) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { actions.deleteSelection(); e.preventDefault(); return; }
    if (e.key === 'F1' || e.key === '?') { actions.help(); e.preventDefault(); return; }
    if (e.key === '/') { actions.palette(); e.preventDefault(); return; }
    if (e.key === 'Home') { actions.fit(); e.preventDefault(); return; }
    if (e.key === '+' || e.key === '=') { actions.zoomIn(); return; }
    if (e.key === '-' || e.key === '_') { actions.zoomOut(); return; }
    if (e.key === '0') { actions.zoomReset(); return; }
    if (e.code === 'Space') {
      if (e.target.tagName === 'BUTTON') return;
      actions.toggleAudio(); e.preventDefault(); return;
    }
    if (e.code === 'KeyZ' && !e.repeat) { UI.kbBase = Math.max(24, UI.kbBase - 12); allNotesOff(); downKeys.clear(); toast('Keyboard octave: C' + (UI.kbBase / 12 - 1), 'info', 900); return; }
    if (e.code === 'KeyX' && !e.repeat) { UI.kbBase = Math.min(96, UI.kbBase + 12); allNotesOff(); downKeys.clear(); toast('Keyboard octave: C' + (UI.kbBase / 12 - 1), 'info', 900); return; }
    if (UI.qwerty && e.code in KEYMAP && !e.repeat && S.modules.some((m) => m.type === 'keys')) {
      const n = UI.kbBase + KEYMAP[e.code];
      downKeys.set(e.code, n);
      noteOn(n, 0.8);
      e.preventDefault();
    }
  }
  function keyup(e) {
    if (downKeys.has(e.code)) { noteOff(downKeys.get(e.code)); downKeys.delete(e.code); }
  }

  async function dropFile(e) {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (!/\.(json|penguin)$/i.test(f.name)) { toast('Drop a Penguin Modular patch (.penguin.json)', 'warn'); return; }
    if (loadFromText(await f.text(), f.name)) UI.start = false;
  }

  onMount(() => {
    const first = () => { if (UI.audioState === 'suspended') actions.toggleAudio(); };
    window.addEventListener('pointerdown', first, { once: false, capture: true });
    const blur = () => { allNotesOff(); downKeys.clear(); };
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('pointerdown', first, true); window.removeEventListener('blur', blur); };
  });

  const cableM = $derived(MENU.cable ? S.cables.find((c) => c.id === MENU.cable) : null);
  function fmtT(s) { const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} ondragover={(e) => e.preventDefault()} ondrop={dropFile} onpointerdown={(e) => { if (UI.menu && !e.target.closest('.menuwrap')) UI.menu = null; }} />

<div class="app">
  <TopBar />

  {#if UI.audioError && !bannerHidden}
    <div class="banner err" role="alert"><b>{UI.audioError}</b> <button onclick={actions.toggleAudio}>Retry</button><button class="x" onclick={() => (bannerHidden = true)} aria-label="Dismiss">×</button></div>
  {:else if UI.audioNote && !bannerHidden}
    <div class="banner warn" role="status"><span>{UI.audioNote}</span><button class="x" onclick={() => (bannerHidden = true)} aria-label="Dismiss">×</button></div>
  {:else if UI.audioState === 'suspended' && !UI.start}
    <div class="banner info" role="status"><span>Audio is paused by the browser. Click anywhere or press Space to resume.</span></div>
  {/if}

  <main class="stage">
    <Rack />
  </main>

  {#if UI.start}<StartScreen />{/if}
  {#if UI.palette}<Palette />{/if}
  {#if UI.help}<Help />{/if}

  {#if cableM}
    <div class="popmenu" style="left:{Math.min(MENU.x, innerWidth - 230)}px;top:{MENU.y + 10}px" role="menu" tabindex="-1" onpointerdown={(e) => e.stopPropagation()}>
      <div class="swatches">
        {#each CABLE_COLORS as c}
          <button class={[(cableM.color === c) && 'on']} style="background:{c}" aria-label="Cable colour {c}" onclick={() => { setCableColor(cableM.id, c); }}></button>
        {/each}
      </div>
      <button class="mi" onclick={() => { removeCable(cableM.id); MENU.cable = null; }}>Delete cable <kbd>Del</kbd></button>
    </div>
  {/if}
  {#if MENU.module}
    <div class="popmenu" style="left:{Math.min(MENU.module.x, innerWidth - 190)}px;top:{MENU.module.y}px" role="menu" tabindex="-1" onpointerdown={(e) => e.stopPropagation()}>
      <button class="mi" onclick={() => { duplicateSelection(); MENU.module = null; }}>Duplicate <kbd>Ctrl+D</kbd></button>
      <button class="mi" onclick={() => { actions.copy(); MENU.module = null; }}>Copy <kbd>Ctrl+C</kbd></button>
      <button class="mi" onclick={() => { removeModules([...S.selection]); MENU.module = null; }}>Delete <kbd>Del</kbd></button>
    </div>
  {/if}

  {#if UI.recResult}
    <div class="recdlg" role="dialog" aria-label="Recording finished">
      <b>Recording ready</b>
      <span>{fmtT(UI.recResult.seconds)} · {(UI.recResult.size / 1048576).toFixed(1)} MB · peak {(20 * Math.log10(UI.recResult.peak + 1e-9)).toFixed(1)} dB</span>
      <audio controls src={UI.recResult.url}></audio>
      <div class="recbtns"><button class="primary" onclick={saveRecording}>Save WAV</button><button onclick={discardRecording}>Discard</button></div>
    </div>
  {/if}

  <div class="toasts" aria-live="polite">
    {#each UI.toasts as t (t.id)}
      <div class="toast {t.kind}" role="status">{t.msg}</div>
    {/each}
  </div>
</div>
