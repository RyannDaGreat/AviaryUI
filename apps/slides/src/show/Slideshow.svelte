<!--
  Slideshow — the full-window show (app.view "show", and the audience window): the slide letterboxed on black at the
  window's size (drawn at that width, so it stays crisp at 4K), black/white screens, the end screen, and a quiet control
  bar (previous, next, slide n/m, pen, laser, erase, end) that appears when the mouse moves and hides when it rests.
  It asks for browser full screen when it starts and leaves it when it ends; leaving full screen ends the show.
  Keys: commands/show.js. Without a `player` prop it runs its own from app.deck at app.showStart.
-->
<script>
  import {onMount, untrack} from "svelte";
  import ShowStage from "./ShowStage.svelte";
  import {ShowPlayer, showSession} from "./player.svelte.js";
  import {app, goToSlide} from "../lib/state/app.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";

  let {player: given = null, audience = false} = $props();

  const IDLE_MS = 2500;  // the control bar and cursor hide after the mouse rests this long
  const player = untrack(() => given) ?? new ShowPlayer(app.deck, {onend: exit});  // one player per mount (the audience re-mounts on a new one)
  let w = $state(0), h = $state(0);
  let awake = $state(false);
  let idleTimer = 0;
  let wasFull = false;
  const deck = $derived(player.deck);
  const fit = $derived(Math.floor(Math.min(w, h * deck.size.w / deck.size.h)));
  // (agent-usertest) a show started on a hidden slide shows it, but it has no place in the visible order (read "0 / 11")
  const position = $derived(player.order.includes(player.slide) ? `${player.order.indexOf(player.slide) + 1} / ${player.order.length}` : "Hidden");

  /** Command. End the show: leave full screen and return to the editor on the slide last shown. */
  function exit() {
    player.stop();
    if (document.fullscreenElement) document.exitFullscreen();
    if (audience) return;
    app.reading = false;  // (agent-design) reading view ends with the show
    app.view = "normal";
    goToSlide(player.slide);
  }

  /** Command. The mouse moved: show the control bar and cursor until it rests. */
  function wake() {
    awake = true;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { awake = false; }, IDLE_MS);
  }

  /** Command. The wheel steps through the show: down is next, up is previous. */
  function wheel(e) {
    if (e.deltaY > 0) player.next(); else if (e.deltaY < 0) player.prev();
  }

  onMount(() => {
    if (!untrack(() => given)) player.start(app.showStart);
    if (!audience) { showSession.player = player; showSession.exit = exit; }  // the audience window only mirrors the presenter: its keys do nothing
    const fullChange = () => {
      if (document.fullscreenElement) wasFull = true;
      else if (wasFull && !audience) exit();  // the browser left full screen (Escape there never reaches the page)
    };
    document.addEventListener("fullscreenchange", fullChange);
    if (!audience && !app.reading && !document.fullscreenElement) {  // (agent-design) reading view stays in the window
      document.documentElement.requestFullscreen().catch(error => console.warn(`Slideshow: full screen refused (${error.message}); showing in the window`));
    }
    return () => {
      document.removeEventListener("fullscreenchange", fullChange);
      clearTimeout(idleTimer);
      if (showSession.player === player) { showSession.player = null; showSession.exit = null; }
      if (!untrack(() => given)) player.stop();
    };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (The projected show: the wheel steps; every action also has a key.) -->
<div class="show" class:idle={!awake} bind:clientWidth={w} bind:clientHeight={h} onpointermove={wake} onwheel={wheel} role="application" aria-label="Slide show">
  {#if fit > 0}<ShowStage {player} width={fit} interactive={!audience} clip={false} />{/if}
  {#if player.blank}
    <button class="screen {player.blank}" type="button" aria-label="Resume" onclick={() => player.next()}></button>
  {/if}
  {#if player.ended}
    <button class="screen black end" type="button" onclick={() => player.next()}>{audience ? "End of slide show" : "End of slide show — click to exit"}</button>
  {/if}
  {#if !audience}
    <div class="controls theme-toolbar framed" class:shown={awake} aria-label="Slide show controls">
      <button class="icon-button theme-control" type="button" aria-label="Previous" title={titleOf("show-previous", "Previous")} onclick={() => player.prev()}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Next" title={titleOf("show-next", "Next")} onclick={() => player.next()}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
      <span class="bar-readout sq-2" aria-label="Slide">{position}</span>
      <button class="icon-button theme-control" class:active={player.tool === "pen"} type="button" aria-label="Pen" title={titleOf("show-pen", "Pen")} aria-pressed={player.tool === "pen"} onclick={() => player.toggleTool("pen")}><iconify-icon icon="mdi:draw"></iconify-icon></button>
      <button class="icon-button theme-control" class:active={player.tool === "laser"} type="button" aria-label="Laser pointer" title={titleOf("show-laser", "Laser")} aria-pressed={player.tool === "laser"} onclick={() => player.toggleTool("laser")}><iconify-icon icon="mdi:laser-pointer"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Erase ink" title={titleOf("show-erase", "Erase ink")} onclick={() => player.clearInk()}><iconify-icon icon="mdi:eraser"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Black screen" title={titleOf("show-black", "Black screen")} onclick={() => player.setBlank("black")}><iconify-icon icon="mdi:monitor-off"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="End show" title={titleOf("show-end", "End show")} onclick={exit}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
  {/if}
</div>

<style>
  .show { position: fixed; inset: var(--zero); z-index: var(--overlay-z-index); display: grid; place-items: center; background: var(--show-black); overflow: hidden; user-select: none; }
  .show.idle { cursor: none; }
  .screen { position: absolute; inset: var(--zero); z-index: 1; border: var(--zero); padding: var(--zero); cursor: inherit; }
  .screen.black { background: var(--show-black); }
  .screen.white { background: var(--show-white); }
  .end { color: var(--show-end-ink); font: inherit; font-size: var(--show-end-size); letter-spacing: var(--letter-spacing); }
  /* (agent-qa) `:root body .theme-toolbar { position: relative }` (the kit) outranked a bare `.controls { position: absolute }`, so the bar sat
     below the slide and, on a 16:9 screen where the slide fills the window, outside it. The :global prefix lifts this rule's specificity above the kit's. */
  :global(:root body) .controls { position: absolute; }
  .controls { left: var(--space-large); bottom: var(--space-large); place-self: end start; opacity: 0; transition: opacity var(--tooltip-fade); pointer-events: none; z-index: 2; }
  .controls.shown { opacity: 1; pointer-events: auto; }
</style>
