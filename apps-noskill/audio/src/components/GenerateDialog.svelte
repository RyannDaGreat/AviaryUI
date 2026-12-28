<script>
  import { untrack } from 'svelte';
  import Modal from './Modal.svelte';
  import { app, closeDialog, generate, fmtTime } from '../lib/state.svelte.js';

  let { kind: kindProp } = $props();
  const kind = untrack(() => kindProp);
  let wave = $state('sine');
  let freq = $state(440);
  let ampDb = $state(-6);
  let duration = $state(kind === 'noise' ? 3 : kind === 'silence' ? 1 : 2);
  let color = $state('white');
  const titles = { tone: 'Generate tone', noise: 'Generate noise', silence: 'Generate silence' };

  function go() {
    generate(kind, { wave, freq: Math.max(10, Math.min(20000, +freq || 440)), ampDb, duration: Math.max(0.01, +duration || 1), color });
    closeDialog();
  }
</script>

<Modal title={titles[kind]} width={400} onclose={closeDialog}>
  <div class="grid">
    {#if kind === 'tone'}
      <label for="gw">Waveform</label>
      <select id="gw" bind:value={wave}><option value="sine">Sine</option><option value="square">Square</option><option value="saw">Sawtooth</option><option value="triangle">Triangle</option></select>
      <label for="gf">Frequency (Hz)</label>
      <input id="gf" type="number" min="10" max="20000" bind:value={freq} />
    {/if}
    {#if kind === 'noise'}
      <label for="gc">Colour</label>
      <select id="gc" bind:value={color}><option value="white">White</option><option value="pink">Pink</option><option value="brown">Brown</option></select>
    {/if}
    {#if kind !== 'silence'}
      <label for="ga">Amplitude (dB)</label>
      <input id="ga" type="number" min="-60" max="0" step="1" bind:value={ampDb} />
    {/if}
    <label for="gd">Duration (s)</label>
    <input id="gd" type="number" min="0.01" max="600" step="0.1" bind:value={duration} />
  </div>
  <p class="hint">
    {#if kind === 'silence'}Silence is inserted into the selected track(s) at {fmtTime(app.sel.s)}, shifting later audio.{:else}A new track is created at {fmtTime(app.sel.s)}.{/if}
  </p>
  {#snippet footer()}
    <span class="grow"></span>
    <button class="btn" onclick={closeDialog}>Cancel</button>
    <button class="btn primary" onclick={go}>Generate</button>
  {/snippet}
</Modal>

<style>
  .grid { display: grid; grid-template-columns: 130px 1fr; gap: 10px 12px; align-items: center; }
  .hint { color: var(--dim); font-size: 12px; margin: 12px 0 0; }
  .grow { flex: 1; }
</style>
