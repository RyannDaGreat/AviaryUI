<!--
  FontCard: one live specimen in the library grid. A head bar (name, favourite, compare, edit), the specimen, a foot line (designer, styles, licence).
  The font loads lazily, 90 ms after the card appears (so fast scrolling does not load every card it passes).
  Props: entry (catalogue entry), text (specimen text), squares (specimen height in squares), selected-state comes from app.
-->
<script>
  import {app, preview, say, toggled} from "../state.svelte.js";
  import {cssStack, ensureBest, effectiveWeight, hasSlant} from "../lib/fontload.js";
  import {designerLine, styleCount, plural} from "../lib/catalogue.js";
  import {openLibraryFont} from "../editor/api.js";

  let {entry, text, squares, lines} = $props();
  let ready = $state(false), failure = $state("");
  const LOAD_DELAY_MS = 90;
  const favourite = $derived(app.favourites.includes(entry.id));
  const compared = $derived(app.compareIds.includes(entry.id));
  const italic = $derived(preview.italic && hasSlant(entry, true));
  const weight = $derived(effectiveWeight(entry, preview.weight, italic));

  $effect(() => {
    const wantWeight = preview.weight, wantItalic = preview.italic;
    const timer = setTimeout(() => ensureBest(entry, wantWeight, wantItalic).then(() => { ready = true; failure = ""; }, error => { failure = error.message; }), LOAD_DELAY_MS);
    return () => clearTimeout(timer);
  });

  /** Command. Opens this family in the editor. */
  async function edit(event) {
    event.stopPropagation();
    const key = Object.keys(entry.files)[0];
    try { await openLibraryFont(entry, key); app.view = "editor"; } catch (error) { say(`Could not open ${entry.name} in the editor: ${error.message}`); }
  }
</script>

<article class="card" style:--specimen-squares={squares} style:--lines={lines}>
  <div class="card-head">
    <button class="card-name theme-control card-button" type="button" onclick={() => { app.detailId = entry.id; }} title="Open details"><span>{entry.name}</span></button>
    <button class="icon-button theme-control card-button" class:active={favourite} type="button" aria-pressed={favourite} aria-label={favourite ? "Remove favourite" : "Favourite"} onclick={() => app.favourites = toggled(app.favourites, entry.id)}><iconify-icon icon={favourite ? "mdi:star" : "mdi:star-outline"}></iconify-icon></button>
    <button class="icon-button theme-control card-button" class:active={compared} type="button" aria-pressed={compared} aria-label={compared ? "Remove from compare" : "Compare"} onclick={() => app.compareIds = toggled(app.compareIds, entry.id)}><iconify-icon icon="mdi:compare-horizontal"></iconify-icon></button>
    <button class="icon-button theme-control card-button" type="button" aria-label="Edit in Penguin Type" onclick={edit}><iconify-icon icon="mdi:vector-curve"></iconify-icon></button>
  </div>
  <button class="specimen" type="button" aria-label={`${entry.name} specimen: open details`} onclick={() => { app.detailId = entry.id; }}
    style:font-family={ready ? cssStack(entry) : undefined} style:font-size="{preview.size}px" style:line-height={preview.lineHeight}
    style:font-weight={weight} style:font-style={italic ? "italic" : "normal"} class:pending={!ready && !failure}>
    {#if failure}<span class="failure" role="alert">Could not load {entry.name}: {failure}</span>{:else}{text}{/if}
  </button>
  <div class="foot"><span class="designer">{designerLine(entry)}</span><span class="meta">{plural(styleCount(entry), "style")} · {entry.lic.split("-")[0]}</span></div>
</article>

<style>
  .card { display: flex; flex-direction: column; background: var(--panel); min-width: var(--zero); position: relative; height: calc(var(--toolbar-height) + var(--specimen-squares) * var(--toolbar-step) + var(--card-foot)); box-shadow: var(--line-width) var(--zero) var(--zero) var(--line), var(--zero) var(--line-width) var(--zero) var(--line); }
  .card:hover, .card:focus-within { z-index: var(--sticky-layer); outline: var(--line-width) solid var(--strong-line); }
  .card-head { display: flex; height: var(--toolbar-height); flex: none; border-bottom: var(--line-width) solid var(--line); }
  /* head buttons are plain cells of the card: a left line between them, a four-edge outline on hover (it lies on the shared lines) */
  .card-button { border: var(--zero); border-left: var(--line-width) solid var(--line); border-radius: var(--zero); background: transparent; height: var(--full); position: relative; }
  .card-button:hover { background: var(--hover); outline: var(--line-width) solid var(--strong-line); z-index: var(--sticky-layer); }
  .card-name { flex: 1; min-width: var(--zero); justify-content: flex-start; text-align: left; border-left: var(--zero); }
  .card-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .specimen { flex: 1; min-height: var(--zero); border: var(--zero); background: transparent; text-align: left; padding: var(--zero) var(--text-inset); overflow: hidden; cursor: pointer; color: var(--text); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--lines); line-clamp: var(--lines); overflow-wrap: anywhere; }  /* two lines, then an ellipsis: never half a line */
  .specimen.pending { color: var(--muted); font-family: var(--font-interface); }
  .failure { font: var(--font-size-small) var(--font-interface); color: var(--color-error); }
  .foot { height: var(--card-foot); flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .designer { overflow: hidden; text-overflow: ellipsis; min-width: var(--zero); }
  .meta { flex: none; }
</style>
