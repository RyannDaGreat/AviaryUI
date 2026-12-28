<!--
  EffectCard: one effect on a mixer track. A header bar (drag handle, enable, name, move up, move down, remove) and below it
  the effect's parameters from the specs; the EQ also shows its frequency response, the compressor its transfer curve, and
  the delay its synced time in ms. Props: track, effect, index, count, focused, menu, onhandle(event) (pointer press on the drag handle).
-->
<script>
  import ParamPanel from "./ParamPanel.svelte";
  import EqPlot from "./EqPlot.svelte";
  import CompressorPlot from "./CompressorPlot.svelte";
  import {app, edit} from "../state/app.svelte.js";
  import {removeEffect, moveEffect} from "../state/mixerOps.js";
  import {EFFECTS} from "../model/specs.js";
  import {delayMs} from "./dspPlots.js";

  let {track, effect, index, count, focused = false, menu, onhandle} = $props();

  const definition = $derived(EFFECTS[effect.type]);

  /** Query. Text that replaces a parameter's label: the delay's synced time in milliseconds at the project's tempo. */
  const hintFor = spec => (effect.type === "delay" && spec.key === "time" ? `${Math.round(delayMs(effect.params.time, app.project.bpm))} ms` : null);
  const targetFor = spec => ({scope: "effect", id: track.id, effect: effect.id, param: spec.key});
</script>

<section class="card" class:focused class:off={!effect.enabled} data-effect={effect.id} aria-label={definition.label}>
  <div class="theme-toolbar head">
    <button class="icon-button theme-control grab" type="button" aria-label={`Drag ${definition.label} to reorder`} title="Drag to reorder" onpointerdown={onhandle}><iconify-icon icon="mdi:drag"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={effect.enabled} type="button" aria-pressed={effect.enabled} aria-label={`${definition.label} on`} onclick={() => edit(() => { effect.enabled = !effect.enabled; })}><iconify-icon icon="mdi:power"></iconify-icon></button>
    <span class="bar-label name"><iconify-icon icon={definition.icon}></iconify-icon>{definition.label}</span>
    <button class="icon-button theme-control" type="button" aria-label={`Move ${definition.label} up`} disabled={index === 0} onclick={() => moveEffect(track.id, effect.id, index - 1)}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={`Move ${definition.label} down`} disabled={index === count - 1} onclick={() => moveEffect(track.id, effect.id, index + 1)}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={`Remove ${definition.label}`} onclick={() => removeEffect(track.id, effect.id)}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if effect.type === "eq"}<EqPlot params={effect.params} />{:else if effect.type === "compressor"}<CompressorPlot params={effect.params} />{/if}
  <ParamPanel specs={definition.specs} params={effect.params} {menu} {targetFor} {hintFor} ownerTrackId={track.id} />
</section>

<style>
  .card { display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); scroll-margin-top: calc(2 * var(--toolbar-step) + var(--line-width)); }  /* cards share lines; the margin keeps a revealed card below the panel's sticky bars */
  .card.off :global(.grid), .card.off :global(.row) { opacity: var(--disabled-ink); }  /* a bypassed effect's parameters look idle but stay editable */
  .name { flex: 1; min-width: var(--zero); color: var(--text); font-family: var(--font-label); }
  .card.focused .head { background: var(--selection); }
  .card.focused .head :global(button.theme-control:not(:hover)) { background: transparent; }
</style>
