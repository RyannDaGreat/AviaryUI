<!-- The Spawn tab of the creative menu: one egg for every creature, vehicle, aircraft, ship and boat of the game (game/summon/). Search, pick a kind of thing, set how many, the
     formation and the team, click an egg to pick it up, then right click the ground with it. The same settings drive /summon. -->
<script>
  import Slot from "./Slot.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ENTRIES, CATEGORIES} from "../game/summon/entries.js";
  import {findEntries} from "../game/summon/search.js";
  import {FORMATIONS} from "../game/summon/formations.js";
  import {TEAMS} from "../game/summon/teams.js";
  import {ITEM} from "../game/items.js";

  let {game, sheet, ontake} = $props();
  const settings = game.summon.settings;
  let query = $state(""), category = $state("all"), count = $state(settings.count), formation = $state(settings.formation), team = $state(settings.team);
  $effect(() => { Object.assign(settings, {count, formation, team}); }); // the eggs read the settings object
  const shown = $derived(findEntries(category === "all" ? ENTRIES : ENTRIES.filter(e => e.category === category), query));
  const categoryItems = [{value: "all", label: "All"}, ...CATEGORIES.map(c => ({value: c.id, label: c.plural}))];
  const countOk = $derived(Number.isInteger(count) && count >= 1);
  /** Words shown for a team: what it means. */
  const TEAM_NOTES = {enemy: "Enemy: creatures come for you, vehicles have a crew.", friendly: "Friendly: creatures guard where they stand, vehicles are empty and yours to drive.", neutral: "Neutral: creatures leave you alone until hurt, vehicles are empty."};
</script>

<div class="spawn-row">
  <div class="search-row"><input placeholder="Find a creature or vehicle" aria-label="Find a creature or vehicle" bind:value={query} /></div>
  <div class="bar-slot sq-4"><Dropdown items={categoryItems} value={category} ariaLabel="Kind of thing" onchange={v => category = v} /></div>
  <span class="search-row spawn-count"><input type="number" min="1" step="1" aria-label="How many to summon at once" title="How many" bind:value={count} /></span>
  <div class="bar-slot sq-3"><Dropdown items={FORMATIONS.map(value => ({value, label: value}))} value={formation} ariaLabel="Formation" onchange={v => formation = v} /></div>
  <div class="bar-slot sq-3"><Dropdown items={TEAMS.map(value => ({value, label: value}))} value={team} ariaLabel="Team" onchange={v => team = v} /></div>
</div>
<p class="note">{countOk ? TEAM_NOTES[team] : "How many must be a whole number, 1 or more."} {shown.length} of {ENTRIES.length} shown. Click an egg, then right click the ground.</p>
<div class="slot-grid creative-grid" style:grid-template-columns="repeat(var(--creative-columns), var(--slot-size))">
  {#each shown as e (e.key)}<Slot {sheet} stack={{id: ITEM[e.key], n: 1}} label="Spawn egg" onclick={() => ontake(ITEM[e.key])} />{:else}<p class="note empty">Nothing matches. Try a shorter word.</p>{/each}
</div>

<style>
  .spawn-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); margin-bottom: var(--space-medium); }
  .spawn-row .search-row { margin-bottom: var(--zero); }
  .spawn-row > .search-row:first-child { flex: 1; min-width: calc(8 * var(--toolbar-height)); }
  .spawn-count input { width: calc(3 * var(--toolbar-height)); }
</style>
