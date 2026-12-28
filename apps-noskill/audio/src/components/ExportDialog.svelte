<script>
  import { untrack } from 'svelte';
  import Modal from './Modal.svelte';
  import { app, closeDialog, hasSel, fmtTime } from '../lib/state.svelte.js';
  import { exportAudio, EXPORT_FORMATS } from '../lib/io.js';
  import { webCodecsOpusAvailable, mp3RateOk } from '../lib/codecs.js';
  import { pickRecorderMime } from '../lib/audio.js';

  let { scope: scopeProp = 'all' } = $props();
  const initScope = untrack(() => scopeProp);
  let format = $state('wav');
  let bits = $state(16);
  let kbps = $state(192);
  let sampleRate = $state(app.project.sampleRate);
  let channels = $state(2);
  let scope = $state(initScope === 'selection' && hasSel() ? 'selection' : 'all');
  let avoidClip = $state(true);
  let dither = $state(true);

  const fast = webCodecsOpusAvailable();
  const rec = pickRecorderMime();
  const oggPath = $derived(fast ? 'Encoded with WebCodecs Opus into a real .ogg file (faster than real time).' : rec ? 'This browser (or a non-secure page) has no WebCodecs: audio is encoded in real time with MediaRecorder as ' + (rec.includes('ogg') ? '.ogg' : '.webm') + ' — export takes as long as the audio.' : 'This browser cannot encode OGG/WebM.');
  const len = $derived.by(() => (scope === 'selection' ? app.sel.e - app.sel.s : Math.max(...app.project.tracks.flatMap((t) => t.clips.map((c) => c.start + c.len)), 0)));
  const est = $derived.by(() => {
    const sec = len / app.project.sampleRate;
    let bytes;
    if (format === 'wav') bytes = sec * sampleRate * channels * (bits / 8);
    else bytes = (sec * kbps * 1000) / 8;
    return (bytes / 1048576).toFixed(bytes > 1048576 * 10 ? 0 : 1) + ' MB';
  });

  async function go() {
    const opts = { format, bits, kbps: format === 'ogg' ? Math.min(kbps, 256) : kbps, sampleRate, channels, scope, avoidClip, dither };
    closeDialog();
    await exportAudio(opts);
  }
</script>

<Modal title="Export audio" width={480} onclose={closeDialog}>
  <div class="grid">
    <label for="ef">Format</label>
    <select id="ef" bind:value={format} onchange={() => { kbps = format === 'ogg' ? 128 : 192; }}>
      {#each Object.entries(EXPORT_FORMATS) as [k, f]}<option value={k}>{f.label}</option>{/each}
    </select>

    {#if format === 'wav'}
      <label for="eb">Bit depth</label>
      <select id="eb" bind:value={bits}>
        <option value={16}>16-bit PCM</option><option value={24}>24-bit PCM</option><option value={32}>32-bit float</option>
      </select>
    {:else}
      <label for="ek">Bitrate</label>
      <select id="ek" bind:value={kbps}>
        {#each (format === 'mp3' ? [96, 128, 160, 192, 256, 320] : [64, 96, 128, 160, 192, 256]) as k}<option value={k}>{k} kbps</option>{/each}
      </select>
    {/if}

    <label for="es">Sample rate</label>
    <select id="es" bind:value={sampleRate}>
      {#each [8000, 16000, 22050, 32000, 44100, 48000] as r}
        <option value={r} disabled={format === 'mp3' && !mp3RateOk(r)}>{r} Hz</option>
      {/each}
      {#if ![8000, 16000, 22050, 32000, 44100, 48000].includes(app.project.sampleRate)}<option value={app.project.sampleRate}>{app.project.sampleRate} Hz</option>{/if}
    </select>

    <label for="ec">Channels</label>
    <select id="ec" bind:value={channels}><option value={2}>Stereo</option><option value={1}>Mono</option></select>

    <label for="esc">Range</label>
    <select id="esc" bind:value={scope}>
      <option value="all">Entire project</option>
      <option value="selection" disabled={!hasSel()}>Selection {hasSel() ? '(' + fmtTime(app.sel.s) + ' – ' + fmtTime(app.sel.e) + ')' : '(none)'}</option>
    </select>
  </div>
  <div class="opts">
    <label><input type="checkbox" bind:checked={avoidClip} /> Scale down automatically if the mix would clip</label>
    {#if format === 'wav' && bits < 32}<label><input type="checkbox" bind:checked={dither} /> Dither when reducing bit depth</label>{/if}
  </div>
  {#if format === 'ogg'}<p class="note">{oggPath}</p>{/if}
  {#if format === 'mp3'}<p class="note">MP3 is encoded in the browser with lamejs (constant bitrate).</p>{/if}
  <p class="est">Mixes all unmuted tracks (honouring solo, gain and pan). Estimated size ≈ <b>{est}</b></p>
  {#snippet footer()}
    <span class="grow"></span>
    <button class="btn" onclick={closeDialog}>Cancel</button>
    <button class="btn primary" onclick={go} disabled={format === 'ogg' && !fast && !rec}>Export…</button>
  {/snippet}
</Modal>

<style>
  .grid { display: grid; grid-template-columns: 110px 1fr; gap: 10px 12px; align-items: center; }
  .opts { display: flex; flex-direction: column; gap: 6px; margin-top: 14px; color: var(--muted); }
  .opts label { display: flex; align-items: center; gap: 7px; }
  .note { color: var(--warm); font-size: 12px; margin: 10px 0 0; }
  .est { color: var(--dim); font-size: 12px; margin: 10px 0 0; }
  .est b { color: var(--text); }
  .grow { flex: 1; }
</style>
