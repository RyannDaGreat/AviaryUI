<!--
  ResizeHandle — a one-pixel divider with a wider invisible grab area. Drag it; the parent turns the distance into whole
  squares. It sits on the edge it moves: place it inside a position:relative pane.

  Props: axis {"x" | "y"} x = a vertical line that moves sideways; edge {"end" | "start"} which edge of the pane it sits on;
  label {string}; onresize {(distance: number) => void} distance in pixels since the drag began, positive toward the
  pane's far side (right for x, down for y); onstart {() => void} called when a drag begins.
-->
<script>
  let {axis = "x", edge = "end", label = "Resize", onresize, onstart = () => {}} = $props();
  let dragging = $state(false), origin = 0;

  /** Command. Start a drag: capture the pointer so the drag continues outside the handle. */
  function down(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    origin = axis === "x" ? event.clientX : event.clientY;
    dragging = true;
    onstart();
  }

  /** Command. Report the distance dragged so far. */
  function move(event) {
    if (dragging) onresize((axis === "x" ? event.clientX : event.clientY) - origin);
  }
</script>

<div class="handle {axis} {edge}" class:dragging role="separator" aria-orientation={axis === "x" ? "vertical" : "horizontal"} aria-label={label}
  onpointerdown={down} onpointermove={move} onpointerup={() => { dragging = false; }} onpointercancel={() => { dragging = false; }}></div>

<style>
  .handle { position: absolute; z-index: var(--sticky-layer); touch-action: none; }
  .handle.x { top: var(--zero); bottom: var(--zero); width: calc(2 * var(--handle-hit) + var(--line-width)); cursor: col-resize; }
  .handle.y { left: var(--zero); right: var(--zero); height: calc(2 * var(--handle-hit) + var(--line-width)); cursor: row-resize; }
  .handle.x.end { right: calc(-1 * var(--handle-hit)); }
  .handle.x.start { left: calc(-1 * var(--handle-hit)); }
  .handle.y.start { top: calc(-1 * var(--handle-hit)); }
  .handle.y.end { bottom: calc(-1 * var(--handle-hit)); }
  .handle::after { content: ""; position: absolute; background: var(--sp-handle-hover); opacity: 0; }  /* the line that lights up over the divider while hovered or dragged */
  .handle.x::after { top: var(--zero); bottom: var(--zero); left: var(--handle-hit); width: var(--line-width); }
  .handle.y::after { left: var(--zero); right: var(--zero); top: var(--handle-hit); height: var(--line-width); }
  .handle:hover::after, .handle.dragging::after { opacity: 1; }
</style>
