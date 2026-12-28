<!--
  ShowTab — the Slide Show ribbon tab: present from the start (F5) or the current slide (Shift+F5), presenter view
  (Alt+F5), rehearse timings (presenter view that records each slide's time), hide the slide, and the deck's show
  options: loop until Escape, slide numbers on screen (deck.show).
-->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {app, currentSlide} from "../lib/state/app.svelte.js";
  import {startShow, startRehearsal, showOptions, toggleShowOption} from "../components/actions.js";
  import {toggleHidden} from "../components/slide-ops.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";

  const editing = $derived(app.view === "normal" || app.view === "sorter");
  const options = $derived(showOptions(app.deck));
  const hidden = $derived(Boolean(currentSlide()?.hidden));
</script>

<button class="theme-control labelled" type="button" use:squares={{min: 3}} title={titleOf("show-start", "From start")} onclick={() => startShow(0)}><iconify-icon icon="mdi:presentation-play"></iconify-icon>From start</button>
<button class="theme-control labelled" type="button" use:squares={{min: 3}} title={titleOf("show-current", "From current")} onclick={() => startShow(app.slideIndex)}><iconify-icon icon="mdi:play-box-outline"></iconify-icon>From current</button>
<button class="theme-control labelled" type="button" use:squares={{min: 3}} title={titleOf("show-presenter", "Presenter view")} onclick={() => startShow(app.slideIndex, true)}><iconify-icon icon="mdi:monitor-account"></iconify-icon>Presenter view</button>
<button class="theme-control labelled" type="button" use:squares={{min: 3}} onclick={startRehearsal}><iconify-icon icon="mdi:timer-play-outline"></iconify-icon>Rehearse timings</button>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" class:active={hidden} type="button" use:squares={{min: 3}} aria-pressed={hidden} disabled={!editing} onclick={toggleHidden}><iconify-icon icon="mdi:eye-off-outline"></iconify-icon>Hide slide</button>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" class:active={options.loop} type="button" use:squares={{min: 3}} aria-pressed={options.loop} onclick={() => toggleShowOption("loop", "Loop show")}><iconify-icon icon="mdi:repeat"></iconify-icon>Loop until Esc</button>
<button class="theme-control labelled" class:active={options.slideNumbers} type="button" use:squares={{min: 3}} aria-pressed={options.slideNumbers} onclick={() => toggleShowOption("slideNumbers", "Slide numbers in show")}><iconify-icon icon="mdi:numeric"></iconify-icon>Slide numbers</button>

<style>
  .labelled { gap: var(--space-small); }
</style>
