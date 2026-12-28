<!--
  DetailDialog: everything about one family. Header (name, designers, favourite, compare, edit, download), then tabs:
  Glyphs, Waterfall, Paragraph, Features, Styles & licence. Opens when app.detailId is set; app.detailTab picks the tab.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import GlyphsTab from "./detail/GlyphsTab.svelte";
  import WaterfallTab from "./detail/WaterfallTab.svelte";
  import ParagraphTab from "./detail/ParagraphTab.svelte";
  import FeaturesTab from "./detail/FeaturesTab.svelte";
  import StylesTab from "./detail/StylesTab.svelte";
  import {app, say, toggled} from "../state.svelte.js";
  import {bestKey, cssStack, ensureAll, fetchBytes} from "../lib/fontload.js";
  import {bundledStyles, designerLine, styleName, plural} from "../lib/catalogue.js";
  import {inspectFont} from "../lib/inspect.js";
  import {saveFile} from "../lib/files.js";
  import {openLibraryFont} from "../editor/api.js";
  import {squares} from "../aviary/bar/squares.js";

  const TABS = [{id: "glyphs", label: "Glyphs"}, {id: "waterfall", label: "Waterfall"}, {id: "paragraph", label: "Paragraph"}, {id: "features", label: "Features"}, {id: "styles", label: "Styles"}];
  let modal = $state(), inspection = $state(null), failure = $state(""), downloadValue = $state(null);
  const entry = $derived(app.detailId ? app.catalogue.byId.get(app.detailId) : null);
  const primaryKey = $derived(entry ? bestKey(entry, 400, false) : null);
  const favourite = $derived(entry && app.favourites.includes(entry.id));
  const compared = $derived(entry && app.compareIds.includes(entry.id));
  const downloads = $derived(entry ? Object.keys(entry.files).flatMap(key => [{value: `woff2:${key}`, label: `WOFF2 ${styleName(key)}`}, {value: `ttf:${key}`, label: `TTF ${styleName(key)}`}]) : []);

  $effect(() => {
    if (!entry) return;
    const current = entry;
    inspection = null; failure = "";
    tick().then(() => modal?.open());
    ensureAll(current).catch(error => { failure = error.message; });
    inspectFont(current, primaryKey).then(result => { if (entry === current) inspection = result; }, error => { failure = error.message; });
  });

  /** Command. Saves one bundled file: WOFF2 as bundled, or TTF/OTF decompressed from it. */
  async function download(value) {
    const [format, key] = value.split(":");
    try {
      if (format === "woff2") {
        await saveFile(await fetchBytes(entry, key), `${entry.id}-${key}.woff2`, "font/woff2");
      } else {
        const file = await inspectFont(entry, key), extension = file.font.outlinesFormat === "cff" ? "otf" : "ttf";
        await saveFile(file.sfnt, `${entry.id}-${key}.${extension}`, `font/${extension === "otf" ? "otf" : "ttf"}`);
      }
      say(`Saved ${entry.name} ${styleName(key)} (${format.toUpperCase()}).`);
    } catch (error) { say(`Download failed: ${error.message}`); }
  }
  /** Command. Opens this family in the editor and closes the dialog. */
  async function edit() {
    try { await openLibraryFont(entry, primaryKey); app.view = "editor"; modal.close(); } catch (error) { say(`Could not open ${entry.name} in the editor: ${error.message}`); }
  }
</script>

<Modal bind:this={modal} title={entry ? `${entry.name} details` : "Font details"} class="wide detail" cancel="Close" onclose={() => { app.detailId = null; }}>
  {#if entry}
    <div class="theme-toolbar framed" aria-label="Family bar">
      <span class="bar-label name" style:font-family={cssStack(entry)} style:text-transform="none" style:font-size="var(--detail-name-size)">{entry.name}</span>
      <span class="bar-text">{designerLine(entry)}</span>
      <div class="bar-fill"></div>
      <button class="icon-button theme-control" class:active={favourite} type="button" aria-pressed={favourite} aria-label={favourite ? "Remove favourite" : "Favourite"} onclick={() => app.favourites = toggled(app.favourites, entry.id)}><iconify-icon icon={favourite ? "mdi:star" : "mdi:star-outline"}></iconify-icon></button>
      <button class="icon-button theme-control" class:active={compared} type="button" aria-pressed={compared} aria-label={compared ? "Remove from compare" : "Compare"} onclick={() => app.compareIds = toggled(app.compareIds, entry.id)}><iconify-icon icon="mdi:compare-horizontal"></iconify-icon></button>
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={edit}><iconify-icon icon="mdi:vector-curve"></iconify-icon>Edit</button>
      <div class="bar-slot sq-4"><Dropdown items={downloads} bind:value={downloadValue} ariaLabel="Download" onchange={value => { download(value); downloadValue = null; }}>
        {#snippet trigger()}<iconify-icon icon="mdi:download"></iconify-icon><span class="dropdown-value">Download</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}</Dropdown></div>
    </div>
    <div class="theme-toolbar framed" aria-label="Detail tabs">
      {#each TABS as tab}<button class="theme-control theme-tab" class:active={app.detailTab === tab.id} type="button" aria-pressed={app.detailTab === tab.id} use:squares={{min: 3}} onclick={() => { app.detailTab = tab.id; }}>{tab.label}</button>{/each}
      <div class="bar-fill"></div>
      <span class="bar-text">{bundledStyles(entry).size} of {plural(entry.styles.length, "style")} bundled · {inspection ? `${inspection.glyphCount} glyphs · ${inspection.codes.length} characters` : "reading file…"}</span>
    </div>
    <div class="panel">
      {#if failure}<p class="problem" role="alert">Could not read {entry.name}: {failure}</p>
      {:else if app.detailTab === "glyphs"}<GlyphsTab {entry} {inspection} />
      {:else if app.detailTab === "waterfall"}<WaterfallTab {entry} />
      {:else if app.detailTab === "paragraph"}<ParagraphTab {entry} />
      {:else if app.detailTab === "features"}<FeaturesTab {entry} {inspection} />
      {:else}<StylesTab {entry} onDownload={download} />{/if}
    </div>
  {/if}
</Modal>
