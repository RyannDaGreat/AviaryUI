<!--
  Tour: a guided walk over a view. Each step darkens the page except one element (found by its data-tour attribute) and shows a note beside it.
  Keys: Enter or right arrow next, left arrow back, Escape leaves.
-->
<script>
  import {onMount, tick} from 'svelte';
  import {squares} from '../aviary/bar/squares.js';

  let {steps, onclose} = $props();
  let index = $state(0), rect = $state(null), box = $state();
  let step = $derived(steps[index]);
  const GAP = 12;  // px between the spotlight and the note

  /** Command. Finds the step's element, scrolls it into view and measures it; a missing element is reported. */
  async function measure() {
    await tick();
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) throw new Error(`Tour step "${step.title}": no element [data-tour=${step.target}]`);
    el.scrollIntoView({block: 'nearest'});
    const r = el.getBoundingClientRect();
    rect = {left: r.left, top: r.top, width: r.width, height: r.height};
  }
  $effect(() => { void index; measure(); });
  onMount(() => {
    const key = event => {
      if (event.key === 'Escape') onclose();
      else if (event.key === 'Enter' || event.key === 'ArrowRight') { event.preventDefault(); next(); }
      else if (event.key === 'ArrowLeft') back();
      else return;
      event.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('resize', measure); };
  });
  const next = () => { if (index === steps.length - 1) onclose(); else index++; };
  const back = () => { if (index > 0) index--; };
  /** Pure function. Places the note below the spotlight, or above it when there is no room, kept inside the window. */
  function notePosition(r, noteWidth, noteHeight) {
    const left = Math.max(GAP, Math.min(innerWidth - noteWidth - GAP, r.left));
    const below = r.top + r.height + GAP;
    const top = below + noteHeight < innerHeight ? below : Math.max(GAP, r.top - noteHeight - GAP);
    return {left, top};
  }
  let place = $derived(rect && box ? notePosition(rect, box.offsetWidth, box.offsetHeight) : {left: GAP, top: GAP});
</script>

{#if rect}
  <div class="tour" role="dialog" aria-label="Tour" data-testid="tour">
    <div class="spot" style:left={`${rect.left}px`} style:top={`${rect.top}px`} style:width={`${rect.width}px`} style:height={`${rect.height}px`}></div>
    <div class="note-box theme-dialog" bind:this={box} style:left={`${place.left}px`} style:top={`${place.top}px`}>
      <span class="label">Step {index + 1} of {steps.length}</span>
      <h2 class="heading">{step.title}</h2>
      <p>{step.text}</p>
      <div class="actions">
        <button class="theme-control" type="button" use:squares={{min: 2}} onclick={onclose}>Leave</button>
        <button class="theme-control" type="button" use:squares={{min: 2}} disabled={index === 0} onclick={back}>Back</button>
        <button class="theme-control app-primary" type="button" use:squares={{min: 2}} onclick={next}>{index === steps.length - 1 ? 'Done' : 'Next'}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .tour { position: fixed; inset: var(--zero); z-index: var(--tour-layer); }
  .spot { position: absolute; box-shadow: 0 0 0 var(--tour-dim) color-mix(in srgb, var(--background) 75%, transparent), 0 0 0 var(--ring-width) var(--accent); pointer-events: none; }
  .note-box { position: absolute; width: var(--tour-note-width); background: var(--panel); color: var(--text); border: var(--line-width) solid var(--accent); padding: var(--space-medium); display: flex; flex-direction: column; gap: var(--space-small); }
  .note-box h2, .note-box p { margin: var(--zero); }
  .actions { display: flex; gap: var(--space-small); justify-content: flex-end; }
</style>
