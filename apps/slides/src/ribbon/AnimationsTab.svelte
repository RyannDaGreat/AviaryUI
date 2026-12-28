<!--
  AnimationsTab — the Animations ribbon tab: Preview (plays the slide's animations on the canvas), the effect galleries
  (entrance, emphasis, exit: picking a tile adds that animation to each selected element), then the timing of the
  current animations (direction, trigger, duration, delay), Remove, and the animation pane toggle. The current
  animations are the one picked in the pane, else those of the selected elements (anim-commands.svelte.js).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import NumberField from "../components/ui/NumberField.svelte";
  import EffectGallery from "../show/EffectGallery.svelte";
  import {app, beginGesture, endGesture} from "../lib/state/app.svelte.js";
  import {EFFECTS, KINDS, DIRECTIONS, TRIGGERS, effectInfo} from "../show/effects.js";
  import {currentAnimations, slideAnimations, sharedValue, addAnimation, updateAnimations, removeAnimations} from "../show/anim-commands.svelte.js";
  import {preview, playAnimations, stopPreview} from "../show/preview.svelte.js";

  const current = $derived(currentAnimations());
  const ids = $derived(current.map(a => a.id));
  const canAdd = $derived(app.view === "normal" && app.selection.length > 0);
  const directional = $derived(current.length > 0 && current.every(a => effectInfo(a.kind, a.effect).directional));
  const direction = $derived(sharedValue(current, "direction"));
  const trigger = $derived(sharedValue(current, "trigger"));
  const playing = $derived(preview.kind === "animations");

  /** Command. Scrubbing a number field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Animation timing"); else endGesture();
  }
</script>

<button class="theme-control labelled" class:active={playing} type="button" use:squares={{min: 3}} disabled={!slideAnimations().length && !playing}
  onclick={() => playing ? stopPreview() : playAnimations()}><iconify-icon icon={playing ? "mdi:stop" : "mdi:play"}></iconify-icon>{playing ? "Stop" : "Preview"}</button>

<span class="ribbon-gap"></span>

{#each KINDS as kind}
  <div class="bar-slot sq-4">
    <EffectGallery items={EFFECTS[kind.id]} label={kind.label} icon={kind.icon} disabled={!canAdd} title="Add {kind.label.toLowerCase()} effect" onpick={effect => addAnimation(kind.id, effect)} />
  </div>
{/each}

<span class="ribbon-gap"></span>

<div class="bar-slot sq-1" inert={!directional}>
  <Dropdown items={DIRECTIONS} value={direction} menuSquares={3} triggerClass="icon-button" ariaLabel="Direction" title="Direction" onchange={value => updateAnimations(ids, {direction: value}, "Direction")}>
    {#snippet trigger()}<iconify-icon class:off={!directional} icon={DIRECTIONS.find(d => d.value === direction)?.icon ?? "mdi:arrow-all"}></iconify-icon>{/snippet}
    {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-4">
  <Dropdown items={TRIGGERS} value={trigger} placeholder="Start" menuSquares={4} ariaLabel="Start" title="Start" onchange={value => updateAnimations(ids, {trigger: value}, "Start")}>
    {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<!-- min 0: a negative length or delay has no meaning on a timeline -->
<NumberField class="sq-4" label="Duration" name="Duration" unit="s" step={0.1} decimals={2} min={0} value={sharedValue(current, "duration")} disabled={!current.length}
  ongesture={gesture} onchange={value => updateAnimations(ids, {duration: value}, "Duration")} />
<NumberField class="sq-3" label="Delay" name="Delay" unit="s" step={0.1} decimals={2} min={0} value={sharedValue(current, "delay")} disabled={!current.length}
  ongesture={gesture} onchange={value => updateAnimations(ids, {delay: value}, "Delay")} />
<button class="icon-button theme-control" type="button" aria-label="Remove animation" title="Remove" disabled={!current.length} onclick={() => removeAnimations(ids)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" class:active={app.pane === "animations"} type="button" use:squares={{min: 3}} aria-pressed={app.pane === "animations"}
  onclick={() => app.pane = app.pane === "animations" ? "format" : "animations"}><iconify-icon icon="mdi:timeline-clock-outline"></iconify-icon>Animation pane</button>

<style>
  .labelled { gap: var(--space-small); }
  .icon-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .off { opacity: var(--disabled-ink); }
</style>
