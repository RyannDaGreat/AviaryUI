<!-- Dev-only route (?preview=<demo id>): every artboard of a demo, drawn by the export renderer, for checking demo art. -->
<script>
  import {buildDemo} from "../demos/index.js";
  import {docToSvg} from "../doc/svgout.js";
  let {demo} = $props();
  const docPromise = $derived(buildDemo(demo));
</script>

<div class="preview">
  {#await docPromise}
    <p>Loading…</p>
  {:then document}
    {#each document.artboards as board, i}
      <figure data-artboard={i}>{@html docToSvg(document, board, {prefix: "a" + i + "-"})}<figcaption>{board.name} · {board.w} × {board.h}</figcaption></figure>
    {/each}
  {:catch error}
    <pre class="error">{error.stack}</pre>
  {/await}
</div>

<style>
  .preview { display: flex; flex-wrap: wrap; gap: var(--space-large); padding: var(--space-large); background: var(--canvas); min-height: var(--full); align-items: flex-start; }
  figure { margin: var(--zero); }
  figcaption { color: var(--muted); font-size: var(--font-size-small); padding-top: var(--space-small); }
  .error { color: var(--color-error); white-space: pre-wrap; }
</style>
