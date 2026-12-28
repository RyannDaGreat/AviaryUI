<!--
  PanZoom [headless, general] — viewport controller.

  Owns pan/zoom transform state. Handles wheel (trackpad pinch + two-finger pan),
  touch pinch-to-zoom, and animated transitions.
  Renders nothing itself — passes viewport state to children for consumer to apply.

  Usage:
    <PanZoom let:viewport let:reset>
      <MyCanvas {viewport} />
    </PanZoom>

  Or with snippet syntax:
    <PanZoom>
      {#snippet children(viewport, actions)}
        <canvas use:applyTransform={viewport} />
        <button onclick={actions.reset}>Reset</button>
        <button onclick={() => actions.zoomTo(2)}>2x</button>
      {/snippet}
    </PanZoom>
-->
<script>
  /**
   * @typedef {Object} Viewport
   * @property {number} zoom
   * @property {number} panX
   * @property {number} panY
   */

  /**
   * @typedef {Object} Actions
   * @property {() => void} reset - Animated reset to identity
   * @property {(z: number) => void} zoomTo - Animated zoom to level
   * @property {(rect: {x:number,y:number,w:number,h:number}) => void} zoomToFit - Animated zoom to fit rect
   * @property {(sx:number, sy:number) => {x:number,y:number}} screenToWorld
   * @property {(wx:number, wy:number) => {x:number,y:number}} worldToScreen
   */

  // -- Pure math (general) --------------------------------------------------

  /**
   * Pure function, general. Exponential zoom factor from wheel delta.
   *
   * @example expZoomFactor(100) // ~0.5 (zoom out)
   * @example expZoomFactor(-100) // ~2.0 (zoom in)
   * @example expZoomFactor(0) // 1.0 (no change)
   */
  function expZoomFactor(deltaY, sensitivity = 0.01) {
    return Math.pow(2, -deltaY * sensitivity);
  }

  /**
   * Pure function, general. Clamp value to [min, max].
   *
   * @example clamp(0.5, 1, 100) // 1
   * @example clamp(50, 1, 100) // 50
   * @example clamp(200, 1, 100) // 100
   */
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Pure function, general. Screen coords to world coords.
   *
   * @example screenToWorldPure(100, 100, {zoom:2, panX:50, panY:50}) // {x:25, y:25}
   * @example screenToWorldPure(0, 0, {zoom:1, panX:0, panY:0}) // {x:0, y:0}
   */
  function screenToWorldPure(screenX, screenY, vp) {
    return {
      x: (screenX - vp.panX) / vp.zoom,
      y: (screenY - vp.panY) / vp.zoom,
    };
  }

  /**
   * Pure function, general. World coords to screen coords.
   *
   * @example worldToScreenPure(25, 25, {zoom:2, panX:50, panY:50}) // {x:100, y:100}
   */
  function worldToScreenPure(worldX, worldY, vp) {
    return {
      x: worldX * vp.zoom + vp.panX,
      y: worldY * vp.zoom + vp.panY,
    };
  }

  /**
   * Pure function, general. New viewport zoomed towards a screen point (point stays fixed).
   *
   * @example zoomTowards(100, 100, 2, {zoom:1, panX:0, panY:0}) // {zoom:2, panX:-100, panY:-100}
   */
  function zoomTowards(screenX, screenY, newZoom, vp) {
    const world = screenToWorldPure(screenX, screenY, vp);
    return {
      zoom: newZoom,
      panX: screenX - world.x * newZoom,
      panY: screenY - world.y * newZoom,
    };
  }

  /**
   * Pure function, general. Apply pan delta to viewport.
   *
   * @example pan({zoom:1, panX:0, panY:0}, 10, 20) // {zoom:1, panX:-10, panY:-20}
   */
  function pan(vp, deltaX, deltaY) {
    return { zoom: vp.zoom, panX: vp.panX - deltaX, panY: vp.panY - deltaY };
  }

  /**
   * Pure function, general. Euclidean distance between two touch points.
   *
   * @example touchDistance({clientX:0,clientY:0}, {clientX:3,clientY:4}) // 5
   */
  function touchDistance(t1, t2) {
    const dx = t2.clientX - t1.clientX;
    const dy = t2.clientY - t1.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Pure function, general. Midpoint between two touches relative to element rect.
   *
   * @example touchMidpoint({clientX:0,clientY:0}, {clientX:100,clientY:100}, {left:0,top:0}) // {x:50, y:50}
   */
  function touchMidpoint(t1, t2, rect) {
    return {
      x: (t1.clientX + t2.clientX) / 2 - rect.left,
      y: (t1.clientY + t2.clientY) / 2 - rect.top,
    };
  }

  /** Pure function, general. Compute viewport from pinch gesture state. */
  function calcPinchZoom(pinch, currentDist, currentMid, minZoom, maxZoom) {
    const zoomDelta = currentDist / pinch.initialDist;
    const newZoom = clamp(pinch.initialZoom * zoomDelta, minZoom, maxZoom);
    const world = screenToWorldPure(pinch.initialMidX, pinch.initialMidY, {
      zoom: pinch.initialZoom,
      panX: pinch.initialPanX,
      panY: pinch.initialPanY,
    });
    return {
      zoom: newZoom,
      panX: currentMid.x - world.x * newZoom,
      panY: currentMid.y - world.y * newZoom,
    };
  }

  /**
   * Pure function, general. Ease-out cubic.
   *
   * @example easeOutCubic(0) // 0
   * @example easeOutCubic(1) // 1
   * @example easeOutCubic(0.5) // 0.875
   */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  // -- Component ------------------------------------------------------------

  const IDENTITY = { zoom: 1, panX: 0, panY: 0 };
  const LINE_PX = 40;  // Penguin PDF: px per wheel line (deltaMode 1), about three lines of text

  let {
    /** @type {number} */ minZoom = 0.01,
    /** @type {number} */ maxZoom = 1_000_000,
    /** @type {number} */ zoomSensitivity = 0.01,
    /** @type {number} */ animationDuration = 300,
    /** @type {boolean} */ enableTouch = true,
    /** @type {boolean} */ active = true,
    /** @type {(vp: Viewport) => void} */ onviewport = undefined,
    /** @type {(vp: Viewport) => Viewport} Penguin PDF: keeps every new viewport over the content (pan limits) */ constrain = vp => vp,
    /** @type {(e: PointerEvent) => boolean} Penguin PDF: whether a pointer press starts a drag pan (hand tool, middle button, Space) */ dragPan = e => e.button === 1,
    children,
  } = $props();

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);

  /** @type {HTMLDivElement|undefined} */
  let containerEl = $state(undefined);

  // Pinch gesture state (not reactive — internal bookkeeping)
  let pinchState = null;
  let animationId = null;

  function viewport() {
    return { zoom, panX, panY };
  }

  /** Penguin PDF: Command. Stop a running animated move, so an instant move (drag, wheel, pinch, setViewport) is not overwritten by the animation's next frame. */
  function stopAnimation() {
    if (animationId) cancelAnimationFrame(animationId);
    animationId = null;
  }

  /** Penguin PDF: Command. An instant move by the user or the app: ends any animation first. */
  function applyState(vp) {
    stopAnimation();
    showState(vp);
  }

  function showState(vp) {
    vp = constrain(vp);
    zoom = vp.zoom;
    panX = vp.panX;
    panY = vp.panY;
    onviewport?.(viewport());
  }

  // -- Animated transitions --

  function animateTo(target) {
    stopAnimation();
    const start = viewport();
    const startTime = performance.now();

    function tick(now) {
      const t = Math.min((now - startTime) / animationDuration, 1);
      const e = easeOutCubic(t);
      showState({
        zoom: start.zoom + (target.zoom - start.zoom) * e,
        panX: start.panX + (target.panX - start.panX) * e,
        panY: start.panY + (target.panY - start.panY) * e,
      });
      if (t < 1) {
        animationId = requestAnimationFrame(tick);
      } else {
        animationId = null;
      }
    }
    animationId = requestAnimationFrame(tick);
  }

  // -- Actions exposed to consumer --

  const actions = {
    reset() {
      animateTo(IDENTITY);
    },

    zoomTo(z) {
      if (!containerEl) return;
      const rect = containerEl.getBoundingClientRect();
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const clamped = clamp(z, minZoom, maxZoom);
      animateTo(zoomTowards(centerX, centerY, clamped, viewport()));
    },

    zoomToFit(worldRect) {
      if (!containerEl) return;
      const cr = containerEl.getBoundingClientRect();
      const scaleX = cr.width / worldRect.w;
      const scaleY = cr.height / worldRect.h;
      const fitZoom = clamp(Math.min(scaleX, scaleY) * 0.9, minZoom, maxZoom);
      animateTo({
        zoom: fitZoom,
        panX: (cr.width - worldRect.w * fitZoom) / 2 - worldRect.x * fitZoom,
        panY: (cr.height - worldRect.h * fitZoom) / 2 - worldRect.y * fitZoom,
      });
    },

    screenToWorld(sx, sy) {
      return screenToWorldPure(sx, sy, viewport());
    },

    worldToScreen(wx, wy) {
      return worldToScreenPure(wx, wy, viewport());
    },

    /** Penguin PDF: zoom to z keeping the screen point (sx, sy) fixed; animated unless instant. */
    zoomAt(z, sx, sy, instant = false) {
      const target = zoomTowards(sx, sy, clamp(z, minZoom, maxZoom), viewport());
      instant ? applyState(target) : animateTo(target);
    },

    /** Penguin PDF: animate to a viewport. */
    animateTo(vp) {
      animateTo(vp);
    },

    /** Penguin PDF: set a viewport at once. Does not end a running animation: the viewer re-fits the layout while one runs (see stopAnimation). */
    setViewport(vp) {
      showState(vp);
    },

    /** Penguin PDF: end a running animated move where it is (the viewer calls it before a jump of its own that must win, like the page rail). */
    stopAnimation,
  };

  /** Penguin PDF: the actions, for a parent that holds the component (bind:this). */
  export function getActions() { return actions; }
  /** Penguin PDF: the current viewport. */
  export function getViewport() { return viewport(); }

  // -- Event handlers --

  function handleWheel(e) {
    if (!active) return;
    e.preventDefault();
    const rect = containerEl.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? rect.height : 1;  // Penguin PDF: Firefox reports lines

    if (e.ctrlKey || e.metaKey) {
      const newZoom = clamp(
        zoom * expZoomFactor(e.deltaY * unit, zoomSensitivity),
        minZoom,
        maxZoom,
      );
      applyState(zoomTowards(sx, sy, newZoom, viewport()));
    } else {
      applyState(e.shiftKey && !e.deltaX ? pan(viewport(), e.deltaY * unit, 0) : pan(viewport(), e.deltaX * unit, e.deltaY * unit));
    }
  }

  function handleTouchStart(e) {
    if (!active || !enableTouch || e.touches.length < 2) return;
    // Penguin PDF: no e.preventDefault() here: Svelte registers touchstart and touchmove as passive, where it only logs an error. touch-action: none (below) already keeps the browser from scrolling or zooming the page.
    const rect = containerEl.getBoundingClientRect();
    const mid = touchMidpoint(e.touches[0], e.touches[1], rect);
    pinchState = {
      initialZoom: zoom,
      initialPanX: panX,
      initialPanY: panY,
      initialDist: touchDistance(e.touches[0], e.touches[1]),
      initialMidX: mid.x,
      initialMidY: mid.y,
    };
  }

  function handleTouchMove(e) {
    if (!pinchState || !enableTouch || e.touches.length < 2) return;
    const rect = containerEl.getBoundingClientRect();
    const dist = touchDistance(e.touches[0], e.touches[1]);
    const mid = touchMidpoint(e.touches[0], e.touches[1], rect);
    applyState(calcPinchZoom(pinchState, dist, mid, minZoom, maxZoom));
  }

  function handleTouchEnd() {
    pinchState = null;
  }

  // Penguin PDF: drag to pan (hand tool, middle button, Space held) with pointer capture.
  let dragState = null;
  function handlePointerDown(e) {
    if (!active || !dragPan(e)) return;
    e.preventDefault();
    e.stopPropagation();  // a pan drag is not also a tool stroke on the page below
    containerEl.setPointerCapture(e.pointerId);
    dragState = { id: e.pointerId, x: e.clientX, y: e.clientY };
    containerEl.classList.add("panning");
  }
  function handlePointerMove(e) {
    if (!dragState || e.pointerId !== dragState.id) return;
    applyState(pan(viewport(), dragState.x - e.clientX, dragState.y - e.clientY));
    dragState.x = e.clientX;
    dragState.y = e.clientY;
  }
  function handlePointerUp(e) {
    if (!dragState || e.pointerId !== dragState.id) return;
    dragState = null;
    containerEl.classList.remove("panning");
  }
</script>

<div
  class="panzoom-container"
  bind:this={containerEl}
  onwheel={handleWheel}
  ontouchstart={handleTouchStart}
  ontouchmove={handleTouchMove}
  ontouchend={handleTouchEnd}
  onpointerdowncapture={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointercancel={handlePointerUp}
  role="application"
  aria-label="Document"
  tabindex="-1"
>
  {@render children(viewport(), actions)}
</div>

<style>
  .panzoom-container {
    position: relative; /* Containing block for absolutely-positioned children (e.g. minimap) */
    width: 100%;
    height: 100%;
    overflow: hidden; /* Clip panned content that extends beyond the viewport */
    touch-action: none; /* Prevent browser from intercepting pinch/pan gestures */
  }
</style>
