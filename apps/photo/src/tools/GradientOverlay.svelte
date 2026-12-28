<!-- GradientOverlay: the line from where the gradient starts to where it ends, with a handle at each end, while dragging. -->
<script>
  import {line} from "./fill.svelte.js";

  let {editor} = $props();
  const screen = p => ({x: p.x * editor.view.zoom + editor.view.panX, y: p.y * editor.view.zoom + editor.view.panY});
  let a = $derived(screen(line.a)), b = $derived(screen(line.b));
</script>

{#if line.active}
  <svg class="line" aria-hidden="true">
    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="halo" /><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="ink" />
    {#each [a, b] as end}<circle cx={end.x} cy={end.y} class="end" />{/each}
  </svg>
{/if}

<style>
  .line { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  .halo { stroke: var(--overlay-halo); stroke-width: var(--overlay-halo-width); }
  .ink { stroke: var(--overlay-ink); stroke-width: var(--line-width); }
  .end { r: var(--overlay-handle-radius); fill: var(--accent); stroke: var(--overlay-halo); }
</style>
