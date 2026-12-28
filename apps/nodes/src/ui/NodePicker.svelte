<!--
  NodePicker: search every node type and add one. It opens from Shift+A, the Add button, a double-click or right-click on
  the canvas, or a cable dropped on empty canvas (then only nodes that can take that cable are listed, and the new node is
  connected). Same floating shell as the command palette: one search row, then half-square rows.
-->
<script>
  import {REGISTRY} from "../engine/registry.js";
  import {searchItems, searchSyntaxError} from "../aviary/javascript/fuzzy-search.js";
  import MatchedText from "../aviary/svelte/MatchedText.svelte";
  import {overlays} from "../state.svelte.js";
  import {addNodeAt} from "../graph/edit.svelte.js";

  let {origin} = $props();  // () => world position to use when none was given
  const uid = $props.id();
  let dialog, input, list;
  let previous = null;
  let query = $state("");
  let cursor = $state(0);

  const link = $derived(overlays.pickerLink);
  const entries = $derived([...REGISTRY.values()]
    .filter(def => !link || (link.side === "out" ? def.inputs.length > 0 : def.outputs.some(port => !port.hidden)))
    .map(def => ({value: def.type, label: def.name, category: def.category, icon: def.icon, keywords: `${def.keywords ?? ""} ${def.category}`}))
    .sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label)));
  const error = $derived(searchSyntaxError(query));
  /** Name matches first (with their letters marked); then nodes that match only a keyword, such as "bump" for Normal Map. */
  const rows = $derived.by(() => {
    if (error) return [];
    const byName = searchItems(entries, query);
    if (!query.trim()) return byName;
    const named = new Set(byName.map(row => row.value));
    const byKeyword = searchItems(entries.map(entry => ({...entry, name: entry.label, label: entry.keywords})), query).filter(row => !named.has(row.value)).map(row => ({...row, label: row.name, _searchRuns: [{text: row.name, matched: false}]}));
    return [...byName, ...byKeyword];
  });

  $effect(() => { if (overlays.picker && !dialog.open) show(); else if (!overlays.picker && dialog.open) dialog.close(); });
  $effect(() => { rows; cursor = 0; });
  $effect(() => { list.children[cursor]?.scrollIntoView({block: "nearest"}); });

  /** Command. Shows the dialog with an empty search, remembering the focus. */
  function show() {
    previous = document.activeElement;
    query = "";
    cursor = 0;
    dialog.showModal();
    input.focus();
  }

  /** Command. Closes and gives the focus back. */
  function close() {
    if (dialog.open) dialog.close();
    overlays.picker = false;
    if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll: true});
    previous = null;
  }

  /** Command. Adds the chosen node at the picker's position and closes. */
  function choose(index) {
    const row = rows[index];
    if (!row) return;
    const at = overlays.pickerAt ?? origin(), pending = overlays.pickerLink;
    close();
    addNodeAt(row.value, at.x, at.y, pending);
  }

  function keydown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      cursor = (cursor + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % Math.max(rows.length, 1);
    } else if (event.key === "Enter") { event.preventDefault(); choose(cursor); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
  }

  function outside(event) {
    const box = dialog.getBoundingClientRect();
    if (event.detail && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) close();
  }
</script>

<dialog class="node-picker theme-dialog" bind:this={dialog} aria-label="Add a node" onclick={outside} oncancel={event => { event.preventDefault(); close(); }} onclose={() => overlays.picker && close()}>
  <div class="picker-search">
    <span class="picker-icon"><iconify-icon icon="mdi:plus-box-outline"></iconify-icon></span>
    <input bind:this={input} bind:value={query} onkeydown={keydown} placeholder={link ? "Nodes that fit this cable…" : "Add a node…"} aria-label="Search nodes" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="true" aria-controls="{uid}-list" aria-activedescendant={rows[cursor] ? `${uid}-${rows[cursor].value}` : undefined} />
    <button class="picker-close" type="button" aria-label="Close" data-tooltip-none onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="picker-list" id="{uid}-list" role="listbox" aria-label="Nodes" bind:this={list}>
    {#each rows as row, i (row.value)}
      <!-- svelte-ignore a11y_click_events_have_key_events (The keys are the search field's: arrows and Enter.) -->
      <div id="{uid}-{row.value}" class="picker-row" role="option" tabindex="-1" aria-selected={i === cursor}
        onpointerdown={event => event.preventDefault()} onclick={() => choose(i)} onpointermove={() => { cursor = i; }}>
        <span class="picker-icon"><iconify-icon icon={row.icon}></iconify-icon></span>
        <span class="picker-label"><MatchedText runs={row._searchRuns} /></span>
        <span class="picker-category">{row.category}</span>
      </div>
    {/each}
    {#if !rows.length}<p class="picker-empty" role={error ? "alert" : undefined}>{error || "No matching nodes"}</p>{/if}
  </div>
</dialog>

<style>
  .node-picker {
    --picker-row: calc(var(--toolbar-height) / 2);
    width: var(--palette-width); max-width: calc(var(--full) - 2 * var(--space-large)); max-height: none; padding: var(--zero);
    margin: var(--palette-top) auto auto max(var(--space-large), round(down, calc((var(--full) - var(--palette-width)) / 2), var(--line-width)));
    border: var(--line-width) solid var(--strong-line); border-radius: var(--palette-radius); background: var(--panel); color: var(--text); overflow: hidden;
  }
  .picker-icon { flex: none; width: var(--toolbar-height); height: var(--full); display: grid; place-items: center; color: var(--muted); }
  .picker-search { display: flex; align-items: center; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .picker-search iconify-icon { transform: scale(var(--button-icon-scale)); }
  .picker-search input { flex: 1; min-width: var(--zero); height: var(--full); padding: var(--zero); border: var(--zero); outline: none; box-shadow: none; background: transparent; color: var(--text); font-size: var(--font-size-normal); }
  .picker-close { flex: none; width: var(--toolbar-height); height: var(--full); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: transparent; color: var(--muted); cursor: pointer; }
  .picker-close:hover { background: var(--hover); color: var(--text); }
  .picker-list { max-height: min(calc(var(--palette-rows) * var(--picker-row)), round(down, calc(100dvh - 2 * var(--palette-top) - var(--toolbar-height)), var(--picker-row))); overflow-y: auto; }
  .picker-row { display: flex; align-items: center; height: var(--picker-row); padding-right: var(--text-inset); cursor: pointer; white-space: nowrap; }
  .picker-row[aria-selected='true'] { background: var(--hover); color: var(--accent); }
  .picker-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .picker-category { flex: none; color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .picker-empty { display: flex; align-items: center; height: var(--picker-row); margin: var(--zero); padding-left: var(--toolbar-height); color: var(--muted); }
</style>
