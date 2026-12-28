<!-- TransformOverlay: the free transform box: its outline and eight square handles, in screen pixels. -->
<script>
  import {session, handlePoints} from "./transform.svelte.js";

  let {editor} = $props();
  const screen = p => ({x: p.x * editor.view.zoom + editor.view.panX, y: p.y * editor.view.zoom + editor.view.panY});
  let points = $derived(handlePoints(session).map(p => ({...p, ...screen(p)})));
  let outline = $derived(points.slice(0, 4).map(p => `${p.x},${p.y}`).join(" "));
</script>

{#if session.open}
  <svg class="box" aria-hidden="true">
    <polygon points={outline} class="halo" /><polygon points={outline} class="ink" />
    {#each points as p}<g transform="translate({p.x} {p.y})"><rect class="handle" /></g>{/each}
  </svg>
{/if}

<style>
  .box { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); overflow: visible; }
  polygon { fill: none; }
  .halo { stroke: var(--overlay-halo); stroke-width: var(--overlay-halo-width); }
  .ink { stroke: var(--overlay-ink); stroke-width: var(--line-width); }
  .handle { x: calc(var(--handle-size) / -2); y: calc(var(--handle-size) / -2); width: var(--handle-size); height: var(--handle-size); fill: var(--overlay-halo); stroke: var(--overlay-ink); stroke-width: var(--line-width); }
</style>
