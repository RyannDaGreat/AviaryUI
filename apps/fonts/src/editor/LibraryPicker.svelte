<!--
  Dialog: pick a library font to edit. Families on the left (fuzzy search, only the visible rows are rendered, so 2000 families
  are as quick as 20), the bundled styles of the chosen family on the right.
-->
<script>
  import {Fzf} from "fzf";
  import Modal from "../aviary/svelte/Modal.svelte";
  import MatchedText from "../aviary/svelte/MatchedText.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {matchRuns} from "../aviary/javascript/fuzzy-search.js";
  import {app} from "../state.svelte.js";
  import {styleName, designerLine} from "../lib/catalogue.js";
  import VirtualList from "./VirtualList.svelte";
  import {tokenPx} from "./tokens.js";

  let {onpick} = $props();  // called with (entry, styleKey) when the user opens a style
  let modal = $state(), query = $state(""), chosenId = $state(null), chosenKey = $state(null), rowHeight = $state(0);

  const families = $derived(app.catalogue?.families ?? []);
  const finder = $derived(new Fzf(families, {selector: family => family.name, casing: "case-insensitive"}));
  const results = $derived(query.trim() ? finder.find(query.trim()).map(({item, positions}) => ({family: item, positions})) : families.map(family => ({family, positions: new Set()})));
  const chosen = $derived(chosenId ? app.catalogue.byId.get(chosenId) : null);
  const styleKeys = $derived(chosen ? Object.keys(chosen.files) : []);

  /** Command. Shows the dialog. */
  export function open() {
    rowHeight = tokenPx("--row-height");
    modal.open();
  }

  /** Command. Picks a family and its default style (400, else the first bundled one). */
  function chooseFamily(family) {
    chosenId = family.id;
    chosenKey = "400" in family.files ? "400" : Object.keys(family.files)[0];
  }
  /** Command. Opens the chosen style and closes the dialog. */
  function accept() {
    if (!chosen || !chosenKey) return;
    const entry = chosen, key = chosenKey;
    modal.close();
    onpick(entry, key);
  }
</script>

<Modal bind:this={modal} title="Open a library font" class="wide">
  <div class="picker">
    <div class="theme-toolbar framed" aria-label="Search families">
      <div class="bar-field"><input type="search" bind:value={query} placeholder="Search {families.length.toLocaleString()} families" aria-label="Search library families" autocomplete="off" spellcheck="false" /></div>
      <span class="bar-text">{results.length.toLocaleString()} shown</span>
    </div>
    <div class="columns">
      <div class="families">
        <VirtualList items={results} {rowHeight} label="Families" key={result => result.family.id}>
          {#snippet row(result)}
            <button class="row" class:chosen={result.family.id === chosenId} type="button" aria-pressed={result.family.id === chosenId} onclick={() => chooseFamily(result.family)} ondblclick={accept}>
              <span class="name"><MatchedText runs={matchRuns(result.family.name, result.positions)} /></span>
              <span class="category">{result.family.cat}</span>
            </button>
          {/snippet}
        </VirtualList>
      </div>
      <div class="styles">
        {#if chosen}
          <p class="detail">{chosen.name} · {designerLine(chosen)}</p>
          {#each styleKeys as key (key)}
            <button class="row" class:chosen={key === chosenKey} type="button" aria-pressed={key === chosenKey} onclick={() => chosenKey = key} ondblclick={accept}>{styleName(key)}<span class="category">{key}</span></button>
          {/each}
        {:else}
          <p class="detail">Pick a family to see its styles.</p>
        {/if}
      </div>
    </div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!chosen} onclick={accept}>Edit</button>{/snippet}
</Modal>

<style>
  .picker { display: flex; flex-direction: column; }
  .columns { display: grid; grid-template-columns: 1fr var(--editor-styles-width); height: var(--editor-picker-height); border: var(--line-width) solid var(--line); margin-top: calc(-1 * var(--line-width)); }
  .families { display: flex; flex-direction: column; min-height: var(--zero); border-right: var(--line-width) solid var(--line); }
  .styles { overflow-y: auto; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); width: var(--full); height: var(--row-height); padding: var(--zero) var(--text-inset); border: var(--zero); background: var(--panel); color: var(--text); text-align: left; cursor: pointer; }
  .row:hover { background: var(--hover); }
  .row.chosen { background: var(--selection); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .category { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .detail { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); border-bottom: var(--line-width) solid var(--line); }
</style>
