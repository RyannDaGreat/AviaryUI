<!--
  RoutePanel: directions. Pick or start a route, choose walk, bike or drive, place points on the map (or from Search), drag them on the map,
  and read the distance, time and turn-by-turn steps. The elevation profile of the route shows under the map.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {app} from "../lib/state.svelte.js";
  import {addRoute, select, updateRoute, deleteSelection} from "../lib/actions.js";
  import {PROFILE_LABELS, PROFILE_ICONS, instructionText, stepIcon} from "../lib/routing.js";
  import {formatDistance, formatDuration, formatPosition, bounds} from "../lib/geo.js";
  import {goToView, fitBounds} from "../lib/map-api.js";
  import {PROFILES} from "../lib/project.js";
  import {squares} from "../aviary/bar/squares.js";

  const STEP_ZOOM = 17;  // close enough to read the street at a step's turn
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const routes = $derived(app.project.routes);
  const route = $derived(app.selection?.kind === "route" ? routes.find(({id}) => id === app.selection.id) ?? null : null);
  const state = $derived(route ? app.routeState[route.id] : null);
  const units = $derived(app.project.units);
  const items = $derived(routes.map(({id, name}) => ({value: id, label: name})));

  /** Pure function. A waypoint's label: its name, else its coordinates. @example waypointLabel({name: "", lng: 1, lat: 2}) // "2.00000, 1.00000" */
  const waypointLabel = waypoint => waypoint.name || formatPosition([waypoint.lng, waypoint.lat]);

  /** Command. Swaps start and end. */
  function reverse() {
    updateRoute(route.id, {waypoints: [...route.waypoints].reverse()});
  }

  /** Command. Moves a waypoint one place earlier or later. */
  function move(index, by) {
    const waypoints = [...route.waypoints];
    [waypoints[index], waypoints[index + by]] = [waypoints[index + by], waypoints[index]];
    updateRoute(route.id, {waypoints});
  }

  /** Command. Removes a waypoint. */
  function remove(index) {
    updateRoute(route.id, {waypoints: route.waypoints.filter((_, at) => at !== index)});
  }

  /** Command. Tries a failed route again. */
  function retry() {
    const {[route.id]: _dropped, ...rest} = app.routeState;
    app.routeState = rest;
  }

  /** Command. Shows the whole route on the map. */
  function fitRoute() {
    const points = route.result?.geometry ?? route.waypoints.map(({lng, lat}) => [lng, lat]);
    if (points.length) fitBounds(bounds(points));
  }

  /** Query. The steps of each leg with the label of the leg's end points. */
  const legs = $derived(route?.result?.legs.map((leg, index) => ({...leg, from: LETTERS[index], to: LETTERS[index + 1]})) ?? []);
</script>

<section class="panel" aria-label="Directions">
  <div class="theme-toolbar" aria-label="Route list bar">
    <div class="bar-slot sq-6"><Dropdown {items} value={route?.id} placeholder="No route yet" ariaLabel="Route" onchange={id => select("route", id)} /></div>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="New route" onclick={() => { addRoute("foot"); app.mode = "route"; }}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete route" disabled={!route} onclick={deleteSelection}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
  </div>

  <div class="theme-toolbar" aria-label="Route mode bar">
    {#each PROFILES as profile (profile)}
      <button class="theme-control theme-tab sq-2" class:active={route?.profile === profile} type="button" aria-pressed={route?.profile === profile} disabled={!route} aria-label={PROFILE_LABELS[profile]} onclick={() => updateRoute(route.id, {profile})}><iconify-icon icon={PROFILE_ICONS[profile]}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Show whole route" disabled={!route} onclick={fitRoute}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Swap start and end" disabled={!route || route.waypoints.length < 2} onclick={reverse}><iconify-icon icon="mdi:swap-vertical"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={app.mode === "route"} type="button" aria-label="Add points on the map" aria-pressed={app.mode === "route"} onclick={() => { app.mode = app.mode === "route" ? "select" : "route"; }}><iconify-icon icon="mdi:map-marker-plus-outline"></iconify-icon></button>
  </div>

  <div class="panel-scroll">
    {#if !route}
      <p class="empty-hint">Press the plus button, then click the map to place the start, stops and end. Or search a place and use From here and To here. Drag a point to move it; drag the route line to add a stop; right-click a point to remove it.</p>
    {:else}
      <div class="theme-toolbar" aria-label="Route summary">
        {#if route.result}
          <span class="bar-label">{PROFILE_LABELS[route.profile]}</span>
          <span class="bar-readout">{formatDistance(route.result.distance, units)} · {formatDuration(route.result.duration)}</span>
        {:else if state?.status === "loading"}<span class="bar-text"><iconify-icon icon="mdi:loading" class="spin"></iconify-icon>&nbsp;Finding the route…</span>
        {:else if state?.status === "error"}<span class="bar-text error-text" role="alert">{state.message}</span><div class="bar-fill"></div><button class="theme-control" type="button" use:squares={{min: 2}} onclick={retry}>Retry</button>
        {:else}<span class="bar-text">{route.waypoints.length < 2 ? "Place two points to get a route." : "Waiting…"}</span>{/if}
      </div>

      <div class="theme-toolbar" aria-label="Points"><span class="bar-label">Points</span><span class="bar-text">{route.waypoints.length}</span></div>
      <ul class="list">
        {#each route.waypoints as waypoint, index (index)}
          <li class="list-row">
            <span class="letter">{LETTERS[index % LETTERS.length]}</span>
            <span class="name">{waypointLabel(waypoint)}</span>
            <button class="row-tool" type="button" aria-label="Move earlier" disabled={index === 0} onclick={() => move(index, -1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
            <button class="row-tool" type="button" aria-label="Move later" disabled={index === route.waypoints.length - 1} onclick={() => move(index, 1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
            <button class="row-tool" type="button" aria-label="Show on map" onclick={() => goToView({center: [waypoint.lng, waypoint.lat], zoom: STEP_ZOOM})}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
            <button class="row-tool" type="button" aria-label="Remove point" onclick={() => remove(index)}><iconify-icon icon="mdi:close"></iconify-icon></button>
          </li>
        {/each}
      </ul>

      {#each legs as leg, legIndex (legIndex)}
        <div class="theme-toolbar" aria-label={`Leg ${leg.from} to ${leg.to}`}><span class="bar-label">{leg.from} to {leg.to}</span><span class="bar-text">{formatDistance(leg.distance, units)} · {formatDuration(leg.duration)}</span></div>
        <ul class="list">
          {#each leg.steps as step, stepIndex (stepIndex)}
            <li><button class="list-row" type="button" onclick={() => goToView({center: route.result.geometry[step.i], zoom: STEP_ZOOM})}>
              <iconify-icon icon={stepIcon(step)}></iconify-icon><span class="name">{instructionText(step)}</span><span class="meta">{formatDistance(step.d, units)}</span>
            </button></li>
          {/each}
        </ul>
      {/each}
    {/if}
  </div>
</section>

<style>
  li.list-row { cursor: default; }
  .letter { flex: none; display: grid; place-items: center; width: calc(var(--row-height) / 2 + var(--space-small)); height: calc(var(--row-height) / 2 + var(--space-small)); background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); font-family: var(--font-label); }
  .row-tool { flex: none; display: grid; place-items: center; width: var(--row-height); height: var(--row-height); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .row-tool:hover:not(:disabled) { color: var(--accent); background: var(--hover); }
  .row-tool:disabled { opacity: var(--disabled-ink); cursor: default; }
  .row-tool iconify-icon { transform: none; }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
