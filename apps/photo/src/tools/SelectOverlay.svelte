<!-- The path being drawn by the lasso or polygon lasso, in screen pixels (the GPU draws the finished selection's ants). -->
<script>
  import {draft} from "./select.svelte.js";
  let {editor} = $props();
  let screen = $derived(draft.points.map(p => `${p.x * editor.view.zoom + editor.view.panX},${p.y * editor.view.zoom + editor.view.panY}`));
  let rubber = $derived(draft.kind === "polygon" && draft.cursor && draft.points.length ? `${draft.cursor.x * editor.view.zoom + editor.view.panX},${draft.cursor.y * editor.view.zoom + editor.view.panY}` : null);
  let start = $derived(draft.points[0] ? [draft.points[0].x * editor.view.zoom + editor.view.panX, draft.points[0].y * editor.view.zoom + editor.view.panY] : null);
</script>

{#if draft.kind && draft.points.length}
  <svg class="path" aria-hidden="true">
    <polyline points={[...screen, ...(rubber ? [rubber] : [])].join(" ")} class="halo" />
    <polyline points={[...screen, ...(rubber ? [rubber] : [])].join(" ")} class="ink" />
    {#if draft.kind === "polygon" && start}<circle cx={start[0]} cy={start[1]} class="start" />{/if}
  </svg>
{/if}

<style>
  /* Black on white so the path reads on any image: the overlay tokens are the same in every theme (app.css). */
  .path { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  polyline { fill: none; stroke-linejoin: round; }
  .halo { stroke: var(--overlay-halo); stroke-width: var(--overlay-halo-width); }
  .ink { stroke: var(--overlay-ink); stroke-width: var(--line-width); stroke-dasharray: var(--overlay-dash); }
  .start { r: var(--overlay-handle-radius); fill: var(--accent); stroke: var(--overlay-halo); }
</style>
