<!--
  WebSurgeBrowser: the preset browser for a WebSurge channel. Every WebSurge preset (the factory sounds and the third-party
  banks), searchable, grouped by bank and category. Clicking a preset loads it into the channel and plays a note, so choosing
  is by ear; "Use" keeps the choice as one undo step, Cancel (or Escape) puts the old preset back. Arrow keys move through the
  list from the search box. Call `open(channel)` (bind:this).
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {searchItems, searchSyntaxError} from "../aviary/javascript/fuzzy-search.js";
  import {beginGesture, endGesture, previewNote} from "../state/app.svelte.js";
  import {loadCatalog} from "../audio/websurge/assets.js";

  const ALL_BANKS = "";
  const PREVIEW_VELOCITY = 0.8, PREVIEW_SECONDS = 1.5, PREVIEW_PITCH = 60, PREVIEW_BASS_PITCH = 36;
  /** After an arrow key the sound loads once the key rests this long, so holding the key does not load every preset on the way. */
  const ARROW_SETTLE_MS = 150;

  let modal, list = $state();
  let catalog = $state(null), problem = $state(""), channel = null, original = null, committed = false, settle = 0;
  let query = $state(""), bank = $state(ALL_BANKS), selected = $state("");

  /**
   * Pure function. The note a preset is auditioned with: bass sounds low, the rest at middle C.
   *
   * @param {{category: string}} preset
   * @returns {number} MIDI pitch
   * @example previewPitch({category: "Basses"}) // 36
   * @example previewPitch({category: "Pads"}) // 60
   */
  const previewPitch = preset => /bass/i.test(preset.category) ? PREVIEW_BASS_PITCH : PREVIEW_PITCH;

  /**
   * Pure function. Presets in display order grouped under headings: [{heading, presets}]. Without a search, the chosen bank, one
   * group per category; with a search, every bank is searched and the matches form one group in rank order.
   *
   * @param {{presets: object[]}} catalog
   * @param {string} bank - bank name or ALL_BANKS
   * @param {string} query
   * @returns {{heading: string, presets: object[]}[]}
   * @example groups({presets: [{bank: "Factory", category: "Pads", name: "Air"}]}, "", "")[0].heading // "Factory / Pads"
   */
  function groups(catalog, bank, query) {
    if (query.trim()) {
      const items = catalog.presets.map(preset => ({label: `${preset.name} ${preset.category} ${preset.sub} ${preset.bank}`, preset}));
      const found = searchItems(items, query).map(item => item.preset);
      return found.length ? [{heading: `${found.length} found`, presets: found}] : [];
    }
    const result = [];
    for (const preset of catalog.presets.filter(preset => bank === ALL_BANKS || preset.bank === bank)) {
      const heading = bank === ALL_BANKS ? `${preset.bank} / ${preset.category}` : preset.category;
      let group = result.at(-1);
      if (group?.heading !== heading) { group = {heading, presets: []}; result.push(group); }
      group.presets.push(preset);
    }
    return result;
  }

  const syntaxError = $derived(searchSyntaxError(query));
  const shown = $derived(catalog && !syntaxError ? groups(catalog, bank, query) : []);
  const flat = $derived(shown.flatMap(group => group.presets));
  const bankItems = $derived(catalog ? [ALL_BANKS, ...catalog.banks].map(name => ({name, label: name || "All banks", count: name ? catalog.presets.filter(preset => preset.bank === name).length : catalog.presets.length})) : []);

  /** Query. The preset the channel has now (its id). */
  const current = () => channel.instrument.params.patch;

  /**
   * Command. Show the browser for a channel; its current preset is selected.
   *
   * @param {object} target - a WebSurge channel (live project object)
   */
  export async function open(target) {
    channel = target;
    original = {patch: target.instrument.params.patch, tweaks: target.instrument.params.tweaks ?? null};
    committed = false;
    query = ""; problem = ""; bank = ALL_BANKS;
    selected = original.patch;
    beginGesture();  // everything the browser changes is one undo step
    modal.open();
    try {
      catalog = await loadCatalog();
    } catch (error) {
      problem = `The preset list did not load: ${error.message}`;
      return;
    }
    bank = catalog.byId.get(selected)?.bank ?? ALL_BANKS;
    await tick();
    list?.querySelector(".row.selected")?.scrollIntoView({block: "center"});
  }

  /** Command. Load a preset into the channel and play a note with it. */
  async function choose(preset) {
    selected = preset.id;
    channel.instrument.params.patch = preset.id;
    channel.instrument.params.tweaks = null;  // edits belong to the preset they were made on
    await tick();  // the engine follows the project after Svelte's update
    previewNote(channel.id, previewPitch(preset), PREVIEW_VELOCITY, PREVIEW_SECONDS);
  }

  /** Command. Arrow keys in the search box move the selection; Enter keeps it. */
  function keydown(event) {
    if (event.key === "Enter") { event.preventDefault(); use(); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !flat.length) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(flat.length - 1, flat.findIndex(preset => preset.id === selected) + step));
    selected = flat[index].id;
    tick().then(() => list.querySelector(".row.selected")?.scrollIntoView({block: "nearest"}));
    clearTimeout(settle);
    settle = setTimeout(() => choose(flat[index]), ARROW_SETTLE_MS);
  }

  /** Command. Keep the chosen preset. */
  function use() {
    committed = true;
    modal.close();
  }

  /** Command. The dialog closed (Use, Cancel, Escape): without Use the old preset comes back; the gesture ends either way. */
  function closed() {
    clearTimeout(settle);
    if (!committed) { channel.instrument.params.patch = original.patch; channel.instrument.params.tweaks = original.tweaks; }
    endGesture();
  }
</script>

<Modal bind:this={modal} title="WebSurge presets" class="wide" onclose={closed}>
  <div class="theme-toolbar" aria-label="Preset search">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input aria-label="Find preset" placeholder="Find preset" spellcheck="false" bind:value={query} onkeydown={keydown} /></label>
    <span class="bar-label joined-control count" role="status">{catalog ? `${flat.length} of ${catalog.presets.length}` : ""}</span>
  </div>
  {#if problem}
    <p class="problem" role="alert">{problem}</p>
  {:else if !catalog}
    <p class="hint" role="status">Loading the preset list</p>
  {:else}
    <div class="panes">
      <div class="banks" role="listbox" aria-label="Banks">
        {#each bankItems as item (item.name)}
          <button class="bank" class:selected={bank === item.name} type="button" role="option" aria-selected={bank === item.name} onclick={() => { bank = item.name; }}>
            <span class="label">{item.label}</span><span class="detail">{item.count}</span>
          </button>
        {/each}
      </div>
      <div class="list" role="listbox" aria-label="Presets" bind:this={list}>
        {#each shown as group (group.heading)}
          <div class="theme-toolbar section"><span class="bar-label">{group.heading}</span></div>
          {#each group.presets as preset (preset.id)}
            <button class="row" class:selected={selected === preset.id} type="button" role="option" aria-selected={selected === preset.id} onclick={() => choose(preset)} ondblclick={use}>
              <span class="label">{preset.name}</span>
              {#if query.trim()}<span class="detail">{preset.bank} / {preset.category}</span>{/if}
            </button>
          {/each}
        {:else}
          <p class="hint" class:problem={syntaxError}>{syntaxError || "No preset matches."}</p>
        {/each}
      </div>
    </div>
  {/if}
  {#snippet actions()}<button class="theme-control primary" type="button" onclick={use}>Use</button>{/snippet}
</Modal>

<style>
  .panes { display: flex; height: calc(14 * var(--toolbar-height)); margin-top: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); border-top: var(--zero); }
  .banks { width: calc(6 * var(--toolbar-step)); flex: none; overflow-y: auto; border-right: var(--line-width) solid var(--line); }
  .list { flex: 1; min-width: var(--zero); overflow-y: auto; }
  .section { position: sticky; top: var(--zero); z-index: var(--sticky-layer); }
  .row, .bank { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--row-height); border: var(--zero); background: none; color: var(--text); cursor: pointer; padding: var(--zero) var(--text-inset); text-align: left; font: inherit; }
  .row { content-visibility: auto; contain-intrinsic-height: var(--row-height); }
  .row:hover, .bank:hover { background: var(--hover); }
  .row.selected, .bank.selected { background: var(--selection); }
  .label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .detail { margin-left: auto; color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .count { color: var(--muted); }
  .hint, .problem { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
  .problem { color: var(--color-error); }
</style>
