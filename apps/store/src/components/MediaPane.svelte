<script>
  /**
   * A product's media: uploaded images and the four drawn views with pan and zoom (SvelteLib PanZoom: wheel/trackpad pinch
   * about the pointer, two-finger pan, touch pinch; minimap while zoomed), or the live 3D view. Thumbnails at the bottom.
   */
  import {untrack} from "svelte";
  import PanZoom from "../lib/sveltelib/PanZoom.svelte";
  import MiniMap from "../lib/sveltelib/MiniMap.svelte";
  import ProductImage from "./ProductImage.svelte";
  import Viewer3D from "../three/Viewer3D.svelte";
  import {VIEWS} from "../art/render.js";
  import {choiceColour} from "../lib/model.js";
  let {storeId, product, choice, index = $bindable(0), mode = $bindable("photo")} = $props();

  const ZOOM_STEP = 1.5;  // each zoom button press
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;  // no zoom bounds: zoom 0 has no inverse, so that is the one bound
  const DOUBLE_CLICK_ZOOM = 2.5;  // a double-click jumps to a close look at that point
  const MINIMAP_SIZE = 120;  // px, the minimap's longer side
  const media = $derived([...product.images.map(image => ({image, label: "Photo"})), ...VIEWS.map((label, view) => ({view, label}))]);
  const current = $derived(media[Math.min(index, media.length - 1)]);
  let stageWidth = $state(0), stageHeight = $state(0), zoom = $state(1), autoRotate = $state(true), api = $state(null), panzoom = $state(), aspect = $state(1);
  const side = $derived(Math.min(stageWidth, stageHeight / aspect));  // the shot fits the stage: its width at zoom 1
  const world = $derived({x: (stageWidth - side) / 2, y: (stageHeight - side * aspect) / 2, w: side, h: side * aspect});

  $effect(() => {  // a new image (or a fresh PanZoom after the 3D view) starts fitted; untracked, because setViewport reads PanZoom's own zoom and pan and would re-run this on every zoom step
    current;
    const fresh = panzoom;
    untrack(() => { fresh?.actions.setViewport({zoom: 1, panX: 0, panY: 0}); zoom = 1; aspect = 1; });
  });

  /** Command. Zoom the photo by a factor about the stage centre. */
  export function zoomBy(factor) { if (mode === "photo") panzoom?.actions.zoomTo(zoom * factor); }
  /** Command. Fit the photo, or put the 3D camera back. */
  export function fit() { if (mode === "photo") panzoom?.actions.reset(); else api?.reset(); }
  /** Command. Show the next (+1) or previous (-1) image, wrapping. */
  export function step(delta) { mode = "photo"; index = (index + delta + media.length) % media.length; }

  /** Command. Double-click: zoom in about the pointer, or back to fit when zoomed. */
  function onDouble(event) {
    const actions = panzoom?.actions;
    if (!actions) return;
    if (zoom > 1.01) { actions.reset(); return; }
    const box = event.currentTarget.getBoundingClientRect(), sx = event.clientX - box.left, sy = event.clientY - box.top;
    actions.setViewport({zoom: DOUBLE_CLICK_ZOOM, panX: sx - sx * DOUBLE_CLICK_ZOOM, panY: sy - sy * DOUBLE_CLICK_ZOOM});
  }
</script>

<div class="media-pane">
  <div class="theme-toolbar" aria-label="Media bar">
    <button class="theme-control theme-tab sq-3" class:active={mode === "photo"} aria-pressed={mode === "photo"} type="button" onclick={() => { mode = "photo"; }}>Photos</button>
    <button class="theme-control theme-tab sq-3" class:active={mode === "3d"} aria-pressed={mode === "3d"} type="button" title="3D view (3)" onclick={() => { mode = "3d"; }}>3D</button>
    <span class="bar-text">{mode === "photo" ? current.label : "Drag to turn · scroll to zoom"}</span>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label="Zoom out (−)" disabled={mode !== "photo"} onclick={() => zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
    <span class="joined-control bar-readout sq-2" role="status" aria-label="Zoom">{mode === "photo" ? `${Math.round(zoom * 100)}%` : "3D"}</span>
    <button class="theme-control icon-button" type="button" aria-label="Zoom in (+)" disabled={mode !== "photo"} onclick={() => zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label={mode === "photo" ? "Fit (0)" : "Reset view (0)"} onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
    <button class="theme-control icon-button" class:active={mode === "3d" && autoRotate} aria-pressed={mode === "3d" && autoRotate} type="button" aria-label="Turntable" disabled={mode !== "3d"} onclick={() => { autoRotate = !autoRotate; }}><iconify-icon icon="mdi:rotate-3d-variant"></iconify-icon></button>
  </div>

  <div class="stage" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}>
    {#if mode === "3d"}
      <Viewer3D {storeId} {product} colour={choiceColour(product, choice)} bind:autoRotate bind:api />
    {:else}
      <div class="ambient" aria-hidden="true"><ProductImage {product} {choice} media={current} {storeId} alt="" /></div>
      <PanZoom bind:this={panzoom} wheelZoom dragPan minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={viewport => { zoom = viewport.zoom; }}>
        {#snippet children(viewport)}
          <!-- svelte-ignore a11y_no_static_element_interactions (double-click zoom is a shortcut; the zoom buttons do the same) -->
          <div class="world" ondblclick={onDouble} style:transform="translate({viewport.panX}px, {viewport.panY}px) scale({viewport.zoom})">
            <div class="shot" style:left="{world.x}px" style:top="{world.y}px" style:width="{world.w}px" style:height="{world.h}px"
              onloadcapture={event => { const img = event.target; if (img.naturalWidth) aspect = img.naturalHeight / img.naturalWidth; }}>
              <ProductImage {product} {choice} media={current} {storeId} alt="{product.name}, {current.label}" eager />
            </div>
          </div>
          {#if viewport.zoom > 1.01}
            <div class="minimap"><MiniMap {viewport} containerWidth={stageWidth} containerHeight={stageHeight} worldBounds={world} maxSize={MINIMAP_SIZE} /></div>
          {/if}
        {/snippet}
      </PanZoom>
    {/if}
  </div>

  <div class="thumbs" role="listbox" aria-label="Images" aria-orientation="horizontal">
    {#each media as item, i}
      <button class="thumb" class:on={mode === "photo" && i === index} role="option" aria-selected={mode === "photo" && i === index} type="button" aria-label={item.label} onclick={() => { mode = "photo"; index = i; }}>
        <ProductImage {product} {choice} media={item} {storeId} alt="" />
      </button>
    {/each}
    <button class="thumb three" class:on={mode === "3d"} role="option" aria-selected={mode === "3d"} type="button" aria-label="3D view" onclick={() => { mode = "3d"; }}>
      <iconify-icon icon="mdi:rotate-3d-variant"></iconify-icon><span>3D</span>
    </button>
  </div>
</div>

<style>
  .media-pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .stage { flex: 1; min-height: var(--zero); position: relative; background: var(--raised); overflow: hidden; }
  .ambient { position: absolute; inset: calc(-1 * var(--ambient-blur)); filter: blur(var(--ambient-blur)) saturate(1.1); opacity: 0.9; }  /* the shot, blurred to fill the stage beside it */
  .world { position: absolute; inset: var(--zero); transform-origin: 0 0; }
  .shot { position: absolute; }
  .minimap { position: absolute; right: var(--space-medium); bottom: var(--space-medium); border: var(--line-width) solid var(--strong-line); --minimap-bg: var(--panel); --minimap-world-fill: var(--raised); --minimap-world-stroke: var(--line); --minimap-viewport-fill: color-mix(in srgb, var(--accent) 15%, transparent); --minimap-viewport-stroke: var(--accent); }
  .thumbs { display: flex; flex: none; overflow-x: auto; box-shadow: inset var(--zero) var(--line-width) var(--zero) var(--line); background: var(--panel); scrollbar-width: none; }  /* the strip's top line runs the full width; each thumb also draws it, on the same pixel row */
  .thumb { position: relative; flex: none; width: var(--thumb); height: var(--thumb); padding: var(--zero); border: var(--zero); border-top: var(--line-width) solid var(--line); border-right: var(--line-width) solid var(--line); background: var(--raised); cursor: pointer; }
  .thumb:is(.on, :hover) { z-index: var(--raised-bar-layer); }  /* above the status bar, whose top line is the strip's bottom row */
  .thumb.on::after, .thumb:hover::after { content: ""; position: absolute; inset: calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero) calc(-1 * var(--line-width)); border: var(--line-width) solid var(--strong-line); pointer-events: none; }  /* top, right: its own lines (outside the padding box); left: the neighbour's line; bottom: the status bar's */
  .thumb.on::after { border-color: var(--accent); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .thumb:first-child:is(.on, :hover)::after { left: var(--zero); }  /* the window edge: no neighbour line to cover */
  .three { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-small); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); }
  .three iconify-icon { transform: scale(var(--button-icon-scale)); }
</style>
