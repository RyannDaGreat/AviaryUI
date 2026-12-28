<!--
  Viewport bar. Prepare: tool toggles (move, rotate, scale), lay flat, mirror, drop, centre, reset, arrange, overhang colouring.
  Preview: colour map, travel moves, single layer. Both: the camera views menu at the far right.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import MenuButton from "./MenuButton.svelte";
  import {store} from "../store/store.svelte.js";
  import {COLOR_MODES} from "../viewport/toolpath.js";
  import {mirrorSelected, dropSelected, centreSelected, resetSelected, arrangeAll, rotateSelectedBy} from "../lib/actions.js";

  let {scene} = $props();
  const QUARTER_TURN = 90;
  const TOOLS = [["move", "Move", "mdi:cursor-move", "G"], ["rotate", "Rotate", "mdi:rotate-3d-variant", "R"], ["scale", "Scale", "mdi:resize", "S"]];
  const VIEWS = [{value: "iso", label: "Isometric"}, {value: "top", label: "Top"}, {value: "front", label: "Front"}, {value: "right", label: "Right"}, {value: "back", label: "Back"}, {value: "left", label: "Left"}];
  const hasSelection = $derived(store.selected !== null);
  const modes = COLOR_MODES.map(mode => ({value: mode.id, label: mode.label}));
</script>

<div class="theme-toolbar" aria-label="Viewport bar">
  {#if store.view === "prepare"}
    {#each TOOLS as [id, label, icon, key]}
      <button class="icon-button theme-control" class:active={store.tool === id && !store.layFlatMode} type="button" aria-pressed={store.tool === id && !store.layFlatMode} aria-label={label} title={`${label} (${key})`}
        onclick={() => { store.tool = id; store.layFlatMode = false; }}><iconify-icon {icon}></iconify-icon></button>
    {/each}
    <button class="icon-button theme-control" class:active={store.layFlatMode} type="button" aria-pressed={store.layFlatMode} aria-label="Lay flat" title="Lay flat: click a face (L)" disabled={!store.models.length} onclick={() => store.layFlatMode = !store.layFlatMode}><iconify-icon icon="mdi:cube-scan"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Turn 90 degrees" title="Turn 90° (T)" disabled={!hasSelection} onclick={() => rotateSelectedBy(2, QUARTER_TURN)}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Mirror left-right" title="Mirror X" disabled={!hasSelection} onclick={() => mirrorSelected(0)}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Mirror front-back" title="Mirror Y" disabled={!hasSelection} onclick={() => mirrorSelected(1)}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Drop to bed" title="Drop to bed (D)" disabled={!hasSelection} onclick={dropSelected}><iconify-icon icon="mdi:arrow-collapse-down"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Centre on bed" title="Centre" disabled={!hasSelection} onclick={centreSelected}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Reset transform" title="Reset" disabled={!hasSelection} onclick={resetSelected}><iconify-icon icon="mdi:restore"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Arrange all" title="Arrange (A)" disabled={!store.models.length} onclick={() => arrangeAll()}><iconify-icon icon="mdi:view-grid-plus"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" class:active={store.showOverhangs} type="button" aria-pressed={store.showOverhangs} aria-label="Show overhangs" title="Overhangs" onclick={() => store.showOverhangs = !store.showOverhangs}><iconify-icon icon="mdi:triangle-outline"></iconify-icon></button>
  {:else}
    <span class="bar-label joined-control sq-3">Colour</span>
    <div class="bar-slot sq-4"><Dropdown items={modes} value={store.preview.colorBy} ariaLabel="Colour by" onchange={value => store.preview.colorBy = value} /></div>
    <button class="icon-button theme-control" class:active={store.preview.showTravel} type="button" aria-pressed={store.preview.showTravel} aria-label="Show travel moves" title="Travel" onclick={() => store.preview.showTravel = !store.preview.showTravel}><iconify-icon icon="mdi:vector-polyline"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={store.preview.singleLayer} type="button" aria-pressed={store.preview.singleLayer} aria-label="Show only the current layer" title="Single layer" onclick={() => store.preview.singleLayer = !store.preview.singleLayer}><iconify-icon icon="mdi:layers-outline"></iconify-icon></button>
    <div class="bar-fill"></div>
  {/if}
  <MenuButton label="View" size={3} menuSquares={5} items={[...VIEWS, {value: "fit", label: "Fit", hint: "F"}]} onchoose={value => scene?.setView(value === "fit" ? "iso" : value)} />
</div>
