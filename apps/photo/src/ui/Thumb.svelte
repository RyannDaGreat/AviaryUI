<!-- Thumb: a small picture of a layer's pixels or mask, placed as in the document. Redraws when `generation` changes. -->
<script>
  import {onMount} from "svelte";

  let {surface, doc, generation = 0, mask = false, label = ""} = $props();
  const PIXELS = 64;  // the canvas's own resolution; CSS scales it to the square
  let canvas;

  /**
   * Pure function. Where a surface lands in a thumbnail of `size` pixels for a document: the document fits the square.
   *
   * @example thumbPlacement({x: 0, y: 0, width: 200, height: 100}, {width: 200, height: 100}, 64) // {x: 0, y: 16, w: 64, h: 32}
   * @example thumbPlacement({x: 50, y: 0, width: 50, height: 100}, {width: 100, height: 100}, 64) // {x: 32, y: 0, w: 32, h: 64}
   */
  function thumbPlacement(surface, doc, size) {
    const scale = size / Math.max(doc.width, doc.height);
    const offsetX = (size - doc.width * scale) / 2, offsetY = (size - doc.height * scale) / 2;
    return {x: offsetX + surface.x * scale, y: offsetY + surface.y * scale, w: surface.width * scale, h: surface.height * scale};
  }

  /** Command. Draw the surface into the canvas. */
  function draw() {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, PIXELS, PIXELS);
    if (!surface) return;
    const place = thumbPlacement(surface, doc, PIXELS);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(surface.canvas, place.x, place.y, place.w, place.h);
  }

  onMount(draw);
  $effect(() => { void [generation, surface, surface?.version, doc.width, doc.height]; if (canvas) draw(); });
</script>

<span class="frame" role="img" aria-label={label}><canvas bind:this={canvas} class="thumb" class:mask width={PIXELS} height={PIXELS} aria-hidden="true"></canvas></span>

<style>
  .frame { display: flex; flex: none; }
  .thumb { flex: none; width: var(--thumb-size); height: var(--thumb-size); background: repeating-conic-gradient(var(--line) 0 25%, var(--panel) 0 50%) 0 0 / var(--swatch-size) var(--swatch-size); }  /* transparency shows as a checkerboard */
  .thumb.mask { background: var(--canvas); }
</style>
