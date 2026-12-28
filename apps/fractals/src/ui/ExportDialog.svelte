<!--
  ExportDialog: saves a still picture (any size, drawn in tiles) or a WebM video of the animation.
  Open it with `bind:this` and open(); session.exportKind says which kind it shows.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {app} from "../store.svelte.js";
  import {session, handles, notify} from "../session.svelte.js";
  import {sceneAt, endTime, fileStem} from "../actions.svelte.js";
  import {saveBlob} from "../files.js";
  import {createExportRenderer, renderImage, makeCanvas, canvasHolds, canvasToPng, TILE_SIZES, DEFAULT_TILE} from "../engine/export.js";
  import {encodeWebm, webmSupport} from "../video/encodeWebm.js";
  import SelectRow from "./SelectRow.svelte";
  import NumberRow from "./NumberRow.svelte";
  import Slider from "./Slider.svelte";
  import GroupBar from "./GroupBar.svelte";
  import {formatTime} from "./time.js";

  const IMAGE_PRESETS = [
    {value: "screen", label: "Same as the view"},
    {value: "1920x1080", label: "1920 × 1080", size: [1920, 1080]},
    {value: "3840x2160", label: "3840 × 2160 (4K)", size: [3840, 2160]},
    {value: "7680x4320", label: "7680 × 4320 (8K)", size: [7680, 4320]},
    {value: "square", label: "4096 × 4096", size: [4096, 4096]},
  ];
  const VIDEO_PRESETS = [
    {value: "854x480", label: "854 × 480", size: [854, 480]},
    {value: "1280x720", label: "1280 × 720", size: [1280, 720]},
    {value: "1920x1080", label: "1920 × 1080", size: [1920, 1080]},
  ];
  const TILE_ITEMS = TILE_SIZES.map(value => ({value, label: `${value} px`}));
  const DEFAULT_IMAGE_SAMPLES = 128, DEFAULT_VIDEO_SAMPLES = 16;
  const MIN_SIDE_PX = 1;  // a picture needs at least one pixel each way: canvases and the encoder reject 0
  const MIN_FRAMES = 1;  // a video with no frames is no file; one frame is a still WebM

  let modal;
  let imageSize = $state({preset: "3840x2160", width: 3840, height: 2160, samples: DEFAULT_IMAGE_SAMPLES, tile: DEFAULT_TILE});
  let videoSize = $state({preset: "1280x720", width: 1280, height: 720, samples: DEFAULT_VIDEO_SAMPLES, tile: DEFAULT_TILE});
  let busy = $state(false), progress = $state(0), message = $state(""), isError = $state(false), startedAt = 0;
  let controller = null;

  const kind = $derived(session.exportKind ?? "image");
  const form = $derived(kind === "video" ? videoSize : imageSize);
  const presets = $derived(kind === "video" ? VIDEO_PRESETS : IMAGE_PRESETS);
  const frameCount = $derived(Math.max(MIN_FRAMES, Math.round(endTime() * app.animation.fps)));
  const support = webmSupport();
  const megapixels = $derived((form.width * form.height / 1e6).toFixed(1));
  const eta = $derived(busy && progress > 0 ? (performance.now() - startedAt) / progress * (1 - progress) / 1000 : 0);

  /** Command. Opens the dialog with a clean message line. */
  export function open() {
    message = "";
    isError = false;
    if (kind === "image" && imageSize.preset === "screen") applyPreset("screen");
    modal.open();
    queueMicrotask(() => document.querySelector("dialog.export-dialog footer button:last-of-type")?.focus());  // not the first field: its selected text would show a highlight
  }

  /** Command. A size preset was chosen: copies its pixels into the width and height fields. */
  function applyPreset(value) {
    const preset = presets.find(item => item.value === value);
    form.preset = value;
    if (value === "screen") {
      const box = handles.canvas?.getBoundingClientRect();
      form.width = Math.round((box?.width ?? 1280) * devicePixelRatio);
      form.height = Math.round((box?.height ?? 720) * devicePixelRatio);
    } else if (preset?.size) [form.width, form.height] = preset.size;
  }

  /** Command. Stops a running export (the dialog was closed or Cancel was pressed). */
  function closed() {
    controller?.abort();
  }

  /** Command. Runs the export for the chosen kind and saves the file. */
  async function run() {
    if (busy) return;
    const width = Math.max(MIN_SIDE_PX, Math.round(form.width)), height = Math.max(MIN_SIDE_PX, Math.round(form.height));
    if (kind === "video" && !app.keyframes.length) { fail("There are no keyframes. Add some in the timeline, or load the fly-through from Demos."); return; }
    if (kind === "video" && support.method === "none") { fail(support.note); return; }
    busy = true; message = ""; isError = false; progress = 0; startedAt = performance.now();
    controller = new AbortController();
    const {signal} = controller;
    let renderer;
    try {
      message = "Compiling the renderer…";
      renderer = await createExportRenderer();
      message = "";
      const settings = shaderSettings();
      const autofocus = app.settings.autofocus;
      const canvas = makeCanvas(width, height);
      if (!canvasHolds(canvas)) throw new Error(`This browser cannot make a ${width} × ${height} picture: that is more than its canvas can hold. Try a smaller size.`);
      const context = canvas.getContext("2d");
      if (kind === "image") {
        await renderImage({renderer, scene: $state.snapshot(app.scene), settings, width, height, samples: form.samples, tile: form.tile, autofocus, context, signal, onProgress: value => { progress = value; }});
        const png = await canvasToPng(canvas);
        if (await saveBlob(`${fileStem()}-${width}x${height}.png`, png, {description: "PNG picture", accept: {"image/png": [".png"]}})) notify(`Saved a ${width} × ${height} picture.`);
      } else {
        const {fps} = app.animation;
        const result = await encodeWebm({
          width, height, fps, frameCount,
          drawFrame: async index => {
            await renderImage({renderer, scene: sceneAt(index / fps), settings, width, height, samples: form.samples, tile: form.tile, autofocus, context, signal});
            return canvas;  // encodeWebm reads the picture from the canvas it is given
          },
          onProgress: (done, total) => { progress = done / total; },
          signal,
        });
        if (await saveBlob(`${fileStem()}-${width}x${height}.webm`, result.blob, {description: "WebM video", accept: {"video/webm": [".webm"]}})) notify(`Saved a ${frameCount} frame video.`);
      }
      modal.close();
    } catch (error) {
      if (error.name === "AbortError") notify("Export cancelled.");
      else fail(error.message);
    } finally {
      renderer?.destroy();
      busy = false;
      controller = null;
    }
  }

  /** Query. Render quality settings the shader reads, taken from the live settings. */
  function shaderSettings() {
    const {maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist} = app.settings;
    return {maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist};
  }

  /** Command. Shows an error on top of the dialog and in the status bar. */
  function fail(text) {
    message = text;
    isError = true;
    notify(text, true);
  }
</script>

<Modal bind:this={modal} title={kind === "video" ? "Export video" : "Export image"} class="export-dialog" onclose={closed}>
  <div class="export-form" class:busy>
    <SelectRow label="Size" items={presets} value={form.preset} onchange={applyPreset} />
    <NumberRow label="Width" bind:value={form.width} />
    <NumberRow label="Height" bind:value={form.height} />
    <Slider label="Samples" bind:value={form.samples} min={1} max={512} step={1} log def={kind === "video" ? DEFAULT_VIDEO_SAMPLES : DEFAULT_IMAGE_SAMPLES} hint="Samples per pixel. More is smoother and slower." />
    <SelectRow label="Tile" items={TILE_ITEMS} bind:value={form.tile} />
    <GroupBar title="Result" />
    {#if kind === "video"}
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Frames</span><span class="joined-control bar-readout bar-fill">{frameCount} at {app.animation.fps} fps, {formatTime(frameCount / app.animation.fps)}</span></div>
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Method</span><span class="joined-control bar-readout bar-fill">{support.method === "webcodecs" ? "WebCodecs, VP9" : "WebP frames, VP8"}</span></div>
      {#if support.note}<p class="export-note">{support.note}</p>{/if}
    {:else}
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Pixels</span><span class="joined-control bar-readout bar-fill">{megapixels} megapixels</span></div>
    {/if}
    <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Progress</span>
      <div class="joined-control progress bar-fill" role="progressbar" aria-label="Export progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
        <span class="slider-fill" style:width="{progress * 100}%"></span>
        <span class="progress-text">{busy ? `${Math.round(progress * 100)}%${eta > 1 ? `, ${formatTime(eta, 1)} left` : ""}` : ""}</span>
      </div>
    </div>
    <div class="export-message" class:error={isError} role={isError ? "alert" : "status"}>{message}</div>
  </div>
  {#snippet actions()}
    <button class="theme-control accent" type="button" disabled={busy} onclick={run}>Export</button>
  {/snippet}
</Modal>
