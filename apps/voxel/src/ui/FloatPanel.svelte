<!-- A small window over the game that the player can drag by its title bar, minimise to the bar and close. Used by the Frontier's story of the person you follow. Nothing in it decides anything. -->
<script>
  import {dragTo} from "./panelpos.js";

  /** `title`: the bar's text; `onclose`: runs when the close button is pressed; `children`: the body. `label`: the window's accessible name. */
  let {title, label = title, onclose, children} = $props();
  let minimised = $state(false);
  /** Where the player dragged the panel to ({x, y} CSS px), or null while it stands where the style puts it. */
  let pos = $state(null);
  let panel, bar, drag = null;

  /** Command. A press on the title bar starts a drag (the buttons in the bar keep their own click). @param {PointerEvent} e */
  function down(e) {
    if (e.target.closest("button")) return;
    const r = panel.getBoundingClientRect();
    drag = {start: {x: r.x, y: r.y}, grab: {x: e.clientX, y: e.clientY}};
    bar.setPointerCapture(e.pointerId);
  }
  /** Command. The pointer moves while dragging: the panel follows it, its bar kept inside the window. @param {PointerEvent} e */
  function move(e) {
    if (!drag) return;
    const b = bar.getBoundingClientRect();
    pos = dragTo(drag.start, drag.grab, {x: e.clientX, y: e.clientY}, {w: b.width, h: b.height}, {w: innerWidth, h: innerHeight});
  }
  /** Command. The drag ends. */
  const up = () => { drag = null; };
</script>

<aside class="float plain-body" bind:this={panel} aria-label={label} style:left={pos ? `${pos.x}px` : null} style:top={pos ? `${pos.y}px` : null} style:right={pos ? "auto" : null}>
  <div class="bar" bind:this={bar} role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
    <span class="title">{title}</span>
    <button class="theme-control" type="button" aria-label={minimised ? "Restore" : "Minimise"} title={minimised ? "Restore" : "Minimise"} aria-pressed={minimised} onclick={() => { minimised = !minimised; }}><iconify-icon icon={minimised ? "mdi:window-maximize" : "mdi:window-minimize"}></iconify-icon></button>
    <button class="theme-control" type="button" aria-label="Close" title="Close" onclick={onclose}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if !minimised}<div class="body">{@render children()}</div>{/if}
</aside>

<style>
  .float { position: absolute; z-index: calc(var(--sticky-layer) + 3); right: calc(2 * var(--space-large) + var(--frontier-strip-squares, 0) * var(--toolbar-height)); top: calc(5 * var(--toolbar-height)); width: calc(16 * var(--toolbar-height)); max-width: 40%; display: flex; flex-direction: column; background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--font-size-small); }
  .bar { display: flex; align-items: center; height: var(--toolbar-height); cursor: grab; touch-action: none; user-select: none; }
  .title { flex: 1; padding-inline: var(--space-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar button { flex: none; width: var(--toolbar-height); height: var(--toolbar-height); }
  .bar button + button { margin-left: calc(-1 * var(--line-width)); } /* single stroke: the two squares share one line */
  .body { max-height: calc(55vh); overflow-y: auto; padding: var(--space-medium); }
</style>
