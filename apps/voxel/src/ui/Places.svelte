<!-- The Warp dialog (J): every place the world has, found with one search, and, online, every player: go to a player or bring one to you. Pick a place and you are taken to the nearest one (the area is made on arrival). -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {placeKindsIn} from "../game/places.js";
  import {LeaveOnline} from "../game/vignettes/runtime.js";
  import {rankTargets} from "../game/warp/rank.js";
  import {demoTargets} from "../game/warp/demos.js";
  import {DEMO_GROUPS} from "../game/demos.js";
  import {skyLabel} from "./labels.js";

  /** Milliseconds between refreshes of the player list (distances change as people walk). */
  const REFRESH_MS = 1000;
  let {game, searching, onclose, onDemo} = $props();
  let modal, query = $state(""), bestTime = $state(true), note = $state(""), leaveFor = $state(null), tick = $state(0);
  const timer = setInterval(() => tick++, REFRESH_MS);
  onMount(() => modal.open());
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  const places = placeKindsIn(game.world.terrain); // only the rows this world's profile allows (universe/profiles.js)
  const demos = demoTargets(DEMO_GROUPS, places); // searched too, listed once something is typed (the Demos menu has them all)
  const kinds = $derived(query.trim() ? [...places, ...demos] : places);
  /** Pure function. Groups in first-seen order: [[group, kinds]]. @example groups([{group: "A"}, {group: "B"}, {group: "A"}]).length // 2 */
  const groups = list => [...Map.groupBy(list, k => k.group)];
  const shown = $derived(groups(rankTargets(kinds, query)));
  const seen = $derived(game.vignettes.seen);
  const players = $derived((tick, game.net.active ? rankTargets(game.net.players().filter(p => !p.self).map(p => ({...p, label: p.name})), query) : []));
  const total = $derived(shown.reduce((n, [, list]) => n + list.length, 0));

  /** Command. Closes the dialog and goes to the nearest one of the kind. A place in another world asks first when online (it ends online play). */
  async function go(kind, leaveOnline = false) {
    if (kind.demo) { modal.close(); onDemo(kind.demo); return; } // a demo row starts that demo (App playDemo: here in the universe, else a new world)
    note = ""; leaveFor = null;
    try {
      const text = await game.vignettes.visit(kind.id, {bestTime, leaveOnline});
      modal.close();
      game.say(text);
    } catch (err) {
      if (!(err instanceof LeaveOnline)) throw err;
      leaveFor = kind; note = err.message;
    }
  }
  const guidable = new Set(game.locator.targets().map(t => t.id)); // the rows the locator can find (a row whose name a biome row took, or an atlas row of another seed, has no guide)
  /** Command. Closes the dialog and guides on foot to the nearest one of a place (the marker and compass of locate/), instead of teleporting. */
  function guide(kind) {
    const target = game.locator.targets().find(t => t.id === kind.id);
    if (!target) throw new Error(`Warp: no guide target for ${kind.id}`);
    modal.close(); game.locator.guide(target);
  }
  /** Command. Moves next to a player and closes the dialog. */
  function goPlayer(player) {
    try { game.net.teleportTo(player); modal.close(); } catch (err) { note = err.message; }
  }
  /** Command. Asks a player to come here (they may say stay). */
  function bringPlayer(player) {
    try { note = game.net.bring.request(player); } catch (err) { note = err.message; }
  }

  /** Query. A distance for the player list. */
  const distanceText = p => p.distance === null ? "..." : `${Math.round(p.distance)} blocks`;
</script>

<Modal bind:this={modal} title="Warp: places and players" class="wide" cancel="Close" {onclose}>
  <div class="plain-body places-body">
    <div class="search-row"><input placeholder="Find a place, demo or player" aria-label="Find a place, demo or player" bind:value={query} /></div>
    <label class="places-time"><input type="checkbox" bind:checked={bestTime} /> Go at the best hour of the day{#if game.net.timeLocked}{" "}(not online: everyone shares one clock){/if}</label>
    {#if searching}<p class="note" role="status">Looking for {searching}...</p>{/if}
    {#if note}<p class="note" role="status">{note}</p>{/if}
    {#if leaveFor}<div class="joined-controls"><button class="theme-control bar-primary" type="button" use:squares={{min: 6}} onclick={() => go(leaveFor, true)}>Leave online and go</button></div>{/if}
    <div class="places-list">
      {#if game.net.active}
        <strong class="places-group">Players online ({players.length})</strong>
        {#each players as p (p.id)}
          <div class="places-row">
            <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 7}} disabled={p.x === undefined} onclick={() => goPlayer(p)}>Go to {p.name}</button></span>
            <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 5}} onclick={() => bringPlayer(p)}>Bring here</button></span>
            <span class="note places-blurb">{distanceText(p)}</span>
          </div>
        {/each}
        {#if !players.length}<p class="note">No other player matches.</p>{/if}
      {/if}
      {#each shown as [group, list] (group)}
        <strong class="places-group">{group}</strong>
        {#each list as kind (kind.id)}
          <div class="places-row">
            <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 7}} onclick={() => go(kind)}>{kind.label}</button></span>
            {#if guidable.has(kind.id)}<span class="joined-controls"><button class="theme-control icon-button" type="button" aria-label="Guide me to {kind.label} on foot" title="Guide me there on foot" onclick={() => guide(kind)}><iconify-icon icon="mdi:map-search"></iconify-icon></button></span>{/if}
            <span class="note places-blurb">{kind.blurb}{#if kind.time !== null && kind.time !== undefined && !game.net.timeLocked}{" "}Best at {skyLabel(kind.time).toLowerCase()}.{/if}</span>
            {#if kind.seen && seen.has(kind.seen)}<iconify-icon icon="mdi:check" aria-label="Seen"></iconify-icon>{/if}
          </div>
        {/each}
      {/each}
      {#if !total}<p class="note">No place matches.</p>{/if}
    </div>
  </div>
</Modal>
