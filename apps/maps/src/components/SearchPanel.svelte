<!--
  SearchPanel: place and address search (Photon), and the card of a dropped pin or chosen result with what you can do there.
  Typing searches after a short pause; Enter searches at once. One request at a time: a new search cancels the old one.
-->
<script>
  import copy from "copy-to-clipboard";
  import {app} from "../lib/state.svelte.js";
  import {searchPlaces, reverseLookup, placeIcon} from "../lib/search.js";
  import {addFeature, addBookmark, setRouteEnd, say} from "../lib/actions.js";
  import {fitBounds, goToView, currentView} from "../lib/map-api.js";
  import {formatPosition} from "../lib/geo.js";
  import {waypointAt} from "../lib/interaction.js";
  import {squares} from "../aviary/bar/squares.js";

  const TYPING_PAUSE_MS = 450;  // Photon is a shared free service: wait for the typing to pause before asking
  const PLACE_ZOOM = 16;  // zoom for a result that is a single point
  const MIN_PIN_ZOOM = 14;  // a bookmark of a pin is at least this close

  let query = $state("");
  let results = $state([]);
  let status = $state("");   // "", "searching", "none", or an error message
  let lookup = $state("");   // the address lookup of the pin
  let timer, controller, input = $state();

  /** Command. Runs the search now. */
  async function run() {
    clearTimeout(timer);
    controller?.abort();
    const text = query.trim();
    if (!text) { results = []; status = ""; return; }
    controller = new AbortController();
    status = "searching";
    try {
      results = await searchPlaces(text, app.view.center, controller.signal);
      status = results.length ? "" : "none";
    } catch (error) {
      if (error.name === "AbortError") return;
      results = [];
      status = error.message;
      console.warn("Search failed:", error);
    }
  }

  /** Command. Waits for the typing to pause, then searches. */
  function typed() {
    clearTimeout(timer);
    timer = setTimeout(run, TYPING_PAUSE_MS);
  }

  /** Command. Shows a result on the map as the pin. */
  function choose(result) {
    app.pin = {position: result.position, name: result.name, detail: result.detail, bounds: result.bounds};
    lookup = "";
    if (result.bounds) fitBounds(result.bounds); else goToView({center: result.position, zoom: PLACE_ZOOM});
  }

  /** Command. Looks up the address of the pin (one request, on this button only). */
  async function findAddress() {
    const pin = app.pin;
    lookup = "Looking up…";
    try {
      const found = await reverseLookup(pin.position);
      if (app.pin !== pin) return;
      app.pin = {...pin, name: pin.name || found.name, detail: found.address};
      lookup = "";
    } catch (error) {
      lookup = error.message;
      console.warn("Address lookup failed:", error);
    }
  }

  /** Command. Turns the pin into a place on the map. */
  function savePlace() {
    const pin = app.pin;
    addFeature("point", [pin.position], {...(pin.name ? {name: pin.name} : {}), note: pin.detail ?? ""});
    app.pin = null;
  }

  /** Command. Bookmarks the view of the pin. */
  function bookmarkPin() {
    const pin = app.pin;
    addBookmark({center: pin.position, zoom: Math.max(app.view.zoom, MIN_PIN_ZOOM), bearing: 0, pitch: 0}, pin.name ?? "");
  }

  /** Command. Copies the pin's coordinates. */
  function copyPosition() {
    say(copy(formatPosition(app.pin.position)) ? "Coordinates copied." : "The browser blocked copying.");
  }

  const pin = $derived(app.pin);
  export function focusInput() { input?.focus(); input?.select(); }
</script>

<section class="panel" aria-label="Search">
  <div class="theme-toolbar" aria-label="Search bar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={input} bind:value={query} oninput={typed} onkeydown={event => event.key === "Enter" && run()} placeholder="Search places and addresses" aria-label="Search places and addresses" autocomplete="off" spellcheck="false" /></label>
    <button class="icon-button theme-control" type="button" aria-label="Clear search" disabled={!query} onclick={() => { query = ""; results = []; status = ""; input.focus(); }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    <button class="theme-control bar-primary" type="button" use:squares={{min: 2}} onclick={run}>Search</button>
  </div>

  <div class="panel-scroll">
    {#if pin}
      <div class="theme-toolbar" aria-label="Place"><span class="bar-label">Place</span><span class="bar-text">{pin.name ?? "Dropped pin"}</span></div>
      <div class="card">
        {#if pin.name}<div class="card-title">{pin.name}</div>{/if}
        {#if pin.detail}<div class="card-line">{pin.detail}</div>{/if}
        <div class="card-line mono">{formatPosition(pin.position)}</div>
        {#if lookup}<div class="card-line" class:error-text={lookup !== "Looking up…"}>{lookup}</div>{/if}
      </div>
      <div class="theme-toolbar" aria-label="Place actions">
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={findAddress}><iconify-icon icon="mdi:map-search-outline"></iconify-icon>Address</button>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={savePlace}><iconify-icon icon="mdi:map-marker-plus-outline"></iconify-icon>Save</button>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={bookmarkPin}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon>Bookmark</button>
      </div>
      <div class="theme-toolbar" aria-label="Place route actions">
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => setRouteEnd("from", waypointAt(pin.name ?? "", pin.position))}><iconify-icon icon="mdi:ray-start-arrow"></iconify-icon>From here</button>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => setRouteEnd("to", waypointAt(pin.name ?? "", pin.position))}><iconify-icon icon="mdi:ray-end-arrow"></iconify-icon>To here</button>
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={copyPosition}><iconify-icon icon="mdi:content-copy"></iconify-icon>Copy</button>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" aria-label="Remove pin" onclick={() => { app.pin = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {/if}

    {#if results.length}
      <div class="theme-toolbar" aria-label="Results"><span class="bar-label">Results</span><span class="bar-text">{results.length}</span></div>
      <ul class="list">
        {#each results as result (result.id)}
          <li><button class="list-row stacked" class:active={pin?.position === result.position} type="button" onclick={() => choose(result)}>
            <iconify-icon icon={placeIcon(result.kind)}></iconify-icon><span class="stack"><span class="name">{result.name}</span><span class="meta">{result.detail}</span></span>
          </button></li>
        {/each}
      </ul>
    {/if}

    {#if status === "searching"}<p class="empty-hint">Searching…</p>
    {:else if status === "none"}<p class="empty-hint">Nothing found for “{query.trim()}”. Try another spelling, or add a city name.</p>
    {:else if status}<p class="empty-hint error-text" role="alert">{status}</p>
    {:else if !pin && !results.length}<p class="empty-hint">Type a place or an address. Or click the map to drop a pin there; the pin offers its address, a place, a bookmark and directions.</p>{/if}
  </div>
</section>

<style>
  .card { padding: var(--space-medium) var(--text-inset); display: grid; gap: var(--space-small); }
  .card-title { font-family: var(--font-label); font-size: var(--font-size-normal); }
  .card-line { color: var(--muted); font-size: var(--font-size-small); line-height: 1.4; overflow-wrap: anywhere; }
  .mono { font-family: var(--font-code); }
</style>
