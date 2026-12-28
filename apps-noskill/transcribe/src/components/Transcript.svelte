<script>
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import FindBar from './FindBar.svelte';
  import Word from './Word.svelte';
  import {
    app, seek, startEdit, deleteSelected, toggleParaBreak,
    insertAfterSelected, setSpeakerName, cancelRecognition, dismissJob, runRecognition,
  } from '../lib/store.svelte.js';
  import { groupParas, fmtClock } from '../lib/transcript.js';

  let scroller = $state();
  let lastUserScroll = 0;
  let speakerEdit = $state(-1);

  const paras = $derived(groupParas(app.words));
  const matchMap = $derived.by(() => {
    const m = new Map();
    const ms = app.findResult.matches;
    ms.forEach((x, k) => {
      for (let i = x.i0; i <= x.i1; i++) m.set(i, k === app.find.idx ? 'cur' : 'm');
    });
    return m;
  });
  const speakers = $derived([...new Set(app.words.filter((w) => w.b && w.spk).map((w) => w.spk))]);
  const running = $derived(app.job && app.job.phase !== 'done');

  const refocus = () => scroller?.focus({ preventScroll: true });

  // --- speakers
  function speakerKey(e, from) {
    if (e.key === 'Enter') { setSpeakerName(from, e.currentTarget.value.trim()); speakerEdit = -1; }
    else if (e.key === 'Escape') speakerEdit = -1;
  }
  function speakerBlur(e, from) {
    if (speakerEdit === from) { setSpeakerName(from, e.currentTarget.value.trim()); speakerEdit = -1; }
  }
  function speakerFocus(node) { node.focus(); node.select(); }

  // --- follow playback
  function userScrolled() { lastUserScroll = performance.now(); }
  $effect(() => {
    const i = app.active;
    if (i < 0 || !scroller || !app.settings.follow) return;
    if (performance.now() - lastUserScroll < 2500 && app.playing) return;
    tick().then(() => {
      const el = scroller?.querySelector(`[data-i="${i}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      if (r.top < s.top + s.height * 0.18 || r.bottom > s.top + s.height * 0.72) {
        scroller.scrollTo({ top: scroller.scrollTop + (r.top - s.top) - s.height * 0.35, behavior: 'smooth' });
      }
    });
  });
  // keep the newest words in view while recognition streams in
  $effect(() => {
    const n = app.words.length;
    if (running && scroller && n) tick().then(() => scroller && (scroller.scrollTop = scroller.scrollHeight));
  });
  // bring the current find match into view
  $effect(() => {
    const k = app.find.idx;
    const m = app.findResult.matches[k];
    if (!m || !scroller || !app.find.open) return;
    tick().then(() => scroller?.querySelector(`[data-i="${m.i0}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  });

  const job = $derived(app.job);
  const pct = $derived(job && job.duration ? Math.min(1, job.audioDone / job.duration) : 0);
  const eta = $derived.by(() => {
    if (!job || !job.audioDone || !job.elapsed) return '';
    const speed = job.audioDone / job.elapsed;
    const left = (job.duration - job.audioDone) / speed;
    return `${speed.toFixed(1)}× real time · about ${Math.max(1, Math.round(left))} s left`;
  });
  const mb = (n) => (n / 1048576).toFixed(0);
</script>

<section class="tr card" aria-label="Transcript">
  <div class="head">
    <input
      class="title"
      type="text"
      value={app.doc.title}
      oninput={(e) => { app.doc.title = e.currentTarget.value; app.dirty = true; }}
      aria-label="Transcript title"
      data-testid="title-input"
    />
    <div class="acts">
      <button class="btn sm" onclick={() => startEdit()} disabled={app.sel < 0 || !!running} title="Edit the selected word (Enter or F2)" data-testid="edit-word"><Icon name="edit" size={14} />Edit</button>
      <button class="btn sm" onclick={insertAfterSelected} disabled={!!running || !app.words.length} title="Insert a word after the selection (Insert)" data-testid="insert-word"><Icon name="plus" size={14} />Word</button>
      <button class="btn sm" onclick={() => toggleParaBreak()} disabled={app.sel < 0 || !!running} title="Start / merge paragraph at the selected word (Ctrl+Enter)" data-testid="para-break"><Icon name="para" size={14} />Paragraph</button>
      <button class="btn sm" onclick={deleteSelected} disabled={app.sel < 0 || !!running} title="Delete the selected word (Delete)" data-testid="delete-word"><Icon name="trash" size={14} />Delete</button>
    </div>
  </div>

  {#if app.find.open}<FindBar />{/if}

  {#if job && job.phase !== 'done'}
    <div class={['job', job.phase === 'error' && 'err']} role="status" data-testid="job-banner">
      {#if job.phase === 'error'}
        <Icon name="close" /> <span><b>Recognition failed.</b> {job.error}</span>
        <button class="btn sm" onclick={dismissJob}>Dismiss</button>
      {:else}
        <div class="jt">
          <b>
            {#if job.phase === 'loading'}Loading the speech model ({job.device ? (job.device === 'webgpu' ? 'WebGPU' : 'WASM') : 'starting'})…
            {:else if job.phase === 'detect'}Detecting language…
            {:else}Transcribing — part {Math.min(job.count, job.index + 1)} of {job.count || 1}{/if}
          </b>
          <span class="muted">
            {#if job.phase === 'loading'}
              {job.total ? `${mb(job.loaded)} / ${mb(job.total)} MB` : 'preparing engine'}
            {:else}{eta}{/if}
          </span>
        </div>
        <div class="bar"><i style="width:{(job.phase === 'loading' ? job.pct : pct) * 100}%"></i></div>
        <button class="btn sm danger" onclick={cancelRecognition} data-testid="cancel-job"><Icon name="stop" size={12} />Cancel</button>
      {/if}
    </div>
  {/if}

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroll" bind:this={scroller} tabindex="0" role="document" aria-label="Transcript text" onwheel={userScrolled} ontouchmove={userScrolled} data-testid="transcript">
    {#if !app.words.length}
      <div class="empty">
        {#if running}
          <div class="listen"><i></i><i></i><i></i><i></i><i></i></div>
          <p><b>Listening…</b><br /><span class="muted">Words will appear here as soon as the first part is ready.</span></p>
        {:else}
          <p><b>No words yet.</b><br /><span class="muted">Run recognition to transcribe this audio.</span></p>
          {#if app.hasPcm}<button class="btn primary" onclick={runRecognition}>Transcribe</button>{/if}
        {/if}
      </div>
    {/if}
    {#each paras as p (app.words[p.from].id)}
      <div class="para" data-from={p.from}>
        <div class="gutter">
          <button class="ts" onclick={() => seek(p.s)} title="Jump to {fmtClock(p.s, true)}">{fmtClock(p.s)}</button>
          {#if speakerEdit === p.from}
            <input class="spkin" type="text" list="spk-list" value={p.spk} {@attach speakerFocus} onkeydown={(e) => speakerKey(e, p.from)} onblur={(e) => speakerBlur(e, p.from)} placeholder="Speaker" aria-label="Speaker name" />
          {:else}
            <button class={['spk', !p.spk && 'unset']} onclick={() => (speakerEdit = p.from)} title="Set the speaker for this paragraph">{p.spk || '+ speaker'}</button>
          {/if}
        </div>
        <p class="text" lang={app.doc.language || undefined}>
          {#each { length: p.to - p.from } as _, k (app.words[p.from + k].id)}<Word i={p.from + k} matchState={matchMap.get(p.from + k) || ''} {refocus} />{' '}{/each}
        </p>
      </div>
    {/each}
    {#if running && job && job.stream}
      <div class="stream" aria-live="polite"><i class="dot"></i><span class="muted">hearing:</span> {job.stream}</div>
    {/if}
    <datalist id="spk-list">{#each speakers as s}<option value={s}></option>{/each}</datalist>
  </div>
  <div class="status muted">
    <span>{app.words.length} words{paras.length > 1 ? ` · ${paras.length} paragraphs` : ''}</span>
    <span class="hint">Click a word to seek · double-click or <kbd>Enter</kbd> to edit · <kbd>Space</kbd> inside the editor splits a word · <kbd>Backspace</kbd> at the start merges</span>
  </div>
</section>

<style>
  .tr { display: flex; flex-direction: column; min-height: 0; flex: 1; overflow: hidden; }
  .head { display: flex; gap: 10px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .title { flex: 1; min-width: 160px; font-size: 18px; font-weight: 650; background: transparent; border: 1px solid transparent; padding: 4px 8px; }
  .title:hover { border-color: var(--line); }
  .title:focus { background: var(--bg2); }
  .acts { display: flex; gap: 6px; flex-wrap: wrap; }
  .scroll { flex: 1; overflow-y: auto; padding: 14px 18px 40px; outline: none; scroll-padding: 80px; position: relative; }
  .para { display: grid; grid-template-columns: 108px 1fr; gap: 12px; padding: 7px 0; border-bottom: 1px dashed color-mix(in srgb, var(--line) 55%, transparent); }
  .gutter { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding-top: 3px; }
  .ts { font-family: var(--mono); font-size: 12px; color: var(--muted); background: none; border: 0; padding: 0 2px; }
  .ts:hover { color: var(--ice); text-decoration: underline; }
  .spk { font-size: 11.5px; font-weight: 650; padding: 1px 8px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--aurora2) 60%, var(--line)); background: color-mix(in srgb, var(--aurora2) 20%, transparent); color: var(--text); max-width: 104px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .spk.unset { opacity: 0; border-style: dashed; background: none; color: var(--muted); font-weight: 400; }
  .para:hover .spk.unset, .spk.unset:focus-visible { opacity: .8; }
  .spkin { width: 100px; padding: 2px 6px; font-size: 12px; }
  .text { margin: 0; font-family: var(--serif); font-size: 19px; line-height: 1.85; }
  .job { display: flex; align-items: center; gap: 14px; padding: 10px 14px; background: linear-gradient(90deg, color-mix(in srgb, var(--aurora) 14%, var(--panel)), var(--panel)); border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .job.err { background: color-mix(in srgb, var(--danger) 16%, var(--panel)); }
  .jt { display: flex; flex-direction: column; min-width: 240px; font-size: 13.5px; }
  .bar { flex: 1; min-width: 120px; height: 8px; border-radius: 99px; background: var(--bg); overflow: hidden; border: 1px solid var(--line); }
  .bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--aurora), var(--ice)); transition: width .35s; border-radius: 99px; }
  .stream { margin: 14px 0 0 120px; font-family: var(--serif); font-size: 17px; color: var(--text); opacity: .9; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--beak); margin-right: 8px; animation: blink 1s infinite; }
  @keyframes blink { 50% { opacity: .2; } }
  .empty { text-align: center; padding: 60px 20px; }
  .listen { display: inline-flex; gap: 5px; align-items: center; height: 40px; margin-bottom: 8px; }
  .listen i { width: 6px; height: 12px; border-radius: 4px; background: var(--aurora); animation: eq 1s ease-in-out infinite; }
  .listen i:nth-child(2) { animation-delay: .15s; } .listen i:nth-child(3) { animation-delay: .3s; } .listen i:nth-child(4) { animation-delay: .45s; } .listen i:nth-child(5) { animation-delay: .6s; }
  @keyframes eq { 50% { height: 36px; } }
  .status { display: flex; justify-content: space-between; gap: 14px; padding: 6px 14px; border-top: 1px solid var(--line); font-size: 12px; flex-wrap: wrap; }
  @media (max-width: 700px) { .para { grid-template-columns: 1fr; gap: 2px; } .gutter { flex-direction: row; align-items: center; } .hint { display: none; } .stream { margin-left: 0; } }
</style>
