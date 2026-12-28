<!-- Light engine HUD: the Lumen Ledger (off-hand overlay, reads only parts you have opened) and a one-line hint for the part under the crosshair. -->
<script>
  /** @type {{light: {ledger: object|null, hint: string}}} */
  let {light} = $props();
  const ledger = $derived(light.ledger);
  const aimed = $derived(ledger?.aimed);
  /** Pure function. Progress 0..1 as a whole percent. @example percent(0.256) // 26 */
  const percent = p => Math.round(Math.max(0, Math.min(1, p)) * 100);
</script>

{#if ledger}
  <div class="ledger" role="status" aria-label="Lumen Ledger">
    <div class="ledger-title"><iconify-icon icon="mdi:book-open-page-variant"></iconify-icon><span>Lumen Ledger</span></div>
    {#if aimed}
      <div class="ledger-row aimed">
        <span class="name">{aimed.name}</span>
        {#if aimed.sealed}
          <span class="note">Sealed. Hold use to open the housing.</span>
          {#if ledger.progress > 0}<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent(ledger.progress)}><i style:width="{percent(ledger.progress)}%"></i></div>{/if}
        {:else}
          <span class="reading">in {aimed.in} lm, out {aimed.out} lm</span>
          <span class="note">{aimed.rule}</span>
          {#if aimed.before}<span class="stamp">before {aimed.before.in} in, {aimed.before.out} out ({aimed.dIn} in)</span>{/if}
        {/if}
      </div>
    {:else if !ledger.rows.length}
      <div class="ledger-row"><span class="note">Aim at a part and hold use.</span></div>
    {/if}
    {#each ledger.rows as row (row.key)}
      {#if !aimed || aimed.key !== row.key}
        <div class="ledger-row"><span class="name">{row.name}</span><span class="reading">in {row.in} lm, out {row.out} lm</span></div>
      {/if}
    {/each}
  </div>
{/if}
{#if light.hint && !ledger}<div class="hud-pill light-hint" role="status">{light.hint}</div>{/if}

<style>
  .ledger { position: absolute; left: var(--hud-gap); bottom: calc(var(--toolbar-height) * 3); width: var(--ledger-width); display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--font-size-small); }
  .ledger-title { display: flex; align-items: center; gap: var(--space-medium); color: var(--accent); font-size: var(--font-size-normal); }
  .ledger-row { display: flex; flex-direction: column; gap: var(--line-width); padding-top: var(--space-small); border-top: var(--line-width) solid var(--line); }
  .ledger-row.aimed .name { color: var(--accent); }
  .name { font-size: var(--font-size-normal); }
  .reading { font-family: var(--font-code); }
  .note, .stamp { opacity: 0.7; }
  .bar { height: var(--ledger-bar-height); background: var(--bevel-dark); box-shadow: var(--sunken-bevel); }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .light-hint { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--toolbar-height) * 4); max-width: var(--ledger-width); }
</style>
