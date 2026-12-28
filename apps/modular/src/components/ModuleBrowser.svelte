<!--
  Module browser: every module type by category, with search. Click (or Enter) adds the module in view; drag it onto the
  rack to place it.
-->
<script>
  import {MODULE_LIST, CATEGORIES} from "../engine/registry.js";
  import {searchItems, searchSyntaxError} from "../aviary/javascript/fuzzy-search.js";

  let {onadd, mime, searchEl = $bindable()} = $props();
  let query = $state("");

  const SEARCH_ITEMS = MODULE_LIST.map(def => ({label: `${def.title} · ${def.name} · ${def.category}`, value: def.type}));
  const syntaxError = $derived(searchSyntaxError(query));
  const matches = $derived.by(() => {
    if (!query.trim()) return null;
    if (syntaxError) return new Set();
    const types = new Set(searchItems(SEARCH_ITEMS, query).map(item => item.value));
    return new Set(MODULE_LIST.filter(def => types.has(def.type)));
  });
  const groups = $derived(CATEGORIES.map(category => ({category, items: MODULE_LIST.filter(def => def.category === category && (!matches || matches.has(def)))})).filter(g => g.items.length));

  /** Command. Enter in the search adds the first match. */
  function searchKey(event) {
    if (event.key === "Enter" && groups.length) { onadd(groups[0].items[0].type); query = ""; }
    if (event.key === "Escape") { query = ""; event.currentTarget.blur(); }
  }
</script>

<section class="browser" aria-label="Module browser">
  <div class="theme-toolbar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={searchEl} bind:value={query} placeholder="Find module" aria-label="Find module" onkeydown={searchKey} /></label>
  </div>
  <div class="list">
    {#each groups as g (g.category)}
      <div class="category" role="presentation">{g.category}</div>
      {#each g.items as def (def.type)}
        <button class="item" type="button" draggable="true" onclick={() => onadd(def.type)}
          ondragstart={event => { event.dataTransfer.setData(mime, def.type); event.dataTransfer.effectAllowed = "copy"; }}>
          <span class="title">{def.title}</span><span class="width">{def.w}</span>
          <span class="info">{def.info}</span>
        </button>
      {/each}
    {:else}
      <div class="none" role="status">{syntaxError || `No module matches “${query}”.`}</div>
    {/each}
  </div>
</section>

<style>
  .browser { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); overflow: hidden; }
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; margin-top: calc(-1 * var(--line-width)); }
  .category { height: var(--row-height); display: flex; align-items: flex-end; padding: var(--zero) var(--text-inset) var(--space-small); color: var(--muted); font-family: var(--font-label);
    font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .item { display: grid; grid-template-columns: 1fr auto; width: var(--full); padding: var(--space-small) var(--text-inset); border: var(--zero); background: transparent; text-align: left; cursor: pointer; color: var(--text); row-gap: var(--browser-row-gap); }
  .item:hover, .item:focus { background: var(--hover); outline: none; }
  .title { font-size: var(--font-size-normal); }
  .width { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .info { grid-column: 1 / -1; font-size: var(--font-size-small); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .none { padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
