<!-- BossBar: the boss name and health along the top of the game view while a boss fight is on. Reads hud.boss = {name, hp, maxHp, phase} or null. -->
<script>
  import {hud} from "./app.svelte.js";
</script>

{#if hud.boss}
  <div class="boss theme-toolbar" role="meter" aria-label={hud.boss.name} aria-valuenow={hud.boss.hp} aria-valuemin="0" aria-valuemax={hud.boss.maxHp}>
    <div class="meter hp bar-fill">
      <span class="fill" style:width="{Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%"></span>
      <span class="meter-text">{hud.boss.name}{hud.boss.phase ? ` · phase ${hud.boss.phase}` : ""}</span>
    </div>
  </div>
{/if}

<style>
  .boss { position: absolute; left: var(--zero); right: var(--zero); top: var(--zero); }
</style>
