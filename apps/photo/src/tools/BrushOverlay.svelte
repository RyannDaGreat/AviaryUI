<!-- BrushOverlay: the brush's outline at the pointer (its real size on the photo) and, for clone and heal, the source cross. -->
<script>
  import {app} from "../state/app.svelte.js";
  import {cursor} from "./brush.svelte.js";
  import {cloneSource} from "./cloneSource.svelte.js";

  const CROSS_ARM = 6;  // half the length of the source cross, in screen pixels
  let {editor} = $props();
  let radius = $derived(app.options[app.tool].size * editor.view.zoom / 2);
  let usesSource = $derived(app.tool === "clone" || app.tool === "heal");
  let source = $derived.by(() => {
    if (!usesSource || !cloneSource.set) return null;
    const at = cloneSource.offset ? {x: cursor.x + cloneSource.offset.dx * editor.view.zoom, y: cursor.y + cloneSource.offset.dy * editor.view.zoom} : null;
    return at ?? {x: cloneSource.x * editor.view.zoom + editor.view.panX, y: cloneSource.y * editor.view.zoom + editor.view.panY};
  });
</script>

<svg class="brush" aria-hidden="true">
  {#if cursor.visible}
    <circle cx={cursor.x} cy={cursor.y} r={radius} class="halo" /><circle cx={cursor.x} cy={cursor.y} r={radius} class="ink" />
  {/if}
  {#if source}
    <path d="M{source.x - CROSS_ARM} {source.y}H{source.x + CROSS_ARM}M{source.x} {source.y - CROSS_ARM}V{source.y + CROSS_ARM}" class="halo" />
    <path d="M{source.x - CROSS_ARM} {source.y}H{source.x + CROSS_ARM}M{source.x} {source.y - CROSS_ARM}V{source.y + CROSS_ARM}" class="ink" />
  {/if}
</svg>

<style>
  .brush { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  circle, path { fill: none; }
  .halo { stroke: var(--overlay-halo); stroke-width: var(--overlay-halo-width); }
  .ink { stroke: var(--overlay-ink); stroke-width: var(--line-width); }
</style>
