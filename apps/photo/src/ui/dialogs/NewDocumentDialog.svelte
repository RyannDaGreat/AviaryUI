<!-- NewDocumentDialog: a blank document from a size preset (or any size) and a background. -->
<script>
  import {sizeProblem} from "../../state/render.js";
  import Dialog from "./Dialog.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {newDocument} from "../../engine/doc.js";
  import {app, openDocument} from "../../state/app.svelte.js";

  const PRESETS = [
    {value: "hd", label: "Screen 1920 × 1080", w: 1920, h: 1080}, {value: "square", label: "Square 2048", w: 2048, h: 2048},
    {value: "photo", label: "Photo 3:2, 3600 × 2400", w: 3600, h: 2400}, {value: "poster", label: "Poster A3 at 150 dpi", w: 3508, h: 4961},
    {value: "banner", label: "Banner 1500 × 500", w: 1500, h: 500}, {value: "icon", label: "Icon 512", w: 512, h: 512},
  ];
  const BACKGROUNDS = [
    {id: "white", label: "White", icon: "mdi:square-outline"}, {id: "black", label: "Black", icon: "mdi:square"},
    {id: "fg", label: "Foreground", icon: "mdi:format-color-fill"}, {id: "clear", label: "Clear", icon: "mdi:checkerboard"},
  ];
  let dialog;
  let preset = $state("hd"), width = $state(1920), height = $state(1080), name = $state("Untitled"), background = $state("white");

  /**
   * Pure function. The fill colour of a background choice, or null for a transparent document.
   *
   * @example backgroundColor("white", "#336699") // "#ffffff"
   * @example backgroundColor("fg", "#336699") // "#336699"
   * @example backgroundColor("clear", "#336699") // null
   */
  function backgroundColor(id, foreground) {
    return {white: "#ffffff", black: "#000000", fg: foreground, clear: null}[id];
  }

  /** Command. Fill the size fields from a preset. */
  function choosePreset(value) {
    const found = PRESETS.find(p => p.value === value);
    width = found.w; height = found.h;
  }
  let valid = $derived(width >= 1 && height >= 1 && Number.isInteger(width) && Number.isInteger(height));  // a 0 px side has no pixels
  let problem = $derived(valid ? sizeProblem(width, height) : null);  // a size the graphics card cannot hold

  /** Command. Make the new document and close. */
  function create() {
    openDocument(newDocument(width, height, {name: name.trim() || "Untitled", background: backgroundColor(background, app.fg)}), "New document");
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title="New document">
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Name</span><label class="joined-control bar-input bar-fill"><input type="text" bind:value={name} aria-label="Name" onkeydown={event => event.key === "Enter" && valid && create()} /></label></div>
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Preset</span><div class="bar-slot bar-fill"><Dropdown items={PRESETS} bind:value={preset} ariaLabel="Preset" onchange={choosePreset} /></div></div>
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Size</span>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={width} aria-label="Width" /><span>W px</span></label>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={height} aria-label="Height" /><span>H px</span></label></div>
  </div>
  <div class="tiles" style="--tile-columns: 4">
    {#each BACKGROUNDS as option (option.id)}
      <button class="theme-control tile" class:active={background === option.id} type="button" aria-pressed={background === option.id} onclick={() => { background = option.id; }}><iconify-icon icon={option.icon}></iconify-icon>{option.label}</button>
    {/each}
  </div>
  {#if problem}<p class="note">{problem}</p>{/if}
  {#snippet actions()}<button class="theme-control primary" type="button" disabled={!valid || Boolean(problem)} onclick={create}>Create</button>{/snippet}
</Dialog>
