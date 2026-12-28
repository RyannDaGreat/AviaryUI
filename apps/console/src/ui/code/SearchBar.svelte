<!--
  SearchBar: the code editor's find (and replace) bar, an Aviary toolbar mounted as CodeMirror's top search panel
  (editor.js searchPanel), so CodeMirror keeps its match highlighting, F3 / Ctrl+G and Escape.
-->
<script>
  import {SearchQuery, setSearchQuery, findNext, findPrevious, replaceNext, replaceAll, closeSearchPanel} from "@codemirror/search";

  let {view, panel} = $props();  // panel: {query, count, current} ($state, refreshed by editor.js on every editor update)
  let replacing = $state(false);  // the replace row

  /** Command. Sets the search query from a change to one of its fields. */
  function set(change) {
    view.dispatch({effects: setSearchQuery.of(new SearchQuery({...panel.query, ...change}))});
  }

  /** Command. Find field keys: Enter next match, Shift+Enter previous. */
  function findKeys(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    (event.shiftKey ? findPrevious : findNext)(view);
  }

  /** Command. Replace field keys: Enter replaces the current match, Ctrl+Enter replaces all. */
  function replaceKeys(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    (event.ctrlKey || event.metaKey ? replaceAll : replaceNext)(view);
  }

  const toggles = [
    {key: "caseSensitive", icon: "mdi:format-letter-case", label: "Match case"},
    {key: "wholeWord", icon: "mdi:format-letter-matches", label: "Whole word"},
    {key: "regexp", icon: "mdi:regex", label: "Regular expression"},
  ];
</script>

<div class="theme-toolbar" aria-label="Find bar">
  <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input main-field="true" placeholder="Find" aria-label="Find" value={panel.query.search}
    oninput={event => set({search: event.currentTarget.value})} onkeydown={findKeys} /></label>
  <span class={["joined-control bar-readout sq-3", {none: panel.query.search && !panel.count}]} role="status">{panel.query.search ? `${panel.current || "–"} / ${panel.count}` : ""}</span>
  {#each toggles as toggle}
    <button class={["icon-button theme-control", {on: panel.query[toggle.key]}]} type="button" aria-label={toggle.label} aria-pressed={panel.query[toggle.key]}
      onclick={() => set({[toggle.key]: !panel.query[toggle.key]})}><iconify-icon icon={toggle.icon}></iconify-icon></button>
  {/each}
  <button class="icon-button theme-control" type="button" aria-label="Previous match (Shift+Enter)" onclick={() => findPrevious(view)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Next match (Enter)" onclick={() => findNext(view)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
  <button class={["icon-button theme-control", {on: replacing}]} type="button" aria-label="Replace" aria-pressed={replacing} onclick={() => { replacing = !replacing; }}><iconify-icon icon="mdi:find-replace"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Close (Esc)" onclick={() => closeSearchPanel(view)}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
{#if replacing}
  <div class="theme-toolbar" aria-label="Replace bar">
    <label class="bar-field"><iconify-icon icon="mdi:swap-horizontal"></iconify-icon><input placeholder="Replace with" aria-label="Replace with" value={panel.query.replace}
      oninput={event => set({replace: event.currentTarget.value})} onkeydown={replaceKeys} /></label>
    <button class="theme-control sq-3" type="button" title="Enter" disabled={!panel.count} onclick={() => replaceNext(view)}>Replace</button>
    <button class="theme-control sq-2" type="button" title="Replace all (Ctrl+Enter)" disabled={!panel.count} onclick={() => replaceAll(view)}>All</button>
  </div>
{/if}

<style>
  .bar-field iconify-icon { margin-left: var(--text-inset); color: var(--muted); }
  .bar-field input { font-family: var(--font-code); letter-spacing: normal; }
  .none { color: var(--color-error); }
  .on { color: var(--accent); }
</style>
