<!--
  StatusBar — last bar: slide position, messages, view switches, zoom, and the editor's colour family and light/dark mode.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {viewport, canvasActions, zoomStep} from "../canvas/view.svelte.js";
  import {chrome, FAMILY_ITEMS} from "../lib/state/chrome.svelte.js";
  import {startShow} from "./actions.js";
  import {titleOf} from "../commands/registry.svelte.js";
</script>

<div class="theme-toolbar status-bar" aria-label="Status bar">
  <span class="joined-control bar-readout" use:squares={{min: 4}} role="status">
    {#if app.view === "master"}Slide master{:else}Slide {app.slideIndex + 1} of {app.deck.slides.length}{/if}
  </span>
  <span class="bar-text message" class:error={app.toastKind === "error"} role="status">{app.toast ?? ""}</span>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" class:active={app.view === "normal"} type="button" aria-label="Normal view" aria-pressed={app.view === "normal"} onclick={() => app.view = "normal"}><iconify-icon icon="mdi:view-compact-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={app.view === "sorter"} type="button" aria-label="Slide sorter" aria-pressed={app.view === "sorter"} onclick={() => app.view = "sorter"}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Present from this slide" title={titleOf("show-current", "From this slide")} onclick={() => startShow(app.slideIndex)}><iconify-icon icon="mdi:projector-screen-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" disabled={app.view === "sorter"} onclick={() => zoomStep(-1)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
  <span class="joined-control bar-readout sq-2" role="status" aria-label="Zoom">{Math.round(viewport.zoom * 100)}%</span>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" disabled={app.view === "sorter"} onclick={() => zoomStep(1)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Fit slide" title={titleOf("fit-slide", "Fit")} disabled={app.view === "sorter"} onclick={() => canvasActions.fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <div class="bar-slot sq-4"><Dropdown items={FAMILY_ITEMS} value={chrome.family} up ariaLabel="Colour family" onchange={value => chrome.family = value} /></div>
  <button class="icon-button theme-control" type="button" aria-label={chrome.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => chrome.mode = chrome.mode === "dark" ? "light" : "dark"}><iconify-icon icon={chrome.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
</div>

<style>
  .message { flex: 0 1 auto; }
  .message.error { color: var(--color-error); }
</style>
