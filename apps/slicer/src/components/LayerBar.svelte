<!-- Layer bar (Preview view): a vertical bar, one square wide. Up / down arrows, the layer number, and the layer slider. -->
<script>
  import Slider from "./Slider.svelte";
  import {store} from "../store/store.svelte.js";
  import {layerEndHead} from "../lib/preview.js";

  const parsed = $derived(store.slice.parsed);
  const last = $derived(parsed ? Math.max(0, parsed.layerCount - 1) : 0);
  const layer = $derived(parsed ? parsed.layer[Math.min(parsed.n - 1, Math.floor(store.preview.head))] : 0);

  /** Command. Moves the playhead to the end of a layer. */
  const goto = value => { store.preview.head = layerEndHead(parsed, Math.min(last, Math.max(0, value))); };
</script>

<div class="theme-toolbar vertical" aria-label="Layer bar">
  <button class="icon-button theme-control" type="button" aria-label="Next layer" title="Next layer (Up)" disabled={!parsed || layer >= last} onclick={() => goto(layer + 1)}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
  <span class="joined-control layer-cell current" role="status" aria-label="Current layer" title={parsed ? `Layer ${layer + 1} of ${last + 1}` : undefined}>{parsed ? layer + 1 : "–"}</span>
  <div class="joined-control slider-cell">{#if parsed}<Slider vertical value={layer} min={0} max={last} label="Layer" valueText={`Layer ${layer + 1} of ${last + 1}`} onchange={goto} />{/if}</div>
  <span class="joined-control layer-cell muted" aria-label="First layer" title="First layer">{parsed ? 1 : "–"}</span>
  <button class="icon-button theme-control" type="button" aria-label="Previous layer" title="Previous layer (Down)" disabled={!parsed || layer <= 0} onclick={() => goto(layer - 1)}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
</div>

<style>
  .layer-cell { display: flex; align-items: center; justify-content: center; font-family: var(--font-code); font-size: var(--font-size-small); background: var(--panel); }
  .muted { color: var(--muted); }
  .current { color: var(--accent); }
  .slider-cell { flex: 1; min-height: var(--zero); overflow: hidden; }
</style>
