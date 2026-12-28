<!--
  Pebble title bar (classic-Mac-style): fine horizontal pinstripes either side of a centred bold title, a close box
  at the left, the zoom box and the collapse (windowshade) box at the right. Inactive windows show no stripes and
  no boxes. Double-clicking the bar rolls the window up to its title bar and back. Resizable windows get the grow
  box at their bottom-right corner (the only way to resize on this skin; pebble.css hides the edge handles).
  Props: os, win, active, startMove(event), startResize(event, edge)
-->
<script>
  let {os, win, active, startMove, startResize} = $props();

  const shaded = $derived(win.minimized);

  /** Command. Rolls the window up to its title bar, or back down. */
  function toggleShade() {
    if (win.minimized) os.restore(win.id);
    else os.minimize(win.id);
  }

  /** Command. Stops a press on a box from starting a window move. */
  function hold(event) { event.stopPropagation(); }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (dragging the title bar moves the window; the boxes are the controls) -->
<div class={["r-titlebar", "pb-title", {active}]} style={shaded ? `width:${win.w}px` : ""} onpointerdown={startMove} ondblclick={toggleShade}>
  {#if active}
    <button type="button" class="pb-box pb-close" aria-label="Close" onpointerdown={hold} onclick={() => os.close(win.id)}></button>
  {/if}
  <span class="r-title-text">{win.title}</span>
  {#if active}
    {#if win.buttons.max}
      <button type="button" class="pb-box pb-zoom" aria-label="Zoom" onpointerdown={hold} onclick={() => os.toggleMaximize(win.id)}></button>
    {/if}
    {#if win.buttons.min}
      <button type="button" class={["pb-box pb-shade", {on: shaded}]} aria-label={shaded ? "Expand" : "Collapse"} onpointerdown={hold} onclick={toggleShade}></button>
    {/if}
  {/if}
</div>
{#if win.resizable && !win.maximized && !shaded}
  <div class="pb-grow" aria-hidden="true" onpointerdown={event => startResize(event, "se")}></div>
{/if}
