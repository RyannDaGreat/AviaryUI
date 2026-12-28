<!--
  PlaceSearch: the bar's city search. A bordered bar field (it fills the free space of its bar) with an anchored menu:
  with fewer than two letters it offers "Use my location" and the saved places; past that, Open-Meteo geocoding
  results as the user types. Arrow keys move, Enter opens, Escape closes. Uses the kit's .dd / .dd-trigger / .dd-menu
  hooks, so the bar and menu rules (and the alignment check) treat it like every other dropdown.
-->
<script>
  import {searchPlaces} from "../lib/api.js";
  import {placeLabel} from "../lib/forecast.js";

  let {places = [], onpick, onlocate, inputElement = $bindable()} = $props();

  const DEBOUNCE_MS = 250;  // waits for a pause in typing, so each keystroke does not cost a request
  const MIN_LETTERS = 2;  // the geocoder returns nothing for one letter

  let query = $state("");
  let open = $state(false);
  let results = $state([]);
  let searching = $state(false);
  let error = $state("");
  let active = $state(0);
  let root;
  let timer, controller;

  const searchMode = $derived(query.trim().length >= MIN_LETTERS);
  /** The menu's rows: {type: "locate" | "place", place?} */
  const rows = $derived(searchMode ? results.map(place => ({type: "place", place})) : [{type: "locate"}, ...places.map(place => ({type: "place", place, saved: true}))]);

  $effect(() => {  // search as the user types
    const text = query.trim();
    clearTimeout(timer);
    controller?.abort();
    if (text.length < MIN_LETTERS) { results = []; searching = false; error = ""; return; }
    searching = true;
    timer = setTimeout(async () => {
      controller = new AbortController();
      try {
        results = await searchPlaces(text, controller.signal);
        error = "";
      } catch (caught) {
        if (caught.name === "AbortError") return;  // the user typed on; a newer search replaces this one
        results = []; error = caught.message;
      }
      searching = false;
      active = 0;
    }, DEBOUNCE_MS);
  });

  $effect(() => {  // a press outside closes the menu
    if (!open) return;
    const outside = event => { if (!root.contains(event.target)) open = false; };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });

  /** Command. Runs a row's action and closes the menu. */
  function choose(row) {
    open = false;
    query = "";
    inputElement.blur();
    if (row.type === "locate") onlocate();
    else onpick(row.place);
  }

  /** Command. Menu keys on the field. */
  function keydown(event) {
    if (event.key === "Escape") { if (open) { event.stopPropagation(); open = false; } else inputElement.blur(); return; }
    if (event.key === "Tab") { open = false; return; }
    if (!open && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) { open = true; active = 0; event.preventDefault(); return; }
    if (!rows.length) return;
    if (event.key === "ArrowDown") { active = (active + 1) % rows.length; event.preventDefault(); }
    if (event.key === "ArrowUp") { active = (active - 1 + rows.length) % rows.length; event.preventDefault(); }
    if (event.key === "Enter") { choose(rows[active]); event.preventDefault(); }
  }
</script>

<div class="dd place-search" bind:this={root}>
  <input class="theme-control dd-trigger" class:dd-open={open} bind:this={inputElement} bind:value={query} placeholder="Search a city" aria-label="Search a city"
    role="combobox" aria-expanded={open} aria-controls="place-results" aria-autocomplete="list" autocomplete="off" spellcheck="false"
    onfocus={() => { open = true; active = 0; }} onclick={() => open = true} oninput={() => { open = true; active = 0; }} onkeydown={keydown} />
  {#if open}
    <div class="dd-menu theme-dialog theme-menu">
      <ul class="list" role="listbox" id="place-results" aria-label="Places">
        {#each rows as row, index}
          <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled on the search field) -->
          <li class="row" class:active={index === active} role="option" aria-selected={index === active} tabindex="-1"
            onpointerenter={() => active = index} onpointerdown={event => event.preventDefault()} onclick={() => choose(row)}>
            {#if row.type === "locate"}
              <iconify-icon icon="mdi:crosshairs-gps"></iconify-icon><span class="name">Use my location</span>
            {:else}
              <iconify-icon icon={row.saved ? "mdi:star" : "mdi:map-marker-outline"}></iconify-icon>
              <span class="name">{row.place.name}</span><span class="where">{placeLabel({...row.place, name: ""})}</span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if searchMode && (searching || error || !results.length)}
        <p class="note" role={error ? "alert" : "status"}>{searching ? "Searching…" : error || "No places found"}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .place-search { position: relative; flex: 1; min-width: calc(4 * var(--toolbar-step)); height: var(--full); }
  .place-search input { width: var(--full); height: var(--full); padding: var(--zero) var(--text-inset); background: var(--panel); color: var(--text); font-family: var(--font-interface); }
  .place-search input::placeholder { color: var(--muted); opacity: 1; }
  .place-search input:focus { border-color: var(--strong-line); }
  .dd-menu { position: absolute; top: calc(var(--full) - var(--line-width)); left: var(--zero); right: var(--zero); z-index: var(--overlay-z-index);
    background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); }
  .list { list-style: none; margin: var(--zero); padding: var(--zero); max-height: calc(16 * var(--row)); overflow-y: auto; --row: calc(var(--toolbar-height) / 2); }  /* sixteen rows, then it scrolls: a long list stays on screen */
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--row); padding: var(--zero) var(--text-inset); cursor: pointer; white-space: nowrap; overflow: hidden; }
  .row.active { background: var(--hover); }
  .row iconify-icon { flex: none; color: var(--muted); }
  .name { flex: none; }
  .where { color: var(--muted); overflow: hidden; text-overflow: ellipsis; font-size: var(--font-size-small); }
  .note { margin: var(--zero); height: calc(var(--toolbar-height) / 2); display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
