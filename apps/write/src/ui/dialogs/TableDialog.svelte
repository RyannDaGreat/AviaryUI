<!-- TableDialog — rows, columns, header row and look of a new table. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {getEditor} from "../../lib/state.svelte.js";
  import {closeDialog} from "./dialog.js";

  const STYLES = [{value: "grid", label: "Grid"}, {value: "plain", label: "Plain"}, {value: "striped", label: "Striped"}, {value: "accent", label: "Accent header"}];
  const DEFAULT_ROWS = 4, DEFAULT_COLUMNS = 3;
  let modal;
  let rows = $state(DEFAULT_ROWS), columns = $state(DEFAULT_COLUMNS), header = $state(true), style = $state("grid");
  const valid = $derived(Number.isInteger(rows) && rows >= 1 && Number.isInteger(columns) && columns >= 1);

  onMount(() => modal.open());

  /** Command. Inserts the table at the caret and sets its look. */
  function insert() {
    const editor = getEditor();
    editor.chain().focus().insertTable({rows, cols: columns, withHeaderRow: header}).updateAttributes("table", {tstyle: style}).run();
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Table" class="fit" onclose={closeDialog}>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Rows</span>
    <label class="joined-control bar-input sq-3"><input type="number" min="1" aria-label="Rows" bind:value={rows} /></label>
    <span class="bar-label joined-control sq-3">Columns</span>
    <label class="joined-control bar-input sq-3"><input type="number" min="1" aria-label="Columns" bind:value={columns}
      onkeydown={event => { if (event.key === "Enter" && valid) { event.preventDefault(); insert(); } }} /></label>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Style</span>
    <div class="bar-slot sq-5"><Dropdown items={STYLES} bind:value={style} ariaLabel="Table style" /></div>
    <button class="theme-control sq-4" type="button" class:active={header} aria-pressed={header} onclick={() => header = !header}>Header row</button>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!valid} onclick={insert}>Insert</button>{/snippet}
</Modal>
