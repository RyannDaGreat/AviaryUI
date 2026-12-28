<!--
  Level preview: every demo level drawn whole on a canvas, to screenshot and look at them.
  Query params: ?dev=levels shows all levels at 1x; ?dev=levels&id=<levelId> shows one level at 3x; &scale=N overrides the scale.
-->
<script>
  import {onMount} from "svelte";
  import {DEMOS} from "../demos/index.js";
  import {createArt} from "../game/art.js";
  import {drawBackground} from "../game/backgrounds.js";
  import {drawLayer, drawEditorEntities, visibleTiles} from "../game/render.js";
  import {TILE} from "../game/constants.js";

  const SINGLE_SCALE = 3;  // zoom of a single level
  const ALL_SCALE = 1;  // zoom when every level is listed
  const PATH_COLOR = "#ffffff";  // guides of moving platforms and puffins
  const params = new URLSearchParams(location.search);
  const only = params.get("id");
  const shown = only ? DEMOS.filter(d => d.id === only) : DEMOS;
  if (only && !shown.length) throw new Error(`Unknown level id "${only}"`);
  const scale = Number(params.get("scale")) || (only ? SINGLE_SCALE : ALL_SCALE);
  let canvases = [];

  /**
   * Command (draws). A whole level on a canvas: background, back layer, main layer, entities, front layer.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {object} level - level in memory
   * @param {object} art - from createArt()
   */
  function drawLevel(canvas, level, art) {
    const width = level.width * TILE, height = level.height * TILE;
    canvas.width = width * scale; canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.scale(scale, scale);
    drawBackground(ctx, level.theme, 0, 0, width, height, 0);
    const rect = visibleTiles({x: 0, y: 0, w: width, h: height}, level.width, level.height);
    const size = {w: level.width, h: level.height, theme: level.theme};
    drawLayer(ctx, art, level.layers.back, size, "back", rect, 0);
    drawLayer(ctx, art, level.layers.main, size, "main", rect, 0);
    drawEditorEntities(ctx, art, level, 0, {path: PATH_COLOR, line: 1});
    drawLayer(ctx, art, level.layers.front, size, "front", rect, 0);
  }

  onMount(() => {
    const art = createArt();
    shown.forEach((demo, n) => drawLevel(canvases[n], demo.level, art));
    document.body.dataset.ready = "1";
  });
</script>

<main class="levels">
  {#each shown as demo, n (demo.id)}
    <section>
      <h2>{demo.name} <small>{demo.id} · {demo.theme} · {demo.level.width}×{demo.level.height} · difficulty {demo.difficulty}</small></h2>
      <p>{demo.blurb}</p>
      <canvas bind:this={canvases[n]}></canvas>
    </section>
  {/each}
</main>

<style>
  :global(body) { margin: 0; background: #1b1d22; color: #e6e8ee; font-family: monospace; }
  .levels { padding: 12px; }
  h2 { margin: 12px 0 2px; }
  small { opacity: 0.6; font-weight: normal; }
  p { margin: 0 0 6px; opacity: 0.8; }
  canvas { display: block; image-rendering: pixelated; }
</style>
