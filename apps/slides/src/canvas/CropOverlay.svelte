<!--
  CropOverlay — crop mode for one image element, in screen pixels: the whole image dimmed, the kept part at full
  strength, crop handles (corner brackets and side bars) on the kept part. Dragging a handle trims (data-handle
  "crop-<handle>"); dragging the image pans it under the frame ("crop-pan"). The canvas does the dragging.
-->
<script>
  import {viewport} from "./view.svelte.js";
  import {cropFrame, HANDLES} from "../lib/model/geometry.js";

  let {el, src} = $props();

  const ARM = 14;  // px: length of each arm of a corner bracket and half a side bar, long enough to read as a crop mark
  const HIT = 18;  // px: the square around each crop mark that grabs it

  const frame = $derived(cropFrame(el));
  const z = $derived(viewport.zoom);
  const origin = $derived({x: frame.c0.x * z + viewport.panX, y: frame.c0.y * z + viewport.panY});
  /** Pure function. A crop-frame box in screen pixels relative to the frame's centre. */
  const px = box => ({x: box.x * z, y: box.y * z, w: box.w * z, h: box.h * z});
  const full = $derived(px(frame.full));
  const vis = $derived(px(frame.vis));
  const flip = $derived(`translate(${el.flipH ? 2 * full.x + full.w : 0} ${el.flipV ? 2 * full.y + full.h : 0}) scale(${el.flipH ? -1 : 1} ${el.flipV ? -1 : 1})`);

  /**
   * Pure function. The SVG path of a crop mark at a handle of a box: an L for corners, a bar for sides.
   *
   * @example // markPath("nw", {x: 0, y: 0, w: 100, h: 50}) === "M0 14V0H14"
   */
  function markPath(name, box) {
    const [fx, fy] = HANDLES[name];
    const x = box.x + fx * box.w, y = box.y + fy * box.h;
    if (fx !== 0.5 && fy !== 0.5) return `M${x} ${y + (fy ? -ARM : ARM)}V${y}H${x + (fx ? -ARM : ARM)}`;
    return fx === 0.5 ? `M${x - ARM} ${y}H${x + ARM}` : `M${x} ${y - ARM}V${y + ARM}`;
  }
</script>

<svg class="crop" aria-hidden="true">
  <defs><clipPath id="crop-keep"><rect x={vis.x} y={vis.y} width={vis.w} height={vis.h} /></clipPath></defs>
  <g transform="translate({origin.x} {origin.y}) rotate({frame.rot})">
    <rect class="pan" data-handle="crop-pan" x={full.x} y={full.y} width={full.w} height={full.h} />
    <g class="dim" transform={flip}><image href={src} x={full.x} y={full.y} width={full.w} height={full.h} preserveAspectRatio="none" /></g>
    <rect class="shade" x={full.x} y={full.y} width={full.w} height={full.h} />
    <g clip-path="url(#crop-keep)" transform={flip}><image href={src} x={full.x} y={full.y} width={full.w} height={full.h} preserveAspectRatio="none" /></g>
    <rect class="edge" x={full.x} y={full.y} width={full.w} height={full.h} />
    <rect class="keep" x={vis.x} y={vis.y} width={vis.w} height={vis.h} />
    {#each Object.keys(HANDLES) as name}
      {@const [fx, fy] = HANDLES[name]}
      <path class="mark-under" d={markPath(name, vis)} />
      <path class="mark" d={markPath(name, vis)} />
      <rect class="hit" data-handle="crop-{name}" x={vis.x + fx * vis.w - HIT / 2} y={vis.y + fy * vis.h - HIT / 2} width={HIT} height={HIT}
        style:cursor={fx === 0.5 ? "ns-resize" : fy === 0.5 ? "ew-resize" : fx === fy ? "nwse-resize" : "nesw-resize"} />
    {/each}
  </g>
</svg>

<style>
  .crop { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; overflow: visible; }
  .pan { fill: transparent; pointer-events: all; cursor: move; }
  .dim, .shade, .edge, .keep, .mark, .mark-under, image { pointer-events: none; }
  .shade { fill: var(--crop-shade); }
  .edge { fill: none; stroke: var(--handle-fill); stroke-width: var(--line-width); stroke-dasharray: var(--dash-short); }
  .keep { fill: none; stroke: var(--accent); stroke-width: var(--line-width); }
  .mark-under { fill: none; stroke: var(--handle-fill); stroke-width: var(--crop-mark-outline); stroke-linecap: square; }
  .mark { fill: none; stroke: var(--crop-mark); stroke-width: var(--crop-mark-width); stroke-linecap: square; }
  .hit { fill: transparent; pointer-events: all; }
</style>
