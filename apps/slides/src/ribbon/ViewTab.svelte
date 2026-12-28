<!--
  ViewTab — the View ribbon tab: the views (normal, slide sorter, slide master, reading view: the show inside the
  window), zoom (out, readout, in, fit), the canvas aids (rulers, grid with its spacing, smart guides), which panes show
  (notes, side pane), and the editor's colour family and light/dark mode. In master view the Master button is pressed;
  Normal or Sorter closes master view (the Design tab and the master rail also carry Close master).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import NumberField from "../components/ui/NumberField.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {viewport, canvasActions, guides, zoomStep} from "../canvas/view.svelte.js";
  import {chrome, FAMILY_ITEMS} from "../lib/state/chrome.svelte.js";
  import {panes} from "../design/view-prefs.svelte.js";
  import {startReading, setView} from "../components/actions.js";
  import {titleOf} from "../commands/registry.svelte.js";

  const MIN_GRID = 0;  // slide units: 0 is no grid (no lines, no snapping); the lines are only drawn while they are a handle apart on screen
  const canvas = $derived(app.view === "normal" || app.view === "master");
  const VIEWS = [
    {id: "normal", label: "Normal", icon: "mdi:view-compact-outline"},
    {id: "sorter", label: "Sorter", icon: "mdi:view-grid-outline"},
    {id: "master", label: "Master", icon: "mdi:view-quilt-outline"},  // "Master" (not "Slide master") keeps the tab within a 1600-pixel window
  ];
</script>

{#each VIEWS as v}
  <button class="theme-control labelled" class:active={app.view === v.id} type="button" use:squares={{min: 3}} aria-pressed={app.view === v.id} onclick={() => setView(v.id)}>
    <iconify-icon icon={v.icon}></iconify-icon>{v.label}</button>
{/each}
<button class="theme-control labelled" type="button" use:squares={{min: 3}} onclick={startReading}><iconify-icon icon="mdi:book-open-page-variant-outline"></iconify-icon>Reading</button>

<span class="ribbon-gap"></span>

<button class="icon-button theme-control" type="button" aria-label="Zoom out" disabled={!canvas} onclick={() => zoomStep(-1)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
<span class="joined-control bar-readout sq-2" role="status" aria-label="Zoom">{Math.round(viewport.zoom * 100)}%</span>
<button class="icon-button theme-control" type="button" aria-label="Zoom in" disabled={!canvas} onclick={() => zoomStep(1)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Fit slide" title={titleOf("fit-slide", "Fit")} disabled={!canvas} onclick={() => canvasActions.fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" class:active={guides.rulers} type="button" use:squares={{min: 3}} aria-pressed={guides.rulers} onclick={() => guides.rulers = !guides.rulers}><iconify-icon icon="mdi:ruler"></iconify-icon>Rulers</button>
<button class="theme-control labelled" class:active={guides.grid} type="button" use:squares={{min: 2}} aria-pressed={guides.grid} onclick={() => guides.grid = !guides.grid}><iconify-icon icon="mdi:grid"></iconify-icon>Grid</button>
<NumberField class="sq-2" name="Grid spacing" step={5} min={MIN_GRID} value={guides.gridSize} disabled={!guides.grid} onchange={size => guides.gridSize = size} />
<button class="theme-control labelled" class:active={guides.snap} type="button" use:squares={{min: 3}} aria-pressed={guides.snap} title="Alt skips" onclick={() => guides.snap = !guides.snap}><iconify-icon icon="mdi:magnet"></iconify-icon>Guides</button>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" class:active={panes.notes} type="button" use:squares={{min: 2}} aria-pressed={panes.notes} onclick={() => panes.notes = !panes.notes}><iconify-icon icon="mdi:note-text-outline"></iconify-icon>Notes</button>
<button class="theme-control labelled" class:active={panes.side} type="button" use:squares={{min: 3}} aria-pressed={panes.side} onclick={() => panes.side = !panes.side}><iconify-icon icon="mdi:dock-right"></iconify-icon>Side pane</button>

<span class="ribbon-gap"></span>

<!-- (agent-audit2) one square with an icon (the status bar shows the family's name): three squares cut long names
     ("sandst…") and, in wide theme fonts, pushed the tab past a 1600-pixel window -->
<div class="bar-slot sq-1">
  <Dropdown items={FAMILY_ITEMS} value={chrome.family} menuSquares={4} alignRight triggerClass="icon-button" ariaLabel="Colour family" title="Colour family" onchange={value => chrome.family = value}>
    {#snippet trigger()}<iconify-icon icon="mdi:palette-swatch-outline"></iconify-icon>{/snippet}
  </Dropdown>
</div>
<button class="icon-button theme-control" type="button" aria-label={chrome.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => chrome.mode = chrome.mode === "dark" ? "light" : "dark"}><iconify-icon icon={chrome.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>

<style>
  .labelled { gap: var(--space-small); }
</style>
