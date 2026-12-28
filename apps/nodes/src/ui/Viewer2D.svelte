<!--
  Viewer2D: the viewed node's output at full size. The wheel zooms about the pointer (a trackpad pans, pinch zooms), drag
  pans, double-click fits. Past 4 screen pixels per texel it shows the texels as squares and the status bar reads the
  value under the pointer. "Repeat" shows the texture 3 x 3, to check that it tiles.
  The view lives in `view` as {zoom, panX, panY} where zoom 1 = the texture fits the square view.
-->
<script>
  import {onMount, untrack} from "svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import {defOf} from "../engine/registry.js";
  import {engine, runtime, cssColor} from "../graph/runtime.svelte.js";
  import {doc, ui} from "../graph/doc.svelte.js";
  import {prefs} from "../state.svelte.js";

  const NEAREST_PIXELS = 4;       // screen pixels per texel from which texels show as squares
  const TILE_ZOOM = 1 / 3;        // zoom that shows 3 x 3 repeats

  let {readout = $bindable("")} = $props();
  let pz = $state(), canvas = $state(), holder = $state();
  let width = $state(1), height = $state(1);
  let view = $state({zoom: 1, panX: 0, panY: 0});
  let press = null;

  const node = $derived(doc.nodes.find(n => n.id === ui.viewed));
  const def = $derived(node ? defOf(node.type) : null);
  const port = $derived(def ? (def.outputs.find(p => p.id === ui.viewedPort) ?? def.outputs.find(p => !p.hidden) ?? def.outputs[0]) : null);
  const side = $derived(Math.min(width, height));  // the texture, at zoom 1, fills the shorter side
  const texels = $derived(doc.settings.resolution);

  /** Command. Draws the viewed output into the canvas for the current view. */
  function paint() {
    if (!engine || !canvas || width < 2) return;
    const dpr = devicePixelRatio, w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const styles = getComputedStyle(canvas);
    const size = side * view.zoom;
    const background = cssColor(styles.getPropertyValue("--canvas"));
    const options = {
      origin: [-view.panX / size, -view.panY / size], span: [width / size, height / size],
      tile: prefs.tile, channel: prefs.channel, background,
      nearest: size / texels >= NEAREST_PIXELS, checker: 8 * dpr, checkerA: cssColor(styles.getPropertyValue("--checker-a")), checkerB: cssColor(styles.getPropertyValue("--checker-b")),
    };
    engine.paintOutput(canvas.getContext("2d"), w, h, node?.id, port?.id, options);
  }

  $effect(() => { runtime.revision; ui.viewed; ui.viewedPort; prefs.tile; prefs.channel; prefs.family; prefs.mode; view; width; height; doc.settings.resolution; paint(); });

  /** Command. Fits the texture in the view (or 3 x 3 repeats when repeating is on). */
  export function reset() {
    const zoom = prefs.tile ? TILE_ZOOM : 1;
    pz.getActions().setViewport({zoom, panX: (width - side * zoom) / 2, panY: (height - side * zoom) / 2});
  }
  $effect(() => { prefs.tile; if (pz && width > 1) untrack(reset); });  // untracked: setViewport reads the PanZoom state, which would re-run this effect on every wheel turn or drag and snap the view back
  onMount(() => { const frame = requestAnimationFrame(reset); return () => cancelAnimationFrame(frame); });

  /** Command. Reports the value under the pointer in the readout, in texel coordinates. */
  function hover(event) {
    if (!engine || !node || !port) return;
    const box = canvas.getBoundingClientRect();
    const size = side * view.zoom;
    const u = (event.clientX - box.left - view.panX) / size, v = (event.clientY - box.top - view.panY) / size;
    const wrapped = prefs.tile ? [u - Math.floor(u), v - Math.floor(v)] : [u, v];
    if (wrapped[0] < 0 || wrapped[0] >= 1 || wrapped[1] < 0 || wrapped[1] >= 1) { readout = ""; return; }
    const x = Math.floor(wrapped[0] * texels), y = Math.floor(wrapped[1] * texels);
    const value = engine.readTexel(node.id, port.id, x, y);
    readout = value ? `${x}, ${y}  ${value.slice(0, 3).map(c => c.toFixed(2)).join(" ")}` : "";
  }

  function down(event) { if (event.button === 0) { press = {x: event.clientX, y: event.clientY, panX: view.panX, panY: view.panY}; holder.setPointerCapture(event.pointerId); } }
  function move(event) {
    hover(event);
    if (press) pz.getActions().setViewport({zoom: view.zoom, panX: press.panX + event.clientX - press.x, panY: press.panY + event.clientY - press.y});
  }
  function up(event) { press = null; if (holder.hasPointerCapture(event.pointerId)) holder.releasePointerCapture(event.pointerId); }
</script>

<div class="viewer" bind:clientWidth={width} bind:clientHeight={height}>
  <PanZoom bind:this={pz} wheelZoom onviewport={next => { view = next; }}>
    {#snippet children()}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="holder" bind:this={holder} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => { readout = ""; }} ondblclick={reset}>
        <canvas bind:this={canvas} aria-label="2D view of {def?.name ?? 'nothing'}"></canvas>
      </div>
    {/snippet}
  </PanZoom>
  {#if !node}<p class="none">Select a node and press E, or click its eye, to view it here.</p>{/if}
</div>

<style>
  .viewer { position: relative; width: var(--full); height: var(--full); background: var(--canvas); }
  .holder { position: absolute; inset: var(--zero); cursor: grab; touch-action: none; }
  canvas { display: block; width: var(--full); height: var(--full); }
  .none { position: absolute; inset: var(--zero); display: grid; place-content: center; margin: var(--zero); padding: var(--space-large); text-align: center; color: var(--muted); pointer-events: none; }
</style>
