<!--
  The boss bar: one bar per awake boss in range, stacked at the top centre under the top bar (inside `.hud-top`, so a toast stands under it), clear of the crosshair,
  the hotbar, the health row and the chat. Picture first: the boss's icon and its name in big letters; a health fill; a tick with a triangle at each phase change;
  a hatched zone with a ball where the boss can be caught; one diamond per phase (full = passed, ringed = now, hollow = to come). Colour never stands alone: every
  meaning also has a shape. A title card (the name at four times size) covers the bar for a moment when a boss first wakes, so it needs no space of its own.
  The first bar is full size, later ones are one row. When the stack would reach the crosshair (many bosses, a big UI scale), the later rows become small tiles side
  by side (icon and fill, the name in the tooltip), which grow sideways and wrap instead of piling down. The model is enemies/bossbar.js (stepBars, viewOf); this file only draws it.
-->
<script>
  import {uiScale} from "./scale.svelte.js";
  let {bosses} = $props();
  let stackEl = $state(null), dense = $state(false);
  /** The number of bars: derived, so the effects below run when it changes and not on every HUD snapshot (the `bosses` array is a new one ten times a second). */
  const count = $derived(bosses.length);
  /** Each new number of bars, and each new UI size, tries the whole stack first, then measures it once drawn. */
  $effect(() => { void count; void uiScale.value; dense = false; });
  $effect(() => {
    void count; void uiScale.value; void dense;
    if (!stackEl || dense) return;
    const frame = requestAnimationFrame(() => {
      const crosshairTop = document.querySelector(".crosshair")?.getBoundingClientRect().top ?? innerHeight / 2;
      if (stackEl.getBoundingClientRect().bottom > crosshairTop) dense = true;
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<div class="boss-stack" class:dense role="group" aria-label="Bosses" bind:this={stackEl}>
  {#each bosses as b (b.id)}
    <div class="boss" class:compact={b.compact} class:down={b.down} style:opacity={b.alpha} title={b.name}>
      <div class="boss-head">
        <iconify-icon class="boss-icon" icon={b.down ? "mdi:star-four-points" : b.icon}></iconify-icon>
        <span class="boss-name">{b.name}</span>
        {#if b.pips.length > 1 && !b.compact}<span class="boss-pips" aria-hidden="true">{#each b.pips as pip}<i class="boss-pip {pip}"></i>{/each}</span>{/if}
      </div>
      <div class="boss-track" role="meter" aria-label="{b.name} health" aria-valuemin="0" aria-valuemax={b.max} aria-valuenow={b.health}>
        <i class="boss-ghost" style:width="{b.ghost * 100}%"></i>
        <i class="boss-fill" style:width="{b.fill * 100}%"></i>
        {#if b.catchAt}<i class="boss-catch" style:width="{b.catchAt * 100}%"></i><iconify-icon class="boss-catch-icon" icon="mdi:pokeball" style:left="{b.catchAt * 100}%"></iconify-icon>{/if}
        {#if b.hitSeq}{#key b.hitSeq}<i class="boss-pulse" style:width="{b.fill * 100}%"></i>{/key}{/if}
        {#if b.flashSeq}{#key b.flashSeq}<i class="boss-flash"></i>{/key}{/if}
        {#each b.marks as at}<i class="boss-mark" style:left="{at * 100}%"></i>{/each}
        {#if b.number}<span class="boss-number" style:left="{b.fill * 100}%">-{b.number}</span>{/if}
      </div>
      {#if b.card}<div class="boss-card" role="status" aria-label={b.name} style:opacity={b.card}><iconify-icon icon={b.icon}></iconify-icon><span>{b.name}</span></div>{/if}
    </div>
  {/each}
</div>

<style>
  .boss-stack { display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); }
  .boss { position: relative; width: var(--boss-bar-width); max-width: 100%; padding: var(--space-medium) var(--space-large); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); }
  .boss-head { display: flex; align-items: center; gap: var(--space-medium); }
  .boss iconify-icon { flex: none; }  /* an icon needs its width, height and font size set together (the logo rule in voxel.css does the same) */
  .boss-icon { width: var(--boss-icon-size); height: var(--boss-icon-size); font-size: var(--boss-icon-size); }
  .boss-name { flex: 1; min-width: var(--zero); font-size: var(--boss-name-size); line-height: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* a later bar is one row: icon, name, fill */
  .boss.compact { display: flex; align-items: center; gap: var(--space-medium); width: calc(var(--boss-bar-width) * var(--boss-compact-share)); padding: var(--space-small) var(--space-medium); }
  .compact .boss-head { flex: 1; min-width: var(--zero); }
  .compact .boss-icon { width: var(--boss-icon-compact); height: var(--boss-icon-compact); font-size: var(--boss-icon-compact); }
  .compact .boss-name { font-size: var(--font-size-normal); }
  .compact .boss-track { flex: 0 0 var(--boss-compact-track); margin-top: var(--zero); height: calc(var(--boss-track-height) / 2); }
  .dense { flex-direction: row; flex-wrap: wrap; justify-content: center; width: var(--boss-bar-width); max-width: 100%; }
  .dense .boss:not(.compact) { flex: 0 0 100%; }
  .dense .compact { width: auto; }
  .dense .compact .boss-name { display: none; }
  .dense .compact .boss-head { flex: none; }
  .dense .compact .boss-track { flex-basis: var(--boss-tile-track); }
  /* one diamond per phase: full = passed, ringed and larger = now, hollow = to come */
  .boss-pips { display: flex; align-items: center; gap: var(--space-medium); flex: none; }
  .boss-pip { display: block; width: var(--boss-pip); height: var(--boss-pip); transform: rotate(45deg); border: var(--line-width) solid var(--text); box-sizing: border-box; }
  .boss-pip.done { background: var(--text); }
  .boss-pip.now { background: var(--hud-meter-health); transform: rotate(45deg) scale(var(--boss-pip-now-scale)); outline: var(--line-width) solid var(--text); outline-offset: var(--line-width); }
  .boss-pip.next { background: transparent; }
  .boss-track { position: relative; height: var(--boss-track-height); margin-top: var(--boss-mark-overhang); background: var(--line); box-shadow: inset 0 0 0 var(--line-width) var(--line); }
  .boss-fill, .boss-ghost, .boss-pulse { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); }
  .boss-fill { --shine: color-mix(in srgb, white 35%, var(--hud-meter-health)); background: linear-gradient(var(--shine) 0 var(--line-width), var(--hud-meter-health) var(--line-width)); transition: width var(--boss-fill-ease) linear; }
  .boss-ghost { background: var(--text); opacity: var(--boss-ghost-opacity); transition: width var(--boss-fill-ease) linear; }
  .boss-pulse { background: white; animation: boss-pulse var(--boss-pulse-time) ease-out forwards; }
  .boss-flash { position: absolute; inset: calc(-1 * var(--line-width)); box-shadow: 0 0 0 var(--boss-flash-width) var(--text); animation: boss-flash var(--boss-flash-time) ease-out forwards; }
  /* a tick at each phase change, with a triangle above the track: the shape tells a mark from the fill's colour */
  .boss-mark { position: absolute; top: calc(-1 * var(--boss-mark-overhang)); bottom: var(--zero); width: var(--line-width); margin-left: calc(-1 * var(--line-width) / 2); background: var(--text); }
  .boss-mark::before { content: ""; position: absolute; top: var(--zero); left: 50%; width: var(--boss-mark-head); height: var(--boss-mark-overhang); transform: translateX(-50%); background: var(--text); clip-path: polygon(0 0, 100% 0, 50% 100%); }
  .compact .boss-mark { top: var(--zero); }
  .compact .boss-mark::before { display: none; }
  /* the catch window: diagonal hatching over the fill (readable without colour) and a ball at its edge */
  .boss-catch { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); background: repeating-linear-gradient(135deg, var(--boss-catch) 0 var(--boss-hatch), transparent var(--boss-hatch) calc(2 * var(--boss-hatch))); }
  .boss-catch-icon { position: absolute; top: 50%; transform: translate(-50%, -50%); width: var(--boss-ball-size); height: var(--boss-ball-size); font-size: var(--boss-ball-size); color: var(--boss-catch); background: var(--panel); border-radius: 50%; }
  .compact .boss-catch-icon { display: none; }
  .boss-number { position: absolute; top: calc(-1 * var(--boss-mark-overhang) - var(--font-size-normal)); transform: translateX(-100%); font-size: var(--font-size-normal); font-weight: bold; text-shadow: var(--line-width) var(--line-width) 0 var(--background); }
  .boss.down .boss-fill, .boss.down .boss-ghost { width: var(--zero) !important; }
  .boss.down .boss-name { text-decoration: line-through; }
  /* the title card covers its own bar */
  .boss-card { position: absolute; inset: var(--zero); display: flex; align-items: center; justify-content: center; gap: var(--space-large); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--boss-card-size); line-height: 1; white-space: nowrap; overflow: hidden; }
  .boss-card iconify-icon { width: var(--boss-card-size); height: var(--boss-card-size); font-size: var(--boss-card-size); }
  .compact .boss-card { font-size: var(--boss-name-size); }
  .compact .boss-card iconify-icon { width: var(--boss-name-size); height: var(--boss-name-size); font-size: var(--boss-name-size); }
  @keyframes boss-pulse { from { opacity: 1; } to { opacity: 0; } }
  @keyframes boss-flash { from { opacity: 1; } to { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .boss-pulse, .boss-flash { animation: none; opacity: 0; } .boss-fill, .boss-ghost { transition: none; } }
</style>
