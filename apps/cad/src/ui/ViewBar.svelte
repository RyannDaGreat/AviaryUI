<!--
  ViewBar: the third bar in part mode. Standard views and fit, projection, display mode, grid and sketch visibility,
  the section plane (axis, offset, flip) and the measure tool.
-->
<script>
  import {ui, DISPLAY_MODES, AXES, VIEWS} from "./ui.svelte.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ActionMenu from "./ActionMenu.svelte";
  import {tip, shortcut} from "./registry.svelte.js";

  let {onview, onfit} = $props();  // onview(name): a standard view; onfit(): frame everything

  const viewItems = VIEWS.map(view => ({value: view.value, label: view.label, hint: shortcut(`view-${view.value}`)}));
</script>

<div class="theme-toolbar" aria-label="View tools">
  <div class="bar-slot sq-3"><ActionMenu label="View" items={viewItems} menuSquares={4} onselect={onview} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Fit to view" title={tip("Fit", "view-fit")} onclick={onfit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ui.projection === "orthographic"} type="button" aria-label="Orthographic" aria-pressed={ui.projection === "orthographic"} title="Orthographic"
    onclick={() => ui.projection = ui.projection === "perspective" ? "orthographic" : "perspective"}><iconify-icon icon={ui.projection === "perspective" ? "mdi:perspective-more" : "mdi:perspective-less"}></iconify-icon></button>
  <div class="bar-slot sq-4"><Dropdown items={DISPLAY_MODES} value={ui.displayMode} ariaLabel="Display mode" onchange={value => ui.displayMode = value} /></div>
  <button class="icon-button theme-control" class:active={ui.showGrid} type="button" aria-label="Grid" aria-pressed={ui.showGrid} title="Grid" onclick={() => ui.showGrid = !ui.showGrid}><iconify-icon icon="mdi:grid"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ui.showAllSketches} type="button" aria-label="All sketches" aria-pressed={ui.showAllSketches} title="All sketches" onclick={() => ui.showAllSketches = !ui.showAllSketches}><iconify-icon icon="mdi:draw"></iconify-icon></button>
  <button class="theme-control sq-3 section" class:active={ui.section.enabled} type="button" aria-pressed={ui.section.enabled} title="Section plane" onclick={() => ui.section.enabled = !ui.section.enabled}><iconify-icon icon="mdi:content-cut"></iconify-icon>Section</button>
  <div class="bar-slot sq-2"><Dropdown items={AXES} value={ui.section.axis} ariaLabel="Section axis" onchange={value => ui.section.axis = value} /></div>
  <label class="joined-control bar-input sq-4"><input type="number" step="1" aria-label="Section offset" bind:value={ui.section.offset} /><span>mm</span></label>
  <button class="icon-button theme-control" class:active={ui.section.flip} type="button" aria-label="Flip section" aria-pressed={ui.section.flip} title="Flip section" onclick={() => ui.section.flip = !ui.section.flip}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
  <button class="theme-control sq-3" class:active={ui.measuring} type="button" aria-pressed={ui.measuring} title={tip("Measure", "measure")} onclick={() => ui.measuring = !ui.measuring}><iconify-icon icon="mdi:ruler"></iconify-icon>Measure</button>
  <div class="bar-fill"></div>
</div>
