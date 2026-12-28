<script>
  // Dev-only test bench for engine/music.js (?lab=Music): renders every recipe, draws its waveform with section lines,
  // plays it, and exposes window.musicLab for puppeteer checks (per-section RMS/peak, WAV bytes).
  import {onMount} from "svelte";
  import {RECIPES, renderMusic, structure} from "../engine/music.js";

  const SAMPLE_RATE = 48000;
  const WAVE_WIDTH = 1200, WAVE_HEIGHT = 96;  // canvas backing pixels: one column per ~30 ms of a 35 s piece

  let seed = $state(1);
  let rows = $state(RECIPES.map(recipe => ({recipe, status: "rendering…", buffer: null, stats: null})));
  let playing = $state(null);
  const canvases = $state({});  // per-recipe waveform canvases, bound in the markup
  let audioContext, source;

  /**
   * Pure function. Peak and RMS (dBFS) of a stereo buffer's channel data between two seconds.
   *
   * @param {Float32Array[]} channels
   * @param {number} sampleRate
   * @param {number} t0
   * @param {number} t1
   * @returns {{peakDb: number, rmsDb: number}}
   *
   * @example levels([new Float32Array([0.5, -0.5])], 2, 0, 1) // {peakDb: -6.02, rmsDb: -6.02}
   */
  function levels(channels, sampleRate, t0, t1) {
    let peak = 0, sum = 0, count = 0;
    for (const data of channels) {
      for (let i = Math.floor(t0 * sampleRate); i < Math.min(data.length, Math.floor(t1 * sampleRate)); i++) {
        peak = Math.max(peak, Math.abs(data[i]));
        sum += data[i] * data[i];
        count++;
      }
    }
    const db = value => +(20 * Math.log10(Math.max(value, 1e-9))).toFixed(2);
    return {peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, count)))};
  }

  /** Query. Renders a recipe and measures it per section. */
  async function analyse(recipeId, seedValue, bpm, duration) {
    const started = performance.now();
    const buffer = await renderMusic({recipe: recipeId, seed: seedValue, bpm, duration}, SAMPLE_RATE);
    const plan = structure(recipeId, bpm, duration);
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    return {
      buffer, plan, renderMs: Math.round(performance.now() - started), seconds: buffer.duration,
      whole: levels(channels, SAMPLE_RATE, 0, buffer.duration),
      sections: plan.sections.map(section => ({name: section.name, start: +section.start.toFixed(3), ...levels(channels, SAMPLE_RATE, section.start, section.end)})),
    };
  }

  /**
   * Pure function. 16-bit PCM WAV bytes of a stereo buffer's channels.
   *
   * @param {Float32Array[]} channels
   * @param {number} sampleRate
   * @returns {Uint8Array}
   *
   * @example wavBytes([new Float32Array(2), new Float32Array(2)], 48000).length // 52 (44-byte header + 8 bytes)
   */
  function wavBytes(channels, sampleRate) {
    const frames = channels[0].length, bytes = new DataView(new ArrayBuffer(44 + frames * 4));
    const text = (offset, value) => [...value].forEach((char, i) => bytes.setUint8(offset + i, char.charCodeAt(0)));
    text(0, "RIFF"); bytes.setUint32(4, 36 + frames * 4, true); text(8, "WAVE"); text(12, "fmt ");
    bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 2, true); bytes.setUint32(24, sampleRate, true);
    bytes.setUint32(28, sampleRate * 4, true); bytes.setUint16(32, 4, true); bytes.setUint16(34, 16, true); text(36, "data"); bytes.setUint32(40, frames * 4, true);
    for (let i = 0; i < frames; i++) for (let c = 0; c < 2; c++) bytes.setInt16(44 + i * 4 + c * 2, Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), true);
    return new Uint8Array(bytes.buffer);
  }

  /** Command. Draws a buffer's min/max waveform and its section boundaries on a canvas. */
  function drawWave(canvas, buffer, plan) {
    const ctx = canvas.getContext("2d"), style = getComputedStyle(canvas);
    const data = buffer.getChannelData(0), perColumn = data.length / WAVE_WIDTH, mid = WAVE_HEIGHT / 2;
    ctx.clearRect(0, 0, WAVE_WIDTH, WAVE_HEIGHT);
    ctx.fillStyle = style.getPropertyValue("--accent");
    for (let x = 0; x < WAVE_WIDTH; x++) {
      let low = 0, high = 0;
      for (let i = Math.floor(x * perColumn); i < Math.floor((x + 1) * perColumn); i++) { low = Math.min(low, data[i]); high = Math.max(high, data[i]); }
      ctx.fillRect(x, mid - high * mid, 1, Math.max(1, (high - low) * mid));
    }
    ctx.fillStyle = style.getPropertyValue("--muted");
    ctx.font = `${style.getPropertyValue("--font-size-small")} ${style.fontFamily}`;
    for (const section of plan.sections) {
      const x = Math.round(section.start / buffer.duration * WAVE_WIDTH);
      ctx.fillRect(x, 0, 1, WAVE_HEIGHT);
      ctx.fillText(section.name, x + 4, 12);
    }
  }

  /** Command. Renders every row for the current seed. */
  async function renderAll() {
    for (const row of rows) {
      row.status = "rendering…";
      const result = await analyse(row.recipe.id, seed);
      row.buffer = result.buffer;
      row.stats = result;
      row.status = `${result.seconds.toFixed(2)} s · peak ${result.whole.peakDb} dB · rms ${result.whole.rmsDb} dB · ${result.renderMs} ms`;
      drawWave(canvases[row.recipe.id], result.buffer, result.plan);
    }
  }

  /** Command. Plays one row, or stops it if it is playing. */
  function play(row) {
    source?.stop();
    if (playing === row.recipe.id) { playing = null; return; }
    audioContext ??= new AudioContext({sampleRate: SAMPLE_RATE});
    source = new AudioBufferSourceNode(audioContext, {buffer: row.buffer});
    source.connect(audioContext.destination);
    source.onended = () => { if (playing === row.recipe.id) playing = null; };
    source.start();
    playing = row.recipe.id;
  }

  onMount(() => {
    window.musicLab = {
      async stats(recipe, seedValue = 1, bpm, duration) { const {buffer, plan, ...rest} = await analyse(recipe, seedValue, bpm, duration); return rest; },
      async wavBase64(recipe, seedValue = 1, bpm, duration) {
        const {buffer} = await analyse(recipe, seedValue, bpm, duration);
        const bytes = wavBytes([buffer.getChannelData(0), buffer.getChannelData(1)], SAMPLE_RATE);
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(binary);
      },
    };
    renderAll().catch(error => { console.error(error); rows[0].status = error.message; });
  });
</script>

<main class="lab">
  <header class="theme-toolbar">
    <span class="bar-label">Music lab</span>
    <span class="bar-fill"></span>
    <span class="bar-label">Seed</span>
    <button class="icon-button theme-control" type="button" title="Previous seed" onclick={() => { seed--; renderAll(); }}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <span class="bar-readout sq-1">{seed}</span>
    <button class="icon-button theme-control" type="button" title="Next seed" onclick={() => { seed++; renderAll(); }}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  </header>
  {#each rows as row (row.recipe.id)}
    <section class="row">
      <div class="theme-toolbar">
        <button class="icon-button theme-control" type="button" title={playing === row.recipe.id ? "Stop" : "Play"} disabled={!row.buffer} onclick={() => play(row)}>
          <iconify-icon icon={playing === row.recipe.id ? "mdi:stop" : "mdi:play"}></iconify-icon>
        </button>
        <span class="bar-label"><iconify-icon icon={row.recipe.icon}></iconify-icon>{row.recipe.name}</span>
        <span class="bar-text">{row.recipe.mood}</span>
        <span class="bar-fill"></span>
        <span class="bar-readout">{row.status}</span>
      </div>
      <canvas bind:this={canvases[row.recipe.id]} width={WAVE_WIDTH} height={WAVE_HEIGHT}></canvas>
    </section>
  {/each}
</main>

<style>
  .lab { --wave-height: 96px; display: flex; flex-direction: column; gap: var(--space-medium); min-height: 100vh; padding: var(--space-medium); background: var(--background); color: var(--text); }
  .row { display: flex; flex-direction: column; border: var(--line-width) solid var(--line); background: var(--panel); }
  canvas { width: var(--full); height: var(--wave-height); background: var(--canvas); border-top: var(--line-width) solid var(--line); }
</style>
