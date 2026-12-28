<!-- EventBar: the name and progress of a world event (Gloam Moon, Gremlin raid, Starfall) along the top of the game view. Reads hud.event = {name, progress 0..1} or null; sits under the boss bar while a boss fight is on. -->
<script>
  import {hud} from "./app.svelte.js";
</script>

{#if hud.event}
  <div class="event theme-toolbar" class:below-boss={hud.boss} role="meter" aria-label={hud.event.name} aria-valuenow={Math.round(hud.event.progress * 100)} aria-valuemin="0" aria-valuemax="100">
    <div class="meter mana bar-fill">
      <span class="fill" style:width="{hud.event.progress * 100}%"></span>
      <span class="meter-text">{hud.event.name}</span>
    </div>
  </div>
{/if}

<style>
  .event { position: absolute; left: var(--zero); right: var(--zero); top: var(--zero); }
  .event.below-boss { top: calc(var(--toolbar-height) - var(--line-width)); }
</style>
