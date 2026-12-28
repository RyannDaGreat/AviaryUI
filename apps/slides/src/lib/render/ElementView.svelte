<!--
  ElementView — positions one element in the slide plane (box, rotation, opacity, animation state) and draws it with
  the renderer for its type. Groups draw their children (absolute slide coordinates) offset into the group's box.
  `fixed` marks master/layout decorations (never hit-tested by the editor).
  `offset` is the parent group's origin, subtracted from this element's position.
-->
<script>
  import {getContext} from "svelte";
  import ElementView from "./ElementView.svelte";
  import ShapeView from "./ShapeView.svelte";
  import ImageView from "./ImageView.svelte";
  import TableView from "./TableView.svelte";
  import ChartView from "./ChartView.svelte";
  import ConnectorView from "./ConnectorView.svelte";

  let {el, fixed = false, offset = {x: 0, y: 0}} = $props();
  const ctx = getContext("slide");
  const state = $derived(ctx.anim?.[el.id]);
  const hidden = $derived(el.hidden || state?.visible === false);
  const transform = $derived([state?.transform, el.rot ? `rotate(${el.rot}deg)` : ""].filter(Boolean).join(" ") || null);
</script>

{#if el.type === "connector"}
  <ConnectorView {el} {offset} {state} {hidden} />
{:else}
  <div class="element" class:fixed data-id={fixed ? null : el.id} data-type={el.type}
    style:left="{el.x - offset.x}px" style:top="{el.y - offset.y}px" style:width="{el.w}px" style:height="{el.h}px"
    style:transform style:opacity={(el.type === "shape" ? 1 : el.opacity ?? 1) * (state?.opacity ?? 1)} style:clip-path={state?.clipPath} style:filter={state?.filter}
    style:visibility={hidden ? "hidden" : null}>
    {#if el.type === "shape"}<ShapeView {el} />
    {:else if el.type === "image"}<ImageView {el} />
    {:else if el.type === "table"}<TableView {el} />
    {:else if el.type === "chart"}<ChartView {el} />
    {:else if el.type === "group"}
      {#each el.children as child (child.id)}<ElementView el={child} {fixed} offset={{x: el.x, y: el.y}} />{/each}
    {/if}
  </div>
{/if}

<style>
  .element { position: absolute; transform-origin: 50% 50%; }  /* a shape applies its own opacity to its SVG and text (ShapeView): a CSS opacity layer on the box shifts dark colours by a step, showing the box's edge */
</style>
