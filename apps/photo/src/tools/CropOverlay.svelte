<!-- CropOverlay: the crop box on the photo: everything outside it dimmed, thirds lines inside, eight handles. Screen pixels. -->
<script>
  import {app} from "../state/app.svelte.js";
  import {box, cropHandles} from "./crop.svelte.js";

  const THIRDS = [1, 2];  // the rule-of-thirds guides: after one third and after two thirds
  let {editor} = $props();
  const toX = x => x * editor.view.zoom + editor.view.panX, toY = y => y * editor.view.zoom + editor.view.panY;
  let left = $derived(toX(box.x)), top = $derived(toY(box.y)), width = $derived(box.w * editor.view.zoom), height = $derived(box.h * editor.view.zoom);
  let dim = $derived.by(() => {  // four rectangles round the box
    const {w, h} = app.viewportSize, right = left + width, bottom = top + height, wide = Math.max(0, w - right), tall = Math.max(0, h - bottom);
    return [{x: 0, y: 0, w, h: Math.max(0, top)}, {x: 0, y: bottom, w, h: tall}, {x: 0, y: top, w: Math.max(0, left), h: height}, {x: right, y: top, w: wide, h: height}];
  });
  let handles = $derived(cropHandles(box).map(h => ({...h, x: toX(h.x), y: toY(h.y)})));
</script>

{#if box.active}
  <svg class="crop" aria-hidden="true">
    {#each dim as r}<rect class="dim" x={r.x} y={r.y} width={r.w} height={r.h} />{/each}
    <rect x={left} y={top} {width} {height} class="halo" /><rect x={left} y={top} {width} {height} class="ink" />
    {#each THIRDS as n}
      <path class="guide" d="M{left + width * n / 3} {top}V{top + height}M{left} {top + height * n / 3}H{left + width}" />
    {/each}
    {#each handles as h}<g transform="translate({h.x} {h.y})"><rect class="handle" /></g>{/each}
  </svg>
{/if}

<style>
  .crop { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  .dim { fill: var(--scrim-photo); }
  rect.halo, rect.ink { fill: none; }
  .halo { stroke: var(--overlay-halo); stroke-width: var(--overlay-halo-width); }
  .ink { stroke: var(--overlay-ink); stroke-width: var(--line-width); }
  .guide { stroke-width: var(--line-width); fill: none; stroke: var(--overlay-guide); }
  .handle { x: calc(var(--handle-size) / -2); y: calc(var(--handle-size) / -2); width: var(--handle-size); height: var(--handle-size); fill: var(--overlay-halo); stroke: var(--overlay-ink); stroke-width: var(--line-width); }
</style>
