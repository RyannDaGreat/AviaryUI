<!--
  ArrangeTab — the Arrange ribbon tab: align (to the selection when two or more are selected, to the slide for one),
  distribute, group and ungroup, stacking order, rotate and flip, crop an image, and the snapping and grid toggles.
  Controls are direct children of the ribbon bar, one square each, groups split by a ribbon gap.
-->
<script>
  import {app} from "../lib/state/app.svelte.js";
  import {guides, canvasMode} from "../canvas/view.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";
  import {drawnSelection, movableSelection, alignSelection, distributeSelection, groupSelection, ungroupSelection, canGroup, canUngroup,
    reorderSelection, rotateSelection, flipSelection} from "../canvas/commands.svelte.js";

  const selection = $derived(drawnSelection());
  const movable = $derived(app.selection.length ? movableSelection().length : 0);
  const canEdit = $derived(app.view === "normal" || app.view === "master");
  const groupable = $derived(app.selection.length > 1 && canGroup());
  const ungroupable = $derived(app.selection.length > 0 && canUngroup());
  const image = $derived(selection.length === 1 && selection[0].type === "image" && !selection[0].locked ? selection[0] : null);
  const toSlide = $derived(movable === 1);

  const ALIGNS = [  // short: the tooltip word before "to slide" (tooltips stay within three words)
    {mode: "left", label: "Align left", short: "Left", icon: "mdi:align-horizontal-left"},
    {mode: "center", label: "Align centre", short: "Centre", icon: "mdi:align-horizontal-center"},
    {mode: "right", label: "Align right", short: "Right", icon: "mdi:align-horizontal-right"},
    {mode: "top", label: "Align top", short: "Top", icon: "mdi:align-vertical-top"},
    {mode: "middle", label: "Align middle", short: "Middle", icon: "mdi:align-vertical-center"},
    {mode: "bottom", label: "Align bottom", short: "Bottom", icon: "mdi:align-vertical-bottom"},
  ];
  const ORDERS = [
    {mode: "forward", label: "Bring forward", icon: "mdi:arrange-bring-forward", command: "bring-forward"},
    {mode: "backward", label: "Send backward", icon: "mdi:arrange-send-backward", command: "send-backward"},
    {mode: "front", label: "Bring to front", icon: "mdi:arrange-bring-to-front", command: "bring-to-front"},
    {mode: "back", label: "Send to back", icon: "mdi:arrange-send-to-back", command: "send-to-back"},
  ];
  const QUARTER_TURN = 90;  // degrees per rotate click
</script>

{#each ALIGNS as a}
  <button class="icon-button theme-control" type="button" aria-label={a.label} title={toSlide ? `${a.short} to slide` : a.label} disabled={!canEdit || !movable} onclick={() => alignSelection(a.mode)}><iconify-icon icon={a.icon}></iconify-icon></button>
{/each}
<button class="icon-button theme-control" type="button" aria-label="Distribute horizontally" disabled={!canEdit || !(movable === 1 || movable >= 3)} onclick={() => distributeSelection("x")}><iconify-icon icon="mdi:distribute-horizontal-center"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Distribute vertically" disabled={!canEdit || !(movable === 1 || movable >= 3)} onclick={() => distributeSelection("y")}><iconify-icon icon="mdi:distribute-vertical-center"></iconify-icon></button>

<span class="ribbon-gap"></span>

<button class="icon-button theme-control" type="button" aria-label="Group" title={titleOf("group")} disabled={!canEdit || !groupable} onclick={groupSelection}><iconify-icon icon="mdi:group"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Ungroup" title={titleOf("ungroup")} disabled={!canEdit || !ungroupable} onclick={ungroupSelection}><iconify-icon icon="mdi:ungroup"></iconify-icon></button>

<span class="ribbon-gap"></span>

{#each ORDERS as o}
  <button class="icon-button theme-control" type="button" aria-label={o.label} title={titleOf(o.command, o.label)} disabled={!canEdit || !app.selection.length} onclick={() => reorderSelection(o.mode)}><iconify-icon icon={o.icon}></iconify-icon></button>
{/each}

<span class="ribbon-gap"></span>

<button class="icon-button theme-control" type="button" aria-label="Rotate left 90°" disabled={!canEdit || !movable} onclick={() => rotateSelection(-QUARTER_TURN)}><iconify-icon icon="mdi:rotate-left-variant"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Rotate right 90°" disabled={!canEdit || !movable} onclick={() => rotateSelection(QUARTER_TURN)}><iconify-icon icon="mdi:rotate-right-variant"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Flip horizontal" disabled={!canEdit || !movable} onclick={() => flipSelection("h")}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Flip vertical" disabled={!canEdit || !movable} onclick={() => flipSelection("v")}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
<button class="icon-button theme-control" class:active={canvasMode.crop && canvasMode.crop === image?.id} type="button" aria-label="Crop" title="Crop (double-click image)"
  aria-pressed={Boolean(canvasMode.crop && canvasMode.crop === image?.id)} disabled={!canEdit || !image} onclick={() => { canvasMode.crop = canvasMode.crop ? null : image.id; }}><iconify-icon icon="mdi:crop"></iconify-icon></button>

<span class="ribbon-gap"></span>

<button class="icon-button theme-control" class:active={guides.snap} type="button" aria-label="Snap to guides" title="Snap (Alt skips)" aria-pressed={guides.snap} onclick={() => guides.snap = !guides.snap}><iconify-icon icon="mdi:magnet"></iconify-icon></button>
<button class="icon-button theme-control" class:active={guides.grid} type="button" aria-label="Grid" aria-pressed={guides.grid} onclick={() => guides.grid = !guides.grid}><iconify-icon icon="mdi:grid"></iconify-icon></button>
