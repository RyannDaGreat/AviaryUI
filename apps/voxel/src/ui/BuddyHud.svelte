<!-- The Buddyball overlay: the Buddy card (top left: name, level, health), the team places of design B, the catch chance under the crosshair, a hint line, and the trainer battle bar (top middle). Reads `hud.buddy` (buddies/runtime.js hud). -->
<script>
  import {kindColour} from "../game/buddies/tag.js";
  let {buddy} = $props();
  /** Pips in the Buddy's health meter (the same meter as the player's). */
  const PIPS = 10;
  /** Pure function. Lit pips (of `pips`) for a share of health; any health left lights one. @example lit(5, 20) // 3 @example lit(5, 20, 20) // 5 */
  const lit = (value, max, pips = PIPS) => Math.ceil(Math.max(0, Math.min(1, value / max)) * pips);
  /** What the card says when hovered: the rules of a Buddy in a fight (buddies/assist.js). */
  const BUDDY_RULES = "Your Buddy attacks what you attack, and what threatens you. Right click it with an empty hand to give it a job (haul, guard, farm, fetch) or make it wait or follow; Sneak and right click makes it wait. Right click it with food to heal it.";
  const card = $derived(buddy.card);
  const chance = $derived(buddy.chance);
  const battle = $derived(buddy.battle);
  /** A boss Buddy's meter has this many times the pips, so its long fight shows. */
  const BOSS_PIPS = 2;
</script>

{#if card || buddy.team}
  <div class="buddy-hud" aria-label="Buddy">
    {#if card}
      <div class="theme-toolbar framed buddy-card" role="status" aria-label="Buddy card" title={BUDDY_RULES}>
        <span class="bar-label joined-control sq-1 buddy-swatch" style:--kind-colour={kindColour(card.kind)} title={card.kind}><iconify-icon icon="mdi:paw"></iconify-icon></span>
        <span class="bar-text buddy-name">{card.name} <span class="note">Lv {card.level}{card.faint ? ", resting" : card.stay ? ", waiting" : buddy.out ? "" : ", in its ball"}</span></span>
        <div class="meter" role="meter" aria-label="Buddy health" aria-valuemin="0" aria-valuemax={Math.ceil(card.max)} aria-valuenow={Math.ceil(card.health)} style:--meter-color="var(--hud-meter-health)">
          <div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(card.health, card.max)}></i>{/each}</div><span class="value">{Math.ceil(card.health)}</span>
        </div>
      </div>
      {#if card.job}<span class="hud-pill buddy-job note" role="status" aria-label="Buddy job">{card.job}</span>{/if}
    {/if}
    {#if buddy.team}
      <div class="slot-grid buddy-team" style:grid-template-columns="repeat({buddy.team.length}, var(--slot-size))" role="group" aria-label="Buddy team">
        {#each buddy.team as t, i}
          <div class="slot buddy-place" class:selected={t.picked} aria-label={t.id ? `Team ${i + 1}: ${t.name}, level ${t.level}${t.faint ? ", resting" : ""}` : `Team ${i + 1}: empty`}>
            {#if t.id}<span class="buddy-letters" class:dim={t.faint} style:--kind-colour={kindColour(t.kind)}>{t.name.slice(0, 3)}</span><span class="wear" style:width="{Math.max(0, t.health / t.max) * 100}%"></span>{/if}
          </div>
        {/each}
      </div>
      <span class="hud-pill buddy-keys note">Z next, B out or back</span>
    {/if}
  </div>
{/if}

{#if chance}
  <div class="hud-pill buddy-chance {chance.tone}" role="status" aria-label="Catch chance">{chance.name} {chance.text ?? `${chance.pct}%`}{chance.far ? ", aim higher" : ""}</div>
{/if}

{#if buddy.hint}<div class="hud-pill buddy-hint" role="status">{buddy.hint}</div>{/if}

{#if battle}
  <div class="theme-toolbar framed buddy-battle" class:boss={battle.boss} role="status" aria-label="Trainer battle">
    <span class="bar-text">{battle.trainer} <span class="note">{battle.left} of {battle.of} left</span></span>
    {#if battle.rival}
      <span class="bar-text">{battle.rival.name} <span class="note">Lv {battle.rival.level}</span></span>
      <div class="meter" role="meter" aria-label="Trainer's Buddy health" aria-valuemin="0" aria-valuemax={Math.ceil(battle.rival.max)} aria-valuenow={Math.ceil(battle.rival.health)} style:--meter-color="var(--hud-meter-health)">
        <div class="pips" aria-hidden="true">{#each Array(PIPS * (battle.boss ? BOSS_PIPS : 1)) as _, i}<i class="pip" class:lit={i < lit(battle.rival.health, battle.rival.max, PIPS * (battle.boss ? BOSS_PIPS : 1))}></i>{/each}</div>
      </div>
    {/if}
  </div>
{/if}

<style>
  :global(:root) { --color-catch-good: #5fbf4a; }  /* a good catch chance (fair and poor use the hunger and health colours) */
  .buddy-hud { position: absolute; left: var(--hud-gap); top: var(--hud-gap); display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-medium); }
  .buddy-card { background: var(--panel); min-width: calc(8 * var(--toolbar-height)); }
  .buddy-card .meter { flex: none; }
  .buddy-name { padding: var(--zero) var(--text-inset); white-space: nowrap; }
  .buddy-hud .bar-text, .buddy-battle .bar-text { gap: var(--space-small); }  /* bar-text is a flex row: it drops the space between a name and its note */
  .buddy-swatch { color: var(--kind-colour); }
  .buddy-place { display: flex; align-items: center; justify-content: center; }
  .buddy-letters { color: var(--kind-colour); font-size: var(--font-size-small); text-shadow: var(--text-drop); }
  .buddy-letters.dim { opacity: 0.45; }
  .buddy-chance { position: absolute; left: 50%; top: calc(50% + 2 * var(--toolbar-height)); transform: translateX(-50%); white-space: nowrap; }
  .buddy-chance.good { color: var(--color-catch-good); }
  .buddy-chance.fair { color: var(--hud-meter-hunger); }
  .buddy-chance.poor { color: var(--hud-meter-health); }
  .buddy-battle { position: absolute; left: 50%; top: var(--hud-gap); transform: translateX(-50%); background: var(--panel); white-space: nowrap; }
  .buddy-battle .meter { flex: none; }
  .buddy-battle.boss { outline: var(--line-width) solid var(--hud-meter-health); }
  .buddy-hint { position: absolute; left: 50%; top: calc(var(--hud-gap) + 2 * var(--toolbar-height)); transform: translateX(-50%); max-width: calc(24 * var(--toolbar-height)); height: auto; min-height: var(--toolbar-height); white-space: normal; text-align: center; }
</style>
