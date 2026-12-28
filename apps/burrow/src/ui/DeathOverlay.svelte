<!-- DeathOverlay: shown while the player is dead; says what killed them and counts down to the respawn. -->
<script>
  import {hud} from "./app.svelte.js";

  const DEATH_TITLES = {"a hard landing": "You fell.", drowning: "You drowned.", lava: "You burned in lava."};

  /**
   * Pure function. The headline for a death cause (a creature, boss or hazard name from the game).
   *
   * @param {string} cause
   * @returns {string}
   *
   * @example deathTitle("a hard landing") // "You fell."
   * @example deathTitle("Dewjelly") // "Killed by Dewjelly."
   */
  const deathTitle = cause => DEATH_TITLES[cause] ?? `Killed by ${cause}.`;
</script>

{#if hud.dead && hud.death}
  <div class="death" role="alert">
    <p class="title">{deathTitle(hud.death.cause)}</p>
    <p class="sub">Back at your bed in {Math.ceil(hud.respawn)} s.{hud.death.lost > 0 ? ` You dropped ${hud.death.lost} coins.` : ""}</p>
  </div>
{/if}

<style>
  .death { position: absolute; inset: var(--zero); display: grid; place-content: center; text-align: center; background: var(--modal-scrim); pointer-events: none; }
  .title { margin: var(--zero); font-size: var(--font-size-normal); font-weight: var(--weight-bold); }
  .sub { margin: var(--space-small) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); }
</style>
