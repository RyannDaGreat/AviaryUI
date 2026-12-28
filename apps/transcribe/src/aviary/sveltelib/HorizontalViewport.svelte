<!--
  HorizontalViewport [visual, general] — one-dimensional scroll and zoom.

  Copied from SvelteLib (github.com/RyannDaGreat/SvelteLib, src/lib/HorizontalViewport.svelte) and changed for Penguin
  Transcribe (Aviary style):
  - Style: Aviary tokens only. The navigator is half a square tall and draws one bottom line; the window draws its two side
    lines, offset one line outward so its interior is exactly the visible interval and, at fit, its lines lie on the host
    pane's own edges (single stroke). Window fill is an accent mix. Every value can still be overridden by the
    --horizontal-viewport-* tokens.
  - Exported commands for hosts: zoomAt(factor, focalFraction), fit(), scrollTo(scrollLeft).
  - viewportWidth is bindable (read it, do not write it).
  - Props: `refit` ("always" = the original: every content or container width change refits; "fitted" = refit only when
    the view showed the whole content, otherwise keep the zoom). `wheelZoom`: a plain vertical wheel zooms too (mouse
    wheels have no pinch). `navigator`: a snippet drawn under the navigator window (an overview).
  - Wheel deltas in lines or pages are converted to pixels, so a mouse wheel in line mode zooms as much as a trackpad.
  - A scale that would make the extent wider than browsers can lay out is bounded (MAX_EXTENT_WIDTH). When a zoom is
    bounded, the focal point stays put.
  - The extent is a one-cell grid, so a child can fill the full height.
  - A press on the overview outside the window centres the window there and drags on (jumpNavigator).
  - Navigator buttons: tabindex -1 (pointer gestures only; hosts give keyboard zoom), touch-action none (touch drags).

  Usage:
    <HorizontalViewport contentWidth={2400} bind:scale bind:scrollLeft>
      {#snippet children(viewport)}
        <MyContent scale={viewport.scale} />
      {/snippet}
    </HorizontalViewport>
-->
<script>
  import { onDestroy, untrack } from "svelte";

  const ZOOM_SENSITIVITY = 0.01;  // zoom doubles per 100 px of wheel delta
  const WHEEL_LINE_PIXELS = 16;  // a "line" wheel step (Firefox mouse wheels) in pixels: one line of normal text
  // Browsers stop laying out elements wider than about 17.9 million px (Firefox) or 33.5 million px (Chrome); past that the
  // extent and scrollLeft are clamped and the view breaks. This is the only upper bound on the scale.
  const MAX_EXTENT_WIDTH = 16_000_000;
  const FIT_TOLERANCE = 1e-9;  // scale arithmetic round-trips through divisions; a scale this close to fit is fit

  let {
    /** Unscaled content width in CSS pixels. */
    contentWidth,
    /** Layout scale, bounded by complete-content fit (below) and MAX_EXTENT_WIDTH (above). */
    scale = $bindable(1),
    /** Native horizontal scroll offset in CSS pixels. */
    scrollLeft = $bindable(0),
    /** Visible width in CSS pixels (read only). */
    viewportWidth = $bindable(0),
    /** "always": refit on every width change. "fitted": refit only if the whole content was shown. */
    refit = "always",
    /** A plain vertical wheel zooms about the pointer (Ctrl-wheel and pinch always zoom). */
    wheelZoom = false,
    /** Called after viewport state changes. */
    onchange = undefined,
    /** Optional snippet drawn inside the navigator, under its window. */
    navigator = undefined,
    children,
  } = $props();

  let scrollElement;
  let navigatorElement;
  let navigatorDrag = $state("");
  let dragStartX = 0;
  let dragStart = 0;
  let dragEnd = 0;
  let deferredScrollFrame = 0;
  let fitScaleAtLastChange = 1;

  const minimumScale = $derived(contentWidth > 0 && viewportWidth > 0 ? viewportWidth / contentWidth : 1);
  const maximumScale = $derived(Math.max(minimumScale, contentWidth > 0 ? MAX_EXTENT_WIDTH / contentWidth : 1));
  const totalWidth = $derived(contentWidth * scale);
  const visibleStart = $derived(scale > 0 ? scrollLeft / scale : 0);
  const visibleWidth = $derived(scale > 0 ? viewportWidth / scale : contentWidth);
  const navigatorLeft = $derived(contentWidth > 0 ? visibleStart / contentWidth * 100 : 0);
  const navigatorWidth = $derived(contentWidth > 0 ? Math.min(100, visibleWidth / contentWidth * 100) : 100);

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
    const width = view.end - view.start;
    const focal = view.start + focalFraction * width;
    const nextWidth = clamp(width / factor, 0, worldWidth);
    const start = clamp(focal - focalFraction * nextWidth, 0, worldWidth - nextWidth);
    return { start, end: start + nextWidth };
  }

  /**
   * Pure function. A wheel delta in CSS pixels, whatever unit the browser reported it in.
   *
   * @param {number} delta - WheelEvent deltaX or deltaY
   * @param {number} deltaMode - WheelEvent.deltaMode (0 pixels, 1 lines, 2 pages)
   * @param {number} pageWidth - Pixels in one page
   * @returns {number}
   *
   * @example wheelPixels(3, 1, 800) // 48  (three lines)
   * @example wheelPixels(-120, 0, 800) // -120
   */
  function wheelPixels(delta, deltaMode, pageWidth) {
    return delta * [1, WHEEL_LINE_PIXELS, pageWidth][deltaMode];
  }

  /** Command. Reports the current controlled viewport. */
  function report() {
    onchange?.({ scale, scrollLeft, viewportWidth, contentWidth });
  }

  /** Command. Cancels the pending post-layout scroll write. */
  function cancelDeferredScroll() {
    if (!deferredScrollFrame) return;
    cancelAnimationFrame(deferredScrollFrame);
    deferredScrollFrame = 0;
  }

  /** Command. Writes horizontal scroll after the changed extent has laid out. */
  function deferScrollWrite() {
    cancelDeferredScroll();
    deferredScrollFrame = requestAnimationFrame(() => {
      deferredScrollFrame = 0;
      scrollElement.scrollLeft = scrollLeft;
    });
  }

  /**
   * Command. Applies a bounded scale and a legal native scroll offset. If the scale is bounded, the world point at
   * focalFraction of the viewport stays where the request put it.
   *
   * @param {number} nextScale - Requested scale
   * @param {number} nextScrollLeft - Requested scroll offset at that scale
   * @param {boolean} [deferScroll] - Write the native scroll after layout (the extent width changes)
   * @param {number} [focalFraction] - Viewport fraction kept fixed if the scale is bounded
   */
  function setView(nextScale, nextScrollLeft, deferScroll = false, focalFraction = 0.5) {
    const bounded = clamp(nextScale, minimumScale, maximumScale);
    const focalOffset = focalFraction * viewportWidth;
    const scrolled = bounded === nextScale ? nextScrollLeft : (nextScrollLeft + focalOffset) / nextScale * bounded - focalOffset;
    scale = bounded;
    scrollLeft = clamp(scrolled, 0, Math.max(0, contentWidth * scale - viewportWidth));
    if (deferScroll) deferScrollWrite();
    else {
      cancelDeferredScroll();
      scrollElement.scrollLeft = scrollLeft;
    }
    report();
  }

  /**
   * Command. Zooms by a factor about a point of the viewport.
   *
   * @param {number} factor - Above 1 zooms in, below 1 zooms out
   * @param {number} focalFraction - Viewport fraction in [0, 1] that stays put
   */
  export function zoomAt(factor, focalFraction) {
    if (contentWidth <= 0 || viewportWidth <= 0) return;
    const fraction = clamp(focalFraction, 0, 1);
    const view = zoomWindow({ start: visibleStart, end: visibleStart + visibleWidth }, fraction, factor, contentWidth);
    if (view.end <= view.start) return;
    const nextScale = viewportWidth / (view.end - view.start);
    setView(nextScale, view.start * nextScale, true, fraction);
  }

  /** Command. Shows the complete content. */
  export function fit() {
    if (viewportWidth > 0) setView(minimumScale, 0, true);
  }

  /**
   * Command. Scrolls to an offset (clamped to the extent) at the current scale.
   *
   * @param {number} nextScrollLeft - Scroll offset in CSS pixels
   */
  export function scrollTo(nextScrollLeft) {
    if (viewportWidth > 0) setView(scale, nextScrollLeft);
  }

  /** Command. Synchronizes controlled state from a native scroll event. */
  function handleScroll(event) {
    scrollLeft = event.currentTarget.scrollLeft;
    report();
  }

  /** Command. Zooms about the pointer or pans from horizontal wheel input. */
  function handleWheel(event) {
    if (contentWidth <= 0 || viewportWidth <= 0) return;
    const deltaX = wheelPixels(event.deltaX, event.deltaMode, viewportWidth);
    const deltaY = wheelPixels(event.deltaY, event.deltaMode, viewportWidth);
    const verticalZoom = wheelZoom && !event.shiftKey && Math.abs(deltaY) > Math.abs(deltaX);
    if (event.ctrlKey || verticalZoom) {
      event.preventDefault();
      const rect = scrollElement.getBoundingClientRect();
      zoomAt(Math.pow(2, -deltaY * ZOOM_SENSITIVITY), (event.clientX - rect.left) / rect.width);
      return;
    }
    const delta = deltaX || (event.shiftKey ? deltaY : 0);
    if (!delta) return;
    event.preventDefault();
    setView(scale, scrollElement.scrollLeft + delta);
  }

  /** Command. Starts a navigator center-pan or edge-resize gesture. */
  function beginNavigatorDrag(kind, event) {
    event.preventDefault();
    navigatorDrag = kind;
    dragStartX = event.clientX;
    dragStart = visibleStart;
    dragEnd = visibleStart + visibleWidth;
    window.addEventListener("pointermove", moveNavigatorDrag);
    window.addEventListener("pointerup", endNavigatorDrag);
  }

  /** Command. A press on the overview outside the window puts the window's centre there, then drags like the thumb. */
  function jumpNavigator(event) {
    if (event.target.closest(".window")) return;
    const rect = navigatorElement.getBoundingClientRect();
    setView(scale, ((event.clientX - rect.left) / rect.width * contentWidth - visibleWidth / 2) * scale);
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
      setView(nextScale, start * nextScale, true, 1);
      return;
    }
    if (navigatorDrag !== "right") return;
    const end = clamp(dragEnd + delta, dragStart, contentWidth);
    if (end === dragStart) return;
    const nextScale = viewportWidth / (end - dragStart);
    setView(nextScale, dragStart * nextScale, true, 0);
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
      if (viewportWidth <= 0) return;
      const wasFitted = refit === "always" || scale <= fitScaleAtLastChange * (1 + FIT_TOLERANCE);
      if (wasFitted) setView(minimumScale, 0, true);
      else setView(scale, scrollLeft, true, 0);
      fitScaleAtLastChange = minimumScale;
    });
  });

  onDestroy(() => {
    cancelDeferredScroll();
    endNavigatorDrag();
  });
</script>

<div class="horizontal-viewport">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (pointer-only gesture; the host gives keyboard zoom) -->
  <div class="navigator" bind:this={navigatorElement} role="group" aria-label="Horizontal viewport navigator" onpointerdown={jumpNavigator}>
    {@render navigator?.()}
    <div class={["window", {dragging: navigatorDrag !== ""}]} style={`--window-left:${navigatorLeft}%;--window-width:${navigatorWidth}%`}>
      <button class="edge" type="button" tabindex="-1" aria-label="Resize viewport from left" onpointerdown={event => beginNavigatorDrag("left", event)}></button>
      <button class="thumb" type="button" tabindex="-1" aria-label="Pan viewport" onpointerdown={event => beginNavigatorDrag("pan", event)}></button>
      <button class="edge" type="button" tabindex="-1" aria-label="Resize viewport from right" onpointerdown={event => beginNavigatorDrag("right", event)}></button>
    </div>
  </div>
  <div class="scroll" bind:this={scrollElement} bind:clientWidth={viewportWidth} onscroll={handleScroll} onwheel={handleWheel}>
    <div class="extent" style={`width:${totalWidth}px`}>
      {@render children({ scale, scrollLeft, viewportWidth, contentWidth, minimumScale })}
    </div>
  </div>
</div>

<style>
  .horizontal-viewport {
    /* Half a square: tall enough to grab, and a simple fraction of the unit. */
    --navigator-height: var(--horizontal-viewport-navigator-height, calc(var(--toolbar-height) / 2));
    --navigator-line: var(--horizontal-viewport-line, var(--line));
    --navigator-line-width: var(--horizontal-viewport-line-width, var(--line-width));
    /* A quarter square at each end of the window resizes it; the middle pans. */
    --navigator-hit-width: var(--horizontal-viewport-hit-width, calc(var(--toolbar-height) / 4));
    /* The visible interval: a quiet accent wash at rest, stronger under the pointer or while dragged. */
    --navigator-window: var(--horizontal-viewport-window, color-mix(in srgb, var(--accent) 18%, transparent));
    --navigator-window-active: var(--horizontal-viewport-window-active, color-mix(in srgb, var(--accent) 32%, transparent));
    display: grid;
    grid-template-rows: var(--navigator-height) minmax(0, 1fr);
    width: var(--full);
    height: var(--full);
  }

  .scroll {
    min-width: 0;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .extent {
    display: grid;  /* one cell: the child stretches to the full height (min-height alone gives it no height to fill) */
    min-height: var(--full);
  }

  .navigator {
    position: relative;
    border-bottom: var(--navigator-line-width) solid var(--navigator-line);
  }

  .window {
    position: absolute;
    inset-block: 0;
    /* Side lines sit one line outside the interval: the interior is exactly the visible part, and at fit the lines fall on
       the host pane's edges instead of doubling them. */
    left: calc(var(--window-left) - var(--navigator-line-width));
    width: calc(var(--window-width) + 2 * var(--navigator-line-width));
    box-sizing: border-box;
    display: grid;
    grid-template-columns: var(--navigator-hit-width) minmax(0, 1fr) var(--navigator-hit-width);
    border-inline: var(--navigator-line-width) solid var(--navigator-line);
    background: var(--navigator-window);
  }

  .window:hover,
  .window.dragging {
    background: var(--navigator-window-active);
  }

  .edge,
  .thumb {
    min-height: 0;
    padding: 0;
    border: 0;
    background: transparent;
    touch-action: none;
  }

  .edge {
    cursor: ew-resize;
  }

  .thumb {
    cursor: grab;
  }

  .window.dragging .thumb {
    cursor: grabbing;
  }
</style>
