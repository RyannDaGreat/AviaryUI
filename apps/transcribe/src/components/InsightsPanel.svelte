<!--
  InsightsPanel: the side pane beside the transcript. What Whisper heard (language odds), how the last run went
  (speed against real time), the microphone level while recording, where the model runs, and the recording's source
  and licence.
-->
<script>
  import {app} from "../lib/app.svelte.js";
  import {languageName} from "../lib/languages.js";
  import {formatClock} from "../lib/transcript.js";
  import {formatBytes} from "../lib/format.js";

  const TOP_LANGUAGES = 5;  // the odds below the fifth guess are noise
  const PERCENT = 100;

  const languages = $derived(app.detected.slice(0, TOP_LANGUAGES));
  const chunks = $derived(app.job && !app.job.live ? app.job.chunks : []);
  const run = $derived(app.lastRun);
  const demo = $derived(app.media?.demo);
</script>

<aside class="insights" aria-label="Insights">
  <section>
    <h3 class="label">Language</h3>
    {#if languages.length}
      <ul class="odds">
        {#each languages as [code, probability] (code)}
          <li><span class="name">{languageName(code)}</span><span class="bar"><span style:--share={probability}></span></span><span class="value">{(probability * PERCENT).toFixed(probability < 0.1 ? 1 : 0)}%</span></li>
        {/each}
      </ul>
    {:else}
      <p class="note">{app.language === "auto" ? "Detected from the first speech when you transcribe." : `Set to ${languageName(app.language)}.`}</p>
    {/if}
  </section>

  {#if chunks.length}
    <section>
      <h3 class="label">Progress</h3>
      <div class="chunks" role="progressbar" aria-label="Transcription progress" aria-valuemin="0" aria-valuemax={chunks.length} aria-valuenow={chunks.filter(chunk => chunk.state === "done").length}>
        {#each chunks as chunk, index (index)}<span class="chunk {chunk.state}" class:silent={chunk.silent} style:flex-grow={chunk.end - chunk.start}></span>{/each}
      </div>
      <p class="note">Parts are cut at pauses, at most 28 s each (Whisper hears 30 s at a time). Silent parts are skipped.</p>
    </section>
  {:else if run}
    <section>
      <h3 class="label">Last run</h3>
      <p class="big">{(run.audioSeconds / run.seconds).toFixed(1)}× <span class="unit">real time</span></p>
      <p class="note">{run.words} words from {formatClock(run.audioSeconds)} of audio in {run.seconds.toFixed(1)} s on {run.device}.</p>
    </section>
  {/if}

  {#if app.recorder.recording}
    <section>
      <h3 class="label">Microphone</h3>
      <div class="level" aria-label="Input level"><span style:--share={Math.min(1, app.recorder.level)}></span></div>
      <p class="note">Text appears every second or so; it settles as you pause.</p>
    </section>
  {/if}

  <section>
    <h3 class="label">Model</h3>
    <dl class="facts">
      <dt>Model</dt><dd>Whisper base, multilingual</dd>
      <dt>Device</dt><dd>{app.transcriber.device || "Not loaded"}</dd>
      {#if app.transcriber.device === "WASM"}<dt>Threads</dt><dd>{app.transcriber.threads}{app.transcriber.threads === 1 ? " (page is not cross-origin isolated)" : ""}</dd>{/if}
      {#if app.transcriber.note}<dt>Why</dt><dd>{app.transcriber.note}</dd>{/if}
      <dt>Privacy</dt><dd>Audio stays on this computer</dd>
    </dl>
  </section>

  {#if app.media}
    <section>
      <h3 class="label">Source</h3>
      <dl class="facts">
        <dt>File</dt><dd class="file">{app.media.name}</dd>
        <dt>Size</dt><dd>{formatBytes(app.media.bytes.length)}</dd>
        <dt>Length</dt><dd>{formatClock(app.duration)}</dd>
        {#if demo}
          <dt>Credit</dt><dd>{demo.credit}</dd>
          <dt>Licence</dt><dd>{demo.license}</dd>
          <dt>From</dt><dd><a href={demo.source} target="_blank" rel="noreferrer">{new URL(demo.source).hostname}</a></dd>
        {/if}
      </dl>
    </section>
  {/if}
</aside>

<style>
  .insights {
    --odds-name-width: calc(3 * var(--toolbar-height));  /* "Portuguese" fits */
    --odds-value-width: calc(1.25 * var(--toolbar-height));
    --bar-height: calc(var(--toolbar-height) / 5);
    --big-size: calc(2 * var(--font-size-normal));
    --pulse-time: 1.2s;
    position: absolute; inset: var(--zero); overflow: auto; background: var(--panel); border-left: var(--line-width) solid var(--line);
  }
  section { padding: var(--space-medium) var(--space-large); border-bottom: var(--line-width) solid var(--line); }
  .label { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .note { margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .odds { list-style: none; margin: var(--zero); padding: var(--zero); display: grid; gap: var(--space-small); }
  .odds li { display: grid; grid-template-columns: var(--odds-name-width) 1fr var(--odds-value-width); align-items: center; gap: var(--space-small); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .value { font-family: var(--font-code); font-size: var(--font-size-small); text-align: right; color: var(--muted); }
  .bar, .level { height: var(--bar-height); background: var(--background); border: var(--line-width) solid var(--line); }
  .bar > span, .level > span { display: block; height: var(--full); width: calc(var(--share) * var(--full)); background: var(--accent); }
  .odds li:first-child .name { color: var(--accent); }
  .chunks { display: flex; height: var(--bar-height); margin-bottom: var(--space-small); border: var(--line-width) solid var(--line); background: var(--background); }
  .chunk { flex-basis: var(--zero); border-right: var(--line-width) solid var(--line); }
  .chunk:last-child { border-right: var(--zero); }
  .chunk.done { background: var(--accent); }
  .chunk.silent.done { background: var(--line); }
  .chunk.active { background: color-mix(in srgb, var(--accent) 45%, var(--background)); animation: pulse var(--pulse-time) ease-in-out infinite alternate; }
  @keyframes pulse { to { background: color-mix(in srgb, var(--accent) 15%, var(--background)); } }
  @media (prefers-reduced-motion: reduce) { .chunk.active { animation: none; } }
  .big { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--big-size); color: var(--accent); }
  .unit { font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .facts { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero); font-size: var(--font-size-small); }
  .facts dt { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .facts dd { margin: var(--zero); min-width: var(--zero); overflow-wrap: anywhere; }
  .facts a { color: var(--accent); }
</style>
