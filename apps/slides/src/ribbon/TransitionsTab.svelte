<!--
  TransitionsTab — the Transitions ribbon tab: Preview (plays the slide's entry transition on the canvas), the
  transition gallery, its direction and duration, Apply to all, and how the slide advances (on click, and/or by itself
  after some seconds). Changes go to the slides picked in the rail (the current slide when it picks none).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import NumberField from "../components/ui/NumberField.svelte";
  import EffectGallery from "../show/EffectGallery.svelte";
  import {app, currentSlide, beginGesture, endGesture} from "../lib/state/app.svelte.js";
  import {pickedSlides} from "../components/slide-ops.svelte.js";
  import {TRANSITIONS, TRANSITION_DIRECTIONS} from "../show/transitions.js";
  import {transitionOf, setTransition, setAdvance, advanceOf, DEFAULT_AFTER} from "../show/anim-commands.svelte.js";
  import {preview, playTransition, stopPreview, changeTransition} from "../show/preview.svelte.js";

  const slideView = $derived(app.view === "normal");
  const slide = $derived(currentSlide());
  const tr = $derived(transitionOf(slide));
  const info = $derived(TRANSITIONS.find(t => t.id === tr.effect) ?? TRANSITIONS[0]);
  const advance = $derived(advanceOf(slide));
  const playing = $derived(preview.kind === "transition");

  /** Command. Scrubbing a number field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Transition timing"); else endGesture();
  }
</script>

<button class="theme-control labelled" class:active={playing} type="button" use:squares={{min: 3}} disabled={!slideView || (tr.effect === "none" && !playing)}
  onclick={() => playing ? stopPreview() : playTransition()}><iconify-icon icon={playing ? "mdi:stop" : "mdi:play"}></iconify-icon>{playing ? "Stop" : "Preview"}</button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-4">
  <EffectGallery items={TRANSITIONS} value={tr.effect} label={info.label} icon={info.icon} disabled={!slideView} title="Transition" onpick={effect => changeTransition({effect}, "Transition")} />
</div>
<div class="bar-slot sq-1" inert={!info.directional}>
  <Dropdown items={TRANSITION_DIRECTIONS} value={tr.direction} menuSquares={4} triggerClass="icon-button" ariaLabel="Direction" title="Direction" onchange={direction => changeTransition({direction}, "Transition direction")}>
    {#snippet trigger()}<iconify-icon class:off={!info.directional} icon={TRANSITION_DIRECTIONS.find(d => d.value === tr.direction)?.icon ?? "mdi:arrow-left"}></iconify-icon>{/snippet}
    {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<!-- min 1 ms: a zero-length transition divides by zero in the player and PPTX stores the duration in whole ms; "None" is the way to have none -->
<NumberField class="sq-4" label="Duration" name="Transition duration" unit="s" step={0.1} decimals={2} min={0.001} value={tr.duration} disabled={!slideView}
  ongesture={gesture} onchange={duration => setTransition({duration}, "Transition duration", pickedSlides())} />
<button class="theme-control labelled" type="button" use:squares={{min: 3}} disabled={!slideView} onclick={() => setTransition({...tr}, "Apply transition to all", app.deck.slides.map((_, i) => i))}><iconify-icon icon="mdi:checkbox-multiple-marked-outline"></iconify-icon>Apply to all</button>

<span class="ribbon-gap"></span>

<span class="bar-label">Advance</span>
<button class="theme-control labelled" class:active={advance.onClick} type="button" use:squares={{min: 3}} aria-pressed={advance.onClick} disabled={!slideView}
  onclick={() => setAdvance({onClick: !advance.onClick}, "Advance on click", pickedSlides())}><iconify-icon icon="mdi:cursor-default-click-outline"></iconify-icon>On click</button>
<button class="theme-control labelled" class:active={advance.after !== null} type="button" use:squares={{min: 2}} aria-pressed={advance.after !== null} disabled={!slideView}
  onclick={() => setAdvance({after: advance.after === null ? DEFAULT_AFTER : null}, "Advance after time", pickedSlides())}><iconify-icon icon="mdi:timer-outline"></iconify-icon>After</button>
<!-- min 0: a negative wait has no meaning -->
<NumberField class="sq-2" name="Advance after seconds" unit="s" step={0.5} decimals={1} min={0} value={advance.after ?? undefined} disabled={!slideView || advance.after === null}
  ongesture={gesture} onchange={after => setAdvance({after}, "Advance after time", pickedSlides())} />

<style>
  .labelled { gap: var(--space-small); }
  .icon-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .off { opacity: var(--disabled-ink); }
</style>
