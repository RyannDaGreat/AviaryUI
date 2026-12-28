<!--
  SlideRail — the slide thumbnails beside the canvas. Click picks a slide (Ctrl toggles, Shift picks a range), drag
  reorders (kit reorder action), the bar above adds, duplicates, hides and deletes. Marks show hidden slides,
  transitions and animations. In master view the rail lists the master and its layouts instead (MasterRail).
-->
<script>
  import {tick} from "svelte";
  import SlideView from "../lib/render/SlideView.svelte";
  import {reorder} from "../aviary/javascript/reorder.js";
  import {app} from "../lib/state/app.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";
  import {slidePick, pickedSlides, pickSlide, addSlide, duplicateSlides, deleteSlides, toggleHidden, reorderSlides} from "./slide-ops.svelte.js";
  import MasterRail from "./MasterRail.svelte";

  const NUMBER_COLUMN = 2.2;  // slide number column, in --space-large units: room for three digits
  let width = $state(160);
  let list = $state();
  const picked = $derived(new Set(pickedSlides()));
  const thumbWidth = $derived(Math.max(48, width - 64));

  /** Pure function. The reorder action's options for one slide. */
  const lift = slide => ({id: slide.id, axis: "y", items: () => new Map(app.deck.slides.map((s, i) => [s.id, list.children[i]])), onorder: reorderSlides});

  $effect(() => {  // keep the current slide in view
    const index = app.slideIndex;
    tick().then(() => list?.children[index]?.scrollIntoView({block: "nearest"}));
  });
</script>

{#if app.view === "master"}
  <MasterRail />
{:else}
  <section class="rail fill-pane" aria-label="Slides" bind:clientWidth={width}>
    <div class="theme-toolbar" aria-label="Slide actions">
      <button class="icon-button theme-control" type="button" aria-label="New slide" title={titleOf("new-slide")} onclick={() => addSlide()}><iconify-icon icon="mdi:plus-box-outline"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Duplicate slide" title={titleOf("duplicate-slide", "Duplicate")} onclick={duplicateSlides}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label={app.deck.slides[app.slideIndex]?.hidden ? "Show slide" : "Hide slide"} onclick={toggleHidden}><iconify-icon icon={app.deck.slides[app.slideIndex]?.hidden ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
      <div class="bar-fill"></div>
      <button class="icon-button theme-control" type="button" aria-label="Delete slide" disabled={app.deck.slides.length < 2} onclick={deleteSlides}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    </div>
    <div class="slide-list" bind:this={list} role="listbox" aria-label="Slide list" aria-multiselectable="true" tabindex="-1" style:--number-column="calc({NUMBER_COLUMN} * var(--space-large))">
      {#each app.deck.slides as slide, i (slide.id)}
        <button class="thumb grab" class:current={i === app.slideIndex} class:picked={picked.has(i)} class:hidden-slide={slide.hidden} type="button"
          role="option" aria-selected={picked.has(i)} aria-label="Slide {i + 1}" use:reorder={lift(slide)} onclick={event => pickSlide(i, event)}>
          <span class="marks">
            <span class="number">{i + 1}</span>
            {#if slide.hidden}<iconify-icon icon="mdi:eye-off-outline" title="Hidden"></iconify-icon>{/if}
            {#if slide.transition?.effect && slide.transition.effect !== "none"}<iconify-icon icon="mdi:transition" title="Transition"></iconify-icon>{/if}
            {#if slide.animations?.length}<iconify-icon icon="mdi:star-outline" title="Animations"></iconify-icon>{/if}
          </span>
          <span class="frame"><SlideView deck={app.deck} {slide} width={thumbWidth} /></span>
        </button>
      {/each}
    </div>
  </section>
{/if}

<style>
  .rail { display: flex; flex-direction: column; background: var(--panel); }
  .slide-list { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-small) var(--zero); margin-top: calc(-1 * var(--line-width)); outline: none; }
  .thumb { display: flex; align-items: flex-start; gap: var(--space-small); width: var(--full); padding: var(--space-small) var(--space-medium) var(--space-small) var(--zero); border: 0; background: none; color: inherit; }
  .thumb:hover .frame { box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .marks { width: var(--number-column); flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-small); color: var(--muted); font-size: var(--font-size-small); }
  .marks iconify-icon { width: var(--icon-size); height: var(--icon-size); }
  .current .number { color: var(--accent); }
  .frame { display: block; line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); }
  .picked .frame { box-shadow: 0 0 0 calc(2 * var(--line-width)) color-mix(in srgb, var(--accent) 50%, transparent); }
  .current .frame { box-shadow: 0 0 0 calc(2 * var(--line-width)) var(--accent); }
  .hidden-slide .frame { opacity: var(--disabled-ink); }
</style>
