<!-- HeldItem: the stack on the cursor while dragging, following the pointer. A release over the game view throws it; Escape puts it back. -->
<script>
  import {app} from "./app.svelte.js";
  import {itemIconURL} from "../game/art/icons.js";
  import {markDragged, throwHeld, putBack} from "./drag.js";

  const DRAG_START_PX = 6;  // the pointer must move this far from the press before releasing on another slot drops there; less is a click
  let x = $state(0), y = $state(0), pressX = 0, pressY = 0;

  /** Command. Follow the pointer; flag the stack as dragged once it moved far enough from where it was picked up. */
  function move(e) {
    x = e.clientX; y = e.clientY;
    if (!app.held) { pressX = x; pressY = y; return; }
    if (!app.held.dragged && Math.hypot(x - pressX, y - pressY) > DRAG_START_PX) markDragged();
  }
  const overGame = e => e.target.classList?.contains("game-surface");
  /** Command. Remember where the press happened; a press on the game view while holding throws the stack. */
  function press(e) { pressX = e.clientX; pressY = e.clientY; if (app.held && overGame(e)) throwHeld(); }
  /** Command. A drag released over the game view (the canvas) throws the stack; over a slot is handled by the slot. */
  function release(e) { if (app.held?.dragged && overGame(e)) throwHeld(); }
  /** Command. Escape returns the stack. */
  function key(e) { if (e.key === "Escape" && app.held) { e.stopPropagation(); putBack(); } }
</script>

<svelte:window onpointermove={move} onpointerdown={press} onpointerup={release} onkeydowncapture={key} />
{#if app.held}
  <img class="held" src={itemIconURL(app.held.id)} alt="" style:left="{x}px" style:top="{y}px" />
  {#if app.held.n > 1}<span class="held-count" style:left="{x}px" style:top="{y}px">{app.held.n}</span>{/if}
{/if}

<style>
  .held { position: fixed; z-index: var(--tooltip-layer, 1000); width: var(--slot-icon); height: var(--slot-icon); margin: var(--held-offset) var(--zero) var(--zero) var(--held-offset); image-rendering: pixelated; pointer-events: none; }
  .held-count { position: fixed; z-index: var(--tooltip-layer, 1000); margin: calc(var(--held-offset) + var(--slot-icon)) var(--zero) var(--zero) calc(var(--held-offset) + var(--slot-icon)); transform: translate(-100%, -100%); font-size: var(--slot-note-size); pointer-events: none; }
</style>
