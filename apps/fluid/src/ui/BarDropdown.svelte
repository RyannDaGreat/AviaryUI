<!--
  BarDropdown — the kit Dropdown with its menu fixed-position and anchored by floating-ui, for bars and lists that
  scroll (their overflow would clip the kit's absolutely placed menu). Same props as Dropdown, plus `class` for the box.
  Usage: <BarDropdown items={...} value={v} ariaLabel="Colour family" onchange={...} />
-->
<script>
  import {tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {anchorPanel} from "./anchor.js";

  let {items, value, ariaLabel, onchange, trigger, class: className = ""} = $props();
  let open = $state(false);
  let box = $state();

  $effect(() => {
    if (!open || !box) return;
    let stop = () => {};
    tick().then(() => {
      const button = box.querySelector(".dd-trigger"), menu = box.querySelector(".dd-menu");
      if (!menu) return;
      menu.style.width = `${button.getBoundingClientRect().width}px`;
      stop = anchorPanel(button, menu, "bottom-start");
    });
    return () => stop();
  });
</script>

<div class="bar-dropdown-box {className}" bind:this={box}>
  <Dropdown bind:open {items} {value} {ariaLabel} {onchange} {trigger} />
</div>

<style>
  .bar-dropdown-box { display: contents; }
  .bar-dropdown-box :global(.dd-menu) { position: fixed; visibility: hidden; right: auto; z-index: var(--overlay-z-index); }  /* placed by anchorPanel */
</style>
