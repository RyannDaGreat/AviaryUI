<!-- The Quick move switch of the item windows (touch only: the page root has the class touch-ui). It stands in for holding Shift. -->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {mods} from "./touchmods.svelte.js";
</script>

<div class="touch-only joined-controls" role="group" aria-label="Touch helpers">
  <button class="theme-control" class:active={mods.quick} aria-pressed={mods.quick} type="button" use:squares={{min: 5}} onclick={() => { mods.quick = !mods.quick; }}>
    <iconify-icon icon="mdi:fast-forward"></iconify-icon>Quick move{mods.quick ? ": on" : ""}
  </button>
  <span class="touch-note note">Hold a slot to place one or split it.</span>
</div>

<style>
  .touch-note { display: flex; align-items: center; padding: var(--zero) var(--space-medium); }
</style>
