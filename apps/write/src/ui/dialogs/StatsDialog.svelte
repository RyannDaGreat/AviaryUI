<!-- StatsDialog — word, character, paragraph and page counts for the document and, when there is one, the selection. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {layout, getEditor} from "../../lib/state.svelte.js";
  import {documentStats} from "../../lib/editor/query.js";
  import {closeDialog} from "./dialog.js";

  let modal;
  const editor = getEditor();
  const all = documentStats(editor);
  const selected = editor.state.selection.empty ? null : documentStats(editor, true);
  const ROWS = [["Words", "words"], ["Characters", "characters"], ["Characters without spaces", "charactersNoSpaces"], ["Paragraphs", "paragraphs"], ["Reading time (minutes)", "minutes"]];

  onMount(() => modal.open());
</script>

<Modal bind:this={modal} title="Word count" class="fit" onclose={closeDialog}>
  <table>
    <thead><tr><th></th><th>Document</th>{#if selected}<th>Selection</th>{/if}</tr></thead>
    <tbody>
      {#each ROWS as [label, key]}
        <tr><td>{label}</td><td>{all[key].toLocaleString()}</td>{#if selected}<td>{selected[key] == null ? "" : selected[key].toLocaleString()}</td>{/if}</tr>
      {/each}
      <tr><td>Pages</td><td>{layout.current.pages.length}</td>{#if selected}<td></td>{/if}</tr>
    </tbody>
  </table>
</Modal>

<style>
  table { border-collapse: collapse; }
  th, td { height: var(--row-height); padding: var(--zero) var(--space-large) var(--zero) var(--zero); text-align: left; border-bottom: var(--line-width) solid var(--line); }
  th { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-weight: normal; }
  td:not(:first-child), th:not(:first-child) { text-align: right; font-family: var(--font-code); }
</style>
