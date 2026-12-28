<!--
  SorterView — every slide in a grid. Click picks (Ctrl toggles, Shift picks a range), drag moves the picked slides
  (a bar shows where they will land), double-click opens a slide in the editor. The bar above holds the slide actions
  and the thumbnail size.
-->
<script>
  import SlideView from "../lib/render/SlideView.svelte";
  import {app, edit} from "../lib/state/app.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";
  import {DRAG_THRESHOLD} from "../aviary/javascript/reorder.js";
  import {pickedSlides, pickSlide, slidePick, addSlide, duplicateSlides, deleteSlides, toggleHidden, moveBlock} from "./slide-ops.svelte.js";

  const SIZES = [160, 220, 300, 420];  // thumbnail widths in CSS px, smallest to largest: from an overview of a long deck to reading slide text
  let size = $state(1);
  let grid = $state();
  let drop = $state(null);  // {index, x, y, h}: where a dragged block will land, and the marker's position
  const picked = $derived(new Set(pickedSlides()));

  /** Query. The insertion index (0…n) nearest a pointer, and the marker box, from the thumbnails' rects. */
  function dropAt(clientX, clientY) {
    const items = [...grid.querySelectorAll(".sorter-item")];
    const box = grid.getBoundingClientRect();
    const half = parseFloat(getComputedStyle(grid).columnGap) / 2;  // the marker sits in the middle of the gap
    let best = {index: items.length, dist: Infinity};
    items.forEach((item, i) => {
      const r = item.getBoundingClientRect();
      for (const [index, x] of [[i, r.left - half], [i + 1, r.right + half]]) {
        const dist = Math.hypot(clientX - x, clientY - (r.top + r.height / 2)) + (clientY < r.top || clientY > r.bottom ? r.height : 0);
        if (dist < best.dist) best = {index, dist, x: x - box.left + grid.scrollLeft, y: r.top - box.top + grid.scrollTop, h: r.height};
      }
    });
    return best;
  }

  /** Command. Press on a thumbnail: a click picks it, a drag moves the picked slides. */
  function press(event, index) {
    if (event.button !== 0) return;
    const start = {x: event.clientX, y: event.clientY};
    let dragging = false;
    const move = e => {
      if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
      if (!dragging) { dragging = true; if (!picked.has(index)) pickSlide(index); document.body.classList.add("grabbing"); }
      drop = dropAt(e.clientX, e.clientY);
    };
    const up = e => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      document.body.classList.remove("grabbing");
      if (!dragging) { pickSlide(index, e); return; }
      const indexes = pickedSlides();
      const target = drop.index - indexes.filter(i => i < drop.index).length;
      const currentId = app.deck.slides[app.slideIndex].id;
      edit("Move slide", deck => { deck.slides = moveBlock(deck.slides, indexes, target); });
      slidePick.indexes = indexes.map((_, i) => target + i);
      app.slideIndex = app.deck.slides.findIndex(s => s.id === currentId);
      drop = null;
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }
</script>

<section class="sorter fill-pane" aria-label="Slide sorter">
  <div class="theme-toolbar" aria-label="Sorter actions">
    <button class="icon-button theme-control" type="button" aria-label="New slide" title={titleOf("new-slide")} onclick={() => addSlide()}><iconify-icon icon="mdi:plus-box-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Duplicate slide" title={titleOf("duplicate-slide", "Duplicate")} onclick={duplicateSlides}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={app.deck.slides[app.slideIndex]?.hidden ? "Show slide" : "Hide slide"} onclick={toggleHidden}><iconify-icon icon={app.deck.slides[app.slideIndex]?.hidden ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete slide" disabled={app.deck.slides.length < 2} onclick={deleteSlides}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    <span class="joined-control bar-readout sq-4" role="status">{picked.size} of {app.deck.slides.length} picked</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Smaller thumbnails" disabled={size === 0} onclick={() => size -= 1}><iconify-icon icon="mdi:view-grid-plus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Larger thumbnails" disabled={size === SIZES.length - 1} onclick={() => size += 1}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
  </div>
  <div class="grid slide-list" bind:this={grid} role="listbox" aria-label="Slides" aria-multiselectable="true" tabindex="-1">
    {#each app.deck.slides as slide, i (slide.id)}
      <div class="sorter-item">
        <button class="thumb" class:current={i === app.slideIndex} class:picked={picked.has(i)} class:hidden-slide={slide.hidden} type="button" role="option" aria-selected={picked.has(i)}
          aria-label="Slide {i + 1}" onpointerdown={event => press(event, i)} ondblclick={() => app.view = "normal"} onkeydown={event => { if (event.key === "Enter") app.view = "normal"; }}>
          <SlideView deck={app.deck} {slide} width={SIZES[size]} />
        </button>
        <div class="caption">
          <span class:accent={i === app.slideIndex}>{i + 1}</span>
          {#if slide.hidden}<iconify-icon icon="mdi:eye-off-outline" title="Hidden"></iconify-icon>{/if}
          {#if slide.transition?.effect && slide.transition.effect !== "none"}<iconify-icon icon="mdi:transition" title="Transition"></iconify-icon>{/if}
          {#if slide.animations?.length}<iconify-icon icon="mdi:star-outline" title="Animations"></iconify-icon>{/if}
        </div>
      </div>
    {/each}
    {#if drop}<div class="drop-marker" style:left="{drop.x}px" style:top="{drop.y}px" style:height="{drop.h}px"></div>{/if}
  </div>
</section>

<style>
  .sorter { display: flex; flex-direction: column; background: var(--canvas); }
  .grid { position: relative; flex: 1; min-height: var(--zero); overflow: auto; display: flex; flex-wrap: wrap; align-content: flex-start; gap: var(--space-large) calc(2 * var(--space-large)); padding: calc(2 * var(--space-large)); margin-top: calc(-1 * var(--line-width)); outline: none; }
  .thumb { display: block; padding: var(--zero); border: 0; background: none; line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); cursor: pointer; }
  .thumb:hover { box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .thumb.picked { box-shadow: 0 0 0 calc(3 * var(--line-width)) color-mix(in srgb, var(--accent) 50%, transparent); }
  .thumb.current { box-shadow: 0 0 0 calc(3 * var(--line-width)) var(--accent); }
  .hidden-slide { opacity: var(--disabled-ink); }
  .caption { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); color: var(--muted); font-size: var(--font-size-small); }
  .caption iconify-icon { width: var(--icon-size); height: var(--icon-size); }
  .accent { color: var(--accent); }
  .drop-marker { position: absolute; width: calc(3 * var(--line-width)); margin-left: calc(-1 * var(--line-width)); background: var(--accent); pointer-events: none; }
</style>
