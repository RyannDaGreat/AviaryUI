<!--
  FloatSelect — the kit's Dropdown with its menu placed by floating-ui in the window (position: fixed), for dropdowns
  inside a scrolling pane (the inspector), where the kit's absolutely placed menu would be clipped by the scroller.
  Placement as in the kit's SearchableDropdown: the menu's top line lies on the trigger's bottom line, left edges
  aligned; with no room it flips above, or to right-aligned edges. It never shifts by pixels. The menu is at least as
  wide as the trigger; `menuWidth` (a CSS length) can make it wider, so its other edge sits whole squares out.
  Usage: <FloatSelect label="Blend mode" items={[{value, label}]} value={v} onchange={set} />
-->
<script>
  import {tick} from "svelte";
  import {autoUpdate, computePosition, flip, offset, size} from "@floating-ui/dom";
  import Dropdown from "../../../aviary/svelte/Dropdown.svelte";

  let {items, value, onchange, label, menuWidth = null, trigger = undefined, item = undefined} = $props();
  let open = $state(false);
  let root = $state();

  $effect(() => {
    if (!open || !root) return;
    let disposed = false, cleanup;
    tick().then(() => {
      if (disposed) return;
      const anchor = root.querySelector(".dd-trigger"), menu = root.querySelector(".dd-menu");
      const style = getComputedStyle(root);
      const line = parseFloat(style.getPropertyValue("--line-width"));
      const margin = anchor.getBoundingClientRect().height / 2;  // keep half a row of window above and below the menu
      const padding = {top: margin, bottom: margin, left: 0, right: 0};  // no side margin: it would push a menu off an edge-aligned trigger
      cleanup = autoUpdate(anchor, menu, async () => {
        const position = await computePosition(anchor, menu, {
          placement: "bottom-start", strategy: "fixed",
          middleware: [offset(-line), flip({padding, fallbackPlacements: ["top-start", "bottom-end", "top-end"]}), size({padding,
            /** Command. Width: the trigger's or menuWidth; height: whole rows of the room left. */
            apply({rects, availableHeight}) {
              const list = menu.querySelector(".dd-list"), row = list?.querySelector(".dd-item")?.getBoundingClientRect().height || 1;
              const chrome = menu.getBoundingClientRect().height - (list?.getBoundingClientRect().height ?? 0);
              menu.style.width = menu.style.minWidth = menuWidth ? `max(${rects.reference.width}px, ${menuWidth})` : `${rects.reference.width}px`;
              menu.style.maxHeight = `${Math.max(row, chrome + Math.floor((availableHeight - chrome) / row) * row)}px`;
            },
          })],
        });
        if (disposed) return;
        Object.assign(menu.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: "visible"});
        root.dataset.placement = position.placement;
      });
    });
    return () => { disposed = true; cleanup?.(); };
  });
</script>

<div class="float-select" bind:this={root}>
  <Dropdown {items} {value} ariaLabel={label} {onchange} bind:open {trigger} {item} />
</div>

<style>
  .float-select { display: flex; min-width: var(--zero); }
  .float-select :global(.dd) { --dd-row-height: var(--menu-row-height); width: var(--full); display: flex; }
  .float-select :global(.dd-trigger) { min-height: var(--zero); height: var(--full); border-radius: var(--zero); }
  .float-select :global(.dd > .dd-menu) { position: fixed; visibility: hidden; z-index: var(--overlay-z-index); display: flex; flex-direction: column; right: auto; border-color: var(--strong-line); }
  .float-select :global(.dd-list) { max-height: none; min-height: var(--zero); }
  /* Flipped above: the menu's bottom line lies on the trigger's top line, so the trigger's open state squares that side. */
  /* global: the attribute is set from script, so Svelte cannot see it in the markup */
  :global(.float-select[data-placement^="top"] .dd > .dd-menu) { border-radius: var(--zero); }
</style>
