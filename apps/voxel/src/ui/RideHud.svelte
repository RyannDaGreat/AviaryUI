<!-- The cart ride: speed, G force, the junction ahead (which branches exist, which one you will take) and the keys. -->
<script>
  import {rideHint} from "./ridehint.js";
  let {ride = null} = $props();
  const names = {"-1": "<", "0": "^", "1": ">"};
  const taken = $derived(ride?.junction?.pick);
</script>

{#if ride}
  <div class="ride-hud" role="status">
    <div class="hud-pill">{ride.speed.toFixed(0)} blocks/s</div>
    {#if Math.abs(ride.g - 1) > 0.25 || Math.abs(ride.lateral) > 0.25}<div class="hud-pill">{ride.g.toFixed(1)} G</div>{/if}
    {#if ride.junction}
      <div class="hud-pill ride-junction" aria-label="Junction ahead">
        {#each [-1, 0, 1] as way (way)}
          {#if ride.junction.options.includes(way)}<span class="way" class:taken={taken === way}>{names[way]}</span>{:else}<span class="way none"></span>{/if}
        {/each}
      </div>
    {/if}
    {#if ride.held && !ride.coaster}<div class="hud-pill">W to go</div>{/if}
    <div class="hud-pill ride-keys">{rideHint(ride)}</div>
  </div>
{/if}

<style>
  .ride-hud { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-medium); pointer-events: none; }  /* a row in the top-centre stack (Hud.svelte .hud-top): it wraps rather than overlap */
  .ride-junction { gap: var(--space-medium); }
  .way { display: inline-flex; align-items: center; justify-content: center; width: var(--toolbar-height); height: var(--toolbar-height); opacity: 0.45; }
  .way.none { visibility: hidden; }
  .way.taken { opacity: 1; background: var(--accent, var(--panel)); }
  .ride-hud :global(.hud-pill) { white-space: nowrap; }
  .ride-keys { opacity: 0.7; }
</style>
