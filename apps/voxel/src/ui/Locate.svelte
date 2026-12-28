<!-- The Find dialog (O): pick a picture, or type, and the game guides you there on foot (game/locate/). Big picture tiles first; typing searches every place, biome and creature home
     with the same matcher as Warp. Also: drop a marker here, see and remove your markers, stop the guide. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {rankTargets} from "../game/warp/rank.js";
  import {QUICK_PICKS} from "../game/locate/targets.js";

  let {game, onclose} = $props();
  let modal, query = $state(""), note = $state(""), version = $state(0);
  onMount(() => modal.open());
  export const close = () => modal.close();

  const loc = game.locator, targets = loc.targets();
  const byId = new Map(targets.map(t => [t.id, t]));
  const tiles = QUICK_PICKS.map(p => ({...p, target: byId.get(p.id)})).filter(t => t.target);
  const results = $derived(query.trim() ? rankTargets(targets, query) : []);
  const markers = $derived((version, [...loc.markers]));
  const active = $derived((version, loc.target));

  /** Command. Starts the guide to a target and closes the dialog (the HUD shows the search and the result). */
  function go(target) { loc.guide(target); modal.close(); }
  /** Command. Drops a marker where you stand. */
  function drop() { const m = loc.mark(query.trim()); query = ""; note = `${m.name} dropped here.`; version++; }
  /** Command. Removes a marker. */
  function remove(m) { loc.removeMarker(m.id); version++; }
  /** Command. Ends the guide. */
  function stop() { loc.clear(); version++; }
  /** Command. Enter guides to the best match. */
  function enter(e) { if (e.key === "Enter" && results.length) go(results[0]); }
</script>

<Modal bind:this={modal} title="Find" class="wide" cancel="Close" {onclose}>
  <div class="plain-body">
    <div class="search-row"><input placeholder="Find..." aria-label="Find a place, biome or creature" bind:value={query} onkeydown={enter} /></div>
    <div class="joined-controls wrap">
      <button class="theme-control" type="button" use:squares={{min: 5}} onclick={drop}><iconify-icon icon="mdi:flag"></iconify-icon>Mark here</button>
      {#if active}<button class="theme-control" type="button" use:squares={{min: 5}} onclick={stop}><iconify-icon icon="mdi:close"></iconify-icon>Stop: {active.label}</button>{/if}
    </div>
    {#if note}<p class="note" role="status">{note}</p>{/if}
    {#if query.trim()}
      <div class="locate-list">
        {#each results as t (t.id)}
          <button class="theme-control locate-row" type="button" onclick={() => go(t)}><iconify-icon icon={t.icon}></iconify-icon><span class="locate-name">{t.label}</span><span class="note">{t.group}</span></button>
        {/each}
        {#if !results.length}<p class="note">Nothing found. Try another word.</p>{/if}
      </div>
    {:else}
      <div class="locate-tiles">
        {#each tiles as t (t.id)}
          <button class="theme-control locate-tile" type="button" onclick={() => go(t.target)}><iconify-icon icon={t.target.icon}></iconify-icon><span>{t.label}</span></button>
        {/each}
      </div>
      {#if markers.length}
        <div class="section-title">My markers</div>
        <div class="locate-list">
          {#each markers as m (m.id)}
            <div class="places-row">
              <button class="theme-control locate-row" type="button" onclick={() => go({id: `marker:${m.id}`, label: m.name, icon: "mdi:flag", kind: "marker", x: m.x, y: m.y, z: m.z})}><iconify-icon icon="mdi:flag"></iconify-icon><span class="locate-name">{m.name}</span></button>
              <span class="joined-controls"><button class="theme-control icon-button" type="button" aria-label="Remove {m.name}" title="Remove" onclick={() => remove(m)}><iconify-icon icon="mdi:close"></iconify-icon></button></span>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</Modal>
