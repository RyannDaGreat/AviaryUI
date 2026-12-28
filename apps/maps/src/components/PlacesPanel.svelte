<!--
  PlacesPanel: bookmarks. A bookmark is a saved view of the map (centre, zoom, turn, tilt) with a name and a note.
-->
<script>
  import {tick} from "svelte";
  import {app, endCoalesce} from "../lib/state.svelte.js";
  import {addBookmark, select, updateBookmark, deleteSelection} from "../lib/actions.js";
  import {goToView, currentView} from "../lib/map-api.js";
  import {squares} from "../aviary/bar/squares.js";

  const bookmarks = $derived(app.project.bookmarks);
  const bookmark = $derived(app.selection?.kind === "bookmark" ? bookmarks.find(({id}) => id === app.selection.id) ?? null : null);

  let nameInput = $state();
  let seenFocusRequest = app.focusName;
  $effect(() => {
    const request = app.focusName;
    if (request === seenFocusRequest) return;
    seenFocusRequest = request;
    tick().then(() => { nameInput?.focus(); nameInput?.select(); });
  });

  /** Command. Selects a bookmark and moves the map to its view. */
  function open(item) {
    select("bookmark", item.id);
    goToView(item.view);
  }
</script>

<section class="panel" aria-label="Bookmarks">
  <div class="theme-toolbar" aria-label="Bookmark bar">
    <button class="theme-control bar-primary" type="button" use:squares={{min: 5}} onclick={() => addBookmark(currentView())}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon>Bookmark this view</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Delete bookmark" disabled={!bookmark} onclick={deleteSelection}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
  </div>
  <div class="panel-scroll">
    {#if bookmarks.length}
      <ul class="list">
        {#each bookmarks as item (item.id)}
          <li><button class="list-row" class:active={bookmark?.id === item.id} type="button" onclick={() => open(item)}>
            <iconify-icon icon="mdi:bookmark-outline"></iconify-icon><span class="name">{item.name}</span><span class="meta">zoom {item.view.zoom.toFixed(1)}</span>
          </button></li>
        {/each}
      </ul>
    {:else}
      <p class="empty-hint">Bookmarks save a place and how the map looks there. Move the map where you want it, then press Bookmark this view.</p>
    {/if}
    {#if bookmark}
      <div class="theme-toolbar" aria-label="Name bar">
        <span class="bar-label joined-control sq-2">Name</span>
        <label class="bar-field"><input bind:this={nameInput} value={bookmark.name} aria-label="Bookmark name" oninput={event => updateBookmark(bookmark.id, {name: event.target.value}, `bookmark-name-${bookmark.id}`)} onblur={endCoalesce} autocomplete="off" /></label>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => updateBookmark(bookmark.id, {view: currentView()})}>Use view</button>
      </div>
      <textarea class="text-area" rows="4" aria-label="Bookmark note" placeholder="Write a note" value={bookmark.note} oninput={event => updateBookmark(bookmark.id, {note: event.target.value}, `bookmark-note-${bookmark.id}`)} onblur={endCoalesce}></textarea>
    {/if}
  </div>
</section>

<style>
</style>
