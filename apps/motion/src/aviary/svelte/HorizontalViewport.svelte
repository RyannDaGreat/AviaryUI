<!--
  HorizontalViewport [visual, general] — one-dimensional scroll and zoom.

  Horizontal wheel input (or Shift-wheel) pans; Ctrl-wheel or a trackpad pinch zooms about the pointer. The navigator
  window pans from its center and zooms from either edge; a press on the navigator outside the window centres it there.

  Usage:
    <HorizontalViewport contentWidth={120} bind:scale bind:scrollLeft gutter={160}>
      {#snippet overview()}<MiniMap />{/snippet}
      {#snippet children(viewport)}
        <MyContent scale={viewport.scale} />
      {/snippet}
    </HorizontalViewport>

  Penguin Motion changes (copied from SvelteLib src/lib/HorizontalViewport.svelte):
  - Virtual: the content is not laid out at its full scaled width. The child gets {scale, scrollLeft, viewportWidth}
    and draws only what is visible. A laid-out extent cannot exceed the browser's largest element (about 2^25 px in
    Chrome), which would cap zoom on long timelines; this way zoom has no limit (single frames of an hour-long edit).
  - Fits the whole content once, on first layout. Later content or width changes only re-clamp the view (the original
    refit on every content change, which would reset the zoom after every timeline edit).
  - `gutter`: pixels at the content's left (track headers) that are not part of the zoomed axis; the zoom focal point
    and viewportWidth exclude it. `trailing`: the same at the right (a vertical scroll bar). The navigator spans the
    whole width.
  - The navigator strip sits below the content, where a horizontal scroll bar would be (timeline: it reads as one).
  - `overview` snippet: drawn inside the navigator strip, under its window (a minimap of the content).
  - Restyled with Aviary tokens: one-pixel lines, an accent window, the strip sharing the line above it.
  - A press on the strip outside the window jumps the window there.
  - The window shows at least NAVIGATOR_MIN_WINDOW wide so it stays visible and grabbable when zoomed far in.
-->
<script>
  import { onDestroy, untrack } from "svelte";

  const ZOOM_SENSITIVITY = 0.01;  // wheel delta to zoom exponent: 100 delta units (one mouse notch) zooms 2x
  const NAVIGATOR_MIN_WINDOW = 8;  // px: below this the window would vanish (one frame of an hour is far under a pixel)

  let {
    /** Content width in content units (e.g. seconds). */
    contentWidth,
    /** Pixels per content unit, bounded only by complete-content fit. */
    scale = $bindable(1),
    /** Pixels from content 0 to the zoomed area's left edge. */
    scrollLeft = $bindable(0),
    /** Pixels at the left of the content area outside the zoomed axis. */
    gutter = 0,
    /** Pixels at the right of the content area outside the zoomed axis (a vertical scroll bar). */
    trailing = 0,
    /** Called after viewport state changes. */
    onchange = undefined,
    overview = undefined,
    children,
  } = $props();

  let contentElement;
  let navigatorElement;
  let width = $state(0);
  let navigatorWidthPx = $state(0);
  let navigatorDrag = $state("");
  let dragStartX = 0;
  let dragStart = 0;
  let dragEnd = 0;
  let fitted = false;

  const viewportWidth = $derived(Math.max(0, width - gutter - trailing));
  const minimumScale = $derived(contentWidth > 0 && viewportWidth > 0 ? viewportWidth / contentWidth : 1);
  const visibleStart = $derived(scale > 0 ? scrollLeft / scale : 0);
  const visibleWidth = $derived(scale > 0 ? viewportWidth / scale : contentWidth);
  const windowBox = $derived(navigatorWindow(visibleStart, visibleWidth, contentWidth, navigatorWidthPx));

  /**
   * Pure function. Clamps a number to an inclusive interval.
   *
   * @param {number} value - Value to clamp
   * @param {number} minimum - Inclusive lower bound
   * @param {number} maximum - Inclusive upper bound
   * @returns {number}
   *
   * @example clamp(12, 0, 10) // 10
   */
  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  /**
   * Pure function. Zooms an interval about a fractional focal point.
   *
   * @param {{start:number,end:number}} view - Visible world interval
   * @param {number} focalFraction - Focal position in [0, 1]
   * @param {number} factor - Multiplicative zoom factor
   * @param {number} worldWidth - Complete world width
   * @returns {{start:number,end:number}}
   *
   * @example zoomWindow({start:0,end:100}, 0.5, 2, 100) // {start:25,end:75}
   */
  function zoomWindow(view, focalFraction, factor, worldWidth) {
    const span = view.end - view.start;
    const focal = view.start + focalFraction * span;
    const nextWidth = clamp(span / factor, 0, worldWidth);
    const start = clamp(focal - focalFraction * nextWidth, 0, worldWidth - nextWidth);
    return { start, end: start + nextWidth };
  }

  /**
   * Pure function. The navigator window's left and width in pixels, at least NAVIGATOR_MIN_WINDOW wide (centred on the
   * visible interval) and kept inside the strip.
   *
   * @param {number} start - Visible start (content units)
   * @param {number} span - Visible width (content units)
   * @param {number} world - Content width
   * @param {number} strip - Strip width in pixels
   * @returns {{left: number, width: number}}
   *
   * @example navigatorWindow(25, 50, 100, 200) // {left: 50, width: 100}
   * @example navigatorWindow(50, 0.001, 100, 200) // {left: 96, width: 8}
   */
  function navigatorWindow(start, span, world, strip) {
    if (!(world > 0) || !(strip > 0)) return { left: 0, width: strip };
    const exact = Math.min(strip, span / world * strip);
    const shown = Math.max(NAVIGATOR_MIN_WINDOW, exact);
    const center = (start + span / 2) / world * strip;
    return { left: clamp(center - shown / 2, 0, strip - shown), width: shown };
  }

  /** Command. Reports the current controlled viewport. */
  function report() {
    onchange?.({ scale, scrollLeft, viewportWidth, contentWidth });
  }

  /** Command. Applies a fit-bounded scale and a scroll offset inside the content. */
  function setView(nextScale, nextScrollLeft) {
    scale = Math.max(minimumScale, nextScale);
    scrollLeft = clamp(nextScrollLeft, 0, Math.max(0, contentWidth * scale - viewportWidth));
    report();
  }

  /** Command. Zooms about the pointer or pans from horizontal wheel input. */
  function handleWheel(event) {
    if (contentWidth <= 0 || viewportWidth <= 0) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const rect = contentElement.getBoundingClientRect();
      const view = zoomWindow(
        { start: visibleStart, end: visibleStart + visibleWidth },
        clamp((event.clientX - rect.left - gutter) / viewportWidth, 0, 1),
        Math.pow(2, -event.deltaY * ZOOM_SENSITIVITY),
        contentWidth,
      );
      if (view.end <= view.start) return;
      const nextScale = viewportWidth / (view.end - view.start);
      setView(nextScale, view.start * nextScale);
      return;
    }
    const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    if (!delta) return;
    event.preventDefault();
    setView(scale, scrollLeft + delta);
  }

  /** Command. Starts a navigator center-pan or edge-resize gesture. */
  function beginNavigatorDrag(kind, event) {
    event.preventDefault();
    event.stopPropagation();
    navigatorDrag = kind;
    dragStartX = event.clientX;
    dragStart = visibleStart;
    dragEnd = visibleStart + visibleWidth;
    window.addEventListener("pointermove", moveNavigatorDrag);
    window.addEventListener("pointerup", endNavigatorDrag);
  }

  /** Command. A press on the strip outside the window centres the window there, then pans with the pointer. */
  function jumpNavigator(event) {
    const rect = navigatorElement.getBoundingClientRect();
    const center = (event.clientX - rect.left) / rect.width * contentWidth;
    setView(scale, (center - visibleWidth / 2) * scale);
    beginNavigatorDrag("pan", event);
  }

  /** Command. Maps navigator pointer movement to the visible world interval. */
  function moveNavigatorDrag(event) {
    const delta = (event.clientX - dragStartX) / navigatorElement.clientWidth * contentWidth;
    if (navigatorDrag === "pan") {
      setView(scale, (dragStart + delta) * scale);
      return;
    }
    if (navigatorDrag === "left") {
      const start = clamp(dragStart + delta, 0, dragEnd);
      if (start === dragEnd) return;
      const nextScale = viewportWidth / (dragEnd - start);
      setView(nextScale, start * nextScale);
      return;
    }
    if (navigatorDrag !== "right") return;
    const end = clamp(dragEnd + delta, dragStart, contentWidth);
    if (end === dragStart) return;
    const nextScale = viewportWidth / (end - dragStart);
    setView(nextScale, dragStart * nextScale);
  }

  /** Command. Releases the active navigator gesture and its window listeners. */
  function endNavigatorDrag() {
    navigatorDrag = "";
    window.removeEventListener("pointermove", moveNavigatorDrag);
    window.removeEventListener("pointerup", endNavigatorDrag);
  }

  $effect(() => {
    contentWidth;
    viewportWidth;
    untrack(() => {
      if (viewportWidth <= 0 || contentWidth <= 0) return;
      if (!fitted) { fitted = true; setView(minimumScale, 0); }
      else setView(scale, scrollLeft);
    });
  });

  onDestroy(endNavigatorDrag);
</script>

<div class="horizontal-viewport">
  <div class="content" bind:this={contentElement} bind:clientWidth={width} onwheel={handleWheel}>
    {@render children({ scale, scrollLeft, viewportWidth, contentWidth, minimumScale })}
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="navigator" bind:this={navigatorElement} bind:clientWidth={navigatorWidthPx} role="group" aria-label="Overview" onpointerdown={jumpNavigator}>
    {@render overview?.()}
    <div class="window" class:dragging={navigatorDrag} style:left="{windowBox.left}px" style:width="{windowBox.width}px">
      <button class="edge" type="button" aria-label="Zoom from left" onpointerdown={event => beginNavigatorDrag("left", event)}></button>
      <button class="thumb" type="button" aria-label="Pan view" onpointerdown={event => beginNavigatorDrag("pan", event)}></button>
      <button class="edge" type="button" aria-label="Zoom from right" onpointerdown={event => beginNavigatorDrag("right", event)}></button>
    </div>
  </div>
</div>

<style>
  .horizontal-viewport {
    --navigator-hit: calc(var(--toolbar-height) / 4);  /* each window edge's grab zone */
    display: grid;
    grid-template-rows: minmax(var(--zero), 1fr) var(--horizontal-viewport-navigator-height, calc(var(--toolbar-height) / 2));
    width: var(--full);
    height: var(--full);
  }

  .content {
    position: relative;
    min-width: var(--zero);
    min-height: var(--zero);
    overflow: hidden;
  }

  .navigator {
    position: relative;
    overflow: hidden;
    background: var(--panel);
    box-shadow: inset var(--zero) var(--line-width) var(--line);  /* its top line is the content's bottom line */
    cursor: pointer;
  }

  .window {
    position: absolute;
    inset-block: var(--zero);
    display: grid;
    grid-template-columns: var(--navigator-hit) minmax(var(--zero), 1fr) var(--navigator-hit);
    border: var(--line-width) solid var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }

  .window:hover, .window.dragging { background: color-mix(in srgb, var(--accent) 26%, transparent); }

  .edge,
  .thumb {
    min-width: var(--zero);
    min-height: var(--zero);
    padding: var(--zero);
    border: var(--zero);
    background: transparent;
  }

  .edge { cursor: ew-resize; }
  .thumb { cursor: grab; }
  .dragging .thumb { cursor: grabbing; }
</style>
