<!--
  CraftingPanel: recipes you know (every ingredient found once), as a grid of result icons. Pick one to see what it needs, then craft. Greyed icons lack ingredients or a station.
-->
<script>
  import {app, live} from "./app.svelte.js";
  import {ITEM} from "../game/data/items.js";
  import {itemIconURL} from "../game/art/icons.js";
  import {listRecipes, craft, nearbyStations, hasIngredient, satisfiers} from "../game/core/crafting.js";
  import {STATIONS} from "../game/data/recipes.js";
  import {squares} from "../aviary/bar/squares.js";
  import ItemInfo from "./ItemInfo.svelte";

  const COLUMNS = 10;
  let search = $state("");
  let craftableOnly = $state(false);
  let chosen = $state.raw(null);  // raw: recipes are compared by identity with the rows

  const near = $derived((app.rev, nearbyStations(live.game)));
  const rows = $derived((app.rev, listRecipes(live.game, {craftableOnly, search})));
  const recipe = $derived(chosen && rows.find(r => r.recipe === chosen)?.recipe);
  const stationName = key => STATIONS.find(s => s.key === key)?.name ?? key;
  const nearNames = $derived([...near.stations].filter(s => s !== "hand").map(stationName).join(", ") || "none");

  /** Query. What the player holds of an ingredient (tags add every matching item). */
  const have = key => satisfiers(key).reduce((n, k) => n + live.game.player.inv.count(k), 0);
  const label = key => (key.startsWith("tag:") ? `Any ${key.slice(4)}` : ITEM[key].name);

  /** Command. Craft the chosen recipe once and refresh. */
  function make() { if (recipe && craft(live.game, recipe)) app.rev++; }
</script>

<div class="theme-toolbar" aria-label="Crafting bar">
  <span class="bar-label joined-control sq-3">Crafting</span>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={() => { app.panel = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
<div class="theme-toolbar" aria-label="Recipe filter">
  <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find a recipe" aria-label="Find a recipe" bind:value={search} /></label>
  <button class="theme-control sq-3" class:active={craftableOnly} aria-pressed={craftableOnly} type="button" onclick={() => craftableOnly = !craftableOnly}>Can make</button>
</div>
<div class="theme-toolbar" aria-label="Stations nearby"><span class="bar-text">Nearby: {nearNames}</span></div>
<div class="grid joined-controls" style:--columns={COLUMNS}>
  {#each rows as {recipe: r, craftable} (r)}
    <button class="theme-control icon-button slot" class:active={r === chosen} class:dim={!craftable} type="button" aria-label={ITEM[r.out].name} aria-pressed={r === chosen} onclick={() => chosen = r}
      onpointerenter={() => { app.hover = r.out; }} onpointerleave={() => { app.hover = null; }}>
      <img src={itemIconURL(r.out)} alt="" />{#if (r.n ?? 1) > 1}<span class="count">{r.n}</span>{/if}
    </button>
  {:else}
    <p class="none">Nothing to make yet. Pick things up to learn recipes.</p>
  {/each}
</div>
<div class="detail">
  {#if recipe}
    <ItemInfo itemKey={recipe.out} />
    <ul class="needs" aria-label="Ingredients">
      <li class="need station" class:missing={!near.stations.has(recipe.station ?? "hand")}>At: {stationName(recipe.station ?? "hand")}</li>
      {#each Object.entries(recipe.in) as [key, n]}
        <li class="need" class:missing={!hasIngredient(live.game.player.inv, key, n)}>{label(key)} <span class="amount">{have(key)} / {n}</span></li>
      {/each}
    </ul>
  {:else}
    <ItemInfo itemKey={app.hover} empty="Pick a recipe" />
  {/if}
</div>
<div class="theme-toolbar" aria-label="Craft bar">
  <div class="bar-fill"></div>
  <button class="theme-control bar-primary sq-3" type="button" disabled={!recipe || !rows.find(r => r.recipe === recipe)?.craftable} onclick={make} use:squares={{min: 3}}>Craft</button>
</div>

<style>
  .grid { display: flex; flex-wrap: wrap; align-content: flex-start; flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--line-width) var(--zero) var(--zero) var(--line-width); }
  .grid > .slot { margin-left: calc(-1 * var(--line-width)); margin-top: calc(-1 * var(--line-width)); position: relative; }
  .slot img { width: var(--slot-icon); height: var(--slot-icon); image-rendering: pixelated; }
  .slot.dim img { opacity: 0.35; }
  .count { position: absolute; right: var(--space-small); bottom: var(--space-small); font-size: var(--slot-note-size); }
  .none { margin: var(--space-large); color: var(--muted); font-size: var(--font-size-small); }
  .detail { border-top: var(--line-width) solid var(--line); }
  .needs { list-style: none; margin: var(--zero); padding: var(--space-small) var(--space-medium); font-size: var(--font-size-small); display: flex; flex-direction: column; gap: var(--space-small); height: calc(3 * var(--toolbar-height)); overflow-y: auto; }
  .need { display: flex; justify-content: space-between; }
  .need.missing { color: var(--hp-color); }
  .amount { color: var(--muted); }
</style>
