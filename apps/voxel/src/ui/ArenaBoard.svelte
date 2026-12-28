<!-- The Shooting Arena scoreboard (weapons/arena.js, arena_run.js): the match's headline over one row per player, you marked, teams coloured in team deathmatch. The end banner shows when it is over. -->
<script>
  let {arena} = $props();
</script>

<div class="arena-board hud-pill">
  <strong>{arena.headline}</strong>
  {#if arena.gun}<span class="note">Your gun: {arena.gun.replaceAll("_", " ")}</span>{/if}
  {#each arena.rows as r}
    <div class="arena-row" class:me={r.id === arena.me} class:red={arena.tdm && r.team === "red"} class:blue={arena.tdm && r.team === "blue"}>
      <span class="arena-name">{r.name}</span><span>{r.value}</span><span class="note">{r.kills} kills {r.deaths} deaths</span>
    </div>
  {/each}
  {#if arena.over}<strong class="arena-banner">{arena.over}</strong>{/if}
</div>

<style>
  .arena-board { position: absolute; right: var(--hud-gap); top: calc(2 * var(--toolbar-height)); height: auto; flex-direction: column; align-items: stretch; gap: var(--space-small); padding-block: var(--space-small); pointer-events: none; }
  .arena-row { display: flex; gap: var(--space-large); justify-content: space-between; opacity: var(--arena-dim); }
  .arena-row.me { opacity: 1; font-weight: bold; }
  .arena-row.red .arena-name { color: var(--arena-red); }
  .arena-row.blue .arena-name { color: var(--arena-blue); }
  .arena-banner { text-align: center; }
</style>
