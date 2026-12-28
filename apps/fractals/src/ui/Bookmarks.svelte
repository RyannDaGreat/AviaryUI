<!--
  Bookmarks: saved views with a thumbnail. Click the picture (or Go) to fly there. Names can be edited in place.
  Bookmarks live in this browser and are also written into saved scene files.
-->
<script>
  import {app} from "../store.svelte.js";
  import {FORMULAS} from "../engine/formulas.js";
  import {addBookmark, removeBookmark, renameBookmark, gotoBookmark} from "../actions.svelte.js";
</script>

<div class="theme-toolbar">
  <button class="theme-control bar-fill" type="button" onclick={addBookmark}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon>Save this view</button>
</div>
{#if app.bookmarks.length === 0}
  <div class="theme-toolbar"><span class="bar-text bar-fill">No bookmarks yet. Press B to save the current view.</span></div>
{/if}
{#each app.bookmarks as mark (mark.id)}
  <div class="theme-toolbar bookmark" role="group" aria-label={mark.name}>
    <button class="joined-control thumb sq-5" type="button" aria-label="Go to {mark.name}" onclick={() => gotoBookmark(mark.id)}><img src={mark.thumb} alt="" /></button>
    <div class="bookmark-column">
      <div class="theme-toolbar"><label class="joined-control bar-input bar-fill name"><input value={mark.name} aria-label="Bookmark name" onchange={event => renameBookmark(mark.id, event.target.value)} onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.target.blur(); }} /></label></div>
      <div class="theme-toolbar"><span class="bar-text bar-fill">{FORMULAS[mark.scene.a].name}</span></div>
      <div class="theme-toolbar">
        <button class="theme-control bar-fill" type="button" onclick={() => gotoBookmark(mark.id)}>Go</button>
        <button class="icon-button theme-control" type="button" aria-label="Delete {mark.name}" onclick={() => removeBookmark(mark.id)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
      </div>
    </div>
  </div>
{/each}
