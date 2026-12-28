<!--
  ExportDialog: writes the Material node's maps (or the viewed node's output) as PNG files at a chosen resolution. The
  GPU renders each map at that size in its own pass chain, freeing textures as it goes, so 4K exports fit. One map is saved
  as a PNG, several as one zip.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {doc, ui} from "../graph/doc.svelte.js";
  import {engine} from "../graph/runtime.svelte.js";
  import {defOf} from "../engine/registry.js";
  import {MATERIAL_CHANNELS} from "../engine/nodes/output.js";
  import {encodePng, saveMaps, safeName} from "../graph/io.js";
  import {reportError} from "../graph/session.svelte.js";
  import {overlays} from "../state.svelte.js";

  const WEBGL2_MIN_TEXTURE_SIZE = 2048;  // every WebGL 2 GPU makes textures at least this big; used until the engine reports its own limit
  /** Pure function. Every power of two from 1 up to max: the square export sizes. @example powersOfTwoUpTo(8) // [1, 2, 4, 8] */
  const powersOfTwoUpTo = max => Array.from({length: Math.floor(Math.log2(max)) + 1}, (_, i) => 2 ** i);
  const DEFAULT_SIZE = 2048;
  let modal = $state();
  let size = $state(DEFAULT_SIZE);
  let flipGreen = $state(false);
  let chosen = $state(new Set());
  let busy = $state(false);
  let status = $state("");

  const material = $derived(doc.nodes.find(node => node.type === "material"));
  const linked = $derived(new Set(doc.links.filter(link => link.to === material?.id).map(link => link.toPort)));
  const viewedNode = $derived(doc.nodes.find(node => node.id === ui.viewed));
  const mode = $derived(overlays.exportViewed || !material ? "viewed" : "material");
  /** Query. Largest texture the GPU makes (a real limit of the graphics hardware). */
  const maxSize = $derived(engine ? engine.gl.getParameter(engine.gl.MAX_TEXTURE_SIZE) : WEBGL2_MIN_TEXTURE_SIZE);
  const sizeItems = $derived(powersOfTwoUpTo(maxSize).map(value => ({value, label: `${value} x ${value}`})));
  const total = $derived(mode === "viewed" ? 1 : chosen.size);

  $effect(() => {
    if (overlays.exportDialog && modal) {
      chosen = new Set(MATERIAL_CHANNELS.map(c => c.id).filter(id => linked.has(id)));
      status = "";
      tick().then(() => modal.open());
    }
  });

  /** Command. Toggles a material channel in the export. */
  function toggle(id) {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id); else next.add(id);
    chosen = next;
  }

  /** Command. Renders and saves. */
  async function run() {
    busy = true;
    try {
      const base = safeName(doc.name);
      let targets, names;
      if (mode === "viewed") {
        const def = defOf(viewedNode.type);
        const port = def.outputs.find(p => p.id === ui.viewedPort) ?? def.outputs.find(p => !p.hidden) ?? def.outputs[0];
        targets = [{nodeId: viewedNode.id, port: port.id}];
        names = [`${base}_${safeName(viewedNode.label ?? def.name)}_${port.id}.png`];
      } else {
        const channels = MATERIAL_CHANNELS.filter(c => chosen.has(c.id));
        targets = channels.map(c => ({nodeId: material.id, port: c.id, flipGreen: flipGreen && c.id === "normal"}));
        names = channels.map(c => `${base}_${c.suffix}.png`);
      }
      status = `Rendering ${targets.length} ${targets.length === 1 ? "map" : "maps"} at ${size} x ${size}…`;
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));  // let the status paint before the GPU blocks the page
      const pixels = engine.exportPixels($state.snapshot(doc), size, targets);
      status = "Encoding PNG…";
      const files = await Promise.all(pixels.map(async (image, i) => ({name: names[i], blob: await encodePng(image)})));
      const saved = await saveMaps(files, `${base}_maps`);
      if (saved) { status = ""; modal.close(); }
      else status = "Not saved.";
    } catch (error) {
      status = "";
      await reportError("The export failed", error);
    } finally {
      busy = false;
    }
  }
</script>

<Modal bind:this={modal} title="Export maps" class="fit" onclose={() => { overlays.exportDialog = false; overlays.exportViewed = false; }}>
  <div class="form">
    <div class="theme-toolbar framed" aria-label="Export size"><span class="bar-label joined-control sq-3">Size</span><div class="bar-slot sq-5"><Dropdown items={sizeItems} value={size} ariaLabel="Export size" onchange={value => { size = value; }} /></div></div>
    {#if mode === "material"}
      <div class="tiles" role="group" aria-label="Maps to export">
        {#each MATERIAL_CHANNELS as channel (channel.id)}
          <button class="theme-control tile" class:active={chosen.has(channel.id)} type="button" aria-pressed={chosen.has(channel.id)} onclick={() => toggle(channel.id)}>
            <iconify-icon icon={chosen.has(channel.id) ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon><span>{channel.name}</span>
          </button>
        {/each}
      </div>
      <div class="theme-toolbar framed" aria-label="Normal map format"><span class="bar-label joined-control sq-5">Normal map</span><button class="theme-control sq-3" class:active={flipGreen} type="button" aria-pressed={flipGreen} onclick={() => { flipGreen = !flipGreen; }}>{flipGreen ? "DirectX" : "OpenGL"}</button></div>
    {:else}
      <p class="note">{viewedNode ? `Exports the viewed output of ${viewedNode.label ?? defOf(viewedNode.type).name}.` : "Nothing is viewed. Click a node's eye first."}</p>
    {/if}
    <p class="status" role="status">{status || "\u00a0"}</p>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={busy || total === 0 || (mode === "viewed" && !viewedNode)} onclick={run}>{busy ? "Working…" : "Export"}</button>{/snippet}
</Modal>

<style>
  .form { display: flex; flex-direction: column; gap: var(--space-large); min-width: calc(9 * var(--toolbar-step)); }
  .tiles { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-small); }
  .tile { height: var(--toolbar-height); justify-content: flex-start; border: var(--line-width) solid var(--line); }
  .tile.active { color: var(--accent); border-color: var(--accent); }
  .note, .status { margin: var(--zero); color: var(--muted); }
</style>
