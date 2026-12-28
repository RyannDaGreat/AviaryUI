<!--
  PanZoom [headless, general] — viewport controller. Copied from SvelteLib src/lib/PanZoom.svelte (commit d6ff5de).

  Owns pan/zoom transform state and renders nothing itself: it passes the viewport and actions to its children.
  Changes from SvelteLib (Penguin Console):
    - a mouse wheel (whole notches, no sideways delta) zooms about the pointer; a trackpad's two-finger scroll still pans
      and its pinch (ctrl+wheel) still zooms;
    - middle-button drag and Space + left drag pan (the drag is taken in the capture phase, so a child canvas never
      sees it as a paint stroke);
    - zoomToFit takes a margin (0 = fill exactly); centerOn(x, y) keeps the zoom; onactions hands the actions out once.

  Usage:
    <PanZoom>
      {#snippet children(viewport, actions)}
        <canvas ... />
        <button onclick={() => actions.zoomToFit({x: 0, y: 0, w: 1024, h: 512})}>Fit</button>
      {/snippet}
    </PanZoom>
-->
<script>
  import {onMount} from "svelte";

  /**
   * @typedef {Object} Viewport
   * @property {number} zoom
   * @property {number} panX
   * @property {number} panY
   */

  const MOUSE_NOTCH_MIN = 50;  // a mouse wheel notch is 100 (Chrome) or 120 (some Windows drivers) CSS px; trackpad scrolls arrive in small fractional steps

  /**
   * Pure function. Exponential zoom factor from a wheel delta.
   *
   * @param {number} deltaY
   * @param {number} sensitivity
   * @returns {number}
   *
   * @example expZoomFactor(100, 0.01) // 0.5 (zoom out)
   * @example expZoomFactor(-100, 0.01) // 2 (zoom in)
   */
  function expZoomFactor(deltaY, sensitivity) {
    return Math.pow(2, -deltaY * sensitivity);
  }

  /**
   * Pure function. Clamp value to [min, max].
   *
   * @example clamp(200, 1, 100) // 100
   */
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Pure function. Screen coords to world coords.
   *
   * @example screenToWorldPure(100, 100, {zoom: 2, panX: 50, panY: 50}) // {x: 25, y: 25}
   */
  function screenToWorldPure(screenX, screenY, vp) {
    return {x: (screenX - vp.panX) / vp.zoom, y: (screenY - vp.panY) / vp.zoom};
  }

  /**
   * Pure function. World coords to screen coords.
   *
   * @example worldToScreenPure(25, 25, {zoom: 2, panX: 50, panY: 50}) // {x: 100, y: 100}
   */
  function worldToScreenPure(worldX, worldY, vp) {
    return {x: worldX * vp.zoom + vp.panX, y: worldY * vp.zoom + vp.panY};
  }

  /**
   * Pure function. New viewport zoomed towards a screen point (the point stays fixed).
   *
   * @example zoomTowards(100, 100, 2, {zoom: 1, panX: 0, panY: 0}) // {zoom: 2, panX: -100, panY: -100}
   */
  function zoomTowards(screenX, screenY, newZoom, vp) {
    const world = screenToWorldPure(screenX, screenY, vp);
    return {zoom: newZoom, panX: screenX - world.x * newZoom, panY: screenY - world.y * newZoom};
  }

  /**
   * Pure function. Apply a pan delta to a viewport.
   *
   * @example pan({zoom: 1, panX: 0, panY: 0}, 10, 20) // {zoom: 1, panX: -10, panY: -20}
   */
  function pan(vp, deltaX, deltaY) {
    return {zoom: vp.zoom, panX: vp.panX - deltaX, panY: vp.panY - deltaY};
  }

  /**
   * Pure function. Does a wheel event come from a mouse wheel (whole notches, vertical only) rather than a trackpad?
   *
   * @param {{deltaMode: number, deltaX: number, deltaY: number}} event
   * @returns {boolean}
   *
   * @example isMouseWheel({deltaMode: 0, deltaX: 0, deltaY: 100}) // true
   * @example isMouseWheel({deltaMode: 0, deltaX: 0.5, deltaY: 3.2}) // false
   */
  function isMouseWheel(event) {
    return event.deltaMode !== 0 || (event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= MOUSE_NOTCH_MIN);
  }

  /**
   * Pure function. Euclidean distance between two touch points.
   *
   * @example touchDistance({clientX: 0, clientY: 0}, {clientX: 3, clientY: 4}) // 5
   */
  function touchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  /**
   * Pure function. Midpoint between two touches relative to an element rect.
   *
   * @example touchMidpoint({clientX: 0, clientY: 0}, {clientX: 100, clientY: 100}, {left: 0, top: 0}) // {x: 50, y: 50}
   */
  function touchMidpoint(t1, t2, rect) {
    return {x: (t1.clientX + t2.clientX) / 2 - rect.left, y: (t1.clientY + t2.clientY) / 2 - rect.top};
  }

  /**
   * Pure function. Viewport from a pinch gesture's start state and its current distance and midpoint.
   *
   * @example calcPinchZoom({initialDist: 10, initialZoom: 1, initialPanX: 0, initialPanY: 0, initialMidX: 0, initialMidY: 0}, 20, {x: 0, y: 0}, 0.1, 10) // {zoom: 2, panX: 0, panY: 0}
   */
  function calcPinchZoom(pinch, currentDist, currentMid, minZoom, maxZoom) {
    const newZoom = clamp(pinch.initialZoom * currentDist / pinch.initialDist, minZoom, maxZoom);
    const world = screenToWorldPure(pinch.initialMidX, pinch.initialMidY, {zoom: pinch.initialZoom, panX: pinch.initialPanX, panY: pinch.initialPanY});
    return {zoom: newZoom, panX: currentMid.x - world.x * newZoom, panY: currentMid.y - world.y * newZoom};
  }

  /**
   * Pure function. Ease-out cubic.
   *
   * @example easeOutCubic(0.5) // 0.875
   */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  const IDENTITY = {zoom: 1, panX: 0, panY: 0};

  let {
    /** @type {number} */ minZoom = 0.01,
    /** @type {number} */ maxZoom = 1_000_000,
    /** @type {number} */ zoomSensitivity = 0.01,  // trackpad pinch (ctrl+wheel)
    /** @type {number} */ mouseZoomSensitivity = 0.003,  // a 100 px wheel notch zooms by 2^0.3 ≈ 1.23x
    /** @type {number} */ animationDuration = 300,
    /** @type {boolean} */ enableTouch = true,
    /** @type {boolean} */ active = true,
    /** @type {(vp: Viewport) => void} */ onviewport = undefined,
    /** @type {(actions: object) => void} called once with the actions, for callers that act outside the snippet */ onactions = undefined,
    children,
  } = $props();

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let spaceHeld = $state(false);
  let dragging = $state(false);

  /** @type {HTMLDivElement|undefined} */
  let containerEl = $state(undefined);

  let pinchState = null;  // internal bookkeeping, not reactive
  let dragState = null;
  let animationId = null;

  /** Query. The current viewport. */
  function viewport() {
    return {zoom, panX, panY};
  }

  /** Command. Sets the viewport and reports it. */
  function applyState(vp) {
    zoom = vp.zoom; panX = vp.panX; panY = vp.panY;
    onviewport?.(viewport());
  }

  /** Command. Animates the viewport to a target. */
  function animateTo(target) {
    if (animationId) cancelAnimationFrame(animationId);
    const start = viewport(), startTime = performance.now();
    function tick(now) {
      const t = Math.min((now - startTime) / animationDuration, 1), e = easeOutCubic(t);
      applyState({zoom: start.zoom + (target.zoom - start.zoom) * e, panX: start.panX + (target.panX - start.panX) * e, panY: start.panY + (target.panY - start.panY) * e});
      animationId = t < 1 ? requestAnimationFrame(tick) : null;
    }
    animationId = requestAnimationFrame(tick);
  }

  // The actions handed to children (and to onactions): reset() and zoomTo(z) animate about the centre; zoomToFit(rect,
  // margin) animates to show a world rect; centerOn(x, y) moves a world point to the centre at the same zoom;
  // screenToWorld / worldToScreen convert points; setViewport(vp) sets the viewport at once.
  const actions = {
    reset() { animateTo(IDENTITY); },
    zoomTo(z) {
      if (!containerEl) return;
      const rect = containerEl.getBoundingClientRect();
      animateTo(zoomTowards(rect.width / 2, rect.height / 2, clamp(z, minZoom, maxZoom), viewport()));
    },
    zoomToFit(worldRect, margin = 0) {
      if (!containerEl) return;
      const cr = containerEl.getBoundingClientRect();
      const fitZoom = clamp(Math.min(cr.width / worldRect.w, cr.height / worldRect.h) * (1 - margin), minZoom, maxZoom);
      animateTo({zoom: fitZoom, panX: (cr.width - worldRect.w * fitZoom) / 2 - worldRect.x * fitZoom, panY: (cr.height - worldRect.h * fitZoom) / 2 - worldRect.y * fitZoom});
    },
    centerOn(wx, wy) {
      if (!containerEl) return;
      const cr = containerEl.getBoundingClientRect();
      applyState({zoom, panX: cr.width / 2 - wx * zoom, panY: cr.height / 2 - wy * zoom});
    },
    screenToWorld(sx, sy) { return screenToWorldPure(sx, sy, viewport()); },
    worldToScreen(wx, wy) { return worldToScreenPure(wx, wy, viewport()); },
    setViewport(vp) { applyState(vp); },
  };

  onMount(() => onactions?.(actions));

  /** Command. Wheel: mouse notch or pinch zooms about the pointer; trackpad scroll pans. */
  function handleWheel(e) {
    if (!active) return;
    e.preventDefault();
    const rect = containerEl.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (e.ctrlKey || isMouseWheel(e)) {
      const sensitivity = e.ctrlKey ? zoomSensitivity : mouseZoomSensitivity;
      applyState(zoomTowards(sx, sy, clamp(zoom * expZoomFactor(e.deltaY, sensitivity), minZoom, maxZoom), viewport()));
    } else applyState(pan(viewport(), e.deltaX, e.deltaY));
  }

  /** Command. Middle drag or Space + left drag starts a pan; the event stops here so children do not paint. */
  function handlePointerDown(e) {
    if (!active || !(e.button === 1 || (e.button === 0 && spaceHeld))) return;
    e.preventDefault(); e.stopPropagation();
    containerEl.setPointerCapture(e.pointerId);
    dragState = {id: e.pointerId, x: e.clientX, y: e.clientY};
    dragging = true;
  }

  /** Command. Pans by the pointer's movement while dragging. */
  function handlePointerMove(e) {
    if (!dragState || e.pointerId !== dragState.id) return;
    e.stopPropagation();
    applyState(pan(viewport(), dragState.x - e.clientX, dragState.y - e.clientY));
    dragState.x = e.clientX; dragState.y = e.clientY;
  }

  /** Command. Ends a pan drag. */
  function handlePointerUp(e) {
    if (!dragState || e.pointerId !== dragState.id) return;
    e.stopPropagation();
    dragState = null; dragging = false;
  }

  /** Command. Tracks Space (held = pan with the left button); Space never reaches the page or the running game. */
  function handleKey(e) {
    if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    spaceHeld = e.type === "keydown";
  }

  /** Command. A two-finger touch starts a pinch. */
  function handleTouchStart(e) {
    if (!active || !enableTouch || e.touches.length < 2) return;
    e.preventDefault();
    const mid = touchMidpoint(e.touches[0], e.touches[1], containerEl.getBoundingClientRect());
    pinchState = {initialZoom: zoom, initialPanX: panX, initialPanY: panY, initialDist: touchDistance(e.touches[0], e.touches[1]), initialMidX: mid.x, initialMidY: mid.y};
  }

  /** Command. Zooms and pans with the pinch. */
  function handleTouchMove(e) {
    if (!pinchState || !enableTouch || e.touches.length < 2) return;
    e.preventDefault();
    const mid = touchMidpoint(e.touches[0], e.touches[1], containerEl.getBoundingClientRect());
    applyState(calcPinchZoom(pinchState, touchDistance(e.touches[0], e.touches[1]), mid, minZoom, maxZoom));
  }

  /** Command. Ends the pinch. */
  function handleTouchEnd() { pinchState = null; }
</script>

<div
  class={["panzoom-container", {"pan-ready": spaceHeld, panning: dragging}]}
  bind:this={containerEl}
  onwheel={handleWheel}
  onpointerdowncapture={handlePointerDown}
  onpointermovecapture={handlePointerMove}
  onpointerupcapture={handlePointerUp}
  onpointercancelcapture={handlePointerUp}
  onkeydowncapture={handleKey}
  onkeyupcapture={handleKey}
  onblurcapture={() => { spaceHeld = false; }}
  ontouchstart={handleTouchStart}
  ontouchmove={handleTouchMove}
  ontouchend={handleTouchEnd}
  role="application"
  tabindex="-1"
>
  {@render children(viewport(), actions)}
</div>

<style>
  .panzoom-container { position: relative; width: var(--full); height: var(--full); overflow: hidden; touch-action: none; }  /* holds positioned children (minimap); clips panned content; gestures are ours */
  .pan-ready, .pan-ready :global(*) { cursor: grab !important; }
  .panning, .panning :global(*) { cursor: grabbing !important; }
</style>
