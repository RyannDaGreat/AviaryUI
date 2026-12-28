<!--
  NavigatorPanel: a small picture of the whole document with the visible part outlined (SvelteLib MiniMap). Press or drag on
  it to move the view there. Below: the zoom as a slider and a field.
-->
<script>
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import Slider from "./Slider.svelte";
  import {app, activeEditor} from "../state/app.svelte.js";
  import {compositeImage} from "../state/render.js";
  import {imageToCanvas} from "../engine/io.js";
  import {fitView, freeArea, zoomTo} from "../commands/view.js";
  import {runCommand} from "../commands/registry.js";

  const PICTURE_PIXELS = 256;  // the navigator picture's longest side, in image pixels; also the map's size until its box is measured (a size of 0 makes the map's outline strokes infinite)
  const REFRESH_MS = 300;  // the picture is redrawn this long after the last change
  let editor = $derived(activeEditor());
  let picture = $state(null), timer = null, shown = null;
  let box = $state(), mapWidth = $state(0);

  /**
   * Pure function. The area a MiniMap shows: the document united with the visible rectangle (same formula as MiniMap).
   *
   * @example unionBounds({zoom: 1, panX: 0, panY: 0}, 100, 50, {x: 0, y: 0, w: 100, h: 50}) // {x: 0, y: 0, w: 100, h: 50}
   * @example unionBounds({zoom: 1, panX: 50, panY: 0}, 100, 50, {x: 0, y: 0, w: 100, h: 50}) // {x: -50, y: 0, w: 150, h: 50}
   */
  function unionBounds(view, width, height, world) {
    const visibleX = -view.panX / view.zoom, visibleY = -view.panY / view.zoom;
    const x = Math.min(world.x, visibleX), y = Math.min(world.y, visibleY);
    return {x, y, w: Math.max(world.x + world.w, visibleX + width / view.zoom) - x, h: Math.max(world.y + world.h, visibleY + height / view.zoom) - y};
  }

  $effect(() => {  // redraw the picture shortly after the document changes
    if (!editor) { picture = null; return; }
    void [editor.generation, editor.id];
    clearTimeout(timer);
    timer = setTimeout(() => {
      const image = compositeImage(editor);
      const scale = PICTURE_PIXELS / Math.max(image.width, image.height);
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(image.width * scale)); small.height = Math.max(1, Math.round(image.height * scale));
      const ctx = small.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imageToCanvas(image), 0, 0, small.width, small.height);
      picture = small.toDataURL();
    }, REFRESH_MS);
    return () => clearTimeout(timer);
  });

  /** Command. Centre the view on the document point under the pointer. */
  function aim(event) {
    if (!(event.buttons & 1) || !box || !editor) return;
    const rect = box.querySelector("svg").getBoundingClientRect(), view = editor.view;
    const world = {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height};
    const union = unionBounds(view, app.viewportSize.w, app.viewportSize.h, world);
    const x = union.x + (event.clientX - rect.left) / rect.width * union.w, y = union.y + (event.clientY - rect.top) / rect.height * union.h;
    const area = freeArea();
    view.panX = area.x + area.w / 2 - x * view.zoom;
    view.panY = area.y + area.h / 2 - y * view.zoom;
  }
</script>

<div class="panel">
  {#if editor}
    <!-- svelte-ignore a11y_no_static_element_interactions (a pointing surface: the keyboard has the zoom and fit commands) -->
    <div class="map" bind:this={box} bind:clientWidth={mapWidth} onpointerdown={event => { event.currentTarget.setPointerCapture(event.pointerId); aim(event); }} onpointermove={aim}>
      <MiniMap viewport={editor.view} containerWidth={app.viewportSize.w} containerHeight={app.viewportSize.h} worldBounds={{x: 0, y: 0, w: editor.doc.width, h: editor.doc.height}} maxSize={mapWidth || PICTURE_PIXELS}>
        {#snippet children()}{#if picture}<image href={picture} x="0" y="0" width={editor.doc.width} height={editor.doc.height} preserveAspectRatio="none" />{/if}{/snippet}
      </MiniMap>
    </div>
    <div class="theme-toolbar">
      <!-- min 1: the slider works in whole percent and the zoom commands do not stop a zoom of 0 (no inverse); the wheel zooms further out -->
      <Slider label="Zoom" value={Math.round(editor.view.zoom * 100)} min={1} max={800} step={1} unit="%" class="bar-fill" beyond oninput={value => zoomTo(editor, value / 100)} />
      <button class="theme-control sq-2" type="button" onclick={() => fitView(editor)}>Fit</button>
      <button class="theme-control sq-2" type="button" onclick={() => runCommand("view.actual")}>100%</button>
    </div>
  {:else}<p class="note">No document is open.</p>{/if}
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); background: var(--panel); border-left: var(--line-width) solid var(--line); }
  .map { display: grid; place-items: center; cursor: crosshair; touch-action: none; }
  .map :global(.minimap) { --minimap-bg: var(--canvas); --minimap-world-fill: transparent; --minimap-world-stroke: var(--strong-line); --minimap-viewport-fill: transparent; --minimap-viewport-stroke: var(--accent); }
  .note { margin: var(--space-large); color: var(--muted); }
</style>
