<script>
  import { UI, hasAutosave } from '../lib/store.svelte.js';
  import { actions } from '../lib/actions.js';
  import { DEMOS } from '../lib/demos.js';
  import Logo from './Logo.svelte';
  const secure = typeof window !== 'undefined' && window.isSecureContext;
  const hasWorklet = typeof AudioWorkletNode !== 'undefined' && secure;
  const resume = hasAutosave();
</script>

<div class="start" role="dialog" aria-label="Welcome">
  <div class="aurora"></div>
  <a class="suite startsuite" href="../../" title="Back to the Penguin Suite hub">Penguin Suite</a>
  <div class="startinner">
    <div class="hero">
      <Logo size={86} />
      <div>
        <h1>Penguin <span>Modular</span></h1>
        <p>A patch-cable synthesizer in your browser. Pick a demo, then grab the knobs — drag a jack to a jack to re-patch.</p>
      </div>
    </div>

    {#if !secure}
      <div class="notice warn" role="alert">
        <b>Plain-http page detected.</b> Browsers only expose AudioWorklet, MIDI and the file-picker API on https or localhost.
        Penguin Modular still works: the same DSP runs on the main thread (compatibility mode) and saving uses a download link. For the best audio, open it via https or http://localhost.
      </div>
    {/if}

    <div class="cards">
      {#each DEMOS as d, i}
        <button class="card" style="--h:{d.hue}" onclick={() => actions.loadDemo(d.id)} data-demo={d.id}>
          <span class="cnum">{String(i + 1).padStart(2, '0')}</span>
          <span class="ctitle">{d.name}</span>
          <span class="cblurb">{d.blurb}</span>
          <span class="ctags">{#each d.tags as t}<i>{t}</i>{/each}</span>
          <span class="cplay">▶ Play</span>
        </button>
      {/each}
    </div>

    <div class="startrow">
      <button class="sbtn2" onclick={actions.newPatch}>Empty rack</button>
      <button class="sbtn2" onclick={actions.open}>Open patch…</button>
      {#if resume}<button class="sbtn2" onclick={actions.resume}>Resume last session</button>{/if}
      <button class="sbtn2 ghost" onclick={() => { UI.start = false; }}>Look around without sound</button>
    </div>
    <p class="fine">Sound starts when you pick a demo (browsers require a click). Tip: press <kbd>F1</kbd> any time for shortcuts. {hasWorklet ? '' : ''}</p>
    {#if UI.audioError}<div class="notice err" role="alert">{UI.audioError}</div>{/if}
  </div>
</div>
