<!--
  IconPicker — every bundled icon (the mdi set, thousands), searchable by name. Click one to insert it on the slide as a
  vector shape (it scales and takes any fill). The grid draws matches a page at a time as you scroll, so the dialog
  opens fast; every icon is reachable. Opens while elementDialogs.icons is set.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {elementDialogs, ICON_NAMES, insertIcon} from "./insert.svelte.js";

  let modal = $state();
  let query = $state("");
  let shown = $state(0);
  let sentinel = $state();
  const PAGE = 240;  // icons drawn per scroll step: a few screens' worth, so opening and typing stay instant

  const matches = $derived.by(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? ICON_NAMES.filter(name => words.every(word => name.includes(word))) : ICON_NAMES;
  });

  $effect(() => { if (elementDialogs.icons) { query = ""; shown = PAGE; tick().then(() => modal.open()); } });
  $effect(() => { query; shown = PAGE; });  // a new search starts from its first page

  $effect(() => {  // draw the next page when the end of the grid scrolls into view
    if (!sentinel) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) shown += PAGE; });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  /** Command. Insert an icon and close. @param {string} name */
  function pick(name) {
    insertIcon(name);
    modal.close();
  }

  /** Command. Enter inserts the first match. @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === "Enter" && matches.length) { e.preventDefault(); pick(matches[0]); }
  }
</script>

<Modal bind:this={modal} title="Insert icon" class="wide" onclose={() => elementDialogs.icons = false}>
  <div class="picker">
    <label class="search">
      <iconify-icon icon="mdi:magnify"></iconify-icon>
      <input type="text" placeholder="Search {ICON_NAMES.length.toLocaleString()} icons: rocket, chart, heart…" aria-label="Search icons" bind:value={query} onkeydown={keydown} />
      <span class="count">{matches.length.toLocaleString()}</span>
    </label>
    <div class="grid">
      {#each matches.slice(0, shown) as name (name)}
        <button type="button" class="tile" title={name.replaceAll("-", " ")} aria-label={name.replaceAll("-", " ")} onclick={() => pick(name)}><iconify-icon icon="mdi:{name}"></iconify-icon></button>
      {/each}
      {#if shown < matches.length}<div class="sentinel" bind:this={sentinel}></div>{/if}
      {#if !matches.length}<p class="empty">No icon matches “{query}”</p>{/if}
    </div>
  </div>
</Modal>

<style>
  .picker { display: flex; flex-direction: column; height: var(--dialog-tall); border: var(--line-width) solid var(--line); }
  .search { display: flex; align-items: center; gap: var(--space-small); height: var(--toolbar-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); color: var(--muted); flex: none; }
  .search input { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; color: var(--text); font: inherit; }
  .count { font-family: var(--font-code); font-size: var(--font-size-small); }
  .grid { flex: 1; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--icon-tile), 1fr)); align-content: start; }
  .tile { aspect-ratio: 1; display: grid; place-items: center; padding: var(--zero); border: var(--zero); border-right: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); background: var(--raised); color: var(--text); cursor: pointer; }  /* (agent-audit) no min-height: 0 here: it lets the scrolling grid squeeze the square rows to a third, so icons overlap */
  .tile:hover { background: var(--hover); color: var(--accent); }
  .tile iconify-icon { width: var(--icon-glyph); height: var(--icon-glyph); font-size: var(--icon-glyph); }
  .sentinel { grid-column: 1 / -1; height: var(--line-width); }
  .empty { grid-column: 1 / -1; color: var(--muted); padding: var(--space-medium); margin: var(--zero); }
</style>
