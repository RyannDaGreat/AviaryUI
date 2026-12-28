<script>
  import Icon from './Icon.svelte';
  import { app, setSetting, runRecognition, cancelRecognition, saveSession, pickSession, downloadExport, renameSpeakerEverywhere, warmUp } from '../lib/store.svelte.js';
  import { LANG_LIST, langName } from '../lib/languages.js';
  import { groupParas } from '../lib/transcript.js';

  const speakers = $derived([...new Set(app.words.filter((w) => w.b && w.spk).map((w) => w.spk))]);
  const chars = $derived(app.words.reduce((n, w) => n + w.t.length + 1, 0));
  const running = $derived(!!app.job && app.job.phase !== 'done' && app.job.phase !== 'error');
  const langProbs = $derived((app.doc.langs || []).slice(0, 4));
  const devLabel = (d) => (d === 'webgpu' ? 'WebGPU' : d === 'wasm' ? 'WASM (CPU)' : '—');
</script>

<aside class="side" aria-label="Recognition settings and tools">
  <section class="card box">
    <h3>Recognition</h3>
    <label class="f">
      <span>Language</span>
      <select value={app.settings.language} onchange={(e) => setSetting('language', e.currentTarget.value)} data-testid="lang-select">
        <option value="auto">Auto-detect</option>
        {#each LANG_LIST as l}<option value={l.code}>{l.name}</option>{/each}
      </select>
    </label>
    {#if app.doc.language}
      <div class="detected" data-testid="detected">
        <span class="chip good">Detected: {langName(app.doc.language)}{langProbs[0] ? ` · ${Math.round(langProbs[0].p * 100)}%` : ''}</span>
        {#each langProbs.slice(1).filter((l) => l.p > 0.01) as l}<span class="chip">{langName(l.code)} {Math.round(l.p * 100)}%</span>{/each}
      </div>
    {/if}
    <label class="f">
      <span>Model</span>
      <select value={app.settings.model} onchange={(e) => setSetting('model', e.currentTarget.value)} data-testid="model-select">
        <option value="tiny">Tiny · 39M · fastest</option>
        <option value="base">Base · 74M · more accurate</option>
      </select>
    </label>
    <label class="f">
      <span>Engine</span>
      <select value={app.settings.devicePref} onchange={(e) => setSetting('devicePref', e.currentTarget.value)} data-testid="engine-select">
        <option value="auto">Auto (WebGPU → WASM)</option>
        <option value="wasm">WASM only (CPU)</option>
      </select>
    </label>
    <label class="chk"><input type="checkbox" checked={app.settings.task === 'translate'} onchange={(e) => setSetting('task', e.currentTarget.checked ? 'translate' : 'transcribe')} data-testid="translate-chk" /> Translate to English</label>
    <label class="chk"><input type="checkbox" checked={app.settings.autoRun} onchange={(e) => setSetting('autoRun', e.currentTarget.checked)} /> Transcribe files as soon as they open</label>

    {#if running}
      <button class="btn danger" onclick={cancelRecognition}><Icon name="stop" size={14} />Cancel recognition</button>
    {:else}
      <button class="btn primary" onclick={runRecognition} disabled={!app.hasPcm} title="Re-run recognition on the audio (Ctrl+Enter)" data-testid="rerun-btn">
        <Icon name="refresh" size={15} />{app.words.length ? 'Re-run recognition' : 'Transcribe'}
      </button>
    {/if}
    {#if app.words.length && app.hasPcm && !running}<p class="note muted">Re-running replaces the transcript; <kbd>Ctrl</kbd>+<kbd>Z</kbd> brings the old one back.</p>{/if}
    <p class="engine muted" data-testid="engine-status">
      {#if app.engine.ready}Engine ready: Whisper {app.engine.model} on <b>{devLabel(app.engine.device)}</b>.
      {:else}Model loads on first use (<button class="link" onclick={warmUp}>load now</button>).{/if}
      {#if app.engine.note && app.engine.device === 'wasm' && app.env.webgpu === false}<br />{app.engine.note}{:else if app.engine.note && app.engine.ready && app.engine.device === 'wasm' && app.settings.devicePref !== 'wasm'}<br />{app.engine.note}{/if}
    </p>
  </section>

  {#if speakers.length}
    <section class="card box">
      <h3>Speakers</h3>
      {#each speakers as s (s)}
        <label class="f spkrow">
          <span class="dotc"></span>
          <input type="text" value={s} onchange={(e) => renameSpeakerEverywhere(s, e.currentTarget.value.trim())} aria-label="Rename speaker {s}" />
        </label>
      {/each}
      <p class="note muted">Rename a speaker everywhere at once. Click a label in the transcript to change one paragraph.</p>
    </section>
  {/if}

  <section class="card box">
    <h3>Session</h3>
    <div class="row">
      <button class="btn" onclick={() => saveSession()} disabled={!app.hasDoc}><Icon name="save" size={15} />Save</button>
      <button class="btn" onclick={pickSession}><Icon name="load" size={15} />Load</button>
    </div>
    <label class="chk" title="Include the audio in the session file so it reopens with playback"><input type="checkbox" checked={app.settings.embedAudio} onchange={(e) => setSetting('embedAudio', e.currentTarget.checked)} data-testid="embed-chk" /> Embed audio in the session file</label>
    <p class="note muted">
      {#if app.env.fsaSave}Uses your system “Save as” dialog.{:else}Your browser downloads the file; load it again with “Load”.{/if}
      {#if app.lastSaved}<br />Last: <b>{app.lastSaved}</b>{/if}
    </p>
  </section>

  <section class="card box">
    <h3>Export</h3>
    <div class="grid2">
      <button class="btn" onclick={() => downloadExport('srt')} disabled={!app.words.length} data-testid="exp-srt">SRT</button>
      <button class="btn" onclick={() => downloadExport('vtt')} disabled={!app.words.length} data-testid="exp-vtt">VTT</button>
      <button class="btn" onclick={() => downloadExport('txt')} disabled={!app.words.length} data-testid="exp-txt">TXT</button>
      <button class="btn" onclick={() => downloadExport('json')} disabled={!app.words.length} data-testid="exp-json">JSON</button>
    </div>
    <button class="btn ghost sm" onclick={() => (app.dialog = 'export')} disabled={!app.words.length}>Preview &amp; options…</button>
  </section>

  <section class="card box info">
    <h3>This recording</h3>
    <dl>
      <dt>Words</dt><dd>{app.words.length}</dd>
      <dt>Characters</dt><dd>{chars}</dd>
      <dt>Paragraphs</dt><dd>{groupParas(app.words).length}</dd>
      <dt>Language</dt><dd>{app.doc.language ? langName(app.doc.language) : '—'}</dd>
      <dt>Model</dt><dd>{app.doc.model ? 'Whisper ' + app.doc.model : '—'}</dd>
      <dt>Source</dt><dd>{app.doc.kind === 'demo' ? 'Built-in demo' : app.doc.kind === 'mic' ? 'Microphone' : app.doc.name || '—'}</dd>
    </dl>
  </section>
</aside>

<style>
  .side { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; padding-right: 2px; min-height: 0; }
  .box { padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; }
  h3 { margin: 0 0 2px; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
  .f { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--muted); }
  .f select, .f input { color: var(--text); font-size: 14px; }
  .chk { display: flex; gap: 8px; align-items: center; font-size: 13px; }
  .detected { display: flex; flex-wrap: wrap; gap: 5px; }
  .note { margin: 0; font-size: 12px; }
  .engine { margin: 0; font-size: 12px; }
  .link { background: none; border: 0; color: var(--ice); padding: 0; text-decoration: underline; font-size: inherit; }
  .row { display: flex; gap: 8px; }
  .row .btn { flex: 1; justify-content: center; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grid2 .btn { justify-content: center; font-weight: 600; }
  .spkrow { flex-direction: row; align-items: center; gap: 8px; }
  .spkrow input { flex: 1; }
  .dotc { width: 10px; height: 10px; border-radius: 50%; background: var(--aurora2); flex: none; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 0; font-size: 13px; }
  dt { color: var(--muted); } dd { margin: 0; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
