<!-- New document: pick an artboard size (square tiles), or type your own. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {editor} from "../editor/store.svelte.js";
  import {confirmDiscard, fitAll} from "../editor/actions.js";
  import {doc, artboard, layer} from "../doc/model.js";

  const PRESETS = [
    {name: "Web page", icon: "mdi:monitor", w: 1440, h: 900},
    {name: "Slide", icon: "mdi:presentation", w: 1920, h: 1080},
    {name: "Social post", icon: "mdi:instagram", w: 1080, h: 1080},
    {name: "Poster", icon: "mdi:image-frame", w: 1080, h: 1440},
    {name: "A4 page", icon: "mdi:file-document-outline", w: 794, h: 1123},
    {name: "Icon", icon: "mdi:shape-outline", w: 512, h: 512},
    {name: "Logo", icon: "mdi:hexagon-slice-6", w: 1000, h: 1000},
    {name: "Phone", icon: "mdi:cellphone", w: 390, h: 844},
    {name: "Banner", icon: "mdi:flag-variant-outline", w: 1500, h: 500},
  ];
  let modal, width = $state(1280), height = $state(800), chosen = $state(null);

  /** Command. Opens the dialog. */
  export const open = () => { chosen = null; modal.open(); };
  /** Command. Picks a preset: its size fills the fields. */
  function choose(p) { chosen = p.name; width = p.w; height = p.h; }

  /** Command. Creates the blank document (after asking about unsaved work). */
  async function create() {
    const w = Math.round(Number(width)), h = Math.round(Number(height));
    if (!(w > 0 && h > 0)) { editor.say("Width and height must be positive numbers.", "error"); return; }
    modal.close();
    if (!(await confirmDiscard())) return;
    editor.load(doc("Untitled", [artboard(chosen ?? "Artboard 1", 0, 0, w, h)], [layer("Layer 1")]), "Untitled.pvec.json");
    editor.tool = "select";
    fitAll(false);
  }
</script>

<Modal bind:this={modal} title="New document" class="fit">
  <div class="tiles" role="group" aria-label="Artboard size">
    {#each PRESETS as p}
      <button class="theme-control tile" class:chosen={chosen === p.name} type="button" aria-pressed={chosen === p.name} onclick={() => choose(p)}>
        <iconify-icon icon={p.icon}></iconify-icon><span>{p.name}</span><small>{p.w} × {p.h}</small>
      </button>
    {/each}
  </div>
  <div class="theme-toolbar framed size-bar" aria-label="Custom size">
    <label class="joined-control bar-input sq-4"><span>Width</span><input type="number" min="1" aria-label="Width" bind:value={width} onfocus={() => { chosen = null; }} /></label>
    <label class="joined-control bar-input sq-4"><span>Height</span><input type="number" min="1" aria-label="Height" bind:value={height} onfocus={() => { chosen = null; }} /></label>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={create}>Create</button>{/snippet}
</Modal>

<style>
  .tiles { display: grid; grid-template-columns: repeat(3, calc(3 * var(--toolbar-step) + var(--line-width))); gap: var(--space-large); margin-bottom: var(--space-large); }
  .tile { flex-direction: column; justify-content: center; gap: var(--space-small); height: calc(3 * var(--toolbar-step) + var(--line-width)); text-transform: none; border: var(--line-width) solid var(--line); }
  .tile iconify-icon { color: var(--accent); }
  .tile small { color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
  .tile.chosen { border-color: var(--accent); background: var(--selection); }
  .size-bar { width: fit-content; }
</style>
