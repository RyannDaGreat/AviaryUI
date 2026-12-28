<!--
  Function dialog: search the spreadsheet functions by name, filter by category, read the signature and what it does, and put
  "=NAME(" into the cell being edited (or start editing the active cell with it).
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {suggestFunctions, FUNCTION_CATEGORIES} from "../lib/function-docs.js";

  const ALL = "all";
  const LIST_ROWS = 10;  // rows of functions in view
  const CATEGORIES = [{value: ALL, label: "All categories"}, ...FUNCTION_CATEGORIES.map(name => ({value: name, label: name}))];

  let {app} = $props();
  let modal, searchInput;
  let query = $state(""), category = $state(ALL), chosen = $state(null);

  /** The engine's own internal names (HF.ADD and so on) are not functions a person types. */
  const typed = record => !record.name.startsWith("HF.");
  const found = $derived(suggestFunctions(query.trim()).filter(record => typed(record) && (category === ALL || record.category === category)));
  const current = $derived(found.find(record => record.name === chosen) ?? found[0] ?? null);

  /** Command. Open with an empty search. */
  export function open() {
    query = "";
    category = ALL;
    chosen = null;
    modal.open();
    tick().then(() => searchInput?.focus());
  }

  /** Command. Put the function's name and an opening bracket into the cell being edited, at the caret; or start editing the active cell. */
  function insert() {
    if (!current) return;
    const text = `${current.name}(`;
    if (app.edit) {
      const {text: before, caret} = app.edit;
      const lead = before.startsWith("=") ? "" : "=";
      app.setEditText(before.slice(0, caret) + lead + text + before.slice(caret), caret + lead.length + text.length);
      app.edit.caretNonce++;
    } else app.startEdit("edit", `=${text}`);
    modal.close();
    app.grid?.focus();
  }
</script>

<Modal bind:this={modal} title="Insert function" class="fit">
  <div class="function-dialog">
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-3">Search</span>
      <label class="joined-control bar-input bar-fill text-input"><input aria-label="Search functions" bind:this={searchInput} bind:value={query} spellcheck="false" autocomplete="off"
        onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); insert(); } }} /></label>
      <div class="bar-slot sq-5"><Dropdown items={CATEGORIES} value={category} ariaLabel="Category" onchange={value => category = value} /></div>
    </div>
    <ul class="functions" role="listbox" aria-label="Functions" style:--rows={LIST_ROWS}>
      {#each found as record (record.name)}
        <li role="option" aria-selected={record.name === current?.name}>
          <button type="button" class={["function", {selected: record.name === current?.name}]} onclick={() => chosen = record.name} ondblclick={insert}><span class="name">{record.name}</span><span class="category">{record.category}</span></button>
        </li>
      {:else}
        <li class="none">No function matches</li>
      {/each}
    </ul>
    <div class="detail" aria-live="polite">
      {#if current}<code class="sig">{current.sig}</code><p class="desc">{current.desc}</p>{/if}
    </div>
  </div>
  {#snippet actions()}
    <button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} disabled={!current} onclick={insert}>Insert</button>
  {/snippet}
</Modal>

<style>
  .function-dialog { display: flex; flex-direction: column; width: calc(14 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }
  .text-input input { text-align: left; font-family: var(--font-interface); }
  .functions { list-style: none; margin: calc(-1 * var(--line-width)) var(--zero) var(--zero); padding: var(--zero); height: calc(var(--rows) * var(--toolbar-height) / 2 + var(--line-width)); overflow-y: auto; border: var(--line-width) solid var(--line); background: var(--raised); }
  .function { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: calc(var(--toolbar-height) / 2); padding: var(--zero) var(--text-inset); border: var(--zero); background: transparent; color: inherit; cursor: pointer; text-align: left; }
  .function:hover { background: var(--hover); }
  .function.selected { background: var(--accent); color: var(--accent-contrast); }
  .name { flex: 1; font-family: var(--font-code); font-size: var(--font-size-small); }
  .category { color: var(--muted); font-size: var(--font-size-small); }
  .function.selected .category { color: inherit; opacity: 0.8; }
  .none { padding: var(--space-small) var(--text-inset); color: var(--muted); }
  .detail { height: calc(2 * var(--toolbar-height)); padding: var(--space-small) var(--zero) var(--zero); overflow-y: auto; }  /* room for a long signature and its sentence, so the dialog never jumps */
  .sig { display: block; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); overflow-wrap: anywhere; }
  .desc { margin: var(--space-small) var(--zero) var(--zero); }
</style>
