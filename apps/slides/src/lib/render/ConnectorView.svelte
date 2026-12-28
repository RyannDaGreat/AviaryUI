<!--
  ConnectorView — a connector or line: straight, elbow or curved, with optional arrow heads at either end.
  Drawn in an SVG covering the whole slide plane (connectors have no box of their own); only the stroke is hit-testable.
-->
<script>
  import {getContext} from "svelte";
  import {resolveColor} from "../model/themes.js";
  import {dashArray} from "./paint.js";
  import {connectorPath} from "../model/connectors.js";

  let {el, offset = {x: 0, y: 0}, state = null, hidden = false} = $props();
  const ctx = getContext("slide");
  const color = $derived(resolveColor(el.stroke?.color ?? "text", ctx.theme));
  const width = $derived(el.stroke?.width ?? 2);
  const markerId = $derived(`m-${ctx.uid}-${el.id}`);
  const HEAD = 3.2;  // arrow head length in multiples of the line width, so heads scale with the line
  const HIT = 14;  // slide units: the editor's invisible grab band along a thin line, so it can be clicked without pixel hunting
  const editing = $derived(ctx.mode === "edit");
</script>

<svg class="connector" width={ctx.deck.size.w} height={ctx.deck.size.h} style:left="{-offset.x}px" style:top="{-offset.y}px"
  style:opacity={(el.opacity ?? 1) * (state?.opacity ?? 1)} style:clip-path={state?.clipPath} style:transform={state?.transform} style:visibility={hidden ? "hidden" : null} aria-hidden="true">
  <defs>
    {#each [["head", el.headEnd], ["tail", el.tailEnd]] as [end, kind]}
      {#if kind && kind !== "none"}
        <marker id="{markerId}-{end}" viewBox="-5 -5 10 10" markerWidth={HEAD} markerHeight={HEAD} orient="auto-start-reverse" refX="0" refY="0">
          {#if kind === "oval"}<circle r="4" fill={color} />
          {:else if kind === "diamond"}<path d="M-5 0L0 -4L5 0L0 4Z" fill={color} />
          {:else if kind === "arrow"}<path d="M-4 -4L3 0L-4 4" fill="none" stroke={color} stroke-width="2" />
          {:else}<path d="M-5 -4.5L5 0L-5 4.5Z" fill={color} />{/if}
        </marker>
      {/if}
    {/each}
  </defs>
  {#if editing}<path class="hit" data-id={el.id} data-type="connector" d={connectorPath(el)} fill="none" stroke="transparent" stroke-width={Math.max(width, HIT)} stroke-linecap="round" />{/if}
  <path class="line" data-id={el.id} data-type="connector" d={connectorPath(el)} fill="none" stroke={color} stroke-width={width} stroke-dasharray={dashArray(el.stroke)}
    stroke-linecap="round" stroke-linejoin="round" marker-start={el.headEnd && el.headEnd !== "none" ? `url(#${markerId}-head)` : null}
    marker-end={el.tailEnd && el.tailEnd !== "none" ? `url(#${markerId}-tail)` : null} />
</svg>

<style>
  .connector { position: absolute; overflow: visible; pointer-events: none; }
  .line, .hit { pointer-events: stroke; }
</style>
