<!--
  ItemsPanel: everything drawn or imported on the map, and the details of the selected item: name, colour, note, photo, size.
  Nothing selected: the list. A drawing selected (on the map or here): its details, with a back button to the list.
-->
<script>
  import {tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {app, endCoalesce} from "../lib/state.svelte.js";
  import {select, updateFeature, deleteSelection, duplicateSelection, addPhotoToLibrary, say} from "../lib/actions.js";
  import {COLOR_NAMES} from "../lib/palette.js";
  import {formatDistance, formatArea, formatElevation, formatDuration, formatPosition, pathLength, ringArea, ringPerimeter, bounds} from "../lib/geo.js";
  import {elevationStats} from "../lib/elevation.js";
  import {photoDataUrl} from "../lib/photo.js";
  import {fitBounds, goToView} from "../lib/map-api.js";
  import {squares} from "../aviary/bar/squares.js";

  const KIND_ICONS = {point: "mdi:map-marker", label: "mdi:format-text", line: "mdi:vector-polyline", polygon: "mdi:vector-polygon"};
  const KIND_NAMES = {point: "Place", label: "Label", line: "Line", polygon: "Area"};
  const POINT_ZOOM = 16;  // closer than a street, to see a single place
  const COLOR_ITEMS = COLOR_NAMES.map(name => ({value: name, label: name[0].toUpperCase() + name.slice(1)}));

  let filter = $state("");
  let photoInput = $state();
  let photoError = $state("");

  const features = $derived(app.project.features);
  const units = $derived(app.project.units);
  const feature = $derived(app.selection?.kind === "feature" ? features.find(({id}) => id === app.selection.id) ?? null : null);
  const shown = $derived(features.filter(({name, note, kind}) => !filter.trim() || `${name} ${note} ${KIND_NAMES[kind]}`.toLowerCase().includes(filter.trim().toLowerCase())));
  const shownRoutes = $derived(app.project.routes.filter(({name}) => !filter.trim() || name.toLowerCase().includes(filter.trim().toLowerCase())));
  const photoUrl = $derived(feature?.photo ? app.project.photos[feature.photo] : null);

  /** Pure function. A short size text for a list row. @example // a 3 km line: "3 km"; an area: "5.4 ha"; a place: its pin text */
  function meta(item) {
    if (item.kind === "line") return formatDistance(pathLength(item.coords), units);
    if (item.kind === "polygon") return formatArea(ringArea(item.coords), units);
    return item.mark || KIND_NAMES[item.kind];
  }

  /** Pure function. The facts shown under a drawing's fields. @returns {string[][]} [label, value] pairs */
  function facts(item) {
    if (item.kind === "point" || item.kind === "label") return [["Position", formatPosition(item.coords[0])]];
    if (item.kind === "line") {
      const rows = [["Length", formatDistance(pathLength(item.coords), units)], ["Points", String(item.coords.length)]];
      if (item.ele) {
        const stats = elevationStats(item.ele);
        rows.push(["Climb", `${formatElevation(stats.ascent, units)} up, ${formatElevation(stats.descent, units)} down`], ["Range", `${formatElevation(stats.min, units)} to ${formatElevation(stats.max, units)}`]);
      }
      if (item.times) rows.push(["Time", formatDuration((item.times.at(-1) - item.times[0]) / 1000)]);
      return rows;
    }
    return [["Area", formatArea(ringArea(item.coords), units)], ["Perimeter", formatDistance(ringPerimeter(item.coords), units)], ["Corners", String(item.coords.length)]];
  }

  /** Command. Moves the map to a drawing. */
  function showFeature(item) {
    if (item.kind === "point" || item.kind === "label") goToView({center: item.coords[0], zoom: Math.max(app.view.zoom, POINT_ZOOM)});
    else fitBounds(bounds(item.coords));
  }

  /** Command. Opens a list row: a route in the Route tab, a drawing here; the map moves to it. */
  function open(kind, id) {
    select(kind, id);
    if (kind === "route") app.tab = "route";
    else showFeature(features.find(entry => entry.id === id));
  }

  /** Command. Reads the chosen picture, shrinks it and attaches it to the place. */
  async function attach(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    photoError = "";
    try {
      const id = addPhotoToLibrary(await photoDataUrl(file));
      updateFeature(feature.id, {photo: id});
    } catch (error) {
      photoError = error.message;
      console.warn("Photo failed:", error);
    }
  }

  /** Command. Enter or Escape in a field hands the keyboard back to the tool keys. @param {KeyboardEvent} event */
  function leaveField(event) {
    if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
  }

  // A new label takes the keyboard in its name field (its name is its text; actions.js counts focusName up when it makes an item). Other items
  // do not: the tool keys (L, G, M ...) must keep working right after a drawing is finished.
  let nameInput = $state();
  let seenFocusRequest = app.focusName;
  $effect(() => {
    const request = app.focusName;
    if (request === seenFocusRequest) return;
    seenFocusRequest = request;
    if (feature?.kind !== "label") return;
    tick().then(() => { nameInput?.focus(); nameInput?.select(); });
  });
</script>

<section class="panel" aria-label="Items">
  {#if feature}
    <div class="theme-toolbar" aria-label="Item bar">
      <button class="icon-button theme-control" type="button" aria-label="Back to the list" onclick={() => select(null)}><iconify-icon icon="mdi:arrow-left"></iconify-icon></button>
      <span class="bar-label"><iconify-icon icon={KIND_ICONS[feature.kind]}></iconify-icon>{KIND_NAMES[feature.kind]}</span>
      <div class="bar-fill"></div>
      <button class="icon-button theme-control" type="button" aria-label="Show on map" onclick={() => showFeature(feature)}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Duplicate" onclick={duplicateSelection}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Delete" onclick={deleteSelection}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    </div>
    <div class="panel-scroll">
      <div class="theme-toolbar" aria-label="Name bar">
        <span class="bar-label joined-control sq-2">Name</span>
        <label class="bar-field"><input bind:this={nameInput} value={feature.name} aria-label="Name" oninput={event => updateFeature(feature.id, {name: event.target.value}, `name-${feature.id}`)} onblur={endCoalesce} onkeydown={leaveField} autocomplete="off" /></label>
      </div>
      {#if feature.kind === "point"}
        <div class="theme-toolbar" aria-label="Pin text bar">
          <span class="bar-label joined-control sq-2">Pin</span>
          <label class="bar-field"><input value={feature.mark} placeholder="Text inside the pin" aria-label="Pin text" oninput={event => updateFeature(feature.id, {mark: event.target.value}, `mark-${feature.id}`)} onblur={endCoalesce} autocomplete="off" /></label>
        </div>
      {/if}
      <div class="theme-toolbar" aria-label="Colour bar">
        <span class="bar-label joined-control sq-2">Colour</span>
        <div class="bar-slot sq-4"><Dropdown items={COLOR_ITEMS} value={feature.color} ariaLabel="Colour" onchange={color => updateFeature(feature.id, {color})}>
          {#snippet trigger(current)}<span class="dot" style:--dot={`var(--mark-${current?.value})`}></span><span class="trigger-label">{current?.label}</span><iconify-icon class="dd-caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
          {#snippet item(option)}<span class="dd-swatch"><span class="dot" style:--dot={`var(--mark-${option.value})`}></span>{option.label}</span>{/snippet}
        </Dropdown></div>
      </div>
      <div class="theme-toolbar" aria-label="Note bar"><span class="bar-label">Note</span></div>
      <textarea class="text-area" rows="4" aria-label="Note" placeholder="Write about this {KIND_NAMES[feature.kind].toLowerCase()}" value={feature.note} oninput={event => updateFeature(feature.id, {note: event.target.value}, `note-${feature.id}`)} onblur={endCoalesce}></textarea>
      {#if feature.kind === "point"}
        <div class="theme-toolbar" aria-label="Photo bar">
          <span class="bar-label">Photo</span>
          <div class="bar-fill"></div>
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => photoInput.click()}><iconify-icon icon="mdi:image-plus-outline"></iconify-icon>{photoUrl ? "Change" : "Add"}</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!photoUrl} onclick={() => updateFeature(feature.id, {photo: null})}><iconify-icon icon="mdi:image-remove-outline"></iconify-icon>Remove</button>
        </div>
        <input hidden bind:this={photoInput} type="file" accept="image/*" aria-label="Choose a photo" onchange={attach} />
        {#if photoUrl}<img class="thumb" src={photoUrl} alt={feature.name || "Photo of this place"} />{/if}
        {#if photoError}<p class="empty-hint error-text" role="alert">{photoError}</p>{/if}
      {/if}
      <div class="theme-toolbar" aria-label="Facts bar"><span class="bar-label">Facts</span></div>
      <dl class="facts">
        {#each facts(feature) as [label, value] (label)}<dt>{label}</dt><dd>{value}</dd>{/each}
      </dl>
    </div>
  {:else}
    <div class="theme-toolbar" aria-label="Filter bar">
      <label class="bar-field"><iconify-icon icon="mdi:filter-variant"></iconify-icon><input bind:value={filter} placeholder="Filter items" aria-label="Filter items" autocomplete="off" /></label>
      <button class="icon-button theme-control" type="button" aria-label="Clear filter" disabled={!filter} onclick={() => { filter = ""; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
    <div class="panel-scroll">
      {#if shownRoutes.length}
        <div class="theme-toolbar" aria-label="Routes"><span class="bar-label">Routes</span><span class="bar-text">{shownRoutes.length}</span></div>
        <ul class="list">
          {#each shownRoutes as route (route.id)}
            <li><button class="list-row" type="button" onclick={() => open("route", route.id)}><span class="dot" style:--dot={`var(--mark-${route.color})`}></span><span class="name">{route.name}</span><span class="meta">{route.result ? formatDistance(route.result.distance, units) : "No route"}</span></button></li>
          {/each}
        </ul>
      {/if}
      {#if shown.length}
        <div class="theme-toolbar" aria-label="Drawings"><span class="bar-label">Drawings</span><span class="bar-text">{shown.length}</span></div>
        <ul class="list">
          {#each shown as item (item.id)}
            <li><button class="list-row" type="button" onclick={() => open("feature", item.id)}><span class="dot" style:--dot={`var(--mark-${item.color})`}></span><span class="name">{item.name || `Untitled ${KIND_NAMES[item.kind].toLowerCase()}`}</span><span class="meta">{meta(item)}</span></button></li>
          {/each}
        </ul>
      {/if}
      {#if !shown.length && !shownRoutes.length}
        <p class="empty-hint">{features.length || app.project.routes.length ? "No item matches the filter." : "Nothing here yet. Choose a drawing tool above the map (place, label, line, area) and click the map; or open a demo, or import a GPX, KML or GeoJSON file from the File menu."}</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .facts { display: grid; grid-template-columns: auto 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero); padding: var(--space-medium) var(--text-inset); font-size: var(--font-size-small); }
  .facts dt { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .facts dd { margin: var(--zero); font-family: var(--font-code); overflow-wrap: anywhere; }
  .trigger-label { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dd-swatch { display: flex; align-items: center; gap: var(--space-small); }
  .bar-label iconify-icon { color: var(--muted); }
</style>
