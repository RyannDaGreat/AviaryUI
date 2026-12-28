<!-- Export dialog: format tiles, then one bar per setting, then a progress bar that is always there (the dialog never
     jumps). Export picks the file first (the click still counts as a gesture for the save dialog), then renders frame by
     frame. Cancel or Escape stops a running export. -->
<script>
  import {tick} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {app, snapshot, setStatus} from "../store.svelte.js";
  import {pause} from "../player.svelte.js";
  import {projectDuration} from "../model/project.js";
  import {availableFormats, exportVideo, exportRealtime, resolutionOptions, selectionRange, QUALITIES, clock} from "../engine/export.js";
  import {chooseSaveTarget, writeToTarget} from "../io/files.js";

  const CODEC_NAMES = {avc: "H.264", hevc: "H.265", av1: "AV1", vp9: "VP9", vp8: "VP8", aac: "AAC", opus: "Opus", vorbis: "Vorbis"};
  const COMMON_RATES = [24, 25, 30, 50, 60];
  const MEGABYTE = 1024 * 1024;

  let modal = $state(), exportButton = $state();
  let formats = $state(null);  // null while the encoders are asked
  let formatId = $state("mp4"), resolution = $state("project"), fps = $state(30), qualityId = $state("high"), range = $state("all"), withAudio = $state(true);
  let job = $state(null);  // {frame, frames, started, controller} while exporting
  let message = $state("");  // the progress bar's text when not exporting: the last result or error

  const project = $derived(app.project);
  const resolutions = $derived(resolutionOptions(project));
  const size = $derived(resolutions.find(option => option.value === resolution) ?? resolutions[0]);
  const rates = $derived([...new Set([project.fps, ...COMMON_RATES])].map(rate => ({value: rate, label: rate === project.fps ? `${rate} fps project` : `${rate} fps`})));
  const selected = $derived(selectionRange(project, app.selection));
  const ranges = $derived([{value: "all", label: "Whole project"}, ...(selected ? [{value: "selection", label: "Selected clips"}] : [])]);
  const span = $derived(range === "selection" && selected ? selected : {t0: 0, t1: projectDuration(project)});
  const format = $derived(formats?.find(entry => entry.id === formatId) ?? formats?.[0]);
  const frames = $derived(Math.max(1, Math.round((span.t1 - span.t0) * fps)));
  const canExport = $derived(Boolean(format) && !job && span.t1 > span.t0);

  /**
   * Pure function. The codec line under a format tile.
   *
   * @param {{videoCodec?: string, audioCodec?: string|null, id: string}} entry
   * @returns {string}
   *
   * @example codecLine({id: "mp4", videoCodec: "avc", audioCodec: "aac"}) // "H.264 · AAC"
   * @example codecLine({id: "realtime"}) // "plays live"
   */
  function codecLine(entry) {
    if (entry.id === "realtime") return "plays live";
    return [CODEC_NAMES[entry.videoCodec], entry.audioCodec ? CODEC_NAMES[entry.audioCodec] : "no sound"].join(" · ");
  }

  /**
   * Pure function. The progress bar's text while exporting.
   *
   * @param {{frame: number, frames: number, started: number}} progress
   * @param {number} now - performance.now()
   * @returns {string}
   *
   * @example progressText({frame: 60, frames: 300, started: 0}, 4000) // "60 / 300 · 0:04 · 0:16 left"
   */
  function progressText({frame, frames, started}, now) {
    const elapsed = (now - started) / 1000;
    return `${frame} / ${frames} · ${clock(elapsed)} · ${clock(frame ? elapsed / frame * (frames - frame) : Infinity)} left`;
  }

  /** Command. Opens the dialog and asks the browser which formats it can encode at the current size. */
  export async function open() {
    pause();
    fps = project.fps;
    if (!selected) range = "all";
    message = "";
    modal.open();
    await refreshFormats();
    await tick();  // Export is enabled now: it takes the first focus the dialog could not give it while the encoders were asked
    exportButton?.focus();
  }

  /** Command. Re-asks the encoders (sizes change what they accept). */
  async function refreshFormats() {
    formats = null;
    formats = await availableFormats({width: size.width, height: size.height, fps, sampleRate: project.sampleRate});
    if (!formats.length) message = "This browser cannot export video";
  }

  /** Command. Renders, encodes and saves the video. */
  async function start() {
    const chosen = format;
    const target = await chooseSaveTarget({suggestedName: `${project.name}.${chosen.extension}`, types: [{description: `${chosen.label} video`, accept: {[chosen.mime]: [`.${chosen.extension}`]}}]});
    if (!target) return;  // the user closed the save dialog
    const controller = new AbortController();
    job = {frame: 0, frames, started: performance.now(), controller};
    message = "";
    const settings = {format: chosen, width: size.width, height: size.height, fps, quality: QUALITIES.find(entry => entry.value === qualityId), t0: span.t0, t1: span.t1, audio: withAudio};
    const run = chosen.id === "realtime" ? exportRealtime : exportVideo;
    try {
      const blob = await run(snapshot(project), settings, {signal: controller.signal, onProgress: (frame, total) => { job.frame = frame; job.frames = total; }});
      await writeToTarget(blob, target);
      message = `${target.handle ? "Saved" : "Downloaded"} ${target.name} · ${(blob.size / MEGABYTE).toFixed(1)} MB · ${clock((performance.now() - job.started) / 1000)}`;
      setStatus(message);
    } catch (error) {
      if (error.name !== "AbortError") { console.error(error); message = `Export failed: ${error.message}`; setStatus(message); }
      else { message = "Export cancelled"; setStatus(message); }  // Cancel also closes the dialog: the status line says what happened
    } finally {
      job = null;
    }
  }

  /** Command. Stops a running export (Cancel, Escape, outside click). */
  const stop = () => job?.controller.abort();

  let now = $state(performance.now());
  $effect(() => {  // ticks the elapsed and remaining times while exporting, even between slow frames
    if (!job) return;
    const timer = setInterval(() => { now = performance.now(); }, CLOCK_TICK);
    return () => clearInterval(timer);
  });
  const CLOCK_TICK = 250;  // ms: the elapsed clock shows seconds, so four updates a second keep it on time
  const summary = $derived(`${size.width}×${size.height} · ${fps} fps · ${(span.t1 - span.t0).toFixed(1)} s · ${frames} frames`);
  const notice = $derived(formats?.length === 1 && formats[0].id === "realtime" ? "MP4 and WebM need https or localhost" : "");  // WebCodecs exists only on secure pages: say why only Real time is offered
  const readout = $derived(job ? progressText(job, Math.max(now, job.started)) : formats === null ? "Checking encoders…" : message || notice || summary);
  const fraction = $derived(job ? job.frame / job.frames : 0);
</script>

<Modal bind:this={modal} title="Export video" class="fit" cancel={message && !job ? "Close" : "Cancel"} onclose={stop}>
  <fieldset class="export" disabled={Boolean(job)}>
    <div class="tiles joined-controls" role="radiogroup" aria-label="Format">
      {#each formats ?? [] as entry (entry.id)}
        <button class="theme-control tile" class:active={entry.id === format?.id} type="button" role="radio" aria-checked={entry.id === format?.id} onclick={() => formatId = entry.id}>
          <iconify-icon icon={entry.icon}></iconify-icon>
          <span class="word">{entry.label}</span>
          <span class="codec">{codecLine(entry)}</span>
        </button>
      {:else}
        <div class="tile placeholder joined-control"><iconify-icon icon="mdi:timer-sand"></iconify-icon><span class="codec">{formats === null ? "Checking" : "None"}</span></div>
      {/each}
    </div>
    <div class="theme-toolbar framed" aria-label="Size"><span class="bar-label joined-control sq-3">Size</span><div class="bar-slot sq-5"><Dropdown items={resolutions} value={resolution} ariaLabel="Resolution" onchange={value => { resolution = value; refreshFormats(); }} /></div></div>
    <div class="theme-toolbar framed" aria-label="Frame rate"><span class="bar-label joined-control sq-3">Rate</span><div class="bar-slot sq-5"><Dropdown items={rates} value={fps} ariaLabel="Frame rate" onchange={value => { fps = value; refreshFormats(); }} /></div></div>
    <div class="theme-toolbar framed" aria-label="Quality"><span class="bar-label joined-control sq-3">Quality</span><div class="bar-slot sq-5"><Dropdown items={QUALITIES} value={qualityId} ariaLabel="Quality" onchange={value => qualityId = value} /></div></div>
    <div class="theme-toolbar framed" aria-label="Range"><span class="bar-label joined-control sq-3">Range</span><div class="bar-slot sq-5"><Dropdown items={ranges} value={range} ariaLabel="Range" onchange={value => range = value} /></div></div>
    <div class="theme-toolbar framed" aria-label="Sound"><span class="bar-label joined-control sq-3">Sound</span>
      <button class="theme-control sq-5" type="button" aria-pressed={withAudio} disabled={format && format.id !== "realtime" && !format.audioCodec} onclick={() => withAudio = !withAudio}>
        <iconify-icon icon={withAudio ? "mdi:volume-high" : "mdi:volume-off"}></iconify-icon>{withAudio ? "Included" : "Off"}
      </button>
    </div>
  </fieldset>
  <div class="theme-toolbar framed progress" role="progressbar" aria-label="Export progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(fraction * 100)}>
    <div class="fill" style:width="{fraction * 100}%"></div>
    <span class="bar-readout" class:error={message.startsWith("Export failed")}>{readout}</span>
  </div>
  {#snippet actions()}<button bind:this={exportButton} class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!canExport} onclick={start}>Export</button>{/snippet}
</Modal>

<style>
  .export { --tile-height: calc(2 * var(--toolbar-step) + var(--line-width)); --tile-width: calc(4 * var(--toolbar-step) + var(--line-width));
    display: flex; flex-direction: column; width: calc(8 * var(--toolbar-step) + var(--line-width)); margin: var(--zero); padding: var(--zero); border: var(--zero); min-width: var(--zero); }
  .tiles { display: flex; height: var(--tile-height); }
  .tiles + .theme-toolbar, .theme-toolbar + .theme-toolbar, .export + .progress { margin-top: calc(-1 * var(--line-width)); }  /* tiles, bars and the progress bar share one line */
  .tile { flex: none; width: var(--tile-width); height: var(--full); display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; place-content: center; column-gap: var(--space-small); row-gap: var(--zero); }
  .tile iconify-icon { grid-row: span 2; align-self: center; font-size: var(--icon-size); }
  .tile .word { font-size: var(--font-size-normal); justify-self: start; }
  .tile .codec { color: var(--muted); font-size: var(--font-size-small); text-transform: none; justify-self: start; }
  :global(:root body) .tiles > .tile:first-child { margin-left: var(--zero); }  /* starts on the bars' column */
  .tile.active { color: var(--accent); }
  .tile.active::before { content: ""; position: absolute; left: var(--zero); right: var(--zero); bottom: calc(-1 * var(--line-width)); height: var(--line-width); background: var(--accent); pointer-events: none; z-index: calc(var(--sticky-layer) - 1); }  /* the chosen tile's underline, between its side borders, on the shared line: over the resting bar below (a later sibling that would paint over it), under a raised control, as the theme draws tab marks */
  .placeholder { width: calc(8 * var(--toolbar-step) + var(--line-width)); color: var(--muted); border: var(--line-width) solid var(--line); }
  .progress { position: relative; width: calc(8 * var(--toolbar-step) + var(--line-width)); }
  .progress .fill { position: absolute; inset: var(--line-width) auto var(--line-width) var(--line-width); max-width: calc(var(--full) - 2 * var(--line-width)); background: color-mix(in srgb, var(--accent) 30%, transparent); }
  .progress .bar-readout { position: relative; flex: 1; min-width: var(--zero); }
  .progress .error { color: var(--playhead); }
</style>
