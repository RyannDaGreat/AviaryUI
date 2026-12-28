<!--
  RenderDialog: renders the scene offline at a chosen size and sample count, shows progress and the result, and saves it
  as a PNG on the user's computer. Size and samples are document render settings, so they save with the scene.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import NumberField from "./NumberField.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, commit, reportError} from "../lib/state.svelte.js";
  import {saveFile} from "../lib/io/files.js";

  let {engine} = $props();
  let modal = $state();
  let progress = $state(0);
  let done = $state(0);
  let running = $state(false);
  let result = $state(null);   // {blob, url}
  let denoise = $state(false);
  let abort = null;

  const SIZES = [
    {value: "1280x720", label: "1280 × 720"}, {value: "1920x1080", label: "1920 × 1080"}, {value: "2560x1440", label: "2560 × 1440"},
    {value: "3840x2160", label: "3840 × 2160"}, {value: "1080x1080", label: "1080 × 1080"}, {value: "1080x1350", label: "1080 × 1350"},
  ];
  const render = $derived(app.doc.render);
  const sizeKey = $derived(`${render.width}x${render.height}`);

  /** Command. Opens the dialog, clearing an earlier result. The denoise switch starts as the viewport has it, so the render looks like what is on screen. */
  export function open() {
    clearResult();
    denoise = app.denoise;
    progress = 0;
    modal.open();
  }

  /** Command. Frees the previous image. */
  function clearResult() {
    if (result) URL.revokeObjectURL(result.url);
    result = null;
  }

  /** Command (async). Renders with the current settings. */
  async function start() {
    clearResult();
    running = true;
    progress = 0;
    abort = new AbortController();
    try {
      const blob = await engine.renderImage({width: render.width, height: render.height, samples: render.samples, denoise, signal: abort.signal,
        onProgress: (fraction, samples) => { progress = fraction; done = samples; }});
      result = {blob, url: URL.createObjectURL(blob)};
    } catch (error) {
      if (error.name !== "AbortError") reportError(error);
    } finally {
      running = false;
      abort = null;
    }
  }

  /** Command (async). Saves the rendered PNG. */
  async function save() {
    const name = `${(app.doc.name || "render").replace(/[^\w\- ]+/g, "").trim() || "render"} ${render.width}x${render.height}.png`;
    try { await saveFile(result.blob, {suggestedName: name, description: "PNG image", accept: {"image/png": [".png"]}}); }
    catch (error) { reportError(error); }
  }
</script>

<Modal bind:this={modal} title="Render image" class="fit render-dialog" onclose={() => abort?.abort()}>
  <div class="form">
    <div class="theme-toolbar framed" aria-label="Size">
      <span class="bar-label joined-control sq-3">Size</span>
      <div class="bar-slot sq-5"><Dropdown items={SIZES} value={sizeKey} placeholder="Custom" ariaLabel="Size preset" onchange={value => { const [width, height] = value.split("x").map(Number); render.width = width; render.height = height; commit(); }} /></div>
    </div>
    <div class="theme-toolbar framed" aria-label="Width and height">
      <span class="bar-label joined-control sq-3">Pixels</span>
      <NumberField label="Width" value={render.width} min={1} step={1} digits={0} dragScale={4} onchange={(value, final) => { render.width = value; if (final) commit(); }} />
      <NumberField label="Height" value={render.height} min={1} step={1} digits={0} dragScale={4} onchange={(value, final) => { render.height = value; if (final) commit(); }} />
    </div>
    <div class="theme-toolbar framed" aria-label="Samples">
      <span class="bar-label joined-control sq-3">Samples</span>
      <NumberField label="Samples" value={render.samples} min={1} step={1} digits={0} dragScale={4} onchange={(value, final) => { render.samples = value; if (final) commit(); }} />
      <button class="theme-control sq-3 denoise" class:active={denoise} type="button" aria-pressed={denoise} onclick={() => denoise = !denoise}><iconify-icon icon="mdi:auto-fix"></iconify-icon>Denoise</button>
    </div>
    <div class="progress" role="progressbar" aria-label="Render progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
      <span class="bar" style:width="{progress * 100}%"></span>
      <span class="label">{running ? `${done} / ${render.samples} samples` : result ? "Done" : "Ready"}</span>
    </div>
    <div class="result">
      {#if result}<img src={result.url} alt="Rendered result" />{:else}<span class="placeholder">Press Render to make a {render.width} × {render.height} picture.<br />More samples: cleaner, but slower.</span>{/if}
    </div>
  </div>
  {#snippet actions()}
    {#if result && !running}<button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={save}><iconify-icon icon="mdi:content-save"></iconify-icon>Save PNG</button>
    {:else}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={running} onclick={start}><iconify-icon icon="mdi:camera-iris"></iconify-icon>{running ? "Rendering" : "Render"}</button>{/if}
  {/snippet}
</Modal>

<style>
  .form { display: flex; flex-direction: column; width: calc(12 * var(--toolbar-step) + var(--line-width)); }
  .denoise { justify-content: center; }
  .progress { position: relative; height: var(--toolbar-height); margin-top: var(--space-medium); border: var(--line-width) solid var(--line); background: var(--background); display: flex; align-items: center; justify-content: center; }
  .progress .bar { position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) var(--field-fill-ink), transparent); }
  .progress .label { position: relative; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .result { margin-top: var(--space-medium); aspect-ratio: 16 / 9; border: var(--line-width) solid var(--line); background: var(--canvas); display: grid; place-items: center; overflow: hidden; }
  .result img { max-width: var(--full); max-height: var(--full); display: block; }
  .placeholder { text-align: center; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
