<!--
  ShapeView — a shape's geometry (fill, line, shadow) as SVG, and its text on top. Flips mirror the geometry only,
  never the text, as in presentation programs. A preset may draw outlines behind its own (the pages of a
  multi-document) and inner marks over its fill (a cube's shaded faces, a smiley's eyes), see shapes.js. An open preset
  (an arc) is a line: it takes the fill colour as its line colour when it has no line of its own. An icon is drawn from
  its own path in a 24-unit box, scaled to the shape.
-->
<script>
  import {getContext} from "svelte";
  import {geomOf, geomPath, geomExtras, ICON_BOX} from "../model/shapes.js";
  import {resolveColor} from "../model/themes.js";
  import {dashArray, shadowFilter, svgStops, gradientVector, shadeColor, DETAIL_INK} from "./paint.js";
  import TextBody from "./TextBody.svelte";

  let {el} = $props();
  const ctx = getContext("slide");
  const OPEN_LINE = 4;  // slide units: the line width of an open preset (arc) that has no line of its own
  const DETAIL_LINE_SHARE = 1 / 40;  // a detail mark's width as a share of the shorter side, when the shape has no line

  const fillId = $derived(`f-${ctx.uid}-${el.id}`);
  const fill = $derived(el.fill ?? {type: "none"});
  const geom = $derived(geomOf(el.geom));
  const paint = $derived(fill.type === "none" ? "none" : fill.type === "solid" ? resolveColor(fill.color, ctx.theme) : `url(#${fillId})`);
  const lineColor = $derived(el.stroke ? resolveColor(el.stroke.color, ctx.theme) : geom.open && fill.type === "solid" ? paint : null);
  const lineWidth = $derived(el.stroke?.width ?? (geom.open ? OPEN_LINE : 0));
  const detailWidth = $derived(el.stroke?.width ?? Math.max(1, Math.min(el.w, el.h) * DETAIL_LINE_SHARE));
  const flip = $derived(el.flipH || el.flipV ? `translate(${el.flipH ? el.w : 0} ${el.flipV ? el.h : 0}) scale(${el.flipH ? -1 : 1} ${el.flipV ? -1 : 1})` : null);
  const iconScale = $derived(el.geom === "icon" ? `scale(${el.w / ICON_BOX} ${el.h / ICON_BOX})` : null);
  const extras = $derived(geomExtras(el));
  const hasGeometry = $derived(fill.type !== "none" || el.stroke);
</script>

{#if hasGeometry}
  <svg class="geometry" width={el.w} height={el.h} viewBox="0 0 {el.w} {el.h}" style:filter={shadowFilter(el.shadow, ctx.theme)} aria-hidden="true">
    {#if fill.type === "gradient"}
      {@const v = gradientVector(fill.angle ?? 180)}
      <defs><linearGradient id={fillId} x1={v.x1} y1={v.y1} x2={v.x2} y2={v.y2}>{#each svgStops(fill, ctx.theme) as s}<stop offset={s.offset} stop-color={s.color} />{/each}</linearGradient></defs>
    {:else if fill.type === "radial"}
      <defs><radialGradient id={fillId} cx="{fill.cx ?? 50}%" cy="{fill.cy ?? 50}%" r="50%">{#each svgStops(fill, ctx.theme) as s}<stop offset={s.offset} stop-color={s.color} />{/each}</radialGradient></defs>
    {:else if fill.type === "image"}
      <defs><pattern id={fillId} width="1" height="1" patternContentUnits="objectBoundingBox"><image href={ctx.assets[fill.assetId]?.data} width="1" height="1" preserveAspectRatio={fill.fit === "contain" ? "xMidYMid meet" : "xMidYMid slice"} /></pattern></defs>
    {:else if fill.type === "pattern"}
      {@const s = fill.spacing ?? 40}
      <defs><pattern id={fillId} width={s} height={s} patternUnits="userSpaceOnUse"><path d="M{s} 0V{s}H0" fill="none" stroke={resolveColor(fill.color, ctx.theme)} stroke-width="1" /></pattern></defs>
    {/if}
    <g transform={flip} opacity={el.opacity ?? 1}>
      {#each extras.back as d}
        <path {d} fill={paint} stroke={lineColor ?? "none"} stroke-width={lineWidth} stroke-dasharray={dashArray(el.stroke)} stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      {/each}
      <path d={geomPath(el)} transform={iconScale} fill={geom.open ? "none" : paint} stroke={lineColor ?? "none"} stroke-width={lineWidth}
        stroke-dasharray={dashArray(el.stroke)} stroke-linejoin="round" stroke-linecap={geom.open ? "round" : null} vector-effect="non-scaling-stroke" />
      {#each extras.details as detail}
        {#if detail.line}
          <path d={detail.d} fill="none" stroke={lineColor ?? (detail.outside && fill.type === "solid" ? paint : DETAIL_INK)} stroke-width={detailWidth} stroke-linecap="round" vector-effect="non-scaling-stroke" />
        {:else}
          <path d={detail.d} fill={fill.type === "none" ? "none" : shadeColor(detail.shade)} stroke={lineColor ?? "none"} stroke-width={lineWidth} stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        {/if}
      {/each}
    </g>
  </svg>
{/if}
{#if el.text}<div class="text-layer" style:opacity={el.opacity === 1 || el.opacity === undefined ? null : el.opacity}><TextBody {el} body={el.text} /></div>{/if}

<style>
  .text-layer { position: absolute; inset: var(--zero); }
  .geometry { position: absolute; inset: var(--zero); overflow: visible; display: block; }
</style>
