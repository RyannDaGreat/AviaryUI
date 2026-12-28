<!--
  StatusBar: the bottom bar. One line of what to do or what is under the pointer, an error notice with a dismiss
  button when something failed, and the model totals. Its controls never move: the text takes the free space.
-->
<script>
  import {cad} from "./store.svelte.js";
  import {ui} from "./ui.svelte.js";
  import {describePick} from "./scene-data.js";
  import {formatNumber} from "../cad/params.js";

  const MM3_PER_CM3 = 1000;

  const bodies = $derived(cad.result?.bodies ?? []);
  const volume = $derived(bodies.reduce((sum, body) => sum + body.volume, 0));
  const hint = $derived.by(() => {
    if (cad.mode === "pickPlane") return "Click a plane or a flat face to sketch on. Esc cancels.";
    if (cad.mode === "sketch") return ui.sketchStatus?.hint ?? "Sketch";
    if (ui.pick === "edges") return "Click edges on the model to add them. The X in the Edges row clears the list.";
    if (ui.pick === "faces") return "Click faces on the model to add them. The X in the Open faces row clears the list.";
    if (ui.measuring) return ui.measure?.text || "Measure: click points, edges or faces";
    return describePick(ui.hover) || "Drag to orbit · right-drag to pan · wheel to zoom · click a flat face, then Sketch";
  });
</script>

<div class="theme-toolbar status" aria-label="Status bar">
  <span class="bar-text grow" role="status">{hint}</span>
  {#if cad.notice}
    <span class="bar-text notice" role="alert" title={cad.notice}><iconify-icon icon="mdi:alert-circle"></iconify-icon>{cad.notice}</span>
    <button class="icon-button theme-control" type="button" aria-label="Dismiss" onclick={() => cad.notice = null}><iconify-icon icon="mdi:close"></iconify-icon></button>
  {/if}
  <span class="joined-control bar-readout sq-4" aria-label="Bodies">{bodies.length} {bodies.length === 1 ? "body" : "bodies"}</span>
  <span class="joined-control bar-readout sq-5" aria-label="Volume">{formatNumber(volume / MM3_PER_CM3)} cm³</span>
</div>

<style>
  .grow { flex: 1; }
  .notice { color: var(--color-error); gap: var(--space-small); max-width: 50%; }
</style>
