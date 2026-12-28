<!--
  ContextMenu — the canvas's right-click menu: a kit action Dropdown opened on an invisible one-square trigger placed so the
  menu's top-left corner is at the pointer (flipping above or to the left near the canvas's edges, as anchored overlays
  flip, never slide). Closes on an outside press, Escape or a pick; then calls onclose.
  Props: x, y (pointer in canvas pixels), width, height (canvas size), items ({value, label, hint?, disabled?, separator?}),
  onpick(value), onclose().
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";

  let {x, y, width, height, items, onpick, onclose} = $props();

  const MENU_SQUARES = 6;  // wide enough for "Bring to front" and its shortcut
  let open = $state(true);
  let host = $state();
  let unit = $state(0);  // the square unit in px, read from the theme
  let rowPx = $state(0);  // one menu row in px
  let line = $state(0);  // the line width in px

  $effect(() => {
    const probe = getComputedStyle(host);
    unit = parseFloat(probe.getPropertyValue("--toolbar-height"));
    rowPx = parseFloat(probe.getPropertyValue("--menu-row-height"));
    line = parseFloat(probe.getPropertyValue("--line-width"));
    host.querySelector(".dd-trigger").focus({preventScroll: true});
  });
  $effect(() => { if (!open) onclose(); });

  const menuW = $derived(MENU_SQUARES * (unit - line) + line);
  const menuH = $derived(items.length * rowPx);
  const up = $derived(y + menuH > height && y - menuH >= 0);
  const left = $derived(x + menuW > width && x - menuW >= 0);
</script>

<div class="anchor" class:up class:left bind:this={host} style:--x="{x}px" style:--y="{y}px">
  <Dropdown {items} action bind:open {up} alignRight={left} menuSquares={MENU_SQUARES} ariaLabel="Canvas menu" onchange={onpick}>
    {#snippet trigger()}<span class="dd-trigger-label">Menu</span>{/snippet}
    {#snippet item(it)}<span class="menu-row"><span>{it.label}</span>{#if it.hint}<span class="hint">{it.hint}</span>{/if}</span>{/snippet}
  </Dropdown>
</div>

<style>
  .anchor { position: absolute; left: var(--x); top: calc(var(--y) - var(--toolbar-height)); width: var(--toolbar-height); height: var(--toolbar-height); z-index: var(--overlay-z-index); }
  .anchor.up { top: var(--y); }
  .anchor.left { left: calc(var(--x) - var(--toolbar-height)); }
  .anchor :global(.dd) { width: var(--full); height: var(--full); }
  .anchor :global(.dd-trigger) { opacity: var(--zero); pointer-events: none; }  /* the pointer is the anchor; the trigger only gives the menu its edge */
  .menu-row { display: flex; justify-content: space-between; gap: var(--space-medium); }
  .hint { color: var(--muted); }
  :global(.dd-item.dd-active) .hint, :global(.dd-item.dd-disabled) .hint { color: inherit; }
</style>
