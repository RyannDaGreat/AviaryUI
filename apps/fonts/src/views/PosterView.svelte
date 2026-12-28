<!--
  PosterView: a specimen poster maker. Pick a family, a layout, colours and a headline; the poster is a fixed 900 x 1200 sheet scaled to fit.
  Save the setup as a JSON file, open one, or export a PNG (twice the sheet size).
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import PosterArt from "./PosterArt.svelte";
  import {app, say} from "../state.svelte.js";
  import {elementToPng} from "../lib/export-image.js";
  import {saveFile, openFile} from "../lib/files.js";

  const LAYOUTS = [{value: "swiss", label: "Swiss grid"}, {value: "classic", label: "Classic"}, {value: "bold", label: "Bold stack"}, {value: "wall", label: "Glyph wall"}];
  const PALETTES = [{value: "ink", label: "Ink"}, {value: "night", label: "Night"}, {value: "sea", label: "Sea"}, {value: "rose", label: "Rose"}];
  const SHEET_WIDTH = 900, SHEET_HEIGHT = 1200;  // the poster's design size in px (PosterArt)
  const EXPORT_SCALE = 2;
  const items = app.catalogue.families.map(entry => ({value: entry.id, label: entry.name}));
  let element = $state(), stageWidth = $state(0), stageHeight = $state(0);
  const entry = $derived(app.catalogue.byId.get(app.poster.id));
  const fit = $derived(Math.min(stageWidth / SHEET_WIDTH, stageHeight / SHEET_HEIGHT) || 0);

  /** Command. Saves the poster as a PNG file. */
  async function exportPng() {
    try { say("Drawing the poster…"); const blob = await elementToPng(element, entry, EXPORT_SCALE); await saveFile(blob, `${entry.id}-poster.png`, "image/png"); say(`Saved ${entry.id}-poster.png`); }
    catch (error) { say(`Could not export the poster: ${error.message}`); }
  }
  /** Command. Saves the poster setup (family, layout, colours, headline) as JSON. */
  async function saveSetup() {
    try {
      await saveFile(JSON.stringify({penguinTypePoster: 1, ...app.poster}, null, 2), `${entry.id}-poster.json`, "application/json");
      say("Saved the poster setup.");
    } catch (error) { say(`Could not save the poster setup: ${error.message}`); }
  }
  /** Command. Opens a saved poster setup. */
  async function openSetup() {
    try {
      const file = await openFile([".json"], "Poster setup");
      if (!file) return;
      const data = JSON.parse(await file.text());
      if (data.penguinTypePoster !== 1 || !app.catalogue.byId.has(data.id)) throw new Error("this is not a Penguin Type poster file, or its font is not in the library");
      if (!LAYOUTS.some(each => each.value === data.layout) || !PALETTES.some(each => each.value === data.palette) || typeof data.text !== "string") throw new Error("its layout, colours or headline are not ones this poster maker has");
      Object.assign(app.poster, {id: data.id, layout: data.layout, palette: data.palette, text: data.text});
      say(`Opened ${file.name}`);
    } catch (error) { say(`Could not open the poster setup: ${error.message}`); }
  }
</script>

<section class="poster-view" aria-label="Specimen poster">
  <div class="theme-toolbar" aria-label="Poster bar">
    <span class="bar-label joined-control sq-2">Font</span>
    <div class="bar-slot sq-6"><SearchableDropdown label="Poster font" {items} value={app.poster.id} searchPlaceholder="Find family" onchange={id => { app.poster.id = id; }} /></div>
    <div class="bar-slot sq-4"><Dropdown items={LAYOUTS} bind:value={app.poster.layout} ariaLabel="Layout" /></div>
    <div class="bar-slot sq-3"><Dropdown items={PALETTES} bind:value={app.poster.palette} ariaLabel="Colours" /></div>
    <label class="bar-field"><iconify-icon icon="mdi:format-text"></iconify-icon><input bind:value={app.poster.text} placeholder="Headline (empty: the family name)" aria-label="Headline" autocomplete="off" /></label>
    <button class="icon-button theme-control" type="button" aria-label="Open poster setup" onclick={openSetup}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save poster setup" onclick={saveSetup}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <button class="theme-control bar-primary sq-4" type="button" onclick={exportPng}><iconify-icon icon="mdi:image-outline"></iconify-icon>Export PNG</button>
  </div>
  <div class="stage">
    <div class="fitbox" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}>
    <div class="frame" style:width="{SHEET_WIDTH * fit}px" style:height="{SHEET_HEIGHT * fit}px">
      <div class="scaled" style:transform="scale({fit})"><PosterArt {entry} layout={app.poster.layout} palette={app.poster.palette} text={app.poster.text} bind:element /></div>
    </div>
    </div>
  </div>
</section>

<style>
  .poster-view { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .stage { flex: 1; min-height: var(--zero); position: relative; background: var(--canvas); overflow: hidden; margin-top: calc(-1 * var(--line-width)); }
  .fitbox { position: absolute; inset: var(--space-large); display: grid; place-items: center; }
  .frame { position: relative; box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .scaled { transform-origin: top left; position: absolute; top: var(--zero); left: var(--zero); }
</style>
