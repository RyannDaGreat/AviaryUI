<!--
  The tool options bar. Every control is always in its place; the ones the current tool does not use are dimmed and
  inert, so nothing moves when the tool changes. The right end holds the zoom controls.
-->
<script>
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {DITHER_LEVELS} from "../lib/editor.svelte.js";
  import {run} from "../lib/commands.js";
  import {ui} from "../lib/app.svelte.js";

  let {ed} = $props();

  const SIZES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32, 64];  // brush sizes in the menu; "[" and "]" step through the same list
  const SIXTEENTHS = 16;  // the dither pattern has 16 cells: level n of 16
  const PAINT = ["pencil", "eraser", "line", "rect", "ellipse", "fill", "dither", "shade"];
  const SIZED = ["pencil", "eraser", "line", "rect", "ellipse", "dither"];
  const sizeItems = SIZES.map(value => ({value, label: `Size ${value}`}));
  const ditherItems = DITHER_LEVELS.map(value => ({value, label: `Dither ${Math.round((value / SIXTEENTHS) * 100)}%`}));

  const tool = $derived(ed.tool);
  const canSize = $derived(SIZED.includes(tool) && !ed.mapMode);
  const canPaint = $derived(PAINT.includes(tool));
  const canDither = $derived(tool === "dither" || (tool === "fill" && ed.options.ditherFill));
  const zoomText = $derived(`${Math.round(ui.zoom * 100)}%`);
</script>

<div class="theme-toolbar" aria-label="Tool options">
  <div class="bar-slot sq-3">
    <Dropdown items={sizeItems} disabled={!canSize} bind:value={ed.options.size} ariaLabel="Brush size">
      {#snippet trigger(current)}<span class="dd-trigger-label">{current ? current.label : `Size ${ed.options.size}`}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
    </Dropdown>
  </div>
  <button class="icon-button theme-control" class:active={ed.options.pixelPerfect} type="button" aria-label="Pixel-perfect strokes" title="Pixel-perfect (Alt+P)" aria-pressed={ed.options.pixelPerfect}
    disabled={!["pencil", "eraser"].includes(tool)} onclick={() => run("pixelPerfect")}><iconify-icon icon="mdi:vector-polyline"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.options.mirrorX} type="button" aria-label="Mirror left-right" title="Mirror left-right (Alt+H)" aria-pressed={ed.options.mirrorX}
    disabled={!canPaint} onclick={() => run("mirrorX")}><iconify-icon icon="mdi:reflect-vertical"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.options.mirrorY} type="button" aria-label="Mirror up-down" title="Mirror up-down (Alt+V)" aria-pressed={ed.options.mirrorY}
    disabled={!canPaint} onclick={() => run("mirrorY")}><iconify-icon icon="mdi:reflect-horizontal"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.options.filled} type="button" aria-label="Filled shapes" title="Filled shapes" aria-pressed={ed.options.filled}
    disabled={!["rect", "ellipse"].includes(tool)} onclick={() => (ed.options.filled = !ed.options.filled)}><iconify-icon icon="mdi:rectangle"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.options.contiguous} type="button" aria-label="Contiguous only" title="Contiguous only" aria-pressed={ed.options.contiguous}
    disabled={!["fill", "wand"].includes(tool)} onclick={() => (ed.options.contiguous = !ed.options.contiguous)}><iconify-icon icon="mdi:link-variant"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.options.ditherFill} type="button" aria-label="Dithered fill" title="Dithered fill" aria-pressed={ed.options.ditherFill}
    disabled={tool !== "fill"} onclick={() => (ed.options.ditherFill = !ed.options.ditherFill)}><iconify-icon icon="mdi:grain"></iconify-icon></button>
  <div class="bar-slot sq-4">
    <Dropdown items={ditherItems} disabled={!canDither} bind:value={ed.options.dither} ariaLabel="Dither level">
      {#snippet trigger(current)}<span class="dd-trigger-label">{current ? current.label : "Dither"}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
    </Dropdown>
  </div>
  <button class="icon-button theme-control" class:active={ed.tileMode === "pixels"} type="button" aria-label="Draw tile pixels" title="Tilemap: tiles or pixels (T)" aria-pressed={ed.tileMode === "pixels"}
    disabled={ed.layer.kind !== "tiles"} onclick={() => run("tileMode")}><iconify-icon icon="mdi:view-grid"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" title="Zoom out (-)" onclick={() => run("zoomOut")}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
  <span class="joined-control bar-readout" use:squares={{min: 2}} role="status" aria-label="Zoom">{zoomText}</span>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" title="Zoom in (+)" onclick={() => run("zoomIn")}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Fit to window" title="Fit (0)" onclick={() => run("zoomFit")}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={ed.grid} type="button" aria-label="Pixel grid" title="Pixel grid (#)" aria-pressed={ed.grid} onclick={() => run("grid")}><iconify-icon icon="mdi:grid"></iconify-icon></button>
</div>
