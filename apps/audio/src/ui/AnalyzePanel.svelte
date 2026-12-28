<script>
  /**
   * The Analyze tab: the averaged spectrum of the selection (all tracks when none is selected) on a log frequency axis,
   * with the level statistics beneath it. Move the pointer over the graph to read a frequency and its level.
   */
  import {session} from "../state.svelte.js";
  import {renderTrackRange, mixBuffers, projectLength, formatTime} from "../audio/model.js";
  import {spectrumOf, stats} from "../audio/dsp/analysis.js";
  import {MIN_HZ, MAX_HZ, hzToX, peakFrequency} from "./pure.js";

  const FLOOR_DB = -96;  // 16-bit quantisation noise: nothing below it is in a recording
  const GRID_HZ = [50, 100, 500, 1000, 5000, 10000], GRID_DB = [-80, -60, -40, -20, 0];
  const FFT_SIZE = 4096;  // 11.7 Hz bins at 48 kHz: resolves mains hum from its harmonics
  const MAX_ANALYSED_SECONDS = 30;  // spectrumOf runs on the main thread; a longer range would freeze the editor, so the first 30 s stand for it (the panel says so)
  const DEBOUNCE_MS = 120;  // wait for a drag to settle before recomputing
  let canvas = $state(), width = $state(0), height = $state(0), result = $state.raw(null), hover = $state(null);

  const sources = $derived(session.selection.tracks.length ? session.project.tracks.filter(track => session.selection.tracks.includes(track.id)) : session.project.tracks);
  const range = $derived(session.hasSelection ? [session.selection.start, session.selection.end] : [0, projectLength(session.project)]);

  /** Pure function. A level as text. @example text(-12.34) // "-12.3 dB" */
  const text = db => Number.isFinite(db) ? `${db.toFixed(1)} dB` : "silent";

  $effect(() => {
    const [a, b] = range, tracks = sources, rate = session.rate;
    session.project;
    const timer = setTimeout(() => {
      if (!tracks.length || b <= a) { result = null; return; }
      const end = Math.min(b, a + MAX_ANALYSED_SECONDS * rate);
      const mix = mixBuffers(tracks.map(track => renderTrackRange(track, a, end)));
      result = {spectrum: spectrumOf(mix, rate, 0, undefined, FFT_SIZE), stats: stats(mix), analysed: end - a, total: b - a, peakHz: 0};
      result.peakHz = peakFrequency(result.spectrum);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    const data = result, over = hover;
    session.family; session.mode;
    if (!canvas || !width) return;
    const dpr = devicePixelRatio, css = getComputedStyle(canvas), color = name => css.getPropertyValue(name).trim();
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const y = db => (1 - (Math.max(FLOOR_DB, db) - FLOOR_DB) / -FLOOR_DB) * height;
    ctx.fillStyle = color("--background"); ctx.fillRect(0, 0, width, height);
    ctx.font = `${color("--font-size-small")} ${color("--font-code")}`; ctx.textBaseline = "bottom";
    ctx.fillStyle = color("--line");
    for (const hz of GRID_HZ) ctx.fillRect(Math.round(hzToX(hz) * width), 0, 1, height);
    for (const db of GRID_DB) ctx.fillRect(0, Math.round(y(db)), width, 1);
    ctx.fillStyle = color("--muted");
    for (const hz of GRID_HZ) ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), Math.round(hzToX(hz) * width) + 3, height - 2);
    for (const db of GRID_DB) ctx.fillText(String(db), 3, Math.round(y(db)) - 1);
    if (!data) return;
    const {freqs, db} = data.spectrum, columns = new Float32Array(width + 1).fill(FLOOR_DB);
    for (let k = 1; k < db.length; k++) {
      const x = Math.round(hzToX(Math.max(MIN_HZ, freqs[k])) * width);
      if (x >= 0 && x <= width && db[k] > columns[x]) columns[x] = db[k];
    }
    ctx.beginPath(); ctx.moveTo(0, height);
    for (let x = 0; x <= width; x++) ctx.lineTo(x, y(columns[x]));
    ctx.lineTo(width, height); ctx.closePath();
    ctx.globalAlpha = 0.25; ctx.fillStyle = color("--accent"); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = color("--accent"); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= width; x++) x ? ctx.lineTo(x, y(columns[x])) : ctx.moveTo(x, y(columns[x]));
    ctx.stroke();
    if (over) { ctx.fillStyle = color("--text"); ctx.fillRect(Math.round(over.x), 0, 1, height); }
  });

  /** Command. Reads the frequency and level under the pointer. */
  function move(event) {
    if (!result) return;
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, hz = MIN_HZ * (MAX_HZ / MIN_HZ) ** (x / box.width);
    const {freqs, db} = result.spectrum, k = Math.min(db.length - 1, Math.round(hz / freqs[1]));
    hover = {x, hz, db: db[k]};
  }

  const rows = $derived(result ? [
    ["Peak", text(result.stats.peakDb)], ["RMS", text(result.stats.rmsDb)], ["DC offset", `${(result.stats.dcOffset * 100).toFixed(2)} %`],
    ["Loudest tone", `${result.peakHz.toFixed(0)} Hz`], ["Length", formatTime(result.total, session.rate)],
  ] : []);
</script>

<div class="panel">
  <div class="theme-toolbar"><span class="bar-text" role="status">{hover ? `${hover.hz.toFixed(0)} Hz · ${text(hover.db)}` : result ? (result.analysed < result.total ? `Spectrum of the first ${MAX_ANALYSED_SECONDS} s` : `Spectrum of ${session.hasSelection ? "the selection" : "the project"}`) : "Nothing to analyse"}</span></div>
  <div class="graph" role="img" aria-label="Spectrum" onpointermove={move} onpointerleave={() => { hover = null; }}>
    <canvas bind:this={canvas} bind:clientWidth={width} bind:clientHeight={height}></canvas>
  </div>
  <div class="stats">
    {#each rows as [name, value]}
      <div class="theme-toolbar"><span class="joined-control bar-label sq-4">{name}</span><span class="bar-readout bar-fill">{value}</span></div>
    {/each}
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .graph { flex: 1; min-height: calc(6 * var(--toolbar-step)); position: relative; margin-top: calc(-1 * var(--line-width)); border-bottom: var(--line-width) solid var(--line); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); cursor: crosshair; }
  .stats { flex: none; margin-top: calc(-1 * var(--line-width)); }
  .stats .theme-toolbar:first-child { margin-top: var(--zero); }
  .bar-readout { justify-content: flex-end; }
</style>
