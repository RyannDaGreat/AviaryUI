<script>
  import { onDestroy } from 'svelte';
  import { S, env, toast } from '../lib/store.svelte.js';
  import { player } from '../lib/engine.js';
  import { exportWebCodecs, exportRealtime, exportSize, EXPORT_PRESETS, exportRange, webcodecsAvailable, pickRecorderMime } from '../lib/export.js';
  import { download, safeName, fmtBytes, fmtDur } from '../lib/util.js';
  import Icon from './Icon.svelte';

  let format = $state('mp4');
  let preset = $state('project');
  let fps = $state(S.project.fps);
  let quality = $state('med');
  let rangeMode = $state(S.project.inPoint != null || S.project.outPoint != null ? 'range' : 'all');
  let audio = $state(true);
  let forceRealtime = $state(false);
  let state_ = $state('setup'); // setup | running | done | error
  let prog = $state({ phase: '', frac: 0, frame: 0, total: 0, fps: 0, eta: 0 });
  let result = $state(null);
  let errMsg = $state('');
  let previewUrl = $state('');
  let ctrl = null;
  let pcv = $state();

  const wc = webcodecsAvailable();
  const method = $derived(wc && !forceRealtime ? 'wc' : 'mr');
  const size = $derived(exportSize(S.project, preset));
  const rng = $derived(rangeMode === 'range' ? exportRange(S.project) : [0, Math.max(0.1, S.project.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0))]);
  const dur = $derived(Math.max(0, rng[1] - rng[0]));
  const bpp = { low: 0.05, med: 0.09, high: 0.16 };
  const bitrate = $derived(Math.round(Math.min(40e6, Math.max(500e3, size[0] * size[1] * fps * bpp[quality]))));
  const estSize = $derived((bitrate * dur) / 8);
  const empty = $derived(S.project.clips.length === 0 || dur <= 0);

  async function start() {
    player.pause();
    state_ = 'running';
    errMsg = '';
    result = null;
    ctrl = new AbortController();
    prog = { phase: 'Preparing…', frac: 0, frame: 0, total: Math.round(dur * fps), fps: 0, eta: 0 };
    const o = { format, width: size[0], height: size[1], fps, start: rng[0], end: rng[1], bitrate, audio };
    const onProgress = (p) => {
      prog = { ...prog, ...p, canvas: undefined };
      if (p.canvas && pcv) {
        const g = pcv.getContext('2d');
        g.drawImage(p.canvas, 0, 0, pcv.width, pcv.height);
      }
    };
    try {
      const proj = JSON.parse(JSON.stringify(S.project));
      const r = method === 'wc' ? await exportWebCodecs(proj, o, onProgress, ctrl.signal) : await exportRealtime(proj, o, onProgress, ctrl.signal);
      result = r;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(r.blob);
      state_ = 'done';
      window.__lastExport = { size: r.blob.size, mime: r.mime, method: r.method, codec: r.codec, hasAudio: r.hasAudio };
    } catch (e) {
      console.error(e);
      if (ctrl && ctrl.signal.aborted) { state_ = 'setup'; toast('Export cancelled', 'info'); }
      else { errMsg = e.message || String(e); state_ = 'error'; }
    }
  }
  function cancel() { if (ctrl) ctrl.abort(); }
  async function save() {
    const name = safeName(S.project.name) + '.' + result.ext;
    if (env.fsa && window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Video', accept: { [result.mime]: ['.' + result.ext] } }] });
        const w = await h.createWritable();
        await w.write(result.blob);
        await w.close();
        toast('Saved ' + h.name, 'ok');
        return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    download(result.blob, name);
    toast('Downloading ' + name, 'ok');
  }
  onDestroy(() => { if (ctrl && state_ === 'running') ctrl.abort(); if (previewUrl) URL.revokeObjectURL(previewUrl); });
  const mrMime = $derived(typeof MediaRecorder !== 'undefined' ? pickRecorderMime(format) : null);
</script>

<div class="dlg">
  <div class="hd"><b><Icon name="export" size={15} /> Export video</b>
    <button class="icon ghost" aria-label="Close" disabled={state_ === 'running'} onclick={() => (S.dialog = null)}><Icon name="close" /></button></div>

  {#if state_ === 'setup' || state_ === 'error'}
    <div class="bd">
      <div class="grid">
        <label>Format
          <select bind:value={format}><option value="mp4">MP4 (H.264 + AAC)</option><option value="webm">WebM (VP9 + Opus)</option></select></label>
        <label>Resolution
          <select bind:value={preset}>{#each EXPORT_PRESETS as p}<option value={p.id}>{p.label}{p.id === 'project' ? ` (${S.project.width}×${S.project.height})` : ''}</option>{/each}</select></label>
        <label>Frame rate
          <select bind:value={fps}>{#each [...new Set([24, 25, 30, 50, 60, S.project.fps])].sort((a, b) => a - b) as f}<option value={f}>{f} fps</option>{/each}</select></label>
        <label>Quality
          <select bind:value={quality}><option value="low">Small file</option><option value="med">Balanced</option><option value="high">High quality</option></select></label>
        <label>Range
          <select bind:value={rangeMode}><option value="all">Whole timeline</option><option value="range" disabled={S.project.inPoint == null && S.project.outPoint == null}>In → Out points</option></select></label>
        <label class="chk"><input type="checkbox" bind:checked={audio} /> Include audio</label>
      </div>
      <div class="sum mono">{size[0]}×{size[1]} · {fps} fps · {fmtDur(dur)} · ≈ {fmtBytes(estSize)} · {(bitrate / 1e6).toFixed(1)} Mbit/s</div>

      <div class={['method', { warn: method === 'mr' }]}>
        {#if method === 'wc'}
          <Icon name="check" size={14} />
          <div><b>WebCodecs</b> — frames are rendered offline, faster than real time, straight into a {format.toUpperCase()} file.
            {#if format === 'mp4'}<span class="dim">If H.264 isn't available in this browser it falls back to WebM automatically.</span>{/if}</div>
        {:else}
          <Icon name="help" size={14} />
          <div>
            <b>Real-time capture (MediaRecorder fallback).</b>
            {#if !wc && !env.secure}WebCodecs needs a secure context, and this page was opened over plain <code>http</code> ({location.host}). Serve it via <b>https://</b> or <b>http://localhost</b> for fast offline export.
            {:else if !wc}This browser has no WebCodecs video encoder.
            {:else}Forced by the option below.{/if}
            The timeline will play through once while recording, so it takes as long as the video — keep this tab in front.
            {#if mrMime}<span class="dim"> Output: {mrMime.split(';')[0]}.</span>{:else}<span class="err"> No MediaRecorder format available in this browser.</span>{/if}
          </div>
        {/if}
      </div>
      {#if wc}<label class="chk small"><input type="checkbox" bind:checked={forceRealtime} /> Force real-time MediaRecorder capture (testing)</label>{/if}
      {#if state_ === 'error'}<div class="errbox" role="alert"><b>Export failed.</b> {errMsg}</div>{/if}
      {#if empty}<div class="errbox">The timeline is empty — add some clips first.</div>{/if}
    </div>
    <div class="ft">
      <button onclick={() => (S.dialog = null)}>Close</button>
      <button class="primary" disabled={empty || (method === 'mr' && !mrMime)} onclick={start}><Icon name="export" size={13} /> Start export</button>
    </div>
  {:else if state_ === 'running'}
    <div class="bd run">
      <canvas bind:this={pcv} width="320" height="180" class="pc"></canvas>
      <div class="phase">{prog.phase}</div>
      <div class="bar"><div class="fill" style="width:{Math.round(prog.frac * 100)}%"></div></div>
      <div class="mono dim stats">{Math.round(prog.frac * 100)}% · frame {prog.frame}/{prog.total}{#if method === 'wc' && prog.fps} · {prog.fps.toFixed(1)} fps{/if}{#if prog.eta} · ~{Math.ceil(prog.eta)}s left{/if}</div>
    </div>
    <div class="ft"><button class="danger" onclick={cancel}>Cancel</button></div>
  {:else if state_ === 'done' && result}
    <div class="bd">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={previewUrl} controls class="rv"></video>
      <div class="sum mono">{result.ext.toUpperCase()} · {fmtBytes(result.blob.size)} · {result.method} · {result.codec}{result.hasAudio ? ' · with audio' : ' · no audio'}</div>
      {#each result.warnings as w}<div class="method warn"><Icon name="help" size={14} /><div>{w}</div></div>{/each}
    </div>
    <div class="ft">
      <button onclick={() => { state_ = 'setup'; }}>Back</button>
      <button class="primary" onclick={save}><Icon name="save" size={13} /> Save {result.ext.toUpperCase()}…</button>
    </div>
  {/if}
</div>

<style>
  .dlg { width: 600px; max-width: 94vw; background: var(--bg2); border: 1px solid var(--line2); border-radius: 10px; box-shadow: 0 20px 60px #000c; overflow: hidden; }
  .hd { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  .hd b { display: flex; gap: 7px; align-items: center; }
  .bd { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
  label { display: flex; flex-direction: column; gap: 3px; color: var(--dim); font-size: 11px; }
  label select { color: var(--text); font-size: 12px; padding: 4px; }
  label.chk { flex-direction: row; align-items: center; gap: 6px; color: var(--text); font-size: 12px; align-self: end; }
  label.small { font-size: 11px; color: var(--dim); }
  .sum { font-size: 11.5px; color: var(--accent); background: var(--bg0); padding: 6px 9px; border-radius: 6px; }
  .method { display: flex; gap: 9px; padding: 9px 11px; border-radius: 7px; background: #12301f; border: 1px solid #1f6b43; line-height: 1.45; color: var(--text); font-size: 11.5px; }
  .method.warn { background: #33280f; border-color: #8a6a1c; }
  .method :global(svg) { margin-top: 2px; }
  code { font: 11px var(--mono); background: var(--bg0); padding: 0 4px; border-radius: 3px; }
  .errbox { padding: 8px 10px; background: #3a1620; border: 1px solid var(--danger); border-radius: 6px; color: #ffc0c9; }
  .err { color: #ffc0c9; }
  .ft { display: flex; justify-content: flex-end; gap: 8px; padding: 0 14px 14px; }
  .run { align-items: center; }
  .pc { width: 320px; height: 180px; background: #000; border-radius: 6px; border: 1px solid var(--line2); }
  .phase { font-weight: 600; }
  .bar { width: 100%; height: 10px; background: var(--bg0); border-radius: 5px; overflow: hidden; border: 1px solid var(--line2); }
  .fill { height: 100%; background: linear-gradient(90deg, #2b9ccc, #5ad1ff); transition: width 120ms; }
  .stats { font-size: 11px; }
  .rv { width: 100%; max-height: 320px; background: #000; border-radius: 6px; }
</style>
