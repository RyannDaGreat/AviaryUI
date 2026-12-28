<!-- A dropdown cell for a row: the kit's Dropdown, whose menu is placed in the window (position: fixed) so the scrolling pane never clips it.
     Same attachment rules as the kit's SearchableDropdown: edges on the trigger's, one shared line, flips instead of shifting. -->
<script>
  import {tick} from "svelte";
  import {autoUpdate, computePosition, flip, offset} from "@floating-ui/dom";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";

  /** @type {{items: {value: any, label: string}[], value: any, ariaLabel: string, onchange: (value: any) => void, maxRows?: number, placeholder?: string, item?: import('svelte').Snippet<[any, boolean]>}} */
  let {items, value, ariaLabel, onchange, maxRows = undefined, placeholder = "Mixed", item = undefined} = $props();
  let open = $state(false);
  let root = $state();

  $effect(() => {
    if (!open || !root) return;
    let disposed = false, stop;
    tick().then(() => {
      if (disposed) return;
      const trigger = root.querySelector(".dd-trigger"), menu = root.querySelector(".dd-menu");
      const line = parseFloat(getComputedStyle(root).getPropertyValue("--line-width"));
      stop = autoUpdate(trigger, menu, async () => {
        menu.style.minWidth = `${trigger.getBoundingClientRect().width}px`;
        const place = await computePosition(trigger, menu, {
          placement: "bottom-start", strategy: "fixed",
          middleware: [offset(-line), flip({fallbackPlacements: ["top-start", "bottom-end", "top-end"]})],  // never shift: the menu stays on its trigger's edges
        });
        if (disposed) return;
        Object.assign(menu.style, {left: `${place.x}px`, top: `${place.y}px`, visibility: "visible"});
      });
    });
    return () => { disposed = true; stop?.(); };
  });
</script>

<div class="ins-slot" bind:this={root}>
  <Dropdown {items} {value} {ariaLabel} {maxRows} {onchange} bind:open {placeholder} wide {item} />
</div>
