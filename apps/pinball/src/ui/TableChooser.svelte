<!--
  TableChooser: a dialog with one tile per built-in table (a picture of the playfield, its name, its line and the best score).
  Props: tables (raw tables), current (id), onpick(id), onopen(), onnew(). Method: open().
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {thumbnail} from "../game/thumbnail.js";
  import {loadScores} from "../game/storage.js";
  import {formatScore} from "../game/dmd.js";

  let {tables, current, onpick, onopen, onnew} = $props();
  let modal;
  let pictures = $state({});
  let shown = $state(false);

  /** Command. Opens the dialog and paints the pictures on first use. */
  export function open() {
    shown = true;
    modal.open();
    for (const table of tables) if (!pictures[table.id]) pictures[table.id] = thumbnail(table);
  }

  /** Command. Picks a table and closes. */
  function pick(id) {
    modal.close();
    onpick(id);
  }
</script>

<Modal bind:this={modal} title="Tables" class="wide" cancel="Close">
  <div class="grid" role="group" aria-label="Tables">
    {#each tables as table (table.id)}
      {@const best = shown ? loadScores(table.id)[0] : null}
      <button class="tile" class:current={table.id === current} type="button" aria-label={table.name} onclick={() => pick(table.id)}>
        <span class="picture">{#if pictures[table.id]}<img src={pictures[table.id]} alt="" />{/if}</span>
        <span class="text">
          <span class="name">{table.name}</span>
          <span class="line">{table.tagline}</span>
          <span class="best">{best ? `Best ${formatScore(best.score)}` : "No score yet"}</span>
        </span>
      </button>
    {/each}
  </div>
  {#snippet actions()}
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { modal.close(); onopen(); }}>Open file</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { modal.close(); onnew(); }}>New table</button>
  {/snippet}
</Modal>

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(12 * var(--toolbar-step) + var(--line-width)), 1fr)); border-left: var(--line-width) solid var(--line); border-top: var(--line-width) solid var(--line); }
  .tile { position: relative; display: flex; height: calc(6 * var(--toolbar-step) + var(--line-width)); padding: var(--zero); border: var(--zero); border-right: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); text-align: left; cursor: pointer; font: inherit; }
  .tile:hover { background: var(--hover); outline: var(--line-width) solid var(--strong-line); outline-offset: calc(-1 * var(--line-width)); z-index: var(--sticky-layer); }
  .tile.current { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .picture { flex: none; width: calc(3 * var(--toolbar-step)); height: var(--full); background: var(--canvas); border-right: var(--line-width) solid var(--line); display: block; }
  .picture img { width: var(--full); height: var(--full); object-fit: cover; display: block; }
  .text { flex: 1; min-width: var(--zero); display: flex; flex-direction: column; padding: var(--space-medium); gap: var(--space-small); }
  .name { font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-normal); letter-spacing: var(--letter-spacing); }
  .line { color: var(--muted); font-size: var(--font-size-small); line-height: 1.45; }
  .best { margin-top: auto; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); }
</style>
