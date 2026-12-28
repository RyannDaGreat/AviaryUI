<!--
  CompareView: the chosen families side by side, with the same text, size, weight and leading. Add families here or with the compare
  button on any card. Columns share one-pixel lines and scroll sideways when there are many.
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import BarSlider from "../controls/BarSlider.svelte";
  import {app, preview, PREVIEW_SIZE, PREVIEW_WEIGHT, PREVIEW_LEADING} from "../state.svelte.js";
  import {cssStack, effectiveWeight, ensureBest, hasSlant} from "../lib/fontload.js";
  import {designerLine, styleCount, plural} from "../lib/catalogue.js";
  import {specimenText, ALPHABET, NUMBERS} from "../lib/specimen.js";

  const families = $derived(app.compareIds.map(id => app.catalogue.byId.get(id)).filter(Boolean));
  const addable = $derived(app.catalogue.families.filter(entry => !app.compareIds.includes(entry.id)).map(entry => ({value: entry.id, label: entry.name})));
  const COMPARE_PARAGRAPH = "Sphinx of black quartz, judge my vow. Pack my box with five dozen liquor jugs. The five boxing wizards jump quickly.";

  $effect(() => { for (const entry of families) ensureBest(entry, preview.weight, preview.italic); });
  /** Command. Removes one family from the comparison. */
  const remove = id => { app.compareIds = app.compareIds.filter(each => each !== id); };
</script>

<section class="compare" aria-label="Compare families">
  <div class="theme-toolbar" aria-label="Compare bar">
    <span class="bar-label joined-control sq-3">Add</span>
    <div class="bar-slot sq-6"><SearchableDropdown label="Add family" items={addable} value="" placeholder="Choose a family" searchPlaceholder="Find family" onchange={id => { app.compareIds = [...app.compareIds, id]; }} /></div>
    <label class="bar-field"><iconify-icon icon="mdi:format-text"></iconify-icon><input bind:value={preview.text} placeholder="Type your own text to compare" aria-label="Compare text" autocomplete="off" /></label>
    <button class="theme-control sq-3" type="button" disabled={!families.length} onclick={() => { app.compareIds = []; }}>Clear all</button>
  </div>
  <div class="theme-toolbar" aria-label="Compare settings bar">
    <BarSlider class="slider" label="Size" bind:value={preview.size} {...PREVIEW_SIZE} />
    <BarSlider class="slider" label="Weight" bind:value={preview.weight} {...PREVIEW_WEIGHT} />
    <BarSlider class="slider" label="Leading" bind:value={preview.lineHeight} {...PREVIEW_LEADING} format={number => number.toFixed(2)} />
    <button class="icon-button theme-control" class:active={preview.italic} type="button" aria-pressed={preview.italic} aria-label="Italic" onclick={() => { preview.italic = !preview.italic; }}><iconify-icon icon="mdi:format-italic"></iconify-icon></button>
  </div>

  {#if families.length}
    <div class="columns">
      {#each families as entry (entry.id)}
        {@const italic = preview.italic && hasSlant(entry, true)}
        <article class="column" style:font-family={cssStack(entry)} style:font-weight={effectiveWeight(entry, preview.weight, italic)} style:font-style={italic ? "italic" : "normal"}>
          <header>
            <button class="name theme-control" type="button" onclick={() => { app.detailId = entry.id; }}><span>{entry.name}</span></button>
            <button class="icon-button theme-control" type="button" aria-label="Remove {entry.name}" onclick={() => remove(entry.id)}><iconify-icon icon="mdi:close"></iconify-icon></button>
          </header>
          <p class="meta">{designerLine(entry)} · {plural(styleCount(entry), "style")} · {entry.cat}</p>
          <p class="main" style:font-size="{preview.size}px" style:line-height={preview.lineHeight}>{specimenText(entry, "sentence", preview.text || COMPARE_PARAGRAPH)}</p>
          <p class="small">{ALPHABET}</p>
          <p class="small">{NUMBERS}</p>
        </article>
      {/each}
    </div>
  {:else}
    <p class="empty">Add two or more families to see them side by side. Use the compare button on a library card, or the list above.</p>
  {/if}
</section>

<style>
  .compare { display: flex; flex-direction: column; height: var(--full); background: var(--background); }
  .compare :global(.slider) { flex: 1 1 calc(4 * var(--toolbar-step)); }
  .columns { flex: 1; min-height: var(--zero); display: grid; grid-auto-flow: column; grid-auto-columns: minmax(calc(12 * var(--toolbar-step)), 1fr); gap: var(--line-width); overflow: auto; margin-top: calc(-1 * var(--line-width)); }
  .column { background: var(--panel); min-width: var(--zero); overflow: hidden; box-shadow: var(--line-width) var(--zero) var(--zero) var(--line); }
  header { display: flex; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); font-family: var(--font-interface); }
  header .name { flex: 1; min-width: var(--zero); justify-content: flex-start; border: var(--zero); background: transparent; }
  header .icon-button { border: var(--zero); border-left: var(--line-width) solid var(--line); background: transparent; }
  header button:hover { background: var(--hover); }
  .meta { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font: var(--font-size-small) var(--font-interface); border-bottom: var(--line-width) solid var(--line); }
  .main { margin: var(--zero); padding: var(--space-medium) var(--text-inset); overflow-wrap: anywhere; }
  .small { margin: var(--zero); padding: var(--space-small) var(--text-inset); font-size: var(--detail-sample-size); border-top: var(--line-width) solid var(--line); overflow-wrap: anywhere; }
  .empty { margin: var(--space-large); color: var(--muted); max-width: calc(24 * var(--toolbar-step)); }
</style>
