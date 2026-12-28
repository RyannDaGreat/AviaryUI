<script>
  import { onDestroy, untrack } from 'svelte';
  import Modal from './Modal.svelte';
  import EqEditor from './EqEditor.svelte';
  import { EFFECTS, defaultParams } from '../lib/dsp/effects.js';
  import { app, hasSel, applyEffect, closeDialog, processTracks, effectRange, activeTracks, captureNoiseProfile, noise, toast, rate, fmtTime } from '../lib/state.svelte.js';
  import { setLastEffect } from '../lib/commands.js';
  import * as AE from '../lib/audio.js';

  let { id: idProp } = $props();
  const id = untrack(() => idProp);
  const def = EFFECTS[id];
  let params = $state(defaultParams(id));
  let scope = $state(hasSel() ? 'sel' : 'all');
  let previewing = $state(false);
  let live = $state(false);
  let busyPrev = $state(false);
  let timer = 0;
  let token = 0;

  const rangeInfo = $derived.by(() => {
    const [s, e] = effectRange(scope === 'all' ? 'all' : 'auto');
    return fmtTime(s) + ' – ' + fmtTime(e) + '  (' + ((e - s) / rate()).toFixed(2) + ' s)';
  });

  function fmtVal(p, v) {
    if (p.type !== 'range') return '';
    const dec = p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0;
    return (+v).toFixed(dec) + (p.unit ? ' ' + p.unit : '');
  }

  async function preview() {
    const my = ++token;
    busyPrev = true;
    try {
      const withProfile = $state.snapshot(params);
      if (id === 'noisereduction') {
        if (!noise.profile) { toast('Capture a noise profile first (select the noise-only part, then press “Get noise profile”).', 'warn'); busyPrev = false; return; }
        withProfile.profile = noise.profile;
      }
      const range = effectRange(scope === 'all' ? 'all' : 'auto');
      const tracks = activeTracks();
      const res = await processTracks(id, withProfile, range, tracks, null, Math.round(rate() * 8));
      if (my !== token) return;
      if (!res.length) { toast('Nothing to preview in the selected tracks.', 'warn'); return; }
      const n = Math.max(...res.map((r) => r.out[0].length));
      const mixL = new Float32Array(n), mixR = new Float32Array(n);
      for (const r of res) {
        const t = app.project.tracks.find((x) => x.id === r.trackId);
        const g = Math.pow(10, ((t && t.gain) || 0) / 20) * 0.8;
        const L = r.out[0], R = r.out[1] || r.out[0];
        for (let i = 0; i < L.length; i++) { mixL[i] += L[i] * g; mixR[i] += R[i] * g; }
      }
      if (app.playing) { AE.stop(true); app.playing = false; }
      AE.playPreview([mixL, mixR], rate(), () => { previewing = false; });
      previewing = true;
    } catch (e) {
      toast('Preview failed: ' + e.message, 'error');
    } finally {
      if (my === token) busyPrev = false;
    }
  }
  function stopPreview() { token++; AE.stopPreview(); previewing = false; busyPrev = false; }
  function changed() {
    if (!live) return;
    clearTimeout(timer);
    timer = setTimeout(preview, 350);
  }
  onDestroy(() => { clearTimeout(timer); token++; AE.stopPreview(); });

  async function apply() {
    stopPreview();
    if (id === 'noisereduction') {
      if (!noise.profile) { toast('Capture a noise profile first.', 'warn'); return; }
    }
    const p = $state.snapshot(params);
    if (id === 'noisereduction') p.profile = noise.profile;
    setLastEffect(id, p);
    closeDialog();
    await applyEffect(id, p, scope === 'all' ? 'all' : 'auto');
  }

  async function getProfile() {
    stopPreview();
    const ok = await captureNoiseProfile();
    if (ok) { scope = 'all'; toast('Noise profile captured. Applying to the entire track now — or close and select a range.', 'ok'); }
  }
  function reset() { params = defaultParams(id); changed(); }
</script>

<Modal title={def.name} width={id === 'eq' ? 620 : 480} onclose={() => { stopPreview(); closeDialog(); }}>
  <p class="desc">{def.description}</p>
  {#if id === 'noisereduction'}
    <div class="np">
      <div><b>Step 1.</b> Select a stretch of audio that contains only the noise, then capture its profile.</div>
      <div class="row">
        <button class="btn" onclick={getProfile} disabled={!hasSel()}>Get noise profile from selection</button>
        <span class={["status", (app.hasProfile) && 'ok']}>{app.hasProfile ? '✓ ' + app.profileInfo : 'no profile yet'}</span>
      </div>
      <div><b>Step 2.</b> Choose “Entire tracks” (or select the audio to clean) and apply.</div>
    </div>
  {/if}
  <div class="grid">
    {#each def.params.filter((q) => !q.showIf || q.showIf.in.includes(params[q.showIf.key])) as p}
      {#if p.type === 'range'}
        <label for="p-{p.key}">{p.label}</label>
        <input id="p-{p.key}" type="range" min={p.min} max={p.max} step={p.step} bind:value={params[p.key]} oninput={changed} />
        <span class="v">{fmtVal(p, params[p.key])}</span>
      {:else if p.type === 'checkbox'}
        <label for="p-{p.key}">{p.label}</label>
        <input id="p-{p.key}" type="checkbox" bind:checked={params[p.key]} onchange={changed} />
        <span></span>
      {:else if p.type === 'select'}
        <label for="p-{p.key}">{p.label}</label>
        <select id="p-{p.key}" bind:value={params[p.key]} onchange={() => { if (id === 'filter' && p.key === 'mode') params.freq = { highpass: 80, lowpass: 8000, notch: 1000, hum: 60 }[params.mode]; changed(); }}>
          {#each p.options as o}<option value={o.value}>{o.label}</option>{/each}
        </select>
      {/if}
    {/each}
  </div>
  {#if id === 'eq'}
    <EqEditor bind:bands={params.bands} sr={rate()} onchange={changed} />
  {/if}
  <div class="scope">
    <label for="scope">Apply to</label>
    <select id="scope" bind:value={scope}>
      <option value="sel" disabled={!hasSel()}>Selection{hasSel() ? '' : ' (none)'}</option>
      <option value="all">Entire tracks</option>
    </select>
    <span class="range">{rangeInfo} · {activeTracks().length} track{activeTracks().length === 1 ? '' : 's'}</span>
  </div>
  {#snippet footer()}
    <label class="live" title="Re-render the preview whenever a control changes"><input type="checkbox" bind:checked={live} /> Live preview</label>
    <span class="grow"></span>
    <button class="btn" onclick={reset}>Reset</button>
    {#if previewing || busyPrev}
      <button class="btn" onclick={stopPreview}>{busyPrev ? 'Rendering…' : 'Stop preview'}</button>
    {:else}
      <button class="btn" onclick={preview}>▶ Preview</button>
    {/if}
    <button class="btn" onclick={() => { stopPreview(); closeDialog(); }}>Cancel</button>
    <button class="btn primary" onclick={apply}>Apply</button>
  {/snippet}
</Modal>

<style>
  .desc { margin: 0 0 12px; color: var(--muted); }
  .grid select { grid-column: 2 / span 2; min-width: 0; width: 100%; }
  .grid { display: grid; grid-template-columns: 150px minmax(0, 1fr) 84px; gap: 9px 12px; align-items: center; margin-bottom: 12px; }
  .grid label { color: var(--text); }
  .v { font-family: var(--mono); font-size: 12px; color: var(--accent); text-align: right; }
  .scope label { white-space: nowrap; }
  .scope { display: flex; align-items: center; gap: 10px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--line); }
  .range { color: var(--dim); font-size: 11.5px; font-family: var(--mono); }
  .np { background: #0b1a30; border: 1px solid var(--line2); border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 8px; color: var(--muted); }
  .np b { color: var(--text); }
  .np .row { display: flex; align-items: center; gap: 12px; }
  .status { color: var(--warm); font-size: 12px; }
  .status.ok { color: var(--mint); }
  .live { display: flex; align-items: center; gap: 6px; color: var(--muted); }
  .grow { flex: 1; }
</style>
